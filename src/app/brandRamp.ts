import type { BrandVariants } from '@fluentui/react-components';

export const palette = {
  primary: '#176B68',
  accent: '#EAA45B',
  surface: '#F5F7F6',
  text: '#182B2A',
  muted: '#657674',
  border: '#DCE5E2',
} as const;

type Rgb = [number, number, number];

function hexToRgb(hex: string): Rgb {
  const value = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(value)) throw new Error(`Invalid hex color: ${hex}`);
  return [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16)) as Rgb;
}

function rgbToHex([r, g, b]: Rgb): string {
  return `#${[r, g, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;
}

export function mix(hex: string, target: string, amount: number): string {
  const a = hexToRgb(hex);
  const b = hexToRgb(target);
  return rgbToHex(a.map((c, i) => c + (b[i] - c) * amount) as Rgb);
}

const STEPS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160] as const;

/**
 * Builds the 16-step Fluent brand ramp from one color. Step 80 is the exact input color
 * (Fluent's light-theme brand background); lower steps darken toward black, higher lighten toward white.
 */
export function createBrandRamp(primary: string): BrandVariants {
  const ramp = {} as Record<(typeof STEPS)[number], string>;
  for (const step of STEPS) {
    if (step === 80) ramp[step] = primary.toLowerCase();
    else if (step < 80) ramp[step] = mix(primary, '#000000', ((80 - step) / 70) * 0.82);
    else ramp[step] = mix(primary, '#ffffff', ((step - 80) / 80) * 0.9);
  }
  return ramp as BrandVariants;
}
