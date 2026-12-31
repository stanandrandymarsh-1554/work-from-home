// Construction: rigid assemblies of welded parts, wheels on hinges, placement snapping, cutting, saving.
import * as THREE from 'three';
import {RAPIER,world,GRP} from './physics.js';
import {PARTS,partMesh,colsOf,pointsOf,GHOST,keyOf} from './parts.js';
const V=THREE.Vector3,Q=THREE.Quaternion,ONE=new V(1,1,1);
export const asms=new Set(),colMap=new Map();let scene;
let revs=1,uids=1;export const revision=()=>revs;const bump=a=>{a.rev=++revs};
export const initBuild=s=>{scene=s};
const v3=o=>new V(o.x,o.y,o.z),q4=o=>new Q(o.x,o.y,o.z,o.w);
const AX=new Q().setFromAxisAngle(new V(0,0,1),Math.PI/2);
const shapeQ=c=>c.s==='c'&&c.ax==='x'?AX:new Q();
export class Asm{
  constructor(p,q){this.body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x,p.y,p.z).setRotation(q).setLinearDamping(.06).setAngularDamping(.35));this.group=new THREE.Group();scene.add(this.group);this.parts=[];this.wheels=[];this.host=null;this.uid=uids++;this.rev=++revs;asms.add(this);this.sync(true)}
  sync(force){if(!force&&(this.body.isSleeping()||this.body.isFixed())&&!this.dirty)return;this.dirty=false;const t=this.body.translation(),r=this.body.rotation();this.group.position.set(t.x,t.y,t.z);this.group.quaternion.set(r.x,r.y,r.z,r.w)}
  get pos(){return v3(this.body.translation())}get quat(){return q4(this.body.rotation())}
  get pinned(){return this.parts.some(p=>p.pinned)}
  fix(){const f=this.pinned;if(f!==this.body.isFixed()){this.body.setBodyType(f?RAPIER.RigidBodyType.Fixed:RAPIER.RigidBodyType.Dynamic,true);if(f)this.body.setLinvel({x:0,y:0,z:0},false)}this.dirty=true}
  kill(){for(const p of[...this.parts])drop(p);for(const w of[...this.wheels])loosen(w);if(this.host)unhost(this);world.removeRigidBody(this.body);scene.remove(this.group);asms.delete(this)}
}
function attach(asm,p,lp,lq){ // give part record p a body
  const def=PARTS[p.id];p.asm=asm;p.lp=lp;p.lq=lq;p.cols=colsOf(p.id,p.dim).map(c=>{
    const d=(c.s==='b'?RAPIER.ColliderDesc.cuboid(...c.h):RAPIER.ColliderDesc.cylinder(c.h/2,c.r)),cp=new V(...c.p).applyQuaternion(lq).add(lp),cq=lq.clone().multiply(shapeQ(c));
    d.setTranslation(cp.x,cp.y,cp.z).setRotation(cq).setDensity(def.dens).setFriction(def.wheel?1.7:.75).setRestitution(def.bounce?.9:.08).setCollisionGroups(GRP.PART);
    const col=world.createCollider(d,asm.body);colMap.set(col.handle,p);return col});
  p.mesh??=makeMesh(p);p.mesh.position.copy(lp);p.mesh.quaternion.copy(lq);asm.group.add(p.mesh);asm.parts.push(p);asm.dirty=true;bump(asm);return p}
