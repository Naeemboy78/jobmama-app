import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  BackHandler,
  FlatList,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { WebView } from 'react-native-webview';
import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  Bell,
  Bookmark,
  BriefcaseBusiness,
  Building2,
  CalendarCheck,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  Film,
  Filter,
  Flame,
  GraduationCap,
  Heart,
  Home,
  Layers,
  Lock,
  LogOut,
  Menu,
  Mic,
  Moon,
  Newspaper,
  Plus,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Sun,
  Target,
  Trash2,
  Trophy,
  UserRound,
  X,
} from 'lucide-react-native';
import {
  blankProfile,
  classifyJob,
  normalizeProfile,
  type EducationLevel,
  type ProfileData,
} from '../src/profileModel';
import { GENERAL_EDUCATION_LEVELS } from '../src/qualificationCatalog';
import { apiFetch, bnNum, getGreeting, todayDhakaIso } from './src/api';
import { pdfJsReaderHtml } from './src/mediaHtml';
import {
  AuthScreen,
  ProfileSetupScreen,
  SplashScreenView,
  type AlertDeliveryMode,
  type AuthUser,
} from './src/AuthScreen';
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
import { applyGlobalFont } from './src/fonts';
import { KeyboardSafeScroll, useKeyboardHeight } from './src/keyboardSafe';
import {
  ActivePop,
  AnimatedBar,
  BlinkingDot,
  CountUp,
  FloatingOrb,
  GradientBox,
  PressScale,
  Reveal,
  ShimmerSweep,
  Skeleton,
} from './src/motion';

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
const CACHE_JOBS_KEY = 'jobmama-cache-jobs-v3';
const SEEN_NOTIF_KEY = 'jobmama-seen-notifs-v1';
const ALERT_MODE_KEY = 'jobmama-alert-mode-v1';
const SEEN_MATCH_KEY = 'jobmama-seen-match-v1';

type EduFilterId = 'all' | 'ssc' | 'hsc' | 'diploma' | 'bachelors' | 'masters';
type GradeFilterId = 'all' | 'g9' | 'g10' | 'g11_12' | 'g13_16' | 'g17_20';
type DeadlineFilterId = 'all' | '3d' | '7d' | '15d' | 'new7d';
type ExpFilterId = 'all' | 'fresher' | 'experienced';
type JobSortId = 'match' | 'deadline' | 'newest';

const BD_DIVISIONS = ['ঢাকা', 'চট্টগ্রাম', 'রাজশাহী', 'খুলনা', 'বরিশাল', 'সিলেট', 'রংপুর', 'ময়মনসিংহ'] as const;

type TabId = 'হোম' | 'চাকরি' | 'Academy' | 'প্র্যাকটিস' | 'ভাইভা';
type SubRoute =
  | null
  | 'পত্রিকা'
  | 'রিলস'
  | 'মেন্টর'
  | 'ক্যালেন্ডার'
  | 'নোটিফিকেশন'
  | 'প্রোফাইল'
  | 'ভল্ট'
  | 'অ্যাডমিন';

type JobViewMode = 'all' | 'eligible' | 'saved' | 'applications';

type ApiJobRow = {
  id?: string;
  title: string;
  organization?: string;
  org?: string;
  category?: string;
  kind?: string;
  location?: string;
  district?: string;
  salary_text?: string;
  salary?: string;
  vacancies?: string | number | null;
  deadline?: string | null;
  published_at?: string | null;
  source_url: string;
  source_name?: string;
  circular_url?: string | null;
  parent_circular_url?: string | null;
  application_url?: string | null;
  apply_url?: string | null;
  verification_status?: string | null;
  verified?: boolean;
  job_grade?: number | null;
  minimum_age?: number | null;
  maximum_age?: number | null;
  employment_type?: string | null;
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
  org?: string;
  organization?: string;
  sourceUrl?: string;
  source_url?: string;
  status: string;
  dateApplied: string;
};

type PrivateData = {
  savedJobUrls: string[];
  applications: TrackedApp[];
  reminders: unknown[];
  vault: VaultItem[];
  customJobs: unknown[];
  readNotices: boolean;
};

const EMPTY_PRIVATE: PrivateData = {
  savedJobUrls: [],
  applications: [],
  reminders: [],
  vault: [],
  customJobs: [],
  readNotices: false,
};

type NotifSettings = {
  frequency: 'instant' | 'daily';
  quietHours: { enabled: boolean; start: string; end: string };
  channels: { inApp: boolean; browserPush: boolean; email: boolean };
  categories: Record<string, boolean>;
};

const DEFAULT_NOTIF_SETTINGS: NotifSettings = {
  frequency: 'instant',
  quietHours: { enabled: true, start: '22:00', end: '07:00' },
  channels: { inApp: true, browserPush: true, email: false },
  categories: {
    government: true,
    bank: true,
    private: true,
    ngo: true,
    deadline: true,
    exam: true,
  },
};

function inferCategory(row: ApiJobRow): string {
  const raw = `${row.category || ''} ${row.kind || ''} ${row.title || ''} ${row.organization || ''}`.toLowerCase();
  if (/bank|ব্যাংক/.test(raw)) return 'bank';
  if (/ngo|এনজিও|brac|asa|যুব/.test(raw)) return 'ngo';
  if (/university|বিশ্ববিদ্যালয়/.test(raw)) return 'university';
  if (/teacher|শিক্ষক|ntrca|প্রাথমিক/.test(raw)) return 'teaching';
  if (/software|developer|engineer|আইটি|\bit\b/.test(raw)) return 'it';
  if (/বেসরকারি|private/.test(row.kind || '')) return 'private';
  return 'government';
}

function daysUntil(iso?: string | null): number | null {
  if (!iso) return null;
  const ms = new Date(`${iso.slice(0, 10)}T23:59:59+06:00`).getTime() - Date.now();
  return Math.ceil(ms / 86400000);
}

/**
 * Canonical Organization Key so each department/organization produces STRICTLY ONE
 * Main Consolidated Circular card (e.g. "প্রাণিসম্পদ অধিদপ্তরে নিয়োগ বিজ্ঞপ্তি প্রকাশ" = 1 card, never 3–4 duplicates),
 * while preserving every individual post inside that 1 main circular.
 */
