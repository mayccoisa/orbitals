'use strict';
// [FORK] Geometria real do Three do app sem GPU. O roteiro no Electron confere o desenho.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

function portable() {
  const window = {};
  const context = vm.createContext({window, console, document:{
    createElement: () => ({ getContext: () => ({
      createLinearGradient: () => ({addColorStop(){}}),
      createRadialGradient: () => ({addColorStop(){}}),
      save(){}, restore(){}, translate(){}, scale(){}, rotate(){}, arc(){}, clip(){},
      strokeRect(){}, fillRect(){}, fillText(){}, beginPath(){}, moveTo(){}, lineTo(){},
      bezierCurveTo(){}, stroke(){}, fill(){}
    }) })
  }});
  for (const file of ['vendor/three.bundle.js','fork/theme/console-boot-home.js','fork/theme/console-boot-portable.js']) {
    const source = fs.readFileSync(path.join(__dirname,'../../renderer',file),'utf8');
    vm.runInContext(source,context,{filename:file});
  }
  const T = window.BS3D.THREE;
  T.TextureLoader.prototype.load = () => {};
  return {T,build:window.FORK_BOOT_PORTABLE.build,timing:window.FORK_BOOT_PORTABLE.timing};
}

for (const skin of ['psp','sw']) {
  test(skin+' mantém os botões principais em relevo acima da carcaça', () => {
    const {T,build} = portable();
    const scene = new T.Scene();
    build(scene,new T.PerspectiveCamera(),{skin},()=>{},()=>true);
    const buttons = scene.getObjectsByProperty('name','botao').filter(key => key.position.y>-.3);
    assert.equal(buttons.length,skin==='psp'?4:8);
    for(const key of buttons) {
      key.geometry.computeBoundingBox();
      const height = key.geometry.boundingBox.max.y;
      assert.ok(height>.03 && height<.04);
      assert.ok(key.castShadow);
      assert.ok(key.parent.children.some(obj => obj.receiveShadow && obj.castShadow));
    }
  });
}
for (const [skin,coords] of Object.entries({
  megadrive:[0,.169,0],snes:[0,.224,0],n64:[0,.177,0],x360:[0,0,0],
  ps3:[0,.69,0],ps4:[0,.69,0],mastersystem:[0,.115,0],xbox:[0,0,0],
  sw:[0,.344,0],psp:[0,.337,-.035],psx:[0,0,.049],gba:[0,.224,.084]
})) {
  test(skin+' mantém saída contínua, alinhamento nas guias e encaixe ao fechar', () => {
    const {T,build} = portable();
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(34,1280/626,.05,60);
    const draw = build(scene,camera,{skin},()=>{},()=>true);
    const media = scene.getObjectByName('midia');
    const reader = scene.getObjectByName('leitor');
    const pack = scene.getObjectByName('caixa');
    draw(2,1);
    const home = media.position.clone();
    assert.ok(pack.worldToLocal(home.clone()).length()<.08);
    draw(3,0);
    assert.ok(home.distanceTo(media.position)<1e-6);
    const local = () => reader.worldToLocal(media.position.clone());
    const aligned = () => assert.ok(media.quaternion.angleTo(reader.getWorldQuaternion(new T.Quaternion()))<1e-6);
    const seat = new T.Vector3(...coords);
    const axis = ['psx','xbox','x360'].includes(skin)?'z':'y';
    const rollers = ['ps3','ps4'].includes(skin);
    let last = Infinity;
    for(let i=0;i<=100;i++) {
      draw(3,i/100);
      camera.updateMatrixWorld();
      const center = media.position.clone().project(camera);
      assert.ok(Math.abs(center.x)<1 && Math.abs(center.y)<1,'mídia fora de quadro');
      if(i<(rollers?61:['xbox','mastersystem','megadrive','snes','n64','x360'].includes(skin)?78:76)) continue;
      aligned();
      const p = local();
      const distance=Math.abs(p[axis]-seat[axis]);
      assert.ok(distance<last);
      last=distance;
      p[axis]=seat[axis];
      assert.ok(p.distanceTo(seat)<1e-6);
    }
    for(let i=0;i<=20;i++) {
      draw(5,i/20);
      aligned();
      assert.ok(local().distanceTo(seat)<1e-6);
    }
  });
}

