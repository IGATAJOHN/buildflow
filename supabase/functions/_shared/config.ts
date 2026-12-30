export interface AppConfig {
  supabaseUrl: string;
  serviceRoleKey: string;
  /** Access-Control-Allow-Origin value; defaults to '*'. */
  allowedOrigin: string;
}

export type EnvReader = (name: string) => string | undefined;

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

const denoEnv: EnvReader = (name) => Deno.env.get(name);

/** Reads and validates configuration. Throws ConfigError naming every missing variable. */
export function loadConfig(env: EnvReader = denoEnv): AppConfig {
  const read = (name: string) => env(name)?.trim() || undefined;
  const supabaseUrl = read('SUPABASE_URL');
  const serviceRoleKey = read('SUPABASE_SERVICE_ROLE_KEY');
  const missing = [
    ...(supabaseUrl ? [] : ['SUPABASE_URL']),
    ...(serviceRoleKey ? [] : ['SUPABASE_SERVICE_ROLE_KEY']),
  ];
  if (missing.length > 0) {
    throw new ConfigError(
      `Missing required environment variable(s): ${missing.join(', ')}. ` +
        'See supabase/functions/.env.example.',
    );
  }
  try {
    new URL(supabaseUrl!);
  } catch {
    throw new ConfigError('SUPABASE_URL must be an absolute URL.');
  }
  return {
    supabaseUrl: supabaseUrl!,
    serviceRoleKey: serviceRoleKey!,
    allowedOrigin: read('ALLOWED_ORIGIN') ?? '*',
  };
}

/** Parses a positive whole number, using the fallback when unset or invalid. */
export function positiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

let cached: AppConfig | undefined;

/** Loads configuration once per isolate. */
export function getConfig(): AppConfig {
  cached ??= loadConfig();
  return cached;
}
