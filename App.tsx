import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  BackHandler,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { WebView, type WebViewNavigation } from 'react-native-webview';

const WEB_URL = 'https://jobmama.pages.dev';
const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://chakri-sathi-api.chakri-sathi-web.workers.dev';
const TOKEN_KEY = 'jobmama-session';
const SEEN_NOTICES_KEY = 'jobmama-seen-notices';
const MOBILE_CHROME_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

type Notice = {
  id: string;
  title: string;
  body: string;
  created_at: number;
  read_at: number | null;
  source_url?: string | null;
  job_url?: string | null;
};

async function apiFetch<T>(path: string, token: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (init.body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { ...headers, ...((init.headers as Record<string, string>) || {}) },
  });
  const body = (await res.json().catch(() => ({}))) as { detail?: string };
  if (!res.ok) throw new Error(body.detail || `HTTP ${res.status}`);
  return body as T;
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [userName, setUserName] = useState('');
  const [loginModal, setLoginModal] = useState(false);
  const [noticesModal, setNoticesModal] = useState(false);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [webLoading, setWebLoading] = useState(true);
  const [canGoBack, setCanGoBack] = useState(false);
  const [webKey, setWebKey] = useState(0);

  const webRef = useRef<WebView | null>(null);
  const tokenRef = useRef<string | null>(null);

  const setupNotifications = useCallback(async () => {
    try {
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('jobmama-alerts', {
          name: 'চাকরির যোগ্যতা ও ডেডলাইন অ্যালার্ট',
          importance: Notifications.AndroidImportance.HIGH,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#123B70',
        });
      }
      const { status } = await Notifications.getPermissionsAsync();
      if (status !== 'granted') {
        await Notifications.requestPermissionsAsync();
      }
    } catch {
      // ignore on unsupported devices
    }
  }, []);

  const syncNotifications = useCallback(async (authToken: string, triggerLocalPush = true) => {
    if (!authToken) return;
    try {
      const data = await apiFetch<{ items?: Notice[] }>('/me/notifications', authToken);
      const list = Array.isArray(data.items) ? data.items : [];
      setNotices(list);

      if (!triggerLocalPush) return;
      const seenRaw = await AsyncStorage.getItem(SEEN_NOTICES_KEY);
      const seenSet = new Set<string>(seenRaw ? JSON.parse(seenRaw) : []);
      const freshUnread = list.filter((n) => !n.read_at && !seenSet.has(n.id));
      for (const n of freshUnread.slice(0, 3)) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: n.title || 'JobMama নতুন চাকরির অ্যালার্ট',
            body: n.body || 'আপনার যোগ্যতার সাথে মিলে যাওয়া নতুন চাকরি পাওয়া গেছে।',
            data: { url: n.source_url || n.job_url || WEB_URL },
          },
          trigger: null,
        }).catch(() => {});
      }
      const nextSeen = Array.from(new Set([...seenSet, ...list.map((n) => n.id)])).slice(-200);
      await AsyncStorage.setItem(SEEN_NOTICES_KEY, JSON.stringify(nextSeen));
    } catch {
      // ignore offline errors
    }
  }, []);

  // Boot: verify stored session token
  useEffect(() => {
    let active = true;
    void setupNotifications();
    void (async () => {
      try {
        const savedToken = await SecureStore.getItemAsync(TOKEN_KEY);
        if (savedToken) {
          const me = await apiFetch<{ name?: string }>('/me', savedToken);
          if (active) {
            tokenRef.current = savedToken;
            setToken(savedToken);
            setUserName(me.name || '');
            void syncNotifications(savedToken, true);
          }
        }
      } catch {
        await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => {});
      } finally {
        if (active) setBooting(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [setupNotifications, syncNotifications]);

  // Poll notifications on foreground resume & every 60s
  useEffect(() => {
    if (!token) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && tokenRef.current) {
        void syncNotifications(tokenRef.current, true);
      }
    });
    const timer = setInterval(() => {
      if (tokenRef.current) void syncNotifications(tokenRef.current, true);
    }, 60000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [syncNotifications, token]);

  // Android hardware back button
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (noticesModal) {
        setNoticesModal(false);
        return true;
      }
      if (loginModal) {
        setLoginModal(false);
        return true;
      }
      if (canGoBack && webRef.current) {
        webRef.current.goBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [canGoBack, loginModal, noticesModal]);

  const handleAuthSuccess = useCallback(
    async (newToken: string) => {
      if (!newToken || newToken === tokenRef.current) return;
      tokenRef.current = newToken;
      await SecureStore.setItemAsync(TOKEN_KEY, newToken);
      setToken(newToken);
      setLoginModal(false);
      try {
        const me = await apiFetch<{ name?: string }>('/me', newToken);
        setUserName(me.name || '');
      } catch {}
      void syncNotifications(newToken, true);
    },
    [syncNotifications]
  );

  const handleLogout = () => {
    Alert.alert('লগ আউট করবেন?', 'অ্যাপ থেকে সাইন আউট করলে পুনরায় লগইন করতে হবে।', [
      { text: 'থাক', style: 'cancel' },
      {
        text: 'লগ আউট',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            if (tokenRef.current) {
              void apiFetch('/auth/logout', tokenRef.current, { method: 'POST' }).catch(() => {});
            }
            tokenRef.current = null;
            await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => {});
            setToken(null);
            setUserName('');
            setNotices([]);
          })();
        },
      },
    ]);
  };

  const unreadCount = notices.filter((n) => !n.read_at).length;

  const markAllRead = async () => {
    if (!token) return;
    try {
      await apiFetch('/me/notifications/read-all', token, { method: 'POST' });
      const now = Math.floor(Date.now() / 1000);
      setNotices((prev) => prev.map((n) => ({ ...n, read_at: n.read_at || now })));
    } catch {}
  };

  if (booting) {
    return (
      <SafeAreaView style={s.safe}>
        <StatusBar backgroundColor="#0F172A" barStyle="light-content" />
        <View style={s.center}>
          <Image source={require('./assets/jobmama-icon.png')} style={s.bootLogo} />
          <Text style={s.bootBrand}>JobMama</Text>
          <ActivityIndicator color="#10B981" size="large" style={{ marginTop: 16 }} />
          <Text style={s.bootHint}>অ্যাপ প্রস্তুত হচ্ছে…</Text>
        </View>
      </SafeAreaView>
    );
  }

  // Mandatory Login Gate at App Startup
  if (!token) {
    return (
      <SafeAreaView style={s.safe}>
        <StatusBar backgroundColor="#0F172A" barStyle="light-content" />
        <ScrollView contentContainerStyle={s.loginWrap}>
          <Image source={require('./assets/jobmama-logo-transparent.png')} style={s.loginLogo} resizeMode="contain" />
          <Text style={s.loginBadge}>OFFICIAL ANDROID APP</Text>
          <Text style={s.loginTitle}>শুরু করতে সাইন ইন করুন</Text>
          <Text style={s.loginSub}>
            আপনার যোগ্যতার চাকরির তাৎক্ষণিক নোটিফিকেশন, JobMama Academy, স্টাডি রিলস, দৈনিক পত্রিকা ও AI মক ভাইভা ব্যবহার করতে Google দিয়ে লগইন করুন।
          </Text>
          <View style={s.featureBox}>
            <Text style={s.featureItem}>✓ যোগ্যতার সাথে মিললেই Android নোটিফিকেশন</Text>
            <Text style={s.featureItem}>✓ ১,৪৯০+ সরকারি, ব্যাংক ও বেসরকারি সার্কুলার</Text>
            <Text style={s.featureItem}>✓ JobMama Academy, স্টাডি রিলস ও AI মক ভাইভা</Text>
            <Text style={s.featureItem}>✓ দৈনিক বাংলা ও ইংরেজি পত্রিকা PDF রিডার</Text>
          </View>
          <Pressable style={s.loginBtn} onPress={() => setLoginModal(true)}>
            <Text style={s.loginBtnText}>Google দিয়ে চালিয়ে যান</Text>
          </Pressable>
          <Text style={s.securityNote}>🔒 আপনার Google পাসওয়ার্ড কখনোই সংরক্ষণ করা হয় না</Text>
        </ScrollView>

        <Modal visible={loginModal} animationType="slide" onRequestClose={() => setLoginModal(false)}>
          <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }}>
            <View style={s.modalBar}>
              <Text style={s.modalTitle}>Google দিয়ে JobMama-তে লগইন</Text>
              <Pressable onPress={() => setLoginModal(false)} style={s.closeBtn}>
                <Text style={s.closeBtnText}>বন্ধ করুন</Text>
              </Pressable>
            </View>
            <WebView
              source={{ uri: `${WEB_URL}/?app=android_login` }}
              userAgent={MOBILE_CHROME_UA}
              javaScriptEnabled
              domStorageEnabled
              thirdPartyCookiesEnabled
              sharedCookiesEnabled
              injectedJavaScript={`
                (function() {
                  var iv = setInterval(function() {
                    try {
                      var t = localStorage.getItem('cs-auth-token');
                      if (t && t.length > 10) {
                        clearInterval(iv);
                        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'AUTH_TOKEN', token: t }));
                      }
                    } catch (e) {}
                  }, 400);
                })();
                true;
              `}
              onMessage={(ev) => {
                try {
                  const msg = JSON.parse(ev.nativeEvent.data);
                  if (msg?.type === 'AUTH_TOKEN' && typeof msg.token === 'string') {
                    void handleAuthSuccess(msg.token);
                  }
                } catch {}
              }}
            />
          </SafeAreaView>
        </Modal>
      </SafeAreaView>
    );
  }

  const preloadAuthScript = `
    (function() {
      try {
        localStorage.setItem('cs-auth-token', ${JSON.stringify(token)});
        document.cookie = 'cs-auth-token=' + encodeURIComponent(${JSON.stringify(token)}) + '; path=/; max-age=2592000; SameSite=Lax';
      } catch (e) {}
    })();
    true;
  `;

  return (
    <SafeAreaView style={s.appSafe}>
      <StatusBar backgroundColor="#0F172A" barStyle="light-content" />
      <View style={s.topBar}>
        <View style={s.topBrand}>
          <Image source={require('./assets/jobmama-icon.png')} style={s.topLogo} />
          <View>
            <Text style={s.topTitle}>JobMama</Text>
            <Text style={s.topSub} numberOfLines={1}>
              {userName || 'আপনার ক্যারিয়ার সঙ্গী'}
            </Text>
          </View>
        </View>
        <View style={s.topActions}>
          <Pressable
            style={s.iconBtn}
            onPress={() => {
              if (token) void syncNotifications(token, false);
              setNoticesModal(true);
            }}
          >
            <Text style={s.iconText}>🔔{unreadCount > 0 ? ` ${unreadCount}` : ''}</Text>
          </Pressable>
          <Pressable style={s.iconBtn} onPress={() => setWebKey((k) => k + 1)}>
            <Text style={s.iconText}>↻</Text>
          </Pressable>
          <Pressable style={s.iconBtn} onPress={handleLogout}>
            <Text style={s.iconText}>লগআউট</Text>
          </Pressable>
        </View>
      </View>

      <View style={{ flex: 1 }}>
        {webLoading && (
          <View style={s.webLoader}>
            <ActivityIndicator color="#10B981" size="small" />
          </View>
        )}
        <WebView
          key={webKey}
          ref={webRef}
          source={{ uri: `${WEB_URL}/?app=android` }}
          userAgent={MOBILE_CHROME_UA}
          javaScriptEnabled
          domStorageEnabled
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          allowsFullscreenVideo
          injectedJavaScriptBeforeContentLoaded={preloadAuthScript}
          onLoadStart={() => setWebLoading(true)}
          onLoadEnd={() => setWebLoading(false)}
          onNavigationStateChange={(navState: WebViewNavigation) => {
            setCanGoBack(navState.canGoBack);
          }}
          onShouldStartLoadWithRequest={(req) => {
            const url = req.url || '';
            if (
              url.startsWith(WEB_URL) ||
              url.startsWith('https://accounts.google.com') ||
              url.startsWith('https://www.youtube-nocookie.com') ||
              url.startsWith('https://www.youtube.com/embed') ||
              url === 'about:blank'
            ) {
              return true;
            }
            if (url.startsWith('http://') || url.startsWith('https://')) {
              void Linking.openURL(url);
              return false;
            }
            return true;
          }}
        />
      </View>

      <Modal visible={noticesModal} animationType="slide" onRequestClose={() => setNoticesModal(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#F8FAFC' }}>
          <View style={s.modalBar}>
            <Text style={s.modalTitle}>যোগ্যতার চাকরির নোটিফিকেশন ({unreadCount} নতুন)</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {unreadCount > 0 && (
                <Pressable onPress={() => void markAllRead()} style={s.closeBtn}>
                  <Text style={s.closeBtnText}>সব পড়ুন</Text>
                </Pressable>
              )}
              <Pressable onPress={() => setNoticesModal(false)} style={s.closeBtn}>
                <Text style={s.closeBtnText}>বন্ধ</Text>
              </Pressable>
            </View>
          </View>
          <ScrollView contentContainerStyle={{ padding: 14, gap: 10 }}>
            {notices.length === 0 ? (
              <View style={s.emptyNotice}>
                <Text style={s.emptyTitle}>এখনো কোনো নোটিফিকেশন নেই</Text>
                <Text style={s.emptySub}>প্রোফাইলে শিক্ষাগত যোগ্যতা সংরক্ষণ করলে মিল পাওয়া চাকরির অ্যালার্ট এখানে ও ফোনের নোটিফিকেশনে আসবে।</Text>
              </View>
            ) : (
              notices.map((n) => (
                <Pressable
                  key={n.id}
                  style={[s.noticeCard, !n.read_at && s.noticeUnread]}
                  onPress={() => {
                    setNoticesModal(false);
                    const target = n.source_url || n.job_url;
                    if (target) void Linking.openURL(target);
                  }}
                >
                  <Text style={s.noticeTitle}>{n.title}</Text>
                  <Text style={s.noticeBody}>{n.body}</Text>
                </Pressable>
              ))
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#0F172A' },
  appSafe: { flex: 1, backgroundColor: '#0F172A' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  bootLogo: { width: 88, height: 88, borderRadius: 20 },
  bootBrand: { fontSize: 24, fontWeight: '800', color: '#FFFFFF', marginTop: 12 },
  bootHint: { fontSize: 13, color: '#94A3B8', marginTop: 8 },
  loginWrap: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  loginLogo: { width: 170, height: 90, marginBottom: 8 },
  loginBadge: {
    fontSize: 11,
    fontWeight: '800',
    color: '#34D399',
    letterSpacing: 1.2,
    marginBottom: 8,
  },
  loginTitle: { fontSize: 24, fontWeight: '800', color: '#FFFFFF', textAlign: 'center', marginBottom: 10 },
  loginSub: { fontSize: 14, color: '#CBD5E1', textAlign: 'center', lineHeight: 22, marginBottom: 18 },
  featureBox: {
    width: '100%',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 16,
    padding: 16,
    gap: 10,
    marginBottom: 22,
  },
  featureItem: { fontSize: 13.5, color: '#E2E8F0', fontWeight: '600' },
  loginBtn: {
    width: '100%',
    minHeight: 52,
    borderRadius: 14,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  loginBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  securityNote: { fontSize: 12, color: '#94A3B8', marginTop: 14 },
  topBar: {
    height: 54,
    paddingHorizontal: 12,
    backgroundColor: '#0F172A',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  topBrand: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  topLogo: { width: 32, height: 32, borderRadius: 8 },
  topTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  topSub: { color: '#94A3B8', fontSize: 11, maxWidth: 140 },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  iconBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  iconText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  webLoader: {
    position: 'absolute',
    top: 8,
    right: 8,
    zIndex: 10,
    backgroundColor: '#0F172A',
    borderRadius: 999,
    padding: 6,
  },
  modalBar: {
    padding: 14,
    backgroundColor: '#0F172A',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  modalTitle: { color: '#FFFFFF', fontSize: 14, fontWeight: '700', flex: 1 },
  closeBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, backgroundColor: '#1E293B' },
  closeBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  emptyNotice: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 20, borderWidth: 1, borderColor: '#E2E8F0' },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A', marginBottom: 6 },
  emptySub: { fontSize: 13, color: '#475569', lineHeight: 20 },
  noticeCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  noticeUnread: { borderLeftWidth: 4, borderLeftColor: '#10B981' },
  noticeTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A', marginBottom: 4 },
  noticeBody: { fontSize: 13, color: '#334155', lineHeight: 19 },
});
