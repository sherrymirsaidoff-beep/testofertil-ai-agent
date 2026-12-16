import fs from 'node:fs';
import { ROOT } from './config.js';
import path from 'node:path';

// Mahsulot ma'lumotlari har safar fayldan o'qiladi: Sherry tahrirlasa, qayta ishga tushirish shart emas.
export function loadProductsData(file = path.join(ROOT, 'products.json')) {
  const text = fs.readFileSync(file, 'utf8');
  const data = JSON.parse(text);
  if (!data || !Array.isArray(data.products) || data.products.length === 0) {
    throw new Error("products.json ichida kamida bitta mahsulot bo'lishi kerak.");
  }
  data.currency = data.currency || "so'm";
  if (!Array.isArray(data.countries)) data.countries = [];
  return data;
}

// Mijozga (va AI modeliga) ko'rsatiladigan toza ma'lumot. Ichki izohlar va
// "objection_notes" kabi ishchi yozuvlar modelga yuborilmaydi.
export function publicProductsData(data) {
  return {
    currency: data.currency,
    countries: data.countries || [],
    disclaimer: data.disclaimer,
    products: data.products,
    faq: data.faq || [],
  };
}

export function money(amount, currency = "so'm") {
  const n = Number(amount);
  if (!Number.isFinite(n)) return String(amount);
  return `${n.toLocaleString('ru-RU').replace(/\u00a0/g, ' ')} ${currency}`;
}

export function listCountries(data) {
  return Array.isArray(data.countries) ? data.countries : [];
}

export function getCountry(data, codeOrName) {
  const c = String(codeOrName || '').trim().toLowerCase();
  if (!c) return null;
  for (const x of listCountries(data)) {
    const code = String(x.code || '').toLowerCase();
    const name = String(x.name || '').toLowerCase().replace(/[’‘`ʻʼ]/g, "'");
    if (code === c || name === c) return x;
  }
  return null;
}

// Mijoz matnidan davlatni aniqlaydi: "Qirg'izistondanman" -> KG, "Tojikiston" -> TJ.
export function detectCountry(text) {
  const t = String(text || '').toLowerCase().replace(/[’‘`ʻʼ]/g, "'");
  if (/qirg['’]?iz|qirgiz|kyrgyz|\+?996/.test(t)) return 'KG';
  if (/tojik|tajik|somoni|\+?992/.test(t)) return 'TJ';
  return null;
}

export function currencyLabel(data, countryCode) {
  const c = getCountry(data, countryCode);
  return (c && (c.currency_name || c.currency)) || data.currency || "so'm";
}

export function packagesFor(product, data, countryCode) {
  const c = getCountry(data, countryCode);
  if (c && Array.isArray(c.packages) && c.packages.length) return c.packages;
  if (Array.isArray(product.packages) && product.packages.length) return product.packages;
  return null;
}

// Asosiy narx: tanlangan davlatdagi 1 oylik paket narxi.
export function basePrice(product, data, countryCode) {
  const pkgs = packagesFor(product, data, countryCode);
  if (pkgs) return Number(pkgs[0].price);
  return Number(product.price);
}

// Paketlar ro'yxatini o'qiladigan matnga aylantiradi:
// "1 oylik — 6 500 qirg'iz somi". Davlat noma'lum bo'lsa null qaytaradi.
export function formatPrices(product, data, countryCode) {
  const pkgs = packagesFor(product, data, countryCode);
  const cur = currencyLabel(data, countryCode);
  if (!pkgs) {
    if (!Number.isFinite(Number(product.price))) return null;
    return `${money(product.price, cur)} (${product.unit || 'dona'})`;
  }
  return pkgs
    .map((pk) => {
      let line = `${pk.label} — ${money(pk.price, cur)}`;
      if (pk.discount_price) line += `, skidkada ${money(pk.discount_price, cur)}`;
      return line;
    })
    .join('\n');
}

export function findByText(data, text) {
  const t = String(text || '').toLowerCase().replace(/[’‘`ʻ]/g, "'");
  for (const p of data.products) {
    const id = String(p.id || '').toLowerCase();
    const name = String(p.name || '').toLowerCase();
    if ((id && t.includes(id)) || (name && t.includes(name))) return p;
  }
  return null;
}

export function getProduct(data, id) {
  if (!id) return data.products.length === 1 ? data.products[0] : null;
  const wanted = String(id).toLowerCase().trim();
  return (
    data.products.find((p) => String(p.id || '').toLowerCase() === wanted) ||
    findByText(data, wanted)
  );
}

export function productPrice(product, quantity, data, countryCode) {
  const price = basePrice(product, data, countryCode);
  const qty = Number(quantity);
  if (!Number.isFinite(price) || !Number.isFinite(qty)) return null;
  return price * qty;
}
