import React from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { AICore, VoiceWaves } from '../components/Core';
import { Body, Btn, Dim, H, Panel, ProgressBar } from '../components/ui';
import { STATUS_LABEL, useJarvis } from '../state/jarvis';
import { colors } from '../theme';
import { formatBytes } from '../services/hardware';

export function Dashboard({ go }: { go: (tab: string) => void }) {
  const j = useJarvis();
  const { width, height } = useWindowDimensions();
  const wide = width > height;
  const coreSize = wide ? Math.min(height - 80, 260) : Math.min(width - 48, 280);
  const listening = j.status === 'listening';
  const speaking = j.status === 'speaking';

  const core = (
    <View style={{ alignItems: 'center', justifyContent: 'center', flex: wide ? 1 : undefined, paddingVertical: 8 }}>
      <AICore status={j.status} level={j.level} size={coreSize} />
      <Text style={styles.status}>{STATUS_LABEL[j.status].toUpperCase()}</Text>
      <Dim style={{ textAlign: 'center', marginBottom: 8, paddingHorizontal: 16 }}>{j.statusDetail}</Dim>
      <VoiceWaves active={listening || speaking} level={j.level} color={speaking ? colors.ok : colors.cyan} />
      {j.status === 'loading_model' && <View style={{ width: 220 }}><ProgressBar fraction={j.loadProgress} color={colors.warn} /></View>}
    </View>
  );

  const info = (
    <View style={{ flex: wide ? 1 : undefined }}>
      <Panel>
        <H>Hızlı işlemler</H>
        <View style={{ gap: 10 }}>
          <Btn label={listening ? 'Konuşmayı bitir ve gönder' : '🎙  Konuş'} onPress={() => { j.toggleMic(); }} disabled={!j.activeLlm} />
          <Btn label="Yazılı sohbet" kind="ghost" onPress={() => go('chat')} />
          {(j.status === 'thinking' || j.status === 'speaking') && <Btn label="Durdur" kind="danger" onPress={() => { j.stop(); }} />}
          {!j.activeLlm && j.status !== 'loading_model' && <Btn label="Model indir" kind="ghost" onPress={() => go('models')} />}
        </View>
      </Panel>
      <Panel>
        <H>Durum</H>
        <Body>Model: {j.activeLlm ? j.activeLlm.name : 'yüklü değil'}</Body>
        <Body>İnternet gerekmez: {j.activeLlm ? 'evet, çevrimdışı çalışır' : '—'}</Body>
        {j.hw && <Body>RAM: {formatBytes(j.hw.totalRamBytes)} • Boş alan: {formatBytes(j.hw.freeStorageBytes)}</Body>}
        {j.hw?.batteryLevel != null && <Body>Pil: %{Math.round(j.hw.batteryLevel * 100)}</Body>}
      </Panel>
    </View>
  );

  return (
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      {wide ? <View style={{ flexDirection: 'row', gap: 16 }}>{core}{info}</View> : <>{core}{info}</>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  status: { color: colors.cyan, fontSize: 18, fontWeight: '800', letterSpacing: 4, marginTop: 12 },
});
