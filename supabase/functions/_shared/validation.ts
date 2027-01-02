import { z } from 'zod';
import { ValidationError } from './errors.ts';

/** Lowercase letters/digits separated by single hyphens. Length is checked separately (3–63). */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const SLUG_MIN_LENGTH = 3;
export const SLUG_MAX_LENGTH = 63;

export const slugSchema = z
  .string()
  .min(SLUG_MIN_LENGTH)
  .max(SLUG_MAX_LENGTH)
  .regex(SLUG_PATTERN, 'Use lowercase letters, numbers, and single hyphens.');

export function isValidSlug(value: unknown): value is string {
  return slugSchema.safeParse(value).success;
}

export const publishRequestSchema = z.object({
  siteId: z.string().uuid(),
  publish: z.boolean(),
});

export const generateRequestSchema = z.object({
  siteId: z.string().uuid(),
  message: z.string().trim().min(1).max(4000),
});

export const checkoutRequestSchema = z.object({ packId: z.string().min(1).max(40) });

export const confirmPaymentSchema = z.object({ reference: z.string().min(1).max(100) });

export const paystackEventSchema = z.object({
  event: z.string(),
  data: z.object({ reference: z.string().max(100).optional() }),
});

/** The names GitHub accepts as they are. It would quietly change any other. */
const repositoryNameSchema = z.string().max(100)
  .regex(/^(?!\.+$)(?!.*\.git$)[\w.-]+$/i, 'Use letters, numbers, hyphens, dots and underscores.');

export const githubRequestSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('connect'),
    siteId: z.string().uuid().optional(),
    install: z.boolean().optional(),
    /** Makes a new repository for the site once they have signed in. */
    create: z.object({ name: repositoryNameSchema, private: z.boolean() }).optional(),
  }),
  z.object({
    action: z.literal('finish'),
    code: z.string().min(1).max(200),
    state: z.string().min(1).max(200),
  }),
  z.object({
    action: z.literal('link'),
    siteId: z.string().uuid(),
    repoId: z.number().int().positive(),
  }),
  z.object({
    action: z.literal('sync'),
    siteId: z.string().uuid(),
    prefer: z.enum(['github', 'pagezuri']).optional(),
  }),
  z.object({ action: z.literal('unlink'), siteId: z.string().uuid() }),
]);

export const githubPushSchema = z.object({
  ref: z.string(),
  repository: z.object({ id: z.number(), default_branch: z.string() }),
  installation: z.object({ id: z.number() }).optional(),
});

export const publicSiteQuerySchema = z.object({ slug: slugSchema });

export interface ValidationIssue {
  path: string;
  message: string;
}

export function formatIssues(error: z.ZodError): ValidationIssue[] {
  return error.issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
  }));
}

/** Parses `value` with `schema`, throwing a 422 VALIDATION_FAILED AppError on failure. */
export function parseWith<T extends z.ZodTypeAny>(
  schema: T,
  value: unknown,
  message = 'Request validation failed.',
): z.infer<T> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new ValidationError(message, { issues: formatIssues(result.error) });
  }
  return result.data;
}

/** Reads a JSON request body and validates it. Malformed JSON is a 422 VALIDATION_FAILED. */
export async function parseJsonBody<T extends z.ZodTypeAny>(
  req: Request,
  schema: T,
): Promise<z.infer<T>> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new ValidationError('Request body must be valid JSON.', {
      issues: [{ path: '', message: 'Invalid JSON.' }],
    });
  }
  return parseWith(schema, raw, 'Request body is invalid.');
}
