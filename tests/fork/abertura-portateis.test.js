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
      fillRect(){}, fillText(){}, beginPath(){}, moveTo(){}, lineTo(){},
      bezierCurveTo(){}, stroke(){}, fill(){}
    }) })
  }});
  for (const file of ['vendor/three.bundle.js','fork/theme/console-boot-portable.js']) {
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
    const axis = skin==='psx'?'z':'y';
    let last = Infinity;
    for(let i=0;i<=100;i++) {
      draw(3,i/100);
      camera.updateMatrixWorld();
      const center = media.position.clone().project(camera);
      assert.ok(Math.abs(center.x)<1 && Math.abs(center.y)<1,'mídia fora de quadro');
      if(i<76) continue;
      aligned();
      const p = local();
      assert.ok(p[axis]<last);
      last=p[axis];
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
