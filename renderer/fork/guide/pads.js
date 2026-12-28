// [FORK] A posição no Guia é independente do índice da Gamepad API.
(() => {
  'use strict';
  const profiles = Array.from({ length: 4 }, () => ({ type: '', device: 'auto' }));
  let player = 0,
    dispose = null,
    testing = false;
  function stop() {
    dispose?.();
    dispose = null;
    testing = false;
  }
  function devices(native) {
    const list = [];
    for (const p of navigator.getGamepads?.() || [])
      if (p) list.push({ id: String(p.index), name: p.id, pad: p });
    // Não confundir o índice do Chromium com o slot XInput do padwatch.
    for (const p of native) list.push({ id: 'native' + p.slot, name: p.name, native: p });
    return list;
  }
  function assigned(list, index) {
    const id = profiles[index].device;
    if (id === 'auto')
      return list.find((d) => d.native?.player === index + 1) || list.find((d) => d.pad?.index === index);
    return list.find((d) => d.id === id);
  }
  function model(dev) {
    return /054c|dualsense|playstation|wireless controller/i.test(dev?.name || '')
      ? 'DualSense'
      : /nintendo|joy-con|pro controller/i.test(dev?.name || '')
        ? 'Pro Controller'
        : 'Xbox';
  }
  function rows(view, ctx) {
    const { addRow, htmlParts, sys, guideApi, openSubView, leaveSubView, showToast } = ctx;
    const list = devices(sys.pads);
    if (!view) {
      let shown = 0;
      profiles.forEach((p, index) => {
        const dev = assigned(list, index);
        if (!dev && p.device !== 'keys') return; // só mostra controles realmente conectados (ou Teclado escolhido)
        shown++;
        addRow({
          id: 'player' + index,
          icon: 'tabPads',
          label: 'Controle ' + (index + 1),
          sub: dev?.name || (p.device === 'keys' ? 'Teclado' : ''),
          badge: dev ? 'Conectado' : 'Teclado',
          badgeConn: !!dev,
          chevron: true,
          onChoose: () => {
            player = index;
            openSubView('controller');
          },
        });
      });
      if (!shown) {
        htmlParts.push('<div class="empty-hint">Nenhum controle conectado. Conecte via USB, dongle ou Bluetooth para configurar.</div>');
      }
      return;
    }
    const p = profiles[player],
      dev = assigned(list, player),
      type = p.type || model(dev);
    document.getElementById('bladeTitle').textContent = 'Controle ' + (player + 1);
    document.getElementById('bladeSub').textContent = dev
      ? 'Conectado'
      : p.device === 'keys'
        ? 'Teclado'
        : 'Desconectado';
    addRow({
      id: 'pad-back',
      icon: 'back',
      label: 'Voltar',
      onChoose: () => (view === 'controller' ? leaveSubView() : openSubView('controller')),
    });
    if (!dev && p.device !== 'keys') {
      htmlParts.push('<div class="empty-hint">Este controle foi desconectado. Conecte um controle para configurar ou testar.</div>');
      return;
    }
    if (view === 'padTypes' || view === 'padDevices') {
      const types = [
        'Pro Controller',
        'Joy-Con em par',
        'Joy-Con esquerdo',
        'Joy-Con direito',
        ...(player === 0 ? ['Modo portátil'] : []),
        'Xbox',
        'DualSense',
      ];
      const options =
        view === 'padTypes'
          ? types.map((name) => ({ name, id: name }))
          : [{ id: 'auto', name: 'Automático' }, { id: 'keys', name: 'Teclado' }, ...list];
      options.forEach(({ id, name }) =>
        addRow({
          id: 'option' + id,
          label: name,
          badge: (view === 'padTypes' ? type : p.device) === id ? 'Selecionado' : '',
          onChoose: () => {
            if (view === 'padTypes') p.type = id;
            else p.device = id;
            openSubView('controller');
          },
        }),
      );
      return;
    }
    addRow({
      id: 'pad-type',
      label: 'Tipo de controle',
      badge: type,
      chevron: true,
      onChoose: () => openSubView('padTypes'),
    });
    addRow({
      id: 'pad-device',
      label: 'Dispositivo',
      sub: dev?.name || (p.device === 'keys' ? 'Teclado' : 'Nenhum controle detectado'),
      chevron: true,
      onChoose: () => openSubView('padDevices'),
    });
    htmlParts.push('<div class="pad-preview"></div>');
    if (dev || p.device === 'keys')
      addRow({
        id: 'pad-test',
        label: 'Testar botões',
        icon: 'tabPads',
        onChoose: () => {
          testing = true;
          showToast('Use o Guia ou Esc para sair do teste');
        },
      });
    if (dev?.native || dev?.pad?.vibrationActuator?.playEffect)
      addRow({
        id: 'pad-rumble',
        label: 'Testar vibração',
        icon: 'tabPads',
        onChoose: async () => {
          try {
            const ok = dev.native
              ? (await guideApi.rumble(dev.native.slot)).ok
              : (await dev.pad.vibrationActuator.playEffect('dual-rumble', {
                  duration: 320,
                  strongMagnitude: 0.65,
                  weakMagnitude: 0.45,
                })) === 'complete';
            showToast(ok ? 'Teste de vibração enviado' : 'Vibração indisponível');
          } catch {
            showToast('Vibração indisponível');
          }
        },
      });
  }
  function mount(doc, native) {
    const card = doc.querySelector('.pad-preview');
    if (!card) return;
    const dev = assigned(devices(native), player);
    dispose = buildPad(doc, card, player, {
      type: profiles[player].type || model(dev),
      device: dev?.id || profiles[player].device,
    });
  }
  function intercept(btn, down) {
    if (!testing) return false;
    if (down && (btn === 'home' || btn === 'cancel')) testing = false;
    return true;
  }
  window.OrbitalsPads = { rows, mount, stop, intercept, isTesting: () => testing };
  function buildPad(doc, card, n, slot) {
    let report = null,
      timer,
      stopped = false;
    async function sample() {
      try {
        report = await window.home.guide.padSample(Number(slot.device.slice(6)));
      } catch {
        report = null;
      }
      if (!stopped) timer = setTimeout(sample, 40);
    }
    if (slot.device.startsWith('native') && window.home.guide.padSample) sample();
    const get = () =>
      report || (/^\d+$/.test(slot.device) ? navigator.getGamepads?.()[Number(slot.device)] : null);
    const ps = slot.type === 'DualSense',
      sw = !ps && slot.type !== 'Xbox',
      joy = sw && slot.type !== 'Pro Controller';
    const names = sw
      ? ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+', 'L3', 'R3', '↑', '↓', '←', '→', '⌂']
      : ps
        ? [
            '×',
            '○',
            '□',
            '△',
            'L1',
            'R1',
            'L2',
            'R2',
            'Criar',
            'Opções',
            'L3',
            'R3',
            '↑',
            '↓',
            '←',
            '→',
            'PS',
          ]
        : [
            'A',
            'B',
            'X',
            'Y',
            'LB',
            'RB',
            'LT',
            'RT',
            'Exibir',
            'Menu',
            'LS',
            'RS',
            '↑',
            '↓',
            '←',
            '→',
            'Xbox',
          ];
    card.style.cssText = 'padding:5px;flex:none';
    card.innerHTML =
      '<div class="pad-caption"><strong></strong><span id="charge"></span></div><canvas aria-label="Prévia do controle"></canvas><div id="press"></div>';
    const canvas = card.querySelector('canvas'),
      press = card.querySelector('#press'),
      charge = card.querySelector('#charge');
    const c = canvas.getContext('2d'),
      hits = [];
    canvas.width = 1230;
    canvas.height = 810;
    canvas.style.width = '100%';
    const light = '#f4f6fa',
      ink = '#10141c',
      green = '#71ecc0';
    function grad(y, h, ...colors) {
      const g = c.createLinearGradient(0, y, 0, y + h);
      colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
      return g;
    }
    function fill(p, f, s, w = 1) {
      if (f) {
        c.fillStyle = f;
        c.fill(p);
      }
      if (s) {
        c.lineWidth = w;
        c.strokeStyle = s;
        c.stroke(p);
      }
    }
    function path(d, ...a) {
      fill(new Path2D(d), ...a);
    }
    function rect(x, y, w, h, r, ...a) {
      const p = new Path2D();
      p.roundRect(x, y, w, h, r);
      fill(p, ...a);
    }
    function circ(x, y, r, ...a) {
      const p = new Path2D();
      p.arc(x, y, r, 0, Math.PI * 2);
      fill(p, ...a);
    }
    function text(t, x, y, z, col) {
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = '600 ' + z + 'px Arial';
      c.fillStyle = col;
      c.fillText(t, x, y + 0.6);
    }
    function local(x, y, fn, angle = 0, scale = 1) {
      c.save();
      c.translate(x, y);
      c.rotate(angle);
      c.scale(scale, scale);
      fn();
      c.restore();
    }
    function hit(id, x, y, r, w = r) {
      const p = c.getTransform().transformPoint({ x, y });
      hits.push({
        id,
        x: p.x,
        y: p.y,
        r: r * Math.hypot(c.getTransform().a, c.getTransform().b),
        w: w * Math.hypot(c.getTransform().a, c.getTransform().b),
      });
    }
    const held = new Set(),
      map = {
        KeyJ: 0,
        KeyK: 1,
        KeyU: 2,
        KeyI: 3,
        ArrowUp: 12,
        ArrowDown: 13,
        ArrowLeft: 14,
        ArrowRight: 15,
        KeyQ: 4,
        KeyE: 5,
        KeyZ: 6,
        KeyC: 7,
      };
    let frame,
      mouse = -1,
      prev = '',
      drag = null;
    function keyboard(e) {
      if (testing && slot.device === 'keys' && e.code in map && e.target.tagName !== 'SELECT') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.type === 'keydown') held.add(map[e.code]);
        else held.delete(map[e.code]);
      }
    }
    for (const d of [document, doc])
      for (const t of ['keydown', 'keyup']) d.addEventListener(t, keyboard, true);
    function point(e) {
      const b = canvas.getBoundingClientRect();
      return [
        (canvas.width * (e.clientX - b.left)) / b.width,
        (canvas.height * (e.clientY - b.top)) / b.height,
      ];
    }
    canvas.onpointerdown = (e) => {
      const [x, y] = point(e),
        h = hits.find((a) => Math.hypot((x - a.x) / a.w, (y - a.y) / a.r) < 1.1);
      if (!h) return;
      canvas.setPointerCapture(e.pointerId);
      mouse = h.id;
      if ([10, 11].includes(mouse)) drag = h;
    };
    canvas.onpointermove = (e) => {
      if (!drag) return;
      const [x, y] = point(e),
        a = x - drag.x,
        b = y - drag.y,
        k = Math.max(drag.r, Math.hypot(a, b));
      drag.ax = a / k;
      drag.ay = b / k;
    };
    function reset() {
      mouse = -1;
      drag = null;
      held.clear();
    }
    canvas.onlostpointercapture = canvas.onpointerup = canvas.onpointercancel = reset;
    window.addEventListener('blur', reset);
    function draw() {
      frame = requestAnimationFrame(draw);
      const pad = get(),
        values = names.map((_, j) => (held.has(j) || mouse === j ? 1 : pad?.buttons[j]?.value || 0));
      const axes = [0, 1, 2, 3].map((j) => {
        const v = drag?.id === 10 + (j >> 1) ? (j % 2 ? drag.ay : drag.ax) || 0 : pad?.axes[j] || 0;
        return Math.abs(v) < 0.06 ? 0 : Math.round(v * 100) / 100;
      });
      if (joy && /esquerdo|direito/.test(slot.type)) {
        const i = slot.type.includes('esquerdo') ? 0 : 2;
        const sign = i === 0 ? -1 : 1;
        if (!drag) [axes[i], axes[i + 1]] = [-sign * axes[i + 1], sign * axes[i]];
      }
      const sig = JSON.stringify([values, axes, pad?.id, pad?.battery]);
      if (sig === prev) return;
      prev = sig;
      hits.length = 0;
      c.resetTransform();
      c.clearRect(0, 0, 1230, 810);
      c.setTransform(3, 0, 0, 3, 615, 405);
      c.lineJoin = 'round';
      c.lineCap = 'round';
      const on = (j) => values[j] > 0.05;
      function key(j, x, y, r, label = names[j], col = light) {
        hit(j, x, y, r);
        const pale = ps && j < 4;
        circ(x, y + 1, r + 1.7, '#080b10', '#ffffff30');
        circ(x, y + 1, r, on(j) ? '#218d71' : '#11151c');
        y += on(j) ? 1.2 : -0.9;
        circ(
          x,
          y,
          r - 0.35,
          on(j)
            ? green
            : pale
              ? grad(y - r, 2 * r, '#fff', '#c2c9d2')
              : grad(y - r, 2 * r, '#454c57', '#252932', '#1a1e25'),
          on(j) ? '#b1ffdb' : pale ? '#a7afbb' : '#656e7a',
          0.85,
        );
        if (ps && j === 2) rect(x - 5, y - 5, 10, 10, 0.5, null, ink, 1.4);
        else text(label, x, y, r * (ps && j < 4 ? 1.38 : 1.15), on(j) || pale ? ink : col);
      }
      function stick(j, x, y, r) {
        hit(j, x, y, r * 1.32);
        circ(x, y, r * 1.39, grad(y - r, r * 2, '#0a0c11', '#515761'), '#171a20', 1.6);
        circ(x, y, r * 1.22, '#101319', '#080b0f');
        const k = (j - 10) * 2;
        if (drag?.id === j && joy && /esquerdo|direito/.test(slot.type)) {
          const sign = j === 10 ? -1 : 1;
          x += sign * axes[k + 1] * r * 0.38;
          y -= sign * axes[k] * r * 0.38;
        } else {
          x += axes[k] * r * 0.38;
          y += axes[k + 1] * r * 0.38;
        }
        circ(x, y + 2, r + 1, '#080a0e');
        circ(x, y, r, on(j) ? green : grad(y - r, r * 2, '#666e78', '#343b44', '#1b2028'), '#090d13', 1.2);
        circ(x, y, r * 0.87, '#252a31', '#969fa9', 0.65);
        for (let m = 0; m < 48; m++) {
          const a = (m * Math.PI) / 24;
          circ(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92, r * 0.017, '#10141c');
        }
        circ(
          x,
          y,
          r * 0.75,
          grad(y - r, r * 2, '#15191e', '#30353e', '#484f58'),
          on(j) ? green : '#10141c',
          1.3,
        );
        if (axes[k] || axes[k + 1]) circ(x, y, 2.6, green);
      }
      function face(x, y, d, r, left = false) {
        for (let m = 0; m < 4; m++) {
          const id = left ? [13, 15, 14, 12][m] : m;
          key(
            id,
            x + [0, d, -d, 0][m],
            y + [d, 0, 0, -d][m],
            r,
            left ? ['▼', '▶', '◀', '▲'][m] : names[id],
            sw || ps ? light : ['#a5e560', '#ff7071', '#6fb9ff', '#ffd54c'][m],
          );
        }
      }
      function shoulder(j, x, y, w) {
        hit(j, x, y, 9, w * 0.58);
        rect(
          x - w / 2,
          y - 7,
          w,
          16,
          [8, 8, 3, 3],
          on(j) ? green : grad(y - 7, 15, '#525964', '#20242a'),
          ink,
          1.6,
        );
        text(names[j], x, y, 10, on(j) ? ink : light);
      }
      function cross(x, y) {
        local(x, y, () => {
          if (!sw) circ(0, 0, 33, ps ? '#b6bec9' : '#20232b', ps ? '#a1a8b2' : '#101219');
          if (!ps) path('M-10 -29H10V-10H29V10H10V29H-10V10H-29V-10H-10Z', '#303641', ink, 3);
          for (let m = 0; m < 4; m++)
            local(
              0,
              0,
              () => {
                const id = [12, 15, 13, 14][m];
                hit(id, 0, -18, 13);
                path(
                  ps ? 'M-10 -26Q0 -31 10 -26V-12L0 -3L-10 -12Z' : 'M-9 -28H9V-9L0 0L-9 -9Z',
                  on(id) ? green : ps ? '#e3e6ec' : grad(-29, 26, '#515866', '#292e36'),
                  ps ? '#777f89' : null,
                );
                path('M-4 -18L0 -22L4 -18Z', ps || on(id) ? ink : '#c1c6ce');
              },
              (m * Math.PI) / 2,
            );
        });
      }
      if (joy) {
        const portable = slot.type === 'Modo portátil',
          solo = slot.type.includes('esquerdo') || slot.type.includes('direito');
        if (portable) {
          rect(-145, -86, 290, 172, 9, '#161a21', '#525965', 2);
          rect(-130, -73, 260, 146, 3, grad(-73, 146, '#243245', '#101722'));
          rect(-23, -82, 46, 2, 1, '#444a53');
        }
        for (let j = 0; j < 2; j++) {
          const s = j ? 1 : -1;
          if (solo && j !== Number(slot.type.includes('direito'))) continue;
          local(
            solo ? 0 : s * (portable ? 171 : 59),
            0,
            () => {
              shoulder(6 + j, 0, -109, 36);
              shoulder(4 + j, 0, -93, 46);
              c.save();
              c.scale(s, 1);
              path(
                'M-24 -86H-5Q26 -86 26 -53V53Q26 86 -5 86H-24Z',
                j
                  ? grad(-86, 172, '#ff7567', '#f14a40', '#c93636')
                  : grad(-86, 172, '#51dcf7', '#15b9df', '#0692b7'),
                ink,
                1.5,
              );
              rect(-29, -81, 5, 162, 2, '#303741', ink);
              if (!portable) {
                for (const a of [-45, 45]) rect(-30, a - 10, 4, 20, 2, j ? '#ff6351' : '#36c9ee');
                for (let k = 0; k < 4; k++) circ(-27, -9 + k * 6, 1.3, k === n ? green : '#15181d');
              }
              c.restore();
              const upright = solo ? (s * Math.PI) / 2 : 0;
              local(-s * 13, -68, () => key(8 + j, 0, 0, 6.6), upright);
              stick(10 + j, 0, j ? 20 : -39, 13.8);
              face(0, j ? -39 : 19, 15.3, 6.8, !j);
              if (j) key(16, -10, 55, 8, '⌂');
              else {
                rect(4, 48, 13, 13, 2, ink);
                circ(10.5, 54.5, 4, '#343943');
              }
            },
            solo ? (s * Math.PI) / 2 : 0,
            solo ? 1.58 : portable ? 1 : 1.08,
          );
        }
      } else {
        for (let j = 0; j < 2; j++) {
          const s = j ? 1 : -1;
          shoulder(6 + j, s * 105, -115, 48);
          shoulder(4 + j, s * 107, -99, 76);
        }
        const outline = ps
          ? 'M0 -92 C60 -92 113 -116 149 -73 C174 -43 188 71 170 102 Q153 125 130 96 L95 49 Q84 38 66 40 H-66 Q-84 38 -95 49 L-130 96 Q-153 125 -170 102 C-188 71 -174 -43 -149 -73 C-113 -116 -60 -92 0 -92Z'
          : sw
            ? 'M0 -89 C51 -89 113 -112 144 -78 C163 -56 182 36 182 77 C182 117 140 124 120 97 L81 45 Q74 37 59 37 H-59 Q-74 37 -81 45 L-120 97 C-140 124 -182 117 -182 77 C-182 36 -163 -56 -144 -78 C-113 -112 -51 -89 0 -89Z'
            : 'M0 -89 C66 -89 127 -116 152 -65 C171 -19 185 66 172 97 Q154 125 124 94 L79 46 Q69 37 52 37 H-52 Q-69 37 -79 46 L-124 94 Q-154 125 -172 97 C-185 66 -171 -19 -152 -65 C-127 -116 -66 -89 0 -89Z';
        local(0, 8, () => {
          path(
            outline,
            ps
              ? grad(-100, 210, '#fff', '#e2e6eb', '#aeb8c7')
              : grad(-105, 220, '#555d69', '#343b46', '#252b35'),
            '#0b0d12',
            2,
          );
          c.save();
          c.clip(new Path2D(outline));
          for (const sign of [-1, 1]) {
            c.save();
            c.scale(sign, 1);
            if (sw)
              path(
                'M165 -55 Q150 -13 85 49 L105 125H196V-55Z',
                grad(-50, 164, '#303640', '#151920'),
                '#11161e',
                2,
              );
            else if (!ps) path('M167 -22Q152 44 110 85', '', '#161a21', 1.5);
            c.restore();
          }
          c.restore();
          if (ps) {
            path(
              'M-79 -78 C-57 -34 -83 1 -144 98 L-70 41H70L144 98 C83 1 57 -34 79 -78Z',
              '#1d2128',
              '#434b57',
            );
            path(
              'M-75 -90 Q0 -94 75 -90 L61 -29 Q59 -23 51 -23 H-51 Q-59 -23 -61 -29Z',
              grad(-90, 66, '#f3f5f8', '#c6ced8'),
              '#609cff',
              2,
            );
            for (let i = -4; i <= 4; i++) for (let j = 0; j < 3; j++) circ(i * 4, -17 + j * 4, 1, '#08090b');
            rect(-9, 21, 18, 4, 2, '#767d87');
          }
          const y = ps ? -42 : -50;
          face(ps ? 116 : sw ? 105 : 105, y, ps ? 27 : sw ? 31 : 29, ps ? 12 : sw ? 14.5 : 13);
          cross(ps ? -116 : -61, ps ? -42 : 7);
          stick(10, ps ? -53 : -111, ps ? 6 : -49, ps ? 22 : 24);
          stick(11, 52, 6, ps ? 22 : 24);
          for (let j = 0; j < 2; j++) {
            const s = j ? 1 : -1;
            key(
              8 + j,
              s * (ps ? 85 : sw ? 47 : 29),
              ps ? -71 : sw ? -61 : -40,
              ps ? 6 : 9,
              sw ? names[8 + j] : j ? '≡' : '▣',
            );
          }
          if (sw) {
            rect(-32, -33, 18, 18, 3, ink);
            circ(-23, -24, 6, '#414852');
            key(16, 23, -24, 11, '⌂');
            for (let j = 0; j < 4; j++) circ(-10 + j * 7, 26, 1.8, j === n ? green : ink);
          } else if (ps) key(16, 0, 6, 9, 'PS');
          else {
            key(16, 0, -68, 13, 'X');
            rect(-11, -17, 22, 10, 5, '#17191e');
            text('↑', 0, -12, 9, light);
          }
        });
      }
      const active = [...new Set(hits.map((h) => h.id))]
        .filter(on)
        .map((j) => names[j] + ([6, 7].includes(j) ? ' ' + Math.round(values[j] * 100) + '%' : ''));
      for (let j = 0; j < 2; j++)
        if (hits.some((h) => h.id === 10 + j) && (axes[j * 2] || axes[j * 2 + 1]))
          active.push(j ? 'Analógico direito' : 'Analógico esquerdo');
      card.querySelector('strong').textContent = slot.type;
      charge.textContent = pad
        ? ['Sem carga', 'Carga baixa', 'Carga média', 'Carga cheia', 'Com fio'][pad.battery] ||
          'Bateria indisponível'
        : '';
      press.textContent =
        active.join(' + ') || (pad || slot.device === 'keys' ? 'Pressione um botão' : 'Prévia do modelo');
    }
    draw();
    return () => {
      stopped = true;
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      window.removeEventListener('blur', reset);
      for (const d of [document, doc])
        for (const t of ['keydown', 'keyup']) d.removeEventListener(t, keyboard, true);
    };
  }
})();
