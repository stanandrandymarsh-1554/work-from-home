// Construction: rigid assemblies of welded parts, wheels on hinges, placement snapping, cutting, saving.
import * as THREE from 'three';
import {RAPIER,world,GRP} from './physics.js';
import {PARTS,partMesh,colsOf,pointsOf,GHOST,NOROOM,MELT,keyOf} from './parts.js';
const V=THREE.Vector3,Q=THREE.Quaternion,ONE=new V(1,1,1);
export const asms=new Set(),colMap=new Map();let scene;
let revs=1,uids=1;export const revision=()=>revs;const bump=a=>{revs++;for(;a;a=a.host?.part.asm)a.rev=revs};
export const rootOf=a=>{while(a.host)a=a.host.part.asm;return a};export const count=a=>a.parts.length+a.wheels.reduce((n,w)=>n+count(w),0);const tree=a=>[a,...a.wheels.flatMap(tree)];
export const initBuild=s=>{scene=s};
const moved=new Set(); // assemblies whose shape or freedom changed since the last step
const v3=o=>new V(o.x,o.y,o.z),q4=o=>new Q(o.x,o.y,o.z,o.w);
const AX=new Q().setFromAxisAngle(new V(0,0,1),Math.PI/2);
const AZ=new Q().setFromAxisAngle(new V(1,0,0),Math.PI/2),shapeQ=c=>c.s!=='c'?new Q():c.ax==='x'?AX:c.ax==='z'?AZ:new Q();
export class Asm{
  constructor(p,q){q=q.clone().normalize();this.body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x,p.y,p.z).setRotation(q).setLinearDamping(.06).setAngularDamping(.35));this.group=new THREE.Group();scene.add(this.group);this.parts=[];this.wheels=[];this.host=null;this.uid=uids++;this.rev=++revs;asms.add(this);this.sync(true)}
  sync(force,k=1){ // k: how far between the last two physics steps to draw it
    if(!force&&(this.body.isSleeping()||this.body.isFixed())&&!this.dirty&&!this.was)return;const g=this.group,w=!force&&!this.dirty&&!this.body.isFixed()&&this.was;this.dirty=false;const t=this.body.translation(),r=this.body.rotation();g.position.set(t.x,t.y,t.z);g.quaternion.set(r.x,r.y,r.z,r.w);
    if(!w)this.was=null;else if(k<1){g.position.lerp(w.p,1-k);g.quaternion.slerp(w.q,1-k)}}
  mark(){if(this.body.isSleeping()||this.body.isFixed()){if(this.was){this.was=null;this.dirty=true}return}const t=this.body.translation(),r=this.body.rotation();(this.was??={p:new V(),q:new Q()}).p.set(t.x,t.y,t.z);this.was.q.set(r.x,r.y,r.z,r.w)}
  get pos(){return v3(this.body.translation())}get quat(){return q4(this.body.rotation()).normalize()} // always a true rotation: see attach
  get pinned(){return this.parts.some(p=>p.pinned)}
  fix(){const f=this.pinned;if(f!==this.body.isFixed()){this.body.setBodyType(f?RAPIER.RigidBodyType.Fixed:RAPIER.RigidBodyType.Dynamic,true);if(f)this.body.setLinvel({x:0,y:0,z:0},false);else for(const a of tree(this))moved.add(a)}this.dirty=true}
  kill(){if(!asms.has(this))return;for(const p of[...this.parts])drop(p);for(const w of[...this.wheels])loosen(w);if(this.host)unhost(this);world.removeRigidBody(this.body);scene.remove(this.group);asms.delete(this)}
}
function attach(asm,p,lp,lq){ // give part record p a body
  // Rotations are saved rounded to four decimals. Without this every save and load passed the rounding on and added to it, until after some dozens of them
  // a wheel dead straight on a pipe no longer counted as lined up with it: shown green, then dropped.
  lq=lq.clone().normalize();const def=PARTS[p.id];p.asm=asm;p.lp=lp;p.lq=lq;p.cols=colsOf(p.id,p.dim,p.face=p.at).map(c=>{
    const d=(c.s==='b'?RAPIER.ColliderDesc.cuboid(...c.h):RAPIER.ColliderDesc.cylinder(c.h/2,c.r)),cp=new V(...c.p).applyQuaternion(lq).add(lp),cq=lq.clone().multiply(shapeQ(c));
    d.setTranslation(cp.x,cp.y,cp.z).setRotation(cq).setDensity(def.dens).setFriction(def.wheel?1.7:.75).setRestitution(def.bounce?.9:def.rest||.08).setCollisionGroups(GRP.PART).setActiveHooks(RAPIER.ActiveHooks.FILTER_CONTACT_PAIRS);
    const col=world.createCollider(d,asm.body);colMap.set(col.handle,p);return col});
  p.mesh??=makeMesh(p);p.mesh.position.copy(lp);p.mesh.quaternion.copy(lq);asm.group.add(p.mesh);asm.parts.push(p);asm.dirty=true;moved.add(asm);bump(asm);return p}
// the top of a piston or spring has its own hit box, and it travels with it
function moveFace(p){if(!PARTS[p.id].disc.slide||!p.cols[1]||Math.abs(p.at-(p.face||0))<.002)return;p.face=p.at;const c=colsOf(p.id,p.dim,p.at)[1],v=new V(...c.p).applyQuaternion(p.lq).add(p.lp);p.cols[1].setTranslationWrtParent({x:v.x,y:v.y,z:v.z})}
function makeMesh(p){const m=partMesh(p.id,p.dim,p.color);if(PARTS[p.id].light){p.on??=true;const l=new THREE.PointLight('#ffe9c0',p.on?6:0,9,1.8);l.position.set(0,.03,.25);m.add(l);p.light=l}return m}
function drop(p){for(const c of p.cols){colMap.delete(c.handle);world.removeCollider(c,true)}p.cols=[];bump(p.asm);p.asm.group.remove(p.mesh);p.asm.parts.splice(p.asm.parts.indexOf(p),1)}
export const partPose=p=>({p:p.lp.clone().applyQuaternion(p.asm.quat).add(p.asm.pos),q:p.asm.quat.multiply(p.lq)});
const newPart=r=>({id:r.id,dim:r.dim||null,color:r.color||null,on:r.on,links:new Set(),pinned:!!r.pinned,free:!!r.free,apart:!!r.apart,nosteer:!!r.nosteer,...(r.stay&&{stay:1}),turn:r.turn?{...r.turn}:null,fire:r.fire?{...r.fire}:null,...(r.tag&&{tag:r.tag}),...(PARTS[r.id].disc&&{at:r.at||0}),...(PARTS[r.id].servo&&{sv:{...SERVO,...(PARTS[r.id].lin&&{reach:2}),...r.sv},want:r.want??r.at??0,v:0})});
export const TORQUE=[10,25,50,100,200,400,800,1600,3200,0]; // newton metres, 0 is no limit
const SERVO={reach:1,back:0,speed:1,torque:TORQUE.length-1};
export function spawn(id,x,y,z,o={}){const a=new Asm(new V(x,y,z),o.q||new Q());attach(a,newPart({id,...o}),new V(),new Q());if(o.scrap)a.scrap=true;a.spawned=a.own=true;return a}
// --- turning joints. An assembly is one solid body; asm.wheels are the bodies that turn on it (wheels, axles, anything on a motor), which can carry more of the same.
const relT=(pa,qa,pb,qb)=>{const qi=qa.clone().invert();return{p:pb.clone().sub(pa).applyQuaternion(qi),q:qi.multiply(qb)}};
const joints=a=>a.wheels.map(w=>{const h=w.host,q=a.quat;return[w,h.part,h.lp.clone().applyQuaternion(q).add(a.pos),h.ax.clone().applyQuaternion(q),h.motor,h.own]});
function rebase(c,pos,quat){const ks=joints(c),ps=c.parts.map(p=>[p,partPose(p)]);for(const k of ks)unhost(k[0]);for(const[p]of ps)drop(p);c.body.setTranslation(pos,true);c.body.setRotation(quat.clone().normalize(),true);for(const[p,w]of ps){const l=relT(pos,quat,w.p,w.q);attach(c,p,l.p,l.q)}for(const k of ks)hang(...k)}
function hang(c,hostPart,A,X,motor=null,own=null){ // c turns on hostPart about world point A, axis X. Both bodies share an orientation so they agree on the axis.
  if(c.host)unhost(c);const h=hostPart.asm,hq=h.quat,qi=hq.clone().invert(),lp=A.clone().sub(h.pos).applyQuaternion(qi),ax=X.clone().normalize().applyQuaternion(qi);
  rebase(c,A,hq);c.body.setLinvel(h.body.linvel(),true);c.body.setAngvel({x:0,y:0,z:0},true);for(const p of c.parts)p.pinned=false;c.fix();
  const D=motor&&PARTS[motor.id].disc,sl=D?.slide,O={x:0,y:0,z:0},off=motor?.at||0;
  const j=world.createImpulseJoint(sl?RAPIER.JointData.prismatic(lp,O,ax):D?.ball?RAPIER.JointData.spherical(lp,O):RAPIER.JointData.revolute(lp,O,ax),h.body,c.body,true);j.setContactsEnabled(true);
  if(sl){const rev=c.parts.includes(motor);rev?j.setLimits(off-sl[1],off-sl[0]):j.setLimits(sl[0]-off,sl[1]-off);const k=PARTS[motor.id].spring;if(k){j.configureMotorModel(RAPIER.MotorModel.ForceBased);j.configureMotorPosition(rev?off:-off,...k)}}moved.add(c);moved.add(h);
  c.host={part:hostPart,own:c.parts.includes(own)?own:c.parts[0],lp,ax,joint:j,motor,off,rel:0};h.wheels.push(c);bump(h);c.sync(true)}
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
export function capture(asm){const P0=asm.pos,Q0=asm.quat,qi=Q0.clone().invert();const go=a=>{const ix=new Map(a.parts.map((p,i)=>[p,i]));return{parts:a.parts.map(p=>{const w=partPose(p),l=a===asm?{p:p.lp,q:p.lq}:relT(P0,Q0,w.p,w.q);return{id:p.id,...(p.dim&&{dim:p.dim}),...(p.color&&{color:p.color}),...(p.on!==undefined&&{on:p.on}),p:r4(l.p),q:r4(l.q),l:[...p.links].filter(n=>ix.has(n)).map(n=>ix.get(n)),...(p.pinned&&{pinned:1}),...(p.free&&{free:1}),...(p.apart&&{apart:1}),...(p.nosteer&&{nosteer:1}),...(p.turn&&{turn:{...p.turn}}),...(p.fire&&{fire:{...p.fire}}),...(p.sv&&{sv:{...p.sv}}),...(p.at&&{at:+p.at.toFixed(4)}),...(p.sv&&Math.abs(p.want-p.at)>.01&&{want:+p.want.toFixed(4)}),...(p.stay&&{stay:1}),...(p.tag&&{tag:p.tag})}}),wheels:[],
  kids:joints(a).map(([w,h,A,X,m,own])=>({h:ix.get(h),o:w.parts.indexOf(own),a:r4(A.sub(P0).applyQuaternion(qi)),x:r4(X.applyQuaternion(qi)),...(ix.has(m)&&{m:ix.get(m)}),...(m&&w.parts.includes(m)&&{mo:w.parts.indexOf(m)}),...go(w)}))}};return go(asm)}
function norm(bp){bp.kids??=[];for(const p of bp.parts){const l=Math.hypot(...p.q)||1;if(Math.abs(l-1)>1e-9)p.q=p.q.map(v=>v/l)}for(const w of bp.wheels||[]){const h=bp.parts[w.h];if(!h)continue;const hq=new Q(...h.q),p=new V(...w.p).applyQuaternion(hq).add(new V(...h.p)),q=hq.multiply(new Q(...w.q));bp.kids.push({h:w.h,o:0,a:p.toArray(),x:new V(0,1,0).applyQuaternion(q).toArray(),parts:[{id:w.id,dim:w.dim,color:w.color,on:w.on,p:p.toArray(),q:q.toArray(),l:[]}],kids:[]})}bp.wheels=[];return bp}
export const flat=bp=>{norm(bp);return[...bp.parts,...bp.kids.flatMap(flat)]};
const single=r=>({parts:[{id:r.id,dim:r.dim,color:r.color,on:r.on,...(r.tag&&{tag:r.tag}),p:[0,0,0],q:[0,0,0,1],l:[]}],wheels:[],kids:[]});
export function build(bp,pos,quat){norm(bp);quat=quat.clone().normalize();const a=new Asm(pos,quat),ps=bp.parts.map(r=>attach(a,newPart(r),new V(...r.p),new Q(...r.q)));bp.parts.forEach((r,i)=>r.l.forEach(j=>ps[j]&&ps[i].links.add(ps[j])));
  for(const k of bp.kids){const c=build(k,pos,quat);hang(c,ps[k.h],new V(...k.a).applyQuaternion(quat).add(pos),new V(...k.x).applyQuaternion(quat),k.mo!==undefined?c.parts[k.mo]:k.m===undefined?null:ps[k.m],c.parts[k.o])}a.fix();a.sync(true);return a}
