import React from 'react';
import { Platform, StyleSheet, Text, TextInput } from 'react-native';

function familyFor(weight: unknown): string {
  const w = String(weight ?? '400');
  if (w === 'bold' || w === '700' || w === '800' || w === '900') return 'HindSiliguri_700Bold';
  if (w === '600') return 'HindSiliguri_600SemiBold';
  if (w === '500') return 'HindSiliguri_500Medium';
  return 'HindSiliguri_400Regular';
}

function patch(Component: any) {
  if (!Component || typeof Component.render !== 'function' || Component.__jmPatched) return;
  const original = Component.render;
  Component.render = function patchedRender(...args: unknown[]) {
    const element = original.apply(this, args);
    if (!React.isValidElement(element)) return element;
    const props = (element as React.ReactElement<{ style?: unknown }>).props;
    const flat = (StyleSheet.flatten(props.style as never) || {}) as Record<string, unknown>;
    if (flat.fontFamily) return element;
    const { fontWeight, ...rest } = flat;
    return React.cloneElement(element as React.ReactElement<{ style?: unknown }>, {
      style: [rest, Platform.OS === 'android' ? { fontFamily: familyFor(fontWeight) } : { fontWeight }],
    });
  };
  Component.__jmPatched = true;
}

/** Synchronously activates native bundled Hind Siliguri fonts across all Text & TextInput nodes. */
export function applyGlobalFont() {
  patch(Text);
  patch(TextInput);
}
