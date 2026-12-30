import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { WebView } from 'react-native-webview';
import {
  Bookmark,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FastForward,
  FileText,
  Play,
  PlayCircle,
  Rewind,
  Search,
  SkipBack,
  SkipForward,
  Sparkles,
  Trophy,
  Volume2,
  X,
} from 'lucide-react-native';
import { apiFetch, bnNum } from './api';
import { CREDIT_COSTS, useCredits } from './credits';
import { youtubeEmbedHtml } from './mediaHtml';
import { PressScale } from './motion';
import { tr, type AppTheme, type Lang } from './theme';

type Exam = { exam_id: string; name_bn: string; name_en: string; category: string };
type Node = {
  node_id: string;
  parent_id: string | null;
  node_type: string;
  title_bn: string;
  title_en: string;
  order_index: number;
  children?: Node[];
};
type SubTrack = {
  key: string;
  title_bn: string;
  title_en: string;
  marks_bn?: string;
  subject_ids?: string[];
};
type TrackMeta = {
  syllabus_year?: string;
  marks_summary_bn?: string;
  reference_url?: string;
  subtracks?: SubTrack[];
};
type IndexItem = { id: string; node_id: string; kind: string };
type Material = {
  id: string;
  node_id: string;
  kind: string;
  title: string;
  video_id?: string;
  channel?: string;
  duration_seconds?: number;
  url?: string | null;
};

const DONE_STORE_KEY = 'jm-academy-done-v1';
const SAVED_STORE_KEY = 'jm-academy-saved-v1';
const NOTES_STORE_KEY = 'jm-academy-notes-v1';
const SPEEDS = [0.75, 1, 1.25, 1.5, 2] as const;

const MINOR_EN_WORDS = new Set(['and', 'or', 'of', 'in', 'on', 'at', 'to', 'for', 'with', 'by', 'into', 'from', 'the', 'a', 'an']);