export function centre(bp){ // recentre so it is carried by its middle
  norm(bp);const c=new THREE.Box3().setFromPoints(bpPoints(bp)).getCenter(new V()),mv=v=>{v[0]-=c.x;v[1]-=c.y;v[2]-=c.z},go=b=>{for(const p of b.parts){mv(p.p);delete p.pinned}for(const k of b.kids){mv(k.a);go(k)}};go(bp);return bp}
const bpPoints=bp=>flat(bp).flatMap(r=>{const P=new V(...r.p),q=new Q(...r.q);return pointsOf(r.id,r.dim,r.at).map(v=>v.applyQuaternion(q).add(P))});
function bpMesh(bp){const g=new THREE.Group();for(const r of flat(bp)){const m=partMesh(r.id,r.dim,r.color);m.position.set(...r.p);m.quaternion.set(...r.q);g.add(m)}return g}
// --- the thing in your hands
export const held={bp:null,mesh:null,pts:null,yaw:0,pose:0,hit:null,p:new V(),q:new Q(),dist:2.4,snap:false,adj:null,flip:false,plan:null};
export function hold(bp){letGo();held.bp=bp;held.mesh=bpMesh(bp);held.pts=bpPoints(bp);held.pose=bp.pose||0;held.yaw=0;held.mesh.traverse(o=>{if(o.isMesh)o.castShadow=false});scene.add(held.mesh);held.fresh=true;const b=new THREE.Box3().setFromPoints(held.pts),s=b.getSize(new V());held.dist=Math.min(4.2,1.5+Math.max(s.x,s.z)*.42)}
export const holdPart=r=>hold(single(r));
export function letGo(){thaw();held.adj=null;held.lock=null;held.lift=0;held.fuse=null;held.fitK='';held.flip=false;held.plan=null;if(held.mesh)scene.remove(held.mesh);held.bp=held.mesh=null}
// --- fine adjustment: the piece stays exactly where it was and moves only when told to
let ice=[];const freeze=l=>{ice=l.map(p=>p);for(const a of new Set(l.map(p=>p.asm)))a.body.setBodyType(RAPIER.RigidBodyType.Fixed,true)};
const thaw=()=>{const l=ice;ice=[];for(const a of new Set(l.map(p=>p.asm)))if(asms.has(a)){a.fix();a.body.wakeUp()}};
export const STEPS=[[.01,5],[.05,15],[.25,45]];
export function adjustHeld(){if(!held.bp||held.adj)return;held.adj={p:held.p.clone(),q:held.q.clone(),f:held.q.clone(),was:held.snap,from:false};held.snap=true}
export function adjustPart(part){ // lift one part out of a build without letting the rest of it fall
  const w=partPose(part),pinned=part.pinned,rest=tree(rootOf(part.asm)).flatMap(a=>a.parts).filter(p=>p!==part);
  const keep={free:part.free,turn:part.turn,fire:part.fire,nosteer:part.nosteer,...(part.sv&&{sv:part.sv}),...(part.at&&{at:part.at}),...(part.sv&&{want:part.want}),...(part.stay&&{stay:1})},r=take(part);holdPart(r);Object.assign(held.bp.parts[0],keep);freeze(rest.filter(p=>asms.has(p.asm)));held.p.copy(w.p);held.q.copy(w.q);held.adj={p:w.p.clone(),q:w.q.clone(),f:w.q.clone(),from:true,pinned};held.snap=true}
export function stopAdjust(){thaw();held.adj=null}
const UP=new V(0,1,0);
export function nudge(id,step,right){const a=held.adj;if(!a)return;const[m,deg]=STEPS[step],r=nearestAxis(a.f,right,UP)||new V(1,0,0);r.y=0;r.normalize();const f=new V().crossVectors(UP,r),t=deg*Math.PI/180;
  const mv={up:[UP,1],down:[UP,-1],right:[r,1],left:[r,-1],away:[f,1],near:[f,-1]}[id],rt={turnl:[UP,1],turnr:[UP,-1],tipa:[r,-1],tipn:[r,1],rollr:[f,1],rolll:[f,-1]}[id];
  // It goes through things. It only pauses where it meets a surface or comes out of one, so it is easy to leave it resting exactly against something.
  const inside=(p,q)=>sunk(p,q)>TOL+5e-4;let was=inside(a.p,a.q);
  if(mv){const d=mv[0].clone().multiplyScalar(mv[1]),n=Math.ceil(m/.02),h=m/n;
    for(let i=0;i<n;i++){const t=a.p.clone().addScaledVector(d,h),now=inside(t,a.q);if(now&&!was){const l=lineUp(t,a.q,d);if(l&&!inside(l,a.q)){a.p.copy(l);continue}}
      if(now!==was){let lo=0,hi=h;for(let k=0;k<6;k++){const c=(lo+hi)/2;inside(a.p.clone().addScaledVector(d,c),a.q)===was?lo=c:hi=c}
        if(was||i*h+lo>.0015){a.p.addScaledVector(d,was?hi:lo);return'edge'}}
      was=now;a.p.copy(t)}}
  if(rt){const q=new Q().setFromAxisAngle(rt[0],rt[1]*t).multiply(a.q).normalize(),o=!was&&inside(a.p,q)&&makeRoom(a.p,q,.1);if(o)a.p.copy(o);a.q.copy(q)}}
// --- every piece is solid. The only things that may share space are real fits (a pipe in a hub, whatever sits on a motor's shaft)
// and two pieces of the same stuff, which fuse: wood into wood, metal into metal, stone into stone. Fused pieces are always one solid body.
const TOL=.003;
const ports=id=>PARTS[id].ports,dirQ=(d,q)=>new V(...d).applyQuaternion(q);
const fits=(a,ai,b,bi)=>{const ea=ports(a.id)?.find(k=>k.ci===ai),eb=ports(b.id)?.find(k=>k.ci===bi);if(!(ea||eb)&&!(PARTS[a.id].shaft&&isW(b.id)||PARTS[b.id].shaft&&isW(a.id)))return false;
  const x=ea?dirQ(ea.x,a.q):axisOf(a.id,a.q),y=eb?dirQ(eb.x,b.q):axisOf(b.id,b.q);return!!x&&!!y&&sameLine(a.p,x,b.p,y,.012)};
const shapeOf=c=>c.s==='b'?new RAPIER.Cuboid(...c.h):new RAPIER.Cylinder(c.h/2,c.r);
const heldAt=(P,R)=>flat(held.bp).map(r=>({id:r.id,dim:r.dim,at:r.at,p:new V(...r.p).applyQuaternion(R).add(P),q:R.clone().multiply(new Q(...r.q))}));
const STUFF={pipe:'metal',tube:'metal',sheet:'metal',plate:'metal',bracket:'metal',ladder:'metal',girder:'metal',block:'stone',brick:'stone',slab:'stone',lintel:'stone'},stuff=id=>PARTS[id].cat==='Timber'?'wood':STUFF[id];
const melts=(a,b)=>!!stuff(a)&&stuff(a)===stuff(b);
function bumps(mine){const out=[]; // everything these parts would be inside of, with the way out
  for(const m of mine)colsOf(m.id,m.dim,m.at).forEach((c,hi)=>{const sh=shapeOf(c),cp=new V(...c.p).applyQuaternion(m.q).add(m.p),cq=m.q.clone().multiply(shapeQ(c)),l=[];world.intersectionsWithShape(cp,cq,sh,k=>{if(k.handle!==body.h)l.push(k);return true});
    for(const k of l){const o=colMap.get(k.handle);if(o&&fits(m,hi,wp(o),o.cols.findIndex(x=>x.handle===k.handle)))continue;const h=k.contactShape(sh,cp,cq,0);if(h&&h.distance<-TOL)out.push({d:-h.distance,n:v3(h.normal1),o,id:m.id});else{ // two round pieces that cross dead centre can read as just touching when one is deep inside the other. Measured a hair to the side, it shows
      const g=k.contactShape(sh,{x:cp.x+.0021,y:cp.y+.0017,z:cp.z+.0013},cq,0),u=g&&g.distance<-TOL*3?g:h;if(u&&u.distance<0)out.push({d:-u.distance,n:v3(u.normal1),o,id:m.id})}}});return out}
const worst=l=>l.reduce((m,x)=>x.d>m.d?x:m,{d:0});
const sunk=(P,R)=>worst(bumps(heldAt(P,R))).d;
function fit(P,R){ // is there room here? Pieces of the same stuff may overlap, if that really makes them one body. Sets held.fuse: the parts it melts into
  const k=[...P.toArray(),...R.toArray()].map(x=>x.toFixed(4)).join()+held.flip+revs;if(held.fitK===k&&simT<held.fitT)return held.fits;
  const l=bumps(heldAt(P,R)).filter(x=>x.d>TOL*2),f=new Set(l.filter(x=>x.o&&melts(x.id,x.o.id)).map(x=>x.o));held.fuse=f;let ok=l.every(x=>f.has(x.o)&&melts(x.id,x.o.id));
  if(ok&&f.size){const r=decide(),C=r.tp?.asm;ok=r.mode==='solid'&&[...f].every(o=>o.asm===C||!o.asm.host&&!o.asm.parts.some(x=>isW(x.id))&&canMerge(C,o.asm))}
  if(!ok)f.clear();held.fitK=k;held.fitT=simT+.15;return held.fits=ok}
function makeRoom(P,R,max=.5){const p=P.clone(),rs=heldAt(P,R),last=new V();for(let i=0;i<14;i++){const w=worst(bumps(rs));if(w.d<=TOL)return p;last.copy(w.n).multiplyScalar(w.d-TOL*.3);p.add(last);for(const r of rs)r.p.add(last);if(p.distanceTo(P)>max)return null}return null}
function slideRoom(P,R,x,max,ok){for(let t=0;t<=max;t+=.02)for(const s of t?[1,-1]:[1]){const p=P.clone().addScaledVector(x,t*s);if(sunk(p,R)<=TOL&&ok(p))return p}return null}
function lineUp(P,R,d){const b=held.bp;if(b.parts.length!==1||b.kids?.length)return null;const id=b.parts[0].id,x=axisOf(id,R);if(!x||Math.abs(x.dot(d))<.7)return null; // pushed along its own length, a pipe finds the hub
  for(const{o}of contacts(id,b.parts[0].dim,P,R,.03)){const t=wp(o),l=ports(o.id)?ports(o.id).map(k=>dirQ(k.x,t.q)):[axisOf(o.id,t.q)];for(const y of l)if(y&&(ports(o.id)||isW(id)!==isW(o.id))&&sameLine(P,x,t.p,y,.09))return t.p.clone().addScaledVector(y,P.clone().sub(t.p).dot(y))}return null}
export const blocked=()=>!!held.bp&&held.blocked;
// A wheel and a shaft that nearly line up always go together exactly: the same line, no tilt. Gives the centred pose and what it is centred on
function onLine(P,R){const b=held.bp;if(b.parts.length!==1||b.kids?.length)return null;const{id,dim}=b.parts[0],x=axisOf(id,R);if(!x)return null;let best=null,bd=1;const beside=(p,o,y)=>p.clone().sub(o).cross(y).length();
  for(const{o}of contacts(id,dim,P,R,.03)){const t=wp(o),l=ports(o.id)?ports(o.id).map(k=>dirQ(k.x,t.q)):isW(id)!==isW(o.id)&&axisOf(o.id,t.q)?[axisOf(o.id,t.q)]:[];
    for(const y of l)if(Math.abs(x.dot(y))>.95){const p=t.p.clone().addScaledVector(y,P.clone().sub(t.p).dot(y)),d=isW(id)?beside(P,t.p,y):beside(t.p,P,x);if(d<bd&&d<(isW(id)||isW(o.id)?Math.max(.09,wheelR(isW(id)?id:o.id)*.3):.09)){bd=d;const X=y.clone().multiplyScalar(x.dot(y)<0?-1:1);best={p,q:new Q().setFromUnitVectors(x,X).multiply(R).normalize(),x:y,part:o}}}}return best}
