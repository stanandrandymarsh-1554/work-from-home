import * as THREE from 'three';
import {GB,M} from './gfx.js';
import {RAPIER,world,GRP} from './physics.js';
import {colMap,partPose,drive} from './build.js';
import {PARTS} from './parts.js';
import {sfx} from './audio.js';
const V=THREE.Vector3;
export const P={pos:new V(-2,.95,31),yaw:Math.PI,pitch:-.08,vy:0,ground:false,body:null,col:null,ctl:null,bob:0,sp:0};
export const EYE=.72;let hand,mug,axe,swing=0,fpA;
export function initPlayer(camera){
  P.body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(P.pos.x,P.pos.y,P.pos.z));P.col=world.createCollider(RAPIER.ColliderDesc.capsule(.58,.28).setCollisionGroups(GRP.PLAYER),P.body);
  const c=P.ctl=world.createCharacterController(.02);c.enableAutostep(.36,.12,true);c.enableSnapToGround(.3);c.setMaxSlopeClimbAngle(.95);c.setApplyImpulsesToDynamicBodies(true);c.setCharacterMass(70);
  hand=new THREE.Group();camera.add(hand);
  const skin='#dfae8d',sk2='#d39d7b';
  const arm=(g,flip)=>{g.add('fabric',new THREE.CapsuleGeometry(.047,.3,8,20).rotateX(Math.PI/2-.18).translate(0,-.05,.27),'#a3a7ab');g.cyl('fabric','#8f9499',0,-.026,.135,.05,.048,.07,24,Math.PI/2-.18);g.add('plastic',new THREE.CapsuleGeometry(.03,.06,8,16).rotateX(1.5).translate(0,-.014,.07),skin);g.sph('plastic',skin,0,-.004,.015,.043,.82,1.05,1.05,20)};
  const finger=(g,pts,r)=>{const c=new THREE.CatmullRomCurve3(pts.map(p=>new V(...p)));g.add('plastic',new THREE.TubeGeometry(c,14,r,10),skin);g.sph('plastic',skin,...pts.at(-1),r*1.0);g.sph('plastic',sk2,...pts.at(-1),r*.8)};
  { // mug hand
    const g=new GB();arm(g);for(let i=0;i<4;i++)finger(g,[[-.012,.028-i*.019,-.012],[-.034,.03-i*.019,-.05],[-.07,.03-i*.019,-.082],[-.108,.029-i*.018,-.07]],.0105-i*.0006);finger(g,[[-.008,.034,.018],[-.045,.05,.012],[-.085,.05,-.0]],.0115);
    const m=new GB();m.cyl('paint','#d9d5c8',0,0,0,.041,.038,.098,32);m.tor('paint','#e6e2d6',0,.049,0,.039,.0035,Math.PI/2);m.cyl('rubber','#2b1a10',0,.0475,0,.036,.036,.004,24);m.cyl('paint','#b5382c',0,-.004,0,.0416,.0406,.024,32);
    mug=new THREE.Group();const mm=m.build(false);mm.position.set(-.078,.005,-.035);mug.add(g.build(false),mm);mug.rotation.set(.12,.22,.06)}
  { // axe hand
    const g=new GB();arm(g);for(let i=0;i<4;i++)finger(g,[[.005,.02-i*.018,-.02],[-.03,.022-i*.018,-.045],[-.045,.022-i*.018,-.02],[-.03,.02-i*.018,.002]],.0105);finger(g,[[-.01,.03,.02],[-.04,.036,0],[-.05,.02,-.03]],.0115);
    g.cyl('wood','#d9b27c',-.022,.15,-.02,.0125,.015,.62,12);g.box('metal','#6f767b',-.022,.42,-.045,.026,.075,.1);g.box('chrome','#ccd2d6',-.022,.42,-.112,.012,.115,.05,.0);g.box('chrome','#ccd2d6',-.022,.42,-.14,.005,.135,.025);g.box('paint','#a8322a',-.022,.42,-.035,.028,.03,.07);
    axe=g.build(false);axe.visible=false;axe.rotation.set(-.35,.25,.1)}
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
export function teleport(x,y,z){P.pos.set(x,y,z);P.vy=0;P.vx=P.vz=0;P.body.setTranslation(P.pos,true)}
const eQ=new THREE.Euler(0,0,0,'YXZ');let sY=null,view=0;
export function placeCamera(cam,dt,holding){
  if(drive.seat){const w=partPose(drive.seat);cam.position.copy(new V(0,.52,.02).applyQuaternion(w.q).add(w.p));eQ.set(P.pitch,P.yaw,0);cam.quaternion.copy(w.q).multiply(new THREE.Quaternion().setFromEuler(eQ));sY=null;hand.visible=false;return}
  const y=P.pos.y+EYE;sY=sY===null||Math.abs(y-sY)>.8?y:sY+(y-sY)*Math.min(1,dt*16);const amp=Math.min(1,P.sp/4)*(P.ground?1:0);
  cam.position.set(P.pos.x,sY+Math.sin(P.bob*2)*.022*amp,P.pos.z);eQ.set(P.pitch,P.yaw,Math.sin(P.bob)*.0022*amp);cam.quaternion.setFromEuler(eQ);
  fpA=Math.max(0,(fpA||0)-dt);swing=Math.max(0,swing-dt*2.4);const ax=fpA>0;axe.visible=ax;mug.visible=!ax;hand.visible=true;view+=((holding&&!ax?1:0)-view)*Math.min(1,dt*9);
  const po=cam.aspect<1?-.1:0,s=swing>0?Math.sin((1-swing)*Math.PI):0,t=performance.now()/1000;
  hand.position.set(.23+po+Math.sin(P.bob)*.008*amp-s*.17,-.205+Math.abs(Math.cos(P.bob))*.008*amp+Math.sin(t*1.4)*.0025-view*.35+s*.09,(cam.aspect<1?-.6:-.43)-s*.13);hand.rotation.set(-s*1.15,s*.65,s*.75);
}
