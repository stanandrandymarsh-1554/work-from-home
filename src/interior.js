// Your house. Rooms: living and dining (left), kitchen (back left), office (front right), bedroom (back right).
import * as THREE from 'three';
import {GB,M,mat4,rng} from './gfx.js';
import {staticBox} from './physics.js';
import {FLOOR} from './layout.js';
import {interact,doors} from './world.js';
export let computer;
const PI=Math.PI,F=FLOOR,H=2.9,W='#f1efe8';
const canvasTex=(w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t};
const flat=(w,h,tex,o={})=>new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshStandardMaterial({map:tex,roughness:.8,...o}));
export function interior(scene,l,solid){
  const gb=new GB(new THREE.Matrix4().makeTranslation(l.x,0,0)),r=rng(77),add=(m,x,y,z,ry=0,rx=0)=>{m.position.set(l.x+x,y,z);m.rotation.set(rx,ry,0,'YXZ');m.receiveShadow=true;scene.add(m);return m};
  const ao=[],shadow=(x,z,w,d,a=.5,y=F+.014)=>ao.push([x,y,z,w,d,a]);
  // local frame helper: build furniture facing +z at the origin, then place it
  const at=(x,z,ry,f,y=F)=>{const b=gb.base;gb.base=b.clone().multiply(mat4(x,y,z,0,ry,0));f();gb.base=b};
  shell();living();kitchen();dining();hall();office();bedroom();curtains();
  const bat=gb.build();scene.add(bat);contact();interior.tris=0;bat.traverse(o=>{if(o.geometry)interior.tris+=(o.geometry.index?o.geometry.index.count:o.geometry.attributes.position.count)/3});
  
  for(const[x,z,i,y]of[[2.7,19.8,3.2,1.5],[-5.1,22.4,4.6,1.55],[2.7,24.6,2.8,1.5]]){const p=new THREE.PointLight('#fff0d8',i*1.15,9,1.3);p.position.set(l.x+x,F+y,z);scene.add(p)}

  function shell(){
    gb.box('floor','#fff',-2,F-.02,22,13.8,.06,9.8,0,0,0,'n');solid([-2,F-.49,22,13.8,1,9.8]);gb.box('plaster','#ffffff',-2,F+H,22,13.8,.05,9.8);solid([-2,F+H+.1,22,14,.2,10]);
    const part=(x,y,z,sx,sy,sz,c='#e6e0d3')=>{gb.box('plaster',c,x,y,z,sx,sy,sz);solid([x,y,z,sx,sy,sz])};
    part(.4,F+H/2,18.4,.12,H,2.6);part(.4,F+H/2,22.3,.12,H,2.6);part(.4,F+H/2,25.77,.12,H,2.34);part(.4,F+2.55,20.35,.12,.7,1.3);part(.4,F+2.55,24.1,.12,.7,1);part(2.7,F+H/2,22.5,4.6,H,.12);
    // room colours on thin skins
    for(const[x,z,sx,sz,c]of[[4.878,19.75,.012,5.4,'#b9c6bd'],[2.68,22.43,4.4,.012,'#b9c6bd'],[.468,18.4,.012,2.6,'#b9c6bd'],[.468,21.72,.012,1.42,'#b9c6bd'],[2.68,22.568,4.4,.012,'#c9b7a6'],[.468,23.07,.012,1.05,'#c9b7a6'],[.468,25.77,.012,2.3,'#c9b7a6']])if(x!==4.878)gb.box('plaster',c,x,F+H/2,z,sx,H,sz,0,0,0,'n');
    // door casings
    for(const[a,b]of[[19.7,21],[23.6,24.6]]){for(const z of[a,b])gb.rb('trim',W,.4,F+1.12,z,.2,2.24,.1,.012);gb.rb('trim',W,.4,F+2.24,(a+b)/2,.22,.11,b-a+.24,.012)}
    // skirting and crown, broken at the two outside doors
    const run=(ax,at,a,b,s,top)=>{for(const[y,h,t]of top?[[H-.06,.07,.05],[H-.025,.05,.085]]:[[.075,.15,.02],[.157,.02,.014]]){const L=b-a,m=(a+b)/2;ax==='x'?gb.box('trim',W,m,F+y,at+s*t/2,L,h,t):gb.box('trim',W,at+s*t/2,F+y,m,t,h,L)}};
    for(const[z,s]of[[17.11,1],[26.89,-1]]){run('x',z,-8.88,-2.6,s);run('x',z,-1.4,.34,s);run('x',z,.46,4.88,s)}run('z',-8.89,17.1,26.9,1);run('z',4.89,17.1,26.9,-1);
    for(const[a,b]of[[17.1,19.64],[21.06,23.54],[24.66,26.9]]){run('z',.34,a,b,-1);run('z',.46,a,Math.min(b,b<22?b:26.9),1)}run('x',22.44,.46,4.88,-1);run('x',22.56,.46,4.88,1);
    for(const[z,s]of[[17.11,1],[26.89,-1]]){run('x',z,-8.88,.34,s,1);run('x',z,.46,4.88,s,1)}for(const[x,s]of[[-8.89,1],[4.89,-1],[.34,-1],[.46,1]])run('z',x,17.1,26.9,s,1);run('x',22.44,.46,4.88,-1,1);run('x',22.56,.46,4.88,1,1);
    // switches, sockets, thermostat, smoke alarm
    for(const[x,y,z,ax]of[[.33,1.2,19.45,'z'],[-1.1,1.2,17.14,'x'],[-1.1,1.2,26.86,'x'],[.47,1.2,24.85,'z'],[-3.05,.32,17.14,'x'],[.33,.32,22,'z']]){ax==='x'?gb.rb('plastic','#f6f5f0',x,F+y,z,.08,.12,.014,.004):gb.rb('plastic','#f6f5f0',x,F+y,z,.014,.12,.08,.004)}
    gb.cyl('plastic','#f6f5f0',.325,F+1.45,21.4,.045,.045,.02,24,0,0,PI/2);gb.cyl('plastic','#f6f5f0',-1.4,F+H-.045,23.2,.07,.08,.04,24);
    // corners look grounded: soft dark strips where floor meets wall
    for(const[x,z,w,d]of[[-8.8,22,.7,10],[4.8,22,.7,10],[-2,17.2,14,.6],[-2,26.8,14,.6],[.3,18.4,.5,2.6],[.3,22.3,.5,2.6]])shadow(x,z,w,d,.28,F+.012);
  }
  function book(x,y,z,n,dx,dz,lean){const C=['#8c3b2e','#2f4f6b','#c39a4e','#4b6448','#d9cfb8','#5d4560','#2c2f33','#a8623a','#7f9aa3'];let o=0;for(let k=0;k<n;k++){const t=.018+r()*.03,h=.19+r()*.075,c=C[Math.floor(r()*9)];gb.box('linen',c,x+dx*(o+t/2),y+h/2,z+dz*(o+t/2),dx?t:.15+r()*.02,h,dz?t:.15+r()*.02,lean&&k===n-1?dz*.2:0,0,lean&&k===n-1?-dx*.2:0);o+=t+.002}}
  function plant(x,z,s,n,pot='#d8d2c4',y=F){gb.lathe('paint',pot,x,y,z,[[0,0],[.11*s,0],[.15*s,.26*s],[.16*s,.27*s],[.145*s,.27*s],[.14*s,.23*s],[0,.23*s]]);gb.cyl('rubber','#3d2c20',x,y+.225*s,z,.138*s,.138*s,.01,20);
    for(let i=0;i<n;i++){const a=i*2.4+r()*.5,L=(.35+r()*.5)*s,up=.5+r()*.5,g=new THREE.PlaneGeometry(.13*s,.34*s,4,8).translate(0,.17*s,0),p=g.attributes.position;for(let k=0;k<p.count;k++){const v=p.getY(k)/(.34*s),w=Math.sin(Math.min(1,v*1.03+.02)*PI)**.7;p.setXYZ(k,p.getX(k)*w,p.getY(k),-Math.abs(p.getX(k))*.35-v*v*.09*s)}g.computeVertexNormals();
      const ex=x+Math.sin(a)*L*.45,ez=z+Math.cos(a)*L*.45,ey=y+.25*s+L*up;gb.tube('leafy','#5e7a3a',[[x,y+.22*s,z],[x+Math.sin(a)*L*.15,y+.25*s+L*up*.6,z+Math.cos(a)*L*.15],[ex,ey,ez]],.0045*s,8,5);gb.add('leafy',g,['#4f7a37','#5f8b41','#3f682f','#74984d'][i%4],mat4(ex,ey-.02,ez,.7+r()*.6,a,(r()-.5)*.5))}shadow(x,z,.6*s,.6*s,.5)}
  function frame(x,y,z,w,h,ry,draw,fc='#2c2723',mat=.05){at(x,z,ry,()=>{for(const s of[-1,1]){gb.box('wood',fc,s*(w/2+.012),0,.012,.028,h+.052,.03);gb.box('wood',fc,0,s*(h/2+.012),.012,w+.052,.028,.03)}gb.box('trim','#f4f1e8',0,0,.004,w,h,.008)},y);const k=canvasTex(384,Math.round(384*h/w),draw),m=flat(w-mat*2,h-mat*2,k,{roughness:.55});add(m,x+Math.sin(ry)*.0095,y,z+Math.cos(ry)*.0095,ry)}
  function lamp(x,y,z,s=1,c='#c98f5a'){gb.lathe('paint',c,x,y,z,[[0,0],[.07*s,0],[.075*s,.015*s],[.03*s,.03*s],[.065*s,.1*s],[.075*s,.16*s],[.05*s,.23*s],[.015*s,.27*s],[.012*s,.33*s],[0,.33*s]]);gb.lathe('shade','#fff4de',x,y,z,[[.15*s,.29*s],[.105*s,.5*s]],32)}

  function living(){
    // rug
    at(-4.6,20.4,0,()=>{gb.add('rug',new THREE.PlaneGeometry(3.3,2.25).rotateX(-PI/2),'#fff',mat4(0,.018,0));for(const s of[-1,1])for(let i=0;i<55;i++)gb.box('linen','#e4d9bd',s*1.685,.012,-1.1+i*.0407,.07,.006,.012,0,(r()-.5)*.5)});
    // three-seat sofa facing the TV
    at(-4.6,21.75,PI,()=>{const c='#6d7f78',c2='#76897f';gb.rb('linen',c,0,.24,-.02,2.2,.22,.86,.05);gb.rb('linen',c,0,.5,-.36,2.2,.56,.2,.09,-.08);
      for(const s of[-1,1]){gb.rb('linen',c,s*1.1,.34,.0,.2,.5,.92,.085);for(const z of[-.34,.34])gb.cyl('wood','#b99a74',s*1.02,.065,z,.026,.018,.13,12)}
      for(let i=-1;i<2;i++){gb.pil('linen',c2,i*.665,.42,.07,.67,.2,.74,0,0,0);gb.pil('linen',c2,i*.665,.68,-.2,.66,.2,.5,PI/2-.2,0,0)}
      gb.pil('linen','#c8893c',-.8,.7,.02,.46,.17,.46,PI/2-.42,.25,.12);gb.pil('linen','#e6dcc6',.74,.69,.0,.44,.16,.44,PI/2-.38,-.2,-.08);gb.pil('linen','#8d4a38',.4,.66,.1,.38,.14,.32,PI/2-.55,.1,.1);
      // throw blanket over the arm
      for(let i=0;i<11;i++){const z=-.17+i*.036;gb.box('linen',i%3?'#d9c7a4':'#a7583f',1.1,.602,z,.24,.012,.036);gb.box('linen',i%3?'#d9c7a4':'#a7583f',1.213,.42,z,.012,.36+Math.sin(i*2)*.012,.036);gb.box('linen',i%3?'#d9c7a4':'#a7583f',.985,.53,z,.012,.13,.036)}});
    solid([-4.6,F+.4,21.8,2.4,.8,.95]);shadow(-4.6,21.75,2.9,1.45,.75);
    // armchair
    at(-7.35,20.1,1.95,()=>{const c='#a85f3d';gb.rb('linen',c,0,.27,0,.78,.2,.74,.06);gb.pil('linen','#b66b47',0,.43,.05,.62,.19,.66);gb.rb('linen',c,0,.66,-.32,.76,.74,.17,.08,-.18);gb.pil('linen','#b66b47',0,.7,-.2,.58,.18,.56,PI/2-.2);for(const s of[-1,1]){gb.rb('linen',c,s*.37,.46,.02,.13,.32,.72,.06);for(const z of[-.28,.28])gb.cyl('wood','#6e4b2e',s*.3,.085,z,.022,.014,.17,10,z*.4,0,s*-.15)}gb.pil('linen','#e6dcc6',.05,.68,-.06,.4,.14,.36,PI/2-.35,.1,.15)});
    solid([-7.35,F+.4,20.1,.8,.8,.8]);shadow(-7.35,20.1,1.3,1.3,.7);
    // coffee table with life on it
    at(-4.6,20.15,0,()=>{gb.rb('wood','#ecd6b4',0,.41,0,1.2,.045,.62,.018);gb.rb('wood','#e2c8a4',0,.15,0,1.02,.02,.48,.008);for(const x of[-.52,.52])for(const z of[-.24,.24])gb.cyl('wood','#d3b78f',x,.2,z,.022,.015,.4,12);
      gb.box('linen','#31506b',-.36,.449,.05,.24,.028,.31,0,.2);gb.box('linen','#d8c9a8',-.35,.474,.05,.21,.022,.28,0,.08);gb.cyl('paint','#e7e3d8',-.34,.53,.05,.038,.034,.09,22);gb.rb('plastic','#222528',.12,.442,.14,.045,.018,.17,.007,0,.5);gb.lathe('paint','#7f97a0',.36,.433,-.02,[[0,0],[.06,0],[.13,.06],[.125,.065],[.055,.012],[0,.012]]);for(let i=0;i<5;i++)gb.sph('paint',['#b5402c','#d9a23b','#7c9a3d'][i%3],.36+Math.cos(i*1.3)*.055,.475,-.02+Math.sin(i*1.3)*.055,.036,1,.92,1);for(let i=0;i<2;i++)gb.box('trim',['#efe9da','#d4c6b2'][i],.02+i*.03,.437+i*.006,-.16,.21,.005,.28,0,-.2+i*.35);for(let i=0;i<6;i++)gb.box('linen',['#8c3b2e','#c9a55a','#476349'][i%3],-.3+i*.045,.24,0,.035,.16,.22)});
    solid([-4.6,F+.22,20.15,1.2,.44,.62]);shadow(-4.6,20.15,1.6,1,.6,F+.024);
    // TV wall between the window and the front door
    at(-4.1,17.38,0,()=>{gb.rb('wood','#e2c9a5',0,.3,0,1.7,.4,.42,.012);for(let i=0;i<3;i++){gb.rb('wood','#ecd8b8',-.555+i*.555,.3,.212,.53,.35,.02,.008);gb.rb('chrome','#c7a35c',-.555+i*.555,.43,.228,.12,.012,.012,.004)}for(const x of[-.75,.75])for(const z of[-.14,.14])gb.cyl('wood','#6e4b2e',x,.05,z,.02,.014,.1,10);
      gb.rb('plastic','#101214',0,.98,-.02,1.34,.77,.035,.01);gb.rb('plastic','#1c1f22',0,.53,0,.5,.02,.22,.006);gb.box('plastic','#1c1f22',0,.57,-.02,.1,.08,.03);gb.rb('plastic','#24282b',.42,.535,.06,.3,.045,.2,.01);gb.rb('plastic','#1c1f22',0,.54,.12,.72,.055,.08,.02);
      gb.rb('plastic','#2b2f33',.45,.572,.1,.13,.03,.08,.014,0,.4);gb.lathe('paint','#c9b79c',-.7,.5,.02,[[0,0],[.04,0],[.06,.08],[.03,.17],[.038,.2],[.032,.2],[.0,.16]]);for(let i=0;i<7;i++)gb.tube('wood','#c9a86c',[[-.7,.65,.02],[-.7+Math.sin(i*.9)*.04,.85,.02+Math.cos(i*.9)*.04],[-.7+Math.sin(i*.9)*.12,1.02+i%3*.05,.02+Math.cos(i*.9)*.1]],.0028,8,5)});
    solid([-4.1,F+.7,17.38,1.7,1.4,.44]);shadow(-4.1,17.45,2.1,.9,.6);
    add(flat(1.29,.71,canvasTex(640,352,tv),{emissive:'#ffffff',emissiveIntensity:.55,emissiveMap:null,roughness:.2}),-4.1,F+.98,17.38);
    {const m=scene.children.at(-1).material;m.emissiveMap=m.map;m.color.set('#222')}
    // side table, lamps, shelf, plants
    at(-6.15,21.85,0,()=>{gb.cyl('wood','#e6cda8',0,.52,0,.24,.24,.03,30);gb.cyl('wood','#d3b78f',0,.26,0,.025,.03,.5,14);gb.cyl('wood','#d3b78f',0,.02,0,.15,.17,.03,26)});lamp(-6.15,F+.535,21.85,1,'#4f6f74');solid([-6.15,F+.4,21.85,.45,.8,.45]);shadow(-6.15,21.85,.8,.8,.5);
    gb.cyl('paint','#2a2d30',-8.45,F+.015,17.65,.15,.16,.03,28);gb.cyl('paint','#2a2d30',-8.45,F+.8,17.65,.011,.011,1.56,12);gb.lathe('shade','#fff1d6',-8.45,F,17.65,[[.23,1.42],[.16,1.72]],34);shadow(-8.45,17.65,.6,.6,.5);solid([-8.45,F+.8,17.65,.3,1.6,.3]);
    at(-8.68,21.9,PI/2,()=>{for(const x of[-.68,.68])gb.box('wood','#e8d1ae',x,.42,0,.03,.84,.32);for(const y of[.03,.42,.83])gb.box('wood','#ecd8b8',0,y,0,1.39,.028,.32);gb.box('wood','#d8bd97',0,.42,-.15,1.36,.82,.01);book(-.64,.045,.0,11,1,0,1);book(.05,.045,.0,13,1,0);book(-.6,.435,.0,9,1,0,1);gb.rb('paint','#bfae92',.18,.52,0,.26,.18,.22,.02);gb.sph('paint','#7f97a0',.5,.53,0,.085)});
    solid([-8.68,F+.42,21.9,.34,.84,1.4]);shadow(-8.6,21.9,.8,1.8,.5);
    plant(-8.68,22.3,.62,9,'#c0673f',F+.845);gb.lathe('paint','#e8e2d4',-8.68,F+.845,21.45,[[0,0],[.045,0],[.06,.07],[.02,.15],[.028,.18],[.022,.18],[0,.12]]);frameStand(-8.66,F+.845,21.8);
    plant(-8.35,18.75,1.25,17,'#e3ddcf');
    frame(-8.865,F+1.72,21.9,1,.68,PI/2,(k,w,h)=>{const g=k.createLinearGradient(0,0,0,h);g.addColorStop(0,'#e8c79a');g.addColorStop(.55,'#d9a27c');k.fillStyle=g;k.fillRect(0,0,w,h);['#8c8f98','#5f7178','#3f5753','#2b3f3a'].forEach((c,i)=>{k.fillStyle=c;k.beginPath();k.moveTo(0,h);for(let x=0;x<=w;x+=6)k.lineTo(x,h*(.45+i*.13)+Math.sin(x*.021+i*2)*22+Math.sin(x*.05+i)*9);k.lineTo(w,h);k.fill()});k.fillStyle='#f6e6c4';k.beginPath();k.arc(w*.68,h*.3,22,0,7);k.fill()});
    // hanging lamp
    gb.cyl('trim',W,-4.6,F+H-.05,21.0,.06,.06,.03,20);gb.cyl('rubber','#33302b',-4.6,F+H-.22,21,.004,.004,.34,6);gb.lathe('shade','#fff4de',-4.6,F+H-.62,21,[[.29,0],[.3,.02],[.24,.2],[.05,.25]],38);
  }
  function frameStand(x,y,z){gb.rb('wood','#5a4330',x,y+.09,z,.015,.18,.14,.004,0,0,-.15);gb.box('trim','#cfd9d2',x+.011,y+.092,z,.004,.14,.1,0,0,-.15)}
  function kitchen(){
    const y=F,X0=-8.86,X1=-3.92,cz=26.55,door=(x,w,yy,h,c='#8fa39a')=>{gb.rb('trim',c,x,yy,26.235,w-.012,h-.012,.022,.004);gb.box('trim','#839890',x,yy,26.2225,w-.13,h-.13,.004);gb.rb('trim',c,x,yy,26.221,w-.16,h-.16,.012,.006);};
    // base units
    gb.box('trim','#8fa39a',(X0+X1)/2,y+.49,cz+.0,X1-X0,.78,.6);gb.box('rubber','#2a2d2e',(X0+X1)/2,y+.05,cz+.04,X1-X0,.1,.52);solid([(X0+X1)/2,y+.46,cz,X1-X0,.92,.64]);shadow((X0+X1)/2,26.2,X1-X0+.4,.9,.6);
    gb.rb('stone','#fff',(X0-5.41)/2,y+.905,cz-.015,-5.41-X0,.04,.66,.008);gb.rb('stone','#fff',(-4.79+X1)/2,y+.905,cz-.015,X1+4.79,.04,.66,.008);
    for(let i=0;i<4;i++){const w=.8625,x=X0+w*(i+.5);if(i===1){for(let k=0;k<3;k++){door(x,w,y+.24+k*.255,.25);knob(x,y+.24+k*.255)}}else{door(x-w/4,w/2,y+.49,.76);door(x+w/4,w/2,y+.49,.76);knob(x-.05,y+.78);knob(x+.05,y+.78)}}door(-4.355,.85,y+.49,.76);knob(-4.7,y+.78);
    function knob(x,yy){gb.sph('chrome','#d2ab5e',x,yy,26.205,.014);gb.cyl('chrome','#d2ab5e',x,yy,26.215,.005,.005,.02,8,PI/2)}
    // splashback either side of and below the window
    const tile=(x0,x1,y0,y1)=>gb.box('tile','#fff',(x0+x1)/2,(y0+y1)/2,26.878,x1-x0,y1-y0,.012,0,0,0,'n');tile(X0,-7.2,y+.92,y+1.5);tile(-5.6,X1,y+.92,y+1.62);
    // wall units
    for(const[a,b]of[[X0,-7.3],[-4.72,-3.92]]){gb.box('trim','#e9e6dc',(a+b)/2,y+1.86,26.72,b-a,.72,.33);const n=Math.round((b-a)/.42);for(let i=0;i<n;i++){const w=(b-a)/n,x=a+w*(i+.5);gb.rb('trim','#eeebe2',x,y+1.86,26.548,w-.01,.71,.02,.004);gb.rb('trim','#f1eee6',x,y+1.86,26.535,w-.13,.57,.012,.005);gb.sph('chrome','#d2ab5e',x+(i%2?-1:1)*(w/2-.045),y+1.57,26.52,.012)}gb.box('trim','#dcd8cc',(a+b)/2,y+2.24,26.71,b-a+.04,.05,.37);shadow((a+b)/2,26.6,b-a,.4,.35,y+.928)}
    // cooker + hood
    at(-5.1,cz-.02,PI,()=>{gb.rb('metal','#d9dcde',0,.45,0,.6,.86,.62,.008);gb.box('plastic','#15181a',0,.4,.313,.46,.34,.008);gb.box('metal','#c6cacc',0,.4,.31,.53,.46,.008);gb.cyl('chrome','#ddd',0,.68,.345,.011,.011,.46,12,0,0,PI/2);for(let i=0;i<5;i++)gb.cyl('plastic','#1d2022',-.22+i*.11,.8,.325,.019,.019,.026,18,PI/2);gb.rb('plastic','#15181a',0,.905,0,.6,.03,.62,.006);for(const[x,z]of[[-.15,-.14],[.15,-.14],[-.15,.14],[.15,.14]]){gb.tor('rubber','#2b2e30',x,.93,z,.085,.007,PI/2);gb.cyl('metal','#77797a',x,.925,z,.03,.035,.012,18);for(let k=0;k<4;k++)gb.box('rubber','#26282a',x+Math.cos(k*PI/2)*.06,.933,z+Math.sin(k*PI/2)*.06,.07,.01,.012,0,-k*PI/2)}
      gb.lathe('paint','#b5432e',-.15,.94,-.14,[[0,0],[.095,0],[.105,.02],[.105,.11],[.099,.11],[.099,.02],[0,.015]],30);gb.lathe('paint','#b5432e',-.15,1.05,-.14,[[.108,0],[.09,.02],[0,.032]],30);gb.sph('chrome','#d2ab5e',-.15,1.09,-.14,.014);for(const s of[-1,1])gb.tor('paint','#b5432e',-.15+s*.112,1.02,-.14,.02,.006,PI/2);gb.cyl('rubber','#26282a',.15,.95,.14,.1,.085,.03,26);gb.rb('rubber','#26282a',.15,.958,.31,.022,.014,.18,.005);
      gb.rb('linen','#c9563d',.1,.58,.36,.2,.24,.012,.005);gb.rb('metal','#d3d7d9',0,1.62,-.06,.6,.1,.46,.012);gb.rb('metal','#c9cdd0',0,2.05,-.17,.28,.8,.24,.01)});
    // sink under the window
    gb.rb('metal','#aeb4b8',-6.4,y+.918,26.5,.62,.012,.44,.004);gb.box('metal','#5d6468',-6.4,y+.9245,26.5,.52,.002,.35);gb.tube('chrome','#dfe3e6',[[-6.4,y+.92,26.76],[-6.4,y+1.16,26.76],[-6.4,y+1.25,26.69],[-6.4,y+1.23,26.58],[-6.4,y+1.18,26.57]],.011,24,10);gb.rb('chrome','#dfe3e6',-6.29,y+.95,26.76,.02,.06,.02,.006);gb.lathe('plastic','#7fae6a',-6.02,y+.925,26.74,[[0,0],[.028,0],[.03,.1],[.012,.13],[.012,.15],[0,.15]]);
    // dish rack
    for(let i=0;i<7;i++)gb.cyl('chrome','#ccd',-6.95+i*.035,y+.97,26.5,.002,.002,.09,5);gb.rb('plastic','#4a4f52',-6.85,y+.932,26.5,.34,.012,.3,.004);for(let i=0;i<4;i++)gb.cyl('paint',['#eceae2','#b9cdd2'][i%2],-6.94+i*.045,y+1.03,26.5,.1,.1,.01,28,0,0,PI/2-.12);
    // worktop things
    gb.lathe('chrome','#d9dde0',-8.45,y+.925,26.55,[[0,0],[.085,0],[.088,.02],[.07,.15],[.04,.185],[0,.19]],28);gb.sph('plastic','#1d2022',-8.45,y+1.125,26.55,.014);gb.tube('plastic','#1d2022',[[-8.45,y+1.09,26.5],[-8.45,y+1.13,26.42],[-8.45,y+1.05,26.41],[-8.45,y+.97,26.45]],.009,14,8);
    at(-8.0,26.58,PI,()=>{gb.rb('metal','#d6dadd',0,.1,0,.28,.18,.17,.035);for(const z of[-.03,.03])gb.box('rubber','#1c1e20',0,.191,z,.19,.002,.022);gb.box('wood','#d2a263',0,.2,.03,.12,.05,.012);gb.rb('plastic','#1c1e20',.143,.13,0,.012,.02,.04,.004)},y+.925);
    gb.rb('wood','#c49457',-7.55,y+.935,26.45,.36,.022,.25,.008,0,.1);gb.sph('paint','#c23b2a',-7.62,y+.985,26.44,.037,1,.88,1);gb.sph('paint','#c23b2a',-7.53,y+.98,26.5,.034,1,.88,1);gb.box('metal','#dcdfe2',-7.45,y+.95,26.4,.018,.003,.18,0,.5);gb.rb('wood','#3b2a1e',-7.41,y+.953,26.52,.022,.014,.1,.005,0,.5);
    gb.rb('wood','#8a5f3a',-4.62,y+1.03,26.72,.11,.21,.14,.01,.2);for(let i=0;i<5;i++)gb.rb('plastic','#1c1e20',-4.655+(i%3)*.034,y+1.17-(i>2?.03:0),26.68+(i>2?.045:0),.016,.075,.022,.006,.2);
    for(let i=0;i<3;i++){gb.cyl('paint','#e8e2d2',-4.42+i*.13,y+1.0-i*.012,26.7,.05,.05,.15-i*.024,26);gb.cyl('wood','#e2c8a4',-4.42+i*.13,y+1.085-i*.024,26.7,.052,.052,.018,26)}
    gb.lathe('paint','#d9cbb0',-4.86+.02,y+.925,26.75,[[0,0],[.05,0],[.055,.13],[.05,.13],[0,.02]]);for(let i=0;i<5;i++)gb.cyl('wood',['#c49457','#8a5f3a'][i%2],-4.84+Math.sin(i*1.3)*.02,y+1.1,26.75+Math.cos(i*1.3)*.02,.006,.008,.26,8,Math.cos(i*1.3)*.13,0,-Math.sin(i*1.3)*.13);
    plant(-5.78,26.79,.42,8,'#e3ddcf',y+1.36-.02);
    // microwave under nothing, fridge by the back door
    at(-3.42,26.5,PI,()=>{gb.rb('paint','#eceae4',0,.92,0,.74,1.8,.66,.03);gb.rb('paint','#f3f1ec',0,.62,.345,.73,1.16,.05,.02);gb.rb('paint','#f3f1ec',0,1.52,.345,.73,.58,.05,.02);gb.rb('chrome','#c9cdd0',-.3,.95,.39,.022,.4,.025,.008);gb.rb('chrome','#c9cdd0',-.3,1.42,.39,.022,.26,.025,.008);
      for(const[x,yy,c,w,h,a]of[[.12,1.55,'#f2ecc0',.11,.11,.08],[.2,1.38,'#c9dfe8',.12,.09,-.1],[.05,1.05,'#ffffff',.16,.21,.05],[-.05,1.62,'#e8a9a0',.09,.09,-.15],[.22,1.0,'#dfe8c9',.1,.13,.1]]){gb.box('trim',c,x,yy,.3715,w,h,.002,0,0,a);gb.sph('paint',['#c2372b','#27548a','#e9b92f'][Math.floor((x+1)*9)%3],x,yy+h*.36,.375,.011,1,1,.5)}gb.rb('fabric','#b99468',.1,1.93,-.05,.4,.2,.34,.01);gb.rb('linen','#4b6448',-.24,1.86,.02,.16,.07,.2,.02)});
    solid([-3.42,F+.95,26.5,.76,1.9,.7]);shadow(-3.42,26.3,1.1,1,.6);
    // bin, mat, towel
    gb.lathe('metal','#d3d6d8',-2.88+.0,F,25.95-.0,[[0,0],[.13,0],[.14,.5],[.12,.54],[0,.55]],28);solid([-2.88,F+.27,25.95,.28,.54,.28]);shadow(-2.88,25.95,.5,.5,.5);gb.rb('linen','#b7a48a',-6.4,F+.018,25.85,1,.014,.55,.006);
  }
  function dining(){
    const X=-6.3,Z=24.25;at(X,Z,0,()=>{gb.cyl('wood','#ead3af',0,.745,0,.6,.59,.035,44);gb.lathe('wood','#d3b78f',0,0,0,[[0,0],[.3,0],[.3,.03],[.07,.07],[.045,.3],[.065,.5],[.05,.66],[.16,.73],[0,.73]],30);gb.cyl('linen','#a7583f',0,.764,0,.19,.19,.004,30);gb.lathe('paint','#6f8f97',0,.766,0,[[0,0],[.045,0],[.07,.07],[.055,.15],[.03,.2],[.04,.22],[.034,.22],[0,.16]],26);
      for(let i=0;i<9;i++){const a=i*2.4,h=1.12+(i%4)*.045,q=.05+(i%3)*.045,x=Math.sin(a)*q,z=Math.cos(a)*q;gb.tube('leafy','#5e7a3a',[[0,.95,0],[x*.5,1.05,z*.5],[x,h,z]],.003,8,5);for(let k=0;k<7;k++)gb.sph('trim',['#f3e2a0','#f4efe4','#d98a5a'][i%3],x+Math.sin(k*.9)*.022,h,z+Math.cos(k*.9)*.022,.014,1,.5,1,8);gb.sph('trim','#8a5a24',x,h+.006,z,.011,1,1,1,8)}
      gb.cyl('paint','#eceae2',.36,.768,.12,.12,.09,.012,30);gb.rb('metal','#dfe3e6',.36,.777,.12,.014,.004,.18,.002,0,.6);gb.box('trim','#eae6da',-.34,.764,.1,.22,.003,.3,0,.5)});
    solid([X,F+.4,Z,.8,.8,.8]);shadow(X,Z,1.9,1.9,.55);
    [[0,.86],[PI/2,.84],[PI,.8],[-PI/2,.86]].forEach(([a,d],i)=>{const x=X+Math.sin(a)*d,z=Z+Math.cos(a)*d;at(x,z,a+PI+(i===1?.3:0),()=>{gb.rb('wood','#e2c8a4',0,.455,0,.43,.035,.42,.015);gb.pil('linen','#8a9b8f',0,.485,0,.4,.05,.39);for(const sx of[-.18,.18]){gb.cyl('wood','#d3b78f',sx,.22,.17,.018,.013,.45,10,-.06);gb.cyl('wood','#d3b78f',sx,.47,-.2,.017,.014,.95,10,-.09)}for(let k=0;k<3;k++)gb.rb('wood','#e2c8a4',0,.62+k*.12,-.215-k*.012,.36,.06,.016,.007,-.09)});solid([x,F+.45,z,.36,.9,.36]);shadow(x,z,.6,.6,.4)});
    gb.cyl('rubber','#33302b',X,F+H-.42,Z,.004,.004,.84,6);gb.lathe('paint','#3d5a50',X,F+1.78,Z,[[.24,0],[.235,.02],[.13,.17],[.045,.26],[.03,.3],[0,.3]],38);gb.lathe('shade','#fff4de',X,F+1.785,Z,[[.225,.0],[.13,.15],[0,.2]],30);gb.sph('glow','#fff',X,F+1.83,Z,.045);
  }
  function hall(){
    // coat hooks, shoes, mat, console and mirror by the front door
    gb.rb('linen','#8d7b5f',-2,F+.02,17.75,.95,.02,.55,.008);for(let i=0;i<9;i++)gb.box('linen','#5f5341',-2.36+i*.09,F+.031,17.75,.02,.002,.42);
    at(.32,18.35,-PI/2,()=>{gb.rb('wood','#e2c8a4',0,.78,.17,1.15,.035,.32,.01);gb.rb('wood','#ead3b0',0,.69,.17,1.05,.13,.28,.006);for(const s of[-1,1])gb.sph('chrome','#d2ab5e',s*.26,.69,.32,.014);for(const x of[-.5,.5])for(const z of[.05,.29])gb.cyl('wood','#d3b78f',x,.33,z,.018,.013,.66,10);gb.rb('wood','#e2c8a4',0,.18,.17,1,.02,.26,.006);
      for(let i=0;i<3;i++)for(const s of[-1,1]){const c=['#3a2f28','#c9c5ba','#8c3b2e'][i],x=-.34+i*.32+s*.055;gb.rb('rubber','#e8e5dc',x,.2,.17,.085,.022,.27,.01);gb.sph('fabric',c,x,.235,.215,.045,.95,.75,1.9);gb.rb('fabric',c,x,.255,.1,.075,.09,.1,.025)}
      gb.lathe('paint','#6f8f97',-.38,.797,.17,[[0,0],[.05,0],[.1,.05],[.095,.052],[.045,.01],[0,.01]]);gb.tor('chrome','#ccc',-.38,.82,.17,.022,.003,1.3);gb.rb('chrome','#d2ab5e',-.36,.822,.2,.012,.003,.05,.001,0,.6);gb.box('trim','#efe9da',.05,.8,.16,.22,.004,.12,0,.2);gb.box('trim','#d9d1be',.06,.805,.17,.21,.004,.11,0,-.1);
      gb.tor('wood','#d3b78f',0,1.55,.02,.31,.018,0,0,0,6.2832,44);gb.cyl('chrome','#cfd8dc',0,1.55,.012,.3,.3,.008,44,PI/2)});
    lamp(.15,F+.797,18.75,.85,'#c98f5a');solid([.16,F+.4,18.35,.36,.8,1.15]);shadow(.12,18.35,.7,1.5,.5);
    at(-.55,17.15,0,()=>{gb.rb('wood','#e2c8a4',0,1.68,.01,1.0,.09,.022,.006);for(let i=0;i<4;i++)gb.tube('chrome','#d2ab5e',[[-.36+i*.24,1.69,.02],[-.36+i*.24,1.66,.07],[-.36+i*.24,1.7,.085]],.006,10,8);
      const coat=(x,c,L,w)=>{gb.pil('fabric',c,x,1.62-L/2,.075,w,L,.13);for(const s of[-1,1])gb.add('fabric',new THREE.CapsuleGeometry(.04,L*.55,6,12),c,mat4(x+s*w*.47,1.42-L*.27,.075,0,0,s*.1))};coat(-.36,'#3f5a4a',.86,.32);coat(.12,'#c9a13f',.72,.3);gb.tube('linen','#a7583f',[[.36,1.7,.05],[.31,1.4,.08],[.33,1.0,.06]],.028,12,8);gb.tube('linen','#a7583f',[[.36,1.7,.06],[.41,1.42,.1],[.4,1.12,.08]],.028,12,8)});
    // umbrella stand
    frame(.332,F+1.6,22.35,.52,.68,-PI/2,(k,w,h)=>{k.fillStyle='#efe6d2';k.fillRect(0,0,w,h);k.fillStyle='#c2583c';k.beginPath();k.arc(w*.42,h*.36,w*.24,0,7);k.fill();k.fillStyle='#2f4f55';k.beginPath();k.arc(w*.62,h*.62,w*.26,0,PI);k.fill();k.fillStyle='#d9a441';k.fillRect(w*.2,h*.6,w*.16,h*.24)});
    frame(.332,F+1.62,22.98,.34,.44,-PI/2,(k,w,h)=>{k.fillStyle='#e6e9e4';k.fillRect(0,0,w,h);k.strokeStyle='#3b5a48';k.lineWidth=7;k.beginPath();k.moveTo(w/2,h*.9);k.quadraticCurveTo(w*.45,h*.5,w*.55,h*.14);k.stroke();k.fillStyle='#5d8060';for(let i=0;i<7;i++)for(const s of[-1,1]){k.save();k.translate(w*.5,h*(.8-i*.095));k.rotate(s*.9);k.beginPath();k.ellipse(0,-w*.13,w*.05,w*.13,0,0,7);k.fill();k.restore()}});
  }
  function office(){
    const dx=2.9,dz=21.95;
    // desk
    at(dx,dz,PI,()=>{gb.rb('wood','#e6cda8',0,.735,0,1.9,.04,.8,.012);for(const s of[-1,1]){for(const z of[-.33,.33])gb.rb('paint','#3a3f43',s*.86,.36,z,.045,.71,.045,.006);gb.rb('paint','#3a3f43',s*.86,.03,0,.045,.045,.7,.006)}gb.rb('paint','#e4e1d8',.62,.38,-.02,.4,.56,.62,.012);for(let i=0;i<3;i++){gb.rb('paint','#eceae2',.62,.2+i*.18,.295,.38,.17,.02,.006);gb.rb('chrome','#c9cdd0',.62,.24+i*.18,.31,.12,.012,.014,.004)}
      gb.rb('plastic','#1b1e20',0,1.17,-.18,.88,.53,.035,.01);gb.box('paint','#8b9196',0,.9,-.23,.06,.26,.04);gb.rb('paint','#8b9196',0,.763,-.2,.26,.014,.2,.006);gb.rb('plastic','#1b1e20',-.72,1.08,-.1,.56,.35,.03,.01,0,.42);gb.rb('paint','#8b9196',-.74,.763,-.14,.2,.014,.16,.006);gb.box('paint','#8b9196',-.74,.85,-.15,.045,.18,.03);
      gb.rb('linen','#4a5358',.05,.758,.16,.82,.005,.34,.002);gb.rb('plastic','#33383c',-.02,.768,.17,.44,.02,.15,.007);for(let q=0;q<4;q++)for(let k=0;k<13;k++)gb.rb('plastic',q===3&&k>3&&k<9?'#d7d9da':(k===0&&q===0)?'#c2583c':'#d7d9da',-.222+k*.0337,.781,.115+q*.034,.028,.01,.027,.004,0,0,0,1);gb.sph('plastic','#33383c',.33,.768,.17,.032,.95,.6,1.55);
      gb.box('trim','#f2ecc0',-.44,.757,.24,.09,.003,.09,0,.3);gb.box('trim','#f0b9b9',-.36,.757,.3,.09,.003,.09,0,-.2);gb.box('trim','#f4f3ee',.62,.758,.1,.21,.006,.29,0,.12);gb.cyl('paint','#c2583c',.6,.767,.08,.004,.004,.14,8,PI/2,.7);gb.lathe('paint','#4b6448',.82,.755,-.22,[[0,0],[.035,0],[.037,.1],[.032,.1],[0,.02]]);for(let i=0;i<5;i++)gb.cyl('paint',['#e9b92f','#27548a','#c2372b'][i%3],.82+Math.sin(i*1.3)*.015,.86,-.22+Math.cos(i*1.3)*.015,.0035,.0035,.15,6,Math.cos(i)*.15,0,Math.sin(i)*.15)});
    // angle lamp + headphones
    at(dx,dz,PI,()=>{gb.cyl('paint','#c98f3a',.44,.77,-.26,.07,.075,.02,26);gb.tube('paint','#c98f3a',[[.44,.78,-.26],[.5,1.0,-.3],[.52,1.12,-.3]],.007,14,8);gb.tube('paint','#c98f3a',[[.52,1.12,-.3],[.42,1.25,-.2],[.36,1.29,-.12]],.007,12,8);gb.add('paint',new THREE.ConeGeometry(.075,.11,26,1,true),'#c98f3a',mat4(.33,1.27,-.08,.5,0,.4));gb.sph('glow','#fff',.33,1.245,-.075,.025);gb.tor('plastic','#24282b',-.3,.775,-.26,.075,.009,1.45);for(const s of[-1,1])gb.sph('fabric','#24282b',-.3+s*.075,.785,-.24,.034,.6,1,1)});
    solid([dx,F+.38,dz,1.9,.76,.8]);solid([dx,F+1.15,dz+.2,1.5,.6,.15]);shadow(dx,dz,2.3,1.2,.65);
    const scr=new THREE.Mesh(new THREE.PlaneGeometry(.84,.485),new THREE.MeshBasicMaterial({map:screenTex(),toneMapped:false}));add(scr,dx,F+1.17,dz+.161,PI);
    const s2=new THREE.Mesh(new THREE.PlaneGeometry(.53,.32),new THREE.MeshBasicMaterial({map:canvasTex(320,192,sheetTex),toneMapped:false}));add(s2,dx+.72-Math.sin(.42)*.017,F+1.08,dz+.1-Math.cos(.42)*.017,PI+.42);
    computer={pos:new THREE.Vector3(l.x+dx,F+1.17,dz)};
    // chair
    at(2.75,20.95,.5,()=>{gb.pil('linen','#3f4c52',0,.49,0,.5,.13,.5);gb.rb('plastic','#25292c',0,.42,0,.42,.04,.42,.015);gb.tube('plastic','#25292c',[[0,.42,-.16],[0,.45,-.29],[0,.7,-.29]],.02,14,8);gb.pil('linen','#3f4c52',0,.88,-.25,.46,.12,.62,PI/2-.1);for(const s of[-1,1]){gb.tube('plastic','#25292c',[[s*.2,.42,0],[s*.29,.46,0],[s*.29,.66,0]],.014,12,8);gb.rb('plastic','#25292c',s*.29,.68,.02,.06,.03,.26,.014)}gb.cyl('chrome','#cfd3d6',0,.27,0,.024,.024,.28,16);for(let i=0;i<5;i++){const a=i*1.2566;gb.rb('plastic','#25292c',Math.sin(a)*.15,.105,Math.cos(a)*.15,.045,.035,.3,.012,.1,a);gb.tor('rubber','#1c1e20',Math.sin(a)*.29,.035,Math.cos(a)*.29,.022,.013,0,a+PI/2)}});shadow(2.75,20.95,.95,.95,.55);
    // bookcase, facing into the room from the window wall
    at(4.66,18.05,-PI/2,()=>{for(const x of[-.62,.62])gb.box('wood','#e8d1ae',x,1,0,.03,2,.32);gb.box('wood','#d8bd97',0,1,-.15,1.24,2,.01);for(let s=0;s<6;s++)gb.box('wood','#ecd8b8',0,.03+s*.386,0,1.24,.026,.32);book(-.59,.045,.02,12,1,0,1);book(.12,.045,.02,14,1,0);book(-.59,.43,.02,19,1,0,1);gb.rb('paint','#b7a48a',.42,.53,.02,.28,.19,.24,.02);gb.rb('paint','#9db0a8',-.42,.915,.02,.3,.18,.24,.02);book(-.18,.817,.02,20,1,0);book(-.59,1.2,.02,15,1,0,1);gb.lathe('paint','#c0673f',.42,1.2,.02,[[0,0],[.05,0],[.07,.09],[.03,.18],[.04,.2],[0,.16]]);for(let i=0;i<4;i++)gb.box('linen',['#31506b','#a8623a','#d9cfb8','#4b6448'][i],-.38,1.6+i*.03,.02,.24-i*.02,.028,.18,0,i*.12);gb.lathe('chrome','#d2ab5e',.0,1.588,.02,[[0,0],[.05,0],[.012,.03],[.012,.07],[.05,.12],[.055,.19],[.05,.19],[0,.1]]);gb.box('trim','#2a2320',.38,1.68,-.04,.2,.18,.012,-.15);gb.box('trim','#dfe6e0',.38,1.68,-.032,.16,.14,.012,-.15)});
    solid([4.66,F+1,18.05,.36,2,1.28]);shadow(4.55,18.05,.8,1.6,.6);
    // printer on a filing cabinet, archive boxes, bin with bad ideas
    at(.78,21.95,PI/2,()=>{gb.rb('paint','#8c979b',0,.35,0,.44,.7,.52,.01);for(let i=0;i<2;i++){gb.rb('paint','#98a3a7',0,.19+i*.33,.262,.41,.31,.02,.006);gb.rb('chrome','#d2d6d9',0,.27+i*.33,.28,.13,.015,.02,.005);gb.box('trim','#f0eee6',0,.22+i*.33,.274,.09,.04,.002)}gb.rb('plastic','#e2e0da',0,.81,0,.42,.2,.36,.03);gb.box('rubber','#24282a',0,.78,.182,.3,.05,.01);gb.box('trim','#fbfaf6',0,.765,.24,.21,.004,.18,.12);gb.box('trim','#fbfaf6',0,.95,-.13,.21,.18,.004,-.3)});solid([.78,F+.45,21.95,.52,.9,.46]);shadow(.8,21.95,.85,.8,.6);
    at(.85,17.6,.12,()=>{for(let i=0;i<3;i++){const w=i===2?.36:.42;gb.rb('fabric','#c6a67a',i*.02,.14+i*.265,0,w,.25,.32,.006,0,i*.14);gb.rb('fabric','#cfb087',i*.02,.245+i*.265,0,w+.015,.055,.335,.006,0,i*.14);gb.box('trim','#f4f1e6',i*.02+.0,.12+i*.265,.163+(i?.004:0),.16,.07,.002,0,i*.14)}});solid([.86,F+.4,17.6,.45,.8,.4]);shadow(.86,17.6,.8,.75,.6);
    gb.lathe('metal','#5b6367',1.62,F,21.98,[[.0,.0],[.1,0],[.13,.3],[.125,.3],[.097,.01]],26);for(let i=0;i<9;i++)gb.add('trim',new THREE.IcosahedronGeometry(.035+r()*.012,0),'#f4f2ea',mat4(1.62+(i<6?(r()-.5)*.13:(r()-.2)*.5),F+(i<6?.26+r()*.06:.035),21.98-(i<6?(r()-.5)*.13:.15+r()*.3),r()*3,r()*3));
    // cork board, clock, calendar
    at(2.55,22.42,PI,()=>{for(const s of[-1,1]){gb.box('wood','#d3b78f',s*.575,0,.012,.035,.76,.03);gb.box('wood','#d3b78f',0,s*.365,.012,1.18,.035,.03)}},F+1.92);add(flat(1.12,.7,canvasTex(1024,640,cork),{roughness:.95}),2.55,F+1.92,22.408,PI);
    at(4.2,22.42,PI,()=>{gb.cyl('paint','#2a2d30',0,0,.015,.15,.15,.03,40,PI/2);gb.cyl('trim','#f7f5ee',0,0,.02,.135,.135,.026,40,PI/2);for(let i=0;i<12;i++)gb.box('rubber','#222',Math.sin(i*PI/6)*.115,Math.cos(i*PI/6)*.115,.034,.008,.02,.002,0,0,-i*PI/6);gb.box('rubber','#222',.028,.022,.036,.01,.075,.003,0,0,-.9);gb.box('rubber','#222',-.02,.04,.038,.007,.1,.003,0,0,.45);gb.cyl('paint','#c2372b',0,0,.04,.008,.008,.006,12,PI/2)},F+2);
    gb.rb('linen','#93a5a0',2.75,F+.018,20.2,2.1,.014,1.5,.006);gb.box('linen','#d8d2c0',2.75,F+.0265,20.2,1.9,.002,1.3);gb.box('linen','#93a5a0',2.75,F+.028,20.2,1.82,.002,1.22);
    plant(4.45,21.65,.95,13,'#c0673f');
    gb.cyl('trim',W,2.7,F+H-.05,19.8,.17,.18,.05,34);gb.cyl('glow','#fff',2.7,F+H-.08,19.8,.155,.155,.02,34);
  }
  function bedroom(){
    // bed, head against the side wall
    at(3.76,24.4,-PI/2,()=>{gb.rb('wood','#e2c8a4',0,.24,.0,1.66,.14,2.1,.02);for(const x of[-.75,.75])for(const z of[-.95,.95])gb.cyl('wood','#d3b78f',x,.09,z,.03,.024,.18,12);gb.rb('linen','#b9a58c',0,.62,-1.06,1.72,.96,.09,.035);for(let i=0;i<4;i++)gb.rb('linen','#bfac94',-.62+i*.413,.74,-1.01,.4,.58,.05,.024);
      gb.rb('linen','#f2f0ea',0,.41,.0,1.56,.24,2.0,.07);gb.rb('linen','#6f8894',0,.505,.3,1.68,.13,1.46,.055);for(const s of[-1,1])gb.rb('linen','#6f8894',s*.815,.37,.3,.05,.3,1.45,.022);gb.rb('linen','#f2f0ea',0,.57,-.38,1.69,.035,.26,.016,.06);gb.rb('linen','#c8893c',0,.575,.78,1.72,.03,.46,.014);
      for(const s of[-1,1]){gb.pil('linen','#f6f4ee',s*.39,.62,-.77,.7,.2,.46,.38);gb.pil('linen','#dfd3bd',s*.36,.7,-.6,.5,.17,.38,.75,s*.06)}gb.pil('linen','#a7583f',.02,.68,-.42,.42,.14,.28,.85,.1);
      gb.box('linen','#8c3b2e',.45,.6,.25,.15,.025,.21,0,.4)});
    solid([3.76,F+.35,24.4,2.1,.7,1.66]);shadow(3.7,24.4,2.6,2.2,.75);
    for(const z of[23.22,25.6]){at(4.6,z,-PI/2,()=>{gb.rb('wood','#e8d1ae',0,.3,0,.42,.44,.38,.012);for(let i=0;i<2;i++){gb.rb('wood','#f1dfc3',0,.2+i*.2,.195,.39,.185,.015,.005);gb.sph('chrome','#d2ab5e',0,.2+i*.2,.21,.013)}for(const x of[-.17,.17])gb.cyl('wood','#d3b78f',x,.04,.13,.015,.012,.09,8)});solid([4.6,F+.28,z,.4,.55,.44]);shadow(4.55,z,.7,.7,.5);lamp(4.65,F+.52,z,.82,z<24?'#b56a4c':'#b56a4c')}
    gb.rb('plastic','#24282b',4.5,F+.545,25.74,.05,.05,.1,.01,0,.3);gb.box('linen','#31506b',4.5,F+.535,23.1,.13,.028,.19,0,.3);gb.lathe('pane','#fff',4.47,F+.52,23.33,[[0,0],[.03,0],[.035,.1]],20);
    // wardrobe
    at(1.62,22.88,0,()=>{gb.rb('wood','#ead6b6',0,1.08,0,1.5,2.05,.58,.012);gb.box('rubber','#2a2522',0,.03,.0,1.4,.07,.5);for(let i=0;i<3;i++){const x=-.495+i*.495;gb.rb('wood','#f1dfc3',x,1.09,.295,.485,1.96,.022,.006);if(i===1)gb.box('chrome','#dbe3e6',x,1.12,.308,.4,1.78,.004);else gb.rb('wood','#ead6b6',x,1.09,.307,.36,1.8,.008,.004);gb.cyl('chrome','#d2ab5e',x+(i===2?-.2:.2),1.08,.325,.007,.007,.2,10)}gb.rb('fabric','#c6a67a',-.35,2.24,0,.5,.24,.4,.01,0,.1);gb.rb('linen','#5d4560',.36,2.19,0,.55,.17,.36,.05)});solid([1.62,F+1.05,22.88,1.5,2.1,.6]);shadow(1.62,22.95,1.9,1,.6);
    // chest of drawers with mirror
    at(1.15,26.6,PI,()=>{gb.rb('wood','#e8d1ae',0,.46,0,1.0,.76,.44,.012);for(let i=0;i<3;i++){gb.rb('wood','#f1dfc3',0,.22+i*.24,.225,.96,.225,.018,.006);for(const x of[-.28,.28])gb.sph('chrome','#d2ab5e',x,.22+i*.24,.242,.015)}for(const x of[-.42,.42])gb.cyl('wood','#d3b78f',x,.045,.14,.02,.015,.09,8);gb.rb('linen','#8c3b2e',.3,.88,.02,.28,.07,.24,.03);gb.rb('linen','#d9cfb8',.31,.94,.02,.26,.06,.22,.027);gb.lathe('paint','#6f8f97',-.36,.842,.02,[[0,0],[.03,0],[.04,.06],[.015,.1],[.02,.12],[0,.12]]);gb.lathe('paint','#e6cf9b',-.24,.842,.06,[[0,0],[.025,0],[.025,.05],[0,.055]])});solid([1.15,F+.45,26.6,1,.9,.46]);shadow(1.15,26.5,1.4,.8,.55);
    frame(.472,F+1.62,25.55,.6,.8,PI/2,(k,w,h)=>{k.fillStyle='#d9c3b0';k.fillRect(0,0,w,h);const g=k.createLinearGradient(0,0,0,h);g.addColorStop(0,'#33475a');g.addColorStop(1,'#a9604a');k.fillStyle=g;k.fillRect(w*.08,h*.06,w*.84,h*.88);k.fillStyle='#f3e4c2';k.beginPath();k.arc(w*.5,h*.38,w*.19,0,7);k.fill();for(let i=0;i<9;i++){k.fillStyle=`rgba(20,30,42,${.25+i*.06})`;k.fillRect(w*.08,h*(.56+i*.043),w*.84,h*.024)}});
    at(1.75,24.7,0,()=>{gb.rb('linen','#d9cdb6',0,.018,0,1.6,.018,2.1,.008);for(let i=0;i<5;i++)gb.box('linen','#a7583f',0,.0285,-.9+i*.45,1.5,.002,.04)});
    for(const s of[0,1])at(2.3+s*.02,23.95+s*.14,1.2+s*.25,()=>{gb.rb('linen','#7f8c93',0,.035,0,.1,.03,.27,.014);gb.sph('linen','#8c999f',0,.055,.06,.05,1,.7,1.3)});
    gb.lathe('wood','#d8b98a',.82,F,25.55,[[0,0],[.17,0],[.21,.45],[.2,.45],[.16,.02]],26);gb.pil('linen','#e6e2d8',.82,F+.42,25.55,.34,.2,.34);gb.pil('linen','#5f7f94',.86,F+.5,25.5,.24,.12,.28,.3,.5);solid([.82,F+.25,25.55,.4,.5,.4]);shadow(.82,25.55,.65,.65,.5);
    plant(4.45,26.45,1.05,14,'#e3ddcf');gb.cyl('trim',W,2.7,F+H-.05,24.6,.17,.18,.05,34);gb.cyl('glow','#fff',2.7,F+H-.08,24.6,.155,.155,.02,34);
  }
  function curtains(){
    const cur=(ax,at0,s,u,w,c,len)=>{const y1=F+2.42,g=len===0?.95:.06;const put=(uu,hw,side)=>{const N=48,geo=new THREE.PlaneGeometry(hw,y1-F-g,N,8),p=geo.attributes.position;for(let i=0;i<p.count;i++){const q=p.getX(i),v=.5-p.getY(i)/(y1-F-g);p.setZ(i,Math.sin(q/hw*PI*9)*.028*(1+v*.5)+Math.sin(q*31+v*3)*.006);p.setX(i,q*(1-.12*Math.sin(v*PI))) }geo.computeVertexNormals();const y=(y1+F+g)/2;gb.add('leafy',geo,c,ax==='x'?mat4(uu,y,at0+s*.1,0,0,0):mat4(at0+s*.1,y,uu,0,PI/2,0))};
      const hw=.36;for(const k of[-1,1])put(u+k*(w/2+.16),hw,k);ax==='x'?gb.cyl('wood','#6e4b2e',u,y1+.02,at0+s*.1,.014,.014,w+1.05,12,0,0,PI/2):gb.cyl('wood','#6e4b2e',at0+s*.1,y1+.02,u,.014,.014,w+1.05,12,PI/2);for(const k of[-1,1])ax==='x'?gb.sph('wood','#6e4b2e',u+k*(w/2+.53),y1+.02,at0+s*.1,.028):gb.sph('wood','#6e4b2e',at0+s*.1,y1+.02,u+k*(w/2+.53),.028)};
    cur('x',17.1,1,-6.6,1.7,'#d8cbb0',1);cur('x',17.1,1,2.8,1.5,'#7d958c',1);cur('z',-8.88,1,19.6,1.1,'#d8cbb0',1);cur('z',-8.88,1,24.2,1.1,'#d8cbb0',0);cur('z',4.88,-1,19.75,1.3,'#7d958c',0);cur('z',4.88,-1,24.4,1.1,'#b7836c',0);cur('x',26.9,-1,2.4,1.6,'#b7836c',1);
    // kitchen: just a roller blind
    gb.rb('linen','#e9e0c9',-6.4,F+2.13,26.83,1.4,.2,.012,.004);gb.cyl('linen','#e9e0c9',-6.4,F+2.25,26.82,.025,.025,1.44,14,0,0,PI/2);
  }
  // soft contact shadows, so nothing floats
  function contact(){const t=canvasTex(128,128,(k,w)=>{const im=k.createImageData(w,w);for(let y=0;y<w;y++)for(let x=0;x<w;x++){const e=v=>{const q=Math.min(1,Math.min(v,w-1-v)/(w*.3));return q*q*(3-2*q)};im.data[(y*w+x)*4+3]=255*e(x)*e(y)}k.putImageData(im,0,0)});
    for(const a of new Set(ao.map(q=>q[5]))){const l2=ao.filter(q=>q[5]===a),pos=[],uv=[];for(const[x,y,z,w,d]of l2)for(const[u,v]of[[0,0],[0,1],[1,1],[0,0],[1,1],[1,0]]){pos.push(l.x+x+(u-.5)*w,y,z+(v-.5)*d);uv.push(u,v)}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({map:t,color:'#0c0805',transparent:true,opacity:a,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));m.renderOrder=1;scene.add(m)}}
  // openable outside doors
  for(const[z,o]of[[17,-1],[27,1]]){const g=new GB();g.box('trim','#8a2f25',.48,1.05,0,.96,2.1,.05);for(const[a,b,w2,h]of[[.26,.55,.3,.75],[.7,.55,.3,.75],[.26,1.45,.3,.7],[.7,1.45,.3,.7]])for(const s of[-1,1]){g.box('trim','#7a281f',a,b,s*.026,w2,h,.006);g.rb('trim','#98382c',a,b,s*.03,w2-.06,h-.06,.018,.006)}for(const s of[-1,1]){g.sph('chrome','#e0b75e',.88,1.02,s*.07,.03);g.cyl('chrome','#e0b75e',.88,1.02,s*.035,.03,.03,.01,20,PI/2);g.cyl('chrome','#e0b75e',.88,1.16,s*.03,.024,.024,.012,20,PI/2)}
    const m=g.build();m.position.set(l.x-2.48,F,z);scene.add(m);const col=staticBox(l.x-2,F+1.05,z,.98,2.1,.08);
    const d={m,open:0,to:0,col,o};doors.push(d);interact.push({pos:new THREE.Vector3(l.x-2,F+1.1,z),r:2.6,label:()=>d.to?'Close door':'Open door',act:()=>{d.to=d.to?0:1;col.setEnabled(!d.to)}})}
}
function tv(k,w,h){const g=k.createLinearGradient(0,0,0,h);g.addColorStop(0,'#5d94b8');g.addColorStop(1,'#cfe0df');k.fillStyle=g;k.fillRect(0,0,w,h);k.fillStyle='#77915a';k.fillRect(0,h*.62,w,h);k.fillStyle='#b98f5c';k.fillRect(w*.52,h*.36,w*.3,h*.34);k.fillStyle='#7a3a2c';k.beginPath();k.moveTo(w*.48,h*.37);k.lineTo(w*.67,h*.16);k.lineTo(w*.86,h*.37);k.fill();k.fillStyle='#c2372b';k.fillRect(0,h*.78,w,h*.15);k.fillStyle='#fff';k.font='800 34px system-ui';k.fillText('SHED OF THE YEAR',26,h*.885);k.font='600 18px system-ui';k.fillText('Live final',w-120,h*.88)}
function sheetTex(k,w,h){k.fillStyle='#f6f7f5';k.fillRect(0,0,w,h);k.fillStyle='#3a7a55';k.fillRect(0,0,w,18);k.strokeStyle='#cfd6d2';for(let i=0;i<10;i++){k.strokeRect(-1,18+i*18,w+2,18);k.beginPath();k.moveTo(i*46,18);k.lineTo(i*46,h);k.stroke()}k.fillStyle='#5b6a63';for(let y=0;y<9;y++)for(let x=0;x<6;x++)if((x*7+y*5)%4)k.fillRect(6+x*46,25+y*18,14+((x*13+y*7)%20),5)}
function cork(k,w,h){k.fillStyle='#c39a68';k.fillRect(0,0,w,h);for(let i=0;i<9000;i++){k.fillStyle=['#a87f4f66','#d9b98a66','#8a643a55'][i%3];k.fillRect(Math.random()*w,Math.random()*h,2+Math.random()*4,2+Math.random()*3)}
  const note=(x,y,W,H,a,c,f)=>{k.save();k.translate(x,y);k.rotate(a);k.shadowColor='#0006';k.shadowBlur=12;k.shadowOffsetY=5;k.fillStyle=c;k.fillRect(-W/2,-H/2,W,H);k.shadowColor='transparent';f?.(W,H);k.fillStyle='#c2372b';k.beginPath();k.arc(0,-H/2+13,8,0,7);k.fill();k.restore()},ink=(t,y,s=24,f='#28343a')=>{k.fillStyle=f;k.textAlign='center';k.font=`700 ${s}px system-ui`;k.fillText(t,0,y)};
  note(190,200,240,300,-.04,'#fbfaf4',(W,H)=>{ink('PLAN',-95,30);k.strokeStyle='#27548a';k.lineWidth=4;k.strokeRect(-70,-20,140,70);k.beginPath();k.arc(-45,62,18,0,7);k.moveTo(63,62);k.arc(45,62,18,0,7);k.moveTo(-70,-20);k.lineTo(0,-65);k.lineTo(70,-20);k.stroke();ink('wheels??',118,22)});
  note(480,150,170,170,.06,'#f6e58a',()=>{ink('look busy',-8);ink('until 5',28)});note(480,430,260,190,-.03,'#e9efe9',()=>{ink('SYNERGEX',-42,28,'#22586a');ink('Employee of',-4,20);ink('the Tuesday',24,20)});note(760,190,200,250,.03,'#dfe9ef',()=>{ink('BINS',-55,34);ink('Thursday',-10);ink('(not Friday,',28,20);ink('Brenda)',54,20)});note(800,480,180,170,-.07,'#f3b9ae',()=>{ink('buy more',-6);ink('planks',28)});note(190,500,170,150,.05,'#cfe3b8',()=>{ink('trees grow',0,22);ink('back. fine.',30,22)})}
function screenTex(){const c=document.createElement('canvas');c.width=512;c.height=288;const x=c.getContext('2d');const g=x.createLinearGradient(0,0,0,288);g.addColorStop(0,'#2f6f78');g.addColorStop(1,'#173a42');x.fillStyle=g;x.fillRect(0,0,512,288);x.fillStyle='#f4f1e8';x.fillRect(70,40,300,190);x.fillStyle='#d2542f';x.fillRect(70,40,300,26);x.fillStyle='#fff';x.font='700 16px system-ui';x.fillText('PartsBay',80,59);for(let i=0;i<8;i++){x.fillStyle=['#c9a878','#8b949a','#b0462f','#5b7a5a'][i%4];x.fillRect(84+(i%4)*70,80+Math.floor(i/4)*72,58,46);x.fillStyle='#888';x.fillRect(84+(i%4)*70,132+Math.floor(i/4)*72,40,5)}x.fillStyle='#0d1b1ecc';x.fillRect(0,264,512,24);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t}

