import type { ThemeAccent, ThemePreset } from '../types/domain';

export interface PresetColors {
  label: string;
  background: string;
  surface: string;
  ink: string;
  muted: string;
  band: string;
  onBand: string;
}

export const themePresets: Record<ThemePreset, PresetColors> = {
  evergreen: { label: 'Evergreen', background: '#F4F8F6', surface: '#FFFFFF', ink: '#182B2A', muted: '#5D706D', band: '#176B68', onBand: '#FFFFFF' },
  harbor: { label: 'Harbor', background: '#F2F6FA', surface: '#FFFFFF', ink: '#14263A', muted: '#5A6B7E', band: '#1F4E79', onBand: '#FFFFFF' },
  sunrise: { label: 'Sunrise', background: '#FBF6F0', surface: '#FFFFFF', ink: '#3A2416', muted: '#7D6656', band: '#9A4B23', onBand: '#FFFFFF' },
  slate: { label: 'Slate', background: '#F4F5F7', surface: '#FFFFFF', ink: '#1F2430', muted: '#626B7A', band: '#2F3747', onBand: '#FFFFFF' },
};

export const themeAccents: Record<ThemeAccent, { label: string; color: string; onColor: string }> = {
  citrus: { label: 'Citrus', color: '#EAA45B', onColor: '#182B2A' },
  coral: { label: 'Coral', color: '#E07A62', onColor: '#2A1510' },
  sage: { label: 'Sage', color: '#8DB48E', onColor: '#14261A' },
  sky: { label: 'Sky', color: '#6CB4DE', onColor: '#0E2433' },
};