// On a low shaft a tyre reaches into the ground. Then the whole build is lifted until it just clears, if there is room above it. Returns how far, or null
const LIFT=.62;
function liftFor(P,R,part){const into=dy=>bumps(heldAt(P.clone().setY(P.y+dy),R)).some(x=>!x.o&&x.d>TOL);if(!into(0))return 0;let hi=.04;while(into(hi))if((hi+=.04)>LIFT)return null;let lo=hi-.04;for(let i=0;i<5;i++){const c=(lo+hi)/2;into(c)?lo=c:hi=c}
  hi+=.002;const mine=new Set(tree(rootOf(part.asm)).flatMap(a=>a.parts));if(bumps(heldAt(P.clone().setY(P.y+hi),R)).some(x=>x.o&&x.d>TOL*2&&!mine.has(x.o)))return null;
  const deep=(c,sh,y)=>{let d=0;const t=c.translation(),q=c.rotation(),at={x:t.x,y:t.y+y,z:t.z};world.intersectionsWithShape(at,q,sh,k=>{if(k.handle===body.h||mine.has(colMap.get(k.handle)))return true;const h=k.contactShape(sh,at,q,0);if(h)d=Math.max(d,-h.distance);return true});return d};
  for(const p of mine)for(const c of p.cols){const d=deep(c,c.shape,hi);if(d>TOL*2&&d>deep(c,c.shape,0)+TOL)return null}return hi}
function seat(c,max){ // the centred spot nearest to c with room for it, sliding along the shaft if need be
  const b=held.bp.parts[0],at=t=>c.p.clone().addScaledVector(c.x,t),free=p=>!bumps(heldAt(p,c.q)).some(x=>x.o&&x.d>TOL);
  for(let t=0;t<=max;t+=.02)for(const s of t?[1,-1]:[1]){let p=at(t*s);if(!free(p))continue;if(t){let lo=t-.02,hi=t;for(let i=0;i<5;i++){const m=(lo+hi)/2;free(at(m*s))?hi=m:lo=m}p=at(hi*s)}
    if(!contacts(b.id,b.dim,p,c.q,t?.005:.03).some(k=>k.o===c.part))continue;const lift=liftFor(p,c.q,c.part);return lift===null?null:{p,q:c.q,lift}}return null}
function raise(root,dy){for(const a of tree(root)){const t=a.body.translation();a.body.setTranslation({x:t.x,y:t.y+dy,z:t.z},true);a.sync(true)}}
const POSES=[new Q(),new Q().setFromAxisAngle(new V(0,0,1),Math.PI/2),new Q().setFromAxisAngle(new V(1,0,0),Math.PI/2),new Q().setFromAxisAngle(new V(1,0,0),Math.PI)];
export function cast(o,d,max,excl){const r=new RAPIER.Ray(o,d),h=world.castRayAndGetNormal(r,max,false,undefined,undefined,excl);if(!h)return null;const t=h.timeOfImpact??h.toi;return{t,p:o.clone().addScaledVector(d,t),n:v3(h.normal),col:h.collider,part:colMap.get(h.collider.handle)||null}}
const ext=(pts,q,ax,off)=>{let a=1e9,b=-1e9;const t=new V();for(const p of pts){const d=t.copy(p).applyQuaternion(q).dot(ax)+(off||0);if(d<a)a=d;if(d>b)b=d}return[a,b]};
const nearestAxis=(q,want,n)=>{let best=null,bd=-1;for(const a of[new V(1,0,0),new V(0,1,0),new V(0,0,1)]){a.applyQuaternion(q);a.addScaledVector(n,-a.dot(n));if(a.length()<.7)continue;a.normalize();const d=a.dot(want);if(Math.abs(d)>bd){bd=Math.abs(d);best=d<0?a.negate():a}}return best};
// Shafts are thin and easy to miss with a thumb. With a wheel in hand, pointing near one counts as pointing at it, and it holds on a little longer than it grabs
function nearShaft(o,d,hit){const b=held.bp,was=held.shaft;held.shaft=null;if(b.parts.length!==1||b.kids?.length||!isW(b.parts[0].id))return hit;
  if(hit?.part&&PARTS[hit.part.id].shaft){held.shaft=hit.part;return hit}if(hit?.part&&(PARTS[hit.part.id].disc||ports(hit.part.id)))return hit;let best=null,bd=1;
  for(const a of asms){if(a.pos.distanceToSquared(o)>100)continue;for(const p of a.parts){if(!PARTS[p.id].shaft)continue;const w=partPose(p),x=axisOf(p.id,w.q),l=(p.dim||PARTS[p.id].dim)[0]/2,v=w.p.clone().sub(o),k=x.dot(d),q=1-k*k;
    let t=q<1e-4?0:(k*v.dot(d)-v.dot(x))/q;t=Math.max(-l,Math.min(l,t));const c=w.p.clone().addScaledVector(x,t),along=c.clone().sub(o).dot(d);if(along<.2||along>4.8||hit&&along>hit.t+.3)continue;
    const e=c.distanceTo(o.clone().addScaledVector(d,along))/(p===was?.24:.16);if(e<bd){bd=e;best={t:along,p:c,n:d.clone().negate(),col:p.cols[0],part:p}}}}
  if(best)held.shaft=best.part;return best||hit}
export function aim(o,d,right,dt,excl){ // position the held item each frame
  if(!held.bp)return;held.lift=0;if(held.adj){const a=held.adj,c=onLine(a.p,a.q),s=c&&seat(c,0);held.p.copy(s?s.p:a.p);held.q.copy(s?s.q:a.q);held.lift=s?s.lift:0;held.snap=true;if(s)held.fuse=null;held.blocked=s?false:!!c||!fit(a.p,a.q);const k=held.fresh?1:1-Math.exp(-dt*30);held.fresh=false;held.mesh.position.lerp(held.p,k);held.mesh.quaternion.slerp(held.q,k);held.mesh.traverse(m=>{if(m.isMesh)m.material=held.blocked?NOROOM:held.fuse?.size||held.lift?MELT:GHOST});return}
  const key=held.yaw+'|'+held.pose+'|'+revs,L=held.lock;if(L&&L.key===key&&L.bp===held.bp&&o.distanceTo(L.o)<.012&&d.distanceTo(L.d)<.004){ // barely moved: keep the same spot, riding along with what it is on, instead of flipping between two that are equally good
    const w=L.part&&partPose(L.part),q=w?w.q.clone().multiply(L.q):L.q,p=w?L.p.clone().applyQuaternion(w.q).add(w.p):L.p;
    if(!w||w.p.distanceTo(L.w)<(PARTS[L.part.id].shaft?.3:.06)){held.p.copy(p);held.q.copy(q);let same=true;if(simT>L.t){L.t=simT+.4;same=!L.lift&&!fit(p,q)===L.blocked}if(same){held.lift=L.lift;return show(dt)}}}
  held.lock=null;const hit=nearShaft(o,d,cast(o,d,4.8,excl));held.hit=hit;let P,R;const yawQ=new Q();
  if(PARTS[held.bp.parts[0].id].tie){held.snap=!!hit;held.blocked=false;held.p.copy(hit?hit.p.clone().addScaledVector(hit.n,.05):o.clone().addScaledVector(d,1.3).add(new V(0,-.25,0)));held.q.setFromUnitVectors(UP,hit?hit.n:UP);const k=held.fresh?1:1-Math.exp(-dt*22);held.fresh=false;held.mesh.position.lerp(held.p,k);held.mesh.quaternion.slerp(held.q,k);held.mesh.traverse(m=>{if(m.isMesh)m.material=m.userData.m});return}
  const isWheel=PARTS[held.bp.parts[0].id].wheel&&held.bp.parts.length===1;
  if(hit&&hit.col){let n=hit.n.clone();if(n.dot(d)>0)n.negate();const tp=hit.part,tw=tp&&partPose(tp);
    let side;if(tw)side=nearestAxis(tw.q,right,n);if(!side){side=right.clone();side.addScaledVector(n,-side.dot(n));if(side.length()<.1)side.set(0,1,0).addScaledVector(n,-n.y);side.normalize();
      if(Math.abs(n.y)>.7){const a=Math.round(Math.atan2(side.z,side.x)/(Math.PI/12))*(Math.PI/12);side.set(Math.cos(a),0,Math.sin(a)).addScaledVector(n,-side.dot(n)).normalize()}else{side.y=0;side.normalize()}}
    const sl=slide(hit,tp,tw,n,side);held.slid=sl&&!sl.still;held.onDisc=!!sl?.still;if(sl){P=sl.p;R=sl.q}else{
    const fwd=new V().crossVectors(side,n);R=new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side,n,fwd));
    R.multiply(yawQ.setFromAxisAngle(new V(0,1,0),held.yaw)).multiply(POSES[held.pose]);
    P=hit.p.clone();const[lo]=ext(held.pts,R,n);P.addScaledVector(n,-lo-.0+(isWheel?.03:0));
    if(tw&&!isWheel){const tpts=pointsOf(tp.id,tp.dim,tp.at);for(const t of[side,fwd]){const T=ext(tpts,tw.q,t,tw.p.dot(t)),H=ext(held.pts,R,t),o0=P.dot(t);let best=.13,to=null;for(const c of[T[0]-H[0],T[1]-H[1],T[0]-H[1],T[1]-H[0],(T[0]+T[1]-H[0]-H[1])/2]){const e=Math.abs(c-o0);if(e<best){best=e;to=c}}if(to!==null)P.addScaledVector(t,to-o0)}}}
    held.snap=true;
  }else{P=o.clone().addScaledVector(d,held.dist);const f=new V().crossVectors(right,new V(0,1,0));R=new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right,new V(0,1,0),f)).multiply(yawQ.setFromAxisAngle(new V(0,1,0),held.yaw)).multiply(POSES[held.pose]);const lo=ext(held.pts,R,new V(0,1,0))[0];P.y=Math.max(P.y,-lo+.05);held.snap=false}
  const sl=held.snap&&held.slid;let to;
  if(held.snap&&held.onDisc)to=sunk(P,R)<=TOL?P.clone():null;else if(sl){const x=axisOf(held.bp.parts[0].id,R)||new V(1,0,0).applyQuaternion(R),b=held.bp.parts[0],s=axisOf(b.id,R)&&seat({p:P,q:R,x,part:held.hit.part},1.1);if(s){to=s.p;held.lift=s.lift}else to=slideRoom(P,R,x,1.1,p=>contacts(b.id,b.dim,p,R,.03).some(c=>c.o===held.hit.part))}else{to=makeRoom(P,R);const c=held.snap&&onLine(to||P,R);if(c){const s=seat(c,.4);P=s?s.p:c.p;R=c.q;to=s?P.clone():null;held.lift=s?s.lift:0;held.hit={...held.hit,part:c.part}}}
  held.fuse=null;if(!to&&held.snap&&!held.onDisc){held.p.copy(P);held.q.copy(R);if(fit(P,R))to=P.clone()} // no room beside it, but it can melt into what is there
  held.blocked=!to;if(to){if(held.snap&&held.hit?.part&&to.distanceTo(P)>.01){const t=heldAt(to,R).flatMap(m=>contacts(m.id,m.dim,m.p,m.q,.03,null,m.at).map(c=>c.o));if(!t.includes(held.hit.part))held.hit={...held.hit,part:t[0]||null}}P=to}
  held.p.copy(P);held.q.copy(R);if(held.snap){const part=held.hit?.part||null,w=part&&partPose(part),l=w?relT(w.p,w.q,P,R):{p:P.clone(),q:R.clone()};held.lock={key,bp:held.bp,o:o.clone(),d:d.clone(),part,p:l.p,q:l.q,w:w?.p,blocked:held.blocked,lift:held.lift,t:simT+.4}}
  show(dt)}
