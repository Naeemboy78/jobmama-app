import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { apiFetch, authErrorText, WEB_URL } from './api';
import { tr, type AppTheme, type Lang } from './theme';
import type { ProfileData, EducationLevel } from '../../src/profileModel';
import { GENERAL_EDUCATION_LEVELS } from '../../src/qualificationCatalog';

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  picture?: string | null;
  is_admin?: boolean;
};

export function SplashScreenView({ theme, lang }: { theme: AppTheme; lang: Lang }) {
  const scale = useRef(new Animated.Value(0.9)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 450, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, friction: 6, useNativeDriver: true }),
    ]).start();
  }, [opacity, scale]);

  return (
    <View style={[styles.splashWrap, { backgroundColor: theme.navy }]}>
      <Animated.View style={[styles.splashCenter, { opacity, transform: [{ scale }] }]}>
        <View style={styles.splashLogoBox}>
          <Image source={require('../assets/jobmama-logo-transparent.png')} style={styles.splashLogo} resizeMode="contain" />
        </View>
        <Text style={styles.splashTitle}>JobMama</Text>
        <Text style={styles.splashSub}>{tr(lang, 'আপনার ক্যারিয়ারের সঙ্গী', 'Your Career Companion')}</Text>
        <ActivityIndicator size="small" color="#93C5FD" style={{ marginTop: 28 }} />
      </Animated.View>
      <Text style={styles.splashFooter}>jobmama.pages.dev</Text>
    </View>
  );
}

