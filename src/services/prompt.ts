import { listMemories, listNotes, type ChatMessage } from './db';
import type { LlmMessage } from './llm';
import { toolPromptBlock } from './tools';

const STOP = new Set(['ve', 'bir', 'bu', 'şu', 'o', 'ile', 'için', 'de', 'da', 'mi', 'mı', 'mu', 'mü', 'ne', 'ben', 'sen', 'çok', 'gibi']);

function tokens(s: string): string[] {
  return s
    .toLocaleLowerCase('tr')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 2 && !STOP.has(w));
}

/** Her seferinde tüm hafızayı göndermek yerine yalnızca ilgili kayıtları seçer. */
export async function relevantContext(query: string, maxItems = 5, maxChars = 700): Promise<string[]> {
  const q = new Set(tokens(query));
  const [mems, notes] = await Promise.all([listMemories(), listNotes()]);
  const items = [
    ...mems.map((m) => ({ text: m.content, recency: m.created_at, boost: m.kind === 'preference' ? 1 : 0 })),
    ...notes.map((n) => ({ text: `${n.title}: ${n.body}`, recency: n.updated_at, boost: 0 })),
  ];
  const scored = items
    .map((it) => {
      const t = tokens(it.text);
      const overlap = t.filter((w) => q.has(w)).length;
      return { ...it, score: overlap * 2 + it.boost };
    })
    .filter((it) => it.score > 0)
    .sort((a, b) => b.score - a.score || b.recency - a.recency);

  const out: string[] = [];
  let used = 0;
  for (const it of scored) {
    const line = it.text.length > 220 ? it.text.slice(0, 220) + '…' : it.text;
    if (used + line.length > maxChars || out.length >= maxItems) break;
    out.push(line);
    used += line.length;
  }
  return out;
}

export function systemPrompt(context: string[]): string {
  const now = new Date().toLocaleString('tr-TR');
  const ctx = context.length ? `\nKullanıcı hakkında bildiklerin:\n${context.map((c) => `- ${c}`).join('\n')}\n` : '';
  return `Sen JARVIS'sin: telefonda çevrimdışı çalışan, kısa ve net cevap veren Türkçe konuşan kişisel yapay zekâ asistanısın.
Şu an: ${now}.
Cevaplarını Türkçe, doğal ve kısa tut. Bilmediğin şeyi uydurma.${ctx}
Telefonda bir işlem gerekiyorsa cevabının sonuna yalnızca şu biçimde BİR araç isteği ekle:
<tool_call>{"name":"araç_adı","arguments":{...}}</tool_call>
Kullanabileceğin araçlar:
${toolPromptBlock()}
Araç gerekmiyorsa asla <tool_call> yazma. Listede olmayan araç isteme.`;
}

/** Bağlam penceresine sığacak kadar son mesajı seçer (yaklaşık karakter bütçesi). */
export function buildMessages(system: string, history: ChatMessage[], contextLength: number): LlmMessage[] {
  const budgetChars = Math.max(1200, contextLength * 2.6 - system.length - 700);
  const picked: LlmMessage[] = [];
  let used = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    const m = history[i];
    if (m.role === 'system') continue;
    if (used + m.content.length > budgetChars && picked.length > 0) break;
    picked.unshift({ role: m.role, content: m.content });
    used += m.content.length;
  }
  return [{ role: 'system', content: system }, ...picked];
}
