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
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FastForward,
  FileText,
  GraduationCap,
  Layers,
  Play,
  Rewind,
  Search,
  SkipBack,
  SkipForward,
  Trophy,
  X,
} from 'lucide-react-native';
import { apiFetch, bnNum } from './api';
import { youtubeEmbedHtml } from './mediaHtml';
import {
  AnimatedBar,
  CountUp,
  FloatingOrb,
  GradientBox,
  PressScale,
  Reveal,
  Skeleton,
} from './motion';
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
const SPEEDS = [1, 1.25, 1.5, 2, 0.75] as const;

export function AcademyScreen({
  token,
  theme,
  lang,
  onStartPractice,
}: {
  token: string;
  theme: AppTheme;
  lang: Lang;
  onStartPractice?: (examId: string, nodeId: string, topicTitle: string) => void;
  onAskMentor?: (prompt: string) => void;
}) {
  const playerWebRef = useRef<any>(null);

  const [exams, setExams] = useState<Exam[]>([]);
  const [examId, setExamId] = useState('exam_bcs');
  const [examSheetOpen, setExamSheetOpen] = useState(false);

  const [nodes, setNodes] = useState<Node[]>([]);
  const [tree, setTree] = useState<Node[]>([]);
  const [track, setTrack] = useState<TrackMeta | null>(null);
  const [indexItems, setIndexItems] = useState<IndexItem[]>([]);
  const [subtrack, setSubtrack] = useState('');
  const [search, setSearch] = useState('');
  const [onlySaved, setOnlySaved] = useState(false);
  const [expandedSubjectId, setExpandedSubjectId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [doneNodes, setDoneNodes] = useState<string[]>([]);
  const [savedNodes, setSavedNodes] = useState<string[]>([]);
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});

  // Video Classroom Modal state
  const [activeTopic, setActiveTopic] = useState<Node | null>(null);
  const [videos, setVideos] = useState<Material[]>([]);
  const [playingMaterial, setPlayingMaterial] = useState<Material | null>(null);
  const [activeVideoId, setActiveVideoId] = useState<string>('');
  const [speedIdx, setSpeedIdx] = useState<number>(0);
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

  useEffect(() => {
    let active = true;
    setLoading(true);
    setSubtrack('');
    setExpandedSubjectId(null);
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
        const nextNodes = Array.isArray(syl.nodes) ? syl.nodes : [];
        const nextTree = Array.isArray(syl.tree) ? syl.tree : [];
        setNodes(nextNodes);
        setTree(nextTree);
        setTrack(lib.track || null);
        setIndexItems(Array.isArray(lib.items) ? lib.items : []);
        const firstSub = nextTree[0] || nextNodes.find((n) => !n.parent_id || n.node_type === 'subject');
        if (firstSub) setExpandedSubjectId(firstSub.node_id);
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
      if (onlySaved && !savedNodes.includes(t.node_id)) return false;
      if (!q) return true;
      return `${t.title_bn} ${t.title_en} ${parentText}`.toLowerCase().includes(q);
    };

    const groups = baseSubjects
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
              passFilter(t, `${subj.title_bn} ${child.title_bn} ${child.title_en}`)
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
          chapters.unshift({
            id: `${subj.node_id}-general`,
            title_bn: 'মূল পাঠসমূহ',
            title_en: 'Core Lessons',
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

        const classCount = chapters.reduce(
          (sum, c) => sum + c.topics.reduce((acc, t) => acc + (videoCountByNode.get(t.node_id) || 0), 0),
          0
        );
        const doneCount = chapters.reduce(
          (sum, c) => sum + c.topics.filter((t) => doneNodes.includes(t.node_id)).length,
          0
        );
        const topicCount = chapters.reduce((sum, c) => sum + c.topics.length, 0);

        return { subject: subj, chapters, classCount, doneCount, topicCount };
      })
      .filter((g) => g.chapters.length > 0);

    return { structuredSubjects: groups, flatTopics: allOrderedTopics };
  }, [tree, nodes, activeSub, search, onlySaved, videoCountByNode, savedNodes, doneNodes]);

  const resolveAndPlay = useCallback(
    async (mat: Material) => {
      setPlayingMaterial(mat);
      setPlaybackErr('');
      setSpeedIdx(0);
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
          setPlaybackErr(tr(lang, 'এই ভিডিওটি এখন চালু করা যাচ্ছে না।', 'Video playback unavailable.'));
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
    async (topic: Node) => {
      setActiveTopic(topic);
      setVideos([]);
      setPlayingMaterial(null);
      setActiveVideoId('');
      setPlaybackErr('');
      setNotesOpen(false);
      setLoadingLesson(true);
      try {
        const res = await apiFetch<{ items?: Material[] }>(
          `/academy/library?mode=lesson&exam_id=${encodeURIComponent(examId)}&nodes=${encodeURIComponent(topic.node_id)}&member=1`,
          token
        );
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
    },
    [examId, token, resolveAndPlay]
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

  const cycleSpeed = () => {
    const nextIdx = (speedIdx + 1) % SPEEDS.length;
    const rate = SPEEDS[nextIdx];
    setSpeedIdx(nextIdx);
    execPlayerJs(`window.__jmSetRate && window.__jmSetRate(${rate})`);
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

  const examCompletedCount = useMemo(() => {
    const nodeSet = new Set(nodes.map((n) => n.node_id));
    return doneNodes.filter((id) => nodeSet.has(id)).length;
  }, [nodes, doneNodes]);

  const progressPct = useMemo(() => {
    const denom = Math.max(1, flatTopics.length || 1);
    return Math.min(100, Math.round((examCompletedCount / denom) * 100));
  }, [examCompletedCount, flatTopics.length]);

  const activeExamObj = exams.find((e) => e.exam_id === examId);
  const currentSpeed = SPEEDS[speedIdx];

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScrollView contentContainerStyle={s.wrap} showsVerticalScrollIndicator={false}>
        {/* Clean Masterclass Course Header — Tap to Switch Exam */}
        <Reveal delay={0} distance={14}>
          <GradientBox colors={['#090D20', '#1B2559', '#1E3A8A']} style={s.heroCard}>
            <FloatingOrb size={150} color="#6366F1" top={-55} right={-35} opacity={0.3} />

            <View style={s.heroTopRow}>
              <PressScale
                onPress={() => setExamSheetOpen(true)}
                style={s.examPickerBtn}
              >
                <GraduationCap size={15} color="#A5F3FC" />
                <Text style={s.examPickerLabel} numberOfLines={1}>
                  {activeExamObj ? (lang === 'en' ? activeExamObj.name_en : activeExamObj.name_bn) : 'বিসিএস প্রিলিমিনারি'}
                </Text>
                <ChevronDown size={15} color="#A5F3FC" />
              </PressScale>

              <View style={s.classCountBadge}>
                <CountUp
                  value={totalVideoClasses}
                  format={(n) => `${bnNum(n, lang)}টি ক্লাস`}
                  style={s.classCountText}
                />
              </View>
            </View>

            <View style={s.progressRow}>
              <Text style={s.progressText}>
                {bnNum(structuredSubjects.length, lang)}টি বিষয় · সম্পন্ন {bnNum(examCompletedCount, lang)}/{bnNum(flatTopics.length, lang)} টপিক
              </Text>
              <Text style={s.progressPctText}>{bnNum(progressPct, lang)}%</Text>
            </View>
            <AnimatedBar percent={progressPct} color="#34D399" track="rgba(255,255,255,0.16)" />
          </GradientBox>
        </Reveal>

        {/* Unit / Track Switcher (ONLY shown when exam actually has multiple units like University/Medical) */}
        {subtracks.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.unitRow}>
            <PressScale
              onPress={() => setSubtrack('')}
              style={[
                s.unitChip,
                {
                  backgroundColor: !subtrack ? theme.primary : theme.card,
                  borderColor: !subtrack ? theme.primary : theme.border,
                },
              ]}
            >
              <Text style={{ color: !subtrack ? '#FFFFFF' : theme.textSub, fontSize: 12, fontWeight: '800' }}>
                সব ইউনিট
              </Text>
            </PressScale>
            {subtracks.map((st) => {
              const on = subtrack === st.key;
              return (
                <PressScale
                  key={st.key}
                  onPress={() => setSubtrack(st.key)}
                  style={[
                    s.unitChip,
                    {
                      backgroundColor: on ? theme.primary : theme.card,
                      borderColor: on ? theme.primary : theme.border,
                    },
                  ]}
                >
                  <Text style={{ color: on ? '#FFFFFF' : theme.textSub, fontSize: 12, fontWeight: '800' }}>
                    {lang === 'en' ? st.title_en : st.title_bn}
                  </Text>
                </PressScale>
              );
            })}
          </ScrollView>
        )}

        {/* Single Clean Search + Saved Filter Bar */}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={[s.searchBar, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Search size={16} color={theme.textMuted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="বিষয়, অধ্যায় বা ক্লাস খুঁজুন…"
              placeholderTextColor={theme.textMuted}
              style={[s.searchInput, { color: theme.text }]}
            />
            {Boolean(search) && (
              <Pressable onPress={() => setSearch('')} hitSlop={8}>
                <X size={15} color={theme.textMuted} />
              </Pressable>
            )}
          </View>

          <PressScale
            onPress={() => setOnlySaved((v) => !v)}
            style={[
              s.savedToggleBtn,
              {
                backgroundColor: onlySaved ? theme.warningBg : theme.card,
                borderColor: onlySaved ? theme.warning : theme.border,
              },
            ]}
          >
            <Bookmark
              size={17}
              color={onlySaved ? theme.warning : theme.textSub}
              fill={onlySaved ? theme.warning : 'transparent'}
            />
          </PressScale>
        </View>

        {/* Clean Subject Accordions -> Chapters -> Numbered Video Lessons */}
        {loading ? (
          <View style={{ gap: 10 }}>
            <Skeleton height={82} color={theme.chipBg} />
            <Skeleton height={82} color={theme.chipBg} />
            <Skeleton height={82} color={theme.chipBg} />
          </View>
        ) : structuredSubjects.length === 0 ? (
          <View style={[s.emptyBox, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <BookOpen size={24} color={theme.textMuted} />
            <Text style={{ color: theme.textMuted, marginTop: 8, fontWeight: '700', fontSize: 13 }}>
              {onlySaved ? 'বুকমার্ক করা কোনো ক্লাস নেই।' : 'এই নামে কোনো টপিক পাওয়া যায়নি।'}
            </Text>
          </View>
        ) : (
          structuredSubjects.map(({ subject, chapters, classCount, doneCount, topicCount }, sIdx) => {
            const isSearching = Boolean(search.trim()) || onlySaved;
            const isOpen = isSearching || expandedSubjectId === subject.node_id;
            const idxBadge = sIdx + 1 < 10 ? `০${bnNum(sIdx + 1, 'bn')}` : bnNum(sIdx + 1, 'bn');

            return (
              <Reveal key={subject.node_id} index={sIdx} distance={14} duration={420}>
                <View
                  style={[
                    s.subjectCard,
                    {
                      backgroundColor: theme.card,
                      borderColor: isOpen ? theme.primary : theme.border,
                    },
                  ]}
                >
                  <Pressable
                    onPress={() =>
                      setExpandedSubjectId((cur) => (cur === subject.node_id ? null : subject.node_id))
                    }
                    style={s.subjectHeader}
                  >
                    <View
                      style={[
                        s.subjectNumBadge,
                        { backgroundColor: isOpen ? theme.primary : theme.primarySoft },
                      ]}
                    >
                      <Text
                        style={{
                          color: isOpen ? '#FFFFFF' : theme.primary,
                          fontSize: 13,
                          fontWeight: '900',
                        }}
                      >
                        {idxBadge}
                      </Text>
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text style={[s.subjectTitle, { color: theme.text }]} numberOfLines={2}>
                        {lang === 'en' ? subject.title_en : subject.title_bn}
                      </Text>
                      <Text style={{ color: theme.textMuted, fontSize: 11.5, marginTop: 2, fontWeight: '600' }}>
                        {bnNum(topicCount, 'bn')}টি টপিক · {bnNum(classCount, 'bn')}টি ভিডিও
                        {doneCount > 0 ? ` · ✓ ${bnNum(doneCount, 'bn')} সম্পন্ন` : ''}
                      </Text>
                    </View>

                    {isOpen ? (
                      <ChevronDown size={18} color={theme.primary} />
                    ) : (
                      <ChevronRight size={18} color={theme.textMuted} />
                    )}
                  </Pressable>

                  {isOpen && (
                    <View style={[s.subjectBody, { borderTopColor: theme.border }]}>
                      {chapters.map((ch) => (
                        <View key={ch.id} style={s.chapterSection}>
                          {chapters.length > 1 && (
                            <View style={s.chapterHeaderRow}>
                              <Layers size={12} color={theme.primary} />
                              <Text style={[s.chapterTitle, { color: theme.primary }]}>
                                {lang === 'en' ? ch.title_en : ch.title_bn}
                              </Text>
                            </View>
                          )}

                          {ch.topics.map((tp, tIdx) => {
                            const vidCount = videoCountByNode.get(tp.node_id) || 0;
                            const isDone = doneNodes.includes(tp.node_id);
                            return (
                              <PressScale
                                key={tp.node_id}
                                onPress={() => void openTopic(tp)}
                                style={[
                                  s.lessonRow,
                                  {
                                    backgroundColor: isDone ? theme.successBg : theme.cardAlt,
                                    borderColor: isDone ? theme.success : theme.border,
                                  },
                                ]}
                              >
                                <View
                                  style={[
                                    s.lessonDot,
                                    {
                                      backgroundColor: isDone
                                        ? theme.success
                                        : vidCount > 0
                                          ? theme.primarySoft
                                          : theme.chipBg,
                                    },
                                  ]}
                                >
                                  {isDone ? (
                                    <CheckCircle2 size={14} color="#FFFFFF" />
                                  ) : (
                                    <Text
                                      style={{
                                        color: vidCount > 0 ? theme.primary : theme.textMuted,
                                        fontSize: 11,
                                        fontWeight: '900',
                                      }}
                                    >
                                      {bnNum(tIdx + 1, 'bn')}
                                    </Text>
                                  )}
                                </View>

                                <Text
                                  style={[s.lessonTitle, { color: theme.text }]}
                                  numberOfLines={2}
                                >
                                  {lang === 'en' ? tp.title_en : tp.title_bn}
                                </Text>

                                {vidCount > 0 ? (
                                  <View style={[s.playBadge, { backgroundColor: theme.primary }]}>
                                    <Play size={10} color="#FFFFFF" fill="#FFFFFF" />
                                    <Text style={s.playBadgeText}>{bnNum(vidCount, 'bn')}</Text>
                                  </View>
                                ) : (
                                  <ChevronRight size={15} color={theme.textMuted} />
                                )}
                              </PressScale>
                            );
                          })}
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              </Reveal>
            );
          })
        )}
      </ScrollView>

      {/* ────────────── 16-EXAM COURSE PICKER BOTTOM SHEET ────────────── */}
      <Modal
        visible={examSheetOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setExamSheetOpen(false)}
      >
        <View style={s.sheetBackdrop}>
          <Pressable style={{ flex: 1 }} onPress={() => setExamSheetOpen(false)} />
          <View style={[s.sheetCard, { backgroundColor: theme.card }]}>
            <View style={s.sheetHead}>
              <Text style={{ color: theme.text, fontSize: 16.5, fontWeight: '900' }}>
                পরীক্ষার কোর্স নির্বাচন করুন ({bnNum(exams.length, 'bn')}টি)
              </Text>
              <Pressable
                onPress={() => setExamSheetOpen(false)}
                style={[s.sheetClose, { backgroundColor: theme.chipBg }]}
              >
                <X size={16} color={theme.text} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 430 }} showsVerticalScrollIndicator={false}>
              {exams.map((ex) => {
                const active = ex.exam_id === examId;
                return (
                  <PressScale
                    key={ex.exam_id}
                    onPress={() => {
                      setExamId(ex.exam_id);
                      setExamSheetOpen(false);
                    }}
                    style={[
                      s.examOptionRow,
                      {
                        backgroundColor: active ? theme.primarySoft : theme.cardAlt,
                        borderColor: active ? theme.primary : theme.border,
                      },
                    ]}
                  >
                    <GraduationCap size={17} color={active ? theme.primary : theme.textSub} />
                    <Text
                      style={{
                        flex: 1,
                        color: active ? theme.primary : theme.text,
                        fontSize: 14,
                        fontWeight: active ? '900' : '700',
                      }}
                    >
                      {lang === 'en' ? ex.name_en : ex.name_bn}
                    </Text>
                    {active && <CheckCircle2 size={17} color={theme.primary} />}
                  </PressScale>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ────────────── CLEAN CINEMA VIDEO CLASSROOM MODAL ────────────── */}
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
            backgroundColor: '#070B16',
            paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 28) + 4 : 38,
          }}
        >
          {/* Minimal Cinema Top Bar */}
          <View style={s.cinemaTop}>
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text style={{ color: '#38BDF8', fontSize: 11, fontWeight: '800' }} numberOfLines={1}>
                {activeExamObj?.name_bn || 'JobMama Academy'}
              </Text>
              <Text style={s.cinemaTitle} numberOfLines={1}>
                {activeTopic?.title_bn}
              </Text>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {activeTopic && (
                <Pressable
                  onPress={() => toggleSaved(activeTopic.node_id)}
                  style={s.cinemaIconBtn}
                >
                  <Bookmark
                    size={16}
                    color={savedNodes.includes(activeTopic.node_id) ? '#FBBF24' : '#CBD5E1'}
                    fill={savedNodes.includes(activeTopic.node_id) ? '#FBBF24' : 'transparent'}
                  />
                </Pressable>
              )}
              {activeVideoId ? (
                <Pressable
                  onPress={() => void Linking.openURL(`https://www.youtube.com/watch?v=${activeVideoId}`)}
                  style={s.cinemaIconBtn}
                >
                  <ExternalLink size={15} color="#38BDF8" />
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => {
                  setActiveTopic(null);
                  setActiveVideoId('');
                }}
                style={s.cinemaCloseBtn}
              >
                <X size={16} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>

          {/* 16:9 Edge-to-Edge Video Stage */}
          <View style={{ height: 230, backgroundColor: '#000000', justifyContent: 'center' }}>
            {loadingLesson || playbackBusy ? (
              <View style={{ alignItems: 'center', gap: 8 }}>
                <ActivityIndicator color="#38BDF8" size="large" />
                <Text style={{ color: '#94A3B8', fontSize: 12 }}>ভিডিও ক্লাস লোড হচ্ছে…</Text>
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
                style={{ flex: 1, backgroundColor: '#000000' }}
                allowsFullscreenVideo
                allowsInlineMediaPlayback
                mediaPlaybackRequiresUserAction={false}
                javaScriptEnabled
                domStorageEnabled
              />
            ) : (
              <View style={{ padding: 22, alignItems: 'center' }}>
                <Text style={{ color: '#CBD5E1', fontSize: 13, textAlign: 'center', lineHeight: 20 }}>
                  {playbackErr || 'এই টপিকের ভিডিও শীঘ্রই যুক্ত হচ্ছে। নিচে টপিকভিত্তিক MCQ অনুশীলন করুন।'}
                </Text>
              </View>
            )}
          </View>

          {/* Single Balanced Transport Strip */}
          {Boolean(activeVideoId) && (
            <View style={s.transportBar}>
              <PressScale onPress={() => stepLesson(-1)} style={s.tBtn}>
                <SkipBack size={15} color="#CBD5E1" />
              </PressScale>
              <PressScale
                onPress={() => execPlayerJs('window.__jmSeekBy && window.__jmSeekBy(-10)')}
                style={s.tSeekBtn}
              >
                <Rewind size={14} color="#38BDF8" />
                <Text style={s.tSeekText}>১০সে</Text>
              </PressScale>
              <PressScale
                onPress={() => execPlayerJs('window.__jmTogglePlay && window.__jmTogglePlay()')}
                style={s.tPlayPill}
              >
                <Play size={15} color="#FFFFFF" />
                <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>প্লে / পজ</Text>
              </PressScale>
              <PressScale
                onPress={() => execPlayerJs('window.__jmSeekBy && window.__jmSeekBy(10)')}
                style={s.tSeekBtn}
              >
                <Text style={s.tSeekText}>১০সে</Text>
                <FastForward size={14} color="#38BDF8" />
              </PressScale>
              <PressScale onPress={() => stepLesson(1)} style={s.tBtn}>
                <SkipForward size={15} color="#CBD5E1" />
              </PressScale>
              <PressScale onPress={cycleSpeed} style={s.tSpeedBtn}>
                <Text style={{ color: '#0F172A', fontSize: 11.5, fontWeight: '900' }}>
                  {currentSpeed}x
                </Text>
              </PressScale>
            </View>
          )}

          <ScrollView contentContainerStyle={{ padding: 14, gap: 12, paddingBottom: 34 }}>
            {playingMaterial && (
              <View style={s.lectureMetaCard}>
                <Text style={s.lectureTitle}>{playingMaterial.title}</Text>
                {playingMaterial.channel ? (
                  <Text style={s.lectureChannel}>{playingMaterial.channel}</Text>
                ) : null}
              </View>
            )}

            {/* Clean 3-Action Row: Done, Topic MCQ, Notes */}
            {activeTopic && (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <PressScale
                  onPress={() => void toggleDone(activeTopic.node_id)}
                  style={[
                    s.primaryActionBtn,
                    {
                      backgroundColor: doneNodes.includes(activeTopic.node_id) ? '#059669' : '#1E293B',
                      flex: 1,
                    },
                  ]}
                >
                  <CheckCircle2 size={15} color="#FFFFFF" />
                  <Text style={s.primaryActionText}>
                    {doneNodes.includes(activeTopic.node_id) ? 'সম্পন্ন ✓' : 'সম্পন্ন করুন'}
                  </Text>
                </PressScale>

                {onStartPractice && (
                  <PressScale
                    onPress={() => {
                      const tp = activeTopic;
                      setActiveTopic(null);
                      setActiveVideoId('');
                      onStartPractice(examId, tp.node_id, tp.title_bn);
                    }}
                    style={[s.primaryActionBtn, { backgroundColor: '#4F46E5', flex: 1.15 }]}
                  >
                    <Trophy size={15} color="#FFFFFF" />
                    <Text style={s.primaryActionText}>টপিক MCQ দিন</Text>
                  </PressScale>
                )}

                <PressScale
                  onPress={() => setNotesOpen((v) => !v)}
                  style={[
                    s.noteToggleBtn,
                    notesOpen && { borderColor: '#818CF8', backgroundColor: '#1E1B4B' },
                  ]}
                >
                  <FileText size={15} color="#A5B4FC" />
                </PressScale>
              </View>
            )}

            {notesOpen && activeTopic && (
              <View style={s.noteCard}>
                <Text style={{ color: '#A5B4FC', fontSize: 12, fontWeight: '800', marginBottom: 6 }}>
                  ব্যক্তিগত ক্লাস নোট (স্বয়ংক্রিয়ভাবে সংরক্ষিত হয়)
                </Text>
                <TextInput
                  multiline
                  value={notesMap[activeTopic.node_id] || ''}
                  onChangeText={(txt) => saveTopicNote(activeTopic.node_id, txt)}
                  placeholder="গুরুত্বপূর্ণ সূত্র বা পয়েন্ট লিখে রাখুন…"
                  placeholderTextColor="#64748B"
                  style={s.noteInput}
                />
              </View>
            )}

            {/* Episode list ONLY when topic has multiple video parts */}
            {videos.length > 1 && (
              <View style={{ gap: 8 }}>
                <Text style={{ color: '#94A3B8', fontSize: 12, fontWeight: '800' }}>
                  এই টপিকের সব পর্ব ({bnNum(videos.length, 'bn')}টি)
                </Text>
                {videos.map((v, i) => {
                  const on = playingMaterial?.id === v.id;
                  return (
                    <PressScale
                      key={v.id}
                      onPress={() => void resolveAndPlay(v)}
                      style={[s.epItem, on && s.epItemActive]}
                    >
                      <View style={[s.epBadge, on && { backgroundColor: '#38BDF8' }]}>
                        <Text style={{ color: on ? '#0F172A' : '#94A3B8', fontSize: 11, fontWeight: '900' }}>
                          {bnNum(i + 1, 'bn')}
                        </Text>
                      </View>
                      <Text style={{ color: '#F1F5F9', fontSize: 13, fontWeight: '700', flex: 1 }} numberOfLines={2}>
                        {v.title}
                      </Text>
                    </PressScale>
                  );
                })}
              </View>
            )}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { padding: 14, paddingBottom: 30, gap: 11 },
  heroCard: { borderRadius: 22, padding: 16 },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  examPickerBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.13)',
    borderWidth: 1,
    borderColor: 'rgba(165,243,252,0.28)',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  examPickerLabel: { flex: 1, color: '#FFFFFF', fontSize: 14.5, fontWeight: '900' },
  classCountBadge: {
    backgroundColor: 'rgba(52,211,153,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  classCountText: { color: '#6EE7B7', fontSize: 11.5, fontWeight: '900' },
  progressRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  progressText: { color: '#CBD5E1', fontSize: 11.5, fontWeight: '700' },
  progressPctText: { color: '#34D399', fontSize: 11.5, fontWeight: '900' },

  unitRow: { gap: 7, paddingVertical: 2 },
  unitChip: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 7 },

  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
  },
  searchInput: { flex: 1, fontSize: 13.5, paddingVertical: 9 },
  savedToggleBtn: {
    width: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  emptyBox: { borderRadius: 18, borderWidth: 1, padding: 26, alignItems: 'center' },

  subjectCard: { borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  subjectHeader: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 13 },
  subjectNumBadge: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  subjectTitle: { fontSize: 14.5, fontWeight: '900', lineHeight: 20 },
  subjectBody: { borderTopWidth: 1, paddingHorizontal: 12, paddingBottom: 12, paddingTop: 8, gap: 10 },

  chapterSection: { gap: 6 },
  chapterHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2, marginBottom: 2 },
  chapterTitle: { fontSize: 12, fontWeight: '800' },

  lessonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 13,
    paddingHorizontal: 11,
    paddingVertical: 10,
  },
  lessonDot: { width: 25, height: 25, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  lessonTitle: { flex: 1, fontSize: 13.2, fontWeight: '700', lineHeight: 19 },
  playBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 9,
  },
  playBadgeText: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '900' },

  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.58)', justifyContent: 'flex-end' },
  sheetCard: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, paddingBottom: 26 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  sheetClose: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  examOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 13,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 7,
  },

  cinemaTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  cinemaTitle: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '800', marginTop: 1 },
  cinemaIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: '#151E32',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cinemaCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },

  transportBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: '#0F172A',
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  tBtn: {
    width: 35,
    height: 35,
    borderRadius: 10,
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tSeekBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 35,
    paddingHorizontal: 9,
    borderRadius: 10,
    backgroundColor: '#1E293B',
  },
  tSeekText: { color: '#38BDF8', fontSize: 11.5, fontWeight: '800' },
  tPlayPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 35,
    borderRadius: 10,
    backgroundColor: '#4F46E5',
  },
  tSpeedBtn: {
    height: 35,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: '#38BDF8',
    alignItems: 'center',
    justifyContent: 'center',
  },

  lectureMetaCard: {
    backgroundColor: '#111827',
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  lectureTitle: { color: '#F8FAFC', fontSize: 14, fontWeight: '800', lineHeight: 20 },
  lectureChannel: { color: '#94A3B8', fontSize: 11.5, marginTop: 3 },

  primaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 10,
  },
  primaryActionText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' },
  noteToggleBtn: {
    width: 42,
    borderRadius: 12,
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
  },

  noteCard: {
    backgroundColor: '#111827',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#3730A3',
    padding: 12,
  },
  noteInput: { minHeight: 76, color: '#F8FAFC', fontSize: 13.5, textAlignVertical: 'top' },

  epItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#1F2937',
    borderRadius: 12,
    padding: 11,
  },
  epItemActive: { borderColor: '#38BDF8', backgroundColor: '#0F253A' },
  epBadge: {
    width: 24,
    height: 24,
    borderRadius: 7,
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
