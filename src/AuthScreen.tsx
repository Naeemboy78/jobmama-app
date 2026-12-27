import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as WebBrowser from 'expo-web-browser';
import {
  Bell,
  CheckCircle2,
  GraduationCap,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Trophy,
} from 'lucide-react-native';
import { apiFetch, WEB_URL } from './api';
import { tr, type AppTheme, type Lang } from './theme';
import type { EducationLevel, ProfileData } from '../../src/profileModel';
import { GENERAL_EDUCATION_LEVELS } from '../../src/qualificationCatalog';

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  picture?: string | null;
  is_admin?: boolean;
};

export function SplashScreenView({ theme, lang }: { theme: AppTheme; lang: Lang }) {
  const scale = useRef(new Animated.Value(0.88)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 420, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, friction: 6, useNativeDriver: true }),
    ]).start();
  }, [opacity, scale]);

  return (
    <View style={[styles.splashWrap, { backgroundColor: '#1E1B4B' }]}>
      <Animated.View style={[styles.splashCenter, { opacity, transform: [{ scale }] }]}>
        <View style={styles.splashLogoRing}>
          <Image
            source={require('../assets/jobmama-logo-transparent.png')}
            style={styles.splashLogo}
            resizeMode="contain"
          />
        </View>
        <Text style={styles.splashTitle}>JobMama</Text>
        <Text style={styles.splashSub}>
          {tr(lang, 'আপনার ক্যারিয়ার সঙ্গী', 'Your Career Companion')}
        </Text>
        <ActivityIndicator size="small" color="#A5B4FC" style={{ marginTop: 28 }} />
      </Animated.View>
    </View>
  );
}

