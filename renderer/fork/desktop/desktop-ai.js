'use strict';
// [FORK] Página dedicada do Assistente IA local (Ollama) no Modo Desktop.
// Permite conversar com a IA sabendo sua biblioteca, baixar modelos recomendados pela VRAM
// da placa de vídeo, configurar a liberação automática de VRAM ao abrir jogos e ativar modo rápido.
(function (root) {
  const t = (k, p) => (root.FORK_I18N ? root.FORK_I18N.t(k, p) : k);
  const esc = v => (root.FORK_ESC ? root.FORK_ESC(v) : String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const api = () => (root.boxshelf && root.boxshelf.fork) || {};

  let st = null;
  let offChunk = null;
  let offPull = null;
  let activeRec = null;

  function cleanForSpeech(text) {
    return String(text || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[*_`#>~]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1200);
  }

  function hasTts() {
    return !!(root.speechSynthesis && typeof root.SpeechSynthesisUtterance === 'function');
  }

  function stopSpeaking(redraw = false) {
    if (hasTts()) {
      try { root.speechSynthesis.cancel(); } catch {}
    }
    if (st && st.speakingIdx !== -1) {
      st.speakingIdx = -1;
      if (redraw) draw();
    }
  }

  function speakText(text, idx) {
    if (!hasTts()) return;
    const clean = cleanForSpeech(text);
    if (!clean) return;
    if (st && st.speakingIdx === idx) {
      stopSpeaking(true);
      return;
    }
    stopSpeaking(false);
    try {
      const utt = new root.SpeechSynthesisUtterance(clean);
      const voices = root.speechSynthesis.getVoices ? root.speechSynthesis.getVoices() : [];
      const pt = voices.find(v => /pt[-_]?br/i.test(v.lang)) || voices.find(v => /^pt/i.test(v.lang));
      if (pt) utt.voice = pt;
      utt.lang = (pt && pt.lang) || 'pt-BR';
      utt.rate = 1.06;
      utt.onend = () => { if (st && st.speakingIdx === idx) { st.speakingIdx = -1; draw(); } };
      utt.onerror = () => { if (st && st.speakingIdx === idx) { st.speakingIdx = -1; draw(); } };
      if (st) st.speakingIdx = idx;
      root.speechSynthesis.speak(utt);
      draw();
    } catch {}
  }

  function stopListening() {
    if (activeRec) {
      try { activeRec.stop(); } catch {}
      activeRec = null;
    }
    if (st && st.listening) {
      st.listening = false;
      draw();
    }
  }

  async function startVoiceInput() {
    if (!st || st.asking) return;
    if (st.listening) {
      stopListening();
      return;
    }
    const input = st.host && st.host.querySelector('#fkaiInput');
    if (input) input.focus();

    const triggerFallback = async () => {
      const f = api();
      if (input) input.focus();
      if (typeof f.aiVoice === 'function') {
        try {
          const r = await f.aiVoice();
          if (st) {
            if (r && r.ok) st.notice = t('Ditado do Windows aberto — fale agora e aperte Enter para enviar.');
            else st.error = (r && r.error) || t('Não foi possível abrir o ditado por voz.');
            draw();
          }
          return;
        } catch {}
      }
      if (st) {
        st.error = t('Microfone indisponível neste dispositivo. Use Win+H para ditar.');
        draw();
      }
    };

    const SR = root.SpeechRecognition || root.webkitSpeechRecognition;
    if (!SR) return triggerFallback();
    try {
      const rec = new SR();
      activeRec = rec;
      rec.lang = 'pt-BR';
      rec.continuous = false;
      rec.interimResults = true;
      st.listening = true;
      st.error = '';
      st.notice = t('Ouvindo microfone… fale sua pergunta.');
      draw();
      let finalTxt = '';
      rec.onresult = ev => {
        let interim = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const chunk = ev.results[i][0] && ev.results[i][0].transcript ? ev.results[i][0].transcript : '';
          if (ev.results[i].isFinal) finalTxt += chunk;
          else interim += chunk;
        }
        const curInput = st && st.host && st.host.querySelector('#fkaiInput');
        if (curInput) curInput.value = (finalTxt + interim).trim();
      };
      rec.onerror = () => {
        activeRec = null;
        if (st) {
          st.listening = false;
          st.notice = '';
        }
        triggerFallback();
      };
      rec.onend = () => {
        const txt = finalTxt.trim();
        activeRec = null;
        if (!st) return;
        st.listening = false;
        st.notice = '';
        draw();
        if (txt) {
          const curInput = st.host && st.host.querySelector('#fkaiInput');
          if (curInput) curInput.value = '';
          sendPrompt(txt);
        }
      };
      rec.start();
    } catch {
      activeRec = null;
      if (st) st.listening = false;
      triggerFallback();
    }
  }

  function actionSummary(act) {
    if (!act) return '';
    const r = act.result || {};
    if (act.name === 'recomp_update') {
      if (r.updated && r.game && r.game.title) return `${t('Recomp atualizado')}: ${r.game.title}${r.game.to ? ` (${r.game.to})` : ''}`;
      return r.message || t('Recomp conferido');
    }
    if (act.name === 'recomp_list_updates') return `${t('Atualizações Recomp')}: ${Number(r.count) || 0}`;
    if (act.name === 'recomp_update_all') return r.count ? `${t('Recomp atualizados')}: ${r.count}` : (r.message || t('Recomp conferido'));
    if (act.name === 'launch_game') return r.game && r.game.title ? `${t('Jogo aberto')}: ${r.game.title}` : (r.error || t('Abrir jogo'));
    if (act.name === 'set_volume') {
      if (typeof r.volume === 'number') return `${t('Volume')}: ${r.volume}%`;
      if (typeof r.muted === 'boolean') return r.muted ? t('Áudio mutado') : t('Áudio reativado');
      return t('Volume ajustado');
    }
    if (act.name === 'capture_media') return r.kind === 'clip' ? t('Clipe salvo') : t('Print capturado');
    if (act.name === 'game_achievements') return r.title ? `${t('Conquistas')}: ${r.title} (${r.earned}/${r.total})` : t('Conquistas consultadas');
    if (act.name === 'switch_mode') return r.mode === 'console' ? t('Modo Console ativado') : t('Modo Desktop ativado');
    if (act.name === 'save_memory') return r.memory && r.memory.text ? `${t('Lembrado')}: ${r.memory.text}` : t('Memória salva');
    if (act.name === 'unload_vram') return t('VRAM liberada');
    return act.name;
  }

  async function addMemoryItem(text) {
    const f = api();
    const val = String(text || '').trim();
    if (!st || !val || typeof f.aiAddMemory !== 'function') return;
    try {
      const r = await f.aiAddMemory(val);
      if (st && r && r.ok) {
        st.notice = t('Preferência salva na memória da IA.');
        await refreshStatus();
      } else if (st && r && r.error) {
        st.error = r.error;
        draw();
      }
    } catch {
      if (st) { st.error = t('Não foi possível salvar a memória.'); draw(); }
    }
  }

  async function removeMemoryItem(id) {
    const f = api();
    if (!st || !id || typeof f.aiRemoveMemory !== 'function') return;
    try {
      await f.aiRemoveMemory(id);
      await refreshStatus();
    } catch {}
  }

  async function clearAllMemories() {
    const f = api();
    if (!st || typeof f.aiClearMemories !== 'function') return;
    try {
      await f.aiClearMemories();
      if (st) st.notice = t('Memória da IA limpa.');
      await refreshStatus();
    } catch {}
  }

  async function startOllamaServer() {
    if (!st || st.starting) return;
    const f = api();
    if (typeof f.aiStartServer !== 'function') return;
    st.starting = true;
    st.error = '';
    st.notice = t('Iniciando Ollama local…');
    draw();
    try {
      const r = await f.aiStartServer();
      if (st) {
        if (r && r.ok) {
          st.status = r.status || st.status;
          st.notice = t('Ollama iniciado e pronto.');
        } else {
          st.error = (r && r.error) || t('Não foi possível iniciar o Ollama.');
          st.notice = '';
        }
      }
    } catch (e) {
      if (st) {
        st.error = (e && e.message) || t('Não foi possível iniciar o Ollama.');
        st.notice = '';
      }
    } finally {
      if (st) {
        st.starting = false;
        await refreshStatus();
      }
    }
  }

  function fmtGb(bytes) {
    const n = Number(bytes) || 0;
    if (!n) return '';
    return `${(n / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  }

  function policyLabel(id) {
    if (id === 'unload_and_restore') return t('Liberar no jogo e recarregar ao sair');
    if (id === 'keep') return t('Manter carregado na VRAM');
    return t('Liberar no jogo e voltar só ao conversar');
  }

  function fitBadge(fit) {
    if (fit === 'good') return { cls: 'is-ok', txt: t('Ideal para sua GPU') };
    if (fit === 'tight') return { cls: 'is-warn', txt: t('Apertado (usa RAM)') };
    return { cls: 'is-err', txt: t('Pesado para esta GPU') };
  }

  async function refreshStatus() {
    if (!st) return;
    const f = api();
    if (typeof f.aiStatus !== 'function') return;
    st.loading = true;
    draw();
    try {
      st.status = await f.aiStatus();
    } catch (e) {
      st.status = { online: false, error: (e && e.message) || t('Ollama indisponível') };
    } finally {
      if (st) {
        st.loading = false;
        draw();
      }
    }
  }

  async function sendPrompt(prompt) {
    if (!st || st.asking) return;
    const p = String(prompt || '').trim();
    if (!p) return;
    const f = api();
    if (typeof f.aiAsk !== 'function') return;

    const reqId = `desk-${Date.now()}`;
    st.activeReqId = reqId;
    st.asking = true;
    st.error = '';
    st.messages.push({ role: 'user', content: p });
    st.messages.push({ role: 'assistant', content: '', pending: true });
    draw();
    scrollChatToEnd();

    try {
      const res = await f.aiAsk({ prompt: p, scopeKey: 'hub', requestId: reqId });
      if (!st) return;
      const last = st.messages[st.messages.length - 1];
      if (res && res.ok) {
        if (last && last.role === 'assistant') {
          last.content = res.answer || last.content || '';
          last.pending = false;
          last.actions = Array.isArray(res.executedActions) ? res.executedActions : [];
          last.meta = [res.model, res.tokensPerSec ? `${res.tokensPerSec} tok/s` : '', res.durationMs ? `${(res.durationMs / 1000).toFixed(1)}s` : ''].filter(Boolean).join(' · ');
          const voiceOn = !!(st.status && st.status.config && st.status.config.voiceRead);
          if (voiceOn && last.content) speakText(last.content, st.messages.length - 1);
        }
      } else {
        st.error = (res && res.error) || t('Não foi possível obter resposta do Ollama.');
        if (last && last.pending && !last.content) st.messages.pop();
      }
    } catch (e) {
      if (!st) return;
      st.error = String((e && e.message) || t('Falha ao falar com o Ollama.')).replace(/^Error:\s*/, '');
      const last = st.messages[st.messages.length - 1];
      if (last && last.pending && !last.content) st.messages.pop();
    } finally {
      if (st) {
        st.asking = false;
        draw();
        scrollChatToEnd();
        refreshStatus();
      }
    }
  }

  function scrollChatToEnd() {
    if (!st || !st.host) return;
    const box = st.host.querySelector('#fkaiMessages');
    if (box) box.scrollTop = box.scrollHeight;
  }

  async function savePatch(patch) {
    if (!st) return;
    const f = api();
    if (typeof f.aiConfig !== 'function') return;
    try {
      st.status = await f.aiConfig(patch);
      st.notice = t('Configuração salva.');
    } catch (e) {
      st.error = (e && e.message) || t('Não foi possível salvar a configuração.');
    }
    if (st) draw();
  }

  async function pullModel(name) {
    if (!st || !name) return;
    const f = api();
    if (typeof f.aiPull !== 'function') return;
    st.error = '';
    st.notice = '';
    st.pulling = { model: name, active: true, percent: 0, status: t('Iniciando download…') };
    draw();
    try {
      const r = await f.aiPull(name);
      if (st && r && !r.ok && r.error) st.error = r.error;
    } catch (e) {
      if (st) st.error = (e && e.message) || t('Falha ao baixar modelo.');
    } finally {
      if (st) {
        st.pulling = null;
        await refreshStatus();
      }
    }
  }

  async function cancelPull() {
    const f = api();
    if (typeof f.aiCancelPull === 'function') {
      try { await f.aiCancelPull(); } catch {}
    }
  }

  async function unloadVram() {
    const f = api();
    if (typeof f.aiUnload !== 'function') return;
    try {
      const r = await f.aiUnload('');
      if (st) st.notice = r && r.unloaded && r.unloaded.length ? t('VRAM da IA liberada.') : t('Nenhum modelo carregado na GPU.');
    } catch {
      if (st) st.error = t('Não foi possível liberar a VRAM.');
    }
    await refreshStatus();
  }

  async function clearChat() {
    if (!st) return;
    st.messages = [];
    st.error = '';
    const f = api();
    if (typeof f.aiClear === 'function') {
      try { await f.aiClear('hub'); } catch {}
    }
    draw();
  }

  function draw() {
    if (!st || !st.host || !st.host.isConnected) return;
    const s = st.status || {};
    const cfg = s.config || {};
    const online = !!s.online;
    const installed = Array.isArray(s.installed) ? s.installed : [];
    const catalog = Array.isArray(s.catalog) ? s.catalog : [];
    const memories = Array.isArray(s.memories) ? s.memories : (Array.isArray(cfg.memories) ? cfg.memories : []);
    const pull = st.pulling || s.pulling || null;
    const vramTxt = s.vramMb ? `${(s.vramMb / 1024).toFixed(0)} GB GPU` : t('GPU não detectada');
    const usedVram = s.loadedVramMb ? `${(s.loadedVramMb / 1024).toFixed(1)} GB em uso` : t('GPU livre');

    const quick = [
      t('Atualizar um jogo de Recomp'),
      t('Quais conquistas faltam nos meus jogos?'),
      t('Coloque o volume em 50%'),
      t('O que jogar agora da minha biblioteca?')
    ];

    st.host.innerHTML = `
      <div class="fkai-wrap">
        <header class="fkai-head">
          <div class="fkai-head-copy">
            <h1>${t('Assistente IA')}</h1>
            <p>${t('Assistente gamer local via Ollama — roda no seu PC e libera a VRAM automaticamente quando um jogo abre.')}</p>
          </div>
          <div class="fkai-status-pill${online ? ' is-on' : ''}">
            <span class="fkai-dot"></span>
            <span>${st.loading && !st.status ? t('Verificando Ollama…') : (online ? `${t('Ollama online')} · ${esc(s.activeModel || t('sem modelo'))}` : t('Ollama offline'))}</span>
            ${!online && s.localExeFound ? `<button type="button" class="fkai-btn-sm primary" data-ai-act="startServer"${st.starting ? ' disabled' : ''}>${st.starting ? t('Iniciando…') : t('Iniciar Ollama')}</button>` : ''}
            <button type="button" class="fkai-btn-sm" data-ai-act="refresh">${t('Atualizar')}</button>
          </div>
        </header>

        <div class="fkai-grid">
          <section class="fkai-chat-card">
            <div class="fkai-chat-head">
              <div>
                <h2>${t('Conversa')}</h2>
                <span class="fkai-sub">${online ? `${esc(vramTxt)} · ${esc(usedVram)}` : t('Instale ou abra o Ollama (ollama.com) para conversar offline.')}</span>
              </div>
              <div class="fkai-chat-tools">
                ${online && s.loadedVramMb > 0 ? `<button type="button" class="fkai-btn-sm" data-ai-act="unload">${t('Liberar VRAM')}</button>` : ''}
                ${st.messages.length ? `<button type="button" class="fkai-btn-sm" data-ai-act="clear">${t('Limpar')}</button>` : ''}
              </div>
            </div>

            <div class="fkai-messages" id="fkaiMessages">
              ${st.messages.length ? st.messages.map((m, idx) => `
                <div class="fkai-msg ${m.role === 'user' ? 'is-user' : 'is-bot'}">
                  <div class="fkai-msg-role">${m.role === 'user' ? t('Você') : t('Assistente IA')}</div>
                  ${Array.isArray(m.actions) && m.actions.length ? `
                    <div class="fkai-msg-actions">
                      ${m.actions.map(a => `<span class="fkai-act-pill">✓ ${esc(actionSummary(a))}</span>`).join('')}
                    </div>
                  ` : ''}
                  <div class="fkai-msg-body">${m.pending && !m.content ? t('Pensando localmente…') : esc(m.content)}</div>
                  ${(m.meta || (m.role === 'assistant' && m.content && !m.pending && hasTts())) ? `
                    <div class="fkai-msg-foot">
                      <span class="fkai-msg-meta">${esc(m.meta || '')}</span>
                      ${m.role === 'assistant' && m.content && !m.pending && hasTts()
                        ? `<button type="button" class="fkai-speak-btn${st.speakingIdx === idx ? ' is-on' : ''}" data-ai-speak="${idx}">${st.speakingIdx === idx ? t('Parar voz') : t('Ouvir')}</button>`
                        : ''}
                    </div>
                  ` : ''}
                </div>
              `).join('') : `
                <div class="fkai-empty">
                  <h3>${t('Pergunte qualquer coisa sobre seus jogos')}</h3>
                  <p>${t('Você também pode chamar o Assistente IA direto no Guia enquanto estiver jogando para pedir dicas sem spoiler.')}</p>
                  <div class="fkai-chips">
                    ${quick.map(q => `<button type="button" class="fkai-chip" data-ai-quick="${esc(q)}">${esc(q)}</button>`).join('')}
                  </div>
                </div>
              `}
            </div>

            ${st.error ? `<div class="fkai-banner is-err">${esc(st.error)}</div>` : ''}
            ${st.notice ? `<div class="fkai-banner is-ok">${esc(st.notice)}</div>` : ''}

            <form class="fkai-compose" id="fkaiForm">
              <input type="text" class="fkai-input" id="fkaiInput" placeholder="${t('Pergunte sobre um jogo, conquista ou peça uma recomendação…')}" autocomplete="off" ${st.asking ? 'disabled' : ''}>
              <button type="button" class="fkai-btn fkai-btn-voice${st.listening ? ' is-on' : ''}" data-ai-act="voice" ${st.asking ? 'disabled' : ''}>${st.listening ? t('Ouvindo…') : t('Falar')}</button>
              <button type="submit" class="fkai-btn primary" ${st.asking ? 'disabled' : ''}>${st.asking ? t('Respondendo…') : t('Enviar')}</button>
            </form>
          </section>

          <aside class="fkai-side">
            <div class="fkai-card">
              <h3>${t('Conexão e memória em jogos')}</h3>
              <label class="fkai-field">
                <span>${t('Endereço do Ollama')}</span>
                <div class="fkai-row">
                  <input type="text" class="fkai-input" id="fkaiHost" value="${esc(cfg.host || 'http://127.0.0.1:11434')}">
                  <button type="button" class="fkai-btn" data-ai-act="saveHost">${t('Salvar')}</button>
                </div>
              </label>

              ${installed.length ? `
                <label class="fkai-field">
                  <span>${t('Modelo ativo')}</span>
                  <select class="fkai-select" id="fkaiModel">
                    <option value="">${t('Automático (melhor para sua GPU)')}</option>
                    ${installed.map(m => `<option value="${esc(m.name)}"${cfg.model === m.name ? ' selected' : ''}>${esc(m.name)}${m.sizeBytes ? ` (${fmtGb(m.sizeBytes)})` : ''}</option>`).join('')}
                  </select>
                </label>
              ` : ''}

              <label class="fkai-field">
                <span>${t('Quando um jogo abrir')}</span>
                <select class="fkai-select" id="fkaiPolicy">
                  ${['unload_and_chat', 'unload_and_restore', 'keep'].map(p => `<option value="${p}"${(cfg.gameMemoryPolicy || 'unload_and_chat') === p ? ' selected' : ''}>${esc(policyLabel(p))}</option>`).join('')}
                </select>
              </label>

              <label class="fkai-toggle">
                <input type="checkbox" id="fkaiFast"${cfg.fastMode !== false ? ' checked' : ''}>
                <span>${t('Respostas rápidas (prompt curto e direto)')}</span>
              </label>

              <label class="fkai-toggle">
                <input type="checkbox" id="fkaiVoiceRead"${cfg.voiceRead === true ? ' checked' : ''}>
                <span>${t('Ler respostas em voz alta (voz local)')}</span>
              </label>
            </div>

            <div class="fkai-card">
              <div class="fkai-card-head">
                <h3>${t('Memória pessoal')}</h3>
                ${memories.length ? `<button type="button" class="fkai-btn-sm" data-ai-act="clearMem">${t('Limpar')}</button>` : `<span class="fkai-sub">${t('Salvo no seu PC')}</span>`}
              </div>
              <p class="fkai-sub">${t('A IA lembra suas preferências nas conversas. Você também pode pedir no chat ("lembra que…").')}</p>
              <form class="fkai-row" id="fkaiMemForm">
                <input type="text" class="fkai-input" id="fkaiMemInput" maxlength="180" placeholder="${t('Ex.: prefiro jogos curtos e sem spoilers')}" autocomplete="off">
                <button type="submit" class="fkai-btn">${t('Salvar')}</button>
              </form>
              ${memories.length ? `
                <div class="fkai-mem-list">
                  ${memories.map(m => `
                    <div class="fkai-mem-item">
                      <span>${esc(m.text)}</span>
                      <button type="button" class="fkai-mem-del" data-ai-del-mem="${esc(m.id)}" title="${t('Remover')}">×</button>
                    </div>
                  `).join('')}
                </div>
              ` : `<div class="fkai-mem-empty">${t('Nenhuma preferência salva ainda.')}</div>`}
            </div>

            <div class="fkai-card">
              <div class="fkai-card-head">
                <h3>${t('Modelos recomendados')}</h3>
                <span class="fkai-sub">${esc(vramTxt)}</span>
              </div>

              ${pull && pull.active ? `
                <div class="fkai-pull">
                  <div class="fkai-pull-top">
                    <strong>${t('Baixando')} ${esc(pull.model)}</strong>
                    <span>${Number(pull.percent) || 0}%</span>
                  </div>
                  <div class="fkai-pull-bar"><div style="width:${Math.max(2, Number(pull.percent) || 0)}%"></div></div>
                  <div class="fkai-pull-foot">
                    <span>${esc(pull.status || '')}</span>
                    <button type="button" class="fkai-btn-sm" data-ai-act="cancelPull">${t('Cancelar')}</button>
                  </div>
                </div>
              ` : ''}

              <div class="fkai-models">
                ${catalog.map(m => {
                  const has = installed.some(x => x.name === m.name || x.name === `${m.name}:latest`);
                  const isRec = s.recommendedModel === m.name;
                  const fb = fitBadge(m.fit);
                  return `
                    <div class="fkai-model-row${isRec ? ' is-rec' : ''}">
                      <div class="fkai-model-copy">
                        <div class="fkai-model-title">
                          <strong>${esc(m.label)}</strong>
                          ${isRec ? `<span class="fkai-tag is-rec">${t('Recomendado')}</span>` : ''}
                          <span class="fkai-tag ${fb.cls}">${esc(fb.txt)}</span>
                        </div>
                        <small>${esc(m.name)} · ${m.gb} GB</small>
                      </div>
                      ${has
                        ? `<button type="button" class="fkai-btn-sm" data-ai-use="${esc(m.name)}">${s.activeModel === m.name ? t('Em uso') : t('Usar')}</button>`
                        : `<button type="button" class="fkai-btn-sm primary" data-ai-pull="${esc(m.name)}"${!online || (pull && pull.active) ? ' disabled' : ''}>${t('Baixar')}</button>`}
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          </aside>
        </div>
      </div>
    `;

    const form = st.host.querySelector('#fkaiForm');
    const input = st.host.querySelector('#fkaiInput');
    if (form && input) {
      form.addEventListener('submit', ev => {
        ev.preventDefault();
        const val = (input.value || '').trim();
        if (!val) return;
        input.value = '';
        sendPrompt(val);
      });
    }
    st.host.querySelectorAll('[data-ai-quick]').forEach(b => {
      b.addEventListener('click', () => sendPrompt(b.dataset.aiQuick));
    });
    st.host.querySelectorAll('[data-ai-act]').forEach(b => {
      b.addEventListener('click', () => {
        const a = b.dataset.aiAct;
        if (a === 'refresh') refreshStatus();
        else if (a === 'startServer') startOllamaServer();
        else if (a === 'voice') startVoiceInput();
        else if (a === 'unload') unloadVram();
        else if (a === 'clear') clearChat();
        else if (a === 'clearMem') clearAllMemories();
        else if (a === 'cancelPull') cancelPull();
        else if (a === 'saveHost') {
          const hInput = st.host.querySelector('#fkaiHost');
          if (hInput) savePatch({ host: hInput.value });
        }
      });
    });
    st.host.querySelectorAll('[data-ai-speak]').forEach(b => {
      b.addEventListener('click', () => {
        const idx = Number(b.dataset.aiSpeak);
        const msg = st && st.messages[idx];
        if (msg && msg.content) speakText(msg.content, idx);
      });
    });
    const modelSel = st.host.querySelector('#fkaiModel');
    if (modelSel) modelSel.addEventListener('change', () => savePatch({ model: modelSel.value }));
    const polSel = st.host.querySelector('#fkaiPolicy');
    if (polSel) polSel.addEventListener('change', () => savePatch({ gameMemoryPolicy: polSel.value }));
    const fastChk = st.host.querySelector('#fkaiFast');
    if (fastChk) fastChk.addEventListener('change', () => savePatch({ fastMode: fastChk.checked }));
    const voiceChk = st.host.querySelector('#fkaiVoiceRead');
    if (voiceChk) voiceChk.addEventListener('change', () => savePatch({ voiceRead: voiceChk.checked }));
    const memForm = st.host.querySelector('#fkaiMemForm');
    const memInput = st.host.querySelector('#fkaiMemInput');
    if (memForm && memInput) {
      memForm.addEventListener('submit', ev => {
        ev.preventDefault();
        const v = (memInput.value || '').trim();
        if (!v) return;
        memInput.value = '';
        addMemoryItem(v);
      });
    }
    st.host.querySelectorAll('[data-ai-del-mem]').forEach(b => {
      b.addEventListener('click', () => removeMemoryItem(b.dataset.aiDelMem));
    });
    st.host.querySelectorAll('[data-ai-pull]').forEach(b => {
      b.addEventListener('click', () => pullModel(b.dataset.aiPull));
    });
    st.host.querySelectorAll('[data-ai-use]').forEach(b => {
      b.addEventListener('click', () => savePatch({ model: b.dataset.aiUse }));
    });
  }

  function mount(host) {
    unmount();
    st = {
      host,
      status: null,
      loading: false,
      asking: false,
      starting: false,
      listening: false,
      speakingIdx: -1,
      activeReqId: '',
      messages: [],
      pulling: null,
      error: '',
      notice: ''
    };
    const f = api();
    if (typeof f.onAiChunk === 'function') {
      offChunk = f.onAiChunk(ch => {
        if (!st || !ch || ch.requestId !== st.activeReqId) return;
        const last = st.messages[st.messages.length - 1];
        if (last && last.role === 'assistant' && typeof ch.text === 'string') {
          last.content = ch.text;
          const bodyEl = st.host && st.host.querySelector('#fkaiMessages .fkai-msg:last-child .fkai-msg-body');
          if (bodyEl) bodyEl.textContent = ch.text;
          scrollChatToEnd();
        }
      });
    }
    if (typeof f.onAiPullProgress === 'function') {
      offPull = f.onAiPullProgress(p => {
        if (!st) return;
        st.pulling = p && p.active ? p : null;
        draw();
      });
    }
    draw();
    refreshStatus();
  }

  function unmount() {
    stopListening();
    stopSpeaking(false);
    if (offChunk) { try { offChunk(); } catch {} offChunk = null; }
    if (offPull) { try { offPull(); } catch {} offPull = null; }
    st = null;
  }

  function isMountedIn(host) {
    return !!(st && st.host === host && host && host.isConnected);
  }

  root.FORK_DESKTOP_AI = { mount, unmount, isMountedIn };
})(typeof window !== 'undefined' ? window : globalThis);