for(const [skin,thickness] of [['psp',.042],['sw',.03]]) {
  test(skin+' preserva a espessura da mídia dentro do leitor fechado', () => {
    const {T,build}=portable();
    const scene=new T.Scene();
    const draw=build(scene,new T.PerspectiveCamera(),{skin},()=>{},()=>true);
    draw(5,1);
    scene.updateMatrixWorld(true);
    const media=scene.getObjectByName('midia');
    const parts=scene.children.filter(obj=>obj!==media);
    // Um bloco que engloba toda a mídia pode não expor faces aos raios internos.
    const center=media.getWorldPosition(new T.Vector3());
    for(const part of parts) part.traverse(obj=>{
      if(obj.geometry?.type!=='BoxGeometry') return;
      obj.geometry.computeBoundingBox();
      assert.ok(!obj.geometry.boundingBox.containsPoint(obj.worldToLocal(center.clone())),
        'bloco sólido no centro do leitor');
    });
    // A partir de cada face, procure uma parede que invada a mídia.
    for(const x of [-.06,0,.06]) for(const y of [-.1,0,.1]) for(const sign of [-1,1]) {
      const origin=media.localToWorld(new T.Vector3(x,y,sign*thickness/2));
      const direction=new T.Vector3(0,0,-sign).applyQuaternion(media.quaternion);
      const ray=new T.Raycaster(origin,direction,0,thickness-.0001);
      assert.equal(ray.intersectObjects(parts,true).length,0,'obstrução em '+[x,y,sign]);
    }
  });
}

test('psx só acende o LED ao travar POWER depois de fechar a tampa', () => {
  const {T,build,timing} = portable();
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(34,1280/626,.05,60);
  const draw = build(scene,camera,{skin:'psx'},()=>{},()=>true);
  const button = scene.getObjectByName('psx-power');
  const led = scene.getObjectByName('psx-led');
  const {lid,press,click,release,close} = timing.psx;
  const at = ms => draw(5,ms/close);
  assert.ok(lid<press && press<click && click<release && release<close);
  draw(1,1);
  const start = camera.position.clone();
  const off = led.material.color.getHex();
  at(lid);
  assert.equal(button.position.z,0);
  at(click-1);
  assert.equal(led.material.color.getHex(),off);
  assert.ok(button.position.z<-.03);
  at(click);
  assert.equal(led.material.color.getHex(),0x54ff83);
  const bottom = button.position.z;
  at(release);
  assert.ok(button.position.z>bottom && button.position.z<0);
  at(close);
  assert.equal(led.material.color.getHex(),0x54ff83);
  assert.ok(camera.position.distanceTo(start)<1e-6);
});

for(const skin of ['ps3','ps4','xbox','mastersystem','megadrive','snes','n64','x360']) {
  test(skin+' mantém o caminho da mídia livre na entrada do leitor', () => {
    const {T,build}=portable();
    const scene=new T.Scene();
    const draw=build(scene,new T.PerspectiveCamera(),{skin},()=>{},()=>true);
    draw(4,1);
    scene.updateMatrixWorld(true);
    const reader=scene.getObjectByName('leitor');
    const frame=reader.parent;
    const cart=['mastersystem','megadrive','snes','n64'].includes(skin), tray=['xbox','x360'].includes(skin);
    // Traçar linhas entre a frente e o fundo do canal, sem contar a bandeja móvel.
    const fixed=frame.children.filter(obj=>obj!==reader);
    const direction=new T.Vector3(0,cart?-1:1,0).applyQuaternion(reader.getWorldQuaternion(new T.Quaternion()));
    const reach=cart?.57:tray?1.38:1.33;
    const span=({megadrive:.55,snes:.68,n64:.58})[skin] || (tray?.657:cart?.494:.593);
    for(const x of [-span,0,span]) for(const z of cart?[-.069,.069]:[-.006,.006]) {
      const origin=reader.localToWorld(new T.Vector3(x,cart?.38:tray?.72:-.05,z));
      const ray=new T.Raycaster(origin,direction,0,reach);
      const hits=ray.intersectObjects(fixed,true);
      assert.equal(hits.length,0,'obstrução em '+[x,z,hits[0]?.object.position.toArray()]);
    }
    if(tray) {
      const start=reader.position.clone();
      draw(5,1);
      const delta=start.sub(reader.position);
      assert.ok(delta.z>1.35);
      assert.equal(Math.hypot(delta.x,delta.y),0);
    }
  });
}

