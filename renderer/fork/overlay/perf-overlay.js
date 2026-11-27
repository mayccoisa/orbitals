'use strict';

(function () {
  const hud = document.getElementById('hud');
  if (!hud) return;

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

  function tempTone(t) {
    if (t == null) return '';
    if (t >= 85) return 'tone-hot';
    if (t >= 74) return 'tone-warn';
    return 'tone-ok';
  }

  function fpsTone(f) {
    if (f == null) return '';
    if (f < 30) return 'tone-hot';
    if (f < 55) return 'tone-warn';
    return 'tone-ok';
  }

  function pctBarTone(p) {
    if (p == null) return '';
    if (p >= 92) return 'bar-hot';
    if (p >= 80) return 'bar-warn';
    return '';
  }

  function buildSparkline(history) {
    const arr = Array.isArray(history) && history.length >= 2 ? history : [16.6, 16.6];
    const w = 288, h = 30;
    const maxMs = Math.max(33.3, ...arr, 20);
    const step = w / Math.max(1, arr.length - 1);
    const pts = arr.map((ms, i) => {
      const x = (i * step).toFixed(1);
      const y = (h - Math.min(1, Math.max(0, ms / maxMs)) * (h - 6) - 3).toFixed(1);
      return `${x},${y}`;
    }).join(' ');
    const ref16 = (h - Math.min(1, 16.67 / maxMs) * (h - 6) - 3).toFixed(1);
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
      <line x1="0" y1="${ref16}" x2="${w}" y2="${ref16}" stroke="rgba(255,255,255,0.09)" stroke-dasharray="3 3" stroke-width="1"/>
      <polyline fill="none" stroke="#4ade80" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" points="${pts}"/>
    </svg>`;
  }

  function render(d) {
    if (!d || !d.level) return;
    const fpsText = d.fps != null ? String(d.fps) : '--';
    const ftText = d.frametimeMs != null ? `${Number(d.frametimeMs).toFixed(1)} ms` : '';
    const apiTag = d.renderApi ? `<span class="hud-api">${esc(d.renderApi)}</span>` : '';

    if (d.level === 1) {
      hud.className = 'hud hud-strip';
      hud.innerHTML = `
        <span class="hud-metric">
          <span class="hud-k">FPS</span>
          <span class="hud-v ${fpsTone(d.fps)}">${esc(fpsText)}</span>
        </span>
        ${ftText ? `<span class="hud-sub">${esc(ftText)}</span>` : ''}
        ${apiTag}
      `;
      return;
    }

    if (d.level === 2) {
      const gpuPctTxt = d.gpuPct != null ? `${d.gpuPct}%` : '--';
      const gpuTempTxt = d.gpuTemp != null ? `<span class="hud-sub ${tempTone(d.gpuTemp)}">${d.gpuTemp}°C</span>` : '';
      const cpuTempTxt = d.cpuTemp != null ? `<span class="hud-sub ${tempTone(d.cpuTemp)}">${d.cpuTemp}°C</span>` : '';
      const ramTxt = d.ramUsedGb != null ? `${d.ramUsedGb} GB` : `${d.ramPct || 0}%`;

      hud.className = 'hud hud-strip';
      hud.innerHTML = `
        <span class="hud-metric">
          <span class="hud-k">FPS</span>
          <span class="hud-v ${fpsTone(d.fps)}">${esc(fpsText)}</span>
          ${apiTag}
        </span>
        <span class="hud-sep"></span>
        <span class="hud-metric">
          <span class="hud-k">GPU</span>
          <span class="hud-v">${esc(gpuPctTxt)}</span>
          ${gpuTempTxt}
        </span>
        <span class="hud-sep"></span>
        <span class="hud-metric">
          <span class="hud-k">CPU</span>
          <span class="hud-v">${d.cpuPct || 0}%</span>
          ${cpuTempTxt}
        </span>
        <span class="hud-sep"></span>
        <span class="hud-metric">
          <span class="hud-k">RAM</span>
          <span class="hud-v">${esc(ramTxt)}</span>
        </span>
      `;
      return;
    }

    // Level 3: Full card + frametime sparkline
    const vramStr = (d.vramUsedGb != null && d.vramTotalGb != null)
      ? `${d.vramUsedGb}/${d.vramTotalGb} GB`
      : '';
    const gpuExtra = [
      d.gpuTemp != null ? `<span class="${tempTone(d.gpuTemp)}">${d.gpuTemp}°C</span>` : '',
      d.gpuClockMhz != null ? `<span class="hud-sub">${d.gpuClockMhz} MHz</span>` : '',
      d.gpuPowerW != null ? `<span class="hud-sub">${d.gpuPowerW} W</span>` : ''
    ].filter(Boolean).join('<span class="hud-sub">·</span>');

    const headRight = [
      d.fps1Low != null ? `1% ${d.fps1Low}` : '',
      ftText,
      apiTag
    ].filter(Boolean).join(' · ');

    hud.className = 'hud hud-full';
    hud.innerHTML = `
      <div class="hud-head">
        <div class="hud-fps-big">
          <span class="hud-fps-num ${fpsTone(d.fps)}">${esc(fpsText)}</span>
          <span class="hud-fps-unit">FPS</span>
        </div>
        <div class="hud-head-right">${headRight || '<span class="hud-sub">Aguardando jogo</span>'}</div>
      </div>
      <div class="hud-graph-wrap">${buildSparkline(d.frametimeHistory)}</div>
      <div class="hud-rows">
        <div class="hud-row">
          <span class="hud-row-left">
            <span class="hud-k">GPU</span>
            <span class="hud-bar"><i class="${pctBarTone(d.gpuPct)}" style="width:${Math.min(100, d.gpuPct || 0)}%"></i></span>
          </span>
          <span class="hud-row-right">
            <span>${d.gpuPct != null ? `${d.gpuPct}%` : '--'}</span>
            ${gpuExtra ? `<span class="hud-sub">·</span>${gpuExtra}` : ''}
          </span>
        </div>
        ${vramStr ? `
        <div class="hud-row">
          <span class="hud-row-left"><span class="hud-k">VRAM</span></span>
          <span class="hud-row-right"><span>${esc(vramStr)}</span></span>
        </div>` : ''}
        <div class="hud-row">
          <span class="hud-row-left">
            <span class="hud-k">CPU</span>
            <span class="hud-bar"><i class="${pctBarTone(d.cpuPct)}" style="width:${Math.min(100, d.cpuPct || 0)}%"></i></span>
          </span>
          <span class="hud-row-right">
            <span>${d.cpuPct || 0}%</span>
            ${d.cpuTemp != null ? `<span class="hud-sub">·</span><span class="${tempTone(d.cpuTemp)}">${d.cpuTemp}°C</span>` : ''}
          </span>
        </div>
        <div class="hud-row">
          <span class="hud-row-left">
            <span class="hud-k">RAM</span>
            <span class="hud-bar"><i class="${pctBarTone(d.ramPct)}" style="width:${Math.min(100, d.ramPct || 0)}%"></i></span>
          </span>
          <span class="hud-row-right">
            <span>${d.ramUsedGb != null ? `${d.ramUsedGb} / ${d.ramTotalGb} GB` : `${d.ramPct || 0}%`}</span>
          </span>
        </div>
      </div>
    `;
  }

  if (window.perfOverlay && typeof window.perfOverlay.onUpdate === 'function') {
    window.perfOverlay.onUpdate(render);
  }
  // Expose for headless preview / verification
  window.__renderPerfOverlay = render;
})();
