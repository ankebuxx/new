import * as SQLite from 'expo-sqlite';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export type Role = 'system' | 'user' | 'assistant';
export type ChatMessage = { id: number; conversation_id: number; role: Role; content: string; created_at: number };
export type Conversation = { id: number; title: string; created_at: number; updated_at: number };
export type Note = { id: number; title: string; body: string; created_at: number; updated_at: number };
export type Task = { id: number; title: string; done: number; due_at: number | null; created_at: number };
export type Reminder = { id: number; title: string; fire_at: number; notification_id: string | null; created_at: number };
export type Memory = { id: number; kind: string; content: string; created_at: number };

export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('jarvis.db');
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS conversations (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, conversation_id INTEGER NOT NULL, role TEXT NOT NULL, content TEXT NOT NULL, created_at INTEGER NOT NULL);
        CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id);
        CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, body TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS tasks (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0, due_at INTEGER, created_at INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS reminders (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, fire_at INTEGER NOT NULL, notification_id TEXT, created_at INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS memories (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, content TEXT NOT NULL, created_at INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      `);
      return db;
    })();
  }
  return dbPromise;
}

const now = () => Date.now();

// ---------- Ayarlar ----------
export async function getSetting(key: string): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [key]);
  return row ? row.value : null;
}
export async function setSetting(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, value]);
}
export async function deleteSetting(key: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM settings WHERE key = ?', [key]);
}

// ---------- Sohbet ----------
export async function createConversation(title = 'Yeni sohbet'): Promise<number> {
  const db = await getDb();
  const r = await db.runAsync('INSERT INTO conversations (title, created_at, updated_at) VALUES (?, ?, ?)', [title, now(), now()]);
  return r.lastInsertRowId;
}
export async function listConversations(): Promise<Conversation[]> {
  const db = await getDb();
  return db.getAllAsync<Conversation>('SELECT * FROM conversations ORDER BY updated_at DESC LIMIT 100');
}
export async function renameConversation(id: number, title: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE conversations SET title = ? WHERE id = ?', [title.slice(0, 60), id]);
}
export async function deleteConversation(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM messages WHERE conversation_id = ?', [id]);
  await db.runAsync('DELETE FROM conversations WHERE id = ?', [id]);
}
export async function addMessage(conversationId: number, role: Role, content: string): Promise<number> {
  const db = await getDb();
  const r = await db.runAsync('INSERT INTO messages (conversation_id, role, content, created_at) VALUES (?, ?, ?, ?)', [conversationId, role, content, now()]);
  await db.runAsync('UPDATE conversations SET updated_at = ? WHERE id = ?', [now(), conversationId]);
  return r.lastInsertRowId;
}
export async function updateMessage(id: number, content: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE messages SET content = ? WHERE id = ?', [content, id]);
}
export async function listMessages(conversationId: number): Promise<ChatMessage[]> {
  const db = await getDb();
  return db.getAllAsync<ChatMessage>('SELECT * FROM messages WHERE conversation_id = ? ORDER BY id ASC', [conversationId]);
}

// ---------- Notlar ----------
export async function addNote(title: string, body: string): Promise<number> {
  const db = await getDb();
  const r = await db.runAsync('INSERT INTO notes (title, body, created_at, updated_at) VALUES (?, ?, ?, ?)', [title, body, now(), now()]);
  return r.lastInsertRowId;
}
export async function updateNote(id: number, title: string, body: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE notes SET title = ?, body = ?, updated_at = ? WHERE id = ?', [title, body, now(), id]);
}
export async function listNotes(): Promise<Note[]> {
  const db = await getDb();
  return db.getAllAsync<Note>('SELECT * FROM notes ORDER BY updated_at DESC');
}
export async function deleteNote(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM notes WHERE id = ?', [id]);
}

// ---------- Görevler ----------
export async function addTask(title: string, dueAt: number | null = null): Promise<number> {
  const db = await getDb();
  const r = await db.runAsync('INSERT INTO tasks (title, done, due_at, created_at) VALUES (?, 0, ?, ?)', [title, dueAt, now()]);
  return r.lastInsertRowId;
}
export async function listTasks(): Promise<Task[]> {
  const db = await getDb();
  return db.getAllAsync<Task>('SELECT * FROM tasks ORDER BY done ASC, created_at DESC');
}
export async function setTaskDone(id: number, done: boolean): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE tasks SET done = ? WHERE id = ?', [done ? 1 : 0, id]);
}
export async function deleteTask(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM tasks WHERE id = ?', [id]);
}

// ---------- Hatırlatıcılar ----------
export async function addReminder(title: string, fireAt: number, notificationId: string | null): Promise<number> {
  const db = await getDb();
  const r = await db.runAsync('INSERT INTO reminders (title, fire_at, notification_id, created_at) VALUES (?, ?, ?, ?)', [title, fireAt, notificationId, now()]);
  return r.lastInsertRowId;
}
export async function listReminders(): Promise<Reminder[]> {
  const db = await getDb();
  return db.getAllAsync<Reminder>('SELECT * FROM reminders ORDER BY fire_at ASC');
}
export async function getReminder(id: number): Promise<Reminder | null> {
  const db = await getDb();
  return db.getFirstAsync<Reminder>('SELECT * FROM reminders WHERE id = ?', [id]);
}
export async function deleteReminder(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM reminders WHERE id = ?', [id]);
}

// ---------- Hafıza ----------
export async function addMemory(kind: string, content: string): Promise<number> {
  const db = await getDb();
  const r = await db.runAsync('INSERT INTO memories (kind, content, created_at) VALUES (?, ?, ?)', [kind, content, now()]);
  return r.lastInsertRowId;
}
export async function listMemories(): Promise<Memory[]> {
  const db = await getDb();
  return db.getAllAsync<Memory>('SELECT * FROM memories ORDER BY created_at DESC');
}
export async function updateMemory(id: number, content: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE memories SET content = ? WHERE id = ?', [content, id]);
}
export async function deleteMemory(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM memories WHERE id = ?', [id]);
}
export async function wipeAllMemory(): Promise<void> {
  const db = await getDb();
  await db.execAsync('DELETE FROM memories; DELETE FROM messages; DELETE FROM conversations; DELETE FROM notes; DELETE FROM tasks;');
}
