import React, { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Btn, Dim, H } from '../components/ui';
import { STATUS_LABEL, useJarvis, type UiMessage } from '../state/jarvis';
import { colors, radius } from '../theme';
import * as db from '../services/db';

export function Chat() {
  const j = useJarvis();
  const [text, setText] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [convs, setConvs] = useState<db.Conversation[]>([]);
  const list = useRef<FlatList<UiMessage>>(null);
  const busy = j.status === 'thinking' || j.status === 'loading_model';

  useEffect(() => { list.current?.scrollToEnd({ animated: true }); }, [j.messages.length, j.streaming]);

  const data: UiMessage[] = j.streaming ? [...j.messages, { id: 'stream', role: 'assistant', content: j.streaming }] : j.messages;

  const submit = () => {
    const t = text.trim();
    if (!t || busy) return;
    setText('');
    j.send(t);
  };

  const openHistory = async () => { setConvs(await db.listConversations()); setHistoryOpen(true); };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      <View style={styles.bar}>
        <Dim>{STATUS_LABEL[j.status]}{j.activeLlm ? ` • ${j.activeLlm.name}` : ''}</Dim>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Btn small kind="ghost" label="Geçmiş" onPress={openHistory} />
          <Btn small kind="ghost" label="Yeni sohbet" onPress={j.newChat} />
        </View>
      </View>
      <FlatList
        ref={list}
        data={data}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: 12, gap: 10, flexGrow: 1 }}
        ListEmptyComponent={<View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 }}><Dim style={{ textAlign: 'center' }}>Merhaba, ben JARVIS. Bir şey yazın ya da mikrofon düğmesine basıp konuşun.</Dim></View>}
        renderItem={({ item }) => (
          <View style={[styles.bubble, item.role === 'user' ? styles.user : item.role === 'assistant' ? styles.ai : styles.notice]}>
            <Text style={[styles.text, item.role === 'notice' && { color: colors.warn }]} selectable>{item.content}</Text>
          </View>
        )}
      />
      <View style={styles.inputRow}>
        <Pressable
          onPress={() => { j.toggleMic(); }}
          accessibilityLabel="Mikrofon"
          style={[styles.mic, j.status === 'listening' && { backgroundColor: colors.cyan }]}
        >
          <Text style={{ fontSize: 20 }}>{j.status === 'listening' ? '⏹' : '🎙'}</Text>
        </Pressable>
        <TextInput
          style={styles.input}
          value={text}
          onChangeText={setText}
          placeholder="JARVIS'e yazın…"
          placeholderTextColor={colors.textDim}
          multiline
          onSubmitEditing={submit}
        />
        {j.status === 'thinking' || j.status === 'speaking' ? (
          <Btn small kind="danger" label="Durdur" onPress={() => { j.stop(); }} />
        ) : (
          <Btn small label="Gönder" onPress={submit} disabled={!text.trim() || busy} />
        )}
      </View>

      <Modal visible={historyOpen} animationType="slide" onRequestClose={() => setHistoryOpen(false)}>
        <View style={{ flex: 1, backgroundColor: colors.bg, padding: 16, paddingTop: 48 }}>
          <H>Konuşma geçmişi</H>
          <FlatList
            data={convs}
            keyExtractor={(c) => String(c.id)}
            ListEmptyComponent={<Dim>Henüz kayıtlı sohbet yok.</Dim>}
            renderItem={({ item }) => (
              <View style={styles.convRow}>
                <Pressable style={{ flex: 1 }} onPress={async () => { await j.openConversation(item.id); setHistoryOpen(false); }}>
                  <Text style={{ color: colors.text, fontSize: 15 }}>{item.title}</Text>
                  <Dim>{new Date(item.updated_at).toLocaleString('tr-TR')}</Dim>
                </Pressable>
                <Btn small kind="danger" label="Sil" onPress={async () => { await db.deleteConversation(item.id); if (j.conversationId === item.id) j.newChat(); setConvs(await db.listConversations()); }} />
              </View>
            )}
          />
          <Btn label="Kapat" kind="ghost" onPress={() => setHistoryOpen(false)} />
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.panelBorder },
  bubble: { maxWidth: '88%', padding: 12, borderRadius: radius.md, borderWidth: 1 },
  user: { alignSelf: 'flex-end', backgroundColor: '#0A2A5A', borderColor: colors.blue },
  ai: { alignSelf: 'flex-start', backgroundColor: colors.panel, borderColor: colors.panelBorder },
  notice: { alignSelf: 'center', backgroundColor: 'transparent', borderColor: colors.warn },
  text: { color: colors.text, fontSize: 15, lineHeight: 22 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 10, borderTopWidth: 1, borderTopColor: colors.panelBorder },
  input: { flex: 1, maxHeight: 120, minHeight: 44, color: colors.text, backgroundColor: colors.panel, borderColor: colors.panelBorder, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  mic: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.blue, alignItems: 'center', justifyContent: 'center' },
  convRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.panelBorder },
});
