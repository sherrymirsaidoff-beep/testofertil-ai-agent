import fs from 'node:fs';
import path from 'node:path';
import { getConfig } from './config.js';

const MAX_MESSAGES = 30; // har bir mijoz uchun saqlanadigan oxirgi xabarlar soni

function storeFile() {
  return path.join(getConfig().dataDir, 'conversations.json');
}

function ensureDir() {
  fs.mkdirSync(getConfig().dataDir, { recursive: true });
}

function readAll() {
  const file = storeFile();
  if (!fs.existsSync(file)) return {};
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8') || '{}');
  } catch {
    return {};
  }
}

function writeAll(all) {
  ensureDir();
  const file = storeFile();
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(all, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

export function phoneKey(phone) {
  return String(phone || 'unknown').trim().toLowerCase();
}

export function getConversation(phone) {
  const all = readAll();
  const key = phoneKey(phone);
  const c = all[key];
  if (!c) {
    return { phone: key, messages: [], draft: {}, customer_name: '', country: '', handoff: false, last_order_id: null, asked: null };
  }
  return {
    phone: key,
    messages: Array.isArray(c.messages) ? c.messages : [],
    draft: c.draft && typeof c.draft === 'object' ? c.draft : {},
    customer_name: c.customer_name || '',
    country: c.country || '',
    handoff: Boolean(c.handoff),
    last_order_id: c.last_order_id || null,
    asked: c.asked || null,
  };
}

export function saveConversation(convo) {
  const all = readAll();
  const key = phoneKey(convo.phone);
  const trimmed = { ...convo, messages: convo.messages.slice(-MAX_MESSAGES) };
  all[key] = trimmed;
  writeAll(all);
  return trimmed;
}

export function appendMessage(convo, role, content) {
  convo.messages.push({ role, content: String(content), ts: new Date().toISOString() });
  convo.messages = convo.messages.slice(-MAX_MESSAGES);
}

export function resetConversation(phone) {
  const all = readAll();
  delete all[phoneKey(phone)];
  writeAll(all);
}

export function listConversations() {
  return Object.values(readAll());
}
