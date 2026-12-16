import { getConfig } from './config.js';
import { loadProductsData, getProduct, findByText, productPrice, basePrice, detectCountry, getCountry, listCountries } from './products.js';
import { getConversation, saveConversation, appendMessage, phoneKey } from './memory.js';
import { createOrder, logHandoff } from './orders.js';
import { callLLM, activeProvider } from './llm.js';
import { checkReplySafety, SAFE_FALLBACK_REPLY } from './guard.js';
import { buildMessages } from './prompt.js';
import { offlineReply, extractPhone, extractName, isMedicalQuestion } from './offline-brain.js';

const MISSING_QUESTION = {
  country: "Qaysi davlatdan yozayapsiz? Qirg'izistondanmi yoki Tojikistondanmi?",
  qty: 'Nechta olasiz? Masalan, 1 ta yoki 2 ta.',
  name: 'Ismingizni ayta olasizmi?',
  phone: 'Telefon raqamingizni yozing, masalan: +998 90 123 45 67.',
  address: "Yetkazib berish manzilini yozing: shahar, tuman, ko'cha, uy raqami.",
};

const NAME_BLACKLIST = /^(noma'lum|nomalum|unknown|yo'q|yoq|-|\.|test|mijoz)$/i;
// Promptdagi misol qiymatlari: model ularni ko'chirib yuborsa, qabul qilmaymiz.
const EXAMPLE_NAMES = new Set(['kamola']);
const EXAMPLE_PHONES = new Set(['+998931112233']);
const EXAMPLE_ADDRESS = /(samarqand.{0,20}registon|registon ko'chasi, 5 uy)/i;

function validPhone(v) {
  const d = String(v || '').replace(/\D/g, '');
  return d.length >= 9 && d.length <= 15;
}

// Modeldan kelgan JSON matnini ajratib oladi (```json ... ``` ham bo'lishi mumkin).
export function parseAgentJson(content) {
  let s = String(content || '').trim();
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) throw new Error('JSON topilmadi');
  const obj = JSON.parse(s.slice(start, end + 1));
  if (!obj || typeof obj.reply !== 'string' || !obj.reply.trim()) {
    throw new Error('reply maydoni bo\'sh');
  }
  return obj;
}

