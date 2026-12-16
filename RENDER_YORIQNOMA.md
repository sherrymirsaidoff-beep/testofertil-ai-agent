# Render'ga bepul joylashtirish — qadam-baqadam

Bu yo'riqnoma Sherry uchun. Kod tayyor: `render.yaml` fayli Render'ga kerakli sozlamalarni beradi.
Render'ga pul to'lamaysiz (Free tarif). Faqat Groq kaliti va GitHub akkaunti kerak.

## 1. Kerakli narsalar

1. **Groq API kaliti** (`gsk_...`). Agar yo'q bo'lsa:
   - [console.groq.com/keys](https://console.groq.com/keys) sahifasini oching.
   - Bepul hisob oching (Google yoki email bilan).
   - **Create API Key** ni bosing, nomini yozing (masalan `testofertil`) va kalitni nusxalab oling.
   - Kalitni kompyuterdagi `.env` faylidagi `OPENAI_API_KEY=` qatoriga ham qo'yish mumkin.
2. **Render akkaunti.** [render.com](https://render.com) da **Get Started** → **GitHub** bilan kiring.
   GitHub akkaunti: `sherrymirsaidoff-beep`.

## 2. Render'ga joylashtirish

1. Render bosh sahifasida **New** → **Blueprint** ni bosing.
2. Agar repo ko'rinmasa: **Configure account** → GitHub ruxsatida `testofertil-ai-agent` repo'sini yoqing.
3. Ro'yxatdan **testofertil-ai-agent** ni tanlang → **Connect**.
4. Render `render.yaml` ni o'qib, quyidagilarni ko'rsatadi:
   - Name: `testofertil-ai-agent`
   - Instance Type: `Free`
   - `OPENAI_API_KEY` — qiymat so'raydi
   - `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET` — hozir bo'sh qoldiring
5. **OPENAI_API_KEY** maydoniga Groq kalitini qo'ying.
6. **Apply** (yoki **Create Web Service**) ni bosing.
7. 2-5 daqiqa kuting. **Deploy live** yozuvi chiqishi kerak.
8. Tepada manzil paydo bo'ladi, masalan: `https://testofertil-ai-agent.onrender.com`.
9. Manzilni brauzerda oching — chat sahifasi chiqadi.
10. Tekshirish: manzil oxiriga `/api/health` qo'shing:
    `https://testofertil-ai-agent.onrender.com/api/health`
    Natijada `"ok":true` va `"provider":"openai"` chiqishi kerak.
11. Chat sahifasida "Tarkibi qanday?" deb yozib sinang.

## 3. WhatsApp'ni ulash (keyinroq)

1. Render'da servis sahifasida **Environment** → **Environment Variables** ni oching.
2. Quyidagilarni Meta developer sahifasidagi qiymatlar bilan to'ldiring:
   - `WHATSAPP_TOKEN` — Meta'dagi access token
   - `WHATSAPP_PHONE_NUMBER_ID` — telefon raqamining ID si
   - `WHATSAPP_APP_SECRET` — ilovaning App Secret i (bo'sh qoldirsangiz ham sinov ishlaydi)
3. **Save Changes** ni bosing. Render servisni o'zi qayta ishga tushiradi.
4. `WHATSAPP_VERIFY_TOKEN` o'zgartirilmaydi: u `testofertil-verify-2026` bo'lib qoladi.
5. Meta sahifasida webhook:
   - Callback URL: `https://testofertil-ai-agent.onrender.com/webhook`
   - Verify token: `testofertil-verify-2026`
6. Webhook ostida **messages** obunasini yoqing.
7. O'z telefoningizdan test raqamiga "Salom" deb yozing.

## 4. Bilib qo'yish kerak

- **Uxlab qolish:** bepul server 15 daqiqa xabar olmasa uxlab qoladi. Keyingi birinchi xabar
  uyg'onishi uchun 30-60 soniya kutadi. Keyingi javoblar tez bo'ladi.
- **Buyurtmalar:** bepul serverda `data/` papkasi qayta ishga tushganda tozalanishi mumkin.
  Buyurtmalarni vaqti-vaqti bilan yuklab oling. Doimiy saqlash kerak bo'lsa, keyinroq pullik disk qo'shiladi.
- **Kod yangilansa:** GitHub'ning `main` branchiga commit tushganda Render avtomatik yangilaydi.
- **Xato bo'lsa:** Render servis sahifasida **Logs** bo'limini ochib, oxirgi qatorlarni ko'ring.
- **Kalitlar:** Groq kaliti va Meta kalitlari GitHub'ga yozilmaydi. Ular faqat Render'dagi
  Environment bo'limida va kompyuterdagi `.env` faylida turadi.
