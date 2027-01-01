// Construction: rigid assemblies of welded parts, wheels on hinges, placement snapping, cutting, saving.
import * as THREE from 'three';
import {RAPIER,world,GRP} from './physics.js';
import {PARTS,partMesh,colsOf,pointsOf,GHOST,NOROOM,keyOf} from './parts.js';
const V=THREE.Vector3,Q=THREE.Quaternion,ONE=new V(1,1,1);
export const asms=new Set(),colMap=new Map();let scene;
let revs=1,uids=1;export const revision=()=>revs;const bump=a=>{revs++;for(;a;a=a.host?.part.asm)a.rev=revs};
export const rootOf=a=>{while(a.host)a=a.host.part.asm;return a};export const count=a=>a.parts.length+a.wheels.reduce((n,w)=>n+count(w),0);const tree=a=>[a,...a.wheels.flatMap(tree)];
export const initBuild=s=>{scene=s};
const moved=new Set(); // assemblies whose shape or freedom changed since the last step
const v3=o=>new V(o.x,o.y,o.z),q4=o=>new Q(o.x,o.y,o.z,o.w);
const AX=new Q().setFromAxisAngle(new V(0,0,1),Math.PI/2);
const shapeQ=c=>c.s==='c'&&c.ax==='x'?AX:new Q();
export class Asm{
  constructor(p,q){this.body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x,p.y,p.z).setRotation(q).setLinearDamping(.06).setAngularDamping(.35));this.group=new THREE.Group();scene.add(this.group);this.parts=[];this.wheels=[];this.host=null;this.uid=uids++;this.rev=++revs;asms.add(this);this.sync(true)}
  sync(force,k=1){ // k: how far between the last two physics steps to draw it
    if(!force&&(this.body.isSleeping()||this.body.isFixed())&&!this.dirty&&!this.was)return;const g=this.group,w=!force&&!this.dirty&&!this.body.isFixed()&&this.was;this.dirty=false;const t=this.body.translation(),r=this.body.rotation();g.position.set(t.x,t.y,t.z);g.quaternion.set(r.x,r.y,r.z,r.w);
    if(!w)this.was=null;else if(k<1){g.position.lerp(w.p,1-k);g.quaternion.slerp(w.q,1-k)}}
  mark(){if(this.body.isSleeping()||this.body.isFixed()){if(this.was){this.was=null;this.dirty=true}return}const t=this.body.translation(),r=this.body.rotation();(this.was??={p:new V(),q:new Q()}).p.set(t.x,t.y,t.z);this.was.q.set(r.x,r.y,r.z,r.w)}
  get pos(){return v3(this.body.translation())}get quat(){return q4(this.body.rotation())}
  get pinned(){return this.parts.some(p=>p.pinned)}
  fix(){const f=this.pinned;if(f!==this.body.isFixed()){this.body.setBodyType(f?RAPIER.RigidBodyType.Fixed:RAPIER.RigidBodyType.Dynamic,true);if(f)this.body.setLinvel({x:0,y:0,z:0},false);else for(const a of tree(this))moved.add(a)}this.dirty=true}
  kill(){if(!asms.has(this))return;for(const p of[...this.parts])drop(p);for(const w of[...this.wheels])loosen(w);if(this.host)unhost(this);world.removeRigidBody(this.body);scene.remove(this.group);asms.delete(this)}
}
function attach(asm,p,lp,lq){ // give part record p a body
  const def=PARTS[p.id];p.asm=asm;p.lp=lp;p.lq=lq;p.cols=colsOf(p.id,p.dim).map(c=>{
    const d=(c.s==='b'?RAPIER.ColliderDesc.cuboid(...c.h):RAPIER.ColliderDesc.cylinder(c.h/2,c.r)),cp=new V(...c.p).applyQuaternion(lq).add(lp),cq=lq.clone().multiply(shapeQ(c));
    d.setTranslation(cp.x,cp.y,cp.z).setRotation(cq).setDensity(def.dens).setFriction(def.wheel?1.7:.75).setRestitution(def.bounce?.9:.08).setCollisionGroups(GRP.PART).setActiveHooks(RAPIER.ActiveHooks.FILTER_CONTACT_PAIRS);
    const col=world.createCollider(d,asm.body);colMap.set(col.handle,p);return col});
  p.mesh??=makeMesh(p);p.mesh.position.copy(lp);p.mesh.quaternion.copy(lq);asm.group.add(p.mesh);asm.parts.push(p);asm.dirty=true;moved.add(asm);bump(asm);return p}
function makeMesh(p){const m=partMesh(p.id,p.dim,p.color);if(PARTS[p.id].light){p.on??=true;const l=new THREE.PointLight('#ffe9c0',p.on?6:0,9,1.8);l.position.set(0,.03,.25);m.add(l);p.light=l}return m}
function drop(p){for(const c of p.cols){colMap.delete(c.handle);world.removeCollider(c,true)}p.cols=[];bump(p.asm);p.asm.group.remove(p.mesh);p.asm.parts.splice(p.asm.parts.indexOf(p),1)}
export const partPose=p=>({p:p.lp.clone().applyQuaternion(p.asm.quat).add(p.asm.pos),q:p.asm.quat.multiply(p.lq)});
const newPart=r=>({id:r.id,dim:r.dim||null,color:r.color||null,on:r.on,links:new Set(),pinned:!!r.pinned,free:!!r.free,apart:!!r.apart,nosteer:!!r.nosteer,turn:r.turn?{...r.turn}:null,fire:r.fire?{...r.fire}:null,...(PARTS[r.id].servo&&{sv:{...SERVO,...r.sv},at:r.at||0,want:r.at||0,v:0})});
export const TORQUE=[10,25,50,100,200,400,800,1600,3200,0]; // newton metres, 0 is no limit
const SERVO={reach:1,back:0,speed:1,torque:TORQUE.length-1};
export function spawn(id,x,y,z,o={}){const a=new Asm(new V(x,y,z),o.q||new Q());attach(a,newPart({id,...o}),new V(),new Q());if(o.scrap)a.scrap=true;a.spawned=a.own=true;return a}
// --- turning joints. An assembly is one solid body; asm.wheels are the bodies that turn on it (wheels, axles, anything on a motor), which can carry more of the same.
const relT=(pa,qa,pb,qb)=>{const qi=qa.clone().invert();return{p:pb.clone().sub(pa).applyQuaternion(qi),q:qi.multiply(qb)}};
const joints=a=>a.wheels.map(w=>{const h=w.host,q=a.quat;return[w,h.part,h.lp.clone().applyQuaternion(q).add(a.pos),h.ax.clone().applyQuaternion(q),h.motor,h.own]});
function rebase(c,pos,quat){const ks=joints(c),ps=c.parts.map(p=>[p,partPose(p)]);for(const k of ks)unhost(k[0]);for(const[p]of ps)drop(p);c.body.setTranslation(pos,true);c.body.setRotation(quat,true);for(const[p,w]of ps){const l=relT(pos,quat,w.p,w.q);attach(c,p,l.p,l.q)}for(const k of ks)hang(...k)}
function hang(c,hostPart,A,X,motor=null,own=null){ // c turns on hostPart about world point A, axis X. Both bodies share an orientation so they agree on the axis.
  if(c.host)unhost(c);const h=hostPart.asm,hq=h.quat,qi=hq.clone().invert(),lp=A.clone().sub(h.pos).applyQuaternion(qi),ax=X.clone().normalize().applyQuaternion(qi);
  rebase(c,A,hq);c.body.setLinvel(h.body.linvel(),true);c.body.setAngvel({x:0,y:0,z:0},true);for(const p of c.parts)p.pinned=false;c.fix();
  const j=world.createImpulseJoint(RAPIER.JointData.revolute(lp,{x:0,y:0,z:0},ax),h.body,c.body,true);j.setContactsEnabled(true);moved.add(c);moved.add(h);
  c.host={part:hostPart,own:c.parts.includes(own)?own:c.parts[0],lp,ax,joint:j,motor,off:motor?.at||0,rel:0};h.wheels.push(c);bump(h);c.sync(true)}
function unhost(w){const h=w.host;if(!h)return;kin(w,h.part.asm);if(h.joint&&world.getImpulseJoint(h.joint.handle))world.removeImpulseJoint(h.joint,true);const a=h.part.asm,l=a.wheels,i=l.indexOf(w);if(i>=0)l.splice(i,1);bump(a);w.host=null}
const loosen=unhost;
const sameLine=(p,x,q,y,d=.08)=>Math.abs(x.dot(y))>.98&&q.clone().sub(p).cross(x).length()<d;
function canMerge(A,B){if(A===B)return true;if(rootOf(A)===rootOf(B)){if(!A.host||!B.host||A.host.part.asm!==B.host.part.asm)return false;const a=joints(A.host.part.asm),x=a.find(k=>k[0]===A),y=a.find(k=>k[0]===B);return sameLine(x[2],x[3],y[2],y[3])}return!(A.host&&B.host)&&!(A.host&&B.pinned)&&!(B.host&&A.pinned)}
function mergeInto(A,B){if(A===B)return A;if(A.host&&B.host){A.host.motor??=B.host.motor;unhost(B)}else if(B.host)[A,B]=[B,A];const Aq=A.quat,Ap=A.pos,ks=joints(B);
  for(const k of ks)unhost(k[0]);
  for(const p of[...B.parts]){const w=partPose(p),l=relT(Ap,Aq,w.p,w.q);drop(p);if(A.host)p.pinned=false;attach(A,p,l.p,l.q)}
  B.kill();for(const k of ks)hang(...k);A.fix();A.scrap=false;return A}
function islands(parts,skip){const seen=new Set(),isl=[];for(const s of parts){if(seen.has(s)||s===skip)continue;const c=[],st=[s];seen.add(s);while(st.length){const p=st.pop();c.push(p);for(const n of p.links)if(!seen.has(n)&&n!==skip){seen.add(n);st.push(n)}}isl.push(c)}return isl}
function splitUp(asm){ // after a removal: every disconnected island becomes its own body
  const isl=islands(asm.parts),own=asm.host?.own;if(own)isl.sort((a,b)=>b.includes(own)-a.includes(own));const ks=joints(asm);
  for(const c of isl.slice(1)){const b=new Asm(asm.pos,asm.quat);kin(b,asm);b.body.setLinvel(asm.body.linvel(),true);const mv=ks.filter(k=>c.includes(k[1]));for(const k of mv)unhost(k[0]);for(const p of c){drop(p);attach(b,p,p.lp,p.lq)}for(const k of mv)hang(k[0],k[1],k[2],k[3],c.includes(k[4])||k[0].parts.includes(k[4])?k[4]:null,k[5]);b.fix();b.sync(true)}
  asm.fix()}
