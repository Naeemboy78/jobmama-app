import React, { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Download, Sparkles, X } from 'lucide-react-native';
import type { AppTheme, Lang } from './theme';

export const CURRENT_APP_BUILD_NUMBER = 2;
const REMOTE_CONFIG_URL = 'https://jobmama.pages.dev/app-config.json';

type RemoteAppConfig = {
  buildNumber?: number;
  versionName?: string;
  apkUrl?: string;
  changelogBn?: string;
  announcementBn?: string;
};

/**
 * Checks `https://jobmama.pages.dev/app-config.json` silently on launch.
 * - Shows a sleek 1-tap update banner only when a newer APK buildNumber is published.
 * - Also renders optional live cloud announcements without requiring an APK reinstall!
 */
export function AppUpdateBanner({ theme, lang }: { theme: AppTheme; lang: Lang }) {
  const [updateInfo, setUpdateInfo] = useState<RemoteAppConfig | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const res = await fetch(`${REMOTE_CONFIG_URL}?t=${Date.now()}`);
        if (!res.ok) return;
        const data = (await res.json()) as RemoteAppConfig;
        if (!alive) return;
        if (typeof data.buildNumber === 'number' && data.buildNumber > CURRENT_APP_BUILD_NUMBER && data.apkUrl) {
          setUpdateInfo(data);
        }
        if (typeof data.announcementBn === 'string' && data.announcementBn.trim()) {
          setAnnouncement(data.announcementBn.trim());
        }
      } catch {
        /* ignore offline */
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (dismissed) return null;

  if (updateInfo?.apkUrl) {
    return (
      <View style={[st.bar, { backgroundColor: '#0F2747', borderBottomColor: '#1E3A8A' }]}>
        <Sparkles size={16} color="#38BDF8" />
        <View style={{ flex: 1 }}>
          <Text style={st.title} numberOfLines={1}>
            {lang === 'en'
              ? `New JobMama Update (v${updateInfo.versionName || 'Latest'})`
              : `JobMama-র নতুন আপডেট এসেছে (v${updateInfo.versionName || 'নতুন'})`}
          </Text>
          {Boolean(updateInfo.changelogBn) && (
            <Text style={st.sub} numberOfLines={1}>
              {updateInfo.changelogBn}
            </Text>
          )}
        </View>
        <Pressable
          onPress={() => void Linking.openURL(updateInfo.apkUrl!)}
          style={st.btn}
        >
          <Download size={13} color="#0F2747" />
          <Text style={st.btnText}>{lang === 'en' ? 'Update' : 'আপডেট'}</Text>
        </Pressable>
        <Pressable onPress={() => setDismissed(true)} hitSlop={8}>
          <X size={15} color="#94A3B8" />
        </Pressable>
      </View>
    );
  }

  if (announcement) {
    return (
      <View style={[st.bar, { backgroundColor: theme.primarySoft, borderBottomColor: theme.border }]}>
        <Sparkles size={15} color={theme.primary} />
        <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '800', flex: 1 }} numberOfLines={2}>
          {announcement}
        </Text>
        <Pressable onPress={() => setDismissed(true)} hitSlop={8}>
          <X size={15} color={theme.textMuted} />
        </Pressable>
      </View>
    );
  }

  return null;
}

const st = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 12.2,
    fontWeight: '900',
  },
  sub: {
    color: '#CBD5E1',
    fontSize: 11,
    marginTop: 1,
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
  },
  btnText: {
    color: '#0F2747',
    fontSize: 11.5,
    fontWeight: '900',
  },
});