test('Master System liga após o encaixe e o PS4 troca a luz após a tração', () => {
  const {T,build,timing}=portable();
  for(const skin of ['mastersystem','ps4']) {
    const scene=new T.Scene();
    const draw=build(scene,new T.PerspectiveCamera(),{skin},()=>{},()=>true);
    let light;
    scene.traverse(obj=>{if(obj.material?.name==='indicador') light=obj.material;});
    draw(4,1);
    const before=light.color.getHex();
    if(skin==='mastersystem') {
      const button=scene.getObjectByName('master-power');
      const z=button.position.z;
      const {click,close}=timing[skin];
      draw(5,(click-2)/close);
      assert.equal(light.color.getHex(),before);
      draw(5,click/close);
      assert.ok(button.position.z<z-.03);
    } else {
      assert.equal(before,0x098cff);
      draw(5,0);
    }
    assert.notEqual(light.color.getHex(),before);
  }
});

test('Master System mantém a entrada de cartão atrás da borda frontal', () => {
  const {T,build}=portable();
  const scene=new T.Scene();
  const draw=build(scene,new T.PerspectiveCamera(),{skin:'mastersystem'},()=>{},()=>true);
  draw(1,1);
  scene.updateMatrixWorld(true);
  const body=scene.getObjectByName('leitor').parent;
  const direction=new T.Vector3(0,0,-1).applyQuaternion(body.getWorldQuaternion(new T.Quaternion()));
  function depth(x) {
    const origin=body.localToWorld(new T.Vector3(x,.157,1));
    return new T.Raycaster(origin,direction).intersectObject(body,true)[0].distance;
  }
  for(const x of [.61,.84,1.07]) {
    assert.ok(depth(x)-depth(1.43)>.20);
    assert.ok(depth(x)-depth(.41)>.20);
  }
});

test('Xbox clássico mantém a chave menor abaixo do único anel de luz', () => {
  const {T,build}=portable();
  const scene=new T.Scene();
  build(scene,new T.PerspectiveCamera(),{skin:'xbox'},()=>{},()=>true);
  const body=scene.getObjectByName('leitor').parent;
  const rings=body.children.filter(part=>part.material?.name==='indicador');
  assert.equal(rings.length,1);
  const keys=body.children.filter(part=>part.geometry?.type==='CylinderGeometry' &&
    part.position.z>1.23 && part.position.x===0);
  assert.ok(keys.some(key=>key.position.y<rings[0].position.y && key.geometry.parameters.radiusTop<.05));
});

for(const skin of ['megadrive','snes','n64']) {
  test(skin+' abre o leitor antes do contato e só liga após assentar', () => {
    const {T,build,timing}=portable();
    const scene=new T.Scene();
    const draw=build(scene,new T.PerspectiveCamera(),{skin},()=>{},()=>true);
    const reader=scene.getObjectByName('leitor');
    const gates=reader.getObjectsByProperty('name','aba');
    const power=scene.getObjectByName('chave');
    const media=scene.getObjectByName('midia');
    const pack=scene.getObjectByName('caixa');
    let led;
    scene.traverse(obj=>{if(obj.material?.name==='indicador') led=obj.material;});
    draw(1,1);
    assert.equal(gates.length,skin==='snes'?1:2);
    assert.ok(gates.every(g=>g.rotation.x===0));
    const off=led.color.getHex(), start=power.position.clone();
    if(skin!=='megadrive') {
      draw(3,.32);
      const point=pack.worldToLocal(media.position.clone());
      assert.ok(point.y-(skin==='snes'?.44:.375)>.635);
      assert.ok(Math.abs(point.x)<1e-6);
      assert.ok(media.quaternion.angleTo(pack.quaternion)<1e-6);
    }
    draw(3,.81);
    const bottom=reader.worldToLocal(media.position.clone()).y-
      ({megadrive:.364,snes:.44,n64:.375})[skin];
    assert.ok(bottom>0);
    assert.ok(gates.every(g=>Math.abs(g.rotation.x)>1.55));
    draw(4,1);
    assert.ok(power.position.distanceTo(start)<1e-6);
    assert.equal(led.color.getHex(),off);
    const {click,close}=timing[skin];
    draw(5,(click-1)/close);
    assert.equal(led.color.getHex(),off);
    draw(5,click/close);
    assert.ok(power.position.distanceTo(start)>.08);
    assert.notEqual(led.color.getHex(),off);
  });
}
