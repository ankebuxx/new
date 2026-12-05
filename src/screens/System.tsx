import React from 'react';
import { ScrollView } from 'react-native';
import { Body, Btn, Dim, H, Panel, Row } from '../components/ui';
import { useJarvis } from '../state/jarvis';
import { formatBytes } from '../services/hardware';
import { loadedInfo } from '../services/llm';

export function System() {
  const j = useJarvis();
  const hw = j.hw;
  const info = loadedInfo();
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      <Panel>
        <H>Cihaz</H>
        {hw ? (
          <>
            <Row label="Model" value={hw.deviceName} />
            <Row label="İşletim sistemi" value={`${hw.os} ${hw.osVersion}`} />
            <Row label="İşlemci mimarisi" value={hw.cpuArch} />
            <Row label="Toplam RAM" value={formatBytes(hw.totalRamBytes)} />
            <Row label="Tahmini kullanılabilir RAM" value={formatBytes(hw.usableRamBytes)} />
            <Row label="Toplam depolama" value={formatBytes(hw.totalStorageBytes)} />
            <Row label="Boş depolama" value={formatBytes(hw.freeStorageBytes)} />
            <Row label="Hızlandırma" value={hw.accelerators.length ? hw.accelerators.join('\n') : 'Yalnızca CPU'} />
            <Row label="Pil" value={hw.batteryLevel != null ? `%${Math.round(hw.batteryLevel * 100)}` : 'okunamadı'} />
            <Row label="Düşük güç modu" value={hw.lowPowerMode == null ? 'bilinmiyor' : hw.lowPowerMode ? 'açık' : 'kapalı'} />
          </>
        ) : <Dim>Analiz ediliyor…</Dim>}
        <Dim style={{ marginTop: 8 }}>Not: Uygulamalar anlık boş RAM'i doğrudan okuyamaz; kullanılabilir bellek, toplam RAM'den güvenli bir oranla tahmin edilir ve gerçek durum model yüklenirken denenir.</Dim>
      </Panel>
      <Panel>
        <H>Yapay zekâ motoru</H>
        <Row label="Yüklü model" value={j.activeLlm ? j.activeLlm.name : 'yok'} />
        <Row label="Bağlam uzunluğu" value={info ? String(info.contextLength) : '—'} />
        <Row label="Çalışma biçimi" value={info ? (info.gpu ? 'GPU hızlandırmalı' : 'CPU') : '—'} />
        <Row label="Ses tanıma" value={j.activeStt ?? 'yüklü değil'} />
        <Row label="Seslendirme" value={j.voiceInstalled ? 'hazır' : 'indirilmedi'} />
      </Panel>
      <Btn label="Donanım analizini yenile" kind="ghost" onPress={() => { j.refreshHardware(); }} />
    </ScrollView>
  );
}
