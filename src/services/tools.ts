import { Linking, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Calendar from 'expo-calendar';
import * as Battery from 'expo-battery';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { addMemory, addNote, addReminder, addTask, listNotes } from './db';
import { formatBytes } from './hardware';

/**
 * Yapay zekâ modelinin ürettiği metin ASLA doğrudan çalıştırılmaz.
 * Model yalnızca aşağıdaki önceden tanımlı araçlardan birini JSON olarak isteyebilir;
 * istek şemaya göre doğrulanır, hassas işlemler için kullanıcıdan onay alınır.
 */

type ArgType = 'string' | 'number';
type ArgSpec = { type: ArgType; required: boolean; min?: number; max?: number; maxLen?: number };
type ToolSpec = {
  description: string;
  args: Record<string, ArgSpec>;
  sensitive: boolean;
  confirmText?: (a: Record<string, unknown>) => string;
};

const OPEN_ALLOWED = /^(https:\/\/|mailto:|geo:)/i;

export const TOOLS: Record<string, ToolSpec> = {
  create_note: {
    description: 'Not oluşturur. Argümanlar: title (metin), body (metin).',
    args: { title: { type: 'string', required: true, maxLen: 120 }, body: { type: 'string', required: true, maxLen: 4000 } },
    sensitive: false,
  },
  list_notes: { description: 'Kayıtlı notların başlıklarını listeler. Argüman yok.', args: {}, sensitive: false },
  create_task: {
    description: 'Görev ekler. Argümanlar: title (metin).',
    args: { title: { type: 'string', required: true, maxLen: 200 } },
    sensitive: false,
  },
  create_reminder: {
    description: 'Hatırlatıcı/zamanlayıcı kurar. Argümanlar: title (metin), minutes (kaç dakika sonra, sayı).',
    args: { title: { type: 'string', required: true, maxLen: 200 }, minutes: { type: 'number', required: true, min: 1, max: 525600 } },
    sensitive: false,
  },
  add_memory: {
    description: 'Kullanıcının hatırlanmasını istediği bilgiyi kaydeder. Argümanlar: content (metin).',
    args: { content: { type: 'string', required: true, maxLen: 500 } },
    sensitive: false,
  },
  battery_info: { description: 'Pil seviyesini gösterir. Argüman yok.', args: {}, sensitive: false },
  storage_info: { description: 'Depolama bilgisini gösterir. Argüman yok.', args: {}, sensitive: false },
  create_calendar_event: {
    description: 'Takvim etkinliği ekler. Argümanlar: title (metin), minutes_from_now (kaç dakika sonra başlar, sayı), duration_minutes (süre, sayı).',
    args: {
      title: { type: 'string', required: true, maxLen: 200 },
      minutes_from_now: { type: 'number', required: true, min: 0, max: 525600 },
      duration_minutes: { type: 'number', required: true, min: 5, max: 1440 },
    },
    sensitive: true,
    confirmText: (a) => `Takvime "${String(a.title)}" etkinliği eklensin mi? (${Math.round(Number(a.minutes_from_now))} dk sonra, ${Math.round(Number(a.duration_minutes))} dk sürecek)`,
  },
  set_alarm: {
    description: 'Android saat uygulamasında alarm kurar. Argümanlar: hour (0-23), minute (0-59), label (metin).',
    args: {
      hour: { type: 'number', required: true, min: 0, max: 23 },
      minute: { type: 'number', required: true, min: 0, max: 59 },
      label: { type: 'string', required: true, maxLen: 80 },
    },
    sensitive: true,
    confirmText: (a) => `Saat ${String(Math.round(Number(a.hour))).padStart(2, '0')}:${String(Math.round(Number(a.minute))).padStart(2, '0')} için alarm kurulsun mu?`,
  },
  open_url: {
    description: 'Güvenli bir bağlantıyı açar (yalnızca https, mailto, geo). Argümanlar: url (metin).',
    args: { url: { type: 'string', required: true, maxLen: 500 } },
    sensitive: true,
    confirmText: (a) => `Şu bağlantı açılsın mı?\n${String(a.url)}`,
  },
};

export function toolPromptBlock(): string {
  return Object.entries(TOOLS)
    .map(([name, t]) => `- ${name}: ${t.description}`)
    .join('\n');
}

export type ToolCall = { name: string; arguments: Record<string, unknown> };
export type ParsedCall = { ok: true; call: ToolCall } | { ok: false; error: string };

const CALL_RE = /<tool_call>([\s\S]*?)<\/tool_call>/;

export function extractToolCall(text: string): { before: string; raw: string | null } {
  const m = text.match(CALL_RE);
  if (!m) return { before: text, raw: null };
  return { before: text.slice(0, m.index).trim(), raw: m[1].trim() };
}

export function validateCall(raw: string): ParsedCall {
  let obj: unknown;
  try {
    obj = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'Araç isteği geçerli bir JSON değil.' };
  }
  if (typeof obj !== 'object' || obj === null) return { ok: false, error: 'Araç isteği anlaşılamadı.' };
  const { name, arguments: args } = obj as { name?: unknown; arguments?: unknown };
  if (typeof name !== 'string' || !(name in TOOLS)) return { ok: false, error: 'Bilinmeyen araç isteği reddedildi.' };
  const spec = TOOLS[name];
  const a = (args ?? {}) as Record<string, unknown>;
  if (typeof a !== 'object' || Array.isArray(a)) return { ok: false, error: 'Araç argümanları geçersiz.' };

  for (const key of Object.keys(a)) {
    if (!(key in spec.args)) return { ok: false, error: `Beklenmeyen argüman: ${key}` };
  }
  const clean: Record<string, unknown> = {};
  for (const [key, s] of Object.entries(spec.args)) {
    const v = a[key];
    if (v === undefined || v === null) {
      if (s.required) return { ok: false, error: `Eksik bilgi: ${key}` };
      continue;
    }
    if (s.type === 'string') {
      if (typeof v !== 'string' || v.trim().length === 0) return { ok: false, error: `Geçersiz metin: ${key}` };
      if (s.maxLen && v.length > s.maxLen) return { ok: false, error: `${key} çok uzun.` };
      clean[key] = v.trim();
    } else {
      const n = typeof v === 'number' ? v : Number(v);
      if (!Number.isFinite(n)) return { ok: false, error: `Geçersiz sayı: ${key}` };
      if (s.min !== undefined && n < s.min) return { ok: false, error: `${key} çok küçük.` };
      if (s.max !== undefined && n > s.max) return { ok: false, error: `${key} çok büyük.` };
      clean[key] = n;
    }
  }
  if (name === 'open_url' && !OPEN_ALLOWED.test(String(clean.url))) {
    return { ok: false, error: 'Bu bağlantı türüne izin verilmiyor.' };
  }
  return { ok: true, call: { name, arguments: clean } };
}

