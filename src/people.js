// Neighbours, their cars, through traffic and the delivery van.
import * as THREE from 'three';
import {GB,M,rng} from './gfx.js';
import {RAPIER,world,GRP} from './physics.js';
import {LOTS,HOME,toWorld,FLOOR,DOOR_X,DRIVE_X} from './layout.js';
import {S,emit,mail,spend} from './state.js';
import {replant,trees} from './nature.js';
import {sfx} from './audio.js';
export const npcs=[],cars=[];
export const moveCars=f=>{for(const c of cars)if(c.g.visible)c.slide(f)}; // spread a car's move over this frame's physics steps
let scene;const R=Math.random,rnd=(a,b)=>a+R()*(b-a),pick=a=>a[Math.floor(R()*a.length)];
// ---------------- cars
const KIND={sedan:{L:4.5,W:1.8,hood:.9,belt:.98,tail:1.0,roof:1.42,g:[-.95,-.35,.75,1.45]},suv:{L:4.6,W:1.9,hood:1.05,belt:1.12,tail:1.12,roof:1.74,g:[-2.05,-1.9,.7,1.25],lift:.1},pickup:{L:5.3,W:1.95,hood:1.12,belt:1.16,tail:1.12,roof:1.82,g:[-.55,-.45,.75,1.3],lift:.14,bed:1},van:{L:5.6,W:2.05,hood:1.15,belt:1.25,tail:1.2,roof:2.5,g:[-2.7,-2.68,1.35,2.05],lift:.1,van:1}};
function carMesh(kind,color){
  const k=KIND[kind],gb=new GB(),h=k.L/2,lift=k.lift||0,wr=.34+lift*.35,wz=k.L*.3,b=.3+lift,W=k.W-.16;
  const s=new THREE.Shape();s.moveTo(-h+.1,b);s.lineTo(-wz-wr-.06,b);s.absarc(-wz,b,wr+.06,Math.PI,0,true);s.lineTo(wz-wr-.06,b);s.absarc(wz,b,wr+.06,Math.PI,0,true);s.lineTo(h-.1,b);s.quadraticCurveTo(h,b+.05,h,b+.25);s.quadraticCurveTo(h-.02,k.hood-.08,h-.3,k.hood-.03);s.lineTo(k.g[3],k.belt);s.lineTo(k.g[0],k.tail);s.lineTo(-h+.12,k.tail-.03);s.quadraticCurveTo(-h,k.tail-.06,-h,k.tail-.3);s.lineTo(-h,b+.15);s.closePath();
  const ex=(sh,w,bev,seg=3)=>new THREE.ExtrudeGeometry(sh,{depth:w-bev*2,bevelEnabled:true,bevelSize:bev,bevelThickness:bev,bevelSegments:seg,curveSegments:12}).translate(0,0,-(w-bev*2)/2).rotateY(-Math.PI/2);
  gb.add('paint',ex(s,k.W,.07),color);
  const gs=new THREE.Shape(),[g0,g1,g2,g3]=k.g;gs.moveTo(g0,k.belt-.03);gs.lineTo(g1,k.roof-.05);gs.quadraticCurveTo((g1+g2)/2,k.roof+.03,g2,k.roof-.05);gs.lineTo(g3,k.belt-.03);gs.closePath();
  if(k.van)gb.add('paint',ex(gs,W,.06),color);else gb.add('glass',ex(gs,W-.1,.05),'#fff');
  if(k.van){const w=new THREE.Shape();w.moveTo(1.42,k.belt+.02);w.lineTo(1.24,k.belt+.7);w.lineTo(.75,k.belt+.7);w.lineTo(.75,k.belt+.02);w.closePath();gb.add('glass',ex(w,W+.04,.01,1),'#fff');gb.box('glass','#fff',0,(k.belt+k.roof)/2-.12,(g2+g3)/2+.06,W-.24,.95,.03,-Math.atan2(g3-g2,k.roof-k.belt))}
  else{gb.box('paint',color,0,k.roof-.005,(g1+g2)/2,W-.2,.05,g2-g1+.1);const pil=(za,zb)=>{const l=Math.hypot(zb-za,k.roof-k.belt),a=Math.atan2(zb-za,k.roof-k.belt);for(const x of[-1,1])gb.box('paint',color,x*(W/2-.06),(k.belt+k.roof)/2-.03,(za+zb)/2,.05,l,.09,a)};pil(g0,g1);pil(g3,g2);pil((g0+g3)/2-.15,(g1+g2)/2-.1)}
  if(k.bed){gb.box('rubber','#1b1d1f',0,k.tail+.002,(-h+g0)/2,k.W-.3,.02,h+g0-.25);for(const x of[-1,1])gb.box('paint',color,x*(k.W/2-.1),k.tail+.1,(-h+g0)/2,.09,.22,h+g0-.08);gb.box('paint',color,0,k.tail+.1,-h+.08,k.W-.12,.22,.08)}
  for(const x of[-1,1]){gb.box('glow','#fff',x*(k.W/2-.3),k.hood-.24,h-.005,.34,.13,.06);gb.box('paint','#8e1512',x*(k.W/2-.24),k.tail-.24,-h+.0,.3,.16,.06);gb.box('paint',color,x*(k.W/2+.05),k.belt+.08,g3-.25,.18,.13,.1);for(const z of[.35,-.75])if(!k.van&&!(k.bed&&z<0))gb.box('chrome','#bbb',x*(k.W/2+.005),k.belt-.14,z,.02,.03,.16);gb.box('rubber','#25282a',x*(k.W/2-.02),b+.07,0,.06,.1,wz*2-wr*2-.2)}
  gb.box('rubber','#151718',0,k.hood-.28,h,.62,.16,.05);gb.box('rubber','#202325',0,b+.08,h-.01,k.W-.2,.17,.08);gb.box('rubber','#202325',0,b+.08,-h+.01,k.W-.2,.17,.08);gb.box('trim','#eceae0',0,b+.26,-h-.01,.42,.14,.03);
  const g=gb.build(),wheels=[];const wg=new GB();wg.cyl('rubber','#1c1d1f',0,0,0,wr,wr,.22,26,0,0,Math.PI/2);wg.tor('rubber','#202224',.1,0,0,wr-.05,.05,0,Math.PI/2);for(const s of[-1,1]){wg.cyl('chrome','#b4b9bd',s*.108,0,0,wr*.64,wr*.64,.02,22,0,0,Math.PI/2);for(let i=0;i<5;i++)wg.box('rubber','#2a2c2e',s*.12,Math.cos(i*1.257)*wr*.42,Math.sin(i*1.257)*wr*.42,.01,wr*.28,wr*.16,-i*1.257)}
  const wm=wg.build();for(const x of[-1,1])for(const z of[-1,1]){const w=wm.clone();w.position.set(x*(k.W/2-.1),wr,z*wz);g.add(w);wheels.push(w)}
  if(kind==='van'){const c=document.createElement('canvas');c.width=512;c.height=160;const x=c.getContext('2d');x.fillStyle='#f0a321';x.fillRect(0,0,512,160);x.fillStyle='#22262a';x.font='800 78px system-ui';x.textAlign='center';x.fillText('PartsBay',256,86);x.font='600 34px system-ui';x.fillText('probably on time',256,132);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;const m=new THREE.MeshStandardMaterial({map:t,roughness:.4});for(const s of[-1,1]){const p=new THREE.Mesh(new THREE.PlaneGeometry(2.6,.8),m);p.position.set(s*(W/2+.012),1.72,-1.05);p.rotation.y=s*Math.PI/2;g.add(p)}}
  return{g,wheels,k,wr};
}
const groundY=z=>{const a=Math.abs(z);return a<4?-.08:a<6?-.08+(a-4)/2*.11:.03};
class Car{
  constructor(kind,color){Object.assign(this,carMesh(kind,color));this.kind=kind;this.x=0;this.z=0;this.yaw=0;this.v=0;scene.add(this.g);this.body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());const k=this.k;world.createCollider(RAPIER.ColliderDesc.cuboid(k.W/2,.45,k.L/2).setTranslation(0,.75,0).setCollisionGroups(GRP.CAR),this.body);world.createCollider(RAPIER.ColliderDesc.cuboid(k.W/2-.1,(k.roof-1)/2,(k.g[2]-k.g[0])/2).setTranslation(0,(k.roof+1)/2,(k.g[2]+k.g[0])/2).setCollisionGroups(GRP.CAR),this.body);cars.push(this)}
  put(x,z,yaw){this.x=x;this.z=z;this.yaw=yaw;this.path=null;this.v=0;this.sync(1);const y=groundY(z);this.body.setTranslation({x,y,z},true);this.body.setRotation({x:0,y:Math.sin(yaw/2),z:0,w:Math.cos(yaw/2)},true);this.show(true)}
  show(v){this.g.visible=v;this.body.setEnabled(v)}
  sync(){const y=groundY(this.z);this.g.position.set(this.x,y,this.z);this.g.rotation.y=this.yaw}
  slide(f){const t=this.body.translation(),r=this.body.rotation(),y=groundY(this.z),m=(a,b)=>a+(b-a)*f;this.body.setNextKinematicTranslation({x:m(t.x,this.x),y:m(t.y,y),z:m(t.z,this.z)});const s=Math.sin(this.yaw/2),c=Math.cos(this.yaw/2),g=r.y*s+r.w*c<0?-1:1,a=m(r.y,s*g),b=m(r.w,c*g),l=Math.hypot(a,b)||1;this.body.setNextKinematicRotation({x:0,y:a/l,z:0,w:b/l})}
  follow(pts,speed,rev,done){const c=new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(p[0],0,p[1])),false,'centripetal');this.path={c,L:c.getLength(),d:0,speed,rev,done}}
  update(dt,blockers){const p=this.path;if(!p)return;const left=p.L-p.d,sg=p.rev?-1:1,fx=Math.sin(this.yaw)*sg,fz=Math.cos(this.yaw)*sg;let want=Math.min(p.speed,Math.sqrt(Math.max(.05,left)*5)+.25);
    if(p.through)want=p.speed;let stop=false;for(const b of blockers){if(b===this||b.hidden)continue;const dx=b.x-this.x,dz=b.z-this.z,a=dx*fx+dz*fz,s=Math.abs(dx*fz-dz*fx);if(a>0&&a<this.k.L/2+(b.k?b.k.L/2+2:2)+this.v*.7&&s<(b.k?1.7:1.5)){want=0;stop=true;if(b.player&&!this.honk){this.honk=4;sfx('horn')}}}
    if(this.honk>0)this.honk=Math.max(0,this.honk-dt);
    this.stuck=stop?(this.stuck||0)+dt:0;if(this.stuck>9&&!blockers[0].near?.(this))want=1.5;
    this.v+=Math.max(-14*dt,Math.min(4*dt,want-this.v));this.v=Math.max(0,this.v);p.d+=this.v*dt;const t=Math.min(1,p.d/p.L),q=p.c.getPointAt(t),a=p.c.getTangentAt(t);this.x=q.x;this.z=q.z;this.yaw=Math.atan2(a.x*sg,a.z*sg);for(const w of this.wheels)w.rotation.x+=this.v*sg*dt/this.wr;this.sync();if(t>=.999){this.path=null;this.v=0;p.done?.()}}
}
// ---------------- people
const SKIN=['#e3b18f','#c98f6b','#8a5a3c','#f0c6a8','#6b4430'],HAIR=['#3a2a1f','#b9b4ab','#6b3f22','#1d1a18','#c8a262','#8c8c8c'];
function personMesh(i,name){
  const r=rng(i*97+13),skin=SKIN[i%5],hair=HAIR[(i*5+1)%6],top=['#7b3f3a','#37536b','#c7a13f','#4a6b4c','#e2ded3','#6b4d74','#b5653a','#35404a','#8ba3a8'][i%9],leg=['#39424f','#6d6250','#2b2e33','#7a7f84'][i%4],fem=/a$|y$/.test(name)&&!/Hank/.test(name),J={},root=new THREE.Group();
  const grp=(p,x,y,z,f)=>{const g=new THREE.Group();g.position.set(x,y,z);const gb=new GB();f(gb);g.add(gb.build());p.add(g);return g},cap=(gb,m,c,x,y,z,r0,l,sx=1,sz=1)=>gb.add(m,new THREE.CapsuleGeometry(r0,l,6,14).scale(sx,1,sz).translate(x,y,z),c);
  J.hips=grp(root,0,.92,0,g=>{cap(g,'fabric',leg,0,.02,0,.13,.06,1.22,.95);g.cyl('rubber','#2a211a',0,.085,0,.15,.155,.035,20)});
  J.torso=grp(J.hips,0,.1,0,g=>{cap(g,'fabric',top,0,.2,0,.15,.2,1.14,.8);cap(g,'fabric',top,0,.36,0,.14,.06,1.36,.78);if(fem)cap(g,'fabric',top,0,.02,0,.14,.04,1.15,.95);else if(i%3===0)g.sph('fabric',top,0,.12,.07,.15,1.05,1,.8);g.cyl('plastic',skin,0,.52,0,.05,.058,.1,14)});
  J.head=grp(J.torso,0,.58,0,g=>{g.sph('plastic',skin,0,.12,0,.108,.92,1.18,1.02,24);g.sph('plastic',skin,0,.045,.025,.076,.95,.85,1,18);g.sph('plastic',skin,0,.105,.112,.019,.8,1.3,1);for(const s of[-1,1]){g.sph('plastic',skin,s*.1,.11,0,.024,.5,1.2,1);g.sph('trim','#f7f5f0',s*.038,.135,.093,.0155,1,.52,.7);g.sph('rubber','#2a201a',s*.038,.135,.1025,.0075);g.sph('plastic',skin,s*.038,.143,.0945,.0175,1,.42,.75)}g.box('plastic','#9b5148',0,.052,.099,.042,.008,.012);
    g.add('fabric',new THREE.SphereGeometry(.118,22,14,0,6.3,0,fem?1.75:1.45).scale(.95,1.12,1.06).rotateX(-.42).translate(0,.135,-.012),hair);if(fem){g.sph('fabric',hair,0,.06,-.07,.1,1.05,1.5,.6);g.sph('fabric',hair,0,.0,-.075,.085,1.05,1.3,.5)}if(i%4===1){g.cyl('fabric','#3c5a48',0,.21,-.01,.1,.118,.09,20);g.box('fabric','#3c5a48',0,.18,.13,.15,.014,.11,.12)}if(i%5===2)for(const s of[-1,1])g.tor('rubber','#222',s*.038,.135,.108,.024,.0035)});
  J.brow=[-1,1].map(s=>{const g=grp(J.head,s*.038,.168,.1,b=>b.box('fabric',hair,0,0,0,.034,.007,.01));return g});
  J.arm=[-1,1].map(s=>{const a=grp(J.torso,s*.2,.41,0,g=>{g.sph('fabric',top,0,-.01,0,.062,1,1,.95);cap(g,'fabric',top,0,-.12,0,.05,.18)});a.fore=grp(a,0,-.27,0,g=>{const sl=i%2;cap(g,sl?'fabric':'plastic',sl?top:skin,0,-.1,0,.04,.16);g.sph('plastic',skin,0,-.245,.005,.043,.75,1.25,1)});return a});
  J.leg=[-1,1].map(s=>{const a=grp(J.hips,s*.085,-.02,0,g=>{cap(g,'fabric',leg,0,-.2,0,.075,.28)});a.shin=grp(a,0,-.42,0,g=>{cap(g,'fabric',leg,0,-.18,0,.056,.27);g.sph('rubber','#2c2621',0,-.43,.045,.07,.72,.55,1.7)});return a});
  root.scale.setScalar(.95+r()*.1);return{root,J};
}
const HI=['Morning, neighbour.','Lovely weather for it.','You always home?','What do you actually do all day?','Did you see the bins went out late?','Nice pile of junk you have there.','Working hard or hardly working?','My cousin works from home too. Allegedly.','That thing in your garden legal?','I heard hammering. Again.'];
const MAD=[['Oi! That is MY tree!','I water that tree every day!','You cannot just chop down a tree!'],['AGAIN?! What is WRONG with you?','I am writing this down!','I have a LIST and you are on it!'],['That is IT. I am calling the association!','Enjoy your FINE!','I know where you live! It is THERE!']];
class Npc{
  constructor(l){Object.assign(this,personMesh(l.i,l.name),{lot:l,name:l.name,q:[],hidden:false,mad:0,ph:R()*6,say:null,yaw:0,sp:0,pitch:/a$|y$/.test(l.name)&&l.name!=='Hank'?1.5:.85});scene.add(this.root);[this.x,this.z]=toWorld(l,rnd(-6,0),rnd(9,12));this.y=0;this.car=null}
  P(lx,lz){return toWorld(this.lot,lx,lz)}
  walk(pts,sp=1.35){for(const p of pts)this.q.push({t:'walk',p,sp});return this}
  do(f){this.q.push({t:'do',f});return this}wait(s,pose){this.q.push({t:'wait',s,pose});return this}
  toHome(){return this.walk([this.P(DOOR_X,12.5),this.P(DOOR_X,15.4),this.P(DOOR_X,16.6)]).do(()=>this.hide(true))}
  hide(v){this.hidden=v;this.root.visible=!v}
  outDoor(){[this.x,this.z]=this.P(DOOR_X,16.6);this.hide(false);sfxNear(this,'door');return this.walk([this.P(DOOR_X,15.4),this.P(DOOR_X,12.5)])}
  plan(){const home=this.hidden,c=this.car,r=R();if(home&&!this.away){this.outDoor()}
    if(r<.36&&c&&!c.path&&c.parked){this.walk([this.P(DOOR_X+4,11.5),this.P(DRIVE_X-1.7,14)]).do(()=>{this.hide(true);this.away=true;leave(c,this.lot)}).wait(rnd(22,60)).do(()=>arrive(c,this.lot,()=>{[this.x,this.z]=this.P(DRIVE_X-1.7,14);this.hide(false);this.away=false})).do(()=>{}).q.push({t:'until',f:()=>!this.away});this.walk([this.P(DRIVE_X-3,12)]).toHome().wait(rnd(8,25))}
    else if(r<.72){const s=this.lot.s,d=R()<.5?-1:1,far=Math.max(-56,Math.min(76,this.lot.x+d*rnd(18,55)));this.walk([this.P(DOOR_X,7.4),[far,s*7.2+rnd(-.4,.4)]]).wait(rnd(2,6),'look').walk([this.P(DOOR_X,7.2)]);if(R()<.6)this.toHome().wait(rnd(8,25))}
    else if(r<.88){this.walk([this.P(rnd(-8,-4),rnd(9.5,13))]).wait(rnd(6,14),'water').walk([this.P(rnd(-5,3),rnd(9.5,12.5))]).wait(rnd(5,10),'look')}
    else{this.walk([this.P(4.6,8.3),this.P(4.7,6.2)]).wait(3,'use');this.toHome().wait(rnd(10,25))}}
  anger(tree){const n=S.anger[this.name]=(S.anger[this.name]||0)+1,lv=Math.min(2,n-1);this.tree=tree;this.madLv=lv;if(this.away){mail(this.name,'My tree','I am not even home and I can feel that you cut down my tree.\n\n'+this.name);return}
    if(this.hidden)this.q=[],this.outDoor();else this.q=[];this.q.push({t:'chase',s:7+lv*3,sp:3.4});this.do(()=>{this.mad=0;if(lv===2){const f=Math.min(40,Math.floor(S.money));spend(f);S.fines+=f;S.anger[this.name]=0;mail('Maple Row Homeowners Association','Notice of fine: $'+f,`Dear resident,\n\n${this.name} reports that you removed a street tree that was not yours. This is the third time.\n\nA fine of $${f} has been taken from your account. The tree has been replaced. Please admire it with your eyes only.\n\nThe Committee`);emit('toast',`Fined $${f} by the homeowners association`,'bad');sfx('bad')}});
    this.walk([[tree.x+.9,tree.z+.2*this.lot.s]],2.2).wait(3.5,'use').do(()=>{replant(tree);this.speak('There. Good as new.')}).wait(1.5,'look').walk([this.P(DOOR_X,9)]).toHome().wait(12)}
  speak(t,s=3.6){this.say={t,s};if(!this.hidden)sfxNear(this,this.mad?'grumble':'hi',this.pitch)}
  greet(){this.greetT=6;this.speak(this.mad?pick(MAD[this.madLv]):pick(HI))}
  update(dt,pl){if(this.say&&(this.say.s-=dt)<=0)this.say=null;if(this.greetT>0)this.greetT-=dt;let mv=0,pose=null,face=null;const t=this.q[0];
    if(!t)this.plan();else if(t.t==='do'){this.q.shift();t.f()}else if(t.t==='until'){if(t.f())this.q.shift()}
    else if(t.t==='wait'){t.s-=dt;pose=t.pose;if(t.s<=0)this.q.shift()}
    else if(t.t==='walk'){mv=t.sp;if(this.step(t.p[0],t.p[1],t.sp,dt)<.25)this.q.shift()}
    else if(t.t==='chase'){this.mad=1;t.s-=dt;const d=Math.hypot(pl.x-this.x,pl.z-this.z);face=pl;if(d>2.1&&Math.abs(pl.z)<14&&pl.x<62){mv=t.sp;this.step(pl.x,pl.z,t.sp,dt)}else pose='rage';this.talk=(this.talk||0)-dt;if(this.talk<=0){this.talk=2.7;this.speak(pick(MAD[this.madLv]),2.5)}if(t.s<=0)this.q.shift()}
    if(this.hidden)return;const near=Math.hypot(pl.x-this.x,pl.z-this.z);if(near<4&&!this.mad&&!(this.greetT>0)&&!this.met&&R()<dt*.5){this.met=30;this.greet()}if(this.met>0)this.met-=dt;else this.met=0;
    if(near<.75&&near>.01){this.x-=(pl.x-this.x)/near*dt*1.6;this.z-=(pl.z-this.z)/near*dt*1.6}if(!mv&&near<4.5)face=pl;if(face){const a=Math.atan2(face.x-this.x,face.z-this.z);this.turn(a,dt)}
    const az=Math.abs(this.z),lx=(this.x-this.lot.x)*this.lot.s,onPorch=Math.abs(lx-DOOR_X)<2.6&&az>14.8;let y=onPorch?FLOOR:Math.abs(lx-DOOR_X)<1.4&&az>13.7?FLOOR*(az-13.7)/1.1:groundY(this.z);this.y+=(y-this.y)*Math.min(1,dt*12);
    this.sp+=(mv-this.sp)*Math.min(1,dt*8);this.ph+=dt*(this.sp*3.6+.001);this.anim(dt,pose)}
  turn(a,dt){let d=a-this.yaw;d=Math.atan2(Math.sin(d),Math.cos(d));this.yaw+=d*Math.min(1,dt*7)}
  step(tx,tz,sp,dt){let dx=tx-this.x,dz=tz-this.z;const d=Math.hypot(dx,dz)||1;dx/=d;dz/=d;for(const t of trees){const ax=this.x-t.x,az=this.z-t.z,e=Math.hypot(ax,az);if(e<1.1&&e>.01&&d>1.3){dx+=(ax/e-dz*.8)*(1.1-e)*2;dz+=(az/e+dx*.8)*(1.1-e)*2}}const n=Math.hypot(dx,dz)||1,k=Math.min(d,sp*dt);this.x+=dx/n*k;this.z+=dz/n*k;this.turn(Math.atan2(dx,dz),dt);return d}
  anim(dt,pose){const J=this.J,s=Math.min(1,this.sp/1.35),run=Math.max(0,this.sp-1.6)/1.8,p=this.ph,k=Math.min(1,dt*10),L=(o,ax,v)=>{o.rotation[ax]+=(v-o.rotation[ax])*k},T=performance.now()/1000+this.lot.i;
    this.root.position.set(this.x,this.y+Math.abs(Math.sin(p))*.035*s-.012*s,this.z);this.root.rotation.y=this.yaw;
    [0,1].forEach(i=>{const m=Math.sin(p+i*Math.PI),amp=.52+run*.4;L(J.leg[i],'x',-m*amp*s);L(J.leg[i].shin,'x',Math.max(0,Math.cos(p+i*Math.PI))*(.75+run*.7)*s+.03);let ax=m*(.42+run*.5)*s+Math.sin(T*1.3)*.02,az=(i?1:-1)*.09,fx=-.22-run*1.1*s;
      if(pose==='rage'){ax=i?-2.3+Math.sin(T*14)*.45:-.5+Math.sin(T*9)*.3;fx=i?-.9:-1.5}if(pose==='water'&&i){ax=-.75+Math.sin(T)*.1;fx=-.5}if(pose==='use'){ax=-.95+Math.sin(T*5+i)*.16;fx=-.6}L(J.arm[i],'x',ax);L(J.arm[i],'z',az);L(J.arm[i].fore,'x',fx)});
    L(J.torso,'x',pose==='use'?.35:.03+run*.16+(this.mad?.1:0));L(J.torso,'y',Math.sin(p)*.08*s);L(J.head,'y',pose==='look'?Math.sin(T*.8)*.6:0);L(J.head,'x',pose==='rage'?Math.sin(T*8)*.08:0);J.brow.forEach((b,i)=>{b.rotation.z=(this.mad?.55:-.06)*(i?1:-1);b.position.y=.168-(this.mad?.008:0)})}
}
let ear={x:0,z:0};const sfxNear=(o,n,a)=>{if(Math.hypot(ear.x-o.x,ear.z-o.z)<16)sfx(n,a)};
// ---------------- driving routines (right-hand traffic)
const parkYaw=l=>l.s>0?0:Math.PI;
function leave(c,l){const s=l.s,[x,z]=toWorld(l,DRIVE_X,15.5);c.parked=false;c.v=0;const lane=-2;c.follow(s>0?[[x,z],[x,8],[x,3.4],[x+1.8,-.6],[x+6,lane]]:[[x,z],[x,-9],[x+.6,-5],[x+3,-2.7],[x+7,lane]],2.8,true,()=>{c.follow([[c.x,lane],[c.x-20,lane],[-165,lane]],10.5,false,()=>c.show(false));c.path.through=true})}
function arrive(c,l,done){const s=l.s,[x,z]=toWorld(l,DRIVE_X,15.5);c.put(-165,2,Math.PI/2);c.follow([[-165,2],[x-22,2],[x-9,2]],10.5,false,()=>{c.follow(s>0?[[c.x,2],[x-4,2.3],[x-.7,5],[x,9],[x,z]]:[[c.x,2],[x-4.5,1.6],[x-.9,-2.4],[x,-7],[x,z]],4.2,false,()=>{c.parked=true;done()});c.v=3})}
let van,through=[],nextCar=6;
export function deliver(onDrop){ // PartsBay van
  van.busy=true;van.put(-165,2,Math.PI/2);const [x]=toWorld(HOME,DRIVE_X,0);van.follow([[-165,2],[x-20,2],[x-1.5,2.2]],13,false,()=>{sfxNear(van,'horn');setTimeout(()=>{onDrop();van.follow([[van.x,2.2],[van.x+15,2],[165,2]],11,false,()=>{van.show(false);van.busy=false});van.path.through=true},2200)})}
