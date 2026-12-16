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
  for (const msg of extractIncomingMessages(payload)) {
    if (msg.id) {
      if (seenMessageIds.has(msg.id)) continue;
      seenMessageIds.add(msg.id);
      if (seenMessageIds.size > 1000) seenMessageIds.delete(seenMessageIds.values().next().value);
    }
    try {
      const result = await handleMessage({ phone: msg.from, text: msg.text, source: 'whatsapp' });
      if (result.reply) await sendWhatsApp(msg.from, result.reply);
    } catch (err) {
      console.error('[whatsapp] xatolik:', err.message);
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
      const mode = url.searchParams.get('hub.mode');
      const token = url.searchParams.get('hub.verify_token');
      const challenge = url.searchParams.get('hub.challenge');
      if (mode === 'subscribe' && cfg.whatsapp.verifyToken && token === cfg.whatsapp.verifyToken) {
        res.writeHead(200, { 'content-type': 'text/plain' });
        return res.end(challenge || '');
      }
      return json(res, 403, { error: 'verify_token mos emas' });
    }

    if (req.method === 'POST' && p === '/webhook') {
      const raw = await readBody(req, 1024 * 1024);
      if (!verifySignature(raw, req.headers['x-hub-signature-256'], cfg.whatsapp.appSecret)) {
        console.warn('[whatsapp] imzo noto\'g\'ri, so'rov rad etildi');
        return json(res, 401, { error: 'imzo xato' });
      }
      let payload = {};
      try { payload = JSON.parse(raw.toString('utf8') || '{}'); } catch { return json(res, 400, { error: 'JSON xato' }); }
      // Meta tez 200 kutadi: avval javob beramiz, keyin xabarni qayta ishlaymiz.
      json(res, 200, { received: true });
      processWhatsAppPayload(payload).catch((e) => console.error('[whatsapp] xatolik:', e.message));
      return;
    }

    return json(res, 404, { error: 'Topilmadi' });
  } catch (err) {
    console.error('[server] xatolik:', err.message);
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