// --- blueprints: what you carry, copy and save
// {parts:[{id,dim,p,q,l}], kids:[{h:host part,o:own part,a:anchor,x:axis,m:engine part,parts,kids}]}, all in the root's frame. Old saves have wheels:[{h,p,q}] instead of kids.
const r4=v=>v.toArray().map(x=>+x.toFixed(4));
export function capture(asm){const P0=asm.pos,Q0=asm.quat,qi=Q0.clone().invert();const go=a=>{const ix=new Map(a.parts.map((p,i)=>[p,i]));return{parts:a.parts.map(p=>{const w=partPose(p),l=a===asm?{p:p.lp,q:p.lq}:relT(P0,Q0,w.p,w.q);return{id:p.id,...(p.dim&&{dim:p.dim}),...(p.color&&{color:p.color}),...(p.on!==undefined&&{on:p.on}),p:r4(l.p),q:r4(l.q),l:[...p.links].filter(n=>ix.has(n)).map(n=>ix.get(n)),...(p.pinned&&{pinned:1}),...(p.free&&{free:1}),...(p.apart&&{apart:1}),...(p.nosteer&&{nosteer:1}),...(p.turn&&{turn:{...p.turn}}),...(p.fire&&{fire:{...p.fire}}),...(p.sv&&{sv:{...p.sv},at:+p.at.toFixed(3)})}}),wheels:[],
  kids:joints(a).map(([w,h,A,X,m,own])=>({h:ix.get(h),o:w.parts.indexOf(own),a:r4(A.sub(P0).applyQuaternion(qi)),x:r4(X.applyQuaternion(qi)),...(ix.has(m)&&{m:ix.get(m)}),...(m&&w.parts.includes(m)&&{mo:w.parts.indexOf(m)}),...go(w)}))}};return go(asm)}
function norm(bp){bp.kids??=[];for(const w of bp.wheels||[]){const h=bp.parts[w.h];if(!h)continue;const hq=new Q(...h.q),p=new V(...w.p).applyQuaternion(hq).add(new V(...h.p)),q=hq.multiply(new Q(...w.q));bp.kids.push({h:w.h,o:0,a:p.toArray(),x:new V(0,1,0).applyQuaternion(q).toArray(),parts:[{id:w.id,dim:w.dim,color:w.color,on:w.on,p:p.toArray(),q:q.toArray(),l:[]}],kids:[]})}bp.wheels=[];return bp}
export const flat=bp=>{norm(bp);return[...bp.parts,...bp.kids.flatMap(flat)]};
const single=r=>({parts:[{id:r.id,dim:r.dim,color:r.color,on:r.on,p:[0,0,0],q:[0,0,0,1],l:[]}],wheels:[],kids:[]});
export function build(bp,pos,quat){norm(bp);const a=new Asm(pos,quat),ps=bp.parts.map(r=>attach(a,newPart(r),new V(...r.p),new Q(...r.q)));bp.parts.forEach((r,i)=>r.l.forEach(j=>ps[j]&&ps[i].links.add(ps[j])));
  for(const k of bp.kids){const c=build(k,pos,quat);hang(c,ps[k.h],new V(...k.a).applyQuaternion(quat).add(pos),new V(...k.x).applyQuaternion(quat),k.mo!==undefined?c.parts[k.mo]:k.m===undefined?null:ps[k.m],c.parts[k.o])}a.fix();a.sync(true);return a}
export function centre(bp){ // recentre so it is carried by its middle
  norm(bp);const c=new THREE.Box3().setFromPoints(bpPoints(bp)).getCenter(new V()),mv=v=>{v[0]-=c.x;v[1]-=c.y;v[2]-=c.z},go=b=>{for(const p of b.parts){mv(p.p);delete p.pinned}for(const k of b.kids){mv(k.a);go(k)}};go(bp);return bp}
const bpPoints=bp=>flat(bp).flatMap(r=>{const P=new V(...r.p),q=new Q(...r.q);return pointsOf(r.id,r.dim).map(v=>v.applyQuaternion(q).add(P))});
function bpMesh(bp){const g=new THREE.Group();for(const r of flat(bp)){const m=partMesh(r.id,r.dim,r.color);m.position.set(...r.p);m.quaternion.set(...r.q);g.add(m)}return g}
// --- the thing in your hands
export const held={bp:null,mesh:null,pts:null,yaw:0,pose:0,hit:null,p:new V(),q:new Q(),dist:2.4,snap:false,adj:null,flip:false,plan:null};
export function hold(bp){letGo();held.bp=bp;held.mesh=bpMesh(bp);held.pts=bpPoints(bp);held.pose=bp.pose||0;held.yaw=0;held.mesh.traverse(o=>{if(o.isMesh)o.castShadow=false});scene.add(held.mesh);held.fresh=true;const b=new THREE.Box3().setFromPoints(held.pts),s=b.getSize(new V());held.dist=Math.min(4.2,1.5+Math.max(s.x,s.z)*.42)}
export const holdPart=r=>hold(single(r));
export function letGo(){thaw();held.adj=null;held.flip=false;held.plan=null;if(held.mesh)scene.remove(held.mesh);held.bp=held.mesh=null}
// --- fine adjustment: the piece stays exactly where it was and moves only when told to
let ice=[];const freeze=l=>{ice=l.map(p=>p);for(const a of new Set(l.map(p=>p.asm)))a.body.setBodyType(RAPIER.RigidBodyType.Fixed,true)};
const thaw=()=>{const l=ice;ice=[];for(const a of new Set(l.map(p=>p.asm)))if(asms.has(a)){a.fix();a.body.wakeUp()}};
export const STEPS=[[.01,5],[.05,15],[.25,45]];
export function adjustHeld(){if(!held.bp||held.adj)return;held.adj={p:held.p.clone(),q:held.q.clone(),f:held.q.clone(),was:held.snap,from:false};held.snap=true}
export function adjustPart(part){ // lift one part out of a build without letting the rest of it fall
  const w=partPose(part),pinned=part.pinned,rest=tree(rootOf(part.asm)).flatMap(a=>a.parts).filter(p=>p!==part);
  const keep={free:part.free,turn:part.turn,fire:part.fire,nosteer:part.nosteer,...(part.sv&&{sv:part.sv,at:part.at})},r=take(part);holdPart(r);Object.assign(held.bp.parts[0],keep);freeze(rest.filter(p=>asms.has(p.asm)));held.p.copy(w.p);held.q.copy(w.q);held.adj={p:w.p.clone(),q:w.q.clone(),f:w.q.clone(),from:true,pinned};held.snap=true}
export function stopAdjust(){thaw();held.adj=null}
const UP=new V(0,1,0);
export function nudge(id,step,right){const a=held.adj;if(!a)return;const[m,deg]=STEPS[step],r=nearestAxis(a.f,right,UP)||new V(1,0,0);r.y=0;r.normalize();const f=new V().crossVectors(UP,r),t=deg*Math.PI/180;
  const mv={up:[UP,1],down:[UP,-1],right:[r,1],left:[r,-1],away:[f,1],near:[f,-1]}[id],rt={turnl:[UP,1],turnr:[UP,-1],tipa:[r,-1],tipn:[r,1],rollr:[f,1],rolll:[f,-1]}[id];
  const lim=Math.max(TOL,sunk(a.p,a.q)),free=(p,q)=>sunk(p,q)<=lim+5e-4; // a piece from an older build may start out inside something: it can come out, never further in
  if(mv){const d=mv[0].clone().multiplyScalar(mv[1]),n=Math.ceil(m/.02),h=m/n;for(let i=0;i<n;i++){const t=a.p.clone().addScaledVector(d,h);if(!free(t,a.q)){const l=lineUp(t,a.q,d);if(l&&free(l,a.q)){a.p.copy(l);continue}
    let lo=0,hi=h;for(let k=0;k<5;k++){const c=(lo+hi)/2;free(a.p.clone().addScaledVector(d,c),a.q)?lo=c:hi=c}a.p.addScaledVector(d,lo);return i*h+lo<m*.1?'stuck':'part'}a.p.copy(t)}}
  if(rt){const q=new Q().setFromAxisAngle(rt[0],rt[1]*t).multiply(a.q).normalize();if(free(a.p,q))a.q.copy(q);else{const o=makeRoom(a.p,q,.2);if(!o)return'noturn';a.p.copy(o);a.q.copy(q)}}}
// --- every piece is solid. The only things that may share space are real fits: a pipe in a hub, and whatever sits on a motor's shaft.
const TOL=.003;
const fits=(a,ai,b,bi)=>{const ea=PARTS[a.id].engine&&ai===1,eb=PARTS[b.id].engine&&bi===1;if(!(ea||eb)&&!(PARTS[a.id].shaft&&isW(b.id)||PARTS[b.id].shaft&&isW(a.id)))return false;
  const ax=m=>PARTS[m.id].engine?new V(1,0,0).applyQuaternion(m.q):axisOf(m.id,m.q),x=ax(a),y=ax(b);return!!x&&!!y&&sameLine(a.p,x,b.p,y,.03)};
const shapeOf=c=>c.s==='b'?new RAPIER.Cuboid(...c.h):new RAPIER.Cylinder(c.h/2,c.r);
const heldAt=(P,R)=>flat(held.bp).map(r=>({id:r.id,dim:r.dim,p:new V(...r.p).applyQuaternion(R).add(P),q:R.clone().multiply(new Q(...r.q))}));
function bumps(mine){const out=[]; // everything these parts would be inside of, with the way out
  for(const m of mine)colsOf(m.id,m.dim).forEach((c,hi)=>{const sh=shapeOf(c),cp=new V(...c.p).applyQuaternion(m.q).add(m.p),cq=m.q.clone().multiply(shapeQ(c)),l=[];world.intersectionsWithShape(cp,cq,sh,k=>{if(k.handle!==body.h)l.push(k);return true});
    for(const k of l){const o=colMap.get(k.handle);if(o&&fits(m,hi,wp(o),o.cols.findIndex(x=>x.handle===k.handle)))continue;const h=k.contactShape(sh,cp,cq,0);if(h&&h.distance<0)out.push({d:-h.distance,n:v3(h.normal1),o})}});return out}
