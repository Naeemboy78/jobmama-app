import React from 'react';
import {
  NativeModules,
  Platform,
  requireNativeComponent,
  StyleSheet,
  UIManager,
  View,
} from 'react-native';

const NATIVE_VIEW_NAME = 'JobMamaAdBanner';

const hasNativeBanner =
  Platform.OS === 'android' &&
  Boolean(UIManager.getViewManagerConfig?.(NATIVE_VIEW_NAME));

const NativeJobMamaAdBanner = hasNativeBanner
  ? requireNativeComponent<{ style?: any }>(NATIVE_VIEW_NAME)
  : null;

/**
 * Renders a clean, centered 320x50 Google AdMob Banner (`JobMama_Banner`) on Android.
 * Never crashes on iOS/Web or when offline.
 */
export function AdBanner({ backgroundColor = 'transparent' }: { backgroundColor?: string }) {
  if (!NativeJobMamaAdBanner) return null;
  return (
    <View style={[styles.wrap, { backgroundColor }]}>
      <NativeJobMamaAdBanner style={styles.banner} />
    </View>
  );
}

/**
 * Gently triggers a preloaded Google AdMob Interstitial (`JobMama_Interstitial`)
 * with an enforced 3-minute cooldown in native Kotlin so users are never annoyed.
 */
export function triggerGentleInterstitial(): void {
  if (Platform.OS !== 'android') return;
  try {
    const bgMod = (NativeModules as any)?.JobMamaBg;
    if (bgMod?.showInterstitialIfReady) {
      void bgMod.showInterstitialIfReady().catch(() => {});
    }
  } catch {
    /* ignore */
  }
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
    overflow: 'hidden',
  },
  banner: {
    width: 320,
    height: 50,
  },
});