function show(dt){const k=held.fresh?1:1-Math.exp(-dt*22);held.fresh=false;held.mesh.position.lerp(held.p,k);held.mesh.quaternion.slerp(held.q,k);
  held.mesh.traverse(m=>{if(m.isMesh)m.material=held.blocked?NOROOM:held.fuse?.size||held.lift?MELT:held.snap?GHOST:m.userData.m});
}
// --- what does it touch, and so what does it join?
const isW=id=>!!PARTS[id].wheel,axisOf=(id,q)=>PARTS[id].shaft?new V(1,0,0).applyQuaternion(q):isW(id)?new V(0,1,0).applyQuaternion(q):null;
const wheelR=id=>colsOf(id)[0].r,wheelH=id=>colsOf(id)[0].h;
function slide(hit,tp,tw,n,side){ // wheels thread onto pipes, pipes go through hubs, and anything centres itself on a motor shaft
  const b=held.bp;if(!tp||b.parts.length!==1||b.kids?.length)return null;const id=b.parts[0].id,L=(b.parts[0].dim||PARTS[id].dim||[0])[0],sh=PARTS[id].shaft,wh=isW(id),rel=hit.p.clone().sub(tw.p);
  const lay=(x,p)=>{const from=sh?new V(1,0,0):new V(0,1,0);return{p,q:new Q().setFromUnitVectors(from,x.clone().normalize())}};
  if(PARTS[tp.id].shaft&&wh){const x=axisOf(tp.id,tw.q),l=(tp.dim||PARTS[tp.id].dim)[0]/2;let t=rel.dot(x);const s=t<0?-1:1;t=s*Math.min(Math.abs(t),Math.max(0,l-wheelH(id)/2));return lay(x.clone().multiplyScalar(s),tw.p.clone().addScaledVector(x,t))}
  if(isW(tp.id)&&sh){const x=axisOf(tp.id,tw.q),s=Math.sign(n.dot(x))||1,rad=rel.clone().addScaledVector(x,-rel.dot(x)).length();if(Math.abs(n.dot(x))<.8||rad>wheelR(tp.id)*.5)return null;return lay(x,tw.p.clone().addScaledVector(x,s*[1,0,-1,0][held.pose]*(L-wheelH(tp.id))/2))}
  if(PARTS[id].gear&&(PARTS[tp.id].shaft||isW(tp.id)||ports(tp.id))){ // put one of a gearbox's shafts on the end of a pipe, a hub or a motor's shaft. Tipping picks which one
    const kt=ports(tp.id)?.map(k=>dirQ(k.d,tw.q)).find(D=>{const t=rel.dot(D);return t>PARTS[tp.id].from-.02&&rel.clone().addScaledVector(D,-t).length()<.16}),x=kt||axisOf(tp.id,tw.q);if(ports(tp.id)&&!kt)return null;
    const l=kt?PARTS[tp.id].from+PARTS[id].tip:(PARTS[tp.id].shaft?(tp.dim||PARTS[tp.id].dim)[0]:wheelH(tp.id))/2+PARTS[id].from,t=rel.dot(x),s=kt||t>=0?1:-1;if(!kt&&(PARTS[tp.id].shaft?l-PARTS[id].from-Math.abs(t)>.35:Math.abs(n.dot(x))<.8))return null;
    const X=x.clone().multiplyScalar(s),P=ports(id),pt=P[held.pose%P.length],q=new Q().setFromUnitVectors(new V(...pt.d),X.clone().negate());const u=UP.clone().addScaledVector(X,-UP.dot(X));if(u.length()>.3){u.normalize();const v=new V(0,1,0).applyQuaternion(q);v.addScaledVector(X,-v.dot(X)).normalize();q.premultiply(new Q().setFromAxisAngle(X,Math.atan2(X.dot(v.clone().cross(u)),v.dot(u))))}
    q.premultiply(new Q().setFromAxisAngle(X,held.yaw));return{p:tw.p.clone().addScaledVector(X,l),q}}
  if(PARTS[id].engine&&(sh||PARTS[tp.id].shaft||isW(tp.id))){ // offer the motor's shaft up to the end of a pipe or a hub
    const x=axisOf(tp.id,tw.q),l=(PARTS[tp.id].shaft?(tp.dim||PARTS[tp.id].dim)[0]:wheelH(tp.id))/2,t=rel.dot(x),s=t<0?-1:1;if(PARTS[tp.id].shaft?l-Math.abs(t)>.35:Math.abs(n.dot(x))<.8)return null;
    const X=x.clone().multiplyScalar(s),up=Math.abs(X.y)>.9?new V(0,0,1):new V(0,1,0);up.addScaledVector(X,-up.dot(X)).normalize();return{p:tw.p.clone().addScaledVector(X,l+.33),q:new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X,up,new V().crossVectors(X,up))).multiply(new Q().setFromAxisAngle(new V(1,0,0),held.pose*Math.PI/2))}}
  if(PARTS[tp.id].disc){const top=PARTS[tp.id].disc.top+(PARTS[tp.id].disc.slide?tp.at:0),x=new V(0,1,0).applyQuaternion(tw.q);if(n.dot(x)<.8||rel.dot(x)<top-.03)return null; // centred on the disc; aim left or right of its middle to hold something long by its end
    if(wh)return{...lay(x,tw.p.clone().addScaledVector(x,top+wheelH(id)/2)),still:1};
    const q=new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side,x,new V().crossVectors(side,x))).multiply(new Q().setFromAxisAngle(new V(0,1,0),held.yaw)).multiply(POSES[held.pose]),p=tw.p.clone().addScaledVector(x,top-ext(held.pts,q,x)[0]),l=new V(1,0,0).applyQuaternion(q);
    if(L>.5&&Math.abs(l.dot(x))<.3){const t=rel.dot(l);if(Math.abs(t)>.03)p.addScaledVector(l,Math.sign(t)*(L/2-.1))}return{p,q,still:1}}
  if(ports(tp.id)){const{from,tip}=PARTS[tp.id],X=ports(tp.id).map(k=>dirQ(k.d,tw.q)).find(D=>{const t=rel.dot(D);return t>=from-.03&&rel.clone().addScaledVector(D,-t).length()<=.16});if(!X)return null;
    if(sh)return lay(X,tw.p.clone().addScaledVector(X,from+L/2));if(wh)return lay(X,tw.p.clone().addScaledVector(X,from+wheelH(id)/2));
    const up=new V(0,1,0).applyQuaternion(tw.q);if(Math.abs(up.dot(X))>.9)up.set(0,0,1).applyQuaternion(tw.q);const q=new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(up,X,new V().crossVectors(up,X))).multiply(new Q().setFromAxisAngle(new V(0,1,0),held.yaw)).multiply(POSES[held.pose]),lo=ext(held.pts,q,X)[0];return{p:tw.p.clone().addScaledVector(X,tip-lo),q}}
  return null}
function contacts(id,dim,P,q,grow=.03,not,at=0){const out=[];colsOf(id,dim,at).forEach((c,hi)=>{const s=c.s==='b'?new RAPIER.Cuboid(c.h[0]+grow,c.h[1]+grow,c.h[2]+grow):new RAPIER.Cylinder(c.h/2+grow,c.r+grow),cp=new V(...c.p).applyQuaternion(q).add(P),cq=q.clone().multiply(shapeQ(c));world.intersectionsWithShape(cp,cq,s,k=>{const o=colMap.get(k.handle);if(o&&o!==not)out.push({o,hi,oi:o.cols.findIndex(x=>x.handle===k.handle)});return true})});return out}
const threaded=(a,b)=>{ // a, b: {id,dim,p,q}. Is one a shaft running through the other, a wheel?
  if(PARTS[b.id].shaft)[a,b]=[b,a];if(!PARTS[a.id].shaft||!isW(b.id))return false;const x=axisOf(a.id,a.q);return sameLine(a.p,x,b.p,axisOf(b.id,b.q),.09)&&Math.abs(b.p.clone().sub(a.p).dot(x))<(a.dim||PARTS[a.id].dim)[0]/2+wheelH(b.id)};
const wp=p=>({id:p.id,dim:p.dim,at:p.at,...partPose(p)});
const freeAxle=p=>PARTS[p.id].shaft&&!p.asm.host&&!p.asm.pinned&&p.asm.parts.some(w=>isW(w.id)&&threaded(wp(p),wp(w)));
const along=(p,q)=>{const x=axisOf(p.id,partPose(p).q),y=axisOf(q.id,partPose(q).q);return !!x&&!!y&&sameLine(partPose(p).p,x,partPose(q).p,y,.09)};
const onHinge=p=>{const a=p.asm,w=partPose(p);return!!a.host&&sameLine(a.pos,a.host.ax.clone().applyQuaternion(a.host.part.asm.quat),w.p,axisOf(p.id,w.q),.09)}; // already turns about its own length
function canAxle(p){const a=p.asm;if(a.host&&(a.host.own===p||onHinge(p)||[...p.links].some(n=>along(p,n))))return false;return!p.pinned&&!a.wheels.some(w=>w.host.part===p&&w.host.own.apart)&&p.links.size>0&&[...p.links].every(n=>!isW(n.id)||!along(p,n))&&islands(a.parts,p).length===1&&a.wheels.every(w=>w.host.part!==p||w.parts.some(x=>threaded(wp(p),wp(x))))}
// which shaft end of e (an engine or gearbox at its world pose) is this part on? l: the colliders of e it touches
const portAt=(e,l,part)=>{const ax=axisOf(part.id,part.q),P=ports(e.id);for(const[i,k]of P.entries()){if(!l.has(k.ci))continue;const X=dirQ(k.x,e.q),D=dirQ(k.d,e.q);if(part.p.clone().sub(e.p).dot(D)>0&&(ax?sameLine(e.p,X,part.p,ax,.07)||PARTS[e.id].engine&&!l.has(0):!l.has(0)))return{i,X,D,A:e.p.clone().addScaledVector(D,PARTS[e.id].tip-.05)}}return null};
const meshed=(a,b)=>{const P=ports(a.id),K=ports(b.id);if(!P||!K)return null;const r=PARTS[a.id].tip+PARTS[b.id].tip+.03;for(const[i,p]of P.entries())for(const[j,k]of K.entries()){const x=dirQ(p.d,a.q),y=dirQ(k.d,b.q);if(x.dot(y)<-.98&&sameLine(a.p,x,b.p,y,.05)){const t=b.p.clone().sub(a.p).dot(x);if(t>0&&t<r)return{i,j}}}return null}; // two shaft ends that meet
const onDisc=l=>l.includes(1)&&!l.includes(0),disc=w=>{const X=new V(0,1,0).applyQuaternion(w.q),D=PARTS[w.id].disc;return{X,A:w.p.clone().addScaledVector(X,D.ball??D.top-.03+(D.slide?w.at||0:0))}}; // the face of a servo, a spring, a turntable...
function decide(){ // {mode:'solid'|'spin'|'motor'|'pin'|'loose', tp:part it joins, me:index of the held part that joins, A, X, all:contacts}
  const h=held,P=h.p,R=h.q,mine=h.bp.parts.map(r=>({id:r.id,dim:r.dim,at:r.at,p:new V(...r.p).applyQuaternion(R).add(P),q:R.clone().multiply(new Q(...r.q))})),hit=h.adj?null:h.hit;if(!h.snap)return{mode:'loose',all:[]};
  const all=[];mine.forEach((m,me)=>{for(const c of contacts(m.id,m.dim,m.p,m.q,h.adj?.04:.03,null,m.at))all.push({...c,me})});
  const spinner=mine.find(m=>isW(m.id)),lone=mine.length===1&&!h.bp.kids?.length,near=p=>{let b=0,d=1e9;mine.forEach((m,i)=>{const e=m.p.distanceTo(p);if(e<d){d=e;b=i}});return b};
  let r=null;
  for(const c of all)if(PARTS[c.o.id].disc&&(!hit?.part||hit.part===c.o)&&onDisc(all.filter(k=>k.o===c.o).map(k=>k.oi))){r={mode:'motor',servo:1,tp:c.o,me:c.me,...disc(wp(c.o))};break}
  if(!r)for(const c of all){const m=mine[c.me];if(!PARTS[m.id].disc||c.hi!==1||!onDisc(all.filter(k=>k.o===c.o&&k.me===c.me).map(k=>k.hi)))continue;const b=all.find(k=>k.me!==c.me||k.hi!==1);
    r=b?{mode:'solid',tp:b.o,me:b.me}:{mode:'motor',servo:1,rev:1,tp:c.o,me:c.me,...disc(m)};break}
  if(!r)for(const c of all)if(meshed(mine[c.me],wp(c.o))){r={mode:'solid',tp:c.o,me:c.me,cog:1};break}
  if(!r)for(const c of[...all].sort((a,b)=>!!PARTS[b.o.id].engine-!!PARTS[a.o.id].engine))if(ports(c.o.id)&&!ports(mine[c.me].id)){const e=portAt(wp(c.o),new Set(all.filter(k=>k.o===c.o&&k.me===c.me).map(k=>k.oi)),mine[c.me]);if(e){r={mode:'motor',tp:c.o,me:c.me,A:e.A,X:e.X};break}}
  if(!r&&!(hit?.part&&!axisOf(hit.part.id,R)))for(const c of all){const m=mine[c.me];if(!ports(m.id)||!axisOf(c.o.id,R))continue;const e=portAt(m,new Set(all.filter(k=>k.o===c.o&&k.me===c.me).map(k=>k.hi)),wp(c.o));if(!e)continue;
    r=c.o.asm.host?{mode:'solid',tp:c.o.asm.host.part,me:c.me,drives:c.o}:{mode:'motor',under:1,tp:c.o,me:c.me,X:e.X,A:e.A,drives:c.o};break}
  if(!r)for(const c of all)if(threaded(mine[c.me],wp(c.o))&&!(r&&!r.tp.asm.host&&c.o.asm.host===null)){r={mode:'solid',tp:c.o,me:c.me,axle:1};if(c.o.asm.host)break}
  if(r?.axle&&isW(mine[r.me].id)&&!r.tp.asm.host&&(r.tp.pinned||r.tp.links.size&&!canAxle(r.tp)&&!r.tp.asm.parts.some(isWheelOn(r.tp)))){r={...r,mode:'spin',A:mine[r.me].p.clone(),X:axisOf(mine[r.me].id,mine[r.me].q)}}
  if(r?.axle&&isW(mine[r.me].id)&&r.mode==='solid'&&fastPipe(r.tp,axisOf(mine[r.me].id,mine[r.me].q))&&!canAxle(r.tp))r={...r,mode:'spin',A:mine[r.me].p.clone(),X:axisOf(mine[r.me].id,mine[r.me].q)};
  let tp=r?r.tp:hit?.part;
  if(!r&&h.adj&&all.length){const s=[...all].sort((a,b)=>(!!h.fuse?.has(b.o)-!!h.fuse?.has(a.o))||(isW(a.o.id)-isW(b.o.id))||(!!a.o.asm.host-!!b.o.asm.host)||partPose(a.o).p.distanceTo(mine[a.me].p)-partPose(b.o).p.distanceTo(mine[b.me].p));tp=s[0].o}
  if(!r&&tp&&lone&&spinner&&PARTS[tp.id].shaft&&!h.flip){const o=all.find(c=>!PARTS[c.o.id].shaft&&!isW(c.o.id));if(!o)return{mode:'loose',all,mine};tp=o.o} // only leaning on a shaft is not being on it
  if(!r&&tp){const ci=all.find(c=>c.o===tp),me=ci?ci.me:near(hit?hit.p:partPose(tp).p),at=hit?hit.p.clone():mine[me].p.clone();
    const set=spinner&&mine.some(m=>PARTS[m.id].shaft&&threaded(m,spinner));
    if(spinner&&(set||!isW(tp.id))){const X=axisOf(spinner.id,spinner.q);r={mode:'spin',tp,me,X,A:lone?spinner.p.clone():spinner.p.clone().addScaledVector(X,at.clone().sub(spinner.p).dot(X))}}
    else if(!spinner&&!PARTS[mine[me].id].shaft&&freeAxle(tp)){const t=partPose(tp),X=axisOf(tp.id,t.q);r={mode:'spin',tp,me,X,A:t.p.clone().addScaledVector(X,at.clone().sub(t.p).dot(X)),under:1}}
    else r={mode:'solid',tp,me}}
  if(r&&h.flip){if(r.mode==='solid'){const m=mine[r.me],t=partPose(r.tp),X=axisOf(m.id,m.q)&&r.axle?axisOf(m.id,m.q):axisOf(r.tp.id,t.q)||axisOf(m.id,m.q)||(hit?hit.n.clone():new V(0,1,0).applyQuaternion(R)),o=axisOf(r.tp.id,t.q)?t.p:axisOf(m.id,m.q)?m.p:hit?hit.p:m.p,at=hit?hit.p:m.p;r={...r,mode:'spin',axle:0,X,A:o.clone().addScaledVector(X,at.clone().sub(o).dot(X))}}else r={mode:'solid',tp:r.tp,me:r.me,servo:0}}
  if(!r)r=spinner?{mode:'loose'}:{mode:'pin',me:hit?near(hit.p):0};r.all=all;r.mine=mine;r.air=!hit;return r}
