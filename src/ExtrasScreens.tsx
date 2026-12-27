import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import {
  Activity,
  Award,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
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
import { API_URL, apiFetch, bnNum } from './api';
import { tr, type AppTheme, type Lang } from './theme';

/* ───────────────────────── 1. NEWSPAPER LIBRARY ───────────────────────── */

type EditionItem = {
  id: string | number;
  newspaper_name?: string;
  newspaper_name_bn?: string;
  source_name?: string;
  source_url?: string;
  pdf_url?: string;
  file_url?: string;
  edition_date?: string;
  title?: string;
  category?: string;
};

export function NewspapersScreen({ token, theme, lang }: { token: string; theme: AppTheme; lang: Lang }) {
  const insets = useSafeAreaInsets();
  const [editions, setEditions] = useState<EditionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [readerUrl, setReaderUrl] = useState<string | null>(null);
  const [readerTitle, setReaderTitle] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ editions?: EditionItem[]; items?: EditionItem[] }>('/newspaper/editions', token);
      const list = Array.isArray(res.editions) ? res.editions : Array.isArray(res.items) ? res.items : [];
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

  const resolveReaderUrl = (ed: EditionItem) => {
    const raw = ed.pdf_url || ed.file_url || ed.source_url || '';
    if (!raw) return '';
    if (raw.startsWith('/')) return `${API_URL}${raw}`;
    return raw;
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
            <Text style={styles.bannerTag}>{tr(lang, 'দৈনিক পত্রিকা আর্কাইভ', 'Daily Newspaper Library')}</Text>
          </View>
          <Text style={styles.bannerTitle}>{tr(lang, 'আজকের সব জাতীয় দৈনিক পত্রিকা', "Today's National Newspapers")}</Text>
          <Text style={styles.bannerSub}>
            {tr(
              lang,
              'প্রথম আলো, ডেইলি স্টারসহ সব পত্রিকা দুই আঙুলে জুম করে পরিষ্কারভাবে পড়ুন।',
              'Pinch to zoom and read high-clarity daily editions.'
            )}
          </Text>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: 32 }} />
        ) : editions.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Newspaper size={28} color={theme.textMuted} />
            <Text style={{ color: theme.textMuted, marginTop: 8, fontWeight: '600' }}>
              {tr(lang, 'আজকের পত্রিকা এখনো যুক্ত হয়নি।', 'No newspaper editions available right now.')}
            </Text>
          </View>
        ) : (
          editions.map((ed, idx) => {
            const name = ed.newspaper_name_bn || ed.newspaper_name || ed.source_name || ed.title || 'Newspaper';
            const target = resolveReaderUrl(ed);
            const viewerHref =
              target.toLowerCase().endsWith('.pdf') || target.includes('/document-file')
                ? `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(target)}`
                : target;
            return (
              <View key={`${ed.id}-${idx}`} style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={[styles.iconSquare, { backgroundColor: theme.skyBg }]}>
                    <Newspaper size={20} color={theme.sky} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitle, { color: theme.text }]}>{name}</Text>
                    <Text style={[styles.cardMeta, { color: theme.textMuted }]}>
                      {ed.edition_date || tr(lang, 'আজকের সংস্করণ', "Today's Edition")}
                      {ed.category ? ` · ${ed.category}` : ''}
                    </Text>
                  </View>
                </View>
                {Boolean(target) && (
                  <View style={styles.rowBtns}>
                    <Pressable
                      onPress={() => {
                        setReaderTitle(name);
                        setReaderUrl(viewerHref);
                      }}
                      style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
                    >
                      <BookOpen size={15} color="#FFFFFF" />
                      <Text style={styles.primaryBtnText}>{tr(lang, 'পত্রিকা পড়ুন', 'Read Paper')}</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => void Linking.openURL(target)}
                      style={[styles.outlineBtn, { borderColor: theme.border, backgroundColor: theme.cardAlt }]}
                    >
                      <ExternalLink size={14} color={theme.textSub} />
                      <Text style={[styles.outlineBtnText, { color: theme.textSub }]}>
                        {tr(lang, 'মূল ফাইল', 'Direct')}
                      </Text>
                    </Pressable>
                  </View>
                )}
              </View>
            );
          })
        )}
      </ScrollView>

      <Modal visible={Boolean(readerUrl)} animationType="slide" onRequestClose={() => setReaderUrl(null)}>
        <View style={{ flex: 1, backgroundColor: theme.bg, paddingTop: Math.max(insets.top, 28) }}>
          <View style={[styles.modalHeader, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]} numberOfLines={1}>
              {readerTitle}
            </Text>
            <Pressable
              onPress={() => setReaderUrl(null)}
              style={[styles.closeChip, { backgroundColor: theme.chipBg }]}
            >
              <X size={16} color={theme.text} />
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>
                {tr(lang, 'ফিরে যান', 'Back')}
              </Text>
            </Pressable>
          </View>
          {readerUrl && (
            <WebView
              source={{ uri: readerUrl }}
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
        apiFetch<{ exams?: ExamEvent[]; events?: ExamEvent[] }>('/exam-calendar', token),
        apiFetch<{ examIds?: string[]; follows?: string[] }>('/me/exam-follows', token).catch(() => ({ examIds: [] })),
      ]);
      setEvents(Array.isArray(cal.exams) ? cal.exams : Array.isArray((cal as any).events) ? (cal as any).events : []);
      setFollows(Array.isArray(fol.examIds) ? fol.examIds : Array.isArray((fol as any).follows) ? (fol as any).follows : []);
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