function makeMesh(p){const m=partMesh(p.id,p.dim,p.color);if(PARTS[p.id].light){p.on??=true;const l=new THREE.PointLight('#ffe9c0',p.on?6:0,9,1.8);l.position.set(0,.03,.25);m.add(l);p.light=l}return m}
function drop(p){for(const c of p.cols){colMap.delete(c.handle);world.removeCollider(c,true)}p.cols=[];bump(p.asm);p.asm.group.remove(p.mesh);p.asm.parts.splice(p.asm.parts.indexOf(p),1)}
export const partPose=p=>({p:p.lp.clone().applyQuaternion(p.asm.quat).add(p.asm.pos),q:p.asm.quat.multiply(p.lq)});
const newPart=r=>({id:r.id,dim:r.dim||null,color:r.color||null,on:r.on,links:new Set(),pinned:!!r.pinned});
export function spawn(id,x,y,z,o={}){const a=new Asm(new V(x,y,z),o.q||new Q());attach(a,newPart({id,...o}),new V(),new Q());if(o.scrap)a.scrap=true;a.spawned=a.own=true;return a}
// --- wheels
const relT=(pa,qa,pb,qb)=>{const qi=qa.clone().invert();return{p:pb.clone().sub(pa).applyQuaternion(qi),q:qi.multiply(qb)}};
function hang(w,hostPart,rp,rq){ // wheel body shares its host's orientation so both ends agree on the hinge axis
  const host=hostPart.asm,lp=rp.clone().applyQuaternion(hostPart.lq).add(hostPart.lp),lq=hostPart.lq.clone().multiply(rq),hq=host.quat,wp=lp.clone().applyQuaternion(hq).add(host.pos),part=w.parts[0];
  if(w.host)unhost(w);drop(part);w.body.setTranslation(wp,true);w.body.setRotation(hq,true);w.body.setLinvel(host.body.linvel(),true);w.body.setAngvel({x:0,y:0,z:0},true);attach(w,part,new V(),lq);
  const ax=new V(0,1,0).applyQuaternion(lq),j=world.createImpulseJoint(RAPIER.JointData.revolute(lp,{x:0,y:0,z:0},ax),host.body,w.body,true);j.setContactsEnabled(false);
  w.host={part:hostPart,rp,rq,joint:j,ax};host.wheels.push(w);bump(host);w.sync(true)}
function unhost(w){const h=w.host;if(!h)return;if(h.joint&&world.getImpulseJoint(h.joint.handle))world.removeImpulseJoint(h.joint,true);const l=h.part.asm.wheels,i=l.indexOf(w);if(i>=0)l.splice(i,1);bump(h.part.asm);w.host=null}
const loosen=unhost;
function mergeInto(A,B){if(A===B)return;const Aq=A.quat,Ap=A.pos,ws=B.wheels.map(w=>[w,w.host.part,w.host.rp,w.host.rq]);
  for(const[w]of ws)unhost(w);
  for(const p of[...B.parts]){const w=partPose(p),l=relT(Ap,Aq,w.p,w.q);drop(p);attach(A,p,l.p,l.q)}
  B.kill();for(const[w,p,a,b]of ws)hang(w,p,a,b);A.fix();A.scrap=false}
function splitUp(asm){ // after a removal: every disconnected island becomes its own body
  const seen=new Set(),isl=[];for(const s of asm.parts){if(seen.has(s))continue;const c=[],st=[s];seen.add(s);while(st.length){const p=st.pop();c.push(p);for(const n of p.links)if(!seen.has(n)){seen.add(n);st.push(n)}}isl.push(c)}
  const ws=asm.wheels.map(w=>[w,w.host.part,w.host.rp,w.host.rq]);
  for(const c of isl.slice(1)){const b=new Asm(asm.pos,asm.quat);b.body.setLinvel(asm.body.linvel(),true);const mv=ws.filter(w=>c.includes(w[1]));for(const w of mv)unhost(w[0]);for(const p of c){drop(p);attach(b,p,p.lp,p.lq)}for(const[w,p,x,y]of mv)hang(w,p,x,y);b.fix();b.sync(true)}
  asm.fix()}
