import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState } from 'react-native';
import { analyzeHardware, type HardwareInfo } from '../services/hardware';
import {
  LLM_MODELS, STT_MODELS, contextForDevice, findModel, nextSmallerLlm, recommendLlm, type CatalogModel,
} from '../services/catalog';
import * as dl from '../services/downloads';
import * as llm from '../services/llm';
import * as stt from '../services/stt';
import * as tts from '../services/tts';
import * as db from '../services/db';
import { buildMessages, relevantContext, systemPrompt } from '../services/prompt';
import { extractToolCall, runTool, setupNotifications, validateCall } from '../services/tools';

export type JarvisStatus = 'starting' | 'ready' | 'loading_model' | 'listening' | 'thinking' | 'speaking' | 'no_model' | 'error';

export const STATUS_LABEL: Record<JarvisStatus, string> = {
  starting: 'Başlatılıyor',
  ready: 'Hazır',
  loading_model: 'Model yükleniyor',
  listening: 'Dinliyor',
  thinking: 'Düşünüyor',
  speaking: 'Konuşuyor',
  no_model: 'Model gerekli',
  error: 'Hata',
};

export type DownloadState = { state: 'idle' | 'downloading' | 'paused' | 'error'; fraction: number; written: number; total: number; error?: string };
export type UiMessage = { id: string; role: 'user' | 'assistant' | 'notice'; content: string };

export type Settings = { ttsEnabled: boolean; useGpu: boolean; threads: number; contextOverride: number | null };

type Ctx = {
  hw: HardwareInfo | null;
  status: JarvisStatus;
  statusDetail: string;
  level: number;
  settings: Settings;
  updateSettings: (patch: Partial<Settings>) => Promise<void>;
  installed: Record<string, boolean>;
  downloads: Record<string, DownloadState>;
  recommended: CatalogModel | null;
  activeLlm: CatalogModel | null;
  activeStt: string | null;
  voiceInstalled: boolean;
  voiceBusy: string | null;
  loadProgress: number;
  messages: UiMessage[];
  streaming: string;
  conversationId: number | null;
  offline: boolean;
  refreshHardware: () => Promise<void>;
  startDownload: (m: CatalogModel) => Promise<void>;
  pauseDownload: (m: CatalogModel) => Promise<void>;
  deleteModel: (m: CatalogModel) => Promise<void>;
  selectLlm: (m: CatalogModel) => Promise<void>;
  downloadVoice: () => Promise<void>;
  deleteVoice: () => Promise<void>;
  send: (text: string, spoken?: boolean) => Promise<void>;
  stop: () => Promise<void>;
  newChat: () => void;
  openConversation: (id: number) => Promise<void>;
  toggleMic: () => Promise<void>;
  memoryBytesHint: string;
};

const JarvisContext = createContext<Ctx | null>(null);
export const useJarvis = () => {
  const c = useContext(JarvisContext);
  if (!c) throw new Error('JarvisProvider eksik');
  return c;
};

const DEFAULT_SETTINGS: Settings = { ttsEnabled: true, useGpu: true, threads: 4, contextOverride: null };

