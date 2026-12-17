import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  Share,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { WebView } from 'react-native-webview';
import {
  blankProfile,
  classifyJob,
  normalizeProfile,
  type EducationLevel,
  type ProfileData,
} from '../src/profileModel';
import { GENERAL_EDUCATION_LEVELS } from '../src/qualificationCatalog';
import { apiFetch, authErrorText, bnNum, getGreeting, todayDhakaIso } from './src/api';
import { AuthScreen, ProfileSetupScreen, SplashScreenView, type AuthUser } from './src/AuthScreen';
import { AcademyScreen } from './src/AcademyScreen';
import { ReelsScreen } from './src/ReelsScreen';
import {
  AdminScreen,
  CalendarScreen,
  MentorScreen,
  NewspapersScreen,
  QuizScreen,
  VaultScreen,
  type VaultItem,
} from './src/ExtrasScreens';
import { DARK_THEME, LIGHT_THEME, tr, type Lang } from './src/theme';

WebBrowser.maybeCompleteAuthSession();

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

const TOKEN_KEY = 'jobmama-session-token';
const THEME_KEY = 'jobmama-theme-dark';
const LANG_KEY = 'jobmama-lang';
const CACHE_JOBS_KEY = 'jobmama-cache-jobs-v2';

type TabId = 'হোম' | 'চাকরি' | 'একাডেমি' | 'নোটিফিকেশন' | 'প্রোফাইল';
type SubRoute =
  | null
  | 'পত্রিকা'
  | 'ক্যালেন্ডার'
  | 'কুইজ'
  | 'রিলস'
  | 'ভাইভা'
  | 'মেন্টর'
  | 'ভল্ট'
  | 'অ্যাডমিন';

type JobItem = {
  id?: string;
  title: string;
  organization?: string;
  category?: string;
  district?: string;
  location?: string;
  salary?: string;
  vacancies?: string | number;
  education?: string;
  deadline?: string;
  published_at?: string;
  source_url: string;
  apply_url?: string;
  circular_url?: string;
  verified?: boolean;
  job_grade?: number | null;
  employment_type?: string;
  summary?: string;
  requirements_json?: string | null;
};

type NotificationItem = {
  id: string;
  title: string;
  body: string;
  job_url?: string | null;
  source_url?: string | null;
  category?: string;
  read_at?: number | null;
  created_at: number;
};

type TrackedApp = {
  id: string;
  title: string;
  organization?: string;
  source_url: string;
  status: string;
  dateApplied: string;
};

type PrivateData = {
  savedJobUrls: string[];
  applications: TrackedApp[];
  vault: VaultItem[];
};

type NotifSettings = {
  frequency: 'instant' | 'daily';
  quietHours: { enabled: boolean; start: string; end: string };
  channels: { inApp: boolean; browserPush: boolean; email: boolean };
  categories: {
    government: boolean;
    bank: boolean;
    private: boolean;
    deadline: boolean;
    exam: boolean;
    academy: boolean;
  };
};

const DEFAULT_NOTIF_SETTINGS: NotifSettings = {
  frequency: 'instant',
  quietHours: { enabled: true, start: '22:00', end: '07:00' },
  channels: { inApp: true, browserPush: true, email: false },
  categories: { government: true, bank: true, private: true, deadline: true, exam: true, academy: true },
};

const TABS: { id: TabId; bn: string; en: string; icon: string }[] = [
  { id: 'হোম', bn: 'হোম', en: 'Home', icon: '⌂' },
  { id: 'চাকরি', bn: 'চাকরি', en: 'Jobs', icon: '⌕' },
  { id: 'একাডেমি', bn: 'একাডেমি', en: 'Academy', icon: '🎓' },
  { id: 'নোটিফিকেশন', bn: 'নোটিফিকেশন', en: 'Alerts', icon: '🔔' },
  { id: 'প্রোফাইল', bn: 'প্রোফাইল', en: 'Profile', icon: '👤' },
];

