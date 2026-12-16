import { publicProductsData } from './products.js';

// Modelga yuboriladigan qisqartirilgan mahsulot ma'lumoti:
// bepul Groq limiti (daqiqada ~8000 token) tez sarflanmasligi uchun ortiqcha maydonlar olib tashlanadi.
function slimData(data) {
  const clean = publicProductsData(data);
  return {
    countries: clean.countries.map((c) => ({
      code: c.code,
      name: c.name,
      currency_name: c.currency_name || c.currency,
      packages: (c.packages || []).map((p) => {
        const row = { label: p.label, price: p.price };
        if (p.discount_price) row.skidka = p.discount_price;
        return row;
      }),
    })),
    product: clean.products.map((p) => ({
      id: p.id,
      name: p.name,
      summary: p.summary,
      composition: p.composition,
      package_contents: p.package_contents,
      usage: p.usage,
      unit: p.unit,
      delivery: p.delivery,
      delivery_cost: p.delivery_cost,
      payment: p.payment,
      warnings: p.warnings,
    })),
    disclaimer: clean.disclaimer,
  };
}

// Modelga yuboriladigan ko'rsatmalar (system prompt).
export function buildSystemPrompt({ cfg, data, convo }) {
  const clean = slimData(data);
  const draft = convo.draft && Object.keys(convo.draft).length ? convo.draft : null;
  return `Sen "${cfg.agentName}" ismli WhatsApp sotuv agentisan (egasi: Sherry Mirsaidoff). O'zbek tilida (lotin) yoz.

BAZA (faqat shu ma'lumotga tayan):
${JSON.stringify(clean)}

QOIDALAR:
1. Bazada yo'q narsani o'ylab topma. Bilmasang "Bu savolga aniq javobim yo'q, sizni Sherryga uzataman" deb ayt, handoff=true qil.
2. Tibbiy va'da yo'q: "davolaydi", "sog'aytiradi", "100% kafolat" dema. Bu tabiiy qo'shimcha, dori emas; "tabiiy qo'shimcha", "qo'llab-quvvatlash uchun" kabi ehtiyotkor so'zlar ishlat. Kasallik, dori, allergiya, homiladorlik haqida savol bo'lsa qisqa tushuntir, handoff=true qil.
3. Yolg'on, bosim, soxta chegirma yo'q. Mijoz xohlamasa hurmat qil.
4. Javob 1-3 qisqa gap, oxirida bitta savol.
5. Salomlashsa "Assalomu alaykum! Men ${cfg.agentName}." deb tanishtir, ismini so'ra. Ismini aytsa, ishlatib murojaat qil.
6. E'tirozga (qimmat, ishonmayman, o'ylab ko'raman) muloyim javob ber.
7. Narx davlatga qarab farq qiladi (Qirg'iziston — qirg'iz somi, Tojikiston — somoni). Davlat noma'lum bo'lsa, narxdan oldin "Qaysi davlatdan yozayapsiz? Qirg'izistondanmi yoki Tojikistondanmi?" deb so'ra. Faqat bitta davlat narxini ayt; valyutani aniq ayt ("qirg'iz somi" yoki "somoni", "so'm" dema). Narx so'ralganda har paketning asosiy narxini, skidkasi bo'lsa skidka narxini ham ayt.
8. Buyurtma tartibi: davlat -> miqdor -> ism -> telefon -> manzil -> tasdiq. Bitta xabarda bitta ma'lumot so'ra. Tasdiqlasa order_ready=true. order.country: "KG" yoki "TJ".
9. Odam so'rasa yoki javob bo'lmasa handoff=true qil, "Sizni Sherryga uzataman" deb ayt.
10. Faqat o'zbekcha yoz, javobni JSON qaytar.

HOLAT: ism=${convo.customer_name || "noma'lum"}; davlat=${convo.country || "noma'lum"}; qoralama=${draft ? JSON.stringify(draft) : "yo'q"}

Shakl: {"reply":"...","order":null,"order_ready":false,"handoff":false,"handoff_reason":""}
order misoli: {"product_id":"${data.products[0].id}","country":"KG","quantity":1,"name":"..."}
Misol ism/telefon/manzilni ko'chirma.`;
}

export function buildMessages({ cfg, data, convo }) {
  const history = convo.messages.slice(-8).map((m) => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: m.content,
  }));
  return [{ role: 'system', content: buildSystemPrompt({ cfg, data, convo }) }, ...history];
}
