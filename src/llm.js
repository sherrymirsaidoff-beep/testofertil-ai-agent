// Model bilan gaplashadigan qatlam. Provayder .env dagi LLM_PROVIDER orqali tanlanadi:
//   offline — modelsiz (offline-brain.js ishlatiladi)
//   ollama  — mahalliy bepul model (http://localhost:11434)
//   openai  — OpenAI-mos API (Groq, OpenRouter va boshqalar)

async function postJson(url, body, headers, timeoutMs) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${text.slice(0, 2000)}`);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('Javob JSON emas: ' + text.slice(0, 200));
  }
}

async function callOllama(cfg, messages) {
  const { url, model, timeoutMs } = cfg.ollama;
  const data = await postJson(
    `${url}/api/chat`,
    // num_ctx kichikroq: kam xotirali kompyuterlarda ham ishlashi uchun (4096 = ~3-4 ming so'z).
    { model, messages, stream: false, format: 'json', options: { temperature: 0.4, num_ctx: 4096 } },
    {},
    timeoutMs,
  );
  const content = data?.message?.content;
  if (!content) throw new Error('Ollama bo\'sh javob qaytardi');
  return content;
}

async function callOpenAI(cfg, messages) {
  const { baseUrl, apiKey, model, timeoutMs } = cfg.openai;
  if (!apiKey) throw new Error('OPENAI_API_KEY bo\'sh. .env faylida kalitni yozing.');
  const headers = { authorization: `Bearer ${apiKey}` };
  // max_tokens cheklangan: bepul limit (daqiqada token) behuda sarflanmasin.
  // 900: gpt-oss modeli fikrlashga ham token sarflaydi, 450 ba'zan yetmay qoladi.
  const body = { model, messages, temperature: 0.4, max_tokens: 900, response_format: { type: 'json_object' } };
  let lastErr = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const data = await postJson(`${baseUrl}/chat/completions`, body, headers, timeoutMs);
      const choice = data?.choices?.[0];
      const content = choice?.message?.content;
      if (!content) throw new Error('API bo\'sh javob qaytardi');
      // Token tugab, JSON o'rniga xato matni kelgan bo'lsa: offline javobga o'tamiz.
      if (choice?.finish_reason === 'length' || /max completion tokens|failed_generation|output_parse_failed/i.test(content)) {
        throw new Error('Model javobi tugallanmadi (token limiti)');
      }
      return content;
    } catch (err) {
      lastErr = err;
      const msg = String(err.message || '');
      // Bepul limit (HTTP 429) tugasa, ozgina kutib qayta urinamiz (jami ~10 soniyagacha).
      if (/HTTP 429/.test(msg) && attempt < 2) {
        const m = msg.match(/try again in ([\d.]+)s/i);
        const waitMs = Math.min(m ? Math.ceil(Number(m[1]) * 1000) : 2500, 6000);
        await new Promise((r) => setTimeout(r, waitMs));
        continue;
      }
      // Model JSON o'rniga oddiy matn yozib yuborsa: o'sha matnni javob sifatida qabul qilamiz.
      if (/json_validate_failed/.test(msg)) {
        const start = msg.indexOf('{');
        if (start !== -1) {
          try {
            const bodyErr = JSON.parse(msg.slice(start));
            const fg = bodyErr?.error?.failed_generation;
            if (typeof fg === 'string' && fg.trim() && !/max completion tokens|failed_generation|output_parse_failed/i.test(fg)) {
              return JSON.stringify({ reply: fg.trim() });
            }
          } catch { /* pastga o'tamiz */ }
        }
      }
      // Ba'zi bepul API'lar response_format ni qo'llamaydi: faqat shunday xatoda formatsiz qayta urinamiz.
      if (/HTTP 400|HTTP 422/.test(msg) && /response_format|json_object|json_schema/i.test(msg)) {
        const { response_format: _drop, ...plain } = body;
        const data = await postJson(`${baseUrl}/chat/completions`, plain, headers, timeoutMs);
        const content = data?.choices?.[0]?.message?.content;
        if (!content) throw new Error('API bo\'sh javob qaytardi');
        return content;
      }
      throw err;
    }
  }
  throw lastErr;
}

// Qaysi provayder haqiqatda ishlatilishini aytadi (offline bo'lsa null).
export function activeProvider(cfg, override) {
  const p = (override || cfg.llmProvider || 'offline').toLowerCase();
  if (p === 'ollama') return { name: 'ollama', model: cfg.ollama.model };
  if (p === 'openai') return { name: 'openai', model: cfg.openai.model };
  return null;
}

export async function callLLM(cfg, messages, override) {
  const p = activeProvider(cfg, override);
  if (!p) return null;
  if (p.name === 'ollama') return callOllama(cfg, messages);
  return callOpenAI(cfg, messages);
}
