import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Image,
  Linking,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { apiFetch, bnNum, todayDhakaIso } from './api';
import { youtubeEmbedHtml } from './mediaHtml';

type ReelItem = {
  id: string;
  video_id: string;
  title: string;
  channel: string;
  category: string;
  thumbnail: string;
  embed_url: string;
  youtube_url: string;
};

const CATS = [
  { id: 'all', label: 'সব রিলস' },
  { id: 'job_prep', label: 'চাকরির প্রস্তুতি' },
  { id: 'tricks', label: 'শর্টকাট ও ইংলিশ' },
  { id: 'admission', label: 'ভর্তি প্রস্তুতি' },
  { id: 'motivation', label: 'ফোকাস ও মোটিভেশন' },
];

const DAILY_LIMIT = 50;
const REEL_HEIGHT = Math.min(540, Math.max(400, Dimensions.get('window').height - 270));

function midnightCountdown() {
  const day = todayDhakaIso();
  const nextMs = new Date(`${day}T00:00:00+06:00`).getTime() + 86400000;
  const diff = Math.max(0, Math.floor((nextMs - Date.now()) / 1000));
  const h = String(Math.floor(diff / 3600)).padStart(2, '0');
  const m = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
  const s = String(diff % 60).padStart(2, '0');
  return { day, text: `${h}:${m}:${s}` };
}