export type ToolResult = { ok: boolean; message: string };

async function ensureNotifications(): Promise<boolean> {
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  const req = await Notifications.requestPermissionsAsync();
  return req.granted;
}

export async function setupNotifications(): Promise<void> {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('jarvis', {
      name: 'JARVIS hatırlatıcıları',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
}

export async function scheduleReminder(title: string, minutes: number): Promise<ToolResult> {
  if (!(await ensureNotifications())) {
    return { ok: false, message: 'Bildirim izni verilmediği için hatırlatıcı kurulamadı. Ayarlardan izin verebilirsiniz.' };
  }
  const seconds = Math.max(1, Math.round(minutes * 60));
  const id = await Notifications.scheduleNotificationAsync({
    content: { title: 'JARVIS hatırlatıcı', body: title },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds, channelId: 'jarvis' },
  });
  await addReminder(title, Date.now() + seconds * 1000, id);
  return { ok: true, message: `Hatırlatıcı kuruldu: "${title}" (${Math.round(minutes)} dakika sonra).` };
}

export async function cancelReminderNotification(notificationId: string | null): Promise<void> {
  if (notificationId) {
    try { await Notifications.cancelScheduledNotificationAsync(notificationId); } catch {}
  }
}

export async function runTool(call: ToolCall, confirm: (text: string) => Promise<boolean>): Promise<ToolResult> {
  const spec = TOOLS[call.name];
  const a = call.arguments;

  if (spec.sensitive) {
    const text = spec.confirmText ? spec.confirmText(a) : 'Bu işlem yapılsın mı?';
    if (!(await confirm(text))) return { ok: false, message: 'İşlem iptal edildi.' };
  }

  switch (call.name) {
    case 'create_note': {
      await addNote(String(a.title), String(a.body));
      return { ok: true, message: `Not kaydedildi: "${String(a.title)}".` };
    }
    case 'list_notes': {
      const notes = await listNotes();
      if (notes.length === 0) return { ok: true, message: 'Kayıtlı not yok.' };
      return { ok: true, message: 'Notlar:\n' + notes.slice(0, 15).map((n) => `• ${n.title}`).join('\n') };
    }
    case 'create_task': {
      await addTask(String(a.title));
      return { ok: true, message: `Görev eklendi: "${String(a.title)}".` };
    }
    case 'create_reminder':
      return scheduleReminder(String(a.title), Number(a.minutes));
    case 'add_memory': {
      await addMemory('fact', String(a.content));
      return { ok: true, message: 'Bunu hatırlayacağım.' };
    }
    case 'battery_info': {
      const lvl = await Battery.getBatteryLevelAsync();
      if (lvl < 0) return { ok: false, message: 'Pil bilgisi bu cihazda okunamadı.' };
      return { ok: true, message: `Pil seviyesi: %${Math.round(lvl * 100)}.` };
    }
    case 'storage_info': {
      const free = await FileSystem.getFreeDiskStorageAsync();
      const total = await FileSystem.getTotalDiskCapacityAsync();
      return { ok: true, message: `Depolama: ${formatBytes(free)} boş / ${formatBytes(total)} toplam.` };
    }
    case 'create_calendar_event': {
      const perm = await Calendar.requestCalendarPermissionsAsync();
      if (!perm.granted) return { ok: false, message: 'Takvim izni verilmedi.' };
      let calendarId: string | null = null;
      if (Platform.OS === 'ios') {
        calendarId = (await Calendar.getDefaultCalendarAsync()).id;
      } else {
        const cals = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
        const writable = cals.find((c) => c.allowsModifications);
        calendarId = writable ? writable.id : null;
      }
      if (!calendarId) return { ok: false, message: 'Yazılabilir bir takvim bulunamadı.' };
      const start = new Date(Date.now() + Number(a.minutes_from_now) * 60000);
      const end = new Date(start.getTime() + Number(a.duration_minutes) * 60000);
      await Calendar.createEventAsync(calendarId, { title: String(a.title), startDate: start, endDate: end });
      return { ok: true, message: `Takvime eklendi: "${String(a.title)}".` };
    }
    case 'set_alarm': {
      if (Platform.OS !== 'android') {
        return { ok: false, message: 'iOS, uygulamaların doğrudan alarm kurmasına izin vermiyor. Bunun yerine hatırlatıcı kurabilirim.' };
      }
      await IntentLauncher.startActivityAsync('android.intent.action.SET_ALARM', {
        extra: { 'android.intent.extra.alarm.HOUR': Number(a.hour), 'android.intent.extra.alarm.MINUTES': Number(a.minute), 'android.intent.extra.alarm.MESSAGE': String(a.label) },
      });
      return { ok: true, message: 'Alarm kurma ekranı açıldı. Saat uygulamasında onaylayın.' };
    }
    case 'open_url': {
      await Linking.openURL(String(a.url));
      return { ok: true, message: 'Bağlantı açıldı.' };
    }
    default:
      return { ok: false, message: 'Desteklenmeyen işlem.' };
  }
}
