// Modelsiz (offline) rejim: API kaliti yoki Ollama bo'lmaganda ishlaydigan qoidaviy "miya".
// U ham xuddi LLM kabi bir xil javob shaklini qaytaradi.

import {
  findByText,
  formatPrices,
  money,
  productPrice,
  basePrice,
  detectCountry,
  getCountry,
  currencyLabel,
} from './products.js';

const APOS = /[’‘`ʻʼ]/g;

export function norm(text) {
  return String(text || '')
    .toLowerCase()
    .replace(APOS, "'")
    .replace(/[^\p{L}\p{N}'+\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractPhone(text) {
  const t = String(text || '');
  const re = /\+?\d[\d\s\-().]{7,18}\d/g;
  let m;
  while ((m = re.exec(t))) {
    const digits = m[0].replace(/\D/g, '');
    if (digits.length < 9 || digits.length > 15) continue;
    let d = digits;
    if (d.length === 9) return '+998' + d;
    if (d.length === 12 && d.startsWith('998')) return '+' + d;
    if (d.startsWith('810') && d.length >= 11) d = d.slice(2);
    if (d.length === 12 && d.startsWith('998')) return '+' + d;
    return '+' + digits;
  }
  return null;
}

const NUM_WORDS = {
  bir: 1, bitta: 1, ikki: 2, ikkita: 2, uch: 3, uchta: 3, "to'rt": 4, "to'rtta": 4,
  besh: 5, beshta: 5, olti: 6, oltita: 6, yetti: 7, yettita: 7, sakkiz: 8, sakkizta: 8,
  "to'qqiz": 9, "to'qqizta": 9, "o'n": 10, "o'nta": 10, yigirma: 20,
};

export function extractQuantity(text) {
  const t = norm(String(text || '').replace(/\+?\d[\d\s\-().]{7,18}\d/g, ' '));
  const tokens = t.split(' ').filter(Boolean);
  for (const tok of tokens) {
    if (/^\d{1,2}$/.test(tok)) {
      const n = Number(tok);
      if (n >= 1 && n <= 50) return n;
    }
    if (Object.prototype.hasOwnProperty.call(NUM_WORDS, tok)) return NUM_WORDS[tok];
  }
  return null;
}

function has(re, t) {
  return re.test(t);
}

// Tibbiy/allergiya/dori haqidagi savolmi? (LLM javobidan qat'i nazar Sherryga o'tkazish uchun)
export function isMedicalQuestion(text) {
  return RE.medical.test(norm(text));
}

function isYes(t) {
  return /^(ha|xha|xa|mayli|ok|okay|xo'p|xop|bo'ldi|boldi|to'g'ri|tog'ri|tasdiq|roziman|rozi|ha bo'ladi|yaxshi|yubor|ha mayli)\b/.test(t);
}

function isNo(t) {
  return /^(yo'q|yoq|bekor|kerak emas|kerakmas|vaz kech|to'xta|kerak emas).*/.test(t);
}

const RE = {
  greeting: /^(assalomu alaykum|assalom|salom|salomlar|xayrli (kun|tong|kech|payt)|xayr|hello|hi|privet)\b/,
  medical: /(davola|davosi|davolash|kasallik|kasallan|kasalman|kasal\b|siydik|prostata|jinsiy|potens|urug'|homilador|emizik|diabet|qandli|bosim|yurak|infarkt|saraton|allergi|yon ta'sir|nojo'ya|\bdori|dorilar|retsept|shifokor|vrach|tahlil|operatsi|jarohat|og'riq|gepatit|bolaga|bolalar|buyrak|jigar|immunitet|zarar|kuchaytiradimi|ishonchli dori)/,
  human: /(sherry|odamga|odam bilan|operator|menejer|jonli|qo'ng'iroq|telefon qilib|telefon orqali|telefon qilsang|bog'lanish|bog'lansam|admin|ega bilan|egasi bilan)/,
  expensive: /(qimmat|qimmati|qimmatroq|narxi baland|qimmat ekan|qimmatku|qimmatga tushadi)/,
  distrust: /(ishonmayman|ishonchim yo'q|ishonmayapman|shubha|shubhalan|yolg'on|aldov|firibgar|soxta|haqiqatmi|ishonch yo'q|ishonib bo'lmaydi)/,
  elsewhere: /(boshqa joyda|boshqayerda|boshqa joydan|boshqa do'konda|boshqa joyda ham|internetda bor|marketpleys|boshqa taklif|arzonroq joyda|boshqada bor|boshqada ham bor)/,
  think: /(o'ylab ko'raman|o'ylab ko'ray|keyinroq|keyin aytaman|keyinroq aytaman|hozir emas|o'ylab ko'riladi|maslahatlashib|keyin gaplashamiz)/,
  delivery: /(yetkaz|dostavka|kuryer|qachon kel|qachon yet|necha kunda|manzilgacha|olib ket|pochta|yuborasizmi|qanday keladi|necha kunda keladi)/,
  payment: /(to'lov|to'lovni|naqd|karta|plastik|click|payme|paynet|uzum|oldindan to'|bo'lib to'|nasiya|kredit|qanday to'lay)/,
  composition: /(tarkib|ichida nima|nimadan|nimalardan|qanday modda|vitaminlar|sink|selen|karnitin|ekstrakt|qanday ta'sir|qanday tasir|ta'siri qanday|tasiri qanday|qanday ishlaydi|foydasi|foyda|tarkibi qanday)/,
  usage: /(qanday ich|qanday ishlat|ishlatil|qabul qil|kuniga|me'yor|doza|necha kapsula|nechta kapsula|qancha kapsula|kapsula bor|flakon|necha marta|necha kun|qancha kun|qancha vaqt|necha oy|qachon ich|ovqatdan oldin|ovqatdan keyin|ichiladi|kursni)/,
  price: /(narx|necha pul|qancha|so'm|summa|chegirma|skidka|arzonroqmi|bahosi|tannarx)/,
  interest: /(nima bu|nima o'zi|bu nima|nima ekan|nima uchun|nimaga|haqida|aytib ber|ma'lumot|malumot|nima qiladi|foydasi|foyda|kimga|yordam beradi|tanishtir|qiziq|nimalar bor|gapirib ber|tavsif)/,
  order: /(buyurtma|olaman|olmoqchiman|olmoqchi|sotib ol|rasmiylashtir|zakaz|zakazat|kerak\b|kerak$|kerakmi|obuna)/,
  refuse: /(kerak emas|kerakmas|qiziqmayman|kerak emas ekan|boshqa narsa kerak)/,
  cancelDraft: /^(bekor|bekor qil|yo'q|yoq|kerak emas|vaz kech)/,
  addressQuestion: /(narx|qancha|qimmat|tarkib|yetkazib berish qanday|yetkazib berasizmi|qachon keladi|kafolat|dori|davola|kasal|naqd|karta|to'lov)/,
};

function cap(s) {
  const x = String(s || '').trim();
  return x ? x[0].toUpperCase() + x.slice(1) : x;
}

export function extractName(text) {
  const t = norm(text);
  const m = t.match(/(?:mening ismim|ismim|meni ismim|ismimni|men)\s+([a-z']{2,}(?:\s+[a-z']{2,})?)/);
  if (m && !RE.greeting.test(m[1])) return cap(m[1]).slice(0, 40);
  return null;
}

function cleanName(text) {
  let t = norm(text)
    .replace(/^(mening ismim|ismim|meni ismim|ismimni|ismim esa|men)\s+/i, '')
    .replace(/\b(deb chaqiring|deb yozing|deb ayting|shunaqa|shunaqasi)\b/g, '')
    .trim();
  if (!t) return '';
  const words = t.split(' ').slice(0, 3).map(cap).join(' ');
  return words;
}

function priceLine(p, data, countryCode) {
  const c = getCountry(data, countryCode);
  const lines = formatPrices(p, data, countryCode);
  if (lines) {
    const head = c ? `${p.name} narxlari (${c.name})` : `${p.name} narxlari`;
    return `${head}:\n${lines}.`;
  }
  return `${p.name} narxi — ${money(basePrice(p, data, countryCode), currencyLabel(data, countryCode))} (${p.unit || 'dona'}).`;
}

function deliveryText(p) {
  return [p.delivery, p.delivery_cost, p.delivery_note].filter(Boolean).join(' ');
}

// Tarkib va ta'sir haqida batafsil javob (yo'riqnomadagi ma'lumot asosida).
function compositionText(p) {
  const parts = [];
  if (Array.isArray(p.ingredients) && p.ingredients.length) {
    parts.push(`${p.name} tarkibi (1 kapsulada):`);
    for (const ing of p.ingredients) {
      const amount = ing.amount ? ` — ${ing.amount}` : '';
      const effect = ing.effect ? `: ${ing.effect}` : '';
      parts.push(`• ${ing.name}${amount}${effect}`);
    }
  } else if (p.composition) {
    parts.push(`${p.name} tarkibi: ${p.composition}`);
  } else {
    return null;
  }
  if (p.effects_summary) parts.push(p.effects_summary);
  else parts.push("Bu tabiiy qo'shimcha, dori emas va kasallikni davolamaydi.");
  parts.push('Yana savolingiz bormi?');
  return parts.join('\n');
}

function orderSummary(p, data, draft) {
  const total = productPrice(p, draft.quantity, data, draft.country);
  const totalTxt = total === null ? 'narxni Sherry tasdiqlaydi' : money(total, currencyLabel(data, draft.country));
  return [
    'Buyurtmani tasdiqlaysizmi?',
    `• Mahsulot: ${p.name} × ${draft.quantity} = ${totalTxt}`,
    `• Ism: ${draft.name}`,
    `• Telefon: ${draft.phone}`,
    `• Manzil: ${draft.address}`,
    'Ha yoki yo\'q deb yozing.',
  ].join('\n');
}

const ASK = {
  country: "Qaysi davlatdan yozayapsiz? Qirg'izistondanmi yoki Tojikistondanmi?",
  qty: 'Nechta olasiz? Masalan, 1 ta yoki 2 ta.',
  name: 'Ismingizni ayta olasizmi?',
  phone: 'Telefon raqamingizni yozing, masalan: +996 700 12 34 56 yoki +992 93 123 45 67.',
  address: "Yetkazib berish manzilini yozing: shahar, tuman, ko'cha, uy raqami.",
};

function nextStep(draft, data) {
  const hasCountries = Array.isArray(data.countries) && data.countries.length > 0;
  if (hasCountries && !draft.country) return 'country';
  if (!draft.quantity) return 'qty';
  if (!draft.name) return 'name';
  if (!draft.phone) return 'phone';
  if (!draft.address) return 'address';
  return 'confirm';
}

function askFor(step, p, data, draft) {
  if (step === 'confirm') return orderSummary(p, data, draft);
  return ASK[step];
}

function faqReply(t, data, p, cfg, countryCode) {
  if (has(RE.medical, t)) {
    return {
      intent: 'odamga', stage: 'odamga', handoff: true,
      reply: "Bu tabiiy qo'shimcha, dori emas va kasallikni davolamaydi. Kasallik, dori yoki allergiya haqidagi savolga men javob bera olmayman — buni shifokor bilan muhokama qilish to'g'ri bo'ladi. Sizni Sherryga uzataman, u siz bilan bog'lanadi.",
    };
  }
  if (has(RE.human, t)) {
    return {
      intent: 'odamga', stage: 'odamga', handoff: true,
      reply: `Xo'p, sizni Sherryga uzataman. U imkon qadar tezroq siz bilan bog'lanadi. Hozircha boshqa savolingiz bo'lsa, yozib qo'ying.`,
    };
  }
  if (has(RE.expensive, t)) {
    if (!countryCode) {
      return {
        intent: 'etiroz', stage: 'etiroz', asked: 'country',
        reply: "Tushunaman, narx muhim. Qaysi davlatdan yozayapsiz? Qirg'iziston yoki Tojikiston narxini aniq aytaman.",
      };
    }
    const base = basePrice(p, data, countryCode);
    const perDay = Number.isFinite(base) ? Math.round(base / 30) : null;
    const perDayTxt = perDay ? ` Kuniga taxminan ${money(perDay, currencyLabel(data, countryCode))}ga tushadi.` : '';
    return {
      intent: 'etiroz', stage: 'etiroz',
      reply: `Tushunaman, narx muhim.${perDayTxt} Shunday bo'lsa ham, o'zingizga mos qaror qilishingiz kerak. Savolingiz bo'lsa, aytib turing.`,
    };
  }
  if (has(RE.distrust, t)) {
    return {
      intent: 'etiroz', stage: 'etiroz',
      reply: `Tashvishingizni tushunaman. Men faqat rasmiy ma'lumotni aytaman: bu tabiiy qo'shimcha, dori emas. Xohlasangiz, savollaringizni Sherry bilan ham muhokama qilishingiz mumkin. Nima haqida bilmoqchisiz?`,
    };
  }
  if (has(RE.elsewhere, t)) {
    return {
      intent: 'etiroz', stage: 'etiroz',
      reply: `Yaxshi, solishtirib ko'rishingiz mumkin. Bizda ${p.name} tarkibi: ${String(p.composition || "ma'lumot bazada bor").replace(/\.$/, '')}. Boshqa taklifdagi tarkib va narxni solishtiring. Savolingiz bo'lsa, ayting.`,
    };
  }
  if (has(RE.think, t)) {
    return {
      intent: 'etiroz', stage: 'etiroz',
      reply: `Albatta, shoshilmaymiz. O'ylab ko'ring. Xohlasangiz, keyinroq eslatib turaman yoki hozir savollaringizga javob beraman.`,
    };
  }
  if (has(RE.delivery, t)) {
    const txt = deliveryText(p);
    return {
      intent: 'savol', stage: 'taqdimot',
      reply: (txt || "Yetkazib berish shartlari haqida aniq ma'lumotni Sherry aytadi.") + ' Buyurtma qilmoqchimisiz?',
    };
  }
  if (has(RE.payment, t)) {
    return {
      intent: 'savol', stage: 'taqdimot',
      reply: (p.payment || "To'lov usuli haqida aniq ma'lumotni Sherry aytadi.") + ' Yana nimani bilmoqchisiz?',
    };
  }
  if (has(RE.composition, t)) {
    const txt = compositionText(p);
    return {
      intent: 'savol', stage: 'taqdimot',
      reply: txt || "Tarkib haqida aniq ma'lumotim yo'q, Sherryga uzataman.",
    };
  }
  if (has(RE.usage, t)) {
    const usageText = [p.package_contents, p.usage].filter(Boolean).join(' ') || 'Ishlatish usuli yorliqda yozilgan.';
    return {
      intent: 'savol', stage: 'taqdimot',
      reply: `${usageText} ${p.warnings || ''}`.trim() + ' Savolingiz bormi?',
    };
  }
  if (has(RE.price, t)) {
    if (!countryCode) {
      return {
        intent: 'savol', stage: 'taqdimot', asked: 'country',
        reply: "Narxni aytishdan oldin aniqlab olay: qaysi davlatdan yozayapsiz? Qirg'izistondanmi yoki Tojikistondanmi?",
      };
    }
    if (!Number.isFinite(basePrice(p, data, countryCode))) {
      return {
        intent: 'odamga', stage: 'odamga', handoff: true,
        reply: "Narx haqidagi aniq ma'lumotni Sherry aytadi. Sizni unga uzataman.",
      };
    }
    return {
      intent: 'savol', stage: 'taqdimot',
      reply: `${priceLine(p, data, countryCode)} Buyurtma qilmoqchimisiz?`,
    };
  }
  if (has(RE.interest, t)) {
    if (!countryCode) {
      return {
        intent: 'savol', stage: 'taqdimot', asked: 'country',
        reply: `${p.summary || p.name} Narxni aytish uchun avval aniqlab olay: qaysi davlatdan yozayapsiz? Qirg'izistondanmi yoki Tojikistondanmi?`,
      };
    }
    return {
      intent: 'savol', stage: 'taqdimot',
      reply: `${p.summary || p.name} ${priceLine(p, data, countryCode)} Tarkibi, yetkazib berish yoki buyurtma haqida aytib beraymi?`,
    };
  }
  if (has(RE.refuse, t)) {
    return {
      intent: 'boshqa', stage: 'salomlashish',
      reply: `Mayli, hurmat qilaman. Kerak bo'lsa, shu yerda yozib turing.`,
    };
  }
  return null;
}

