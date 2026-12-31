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
    let starting = false;
    let listening = false;
    let speaking = false;
    let lastPrompt = '';
    let answer = '';
    let executedActions = [];
    let error = '';
    let activeReqId = '';
    let unsub = null;
    let activeRec = null;

    function hasTts() {
      return !!(root.speechSynthesis && typeof root.SpeechSynthesisUtterance === 'function');
    }

    function stopSpeak() {
      if (hasTts()) {
        try { root.speechSynthesis.cancel(); } catch {}
      }
      if (speaking) {
        speaking = false;
        changed();
      }
    }

    function speak(text) {
      if (!hasTts()) return;
      const clean = String(text || '').replace(/```[\s\S]*?```/g, ' ').replace(/[*_`#>~]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 900);
      if (!clean) return;
      if (speaking) {
        stopSpeak();
        return;
      }
      try {
        root.speechSynthesis.cancel();
        const utt = new root.SpeechSynthesisUtterance(clean);
        const voices = root.speechSynthesis.getVoices ? root.speechSynthesis.getVoices() : [];
        const pt = voices.find(v => /pt[-_]?br/i.test(v.lang)) || voices.find(v => /^pt/i.test(v.lang));
        if (pt) utt.voice = pt;
        utt.lang = (pt && pt.lang) || 'pt-BR';
        utt.rate = 1.06;
        utt.onend = () => { speaking = false; changed(); };
        utt.onerror = () => { speaking = false; changed(); };
        speaking = true;
        root.speechSynthesis.speak(utt);
        changed();
      } catch {}
    }

    async function startServer() {
      if (starting || !api || !api.aiStartServer) return;
      starting = true;
      error = '';
      changed();
      try {
        const r = await api.aiStartServer();
        if (r && r.ok) {
          status = r.status || status;
          showToast('Ollama iniciado');
        } else {
          error = (r && r.error) || 'Não foi possível iniciar o Ollama.';
        }
      } catch (e) {
        error = (e && e.message) || 'Não foi possível iniciar o Ollama.';
      } finally {
        starting = false;
        await load();
      }
    }

    async function startVoice(inputEl) {
      if (asking) return;
      if (listening && activeRec) {
        try { activeRec.stop(); } catch {}
        activeRec = null;
        listening = false;
        changed();
        return;
      }
      if (inputEl && inputEl.focus) inputEl.focus();
      const triggerFallback = async () => {
        if (inputEl && inputEl.focus) inputEl.focus();
        if (api && api.aiVoice) {
          const r = await api.aiVoice();
          showToast(r && r.ok ? 'Ditado ativado — fale agora' : ((r && r.error) || 'Ditado indisponível'));
          return r;
        }
        showToast('Use Win+H para falar');
        return { ok: false };
      };
      const SR = root.SpeechRecognition || root.webkitSpeechRecognition;
      if (!SR) return triggerFallback();
      try {
        const rec = new SR();
        activeRec = rec;
        rec.lang = 'pt-BR';
        rec.continuous = false;
        rec.interimResults = true;
        listening = true;
        changed();
        let finalTxt = '';
        rec.onresult = ev => {
          let interim = '';
          for (let i = ev.resultIndex; i < ev.results.length; i++) {
            const chunk = ev.results[i][0] && ev.results[i][0].transcript ? ev.results[i][0].transcript : '';
            if (ev.results[i].isFinal) finalTxt += chunk;
            else interim += chunk;
          }
          if (inputEl) inputEl.value = (finalTxt + interim).trim();
        };
        rec.onerror = () => {
          activeRec = null;
          listening = false;
          changed();
          triggerFallback();
        };
        rec.onend = () => {
          const txt = finalTxt.trim();
          activeRec = null;
          listening = false;
          changed();
          if (txt) {
            if (inputEl) inputEl.value = '';
            send(txt);
          }
        };
        rec.start();
        return { ok: true, mode: 'web-speech' };
      } catch {
        activeRec = null;
        listening = false;
        changed();
        return triggerFallback();
      }
    }

    function actionSummary(act) {
      if (!act) return '';
      const r = act.result || {};
      if (act.name === 'recomp_update') {
        return r.updated && r.game && r.game.title
          ? `Recomp atualizado: ${r.game.title}`
          : (r.message || 'Recomp conferido');
      }
      if (act.name === 'recomp_list_updates') return `Recomp pendentes: ${Number(r.count) || 0}`;
      if (act.name === 'recomp_update_all') return r.count ? `Recomp atualizados: ${r.count}` : (r.message || 'Recomp conferido');
      if (act.name === 'launch_game') return r.game && r.game.title ? `Jogo aberto: ${r.game.title}` : 'Abrir jogo';
      if (act.name === 'set_volume') return typeof r.volume === 'number' ? `Volume: ${r.volume}%` : (r.muted ? 'Áudio mutado' : 'Volume ajustado');
      if (act.name === 'capture_media') return r.kind === 'clip' ? 'Clipe salvo' : 'Print capturado';
      if (act.name === 'game_achievements') return r.title ? `Conquistas: ${r.title} (${r.earned}/${r.total})` : 'Conquistas consultadas';
      if (act.name === 'switch_mode') return r.mode === 'console' ? 'Modo Console ativado' : 'Modo Desktop ativado';
      if (act.name === 'save_memory') return r.memory && r.memory.text ? `Lembrado: ${r.memory.text}` : 'Memória salva';
      if (act.name === 'unload_vram') return 'VRAM liberada';
      return act.name;
    }

    if (api && typeof api.onAiChunk === 'function') {
      unsub = api.onAiChunk(ch => {
        if (!ch || !activeReqId || ch.requestId !== activeReqId) return;
        if (typeof ch.text === 'string') answer = ch.text;
        if (Array.isArray(ch.executedActions)) executedActions = ch.executedActions;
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
      executedActions = [];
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
          if (Array.isArray(res.executedActions)) executedActions = res.executedActions;
          if (status && status.config && status.config.voiceRead && answer) speak(answer);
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
      stopSpeak();
      answer = '';
      executedActions = [];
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
        { id: 'ai-q-recomp', label: 'Atualizar um jogo de Recomp', sub: 'Confere e atualiza recompilação pendente', prompt: 'Atualize um jogo de Recomp que tenha atualização disponível.' },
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

      if (!online && status && status.localExeFound) {
        addRow({
          id: 'ai-start-server',
          icon: 'power',
          label: starting ? 'Iniciando Ollama…' : 'Iniciar Ollama agora',
          sub: 'Liga o servidor local de IA neste PC',
          style: 'boxed',
          onChoose: () => startServer()
        });
      }

      htmlParts.push(`
        <form class="g-ai-form" id="guideAiForm">
          <input type="text" class="g-ai-input" id="guideAiInput" placeholder="Pergunte ou clique em Falar…" autocomplete="off" ${asking ? 'disabled' : ''}>
          <button type="button" class="g-ai-mic${listening ? ' is-on' : ''}" id="guideAiMic" ${asking ? 'disabled' : ''}>${listening ? 'Ouvindo…' : 'Falar'}</button>
          <button type="submit" class="g-ai-send" ${asking ? 'disabled' : ''}>${asking ? '…' : 'Enviar'}</button>
        </form>
      `);

      if (asking || answer || error) {
        htmlParts.push(`
          <div class="g-ai-reply${error ? ' is-err' : ''}">
            ${lastPrompt ? `<div class="g-ai-q">${esc(lastPrompt)}</div>` : ''}
            ${executedActions.length ? `<div class="g-ai-actions">${executedActions.map(a => `<span class="g-ai-act-pill">✓ ${esc(actionSummary(a))}</span>`).join('')}</div>` : ''}
            <div class="g-ai-a">${error ? esc(error) : (answer ? esc(answer) : 'Pensando localmente…')}</div>
            ${answer && !asking && hasTts() ? `<div class="g-ai-reply-foot"><button type="button" class="g-ai-speak${speaking ? ' is-on' : ''}" id="guideAiSpeak">${speaking ? 'Parar voz' : 'Ouvir'}</button></div>` : ''}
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
      const mic = container.querySelector('#guideAiMic');
      const speakBtn = container.querySelector('#guideAiSpeak');
      if (form && input) {
        form.addEventListener('submit', ev => {
          ev.preventDefault();
          const val = (input.value || '').trim();
          if (!val) return;
          input.value = '';
          send(val);
        });
      }
      if (mic) mic.addEventListener('click', () => startVoice(input));
      if (speakBtn) speakBtn.addEventListener('click', () => speak(answer));
    }

    function dispose() {
      stopSpeak();
      if (activeRec) { try { activeRec.stop(); } catch {} activeRec = null; }
      if (unsub) { try { unsub(); } catch {} unsub = null; }
    }

    return { load, send, clear, unload, startServer, startVoice, title, rows, bind, dispose };
  }

  const mod = { create };
  if (typeof module !== 'undefined' && module.exports) module.exports = mod;
  else root.FORK_GUIDE_AI = mod;
})(typeof window !== 'undefined' ? window : globalThis);
