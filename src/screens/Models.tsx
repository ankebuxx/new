import React from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { Badge, Body, Btn, Dim, H, Panel, ProgressBar } from '../components/ui';
import { useJarvis } from '../state/jarvis';
import { LLM_MODELS, STT_MODELS, checkCompatibility, type CatalogModel } from '../services/catalog';
import { formatBytes } from '../services/hardware';

function ModelCard({ m }: { m: CatalogModel }) {
  const j = useJarvis();
  const dlState = j.downloads[m.id];
  const isInstalled = !!j.installed[m.id];
  const compat = j.hw ? checkCompatibility(m, j.hw) : null;
  const isActive = j.activeLlm?.id === m.id;
  const downloading = dlState?.state === 'downloading';
  const tone = compat?.level === 'uygun' ? 'ok' : compat?.level === 'sınırda' ? 'warn' : 'bad';

  const confirmDelete = () =>
    Alert.alert('Model silinsin mi?', `${m.name} cihazdan silinecek.`, [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Sil', style: 'destructive', onPress: () => { j.deleteModel(m); } },
    ]);

  return (
    <Panel>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <H>{m.name}</H>
        {isActive && <Badge text="Aktif" tone="ok" />}
        {j.recommended?.id === m.id && !isActive && <Badge text="Önerilen" />}
      </View>
      <Dim>Parametre: {m.params} • {m.quant}</Dim>
      <Dim>İndirme boyutu: ~{formatBytes(m.approxBytes)}{m.kind === 'llm' ? ` • Tahmini bellek: ~${formatBytes(m.approxRamBytes)}` : ''}</Dim>
      <Body style={{ marginVertical: 6 }}>{m.notes}</Body>
      {compat && <View style={{ marginBottom: 8 }}><Badge text={`Cihaz: ${compat.level}`} tone={tone} /><Dim style={{ marginTop: 4 }}>{compat.reason}</Dim></View>}
      {(downloading || dlState?.state === 'paused') && (
        <View>
          <ProgressBar fraction={dlState.fraction} />
          <Dim>{formatBytes(dlState.written)} / {formatBytes(dlState.total)} ({Math.round(dlState.fraction * 100)}%){dlState.state === 'paused' ? ' • duraklatıldı' : ''}</Dim>
        </View>
      )}
      {dlState?.state === 'error' && <Dim style={{ color: '#FF5A6E', marginBottom: 6 }}>{dlState.error}</Dim>}
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
        {!isInstalled && !downloading && <Btn small label={dlState?.state === 'paused' ? 'Devam et' : 'İndir'} onPress={() => { j.startDownload(m); }} disabled={compat?.level === 'uygun değil'} />}
        {downloading && <Btn small kind="ghost" label="Duraklat" onPress={() => { j.pauseDownload(m); }} />}
        {isInstalled && m.kind === 'llm' && !isActive && <Btn small label="Bu modeli kullan" onPress={() => { j.selectLlm(m); }} disabled={j.status === 'loading_model'} />}
        {isInstalled && <Btn small kind="danger" label="Sil" onPress={confirmDelete} />}
      </View>
    </Panel>
  );
}

export function Models() {
  const j = useJarvis();
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      {j.recommended && (
        <Panel>
          <H>Cihazınıza önerilen model</H>
          <Body>{j.recommended.name} ({j.recommended.quant})</Body>
          <Dim>Öneri; kullanılabilir bellek tahmini, model boyutu ve boş depolama alanına göre yapıldı. İsterseniz aşağıdan başka bir model seçebilirsiniz. Yükleme sırasında bellek yetmezse otomatik olarak daha küçük bağlam denenir.</Dim>
        </Panel>
      )}
      <H>Yapay zekâ modelleri</H>
      {LLM_MODELS.map((m) => <ModelCard key={m.id} m={m} />)}
      <H>Ses tanıma (Whisper, çok dilli)</H>
      {STT_MODELS.map((m) => <ModelCard key={m.id} m={m} />)}
      <H>Türkçe seslendirme (Piper / Sherpa-ONNX)</H>
      <Panel>
        <Body>Yanıtları cihaz üzerinde sesli okur.</Body>
        <Dim>Ses modeli, Sherpa-ONNX kayıt defterinden indirilir ve Türkçe Piper sesi otomatik seçilir. Kullanım şartları ilgili model sayfasında yer alır.</Dim>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
          {!j.voiceInstalled && <Btn small label={j.voiceBusy ?? 'Ses modelini indir'} onPress={() => { j.downloadVoice(); }} busy={!!j.voiceBusy} />}
          {j.voiceInstalled && <Badge text="Yüklü" tone="ok" />}
          {j.voiceInstalled && <Btn small kind="danger" label="Sil" onPress={() => { j.deleteVoice(); }} />}
        </View>
      </Panel>
    </ScrollView>
  );
}
