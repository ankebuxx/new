import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { colors } from '../theme';
import type { JarvisStatus } from '../state/jarvis';

const STATUS_COLOR: Record<JarvisStatus, string> = {
  starting: colors.textDim,
  ready: colors.blue,
  loading_model: colors.warn,
  listening: colors.cyan,
  thinking: colors.blueSoft,
  speaking: colors.ok,
  no_model: colors.textDim,
  error: colors.danger,
};

/** Ses seviyesine ve duruma tepki veren animasyonlu yapay zekâ çekirdeği. */
export function AICore({ status, level, size = 220 }: { status: JarvisStatus; level: number; size?: number }) {
  const pulse = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const lvl = useRef(new Animated.Value(0)).current;
  const color = STATUS_COLOR[status];

  useEffect(() => {
    const speed = status === 'thinking' ? 700 : status === 'listening' ? 900 : status === 'speaking' ? 800 : 2200;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: speed, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: speed, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [status, pulse]);

  useEffect(() => {
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: status === 'thinking' ? 2500 : 9000, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [status, spin]);

  useEffect(() => {
    Animated.timing(lvl, { toValue: level, duration: 80, useNativeDriver: true }).start();
  }, [level, lvl]);

  const ring = (scale: number, i: number) => ({
    transform: [
      { scale: Animated.add(pulse.interpolate({ inputRange: [0, 1], outputRange: [scale, scale + 0.06 + i * 0.02] }), Animated.multiply(lvl, 0.18 - i * 0.03)) },
    ],
    opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55 - i * 0.1, 0.95 - i * 0.15] }),
  });
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {[0, 1, 2].map((i) => (
        <Animated.View
          key={i}
          style={[
            styles.ring,
            { width: size * (0.5 + i * 0.22), height: size * (0.5 + i * 0.22), borderRadius: size, borderColor: color, borderWidth: i === 0 ? 2.5 : 1.5, shadowColor: color },
            ring(1, i),
          ]}
        />
      ))}
      <Animated.View style={[styles.dashed, { width: size * 0.92, height: size * 0.92, borderRadius: size, borderColor: color, transform: [{ rotate }] }]} />
      <Animated.View
        style={[
          styles.nucleus,
          { width: size * 0.26, height: size * 0.26, borderRadius: size, backgroundColor: color, shadowColor: color },
          { transform: [{ scale: Animated.add(pulse.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.1] }), Animated.multiply(lvl, 0.5)) }] },
        ]}
      />
    </View>
  );
}

/** Ses seviyesine tepki veren dinamik ses dalgaları. */
export function VoiceWaves({ active, level, color = colors.cyan, bars = 21 }: { active: boolean; level: number; color?: string; bars?: number }) {
  const vals = useRef(Array.from({ length: bars }, () => new Animated.Value(0.15))).current;
  useEffect(() => {
    vals.forEach((v, i) => {
      const center = 1 - Math.abs(i - (bars - 1) / 2) / (bars / 2);
      const target = active ? 0.12 + Math.min(1, level * 1.4 + Math.random() * 0.25) * center : 0.08 + 0.05 * center;
      Animated.timing(v, { toValue: target, duration: 110, useNativeDriver: true }).start();
    });
  }, [level, active, vals, bars]);
  return (
    <View style={styles.waves}>
      {vals.map((v, i) => (
        <Animated.View key={i} style={[styles.bar, { backgroundColor: color, transform: [{ scaleY: v.interpolate({ inputRange: [0, 1], outputRange: [0.05, 1] }) }] }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { position: 'absolute', shadowOpacity: 0.9, shadowRadius: 14, shadowOffset: { width: 0, height: 0 }, elevation: 8 },
  dashed: { position: 'absolute', borderWidth: 1, borderStyle: 'dashed', opacity: 0.5 },
  nucleus: { position: 'absolute', shadowOpacity: 1, shadowRadius: 24, shadowOffset: { width: 0, height: 0 }, elevation: 12 },
  waves: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  bar: { width: 4, height: 44, borderRadius: 2 },
});
