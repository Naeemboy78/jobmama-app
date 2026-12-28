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
  ArrowLeft,
  Award,
  Bookmark,
  BookOpen,
  BriefcaseBusiness,
  Building2,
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
  ShieldCheck,
  SkipBack,
  SkipForward,
  Sparkles,
  Target,
  Trophy,
  X,
} from 'lucide-react-native';
import { apiFetch, bnNum } from './api';
import { KeyboardSafeScroll } from './keyboardSafe';
import { youtubeEmbedHtml } from './mediaHtml';
import {
  AnimatedBar,
  BlinkingDot,
  CountUp,
  FloatingOrb,
  GradientBox,
  PressScale,
  Reveal,
  ShimmerSweep,
  Skeleton,
} from './motion';
import { type AppTheme, type Lang } from './theme';

type Exam = {
  exam_id: string;
  name_bn: string;
  name_en: string;
  category: string;
  description_bn?: string;
};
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
const LAST_EXAM_KEY = 'jm-academy-last-exam-v1';
const SPEEDS = [1, 1.25, 1.5, 2, 0.75] as const;

const FALLBACK_COURSES: Exam[] = [
  { exam_id: 'exam_bcs', name_bn: 'বিসিএস প্রিলিমিনারি', name_en: 'BCS Preliminary', category: 'government' },
  { exam_id: 'exam_bcs_written', name_bn: 'বিসিএস লিখিত', name_en: 'BCS Written', category: 'government' },
  { exam_id: 'exam_bank', name_bn: 'ব্যাংক জব প্রস্তুতি', name_en: 'Bank Job', category: 'bank' },
  { exam_id: 'exam_bangladesh_bank', name_bn: 'বাংলাদেশ ব্যাংক (AD / Officer)', name_en: 'Bangladesh Bank', category: 'bank' },
  { exam_id: 'exam_combined_bank', name_bn: 'সমন্বিত ব্যাংক পরীক্ষা', name_en: 'Combined Bank', category: 'bank' },
  { exam_id: 'exam_primary', name_bn: 'প্রাইমারি শিক্ষক নিয়োগ', name_en: 'Primary Teacher', category: 'teaching' },
  { exam_id: 'exam_ntrca', name_bn: 'এনটিআরসিএ শিক্ষক নিবন্ধন', name_en: 'NTRCA', category: 'teaching' },
  { exam_id: 'exam_bpsc', name_bn: 'বিপিএসসি নন-ক্যাডার', name_en: 'BPSC Non-Cadre', category: 'government' },
  { exam_id: 'exam_ministry', name_bn: 'মন্ত্রণালয় ও অধিদপ্তর নিয়োগ', name_en: 'Ministry & Directorate', category: 'government' },
  { exam_id: 'exam_railway', name_bn: 'বাংলাদেশ রেলওয়ে নিয়োগ', name_en: 'Bangladesh Railway', category: 'government' },
  { exam_id: 'exam_police', name_bn: 'পুলিশ ও প্রতিরক্ষা নিয়োগ', name_en: 'Police & Defence', category: 'defence' },
  { exam_id: 'exam_govt', name_bn: 'সরকারি চাকরি সাধারণ প্রস্তুতি', name_en: 'Govt Job Prep', category: 'government' },
  { exam_id: 'exam_private', name_bn: 'বেসরকারি চাকরি প্রস্তুতি', name_en: 'Private Job Prep', category: 'private' },
  { exam_id: 'exam_health_admission', name_bn: 'মেডিকেল ও নার্সিং ভর্তি', name_en: 'Medical & Nursing', category: 'admission' },
  { exam_id: 'exam_university', name_bn: 'বিশ্ববিদ্যালয় ভর্তি প্রস্তুতি', name_en: 'University Admission', category: 'admission' },
  { exam_id: 'exam_other', name_bn: 'অন্যান্য প্রতিযোগিতামূলক পরীক্ষা', name_en: 'Other Competitive Exams', category: 'other' },
];

