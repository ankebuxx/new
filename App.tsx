import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { JarvisProvider } from './src/state/jarvis';
import { Dashboard } from './src/screens/Dashboard';
import { Chat } from './src/screens/Chat';
import { Models } from './src/screens/Models';
import { System } from './src/screens/System';
import { Notes } from './src/screens/Notes';
import { Memory } from './src/screens/Memory';
import { Settings } from './src/screens/Settings';
import { colors } from './src/theme';

const TABS = [
  { key: 'home', label: 'Panel', icon: '◉' },
  { key: 'chat', label: 'Sohbet', icon: '💬' },
  { key: 'models', label: 'Modeller', icon: '🧠' },
  { key: 'system', label: 'Sistem', icon: '⚙' },
  { key: 'notes', label: 'Notlar', icon: '📝' },
  { key: 'memory', label: 'Hafıza', icon: '🗂' },
  { key: 'settings', label: 'Ayarlar', icon: '☰' },
] as const;

function Shell() {
  const [tab, setTab] = useState<string>('home');
  return (
    <SafeAreaView style={styles.root} edges={['top', 'left', 'right', 'bottom']}>
      <StatusBar style="light" />
      <View style={{ flex: 1 }}>
        {tab === 'home' && <Dashboard go={setTab} />}
        {tab === 'chat' && <Chat />}
        {tab === 'models' && <Models />}
        {tab === 'system' && <System />}
        {tab === 'notes' && <Notes />}
        {tab === 'memory' && <Memory />}
        {tab === 'settings' && <Settings />}
      </View>
      <View style={styles.tabBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 6 }}>
          {TABS.map((t) => (
            <Pressable key={t.key} onPress={() => setTab(t.key)} style={styles.tab} accessibilityRole="tab" accessibilityState={{ selected: tab === t.key }}>
              <Text style={{ fontSize: 18, color: tab === t.key ? colors.cyan : colors.textDim }}>{t.icon}</Text>
              <Text style={[styles.tabLabel, tab === t.key && { color: colors.cyan }]}>{t.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <JarvisProvider>
        <Shell />
      </JarvisProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  tabBar: { borderTopWidth: 1, borderTopColor: colors.panelBorder, backgroundColor: colors.bgAlt, paddingVertical: 6 },
  tab: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 4, minWidth: 68 },
  tabLabel: { color: colors.textDim, fontSize: 11, marginTop: 2, fontWeight: '600' },
});
