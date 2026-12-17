import type { Lang } from './theme';

export const API_URL =
  process.env.EXPO_PUBLIC_API_URL || 'https://chakri-sathi-api.chakri-sathi-web.workers.dev';
export const WEB_URL = 'https://jobmama.pages.dev';

export async function apiFetch<T>(
  path: string,
  token?: string | null,
  init: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (init.body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { ...headers, ...((init.headers as Record<string, string>) || {}) },
  });
  const body = (await res.json().catch(() => ({}))) as { detail?: string; error?: string };
  if (!res.ok) {
    const err = new Error(body.detail || body.error || `HTTP_${res.status}`) as Error & { status?: number; code?: string };
    err.status = res.status;
    err.code = body.error || body.detail;
    throw err;
  }
  return body as T;
}

export const bnNum = (n: number, lang: Lang = 'bn') =>
  new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'bn-BD').format(n);

export function todayDhakaIso(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function getGreeting(lang: Lang): string {
  const hourStr = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    hour: '2-digit',
    hour12: false,
  }).format(new Date());
  const h = Number(hourStr);
  if (lang === 'en') {
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    if (h < 20) return 'Good evening';
    return 'Good night';
  }
  if (h < 12) return 'শুভ সকাল';
  if (h < 17) return 'শুভ দুপুর';
  if (h < 20) return 'শুভ সন্ধ্যা';
  return 'শুভ রাত্রি';
}

export function authErrorText(code: string | undefined, lang: Lang): string {
  const bn: Record<string, string> = {
    mail_unavailable: 'যাচাইয়ের ইমেইল এখন পাঠানো যাচ্ছে না। Google দিয়ে সাইন ইন করুন বা পরে চেষ্টা করুন।',
    invalid_credentials: 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।',
    invalid_code: 'যাচাই কোডটি ভুল অথবা মেয়াদ শেষ হয়েছে।',
    invalid_email: 'সঠিক ইমেইল ঠিকানা লিখুন।',
    already_registered: 'এই ইমেইলে আগেই অ্যাকাউন্ট রয়েছে। লগইন করুন।',
    use_google: 'এই অ্যাকাউন্টটি Google দিয়ে নিবন্ধিত। নিচে "Google দিয়ে সাইন ইন" বাটনে ট্যাপ করুন।',
    no_password: 'এই ইমেইলে পাসওয়ার্ড সেট করা নেই। Google দিয়ে সাইন ইন করুন।',
    rate_limit: 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ অপেক্ষা করে আবার চেষ্টা করুন।',
    invalid_name: 'আপনার পূর্ণ নাম লিখুন।',
    weak_password: 'নিরাপত্তার জন্য কমপক্ষে ১৫ অক্ষরের পাসওয়ার্ড দিন।',
    invalid_current_password: 'বর্তমান পাসওয়ার্ডটি সঠিক নয়।',
    no_password_account: 'Google অ্যাকাউন্টের পাসওয়ার্ড পরিবর্তন করা যায় না।',
  };
  const en: Record<string, string> = {
    mail_unavailable: 'Verification email service is unavailable. Please sign in with Google or try later.',
    invalid_credentials: 'Incorrect email or password.',
    invalid_code: 'Verification code is invalid or expired.',
    invalid_email: 'Please enter a valid email address.',
    already_registered: 'An account with this email already exists. Please sign in.',
    use_google: 'This account uses Google Sign-In. Tap "Continue with Google" below.',
    no_password: 'No password set for this email. Please sign in with Google.',
    rate_limit: 'Too many attempts. Please wait a moment and try again.',
    invalid_name: 'Please enter your full name.',
    weak_password: 'Please use at least 15 characters for your password.',
    invalid_current_password: 'Current password is incorrect.',
    no_password_account: 'Password cannot be changed for Google-only accounts.',
  };
  if (!code) return lang === 'en' ? 'Unable to connect. Check your internet and try again.' : 'সংযোগ করা যাচ্ছে না। ইন্টারনেট যাচাই করে আবার চেষ্টা করুন।';
  const map = lang === 'en' ? en : bn;
  return map[code] || code;
}
