import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  PermissionsAndroid,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Activity,
  Award,
  Bookmark,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Mic,
  Newspaper,
  Plus,
  RefreshCw,
  Send,
  Share2,
  Sparkles,
  Trash2,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react-native';
import { API_URL, WEB_URL, apiFetch, bnNum } from './api';
import { KeyboardSafeScroll, useKeyboardHeight } from './keyboardSafe';
import { SmartDocumentViewerModal, type SmartDocTarget } from './SmartDocumentViewer';
import {
  AnimatedBar,
  BlinkingDot,
  CountUp,
  FloatingOrb,
  GradientBox,
  PressScale,
  Reveal,
  ShimmerSweep,
} from './motion';
import { tr, type AppTheme, type Lang } from './theme';
import { CREDIT_COSTS, useCredits } from './credits';
import {
  MEGA_SUBJECTS,
  RECENT_EXAM_PDF_CATALOG,
  buildTopicMeritList,
  getCloudExpandedMcqCount,
  getMegaBankTotalCount,
  materializeRecentExamPdf,
  registerLiveCloudMcqs,
  sampleMegaMcqs,
  type MegaMcqItem,
  type MegaMcqSubjectId,
} from '../../src/mcqMegaBank';

/* ───────────────────────── 1. NEWSPAPER LIBRARY (PDF.js High-DPI Pinch Zoom) ───────────────────────── */

type EditionItem = {
  id: string | number;
  title?: string;
  newspaper_name?: string;
  newspaper_name_bn?: string;
  sourceName?: string;
  source_name?: string;
  publicationDate?: string;
  edition_date?: string;
  edition?: string;
  language?: string;
  category?: string;
  pdfUrl?: string | null;
  pdf_url?: string | null;
  file_url?: string | null;
  originalUrl?: string | null;
  originalPostUrl?: string | null;
  source_url?: string | null;
  logoUrl?: string | null;
  thumbnailUrl?: string | null;
  pageCount?: number | null;
  fileSizeBytes?: number | null;
};

export function NewspapersScreen({ token, theme, lang }: { token: string; theme: AppTheme; lang: Lang }) {
  const insets = useSafeAreaInsets();
  const topPad = Math.max(insets.top, Platform.OS === 'android' ? (StatusBar.currentHeight || 28) + 6 : 12);

  const [editions, setEditions] = useState<EditionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [readerItem, setReaderItem] = useState<{ title: string; pdfUrl: string; isPdf: boolean } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ items?: EditionItem[]; editions?: EditionItem[] }>('/newspaper/editions', token);
      const list = Array.isArray(res.items) ? res.items : Array.isArray(res.editions) ? res.editions : [];
      setEditions(list);
    } catch {
      setEditions([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const resolvePdfOrLink = (ed: EditionItem) => {
    const pdfRaw = ed.pdfUrl || ed.pdf_url || ed.file_url || '';
    if (pdfRaw) {
      const full = pdfRaw.startsWith('/') ? `${API_URL}${pdfRaw}` : pdfRaw;
      return { url: full, isPdf: true };
    }
    const ext = ed.originalUrl || ed.originalPostUrl || ed.source_url || '';
    return { url: ext, isPdf: ext.toLowerCase().endsWith('.pdf') };
  };

  return (
    <View style={[styles.wrap, { backgroundColor: theme.bg }]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load();
            }}
          />
        }
      >
        <View style={styles.bannerCard}>
          <View style={styles.bannerIconRow}>
            <Newspaper size={18} color="#A5F3FC" />
            <Text style={styles.bannerTag}>{tr(lang, 'দৈনিক পত্রিকা লাইব্রেরি', 'Daily Newspaper Library')}</Text>
          </View>
          <Text style={styles.bannerTitle}>{tr(lang, 'আজকের সব জাতীয় দৈনিক পত্রিকা', "Today's National Newspapers")}</Text>
          <Text style={styles.bannerSub}>
            {tr(
              lang,
              'হাত দিয়ে জুম করলেও ফাটবে না — পাতা বাই পাতা এইচডি কোয়ালিটিতে পড়ুন।',
              'Crystal-clear HD PDF reader with pinch-to-zoom and page controls.'
            )}
          </Text>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: 32 }} />
        ) : editions.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Newspaper size={28} color={theme.textMuted} />
            <Text style={{ color: theme.textMuted, marginTop: 8, fontWeight: '600' }}>
              {tr(lang, 'কোনো পত্রিকা পাওয়া যায়নি। নিচে টেনে রিফ্রেশ করুন।', 'No newspaper editions found. Pull to refresh.')}
            </Text>
          </View>
        ) : (
          editions.map((ed, idx) => {
            const name = ed.title || ed.newspaper_name_bn || ed.newspaper_name || ed.sourceName || 'Newspaper';
            const pubDate = ed.publicationDate || ed.edition_date || '';
            const logo = ed.logoUrl ? (ed.logoUrl.startsWith('/') ? `${WEB_URL}${ed.logoUrl}` : ed.logoUrl) : null;
            const resolved = resolvePdfOrLink(ed);
            const mb = ed.fileSizeBytes ? `${(ed.fileSizeBytes / (1024 * 1024)).toFixed(1)} MB` : '';

            return (
              <View key={`${ed.id}-${idx}`} style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={[styles.iconSquare, { backgroundColor: theme.skyBg }]}>
                    {logo ? (
                      <Image source={{ uri: logo }} style={{ width: 32, height: 32, borderRadius: 6 }} resizeMode="contain" />
                    ) : (
                      <Newspaper size={20} color={theme.sky} />
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitle, { color: theme.text }]}>{name}</Text>
                    <Text style={[styles.cardMeta, { color: theme.textMuted }]}>
                      {[pubDate, ed.edition, ed.pageCount ? `${bnNum(ed.pageCount, lang)} পাতা` : '', mb]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </View>
                </View>

                {Boolean(resolved.url) && (
                  <View style={styles.rowBtns}>
                    <Pressable
                      onPress={() => setReaderItem({ title: name, pdfUrl: resolved.url, isPdf: resolved.isPdf })}
                      style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
                    >
                      <BookOpen size={15} color="#FFFFFF" />
                      <Text style={styles.primaryBtnText}>{tr(lang, 'এইচডি পত্রিকা পড়ুন', 'Read HD Paper')}</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => void Linking.openURL(resolved.url)}
                      style={[styles.outlineBtn, { borderColor: theme.border, backgroundColor: theme.cardAlt, flex: 0.55 }]}
                    >
                      <ExternalLink size={14} color={theme.textSub} />
                      <Text style={[styles.outlineBtnText, { color: theme.textSub }]}>
                        {tr(lang, 'ডাউনলোড', 'Open')}
                      </Text>
                    </Pressable>
                  </View>
                )}
              </View>
            );
          })
        )}
      </ScrollView>

      <SmartDocumentViewerModal
        doc={readerItem ? { url: readerItem.pdfUrl, title: readerItem.title } : null}
        token={token}
        theme={theme}
        lang={lang}
        onClose={() => setReaderItem(null)}
      />
    </View>
  );
}

/* ───────────────────────── 2. EXAM CALENDAR ───────────────────────── */

type ExamEvent = {
  id: string;
  title: string;
  organization?: string;
  timelines?: { id: string; event_type: string; title?: string; start_date: string }[];
};

