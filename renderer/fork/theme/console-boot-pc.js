'use strict';
// [FORK] Abertura de PC. O palco compartilhado controla o tempo e libera os recursos.
(function (root) {
  function canvas(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    return c;
  }
  function randomStream(seed) {
    return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  }
  function circle(g, col, x, y, r) {
    g.fillStyle = col;
    g.beginPath();
    g.arc(x, y, r, 0, 2 * Math.PI);
    g.fill();
  }
  function title(g, s, x, y, size, col = '#fffbec', space = 0, font = 'Arial', weight = 750) {
    g.letterSpacing = space + 'px';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = weight + ' ' + size + 'px ' + font;
    g.fillStyle = col;
    g.fillText(s, x, y);
  }
  function gradient(g, x, y, r, colors) {
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    colors.forEach((c, i) => grd.addColorStop(i / (colors.length - 1), c));
    g.fillStyle = grd;
    g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }

  function build(S, C, o, redraw, isAlive) {
    const { THREE: T, RoundedBoxGeometry: RB } = root.BS3D;
    const m = ['steam', 'recomp', 'local'].indexOf(o.pc),
      accent = ['#50caff', '#91ffdb', '#ff9952'][m],
      secondary = ['#406eff', '#bc66ff', '#ff4431'][m];

    C.fov = 39;
    C.near = 0.01;
    C.far = 65;
    C.updateProjectionMatrix();
    const covers = Array.from({ length: m === 0 ? 7 : 1 }, (_, i) =>
      canvas(384, 544, (g, w, h) => {
        g.fillStyle = '#101829';
        g.fillRect(0, 0, w, h);
        gradient(g, w / 2, h / 3, h, [secondary + '66', '#10182900']);
        g.font = 'bold 30px Arial';
        g.textAlign = 'center';
        g.fillStyle = 'white';
        g.fillText(i ? 'ORBITALS' : o.title, w / 2, h / 2, w - 32);
      }),
    );
    const landscape = canvas(1024, 576, (g, w, h) => {
      g.fillStyle = '#101829';
      g.fillRect(0, 0, w, h);
      g.drawImage(covers[0], 309, 0, 406, h);
    });
    const pixelArt = canvas(96, 54, (g) => g.drawImage(landscape, 0, 0, 96, 54));
    // Até seis capas vizinhas, sem bloquear a primeira pintura.
    function load(url, apply) {
      if (typeof url !== 'string' || !/^(bsfile:\/\/local\/|data:image\/|blob:)/i.test(url)) return;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.onload = () => {
        if (!isAlive()) return;
        try {
          apply(img);
          redraw();
        } catch (e) {
          console.warn('[fork:pc] arte indisponível', e.name);
        }
      };
      img.src = url.startsWith('bsfile:') ? url + (url.includes('?') ? '&' : '?') + 't=768' : url;
    }
    function fit(g, img, w, h, crop) {
      const k = (crop ? Math.max : Math.min)(w / img.width, h / img.height);
      g.drawImage(img, (w - k * img.width) / 2, (h - k * img.height) / 2, k * img.width, k * img.height);
    }
    const add = (p, o, x = 0, y = 0, z = 0) => {
        p.add(o);
        o.position.set(x, y, z);
        return o;
      },
      group = (p, ...a) => add(p, new T.Group(), ...a);
    const solid = (color, metalness = 0.28, roughness = 0.42) =>
        new T.MeshStandardMaterial({ color, metalness, roughness }),
      flat = (color) => new T.MeshBasicMaterial({ color }),
      mesh = (p, g, b, ...a) => add(p, new T.Mesh(g, b), ...a);
    const shapes = {},
      box = (p, b, x, y, z, w, h, d, r = 0) => {
        let key = [w, h, d, r];
        return mesh(p, (shapes[key] ??= r ? new RB(w, h, d, 2, r) : new T.BoxGeometry(w, h, d)), b, x, y, z);
      };
    const tube = (p, b, x, y, z, r, d) => {
      let o = mesh(p, new T.CylinderGeometry(r, r, d, 48), b, x, y, z);
      o.rotation.x = Math.PI / 2;
      return o;
    };
    const hoop = (p, b, x, y, z, r, d) => mesh(p, new T.TorusGeometry(r, d, 8, 64), b, x, y, z);
    function paint(c, pix = false) {
      let t = new T.CanvasTexture(c);
      t.colorSpace = T.SRGBColorSpace;
      if (pix) t.magFilter = T.NearestFilter;
      else t.anisotropy = 4;
      return new T.MeshBasicMaterial({ map: t, transparent: true });
    }
    const panel = (p, b, x, y, z, w, h) => mesh(p, new T.PlaneGeometry(w, h), b, x, y, z);
    function cord(points, r = 0.024, b = black) {
      mesh(S, new T.TubeGeometry(new T.CatmullRomCurve3(points.map((a) => new T.Vector3(...a))), 55, r, 8), b);
    }
    const black = solid(0x10111a),
      iron = solid(0x394154, 0.65),
      silver = solid(0x9ba4ab, 0.74),
      ink = flat(0x050612),
      led = flat(accent),
      neon = flat(secondary),
      rnd = randomStream(741);
    function pool(x, z, w, d, col = '#000000', alpha = 0.95, y = 0.009) {
      let a = paint(canvas(128, 128, (g) => gradient(g, 64, 64, 64, [col, col + '88', col + '00'])));
      a.opacity = alpha;
      a.depthWrite = false;
      panel(S, a, x, y, z, w, d).rotation.x = -Math.PI / 2;
      return a;
    }
    S.background = new T.Color(0x090d1a);
    add(S, new T.HemisphereLight(0xddeaff, 0x8c7795, 1.05));
    add(S, new T.DirectionalLight(0xfff3dd, 2.2), -2, 7, 4);
    add(S, new T.DirectionalLight(accent, 2.6), 4, 3, -4);
    const back = add(S, new T.PointLight(secondary, 31, 10), 0, 2, -1.5),
      power = add(S, new T.PointLight(accent, 6, 5), 3.15, 2.4, 2.72);
    box(S, solid(0x161925), 0, -0.12, 0, 25, 0.24, 13);
    box(S, solid(0x1e2330), 0, 3, -3.6, 48, 15, 0.2);
    for (let x = -11; x < 21; x += 0.22) box(S, black, x, 3, -3.36, 0.135, 12, 0.2, 0.02);
    for (let x of [-6, -5.8, 5.6, 5.8]) box(S, x < 0 ? neon : led, x, 3, -3.17, 0.034, 11, 0.03);
    pool(0, -0.45, 12, 5, secondary, 0.35);
    pool(4, 1, 3, 6, accent, 0.24);
    box(S, black, 0, 2.32, 0, 5.68, 3.27, 0.19, 0.075);
    box(S, iron, 0, 2.32, -0.048, 5.7, 3.28, 0.095, 0.04);
    box(S, black, 0, 0.68, -0.19, 0.4, 1.29, 0.31, 0.06);
    box(S, iron, 0, 0.054, 0, 2.1, 0.1, 1.07, 0.045);
    pool(0, 0, 4.6, 2.8);
    box(S, led, 2.57, 0.742, 0.1, 0.084, 0.015, 0.01);
    const splash = paint(landscape),
      screen = panel(S, splash, 0, 2.34, 0.104, 5.5, 3.094);
    const idle = paint(
      canvas(1280, 720, (g, w, h) => {
        g.fillStyle = '#050917';
        g.fillRect(0, 0, w, h);
        gradient(g, 680, 360, 820, [secondary + '77', '#08091900']);
        for (let i = 0; i < 250; i++) circle(g, '#ffffff55', rnd() * w, rnd() * h, rnd() * 1.3);
        if (m === 2) {
          g.drawImage(covers[0], 508, 95, 264, 374);
          g.fillStyle = 'white';
          g.font = 'bold 38px Arial';
          g.textAlign = 'center';
          g.fillText(o.title, 640, 538, 1024);
          g.fillStyle = accent;
          g.beginPath();
          g.roundRect(515, 580, 250, 60, 30);
          g.fill();
          title(g, '▶', 640, 610, 24, '#14141d', 2);
        }
      }),
    );
    panel(S, idle, 0, 2.34, 0.101, 5.5, 3.094);
    // Gabinete, refrigeração, cabos e painel de vidro.
    const pc = group(S, 4.59, 0, -0.19),
      fans = [],
      halos = [];
    pc.rotation.y = 0.058;
    const graphite = solid(0x202533, 0.49, 0.31),
      fin = solid(0x61717e, 0.64, 0.31),
      rubber = solid(0x0c1018, 0.08, 0.64);
    const floorGlow = pool(4.13, 1.82, 2.6, 3.65, accent, 0.21, 0.015);
    pool(4.4, 0, 4.8, 5.5);
    pool(4.52, 0.12, 3.8, 4.53);
    pool(4.5, 1.27, 3.5, 1.35);
    const side = (x, y, z, w, h, mat) => {
      let a = panel(pc, mat, x, y, z, w, h);
      a.rotation.y = -Math.PI / 2;
      return a;
    };
    const axial = (x, y, z, r, d, b) => {
      let a = tube(pc, b, x, y, z, r, d);
      a.rotation.set(0, -Math.PI / 2, 0);
      return a;
    };
    const label = (s, c = '#ecf0fa') => paint(canvas(512, 80, (g) => title(g, s, 256, 40, 51, c, 7)));
    for (let x of [-0.74, 0.74]) for (let z of [-1.14, 1.14]) box(pc, rubber, x, 0.079, z, 0.28, 0.155, 0.4, 0.043);
    for (let y of [0.22, 3.66]) box(pc, graphite, 0, y, 0, 1.92, 0.19, 2.96, 0.045);
    for (let z of [-1.395, 1.35]) box(pc, black, 0, 1.94, z, 1.91, 3.36, 0.16, 0.023);
    box(pc, black, 0.82, 1.98, 0, 0.23, 3.4, 2.69);
    box(pc, graphite, 0, 0.56, 0, 1.82, 0.55, 2.65, 0.03);
    for (let i = 0; i < 26; i++) box(pc, rubber, -0.917, 0.586, -1.17 + 0.064 * i, 0.019, 0.258, 0.029, 0.008);
    side(-0.924, 0.55, 0.87, 0.57, 0.09, label('ORBITALS'));
    box(pc, black, 0.025, 2.2, -0.16, 0.105, 2.61, 2.24, 0.03);
    for (let i = 0; i < 25; i++) box(pc, fin, -0.19, 3.345, -1.14 + i * 0.092, 1.08, 0.285, 0.032);
    for (let z of [-0.87, -0.19, 0.49]) {
      box(pc, graphite, -0.22, 3.108, z, 1.16, 0.166, 0.65, 0.028);
      box(pc, led, -0.805, 3.098, z, 0.013, 0.021, 0.53);
    }
    for (let i = 0; i < 4; i++) {
      let z = 0.17 + i * 0.135;
      box(pc, iron, -0.195, 2.31, z, 0.32, 0.99, 0.083, 0.018);
      box(pc, i % 2 ? neon : led, -0.36, 2.33, z, 0.039, 0.91, 0.044, 0.017);
    }
    axial(-0.25, 2.37, -0.485, 0.365, 0.39, graphite);
    axial(-0.46, 2.37, -0.485, 0.32, 0.042, black);
    for (let r of [0.314, 0.265])
      hoop(pc, r > 0.3 ? led : neon, -0.49, 2.37, -0.485, r, 0.014).rotation.y = -Math.PI / 2;
    side(-0.501, 2.37, -0.485, 0.42, 0.086, label('CORE'));
    function braid(points, r, b) {
      mesh(pc, new T.TubeGeometry(new T.CatmullRomCurve3(points.map((a) => new T.Vector3(...a))), 40, r, 10), b);
    }
    for (let i of [0, 0.116])
      braid(
        [
          [-0.32, 2.34, -0.18],
          [-0.55, 2.26 + i, 0.18],
          [-0.68, 2.44 + i, 0.81],
          [-0.54, 2.96, 0.97 - i],
          [-0.35, 3.12, 0.94 - i],
        ],
        0.05,
        rubber,
      );
    box(pc, graphite, -0.386, 1.438, -0.102, 0.91, 0.456, 2.38, 0.047);
    for (let i = 0; i < 45; i++) box(pc, fin, -0.849, 1.459, -1.21 + i * 0.049, 0.03, 0.227, 0.014);
    box(pc, black, -0.86, 1.45, -0.63, 0.048, 0.27, 1.08, 0.02);
    side(-0.89, 1.446, -0.63, 0.86, 0.132, label('GRAPHICS'));
    box(pc, led, -0.853, 1.626, -0.09, 0.026, 0.022, 2.17);
    for (let i = 0; i < 7; i++) {
      let z = 0.41 + 0.046 * i;
      braid(
        [
          [-0.76, 1.36, z],
          [-0.88, 1.2, z],
          [-0.83, 0.964, z + 0.052],
          [-0.61, 0.825, z + 0.056],
        ],
        0.02,
        i === 1 ? iron : rubber,
      );
    }
    const glass = paint(
      canvas(600, 700, (g, w, h) => {
        let l = g.createLinearGradient(0, 0, 600, 400);
        ['#adc8ff26', '#3044690a', '#b5dfff19', '#cbe8ff09', '#0e163344'].forEach((c, i) =>
          l.addColorStop([0, 0.28, 0.52, 0.525, 1][i], c),
        );
        g.fillStyle = l;
        g.fillRect(0, 0, w, h);
      }),
    );
    side(-0.969, 1.939, 0, 2.82, 3.27, glass);
    for (let y of [0.42, 3.44])
      for (let z of [-1.31, 1.29]) {
        axial(-0.978, y, z, 0.048, 0.028, fin);
        axial(-0.995, y, z, 0.024, 0.01, rubber);
      }
    box(pc, iron, 0, 1.94, 1.435, 1.91, 3.59, 0.139, 0.059);
    box(pc, graphite, 0, 1.94, 1.49, 1.826, 3.53, 0.114, 0.046);
    for (let x of [-0.809, 0.809]) {
      for (let i = 0; i < 42; i++) box(pc, rubber, x, 0.408 + i * 0.074, 1.55, 0.088, 0.037, 0.016, 0.007);
      for (let y of [0.299, 3.593]) {
        tube(pc, fin, x, y, 1.552, 0.033, 0.019);
        box(pc, black, x, y, 1.565, 0.042, 0.01, 0.006).rotation.z = 0.72;
      }
    }
    const blade = new T.Shape();
    blade.moveTo(-0.07, 0.09);
    blade.bezierCurveTo(-0.115, 0.23, -0.037, 0.409, 0.085, 0.458);
    blade.quadraticCurveTo(0.15, 0.437, 0.178, 0.398);
    blade.bezierCurveTo(0.096, 0.367, 0.112, 0.182, 0.061, 0.095);
    blade.closePath();
    const fanGeo = new T.ExtrudeGeometry(blade, {
      depth: 0.013,
      bevelThickness: 0.005,
      bevelSize: 0.005,
      bevelSegments: 2,
      curveSegments: 9,
    });
    const blades = solid(0x414957, 0.39, 0.38);
    for (let y of [0.782, 1.888, 2.994]) {
      box(pc, black, 0, y, 1.545, 1.22, 1.104, 0.064, 0.055);
      tube(pc, ink, 0, y, 1.576, 0.546, 0.022);
      hoop(pc, iron, 0, y, 1.612, 0.524, 0.026);
      hoop(pc, led, 0, y, 1.616, 0.487, 0.017);
      hoop(pc, neon, 0, y, 1.617, 0.461, 0.007);
      let f = group(pc, 0, y, 1.592);
      fans.push(f);
      for (let j = 0; j < 9; j++) mesh(f, fanGeo, blades).rotation.z = (j * Math.PI * 2) / 9;
      tube(pc, graphite, 0, y, 1.62, 0.146, 0.063);
      hoop(pc, fin, 0, y, 1.655, 0.119, 0.006);
      tube(pc, black, 0, y, 1.655, 0.089, 0.011);
      for (let j = -1; j <= 1; j++)
        box(pc, led, j * 0.033, y, 1.665, 0.014, j ? 0.062 : 0.097, 0.006).rotation.z = -0.35;
      let glow = paint(
        canvas(320, 320, (g) => {
          let l = g.createRadialGradient(160, 160, 0, 160, 160, 160);
          for (let [v, a] of [
            [0, '00'],
            [0.42, '0b'],
            [0.65, '32'],
            [0.703, 'aa'],
            [0.77, '24'],
            [1, '00'],
          ])
            l.addColorStop(v, accent + a);
          g.fillStyle = l;
          g.fillRect(0, 0, 320, 320);
        }),
      );
      glow.blending = T.AdditiveBlending;
      glow.depthWrite = false;
      halos.push(glow);
      panel(pc, glow, 0, y, 1.677, 1.39, 1.39);
    }
    for (let x of [-0.46, -0.226]) {
      box(pc, silver, x, 3.584, 1.556, 0.16, 0.072, 0.018, 0.009);
      box(pc, ink, x, 3.584, 1.57, 0.135, 0.053, 0.012);
      box(pc, iron, x, 3.59, 1.578, 0.11, 0.017, 0.006);
    }
    tube(pc, black, 0.056, 3.584, 1.553, 0.044, 0.035);
    hoop(pc, fin, 0.056, 3.584, 1.573, 0.041, 0.007);
    tube(pc, black, 0.444, 3.584, 1.567, 0.093, 0.045);
    hoop(pc, led, 0.444, 3.584, 1.593, 0.069, 0.008);
    cord(
      [
        [3.84, 0.4, -1.6],
        [3.33, 0.11, -1.85],
        [2.16, 0.044, -1.42],
        [1, 0.04, -0.98],
        [0, 0.42, -0.33],
      ],
      0.034,
    );
    cord(
      [
        [4.27, 0.45, -1.61],
        [4.29, 0.047, -2.2],
        [5.8, 0.04, -2.38],
        [6.8, 0.022, -3.28],
      ],
      0.043,
    );
    for (let x of [7.11, 7.26]) box(S, neon, x, 2.8, -3.17, 0.027, 8, 0.03);
    // Teclado mecânico e periféricos.
    const keyboard = group(S, 0, 0.042, 2.18),
      keys = [];
    box(S, solid(0x131523), 0.35, 0.019, 2.18, 6.9, 0.035, 2.29, 0.015);
    box(keyboard, iron, 0, 0.08, 0, 4.22, 0.16, 1.625, 0.063);
    box(keyboard, black, 0, 0.153, 0, 4.15, 0.054, 1.55, 0.02);
    pool(0, 2.18, 6, 2.2, '#000000', 1, 0.04);
    cord([
      [-1.34, 0.15, 1.41],
      [-1.54, 0.065, 0.97],
      [-2.14, 0.05, 0.54],
      [-1.96, 0.034, -0.48],
      [-1, 0.065, -1],
    ]);
    const mouse = mesh(S, new T.SphereGeometry(1, 36, 24), iron, 2.87, 0.1, 2.13);
    mouse.scale.set(0.335, 0.221, 0.565);
    pool(2.87, 2.13, 1.13, 1.55, '#000000', 1, 0.042);
    box(S, black, 2.87, 0.278, 1.98, 0.03, 0.07, 0.32, 0.01);
    box(S, led, 2.87, 0.327, 1.99, 0.046, 0.04, 0.125, 0.016);
    const cap = solid(0x353e50),
      hot = solid(0xdc501c, 0.26),
      white = solid(0xa4adba);
    let enter, crtLight;
    if (m === 2) {
      let rows = [
        'ESC 1 2 3 4 5 6 7 8 9 0 - + DEL',
        'TAB Q W E R T Y U I O P [ ] ',
        'CAPS A S D F G H J K L ; ENTER',
        'SHIFT Z X C V B N M , . / ↑ FN',
        'CTRL ALT WIN SPACE ALT CTRL ← ↓ →',
      ];
      rows.forEach((line, i) => {
        let x = -2.012;
        let labs = line.trim().split(' '),
          widths = labs.map((a) =>
            a === 'SPACE' ? 6 : a === 'ENTER' ? 2.55 : a === 'SHIFT' ? 1.85 : a.length > 2 ? 1.38 : 1,
          ),
          unit = 4.024 / widths.reduce((a, b) => a + b);
        labs.forEach((a, j) => {
          let w = widths[j] * unit,
            b = group(keyboard, x + w / 2, 0.18, (i - 2) * 0.296),
            e = a === 'ENTER';
          x += w;
          let rim = flat(0x302723);
          keys.push([b, rim]);
          if (e) enter = b;
          box(keyboard, rim, b.position.x, 0.196, b.position.z, w - 0.007, 0.027, 0.29, 0.009);
          box(b, black, 0, 0.05, 0, w - 0.023, 0.058, 0.27, 0.015);
          let topKey = box(b, e ? hot : a === 'ESC' ? white : cap, 0, 0.106, 0, w - 0.039, 0.119, 0.25, 0.026);
          let geo = topKey.geometry.clone(),
            at = geo.attributes.position;
          for (let q = 0; q < at.count; q++) {
            let h = at.getY(q) + 0.06;
            at.setX(q, at.getX(q) * (1 - (0.32 * h) / w));
            at.setZ(q, at.getZ(q) * (1 - 1.04 * h));
          }
          geo.computeVertexNormals();
          topKey.geometry = geo;
          let label = paint(
            canvas(Math.round(380 * w), 88, (g, W, H) =>
              title(
                g,
                e ? 'ENTER  ↵' : a === 'SPACE' ? '━' : a,
                W / 2,
                H / 2,
                a.length > 2 ? 26 : 34,
                a === 'ESC' ? '#171b22' : '#fff9ea',
                1,
              ),
            ),
          );
          panel(b, label, 0, 0.166, 0, w, 0.225).rotation.x = -Math.PI / 2;
        });
      });
    } else {
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 14; j++)
          box(
            keyboard,
            i === 2 && j === 13 ? hot : cap,
            (j - 6.5) * 0.289,
            0.281,
            (i - 2) * 0.295,
            0.259,
            0.17,
            0.255,
            0.022,
          );
    }
    // Mídia da Steam e TV de tubo da recompilação.
    const keyGlow = new T.Color(1, 0.62, 0.17);
    const posters = [];
    const cards = [],
      blocks = [],
      crt = group(S, -4.54, 0, 0.45);
    if (m === 0) {
      for (let j = -3; j <= 3; j++) {
        let a = group(S);
        cards.push([j, a]);
        box(a, j === 0 ? led.clone() : iron, 0, 0, -0.047, 1.234, 1.72, 0.092, 0.044);
        box(a, j === 0 ? black.clone() : black, 0, 0, 0.002, 1.212, 1.7, 0.044, 0.021);
        const index = Math.abs(j) * 2 - (j < 0 ? 1 : 0);
        posters[index] = paint(covers[index]);
        panel(a, posters[index], 0, 0, 0.026, 1.173, 1.66);
        let stripe = paint(
          canvas(128, 128, (g) => {
            let t = g.createLinearGradient(0, 0, 128, 64);
            t.addColorStop(0, '#ffffff66');
            t.addColorStop(0.43, '#ffffff00');
            g.fillStyle = t;
            g.fillRect(0, 0, 128, 128);
          }),
        );
        a.userData.sheen = stripe;
        panel(a, stripe, 0, 0, 0.028, 1.173, 1.66);
      }
    }
    let pixels;
    if (m === 1) {
      let cream = solid(0xc1bcb1, 0.06),
        beige = solid(0x746f68, 0.08);
      pool(-4.5, 0.45, 5, 3);
      box(crt, beige, 0, 1.46, -0.5, 3.02, 2.68, 2.02, 0.25);
      box(crt, cream, 0, 1.46, 0.33, 3.09, 2.68, 0.96, 0.18);
      box(crt, beige, -0.13, 1.57, 0.77, 2.61, 2.08, 0.22, 0.11);
      box(crt, black, -0.13, 1.57, 0.84, 2.48, 1.96, 0.22, 0.11);
      let tv = paint(canvas(640, 480, drawTV));
      crtLight = tv;
      let glass = panel(crt, tv, -0.13, 1.57, 0.96, 2.31, 1.77);
      glass.geometry.dispose();
      glass.geometry = new T.PlaneGeometry(2.31, 1.77, 30, 24);
      let v = glass.geometry.attributes.position;
      for (let i = 0; i < v.count; i++)
        v.setZ(i, 0.108 * (1 - v.getX(i) ** 2 / 1.34) * (1 - v.getY(i) ** 2 / 0.79));
      for (let y of [1.88, 2.34]) {
        tube(crt, black, 1.31, y, 0.83, 0.159, 0.07);
        tube(crt, silver, 1.31, y, 0.89, 0.123, 0.101);
        box(crt, black, 1.31, y, 0.943, 0.019, 0.167, 0.01).rotation.z = y * 4;
      }
      for (let i = 0; i < 16; i++) box(crt, black, 1.31, 0.68 + 0.061 * i, 0.814, 0.24, 0.024, 0.01);
      for (let i = 0; i < 5; i++) box(crt, beige, 0.48 + i * 0.15, 0.376, 0.83, 0.123, 0.083, 0.095, 0.016);
      tube(crt, led, -1.19, 0.366, 0.818, 0.035, 0.025);
      box(crt, black, 0, 0.106, 0, 2.61, 0.2, 1.41, 0.035);
      pixels = add(S, new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), flat(0xffffff), 48 * 27));
      pixels.frustumCulled = false;

      for (let i = 0; i < 27; i++)
        for (let j = 0; j < 48; j++) {
          let x = (j - 23.5) / 48,
            y = (13 - i) / 27;

          blocks.push([x, y, 0.56 + (x + 0.5) * 1.24 + Math.sin(y * 5) * 0.117 + rnd() * 0.23, rnd(), rnd()]);
        }
    } else {
      for (let i = 0; i < 2; i++) {
        let speaker = group(S, i ? -3.69 : -4.89, 0, 0.18);
        box(speaker, black, 0, 0.94, 0, 1.01, 1.86, 0.99, 0.088);
        for (let [y, r] of [
          [0.62, 0.388],
          [1.41, 0.214],
        ]) {
          tube(speaker, iron, 0, y, 0.49, r, 0.053);
          hoop(speaker, black, 0, y, 0.535, r * 0.87, 0.032);
          tube(speaker, black, 0, y, 0.53, r * 0.43, 0.065);
          hoop(speaker, neon, 0, y, 0.54, r * 0.98, 0.006);
        }
        pool(speaker.position.x, 0.18, 2, 2);
      }
    }
    const sat = (x) => Math.min(1, Math.max(0, x)),
      ease = (x) => sat(x) ** 2 * (3 - 2 * sat(x)),
      mix = (x, y, t) => x + (y - x) * t;
    const obj = new T.Object3D(),
      warm = add(S, new T.PointLight(0xff9340, 0, 2), 1.75, 0.74, 2.24);
    function draw(t) {
      let a = ease(t / 2.24),
        b = ease((t - 1.26) / 2.52),
        end = ease((t - 3.21) / 1.95),
        reveal = ease((t - [2.48, 3.22, 2.96][m]) / [0.88, 0.72, 0.89][m]);
      let pos, aim;
      if (!m) {
        pos = [-1.18 + 2.27 * a - 1.09 * b, 2.85 - 0.36 * a + 0.28 * b, 6.01 + 0.51 * a + 0.87 * b];
        aim = [-0.38 * (1 - a), 2.1 - 0.04 * a, 0.94 * (1 - b)];
        for (let [j, o] of cards) {
          let focus = ease((t - 0.68) / 0.98),
            go = ease((t - 1.59) / 1.01),
            u = j + 1.55 * (1 - ease(t / 1.29)),
            side = j !== 0;
          let slide = ease((t - 1.48 - 0.058 * Math.abs(j)) / 1.05);
          o.position.set(
            u * 1.36 + (side ? Math.sign(j) * slide * 3.4 : Math.sin(go * Math.PI) * 0.23),
            2.34 + (side ? -0.14 * focus : focus * 0.082 * (1 - go)),
            1.27 - 0.063 * u * u + (side ? -0.27 * focus : 0.85 * focus - 1.893 * go),
          );
          o.rotation.y =
            -0.19 * u +
            (side ? -Math.sign(j) * slide * 0.45 : 0.226 * focus * (1 - go) - Math.sin(go * Math.PI) * 0.38);
          o.rotation.x = side ? 0 : -0.066 * Math.sin(go * Math.PI);
          o.scale.setScalar(side ? 1 - 0.49 * slide : 1 + 0.17 * focus + 0.68 * go);
          o.userData.sheen.opacity = 0.15 + 0.81 * Math.sin(Math.PI * focus) + 0.58 * Math.sin(Math.PI * go);
          if (!side) {
            const dissolve = ease((t - 2.52) / 0.23);
            for (const c of o.children) {
              c.material.transparent = true;
              c.material.opacity = (1 - dissolve) * (c === o.children[3] ? o.userData.sheen.opacity : 1);
              c.material.depthWrite = false;
              c.renderOrder = 2 + o.children.indexOf(c);
            }
            o.visible = dissolve < 1;
          }
        }
      } else if (m === 1) {
        let p = ease((t - 0.46) / 2.45);
        pos = [-5.67 + 4.26 * p + 1.41 * b, 2.28 + 1.46 * p - 0.89 * b, 4.99 + 4.18 * p - 1.41 * b];
        aim = [-4.65 + 3.36 * p + 1.29 * b, 1.46 + 0.52 * p + 0.29 * Math.sin(p * Math.PI), 1.15 * (1 - p)];
        blocks.forEach(([x, y, start, h, k], i) => {
          let u = sat((t - start) / (1.33 + 0.21 * k)),
            f = ease(u),
            arc = Math.sin(Math.PI * f);
          obj.position.set(
            mix(-4.67 + 2.29 * x, x * 5.5, f),
            mix(1.57 + y * 1.32, 2.34 + 3.094 * y, f) + arc * (0.23 + 0.34 * h + 0.14 * Math.sin(7 * x + y * 4)),
            mix(1.54, 0.175, f) + arc * (0.48 + k * 0.57),
          );
          obj.rotation.set(arc * 4 * h, arc * 5 * k, arc * k);
          obj.scale.setScalar((0.048 + 0.067 * f) * ease(u / 0.12) * (1 - ease((reveal - 0.47) / 0.53)));
          obj.updateMatrix();
          pixels.setMatrixAt(i, obj.matrix);
        });
        crtLight.color.setScalar(1 - 0.93 * ease((t - 0.64) / 1.62));
        pixels.instanceMatrix.needsUpdate = true;
        pixels.visible = reveal < 1;
      } else {
        let push = ease((t - 0.55) / 0.226) - ease((t - 0.89) / 0.236),
          sweep = ease((t - 0.73) / 1.72),
          pan = ease((t - 2.03) / 1.92);
        pos = [
          2.18 - 0.52 * a - 1.81 * sweep + 0.15 * pan,
          1.24 - 0.18 * a + 1.53 * sweep + 0.13 * pan,
          3.26 - 0.13 * a + 2.67 * sweep + 1.85 * pan,
        ];
        aim = [
          1.55 + 2.69 * sweep - 4.24 * pan,
          0.353 + 1.59 * sweep + 0.05 * pan,
          2.16 - 1.62 * sweep - 0.54 * pan,
        ];
        enter.position.y =
          0.18 -
          0.065 * push +
          0.005 * Math.sin((t - 1.126) * 32) * Math.exp(-14 * Math.max(0, t - 1.126)) * (t > 1.126);
        enter.rotation.x = 0.032 * push;
        warm.intensity = 0.29 + push * 1.25;
        for (let [o, light] of keys) {
          let lag = t - 0.74 - Math.hypot(o.position.x - 1.59, o.position.z) * 0.255;
          light.color
            .setRGB(0.054, 0.019, 0.008)
            .lerp(keyGlow, ease(lag / 0.12) * (1 - 0.75 * ease((lag - 0.16) / 0.43)));
        }
      }
      let lit = m === 2 ? ease((t - 1.39) / 0.81) : 1;
      led.color.set(accent).multiplyScalar(0.06 + 0.94 * lit);
      neon.color.set(secondary).multiplyScalar(0.09 + 0.91 * lit);
      halos.forEach((v, i) => (v.opacity = m === 2 ? ease((t - 1.23 - 0.105 * i) / 0.74) : 0.89));
      floorGlow.opacity = lit * 0.24;
      power.intensity = lit * 3.4;
      back.intensity = 16 + lit * 25;
      fans.forEach(
        (f, i) =>
          (f.rotation.z = -(m === 2 ? Math.log(1 + Math.exp((t - 1.59) * 5)) * 0.92 : 3.9 * t) * (1 + i * 0.05)),
      );
      if (!m) {
        screen.scale.x = 0.397 + 0.603 * reveal;
        screen.scale.y = 1;
        splash.map.repeat.x = screen.scale.x;
        splash.map.offset.x = (1 - screen.scale.x) / 2;
      }
      splash.opacity = m === 0 ? ease(reveal / 0.045) : reveal;
      screen.visible = reveal > 0;
      idle.color.setScalar(m === 2 ? 1 - 0.97 * ease((t - 2.62) / 0.64) : 1);
      C.position.set(...pos.map((x, i) => mix(x, [0, 2.34, 4.26][i], end)));
      C.lookAt(...aim.map((x, i) => mix(x, [0, 2.34, 0][i], end)));
    }
    function drawTV(g, w, h) {
      g.fillStyle = '#060b1b';
      g.fillRect(0, 0, w, h);
      g.imageSmoothingEnabled = false;
      g.drawImage(pixelArt, 0, 60, 640, 360);
      g.fillStyle = '#00000055';
      for (let i = 0; i < h; i += 4) g.fillRect(0, i, w, 1.6);
      gradient(g, 82, 24, 320, ['#dcf9ff55', '#ffffff00']);
    }
    function updatePixels(image = landscape) {
      const ctx = pixelArt.getContext('2d');
      ctx.drawImage(image, 0, 0, 96, 54);
      const rgb = ctx.getImageData(0, 0, 96, 54).data;
      blocks.forEach((_, i) => {
        const p = 8 * (Math.floor(i / 48) * 96 + (i % 48));
        pixels.setColorAt(
          i,
          new T.Color(rgb[p] / 255, rgb[p + 1] / 255, rgb[p + 2] / 255).convertSRGBToLinear().multiplyScalar(1.3),
        );
      });
      pixels.instanceColor.needsUpdate = true;
      drawTV(crtLight.map.image.getContext('2d'), 640, 480);
      crtLight.map.needsUpdate = true;
    }
    function monitor(image) {
      const g = landscape.getContext('2d');
      g.fillStyle = '#080d19';
      g.fillRect(0, 0, 1024, 576);
      if (image.width / image.height < 1.28) {
        g.globalAlpha = 0.22;
        fit(g, image, 1024, 576, true);
        g.globalAlpha = 1;
        fit(g, image, 1024, 576, false);
      } else fit(g, image, 1024, 576, true);
      splash.map.needsUpdate = true;
      if (pixels && !hasPoster) updatePixels();
    }
    if (pixels) updatePixels();
    let hasHero = false,
      hasPoster = false;
    function poster(i, img) {
      const target = covers[i],
        g = target.getContext('2d');
      g.fillStyle = '#0c1220';
      g.fillRect(0, 0, target.width, target.height);
      fit(g, img, target.width, target.height, false);
      if (!m) posters[i].map.needsUpdate = true;
      if (i) return;
      if (m === 2) {
        idle.map.image.getContext('2d').drawImage(target, 508, 95, 264, 374);
        idle.map.needsUpdate = true;
      }
      if (!hasHero) monitor(img);
      if (pixels) {
        // Na TV a imagem vem da capa. O monitor pode receber arte panorâmica depois.
        hasPoster = true;
        updatePixels(
          canvas(384, 216, (ctx, w, h) => {
            ctx.fillStyle = '#080d19';
            ctx.fillRect(0, 0, w, h);
            fit(ctx, img, w, h, false);
          }),
        );
      }
    }
    load(o.cover, (img) => poster(0, img));
    if (o.hero && o.hero !== o.cover)
      load(o.hero, (img) => {
        monitor(img);
        hasHero = true;
      });
    if (!m) o.neighbors.forEach((url, i) => load(url, (img) => poster(i + 1, img)));
    return (step, progress) => draw(step === 5 ? 5.25 : progress * 5.25);
  }
  root.FORK_BOOT_PC = { build };
})(window);
