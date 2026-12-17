import crypto from 'node:crypto';
import { getConfig } from './config.js';

// Meta (WhatsApp Cloud API) imzosini tekshiradi.
export function verifySignature(rawBody, signatureHeader, appSecret) {
  if (!appSecret) return true; // App Secret kiritilmagan bo'lsa, sinov uchun o'tkazamiz
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) return false;
  const expected = crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
  const given = signatureHeader.slice('sha256='.length);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(given, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Payloaddan oddiy matnli xabarlarni ajratib oladi.
export function extractIncomingMessages(payload) {
  const out = [];
  for (const entry of payload?.entry || []) {
    for (const change of entry.changes || []) {
      const value = change.value || {};
      for (const msg of value.messages || []) {
        if (msg.type === 'text' && msg.text && typeof msg.text.body === 'string') {
          out.push({ id: msg.id, from: msg.from, text: msg.text.body, name: value.contacts?.[0]?.profile?.name || '' });
        }
      }
    }
  }
  return out;
}

// WhatsApp orqali matnli javob yuboradi.
export async function sendWhatsApp(to, body) {
  const cfg = getConfig();
  const { token, phoneNumberId, apiVersion } = cfg.whatsapp;
  if (!token || !phoneNumberId) {
    throw new Error("WhatsApp sozlanmagan: WHATSAPP_TOKEN va WHATSAPP_PHONE_NUMBER_ID kerak.");
  }
  const text = String(body || '').slice(0, 3500);
  const url = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'text',
      text: { preview_url: false, body: text },
    }),
    signal: AbortSignal.timeout(20000),
  });
  const data = await res.text();
  if (!res.ok) {
    console.error('[whatsapp] yuborish xatosi:', res.status, data.slice(0, 500));
    throw new Error(`WhatsApp yuborish xatosi HTTP ${res.status}: ${data.slice(0, 300)}`);
  }
  console.log('[whatsapp] yuborish muvaffaqiyatli:', res.status, data.slice(0, 200));
  return data;
}