const worst=l=>l.reduce((m,x)=>x.d>m.d?x:m,{d:0});
const sunk=(P,R)=>worst(bumps(heldAt(P,R))).d;
function makeRoom(P,R,max=.5){const p=P.clone(),rs=heldAt(P,R),last=new V();for(let i=0;i<14;i++){const w=worst(bumps(rs));if(w.d<=TOL)return p;last.copy(w.n).multiplyScalar(w.d-TOL*.3);p.add(last);for(const r of rs)r.p.add(last);if(p.distanceTo(P)>max)return null}return null}
function slideRoom(P,R,x,max,ok){for(let t=0;t<=max;t+=.02)for(const s of t?[1,-1]:[1]){const p=P.clone().addScaledVector(x,t*s);if(sunk(p,R)<=TOL&&ok(p))return p}return null}
function lineUp(P,R,d){const b=held.bp;if(b.parts.length!==1||b.kids?.length)return null;const id=b.parts[0].id,x=axisOf(id,R);if(!x||Math.abs(x.dot(d))<.7)return null; // pushed along its own length, a pipe finds the hub
  for(const{o}of contacts(id,b.parts[0].dim,P,R,.03)){const t=wp(o),y=PARTS[o.id].engine?new V(1,0,0).applyQuaternion(t.q):axisOf(o.id,t.q);if(y&&(PARTS[o.id].engine||isW(id)!==isW(o.id))&&sameLine(P,x,t.p,y,.09))return t.p.clone().addScaledVector(y,P.clone().sub(t.p).dot(y))}return null}
export const blocked=()=>!!held.bp&&held.blocked;
const POSES=[new Q(),new Q().setFromAxisAngle(new V(0,0,1),Math.PI/2),new Q().setFromAxisAngle(new V(1,0,0),Math.PI/2),new Q().setFromAxisAngle(new V(1,0,0),Math.PI)];
export function cast(o,d,max,excl){const r=new RAPIER.Ray(o,d),h=world.castRayAndGetNormal(r,max,false,undefined,undefined,excl);if(!h)return null;const t=h.timeOfImpact??h.toi;return{t,p:o.clone().addScaledVector(d,t),n:v3(h.normal),col:h.collider,part:colMap.get(h.collider.handle)||null}}
const ext=(pts,q,ax,off)=>{let a=1e9,b=-1e9;const t=new V();for(const p of pts){const d=t.copy(p).applyQuaternion(q).dot(ax)+(off||0);if(d<a)a=d;if(d>b)b=d}return[a,b]};
const nearestAxis=(q,want,n)=>{let best=null,bd=-1;for(const a of[new V(1,0,0),new V(0,1,0),new V(0,0,1)]){a.applyQuaternion(q);a.addScaledVector(n,-a.dot(n));if(a.length()<.7)continue;a.normalize();const d=a.dot(want);if(Math.abs(d)>bd){bd=Math.abs(d);best=d<0?a.negate():a}}return best};
export function aim(o,d,right,dt,excl){ // position the held item each frame
  if(!held.bp)return;if(held.adj){const a=held.adj;held.p.copy(a.p);held.q.copy(a.q);held.snap=true;held.blocked=sunk(a.p,a.q)>TOL*2;const k=held.fresh?1:1-Math.exp(-dt*30);held.fresh=false;held.mesh.position.lerp(a.p,k);held.mesh.quaternion.slerp(a.q,k);held.mesh.traverse(m=>{if(m.isMesh)m.material=held.blocked?NOROOM:GHOST});return}
  const hit=cast(o,d,4.8,excl);held.hit=hit;let P,R;const yawQ=new Q();
  const isWheel=PARTS[held.bp.parts[0].id].wheel&&held.bp.parts.length===1;
  if(hit&&hit.col){let n=hit.n.clone();if(n.dot(d)>0)n.negate();const tp=hit.part,tw=tp&&partPose(tp);
    let side;if(tw)side=nearestAxis(tw.q,right,n);if(!side){side=right.clone();side.addScaledVector(n,-side.dot(n));if(side.length()<.1)side.set(0,1,0).addScaledVector(n,-n.y);side.normalize();
      if(Math.abs(n.y)>.7){const a=Math.round(Math.atan2(side.z,side.x)/(Math.PI/12))*(Math.PI/12);side.set(Math.cos(a),0,Math.sin(a)).addScaledVector(n,-side.dot(n)).normalize()}else{side.y=0;side.normalize()}}
    const sl=slide(hit,tp,tw,n,side);held.slid=sl&&!sl.still;held.onDisc=!!sl?.still;if(sl){P=sl.p;R=sl.q}else{
    const fwd=new V().crossVectors(side,n);R=new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side,n,fwd));
    R.multiply(yawQ.setFromAxisAngle(new V(0,1,0),held.yaw)).multiply(POSES[held.pose]);
    P=hit.p.clone();const[lo]=ext(held.pts,R,n);P.addScaledVector(n,-lo-.0+(isWheel?.03:0));
    if(tw&&!isWheel){const tpts=pointsOf(tp.id,tp.dim);for(const t of[side,fwd]){const T=ext(tpts,tw.q,t,tw.p.dot(t)),H=ext(held.pts,R,t),o0=P.dot(t);let best=.13,to=null;for(const c of[T[0]-H[0],T[1]-H[1],T[0]-H[1],T[1]-H[0],(T[0]+T[1]-H[0]-H[1])/2]){const e=Math.abs(c-o0);if(e<best){best=e;to=c}}if(to!==null)P.addScaledVector(t,to-o0)}}}
    held.snap=true;
  }else{P=o.clone().addScaledVector(d,held.dist);const f=new V().crossVectors(right,new V(0,1,0));R=new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right,new V(0,1,0),f)).multiply(yawQ.setFromAxisAngle(new V(0,1,0),held.yaw)).multiply(POSES[held.pose]);const lo=ext(held.pts,R,new V(0,1,0))[0];P.y=Math.max(P.y,-lo+.05);held.snap=false}
  const sl=held.snap&&held.slid;let to;
  if(held.snap&&held.onDisc)to=sunk(P,R)<=TOL?P.clone():null;else if(sl){const x=axisOf(held.bp.parts[0].id,R)||new V(1,0,0).applyQuaternion(R),b=held.bp.parts[0];to=slideRoom(P,R,x,1.1,p=>contacts(b.id,b.dim,p,R,.03).some(c=>c.o===held.hit.part))}else to=makeRoom(P,R);
  held.blocked=!to;if(to){if(held.snap&&held.hit?.part&&to.distanceTo(P)>.01){const t=heldAt(to,R).flatMap(m=>contacts(m.id,m.dim,m.p,m.q).map(c=>c.o));if(!t.includes(held.hit.part))held.hit={...held.hit,part:t[0]||null}}P=to}
  held.p.copy(P);held.q.copy(R);const k=held.fresh?1:1-Math.exp(-dt*22);held.fresh=false;held.mesh.position.lerp(P,k);held.mesh.quaternion.slerp(R,k);
  held.mesh.traverse(m=>{if(m.isMesh)m.material=held.blocked?NOROOM:held.snap?GHOST:m.userData.m});
}
// --- what does it touch, and so what does it join?
const isW=id=>!!PARTS[id].wheel,axisOf=(id,q)=>PARTS[id].shaft?new V(1,0,0).applyQuaternion(q):isW(id)?new V(0,1,0).applyQuaternion(q):null;
const wheelR=id=>colsOf(id)[0].r,wheelH=id=>colsOf(id)[0].h;
function slide(hit,tp,tw,n,side){ // wheels thread onto pipes, pipes go through hubs, and anything centres itself on a motor shaft
  const b=held.bp;if(!tp||b.parts.length!==1||b.kids?.length)return null;const id=b.parts[0].id,L=(b.parts[0].dim||PARTS[id].dim||[0])[0],sh=PARTS[id].shaft,wh=isW(id),rel=hit.p.clone().sub(tw.p);
  const lay=(x,p)=>{const from=sh?new V(1,0,0):new V(0,1,0);return{p,q:new Q().setFromUnitVectors(from,x.clone().normalize())}};
  if(PARTS[tp.id].shaft&&wh){const x=axisOf(tp.id,tw.q),l=(tp.dim||PARTS[tp.id].dim)[0]/2;let t=rel.dot(x);const s=t<0?-1:1;if(l-Math.abs(t)<.18)t=s*Math.max(0,l-wheelH(id)/2);return lay(x.clone().multiplyScalar(s),tw.p.clone().addScaledVector(x,t))}
  if(isW(tp.id)&&sh){const x=axisOf(tp.id,tw.q),s=Math.sign(n.dot(x))||1,rad=rel.clone().addScaledVector(x,-rel.dot(x)).length();if(Math.abs(n.dot(x))<.8||rad>wheelR(tp.id)*.5)return null;return lay(x,tw.p.clone().addScaledVector(x,s*[1,0,-1,0][held.pose]*(L-wheelH(tp.id))/2))}
  if(PARTS[id].engine&&(sh||PARTS[tp.id].shaft||isW(tp.id))){ // offer the motor's shaft up to the end of a pipe or a hub
    const x=axisOf(tp.id,tw.q),l=(PARTS[tp.id].shaft?(tp.dim||PARTS[tp.id].dim)[0]:wheelH(tp.id))/2,t=rel.dot(x),s=t<0?-1:1;if(PARTS[tp.id].shaft?l-Math.abs(t)>.35:Math.abs(n.dot(x))<.8)return null;
    const X=x.clone().multiplyScalar(s),up=Math.abs(X.y)>.9?new V(0,0,1):new V(0,1,0);up.addScaledVector(X,-up.dot(X)).normalize();return{p:tw.p.clone().addScaledVector(X,l+.33),q:new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X,up,new V().crossVectors(X,up))).multiply(new Q().setFromAxisAngle(new V(1,0,0),held.pose*Math.PI/2))}}
  if(PARTS[tp.id].servo){const x=new V(0,1,0).applyQuaternion(tw.q);if(n.dot(x)<.8||rel.dot(x)<.1)return null; // centred on the disc; aim left or right of its middle to hold something long by its end
    if(wh)return{...lay(x,tw.p.clone().addScaledVector(x,.13+wheelH(id)/2)),still:1};
    const q=new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side,x,new V().crossVectors(side,x))).multiply(new Q().setFromAxisAngle(new V(0,1,0),held.yaw)).multiply(POSES[held.pose]),p=tw.p.clone().addScaledVector(x,.13-ext(held.pts,q,x)[0]),l=new V(1,0,0).applyQuaternion(q);
    if(L>.5&&Math.abs(l.dot(x))<.3){const t=rel.dot(l);if(Math.abs(t)>.03)p.addScaledVector(l,Math.sign(t)*(L/2-.1))}return{p,q,still:1}}
  if(PARTS[tp.id].engine){const x=new V(1,0,0).applyQuaternion(tw.q),t=rel.dot(x),s=t<0?-1:1,rad=rel.clone().addScaledVector(x,-t).length();if(Math.abs(t)<.3||rad>.16)return null;const X=x.clone().multiplyScalar(s);
    if(sh)return lay(X,tw.p.clone().addScaledVector(X,.33+L/2));if(wh)return lay(X,tw.p.clone().addScaledVector(X,.33+wheelH(id)/2));
    const up=new V(0,1,0).applyQuaternion(tw.q),q=new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(up,X,new V().crossVectors(up,X))).multiply(new Q().setFromAxisAngle(new V(0,1,0),held.yaw)).multiply(POSES[held.pose]),lo=ext(held.pts,q,X)[0];return{p:tw.p.clone().addScaledVector(X,.45-lo),q}}
  return null}
