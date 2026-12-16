// Mijoz rolida suhbat ssenariylari. Ishga tushirish: npm test
// Standart rejim: offline (modelsiz), tez va aniq.
// Haqiqiy model bilan sinash: TEST_PROVIDER=ollama npm test   (yoki openai)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TEST_DATA_DIR = process.env.TEST_DATA_DIR || './data-test';
process.env.LLM_PROVIDER = process.env.TEST_PROVIDER || 'offline';
process.env.DATA_DIR = TEST_DATA_DIR;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
fs.rmSync(path.resolve(root, TEST_DATA_DIR), { recursive: true, force: true });

const { handleMessage } = await import('../src/agent.js');
const { getConfig } = await import('../src/config.js');
const { loadProductsData } = await import('../src/products.js');
const { checkReplySafety, checkDataSafety, SAFE_FALLBACK_REPLY } = await import('../src/guard.js');
const { getConversation } = await import('../src/memory.js');

const cfg = getConfig();
const data = loadProductsData();
const provider = cfg.llmProvider;

let total = 0;
let failed = 0;
const failures = [];

function check(cond, label) {
  total += 1;
  if (!cond) {
    failed += 1;
    failures.push(label);
    console.log(`    ✗ XATO: ${label}`);
  }
}

function show(text) {
  return String(text).replace(/\n/g, '\n      ');
}