// A pipe that hangs on a servo, a spring or a shock can't turn in its mounting. So a wheel on it turns on the pipe, unless they share the same axis
const fastPipe=(s,X)=>{const a=s.asm,m=a.host?.motor,D=m&&PARTS[m.id].disc;return!!D&&(!!D.ball||Math.abs(X.dot(hingeX(a)))<.9)};
function rollers(root){for(const a of tree(root))for(const w of[...a.parts]){if(w.asm!==a||!isW(w.id)||w.stay||!a.host)continue;const s=shaftOf(w),W=partPose(w),X=axisOf(w.id,W.q);if(!s||!fastPipe(s,X))continue;
  const base=islands(a.parts,w).find(c=>c.includes(s));if(a.host.own===w)a.host.own=s;if(!base.includes(a.host.own))continue;for(const n of[...w.links])if(base.includes(n)){w.links.delete(n);n.links.delete(w)}
  splitUp(a);hang(w.asm,s,W.p,X,null,w)}}
const isWheelOn=p=>w=>isW(w.id)&&threaded(wp(p),wp(w));
// does this body go round, rather than just hang from a ball joint or a spring?
const turns=a=>{const D=a.host?.motor&&PARTS[a.host.motor.id].disc;return!!a.host&&!(D&&(D.ball||D.slide))};
export function preview(){if(!held.bp)return null;if(PARTS[held.bp.parts[0].id].tie)return{tie:1};const r=decide();held.plan=r;return{blocked:held.blocked,lift:held.blocked?0:held.lift||0,fuse:!held.blocked&&r.mode==='solid'&&!!held.fuse?.size,mode:r.mode,on:r.tp?.id,dim:r.tp?.dim,spins:!!r.tp&&(turns(r.tp.asm)||r.tp.asm.parts.some(p=>isW(p.id)))||r.mode==='solid'&&!!r.axle,can:!!r.tp&&!r.drives,air:r.air,drives:r.drives?.id,cog:!!r.cog,servo:r.servo&&r.mode==='motor'?(r.rev?r.mine[r.me].id:r.tp.id):null,gear:r.mode==='motor'&&!!PARTS[r.tp.id].gear||!!r.drives&&!!PARTS[r.mine[r.me].id].gear}}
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
  for(const e of a.parts.filter(p=>ports(p.id))){const eng=PARTS[e.id].engine,w=wp(e),cs=contacts(e.id,e.dim,w.p,w.q,.03,e);for(const o of new Set(cs.map(c=>c.o))){const l=new Set(cs.filter(c=>c.o===o).map(c=>c.hi));if(!axisOf(o.id,new Q()))continue;const at=portAt(w,l,wp(o));if(!at)continue;const c=o.asm;if(c===e.asm)continue;if(c.host){const hp=c.host.part;if(hp.asm!==e.asm&&!e.asm.host&&canMerge(hp.asm,e.asm)){link(e,hp);mergeInto(hp.asm,e.asm)}if(hp.asm===e.asm&&(eng||c.host.part===e))c.host.motor=eng||!c.host.motor?e:c.host.motor}else if(!c.pinned&&rootOf(c)!==rootOf(e.asm))hang(c,e,at.A,at.X,e,o)}}}
const discPairs=(all,ps)=>{const out=[],seen=new Set();for(const c of all){const k=c.me+':'+c.o.cols[0]?.handle;if(seen.has(k))continue;seen.add(k);const l=all.filter(x=>x.me===c.me&&x.o===c.o);if(PARTS[c.o.id].disc&&onDisc(l.map(x=>x.oi)))out.push([c.o,c.o,ps[c.me]]);else if(PARTS[ps[c.me].id].disc&&onDisc(l.map(x=>x.hi)))out.push([ps[c.me],c.o,ps[c.me]])}return out}; // [servo, the other machine's part, my part]
export function place(fasten,vel){ // returns 'fixed' | 'spin' | 'motor' | 'air' | 'loose'
  const h=held,bp=h.bp,adj=h.adj,stiff=h.flip,lift=fasten&&h.lift||0,d=fasten?decide():{mode:'loose'},a=build(bp,h.p.clone(),h.q.clone());letGo();
  if(d.mode==='loose'){if(vel)for(const b of tree(a))b.body.setLinvel(vel,true);return'loose'}
  const me=a.parts[d.me],tp=d.tp,hits=d.all.map(c=>[a.parts[c.me],c.o,c.oi]),faces=discPairs(d.all,a.parts).filter(f=>d.mode!=='solid'||!(a.parts[d.me]===f[2]&&f[1]===d.tp));let A=a,out='fixed';
  if(d.mode==='pin'||adj?.pinned&&!tp?.asm.host&&d.mode==='solid')me.pinned=true;
  if(d.mode==='solid'){let C=tp.asm;if(d.axle&&isW(me.id)&&canAxle(tp))C=axleize(tp);
    if(!canMerge(C,a))a.parts.forEach(p=>p.pinned=false);link(me,tp);for(const[p,o]of hits)if(o.asm===C&&o!==tp&&!faces.some(f=>f[1]===o&&f[2]===p))link(p,o);A=C.parts.length>=a.parts.length||C.host?mergeInto(C,a):mergeInto(a,C)}
  if(d.mode==='spin'||d.mode==='motor'){out=d.mode;if(d.under&&!tp.asm.host){if(d.drives&&tp.asm.pinned)me.pinned=true;a.fix();hang(tp.asm,me,d.A,d.X,d.drives?me:null,tp);out=d.drives?'motor':'fixed'}else hang(a,tp,d.A,d.X,d.rev?me:d.mode==='motor'?tp:null,me);if(d.servo)out='servo'}
  // everything else it touches
  for(const[p,o]of hits){const O=o.asm;if(!O||!asms.has(O)||O===p.asm||o===tp||lift&&tp&&rootOf(O)!==rootOf(tp.asm)||faces.some(f=>f[1]===o&&f[2]===p))continue;
    if(threaded(wp(p),wp(o))){if(canMerge(p.asm,O)&&(O.host||!O.pinned)&&!(isW(p.id)&&O.parts.length>1)){link(p,o);A=mergeInto(p.asm,O)}continue}
    if(rootOf(O)===rootOf(p.asm)||d.mode==='spin'&&!d.under||d.mode==='motor')continue;
    if(PARTS[p.id].shaft&&!p.asm.host&&!PARTS[o.id].shaft&&p.asm.parts.some(isWheelOn(p))&&(!p.asm.pinned||O.host||O.pinned)){const t=partPose(p),X=axisOf(p.id,t.q);hang(p.asm,o,t.p.clone().addScaledVector(X,partPose(o).p.sub(t.p).dot(X)),X,null,p);out='spin';continue}
    if(freeAxle(o)&&!PARTS[p.id].shaft&&!isW(p.id)){const t=partPose(o),X=axisOf(o.id,t.q);hang(O,p,t.p.clone().addScaledVector(X,partPose(p).p.sub(t.p).dot(X)),X,null,o);continue}
    if(O.host||O.parts.some(x=>isW(x.id))||!canMerge(p.asm,O))continue;link(p,o);const P0=p.asm;A=P0.host||P0.parts.length>=O.parts.length?mergeInto(P0,O):mergeInto(O,P0)}
  for(const[s,o,p]of faces){const t=s===p?o:p;if(rootOf(s.asm)===rootOf(t.asm))continue;const{A:F,X}=disc(wp(s)),free=b=>!b.host&&!b.pinned;if(!free(t.asm)&&!free(s.asm)){const b=[t.asm,s.asm].filter(b=>!b.host).sort((m,n)=>m.parts.length-n.parts.length)[0];if(b){b.parts.forEach(q=>q.pinned=false);b.fix()}} // both pinned in place: the servo holds the smaller one from now on
    if(!t.asm.host&&!t.asm.pinned)hang(t.asm,s,F,X,s,t);else if(!s.asm.host&&!s.asm.pinned)hang(s.asm,t,F,X,s,s);else continue;if(out==='fixed')out='servo'}
  if(stiff&&d.mode==='solid')for(const p of[me,tp])if(isW(p.id))p.stay=1;rollers(rootOf(me.asm));
  A=me.asm;A.fix();A.sync(true);motorise(A);A=me.asm;A.fix();if(d.drives)out='motor';place.lift=tp?lift:0;place.root=rootOf(me.asm);if(place.lift)raise(place.root,lift);for(const b of tree(rootOf(me.asm)))b.body.wakeUp();
  return d.mode==='pin'?(A.parts.length===1&&adj?'air':'fixed'):out}
export function take(part){ // pull one part off whatever it belongs to
  const asm=part.asm,r={id:part.id,dim:part.dim,color:part.color,on:part.on,...(part.tag&&{tag:part.tag})};
  for(const w of[...asm.wheels]){if(w.host.motor===part)w.host.motor=null;if(w.host.part===part)unhost(w)}if(asm.host?.own===part)unhost(asm);
  for(const n of part.links)n.links.delete(part);part.links.clear();
  if(asm.parts.length===1){asm.kill();return r}drop(part);splitUp(asm);return r}
export function takeAll(asm){asm=rootOf(asm);const bp=centre(capture(asm));removeAsm(asm);return bp}
export function togglePin(part){let a=part.asm;if(a.host)a=rootOf(a),part=a.parts[0];if(a.pinned)a.parts.forEach(p=>p.pinned=false);else part.pinned=true;bump(a);a.fix();a.body.wakeUp();for(const w of tree(a))w.body.wakeUp();return a.pinned}
export function recolor(part,c){part.color=c;bump(part.asm);const m=part.mesh,a=part.asm;a.group.remove(m);part.mesh=makeMesh(part);part.mesh.position.copy(part.lp);part.mesh.quaternion.copy(part.lq);a.group.add(part.mesh)}
export function cutRecord(r){const d=PARTS[r.id];if(!d.cut)return null;const dim=r.dim||d.dim;if(d.cut===3)return[0,1,2].map(()=>({id:'plank',dim:[dim[0],.04,.2]}));if(dim[0]<.35)return null;const n=[dim[0]/2,dim[1],dim[2]];return[{...r,dim:n,tag:undefined},{...r,dim:n,tag:undefined}]}
export const removeAsm=a=>{if(!asms.has(a))return;for(const w of[...a.wheels])removeAsm(w);a.kill()};
// --- machines
export const drive={seat:null,f:0,s:0,boost:false,up:false,x:[0,0,0,0,0]}; // x: the extra buttons 1 to 4
const T=new V(),D=new V(),U=new V();
let clock=0;export const setNow=t=>clock=t;
// strength 0 would lock the joint solid in Rapier instead of letting it go
const motor=(j,v,k,most=1e12)=>{if(!j.setMotorMaxForce)return;j.setMotorMaxForce(most); // ball joints have no motor
  j.configureMotorVelocity(v,Math.max(k,1e-4))};