function contacts(id,dim,P,q,grow=.03,not){const out=[];colsOf(id,dim).forEach((c,hi)=>{const s=c.s==='b'?new RAPIER.Cuboid(c.h[0]+grow,c.h[1]+grow,c.h[2]+grow):new RAPIER.Cylinder(c.h/2+grow,c.r+grow),cp=new V(...c.p).applyQuaternion(q).add(P),cq=q.clone().multiply(shapeQ(c));world.intersectionsWithShape(cp,cq,s,k=>{const o=colMap.get(k.handle);if(o&&o!==not)out.push({o,hi,oi:o.cols.findIndex(x=>x.handle===k.handle)});return true})});return out}
const threaded=(a,b)=>{ // a, b: {id,dim,p,q}. Is one a shaft running through the other, a wheel?
  if(PARTS[b.id].shaft)[a,b]=[b,a];if(!PARTS[a.id].shaft||!isW(b.id))return false;const x=axisOf(a.id,a.q);return sameLine(a.p,x,b.p,axisOf(b.id,b.q),.09)&&Math.abs(b.p.clone().sub(a.p).dot(x))<(a.dim||PARTS[a.id].dim)[0]/2+wheelH(b.id)};
const wp=p=>({id:p.id,dim:p.dim,...partPose(p)});
const freeAxle=p=>PARTS[p.id].shaft&&!p.asm.host&&!p.asm.pinned&&p.asm.parts.some(w=>isW(w.id)&&threaded(wp(p),wp(w)));
const along=(p,q)=>{const x=axisOf(p.id,partPose(p).q),y=axisOf(q.id,partPose(q).q);return !!x&&!!y&&sameLine(partPose(p).p,x,partPose(q).p,y,.09)};
const onHinge=p=>{const a=p.asm,w=partPose(p);return!!a.host&&sameLine(a.pos,a.host.ax.clone().applyQuaternion(a.host.part.asm.quat),w.p,axisOf(p.id,w.q),.09)}; // already turns about its own length
function canAxle(p){const a=p.asm;if(a.host&&(a.host.own===p||onHinge(p)||[...p.links].some(n=>along(p,n))))return false;return!p.pinned&&!a.wheels.some(w=>w.host.part===p&&w.host.own.apart)&&p.links.size>0&&[...p.links].every(n=>!isW(n.id)||!along(p,n))&&islands(a.parts,p).length===1&&a.wheels.every(w=>w.host.part!==p||w.parts.some(x=>threaded(wp(p),wp(x))))}
const onShaft=(e,l,part)=>{const x=new V(1,0,0).applyQuaternion(e.q),ax=axisOf(part.id,part.q);return l.has(1)&&(ax&&sameLine(e.p,x,part.p,ax,.07)||!l.has(0))};
const onDisc=l=>l.includes(1)&&!l.includes(0),disc=w=>{const X=new V(0,1,0).applyQuaternion(w.q);return{X,A:w.p.clone().addScaledVector(X,.1)}}; // a servo's turning face
function decide(){ // {mode:'solid'|'spin'|'motor'|'pin'|'loose', tp:part it joins, me:index of the held part that joins, A, X, all:contacts}
  const h=held,P=h.p,R=h.q,mine=h.bp.parts.map(r=>({id:r.id,dim:r.dim,p:new V(...r.p).applyQuaternion(R).add(P),q:R.clone().multiply(new Q(...r.q))})),hit=h.adj?null:h.hit;if(!h.snap)return{mode:'loose',all:[]};
  const all=[];mine.forEach((m,me)=>{for(const c of contacts(m.id,m.dim,m.p,m.q,h.adj?.04:.03))all.push({...c,me})});
  const spinner=mine.find(m=>isW(m.id)),lone=mine.length===1&&!h.bp.kids?.length,near=p=>{let b=0,d=1e9;mine.forEach((m,i)=>{const e=m.p.distanceTo(p);if(e<d){d=e;b=i}});return b};
  let r=null;
  for(const c of all)if(PARTS[c.o.id].servo&&(!hit?.part||hit.part===c.o)&&onDisc(all.filter(k=>k.o===c.o).map(k=>k.oi))){r={mode:'motor',servo:1,tp:c.o,me:c.me,...disc(partPose(c.o))};break}
  if(!r)for(const c of all){const m=mine[c.me];if(!PARTS[m.id].servo||c.hi!==1||!onDisc(all.filter(k=>k.o===c.o&&k.me===c.me).map(k=>k.hi)))continue;const b=all.find(k=>k.me!==c.me||k.hi!==1);
    r=b?{mode:'solid',tp:b.o,me:b.me}:{mode:'motor',servo:1,rev:1,tp:c.o,me:c.me,...disc(m)};break}
  if(!r)for(const c of all)if(PARTS[c.o.id].engine){const e=partPose(c.o),l=new Set(all.filter(k=>k.o===c.o&&k.me===c.me).map(k=>k.oi));if(onShaft(e,l,mine[c.me])){const X=new V(1,0,0).applyQuaternion(e.q),A=e.p.clone().addScaledVector(X,Math.sign(mine[c.me].p.clone().sub(e.p).dot(X))*.4);r={mode:'motor',tp:c.o,me:c.me,A,X};break}}
  if(!r&&!(hit?.part&&!axisOf(hit.part.id,R)))for(const c of all){const m=mine[c.me];if(!PARTS[m.id].engine||!axisOf(c.o.id,R)||!onShaft(m,new Set(all.filter(k=>k.o===c.o&&k.me===c.me).map(k=>k.hi)),wp(c.o)))continue;
    const X=new V(1,0,0).applyQuaternion(m.q);r=c.o.asm.host?{mode:'solid',tp:c.o.asm.host.part,me:c.me,drives:c.o}:{mode:'motor',under:1,tp:c.o,me:c.me,X,A:m.p.clone().addScaledVector(X,Math.sign(wp(c.o).p.sub(m.p).dot(X))*.4),drives:c.o};break}
  if(!r)for(const c of all)if(threaded(mine[c.me],wp(c.o))&&!(r&&!r.tp.asm.host&&c.o.asm.host===null)){r={mode:'solid',tp:c.o,me:c.me,axle:1};if(c.o.asm.host)break}
  if(r?.axle&&isW(mine[r.me].id)&&!r.tp.asm.host&&(r.tp.pinned||r.tp.links.size&&!canAxle(r.tp)&&!r.tp.asm.parts.some(isWheelOn(r.tp)))){r={...r,mode:'spin',A:mine[r.me].p.clone(),X:axisOf(mine[r.me].id,mine[r.me].q)}}
  let tp=r?r.tp:hit?.part;
  if(!r&&h.adj&&all.length){const s=[...all].sort((a,b)=>(isW(a.o.id)-isW(b.o.id))||(!!a.o.asm.host-!!b.o.asm.host)||partPose(a.o).p.distanceTo(mine[a.me].p)-partPose(b.o).p.distanceTo(mine[b.me].p));tp=s[0].o}
  if(!r&&tp){const ci=all.find(c=>c.o===tp),me=ci?ci.me:near(hit?hit.p:partPose(tp).p),at=hit?hit.p.clone():mine[me].p.clone();
    const set=spinner&&mine.some(m=>PARTS[m.id].shaft&&threaded(m,spinner));
    if(spinner&&(set||!isW(tp.id))){const X=axisOf(spinner.id,spinner.q);r={mode:'spin',tp,me,X,A:lone?spinner.p.clone():spinner.p.clone().addScaledVector(X,at.clone().sub(spinner.p).dot(X))}}
    else if(!spinner&&!PARTS[mine[me].id].shaft&&freeAxle(tp)){const t=partPose(tp),X=axisOf(tp.id,t.q);r={mode:'spin',tp,me,X,A:t.p.clone().addScaledVector(X,at.clone().sub(t.p).dot(X)),under:1}}
    else r={mode:'solid',tp,me}}
  if(r&&h.flip){if(r.mode==='solid'){const m=mine[r.me],t=partPose(r.tp),X=axisOf(m.id,m.q)&&r.axle?axisOf(m.id,m.q):axisOf(r.tp.id,t.q)||axisOf(m.id,m.q)||(hit?hit.n.clone():new V(0,1,0).applyQuaternion(R)),o=axisOf(r.tp.id,t.q)?t.p:axisOf(m.id,m.q)?m.p:hit?hit.p:m.p,at=hit?hit.p:m.p;r={...r,mode:'spin',axle:0,X,A:o.clone().addScaledVector(X,at.clone().sub(o).dot(X))}}else r={mode:'solid',tp:r.tp,me:r.me,servo:0}}
  if(!r)r=spinner?{mode:'loose'}:{mode:'pin',me:hit?near(hit.p):0};r.all=all;r.mine=mine;r.air=!hit;return r}
