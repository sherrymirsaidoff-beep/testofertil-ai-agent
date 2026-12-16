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
    throw new Error(`HTTP ${res.status}: ${text.slice(0, 300)}`);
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
  const body = { model, messages, temperature: 0.4, response_format: { type: 'json_object' } };
  try {
    const data = await postJson(`${baseUrl}/chat/completions`, body, headers, timeoutMs);
    const content = data?.choices?.[0]?.message?.content;
    if (!content) throw new Error('API bo\'sh javob qaytardi');
    return content;
  } catch (err) {
    // Ba'zi bepul API'lar response_format ni qo'llamaydi: formatsiz qayta urinamiz.
    if (/HTTP 400|HTTP 422/.test(String(err.message))) {
      const { response_format: _drop, ...plain } = body;
      const data = await postJson(`${baseUrl}/chat/completions`, plain, headers, timeoutMs);
      const content = data?.choices?.[0]?.message?.content;
      if (!content) throw new Error('API bo\'sh javob qaytardi');
      return content;
    }
    throw err;
  }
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
