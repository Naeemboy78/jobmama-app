export type Lang = 'bn' | 'en';

export type AppTheme = {
  dark: boolean;
  primary: string;
  primarySoft: string;
  navy: string;
  bg: string;
  card: string;
  cardAlt: string;
  border: string;
  text: string;
  textSub: string;
  textMuted: string;
  success: string;
  successBg: string;
  warning: string;
  warningBg: string;
  danger: string;
  dangerBg: string;
  violet: string;
  violetBg: string;
  sky: string;
  skyBg: string;
  chipBg: string;
  inputBg: string;
};

export const LIGHT_THEME: AppTheme = {
  dark: false,
  primary: '#3730A3',
  primarySoft: '#EEF2FF',
  navy: '#0F172A',
  bg: '#F4F6FB',
  card: '#FFFFFF',
  cardAlt: '#F8FAFC',
  border: '#E2E8F0',
  text: '#0F172A',
  textSub: '#334155',
  textMuted: '#64748B',
  success: '#059669',
  successBg: '#ECFDF5',
  warning: '#D97706',
  warningBg: '#FFFBEB',
  danger: '#DC2626',
  dangerBg: '#FEF2F2',
  violet: '#7C3AED',
  violetBg: '#F5F3FF',
  sky: '#0284C7',
  skyBg: '#F0F9FF',
  chipBg: '#F1F5F9',
  inputBg: '#F8FAFC',
};

export const DARK_THEME: AppTheme = {
  dark: true,
  primary: '#6366F1',
  primarySoft: '#1E1B4B',
  navy: '#090D16',
  bg: '#0B1120',
  card: '#131C2E',
  cardAlt: '#19243A',
  border: '#23314B',
  text: '#F8FAFC',
  textSub: '#CBD5E1',
  textMuted: '#94A3B8',
  success: '#34D399',
  successBg: '#064E3B',
  warning: '#FBBF24',
  warningBg: '#451A03',
  danger: '#F87171',
  dangerBg: '#450A0A',
  violet: '#A78BFA',
  violetBg: '#2E1065',
  sky: '#38BDF8',
  skyBg: '#0C4A6E',
  chipBg: '#1E293B',
  inputBg: '#0F172A',
};

export const tr = (lang: Lang, bn: string, en: string) => (lang === 'en' ? en : bn);
