import React, { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Badge, Body, Btn, Dim, H, Panel } from '../components/ui';
import { colors, radius } from '../theme';
import * as db from '../services/db';

export function Memory() {
  const [items, setItems] = useState<db.Memory[]>([]);
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<number | null>(null);

  const load = useCallback(async () => setItems(await db.listMemories()), []);
  useEffect(() => { load(); }, [load]);

  const save = async () => {
    if (!text.trim()) return;
    if (editing) await db.updateMemory(editing, text.trim());
    else await db.addMemory('fact', text.trim());
    setText(''); setEditing(null); load();
  };

  const wipe = () =>
    Alert.alert('Tüm hafıza silinsin mi?', 'Hafıza kayıtları, sohbet geçmişi, notlar ve görevler kalıcı olarak silinecek. Bu işlem geri alınamaz.', [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Hepsini sil', style: 'destructive', onPress: async () => { await db.wipeAllMemory(); load(); } },
    ]);

  return (
    <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
      <Panel>
        <H>Hafıza</H>
        <Dim>JARVIS'in sizin hakkınızda hatırladıkları burada. Her şey yalnızca bu cihazda saklanır; izniniz olmadan hiçbir yere gönderilmez. İstediğinizi düzenleyebilir veya silebilirsiniz.</Dim>
      </Panel>
      <Panel>
        <TextInput style={styles.input} value={text} onChangeText={setText} placeholder="Örn: Adım Ali, kahveyi sade içerim" placeholderTextColor={colors.textDim} multiline />
        <Btn label={editing ? 'Güncelle' : 'Hatırlamasını sağla'} onPress={save} />
      </Panel>
      {items.length === 0 ? <Dim>Henüz kayıtlı bilgi yok.</Dim> : items.map((m) => (
        <Panel key={m.id}>
          <Badge text={m.kind === 'preference' ? 'Tercih' : 'Bilgi'} />
          <Body style={{ marginTop: 6 }}>{m.content}</Body>
          <Dim>{new Date(m.created_at).toLocaleString('tr-TR')}</Dim>
          <View style={styles.actions}>
            <Btn small kind="ghost" label="Düzenle" onPress={() => { setEditing(m.id); setText(m.content); }} />
            <Btn small kind="danger" label="Sil" onPress={async () => { await db.deleteMemory(m.id); load(); }} />
          </View>
        </Panel>
      ))}
      <View style={{ marginTop: 12 }}><Btn kind="danger" label="Tüm hafızayı sil" onPress={wipe} /></View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  input: { color: colors.text, backgroundColor: colors.bgAlt, borderColor: colors.panelBorder, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, marginBottom: 10, minHeight: 60, textAlignVertical: 'top' },
  actions: { flexDirection: 'row', gap: 8, marginTop: 10 },
});
