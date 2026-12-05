import { createStreamingTTS, type StreamingTtsEngine } from 'react-native-sherpa-onnx/tts';
import { ModelCategory, ensureModel, getModelPath, isModelDownloaded, listModels, refreshModels, deleteModel } from 'react-native-sherpa-onnx/download';
import { getSetting, setSetting } from './db';

let engine: StreamingTtsEngine | null = null;
let speaking = false;
let cancelled = false;

export const isSpeaking = () => speaking;

/** Sherpa-ONNX kayıt defterinden Türkçe Piper (VITS) ses modelini bulur. */
export async function findTurkishVoiceId(): Promise<string | null> {
  const saved = await getSetting('tts_model_id');
  if (saved) return saved;
  try { await refreshModels(ModelCategory.Tts); } catch {}
  const models = await listModels(ModelCategory.Tts);
  const tr = models.filter((m) => /tr[_-]TR/i.test(m.id));
  if (tr.length === 0) return null;
  const pick = tr.find((m) => /medium/i.test(m.id)) ?? tr[0];
  return pick.id;
}

export async function isVoiceInstalled(): Promise<boolean> {
  const id = await getSetting('tts_model_id');
  if (!id) return false;
  return isModelDownloaded(ModelCategory.Tts, id);
}

export async function downloadVoice(onProgress: (fraction: number, phase: string) => void): Promise<string> {
  const id = await findTurkishVoiceId();
  if (!id) throw new Error('Türkçe ses modeli kayıt defterinde bulunamadı. İnternet bağlantınızı kontrol edin.');
  const res = await ensureModel(ModelCategory.Tts, id, {
    onProgress: (p: { percent?: number; phase?: string }) => onProgress((p.percent ?? 0) / 100, p.phase ?? ''),
  } as never);
  await setSetting('tts_model_id', id);
  return res.localPath;
}

export async function removeVoice(): Promise<void> {
  const id = await getSetting('tts_model_id');
  await unloadTts();
  if (id) await deleteModel(ModelCategory.Tts, id);
}

export async function loadTts(): Promise<void> {
  if (engine) return;
  const id = await getSetting('tts_model_id');
  if (!id) throw new Error('Ses modeli seçilmedi.');
  const path = await getModelPath(ModelCategory.Tts, id);
  if (!path) throw new Error('Ses modeli indirilmemiş.');
  engine = await createStreamingTTS({ modelPath: { type: 'file', path }, numThreads: 2 });
}

export async function unloadTts(): Promise<void> {
  await stopSpeaking();
  if (engine) {
    try { await engine.destroy(); } catch {}
    engine = null;
  }
}

/** Markdown ve sembolleri sadeleştirir; telaffuzu bozan işaretleri temizler. */
export function cleanForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_`#>~|]/g, '')
    .replace(/\[(.*?)\]\(.*?\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function speak(text: string, onEnd?: () => void): Promise<void> {
  if (!engine) throw new Error('Seslendirme motoru yüklenmedi.');
  const clean = cleanForSpeech(text);
  if (!clean) { onEnd?.(); return; }
  await stopSpeaking();
  speaking = true;
  cancelled = false;
  const e = engine;
  const sr = await e.getSampleRate();
  await e.startPcmPlayer(sr, 1);
  const finish = async () => {
    if (!speaking) return;
    speaking = false;
    try { await e.stopPcmPlayer(); } catch {}
    onEnd?.();
  };
  await e.generateSpeechStream(clean, { speed: 1.0 } as never, {
    onChunk: (chunk) => {
      if (cancelled) return;
      void e.writePcmChunk(chunk.samples);
    },
    onEnd: () => { void finish(); },
    onError: () => { void finish(); },
  });
}

export async function stopSpeaking(): Promise<void> {
  if (!speaking || !engine) return;
  cancelled = true;
  speaking = false;
  try { await engine.cancelSpeechStream(); } catch {}
  try { await engine.stopPcmPlayer(); } catch {}
}