// --- blueprints: what you carry, copy and save
export function capture(asm){const ix=new Map(asm.parts.map((p,i)=>[p,i])),r=v=>+v.toFixed(4),pq=(p,q)=>({p:p.toArray().map(r),q:q.toArray().map(r)}),rec=p=>({id:p.id,...(p.dim&&{dim:p.dim}),...(p.color&&{color:p.color}),...(p.on!==undefined&&{on:p.on})});
  if(asm.parts[0]&&PARTS[asm.parts[0].id].wheel)return{parts:[{...rec(asm.parts[0]),p:[0,0,0],q:asm.parts[0].lq.toArray().map(r),l:[]}],wheels:[]};
  return{parts:asm.parts.map(p=>({...rec(p),...pq(p.lp,p.lq),l:[...p.links].map(n=>ix.get(n)),...(p.pinned&&{pinned:1})})),wheels:asm.wheels.map(w=>({...rec(w.parts[0]),h:ix.get(w.host.part),...pq(w.host.rp,w.host.rq)}))}}
const single=r=>({parts:[{id:r.id,dim:r.dim,color:r.color,on:r.on,p:[0,0,0],q:[0,0,0,1],l:[]}],wheels:[]});
export function build(bp,pos,quat){const a=new Asm(pos,quat),ps=bp.parts.map(r=>attach(a,newPart(r),new V(...r.p),new Q(...r.q)));bp.parts.forEach((r,i)=>r.l.forEach(j=>ps[j]&&ps[i].links.add(ps[j])));
  for(const w of bp.wheels){const o=new Asm(pos,quat);attach(o,newPart(w),new V(),new Q());hang(o,ps[w.h],new V(...w.p),new Q(...w.q))}a.fix();a.sync(true);return a}
export function centre(bp){ // recentre so it is carried by its middle
  const b=new THREE.Box3(),pts=bpPoints(bp);b.setFromPoints(pts);const c=b.getCenter(new V());for(const p of bp.parts){p.p[0]-=c.x;p.p[1]-=c.y;p.p[2]-=c.z;delete p.pinned}return bp}
function bpPoints(bp){const out=[];const add=(r,P,Qq)=>{for(const v of pointsOf(r.id,r.dim))out.push(v.applyQuaternion(Qq).add(P))};
  for(const r of bp.parts)add(r,new V(...r.p),new Q(...r.q));for(const w of bp.wheels){const h=bp.parts[w.h],hq=new Q(...h.q);add(w,new V(...w.p).applyQuaternion(hq).add(new V(...h.p)),hq.clone().multiply(new Q(...w.q)))}return out}
function bpMesh(bp){const g=new THREE.Group();for(const r of bp.parts){const m=partMesh(r.id,r.dim,r.color);m.position.set(...r.p);m.quaternion.set(...r.q);g.add(m)}
  for(const w of bp.wheels){const h=bp.parts[w.h],hq=new Q(...h.q),m=partMesh(w.id,w.dim,w.color);m.position.copy(new V(...w.p).applyQuaternion(hq).add(new V(...h.p)));m.quaternion.copy(hq.multiply(new Q(...w.q)));g.add(m)}return g}