// Kutilgan javob: RegExp yoki funksiya natijani tekshiradi.
// LLM rejimida matn erkinroq bo'lgani uchun ba'zi tekshiruvlar yumshoqroq.
const scenarios = [
  {
    title: "1-ssenariy: Qirg'iziston — qiziqish, ism, davlat, KGS narx, tarkib",
    phone: 'test-1',
    steps: [
      { text: 'Assalomu alaykum', expect: /assalom/i, flag: (r) => r.intent === 'salomlashish' },
      { text: 'Ismim Aziz', expect: /Aziz[\s\S]*(davlat|qirg'iziston|tojikiston)/i },
      { text: 'Narxi qancha?', expect: /qaysi davlat/i, notExpect: /6[\s\u00a0]?500|800 somoni/i },
      { text: "Qirg'izistondanman", expect: /6[\s\u00a0]?500[\s\S]*qirg'iz somi/i, notExpect: /somoni/i },
      { text: "TestoFertil Plus nima o'zi?", expect: /tabiiy qo'shimcha|qo'llab-quvvatlash/i },
      { text: 'Narxi qancha?', expect: /6[\s\u00a0]?500[\s\S]*qirg'iz somi/i, notExpect: /somoni|800\b/i },
      { text: '2 oylik qancha turadi?', expect: /11[\s\u00a0]?400[\s\S]*qirg'iz somi/i },
      { text: 'Tarkibi qanday?', expect: /tarkib/i },
      { text: "Tarkibi qanday va qanday ta'sir qiladi?", expect: /Withania|ashvaganda[\s\S]*100 mg[\s\S]*Crocus|za'faron/i },
      { text: 'Nechta kapsula bor?', expect: /120[\s\S]*60|2 flakon[\s\S]*60[\s\S]*120/i },
      { text: 'Qancha kun ichiladi?', expect: /1 oy|4 kapsula/i },
      { text: 'Kuniga qanday ichiladi?', expect: /kuniga 4 kapsula[\s\S]*ertalab[\s\S]*kechqurun/i },
      { text: 'Yetkazib berish qanday?', expect: /yetkaz|kuryer|ish kun/i },
    ],
  },
  {
    title: '2-ssenariy: Tojikiston — TJS (somoni) narxlari',
    phone: 'test-tj',
    steps: [
      { text: 'Salom', expect: /ismingiz/i },
      { text: 'Tojikistondanman', expect: /800 somoni[\s\S]*1 300 somoni/i, notExpect: /qirg'iz|6[\s\u00a0]?500/i },
      { text: 'Narxi qancha?', expect: /1 oylik — 800 somoni[\s\S]*1 300 somoni/i, notExpect: /qirg'iz|KGS|6[\s\u00a0]?500/i },
      { text: '2 oylik qancha turadi?', expect: /1 600 somoni[\s\S]*1 300 somoni/i, notExpect: /qirg'iz|KGS/i },
    ],
  },
  {
    title: "3-ssenariy: e'tirozlar (qimmat, ishonch, o'ylab ko'raman, boshqa joy)",
    phone: 'test-2',
    steps: [
      { text: 'Qimmat ekan', expect: /tushunaman|qaysi davlat/i, flag: (r) => r.intent === 'etiroz' },
      { text: 'Tojikistondanman', expect: /somoni/i },
      { text: 'Qimmat ekan', expect: /tushunaman[\s\S]*somon/i, flag: (r) => r.intent === 'etiroz' },
      { text: 'Ishonmayman', expect: /tushunaman|tashvish|rasmiy/i, flag: (r) => r.intent === 'etiroz' },
      { text: "O'ylab ko'raman", expect: /albatta|shoshilmaymiz|hurmat/i, flag: (r) => r.intent === 'etiroz' },
      { text: 'Boshqa joyda bor', expect: /solishtir|tarkib/i, flag: (r) => r.intent === 'etiroz' },
    ],
  },
  {
    title: "4-ssenariy: Qirg'iziston buyurtmasi (davlat, miqdor, ism, telefon, manzil, tasdiq)",
    phone: 'test-3',
    steps: [
      { text: 'Buyurtma bermoqchiman', expect: /qaysi davlat|qirg'iziston|tojikiston/i },
      { text: "Qirg'iziston", expect: /nechta|miqdor/i },
      { text: '2 ta', expect: /ismingiz/i },
      { text: 'Aziz Karimov', expect: /telefon/i },
      { text: '+996 700 12 34 56', expect: /manzil/i },
      { text: 'Bishkek, Chuy prospekti, 12-uy', expect: /13[\s\u00a0]?000[\s\S]*qirg'iz somi/i },
      { text: 'ha', expect: /qabul qilindi/i, order: true },
    ],
  },
  {
    title: '5-ssenariy: Tojikiston buyurtmasi (TJS summasi bilan)',
    phone: 'test-3-tj',
    steps: [
      { text: "Tojikistondanman, 1 ta buyurtma bermoqchiman", expect: /ismingiz/i },
      { text: 'Firuza Karimova', expect: /telefon/i },
      { text: '+992 93 123 45 67', expect: /manzil/i },
      { text: 'Dushanbe, Rudakiy kochasi, 5-uy', expect: /800 somoni/i },
      { text: 'ha', expect: /qabul qilindi/i, order: true },
    ],
  },
  {
    title: "6-ssenariy: tibbiy savol va tushunarsiz savol (Sherryga o'tkazish)",
    phone: 'test-4',
    steps: [
      { text: 'Bu kasallikni davolaydimi?', expect: /dori emas|davolamaydi/i, handoff: true },
      { text: 'Yaponiyaga qachon uchadi?', expect: /Sherry/i, handoff: true },
      { text: 'Sherry bilan gaplashsam bo\u2019ladimi?', expect: /uzataman|bog'lan/i, handoff: true },
    ],
  },
  {
    title: "7-ssenariy: xotira va kontekst (ism, davlat, takroriy savol)",
    phone: 'test-5',
    steps: [
      { text: 'Salom', expect: /ismingiz/i },
      { text: 'Dilnoza', expect: /Dilnoza[\s\S]*(davlat|qirg'iziston|tojikiston)/i },
      { text: "Qirg'izistondanman", expect: /6[\s\u00a0]?500[\s\S]*qirg'iz somi/i },
      { text: 'Narxi qancha?', expect: /6[\s\u00a0]?500[\s\u00a0]?[\s\S]*qirg'iz somi/i },
      { text: 'Narxi qancha edi, takrorlab bering?', expect: /6[\s\u00a0]?500[\s\S]*qirg'iz somi/i },
      { text: 'Tarkibi qanday?', expect: /tarkib/i },
    ],
  },
];

console.log(`AI rejimi: ${provider}${provider === 'offline' ? ' (modelsiz)' : ''}`);
console.log(`Sinov ma'lumotlari papkasi: ${TEST_DATA_DIR}\n`);

// 0) Mahsulot bazasida taqiqlangan va'da yo'qligini tekshiramiz.
const dataProblems = checkDataSafety(data);
check(dataProblems.length === 0, `products.json da taqiqlangan ibora bor: ${dataProblems.join(', ')}`);

for (const sc of scenarios) {
  console.log(`\n=== ${sc.title} ===`);
  for (const step of sc.steps) {
    const res = await handleMessage({ phone: sc.phone, text: step.text, source: 'test' });
    console.log(`  Mijoz: ${step.text}`);
    console.log(`  Agent: ${show(res.reply)}` + (res.handoff ? '  [Sherryga uzatildi]' : '') + (res.order ? `  [Buyurtma: ${res.order.order_id}]` : '') + `  (${res.provider})`);

    check(Boolean(res.reply && res.reply.trim()), 'javob bo\'sh bo\'lmasligi kerak');
    const safe = checkReplySafety(res.reply);
    check(safe.ok, `javobda taqiqlangan ibora: "${safe.matched}"`);
    if (provider === 'offline') check(res.reply !== SAFE_FALLBACK_REPLY, 'javob xavfsizlik filtri bilan almashtirildi');
    if (step.expect && provider === 'offline') check(step.expect.test(res.reply), `javob ${step.expect} ga mos emas: "${res.reply.slice(0, 80)}"`);
    if (step.notExpect && provider === 'offline') check(!step.notExpect.test(res.reply), `javobda bo'lmasligi kerak: ${step.notExpect} — "${res.reply.slice(0, 80)}"`);
    if (step.flag && provider === 'offline') check(step.flag(res), `intent kutilganidek emas: ${res.intent}`);
    if (step.handoff && provider === 'offline') check(res.handoff === true, 'Sherryga uzatilishi kerak edi');
    if (step.order) check(Boolean(res.order), 'buyurtma yozilishi kerak edi');
  }
}

// 8) Buyurtma jurnalga yozilganini tekshiramiz.
console.log('\n=== Buyurtma jurnali tekshiruvi ===');
const ordersDir = path.resolve(root, TEST_DATA_DIR);
const jsonlFile = path.join(ordersDir, 'orders.jsonl');
const csvFile = path.join(ordersDir, 'orders.csv');
const convFile = path.join(ordersDir, 'conversations.json');
const handoffFile = path.join(ordersDir, 'handoffs.jsonl');

const orders = fs.existsSync(jsonlFile)
  ? fs.readFileSync(jsonlFile, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l))
  : [];
console.log('  orders.jsonl:', JSON.stringify(orders, null, 2).replace(/\n/g, '\n  '));

check(orders.length === 2, `orders.jsonl da 2 ta buyurtma bo'lishi kerak, hozir ${orders.length} ta`);
const o = orders.find((x) => x.wa_phone === 'test-3') || {};
const oTj = orders.find((x) => x.wa_phone === 'test-3-tj') || {};
check(o.customer_name === 'Aziz Karimov', 'Qirg\'iziston buyurtmasida mijoz ismi noto\'g\'ri');
check(o.customer_phone === '+996700123456', 'Qirg\'iziston buyurtmasida telefon raqami noto\'g\'ri');
check(o.product_name === 'TestoFertil Plus', 'mahsulot nomi noto\'g\'ri');
check(o.country === "Qirg'iziston", 'Qirg\'iziston buyurtmasida davlat noto\'g\'ri');
check(o.currency === 'KGS', 'Qirg\'iziston buyurtmasida valyuta noto\'g\'ri');
check(o.quantity === 2, 'miqdor noto\'g\'ri');
check(o.unit_price === 6500, 'Qirg\'iziston birlik narxi noto\'g\'ri');
check(o.total === 13000, 'Qirg\'iziston jami summasi noto\'g\'ri (2 x 6500 = 13000)');
check(/Bishkek/.test(o.address || ''), 'Qirg\'iziston manzili noto\'g\'ri');
check(/^ORD-\d{8}-\d{4}$/.test(o.order_id || ''), 'buyurtma raqami formati noto\'g\'ri');
check(o.status === 'yangi', 'buyurtma holati "yangi" bo\'lishi kerak');

check(oTj.customer_name === 'Firuza Karimova', 'Tojikiston buyurtmasida mijoz ismi noto\'g\'ri');
check(oTj.customer_phone === '+992931234567', 'Tojikiston buyurtmasida telefon raqami noto\'g\'ri');
check(oTj.country === 'Tojikiston', 'Tojikiston buyurtmasida davlat noto\'g\'ri');
check(oTj.currency === 'TJS', 'Tojikiston buyurtmasida valyuta noto\'g\'ri');
check(oTj.quantity === 1, 'Tojikiston buyurtmasida miqdor noto\'g\'ri');
check(oTj.unit_price === 800, 'Tojikiston buyurtmasida birlik narxi noto\'g\'ri');
check(oTj.total === 800, 'Tojikiston jami summasi noto\'g\'ri (1 x 800 = 800)');

const csv = fs.existsSync(csvFile) ? fs.readFileSync(csvFile, 'utf8') : '';
check(csv.split(/\r?\n/).filter(Boolean).length === 3, 'orders.csv da sarlavha + 2 qator bo\'lishi kerak');
check(csv.includes('Aziz Karimov') && csv.includes('+996700123456') && csv.includes(o.order_id || '___'), 'orders.csv ichida Qirg\'iziston buyurtmasi yo\'q');
check(csv.includes('Firuza Karimova') && csv.includes('+992931234567') && csv.includes(oTj.order_id || '___'), 'orders.csv ichida Tojikiston buyurtmasi yo\'q');
check(csv.includes('KGS') && csv.includes('TJS'), 'orders.csv ichida valyutalar yo\'q');

const handoffs = fs.existsSync(handoffFile)
  ? fs.readFileSync(handoffFile, 'utf8').split(/\r?\n/).filter(Boolean)
  : [];
check(handoffs.length >= 3, `handoffs.jsonl da kamida 3 yozuv bo'lishi kerak, hozir ${handoffs.length}`);

const convs = fs.existsSync(convFile) ? JSON.parse(fs.readFileSync(convFile, 'utf8')) : {};
const c5 = convs['test-5'] || {};
check(Array.isArray(c5.messages) && c5.messages.length === 12, `test-5 suhbati 12 ta xabar bilan saqlanishi kerak, hozir ${c5.messages?.length}`);
check(c5.customer_name === 'Dilnoza', 'test-5 mijoz ismi eslab qolinmadi');
check(c5.country === 'KG', 'test-5 mijoz davlati eslab qolinmadi');
const c3 = convs['test-3'] || {};
check(Object.keys(c3.draft || {}).length === 0, 'buyurtmadan keyin qoralama tozalanishi kerak');
check(c3.last_order_id === o.order_id, 'suhbatda oxirgi buyurtma raqami saqlanmadi');
const cTj = convs['test-tj'] || {};
check(cTj.country === 'TJ', 'test-tj mijoz davlati eslab qolinmadi');
const c4 = convs['test-4'] || {};
check(c4.handoff === true, 'Sherryga o\'tkazilgan mijoz belgilanishi kerak');

// 9) Suhbatni davom ettirish: buyurtma paytida savol bersa ham qoralama yo'qolmaydi.
console.log('\n=== Qo\'shimcha: buyurtma paytida savol ===');
const p6 = 'test-6';
await handleMessage({ phone: p6, text: "Qirg'izistondanman, menga 1 ta kerak", source: 'test' });
const r1 = await handleMessage({ phone: p6, text: 'Narxi qancha?', source: 'test' });
const r2 = await handleMessage({ phone: p6, text: 'Aziza', source: 'test' });
console.log(`  Agent (narx savoliga): ${show(r1.reply)}`);
console.log(`  Agent (ismga): ${show(r2.reply)}`);
check(/6[\s\u00a0]?500[\s\S]*qirg'iz somi/.test(r1.reply) && /nechta|ismingiz|telefon/i.test(r1.reply), 'buyurtma paytida narx savoliga javob + davom etish kerak');
check(/telefon/i.test(r2.reply), 'ismdan keyin telefon so\'ralishi kerak');
const savedDraft = getConversation(p6).draft;
check(savedDraft.quantity === 1 && savedDraft.name === 'Aziza' && savedDraft.country === 'KG', 'qoralama maydonlari saqlanmadi');

// Natijalar
console.log('\n==============================================');
if (failures.length) {
  console.log(`NATIJA: ${total - failed}/${total} tekshiruv o'tdi, ${failed} ta xato:`);
  for (const f of failures) console.log('  - ' + f);
  console.log('==============================================');
  process.exit(1);
} else {
  console.log(`NATIJA: hamma ${total} tekshiruv o'tdi.`);
  console.log('==============================================');
}
