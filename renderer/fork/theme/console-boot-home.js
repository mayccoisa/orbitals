'use strict';
// [FORK] Consoles de mesa horizontais. Frente em +Z e piso em Y=0 no aparelho.
(function(root) {
  if(!root.BS3D?.THREE) return;
  const {THREE:T}=root.BS3D;
  const PI=Math.PI;
  const supports=id=>['ps3','ps4','xbox','mastersystem','megadrive','snes','n64','x360'].includes(id);
  function sky(g,id,glow) {
    g.save();
    if(['megadrive','snes','n64','x360'].includes(id)) {
      if(id==='megadrive') {
        glow(g,832,275,825,432,'#116dff94');
        g.strokeStyle='#60baff42';
        for(let i=-14;i<=14;i++) {
          g.beginPath();g.moveTo(800+i*48,374);g.lineTo(800+i*112,680);g.stroke();
        }
        g.fillStyle='#4fbdff4f';
        for(let i=0;i<10;i++) g.fillRect(0,373+i*i*3,1600,2);
        for(let j=0;j<5;j++) glow(g,108+j*336,130+j%2*67,158,3,'#ffb54c99');
      } else if(id==='x360') {
        glow(g,824,256,925,445,'#aeed62ab');
        g.translate(960,301);g.rotate(-.18);g.scale(1,.36);
        for(let i=0;i<35;i++) {
          g.beginPath();g.arc(0,0,570+i*4,0,2*PI);
          g.strokeStyle=i%11===0?'#e0ffbd88':'#bcffad0f';g.lineWidth=3;g.stroke();
        }
      } else if(id==='snes') {
        glow(g,735,218,914,429,'#be91ec89');
        for(let i=0;i<9;i++) {
          g.strokeStyle='#e0d5ff24';g.lineWidth=3;
          g.beginPath();g.moveTo(0,204+i*12);g.lineTo(420,82+i*12);
          g.lineTo(1080,301+i*12);g.lineTo(1600,112+i*12);g.stroke();
        }
        for(const x of [121,1480]) for(const side of [-1,1]) glow(g,x+side*34,204-side*29,118,88,'#b99fff99');
      } else {
        for(const [i,c] of ['#276eff','#23ba6b','#ecba28','#ef4741'].entries()) {
          glow(g,183+410*i,257,486,369,c+'74');
          g.strokeStyle=c+'49';g.lineWidth=3;
          for(let j=0;j<4;j++) {
            g.beginPath();g.moveTo(162+i*412+j*18,0);
            g.lineTo(162+i*412+j*18,131);g.lineTo(424+i*412+j*18,321);g.stroke();
          }
        }
      }
      g.restore();
      return;
    }
    if(id==='xbox') {
      glow(g,990,326,760,453,'#9cfa0088');
      g.translate(1000,330);
      g.scale(1,.55);
      for(let i=0;i<32;i++) {
        g.strokeStyle='rgba(185,255,29,'+(.025+.16*(1-i/32)**4)+')';
        g.beginPath();
        g.arc(0,0,470+i*3+Math.sin(i*.4)*8,0,2*PI);
        g.stroke();
      }
      for(const x of [-730,730]) for(const y of [-460,460]) {
        g.beginPath();g.moveTo(x,y);
        g.quadraticCurveTo(x*.18,y*.76,0,0);
        g.quadraticCurveTo(x*.48,y*.22,x,y);
        g.fillStyle='#baff2126';g.fill();
      }
    } else if(id==='mastersystem') {
      glow(g,950,281,730,441,'#fb331a77');
      g.strokeStyle='#ffcec420';
      for(let i=0;i<1600;i+=48) {
        g.beginPath();g.moveTo(i,0);g.lineTo(i,410);
        g.lineTo(800+(i-800)*2,700);g.stroke();
      }
      for(let i=26;i<680;i+=i<410?48:22+(i-410)*.32) {
        g.beginPath();g.moveTo(0,i);g.lineTo(1600,i);g.stroke();
      }
    } else {
      const warm=id==='ps3';
      glow(g,830,283,960,393,warm?'#ffa6707d':'#008eff91');
      for(let j=0;j<2;j++) for(let i=0;i<53;i++) {
        const d=i/52;
        g.beginPath();g.moveTo(-30,220+j*213+d*95);
        g.bezierCurveTo(680,530-j*410-d*150,1000,22+j*473+d*303,1680,256-j*152-d*156);
        g.strokeStyle=warm?'#fff2db':'#84edff';
        g.globalAlpha=i===0?.54:.01+.05*(1-d)**3;
        g.lineWidth=i===0?1.6:3;g.stroke();
      }
      g.globalAlpha=1;
      if(warm) for(let i=0;i<84;i++) glow(g,(i*487)%1600,(i*i*71)%514,5,5,'#fff6ce97');
      else for(let i=0;i<14;i++) {
        g.save();g.translate((i*377)%1600,65+(i*171)%317);g.rotate(i*.58);
        g.strokeStyle='#83c8ff48';g.lineWidth=4;
        g.beginPath();
        if(i%4===0) g.arc(0,0,25,0,PI*2);
        if(i%4===1) g.rect(-20,-20,40,40);
        if(i%4===2) {g.moveTo(0,-22);g.lineTo(24,20);g.lineTo(-24,20);g.closePath();}
        if(i%4===3) {g.moveTo(-17,-17);g.lineTo(17,17);g.moveTo(-17,17);g.lineTo(17,-17);}
        g.stroke();g.restore();
      }
    }
    g.restore();
  }

  function build(scene,camera,id,m,media,cover,label,logo,kit) {
    const {group,mesh,plane,box,disk,shell,plastic,ink,mark,painted,cylinder,vec,ease}=kit;
    const md=id==='megadrive',snes=id==='snes',n64=id==='n64',pro=id==='x360';
    const carton=snes||n64, sms=id==='mastersystem', cart=sms||md||carton;
    const tray=id==='xbox'||pro, auto=!cart&&!tray;
    const body=group(scene,1.105,-.83,-.51);
    body.rotation.y=id==='ps4'?-.461:cart?-.319:tray?-.397:-.356;
    const matte=plastic(0x222328,.64), gloss=plastic(0x090a10,.21,.23);
    const dark=plastic(0x0c0d10,.54), rubber=plastic(0x040505,.85);
    const chrome=plastic(0xb6bcc4,.22,.72);
    const led=ink(0x374452);
    led.name='indicador';
    function solid(parent,mat,...args) {
      const part=box(parent,mat,...args);
      part.castShadow=part.receiveShadow=true;
      return part;
    }
    function flat(part) {part.rotation.x=-PI/2;return part;}
    // Símbolos desenhados na peça para preservar o traço sem depender da fonte.
    function eject(parent,x,y,z,size,color) {
      const icon=painted(96,96,g=>{
        g.strokeStyle=color;g.lineWidth=6;
        g.beginPath();g.moveTo(48,10);g.lineTo(86,62);g.lineTo(10,62);
        g.lineTo(48,10);g.moveTo(10,81);g.lineTo(86,81);g.stroke();
      });
      return plane(parent,icon,x,y,z,size,size);
    }
    function usb(x,y,z) {
      box(body,rubber,x,y,z-.007,.169,.081,.021,.008);
      box(body,chrome,x,y,z,.14,.06,.012,.004);
      box(body,rubber,x,y,z+.007,.13,.052,.005);
      box(body,matte,x,y+.012,z+.011,.112,.014,.005);
    }
    // Extrusão do perfil lateral. As coordenadas são profundidade e altura.
    function profile(material,x,width,points) {
      const shape=new T.Shape(points.map(([z,y])=>new T.Vector2(-z,y)));
      const part=mesh(body,new T.ExtrudeGeometry(shape,{depth:width-.012,
        bevelThickness:.006,bevelSize:.006,bevelSegments:3}),material,x-width/2+.006,0,0);
      part.rotation.y=PI/2;
      part.castShadow=part.receiveShadow=true;
      return part;
    }
    const reader=group(body);
    reader.name='leitor';media.name='midia';
    if(!cart) flat(reader);
    function ps3() {
      solid(body,dark,0,.179,-.106,3.19,.349,2.476,.064);
      solid(body,matte,0,.373,-.035,3.23,.195,2.544,.048);
      const arc=[];
      for(let i=0;i<=48;i++) {
        const t=i/48;
        arc.push([1.31-t*2.61,.65+.32*Math.sin(t*PI)]);
      }
      const roof=profile(gloss,0,3.235,[[1.31,.61],...arc,[-1.30,.61]]);
      // A extrusão duplica os vértices das faces. Use a derivada do arco
      // para dar ao verniz um reflexo contínuo, sem suavizar a borda lateral.
      const {position,normal}=roof.geometry.attributes;
      for(let i=0;i<position.count;i++) {
        if(normal.getY(i)<.9 || position.getY(i)<.641) continue;
        const slope=.32*PI/2.61*Math.cos((1.31+position.getX(i))*PI/2.61);
        const length=Math.hypot(1,slope);
        normal.setXYZ(i,-slope/length,1/length,0);
      }
      roof.material=plastic(0x08090e,.166,.28);
      solid(body,gloss,0,.531,-.695,3.22,.15,1.24,.018);
      solid(body,gloss,-.752,.456,1.069,1.704,.31,.506,.026);
      box(body,rubber,-.752,.357,1.321,1.663,.011,.007);
      box(body,matte,-.739,.318,1.316,1.653,.019,.014,.004);
      box(body,rubber,-.971,.172,1.133,.813,.103,.009,.004);
      for(const x of [-.395,-.326]) disk(body,m.gray,x,.183,1.14,.011);
      solid(body,chrome,0,.628,1.32,3.223,.046,.03,.008);
      for(const side of [-1,1]) {
        solid(body,matte,side*1.61,.536,.01,.026,.149,2.49,.008);
        const vents=painted(768,192,g=>{
          g.fillStyle='#07080b';
          for(let i=0;i<42;i++) for(let j=0;j<8;j++) {
            g.fillRect(i*18+6,8+j*22,11,15);
          }
        });
        plane(body,vents,side*1.625,.543,0,2.31,.137).rotation.y=side*PI/2;
        box(body,chrome,side*1.604,.628,1.265,.024,.046,.12,.005);
      }
      // Leitor à direita sob o friso cromado. O vão fica livre até o centro.
      solid(body,gloss,.857,.426,1.277,1.51,.131,.079,.008);
      solid(body,gloss,.857,.571,1.277,1.51,.072,.079,.008);
      for(const x of [.167,1.546]) box(body,gloss,x,.513,1.28,.122,.052,.072);
      box(body,rubber,.857,.534,1.267,1.262,.015,.016);
      for(const y of [.488,.537]) box(body,chrome,.857,y,1.319,1.267,.008,.006);
      for(const x of [.221,1.493]) box(body,chrome,x,.513,1.319,.009,.057,.006);
      box(body,gloss,.858,.572,1.319,1.492,.064,.006);
      disk(body,ink(0x4194fa),1.531,.566,1.325,.009);
      mark(body,'HDD',1.535,.432,1.322,.083,.033);
      solid(body,dark,.864,.307,1.215,1.47,.061,.244,.016);
      for(let i=0;i<4;i++) usb(-1.247+i*.181,.182,1.137);
      plane(body,logo,.855,.425,1.32,.126,.093);
      mark(body,'SONY',1.443,.313,1.34,.222,.066);
      eject(body,.855,.307,1.34,.057,'#e8e8e8');
      disk(body,led,1.268,.308,1.34,.014);
      disk(body,m.silver,1.192,.307,1.34,.034,.026);
      box(body,m.silver,1.192,.338,1.342,.008,.028,.002);
      // A inscrição do primeiro gabinete acompanha o eixo curto do teto.
      const title=painted(1200,100,(g,w)=>{
        g.fillStyle='#c1c3cb';g.font='italic 700 89px Arial';g.textAlign='center';
        g.fillText('P L A Y S T A T I O N  3',w/2,80,w);
      });
      const banner=new T.PlaneGeometry(1.96,.15,48,1);
      const pos=banner.attributes.position;
      for(let i=0;i<pos.count;i++) pos.setZ(i,.659+.32*Math.sin((1.31-pos.getX(i))*PI/2.61));
      const letters=flat(mesh(body,banner,title,0,0,0));
      letters.rotation.z=-PI/2;
      reader.position.set(.857,.513,1.326);
    }
    function ps4() {
      // Laterais oblíquas e faixa contínua de luz na junta dos painéis.
      const slope=(y,z)=>z-.388*y;
      for(const [y,h] of [[.018,.211],[.321,.204]]) {
        for(const [x,w] of [[-.862,1.008],[.52,1.702]]) {
          const material=x<0&&y>.3?plastic(0x101115,.235,.26):plastic(0x1a1b1e,.71);
          profile(material,x,w,[[slope(y,1.55),y],[slope(y+h,1.55),y+h],
            [slope(y+h,-1.29),y+h],[slope(y,-1.29),y]]);
        }
      }
      solid(body,dark,0,.273,-.735,2.588,.128,1.188,.019);
      solid(body,rubber,.664,.274,.56,1.285,.111,1.564,.01);
      box(body,rubber,.657,.275,1.365,1.347,.085,.046);
      for(const y of [.237,.311]) box(body,dark,.01,y,1.392,2.632,.011,.028,.004);
      solid(body,dark,-1.299,.274,.56,.05,.112,1.534);
      solid(body,rubber,-.649,.282,1.329,1.313,.018,.05);
      box(body,rubber,-.645,.302,1.339,1.294,.045,.061);
      box(body,rubber,-.645,.242,1.339,1.294,.012,.061);
      box(body,dark,-.35,.422,.01,.025,.199,2.598);
      box(body,rubber,-.35,.522,-.056,.034,.012,2.801);
      box(body,led,-.35,.53,.049,.012,.005,2.589);
      // Comandos capacitivos embutidos na junta central.
      box(body,rubber,-.35,.128,.018,.022,.203,2.829);
      for(const y of [.141,.418]) box(body,gloss,-.351,y,slope(y,1.548),.026,.176,.019,.004).rotation.x=-.371;
      for(const x of [.277,.527]) usb(x,.273,1.401);
      for(const side of [-1,1]) for(let j=0;j<18;j++) {
        box(body,rubber,side*1.332,.271,-1.19+j*.142,.044,.121,.045);
      }
      eject(body,-.35,.169,1.509,.022,'#e1e4e8').rotation.x=-.371;
      mark(body,'SONY',-1.15,.426,1.409,.26,.067).rotation.x=-.371;
      flat(plane(body,logo,-.541,.534,-1.115,.164,.128));
      plane(body,kit.ps4Type,1.093,.411,1.419,.322,.073).rotation.x=-.371;
      reader.position.set(-.637,.26,1.466);
    }
    let power;
    // Sólido com tampa definida pelos cantos da carcaça, em ordem perimetral.
    function facet(points,base,material) {
      const bottom=points.map(([x,,z])=>[x,base,z]);
      const triangles=[];
      const face=(a,b,c)=>triangles.push(...a,...b,...c);
      for(let i=1;i<points.length-1;i++) {
        face(points[0],points[i],points[i+1]);
        face(bottom[0],bottom[i+1],bottom[i]);
      }
      for(let i=0;i<points.length;i++) {
        const j=(i+1)%points.length;
        face(points[i],bottom[i],bottom[j]);
        face(points[i],bottom[j],points[j]);
      }
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(triangles,3));
      geometry.computeVertexNormals();
      const part=mesh(body,geometry,material);
      part.receiveShadow=part.castShadow=true;
    }
    function master() {
      const red=plastic(0xcd1c11,.38);
      // Painel inclinado, duas laterais chanfradas e ressalto central.
      // A baia de cartão interrompe a borda frontal, inclusive a aba superior.
      solid(body,dark,0,.035,0,3.52,.07,1.682,.022);
      solid(body,dark,0,.139,-.149,3.57,.152,1.431,.014);
      solid(body,matte,0,.238,-.145,3.61,.065,1.419,.009);
      for(const [x,w] of [[-.634,2.335],[1.477,.655]]) {
        solid(body,dark,x,.141,.69,w,.154,.276,.009);
        solid(body,dark,x,.236,.707,w,.069,.296,.006);
      }
      box(body,rubber,.84,.074,.689,.606,.016,.265);
      box(body,rubber,.84,.161,.567,.608,.191,.022);
      box(body,matte,.84,.155,.579,.556,.047,.009);
      const slope=.176;
      const height=z=>.422-z*Math.tan(slope);
      const surface=group(body,0,.422,0);
      surface.rotation.x=slope;
      function panel(x,w,back,front) {
        profile(dark,x,w,[[back,.271],[front,.271],[front,height(front)],[back,height(back)]]);
      }
      // A garganta fica aberta entre os dois segmentos do topo.
      panel(-.627,1.64,-.83,.615);
      panel(1.354,.176,-.83,.615);
      panel(.732,1.057,-.827,-.757);
      panel(.732,1.057,-.555,.615);
      for(const side of [-1,1]) {
        const points=[[side*1.445,height(.615),.615],[side*1.802,.284,.615],
          [side*1.802,.31,-.837],[side*1.445,height(-.83),-.83]];
        facet(side>0?points:points.reverse(),.259,matte);
        const grille=painted(640,100,g=>{
          g.fillStyle='#030405';
          for(let i=0;i<31;i++) g.fillRect(i*20+8,5,12,91);
        });
        plane(body,grille,side*1.808,.177,-.164,1.272,.181).rotation.y=side*PI/2;
      }
      // O filete atravessa a frente do painel, acima do vão do cartão.
      box(body,dark,0,.288,.61,3.584,.037,.036,.004);
      box(body,red,0,.293,.63,3.577,.009,.006,.002);
      box(surface,matte,-.623,.01,-.692,1.639,.009,.283);
      box(surface,gloss,-.626,.008,.025,1.643,.005,1.156);
      flat(mark(surface,'SEGA  MASTER SYSTEM / Power Base',-.698,.018,-.469,1.244,.102));
      const diagram=painted(800,500,g=>{
        g.fillStyle='#bf160b';g.fillRect(0,0,800,500);
        g.strokeStyle='#fff9dc';g.lineWidth=3;
        g.strokeRect(334,98,164,68);g.strokeRect(334,303,164,68);
        g.strokeRect(576,185,155,93);
        g.beginPath();g.moveTo(114,92);g.lineTo(114,362);g.lineTo(300,362);
        g.moveTo(114,92);g.lineTo(300,92);g.moveTo(114,233);g.lineTo(576,233);
        g.moveTo(417,166);g.lineTo(417,303);g.stroke();
        g.fillStyle='#f3e8d9';g.fillRect(143,62,147,47);g.fillRect(143,337,147,47);
        g.fillStyle='#100c0b';g.beginPath();g.moveTo(157,135);g.lineTo(386,277);
        g.lineTo(157,277);g.lineTo(157,135);g.fill();g.lineWidth=9;g.stroke();g.fillRect(578,187,151,89);g.strokeRect(576,185,155,93);
        g.fillStyle='#fff';g.textAlign='center';g.font='20px Arial';
        for(const [text,x,y] of [['POWER ON',222,248],['TV SYSTEM',655,239],['CONTROL 1',416,139],['CONTROL 2',416,346]]) g.fillText(text,x,y);
        g.fillStyle='#231b1a';
        g.fillText('CARTRIDGE',216,93);
        g.fillText('CARD',216,368);
        g.lineWidth=4;g.strokeStyle='#2a0807';g.beginPath();
        for(let i=0;i<77;i++) {g.moveTo(17+i*9.8,464);g.lineTo(34+i*9.8,433);}
        g.stroke();
      });
      flat(plane(surface,diagram,.732,.014,.261,1.082,.658));
      box(surface,red,.732,.011,-.487,1.084,.012,.108);
      flat(mark(surface,'CARTRIDGE INPUT',.732,.019,-.484,.494,.052));
      for(const side of [-1,1]) {
        const x=.732+side*.273;
        solid(surface,rubber,x,.013,-.263,.537,.022,.284,.009);
        for(const edge of [-1,1]) {
          box(surface,m.silver,x,.025,-.263+edge*.091,.508,.002,.004);
          box(surface,m.silver,x+edge*.254,.025,-.263,.004,.002,.186);
        }
        solid(surface,gloss,x+side*.119,.045,-.266,.227,.055,.177,.022);
        flat(mark(surface,side===1?'PAUSE':'RESET',x-side*.125,.026,-.266,.203,.056));
      }
      const slotZ=-.651;
      reader.position.set(.732,height(slotZ),slotZ);
      for(const side of [-1,1]) {
        box(reader,matte,0,.019,side*.105,1.118,.06,.044,.008);
        box(reader,rubber,side*.529,.018,0,.047,.043,.186,.005);
      }
      box(reader,rubber,0,-.239,0,1.034,.016,.161);
      power=group(body,-1.34,.137,.879);
      power.name='master-power';
      box(body,rubber,-1.34,.137,.831,.499,.143,.024,.007);
      solid(power,gloss,0,0,0,.461,.124,.094,.016);
      box(power,matte,0,.049,.042,.405,.007,.009,.003);
      flat(plane(body,led,-1.34,.277,.745,.293,.066));
      flat(mark(body,'POWER',-1.34,.278,.745,.191,.049));
      for(const [x,num] of [[-.253,'1'],[.099,'2']]) {
        shell(body,rubber,x,.148,.833,.223,.098,.033,.038);
        flat(mark(body,'CONTROL '+num,x,.277,.743,.298,.049));
        for(let i=0;i<9;i++) disk(body,chrome,x+(i%5)*.035-(i<5?.07:.052),i<5?.164:.132,.851,.007);
      }
      box(body,rubber,.843,.157,.586,.52,.024,.006);
      flat(mark(body,'◀',1.199,.278,.746,.046,.054));
      for(const [x,w] of [[-1.34,.355],[-.253,.328],[.099,.328],[1.433,.472]]) {
        for(const side of [-1,1]) {
          box(body,m.silver,x,.275,.746+side*.048,w,.002,.004);
          box(body,m.silver,x+side*w/2,.275,.746,.004,.002,.096);
        }
      }
      flat(mark(body,'CARD INPUT',1.433,.277,.746,.422,.055));
    }
    function originalXbox() {
      const green=plastic(0x4b9419,.22,.14);
      solid(body,rubber,0,.036,0,3.075,.072,2.474,.024);
      solid(body,dark,0,.202,-.098,3.178,.306,2.342,.023);
      // As duas faces frontais avançam nas pontas e recuam no painel central.
      for(const side of [-1,1]) {
        const cheek=solid(body,dark,side*.961,.202,1.154,1.256,.302,.191,.013);
        cheek.rotation.y=-side*.039;
      }
      solid(body,matte,0,.44,-.72,3.186,.162,1.087,.014);
      solid(body,matte,-1.487,.44,.56,.202,.162,1.418,.013);
      solid(body,matte,.798,.44,.56,1.578,.162,1.418,.014);
      solid(body,dark,0,.554,0,3.178,.079,2.547,.026);
      // Aletas entre os quatro braços do X na tampa.
      const contour=[[-1.577,1.236],[-.375,1.236],[0,.857],[.375,1.236],[1.577,1.236],
        [1.577,1.042],[.646,0],[1.577,-1.042],[1.577,-1.236],[.375,-1.236],[0,-.857],
        [-.375,-1.236],[-1.577,-1.236],[-1.577,-1.042],[-.646,0],[-1.577,1.042]];
      const shape=new T.Shape(contour.map(([x,z])=>new T.Vector2(x,-z)));
      const lid=flat(mesh(body,new T.ExtrudeGeometry(shape,{depth:.082,bevelThickness:.016,
        bevelSize:.016,bevelSegments:4}),matte,0,.59,0));
      lid.castShadow=lid.receiveShadow=true;
      // Cada lâmina dobra em L na aresta e continua até a base.
      const blade=new T.BoxGeometry(1,1,1);
      const ribs=new T.InstancedMesh(blade,matte,116);
      const transform=new T.Matrix4();
      let index=0;
      for(const side of [-1,1]) for(let i=-14;i<=14;i++) {
        const width=.948-Math.abs(i)*.062;
        const z=i*.071;
        ribs.setMatrixAt(index++,transform.makeScale(width,.066,.033)
          .setPosition(side*(1.612-width/2),.618,z));
        ribs.setMatrixAt(index++,transform.makeScale(.033,.556,.033)
          .setPosition(side*1.595,.37,z));
      }
      body.add(ribs);
      const jewel=group(body,0,.69,0);flat(jewel);
      const collar=[[.324,.006],[.34,.007],[.357,.013],[.384,.019],[.41,.005]];
      mesh(jewel,new T.LatheGeometry(collar.reverse().map(([r,h])=>new T.Vector2(r,h)),72),dark).rotation.x=PI/2;
      cylinder(jewel,rubber,0,0,.002,.349,.008);
      cylinder(jewel,green,0,0,.01,.325,.016);
      disk(jewel,ink(0x83bf39),0,0,.019,.321,.318);
      plane(jewel,logo,0,0,.021,.486,.086);
      const glass=new T.MeshPhysicalMaterial({color:0x9bd64a,roughness:.19,transparent:true,
        opacity:.17,clearcoat:1,depthWrite:false});
      const lens=mesh(jewel,new T.SphereGeometry(.324,56,18,0,2*PI,0,PI/2),glass,0,0,.022);
      lens.scale.y=.067;lens.rotation.x=PI/2;
      solid(body,dark,0,.199,1.174,.654,.308,.085,.009);
      for(const side of [-1,1]) box(body,rubber,side*.331,.209,1.217,.012,.304,.017);
      for(const [i,x] of [-.938,-.592,.592,.938].entries()) {
        const socket=group(body,x,.165,1.25+(Math.abs(x)-.94)*.039);
        socket.rotation.y=-Math.sign(x)*.039;
        shell(socket,matte,0,0,.004,.247,.16,.027,.07);
        shell(socket,rubber,0,0,.018,.212,.119,.01,.052,.003);
        box(socket,m.gray,0,.01,.025,.138,.023,.008,.004);
        for(let j=-2;j<=2;j++) box(socket,chrome,j*.023,.001,.03,.009,.007,.003);
        mark(socket,String(i+1),0,.12,.012,.055,.062,'#737378');
      }
      for(const [y,r] of [[.116,.037],[.263,.069]]) {
        cylinder(body,rubber,0,y,1.219,r+.014,.012);
        cylinder(body,chrome,0,y,1.233,r,.02).castShadow=true;
        cylinder(body,m.silver,0,y,1.244,r*.84,.004);
        if(y>.2) disk(body,led,0,y,1.245,r+.007,r-.003);
      }
      eject(body,0,.263,1.248,.064,'#454949');
      reader.position.set(-.696,.461,.552);
      solid(reader,matte,0,0,-.059,1.338,1.379,.089,.026);
      disk(reader,rubber,0,0,-.013,.628);
      disk(reader,gloss,0,0,-.011,.629,.604);
      disk(reader,matte,0,0,-.01,.412,.389);
      for(const side of [-1,1]) box(reader,dark,side*.654,0,-.012,.026,1.316,.036,.006);
      box(reader,matte,0,.296,-.008,.192,.575,.002,.001);
      for(const x of [-.429,.429]) box(reader,matte,x,-.43,-.007,.108,.071,.002,.001);
      const front=group(reader,0,-.705,-.021);
      front.rotation.x=PI/2;
      solid(front,matte,0,0,0,1.35,.14,.052,.012);
      plane(front,logo,-.392,0,.028,.441,.083);
    }
    // Plataforma horizontal com um vão real atravessando o painel superior.
    function deck(shape,mat,y,thick,hole,bevel=.009) {
      if(hole) {
        const [cx,z,w,d]=hole;
        const cut=new T.Path();
        cut.moveTo(cx-w/2,-z-d/2);cut.lineTo(cx+w/2,-z-d/2);
        cut.lineTo(cx+w/2,-z+d/2);cut.lineTo(cx-w/2,-z+d/2);cut.closePath();
        shape.holes.push(cut);
      }
      const part=flat(mesh(body,new T.ExtrudeGeometry(shape,{depth:thick-bevel*2,
        bevelSize:bevel,bevelThickness:bevel,bevelSegments:4,curveSegments:32}),mat,0,y-thick+bevel,0));
      part.castShadow=part.receiveShadow=true;
      return part;
    }
    function outline(w,d,r,z=0) {
      const s=new T.Shape(), x=w/2, a=-z-d/2,b=-z+d/2;
      s.moveTo(-x+r,a);s.lineTo(x-r,a);s.quadraticCurveTo(x,a,x,a+r);
      s.lineTo(x,b-r);s.quadraticCurveTo(x,b,x-r,b);
      s.lineTo(-x+r,b);s.quadraticCurveTo(-x,b,-x,b-r);
      s.lineTo(-x,a+r);s.quadraticCurveTo(-x,a,-x+r,a);s.closePath();
      return s;
    }
    function topKey(parent,mat,x,y,z,w,d,h,r) {
      const pivot=group(parent,x,y,z);
      flat(pivot);
      const key=shell(pivot,mat,0,0,0,w,d,h,r,Math.min(.009,h*.29));
      key.castShadow=key.receiveShadow=true;
      return pivot;
    }
    const shutters=[];
    function gate(w,depth,split=true) {
      box(reader,rubber,0,-.224,0,w,.012,depth);
      for(const side of split?[-1,1]:[-1]) {
        const pivot=group(reader,0,-.01,side*depth/2);
        const span=depth/(split?2:1);
        box(pivot,md?dark:ivory,0,0,-side*span/2,w-.012,.014,span-.004,.004);
        pivot.name='aba';
        shutters.push({pivot,side});
      }
    }
    const ivory=plastic(snes?0x909099:0xbbb9b5,.59), stone=plastic(snes?0x676772:0x8a898d,.58);
    function megaDrive() {
      const hole=[.24,-.295,1.21,.273];
      solid(body,dark,0,.152,0,2.765,.293,2.041,.082);
      solid(body,rubber,0,.278,0,2.76,.042,2.042,.015);
      deck(outline(2.744,2.013,.167),matte,.446,.148,hole,.026);
      const ring=new T.Shape();
      ring.absarc(.24,.153,.789,0,2*PI,false);
      deck(ring,dark,.576,.155,hole,.018);
      const crown=group(body,.24,.578,-.153);flat(crown);
      disk(crown,gloss,0,0,0,.804,.692);
      disk(crown,m.gray,0,0,.002,.705,.7);
      reader.position.set(.24,.576,-.295);
      gate(1.17,.237);
      for(const side of [-1,1]) {
        box(reader,gloss,0,.006,side*.13,1.205,.018,.022,.008);
        topKey(reader,dark,side*.602,.002,0,.063,.254,.034,.031);
      }
      const crest=topKey(body,gloss,.24,.584,.326,.593,.571,.02,.039);
      const gold=painted(512,128,g=>{
        g.fillStyle='#e7c76f';g.textAlign='center';g.font='italic 900 106px Arial';
        g.fillText('16-BIT',256,105,490);
      });
      plane(crest,gold,0,.071,.012,.472,.139);
      plane(crest,ivory,0,-.193,.012,.565,.122);
      mark(crest,'POWER      ON',0,-.191,.014,.31,.037,'#17191f');
      disk(crest,led,.025,-.191,.016,.014);
      for(let i=0;i<17;i++) box(body,rubber,-1.116,.446,-.877+i*.052,.309,.012,.03,.005);
      const panel=group(body,-.91,.472,.488);flat(panel);
      shell(panel,dark,0,0,0,.731,.798,.065,.059,.014);
      shell(panel,rubber,-.207,0,.035,.128,.61,.026,.035);
      for(let i=0;i<=10;i++) box(panel,stone,-.314,.284-i*.056,.033,.031,.006,.004);
      box(panel,matte,-.208,-.102,.073,.133,.119,.093,.023).castShadow=true;
      box(panel,ink(0xb63627),-.208,-.102,.121,.108,.01,.003);
      mark(panel,'VOLUME',-.204,-.343,.036,.194,.043);
      box(panel,rubber,.118,.182,.043,.292,.132,.032,.015);
      power=group(panel,.054,.182,.078);
      box(power,matte,0,0,0,.141,.118,.069,.011).castShadow=true;
      box(power,ink(0xc93520),0,0,.036,.011,.08,.002);
      mark(panel,'OFF   POWER   ON',.11,.067,.035,.303,.042);
      box(panel,rubber,.111,-.176,.043,.297,.177,.02,.017);
      box(panel,stone,.111,-.176,.075,.238,.112,.053,.012).castShadow=true;
      mark(panel,'RESET',.111,-.303,.035,.175,.044);
      flat(mark(body,'MEGA DRIVE',.728,.45,.867,.486,.061));
      flat(plane(body,logo,1.116,.45,.861,.243,.077));
      disk(body,stone,-1.02,.156,1.024,.054);
      disk(body,rubber,-1.02,.156,1.025,.039);
      for(const x of [.342,.737]) {
        shell(body,rubber,x,.156,1.021,.287,.134,.039,[.026,.026,.059,.059]);
        for(let i=0;i<9;i++) disk(body,chrome,x+(i%5)*.043-(i<5?.086:.0645),i<5?.179:.135,1.042,.009);
      }
    }
    function superNintendo() {
      const purple=plastic(0x563288,.49);
      solid(body,stone,0,.113,0,1.955,.214,2.272,.059);
      for(let i=0;i<20;i++) box(body,stone,-.902+i*.095,.071,1.122,.057,.116,.065,.022);
      solid(body,ivory,0,.242,0,1.99,.188,2.353,.04);
      solid(body,stone,0,.337,0,1.973,.022,2.344,.009);
      const hole=[0,-.414,1.49,.302];
      deck(outline(1.972,2.329,.064),ivory,.529,.187,hole,.018);
      deck(outline(1.95,.825,.086,-.424),ivory,.701,.181,hole,.029);
      for(const side of [-1,1]) {
        box(body,stone,side*.751,.669,-.414,.009,.07,.745);
        const x=side*.42;
        solid(body,ivory,x,.368,.736,.519,.434,.961,.032);
        shell(body,stone,x,.336,1.218,.456,.153,.017,.067);
        shell(body,rubber,x,.336,1.231,.406,.105,.023,.044);
        for(let i=0;i<7;i++) {
          const dx=(i-3)*.05+(i>3?.009:-.009);
          disk(body,ivory,x+dx,.336,1.245,.026);
          disk(body,rubber,x+dx,.336,1.246,.014);
        }
        box(body,stone,x+.024,.336,1.247,.009,.075,.004);
        box(body,stone,x,.182,1.214,.497,.009,.008);
        const k=group(body,x,.593,.312);
        box(k,purple,0,0,0,.554,.058,.187,.018).castShadow=true;
        box(k,purple,0,.026,0,.508,.023,.117,.011);
        flat(mark(k,side<0?'POWER':'RESET',0,.04,.019,.194,.049));
        if(side<0) power=k;
      }
      topKey(body,stone,0,.552,.625,.309,.672,.05,.021);
      flat(mark(body,'EJECT',0,.58,.854,.185,.048));
      reader.position.set(0,.701,-.414);
      gate(1.436,.265,false);
      for(const side of [-1,1]) {
        box(reader,stone,0,.001,side*.148,1.445,.006,.009);
        box(reader,stone,side*.728,.001,0,.008,.006,.298);
      }
      flat(plane(body,logo,-.363,.703,-.139,.578,.141));
      flat(mark(body,'Nintendo',.619,.532,-1,.309,.075,'#817f84'));
      disk(body,led,-.827,.336,1.181,.018);
    }
    function nintendo64() {
      const charcoal=plastic(0x2c2c30,.52);
      const socket=plastic(0x989797,.52);
      solid(body,dark,0,.169,-.051,2.503,.321,1.721,.153);
      deck(outline(2.504,1.719,.195,-.032),charcoal,.454,.287,[0,-.365,1.32,.326],.026);
      box(body,rubber,0,.239,.842,1.922,.012,.009);
      for(const side of [-1,1]) {
        for(const [y,r,h,mat] of [[.079,.257,.14,dark],[.23,.264,.165,charcoal],[.332,.264,.028,rubber],[.398,.265,.118,charcoal]]) {
          cylinder(body,mat,side*1.014,y,.682,r,h).rotation.x=0;
        }
        for(let j=0;j<20;j++) box(body,rubber,side*1.269,.218,-.742+j*.054,.009,.177,.029,.003);
      }
      const hole=[0,-.365,1.29,.273];
      deck(outline(2.474,1.724,.244,-.054),charcoal,.553,.173,hole,.033);
      // O centro da carcaça se eleva junto ao emblema. A tampa de expansão
      // segue a mesma superfície até o trinco, sem atravessar o arco.
      function crest(x,z) {
        return .554+.139*Math.exp(-((x/.51)**2))*ease((z+.031)/.844);
      }
      function conform(part) {
        const pos=part.geometry.attributes.position;
        for(let i=0;i<pos.count;i++) {
          const x=part.position.x+pos.getX(i),z=part.position.z-pos.getY(i);
          pos.setZ(i,pos.getZ(i)+crest(x,z));
        }
        part.geometry.computeVertexNormals();
        return part;
      }
      function sheet(material,w,d,y,z) {
        return conform(flat(mesh(body,new T.PlaneGeometry(w,d,64,24),material,0,y,z)));
      }
      sheet(charcoal,2.046,.855,0,.394);
      const arch=new T.Shape();
      arch.moveTo(-1.023,.352);
      for(let i=0;i<=64;i++) {
        const x=(i/32-1)*1.023;
        arch.lineTo(x,crest(x,.821)-.01);
      }
      arch.lineTo(1.023,.352);arch.closePath();
      mesh(body,new T.ExtrudeGeometry(arch,{depth:.056,bevelSize:.011,bevelThickness:.012,
        bevelSegments:4}),charcoal,0,0,.765);
      sheet(rubber,.696,.392,.004,.415);
      sheet(charcoal,.671,.368,.008,.415);
      topKey(body,dark,0,crest(0,.25)+.018,.257,.154,.061,.025,.022);
      const print=flat(mark(body,'MEMORY EXPANSION',0,crest(0,.52)+.018,.52,.417,.04,'#101015'));
      print.rotation.x-=.218;
      reader.position.set(0,.551,-.365);
      gate(1.244,.234);
      for(const side of [-1,1]) {
        box(reader,matte,0,.01,side*.137,1.296,.02,.028,.009);
        const button=group(body,side*.711,.58,.544);
        topKey(button,rubber,0,.002,0,.208,.356,.024,.098);
        const key=topKey(button,matte,0,.021,0,.178,.236,.052,.081);
        if(side<0) {
          box(key,dark,0,.028,.049,.165,.046,.065,.02).castShadow=true;
          power=button;
        }
        mark(key,side<0?'POWER':'RESET',0,-.054,.028,.126,.033,'#6d6b70');
      }
      for(let i=-9;i<=9;i++) box(body,rubber,i*.053,.554,-.117,.032,.012,.136-.0006*i*i,.004);
      flat(mark(body,'Nintendo',0,.558,-.711,.395,.087,'#0e0d10'));
      shell(body,gloss,0,.481,.848,.505,.302,.028,[.1,.1,.058,.058],.007);
      plane(body,logo,0,.563,.864,.358,.059);
      const badge=painted(140,140,g=>{
        for(const [color,points] of [
          ['#fbd400',[[7,21],[43,5],[75,18],[102,6],[136,20],[77,50]]],
          ['#074bbe',[[8,21],[39,34],[49,74],[49,37],[72,48],[72,132],[47,119],[32,78],[32,112],[8,101]]],
          ['#079d4f',[[72,48],[91,36],[112,75],[112,29],[136,20],[136,102],[111,116],[94,84],[94,121],[72,132]]],
          ['#e93322',[[91,36],[110,26],[110,69]]]]) {
          g.beginPath();g.fillStyle=color;
          for(const [x,y] of points) g.lineTo(x,y);
          g.fill();
        }
      });
      plane(body,badge,0,.437,.864,.163,.158);
      for(const x of [-.718,-.434,.434,.718]) {
        cylinder(body,dark,x,.273,.843,.139,.048);
        cylinder(body,socket,x,.273,.873,.117,.039);
        shell(body,rubber,x,.279,.895,.17,.084,.01,[.062,.062,.016,.016],.004);
        shell(body,ivory,x,.279,.901,.153,.066,.008,[.05,.05,.01,.01],.003);
        for(let i=-1;i<=1;i++) disk(body,dark,x+i*.047,.279,.907,.018);
      }
      box(body,rubber,0,.135,.824,.147,.041,.023,.01);
      box(body,led,0,.135,.838,.104,.017,.009,.004);
    }
    function xbox360() {
      const pearl=plastic(0xb7b8b4,.52), vent=plastic(0x46494a,.51);
      // Três faixas deixam a gaveta livre. A frente e o teto afundam no centro.
      function waist(x) {return 1-(x/1.54)**2;}
      function curved(x,y,w,h) {
        // Divisões no centro preservam a cintura também nas faces planas.
        const geometry=new T.BoxGeometry(w,h,2.563,Math.ceil(w*16),10,42);
        const p=geometry.attributes.position;
        for(let i=0;i<p.count;i++) {
          const u=x+p.getX(i),v=y+p.getY(i),z=p.getZ(i);
          const f=waist(u);
          const dy=Math.max(0,Math.abs(v-.3775)-.224);
          const dz=Math.max(0,Math.abs(z)-1.133);
          const inset=1-.1485/Math.max(.1485,Math.hypot(dy,dz));
          p.setZ(i,z-Math.sign(z)*dz*inset-.087*f*ease((z-.91)/.29));
          p.setY(i,p.getY(i)-Math.sign(v-.3775)*dy*inset-.068*f*ease((v-.55)/.2));
        }
        geometry.computeVertexNormals();
        const piece=mesh(body,geometry,pearl,x,y,0);
        piece.castShadow=piece.receiveShadow=true;
      }
      curved(0,.183,3.081,.356);
      curved(0,.653,3.081,.195);
      curved(-1.446,.458,.188,.194);
      curved(.839,.458,1.402,.194);
      solid(body,ivory,0,.448,-.817,3.021,.236,.908,.022);
      const holes=painted(768,196,g=>{
        g.fillStyle='#12191d';
        for(let j=0;j<12;j++) for(let i=0;i<50;i++) {
          g.beginPath();g.arc(8+i*15+(j%2)*7,12+j*15,4.65,0,2*PI);g.fill();
        }
      });
      for(const side of [-1,1]) {
        const panel=group(body,side*1.542,.376,0);
        panel.rotation.y=side*PI/2;
        shell(panel,vent,0,0,0,2.492,.703,.046,.174,.013);
        plane(panel,holes,0,0,.025,2.352,.582);
        const strip=flat(plane(body,holes,side*1.311,.735,-.104,1.984,.177));
        strip.rotation.order='ZXY';
        strip.rotation.z=side*.075;
        strip.rotateZ(PI/2);
      }
      const hd=group(body,-1.626,.372,-.036);hd.rotation.y=-PI/2;
      shell(hd,vent,0,0,0,2.228,.639,.168,.145,.023);
      shell(hd,chrome,0,0,.093,1.442,.21,.032,.1);
      mark(hd,'HDD   20 GB',0,0,.111,.526,.088,'#23282c');
      for(let i=-10;i<=10;i++) {
        const x=i*.141;
        box(body,stone,x,.751-.068*waist(x),.984,.143,.007,.009).rotation.z=.058*x;
      }
      reader.position.set(-.594,.467,.512);
      solid(reader,matte,0,0,-.058,1.337,1.362,.081,.019);
      disk(reader,rubber,0,0,-.014,.626);
      disk(reader,dark,0,0,-.012,.616,.601);
      disk(reader,matte,0,0,-.011,.413,.397);
      box(reader,matte,0,.272,-.009,.201,.524,.003,.001);
      for(const x of [-.654,.654]) box(reader,gloss,x,0,-.012,.022,1.18,.038,.007);
      // Perfil do aro e da bandeja acompanha a concavidade da frente.
      // Uma superfície plana deixava a borda direita da gaveta para fora.
      const face=group(reader,0,-.677,-.009);
      face.rotation.x=PI/2;
      face.name='frente-bandeja';
      function bow(part) {
        const p=part.geometry.attributes.position;
        for(let i=0;i<p.count;i++) {
          const x=part.position.x+p.getX(i)+reader.position.x;
          p.setZ(i,p.getZ(i)-.087*waist(x)+.066);
        }
        part.geometry.computeVertexNormals();
        return part;
      }
      // Subdividir a tampa pelo comprimento, inclusive no meio da face plana.
      function fascia(material,w,h,z) {
        const geo=new T.PlaneGeometry(w,h,80,24);
        const p=geo.attributes.position;
        for(let i=0;i<p.count;i++) {
          const y=p.getY(i);
          const radius=h/2;
          const width=w/2-radius+Math.sqrt(Math.max(0,radius*radius-y*y));
          p.setX(i,p.getX(i)*width/(w/2));
        }
        return bow(mesh(face,geo,material,0,0,z));
      }
      shell(face,matte,0,0,-.024,1.382,.154,.049,.076);
      fascia(vent,1.43,.184,.029);
      fascia(chrome,1.414,.17,.034);
      bow(mesh(face,new T.PlaneGeometry(.517,.067,28,1),logo,.341,0,.036));
      for(const side of [-1,1]) {
        const x=-.599+side*.719;
        box(body,pearl,x,.458,1.262-.087*waist(x),.047,.191,.04);
      }
      cylinder(body,chrome,-1.397,.456,1.277,.075,.033);
      eject(body,-1.397,.456,1.296,.058,'#555a60');
      for(const x of [-.794,-.322]) {
        const z=1.283-.087*waist(x);
        shell(body,stone,x,.161,z,.45,.101,.022,.047);
        shell(body,pearl,x,.161,z+.012,.433,.088,.013,.041,.004);
      }
      shell(body,vent,-1.196,.175,1.258,.216,.092,.029,.045);
      cylinder(body,stone,.012,.167,1.199,.05,.021);
      cylinder(body,ivory,.012,.167,1.212,.041,.013);
      shell(body,stone,1.333,.368,1.267,.159,.543,.021,.073);
      shell(body,pearl,1.333,.368,1.282,.144,.531,.017,.067);
      const key=group(body,.688,.362,1.229);
      cylinder(key,ivory,0,0,0,.23,.033);
      cylinder(key,vent,0,0,.022,.155,.031);
      cylinder(key,pearl,0,0,.041,.13,.029);
      for(let i=0;i<4;i++) mesh(key,new T.RingGeometry(.137,.151,32,1,i*PI/2+.046,PI/2-.092),led,0,0,.039);
      mesh(key,new T.RingGeometry(.038,.047,40,1,2.14,5.14),led,0,0,.057);
      box(key,led,0,.032,.059,.01,.052,.003);
    }
    function cartridge() {
      const color=md?dark:snes?ivory:stone;
      const cw=md?1.10:snes?1.36:1.16;
      const ch=md?.727:snes?.88:.75;
      const cd=md?.18:snes?.20:.185;
      if(n64) {
        const form=new T.Shape();
        form.moveTo(-.569,-.364);form.lineTo(-.569,.24);
        form.bezierCurveTo(-.548,.4,.548,.4,.569,.24);
        form.lineTo(.569,-.364);form.closePath();
        mesh(media,new T.ExtrudeGeometry(form,{depth:cd-.022,bevelThickness:.011,
          bevelSize:.011,bevelSegments:4,curveSegments:28}),color,0,0,-cd/2+.011);
      } else {
        shell(media,color,0,0,0,cw,ch,cd,md?[.08,.08,.026,.026]:.021,.01);
      }
      const lw=md?.895:snes?.75:.783,lh=md?.493:snes?.535:.543;
      const cy=md?.062:snes?.118:.018;
      box(media,md?matte:m.gray,0,cy,cd/2,lw+.022,lh+.025,.006,.003);
      plane(media,label,0,cy,cd/2+.004,lw,lh);
      for(const s of [-1,1]) {
        if(snes) {
          for(let j=0;j<9;j++) box(media,stone,s*.533,.32-j*.046,.101,.198,.018,.012,.004);
          box(media,stone,s*.583,-.353,.098,.051,.166,.014,.004);
        } else if(n64) {
          shell(media,color,s*.493,-.051,.095,.124,.531,.023,.057);
          box(media,m.gray,s*.404,.011,.095,.006,.536,.007);
        } else {
          box(media,matte,s*.507,.046,.092,.049,.489,.02,.009);
        }
      }
      if(snes) box(media,stone,0,-.232,.101,1.06,.039,.014,.006);
      if(md) for(let i=0;i<4;i++) box(media,matte,0,-.222-.031*i,.092,1.037,.014,.01,.004);
      if(!md) mark(media,'▼',0,-ch/2+.065,cd/2+.005,.086,.043,'#615f60');
      box(media,rubber,0,-ch/2,0,cw-.161,.012,.111);
      box(media,plastic(0xb39648,.45,.41),0,-ch/2-.007,0,cw-.251,.006,.018);
      for(const x of [-(cw/2+.045),cw/2+.045]) box(pack,trim,x,0,.039,.055,.683,.103,.009);
    }
    if(md) megaDrive();
    else if(snes) superNintendo();
    else if(n64) nintendo64();
    else if(pro) xbox360();
    else if(id==='ps3') ps3();
    else if(id==='ps4') ps4();
    else if(sms) master();
    else originalXbox();

    if(power) power.name=sms?'master-power':'chave';
    const w=carton?(snes?1.79:1.78):cart?1.29:1.35, h=carton?1.27:cart?1.81:tray?1.9:1.715;
    const pack=group(scene,-1.924,-.83+h/2,.45);
    pack.name='caixa';pack.rotation.y=.24;
    const trim=plastic(carton?0xebe2d2:cart?0x19191c:pro?0x62ab2c:tray?0x388635:id==='ps3'?0x8c99a6:0x1450bd,.33);
    const lid=carton?group(pack,0,h/2,-.034):group(pack,-w/2,0,md?.211:sms?.184:.067);
    solid(pack,trim,0,0,-.052,w,h,.039,.026);
    if(carton) {
      solid(pack,trim,0,0,.188,w,h,.025,.008);
      plane(pack,cover,0,0,.202,w-.01,h-.01);
      for(const x of [-1,1]) box(pack,trim,x*(w/2-.008),0,.071,.016,h,.214);
      box(pack,trim,0,-h/2,.071,w,.018,.219);
      box(lid,trim,0,0,.113,w,.016,.226);
      box(lid,trim,0,-.042,.22,w-.052,.087,.01,.004);
    } else {
      solid(lid,trim,w/2,0,0,w,h,.031,.019);
      plane(lid,cover,w/2,0,.017,w-.053,h-.066);
      plane(lid,cover,w/2,0,-.021,w-.119,h-.172).rotation.y=PI;
      cylinder(pack,trim,-w/2,0,.017,.042,h-.048).rotation.x=0;
      for(const side of [-1,1]) {
        box(pack,trim,0,side*(h/2-.024),-.003,w-.036,.036,.071,.009);
        box(pack,trim,side*(w/2-.022),0,-.003,.032,h-.033,.072,.01);
        box(lid,trim,.096,side*.513,-.027,.135,.113,.016,.007);
      }
    }
    if(md||carton) cartridge();
    else if(sms) {
      shell(pack,rubber,0,0,-.02,1.103,.828,.022,.049);
      for(const x of [-.522,.522]) box(pack,trim,x,0,.018,.036,.51,.091,.009);
      shell(media,dark,0,0,0,1,.724,.143,[.036,.036,.016,.016],.009);
      box(media,matte,0,.071,.073,.946,.51,.007,.003);
      plane(media,label,0,.071,.078,.917,.486);
      for(let i=0;i<4;i++) box(media,matte,0,-.211-i*.029,.073,.917,.012,.008,.003);
      box(media,rubber,0,-.358,0,.892,.014,.083);
      box(media,chrome,0,-.363,0,.79,.006,.02);
    } else {
      disk(pack,dark,0,0,-.031,.642,.625);
      disk(pack,trim,0,0,-.027,.625,.607);
      disk(pack,dark,0,0,-.029,.173,.161);
      for(let i=0;i<8;i++) {
        const a=PI*i/4;
        box(pack,matte,.053*Math.sin(a),.053*Math.cos(a),.025,.023,.026,.012,.004).rotation.z=-a;
      }
      for(const side of [-1,1]) {
        box(pack,trim,side*.651,0,.014,.023,1.137,.048,.009);
        box(pack,trim,0,side*(h/2-.078),-.019,1.287,.032,.023,.006);
      }
      cylinder(pack,trim,0,0,-.003,.066,.061);
      const rim=new T.CylinderGeometry(.6,.6,.012,96,1,true);
      mesh(media,rim,chrome).rotation.x=PI/2;
      disk(media,chrome,0,0,.006,.6,.075);
      disk(media,chrome,0,0,-.006,.6,.075).rotation.y=PI;
      disk(media,label,0,0,.007,.588,.122);
      disk(media,gloss,0,0,.008,.113,.086);
      disk(media,chrome,0,0,.009,.137,.132);
    }
    const floor=flat(plane(scene,new T.ShadowMaterial({opacity:.14}),0,-.834,0,32,32));
    floor.receiveShadow=true;
    const seat=vec(0,auto?.69:md?.169:snes?.224:n64?.177:sms?.115:0,0);
    const axis=auto?vec(0,-1,0):cart?vec(0,1,0):vec(0,0,1);
    const length=auto?1.352:cart?.337:.27;
    const pathEnd=auto?.61:.78;
    const pressAt=cart?kit.timing.click/kit.timing.close:1;
    const seated=()=>reader.localToWorld(seat.clone());
    function open(value) {
      pack.position.x=-1.924+value*.164;
      if(carton) lid.rotation.x=-2.31*value;
      else lid.rotation.y=-2.83*value;
      if(tray) reader.position.z=(pro?.512:.552)+1.414*value;
    }
    open(1);
    const rest=cart?.067:.006;
    const home=pack.localToWorld(vec(0,0,rest));
    const lift=carton?.32:0;
    const launch=home.clone().add(vec(0,carton?1.14:0,0));
    const end=reader.localToWorld(seat.clone().addScaledVector(axis,length));
    const tangent=reader.localToWorld(seat.clone().addScaledVector(axis,length+(auto?.594:.32)));
    const start=launch.clone().add(carton?vec(0,.261,0):vec(.035,cart?1.06:.356,cart?.88:1.644));
    const curve=new T.CubicBezierCurve3(launch,start,tangent,end);
    const finalRotation=reader.getWorldQuaternion(new T.Quaternion());
    const speed=(pathEnd-lift)*length/((1-pathEnd)*curve.getLength());
    return function draw(step,t) {
      const spread=step===1?0:step===2?ease(t):step===5?1-ease(t):1;
      open(spread);
      const p=step<3?0:step===3?t:1;
      const zoom=ease(p/.78)*(step===5?1-ease(t):1);
      const focus=cart?seated():end;
      camera.position.set(.06+focus.x*.82*zoom,2.82+zoom*(cart?1.14:-.93),6.49-zoom*(cart?(sms?1.77:2.117):1.39));
      camera.lookAt(.025+zoom*(focus.x-.164),.124+zoom*(cart?-.224:-.24),.48+zoom*(cart?-.73:focus.z-1.43));
      if(step<3) {
        pack.localToWorld(media.position.set(0,0,rest));
        media.quaternion.copy(pack.quaternion);
      } else if(p<lift) {
        // A mídia deve sair pelo topo antes de atravessar a borda da caixa.
        const v=p/lift;
        media.position.lerpVectors(home,launch,ease(v)-.5*v*v*(1-v));
        media.quaternion.copy(pack.quaternion);
      } else if(p<pathEnd) {
        const u=(p-lift)/(pathEnd-lift);
        const initial=carton?.57*(pathEnd-lift)/(lift*curve.getLength()):0;
        curve.getPointAt(ease(u)+initial*u*(1-u)**2-speed*u*u*(1-u),media.position);
        media.quaternion.copy(pack.quaternion).slerp(finalRotation,ease((u-.232)/.768));
        media.rotateZ(-.142*Math.sin(PI*u)**2);
      } else {
        const u=(p-pathEnd)/(1-pathEnd);
        const ahead=(1-u)*(1-u*u);
        media.position.copy(reader.localToWorld(seat.clone().addScaledVector(axis,length*ahead)));
        media.quaternion.copy(finalRotation);
      }
      const on=step===5;
      const pressed=on?ease((t-pressAt+.18)/.18):0;
      for(const {pivot,side} of shutters) {
        pivot.rotation.x=-side*1.565*ease((p-.71)/.095);
      }
      if(md) power.position.x=.054+.12*pressed;
      if(snes) power.position.z=.312-.134*pressed;
      if(n64) power.position.z=.544-.09*pressed;
      const contact=on&&t>=pressAt;
      led.color.setHex(id==='ps4'?(on?0xe4f5ff:0x098cff):cart?(contact?0xff2307:0x4c1110):0x77f833);
      if(sms) power.position.z=.879-.036*pressed;
    };
  }
  root.FORK_BOOT_HOME={supports,build,sky};
})(window);