// --- the thing in your hands
export const held={bp:null,mesh:null,pts:null,yaw:0,pose:0,hit:null,p:new V(),q:new Q(),dist:2.4,snap:false,adj:null};
export function hold(bp){letGo();held.bp=bp;held.mesh=bpMesh(bp);held.pts=bpPoints(bp);held.pose=bp.pose||0;held.yaw=0;held.mesh.traverse(o=>{if(o.isMesh)o.castShadow=false});scene.add(held.mesh);held.fresh=true;const b=new THREE.Box3().setFromPoints(held.pts),s=b.getSize(new V());held.dist=Math.min(4.2,1.5+Math.max(s.x,s.z)*.42)}
export const holdPart=r=>hold(single(r));
export function letGo(){thaw();held.adj=null;if(held.mesh)scene.remove(held.mesh);held.bp=held.mesh=null}
// --- fine adjustment: the piece stays exactly where it was and moves only when told to
let ice=[];const freeze=l=>{ice=l.map(p=>p);for(const a of new Set(l.map(p=>p.asm)))a.body.setBodyType(RAPIER.RigidBodyType.Fixed,true)};
const thaw=()=>{const l=ice;ice=[];for(const a of new Set(l.map(p=>p.asm)))if(asms.has(a)){a.fix();a.body.wakeUp()}};
export const STEPS=[[.01,5],[.05,15],[.25,45]];
export function adjustHeld(){if(!held.bp||held.adj)return;held.adj={p:held.p.clone(),q:held.q.clone(),f:held.q.clone(),was:held.snap,from:false};held.snap=true}
export function adjustPart(part){ // lift one part out of a build without letting the rest of it fall
  const w=partPose(part),pinned=part.pinned;let host=part.asm.host?.part.asm;const rest=[...(host||part.asm).parts,...(host||part.asm).wheels.flatMap(x=>x.parts)].filter(p=>p!==part);
  const r=take(part);holdPart(r);freeze(rest.filter(p=>asms.has(p.asm)));held.p.copy(w.p);held.q.copy(w.q);held.adj={p:w.p.clone(),q:w.q.clone(),f:w.q.clone(),from:true,pinned};held.snap=true}
export function stopAdjust(){thaw();held.adj=null}
const UP=new V(0,1,0);
export function nudge(id,step,right){const a=held.adj;if(!a)return;const[m,deg]=STEPS[step],r=nearestAxis(a.f,right,UP)||new V(1,0,0);r.y=0;r.normalize();const f=new V().crossVectors(UP,r),t=deg*Math.PI/180;
  const mv={up:[UP,1],down:[UP,-1],right:[r,1],left:[r,-1],away:[f,1],near:[f,-1]}[id],rt={turnl:[UP,1],turnr:[UP,-1],tipa:[r,-1],tipn:[r,1],rollr:[f,1],rolll:[f,-1]}[id];
  if(mv)a.p.addScaledVector(mv[0],mv[1]*m);if(rt)a.q.premultiply(new Q().setFromAxisAngle(rt[0],rt[1]*t)).normalize()}