function confirmDialog(text: string): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert('Onay gerekiyor', text, [
      { text: 'Vazgeç', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Onayla', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });
}

let uid = 0;
const nextId = () => `m${++uid}`;

export function JarvisProvider({ children }: { children: React.ReactNode }) {
  const [hw, setHw] = useState<HardwareInfo | null>(null);
  const [status, setStatus] = useState<JarvisStatus>('starting');
  const [statusDetail, setStatusDetail] = useState('');
  const [level, setLevel] = useState(0);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [installed, setInstalled] = useState<Record<string, boolean>>({});
  const [downloads, setDownloads] = useState<Record<string, DownloadState>>({});
  const [recommended, setRecommended] = useState<CatalogModel | null>(null);
  const [activeLlm, setActiveLlm] = useState<CatalogModel | null>(null);
  const [activeStt, setActiveStt] = useState<string | null>(null);
  const [voiceInstalled, setVoiceInstalled] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState<string | null>(null);
  const [loadProgress, setLoadProgress] = useState(0);
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [streaming, setStreaming] = useState('');
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [offline] = useState(true);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const hwRef = useRef<HardwareInfo | null>(null);
  const convRef = useRef<number | null>(null);
  const lastLevelAt = useRef(0);

  const notice = useCallback((content: string) => {
    setMessages((m) => [...m, { id: nextId(), role: 'notice', content }]);
  }, []);

  const refreshInstalled = useCallback(async () => {
    const map: Record<string, boolean> = {};
    for (const m of [...LLM_MODELS, ...STT_MODELS]) map[m.id] = await dl.isInstalled(m);
    setInstalled(map);
    setVoiceInstalled(await tts.isVoiceInstalled());
    return map;
  }, []);

  const loadLlmModel = useCallback(async (m: CatalogModel) => {
    const hwNow = hwRef.current;
    setStatus('loading_model');
    setStatusDetail(m.name);
    setLoadProgress(0);
    try {
      const s = settingsRef.current;
      await llm.loadModel(m, {
        contextLength: s.contextOverride ?? (hwNow ? contextForDevice(hwNow) : 2048),
        useGpu: s.useGpu,
        threads: s.threads,
        onProgress: (p) => setLoadProgress(p / 100),
      });
      setActiveLlm(m);
      await db.setSetting('last_llm', m.id);
      setStatus('ready');
      setStatusDetail('Çevrimdışı kullanıma hazır');
    } catch (e) {
      setActiveLlm(null);
      setStatus('error');
      const msg = e instanceof Error ? e.message : 'Model yüklenemedi.';
      setStatusDetail(msg);
      const smaller = nextSmallerLlm(m);
      notice(msg + (smaller && installed[smaller.id] ? ` (${smaller.name} zaten indirilmiş, Modeller ekranından seçebilirsiniz.)` : ''));
    }
  }, [installed, notice]);

  const refreshHardware = useCallback(async () => {
    const info = await analyzeHardware();
    hwRef.current = info;
    setHw(info);
    setRecommended(recommendLlm(info));
  }, []);

  // ---- Başlangıç ----
  useEffect(() => {
    (async () => {
      try { await setupNotifications(); } catch {}
      const saved = await db.getSetting('settings');
      if (saved) {
        try { setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(saved) }); } catch {}
      }
      await refreshHardware();
      const map = await refreshInstalled();
      const lastId = await db.getSetting('last_llm');
      const last = lastId ? findModel(lastId) : undefined;
      const rec = hwRef.current ? recommendLlm(hwRef.current) : LLM_MODELS[0];
      const target = last && map[last.id] ? last : map[rec.id] ? rec : LLM_MODELS.find((m) => map[m.id]);
      if (target) await loadLlmModel(target);
      else { setStatus('no_model'); setStatusDetail('Başlamak için Modeller ekranından bir model indirin'); }
    })();
    const sub = AppState.addEventListener('memoryWarning', async () => {
      await stt.unloadStt();
      await tts.unloadTts();
      setActiveStt(null);
      notice('Cihaz belleği azaldı; ses modelleri boşaltıldı. Gerekirse tekrar yüklenecek.');
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateSettings = useCallback(async (patch: Partial<Settings>) => {
    const next = { ...settingsRef.current, ...patch };
    setSettings(next);
    await db.setSetting('settings', JSON.stringify(next));
  }, []);

  // ---- İndirme ----
  const setDl = (id: string, patch: Partial<DownloadState>) =>
    setDownloads((d) => {
      const base: DownloadState = d[id] ?? { state: 'idle', fraction: 0, written: 0, total: 0 };
      return { ...d, [id]: { ...base, ...patch } };
    });

  const startDownload = useCallback(async (m: CatalogModel) => {
    setDl(m.id, { state: 'downloading', error: undefined });
    try {
      await dl.downloadModel(m, (p) => setDl(m.id, { state: 'downloading', fraction: p.fraction, written: p.written, total: p.total }));
      setDl(m.id, { state: 'idle', fraction: 1 });
      const map = await refreshInstalled();
      if (m.kind === 'llm' && !llm.isLoaded() && map[m.id]) await loadLlmModel(m);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'İndirme başarısız.';
      const paused = (await dl.hasPartialDownload(m)) && /duraklat/i.test(msg);
      setDl(m.id, { state: paused ? 'paused' : 'error', error: paused ? undefined : msg });
    }
  }, [loadLlmModel, refreshInstalled]);

  const pauseDownload = useCallback(async (m: CatalogModel) => {
    await dl.pauseDownload(m);
    setDl(m.id, { state: 'paused' });
  }, []);

  const deleteModel = useCallback(async (m: CatalogModel) => {
    if (llm.loadedModel()?.id === m.id) { await llm.unloadModel(); setActiveLlm(null); setStatus('no_model'); setStatusDetail('Model silindi'); }
    if (m.kind === 'stt' && activeStt === m.id) { await stt.unloadStt(); setActiveStt(null); }
    await dl.removeModel(m);
    setDownloads((d) => { const n = { ...d }; delete n[m.id]; return n; });
    await refreshInstalled();
  }, [activeStt, refreshInstalled]);

  const selectLlm = useCallback(async (m: CatalogModel) => { await loadLlmModel(m); }, [loadLlmModel]);

  const downloadVoice = useCallback(async () => {
    setVoiceBusy('Hazırlanıyor…');
    try {
      await tts.downloadVoice((f, phase) => setVoiceBusy(`${phase || 'İndiriliyor'} %${Math.round(f * 100)}`));
      setVoiceInstalled(true);
    } catch (e) {
      notice(e instanceof Error ? e.message : 'Ses modeli indirilemedi.');
    } finally {
      setVoiceBusy(null);
    }
  }, [notice]);

  const deleteVoice = useCallback(async () => { await tts.removeVoice(); setVoiceInstalled(false); }, []);

  // ---- Konuşma ----
  const speakIfEnabled = useCallback(async (text: string, force?: boolean) => {
    if (!settingsRef.current.ttsEnabled && !force) return;
    try {
      if (!(await tts.isVoiceInstalled())) return;
      await tts.loadTts();
      setStatus('speaking');
      await tts.speak(text, () => setStatus((s) => (s === 'speaking' ? 'ready' : s)));
    } catch {
      setStatus((s) => (s === 'speaking' ? 'ready' : s));
    }
  }, []);

  const send = useCallback(async (text: string, spoken = false) => {
    const content = text.trim();
    if (!content) return;
    if (!llm.isLoaded()) { notice('Önce bir yapay zekâ modeli indirip yüklemelisiniz (Modeller ekranı).'); return; }
    if (llm.isGenerating()) return;
    await tts.stopSpeaking();

    let cid = convRef.current;
    if (!cid) {
      cid = await db.createConversation(content.slice(0, 40));
      convRef.current = cid;
      setConversationId(cid);
    }
    await db.addMessage(cid, 'user', content);
    setMessages((m) => [...m, { id: nextId(), role: 'user', content }]);
    setStatus('thinking');
    setStreaming('');

    try {
      const history = await db.listMessages(cid);
      const ctxItems = await relevantContext(content);
      const info = llm.loadedInfo();
      const msgs = buildMessages(systemPrompt(ctxItems), history, info?.contextLength ?? 2048);
      const lowPower = hwRef.current?.lowPowerMode ?? false;
      let lastUpdate = 0;
      const reply = await llm.generate(msgs, {
        maxTokens: lowPower ? 256 : 512,
        onText: (t) => {
          const nowMs = Date.now();
          if (nowMs - lastUpdate > 90) { lastUpdate = nowMs; setStreaming(t); }
        },
      });

      const { before, raw } = extractToolCall(reply);
      let visible = before || (raw ? '' : reply);
      if (raw) {
        const parsed = validateCall(raw);
        if (parsed.ok) {
          const res = await runTool(parsed.call, confirmDialog).catch((e) => ({ ok: false, message: e instanceof Error ? e.message : 'İşlem başarısız.' }));
          visible = [visible, res.message].filter(Boolean).join('\n\n');
        } else {
          visible = [visible, `⚠️ ${parsed.error}`].filter(Boolean).join('\n\n');
        }
      }
      if (!visible) visible = 'Tamam.';
      await db.addMessage(cid, 'assistant', visible);
      setStreaming('');
      setMessages((m) => [...m, { id: nextId(), role: 'assistant', content: visible }]);
      setStatus('ready');
      if (spoken || settingsRef.current.ttsEnabled) void speakIfEnabled(visible, spoken);
    } catch (e) {
      setStreaming('');
      setStatus('ready');
      notice(e instanceof Error ? e.message : 'Yanıt üretilirken bir sorun oluştu.');
    }
  }, [notice, speakIfEnabled]);

  const stop = useCallback(async () => {
    await llm.stopGeneration();
    await tts.stopSpeaking();
    setStatus((s) => (s === 'speaking' || s === 'thinking' ? 'ready' : s));
  }, []);

  const newChat = useCallback(() => {
    convRef.current = null;
    setConversationId(null);
    setMessages([]);
    setStreaming('');
  }, []);

  const openConversation = useCallback(async (id: number) => {
    const rows = await db.listMessages(id);
    convRef.current = id;
    setConversationId(id);
    setMessages(rows.filter((r) => r.role !== 'system').map((r) => ({ id: nextId(), role: r.role as 'user' | 'assistant', content: r.content })));
  }, []);

  const toggleMic = useCallback(async () => {
    if (stt.isRecording()) {
      setStatus('thinking');
      setLevel(0);
      try {
        const text = await stt.stopAndTranscribe();
        if (!text) { setStatus('ready'); notice('Sizi duyamadım. Mikrofon düğmesine basıp biraz daha uzun konuşun.'); return; }
        await send(text, true);
      } catch (e) {
        setStatus('ready');
        notice(e instanceof Error ? e.message : 'Ses tanıma başarısız.');
      }
      return;
    }
    await stop();
    const sttModel = STT_MODELS.slice().reverse().find((m) => installed[m.id]);
    if (!sttModel) { notice('Ses tanıma için önce bir Whisper modeli indirin (Modeller ekranı).'); return; }
    try {
      if (activeStt !== sttModel.id) {
        setStatus('loading_model');
        setStatusDetail('Ses tanıma yükleniyor');
        await stt.loadStt(sttModel);
        setActiveStt(sttModel.id);
      }
      await stt.startRecording((l) => {
        const t = Date.now();
        if (t - lastLevelAt.current > 60) { lastLevelAt.current = t; setLevel(l); }
      });
      setStatus('listening');
    } catch (e) {
      setStatus('ready');
      notice(e instanceof Error ? e.message : 'Mikrofon başlatılamadı.');
    }
  }, [activeStt, installed, notice, send, stop]);

  const memoryBytesHint = useMemo(() => {
    const m = llm.loadedModel();
    return m ? `${m.name} yüklü` : 'Model yüklü değil';
  }, [activeLlm, status]);

  const value: Ctx = {
    hw, status, statusDetail, level, settings, updateSettings, installed, downloads, recommended, activeLlm, activeStt,
    voiceInstalled, voiceBusy, loadProgress, messages, streaming, conversationId, offline, refreshHardware,
    startDownload, pauseDownload, deleteModel, selectLlm, downloadVoice, deleteVoice, send, stop, newChat,
    openConversation, toggleMic, memoryBytesHint,
  };
  return <JarvisContext.Provider value={value}>{children}</JarvisContext.Provider>;
}
