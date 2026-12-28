import { AppError, MethodNotAllowedError, toAppError } from './errors.ts';

/** Structured log sink. Production writes one JSON line per entry to stdout. */
export type Logger = (entry: Record<string, unknown>) => void;

export const consoleJsonLogger: Logger = (entry) => {
  console.log(JSON.stringify(entry));
};

export const ALLOWED_REQUEST_HEADERS = 'authorization, x-client-info, apikey, content-type';

export function corsHeaders(
  allowedOrigin: string,
  methods: readonly string[],
): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': ALLOWED_REQUEST_HEADERS,
    'Access-Control-Allow-Methods': [...methods, 'OPTIONS'].join(', '),
    'Access-Control-Max-Age': '86400',
  };
  if (allowedOrigin !== '*') headers['Vary'] = 'Origin';
  return headers;
}

export function jsonResponse(
  body: unknown,
  status = 200,
  headers: HeadersInit = {},
): Response {
  const merged = new Headers(headers);
  merged.set('Content-Type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify(body), { status, headers: merged });
}

export function errorResponse(err: AppError, headers: HeadersInit = {}): Response {
  const merged = new Headers(headers);
  if (err instanceof MethodNotAllowedError) {
    merged.set('Allow', [...err.allowed, 'OPTIONS'].join(', '));
  }
  return jsonResponse(err.toBody(), err.status, merged);
}

export type RouteHandler = (req: Request) => Promise<Response> | Response;

export interface HttpOptions {
  /** HTTP methods the route accepts (OPTIONS preflight is always handled). */
  methods: readonly string[];
  /** Value for Access-Control-Allow-Origin. */
  allowedOrigin: string;
  logger?: Logger;
  /** Monotonic clock in milliseconds; injectable for tests. */
  now?: () => number;
}

/**
 * Wraps a route with CORS, method checks, error mapping and structured request logging.
 * Every response carries CORS headers; every error body is `{ error: { code, message, details? } }`.
 */
export function withHttp(
  options: HttpOptions,
  handler: RouteHandler,
): (req: Request) => Promise<Response> {
  const logger = options.logger ?? consoleJsonLogger;
  const now = options.now ?? (() => performance.now());
  const cors = corsHeaders(options.allowedOrigin, options.methods);

  return async (req: Request): Promise<Response> => {
    const started = now();
    const path = new URL(req.url).pathname;
    let response: Response;
    let failure: unknown;

    if (req.method === 'OPTIONS') {
      response = new Response(null, { status: 204, headers: cors });
    } else if (!options.methods.includes(req.method)) {
      response = errorResponse(new MethodNotAllowedError(options.methods), cors);
    } else {
      try {
        response = await handler(req);
        for (const [key, value] of Object.entries(cors)) {
          if (!response.headers.has(key)) response.headers.set(key, value);
        }
      } catch (err) {
        if (!(err instanceof AppError)) failure = err;
        response = errorResponse(toAppError(err), cors);
      }
    }

    const entry: Record<string, unknown> = {
      level: response.status >= 500 ? 'error' : 'info',
      msg: 'request',
      method: req.method,
      path,
      status: response.status,
      durationMs: Math.round((now() - started) * 100) / 100,
    };
    if (failure !== undefined) entry.error = describeError(failure);
    logger(entry);
    return response;
  };
}

function describeError(err: unknown): Record<string, unknown> {
  if (err instanceof Error) {
    const out: Record<string, unknown> = { name: err.name, message: err.message };
    if (err.cause !== undefined) out.cause = describeCause(err.cause);
    return out;
  }
  return { message: String(err) };
}

function describeCause(cause: unknown): unknown {
  if (cause instanceof Error) return { name: cause.name, message: cause.message };
  if (cause && typeof cause === 'object' && 'message' in cause) {
    return { message: String((cause as { message: unknown }).message) };
  }
  return String(cause);
}