const isWheelOn=p=>w=>isW(w.id)&&threaded(wp(p),wp(w));
export function preview(){if(!held.bp)return null;const r=decide();held.plan=r;return{blocked:held.blocked,mode:r.mode,on:r.tp?.id,dim:r.tp?.dim,spins:!!r.tp&&(!!r.tp.asm.host||r.tp.asm.parts.some(p=>isW(p.id)))||r.mode==='solid'&&!!r.axle,can:!!r.tp&&!r.drives,air:r.air,drives:r.drives?.id,servo:!!r.servo&&r.mode==='motor'}}
function axleize(p){ // a pipe fixed to a frame gets a wheel: from now on it turns in its mounting
  const a=p.asm,w=partPose(p),X=axisOf(p.id,w.q),host=[...p.links].sort((m,n)=>partPose(m).p.distanceTo(w.p)-partPose(n).p.distanceTo(w.p))[0],ks=joints(a).filter(k=>k[1]===p);
  for(const k of ks)unhost(k[0]);for(const n of p.links)n.links.delete(p);p.links.clear();const lp=p.lp,lq=p.lq;drop(p);const c=new Asm(a.pos,a.quat);attach(c,p,lp,lq);const hp=partPose(host).p;hang(c,host,w.p.clone().addScaledVector(X,hp.sub(w.p).dot(X)),X,null,p);
  for(const k of ks){const o=k[5];p.links.add(o);o.links.add(p);mergeInto(c,k[0])}a.fix();return c}
// Older builds welded a wheel's pipe to whatever turning part it was mounted on. Give each such pipe its own hinge.
function modernise(root){for(const a of tree(root))for(const p of[...a.parts]){if(!a.host||p.asm!==a||!PARTS[p.id].shaft||a.host.own===p||onHinge(p))continue;
  const base=islands(a.parts,p).find(c=>c.includes(a.host.own)),on=w=>isW(w.id)&&threaded(wp(p),wp(w));if(!base||base.some(on)||!a.parts.some(on))continue;const m=[...p.links].filter(n=>base.includes(n));if(!m.length||m.some(n=>along(p,n)))continue;
  for(const n of m){n.links.delete(p);p.links.delete(n)}splitUp(a);const t=partPose(p),X=axisOf(p.id,t.q);hang(p.asm,m[0],t.p.clone().addScaledVector(X,partPose(m[0]).p.sub(t.p).dot(X)),X,null,p)}}
const link=(p,o)=>{p.links.add(o);o.links.add(p)};
function motorise(a){ // engines in a, and engines that a now sits against: anything lined up on their shaft gets driven
  for(const e of a.parts.filter(p=>PARTS[p.id].engine)){const w=partPose(e),X=new V(1,0,0).applyQuaternion(w.q),cs=contacts(e.id,e.dim,w.p,w.q,.03,e);for(const o of new Set(cs.map(c=>c.o))){const l=new Set(cs.filter(c=>c.o===o).map(c=>c.hi));if(!axisOf(o.id,new Q())||!onShaft(w,l,wp(o)))continue;const c=o.asm;if(c===e.asm)continue;if(c.host){const hp=c.host.part;if(hp.asm!==e.asm&&!e.asm.host&&canMerge(hp.asm,e.asm)){link(e,hp);mergeInto(hp.asm,e.asm)}if(hp.asm===e.asm)c.host.motor=e}else if(!c.pinned&&rootOf(c)!==rootOf(e.asm))hang(c,e,w.p.clone().addScaledVector(X,Math.sign(wp(o).p.sub(w.p).dot(X))*.4),X,e,o)}}}
const discPairs=(all,ps)=>{const out=[],seen=new Set();for(const c of all){const k=c.me+':'+c.o.cols[0]?.handle;if(seen.has(k))continue;seen.add(k);const l=all.filter(x=>x.me===c.me&&x.o===c.o);if(PARTS[c.o.id].servo&&onDisc(l.map(x=>x.oi)))out.push([c.o,c.o,ps[c.me]]);else if(PARTS[ps[c.me].id].servo&&onDisc(l.map(x=>x.hi)))out.push([ps[c.me],c.o,ps[c.me]])}return out}; // [servo, the other machine's part, my part]
export function place(fasten,vel){ // returns 'fixed' | 'spin' | 'motor' | 'air' | 'loose'
  const h=held,bp=h.bp,adj=h.adj,d=fasten?decide():{mode:'loose'},a=build(bp,h.p.clone(),h.q.clone());letGo();
  if(d.mode==='loose'){if(vel)for(const b of tree(a))b.body.setLinvel(vel,true);return'loose'}
  const me=a.parts[d.me],tp=d.tp,hits=d.all.map(c=>[a.parts[c.me],c.o,c.oi]),faces=discPairs(d.all,a.parts).filter(f=>d.mode!=='solid'||!(a.parts[d.me]===f[2]&&f[1]===d.tp));let A=a,out='fixed';
  if(d.mode==='pin'||adj?.pinned&&!tp?.asm.host&&d.mode==='solid')me.pinned=true;
  if(d.mode==='solid'){let C=tp.asm;if(d.axle&&isW(me.id)&&canAxle(tp))C=axleize(tp);
    if(!canMerge(C,a))a.parts.forEach(p=>p.pinned=false);link(me,tp);for(const[p,o]of hits)if(o.asm===C&&o!==tp&&!faces.some(f=>f[1]===o&&f[2]===p))link(p,o);A=C.parts.length>=a.parts.length||C.host?mergeInto(C,a):mergeInto(a,C)}
  if(d.mode==='spin'||d.mode==='motor'){out=d.mode;if(d.under&&!tp.asm.host){if(d.drives&&tp.asm.pinned)me.pinned=true;a.fix();hang(tp.asm,me,d.A,d.X,d.drives?me:null,tp);out=d.drives?'motor':'fixed'}else hang(a,tp,d.A,d.X,d.rev?me:d.mode==='motor'?tp:null,me);if(d.servo)out='servo'}
  // everything else it touches
  for(const[p,o]of hits){const O=o.asm;if(!O||!asms.has(O)||O===p.asm||o===tp||faces.some(f=>f[1]===o&&f[2]===p))continue;
    if(threaded(wp(p),wp(o))){if(canMerge(p.asm,O)&&(O.host||!O.pinned)&&!(isW(p.id)&&O.parts.length>1)){link(p,o);A=mergeInto(p.asm,O)}continue}
    if(rootOf(O)===rootOf(p.asm)||d.mode==='spin'&&!d.under||d.mode==='motor')continue;
    if(PARTS[p.id].shaft&&!p.asm.host&&!PARTS[o.id].shaft&&p.asm.parts.some(isWheelOn(p))&&(!p.asm.pinned||O.host||O.pinned)){const t=partPose(p),X=axisOf(p.id,t.q);hang(p.asm,o,t.p.clone().addScaledVector(X,partPose(o).p.sub(t.p).dot(X)),X,null,p);out='spin';continue}
    if(freeAxle(o)&&!PARTS[p.id].shaft&&!isW(p.id)){const t=partPose(o),X=axisOf(o.id,t.q);hang(O,p,t.p.clone().addScaledVector(X,partPose(p).p.sub(t.p).dot(X)),X,null,o);continue}
    if(O.host||O.parts.some(x=>isW(x.id))||!canMerge(p.asm,O))continue;link(p,o);const P0=p.asm;A=P0.host||P0.parts.length>=O.parts.length?mergeInto(P0,O):mergeInto(O,P0)}
  for(const[s,o,p]of faces){const t=s===p?o:p;if(rootOf(s.asm)===rootOf(t.asm))continue;const{A:F,X}=disc(partPose(s)),free=b=>!b.host&&!b.pinned;if(!free(t.asm)&&!free(s.asm)){const b=[t.asm,s.asm].filter(b=>!b.host).sort((m,n)=>m.parts.length-n.parts.length)[0];if(b){b.parts.forEach(q=>q.pinned=false);b.fix()}} // both pinned in place: the servo holds the smaller one from now on
    if(!t.asm.host&&!t.asm.pinned)hang(t.asm,s,F,X,s,t);else if(!s.asm.host&&!s.asm.pinned)hang(s.asm,t,F,X,s,s);else continue;if(out==='fixed')out='servo'}
  A=me.asm;A.fix();A.sync(true);motorise(A);A=me.asm;A.fix();if(d.drives)out='motor';for(const b of tree(rootOf(me.asm)))b.body.wakeUp();
  return d.mode==='pin'?(A.parts.length===1&&adj?'air':'fixed'):out}
export function take(part){ // pull one part off whatever it belongs to
  const asm=part.asm,r={id:part.id,dim:part.dim,color:part.color,on:part.on};
  for(const w of[...asm.wheels]){if(w.host.motor===part)w.host.motor=null;if(w.host.part===part)unhost(w)}if(asm.host?.own===part)unhost(asm);
  for(const n of part.links)n.links.delete(part);part.links.clear();
  if(asm.parts.length===1){asm.kill();return r}drop(part);splitUp(asm);return r}
