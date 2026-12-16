import readline from 'node:readline';
import { getConfig } from './config.js';
import { handleMessage } from './agent.js';
import { resetConversation } from './memory.js';

// Terminalda sinash:  npm run chat
// Boshqa "mijoz" bilan sinash:  npm run chat -- +998901112233

const cfg = getConfig();
const phone = process.argv[2] || 'cli-mijoz-1';

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
let closed = false;
rl.on('close', () => { closed = true; console.log('\nXayr!'); process.exit(0); });

function ask(prompt) {
  return new Promise((resolve) => rl.question(prompt, resolve));
}

console.log('==============================================');
console.log(` ${cfg.agentName} bilan sinov suhbati (mijoz: ${phone})`);
console.log(' Yozib ko\'ring. Chiqish: /chiqish   Suhbatni tozalash: /reset');
console.log('==============================================');

while (!closed) {
  const text = (await ask('\nMijoz: ')).trim();
  if (!text || closed) continue;
  if (text === '/chiqish' || text === '/exit') {
    console.log('Xayr!');
    process.exit(0);
  }
  if (text === '/reset') {
    resetConversation(phone);
    console.log('Agent: Suhbat tarixi tozalandi.');
    continue;
  }
  try {
    const res = await handleMessage({ phone, text, source: 'cli' });
    console.log(`Agent: ${res.reply}`);
    const tags = [res.provider];
    if (res.handoff) tags.push('Sherryga uzatildi');
    if (res.order) tags.push(`buyurtma yozildi: ${res.order.order_id}`);
    if (process.env.CLI_DEBUG) console.log(`  [${tags.join(' | ')}]`);
  } catch (err) {
    console.log('Xatolik:', err.message);
  }
}