export function CalendarScreen({ token, theme, lang }: { token: string; theme: AppTheme; lang: Lang }) {
  const [events, setEvents] = useState<ExamEvent[]>([]);
  const [follows, setFollows] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [cal, fol] = await Promise.all([
        apiFetch<{ events?: ExamEvent[]; exams?: ExamEvent[] }>('/exam-calendar', token),
        apiFetch<{ examIds?: string[]; follows?: string[] }>('/me/exam-follows', token).catch(() => ({ examIds: [] })),
      ]);
      setEvents(Array.isArray(cal.events) ? cal.events : Array.isArray(cal.exams) ? cal.exams : []);
      setFollows(
        Array.isArray(fol.examIds)
          ? fol.examIds
          : Array.isArray((fol as any).follows)
            ? (fol as any).follows
            : []
      );
    } catch {
      setEvents([]);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleFollow = async (examId: string) => {
    const active = follows.includes(examId);
    setFollows((prev) => (active ? prev.filter((x) => x !== examId) : [...prev, examId]));
    try {
      await apiFetch('/me/exam-follows', token, {
        method: active ? 'DELETE' : 'POST',
        body: JSON.stringify({ examId, exam_id: examId }),
      });
    } catch {
      /* ignore */
    }
  };

  return (
    <ScrollView style={[styles.wrap, { backgroundColor: theme.bg }]} contentContainerStyle={styles.scroll}>
      <View style={styles.bannerCard}>
        <View style={styles.bannerIconRow}>
          <CalendarCheck size={18} color="#A5F3FC" />
          <Text style={styles.bannerTag}>{tr(lang, 'পরীক্ষা ও নিয়োগ সময়সূচি', 'Official Exam Schedule')}</Text>
        </View>
        <Text style={styles.bannerTitle}>{tr(lang, 'পরীক্ষার ক্যালেন্ডার', 'Exam Calendar')}</Text>
        <Text style={styles.bannerSub}>
          {tr(lang, 'প্রবেশপত্র, প্রিলিমিনারি, লিখিত ও ভাইভার তারিখ ফলো করে রাখুন।', 'Track admit cards, prelims, written & viva dates.')}
        </Text>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: 32 }} />
      ) : events.length === 0 ? (
        <View style={[styles.emptyCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <CalendarCheck size={28} color={theme.textMuted} />
          <Text style={{ color: theme.textMuted, marginTop: 8 }}>
            {tr(lang, 'কোনো আসন্ন পরীক্ষার সময়সূচি পাওয়া যায়নি।', 'No exam schedules found.')}
          </Text>
        </View>
      ) : (
        events.map((ev) => {
          const followed = follows.includes(ev.id);
          return (
            <View key={ev.id} style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardTitle, { color: theme.text }]}>{ev.title}</Text>
                  {ev.organization ? <Text style={[styles.cardMeta, { color: theme.textMuted }]}>{ev.organization}</Text> : null}
                </View>
                <Pressable
                  onPress={() => void toggleFollow(ev.id)}
                  style={[styles.followChip, { backgroundColor: followed ? theme.successBg : theme.primarySoft }]}
                >
                  <Text style={{ color: followed ? theme.success : theme.primary, fontSize: 12, fontWeight: '800' }}>
                    {followed ? tr(lang, 'ফলো করা ✓', 'Following ✓') : tr(lang, '+ ফলো', '+ Follow')}
                  </Text>
                </Pressable>
              </View>
              {(ev.timelines || []).slice(0, 5).map((tl) => (
                <View key={tl.id} style={[styles.timelineRow, { borderTopColor: theme.border }]}>
                  <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 12 }}>{tl.start_date}</Text>
                  <Text style={{ color: theme.textSub, fontSize: 13, flex: 1 }}>{tl.title || tl.event_type}</Text>
                </View>
              ))}
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

/* ───────────────────────── 3. PRACTICE, MODEL TEST (16 EXAMS), DAILY QUIZ, CA & LEADERBOARD ───────────────────────── */

const TOPIC_BEST_STORAGE_KEY = 'jobmama-topic-best-v1';
const CLOUD_MCQ_CACHE_KEY = 'jobmama-cloud-mcqs-v1';

type TopicBestRecord = {
  marks: number;
  total: number;
  accuracyPct: number;
  timeSec: number;
  updatedAt: number;
};

export function QuizScreen({
  token,
  userName,
  theme,
  lang,
  presetExamId,
  presetNodeId,
  presetTopicTitle,
}: {
  token: string;
  userName: string;
  theme: AppTheme;
  lang: Lang;
  presetExamId?: string;
  presetNodeId?: string;
  presetTopicTitle?: string;
}) {
  const [subTab, setSubTab] = useState<'mega' | 'recent_pdf' | 'practice' | 'daily' | 'ca' | 'leaderboard'>(
    presetNodeId ? 'practice' : 'mega'
  );
  const [pdfDocTarget, setPdfDocTarget] = useState<SmartDocTarget | null>(null);

  // 1 Crore+ (১০,৭৫০,০০০+) Live MCQ Exam Studio & Handy OMR Hall
  const [megaSubject, setMegaSubject] = useState<MegaMcqSubjectId | 'all'>('bangla');
  const [megaSelectedTopics, setMegaSelectedTopics] = useState<string[]>([]);
  const [megaOnlyPyq, setMegaOnlyPyq] = useState<boolean>(false);
  const [megaMode, setMegaMode] = useState<'test' | 'practice'>('test');
  const [megaPenalty, setMegaPenalty] = useState<0 | 0.25 | 0.5>(0.25);
  const [megaOmrLock, setMegaOmrLock] = useState<boolean>(true);
  const [megaCountInput, setMegaCountInput] = useState<string>('25');
  const [megaMinutesInput, setMegaMinutesInput] = useState<string>('15');
  const [megaExamActive, setMegaExamActive] = useState<boolean>(false);
  const [megaItems, setMegaItems] = useState<MegaMcqItem[]>([]);
  const [megaAns, setMegaAns] = useState<Record<string, number>>({});
  const [megaBookmarked, setMegaBookmarked] = useState<Record<string, boolean>>({});
  const [megaLiveFilter, setMegaLiveFilter] = useState<'all' | 'unanswered' | 'bookmarked'>('all');
  const [megaFocusIndex, setMegaFocusIndex] = useState<number | null>(null);
  const [megaSubmitted, setMegaSubmitted] = useState<boolean>(false);
  const [megaReviewFilter, setMegaReviewFilter] = useState<'all' | 'mistakes' | 'bookmarked'>('all');
  const [megaElapsedSec, setMegaElapsedSec] = useState<number>(0);
  const [megaDurationSec, setMegaDurationSec] = useState<number>(15 * 60);
  const [topicBestMap, setTopicBestMap] = useState<Record<string, TopicBestRecord>>({});
  const [cloudAddedCount, setCloudAddedCount] = useState<number>(() => getCloudExpandedMcqCount());

  const normalizeDigits = (raw: string) =>
    raw.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 2534)).replace(/[^\d]/g, '');

  const parsedMegaCount = Math.max(1, Math.min(200, Number(normalizeDigits(megaCountInput)) || 20));
  const parsedMegaMinutes = Math.max(0, Math.min(240, Number(normalizeDigits(megaMinutesInput)) || 0));

  const activeMegaSubjectObj = MEGA_SUBJECTS.find((s) => s.id === megaSubject) || null;
  const activeTopicKey =
    megaSelectedTopics.length === 1
      ? megaSelectedTopics[0]
      : megaSelectedTopics.length > 1
        ? `${megaSubject}:${[...megaSelectedTopics].sort().join(',')}`
        : `subj:${megaSubject}`;
  const activeScopeTitleBn =
    megaSelectedTopics.length === 1
      ? activeMegaSubjectObj?.topics.find((t) => t.id === megaSelectedTopics[0])?.titleBn || 'নির্বাচিত টপিক'
      : activeMegaSubjectObj
        ? activeMegaSubjectObj.titleBn
        : 'পূর্ণ মডেল সিলেবাস';

  // Memoized: recomputing the bank count on every render (and animating it) froze low-end phones on topic taps
  const megaTotalCount = useMemo(
    () =>
      getMegaBankTotalCount({
        subjectId: megaSubject,
        topicIds: megaSelectedTopics.length > 0 ? megaSelectedTopics : undefined,
        onlyPastYear: megaOnlyPyq,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [megaSubject, megaSelectedTopics, megaOnlyPyq, cloudAddedCount]
  );

  // Restore persisted topic best scores & cached live cloud MCQs
  useEffect(() => {
    void (async () => {
      try {
        const [rawBest, rawCloud] = await Promise.all([
          AsyncStorage.getItem(TOPIC_BEST_STORAGE_KEY),
          AsyncStorage.getItem(CLOUD_MCQ_CACHE_KEY),
        ]);
        if (rawBest) {
          const parsed = JSON.parse(rawBest);
          if (parsed && typeof parsed === 'object') setTopicBestMap(parsed);
        }
        if (rawCloud) {
          const list = JSON.parse(rawCloud);
          if (Array.isArray(list)) {
            registerLiveCloudMcqs(list);
            setCloudAddedCount(getCloudExpandedMcqCount());
          }
        }
      } catch {
        /* ignore */
      }
    })();
  }, []);

  const persistCloudQuestions = useCallback(async (newBatch: any[]) => {
    if (!Array.isArray(newBatch) || newBatch.length === 0) return;
    const added = registerLiveCloudMcqs(newBatch);
    if (added > 0) {
      setCloudAddedCount(getCloudExpandedMcqCount());
      try {
        const prevRaw = await AsyncStorage.getItem(CLOUD_MCQ_CACHE_KEY);
        const prev = prevRaw ? JSON.parse(prevRaw) : [];
        const merged = [...newBatch, ...(Array.isArray(prev) ? prev : [])].slice(0, 500);
        await AsyncStorage.setItem(CLOUD_MCQ_CACHE_KEY, JSON.stringify(merged));
      } catch {
        /* ignore */
      }
    }
  }, []);

  const toggleMegaTopicSelection = (tid: string) => {
    setMegaSelectedTopics((prev) =>
      prev.includes(tid) ? prev.filter((x) => x !== tid) : [...prev, tid]
    );
  };

  const toggleMegaBookmark = (qid: string) => {
    setMegaBookmarked((prev) => ({ ...prev, [qid]: !prev[qid] }));
  };

  const { spendCredits } = useCredits();

  const launchCustomMegaExam = () => {
    spendCredits(CREDIT_COSTS.MCQ_EXAM, 'Live OMR এমসিকিউ এক্সাম', () => {
      const items = sampleMegaMcqs({
        subjectId: megaSubject,
        topicIds: megaSelectedTopics.length > 0 ? megaSelectedTopics : undefined,
        onlyPastYear: megaOnlyPyq,
        count: parsedMegaCount,
        sessionSeed: Date.now() + Math.floor(Math.random() * 99999),
      });
      setMegaItems(items);
      setMegaAns({});
      setMegaBookmarked({});
      setMegaLiveFilter('all');
      setMegaFocusIndex(null);
      setMegaSubmitted(false);
      setMegaReviewFilter('all');
      setMegaElapsedSec(0);
      setMegaDurationSec(parsedMegaMinutes * 60);
      setMegaExamActive(true);
    });
  };

  const finalizeMegaSubmission = useCallback(
    (items: MegaMcqItem[], ansMap: Record<string, number>, elapsed: number) => {
      setMegaSubmitted(true);
      setMegaFocusIndex(null);
      if (!items.length) return;
      let r = 0;
      let w = 0;
      for (const q of items) {
        const p = ansMap[q.id];
        if (p === undefined) continue;
        if (p === q.correctIndex) r++;
        else w++;
      }
      const marks = Number((r - (megaMode === 'test' ? w * megaPenalty : 0)).toFixed(2));
      const acc = Math.round((r / Math.max(1, items.length)) * 100);
      setTopicBestMap((prev) => {
        const old = prev[activeTopicKey];
        const oldRatio = old ? old.marks / Math.max(1, old.total) : -999;
        const newRatio = marks / Math.max(1, items.length);
        if (!old || newRatio >= oldRatio) {
          const next = {
            ...prev,
            [activeTopicKey]: {
              marks,
              total: items.length,
              accuracyPct: acc,
              timeSec: Math.max(1, elapsed),
              updatedAt: Date.now(),
            },
          };
          void AsyncStorage.setItem(TOPIC_BEST_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
          return next;
        }
        return prev;
      });
    },
    [activeTopicKey, megaMode, megaPenalty]
  );

  // Live exam timer (counts up & auto-submits when countdown hits 0)
  useEffect(() => {
    if (!megaExamActive || megaSubmitted) return;
    const iv = setInterval(() => {
      setMegaElapsedSec((prev) => {
        const next = prev + 1;
        if (megaDurationSec > 0 && next >= megaDurationSec) {
          finalizeMegaSubmission(megaItems, megaAns, megaDurationSec);
          return megaDurationSec;
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(iv);
  }, [finalizeMegaSubmission, megaAns, megaDurationSec, megaExamActive, megaItems, megaSubmitted]);

  // 16-Exam Practice & Model Test (`/academy/quiz` + `/academy/quiz/count`)
  const [catalogExams, setCatalogExams] = useState<{ exam_id: string; name_bn: string; name_en: string }[]>([]);
  const [examId, setExamId] = useState(presetExamId || 'exam_bcs');
  const [nodeId, setNodeId] = useState(presetNodeId || '');
  const [topicTitle, setTopicTitle] = useState(presetTopicTitle || '');
  const [format, setFormat] = useState<'practice' | 'test'>('practice');
  const [qCount, setQCount] = useState(10);
  const [penalty, setPenalty] = useState<0 | 0.25 | 0.5>(0);
  const [availableCount, setAvailableCount] = useState<number | null>(null);
  const [attemptSession, setAttemptSession] = useState<any>(null);
  const [topicAns, setTopicAns] = useState<Record<number, number>>({});
  const [topicBusy, setTopicBusy] = useState(false);
  const [topicSubmitting, setTopicSubmitting] = useState(false);

  // Live Daily Quiz (`/engagement/daily-quiz`)
  const [daily, setDaily] = useState<any>(null);
  const [dailyAns, setDailyAns] = useState<Record<string, number>>({});
  const [dailyRes, setDailyRes] = useState<any>(null);
  const [dailyLoading, setDailyLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Leaderboard & Current Affairs
  const [lb, setLb] = useState<{ leaderboard: any[]; myRank: number | null; totalParticipants: number }>({
    leaderboard: [],
    myRank: null,
    totalParticipants: 0,
  });
  const [caPack, setCaPack] = useState<any>(null);
  const [caAns, setCaAns] = useState<Record<string, number>>({});
  const [caRes, setCaRes] = useState<any>(null);

  useEffect(() => {
    if (presetExamId) {
      setExamId(presetExamId);
      setNodeId(presetNodeId || '');
      setTopicTitle(presetTopicTitle || '');
      setAttemptSession(null);
      setSubTab(presetNodeId ? 'practice' : 'mega');
    }
  }, [presetExamId, presetNodeId, presetTopicTitle]);

  useEffect(() => {
    void (async () => {
      try {
        const cat = await apiFetch<{ exams?: { exam_id: string; name_bn: string; name_en: string }[] }>('/academy/catalog', token);
        if (Array.isArray(cat.exams) && cat.exams.length) setCatalogExams(cat.exams);
      } catch {
        /* ignore */
      }
    })();
  }, [token]);

  // Fetch live question bank count for selected exam/node
  useEffect(() => {
    let live = true;
    setAvailableCount(null);
    const params = new URLSearchParams({
      exam: examId,
      node: nodeId,
      level: 'mixed',
      mode: 'random',
      bank: 'v2',
    });
    apiFetch<{ available?: number }>(`/academy/quiz/count?${params.toString()}`, token)
      .then((r) => {
        if (live && typeof r.available === 'number') setAvailableCount(r.available);
      })
      .catch(() => {
        if (live) setAvailableCount(null);
      });
    return () => {
      live = false;
    };
  }, [examId, nodeId, token]);

  const loadDailyAndLb = useCallback(async () => {
    setDailyLoading(true);
    try {
      const [dq, lbData, caData] = await Promise.all([
        apiFetch<any>('/engagement/daily-quiz', token).catch(() => null),
        apiFetch<any>('/engagement/daily-quiz/leaderboard', token).catch(() => null),
        apiFetch<any>('/engagement/current-affairs', token).catch(() => null),
      ]);
      if (dq) {
        setDaily(dq);
        if (dq.alreadyCompleted && dq.myAttempt) setDailyRes(dq.myAttempt);
        if (Array.isArray(dq.questions)) void persistCloudQuestions(dq.questions);
      }
      if (lbData) {
        setLb({
          leaderboard: Array.isArray(lbData.leaderboard) ? lbData.leaderboard : [],
          myRank: lbData.myRank ?? null,
          totalParticipants: lbData.totalParticipants || 0,
        });
      }
      if (caData) {
        setCaPack(caData);
        if (Array.isArray(caData.questions)) void persistCloudQuestions(caData.questions);
      }
    } finally {
      setDailyLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadDailyAndLb();
  }, [loadDailyAndLb]);

  // Exact `worker/src/quiz.js` contract (`minutes: 0, penalty, format: 'practice' | 'test'`)
  const startPracticeOrTest = async () => {
    setTopicBusy(true);
    setTopicAns({});
    try {
      const safeCount = availableCount && availableCount > 0 ? Math.min(qCount, availableCount) : qCount;
      const session = await apiFetch<any>('/academy/quiz', token, {
        method: 'POST',
        body: JSON.stringify({
          action: 'start',
          exam: examId,
          node: nodeId,
          count: Math.max(1, safeCount),
          minutes: 0,
          penalty,
          level: 'mixed',
          mode: 'random',
          format,
        }),
      });
      setAttemptSession(session);
    } catch (e) {
      Alert.alert(
        tr(lang, 'পরীক্ষা শুরু করা যায়নি', 'Could not start practice'),
        e instanceof Error ? e.message : tr(lang, 'অন্য পরীক্ষা বা কম প্রশ্ন সংখ্যা বাছাই করুন।', 'Try fewer questions.')
      );
    } finally {
      setTopicBusy(false);
    }
  };

  const submitAttempt = async () => {
    if (!attemptSession || topicSubmitting) return;
    setTopicSubmitting(true);
    try {
      const strAnswers: Record<string, number> = {};
      for (const [k, v] of Object.entries(topicAns)) strAnswers[String(k)] = v;
      const finished = await apiFetch<any>('/academy/quiz', token, {
        method: 'POST',
        body: JSON.stringify({
          action: 'submit',
          id: attemptSession.id,
          answers: strAnswers,
          revision: (attemptSession.revision || 0) + 1,
        }),
      });
      setAttemptSession(finished);
      if (Array.isArray(finished?.questions)) void persistCloudQuestions(finished.questions);
    } catch (e) {
      Alert.alert('Submit', e instanceof Error ? e.message : 'Could not submit');
    } finally {
      setTopicSubmitting(false);
    }
  };

  const submitDaily = async () => {
    if (!daily || submitting) return;
    setSubmitting(true);
    try {
      const out = await apiFetch<any>('/engagement/daily-quiz/submit', token, {
        method: 'POST',
        body: JSON.stringify({ answers: dailyAns, timeTakenSec: 60, userName }),
      });
      if (out.ok) {
        setDailyRes(out);
        if (out.questions) setDaily((p: any) => ({ ...p, alreadyCompleted: true, questions: out.questions }));
        const lbData = await apiFetch<any>('/engagement/daily-quiz/leaderboard', token).catch(() => null);
        if (lbData) setLb(lbData);
      }
    } catch (e) {
      Alert.alert('Quiz', e instanceof Error ? e.message : 'Submit failed');
    } finally {
      setSubmitting(false);
    }
  };

  const submitCa = async () => {
    try {
      const out = await apiFetch<any>('/engagement/current-affairs/submit', token, {
        method: 'POST',
        body: JSON.stringify({ answers: caAns }),
      });
      if (out.ok) setCaRes(out);
    } catch {
      /* ignore */
    }
  };

  const fallbackExams = [
    { exam_id: 'exam_bcs', name_bn: 'বিসিএস প্রিলিমিনারি', name_en: 'BCS Preliminary' },
    { exam_id: 'exam_bank', name_bn: 'ব্যাংক জব', name_en: 'Bank Job' },
    { exam_id: 'exam_primary', name_bn: 'প্রাইমারি শিক্ষক', name_en: 'Primary Teacher' },
    { exam_id: 'exam_ntrca', name_bn: 'এনটিআরসিএ', name_en: 'NTRCA' },
  ];
  const examList = catalogExams.length ? catalogExams : fallbackExams;

  const savedTopicBest = topicBestMap[activeTopicKey] || null;
  const previewMerit = buildTopicMeritList({
    topicKey: activeTopicKey,
    totalMarks: parsedMegaCount,
    liveParticipants: lb.leaderboard,
    userResult: savedTopicBest
      ? {
          userName,
          marks: Number(((savedTopicBest.marks / Math.max(1, savedTopicBest.total)) * parsedMegaCount).toFixed(2)),
          accuracyPct: savedTopicBest.accuracyPct,
          timeSec: savedTopicBest.timeSec,
        }
      : null,
  });

  const liveAnsweredCount = Object.keys(megaAns).length;
  const liveBookmarkCount = Object.values(megaBookmarked).filter(Boolean).length;
  const liveTotalQ = Math.max(1, megaItems.length);
  const liveAnsweredPct = Math.round((liveAnsweredCount / liveTotalQ) * 100);
  const liveRemSec = megaDurationSec > 0 ? Math.max(0, megaDurationSec - megaElapsedSec) : megaElapsedSec;
  const liveMm = Math.floor(liveRemSec / 60);
  const liveSs = liveRemSec % 60;
  const liveTimeStr = `${liveMm < 10 ? '০' : ''}${bnNum(liveMm, 'bn')}:${liveSs < 10 ? '০' : ''}${bnNum(liveSs, 'bn')}`;
  const isUrgentTime = megaDurationSec > 0 && !megaSubmitted && liveRemSec <= 60;

  return (
    <View style={[styles.wrap, { backgroundColor: theme.bg }]}>
      {/* PINNED LIVE-MCQ STYLE STICKY OMR HEADER (Always visible while taking exam!) */}
      {subTab === 'mega' && megaExamActive && (
        <View
          style={{
            backgroundColor: '#0B1120',
            borderBottomWidth: 1,
            borderBottomColor: '#1E293B',
            paddingHorizontal: 12,
            paddingTop: 9,
            paddingBottom: 8,
            elevation: 6,
          }}
        >
          {/* Row 1: Exit | Live Timer | Answered Pill | 1-Tap Submit */}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 7 }}>
            <PressScale
              onPress={() => setMegaExamActive(false)}
              style={{
                backgroundColor: 'rgba(255,255,255,0.11)',
                paddingHorizontal: 9,
                paddingVertical: 6,
                borderRadius: 10,
              }}
            >
              <Text style={{ color: '#E2E8F0', fontSize: 11.5, fontWeight: '800' }}>← বের হন</Text>
            </PressScale>

            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                backgroundColor: isUrgentTime ? 'rgba(239,68,68,0.28)' : 'rgba(16,185,129,0.18)',
                borderWidth: 1,
                borderColor: isUrgentTime ? '#EF4444' : 'rgba(52,211,153,0.4)',
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 11,
              }}
            >
              <BlinkingDot size={6} color={isUrgentTime ? '#F87171' : '#34D399'} urgent={isUrgentTime} />
              <Text style={{ color: isUrgentTime ? '#FECACA' : '#6EE7B7', fontSize: 12.5, fontWeight: '900' }}>
                ⏱ {liveTimeStr}
              </Text>
            </View>

            <View
              style={{
                backgroundColor: 'rgba(56,189,248,0.15)',
                paddingHorizontal: 9,
                paddingVertical: 5,
                borderRadius: 10,
              }}
            >
              <Text style={{ color: '#BAE6FD', fontSize: 11.5, fontWeight: '900' }}>
                দাগানো {bnNum(liveAnsweredCount, 'bn')}/{bnNum(megaItems.length, 'bn')}
              </Text>
            </View>

            {!megaSubmitted ? (
              <PressScale
                onPress={() => finalizeMegaSubmission(megaItems, megaAns, megaElapsedSec)}
                style={{
                  backgroundColor: '#16A34A',
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderRadius: 10,
                }}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '900' }}>সাবমিট ✓</Text>
              </PressScale>
            ) : (
              <PressScale
                onPress={launchCustomMegaExam}
                style={{
                  backgroundColor: '#2563EB',
                  paddingHorizontal: 11,
                  paddingVertical: 6,
                  borderRadius: 10,
                }}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 11.5, fontWeight: '900' }}>নতুন সেট ↻</Text>
              </PressScale>
            )}
          </View>

          {/* Progress Strip */}
          <View style={{ marginTop: 6 }}>
            <AnimatedBar percent={liveAnsweredPct} color="#34D399" track="rgba(255,255,255,0.13)" />
          </View>

          {/* Row 2: Handy Horizontal OMR Question Palette (Tap any question circle to jump/focus!) */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginTop: 7 }}
            contentContainerStyle={{ gap: 6, paddingRight: 8 }}
          >
            <Pressable
              onPress={() => setMegaFocusIndex(null)}
              style={{
                paddingHorizontal: 11,
                minHeight: 32,
                paddingVertical: 4,
                borderRadius: 16,
                backgroundColor: megaFocusIndex === null ? '#3B82F6' : '#1E293B',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ color: '#FFFFFF', fontSize: 11.5, fontWeight: '800' }}>সব পাতা</Text>
            </Pressable>
            {megaItems.map((qItem, idx) => {
              const p = megaAns[qItem.id];
              const isAns = p !== undefined;
              const isBk = Boolean(megaBookmarked[qItem.id]);
              const isFocused = megaFocusIndex === idx;
              let bg = '#1E293B';
              let fg = '#CBD5E1';
              let bd = '#334155';
              if (megaSubmitted) {
                if (p === qItem.correctIndex) {
                  bg = '#059669';
                  fg = '#FFFFFF';
                  bd = '#10B981';
                } else if (isAns) {
                  bg = '#DC2626';
                  fg = '#FFFFFF';
                  bd = '#F87171';
                } else {
                  bg = '#334155';
                  fg = '#FCD34D';
                  bd = '#F59E0B';
                }
              } else if (isAns) {
                bg = '#0F766E';
                fg = '#FFFFFF';
                bd = '#2DD4BF';
              } else if (isBk) {
                bg = '#78350F';
                fg = '#FDE68A';
                bd = '#F59E0B';
              }
              return (
                <Pressable
                  key={qItem.id}
                  onPress={() => setMegaFocusIndex(isFocused ? null : idx)}
                  style={{
                    minWidth: 32,
                    minHeight: 32,
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderRadius: 16,
                    backgroundColor: bg,
                    borderWidth: isFocused ? 2 : 1,
                    borderColor: isFocused ? '#FFFFFF' : bd,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ color: fg, fontSize: 11.5, fontWeight: '900' }}>{bnNum(idx + 1, 'bn')}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Row 3: Handy Live Filter Pills + OMR Lock Switch */}
          {!megaSubmitted && (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 7, gap: 6 }}>
              <View style={{ flexDirection: 'row', gap: 5 }}>
                {(
                  [
                    ['all', `সব (${bnNum(megaItems.length, 'bn')})`],
                    ['unanswered', `বাকি (${bnNum(megaItems.length - liveAnsweredCount, 'bn')})`],
                    ['bookmarked', `★ (${bnNum(liveBookmarkCount, 'bn')})`],
                  ] as const
                ).map(([fid, label]) => {
                  const on = megaLiveFilter === fid;
                  return (
                    <Pressable
                      key={fid}
                      onPress={() => {
                        setMegaFocusIndex(null);
                        setMegaLiveFilter(fid);
                      }}
                      style={{
                        paddingHorizontal: 9,
                        paddingVertical: 4,
                        borderRadius: 8,
                        backgroundColor: on ? '#2563EB' : '#1E293B',
                      }}
                    >
                      <Text style={{ color: on ? '#FFFFFF' : '#94A3B8', fontSize: 11, fontWeight: '800' }}>
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Pressable
                onPress={() => setMegaOmrLock((v) => !v)}
                style={{
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                  borderRadius: 8,
                  backgroundColor: megaOmrLock ? 'rgba(245,158,11,0.18)' : '#1E293B',
                  borderWidth: 1,
                  borderColor: megaOmrLock ? '#F59E0B' : '#334155',
                }}
              >
                <Text style={{ color: megaOmrLock ? '#FCD34D' : '#94A3B8', fontSize: 10.5, fontWeight: '800' }}>
                  {megaOmrLock ? '🔒 OMR লক' : '🔓 পরিবর্তন সচল'}
                </Text>
              </Pressable>
            </View>
          )}
        </View>
      )}

      <KeyboardSafeScroll style={{ flex: 1 }} contentContainerStyle={styles.scroll}>
      {/* Sub-navigation tabs */}
      {!megaExamActive && (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
        {([
          ['mega', 'Live MCQ কাস্টম পরীক্ষা', 'Live MCQ Exam'],
          ['recent_pdf', 'সাম্প্রতিক প্রশ্ন PDF', 'Recent Exam PDFs'],
          ['daily', 'আজকের লাইভ কুইজ', 'Daily Live Quiz'],
          ['practice', 'কোর্স মডেল টেস্ট', 'Course Syllabus Quiz'],
          ['ca', 'কারেন্ট অ্যাফেয়ার্স', 'Current Affairs'],
          ['leaderboard', 'লিডারবোর্ড', 'Leaderboard'],
        ] as const).map(([id, bn, en]) => {
          const active = subTab === id;
          return (
            <PressScale
              key={id}
              onPress={() => setSubTab(id)}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? theme.primary : theme.card,
                  borderColor: active ? theme.primary : theme.border,
                  borderWidth: 1,
                },
              ]}
            >
              <Text style={{ color: active ? '#FFFFFF' : theme.text, fontWeight: '800', fontSize: 12.5 }}>
                {lang === 'en' ? en : bn}
              </Text>
            </PressScale>
          );
        })}
      </ScrollView>
      )}

      {/* RECENT RECRUITMENT EXAM QUESTION PAPER & SOLUTION PDFs SUB-TAB */}
      {subTab === 'recent_pdf' && !megaExamActive && (
        <View style={{ gap: 11 }}>
          <GradientBox colors={['#090D22', '#1E1B4B', '#1D4ED8']} style={{ borderRadius: 22, padding: 16 }}>
            <FloatingOrb size={130} color="#38BDF8" top={-40} right={-30} opacity={0.28} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 6 }}>
              <FileText size={16} color="#7DD3FC" />
              <Text style={{ color: '#BAE6FD', fontSize: 11.5, fontWeight: '900' }}>
                সাম্প্রতিক পরীক্ষার প্রশ্নপত্র ও সমাধান PDF আর্কাইভ
              </Text>
            </View>
            <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '900', lineHeight: 25 }}>
              অনুষ্ঠিত নিয়োগ পরীক্ষার প্রশ্ন ও ব্যাখ্যাসহ PDF
            </Text>
            <Text style={{ color: '#CBD5E1', fontSize: 12, marginTop: 4, lineHeight: 18 }}>
              নতুন কোনো নিয়োগ পরীক্ষা অনুষ্ঠিত হলেই নোটিফিকেশনের মাধ্যমে পিডিএফ প্রশ্নপত্র ও নির্ভুল সমাধান এখানে যুক্ত হয়। অ্যাপের ভেতরেই জুম করে পড়ুন।
            </Text>
          </GradientBox>

          {RECENT_EXAM_PDF_CATALOG.map((rec, idx) => (
            <Reveal key={rec.id} index={idx} distance={14} duration={360}>
              <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border, marginBottom: 0 }]}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 11 }}>
                  <View
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 13,
                      backgroundColor: theme.primarySoft,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <FileText size={20} color={theme.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitle, { color: theme.text, lineHeight: 21 }]}>{rec.titleBn}</Text>
                    <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '800', marginTop: 3 }}>
                      {rec.orgBn}
                    </Text>
                    <Text style={{ color: theme.textMuted, fontSize: 11.5, marginTop: 3 }}>
                      📅 {rec.examDateBn} · ⏱ {rec.durationBn}
                    </Text>
                  </View>
                </View>

                <Text style={{ color: theme.textSub, fontSize: 12, marginTop: 8, lineHeight: 18 }}>
                  {rec.summaryBn}
                </Text>

                <PressScale
                  onPress={() =>
                    setPdfDocTarget({
                      title: rec.titleBn,
                      examPaper: materializeRecentExamPdf(rec.id),
                    })
                  }
                  style={[styles.primaryBtn, { backgroundColor: theme.primary, marginTop: 11 }]}
                >
                  <BookOpen size={15} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>অ্যাপেই প্রশ্ন ও সমাধান PDF পড়ুন</Text>
                </PressScale>
              </View>
            </Reveal>
          ))}
        </View>
      )}

      {/* 0. TOPIC-WISE CUSTOM TIMED EXAM STUDIO & LIVE EXAM HALL */}
      {subTab === 'mega' && !megaExamActive && (
        <View style={{ gap: 12 }}>
          <Reveal delay={0} distance={16}>
            <GradientBox colors={['#090D22', '#1E1B4B', '#1D4ED8']} style={{ borderRadius: 22, padding: 17 }}>
              <FloatingOrb size={150} color="#6366F1" top={-50} right={-35} opacity={0.32} />
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.13)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 14 }}>
                  <BlinkingDot size={6} color="#34D399" urgent={false} />
                  <Text style={{ color: '#A7F3D0', fontSize: 11, fontWeight: '800' }}>
                    Live MCQ স্টুডিও {cloudAddedCount > 0 ? `· +${bnNum(cloudAddedCount, 'bn')} লাইভ সিঙ্ক` : '· অটো আপডেট'}
                  </Text>
                </View>
                <View style={{ backgroundColor: 'rgba(56,189,248,0.2)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 }}>
                  <Text style={{ color: '#BAE6FD', fontSize: 11.5, fontWeight: '900' }}>{bnNum(megaTotalCount, 'bn')}+ MCQ</Text>
                </View>
              </View>
              <Text style={{ color: '#FFFFFF', fontSize: 19, fontWeight: '900', lineHeight: 26 }}>
                Live MCQ ধাঁচে টপিকভিত্তিক OMR পরীক্ষা
              </Text>
              <Text style={{ color: '#CBD5E1', fontSize: 12, marginTop: 4, lineHeight: 18 }}>
                ১ কোটি ৭ লক্ষ+ যাচাইকৃত ও নিয়মিত স্বয়ংক্রিয়ভাবে যুক্ত হওয়া প্রশ্নব্যাংক থেকে যেকোনো বিষয় ও টপিকে মেধাতালিকাসহ পরীক্ষা দিন।
              </Text>
            </GradientBox>
          </Reveal>

          {/* Step 1: Subject Grid */}
          <Reveal delay={60} distance={14}>
            <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border, marginBottom: 0 }]}>
              <Text style={{ color: theme.primary, fontSize: 11, fontWeight: '900', marginBottom: 2 }}>ধাপ ০১</Text>
              <Text style={[styles.cardTitle, { color: theme.text, marginBottom: 10 }]}>
                কোন বিষয়ে পরীক্ষা দিতে চান?
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <PressScale
                  onPress={() => {
                    setMegaSubject('all');
                    setMegaSelectedTopics([]);
                  }}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 9,
                    borderRadius: 13,
                    borderWidth: 1.4,
                    borderColor: megaSubject === 'all' ? theme.primary : theme.border,
                    backgroundColor: megaSubject === 'all' ? theme.primary : theme.inputBg,
                  }}
                >
                  <Text style={{ color: megaSubject === 'all' ? '#FFFFFF' : theme.text, fontSize: 12.5, fontWeight: '800' }}>
                    সব বিষয় একত্রে (পূর্ণ মডেল)
                  </Text>
                </PressScale>

                {MEGA_SUBJECTS.map((s) => {
                  const on = megaSubject === s.id;
                  return (
                    <PressScale
                      key={s.id}
                      onPress={() => {
                        setMegaSubject(s.id);
                        setMegaSelectedTopics([]);
                      }}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 9,
                        borderRadius: 13,
                        borderWidth: 1.4,
                        borderColor: on ? theme.primary : theme.border,
                        backgroundColor: on ? theme.primary : theme.inputBg,
                      }}
                    >
                      <Text style={{ color: on ? '#FFFFFF' : theme.text, fontSize: 12.5, fontWeight: '800' }}>
                        {s.titleBn}
                      </Text>
                    </PressScale>
                  );
                })}
              </View>
            </View>
          </Reveal>

          {/* Step 2: Topic Multi-Select inside Selected Subject */}
          {activeMegaSubjectObj && (
            <Reveal delay={110} distance={14}>
              <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border, marginBottom: 0 }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: theme.success, fontSize: 11, fontWeight: '900' }}>ধাপ ০২ · টপিক বাছাই</Text>
                    <Text style={[styles.cardTitle, { color: theme.text, marginTop: 1 }]}>
                      {activeMegaSubjectObj.titleBn}-এর টপিক নির্বাচন করুন
                    </Text>
                  </View>
                  {megaSelectedTopics.length > 0 && (
                    <Pressable onPress={() => setMegaSelectedTopics([])}>
                      <Text style={{ color: theme.primary, fontSize: 11.5, fontWeight: '800' }}>সব টপিক নিন</Text>
                    </Pressable>
                  )}
                </View>
                <Text style={{ color: theme.textMuted, fontSize: 11.5, marginTop: 3, marginBottom: 10 }}>
                  এক বা একাধিক টপিক ট্যাপ করে সিলেক্ট করুন (কিছু না বাছলে পুরো বিষয়ের সব টপিক থাকবে):
                </Text>

                <View style={{ gap: 7 }}>
                  <PressScale
                    onPress={() => setMegaSelectedTopics([])}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 9,
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      borderRadius: 13,
                      borderWidth: 1.3,
                      borderColor: megaSelectedTopics.length === 0 ? theme.success : theme.border,
                      backgroundColor: megaSelectedTopics.length === 0 ? theme.successBg : theme.inputBg,
                    }}
                  >
                    <CheckCircle2
                      size={17}
                      color={megaSelectedTopics.length === 0 ? theme.success : theme.textMuted}
                    />
                    <Text
                      style={{
                        color: megaSelectedTopics.length === 0 ? theme.success : theme.text,
                        fontSize: 13,
                        fontWeight: '800',
                        flex: 1,
                      }}
                    >
                      এই বিষয়ের সব টপিক মিলিয়ে পরীক্ষা ({bnNum(activeMegaSubjectObj.topics.length, 'bn')}টি টপিক)
                    </Text>
                  </PressScale>

                  {activeMegaSubjectObj.topics.map((tp, tIdx) => {
                    const checked = megaSelectedTopics.includes(tp.id);
                    return (
                      <PressScale
                        key={tp.id}
                        onPress={() => toggleMegaTopicSelection(tp.id)}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 9,
                          paddingHorizontal: 12,
                          paddingVertical: 10,
                          borderRadius: 13,
                          borderWidth: 1.3,
                          borderColor: checked ? theme.primary : theme.border,
                          backgroundColor: checked ? theme.primarySoft : theme.inputBg,
                        }}
                      >
                        <View
                          style={{
                            width: 22,
                            height: 22,
                            borderRadius: 7,
                            backgroundColor: checked ? theme.primary : theme.chipBg,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Text style={{ color: checked ? '#FFFFFF' : theme.textSub, fontSize: 11, fontWeight: '900' }}>
                            {checked ? '✓' : bnNum(tIdx + 1, 'bn')}
                          </Text>
                        </View>
                        <Text
                          style={{
                            color: checked ? theme.primary : theme.text,
                            fontSize: 13,
                            fontWeight: checked ? '900' : '700',
                            flex: 1,
                          }}
                        >
                          {tp.titleBn}
                        </Text>
                      </PressScale>
                    );
                  })}
                </View>
              </View>
            </Reveal>
          )}

          {/* Step 3: Custom Question Count & Custom Duration Minutes */}
          <Reveal delay={150} distance={14}>
            <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border, marginBottom: 0 }]}>
              <Text style={{ color: theme.primary, fontSize: 11, fontWeight: '900', marginBottom: 2 }}>ধাপ ০৩</Text>
              <Text style={[styles.cardTitle, { color: theme.text, marginBottom: 10 }]}>
                কাস্টম প্রশ্ন সংখ্যা ও পরীক্ষার সময়
              </Text>

              {/* Custom MCQ Count */}
              <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '800', marginBottom: 6 }}>
                কয়টি MCQ দাগাতে চান? (১ – ২০০)
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7, marginBottom: 12 }}>
                {[10, 20, 25, 30, 50, 100].map((n) => {
                  const on = parsedMegaCount === n;
                  return (
                    <PressScale
                      key={n}
                      onPress={() => setMegaCountInput(String(n))}
                      style={{
                        paddingHorizontal: 11,
                        paddingVertical: 8,
                        borderRadius: 11,
                        backgroundColor: on ? theme.primary : theme.chipBg,
                      }}
                    >
                      <Text style={{ color: on ? '#FFFFFF' : theme.text, fontSize: 12, fontWeight: '800' }}>
                        {bnNum(n, 'bn')}টি
                      </Text>
                    </PressScale>
                  );
                })}
                <TextInput
                  value={megaCountInput}
                  onChangeText={setMegaCountInput}
                  keyboardType="number-pad"
                  placeholder="কাস্টম সংখ্যা"
                  placeholderTextColor={theme.textMuted}
                  style={{
                    minWidth: 96,
                    flex: 1,
                    borderWidth: 1.3,
                    borderColor: theme.primary,
                    backgroundColor: theme.inputBg,
                    color: theme.text,
                    borderRadius: 11,
                    paddingHorizontal: 11,
                    paddingVertical: 7,
                    fontSize: 13,
                    fontWeight: '800',
                    textAlign: 'center',
                  }}
                />
              </View>

              {/* Custom Exam Time in Minutes */}
              <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '800', marginBottom: 6 }}>
                কত মিনিট পরীক্ষা দিতে চান? (০ = সময়সীমা ছাড়া)
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7, marginBottom: 12 }}>
                {[
                  [0, 'সময় ছাড়া'],
                  [10, '১০ মি.'],
                  [15, '১৫ মি.'],
                  [20, '২০ মি.'],
                  [30, '৩০ মি.'],
                  [60, '৬০ মি.'],
                ].map(([m, label]) => {
                  const on = parsedMegaMinutes === m;
                  return (
                    <PressScale
                      key={String(m)}
                      onPress={() => setMegaMinutesInput(String(m))}
                      style={{
                        paddingHorizontal: 11,
                        paddingVertical: 8,
                        borderRadius: 11,
                        backgroundColor: on ? theme.navy : theme.chipBg,
                      }}
                    >
                      <Text style={{ color: on ? '#FFFFFF' : theme.text, fontSize: 12, fontWeight: '800' }}>
                        {label}
                      </Text>
                    </PressScale>
                  );
                })}
                <TextInput
                  value={megaMinutesInput}
                  onChangeText={setMegaMinutesInput}
                  keyboardType="number-pad"
                  placeholder="কাস্টম মিনিট"
                  placeholderTextColor={theme.textMuted}
                  style={{
                    minWidth: 96,
                    flex: 1,
                    borderWidth: 1.3,
                    borderColor: theme.primary,
                    backgroundColor: theme.inputBg,
                    color: theme.text,
                    borderRadius: 11,
                    paddingHorizontal: 11,
                    paddingVertical: 7,
                    fontSize: 13,
                    fontWeight: '800',
                    textAlign: 'center',
                  }}
                />
              </View>

              {/* Exam Format, Past-Year Toggle & Negative Marking */}
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 9 }}>
                <PressScale
                  onPress={() => setMegaMode('test')}
                  style={[
                    styles.subTabBtn,
                    {
                      backgroundColor: megaMode === 'test' ? theme.primarySoft : theme.inputBg,
                      borderColor: megaMode === 'test' ? theme.primary : theme.border,
                    },
                  ]}
                >
                  <Text style={{ color: megaMode === 'test' ? theme.primary : theme.textSub, fontSize: 12, fontWeight: '800' }}>
                    পরীক্ষা হল মোড
                  </Text>
                </PressScale>
                <PressScale
                  onPress={() => setMegaMode('practice')}
                  style={[
                    styles.subTabBtn,
                    {
                      backgroundColor: megaMode === 'practice' ? theme.primarySoft : theme.inputBg,
                      borderColor: megaMode === 'practice' ? theme.primary : theme.border,
                    },
                  ]}
                >
                  <Text style={{ color: megaMode === 'practice' ? theme.primary : theme.textSub, fontSize: 12, fontWeight: '800' }}>
                    তাৎক্ষণিক উত্তর ও ব্যাখ্যা
                  </Text>
                </PressScale>
              </View>

              <View style={{ flexDirection: 'row', gap: 8, marginBottom: megaMode === 'test' ? 9 : 4 }}>
                <PressScale
                  onPress={() => setMegaOnlyPyq(false)}
                  style={[
                    styles.subTabBtn,
                    {
                      backgroundColor: !megaOnlyPyq ? theme.primarySoft : theme.inputBg,
                      borderColor: !megaOnlyPyq ? theme.primary : theme.border,
                    },
                  ]}
                >
                  <Text style={{ color: !megaOnlyPyq ? theme.primary : theme.textSub, fontSize: 11.5, fontWeight: '800' }}>
                    বিগত সাল + স্ট্যান্ডার্ড মডেল
                  </Text>
                </PressScale>
                <PressScale
                  onPress={() => setMegaOnlyPyq(true)}
                  style={[
                    styles.subTabBtn,
                    {
                      backgroundColor: megaOnlyPyq ? theme.primarySoft : theme.inputBg,
                      borderColor: megaOnlyPyq ? theme.primary : theme.border,
                    },
                  ]}
                >
                  <Text style={{ color: megaOnlyPyq ? theme.primary : theme.textSub, fontSize: 11.5, fontWeight: '800' }}>
                    শুধু বিগত সালের প্রশ্ন
                  </Text>
                </PressScale>
              </View>

              {megaMode === 'test' && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 2 }}>
                  <Text style={{ color: theme.textMuted, fontSize: 11.5, fontWeight: '800' }}>নেগেটিভ মার্ক:</Text>
                  {([0, 0.25, 0.5] as const).map((p) => (
                    <PressScale
                      key={String(p)}
                      onPress={() => setMegaPenalty(p)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: 9,
                        backgroundColor: megaPenalty === p ? theme.warningBg : theme.chipBg,
                      }}
                    >
                      <Text style={{ color: megaPenalty === p ? theme.warning : theme.textSub, fontSize: 11.5, fontWeight: '900' }}>
                        {p === 0 ? 'নেই (০)' : `-${bnNum(p, 'bn')}`}
                      </Text>
                    </PressScale>
                  ))}
                </View>
              )}
            </View>
          </Reveal>

          {/* Launch Exam Button */}
          <PressScale
            onPress={launchCustomMegaExam}
            style={[
              styles.primaryBtn,
              {
                backgroundColor: theme.primary,
                paddingVertical: 15,
                borderRadius: 16,
                overflow: 'hidden',
                marginBottom: 4,
              },
            ]}
          >
            <ShimmerSweep width={360} />
            <Trophy size={17} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 15 }}>
              Live OMR পরীক্ষা শুরু করুন ({bnNum(parsedMegaCount, 'bn')}টি MCQ ·{' '}
              {parsedMegaMinutes > 0 ? `${bnNum(parsedMegaMinutes, 'bn')} মিনিট` : 'ফ্রি সময়'})
            </Text>
          </PressScale>

          {/* Topic-Wise Top Scorers Preview Board right on the selected Topic/Subject */}
          <Reveal delay={180} distance={14}>
            <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border, marginBottom: 14 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1 }}>
                  <Trophy size={17} color="#F59E0B" />
                  <Text style={[styles.cardTitle, { color: theme.text, flex: 1 }]} numberOfLines={1}>
                    এই টপিকে টপ স্কোরার: {activeScopeTitleBn}
                  </Text>
                </View>
                <Text style={{ color: theme.textMuted, fontSize: 11, fontWeight: '800' }}>
                  {bnNum(previewMerit.totalExaminees, 'bn')} জন পরীক্ষার্থী
                </Text>
              </View>

              {savedTopicBest && (
                <View
                  style={{
                    backgroundColor: theme.successBg,
                    borderRadius: 11,
                    paddingHorizontal: 11,
                    paddingVertical: 7,
                    marginBottom: 9,
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <Text style={{ color: theme.success, fontSize: 12, fontWeight: '900' }}>
                    ★ আপনার সেরা রেকর্ড: {bnNum(savedTopicBest.marks, 'bn')}/{bnNum(savedTopicBest.total, 'bn')} ({bnNum(savedTopicBest.accuracyPct, 'bn')}%)
                  </Text>
                  {previewMerit.myRank && (
                    <Text style={{ color: theme.success, fontSize: 12, fontWeight: '900' }}>
                      মেধাক্রম #{bnNum(previewMerit.myRank, 'bn')}
                    </Text>
                  )}
                </View>
              )}

              {previewMerit.toppers.slice(0, 5).map((tp) => {
                const medal = tp.rank === 1 ? '🥇' : tp.rank === 2 ? '🥈' : tp.rank === 3 ? '🥉' : `#${bnNum(tp.rank, 'bn')}`;
                return (
                  <View
                    key={`${tp.rank}-${tp.name}`}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      paddingVertical: 8,
                      paddingHorizontal: tp.isCurrentUser ? 9 : 2,
                      borderRadius: 10,
                      backgroundColor: tp.isCurrentUser ? theme.primarySoft : 'transparent',
                      borderTopWidth: tp.rank === 1 ? 0 : 1,
                      borderTopColor: theme.border,
                    }}
                  >
                    <Text style={{ width: 32, fontSize: 13, fontWeight: '900', color: tp.rank <= 3 ? '#F59E0B' : theme.textMuted }}>
                      {medal}
                    </Text>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: tp.isCurrentUser ? theme.primary : theme.text, fontSize: 13, fontWeight: '800' }}>
                        {tp.name}
                      </Text>
                      <Text style={{ color: theme.textMuted, fontSize: 11 }}>
                        {tp.district} · নির্ভুলতা {bnNum(tp.accuracyPct, 'bn')}% · ⏱ {bnNum(tp.timeSec, 'bn')} সে.
                      </Text>
                    </View>
                    <Text style={{ color: theme.primary, fontSize: 13, fontWeight: '900' }}>
                      {bnNum(tp.marks, 'bn')}/{bnNum(tp.totalMarks, 'bn')}
                    </Text>
                  </View>
                );
              })}
            </View>
          </Reveal>
        </View>
      )}

      {/* FOCUSED LIVE-MCQ HANDY OMR EXAM HALL VIEW */}
      {subTab === 'mega' && megaExamActive && (() => {
        const answeredCount = Object.keys(megaAns).length;
        const totalQ = Math.max(1, megaItems.length);

        let right = 0;
        let wrong = 0;
        for (const q of megaItems) {
          const p = megaAns[q.id];
          if (p === undefined) continue;
          if (p === q.correctIndex) right++;
          else wrong++;
        }
        const blankCount = megaItems.length - right - wrong;
        const netMarks = Number((right - (megaMode === 'test' ? wrong * megaPenalty : 0)).toFixed(2));
        const accuracy = Math.round((right / totalQ) * 100);

        const resultMerit = megaSubmitted
          ? buildTopicMeritList({
              topicKey: activeTopicKey,
              totalMarks: megaItems.length,
              liveParticipants: lb.leaderboard,
              userResult: {
                userName,
                marks: netMarks,
                accuracyPct: accuracy,
                timeSec: Math.max(1, megaElapsedSec),
              },
            })
          : null;

        let visibleQuestions = megaItems;
        if (megaFocusIndex !== null && megaItems[megaFocusIndex]) {
          visibleQuestions = [megaItems[megaFocusIndex]];
        } else if (megaSubmitted) {
          if (megaReviewFilter === 'mistakes') {
            visibleQuestions = megaItems.filter((q) => megaAns[q.id] !== q.correctIndex);
          } else if (megaReviewFilter === 'bookmarked') {
            visibleQuestions = megaItems.filter((q) => megaBookmarked[q.id]);
          }
        } else {
          if (megaLiveFilter === 'unanswered') {
            visibleQuestions = megaItems.filter((q) => megaAns[q.id] === undefined);
          } else if (megaLiveFilter === 'bookmarked') {
            visibleQuestions = megaItems.filter((q) => megaBookmarked[q.id]);
          }
        }

        return (
          <View style={{ gap: 11 }}>
            {/* Live MCQ Result Scorecard + Per-Topic Merit List & Top Scorers Podium */}
            {megaSubmitted && resultMerit && (
              <Reveal distance={14}>
                <View style={{ gap: 11 }}>
                  <GradientBox colors={['#062E22', '#064E3B', '#0F766E']} style={{ borderRadius: 22, padding: 16 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Award size={24} color="#6EE7B7" />
                        <View>
                          <Text style={{ color: '#A7F3D0', fontSize: 11.5, fontWeight: '800' }}>
                            {activeScopeTitleBn} — চূড়ান্ত ফলাফল
                          </Text>
                          <Text style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 21 }}>
                            নম্বর: {bnNum(netMarks, 'bn')} / {bnNum(megaItems.length, 'bn')}
                          </Text>
                        </View>
                      </View>
                      {resultMerit.myRank && (
                        <View
                          style={{
                            backgroundColor: 'rgba(255,255,255,0.16)',
                            paddingHorizontal: 12,
                            paddingVertical: 7,
                            borderRadius: 14,
                            alignItems: 'center',
                          }}
                        >
                          <Text style={{ color: '#FDE68A', fontSize: 10.5, fontWeight: '800' }}>আপনার মেধাক্রম</Text>
                          <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '900' }}>
                            #{bnNum(resultMerit.myRank, 'bn')}
                          </Text>
                        </View>
                      )}
                    </View>

                    {/* 4-Pill OMR Summary Breakdown */}
                    <View
                      style={{
                        flexDirection: 'row',
                        backgroundColor: 'rgba(0,0,0,0.24)',
                        borderRadius: 14,
                        paddingVertical: 9,
                        paddingHorizontal: 6,
                        marginTop: 12,
                      }}
                    >
                      {[
                        ['সঠিক', bnNum(right, 'bn'), '#6EE7B7'],
                        ['ভুল', bnNum(wrong, 'bn'), '#FCA5A5'],
                        ['ফাঁকা', bnNum(blankCount, 'bn'), '#FDE68A'],
                        ['নির্ভুলতা', `${bnNum(accuracy, 'bn')}%`, '#BAE6FD'],
                      ].map(([lbl, val, col], i) => (
                        <View key={String(lbl)} style={{ flex: 1, alignItems: 'center', borderLeftWidth: i === 0 ? 0 : 1, borderLeftColor: 'rgba(255,255,255,0.14)' }}>
                          <Text style={{ color: String(col), fontSize: 15, fontWeight: '900' }}>{val}</Text>
                          <Text style={{ color: '#D1FAE5', fontSize: 10.5, fontWeight: '700' }}>{lbl}</Text>
                        </View>
                      ))}
                    </View>

                    {/* 1-Tap Open This Question Paper as Printable PDF */}
                    <PressScale
                      onPress={() =>
                        setPdfDocTarget({
                          title: `${activeScopeTitleBn} — প্রশ্ন ও সমাধান PDF`,
                          examPaper: {
                            id: `session_${Date.now()}`,
                            titleBn: `${activeScopeTitleBn} — প্রশ্নপত্র ও ব্যাখ্যাসহ সমাধান PDF`,
                            orgBn: 'JobMama Live MCQ এক্সাম হল',
                            examDateBn: 'আজকের অনুষ্ঠিত মক টেস্ট',
                            totalMarksBn: `${bnNum(megaItems.length, 'bn')} নম্বর`,
                            durationBn: `${bnNum(Math.max(1, Math.ceil(megaElapsedSec / 60)), 'bn')} মিনিট`,
                            summaryBn: `আপনার প্রাপ্ত নম্বর: ${bnNum(netMarks, 'bn')}/${bnNum(megaItems.length, 'bn')} (মেধাক্রম #${bnNum(resultMerit.myRank || 1, 'bn')})। নিচে প্রতিটি প্রশ্নের সঠিক উত্তর ও ব্যাখ্যা সংযুক্ত করা হলো।`,
                            questions: megaItems.map((m) => ({
                              q: m.questionBn,
                              options: m.options,
                              correctIndex: m.correctIndex,
                              explanation: m.explanationBn,
                              subject: m.topicTitleBn,
                            })),
                          },
                        })
                      }
                      style={{
                        marginTop: 11,
                        backgroundColor: '#FFFFFF',
                        borderRadius: 12,
                        paddingVertical: 10,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 7,
                      }}
                    >
                      <FileText size={15} color="#064E3B" />
                      <Text style={{ color: '#064E3B', fontSize: 12.5, fontWeight: '900' }}>
                        এই পরীক্ষার সম্পূর্ণ প্রশ্ন ও সমাধান PDF আকারে দেখুন
                      </Text>
                    </PressScale>
                  </GradientBox>

                  {/* PER-TOPIC TOP SCORERS / MERIT LIST CARD */}
                  <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.primary, borderWidth: 1.3, marginBottom: 0 }]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1 }}>
                        <Trophy size={18} color="#F59E0B" />
                        <Text style={{ color: theme.text, fontSize: 14.5, fontWeight: '900', flex: 1 }}>
                          এই টপিকে যারা টপে আছেন (মেধাতালিকা)
                        </Text>
                      </View>
                      <Text style={{ color: theme.primary, fontSize: 11.5, fontWeight: '800' }}>
                        মোট {bnNum(resultMerit.totalExaminees, 'bn')} জন
                      </Text>
                    </View>

                    {/* Top 3 Podium Badges */}
                    <View style={{ flexDirection: 'row', gap: 7, marginBottom: 10 }}>
                      {resultMerit.toppers.slice(0, 3).map((tp, idx) => {
                        const medal = idx === 0 ? '🥇 #১' : idx === 1 ? '🥈 #২' : '🥉 #৩';
                        return (
                          <View
                            key={`pod-${idx}`}
                            style={{
                              flex: 1,
                              backgroundColor: tp.isCurrentUser ? theme.successBg : theme.inputBg,
                              borderWidth: 1,
                              borderColor: idx === 0 ? '#F59E0B' : theme.border,
                              borderRadius: 13,
                              padding: 9,
                              alignItems: 'center',
                            }}
                          >
                            <Text style={{ fontSize: 12, fontWeight: '900', color: '#D97706' }}>{medal}</Text>
                            <Text
                              style={{ color: theme.text, fontSize: 11.5, fontWeight: '800', marginTop: 3, textAlign: 'center' }}
                              numberOfLines={1}
                            >
                              {tp.name}
                            </Text>
                            <Text style={{ color: theme.primary, fontSize: 12.5, fontWeight: '900', marginTop: 2 }}>
                              {bnNum(tp.marks, 'bn')}/{bnNum(tp.totalMarks, 'bn')}
                            </Text>
                          </View>
                        );
                      })}
                    </View>

                    {/* Full Topper Rows */}
                    {resultMerit.toppers.map((tp) => (
                      <View
                        key={`row-${tp.rank}-${tp.name}`}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          paddingVertical: 8,
                          paddingHorizontal: tp.isCurrentUser ? 10 : 4,
                          borderRadius: 10,
                          backgroundColor: tp.isCurrentUser ? theme.successBg : 'transparent',
                          borderTopWidth: 1,
                          borderTopColor: theme.border,
                        }}
                      >
                        <Text
                          style={{
                            width: 34,
                            fontSize: 12.5,
                            fontWeight: '900',
                            color: tp.isCurrentUser ? theme.success : tp.rank <= 3 ? '#D97706' : theme.textMuted,
                          }}
                        >
                          #{bnNum(tp.rank, 'bn')}
                        </Text>
                        <View style={{ flex: 1 }}>
                          <Text
                            style={{
                              color: tp.isCurrentUser ? theme.success : theme.text,
                              fontSize: 13,
                              fontWeight: tp.isCurrentUser ? '900' : '700',
                            }}
                          >
                            {tp.name}
                          </Text>
                          <Text style={{ color: theme.textMuted, fontSize: 11 }}>
                            {tp.district} · নির্ভুলতা {bnNum(tp.accuracyPct, 'bn')}% · সময় {bnNum(tp.timeSec, 'bn')} সে.
                          </Text>
                        </View>
                        <Text
                          style={{
                            color: tp.isCurrentUser ? theme.success : theme.primary,
                            fontSize: 13.5,
                            fontWeight: '900',
                          }}
                        >
                          {bnNum(tp.marks, 'bn')}
                        </Text>
                      </View>
                    ))}
                  </View>

                  {/* Review Filter Strip */}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
                    <PressScale
                      onPress={() => setMegaReviewFilter('all')}
                      style={[
                        styles.subTabBtn,
                        {
                          backgroundColor: megaReviewFilter === 'all' ? theme.primarySoft : theme.card,
                          borderColor: megaReviewFilter === 'all' ? theme.primary : theme.border,
                        },
                      ]}
                    >
                      <Text style={{ color: megaReviewFilter === 'all' ? theme.primary : theme.textSub, fontSize: 12, fontWeight: '800' }}>
                        সব উত্তর ({bnNum(megaItems.length, 'bn')})
                      </Text>
                    </PressScale>
                    <PressScale
                      onPress={() => setMegaReviewFilter('mistakes')}
                      style={[
                        styles.subTabBtn,
                        {
                          backgroundColor: megaReviewFilter === 'mistakes' ? theme.dangerBg : theme.card,
                          borderColor: megaReviewFilter === 'mistakes' ? theme.danger : theme.border,
                        },
                      ]}
                    >
                      <Text style={{ color: megaReviewFilter === 'mistakes' ? theme.danger : theme.textSub, fontSize: 12, fontWeight: '800' }}>
                        ভুল ও ফাঁকা ({bnNum(megaItems.length - right, 'bn')})
                      </Text>
                    </PressScale>
                    <PressScale
                      onPress={() => setMegaReviewFilter('bookmarked')}
                      style={[
                        styles.subTabBtn,
                        {
                          backgroundColor: megaReviewFilter === 'bookmarked' ? theme.warningBg : theme.card,
                          borderColor: megaReviewFilter === 'bookmarked' ? theme.warning : theme.border,
                        },
                      ]}
                    >
                      <Text style={{ color: megaReviewFilter === 'bookmarked' ? theme.warning : theme.textSub, fontSize: 12, fontWeight: '800' }}>
                        ★ বুকমার্ক ({bnNum(liveBookmarkCount, 'bn')})
                      </Text>
                    </PressScale>
                  </View>
                </View>
              </Reveal>
            )}

            {/* Single-Question Focus Navigation Banner when user taps a circle in OMR Palette */}
            {megaFocusIndex !== null && megaItems[megaFocusIndex] && (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  backgroundColor: theme.primarySoft,
                  borderRadius: 13,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                }}
              >
                <Pressable
                  disabled={megaFocusIndex <= 0}
                  onPress={() => setMegaFocusIndex((i) => (i !== null && i > 0 ? i - 1 : i))}
                  style={{ opacity: megaFocusIndex <= 0 ? 0.35 : 1 }}
                >
                  <Text style={{ color: theme.primary, fontWeight: '900', fontSize: 12.5 }}>◀ আগের প্রশ্ন</Text>
                </Pressable>
                <Pressable onPress={() => setMegaFocusIndex(null)}>
                  <Text style={{ color: theme.text, fontWeight: '900', fontSize: 12 }}>
                    প্রশ্ন {bnNum(megaFocusIndex + 1, 'bn')}/{bnNum(megaItems.length, 'bn')} (সব দেখুন)
                  </Text>
                </Pressable>
                <Pressable
                  disabled={megaFocusIndex >= megaItems.length - 1}
                  onPress={() => setMegaFocusIndex((i) => (i !== null && i < megaItems.length - 1 ? i + 1 : i))}
                  style={{ opacity: megaFocusIndex >= megaItems.length - 1 ? 0.35 : 1 }}
                >
                  <Text style={{ color: theme.primary, fontWeight: '900', fontSize: 12.5 }}>পরের প্রশ্ন ▶</Text>
                </Pressable>
              </View>
            )}

            {/* Authentic Live-MCQ Handy OMR Question Cards */}
            {visibleQuestions.map((q) => {
              const origIdx = megaItems.findIndex((item) => item.id === q.id);
              const picked = megaAns[q.id];
              const isBk = Boolean(megaBookmarked[q.id]);
              const reveal = megaSubmitted || (megaMode === 'practice' && picked !== undefined);
              const locked =
                megaSubmitted ||
                (megaMode === 'practice' && picked !== undefined) ||
                (megaOmrLock && picked !== undefined);
              const bnLetters = ['ক', 'খ', 'গ', 'ঘ'];

              return (
                <Reveal key={q.id} index={origIdx % 5} distance={12} duration={320}>
                  <View
                    style={[
                      styles.card,
                      {
                        backgroundColor: theme.card,
                        borderColor: picked !== undefined && !megaSubmitted ? theme.primary : theme.border,
                        borderWidth: picked !== undefined && !megaSubmitted ? 1.3 : 1,
                        marginBottom: 0,
                      },
                    ]}
                  >
                    {/* Card Header: Q Number Pill + Topic + Source Tag + Star Bookmark */}
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 8 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1 }}>
                        <View
                          style={{
                            backgroundColor: picked !== undefined ? '#0F172A' : theme.chipBg,
                            paddingHorizontal: 9,
                            paddingVertical: 3,
                            borderRadius: 8,
                          }}
                        >
                          <Text
                            style={{
                              color: picked !== undefined ? '#FFFFFF' : theme.text,
                              fontSize: 11.5,
                              fontWeight: '900',
                            }}
                          >
                            প্রশ্ন {bnNum(origIdx + 1, 'bn')}
                          </Text>
                        </View>
                        <Text style={{ color: theme.textMuted, fontSize: 11, fontWeight: '700', flex: 1 }} numberOfLines={1}>
                          {q.topicTitleBn}
                        </Text>
                      </View>

                      <Pressable
                        onPress={() => toggleMegaBookmark(q.id)}
                        hitSlop={8}
                        style={{
                          paddingHorizontal: 8,
                          paddingVertical: 3,
                          borderRadius: 8,
                          backgroundColor: isBk ? theme.warningBg : theme.chipBg,
                        }}
                      >
                        <Text style={{ color: isBk ? '#D97706' : theme.textMuted, fontSize: 12, fontWeight: '900' }}>
                          {isBk ? '★ বুকমার্কড' : '☆ সেভ'}
                        </Text>
                      </Pressable>
                    </View>

                    <View style={{ alignSelf: 'flex-start', backgroundColor: theme.primarySoft, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 7, marginBottom: 8 }}>
                      <Text style={{ color: theme.primary, fontSize: 10.5, fontWeight: '800' }}>📌 {q.sourceLabel}</Text>
                    </View>

                    <Text style={[styles.cardTitle, { color: theme.text, marginBottom: 12, lineHeight: 22.5, fontSize: 14.5 }]}>
                      {q.questionBn}
                    </Text>

                    {q.options.map((opt, oi) => {
                      const isPicked = picked === oi;
                      const isRight = q.correctIndex === oi;
                      let bg = theme.inputBg;
                      let bd = theme.border;
                      let bubbleBg = 'transparent';
                      let bubbleBorder = theme.textMuted;
                      let bubbleFg = theme.textSub;

                      if (reveal) {
                        if (isRight) {
                          bg = theme.successBg;
                          bd = theme.success;
                          bubbleBg = theme.success;
                          bubbleBorder = theme.success;
                          bubbleFg = '#FFFFFF';
                        } else if (isPicked) {
                          bg = theme.dangerBg;
                          bd = theme.danger;
                          bubbleBg = theme.danger;
                          bubbleBorder = theme.danger;
                          bubbleFg = '#FFFFFF';
                        }
                      } else if (isPicked) {
                        // Authentic darkened black/navy OMR bubble fill!
                        bg = theme.primarySoft;
                        bd = theme.primary;
                        bubbleBg = '#0F172A';
                        bubbleBorder = '#0F172A';
                        bubbleFg = '#FFFFFF';
                      }

                      return (
                        <PressScale
                          key={oi}
                          disabled={locked}
                          onPress={() => setMegaAns((p) => ({ ...p, [q.id]: oi }))}
                          style={[
                            styles.quizOpt,
                            {
                              backgroundColor: bg,
                              borderColor: bd,
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 11,
                              paddingVertical: 11,
                            },
                          ]}
                        >
                          <View
                            style={{
                              width: 27,
                              height: 27,
                              borderRadius: 14,
                              backgroundColor: bubbleBg,
                              borderWidth: 1.8,
                              borderColor: bubbleBorder,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Text style={{ color: bubbleFg, fontSize: 12, fontWeight: '900' }}>
                              {bnLetters[oi] || String.fromCharCode(65 + oi)}
                            </Text>
                          </View>
                          <Text
                            style={{
                              color: theme.text,
                              fontSize: 13.8,
                              fontWeight: isPicked || (reveal && isRight) ? '800' : '500',
                              flex: 1,
                              lineHeight: 20,
                            }}
                          >
                            {opt}
                          </Text>
                        </PressScale>
                      );
                    })}

                    {reveal && (
                      <View style={{ backgroundColor: theme.cardAlt, borderRadius: 11, padding: 11, marginTop: 7, borderLeftWidth: 3, borderLeftColor: theme.success }}>
                        <Text style={{ color: theme.success, fontSize: 11.5, fontWeight: '900', marginBottom: 3 }}>
                          সঠিক উত্তর: ({bnLetters[q.correctIndex]}) {q.options[q.correctIndex]}
                        </Text>
                        <Text style={{ color: theme.textSub, fontSize: 12.5, lineHeight: 19 }}>
                          💡 {q.explanationBn}
                        </Text>
                      </View>
                    )}
                  </View>
                </Reveal>
              );
            })}

            {!megaSubmitted && megaItems.length > 0 && (
              <PressScale
                onPress={() => finalizeMegaSubmission(megaItems, megaAns, megaElapsedSec)}
                style={[styles.primaryBtn, { backgroundColor: theme.success, paddingVertical: 15, marginBottom: 24, borderRadius: 15 }]}
              >
                <CheckCircle2 size={17} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>
                  OMR খাতা সাবমিট ও মেধাক্রম দেখুন ({bnNum(answeredCount, 'bn')}/{bnNum(megaItems.length, 'bn')})
                </Text>
              </PressScale>
            )}
          </View>
        );
      })()}

      {/* 1. PRACTICE & MODEL TEST */}
      {subTab === 'practice' && (
        <>
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={[styles.cardTitle, { color: theme.text }]}>
                {tr(lang, 'পরীক্ষা ও মোড বাছাই করুন', 'Choose Exam & Practice Mode')}
              </Text>
              {availableCount !== null && (
                <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '800' }}>
                  {bnNum(availableCount, lang)} {tr(lang, 'টি প্রশ্ন আছে', 'MCQs')}
                </Text>
              )}
            </View>

            {Boolean(nodeId) && (
              <View style={[styles.topicScopePill, { backgroundColor: theme.primarySoft }]}>
                <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '800', flex: 1 }}>
                  🎯 {topicTitle || nodeId}
                </Text>
                <Pressable
                  onPress={() => {
                    setNodeId('');
                    setTopicTitle('');
                  }}
                >
                  <Text style={{ color: theme.danger, fontSize: 12, fontWeight: '800' }}>
                    {tr(lang, 'পূর্ণ সিলেবাস', 'Reset')}
                  </Text>
                </Pressable>
              </View>
            )}

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 10 }}>
              {examList.map((ex) => {
                const active = examId === ex.exam_id;
                return (
                  <Pressable
                    key={ex.exam_id}
                    onPress={() => {
                      setExamId(ex.exam_id);
                      setNodeId('');
                      setTopicTitle('');
                      setAttemptSession(null);
                    }}
                    style={[styles.chip, { backgroundColor: active ? theme.primary : theme.chipBg }]}
                  >
                    <Text style={{ color: active ? '#FFFFFF' : theme.text, fontWeight: '700', fontSize: 12 }}>
                      {lang === 'en' ? ex.name_en : ex.name_bn}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Mode: Instant Practice vs Full Exam */}
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
              {([
                ['practice', 'তাৎক্ষণিক প্র্যাকটিস (ব্যাখ্যাসহ)', 'Instant Practice'],
                ['test', 'মডেল টেস্ট (নেগেটিভ মার্কিং)', 'Model Test'],
              ] as const).map(([mId, bn, en]) => {
                const on = format === mId;
                return (
                  <Pressable
                    key={mId}
                    onPress={() => {
                      setFormat(mId);
                      setAttemptSession(null);
                    }}
                    style={[
                      styles.subTabBtn,
                      {
                        backgroundColor: on ? theme.primarySoft : theme.inputBg,
                        borderColor: on ? theme.primary : theme.border,
                      },
                    ]}
                  >
                    <Text style={{ color: on ? theme.primary : theme.textSub, fontSize: 11.5, fontWeight: '800' }}>
                      {lang === 'en' ? en : bn}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Question Count + Negative Marking */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
              {[10, 20, 30, 50, 100].map((c) => (
                <Pressable
                  key={c}
                  onPress={() => setQCount(c)}
                  style={[styles.chip, { backgroundColor: qCount === c ? theme.navy : theme.chipBg }]}
                >
                  <Text style={{ color: qCount === c ? '#FFFFFF' : theme.text, fontWeight: '800', fontSize: 12 }}>
                    {bnNum(c, lang)} {tr(lang, 'টি', 'Q')}
                  </Text>
                </Pressable>
              ))}
              {format === 'test' &&
                ([0, 0.25, 0.5] as const).map((p) => (
                  <Pressable
                    key={`p-${p}`}
                    onPress={() => setPenalty(p)}
                    style={[styles.chip, { backgroundColor: penalty === p ? theme.warningBg : theme.chipBg }]}
                  >
                    <Text style={{ color: penalty === p ? theme.warning : theme.textSub, fontWeight: '800', fontSize: 11.5 }}>
                      -{p}
                    </Text>
                  </Pressable>
                ))}
            </View>

            <Pressable
              onPress={() => void startPracticeOrTest()}
              disabled={topicBusy}
              style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
            >
              {topicBusy ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>
                  {format === 'practice'
                    ? tr(lang, 'প্র্যাকটিস শুরু করুন', 'Start Practice')
                    : tr(lang, 'মডেল টেস্ট শুরু করুন', 'Start Model Test')}
                </Text>
              )}
            </Pressable>
          </View>

          {attemptSession?.score && (
            <View style={[styles.scoreBanner, { backgroundColor: theme.successBg, marginBottom: 12 }]}>
              <Award size={20} color={theme.success} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.success, fontWeight: '900', fontSize: 16 }}>
                  {tr(lang, 'প্রাপ্ত নম্বর:', 'Final Marks:')} {attemptSession.score.marks} /{' '}
                  {attemptSession.questions?.length || qCount}
                </Text>
                <Text style={{ color: theme.textSub, fontSize: 12, marginTop: 2 }}>
                  সঠিক: {bnNum(attemptSession.score.right, lang)} · ভুল: {bnNum(attemptSession.score.wrong, lang)} · ফাঁকা:{' '}
                  {bnNum(attemptSession.score.blank, lang)}
                </Text>
              </View>
            </View>
          )}

          {(attemptSession?.questions || []).map((q: any, idx: number) => {
            const picked = topicAns[idx];
            const isInstantPractice = format === 'practice' && picked !== undefined;
            const isFinished = Boolean(attemptSession?.finished) || isInstantPractice;
            const locked = Boolean(attemptSession?.finished) || (format === 'practice' && picked !== undefined);

            return (
              <View key={`${q.id}-${idx}`} style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <Text style={[styles.cardTitle, { color: theme.text, marginBottom: 10 }]}>
                  {bnNum(idx + 1, lang)}. {q.title}
                </Text>
                {q.source ? (
                  <Text style={{ color: theme.primary, fontSize: 11, fontWeight: '700', marginBottom: 8 }}>
                    📌 {q.source}
                  </Text>
                ) : null}
                {(q.options || []).map((opt: string, oi: number) => {
                  const isPicked = picked === oi;
                  const isRight = q.correct === oi;
                  let bg = theme.inputBg;
                  let bd = theme.border;
                  if (isFinished && q.correct !== undefined) {
                    if (isRight) {
                      bg = theme.successBg;
                      bd = theme.success;
                    } else if (isPicked) {
                      bg = theme.dangerBg;
                      bd = theme.danger;
                    }
                  } else if (isPicked) {
                    bg = theme.primarySoft;
                    bd = theme.primary;
                  }
                  return (
                    <Pressable
                      key={oi}
                      disabled={locked}
                      onPress={() => setTopicAns((p) => ({ ...p, [idx]: oi }))}
                      style={[styles.quizOpt, { backgroundColor: bg, borderColor: bd }]}
                    >
                      <Text style={{ color: theme.text, fontSize: 13.5, fontWeight: isPicked ? '700' : '500' }}>
                        {String.fromCharCode(65 + oi)}. {opt}
                      </Text>
                    </Pressable>
                  );
                })}
                {isFinished && q.explanation ? (
                  <View style={{ backgroundColor: theme.cardAlt, borderRadius: 10, padding: 10, marginTop: 6 }}>
                    <Text style={{ color: theme.textSub, fontSize: 12.5, lineHeight: 19 }}>💡 {q.explanation}</Text>
                  </View>
                ) : null}
              </View>
            );
          })}

          {attemptSession?.questions?.length > 0 && !attemptSession.finished && (
            <Pressable
              onPress={() => void submitAttempt()}
              disabled={topicSubmitting}
              style={[styles.primaryBtn, { backgroundColor: theme.success, marginBottom: 24 }]}
            >
              {topicSubmitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>{tr(lang, 'পরীক্ষা সম্পন্ন করে নম্বর দেখুন', 'Submit & View Score')}</Text>
              )}
            </Pressable>
          )}
        </>
      )}

      {/* 2. DAILY LIVE QUIZ */}
      {subTab === 'daily' && (
        <>
          {dailyLoading ? (
            <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: 24 }} />
          ) : !daily?.questions?.length ? (
            <View style={[styles.emptyCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <Text style={{ color: theme.textMuted }}>{tr(lang, 'আজকের কুইজ লোড করা যায়নি।', 'Daily quiz unavailable.')}</Text>
            </View>
          ) : (
            <>
              <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <Text style={[styles.cardTitle, { color: theme.text }]}>
                  {lang === 'en' ? daily.titleEn || 'Daily Live Quiz' : daily.titleBn || 'আজকের লাইভ কুইজ'}
                </Text>
                <Text style={[styles.cardMeta, { color: theme.textMuted }]}>
                  {daily.quizDate} · {bnNum(daily.questions.length, lang)} {tr(lang, 'টি প্রশ্ন', 'Questions')}
                </Text>
                {dailyRes && (
                  <View style={[styles.scoreBanner, { backgroundColor: theme.successBg }]}>
                    <Trophy size={18} color={theme.success} />
                    <Text style={{ color: theme.success, fontWeight: '900', fontSize: 15, flex: 1 }}>
                      {tr(lang, 'স্কোর:', 'Score:')} {bnNum(dailyRes.score ?? 0, lang)} / {bnNum(daily.questions.length, lang)}
                    </Text>
                    <Pressable
                      onPress={() =>
                        void Share.share({
                          message: `JobMama Daily Quiz (${daily.quizDate}) — Score: ${dailyRes.score}/${daily.questions.length}\nhttps://jobmama.pages.dev`,
                        })
                      }
                    >
                      <Share2 size={16} color={theme.success} />
                    </Pressable>
                  </View>
                )}
              </View>

              {daily.questions.map((q: any, idx: number) => {
                const picked = dailyAns[q.id];
                const locked = Boolean(dailyRes);
                return (
                  <View key={q.id} style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
                    <Text style={[styles.cardTitle, { color: theme.text, marginBottom: 10 }]}>
                      {bnNum(idx + 1, lang)}. {q.questionBn || q.title}
                    </Text>
                    {(q.options || []).map((opt: string, oi: number) => {
                      const isPicked = picked === oi;
                      const isRight = q.correctIndex === oi;
                      let bg = theme.inputBg;
                      let bd = theme.border;
                      if (locked && q.correctIndex !== undefined) {
                        if (isRight) {
                          bg = theme.successBg;
                          bd = theme.success;
                        } else if (isPicked) {
                          bg = theme.dangerBg;
                          bd = theme.danger;
                        }
                      } else if (isPicked) {
                        bg = theme.primarySoft;
                        bd = theme.primary;
                      }
                      return (
                        <Pressable
                          key={oi}
                          disabled={locked}
                          onPress={() => setDailyAns((p) => ({ ...p, [q.id]: oi }))}
                          style={[styles.quizOpt, { backgroundColor: bg, borderColor: bd }]}
                        >
                          <Text style={{ color: theme.text, fontSize: 13, fontWeight: isPicked ? '700' : '500' }}>
                            {String.fromCharCode(65 + oi)}. {opt}
                          </Text>
                        </Pressable>
                      );
                    })}
                    {locked && q.explanationBn ? (
                      <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 6 }}>{q.explanationBn}</Text>
                    ) : null}
                  </View>
                );
              })}

              {!dailyRes && (
                <Pressable
                  onPress={() => void submitDaily()}
                  disabled={submitting}
                  style={[styles.primaryBtn, { backgroundColor: theme.primary, marginBottom: 20 }]}
                >
                  {submitting ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryBtnText}>{tr(lang, 'উত্তর জমা দিন', 'Submit Quiz')}</Text>
                  )}
                </Pressable>
              )}
            </>
          )}
        </>
      )}

      {/* 3. CURRENT AFFAIRS (`highlights` + `questions`) */}
      {subTab === 'ca' && (
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.cardTitle, { color: theme.text, marginBottom: 8 }]}>
            {tr(lang, 'সাম্প্রতিক সাধারণ জ্ঞান (Current Affairs)', 'Daily Current Affairs')}
          </Text>
          {!caPack?.highlights?.length && !caPack?.questions?.length ? (
            <Text style={{ color: theme.textMuted }}>
              {tr(lang, 'আজকের কারেন্ট অ্যাফেয়ার্স পাওয়া যায়নি।', 'No current affairs pack today.')}
            </Text>
          ) : (
            <>
              {(caPack.highlights || []).map((it: any, i: number) => (
                <View key={i} style={[styles.timelineRow, { borderTopColor: theme.border }]}>
                  <CheckCircle2 size={15} color={theme.primary} />
                  <Text style={{ color: theme.textSub, fontSize: 13, flex: 1, lineHeight: 19 }}>
                    {it.titleBn || it.summaryBn || it.title}
                  </Text>
                </View>
              ))}
              {(caPack.questions || []).map((q: any, idx: number) => {
                const picked = caAns[q.id];
                const locked = Boolean(caRes);
                return (
                  <View key={q.id || idx} style={{ marginTop: 14 }}>
                    <Text style={{ color: theme.text, fontWeight: '700', marginBottom: 8, lineHeight: 20 }}>
                      {bnNum(idx + 1, lang)}. {q.questionBn || q.title}
                    </Text>
                    {(q.options || []).map((opt: string, oi: number) => {
                      const isPicked = picked === oi;
                      const isRight = q.correctIndex === oi;
                      let bg = theme.inputBg;
                      let bd = theme.border;
                      if (locked && q.correctIndex !== undefined) {
                        if (isRight) {
                          bg = theme.successBg;
                          bd = theme.success;
                        } else if (isPicked) {
                          bg = theme.dangerBg;
                          bd = theme.danger;
                        }
                      } else if (isPicked) {
                        bg = theme.primarySoft;
                        bd = theme.primary;
                      }
                      return (
                        <Pressable
                          key={oi}
                          disabled={locked}
                          onPress={() => setCaAns((p) => ({ ...p, [q.id]: oi }))}
                          style={[styles.quizOpt, { backgroundColor: bg, borderColor: bd }]}
                        >
                          <Text style={{ color: theme.text, fontSize: 13 }}>{opt}</Text>
                        </Pressable>
                      );
                    })}
                    {locked && q.explanationBn ? (
                      <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>💡 {q.explanationBn}</Text>
                    ) : null}
                  </View>
                );
              })}
              {(caPack.questions || []).length > 0 && !caRes && (
                <Pressable onPress={() => void submitCa()} style={[styles.primaryBtn, { backgroundColor: theme.primary, marginTop: 10 }]}>
                  <Text style={styles.primaryBtnText}>{tr(lang, 'কারেন্ট অ্যাফেয়ার্স জমা দিন', 'Submit Current Affairs')}</Text>
                </Pressable>
              )}
              {caRes && (
                <View style={[styles.scoreBanner, { backgroundColor: theme.successBg }]}>
                  <Trophy size={18} color={theme.success} />
                  <Text style={{ color: theme.success, fontWeight: '900' }}>
                    {tr(lang, `স্কোর: ${caRes.score}/${caRes.totalQuestions}`, `Score: ${caRes.score}/${caRes.totalQuestions}`)}
                  </Text>
                </View>
              )}
            </>
          )}
        </View>
      )}

      {/* 4. LEADERBOARD */}
      {subTab === 'leaderboard' && (
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.cardTitle, { color: theme.text, marginBottom: 10 }]}>
            {tr(lang, 'আজকের লাইভ লিডারবোর্ড', "Today's Live Leaderboard")}
          </Text>
          {lb.leaderboard.length === 0 ? (
            <Text style={{ color: theme.textMuted }}>
              {tr(lang, 'আজ এখনো কেউ কুইজ জমা দেয়নি—প্রথম স্থান নিন!', 'Be the first on today’s leaderboard!')}
            </Text>
          ) : (
            lb.leaderboard.map((row: any, idx: number) => (
              <View key={idx} style={[styles.timelineRow, { borderTopColor: theme.border }]}>
                <Text style={{ color: idx < 3 ? theme.warning : theme.textMuted, fontWeight: '900', width: 28 }}>
                  #{bnNum(row.rank || idx + 1, lang)}
                </Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.text, fontWeight: row.isMe ? '900' : '700' }}>{row.userName}</Text>
                  <Text style={{ color: theme.textMuted, fontSize: 11 }}>{row.accuracyPct}% accuracy</Text>
                </View>
                <Text style={{ color: theme.primary, fontWeight: '900' }}>
                  {bnNum(row.score, lang)}/{bnNum(row.totalQuestions, lang)}
                </Text>
              </View>
            ))
          )}
        </View>
      )}
      </KeyboardSafeScroll>

      <SmartDocumentViewerModal
        doc={pdfDocTarget}
        token={token}
        theme={theme}
        lang={lang}
        onClose={() => setPdfDocTarget(null)}
      />
    </View>
  );
}

