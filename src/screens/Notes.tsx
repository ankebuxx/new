import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Body, Btn, Dim, H, Panel } from '../components/ui';
import { colors, radius } from '../theme';
import * as db from '../services/db';
import { cancelReminderNotification, scheduleReminder } from '../services/tools';

type Sub = 'notes' | 'tasks' | 'reminders';

export function Notes() {
  const [sub, setSub] = useState<Sub>('notes');
  const [notes, setNotes] = useState<db.Note[]>([]);
  const [tasks, setTasks] = useState<db.Task[]>([]);
  const [reminders, setReminders] = useState<db.Reminder[]>([]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [minutes, setMinutes] = useState('10');
  const [editing, setEditing] = useState<number | null>(null);

  const load = useCallback(async () => {
    setNotes(await db.listNotes());
    setTasks(await db.listTasks());
    setReminders(await db.listReminders());
  }, []);
  useEffect(() => { load(); }, [load]);

  const saveNote = async () => {
    if (!title.trim()) return;
    if (editing) await db.updateNote(editing, title.trim(), body.trim());
    else await db.addNote(title.trim(), body.trim());
    setTitle(''); setBody(''); setEditing(null); load();
  };
  const addTask = async () => { if (!title.trim()) return; await db.addTask(title.trim()); setTitle(''); load(); };
  const addReminder = async () => {
    const m = Number(minutes);
    if (!title.trim() || !Number.isFinite(m) || m < 1) { Alert.alert('Eksik bilgi', 'Bir başlık ve en az 1 dakika girin.'); return; }
    const res = await scheduleReminder(title.trim(), m);
    if (!res.ok) Alert.alert('Hatırlatıcı kurulamadı', res.message);
    setTitle(''); load();
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
      <View style={styles.tabs}>
        {(['notes', 'tasks', 'reminders'] as Sub[]).map((t) => (
          <Pressable key={t} onPress={() => { setSub(t); setTitle(''); setBody(''); setEditing(null); }} style={[styles.tab, sub === t && styles.tabOn]}>
            <Text style={{ color: sub === t ? colors.cyan : colors.textDim, fontWeight: '700' }}>{t === 'notes' ? 'Notlar' : t === 'tasks' ? 'Görevler' : 'Hatırlatıcılar'}</Text>
          </Pressable>
        ))}
      </View>

      <Panel>
        <TextInput style={styles.input} value={title} onChangeText={setTitle} placeholder={sub === 'notes' ? 'Not başlığı' : sub === 'tasks' ? 'Yeni görev' : 'Ne hatırlatılsın?'} placeholderTextColor={colors.textDim} />
        {sub === 'notes' && <TextInput style={[styles.input, { minHeight: 80, textAlignVertical: 'top' }]} value={body} onChangeText={setBody} placeholder="Not metni" placeholderTextColor={colors.textDim} multiline />}
        {sub === 'reminders' && <TextInput style={styles.input} value={minutes} onChangeText={setMinutes} keyboardType="number-pad" placeholder="Kaç dakika sonra?" placeholderTextColor={colors.textDim} />}
        <Btn label={sub === 'notes' ? (editing ? 'Notu güncelle' : 'Notu kaydet') : sub === 'tasks' ? 'Görev ekle' : 'Hatırlatıcı kur'} onPress={sub === 'notes' ? saveNote : sub === 'tasks' ? addTask : addReminder} />
      </Panel>

      {sub === 'notes' && (notes.length === 0 ? <Dim>Henüz not yok.</Dim> : notes.map((n) => (
        <Panel key={n.id}>
          <H>{n.title}</H>
          <Body>{n.body}</Body>
          <View style={styles.actions}>
            <Btn small kind="ghost" label="Düzenle" onPress={() => { setEditing(n.id); setTitle(n.title); setBody(n.body); }} />
            <Btn small kind="danger" label="Sil" onPress={async () => { await db.deleteNote(n.id); load(); }} />
          </View>
        </Panel>
      )))}

      {sub === 'tasks' && (tasks.length === 0 ? <Dim>Henüz görev yok.</Dim> : tasks.map((t) => (
        <Panel key={t.id}>
          <Pressable onPress={async () => { await db.setTaskDone(t.id, !t.done); load(); }}>
            <Body style={t.done ? { textDecorationLine: 'line-through', color: colors.textDim } : undefined}>{t.done ? '☑' : '☐'}  {t.title}</Body>
          </Pressable>
          <View style={styles.actions}><Btn small kind="danger" label="Sil" onPress={async () => { await db.deleteTask(t.id); load(); }} /></View>
        </Panel>
      )))}

      {sub === 'reminders' && (reminders.length === 0 ? <Dim>Henüz hatırlatıcı yok.</Dim> : reminders.map((r) => (
        <Panel key={r.id}>
          <Body>{r.title}</Body>
          <Dim>{new Date(r.fire_at).toLocaleString('tr-TR')}{r.fire_at < Date.now() ? ' • geçti' : ''}</Dim>
          <View style={styles.actions}>
            <Btn small kind="danger" label="Sil" onPress={async () => { await cancelReminderNotification(r.notification_id); await db.deleteReminder(r.id); load(); }} />
          </View>
        </Panel>
      )))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  tab: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: radius.md, borderWidth: 1, borderColor: colors.panelBorder },
  tabOn: { borderColor: colors.cyan, backgroundColor: '#06193A' },
  input: { color: colors.text, backgroundColor: colors.bgAlt, borderColor: colors.panelBorder, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, marginBottom: 10 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 10 },
});
