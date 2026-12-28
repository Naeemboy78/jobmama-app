import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
  type PressableProps,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

/** Cinematic easing curve (slow-in, confident settle). */
export const CINE = Easing.bezier(0.16, 1, 0.3, 1);

/* ────────────── Reveal: fade + rise + de-blur-like scale, staggered by index ────────────── */
export function Reveal({
  children,
  index = 0,
  delay = 0,
  distance = 22,
  duration = 620,
  scaleFrom = 0.97,
  style,
}: {
  children: React.ReactNode;
  index?: number;
  delay?: number;
  distance?: number;
  duration?: number;
  scaleFrom?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, {
      toValue: 1,
      duration,
      delay: delay + Math.min(index, 10) * 70,
      easing: CINE,
      useNativeDriver: true,
    }).start();
  }, [v, index, delay, duration]);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: v,
          transform: [
            { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) },
            { scale: v.interpolate({ inputRange: [0, 1], outputRange: [scaleFrom, 1] }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/* ────────────── ActivePop: springy lift when a tab becomes active ────────────── */
export function ActivePop({ active, children }: { active: boolean; children: React.ReactNode }) {
  const v = useRef(new Animated.Value(active ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(v, { toValue: active ? 1 : 0, speed: 16, bounciness: 14, useNativeDriver: true }).start();
  }, [v, active]);
  return (
    <Animated.View
      style={{
        transform: [
          { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -2] }) },
          { scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.16] }) },
        ],
      }}
    >
      {children}
    </Animated.View>
  );
}

/* ────────────── PressScale: tactile spring on press ────────────── */
export function PressScale({
  children,
  style,
  scaleTo = 0.965,
  ...rest
}: PressableProps & { children: React.ReactNode; style?: StyleProp<ViewStyle>; scaleTo?: number }) {
  const s = useRef(new Animated.Value(1)).current;
  return (
    <Pressable
      {...rest}
      onPressIn={(e) => {
        Animated.spring(s, { toValue: scaleTo, speed: 40, bounciness: 0, useNativeDriver: true }).start();
        rest.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        Animated.spring(s, { toValue: 1, speed: 22, bounciness: 9, useNativeDriver: true }).start();
        rest.onPressOut?.(e);
      }}
    >
      <Animated.View style={[style, { transform: [{ scale: s }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

/* ────────────── Floating glow orb (ambient cinematic background) ────────────── */
export function FloatingOrb({
  size,
  color,
  top,
  left,
  right,
  bottom,
  drift = 26,
  period = 7000,
  opacity = 0.35,
}: {
  size: number;
  color: string;
  top?: number;
  left?: number;
  right?: number;
  bottom?: number;
  drift?: number;
  period?: number;
  opacity?: number;
}) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: period, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: period, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [v, period]);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top,
        left,
        right,
        bottom,
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        opacity,
        transform: [
          { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-drift, drift] }) },
          { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [drift * 0.6, -drift * 0.6] }) },
          { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.12] }) },
        ],
      }}
    />
  );
}

/* ────────────── Gradient surface via SVG ────────────── */
export function GradientBox({
  colors,
  style,
  children,
  start = { x: 0, y: 0 },
  end = { x: 1, y: 1 },
}: {
  colors: string[];
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
  start?: { x: number; y: number };
  end?: { x: number; y: number };
}) {
  const id = useRef(`g${Math.random().toString(36).slice(2, 8)}`).current;
  return (
    <View style={[{ overflow: 'hidden', backgroundColor: colors[0] || '#1E1B4B' }, style]}>
      <Svg style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }} width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={id} x1={start.x} y1={start.y} x2={end.x} y2={end.y}>
            {colors.map((c, i) => (
              <Stop key={i} offset={colors.length === 1 ? 0 : i / (colors.length - 1)} stopColor={c} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
      {children}
    </View>
  );
}

/* ────────────── Shimmer sweep over a button / card ────────────── */
export function ShimmerSweep({ width = 360, period = 2600 }: { width?: number; period?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(900),
        Animated.timing(v, { toValue: 1, duration: period, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [v, period]);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: -10,
        bottom: -10,
        width: 70,
        backgroundColor: 'rgba(255,255,255,0.22)',
        transform: [
          { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-90, width] }) },
          { skewX: '-18deg' },
        ],
      }}
    />
  );
}

