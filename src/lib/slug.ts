// Same rule as supabase/functions/_shared/validation.ts isValidSlug.
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const SLUG_MIN = 3;
export const SLUG_MAX = 63;

export function isValidSlug(value: string): boolean {
  return value.length >= SLUG_MIN && value.length <= SLUG_MAX && SLUG_PATTERN.test(value);
}

/** Turns a business name into a suggested public address, e.g. "Juniper & Grain" → "juniper-grain". */
export function slugify(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SLUG_MAX)
    .replace(/-+$/g, '');
}

export function slugError(value: string): string | undefined {
  if (value.length === 0) return 'Choose a public address for your site.';
  if (value.length < SLUG_MIN) return `Use at least ${SLUG_MIN} characters.`;
  if (value.length > SLUG_MAX) return `Use at most ${SLUG_MAX} characters.`;
  if (!SLUG_PATTERN.test(value)) return 'Use lowercase letters, numbers, and single hyphens only.';
  return undefined;
}