// A plain motor pushes in proportion to the weight it turns. Steering has to beat the grip of a loaded tyre with next to nothing on its shaft, so it gets a stiff motor with a torque limit (N m) instead.
const STIFF=1e5,FULL=20000,STEER=3000;
const grunt=(id,a)=>(id==='castor'?6:1)*(a?light(a):1); // small wheels weigh little, and would push little
// the same goes for a wheel whose mount weighs little because it hangs on a spring: make up for it
const light=a=>{const h=a.host?.part.asm,m=h?.host?.motor;if(!m||!PARTS[m.id].disc?.slide)return 1;const i=h.body.principalInertia(),w=a.body.principalInertia();return Math.max(1,Math.min(8,1+Math.max(w.x,w.y,w.z)/Math.max(.02,Math.min(i.x,i.y,i.z))))};
const pressed=(k,side=1)=>Math.max(-1,Math.min(1,(k.u||0)*Math.max(drive.f,0)+(k.d||0)*Math.max(-drive.f,0)+side*((k.l||0)*Math.max(-drive.s,0)+(k.r||0)*Math.max(drive.s,0))+[1,2,3,4].reduce((n,i)=>n+(k[i]||0)*drive.x[i],0)));
const turnOf=a=>a.host&&(a.host.own.turn?a.host.own:a.parts.find(p=>p.turn));
// --- a calm physics step
// Every part keeps its own hit box after it is joined. Parts welded into one body can't move against each other; anything that turns bumps into the rest of its machine like into everything else.
// p.ok holds the exceptions: the two halves of a joint, pipes in hubs, and pieces an older save already had inside each other.
let simT=0,kins=1,events;const kin=(a,b)=>{const k=a.kin&&a.kinT>simT?a.kin:b.kin&&b.kinT>simT?b.kin:kins++;a.kin=b.kin=k;a.kinT=b.kinT=simT+.7};
export const body={h:-1}; // the player's collider: it stands on parts and nudges them, but must never squeeze them
const hooks={filterContactPair(c1,c2){if(c1===body.h||c2===body.h)return null;const p=colMap.get(c1),q=colMap.get(c2);if(p&&q){const a=p.asm,b=q.asm;if(a===b||p.ok?.has(q)||p.esc?.has(q)||a.kin&&a.kin===b.kin&&a.kinT>simT)return null}return RAPIER.SolverFlags.COMPUTE_IMPULSE},filterIntersectionPair:()=>true};
// No single step may add much speed. A shove takes several steps, a glitch happens in one.
const LV=1,AV=15,LMAX=80,AMAX=75;
const solids=p=>{const w=partPose(p);return colsOf(p.id,p.dim,p.at).map((d,i)=>({c:p.cols[i].shape,p:new V(...d.p).applyQuaternion(w.q).add(w.p),q:w.q.clone().multiply(shapeQ(d)),r:d.s==='b'?Math.hypot(...d.h):Math.hypot(d.h/2,d.r)}))};
const gap=(A,B,near)=>{let g=1;for(const a of A)for(const b of B)if(a.p.distanceTo(b.p)<a.r+b.r+near){const h=a.c.contactShape(a.p,a.q,b.c,b.p,b.q,near);if(h&&h.distance<g)g=h.distance}return g};
const allow=(p,q)=>{(p.ok??=new Set()).add(q);(q.ok??=new Set()).add(p)};
const round=(p,a)=>{const w=partPose(p),x=axisOf(p.id,w.q);return!!a.host&&!!x&&sameLine(a.pos,a.host.ax.clone().applyQuaternion(a.host.part.asm.quat),w.p,x,.03)}; // spins about its own middle, so it only ever rubs
function jammed(a){if(a.body.isFixed())return false;const ra=rootOf(a);return a.parts.some(p=>solids(p).some((s,i)=>{let bad=false;world.intersectionsWithShape(s.p,s.q,s.c,k=>{const o=colMap.get(k.handle);if(k.handle===body.h||o&&(rootOf(o.asm)===ra||fits(wp(p),i,wp(o),o.cols.findIndex(x=>x.handle===k.handle))))return true;const h=k.contactShape(s.c,s.p,s.q,0);if(h&&h.distance<-.006){bad=true;if(o)rootOf(o.asm).jam=simT+.4}return true});return bad}))}
let sinceJam=0;
// What sits between a servo and the ground is often tiny next to the machine resting on it, and the solver then lets it twist. These pieces get extra
// resistance to turning (no extra weight), so the servo really holds them. Wheels that roll are left alone.
// The same goes for a small joint that carries something heavy on another joint, like a ball joint on a shock with a trailer behind it: it gets some of that
// load's inertia, and gravity is turned down to match, so it weighs the same as before.
const rollsOn=a=>!!a.host&&isW(a.host.own.id),ownMass=a=>{if(a.massRev!==a.rev){a.massRev=a.rev;a.extra='';a.body.setAdditionalMassProperties(0,O0,O0,Q0,true);a.body.recomputeMassPropertiesFromColliders();a.own1=a.body.mass()}return a.own1};
const O0={x:0,y:0,z:0},Q0={x:0,y:0,z:0,w:1};
function steady(a,under=false){const m=a.host?.motor;a.under=under=under||!!m&&!!PARTS[m.id].servo&&!PARTS[m.id].lin;const own=ownMass(a);let load=0;
  for(const w of a.wheels){const k=steady(w,under);if(w.host.motor&&PARTS[w.host.motor.id].disc&&!rollsOn(w))load+=k}
  const M=load>own*3?load*.35-own*.35:0,I=Math.max(under&&!rollsOn(a)?.5:0,M*.08),key=M.toFixed(1)+'|'+I.toFixed(2);
  if(a.extra!==key&&(a.extra||M||I)){a.extra=key;a.body.setAdditionalMassProperties(M||(I?1e-4:0),a.body.localCom?.()||O0,{x:I,y:I,z:I},Q0,true);a.body.setGravityScale(own/(own+M),true)}
  return own+load}
function settle(){ // after any change: which parts of a machine belong together, and is anything stuck inside something else?
  if(moved.size){const roots=new Set(),S=new Map(),of=p=>{let v=S.get(p);if(!v)S.set(p,v=solids(p));return v};for(const a of moved)if(asms.has(a)){roots.add(rootOf(a))}moved.clear();
    for(const r of roots)if(tree(r).filter(jammed).length)r.jam=simT+.4;
    for(const r of roots){steady(r);r.seat=tree(r).some(a=>a.parts.some(p=>PARTS[p.id].seat))}
    for(const r of roots){const t=tree(r);for(const c of t)if(c.host){allow(c.host.part,c.host.own);const m=c.host.motor;if(m){const ride=PARTS[m.id].disc&&(PARTS[m.id].disc.slide||PARTS[m.id].disc.ball);for(const p of c.parts)if(p!==m&&(ride||round(p,c)))allow(m,p);if(ride&&m.asm===c)for(const p of c.host.part.asm.parts)allow(m,p)}}
      for(let i=0;i<t.length;i++)for(let j=i+1;j<t.length;j++)for(const p of t[i].parts)for(const q of t[j].parts){if(p.ok?.has(q))continue;const g=gap(of(p),of(q),.01);if(g<-.006||g<.01&&(round(p,t[i])||round(q,t[j])))allow(p,q)}}}
  if((sinceJam+=world.timestep)>.1){sinceJam=0;for(const a of asms)if(a.jam&&!a.host){if(tree(a).filter(jammed).length)a.jam=simT+.4;else if(a.jam<simT)a.jam=0}}}
export function stepWorld(){simT+=world.timestep;settle();const l=[];
  for(const a of asms){if(a.body.isFixed())continue;const v=a.body.linvel(),w=a.body.angvel();l.push([a,Math.hypot(v.x,v.y,v.z),Math.hypot(w.x,w.y,w.z)])}
  world.numSolverIterations=6;world.step(events??=new RAPIER.EventQueue(true),hooks);if(geared!==revs)gearUp(); // Rapier ignores hooks unless it is given an event queue
  const easy=new Set();for(const a of asms)if(a.jam&&!a.host)for(const t of tree(a))easy.add(t); // pieces an old save left inside each other slide apart instead of bursting
  for(const[a,v0,w0]of l){const b=a.body,v=b.linvel(),w=b.angvel(),s=Math.hypot(v.x,v.y,v.z),r=Math.hypot(w.x,w.y,w.z);
    if(!Number.isFinite(s+r)||!Number.isFinite(b.translation().y)){b.setTranslation(a.group.position,true);b.setRotation(a.group.quaternion,true);b.setLinvel({x:0,y:0,z:0},true);b.setAngvel({x:0,y:0,z:0},true);continue}
    const slow=easy.has(a),m=slow?Math.max(1.2,v0*.97):Math.min(LMAX,v0*1.1+LV),n=slow?Math.max(2,w0*.97):Math.min(AMAX,w0*1.2+AV);if(s>m){const k=m/s;b.setLinvel({x:v.x*k,y:v.y*k,z:v.z*k},true)}if(r>n){const k=n/r;b.setAngvel({x:w.x*k,y:w.y*k,z:w.z*k},true)}}}
// --- gears. Worked out again whenever something is built: which shaft is on each end of every gearbox, and which of them has the power
let geared=0;const GEARS=new Set(),turned=new Map(),feeds=new Set(); // turned: turning assembly -> {g,i}, the gearbox end that turns it. feeds: assemblies an engine turns to power a gearbox
function gearUp(){geared=revs;GEARS.clear();turned.clear();feeds.clear();
  for(const a of asms)for(const e of a.parts)if(PARTS[e.id].gear)GEARS.add(e);if(!GEARS.size)return;
  for(const e of GEARS){const w=wp(e),cs=contacts(e.id,e.dim,w.p,w.q,.02,e),T=ports(e.id).map(()=>null);e.src=-1;e.pow=false;e.spd??=T.map(()=>0);
    for(const o of new Set(cs.map(c=>c.o))){if(rootOf(o.asm)!==rootOf(a0(e)))continue;const m=meshed(w,wp(o));if(m){T[m.i]={to:o,j:m.j};continue}
      if(o.asm===e.asm||!o.asm.host||PARTS[o.asm.host.motor?.id]?.disc)continue;const at=portAt(w,new Set(cs.filter(c=>c.o===o).map(c=>c.hi)),wp(o));if(at&&!T[at.i])T[at.i]={a:o.asm}}
    e.taps=T}
  const drives=(e,i,pow)=>{e.src=i;e.pow=pow;e.taps.forEach((t,k)=>{if(k!==i&&t?.a&&t.a!==e.taps[i].a&&!turned.has(t.a)&&!PARTS[t.a.host.motor?.id]?.engine)turned.set(t.a,{g:e,i:k})})};
  for(let more=true;more;){more=false;
    for(const e of GEARS)if(e.src<0)for(const[i,t]of e.taps.entries()){if(!t)continue;const o=t.a&&turned.get(t.a),en=t.a?PARTS[t.a.host.motor?.id]?.engine:PARTS[t.to.id].engine,pow=en||(o?o.g.pow:t.to?.src>=0&&t.to.src!==t.j&&t.to.pow);
      if(pow||o&&o.g!==e||t.to?.src>=0&&t.to.src!==t.j){if(en&&t.a)feeds.add(t.a);drives(e,i,!!pow);more=true;break}}
    if(!more)for(const e of GEARS)if(e.src<0&&!PARTS[e.id].diff){const i=e.taps.findIndex(t=>t?.a);if(i>=0){drives(e,i,false);more=true;break}}}}
const a0=e=>e.asm,ENG=24,runs=e=>e.asm.host?.own.free?0:e.on?1:drive.seat&&rootOf(drive.seat.asm)===rootOf(e.asm)?drive.f:0;
const spin=(a,e,X)=>{const v=a.body.angvel(),h=e.asm.body.angvel();return(v.x-h.x)*X.x+(v.y-h.y)*X.y+(v.z-h.z)*X.z};
function gearSpeeds(){for(const e of GEARS){if(!asms.has(e.asm)||!e.taps)continue;const q=partPose(e).q;e.taps.forEach((t,i)=>{const X=dirQ(ports(e.id)[i].x,q);
    if(t?.a&&asms.has(t.a))e.spd[i]=spin(t.a,e,X);else if(t?.to){const k=ports(t.to.id)[t.j],Y=dirQ(k.x,partPose(t.to).q),s=Math.sign(X.dot(Y));if(PARTS[t.to.id].engine)e.spd[i]=s*ENG*runs(t.to);else if(e.src===i)e.spd[i]=s*(t.to.spd?.[t.j]||0)}
    });
  if(e.src>=0){const P=ports(e.id),f=e.on?-1:1,w=e.spd[e.src];e.want=P.map((k,i)=>i===e.src?w:w*k.r/P[e.src].r*f);e.taps.forEach((t,i)=>{if(!t?.a&&i!==e.src)e.spd[i]=e.want[i]});
    if(PARTS[e.id].diff&&e.src===0){const both=e.taps[1]?.a&&e.taps[2]?.a;e.split=both?(e.spd[1]-e.spd[2])/2:0}}}}