function polishEnglishHeading(rawEn?: string, fallback?: string): string {
  const src = String(rawEn || fallback || '').trim();
  if (!src) return 'English Topic';
  return src
    .split(/\s+/)
    .map((word, idx) => {
      if (!/^[a-z]/.test(word)) return word;
      if (idx > 0 && MINOR_EN_WORDS.has(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

export function AcademyScreen({
  token,
  theme,
  lang,
  onStartPractice,
  onAskMentor,
}: {
  token: string;
  theme: AppTheme;
  lang: Lang;
  onStartPractice?: (examId: string, nodeId: string, topicTitle: string) => void;
  onAskMentor?: (prompt: string) => void;
}) {
  const playerWebRef = useRef<any>(null);
  const { spendCredits } = useCredits();

  const [exams, setExams] = useState<Exam[]>([]);
  const [examId, setExamId] = useState('exam_bcs');
  const [nodes, setNodes] = useState<Node[]>([]);
  const [tree, setTree] = useState<Node[]>([]);
  const [track, setTrack] = useState<TrackMeta | null>(null);
  const [indexItems, setIndexItems] = useState<IndexItem[]>([]);
  const [subtrack, setSubtrack] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [search, setSearch] = useState('');
  const [onlyWithVideo, setOnlyWithVideo] = useState(false);
  const [loading, setLoading] = useState(true);

  const [doneNodes, setDoneNodes] = useState<string[]>([]);
  const [savedNodes, setSavedNodes] = useState<string[]>([]);
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});

  // Video Classroom Modal state
  const [activeTopic, setActiveTopic] = useState<Node | null>(null);
  const [videos, setVideos] = useState<Material[]>([]);
  const [playingMaterial, setPlayingMaterial] = useState<Material | null>(null);
  const [activeVideoId, setActiveVideoId] = useState<string>('');
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [notesOpen, setNotesOpen] = useState(false);
  const [loadingLesson, setLoadingLesson] = useState(false);
  const [playbackBusy, setPlaybackBusy] = useState(false);
  const [playbackErr, setPlaybackErr] = useState('');

  useEffect(() => {
    void (async () => {
      try {
        const [dRaw, sRaw, nRaw] = await Promise.all([
          AsyncStorage.getItem(DONE_STORE_KEY),
          AsyncStorage.getItem(SAVED_STORE_KEY),
          AsyncStorage.getItem(NOTES_STORE_KEY),
        ]);
        if (dRaw) setDoneNodes(JSON.parse(dRaw));
        if (sRaw) setSavedNodes(JSON.parse(sRaw));
        if (nRaw) setNotesMap(JSON.parse(nRaw));
      } catch {
        /* ignore */
      }
    })();
  }, []);

  // 1. Load all 16 exam categories
  useEffect(() => {
    void (async () => {
      try {
        const res = await apiFetch<{ exams?: Exam[] }>('/academy/catalog', token);
        const list = Array.isArray(res.exams) ? res.exams : [];
        setExams(list);
        if (list.length > 0 && !list.some((e) => e.exam_id === 'exam_bcs')) {
          setExamId(list[0].exam_id);
        }
      } catch {
        /* ignore */
      }
    })();
  }, [token]);

  // 2. Load syllabus + library index
  useEffect(() => {
    let active = true;
    setLoading(true);
    setSubtrack('');
    setSubjectId('');
    void (async () => {
      try {
        const [syl, lib] = await Promise.all([
          apiFetch<{ nodes?: Node[]; tree?: Node[] }>(
            `/academy/syllabus?exam_id=${encodeURIComponent(examId)}`,
            token
          ),
          apiFetch<{ track?: TrackMeta; items?: IndexItem[] }>(
            `/academy/library?mode=index&exam_id=${encodeURIComponent(examId)}&member=1`,
            token
          ).catch(() => ({ track: undefined, items: [] })),
        ]);
        if (!active) return;
        setNodes(Array.isArray(syl.nodes) ? syl.nodes : []);
        setTree(Array.isArray(syl.tree) ? syl.tree : []);
        setTrack(lib.track || null);
        setIndexItems(Array.isArray(lib.items) ? lib.items : []);
      } catch {
        if (!active) return;
        setNodes([]);
        setTree([]);
        setIndexItems([]);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [examId, token]);

  const videoCountByNode = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of indexItems) {
      if (item.kind === 'video') {
        map.set(item.node_id, (map.get(item.node_id) || 0) + 1);
      }
    }
    return map;
  }, [indexItems]);

  const subtracks = track?.subtracks || [];
  const activeSub = subtracks.find((st) => st.key === subtrack) || null;

  // Every English subject AND all its descendant chapters/units/topics must always display in proper English!
  const englishNodeIds = useMemo(() => {
    const set = new Set<string>();
    const rootSubjects = tree.length
      ? tree
      : nodes.filter((n) => !n.parent_id || n.node_type === 'subject');

    const childrenMap = new Map<string, Node[]>();
    for (const n of nodes) {
      if (n.parent_id) {
        if (!childrenMap.has(n.parent_id)) childrenMap.set(n.parent_id, []);
        childrenMap.get(n.parent_id)!.push(n);
      }
    }

    const markSubtree = (n: Node) => {
      if (set.has(n.node_id)) return;
      set.add(n.node_id);
      for (const c of n.children || []) markSubtree(c);
      for (const c of childrenMap.get(n.node_id) || []) markSubtree(c);
    };

    for (const sub of rootSubjects) {
      const probe = `${sub.title_en || ''} ${sub.title_bn || ''} ${sub.node_id || ''}`;
      if (/\benglish\b|ইংরেজি/i.test(probe)) {
        markSubtree(sub);
      }
    }
    return set;
  }, [nodes, tree]);

  const labelForNode = useCallback(
    (node?: Node | null): string => {
      if (!node) return '';
      if (lang === 'en' || englishNodeIds.has(node.node_id)) {
        return polishEnglishHeading(node.title_en, node.title_bn);
      }
      return node.title_bn || node.title_en || '';
    },
    [englishNodeIds, lang]
  );

  const { structuredSubjects, flatTopics } = useMemo(() => {
    const rootSubjects = tree.length
      ? tree
      : nodes.filter((n) => !n.parent_id || n.node_type === 'subject');

    const scoped = activeSub?.subject_ids?.length
      ? rootSubjects.filter((sub) => activeSub.subject_ids!.includes(sub.node_id))
      : rootSubjects;
    const baseSubjects = scoped.length ? scoped : rootSubjects;

    const childrenMap = new Map<string, Node[]>();
    for (const n of nodes) {
      if (n.parent_id) {
        if (!childrenMap.has(n.parent_id)) childrenMap.set(n.parent_id, []);
        childrenMap.get(n.parent_id)!.push(n);
      }
    }

    const getChildren = (node: Node): Node[] => {
      const list = node.children?.length ? node.children : childrenMap.get(node.node_id) || [];
      return [...list].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0));
    };

    const q = search.trim().toLowerCase();
    const allOrderedTopics: Node[] = [];

    const passFilter = (t: Node, parentText: string) => {
      const hasVid = (videoCountByNode.get(t.node_id) || 0) > 0;
      if (onlyWithVideo && !hasVid) return false;
      if (!q) return true;
      return `${t.title_bn} ${t.title_en} ${parentText}`.toLowerCase().includes(q);
    };

    const groups = baseSubjects
      .filter((subj) => !subjectId || subj.node_id === subjectId)
      .map((subj) => {
        const direct = getChildren(subj);
        const chapters: { id: string; title_bn: string; title_en: string; topics: Node[] }[] = [];
        const looseTopics: Node[] = [];

        const collectLeaves = (n: Node): Node[] => {
          const kids = getChildren(n);
          if (!kids.length || n.node_type === 'topic') return [n];
          return kids.flatMap(collectLeaves);
        };

        for (const child of direct) {
          if (child.node_type === 'chapter' || getChildren(child).length > 0) {
            const leaves = collectLeaves(child).filter((t) =>
              passFilter(t, `${child.title_bn} ${child.title_en}`)
            );
            if (leaves.length) {
              allOrderedTopics.push(...leaves);
              chapters.push({
                id: child.node_id,
                title_bn: child.title_bn,
                title_en: child.title_en,
                topics: leaves,
              });
            }
          } else if (passFilter(child, `${subj.title_bn} ${subj.title_en}`)) {
            allOrderedTopics.push(child);
            looseTopics.push(child);
          }
        }

        if (looseTopics.length) {
          const isEngSubj = englishNodeIds.has(subj.node_id);
          chapters.unshift({
            id: `${subj.node_id}-general`,
            title_bn: isEngSubj ? 'Core English Topics' : 'মূল টপিকসমূহ',
            title_en: 'Core English Topics',
            topics: looseTopics,
          });
        }

        if (!direct.length && (videoCountByNode.get(subj.node_id) || 0) > 0 && passFilter(subj, '')) {
          allOrderedTopics.push(subj);
          chapters.push({
            id: `${subj.node_id}-self`,
            title_bn: subj.title_bn,
            title_en: subj.title_en,
            topics: [subj],
          });
        }

        return { subject: subj, chapters };
      })
      .filter((g) => g.chapters.length > 0);

    return { structuredSubjects: groups, flatTopics: allOrderedTopics };
  }, [tree, nodes, activeSub, subjectId, search, onlyWithVideo, videoCountByNode, englishNodeIds]);

  const allSubjectsForFilter = useMemo(() => {
    const roots = tree.length ? tree : nodes.filter((n) => !n.parent_id || n.node_type === 'subject');
    if (activeSub?.subject_ids?.length) {
      const hit = roots.filter((sub) => activeSub.subject_ids!.includes(sub.node_id));
      if (hit.length) return hit;
    }
    return roots;
  }, [tree, nodes, activeSub]);

  const resolveAndPlay = useCallback(
    async (mat: Material) => {
      setPlayingMaterial(mat);
      setPlaybackErr('');
      setPlaybackSpeed(1);
      if (mat.video_id && /^[a-zA-Z0-9_-]{11}$/.test(mat.video_id)) {
        setActiveVideoId(mat.video_id);
        return;
      }
      setPlaybackBusy(true);
      setActiveVideoId('');
      try {
        const row = await apiFetch<{ video_id?: string }>('/academy/playback', token, {
          method: 'POST',
          body: JSON.stringify({ id: mat.id }),
        });
        if (row.video_id && /^[a-zA-Z0-9_-]{11}$/.test(row.video_id)) {
          setActiveVideoId(row.video_id);
        } else {
          setPlaybackErr(tr(lang, 'এই ভিডিওটি এখন চালু করা যাচ্ছে না।', 'Video playback ID unavailable.'));
        }
      } catch (e) {
        setPlaybackErr(
          e instanceof Error ? e.message : tr(lang, 'ক্লাস চালু হয়নি। আবার চেষ্টা করুন।', 'Could not start class.')
        );
      } finally {
        setPlaybackBusy(false);
      }
    },
    [token, lang]
  );

  const openTopic = useCallback(
    (topic: Node) => {
      spendCredits(
        CREDIT_COSTS.ACADEMY_CLASS,
        'একাডেমি ভিডিও ক্লাস',
        () => {
          void (async () => {
            setActiveTopic(topic);
            setVideos([]);
            setPlayingMaterial(null);
            setActiveVideoId('');
            setPlaybackErr('');
            setNotesOpen(false);
            setLoadingLesson(true);
            try {
              const res = await Promise.race([
                apiFetch<{ items?: Material[] }>(
                  `/academy/library?mode=lesson&exam_id=${encodeURIComponent(examId)}&nodes=${encodeURIComponent(topic.node_id)}&member=1`,
                  token
                ),
                new Promise<{ items?: Material[] }>((_, reject) =>
                  setTimeout(() => reject(new Error('timeout')), 15000)
                ),
              ]);
              const vids = (res.items || []).filter((m) => m.kind === 'video');
              setVideos(vids);
              if (vids[0]) {
                await resolveAndPlay(vids[0]);
              }
            } catch {
              setVideos([]);
            } finally {
              setLoadingLesson(false);
            }
          })();
        },
        `academy:${topic.node_id}`
      );
    },
    [examId, token, resolveAndPlay, spendCredits]
  );

  const toggleDone = async (nodeId: string) => {
    const exists = doneNodes.includes(nodeId);
    const next = exists ? doneNodes.filter((x) => x !== nodeId) : [nodeId, ...doneNodes];
    setDoneNodes(next);
    void AsyncStorage.setItem(DONE_STORE_KEY, JSON.stringify(next));
    await apiFetch('/academy/progress', token, {
      method: 'PUT',
      body: JSON.stringify({ exam_id: examId, node_id: nodeId, status: exists ? 'in_progress' : 'completed' }),
    }).catch(() => {});
  };

  const toggleSaved = (nodeId: string) => {
    const exists = savedNodes.includes(nodeId);
    const next = exists ? savedNodes.filter((x) => x !== nodeId) : [nodeId, ...savedNodes];
    setSavedNodes(next);
    void AsyncStorage.setItem(SAVED_STORE_KEY, JSON.stringify(next));
  };

  const saveTopicNote = (nodeId: string, text: string) => {
    const next = { ...notesMap, [nodeId]: text };
    setNotesMap(next);
    void AsyncStorage.setItem(NOTES_STORE_KEY, JSON.stringify(next));
  };

  const execPlayerJs = (js: string) => {
    playerWebRef.current?.injectJavaScript(`${js}; true;`);
  };

  const stepLesson = (dir: -1 | 1) => {
    if (videos.length > 1 && playingMaterial) {
      const curEp = videos.findIndex((v) => v.id === playingMaterial.id);
      const nextEp = curEp + dir;
      if (nextEp >= 0 && nextEp < videos.length) {
        void resolveAndPlay(videos[nextEp]);
        return;
      }
    }
    if (activeTopic && flatTopics.length > 1) {
      const curTp = flatTopics.findIndex((t) => t.node_id === activeTopic.node_id);
      const nextTp = curTp + dir;
      if (nextTp >= 0 && nextTp < flatTopics.length) {
        void openTopic(flatTopics[nextTp]);
      }
    }
  };

  const totalVideoClasses = useMemo(
    () => indexItems.filter((x) => x.kind === 'video').length,
    [indexItems]
  );

  const activeExamObj = exams.find((e) => e.exam_id === examId);

  // Memoized syllabus list: modal/video state changes must NOT re-render hundreds of topic rows (was freezing the UI)
  const syllabusList = useMemo(
    () =>
      structuredSubjects.map(({ subject, chapters }) => {
        const isEngSubj = englishNodeIds.has(subject.node_id);
        return (
        <View
          key={subject.node_id}
          style={[s.subjectCard, { backgroundColor: theme.card, borderColor: theme.border }]}
        >
          <Text style={[s.subjectHeading, { color: theme.primary }]}>
            📚 {labelForNode(subject)}
          </Text>
      
          {chapters.map((ch) => (
            <View key={ch.id} style={[s.chapterBlock, { borderTopColor: theme.border }]}>
              <Text style={[s.chapterHeading, { color: theme.text }]}>
                {lang === 'en' || isEngSubj ? polishEnglishHeading(ch.title_en, ch.title_bn) : ch.title_bn}
              </Text>
      
              {ch.topics.map((tp) => {
                const vidCount = videoCountByNode.get(tp.node_id) || 0;
                const isDone = doneNodes.includes(tp.node_id);
                return (
                  <Pressable
                    key={tp.node_id}
                    onPress={() => void openTopic(tp)}
                    style={({ pressed }) => [
                      s.topicRow,
                      {
                        backgroundColor: isDone ? theme.successBg : theme.cardAlt,
                        borderColor: isDone ? theme.success : theme.border,
                        opacity: pressed ? 0.86 : 1,
                      },
                    ]}
                  >
                    {isDone ? (
                      <CheckCircle2 size={18} color={theme.success} />
                    ) : (
                      <PlayCircle size={18} color={vidCount > 0 ? theme.success : theme.textMuted} />
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: theme.text, fontSize: 13.5, fontWeight: '700' }}>
                        {labelForNode(tp)}
                      </Text>
                    </View>
                    {vidCount > 0 ? (
                      <View style={[s.vidBadge, { backgroundColor: theme.successBg }]}>
                        <Text style={{ color: theme.success, fontSize: 11.5, fontWeight: '800' }}>
                          ▶ {bnNum(vidCount, lang)} {tr(lang, 'ক্লাস', 'Class')}
                        </Text>
                      </View>
                    ) : (
                      <Text style={{ color: theme.textMuted, fontSize: 11.5 }}>
                        {tr(lang, 'সিলেবাস', 'Topic')}
                      </Text>
                    )}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
        );
      })
    ,
    [structuredSubjects, englishNodeIds, videoCountByNode, doneNodes, theme, lang, labelForNode, openTopic]
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={s.wrap}
      showsVerticalScrollIndicator={false}
    >
      {/* Clean Original JobMama Academy Indigo Header Card */}
      <View style={s.heroBox}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <Text style={[s.heroTitle, { flex: 1 }]}>JobMama Academy</Text>
          <View style={s.countPill}>
            <Text style={s.countPillText}>
              {bnNum(totalVideoClasses, lang)} {tr(lang, 'টি ক্লাস', 'Classes')}
            </Text>
          </View>
        </View>
        <Text style={s.heroSub}>
          {track?.marks_summary_bn ||
            tr(
              lang,
              '১৬টি পরীক্ষার পূর্ণ সিলেবাস, অধ্যায়ভিত্তিক ফ্রি ভিডিও ক্লাস ও টপিক প্র্যাকটিস।',
              'Full syllabus, chapter-wise free video classes & topic practice.'
            )}
        </Text>
      </View>

      {/* Exam Selector */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.pills}>
        {exams.map((ex) => {
          const on = examId === ex.exam_id;
          return (
            <Pressable
              key={ex.exam_id}
              style={[
                s.pill,
                {
                  backgroundColor: on ? theme.primary : theme.card,
                  borderColor: on ? theme.primary : theme.border,
                },
              ]}
              onPress={() => setExamId(ex.exam_id)}
            >
              <Text style={{ color: on ? '#FFFFFF' : theme.text, fontWeight: '800', fontSize: 13 }}>
                {lang === 'en' ? ex.name_en : ex.name_bn}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Unit / Track Selector (University Admission, Medical/Nursing, BCS Written, Bank, etc.) */}
      {subtracks.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.pills}>
          <Pressable
            style={[
              s.subPill,
              {
                backgroundColor: !subtrack ? theme.success : theme.card,
                borderColor: !subtrack ? theme.success : theme.border,
              },
            ]}
            onPress={() => {
              setSubtrack('');
              setSubjectId('');
            }}
          >
            <Text style={{ color: !subtrack ? '#FFFFFF' : theme.textSub, fontSize: 12.5, fontWeight: '800' }}>
              {tr(lang, 'সকল ইউনিট / ট্র্যাক', 'All Units / Tracks')}
            </Text>
          </Pressable>
          {subtracks.map((st) => {
            const on = subtrack === st.key;
            return (
              <Pressable
                key={st.key}
                style={[
                  s.subPill,
                  {
                    backgroundColor: on ? theme.success : theme.card,
                    borderColor: on ? theme.success : theme.border,
                  },
                ]}
                onPress={() => {
                  setSubtrack(st.key);
                  setSubjectId('');
                }}
              >
                <Text style={{ color: on ? '#FFFFFF' : theme.textSub, fontSize: 12.5, fontWeight: '800' }}>
                  {lang === 'en' ? st.title_en : st.title_bn}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {/* Subject Filter */}
      {allSubjectsForFilter.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.pills}>
          <Pressable
            style={[
              s.subPill,
              {
                backgroundColor: !subjectId ? theme.primarySoft : theme.card,
                borderColor: !subjectId ? theme.primary : theme.border,
              },
            ]}
            onPress={() => setSubjectId('')}
          >
            <Text style={{ color: !subjectId ? theme.primary : theme.textSub, fontSize: 12.5, fontWeight: '800' }}>
              {tr(lang, 'সব বিষয়', 'All Subjects')}
            </Text>
          </Pressable>
          {allSubjectsForFilter.map((sub) => {
            const on = subjectId === sub.node_id;
            return (
              <Pressable
                key={sub.node_id}
                style={[
                  s.subPill,
                  {
                    backgroundColor: on ? theme.primarySoft : theme.card,
                    borderColor: on ? theme.primary : theme.border,
                  },
                ]}
                onPress={() => setSubjectId(sub.node_id)}
              >
                <Text style={{ color: on ? theme.primary : theme.textSub, fontSize: 12.5, fontWeight: '800' }}>
                  {labelForNode(sub)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {/* Search + Video Filter Row */}
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <View style={[s.searchWrap, { backgroundColor: theme.card, borderColor: theme.border, flex: 1 }]}>
          <Search size={16} color={theme.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={tr(lang, 'অধ্যায় বা টপিক খুঁজুন…', 'Search chapter or topic…')}
            placeholderTextColor={theme.textMuted}
            style={[s.searchInput, { color: theme.text }]}
          />
          {Boolean(search) && (
            <Pressable onPress={() => setSearch('')} hitSlop={8}>
              <X size={15} color={theme.textMuted} />
            </Pressable>
          )}
        </View>
        <Pressable
          onPress={() => setOnlyWithVideo((v) => !v)}
          style={[
            s.filterVidBtn,
            {
              backgroundColor: onlyWithVideo ? theme.success : theme.card,
              borderColor: onlyWithVideo ? theme.success : theme.border,
            },
          ]}
        >
          <Text style={{ color: onlyWithVideo ? '#FFFFFF' : theme.textSub, fontSize: 12, fontWeight: '800' }}>
            {tr(lang, 'শুধু ভিডিও', 'Videos')}
          </Text>
        </Pressable>
      </View>

      {/* Quick Practice Exam CTA for Selected Exam */}
      {onStartPractice && (
        <Pressable
          onPress={() => {
            onStartPractice(examId, subjectId || '', activeExamObj?.name_bn || 'মডেল টেস্ট');
          }}
          style={[s.practiceBanner, { backgroundColor: theme.primarySoft, borderColor: theme.primary }]}
        >
          <Trophy size={18} color={theme.primary} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 13.5 }}>
              {tr(lang, 'এই পরীক্ষার প্র্যাকটিস এমসিকিউ ও মডেল টেস্ট দিন', 'Take Practice MCQs & Model Test')}
            </Text>
          </View>
          <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 15 }}>→</Text>
        </Pressable>
      )}

      {/* Syllabus Subjects -> Chapters -> Topics (Exact Clean Layout) */}
      {loading ? (
        <ActivityIndicator size="large" color={theme.primary} style={{ marginVertical: 36 }} />
      ) : structuredSubjects.length === 0 ? (
        <View style={[s.emptyBox, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <BookOpen size={26} color={theme.textMuted} />
          <Text style={{ color: theme.textMuted, marginTop: 8, fontWeight: '600', textAlign: 'center' }}>
            {tr(lang, 'এই ফিল্টারে কোনো টপিক পাওয়া যায়নি।', 'No topics found for this filter.')}
          </Text>
        </View>
      ) : (
        syllabusList
      )}

      {/* Video Classroom Modal */}
      <Modal
        visible={Boolean(activeTopic)}
        animationType="slide"
        onRequestClose={() => {
          setActiveTopic(null);
          setActiveVideoId('');
        }}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: '#0F172A',
            paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 28) + 6 : 38,
          }}
        >
          <View style={s.modalTop}>
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text style={{ color: '#38BDF8', fontSize: 11.5, fontWeight: '800' }} numberOfLines={1}>
                {activeExamObj ? (lang === 'en' ? activeExamObj.name_en : activeExamObj.name_bn) : 'JobMama Academy'}
              </Text>
              <Text style={s.modalHead} numberOfLines={1}>
                {labelForNode(activeTopic)}
              </Text>
            </View>
            <Pressable
              onPress={() => {
                setActiveTopic(null);
                setActiveVideoId('');
              }}
              style={s.closeBtn}
            >
              <X size={16} color="#FFFFFF" />
              <Text style={s.closeBtnText}>{tr(lang, 'বন্ধ', 'Close')}</Text>
            </Pressable>
          </View>

          <View style={{ height: 235, backgroundColor: '#000', justifyContent: 'center' }}>
            {loadingLesson || playbackBusy ? (
              <View style={{ alignItems: 'center', gap: 10 }}>
                <ActivityIndicator color="#38BDF8" size="large" />
                <Text style={{ color: '#CBD5E1', fontSize: 12.5 }}>
                  {tr(lang, 'ভিডিও ক্লাস লোড হচ্ছে…', 'Loading video class…')}
                </Text>
              </View>
            ) : activeVideoId ? (
              <WebView
                ref={playerWebRef}
                key={activeVideoId}
                originWhitelist={['*']}
                source={{
                  baseUrl: 'https://jobmama.pages.dev',
                  html: youtubeEmbedHtml(activeVideoId, { autoplay: true }),
                }}
                style={{ flex: 1, backgroundColor: '#000' }}
                allowsFullscreenVideo
                allowsInlineMediaPlayback
                mediaPlaybackRequiresUserAction={false}
                javaScriptEnabled
                domStorageEnabled
              />
            ) : (
              <View style={{ padding: 20, alignItems: 'center' }}>
                <Text style={{ color: '#CBD5E1', fontSize: 13, textAlign: 'center' }}>
                  {playbackErr ||
                    tr(
                      lang,
                      'এই টপিকের ভিডিও ক্লাস এখনো যুক্ত হয়নি। নিচে প্র্যাকটিস কুইজ দিন।',
                      'No video class attached yet. Try topic practice below.'
                    )}
                </Text>
              </View>
            )}
          </View>

          {/* Player Controls Bar (-10s, Play/Pause, +10s, Prev/Next, Mute, Speed) */}
          {Boolean(activeVideoId) && (
            <View style={s.controlDeck}>
              <View style={s.transportRow}>
                <PressScale onPress={() => stepLesson(-1)} style={s.ctrlBtn}>
                  <SkipBack size={16} color="#E2E8F0" />
                </PressScale>
                <PressScale onPress={() => execPlayerJs('window.__jmSeekBy && window.__jmSeekBy(-10)')} style={s.ctrlBtnWide}>
                  <Rewind size={15} color="#38BDF8" />
                  <Text style={s.ctrlBtnLabel}>-10s</Text>
                </PressScale>
                <PressScale onPress={() => execPlayerJs('window.__jmTogglePlay && window.__jmTogglePlay()')} style={s.ctrlPlayBtn}>
                  <Play size={16} color="#FFFFFF" />
                  <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>
                    {tr(lang, 'প্লে / পজ', 'Play/Pause')}
                  </Text>
                </PressScale>
                <PressScale onPress={() => execPlayerJs('window.__jmSeekBy && window.__jmSeekBy(10)')} style={s.ctrlBtnWide}>
                  <Text style={s.ctrlBtnLabel}>+10s</Text>
                  <FastForward size={15} color="#38BDF8" />
                </PressScale>
                <PressScale onPress={() => stepLesson(1)} style={s.ctrlBtn}>
                  <SkipForward size={16} color="#E2E8F0" />
                </PressScale>
                <PressScale onPress={() => execPlayerJs('window.__jmToggleMute && window.__jmToggleMute()')} style={s.ctrlBtn}>
                  <Volume2 size={16} color="#E2E8F0" />
                </PressScale>
              </View>

              <View style={s.speedRow}>
                <Text style={{ color: '#94A3B8', fontSize: 11.5, fontWeight: '700' }}>
                  {tr(lang, 'স্পিড:', 'Speed:')}
                </Text>
                {SPEEDS.map((sp) => {
                  const on = playbackSpeed === sp;
                  return (
                    <Pressable
                      key={sp}
                      onPress={() => {
                        setPlaybackSpeed(sp);
                        execPlayerJs(`window.__jmSetRate && window.__jmSetRate(${sp})`);
                      }}
                      style={[s.speedPill, on && s.speedPillOn]}
                    >
                      <Text style={{ color: on ? '#0F172A' : '#CBD5E1', fontSize: 11.5, fontWeight: '800' }}>
                        {sp}x
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}

          <ScrollView contentContainerStyle={{ padding: 14, gap: 11, paddingBottom: 38 }}>
            {activeTopic && (
              <View style={s.actionStrip}>
                <PressScale
                  onPress={() => void toggleDone(activeTopic.node_id)}
                  style={[
                    s.actionChip,
                    doneNodes.includes(activeTopic.node_id) && { backgroundColor: '#064E3B', borderColor: '#10B981' },
                  ]}
                >
                  <CheckCircle2
                    size={15}
                    color={doneNodes.includes(activeTopic.node_id) ? '#34D399' : '#CBD5E1'}
                  />
                  <Text style={s.actionChipText}>
                    {doneNodes.includes(activeTopic.node_id)
                      ? tr(lang, 'সম্পন্ন ✓', 'Done ✓')
                      : tr(lang, 'সম্পন্ন করুন', 'Mark Done')}
                  </Text>
                </PressScale>

                <PressScale
                  onPress={() => toggleSaved(activeTopic.node_id)}
                  style={[
                    s.actionChip,
                    savedNodes.includes(activeTopic.node_id) && { backgroundColor: '#451A03', borderColor: '#F59E0B' },
                  ]}
                >
                  <Bookmark
                    size={15}
                    color={savedNodes.includes(activeTopic.node_id) ? '#FBBF24' : '#CBD5E1'}
                  />
                  <Text style={s.actionChipText}>
                    {savedNodes.includes(activeTopic.node_id)
                      ? tr(lang, 'সেভ করা', 'Saved')
                      : tr(lang, 'সেভ ক্লাস', 'Save')}
                  </Text>
                </PressScale>

                <PressScale
                  onPress={() => setNotesOpen((v) => !v)}
                  style={[s.actionChip, notesOpen && { backgroundColor: '#1E1B4B', borderColor: '#818CF8' }]}
                >
                  <FileText size={15} color="#A5B4FC" />
                  <Text style={s.actionChipText}>{tr(lang, 'ক্লাস নোট', 'Notes')}</Text>
                </PressScale>

                {activeVideoId ? (
                  <PressScale
                    onPress={() => void Linking.openURL(`https://www.youtube.com/watch?v=${activeVideoId}`)}
                    style={s.actionChip}
                  >
                    <ExternalLink size={15} color="#38BDF8" />
                    <Text style={s.actionChipText}>YouTube</Text>
                  </PressScale>
                ) : null}
              </View>
            )}

            {notesOpen && activeTopic && (
              <View style={s.noteBox}>
                <Text style={{ color: '#A5B4FC', fontSize: 12, fontWeight: '800', marginBottom: 6 }}>
                  {tr(lang, 'এই ক্লাসের নোট লিখে রাখুন (অটো-সেভ হয়)', 'Personal study notes (auto-saved)')}
                </Text>
                <TextInput
                  multiline
                  value={notesMap[activeTopic.node_id] || ''}
                  onChangeText={(txt) => saveTopicNote(activeTopic.node_id, txt)}
                  placeholder={tr(lang, 'সূত্র, শর্টকাট বা গুরুত্বপূর্ণ পয়েন্ট লিখুন…', 'Write key takeaways…')}
                  placeholderTextColor="#64748B"
                  style={s.noteInput}
                />
              </View>
            )}

            {playingMaterial && (
              <View style={s.nowPlaying}>
                <Text style={s.nowTitle}>{playingMaterial.title}</Text>
                {playingMaterial.channel ? <Text style={s.nowChannel}>{playingMaterial.channel}</Text> : null}
              </View>
            )}

            <View style={{ flexDirection: 'row', gap: 10 }}>
              {onStartPractice && activeTopic && (
                <PressScale
                  onPress={() => {
                    const tp = activeTopic;
                    setActiveTopic(null);
                    setActiveVideoId('');
                    onStartPractice(examId, tp.node_id, labelForNode(tp));
                  }}
                  style={[s.modalPracticeBtn, { flex: 1 }]}
                >
                  <Trophy size={16} color="#FFFFFF" />
                  <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13 }}>
                    {tr(lang, 'টপিক এমসিকিউ দিন', 'Practice MCQs')}
                  </Text>
                </PressScale>
              )}

              {onAskMentor && activeTopic && (
                <PressScale
                  onPress={() => {
                    const tp = activeTopic;
                    setActiveTopic(null);
                    setActiveVideoId('');
                    onAskMentor(`${tp.title_bn} (${activeExamObj?.name_bn || ''}) সহজ উদাহরণ ও শর্টকাটসহ বুঝিয়ে দাও`);
                  }}
                  style={[s.modalPracticeBtn, { flex: 1, backgroundColor: '#0F766E' }]}
                >
                  <Sparkles size={16} color="#FFFFFF" />
                  <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13 }}>
                    {tr(lang, 'AI মেন্টরকে বুঝুন', 'Ask AI Mentor')}
                  </Text>
                </PressScale>
              )}
            </View>

            {videos.length > 0 && (
              <>
                <Text style={s.epHead}>
                  {tr(lang, `এই টপিকের সব ক্লাস (${bnNum(videos.length, lang)}টি)`, `Episodes (${videos.length})`)}
                </Text>
                {videos.map((v, i) => {
                  const isCurrent = playingMaterial?.id === v.id;
                  return (
                    <PressScale
                      key={v.id}
                      style={[s.epCard, isCurrent && s.epCardOn]}
                      onPress={() => void resolveAndPlay(v)}
                    >
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={s.epPart}>
                          ▶ {tr(lang, `পর্ব ${bnNum(i + 1, lang)}`, `Part ${i + 1}`)}
                        </Text>
                        {isCurrent && (
                          <Text style={{ color: '#34D399', fontSize: 11.5, fontWeight: '800' }}>
                            {tr(lang, 'চলছে…', 'Playing')}
                          </Text>
                        )}
                      </View>
                      <Text style={s.epTitle} numberOfLines={2}>
                        {v.title}
                      </Text>
                      {v.channel ? <Text style={s.epCh}>{v.channel}</Text> : null}
                    </PressScale>
                  );
                })}
              </>
            )}
          </ScrollView>
        </View>
      </Modal>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: 14, paddingBottom: 34, gap: 11 },
  heroBox: {
    backgroundColor: '#312E81',
    borderRadius: 22,
    padding: 18,
  },
  heroTitle: { color: '#FFFFFF', fontSize: 20, fontWeight: '900' },
  heroSub: { color: '#E0E7FF', fontSize: 12.5, marginTop: 6 },
  countPill: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  countPillText: { color: '#E0E7FF', fontSize: 12, fontWeight: '800' },

  pills: { gap: 8, paddingVertical: 3 },
  pill: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 15, paddingVertical: 9 },
  subPill: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 13, paddingVertical: 8 },

  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 15,
    paddingHorizontal: 13,
    minHeight: 46,
  },
  searchInput: { flex: 1, fontSize: 13.5, paddingVertical: 9 },
  filterVidBtn: {
    borderWidth: 1,
    borderRadius: 15,
    paddingHorizontal: 13,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },

  practiceBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  emptyBox: { borderRadius: 18, borderWidth: 1, padding: 28, alignItems: 'center' },

  subjectCard: { borderRadius: 20, borderWidth: 1, padding: 15, marginBottom: 11 },
  subjectHeading: { fontSize: 15.5, fontWeight: '900' },
  chapterBlock: { borderTopWidth: 1, paddingTop: 11, marginTop: 11, gap: 8 },
  chapterHeading: { fontSize: 13.5, fontWeight: '800', marginBottom: 2 },
  topicRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  vidBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },

  modalTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  modalHead: { color: '#FFFFFF', fontSize: 15, fontWeight: '800', marginTop: 1 },
  closeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#1E293B',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
  },
  closeBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },

  controlDeck: {
    backgroundColor: '#0F172A',
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  transportRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  ctrlBtn: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctrlBtnWide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 38,
    paddingHorizontal: 10,
    borderRadius: 11,
    backgroundColor: '#1E293B',
  },
  ctrlBtnLabel: { color: '#38BDF8', fontSize: 12, fontWeight: '800' },
  ctrlPlayBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 38,
    borderRadius: 11,
    backgroundColor: '#4F46E5',
  },
  speedRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  speedPill: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: '#1E293B',
    alignItems: 'center',
  },
  speedPillOn: { backgroundColor: '#38BDF8' },

  actionStrip: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#131C2E',
    borderWidth: 1,
    borderColor: '#1E293B',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
  },
  actionChipText: { color: '#E2E8F0', fontSize: 12, fontWeight: '700' },

  noteBox: {
    backgroundColor: '#131C2E',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#312E81',
    padding: 12,
  },
  noteInput: {
    minHeight: 74,
    color: '#F8FAFC',
    fontSize: 13.5,
    textAlignVertical: 'top',
  },

  nowPlaying: { backgroundColor: '#131C2E', borderRadius: 14, padding: 13, borderWidth: 1, borderColor: '#1E293B' },
  nowTitle: { color: '#F8FAFC', fontSize: 14.5, fontWeight: '800' },
  nowChannel: { color: '#94A3B8', fontSize: 12, marginTop: 3 },

  modalPracticeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#4F46E5',
    borderRadius: 13,
    paddingVertical: 13,
    paddingHorizontal: 10,
  },
  epHead: { color: '#CBD5E1', fontSize: 13, fontWeight: '800', marginTop: 4 },
  epCard: {
    backgroundColor: '#131C2E',
    borderRadius: 13,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  epCardOn: { borderColor: '#38BDF8', backgroundColor: '#0F2942' },
  epPart: { color: '#38BDF8', fontSize: 11.5, fontWeight: '800', marginBottom: 3 },
  epTitle: { color: '#F8FAFC', fontSize: 13.5, fontWeight: '700' },
  epCh: { color: '#94A3B8', fontSize: 11.5, marginTop: 3 },
});
