import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { WebView } from 'react-native-webview';
import { BookOpen, ExternalLink, PlayCircle, Search, Trophy, X } from 'lucide-react-native';
import { apiFetch, bnNum } from './api';
import { youtubeEmbedHtml } from './mediaHtml';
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
}) {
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

  const [activeTopic, setActiveTopic] = useState<Node | null>(null);
  const [videos, setVideos] = useState<Material[]>([]);
  const [playingMaterial, setPlayingMaterial] = useState<Material | null>(null);
  const [activeVideoId, setActiveVideoId] = useState<string>('');
  const [loadingLesson, setLoadingLesson] = useState(false);
  const [playbackBusy, setPlaybackBusy] = useState(false);
  const [playbackErr, setPlaybackErr] = useState('');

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

  // 2. Load syllabus + library index (`mode=index&member=1`) for selected exam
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

  // Map how many videos each node_id has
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
  const activeSub = subtracks.find((s) => s.key === subtrack) || null;

  // Build clean subject -> chapters -> topics structure from `tree` or flat `nodes`
  const structuredSubjects = useMemo(() => {
    const rootSubjects = tree.length
      ? tree
      : nodes.filter((n) => !n.parent_id || n.node_type === 'subject');

    const scoped = activeSub?.subject_ids?.length
      ? rootSubjects.filter((s) => activeSub.subject_ids!.includes(s.node_id))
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

    return baseSubjects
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
            const leaves = collectLeaves(child).filter((t) => {
              const hasVid = (videoCountByNode.get(t.node_id) || 0) > 0;
              if (onlyWithVideo && !hasVid) return false;
              if (!q) return true;
              return `${t.title_bn} ${t.title_en} ${child.title_bn} ${child.title_en}`
                .toLowerCase()
                .includes(q);
            });
            if (leaves.length) {
              chapters.push({
                id: child.node_id,
                title_bn: child.title_bn,
                title_en: child.title_en,
                topics: leaves,
              });
            }
          } else {
            const hasVid = (videoCountByNode.get(child.node_id) || 0) > 0;
            const matchQ =
              !q || `${child.title_bn} ${child.title_en} ${subj.title_bn}`.toLowerCase().includes(q);
            if ((!onlyWithVideo || hasVid) && matchQ) {
              looseTopics.push(child);
            }
          }
        }

        if (looseTopics.length) {
          chapters.unshift({
            id: `${subj.node_id}-general`,
            title_bn: 'মূল টপিকসমূহ',
            title_en: 'Core Topics',
            topics: looseTopics,
          });
        }

        // If subject itself has videos directly attached and no children
        if (!direct.length && (videoCountByNode.get(subj.node_id) || 0) > 0) {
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
  }, [tree, nodes, activeSub, subjectId, search, onlyWithVideo, videoCountByNode]);

  const allSubjectsForFilter = useMemo(() => {
    const roots = tree.length ? tree : nodes.filter((n) => !n.parent_id || n.node_type === 'subject');
    if (activeSub?.subject_ids?.length) {
      const hit = roots.filter((s) => activeSub.subject_ids!.includes(s.node_id));
      if (hit.length) return hit;
    }
    return roots;
  }, [tree, nodes, activeSub]);

  // Resolve real YouTube video_id via `POST /academy/playback` (exact live Website contract!)
  const resolveAndPlay = useCallback(
    async (mat: Material) => {
      setPlayingMaterial(mat);
      setPlaybackErr('');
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
    async (topic: Node) => {
      setActiveTopic(topic);
      setVideos([]);
      setPlayingMaterial(null);
      setActiveVideoId('');
      setPlaybackErr('');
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

  const totalVideoClasses = useMemo(
    () => indexItems.filter((x) => x.kind === 'video').length,
    [indexItems]
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={s.wrap}
      showsVerticalScrollIndicator={false}
    >
      {/* Header Banner */}
      <View style={s.heroBox}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={s.heroTitle}>JobMama Academy</Text>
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
              '১৬টি পরীক্ষার পূর্ণ সিলেবাস, অধ্যায়ভিত্তিক ফ্রি ভিডিও ক্লাস ও টপিক প্র্যাকটিস',
              'Full syllabus, chapter-wise free video classes & topic practice'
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
            <Text style={{ color: !subtrack ? '#FFFFFF' : theme.textSub, fontSize: 12, fontWeight: '800' }}>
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
                <Text style={{ color: on ? '#FFFFFF' : theme.textSub, fontSize: 12, fontWeight: '800' }}>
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
            <Text style={{ color: !subjectId ? theme.primary : theme.textSub, fontSize: 12, fontWeight: '800' }}>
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
                <Text style={{ color: on ? theme.primary : theme.textSub, fontSize: 12, fontWeight: '800' }}>
                  {lang === 'en' ? sub.title_en : sub.title_bn}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {/* Search + Video Filter Row */}
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <View style={[s.searchWrap, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Search size={16} color={theme.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={tr(lang, 'অধ্যায় বা টপিক খুঁজুন…', 'Search chapter or topic…')}
            placeholderTextColor={theme.textMuted}
            style={[s.searchInput, { color: theme.text }]}
          />
          {Boolean(search) && (
            <Pressable onPress={() => setSearch('')}>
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
          <Text style={{ color: onlyWithVideo ? '#FFFFFF' : theme.textSub, fontSize: 11, fontWeight: '800' }}>
            {tr(lang, 'শুধু ভিডিও', 'Videos')}
          </Text>
        </Pressable>
      </View>

      {/* Quick Practice Exam CTA for Selected Exam */}
      {onStartPractice && (
        <Pressable
          onPress={() => {
            const exObj = exams.find((e) => e.exam_id === examId);
            onStartPractice(examId, subjectId || '', exObj?.name_bn || 'মডেল টেস্ট');
          }}
          style={[s.practiceBanner, { backgroundColor: theme.primarySoft, borderColor: theme.primary }]}
        >
          <Trophy size={18} color={theme.primary} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: theme.primary, fontWeight: '900', fontSize: 13.5 }}>
              {tr(lang, 'এই পরীক্ষার প্র্যাকটিস এমসিকিউ ও মডেল টেস্ট দিন', 'Take Practice MCQs & Model Test for this Exam')}
            </Text>
          </View>
          <Text style={{ color: theme.primary, fontWeight: '900', fontSize: 14 }}>→</Text>
        </Pressable>
      )}

      {/* Syllabus Subjects -> Chapters -> Topics */}
      {loading ? (
        <ActivityIndicator size="large" color={theme.primary} style={{ marginVertical: 36 }} />
      ) : structuredSubjects.length === 0 ? (
        <View style={[s.emptyBox, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <BookOpen size={26} color={theme.textMuted} />
          <Text style={{ color: theme.textMuted, marginTop: 8, fontWeight: '600' }}>
            {tr(lang, 'এই ফিল্টারে কোনো টপিক পাওয়া যায়নি।', 'No topics found for this filter.')}
          </Text>
        </View>
      ) : (
        structuredSubjects.map(({ subject, chapters }) => (
          <View
            key={subject.node_id}
            style={[s.subjectCard, { backgroundColor: theme.card, borderColor: theme.border }]}
          >
            <Text style={[s.subjectHeading, { color: theme.primary }]}>
              📚 {lang === 'en' ? subject.title_en : subject.title_bn}
            </Text>

            {chapters.map((ch) => (
              <View key={ch.id} style={[s.chapterBlock, { borderTopColor: theme.border }]}>
                <Text style={[s.chapterHeading, { color: theme.text }]}>
                  {lang === 'en' ? ch.title_en : ch.title_bn}
                </Text>

                {ch.topics.map((tp) => {
                  const vidCount = videoCountByNode.get(tp.node_id) || 0;
                  return (
                    <Pressable
                      key={tp.node_id}
                      onPress={() => void openTopic(tp)}
                      style={({ pressed }) => [
                        s.topicRow,
                        {
                          backgroundColor: theme.cardAlt,
                          borderColor: theme.border,
                          opacity: pressed ? 0.85 : 1,
                        },
                      ]}
                    >
                      <PlayCircle size={18} color={vidCount > 0 ? theme.success : theme.textMuted} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: theme.text, fontSize: 13.5, fontWeight: '700', lineHeight: 19 }}>
                          {lang === 'en' ? tp.title_en : tp.title_bn}
                        </Text>
                      </View>
                      {vidCount > 0 ? (
                        <View style={[s.vidBadge, { backgroundColor: theme.successBg }]}>
                          <Text style={{ color: theme.success, fontSize: 11, fontWeight: '800' }}>
                            ▶ {bnNum(vidCount, lang)} {tr(lang, 'ক্লাস', 'Class')}
                          </Text>
                        </View>
                      ) : (
                        <Text style={{ color: theme.textMuted, fontSize: 11 }}>
                          {tr(lang, 'সিলেবাস', 'Topic')}
                        </Text>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
        ))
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
            <Text style={s.modalHead} numberOfLines={1}>
              {lang === 'en' ? activeTopic?.title_en : activeTopic?.title_bn}
            </Text>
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

          {/* Origin-safe YouTube Player */}
          <View style={{ height: 235, backgroundColor: '#000', justifyContent: 'center' }}>
            {loadingLesson || playbackBusy ? (
              <View style={{ alignItems: 'center', gap: 10 }}>
                <ActivityIndicator color="#38BDF8" size="large" />
                <Text style={{ color: '#CBD5E1', fontSize: 12 }}>
                  {tr(lang, 'ভিডিও ক্লাস লোড হচ্ছে…', 'Loading video class…')}
                </Text>
              </View>
            ) : activeVideoId ? (
              <WebView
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

          <ScrollView contentContainerStyle={{ padding: 14, gap: 10, paddingBottom: 36 }}>
            {playingMaterial && (
              <View style={s.nowPlaying}>
                <Text style={s.nowTitle}>{playingMaterial.title}</Text>
                {playingMaterial.channel ? (
                  <Text style={s.nowChannel}>{playingMaterial.channel}</Text>
                ) : null}
                {activeVideoId ? (
                  <Pressable
                    onPress={() =>
                      void Linking.openURL(`https://www.youtube.com/watch?v=${activeVideoId}`)
                    }
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}
                  >
                    <ExternalLink size={14} color="#38BDF8" />
                    <Text style={s.ytLink}>
                      {tr(lang, 'YouTube অ্যাপে ফুলস্ক্রিন দেখুন', 'Open in YouTube App')}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            )}

            {onStartPractice && activeTopic && (
              <Pressable
                onPress={() => {
                  const tp = activeTopic;
                  setActiveTopic(null);
                  setActiveVideoId('');
                  onStartPractice(examId, tp.node_id, tp.title_bn);
                }}
                style={s.modalPracticeBtn}
              >
                <Trophy size={16} color="#FFFFFF" />
                <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13.5 }}>
                  {tr(lang, 'এই টপিকের ওপর প্র্যাকটিস পরীক্ষা দিন', 'Practice MCQs on This Topic')}
                </Text>
              </Pressable>
            )}

            {videos.length > 0 && (
              <>
                <Text style={s.epHead}>
                  {tr(lang, `এই টপিকের সব ক্লাস (${bnNum(videos.length, lang)}টি)`, `Classes (${videos.length})`)}
                </Text>
                {videos.map((v, i) => {
                  const isCurrent = playingMaterial?.id === v.id;
                  return (
                    <Pressable
                      key={v.id}
                      style={[s.epCard, isCurrent && s.epCardOn]}
                      onPress={() => void resolveAndPlay(v)}
                    >
                      <Text style={s.epPart}>
                        ▶ {tr(lang, `ক্লাস ${bnNum(i + 1, lang)}`, `Part ${i + 1}`)}
                      </Text>
                      <Text style={s.epTitle} numberOfLines={2}>
                        {v.title}
                      </Text>
                      {v.channel ? <Text style={s.epCh}>{v.channel}</Text> : null}
                    </Pressable>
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
  wrap: { padding: 14, paddingBottom: 32, gap: 11 },
  heroBox: { backgroundColor: '#2E2A85', borderRadius: 20, padding: 16 },
  heroTitle: { color: '#FFFFFF', fontSize: 19, fontWeight: '900' },
  heroSub: { color: '#C7D2FE', fontSize: 12.5, marginTop: 5, lineHeight: 18 },
  countPill: { backgroundColor: 'rgba(255,255,255,0.16)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 14 },
  countPillText: { color: '#A5F3FC', fontSize: 11.5, fontWeight: '800' },

  pills: { gap: 8, paddingVertical: 2 },
  pill: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 9 },
  subPill: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 7 },

  searchWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
  },
  searchInput: { flex: 1, fontSize: 13.5, paddingVertical: 9 },
  filterVidBtn: { borderWidth: 1, borderRadius: 13, paddingHorizontal: 12, paddingVertical: 10 },

  practiceBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 15,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  emptyBox: { borderRadius: 18, borderWidth: 1, padding: 28, alignItems: 'center' },

  subjectCard: { borderRadius: 18, borderWidth: 1, padding: 14 },
  subjectHeading: { fontSize: 15.5, fontWeight: '900', marginBottom: 8 },
  chapterBlock: { borderTopWidth: 1, paddingTop: 10, marginTop: 6, gap: 7 },
  chapterHeading: { fontSize: 13.5, fontWeight: '800', marginBottom: 3 },
  topicRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 13,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  vidBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10 },

  modalTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  modalHead: { color: '#FFFFFF', fontSize: 15, fontWeight: '800', flex: 1, marginRight: 10 },
  closeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#1E293B',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
  },
  closeBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },

  nowPlaying: { backgroundColor: '#1E293B', borderRadius: 14, padding: 13 },
  nowTitle: { color: '#F8FAFC', fontSize: 14.5, fontWeight: '800', lineHeight: 21 },
  nowChannel: { color: '#94A3B8', fontSize: 12, marginTop: 3 },
  ytLink: { color: '#38BDF8', fontSize: 12.5, fontWeight: '800' },

  modalPracticeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#4F46E5',
    borderRadius: 13,
    paddingVertical: 12,
  },
  epHead: { color: '#CBD5E1', fontSize: 13, fontWeight: '800', marginTop: 6 },
  epCard: {
    backgroundColor: '#1E293B',
    borderRadius: 13,
    padding: 12,
    borderWidth: 1,
    borderColor: '#334155',
  },
  epCardOn: { borderColor: '#38BDF8', backgroundColor: '#0F2942' },
  epPart: { color: '#38BDF8', fontSize: 11.5, fontWeight: '800', marginBottom: 3 },
  epTitle: { color: '#F8FAFC', fontSize: 13.5, fontWeight: '700' },
  epCh: { color: '#94A3B8', fontSize: 11.5, marginTop: 3 },
});
