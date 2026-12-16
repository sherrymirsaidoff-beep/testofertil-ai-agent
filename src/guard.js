// Xavfsizlik qatlami: agent hech qachon tibbiy va'da, kafolat yoki yolg'on bermasin.
const FORBIDDEN = [
  /davolaydi/i,
  /davolayman/i,
  /davolaymiz/i,
  /davolab\s+tuzat/i,
  /kasallikni\s+(yo'q|yoq)qazadi/i,
  /tuzaladi/i,
  /tuzatadi/i,
  /sog['’‘`ʻʼ]?aytir/i,
  /kafolat/i,
  /100\s*%/i,
  /yuz\s+foiz\s+natija/i,
  /(tezda|darhol|bir\s+necha\s+kunda|\d+\s*kunda)\s+natija/i,
  /natija\s+\d+\s*kunda/i,
  /yon\s+ta'siri\s+yo'q/i,
  /zarari\s+yo'q/i,
  /butunlay\s+xavfsiz/i,
  /hech\s+qanday\s+yon\s+ta'sir/i,
];

export const SAFE_FALLBACK_REPLY =
  "Kechirasiz, bu savolga men to'liq javob bera olmayman. Bu tabiiy qo'shimcha, dori emas va kasallikni davolamaydi. " +
  "Savolingizni Sherryga uzataman, u siz bilan bog'lanadi.";

export function checkReplySafety(text) {
  const s = String(text || '');
  for (const re of FORBIDDEN) {
    const m = s.match(re);
    if (m) return { ok: false, matched: m[0] };
  }
  return { ok: true, matched: null };
}

export function checkDataSafety(data) {
  const problems = [];
  const clean = (v) => {
    if (typeof v === 'string') {
      const r = checkReplySafety(v);
      if (!r.ok) problems.push(r.matched);
    } else if (Array.isArray(v)) v.forEach(clean);
    else if (v && typeof v === 'object') {
      // "_notes" kabi ichki izohlar mijozga ko'rinmaydi, ular tekshirilmaydi.
      for (const [k, val] of Object.entries(v)) {
        if (!k.startsWith('_')) clean(val);
      }
    }
  };
  clean(data);
  return problems;
}