function canonicalOrgKey(rawOrg?: string | null): string {
  const s = String(rawOrg || '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/য়/g, 'য়')
    .replace(/ড়/g, 'ড়')
    .replace(/ঢ়/g, 'ঢ়')
    .replace(/প্রানি/g, 'প্রাণি')
    .replace(/মন্ত্রনালয়/g, 'মন্ত্রণালয়')
    .replace(/অধিদফতর/g, 'অধিদপ্তর')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[.,;:'"“”‘’\-–—_/\\|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!s) return 'org:unknown';
  if (/প্রাণিসম্পদ|livestock|\bdls\b/.test(s)) return 'org:প্রাণিসম্পদ-অধিদপ্তর';
  if (/ডাক বিভাগ|post office|পোস্টমাস্টার/.test(s)) return 'org:বাংলাদেশ-ডাক-বিভাগ';
  if (/পরিসংখ্যান ব্যুরো|bureau of statistics|\bbbs\b/.test(s)) return 'org:বাংলাদেশ-পরিসংখ্যান-ব্যুরো';
  if (/কাস্টমস গোয়েন্দা|customs intelligence/.test(s)) return 'org:কাস্টমস-গোয়েন্দা-ও-তদন্ত-অধিদপ্তর';
  if (/রেলওয়ে|railway/.test(s)) return 'org:বাংলাদেশ-রেলওয়ে';
  if (/কৃষি সম্প্রসারণ|agricultural extension|\bdae\b/.test(s)) return 'org:কৃষি-সম্প্রসারণ-অধিদপ্তর';
  if (/স্বাস্থ্য অধিদপ্তর|health services|\bdghs\b/.test(s)) return 'org:স্বাস্থ্য-অধিদপ্তর';
  if (/প্রাথমিক শিক্ষা অধিদপ্তর|primary education|\bdpe\b/.test(s)) return 'org:প্রাথমিক-শিক্ষা-অধিদপ্তর';

  const compact = s.replace(/\s+/g, '').replace(/ণ/g, 'ন');
  return `org:${compact}`;
}

function JobMamaShell() {
  const insets = useSafeAreaInsets();
  const kbHeight = useKeyboardHeight();
  const topPad = Math.max(insets.top, Platform.OS === 'android' ? (StatusBar.currentHeight || 28) + 4 : 6);
  const botPad = Math.max(insets.bottom, Platform.OS === 'android' ? 10 : 4);

  const [booting, setBooting] = useState(true);
  const [dark, setDark] = useState(false);
  const [lang, setLang] = useState<Lang>('bn');
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [needsSetup, setNeedsSetup] = useState(false);

  const [tab, setTab] = useState<TabId>('হোম');
  const [subRoute, setSubRoute] = useState<SubRoute>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [homeFeedTab, setHomeFeedTab] = useState<'matches' | 'deadlines' | 'recent'>('matches');
  const [practicePreset, setPracticePreset] = useState<{ examId: string; nodeId: string; title: string } | null>(null);

  const [jobs, setJobs] = useState<ApiJobRow[]>([]);
  const [jobsLoading, setJobsLoading] = useState(false);
  const [jobsError, setJobsError] = useState(false);
  const [profile, setProfile] = useState<ProfileData>(() => blankProfile);
  const [privateData, setPrivateData] = useState<PrivateData>(EMPTY_PRIVATE);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notifSettings, setNotifSettings] = useState<NotifSettings>(DEFAULT_NOTIF_SETTINGS);
  const [refreshing, setRefreshing] = useState(false);

  // Jobs tab states
  const [heroSearch, setHeroSearch] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [jobViewMode, setJobViewMode] = useState<JobViewMode>('all');
  const [catFilter, setCatFilter] = useState('all');
  const [districtFilter, setDistrictFilter] = useState('');
  const [eduFilter, setEduFilter] = useState<EduFilterId>('all');
  const [gradeFilter, setGradeFilter] = useState<GradeFilterId>('all');
  const [deadlineFilter, setDeadlineFilter] = useState<DeadlineFilterId>('all');
  const [expFilter, setExpFilter] = useState<ExpFilterId>('all');
  const [onlyVerifiedFilter, setOnlyVerifiedFilter] = useState(false);
  const [onlyEligibleFilter, setOnlyEligibleFilter] = useState(false);
  const [jobSort, setJobSort] = useState<JobSortId>('match');
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [selectedJob, setSelectedJob] = useState<ApiJobRow | null>(null);
  const [circularUrl, setCircularUrl] = useState<string | null>(null);
  const [circularDisplayMode, setCircularDisplayMode] = useState<'post' | 'circular'>('post');
  const [selectedCircularGroupKey, setSelectedCircularGroupKey] = useState<string | null>(null);
  const [alertMode, setAlertMode] = useState<AlertDeliveryMode>('both');
  const [alertModeConfigured, setAlertModeConfigured] = useState(true);
  const [alertPromptOpen, setAlertPromptOpen] = useState(false);

  // Add education sheet
  const [eduModalOpen, setEduModalOpen] = useState(false);
  const [newEduLevel, setNewEduLevel] = useState<EducationLevel>('bachelors');
  const [newEduGpa, setNewEduGpa] = useState('');
  const [newEduSubj, setNewEduSubj] = useState('');
  const [newEduYear, setNewEduYear] = useState('');

  const theme = dark ? DARK_THEME : LIGHT_THEME;
  const subRouteRef = useRef<SubRoute>(null);
  subRouteRef.current = subRoute;

  // Boot: restore theme, language, cached jobs, and verify saved session
  useEffect(() => {
    void (async () => {
      try {
        const [savedDark, savedLang, savedToken, cachedJobs, savedAlertMode] = await Promise.all([
          AsyncStorage.getItem(THEME_KEY),
          AsyncStorage.getItem(LANG_KEY),
          SecureStore.getItemAsync(TOKEN_KEY),
          AsyncStorage.getItem(CACHE_JOBS_KEY),
          AsyncStorage.getItem(ALERT_MODE_KEY),
        ]);
        if (savedDark === '1') setDark(true);
        if (savedLang === 'en') setLang('en');
        if (savedAlertMode === 'both' || savedAlertMode === 'post' || savedAlertMode === 'circular') {
          setAlertMode(savedAlertMode);
          setAlertModeConfigured(true);
        } else {
          setAlertModeConfigured(false);
        }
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
          } catch (e: any) {
            if (e?.status === 401 || e?.status === 403) {
              await SecureStore.deleteItemAsync(TOKEN_KEY);
            }
          }
        }
      } finally {
        setTimeout(() => setBooting(false), 550);
      }
    })();
  }, []);

  // Android Hardware Back Button
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (drawerOpen) {
        setDrawerOpen(false);
        return true;
      }
      if (circularUrl) {
        setCircularUrl(null);
        return true;
      }
      if (selectedJob) {
        setSelectedJob(null);
        return true;
      }
      if (selectedCircularGroupKey) {
        setSelectedCircularGroupKey(null);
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
  }, [circularUrl, drawerOpen, selectedCircularGroupKey, selectedJob, tab]);

  // Android Notification Permissions & Channel
  useEffect(() => {
    if (!token) return;
    void (async () => {
      try {
        if (Platform.OS === 'android') {
          await Notifications.setNotificationChannelAsync('jobmama-alerts', {
            name: 'JobMama Job Matches',
            importance: Notifications.AndroidImportance.HIGH,
            sound: 'default',
          });
        }
        const { status } = await Notifications.getPermissionsAsync();
        if (status !== 'granted') {
          await Notifications.requestPermissionsAsync();
        }
      } catch {
        /* ignore */
      }
    })();
  }, [token]);

  // Notification tap deep-linking (supports both post-by-post and consolidated circular alerts)
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as
        | { jobUrl?: string; circularKey?: string }
        | undefined;
      if (data?.circularKey) {
        setSelectedCircularGroupKey(data.circularKey);
        return;
      }
      if (data?.jobUrl) {
        const hit = jobs.find((j) => j.source_url === data.jobUrl);
        if (hit) {
          setSelectedJob(hit);
          return;
        }
      }
      setSubRoute('নোটিফিকেশন');
    });
    return () => sub.remove();
  }, [jobs]);

  const loadAllData = useCallback(async (authToken: string) => {
    setJobsLoading(true);
    setJobsError(false);
    try {
      const [jobsRes, profRes, dataRes, notifRes, setRes] = await Promise.all([
        apiFetch<ApiJobRow[] | { items?: ApiJobRow[]; jobs?: ApiJobRow[] }>('/jobs', authToken),
        apiFetch<{ profile?: Partial<ProfileData> & { fullName?: string } }>('/me/profile', authToken).catch(() => ({})),
        apiFetch<{ data?: Partial<PrivateData> }>('/me/data', authToken).catch(() => ({})),
        apiFetch<{ notifications?: NotificationItem[]; items?: NotificationItem[] }>('/me/notifications', authToken).catch(
          () => ({})
        ),
        apiFetch<{ settings?: Partial<NotifSettings> }>('/me/notification-settings', authToken).catch(() => ({})),
      ]);

      const rawJobList = Array.isArray(jobsRes)
        ? jobsRes
        : Array.isArray(jobsRes?.items)
          ? jobsRes.items
          : Array.isArray(jobsRes?.jobs)
            ? jobsRes.jobs
            : [];
      const jobList = rawJobList.map((r) => ({
        ...r,
        source_url: r.source_url || r.id || '',
        organization: r.organization || r.org || '',
      }));
      setJobs(jobList);
      void AsyncStorage.setItem(CACHE_JOBS_KEY, JSON.stringify(jobList.slice(0, 600)));

      if (profRes && 'profile' in profRes && profRes.profile) {
        const normalized = normalizeProfile(profRes.profile);
        setProfile(normalized);
        if (profRes.profile.fullName?.trim()) {
          setUser((u) => (u ? { ...u, name: profRes.profile!.fullName!.trim() } : u));
        }
        if (!normalized.education?.length && !normalized.district) {
          setNeedsSetup(true);
        }
      }

      if (dataRes && 'data' in dataRes && dataRes.data) {
        setPrivateData({
          ...EMPTY_PRIVATE,
          ...dataRes.data,
          savedJobUrls: Array.isArray(dataRes.data.savedJobUrls) ? dataRes.data.savedJobUrls : [],
          applications: Array.isArray(dataRes.data.applications) ? dataRes.data.applications : [],
          vault: Array.isArray(dataRes.data.vault) ? dataRes.data.vault : [],
        });
      }

      const nList =
        notifRes && 'notifications' in notifRes && Array.isArray(notifRes.notifications)
          ? notifRes.notifications
          : notifRes && 'items' in notifRes && Array.isArray(notifRes.items)
            ? notifRes.items
            : [];
      setNotifications(nList);

      // Fire local Android notification for newly arrived unread job alerts
      const unread = nList.filter((n) => !n.read_at);
      if (unread.length > 0) {
        const seenRaw = await AsyncStorage.getItem(SEEN_NOTIF_KEY);
        const seen = new Set<string>(seenRaw ? JSON.parse(seenRaw) : []);
        const fresh = unread.filter((n) => !seen.has(n.id));
        if (fresh.length > 0) {
          for (const item of fresh.slice(0, 2)) {
            await Notifications.scheduleNotificationAsync({
              content: {
                title: item.title,
                body: item.body,
                data: { jobUrl: item.job_url || item.source_url || '' },
              },
              trigger: null,
            }).catch(() => {});
          }
          fresh.forEach((n) => seen.add(n.id));
          await AsyncStorage.setItem(SEEN_NOTIF_KEY, JSON.stringify([...seen].slice(-200)));
        }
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
    } catch {
      setJobsError(true);
    } finally {
      setJobsLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    void loadAllData(token);
    // Auto-sync newly scraped jobs every 5 minutes & whenever app comes to foreground
    const interval = setInterval(() => {
      void loadAllData(token);
    }, 5 * 60 * 1000);
    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void loadAllData(token);
    });
    return () => {
      clearInterval(interval);
      appSub.remove();
    };
  }, [token, loadAllData]);

  const handleAuthenticated = async (nextToken: string, nextUser: AuthUser, remember: boolean) => {
    if (remember) {
      await SecureStore.setItemAsync(TOKEN_KEY, nextToken);
    }
    setUser(nextUser);
    setToken(nextToken);
  };

  const handleLogout = async () => {
    setDrawerOpen(false);
    if (token) {
      await apiFetch('/auth/logout', token, { method: 'POST' }).catch(() => {});
    }
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    setToken(null);
    setUser(null);
    setSubRoute(null);
    setTab('হোম');
    setNeedsSetup(false);
  };

  const persistAlertMode = useCallback(async (mode: AlertDeliveryMode) => {
    setAlertMode(mode);
    setAlertModeConfigured(true);
    setAlertPromptOpen(false);
    await AsyncStorage.setItem(ALERT_MODE_KEY, mode).catch(() => {});
  }, []);

  // Show one-time startup Notification Mode prompt for existing logged-in users who haven't chosen yet
  useEffect(() => {
    if (!booting && token && user && !needsSetup && !alertModeConfigured && !jobsLoading) {
      setAlertPromptOpen(true);
    }
  }, [alertModeConfigured, booting, jobsLoading, needsSetup, token, user]);

  // Fast non-blocking `/me/profile` save + background `/me/job-matches` sync
  const saveProfile = async (
    nextProfile: ProfileData,
    nextName?: string,
    nextAlertMode?: AlertDeliveryMode
  ) => {
    if (!token) return;
    if (nextAlertMode) {
      await persistAlertMode(nextAlertMode);
    }
    setProfile(nextProfile);
    const fullName = (nextName ?? user?.name ?? '').trim();
    if (fullName && user) setUser({ ...user, name: fullName });
    await apiFetch('/me/profile', token, {
      method: 'PUT',
      body: JSON.stringify({ ...nextProfile, fullName: fullName || 'JobMama User' }),
    });
    // Exit setup screen immediately so user never hangs on 1,251 job-match computation
    setNeedsSetup(false);

    // Sync profile-matched jobs to backend asynchronously in background
    const activeToken = token;
    const jobSnapshot = jobs.slice(0, 1500);
    if (jobSnapshot.length > 0) {
      void (async () => {
        try {
          const matchPayload = jobSnapshot.map((j) => {
            const m = classifyJob(
              {
                title: j.title,
                org: j.organization || j.org || '',
                kind: j.kind || 'সরকারি',
                location: j.location || j.district || 'বাংলাদেশ',
                salary: j.salary_text || j.salary || '',
                grade: j.job_grade ?? null,
                minAge: j.minimum_age ?? null,
                maxAge: j.maximum_age ?? null,
                requirements: j.requirements_json || null,
                employmentType: j.employment_type || undefined,
              } as never,
              nextProfile
            );
            return {
              job_url: j.source_url,
              status: m.status,
              match_percentage: m.status === 'eligible' ? 94 : m.status === 'potential' ? 72 : 25,
              reasons: m.reasons || [],
              in_feed: m.status === 'eligible' || m.status === 'potential',
            };
          });
          await apiFetch('/me/job-matches', activeToken, {
            method: 'PUT',
            body: JSON.stringify({ items: matchPayload }),
          });
          const notifRes = await apiFetch<{ notifications?: NotificationItem[]; items?: NotificationItem[] }>(
            '/me/notifications',
            activeToken
          ).catch(() => null);
          const list = notifRes?.notifications || notifRes?.items;
          if (Array.isArray(list)) setNotifications(list);
        } catch {
          /* background sync best-effort */
        }
      })();
    }
  };

  // Exact Website `/me/data` (`{ data: privateData }`) sync contract
  const savePrivate = async (next: PrivateData) => {
    setPrivateData(next);
    if (!token) return;
    await apiFetch('/me/data', token, {
      method: 'PUT',
      body: JSON.stringify({ data: next }),
    }).catch(() => {});
  };

  const toggleSaveJob = (jobUrl: string) => {
    const exists = privateData.savedJobUrls.includes(jobUrl);
    const nextUrls = exists
      ? privateData.savedJobUrls.filter((u) => u !== jobUrl)
      : [jobUrl, ...privateData.savedJobUrls];
    void savePrivate({ ...privateData, savedJobUrls: nextUrls });
  };

  const applyJob = (job: ApiJobRow) => {
    const url = job.source_url;
    if (!privateData.applications.some((a) => (a.sourceUrl || a.source_url) === url)) {
      const nextApp: TrackedApp = {
        id: url,
        title: job.title,
        org: job.organization || job.org || '',
        sourceUrl: url,
        source_url: url,
        status: 'আগ্রহী',
        dateApplied: todayDhakaIso(),
      };
      void savePrivate({ ...privateData, applications: [nextApp, ...privateData.applications] });
    }
    const target = job.application_url || job.apply_url || job.circular_url || job.source_url;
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

  const evaluatedJobs = useMemo(() => {
    return jobs.map((j) => {
      const cat = inferCategory(j);
      const days = daysUntil(j.deadline);
      const match = classifyJob(
        {
          title: j.title,
          org: j.organization || j.org || '',
          kind: j.kind || 'সরকারি',
          location: j.location || j.district || 'বাংলাদেশ',
          salary: j.salary_text || j.salary || '',
          grade: j.job_grade ?? null,
          minAge: j.minimum_age ?? null,
          maxAge: j.maximum_age ?? null,
          requirements: j.requirements_json || null,
          employmentType: j.employment_type || undefined,
        } as never,
        profile
      );
      return { job: j, cat, days, match };
    });
  }, [jobs, profile]);

  const matchedJobs = useMemo(
    () =>
      evaluatedJobs
        .filter((x) => (x.days === null || x.days >= 0) && (x.match.status === 'eligible' || x.match.status === 'potential'))
        .sort((a, b) => (a.match.status === 'eligible' ? 0 : 1) - (b.match.status === 'eligible' ? 0 : 1)),
    [evaluatedJobs]
  );

  const todayIso = todayDhakaIso();
  const todayPublishedCount = useMemo(
    () => evaluatedJobs.filter((x) => (x.job.published_at || '').slice(0, 10) === todayIso).length,
    [evaluatedJobs, todayIso]
  );
  const dueSoonJobs = useMemo(
    () =>
      evaluatedJobs
        .filter((x) => x.days !== null && x.days >= 0)
        .sort((a, b) => (a.days ?? 999) - (b.days ?? 999)),
    [evaluatedJobs]
  );
  const dueIn7dCount = useMemo(
    () => dueSoonJobs.filter((x) => (x.days ?? 99) <= 7).length,
    [dueSoonJobs]
  );

  const activeAdvancedFilterCount = useMemo(() => {
    let n = 0;
    if (catFilter !== 'all') n++;
    if (districtFilter.trim()) n++;
    if (eduFilter !== 'all') n++;
    if (gradeFilter !== 'all') n++;
    if (deadlineFilter !== 'all') n++;
    if (expFilter !== 'all') n++;
    if (onlyVerifiedFilter) n++;
    if (onlyEligibleFilter) n++;
    if (jobSort !== 'match') n++;
    return n;
  }, [
    catFilter,
    deadlineFilter,
    districtFilter,
    eduFilter,
    expFilter,
    gradeFilter,
    jobSort,
    onlyEligibleFilter,
    onlyVerifiedFilter,
  ]);

  const resetAllJobFilters = useCallback(() => {
    setCatFilter('all');
    setDistrictFilter('');
    setEduFilter('all');
    setGradeFilter('all');
    setDeadlineFilter('all');
    setExpFilter('all');
    setOnlyVerifiedFilter(false);
    setOnlyEligibleFilter(false);
    setJobSort('match');
    setSearchQuery('');
  }, []);

  const filteredJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const df = districtFilter.trim().toLowerCase();
    const nowMs = Date.now();

    const list = evaluatedJobs.filter(({ job, cat, days, match }) => {
      if (jobViewMode === 'eligible' && match.status !== 'eligible' && match.status !== 'potential') return false;
      if (onlyEligibleFilter && match.status !== 'eligible') return false;
      if (onlyVerifiedFilter && job.verification_status !== 'VERIFIED' && !job.verified) return false;
      if (jobViewMode === 'saved' && !privateData.savedJobUrls.includes(job.source_url)) return false;
      if (
        jobViewMode === 'applications' &&
        !privateData.applications.some((a) => (a.sourceUrl || a.source_url) === job.source_url)
      ) {
        return false;
      }
      if (catFilter !== 'all' && cat !== catFilter) return false;

      if (gradeFilter !== 'all') {
        const g = job.job_grade;
        if (g == null) return false;
        if (gradeFilter === 'g9' && g !== 9) return false;
        if (gradeFilter === 'g10' && g !== 10) return false;
        if (gradeFilter === 'g11_12' && (g < 11 || g > 12)) return false;
        if (gradeFilter === 'g13_16' && (g < 13 || g > 16)) return false;
        if (gradeFilter === 'g17_20' && (g < 17 || g > 20)) return false;
      }

      if (eduFilter !== 'all') {
        const reqBlob = `${job.title} ${job.requirements_json || ''}`.toLowerCase();
        if (eduFilter === 'ssc' && !/ssc|এসএসসি|মাধ্যমিক|দশম|অষ্টম|jsc/.test(reqBlob)) return false;
        if (eduFilter === 'hsc' && !/hsc|এইচএসসি|উচ্চ মাধ্যমিক|আলিম/.test(reqBlob)) return false;
        if (eduFilter === 'diploma' && !/diploma|ডিপ্লোমা|পলিটেকনিক/.test(reqBlob)) return false;
        if (eduFilter === 'bachelors' && !/bachelor|honours|bsc|bba|স্নাতক|সম্মান|ডিগ্রি|ফাজিল|ইঞ্জিনিয়ার/.test(reqBlob)) return false;
        if (eduFilter === 'masters' && !/master|msc|mba|স্নাতকোত্তর|মাস্টার্স|কামিল/.test(reqBlob)) return false;
      }

      if (expFilter !== 'all') {
        const expBlob = `${job.title} ${job.requirements_json || ''}`.toLowerCase();
        const mentionsExp = /অভিজ্ঞতা|experience|\d+\s*years|\d+\s*বছর/.test(expBlob) && !/বিনা অভিজ্ঞতায়|no experience|fresher/.test(expBlob);
        if (expFilter === 'fresher' && mentionsExp) return false;
        if (expFilter === 'experienced' && !mentionsExp) return false;
      }

      if (deadlineFilter !== 'all') {
        if (deadlineFilter === 'new7d') {
          if (!job.published_at) return false;
          const pubAgeDays = (nowMs - new Date(job.published_at).getTime()) / 86400000;
          if (pubAgeDays > 7 || pubAgeDays < -1) return false;
        } else {
          if (days === null || days < 0) return false;
          if (deadlineFilter === '3d' && days > 3) return false;
          if (deadlineFilter === '7d' && days > 7) return false;
          if (deadlineFilter === '15d' && days > 15) return false;
        }
      }

      if (q) {
        const hay = `${job.title} ${job.organization || ''} ${job.location || ''} ${job.salary_text || ''} ${job.requirements_json || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (df && !`${job.location || ''} ${job.district || ''} ${job.organization || ''}`.toLowerCase().includes(df)) {
        return false;
      }
      return true;
    });

    const rankOf = (st: string) => (st === 'eligible' ? 0 : st === 'potential' ? 1 : 2);
    return list.sort((a, b) => {
      if (jobSort === 'deadline') {
        const da = a.days !== null && a.days >= 0 ? a.days : 9999;
        const db = b.days !== null && b.days >= 0 ? b.days : 9999;
        return da - db;
      }
      if (jobSort === 'newest') {
        return (b.job.published_at || '').localeCompare(a.job.published_at || '');
      }
      const rDiff = rankOf(a.match.status) - rankOf(b.match.status);
      if (rDiff !== 0) return rDiff;
      const da = a.days !== null && a.days >= 0 ? a.days : 9999;
      const db = b.days !== null && b.days >= 0 ? b.days : 9999;
      return da - db;
    });
  }, [
    catFilter,
    deadlineFilter,
    districtFilter,
    eduFilter,
    evaluatedJobs,
    expFilter,
    gradeFilter,
    jobSort,
    jobViewMode,
    onlyEligibleFilter,
    onlyVerifiedFilter,
    privateData,
    searchQuery,
  ]);

  // Strictly ONE Consolidated Main Circular per Organization (e.g. "প্রাণিসম্পদ অধিদপ্তরে নিয়োগ বিজ্ঞপ্তি প্রকাশ")
  const buildCircularGroups = useCallback(
    (list: typeof evaluatedJobs) => {
      const map = new Map<
        string,
        {
          key: string;
          orgName: string;
          headline: string;
          cat: string;
          circularUrl: string;
          circularUrls: string[];
          deadline: string | null;
          minDays: number | null;
          publishedAt: string | null;
          eligibleCount: number;
          potentialCount: number;
          totalVacancies: number;
          isVerified: boolean;
          seenPostKeys: Set<string>;
          items: typeof evaluatedJobs;
        }
      >();

      for (const entry of list) {
        const { job, cat, days, match } = entry;
        const orgName = (job.organization || job.org || tr(lang, 'সরকারি ও বেসরকারি সংস্থা', 'Organization')).trim();
        const key = canonicalOrgKey(orgName);

        let grp = map.get(key);
        if (!grp) {
          const cleanDisplayOrg = orgName.replace(/\s+/g, ' ').trim();
          const lastCh = cleanDisplayOrg.slice(-1);
          const bnHeadline =
            ['র', 'ত', 'দ', 'ন', 'ল', 'গ', 'ক', 'প', 'ম', 'ব', 'ষ', 'স', 'শ'].includes(lastCh)
              ? `${cleanDisplayOrg}ে নিয়োগ বিজ্ঞপ্তি প্রকাশ`
              : `${cleanDisplayOrg}-এ নিয়োগ বিজ্ঞপ্তি প্রকাশ`;
          grp = {
            key,
            orgName: cleanDisplayOrg,
            headline: lang === 'en' ? `${cleanDisplayOrg} — Main Recruitment Circular` : bnHeadline,
            cat,
            circularUrl: job.parent_circular_url || job.circular_url || job.source_url,
            circularUrls: [],
            deadline: job.deadline || null,
            minDays: days,
            publishedAt: job.published_at || null,
            eligibleCount: 0,
            potentialCount: 0,
            totalVacancies: 0,
            isVerified: false,
            seenPostKeys: new Set<string>(),
            items: [],
          };
          map.set(key, grp);
        }

        const docCandidate = (job.parent_circular_url || job.circular_url || '').trim();
        if (docCandidate && !grp.circularUrls.includes(docCandidate)) {
          grp.circularUrls.push(docCandidate);
          if (docCandidate.toLowerCase().endsWith('.pdf') && !grp.circularUrl.toLowerCase().endsWith('.pdf')) {
            grp.circularUrl = docCandidate;
          }
        }

        const postSignature = `${job.title.trim().toLowerCase()}|${(job.deadline || '').slice(0, 10)}|${job.job_grade ?? ''}`;
        if (grp.seenPostKeys.has(postSignature)) continue;
        grp.seenPostKeys.add(postSignature);

        grp.items.push(entry);
        if (match.status === 'eligible') grp.eligibleCount += 1;
        if (match.status === 'potential') grp.potentialCount += 1;
        const vacNum = Number(
          String(job.vacancies || '')
            .replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 2534))
            .replace(/[^\d]/g, '')
        );
        if (Number.isFinite(vacNum) && vacNum > 0) grp.totalVacancies += vacNum;
        if (job.verification_status === 'VERIFIED' || job.verified) grp.isVerified = true;
        if (days !== null && days >= 0 && (grp.minDays === null || grp.minDays < 0 || days < grp.minDays)) {
          grp.minDays = days;
          grp.deadline = job.deadline || grp.deadline;
        }
      }
      return Array.from(map.values());
    },
    [lang]
  );

  const allCircularGroups = useMemo(() => buildCircularGroups(evaluatedJobs), [buildCircularGroups, evaluatedJobs]);
  const filteredCircularGroups = useMemo(() => buildCircularGroups(filteredJobs), [buildCircularGroups, filteredJobs]);
  const homeMatchCircularGroups = useMemo(
    () => buildCircularGroups(matchedJobs.length > 0 ? matchedJobs : evaluatedJobs),
    [buildCircularGroups, evaluatedJobs, matchedJobs]
  );
  const homeDeadlineCircularGroups = useMemo(
    () => buildCircularGroups(dueSoonJobs),
    [buildCircularGroups, dueSoonJobs]
  );
  const selectedCircularGroup = useMemo(
    () => (selectedCircularGroupKey ? allCircularGroups.find((g) => g.key === selectedCircularGroupKey) || null : null),
    [allCircularGroups, selectedCircularGroupKey]
  );

  // Strict, Zero-False-Positive Profile-Match Notifications (respects category switches, quiet hours & chosen AlertDeliveryMode)
  useEffect(() => {
    if (!token || needsSetup || !profile.education?.length) return;
    if (notifSettings.channels?.browserPush === false && notifSettings.channels?.inApp === false) return;

    // Respect Quiet Hours (Asia/Dhaka)
    if (notifSettings.quietHours?.enabled) {
      try {
        const dhakaHour = Number(
          new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', hour: '2-digit', hourCycle: 'h23' }).format(
            new Date()
          )
        );
        const startH = Number((notifSettings.quietHours.start || '22:00').split(':')[0]);
        const endH = Number((notifSettings.quietHours.end || '07:00').split(':')[0]);
        const inQuiet = startH > endH ? dhakaHour >= startH || dhakaHour < endH : dhakaHour >= startH && dhakaHour < endH;
        if (inQuiet) return;
      } catch {
        /* ignore */
      }
    }

    // Strict verified eligibility: status === 'eligible', open deadline, and category enabled in settings
    const activeEligible = evaluatedJobs.filter((x) => {
      if (x.match.status !== 'eligible') return false;
      if (x.days !== null && x.days < 0) return false;
      const catEnabled = notifSettings.categories?.[x.cat];
      if (catEnabled === false) return false;
      return true;
    });
    if (activeEligible.length === 0) return;

    void (async () => {
      try {
        const raw = await AsyncStorage.getItem(SEEN_MATCH_KEY);
        const seen = new Set<string>(raw ? JSON.parse(raw) : []);
        const isFirstSeed = seen.size === 0;

        const freshPosts = activeEligible.filter((x) => !seen.has(`post:${x.job.source_url}`));
        const allowedGroupKeys = new Set(
          activeEligible.map((x) => canonicalOrgKey(x.job.organization || x.job.org || ''))
        );
        const eligibleGroups = allCircularGroups.filter(
          (g) => g.eligibleCount > 0 && allowedGroupKeys.has(g.key) && !seen.has(`circ:${g.key}`)
        );

        if (freshPosts.length === 0 && eligibleGroups.length === 0) return;
        const maxAlerts = isFirstSeed ? 1 : 2;

        if (alertMode === 'circular' || alertMode === 'both') {
          for (const grp of eligibleGroups.slice(0, maxAlerts)) {
            const dlNote = grp.deadline ? ` · শেষ তারিখ: ${grp.deadline}` : '';
            await Notifications.scheduleNotificationAsync({
              content: {
                title: `📢 ${grp.headline}`,
                body: `মোট ${bnNum(grp.items.length, 'bn')}টি পদের মধ্যে ${bnNum(grp.eligibleCount, 'bn')}টি পদে আপনার শিক্ষাগত যোগ্যতা মিলেছে${dlNote}। সম্পূর্ণ সার্কুলার দেখুন।`,
                data: { circularKey: grp.key },
              },
              trigger: null,
            }).catch(() => {});
          }
        }

        if (alertMode === 'post' || alertMode === 'both') {
          for (const item of freshPosts.slice(0, maxAlerts)) {
            const org = item.job.organization || item.job.org || 'নিয়োগ বিজ্ঞপ্তি';
            const reasonTxt = item.match.reasons?.[0] || 'আপনার শিক্ষাগত যোগ্যতা ও বয়সসীমা মিলেছে';
            const dlTxt = item.job.deadline ? ` · শেষ তারিখ ${item.job.deadline}` : '';
            await Notifications.scheduleNotificationAsync({
              content: {
                title: `✅ যোগ্যতার পদ: ${item.job.title}`,
                body: `${org} — ${reasonTxt}${dlTxt}`,
                data: { jobUrl: item.job.source_url },
              },
              trigger: null,
            }).catch(() => {});
          }
        }

        activeEligible.forEach((x) => seen.add(`post:${x.job.source_url}`));
        allCircularGroups.filter((g) => g.eligibleCount > 0).forEach((g) => seen.add(`circ:${g.key}`));
        await AsyncStorage.setItem(SEEN_MATCH_KEY, JSON.stringify([...seen].slice(-1500)));
      } catch {
        /* ignore notification storage error */
      }
    })();
  }, [alertMode, allCircularGroups, evaluatedJobs, needsSetup, notifSettings, profile.education, token]);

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

  // 1. Splash
  if (booting) {
    return (
      <>
        <StatusBar barStyle="light-content" backgroundColor="#1E1B4B" />
        <SplashScreenView theme={theme} lang={lang} />
      </>
    );
  }

  // 2. Mandatory Startup Login
  if (!token || !user) {
    return (
      <>
        <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} backgroundColor={theme.bg} />
        <AuthScreen
          theme={theme}
          lang={lang}
          dark={dark}
          onToggleLang={toggleLang}
          onToggleTheme={toggleTheme}
          onAuthenticated={handleAuthenticated}
        />
      </>
    );
  }

  // 3. First-time Profile Setup
  if (needsSetup) {
    return (
      <>
        <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} backgroundColor={theme.bg} />
        <ProfileSetupScreen
          theme={theme}
          lang={lang}
          initialName={user.name || ''}
          initialProfile={profile}
          initialAlertMode={alertMode}
          onSave={(p, nextName, chosenMode) => saveProfile(p, nextName, chosenMode)}
          onSkip={() => setNeedsSetup(false)}
        />
      </>
    );
  }

  const catLabel = (cat: string) => {
    const map: Record<string, [string, string]> = {
      government: ['সরকারি', 'Government'],
      bank: ['ব্যাংক', 'Bank'],
      private: ['বেসরকারি', 'Private'],
      ngo: ['এনজিও', 'NGO'],
      university: ['বিশ্ববিদ্যালয়', 'University'],
      teaching: ['শিক্ষকতা', 'Teaching'],
      it: ['আইটি', 'IT'],
    };
    const hit = map[cat];
    return hit ? tr(lang, hit[0], hit[1]) : tr(lang, 'অন্যান্য', 'Other');
  };

  const matchBadge = (status: string) => {
    if (status === 'eligible') return { text: tr(lang, 'যোগ্য', 'Eligible'), bg: theme.successBg, fg: theme.success };
    if (status === 'potential') return { text: tr(lang, 'সম্ভাব্য', 'Possible'), bg: theme.warningBg, fg: theme.warning };
    if (status === 'ineligible') return { text: tr(lang, 'অযোগ্য', 'Not Eligible'), bg: theme.dangerBg, fg: theme.danger };
    return { text: tr(lang, 'শর্ত যাচাই করুন', 'Check Circular'), bg: theme.chipBg, fg: theme.textMuted };
  };

  const renderAnimated = (item: (typeof evaluatedJobs)[number], index: number) => (
    <Reveal key={item.job.source_url} index={index} distance={18} duration={520}>
      {renderJobCard(item)}
    </Reveal>
  );

  const renderJobCard = (item: (typeof evaluatedJobs)[number]) => {
    const { job, cat, days, match } = item;
    const saved = privateData.savedJobUrls.includes(job.source_url);
    const badge = matchBadge(match.status);
    const isVerified = job.verification_status === 'VERIFIED' || Boolean(job.verified);

    return (
      <Pressable
        key={job.source_url}
        onPress={() => setSelectedJob(job)}
        style={({ pressed }) => [
          styles.jobCard,
          { backgroundColor: theme.card, borderColor: theme.border, opacity: pressed ? 0.92 : 1 },
        ]}
      >
        <View style={styles.jobCardHead}>
          <View style={[styles.orgIconBox, { backgroundColor: theme.primarySoft }]}>
            <Building2 size={19} color={theme.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 4 }}>
              <View style={[styles.pillMini, { backgroundColor: theme.primarySoft }]}>
                <Text style={{ color: theme.primary, fontSize: 11, fontWeight: '800' }}>{catLabel(cat)}</Text>
              </View>
              <View style={[styles.pillMini, { backgroundColor: badge.bg }]}>
                <Text style={{ color: badge.fg, fontSize: 11, fontWeight: '800' }}>{badge.text}</Text>
              </View>
              {isVerified && (
                <View style={[styles.pillMini, { backgroundColor: theme.successBg }]}>
                  <Text style={{ color: theme.success, fontSize: 10, fontWeight: '800' }}>
                    {tr(lang, 'যাচাইকৃত', 'Verified')}
                  </Text>
                </View>
              )}
            </View>
            <Text style={[styles.jobTitle, { color: theme.text }]} numberOfLines={2}>
              {job.title}
            </Text>
            <Text style={[styles.jobOrg, { color: theme.textMuted }]} numberOfLines={1}>
              {job.organization || job.org || tr(lang, 'নিয়োগকারী প্রতিষ্ঠান', 'Organization')}
            </Text>
          </View>
          <Pressable onPress={() => toggleSaveJob(job.source_url)} hitSlop={10} style={{ padding: 4 }}>
            <Heart
              size={20}
              color={saved ? '#E11D48' : theme.textMuted}
              fill={saved ? '#E11D48' : 'transparent'}
            />
          </Pressable>
        </View>

        <View style={[styles.jobMetaFooter, { borderTopColor: theme.border }]}>
          <Text style={{ color: theme.textSub, fontSize: 12, flex: 1 }} numberOfLines={1}>
            📍 {job.location || 'বাংলাদেশ'} {job.vacancies ? `· পদ ${job.vacancies}` : ''}
          </Text>
          {days !== null && days >= 0 ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                backgroundColor: days <= 7 ? theme.dangerBg : theme.primarySoft,
                paddingHorizontal: 9,
                paddingVertical: 4,
                borderRadius: 12,
              }}
            >
              <BlinkingDot
                size={7}
                color={days <= 7 ? '#EF4444' : '#F43F5E'}
                haloColor={days <= 7 ? 'rgba(239, 68, 68, 0.36)' : 'rgba(244, 63, 94, 0.28)'}
              />
              <Text
                style={{
                  color: days <= 7 ? theme.danger : theme.primary,
                  fontSize: 11.5,
                  fontWeight: '900',
                }}
              >
                {bnNum(days, lang)} {tr(lang, 'দিন বাকি', 'd left')}
              </Text>
            </View>
          ) : job.deadline ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <BlinkingDot size={6} color="#EF4444" />
              <Text style={{ color: theme.textMuted, fontSize: 12 }}>{job.deadline}</Text>
            </View>
          ) : null}
        </View>
      </Pressable>
    );
  };

  const renderCircularGroupCard = (
    grp: (typeof allCircularGroups)[number],
    index: number
  ) => {
    const days = grp.minDays;
    return (
      <Reveal key={grp.key} index={index} distance={18} duration={500}>
        <PressScale
          onPress={() => setSelectedCircularGroupKey(grp.key)}
          style={[
            styles.jobCard,
            {
              backgroundColor: theme.card,
              borderColor: grp.eligibleCount > 0 ? theme.primary : theme.border,
              borderWidth: grp.eligibleCount > 0 ? 1.4 : 1,
            },
          ]}
        >
          <View style={styles.jobCardHead}>
            <GradientBox
              colors={['#1E1B4B', '#4338CA']}
              style={[styles.orgIconBox, { borderRadius: 13 }]}
            >
              <Layers size={19} color="#FFFFFF" />
            </GradientBox>

            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 5 }}>
                <View style={[styles.pillMini, { backgroundColor: theme.primarySoft }]}>
                  <Text style={{ color: theme.primary, fontSize: 10.5, fontWeight: '800' }}>
                    মূল সার্কুলার · {catLabel(grp.cat)}
                  </Text>
                </View>
                <View style={[styles.pillMini, { backgroundColor: theme.violetBg }]}>
                  <Text style={{ color: theme.violet, fontSize: 10.5, fontWeight: '900' }}>
                    মোট {bnNum(grp.items.length, lang)}টি আলাদা পদ
                    {grp.totalVacancies > 0 ? ` (${bnNum(grp.totalVacancies, lang)}টি শূন্যপদ)` : ''}
                  </Text>
                </View>
                {grp.eligibleCount > 0 && (
                  <View style={[styles.pillMini, { backgroundColor: theme.successBg }]}>
                    <Text style={{ color: theme.success, fontSize: 10.5, fontWeight: '900' }}>
                      ✓ {bnNum(grp.eligibleCount, lang)}টি পদে যোগ্য
                    </Text>
                  </View>
                )}
              </View>

              <Text style={[styles.jobTitle, { color: theme.text }]} numberOfLines={2}>
                {grp.headline}
              </Text>

              {/* Individual Posts Summary inside the 1 Main Circular Card */}
              <View style={{ marginTop: 6, gap: 3 }}>
                {grp.items.slice(0, 4).map((x, pIdx) => (
                  <Text key={x.job.source_url} style={{ color: theme.textSub, fontSize: 12, fontWeight: '600' }} numberOfLines={1}>
                    {bnNum(pIdx + 1, 'bn')}. {x.job.title}
                    {x.job.vacancies ? ` (পদ: ${x.job.vacancies})` : ''}
                  </Text>
                ))}
                {grp.items.length > 4 && (
                  <Text style={{ color: theme.primary, fontSize: 11.5, fontWeight: '800', marginTop: 1 }}>
                    + আরও {bnNum(grp.items.length - 4, 'bn')}টি পদ এই মূল সার্কুলারের ভেতরে রয়েছে
                  </Text>
                )}
              </View>
            </View>
            <ChevronRight size={19} color={theme.primary} style={{ marginTop: 6 }} />
          </View>

          <View style={[styles.jobMetaFooter, { borderTopColor: theme.border }]}>
            <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '800', flex: 1 }} numberOfLines={1}>
              📄 {tr(lang, 'ভেতরে সম্পূর্ণ সার্কুলার ও সব পদ দেখুন', 'Tap to view full circular & all posts')}
            </Text>
            {days !== null && days >= 0 ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  backgroundColor: theme.dangerBg,
                  paddingHorizontal: 9,
                  paddingVertical: 4,
                  borderRadius: 12,
                }}
              >
                <BlinkingDot size={7} color="#EF4444" haloColor="rgba(239, 68, 68, 0.36)" />
                <Text style={{ color: theme.danger, fontSize: 11.5, fontWeight: '900' }}>
                  {bnNum(days, lang)} {tr(lang, 'দিন বাকি', 'd left')}
                </Text>
              </View>
            ) : grp.deadline ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <BlinkingDot size={6} color="#EF4444" />
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>{grp.deadline}</Text>
              </View>
            ) : null}
          </View>
        </PressScale>
      </Reveal>
    );
  };

  const openPage = (nextTab?: TabId, nextSub?: SubRoute, nextMode?: JobViewMode) => {
    setDrawerOpen(false);
    if (nextMode) setJobViewMode(nextMode);
    if (nextSub !== undefined) setSubRoute(nextSub);
    if (nextTab) {
      setSubRoute(null);
      setTab(nextTab);
    }
  };

  const subRouteTitle: Record<Exclude<SubRoute, null>, [string, string]> = {
    পত্রিকা: ['আজকের দৈনিক পত্রিকা (HD)', 'Daily Newspapers'],
    রিলস: ['স্টাডি রিলস', 'Study Reels'],
    মেন্টর: ['AI ক্যারিয়ার মেন্টর', 'AI Career Mentor'],
    ক্যালেন্ডার: ['পরীক্ষা ক্যালেন্ডার', 'Exam Calendar'],
    নোটিফিকেশন: ['নোটিফিকেশন ও অ্যালার্ট', 'Notifications & Alerts'],
    প্রোফাইল: ['প্রোফাইল ও যোগ্যতা', 'My Profile'],
    ভল্ট: ['পাসওয়ার্ড ভল্ট', 'Password Vault'],
    অ্যাডমিন: ['অ্যাডমিন ড্যাশবোর্ড', 'Admin Dashboard'],
  };

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} backgroundColor={theme.card} translucent={false} />

      {/* Screen-Friendly Safe Top Header */}
      <View
        style={[
          styles.topHeader,
          {
            backgroundColor: theme.card,
            borderBottomColor: theme.border,
            paddingTop: topPad,
          },
        ]}
      >
        <View style={styles.topHeaderInner}>
          {subRoute ? (
            <Pressable onPress={() => setSubRoute(null)} style={styles.headerLeft} hitSlop={8}>
              <ArrowLeft size={21} color={theme.primary} />
              <Text style={[styles.headerTitle, { color: theme.text }]} numberOfLines={1}>
                {tr(lang, subRouteTitle[subRoute][0], subRouteTitle[subRoute][1])}
              </Text>
            </Pressable>
          ) : (
            <View style={styles.headerLeft}>
              <Pressable
                onPress={() => setDrawerOpen(true)}
                style={[styles.iconBtn, { backgroundColor: theme.chipBg }]}
              >
                <Menu size={19} color={theme.text} />
              </Pressable>
              <Image source={require('./assets/jobmama-icon.png')} style={styles.headerLogo} />
              <Text style={[styles.headerBrand, { color: theme.text }]}>JobMama</Text>
            </View>
          )}

          <View style={styles.headerRight}>
            <Pressable
              onPress={() => setSubRoute('পত্রিকা')}
              style={[styles.iconBtn, { backgroundColor: theme.chipBg }]}
            >
              <Newspaper size={17} color={theme.primary} />
            </Pressable>
            <Pressable onPress={toggleTheme} style={[styles.iconBtn, { backgroundColor: theme.chipBg }]}>
              {dark ? <Sun size={17} color={theme.warning} /> : <Moon size={17} color={theme.textSub} />}
            </Pressable>
            <Pressable
              onPress={() => setSubRoute('নোটিফিকেশন')}
              style={[styles.iconBtn, { backgroundColor: theme.chipBg }]}
            >
              <Bell size={17} color={theme.text} />
              {unreadCount > 0 && (
                <View style={styles.notifDot}>
                  <Text style={styles.notifDotText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
                </View>
              )}
            </Pressable>
            <Pressable
              onPress={() => setSubRoute('প্রোফাইল')}
              style={[styles.avatarBtn, { backgroundColor: theme.primary }]}
            >
              <Text style={styles.avatarBtnText}>{(user.name || 'J').trim()[0]?.toUpperCase()}</Text>
            </Pressable>
          </View>
        </View>
      </View>

      {/* Main Content Viewport (cinematic cross-fade between screens) */}
      <Reveal key={`${tab}-${subRoute ?? 'root'}`} style={{ flex: 1 }} distance={12} duration={420} scaleFrom={1}>
        {subRoute === 'পত্রিকা' && <NewspapersScreen token={token} theme={theme} lang={lang} />}
        {subRoute === 'রিলস' && (
          <ReelsScreen
            token={token}
            onOpenAcademy={() => {
              setSubRoute(null);
              setTab('Academy');
            }}
          />
        )}
        {subRoute === 'মেন্টর' && <MentorScreen token={token} theme={theme} lang={lang} initialMode="mentor" />}
        {subRoute === 'ক্যালেন্ডার' && <CalendarScreen token={token} theme={theme} lang={lang} />}
        {subRoute === 'ভল্ট' && (
          <VaultScreen
            items={privateData.vault}
            onSaveItems={(vault) => savePrivate({ ...privateData, vault })}
            theme={theme}
            lang={lang}
          />
        )}
        {subRoute === 'অ্যাডমিন' && user.is_admin && <AdminScreen token={token} theme={theme} lang={lang} />}

        {/* Notifications & Alert Preferences Screen */}
        {subRoute === 'নোটিফিকেশন' && (
          <ScrollView contentContainerStyle={styles.scrollContent}>
            <View style={styles.rowBetween}>
              <Text style={[styles.secTitle, { color: theme.text }]}>
                {tr(lang, 'আপনার নোটিফিকেশন', 'Your Notifications')}
              </Text>
              <Pressable
                onPress={async () => {
                  await apiFetch('/me/notifications/read-all', token, { method: 'POST' }).catch(() => {});
                  setNotifications((p) => p.map((n) => ({ ...n, read_at: Date.now() / 1000 })));
                }}
              >
                <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 12 }}>
                  {tr(lang, 'সব পঠিত করুন', 'Mark all read')}
                </Text>
              </Pressable>
            </View>

            <View style={[styles.surfaceCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <Text style={[styles.cardSubHead, { color: theme.text }]}>
                {tr(lang, 'সার্কুলার নোটিফিকেশন মোড (কীভাবে অ্যালার্ট চান?)', 'Circular Notification Mode')}
              </Text>
              {(
                [
                  {
                    id: 'both' as const,
                    bn: 'দুই ভাবেই (সামগ্রিক বিজ্ঞপ্তি + পদ অনুযায়ী) ⭐',
                    subBn: 'প্রতিষ্ঠানের সম্পূর্ণ সার্কুলার এবং আপনার যোগ্যতার আলাদা পদ—দুই ভাবেই অ্যালার্ট যাবে',
                    en: 'Both (Full Circular + Post-by-Post) ⭐',
                  },
                  {
                    id: 'post' as const,
                    bn: 'শুধু পদ অনুযায়ী আলাদা নোটিফিকেশন',
                    subBn: 'আপনার শিক্ষাগত যোগ্যতার সাথে যে নির্দিষ্ট পদ মিলবে তার আলাদা নোটিফিকেশন',
                    en: 'Post-by-Post Only',
                  },
                  {
                    id: 'circular' as const,
                    bn: 'শুধু সামগ্রিক নিয়োগ বিজ্ঞপ্তি',
                    subBn: 'যেমন: “প্রাণিসম্পদ অধিদপ্তরে নিয়োগ বিজ্ঞপ্তি প্রকাশ” — ভেতরে সব পদ একসাথে',
                    en: 'Consolidated Circular Only',
                  },
                ] as const
              ).map((opt) => {
                const active = alertMode === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => void persistAlertMode(opt.id)}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                      padding: 12,
                      borderRadius: 14,
                      borderWidth: 1.5,
                      borderColor: active ? theme.primary : theme.border,
                      backgroundColor: active ? theme.primarySoft : theme.inputBg,
                      marginBottom: 8,
                    }}
                  >
                    <View
                      style={{
                        width: 18,
                        height: 18,
                        borderRadius: 9,
                        borderWidth: 2,
                        borderColor: active ? theme.primary : theme.textMuted,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {active && (
                        <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: theme.primary }} />
                      )}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: active ? theme.primary : theme.text, fontWeight: '800', fontSize: 13 }}>
                        {lang === 'en' ? opt.en : opt.bn}
                      </Text>
                      {lang !== 'en' && (
                        <Text style={{ color: theme.textMuted, fontSize: 11.5, marginTop: 2 }}>{opt.subBn}</Text>
                      )}
                    </View>
                  </Pressable>
                );
              })}
            </View>

            <View style={[styles.surfaceCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <Text style={[styles.cardSubHead, { color: theme.text }]}>
                {tr(lang, 'পার্সোনালাইজড জব অ্যালার্ট সেটিংস', 'Personalized Alert Preferences')}
              </Text>
              {([
                ['government', 'সরকারি চাকরি অ্যালার্ট', 'Government Job Alerts'],
                ['bank', 'ব্যাংক চাকরি অ্যালার্ট', 'Bank Job Alerts'],
                ['private', 'বেসরকারি চাকরি অ্যালার্ট', 'Private Job Alerts'],
                ['deadline', 'আবেদনের ডেডলাইন রিমাইন্ডার', 'Deadline Reminders'],
                ['exam', 'পরীক্ষার সময়সূচি ও ফলাফল', 'Exam Dates & Results'],
              ] as const).map(([k, bn, en]) => (
                <View key={k} style={styles.toggleRow}>
                  <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '600', flex: 1 }}>
                    {tr(lang, bn, en)}
                  </Text>
                  <Switch
                    value={notifSettings.categories[k] !== false}
                    onValueChange={async (v) => {
                      const next = { ...notifSettings, categories: { ...notifSettings.categories, [k]: v } };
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

              <Pressable
                onPress={async () => {
                  await Notifications.scheduleNotificationAsync({
                    content: {
                      title: 'JobMama — যোগ্যতার চাকরি অ্যালার্ট সচল!',
                      body: 'নতুন সার্কুলার আপনার প্রোফাইলের সাথে মিললে ঠিক এভাবেই নোটিফিকেশন পাবেন।',
                    },
                    trigger: null,
                  }).catch(() => {});
                  Alert.alert('JobMama', tr(lang, 'টেস্ট নোটিফিকেশন পাঠানো হয়েছে!', 'Test notification sent!'));
                }}
                style={[styles.primaryCta, { backgroundColor: theme.primary, marginTop: 10 }]}
              >
                <Bell size={15} color="#FFFFFF" />
                <Text style={styles.primaryCtaText}>
                  {tr(lang, 'টেস্ট নোটিফিকেশন চেক করুন', 'Send Test Notification')}
                </Text>
              </Pressable>
            </View>

            {notifications.length === 0 ? (
              <View style={[styles.surfaceCard, { backgroundColor: theme.card, borderColor: theme.border, alignItems: 'center', paddingVertical: 28 }]}>
                <Bell size={26} color={theme.textMuted} />
                <Text style={{ color: theme.textMuted, marginTop: 8 }}>
                  {tr(lang, 'এখনো কোনো নোটিফিকেশন নেই।', 'No notifications yet.')}
                </Text>
              </View>
            ) : (
              notifications.map((n) => (
                <Pressable
                  key={n.id}
                  onPress={() => {
                    const target = n.job_url || n.source_url;
                    if (target) {
                      const hit = jobs.find((j) => j.source_url === target);
                      if (hit) setSelectedJob(hit);
                    }
                  }}
                  style={[
                    styles.surfaceCard,
                    {
                      backgroundColor: n.read_at ? theme.card : theme.primarySoft,
                      borderColor: n.read_at ? theme.border : theme.primary,
                    },
                  ]}
                >
                  <Text style={{ color: theme.text, fontWeight: '800', fontSize: 14 }}>{n.title}</Text>
                  <Text style={{ color: theme.textSub, fontSize: 13, marginTop: 4, lineHeight: 19 }}>{n.body}</Text>
                </Pressable>
              ))
            )}
          </ScrollView>
        )}

        {/* Profile & Education Screen */}
        {subRoute === 'প্রোফাইল' && (
          <KeyboardSafeScroll contentContainerStyle={styles.scrollContent}>
            <View style={[styles.surfaceCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                <View style={[styles.bigAvatar, { backgroundColor: theme.primary }]}>
                  <Text style={{ color: '#FFFFFF', fontSize: 22, fontWeight: '900' }}>
                    {(user.name || 'J').trim()[0]?.toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.text, fontSize: 17, fontWeight: '900' }}>{user.name}</Text>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>{user.email}</Text>
                  <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '800', marginTop: 4 }}>
                    {tr(lang, `প্রোফাইল সম্পূর্ণতা ${bnNum(profileCompletion, lang)}%`, `Profile ${profileCompletion}% complete`)}
                  </Text>
                </View>
              </View>
            </View>

            <View style={[styles.surfaceCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <Text style={[styles.cardSubHead, { color: theme.text }]}>
                {tr(lang, 'ব্যক্তিগত তথ্য ও জেলা', 'Personal & Location Info')}
              </Text>
              <TextInput
                value={user.name}
                onChangeText={(v) => setUser((u) => (u ? { ...u, name: v } : u))}
                placeholder={tr(lang, 'পূর্ণ নাম', 'Full Name')}
                placeholderTextColor={theme.textMuted}
                style={[styles.fieldInput, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
              />
              <TextInput
                value={profile.birthDate}
                onChangeText={(v) => setProfile((p) => ({ ...p, birthDate: v }))}
                placeholder={tr(lang, 'জন্মতারিখ (YYYY-MM-DD)', 'Birth Date (YYYY-MM-DD)')}
                placeholderTextColor={theme.textMuted}
                style={[styles.fieldInput, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
              />
              <TextInput
                value={profile.district}
                onChangeText={(v) => setProfile((p) => ({ ...p, district: v }))}
                placeholder={tr(lang, 'স্থায়ী জেলা (যেমন: ঢাকা)', 'District (e.g. Dhaka)')}
                placeholderTextColor={theme.textMuted}
                style={[styles.fieldInput, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
              />
              <TextInput
                value={profile.skills}
                onChangeText={(v) => setProfile((p) => ({ ...p, skills: v }))}
                placeholder={tr(lang, 'দক্ষতা (যেমন: MS Office, Typing, Python)', 'Skills')}
                placeholderTextColor={theme.textMuted}
                style={[styles.fieldInput, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
              />
              <Pressable
                onPress={async () => {
                  await saveProfile(profile, user.name);
                  Alert.alert('JobMama', tr(lang, 'প্রোফাইল ও জব ম্যাচিং সফলভাবে আপডেট হয়েছে!', 'Profile & job matches synced!'));
                }}
                style={[styles.primaryCta, { backgroundColor: theme.primary }]}
              >
                <CheckCircle2 size={16} color="#FFFFFF" />
                <Text style={styles.primaryCtaText}>{tr(lang, 'প্রোফাইল সংরক্ষণ করুন', 'Save Profile')}</Text>
              </Pressable>
            </View>

            <View style={[styles.surfaceCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <View style={styles.rowBetween}>
                <Text style={[styles.cardSubHead, { color: theme.text, marginBottom: 0 }]}>
                  {tr(lang, 'শিক্ষাগত যোগ্যতা', 'Education Records')}
                </Text>
                <Pressable
                  onPress={() => setEduModalOpen(true)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                >
                  <Plus size={15} color={theme.primary} />
                  <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 13 }}>
                    {tr(lang, 'নতুন যোগ করুন', 'Add Degree')}
                  </Text>
                </Pressable>
              </View>
              {(profile.education || []).length === 0 ? (
                <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 10 }}>
                  {tr(lang, 'শিক্ষাগত যোগ্যতা যোগ করলে অটো জব ম্যাচিং চালু হবে।', 'Add your degrees to unlock automatic job matching.')}
                </Text>
              ) : (
                profile.education.map((ed, idx) => (
                  <View key={ed.id || idx} style={[styles.eduRow, { borderTopColor: theme.border }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: theme.text, fontWeight: '800', fontSize: 14 }}>{ed.level.toUpperCase()}</Text>
                      <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>
                        {[ed.subject, ed.gpa ? `GPA ${ed.gpa}` : '', ed.passingYear].filter(Boolean).join(' · ')}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => {
                        const next = { ...profile, education: profile.education.filter((_, i) => i !== idx) };
                        void saveProfile(next, user.name);
                      }}
                    >
                      <Trash2 size={16} color={theme.danger} />
                    </Pressable>
                  </View>
                ))
              )}
            </View>

            <Pressable
              onPress={() => void handleLogout()}
              style={[styles.logoutCardBtn, { backgroundColor: theme.dangerBg, borderColor: theme.danger }]}
            >
              <LogOut size={16} color={theme.danger} />
              <Text style={{ color: theme.danger, fontWeight: '800', fontSize: 14 }}>
                {tr(lang, 'অ্যাকাউন্ট থেকে লগআউট করুন', 'Sign Out')}
              </Text>
            </Pressable>
          </KeyboardSafeScroll>
        )}

        {/* ───────────── TAB 1: EDITORIAL PROFESSIONAL HOME (ZERO AI GREETING FLUFF) ───────────── */}
        {!subRoute && tab === 'হোম' && (
          <View style={{ flex: 1 }}>
            <KeyboardSafeScroll
              contentContainerStyle={[styles.scrollContent, { paddingBottom: 28 }]}
              showsVerticalScrollIndicator={false}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={() => {
                    setRefreshing(true);
                    void loadAllData(token);
                  }}
                />
              }
            >
              {/* Authoritative Editorial Command Masthead */}
              <Reveal delay={0} distance={16}>
                <GradientBox
                  colors={['#080C1D', '#162044', '#1E3A8A']}
                  style={{ borderRadius: 24, padding: 17, marginBottom: 12 }}
                >
                  <FloatingOrb size={180} color="#4F46E5" top={-65} right={-40} opacity={0.28} />
                  <FloatingOrb size={140} color="#0EA5E9" bottom={-50} left={-35} opacity={0.18} period={8800} />

                  {/* Top Live Status & Instant E-Paper Shortcut */}
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        backgroundColor: 'rgba(255,255,255,0.11)',
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: 20,
                      }}
                    >
                      <BlinkingDot size={7} color="#34D399" haloColor="rgba(52, 211, 153, 0.35)" />
                      <Text style={{ color: '#A5F3FC', fontSize: 11, fontWeight: '800' }}>
                        লাইভ সার্কুলার ইন্টেলিজেন্স
                      </Text>
                    </View>

                    <PressScale
                      onPress={() => setSubRoute('পত্রিকা')}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 5,
                        backgroundColor: 'rgba(56,189,248,0.18)',
                        borderWidth: 1,
                        borderColor: 'rgba(125,211,252,0.3)',
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: 14,
                      }}
                    >
                      <Newspaper size={12} color="#7DD3FC" />
                      <Text style={{ color: '#E0F2FE', fontSize: 11, fontWeight: '800' }}>আজকের পত্রিকা</Text>
                    </PressScale>
                  </View>

                  <Text style={{ color: '#FFFFFF', fontSize: 19.5, fontWeight: '900', lineHeight: 27 }}>
                    সরকারি, ব্যাংক ও বেসরকারি নিয়োগ কেন্দ্র
                  </Text>

                  {/* 3-Column Compact Live Telemetry Strip */}
                  <View
                    style={{
                      flexDirection: 'row',
                      backgroundColor: 'rgba(15,23,42,0.46)',
                      borderWidth: 1,
                      borderColor: 'rgba(255,255,255,0.1)',
                      borderRadius: 15,
                      paddingVertical: 10,
                      paddingHorizontal: 8,
                      marginTop: 11,
                      marginBottom: 13,
                    }}
                  >
                    <Pressable onPress={() => openPage('চাকরি', null, 'all')} style={{ flex: 1, alignItems: 'center' }}>
                      <CountUp
                        value={jobs.length}
                        format={(n) => bnNum(n, 'bn')}
                        style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '900' }}
                      />
                      <Text style={{ color: '#94A3B8', fontSize: 10.5, fontWeight: '700', marginTop: 1 }}>
                        চলমান পদ
                      </Text>
                    </Pressable>

                    <View style={{ width: 1, backgroundColor: 'rgba(255,255,255,0.12)' }} />

                    <Pressable onPress={() => openPage('চাকরি', null, 'eligible')} style={{ flex: 1, alignItems: 'center' }}>
                      <CountUp
                        value={matchedJobs.length}
                        format={(n) => bnNum(n, 'bn')}
                        style={{ color: '#6EE7B7', fontSize: 17, fontWeight: '900' }}
                      />
                      <Text style={{ color: '#A7F3D0', fontSize: 10.5, fontWeight: '700', marginTop: 1 }}>
                        যোগ্যতার ম্যাচ
                      </Text>
                    </Pressable>

                    <View style={{ width: 1, backgroundColor: 'rgba(255,255,255,0.12)' }} />

                    <Pressable onPress={() => setHomeFeedTab('deadlines')} style={{ flex: 1, alignItems: 'center' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                        <BlinkingDot size={6} color="#F87171" haloColor="rgba(248,113,113,0.4)" />
                        <CountUp
                          value={dueIn7dCount}
                          format={(n) => bnNum(n, 'bn')}
                          style={{ color: '#FCA5A5', fontSize: 17, fontWeight: '900' }}
                        />
                      </View>
                      <Text style={{ color: '#FECACA', fontSize: 10.5, fontWeight: '700', marginTop: 1 }}>
                        ৭ দিনে শেষ
                      </Text>
                    </Pressable>
                  </View>

                  {/* Integrated Smart Search + Advanced Filter Trigger */}
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <View
                      style={{
                        flex: 1,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                        borderRadius: 14,
                        backgroundColor: '#FFFFFF',
                        paddingLeft: 12,
                        paddingRight: 5,
                        paddingVertical: 4,
                      }}
                    >
                      <Search size={17} color="#64748B" />
                      <TextInput
                        value={heroSearch}
                        onChangeText={setHeroSearch}
                        onSubmitEditing={() => {
                          setSearchQuery(heroSearch.trim());
                          setJobViewMode('all');
                          setTab('চাকরি');
                        }}
                        placeholder="পদ, মন্ত্রণালয়, ব্যাংক বা জেলা…"
                        placeholderTextColor="#94A3B8"
                        style={[styles.searchPillInput, { color: '#0F172A', fontSize: 13.5 }]}
                      />
                      <PressScale
                        onPress={() => {
                          setSearchQuery(heroSearch.trim());
                          setJobViewMode('all');
                          setTab('চাকরি');
                        }}
                        style={{
                          backgroundColor: '#1E3A8A',
                          borderRadius: 11,
                          paddingHorizontal: 13,
                          paddingVertical: 8,
                          overflow: 'hidden',
                        }}
                      >
                        <ShimmerSweep width={100} />
                        <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 12.5 }}>খুঁজুন</Text>
                      </PressScale>
                    </View>

                    <PressScale
                      onPress={() => {
                        setTab('চাকরি');
                        setFilterSheetOpen(true);
                      }}
                      style={{
                        width: 44,
                        borderRadius: 14,
                        backgroundColor: 'rgba(255,255,255,0.16)',
                        borderWidth: 1,
                        borderColor: 'rgba(255,255,255,0.24)',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Filter size={17} color="#FFFFFF" />
                      {activeAdvancedFilterCount > 0 && (
                        <View style={styles.notifDot}>
                          <Text style={styles.notifDotText}>{activeAdvancedFilterCount}</Text>
                        </View>
                      )}
                    </PressScale>
                  </View>
                </GradientBox>
              </Reveal>

              {/* Compact 1-Line Profile Match Bar */}
              {profileCompletion < 100 && (
                <PressScale
                  onPress={() => setSubRoute('প্রোফাইল')}
                  style={[styles.profileBarCard, { backgroundColor: theme.card, borderColor: theme.border, paddingVertical: 11 }]}
                >
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={{ color: theme.text, fontWeight: '800', fontSize: 12.5 }}>
                        নির্ভুল যোগ্যতা ম্যাচিং ও নোটিফিকেশনের জন্য প্রোফাইল সম্পূর্ণ করুন
                      </Text>
                      <Text style={{ color: theme.primary, fontWeight: '900', fontSize: 12.5 }}>
                        {bnNum(profileCompletion, 'bn')}%
                      </Text>
                    </View>
                    <AnimatedBar percent={profileCompletion} color={theme.primary} track={theme.chipBg} />
                  </View>
                  <ChevronRight size={17} color={theme.primary} />
                </PressScale>
              )}

              {/* Dual Circular Mode Switcher: Post-by-Post vs Consolidated Full Circular */}
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: theme.card,
                  borderColor: theme.border,
                  borderWidth: 1,
                  borderRadius: 15,
                  padding: 4,
                  marginBottom: 10,
                }}
              >
                <Pressable
                  onPress={() => setCircularDisplayMode('post')}
                  style={{
                    flex: 1,
                    paddingVertical: 8,
                    borderRadius: 11,
                    alignItems: 'center',
                    backgroundColor: circularDisplayMode === 'post' ? theme.primary : 'transparent',
                  }}
                >
                  <Text
                    style={{
                      color: circularDisplayMode === 'post' ? '#FFFFFF' : theme.textSub,
                      fontWeight: '800',
                      fontSize: 12.5,
                    }}
                  >
                    পদ অনুযায়ী আলাদা ({bnNum(jobs.length, 'bn')})
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setCircularDisplayMode('circular')}
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    justifyContent: 'center',
                    gap: 5,
                    paddingVertical: 8,
                    borderRadius: 11,
                    alignItems: 'center',
                    backgroundColor: circularDisplayMode === 'circular' ? theme.primary : 'transparent',
                  }}
                >
                  <Layers size={13} color={circularDisplayMode === 'circular' ? '#FFFFFF' : theme.primary} />
                  <Text
                    style={{
                      color: circularDisplayMode === 'circular' ? '#FFFFFF' : theme.textSub,
                      fontWeight: '800',
                      fontSize: 12.5,
                    }}
                  >
                    সামগ্রিক বিজ্ঞপ্তি ({bnNum(allCircularGroups.length, 'bn')})
                  </Text>
                </Pressable>
              </View>

              {/* 3-Way Feed Lens Switcher */}
              <View style={[styles.segmentWrap, { backgroundColor: theme.chipBg, marginBottom: 12 }]}>
                <Pressable
                  onPress={() => setHomeFeedTab('matches')}
                  style={[styles.segmentBtn, homeFeedTab === 'matches' && { backgroundColor: theme.card }]}
                >
                  <Text
                    style={{
                      color: homeFeedTab === 'matches' ? theme.primary : theme.textMuted,
                      fontWeight: '800',
                      fontSize: 12.2,
                    }}
                  >
                    যোগ্যতার চাকরি
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setHomeFeedTab('deadlines')}
                  style={[
                    styles.segmentBtn,
                    { flexDirection: 'row', justifyContent: 'center', gap: 5 },
                    homeFeedTab === 'deadlines' && { backgroundColor: theme.card },
                  ]}
                >
                  <BlinkingDot size={6} color="#EF4444" haloColor="rgba(239, 68, 68, 0.38)" />
                  <Text
                    style={{
                      color: homeFeedTab === 'deadlines' ? theme.danger : theme.textMuted,
                      fontWeight: '800',
                      fontSize: 12.2,
                    }}
                  >
                    আসন্ন ডেডলাইন ({bnNum(dueIn7dCount, 'bn')})
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setHomeFeedTab('recent')}
                  style={[styles.segmentBtn, homeFeedTab === 'recent' && { backgroundColor: theme.card }]}
                >
                  <Text
                    style={{
                      color: homeFeedTab === 'recent' ? theme.primary : theme.textMuted,
                      fontWeight: '800',
                      fontSize: 12.2,
                    }}
                  >
                    সাম্প্রতিক ({bnNum(todayPublishedCount || jobs.length, 'bn')})
                  </Text>
                </Pressable>
              </View>

              <View style={styles.rowBetween}>
                <Text style={[styles.secTitle, { color: theme.text }]}>
                  {homeFeedTab === 'matches'
                    ? 'আপনার যোগ্যতা অনুযায়ী বাছাইকৃত'
                    : homeFeedTab === 'deadlines'
                      ? 'দ্রুত আবেদনের সময় শেষ হচ্ছে'
                      : 'সর্বশেষ প্রকাশিত নিয়োগসমূহ'}
                </Text>
                <Pressable
                  onPress={() => openPage('চাকরি', null, homeFeedTab === 'matches' ? 'eligible' : 'all')}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}
                >
                  <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 12.5 }}>সব দেখুন</Text>
                  <ArrowUpRight size={15} color={theme.primary} />
                </Pressable>
              </View>

              {jobsError && (
                <View style={[styles.surfaceCard, { backgroundColor: theme.dangerBg, borderColor: theme.danger, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
                  <Text style={{ color: theme.danger, fontWeight: '700', fontSize: 13 }}>
                    সংযোগ বিচ্ছিন্ন — সংরক্ষিত সার্কুলার দেখানো হচ্ছে।
                  </Text>
                  <Pressable onPress={() => void loadAllData(token)}>
                    <RefreshCw size={16} color={theme.danger} />
                  </Pressable>
                </View>
              )}

              {jobsLoading && jobs.length === 0 ? (
                <>
                  <Skeleton color={theme.chipBg} />
                  <Skeleton color={theme.chipBg} />
                  <Skeleton color={theme.chipBg} />
                </>
              ) : circularDisplayMode === 'circular' ? (
                (homeFeedTab === 'matches'
                  ? homeMatchCircularGroups
                  : homeFeedTab === 'deadlines'
                    ? homeDeadlineCircularGroups
                    : allCircularGroups
                )
                  .slice(0, 14)
                  .map((g, idx) => renderCircularGroupCard(g, idx))
              ) : homeFeedTab === 'matches' ? (
                (matchedJobs.length > 0 ? matchedJobs : evaluatedJobs).slice(0, 14).map(renderAnimated)
              ) : homeFeedTab === 'deadlines' ? (
                dueSoonJobs.slice(0, 14).map(renderAnimated)
              ) : (
                [...evaluatedJobs]
                  .sort((a, b) => (b.job.published_at || '').localeCompare(a.job.published_at || ''))
                  .slice(0, 14)
                  .map(renderAnimated)
              )}
            </KeyboardSafeScroll>
          </View>
        )}

        {/* ───────────── TAB 2: JOBS, SAVED & TRACKER ───────────── */}
        {!subRoute && tab === 'চাকরি' && (
          <View style={{ flex: 1 }}>
            <View style={[styles.jobsFilterBox, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={[styles.jobsSearchWrap, { backgroundColor: theme.inputBg, borderColor: theme.border }]}>
                  <Search size={16} color={theme.textMuted} />
                  <TextInput
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    placeholder={tr(lang, 'পদ, সংস্থা বা জেলা…', 'Search jobs…')}
                    placeholderTextColor={theme.textMuted}
                    style={[styles.jobsSearchInput, { color: theme.text }]}
                  />
                  {Boolean(searchQuery) && (
                    <Pressable onPress={() => setSearchQuery('')}>
                      <X size={15} color={theme.textMuted} />
                    </Pressable>
                  )}
                </View>
                <Pressable
                  onPress={() => setFilterSheetOpen(true)}
                  style={[
                    styles.filterBtn,
                    {
                      backgroundColor: activeAdvancedFilterCount > 0 ? theme.primary : theme.primarySoft,
                      width: 'auto',
                      paddingHorizontal: 12,
                      flexDirection: 'row',
                      gap: 5,
                    },
                  ]}
                >
                  <Filter size={15} color={activeAdvancedFilterCount > 0 ? '#FFFFFF' : theme.primary} />
                  <Text
                    style={{
                      color: activeAdvancedFilterCount > 0 ? '#FFFFFF' : theme.primary,
                      fontSize: 12,
                      fontWeight: '800',
                    }}
                  >
                    ফিল্টার{activeAdvancedFilterCount > 0 ? ` (${bnNum(activeAdvancedFilterCount, 'bn')})` : ''}
                  </Text>
                </Pressable>
              </View>

              {/* Active Advanced Filter Summary Bar */}
              {activeAdvancedFilterCount > 0 && (
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
                  <Text style={{ color: theme.primary, fontSize: 11.5, fontWeight: '800', flex: 1 }} numberOfLines={1}>
                    সক্রিয় ফিল্টার: {[
                      catFilter !== 'all' ? catLabel(catFilter) : '',
                      eduFilter !== 'all' ? eduFilter.toUpperCase() : '',
                      gradeFilter !== 'all' ? gradeFilter.replace('g', 'গ্রেড ') : '',
                      districtFilter.trim(),
                      deadlineFilter !== 'all' ? deadlineFilter : '',
                      expFilter === 'fresher' ? 'অভিজ্ঞতা ছাড়া' : expFilter === 'experienced' ? 'অভিজ্ঞ' : '',
                      onlyEligibleFilter ? 'শুধু যোগ্য' : '',
                      onlyVerifiedFilter ? 'যাচাইকৃত' : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                  <Pressable onPress={resetAllJobFilters}>
                    <Text style={{ color: theme.danger, fontSize: 11.5, fontWeight: '900' }}>সব মুছুন ✕</Text>
                  </Pressable>
                </View>
              )}

              {/* Sub-mode tabs: All / Eligible / Saved / Applications */}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
                {([
                  ['all', `সব (${bnNum(jobs.length, lang)})`, `All (${jobs.length})`],
                  ['eligible', `যোগ্যতার (${bnNum(matchedJobs.length, lang)})`, `Matches (${matchedJobs.length})`],
                  ['saved', `সংরক্ষিত (${bnNum(privateData.savedJobUrls.length, lang)})`, `Saved (${privateData.savedJobUrls.length})`],
                  ['applications', `আবেদন (${bnNum(privateData.applications.length, lang)})`, `Applied (${privateData.applications.length})`],
                ] as const).map(([id, bn, en]) => {
                  const active = jobViewMode === id;
                  return (
                    <Pressable
                      key={id}
                      onPress={() => setJobViewMode(id)}
                      style={[styles.modePill, { backgroundColor: active ? theme.primary : theme.chipBg }]}
                    >
                      <Text style={{ color: active ? '#FFFFFF' : theme.text, fontSize: 12, fontWeight: '800' }}>
                        {lang === 'en' ? en : bn}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {/* Sector Chips */}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
                {([
                  ['all', 'সব ক্যাটাগরি', 'All Sectors'],
                  ['government', 'সরকারি', 'Govt'],
                  ['bank', 'ব্যাংক', 'Bank'],
                  ['private', 'বেসরকারি', 'Private'],
                  ['teaching', 'শিক্ষকতা', 'Teaching'],
                  ['ngo', 'এনজিও', 'NGO'],
                  ['it', 'আইটি', 'IT'],
                ] as const).map(([id, bn, en]) => {
                  const active = catFilter === id;
                  return (
                    <Pressable
                      key={id}
                      onPress={() => setCatFilter(id)}
                      style={[
                        styles.sectorChip,
                        {
                          borderColor: active ? theme.primary : theme.border,
                          backgroundColor: active ? theme.primarySoft : theme.card,
                        },
                      ]}
                    >
                      <Text style={{ color: active ? theme.primary : theme.textMuted, fontSize: 11, fontWeight: '700' }}>
                        {lang === 'en' ? en : bn}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {/* Dual Publishing Switcher inside Jobs Tab */}
              <View
                style={{
                  flexDirection: 'row',
                  backgroundColor: theme.chipBg,
                  borderRadius: 12,
                  padding: 3,
                  marginTop: 9,
                }}
              >
                <Pressable
                  onPress={() => setCircularDisplayMode('post')}
                  style={{
                    flex: 1,
                    paddingVertical: 7,
                    borderRadius: 9,
                    alignItems: 'center',
                    backgroundColor: circularDisplayMode === 'post' ? theme.card : 'transparent',
                  }}
                >
                  <Text
                    style={{
                      color: circularDisplayMode === 'post' ? theme.primary : theme.textMuted,
                      fontWeight: '800',
                      fontSize: 12,
                    }}
                  >
                    {tr(lang, `পদ অনুযায়ী (${bnNum(filteredJobs.length, lang)})`, `By Post (${filteredJobs.length})`)}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setCircularDisplayMode('circular')}
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    justifyContent: 'center',
                    gap: 5,
                    paddingVertical: 7,
                    borderRadius: 9,
                    alignItems: 'center',
                    backgroundColor: circularDisplayMode === 'circular' ? theme.card : 'transparent',
                  }}
                >
                  <Layers size={13} color={circularDisplayMode === 'circular' ? theme.primary : theme.textMuted} />
                  <Text
                    style={{
                      color: circularDisplayMode === 'circular' ? theme.primary : theme.textMuted,
                      fontWeight: '800',
                      fontSize: 12,
                    }}
                  >
                    {tr(
                      lang,
                      `সামগ্রিক বিজ্ঞপ্তি (${bnNum(filteredCircularGroups.length, lang)})`,
                      `Full Circulars (${filteredCircularGroups.length})`
                    )}
                  </Text>
                </Pressable>
              </View>
            </View>

            {circularDisplayMode === 'circular' ? (
              <FlatList
                data={filteredCircularGroups.slice(0, 150)}
                keyExtractor={(g) => g.key}
                renderItem={({ item, index }) => renderCircularGroupCard(item, index % 4)}
                contentContainerStyle={styles.scrollContent}
                initialNumToRender={7}
                maxToRenderPerBatch={8}
                windowSize={7}
                removeClippedSubviews
                showsVerticalScrollIndicator={false}
                refreshControl={
                  <RefreshControl
                    refreshing={refreshing}
                    onRefresh={() => {
                      setRefreshing(true);
                      void loadAllData(token);
                    }}
                  />
                }
                ListHeaderComponent={
                  <View>
                    <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700', marginBottom: 10 }}>
                      {bnNum(filteredCircularGroups.length, lang)}{' '}
                      {tr(lang, 'টি প্রতিষ্ঠানের সামগ্রিক নিয়োগ বিজ্ঞপ্তি পাওয়া গেছে', 'consolidated circulars found')}
                    </Text>
                    {filteredCircularGroups.length === 0 && (
                      <View
                        style={[
                          styles.surfaceCard,
                          { backgroundColor: theme.card, borderColor: theme.border, alignItems: 'center', paddingVertical: 32 },
                        ]}
                      >
                        <Layers size={26} color={theme.textMuted} />
                        <Text style={{ color: theme.textMuted, marginTop: 8, fontWeight: '600' }}>
                          {tr(lang, 'এই ফিল্টারে কোনো সামগ্রিক বিজ্ঞপ্তি পাওয়া যায়নি।', 'No circulars match filters.')}
                        </Text>
                      </View>
                    )}
                  </View>
                }
              />
            ) : (
            <FlatList
              data={filteredJobs.slice(0, 200)}
              keyExtractor={(it) => it.job.source_url}
              renderItem={({ item, index }) => renderAnimated(item, index % 4)}
              contentContainerStyle={styles.scrollContent}
              initialNumToRender={7}
              maxToRenderPerBatch={8}
              windowSize={7}
              removeClippedSubviews
              showsVerticalScrollIndicator={false}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={() => {
                    setRefreshing(true);
                    void loadAllData(token);
                  }}
                />
              }
              ListHeaderComponent={
              <View>
              <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700', marginBottom: 10 }}>
                {bnNum(filteredJobs.length, lang)} {tr(lang, 'টি আলাদা পদের সার্কুলার পাওয়া গেছে', 'post circulars found')}
              </Text>
              {filteredJobs.length === 0 ? (
                <View style={[styles.surfaceCard, { backgroundColor: theme.card, borderColor: theme.border, alignItems: 'center', paddingVertical: 32 }]}>
                  <Search size={26} color={theme.textMuted} />
                  <Text style={{ color: theme.textMuted, marginTop: 8, fontWeight: '600' }}>
                    {tr(lang, 'এই ফিল্টারে কোনো চাকরি পাওয়া যায়নি।', 'No jobs match the selected filters.')}
                  </Text>
                </View>
              ) : (
                null
              )}
              </View>
              }
            />
            )}
          </View>
        )}

        {/* ───────────── TAB 3: JOBMAMA ACADEMY ───────────── */}
        {!subRoute && tab === 'Academy' && (
          <AcademyScreen
            token={token}
            theme={theme}
            lang={lang}
            onStartPractice={(exId, ndId, title) => {
              setPracticePreset({ examId: exId, nodeId: ndId, title });
              setTab('প্র্যাকটিস');
            }}
            onAskMentor={() => setSubRoute('মেন্টর')}
          />
        )}

        {/* ───────────── TAB 4: PRACTICE, MODEL TEST & DAILY QUIZ ───────────── */}
        {!subRoute && tab === 'প্র্যাকটিস' && (
          <QuizScreen
            token={token}
            userName={user.name || 'Learner'}
            theme={theme}
            lang={lang}
            presetExamId={practicePreset?.examId}
            presetNodeId={practicePreset?.nodeId}
            presetTopicTitle={practicePreset?.title}
          />
        )}

        {/* ───────────── TAB 5: AI VOICE MOCK VIVA ───────────── */}
        {!subRoute && tab === 'ভাইভা' && (
          <MentorScreen token={token} theme={theme} lang={lang} initialMode="viva" />
        )}
      </Reveal>

      {/* Spacious, Clean 5-Tab Bottom Navigation Bar (Auto-hidden while typing so keyboard never cramps screen) */}
      {kbHeight === 0 && (
      <View
        style={[
          styles.bottomBar,
          {
            backgroundColor: theme.card,
            borderTopColor: theme.border,
            paddingBottom: botPad,
          },
        ]}
      >
        {(
          [
            { id: 'হোম' as const, bn: 'হোম', en: 'Home', Icon: Home },
            { id: 'চাকরি' as const, bn: 'চাকরি', en: 'Jobs', Icon: Search },
            { id: 'Academy' as const, bn: 'Academy', en: 'Academy', Icon: GraduationCap },
            { id: 'প্র্যাকটিস' as const, bn: 'এমসিকিউ', en: 'MCQs', Icon: Trophy },
            { id: 'ভাইভা' as const, bn: 'ভাইভা', en: 'Viva', Icon: Mic },
          ] as const
        ).map((item) => {
          const active = !subRoute && tab === item.id;
          const IconComp = item.Icon;
          return (
            <Pressable
              key={item.id}
              onPress={() => {
                setSubRoute(null);
                setTab(item.id);
              }}
              style={styles.tabBtn}
            >
              <View style={[styles.tabPill, active && { backgroundColor: theme.primarySoft }]}>
                <ActivePop active={active}>
                  <IconComp size={19} color={active ? theme.primary : theme.textMuted} />
                </ActivePop>
              </View>
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: active ? '800' : '600',
                  color: active ? theme.primary : theme.textMuted,
                }}
              >
                {lang === 'en' ? item.en : item.bn}
              </Text>
            </Pressable>
          );
        })}
      </View>
      )}

      {/* Sleek Trimmed Bento Side Drawer (Only non-bottom-bar tools, visually polished) */}
      <Modal visible={drawerOpen} transparent animationType="fade" onRequestClose={() => setDrawerOpen(false)}>
        <View style={styles.drawerOverlay}>
          <View style={[styles.drawerSheet, { backgroundColor: theme.bg, paddingTop: topPad + 6, paddingBottom: botPad + 12 }]}>
            <GradientBox
              colors={['#0F172A', '#1E1B4B', '#3730A3']}
              style={{ borderRadius: 20, padding: 15, marginBottom: 14 }}
            >
              <FloatingOrb size={120} color="#6366F1" top={-40} right={-30} opacity={0.32} />
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Pressable
                  onPress={() => openPage(undefined, 'প্রোফাইল')}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 11, flex: 1 }}
                >
                  <View
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 22,
                      backgroundColor: 'rgba(255,255,255,0.18)',
                      borderWidth: 1.5,
                      borderColor: '#818CF8',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '900' }}>
                      {(user.name || 'J').trim()[0]?.toUpperCase()}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: '#FFFFFF', fontSize: 15.5, fontWeight: '900' }} numberOfLines={1}>
                      {user.name || 'JobMama User'}
                    </Text>
                    <Text style={{ color: '#C7D2FE', fontSize: 11.5, marginTop: 2 }} numberOfLines={1}>
                      {tr(lang, `প্রোফাইল ${bnNum(profileCompletion, lang)}% সম্পূর্ণ · এডিট করুন`, `Profile ${profileCompletion}% · Edit`)}
                    </Text>
                  </View>
                </Pressable>
                <Pressable
                  onPress={() => setDrawerOpen(false)}
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 16,
                    backgroundColor: 'rgba(255,255,255,0.14)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <X size={16} color="#FFFFFF" />
                </Pressable>
              </View>
            </GradientBox>

            <Text style={{ color: theme.textMuted, fontSize: 11, fontWeight: '800', letterSpacing: 0.6, marginBottom: 8, paddingHorizontal: 4 }}>
              {tr(lang, 'স্মার্ট ক্যারিয়ার টুলস', 'SMART CAREER TOOLS')}
            </Text>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 9, paddingBottom: 12 }}>
              {[
                {
                  Icon: Newspaper,
                  fg: '#0284C7',
                  bg: theme.skyBg,
                  bn: 'আজকের দৈনিক পত্রিকা (HD)',
                  subBn: 'প্রথম আলো, ডেইলি স্টারসহ সব ই-পেপার পড়ুন',
                  en: 'Daily Newspapers (HD)',
                  act: () => openPage(undefined, 'পত্রিকা'),
                },
                {
                  Icon: Film,
                  fg: '#059669',
                  bg: theme.successBg,
                  bn: 'স্টাডি রিলস',
                  subBn: 'দৈনিক ৫০টি শিক্ষামূলক ও প্রস্তুতিমূলক শর্টস',
                  en: 'Study Reels (50/day)',
                  act: () => openPage(undefined, 'রিলস'),
                },
                {
                  Icon: Bookmark,
                  fg: '#7C3AED',
                  bg: theme.violetBg,
                  bn: 'সংরক্ষিত ও আবেদন ট্র্যাকার',
                  subBn: `${bnNum(privateData.savedJobUrls.length, lang)}টি সংরক্ষিত · ${bnNum(privateData.applications.length, lang)}টি আবেদন`,
                  en: 'Saved & Application Tracker',
                  act: () => openPage('চাকরি', null, 'saved'),
                },
                {
                  Icon: Bell,
                  fg: '#E11D48',
                  bg: theme.dangerBg,
                  bn: 'নোটিফিকেশন ও অ্যালার্ট মোড',
                  subBn:
                    alertMode === 'both'
                      ? 'দুই ভাবেই অ্যালার্ট সক্রিয় ⭐'
                      : alertMode === 'circular'
                        ? 'সামগ্রিক বিজ্ঞপ্তি অ্যালার্ট সক্রিয়'
                        : 'পদ অনুযায়ী অ্যালার্ট সক্রিয়',
                  en: 'Notifications & Alert Mode',
                  act: () => openPage(undefined, 'নোটিফিকেশন'),
                },
                ...(user.is_admin
                  ? [
                      {
                        Icon: Activity,
                        fg: theme.primary,
                        bg: theme.primarySoft,
                        bn: 'অ্যাডমিন ও সোর্স মনিটর',
                        subBn: 'স্ক্র্যাপার ও একাডেমি কভারেজ স্ট্যাটাস',
                        en: 'Admin & Source Monitor',
                        act: () => openPage(undefined, 'অ্যাডমিন'),
                      },
                    ]
                  : []),
              ].map((m, idx) => {
                const MIcon = m.Icon;
                return (
                  <Reveal key={idx} index={idx} distance={14} duration={360}>
                    <PressScale
                      onPress={m.act}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 11,
                        padding: 11,
                        borderRadius: 16,
                        borderWidth: 1,
                        borderColor: theme.border,
                        backgroundColor: theme.card,
                      }}
                    >
                      <View
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: 12,
                          backgroundColor: m.bg,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <MIcon size={18} color={m.fg} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: theme.text, fontSize: 13.5, fontWeight: '800' }}>
                          {lang === 'en' ? m.en : m.bn}
                        </Text>
                        {lang !== 'en' && (
                          <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 1 }} numberOfLines={1}>
                            {m.subBn}
                          </Text>
                        )}
                      </View>
                      <ChevronRight size={16} color={theme.textMuted} />
                    </PressScale>
                  </Reveal>
                );
              })}
            </ScrollView>

            <PressScale
              onPress={() => void handleLogout()}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                paddingVertical: 11,
                borderRadius: 14,
                backgroundColor: theme.dangerBg,
                borderWidth: 1,
                borderColor: theme.danger,
                marginTop: 4,
              }}
            >
              <LogOut size={16} color={theme.danger} />
              <Text style={{ color: theme.danger, fontSize: 13.5, fontWeight: '800' }}>
                {tr(lang, 'লগআউট করুন', 'Sign Out')}
              </Text>
            </PressScale>
          </View>
          <Pressable style={{ flex: 1 }} onPress={() => setDrawerOpen(false)} />
        </View>
      </Modal>

      {/* Consolidated Full Circular Master Modal (shows complete circular PDF + every post inside it) */}
      <Modal
        visible={Boolean(selectedCircularGroup)}
        animationType="slide"
        onRequestClose={() => setSelectedCircularGroupKey(null)}
      >
        {selectedCircularGroup && (
          <View style={{ flex: 1, backgroundColor: theme.bg, paddingTop: topPad }}>
            <View
              style={[
                styles.topHeaderInner,
                {
                  backgroundColor: theme.card,
                  borderBottomWidth: 1,
                  borderBottomColor: theme.border,
                  paddingHorizontal: 14,
                  paddingBottom: 12,
                },
              ]}
            >
              <Pressable onPress={() => setSelectedCircularGroupKey(null)} style={styles.headerLeft}>
                <ArrowLeft size={21} color={theme.primary} />
                <Text style={[styles.headerTitle, { color: theme.text }]} numberOfLines={1}>
                  {tr(lang, 'সামগ্রিক নিয়োগ বিজ্ঞপ্তি', 'Full Recruitment Circular')}
                </Text>
              </Pressable>
              <Pressable
                onPress={() =>
                  void Share.share({
                    message: `${selectedCircularGroup.headline}\n${selectedCircularGroup.circularUrl}`,
                  })
                }
                style={[styles.iconBtn, { backgroundColor: theme.chipBg }]}
              >
                <Share2 size={17} color={theme.text} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: botPad + 24 }]}>
              <GradientBox
                colors={['#0F172A', '#1E1B4B', '#3730A3']}
                style={{ borderRadius: 22, padding: 18, marginBottom: 14 }}
              >
                <FloatingOrb size={150} color="#6366F1" top={-50} right={-40} opacity={0.3} />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 8 }}>
                  <View style={{ backgroundColor: 'rgba(255,255,255,0.16)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 }}>
                    <Text style={{ color: '#E0E7FF', fontSize: 11, fontWeight: '800' }}>
                      {bnNum(selectedCircularGroup.items.length, lang)} {tr(lang, 'টি ক্যাটাগরির পদ', 'Post Categories')}
                    </Text>
                  </View>
                  {selectedCircularGroup.eligibleCount > 0 && (
                    <View style={{ backgroundColor: 'rgba(16,185,129,0.22)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 }}>
                      <Text style={{ color: '#6EE7B7', fontSize: 11, fontWeight: '900' }}>
                        ✓ {bnNum(selectedCircularGroup.eligibleCount, lang)} {tr(lang, 'টি পদে আপনার যোগ্যতা মিলেছে', 'Posts Match Your Profile')}
                      </Text>
                    </View>
                  )}
                  {selectedCircularGroup.deadline && (
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        backgroundColor: 'rgba(239,68,68,0.22)',
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: 12,
                      }}
                    >
                      <BlinkingDot size={7} color="#F87171" haloColor="rgba(248,113,113,0.4)" />
                      <Text style={{ color: '#FECACA', fontSize: 11, fontWeight: '800' }}>
                        {tr(lang, 'শেষ তারিখ:', 'Deadline:')} {selectedCircularGroup.deadline}
                      </Text>
                    </View>
                  )}
                </View>

                <Text style={{ color: '#FFFFFF', fontSize: 19, fontWeight: '900', lineHeight: 27 }}>
                  {selectedCircularGroup.headline}
                </Text>
                <Text style={{ color: '#C7D2FE', fontSize: 12.5, marginTop: 4 }}>
                  {selectedCircularGroup.orgName}
                </Text>

                <PressScale
                  onPress={() => setCircularUrl(selectedCircularGroup.circularUrl)}
                  style={{
                    marginTop: 14,
                    backgroundColor: '#FFFFFF',
                    borderRadius: 14,
                    paddingVertical: 12,
                    paddingHorizontal: 14,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    overflow: 'hidden',
                  }}
                >
                  <Newspaper size={17} color="#1E1B4B" />
                  <Text style={{ color: '#1E1B4B', fontWeight: '900', fontSize: 13.5 }}>
                    {tr(lang, 'সম্পূর্ণ মূল সার্কুলার / PDF বিজ্ঞপ্তি খুলুন', 'Open Complete Official Circular / PDF')}
                  </Text>
                </PressScale>

                {selectedCircularGroup.circularUrls.length > 1 && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
                    {selectedCircularGroup.circularUrls.slice(0, 6).map((u, uIdx) => (
                      <Pressable
                        key={u}
                        onPress={() => setCircularUrl(u)}
                        style={{
                          backgroundColor: 'rgba(255,255,255,0.16)',
                          borderRadius: 10,
                          paddingHorizontal: 11,
                          paddingVertical: 6,
                          marginRight: 7,
                        }}
                      >
                        <Text style={{ color: '#E0F2FE', fontSize: 11.5, fontWeight: '800' }}>
                          📄 বিজ্ঞপ্তি নথি {bnNum(uIdx + 1, 'bn')}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                )}
              </GradientBox>

              <Text style={[styles.secTitle, { color: theme.text, marginBottom: 10 }]}>
                {tr(
                  lang,
                  `এই বিজ্ঞপ্তির সব পদসমূহ (${bnNum(selectedCircularGroup.items.length, lang)}টি)`,
                  `All Posts in This Circular (${selectedCircularGroup.items.length})`
                )}
              </Text>

              {selectedCircularGroup.items.map((item, idx) => renderAnimated(item, idx))}
            </ScrollView>
          </View>
        )}
      </Modal>

      {/* Startup Notification Mode Question Modal (for existing users on first launch) */}
      <Modal visible={alertPromptOpen} transparent animationType="fade" onRequestClose={() => void persistAlertMode('both')}>
        <View style={styles.sheetOverlay}>
          <View style={[styles.sheetBox, { backgroundColor: theme.card, paddingBottom: botPad + 18 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 6 }}>
              <Bell size={20} color={theme.primary} />
              <Text style={{ color: theme.text, fontSize: 17, fontWeight: '900', flex: 1 }}>
                {tr(lang, 'কীভাবে চাকরির নোটিফিকেশন পেতে চান?', 'Choose Your Job Notification Style')}
              </Text>
            </View>
            <Text style={{ color: theme.textMuted, fontSize: 12.5, lineHeight: 18, marginBottom: 14 }}>
              {tr(
                lang,
                'আপনার প্রোফাইলের যোগ্যতার সাথে নতুন চাকরি মিললেই JobMama আপনাকে নোটিফিকেশন পাঠাবে। আপনার পছন্দের ধরনটি বেছে নিন:',
                'Whenever a new circular matches your profile qualifications, JobMama notifies you in your preferred format:'
              )}
            </Text>
            {(
              [
                {
                  id: 'both' as const,
                  title: 'দুই ভাবেই নোটিফিকেশন চাই (রেকমেন্ডেড ⭐)',
                  desc: 'সামগ্রিক নিয়োগ বিজ্ঞপ্তি + আপনার যোগ্যতার আলাদা পদ—দুই ভাবেই অ্যালার্ট পাবেন',
                },
                {
                  id: 'circular' as const,
                  title: 'সামগ্রিক নিয়োগ বিজ্ঞপ্তি আকারে',
                  desc: 'যেমন: “প্রাণিসম্পদ অধিদপ্তরে নিয়োগ বিজ্ঞপ্তি প্রকাশ” — ভেতরে সম্পূর্ণ সার্কুলার',
                },
                {
                  id: 'post' as const,
                  title: 'শুধু পদ অনুযায়ী আলাদাভাবে',
                  desc: 'যে নির্দিষ্ট পদে আপনার যোগ্যতা মিলবে শুধু সেই পদের নোটিফিকেশন',
                },
              ] as const
            ).map((opt) => (
              <PressScale
                key={opt.id}
                onPress={() => void persistAlertMode(opt.id)}
                style={{
                  padding: 13,
                  borderRadius: 15,
                  borderWidth: 1.5,
                  borderColor: opt.id === 'both' ? theme.primary : theme.border,
                  backgroundColor: opt.id === 'both' ? theme.primarySoft : theme.inputBg,
                  marginBottom: 9,
                }}
              >
                <Text style={{ color: opt.id === 'both' ? theme.primary : theme.text, fontWeight: '900', fontSize: 13.5 }}>
                  {opt.title}
                </Text>
                <Text style={{ color: theme.textSub, fontSize: 12, marginTop: 3, lineHeight: 17 }}>{opt.desc}</Text>
              </PressScale>
            ))}
          </View>
        </View>
      </Modal>

      {/* Native Job Details Modal */}
      <Modal visible={Boolean(selectedJob)} animationType="slide" onRequestClose={() => setSelectedJob(null)}>
        {selectedJob && (
          <View style={{ flex: 1, backgroundColor: theme.bg, paddingTop: topPad }}>
            <View style={[styles.topHeaderInner, { backgroundColor: theme.card, borderBottomWidth: 1, borderBottomColor: theme.border, paddingHorizontal: 14, paddingBottom: 12 }]}>
              <Pressable onPress={() => setSelectedJob(null)} style={styles.headerLeft}>
                <ArrowLeft size={21} color={theme.primary} />
                <Text style={[styles.headerTitle, { color: theme.text }]}>
                  {tr(lang, 'সার্কুলারের বিস্তারিত', 'Circular Details')}
                </Text>
              </Pressable>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Pressable onPress={() => toggleSaveJob(selectedJob.source_url)} style={[styles.iconBtn, { backgroundColor: theme.chipBg }]}>
                  <Heart
                    size={18}
                    color={privateData.savedJobUrls.includes(selectedJob.source_url) ? '#E11D48' : theme.text}
                    fill={privateData.savedJobUrls.includes(selectedJob.source_url) ? '#E11D48' : 'transparent'}
                  />
                </Pressable>
                <Pressable
                  onPress={() =>
                    void Share.share({
                      message: `${selectedJob.title} (${selectedJob.organization || ''})\n${selectedJob.source_url}`,
                    })
                  }
                  style={[styles.iconBtn, { backgroundColor: theme.chipBg }]}
                >
                  <Share2 size={17} color={theme.text} />
                </Pressable>
              </View>
            </View>

            <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: botPad + 24 }]}>
              <View style={[styles.surfaceCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <Text style={{ color: theme.text, fontSize: 19, fontWeight: '900', lineHeight: 27 }}>
                  {selectedJob.title}
                </Text>
                <Text style={{ color: theme.primary, fontSize: 14, fontWeight: '800', marginTop: 6 }}>
                  {selectedJob.organization || selectedJob.org || ''}
                </Text>

                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                  {selectedJob.deadline && (
                    <View
                      style={[
                        styles.pillMini,
                        {
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 6,
                          backgroundColor: theme.dangerBg,
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                        },
                      ]}
                    >
                      <BlinkingDot size={7} color="#EF4444" haloColor="rgba(239, 68, 68, 0.36)" />
                      <Text style={{ color: theme.danger, fontWeight: '900', fontSize: 12 }}>
                        {tr(lang, 'শেষ তারিখ:', 'Deadline:')} {selectedJob.deadline}
                      </Text>
                    </View>
                  )}
                  {(selectedJob.salary_text || selectedJob.salary) && (
                    <View style={[styles.pillMini, { backgroundColor: theme.chipBg, paddingHorizontal: 10, paddingVertical: 5 }]}>
                      <Text style={{ color: theme.textSub, fontWeight: '700', fontSize: 12 }}>
                        💰 {selectedJob.salary_text || selectedJob.salary}
                      </Text>
                    </View>
                  )}
                  {selectedJob.job_grade != null && (
                    <View style={[styles.pillMini, { backgroundColor: theme.primarySoft, paddingHorizontal: 10, paddingVertical: 5 }]}>
                      <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 12 }}>
                        গ্রেড-{bnNum(selectedJob.job_grade, lang)}
                      </Text>
                    </View>
                  )}
                </View>

                {/* Detailed Profile Eligibility Analysis */}
                {(() => {
                  const found = evaluatedJobs.find((x) => x.job.source_url === selectedJob.source_url);
                  const m = found?.match;
                  const b = matchBadge(m?.status || 'potential');
                  return (
                    <View style={{ backgroundColor: b.bg, borderRadius: 14, padding: 14, marginTop: 16 }}>
                      <Text style={{ color: b.fg, fontWeight: '900', fontSize: 14 }}>
                        {tr(lang, 'আপনার যোগ্যতা বিশ্লেষণ:', 'Your Eligibility Match:')} {b.text}
                      </Text>
                      <Text style={{ color: theme.textSub, fontSize: 13, marginTop: 5, lineHeight: 19 }}>
                        {m?.reasons?.length
                          ? m.reasons.join(' · ')
                          : tr(
                              lang,
                              'আবেদনের পূর্বে নিচে মূল বিজ্ঞপ্তি খুলে শিক্ষাগত ও বয়সের শর্ত নিশ্চিত করুন।',
                              'Verify official circular requirements below before applying.'
                            )}
                      </Text>
                    </View>
                  );
                })()}

                <View style={{ gap: 10, marginTop: 18 }}>
                  <Pressable
                    onPress={() => applyJob(selectedJob)}
                    style={[styles.primaryCta, { backgroundColor: theme.primary }]}
                  >
                    <ExternalLink size={16} color="#FFFFFF" />
                    <Text style={styles.primaryCtaText}>
                      {tr(lang, 'আবেদন করুন ও ট্র্যাকারে যুক্ত করুন', 'Apply Now & Track Application')}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      const raw = selectedJob.circular_url || selectedJob.source_url;
                      setCircularUrl(raw);
                    }}
                    style={[styles.secondaryCta, { backgroundColor: theme.primarySoft }]}
                  >
                    <Newspaper size={16} color={theme.primary} />
                    <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 14 }}>
                      {tr(lang, 'মূল সার্কুলার / বিজ্ঞপ্তি দেখুন', 'View Official Circular / PDF')}
                    </Text>
                  </Pressable>

                  {/* Cross-Link to Consolidated Full Circular when this post belongs to a multi-post circular */}
                  {(() => {
                    const parentGrp = allCircularGroups.find((g) =>
                      g.items.some((it) => it.job.source_url === selectedJob.source_url)
                    );
                    if (!parentGrp || parentGrp.items.length <= 1) return null;
                    return (
                      <PressScale
                        onPress={() => {
                          setSelectedJob(null);
                          setSelectedCircularGroupKey(parentGrp.key);
                        }}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 10,
                          padding: 13,
                          borderRadius: 14,
                          borderWidth: 1,
                          borderColor: theme.primary,
                          backgroundColor: theme.cardAlt,
                        }}
                      >
                        <Layers size={18} color={theme.primary} />
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: theme.primary, fontWeight: '900', fontSize: 13 }}>
                            এই প্রতিষ্ঠানের সামগ্রিক বিজ্ঞপ্তি ও সব পদ দেখুন ({bnNum(parentGrp.items.length, 'bn')}টি পদ)
                          </Text>
                          <Text style={{ color: theme.textMuted, fontSize: 11.5, marginTop: 1 }}>
                            {parentGrp.headline}
                          </Text>
                        </View>
                        <ChevronRight size={17} color={theme.primary} />
                      </PressScale>
                    );
                  })()}
                </View>
              </View>
            </ScrollView>
          </View>
        )}
      </Modal>

      {/* Pinch-Zoomable Official Circular Viewer */}
      <Modal visible={Boolean(circularUrl)} animationType="slide" onRequestClose={() => setCircularUrl(null)}>
        <View style={{ flex: 1, backgroundColor: theme.bg, paddingTop: topPad }}>
          <View style={[styles.topHeaderInner, { backgroundColor: theme.card, borderBottomWidth: 1, borderBottomColor: theme.border, paddingHorizontal: 14, paddingBottom: 12 }]}>
            <Pressable onPress={() => setCircularUrl(null)} style={styles.headerLeft}>
              <ArrowLeft size={21} color={theme.primary} />
              <Text style={[styles.headerTitle, { color: theme.text }]}>{tr(lang, 'মূল সার্কুলার', 'Official Circular')}</Text>
            </Pressable>
            {circularUrl && (
              <Pressable onPress={() => void Linking.openURL(circularUrl)}>
                <ExternalLink size={18} color={theme.primary} />
              </Pressable>
            )}
          </View>
          {circularUrl && (
            <WebView
              originWhitelist={['*']}
              source={
                circularUrl.toLowerCase().endsWith('.pdf')
                  ? {
                      baseUrl: 'https://jobmama.pages.dev',
                      html: pdfJsReaderHtml(circularUrl, selectedJob?.title || 'Circular'),
                    }
                  : { uri: circularUrl }
              }
              style={{ flex: 1 }}
              scalesPageToFit
              builtInZoomControls
              displayZoomControls={false}
              javaScriptEnabled
              domStorageEnabled
            />
          )}
        </View>
      </Modal>

      {/* Detailed Multi-Criteria Job Filtering Studio Bottom Sheet */}
      <Modal visible={filterSheetOpen} transparent animationType="slide" onRequestClose={() => setFilterSheetOpen(false)}>
        <View style={styles.sheetOverlay}>
          <Pressable style={{ flex: 1 }} onPress={() => setFilterSheetOpen(false)} />
          <View
            style={[
              styles.sheetBox,
              {
                backgroundColor: theme.card,
                paddingBottom: kbHeight > 0 ? kbHeight + 12 : botPad + 16,
                maxHeight: '90%',
              },
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <View>
                <Text style={{ color: theme.text, fontSize: 17, fontWeight: '900' }}>বিস্তারিত চাকরি ফিল্টার</Text>
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                  খাত, যোগ্যতা, গ্রেড, বিভাগ, জেলা ও ডেডলাইন অনুযায়ী খুঁজুন
                </Text>
              </View>
              <Pressable
                onPress={() => setFilterSheetOpen(false)}
                style={[styles.iconBtn, { backgroundColor: theme.chipBg }]}
              >
                <X size={17} color={theme.text} />
              </Pressable>
            </View>

            <KeyboardSafeScroll showsVerticalScrollIndicator={false} extraOffset={24} contentContainerStyle={{ gap: 14, paddingBottom: 10 }}>
              {/* 1. Sort Order */}
              <View>
                <Text style={{ color: theme.text, fontSize: 13, fontWeight: '800', marginBottom: 7 }}>
                  ১. সাজানোর ক্রম
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
                  {(
                    [
                      ['match', 'আমার যোগ্যতা আগে'],
                      ['deadline', 'ডেডলাইন আগে শেষ হবে'],
                      ['newest', 'সর্বশেষ প্রকাশিত আগে'],
                    ] as const
                  ).map(([id, label]) => {
                    const on = jobSort === id;
                    return (
                      <Pressable
                        key={id}
                        onPress={() => setJobSort(id)}
                        style={{
                          paddingHorizontal: 12,
                          paddingVertical: 7,
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: on ? theme.primary : theme.border,
                          backgroundColor: on ? theme.primary : theme.inputBg,
                        }}
                      >
                        <Text style={{ color: on ? '#FFFFFF' : theme.text, fontSize: 12, fontWeight: '800' }}>
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* 2. Job Sector */}
              <View>
                <Text style={{ color: theme.text, fontSize: 13, fontWeight: '800', marginBottom: 7 }}>
                  ২. চাকরির ধরন / খাত
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
                  {(
                    [
                      ['all', 'সব খাত'],
                      ['government', 'সরকারি'],
                      ['bank', 'ব্যাংক'],
                      ['private', 'বেসরকারি'],
                      ['teaching', 'শিক্ষকতা / NTRCA'],
                      ['ngo', 'এনজিও'],
                      ['it', 'আইটি ও প্রকৌশল'],
                      ['university', 'বিশ্ববিদ্যালয়'],
                    ] as const
                  ).map(([id, label]) => {
                    const on = catFilter === id;
                    return (
                      <Pressable
                        key={id}
                        onPress={() => setCatFilter(id)}
                        style={{
                          paddingHorizontal: 11,
                          paddingVertical: 7,
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: on ? theme.primary : theme.border,
                          backgroundColor: on ? theme.primarySoft : theme.inputBg,
                        }}
                      >
                        <Text style={{ color: on ? theme.primary : theme.textSub, fontSize: 12, fontWeight: '800' }}>
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* 3. Education Qualification */}
              <View>
                <Text style={{ color: theme.text, fontSize: 13, fontWeight: '800', marginBottom: 7 }}>
                  ৩. শিক্ষাগত যোগ্যতা
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
                  {(
                    [
                      ['all', 'সব যোগ্যতা'],
                      ['ssc', 'এসএসসি / সমমান'],
                      ['hsc', 'এইচএসসি / সমমান'],
                      ['diploma', 'ডিপ্লোমা ইঞ্জিনিয়ারিং'],
                      ['bachelors', 'স্নাতক / অনার্স / BSc / BBA'],
                      ['masters', 'স্নাতকোত্তর / মাস্টার্স'],
                    ] as const
                  ).map(([id, label]) => {
                    const on = eduFilter === id;
                    return (
                      <Pressable
                        key={id}
                        onPress={() => setEduFilter(id)}
                        style={{
                          paddingHorizontal: 11,
                          paddingVertical: 7,
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: on ? theme.primary : theme.border,
                          backgroundColor: on ? theme.primarySoft : theme.inputBg,
                        }}
                      >
                        <Text style={{ color: on ? theme.primary : theme.textSub, fontSize: 12, fontWeight: '800' }}>
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* 4. Government Pay Grade */}
              <View>
                <Text style={{ color: theme.text, fontSize: 13, fontWeight: '800', marginBottom: 7 }}>
                  ৪. সরকারি বেতন গ্রেড
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
                  {(
                    [
                      ['all', 'সব গ্রেড'],
                      ['g9', '৯ম গ্রেড (১ম শ্রেণি)'],
                      ['g10', '১০ম গ্রেড'],
                      ['g11_12', '১১তম–১২তম গ্রেড'],
                      ['g13_16', '১৩তম–১৬তম গ্রেড'],
                      ['g17_20', '১৭তম–২০তম গ্রেড'],
                    ] as const
                  ).map(([id, label]) => {
                    const on = gradeFilter === id;
                    return (
                      <Pressable
                        key={id}
                        onPress={() => setGradeFilter(id)}
                        style={{
                          paddingHorizontal: 11,
                          paddingVertical: 7,
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: on ? theme.primary : theme.border,
                          backgroundColor: on ? theme.primarySoft : theme.inputBg,
                        }}
                      >
                        <Text style={{ color: on ? theme.primary : theme.textSub, fontSize: 12, fontWeight: '800' }}>
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* 5. Deadline & Experience */}
              <View>
                <Text style={{ color: theme.text, fontSize: 13, fontWeight: '800', marginBottom: 7 }}>
                  ৫. ডেডলাইন ও অভিজ্ঞতা
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 8 }}>
                  {(
                    [
                      ['all', 'সব সময়সীমা'],
                      ['3d', 'আগামী ৩ দিনে শেষ'],
                      ['7d', 'আগামী ৭ দিনে শেষ'],
                      ['15d', 'আগামী ১৫ দিনে শেষ'],
                      ['new7d', 'নতুন প্রকাশিত (৭ দিন)'],
                    ] as const
                  ).map(([id, label]) => {
                    const on = deadlineFilter === id;
                    return (
                      <Pressable
                        key={id}
                        onPress={() => setDeadlineFilter(id)}
                        style={{
                          paddingHorizontal: 11,
                          paddingVertical: 7,
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: on ? theme.danger : theme.border,
                          backgroundColor: on ? theme.dangerBg : theme.inputBg,
                        }}
                      >
                        <Text style={{ color: on ? theme.danger : theme.textSub, fontSize: 12, fontWeight: '800' }}>
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
                  {(
                    [
                      ['all', 'অভিজ্ঞতা: সব'],
                      ['fresher', 'অভিজ্ঞতা ছাড়া (Fresher)'],
                      ['experienced', 'অভিজ্ঞতাসম্পন্ন'],
                    ] as const
                  ).map(([id, label]) => {
                    const on = expFilter === id;
                    return (
                      <Pressable
                        key={id}
                        onPress={() => setExpFilter(id)}
                        style={{
                          paddingHorizontal: 11,
                          paddingVertical: 7,
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: on ? theme.success : theme.border,
                          backgroundColor: on ? theme.successBg : theme.inputBg,
                        }}
                      >
                        <Text style={{ color: on ? theme.success : theme.textSub, fontSize: 12, fontWeight: '800' }}>
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* 6. Division Quick Chips + District Search */}
              <View>
                <Text style={{ color: theme.text, fontSize: 13, fontWeight: '800', marginBottom: 7 }}>
                  ৬. বিভাগ ও জেলা
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                  <Pressable
                    onPress={() => setDistrictFilter('')}
                    style={{
                      paddingHorizontal: 11,
                      paddingVertical: 6,
                      borderRadius: 11,
                      marginRight: 6,
                      backgroundColor: !districtFilter ? theme.primary : theme.chipBg,
                    }}
                  >
                    <Text style={{ color: !districtFilter ? '#FFFFFF' : theme.text, fontSize: 12, fontWeight: '800' }}>
                      সারা বাংলাদেশ
                    </Text>
                  </Pressable>
                  {BD_DIVISIONS.map((div) => {
                    const on = districtFilter.trim() === div;
                    return (
                      <Pressable
                        key={div}
                        onPress={() => setDistrictFilter(on ? '' : div)}
                        style={{
                          paddingHorizontal: 11,
                          paddingVertical: 6,
                          borderRadius: 11,
                          marginRight: 6,
                          backgroundColor: on ? theme.primary : theme.chipBg,
                        }}
                      >
                        <Text style={{ color: on ? '#FFFFFF' : theme.text, fontSize: 12, fontWeight: '800' }}>
                          {div}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
                <TextInput
                  value={districtFilter}
                  onChangeText={setDistrictFilter}
                  placeholder="যেকোনো জেলার নাম লিখুন (যেমন: ময়মনসিংহ, কুমিল্লা, বগুড়া)…"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.fieldInput, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text, marginBottom: 0 }]}
                />
              </View>

              {/* 7. Smart Switches */}
              <View
                style={{
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: theme.border,
                  backgroundColor: theme.inputBg,
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                }}
              >
                <View style={styles.toggleRow}>
                  <Text style={{ color: theme.text, fontSize: 13, fontWeight: '800', flex: 1 }}>
                    শুধু আমার ১০০% যোগ্যতার চাকরি দেখান
                  </Text>
                  <Switch
                    value={onlyEligibleFilter}
                    onValueChange={setOnlyEligibleFilter}
                    trackColor={{ false: theme.border, true: theme.primary }}
                    thumbColor="#FFFFFF"
                  />
                </View>
                <View style={styles.toggleRow}>
                  <Text style={{ color: theme.text, fontSize: 13, fontWeight: '800', flex: 1 }}>
                    শুধু অফিশিয়াল যাচাইকৃত (Verified) সার্কুলার
                  </Text>
                  <Switch
                    value={onlyVerifiedFilter}
                    onValueChange={setOnlyVerifiedFilter}
                    trackColor={{ false: theme.border, true: theme.success }}
                    thumbColor="#FFFFFF"
                  />
                </View>
              </View>
            </KeyboardSafeScroll>

            <View style={{ flexDirection: 'row', gap: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: theme.border }}>
              <Pressable
                onPress={resetAllJobFilters}
                style={[styles.secondaryCta, { backgroundColor: theme.chipBg, flex: 0.75 }]}
              >
                <Text style={{ color: theme.text, fontWeight: '800', fontSize: 13 }}>সব রিসেট</Text>
              </Pressable>
              <Pressable
                onPress={() => setFilterSheetOpen(false)}
                style={[styles.primaryCta, { backgroundColor: theme.primary, flex: 1.4 }]}
              >
                <Text style={styles.primaryCtaText}>
                  {bnNum(circularDisplayMode === 'circular' ? filteredCircularGroups.length : filteredJobs.length, 'bn')}টি সার্কুলার দেখুন
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Add Education Sheet */}
      <Modal visible={eduModalOpen} transparent animationType="slide" onRequestClose={() => setEduModalOpen(false)}>
        <View style={styles.sheetOverlay}>
          <Pressable style={{ flex: 1 }} onPress={() => setEduModalOpen(false)} />
          <View style={[styles.sheetBox, { backgroundColor: theme.card, paddingBottom: kbHeight > 0 ? kbHeight + 14 : botPad + 16 }]}>
            <Text style={[styles.cardSubHead, { color: theme.text }]}>{tr(lang, 'নতুন শিক্ষাগত যোগ্যতা', 'Add Education')}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
              {GENERAL_EDUCATION_LEVELS.slice(0, 8).map((lv) => (
                <Pressable
                  key={lv.id}
                  onPress={() => setNewEduLevel(lv.id)}
                  style={[styles.modePill, { backgroundColor: newEduLevel === lv.id ? theme.primary : theme.chipBg }]}
                >
                  <Text style={{ color: newEduLevel === lv.id ? '#FFFFFF' : theme.text, fontSize: 12, fontWeight: '700' }}>
                    {lv.label}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            <TextInput
              value={newEduSubj}
              onChangeText={setNewEduSubj}
              placeholder={tr(lang, 'বিষয় / বিভাগ', 'Subject / Group')}
              placeholderTextColor={theme.textMuted}
              style={[styles.fieldInput, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TextInput
                value={newEduGpa}
                onChangeText={setNewEduGpa}
                placeholder="GPA / CGPA"
                keyboardType="decimal-pad"
                placeholderTextColor={theme.textMuted}
                style={[styles.fieldInput, { flex: 1, backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
              />
              <TextInput
                value={newEduYear}
                onChangeText={setNewEduYear}
                placeholder={tr(lang, 'পাশের সাল', 'Year')}
                keyboardType="number-pad"
                placeholderTextColor={theme.textMuted}
                style={[styles.fieldInput, { flex: 1, backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
              />
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable
                onPress={() => setEduModalOpen(false)}
                style={[styles.secondaryCta, { backgroundColor: theme.chipBg, flex: 1 }]}
              >
                <Text style={{ color: theme.text, fontWeight: '800' }}>{tr(lang, 'বাতিল', 'Cancel')}</Text>
              </Pressable>
              <Pressable
                onPress={async () => {
                  const statusVal = (newEduYear.trim() ? 'completed' : 'studying') as 'completed' | 'studying';
                  const next: ProfileData = {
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
                        resultStatus: statusVal,
                        currentStatus: statusVal,
                      },
                      ...(profile.education || []),
                    ],
                  };
                  setEduModalOpen(false);
                  setNewEduSubj('');
                  setNewEduGpa('');
                  setNewEduYear('');
                  await saveProfile(next, user.name);
                }}
                style={[styles.primaryCta, { backgroundColor: theme.primary, flex: 1 }]}
              >
                <Text style={styles.primaryCtaText}>{tr(lang, 'যোগ করুন', 'Save')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

applyGlobalFont();

export default function App() {
  return (
    <SafeAreaProvider>
      <JobMamaShell />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topHeader: { borderBottomWidth: 1, paddingHorizontal: 14, paddingBottom: 10 },
  topHeaderInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 9, flex: 1, marginRight: 8 },
  headerLogo: { width: 30, height: 30, borderRadius: 8 },
  headerBrand: { fontSize: 18, fontWeight: '900', letterSpacing: 0.2 },
  headerTitle: { fontSize: 16, fontWeight: '800', flex: 1 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  iconBtn: { width: 35, height: 35, borderRadius: 18, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  notifDot: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#E11D48',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  notifDotText: { color: '#FFFFFF', fontSize: 9, fontWeight: '900' },
  avatarBtn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  avatarBtnText: { color: '#FFFFFF', fontWeight: '900', fontSize: 14 },

  scrollContent: { padding: 14, paddingBottom: 28 },
  headStrip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  verifiedBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, paddingVertical: 5, borderRadius: 20 },

  searchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 18,
    borderWidth: 1,
    paddingLeft: 14,
    paddingRight: 7,
    paddingVertical: 6,
    marginBottom: 12,
  },
  searchPillInput: { flex: 1, fontSize: 14, paddingVertical: 7 },
  searchGoBtn: { borderRadius: 13, paddingHorizontal: 15, paddingVertical: 10 },

  quickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 15,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  quickChipIcon: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },

  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10, marginBottom: 12 },
  kpiCard: {
    width: '48.4%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
  },
  kpiLabel: { fontSize: 12, fontWeight: '700' },
  kpiVal: { fontSize: 22, fontWeight: '900', marginTop: 3 },
  kpiIconBox: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },

  profileBarCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
  },
  progTrack: { height: 7, borderRadius: 4, marginTop: 8, overflow: 'hidden' },
  progFill: { height: '100%', borderRadius: 4 },

  segmentWrap: { flexDirection: 'row', borderRadius: 15, padding: 4, marginBottom: 14 },
  segmentBtn: { flex: 1, borderRadius: 12, paddingVertical: 10, alignItems: 'center' },

  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  secTitle: { fontSize: 16, fontWeight: '900' },

  jobCard: { borderRadius: 18, borderWidth: 1, padding: 14, marginBottom: 11 },
  jobCardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 11 },
  orgIconBox: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  pillMini: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  jobTitle: { fontSize: 15, fontWeight: '800', lineHeight: 21 },
  jobOrg: { fontSize: 12, marginTop: 3, fontWeight: '600' },
  jobMetaFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: 10,
    marginTop: 11,
  },

  fabMentor: {
    position: 'absolute',
    right: 16,
    bottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 24,
    elevation: 5,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  fabMentorText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },

  jobsFilterBox: { padding: 12, borderBottomWidth: 1 },
  jobsSearchWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 13,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  jobsSearchInput: { flex: 1, fontSize: 14, paddingVertical: 9 },
  filterBtn: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  modePill: { paddingHorizontal: 13, paddingVertical: 7, borderRadius: 18, marginRight: 8 },
  sectorChip: { paddingHorizontal: 11, paddingVertical: 5, borderRadius: 14, borderWidth: 1, marginRight: 7 },

  bottomBar: { flexDirection: 'row', borderTopWidth: 1, paddingTop: 6, paddingHorizontal: 2 },
  tabBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  tabPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 14 },

  drawerOverlay: { flex: 1, flexDirection: 'row', backgroundColor: 'rgba(15, 23, 42, 0.52)' },
  drawerSheet: { width: '78%', maxWidth: 315, paddingHorizontal: 16 },
  drawerHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 14, borderBottomWidth: 1 },
  drawerItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },

  surfaceCard: { borderRadius: 18, borderWidth: 1, padding: 15, marginBottom: 12 },
  cardSubHead: { fontSize: 15, fontWeight: '800', marginBottom: 12 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 },
  primaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  primaryCtaText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  secondaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  bigAvatar: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  fieldInput: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 13, paddingVertical: 10, fontSize: 14, marginBottom: 10 },
  eduRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderTopWidth: 1, marginTop: 8 },
  logoutCardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 13,
    marginTop: 4,
  },

  sheetOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.52)', justifyContent: 'flex-end' },
  sheetBox: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18 },
});
