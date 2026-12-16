import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// .env faylini o'qib, process.env ga qo'shadi (mavjud qiymatlarni o'zgartirmaydi).
export function loadEnvFile(file = path.join(ROOT, '.env')) {
  if (!fs.existsSync(file)) return;
  const text = fs.readFileSync(file, 'utf8');
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadEnvFile();

function int(value, fallback) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

export function getConfig() {
  const dataDir = path.resolve(ROOT, process.env.DATA_DIR || './data');
  return {
    agentName: process.env.AGENT_NAME || 'Dilnoza',
    handoffContact: process.env.HANDOFF_CONTACT || 'Sherry Mirsaidoff',
    port: int(process.env.PORT, 3000),
    dataDir,
    llmProvider: (process.env.LLM_PROVIDER || 'offline').trim().toLowerCase(),
    ollama: {
      url: (process.env.OLLAMA_URL || 'http://localhost:11434').replace(/\/+$/, ''),
      model: process.env.OLLAMA_MODEL || 'qwen2.5:3b-instruct',
      timeoutMs: int(process.env.OLLAMA_TIMEOUT_MS, 120000),
    },
    openai: {
      baseUrl: (process.env.OPENAI_BASE_URL || 'https://api.groq.com/openai/v1').replace(/\/+$/, ''),
      apiKey: process.env.OPENAI_API_KEY || '',
      model: process.env.OPENAI_MODEL || 'llama-3.3-70b-versatile',
      timeoutMs: int(process.env.OPENAI_TIMEOUT_MS, 45000),
    },
    whatsapp: {
      token: process.env.WHATSAPP_TOKEN || '',
      phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
      verifyToken: process.env.WHATSAPP_VERIFY_TOKEN || '',
      appSecret: process.env.WHATSAPP_APP_SECRET || '',
      apiVersion: process.env.WA_API_VERSION || 'v21.0',
    },
    productsFile: path.join(ROOT, 'products.json'),
  };
}