/**
 * @returns {{reply:string,intent:string,stage:string,order:object|null,order_ready:boolean,handoff:boolean,asked?:string|null}}
 */
export function offlineReply({ convo, text, data, cfg }) {
  const raw = String(text || '').trim();
  const t = norm(raw);
  const p = findByText(data, raw) || data.products[0];
  const draft = { ...(convo.draft || {}) };
  const phoneInMsg = extractPhone(raw);
  const msgCountry = detectCountry(raw);
  const countryCode = msgCountry || convo.country || null;
  const faq = faqReply(t, data, p, cfg, countryCode);

  const out = (reply, extra = {}) => ({
    reply,
    intent: extra.intent || 'boshqa',
    stage: extra.stage || 'salomlashish',
    order: extra.order === undefined ? null : extra.order,
    order_ready: Boolean(extra.order_ready),
    handoff: Boolean(extra.handoff),
    asked: extra.asked ?? null,
    _setName: extra._setName,
    clear_draft: Boolean(extra.clear_draft),
  });

  // Buyurtma paytida savol berilsa: avval savolga javob, keyin buyurtma davom etadi.
  const withFaq = (reply) =>
    faq ? `${faq.reply.replace(/\s*Buyurtma qilmoqchimisiz\?$/, '')}\n\n${reply}` : reply;

  // ---------- 1. Buyurtma jarayoni davom etayotgan bo'lsa ----------
  const activeStep = draft.step || (draft.product_id || draft.quantity ? nextStep(draft, data) : null);
  if (activeStep) {
    draft.step = activeStep;
    if (draft.product_id !== p.id) {
      draft.product_id = p.id;
      draft.product_name = p.name;
    }

    if (activeStep === 'country') {
      const cc = msgCountry;
      if (!cc) {
        if (faq) return out(withFaq(ASK.country), { intent: faq.intent, stage: faq.stage, order: draft, handoff: faq.handoff });
        return out(ASK.country, { intent: 'buyurtma', stage: 'buyurtma', order: draft });
      }
      draft.country = cc;
      draft.step = nextStep(draft, data);
      const nextAsk = askFor(draft.step, p, data, draft);
      const body = faq ? withFaq(nextAsk) : `Rahmat! ${nextAsk}`;
      return out(body, {
        intent: faq ? faq.intent : 'buyurtma',
        stage: faq ? faq.stage : 'buyurtma',
        order: draft,
        handoff: faq ? faq.handoff : false,
      });
    }

    if (activeStep === 'confirm') {
      if (isYes(t) && !faq) {
        return out(
          `Rahmat, ${draft.name}! Buyurtmangiz qabul qilindi. Sherry tez orada ${draft.phone} raqamiga bog'lanib, yetkazib berish vaqtini kelishadi. Boshqa savolingiz bo'lsa, shu yerda yozing.`,
          { intent: 'buyurtma', stage: 'yakun', order: { ...draft, step: undefined }, order_ready: true },
        );
      }
      if ((isNo(t) || has(RE.cancelDraft, t)) && !faq) {
        return out("Mayli, buyurtmani bekor qildim. Savolingiz bo'lsa yoki keyinroq buyurtma bermoqchi bo'lsangiz, yozing.", {
          intent: 'buyurtma', stage: 'salomlashish', order: null, clear_draft: true,
        });
      }
      if (faq) return out(withFaq(orderSummary(p, data, draft)), { intent: faq.intent, stage: faq.stage, order: draft, handoff: faq.handoff });
      // Ehtimol mijoz ma'lumotni tuzatyapti
      if (phoneInMsg) {
        draft.phone = phoneInMsg;
        return out(orderSummary(p, data, draft), { intent: 'buyurtma', stage: 'buyurtma', order: draft });
      }
      return out(`Iltimos, "ha" yoki "yo'q" deb yozing.\n\n${orderSummary(p, data, draft)}`, {
        intent: 'buyurtma', stage: 'buyurtma', order: draft,
      });
    }

    if (phoneInMsg && activeStep === 'phone') {
      draft.phone = phoneInMsg;
      draft.step = nextStep(draft, data);
      return out(askFor(draft.step, p, data, draft), { intent: 'buyurtma', stage: 'buyurtma', order: draft });
    }
    if (phoneInMsg && activeStep !== 'phone') {
      draft.phone = phoneInMsg;
      draft.step = nextStep(draft, data);
      return out(askFor(draft.step, p, data, draft), { intent: 'buyurtma', stage: 'buyurtma', order: draft });
    }

    if (activeStep === 'phone') {
      if (faq) return out(withFaq(ASK.phone), { intent: faq.intent, stage: faq.stage, order: draft, handoff: faq.handoff });
      return out("Telefon raqamini to'liq yozing, masalan: +996 700 12 34 56 yoki +992 93 123 45 67.", { intent: 'buyurtma', stage: 'buyurtma', order: draft });
    }

    if (activeStep === 'address') {
      const looksLikeQuestion = /\?$/.test(raw) || has(RE.addressQuestion, t);
      if (faq && looksLikeQuestion) {
        return out(withFaq(ASK.address), { intent: faq.intent, stage: faq.stage, order: draft, handoff: faq.handoff });
      }
      draft.address = raw.replace(/\s+/g, ' ').slice(0, 200);
      draft.step = 'confirm';
      return out(orderSummary(p, data, draft), { intent: 'buyurtma', stage: 'buyurtma', order: draft });
    }

    if (activeStep === 'name') {
      if (faq) return out(withFaq(ASK.name), { intent: faq.intent, stage: faq.stage, order: draft, handoff: faq.handoff });
      const nm = extractName(raw) || cleanName(raw);
      if (!nm || nm.length < 2) return out(ASK.name, { intent: 'buyurtma', stage: 'buyurtma', order: draft });
      draft.name = nm;
      draft.step = nextStep(draft, data);
      return out(`Rahmat, ${draft.name}! ${askFor(draft.step, p, data, draft)}`, {
        intent: 'buyurtma', stage: 'buyurtma', order: draft,
      });
    }

    if (activeStep === 'qty') {
      if (faq) return out(withFaq(ASK.qty), { intent: faq.intent, stage: faq.stage, order: draft, handoff: faq.handoff });
      const q = extractQuantity(raw);
      if (!q) return out(ASK.qty, { intent: 'buyurtma', stage: 'buyurtma', order: draft });
      draft.quantity = q;
      const nm = extractName(raw) || convo.customer_name || '';
      if (nm) draft.name = nm;
      draft.step = nextStep(draft, data);
      return out(`Rahmat! ${askFor(draft.step, p, data, draft)}`, {
        intent: 'buyurtma', stage: 'buyurtma', order: draft,
      });
    }
  }

  // ---------- 2. Yangi buyurtma boshlanishi ----------
  if (has(RE.order, t) && !faq) {
    const nd = {
      product_id: p.id,
      product_name: p.name,
      country: countryCode || '',
      quantity: extractQuantity(raw) || null,
      name: extractName(raw) || convo.customer_name || '',
      phone: phoneInMsg || '',
      address: '',
    };
    // "menga 2 ta kerak" kabi gaplarda son bo'lmasa ham "kerak" buyurtma boshlaydi.
    if (nd.quantity && nd.name && nd.phone) {
      nd.step = nextStep(nd, data);
      if (nd.step === 'address') return out(ASK.address, { intent: 'buyurtma', stage: 'buyurtma', order: nd });
    }
    nd.step = nextStep(nd, data);
    const lead = nd.quantity ? `Yaxshi, ${nd.quantity} ta ${p.name}. ` : `Yaxshi, ${p.name} buyurtma qilamiz. `;
    return out(lead + askFor(nd.step, p, data, nd), { intent: 'buyurtma', stage: 'buyurtma', order: nd });
  }

  // ---------- 3. Boshqa savollar (FAQ) ----------
  if (faq) {
    return out(faq.reply, { intent: faq.intent, stage: faq.stage, handoff: faq.handoff, asked: faq.asked });
  }

  // ---------- 3b. Mijoz davlatini aytdi ----------
  if (msgCountry) {
    return out(`${priceLine(p, data, msgCountry)} Buyurtma qilmoqchimisiz?`, { intent: 'savol', stage: 'taqdimot' });
  }

  // ---------- 4. Salomlashish ----------
  if (has(RE.greeting, t)) {
    const nm = extractName(raw);
    if (nm) {
      return out(`Assalomu alaykum, ${nm}! Men ${cfg.agentName}, ${p.name} bo'yicha yordamchiman. Narxi, tarkibi yoki yetkazib berish haqida aytib beraymi?`, {
        intent: 'salomlashish', stage: 'aniqlash',
      });
    }
    if (convo.customer_name) {
      return out(`Assalomu alaykum, ${convo.customer_name}! Sizga ${p.name} bo'yicha qanday yordam beray?`, {
        intent: 'salomlashish', stage: 'aniqlash',
      });
    }
    return out(`Assalomu alaykum! Men ${cfg.agentName}, ${p.name} bo'yicha yordamchiman. Ismingizni ayta olasizmi?`, {
      intent: 'salomlashish', stage: 'salomlashish', asked: 'name',
    });
  }

  // ---------- 5. Ism aytilgan bo'lsa ----------
  if (convo.asked === 'name') {
    const nm = extractName(raw) || (t.split(' ').length <= 3 && /^[a-z']{2,}(\s+[a-z']{2,})?$/.test(t) ? cleanName(raw) : '');
    if (nm && !has(RE.medical, t)) {
      const reply = countryCode
        ? `Rahmat, ${nm}! ${priceLine(p, data, countryCode)} Tarkibi, yetkazib berish yoki buyurtma haqida aytib beraymi?`
        : `Rahmat, ${nm}! Qaysi davlatdan yozayapsiz? Qirg'izistondanmi yoki Tojikistondanmi? Shunda narxni aytaman.`;
      return out(reply, {
        intent: 'salomlashish', stage: 'aniqlash', asked: countryCode ? null : 'country', _setName: nm,
      });
    }
  }

  // ---------- 6. Tushunarsiz yoki javobsiz savol ----------
  return out(
    `Kechirasiz, bu savolga aniq javobim yo'q. O'ylab topishni xohlamayman. Sizni Sherryga uzataman, u siz bilan bog'lanadi. Boshqa savolingiz bo'lsa, yozib turing.`,
    { intent: 'odamga', stage: 'odamga', handoff: true },
  );
}