export function AuthScreen({
  theme,
  lang,
  onToggleLang,
  onAuthenticated,
}: {
  theme: AppTheme;
  lang: Lang;
  onToggleLang: () => void;
  onAuthenticated: (token: string, user: AuthUser, remember: boolean) => Promise<void>;
}) {
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [identifier, setIdentifier] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const switchMode = (next: 'login' | 'register' | 'reset') => {
    setMode(next);
    setCodeSent(false);
    setCode('');
    setPassword('');
    setConfirm('');
    setError('');
    setNotice('');
  };

  const handleGoogleSignIn = async () => {
    if (busy || googleBusy) return;
    setError('');
    setNotice('');
    setGoogleBusy(true);
    try {
      const redirectUri = 'jobmama://auth';
      const res = await WebBrowser.openAuthSessionAsync(`${WEB_URL}/?mobile_auth=1`, redirectUri);
      if (res.type === 'success' && res.url) {
        const queryPart = res.url.split('?')[1] || '';
        const params = new URLSearchParams(queryPart);
        const token = params.get('token');
        if (!token) {
          setError(tr(lang, 'Google সাইন ইন টোকেন পাওয়া যায়নি। আবার চেষ্টা করুন।', 'Google sign-in token not received. Please retry.'));
          return;
        }
        const me = await apiFetch<AuthUser>('/me', token);
        await onAuthenticated(token, me, rememberMe);
      } else if (res.type !== 'cancel' && res.type !== 'dismiss') {
        setError(tr(lang, 'Google সাইন ইন সম্পন্ন হয়নি।', 'Google sign-in did not complete.'));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : tr(lang, 'Google সাইন ইন ব্যর্থ হয়েছে।', 'Google sign-in failed.'));
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleSubmit = async () => {
    if (busy || googleBusy) return;
    setError('');
    setNotice('');
    const email = identifier.trim().toLowerCase();
    if (!email) {
      setError(tr(lang, 'ইমেইল বা মোবাইল নম্বর লিখুন।', 'Enter your email or mobile number.'));
      return;
    }
    if (/^(\+?88)?01[3-9]\d{8}$/.test(email)) {
      setError(
        tr(
          lang,
          'নিরাপদ সাইন ইনের জন্য আপনার ইমেইল বা Google অ্যাকাউন্ট ব্যবহার করুন।',
          'Please use your registered email or Google Sign-In for secure access.'
        )
      );
      return;
    }
    if (mode !== 'login' && !codeSent) {
      if (mode === 'register' && !name.trim()) {
        setError(authErrorText('invalid_name', lang));
        return;
      }
      if ([...password].length < 15 || !password.trim()) {
        setError(authErrorText('weak_password', lang));
        return;
      }
      if (password !== confirm) {
        setError(tr(lang, 'পাসওয়ার্ড দুটি মিলছে না।', 'Passwords do not match.'));
        return;
      }
    }

    setBusy(true);
    try {
      const action = mode === 'login' ? 'login' : codeSent ? 'verify' : 'request';
      const payload: Record<string, unknown> = {
        action,
        email,
        purpose: mode,
      };
      if (action !== 'request') {
        payload.password = password;
        if (mode === 'register') payload.name = name.trim();
        if (action === 'verify') payload.code = code.trim();
      }
      const res = await apiFetch<{
        sent?: boolean;
        reset?: boolean;
        access_token?: string;
        user?: AuthUser;
      }>('/auth/password', null, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (res.sent) {
        setCodeSent(true);
        setCode('');
        setNotice(tr(lang, 'আপনার ইমেইলে একটি ১২ অক্ষরের যাচাই কোড পাঠানো হয়েছে।', 'A 12-character verification code has been sent to your email.'));
        return;
      }
      if (res.reset) {
        switchMode('login');
        setNotice(tr(lang, 'পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে। এখন লগইন করুন।', 'Password updated! Sign in with your new password.'));
        return;
      }
      if (res.access_token && res.user?.id) {
        await onAuthenticated(res.access_token, res.user, rememberMe);
        return;
      }
      setError(authErrorText(undefined, lang));
    } catch (e: unknown) {
      const codeStr = (e as { code?: string; message?: string })?.code || (e as Error)?.message;
      setError(authErrorText(codeStr, lang));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScrollView contentContainerStyle={styles.authScroll} keyboardShouldPersistTaps="handled">
        <View style={styles.authTopRow}>
          <View style={styles.authBrandPill}>
            <Image source={require('../assets/jobmama-icon.png')} style={styles.authLogoMini} />
            <Text style={[styles.authBrandName, { color: theme.text }]}>JobMama</Text>
          </View>
          <Pressable onPress={onToggleLang} style={[styles.langBtn, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={{ color: theme.primary, fontWeight: '700', fontSize: 12 }}>{lang === 'bn' ? 'EN' : 'বাংলা'}</Text>
          </Pressable>
        </View>

        {/* Minimal Mobile Hero Illustration Card */}
        <View style={[styles.heroCard, { backgroundColor: theme.navy }]}>
          <View style={styles.heroBadgeRow}>
            <View style={styles.heroDot} />
            <Text style={styles.heroBadgeText}>{tr(lang, 'স্মার্ট ক্যারিয়ার ও প্রস্তুতি', 'Smart Career & Exam Prep')}</Text>
          </View>
          <Text style={styles.heroTitle}>
            {mode === 'login'
              ? tr(lang, 'স্বাগতম! আপনার অ্যাকাউন্টে লগইন করুন', 'Welcome Back! Sign In to JobMama')
              : mode === 'register'
                ? tr(lang, 'নতুন JobMama অ্যাকাউন্ট তৈরি করুন', 'Create Your JobMama Account')
                : tr(lang, 'পাসওয়ার্ড রিসেট করুন', 'Reset Your Password')}
          </Text>
          <Text style={styles.heroDesc}>
            {tr(
              lang,
              'যোগ্যতা অনুযায়ী চাকরির অ্যালার্ট, ১৬টি পরীক্ষার Academy ক্লাস এবং রিয়েল-টাইম নোটিফিকেশন পান।',
              'Get personalized job matching, 16-exam Academy courses, and real-time job alerts.'
            )}
          </Text>
        </View>

        {/* Auth Form Card */}
        <View style={[styles.authCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          {/* Google Sign-In First (Primary 1-tap option for Bangladesh users) */}
          <Pressable
            onPress={handleGoogleSignIn}
            disabled={googleBusy || busy}
            style={({ pressed }) => [
              styles.googleBtn,
              { backgroundColor: theme.inputBg, borderColor: theme.border, opacity: pressed || googleBusy ? 0.75 : 1 },
            ]}
          >
            {googleBusy ? (
              <ActivityIndicator size="small" color={theme.primary} />
            ) : (
              <>
                <View style={styles.googleIconBadge}>
                  <Text style={styles.googleG}>G</Text>
                </View>
                <Text style={[styles.googleBtnText, { color: theme.text }]}>
                  {tr(lang, 'Google দিয়ে চালিয়ে যান', 'Continue with Google')}
                </Text>
              </>
            )}
          </Pressable>

          <View style={styles.dividerRow}>
            <View style={[styles.dividerLine, { backgroundColor: theme.border }]} />
            <Text style={[styles.dividerText, { color: theme.textMuted }]}>{tr(lang, 'অথবা ইমেইল দিয়ে', 'or with email')}</Text>
            <View style={[styles.dividerLine, { backgroundColor: theme.border }]} />
          </View>

          {mode === 'register' && !codeSent && (
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: theme.text }]}>{tr(lang, 'পূর্ণ নাম', 'Full Name')}</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder={tr(lang, 'আপনার পুরো নাম লিখুন', 'Enter your full name')}
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
              />
            </View>
          )}

          {!codeSent ? (
            <>
              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: theme.text }]}>{tr(lang, 'ইমেইল / মোবাইল নম্বর', 'Email / Mobile Number')}</Text>
                <TextInput
                  value={identifier}
                  onChangeText={setIdentifier}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholder="name@example.com"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: theme.text }]}>
                  {mode === 'reset' ? tr(lang, 'নতুন পাসওয়ার্ড', 'New Password') : tr(lang, 'পাসওয়ার্ড', 'Password')}
                </Text>
                <View style={[styles.passRow, { backgroundColor: theme.inputBg, borderColor: theme.border }]}>
                  <TextInput
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPass}
                    placeholder={mode === 'login' ? '••••••••' : tr(lang, 'কমপক্ষে ১৫ অক্ষরের পাসওয়ার্ড', 'At least 15 characters')}
                    placeholderTextColor={theme.textMuted}
                    style={[styles.passInput, { color: theme.text }]}
                  />
                  <Pressable onPress={() => setShowPass((v) => !v)} style={styles.eyeBtn}>
                    <Text style={{ color: theme.primary, fontWeight: '700', fontSize: 12 }}>
                      {showPass ? tr(lang, 'লুকান', 'Hide') : tr(lang, 'দেখুন', 'Show')}
                    </Text>
                  </Pressable>
                </View>
              </View>

              {mode !== 'login' && (
                <View style={styles.fieldGroup}>
                  <Text style={[styles.label, { color: theme.text }]}>{tr(lang, 'পাসওয়ার্ড নিশ্চিত করুন', 'Confirm Password')}</Text>
                  <TextInput
                    value={confirm}
                    onChangeText={setConfirm}
                    secureTextEntry={!showPass}
                    placeholder={tr(lang, 'আবার পাসওয়ার্ড লিখুন', 'Re-enter password')}
                    placeholderTextColor={theme.textMuted}
                    style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
                  />
                </View>
              )}

              {mode === 'login' && (
                <View style={styles.rememberRow}>
                  <Pressable onPress={() => setRememberMe((v) => !v)} style={styles.rememberLeft}>
                    <Switch
                      value={rememberMe}
                      onValueChange={setRememberMe}
                      trackColor={{ false: theme.border, true: theme.primary }}
                      thumbColor="#FFFFFF"
                    />
                    <Text style={[styles.rememberText, { color: theme.textMuted }]}>{tr(lang, 'মনে রাখুন', 'Remember me')}</Text>
                  </Pressable>
                  <Pressable onPress={() => switchMode('reset')}>
                    <Text style={{ color: theme.primary, fontWeight: '700', fontSize: 13 }}>
                      {tr(lang, 'পাসওয়ার্ড ভুলে গেছেন?', 'Forgot password?')}
                    </Text>
                  </Pressable>
                </View>
              )}
            </>
          ) : (
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: theme.text }]}>{tr(lang, 'ইমেইল যাচাই কোড (১২ অক্ষর)', 'Verification Code (12 chars)')}</Text>
              <TextInput
                value={code}
                onChangeText={(v) => setCode(v.trim().toUpperCase())}
                autoCapitalize="characters"
                maxLength={12}
                placeholder="A1B2C3D4E5F6"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text, letterSpacing: 2 }]}
              />
              <Pressable onPress={() => setCodeSent(false)} style={{ marginTop: 8 }}>
                <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '600' }}>
                  {tr(lang, 'তথ্য পরিবর্তন করুন বা আবার কোড নিন', 'Edit details or resend code')}
                </Text>
              </Pressable>
            </View>
          )}

          {Boolean(error) && (
            <View style={[styles.alertBox, { backgroundColor: theme.dangerBg }]}>
              <Text style={[styles.alertText, { color: theme.danger }]}>{error}</Text>
            </View>
          )}
          {Boolean(notice) && (
            <View style={[styles.alertBox, { backgroundColor: theme.successBg }]}>
              <Text style={[styles.alertText, { color: theme.success }]}>{notice}</Text>
            </View>
          )}

          <Pressable
            onPress={handleSubmit}
            disabled={busy || googleBusy}
            style={({ pressed }) => [
              styles.submitBtn,
              { backgroundColor: theme.primary, opacity: pressed || busy ? 0.8 : 1 },
            ]}
          >
            {busy ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.submitBtnText}>
                {mode === 'login'
                  ? tr(lang, 'লগইন করুন', 'Login')
                  : !codeSent
                    ? tr(lang, 'যাচাই কোড পাঠান', 'Send Verification Code')
                    : mode === 'register'
                      ? tr(lang, 'অ্যাকাউন্ট তৈরি করুন', 'Create Account')
                      : tr(lang, 'পাসওয়ার্ড আপডেট করুন', 'Update Password')}
              </Text>
            )}
          </Pressable>

          <Pressable onPress={() => switchMode(mode === 'login' ? 'register' : 'login')} style={styles.switchBtn}>
            <Text style={{ color: theme.textMuted, fontSize: 13 }}>
              {mode === 'login' ? tr(lang, 'নতুন ব্যবহারকারী? ', 'New to JobMama? ') : tr(lang, 'আগে থেকেই অ্যাকাউন্ট আছে? ', 'Already have an account? ')}
              <Text style={{ color: theme.primary, fontWeight: '700' }}>
                {mode === 'login' ? tr(lang, 'নতুন অ্যাকাউন্ট খুলুন', 'Create New Account') : tr(lang, 'লগইন করুন', 'Sign In')}
              </Text>
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function ProfileSetupScreen({
  theme,
  lang,
  initialName,
  initialProfile,
  onSave,
  onSkip,
}: {
  theme: AppTheme;
  lang: Lang;
  initialName: string;
  initialProfile: ProfileData;
  onSave: (p: ProfileData, name: string) => Promise<void>;
  onSkip: () => void;
}) {
  const [name, setName] = useState(initialName || '');
  const [dob, setDob] = useState(initialProfile.birthDate || '');
  const [district, setDistrict] = useState(initialProfile.district || '');
  const [eduLevel, setEduLevel] = useState<EducationLevel>(initialProfile.education?.[0]?.level || 'bachelors');
  const [gpa, setGpa] = useState(initialProfile.education?.[0]?.gpa || '');
  const [subject, setSubject] = useState(initialProfile.education?.[0]?.subject || '');
  const [passingYear, setPassingYear] = useState(initialProfile.education?.[0]?.passingYear || '');
  const [busy, setBusy] = useState(false);

  const handleSave = async () => {
    setBusy(true);
    try {
      const done = Boolean(passingYear.trim());
      const next: ProfileData = {
        ...initialProfile,
        birthDate: dob.trim(),
        district: district.trim(),
        jobPreferences: {
          ...initialProfile.jobPreferences,
          preferredDistricts: district.trim() ? [district.trim()] : initialProfile.jobPreferences.preferredDistricts,
        },
        education: [
          {
            id: initialProfile.education?.[0]?.id || `edu-${Date.now()}`,
            level: eduLevel,
            degreeName: '',
            group: '',
            board: '',
            institution: '',
            gpa: gpa.trim(),
            gpaScale: '4.00',
            subject: subject.trim(),
            passingYear: passingYear.trim(),
            resultStatus: done ? 'completed' : 'studying',
            currentStatus: done ? 'completed' : 'studying',
          },
          ...(initialProfile.education || []).slice(1),
        ],
      };
      await onSave(next, name.trim() || initialName);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={[styles.setupScroll, { backgroundColor: theme.bg }]}>
      <Text style={[styles.setupTitle, { color: theme.text }]}>
        {tr(lang, 'প্রোফাইল সেটআপ করুন', 'Complete Your Profile')}
      </Text>
      <Text style={[styles.setupSub, { color: theme.textMuted }]}>
        {tr(
          lang,
          'আপনার শিক্ষাগত যোগ্যতা ও জেলা অনুযায়ী স্বয়ংক্রিয়ভাবে চাকরির মিল এবং নোটিফিকেশন পাবেন।',
          'We use your education & district to match eligible jobs and send personalized alerts.'
        )}
      </Text>

      <View style={[styles.authCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <Text style={[styles.label, { color: theme.text }]}>{tr(lang, 'পূর্ণ নাম', 'Full Name')}</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder={tr(lang, 'যেমন: মো. শফিউর রহমান', 'Your full name')}
          placeholderTextColor={theme.textMuted}
          style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text, marginBottom: 12 }]}
        />

        <Text style={[styles.label, { color: theme.text }]}>{tr(lang, 'জন্মতারিখ (YYYY-MM-DD)', 'Date of Birth (YYYY-MM-DD)')}</Text>
        <TextInput
          value={dob}
          onChangeText={setDob}
          placeholder="1999-05-15"
          placeholderTextColor={theme.textMuted}
          style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text, marginBottom: 12 }]}
        />

        <Text style={[styles.label, { color: theme.text }]}>{tr(lang, 'স্থায়ী জেলা', 'Permanent District')}</Text>
        <TextInput
          value={district}
          onChangeText={setDistrict}
          placeholder={tr(lang, 'যেমন: ঢাকা, চট্টগ্রাম, রাজশাহী', 'e.g. Dhaka, Chattogram')}
          placeholderTextColor={theme.textMuted}
          style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text, marginBottom: 12 }]}
        />

        <Text style={[styles.label, { color: theme.text }]}>{tr(lang, 'সর্বোচ্চ শিক্ষাগত যোগ্যতা', 'Highest Education')}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
          {GENERAL_EDUCATION_LEVELS.slice(0, 7).map((lv) => {
            const active = eduLevel === lv.id;
            return (
              <Pressable
                key={lv.id}
                onPress={() => setEduLevel(lv.id)}
                style={[
                  styles.levelChip,
                  {
                    backgroundColor: active ? theme.primary : theme.chipBg,
                    borderColor: active ? theme.primary : theme.border,
                  },
                ]}
              >
                <Text style={{ color: active ? '#FFFFFF' : theme.text, fontSize: 12, fontWeight: '700' }}>
                  {lv.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: theme.text }]}>{tr(lang, 'GPA / CGPA', 'GPA / CGPA')}</Text>
            <TextInput
              value={gpa}
              onChangeText={setGpa}
              placeholder="3.50"
              keyboardType="decimal-pad"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: theme.text }]}>{tr(lang, 'পাশের সাল', 'Passing Year')}</Text>
            <TextInput
              value={passingYear}
              onChangeText={setPassingYear}
              placeholder="2024"
              keyboardType="number-pad"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
            />
          </View>
        </View>

        <Text style={[styles.label, { color: theme.text }]}>{tr(lang, 'বিভাগ / বিষয়', 'Subject / Department')}</Text>
        <TextInput
          value={subject}
          onChangeText={setSubject}
          placeholder={tr(lang, 'যেমন: CSE, বাংলা, হিসাববিজ্ঞান', 'e.g. CSE, English, Accounting')}
          placeholderTextColor={theme.textMuted}
          style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text, marginBottom: 18 }]}
        />

        <Pressable onPress={handleSave} disabled={busy} style={[styles.submitBtn, { backgroundColor: theme.primary }]}>
          {busy ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.submitBtnText}>{tr(lang, 'সংরক্ষণ করে শুরু করুন', 'Save & Continue')}</Text>
          )}
        </Pressable>

        <Pressable onPress={onSkip} style={styles.switchBtn}>
          <Text style={{ color: theme.textMuted, fontSize: 13, fontWeight: '600' }}>{tr(lang, 'পরে সম্পূর্ণ করব →', 'Skip for now →')}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  splashWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  splashCenter: { alignItems: 'center' },
  splashLogoBox: {
    width: 96,
    height: 96,
    borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  splashLogo: { width: 64, height: 64 },
  splashTitle: { color: '#FFFFFF', fontSize: 30, fontWeight: '900', letterSpacing: 0.4 },
  splashSub: { color: '#BFDBFE', fontSize: 14, fontWeight: '600', marginTop: 6 },
  splashFooter: { position: 'absolute', bottom: 32, color: 'rgba(255,255,255,0.55)', fontSize: 12, fontWeight: '600' },

  authScroll: { flexGrow: 1, padding: 18, paddingTop: 28, paddingBottom: 40 },
  authTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  authBrandPill: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  authLogoMini: { width: 34, height: 34, borderRadius: 10 },
  authBrandName: { fontSize: 20, fontWeight: '900' },
  langBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, borderWidth: 1 },

  heroCard: { borderRadius: 22, padding: 20, marginBottom: 16 },
  heroBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  heroDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#22C55E' },
  heroBadgeText: { color: '#93C5FD', fontSize: 12, fontWeight: '700' },
  heroTitle: { color: '#FFFFFF', fontSize: 21, fontWeight: '800', lineHeight: 28, marginBottom: 6 },
  heroDesc: { color: '#CBD5E1', fontSize: 13, lineHeight: 19 },

  authCard: { borderRadius: 22, padding: 18, borderWidth: 1 },
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 13,
  },
  googleIconBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  googleG: { color: '#EA4335', fontWeight: '900', fontSize: 14 },
  googleBtnText: { fontSize: 15, fontWeight: '700' },

  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 16 },
  dividerLine: { flex: 1, height: 1 },
  dividerText: { fontSize: 12, fontWeight: '600' },

  fieldGroup: { marginBottom: 12 },
  label: { fontSize: 13, fontWeight: '700', marginBottom: 6 },
  input: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 11, fontSize: 14 },
  passRow: { flexDirection: 'row', alignItems: 'center', borderRadius: 12, borderWidth: 1, paddingHorizontal: 14 },
  passInput: { flex: 1, paddingVertical: 11, fontSize: 14 },
  eyeBtn: { paddingLeft: 10, paddingVertical: 6 },
  rememberRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  rememberLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rememberText: { fontSize: 13, fontWeight: '600' },

  alertBox: { borderRadius: 10, padding: 11, marginBottom: 12 },
  alertText: { fontSize: 13, fontWeight: '600', lineHeight: 18 },

  submitBtn: { borderRadius: 14, paddingVertical: 14, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  submitBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  switchBtn: { marginTop: 14, alignItems: 'center', paddingVertical: 4 },

  setupScroll: { flexGrow: 1, padding: 18, paddingTop: 32, paddingBottom: 40 },
  setupTitle: { fontSize: 22, fontWeight: '900', marginBottom: 6 },
  setupSub: { fontSize: 13, lineHeight: 19, marginBottom: 16 },
  levelChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, borderWidth: 1, marginRight: 8 },
});
