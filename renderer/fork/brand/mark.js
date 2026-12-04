'use strict';

// [FORK] Orbitals symbol (Constelação Aurora, variante A do LOGO-INTRO-PLAN), drawn from one geometry.
// The static logo files (svg/png/ico, via scripts/fork/gerar-logo.js) and the opening's animated
// layers all come from here, so the last frame of the opening is exactly the static logo.
(root => {
  const VB = 240;
  const C = {
    plate: '#0f3d37', plateHi: '#14524a',
    ring: ['#7af2d6', '#3ddbb6', '#22b996'],
    buttons: {
      top:    { face: '#35d4b0', hi: '#74f3d4', side: '#1c9479' },
      left:   { face: '#f2ede6', hi: '#ffffff', side: '#c3b9ab' },
      right:  { face: '#8b7bef', hi: '#b2a7fb', side: '#5a49c0' },
      bottom: { face: '#f16d83', hi: '#ff9cad', side: '#bd4156' }
    },
    dpad: { face: '#f2ede6', hi: '#ffffff', side: '#bfb5a7' }
  };

  // Orbit ellipse: major axis from lower-left to upper-right, open at the lower-left where the D-pad sits.
  const ORBIT = { cx: 124, cy: 122, rx: 102, ry: 58, rot: -32 };
  const RING = { from: 202, to: 518, wMin: 1.6, wMax: 15, peak: 0.6 };
  const CLUSTER = { cx: 122, cy: 115, d: 41, r: 28 };
  const DPAD = { x: 43, y: 172, s: 1.05 };
  const BUTTONS = ['top', 'left', 'right', 'bottom'];

  const rad = d => d * Math.PI / 180;
  let uid = 0;

  function orbitPoint(tDeg) {
    const t = rad(tDeg), th = rad(ORBIT.rot);
    const x = ORBIT.rx * Math.cos(t), y = ORBIT.ry * Math.sin(t);
    return [ORBIT.cx + x * Math.cos(th) - y * Math.sin(th), ORBIT.cy + x * Math.sin(th) + y * Math.cos(th)];
  }

  // Arc with variable width (thin tips, thick near `peak`), as a smooth polygon.
  function ringPath() {
    const N = 160, outer = [], inner = [];
    for (let i = 0; i <= N; i++) {
      const s = i / N, t = RING.from + (RING.to - RING.from) * s;
      const p = orbitPoint(t), a = orbitPoint(t - 0.5), b = orbitPoint(t + 0.5);
      let nx = -(b[1] - a[1]), ny = b[0] - a[0];
      const len = Math.hypot(nx, ny) || 1; nx /= len; ny /= len;
      let k = s < RING.peak ? Math.sin((s / RING.peak) * Math.PI / 2) : Math.cos(((s - RING.peak) / (1 - RING.peak)) * Math.PI / 2);
      k = Math.pow(Math.max(0, k), 0.85);
      const w = RING.wMin + (RING.wMax - RING.wMin) * k;
      outer.push([p[0] + nx * w / 2, p[1] + ny * w / 2]);
      inner.push([p[0] - nx * w / 2, p[1] - ny * w / 2]);
    }
    const f = q => q[0].toFixed(2) + ' ' + q[1].toFixed(2);
    return 'M' + outer.map(f).join('L') + 'L' + inner.reverse().map(f).join('L') + 'Z';
  }

  function buttonPos(key) {
    const { cx, cy, d } = CLUSTER;
    return { top: [cx, cy - d], left: [cx - d, cy], right: [cx + d, cy], bottom: [cx, cy + d] }[key];
  }

  function defs(p, flat) {
    const btn = BUTTONS.map(k => { const c = C.buttons[k]; return `
      <radialGradient id="${p}b-${k}" cx="36%" cy="30%" r="78%">
        <stop offset="0%" stop-color="${c.hi}"/><stop offset="62%" stop-color="${c.face}"/><stop offset="100%" stop-color="${c.face}"/>
      </radialGradient>`; }).join('');
    return `<defs>
      <linearGradient id="${p}ring" gradientUnits="userSpaceOnUse" x1="30" y1="190" x2="225" y2="60">
        <stop offset="0%" stop-color="${C.ring[2]}"/><stop offset="55%" stop-color="${C.ring[1]}"/><stop offset="100%" stop-color="${C.ring[0]}"/>
      </linearGradient>
      <linearGradient id="${p}plate" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${C.plateHi}"/><stop offset="100%" stop-color="${C.plate}"/>
      </linearGradient>
      <radialGradient id="${p}dpad" cx="35%" cy="30%" r="80%">
        <stop offset="0%" stop-color="${C.dpad.hi}"/><stop offset="70%" stop-color="${C.dpad.face}"/>
      </radialGradient>
      ${btn}
      ${flat ? '' : `<filter id="${p}soft" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="3.2"/></filter>`}
    </defs>`;
  }

  // Each piece is SVG markup without the <svg> wrapper, so it can be a layer or part of the whole mark.
  // opts.flat: no shadow/highlight (for 32 px and below). opts.mono: one colour (silhouette / mask).
  function pieces(opts = {}) {
    const flat = !!opts.flat, mono = opts.mono || null;
    const p = (opts.idPrefix || 'om') + (++uid) + '-';
    const out = { defs: defs(p, flat), order: [] };
    const add = (name, body, origin) => { out[name] = body; out.order.push({ name, origin }); };

    add('ring', `<path d="${ringPath()}" fill="${mono || `url(#${p}ring)`}"/>`, [ORBIT.cx, ORBIT.cy]);

    const { cx, cy, r } = CLUSTER, s = 64;
    add('plate', `<rect x="${cx - s / 2}" y="${cy - s / 2 + 2}" width="${s}" height="${s}" rx="12" transform="rotate(45 ${cx} ${cy + 2})" fill="${mono || `url(#${p}plate)`}"/>`, [cx, cy]);

    for (const k of BUTTONS) {
      const [x, y] = buttonPos(k), c = C.buttons[k];
      let body;
      if (mono) body = `<circle cx="${x}" cy="${y + 2}" r="${r}" fill="${mono}"/><circle cx="${x}" cy="${y}" r="${r}" fill="${mono}"/>`;
      else if (flat) body = `<circle cx="${x}" cy="${y + 2.5}" r="${r}" fill="${c.side}"/><circle cx="${x}" cy="${y}" r="${r}" fill="${c.face}"/>`;
      else body = `
        <circle cx="${x + 1.5}" cy="${y + 9}" r="${r}" fill="#02060a" opacity=".55" filter="url(#${p}soft)"/>
        <circle cx="${x}" cy="${y + 4.5}" r="${r}" fill="${c.side}"/>
        <circle cx="${x}" cy="${y}" r="${r}" fill="url(#${p}b-${k})"/>
        <path d="M${x - r * 0.72} ${y - r * 0.38} A${r * 0.86} ${r * 0.86} 0 0 1 ${x + r * 0.2} ${y - r * 0.84}" stroke="#fff" stroke-opacity=".32" stroke-width="2.2" stroke-linecap="round" fill="none"/>`;
      add('btn-' + k, body, [x, y]);
    }

    const { x, y, s: sc } = DPAD;
    const L = 40 * sc, W = 15 * sc, rr = 4 * sc;
    const cross = (dy, fill) => `<rect x="${x - W / 2}" y="${y - L / 2 + dy}" width="${W}" height="${L}" rx="${rr}" fill="${fill}"/><rect x="${x - L / 2}" y="${y - W / 2 + dy}" width="${L}" height="${W}" rx="${rr}" fill="${fill}"/>`;
    let dpad;
    if (mono) dpad = cross(2, mono) + cross(0, mono);
    else if (flat) dpad = cross(2.5, C.dpad.side) + cross(0, C.dpad.face);
    else dpad = `<g filter="url(#${p}soft)" opacity=".6">${cross(8, '#02060a')}</g>${cross(4, C.dpad.side)}${cross(0, `url(#${p}dpad)`)}`;
    add('dpad', dpad, [x, y]);
    return out;
  }

  function svg(inner, defsStr, attrs = '') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VB} ${VB}" ${attrs}>${defsStr}${inner}</svg>`;
  }

  function markSVG(opts = {}) {
    const pc = pieces(opts);
    return svg(pc.order.map(o => pc[o.name]).join(''), pc.defs, opts.attrs || '');
  }

  const api = Object.freeze({ VB, pieces, svg, markSVG, buttonPos, orbitPoint });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ORBITALS_MARK = api;
})(typeof window !== 'undefined' ? window : globalThis);
