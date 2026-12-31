import * as THREE from 'three';
import {GB,M,mat4,rng,prep} from './gfx.js';
import {staticBox,staticCyl,world as phys} from './physics.js';
import {interior} from './interior.js';
import {LOTS,HOME,toWorld,FLOOR,SCRAP,END,STREET_TREES} from './layout.js';
export const hard=[];           // world rects without grass: [x0,z0,x1,z1,kind]
export const interact=[];       // {pos,r,label(),act()}
export const piles=[];          // scrap piles you can rummage
export const bushes=[];
export const doors=[];
export {computer} from './interior.js';
const W='#eeeeea';
const slab=(gb,mat,c,x0,z0,x1,z1,top,h=.12)=>gb.box(mat,c,(x0+x1)/2,top-h/2,(z0+z1)/2,x1-x0,h,z1-z0,0,0,0,'n');

function wall(gb,o){ // axis aligned wall with rectangular openings
  const {ax='x',at,a,b,y0,y1,out=-1,open=[],color,ext='siding',inner=true,solid}=o;
  const rect=(u0,u1,v0,v1)=>{if(u1-u0<.01||v1-v0<.01)return;const u=(u0+u1)/2,v=(v0+v1)/2,l=u1-u0,h=v1-v0;
    const put=(mat,c,off,t)=>ax==='x'?gb.box(mat,c,u,v,at+off,l,h,t,0,0,0,'n'):gb.box(mat,c,at+off,v,u,t,h,l,0,0,0,'n');
    put(ext,color,0,.14);
    if(solid)solid(ax==='x'?[u,v,at-out*.03,l,h,.2]:[at-out*.03,v,u,.2,h,l]);};
  if(inner){ // one seamless sheet of plaster with the openings cut out
    const sh=new THREE.Shape(),ops=[...open].sort((p,q)=>p.u-q.u);sh.moveTo(a,y0);for(const p of ops)if(p.v<=y0+.01){const l=p.u-p.w/2,r=p.u+p.w/2;sh.lineTo(l,y0);sh.lineTo(l,p.v+p.h);sh.lineTo(r,p.v+p.h);sh.lineTo(r,y0)}sh.lineTo(b,y0);sh.lineTo(b,y1);sh.lineTo(a,y1);
    for(const p of ops)if(p.v>y0+.01){const l=p.u-p.w/2,r=p.u+p.w/2,h=new THREE.Path();h.moveTo(l,p.v);h.lineTo(l,p.v+p.h);h.lineTo(r,p.v+p.h);h.lineTo(r,p.v);sh.holes.push(h)}
    const g=new THREE.ExtrudeGeometry(sh,{depth:.04,bevelEnabled:false}).translate(0,0,-.02),c=at-out*.09;if(ax!=='x')g.rotateY(-Math.PI/2);gb.add('plaster',g,o.innerColor||'#e6e0d3',new THREE.Matrix4().makeTranslation(ax==='x'?0:c,0,ax==='x'?c:0))}
  let u=a;for(const p of [...open].sort((p,q)=>p.u-q.u)){const u0=p.u-p.w/2,u1=p.u+p.w/2;rect(u,u0,y0,y1);rect(u0,u1,y0,p.v);rect(u0,u1,p.v+p.h,y1);u=u1;
    const bx=(mat,c,du,dv,off,l,h,t)=>ax==='x'?gb.box(mat,c,p.u+du,p.v+dv,at+off,l,h,t):gb.box(mat,c,at+off,p.v+dv,p.u+du,t,h,l);
    const f=.09,e=out*.075;
    if(inner){const dr=p.v<=y0+.01,o1=-out*.12,o2=-out*.05,c='#f1efe8';for(const s of[-1,1]){bx('trim',c,s*(p.w/2+.035),p.h/2,o1,.1,p.h+(dr?0:.02),.035);bx('trim',c,s*(p.w/2-.006),p.h/2,o2,.014,p.h,.15)}bx('trim',c,0,p.h+.045,o1,p.w+.2,.11,.045);bx('trim',c,0,p.h-.006,o2,p.w,.014,.15);if(!dr){bx('trim',c,0,-.02,-out*.13,p.w+.24,.035,.1);bx('trim',c,0,-.075,o1,p.w+.17,.08,.03);bx('trim',c,0,.006,o2,p.w,.014,.15)}}
    for(const s of[-1,1])bx('trim',W,s*(p.w/2+f/2-.02),p.h/2,e*.6,f,p.h+f*2,.2);
    bx('trim',W,0,p.h+f/2-.02,e*.6,p.w+f*2,f,.2);
    if(p.type==='win'){bx('trim',W,0,-f/2,e*.9,p.w+f*2+.1,f*.8,.26);
      for(const s of[-1,1])bx('trim',W,s*(p.w/2-.03),p.h/2,0,.06,p.h,.08);bx('trim',W,0,.03,0,p.w,.06,.08);bx('trim',W,0,p.h-.03,0,p.w,.06,.08);
      bx('trim',W,0,p.h/2,out*.02,p.w,.05,.07);bx('trim',W,0,p.h/2,out*.02,.03,p.h,.05);
      bx(inner?'pane':'glass',inner?'#fff':'#fff',0,p.h/2,0,p.w,p.h,.015);if(solid)solid(ax==='x'?[p.u,p.v+p.h/2,at,p.w,p.h,.05]:[at,p.v+p.h/2,p.u,.05,p.h,p.w]);
      if(p.sh)for(const s of[-1,1]){bx('trim',p.sh,s*(p.w/2+.3),p.h/2,out*.1,.38,p.h+.06,.05);for(let k=0;k<9;k++)bx('trim',p.sh,s*(p.w/2+.3),.1+k*(p.h-.1)/9,out*.13,.28,.05,.02)}
    }else if(p.type==='door'){bx('trim',p.c||'#7a2b22',0,p.h/2,0,p.w,p.h,.06);
      for(const[dx,dy,w,h]of[[-.22,.55,.3,.75],[.22,.55,.3,.75],[-.22,1.45,.3,.7],[.22,1.45,.3,.7]]){bx('trim',p.c||'#7a2b22',dx,dy,out*.035,w,h,.02);bx('trim',p.c||'#7a2b22',dx,dy,out*.05,w-.1,h-.1,.02)}
      gb.sph('chrome','#d8b25a',ax==='x'?p.u+.38:at+out*.09,p.v+1.02,ax==='x'?at+out*.09:p.u+.38,.035)}
  }rect(u,b,y0,y1);
}
function gable(gb,x0,x1,z0,z1,y,pitch,color,over=.45){
  const cz=(z0+z1)/2,hd=(z1-z0)/2+over,rise=hd*pitch,len=Math.hypot(hd,rise),a=Math.atan2(rise,hd),top=y+(z1-z0)/2*pitch,w=x1-x0+over*2,cx=(x0+x1)/2,yb=y-over*pitch;
  for(const s of[-1,1]){
    const g=mat4(cx,yb+rise/2+.05,cz+s*hd/2,s*a,0,0);
    const pg=new THREE.BoxGeometry(w,.13,len),uv=pg.attributes.uv,p=pg.attributes.position;for(let i=0;i<uv.count;i++)uv.setXY(i,p.getX(i),-s*p.getZ(i));
    gb.add('shingle',pg,'#a9adb8',g);
    gb.box('trim',W,cx,yb-.04,cz+s*(hd+.02),w,.2,.05);gb.box('trim','#dcdcd8',cx,yb+.02,cz+s*(hd+.1),w,.1,.12);
    for(const e of[-1,1])gb.box('trim',W,cx+e*(w/2+.01),yb+rise/2,cz+s*hd/2,.05,.22,len+.05,s*a,0,0);
  }
  gb.box('shingle','#8f939c',cx,yb+rise+.1,cz,w,.09,.34);
  for(const e of[-1,1]){const x=e<0?x0-.07:x1+.07,g=new THREE.BufferGeometry(),P=e>0?[x,y,z1,x,y,z0,x,top,cz]:[x,y,z0,x,y,z1,x,top,cz];
    g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('uv',new THREE.Float32BufferAttribute([P[2],y,P[5],y,cz,top],2));g.computeVertexNormals();gb.add('siding',g,color);
    gb.box('trim',W,x+e*.02,y+(top-y)*.42,cz,.06,.75,.55);for(let k=0;k<7;k++)gb.box('trim','#b9bab8',x+e*.05,y+(top-y)*.42-.27+k*.09,cz,.03,.03,.42)}
  return top;
}
function railing(gb,x0,z0,x1,z1,y0,y1,h=.95){ // baluster railing, may slope
  const L=Math.hypot(x1-x0,z1-z0),n=Math.max(2,Math.round(L/.14)),ry=Math.atan2(-(z1-z0),x1-x0),dy=y1-y0,s=Math.hypot(L,dy),rz=Math.atan2(dy,L);
  for(const[o,t]of[[h,.09],[.12,.06]])gb.add('trim',new THREE.BoxGeometry(s,t,.07),W,new THREE.Matrix4().makeTranslation((x0+x1)/2,(y0+y1)/2+o,(z0+z1)/2).multiply(mat4(0,0,0,0,ry,0)).multiply(mat4(0,0,0,0,0,rz)));
  for(let i=1;i<n;i++){const t=i/n,x=x0+(x1-x0)*t,z=z0+(z1-z0)*t,y=y0+dy*t;gb.box('trim',W,x,y+h/2+.06,z,.036,h-.12,.036);gb.cyl('trim',W,x,y+h*.36,z,.026,.026,.12,8)}
}
const newel=(gb,x,y,z,h=1.12)=>{gb.box('trim',W,x,y+h/2,z,.13,h,.13);gb.box('trim',W,x,y+h+.02,z,.19,.05,.19);gb.box('trim',W,x,y+h+.06,z,.13,.04,.13)};
function porch(gb,cx,z,d,w,dep,roof,solid){ // d=-1 front, +1 back
  const zf=z+d*dep,F=FLOOR;gb.box('trim','#cfcfca',cx,F/2,z+d*dep/2,w-.1,F-.05,dep-.1);
  const n=Math.round(w/.14);for(let i=0;i<n;i++)gb.box('trim','#c9cac8',cx-w/2+(i+.5)*w/n,F-.02,z+d*dep/2,w/n-.012,.04,dep+.06);
  solid([cx,F/2,z+d*dep/2,w,F,dep]);
  const sw=1.7;for(let i=0;i<3;i++){const y=F*(3-i)/4,zz=zf+d*(.15+i*.3);gb.box('trim','#dcdcd8',cx,y/2,zz,sw,y,.3);gb.box('trim',W,cx,y+.01,zz+d*.02,sw+.06,.05,.35);solid([cx,y/2,zz,sw,y,.3])}
  const ze=zf+d*1.0;
  for(const s of[-1,1]){newel(gb,cx+s*sw/2,F,zf-d*.07);newel(gb,cx+s*sw/2,0,ze,1.05);railing(gb,cx+s*sw/2,zf,cx+s*sw/2,ze,F,.06,.92);
    const xe=cx+s*(w/2-.07);railing(gb,cx+s*sw/2,zf-d*.07,xe,zf-d*.07,F,F);railing(gb,xe,zf-d*.07,xe,z+d*.1,F,F);
    solid([cx+s*(w/4+sw/4),F+.5,zf-d*.07,w/2-sw/2,1,.08]);solid([xe,F+.5,z+d*dep/2,.08,1,dep]);
    if(roof){gb.box('trim',W,xe,F+1.35,zf-d*.07,.16,2.7,.16)}else newel(gb,xe,F,zf-d*.07)}
  if(roof){const a=.22;gb.box('trim',W,cx,F+2.72,zf-d*.07,w+.1,.2,.18);gb.box('shingle','#a9adb8',cx,F+3.0,z+d*(dep/2+.1),w+.5,.1,dep+.6,d*a,0,0,'n');gb.box('trim',W,cx,F+2.8,z+d*dep/2,w,.04,dep)}
}
function house(gb,l,solid){
  const x0=-9,x1=5,z0=17,z1=27,c=l.color,F=FLOOR,H=2.9,me=l.player,sh=me?'#2c3440':['#2f3b33','#39424d','#5b2f2a','#2a2d33'][l.i%4];
  gb.box(l.i%2?'brick':'concrete','#c9c4bc',(x0+x1)/2,F/2-.06,(z0+z1)/2,x1-x0+.02,F-.1,z1-z0+.02,0,0,0,'n');
  for(let s=0;s<l.storeys;s++){const y0=F+s*H-(s?0:.1),y1=F+(s+1)*H,v=F+s*H+.85,win=(u,w=1.1,h=1.35)=>({u,w,h,v,type:'win',sh}),f=s?[]:[me?{u:-2,w:1,h:2.12,v:F,type:'open'}:{u:-2,w:1,h:2.12,v:F,type:'door',c:['#7a2b22','#20405a','#2f4a36','#8a6a22'][l.i%4]}];
    const o={y0,y1,color:c,inner:!!me,solid:me?solid:null};
    wall(gb,{...o,at:z0,a:x0,b:x1,out:-1,open:[win(-6.6,1.7),win(2.8,1.5),...(s?[win(-2)]:f)]});
    wall(gb,{...o,at:z1,a:x0,b:x1,out:1,open:[win(-6.4,1.4),win(2.4,1.6),...(s?[win(-2)]:f)]});
    wall(gb,{...o,ax:'z',at:x0,a:z0,b:z1,out:-1,open:[win(19.6),win(24.2)]});
    wall(gb,{...o,ax:'z',at:x1,a:z0,b:z1,out:1,open:[win(19.6,1.3),win(24.4)]});
    if(s)gb.box('trim',W,(x0+x1)/2,y0,(z0+z1)/2,x1-x0+.24,.16,z1-z0+.24);
  }
  const top=F+l.storeys*H;for(const[x,z]of[[x0,z0],[x1,z0],[x0,z1],[x1,z1]])gb.box('trim',W,x,(top+F)/2-.05,z,.22,top-F+.1,.22);
  gb.box('trim',W,(x0+x1)/2,top+.02,(z0+z1)/2,x1-x0+.2,.2,z1-z0+.2);
  const r=gable(gb,x0,x1,z0,z1,top+.1,l.storeys>1?.5:.56,c);
  gb.box('brick','#fff',x0+2.6,r-.3,(z0+z1)/2+1.6,.9,2.4,.7,0,0,0,'n');gb.box('concrete','#bbb',x0+2.6,r+.92,(z0+z1)/2+1.6,1.05,.1,.85);
  porch(gb,-2,z0,-1,me?4.6:l.i%2?5.4:3.6,2.2,true,solid);porch(gb,-2,z1,1,3.4,1.7,false,solid);
  if(!me)solid([(x0+x1)/2,4,(z0+z1)/2,x1-x0,8,z1-z0]);
}
function fence(gb,ax,at,a,b,solid){
  const H=1.82,L=b-a,n=Math.max(1,Math.round(L/2.4)),w=L/n,put=(m,c,u,y,l,h,t)=>ax==='x'?gb.box(m,c,u,y,at,l,h,t):gb.box(m,c,at,y,u,t,h,l);
  for(let i=0;i<=n;i++){const u=a+i*w;put('trim','#f1f1ee',u,H/2+.05,.13,H+.1,.13);put('trim','#f6f6f3',u,H+.12,.17,.04,.17);put('trim','#f6f6f3',u,H+.16,.1,.05,.1)}
  for(let i=0;i<n;i++){const u=a+(i+.5)*w;put('trim','#efefec',u,H-.08,w-.13,.14,.06);put('trim','#efefec',u,.16,w-.13,.14,.06);const k=Math.round(w/.2);for(let j=0;j<k;j++)put('trim',j%2?'#ebebe8':'#e7e7e4',a+i*w+.065+(j+.5)*(w-.13)/k,H/2,(w-.13)/k-.009,H-.3,.035)}
  solid(ax==='x'?[(a+b)/2,1.2,at,L,2.4,.14]:[at,1.2,(a+b)/2,.14,2.4,L]);
}
export function textTex(lines,w,h,bg,fg,font){const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle=bg;x.fillRect(0,0,w,h);x.fillStyle=fg;x.textAlign='center';x.textBaseline='middle';lines.forEach((t,i)=>{x.font=font||`700 ${h/lines.length*.62}px system-ui`;x.fillText(t,w/2,h*(i+.5)/lines.length)});const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t}

