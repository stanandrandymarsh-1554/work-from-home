import * as THREE from 'three';
import {GB,M,manager} from './gfx.js';
import handsUrl from './hands.bin?url';
import {RAPIER,world,GRP} from './physics.js';
import {body,colMap,drawnPose,drive} from './build.js';
import {PARTS} from './parts.js';
import {sfx} from './audio.js';
const V=THREE.Vector3;
export const P={pos:new V(-2,.95,31),was:new V(-2,.95,31),yaw:Math.PI,pitch:-.08,vy:0,ground:false,body:null,col:null,ctl:null,bob:0,sp:0};
export const EYE=.72;let hand,mug,axe,swing=0,fpA;
// MakeHuman's right hand (CC0), posed, simplified and gloved by tools/make_hands.py
async function loadHands(to){manager.itemStart('hands');try{let b;if(handsUrl.startsWith('data:')){const t=atob(handsUrl.slice(handsUrl.indexOf(',')+1));const u=new Uint8Array(t.length);for(let i=0;i<t.length;i++)u[i]=t.charCodeAt(i);b=u.buffer}else b=await(await fetch(handsUrl)).arrayBuffer();
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.8,envMapIntensity:.7}),knit=new THREE.Color('#565a5e'),dip=new THREE.Color('#2b6a86'),cc=new THREE.Color();let o=0;
  for(const[g,x,y,z]of to){const d=new DataView(b,o,8),n=d.getUint32(0,true),t=d.getUint32(4,true);o+=8;const p=new Int16Array(b,o,n*3),nn=new Int8Array(b,o+n*6,n*3),k=new Uint8Array(b,o+n*9,n),col=new Float32Array(n*3);for(let i=0;i<n;i++)cc.lerpColors(knit,dip,k[i]/255).toArray(col,i*3);o+=Math.ceil(n*10/4)*4;const ix=new Uint16Array(b,o,t*3);o+=Math.ceil(t*6/4)*4;
    const G=new THREE.BufferGeometry();G.setAttribute('position',new THREE.BufferAttribute(Float32Array.from(p,v=>v/1e5),3));G.setAttribute('color',new THREE.BufferAttribute(col,3));G.setAttribute('normal',new THREE.BufferAttribute(Float32Array.from(nn,v=>v/127),3));G.setIndex(new THREE.BufferAttribute(ix.slice(),1));const m=new THREE.Mesh(G,mat);m.position.set(x,y,z);m.frustumCulled=false;g.add(m)}
}catch(e){console.warn('hands',e)}manager.itemEnd('hands')}
function sleeve(g,w,a){ // knitted jumper: ribbed cuff, soft folds
  const W=new V(...w),d=new V(...a).sub(W),ax=d.clone().normalize(),u=new V(0,1,0).addScaledVector(ax,-ax.y).normalize(),v=new V().crossVectors(ax,u),N=56,K=60,pos=[],uv=[],ix=[];
  for(let k=0;k<=K;k++){const t=k/K,s=.024+t*.45,cuff=t<.13;for(let i=0;i<=N;i++){const q=i/N*Math.PI*2;let r=cuff?.0335+.0011*Math.abs(Math.sin(q*22)):.0385+t*.03+.0032*Math.sin(t*46+Math.sin(q*2)*1.5+q)*(1-t*.5)+.0022*Math.sin(t*83+q*3);if(!cuff&&t<.2)r=Math.max(.034,r*(.86+(t-.13)*2));if(k===0)r=.029;const p=W.clone().addScaledVector(ax,s-(k===0?-.004:0)).addScaledVector(u,Math.cos(q)*r-t*t*.02).addScaledVector(v,Math.sin(q)*r);pos.push(p.x,p.y,p.z);uv.push(q*.045,s)}}
  for(let k=0;k<K;k++)for(let i=0;i<N;i++){const a=k*(N+1)+i;ix.push(a,a+N+1,a+1,a+1,a+N+1,a+N+2)}
  const G=new THREE.BufferGeometry();G.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));G.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));G.setIndex(ix);G.computeVertexNormals();const b=new GB();b.add('linen',G,'#9aa1a8');const m=b.build(false).children[0];m.material=m.material.clone();m.material.side=THREE.DoubleSide;g.add(m)}
