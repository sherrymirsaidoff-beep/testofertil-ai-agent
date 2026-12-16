# WhatsApp sotuv agenti (o'zbek tilida, bepul)

Bu loyiha WhatsApp'ga yozgan mijozlarga **o'zbek tilida** javob beradigan agent yasaydi.
Agent mijoz bilan tanishadi, savollariga javob beradi, e'tirozga muloyim javob beradi,
buyurtma uchun ma'lumot yig'adi va buyurtmani faylga yozadi. Kerak bo'lsa, mijozni
**Sherryga** o'tkazadi va buni mijozga aytadi.

Hamma narsa bepul ishlaydi:

- AI uchun **bepul** variantlar: modelsiz offline rejim, kompyuterdagi Ollama modeli yoki bepul tarifli API.
- WhatsApp uchun **Meta Cloud API** (rasmiy, bepul boshlang'ich limit bilan).
- sinash uchun **brauzer sahifasi** va **terminal** rejimi (bularga WhatsApp ham, pul ham kerak emas).

---

## 1. Nima nima qiladi (fayllar)

| Fayl | Vazifasi |
|---|---|
| `products.json` | **Sizning mahsulot ma'lumotingiz**: nomi, tarkibi, narxi, yetkazib berish, to'lov. Buni tahrirlaysiz. |
| `.env` | Maxfiy sozlamalar: AI turi, kalitlar, WhatsApp kalitlari. Siz yaratasiz (`.env.example` dan nusxa). |
| `src/server.js` | Veb-sahifa va WhatsApp webhook (Meta xabar yuboradigan manzil) ni ishga tushiradi. |
| `src/agent.js` | Agentning asosiy qismi: suhbatni boshqaradi, buyurtmani tekshiradi va yozadi. |
| `src/offline-brain.js` | Modelsiz rejim: kalit bo'lmasa ham agent ishlaydi (narx, tarkib, e'tiroz, buyurtma). |
| `src/llm.js`, `src/prompt.js` | AI modeliga ulanish. Modelni `.env` orqali almashtirish mumkin. |
| `src/orders.js` | Buyurtmalarni `data/orders.csv` (jadval) va `data/orders.jsonl` ga yozadi. |
| `src/memory.js` | Har bir mijoz suhbatini raqami bo'yicha eslab qoladi: `data/conversations.json`. |
| `src/guard.js` | Xavfsizlik filtri: "davolaydi", "100% kafolat" kabi taqiqlangan gaplarni bloklaydi. |
| `src/whatsapp.js` | WhatsApp'ga javob yuborish va Meta imzosini tekshirish. |
| `src/cli.js` | Terminalda yozib sinash. |
| `test/scenarios.js` | Mijoz rolida suhbat ssenariylari va tekshiruvlar. |
| `public/index.html` | Brauzerda sinash sahifasi (chat). |
| `data/` | Ish vaqtida yaratiladi: suhbatlar, buyurtmalar, Sherryga o'tkazilganlar. |

---

## 2. O'rnatish (kompyuterda)

1. **Node.js** o'rnatiladi: [nodejs.org](https://nodejs.org) saytidan "LTS" versiyani yuklab oling va o'rnating.
2. Buyruq oynasini oching (Windows: "cmd" yoki "PowerShell"; Mac: "Terminal") va loyiha papkasiga kiring:

   ```bash
   cd loyiha-papkasi
   node -v
   ```

   `v18` yoki undan katta raqam chiqishi kerak.
3. Bu loyihaga qo'shimcha paket kerak emas (`npm install` shart emas).
4. `.env` faylini yarating:

   ```bash
   cp .env.example .env
   ```

   Windows'da: `copy .env.example .env`
   Fayl nomi aynan `.env` bo'lsin (nuqta bilan boshlanadi, `.env.txt` emas).

5. Ishga tushiring:

   ```bash
   npm start
   ```

6. Brauzerda oching: **http://localhost:3000**
   Shu sahifada xabar yozib agentni sinab ko'rasiz. "Buyurtmalar" tugmasi buyurtmalar jadvalini ko'rsatadi.

Boshqa foydali buyruqlar:

```bash
npm test        # mijoz rolida ssenariylarni avtomatik sinaydi
npm run chat    # terminalda yozib sinash (/reset — suhbatni tozalash)
npm start       # veb-sahifa + WhatsApp webhook
```

> `npm test` buyurtmalarni alohida `data-test/` papkasiga yozadi, asosiy `data/` ga tegmaydi.

---

## 3. Mahsulot ma'lumotini kiritish (`products.json`)

