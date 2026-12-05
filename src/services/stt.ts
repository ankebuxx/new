import { PermissionsAndroid, Platform } from 'react-native';
import { initWhisper, type WhisperContext } from 'whisper.rn';
import { createPcmLiveStream, type PcmLiveStreamHandle } from 'react-native-sherpa-onnx/audio';
import type { CatalogModel } from './catalog';
import { isInstalled, localPathOf, nativePath } from './downloads';

let ctx: WhisperContext | null = null;
let loadedId: string | null = null;
let stream: PcmLiveStreamHandle | null = null;
let chunks: Float32Array[] = [];
let unsubData: (() => void) | null = null;
let unsubErr: (() => void) | null = null;
let recording = false;

export const isSttLoaded = () => ctx !== null;
export const isRecording = () => recording;

export async function loadStt(model: CatalogModel): Promise<void> {
  if (loadedId === model.id && ctx) return;
  if (!(await isInstalled(model))) throw new Error('Ses tanıma modeli henüz indirilmedi.');
  await unloadStt();
  ctx = await initWhisper({ filePath: nativePath(localPathOf(model)), useGpu: Platform.OS === 'ios' });
  loadedId = model.id;
}

export async function unloadStt(): Promise<void> {
  if (ctx) {
    try { await ctx.release(); } catch {}
  }
  ctx = null;
  loadedId = null;
}

export async function ensureMicPermission(): Promise<boolean> {
  if (Platform.OS === 'android') {
    const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, {
      title: 'Mikrofon izni',
      message: 'JARVIS konuşmanızı çevrimdışı olarak metne çevirmek için mikrofona ihtiyaç duyar.',
      buttonPositive: 'İzin ver',
      buttonNegative: 'Vazgeç',
    });
    return res === PermissionsAndroid.RESULTS.GRANTED;
  }
  // iOS: izin penceresi mikrofon ilk açıldığında sistem tarafından gösterilir.
  return true;
}

/** Kayda başlar. onLevel, 0-1 arası ses seviyesi bildirir (animasyon için). */
export async function startRecording(onLevel?: (level: number) => void): Promise<void> {
  if (!ctx) throw new Error('Ses tanıma modeli yüklenmedi.');
  if (recording) return;
  if (!(await ensureMicPermission())) throw new Error('Mikrofon izni verilmedi.');

  chunks = [];
  stream = createPcmLiveStream({ sampleRate: 16000, channelCount: 1 });
  unsubData = stream.onData((samples) => {
    chunks.push(samples);
    if (onLevel) {
      let sum = 0;
      for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
      const rms = Math.sqrt(sum / Math.max(1, samples.length));
      onLevel(Math.min(1, rms * 6));
    }
  });
  unsubErr = stream.onError(() => {});
  await stream.start();
  recording = true;
}

/** Kaydı durdurur ve Türkçe metne çevirir. */
export async function stopAndTranscribe(): Promise<string> {
  if (!stream || !recording) return '';
  recording = false;
  try { await stream.stop(); } catch {}
  unsubData?.();
  unsubErr?.();
  stream = null;

  const total = chunks.reduce((n, c) => n + c.length, 0);
  if (total < 16000 * 0.4 || !ctx) { chunks = []; return ''; }
  const merged = new Float32Array(total);
  let off = 0;
  for (const c of chunks) { merged.set(c, off); off += c.length; }
  chunks = [];

  const { promise } = ctx.transcribeData(merged.buffer as ArrayBuffer, { language: 'tr', maxThreads: 4 });
  const result = await promise;
  return (result.result ?? '').trim();
}

export async function cancelRecording(): Promise<void> {
  if (stream && recording) {
    recording = false;
    try { await stream.stop(); } catch {}
    unsubData?.();
    unsubErr?.();
    stream = null;
    chunks = [];
  }
}
