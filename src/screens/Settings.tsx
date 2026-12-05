import React from 'react';
import { ScrollView, Switch, View } from 'react-native';
import { Body, Btn, Dim, H, Panel } from '../components/ui';
import { useJarvis } from '../state/jarvis';
import { colors } from '../theme';

function ToggleRow({ label, hint, value, onChange }: { label: string; hint: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
      <View style={{ flex: 1 }}><Body>{label}</Body><Dim>{hint}</Dim></View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.blue, false: '#1B2B4B' }} thumbColor={value ? colors.cyan : '#6B7FA3'} />
    </View>
  );
}

export function Settings() {
  const j = useJarvis();
  const s = j.settings;
  const steps = [2, 4, 6];
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      <Panel>
        <H>Seslendirme</H>
        <ToggleRow label="Yanıtları sesli oku" hint="Türkçe ses modeli indirildiyse yanıtlar cihazda seslendirilir." value={s.ttsEnabled} onChange={(v) => { j.updateSettings({ ttsEnabled: v }); }} />
      </Panel>
      <Panel>
        <H>Performans</H>
        <ToggleRow label="GPU hızlandırma" hint="Desteklenmiyorsa otomatik olarak CPU kullanılır. Değişiklik, modeli yeniden seçince geçerli olur." value={s.useGpu} onChange={(v) => { j.updateSettings({ useGpu: v }); }} />
        <Body style={{ marginTop: 8 }}>İşlemci iş parçacığı sayısı: {s.threads}</Body>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          {steps.map((n) => <Btn key={n} small kind={s.threads === n ? 'primary' : 'ghost'} label={String(n)} onPress={() => { j.updateSettings({ threads: n }); }} />)}
        </View>
        <Dim style={{ marginTop: 8 }}>Telefon ısınıyorsa veya pil hızlı bitiyorsa 2 deneyin.</Dim>
      </Panel>
      <Panel>
        <H>Gizlilik</H>
        <Body>Yapay zekâ, ses tanıma, seslendirme ve hafıza tamamen cihazınızda çalışır. İnternet yalnızca model dosyalarını indirirken kullanılır.</Body>
      </Panel>
      <Panel>
        <H>Hakkında</H>
        <Dim>JARVIS Mobile 0.1.0 • Özgün tasarım. Film görselleri ve lisanssız sesler kullanılmaz.</Dim>
      </Panel>
    </ScrollView>
  );
}