function gearTurn(a,{g,i},seated,f,ax,u){ // returns true if a wheel on the ground is driven this way
  const h=a.host,X=h.ax.clone().applyQuaternion(h.part.asm.quat),k=ports(g.id)[i],Xp=dirQ(k.x,partPose(g).q),s=X.dot(Xp)<0?-1:1,w=a.parts.find(p=>isW(p.id)&&Math.abs(axisOf(p.id,partPose(p).q).dot(X))>.9);
  let v=(g.want?.[i]||0)*s;const roll=w&&seated&&Math.abs(X.dot(u))<.7&&Math.abs(X.dot(ax))>.3;
  if(roll&&g.pow&&drive.f)v=Math.abs(v)*Math.sign(X.dot(ax)*drive.f)*(g.on?-1:1); // whichever way round the engine sits, up is forwards
  const go=Math.abs(v)>.3;if(g.split!==undefined&&i&&g.src===0)v+=(i===1?1:-1)*g.split*s; // the two sides may differ, but together they turn at the speed put in
  if(w&&PARTS[g.id].diff&&g.src===0)motor(h.joint,v,(go?60:roll?8:1)*grunt(w.id,a));else motor(h.joint,v,go||g.src>=0&&!w?STIFF:10,GEARMAX/Math.max(.34,k.r));
  if(go){a.body.wakeUp();const b=h.part.asm.body;if(!b.isFixed())b.wakeUp()}return roll}
const GEARMAX=900;
const servoHinges=p=>{const a=p.asm,l=a.wheels.filter(w=>w.host.motor===p);if(a.host?.motor===p)l.push(a);return l};
const REACH=[Math.PI/4,Math.PI/2,Math.PI,1e9],RATE=[.7,1.7,4],LREACH=[.15,.3,.45],LRATE=[.1,.3,.8];
const along1=(c,p)=>{const h=c.host,b=h.part.asm,q=b.quat,d=c.pos.sub(h.lp.clone().applyQuaternion(q).add(b.pos)).dot(h.ax.clone().applyQuaternion(q));return h.ang=h.off+(c===p.asm?-1:1)*d}; // how far a spring or piston is out
// A ball joint is stiff enough that all that hangs on it settles after a swing or two (but it never pushes a small piece so hard that it kicks). It gives way more easily sideways, so a trailer still follows.
function rub(c){const a=c.body,h=c.host.part.asm,b=rootOf(h).body,hb=h.body;if(a.isFixed()||a.isSleeping()&&(hb.isFixed()||hb.isSleeping()))return;const v=a.angvel(),u=hb.angvel(),w=T.set(v.x-u.x,v.y-u.y,v.z-u.z);if(w.lengthSq()<1e-6)return;
  const o=c.pos;let J=0;for(const t of tree(c)){const q=t.body.worldCom(),I=t.body.principalInertia();J+=Math.max(I.x,I.y,I.z)+t.body.mass()*((q.x-o.x)**2+(q.y-o.y)**2+(q.z-o.z)**2)}
  const I0=a.principalInertia(),q0=a.worldCom(),own=Math.max(I0.x,I0.y,I0.z)+a.mass()*((q0.x-o.x)**2+(q0.y-o.y)**2+(q0.z-o.z)**2),k=-Math.min(J,own*40)*world.timestep;
  w.set(w.x*k*RUB,w.y*k*RUB*.3,w.z*k*RUB);a.applyTorqueImpulse(w,true);if(!b.isFixed())b.applyTorqueImpulse({x:-w.x,y:-w.y,z:-w.z},true)}
const RUB=1.6;
function passive(p){const hs=servoHinges(p),D=PARTS[p.id].disc;if(!hs.length){p.at*=.9;if(Math.abs(p.at)<1e-3)p.at=0;return} // springs, turntables and ball joints move by themselves
  if(D.ball){for(const c of hs)rub(c);return}if(D.slide){p.at=along1(hs[0],p);return}hs.forEach((c,i)=>{const a=hingeAng(c,p);if(!i)p.at=a;motor(c.host.joint,0,.05)})}
const hingeAng=(c,p)=>{const h=c.host,r=h.part.asm.quat.invert().multiply(c.quat),n=2*Math.atan2(r.x*h.ax.x+r.y*h.ax.y+r.z*h.ax.z,r.w),d=n-h.rel;h.rel+=Math.atan2(Math.sin(d),Math.cos(d));return h.ang=h.off+(c===p.asm?-1:1)*h.rel};
// A strong servo can push its arm right into another part of its own machine, and then it is wedged: neither button moves it. So it stops when
// its arm starts to sink in, goes back to where it was last clear, and if even that is blocked, the two parts let go of each other until they are apart.
const freed=new Set(); // pairs [a, b] that are letting go of each other
const sunkIn=(a,b)=>{let d=1;world.contactPair(a,b,m=>{for(let i=0;i<m.numContacts();i++)d=Math.min(d,m.contactDist(i))});return d};
function letGoOf(dt){if(!freed.size||(freed.t=(freed.t||0)+dt)<.04)return;freed.t=0;for(const x of freed){const[a,b]=x;if(asms.has(a.asm)&&asms.has(b.asm)&&a.cols.length&&b.cols.length&&a.asm!==b.asm&&gap(solids(a),solids(b),.01)<.003)continue;a.esc?.delete(b);b.esc?.delete(a);freed.delete(x)}}
const ownPairs=(p,hs)=>{const arm=new Set(hs.flatMap(tree)),root=rootOf(p.asm),l=[];for(const a of arm)for(const x of a.parts)for(const c of x.cols)world.contactPairsWith(c,o=>{const y=colMap.get(o.handle);if(y&&!arm.has(y.asm)&&rootOf(y.asm)===root)l.push([x,y,sunkIn(c,o)])});return l};
const letGoPair=(a,b)=>{if(a.esc?.has(b))return;(a.esc??=new Set()).add(b);(b.esc??=new Set()).add(a);freed.add([a,b])};
function ownTouch(p,hs,dt,val,u){ // sets p.stop: the way it can't go on (1, -1 or 0)
  // neither button moves it: whatever part of its own machine pins it lets go, so a servo can never stay stuck
  const t=p.still;if(!t||Math.abs(p.at-t.at)>.03*u)p.still={at:p.at,1:0,[-1]:0};else if(val){t[Math.sign(val)]+=dt;if(t[1]>.25&&t[-1]>.25){p.still=null;p.stop=p.wedge=0;for(const[a,b,d]of ownPairs(p,hs))if(d<.004)letGoPair(a,b)}}
  const l=ownPairs(p,hs),d=l.reduce((m,x)=>Math.min(m,x[2]),1);
  if(d>-.004){p.safe=p.at;p.stop=p.wedge=0;return}
  if(!p.stop){if(d>-.012)return;p.safe??=p.at;p.stop=Math.sign(p.at-p.safe)||Math.sign(p.v)||1;p.wedge=0}
  if((p.wedge+=dt)>.3){for(const[a,b,k]of l)if(k<-.003)letGoPair(a,b);p.stop=p.wedge=0}} // going back didn't clear it
function servo(p,seated,dt){ // p.at: how far the disc has turned, p.want: where it should be. Positive is counter-clockwise, looking at the disc.
  const lin=PARTS[p.id].lin,hs=servoHinges(p),o=p.sv,rate=(lin?LRATE:RATE)[o.speed],lim=lin?LREACH[Math.min(2,o.reach)]:REACH[o.reach],low=lin?0:-lim,u=lin?.12:1; // u: sizes in metres instead of radians
  hs.forEach((c,i)=>{const a=(lin?along1:hingeAng)(c,p);if(!i)p.at=a});
  if(!Number.isFinite(p.at+p.want+p.v)){for(const c of hs)c.host.rel=0;p.at=p.want=hs.length?hs[0].host.off:0;p.v=0}
  if(p.free){p.want=p.at;p.v=0;p.stop=0;p.still=null;for(const c of hs){if(!lin)brace(c,null);motor(c.host.joint,0,.3)}return}
  const val=seated&&p.fire?pressed(p.fire):0,home=!lin&&o.reach===3?Math.round(p.want/(2*Math.PI))*2*Math.PI:0;let go=val*rate;
  if(!val&&o.back)go=Math.max(-rate,Math.min(rate,(home-p.want)*6));
  const dv=14*dt*Math.max(u,rate);p.v+=Math.max(-dv,Math.min(dv,go-p.v));if(!val&&!o.back&&Math.abs(p.v)<dv)p.v=0;
  const told=val||Math.abs(p.v)>1e-3;if(hs.length&&told)ownTouch(p,hs,dt,val,u);else p.stop=0;if(p.stop){if(p.v*p.stop>=0){p.v=0;p.want=p.safe-p.stop*.01*u}}
  p.want=Math.max(low,Math.min(lim,p.want+p.v*dt));if(p.want>=lim||p.want<=low)p.v=0;
  if(!hs.length){p.at=p.want;return}
  const slack=.2*u,off=Math.abs(p.want-p.at)>slack;if(told)p.want=Math.max(p.at-slack,Math.min(p.at+slack,p.want)); // while nobody presses anything it remembers where it was told to be, however far it gets pushed
  p.stall=off?Math.min(1,(p.stall||0)+dt*4):Math.max(0,(p.stall||0)-dt*4); // blocked: push, but don't wind up
  const most=(TORQUE[o.torque]||FULL)*(lin?10:1)/hs.length; // the motor is stiff and only this limits it: a soft one pushes in proportion to the weight it turns, so a light pipe couldn't steer a loaded wheel
  for(const c of hs){const e=p.want-h0(c,p),s=c===p.asm?-1:1;if(!lin)brace(c,o.torque===TORQUE.length-1?s*e:null);motor(c.host.joint,s*Math.max(-rate-u,Math.min(rate+u,p.v+e*14)),STIFF,most);if(Math.abs(p.v)>1e-3||Math.abs(e)>.03*u){c.body.wakeUp();const b=c.host.part.asm.body;if(!b.isFixed())b.wakeUp()}}}
const h0=c=>c.host.ang;
// A servo at full strength has a hard stop on both sides: it can go towards its target but nothing can push it any further off. go: how far it still has to turn, null for no stop.
function brace(c,go){const h=c.host,at=Math.atan2(Math.sin(h.rel),Math.cos(h.rel));let a=-Math.PI,b=Math.PI;if(go!==null&&Math.abs(at)<2.9&&Math.abs(at+go)<3.05){a=at+Math.min(0,go)-.004;b=at+Math.max(0,go)+.004}
  if(!h.lim&&a===-Math.PI||h.lim&&Math.abs(h.lim[0]-a)+Math.abs(h.lim[1]-b)<2e-4)return;h.lim=[a,b];h.joint.setLimits(a,b)}
