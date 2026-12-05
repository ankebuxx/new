import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius, spacing } from '../theme';

export function Panel({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.panel, style]}>{children}</View>;
}

export function H({ children }: { children: React.ReactNode }) {
  return <Text style={s.h}>{children}</Text>;
}
export function Dim({ children, style }: { children: React.ReactNode; style?: object }) {
  return <Text style={[s.dim, style]}>{children}</Text>;
}
export function Body({ children, style }: { children: React.ReactNode; style?: object }) {
  return <Text style={[s.body, style]}>{children}</Text>;
}

export function Btn({ label, onPress, kind = 'primary', disabled, busy, small }: {
  label: string; onPress: () => void; kind?: 'primary' | 'ghost' | 'danger'; disabled?: boolean; busy?: boolean; small?: boolean;
}) {
  const bg = kind === 'primary' ? colors.blue : kind === 'danger' ? 'transparent' : 'transparent';
  const border = kind === 'danger' ? colors.danger : kind === 'ghost' ? colors.panelBorder : colors.blue;
  const fg = kind === 'primary' ? '#021226' : kind === 'danger' ? colors.danger : colors.blueSoft;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      style={({ pressed }) => [s.btn, small && s.btnSmall, { backgroundColor: bg, borderColor: border, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 }]}
    >
      {busy ? <ActivityIndicator color={fg} /> : <Text style={[s.btnText, { color: fg }]}>{label}</Text>}
    </Pressable>
  );
}

export function ProgressBar({ fraction, color = colors.cyan }: { fraction: number; color?: string }) {
  return (
    <View style={s.track}>
      <View style={[s.fill, { width: `${Math.round(Math.max(0, Math.min(1, fraction)) * 100)}%`, backgroundColor: color }]} />
    </View>
  );
}

export function Badge({ text, tone = 'info' }: { text: string; tone?: 'ok' | 'warn' | 'bad' | 'info' }) {
  const c = tone === 'ok' ? colors.ok : tone === 'warn' ? colors.warn : tone === 'bad' ? colors.danger : colors.blueSoft;
  return (
    <View style={[s.badge, { borderColor: c }]}>
      <Text style={{ color: c, fontSize: 11, fontWeight: '600' }}>{text}</Text>
    </View>
  );
}

export function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.row}>
      <Text style={s.dim}>{label}</Text>
      <Text style={[s.body, { flexShrink: 1, textAlign: 'right' }]}>{value}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  panel: { backgroundColor: colors.panel, borderColor: colors.panelBorder, borderWidth: 1, borderRadius: radius.md, padding: spacing.lg, marginBottom: spacing.md },
  h: { color: colors.text, fontSize: 17, fontWeight: '700', marginBottom: spacing.sm, letterSpacing: 0.4 },
  dim: { color: colors.textDim, fontSize: 13 },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  btn: { borderWidth: 1, borderRadius: radius.md, paddingVertical: 12, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  btnSmall: { paddingVertical: 8, paddingHorizontal: 12, minHeight: 36 },
  btnText: { fontSize: 14, fontWeight: '700' },
  track: { height: 6, borderRadius: 3, backgroundColor: '#0B1D40', overflow: 'hidden', marginVertical: spacing.sm },
  fill: { height: 6, borderRadius: 3 },
  badge: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'flex-start' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 5 },
});