function label(x,y,z,r){const c=document.createElement('canvas');c.width=512;c.height=256;const k=c.getContext('2d');k.fillStyle='#b5382c';k.textAlign='center';k.font='800 74px system-ui';k.fillText('WORLD\u2019S',256,84);k.fillText('OKAYEST',256,156);k.font='700 44px system-ui';k.fillText('EMPLOYEE',256,212);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,.05,30,1,true,-1.5,1.3),new THREE.MeshStandardMaterial({map:t,transparent:true,roughness:.35}));m.position.set(x,y,z);return m}
export function initPlayer(camera){
  P.body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(P.pos.x,P.pos.y,P.pos.z));P.col=world.createCollider(RAPIER.ColliderDesc.capsule(.58,.28).setCollisionGroups(GRP.PLAYER),P.body);body.h=P.col.handle;
  const c=P.ctl=world.createCharacterController(.02);c.enableAutostep(.36,.12,true);c.enableSnapToGround(.3);c.setMaxSlopeClimbAngle(.95);c.setApplyImpulsesToDynamicBodies(true);c.setCharacterMass(8);
  hand=new THREE.Group();camera.add(hand);
  mug=new THREE.Group();axe=new THREE.Group();axe.visible=false;
  { const m=new GB(),x=-.078,y=.005,z=-.035,R=.0405;
    m.lathe('paint','#e9e5da',x,y-.05,z,[[0,0],[.034,0],[.037,.003],[.0385,.012],[R,.03],[R,.096],[.0398,.0985],[.038,.0985],[.0368,.096],[.0368,.02]],44);m.cyl('rubber','#3a2114',x,y+.037,z,.0368,.0368,.002,30);
    const c=(d,r,h)=>{const a=d*Math.PI/180;return[x+Math.cos(a)*r,y+h,z-Math.sin(a)*r]};m.tube('paint','#e9e5da',[c(203,.038,.029),c(203,.052,.034),c(203,.066,.022),c(203,.069,-.002),c(203,.06,-.022),c(203,.038,-.028)],.0052,30,10);
    mug.add(m.build(false),label(x,y-.004,z,R+.0004));mug.rotation.set(.12,.22,.06);sleeve(mug,[x+.088,y-.008,z+.037],[x+.209,y-.085,z+.212]) }
  { const g=new GB(),x=-.022,z=-.02;g.cyl('wood','#f0d2a0',x,.15,z,.0125,.0145,.62,16);g.rb('metal','#8a9298',x,.42,z-.025,.026,.075,.1,.006);
    const s=new THREE.Shape();s.moveTo(0,-.034);s.lineTo(.05,-.05);s.quadraticCurveTo(.072,0,.05,.058);s.lineTo(0,.036);s.closePath();g.add('chrome',new THREE.ExtrudeGeometry(s,{depth:.012,bevelEnabled:true,bevelSize:.003,bevelThickness:.005,bevelSegments:2}).translate(0,0,-.006).rotateY(Math.PI/2),'#dfe4e8',new THREE.Matrix4().makeTranslation(x,.42,z-.07));g.rb('paint','#b5382c',x,.42,z-.02,.029,.05,.06,.006);
    axe.add(g.build(false));axe.rotation.set(-.35,.25,.1);sleeve(axe,[x+.0615,-.017,z+.053],[x+.149,-.119,z+.235]) }
  loadHands([[mug,-.078,.005,-.035],[axe,-.022,0,-.02]]);
  hand.add(mug,axe);hand.traverse(o=>{if(o.isMesh){o.receiveShadow=false;o.frustumCulled=false}});
}
export function doSwing(){swing=1;fpA=2.5}
const mv={x:0,y:0,z:0};
export function moveFree(dt,inp){
  const run=inp.run?1.72:1,sp=3.3*run,sy=Math.sin(P.yaw),cy=Math.cos(P.yaw),wx=(-sy*inp.mz+cy*inp.mx),wz=(-cy*inp.mz-sy*inp.mx);
  P.vx=(P.vx||0)+(wx*sp-(P.vx||0))*Math.min(1,dt*(P.ground?12:3));P.vz=(P.vz||0)+(wz*sp-(P.vz||0))*Math.min(1,dt*(P.ground?12:3));
  if(P.ground&&P.vy<0)P.vy=-.8;if(inp.jump&&P.ground){P.vy=4.9;P.ground=false}P.vy-=13.5*dt;
  mv.x=P.vx*dt;mv.y=P.vy*dt;mv.z=P.vz*dt;P.ctl.computeColliderMovement(P.col,mv);const m=P.ctl.computedMovement();P.ground=P.ctl.computedGrounded();if(P.vy>0&&m.y<mv.y*.4)P.vy=0;
  for(let i=0;i<P.ctl.numComputedCollisions();i++){const c=P.ctl.computedCollision(i),p=c?.collider&&colMap.get(c.collider.handle);if(p&&PARTS[p.id].bounce&&P.vy<=0&&Math.abs(c.normal1.y)>.5){P.vy=inp.jumpHeld?10.5:7.8;P.ground=false;sfx('boing')}}
  P.pos.x+=m.x;P.pos.y+=m.y;P.pos.z+=m.z;if(P.pos.y<-8)P.pos.set(-2,1.2,31);P.body.setNextKinematicTranslation(P.pos);
  P.sp=Math.hypot(m.x,m.z)/Math.max(dt,.001);if(P.ground&&P.sp>.5){const o=P.bob;P.bob+=dt*P.sp*1.75;if(Math.floor(o/Math.PI)!==Math.floor(P.bob/Math.PI))sfx('step',P.pos.y>1.2)}
}
// somewhere beside a seat where nobody ends up standing inside the machine
export function freeSpot(p,right){const cap=new RAPIER.Capsule(.58,.3),q={x:0,y:0,z:0,w:1},a0=Math.atan2(right.z,right.x);
  for(const lift of[.25,.9,1.6,2.6])for(const d of[1.1,1.6,2.2,2.9])for(const t of[0,Math.PI,.8,-.8,2.3,-2.3,1.57,-1.57]){const s=new V(p.x+Math.cos(a0+t)*d,p.y+lift+.25,p.z+Math.sin(a0+t)*d);if(s.y<.95)s.y=.95;if(!world.intersectionWithShape(s,q,cap,undefined,undefined,P.col))return s}
  return new V(p.x,p.y+3,p.z)}
