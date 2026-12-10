'use strict';
// [FORK] Modelo 3D da abertura por plataforma (docs/ABERTURA-PLATAFORMA-PLAN.md).
// PS2 "fat" em pé, medidas reais em centímetros convertidas para unidades (1 un = 10 cm):
//   corpo 17,8 x 30,1 x 7,8  ·  disco 12 cm  ·  caixa 13,5 x 19  ·  base azul
// Usa o three.js que o app já carrega (window.BS3D, o mesmo do Inspect e do museu): RoundedBoxGeometry para o
// corpo e RoomEnvironment para o reflexo do plástico. O wordmark é textura desenhada — recriação, não arte original.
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
  const YAW = -0.24;                       // quase de frente: a face grande domina, a espessura aparece de lado

  function wordmarkTexture() {
    const c = root.document.createElement('canvas');
    c.width = 1024; c.height = 560;
    const g = c.getContext('2d');
    g.save();
    g.translate(46, 260);
    g.transform(1, 0, -0.17, 1, 0, 0);
    const grad = g.createLinearGradient(0, -170, 0, 70);
    grad.addColorStop(0, '#eef4ff');
    grad.addColorStop(0.42, '#aec4f2');
    grad.addColorStop(1, '#6b87d4');
    g.fillStyle = grad;
    g.shadowColor = 'rgba(70,110,210,.5)';
    g.shadowBlur = 22;
    g.font = '800 268px system-ui, Segoe UI, sans-serif';
    g.fillText('PS2', 0, 0);
    g.restore();
    g.fillStyle = 'rgba(214,226,248,.6)';
    g.font = '400 50px system-ui, Segoe UI, sans-serif';
    g.fillText('PlayStation 2', 72, 400);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  function groovesTexture() {
    const c = root.document.createElement('canvas');
    c.width = 128; c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#0a0c10'; g.fillRect(0, 0, c.width, c.height);
    for (let y = 0; y < c.height; y += 9) {
      g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(0, y, c.width, 1);
      g.fillStyle = 'rgba(0,0,0,.9)'; g.fillRect(0, y + 1, c.width, 4);
      g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(0, y + 5, c.width, 1);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 1.6);
    return tex;
  }

  function create(canvas, opts) {
    const o = opts || {};
    const W = () => canvas.clientWidth || 1280;
    const H = () => canvas.clientHeight || 720;

    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setPixelRatio(Math.min(root.devicePixelRatio || 1, 1.5));
    renderer.setSize(W(), H(), false);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, W() / H(), 0.05, 60);
    camera.position.set(1.7, 0.66, 7.1);
    camera.lookAt(0.04, 0.04, 0);

    // reflexo do ambiente: é o que faz o plástico preto parecer plástico, e não um retângulo fosco
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new B.RoomEnvironment(), 0.04).texture;
    pm.dispose();

    const key = new THREE.DirectionalLight(0xffffff, 1.8);
    key.position.set(2.4, 3.6, 4.2);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -3.6; key.shadow.camera.right = 3.6;
    key.shadow.camera.top = 4; key.shadow.camera.bottom = -2;
    key.shadow.bias = -0.0015;
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xb9c6ff, 0.9);
    rim.position.set(-3.4, 1.6, -2.6);
    scene.add(rim);
    const fill = new THREE.DirectionalLight(0xfff3ea, 0.45);
    fill.position.set(-2.2, -1.2, 3.4);
    scene.add(fill);

    // ---------- materiais ----------
    const matBody = new THREE.MeshPhysicalMaterial({ color: 0x0d0f14, roughness: 0.44, metalness: 0.08, clearcoat: 0.5, clearcoatRoughness: 0.35 });
    const matDark = new THREE.MeshStandardMaterial({ color: 0x05060a, roughness: 0.7, metalness: 0.15 });
    const matGloss = new THREE.MeshPhysicalMaterial({ color: 0x121620, roughness: 0.3, metalness: 0.12, clearcoat: 0.6, clearcoatRoughness: 0.2 });
    const matBlue = new THREE.MeshPhysicalMaterial({ color: 0x2f6fd0, roughness: 0.36, metalness: 0.18, clearcoat: 0.6, clearcoatRoughness: 0.28 });
    const matLed = new THREE.MeshStandardMaterial({ color: 0xbcd0ff, emissive: 0x4f7dff, emissiveIntensity: 0.2, roughness: 0.35 });

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0x05070c, roughness: 0.86, metalness: 0.05 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.62;
    floor.receiveShadow = true;
    scene.add(floor);

    // ---------- o PS2 em pé ----------
    const ps2 = new THREE.Group();
    ps2.rotation.y = YAW;
    scene.add(ps2);

    const body = new THREE.Mesh(new RB(BODY.w, BODY.h, BODY.d, 4, 0.05), matBody);
    body.castShadow = true; body.receiveShadow = true;
    ps2.add(body);

    // faixa de ventilação (no PS2 em pé é o topo da face grande)
    const grooves = new THREE.Mesh(new THREE.PlaneGeometry(BODY.w * 0.95, BODY.h * 0.2), new THREE.MeshStandardMaterial({ map: groovesTexture(), roughness: 0.72, metalness: 0.08 }));
    grooves.position.set(0, BODY.h * 0.36, BODY.d / 2 + 0.0006);
    ps2.add(grooves);

    // wordmark
    const mark = new THREE.Mesh(
      new THREE.PlaneGeometry(BODY.w * 0.74, BODY.h * 0.31),
      new THREE.MeshBasicMaterial({ map: wordmarkTexture(), transparent: true, opacity: 0.96, depthWrite: false })
    );
    mark.position.set(-BODY.w * 0.05, -BODY.h * 0.05, BODY.d / 2 + 0.0012);
    ps2.add(mark);

    // coluna de saídas perto da borda direita
    for (let i = 0; i < 8; i++) {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(BODY.w * 0.05, 0.01, 0.008), matDark);
      slot.position.set(BODY.w * 0.4, BODY.h * 0.2 - i * 0.038, BODY.d / 2 + 0.002);
      ps2.add(slot);
    }

    // a espessura: a gaveta da bandeja entra pela direita e sai pela direita. A gaveta é larga em x (a
    // profundidade dela, 15 cm) e fina em z (2 cm): é assim que um disco de 12 cm cabe em pé nela.
    const trayGroup = new THREE.Group();
    ps2.add(trayGroup);
    const tray = new THREE.Mesh(new RB(1.46, BODY.h * 0.78, 0.16, 2, 0.012), matGloss);
    tray.castShadow = true;
    tray.position.set(BODY.w / 2 - 0.73, 0, 0);
    trayGroup.add(tray);
    // o rebaixo onde o disco encaixa, na face da gaveta
    const recess = new THREE.Mesh(new THREE.CircleGeometry(DISC.r, 48), matDark);
    recess.position.set(BODY.w / 2 - 0.73, 0, 0.081);
    trayGroup.add(recess);

    const face = BODY.w / 2;
    const addBtn = (y, h, z, mat) => {
      const m = new THREE.Mesh(new RB(0.02, h, z, 2, 0.004), mat || matGloss);
      m.position.set(face + 0.008, y, 0);
      m.castShadow = true;
      ps2.add(m);
    };
    addBtn(BODY.h * 0.31, 0.05, BODY.d * 0.15);
    addBtn(BODY.h * 0.26, 0.05, BODY.d * 0.15);
    for (let i = 0; i < 2; i++) {
      const mc = new THREE.Mesh(new RB(0.014, 0.028, BODY.d * 0.52, 2, 0.003), matDark);
      mc.position.set(face + 0.006, BODY.h * 0.13 - i * 0.058, 0.005);
      ps2.add(mc);
    }
    for (let i = 0; i < 2; i++) {
      const usb = new THREE.Mesh(new RB(0.012, 0.022, 0.05, 2, 0.003), matDark);
      usb.position.set(face + 0.006, -BODY.h * 0.17, -0.13 + i * 0.08);
      ps2.add(usb);
    }
    const power = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.018, 32), matGloss);
    power.rotation.z = Math.PI / 2;
    power.position.set(face + 0.009, -BODY.h * 0.31, -BODY.d * 0.2);
    ps2.add(power);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.014, 0.055), matLed);
    led.position.set(face + 0.007, -BODY.h * 0.39, -BODY.d * 0.2);
    ps2.add(led);

    // ---------- base azul ----------
    const standShape = new THREE.Shape();
    standShape.moveTo(-BODY.w * 0.6, 0);
    standShape.lineTo(BODY.w * 0.6, 0);
    standShape.lineTo(BODY.w * 0.68, -0.15);
    standShape.lineTo(-BODY.w * 0.68, -0.15);
    standShape.closePath();
    const stand = new THREE.Mesh(
      new THREE.ExtrudeGeometry(standShape, { depth: BODY.d * 0.92, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }),
      matBlue
    );
    stand.position.set(0, -BODY.h / 2 + 0.05, -BODY.d * 0.46);
    stand.castShadow = true; stand.receiveShadow = true;
    ps2.add(stand);

    // a base fica no chão (o corpo começa 0,15 acima, que é a altura da base azul)
    const FLOOR_Y = -1.62;
    ps2.position.y = FLOOR_Y + 0.15 + BODY.h / 2;

    // posições da bandeja (dentro e fora), no mundo: em pé, o disco fica paralelo à face grande, com a
    // face de fora virada para quem olha
    const TRAY_OUT = 0.55;
    const trayInWorld = ps2.localToWorld(new THREE.Vector3(BODY.w / 2 - 0.73, 0, 0.1));
    const trayOutWorld = ps2.localToWorld(new THREE.Vector3(BODY.w / 2 - 0.73 + TRAY_OUT, 0, 0.1));

    // ---------- o DVD de 12 cm ----------
    const discPivot = new THREE.Group();
    scene.add(discPivot);
    const spinner = new THREE.Group();
    discPivot.add(spinner);

    const discSide = new THREE.MeshPhysicalMaterial({ color: 0xd8e2f4, roughness: 0.22, metalness: 0.35, clearcoat: 0.7, clearcoatRoughness: 0.15 });
    const discMesh = new THREE.Mesh(new THREE.CylinderGeometry(DISC.r, DISC.r, DISC.t, 64), [discSide, discSide, discSide]);
    discMesh.rotation.x = Math.PI / 2;
    discMesh.castShadow = true;
    spinner.add(discMesh);
    const labelMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.42, clearcoat: 0.4, clearcoatRoughness: 0.3 });
    const label = new THREE.Mesh(new THREE.CircleGeometry(DISC.r * 0.995, 64), labelMat);
    label.position.z = DISC.t / 2 + 0.0012;
    spinner.add(label);
    const hub = new THREE.Mesh(new THREE.CircleGeometry(DISC.r * 0.12, 32), new THREE.MeshStandardMaterial({ color: 0x0a0c11, roughness: 0.55 }));
    hub.position.z = DISC.t / 2 + 0.0034;
    spinner.add(hub);
    const sheen = new THREE.Mesh(new THREE.CircleGeometry(DISC.r * 0.995, 64), new THREE.MeshBasicMaterial({ color: 0xc6d8ff, transparent: true, opacity: 0.08, depthWrite: false }));
    sheen.position.z = DISC.t / 2 + 0.0022;
    spinner.add(sheen);
    if (o.cover) {
      new THREE.TextureLoader().load(o.cover, t => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        labelMat.map = t;
        labelMat.needsUpdate = true;
      });
    }

    // ---------- a caixa do jogo: costas e tampa, com o disco dentro ----------
    const caseGroup = new THREE.Group();
    caseGroup.position.set(-1.62, -0.52, 0.62);
    caseGroup.rotation.set(0.1, 0.36, -0.05);
    scene.add(caseGroup);

    const caseBack = new THREE.Mesh(new RB(CASE.w, CASE.h, 0.04, 2, 0.008), matDark);
    caseBack.position.z = -0.05;
    caseBack.castShadow = true;
    caseGroup.add(caseBack);

    const lidPivot = new THREE.Group();
    lidPivot.position.x = -CASE.w / 2;   // dobradiça na borda esquerda
    caseGroup.add(lidPivot);
    const lidBox = new THREE.Mesh(new RB(CASE.w, CASE.h, 0.022, 2, 0.006), matGloss);
    lidBox.position.set(CASE.w / 2, 0, 0.075);
    lidBox.castShadow = true;
    lidPivot.add(lidBox);
    const lidMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0 });
    const lidArt = new THREE.Mesh(new THREE.PlaneGeometry(CASE.w * 0.95, CASE.h * 0.95), lidMat);
    lidArt.position.set(CASE.w / 2, 0, 0.087);
    lidPivot.add(lidArt);
    if (o.cover) {
      new THREE.TextureLoader().load(o.cover, t => {
        t.colorSpace = THREE.SRGBColorSpace;
        lidMat.map = t;
        lidMat.needsUpdate = true;
      });
    }

    // ---------- linha do tempo ----------
    // o disco começa DENTRO da caixa (no plano dela, entre as costas e a tampa)
    caseGroup.updateMatrixWorld(true);
    const homeWorld = caseGroup.localToWorld(new THREE.Vector3(0, 0, 0.012));
    const HOME = { x: homeWorld.x, y: homeWorld.y, z: homeWorld.z, turn: caseGroup.rotation.y };
    const now = { tray: 0, rotX: 0, led: 0, lid: 0, vis: 1, disc: { x: HOME.x, y: HOME.y, z: HOME.z }, turn: HOME.turn, spin: 0 };
    const goal = { tray: 0, led: 0, lid: 0, vis: 1, disc: { x: HOME.x, y: HOME.y, z: HOME.z }, turn: HOME.turn };

    function setStep(n) {
      goal.vis = 1;
      if (n <= 1) {
        goal.tray = 0; goal.turn = HOME.turn; goal.led = 0; goal.lid = 0;
        goal.disc.x = HOME.x; goal.disc.y = HOME.y; goal.disc.z = HOME.z;
      } else if (n === 2) {
        goal.tray = TRAY_OUT; goal.led = 0; goal.lid = 1; goal.turn = HOME.turn;
        goal.disc.x = HOME.x + 0.02; goal.disc.y = HOME.y + 0.1; goal.disc.z = HOME.z + 0.14;
      } else if (n === 3) {
        goal.tray = TRAY_OUT; goal.lid = 1; goal.turn = 0;
        goal.disc.x = HOME.x + 0.62; goal.disc.y = HOME.y + 0.42; goal.disc.z = HOME.z + 0.22;
      } else if (n === 4) {
        goal.tray = TRAY_OUT; goal.turn = 0; goal.lid = 1;
        // o alvo é o rebaixo da gaveta medido no mundo, com a gaveta JÁ fora (senão mede a posição fechada)
        const prevX = trayGroup.position.x;
        trayGroup.position.x = TRAY_OUT;
        ps2.updateMatrixWorld(true);
        const w = recess.getWorldPosition(new THREE.Vector3());
        trayGroup.position.x = prevX;
        const nrm = new THREE.Vector3(0, 0, 1).applyQuaternion(ps2.quaternion).multiplyScalar(0.1);
        goal.disc.x = w.x + nrm.x; goal.disc.y = w.y + nrm.y; goal.disc.z = w.z + nrm.z;
      } else {
        // a bandeja volta com o disco dentro: o disco entra e some atrás da frente
        goal.tray = 0; goal.turn = 0; goal.led = 1; goal.lid = 0; goal.vis = 0;
        goal.disc.x = trayInWorld.x; goal.disc.y = trayInWorld.y; goal.disc.z = trayInWorld.z;
      }
    }

    const lerp = (a, b, t) => a + (b - a) * t;
    let raf = 0, last = 0, alive = true;
    function frame(ts) {
      if (!alive) return;
      raf = root.requestAnimationFrame(frame);
      const dt = Math.min(0.05, (ts - last) / 1000 || 0.016);
      last = ts;
      const k = 1 - Math.pow(0.0012, dt);
      now.tray = lerp(now.tray, goal.tray, k);
      now.led = lerp(now.led, goal.led, k);
      now.turn = lerp(now.turn, goal.turn, k);
      now.lid = lerp(now.lid, goal.lid, k);
      now.vis = lerp(now.vis, goal.vis, k);
      now.disc.x = lerp(now.disc.x, goal.disc.x, k);
      now.disc.y = lerp(now.disc.y, goal.disc.y, k);
      now.disc.z = lerp(now.disc.z, goal.disc.z, k);

      trayGroup.position.x = now.tray;
      discPivot.visible = now.vis > 0.04;
      discPivot.position.set(now.disc.x, now.disc.y, now.disc.z);
      discPivot.rotation.y = now.turn;
      // a tampa abre para a esquerda e o disco sai do bolso
      lidPivot.rotation.y = -now.lid * 0.78;
      // gira sempre que está no ar; no encaixe, desacelera
      const spinning = goal.turn !== 0 ? 1.2 : 2.8;
      now.spin += dt * spinning;
      spinner.rotation.z = now.spin;

      matLed.emissiveIntensity = 0.15 + now.led * 3.2;
      matLed.color.setRGB(0.66 + 0.26 * now.led, 0.75 + 0.17 * now.led, 1);

      renderer.render(scene, camera);
    }
    raf = root.requestAnimationFrame(frame);

    setStep(1);

    function resize() {
      camera.aspect = W() / H();
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(root.devicePixelRatio || 1, 1.5));
      renderer.setSize(W(), H(), false);
    }

    function dispose() {
      alive = false;
      if (raf) root.cancelAnimationFrame(raf);
      raf = 0;
      scene.traverse(obj => {
        if (obj.geometry) obj.geometry.dispose();
        const m = obj.material;
        if (!m) return;
        (Array.isArray(m) ? m : [m]).forEach(x => {
          if (x.map) x.map.dispose();
          x.dispose();
        });
      });
      if (scene.environment) scene.environment.dispose();
      renderer.dispose();
      if (renderer.forceContextLoss) renderer.forceContextLoss();
    }

    return { setStep, resize, dispose };
  }

  root.FORK_BOOT_3D = {
    create,
    available: () => !!(root.BS3D && root.BS3D.THREE && root.document && root.document.createElement('canvas').getContext('webgl2'))
  };
})(typeof window !== 'undefined' ? window : globalThis);
