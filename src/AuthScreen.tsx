import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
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
import { CinematicTitle, FloatingOrb, GradientBox, PressScale, PulseRing, Reveal, ShimmerSweep } from './motion';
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

/* ─────────────── Cinematic splash ─────────────── */
export function SplashScreenView({ theme, lang }: { theme: AppTheme; lang: Lang }) {
  const logo = useRef(new Animated.Value(0)).current;
  const title = useRef(new Animated.Value(0)).current;
  const sub = useRef(new Animated.Value(0)).current;
  const line = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.timing(logo, { toValue: 1, duration: 850, easing: Easing.bezier(0.16, 1, 0.3, 1), useNativeDriver: true }),
      Animated.parallel([
        Animated.timing(title, { toValue: 1, duration: 650, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(line, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
      ]),
      Animated.timing(sub, { toValue: 1, duration: 600, useNativeDriver: true }),
    ]).start();
  }, [logo, title, sub, line]);

  return (
    <GradientBox colors={['#0B1030', '#1E1B4B', '#312E81']} style={styles.splashWrap}>
      <FloatingOrb size={300} color="#6366F1" top={-80} left={-90} opacity={0.28} />
      <FloatingOrb size={260} color="#22D3EE" bottom={-70} right={-80} opacity={0.18} period={9000} />
      <View style={styles.splashCenter}>
        <View style={styles.splashLogoRing}>
          <PulseRing size={104} />
          <Animated.Image
            source={require('../assets/jobmama-logo-transparent.png')}
            resizeMode="contain"
            style={{
              width: 66,
              height: 66,
              opacity: logo,
              transform: [
                { scale: logo.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) },
                { rotate: logo.interpolate({ inputRange: [0, 1], outputRange: ['-18deg', '0deg'] }) },
              ],
            }}
          />
        </View>
        <Animated.Text
          style={[
            styles.splashTitle,
            {
              opacity: title,
              letterSpacing: title.interpolate({ inputRange: [0, 1], outputRange: [10, 1.5] }),
              transform: [{ translateY: title.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
            },
          ]}
        >
          JobMama
        </Animated.Text>
        <Animated.View
          style={{
            height: 2,
            borderRadius: 1,
            backgroundColor: '#818CF8',
            marginTop: 10,
            width: line.interpolate({ inputRange: [0, 1], outputRange: [0, 150] }),
          }}
        />
        <Animated.Text style={[styles.splashSub, { opacity: sub }]}>
          {tr(lang, 'আপনার ক্যারিয়ার সঙ্গী', 'Your Career Companion')}
        </Animated.Text>
        <ActivityIndicator size="small" color="#A5B4FC" style={{ marginTop: 30 }} />
      </View>
    </GradientBox>
  );
}