/* ───────────────────────── 3. DAILY QUIZ, TOPIC QUIZ, CA & LEADERBOARD ───────────────────────── */

export function QuizScreen({
  token,
  userName,
  theme,
  lang,
}: {
  token: string;
  userName: string;
  theme: AppTheme;
  lang: Lang;
}) {
  const [subTab, setSubTab] = useState<'daily' | 'topic' | 'ca' | 'leaderboard'>('daily');

  // Live Daily Quiz (`/engagement/daily-quiz`)
  const [daily, setDaily] = useState<any>(null);
  const [dailyAns, setDailyAns] = useState<Record<string, number>>({});
  const [dailyRes, setDailyRes] = useState<any>(null);
  const [dailyLoading, setDailyLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Leaderboard (`/engagement/daily-quiz/leaderboard`)
  const [lb, setLb] = useState<{ leaderboard: any[]; myRank: number | null; totalParticipants: number }>({
    leaderboard: [],
    myRank: null,
    totalParticipants: 0,
  });

  // Current Affairs (`/engagement/current-affairs`)
  const [caPack, setCaPack] = useState<any>(null);
  const [caAns, setCaAns] = useState<Record<string, number>>({});
  const [caRes, setCaRes] = useState<any>(null);

  // Topic Model Test (`/academy/quiz`)
  const [examId, setExamId] = useState('exam_bcs');
  const [qCount, setQCount] = useState(10);
  const [topicQs, setTopicQs] = useState<any[]>([]);
  const [topicAns, setTopicAns] = useState<Record<number, number>>({});
  const [topicDone, setTopicDone] = useState(false);
  const [topicBusy, setTopicBusy] = useState(false);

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
      }
      if (lbData) {
        setLb({
          leaderboard: Array.isArray(lbData.leaderboard) ? lbData.leaderboard : [],
          myRank: lbData.myRank ?? null,
          totalParticipants: lbData.totalParticipants || 0,
        });
      }
      if (caData) setCaPack(caData);
    } finally {
      setDailyLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadDailyAndLb();
  }, [loadDailyAndLb]);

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

  const startTopicTest = async () => {
    setTopicBusy(true);
    setTopicDone(false);
    setTopicAns({});
    try {
      const res = await apiFetch<{ questions?: any[] }>('/academy/quiz', token, {
        method: 'POST',
        body: JSON.stringify({ action: 'start', exam: examId, count: qCount, level: 'mixed', mode: 'random', practice: true }),
      });
      setTopicQs(Array.isArray(res.questions) ? res.questions : []);
    } catch (e) {
      Alert.alert(tr(lang, 'মডেল টেস্ট', 'Model Test'), e instanceof Error ? e.message : '');
    } finally {
      setTopicBusy(false);
    }
  };

  const exams = [
    { id: 'exam_bcs', bn: 'বিসিএস প্রিলি', en: 'BCS Prelim' },
    { id: 'exam_bank', bn: 'ব্যাংক জব', en: 'Bank Job' },
    { id: 'exam_primary', bn: 'প্রাইমারি শিক্ষক', en: 'Primary' },
    { id: 'exam_ntrca', bn: 'এনটিআরসিএ', en: 'NTRCA' },
    { id: 'medical_nursing', bn: 'মেডিকেল ও নার্সিং', en: 'Medical' },
    { id: 'university_admission', bn: 'বিশ্ববিদ্যালয় ভর্তি', en: 'Admission' },
  ];

  return (
    <ScrollView style={[styles.wrap, { backgroundColor: theme.bg }]} contentContainerStyle={styles.scroll}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
        {([
          ['daily', 'আজকের কুইজ', 'Daily Quiz'],
          ['topic', 'মডেল টেস্ট', 'Model Test'],
          ['ca', 'কারেন্ট অ্যাফেয়ার্স', 'Current Affairs'],
          ['leaderboard', 'লিডারবোর্ড', 'Leaderboard'],
        ] as const).map(([id, bn, en]) => {
          const active = subTab === id;
          return (
            <Pressable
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
              <Text style={{ color: active ? '#FFFFFF' : theme.text, fontWeight: '800', fontSize: 12 }}>
                {lang === 'en' ? en : bn}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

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

      {subTab === 'topic' && (
        <>
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.cardTitle, { color: theme.text }]}>
              {tr(lang, 'পরীক্ষা ভিত্তিক মডেল টেস্ট', 'Exam-Wise Model Test')}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 10 }}>
              {exams.map((ex) => {
                const active = examId === ex.id;
                return (
                  <Pressable
                    key={ex.id}
                    onPress={() => setExamId(ex.id)}
                    style={[styles.chip, { backgroundColor: active ? theme.primary : theme.chipBg }]}
                  >
                    <Text style={{ color: active ? '#FFFFFF' : theme.text, fontWeight: '700', fontSize: 12 }}>
                      {lang === 'en' ? ex.en : ex.bn}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
              {[10, 20, 30, 50].map((c) => (
                <Pressable
                  key={c}
                  onPress={() => setQCount(c)}
                  style={[styles.chip, { backgroundColor: qCount === c ? theme.navy : theme.chipBg }]}
                >
                  <Text style={{ color: qCount === c ? '#FFFFFF' : theme.text, fontWeight: '700', fontSize: 12 }}>
                    {bnNum(c, lang)} {tr(lang, 'প্রশ্ন', 'Q')}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Pressable
              onPress={() => void startTopicTest()}
              disabled={topicBusy}
              style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
            >
              {topicBusy ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>{tr(lang, 'পরীক্ষা শুরু করুন', 'Start Exam')}</Text>
              )}
            </Pressable>
          </View>

          {topicDone && (
            <View style={[styles.scoreBanner, { backgroundColor: theme.successBg, marginBottom: 12 }]}>
              <Award size={18} color={theme.success} />
              <Text style={{ color: theme.success, fontWeight: '900', fontSize: 15 }}>
                {tr(lang, 'সঠিক উত্তর:', 'Correct:')}{' '}
                {bnNum(topicQs.filter((q, i) => topicAns[i] === q.correct).length, lang)} / {bnNum(topicQs.length, lang)}
              </Text>
            </View>
          )}

          {topicQs.map((q, idx) => {
            const picked = topicAns[idx];
            return (
              <View key={`${q.id}-${idx}`} style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <Text style={[styles.cardTitle, { color: theme.text, marginBottom: 10 }]}>
                  {bnNum(idx + 1, lang)}. {q.title}
                </Text>
                {(q.options || []).map((opt: string, oi: number) => {
                  const isPicked = picked === oi;
                  const isRight = q.correct === oi;
                  let bg = theme.inputBg;
                  let bd = theme.border;
                  if (topicDone) {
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
                      disabled={topicDone}
                      onPress={() => setTopicAns((p) => ({ ...p, [idx]: oi }))}
                      style={[styles.quizOpt, { backgroundColor: bg, borderColor: bd }]}
                    >
                      <Text style={{ color: theme.text, fontSize: 13 }}>{opt}</Text>
                    </Pressable>
                  );
                })}
                {topicDone && q.explanation ? (
                  <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 6 }}>{q.explanation}</Text>
                ) : null}
              </View>
            );
          })}

          {topicQs.length > 0 && !topicDone && (
            <Pressable
              onPress={() => setTopicDone(true)}
              style={[styles.primaryBtn, { backgroundColor: theme.success, marginBottom: 20 }]}
            >
              <Text style={styles.primaryBtnText}>{tr(lang, 'ফলাফল দেখুন', 'Finish & View Score')}</Text>
            </Pressable>
          )}
        </>
      )}

      {subTab === 'ca' && (
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.cardTitle, { color: theme.text, marginBottom: 8 }]}>
            {tr(lang, 'সাম্প্রতিক সাধারণ জ্ঞান (Current Affairs)', 'Daily Current Affairs')}
          </Text>
          {!caPack?.items?.length && !caPack?.questions?.length ? (
            <Text style={{ color: theme.textMuted }}>{tr(lang, 'আজকের কারেন্ট অ্যাফেয়ার্স পাওয়া যায়নি।', 'No current affairs pack today.')}</Text>
          ) : (
            <>
              {(caPack.items || caPack.summaries || []).map((it: any, i: number) => (
                <View key={i} style={[styles.timelineRow, { borderTopColor: theme.border }]}>
                  <CheckCircle2 size={15} color={theme.primary} />
                  <Text style={{ color: theme.textSub, fontSize: 13, flex: 1, lineHeight: 19 }}>
                    {it.titleBn || it.summaryBn || it.title}
                  </Text>
                </View>
              ))}
              {(caPack.questions || []).map((q: any, idx: number) => (
                <View key={q.id || idx} style={{ marginTop: 12 }}>
                  <Text style={{ color: theme.text, fontWeight: '700', marginBottom: 6 }}>
                    {bnNum(idx + 1, lang)}. {q.questionBn || q.title}
                  </Text>
                  {(q.options || []).map((opt: string, oi: number) => (
                    <Pressable
                      key={oi}
                      onPress={() => setCaAns((p) => ({ ...p, [q.id]: oi }))}
                      style={[
                        styles.quizOpt,
                        {
                          backgroundColor: caAns[q.id] === oi ? theme.primarySoft : theme.inputBg,
                          borderColor: caAns[q.id] === oi ? theme.primary : theme.border,
                        },
                      ]}
                    >
                      <Text style={{ color: theme.text, fontSize: 13 }}>{opt}</Text>
                    </Pressable>
                  ))}
                </View>
              ))}
              {(caPack.questions || []).length > 0 && !caRes && (
                <Pressable onPress={() => void submitCa()} style={[styles.primaryBtn, { backgroundColor: theme.primary, marginTop: 8 }]}>
                  <Text style={styles.primaryBtnText}>{tr(lang, 'জমা দিন', 'Submit')}</Text>
                </Pressable>
              )}
              {caRes && (
                <Text style={{ color: theme.success, fontWeight: '800', marginTop: 10 }}>
                  {tr(lang, `স্কোর: ${caRes.score}/${caRes.totalQuestions}`, `Score: ${caRes.score}/${caRes.totalQuestions}`)}
                </Text>
              )}
            </>
          )}
        </View>
      )}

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
    </ScrollView>
  );
}

/* ───────────────────────── 4. LIVE AI MOCK VIVA & AI CAREER MENTOR ───────────────────────── */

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

  // Live AI Mock Viva (`/engagement/mock-viva/start` & `/engagement/mock-viva/answer`)
  const [vivaTrack, setVivaTrack] = useState<'bcs' | 'bank' | 'ntrca' | 'primary_govt'>('bcs');
  const [vivaSubject, setVivaSubject] = useState('general');
  const [vivaSession, setVivaSession] = useState<any>(null);
  const [vivaAudioUrl, setVivaAudioUrl] = useState<string | null>(null);
  const [voiceOn, setVoiceOn] = useState(true);
  const [vivaInput, setVivaInput] = useState('');
  const [vivaBusy, setVivaBusy] = useState(false);

  // Live AI Career Mentor (`/mentor/chat`)
  const [convId, setConvId] = useState('');
  const [mentorMsgs, setMentorMsgs] = useState<{ role: 'user' | 'assistant'; text: string }[]>([]);
  const [mentorInput, setMentorInput] = useState('');
  const [mentorBusy, setMentorBusy] = useState(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const playBoardTts = (text: string, voice = 'Charon', emotion = 'strict') => {
    if (!voiceOn || !text.trim()) return;
    const url = `${API_URL}/engagement/mock-viva/tts?lang=${lang}&voice=${encodeURIComponent(voice)}&emotion=${encodeURIComponent(emotion)}&text=${encodeURIComponent(text.slice(0, 520))}`;
    setVivaAudioUrl(url);
  };

  const startViva = async () => {
    setVivaBusy(true);
    try {
      const out = await apiFetch<any>('/engagement/mock-viva/start', token, {
        method: 'POST',
        body: JSON.stringify({ trackKey: vivaTrack, subjectKey: vivaSubject }),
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
  };

  const sendVivaAnswer = async () => {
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
      if (out.ok) {
        setVivaSession({
          ...vivaSession,
          completed: out.completed,
          currentIndex: out.currentIndex,
          questionBn: out.nextQuestionBn,
          avgScore: out.avgScore,
          summaryBn: out.summaryBn,
          transcript: out.transcript,
        });
        if (out.nextQuestionBn) {
          playBoardTts(out.nextQuestionBn, out.boardVoice || 'Fenrir', out.boardEmotion || 'probing');
        }
      }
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
    { key: 'bcs' as const, bn: 'বিসিএস ভাইভা বোর্ড', en: 'BCS Board' },
    { key: 'bank' as const, bn: 'ব্যাংক নিয়োগ ভাইভা', en: 'Bank Viva' },
    { key: 'ntrca' as const, bn: 'এনটিআরসিএ ভাইভা', en: 'NTRCA Viva' },
    { key: 'primary_govt' as const, bn: 'প্রাইমারি ও সরকারি', en: 'Primary & Govt' },
  ];

  const subjects = [
    { key: 'general', bn: 'পূর্ণাঙ্গ বোর্ড', en: 'Full Board' },
    { key: 'bangladesh', bn: 'বাংলাদেশ ও সংবিধান', en: 'Bangladesh' },
    { key: 'international', bn: 'আন্তর্জাতিক ও সাম্প্রতিক', en: 'International' },
    { key: 'economics_banking', bn: 'অর্থনীতি ও ব্যাংকিং', en: 'Banking' },
    { key: 'ethics_situational', bn: 'সিচুয়েশনাল প্রশ্ন', en: 'Situational' },
  ];

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.wrap, { backgroundColor: theme.bg }]}
    >
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 8 }}>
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
        <Pressable
          onPress={() => setMode('viva')}
          style={[
            styles.subTabBtn,
            { backgroundColor: mode === 'viva' ? theme.primary : theme.card, borderColor: theme.border },
          ]}
        >
          <Mic size={14} color={mode === 'viva' ? '#FFFFFF' : theme.primary} />
          <Text style={{ color: mode === 'viva' ? '#FFFFFF' : theme.text, fontWeight: '800', fontSize: 12 }}>
            {tr(lang, 'AI মক ভাইভা বোর্ড', 'AI Mock Viva')}
          </Text>
        </Pressable>
      </View>

      {mode === 'viva' ? (
        <>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 14 }}>
            <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Text style={[styles.cardTitle, { color: theme.text }]}>
                  {tr(lang, 'ভাইভা ক্যাডার ও বিষয় নির্বাচন', 'Select Viva Board & Topic')}
                </Text>
                <Pressable
                  onPress={() => {
                    setVoiceOn((v) => !v);
                    if (voiceOn) setVivaAudioUrl(null);
                  }}
                  style={[styles.followChip, { backgroundColor: theme.primarySoft }]}
                >
                  {voiceOn ? <Volume2 size={14} color={theme.primary} /> : <VolumeX size={14} color={theme.textMuted} />}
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
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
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
              <Pressable onPress={() => void startViva()} disabled={vivaBusy} style={[styles.primaryBtn, { backgroundColor: theme.primary }]}>
                <Mic size={15} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>{tr(lang, 'নতুন ভাইভা বোর্ড শুরু করুন', 'Start New Viva Session')}</Text>
              </Pressable>
            </View>

            {vivaSession && (
              <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
                {(vivaSession.transcript || []).map((turn: any, idx: number) => (
                  <View key={idx} style={{ marginBottom: 12 }}>
                    <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 13 }}>
                      বোর্ড প্রশ্ন {bnNum(idx + 1, lang)}: {turn.questionBn}
                    </Text>
                    <Text style={{ color: theme.text, fontSize: 13, marginTop: 4 }}>উত্তর: {turn.answerBn}</Text>
                    {turn.feedbackBn && (
                      <Text style={{ color: theme.success, fontSize: 12, marginTop: 3 }}>
                        মূল্যায়ন ({turn.score}/10): {turn.feedbackBn}
                      </Text>
                    )}
                  </View>
                ))}

                {!vivaSession.completed && vivaSession.questionBn && (
                  <View style={[styles.vivaPromptBox, { backgroundColor: theme.primarySoft }]}>
                    <Text style={{ color: theme.primary, fontSize: 11, fontWeight: '800', marginBottom: 4 }}>
                      {tr(lang, 'ভাইভা বোর্ডের বর্তমান প্রশ্ন', 'Current Board Question')}
                    </Text>
                    <Text style={{ color: theme.text, fontSize: 15, fontWeight: '800', lineHeight: 22 }}>
                      {vivaSession.questionBn}
                    </Text>
                  </View>
                )}

                {vivaSession.completed && (
                  <View style={[styles.scoreBanner, { backgroundColor: theme.successBg }]}>
                    <Award size={20} color={theme.success} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: theme.success, fontWeight: '900', fontSize: 16 }}>
                        চূড়ান্ত গড় স্কোর: {vivaSession.avgScore} / 10
                      </Text>
                      {vivaSession.summaryBn ? (
                        <Text style={{ color: theme.textSub, fontSize: 12, marginTop: 4 }}>{vivaSession.summaryBn}</Text>
                      ) : null}
                    </View>
                  </View>
                )}
              </View>
            )}
          </ScrollView>

          {/* Hidden Audio Player for Board Voice TTS */}
          {voiceOn && vivaAudioUrl && (
            <View style={{ height: 1, width: 1, opacity: 0, overflow: 'hidden' }}>
              <WebView
                key={vivaAudioUrl}
                source={{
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
                placeholder={tr(lang, 'বোর্ডের প্রশ্নের উত্তর লিখুন (বা কীবোর্ডের মাইক চাপুন)…', 'Type or dictate your viva answer…')}
                placeholderTextColor={theme.textMuted}
                style={[styles.chatInput, { backgroundColor: theme.inputBg, color: theme.text, borderColor: theme.border }]}
              />
              <Pressable onPress={() => void sendVivaAnswer()} disabled={vivaBusy} style={[styles.sendBtn, { backgroundColor: theme.primary }]}>
                {vivaBusy ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Send size={16} color="#FFFFFF" />}
              </Pressable>
            </View>
          )}
        </>
      ) : (
        <>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 14, gap: 10 }}>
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
                <Text style={{ color: m.role === 'user' ? '#FFFFFF' : theme.text, fontSize: 14, lineHeight: 21 }}>{m.text}</Text>
              </View>
            ))}
            {mentorBusy && <ActivityIndicator size="small" color={theme.primary} />}
          </ScrollView>

          <View style={[styles.chatBar, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
            <TextInput
              value={mentorInput}
              onChangeText={setMentorInput}
              placeholder={tr(lang, 'যেকোনো প্রশ্ন লিখুন…', 'Ask Career Mentor anything…')}
              placeholderTextColor={theme.textMuted}
              style={[styles.chatInput, { backgroundColor: theme.inputBg, color: theme.text, borderColor: theme.border }]}
            />
            <Pressable onPress={() => void sendMentorChat()} disabled={mentorBusy} style={[styles.sendBtn, { backgroundColor: theme.primary }]}>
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
      { id: `${Date.now()}`, label: label.trim(), portal: portal.trim() || 'https://teletalk.com.bd', user: user.trim(), secret: secret.trim() },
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
                <Text style={{ color: theme.danger, fontWeight: '700', fontSize: 12 }}>{tr(lang, 'মুছুন', 'Delete')}</Text>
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
  iconSquare: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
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
  primaryBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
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
  outlineBtnText: { fontWeight: '700', fontSize: 13 },

  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  modalTitle: { fontSize: 15, fontWeight: '800', flex: 1, marginRight: 10 },
  closeChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18 },

  followChip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 14 },
  timelineRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderTopWidth: 1, marginTop: 6 },

  subTabBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    borderRadius: 13,
    paddingVertical: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 18, marginRight: 8 },
  quizOpt: { borderRadius: 12, borderWidth: 1, padding: 12, marginBottom: 8 },
  scoreBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, padding: 12, marginTop: 10 },
  vivaPromptBox: { borderRadius: 14, padding: 14, marginTop: 6 },

  msgBubble: { maxWidth: '86%', borderRadius: 16, padding: 13 },
  chatBar: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderTopWidth: 1 },
  chatInput: { flex: 1, borderRadius: 13, borderWidth: 1, paddingHorizontal: 13, paddingVertical: 10, fontSize: 14 },
  sendBtn: { width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  input: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 13, paddingVertical: 10, fontSize: 14, marginBottom: 10 },
});