export function teleport(x,y,z){P.pos.set(x,y,z);P.was.copy(P.pos);P.vy=0;P.vx=P.vz=0;P.body.setTranslation(P.pos,true)}
const eQ=new THREE.Euler(0,0,0,'YXZ');let sY=null,view=0;
export function placeCamera(cam,dt,holding,k=1){
  if(drive.seat){const w=drawnPose(drive.seat);cam.position.copy(new V(0,.52,.02).applyQuaternion(w.q).add(w.p));eQ.set(P.pitch,P.yaw,0);cam.quaternion.copy(w.q).multiply(new THREE.Quaternion().setFromEuler(eQ));sY=null;hand.visible=false;return}
  const at=P.was.clone().lerp(P.pos,k),y=at.y+EYE;sY=sY===null||Math.abs(y-sY)>.8?y:sY+(y-sY)*Math.min(1,dt*16);const amp=Math.min(1,P.sp/4)*(P.ground?1:0);
  cam.position.set(at.x,sY+Math.sin(P.bob*2)*.022*amp,at.z);eQ.set(P.pitch,P.yaw,Math.sin(P.bob)*.0022*amp);cam.quaternion.setFromEuler(eQ);
  fpA=Math.max(0,(fpA||0)-dt);swing=Math.max(0,swing-dt*2.4);const ax=fpA>0;axe.visible=ax;mug.visible=!ax;hand.visible=true;view+=((holding&&!ax?1:0)-view)*Math.min(1,dt*9);
  const po=cam.aspect<1?-.1:0,s=swing>0?Math.sin((1-swing)*Math.PI):0,t=performance.now()/1000;
  hand.position.set(.23+po+Math.sin(P.bob)*.008*amp-s*.17,-.205+Math.abs(Math.cos(P.bob))*.008*amp+Math.sin(t*1.4)*.0025-view*.35+s*.09,(cam.aspect<1?-.6:-.43)-s*.13);hand.rotation.set(-s*1.15,s*.65,s*.75);
}
