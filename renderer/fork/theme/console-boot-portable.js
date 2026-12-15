'use strict';
// [FORK] Portáteis da abertura. Uma unidade vale 100 mm. O eixo Z aponta para o observador.
(function (root) {
  const { THREE: T, RoundedBoxGeometry } = root.BS3D;
  const PI = Math.PI;
  const timing = {
    psp: { open: 410, rise: 1190, seat: 2380, run: 2480, close: 810 },
    sw: { open: 350, rise: 950, seat: 2320, run: 2450, close: 540 }
  };
  const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x*x*(3-2*x);
  const vec = (x,y,z) => new T.Vector3(x,y,z);
  const plastic = (color, roughness=.56, metalness=.06) =>
    new T.MeshStandardMaterial({color,roughness,metalness});
  const ink = color => new T.MeshBasicMaterial({color});
  function put(parent, part, x=0,y=0,z=0) {
    part.position.set(x,y,z);
    parent.add(part);
    return part;
  }
  const group = (p,...pos) => put(p,new T.Group(),...pos);
  const mesh = (p,g,m,...pos) => put(p,new T.Mesh(g,m),...pos);
  const box = (p,m,x,y,z,w,h,d,r=0) =>
    mesh(p,r ? new RoundedBoxGeometry(w,h,d,2,r) : new T.BoxGeometry(w,h,d),m,x,y,z);
  const plane = (p,m,x,y,z,w,h) => mesh(p,new T.PlaneGeometry(w,h),m,x,y,z);
  const disk = (p,m,x,y,z,r,inner=0) =>
    mesh(p,inner ? new T.RingGeometry(inner,r,64) : new T.CircleGeometry(r,64),m,x,y,z);
  function cylinder(p,m,x,y,z,r,h) {
    const obj = mesh(p,new T.CylinderGeometry(r,r,h,40),m,x,y,z);
    obj.rotation.x = PI/2;
    return obj;
  }
  // Raios independentes na silhueta. O chanfro da carcaça tem poucos milímetros.
  function shell(p,m,x,y,z,w,h,d,r,b=.006) {
    const [l,a,c,k] = Array.isArray(r) ? r : [r,r,r,r];
    const s = new T.Shape();
    const u = w/2-b, v = h/2-b;
    s.moveTo(-u+l,v);
    s.lineTo(u-a,v); s.quadraticCurveTo(u,v,u,v-a);
    s.lineTo(u,-v+c); s.quadraticCurveTo(u,-v,u-c,-v);
    s.lineTo(-u+k,-v); s.quadraticCurveTo(-u,-v,-u,-v+k);
    s.lineTo(-u,v-l); s.quadraticCurveTo(-u,v,-u+l,v);
    const geo = new T.ExtrudeGeometry(s,{depth:d-2*b,bevelSize:b,bevelThickness:b,bevelSegments:b>.01?6:3,curveSegments:w>.3?30:12});
    return mesh(p,geo,m,x,y,z-d/2+b);
  }
  function painted(w,h,draw) {
    const canvas = document.createElement('canvas');
    canvas.width=w; canvas.height=h;
    draw(canvas.getContext('2d'),w,h);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=4;
    return new T.MeshBasicMaterial({ map, transparent:true, depthWrite:false });
  }
  function mark(p,str,x,y,z,w,h,color='#e6ebf1') {
    const material=painted(Math.ceil(64*w/h),64,(g,a) => {
      g.font='500 51px Arial'; g.textAlign='center'; g.fillStyle=color;
      g.fillText(str,a/2,50,a);
    });
    return plane(p,material,x,y,z,w,h);
  }
  function waves(g,w,h) {
    for (let i=0;i<50;i++) {
      g.beginPath();
      g.moveTo(0,h*(.57-i*.004));
      g.bezierCurveTo(w*.35,h*(.1+i*.012),w*.64,h*(.85-i*.014),w,h*(.24+i*.007));
      g.strokeStyle='rgba(221,248,255,'+(i===0 ? .64:.028)+')';
      g.lineWidth=i===0?1:3;
      g.stroke();
    }
  }
  // Luz e reflexos do cenário são compostos uma vez, em coordenadas de 1600 × 900.
  function glow(g,x,y,w,h,color) {
    g.save();
    g.translate(x,y);
    g.scale(w,h);
    const light=g.createRadialGradient(0,0,0,0,0,1);
    light.addColorStop(0,color);
    light.addColorStop(1,color.slice(0,7)+'00');
    g.fillStyle=light;
    g.fillRect(-1,-1,2,2);
    g.restore();
  }
  function pspSky(g) {
    glow(g,530,302,810,380,'#26b7ee82');
    glow(g,1230,354,750,382,'#7656fa8a');
    g.save();
    g.globalCompositeOperation='lighter';
    // Feixes com curvaturas distintas. As linhas convergem perto do centro da tela.
    for(let i=0;i<3;i++) {
      const hue=['#40dfff','#7b93ff','#b9eaff'][i];
      for(let j=0;j<56;j++) {
        const u=j/55;
        g.beginPath();
        g.moveTo(-20,158+i*97+u*132);
        g.bezierCurveTo(323,625-i*196-u*190,615,95+i*159+u*140,921,319+i*23-u*35);
        g.bezierCurveTo(1230,550-i*147-u*145,1415,233+i*104+u*150,1620,91+i*87+u*86);
        g.strokeStyle=hue;
        g.globalAlpha=j===0 ? .48:.008+.046*(1-u)**3;
        g.lineWidth=j===0 ? 1.3:3;
        g.stroke();
      }
    }
    g.restore();
    let seed=2004;
    const rand=()=> (seed=seed*16807%2147483647)/2147483647;
    for(let i=0;i<94;i++) {
      const x=rand()*1600,y=62+rand()*506,r=rand()**4*3+.7;
      glow(g,x,y,r*4,r*4,'#8ccaff30');
      glow(g,x,y,r,r,'#dbfcffba');
    }
    glow(g,814,569,772,76,'#5dcfff46');
  }
  function switchSky(g) {
    // Dos dois lados, o recorte do Joy-Con reaparece na iluminação do estúdio.
    for(const [side,color] of [[0,'#05cfff'],[1,'#ff393d']]) {
      g.save();
      if(side) {g.translate(1600,0);g.scale(-1,1);}
      g.translate(-48,0);
      glow(g,116,338,762,504,color+'77');
      glow(g,450,540,553,112,color+'6f');
      g.strokeStyle=color;
      for(const [width,alpha] of [[74,.04],[26,.07],[7,.19],[2,.72]]) {
        g.lineWidth=width;
        g.globalAlpha=alpha;
        g.beginPath();
        g.moveTo(-40,559);
        g.lineTo(59,559);
        g.bezierCurveTo(164,559,204,495,204,405);
        g.lineTo(204,219);
        g.bezierCurveTo(204,102,123,38,-40,38);
        g.stroke();
      }
      g.globalAlpha=1;
      glow(g,98,194,88,88,color+'66');
      g.beginPath();
      g.arc(98,194,46,0,PI*2);
      g.fillStyle='#040f2844';
      g.fill();
      g.strokeStyle=color+'99';
      g.stroke();
      glow(g,241,568,492,9,color+'79');
      glow(g,248,604,478,82,color+'4a');
      g.restore();
    }
  }
  function backdrop(canvas,skin) {
    const g=canvas.getContext('2d');
    if (skin==='psp') pspSky(g);
    else switchSky(g);
    glow(g,1020,565,385,36,'#010417bf');
    glow(g,430,595,230,35,'#010417ad');
  }
  function stick(p,x,y,z,r,m,flat=false) {
    cylinder(p,m.black,x,y,z,r*1.18,.016);
    cylinder(p,m.gray,x,y,z+.01,r,.018);
    const top=z+(flat ? .039:.084);
    cylinder(p,m.black,x,y,(z+top)/2,r*.62,top-z);
    cylinder(p,m.gray,x,y,top,r,.026).castShadow=true;
    cylinder(p,m.key,x,y,top+.013,r*.94,.012).castShadow=true;
    disk(p,m.gray,x,y,top+.02,r*.78,r*.73);
    if (flat) for(let i=-2;i<=2;i++) for(let j=-2;j<=2;j++) {
      if (i*i+j*j<7) disk(p,m.black,x+i*.014,y+j*.014,top+.021,.004);
    }
  }
  // Perfil axial em torno do botão. A parede escura termina num ombro
  // arredondado que reflete a luz mesmo quando a face está de frente.
  function keycap(p,m,x,y,z,r,h) {
    disk(p,m.black,x,y,z,r+.005);
    const profile = [
      [.88,0],[.89,.003],[.98,.006],[1,.009],[1,h-.009],
      [.98,h-.006],[.93,h-.003],[.86,h-.001],[.76,h],[0,h]
    ].map(([radius,height]) => new T.Vector2(radius*r,height));
    const geometry = new T.LatheGeometry(profile,48);
    const tones = [.12,.12,.23,.32,.46,.74,1,1,1,1];
    const colors = [];
    for(let i=0;i<geometry.attributes.position.count;i++) {
      const value=tones[i%profile.length];
      colors.push(value,value,value);
    }
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    const cap=mesh(p,geometry,m.cap,x,y,z);
    cap.rotation.x=PI/2;
    cap.castShadow=true;
    cap.name='botao';
    return z+h;
  }
  function buttons(p,x,y,z,labels,spacing,r,m,height) {
    labels.forEach((label,i)=>{
      const a=x+Math.sin(i*PI/2)*spacing, b=y+Math.cos(i*PI/2)*spacing;
      const top=keycap(p,m,a,b,z,r,height);
      mark(p,label,a,b,top+.0006,r*1.52,r*1.55);
    });
  }

  function pspModel(scene,m,media,label,logo) {
    const device=group(scene,.64,-.08,0);
    const front=group(device);
    const rear=group(device);
    rear.rotation.y=PI;
    const gloss=plastic(0x090b11,.30,.18);
    // 169,4 × 71,4 × 18,6 mm. Leitor central rebaixado entre as duas empunhaduras.
    shell(front,m.silver,0,0,.012,1.69,.71,.052,.254,.014);
    const face=shell(front,gloss,0,0,.057,1.694,.714,.072,.255,.016);
    face.castShadow=face.receiveShadow=true;
    for(const side of [-1,1]) {
      shell(rear,gloss,side*.604,0,.055,.476,.707,.074,
        side<0?[.24,.026,.026,.24]:[.026,.24,.24,.026],.015);
      box(front,m.silver,side*.663,.326,0,.226,.048,.122,.022);
      box(front,m.black,side*.524,.133,.094,.052,.017,.005,.002);
      for(let i=-1;i<=1;i++) disk(front,m.gray,side*.524+i*.013,.133,.097,.004);
      for(const y of [-.239,.239]) {
        disk(rear,m.black,side*.702,y,.093,.021);
        disk(rear,m.gray,side*.702,y,.094,.012);
        mark(rear,'+',side*.702,y,.095,.018,.019);
      }
    }
    box(front,m.black,0,.351,0,.099,.012,.046,.004);
    box(front,m.silver,0,.357,0,.077,.004,.032);
    box(front,m.black,0,.36,0,.062,.003,.022);
    shell(front,m.gray,0,.02,.094,1.011,.599,.006,.026,.002);
    shell(front,m.black,0,.02,.098,1.003,.59,.006,.025,.002);
    const screen=painted(768,435,(g,w,h)=>{
      const grad=g.createLinearGradient(0,0,0,h);
      ['#11386e','#217bba','#85cee4','#17427c'].forEach((c,i)=>grad.addColorStop(i/3,c));
      g.fillStyle=grad;g.fillRect(0,0,w,h);waves(g,w,h);
    });
    plane(front,screen,0,.02,.102,.95,.538);
    plane(front,logo,0,-.307,.095,.25,.083);
    mark(front,'SONY',-.595,.265,.095,.136,.042);
    mark(front,'POWER',.716,-.151,.095,.093,.024);
    mark(front,'HOLD',.727,-.211,.095,.065,.021);
    box(front,ink(0x82fa64),.785,-.151,.096,.025,.008,.005);
    for(const [x,str] of [[-.471,'PS'],[-.335,'−  VOL  +'],[.199,'▣'],[.292,'♪'],[.411,'SELECT'],[.539,'START']]) {
      const width=str.length>3 ? .119:.066;
      shell(front,m.key,x,-.306,.103,width,.041,.021,.014,.006).castShadow=true;
      mark(front,str,x,-.306,.114,width*.9,.021);
    }
    for(let i=0;i<4;i++) {
      const key=group(front,-.655,.064,.094);
      key.rotation.z=i*PI/2;
      shell(key,m.black,0,.064,.009,.067,.085,.018,[.014,.014,.032,.032]);
      shell(key,m.key,0,.064,.024,.065,.083,.024,[.014,.014,.032,.032],.008).castShadow=true;
      mark(key,'▲',0,.073,.037,.028,.025,'#b6bac2');
    }
    buttons(front,.655,.064,.094,['△','○','×','□'],.092,.044,m,.037);
    stick(front,-.642,-.166,.094,.069,m,true);

    shell(rear,m.black,0,0,.018,.733,.679,.008,.03);
    cylinder(rear,m.silver,0,0,.023,.082,.004);
    cylinder(rear,m.black,0,0,.024,.047,.002);
    for(const x of [-.29,.29]) box(rear,m.silver,x,0,.022,.016,.48,.005);
    box(rear,m.gray,0,.245,.023,.322,.051,.004);
    for (const x of [-.13,.13]) disk(rear,m.silver,x,.245,.0255,.012);
    disk(rear,m.gray,0,0,.0225,.265,.253);
    const door=group(rear,0,-.337,.081);
    shell(door,gloss,0,.337,0,.725,.685,.024,.032);
    disk(door,m.silver,0,.337,.0125,.299,.278);
    disk(door,m.gray,0,.337,.0127,.278,.275);
    plane(door,logo,0,.337,.013,.382,.127);
    box(door,m.gray,0,.677,.003,.152,.012,.025,.005);
    for(const x of [-.335,.335]) box(door,m.gray,x,.302,-.035,.018,.541,.042,.005);
    // Borda redonda entra primeiro. O rótulo fica voltado para a tampa.
    const white=plastic(0xe9e8e3,.31);
    shell(media,white,0,0,0,.64,.65,.042,[.05,.05,.31,.31],.004);
    disk(media,m.silver,0,-.009,.0215,.307);
    disk(media,label,0,-.009,.022,.29,.052);
    disk(media,m.silver,0,-.009,.0225,.052);
    disk(media,m.black,0,-.009,.023,.019);
    mark(media,'UMD',0,.302,.022,.088,.032,'#232934');
    const reverse=group(media);
    reverse.rotation.y=PI;
    disk(reverse,m.silver,0,-.009,.022,.125);
    box(reverse,m.silver,.19,-.009,.022,.186,.134,.002);
    return {
      device, holder:door, seat:vec(0,.337,-.035), length:.68,
      pose(open,turn) {
        device.rotation.set(-.13+.38*turn,-.28+(PI+.67)*turn,0,'XYZ');
        door.rotation.x=.64*open;
      }
    };
  }
  function switchModel(scene,m,media,label,logo) {
    const device=group(scene,.897,-.117,0);
    const graphite=plastic(0x232730,.69);
    const rubber=plastic(0x101216,.76);
    const bezel=plastic(0x08090b,.25,.2);
    // HAC-001, LCD de 6,2". A abertura atravessa o topo entre duas paredes.
    shell(device,graphite,0,-.178,0,1.73,.664,.139,.032);
    box(device,graphite,-.155,.328,0,1.42,.364,.139,.007);
    box(device,graphite,.833,.328,0,.064,.364,.139,.007);
    box(device,m.black,.673,.327,0,.256,.346,.135);
    box(device,graphite,.673,.503,.044,.256,.014,.051,.003);
    box(device,graphite,.673,.503,-.044,.256,.014,.051,.003);
    shell(device,bezel,0,0,.069,1.704,.993,.009,.032,.003).castShadow=true;
    const lcd=painted(800,450,(g,w,h)=>{
      const glass=g.createLinearGradient(0,0,w,h);
      ['#173040','#111621','#0c0d14','#281923'].forEach((c,i)=>glass.addColorStop(i/3,c));
      g.fillStyle=glass;g.fillRect(0,0,w,h);
      g.fillStyle='#ffffff06';g.beginPath();g.moveTo(0,0);g.lineTo(490,0);g.lineTo(180,h);g.lineTo(0,h);g.fill();
    });
    plane(device,lcd,0,0,.074,1.372,.772);
    plane(device,logo,0,0,.075,.603,.132);
    for(const side of [-1,1]) {
      box(device,rubber,side*.682,-.448,.074,.168,.021,.004,.002);
      box(device,m.gray,side*.682,-.454,.076,.161,.003,.002);
      box(device,m.black,side*.867,0,0,.019,.98,.098,.008);
      const joy=group(device,side*1.032,0,0);
      const color=plastic(side===1?0xf01c11:0x00a7d6,.52);
      const radii=side===1?[.037,.255,.248,.037]:[.255,.037,.037,.248];
      shell(joy,rubber,0,.388,-.094,.306,.245,.12,
        side===1?[.026,.168,.024,.024]:[.168,.026,.024,.024],.018);
      shell(joy,m.key,0,.407,-.018,.331,.224,.063,side===1?[.02,.185,.015,.015]:[.185,.02,.015,.015],.009);
      const grip=shell(joy,color,0,-.002,0,.326,1.016,.139,radii,.017);
      grip.castShadow=grip.receiveShadow=true;
      const x=-side*.087;
      box(joy,rubber,x,.409,.084,.071,.024,.031,.005).castShadow=true;
      if(side===1) box(joy,rubber,x,.409,.084,.024,.071,.031,.005).castShadow=true;
      stick(joy,0,side===1?-.123:.195,.072,.086,m);
      if(side===1) {
        buttons(joy,0,.201,.071,['X','A','B','Y'],.093,.039,m,.034);
        cylinder(joy,m.silver,x,-.314,.076,.055,.01);
        keycap(joy,m,x,-.314,.0815,.046,.022);
        mark(joy,'⌂',x,-.314,.104,.061,.066);
      } else {
        buttons(joy,0,-.119,.071,['▲','▶','▼','◀'],.093,.039,m,.034);
        box(joy,rubber,x,-.314,.081,.082,.082,.024,.006).castShadow=true;
        disk(joy,m.gray,x,-.314,.094,.031);
        disk(joy,m.black,x,-.314,.095,.026);
      }
    }
    for(let i=0;i<10;i++) box(device,m.black,-.193+i*.039,.51,0,.024,.004,.085,.002);
    for(const x of [-.72,-.584,-.487]) box(device,rubber,x,.515,0,.089,.015,.041,.007);
    cylinder(device,m.black,.442,.51,0,.026,.004).rotation.x=0;
    const slot=group(device,.673,0,0);
    const flap=group(slot,0,.509,-.064);
    box(flap,graphite,0,.004,.064,.252,.016,.128,.006);
    const text=mark(flap,'GAME CARD',0,.013,.064,.189,.037,'#9ba1ad');
    text.rotation.x=-PI/2;
    box(flap,m.gray,0,.006,.125,.094,.009,.006);
    // Cartão 21 × 31 × 3 mm. Chanfro à direita, fileiras de contatos só no verso.
    shell(media,rubber,0,0,0,.21,.31,.03,[.01,.01,.042,.01],.003);
    box(media,m.gray,0,.018,.015,.19,.25,.002);
    plane(media,label,0,-.003,.0162,.181,.199);
    plane(media,ink(0xe60712),0,.119,.0163,.181,.045);
    plane(media,logo,0,.119,.0166,.155,.034);
    mark(media,'▼',0,-.129,.0155,.034,.022,'#80858a');
    const gold=plastic(0xe8b446,.33,.65);
    for(let i=0;i<16;i++) {
      box(media,gold,-.088+i*.0114,-.074,-.0155,.008,.103,.001);
    }
    return {
      holder:slot, seat:vec(0,.344,0), length:.35,
      pose(open,turn) {
        device.rotation.set(.07+.34*turn,-.16+.055*turn,.015);
        flap.rotation.x=-1.96*open;
      }
    };
  }

  function build(scene,camera,o,redraw,isAlive) {
    const psp=o.skin==='psp';
    const m={black:plastic(0x030405),gray:plastic(0x454953),key:plastic(0x151820,.34),
      silver:plastic(0xaeb6c4,.32,.74),
      cap:new T.MeshStandardMaterial({color:0x222632,roughness:psp ? .28:.44,vertexColors:true})};
    const media=group(scene);
    const cover=ink(psp?0x293659:0x9d242d);
    const label=ink(psp?0x354579:0xd32f3c);
    const logo=ink(0xffffff);
    logo.transparent=true;
    logo.opacity=0;
    logo.depthWrite=false;
    const loader=new T.TextureLoader();
    loader.load('fork/logos/'+o.skin+'.png',tex=>{
      if(!isAlive()) return tex.dispose();
      tex.colorSpace=T.SRGBColorSpace;
      if(psp) {tex.repeat.x=.68;tex.offset.x=.32;}
      logo.map=tex;logo.needsUpdate=true;logo.opacity=1;
      redraw();
    });
    if(o.cover) loader.load(o.cover,tex=>{
      if(!isAlive()) return tex.dispose();
      tex.colorSpace=T.SRGBColorSpace;
      tex.anisotropy=4;
      cover.map=tex;
      label.map=tex.clone();
      const aspect=tex.image.width/tex.image.height/(psp?1:.91);
      label.map.repeat.set(Math.min(1,1/aspect),Math.min(1,aspect));
      label.map.offset.set((1-label.map.repeat.x)/2,(1-label.map.repeat.y)/2);
      for(const mat of [cover,label]) {mat.color.setHex(0xffffff);mat.needsUpdate=true;}
      redraw();
    });

    const model=psp?pspModel(scene,m,media,label,logo):switchModel(scene,m,media,label,logo);
    const {holder,seat,length}=model;
    holder.name="leitor";
    media.name="midia";
    // As caixas usam as dimensões do Inspect. O encarte acompanha a dobradiça.
    const w=psp ? .99:1.04,h=psp?1.68:1.70;
    const travel=psp ? .36:.26;
    const pack=group(scene,-1.29+travel,-.012,-.14);
    pack.name="caixa";
    pack.rotation.y=.19;
    const trim=plastic(psp?0x9cacbf:0xccccca,.29,.23);
    const liner=plastic(psp?0x525e72:0x95989d);
    const lid=group(pack,-w/2,0,.063);
    shell(pack,trim,0,0,-.045,w,h,.049,.04);
    shell(pack,liner,0,0,-.018,w-.054,h-.06,.012,.026,.003);
    shell(lid,trim,w/2,0,0,w,h,.034,.035);
    plane(lid,cover,w/2,0,.018,w-.044,h-.046);
    const insert=plane(lid,cover,w/2,0,-.02,w-.099,h-.17);
    insert.rotation.y=PI;
    for(const side of [-1,1]) {
      box(pack,trim,0,side*(h/2-.015),.01,w-.05,.021,.064,.007);
      box(pack,trim,side*(w/2-.016),0,.01,.023,h-.045,.063,.009);
      box(lid,liner,.071,side*.48,-.026,.09,.122,.012,.005);
      for(const j of [-1,1]) box(pack,trim,side*(psp ? .334:.119),j*(psp ? .166:.106),.014,.024,.092,.043,.008);
    }
    if(psp) disk(pack,trim,0,0,-.01,.36,.328);
    else {
      box(pack,trim,0,0,-.004,.292,.39,.012,.005);
      box(pack,m.gray,0,0,.003,.215,.315,.004);
      box(pack,trim,0,-.166,.018,.203,.022,.032);
    }
    const floor=plane(scene,new T.ShadowMaterial({opacity:.105}),0,-.87,0,30,30);
    floor.rotation.x=-PI/2;
    floor.receiveShadow=true;
    pack.traverse(obj=>{if(obj.isMesh) obj.castShadow=true;});
    // Construção do trajeto na pose aberta. O último trecho é retilíneo no eixo das guias.
    model.pose(1,1);
    const home=pack.localToWorld(vec(0,0,.021));
    const above=holder.localToWorld(seat.clone().add(vec(0,length,0)));
    const tangent=holder.localToWorld(seat.clone().add(vec(0,length+.225,0)));
    const path=new T.CubicBezierCurve3(home,home.clone().add(vec(.32,.48,psp?1.54:3.18)),tangent,above);
    const speed=length*.76/(.24*path.getLength());
    const target=holder.getWorldQuaternion(new T.Quaternion());
    const local=vec(0,0,0);
    return function draw(step,t) {
      const opening=step===1?0:step===2?t:1;
      const closing=step===5?t:0;
      const open=ease((opening-(psp ? .51:.18))/(psp ? .49:.82))-ease(closing/(psp ? .33:.68));
      const turn=ease(opening/.82)-ease((closing-(psp ? .27:0))/(psp ? .73:1));
      model.pose(open,turn);
      const spread=ease(opening/.93)-ease(closing);
      lid.rotation.y=-2.83*spread;
      pack.position.x=-1.29+travel*spread;
      const progress=step<3?0:step===3?t:1;
      const zoom=ease(progress/.82)*(1-ease(closing));
      camera.position.set(zoom*(psp ? .48:1.36),.26+.28*zoom,(psp?4.32:4.57)-zoom*(psp ? .78:1.49));
      camera.lookAt(zoom*(psp ? .47:1.375),.015+zoom*(psp ? .145:.32),0);
      if(step<3) {
        pack.localToWorld(media.position.set(0,0,.021));
        media.quaternion.copy(pack.quaternion);
      } else if(progress<.76) {
        const u=progress/.76;
        // Conservar velocidade ao passar da curva ao trilho.
        const v=ease(u)-speed*u*u*(1-u);
        path.getPointAt(v,media.position);
        media.quaternion.copy(pack.quaternion).slerp(target,ease((u-.32)/.68));
        const tilt=Math.sin(PI*u)**2;
        media.rotateZ(-.12*tilt);
        media.rotateY((psp?-.24:-.48)*tilt);
      } else {
        const u=(progress-.76)/.24;
        local.copy(seat);
        local.y+=length*(1-u)*(1-u*u);
        media.position.copy(holder.localToWorld(local));
        holder.getWorldQuaternion(media.quaternion);
      }
    };
  }
  root.FORK_BOOT_PORTABLE={build,backdrop,timing};
})(window);