function getCourseTheme(examId: string) {
  if (examId.includes('bcs')) {
    return { tag: 'ক্যাডার ও বিসিএস ট্র্যাক', accent: '#4F46E5', soft: 'rgba(79,70,229,0.13)', Icon: Award };
  }
  if (examId.includes('bank')) {
    return { tag: 'ব্যাংকিং ক্যারিয়ার ট্র্যাক', accent: '#059669', soft: 'rgba(5,150,105,0.13)', Icon: Building2 };
  }
  if (examId.includes('primary') || examId.includes('ntrca')) {
    return { tag: 'শিক্ষক নিয়োগ ট্র্যাক', accent: '#0284C7', soft: 'rgba(2,132,199,0.13)', Icon: BookOpen };
  }
  if (examId.includes('health') || examId.includes('university')) {
    return { tag: 'ভর্তি প্রস্তুতি ট্র্যাক', accent: '#9333EA', soft: 'rgba(147,51,234,0.13)', Icon: GraduationCap };
  }
  if (examId.includes('police') || examId.includes('railway') || examId.includes('ministry') || examId.includes('bpsc')) {
    return { tag: 'সরকারি অধিদপ্তর ট্র্যাক', accent: '#D97706', soft: 'rgba(217,119,6,0.13)', Icon: ShieldCheck };
  }
  return { tag: 'পূর্ণাঙ্গ চাকরি প্রস্তুতি', accent: '#2563EB', soft: 'rgba(37,99,235,0.13)', Icon: BriefcaseBusiness };
}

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

  // Stage 1: Course Selection Gateway ("আপনি কোন বিষয়ে প্রস্তুতি নিবেন?") -> Stage 2: Sequential Classroom
  const [stage, setStage] = useState<'gateway' | 'classroom'>('gateway');
  const [exams, setExams] = useState<Exam[]>(FALLBACK_COURSES);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [courseSearch, setCourseSearch] = useState('');
  const [lastExamId, setLastExamId] = useState<string | null>(null);
  const [examId, setExamId] = useState('exam_bcs');

  const [nodes, setNodes] = useState<Node[]>([]);
  const [tree, setTree] = useState<Node[]>([]);
  const [track, setTrack] = useState<TrackMeta | null>(null);
  const [indexItems, setIndexItems] = useState<IndexItem[]>([]);
  const [subtrack, setSubtrack] = useState('');
  const [search, setSearch] = useState('');
  const [onlySaved, setOnlySaved] = useState(false);
  const [expandedSubjectId, setExpandedSubjectId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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
        const [dRaw, sRaw, nRaw, lastRaw] = await Promise.all([
          AsyncStorage.getItem(DONE_STORE_KEY),
          AsyncStorage.getItem(SAVED_STORE_KEY),
          AsyncStorage.getItem(NOTES_STORE_KEY),
          AsyncStorage.getItem(LAST_EXAM_KEY),
        ]);
        if (dRaw) setDoneNodes(JSON.parse(dRaw));
        if (sRaw) setSavedNodes(JSON.parse(sRaw));
        if (nRaw) setNotesMap(JSON.parse(nRaw));
        if (lastRaw) setLastExamId(lastRaw);
      } catch {
        /* ignore */
      }
    })();
  }, []);

  useEffect(() => {
    void (async () => {
      setCatalogLoading(true);
      try {
        const res = await apiFetch<{ exams?: Exam[] }>('/academy/catalog', token);
        if (Array.isArray(res.exams) && res.exams.length > 0) {
          setExams(res.exams);
        }
      } catch {
        /* keep fallback courses */
      } finally {
        setCatalogLoading(false);
      }
    })();
  }, [token]);

  const enterCourse = useCallback((selectedId: string) => {
    setExamId(selectedId);
    setLastExamId(selectedId);
    setSearch('');
    setOnlySaved(false);
    setStage('classroom');
    void AsyncStorage.setItem(LAST_EXAM_KEY, selectedId).catch(() => {});
  }, []);

  useEffect(() => {
    if (stage !== 'classroom') return;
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
  }, [examId, stage, token]);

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
    let runningSeq = 0;

    const passFilter = (t: Node, parentText: string) => {
      if (onlySaved && !savedNodes.includes(t.node_id)) return false;
      if (!q) return true;
      return `${t.title_bn} ${t.title_en} ${parentText}`.toLowerCase().includes(q);
    };

    const groups = baseSubjects
      .map((subj) => {
        const direct = getChildren(subj);
        const chapters: {
          id: string;
          title_bn: string;
          title_en: string;
          topics: { node: Node; seq: number }[];
        }[] = [];
        const looseTopics: { node: Node; seq: number }[] = [];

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
              const numbered = leaves.map((lf) => {
                runningSeq += 1;
                allOrderedTopics.push(lf);
                return { node: lf, seq: runningSeq };
              });
              chapters.push({
                id: child.node_id,
                title_bn: child.title_bn,
                title_en: child.title_en,
                topics: numbered,
              });
            }
          } else if (passFilter(child, `${subj.title_bn} ${subj.title_en}`)) {
            runningSeq += 1;
            allOrderedTopics.push(child);
            looseTopics.push({ node: child, seq: runningSeq });
          }
        }

        if (looseTopics.length) {
          chapters.unshift({
            id: `${subj.node_id}-general`,
            title_bn: 'ধারাবাহিক মূল পাঠসমূহ',
            title_en: 'Core Sequential Lessons',
            topics: looseTopics,
          });
        }

        if (!direct.length && (videoCountByNode.get(subj.node_id) || 0) > 0 && passFilter(subj, '')) {
          runningSeq += 1;
          allOrderedTopics.push(subj);
          chapters.push({
            id: `${subj.node_id}-self`,
            title_bn: subj.title_bn,
            title_en: subj.title_en,
            topics: [{ node: subj, seq: runningSeq }],
          });
        }

        const classCount = chapters.reduce(
          (sum, c) => sum + c.topics.reduce((acc, t) => acc + (videoCountByNode.get(t.node.node_id) || 0), 0),
          0
        );
        const doneCount = chapters.reduce(
          (sum, c) => sum + c.topics.filter((t) => doneNodes.includes(t.node.node_id)).length,
          0
        );
        const topicCount = chapters.reduce((sum, c) => sum + c.topics.length, 0);

        return { subject: subj, chapters, classCount, doneCount, topicCount };
      })
      .filter((g) => g.chapters.length > 0);

    return { structuredSubjects: groups, flatTopics: allOrderedTopics };
  }, [tree, nodes, activeSub, search, onlySaved, videoCountByNode, savedNodes, doneNodes]);

  // Next uncompleted video topic in strict sequential order so aspirant immediately knows what to study next
  const nextSequentialTopic = useMemo(() => {
    for (let i = 0; i < flatTopics.length; i++) {
      const tp = flatTopics[i];
      if (!doneNodes.includes(tp.node_id) && (videoCountByNode.get(tp.node_id) || 0) > 0) {
        return { topic: tp, stepNumber: i + 1 };
      }
    }
    return flatTopics[0] ? { topic: flatTopics[0], stepNumber: 1 } : null;
  }, [flatTopics, doneNodes, videoCountByNode]);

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
          setPlaybackErr('এই ভিডিওটি এখন চালু করা যাচ্ছে না।');
        }
      } catch (e) {
        setPlaybackErr(e instanceof Error ? e.message : 'ক্লাস চালু হয়নি। আবার চেষ্টা করুন।');
      } finally {
        setPlaybackBusy(false);
      }
    },
    [token]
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
  const lastExamObj = lastExamId ? exams.find((e) => e.exam_id === lastExamId) : null;
  const currentSpeed = SPEEDS[speedIdx];

  const filteredGatewayCourses = useMemo(() => {
    const q = courseSearch.trim().toLowerCase();
    if (!q) return exams;
    return exams.filter((e) => `${e.name_bn} ${e.name_en}`.toLowerCase().includes(q));
  }, [courseSearch, exams]);

  /* ════════════════════════ STAGE 1: COURSE SELECTION GATEWAY ════════════════════════ */
  if (stage === 'gateway') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <KeyboardSafeScroll contentContainerStyle={s.wrap} showsVerticalScrollIndicator={false}>
          <Reveal delay={0} distance={18}>
            <GradientBox colors={['#070B1E', '#172554', '#1E3A8A']} style={s.gatewayHero}>
              <FloatingOrb size={180} color="#6366F1" top={-60} right={-40} opacity={0.32} />
              <FloatingOrb size={130} color="#10B981" bottom={-45} left={-30} opacity={0.22} period={8400} />

              <View style={s.gatewayBadge}>
                <Sparkles size={13} color="#6EE7B7" />
                <Text style={s.gatewayBadgeText}>JobMama Academy · ১০০% ফ্রি পূর্ণাঙ্গ ক্লাসরুম</Text>
              </View>

              <Text style={s.gatewayTitle}>আপনি কোন পরীক্ষার প্রস্তুতি নিবেন?</Text>
              <Text style={s.gatewaySub}>
                নিচের তালিকা থেকে আপনার লক্ষ্য নির্বাচন করুন। প্রতিটি কোর্সে বিষয়, অধ্যায় ও ক্লাসের ক্রমানুসারে পূর্ণ প্রস্তুতি সাজানো রয়েছে।
              </Text>

              <View style={s.gatewaySearchWrap}>
                <Search size={16} color="#64748B" />
                <TextInput
                  value={courseSearch}
                  onChangeText={setCourseSearch}
                  placeholder="কোর্সের নাম খুঁজুন (যেমন: বিসিএস, ব্যাংক, প্রাইমারি)…"
                  placeholderTextColor="#94A3B8"
                  style={s.gatewaySearchInput}
                />
                {Boolean(courseSearch) && (
                  <Pressable onPress={() => setCourseSearch('')}>
                    <X size={15} color="#64748B" />
                  </Pressable>
                )}
              </View>
            </GradientBox>
          </Reveal>

          {/* Quick Resume Last Course Banner */}
          {lastExamObj && !courseSearch.trim() && (
            <Reveal delay={80} distance={14}>
              <PressScale
                onPress={() => enterCourse(lastExamObj.exam_id)}
                style={[s.resumeBanner, { backgroundColor: theme.card, borderColor: theme.primary }]}
              >
                <ShimmerSweep width={340} />
                <View style={[s.resumeIconBox, { backgroundColor: theme.primary }]}>
                  <Play size={16} color="#FFFFFF" fill="#FFFFFF" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.primary, fontSize: 11, fontWeight: '800' }}>
                    আগের অধ্যয়ন চালিয়ে যান
                  </Text>
                  <Text style={{ color: theme.text, fontSize: 15, fontWeight: '900', marginTop: 1 }}>
                    {lastExamObj.name_bn}
                  </Text>
                </View>
                <ChevronRight size={19} color={theme.primary} />
              </PressScale>
            </Reveal>
          )}

          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 }}>
            <Text style={{ color: theme.text, fontSize: 15.5, fontWeight: '900' }}>
              উপলব্ধ প্রস্তুতি কোর্সসমূহ ({bnNum(filteredGatewayCourses.length, 'bn')}টি)
            </Text>
            {catalogLoading && <ActivityIndicator size="small" color={theme.primary} />}
          </View>

          <View style={s.courseGrid}>
            {filteredGatewayCourses.map((course, idx) => {
              const meta = getCourseTheme(course.exam_id);
              const CIcon = meta.Icon;
              return (
                <Reveal key={course.exam_id} index={idx} distance={18} duration={440} style={s.courseGridCol}>
                  <PressScale
                    onPress={() => enterCourse(course.exam_id)}
                    style={[
                      s.courseCard,
                      {
                        backgroundColor: theme.card,
                        borderColor: lastExamId === course.exam_id ? meta.accent : theme.border,
                      },
                    ]}
                  >
                    <View style={s.courseCardTop}>
                      <View style={[s.courseIconWrap, { backgroundColor: meta.soft }]}>
                        <CIcon size={19} color={meta.accent} />
                      </View>
                      <View style={[s.courseStepBadge, { backgroundColor: theme.chipBg }]}>
                        <Text style={{ color: theme.textMuted, fontSize: 10.5, fontWeight: '800' }}>
                          কোর্স {idx + 1 < 10 ? `০${bnNum(idx + 1, 'bn')}` : bnNum(idx + 1, 'bn')}
                        </Text>
                      </View>
                    </View>

                    <Text style={[s.courseName, { color: theme.text }]} numberOfLines={2}>
                      {lang === 'en' ? course.name_en : course.name_bn}
                    </Text>
                    <Text style={{ color: meta.accent, fontSize: 11, fontWeight: '800', marginTop: 4 }}>
                      {meta.tag}
                    </Text>

                    <View style={[s.courseEnterRow, { borderTopColor: theme.border }]}>
                      <Text style={{ color: theme.textSub, fontSize: 11.5, fontWeight: '800' }}>
                        ক্লাস শুরু করুন
                      </Text>
                      <ChevronRight size={14} color={meta.accent} />
                    </View>
                  </PressScale>
                </Reveal>
              );
            })}
          </View>
        </KeyboardSafeScroll>
      </View>
    );
  }

  /* ════════════════════════ STAGE 2: FOCUSED SEQUENTIAL CLASSROOM ════════════════════════ */
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <KeyboardSafeScroll contentContainerStyle={s.wrap} showsVerticalScrollIndicator={false}>
        {/* Course Focus Masthead with Back-to-Courses Switcher */}
        <Reveal delay={0} distance={16}>
          <GradientBox colors={['#090D22', '#172554', '#1E3A8A']} style={s.heroCard}>
            <FloatingOrb size={160} color="#6366F1" top={-55} right={-35} opacity={0.3} />

            <View style={s.heroTopRow}>
              <PressScale onPress={() => setStage('gateway')} style={s.backCourseBtn}>
                <ArrowLeft size={14} color="#A5F3FC" />
                <Text style={s.backCourseText}>অন্য কোর্স বেছে নিন</Text>
              </PressScale>

              <View style={s.classCountBadge}>
                <BlinkingDot size={6} color="#34D399" urgent={false} />
                <CountUp
                  value={totalVideoClasses}
                  format={(n) => `${bnNum(n, 'bn')}টি ক্লাস`}
                  style={s.classCountText}
                />
              </View>
            </View>

            <Text style={s.activeCourseHeading}>
              {activeExamObj ? (lang === 'en' ? activeExamObj.name_en : activeExamObj.name_bn) : 'বিসিএস প্রিলিমিনারি'}
            </Text>
            <Text style={s.activeCourseSub} numberOfLines={2}>
              {track?.marks_summary_bn ||
                'নিচের ক্রমানুসারে বিষয় ০১ থেকে ধারাবাহিকভাবে ক্লাস সম্পন্ন করুন ও শেষে টপিকভিত্তিক পরীক্ষা দিন।'}
            </Text>

            <View style={s.progressRow}>
              <Text style={s.progressText}>
                মোট {bnNum(structuredSubjects.length, 'bn')}টি বিষয় · সম্পন্ন {bnNum(examCompletedCount, 'bn')}/{bnNum(flatTopics.length, 'bn')} ধাপ
              </Text>
              <Text style={s.progressPctText}>{bnNum(progressPct, 'bn')}%</Text>
            </View>
            <AnimatedBar percent={progressPct} color="#34D399" track="rgba(255,255,255,0.16)" />
          </GradientBox>
        </Reveal>

        {/* Next Sequential Lesson Spotlight Card — keeps aspirant 100% focused */}
        {!loading && nextSequentialTopic && !search.trim() && !onlySaved && (
          <Reveal delay={70} distance={14}>
            <PressScale
              onPress={() => void openTopic(nextSequentialTopic.topic)}
              style={[s.nextStepCard, { backgroundColor: theme.card, borderColor: theme.primary }]}
            >
              <ShimmerSweep width={350} />
              <View style={[s.nextStepBadge, { backgroundColor: theme.primary }]}>
                <Play size={16} color="#FFFFFF" fill="#FFFFFF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.primary, fontSize: 11, fontWeight: '900' }}>
                  পরবর্তী ধারাবাহিক ক্লাস · ক্রম #{bnNum(nextSequentialTopic.stepNumber, 'bn')}
                </Text>
                <Text style={{ color: theme.text, fontSize: 14, fontWeight: '800', marginTop: 2 }} numberOfLines={1}>
                  {nextSequentialTopic.topic.title_bn}
                </Text>
              </View>
              <View style={[s.startNowPill, { backgroundColor: theme.primarySoft }]}>
                <Text style={{ color: theme.primary, fontSize: 11.5, fontWeight: '900' }}>শুরু করুন</Text>
              </View>
            </PressScale>
          </Reveal>
        )}

        {/* Unit / Track Switcher (when exam has units like University / Medical) */}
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

        {/* Single Clean Search + Saved Bookmark Toggle */}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={[s.searchBar, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Search size={16} color={theme.textMuted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="এই কোর্সের বিষয়, অধ্যায় বা ক্লাস খুঁজুন…"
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

        {/* Sequential Subject Roadmap -> Chapter -> Numbered Timeline Lessons */}
        {loading ? (
          <View style={{ gap: 10 }}>
            <Skeleton height={86} color={theme.chipBg} />
            <Skeleton height={86} color={theme.chipBg} />
            <Skeleton height={86} color={theme.chipBg} />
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
            const subPct = Math.min(100, Math.round((doneCount / Math.max(1, topicCount)) * 100));

            return (
              <Reveal key={subject.node_id} index={sIdx} distance={16} duration={440}>
                <View
                  style={[
                    s.subjectCard,
                    {
                      backgroundColor: theme.card,
                      borderColor: isOpen ? theme.primary : theme.border,
                      borderWidth: isOpen ? 1.4 : 1,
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
                          fontSize: 12.5,
                          fontWeight: '900',
                        }}
                      >
                        {idxBadge}
                      </Text>
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text style={{ color: theme.primary, fontSize: 10.5, fontWeight: '800' }}>
                        বিষয় {idxBadge}
                      </Text>
                      <Text style={[s.subjectTitle, { color: theme.text }]} numberOfLines={2}>
                        {lang === 'en' ? subject.title_en : subject.title_bn}
                      </Text>
                      <Text style={{ color: theme.textMuted, fontSize: 11.5, marginTop: 2, fontWeight: '600' }}>
                        {bnNum(chapters.length, 'bn')}টি অধ্যায় · {bnNum(classCount, 'bn')}টি ভিডিও ক্লাস
                        {doneCount > 0 ? ` · ✓ ${bnNum(subPct, 'bn')}% সম্পন্ন` : ''}
                      </Text>
                    </View>

                    {isOpen ? (
                      <ChevronDown size={19} color={theme.primary} />
                    ) : (
                      <ChevronRight size={19} color={theme.textMuted} />
                    )}
                  </Pressable>

                  {isOpen && (
                    <View style={[s.subjectBody, { borderTopColor: theme.border }]}>
                      {chapters.map((ch, chIdx) => (
                        <View key={ch.id} style={s.chapterSection}>
                          <View style={[s.chapterHeaderRow, { backgroundColor: theme.primarySoft }]}>
                            <Layers size={12} color={theme.primary} />
                            <Text style={[s.chapterTitle, { color: theme.primary }]}>
                              অধ্যায় {bnNum(chIdx + 1, 'bn')}: {lang === 'en' ? ch.title_en : ch.title_bn}
                            </Text>
                          </View>

                          {ch.topics.map(({ node: tp, seq }, tIdx) => {
                            const vidCount = videoCountByNode.get(tp.node_id) || 0;
                            const isDone = doneNodes.includes(tp.node_id);
                            const isNextFocus = nextSequentialTopic?.topic.node_id === tp.node_id;
                            const isLastInChapter = tIdx === ch.topics.length - 1;

                            return (
                              <View key={tp.node_id} style={s.timelineRowWrap}>
                                {/* Sequential Timeline Spine */}
                                <View style={s.timelineRail}>
                                  <View
                                    style={[
                                      s.timelineNode,
                                      {
                                        backgroundColor: isDone
                                          ? theme.success
                                          : isNextFocus
                                            ? theme.primary
                                            : theme.primarySoft,
                                      },
                                    ]}
                                  >
                                    {isDone ? (
                                      <CheckCircle2 size={13} color="#FFFFFF" />
                                    ) : (
                                      <Text
                                        style={{
                                          color: isNextFocus ? '#FFFFFF' : theme.primary,
                                          fontSize: 10.5,
                                          fontWeight: '900',
                                        }}
                                      >
                                        {bnNum(seq, 'bn')}
                                      </Text>
                                    )}
                                  </View>
                                  {!isLastInChapter && (
                                    <View
                                      style={[
                                        s.timelineLine,
                                        { backgroundColor: isDone ? theme.success : theme.border },
                                      ]}
                                    />
                                  )}
                                </View>

                                <PressScale
                                  onPress={() => void openTopic(tp)}
                                  style={[
                                    s.lessonCard,
                                    {
                                      backgroundColor: isDone
                                        ? theme.successBg
                                        : isNextFocus
                                          ? theme.primarySoft
                                          : theme.cardAlt,
                                      borderColor: isDone
                                        ? theme.success
                                        : isNextFocus
                                          ? theme.primary
                                          : theme.border,
                                    },
                                  ]}
                                >
                                  <View style={{ flex: 1 }}>
                                    <Text
                                      style={{
                                        color: isDone ? theme.success : theme.textMuted,
                                        fontSize: 10.5,
                                        fontWeight: '800',
                                      }}
                                    >
                                      ক্লাস ক্রম #{bnNum(seq, 'bn')}
                                      {isNextFocus ? ' · এখন পড়ুন' : isDone ? ' · সম্পন্ন' : ''}
                                    </Text>
                                    <Text style={[s.lessonTitle, { color: theme.text }]} numberOfLines={2}>
                                      {lang === 'en' ? tp.title_en : tp.title_bn}
                                    </Text>
                                  </View>

                                  {vidCount > 0 ? (
                                    <View style={[s.playBadge, { backgroundColor: theme.primary }]}>
                                      <Play size={10} color="#FFFFFF" fill="#FFFFFF" />
                                      <Text style={s.playBadgeText}>{bnNum(vidCount, 'bn')} ক্লাস</Text>
                                    </View>
                                  ) : (
                                    <Target size={15} color={theme.textMuted} />
                                  )}
                                </PressScale>
                              </View>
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
      </KeyboardSafeScroll>

      {/* ────────────── KEYBOARD-SAFE CINEMA VIDEO CLASSROOM MODAL ────────────── */}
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
                <Pressable onPress={() => toggleSaved(activeTopic.node_id)} style={s.cinemaIconBtn}>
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

          <View style={{ height: 228, backgroundColor: '#000000', justifyContent: 'center' }}>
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

          <KeyboardSafeScroll contentContainerStyle={{ padding: 14, gap: 12, paddingBottom: 38 }}>
            {playingMaterial && (
              <View style={s.lectureMetaCard}>
                <Text style={s.lectureTitle}>{playingMaterial.title}</Text>
                {playingMaterial.channel ? (
                  <Text style={s.lectureChannel}>{playingMaterial.channel}</Text>
                ) : null}
              </View>
            )}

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
                    <Text style={s.primaryActionText}>এই টপিকের MCQ</Text>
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

            {videos.length > 1 && (
              <View style={{ gap: 8 }}>
                <Text style={{ color: '#94A3B8', fontSize: 12, fontWeight: '800' }}>
                  এই ক্লাসের ধারাবাহিক পর্বসমূহ ({bnNum(videos.length, 'bn')}টি)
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
          </KeyboardSafeScroll>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { padding: 14, paddingBottom: 32, gap: 11 },

  gatewayHero: { borderRadius: 24, padding: 18 },
  gatewayBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: 'rgba(16,185,129,0.2)',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 18,
    marginBottom: 10,
  },
  gatewayBadgeText: { color: '#A7F3D0', fontSize: 11.5, fontWeight: '800' },
  gatewayTitle: { color: '#FFFFFF', fontSize: 22, fontWeight: '900', lineHeight: 30 },
  gatewaySub: { color: '#CBD5E1', fontSize: 12.5, lineHeight: 19, marginTop: 5, marginBottom: 14 },
  gatewaySearchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  gatewaySearchInput: { flex: 1, color: '#0F172A', fontSize: 13.5, paddingVertical: 8 },

  resumeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 13,
    overflow: 'hidden',
  },
  resumeIconBox: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },

  courseGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 },
  courseGridCol: { width: '48.3%' },
  courseCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 13,
    justifyContent: 'space-between',
    minHeight: 148,
  },
  courseCardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  courseIconWrap: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  courseStepBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  courseName: { fontSize: 14.2, fontWeight: '900', lineHeight: 20 },
  courseEnterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: 8,
    marginTop: 10,
  },

  heroCard: { borderRadius: 22, padding: 16 },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  backCourseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.13)',
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  backCourseText: { color: '#E0F2FE', fontSize: 12, fontWeight: '800' },
  classCountBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(52,211,153,0.18)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  classCountText: { color: '#6EE7B7', fontSize: 11.5, fontWeight: '900' },
  activeCourseHeading: { color: '#FFFFFF', fontSize: 20, fontWeight: '900', marginTop: 11 },
  activeCourseSub: { color: '#CBD5E1', fontSize: 12, lineHeight: 18, marginTop: 4 },
  progressRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  progressText: { color: '#CBD5E1', fontSize: 11.5, fontWeight: '700' },
  progressPctText: { color: '#34D399', fontSize: 11.5, fontWeight: '900' },

  nextStepCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 13,
    overflow: 'hidden',
  },
  nextStepBadge: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  startNowPill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },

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

  subjectCard: { borderRadius: 19, overflow: 'hidden' },
  subjectHeader: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 13 },
  subjectNumBadge: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  subjectTitle: { fontSize: 14.8, fontWeight: '900', lineHeight: 20 },
  subjectBody: { borderTopWidth: 1, paddingHorizontal: 12, paddingBottom: 14, paddingTop: 10, gap: 12 },

  chapterSection: { gap: 8 },
  chapterHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9,
  },
  chapterTitle: { fontSize: 12, fontWeight: '900' },

  timelineRowWrap: { flexDirection: 'row', alignItems: 'stretch', gap: 9 },
  timelineRail: { width: 26, alignItems: 'center' },
  timelineNode: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  timelineLine: { width: 2, flex: 1, marginTop: 2, marginBottom: -8 },

  lessonCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  lessonTitle: { fontSize: 13.4, fontWeight: '800', lineHeight: 19, marginTop: 1 },
  playBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 10,
  },
  playBadgeText: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '900' },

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
