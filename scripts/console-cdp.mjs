// [FORK] Inspeção local do ambiente de teste pela porta 9333, sem dependências externas.
import fs from 'node:fs/promises';
const port = Number(process.env.ORBITALS_CDP_PORT || 9333);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Porta local inválida.');
const targets = await (await fetch(`http://127.0.0.1:${port}/json`, { signal: AbortSignal.timeout(5000) })).json();
const target = targets.find(t => t.type === 'page' && /renderer\/index.html/.test(t.url)) || targets.find(t => t.type === 'page');
if (!target) throw new Error('A janela do app não está disponível.');
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let seq = 0;
const pending = new Map();
ws.onmessage = event => {
  const result = JSON.parse(event.data);
  if (pending.has(result.id)) { pending.get(result.id)(result); pending.delete(result.id); }
};
export async function send(method, params = {}) {
  const id = ++seq;
  const result = await new Promise(resolve => { pending.set(id, resolve); ws.send(JSON.stringify({ id, method, params })); });
  if (result.error) throw new Error(JSON.stringify(result.error));
  return result.result;
}
export async function evaluate(expression) {
  const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  return result.result?.value;
}
export const close = () => ws.close();
if (process.argv[2] === 'eval') {
  try { console.log(JSON.stringify(await evaluate(process.argv[3]), null, 2)); } finally { close(); }
} else if (process.argv[2] === 'shot') {
  try { const result = await send('Page.captureScreenshot', { format: 'png' }); await fs.writeFile(process.argv[3], Buffer.from(result.data, 'base64')); } finally { close(); }
}