`products.json` ni Notepad yoki VS Code bilan oching. Hozir u yerda **TestoFertil Plus** ma'lumotlari bor.
Har bir maydonni o'z mahsulotingiz bilan almashtiring:

| Maydon | Ma'nosi |
|---|---|
| `countries` | Davlatlar va har biri uchun narxlar: `code`, `name`, `currency`, `currency_name`, `packages` |
| `name` | Mahsulot nomi |
| `summary` | Qisqa ta'rif (nima uchun mo'ljallangan) |
| `composition` | Tarkibi |
| `package_contents` | Qutida nima bor (flakonlar, kapsulalar soni) |
| `usage` | Qanday ishlatiladi |
| `unit` | Bir dona nima (masalan `1 quti (2 flakon, 120 kapsula), 1 oyga yetadi`) |
| `delivery` | Qayerga va necha kunda yetkaziladi |
| `delivery_cost` | Yetkazib berish narxi yoki sharti |
| `payment` | To'lov usullari |
| `warnings` | Ogohlantirish (dori emas va h.k.) |

Qo'shimcha mahsulot qo'shmoqchi bo'lsangiz, `products` ro'yxatiga vergul qo'yib yangi blok qo'shing.
`faq` bo'limiga ko'p beriladigan savol-javoblarni yozishingiz mumkin.

**Muhim qoidalar:**

- Tibbiy va'da yozmang: "kasallikni davolaydi", "5 kunda natija", "100% kafolat", "yon ta'siri yo'q" — bularni agent aytmaydi ham, filtr ham bloklaydi.
- Bilmagan narsangizni yozmang. Agent bazada yo'q narsani o'ylab topmaydi, Sherryga o'tkazadi.
- Fayl JSON formatida bo'lsin: qo'shtirnoq `"..."`, oxirgi maydondan keyin vergul bo'lmasin.
- Tahrirlagandan keyin `npm test` ni ishga tushiring: xato bo'lsa, qaysi joyda xato borligini aytadi.
- Agent faylni har javobda qayta o'qiydi: o'zgartirish uchun dasturni to'xtatish shart emas.

**Hozirgi ma'lumotlar haqida:** `products.json` da TestoFertil Plus ning haqiqiy ma'lumotlari bor. Narxlar ikki davlat uchun alohida: Qirg'iziston (KGS — qirg'iz somi) va Tojikiston (TJS — somoni), har birida 1/2/3/4 oylik paketlar va skidka narxlari bor. Qadoq (1 qutida 2 flakon, har birida 60 kapsula, jami 120 kapsula) va ishlatish usuli (kuniga 4 kapsula) ham yozilgan. Agent mijoz davlatini so'raydi va faqat shu davlat narxini aytadi; davlat suhbatda eslab qolinadi. Tarkib ro'yxati, yetkazib berish va to'lov ma'lumotlari kelganda shu faylni tahrirlang.

---

## 4. AI modelini tanlash (`.env` fayli)

`.env` ichida `LLM_PROVIDER` qatorini o'zgartirasiz:

### a) `LLM_PROVIDER=offline` — eng oson, pulsiz, internet ham kerak emas

Agent tayyor qoidalar bilan ishlaydi: salomlashadi, narx/tarkib/yetkazib berishni aytadi,
e'tirozga javob beradi, buyurtma yig'adi, tushunmagan savolni Sherryga o'tkazadi.
Darhol ishlaydi. Kamchiligi: navbatdagi savollarga erkin suhbatlasha olmaydi.

### b) `LLM_PROVIDER=openai` — bepul tarifli tashqi API (Groq, OpenRouter va boshqalar) — **aqlli suhbat uchun tavsiya**

Bu "OpenAI-mos" API'lar. Ro'yxatdan o'tish bepul va bepul limit beriladi (limitlar o'zgaradi, saytda tekshiring).
Internet kerak, lekin kompyuter kuchsiz bo'lsa ham yaxshi va tez o'zbekcha javob beradi.

**Groq misoli (eng oson):**