export function takeAll(asm){asm=rootOf(asm);const bp=centre(capture(asm));removeAsm(asm);return bp}
export function togglePin(part){let a=part.asm;if(a.host)a=rootOf(a),part=a.parts[0];if(a.pinned)a.parts.forEach(p=>p.pinned=false);else part.pinned=true;bump(a);a.fix();a.body.wakeUp();for(const w of tree(a))w.body.wakeUp();return a.pinned}
export function recolor(part,c){part.color=c;bump(part.asm);const m=part.mesh,a=part.asm;a.group.remove(m);part.mesh=makeMesh(part);part.mesh.position.copy(part.lp);part.mesh.quaternion.copy(part.lq);a.group.add(part.mesh)}
export function cutRecord(r){const d=PARTS[r.id];if(!d.cut)return null;const dim=r.dim||d.dim;if(d.cut===3)return[0,1,2].map(()=>({id:'plank',dim:[dim[0],.04,.2]}));if(dim[0]<.35)return null;const n=[dim[0]/2,dim[1],dim[2]];return[{...r,dim:n},{...r,dim:n}]}
export const removeAsm=a=>{if(!asms.has(a))return;for(const w of[...a.wheels])removeAsm(w);a.kill()};
// --- machines
export const drive={seat:null,f:0,s:0,boost:false,up:false,x:[0,0,0,0,0]}; // x: the extra buttons 1 to 4
const T=new V(),D=new V(),U=new V();
let clock=0;export const setNow=t=>clock=t;
// strength 0 would lock the joint solid in Rapier instead of letting it go
const motor=(j,v,k,most=1e12)=>{j.setMotorMaxForce(most);j.configureMotorVelocity(v,Math.max(k,1e-4))};
// A plain motor pushes in proportion to the weight it turns. Steering has to beat the grip of a loaded tyre with next to nothing on its shaft, so it gets a stiff motor with a torque limit (N m) instead.
const STIFF=1e5,FULL=20000,STEER=3000;
const grunt=id=>id==='castor'?6:1; // small wheels weigh little, and would push little
const pressed=(k,side=1)=>Math.max(-1,Math.min(1,(k.u||0)*Math.max(drive.f,0)+(k.d||0)*Math.max(-drive.f,0)+side*((k.l||0)*Math.max(-drive.s,0)+(k.r||0)*Math.max(drive.s,0))+[1,2,3,4].reduce((n,i)=>n+(k[i]||0)*drive.x[i],0)));
const turnOf=a=>a.host&&(a.host.own.turn?a.host.own:a.parts.find(p=>p.turn));
// --- a calm physics step
// Every part keeps its own hit box after it is joined. Parts welded into one body can't move against each other; anything that turns bumps into the rest of its machine like into everything else.
// p.ok holds the exceptions: the two halves of a joint, pipes in hubs, and pieces an older save already had inside each other.
let simT=0,kins=1,events;const kin=(a,b)=>{const k=a.kin&&a.kinT>simT?a.kin:b.kin&&b.kinT>simT?b.kin:kins++;a.kin=b.kin=k;a.kinT=b.kinT=simT+.7};
export const body={h:-1}; // the player's collider: it stands on parts and nudges them, but must never squeeze them
const hooks={filterContactPair(c1,c2){if(c1===body.h||c2===body.h)return null;const p=colMap.get(c1),q=colMap.get(c2);if(p&&q){const a=p.asm,b=q.asm;if(a===b||p.ok?.has(q)||a.kin&&a.kin===b.kin&&a.kinT>simT)return null}return RAPIER.SolverFlags.COMPUTE_IMPULSE},filterIntersectionPair:()=>true};
// No single step may add much speed. A shove takes several steps, a glitch happens in one.
const LV=1,AV=15,LMAX=80,AMAX=75;
const solids=p=>{const w=partPose(p);return colsOf(p.id,p.dim).map((d,i)=>({c:p.cols[i].shape,p:new V(...d.p).applyQuaternion(w.q).add(w.p),q:w.q.clone().multiply(shapeQ(d)),r:d.s==='b'?Math.hypot(...d.h):Math.hypot(d.h/2,d.r)}))};
const gap=(A,B,near)=>{let g=1;for(const a of A)for(const b of B)if(a.p.distanceTo(b.p)<a.r+b.r+near){const h=a.c.contactShape(a.p,a.q,b.c,b.p,b.q,near);if(h&&h.distance<g)g=h.distance}return g};
const allow=(p,q)=>{(p.ok??=new Set()).add(q);(q.ok??=new Set()).add(p)};
const round=(p,a)=>{const w=partPose(p),x=axisOf(p.id,w.q);return!!a.host&&!!x&&sameLine(a.pos,a.host.ax.clone().applyQuaternion(a.host.part.asm.quat),w.p,x,.03)}; // spins about its own middle, so it only ever rubs
function jammed(a){if(a.body.isFixed())return false;const ra=rootOf(a);return a.parts.some(p=>solids(p).some((s,i)=>{let bad=false;world.intersectionsWithShape(s.p,s.q,s.c,k=>{const o=colMap.get(k.handle);if(k.handle===body.h||o&&(rootOf(o.asm)===ra||fits(wp(p),i,wp(o),o.cols.findIndex(x=>x.handle===k.handle))))return true;const h=k.contactShape(s.c,s.p,s.q,0);if(h&&h.distance<-.006){bad=true;if(o)rootOf(o.asm).jam=simT+.4}return true});return bad}))}
let sinceJam=0;
function settle(){ // after any change: which parts of a machine belong together, and is anything stuck inside something else?
  if(moved.size){const roots=new Set(),S=new Map(),of=p=>{let v=S.get(p);if(!v)S.set(p,v=solids(p));return v};for(const a of moved)if(asms.has(a)){roots.add(rootOf(a))}moved.clear();
    for(const r of roots)if(tree(r).filter(jammed).length)r.jam=simT+.4;
    for(const r of roots){const t=tree(r);for(const c of t)if(c.host){allow(c.host.part,c.host.own);if(c.host.motor)for(const p of c.parts)if(round(p,c))allow(c.host.motor,p)}
      for(let i=0;i<t.length;i++)for(let j=i+1;j<t.length;j++)for(const p of t[i].parts)for(const q of t[j].parts){if(p.ok?.has(q))continue;const g=gap(of(p),of(q),.01);if(g<-.006||g<.01&&(round(p,t[i])||round(q,t[j])))allow(p,q)}}}
  if((sinceJam+=world.timestep)>.1){sinceJam=0;for(const a of asms)if(a.jam&&!a.host){if(tree(a).filter(jammed).length)a.jam=simT+.4;else if(a.jam<simT)a.jam=0}}}
export function stepWorld(){simT+=world.timestep;settle();const l=[];
  for(const a of asms){if(a.body.isFixed())continue;const v=a.body.linvel(),w=a.body.angvel();l.push([a,Math.hypot(v.x,v.y,v.z),Math.hypot(w.x,w.y,w.z)])}
  world.numSolverIterations=6;world.step(events??=new RAPIER.EventQueue(true),hooks); // Rapier ignores hooks unless it is given an event queue
  const easy=new Set();for(const a of asms)if(a.jam&&!a.host)for(const t of tree(a))easy.add(t); // pieces an old save left inside each other slide apart instead of bursting
  for(const[a,v0,w0]of l){const b=a.body,v=b.linvel(),w=b.angvel(),s=Math.hypot(v.x,v.y,v.z),r=Math.hypot(w.x,w.y,w.z);
    if(!Number.isFinite(s+r)||!Number.isFinite(b.translation().y)){b.setTranslation(a.group.position,true);b.setRotation(a.group.quaternion,true);b.setLinvel({x:0,y:0,z:0},true);b.setAngvel({x:0,y:0,z:0},true);continue}
    const slow=easy.has(a),m=slow?Math.max(1.2,v0*.97):Math.min(LMAX,v0*1.1+LV),n=slow?Math.max(2,w0*.97):Math.min(AMAX,w0*1.2+AV);if(s>m){const k=m/s;b.setLinvel({x:v.x*k,y:v.y*k,z:v.z*k},true)}if(r>n){const k=n/r;b.setAngvel({x:w.x*k,y:w.y*k,z:w.z*k},true)}}}
const servoHinges=p=>{const a=p.asm,l=a.wheels.filter(w=>w.host.motor===p);if(a.host?.motor===p)l.push(a);return l};
const REACH=[Math.PI/4,Math.PI/2,Math.PI,1e9],RATE=[.7,1.7,4];
function servo(p,seated,dt){ // p.at: how far the disc has turned, p.want: where it should be. Positive is counter-clockwise, looking at the disc.
  const hs=servoHinges(p),o=p.sv,rate=RATE[o.speed],lim=REACH[o.reach];
  hs.forEach((c,i)=>{const h=c.host,r=h.part.asm.quat.invert().multiply(c.quat),n=2*Math.atan2(r.x*h.ax.x+r.y*h.ax.y+r.z*h.ax.z,r.w),d=n-h.rel;h.rel+=Math.atan2(Math.sin(d),Math.cos(d));h.ang=h.off+(c===p.asm?-1:1)*h.rel;if(!i)p.at=h.ang});
  if(p.free){p.want=p.at;p.v=0;for(const c of hs)motor(c.host.joint,0,.3);return}
  const val=seated&&p.fire?pressed(p.fire):0,home=o.reach===3?Math.round(p.want/(2*Math.PI))*2*Math.PI:0;let go=val*rate;
  if(!val&&o.back)go=Math.max(-rate,Math.min(rate,(home-p.want)*6));
  const dv=14*dt*Math.max(1,rate);p.v+=Math.max(-dv,Math.min(dv,go-p.v));if(!val&&!o.back&&Math.abs(p.v)<dv)p.v=0;
  p.want=Math.max(-lim,Math.min(lim,p.want+p.v*dt));if(Math.abs(p.want)>=lim)p.v=0;
  if(!hs.length){p.at=p.want;return}
  const slack=.2,at=p.want;p.want=Math.max(p.at-slack,Math.min(p.at+slack,p.want));p.stall=at!==p.want?Math.min(1,(p.stall||0)+dt*4):Math.max(0,(p.stall||0)-dt*4); // blocked: push, but don't wind up
  const most=(TORQUE[o.torque]||FULL)/hs.length; // the motor is stiff and only this limits it: a soft one pushes in proportion to the weight it turns, so a light pipe couldn't steer a loaded wheel
  for(const c of hs){const e=p.want-h0(c,p),s=c===p.asm?-1:1;motor(c.host.joint,s*Math.max(-rate-1,Math.min(rate+1,p.v+e*14)),STIFF,most);if(Math.abs(p.v)>1e-3||Math.abs(e)>.03){c.body.wakeUp();const b=c.host.part.asm.body;if(!b.isFixed())b.wakeUp()}}}
