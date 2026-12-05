import { Platform } from 'react-native';
import { initLlama, releaseAllLlama, type LlamaContext } from 'llama.rn';
import type { CatalogModel } from './catalog';
import { nextSmallerLlm } from './catalog';
import { isInstalled, localPathOf, nativePath } from './downloads';

export type LlmMessage = { role: 'system' | 'user' | 'assistant'; content: string };

export type LoadOptions = {
  contextLength: number;
  useGpu: boolean;
  threads: number;
  onProgress?: (pct: number) => void;
};

type Loaded = { model: CatalogModel; ctx: LlamaContext; gpu: boolean; contextLength: number };

let loaded: Loaded | null = null;
let generating = false;

export const isLoaded = () => loaded !== null;
export const loadedModel = () => loaded?.model ?? null;
export const loadedInfo = () => (loaded ? { gpu: loaded.gpu, contextLength: loaded.contextLength } : null);
export const isGenerating = () => generating;

/** <think>...</think> bloklarını kullanıcı arayüzünden temizler (kapanmamış blok dahil). */
export function stripThinking(text: string): string {
  let out = text.replace(/<think>[\s\S]*?<\/think>/g, '');
  const open = out.indexOf('<think>');
  if (open !== -1) out = out.slice(0, open);
  return out.replace(/^\s+/, '');
}

async function tryInit(model: CatalogModel, opts: LoadOptions, gpuLayers: number): Promise<LlamaContext> {
  return initLlama(
    {
      model: nativePath(localPathOf(model)),
      n_ctx: opts.contextLength,
      n_threads: opts.threads,
      n_gpu_layers: gpuLayers,
      use_mlock: false,
      flash_attn_type: 'auto',
    },
    (p) => opts.onProgress?.(p)
  );
}

/**
 * Modeli yükler. GPU başarısız olursa CPU'ya, bellek yetersizse daha küçük bağlama
 * geçmeyi dener. Hâlâ başarısızsa hata fırlatır (arayüz daha küçük model önerir).
 */
export async function loadModel(model: CatalogModel, opts: LoadOptions): Promise<void> {
  if (!(await isInstalled(model))) throw new Error('Bu model henüz indirilmedi.');
  await unloadModel();

  const gpuWanted = opts.useGpu && Platform.OS === 'ios' ? 99 : opts.useGpu ? 99 : 0;
  const attempts: { gpu: number; ctx: number }[] = [];
  if (gpuWanted > 0) attempts.push({ gpu: gpuWanted, ctx: opts.contextLength });
  attempts.push({ gpu: 0, ctx: opts.contextLength });
  if (opts.contextLength > 2048) attempts.push({ gpu: 0, ctx: 2048 });

  let lastError: unknown = null;
  for (const a of attempts) {
    try {
      const ctx = await tryInit(model, { ...opts, contextLength: a.ctx }, a.gpu);
      loaded = { model, ctx, gpu: a.gpu > 0, contextLength: a.ctx };
      return;
    } catch (e) {
      lastError = e;
    }
  }
  const smaller = nextSmallerLlm(model);
  const hint = smaller ? ` Daha küçük bir model deneyin: ${smaller.name}.` : '';
  throw new Error(`Model yüklenemedi (bellek yetersiz olabilir).${hint}${lastError instanceof Error ? ` Ayrıntı: ${lastError.message}` : ''}`);
}

export async function unloadModel(): Promise<void> {
  if (loaded) {
    try { await loaded.ctx.release(); } catch {}
    loaded = null;
  }
  try { await releaseAllLlama(); } catch {}
}

export type GenerateOptions = {
  maxTokens?: number;
  temperature?: number;
  onText?: (visibleText: string) => void;
};

/** Akış hâlinde yanıt üretir. Sohbet şablonu modelin kendi (jinja) şablonuyla uygulanır. */
export async function generate(messages: LlmMessage[], opts: GenerateOptions = {}): Promise<string> {
  if (!loaded) throw new Error('Önce bir model yükleyin.');
  if (generating) throw new Error('JARVIS şu anda başka bir yanıt üretiyor.');
  generating = true;
  let raw = '';
  try {
    const result = await loaded.ctx.completion(
      {
        messages,
        jinja: true,
        // Qwen3 ailesinde uzun "düşünme" çıktısını kapatır
        chat_template_kwargs: { enable_thinking: false },
        reasoning_format: 'auto',
        n_predict: opts.maxTokens ?? 512,
        temperature: opts.temperature ?? 0.6,
        top_p: 0.9,
        top_k: 40,
        penalty_repeat: 1.1,
        stop: ['<|im_end|>', '<|endoftext|>'],
      },
      (data) => {
        raw += data.token ?? '';
        opts.onText?.(stripThinking(raw));
      }
    );
    const finalText = (result.content && result.content.length > 0 ? result.content : result.text) ?? raw;
    return stripThinking(finalText).trim();
  } finally {
    generating = false;
  }
}

export async function stopGeneration(): Promise<void> {
  if (loaded && generating) {
    try { await loaded.ctx.stopCompletion(); } catch {}
  }
}
