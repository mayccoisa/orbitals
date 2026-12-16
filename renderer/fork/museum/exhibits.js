// [FORK] Miniaturas para prateleiras sem modelo 3D. Coordenadas em unidades de estante.
(function (root) {
  'use strict';
  function exhibit(style, width) {
    const { THREE: T, RoundedBoxGeometry } = root.BS3D;
    const group = new T.Group();
    const graphite = 0x303743, black = 0x0a1019, steel = 0x778596;
    const led = style.glow || 0x82e9ff;
    const batches = new Map();

    // Agrupa as peças por acabamento para desenhar cada miniatura em duas chamadas.
    function piece(shape, x, y, z, color, lit = false, tilt = 0) {
      const geo = shape.index ? shape.toNonIndexed() : shape;
      geo.rotateZ(tilt);
      geo.translate(x, y - .17, z);
      if (!batches.has(lit)) batches.set(lit, { position: [], normal: [], color: [] });
      const data = batches.get(lit), rgb = new T.Color(color);
      for (const attr of ['position', 'normal']) {
        for (const v of geo.attributes[attr].array) data[attr].push(v);
      }
      for (let i = 0; i < geo.attributes.position.count; i++) data.color.push(rgb.r, rgb.g, rgb.b);
    }
    function block(x, y, z, w, h, d, color, r = 0, lit = false, tilt = 0) {
      const shape = r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d);
      piece(shape, x, y, z, color, lit, tilt);
    }
    function circle(x, y, z, radius, color, lit = false, ring = false) {
      const shape = ring ? new T.RingGeometry(radius * .82, radius, 32) : new T.CircleGeometry(radius, 32);
      piece(shape, x, y, z, color, lit);
    }
    function horizon(x, y, z, w, h) {
      block(x, y, z, w, h, .004, 0x132742, 0, true);
      circle(x, y, z + .004, h * .39, 0x3860a1, true);
      circle(x, y, z + .005, h * .34, 0xffc077, true);
      circle(x + .012, y + .019, z + .006, h * .33, 0x102039, true);
      for (let i = 0; i < 6; i++) {
        block(x, y - h * (.21 + i * .05), z + .01, w, h * .036, .002, 0x081426, 0, true);
        block(x, y - h * (.21 + i * .05), z + .014, w * (.32 - i * .045), .005, .002, 0xffad6c, 0, true);
      }
    }

    if (['pc', 'local', 'steam', 'recomp'].includes(style.id)) {
      block(-.18, .025, 0, .44, .05, .26, graphite, .015);
      block(-.18, .14, -.05, .08, .21, .07, steel, .01);
      block(-.18, .45, 0, .88, .53, .07, black, .025);
      horizon(-.18, .458, .037, .83, .466);
      block(-.18, .21, .041, .06, .006, .005, steel);
      block(.465, .42, 0, .31, .79, .46, graphite, .024);
      block(.465, .42, .23, .28, .75, .014, black);
      for (const x of [.36, .57]) block(x, .02, 0, .056, .04, .4, black);
      for (const y of [.22, .513]) {
        circle(.465, y, .24, .13, steel);
        for (let i = 0; i < 6; i++) block(.465, y, .244, .23, .026, .003, black, 0, false, i * Math.PI / 6);
        circle(.465, y, .25, .117, y < .4 ? 0x56caff : 0x989dff, true, true);
        circle(.465, y, .252, .035, graphite);
      }
      block(.46, .705, .24, .214, .014, .006, steel);
      circle(.56, .76, .24, .014, 0x87faff, true);
      block(-.2, .026, .27, .68, .052, .18, black, .012);
      for (let i = 0; i < 12; i++) block(-.5 + i * .055, .059, .27, .046, .018, .15, steel);
      block(.217, .038, .27, .095, .076, .155, graphite, .038);
    } else if (['sw', 'switch', 'psp', 'gba'].includes(style.id)) {
      const sw = ['sw', 'switch'].includes(style.id);
      block(0, .05, 0, .65, .1, .3, graphite, .02);
      block(0, .34, 0, 1.19, .53, .12, black, .05);
      horizon(0, .34, .061, .764, .435);
      for (const dir of [-1, 1]) {
        const x = dir * .516, y = dir === 1 ? .243 : .437;
        block(x, .34, 0, .2, .53, .135, sw ? (dir < 0 ? 0x16cbea : 0xff493c) : graphite, .06);
        circle(x, y, .076, .062, black);
        circle(x, y, .08, .045, graphite);
        for (const k of [-1, 1]) {
          circle(x + k * .045, .68 - y, .076, .02, black);
          circle(x, .68 - y + k * .045, .076, .02, black);
        }
      }
    } else {
      const body = style.id === 'x360' ? 0xe7e5db : graphite;
      const tiers = style.id === 'ps2' ? 4 : 2;
      for (let i = 0; i < tiers; i++) {
        const h = .39 / tiers;
        block(0, h * (i + .5), -.064, 1.16, h - .012, .41, body, .015);
      }
      block(-.185, .285, .146, .665, .039, .012, black, .005);
      block(-.185, .294, .155, .61, .006, .006, steel);
      for (let i = 0; i < 9; i++) block(-.5 + i * .035, .095, .148, .018, .095, .009, black);
      circle(.442, .28, .149, .048, black);
      circle(.442, .28, .152, .034, led, true, true);
      block(.34, .11, .15, .254, .013, .012, led, 0, true);
      // Manoplas, analógicos, direcional e botões em relevo.
      block(.05, .136, .253, .46, .162, .124, graphite, .052);
      for (const sign of [-1, 1]) {
        block(.05 + sign * .187, .114, .254, .124, .234, .14, graphite, .05, false, sign * .31);
        circle(.05 + sign * .071, .107, .321, .042, black);
        circle(.05 + sign * .071, .107, .325, .028, steel);
      }
      block(-.115, .157, .327, .084, .024, .012, black);
      block(-.115, .157, .327, .024, .084, .012, black);
      [0xff7563, 0xf7d671, 0x7dc5ff, 0x88ec99].forEach((c, i) =>
        circle(.215 + .033 * Math.cos(i * Math.PI / 2), .158 + .033 * Math.sin(i * Math.PI / 2), .329, .013, c, true));
    }
    for (const [lit, data] of batches) {
      const geometry = new T.BufferGeometry();
      for (const [key, values] of Object.entries(data)) geometry.setAttribute(key, new T.Float32BufferAttribute(values, 3));
      const material = lit ? new T.MeshBasicMaterial({ vertexColors: true }) :
        new T.MeshStandardMaterial({ vertexColors: true, metalness: .24, roughness: .46 });
      const mesh = new T.Mesh(geometry, material);
      mesh.castShadow = !lit;
      group.add(mesh);
    }
    group.scale.x = Math.min(1, width / 1.3);
    return group;
  }
  root.FORK_MUSEUM.exhibit = exhibit;
})(window);
