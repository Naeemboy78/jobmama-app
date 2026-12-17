export type Lang = 'bn' | 'en';

export type AppTheme = {
  dark: boolean;
  primary: string;
  navy: string;
  bg: string;
  card: string;
  cardAlt: string;
  border: string;
  text: string;
  textMuted: string;
  success: string;
  successBg: string;
  warning: string;
  warningBg: string;
  danger: string;
  dangerBg: string;
  chipBg: string;
  inputBg: string;
};

export const LIGHT_THEME: AppTheme = {
  dark: false,
  primary: '#155EEF',
  navy: '#0F2747',
  bg: '#F5F7FB',
  card: '#FFFFFF',
  cardAlt: '#EFF4FF',
  border: '#E2E8F0',
  text: '#0F2747',
  textMuted: '#64748B',
  success: '#16A34A',
  successBg: '#DCFCE7',
  warning: '#F59E0B',
  warningBg: '#FEF3C7',
  danger: '#DC2626',
  dangerBg: '#FEE2E2',
  chipBg: '#EEF2F8',
  inputBg: '#F8FAFC',
};

export const DARK_THEME: AppTheme = {
  dark: true,
  primary: '#3B82F6',
  navy: '#0B1220',
  bg: '#0B1220',
  card: '#131C2E',
  cardAlt: '#1B2840',
  border: '#23324D',
  text: '#F1F5F9',
  textMuted: '#94A3B8',
  success: '#22C55E',
  successBg: '#143320',
  warning: '#FBBF24',
  warningBg: '#3B2C10',
  danger: '#EF4444',
  dangerBg: '#3A1518',
  chipBg: '#1C2942',
  inputBg: '#0F172A',
};

export const tr = (lang: Lang, bn: string, en: string) => (lang === 'en' ? en : bn);
