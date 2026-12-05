import * as FileSystem from 'expo-file-system/legacy';
import type { CatalogModel } from './catalog';
import { deleteSetting, getSetting, setSetting } from './db';

export const modelsDir = `${FileSystem.documentDirectory ?? ''}models/`;
export const localPathOf = (m: CatalogModel) => `${modelsDir}${m.fileName}`;
/** llama.rn / whisper.rn "file://" önekini istemez */
export const nativePath = (uri: string) => uri.replace(/^file:\/\//, '');

export type DownloadProgress = { written: number; total: number; fraction: number };

const active = new Map<string, FileSystem.DownloadResumable>();

async function ensureDir() {
  const info = await FileSystem.getInfoAsync(modelsDir);
  if (!info.exists) await FileSystem.makeDirectoryAsync(modelsDir, { intermediates: true });
}

export async function isInstalled(m: CatalogModel): Promise<boolean> {
  const flag = await getSetting(`installed:${m.id}`);
  if (!flag) return false;
  const info = await FileSystem.getInfoAsync(localPathOf(m));
  return info.exists && !info.isDirectory && info.size === Number(flag);
}

export async function installedSize(m: CatalogModel): Promise<number> {
  const info = await FileSystem.getInfoAsync(localPathOf(m));
  return info.exists && !info.isDirectory ? info.size : 0;
}

export async function hasPartialDownload(m: CatalogModel): Promise<boolean> {
  const info = await FileSystem.getInfoAsync(`${localPathOf(m)}.part`);
  return info.exists;
}

/** Gerçek indirme bağlantısını ve dosya boyutunu sunucudan doğrular. */
export async function verifyRemote(url: string): Promise<{ ok: boolean; size: number; message?: string }> {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    if (!res.ok) return { ok: false, size: 0, message: `Sunucu yanıtı: ${res.status}` };
    const size = Number(res.headers.get('content-length') ?? '0');
    return { ok: true, size };
  } catch (e) {
    return { ok: false, size: 0, message: 'İnternet bağlantısı kurulamadı.' };
  }
}

async function looksLikeGguf(uri: string): Promise<boolean> {
  try {
    const b64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64, position: 0, length: 4 });
    return b64.startsWith('R0dVR'); // "GGUF"
  } catch {
    return false;
  }
}

export async function downloadModel(m: CatalogModel, onProgress: (p: DownloadProgress) => void): Promise<void> {
  if (!m.url) throw new Error('Bu model için indirme bağlantısı yok.');
  await ensureDir();

  const remote = await verifyRemote(m.url);
  if (!remote.ok) throw new Error(remote.message ?? 'İndirme bağlantısı doğrulanamadı.');

  const free = await FileSystem.getFreeDiskStorageAsync();
  const need = (remote.size || m.approxBytes) * 1.1;
  if (free < need) throw new Error('Depolama alanı yetersiz. Biraz yer açıp tekrar deneyin.');

  const finalUri = localPathOf(m);
  const tmpUri = `${finalUri}.part`;
  const resumeData = (await getSetting(`resume:${m.id}`)) ?? undefined;

  const task = FileSystem.createDownloadResumable(
    m.url,
    tmpUri,
    {},
    (p) => {
      const total = p.totalBytesExpectedToWrite || remote.size || m.approxBytes;
      onProgress({ written: p.totalBytesWritten, total, fraction: Math.min(1, p.totalBytesWritten / total) });
    },
    resumeData
  );
  active.set(m.id, task);

  try {
    const result = resumeData ? await task.resumeAsync() : await task.downloadAsync();
    if (!result) throw new Error('İndirme duraklatıldı.');
    if (result.status && result.status >= 400) throw new Error(`İndirme hatası: ${result.status}`);
  } finally {
    active.delete(m.id);
  }

  const info = await FileSystem.getInfoAsync(tmpUri);
  if (!info.exists) throw new Error('İndirilen dosya bulunamadı.');
  if (remote.size > 0 && info.size !== remote.size) {
    await FileSystem.deleteAsync(tmpUri, { idempotent: true });
    await deleteSetting(`resume:${m.id}`);
    throw new Error('Dosya boyutu doğrulanamadı. İndirme bozulmuş olabilir, lütfen tekrar deneyin.');
  }
  if (m.kind === 'llm' && !(await looksLikeGguf(tmpUri))) {
    await FileSystem.deleteAsync(tmpUri, { idempotent: true });
    await deleteSetting(`resume:${m.id}`);
    throw new Error('Dosya geçerli bir GGUF modeli değil.');
  }

  await FileSystem.deleteAsync(finalUri, { idempotent: true });
  await FileSystem.moveAsync({ from: tmpUri, to: finalUri });
  await deleteSetting(`resume:${m.id}`);
  await setSetting(`installed:${m.id}`, String(info.size));
}

/** İndirmeyi duraklatır; ilerleme saklanır ve sonra devam ettirilebilir. */
export async function pauseDownload(m: CatalogModel): Promise<void> {
  const task = active.get(m.id);
  if (!task) return;
  try {
    const saved = await task.pauseAsync();
    await setSetting(`resume:${m.id}`, saved.resumeData ?? '');
  } catch {}
}

export async function removeModel(m: CatalogModel): Promise<void> {
  await FileSystem.deleteAsync(localPathOf(m), { idempotent: true });
  await FileSystem.deleteAsync(`${localPathOf(m)}.part`, { idempotent: true });
  await deleteSetting(`installed:${m.id}`);
  await deleteSetting(`resume:${m.id}`);
}