export function ReelsScreen({ token, onOpenAcademy }: { token: string; onOpenAcademy: () => void }) {
  const [cat, setCat] = useState('all');
  const [items, setItems] = useState<ReelItem[]>([]);
  const [watchedIds, setWatchedIds] = useState<string[]>([]);
  const [likedIds, setLikedIds] = useState<string[]>([]);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [limitReached, setLimitReached] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [dhakaDay, setDhakaDay] = useState(() => todayDhakaIso());
  const [countdown, setCountdown] = useState(() => midnightCountdown().text);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);

  const trackedRef = useRef<Set<string>>(new Set());

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        items?: ReelItem[];
        watchedIds?: string[];
        likedIds?: string[];
        savedIds?: string[];
        limitReached?: boolean;
      }>(`/engagement/reels?category=${encodeURIComponent(cat)}`, token);
      const w = Array.isArray(res.watchedIds) ? res.watchedIds : [];
      setWatchedIds(w);
      trackedRef.current = new Set(w);
      const locked = Boolean(res.limitReached) || w.length >= DAILY_LIMIT;
      setLimitReached(locked);
      setItems(locked || !Array.isArray(res.items) ? [] : res.items);
      setLikedIds(Array.isArray(res.likedIds) ? res.likedIds : []);
      setSavedIds(Array.isArray(res.savedIds) ? res.savedIds : []);
      setActiveIdx(0);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [cat, token]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const t = setInterval(() => {
      const c = midnightCountdown();
      setCountdown(c.text);
      if (c.day !== dhakaDay) {
        setDhakaDay(c.day);
        setWatchedIds([]);
        setLimitReached(false);
        trackedRef.current = new Set();
        void load();
      }
    }, 1000);
    return () => clearInterval(t);
  }, [dhakaDay, load]);

  const track = useCallback(
    async (reelId: string, action: 'view' | 'like' | 'save') => {
      if (action === 'view') {
        if (trackedRef.current.has(reelId)) return;
        if (watchedIds.length >= DAILY_LIMIT) {
          setLimitReached(true);
          setItems([]);
          return;
        }
        trackedRef.current.add(reelId);
        const nextW = [...watchedIds, reelId].slice(0, DAILY_LIMIT);
        setWatchedIds(nextW);
        if (nextW.length >= DAILY_LIMIT) {
          setLimitReached(true);
          setItems([]);
        }
      } else if (action === 'like') {
        setLikedIds((prev) => (prev.includes(reelId) ? prev.filter((x) => x !== reelId) : [...prev, reelId]));
      } else if (action === 'save') {
        setSavedIds((prev) => (prev.includes(reelId) ? prev.filter((x) => x !== reelId) : [...prev, reelId]));
      }
      try {
        await apiFetch('/engagement/reels/track', token, {
          method: 'POST',
          body: JSON.stringify({ reelId, action }),
        });
      } catch {}
    },
    [token, watchedIds]
  );

  const watchedCount = Math.min(DAILY_LIMIT, watchedIds.length);

  return (
    <View style={s.wrap}>
      <View style={s.headRow}>
        <View style={{ flex: 1 }}>
          <Text style={s.heading}>JobMama Study Reels</Text>
          <Text style={s.sub}>দৈনিক ৫০টি শিক্ষামূলক শর্টস · রাত ১২টায় অটো-রিফ্রেশ</Text>
        </View>
        <View style={s.quotaBadge}>
          <Text style={s.quotaText}>{bnNum(watchedCount)}/{bnNum(DAILY_LIMIT)}</Text>
        </View>
      </View>

      <View style={s.timerPill}>
        <Text style={s.timerText}>⏱ রাত ১২:০০টায় নতুন রিলস: {countdown}</Text>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.cats}>
        {CATS.map((c) => (
          <Pressable key={c.id} style={[s.catBtn, cat === c.id && s.catBtnOn]} onPress={() => setCat(c.id)}>
            <Text style={[s.catText, cat === c.id && s.catTextOn]}>{c.label}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {loading ? (
        <ActivityIndicator color="#059669" size="large" style={{ marginVertical: 40 }} />
      ) : limitReached || watchedCount >= DAILY_LIMIT ? (
        <View style={s.lockCard}>
          <Text style={s.lockTitle}>আজকের ৫০টি রিলস দেখা সম্পন্ন হয়েছে!</Text>
          <Text style={s.lockSub}>
            রাত ১২:০০টায় ({countdown} পর) আবার নতুন ৫০টি শিক্ষামূলক রিলস আনলক হবে।
          </Text>
          <Pressable style={s.lockBtn} onPress={onOpenAcademy}>
            <Text style={s.lockBtnText}>JobMama Academy-তে যান ↗</Text>
          </Pressable>
        </View>
      ) : (
        <View style={s.theater}>
          <FlatList
            data={items}
            keyExtractor={(item) => item.id}
            pagingEnabled
            showsVerticalScrollIndicator={false}
            style={{ height: REEL_HEIGHT }}
            onMomentumScrollEnd={(e) => {
              const idx = Math.round(e.nativeEvent.contentOffset.y / REEL_HEIGHT);
              if (idx >= 0 && idx < items.length) {
                setActiveIdx(idx);
                setPaused(false);
                void track(items[idx].id, 'view');
              }
            }}
            renderItem={({ item, index }) => {
              const isActive = index === activeIdx;
              const isLiked = likedIds.includes(item.id);
              const isSaved = savedIds.includes(item.id);
              return (
                <View style={[s.slide, { height: REEL_HEIGHT }]}>
                  {isActive && !paused ? (
                    <WebView
                      key={`${item.id}-${muted ? 'm' : 'u'}`}
                      originWhitelist={['*']}
                      source={{
                        baseUrl: 'https://jobmama.pages.dev',
                        html: youtubeEmbedHtml(item.video_id, { autoplay: true, mute: muted, loop: true }),
                      }}
                      style={{ flex: 1, backgroundColor: '#000' }}
                      allowsInlineMediaPlayback
                      allowsFullscreenVideo
                      mediaPlaybackRequiresUserAction={false}
                      javaScriptEnabled
                      domStorageEnabled
                    />
                  ) : (
                    <Image source={{ uri: item.thumbnail }} style={{ flex: 1, resizeMode: 'cover' }} />
                  )}

                  <View style={s.overlayBottom}>
                    <Text style={s.reelTitle} numberOfLines={2}>#{index + 1} · {item.title}</Text>
                    <Text style={s.reelCh}>{item.channel}</Text>
                  </View>

                  <View style={s.rail}>
                    <Pressable style={s.actBtn} onPress={() => setPaused((p) => !p)}>
                      <Text style={s.actIcon}>{paused ? '▶' : '❚❚'}</Text>
                    </Pressable>
                    <Pressable style={s.actBtn} onPress={() => setMuted((m) => !m)}>
                      <Text style={s.actIcon}>{muted ? '🔇' : '🔊'}</Text>
                    </Pressable>
                    <Pressable style={[s.actBtn, isLiked && s.actLiked]} onPress={() => void track(item.id, 'like')}>
                      <Text style={s.actIcon}>{isLiked ? '♥' : '♡'}</Text>
                    </Pressable>
                    <Pressable style={[s.actBtn, isSaved && s.actSaved]} onPress={() => void track(item.id, 'save')}>
                      <Text style={s.actIcon}>🔖</Text>
                    </Pressable>
                    <Pressable style={s.actBtn} onPress={() => void Share.share({ message: `${item.title}\nhttps://jobmama.pages.dev/` })}>
                      <Text style={s.actIcon}>↗</Text>
                    </Pressable>
                  </View>
                </View>
              );
            }}
          />
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 12, gap: 10 },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  heading: { fontSize: 20, fontWeight: '800', color: '#092B55' },
  sub: { fontSize: 12, color: '#64748B' },
  quotaBadge: { backgroundColor: '#0F172A', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  quotaText: { color: '#34D399', fontSize: 13, fontWeight: '800' },
  timerPill: { backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#A7F3D0', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, alignSelf: 'flex-start' },
  timerText: { color: '#065F46', fontSize: 12, fontWeight: '700' },
  cats: { gap: 8, paddingVertical: 4 },
  catBtn: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7 },
  catBtnOn: { backgroundColor: '#059669', borderColor: '#059669' },
  catText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  catTextOn: { color: '#fff' },
  theater: { borderRadius: 18, overflow: 'hidden', backgroundColor: '#020617', borderWidth: 1, borderColor: '#1E293B' },
  slide: { width: '100%', backgroundColor: '#020617', position: 'relative' },
  overlayBottom: { position: 'absolute', left: 12, right: 64, bottom: 14, backgroundColor: 'rgba(2,6,23,0.78)', borderRadius: 12, padding: 10 },
  reelTitle: { color: '#fff', fontSize: 13.5, fontWeight: '700' },
  reelCh: { color: '#CBD5E1', fontSize: 11.5, marginTop: 2 },
  rail: { position: 'absolute', right: 10, bottom: 16, gap: 10 },
  actBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(15,23,42,0.82)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', alignItems: 'center', justifyContent: 'center' },
  actLiked: { borderColor: '#EF4444', backgroundColor: 'rgba(239,68,68,0.35)' },
  actSaved: { borderColor: '#F59E0B', backgroundColor: 'rgba(245,158,11,0.35)' },
  actIcon: { color: '#fff', fontSize: 16, fontWeight: '800' },
  lockCard: { backgroundColor: '#0F172A', borderRadius: 18, padding: 24, alignItems: 'center', gap: 12 },
  lockTitle: { color: '#fff', fontSize: 18, fontWeight: '800', textAlign: 'center' },
  lockSub: { color: '#D1FAE5', fontSize: 13, textAlign: 'center', lineHeight: 20 },
  lockBtn: { backgroundColor: '#10B981', paddingHorizontal: 18, paddingVertical: 12, borderRadius: 12 },
  lockBtnText: { color: '#fff', fontSize: 14, fontWeight: '800' },
});