1. [console.groq.com](https://console.groq.com) da bepul ro'yxatdan o'ting va API kalit (API key) oling.
2. `.env` faylida:

   ```
   LLM_PROVIDER=openai
   OPENAI_BASE_URL=https://api.groq.com/openai/v1
   OPENAI_API_KEY=sizning_kalitingiz
   OPENAI_MODEL=openai/gpt-oss-120b
   ```

3. `npm start` ni qayta ishga tushiring. Sarlavhada "AI: openai" yoziladi.

> **Muhim:** Groq'ning bepul tarifida model nomi va limitlar o'zgarib turadi. Hozir ishlaydigan model — `openai/gpt-oss-120b`. Model topilmasa, Groq saytidagi "Models" ro'yxatidan boshqa model nomini olib, `OPENAI_MODEL` ga yozing. Bepul limit (daqiqada ~8000 token) tugasa, agent xato bermaydi — avtomatik offline javobga o'tadi.

**OpenRouter misoli:** [openrouter.ai](https://openrouter.ai) da kalit oling, model nomiga `:free` qo'yilgan bepul modelni yozing:

```
LLM_PROVIDER=openai
OPENAI_BASE_URL=https://openrouter.ai/api/v1
OPENAI_API_KEY=sizning_kalitingiz
OPENAI_MODEL=meta-llama/llama-3.3-70b-instruct:free
```

### c) `LLM_PROVIDER=ollama` — bepul, kompyuterda ishlaydigan AI (internetsiz)

Kompyuteringiz yetarli kuchli bo'lsa (kamida 8 GB operativ xotira), aqlli va butunlay bepul model ishlatadi.

1. [ollama.com](https://ollama.com) dan Ollama'ni yuklab o'rnating.
2. Terminalda modelni yuklab oling:

   ```bash
   ollama pull qwen2.5:7b-instruct
   ```

   O'zbekcha uchun 7b model yaxshiroq. Kompyuter kuchsizroq bo'lsa: `ollama pull qwen2.5:3b-instruct` (tezroq, lekin o'zbekchasi zaifroq bo'lishi mumkin).
3. `.env` faylida:

   ```
   LLM_PROVIDER=ollama
   OLLAMA_MODEL=qwen2.5:7b-instruct
   ```

4. `npm start` ni qayta ishga tushiring. Sarlavhada "AI: ollama" yoziladi.

Ollama kompyuterda ishlaydi, shuning uchun pul va internet talab qilmaydi (modelni yuklab olish uchun bir marta internet kerak).
Birinchi javob sekinroq bo'ladi (model xotiraga yuklanadi).

**Xato bo'lsa nima bo'ladi?** Model javob bera olmasa (internet uzildi, limit tugadi, model topilmadi), agent xato yozmaydi — avtomatik **offline** javobga o'tadi va ishlashda davom etadi. Terminalda sababi ko'rinadi.

> Modelni almashtirish uchun faqat `.env` dagi 2-3 qatorni o'zgartirasiz. Kodga tegish shart emas.

**Qaysi birini tanlash kerak?**
- Birinchi kunda: `offline` — hamma narsa darhol ishlaydi, internet kerak emas.
- Aqlli va tabiiy suhbat uchun: `openai` + Groq bepul kaliti (bepul, tez, o'zbekchasi yaxshi).
- Internet va tashqi xizmat kerak bo'lmasa: `ollama` (8 GB+ xotira va kuchli kompyuter bilan).
- To'lovli API ishlatilmaydi: bu loyihada faqat bepul variantlar bor.

---

## 5. WhatsApp'ga ulash (Meta Cloud API) — qadam-baqadam

Rasmiy yo'l. Meta bepul test raqamini beradi: sinov uchun pul to'lamaysiz.
Cheklov: test raqamiga faqat siz qo'shgan telefon raqamlar yozishi mumkin. O'z biznes raqamingizni ulash ham bepul, lekin Meta tekshiruvidan o'tadi.

1. **Meta developer akkaunt oching:** [developers.facebook.com](https://developers.facebook.com) → "My Apps" → "Create App".
   Ilova turi: **Business**. Ismni o'zingizcha yozing (masalan, "TestoFertil sotuv").
2. Ilova ichida **WhatsApp → Set up** ni bosing. Meta sizga bepul **test raqami** va vaqtinchalik kalit beradi.
3. **API Setup** sahifasidan quyidagilarni yozib oling:
   - **Temporary access token** (vaqtinchalik kalit, 24 soat ishlaydi)
   - **Phone number ID** (test raqamining raqami)
4. **Test raqami kimlarga yozishi mumkin:** "To" bo'limida o'z telefon raqamingizni qo'shing va SMS/kod bilan tasdiqlang.
5. **`.env` faylini to'ldiring:**

   ```
   WHATSAPP_TOKEN=vaqtinchalik_kalit
   WHATSAPP_PHONE_NUMBER_ID=phone_number_id
   WHATSAPP_VERIFY_TOKEN=testofertil-verify-2026
   WHATSAPP_APP_SECRET=ilovangizning_app_secret_i
   ```

   `WHATSAPP_VERIFY_TOKEN` — o'zingiz o'ylab topgan so'z. Meta sahifasida ham aynan shuni yozasiz.
   `App Secret` ni ilovangiz sozlamalarida (App settings → Basic) topasiz. Hozircha bo'sh qoldirsangiz ham sinov ishlaydi (keyin to'ldirish tavsiya etiladi).
6. **Kompyuteringizni internetdan ko'rinadigan qiling.** Meta xabarni sizning manzilingizga yuborishi uchun manzil `https://` bo'lishi kerak.
   Bepul usul — **Cloudflare Tunnel**:

   ```bash
   cloudflared tunnel --url http://localhost:3000
   ```

   Bu buyruq `https://random-so'z.trycloudflare.com` kabi manzil beradi. Shu manzilni nusxalab oling.
   (Bepul `ngrok` ham bor: [ngrok.com](https://ngrok.com), `ngrok http 3000`.)
   Kompyuter o'chsa yoki tunnel to'xtasa, agent xabar olmaydi.
7. **Meta sahifasida webhook ulang:** Ilovangiz → **WhatsApp → Configuration → Webhook → Edit**:
   - Callback URL: `https://sizning-manzilingiz.trycloudflare.com/webhook`
   - Verify token: `.env` dagi `WHATSAPP_VERIFY_TOKEN` bilan bir xil so'z.
   - **Verify and save** ni bosing. Xato bo'lsa, `npm start` ishlayaptimi va manzil to'g'rimi — tekshiring.
8. Webhook ostida **messages** bo'limini **Subscribe** qiling (aks holda xabarlar kelmaydi).
9. Endi o'z telefoningizdan test raqamiga WhatsApp'da xabar yozing: "Salom".
   Agent javob beradi. Buyurtma yozilsa, `data/orders.csv` fayliga tushadi.
10. Keyinchalik 24 soatlik kalit o'rniga doimiy kalit olasiz (Meta Business Settings → System Users) va o'z biznes raqamingizni ulaysiz.

**Foydali maslahatlar:**

- **Bepul va osonroq yo'l:** WhatsApp'ni ulamasdan avval brauzer sahifasida (`http://localhost:3000`) va `npm test` bilan sinab ko'ring. Bu bepul va darhol ishlaydi. Keyin Cloud API test raqamini ulaysiz.
- **Rasmiy bo'lmagan yo'llardan foydalanmang.** Masalan, `whatsapp-web.js`, `Baileys` kabi kutubxonalar shaxsiy WhatsApp hisobingizga "bot" bo'lib kiradi. Meta bunday usullarni taqiqlaydi va **telefon raqamingizni bloklashi mumkin**. Ular bepul va oson ko'rinadi, lekin mijozlaringiz va biznesingiz uchun xavfli.

---

## 5b. Onlayn joylashtirish (GitHub + Render, bepul)

Kod GitHub'da saqlanadi: `https://github.com/sherrymirsaidoff-beep/testofertil-ai-agent` (private repo).
Shu repo orqali agentni bepul onlayn serverga qo'yish mumkin:

1. AI kaliti: [console.groq.com/keys](https://console.groq.com/keys) da bepul hisob ochib, API key oling.
2. [render.com](https://render.com) da GitHub bilan bepul ro'yxatdan o'ting.
3. **New → Blueprint** ni bosing, `testofertil-ai-agent` reposini tanlang. Render `render.yaml` faylini o'zi o'qiydi.
4. `OPENAI_API_KEY` maydoniga Groq kalitini yozing. Qolgan maydonlarni keyinroq (WhatsApp ulanganda) to'ldirasiz.
5. **Apply** ni bosing. Bir necha daqiqadan keyin `https://...onrender.com` manzili beriladi. Shu manzilni brauzerda ochib sinang.
6. WhatsApp webhook uchun Callback URL: `https://...onrender.com/webhook`.

**Bilib qo'yish kerak:**
- Render'ning bepul serveri 15 daqiqa xabar bo'lmasa uxlab qoladi. Keyingi xabar kelganda uyg'onishi 30-60 soniya olishi mumkin.
- Bepul serverda disk vaqtinchalik: qayta ishga tushganda `data/` papkasi (buyurtmalar) tozalanishi mumkin. Muhim buyurtmalarni `data/orders.csv` dan vaqti-vaqti bilan yuklab oling yoki keyinchalik doimiy diskli tarifga o'ting.

---

## 6. Android telefonda (Termux) — qisqa qo'llanma

Termux telefonda terminal ochib beradigan bepul dastur. Kichik sinov va offline rejim uchun mos.
Doimiy WhatsApp agent uchun kompyuter (yoki server) afzalroq: telefon doim yoniq va internetda turishi kerak, webhook uchun esa HTTPS manzil kerak bo'ladi.

1. **Termux** ni F-Droid'dan o'rnating (Play Store'dagi eski versiya ishlamaydi): [f-droid.org/packages/com.termux](https://f-droid.org/packages/com.termux).
2. Termux'ni oching va yozing:

   ```bash
   pkg update && pkg upgrade -y
   pkg install nodejs -y
   node -v
   ```

3. Loyiha fayllarini telefonga ko'chiring (masalan, `Download` papkasiga zip faylni yuklab, `unzip` bilan oching yoki `pkg install unzip`).
4. Loyiha papkasiga kiring va `.env` yaratib tahrirlang:

   ```bash
   cd ~/storage/downloads/loyiha-papkasi
   cp .env.example .env
   nano .env
   ```

   Saqlash: `Ctrl + O`, keyin `Enter`. Chiqish: `Ctrl + X`.
5. Sinang va ishga tushiring:

   ```bash
   npm test
   npm start
   ```

   Brauzerda ochish: `http://localhost:3000`
   Terminalda yozib sinash: `npm run chat`
6. Telefon o'chib qolmasligi uchun: `termux-wake-lock`.

**Telefonda AI haqida:** Ollama Termux'da juda og'ir, tavsiya etilmaydi.
Telefonda `LLM_PROVIDER=offline` yoki bepul API (`LLM_PROVIDER=openai`, Groq kaliti) ishlating.
WhatsApp webhook uchun esa kompyuter yoki serverda ishlatish osonroq.

---

## 7. Buyurtmalar va suhbatlar qayerda saqlanadi

| Fayl | Ichida nima |
|---|---|
| `data/orders.csv` | Buyurtmalar jadvali. Excel yoki Google Sheets'da ochiladi (Google Sheets: File → Import → Upload). |
| `data/orders.jsonl` | Xuddi shu buyurtmalar, dastur o'qiydigan ko'rinishda. |
| `data/conversations.json` | Har bir mijozning raqami bo'yicha suhbat tarixi va buyurtma qoralamasi. |
| `data/handoffs.jsonl` | Sherryga o'tkazilgan mijozlar ro'yxati (sababi bilan). |

Buyurtma faqat mijoz **tasdiqlaganda** va miqdor, ism, telefon, manzil to'liq bo'lganda yoziladi.
Har bir buyurtmaga `ORD-YYYYMMDD-0001` kabi raqam beriladi.

**Sherryga maslahat:** `data/handoffs.jsonl` faylini kuniga bir marta ochib ko'ring — u yerda sizga o'tkazilgan mijozlar turadi.

---

## 8. Ko'p uchraydigan muammolar

| Muammo | Yechim |
|---|---|
| `products.json` xatosi | Faylda vergul yoki qo'shtirnoq xato. `npm test` qaysi joyda xato borligini ko'rsatadi. JSON tekshirgichga ham qo'yib ko'ring: jsonlint.com |
| Port band | `.env` da `PORT=3001` qilib o'zgartiring va brauzerda `http://localhost:3001` oching. |
| API xatosi | Terminalda xato chiqadi, agent offline javobga o'tadi. Kalit va model nomini tekshiring. |
| Webhook "Verify" bo'lmayapti | `npm start` ishlayaptimi, tunnel manzili to'g'rimi, `.env` dagi `WHATSAPP_VERIFY_TOKEN` Meta'dagi bilan bir xilmi — tekshiring. |
| WhatsApp'da javob kelmayapti | Meta'da **messages** obunasini yoqqanmisiz? 24 soatlik token muddati tugamaganmi? Terminal logini ko'ring. |
| Model sekin javob beradi yoki xato beradi | `openai` (Groq) rejimiga o'ting yoki `offline` da qoldiring. Ollama uchun kichikroq model (`qwen2.5:3b-instruct`) ishlating, `OLLAMA_TIMEOUT_MS` ni oshiring. |

---

## 9. Sherrydan kerak bo'ladigan ma'lumotlar

1. Nima sotiladi: mahsulot(lar) nomi va qisqa ta'rifi.
2. Tarkibi (qutidagi yorliqdan).
3. Narxi (qaysi valyutada) va paketlar (masalan, 1 oylik, 2 oylik).
4. Bitta qadoqda nechta kapsula/tabletka borligi va qanday ishlatiladi (yorliqdagi ko'rsatma).
5. Yetkazib berish: qayerga, necha kunda, bepulmi yoki pullikmi.
6. To'lov usullari: naqd, karta, oldindan to'lov va hokazo.
7. Agentning ismini nima qilamiz (hozircha "Dilnoza") va Sherry bilan qaysi raqamda bog'lanish kerak.
8. Meta Business akkaunti uchun biznes nomi, telefon raqami va (keyinroq) biznes raqami.