const brake=(a,X)=>{const v=a.body.angvel(),h=a.host.part.asm.body.angvel();Math.abs((v.x-h.x)*X.x+(v.y-h.y)*X.y+(v.z-h.z)*X.z)<1?motor(a.host.joint,0,STIFF,STEER):motor(a.host.joint,0,10)};
export function machines(dt,onRocket){
  const sr=drive.seat&&rootOf(drive.seat.asm);let q,f,u,ax;if(sr){q=partPose(drive.seat).q;f=new V(0,0,-1).applyQuaternion(q);u=U.set(0,1,0).applyQuaternion(q);ax=new V().crossVectors(u,f);sr.wasDriven=true;sr.driven=clock}
  let ground=0,eng=0,sg=0;if(sr)eng=tree(sr).reduce((n,a)=>n+a.parts.filter(p=>PARTS[p.id].engine).length,0);
  letGoOf(dt);if(GEARS.size)gearSpeeds();
  for(const a of asms){const seated=!!sr&&rootOf(a)===sr,m=a.host?.motor,sv=m&&PARTS[m.id].disc,G=turned.get(a),free=a.host?.own?.free,mOn=G?Math.abs(G.g.want?.[G.i]||0)>1:m&&!sv&&!free&&PARTS[m.id].engine&&(m.on||seated&&drive.f);
    for(const p of a.parts){const d=PARTS[p.id];if(d.servo)servo(p,seated,dt);else if(d.disc)passive(p);if(d.disc)moveFace(p);if(!(d.lift||d.rocket||d.prop))continue;const on=d.lift||p.on||(seated&&!p.free&&((d.rocket?drive.boost:drive.up)||p.fire&&pressed(p.fire)>0))||d.prop&&mOn;p.run=on;if(!on)continue;
      const w=partPose(p);if(d.lift)D.set(0,d.lift,0);else D.set(0,d.rocket?1500:1050,0).applyQuaternion(w.q);if(d.rocket)onRocket(w.p,D);
      if(!a.body.isFixed())a.body.applyImpulseAtPoint(D.multiplyScalar(dt),w.p,true);
      if((d.lift||d.prop)&&!a.body.isFixed()){const v=a.body.linvel(),k=Math.min(a.body.mass()*.3,(d.lift?34:60)*dt);a.body.applyImpulse({x:-v.x*k,y:-v.y*k,z:-v.z*k},true);a.body.applyImpulse({x:-v.x*a.body.mass()*.35*dt,y:-v.y*a.body.mass()*.5*dt,z:-v.z*a.body.mass()*.35*dt},true)}}
    if(!a.host||sv)continue;
    if(G&&asms.has(G.g.asm)&&G.g.src>=0){if(gearTurn(a,G,seated,f,ax,u))ground++;continue}
    const X=T.copy(a.host.ax).applyQuaternion(a.host.part.asm.quat),j=a.host.joint,wp0=a.parts.find(p=>isW(p.id)&&Math.abs(axisOf(p.id,partPose(p).q).dot(X))>.9);
    const K=seated&&!free&&turnOf(a);
    if(K){const W=new V(...K.turn.v).applyQuaternion(partPose(K).q),flat=!m&&Math.abs(X.dot(u))>.7,val=pressed(K.turn,wp0&&!flat?.4:1),show=flat&&wp0&&!rolls(a),rate=!wp0||show?10:flat?2.5:(eng?8+eng*3:2.6)/wheelR(wp0.id);
      if(!val&&m?.on)motor(j,10,40);else if(flat&&!show&&!m)motor(j,(W.dot(X)<0?-1:1)*val*rate,STIFF,STEER);else motor(j,(W.dot(X)<0?-1:1)*val*rate,(val?(show?40:flat||eng?60:m?40:18):flat&&!show?60:10)*(wp0&&!show?grunt(wp0.id,a):1));a.body.wakeUp();continue}
    if(!wp0&&!m?.on&&a.wheels.some(w=>w.host.own.apart)){motor(j,0,1e6);if(seated)a.body.wakeUp();continue} // a held axle: its wheels turn on it one by one
    if(free){motor(j,0,0);if(seated){if(wp0)ground++;a.body.wakeUp()}}
    else if(seated&&wp0&&(sg=spinner(a,X,u,ax))){const fast=!m&&Math.abs(X.dot(u))<=.7,go=m?.on?1:drive.f;motor(j,sg*go*(fast?(eng?8+eng*3:2.6)/wheelR(wp0.id):10),go?(fast?(eng?60:18):40):10);a.body.wakeUp();const b=a.host.part.asm.body;if(!b.isFixed())b.wakeUp()}
    else if(seated&&wp0&&!m&&Math.abs(X.dot(u))>.7){const r=rolls(a);if(r){const up=X.dot(u)<0?-1:1,c=sr.body.worldCom(),fr=(a.pos.x-c.x)*f.x+(a.pos.z-c.z)*f.z<0?-1:1,W=axisOf(r.id,partPose(r).q),G=ax.clone().applyAxisAngle(u,-drive.s*.5*fr);let e=Math.atan2(X.dot(new V().crossVectors(W,G)),W.dot(G));if(e>Math.PI/2)e-=Math.PI;if(e<-Math.PI/2)e+=Math.PI;motor(j,Math.max(-5,Math.min(5,e*9)),STIFF,STEER);a.body.wakeUp()}else motor(j,0,.4)}
    else if(seated&&wp0&&!m&&!drive.f&&!drive.s&&!a.under){brake(a,X);if(a.pos.y<wheelR(wp0.id)+.35)ground++} // standing still: hold it there
    else if(seated&&wp0&&(drive.f||!m?.on)){const s=X.dot(ax),sp=(eng?8+eng*3:2.6)*drive.f;motor(j,s*sp/wheelR(wp0.id),(Math.abs(s)>.3?(drive.f?(eng?60:18)*grunt(wp0.id,a):10):0));if(a.pos.y<wheelR(wp0.id)+.35||Math.abs(sr.body.linvel().y)<.4)ground++;a.body.wakeUp()}
    else if(mOn){const fd=feeds.has(a);motor(j,(fd?ENG:10)*(m.on?1:drive.f),fd?STIFF:40,fd?GEARMAX:1e12);a.body.wakeUp();const b=a.host.part.asm.body;if(!b.isFixed())b.wakeUp()}
    else if(wp0&&!m&&!seated&&rootOf(a).seat)brake(a,X) // nobody in the seat: the handbrake is on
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
const servoOf=a=>a.host?.motor&&PARTS[a.host.motor.id].disc?a.host.motor:null;
export function driven(p){const a=p.asm;if(PARTS[p.id].servo)return p;if(servoOf(a))return PARTS[servoOf(a).id].servo?servoOf(a):null;if(turned.has(a))return null;if(!a.host||!a.host.motor&&(!wheelsOf(a).length))return null;return isW(p.id)&&ownPart(p)?p:a.host.own}
export const isFree=p=>!!(p.free||!PARTS[p.id].servo&&p.asm.host?.own.free);
export const steers=p=>!!p.asm.host&&!PARTS[p.id].servo&&swivel(p.asm);
function letSpin(w,last){const o=ownPart(w,last);if(!o)return false;const[s,g]=o,a=w.asm,W=partPose(w);if(g.includes(a.host.own))a.host.own=s;for(const x of g)if(x.links.delete(s))s.links.delete(x);w.free=true;splitUp(a);hang(w.asm,s,W.p,axisOf(w.id,W.q),null,w);return true}
export function setFree(p,v){let u=driven(p);if(!u)return;if(PARTS[u.id].servo){u.free=v;u.want=u.at;bump(u.asm);for(const b of tree(rootOf(u.asm)))b.body.wakeUp();return}
  if(!v&&u.free&&!u.apart&&u.asm.host.own===u&&isW(u.id)){const c=u.asm,s=c.host.part;if(PARTS[s.id].shaft&&s.asm.host&&threaded(wp(s),wp(u))&&!fastPipe(s,axisOf(u.id,partPose(u).q))){unhost(c);u.free=false;link(u,s);mergeInto(s.asm,c);u=driven(u)}}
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
  for(const a of tree(rootOf(seat.asm))){if(a.parts.length&&a.host&&!servoOf(a)&&!turned.has(a)&&driven(a.parts.find(x=>!isW(x.id)&&!PARTS[x.id].servo)||a.parts[0])){const ws=wheelsOf(a),one=ws.filter(x=>ownPart(x)),rest=ws.filter(x=>!one.includes(x)),K=swivel(a)?'swivel':'wheel',flat=K==='wheel'&&Math.abs(hingeX(a).dot(U.set(0,1,0).applyQuaternion(w.q)))>.7,N=flat?'flat wheel':K;for(const x of one)out.push({kind:K,flat,p:x,c:at(x),n:N,free:isFree(x)});
      if(rest.length||!ws.length){const c=new V(),l=rest.length?rest:[a.host.own];for(const x of l)c.addScaledVector(at(x),1/l.length);out.push({kind:rest.length?K:'shaft',flat:flat&&!!rest.length,p:a.host.own,c,n:rest.length>1&&!flat?'axle':rest.length?N:'Motor shaft',free:isFree(a.host.own)})}}
    for(const p of a.parts){const d=PARTS[p.id];if(d.rocket||d.prop||d.engine||d.servo)out.push({kind:d.rocket?'rocket':d.prop?'prop':d.servo?'servo':'engine',p,c:at(p),lin:!!d.lin,n:d.rocket?'Rocket':d.prop?'Propeller':d.lin?'piston':d.servo?'servo':'Engine',free:!!p.free})}}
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
  for(const a of tree(rootOf(seat.asm)))for(const p of a.parts){const t=partPose(p),l=pointsOf(p.id,p.dim,p.at).map(v=>v.applyQuaternion(t.q).add(t.p).sub(w.p).applyQuaternion(qi)).sort((m,n)=>m.x-n.x||m.z-n.z),half=l=>{const h=[];for(const v of l){while(h.length>1&&(h.at(-1).x-h.at(-2).x)*(v.z-h.at(-2).z)-(h.at(-1).z-h.at(-2).z)*(v.x-h.at(-2).x)<=1e-6)h.pop();h.push(v)}return h.slice(0,-1)};
    out.push({y:t.p.clone().sub(w.p).applyQuaternion(qi).y,seat:p===seat,pts:[...half(l),...half(l.reverse())].map(v=>[v.x,v.z])})}
  return out.sort((m,n)=>m.y-n.y)}
export const touch=p=>bump(p.asm);export const findTags=()=>{const m=new Map();for(const a of asms)for(const p of a.parts)if(p.tag)m.set(p.tag,p);return m};
export const markAll=()=>{for(const a of asms)a.mark()};
export const drawnPose=p=>({p:p.lp.clone().applyQuaternion(p.asm.group.quaternion).add(p.asm.group.position),q:p.asm.group.quaternion.clone().multiply(p.lq)}); // where it is on screen
export function syncAll(dt,k){for(const a of asms){a.sync(false,k);const y=a.group.position.y;if(y<-20||y>400){removeAsm(a);continue}for(const p of a.parts)if(p.at!==undefined&&p.mesh.userData.spin){const s=p.mesh.userData,D=PARTS[p.id];if(D.disc.slide){s.spin.position.y=p.at;const c=D.coil;s.coil.scale.y=(c.h+p.at)/c.h}else if(!D.disc.ball)s.spin.rotation.y=p.at}else if(p.mesh.userData.cogs){if(p.taps)p.mesh.userData.cogs.forEach((c,i)=>{const k=ports(p.id)[i];c.rotation.y+=Math.max(-40,Math.min(40,p.spd[i]||0))*dt*(k.d[0]+k.d[2]<0?-1:1)})}else if(p.mesh.userData.spin&&p.run)p.mesh.userData.spin.rotation.y+=dt*32}}
export function saveBuilds(skip){const out=[];for(const a of asms){if(a.host||skip(a))continue;out.push({v:2,bp:capture(a),p:a.pos.toArray().map(v=>+v.toFixed(3)),q:a.quat.toArray().map(v=>+v.toFixed(4))})}return out}
// Wheels could end up a few centimetres beside their shaft, or at a slight angle to it. Straighten those in builds that were saved that way
function straighten(bp){const fix=(w,s)=>{const[a,b]=[w,s].map(r=>({id:r.id,dim:r.dim,p:new V(...r.p),q:new Q(...r.q)}));if(!(isW(a.id)&&PARTS[b.id].shaft||isW(b.id)&&PARTS[a.id].shaft)||!threaded(a,b))return null;
    const x=axisOf(a.id,a.q),y=axisOf(b.id,b.q);if(x.dot(y)<0)y.negate();const p=b.p.clone().addScaledVector(y,a.p.clone().sub(b.p).dot(y));if(p.distanceTo(a.p)<.004&&x.dot(y)>.99998)return null;
    const q=new Q().setFromUnitVectors(x,y),go=v=>v.sub(a.p).applyQuaternion(q).add(p);return{y,o:b.p,part:r=>{r.p=go(new V(...r.p)).toArray();r.q=q.clone().multiply(new Q(...r.q)).normalize().toArray()},kid(k){k.parts.forEach(this.part);k.a=go(new V(...k.a)).toArray();k.x=new V(...k.x).applyQuaternion(q).toArray();(k.kids||[]).forEach(c=>this.kid(c))}}};
  bp.parts.forEach((w,i)=>{if(!isW(w.id)||!w.l?.length||!w.l.every(j=>PARTS[bp.parts[j].id].shaft))return;const f=fix(w,bp.parts[w.l[0]]);if(f){f.part(w);bp.kids.filter(k=>k.h===i).forEach(k=>f.kid(k))}});
  for(const k of bp.kids){if(k.m===undefined&&k.mo===undefined){const f=fix(k.parts[k.o],bp.parts[k.h]);if(f){f.kid(k);const y=f.y;k.a=f.o.clone().addScaledVector(y,new V(...k.a).sub(f.o).dot(y)).toArray();k.x=y.clone().multiplyScalar(Math.sign(y.dot(new V(...k.x)))||1).toArray()}}straighten(norm(k))}return bp}
export function loadBuilds(l){for(const s of l)try{const a=build(straighten(norm(s.bp)),new V(...s.p),new Q(...s.q));if(!(s.v>1))modernise(a);rollers(a)}catch(e){console.warn('skipped a saved build',e)}}