const POSES=[new Q(),new Q().setFromAxisAngle(new V(0,0,1),Math.PI/2),new Q().setFromAxisAngle(new V(1,0,0),Math.PI/2),new Q().setFromAxisAngle(new V(1,0,0),Math.PI)];
export function cast(o,d,max,excl){const r=new RAPIER.Ray(o,d),h=world.castRayAndGetNormal(r,max,false,undefined,undefined,excl);if(!h)return null;const t=h.timeOfImpact??h.toi;return{t,p:o.clone().addScaledVector(d,t),n:v3(h.normal),col:h.collider,part:colMap.get(h.collider.handle)||null}}
const ext=(pts,q,ax,off)=>{let a=1e9,b=-1e9;const t=new V();for(const p of pts){const d=t.copy(p).applyQuaternion(q).dot(ax)+(off||0);if(d<a)a=d;if(d>b)b=d}return[a,b]};
const nearestAxis=(q,want,n)=>{let best=null,bd=-1;for(const a of[new V(1,0,0),new V(0,1,0),new V(0,0,1)]){a.applyQuaternion(q);a.addScaledVector(n,-a.dot(n));if(a.length()<.7)continue;a.normalize();const d=a.dot(want);if(Math.abs(d)>bd){bd=Math.abs(d);best=d<0?a.negate():a}}return best};
export function aim(o,d,right,dt,excl){ // position the held item each frame
  if(!held.bp)return;if(held.adj){const a=held.adj;held.p.copy(a.p);held.q.copy(a.q);held.snap=true;const k=held.fresh?1:1-Math.exp(-dt*30);held.fresh=false;held.mesh.position.lerp(a.p,k);held.mesh.quaternion.slerp(a.q,k);held.mesh.traverse(m=>{if(m.isMesh)m.material=GHOST});return}
  const hit=cast(o,d,4.8,excl);held.hit=hit;let P,R;const yawQ=new Q();
  const isWheel=PARTS[held.bp.parts[0].id].wheel&&held.bp.parts.length===1;
  if(hit&&hit.col){let n=hit.n.clone();if(n.dot(d)>0)n.negate();const tp=hit.part,tw=tp&&partPose(tp);
    let side;if(tw)side=nearestAxis(tw.q,right,n);if(!side){side=right.clone();side.addScaledVector(n,-side.dot(n));if(side.length()<.1)side.set(0,1,0).addScaledVector(n,-n.y);side.normalize();
      if(Math.abs(n.y)>.7){const a=Math.round(Math.atan2(side.z,side.x)/(Math.PI/12))*(Math.PI/12);side.set(Math.cos(a),0,Math.sin(a)).addScaledVector(n,-side.dot(n)).normalize()}else{side.y=0;side.normalize()}}
    const fwd=new V().crossVectors(side,n);R=new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side,n,fwd));
    R.multiply(yawQ.setFromAxisAngle(new V(0,1,0),held.yaw)).multiply(POSES[held.pose]);
    P=hit.p.clone();const[lo]=ext(held.pts,R,n);P.addScaledVector(n,-lo-.0+(isWheel?.03:0));
    if(tw&&!isWheel){const tpts=pointsOf(tp.id,tp.dim);for(const t of[side,fwd]){const T=ext(tpts,tw.q,t,tw.p.dot(t)),H=ext(held.pts,R,t),o0=P.dot(t);let best=.13,to=null;for(const c of[T[0]-H[0],T[1]-H[1],T[0]-H[1],T[1]-H[0],(T[0]+T[1]-H[0]-H[1])/2]){const e=Math.abs(c-o0);if(e<best){best=e;to=c}}if(to!==null)P.addScaledVector(t,to-o0)}}
    held.snap=true;
  }else{P=o.clone().addScaledVector(d,held.dist);const f=new V().crossVectors(right,new V(0,1,0));R=new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right,new V(0,1,0),f)).multiply(yawQ.setFromAxisAngle(new V(0,1,0),held.yaw)).multiply(POSES[held.pose]);const lo=ext(held.pts,R,new V(0,1,0))[0];P.y=Math.max(P.y,-lo+.05);held.snap=false}
  held.p.copy(P);held.q.copy(R);const k=held.fresh?1:1-Math.exp(-dt*22);held.fresh=false;held.mesh.position.lerp(P,k);held.mesh.quaternion.slerp(R,k);
  held.mesh.traverse(m=>{if(m.isMesh)m.material=held.snap?GHOST:m.userData.m});
}
function touching(p,grow=.03){const out=new Set(),w=partPose(p);for(const c of colsOf(p.id,p.dim)){const s=c.s==='b'?new RAPIER.Cuboid(c.h[0]+grow,c.h[1]+grow,c.h[2]+grow):new RAPIER.Cylinder(c.h/2+grow,c.r+grow),cp=new V(...c.p).applyQuaternion(w.q).add(w.p),cq=w.q.clone().multiply(shapeQ(c));world.intersectionsWithShape(cp,cq,s,k=>{const o=colMap.get(k.handle);if(o&&o!==p)out.add(o);return true},undefined,undefined,undefined,p.asm.body)}return out}
export function place(fasten,vel){ // returns 'fixed' | 'loose'
  const h=held,bp=h.bp,adj=h.adj,hit=adj?null:h.hit,a=build(bp,h.p,h.q),wheel=a.parts.length===1&&PARTS[a.parts[0].id].wheel;letGo();
  if(adj&&fasten)return fixHere(a,wheel,adj);
  if(!fasten||!h.snap){if(vel)a.body.setLinvel(vel,true);return'loose'}
  let tp=hit.part&&hit.part.asm?hit.part:null;
  if(wheel){if(!tp||PARTS[tp.id].wheel)return'loose';const pw=partPose(a.parts[0]),tw=partPose(tp),r=relT(tw.p,tw.q,pw.p,pw.q);hang(a,tp,r.p,r.q);return'fixed'}
  if(tp&&tp.asm.host)tp=tp.asm.host.part;
  const pairs=[];for(const p of a.parts)for(const o of touching(p))if(!o.asm.host&&!PARTS[o.id].wheel)pairs.push([p,o]);
  let near=a.parts[0],bd=1e9;for(const p of a.parts){const d=partPose(p).p.distanceTo(hit.p);if(d<bd){bd=d;near=p}}
  if(tp){if(PARTS[tp.id].wheel)return'loose';pairs.push([near,tp])}else near.pinned=true;
  let A=a;for(const[p,o]of pairs){p.links.add(o);o.links.add(p);if(o.asm!==p.asm){const big=o.asm.parts.length>=p.asm.parts.length?o.asm:p.asm,small=big===o.asm?p.asm:o.asm;mergeInto(big,small);A=big}}
  A.fix();A.sync(true);return'fixed'}
