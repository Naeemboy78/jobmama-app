import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { apiFetch, bnNum } from './api';
import { tr, type AppTheme, type Lang } from './theme';

type EditionItem = {
  id: string;
  source_name: string;
  source_url: string;
  edition_date: string;
  title: string;
  category?: string;
  reader_mode?: string;
  file_url?: string;
};

export function NewspapersScreen({ token, theme, lang }: { token: string; theme: AppTheme; lang: Lang }) {
  const [editions, setEditions] = useState<EditionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [readerUrl, setReaderUrl] = useState<string | null>(null);
  const [readerTitle, setReaderTitle] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ editions?: EditionItem[] }>('/newspaper/editions', token);
      setEditions(Array.isArray(res.editions) ? res.editions : []);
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

  return (
    <View style={[styles.wrap, { backgroundColor: theme.bg }]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}
      >
        <View style={[styles.heroBanner, { backgroundColor: theme.navy }]}>
          <Text style={styles.heroTitle}>{tr(lang, 'আজকের পত্রিকা লাইব্রেরি', "Today's Newspaper Library")}</Text>
          <Text style={styles.heroSub}>
            {tr(lang, 'দৈনিক প্রথম আলো, ডেইলি স্টার ও চাকরির পাতা জুম করে পড়ুন।', 'Read daily newspapers & job supplements with pinch zoom.')}
          </Text>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: 30 }} />
        ) : editions.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={{ color: theme.textMuted }}>{tr(lang, 'আজকের কোনো পত্রিকা পাওয়া যায়নি।', 'No editions found for today.')}</Text>
          </View>
        ) : (
          editions.map((ed) => {
            const target = ed.file_url || ed.source_url;
            return (
              <View key={ed.id} style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <Text style={[styles.cardTitle, { color: theme.text }]}>{ed.source_name || ed.title}</Text>
                <Text style={[styles.cardMeta, { color: theme.textMuted }]}>
                  {ed.edition_date} {ed.category ? `· ${ed.category}` : ''}
                </Text>
                <View style={styles.rowBtns}>
                  <Pressable
                    onPress={() => {
                      setReaderTitle(ed.source_name || ed.title);
                      setReaderUrl(target);
                    }}
                    style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
                  >
                    <Text style={styles.primaryBtnText}>{tr(lang, 'ইন-অ্যাপ পড়ুন', 'Read In-App')}</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => Linking.openURL(target)}
                    style={[styles.outlineBtn, { borderColor: theme.border }]}
                  >
                    <Text style={[styles.outlineBtnText, { color: theme.text }]}>{tr(lang, 'ব্রাউজারে খুলুন', 'Open External')}</Text>
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      <Modal visible={Boolean(readerUrl)} animationType="slide" onRequestClose={() => setReaderUrl(null)}>
        <View style={{ flex: 1, backgroundColor: theme.bg }}>
          <View style={[styles.modalHeader, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]} numberOfLines={1}>{readerTitle}</Text>
            <Pressable onPress={() => setReaderUrl(null)} style={[styles.closeChip, { backgroundColor: theme.chipBg }]}>
              <Text style={{ color: theme.text, fontWeight: '700' }}>{tr(lang, 'বন্ধ করুন', 'Close')}</Text>
            </Pressable>
          </View>
          {readerUrl && (
            <WebView
              source={{ uri: readerUrl }}
              style={{ flex: 1 }}
              scalesPageToFit
              builtInZoomControls
              displayZoomControls={false}
            />
          )}
        </View>
      </Modal>
    </View>
  );
}

type ExamEvent = {
  id: string;
  title: string;
  organization?: string;
  category?: string;
  timelines?: { id: string; event_type: string; title?: string; start_date: string; date_status?: string }[];
};

export function CalendarScreen({ token, theme, lang }: { token: string; theme: AppTheme; lang: Lang }) {
  const [events, setEvents] = useState<ExamEvent[]>([]);
  const [follows, setFollows] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [cal, fol] = await Promise.all([
        apiFetch<{ exams?: ExamEvent[] }>('/exam-calendar', token),
        apiFetch<{ examIds?: string[] }>('/me/exam-follows', token).catch(() => ({ examIds: [] })),
      ]);
      setEvents(Array.isArray(cal.exams) ? cal.exams : []);
      setFollows(Array.isArray(fol.examIds) ? fol.examIds : []);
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
        body: JSON.stringify({ examId }),
      });
    } catch { /* ignore */ }
  };

  return (
    <ScrollView style={[styles.wrap, { backgroundColor: theme.bg }]} contentContainerStyle={styles.scroll}>
      <View style={[styles.heroBanner, { backgroundColor: theme.navy }]}>
        <Text style={styles.heroTitle}>{tr(lang, 'পরীক্ষার ক্যালেন্ডার', 'Exam Calendar')}</Text>
        <Text style={styles.heroSub}>
          {tr(lang, 'বিসিএস, ব্যাংক ও সরকারি পরীক্ষার তারিখ এবং অ্যাডমিট কার্ডের সময়সূচি।', 'Official dates for BCS, Bank & Government exams.')}
        </Text>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: 30 }} />
      ) : events.length === 0 ? (
        <View style={[styles.emptyCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={{ color: theme.textMuted }}>{tr(lang, 'কোনো পরীক্ষার সময়সূচি পাওয়া যায়নি।', 'No exam schedules found.')}</Text>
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
                  onPress={() => toggleFollow(ev.id)}
                  style={[
                    styles.followChip,
                    { backgroundColor: followed ? theme.successBg : theme.chipBg },
                  ]}
                >
                  <Text style={{ color: followed ? theme.success : theme.primary, fontSize: 12, fontWeight: '700' }}>
                    {followed ? tr(lang, 'ফলো করা হচ্ছে ✓', 'Following ✓') : tr(lang, '+ ফলো করুন', '+ Follow')}
                  </Text>
                </Pressable>
              </View>
              {(ev.timelines || []).slice(0, 4).map((tl) => (
                <View key={tl.id} style={[styles.timelineRow, { borderTopColor: theme.border }]}>
                  <Text style={{ color: theme.primary, fontWeight: '700', fontSize: 12 }}>{tl.start_date}</Text>
                  <Text style={{ color: theme.text, fontSize: 13, flex: 1 }}>{tl.title || tl.event_type}</Text>
                </View>
              ))}
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

type QuizQ = { id: string; title: string; options: string[]; correct: number; explanation?: string };
type QuizHistoryItem = {
  id: string;
  exam_id: string;
  exam_name: string;
  score_right: number;
  score_wrong: number;
  marks: number;
  total_questions: number;
  created_at: number;
};
type LeaderRow = { google_sub: string; name: string; attempts: number; total_marks: number; accuracy: number };

export function QuizScreen({ token, theme, lang }: { token: string; theme: AppTheme; lang: Lang }) {
  const [subTab, setSubTab] = useState<'quiz' | 'history' | 'leaderboard'>('quiz');
  const [examId, setExamId] = useState('bcs_prelim');
  const [count, setCount] = useState(10);
  const [questions, setQuestions] = useState<QuizQ[]>([]);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<QuizHistoryItem[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderRow[]>([]);

  const exams = [
    { id: 'bcs_prelim', bn: 'বিসিএস প্রিলি', en: 'BCS Prelim' },
    { id: 'bank_job', bn: 'ব্যাংক জব', en: 'Bank Job' },
    { id: 'primary_teacher', bn: 'প্রাইমারি শিক্ষক', en: 'Primary Teacher' },
    { id: 'ntrca', bn: 'এনটিআরসিএ', en: 'NTRCA' },
    { id: 'medical_nursing', bn: 'মেডিকেল ও নার্সিং', en: 'Medical & Nursing' },
    { id: 'university_admission', bn: 'বিশ্ববিদ্যালয় ভর্তি', en: 'University Admission' },
  ];

  const loadHistory = useCallback(async () => {
    try {
      const res = await apiFetch<{ history?: QuizHistoryItem[]; leaderboard?: LeaderRow[] }>('/me/quiz-history', token);
      setHistory(Array.isArray(res.history) ? res.history : []);
      setLeaderboard(Array.isArray(res.leaderboard) ? res.leaderboard : []);
    } catch { /* ignore */ }
  }, [token]);

  useEffect(() => {
    if (subTab !== 'quiz') void loadHistory();
  }, [subTab, loadHistory]);

  const startQuiz = async () => {
    setLoading(true);
    setSubmitted(false);
    setAnswers({});
    try {
      const res = await apiFetch<{ questions?: QuizQ[] }>('/academy/quiz', token, {
        method: 'POST',
        body: JSON.stringify({ action: 'start', exam: examId, count, level: 'mixed', mode: 'random', practice: true }),
      });
      setQuestions(Array.isArray(res.questions) ? res.questions : []);
    } catch (e) {
      Alert.alert(tr(lang, 'কুইজ শুরু করা যায়নি', 'Could not start quiz'), e instanceof Error ? e.message : '');
    } finally {
      setLoading(false);
    }
  };

  const finishQuiz = async () => {
    setSubmitted(true);
    const right = questions.filter((q, i) => answers[i] === q.correct).length;
    const wrong = Object.keys(answers).length - right;
    const blank = questions.length - Object.keys(answers).length;
    const examLabel = exams.find((x) => x.id === examId)?.[lang === 'en' ? 'en' : 'bn'] || examId;
    try {
      await apiFetch('/me/quiz-history', token, {
        method: 'POST',
        body: JSON.stringify({ exam_id: examId, exam_name: examLabel, right, wrong, blank, marks: right, total: questions.length, seconds: 60 }),
      });
    } catch { /* ignore */ }
  };

  const score = questions.filter((q, i) => answers[i] === q.correct).length;

  return (
    <ScrollView style={[styles.wrap, { backgroundColor: theme.bg }]} contentContainerStyle={styles.scroll}>
      <View style={styles.tabRow}>
        {(['quiz', 'history', 'leaderboard'] as const).map((t) => {
          const active = subTab === t;
          return (
            <Pressable
              key={t}
              onPress={() => setSubTab(t)}
              style={[styles.subTabBtn, { backgroundColor: active ? theme.primary : theme.card, borderColor: theme.border }]}
            >
              <Text style={{ color: active ? '#FFFFFF' : theme.text, fontWeight: '700', fontSize: 12 }}>
                {t === 'quiz'
                  ? tr(lang, 'ডেইলি কুইজ', 'Daily Quiz')
                  : t === 'history'
                    ? tr(lang, 'ফলাফলের ইতিহাস', 'History')
                    : tr(lang, 'লিডারবোর্ড', 'Leaderboard')}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {subTab === 'quiz' && (
        <>
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.cardTitle, { color: theme.text }]}>{tr(lang, 'বিষয় ও প্রশ্ন সংখ্যা বাছাই করুন', 'Choose Exam & Question Count')}</Text>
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
              {[10, 20, 30, 50].map((c) => {
                const active = count === c;
                return (
                  <Pressable
                    key={c}
                    onPress={() => setCount(c)}
                    style={[styles.chip, { backgroundColor: active ? theme.navy : theme.chipBg }]}
                  >
                    <Text style={{ color: active ? '#FFFFFF' : theme.text, fontWeight: '700', fontSize: 12 }}>
                      {bnNum(c, lang)} {tr(lang, 'টি', 'Q')}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable onPress={startQuiz} disabled={loading} style={[styles.primaryBtn, { backgroundColor: theme.primary }]}>
              {loading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>{tr(lang, 'মডেল টেস্ট শুরু করুন', 'Start Model Test')}</Text>
              )}
            </Pressable>
          </View>

          {submitted && (
            <View style={[styles.card, { backgroundColor: theme.successBg, borderColor: theme.success }]}>
              <Text style={{ color: theme.success, fontSize: 18, fontWeight: '900' }}>
                {tr(lang, `আপনার স্কোর: ${bnNum(score, lang)} / ${bnNum(questions.length, lang)}`, `Your Score: ${score} / ${questions.length}`)}
              </Text>
              <Text style={{ color: theme.text, fontSize: 13, marginTop: 4 }}>
                {tr(lang, 'ফলাফল আপনার প্রোফাইল ও লিডারবোর্ডে সংরক্ষিত হয়েছে। নিচে ভুল উত্তর রিভিউ করুন।', 'Result saved to your history & leaderboard. Review answers below.')}
              </Text>
            </View>
          )}

          {questions.map((q, idx) => {
            const picked = answers[idx];
            return (
              <View key={`${q.id}-${idx}`} style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <Text style={[styles.cardTitle, { color: theme.text, marginBottom: 10 }]}>
                  {bnNum(idx + 1, lang)}. {q.title}
                </Text>
                {(q.options || []).map((opt, oi) => {
                  const isPicked = picked === oi;
                  const isCorrect = q.correct === oi;
                  let bg = theme.inputBg;
                  let bd = theme.border;
                  if (submitted) {
                    if (isCorrect) {
                      bg = theme.successBg;
                      bd = theme.success;
                    } else if (isPicked && !isCorrect) {
                      bg = theme.dangerBg;
                      bd = theme.danger;
                    }
                  } else if (isPicked) {
                    bg = theme.cardAlt;
                    bd = theme.primary;
                  }
                  return (
                    <Pressable
                      key={oi}
                      disabled={submitted}
                      onPress={() => setAnswers((p) => ({ ...p, [idx]: oi }))}
                      style={[styles.quizOpt, { backgroundColor: bg, borderColor: bd }]}
                    >
                      <Text style={{ color: theme.text, fontSize: 13, fontWeight: isPicked ? '700' : '500' }}>
                        {String.fromCharCode(65 + oi)}. {opt}
                      </Text>
                    </Pressable>
                  );
                })}
                {submitted && q.explanation ? (
                  <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 8 }}>{q.explanation}</Text>
                ) : null}
              </View>
            );
          })}

          {questions.length > 0 && !submitted && (
            <Pressable onPress={finishQuiz} style={[styles.primaryBtn, { backgroundColor: theme.success, marginBottom: 24 }]}>
              <Text style={styles.primaryBtnText}>{tr(lang, 'পরীক্ষা জমা দিন', 'Submit Quiz')}</Text>
            </Pressable>
          )}
        </>
      )}

      {subTab === 'history' && (
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.cardTitle, { color: theme.text, marginBottom: 10 }]}>{tr(lang, 'আপনার পূর্ববর্তী কুইজ ফলাফল', 'Recent Quiz Attempts')}</Text>
          {history.length === 0 ? (
            <Text style={{ color: theme.textMuted }}>{tr(lang, 'এখনো কোনো কুইজ সম্পন্ন করেননি।', 'No completed quizzes yet.')}</Text>
          ) : (
            history.map((h) => (
              <View key={h.id} style={[styles.timelineRow, { borderTopColor: theme.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.text, fontWeight: '700' }}>{h.exam_name}</Text>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                    {tr(lang, `সঠিক ${bnNum(h.score_right, lang)} · ভুল ${bnNum(h.score_wrong, lang)}`, `Right ${h.score_right} · Wrong ${h.score_wrong}`)}
                  </Text>
                </View>
                <Text style={{ color: theme.primary, fontWeight: '900', fontSize: 15 }}>
                  {bnNum(h.marks, lang)}/{bnNum(h.total_questions, lang)}
                </Text>
              </View>
            ))
          )}
        </View>
      )}

      {subTab === 'leaderboard' && (
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.cardTitle, { color: theme.text, marginBottom: 10 }]}>{tr(lang, 'সাপ্তাহিক লিডারবোর্ড', 'Top Learners Leaderboard')}</Text>
          {leaderboard.length === 0 ? (
            <Text style={{ color: theme.textMuted }}>{tr(lang, 'লিডারবোর্ড ডেটা এখনো তৈরি হয়নি।', 'Leaderboard has no entries yet.')}</Text>
          ) : (
            leaderboard.map((row, idx) => (
              <View key={row.google_sub} style={[styles.timelineRow, { borderTopColor: theme.border }]}>
                <Text style={{ color: idx < 3 ? theme.warning : theme.textMuted, fontWeight: '900', width: 28 }}>#{bnNum(idx + 1, lang)}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.text, fontWeight: '700' }}>{row.name}</Text>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                    {bnNum(row.attempts, lang)} {tr(lang, 'টি পরীক্ষা', 'attempts')} · {bnNum(row.accuracy, lang)}%
                  </Text>
                </View>
                <Text style={{ color: theme.primary, fontWeight: '900' }}>{bnNum(row.total_marks, lang)}</Text>
              </View>
            ))
          )}
        </View>
      )}
    </ScrollView>
  );
}

export function MentorScreen({ token, theme, lang, initialMode = 'mentor' }: { token: string; theme: AppTheme; lang: Lang; initialMode?: 'mentor' | 'viva' }) {
  const [mode, setMode] = useState<'mentor' | 'viva'>(initialMode);
  const [board, setBoard] = useState('বিসিএস ভাইভা বোর্ড (BCS Viva)');
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<{ role: 'ai' | 'user'; text: string }[]>([]);
  const [vivaTurn, setVivaTurn] = useState(0);
  const [vivaScore, setVivaScore] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const boards = ['বিসিএস ভাইভা বোর্ড (BCS Viva)', 'ব্যাংক নিয়োগ ভাইভা (Bank)', 'প্রাইমারি শিক্ষক ভাইভা', 'NTRCA ভাইভা', 'Corporate Interview'];

  const startViva = async () => {
    setBusy(true);
    setVivaScore(null);
    try {
      const res = await apiFetch<{ question?: string; turn?: number }>('/ai/viva', token, {
        method: 'POST',
        body: JSON.stringify({ action: 'start', board, language: lang }),
      });
      setVivaTurn(res.turn || 1);
      setMessages([{ role: 'ai', text: res.question || '' }]);
    } catch {
      Alert.alert('AI Mock Viva', tr(lang, 'ভাইভা শুরু করা যায়নি।', 'Could not start viva.'));
    } finally {
      setBusy(false);
    }
  };

  const sendReply = async () => {
    const q = input.trim();
    if (!q || busy) return;
    setInput('');
    const nextMsgs = [...messages, { role: 'user' as const, text: q }];
    setMessages(nextMsgs);
    setBusy(true);
    try {
      if (mode === 'viva') {
        const res = await apiFetch<{ feedback?: string; nextQuestion?: string | null; score?: number | null; finished?: boolean; turn?: number }>('/ai/viva', token, {
          method: 'POST',
          body: JSON.stringify({ action: 'evaluate', board, turn: vivaTurn || 1, answer: q, history: nextMsgs, language: lang }),
        });
        const replyParts = [res.feedback, res.nextQuestion ? `\n\nপ্রশ্ন ${(res.turn || vivaTurn + 1)}: ${res.nextQuestion}` : ''].filter(Boolean).join('');
        setMessages((prev) => [...prev, { role: 'ai', text: replyParts }]);
        if (typeof res.score === 'number') setVivaScore(res.score);
        if (res.turn) setVivaTurn(res.turn);
      } else {
        const res = await apiFetch<{ answer?: string; reply?: string }>('/academy/mentor', token, {
          method: 'POST',
          body: JSON.stringify({ question: q, node_id: 'bcs_bangla_sahitya', scope: 'exam', language: lang }),
        });
        setMessages((prev) => [...prev, { role: 'ai', text: res.answer || res.reply || tr(lang, 'উত্তর পাওয়া গেছে।', 'Received response.') }]);
      }
    } catch (e) {
      setMessages((prev) => [...prev, { role: 'ai', text: e instanceof Error ? e.message : tr(lang, 'উত্তর আনতে সমস্যা হয়েছে।', 'Error getting response.') }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.wrap, { backgroundColor: theme.bg }]}>
      <View style={[styles.tabRow, { paddingHorizontal: 14, paddingTop: 10 }]}>
        <Pressable
          onPress={() => { setMode('mentor'); setMessages([]); }}
          style={[styles.subTabBtn, { backgroundColor: mode === 'mentor' ? theme.primary : theme.card, borderColor: theme.border }]}
        >
          <Text style={{ color: mode === 'mentor' ? '#FFFFFF' : theme.text, fontWeight: '700', fontSize: 12 }}>
            {tr(lang, 'AI ক্যারিয়ার মেন্টর', 'AI Career Mentor')}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => { setMode('viva'); setMessages([]); }}
          style={[styles.subTabBtn, { backgroundColor: mode === 'viva' ? theme.primary : theme.card, borderColor: theme.border }]}
        >
          <Text style={{ color: mode === 'viva' ? '#FFFFFF' : theme.text, fontWeight: '700', fontSize: 12 }}>
            {tr(lang, 'AI মক ভাইভা', 'AI Mock Viva')}
          </Text>
        </Pressable>
      </View>

      {mode === 'viva' && (
        <View style={{ paddingHorizontal: 14, paddingBottom: 8 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
            {boards.map((b) => {
              const active = board === b;
              return (
                <Pressable key={b} onPress={() => setBoard(b)} style={[styles.chip, { backgroundColor: active ? theme.navy : theme.chipBg }]}>
                  <Text style={{ color: active ? '#FFFFFF' : theme.text, fontSize: 12, fontWeight: '700' }}>{b}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <Pressable onPress={startViva} disabled={busy} style={[styles.primaryBtn, { backgroundColor: theme.primary }]}>
            <Text style={styles.primaryBtnText}>{tr(lang, 'নতুন মক ভাইভা শুরু করুন', 'Start Mock Viva Board')}</Text>
          </Pressable>
          {vivaScore !== null && (
            <View style={[styles.card, { backgroundColor: theme.successBg, borderColor: theme.success, marginTop: 8, marginBottom: 0 }]}>
              <Text style={{ color: theme.success, fontWeight: '900', fontSize: 15 }}>
                {tr(lang, `চূড়ান্ত ভাইভা স্কোর: ${bnNum(vivaScore, lang)} / ১০০`, `Final Viva Score: ${vivaScore} / 100`)}
              </Text>
            </View>
          )}
        </View>
      )}

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 14, gap: 10 }}>
        {messages.length === 0 && (
          <View style={[styles.emptyCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={{ color: theme.textMuted, textAlign: 'center' }}>
              {mode === 'viva'
                ? tr(lang, 'বোর্ড বাছাই করে "নতুন মক ভাইভা শুরু করুন" বাটনে ট্যাপ করুন।', 'Select a board and tap Start Mock Viva.')
                : tr(lang, 'বিসিএস, ব্যাংক, ম্যাথ, ইংলিশ বা ক্যারিয়ার গাইডলাইন নিয়ে যেকোনো প্রশ্ন করুন।', 'Ask anything about BCS, Bank, Math, English or Career Guidelines.')}
            </Text>
          </View>
        )}
        {messages.map((m, i) => (
          <View
            key={i}
            style={[
              styles.msgBubble,
              m.role === 'user'
                ? { alignSelf: 'flex-end', backgroundColor: theme.primary }
                : { alignSelf: 'flex-start', backgroundColor: theme.card, borderColor: theme.border, borderWidth: 1 },
            ]}
          >
            <Text style={{ color: m.role === 'user' ? '#FFFFFF' : theme.text, fontSize: 14, lineHeight: 20 }}>{m.text}</Text>
          </View>
        ))}
        {busy && <ActivityIndicator size="small" color={theme.primary} />}
      </ScrollView>

      <View style={[styles.chatBar, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder={mode === 'viva' ? tr(lang, 'আপনার ভাইভা উত্তর লিখুন…', 'Type your viva answer…') : tr(lang, 'আপনার প্রশ্ন লিখুন…', 'Ask your question…')}
          placeholderTextColor={theme.textMuted}
          style={[styles.chatInput, { backgroundColor: theme.inputBg, color: theme.text, borderColor: theme.border }]}
        />
        <Pressable onPress={sendReply} disabled={busy} style={[styles.sendBtn, { backgroundColor: theme.primary }]}>
          <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13 }}>{tr(lang, 'পাঠান', 'Send')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

export type VaultItem = { id: string; label: string; portal: string; user: string; secret: string };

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
      { id: `${Date.now()}`, label: label.trim(), portal: portal.trim() || 'https://', user: user.trim(), secret: secret.trim() },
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
      <View style={[styles.heroBanner, { backgroundColor: theme.navy }]}>
        <Text style={styles.heroTitle}>{tr(lang, 'নিরাপদ পাসওয়ার্ড ভল্ট', 'Secure Password Vault')}</Text>
        <Text style={styles.heroSub}>
          {tr(lang, 'টেলিটক, বিসিএস ও ব্যাংক পোর্টালের ইউজার আইডি ও পাসওয়ার্ড নিরাপদে সংরক্ষণ করুন।', 'Store Teletalk, BCS & Bank portal User IDs and Passwords safely.')}
        </Text>
      </View>

      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <TextInput
          value={label}
          onChangeText={setLabel}
          placeholder={tr(lang, 'পোর্টালের নাম (যেমন: ৪৭তম বিসিএস)', 'Label (e.g. 47th BCS)')}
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
        <Pressable onPress={add} style={[styles.primaryBtn, { backgroundColor: theme.primary }]}>
          <Text style={styles.primaryBtnText}>{tr(lang, 'ভল্টে সংরক্ষণ করুন', 'Save to Vault')}</Text>
        </Pressable>
      </View>

      {items.map((it) => {
        const show = Boolean(revealed[it.id]);
        return (
          <View key={it.id} style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.cardTitle, { color: theme.text }]}>{it.label}</Text>
            <Text style={[styles.cardMeta, { color: theme.primary }]}>{it.portal}</Text>
            <Text style={{ color: theme.text, fontSize: 13, marginTop: 6 }}>
              ID: {it.user} · Pass: {show ? it.secret : '••••••••'}
            </Text>
            <View style={[styles.rowBtns, { marginTop: 10 }]}>
              <Pressable
                onPress={() => setRevealed((p) => ({ ...p, [it.id]: !p[it.id] }))}
                style={[styles.outlineBtn, { borderColor: theme.border }]}
              >
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>{show ? tr(lang, 'লুকান', 'Hide') : tr(lang, 'দেখুন', 'Reveal')}</Text>
              </Pressable>
              <Pressable
                onPress={() => void onSaveItems(items.filter((x) => x.id !== it.id))}
                style={[styles.outlineBtn, { borderColor: theme.danger }]}
              >
                <Text style={{ color: theme.danger, fontWeight: '700', fontSize: 12 }}>{tr(lang, 'মুছুন', 'Delete')}</Text>
              </Pressable>
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

export function AdminScreen({ token, theme, lang }: { token: string; theme: AppTheme; lang: Lang }) {
  const [dash, setDash] = useState<{ total_jobs?: number; active_jobs?: number; total_users?: number } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiFetch<{ summary?: { total_jobs?: number; active_jobs?: number; total_users?: number } }>('/admin/dashboard', token);
        setDash(res.summary || {});
      } catch {
        setDash(null);
      } finally {
        setLoading(false);
      }
    })();
  }, [token]);

  return (
    <ScrollView style={[styles.wrap, { backgroundColor: theme.bg }]} contentContainerStyle={styles.scroll}>
      <View style={[styles.heroBanner, { backgroundColor: theme.navy }]}>
        <Text style={styles.heroTitle}>{tr(lang, 'অ্যাডমিন ড্যাশবোর্ড ও মনিটর', 'Admin Dashboard & Monitor')}</Text>
        <Text style={styles.heroSub}>{tr(lang, 'সোর্স মনিটর ও এলিজিবিলিটি ডায়াগনস্টিকস (শুধু অনুমোদিত অ্যাডমিন)।', 'Authorized admin controls only.')}</Text>
      </View>
      {loading ? (
        <ActivityIndicator size="large" color={theme.primary} />
      ) : !dash ? (
        <View style={[styles.card, { backgroundColor: theme.dangerBg, borderColor: theme.danger }]}>
          <Text style={{ color: theme.danger, fontWeight: '700' }}>{tr(lang, 'অ্যাডমিন ডেটা অ্যাক্সেস করা যায়নি।', 'Admin access denied or unavailable.')}</Text>
        </View>
      ) : (
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.cardTitle, { color: theme.text }]}>{tr(lang, 'সিস্টেম সারাংশ', 'System Summary')}</Text>
          <Text style={{ color: theme.text, marginTop: 8 }}>{tr(lang, 'সক্রিয় চাকরি:', 'Active Jobs:')} {bnNum(dash.active_jobs || 0, lang)}</Text>
          <Text style={{ color: theme.text, marginTop: 4 }}>{tr(lang, 'মোট নিবন্ধিত ব্যবহারকারী:', 'Registered Users:')} {bnNum(dash.total_users || 0, lang)}</Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  scroll: { padding: 14, paddingBottom: 32 },
  heroBanner: { borderRadius: 20, padding: 18, marginBottom: 14 },
  heroTitle: { color: '#FFFFFF', fontSize: 19, fontWeight: '900' },
  heroSub: { color: '#CBD5E1', fontSize: 13, marginTop: 4, lineHeight: 18 },
  card: { borderRadius: 18, padding: 14, borderWidth: 1, marginBottom: 12 },
  emptyCard: { borderRadius: 18, padding: 24, borderWidth: 1, alignItems: 'center' },
  cardTitle: { fontSize: 15, fontWeight: '800' },
  cardMeta: { fontSize: 12, marginTop: 4 },
  rowBtns: { flexDirection: 'row', gap: 10, marginTop: 12 },
  primaryBtn: { flex: 1, borderRadius: 12, paddingVertical: 11, alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  outlineBtn: { flex: 1, borderRadius: 12, paddingVertical: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  outlineBtnText: { fontWeight: '700', fontSize: 13 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, borderBottomWidth: 1 },
  modalTitle: { fontSize: 15, fontWeight: '800', flex: 1, marginRight: 10 },
  closeChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16 },
  followChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14 },
  timelineRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, marginTop: 6 },
  tabRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  subTabBtn: { flex: 1, borderRadius: 12, paddingVertical: 10, borderWidth: 1, alignItems: 'center' },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18, marginRight: 8 },
  quizOpt: { borderRadius: 12, borderWidth: 1, padding: 12, marginBottom: 8 },
  msgBubble: { maxWidth: '85%', borderRadius: 16, padding: 12 },
  chatBar: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderTopWidth: 1 },
  chatInput: { flex: 1, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14 },
  sendBtn: { borderRadius: 12, paddingHorizontal: 16, paddingVertical: 11 },
  input: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, marginBottom: 10 },
});