export default function App() {
  const [booting, setBooting] = useState(true);
  const [dark, setDark] = useState(false);
  const [lang, setLang] = useState<Lang>('bn');
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [needsSetup, setNeedsSetup] = useState(false);

  const [tab, setTab] = useState<TabId>('হোম');
  const [subRoute, setSubRoute] = useState<SubRoute>(null);

  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [jobsLoading, setJobsLoading] = useState(false);
  const [jobsError, setJobsError] = useState(false);
  const [profile, setProfile] = useState<ProfileData>(() => blankProfile);
  const [privateData, setPrivateData] = useState<PrivateData>({ savedJobUrls: [], applications: [], vault: [] });
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notifSettings, setNotifSettings] = useState<NotifSettings>(DEFAULT_NOTIF_SETTINGS);
  const [upcomingExams, setUpcomingExams] = useState<{ title: string; date: string }[]>([]);
  const [pushToken, setPushToken] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Job search & filters
  const [searchQuery, setSearchQuery] = useState('');
  const [jobFilter, setJobFilter] = useState<'all' | 'eligible' | 'government' | 'bank' | 'private' | 'ngo'>('all');
  const [districtFilter, setDistrictFilter] = useState('');
  const [eduFilter, setEduFilter] = useState('');
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [selectedJob, setSelectedJob] = useState<JobItem | null>(null);
  const [circularUrl, setCircularUrl] = useState<string | null>(null);

  // Profile modals
  const [eduModalOpen, setEduModalOpen] = useState(false);
  const [newEduLevel, setNewEduLevel] = useState<EducationLevel>('bachelors');
  const [newEduGpa, setNewEduGpa] = useState('');
  const [newEduSubj, setNewEduSubj] = useState('');
  const [newEduYear, setNewEduYear] = useState('');
  const [passModalOpen, setPassModalOpen] = useState(false);
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [passMsg, setPassMsg] = useState('');

  const theme = dark ? DARK_THEME : LIGHT_THEME;
  const subRouteRef = useRef<SubRoute>(null);
  subRouteRef.current = subRoute;

  // Load saved preferences & session at boot
  useEffect(() => {
    void (async () => {
      try {
        const [savedDark, savedLang, savedToken, cachedJobs] = await Promise.all([
          AsyncStorage.getItem(THEME_KEY),
          AsyncStorage.getItem(LANG_KEY),
          SecureStore.getItemAsync(TOKEN_KEY),
          AsyncStorage.getItem(CACHE_JOBS_KEY),
        ]);
        if (savedDark === '1') setDark(true);
        if (savedLang === 'en') setLang('en');
        if (cachedJobs) {
          const parsed = JSON.parse(cachedJobs);
          if (Array.isArray(parsed)) setJobs(parsed);
        }
        if (savedToken) {
          try {
            const me = await apiFetch<AuthUser>('/me', savedToken);
            if (me?.id) {
              setToken(savedToken);
              setUser(me);
            } else {
              await SecureStore.deleteItemAsync(TOKEN_KEY);
            }
          } catch {
            // Keep token if offline, or clear if 401
            await SecureStore.deleteItemAsync(TOKEN_KEY);
          }
        }
      } finally {
        setTimeout(() => setBooting(false), 650);
      }
    })();
  }, []);

  // Hardware Android Back Button handling
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (circularUrl) {
        setCircularUrl(null);
        return true;
      }
      if (selectedJob) {
        setSelectedJob(null);
        return true;
      }
      if (subRouteRef.current) {
        setSubRoute(null);
        return true;
      }
      if (tab !== 'হোম') {
        setTab('হোম');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [circularUrl, selectedJob, tab]);

  // Register Push Notifications when logged in
  useEffect(() => {
    if (!token) return;
    void (async () => {
      try {
        if (Platform.OS === 'android') {
          await Notifications.setNotificationChannelAsync('jobmama-alerts', {
            name: 'JobMama Job & Exam Alerts',
            importance: Notifications.AndroidImportance.HIGH,
            sound: 'default',
          });
        }
        const { status: existing } = await Notifications.getPermissionsAsync();
        let finalStatus = existing;
        if (existing !== 'granted') {
          const req = await Notifications.requestPermissionsAsync();
          finalStatus = req.status;
        }
        if (finalStatus !== 'granted') return;
        const expoTok = await Notifications.getExpoPushTokenAsync().catch(() => null);
        if (expoTok?.data) {
          setPushToken(expoTok.data);
          await apiFetch('/me/mobile-push-token', token, {
            method: 'POST',
            body: JSON.stringify({
              token: expoTok.data,
              platform: Platform.OS,
              appVersion: '1.0.0',
            }),
          }).catch(() => {});
        }
      } catch { /* ignore on emulator without Play Services */ }
    })();
  }, [token]);

  // Notification Deep Linking
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as { jobUrl?: string; screen?: string } | undefined;
      if (data?.jobUrl) {
        const match = jobs.find((j) => j.source_url === data.jobUrl);
        if (match) {
          setTab('চাকরি');
          setSubRoute(null);
          setSelectedJob(match);
          return;
        }
      }
      setTab('নোটিফিকেশন');
      setSubRoute(null);
    });
    return () => sub.remove();
  }, [jobs]);

  const loadAllData = useCallback(async (authToken: string) => {
    setJobsLoading(true);
    setJobsError(false);
    try {
      const [jobsRes, profRes, dataRes, notifRes, setRes, calRes] = await Promise.all([
        apiFetch<{ jobs?: JobItem[] }>('/jobs', authToken),
        apiFetch<{ profile?: Partial<ProfileData>; education?: unknown[] }>('/me/profile', authToken).catch(() => ({})),
        apiFetch<{ data?: Partial<PrivateData> }>('/me/data', authToken).catch(() => ({})),
        apiFetch<{ notifications?: NotificationItem[] }>('/me/notifications', authToken).catch(() => ({})),
        apiFetch<{ settings?: Partial<NotifSettings> }>('/me/notification-settings', authToken).catch(() => ({})),
        apiFetch<{ exams?: { title: string; timelines?: { start_date: string; date_status?: string }[] }[] }>('/exam-calendar', authToken).catch(() => ({})),
      ]);

      const jobList = Array.isArray(jobsRes.jobs) ? jobsRes.jobs : [];
      setJobs(jobList);
      void AsyncStorage.setItem(CACHE_JOBS_KEY, JSON.stringify(jobList.slice(0, 600)));

      if (profRes && 'profile' in profRes && profRes.profile) {
        const normalized = normalizeProfile({
          ...blankProfile,
          ...profRes.profile,
          education: Array.isArray(profRes.education) && profRes.education.length ? (profRes.education as ProfileData['education']) : profRes.profile.education || [],
        });
        setProfile(normalized);
        if (!normalized.education?.length && !normalized.district) {
          setNeedsSetup(true);
        }
      }

      if (dataRes && 'data' in dataRes && dataRes.data) {
        setPrivateData({
          savedJobUrls: Array.isArray(dataRes.data.savedJobUrls) ? dataRes.data.savedJobUrls : [],
          applications: Array.isArray(dataRes.data.applications) ? dataRes.data.applications : [],
          vault: Array.isArray(dataRes.data.vault) ? dataRes.data.vault : [],
        });
      }

      if (notifRes && 'notifications' in notifRes && Array.isArray(notifRes.notifications)) {
        setNotifications(notifRes.notifications);
      }
      if (setRes && 'settings' in setRes && setRes.settings) {
        setNotifSettings((prev) => ({
          ...prev,
          ...setRes.settings,
          quietHours: { ...prev.quietHours, ...(setRes.settings?.quietHours || {}) },
          channels: { ...prev.channels, ...(setRes.settings?.channels || {}) },
          categories: { ...prev.categories, ...(setRes.settings?.categories || {}) },
        }));
      }
      if (calRes && 'exams' in calRes && Array.isArray(calRes.exams)) {
        const today = todayDhakaIso();
        const upcoming = calRes.exams
          .flatMap((e) =>
            (e.timelines || [])
              .filter((tl) => tl.start_date >= today)
              .map((tl) => ({ title: e.title, date: tl.start_date }))
          )
          .sort((a, b) => a.date.localeCompare(b.date))
          .slice(0, 4);
        setUpcomingExams(upcoming);
      }
    } catch {
      setJobsError(true);
    } finally {
      setJobsLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (token) void loadAllData(token);
  }, [token, loadAllData]);

  const handleAuthenticated = async (nextToken: string, nextUser: AuthUser, remember: boolean) => {
    if (remember) {
      await SecureStore.setItemAsync(TOKEN_KEY, nextToken);
    }
    setUser(nextUser);
    setToken(nextToken);
  };

  const handleLogout = async () => {
    if (!token) return;
    try {
      if (pushToken) {
        await apiFetch('/me/mobile-push-token', token, { method: 'DELETE', body: JSON.stringify({ token: pushToken }) }).catch(() => {});
      }
      await apiFetch('/auth/logout', token, { method: 'POST' }).catch(() => {});
    } finally {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
      setToken(null);
      setUser(null);
      setSubRoute(null);
      setTab('হোম');
      setNeedsSetup(false);
    }
  };

  const saveProfile = async (nextProfile: ProfileData, nextName?: string) => {
    if (!token) return;
    setProfile(nextProfile);
    if (nextName && user) {
      setUser({ ...user, name: nextName });
    }
    await apiFetch('/me/profile', token, {
      method: 'PUT',
      body: JSON.stringify({
        name: nextName || user?.name || '',
        profile: nextProfile,
        education: nextProfile.education,
      }),
    });
    // Recalculate server-side matching
    if (jobs.length) {
      await apiFetch('/me/job-matches', token, {
        method: 'PUT',
        body: JSON.stringify({
          items: jobs.slice(0, 1500).map((j) => ({ job_url: j.source_url })),
        }),
      }).catch(() => {});
    }
    setNeedsSetup(false);
  };

  const savePrivate = async (next: PrivateData) => {
    setPrivateData(next);
    if (!token) return;
    await apiFetch('/me/data', token, { method: 'PUT', body: JSON.stringify(next) }).catch(() => {});
  };

  const toggleSaveJob = (jobUrl: string) => {
    const exists = privateData.savedJobUrls.includes(jobUrl);
    const nextUrls = exists
      ? privateData.savedJobUrls.filter((u) => u !== jobUrl)
      : [jobUrl, ...privateData.savedJobUrls];
    void savePrivate({ ...privateData, savedJobUrls: nextUrls });
  };

  const applyJob = (job: JobItem) => {
    if (!privateData.applications.some((a) => a.source_url === job.source_url)) {
      const nextApp: TrackedApp = {
        id: `${Date.now()}`,
        title: job.title,
        organization: job.organization,
        source_url: job.source_url,
        status: 'আগ্রহী / আবেদন',
        dateApplied: todayDhakaIso(),
      };
      void savePrivate({ ...privateData, applications: [nextApp, ...privateData.applications] });
    }
    const target = job.apply_url || job.source_url;
    if (target) void Linking.openURL(target);
  };

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    void AsyncStorage.setItem(THEME_KEY, next ? '1' : '0');
  };

  const toggleLang = () => {
    const next: Lang = lang === 'bn' ? 'en' : 'bn';
    setLang(next);
    void AsyncStorage.setItem(LANG_KEY, next);
  };

  // Compute job classifications using shared profileModel logic
  const evaluatedJobs = useMemo(() => {
    return jobs.map((j) => {
      const match = classifyJob(j as never, profile);
      return { job: j, match };
    });
  }, [jobs, profile]);

  const eligibleJobs = useMemo(
    () => evaluatedJobs.filter((x) => x.match.status === 'eligible' || x.match.status === 'potential'),
    [evaluatedJobs]
  );

  const filteredJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const df = districtFilter.trim().toLowerCase();
    const ef = eduFilter.trim().toLowerCase();
    return evaluatedJobs.filter(({ job, match }) => {
      if (jobFilter === 'eligible' && match.status !== 'eligible' && match.status !== 'potential') return false;
      if (['government', 'bank', 'private', 'ngo'].includes(jobFilter)) {
        if ((job.category || '').toLowerCase() !== jobFilter) return false;
      }
      if (q) {
        const hay = `${job.title} ${job.organization || ''} ${job.district || ''} ${job.education || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (df && !(job.district || job.location || '').toLowerCase().includes(df)) return false;
      if (ef && !(job.education || '').toLowerCase().includes(ef)) return false;
      return true;
    });
  }, [evaluatedJobs, jobFilter, searchQuery, districtFilter, eduFilter]);

  const unreadCount = useMemo(() => notifications.filter((n) => !n.read_at).length, [notifications]);

  const profileCompletion = useMemo(() => {
    let pts = 0;
    if (user?.name?.trim()) pts += 25;
    if (profile.birthDate?.trim()) pts += 20;
    if (profile.district?.trim()) pts += 20;
    if (profile.education?.length) pts += 25;
    if (profile.skills?.trim() || profile.categories?.length) pts += 10;
    return Math.min(100, pts);
  }, [profile, user]);

  // 1. Splash Screen
  if (booting) {
    return (
      <>
        <StatusBar barStyle="light-content" backgroundColor={theme.navy} />
        <SplashScreenView theme={theme} lang={lang} />
      </>
    );
  }

  // 2. Mandatory Login Gate
  if (!token || !user) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
        <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} backgroundColor={theme.bg} />
        <AuthScreen theme={theme} lang={lang} onToggleLang={toggleLang} onAuthenticated={handleAuthenticated} />
      </SafeAreaView>
    );
  }

  // 3. First-time Profile Setup Wizard
  if (needsSetup) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
        <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} backgroundColor={theme.bg} />
        <ProfileSetupScreen
          theme={theme}
          lang={lang}
          initialName={user.name || ''}
          initialProfile={profile}
          onSave={(p, nextName) => saveProfile(p, nextName)}
          onSkip={() => setNeedsSetup(false)}
        />
      </SafeAreaView>
    );
  }

  const renderMatchBadge = (status: string) => {
    if (status === 'eligible') {
      return { text: tr(lang, 'যোগ্যতা মিলেছে', 'Eligible'), bg: theme.successBg, fg: theme.success };
    }
    if (status === 'potential') {
      return { text: tr(lang, 'আংশিক মিলেছে', 'Partial Match'), bg: theme.warningBg, fg: theme.warning };
    }
    if (status === 'ineligible') {
      return { text: tr(lang, 'যোগ্যতা মিলছে না', 'Not Eligible'), bg: theme.dangerBg, fg: theme.danger };
    }
    return { text: tr(lang, 'তথ্য যাচাই প্রয়োজন', 'Needs Verification'), bg: theme.chipBg, fg: theme.textMuted };
  };

  const renderJobCard = (item: { job: JobItem; match: ReturnType<typeof classifyJob> }) => {
    const { job, match } = item;
    const badge = renderMatchBadge(match.status);
    const saved = privateData.savedJobUrls.includes(job.source_url);
    return (
      <Pressable
        key={job.source_url}
        onPress={() => setSelectedJob(job)}
        style={[styles.jobCard, { backgroundColor: theme.card, borderColor: theme.border }]}
      >
        <View style={styles.jobCardTop}>
          <View style={[styles.orgAvatar, { backgroundColor: theme.cardAlt }]}>
            <Text style={{ color: theme.primary, fontWeight: '900', fontSize: 15 }}>
              {(job.organization || job.title || 'J').trim()[0]?.toUpperCase()}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.jobTitle, { color: theme.text }]} numberOfLines={2}>
              {job.title}
            </Text>
            <Text style={[styles.jobOrg, { color: theme.textMuted }]} numberOfLines={1}>
              {job.organization || tr(lang, 'সরকারি / বেসরকারি প্রতিষ্ঠান', 'Organization')}
            </Text>
          </View>
          <Pressable onPress={() => toggleSaveJob(job.source_url)} hitSlop={8}>
            <Text style={{ fontSize: 18, color: saved ? theme.primary : theme.textMuted }}>{saved ? '★' : '☆'}</Text>
          </Pressable>
        </View>

        <View style={styles.metaRow}>
          {job.deadline ? (
            <View style={[styles.metaPill, { backgroundColor: theme.chipBg }]}>
              <Text style={{ color: theme.text, fontSize: 11, fontWeight: '700' }}>
                {tr(lang, 'শেষ:', 'Due:')} {job.deadline}
              </Text>
            </View>
          ) : null}
          {job.vacancies ? (
            <View style={[styles.metaPill, { backgroundColor: theme.chipBg }]}>
              <Text style={{ color: theme.text, fontSize: 11, fontWeight: '700' }}>
                {tr(lang, 'পদ:', 'Posts:')} {job.vacancies}
              </Text>
            </View>
          ) : null}
          <View style={[styles.metaPill, { backgroundColor: badge.bg }]}>
            <Text style={{ color: badge.fg, fontSize: 11, fontWeight: '800' }}>{badge.text}</Text>
          </View>
        </View>
      </Pressable>
    );
  };

  const quickActions: { id: SubRoute | TabId; isTab?: boolean; icon: string; bn: string; en: string }[] = [
    { id: 'পত্রিকা', icon: '📰', bn: 'আজকের পত্রিকা', en: 'Newspapers' },
    { id: 'ক্যালেন্ডার', icon: '📅', bn: 'পরীক্ষা ক্যালেন্ডার', en: 'Exam Calendar' },
    { id: 'একাডেমি', isTab: true, icon: '🎓', bn: 'Academy', en: 'Academy' },
    { id: 'রিলস', icon: '🎬', bn: 'স্টাডি রিলস', en: 'Study Reels' },
    { id: 'কুইজ', icon: '📝', bn: 'ডেইলি কুইজ', en: 'Daily Quiz' },
    { id: 'ভাইভা', icon: '🎙️', bn: 'AI মক ভাইভা', en: 'AI Mock Viva' },
    { id: 'মেন্টর', icon: '🤖', bn: 'ক্যারিয়ার গাইড', en: 'AI Mentor' },
    { id: 'প্রোফাইল', isTab: true, icon: '📌', bn: 'আবেদন ট্র্যাকার', en: 'App Tracker' },
  ];

  const todayIso = todayDhakaIso();
  const todayJobs = evaluatedJobs.filter((x) => (x.job.published_at || '').startsWith(todayIso)).slice(0, 5);
  const deadlineSoon = evaluatedJobs.filter((x) => x.job.deadline && x.job.deadline >= todayIso).slice(0, 5);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]}>
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} backgroundColor={theme.card} />

      {/* Top Native App Bar */}
      <View style={[styles.topBar, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        {subRoute ? (
          <Pressable onPress={() => setSubRoute(null)} style={styles.backBtn}>
            <Text style={{ color: theme.primary, fontWeight: '900', fontSize: 16 }}>←</Text>
            <Text style={[styles.topTitle, { color: theme.text }]}>{subRoute}</Text>
          </Pressable>
        ) : (
          <View style={styles.topUserRow}>
            <View style={[styles.avatarCircle, { backgroundColor: theme.primary }]}>
              <Text style={styles.avatarText}>{(user.name || 'J').trim()[0]?.toUpperCase()}</Text>
            </View>
            <View>
              <Text style={[styles.greetingText, { color: theme.textMuted }]}>{getGreeting(lang)}</Text>
              <Text style={[styles.userNameText, { color: theme.text }]} numberOfLines={1}>
                {user.name || 'JobMama User'}
              </Text>
            </View>
          </View>
        )}

        <View style={styles.topActions}>
          <Pressable onPress={toggleLang} style={[styles.iconPill, { backgroundColor: theme.chipBg }]}>
            <Text style={{ color: theme.primary, fontSize: 11, fontWeight: '800' }}>{lang === 'bn' ? 'EN' : 'বাংলা'}</Text>
          </Pressable>
          <Pressable onPress={toggleTheme} style={[styles.iconPill, { backgroundColor: theme.chipBg }]}>
            <Text style={{ fontSize: 14 }}>{dark ? '☀️' : '🌙'}</Text>
          </Pressable>
          <Pressable
            onPress={() => { setSubRoute(null); setTab('নোটিফিকেশন'); }}
            style={[styles.iconPill, { backgroundColor: theme.chipBg }]}
          >
            <Text style={{ fontSize: 14 }}>🔔</Text>
            {unreadCount > 0 && (
              <View style={styles.badgeDot}>
                <Text style={styles.badgeDotText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
              </View>
            )}
          </Pressable>
        </View>
      </View>

      {/* Main Content Area */}
      <View style={{ flex: 1 }}>
        {subRoute === 'পত্রিকা' && <NewspapersScreen token={token} theme={theme} lang={lang} />}
        {subRoute === 'ক্যালেন্ডার' && <CalendarScreen token={token} theme={theme} lang={lang} />}
        {subRoute === 'কুইজ' && <QuizScreen token={token} theme={theme} lang={lang} />}
        {subRoute === 'রিলস' && (
          <ReelsScreen
            token={token}
            onOpenAcademy={() => {
              setSubRoute(null);
              setTab('একাডেমি');
            }}
          />
        )}
        {subRoute === 'ভাইভা' && <MentorScreen token={token} theme={theme} lang={lang} initialMode="viva" />}
        {subRoute === 'মেন্টর' && <MentorScreen token={token} theme={theme} lang={lang} initialMode="mentor" />}
        {subRoute === 'ভল্ট' && (
          <VaultScreen
            items={privateData.vault}
            onSaveItems={(vault) => savePrivate({ ...privateData, vault })}
            theme={theme}
            lang={lang}
          />
        )}
        {subRoute === 'অ্যাডমিন' && user.is_admin && <AdminScreen token={token} theme={theme} lang={lang} />}

        {!subRoute && tab === 'হোম' && (
          <ScrollView
            contentContainerStyle={styles.scrollPad}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void loadAllData(token); }} />
            }
          >
            {/* Smart Job Search Bar */}
            <Pressable
              onPress={() => setTab('চাকরি')}
              style={[styles.searchBar, { backgroundColor: theme.card, borderColor: theme.border }]}
            >
              <Text style={{ fontSize: 16 }}>⌕</Text>
              <Text style={{ color: theme.textMuted, fontSize: 14, flex: 1 }}>
                {tr(lang, 'সরকারি, ব্যাংক বা যেকোনো চাকরি খুঁজুন…', 'Search govt, bank or private jobs…')}
              </Text>
            </Pressable>

            {/* Profile Completion Card */}
            <Pressable
              onPress={() => setTab('প্রোফাইল')}
              style={[styles.progressCard, { backgroundColor: theme.navy }]}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 14 }}>
                  {tr(lang, 'প্রোফাইল সম্পূর্ণতা', 'Profile Completion')}
                </Text>
                <Text style={{ color: '#93C5FD', fontWeight: '900', fontSize: 14 }}>{bnNum(profileCompletion, lang)}%</Text>
              </View>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${profileCompletion}%` }]} />
              </View>
              <Text style={{ color: '#CBD5E1', fontSize: 12, marginTop: 6 }}>
                {tr(
                  lang,
                  `${bnNum(eligibleJobs.length, lang)}টি চাকরি আপনার প্রোফাইলের সাথে মিলেছে`,
                  `${eligibleJobs.length} jobs match your profile`
                )}
              </Text>
            </Pressable>

            {/* Quick Access 8-Item Grid */}
            <Text style={[styles.sectionTitle, { color: theme.text }]}>{tr(lang, 'দ্রুত অ্যাক্সেস', 'Quick Access')}</Text>
            <View style={styles.quickGrid}>
              {quickActions.map((qa) => (
                <Pressable
                  key={qa.bn}
                  onPress={() => {
                    if (qa.isTab) {
                      setTab(qa.id as TabId);
                    } else {
                      setSubRoute(qa.id as SubRoute);
                    }
                  }}
                  style={[styles.quickItem, { backgroundColor: theme.card, borderColor: theme.border }]}
                >
                  <Text style={styles.quickIcon}>{qa.icon}</Text>
                  <Text style={[styles.quickLabel, { color: theme.text }]} numberOfLines={2}>
                    {lang === 'en' ? qa.en : qa.bn}
                  </Text>
                </Pressable>
              ))}
            </View>

            {/* Network Error Retry Banner */}
            {jobsError && (
              <View style={[styles.errorBanner, { backgroundColor: theme.dangerBg }]}>
                <Text style={{ color: theme.danger, fontSize: 13, flex: 1 }}>
                  {tr(lang, 'লাইভ ডেটা আনা যায়নি।', 'Could not reach server.')}
                </Text>
                <Pressable onPress={() => void loadAllData(token)}>
                  <Text style={{ color: theme.primary, fontWeight: '800' }}>{tr(lang, 'আবার চেষ্টা করুন', 'Retry')}</Text>
                </Pressable>
              </View>
            )}

            {/* Eligible Jobs Section */}
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>{tr(lang, 'আপনার জন্য চাকরি', 'Jobs For You')}</Text>
              <Pressable onPress={() => { setJobFilter('eligible'); setTab('চাকরি'); }}>
                <Text style={{ color: theme.primary, fontWeight: '700', fontSize: 13 }}>{tr(lang, 'সব দেখুন →', 'See All →')}</Text>
              </Pressable>
            </View>
            {jobsLoading && jobs.length === 0 ? (
              <ActivityIndicator color={theme.primary} style={{ marginVertical: 20 }} />
            ) : (
              (eligibleJobs.length ? eligibleJobs : evaluatedJobs).slice(0, 4).map(renderJobCard)
            )}

            {/* Today's New Jobs */}
            {todayJobs.length > 0 && (
              <>
                <Text style={[styles.sectionTitle, { color: theme.text, marginTop: 12 }]}>
                  {tr(lang, 'আজকের নতুন চাকরি', "Today's New Jobs")}
                </Text>
                {todayJobs.map(renderJobCard)}
              </>
            )}

            {/* Deadline Ending Soon */}
            {deadlineSoon.length > 0 && (
              <>
                <Text style={[styles.sectionTitle, { color: theme.text, marginTop: 12 }]}>
                  {tr(lang, 'আবেদনের সময় শেষ হচ্ছে', 'Deadlines Ending Soon')}
                </Text>
                {deadlineSoon.slice(0, 3).map(renderJobCard)}
              </>
            )}

            {/* Upcoming Exams */}
            {upcomingExams.length > 0 && (
              <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border, marginTop: 12 }]}>
                <View style={styles.sectionHeader}>
                  <Text style={[styles.sectionTitle, { color: theme.text, marginBottom: 0 }]}>
                    {tr(lang, 'আসন্ন পরীক্ষা', 'Upcoming Exams')}
                  </Text>
                  <Pressable onPress={() => setSubRoute('ক্যালেন্ডার')}>
                    <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '700' }}>{tr(lang, 'ক্যালেন্ডার', 'Calendar')}</Text>
                  </Pressable>
                </View>
                {upcomingExams.map((ex, i) => (
                  <View key={i} style={[styles.upcomingRow, { borderTopColor: theme.border }]}>
                    <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 12 }}>{ex.date}</Text>
                    <Text style={{ color: theme.text, fontSize: 13, flex: 1 }} numberOfLines={1}>{ex.title}</Text>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        )}

        {!subRoute && tab === 'চাকরি' && (
          <View style={{ flex: 1 }}>
            <View style={[styles.filterHeader, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder={tr(lang, 'পদ, প্রতিষ্ঠান বা জেলা লিখুন…', 'Search title, org or district…')}
                  placeholderTextColor={theme.textMuted}
                  style={[styles.searchInput, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
                />
                <Pressable onPress={() => setFilterModalOpen(true)} style={[styles.filterBtn, { backgroundColor: theme.cardAlt }]}>
                  <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 12 }}>{tr(lang, 'ফিল্টার', 'Filter')}</Text>
                </Pressable>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
                {([
                  ['all', 'সব', 'All'],
                  ['eligible', 'আমার যোগ্যতার', 'Eligible'],
                  ['government', 'সরকারি', 'Govt'],
                  ['bank', 'ব্যাংক', 'Bank'],
                  ['private', 'বেসরকারি', 'Private'],
                  ['ngo', 'এনজিও', 'NGO'],
                ] as const).map(([id, bn, en]) => {
                  const active = jobFilter === id;
                  return (
                    <Pressable
                      key={id}
                      onPress={() => setJobFilter(id)}
                      style={[styles.chip, { backgroundColor: active ? theme.primary : theme.chipBg }]}
                    >
                      <Text style={{ color: active ? '#FFFFFF' : theme.text, fontSize: 12, fontWeight: '700' }}>
                        {lang === 'en' ? en : bn}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            <ScrollView
              contentContainerStyle={styles.scrollPad}
              refreshControl={
                <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void loadAllData(token); }} />
              }
            >
              <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 10 }}>
                {bnNum(filteredJobs.length, lang)} {tr(lang, 'টি চাকরি পাওয়া গেছে', 'jobs found')}
              </Text>
              {filteredJobs.slice(0, 80).map(renderJobCard)}
            </ScrollView>
          </View>
        )}

        {!subRoute && tab === 'একাডেমি' && <AcademyScreen token={token} />}

        {!subRoute && tab === 'নোটিফিকেশন' && (
          <ScrollView contentContainerStyle={styles.scrollPad}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>
                {tr(lang, 'নোটিফিকেশন ও অ্যালার্ট', 'Notifications & Alerts')}
              </Text>
              <Pressable
                onPress={async () => {
                  await apiFetch('/me/notifications/read-all', token, { method: 'POST' }).catch(() => {});
                  setNotifications((prev) => prev.map((n) => ({ ...n, read_at: Date.now() / 1000 })));
                }}
              >
                <Text style={{ color: theme.primary, fontWeight: '700', fontSize: 12 }}>
                  {tr(lang, 'সব পঠিত করুন', 'Mark all read')}
                </Text>
              </Pressable>
            </View>

            {/* Personalized Notification Settings Card */}
            <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border, marginBottom: 14 }]}>
              <Text style={[styles.cardHeading, { color: theme.text }]}>
                {tr(lang, 'পার্সোনালাইজড নোটিফিকেশন সেটিংস', 'Personalized Alert Preferences')}
              </Text>
              {([
                ['government', 'সরকারি চাকরি অ্যালার্ট', 'Government Job Alerts'],
                ['bank', 'ব্যাংক চাকরি অ্যালার্ট', 'Bank Job Alerts'],
                ['private', 'বেসরকারি চাকরি অ্যালার্ট', 'Private Job Alerts'],
                ['deadline', 'আবেদনের শেষ তারিখ রিমাইন্ডার', 'Deadline Reminders'],
                ['exam', 'পরীক্ষার তারিখ ও ফলাফল', 'Exam Dates & Results'],
                ['academy', 'নতুন Academy ক্লাস', 'New Academy Classes'],
              ] as const).map(([key, bn, en]) => (
                <View key={key} style={styles.switchRow}>
                  <Text style={{ color: theme.text, fontSize: 13, flex: 1 }}>{lang === 'en' ? en : bn}</Text>
                  <Switch
                    value={notifSettings.categories[key]}
                    onValueChange={async (val) => {
                      const next = {
                        ...notifSettings,
                        categories: { ...notifSettings.categories, [key]: val },
                      };
                      setNotifSettings(next);
                      await apiFetch('/me/notification-settings', token, {
                        method: 'PUT',
                        body: JSON.stringify(next),
                      }).catch(() => {});
                    }}
                    trackColor={{ false: theme.border, true: theme.primary }}
                    thumbColor="#FFFFFF"
                  />
                </View>
              ))}

              <View style={styles.switchRow}>
                <Text style={{ color: theme.text, fontSize: 13, flex: 1 }}>
                  {tr(lang, 'Quiet Hours (রাত ১০টা – সকাল ৭টা)', 'Quiet Hours (22:00 – 07:00)')}
                </Text>
                <Switch
                  value={notifSettings.quietHours.enabled}
                  onValueChange={async (val) => {
                    const next = { ...notifSettings, quietHours: { ...notifSettings.quietHours, enabled: val } };
                    setNotifSettings(next);
                    await apiFetch('/me/notification-settings', token, { method: 'PUT', body: JSON.stringify(next) }).catch(() => {});
                  }}
                  trackColor={{ false: theme.border, true: theme.primary }}
                  thumbColor="#FFFFFF"
                />
              </View>

              <Pressable
                onPress={async () => {
                  try {
                    await apiFetch('/me/push-test', token, { method: 'POST' });
                    await Notifications.scheduleNotificationAsync({
                      content: {
                        title: 'JobMama — নোটিফিকেশন সচল রয়েছে!',
                        body: 'আপনার যোগ্যতার সাথে নতুন চাকরি মিললে সাথে সাথে অ্যালার্ট পাবেন।',
                      },
                      trigger: null,
                    });
                  } catch {
                    Alert.alert('JobMama', tr(lang, 'টেস্ট নোটিফিকেশন পাঠানো হয়েছে।', 'Test notification triggered.'));
                  }
                }}
                style={[styles.primaryBtn, { backgroundColor: theme.primary, marginTop: 10 }]}
              >
                <Text style={styles.primaryBtnText}>{tr(lang, 'টেস্ট পুশ নোটিফিকেশন পাঠান', 'Send Test Push Notification')}</Text>
              </Pressable>
            </View>

            {notifications.length === 0 ? (
              <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <Text style={{ color: theme.textMuted, textAlign: 'center' }}>
                  {tr(lang, 'এখনো কোনো নোটিফিকেশন আসেনি।', 'No notifications yet.')}
                </Text>
              </View>
            ) : (
              notifications.map((n) => (
                <Pressable
                  key={n.id}
                  onPress={() => {
                    const targetUrl = n.job_url || n.source_url;
                    if (targetUrl) {
                      const found = jobs.find((j) => j.source_url === targetUrl);
                      if (found) setSelectedJob(found);
                    }
                  }}
                  style={[
                    styles.card,
                    {
                      backgroundColor: n.read_at ? theme.card : theme.cardAlt,
                      borderColor: n.read_at ? theme.border : theme.primary,
                      marginBottom: 10,
                    },
                  ]}
                >
                  <Text style={{ color: theme.text, fontWeight: '800', fontSize: 14 }}>{n.title}</Text>
                  <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 4, lineHeight: 19 }}>{n.body}</Text>
                </Pressable>
              ))
            )}
          </ScrollView>
        )}

        {!subRoute && tab === 'প্রোফাইল' && (
          <ScrollView contentContainerStyle={styles.scrollPad}>
            {/* Profile Header Card */}
            <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border, marginBottom: 12 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                <View style={[styles.avatarLarge, { backgroundColor: theme.primary }]}>
                  <Text style={{ color: '#FFFFFF', fontSize: 24, fontWeight: '900' }}>
                    {(user.name || 'J').trim()[0]?.toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.text, fontSize: 18, fontWeight: '900' }}>{user.name}</Text>
                  <Text style={{ color: theme.textMuted, fontSize: 13 }}>{user.email}</Text>
                  <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '700', marginTop: 4 }}>
                    {tr(lang, 'প্রোফাইল:', 'Profile:')} {bnNum(profileCompletion, lang)}%
                  </Text>
                </View>
              </View>
            </View>

            {/* Personal Info Quick Edit */}
            <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border, marginBottom: 12 }]}>
              <Text style={[styles.cardHeading, { color: theme.text }]}>{tr(lang, 'ব্যক্তিগত ও যোগ্যতার তথ্য', 'Personal & District Info')}</Text>
              <TextInput
                value={user.name}
                onChangeText={(v) => setUser((u) => (u ? { ...u, name: v } : u))}
                placeholder={tr(lang, 'পূর্ণ নাম', 'Full Name')}
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
              />
              <TextInput
                value={profile.birthDate}
                onChangeText={(v) => setProfile((p) => ({ ...p, birthDate: v }))}
                placeholder={tr(lang, 'জন্মতারিখ (YYYY-MM-DD)', 'DOB (YYYY-MM-DD)')}
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
              />
              <TextInput
                value={profile.district}
                onChangeText={(v) => setProfile((p) => ({ ...p, district: v }))}
                placeholder={tr(lang, 'স্থায়ী জেলা', 'Permanent District')}
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
              />
              <Pressable
                onPress={async () => {
                  await saveProfile(profile);
                  Alert.alert('JobMama', tr(lang, 'প্রোফাইল সংরক্ষণ ও জব ম্যাচিং আপডেট হয়েছে।', 'Profile saved & job matching recalculated.'));
                }}
                style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
              >
                <Text style={styles.primaryBtnText}>{tr(lang, 'প্রোফাইল সংরক্ষণ করুন', 'Save & Sync Profile')}</Text>
              </Pressable>
            </View>

            {/* Education Records */}
            <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border, marginBottom: 12 }]}>
              <View style={styles.sectionHeader}>
                <Text style={[styles.cardHeading, { color: theme.text, marginBottom: 0 }]}>{tr(lang, 'শিক্ষাগত যোগ্যতা', 'Education')}</Text>
                <Pressable onPress={() => setEduModalOpen(true)}>
                  <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 13 }}>{tr(lang, '+ যোগ করুন', '+ Add')}</Text>
                </Pressable>
              </View>
              {(profile.education || []).length === 0 ? (
                <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 8 }}>{tr(lang, 'কোনো ডিগ্রি যোগ করা হয়নি।', 'No education records added.')}</Text>
              ) : (
                profile.education.map((ed, idx) => (
                  <View key={idx} style={[styles.upcomingRow, { borderTopColor: theme.border }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: theme.text, fontWeight: '700' }}>{ed.level}</Text>
                      <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                        {[ed.subject, ed.gpa ? `GPA ${ed.gpa}` : '', ed.passingYear].filter(Boolean).join(' · ')}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => {
                        const next = { ...profile, education: profile.education.filter((_, i) => i !== idx) };
                        void saveProfile(next);
                      }}
                    >
                      <Text style={{ color: theme.danger, fontWeight: '700', fontSize: 12 }}>{tr(lang, 'মুছুন', 'Remove')}</Text>
                    </Pressable>
                  </View>
                ))
              )}
            </View>

            {/* Saved Jobs & Application Tracker Summary */}
            <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border, marginBottom: 12 }]}>
              <Text style={[styles.cardHeading, { color: theme.text }]}>
                {tr(lang, `আবেদন ট্র্যাকার (${bnNum(privateData.applications.length, lang)})`, `Application Tracker (${privateData.applications.length})`)}
              </Text>
              {privateData.applications.slice(0, 5).map((app) => (
                <View key={app.id} style={[styles.upcomingRow, { borderTopColor: theme.border }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13 }} numberOfLines={1}>{app.title}</Text>
                    <Text style={{ color: theme.textMuted, fontSize: 11 }}>{app.dateApplied} · {app.status}</Text>
                  </View>
                </View>
              ))}
            </View>

            {/* More Tools & Security Menu */}
            <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border, marginBottom: 12 }]}>
              <Text style={[styles.cardHeading, { color: theme.text }]}>{tr(lang, 'সেটিংস ও নিরাপত্তা', 'Tools & Security')}</Text>
              <Pressable onPress={() => setSubRoute('ভল্ট')} style={[styles.menuRow, { borderTopColor: theme.border }]}>
                <Text style={{ color: theme.text, fontWeight: '700' }}>🔐 {tr(lang, 'পাসওয়ার্ড ভল্ট', 'Password Vault')}</Text>
                <Text style={{ color: theme.textMuted }}>→</Text>
              </Pressable>
              <Pressable onPress={() => setPassModalOpen(true)} style={[styles.menuRow, { borderTopColor: theme.border }]}>
                <Text style={{ color: theme.text, fontWeight: '700' }}>🔑 {tr(lang, 'পাসওয়ার্ড পরিবর্তন করুন', 'Change Password')}</Text>
                <Text style={{ color: theme.textMuted }}>→</Text>
              </Pressable>
              <View style={[styles.menuRow, { borderTopColor: theme.border }]}>
                <Text style={{ color: theme.text, fontWeight: '700' }}>🌙 {tr(lang, 'ডার্ক মোড', 'Dark Mode')}</Text>
                <Switch value={dark} onValueChange={toggleTheme} trackColor={{ false: theme.border, true: theme.primary }} thumbColor="#FFFFFF" />
              </View>
              <Pressable onPress={toggleLang} style={[styles.menuRow, { borderTopColor: theme.border }]}>
                <Text style={{ color: theme.text, fontWeight: '700' }}>🌐 {tr(lang, 'ভাষা (বাংলা / English)', 'Language (Bangla / English)')}</Text>
                <Text style={{ color: theme.primary, fontWeight: '800' }}>{lang === 'bn' ? 'বাংলা' : 'English'}</Text>
              </Pressable>
              {user.is_admin && (
                <Pressable onPress={() => setSubRoute('অ্যাডমিন')} style={[styles.menuRow, { borderTopColor: theme.border }]}>
                  <Text style={{ color: theme.primary, fontWeight: '800' }}>🛡️ {tr(lang, 'অ্যাডমিন ড্যাশবোর্ড', 'Admin Dashboard')}</Text>
                  <Text style={{ color: theme.primary }}>→</Text>
                </Pressable>
              )}
            </View>

            <Pressable onPress={handleLogout} style={[styles.logoutBtn, { borderColor: theme.danger, backgroundColor: theme.dangerBg }]}>
              <Text style={{ color: theme.danger, fontWeight: '800', fontSize: 14 }}>{tr(lang, 'লগআউট করুন', 'Logout')}</Text>
            </Pressable>
          </ScrollView>
        )}
      </View>

      {/* Bottom 5-Tab Navigation Bar */}
      <View style={[styles.bottomBar, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
        {TABS.map((t) => {
          const active = !subRoute && tab === t.id;
          return (
            <Pressable
              key={t.id}
              onPress={() => {
                setSubRoute(null);
                setTab(t.id);
              }}
              style={styles.bottomItem}
            >
              <View style={[styles.bottomIconWrap, active && { backgroundColor: theme.cardAlt }]}>
                <Text style={[styles.bottomIcon, { color: active ? theme.primary : theme.textMuted }]}>{t.icon}</Text>
                {t.id === 'নোটিফিকেশন' && unreadCount > 0 && <View style={styles.tabDot} />}
              </View>
              <Text style={[styles.bottomLabel, { color: active ? theme.primary : theme.textMuted, fontWeight: active ? '800' : '600' }]}>
                {lang === 'en' ? t.en : t.bn}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Job Details Modal */}
      <Modal visible={Boolean(selectedJob)} animationType="slide" onRequestClose={() => setSelectedJob(null)}>
        {selectedJob && (
          <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
            <View style={[styles.topBar, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
              <Pressable onPress={() => setSelectedJob(null)} style={styles.backBtn}>
                <Text style={{ color: theme.primary, fontWeight: '900', fontSize: 16 }}>←</Text>
                <Text style={[styles.topTitle, { color: theme.text }]}>{tr(lang, 'চাকরির বিস্তারিত', 'Job Details')}</Text>
              </Pressable>
              <Pressable onPress={() => void Share.share({ message: `${selectedJob.title}\n${selectedJob.source_url}` })}>
                <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 13 }}>{tr(lang, 'শেয়ার', 'Share')}</Text>
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.scrollPad}>
              <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <Text style={{ color: theme.text, fontSize: 19, fontWeight: '900', lineHeight: 26 }}>{selectedJob.title}</Text>
                <Text style={{ color: theme.primary, fontSize: 14, fontWeight: '700', marginTop: 4 }}>{selectedJob.organization}</Text>
                <View style={styles.metaRow}>
                  {selectedJob.deadline ? (
                    <View style={[styles.metaPill, { backgroundColor: theme.warningBg }]}>
                      <Text style={{ color: theme.warning, fontWeight: '800', fontSize: 12 }}>
                        {tr(lang, 'শেষ তারিখ:', 'Deadline:')} {selectedJob.deadline}
                      </Text>
                    </View>
                  ) : null}
                  {selectedJob.salary ? (
                    <View style={[styles.metaPill, { backgroundColor: theme.chipBg }]}>
                      <Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>{selectedJob.salary}</Text>
                    </View>
                  ) : null}
                </View>

                {/* Eligibility Analysis */}
                {(() => {
                  const m = classifyJob(selectedJob as never, profile);
                  const b = renderMatchBadge(m.status);
                  return (
                    <View style={[styles.eligibilityBox, { backgroundColor: b.bg, marginTop: 14 }]}>
                      <Text style={{ color: b.fg, fontWeight: '900', fontSize: 14 }}>{b.text}</Text>
                      <Text style={{ color: theme.text, fontSize: 13, marginTop: 4, lineHeight: 19 }}>
                        {m.reasons?.join(' · ') || tr(lang, 'আপনার প্রোফাইল অনুযায়ী মূল বিজ্ঞপ্তি যাচাই করুন।', 'Review official circular criteria.')}
                      </Text>
                    </View>
                  );
                })()}

                {selectedJob.education ? (
                  <Text style={{ color: theme.text, fontSize: 13, marginTop: 12, lineHeight: 20 }}>
                    <Text style={{ fontWeight: '800' }}>{tr(lang, 'শিক্ষাগত যোগ্যতা: ', 'Education: ')}</Text>
                    {selectedJob.education}
                  </Text>
                ) : null}
                {selectedJob.summary ? (
                  <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 10, lineHeight: 20 }}>{selectedJob.summary}</Text>
                ) : null}

                <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
                  <Pressable onPress={() => applyJob(selectedJob)} style={[styles.primaryBtn, { backgroundColor: theme.primary, flex: 1 }]}>
                    <Text style={styles.primaryBtnText}>{tr(lang, 'আবেদন করুন', 'Apply Now')}</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setCircularUrl(selectedJob.circular_url || selectedJob.source_url)}
                    style={[styles.filterBtn, { backgroundColor: theme.cardAlt, paddingHorizontal: 14 }]}
                  >
                    <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 13 }}>{tr(lang, 'মূল সার্কুলার', 'Original Circular')}</Text>
                  </Pressable>
                </View>
              </View>
            </ScrollView>
          </SafeAreaView>
        )}
      </Modal>

      {/* Circular / PDF In-App Viewer Modal */}
      <Modal visible={Boolean(circularUrl)} animationType="slide" onRequestClose={() => setCircularUrl(null)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
          <View style={[styles.topBar, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
            <Pressable onPress={() => setCircularUrl(null)} style={styles.backBtn}>
              <Text style={{ color: theme.primary, fontWeight: '900', fontSize: 16 }}>←</Text>
              <Text style={[styles.topTitle, { color: theme.text }]}>{tr(lang, 'মূল বিজ্ঞপ্তি / PDF', 'Original Circular')}</Text>
            </Pressable>
            {circularUrl && (
              <Pressable onPress={() => void Linking.openURL(circularUrl)}>
                <Text style={{ color: theme.primary, fontWeight: '700', fontSize: 12 }}>{tr(lang, 'ব্রাউজারে খুলুন', 'Browser')}</Text>
              </Pressable>
            )}
          </View>
          {circularUrl && <WebView source={{ uri: circularUrl }} style={{ flex: 1 }} scalesPageToFit builtInZoomControls />}
        </SafeAreaView>
      </Modal>

      {/* Advanced Filters Modal */}
      <Modal visible={filterModalOpen} transparent animationType="slide" onRequestClose={() => setFilterModalOpen(false)}>
        <View style={styles.sheetBackdrop}>
          <View style={[styles.sheetCard, { backgroundColor: theme.card }]}>
            <Text style={[styles.cardHeading, { color: theme.text }]}>{tr(lang, 'উন্নত চাকরি ফিল্টার', 'Advanced Job Filters')}</Text>
            <TextInput
              value={districtFilter}
              onChangeText={setDistrictFilter}
              placeholder={tr(lang, 'জেলা (যেমন: ঢাকা, খুলনা)', 'District (e.g. Dhaka)')}
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
            />
            <TextInput
              value={eduFilter}
              onChangeText={setEduFilter}
              placeholder={tr(lang, 'শিক্ষাগত যোগ্যতা (যেমন: স্নাতক, HSC)', 'Education (e.g. Honours, HSC)')}
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable
                onPress={() => { setDistrictFilter(''); setEduFilter(''); setFilterModalOpen(false); }}
                style={[styles.filterBtn, { backgroundColor: theme.chipBg, flex: 1 }]}
              >
                <Text style={{ color: theme.text, fontWeight: '700' }}>{tr(lang, 'রিসেট', 'Reset')}</Text>
              </Pressable>
              <Pressable onPress={() => setFilterModalOpen(false)} style={[styles.primaryBtn, { backgroundColor: theme.primary, flex: 1 }]}>
                <Text style={styles.primaryBtnText}>{tr(lang, 'প্রয়োগ করুন', 'Apply')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Add Education Modal */}
      <Modal visible={eduModalOpen} transparent animationType="slide" onRequestClose={() => setEduModalOpen(false)}>
        <View style={styles.sheetBackdrop}>
          <View style={[styles.sheetCard, { backgroundColor: theme.card }]}>
            <Text style={[styles.cardHeading, { color: theme.text }]}>{tr(lang, 'শিক্ষাগত যোগ্যতা যোগ করুন', 'Add Education Record')}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
              {GENERAL_EDUCATION_LEVELS.slice(0, 7).map((lv) => (
                <Pressable
                  key={lv.id}
                  onPress={() => setNewEduLevel(lv.id)}
                  style={[styles.chip, { backgroundColor: newEduLevel === lv.id ? theme.primary : theme.chipBg }]}
                >
                  <Text style={{ color: newEduLevel === lv.id ? '#FFFFFF' : theme.text, fontSize: 12, fontWeight: '700' }}>
                    {lv.label}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            <TextInput value={newEduSubj} onChangeText={setNewEduSubj} placeholder={tr(lang, 'বিষয় / বিভাগ', 'Subject')} placeholderTextColor={theme.textMuted} style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]} />
            <TextInput value={newEduGpa} onChangeText={setNewEduGpa} placeholder="GPA / CGPA" placeholderTextColor={theme.textMuted} style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]} />
            <TextInput value={newEduYear} onChangeText={setNewEduYear} placeholder={tr(lang, 'পাশের সাল', 'Passing Year')} placeholderTextColor={theme.textMuted} style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable onPress={() => setEduModalOpen(false)} style={[styles.filterBtn, { backgroundColor: theme.chipBg, flex: 1 }]}>
                <Text style={{ color: theme.text, fontWeight: '700' }}>{tr(lang, 'বাতিল', 'Cancel')}</Text>
              </Pressable>
              <Pressable
                onPress={async () => {
                  const next = {
                    ...profile,
                    education: [
                      {
                        id: `edu-${Date.now()}`,
                        level: newEduLevel,
                        degreeName: '',
                        group: '',
                        board: '',
                        institution: '',
                        subject: newEduSubj.trim(),
                        gpa: newEduGpa.trim(),
                        gpaScale: '4.00',
                        passingYear: newEduYear.trim(),
                        resultStatus: (newEduYear.trim() ? 'completed' : 'studying') as 'completed' | 'studying',
                        currentStatus: (newEduYear.trim() ? 'completed' : 'studying') as 'completed' | 'studying',
                      },
                      ...(profile.education || []),
                    ],
                  };
                  setEduModalOpen(false);
                  await saveProfile(next);
                }}
                style={[styles.primaryBtn, { backgroundColor: theme.primary, flex: 1 }]}
              >
                <Text style={styles.primaryBtnText}>{tr(lang, 'যোগ করুন', 'Add')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Change Password Modal */}
      <Modal visible={passModalOpen} transparent animationType="slide" onRequestClose={() => setPassModalOpen(false)}>
        <View style={styles.sheetBackdrop}>
          <View style={[styles.sheetCard, { backgroundColor: theme.card }]}>
            <Text style={[styles.cardHeading, { color: theme.text }]}>{tr(lang, 'পাসওয়ার্ড পরিবর্তন করুন', 'Change Password')}</Text>
            <TextInput value={curPass} onChangeText={setCurPass} secureTextEntry placeholder={tr(lang, 'বর্তমান পাসওয়ার্ড', 'Current Password')} placeholderTextColor={theme.textMuted} style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]} />
            <TextInput value={newPass} onChangeText={setNewPass} secureTextEntry placeholder={tr(lang, 'নতুন পাসওয়ার্ড (কমপক্ষে ১৫ অক্ষর)', 'New Password (15+ chars)')} placeholderTextColor={theme.textMuted} style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]} />
            {Boolean(passMsg) && <Text style={{ color: theme.primary, fontSize: 12, marginBottom: 8 }}>{passMsg}</Text>}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable onPress={() => setPassModalOpen(false)} style={[styles.filterBtn, { backgroundColor: theme.chipBg, flex: 1 }]}>
                <Text style={{ color: theme.text, fontWeight: '700' }}>{tr(lang, 'বন্ধ', 'Close')}</Text>
              </Pressable>
              <Pressable
                onPress={async () => {
                  try {
                    await apiFetch('/me/change-password', token, {
                      method: 'POST',
                      body: JSON.stringify({ currentPassword: curPass, newPassword: newPass }),
                    });
                    setPassMsg(tr(lang, 'পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে।', 'Password changed successfully.'));
                    setCurPass('');
                    setNewPass('');
                  } catch (e: unknown) {
                    const c = (e as { code?: string })?.code;
                    setPassMsg(authErrorText(c, lang));
                  }
                }}
                style={[styles.primaryBtn, { backgroundColor: theme.primary, flex: 1 }]}
              >
                <Text style={styles.primaryBtnText}>{tr(lang, 'আপডেট করুন', 'Update')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  topUserRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  avatarCircle: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#FFFFFF', fontWeight: '900', fontSize: 16 },
  greetingText: { fontSize: 11, fontWeight: '600' },
  userNameText: { fontSize: 15, fontWeight: '800', maxWidth: 180 },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  topTitle: { fontSize: 16, fontWeight: '800' },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconPill: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 18, position: 'relative' },
  badgeDot: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeDotText: { color: '#FFFFFF', fontSize: 9, fontWeight: '900' },

  scrollPad: { padding: 14, paddingBottom: 32 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 12,
  },
  progressCard: { borderRadius: 18, padding: 16, marginBottom: 16 },
  progressTrack: { height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.2)', marginTop: 10, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: '#22C55E', borderRadius: 4 },

  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  sectionTitle: { fontSize: 16, fontWeight: '900', marginBottom: 10 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10, marginBottom: 16 },
  quickItem: { width: '23%', borderRadius: 14, borderWidth: 1, paddingVertical: 12, paddingHorizontal: 6, alignItems: 'center', gap: 6 },
  quickIcon: { fontSize: 22 },
  quickLabel: { fontSize: 11, fontWeight: '700', textAlign: 'center' },

  errorBanner: { flexDirection: 'row', alignItems: 'center', borderRadius: 12, padding: 12, marginBottom: 12 },

  jobCard: { borderRadius: 16, borderWidth: 1, padding: 14, marginBottom: 10 },
  jobCardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  orgAvatar: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  jobTitle: { fontSize: 15, fontWeight: '800', lineHeight: 20 },
  jobOrg: { fontSize: 12, marginTop: 2 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  metaPill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 10 },

  card: { borderRadius: 18, borderWidth: 1, padding: 14 },
  cardHeading: { fontSize: 15, fontWeight: '800', marginBottom: 10 },
  upcomingRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderTopWidth: 1 },

  filterHeader: { padding: 12, borderBottomWidth: 1 },
  searchInput: { flex: 1, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14 },
  filterBtn: { borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18, marginRight: 8 },

  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 },
  primaryBtn: { borderRadius: 12, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },

  avatarLarge: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
  input: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, marginBottom: 10 },
  menuRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 13, borderTopWidth: 1 },
  logoutBtn: { borderRadius: 14, borderWidth: 1, paddingVertical: 13, alignItems: 'center', marginTop: 4 },

  eligibilityBox: { borderRadius: 14, padding: 12 },

  bottomBar: { flexDirection: 'row', borderTopWidth: 1, paddingVertical: 6, paddingHorizontal: 4 },
  bottomItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  bottomIconWrap: { paddingHorizontal: 14, paddingVertical: 4, borderRadius: 16, position: 'relative' },
  bottomIcon: { fontSize: 17 },
  bottomLabel: { fontSize: 11 },
  tabDot: { position: 'absolute', top: 3, right: 10, width: 7, height: 7, borderRadius: 4, backgroundColor: '#DC2626' },

  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(15, 39, 71, 0.55)', justifyContent: 'flex-end' },
  sheetCard: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, paddingBottom: 28 },
});
