'use strict';
// [FORK] Controles rápidos de Tela, Energia e Lossless Scaling no Guia:
// brilho do painel, taxa de atualização (Hz), HDR do Windows, perfil de energia
// e atalho para Lossless Scaling.
(function (root) {
  const PLAN_LABELS = { economia: 'Economia', equilibrado: 'Equilibrado', desempenho: 'Alto desempenho' };
  const PLANS = ['economia', 'equilibrado', 'desempenho'];
  const nextOf = (list, cur, d = 1) => {
    if (!list.length) return cur;
    const i = list.indexOf(cur);
    return list[((i < 0 ? 0 : i) + d + list.length) % list.length];
  };

  function create({ api, changed, showToast }) {
    let s = null;
    let loading = false;

    async function load() {
      if (!api || !api.getDisplayPower) return null;
      loading = true;
      changed();
      try {
        s = await api.getDisplayPower();
      } catch {
        s = null;
      } finally {
        loading = false;
        changed();
      }
      return s;
    }

    async function stepBrightness(delta) {
      if (!api || !api.setBrightness || !s || !s.brightness || !s.brightness.supported) return;
      const next = Math.max(0, Math.min(100, (Number(s.brightness.level) || 50) + delta));
      s.brightness.level = next;
      changed();
      try {
        const r = await api.setBrightness(next);
        if (r && r.brightness) s.brightness = r.brightness;
      } catch {
        showToast('Não foi possível ajustar o brilho');
      }
      changed();
    }

    async function cycleRefresh(d = 1) {
      if (!api || !api.setRefreshRate || !s || !s.display || !Array.isArray(s.display.rates) || s.display.rates.length < 2) return;
      const nextHz = nextOf(s.display.rates, s.display.hz, d);
      try {
        const r = await api.setRefreshRate(nextHz);
        if (r && r.ok) {
          if (r.display) s.display = r.display; else s.display.hz = nextHz;
          showToast(`Taxa de atualização: ${nextHz} Hz`);
        } else {
          showToast('Não foi possível alterar os Hz');
        }
      } catch {
        showToast('Não foi possível alterar os Hz');
      }
      changed();
    }

    async function toggleHdr() {
      if (!api || !api.setHdr || !s || !s.hdr || !s.hdr.supported) return;
      const want = !s.hdr.enabled;
      try {
        const r = await api.setHdr(want);
        if (r && r.ok) {
          s.hdr.enabled = want;
          showToast(want ? 'HDR ativado' : 'HDR desativado');
        } else {
          showToast('Não foi possível alternar o HDR');
        }
      } catch {
        showToast('Não foi possível alternar o HDR');
      }
      changed();
    }

    async function cyclePowerPlan(d = 1) {
      if (!api || !api.setPowerPlan || !s || !s.power) return;
      const next = nextOf(PLANS, s.power.plan || 'equilibrado', d);
      try {
        const r = await api.setPowerPlan(next);
        if (r && r.ok) {
          s.power.plan = next;
          showToast('Energia: ' + (PLAN_LABELS[next] || next));
        } else {
          showToast('Não foi possível trocar o perfil de energia');
        }
      } catch {
        showToast('Não foi possível trocar o perfil de energia');
      }
      changed();
    }

    async function toggleLossless() {
      if (!api || !api.toggleLossless) return;
      try {
        const r = await api.toggleLossless();
        if (r && r.ok) {
          showToast(r.launched ? 'Lossless Scaling aberto' : 'Atalho do Lossless Scaling enviado');
          if (s && s.lossless) s.lossless.running = true;
        } else {
          showToast((r && r.error) || 'Lossless Scaling não encontrado');
        }
      } catch {
        showToast('Falha ao acionar Lossless Scaling');
      }
      changed();
    }

    return {
      load,
      state: () => s,
      rows({ addRow, addSep, addLabel, htmlParts, leaveSubView }) {
        addRow({ id: 'dp-back', icon: 'back', label: 'Voltar', style: 'boxed', onChoose: leaveSubView });
        if (loading && !s) {
          htmlParts.push('<div class="empty-msg">Lendo tela e energia do Windows…</div>');
          return;
        }
        if (!s) {
          addRow({ id: 'dp-retry', icon: 'restart', label: 'Tentar novamente', style: 'boxed', onChoose: () => load() });
          return;
        }
        addLabel('Tela');
        if (s.brightness && s.brightness.supported) {
          addRow({
            id: 'dp-bright', icon: 'desktop', label: 'Brilho do painel',
            badge: `${s.brightness.level}%`, sub: 'Esquerda / direita ajusta em 10%',
            style: 'boxed', onChoose: () => stepBrightness(10), onStep: d => stepBrightness(d * 10)
          });
        }
        if (s.display && s.display.hz) {
          const canCycle = Array.isArray(s.display.rates) && s.display.rates.length > 1;
          addRow({
            id: 'dp-hz', icon: 'desktop', label: 'Taxa de atualização',
            badge: `${s.display.hz} Hz`,
            sub: canCycle ? `Disponíveis: ${s.display.rates.join(' / ')} Hz` : `${s.display.width || 0}×${s.display.height || 0}`,
            style: 'boxed',
            onChoose: () => (canCycle ? cycleRefresh(1) : showToast('Este monitor só expõe uma taxa nessa resolução')),
            onStep: canCycle ? d => cycleRefresh(d) : undefined
          });
        }
        if (s.hdr && s.hdr.supported) {
          addRow({
            id: 'dp-hdr', icon: 'desktop', label: 'HDR do Windows',
            badge: s.hdr.enabled ? 'Ligado' : 'Desligado', badgeConn: !!s.hdr.enabled,
            style: 'boxed', onChoose: toggleHdr
          });
        }
        addSep();
        addLabel('Energia e desempenho');
        if (s.power) {
          const pKey = s.power.plan || 'equilibrado';
          addRow({
            id: 'dp-plan', icon: 'power', label: 'Perfil de energia',
            badge: PLAN_LABELS[pKey] || pKey, sub: 'Economia · Equilibrado · Alto desempenho',
            style: 'boxed', onChoose: () => cyclePowerPlan(1), onStep: d => cyclePowerPlan(d)
          });
        }
        if (s.lossless && (s.lossless.installed || s.lossless.running)) {
          addRow({
            id: 'dp-lossless', icon: 'perf', label: 'Lossless Scaling',
            badge: s.lossless.running ? 'Escalar (Ctrl+Alt+S)' : 'Abrir app',
            badgeConn: !!s.lossless.running,
            sub: s.lossless.running ? 'Aplica ou remove upscaling / frame gen na janela ativa' : 'Abre o Lossless Scaling em segundo plano',
            style: 'boxed', onChoose: toggleLossless
          });
        }
        addSep();
        addRow({ id: 'dp-refresh', icon: 'restart', label: 'Atualizar leituras', style: 'boxed', onChoose: () => load() });
      },
      title: () => ({ title: 'Tela e Energia', sub: s && s.display && s.display.hz ? `${s.display.hz} Hz · ${PLAN_LABELS[s.power && s.power.plan] || 'Energia'}` : 'Atalhos rápidos' })
    };
  }

  const api = { create, PLAN_LABELS, PLANS, nextOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_GUIDE_DISPLAY_POWER = api;
})(typeof window !== 'undefined' ? window : globalThis);
