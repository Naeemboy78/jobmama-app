import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Image,
  Linking,
  Platform,
  Pressable,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Notifications from 'expo-notifications';
import * as WebBrowser from 'expo-web-browser';
import { WebView, type WebViewMessageEvent, type WebViewNavigation } from 'react-native-webview';
import { API_URL, WEB_URL } from './src/api';

WebBrowser.maybeCompleteAuthSession();

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

const INJECTED_BRIDGE_JS = `
(function() {
  if (window.__jmBridgeInstalled) return;
  window.__jmBridgeInstalled = true;

  var lastToken = null;
  function syncToken() {
    try {
      var tok = localStorage.getItem('cs-auth-token') || '';
      if (tok !== lastToken) {
        lastToken = tok;
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'AUTH_TOKEN', token: tok }));
      }
    } catch (e) {}
  }

  // Intercept Google Sign-In iframe/popup/button attempts if Google blocks WebView user-agent
  window.addEventListener('message', function(ev) {
    try {
      if (typeof ev.data === 'string' && ev.data.indexOf('disallowed_useragent') !== -1) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'OPEN_GOOGLE_AUTH' }));
      }
    } catch (e) {}
  });

  // Expose helper for website or fallback trigger
  window.__jmOpenGoogleAuth = function() {
    window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'OPEN_GOOGLE_AUTH' }));
  };

  setInterval(syncToken, 1500);
  syncToken();
})();
true;
`;