export function buildWorld(scene){
  // ground
  const gg=new GB();
  for(const s of[-1,1]){const g=new THREE.PlaneGeometry(420,170,1,1).rotateX(-Math.PI/2),uv=g.attributes.uv,p=g.attributes.position;for(let i=0;i<uv.count;i++)uv.setXY(i,p.getX(i),p.getZ(i));gg.add('lawn',g,'#fff',mat4(0,0,s*89))}
  {const g=new THREE.PlaneGeometry(420,8.1).rotateX(-Math.PI/2),uv=g.attributes.uv,p=g.attributes.position;for(let i=0;i<uv.count;i++)uv.setXY(i,p.getX(i),p.getZ(i));gg.add('asphalt',g,'#fff',mat4(0,-.08,0))}
  for(let x=-200;x<200;x+=6)for(const o of[-.1,.1])gg.box('plaster','#c9a13a',x,-.077,o,6,.004,.09);
  for(const s of[-1,1]){for(let x=-201;x<201;x+=3)gg.box('concrete','#d6d4ce',x+1.5,-.04,s*4.06,2.985,.2,.18,0,0,0,'n');
    for(let x=-120;x<120;x+=1.5)gg.box('concrete',(x*7)%4>1.7?'#e9e7e0':'#dcdad4',x+.75,-.02,s*7.2,1.485,.1,1.6,0,0,0,'n');hard.push([-120,s>0?6.3:-8.1,120,s>0?8.1:-6.3,'walk'])}
  hard.push([-200,-4.2,200,4.2,'road']);
  staticBox(0,-.58,0,420,1,8);staticBox(0,-.5,89,420,1,170);staticBox(0,-.5,-89,420,1,170);
  for(const s of[-1,1]){staticBox(s*END,5,0,1,14,200);staticBox(0,5,s*62,300,14,1)}
  scene.add(gg.build(false));
  // lots
  for(const l of LOTS){
    const base=new THREE.Matrix4().makeTranslation(l.x,0,0).multiply(mat4(0,0,0,0,l.s<0?Math.PI:0,0)),gb=new GB(base);
    const solid=([x,y,z,sx,sy,sz])=>{const[wx,wz]=toWorld(l,x,z);staticBox(wx,y,wz,sx,sy,sz)};
    const flat=(mat,c,x0,z0,x1,z1,top=.03,kind='path')=>{slab(gb,mat,c,x0,z0,x1,z1,top);const a=toWorld(l,x0,z0),b=toWorld(l,x1,z1);hard.push([Math.min(a[0],b[0])-.05,Math.min(a[1],b[1])-.05,Math.max(a[0],b[0])+.05,Math.max(a[1],b[1])+.05,kind])};
    house(gb,l,solid);
    {const a=toWorld(l,-9,17),b=toWorld(l,5,27);hard.push([Math.min(a[0],b[0])-.1,Math.min(a[1],b[1])-.1,Math.max(a[0],b[0])+.1,Math.max(a[1],b[1])+.1,'house',l]);const c=toWorld(l,-4.4,13.6),d=toWorld(l,.4,17);hard.push([Math.min(c[0],d[0]),Math.min(c[1],d[1]),Math.max(c[0],d[0]),Math.max(c[1],d[1]),'porch']);const e=toWorld(l,-3.8,27),f=toWorld(l,-.2,29.8);hard.push([Math.min(e[0],f[0]),Math.min(e[1],f[1]),Math.max(e[0],f[0]),Math.max(e[1],f[1]),'porch'])}
    for(let z=4;z<22;z+=3)flat('concrete','#e4e2dc',6.4,z+.01,10,z+2.985,.03);
    for(let z=8;z<14;z+=1.5)flat('concrete','#ece9e2',-2.8,z+.01,-1.2,Math.min(z+1.48,14.2),.03);
    // fences
    const xs=l.x===-48*l.s?[-12,12]:[12];for(const x of xs)fence(gb,'z',x,22,47,solid);fence(gb,'x',47,-12,12,solid);
    fence(gb,'x',22,-12,-9.1,solid);if(!l.player)fence(gb,'x',22,5.1,12,solid);
    // mailbox + bin
    gb.box('wood','#c8b9a0',5.4,.5,5.6,.1,1.05,.1);gb.box('paint',l.player?'#a8322a':'#2f3437',5.4,1.13,5.6,.2,.16,.46);gb.cyl('paint',l.player?'#a8322a':'#2f3437',5.4,1.21,5.6,.1,.1,.46,16,Math.PI/2);gb.box('paint','#c4342b',5.52,1.27,5.7,.02,.2,.04);solid([5.4,.6,5.6,.2,1.3,.46]);
    for(const[k,c]of[[0,'#2c4a34'],[1,'#33383c']]){gb.box('plastic',c,5.55,.52,18+k*.8,.58,.95,.62);gb.box('plastic',c,5.55,1.03,18+k*.8,.64,.08,.7);gb.cyl('rubber','#222',5.85,.12,17.8+k*.8,.12,.12,.06,16,0,0,Math.PI/2);solid([5.55,.55,18+k*.8,.6,1.1,.64])}
    for(let i=0;i<5;i++){const lx=[-8.4,-7.2,-5.9,1.6,3.6][i],[x,z]=toWorld(l,lx,16.1);bushes.push([x,z,.75+((l.i*3+i*7)%5)*.07])}
    if(!l.player){const[x,z]=toWorld(l,-6+(l.i*5)%9,43);bushes.push([x,z,1.2]);flat('concrete','#e2dfd6',-4.5,29.9,1,34)}
    else playerYard(gb,flat,solid,l);
    scene.add(gb.build());
    if(l.player)interior(scene,l,solid);
  }
  // backdrop houses
  const bg=new GB();[[-60,1],[-30,1],[2,1],[30,1],[58,1],[-52,-1],[-20,-1],[12,-1],[44,-1]].forEach(([x,s],i)=>{bg.base=new THREE.Matrix4().makeTranslation(x,0,s*(94)).multiply(mat4(0,0,0,0,s>0?Math.PI:0,0)).multiply(mat4(0,0,-6));backHouse(bg,['#8a97a5','#d8d5ca','#a7a08e','#e4e4e0','#6d7a86'][i%5],i%3?2:1)});scene.add(bg.build(false));
  // utility poles
  const up=new GB();const px=[-108,-72,-36,0,36,72,108];for(const x of px){up.cyl('bark','#cbb9a4',x+11.6,4.4,-8.8,.12,.17,8.8,10);up.box('wood','#8f7c66',x+11.6,8.1,-8.8,.12,.14,2.2);for(const z of[-1,-.4,.4,1])up.cyl('trim','#9fb0a8',x+11.6,8.25,-8.8+z,.04,.05,.14,8);staticCyl(x+11.6,3,-8.8,.17,6)}
  scene.add(up.build());
  const pts=[];for(let i=0;i<px.length-1;i++)for(const z of[-1,-.4,.4,1])for(let k=0;k<14;k++)for(const t of[k/14,(k+1)/14])pts.push(px[i]+11.6+36*t,8.33-4*.9*t*(1-t),-8.8+z);
  const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));scene.add(new THREE.LineSegments(lg,new THREE.LineBasicMaterial({color:'#23272b'})));
  // street lamps
  const sl=new GB();for(const[x,s]of[[-36,1],[12,1],[60,1],[-60,-1],[36,-1]]){sl.cyl('paint','#2b3033',x,2.4,s*4.9,.05,.08,4.8,12);sl.box('paint','#2b3033',x,4.82,s*4.5,.06,.06,.9);sl.box('paint','#2b3033',x,4.78,s*4.05,.24,.09,.5);sl.box('glow','#fff',x,4.73,s*4.05,.18,.02,.4);staticCyl(x,2.4,s*4.9,.09,4.8)}scene.add(sl.build());
  scrapyard(scene);
  return mask();
}
function backHouse(gb,c,st){const H=2.9*st+.5;gb.box('siding',c,0,H/2,0,12,H,9,0,0,0,'n');gable(gb,-6,6,-4.5,4.5,H,.55,c);for(let s=0;s<st;s++)for(const z of[-1,1])for(const x of[-4,-1.3,1.3,4]){gb.box('trim',W,x,1.9+s*2.9,z*4.52,1.25,1.6,.08);gb.box('glass','#fff',x,1.9+s*2.9,z*4.55,1.05,1.4,.05)}}
function playerYard(gb,flat,solid){
  for(let z=30;z<33;z+=1.5)flat('concrete','#e2e0d9',-2.9,z+.01,-1.1,z+1.485);
  for(let x=-1.1;x<10;x+=1.5)flat('concrete',(x*3)%2>1?'#e4e2db':'#d9d7d0',x+.01,31,x+1.485,33);
  for(let z=22;z<31;z+=1.8)flat('concrete','#e2e0d9',6.4,z+.01,10,Math.min(31,z+1.785));
  // raised build pad with timber edging
  flat('concrete','#cfcdc7',2.6,35,11,44.4,.16);solid([6.8,.08,39.7,8.4,.16,9.4]);
  for(const[x,z,sx,sz]of[[6.8,34.92,8.7,.18],[6.8,44.48,8.7,.18],[2.52,39.7,.18,9.7],[11.08,39.7,.18,9.7]]){gb.box('wood','#8d7355',x,.1,z,sx,.24,sz);solid([x,.1,z,sx,.24,sz])}
  // shed-side bits: planters, potted plants, workbench
  for(let i=0;i<4;i++){gb.cyl('brick','#e8b59a',-11+i*.8,.2,45.8,.2,.14,.4,16);const[x,z]=toWorld(HOME,-11+i*.8,45.8);bushes.push([x,z,.36,.36])}
  gb.box('wood','#c9a878',-10.6,.86,37,.9,.08,3);for(const[a,b]of[[-.35,-1.35],[.35,-1.35],[-.35,1.35],[.35,1.35]])gb.box('wood','#b8966a',-10.6+a,.42,37+b,.1,.84,.1);gb.box('osb','#e8dcc8',-10.6,.3,37,.8,.03,2.8);solid([-10.6,.45,37,.9,.9,3]);
  gb.box('metal','#c84a35',-10.7,1.03,36.2,.4,.26,.6);gb.box('paint','#22282c',-10.6,.97,37.6,.3,.14,.22);
}
export function updateDoors(dt){for(const d of doors){d.open+=(d.to-d.open)*Math.min(1,dt*7);d.m.rotation.y=d.o*d.open*1.75}}
function scrapyard(scene){
  const {x0,x1,z0,z1}=SCRAP,gb=new GB(),r=rng(42);slab(gb,'dirt','#e6ddd0',x0,z0,x1,z1,.02);slab(gb,'dirt','#e6ddd0',79.5,4.1,88.5,z0,.05);hard.push([x0,z0,x1,z1,'dirt'],[79.4,4,88.6,z0,'dirt']);
  const run=(ax,at,a,b)=>{const L=b-a,n=Math.round(L/.24);for(let i=0;i<n;i++){const u=a+(i+.5)*L/n,o=(i%2)*.05,h=2.5+((i*7)%11)*.006;const c=['#b9b2a8','#a39a90','#c7bfb4'][Math.floor(i/9)%3];ax==='x'?gb.box(Math.floor(i/9)%4?'rust':'metal',c,u,h/2,at+o,L/n+.01,h,.03,0,0,0,'n'):gb.box(Math.floor(i/9)%4?'rust':'metal',c,at+o,h/2,u,.03,h,L/n+.01,0,0,0,'n')}ax==='x'?staticBox((a+b)/2,1.5,at,L,3,.15):staticBox(at,1.5,(a+b)/2,.15,3,L)};
  run('x',z0,x0,79.5);run('x',z0,88.5,x1);run('x',z1,x0,x1);run('z',x0,z0,z1);run('z',x1,z0,z1);
  for(const x of[79.4,88.6]){gb.box('rust','#8d7f72',x,2.2,z0,.24,4.4,.24);staticBox(x,2,z0,.24,4,.24)}gb.box('rust','#8d7f72',84,4.35,z0,9.4,.16,.16);
  const sg=new THREE.Mesh(new THREE.BoxGeometry(6,1.1,.08),new THREE.MeshStandardMaterial({map:textTex(["STAN'S SCRAP",'FINDERS KEEPERS'],768,140,'#d8b23a','#2a2318'),roughness:.7}));sg.position.set(84,3.65,z0-.05);sg.castShadow=true;scene.add(sg);sg.rotation.y=Math.PI;
  // crushed car stacks along the back and side
  const crushed=(x,y,z,ry,c)=>{const w=1.75,l=3.7;let yy=y;for(let k=0;k<4;k++){const h=.1+r()*.12;gb.box(k%2?'rust':'paint',k%2?'#a79c92':c,x+(r()-.5)*.14,yy+h/2,z+(r()-.5)*.14,l-r()*.4,h,w-r()*.25,(r()-.5)*.05,ry,(r()-.5)*.06);yy+=h*.92}for(const a of[-1.2,1.2])gb.cyl('rubber','#1e1e1e',x+Math.cos(ry)*a,y+.25,z-Math.sin(ry)*a,.3,.3,1.8,14,Math.PI/2,ry,0);for(let k=0;k<5;k++)gb.box('chrome','#999',x+(r()-.5)*2.6,y+.2+r()*.3,z+(r()-.5)*1.7,.5*r()+.1,.04,.06,r(),r()*3,r())};
  const cc=['#7c1f1f','#27445c','#7a7d78','#b48a2a','#2e4a35','#d5d2c8','#4d3a5c'];
  [[69,42,5],[74.5,43.5,4],[80,43.5,5],[86,43.6,3],[67,35,3],[67,28.5,4]].forEach(([x,z,n],i)=>{const ry=i>3?1.57:(r()-.5)*.2;for(let k=0;k<n;k++)crushed(x,k*.58,z,ry+(r()-.5)*.12,cc[(i*3+k)%7]);staticBox(x,n*.29,z,3.7,n*.58,1.8,ry)});
  // tyre stacks
  for(const[x,z,n]of[[99,12,6],[99.9,12.9,4],[98,12.2,3],[66,12,5],[67,12.4,3]]){for(let k=0;k<n;k++){gb.tor('rubber','#232323',x+(r()-.5)*.08,.13+k*.23,z+(r()-.5)*.08,.25,.115,Math.PI/2)}staticCyl(x,n*.115,z,.36,n*.23)}
  // rummage piles
  for(const[x,z,s]of[[72,20,2.4],[90,35,2.8],[97,24,2.3],[74,33,2.6],[98,42,2.6],[82,28,2]]){
    gb.add('rust',new THREE.SphereGeometry(1,18,10,0,6.3,0,1.57).scale(s,s*.42,s),'#7d7166',mat4(x,0,z));
    for(let k=0;k<70;k++){const a=r()*6.28,q=Math.sqrt(r())*s*1.05,y=Math.max(.06,s*.42*Math.sqrt(Math.max(0,1-(q/s)**2))),t=r(),px=x+Math.cos(a)*q,pz=z+Math.sin(a)*q,e=[(r()-.5)*1.2,r()*6,(r()-.5)*1.2];
      if(t<.3)gb.box('rust',['#b7a898','#9a8d80','#cfc4b8'][k%3],px,y,pz,.3+r()*.9,.03,.2+r()*.5,...e);else if(t<.5)gb.cyl('metal',['#b8b2aa','#7d8286','#94603f'][k%3],px,y+.05,pz,.03+r()*.04,.03+r()*.04,.6+r()*1.1,10,...e);else if(t<.62)gb.tor('rubber','#262626',px,y,pz,.22,.1,1.57+e[0]*.5,0,e[2]);else if(t<.75)gb.box('wood',['#a08a6c','#7b6a55'][k%2],px,y,pz,.8+r(),.03,.12,...e);else if(t<.87)gb.box('paint',cc[k%7],px,y,pz,.3+r()*.5,.05+r()*.2,.3+r()*.3,...e);else gb.cyl('rust','#a79a8e',px,y+.1,pz,.14,.14,.3+r()*.2,16,...e)}
    staticCyl(x,s*.13,z,s*.85,s*.26);staticCyl(x,s*.26,z,s*.55,s*.4);piles.push({pos:new THREE.Vector3(x,.7,z),s,ready:0});
  }
  // office container
  gb.box('paint','#2f5f6b',94,1.35,17.6,6,2.6,2.5);for(let i=0;i<24;i++)gb.box('paint','#2b5762',91.12+i*.25,1.35,18.86,.12,2.4,.06);gb.box('trim','#e8e6df',92.6,1.15,18.9,.9,2,.08);gb.box('glass','#fff',95.2,1.6,18.9,1.4,.8,.08);for(const x of[91,97])for(const z of[16.35,18.85])gb.box('paint','#274f59',x,1.35,z,.16,2.7,.16);staticBox(94,1.35,17.6,6,2.7,2.5);
  scene.add(gb.build());
}
// ---------- ground mask, shared by grass and the map
export const MASK={x0:-125,z0:-62,w:250,h:124,px:8};
function mask(){const c=document.createElement('canvas');c.width=MASK.w*MASK.px;c.height=MASK.h*MASK.px;const x=c.getContext('2d');x.fillStyle='#f00';x.fillRect(0,0,c.width,c.height);x.fillStyle='#000';for(const h of hard)x.fillRect((h[0]-MASK.x0)*MASK.px,(h[1]-MASK.z0)*MASK.px,(h[2]-h[0])*MASK.px,(h[3]-h[1])*MASK.px);const t=new THREE.CanvasTexture(c);t.flipY=false;t.generateMipmaps=false;t.minFilter=THREE.LinearFilter;return t}
