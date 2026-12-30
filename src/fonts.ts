import React from 'react';
import { Platform, StyleSheet, Text, TextInput } from 'react-native';

function familyFor(weight: unknown): string {
  const w = String(weight ?? '400');
  if (w === 'bold' || w === '700' || w === '800' || w === '900') return 'HindSiliguri_700Bold';
  if (w === '600') return 'HindSiliguri_600SemiBold';
  if (w === '500') return 'HindSiliguri_500Medium';
  return 'HindSiliguri_400Regular';
}

/**
 * Normalizes Bengali & mixed typography on Android so:
 * 1) Tall ascenders (ি, ী, ৈ, ৌ, ঁ) and deep descenders (ু, ূ, ৃ, যুক্তবর্ণ) are NEVER sliced off by tight Latin lineHeights.
 * 2) Positive letterSpacing is cleared (positive letterSpacing breaks Bengali HarfBuzz conjunct shaping & causes right-edge overflow).
 * 3) includeFontPadding is enabled so pills, badges, inputs and cards always wrap the full glyph height cleanly inside their box.
 */
function normalizeAndroidTextStyle(flat: Record<string, unknown>, isInput: boolean): Record<string, unknown> {
  const { fontWeight, letterSpacing, lineHeight, ...rest } = flat;
  const rawSize = typeof rest.fontSize === 'number' && rest.fontSize > 0 ? rest.fontSize : 14;

  // Hind Siliguri requires ~1.52x line-height for multi-line text so top/bottom matras never collide or clip
  let safeLineHeight: number | undefined;
  if (!isInput) {
    const minSafe = Math.ceil(rawSize * 1.5);
    if (typeof lineHeight === 'number' && lineHeight > 0) {
      safeLineHeight = Math.max(lineHeight, minSafe);
    } else {
      safeLineHeight = minSafe;
    }
  }

  return {
    ...rest,
    fontFamily: typeof rest.fontFamily === 'string' && rest.fontFamily ? rest.fontFamily : familyFor(fontWeight),
    includeFontPadding: true,
    letterSpacing: typeof letterSpacing === 'number' && letterSpacing < 0 ? letterSpacing : 0,
    ...(safeLineHeight ? { lineHeight: safeLineHeight } : {}),
    ...(isInput ? { textAlignVertical: rest.multiline ? 'top' : 'center' } : {}),
  };
}

function patch(Component: any, isInput: boolean) {
  if (!Component || typeof Component.render !== 'function' || Component.__jmPatchedV2) return;
  const original = Component.render;
  Component.render = function patchedRender(...args: unknown[]) {
    const element = original.apply(this, args);
    if (!React.isValidElement(element)) return element;
    const props = (element as React.ReactElement<Record<string, unknown>>).props;
    const flat = (StyleSheet.flatten(props.style as never) || {}) as Record<string, unknown>;

    if (Platform.OS !== 'android') {
      return element;
    }

    const nextProps: Record<string, unknown> = {
      style: normalizeAndroidTextStyle(flat, isInput),
    };
    if (!isInput && props.textBreakStrategy === undefined) {
      nextProps.textBreakStrategy = 'simple';
    }
    return React.cloneElement(element as React.ReactElement<Record<string, unknown>>, nextProps);
  };
  Component.__jmPatchedV2 = true;
}

/** Synchronously activates Bengali-safe Hind Siliguri typography & box-safe line-heights across all Text & TextInput nodes. */
export function applyGlobalFont() {
  patch(Text, false);
  patch(TextInput, true);
}
