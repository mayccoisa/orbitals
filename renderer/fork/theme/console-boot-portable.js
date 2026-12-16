'use strict';
// [FORK] Modelos de abertura com tampa ou cartucho. Uma unidade vale 100 mm. O eixo Z aponta para o observador.
(function (root) {
  const { THREE: T, RoundedBoxGeometry } = root.BS3D;
  const PI = Math.PI;
  const timing = {
    megadrive: { open:320, rise:900, seat:2270, run:2360, close:730, click:350 },
    snes: { open:320, rise:830, seat:2390, run:2470, close:720, click:345 },
    n64: { open:320, rise:830, seat:2390, run:2470, close:720, click:345 },
    x360: { open:320, rise:1010, seat:2260, run:2360, close:765 },
    ps3: { open:350, rise:920, seat:2500, run:2560, close:530 },
    ps4: { open:350, rise:920, seat:2500, run:2560, close:530 },
    xbox: { open:320, rise:1020, seat:2260, run:2370, close:770 },
    mastersystem: { open:340, rise:960, seat:2330, run:2420, close:690, click:340 },
    psx: { open: 390, rise: 1010, seat: 2250, run: 2460, lid: 650, press: 820, click: 1000, release: 1220, close: 1740 },
    gba: { open: 390, rise: 1150, seat: 2330, run: 2470, close: 760 },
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
    if (root.FORK_BOOT_HOME?.supports(skin)) root.FORK_BOOT_HOME.sky(g,skin,glow);
    else if (skin==='psp') pspSky(g);
    else if(skin==='sw') switchSky(g);
    else classicSky(g,skin);
    glow(g,1020,565,385,36,'#010417bf');
    glow(g,430,595,230,35,'#010417ad');
  }
  function stick(p,x,y,z,r,m,flat=false) {
    cylinder(p,m.black,x,y,z,r*1.18,.016);
    cylinder(p,m.gray,x,y,z+.01,r,.018);
    const top=z+(flat ? .039:.084);
    cylinder(p,m.black,x,y,(z+top)/2,r*.62,top-z);
    if (flat) {
      cylinder(p,m.key,x,y,top,r,.023).castShadow=true;
      const grip=painted(128,128,g=>{
        g.fillStyle='#303138';
        g.beginPath();g.arc(64,64,63,0,2*PI);g.fill();g.clip();
        g.rotate(PI/4);
        for(let i=-96;i<96;i+=8) for(let j=0;j<192;j+=8) {
          g.fillStyle='#14161a';g.fillRect(i,j,5,5);
          g.fillStyle='#585861';g.fillRect(i,j,4,1);
        }
      });
      plane(p,grip,x,y,top+.012,r*1.92,r*1.92);
      return;
    }
    // A borracha sobe na borda do apoio e volta a descer no centro.
    const contour=[[.64,-.018],[.88,-.014],[.98,-.008],[1,.005],[.98,.014],
      [.92,.019],[.86,.019],[.82,.016],[.80,.013],[.76,.016],[.56,.015],[0,.012]];
    const surface=new T.LatheGeometry(contour.map(([u,v])=>new T.Vector2(u*r,v)),48);
    const cap=mesh(p,surface,plastic(0x242529,.69),x,y,top);
    cap.rotation.x=PI/2;
    cap.castShadow=true;
    disk(p,m.black,x,y,top+.015,r*.82,r*.785);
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

  function pspModel(scene,m,media,label,logo,homeIcon) {
    const device=group(scene,.64,-.08,0);
    const front=group(device);
    const rear=group(device);
    rear.rotation.y=PI;
    const gloss=plastic(0x090b11,.30,.18);
    // 169,4 × 71,4 × 18,6 mm. Leitor central rebaixado entre as duas empunhaduras.
    // A moldura afunila nos ombros, deixando os gatilhos à vista.
    const outline=new T.Shape();
    outline.moveTo(-.546,.342);
    for(const sign of [1,-1]) {
      outline.lineTo(sign*.546,sign*.342);
      outline.bezierCurveTo(sign*.59,sign*.342,sign*.574,sign*.292,sign*.65,sign*.291);
      outline.lineTo(sign*.724,sign*.289);
      outline.bezierCurveTo(sign*.789,sign*.284,sign*.831,sign*.108,sign*.831,0);
      outline.bezierCurveTo(sign*.831,-sign*.12,sign*.764,-sign*.291,sign*.731,-sign*.291);
      outline.lineTo(sign*.65,-sign*.291);
      outline.bezierCurveTo(sign*.575,-sign*.291,sign*.6,-sign*.342,sign*.546,-sign*.342);
    }
    outline.closePath();
    const fascia=new T.ExtrudeGeometry(outline,{depth:.043,bevelThickness:.015,
      bevelSize:.015,bevelSegments:5,curveSegments:24});
    const band=mesh(front,fascia,m.silver,0,0,.001);
    band.scale.set(.995,.994,.58);
    const face=mesh(front,fascia,gloss,0,0,.035);
    face.castShadow=face.receiveShadow=true;
    for(const side of [-1,1]) {
      shell(rear,gloss,side*.604,0,.048,.476,.707,.088,
        side<0?[.24,.026,.026,.24]:[.026,.24,.24,.026],.015);
      shell(front,m.silver,side*.662,.287,0,.217,.138,.129,
        side<0?[.107,.021,.02,.017]:[.021,.107,.017,.02],.014);
      disk(front,m.key,side*.676,.051,.0935,.133);
      disk(front,m.black,side*.676,.051,.094,.125);
      box(front,m.black,side*.562,.199,.094,.052,.017,.005,.002);
      for(let i=-1;i<=1;i++) disk(front,m.gray,side*.562+i*.013,.199,.097,.004);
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
    mark(front,'SONY',-.62,.263,.095,.144,.043);
    mark(front,'POWER',.735,-.127,.095,.084,.024);
    mark(front,'HOLD',.735,-.203,.095,.065,.021);
    box(front,ink(0x82fa64),.797,-.127,.096,.019,.008,.005);
    for(const y of [-.127,-.198]) {
      shell(front,m.black,-.761,y,.096,.036,.014,.005,.006,.002);
      box(front,m.gray,-.761,y,.099,.022,.005,.002);
    }
    for(const [x,str,width] of [[-.482,'',.097],[-.36,'−',.055],[-.242,'+',.055],
      [.196,'▣',.055],[.274,'♪',.055],[.38,'SELECT',.101],[.495,'START',.101]]) {
      shell(front,m.key,x,-.306,.103,width,.044,.021,.022,.006).castShadow=true;
      if(str) mark(front,str,x,-.306,.114,width*.87,str.length>1?.022:.032);
    }
    mark(front,'VOL',-.301,-.306,.095,.048,.022);
    plane(front,homeIcon,-.482,-.306,.114,.042,.042);
    for(let i=0;i<4;i++) {
      const key=group(front,-.676,.051,.095);
      key.rotation.z=i*PI/2;
      shell(key,m.black,0,.064,.009,.067,.085,.018,[.014,.014,.032,.032]);
      shell(key,m.key,0,.064,.024,.065,.083,.024,[.014,.014,.032,.032],.008).castShadow=true;
      mark(key,'▲',0,.073,.037,.028,.025,'#b6bac2');
    }
    buttons(front,.676,.051,.095,['△','○','×','□'],.092,.044,m,.037);
    stick(front,-.669,-.182,.094,.061,m,true);

    shell(rear,m.black,0,0,.009,.733,.679,.009,.03,.003);
    cylinder(rear,m.silver,0,0,.02,.082,.004);
    cylinder(rear,m.black,0,0,.023,.047,.002);
    for(const x of [-.29,.29]) box(rear,m.silver,x,0,.019,.016,.48,.005);
    box(rear,m.gray,0,.245,.019,.322,.051,.004);
    for(const x of [-.291,.291]) {
      box(rear,m.gray,x,-.311,.049,.084,.041,.048,.009);
      box(rear,m.black,x,-.311,.074,.058,.023,.006,.003);
    }
    for(const x of [-.209,-.177]) box(rear,m.silver,x,.081,.016,.007,.247,.004);
    box(rear,m.gray,-.193,.093,.018,.097,.084,.006,.006);
    disk(rear,m.black,-.193,.093,.022,.032);
    disk(rear,plastic(0x386392,.18,.37),-.193,.093,.023,.019);
    for (const x of [-.13,.13]) disk(rear,m.silver,x,.245,.022,.012);
    disk(rear,m.gray,0,0,.0225,.265,.253);
    const door=group(rear,0,-.337,.081);
    shell(door,gloss,0,.337,0,.725,.685,.024,.032);
    disk(door,m.silver,0,.337,.0125,.281,.268);
    disk(door,m.gray,0,.337,.0127,.268,.265);
    plane(door,logo,0,.337,.013,.394,.169);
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
    for(const z of [-.044,.044]) box(device,m.black,.673,.327,z,.256,.346,.049);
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
      box(device,rubber,side*.635,-.482,.074,.088,.018,.004,.002);
      box(device,m.gray,side*.635,-.488,.076,.076,.003,.002);
      box(device,m.black,side*.867,0,0,.019,.98,.098,.008);
      const joy=group(device,side*1.032,0,0);
      const color=plastic(side===1?0xf82732:0x00b5df,.60);
      const radii=side===1?[.037,.255,.248,.037]:[.255,.037,.037,.248];
      shell(joy,rubber,0,.388,-.094,.306,.245,.12,
        side===1?[.026,.168,.024,.024]:[.168,.026,.024,.024],.018);
      shell(joy,m.key,0,.407,-.018,.331,.224,.063,side===1?[.02,.185,.015,.015]:[.185,.02,.015,.015],.009);
      const grip=shell(joy,color,0,-.002,0,.326,1.016,.139,radii,.017);
      grip.castShadow=grip.receiveShadow=true;
      const x=-side*.083;
      box(joy,graphite,-side*.164,0,-.001,.008,.949,.126,.003);
      box(joy,rubber,x,.405,.071,.078,.031,.007,.003);
      box(joy,rubber,x,.409,.084,.071,.024,.031,.005).castShadow=true;
      if(side===1) box(joy,rubber,x,.409,.084,.024,.071,.031,.005).castShadow=true;
      stick(joy,0,side===1?-.083:.238,.072,.081,m);
      if(side===1) {
        buttons(joy,0,.224,.071,['X','A','B','Y'],.093,.039,m,.034);
        cylinder(joy,m.black,x,-.314,.073,.048,.007);
        cylinder(joy,m.silver,x,-.314,.078,.044,.009);
        keycap(joy,m,x,-.314,.0825,.036,.018);
        const home=painted(64,64,g=>{
          g.fillStyle='#08090c';
          g.beginPath();g.moveTo(1,29);g.lineTo(32,2);g.lineTo(63,29);
          g.lineTo(55,29);g.lineTo(55,58);g.lineTo(9,58);g.lineTo(9,29);g.fill();
          g.fillStyle='#454953';g.fillRect(26,40,12,18);
        });
        plane(joy,home,x,-.314,.101,.048,.048);
      } else {
        buttons(joy,0,-.078,.071,['▲','▶','▼','◀'],.093,.039,m,.034);
        box(joy,rubber,x,-.314,.081,.082,.082,.024,.006).castShadow=true;
        disk(joy,m.gray,x,-.314,.094,.031);
        disk(joy,m.black,x,-.314,.095,.026);
      }
    }
    // Saída de ar recuada, tecla de volume contínua e tomada de fone.
    box(device,m.black,0,.511,0,.439,.003,.08,.001);
    for(let i=-3;i<=3;i++) box(device,graphite,i*.055,.514,0,.015,.006,.081,.002);
    box(device,rubber,-.724,.515,0,.083,.015,.041,.007);
    box(device,rubber,-.541,.515,0,.186,.015,.041,.007);
    for(const x of [-.604,-.478]) {
      box(device,m.gray,x,.523,0,.025,.003,.005,.001);
    }
    box(device,m.gray,-.604,.523,0,.005,.003,.025,.001);
    cylinder(device,m.gray,.442,.51,0,.029,.006).rotation.x=0;
    cylinder(device,m.black,.442,.514,0,.02,.004).rotation.x=0;
    for(const z of [-.022,.022]) box(device,m.gray,.673,.509,z,.224,.003,.005);

    const slot=group(device,.673,0,0);
    const flap=group(slot,0,.509,-.064);
    box(flap,graphite,0,.004,.064,.252,.016,.128,.006);
    const text=mark(flap,'GAME CARD',0,.013,.064,.189,.037,'#9ba1ad');
    text.rotation.x=-PI/2;
    box(flap,m.gray,0,.006,.125,.094,.009,.006);
    for(const x of [-.096,.096]) box(flap,rubber,x,-.007,.064,.014,.004,.028,.004);
    // Cartão 21 × 31 × 3 mm. Chanfro à direita, fileiras de contatos só no verso.
    shell(media,rubber,0,0,0,.21,.31,.03,[.01,.01,.042,.01],.003);
    shell(media,m.gray,0,.018,.015,.19,.25,.002,.008,.0006);
    box(media,m.black,0,-.011,-.015,.194,.263,.001);
    for(const x of [-.098,.098]) box(media,graphite,x,.056,-.015,.01,.159,.002);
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

  function classicSky(g,skin) {
    if(skin==='psx') {
      // As quatro formas ficam nas margens, longe da trajetória do CD.
      for(const [x,y,color,symbol] of [[128,204,'#35f0b7','△'],[210,461,'#7ba8ff','×'],
        [1395,164,'#ff7997','□'],[1492,424,'#ff645b','○']]) {
        glow(g,x,y,330,330,color+'47');
        g.save();
        g.translate(x,y);g.rotate(-.22);
        g.textAlign='center';g.textBaseline='middle';
        g.fillStyle=color+'6e';g.font='180px Arial';g.fillText(symbol,0,0);
        g.restore();
      }
      glow(g,840,518,830,188,'#a5c9ff64');
      glow(g,825,570,803,4,'#c1dfff62');
    } else {
      // Paisagem em blocos, com três planos de montanhas e reflexo no lago.
      glow(g,795,334,565,316,'#ff92c37d');
      for(let i=0;i<80;i++) {
        g.fillStyle=i%3?'#ffd7f476':'#ffffffbd';
        g.fillRect((i*311)%1600,32+(i*i*23)%293,3,3);
      }
      for(let i=0;i<3;i++) {
        g.fillStyle=['#8363ae','#51478c','#26295d'][i];
        for(let x=0;x<1600;x+=10) {
          const y=10*Math.round(38+i*6+6*Math.sin(x/114+i*2)+2*Math.sin(x/33+i));
          g.fillRect(x,y,10,570-y);
        }
      }
      g.fillStyle='#262665';g.fillRect(0,570,1600,148);
      for(let i=0;i<120;i++) {
        g.fillStyle=i%2?'#ffadf544':'#96deff38';
        g.fillRect(i*137%1600,570+i*13%108,14+i%8*9,3);
      }
    }
  }

  function playStation(scene,m,media,label,logo,redraw,isAlive) {
    // XY acompanha a tampa. +Z é a normal do prato e -Y aponta para as portas.
    const unit=group(scene,.99,-.245,0);
    const stone=plastic(0x70706f,.71), lip=plastic(0x60605e), pale=plastic(0x70706f,.59);
    const dark=plastic(0x24252c), seam=plastic(0x38383a);
    // Faces frontal e lateral recuadas deixam espaço para as portas e as aletas.
    shell(unit,lip,0,0,-.231,2.611,1.856,.097,.064,.013).castShadow=true;
    shell(unit,seam,0,0,-.179,2.602,1.843,.012,.054,.004);
    shell(unit,stone,0,.051,-.003,2.517,1.729,.348,.051,.015).castShadow=true;
    shell(unit,stone,0,0,.184,2.613,1.873,.043,.059,.009).receiveShadow=true;
    const header=group(unit,0,-.876,0);
    box(header,stone,0,0,.131,1.335,.124,.139,.009);
    box(header,stone,0,0,-.201,1.335,.124,.048,.006);
    for(const x of [-.616,0,.616]) box(header,stone,x,0,-.055,.099,.124,.265,.006);
    for(const side of [-1,1]) {
      const wing=group(unit);
      wing.scale.x=side;
      // O topo do suporte termina em 0,200, abaixo do aro do leitor (0,208).
      box(wing,stone,.993,0,.005,.639,1.875,.390,.011);
      box(wing,lip,.993,0,-.228,.628,1.87,.088,.014);
      box(wing,dark,1.309,.018,-.021,.011,1.715,.357);
      for(let i=0;i<33;i++) {
        const y=-.813+i*.052;
        box(wing,stone,1.327,y,-.033,.046,.027,.401,.008);
      }
      // A placa contorna a tampa e deixa uma abertura real para cada tecla.
      const plate=new T.Shape();
      plate.moveTo(.682,-.924);
      plate.lineTo(1.249,-.924);plate.quadraticCurveTo(1.305,-.924,1.305,-.86);
      plate.lineTo(1.305,.86);plate.quadraticCurveTo(1.305,.924,1.249,.924);
      plate.lineTo(.682,.924);plate.lineTo(.682,.483);
      plate.bezierCurveTo(.872,.203,.872,-.203,.682,-.483);
      plate.closePath();
      for(const [x,y,r] of [[1.013,-.567,.192],[1.013,-.194,.098]]) {
        if(side>0 && y>-.3) continue;
        const hole=new T.Path();
        hole.absarc(x,y,r,0,PI*2,true);
        plate.holes.push(hole);
      }
      const upper=mesh(wing,new T.ExtrudeGeometry(plate,{depth:.03,bevelThickness:.008,
        bevelSize:.008,bevelSegments:4,curveSegments:36}),stone,0,0,.199);
      upper.receiveShadow=true;
      const panel=group(unit,side*.307,-.913,-.055);
      panel.rotation.x=PI/2;
      shell(panel,seam,0,0,0,.55,.274,.024,.027);
      shell(panel,dark,0,.069,.013,.504,.105,.008,.015,.002);
      box(panel,lip,0,.07,.018,.472,.077,.005,.002);
      mark(panel,'MEMORY CARD',0,.07,.022,.344,.037,'#3c3a3c');
      shell(panel,m.black,0,-.059,.014,.501,.124,.01,.041,.003);
      for(let j=-1;j<=1;j++) {
        shell(panel,pale,j*.151,-.062,.023,.146,.081,.014,.028,.003);
        for(let k=-1;k<=1;k++) disk(panel,m.black,j*.151+k*.042,-.062,.031,.011);
      }
      mark(panel,side<0?'1':'2',0,.182,.026,.063,.078,'#262527');
      box(unit,seam,side*1.049,-.681,-.277,.311,.245,.036,.012);
    }
    function button(x,y,r,text,tint) {
      const cap=group(unit,x,y,0);
      cylinder(unit,seam,x,y,.209,r+.011,.011);
      cylinder(cap,lip,0,0,.228,r,.042).castShadow=true;
      cylinder(cap,pale,0,0,.25,r*.99,.009);
      mark(cap,text,0,0,.256,r*1.32,r*.32,tint);
      return cap;
    }
    const cap=button(-1.013,-.567,.176,'POWER','#59d2ae');
    cap.name='psx-power';
    const focus=vec(0,0,0);
    const closeup=vec(-.47,-.056,2.02);
    const phase=timing.psx;
    button(-1.013,-.194,.083,'RESET','#4b5572');
    button(1.013,-.567,.176,'OPEN','#7fbde0');

    const power=ink(0x29352c);
    box(unit,seam,-1.013,-.841,.241,.042,.184,.012,.005);
    box(unit,power,-1.013,-.885,.248,.024,.084,.008).name='psx-led';
    const halo=painted(96,48,g=>glow(g,48,24,48,24,'#58ff9888'));
    halo.blending=T.AdditiveBlending;
    plane(unit,halo,-1.013,-.88,.255,.118,.183);
    const reader=group(unit,0,0,.208);
    disk(reader,seam,0,0,0,.805);
    disk(reader,lip,0,0,.002,.785);
    disk(reader,dark,0,0,.004,.677);
    disk(reader,m.black,0,0,.006,.618);
    disk(reader,seam,0,0,.007,.551,.541);
    box(reader,lip,-.313,0,.013,.429,.179,.012,.005);
    for(const side of [-1,1]) box(reader,m.silver,-.315,side*.073,.021,.405,.012,.008);
    box(reader,dark,-.262,0,.022,.138,.134,.012,.005);
    disk(reader,ink(0x4587bc),-.262,0,.029,.042);
    disk(reader,ink(0xb4f9ff),-.268,.01,.03,.012);
    cylinder(reader,dark,0,0,.022,.144,.039);
    cylinder(reader,m.black,0,0,.048,.071,.024);
    disk(reader,m.silver,0,0,.0605,.037);
    const hinge=group(reader,0,.787,.098);
    box(reader,lip,0,.79,.045,.58,.185,.102,.019);
    for (const x of [-.215,.215]) {
      cylinder(hinge,stone,x,0,0,.053,.142).rotation.set(0,0,PI/2);
      box(hinge,stone,x,-.073,0,.115,.158,.043,.009);
    }
    const lid=group(hinge,0,-.787,0);
    cylinder(lid,stone,0,0,0,.791,.047).castShadow=true;
    cylinder(lid,plastic(0x70706f),0,0,.024,.779,.005);
    disk(lid,lip,0,0,.027,.79,.782);
    cylinder(lid,lip,0,0,-.026,.709,.008);
    cylinder(lid,stone,0,0,-.031,.679,.006);
    disk(lid,seam,0,0,-.035,.153,.086).rotation.y=PI;
    mark(lid,'SONY',0,.498,.028,.326,.094,'#323540');
    plane(lid,logo,0,-.332,.028,.279,.064);
    const badge=ink(0xffffff);
    badge.transparent=true;badge.opacity=0;
    badge.alphaTest=.37;
    logo.alphaTest=.28;
    plane(lid,badge,0,-.217,.029,.222,.165);
    // O símbolo PS já está na primeira parte da marca local do PSP.
    new T.TextureLoader().load('fork/logos/psp.png',texture=>{
      if(!isAlive()) return texture.dispose();
      const c=document.createElement('canvas');
      c.width=77;c.height=59;
      const g=c.getContext('2d');
      g.drawImage(texture.image,0,21,77,59,0,0,77,59);
      g.globalCompositeOperation='source-atop';
      const colors=g.createLinearGradient(0,0,77,0);
      ['#ffb713','#ec481f','#14b390','#196ac3'].forEach((v,i)=>colors.addColorStop(i/3,v));
      g.fillStyle=colors;g.fillRect(0,0,77,59);
      g.fillStyle='#dc1834';g.fillRect(22,0,12,59);g.fillRect(30,0,24,32);
      texture.dispose();
      badge.map=new T.CanvasTexture(c);badge.map.colorSpace=T.SRGBColorSpace;badge.map.anisotropy=4;
      badge.opacity=1;badge.needsUpdate=true;redraw();
    });
    // Leitura preta na face inferior, arte inteira no estojo e recorte circular na mídia.
    const underside=disk(media,m.black,0,0,-.006,.60,.075);
    underside.rotation.y=PI;
    mesh(media,new T.CylinderGeometry(.60,.60,.012,80,1,true),dark).rotation.x=PI/2;
    disk(media,m.silver,0,0,.006,.60,.075);
    disk(media,label,0,0,.007,.583,.14);
    disk(media,lip,0,0,.008,.119,.112);
    return {reader, seat:vec(0,0,.049), length:.28,
      // A câmera segue o centro do botão durante a aproximação e recua após o destrave.
      framePower(camera,aim,ms) {
        const amount=ease((ms-260)/(phase.press-260))-ease((ms-phase.release)/(phase.close-phase.release));
        unit.localToWorld(focus.set(cap.position.x,cap.position.y,.233));
        camera.position.lerp(closeup,amount);
        aim.lerp(focus,amount);
      },
      pose(open,turn,ms=0) {
        unit.rotation.set(-1.015+.338*turn,0,-.46+.34*turn,'XYZ');
        hinge.rotation.x=-1.39*open;
        // A trava mecânica mantém a tecla um pouco abaixo do repouso.
        const down=ease((ms-phase.press)/(phase.click-phase.press));
        const up=ease((ms-phase.click-45)/(phase.release-phase.click-45));
        cap.position.z=-.037*down+.026*up;
        power.color.setHex(ms>=phase.click ? 0x54ff83:0x23352d);
        halo.opacity=ease((ms-phase.click)/45);
      }};
  }
  function advance(scene,m,media,label,logo) {
    const unit=group(scene,.58,-.065,0);
    const back=group(unit);
    back.rotation.y=PI;
    const indigo=plastic(0x423774,.58), edge=plastic(0x292450), rubber=plastic(0x87858b);
    const pearl=plastic(0x9e9c9a,.46), charcoal=plastic(0x26252c);
    // Carcaça AGB-001. Ombros mais baixos que a lombada e base arredondada.
    function body(mat,z,depth,b,rear=false) {
      const outline=new T.Shape();
      if(rear) {
        // O entalhe atravessa somente a metade traseira da carcaça.
        outline.moveTo(-.329,.375);
        outline.lineTo(-.329,-.016);
        outline.lineTo(.329,-.016);
        outline.lineTo(.329,.375);
      } else {
        outline.moveTo(-.258,.386);
        outline.lineTo(.258,.386);
      }
      outline.bezierCurveTo(.435,.385,.411,.323,.607,.297);
      outline.bezierCurveTo(.704,.291,.672,.15,.687,-.172);
      outline.bezierCurveTo(.687,-.284,.607,-.281,.485,-.318);
      outline.bezierCurveTo(.306,-.391,.248,-.389,0,-.389);
      outline.bezierCurveTo(-.248,-.389,-.306,-.391,-.485,-.318);
      outline.bezierCurveTo(-.607,-.281,-.687,-.284,-.687,-.172);
      outline.bezierCurveTo(-.672,.15,-.704,.291,-.607,.297);
      outline.bezierCurveTo(-.411,.323,-.435,.385,-.258,.386);
      const geo=new T.ExtrudeGeometry(outline,{depth,bevelSize:b,bevelThickness:b,curveSegments:23,bevelSegments:6});
      const face=mesh(unit,geo,mat,0,0,z);
      face.castShadow=face.receiveShadow=true;
    }
    body(edge,-.035,.05,.011);
    body(indigo,.011,.074,.02);
    body(indigo,-.107,.062,.021,true);
    for(const side of [-1,1]) {
      const wing=group(unit,.536*side,.306,-.018);
      wing.rotation.z=-side*.21;
      shell(wing,pearl,0,0,0,.31,.096,.142,.046,.017);
      shell(unit,rubber,side*.681,.005,-.012,.079,.521,.151,.037,.017);
      // Parafusos rebaixados nas extremidades da peça traseira.
      for(const [x,y] of [[.495,.242],[.614,-.201]]) {
        disk(back,edge,side*x,y,.129,.028);
        disk(back,m.black,side*x,y,.13,.019);
        mark(back,'+',side*x,y,.131,.024,.026,'#837d97');
      }
    }
    // A curvatura inferior da lente acompanha o contorno da caixa.
    const lens=new T.Shape();
    lens.moveTo(-.308,.316);lens.lineTo(.308,.316);
    lens.quadraticCurveTo(.389,.316,.389,.237);
    lens.lineTo(.389,-.21);
    lens.quadraticCurveTo(.389,-.286,.309,-.299);
    lens.quadraticCurveTo(0,-.364,-.309,-.299);
    lens.quadraticCurveTo(-.389,-.286,-.389,-.21);
    lens.lineTo(-.389,.237);lens.quadraticCurveTo(-.389,.316,-.308,.316);
    mesh(unit,new T.ExtrudeGeometry(lens,{depth:.009,bevelThickness:.004,bevelSize:.005,
      bevelSegments:4,curveSegments:24}),plastic(0x17171a,.29),0,0,.106);
    shell(unit,m.black,0,.047,.119,.645,.437,.009,.013,.003);
    const glass=painted(480,320,(g,w,h)=>{
      const glass=g.createLinearGradient(0,0,w,h);
      glass.addColorStop(0,'#a29f94');glass.addColorStop(1,'#66665e');
      g.fillStyle=glass;g.fillRect(0,0,w,h);
      g.fillStyle='#ffffff13';g.beginPath();g.moveTo(0,0);g.lineTo(310,0);g.lineTo(120,h);g.lineTo(0,h);g.fill();
      g.fillStyle='#0c17410d';
      for(let y=0;y<h;y+=2) g.fillRect(0,y,w,1);
    });
    plane(unit,glass,0,.047,.125,.612,.408);
    plane(unit,logo,0,-.248,.121,.422,.04);
    shell(unit,edge,0,.356,.106,.184,.044,.004,.018,.001);
    shell(unit,indigo,0,.356,.109,.176,.037,.004,.015,.001);
    mark(unit,'Nintendo',0,.356,.112,.15,.035,'#716a9c');
    const welcome=plane(unit,logo,0,.047,.127,.466,.042);
    const led=ink(0x393a3e);
    disk(unit,edge,.447,.21,.106,.024);
    disk(unit,led,.447,.21,.107,.014);
    mark(unit,'POWER',.519,.21,.107,.092,.026,'#d0cbe6');
    // Direcional monobloco. O ressalto acompanha a cruz inteira.
    const pad=new T.Shape();
    const points=[[-1,3],[1,3],[1,1],[3,1],[3,-1],[1,-1],[1,-3],[-1,-3],[-1,-1],[-3,-1],[-3,1],[-1,1]];
    pad.moveTo(0,.105);
    for(let i=1;i<=points.length;i++) {
      const [x,y]=points[i%points.length];
      const [px,py]=points[i-1];
      const [nx,ny]=points[(i+1)%points.length];
      pad.lineTo(.035*x+(px-x)*.005,.035*y+(py-y)*.005);
      pad.quadraticCurveTo(.035*x,.035*y,.035*x+(nx-x)*.005,.035*y+(ny-y)*.005);
    }
    pad.closePath();
    const cross=mesh(unit,new T.ExtrudeGeometry(pad,{depth:.027,bevelThickness:.006,bevelSize:.005,bevelSegments:4,curveSegments:4}),pearl,-.529,.049,.108);
    const socket=mesh(unit,new T.ExtrudeGeometry(pad,{depth:.002,bevelEnabled:false}),edge,-.529,.049,.106);
    socket.scale.set(1.14,1.14,1);
    cross.castShadow=true;
    disk(unit,plastic(0x858483),-.529,.049,.142,.019);
    for(let i=0;i<4;i++) {
      const arrow=group(unit,-.529,.049,.142);
      arrow.rotation.z=i*PI/2;
      mark(arrow,'▲',0,.076,0,.041,.033,'#aaa7a4');
    }
    const keys={...m,black:edge,cap:new T.MeshStandardMaterial({color:0x9a9894,roughness:.4,vertexColors:true})};
    for(const [x,y,str] of [[.474,.016,'B'],[.596,.084,'A']]) {
      const z=keycap(unit,keys,x,y,.106,.058,.036);
      mark(unit,str,x,y,z+.001,.064,.066,'#908e8a');
    }
    for(const [i,str] of ['START','SELECT'].entries()) {
      const track=group(unit,-.526,-.135-i*.082,.106);
      track.rotation.z=-.14;
      shell(track,edge,0,0,.001,.161,.061,.004,.029,.001);
      shell(track,indigo,0,0,.003,.155,.055,.004,.026,.001);
      cylinder(track,pearl,.049,0,.015,.025,.025).castShadow=true;
      mark(track,str,-.027,0,.006,.089,.025,'#8981a9');
    }
    for(let i=-2;i<=2;i++) {
      const vent=group(unit,.522,-.165+i*.032,.107);
      vent.rotation.z=.25;
      box(vent,edge,0,0,0,.166,.013,.003,.001);
      box(vent,m.black,0,0,.002,.157,.007,.002);
    }
    // Carcaça traseira, leitura do cartucho e alavanca da tampa das pilhas.
    shell(back,edge,0,.194,.03,.61,.392,.01,.021,.004);
    for(const side of [-1,1]) box(back,indigo,side*.307,.185,.086,.024,.4,.112,.006);
    shell(back,indigo,0,.18,.142,.69,.37,.019,.039,.006);
    shell(back,edge,0,.286,.152,.552,.139,.004,.023,.001);
    shell(back,indigo,0,.285,.154,.544,.132,.004,.022,.001);
    shell(back,charcoal,0,.134,.154,.711,.143,.006,.018,.002);
    mark(back,'GAME BOY ADVANCE',-.207,.178,.158,.252,.03);
    mark(back,'MODEL NO. AGB-001',.007,.178,.158,.161,.022);
    box(back,pearl,.218,.178,.158,.234,.034,.002);
    mark(back,'AGB',.218,.178,.16,.058,.026,'#525151');
    mark(back,'RATING 3V        LR6 (AA) × 2',-.192,.137,.158,.274,.024);
    mark(back,'Nintendo',-.258,.094,.158,.132,.023);
    shell(back,edge,0,-.171,.081,.719,.429,.119,.037,.015);
    shell(back,indigo,0,-.172,.139,.703,.409,.019,.033,.008);
    shell(back,edge,0,.036,.152,.158,.101,.014,.01,.003);
    box(back,m.black,0,.026,.16,.13,.066,.006);
    box(back,indigo,0,.014,.165,.119,.051,.022,.005);
    box(back,indigo,0,.041,.177,.091,.014,.012,.005);
    shell(back,edge,0,-.199,.15,.355,.113,.005,.01,.002);
    shell(back,indigo,0,-.199,.153,.347,.105,.004,.01,.001);
    mark(back,'GAME BOY',0,-.198,.156,.262,.053,'#443a6c');
    // Jack e cursor de energia na borda inferior.
    const base=group(unit,0,-.375,.004);
    base.rotation.x=PI/2;
    cylinder(base,edge,.317,0,.007,.049,.026);
    disk(base,m.black,.317,0,.021,.033);
    box(base,m.black,-.319,0,.017,.156,.048,.014);
    box(base,rubber,-.358,0,.021,.068,.031,.014,.005);
    const reader=group(back);
    const cart=plastic(0x484653,.53);
    shell(media,cart,0,0,0,.568,.35,.089,.018,.007);
    box(media,charcoal,0,.145,0,.596,.06,.093,.007);
    mark(media,'GAME BOY ADVANCE',0,.145,.048,.425,.034,'#b4b1b9');
    box(media,m.key,0,-.004,.045,.501,.214,.004,.002);
    plane(media,label,0,-.004,.048,.486,.204);
    mark(media,'▼',0,-.14,.046,.052,.027,'#16151e');
    box(media,m.black,0,-.175,0,.51,.006,.052);
    for(let i=0;i<32;i++) box(media,m.silver,-.234+i*.0151,-.179,0,.009,.002,.031);
    return {reader,seat:vec(0,.224,.084),length:.376,
      pose(open,turn,ready) {
        unit.rotation.set(-.309+.604*turn,-.34+(PI+.575)*turn,-.083*(1-turn),'XYZ');
        welcome.visible=ready;
        led.color.setHex(ready?0x79ff67:0x383842);
      }};
  }
  function classic(scene,camera,skin,m,media,cover,label,logo,redraw,isAlive) {
    const cd=skin==='psx';
    const model=cd ? playStation(scene,m,media,label,logo,redraw,isAlive) : advance(scene,m,media,label,logo);
    const {reader,seat,length}=model;
    reader.name='leitor';
    media.name='midia';
    const pack=group(scene,cd?-1.166:-.922,cd?-.18:.244,0);
    pack.name='caixa';
    pack.rotation.y=.18;
    const trim=plastic(0x9aabbc,.28,.38);
    const paper=plastic(0xd4d0c1);
    let moveBox;
    if(cd) {
      // Estojo de CD com lombada estriada, presilhas e coroa central.
      const lid=group(pack,-.71,0,.051);
      shell(pack,m.key,0,0,-.013,1.42,1.25,.049,.024);
      disk(pack,m.gray,.071,0,.013,.617,.601);
      cylinder(pack,m.gray,.071,0,.019,.073,.029);
      for(let i=0;i<12;i++) {
        const tooth=group(pack,.071,0,.032);
        tooth.rotation.z=i*PI/6;
        box(tooth,m.black,0,.058,0,.01,.025,.012);
      }
      shell(lid,trim,.71,0,.002,1.42,1.25,.021,.019);
      plane(lid,cover,.802,0,.014,1.2,1.205);
      plane(lid,cover,.802,0,-.01,1.19,1.181).rotation.y=PI;
      box(lid,m.key,.097,0,.013,.174,1.23,.042);
      for(let i=0;i<11;i++) box(lid,m.gray,.021+i*.015,0,.036,.004,1.19,.004);
      for(const side of [-1,1]) {
        box(lid,trim,.716,side*.612,0,1.393,.018,.046);
        for(const x of [.455,1.171]) box(lid,trim,x,side*.588,-.018,.099,.054,.011);
      }
      moveBox=u=>{
        lid.rotation.y=-2.82*u;
        pack.position.x=-1.54+.374*u;
      };
    } else {
      // O berço de papel cartão desliza pela aba superior da caixa.
      const sleeve=group(pack);
      box(sleeve,m.key,0,0,-.109,1.13,1.36,.025);
      for(const sign of [-1,1]) box(sleeve,m.key,sign*.554,0,0,.022,1.36,.231);
      box(sleeve,m.key,0,0,.112,1.13,1.36,.013);
      plane(sleeve,cover,0,0,.119,1.127,1.356);
      const tab=group(sleeve,0,.68,-.115);
      box(tab,paper,0,0,.115,1.079,.012,.23);
      box(pack,paper,0,-.253,-.043,1.063,1.082,.063,.012);
      box(pack,m.gray,0,0,-.007,.622,.385,.009);
      for(const side of [-1,1]) {
        box(pack,paper,side*.359,0,.019,.104,.42,.068,.007);
        box(pack,paper,0,side*.219,.019,.819,.05,.068,.006);
      }
      moveBox=u=>{
        tab.rotation.x=-1.89*ease(u/.29);
        const slide=ease((u-.18)/.82);
        pack.position.y=.148+.193*slide;
        sleeve.position.y=-.148-.802*slide;
      };
    }
    const ground=plane(scene,new T.ShadowMaterial({opacity:.17}),0,cd?-1.2:-.85,0,30,30);
    ground.rotation.x=-PI/2;
    ground.receiveShadow=true;
    moveBox(1);
    model.pose(1,1,0);
    const aim=vec(0,0,0);
    const origin=vec(cd ? .071:0,0,cd ? .024:.045);
    const home=pack.localToWorld(origin.clone());
    const axis=cd ? vec(0,0,1) : vec(0,1,0);
    const above=reader.localToWorld(seat.clone().addScaledVector(axis,length));
    const approach=reader.localToWorld(seat.clone().addScaledVector(axis,length+(cd ? .72:.26)));
    const curve=new T.CubicBezierCurve3(home,home.clone().add(vec(.255,.475,1.48)),approach,above);
    const target=reader.getWorldQuaternion(new T.Quaternion());
    const speed=length*.76/(.24*curve.getLength());
    return (step,t)=>{
      const opening=step<2?0:step===2?t:1;
      const ms=step===5 ? Math.round(t*timing[skin].close) : 0;
      const closing=Math.min(1,ms/(cd ? timing.psx.lid : timing.gba.close));
      const turn=ease(opening)-ease(closing);
      const progress=step<3?0:step===3?t:1;
      const zoom=ease(progress/.86)*(1-ease(closing));
      model.pose(turn,turn,cd ? ms : closing>.72);
      moveBox(turn);
      camera.position.set(zoom*(cd ? .81:.51),.18+zoom*.24,(cd?5.67+turn*.43:3.71+.23*turn)-zoom*(cd ? .22:.81));
      aim.set(zoom*(cd ? .74:.51),cd ? .04+turn*.115:.005+zoom*.23,0);
      if(cd) model.framePower(camera,aim,ms);
      camera.lookAt(aim);
      if(step<3) {
        media.position.copy(pack.localToWorld(origin.clone()));
        media.quaternion.copy(pack.quaternion);
      } else if(progress<.76) {
        const u=progress/.76;
        curve.getPointAt(ease(u)-speed*u*u*(1-u),media.position);
        media.quaternion.copy(pack.quaternion).slerp(target,ease((u-.23)/.77));
        const freedom=Math.sin(PI*u)**2;
        media.rotateY(-.21*freedom);
        media.rotateZ(-.115*freedom);
      } else {
        const u=(progress-.76)/.24;
        media.position.copy(seat).addScaledVector(axis,length*(1-u)*(1-u*u));
        reader.localToWorld(media.position);
        reader.getWorldQuaternion(media.quaternion);
      }
    };
  }

  function build(scene,camera,o,redraw,isAlive) {
    const psp=o.skin==='psp';
    const m={black:plastic(0x030405),gray:plastic(0x454953),key:plastic(0x151820,.34),
      silver:plastic(0xaeb6c4,.32,.74),
      cap:new T.MeshStandardMaterial({color:0x222632,roughness:psp ? .28:.44,vertexColors:true})};
    const media=group(scene);
    const cover=ink(o.skin==='sw'?0x9d242d:0x293659);
    const label=ink(o.skin==='sw'?0xd32f3c:0x354579);
    const logo=ink(o.skin==='psx'?0x313443:0xffffff);
    logo.transparent=true;
    logo.opacity=0;
    logo.depthWrite=false;
    const homeIcon=psp ? logo.clone():null;
    const ps4Type=o.skin==='ps4'?logo.clone():null;
    const loader=new T.TextureLoader();
    if(o.skin!=='mastersystem') loader.load('fork/logos/'+o.skin+'.png',tex=>{
      if(!isAlive()) return tex.dispose();
      tex.colorSpace=T.SRGBColorSpace;
      tex.anisotropy=4;
      if(psp) {
        homeIcon.map=tex.clone();
        homeIcon.map.repeat.x=.26;
        homeIcon.opacity=1;homeIcon.needsUpdate=true;
        tex.repeat.x=.70;tex.offset.x=.30;
      }
      if(ps4Type) {
        ps4Type.map=tex.clone();
        ps4Type.map.offset.x=.36;ps4Type.map.repeat.x=.64;
        ps4Type.color.setHex(0x090a0d);ps4Type.opacity=1;ps4Type.needsUpdate=true;
      }
      if(o.skin==='megadrive') {
        tex.offset.set(.364,.59);tex.repeat.set(.272,.41);
      }
      if(o.skin==='n64') {tex.offset.x=.25;tex.repeat.x=.75;}
      if(o.skin==='snes') logo.color.setHex(0x646171);
      if(o.skin==='x360') {tex.offset.x=.285;tex.repeat.x=.715;logo.color.setHex(0x53585c);}
      if(o.skin==='ps3'||o.skin==='ps4') tex.repeat.x=.292;
      if(o.skin==='xbox') {tex.offset.x=.34;tex.repeat.x=.66;}
      logo.map=tex;logo.needsUpdate=true;logo.opacity=1;
      redraw();
    });
    if(o.cover) loader.load(o.cover,tex=>{
      if(!isAlive()) return tex.dispose();
      tex.colorSpace=T.SRGBColorSpace;
      tex.anisotropy=4;
      cover.map=tex;
      label.map=tex.clone();
      const aspect=tex.image.width/tex.image.height/({psp:1,sw:.91,psx:1,gba:2.36,megadrive:1.81,snes:1.4,n64:1.4,mastersystem:1.88}[o.skin] || 1);
      label.map.repeat.set(Math.min(1,1/aspect),Math.min(1,aspect));
      label.map.offset.set((1-label.map.repeat.x)/2,(1-label.map.repeat.y)/2);
      for(const mat of [cover,label]) {mat.color.setHex(0xffffff);mat.needsUpdate=true;}
      redraw();
    });

    if (o.skin==='psx' || o.skin==='gba') {
      return classic(scene,camera,o.skin,m,media,cover,label,logo,redraw,isAlive);
    }
    if (root.FORK_BOOT_HOME?.supports(o.skin)) {
      return root.FORK_BOOT_HOME.build(scene,camera,o.skin,m,media,cover,label,logo,
        {group,mesh,plane,box,disk,shell,plastic,ink,mark,painted,cylinder,vec,ease,ps4Type,timing:timing[o.skin]});
    }
    if (!psp && o.skin!=='sw') throw new Error('Modelo de abertura indisponível');
    const model=psp?pspModel(scene,m,media,label,logo,homeIcon):switchModel(scene,m,media,label,logo);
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
