'use strict';
// [FORK] Modelo 3D da abertura por plataforma (docs/ABERTURA-PLATAFORMA-PLAN.md).
// PS2 "fat" em pé, medidas reais em centímetros convertidas para unidades (1 un = 10 cm):
//   corpo 17,8 x 30,1 x 7,8  ·  disco 12 cm  ·  caixa 13,5 x 19  ·  base azul
// Usa o three.js que o app já carrega (window.BS3D, o mesmo do Inspect e do museu): RoundedBoxGeometry para o
// corpo e RoomEnvironment para o reflexo do plástico. A marca vem do catálogo local.
// Quem manda no tempo é o console-boot-anim.js: aqui só existem os passos e o desenho.
(function (root) {
  const B = root.BS3D;
  const THREE = B && B.THREE;
  if (!THREE) return;
  const RB = B.RoundedBoxGeometry;

  const CM = 1 / 10;
  const BODY = { w: 17.8 * CM, h: 30.1 * CM, d: 7.8 * CM };
  const DISC = { r: 6 * CM, t: 0.12 * CM };
  const CASE = { w: 13.5 * CM, h: 19 * CM, d: 1.4 * CM };
  function create(canvas, opts) {
    const o = opts || {};
    const W = () => canvas.clientWidth || 1280;
    const H = () => canvas.clientHeight || 720;

    const ratio = () => Math.min(root.devicePixelRatio || 1, o.pc ? 1600 / W() : 1.5);
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = o.pc ? THREE.NoToneMapping : THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !o.pc;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setPixelRatio(ratio());
    renderer.setSize(W(), H(), false);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, W() / H(), 0.05, 60);
    camera.position.set(2.03, 2.36, 7.45);
    camera.lookAt(-0.17, -0.12, 0);

    let env, key;
    if (!o.pc) {
      // reflexo do ambiente: é o que faz o plástico preto parecer plástico, e não um retângulo fosco
      const pm = new THREE.PMREMGenerator(renderer);
      const room = new B.RoomEnvironment();
      env = pm.fromScene(room, 0.04);
      scene.environment = env.texture;
      room.dispose();
      pm.dispose();

      key = new THREE.DirectionalLight(0xffffff, 1.8);
      key.position.set(2.4, 3.6, 4.2);
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.left = -3.6; key.shadow.camera.right = 3.6;
      key.shadow.camera.top = 4; key.shadow.camera.bottom = -2;
      key.shadow.bias = -0.0015;
      scene.add(key);
      const rim = new THREE.DirectionalLight(0xb9c6ff, 2.4);
      rim.position.set(-3.4, 3.2, -2.6);
      scene.add(rim);
      const fill = new THREE.DirectionalLight(0xfff3ea, 0.45);
      fill.position.set(-2.2, -1.2, 3.4);
      scene.add(fill);
    }

    let raf = 0, alive = true, step = 1, start = 0, duration = 0;
    let draw;
    try {
      const builder = o.pc ? root.FORK_BOOT_PC : root.FORK_BOOT_PORTABLE;
      draw = o.skin && o.skin !== 'ps2'
        ? builder.build(scene, camera, o, redraw, () => alive)
        : buildPS2(scene, o, redraw, () => alive);
    } catch (error) {
      dispose();
      throw error;
    }
    function frame(ts) {
      raf = 0;
      if (!alive) return;
      const t = duration ? Math.min(1,Math.max(0,(ts-start)/duration)) : 1;
      draw(step,t);
      renderer.render(scene,camera);
      if (t < 1) redraw();
    }
    function redraw() {
      if (alive && !raf) raf = root.requestAnimationFrame(frame);
    }
    function setStep(n, ms = 0) {
      step = n;
      start = root.performance.now();
      duration = ms;
      redraw();
    }
    setStep(1);

    function resize() {
      redraw();
      camera.aspect = W() / H();
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(ratio());
      renderer.setSize(W(), H(), false);
    }

    function dispose() {
      alive = false;
      if (raf) root.cancelAnimationFrame(raf);
      raf = 0;
      scene.traverse(obj => {
        if (obj.isInstancedMesh) obj.dispose();
        if (obj.geometry) obj.geometry.dispose();
        const m = obj.material;
        if (!m) return;
        (Array.isArray(m) ? m : [m]).forEach(x => {
          if (x.map) x.map.dispose();
          x.dispose();
        });
      });
      env?.dispose();
      key?.shadow.dispose();
      renderer.dispose();
      if (renderer.forceContextLoss) renderer.forceContextLoss();
    }

    return { setStep, resize, dispose };
  }

  function buildPS2(scene, o, redraw, isAlive) {
    // ---------- materiais ----------
    const matBody = new THREE.MeshPhysicalMaterial({ color: 0x101218, roughness: 0.66, metalness: 0.08, clearcoat: 0.12, clearcoatRoughness: 0.35 });
    const matGloss = new THREE.MeshPhysicalMaterial({ color: 0x121620, roughness: 0.3, metalness: 0.12, clearcoat: 0.6, clearcoatRoughness: 0.2 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity:0.35 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.62;
    floor.receiveShadow = true;
    scene.add(floor);

    // O eixo X aponta para a frente do aparelho. Z positivo é o lado do rótulo.
    const ps2 = new THREE.Group();
    ps2.rotation.y = -0.49;
    scene.add(ps2);
    const face = BODY.w / 2;
    const top = BODY.h / 2;
    const skin = BODY.d / 2;
    const plastic = color => new THREE.MeshStandardMaterial({ color, roughness: 0.68 });
    const graphite = plastic(0x242831);
    const black = plastic(0x030407);
    const silver = plastic(0x777c87);
    const blue = plastic(0x104abb);
    const power = new THREE.MeshBasicMaterial({ color: 0x60ff88 });
    const led = new THREE.MeshBasicMaterial({ color: 0x479aff });
    function mesh(parent, geometry, material, x, y, z) {
      const part = new THREE.Mesh(geometry, material);
      part.position.set(x, y, z);
      parent.add(part);
      return part;
    }
    function box(parent, mat, x, y, z, w, h, d, radius = 0) {
      return mesh(parent, radius ? new RB(w,h,d,1,radius) : new THREE.BoxGeometry(w,h,d), mat, x,y,z);
    }
    // Serigrafia aplicada no plano frontal, com o texto orientado como no aparelho deitado.
    function printFront(parent, text, x, y, z, width, height) {
      const canvas = root.document.createElement('canvas');
      canvas.width = 512; canvas.height = 96;
      const pen = canvas.getContext('2d');
      pen.font = '500 70px Arial';
      pen.textAlign = 'center';
      pen.fillStyle = '#c2c6ce';
      pen.fillText(text,256,73,490);
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 4;
      const part = mesh(parent, new THREE.PlaneGeometry(width,height),
        new THREE.MeshBasicMaterial({ map, transparent:true, depthWrite:false }),x,y,z);
      part.rotation.set(0, Math.PI/2, Math.PI/2,'YXZ');
      return part;
    }
    // Granulação fina do ABS sob uma luz rasante na tampa.
    const grain = root.document.createElement('canvas');
    grain.width = 320; grain.height = 512;
    const grainCtx = grain.getContext('2d');
    const pixels = grainCtx.createImageData(grain.width,grain.height);
    let noise = 42;
    for (let i=0; i<pixels.data.length; i+=4) {
      noise = noise*16807 % 2147483647;
      const shade = 207 + noise/2147483647*48;
      pixels.data[i] = pixels.data[i+1] = pixels.data[i+2] = shade;
      pixels.data[i+3] = 255;
    }
    grainCtx.putImageData(pixels,0,0);
    const shell = matBody.clone();
    shell.map = new THREE.CanvasTexture(grain);
    shell.map.colorSpace = THREE.SRGBColorSpace;
    shell.color.setHex(0x1b1c22);
    shell.roughness = 0.57;
    // Dois volumes deslocados. As lâminas continuam pela frente e pelo topo.
    box(ps2, matBody, -0.045, -0.12, -0.19, 1.69, 2.77, 0.40, 0.012).castShadow = true;
    box(ps2, black, -0.035, -0.038, 0.19, 1.69, 2.91, 0.36).castShadow = true;
    box(ps2, shell, 0, 0, skin-0.023, BODY.w, BODY.h, 0.046, 0.012).receiveShadow = true;
    for (let i = 0; i < 7; i++) {
      const z = 0.012 + i * 0.052;
      box(ps2, graphite, 0, top-0.022, z, BODY.w, 0.044, 0.025);
      box(ps2, graphite, face-0.035, 0, z, 0.07, BODY.h, 0.025);
    }
    // Painel inferior recuado com grelha, USB e i.LINK.
    box(ps2, black, 0.806, 0.21, -0.19, 0.014, 2.04, 0.32);
    for (let i = 0; i < 8; i++) {
      box(ps2, graphite, 0.826, 0.21, -0.34+i*0.042, 0.045, 2.04, 0.017);
    }
    for (const z of [-0.11,-0.235]) {
      box(ps2, silver, 0.806, -1.17, z, 0.018, 0.145, 0.067);
      box(ps2, black, 0.818, -1.17, z, 0.008, 0.128, 0.048);
      box(ps2, graphite, 0.824, -1.17, z+0.012, 0.006, 0.105, 0.014);
    }
    box(ps2, black, 0.81, -0.94, -0.18, 0.019, 0.07, 0.05);
    for (const y of [-1.15,-0.56]) {
      box(ps2, matBody, face, y, 0.177, 0.045, 0.56, 0.32, 0.006);
      box(ps2, black, face+0.024, y, 0.266, 0.01, 0.46, 0.074);
      box(ps2, graphite, face+0.031, y, 0.263, 0.006, 0.42, 0.046);
      box(ps2, black, face+0.024, y, 0.119, 0.018, 0.36, 0.14, 0.028);
      for (let i=-1; i<=1; i++) {
        const row = y+i*0.103;
        box(ps2, graphite, face+0.035, row, 0.12, 0.009, 0.091, 0.065, 0.004);
        for (let j=-1; j<=1; j++) {
          box(ps2, black, face+0.04, row+j*0.028, 0.12, 0.003, 0.016, 0.032);
        }
      }
      printFront(ps2,y < -1 ? '1':'2',face+0.034,y,0.326,0.046,0.042);
    }
    printFront(ps2,'MEMORY CARD',face+0.036,-1.15,0.268,0.35,0.042);
    printFront(ps2,'MEMORY CARD',face+0.036,-0.56,0.268,0.35,0.042);
    for (const [z, indicator] of [[0.265,power],[0.095,led]]) {
      box(ps2, black, face, 1.353, z, 0.048, 0.142, 0.139, 0.009);
      box(ps2, graphite, face+0.025, 1.353, z, 0.026, 0.119, 0.117, 0.008);
      box(ps2, indicator, face+0.04, 1.399, z, 0.006, 0.01, 0.046);
    }
    const sony = printFront(ps2,'SONY',face+0.025,1.462,0.185,0.29,0.078);
    sony.rotation.set(0,Math.PI/2,0);
    // Símbolos em baixo relevo na face estreita.
    const icons = root.document.createElement('canvas');
    icons.width = 320;
    icons.height = 200;
    const ctx = icons.getContext('2d');
    ctx.strokeStyle = '#c5c8d2';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(80,113,36,-1.05,Math.PI+1.05);
    ctx.moveTo(80,62); ctx.lineTo(80,115);
    ctx.moveTo(199,132); ctx.lineTo(240,75); ctx.lineTo(281,132); ctx.closePath();
    ctx.moveTo(198,151); ctx.lineTo(282,151);
    ctx.stroke();
    const symbols = new THREE.CanvasTexture(icons);
    symbols.colorSpace = THREE.SRGBColorSpace;
    mesh(ps2, new THREE.PlaneGeometry(0.34,0.129),
      new THREE.MeshBasicMaterial({ map:symbols, transparent:true }),
      face+0.042,1.342,0.18).rotation.y = Math.PI/2;
    // O suporte vertical tem duas cunhas azuis e uma canaleta estreita.
    box(ps2, matBody, 0, -top-0.021, 0, 1.45, 0.042, 0.81, 0.009);
    const wedge = new THREE.Shape();
    wedge.moveTo(0,0);
    wedge.lineTo(0,0.31);
    wedge.lineTo(0.394,0.016);
    wedge.lineTo(0.394,0);
    wedge.closePath();
    const foot = new THREE.ExtrudeGeometry(wedge,{
      depth:1.44, bevelThickness:0.006, bevelSize:0.005, bevelSegments:3
    });
    const shades = [];
    for (let i=0; i<foot.attributes.position.count; i++) {
      const t=foot.attributes.position.getX(i)/0.394;
      shades.push(0.28,0.33+1.7*t,0.52+0.7*t);
    }
    foot.setAttribute('color',new THREE.Float32BufferAttribute(shades,3));
    blue.vertexColors=true;
    for (const side of [-1,1]) {
      const wing=mesh(ps2,foot,blue,side*0.72,-top-0.037,side*0.397);
      wing.rotation.y=-side*Math.PI/2;
      wing.castShadow=wing.receiveShadow=true;
    }
    ps2.position.y = floor.position.y + 0.042 + top;

    // A gaveta ocupa a metade superior da frente. A borda inteira do DVD
    // precisa passar pela carcaça antes de se aproximar do plano da bandeja.
    const tray = new THREE.Group();
    ps2.add(tray);
    const seat = new THREE.Vector3(face-0.717, 0.49, 0.221);
    const travel = 1.414;
    box(ps2, black, face+0.005, seat.y, 0.184, 0.025, 1.49, 0.322);
    box(tray, graphite, seat.x, seat.y, 0.17, 1.44, 1.363, 0.066, 0.015).castShadow = true;
    box(tray, matBody, face+0.016, seat.y, 0.184, 0.038, 1.452, 0.292, 0.006);
    mesh(tray, new THREE.CircleGeometry(0.625,80), black, seat.x, seat.y, 0.204);
    mesh(tray, new THREE.RingGeometry(0.61,0.64,80), matGloss, seat.x, seat.y, 0.206);
    for (const dx of [-0.29,0.29]) {
      box(tray, graphite, seat.x+dx, seat.y-0.558, 0.217, 0.105, 0.05, 0.04, 0.008);
    }
    for (let i=0; i<6; i++) {
      box(tray, graphite, face+0.036, seat.y, 0.055+i*0.052, 0.024, 1.452, 0.025, 0.003);
    }
    box(tray,black,face+0.05,seat.y,0.185,0.01,0.11,0.121,0.004);
    // Trilhos de injeção e abertura do leitor sob o DVD.
    for (const side of [-1,1]) {
      box(tray, matGloss, seat.x, seat.y+side*0.658, 0.209, 1.35, 0.027, 0.021, 0.004);
    }
    mesh(tray, new THREE.RingGeometry(0.39,0.407,80), graphite, seat.x,seat.y,0.206);
    box(tray, matBody, seat.x-0.254,seat.y,0.208,0.79,0.25,0.004);
    // Recortes da mesma arte de plataforma já distribuída com o app.
    const loader = new THREE.TextureLoader();
    loader.load('fork/logos/ps2.png', tex => {
      if (!isAlive()) { tex.dispose(); return; }
      tex.colorSpace = THREE.SRGBColorSpace;
      const badge = tex.clone();
      tex.offset.set(0.30,0);
      tex.repeat.set(0.70,1);
      badge.repeat.set(0.25,1);
      const ink = map => new THREE.MeshBasicMaterial({ map, transparent:true, depthWrite:false });
      const mark = ink(tex);
      mark.color.setHex(0x4873ff);
      mesh(ps2, new THREE.PlaneGeometry(1.18,0.57), mark, 0, 0.02, skin+0.002);
      mesh(tray, new THREE.PlaneGeometry(0.126,0.168), ink(badge), face+0.057, seat.y, 0.185).rotation.y = Math.PI/2;
      const title=printFront(ps2,'PlayStation 2',0,-0.185,skin+0.003,0.586,0.124);
      title.rotation.set(0,0,0);
      title.material.color.setHex(0x10131b);
      redraw();
    });

    const disc = new THREE.Group();
    ps2.add(disc);
    const alloy = new THREE.MeshStandardMaterial({ color:0xcad4eb, metalness:0.6, roughness:0.23 });
    // Anéis com furo passante de 15 mm e borda metálica.
    mesh(disc, new THREE.RingGeometry(0.075,DISC.r,96), alloy, 0,0,0).castShadow = true;
    const edge = new THREE.CylinderGeometry(DISC.r,DISC.r,DISC.t,96,1,true);
    mesh(disc, edge, alloy, 0,0,0).rotation.x = Math.PI/2;
    const label = plastic(0x3153b2);
    mesh(disc, new THREE.RingGeometry(0.125,0.585,96), label, 0,0,DISC.t/2);
    mesh(disc, new THREE.RingGeometry(0.084,0.117,64), matGloss, 0,0,DISC.t/2);
    mesh(disc, new THREE.RingGeometry(0.13,0.139,96), alloy, 0,0,0.007);
    // A película reflete a luz à medida que o disco muda de inclinação.
    const cover = new THREE.MeshPhysicalMaterial({
      color:0xffffff, roughness:0.44, clearcoat:0.85, clearcoatRoughness:0.22
    });
    const gameCase = new THREE.Group();
    scene.add(gameCase);
    gameCase.position.set(-1.76, floor.position.y+CASE.h/2, 0.27);
    gameCase.rotation.y = 0.26;
    box(gameCase, matBody, 0, 0, -0.05, CASE.w, CASE.h, 0.04, 0.009).castShadow = true;
    mesh(gameCase, new THREE.RingGeometry(0.61,0.646,80), graphite, 0,0,-0.025);
    mesh(gameCase, new THREE.CylinderGeometry(0.069,0.069,0.073,32), graphite, 0,0,0).rotation.x = Math.PI/2;
    const lid = new THREE.Group();
    gameCase.add(lid);
    lid.position.set(-CASE.w/2,0,CASE.d/2+0.014);
    box(lid, matBody, CASE.w/2,0,0,CASE.w,CASE.h,0.026,0.006).castShadow = true;
    cover.color.setHex(0x172449);
    // Encaixes da caixa, dobradiça e ressaltos do suporte central.
    const spine = mesh(gameCase, new THREE.CylinderGeometry(0.038,0.038,CASE.h-0.04,24),matGloss,-CASE.w/2,0,0.029);
    spine.castShadow = true;
    for (const side of [-1,1]) {
      box(gameCase,graphite,0,side*(CASE.h/2-0.024),0,CASE.w-0.024,0.037,0.094,0.008);
      box(lid,graphite,CASE.w/2,side*(CASE.h/2-0.024),-0.015,CASE.w-0.026,0.036,0.042,0.006);
      box(gameCase,matGloss,CASE.w/2-0.022,side*0.52,0,0.033,0.79,0.095,0.008);
      box(gameCase,matGloss,0,side*0.787,-0.024,1.16,0.023,0.013,0.005);
    }
    for (let i=0;i<8;i++) {
      const a = i*Math.PI/4;
      box(gameCase,graphite,0.048*Math.sin(a),0.048*Math.cos(a),0.04,0.024,0.035,0.014,0.005).rotation.z = -a;
    }
    mesh(gameCase,new THREE.RingGeometry(0.12,0.154,64),matGloss,0,0,-0.023);
    // O encarte acompanha a tampa. A arte original nunca recebe uma segunda faixa por cima.
    const pages = box(lid,silver,CASE.w/2,0,-0.027,1.154,1.63,0.021,0.006);
    const booklet = mesh(lid,new THREE.PlaneGeometry(1.132,1.603),cover,CASE.w/2,0,-0.04);
    booklet.rotation.y = Math.PI;
    for (const y of [-0.53,0.53]) {
      box(lid,matGloss,0.135,y,-0.049,0.18,0.074,0.017,0.008);
      box(lid,matGloss,1.217,y,-0.049,0.18,0.074,0.017,0.008);
    }
    pages.receiveShadow = true;
    mesh(lid, new THREE.PlaneGeometry(CASE.w-0.04,CASE.h-0.055), cover, CASE.w/2,0,0.014);
    // Filme transparente na lombada e na quina da capa.
    const seam = new THREE.MeshBasicMaterial({ color:0xb5caff, transparent:true, opacity:0.24, depthWrite:false });
    for (const x of [0.035,0.054,CASE.w-0.026]) {
      mesh(lid,new THREE.PlaneGeometry(0.009,CASE.h-0.070),seam,x,0,0.016);
    }
    if (o.cover) loader.load(o.cover, tex => {
      if (!isAlive()) { tex.dispose(); return; }
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      cover.map = tex;
      label.map = tex.clone();
      const aspect = tex.image.width/tex.image.height;
      label.map.repeat.set(Math.min(1,1/aspect),Math.min(1,aspect));
      label.map.offset.set((1-label.map.repeat.x)/2,(1-label.map.repeat.y)/2);
      for (const mat of [label,cover]) {
        mat.color.setHex(0xffffff);
        mat.needsUpdate = true;
      }
      redraw();
    });

    // Posições no referencial do console. Primeiro o DVD sai do pino,
    // depois passa pela quina, alinha com a gaveta e desce nas guias.
    const home = ps2.worldToLocal(gameCase.localToWorld(new THREE.Vector3(0,0,0.01)));
    const lift = ps2.worldToLocal(gameCase.localToWorld(new THREE.Vector3(0,0.52,1.24)));
    const open = seat.clone();
    open.x += travel;
    const above = open.clone();
    above.z += 1.26;
    above.y += 0.53;
    // Uma curva contínua, com saída na direção do pino e chegada normal à gaveta.
    const flight = new THREE.CubicBezierCurve3(home,lift,above,open);
    const caseAngle = gameCase.rotation.y-ps2.rotation.y;
    const ease = t => (t <= 0 ? 0 : t >= 1 ? 1 : t*t*(3-2*t));
    return function draw(step,t) {
      const extension = step === 1 ? 0 : step === 2 ? ease(t) : step === 5 ? 1-ease(t) : 1;
      tray.position.x = extension*travel;
      lid.rotation.y = -2.72*(step === 5 ? 1-ease(t) : step === 2 ? ease(t/0.88) : step > 2 ? 1 : 0);
      power.color.setHex(step < 2 ? 0xef3820 : 0x63ff81);
      led.color.setHex(step < 2 ? 0x131825 : 0x348aff);
      disc.rotation.x = 0;
      disc.rotation.z = 0;
      if (step < 3) {
        disc.position.copy(home);
        disc.rotation.y = caseAngle;
      } else if (step === 3) {
        const u = ease(t);
        flight.getPointAt(u,disc.position);
        const tilt = Math.sin(Math.PI*u);
        disc.rotation.y = caseAngle*(1-ease(u));
        disc.rotation.x = -0.16*tilt;
        disc.rotation.z = 0.085*tilt;
      } else {
        disc.rotation.y = 0;
        disc.position.copy(seat);
        disc.position.x += tray.position.x;
      }
    };
  }

  root.FORK_BOOT_3D = {
    create,
    available: () => !!(root.BS3D && root.BS3D.THREE && root.WebGL2RenderingContext)
  };
})(typeof window !== 'undefined' ? window : globalThis);
