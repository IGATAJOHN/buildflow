import { describe, expect, it } from 'vitest';
import { isValidSlug, slugError, slugify } from './slug';

describe('slugify', () => {
  it.each([
    ['Northline Cycle Repair', 'northline-cycle-repair'],
    ['Juniper & Grain Bakery', 'juniper-grain-bakery'],
    ['  Café Olé!  ', 'cafe-ole'],
    ['---', ''],
  ])('%s → %s', (input, expected) => {
    expect(slugify(input)).toBe(expected);
  });

  it('caps length at 63 without a trailing hyphen', () => {
    const slug = slugify(`${'a'.repeat(62)} b`);
    expect(slug.length).toBeLessThanOrEqual(63);
    expect(slug.endsWith('-')).toBe(false);
  });
});

describe('isValidSlug / slugError', () => {
  it('accepts the sample addresses', () => {
    for (const slug of ['northline-cycle', 'juniper-grain', 'harborlight-yoga', 'alder-street-dental']) {
      expect(isValidSlug(slug)).toBe(true);
      expect(slugError(slug)).toBeUndefined();
    }
  });

  it.each([
    ['', 'Choose a public address'],
    ['ab', 'at least 3'],
    ['Upper-Case', 'lowercase'],
    ['double--hyphen', 'single hyphens'],
    ['-leading', 'single hyphens'],
    ['a'.repeat(64), 'at most 63'],
  ])('rejects %j', (slug, message) => {
    expect(isValidSlug(slug)).toBe(false);
    expect(slugError(slug)).toContain(message);
  });
});
