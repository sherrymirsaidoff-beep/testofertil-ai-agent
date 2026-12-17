import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { getConfig, ROOT } from './config.js';
import { loadProductsData, publicProductsData } from './products.js';
import { handleMessage } from './agent.js';
import { readOrders } from './orders.js';
import { resetConversation } from './memory.js';
import { activeProvider } from './llm.js';
import { verifySignature, extractIncomingMessages, sendWhatsApp } from './whatsapp.js';

const cfg = getConfig();
const PUBLIC_DIR = path.join(ROOT, 'public');
const seenMessageIds = new Set();

function json(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(body);
}

function readBody(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('So\'rov juda katta'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function processWhatsAppPayload(payload) {
  const msgs = extractIncomingMessages(payload);
  console.log('[whatsapp] webhook payload qabul qilindi. xabarlar soni:', msgs.length, 'entry:', (payload?.entry || []).length);
  if (msgs.length === 0) {
    // Meta status yangilanishlari (delivered/read) yoki boshqa eventlar bo'lishi mumkin.
    const statuses = (payload?.entry || []).flatMap((e) => (e.changes || []).flatMap((c) => c.value?.statuses || []));
    if (statuses.length) console.log('[whatsapp] status yangilanishlari:', statuses.map((s) => `${s.id}:${s.status}`).join(', '));
  }
  for (const msg of msgs) {
    console.log('[whatsapp] kiruvchi xabar:', { id: msg.id, from: msg.from, text: String(msg.text).slice(0, 80) });
    if (msg.id) {
      if (seenMessageIds.has(msg.id)) { console.log('[whatsapp] takroriy xabar o\'tkazib yuborildi:', msg.id); continue; }
      seenMessageIds.add(msg.id);
      if (seenMessageIds.size > 1000) seenMessageIds.delete(seenMessageIds.values().next().value);
    }
    try {
      const result = await handleMessage({ phone: msg.from, text: msg.text, source: 'whatsapp' });
      console.log('[whatsapp] agent javobi:', { reply: String(result.reply || '').slice(0, 120), provider: result.provider, llmError: result.llmError });
      if (result.reply) {
        await sendWhatsApp(msg.from, result.reply);
        console.log('[whatsapp] javob yuborildi:', msg.from);
      } else {
        console.warn('[whatsapp] javob bo\'sh, yuborilmadi:', msg.id);
      }
    } catch (err) {
      console.error('[whatsapp] xatolik:', err?.stack || err?.message || err);
      if (msg.id) seenMessageIds.delete(msg.id);
    }
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const p = url.pathname;

    if (req.method === 'GET' && (p === '/' || p === '/index.html')) {
      const file = path.join(PUBLIC_DIR, 'index.html');
      if (!fs.existsSync(file)) return json(res, 404, { error: 'public/index.html topilmadi' });
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(fs.readFileSync(file));
    }

    if (req.method === 'GET' && (p === '/privacy' || p === '/privacy-policy')) {
      const html = '<!DOCTYPE html><html lang="uz"><head><meta charset="utf-8"><title>Maxfiylik siyosati</title></head><body><h1>Maxfiylik siyosati</h1><p>Bu ilova WhatsApp orqali xabarlar qabul qiladi va javob beradi. Ma\'lumotlar faqat xizmat ko\'rsatish maqsadida ishlatiladi va uchinchi tomonlarga berilmaydi.</p></body></html>';
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(html);
    }

    if (req.method === 'GET' && p === '/api/health') {
      const cur = getConfig();
      const prov = activeProvider(cur);
      return json(res, 200, {
        ok: true,
        provider: prov ? prov.name : 'offline',
        model: prov ? prov.model : null,
        agent: cur.agentName,
        whatsappConfigured: Boolean(cur.whatsapp.token && cur.whatsapp.phoneNumberId),
      });
    }

    if (req.method === 'GET' && p === '/api/products') {
      return json(res, 200, publicProductsData(loadProductsData()));
    }

    if (req.method === 'POST' && p === '/api/chat') {
      const raw = await readBody(req, 64 * 1024);
      let body;
      try { body = JSON.parse(raw.toString('utf8') || '{}'); } catch { return json(res, 400, { error: 'JSON xato' }); }
      const phone = String(body.phone || 'web-mijoz').slice(0, 40);
      const text = String(body.text || '').slice(0, 2000);
      if (!text.trim()) return json(res, 400, { error: 'Xabar bo\'sh' });
      const result = await handleMessage({ phone, text, source: 'web' });
      return json(res, 200, result);
    }

    if (req.method === 'POST' && p === '/api/reset') {
      const raw = await readBody(req, 4096);
      let body = {};
      try { body = JSON.parse(raw.toString('utf8') || '{}'); } catch { /* ignore */ }
      resetConversation(String(body.phone || 'web-mijoz'));
      return json(res, 200, { ok: true });
    }

    if (req.method === 'GET' && p === '/api/orders') {
      const orders = readOrders().slice().reverse();
      return json(res, 200, { orders });
    }

    // ---- WhatsApp Cloud API webhook ----
    if (req.method === 'GET' && p === '/webhook') {
      const cur = getConfig();
      const mode = url.searchParams.get('hub.mode');
      const token = url.searchParams.get('hub.verify_token');
      const challenge = url.searchParams.get('hub.challenge');
      if (mode === 'subscribe' && cur.whatsapp.verifyToken && token === cur.whatsapp.verifyToken) {
        res.writeHead(200, { 'content-type': 'text/plain' });
        return res.end(challenge || '');
      }
      console.warn('[whatsapp] webhook verify xato:', { mode, token });
      return json(res, 403, { error: 'verify_token mos emas' });
    }

    if (req.method === 'POST' && p === '/webhook') {
      const cur = getConfig();
      const raw = await readBody(req, 1024 * 1024);
      const sig = req.headers['x-hub-signature-256'];
      if (!verifySignature(raw, sig, cur.whatsapp.appSecret)) {
        console.warn('[whatsapp] imzo noto\'g\'ri, so\'rov rad etildi. sig=', sig, 'appSecretSet=', Boolean(cur.whatsapp.appSecret));
        return json(res, 401, { error: 'imzo xato' });
      }
      let payload = {};
      try { payload = JSON.parse(raw.toString('utf8') || '{}'); } catch { return json(res, 400, { error: 'JSON xato' }); }
      console.log('[whatsapp] POST webhook keldi. object=', payload?.object, 'entries=', (payload?.entry || []).length);
      // Meta tez 200 kutadi: avval javob beramiz, keyin xabarni qayta ishlaymiz.
      json(res, 200, { received: true });
      processWhatsAppPayload(payload).catch((e) => console.error('[whatsapp] xatolik:', e?.stack || e?.message));
      return;
    }

    return json(res, 404, { error: 'Topilmadi' });
  } catch (err) {
    console.error('[server] xatolik:', err);
    if (!res.headersSent) json(res, 500, { error: 'Server xatosi' });
  }
});

server.listen(cfg.port, '0.0.0.0', () => {
  const prov = activeProvider(cfg);
  console.log('==============================================');
  console.log(' WhatsApp sotuv agent ishga tushdi');
  console.log(` Sinov sahifasi : http://localhost:${cfg.port}`);
  console.log(` AI rejimi      : ${prov ? prov.name + ' (' + prov.model + ')' : 'offline (modelsiz)'}`);
  console.log(` WhatsApp       : ${cfg.whatsapp.token && cfg.whatsapp.phoneNumberId ? 'sozlangan' : 'hali sozlanmagan (sinov rejimi ishlaydi)'}`);
  console.log(` Webhook manzil : http://localhost:${cfg.port}/webhook`);
  console.log(' To\'xtatish uchun Ctrl+C');
  console.log('==============================================');
});