/* ────────────── Pulsing ring (logo heartbeat) ────────────── */
export function PulseRing({ size, color = 'rgba(165,180,252,0.5)' }: { size: number; color?: string }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(v, { toValue: 1, duration: 2200, easing: Easing.out(Easing.quad), useNativeDriver: true })
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 2,
        borderColor: color,
        opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.8, 0] }),
        transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.9] }) }],
      }}
    />
  );
}

/* ────────────── Typewriter-style word-by-word cinematic title ────────────── */
export function CinematicTitle({
  text,
  style,
  delay = 200,
  step = 90,
}: {
  text: string;
  style?: StyleProp<TextStyle>;
  delay?: number;
  step?: number;
}) {
  const words = text.split(/(\s+)/);
  return (
    <Text style={style}>
      {words.map((w, i) =>
        /^\s+$/.test(w) ? (
          <Text key={i}>{w}</Text>
        ) : (
          <WordFade key={i} word={w} delay={delay + i * step} />
        )
      )}
    </Text>
  );
}

function WordFade({ word, delay }: { word: string; delay: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 520, delay, easing: CINE, useNativeDriver: true }).start();
  }, [v, delay]);
  // Nested Text can't animate transforms reliably; opacity via Animated.Text works.
  return <Animated.Text style={{ opacity: v }}>{word}</Animated.Text>;
}

/* ────────────── Animated number count-up ────────────── */
export function CountUp({
  value,
  format,
  style,
  duration = 1100,
}: {
  value: number;
  format: (n: number) => string;
  style?: StyleProp<TextStyle>;
  duration?: number;
}) {
  const v = useRef(new Animated.Value(0)).current;
  const [text, setText] = React.useState(format(0));
  useEffect(() => {
    v.setValue(0);
    const id = v.addListener(({ value: x }) => setText(format(Math.round(x))));
    Animated.timing(v, { toValue: value, duration, easing: CINE, useNativeDriver: false }).start(() =>
      setText(format(value))
    );
    return () => v.removeListener(id);
  }, [value, v, duration]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Text style={style}>{text}</Text>;
}

/* ────────────── Skeleton shimmer block ────────────── */
export function Skeleton({ height = 90, radius = 18, color = '#E2E8F0' }: { height?: number; radius?: number; color?: string }) {
  const v = useRef(new Animated.Value(0.4)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 800, useNativeDriver: true }),
        Animated.timing(v, { toValue: 0.4, duration: 800, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return <Animated.View style={{ height, borderRadius: radius, backgroundColor: color, opacity: v, marginBottom: 11 }} />;
}

/* ────────────── BlinkingDot: pulsing red/emerald live LED light (for deadlines & live badges) ────────────── */
export function BlinkingDot({
  color = '#EF4444',
  haloColor,
  size = 8,
  urgent = true,
}: {
  color?: string;
  haloColor?: string;
  size?: number;
  urgent?: boolean;
}) {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: urgent ? 650 : 1100,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: urgent ? 650 : 1100,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, urgent]);

  const halo = size * 2.3;
  return (
    <View style={{ width: halo, height: halo, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          width: halo,
          height: halo,
          borderRadius: halo / 2,
          backgroundColor: haloColor || color,
          opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.14, 0.52] }),
          transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.75, 1.22] }) }],
        }}
      />
      <Animated.View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }),
        }}
      />
    </View>
  );
}

/* ────────────── Animated progress bar ────────────── */
export function AnimatedBar({ percent, color, track }: { percent: number; color: string; track: string }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: percent, duration: 1000, easing: CINE, useNativeDriver: false }).start();
  }, [v, percent]);
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: track, marginTop: 8, overflow: 'hidden' }}>
      <Animated.View
        style={{
          height: '100%',
          borderRadius: 4,
          backgroundColor: color,
          width: v.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }),
        }}
      />
    </View>
  );
}