function fixHere(a,wheel,adj){ // fasten to whatever the piece touches, or pin it in place if that is nothing
  if(wheel){const w=a.parts[0],pw=partPose(w);let tp=null,bd=1e9;for(const o of touching(w,.06)){if(PARTS[o.id].wheel)continue;const d=partPose(o).p.distanceTo(pw.p);if(d<bd){bd=d;tp=o}}if(!tp)return'loose';const tw=partPose(tp),r=relT(tw.p,tw.q,pw.p,pw.q);hang(a,tp,r.p,r.q);return'fixed'}
  const pairs=[];for(const p of a.parts)for(const o of touching(p,.04))if(!o.asm.host&&!PARTS[o.id].wheel&&o.asm!==a)pairs.push([p,o]);
  if(!pairs.length||adj.pinned)a.parts[0].pinned=true;let A=a;
  for(const[p,o]of pairs){p.links.add(o);o.links.add(p);if(o.asm!==p.asm){const big=o.asm.parts.length>=p.asm.parts.length?o.asm:p.asm,small=big===o.asm?p.asm:o.asm;mergeInto(big,small);A=big}}
  A.fix();A.sync(true);return pairs.length?'fixed':'air'}
export function take(part){ // pull one part off whatever it belongs to
  const asm=part.asm,r={id:part.id,dim:part.dim,color:part.color,on:part.on};
  for(const w of[...asm.wheels])if(w.host.part===part)unhost(w);
  for(const n of part.links)n.links.delete(part);part.links.clear();
  if(asm.parts.length===1){asm.kill();return r}drop(part);splitUp(asm);return r}