export const vanBusy=()=>van.busy;
export function buildPeople(sc){scene=sc;
  for(const l of LOTS){if(l.player)continue;const n=new Npc(l),c=new Car(l.kind,l.car),[x,z]=toWorld(l,DRIVE_X,15.5);c.put(x,z,parkYaw(l));c.parked=true;n.car=c;npcs.push(n);if(l.i%3===0){n.hide(true);n.wait(rnd(4,20))}}
  van=new Car('van','#efeeea');van.show(false);for(const[k,c]of[['sedan','#5a6670'],['suv','#a8a08f'],['pickup','#7a2f22']]){const t=new Car(k,c);t.show(false);through.push(t)}}
export function updatePeople(dt,pl){ear=pl;const me={x:pl.x,z:pl.z,player:true,hidden:Math.abs(pl.y)>3,near:c=>Math.hypot(c.x-pl.x,c.z-pl.z)<7},bl=[me,...npcs.filter(n=>!n.hidden),...cars.filter(c=>c.g.visible&&(c.path||Math.abs(c.z)<5))];
  for(const n of npcs)n.update(dt,pl);for(const c of cars)if(c.g.visible)c.update(dt,bl);
  nextCar-=dt;if(nextCar<0){nextCar=rnd(9,24);const c=through.find(c=>!c.g.visible);if(c){const e=R()<.5;c.put(e?-165:165,e?2:-2,e?Math.PI/2:-Math.PI/2);c.follow(e?[[-165,2],[0,2],[165,2]]:[[165,-2],[0,-2],[-165,-2]],rnd(9,12),false,()=>c.show(false));c.path.through=true;c.v=9}}}
export function treeFelled(t){if(t.lot.player)return false;npcs.find(n=>n.lot===t.lot)?.anger(t);return true}
export function warn(t){if(t.lot.player)return;const n=npcs.find(n=>n.lot===t.lot);if(n&&!n.hidden&&!n.mad){n.speak('Hey! Hands off that tree!');}}