export function AuthScreen({
  theme,
  lang,
  dark,
  onToggleLang,
  onToggleTheme,
  onAuthenticated,
}: {
  theme: AppTheme;
  lang: Lang;
  dark: boolean;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onAuthenticated: (token: string, user: AuthUser, remember: boolean) => Promise<void>;
}) {
  const insets = useSafeAreaInsets();
  const topPad = Math.max(insets.top, Platform.OS === 'android' ? (StatusBar.currentHeight || 28) + 8 : 12);
  const botPad = Math.max(insets.bottom, 20);

  const [rememberMe, setRememberMe] = useState(true);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState('');

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(18)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 420, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 420, useNativeDriver: true }),
    ]).start();
  }, [fadeAnim, slideAnim]);

  const handleGoogleSignIn = async () => {
    if (googleBusy) return;
    setError('');
    setGoogleBusy(true);
    try {
      const redirectUri = 'jobmama://auth';
      const res = await WebBrowser.openAuthSessionAsync(`${WEB_URL}/?mobile_auth=1`, redirectUri);
      if (res.type === 'success' && res.url) {
        const queryPart = res.url.split('?')[1] || '';
        const params = new URLSearchParams(queryPart);
        const token = params.get('token');
        if (!token) {
          setError(
            tr(
              lang,
              'সাইন-ইন টোকেন পাওয়া যায়নি। দয়া করে আবার চেষ্টা করুন।',
              'Sign-in token was not received. Please try again.'
            )
          );
          return;
        }
        const me = await apiFetch<AuthUser>('/me', token);
        await onAuthenticated(token, me, rememberMe);
      } else if (res.type !== 'cancel' && res.type !== 'dismiss') {
        setError(tr(lang, 'সাইন-ইন সম্পন্ন হয়নি। আবার চেষ্টা করুন।', 'Sign-in did not complete.'));
      }
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : tr(lang, 'সাইন-ইন ব্যর্থ হয়েছে। ইন্টারনেট সংযোগ পরীক্ষা করুন।', 'Sign-in failed. Check connection.')
      );
    } finally {
      setGoogleBusy(false);
    }
  };

  const features = [
    {
      icon: ShieldCheck,
      color: '#4F46E5',
      bg: dark ? '#1E1B4B' : '#EEF2FF',
      bn: '১,২৫০+ যাচাইকৃত সরকারি, ব্যাংক ও বেসরকারি চাকরির সার্কুলার',
      en: '1,250+ verified Government, Bank & Private job circulars',
    },
    {
      icon: GraduationCap,
      color: '#059669',
      bg: dark ? '#064E3B' : '#ECFDF5',
      bn: 'JobMama Academy — ১৬টি পরীক্ষার পূর্ণ সিলেবাস ও ফ্রি ভিডিও ক্লাস',
      en: 'JobMama Academy — 16 exams full syllabus & free video classes',
    },
    {
      icon: Trophy,
      color: '#D97706',
      bg: dark ? '#451A03' : '#FFFBEB',
      bn: 'লাইভ ডেইলি কুইজ, AI মক ভাইভা, স্টাডি রিলস ও আজকের পত্রিকা',
      en: 'Live Daily Quiz, AI Mock Viva, Study Reels & Daily Newspapers',
    },
    {
      icon: Bell,
      color: '#0284C7',
      bg: dark ? '#0C4A6E' : '#F0F9FF',
      bn: 'আপনার শিক্ষাগত যোগ্যতার সাথে মিললেই তাৎক্ষণিক নোটিফিকেশন',
      en: 'Instant personalized notifications when a job matches your profile',
    },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg, paddingTop: topPad }}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: botPad + 16 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Utility Row */}
        <View style={styles.topRow}>
          <View style={styles.brandRow}>
            <Image source={require('../assets/jobmama-icon.png')} style={styles.brandIcon} />
            <View>
              <Text style={[styles.brandName, { color: theme.text }]}>JobMama</Text>
              <Text style={[styles.brandTag, { color: theme.textMuted }]}>
                {tr(lang, 'আপনার ক্যারিয়ার সঙ্গী', 'Your Career Companion')}
              </Text>
            </View>
          </View>
          <View style={styles.topBtns}>
            <Pressable
              onPress={onToggleTheme}
              style={[styles.pillBtn, { backgroundColor: theme.card, borderColor: theme.border }]}
            >
              {dark ? <Sun size={16} color={theme.warning} /> : <Moon size={16} color={theme.textSub} />}
            </Pressable>
            <Pressable
              onPress={onToggleLang}
              style={[styles.pillBtn, { backgroundColor: theme.card, borderColor: theme.border }]}
            >
              <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 12 }}>
                {lang === 'bn' ? 'EN' : 'বাংলা'}
              </Text>
            </Pressable>
          </View>
        </View>

        <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
          {/* Hero Banner */}
          <View style={styles.heroCard}>
            <View style={styles.heroPill}>
              <Sparkles size={13} color="#A5F3FC" />
              <Text style={styles.heroPillText}>
                {tr(lang, 'অ্যাপ ব্যবহার করতে লগইন বাধ্যতামূলক', 'Sign in required to access JobMama')}
              </Text>
            </View>
            <Text style={styles.heroTitle}>
              {tr(
                lang,
                'JobMama অ্যাপে স্বাগতম!\nক্যারিয়ার প্রস্তুতি শুরু করুন',
                'Welcome to JobMama!\nStart Your Career Journey'
              )}
            </Text>
            <Text style={styles.heroSub}>
              {tr(
                lang,
                'ওয়েবসাইট ও অ্যাপে একই Google অ্যাকাউন্ট দিয়ে আপনার প্রোফাইল, সংরক্ষিত চাকরি ও শেখার অগ্রগতি সিঙ্ক থাকবে।',
                'Your profile, saved jobs, and learning progress stay synced across Website and App.'
              )}
            </Text>
          </View>

          {/* Main Login Card */}
          <View style={[styles.loginCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.cardHeading, { color: theme.text }]}>
              {tr(lang, '১ ক্লিকে নিরাপদ সাইন ইন', 'Secure One-Tap Sign In')}
            </Text>

            {features.map((f, i) => {
              const Icon = f.icon;
              return (
                <View key={i} style={styles.featureRow}>
                  <View style={[styles.featureIconBox, { backgroundColor: f.bg }]}>
                    <Icon size={17} color={f.color} />
                  </View>
                  <Text style={[styles.featureText, { color: theme.textSub }]}>
                    {lang === 'en' ? f.en : f.bn}
                  </Text>
                </View>
              );
            })}

            <View style={[styles.rememberRow, { borderTopColor: theme.border }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={16} color={theme.success} />
                <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '600' }}>
                  {tr(lang, 'লগইন সেশন মনে রাখুন', 'Keep me signed in')}
                </Text>
              </View>
              <Switch
                value={rememberMe}
                onValueChange={setRememberMe}
                trackColor={{ false: theme.border, true: theme.primary }}
                thumbColor="#FFFFFF"
              />
            </View>

            {Boolean(error) && (
              <View style={[styles.errBox, { backgroundColor: theme.dangerBg }]}>
                <Text style={{ color: theme.danger, fontSize: 13, fontWeight: '600' }}>{error}</Text>
              </View>
            )}

            <Pressable
              onPress={handleGoogleSignIn}
              disabled={googleBusy}
              style={({ pressed }) => [
                styles.googleCta,
                { backgroundColor: theme.primary, opacity: pressed || googleBusy ? 0.85 : 1 },
              ]}
            >
              {googleBusy ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <View style={styles.gCircle}>
                    <Text style={styles.gLetter}>G</Text>
                  </View>
                  <Text style={styles.googleCtaText}>
                    {tr(lang, 'Google দিয়ে সাইন ইন করুন', 'Continue with Google')}
                  </Text>
                </>
              )}
            </Pressable>

            <Text style={[styles.privacyNote, { color: theme.textMuted }]}>
              {tr(
                lang,
                'আপনার Google পাসওয়ার্ড কখনোই শেয়ার বা সংরক্ষণ করা হয় না।',
                'Your Google password is never shared or stored.'
              )}
            </Text>
          </View>
        </Animated.View>
      </ScrollView>
    </View>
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
  const insets = useSafeAreaInsets();
  const topPad = Math.max(insets.top, Platform.OS === 'android' ? (StatusBar.currentHeight || 28) + 8 : 12);
  const botPad = Math.max(insets.bottom, 20);

  const [name, setName] = useState(initialName || '');
  const [dob, setDob] = useState(initialProfile.birthDate || '');
  const [district, setDistrict] = useState(initialProfile.district || '');
  const [eduLevel, setEduLevel] = useState<EducationLevel>(
    initialProfile.education?.[0]?.level || 'bachelors'
  );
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
          preferredDistricts: district.trim()
            ? [district.trim()]
            : initialProfile.jobPreferences.preferredDistricts,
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
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1, backgroundColor: theme.bg, paddingTop: topPad }}
    >
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: botPad + 20 }]}>
        <Text style={[styles.setupTitle, { color: theme.text }]}>
          {tr(lang, 'আপনার যোগ্যতা সেটআপ করুন', 'Set Up Your Qualifications')}
        </Text>
        <Text style={[styles.setupSub, { color: theme.textMuted }]}>
          {tr(
            lang,
            'সঠিক চাকরির ম্যাচিং ও নোটিফিকেশন পেতে নিচের তথ্যগুলো পূরণ করুন।',
            'Complete these details to get accurate job matches and alerts.'
          )}
        </Text>

        <View style={[styles.loginCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.label, { color: theme.text }]}>{tr(lang, 'পূর্ণ নাম', 'Full Name')}</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder={tr(lang, 'আপনার নাম', 'Your full name')}
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
          />

          <Text style={[styles.label, { color: theme.text }]}>
            {tr(lang, 'জন্মতারিখ (YYYY-MM-DD)', 'Date of Birth (YYYY-MM-DD)')}
          </Text>
          <TextInput
            value={dob}
            onChangeText={setDob}
            placeholder="1999-06-15"
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
          />

          <Text style={[styles.label, { color: theme.text }]}>{tr(lang, 'স্থায়ী জেলা', 'District')}</Text>
          <TextInput
            value={district}
            onChangeText={setDistrict}
            placeholder={tr(lang, 'যেমন: ঢাকা, চট্টগ্রাম', 'e.g. Dhaka')}
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
          />

          <Text style={[styles.label, { color: theme.text }]}>
            {tr(lang, 'সর্বোচ্চ শিক্ষাগত যোগ্যতা', 'Highest Education')}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
            {GENERAL_EDUCATION_LEVELS.slice(0, 8).map((lv) => {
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

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: theme.text }]}>GPA / CGPA</Text>
              <TextInput
                value={gpa}
                onChangeText={setGpa}
                keyboardType="decimal-pad"
                placeholder="3.50"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: theme.text }]}>{tr(lang, 'পাশের সাল', 'Passing Year')}</Text>
              <TextInput
                value={passingYear}
                onChangeText={setPassingYear}
                keyboardType="number-pad"
                placeholder="2024"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
              />
            </View>
          </View>

          <Text style={[styles.label, { color: theme.text }]}>{tr(lang, 'বিষয় / বিভাগ', 'Subject / Major')}</Text>
          <TextInput
            value={subject}
            onChangeText={setSubject}
            placeholder={tr(lang, 'যেমন: বাংলা, CSE, অর্থনীতি', 'e.g. CSE, Economics')}
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
          />

          <Pressable
            onPress={handleSave}
            disabled={busy}
            style={[styles.googleCta, { backgroundColor: theme.primary, marginTop: 6 }]}
          >
            {busy ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.googleCtaText}>
                {tr(lang, 'সংরক্ষণ করে অ্যাপে প্রবেশ করুন', 'Save & Enter App')}
              </Text>
            )}
          </Pressable>

          <Pressable onPress={onSkip} style={{ alignItems: 'center', paddingVertical: 12 }}>
            <Text style={{ color: theme.textMuted, fontSize: 13, fontWeight: '700' }}>
              {tr(lang, 'এখন স্কিপ করুন →', 'Skip for now →')}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  splashWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  splashCenter: { alignItems: 'center' },
  splashLogoRing: {
    width: 96,
    height: 96,
    borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  splashLogo: { width: 64, height: 64 },
  splashTitle: { color: '#FFFFFF', fontSize: 30, fontWeight: '900', letterSpacing: 0.4 },
  splashSub: { color: '#C7D2FE', fontSize: 14, fontWeight: '600', marginTop: 6 },

  scroll: { paddingHorizontal: 16, paddingTop: 6 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandIcon: { width: 38, height: 38, borderRadius: 11 },
  brandName: { fontSize: 19, fontWeight: '900' },
  brandTag: { fontSize: 11, fontWeight: '600' },
  topBtns: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pillBtn: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  heroCard: {
    backgroundColor: '#2E2A85',
    borderRadius: 22,
    padding: 20,
    marginBottom: 14,
  },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    marginBottom: 12,
  },
  heroPillText: { color: '#E0E7FF', fontSize: 11, fontWeight: '700' },
  heroTitle: { color: '#FFFFFF', fontSize: 22, fontWeight: '900', lineHeight: 30, marginBottom: 8 },
  heroSub: { color: '#C7D2FE', fontSize: 13, lineHeight: 19 },

  loginCard: { borderRadius: 22, borderWidth: 1, padding: 18 },
  cardHeading: { fontSize: 16, fontWeight: '800', marginBottom: 14 },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  featureIconBox: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  featureText: { flex: 1, fontSize: 13, lineHeight: 19, fontWeight: '600' },

  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: 12,
    marginTop: 4,
    marginBottom: 14,
  },
  errBox: { borderRadius: 12, padding: 12, marginBottom: 12 },

  googleCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    borderRadius: 15,
    paddingVertical: 15,
  },
  gCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gLetter: { color: '#EA4335', fontWeight: '900', fontSize: 15 },
  googleCtaText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  privacyNote: { fontSize: 11, textAlign: 'center', marginTop: 12, lineHeight: 16 },

  setupTitle: { fontSize: 22, fontWeight: '900', marginBottom: 4 },
  setupSub: { fontSize: 13, lineHeight: 19, marginBottom: 14 },
  label: { fontSize: 13, fontWeight: '700', marginBottom: 6 },
  input: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 13, paddingVertical: 11, fontSize: 14, marginBottom: 12 },
  levelChip: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 20, borderWidth: 1, marginRight: 8 },
});
