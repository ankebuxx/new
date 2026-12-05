import type { HardwareInfo } from './hardware';
import { GB, MB } from './hardware';

export type ModelKind = 'llm' | 'stt' | 'tts';

export type CatalogModel = {
  id: string;
  kind: ModelKind;
  name: string;
  params: string;
  quant: string;
  /** Tahmini indirme boyutu (gerçek boyut indirmeden önce sunucudan doğrulanır) */
  approxBytes: number;
  url?: string;
  fileName: string;
  /** Çalışma belleği tahmini (model + bağlam + ek yük) */
  approxRamBytes: number;
  contextLength: number;
  notes: string;
};

const QWEN = (size: '0.8B' | '2B' | '4B') =>
  `https://huggingface.co/lmstudio-community/Qwen3.5-${size}-GGUF/resolve/main/Qwen3.5-${size}-Q4_K_M.gguf`;

export const LLM_MODELS: CatalogModel[] = [
  {
    id: 'qwen3.5-0.8b-q4km',
    kind: 'llm',
    name: 'Qwen 3.5 0.8B',
    params: '0.8 milyar',
    quant: 'Q4_K_M',
    approxBytes: 530 * MB,
    url: QWEN('0.8B'),
    fileName: 'Qwen3.5-0.8B-Q4_K_M.gguf',
    approxRamBytes: 1.1 * GB,
    contextLength: 4096,
    notes: 'En hafif seçenek. Düşük donanımlı cihazlar için.',
  },
  {
    id: 'qwen3.5-2b-q4km',
    kind: 'llm',
    name: 'Qwen 3.5 2B',
    params: '2 milyar',
    quant: 'Q4_K_M',
    approxBytes: 1.27 * GB,
    url: QWEN('2B'),
    fileName: 'Qwen3.5-2B-Q4_K_M.gguf',
    approxRamBytes: 2.2 * GB,
    contextLength: 4096,
    notes: 'Hız ve kalite dengesi. Çoğu orta sınıf telefon için uygun.',
  },
  {
    id: 'qwen3.5-4b-q4km',
    kind: 'llm',
    name: 'Qwen 3.5 4B',
    params: '4 milyar',
    quant: 'Q4_K_M',
    approxBytes: 2.71 * GB,
    url: QWEN('4B'),
    fileName: 'Qwen3.5-4B-Q4_K_M.gguf',
    approxRamBytes: 4.0 * GB,
    contextLength: 4096,
    notes: 'En iyi kalite. En az 8 GB RAM önerilir.',
  },
];

const WHISPER = (f: string) => `https://huggingface.co/ggerganov/whisper.cpp/resolve/main/${f}`;

export const STT_MODELS: CatalogModel[] = [
  {
    id: 'whisper-base-q5_1',
    kind: 'stt',
    name: 'Whisper Base (çok dilli)',
    params: '74 milyon',
    quant: 'Q5_1',
    approxBytes: 57 * MB,
    url: WHISPER('ggml-base-q5_1.bin'),
    fileName: 'ggml-base-q5_1.bin',
    approxRamBytes: 0.25 * GB,
    contextLength: 0,
    notes: 'Hızlı ve küçük. Türkçe doğruluğu orta.',
  },
  {
    id: 'whisper-small-q5_1',
    kind: 'stt',
    name: 'Whisper Small (çok dilli)',
    params: '244 milyon',
    quant: 'Q5_1',
    approxBytes: 190 * MB,
    url: WHISPER('ggml-small-q5_1.bin'),
    fileName: 'ggml-small-q5_1.bin',
    approxRamBytes: 0.6 * GB,
    contextLength: 0,
    notes: 'Türkçe için önerilen denge.',
  },
];

/**
 * Cihaza uygun LLM önerisi. Yalnızca toplam RAM'e bakmaz:
 * tahmini çalışma belleği, kullanılabilir bellek tahmini ve boş depolama alanı birlikte değerlendirilir.
 * Cihaz üzerindeki gerçek yükleme sonucu, llm.ts içindeki otomatik küçültme ile ayrıca denetlenir.
 */
export type Compatibility = 'uygun' | 'sınırda' | 'uygun değil';

export function checkCompatibility(model: CatalogModel, hw: HardwareInfo): { level: Compatibility; reason: string } {
  const needRam = model.approxRamBytes;
  const needDisk = model.approxBytes * 1.15;
  if (hw.freeStorageBytes > 0 && hw.freeStorageBytes < needDisk) {
    return { level: 'uygun değil', reason: 'Boş depolama alanı yetersiz.' };
  }
  if (hw.usableRamBytes <= 0) return { level: 'sınırda', reason: 'RAM bilgisi okunamadı.' };
  if (needRam <= hw.usableRamBytes * 0.8) return { level: 'uygun', reason: 'Bellek yeterli.' };
  if (needRam <= hw.usableRamBytes) return { level: 'sınırda', reason: 'Bellek sınırda, yavaş olabilir.' };
  return { level: 'uygun değil', reason: 'Tahmini bellek ihtiyacı cihazın kullanılabilir belleğini aşıyor.' };
}

export function recommendLlm(hw: HardwareInfo): CatalogModel {
  const ordered = [...LLM_MODELS].sort((a, b) => b.approxRamBytes - a.approxRamBytes);
  for (const m of ordered) {
    if (checkCompatibility(m, hw).level === 'uygun') return m;
  }
  for (const m of ordered) {
    if (checkCompatibility(m, hw).level === 'sınırda') return m;
  }
  return LLM_MODELS[0];
}

/** Bellek az ise bir sonraki daha küçük modeli döndürür. */
export function nextSmallerLlm(current: CatalogModel): CatalogModel | null {
  const sorted = [...LLM_MODELS].sort((a, b) => a.approxRamBytes - b.approxRamBytes);
  const i = sorted.findIndex((m) => m.id === current.id);
  return i > 0 ? sorted[i - 1] : null;
}

export function contextForDevice(hw: HardwareInfo): number {
  if (hw.usableRamBytes >= 4 * GB) return 4096;
  if (hw.usableRamBytes >= 2.5 * GB) return 3072;
  return 2048;
}

export function findModel(id: string): CatalogModel | undefined {
  return [...LLM_MODELS, ...STT_MODELS].find((m) => m.id === id);
}