// Buyurtma maydonlarini tozalaydi: faqat bazadagi mahsulot va to'g'ri qiymatlarni qabul qiladi.
export function cleanOrderFields(raw, data) {
  const res = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return res;

  const prod =
    (raw.product_id && getProduct(data, raw.product_id)) ||
    (raw.product_name && findByText(data, raw.product_name)) ||
    (raw.product_id && findByText(data, raw.product_id));
  if (prod) {
    res.product_id = prod.id;
    res.product_name = prod.name;
  }

  if (raw.country) {
    const c = getCountry(data, raw.country);
    if (c) res.country = c.code;
  }

  const q = Number.parseInt(raw.quantity, 10);
  if (Number.isFinite(q) && q >= 1 && q <= 100) res.quantity = q;

  if (typeof raw.name === 'string') {
    const name = raw.name.trim().replace(/\s+/g, ' ').slice(0, 60);
    if (name.length >= 2 && !NAME_BLACKLIST.test(name) && !EXAMPLE_NAMES.has(name.toLowerCase())) res.name = name;
  }

  if (typeof raw.phone === 'string' || typeof raw.phone === 'number') {
    const p = extractPhone(String(raw.phone));
    if (p && !EXAMPLE_PHONES.has(p)) res.phone = p;
  }

  if (typeof raw.address === 'string') {
    const address = raw.address.trim().replace(/\s+/g, ' ').slice(0, 200);
    if (address.length >= 3 && !/^(manzil|address|noma'lum|unknown)$/i.test(address) && !EXAMPLE_ADDRESS.test(address)) res.address = address;
  }

  return res;
}

export function validateOrderDraft(draft, data) {
  const missing = [];
  const prod = getProduct(data, draft.product_id);
  if (!prod) missing.push('product');
  if (listCountries(data).length > 0 && !getCountry(data, draft.country)) missing.push('country');
  if (!Number.isInteger(draft.quantity) || draft.quantity < 1) missing.push('qty');
  if (!draft.name || draft.name.length < 2 || NAME_BLACKLIST.test(draft.name)) missing.push('name');
  if (!validPhone(draft.phone)) missing.push('phone');
  if (!draft.address || draft.address.length < 3) missing.push('address');
  return { missing, prod };
}

/**
 * Asosiy funksiya: bitta mijoz xabariga javob beradi.
 * @param {{phone:string, text:string, provider?:string, source?:string}} params
 */
export async function handleMessage({ phone, text, provider, source = 'test' }) {
  const cfg = getConfig();
  const data = loadProductsData(cfg.productsFile);
  const cleanText = String(text ?? '').trim();
  const key = phoneKey(phone);

  if (!cleanText) {
    return { reply: '', intent: 'boshqa', stage: 'salomlashish', handoff: false, order: null, provider: 'offline' };
  }

  const convo = getConversation(key);
  appendMessage(convo, 'user', cleanText);
  const detectedCountry = detectCountry(cleanText);
  if (detectedCountry) convo.country = detectedCountry;

  // 1) Modeldan javob olish (agar tanlangan bo'lsa)
  let result = null;
  let usedProvider = 'offline';
  let llmError = null;
  const prov = activeProvider(cfg, provider);
  if (prov) {
    try {
      const content = await callLLM(cfg, buildMessages({ cfg, data, convo }), provider);
      result = parseAgentJson(content);
      usedProvider = prov.name;
    } catch (err) {
      llmError = err.message;
      console.warn(`[agent] ${prov.name} xatosi, offline javob ishlatildi: ${err.message}`);
    }
  }

  // 2) Model bo'lmasa yoki xato bersa — offline miya
  if (!result) {
    result = offlineReply({ convo, text: cleanText, data, cfg });
    usedProvider = 'offline';
  }

  let reply = String(result.reply || '').trim();
  let handoff = Boolean(result.handoff);
  let intent = String(result.intent || '');
  let stage = String(result.stage || '');
  let safetyTriggered = null;
  let savedOrder = null;

  // Kichik modellar birinchi javobda faqat "Assalomu alaykum" deb qo'yishi mumkin: ism so'raymiz.
  const assistantCount = convo.messages.filter((m) => m.role === 'assistant').length;
  if (usedProvider !== 'offline' && assistantCount === 0 && !reply.includes('?')) {
    reply = `${reply.replace(/[.!\s]+$/, '')}! Ismingizni ayta olasizmi?`;
  }

  // 3) Ism va qoralamani yangilash
  if (result._setName) convo.customer_name = String(result._setName);
  const explicitName = extractName(cleanText);
  if (explicitName && !convo.customer_name) convo.customer_name = explicitName;
  const fields = cleanOrderFields(result.order, data);
  if (Object.keys(fields).length) {
    const keepStep = convo.draft.step;
    convo.draft = { ...convo.draft, ...fields };
    if (result.order && typeof result.order.step === 'string') convo.draft.step = result.order.step;
    else if (!convo.draft.step && keepStep) convo.draft.step = keepStep;
  }
  // Buyurtma paytida telefon raqami matnda kelsa, qo'lda ham yozib qo'yamiz (model unutishi mumkin).
  const phoneInText = extractPhone(cleanText);
  const orderContext =
    Object.keys(convo.draft).length > 0 ||
    Boolean(result.order) ||
    result.order_ready === true ||
    /(buyurtma|olaman|olmoqchiman|sotib ol|zakaz|kerak)/i.test(cleanText);
  if (phoneInText && orderContext && !convo.draft.phone) {
    convo.draft = { ...convo.draft, phone: phoneInText };
  }
  if (convo.draft.name && !convo.customer_name) convo.customer_name = convo.draft.name;
  if (Object.keys(convo.draft).length && convo.country && !convo.draft.country) {
    convo.draft = { ...convo.draft, country: convo.country };
  }
  if (convo.draft.country && listCountries(data).length > 0 && !getCountry(data, convo.draft.country)) {
    delete convo.draft.country;
  }
  if (result.clear_draft) convo.draft = {};

  // 3b) Model javobidan qat'i nazar: tibbiy savol bo'lsa, har doim Sherryga o'tkazamiz.
  if (usedProvider !== 'offline' && !handoff && isMedicalQuestion(cleanText)) {
    handoff = true;
    if (!/sherry/i.test(reply)) reply = `${reply.replace(/\s*$/, '')} Sizni Sherryga uzataman, u siz bilan bog'lanadi.`;
  }

  // 4) Xavfsizlik filtri: taqiqlangan va'da/kafolat bo'lsa, javobni almashtiramiz
  const safety = checkReplySafety(reply);
  if (!safety.ok) {
    safetyTriggered = safety.matched;
    reply = SAFE_FALLBACK_REPLY;
    handoff = true;
    intent = 'odamga';
    stage = 'odamga';
    console.warn(`[guard] taqiqlangan ibora bloklandi: "${safety.matched}"`);
  }

  // 5) Buyurtma to'liq bo'lsa, jurnalga yozamiz
  if (result.order_ready && !safetyTriggered) {
    const { missing, prod } = validateOrderDraft(convo.draft, data);
    if (missing.length === 0) {
      const country = getCountry(data, convo.draft.country);
      const order = createOrder({
        source,
        wa_phone: key,
        customer_name: convo.draft.name,
        customer_phone: convo.draft.phone,
        address: convo.draft.address,
        country: country ? country.name : '',
        currency: country ? country.currency : '',
        product_id: prod.id,
        product_name: prod.name,
        quantity: convo.draft.quantity,
        unit_price: basePrice(prod, data, convo.draft.country),
        total: productPrice(prod, convo.draft.quantity, data, convo.draft.country),
        note: '',
      });
      savedOrder = order;
      convo.customer_name = convo.draft.name;
      convo.last_order_id = order.order_id;
      convo.draft = {};
      intent = 'buyurtma';
      stage = 'yakun';
      if (!reply.includes(order.order_id)) {
        reply = `${reply}\nBuyurtma raqami: ${order.order_id}.`;
      }
    } else {
      // Model "tayyor" dedi, lekin maydon yetishmayapti: o'ylab topmaymiz, so'raymiz.
      const first = missing[0];
      reply = first === 'product'
        ? `Qaysi mahsulotni buyurtma qilasiz? Hozircha mavjud: ${data.products.map((x) => x.name).join(', ')}.`
        : MISSING_QUESTION[first];
      intent = 'buyurtma';
      stage = 'buyurtma';
    }
  }

  // Model ba'zi maydonlarni bo'sh qoldirishi mumkin: mantiqiy qiymatlarni qo'yamiz.
  if (!intent) intent = handoff ? 'odamga' : savedOrder ? 'buyurtma' : 'boshqa';
  if (!stage) stage = handoff ? 'odamga' : savedOrder ? 'yakun' : 'taqdimot';
  if (handoff) {
    intent = 'odamga';
    stage = 'odamga';
  }

  // 6) Sherryga o'tkazish
  if (handoff) {
    convo.handoff = true;
    if (!/sherry/i.test(reply)) reply = `${reply} Sizni Sherryga uzataman.`.trim();
    logHandoff({
      phone: key,
      name: convo.customer_name || '',
      customer_text: cleanText,
      agent_reply: reply,
      reason: result.handoff_reason || (safetyTriggered ? "xavfsizlik filtri" : 'agent qarori'),
      source,
      provider: usedProvider,
    });
  }

  // 7) Suhbatni saqlash
  convo.asked = result.asked || null;
  convo.stage = stage;
  appendMessage(convo, 'assistant', reply);
  saveConversation(convo);

  return {
    reply,
    intent,
    stage,
    handoff,
    order: savedOrder,
    draft: convo.draft,
    provider: usedProvider,
    safety: safetyTriggered,
    llmError,
  };
}
