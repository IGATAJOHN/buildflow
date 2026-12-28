import { describe, expect, it } from 'vitest';
import { createBrandRamp, mix, palette } from './brandRamp';

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

describe('createBrandRamp', () => {
  const ramp = createBrandRamp(palette.primary);

  it('has 16 steps with the plan primary at step 80', () => {
    expect(Object.keys(ramp)).toHaveLength(16);
    expect(ramp[80]).toBe('#176b68');
  });

  it('gets steadily lighter from 10 to 160', () => {
    const steps = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160] as const;
    for (let i = 1; i < steps.length; i++) {
      expect(luminance(ramp[steps[i]])).toBeGreaterThan(luminance(ramp[steps[i - 1]]));
    }
  });

  it('rejects malformed colors', () => {
    expect(() => createBrandRamp('teal')).toThrow('Invalid hex color');
  });
});

describe('mix', () => {
  it('interpolates between two colors', () => {
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(mix('#176b68', '#ffffff', 0)).toBe('#176b68');
  });
});
