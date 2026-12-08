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

    // Level 3: Painel vertical completo em 3 cards (Framerate, GPU com nome real, CPU com nome real)
    const fps1LowTxt = d.fps1Low != null ? String(d.fps1Low) : '--';
    const fpsAvgTxt = d.fpsAvg != null ? String(d.fpsAvg) : (d.fps != null ? String(d.fps) : '--');
    const ftShort = d.frametimeMs != null ? `${Number(d.frametimeMs).toFixed(1)}ms` : '--';

    const gpuTitle = d.gpuName || 'GPU';
    const gpuPctTxt = d.gpuPct != null ? `${d.gpuPct}<small>%</small>` : '--';
    const gpuTempTxt = d.gpuTemp != null ? `${d.gpuTemp}<small>°C</small>` : '--';
    const gpuPwrTxt = d.gpuPowerW != null ? `${d.gpuPowerW}<small>W</small>` : '--';
    const gpuClkTxt = d.gpuClockMhz != null ? `${d.gpuClockMhz}<small>MHz</small>` : '--';
    const vramTxt = d.vramUsedGb != null ? `${Number(d.vramUsedGb).toFixed(2)}<small>GB</small>` : '--';

    const cpuTitle = d.cpuName || 'CPU';
    const cpuPctTxt = d.cpuPct != null ? `${d.cpuPct}<small>%</small>` : '--';
    const cpuTempTxt = d.cpuTemp != null ? `${d.cpuTemp}<small>°C</small>` : '--';
    const cpuPwrTxt = d.cpuPowerW != null ? `${d.cpuPowerW}<small>W</small>` : '--';
    const cpuClkTxt = d.cpuClockMhz != null ? `${d.cpuClockMhz}<small>MHz</small>` : '--';
    const ramTxt = d.ramUsedGb != null ? `${Number(d.ramUsedGb).toFixed(2)}<small>GB</small>` : `${d.ramPct || 0}<small>%</small>`;

    const icoGauge = '<svg class="hud-card-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 14l4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/></svg>';
    const icoGpu = '<svg class="hud-card-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="9" cy="12" r="2.5"/><path d="M15 10h3M15 14h3"/></svg>';
    const icoCpu = '<svg class="hud-card-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/></svg>';

    hud.className = 'hud-stack';
    hud.innerHTML = `
      <section class="hud-card">
        <div class="hud-card-head">
          ${icoGauge}
          <span class="hud-card-title">FRAMERATE</span>
          ${apiTag}
        </div>
        <div class="hud-fps-grid">
          <div class="hud-fps-main">
            <span class="hud-fps-val ${fpsTone(d.fps)}">${esc(fpsText)}</span>
            <span class="hud-fps-lbl">FPS</span>
          </div>
          <div class="hud-fps-side">
            <div class="hud-stat-mini">
              <b>${esc(fps1LowTxt)}</b>
              <span>1% LOW</span>
            </div>
            <div class="hud-stat-mini">
              <b>${esc(fpsAvgTxt)}</b>
              <span>AVG FPS</span>
            </div>
          </div>
        </div>
        <div class="hud-ft-head">
          <span>FRAMETIME</span>
          <b>${esc(ftShort)}</b>
        </div>
        <div class="hud-graph-wrap">${buildSparkline(d.frametimeHistory)}</div>
      </section>

      <section class="hud-card">
        <div class="hud-card-head">
          ${icoGpu}
          <span class="hud-card-title">${esc(gpuTitle)}</span>
        </div>
        <div class="hud-cells hud-cells-3">
          <div class="hud-cell"><b>${gpuPctTxt}</b><span>USO</span></div>
          <div class="hud-cell"><b class="${tempTone(d.gpuTemp)}">${gpuTempTxt}</b><span>TEMP</span></div>
          <div class="hud-cell"><b>${gpuPwrTxt}</b><span>PWR</span></div>
        </div>
        <div class="hud-cells hud-cells-2">
          <div class="hud-cell"><b>${gpuClkTxt}</b><span>CLOCK</span></div>
          <div class="hud-cell"><b>${vramTxt}</b><span>VRAM</span></div>
        </div>
      </section>

      <section class="hud-card">
        <div class="hud-card-head">
          ${icoCpu}
          <span class="hud-card-title">${esc(cpuTitle)}</span>
        </div>
        <div class="hud-cells hud-cells-3">
          <div class="hud-cell"><b>${cpuPctTxt}</b><span>USO</span></div>
          <div class="hud-cell"><b class="${tempTone(d.cpuTemp)}">${cpuTempTxt}</b><span>TEMP</span></div>
          <div class="hud-cell"><b>${cpuPwrTxt}</b><span>PWR</span></div>
        </div>
        <div class="hud-cells hud-cells-2">
          <div class="hud-cell"><b>${cpuClkTxt}</b><span>CLOCK</span></div>
          <div class="hud-cell"><b>${ramTxt}</b><span>RAM</span></div>
        </div>
      </section>
    `;
  }

  if (window.perfOverlay && typeof window.perfOverlay.onUpdate === 'function') {
    window.perfOverlay.onUpdate(render);
  }
  // Expose for headless preview / verification
  window.__renderPerfOverlay = render;
})();