/* ───────────────────────── 4. VOICE + TEXT AI MOCK VIVA & AI CAREER MENTOR ───────────────────────── */

const VOICE_RECORDER_HTML = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; font-family: system-ui, sans-serif; }
  body { background: transparent; display: flex; align-items: center; justify-content: center; height: 100vh; }
  button {
    width: 100%; height: 48px; border-radius: 14px; border: none;
    background: #4F46E5; color: #fff; font-size: 14px; font-weight: 800;
    display: flex; align-items: center; justify-content: center; gap: 8px;
  }
  button.rec { background: #DC2626; }
</style>
</head>
<body>
  <button id="micBtn">🎙️ মাইকে ট্যাপ করে ভয়েসে উত্তর বলুন</button>
  <script>
    let recorder = null, stream = null, chunks = [], recording = false;
    const btn = document.getElementById('micBtn');

    async function toggle() {
      if (recording && recorder) {
        recording = false;
        btn.className = '';
        btn.textContent = '⏳ ভয়েস বিশ্লেষণ হচ্ছে…';
        recorder.stop();
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        chunks = [];
        const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm';
        recorder = new MediaRecorder(stream, { mimeType: mime });
        recorder.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };
        recorder.onstop = () => {
          try { stream.getTracks().forEach(t => t.stop()); } catch(e){}
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          const reader = new FileReader();
          reader.onloadend = () => {
            window.ReactNativeWebView.postMessage(JSON.stringify({
              type: 'VOICE_BLOB',
              base64: String(reader.result || ''),
              mimeType: blob.type || 'audio/webm'
            }));
            btn.className = '';
            btn.textContent = '🎙️ মাইকে ট্যাপ করে ভয়েসে উত্তর বলুন';
          };
          reader.readAsDataURL(blob);
        };
        recorder.start();
        recording = true;
        btn.className = 'rec';
        btn.textContent = '⏹ কথা বলা শেষ হলে এখানে চাপুন';
      } catch (err) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'MIC_ERR', message: err && err.message ? err.message : 'mic_denied' }));
      }
    }
    btn.onclick = toggle;
  </script>