const h0=c=>c.host.ang;
export function machines(dt,onRocket){
  const sr=drive.seat&&rootOf(drive.seat.asm);let q,f,u,ax;if(sr){q=partPose(drive.seat).q;f=new V(0,0,-1).applyQuaternion(q);u=U.set(0,1,0).applyQuaternion(q);ax=new V().crossVectors(u,f);sr.wasDriven=true;sr.driven=clock}
  let ground=0,eng=0,sg=0;if(sr)eng=tree(sr).reduce((n,a)=>n+a.parts.filter(p=>PARTS[p.id].engine).length,0);
  for(const a of asms){const seated=!!sr&&rootOf(a)===sr,m=a.host?.motor,sv=m&&PARTS[m.id].servo,free=a.host?.own?.free,mOn=m&&!sv&&!free&&(m.on||seated&&drive.f);
    for(const p of a.parts){const d=PARTS[p.id];if(d.servo)servo(p,seated,dt);if(!(d.lift||d.rocket||d.prop))continue;const on=d.lift||p.on||(seated&&!p.free&&((d.rocket?drive.boost:drive.up)||p.fire&&pressed(p.fire)>0))||d.prop&&mOn;p.run=on;if(!on)continue;
      const w=partPose(p);if(d.lift)D.set(0,d.lift,0);else D.set(0,d.rocket?1500:1050,0).applyQuaternion(w.q);if(d.rocket)onRocket(w.p,D);
      if(!a.body.isFixed())a.body.applyImpulseAtPoint(D.multiplyScalar(dt),w.p,true);
      if((d.lift||d.prop)&&!a.body.isFixed()){const v=a.body.linvel(),k=Math.min(a.body.mass()*.3,(d.lift?34:60)*dt);a.body.applyImpulse({x:-v.x*k,y:-v.y*k,z:-v.z*k},true);a.body.applyImpulse({x:-v.x*a.body.mass()*.35*dt,y:-v.y*a.body.mass()*.5*dt,z:-v.z*a.body.mass()*.35*dt},true)}}
    if(!a.host||sv)continue;
    const X=T.copy(a.host.ax).applyQuaternion(a.host.part.asm.quat),j=a.host.joint,wp0=a.parts.find(p=>isW(p.id)&&Math.abs(axisOf(p.id,partPose(p).q).dot(X))>.9);
    const K=seated&&!free&&turnOf(a);
    if(K){const W=new V(...K.turn.v).applyQuaternion(partPose(K).q),flat=!m&&Math.abs(X.dot(u))>.7,val=pressed(K.turn,wp0&&!flat?.4:1),show=flat&&wp0&&!rolls(a),rate=!wp0||show?10:flat?2.5:(eng?8+eng*3:2.6)/wheelR(wp0.id);
      if(!val&&m?.on)motor(j,10,40);else if(flat&&!show&&!m)motor(j,(W.dot(X)<0?-1:1)*val*rate,STIFF,STEER);else motor(j,(W.dot(X)<0?-1:1)*val*rate,(val?(show?40:flat||eng?60:m?40:18):flat&&!show?60:10)*(wp0&&!show?grunt(wp0.id):1));a.body.wakeUp();continue}
    if(!wp0&&!m?.on&&a.wheels.some(w=>w.host.own.apart)){motor(j,0,1e6);if(seated)a.body.wakeUp();continue} // a held axle: its wheels turn on it one by one
    if(free){motor(j,0,0);if(seated){if(wp0)ground++;a.body.wakeUp()}}
    else if(seated&&wp0&&(sg=spinner(a,X,u,ax))){const fast=!m&&Math.abs(X.dot(u))<=.7,go=m?.on?1:drive.f;motor(j,sg*go*(fast?(eng?8+eng*3:2.6)/wheelR(wp0.id):10),go?(fast?(eng?60:18):40):10);a.body.wakeUp();const b=a.host.part.asm.body;if(!b.isFixed())b.wakeUp()}
    else if(seated&&wp0&&!m&&Math.abs(X.dot(u))>.7){const r=rolls(a);if(r){const up=X.dot(u)<0?-1:1,c=sr.body.worldCom(),fr=(a.pos.x-c.x)*f.x+(a.pos.z-c.z)*f.z<0?-1:1,W=axisOf(r.id,partPose(r).q),G=ax.clone().applyAxisAngle(u,-drive.s*.5*fr);let e=Math.atan2(X.dot(new V().crossVectors(W,G)),W.dot(G));if(e>Math.PI/2)e-=Math.PI;if(e<-Math.PI/2)e+=Math.PI;motor(j,Math.max(-5,Math.min(5,e*9)),STIFF,STEER);a.body.wakeUp()}else motor(j,0,.4)}
    else if(seated&&wp0&&(drive.f||!m?.on)){const s=X.dot(ax),sp=(eng?8+eng*3:2.6)*drive.f;motor(j,s*sp/wheelR(wp0.id),(Math.abs(s)>.3?(drive.f?(eng?60:18)*grunt(wp0.id):10):0));if(a.pos.y<wheelR(wp0.id)+.35||Math.abs(sr.body.linvel().y)<.4)ground++;a.body.wakeUp()}
    else if(mOn){motor(j,10*(m.on?1:drive.f),40);a.body.wakeUp();const b=a.host.part.asm.body;if(!b.isFixed())b.wakeUp()}
    else motor(j,0,m?2:wp0?(rootOf(a).wasDriven?4:.4):.15)}
  if(sr&&ground&&!drive.seat.nosteer&&!sr.body.isFixed()&&(drive.s||drive.f)){const lv=sr.body.linvel(),fs=lv.x*f.x+lv.z*f.z,av=sr.body.angvel(),turn=-drive.s*Math.max(-1,Math.min(1,fs/3||0))*1.9;sr.body.setAngvel({x:av.x,y:av.y+(turn-av.y)*Math.min(1,dt*9),z:av.z},true);const sx=-f.z,sz=f.x,sl=lv.x*sx+lv.z*sz,g=Math.min(1,dt*6);sr.body.setLinvel({x:lv.x-sx*sl*g,y:lv.y,z:lv.z-sz*sl*g},true)}
}
// what the driver's seat controls: [{name,kind:'wheel'|'shaft'|'rocket'|'prop'|'engine',p}]. p.free means disconnected.
const wheelsOf=a=>a.parts.filter(x=>isW(x.id)),hingeX=a=>a.host.ax.clone().applyQuaternion(a.host.part.asm.quat);
const rolls=a=>{const X=hingeX(a);return tree(a).slice(1).flatMap(wheelsOf).find(w=>Math.abs(axisOf(w.id,partPose(w).q).dot(X))<.3)}; // the wheel that a swivel steers
const upOf=a=>{const r=rootOf(a),s=drive.seat&&rootOf(drive.seat.asm)===r?drive.seat:tree(r).flatMap(b=>b.parts).find(p=>PARTS[p.id].seat),v=new V(0,1,0);return s?v.applyQuaternion(partPose(s).q):v};
const steering=(a,u)=>!a.host.motor&&Math.abs(hingeX(a).dot(u))>.7&&!!rolls(a);
const swivel=a=>steering(a,upOf(a));
// A wheel that lies flat or faces forwards can't roll the machine along, so when it's connected it simply spins. Which way about its hinge the up arrow turns it (clockwise
// from above, or from outside), or 0 for wheels that roll or steer. left and up are the driver's.
function spinner(a,X,up,left){const m=a.host.motor,f=X.dot(up);if(Math.abs(f)>.7)return m?1:rolls(a)?0:-Math.sign(f);if(Math.abs(X.dot(left))>.3)return 0;
  for(let b=a.host.part.asm;b.host;b=b.host.part.asm)if(steering(b,up)||servoOf(b))return 0;return m?1:wp(a.host.own).p.sub(wp(a.host.part).p).dot(X)<0?1:-1}
const shaftOf=w=>[...w.links].find(n=>PARTS[n.id].shaft&&threaded(wp(n),wp(w)));
const ownPart=(w,last)=>{const a=w.asm,s=shaftOf(w);if(!a.host||!s||!last&&wheelsOf(a).length<2)return null;const g=islands(a.parts,s).find(c=>c.includes(w));return g.some(x=>x!==w&&isW(x.id))?null:[s,g]}; // can this wheel be let go from an axle it shares?
const servoOf=a=>a.host?.motor&&PARTS[a.host.motor.id].servo?a.host.motor:null;
export function driven(p){const a=p.asm;if(PARTS[p.id].servo)return p;if(servoOf(a))return servoOf(a);if(!a.host||!a.host.motor&&(!wheelsOf(a).length))return null;return isW(p.id)&&ownPart(p)?p:a.host.own}
export const isFree=p=>!!(p.free||!PARTS[p.id].servo&&p.asm.host?.own.free);
export const steers=p=>!!p.asm.host&&!PARTS[p.id].servo&&swivel(p.asm);
function letSpin(w,last){const o=ownPart(w,last);if(!o)return false;const[s,g]=o,a=w.asm,W=partPose(w);if(g.includes(a.host.own))a.host.own=s;for(const x of g)if(x.links.delete(s))s.links.delete(x);w.free=true;splitUp(a);hang(w.asm,s,W.p,axisOf(w.id,W.q),null,w);return true}
export function setFree(p,v){let u=driven(p);if(!u)return;if(PARTS[u.id].servo){u.free=v;u.want=u.at;bump(u.asm);for(const b of tree(rootOf(u.asm)))b.body.wakeUp();return}
  if(!v&&u.free&&!u.apart&&u.asm.host.own===u&&isW(u.id)){const c=u.asm,s=c.host.part;if(PARTS[s.id].shaft&&s.asm.host&&threaded(wp(s),wp(u))){unhost(c);u.free=false;link(u,s);mergeInto(s.asm,c);u=driven(u)}}
  const a=u.asm,o=a.host.own;
  if(!ownPart(u)){u.free=v;if(!v)o.free=false}
  else if(v){if(!o.free)letSpin(u)}
  else{const was=o.free;for(const w of wheelsOf(a))w.free=false;o.free=false;if(was)for(const w of wheelsOf(a))if(w!==u)letSpin(w)}
  bump(u.asm);for(const b of tree(rootOf(u.asm)))b.body.wakeUp()}
