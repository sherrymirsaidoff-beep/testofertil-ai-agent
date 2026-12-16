import fs from 'node:fs';
import path from 'node:path';
import { getConfig } from './config.js';

// Buyurtmalar ikkita faylga yoziladi:
//   data/orders.jsonl — dastur o'qiydigan qatorlar
//   data/orders.csv   — Excel / Google Sheets'da ochiladigan jadval

const CSV_HEADER = [
  'order_id', 'created_at', 'source', 'wa_phone', 'customer_name', 'customer_phone',
  'address', 'country', 'currency', 'product_id', 'product_name', 'quantity', 'unit_price', 'total', 'note', 'status',
];

function files() {
  const dir = getConfig().dataDir;
  return {
    dir,
    jsonl: path.join(dir, 'orders.jsonl'),
    csv: path.join(dir, 'orders.csv'),
    handoffs: path.join(dir, 'handoffs.jsonl'),
  };
}

function ensureDir() {
  fs.mkdirSync(getConfig().dataDir, { recursive: true });
}

function csvCell(value) {
  const s = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function readOrders() {
  const { jsonl } = files();
  if (!fs.existsSync(jsonl)) return [];
  return fs
    .readFileSync(jsonl, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      try { return JSON.parse(line); } catch { return null; }
    })
    .filter(Boolean);
}

function nextOrderId(now) {
  const d = now.toISOString().slice(0, 10).replace(/-/g, '');
  const count = readOrders().length + 1;
  return `ORD-${d}-${String(count).padStart(4, '0')}`;
}

export function createOrder(input) {
  ensureDir();
  const now = new Date();
  const price = Number(input.unit_price);
  const qty = Number(input.quantity);
  const total = Number.isFinite(input.total)
    ? Number(input.total)
    : Number.isFinite(price) && Number.isFinite(qty) ? price * qty : null;

  const order = {
    order_id: nextOrderId(now),
    created_at: now.toISOString(),
    source: input.source || 'test',
    wa_phone: input.wa_phone || '',
    customer_name: (input.customer_name || '').trim(),
    customer_phone: (input.customer_phone || '').trim(),
    address: (input.address || '').trim(),
    country: input.country || '',
    currency: input.currency || '',
    product_id: input.product_id || '',
    product_name: input.product_name || '',
    quantity: qty,
    unit_price: Number.isFinite(price) ? price : null,
    total,
    note: (input.note || '').trim(),
    status: 'yangi',
  };

  const { jsonl, csv, handoffs: _h } = files();
  fs.appendFileSync(jsonl, JSON.stringify(order) + '\n', 'utf8');

  // CSV: fayl yo'q yoki bo'sh bo'lsa, sarlavha qo'shamiz.
  const needHeader = !fs.existsSync(csv) || fs.statSync(csv).size === 0;
  if (needHeader) fs.appendFileSync(csv, CSV_HEADER.join(',') + '\n', 'utf8');
  fs.appendFileSync(csv, CSV_HEADER.map((k) => csvCell(order[k])).join(',') + '\n', 'utf8');

  return order;
}

export function logHandoff(entry) {
  ensureDir();
  const { handoffs } = files();
  fs.appendFileSync(
    handoffs,
    JSON.stringify({ created_at: new Date().toISOString(), ...entry }) + '\n',
    'utf8',
  );
}