/* ─────────────── Cinematic login ─────────────── */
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

  const handleGoogleSignIn = async () => {
    if (googleBusy) return;
    setError('');
    setGoogleBusy(true);
    try {
      const res = await WebBrowser.openAuthSessionAsync(`${WEB_URL}/?mobile_auth=1`, 'jobmama://auth');
      if (res.type === 'success' && res.url) {
        const params = new URLSearchParams(res.url.split('?')[1] || '');
        const token = params.get('token');
        if (!token) {
          setError(tr(lang, 'সাইন-ইন টোকেন পাওয়া যায়নি। আবার চেষ্টা করুন।', 'Sign-in token was not received. Please try again.'));
          return;
        }
        const me = await apiFetch<AuthUser>('/me', token);
        await onAuthenticated(token, me, rememberMe);
      } else if (res.type !== 'cancel' && res.type !== 'dismiss') {
        setError(tr(lang, 'সাইন-ইন সম্পন্ন হয়নি। আবার চেষ্টা করুন।', 'Sign-in did not complete.'));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : tr(lang, 'সাইন-ইন ব্যর্থ হয়েছে।', 'Sign-in failed.'));
    } finally {
      setGoogleBusy(false);
    }
  };

  const features = [
    { icon: ShieldCheck, color: '#818CF8', bn: '১,২৫০+ যাচাইকৃত সরকারি, ব্যাংক ও বেসরকারি সার্কুলার', en: '1,250+ verified Govt, Bank & Private circulars' },
    { icon: GraduationCap, color: '#34D399', bn: '১৬টি পরীক্ষার পূর্ণ সিলেবাস ও ফ্রি ভিডিও ক্লাস', en: '16 exams full syllabus & free video classes' },
    { icon: Trophy, color: '#FBBF24', bn: 'লাইভ কুইজ, AI ভয়েস ভাইভা, স্টাডি রিলস ও পত্রিকা', en: 'Live quiz, AI voice viva, study reels & papers' },
    { icon: Bell, color: '#38BDF8', bn: 'যোগ্যতা মিললেই তাৎক্ষণিক পার্সোনাল নোটিফিকেশন', en: 'Instant personalized alerts when a job matches you' },
  ];

  return (
    <GradientBox colors={['#0B1030', '#1E1B4B', '#2E2A85']} style={{ flex: 1 }} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }}>
      <FloatingOrb size={320} color="#6366F1" top={-110} left={-100} opacity={0.32} />
      <FloatingOrb size={250} color="#22D3EE" top={240} right={-120} opacity={0.16} period={8800} />
      <FloatingOrb size={280} color="#A855F7" bottom={-100} left={-60} opacity={0.2} period={10000} />

      <ScrollView
        contentContainerStyle={{ paddingTop: topPad + 6, paddingBottom: botPad + 18, paddingHorizontal: 18 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Reveal delay={0}>
          <View style={styles.topRow}>
            <View style={styles.brandRow}>
              <View style={styles.brandIconWrap}>
                <PulseRing size={42} color="rgba(165,180,252,0.45)" />
                <Image source={require('../assets/jobmama-icon.png')} style={styles.brandIcon} />
              </View>
              <View>
                <Text style={styles.brandName}>JobMama</Text>
                <Text style={styles.brandTag}>{tr(lang, 'আপনার ক্যারিয়ার সঙ্গী', 'Your Career Companion')}</Text>
              </View>
            </View>
            <View style={styles.topBtns}>
              <PressScale onPress={onToggleTheme} style={styles.glassBtn}>
                {dark ? <Sun size={16} color="#FBBF24" /> : <Moon size={16} color="#E0E7FF" />}
              </PressScale>
              <PressScale onPress={onToggleLang} style={styles.glassBtn}>
                <Text style={{ color: '#E0E7FF', fontWeight: '700', fontSize: 12 }}>{lang === 'bn' ? 'EN' : 'বাংলা'}</Text>
              </PressScale>
            </View>
          </View>
        </Reveal>

        <Reveal delay={150} distance={30}>
          <View style={styles.hero}>
            <View style={styles.heroPill}>
              <Sparkles size={13} color="#A5F3FC" />
              <Text style={styles.heroPillText}>{tr(lang, 'শুরু করতে সাইন ইন করুন', 'Sign in to begin')}</Text>
            </View>
            <CinematicTitle
              text={tr(lang, 'আপনার স্বপ্নের চাকরি, এখন আপনার হাতের মুঠোয়', 'Your dream job, now in the palm of your hand')}
              style={styles.heroTitle}
              delay={420}
              step={110}
            />
            <Text style={styles.heroSub}>
              {tr(
                lang,
                'একই Google অ্যাকাউন্টে ওয়েবসাইট ও অ্যাপ সিঙ্ক থাকবে — প্রোফাইল, সংরক্ষিত চাকরি ও শেখার অগ্রগতিসহ।',
                'One Google account keeps website and app in sync — profile, saved jobs and learning progress.'
              )}
            </Text>
          </View>
        </Reveal>

        <Reveal delay={350} distance={34}>
          <View style={styles.glassCard}>
            {features.map((f, i) => {
              const Icon = f.icon;
              return (
                <Reveal key={i} delay={650 + i * 130} distance={14} duration={500}>
                  <View style={styles.featureRow}>
                    <View style={[styles.featureIconBox, { backgroundColor: 'rgba(255,255,255,0.08)' }]}>
                      <Icon size={17} color={f.color} />
                    </View>
                    <Text style={styles.featureText}>{lang === 'en' ? f.en : f.bn}</Text>
                  </View>
                </Reveal>
              );
            })}

            <View style={styles.rememberRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <CheckCircle2 size={16} color="#34D399" />
                <Text style={{ color: '#C7D2FE', fontSize: 13, fontWeight: '600' }}>
                  {tr(lang, 'লগইন সেশন মনে রাখুন', 'Keep me signed in')}
                </Text>
              </View>
              <Switch
                value={rememberMe}
                onValueChange={setRememberMe}
                trackColor={{ false: 'rgba(255,255,255,0.18)', true: '#6366F1' }}
                thumbColor="#FFFFFF"
              />
            </View>

            {Boolean(error) && (
              <View style={styles.errBox}>
                <Text style={{ color: '#FECACA', fontSize: 13, fontWeight: '600' }}>{error}</Text>
              </View>
            )}

            <PressScale onPress={handleGoogleSignIn} disabled={googleBusy} style={styles.googleCta}>
              <ShimmerSweep width={360} />
              {googleBusy ? (
                <ActivityIndicator size="small" color="#312E81" />
              ) : (
                <>
                  <View style={styles.gCircle}>
                    <Text style={styles.gLetter}>G</Text>
                  </View>
                  <Text style={styles.googleCtaText}>{tr(lang, 'Google দিয়ে সাইন ইন করুন', 'Continue with Google')}</Text>
                </>
              )}
            </PressScale>

            <Text style={styles.privacyNote}>
              {tr(lang, 'আপনার Google পাসওয়ার্ড কখনোই শেয়ার বা সংরক্ষণ করা হয় না।', 'Your Google password is never shared or stored.')}
            </Text>
          </View>
        </Reveal>
      </ScrollView>
    </GradientBox>
  );
}

/* ─────────────── Profile setup ─────────────── */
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

  const input = [styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }];

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: theme.bg }}>
      <GradientBox colors={['#1E1B4B', '#2E2A85']} style={{ paddingTop: topPad + 10, paddingBottom: 26, paddingHorizontal: 18 }}>
        <FloatingOrb size={200} color="#6366F1" top={-60} right={-50} opacity={0.3} />
        <Reveal>
          <Text style={styles.setupTitle}>{tr(lang, 'আপনার যোগ্যতা সেটআপ করুন', 'Set Up Your Qualifications')}</Text>
          <Text style={styles.setupSub}>
            {tr(lang, 'সঠিক চাকরির ম্যাচিং ও নোটিফিকেশন পেতে তথ্যগুলো পূরণ করুন।', 'Complete these details for accurate job matches and alerts.')}
          </Text>
        </Reveal>
      </GradientBox>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: botPad + 24 }} keyboardShouldPersistTaps="handled">
        <Reveal delay={120}>
          <View style={[styles.formCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.label, { color: theme.text }]}>{tr(lang, 'পূর্ণ নাম', 'Full Name')}</Text>
            <TextInput value={name} onChangeText={setName} placeholder={tr(lang, 'আপনার নাম', 'Your full name')} placeholderTextColor={theme.textMuted} style={input} />

            <Text style={[styles.label, { color: theme.text }]}>{tr(lang, 'জন্মতারিখ (YYYY-MM-DD)', 'Date of Birth (YYYY-MM-DD)')}</Text>
            <TextInput value={dob} onChangeText={setDob} placeholder="1999-06-15" placeholderTextColor={theme.textMuted} style={input} />

            <Text style={[styles.label, { color: theme.text }]}>{tr(lang, 'স্থায়ী জেলা', 'District')}</Text>
            <TextInput value={district} onChangeText={setDistrict} placeholder={tr(lang, 'যেমন: ঢাকা, চট্টগ্রাম', 'e.g. Dhaka')} placeholderTextColor={theme.textMuted} style={input} />

            <Text style={[styles.label, { color: theme.text }]}>{tr(lang, 'সর্বোচ্চ শিক্ষাগত যোগ্যতা', 'Highest Education')}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
              {GENERAL_EDUCATION_LEVELS.slice(0, 8).map((lv) => {
                const active = eduLevel === lv.id;
                return (
                  <PressScale
                    key={lv.id}
                    onPress={() => setEduLevel(lv.id)}
                    style={[styles.levelChip, { backgroundColor: active ? theme.primary : theme.chipBg, borderColor: active ? theme.primary : theme.border }]}
                  >
                    <Text style={{ color: active ? '#FFFFFF' : theme.text, fontSize: 12, fontWeight: '700' }}>{lv.label}</Text>
                  </PressScale>
                );
              })}
            </ScrollView>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.label, { color: theme.text }]}>GPA / CGPA</Text>
                <TextInput value={gpa} onChangeText={setGpa} keyboardType="decimal-pad" placeholder="3.50" placeholderTextColor={theme.textMuted} style={input} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.label, { color: theme.text }]}>{tr(lang, 'পাশের সাল', 'Passing Year')}</Text>
                <TextInput value={passingYear} onChangeText={setPassingYear} keyboardType="number-pad" placeholder="2024" placeholderTextColor={theme.textMuted} style={input} />
              </View>
            </View>

            <Text style={[styles.label, { color: theme.text }]}>{tr(lang, 'বিষয় / বিভাগ', 'Subject / Major')}</Text>
            <TextInput value={subject} onChangeText={setSubject} placeholder={tr(lang, 'যেমন: বাংলা, CSE, অর্থনীতি', 'e.g. CSE, Economics')} placeholderTextColor={theme.textMuted} style={input} />

            <PressScale onPress={handleSave} disabled={busy} style={[styles.saveCta, { backgroundColor: theme.primary }]}>
              <ShimmerSweep width={340} />
              {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.saveCtaText}>{tr(lang, 'সংরক্ষণ করে অ্যাপে প্রবেশ করুন', 'Save & Enter App')}</Text>}
            </PressScale>

            <Pressable onPress={onSkip} style={{ alignItems: 'center', paddingVertical: 12 }}>
              <Text style={{ color: theme.textMuted, fontSize: 13, fontWeight: '700' }}>{tr(lang, 'এখন স্কিপ করুন →', 'Skip for now →')}</Text>
            </Pressable>
          </View>
        </Reveal>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  splashWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  splashCenter: { alignItems: 'center' },
  splashLogoRing: {
    width: 104,
    height: 104,
    borderRadius: 32,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  splashTitle: { color: '#FFFFFF', fontSize: 34, fontWeight: '900' },
  splashSub: { color: '#C7D2FE', fontSize: 14, fontWeight: '600', marginTop: 12, letterSpacing: 0.4 },

  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  brandIconWrap: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  brandIcon: { width: 40, height: 40, borderRadius: 12 },
  brandName: { color: '#FFFFFF', fontSize: 20, fontWeight: '900' },
  brandTag: { color: '#A5B4FC', fontSize: 11, fontWeight: '600' },
  topBtns: { flexDirection: 'row', gap: 8 },
  glassBtn: {
    height: 36,
    minWidth: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  hero: { marginBottom: 18 },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 20,
    marginBottom: 14,
  },
  heroPillText: { color: '#E0E7FF', fontSize: 11.5, fontWeight: '700' },
  heroTitle: { color: '#FFFFFF', fontSize: 28, fontWeight: '900', lineHeight: 38, marginBottom: 10 },
  heroSub: { color: '#C7D2FE', fontSize: 13.5, lineHeight: 21 },

  glassCard: {
    borderRadius: 26,
    padding: 18,
    backgroundColor: 'rgba(255,255,255,0.09)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  featureIconBox: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  featureText: { flex: 1, color: '#E0E7FF', fontSize: 13.5, lineHeight: 20, fontWeight: '600' },

  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.12)',
    paddingTop: 12,
    marginTop: 4,
    marginBottom: 14,
  },
  errBox: { borderRadius: 12, padding: 12, marginBottom: 12, backgroundColor: 'rgba(220,38,38,0.25)' },

  googleCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    borderRadius: 16,
    paddingVertical: 16,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    elevation: 6,
  },
  gCircle: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  gLetter: { color: '#EA4335', fontWeight: '900', fontSize: 15 },
  googleCtaText: { color: '#1E1B4B', fontSize: 15.5, fontWeight: '800' },
  privacyNote: { color: '#A5B4FC', fontSize: 11.5, textAlign: 'center', marginTop: 13, lineHeight: 17 },

  setupTitle: { color: '#FFFFFF', fontSize: 23, fontWeight: '900', marginBottom: 4 },
  setupSub: { color: '#C7D2FE', fontSize: 13, lineHeight: 19 },
  formCard: { borderRadius: 22, borderWidth: 1, padding: 18 },
  label: { fontSize: 13, fontWeight: '700', marginBottom: 6 },
  input: { borderRadius: 13, borderWidth: 1, paddingHorizontal: 13, paddingVertical: 11, fontSize: 14, marginBottom: 12 },
  levelChip: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 20, borderWidth: 1, marginRight: 8 },
  saveCta: { borderRadius: 15, paddingVertical: 15, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', marginTop: 6 },
  saveCtaText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
});