const onAxle=s=>s.asm.wheels.filter(c=>isW(c.host.own.id)&&c.host.part===s&&threaded(wp(s),wp(c.host.own))).map(c=>c.host.own);
// Arrow buttons. p.turn={v:axis in the part's own frame, pointing at whoever looks at it, u,d,l,r:+1 counter-clockwise or -1 clockwise}; p.fire={u,d,l,r:1} for rockets and propellers.
export const KEYS=['u','d','l','r','1','2','3','4'];
export function setServo(p,k,v){p.sv[k]=v;bump(p.asm);p.asm.body.wakeUp()}
// Servos nobody has set yet get the next free pair of the extra buttons, so they work as soon as you sit down. Returns how many were set.
export function setupServos(seat){const l=tree(rootOf(seat.asm)).flatMap(a=>a.parts),used=new Set(l.flatMap(p=>KEYS.filter(k=>(p.fire||p.turn)?.[k])));let n=0;for(const p of l)if(p.sv&&!p.fire){const k=['1','3'].find(k=>!used.has(k)&&!used.has(String(+k+1)))||'1',j=String(+k+1);p.fire={[k]:-1,[j]:1};used.add(k).add(j);n++}return n}
export const extras=seat=>{const s=new Set();for(const a of tree(rootOf(seat.asm)))for(const p of a.parts)for(const k of'1234')if((p.fire||p.turn)?.[k])s.add(k);return[...s].sort()};
export function bind(c,key,val,seat){let u=c.p;if(c.kind==='rocket'||c.kind==='prop'){u.fire={...u.fire,[key]:val?1:0};if(!KEYS.some(k=>u.fire[k]))u.fire=null;bump(u.asm);return}
  if(c.kind==='servo'){u.fire={...u.fire,[key]:val};u.free=false;if(val&&(key==='l'||key==='r'))seat.nosteer=true;bump(u.asm);return}
  if(isW(u.id)&&ownPart(u)&&wheelsOf(u.asm).every(w=>ownPart(w,1))){const s=shaftOf(u),was=u.asm.host.own.free;u.asm.host.own.free=false;for(const w of wheelsOf(u.asm)){const f=was||w.free;letSpin(w,1);w.free=f}for(const w of onAxle(s))w.apart=true;
    const pa=s.asm,h=pa.host?.part;if(h&&pa.parts.length===1){unhost(pa);link(s,h);mergeInto(h.asm,pa)}} // the pipe stops turning and its wheels turn on it
  if(!u.turn){const v=c.v.clone().applyQuaternion(partPose(u).q.invert());u.turn={v:v.toArray(),u:c.def,d:-c.def,l:c.kind==='swivel'?1:0,r:c.kind==='swivel'?-1:0}}
  u.turn[key]=val;u.free=false;u.asm.host.own.free=false;if(val&&(key==='l'||key==='r')&&/wheel|swivel/.test(c.kind)&&!c.flat)seat.nosteer=true;bump(u.asm)}
export function unbind(c,seat){const u=c.p;u.fire=null;if(u.asm.host)for(const p of u.asm.parts)p.turn=null;
  if(u.apart){const s=u.asm.host.part,l=onAxle(s);if(!l.some(w=>w.turn)){for(const w of l)w.apart=false;if(!onHinge(s)&&canAxle(s)){const fr=l.filter(w=>w.free);for(const w of l)w.free=false;motorise(axleize(s).host.part.asm);for(const w of fr)letSpin(w)}
    else for(const w of l){w.apart=false;if(w.free||!s.asm.host)continue;unhost(w.asm);link(w,s);mergeInto(s.asm,w.asm)}}}
  if(c.kind==='servo')setupServos(seat);
  if(!tree(rootOf(seat.asm)).some(a=>a.parts.some(p=>p.turn&&(p.turn.l||p.turn.r)||p.sv&&p.fire&&(p.fire.l||p.fire.r))))seat.nosteer=false;bump(rootOf(seat.asm))}
export function controls(seat){const w=partPose(seat),qi=w.q.clone().invert(),at=p=>partPose(p).p.sub(w.p).applyQuaternion(qi),out=[];
  for(const a of tree(rootOf(seat.asm))){if(a.parts.length&&a.host&&!servoOf(a)&&driven(a.parts.find(x=>!isW(x.id)&&!PARTS[x.id].servo)||a.parts[0])){const ws=wheelsOf(a),one=ws.filter(x=>ownPart(x)),rest=ws.filter(x=>!one.includes(x)),K=swivel(a)?'swivel':'wheel',flat=K==='wheel'&&Math.abs(hingeX(a).dot(U.set(0,1,0).applyQuaternion(w.q)))>.7,N=flat?'flat wheel':K;for(const x of one)out.push({kind:K,flat,p:x,c:at(x),n:N,free:isFree(x)});
      if(rest.length||!ws.length){const c=new V(),l=rest.length?rest:[a.host.own];for(const x of l)c.addScaledVector(at(x),1/l.length);out.push({kind:rest.length?K:'shaft',flat:flat&&!!rest.length,p:a.host.own,c,n:rest.length>1&&!flat?'axle':rest.length?N:'Motor shaft',free:isFree(a.host.own)})}}
    for(const p of a.parts){const d=PARTS[p.id];if(d.rocket||d.prop||d.engine||d.servo)out.push({kind:d.rocket?'rocket':d.prop?'prop':d.servo?'servo':'engine',p,c:at(p),n:d.rocket?'Rocket':d.prop?'Propeller':d.servo?'servo':'Engine',free:!!p.free})}}
  const W=out.filter(o=>o.kind==='wheel'||o.kind==='swivel'),mid=new V();for(const o of W)mid.addScaledVector(o.c,1/W.length);
  for(const o of [...W,...out.filter(o=>o.kind==='servo')]){const z=o.c.z-mid.z,x=o.c.x-mid.x;o.name=[z<-.2?'Front':z>.2?'Rear':'',o.n==='axle'?'':x<-.2?'left':x>.2?'right':'',o.n].filter(Boolean).join(' ');o.name=o.name[0].toUpperCase()+o.name.slice(1)}
  const left=new V(-1,0,0).applyQuaternion(w.q),up=new V(0,1,0).applyQuaternion(w.q);
  for(const o of out){const a=o.p.asm;if(o.kind==='servo'){o.keys=o.p.fire||{};continue}if(o.kind==='engine'||!a.host||o.kind==='rocket'||o.kind==='prop'){o.keys=o.p.fire;continue}
    const K=turnOf(a),X=hingeX(a),H=X.clone(),sp=o.kind==='wheel'?spinner(a,X,up,left):0;if(K){o.keys=K.turn;o.v=new V(...K.turn.v).applyQuaternion(partPose(K).q)}else o.v=X.multiplyScalar(o.kind==='swivel'||o.flat?Math.sign(X.dot(up)):sp?(wp(a.host.own).p.sub(wp(a.host.part).p).dot(X)<0?-1:1):(X.dot(left)*(o.c.x<=-.05?1:-1)<0?-1:1));
    const g=o.v.dot(left);o.roll=o.kind==='wheel'&&Math.abs(g)>.5?Math.sign(g):0;o.def=sp?sp*Math.sign(o.v.dot(H)):o.kind==='wheel'?o.roll:o.kind==='shaft'&&a.host.motor?Math.sign(o.v.dot(hingeX(a))):0}
  const n={};for(const o of out){o.name??=o.n;n[o.name]=(n[o.name]||0)+1}const k={};for(const o of out)if(n[o.name]>1){const b=o.name;k[b]=(k[b]||0)+1;o.name=b+' '+k[b]}
  const ord=['wheel','swivel','servo','shaft','engine','rocket','prop'];return out.sort((a,b)=>ord.indexOf(a.kind)-ord.indexOf(b.kind)||a.name.localeCompare(b.name))}
// the machine seen from above, in the driver's frame (x right, z back): one outline per part, lowest first
export function plan(seat){const w=partPose(seat),qi=w.q.clone().invert(),out=[];
  for(const a of tree(rootOf(seat.asm)))for(const p of a.parts){const t=partPose(p),l=pointsOf(p.id,p.dim).map(v=>v.applyQuaternion(t.q).add(t.p).sub(w.p).applyQuaternion(qi)).sort((m,n)=>m.x-n.x||m.z-n.z),half=l=>{const h=[];for(const v of l){while(h.length>1&&(h.at(-1).x-h.at(-2).x)*(v.z-h.at(-2).z)-(h.at(-1).z-h.at(-2).z)*(v.x-h.at(-2).x)<=1e-6)h.pop();h.push(v)}return h.slice(0,-1)};
    out.push({y:t.p.clone().sub(w.p).applyQuaternion(qi).y,seat:p===seat,pts:[...half(l),...half(l.reverse())].map(v=>[v.x,v.z])})}
  return out.sort((m,n)=>m.y-n.y)}
export const markAll=()=>{for(const a of asms)a.mark()};
export const drawnPose=p=>({p:p.lp.clone().applyQuaternion(p.asm.group.quaternion).add(p.asm.group.position),q:p.asm.group.quaternion.clone().multiply(p.lq)}); // where it is on screen
export function syncAll(dt,k){for(const a of asms){a.sync(false,k);const y=a.group.position.y;if(y<-20||y>400){removeAsm(a);continue}for(const p of a.parts)if(p.sv&&p.mesh.userData.spin)p.mesh.userData.spin.rotation.y=p.at;else if(p.mesh.userData.spin&&p.run)p.mesh.userData.spin.rotation.y+=dt*32}}
export function saveBuilds(skip){const out=[];for(const a of asms){if(a.host||skip(a))continue;out.push({v:2,bp:capture(a),p:a.pos.toArray().map(v=>+v.toFixed(3)),q:a.quat.toArray().map(v=>+v.toFixed(4))})}return out}
export function loadBuilds(l){for(const s of l)try{const a=build(s.bp,new V(...s.p),new Q(...s.q));if(!(s.v>1))modernise(a)}catch(e){console.warn('skipped a saved build',e)}}