export function takeAll(asm){if(asm.host)asm=asm.host.part.asm;const bp=centre(capture(asm));for(const w of[...asm.wheels])w.kill();asm.kill();return bp}
export function togglePin(part){let a=part.asm;if(a.host)a=a.host.part.asm,part=a.parts[0];if(a.pinned)a.parts.forEach(p=>p.pinned=false);else part.pinned=true;bump(a);a.fix();a.body.wakeUp();for(const w of a.wheels)w.body.wakeUp();return a.pinned}
export function recolor(part,c){part.color=c;bump(part.asm);const m=part.mesh,a=part.asm;a.group.remove(m);part.mesh=makeMesh(part);part.mesh.position.copy(part.lp);part.mesh.quaternion.copy(part.lq);a.group.add(part.mesh)}
export function cutRecord(r){const d=PARTS[r.id];if(!d.cut)return null;const dim=r.dim||d.dim;if(d.cut===3)return[0,1,2].map(()=>({id:'plank',dim:[dim[0],.04,.2]}));if(dim[0]<.35)return null;const n=[dim[0]/2,dim[1],dim[2]];return[{...r,dim:n},{...r,dim:n}]}
export const removeAsm=a=>{for(const w of[...a.wheels])w.kill();a.kill()};
// --- machines
export const drive={seat:null,f:0,s:0,boost:false,up:false};const T=new V(),D=new V(),U=new V();
let clock=0;export const setNow=t=>clock=t;
export function machines(dt,onRocket){
  const sa=drive.seat?.asm;
  for(const a of asms){
    if(a.body.isFixed()&&!a.parts.some(p=>PARTS[p.id].prop))continue;const seated=a===sa;
    for(const p of a.parts){const d=PARTS[p.id];if(!(d.lift||d.rocket||d.prop))continue;const on=d.lift||p.on||(seated&&(d.rocket?drive.boost:drive.up));p.run=on;if(!on)continue;
      const w=partPose(p);if(d.lift)D.set(0,d.lift,0);else D.set(0,d.rocket?1500:1050,0).applyQuaternion(w.q);if(d.rocket)onRocket(w.p,D);
      if(!a.body.isFixed())a.body.applyImpulseAtPoint(D.multiplyScalar(dt),w.p,true);
      if(d.lift||d.prop){const v=a.body.linvel(),k=Math.min(a.body.mass()*.3,(d.lift?34:60)*dt);a.body.applyImpulse({x:-v.x*k,y:-v.y*k,z:-v.z*k},true);a.body.applyImpulse({x:-v.x*a.body.mass()*.35*dt,y:-v.y*a.body.mass()*.5*dt,z:-v.z*a.body.mass()*.35*dt},true)}}
    if(!a.wheels.length)continue;
    if(seated){const q=partPose(drive.seat).q,f=D.set(0,0,-1).applyQuaternion(q),u=U.set(0,1,0).applyQuaternion(q),ax=T.crossVectors(u,f),eng=a.parts.filter(p=>PARTS[p.id].engine).length,sp=(eng?8+eng*3:2.6)*drive.f,hq=a.quat;let ground=0;
      for(const w of a.wheels){const r=colsOf(w.parts[0].id)[0].r,s=w.host.ax.clone().applyQuaternion(hq).dot(ax);w.host.joint.configureMotorVelocity(s*sp/r,Math.abs(s)>.3?(drive.f?(eng?60:18):10):0);if(w.pos.y<r+.35||Math.abs(a.body.linvel().y)<.4)ground++;w.body.wakeUp()}
      if(ground&&(drive.s||drive.f)){const lv=a.body.linvel(),fs=lv.x*f.x+lv.z*f.z,av=a.body.angvel(),turn=-drive.s*Math.max(-1,Math.min(1,fs/3||0))*1.9;a.body.setAngvel({x:av.x,y:av.y+(turn-av.y)*Math.min(1,dt*9),z:av.z},true);const sx=-f.z,sz=f.x,sl=lv.x*sx+lv.z*sz,g=Math.min(1,dt*6);a.body.setLinvel({x:lv.x-sx*sl*g,y:lv.y,z:lv.z-sz*sl*g},true)}
    }else for(const w of a.wheels)w.host.joint.configureMotorVelocity(0,a.wasDriven?4:.4);
    if(seated){a.wasDriven=true;a.driven=clock}}
}
export function syncAll(dt){for(const a of asms){a.sync();const y=a.group.position.y;if(y<-20||y>400){removeAsm(a);continue}for(const p of a.parts)if(p.mesh.userData.spin&&p.run)p.mesh.userData.spin.rotation.y+=dt*32}}
export function saveBuilds(skip){const out=[];for(const a of asms){if(a.host||skip(a))continue;out.push({bp:capture(a),p:a.pos.toArray().map(v=>+v.toFixed(3)),q:a.quat.toArray().map(v=>+v.toFixed(4))})}return out}
export function loadBuilds(l){for(const s of l)try{build(s.bp,new V(...s.p),new Q(...s.q))}catch(e){console.warn('skipped a saved build',e)}}
