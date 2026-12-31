'use strict';
// [FORK] Assistente IA local (Ollama) dentro do Guia do Orbitals.
// Funciona tanto em jogo (dicas sem spoiler, conquistas, gráficos) quanto fora do jogo
// (recomendações da biblioteca), com atalhos de 1 clique pro controle e campo de pergunta livre.
(function (root) {
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function create({ api, getInfo = () => ({}), changed = () => {}, showToast = () => {} } = {}) {
    let status = null;
    let loading = false;
    let asking = false;
    let lastPrompt = '';
    let answer = '';
    let error = '';
    let activeReqId = '';
    let unsub = null;

    if (api && typeof api.onAiChunk === 'function') {
      unsub = api.onAiChunk(ch => {
        if (!ch || !activeReqId || ch.requestId !== activeReqId) return;
        if (typeof ch.text === 'string') answer = ch.text;
        if (ch.error) error = ch.error;
        if (ch.done) asking = false;
        changed();
      });
    }

    function currentContext() {
      const info = (typeof getInfo === 'function' ? getInfo() : {}) || {};
      if (info.inGame) {
        return {
          inGame: true,
          gameId: info.gameId || '',
          gameTitle: info.title || '',
          platform: info.system || '',
          emulator: info.emuName || ''
        };
      }
      return { inGame: false };
    }

    function scopeKey() {
      const info = (typeof getInfo === 'function' ? getInfo() : {}) || {};
      return info.inGame && (info.gameId || info.title) ? `game:${info.gameId || info.title}` : 'hub';
    }

    async function load() {
      if (!api || !api.aiStatus) return;
      loading = true;
      changed();
      try {
        status = await api.aiStatus();
      } catch {
        status = { online: false, error: 'Ollama indisponível' };
      } finally {
        loading = false;
        changed();
      }
    }

    async function send(prompt) {
      const p = String(prompt || '').trim();
      if (!p || asking || !api || !api.aiAsk) return;
      lastPrompt = p;
      answer = '';
      error = '';
      asking = true;
      activeReqId = `g-${Date.now()}`;
      changed();
      try {
        const res = await api.aiAsk({
          prompt: p,
          context: currentContext(),
          scopeKey: scopeKey(),
          requestId: activeReqId
        });
        if (res && res.ok) {
          answer = res.answer || answer;
        } else {
          error = (res && res.error) || 'Não foi possível obter resposta do Ollama.';
        }
      } catch (e) {
        error = String((e && e.message) || 'Falha ao falar com o Ollama.').replace(/^Error:\s*/, '');
      } finally {
        asking = false;
        changed();
        load();
      }
    }

    async function clear() {
      answer = '';
      lastPrompt = '';
      error = '';
      if (api && api.aiClear) {
        try { await api.aiClear(scopeKey()); } catch {}
      }
      showToast('Conversa limpa');
      changed();
    }

    async function unload() {
      if (!api || !api.aiUnload) return;
      try {
        const r = await api.aiUnload('');
        showToast(r && r.unloaded && r.unloaded.length ? 'VRAM da IA liberada' : 'Nenhum modelo carregado na GPU');
      } catch {
        showToast('Não foi possível liberar a VRAM');
      }
      load();
    }

    function title() {
      if (!status) return { title: 'Assistente IA', sub: 'Ollama local' };
      if (!status.online) return { title: 'Assistente IA', sub: 'Ollama offline' };
      const vram = status.loadedVramMb ? ` · ${(status.loadedVramMb / 1024).toFixed(1)} GB VRAM` : '';
      return { title: 'Assistente IA', sub: (status.activeModel || 'Sem modelo') + vram };
    }

    function quickPrompts() {
      const info = (typeof getInfo === 'function' ? getInfo() : {}) || {};
      if (info.inGame) {
        const nome = info.title || 'este jogo';
        return [
          { id: 'ai-q-tip', label: 'Dica rápida sem spoiler', sub: `Ajuda prática em ${nome}`, prompt: `Me dê 3 dicas práticas e sem spoilers para jogar melhor ${nome}.` },
          { id: 'ai-q-ach', label: 'Como pegar conquistas', sub: 'Foco nas pendentes deste jogo', prompt: `Quais conquistas de ${nome} valem a pena buscar primeiro e qual a melhor estratégia sem spoilers?` },
          { id: 'ai-q-gfx', label: 'Dicas de desempenho / gráficos', sub: 'Fluidez e estabilidade', prompt: `Quais ajustes gráficos ou de emulação costumam melhorar mais o FPS e estabilidade em ${nome}?` }
        ];
      }
      return [
        { id: 'ai-q-play', label: 'O que jogar agora?', sub: 'Sugestões da sua biblioteca', prompt: 'Olhando os jogos da minha biblioteca, sugira 3 ótimas opções para jogar agora e diga em 1 linha por quê.' },
        { id: 'ai-q-short', label: 'Jogo curto (até 30 min)', sub: 'Partida rápida', prompt: 'Da minha biblioteca, indique 3 jogos ideais para uma sessão rápida de até 30 minutos.' }
      ];
    }

    function rows({ addRow, addSep, addLabel, htmlParts, leaveSubView }) {
      addRow({ id: 'ai-back', icon: 'back', label: 'Voltar', style: 'boxed', onChoose: () => leaveSubView() });

      const online = !!(status && status.online);
      const model = (status && status.activeModel) || '';
      const vramTxt = status && status.loadedVramMb ? `${(status.loadedVramMb / 1024).toFixed(1)} GB na GPU` : 'GPU livre';
      htmlParts.push(`
        <div class="g-ai-status${online ? ' is-on' : ''}">
          <span class="g-ai-dot"></span>
          <div class="g-ai-status-copy">
            <strong>${loading && !status ? 'Verificando Ollama…' : (online ? (model ? `Ollama pronto · ${esc(model)}` : 'Ollama conectado (baixe um modelo no Desktop)') : 'Ollama não detectado')}</strong>
            <span>${online ? esc(vramTxt) : 'Abra o Ollama neste PC (localhost:11434) para conversar offline.'}</span>
          </div>
        </div>
      `);

      htmlParts.push(`
        <form class="g-ai-form" id="guideAiForm">
          <input type="text" class="g-ai-input" id="guideAiInput" placeholder="Pergunte sobre o jogo ou sua biblioteca…" autocomplete="off" ${asking ? 'disabled' : ''}>
          <button type="submit" class="g-ai-send" ${asking ? 'disabled' : ''}>${asking ? '…' : 'Enviar'}</button>
        </form>
      `);

      if (asking || answer || error) {
        htmlParts.push(`
          <div class="g-ai-reply${error ? ' is-err' : ''}">
            ${lastPrompt ? `<div class="g-ai-q">${esc(lastPrompt)}</div>` : ''}
            <div class="g-ai-a">${error ? esc(error) : (answer ? esc(answer) : 'Pensando localmente…')}</div>
          </div>
        `);
      }

      addLabel('Atalhos rápidos');
      for (const q of quickPrompts()) {
        addRow({
          id: q.id,
          icon: 'note',
          label: q.label,
          sub: q.sub,
          style: 'boxed',
          onChoose: () => send(q.prompt)
        });
      }

      addSep();
      addRow({ id: 'ai-refresh', icon: 'sync', label: 'Atualizar conexão', sub: online ? 'Conferir modelos e VRAM' : 'Tentar conectar ao Ollama', onChoose: () => load() });
      if (online && status && status.loadedVramMb > 0) {
        addRow({ id: 'ai-unload', icon: 'power', label: 'Liberar VRAM agora', sub: `Descarrega ${model || 'modelo'} da placa de vídeo`, onChoose: () => unload() });
      }
      if (answer || lastPrompt) {
        addRow({ id: 'ai-clear', icon: 'quitapp', label: 'Limpar conversa', sub: 'Começar assunto novo', onChoose: () => clear() });
      }
    }

    function bind(container) {
      if (!container) return;
      const form = container.querySelector('#guideAiForm');
      const input = container.querySelector('#guideAiInput');
      if (form && input) {
        form.addEventListener('submit', ev => {
          ev.preventDefault();
          const val = (input.value || '').trim();
          if (!val) return;
          input.value = '';
          send(val);
        });
      }
    }

    function dispose() {
      if (unsub) { try { unsub(); } catch {} unsub = null; }
    }

    return { load, send, clear, unload, title, rows, bind, dispose };
  }

  const mod = { create };
  if (typeof module !== 'undefined' && module.exports) module.exports = mod;
  else root.FORK_GUIDE_AI = mod;
})(typeof window !== 'undefined' ? window : globalThis);