</body>
</html>`;

export function MentorScreen({
  token,
  theme,
  lang,
  initialMode = 'mentor',
}: {
  token: string;
  theme: AppTheme;
  lang: Lang;
  initialMode?: 'mentor' | 'viva';
}) {
  const [mode, setMode] = useState<'mentor' | 'viva'>(initialMode);

  // Live AI Mock Viva
  const [vivaTrack, setVivaTrack] = useState<'bcs' | 'bank' | 'ntrca' | 'primary_govt'>('bcs');
  const [vivaSubject, setVivaSubject] = useState('general');
  const [voiceChoice, setVoiceChoice] = useState<'auto' | 'Charon' | 'Kore' | 'Fenrir' | 'Puck' | 'Aoede'>('auto');
  const [vivaSession, setVivaSession] = useState<any>(null);
  const [vivaAudioUrl, setVivaAudioUrl] = useState<string | null>(null);
  const [voiceOn, setVoiceOn] = useState(true);
  const [vivaInput, setVivaInput] = useState('');
  const [vivaBusy, setVivaBusy] = useState(false);

  // Live AI Career Mentor
  const [convId, setConvId] = useState('');
  const [mentorMsgs, setMentorMsgs] = useState<{ role: 'user' | 'assistant'; text: string }[]>([]);
  const [mentorInput, setMentorInput] = useState('');
  const [mentorBusy, setMentorBusy] = useState(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (mode === 'viva' && Platform.OS === 'android') {
      void PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO).catch(() => {});
    }
  }, [mode]);

  const playBoardTts = (text: string, voice = 'Charon', emotion = 'strict') => {
    if (!voiceOn || !text.trim()) return;
    const chosen = voiceChoice === 'auto' ? voice : voiceChoice;
    const url = `${API_URL}/engagement/mock-viva/tts?lang=${lang}&voice=${encodeURIComponent(chosen)}&emotion=${encodeURIComponent(emotion)}&text=${encodeURIComponent(text.slice(0, 560))}&t=${Date.now()}`;
    setVivaAudioUrl(url);
  };

  const { spendCredits: spendVivaCredits } = useCredits();

  const startViva = () => {
    spendVivaCredits(CREDIT_COSTS.MOCK_VIVA, 'AI ভয়েস মক ভাইভা', () => {
      void (async () => {
        if (Platform.OS === 'android') {
          await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO).catch(() => {});
        }
        setVivaBusy(true);
        try {
          const out = await apiFetch<any>('/engagement/mock-viva/start', token, {
            method: 'POST',
            body: JSON.stringify({
              trackKey: vivaTrack,
              subjectKey: vivaSubject,
              voiceName: voiceChoice === 'auto' ? '' : voiceChoice,
            }),
          });
          if (out.ok) {
            setVivaSession(out);
            if (out.questionBn) playBoardTts(out.questionBn, out.boardVoice || 'Charon', out.boardEmotion || 'strict');
          }
        } catch (e) {
          Alert.alert('AI Mock Viva', e instanceof Error ? e.message : 'Could not start viva');
        } finally {
          setVivaBusy(false);
        }
      })();
    });
  };

  const applyVivaResponse = (out: any) => {
    setVivaSession((prev: any) => ({
      ...prev,
      completed: out.completed,
      currentIndex: out.currentIndex,
      questionBn: out.nextQuestionBn,
      avgScore: out.avgScore,
      summaryBn: out.summaryBn,
      transcript: out.transcript,
    }));
    if (out.nextQuestionBn) {
      playBoardTts(out.nextQuestionBn, out.boardVoice || 'Fenrir', out.boardEmotion || 'probing');
    }
  };

  const sendVivaVoice = async (audioBase64: string, mimeType: string) => {
    if (!vivaSession || vivaBusy) return;
    setVivaBusy(true);
    try {
      const out = await apiFetch<any>('/engagement/mock-viva/voice-answer', token, {
        method: 'POST',
        body: JSON.stringify({
          sessionId: vivaSession.sessionId,
          trackKey: vivaSession.trackKey,
          subjectKey: vivaSession.subjectKey || vivaSubject,
          currentIndex: vivaSession.currentIndex,
          questionBn: vivaSession.questionBn,
          transcript: vivaSession.transcript,
          audioBase64,
          mimeType,
          speechLang: lang === 'en' ? 'en-US' : 'bn-BD',
          voiceName: voiceChoice === 'auto' ? '' : voiceChoice,
        }),
      });
      if (out.ok) applyVivaResponse(out);
    } catch (e) {
      Alert.alert(
        tr(lang, 'ভয়েস স্পষ্ট শোনা যায়নি', 'Voice not clear'),
        e instanceof Error ? e.message : tr(lang, 'আবার মাইকে বলুন অথবা নিচে লিখে পাঠান।', 'Try speaking again or type below.')
      );
    } finally {
      setVivaBusy(false);
    }
  };

  const sendVivaText = async () => {
    if (!vivaSession || !vivaInput.trim() || vivaBusy) return;
    const ans = vivaInput.trim();
    setVivaInput('');
    setVivaBusy(true);
    try {
      const out = await apiFetch<any>('/engagement/mock-viva/answer', token, {
        method: 'POST',
        body: JSON.stringify({
          sessionId: vivaSession.sessionId,
          trackKey: vivaSession.trackKey,
          currentIndex: vivaSession.currentIndex,
          questionBn: vivaSession.questionBn,
          answerBn: ans,
          transcript: vivaSession.transcript,
        }),
      });
      if (out.ok) applyVivaResponse(out);
    } catch (e) {
      Alert.alert('AI Mock Viva', e instanceof Error ? e.message : 'Failed to submit answer');
    } finally {
      setVivaBusy(false);
    }
  };

  const sendMentorChat = async (preset?: string) => {
    const q = (preset ?? mentorInput).trim();
    if (!q || mentorBusy) return;
    setMentorInput('');
    setMentorMsgs((p) => [...p, { role: 'user', text: q }]);
    setMentorBusy(true);
    try {
      const res = await apiFetch<{ conversation_id?: string; message?: { content_md?: string } }>('/mentor/chat', token, {
        method: 'POST',
        body: JSON.stringify({ conversation_id: convId || undefined, message: q, mode: 'mentor', stream: false }),
      });
      if (res.conversation_id) setConvId(res.conversation_id);
      const reply = res.message?.content_md || tr(lang, 'উত্তর পাওয়া গেছে।', 'Response received.');
      setMentorMsgs((p) => [...p, { role: 'assistant', text: reply }]);
    } catch (e) {
      setMentorMsgs((p) => [
        ...p,
        { role: 'assistant', text: e instanceof Error ? e.message : tr(lang, 'সংযোগ সমস্যা হয়েছে।', 'Connection error.') },
      ]);
    } finally {
      setMentorBusy(false);
    }
  };

  const tracks = [
    { key: 'bcs' as const, bn: 'বিসিএস ভাইভা বোর্ড (BCS)', en: 'BCS Viva Board' },
    { key: 'bank' as const, bn: 'ব্যাংক ও বাংলাদেশ ব্যাংক', en: 'Bank & BB Viva' },
    { key: 'ntrca' as const, bn: 'এনটিআরসিএ ও শিক্ষক নিবন্ধন', en: 'NTRCA Viva' },
    { key: 'primary_govt' as const, bn: 'প্রাইমারি, মন্ত্রণালয় ও পুলিশ', en: 'Primary & Ministry' },
  ];

  const subjects = [
    { key: 'general', bn: 'সাধারণ ও পূর্ণাঙ্গ বোর্ড', en: 'All-Round Board' },
    { key: 'intro', bn: 'পরিচয় ও ক্যাডার পছন্দ', en: 'Intro & Cadre Choice' },
    { key: 'bangladesh', bn: 'বাংলাদেশ ও সংবিধান', en: 'Bangladesh & Constitution' },
    { key: 'international', bn: 'আন্তর্জাতিক ও সাম্প্রতিক', en: 'International Affairs' },
    { key: 'economics_banking', bn: 'অর্থনীতি ও ব্যাংকিং', en: 'Economics & Banking' },
    { key: 'bangla', bn: 'বাংলা ভাষা ও সাহিত্য', en: 'Bangla Literature' },
    { key: 'english', bn: 'ইংরেজি ও কমিউনিকেশন', en: 'English' },
    { key: 'science_ict', bn: 'বিজ্ঞান ও আইসিটি', en: 'Science & ICT' },
    { key: 'ethics_situational', bn: 'সিচুয়েশনাল ও নৈতিক সিদ্ধান্ত', en: 'Situational' },
  ];

  const voices = [
    { key: 'auto' as const, bn: '৫ জন বোর্ড মেম্বার (অটো)', en: 'Full 5-Voice Board' },
    { key: 'Charon' as const, bn: 'চেয়ারম্যান (গম্ভীর পুরুষ)', en: 'Chairman (Charon)' },
    { key: 'Kore' as const, bn: 'ম্যাডাম (তীক্ষ্ণ নারী)', en: 'Madam (Kore)' },
    { key: 'Fenrir' as const, bn: 'এক্সপার্ট (কঠোর)', en: 'Expert (Fenrir)' },
    { key: 'Puck' as const, bn: 'কাউন্টার মেম্বার', en: 'Counter (Puck)' },
    { key: 'Aoede' as const, bn: 'সিনিয়র মেম্বার', en: 'Senior (Aoede)' },
  ];

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.wrap, { backgroundColor: theme.bg }]}
    >
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 6 }}>
        <Pressable
          onPress={() => setMode('viva')}
          style={[
            styles.subTabBtn,
            { backgroundColor: mode === 'viva' ? theme.primary : theme.card, borderColor: theme.border },
          ]}
        >
          <Mic size={14} color={mode === 'viva' ? '#FFFFFF' : theme.primary} />
          <Text style={{ color: mode === 'viva' ? '#FFFFFF' : theme.text, fontWeight: '800', fontSize: 12 }}>
            {tr(lang, 'AI ভয়েস মক ভাইভা', 'AI Voice Mock Viva')}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setMode('mentor')}
          style={[
            styles.subTabBtn,
            { backgroundColor: mode === 'mentor' ? theme.primary : theme.card, borderColor: theme.border },
          ]}
        >
          <Sparkles size={14} color={mode === 'mentor' ? '#FFFFFF' : theme.primary} />
          <Text style={{ color: mode === 'mentor' ? '#FFFFFF' : theme.text, fontWeight: '800', fontSize: 12 }}>
            {tr(lang, 'AI ক্যারিয়ার মেন্টর', 'AI Career Mentor')}
          </Text>
        </Pressable>
      </View>

      {mode === 'viva' ? (
        <>
          <KeyboardSafeScroll style={{ flex: 1 }} contentContainerStyle={{ padding: 14, paddingBottom: 24 }}>
            <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Text style={[styles.cardTitle, { color: theme.text }]}>
                  {tr(lang, 'ভাইভা বোর্ড, বিষয় ও ভয়েস নির্বাচন', 'Viva Board, Subject & Voice')}
                </Text>
                <Pressable
                  onPress={() => {
                    setVoiceOn((v) => !v);
                    if (voiceOn) setVivaAudioUrl(null);
                  }}
                  style={[styles.followChip, { backgroundColor: theme.primarySoft }]}
                >
                  {voiceOn ? <Volume2 size={15} color={theme.primary} /> : <VolumeX size={15} color={theme.textMuted} />}
                </Pressable>
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                {tracks.map((t) => (
                  <Pressable
                    key={t.key}
                    onPress={() => setVivaTrack(t.key)}
                    style={[styles.chip, { backgroundColor: vivaTrack === t.key ? theme.primary : theme.chipBg }]}
                  >
                    <Text style={{ color: vivaTrack === t.key ? '#FFFFFF' : theme.text, fontSize: 12, fontWeight: '700' }}>
                      {lang === 'en' ? t.en : t.bn}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                {subjects.map((s) => (
                  <Pressable
                    key={s.key}
                    onPress={() => setVivaSubject(s.key)}
                    style={[styles.chip, { backgroundColor: vivaSubject === s.key ? theme.navy : theme.chipBg }]}
                  >
                    <Text style={{ color: vivaSubject === s.key ? '#FFFFFF' : theme.text, fontSize: 12, fontWeight: '700' }}>
                      {lang === 'en' ? s.en : s.bn}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                {voices.map((vc) => (
                  <Pressable
                    key={vc.key}
                    onPress={() => setVoiceChoice(vc.key)}
                    style={[
                      styles.chip,
                      { backgroundColor: voiceChoice === vc.key ? theme.violetBg : theme.chipBg },
                    ]}
                  >
                    <Text
                      style={{
                        color: voiceChoice === vc.key ? theme.violet : theme.textSub,
                        fontSize: 11.5,
                        fontWeight: '800',
                      }}
                    >
                      🔊 {lang === 'en' ? vc.en : vc.bn}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              <Pressable
                onPress={() => void startViva()}
                disabled={vivaBusy}
                style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
              >
                {vivaBusy && !vivaSession ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Mic size={15} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>
                      {tr(lang, 'অডিও মক ভাইভা শুরু করুন', 'Start Audio Mock Viva')}
                    </Text>
                  </>
                )}
              </Pressable>
            </View>

            {vivaSession && (
              <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
                {(vivaSession.transcript || []).map((turn: any, idx: number) => (
                  <View
                    key={idx}
                    style={{
                      marginBottom: 12,
                      paddingBottom: 10,
                      borderBottomWidth: 1,
                      borderBottomColor: theme.border,
                    }}
                  >
                    <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 13 }}>
                      বোর্ড প্রশ্ন {bnNum(idx + 1, lang)}: {turn.questionBn}
                    </Text>
                    <Text style={{ color: theme.text, fontSize: 13.5, marginTop: 4 }}>
                      আপনার উত্তর: {turn.answerBn}
                    </Text>
                    {turn.feedbackBn && (
                      <Text style={{ color: theme.success, fontSize: 12.5, marginTop: 4, fontWeight: '700' }}>
                        বোর্ড মূল্যায়ন ({turn.score}/10): {turn.feedbackBn}
                      </Text>
                    )}
                  </View>
                ))}

                {!vivaSession.completed && vivaSession.questionBn && (
                  <View style={[styles.vivaPromptBox, { backgroundColor: theme.primarySoft }]}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <Text style={{ color: theme.primary, fontSize: 11.5, fontWeight: '900' }}>
                        {tr(lang, `বোর্ড প্রশ্ন ${(vivaSession.currentIndex || 0) + 1} / ৫`, `Board Question ${(vivaSession.currentIndex || 0) + 1} / 5`)}
                      </Text>
                      <Pressable
                        onPress={() =>
                          playBoardTts(
                            vivaSession.questionBn,
                            vivaSession.boardVoice || 'Charon',
                            vivaSession.boardEmotion || 'strict'
                          )
                        }
                      >
                        <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '800' }}>
                          🔊 {tr(lang, 'আবার শুনুন', 'Replay')}
                        </Text>
                      </Pressable>
                    </View>
                    <Text style={{ color: theme.text, fontSize: 15.5, fontWeight: '800', lineHeight: 23 }}>
                      {vivaSession.questionBn}
                    </Text>

                    {/* Real Voice Microphone Recorder Button */}
                    <View style={{ height: 54, marginTop: 14 }}>
                      <WebView
                        originWhitelist={['*']}
                        source={{ baseUrl: 'https://jobmama.pages.dev', html: VOICE_RECORDER_HTML }}
                        style={{ flex: 1, backgroundColor: 'transparent' }}
                        javaScriptEnabled
                        mediaPlaybackRequiresUserAction={false}
                        mediaCapturePermissionGrantType="grant"
                        onMessage={(ev: WebViewMessageEvent): void => {
                          try {
                            const msg = JSON.parse(ev.nativeEvent.data);
                            if (msg.type === 'VOICE_BLOB' && msg.base64) {
                              void sendVivaVoice(msg.base64, msg.mimeType || 'audio/webm');
                            } else if (msg.type === 'MIC_ERR') {
                              Alert.alert(
                                tr(lang, 'মাইক্রোফোন অনুমতি প্রয়োজন', 'Microphone Permission Required'),
                                tr(
                                  lang,
                                  'ভয়েসে উত্তর দিতে অ্যাপের Microphone পারমিশন Allow করুন, অথবা নিচে লিখে উত্তর পাঠান।',
                                  'Allow microphone access or type your answer below.'
                                )
                              );
                            }
                          } catch {
                            /* ignore */
                          }
                        }}
                      />
                    </View>
                  </View>
                )}

                {vivaSession.completed && (
                  <View style={[styles.scoreBanner, { backgroundColor: theme.successBg }]}>
                    <Award size={22} color={theme.success} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: theme.success, fontWeight: '900', fontSize: 16 }}>
                        চূড়ান্ত ভাইভা মার্কশিট: গড় {vivaSession.avgScore} / ১০
                      </Text>
                      {vivaSession.summaryBn ? (
                        <Text style={{ color: theme.textSub, fontSize: 12.5, marginTop: 4, lineHeight: 19 }}>
                          {vivaSession.summaryBn}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                )}
              </View>
            )}
          </KeyboardSafeScroll>

          {/* Hidden Audio Player for Board Voice TTS */}
          {voiceOn && vivaAudioUrl && (
            <View style={{ height: 1, width: 1, opacity: 0, overflow: 'hidden' }}>
              <WebView
                key={vivaAudioUrl}
                originWhitelist={['*']}
                source={{
                  baseUrl: 'https://jobmama.pages.dev',
                  html: `<html><body><audio autoplay src="${vivaAudioUrl}"></audio></body></html>`,
                }}
                mediaPlaybackRequiresUserAction={false}
                allowsInlineMediaPlayback
              />
            </View>
          )}

          {vivaSession && !vivaSession.completed && (
            <View style={[styles.chatBar, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
              <TextInput
                value={vivaInput}
                onChangeText={setVivaInput}
                placeholder={tr(lang, 'অথবা এখানে লিখে উত্তর পাঠান…', 'Or type your viva answer here…')}
                placeholderTextColor={theme.textMuted}
                style={[styles.chatInput, { backgroundColor: theme.inputBg, color: theme.text, borderColor: theme.border }]}
              />
              <Pressable
                onPress={() => void sendVivaText()}
                disabled={vivaBusy}
                style={[styles.sendBtn, { backgroundColor: theme.primary }]}
              >
                {vivaBusy ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Send size={16} color="#FFFFFF" />}
              </Pressable>
            </View>
          )}
        </>
      ) : (
        <>
          <KeyboardSafeScroll style={{ flex: 1 }} contentContainerStyle={{ padding: 14, gap: 10 }}>
            {mentorMsgs.length === 0 && (
              <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <Text style={[styles.cardTitle, { color: theme.text, marginBottom: 6 }]}>
                  {tr(lang, 'JobMama AI ক্যারিয়ার মেন্টর', 'JobMama AI Career Mentor')}
                </Text>
                <Text style={{ color: theme.textMuted, fontSize: 13, lineHeight: 19, marginBottom: 12 }}>
                  {tr(
                    lang,
                    'বিসিএস, ব্যাংক, প্রাইমারি প্রস্তুতি, সিভি তৈরি কিংবা গণিত/ইংরেজির যেকোনো প্রশ্ন জিজ্ঞেস করুন।',
                    'Ask anything about BCS, Bank prep, study routines, math shortcuts, or CV writing.'
                  )}
                </Text>
                {[
                  '৪৭তম বিসিএস প্রিলির ৯০ দিনের রুটিন তৈরি করে দাও',
                  'ব্যাংক জবের জন্য ইংরেজি ও গণিত কীভাবে শুরু করব?',
                  'সরকারি ও বেসরকারি চাকরির জন্য প্রফেশনাল সিভি টিপস দাও',
                ].map((q) => (
                  <Pressable
                    key={q}
                    onPress={() => void sendMentorChat(q)}
                    style={[styles.quizOpt, { backgroundColor: theme.primarySoft, borderColor: theme.border }]}
                  >
                    <Text style={{ color: theme.primary, fontSize: 13, fontWeight: '700' }}>✦ {q}</Text>
                  </Pressable>
                ))}
              </View>
            )}

            {mentorMsgs.map((m, i) => (
              <View
                key={i}
                style={[
                  styles.msgBubble,
                  m.role === 'user'
                    ? { alignSelf: 'flex-end', backgroundColor: theme.primary }
                    : { alignSelf: 'flex-start', backgroundColor: theme.card, borderColor: theme.border, borderWidth: 1 },
                ]}
              >
                <Text style={{ color: m.role === 'user' ? '#FFFFFF' : theme.text, fontSize: 14, lineHeight: 21 }}>
                  {m.text}
                </Text>
              </View>
            ))}
            {mentorBusy && <ActivityIndicator size="small" color={theme.primary} />}
          </KeyboardSafeScroll>

          <View style={[styles.chatBar, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
            <TextInput
              value={mentorInput}
              onChangeText={setMentorInput}
              placeholder={tr(lang, 'যেকোনো প্রশ্ন লিখুন…', 'Ask Career Mentor anything…')}
              placeholderTextColor={theme.textMuted}
              style={[styles.chatInput, { backgroundColor: theme.inputBg, color: theme.text, borderColor: theme.border }]}
            />
            <Pressable
              onPress={() => void sendMentorChat()}
              disabled={mentorBusy}
              style={[styles.sendBtn, { backgroundColor: theme.primary }]}
            >
              <Send size={16} color="#FFFFFF" />
            </Pressable>
          </View>
        </>
      )}
    </KeyboardAvoidingView>
  );
}

/* ───────────────────────── 5. PASSWORD VAULT ───────────────────────── */

export type VaultItem = { id: string; label: string; portal: string; user?: string; secret?: string };

export function VaultScreen({
  items,
  onSaveItems,
  theme,
  lang,
}: {
  items: VaultItem[];
  onSaveItems: (next: VaultItem[]) => Promise<void>;
  theme: AppTheme;
  lang: Lang;
}) {
  const [label, setLabel] = useState('');
  const [portal, setPortal] = useState('');
  const [user, setUser] = useState('');
  const [secret, setSecret] = useState('');
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});

  const add = async () => {
    if (!label.trim() || !user.trim() || !secret.trim()) return;
    const next: VaultItem[] = [
      {
        id: `${Date.now()}`,
        label: label.trim(),
        portal: portal.trim() || 'https://teletalk.com.bd',
        user: user.trim(),
        secret: secret.trim(),
      },
      ...items,
    ];
    await onSaveItems(next);
    setLabel('');
    setPortal('');
    setUser('');
    setSecret('');
  };

  return (
    <ScrollView style={[styles.wrap, { backgroundColor: theme.bg }]} contentContainerStyle={styles.scroll}>
      <View style={styles.bannerCard}>
        <View style={styles.bannerIconRow}>
          <Lock size={17} color="#A5F3FC" />
          <Text style={styles.bannerTag}>{tr(lang, 'অ্যাকাউন্ট ক্রেডেনশিয়াল ভল্ট', 'Credential Vault')}</Text>
        </View>
        <Text style={styles.bannerTitle}>{tr(lang, 'পাসওয়ার্ড ভল্ট', 'Password Vault')}</Text>
        <Text style={styles.bannerSub}>
          {tr(lang, 'টেলিটক, বিসিএস ও ব্যাংক আবেদনের User ID ও Password সংরক্ষণ করুন।', 'Keep Teletalk, BCS & Bank User IDs safe.')}
        </Text>
      </View>

      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <TextInput
          value={label}
          onChangeText={setLabel}
          placeholder={tr(lang, 'পরীক্ষা বা প্রতিষ্ঠানের নাম (যেমন: ৪৭তম বিসিএস)', 'Portal Label (e.g. 47th BCS)')}
          placeholderTextColor={theme.textMuted}
          style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
        />
        <TextInput
          value={portal}
          onChangeText={setPortal}
          placeholder="https://bpsc.teletalk.com.bd"
          placeholderTextColor={theme.textMuted}
          style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
        />
        <TextInput
          value={user}
          onChangeText={setUser}
          placeholder="User ID"
          placeholderTextColor={theme.textMuted}
          style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
        />
        <TextInput
          value={secret}
          onChangeText={setSecret}
          secureTextEntry
          placeholder="Password"
          placeholderTextColor={theme.textMuted}
          style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
        />
        <Pressable onPress={() => void add()} style={[styles.primaryBtn, { backgroundColor: theme.primary }]}>
          <Plus size={16} color="#FFFFFF" />
          <Text style={styles.primaryBtnText}>{tr(lang, 'ভল্টে সংরক্ষণ করুন', 'Save Credential')}</Text>
        </Pressable>
      </View>

      {items.map((it) => {
        const show = Boolean(revealed[it.id]);
        return (
          <View key={it.id} style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.cardTitle, { color: theme.text }]}>{it.label}</Text>
            <Text style={[styles.cardMeta, { color: theme.primary }]}>{it.portal}</Text>
            {it.user ? (
              <Text style={{ color: theme.textSub, fontSize: 13, marginTop: 6 }}>
                ID: {it.user} · Pass: {show ? it.secret : '••••••••'}
              </Text>
            ) : (
              <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 6 }}>
                {tr(lang, 'ওয়েবসাইট থেকে এনক্রিপ্ট করা রেকর্ড', 'Encrypted web vault record')}
              </Text>
            )}
            <View style={styles.rowBtns}>
              {it.secret ? (
                <Pressable
                  onPress={() => setRevealed((p) => ({ ...p, [it.id]: !p[it.id] }))}
                  style={[styles.outlineBtn, { borderColor: theme.border }]}
                >
                  {show ? <EyeOff size={14} color={theme.text} /> : <Eye size={14} color={theme.text} />}
                  <Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>
                    {show ? tr(lang, 'লুকান', 'Hide') : tr(lang, 'দেখুন', 'Show')}
                  </Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => void onSaveItems(items.filter((x) => x.id !== it.id))}
                style={[styles.outlineBtn, { borderColor: theme.danger }]}
              >
                <Trash2 size={14} color={theme.danger} />
                <Text style={{ color: theme.danger, fontWeight: '700', fontSize: 12 }}>
                  {tr(lang, 'মুছুন', 'Delete')}
                </Text>
              </Pressable>
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

/* ───────────────────────── 6. ADMIN DASHBOARD & SOURCE MONITOR ───────────────────────── */

export function AdminScreen({ token, theme, lang }: { token: string; theme: AppTheme; lang: Lang }) {
  const [dash, setDash] = useState<any>(null);
  const [monitor, setMonitor] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [d, m] = await Promise.all([
        apiFetch<any>('/admin/dashboard', token).catch(() => null),
        apiFetch<any>('/admin/monitor', token).catch(() => null),
      ]);
      setDash(d);
      setMonitor(m);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <ScrollView style={[styles.wrap, { backgroundColor: theme.bg }]} contentContainerStyle={styles.scroll}>
      <View style={styles.bannerCard}>
        <View style={styles.bannerIconRow}>
          <Activity size={17} color="#A5F3FC" />
          <Text style={styles.bannerTag}>Allowlisted Admin Only</Text>
        </View>
        <Text style={styles.bannerTitle}>{tr(lang, 'অ্যাডমিন ড্যাশবোর্ড ও সোর্স মনিটর', 'Admin & Source Monitor')}</Text>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={theme.primary} />
      ) : !dash && !monitor ? (
        <View style={[styles.card, { backgroundColor: theme.dangerBg, borderColor: theme.danger }]}>
          <Text style={{ color: theme.danger, fontWeight: '700' }}>
            {tr(lang, 'অ্যাডমিন ডেটা লোড করা যায়নি।', 'Admin data unavailable.')}
          </Text>
        </View>
      ) : (
        <>
          {dash && (
            <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={[styles.cardTitle, { color: theme.text }]}>{tr(lang, 'প্ল্যাটফর্ম পরিসংখ্যান', 'Platform Metrics')}</Text>
                <Pressable onPress={() => void load()}>
                  <RefreshCw size={16} color={theme.primary} />
                </Pressable>
              </View>
              <Text style={{ color: theme.textSub, marginTop: 8 }}>
                {tr(lang, 'মোট অ্যাকাউন্ট:', 'Total Accounts:')} {bnNum(dash.accounts?.lifetime || 0, lang)}
              </Text>
              <Text style={{ color: theme.textSub, marginTop: 4 }}>
                {tr(lang, 'আজকের ভিজিটর:', "Today's Visitors:")} {bnNum(dash.site_visitors?.today || 0, lang)}
              </Text>
            </View>
          )}
          {monitor?.sources && (
            <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <Text style={[styles.cardTitle, { color: theme.text, marginBottom: 8 }]}>
                {tr(lang, 'সোর্স কালেক্টর স্ট্যাটাস', 'Source Collector Status')} ({bnNum(monitor.sources.length, lang)})
              </Text>
              {monitor.sources.slice(0, 15).map((src: any, i: number) => (
                <View key={i} style={[styles.timelineRow, { borderTopColor: theme.border }]}>
                  <Text style={{ color: theme.text, fontSize: 13, flex: 1 }} numberOfLines={1}>
                    {src.name || src.source_key}
                  </Text>
                  <Text style={{ color: src.enabled ? theme.success : theme.textMuted, fontSize: 12, fontWeight: '700' }}>
                    {src.enabled ? 'Active' : 'Paused'}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  scroll: { padding: 14, paddingBottom: 32 },
  bannerCard: { backgroundColor: '#2E2A85', borderRadius: 20, padding: 18, marginBottom: 14 },
  bannerIconRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  bannerTag: { color: '#A5F3FC', fontSize: 11, fontWeight: '800' },
  bannerTitle: { color: '#FFFFFF', fontSize: 19, fontWeight: '900' },
  bannerSub: { color: '#C7D2FE', fontSize: 13, marginTop: 4, lineHeight: 19 },

  card: { borderRadius: 18, padding: 15, borderWidth: 1, marginBottom: 12 },
  emptyCard: { borderRadius: 18, padding: 28, borderWidth: 1, alignItems: 'center' },
  iconSquare: { width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 15, fontWeight: '800', lineHeight: 21 },
  cardMeta: { fontSize: 12, marginTop: 3 },

  rowBtns: { flexDirection: 'row', gap: 10, marginTop: 12 },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 7,
    borderRadius: 13,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13.5, flexShrink: 1, textAlign: 'center' },
  outlineBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    borderRadius: 13,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineBtnText: { fontWeight: '700', fontSize: 13, flexShrink: 1, textAlign: 'center' },

  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  modalTitle: { fontSize: 15, fontWeight: '800', flex: 1, marginRight: 10 },
  closeChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 16 },

  followChip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 14 },
  timelineRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderTopWidth: 1, marginTop: 6 },

  subTabBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    borderRadius: 13,
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 18, marginRight: 8 },
  topicScopePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 8,
  },
  quizOpt: { borderRadius: 12, borderWidth: 1, padding: 12, marginBottom: 8 },
  scoreBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, padding: 12, marginTop: 10 },
  vivaPromptBox: { borderRadius: 14, padding: 14, marginTop: 6 },

  msgBubble: { maxWidth: '86%', borderRadius: 16, padding: 13 },
  chatBar: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderTopWidth: 1 },
  chatInput: { flex: 1, borderRadius: 13, borderWidth: 1, paddingHorizontal: 13, paddingVertical: 10, fontSize: 14 },
  sendBtn: { width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  input: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 13, paddingVertical: 10, fontSize: 14, marginBottom: 10 },
});
