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
import { apiFetch, bnNum } from './api';

type Exam = { exam_id: string; name_bn: string; name_en: string; category: string };
type Node = {
  node_id: string;
  parent_id: string | null;
  node_type: string;
  title_bn: string;
  title_en: string;
  order_index: number;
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
type Material = {
  id: string;
  node_id: string;
  kind: string;
  title: string;
  video_id: string;
  channel: string;
  url: string;
};

export function AcademyScreen({ token }: { token: string }) {
  const [exams, setExams] = useState<Exam[]>([]);
  const [examId, setExamId] = useState('exam_bcs');
  const [nodes, setNodes] = useState<Node[]>([]);
  const [track, setTrack] = useState<TrackMeta | null>(null);
  const [subtrack, setSubtrack] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [activeTopic, setActiveTopic] = useState<Node | null>(null);
  const [videos, setVideos] = useState<Material[]>([]);
  const [playingVideo, setPlayingVideo] = useState<Material | null>(null);
  const [loadingLesson, setLoadingLesson] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiFetch<{ exams?: Exam[] }>('/academy/catalog', token);
        if (Array.isArray(res.exams) && res.exams.length) {
          setExams(res.exams);
        }
      } catch {}
    })();
  }, [token]);

  const loadSyllabus = useCallback(async () => {
    setLoading(true);
    try {
      const [syl, lib] = await Promise.all([
        apiFetch<{ nodes?: Node[] }>(`/academy/syllabus?exam_id=${encodeURIComponent(examId)}`, token),
        apiFetch<{ track?: TrackMeta }>(`/academy/library?exam_id=${encodeURIComponent(examId)}&mode=index`, token),
      ]);
      setNodes(Array.isArray(syl.nodes) ? syl.nodes : []);
      setTrack(lib.track || null);
      setSubtrack('');
      setSubjectId('');
    } catch {
      setNodes([]);
    } finally {
      setLoading(false);
    }
  }, [examId, token]);

  useEffect(() => {
    void loadSyllabus();
  }, [loadSyllabus]);

  const subtracks = track?.subtracks || [];
  const activeSubtrack = subtracks.find((s) => s.key === subtrack);

  const subjects = useMemo(() => {
    const allSubj = nodes.filter((n) => n.node_type === 'subject');
    if (activeSubtrack?.subject_ids?.length) {
      return allSubj.filter((s) => activeSubtrack.subject_ids!.includes(s.node_id));
    }
    return allSubj;
  }, [activeSubtrack, nodes]);

  const chapters = useMemo(() => {
    const subjSet = new Set(subjects.map((s) => s.node_id));
    return nodes.filter(
      (n) => n.node_type === 'chapter' && n.parent_id && (subjectId ? n.parent_id === subjectId : subjSet.has(n.parent_id))
    );
  }, [nodes, subjectId, subjects]);

  const topicsByChapter = useMemo(() => {
    const q = search.trim().toLowerCase();
    const map = new Map<string, Node[]>();
    const chSet = new Set(chapters.map((c) => c.node_id));
    for (const n of nodes) {
      if ((n.node_type === 'topic' || n.node_type === 'unit') && n.parent_id && chSet.has(n.parent_id)) {
        if (q && !`${n.title_bn} ${n.title_en}`.toLowerCase().includes(q)) continue;
        const arr = map.get(n.parent_id) || [];
        arr.push(n);
        map.set(n.parent_id, arr);
      }
    }
    return map;
  }, [chapters, nodes, search]);

  const openTopic = async (topic: Node) => {
    setActiveTopic(topic);
    setVideos([]);
    setPlayingVideo(null);
    setLoadingLesson(true);
    try {
      const res = await apiFetch<{ items?: Material[] }>(
        `/academy/library?exam_id=${encodeURIComponent(examId)}&mode=lesson&nodes=${encodeURIComponent(topic.node_id)}`,
        token
      );
      const vids = (res.items || []).filter((m) => m.kind === 'video' && m.video_id);
      setVideos(vids);
      if (vids[0]) setPlayingVideo(vids[0]);
    } catch {
      setVideos([]);
    } finally {
      setLoadingLesson(false);
    }
  };

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={s.wrap} showsVerticalScrollIndicator={false}>
      <Text style={s.heading}>JobMama Academy</Text>
      <Text style={s.sub}>সব পরীক্ষা ক্যাটাগরি, অফিসিয়াল সিলেবাস ও অধ্যায়ভিত্তিক ফ্রি ক্লাস</Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.pills}>
        {exams.map((ex) => (
          <Pressable
            key={ex.exam_id}
            style={[s.pill, examId === ex.exam_id && s.pillOn]}
            onPress={() => setExamId(ex.exam_id)}
          >
            <Text style={[s.pillText, examId === ex.exam_id && s.pillTextOn]}>{ex.name_bn}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {subtracks.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.pills}>
          <Pressable style={[s.subPill, !subtrack && s.subPillOn]} onPress={() => { setSubtrack(''); setSubjectId(''); }}>
            <Text style={[s.subPillText, !subtrack && s.subPillTextOn]}>সকল ট্র্যাক/ইউনিট</Text>
          </Pressable>
          {subtracks.map((st) => (
            <Pressable
              key={st.key}
              style={[s.subPill, subtrack === st.key && s.subPillOn]}
              onPress={() => { setSubtrack(st.key); setSubjectId(''); }}
            >
              <Text style={[s.subPillText, subtrack === st.key && s.subPillTextOn]}>{st.title_bn}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}

      {subjects.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.pills}>
          <Pressable style={[s.chip, !subjectId && s.chipOn]} onPress={() => setSubjectId('')}>
            <Text style={[s.chipText, !subjectId && s.chipTextOn]}>সব বিষয় ({bnNum(subjects.length)})</Text>
          </Pressable>
          {subjects.map((sub) => (
            <Pressable
              key={sub.node_id}
              style={[s.chip, subjectId === sub.node_id && s.chipOn]}
              onPress={() => setSubjectId(sub.node_id)}
            >
              <Text style={[s.chipText, subjectId === sub.node_id && s.chipTextOn]}>{sub.title_bn}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}

      <TextInput
        style={s.input}
        value={search}
        onChangeText={setSearch}
        placeholder="অধ্যায় বা টপিক খুঁজুন…"
        placeholderTextColor="#94A3B8"
      />

      {loading ? (
        <ActivityIndicator color="#123B70" size="large" style={{ marginVertical: 24 }} />
      ) : (
        chapters.map((ch) => {
          const tList = topicsByChapter.get(ch.node_id) || [];
          if (!tList.length) return null;
          return (
            <View key={ch.node_id} style={s.chapterCard}>
              <Text style={s.chapterTitle}>{ch.title_bn}</Text>
              {tList.map((tp, idx) => (
                <Pressable key={tp.node_id} style={s.topicRow} onPress={() => void openTopic(tp)}>
                  <View style={s.topicNum}>
                    <Text style={s.topicNumText}>{String(idx + 1).padStart(2, '0')}</Text>
                  </View>
                  <Text style={s.topicTitle} numberOfLines={2}>{tp.title_bn}</Text>
                  <Text style={s.watchTag}>▶ ক্লাস</Text>
                </Pressable>
              ))}
            </View>
          );
        })
      )}

      <Modal visible={Boolean(activeTopic)} animationType="slide" onRequestClose={() => setActiveTopic(null)}>
        <View style={{ flex: 1, backgroundColor: '#0F172A', paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 28) + 6 : 36 }}>
          <View style={s.modalTop}>
            <Text style={s.modalHead} numberOfLines={1}>{activeTopic?.title_bn}</Text>
            <Pressable onPress={() => setActiveTopic(null)} style={s.closeBtn}>
              <Text style={s.closeBtnText}>বন্ধ</Text>
            </Pressable>
          </View>
          {playingVideo ? (
            <View style={{ height: 240, backgroundColor: '#000' }}>
              <WebView
                source={{ uri: `https://www.youtube-nocookie.com/embed/${playingVideo.video_id}?autoplay=1&rel=0` }}
                allowsFullscreenVideo
                allowsInlineMediaPlayback
                javaScriptEnabled
              />
            </View>
          ) : loadingLesson ? (
            <ActivityIndicator color="#10B981" size="large" style={{ margin: 30 }} />
          ) : (
            <View style={{ padding: 20 }}>
              <Text style={{ color: '#CBD5E1' }}>এই টপিকের ভিডিও পাওয়া যায়নি।</Text>
            </View>
          )}

          <ScrollView contentContainerStyle={{ padding: 14, gap: 10 }}>
            {playingVideo && (
              <View style={s.nowPlaying}>
                <Text style={s.nowTitle}>{playingVideo.title}</Text>
                <Text style={s.nowChannel}>{playingVideo.channel}</Text>
                <Pressable onPress={() => void Linking.openURL(playingVideo.url)}>
                  <Text style={s.ytLink}>YouTube অ্যাপে দেখুন ↗</Text>
                </Pressable>
              </View>
            )}
            <Text style={s.epHead}>এই অধ্যায়ের সব ক্লাস ({bnNum(videos.length)}টি)</Text>
            {videos.map((v, i) => (
              <Pressable
                key={v.id}
                style={[s.epCard, playingVideo?.id === v.id && s.epCardOn]}
                onPress={() => setPlayingVideo(v)}
              >
                <Text style={s.epPart}>পর্ব {bnNum(i + 1)}</Text>
                <Text style={s.epTitle} numberOfLines={2}>{v.title}</Text>
                <Text style={s.epCh}>{v.channel}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: 14, paddingBottom: 30, gap: 10 },
  heading: { fontSize: 21, fontWeight: '800', color: '#092B55' },
  sub: { fontSize: 12.5, color: '#64748B', marginBottom: 4 },
  pills: { gap: 8, paddingVertical: 4 },
  pill: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
  pillOn: { backgroundColor: '#123B70', borderColor: '#123B70' },
  pillText: { fontSize: 12.5, fontWeight: '700', color: '#334155' },
  pillTextOn: { color: '#fff' },
  subPill: { backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6 },
  subPillOn: { backgroundColor: '#059669', borderColor: '#059669' },
  subPillText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  subPillTextOn: { color: '#fff' },
  chip: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6 },
  chipOn: { backgroundColor: '#EAF2FA', borderColor: '#123B70' },
  chipText: { fontSize: 12, color: '#475569', fontWeight: '600' },
  chipTextOn: { color: '#123B70', fontWeight: '800' },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 10, paddingHorizontal: 12, minHeight: 42, color: '#0F172A' },
  chapterCard: { backgroundColor: '#fff', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: '#E2E8F0', gap: 8 },
  chapterTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A', borderBottomWidth: 1, borderBottomColor: '#F1F5F9', paddingBottom: 6 },
  topicRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  topicNum: { width: 26, height: 24, borderRadius: 6, backgroundColor: '#EAF2FA', alignItems: 'center', justifyContent: 'center' },
  topicNumText: { fontSize: 11, fontWeight: '800', color: '#123B70' },
  topicTitle: { flex: 1, fontSize: 13, color: '#1E293B', fontWeight: '600' },
  watchTag: { fontSize: 11.5, fontWeight: '800', color: '#059669', backgroundColor: '#ECFDF5', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  modalTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12, backgroundColor: '#0F172A' },
  modalHead: { color: '#fff', fontSize: 14, fontWeight: '700', flex: 1, marginRight: 10 },
  closeBtn: { backgroundColor: '#1E293B', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  closeBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  nowPlaying: { backgroundColor: '#1E293B', borderRadius: 12, padding: 12, gap: 4 },
  nowTitle: { color: '#fff', fontSize: 14, fontWeight: '700' },
  nowChannel: { color: '#94A3B8', fontSize: 12 },
  ytLink: { color: '#34D399', fontSize: 12.5, fontWeight: '700', marginTop: 4 },
  epHead: { color: '#E2E8F0', fontSize: 13, fontWeight: '800', marginTop: 6 },
  epCard: { backgroundColor: '#1E293B', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#334155', gap: 3 },
  epCardOn: { borderColor: '#10B981', backgroundColor: '#064E3B' },
  epPart: { color: '#34D399', fontSize: 11, fontWeight: '800' },
  epTitle: { color: '#fff', fontSize: 13, fontWeight: '600' },
  epCh: { color: '#94A3B8', fontSize: 11.5 },
});
