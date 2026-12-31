'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ollama = require('../../main/fork/ollama-ai');

function mkStreamResponse(lines, status = 200) {
  const payload = lines.map(l => (typeof l === 'string' ? l : JSON.stringify(l))).join('\n') + '\n';
  return {
    ok: status >= 200 && status < 300,
    status,
    async text() { return payload; },
    async json() { return JSON.parse(lines[0] || '{}'); },
    body: null
  };
}

test('ollama-ai: recomenda modelo certo pela VRAM e valida host local/remoto', () => {
  assert.equal(ollama.recommendCatalog(12288).recommended, 'gemma3:12b');
  assert.equal(ollama.recommendCatalog(8192).recommended, 'llama3.1:8b');
  assert.equal(ollama.recommendCatalog(4096).recommended, 'qwen2.5:3b');
  assert.equal(ollama.recommendCatalog(2048).recommended, 'qwen3:1.7b');

  assert.equal(ollama.isLocalHost('http://127.0.0.1:11434'), true);
  assert.equal(ollama.isLocalHost('http://localhost:11434'), true);
  assert.equal(ollama.isLocalHost('http://192.168.1.25:11434'), false);
  assert.equal(ollama.sanitizeHost('javascript:alert(1)'), ollama.DEFAULT_HOST);
});

test('ollama-ai: chat com contexto do jogo, streaming, histórico e guarda de VRAM ao abrir/fechar jogo', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-ollama-'));
  try {
    const calls = [];
    const chunks = [];
    const pulls = [];
    const fetchMock = async (url, opts = {}) => {
      const body = opts.body ? JSON.parse(opts.body) : null;
      calls.push({ url, body });
      if (url.endsWith('/api/tags')) {
        return { ok: true, status: 200, async json() { return { models: [{ name: 'gemma3:12b', size: 8100000000 }] }; } };
      }
      if (url.endsWith('/api/ps')) {
        return { ok: true, status: 200, async json() { return { models: [{ name: 'gemma3:12b', size: 8100000000, size_vram: 7800000000 }] }; } };
      }
      if (url.endsWith('/api/generate')) {
        return { ok: true, status: 200, async json() { return { done: true }; } };
      }
      if (url.endsWith('/api/pull')) {
        return mkStreamResponse([
          { status: 'downloading', digest: 'sha256:aaa', total: 1000, completed: 500 },
          { status: 'downloading', digest: 'sha256:aaa', total: 1000, completed: 1000 },
          { status: 'success' }
        ]);
      }
      if (url.endsWith('/api/chat')) {
        return mkStreamResponse([
          { message: { role: 'assistant', content: 'Use o escudo ' }, done: false },
          { message: { role: 'assistant', content: 'no ataque giratório.' }, done: true, eval_count: 14, eval_duration: 500000000 }
        ]);
      }
      return { ok: false, status: 404, async text() { return 'not found'; } };
    };

    const ai = ollama.createOllamaAssistant({
      dataDir: tmp,
      fetchImpl: fetchMock,
      getVramMb: async () => 12288,
      onChunk: c => chunks.push(c),
      onPullProgress: p => pulls.push(p)
    });

    const st = await ai.getStatus();
    assert.equal(st.online, true);
    assert.equal(st.activeModel, 'gemma3:12b');
    assert.equal(st.recommendedModel, 'gemma3:12b');
    assert.ok(st.loadedVramMb > 7000);

    // Pergunta durante um jogo: injeta contexto e pede keep_alive 1m
    const res = await ai.ask({
      prompt: 'Como venço o primeiro chefe?',
      context: { inGame: true, gameId: 'sw:metroid', gameTitle: 'Metroid Prime 4', platform: 'Nintendo Switch' }
    });
    assert.equal(res.ok, true);
    assert.equal(res.answer, 'Use o escudo no ataque giratório.');
    assert.ok(chunks.some(c => c.done && c.text === res.answer));
    const chatCall = calls.find(c => c.url.endsWith('/api/chat'));
    assert.equal(chatCall.body.keep_alive, '1m');
    assert.equal(chatCall.body.think, false);
    assert.match(chatCall.body.messages[0].content, /Metroid Prime 4/);

    // Guarda de VRAM: ao abrir jogo descarrega com keep_alive: 0; ao fechar restaura quando configurado
    await ai.saveConfig({ gameMemoryPolicy: 'unload_and_restore' });
    calls.length = 0;
    const gs = await ai.onGameStart();
    assert.deepEqual(gs.unloaded, ['gemma3:12b']);
    assert.equal(calls.find(c => c.url.endsWith('/api/generate')).body.keep_alive, 0);

    calls.length = 0;
    const ge = await ai.onGameEnd();
    assert.equal(ge.restored, true);
    assert.equal(calls.find(c => c.url.endsWith('/api/generate')).body.keep_alive, '5m');

    // Download de modelo via /api/pull
    const pr = await ai.pullModel('gemma3:4b');
    assert.equal(pr.ok, true);
    assert.equal(pulls.at(-1).percent, 100);
    // Histórico e limpeza de conversa
    assert.equal(ai.getHistory('game:sw:metroid').length, 2);
    assert.equal(ai.clearHistory('game:sw:metroid').ok, true);
    assert.deepEqual(ai.getHistory('game:sw:metroid'), []);
    ai.dispose();
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('ollama-ai UI: Guia e Desktop montam atalhos rápidos, enviam perguntas e expõem botão na barra lateral', async () => {
  const guideAiMod = require('../../renderer/fork/guide/ai-assistant');
  const asked = [];
  let unloaded = 0;
  const ctrl = guideAiMod.create({
    api: {
      aiStatus: async () => ({ online: true, activeModel: 'gemma3:12b', loadedVramMb: 6144 }),
      aiAsk: async o => { asked.push(o); return { ok: true, answer: 'Foque nos ataques carregados.' }; },
      aiClear: async () => ({ ok: true }),
      aiUnload: async () => { unloaded++; return { ok: true, unloaded: ['gemma3:12b'] }; }
    },
    getInfo: () => ({ inGame: true, gameId: 'sw:metroid', title: 'Metroid Prime 4', system: 'Nintendo Switch' })
  });

  await ctrl.load();
  const rows = [];
  const html = [];
  ctrl.rows({
    addRow: r => rows.push(r),
    addSep: () => {},
    addLabel: () => {},
    htmlParts: html,
    leaveSubView: () => {}
  });
  assert.ok(rows.some(r => r.id === 'ai-q-tip'));
  assert.ok(rows.some(r => r.id === 'ai-unload'));
  await rows.find(r => r.id === 'ai-q-tip').onChoose();
  assert.equal(asked.length, 1);
  assert.equal(asked[0].context.gameTitle, 'Metroid Prime 4');
  await rows.find(r => r.id === 'ai-unload').onChoose();
  assert.equal(unloaded, 1);

  const hub = fs.readFileSync(path.join(__dirname, '..', '..', 'renderer', 'fork', 'layouts', 'recomp-hub.js'), 'utf8');
  assert.ok(hub.includes("navBtn('ai', t('Assistente IA')"));
  assert.ok(hub.includes('ensureDesktopAi'));
});