export default function App() {
  const webRef = useRef<any>(null);
  const [currentUrl, setCurrentUrl] = useState(WEB_URL);
  const [canGoBack, setCanGoBack] = useState(false);
  const [firstLoad, setFirstLoad] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [sessionToken, setSessionToken] = useState<string>('');
  const [pushToken, setPushToken] = useState<string>('');
  const googleAuthActiveRef = useRef(false);

  // Android Hardware Back Button -> WebView goBack
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (canGoBack && webRef.current) {
        webRef.current.goBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [canGoBack]);

  // Request notification permissions and get Expo Push Token
  useEffect(() => {
    void (async () => {
      try {
        if (Platform.OS === 'android') {
          await Notifications.setNotificationChannelAsync('jobmama-alerts', {
            name: 'JobMama Job & Exam Alerts',
            importance: Notifications.AndroidImportance.HIGH,
            sound: 'default',
          });
        }
        const { status: existing } = await Notifications.getPermissionsAsync();
        let finalStatus = existing;
        if (existing !== 'granted') {
          const req = await Notifications.requestPermissionsAsync();
          finalStatus = req.status;
        }
        if (finalStatus !== 'granted') return;
        const tok = await Notifications.getExpoPushTokenAsync().catch(() => null);
        if (tok?.data) setPushToken(tok.data);
      } catch {
        // Ignore on devices without Play Services
      }
    })();
  }, []);

  // Sync push token with backend whenever WebView sessionToken changes
  useEffect(() => {
    if (!pushToken) return;
    if (sessionToken) {
      void fetch(`${API_URL}/me/mobile-push-token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ token: pushToken, platform: Platform.OS, appVersion: '1.0.0' }),
      }).catch(() => {});
    }
  }, [sessionToken, pushToken]);

  // Deep link when user taps a push notification
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as { jobUrl?: string } | undefined;
      if (data?.jobUrl) {
        const target = `${WEB_URL}/?job=${encodeURIComponent(data.jobUrl)}`;
        setCurrentUrl(target);
        webRef.current?.injectJavaScript(`window.location.href = ${JSON.stringify(target)}; true;`);
      }
    });
    return () => sub.remove();
  }, []);

  const launchGoogleAuth = useCallback(async () => {
    if (googleAuthActiveRef.current) return;
    googleAuthActiveRef.current = true;
    setAuthBusy(true);
    try {
      const res = await WebBrowser.openAuthSessionAsync(`${WEB_URL}/?mobile_auth=1`, 'jobmama://auth');
      if (res.type === 'success' && res.url) {
        const query = res.url.split('?')[1] || '';
        const params = new URLSearchParams(query);
        const token = params.get('token');
        if (token && webRef.current) {
          setSessionToken(token);
          webRef.current.injectJavaScript(`
            try {
              localStorage.setItem('cs-auth-token', ${JSON.stringify(token)});
              window.location.href = ${JSON.stringify(WEB_URL + '/')};
            } catch (e) {}
            true;
          `);
        }
      }
    } finally {
      googleAuthActiveRef.current = false;
      setAuthBusy(false);
    }
  }, []);

  const handleShouldStartLoad = useCallback(
    (req: WebViewNavigation) => {
      const url = req.url || '';
      if (!url) return false;

      // Intercept Google OAuth inside WebView so it never hits 403 disallowed_useragent
      if (
        url.includes('accounts.google.com') ||
        url.includes('accounts.youtube.com') ||
        url.includes('mobile_auth=1')
      ) {
        void launchGoogleAuth();
        return false;
      }

      // Handle jobmama:// deep links
      if (url.startsWith('jobmama://')) {
        return false;
      }

      // Allow JobMama website, API, and embedded YouTube players inside WebView
      const isInternal =
        url.startsWith(WEB_URL) ||
        url.startsWith('https://chakri-sathi-api.') ||
        url.startsWith('https://www.youtube.com/embed/') ||
        url.startsWith('https://youtube.com/embed/') ||
        url.startsWith('about:blank') ||
        url.startsWith('blob:') ||
        url.startsWith('data:');

      if (isInternal) return true;

      // External links (Teletalk apply, PDF circulars, GitHub, etc.) open in system browser
      void Linking.openURL(url);
      return false;
    },
    [launchGoogleAuth]
  );

  const handleMessage = useCallback(
    (event: WebViewMessageEvent) => {
      try {
        const msg = JSON.parse(event.nativeEvent.data) as { type?: string; token?: string };
        if (msg.type === 'AUTH_TOKEN') {
          const next = typeof msg.token === 'string' ? msg.token : '';
          if (sessionToken && !next && pushToken) {
            // User logged out inside WebView -> unregister mobile push token
            void fetch(`${API_URL}/me/mobile-push-token`, {
              method: 'DELETE',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${sessionToken}`,
              },
              body: JSON.stringify({ token: pushToken }),
            }).catch(() => {});
          }
          setSessionToken(next);
        } else if (msg.type === 'OPEN_GOOGLE_AUTH') {
          void launchGoogleAuth();
        }
      } catch {
        // ignore non-JSON messages
      }
    },
    [launchGoogleAuth, pushToken, sessionToken]
  );

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {loadError ? (
        <View style={styles.errorWrap}>
          <Image source={require('./assets/jobmama-logo-transparent.png')} style={styles.logo} resizeMode="contain" />
          <Text style={styles.errorTitle}>ইন্টারনেট সংযোগ পাওয়া যায়নি</Text>
          <Text style={styles.errorSub}>আপনার ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।</Text>
          <Pressable
            onPress={() => {
              setLoadError(false);
              webRef.current?.reload();
            }}
            style={styles.retryBtn}
          >
            <Text style={styles.retryText}>আবার চেষ্টা করুন</Text>
          </Pressable>
        </View>
      ) : (
        <WebView
          ref={webRef}
          source={{ uri: currentUrl }}
          style={styles.webview}
          javaScriptEnabled
          domStorageEnabled
          sharedCookiesEnabled
          thirdPartyCookiesEnabled
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          allowFileAccess
          scalesPageToFit
          pullToRefreshEnabled
          setSupportMultipleWindows={false}
          injectedJavaScript={INJECTED_BRIDGE_JS}
          onMessage={handleMessage}
          onShouldStartLoadWithRequest={handleShouldStartLoad}
          onNavigationStateChange={(nav: WebViewNavigation): void => {
            setCanGoBack(nav.canGoBack);
          }}
          onLoadEnd={() => {
            setFirstLoad(false);
            setLoadError(false);
          }}
          onError={() => {
            setFirstLoad(false);
            setLoadError(true);
          }}
        />
      )}

      {(firstLoad || authBusy) && (
        <View style={styles.splashOverlay}>
          <Image source={require('./assets/jobmama-logo-transparent.png')} style={styles.logo} resizeMode="contain" />
          <Text style={styles.splashTitle}>JobMama</Text>
          <Text style={styles.splashSub}>
            {authBusy ? 'Google সাইন-ইন সম্পন্ন হচ্ছে…' : 'আপনার ক্যারিয়ারের সঙ্গী'}
          </Text>
          <ActivityIndicator size="small" color="#155EEF" style={{ marginTop: 20 }} />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  webview: { flex: 1, backgroundColor: '#F5F7FB' },
  splashOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#F7F9FC',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  logo: { width: 78, height: 78, marginBottom: 14 },
  splashTitle: { fontSize: 26, fontWeight: '900', color: '#0F2747' },
  splashSub: { fontSize: 13, fontWeight: '600', color: '#64748B', marginTop: 4 },
  errorWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#F5F7FB' },
  errorTitle: { fontSize: 18, fontWeight: '800', color: '#0F2747', marginBottom: 6 },
  errorSub: { fontSize: 13, color: '#64748B', textAlign: 'center', marginBottom: 18 },
  retryBtn: { backgroundColor: '#155EEF', paddingHorizontal: 22, paddingVertical: 12, borderRadius: 12 },
  retryText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
});
