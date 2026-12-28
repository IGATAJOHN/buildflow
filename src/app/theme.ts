import { createDarkTheme, createLightTheme, type Theme } from '@fluentui/react-components';
import { createBrandRamp, palette } from './brandRamp';

export const brandRamp = createBrandRamp(palette.primary);

const fontFamilyBase = "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif";

export const lightTheme: Theme = {
  ...createLightTheme(brandRamp),
  fontFamilyBase,
  colorNeutralBackground1: '#ffffff',
  colorNeutralBackground2: palette.surface,
  colorNeutralBackground3: '#ECF0EE',
  colorNeutralForeground1: palette.text,
  colorNeutralForeground2: '#2C403E',
  colorNeutralForeground3: palette.muted,
  colorNeutralStroke1: '#C9D5D1',
  colorNeutralStroke2: palette.border,
  borderRadiusMedium: '6px',
  borderRadiusLarge: '10px',
  borderRadiusXLarge: '16px',
};

export const darkTheme: Theme = {
  ...createDarkTheme(brandRamp),
  fontFamilyBase,
  colorNeutralBackground1: '#1A2826',
  colorNeutralBackground2: '#111C1B',
  colorNeutralBackground3: '#0C1514',
  colorNeutralForeground1: '#EAF1EF',
  colorNeutralForeground3: '#9DB0AD',
  colorNeutralStroke2: '#2A3B39',
  colorBrandForeground1: brandRamp[120],
  colorBrandForegroundLink: brandRamp[120],
  borderRadiusMedium: '6px',
  borderRadiusLarge: '10px',
  borderRadiusXLarge: '16px',
};

/** The deep-ink navigation rail is always rendered with a dark theme. */
export const railTheme: Theme = {
  ...darkTheme,
  colorNeutralBackground1: palette.text,
  colorNeutralBackground3: palette.text,
};
