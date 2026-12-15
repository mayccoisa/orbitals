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
  return {T,build:window.FORK_BOOT_PORTABLE.build};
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
    assert.ok(pack.worldToLocal(home.clone()).length()<.03);
    draw(3,0);
    assert.ok(home.distanceTo(media.position)<1e-6);
    const local = () => reader.worldToLocal(media.position.clone());
    const aligned = () => assert.ok(media.quaternion.angleTo(reader.getWorldQuaternion(new T.Quaternion()))<1e-6);
    const seat = skin==='sw' ? new T.Vector3(0,.344,0) : new T.Vector3(0,.337,-.035);
    let last = Infinity;
    for(let i=0;i<=100;i++) {
      draw(3,i/100);
      camera.updateMatrixWorld();
      const center = media.position.clone().project(camera);
      assert.ok(Math.abs(center.x)<1 && Math.abs(center.y)<1,'mídia fora de quadro');
      if(i<76) continue;
      aligned();
      const p = local();
      assert.ok(Math.abs(p.x-seat.x)<1e-6 && Math.abs(p.z-seat.z)<1e-6);
      assert.ok(p.y<last);
      last=p.y;
    }
    for(let i=0;i<=20;i++) {
      draw(5,i/20);
      aligned();
      assert.ok(local().distanceTo(seat)<1e-6);
    }
  });
}
