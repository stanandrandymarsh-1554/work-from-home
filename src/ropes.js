// Ropes, chains and bungee cords: two ends, each tied to a part or to a fixed spot in the world.
// A tied part carries a tag, so the rope finds it again after it is adjusted, carried, merged, undone or loaded.
import * as THREE from 'three';
import * as B from './build.js';
import {RAPIER,world} from './physics.js';
import {PARTS} from './parts.js';
import {M} from './gfx.js';
const V=THREE.Vector3,SEG=22,RAD=6;
let scene,ropes=[],seen=-1,inHand=null,ver=0,lost=()=>{};
export const initRopes=(s,f)=>{scene=s;lost=f};
export const version=()=>ver;
const r3=v=>v.toArray().map(x=>+x.toFixed(3));
export const pending={id:null,end:null,mesh:null};
const newTag=()=>Math.random().toString(36).slice(2,10);
// where you point: {part,l: spot in the part's own frame} or {w: spot in the world}
export function endAt(hit){if(!hit)return null;const p=hit.part;if(!p)return{w:r3(hit.p)};const t=B.partPose(p);return{part:p,l:r3(hit.p.clone().sub(t.p).applyQuaternion(t.q.invert()))}}
const spot=(e,pose=B.partPose)=>{if(e.w)return new V(...e.w);const t=pose(e.part);return new V(...e.l).applyQuaternion(t.q).add(t.p)};
export const alive=e=>!!e.w||B.asms.has(e.part.asm)&&e.part.asm.parts.includes(e.part);
export const endSpot=e=>spot(e);
export function tie(id,a,b){for(const e of[a,b])if(e.part){e.part.tag??=newTag();B.rootOf(e.part.asm).scrap=false;B.touch(e.part)}
  const end=e=>e.w?{w:e.w}:{tag:e.part.tag,l:e.l},len=Math.max(.1,spot(a).distanceTo(spot(b)));ropes.push(make({id,a:end(a),b:end(b),len:+len.toFixed(3)}));ver++;seen=-1;refresh()}
const make=o=>({id:o.id,a:{...o.a},b:{...o.b},len:o.len,joint:null,post:null,mesh:null,sig:null});
export const save=()=>ropes.map(({id,a,b,len})=>({id,a:a.w?{w:a.w}:{tag:a.tag,l:a.l},b:b.w?{w:b.w}:{tag:b.tag,l:b.l},len}));
export function load(l){for(const r of ropes)clear(r,true);ropes=(l||[]).filter(r=>PARTS[r.id]?.tie&&r.a&&r.b).map(make);ver++;seen=-1;refresh(true)}
export const on=p=>p.tag?ropes.filter(r=>r.a.tag===p.tag||r.b.tag===p.tag):[];
export function untie(p){const l=on(p),r=l[l.length-1];if(!r)return null;clear(r,true);ropes.splice(ropes.indexOf(r),1);ver++;for(const e of[r.a,r.b])if(e.part&&alive(e))B.rootOf(e.part.asm).body.wakeUp();return r.id}
function clear(r,mesh){if(r.joint&&world.getImpulseJoint(r.joint.handle))world.removeImpulseJoint(r.joint,true);r.joint=null;if(r.post){world.removeRigidBody(r.post);r.post=null}if(mesh&&r.mesh){scene.remove(r.mesh);r.mesh.geometry.dispose();r.mesh=null}}
// after anything was built, taken or cut: find both ends again. An end in your hands waits; an end that is gone gives the rope back.
export function refresh(quiet){if(!ropes.length){seen=B.revision();return}if(seen===B.revision()&&inHand===B.held.bp)return;seen=B.revision();inHand=B.held.bp;
  const live=B.findTags(),hand=new Set(B.held.bp?B.flat(B.held.bp).map(p=>p.tag).filter(Boolean):[]),gone=[];
  for(const r of[...ropes]){let state=2;for(const e of[r.a,r.b]){if(e.w)continue;const p=live.get(e.tag);e.part=p||null;if(!p)state=Math.min(state,hand.has(e.tag)?1:0)}
    if(state===0){clear(r,true);ropes.splice(ropes.indexOf(r),1);gone.push(r.id);ver++;continue}
    if(state===1){clear(r);if(r.mesh)r.mesh.visible=false;r.sig=null;continue}
    const A=r.a.part,C=r.b.part,sig=[A?.asm,A?.lp,C?.asm,C?.lp];if(r.sig&&sig.every((x,i)=>x===r.sig[i])&&(!r.joint||world.getImpulseJoint(r.joint.handle)))continue;r.sig=sig;
    clear(r);const pa=spot(r.a),pb=spot(r.b),d=pa.distanceTo(pb),t=PARTS[r.id].tie;if(d>r.len*1.15+.1&&!t.pull||d>r.len*3+2){if(d>t.max*1.3){clear(r,true);ropes.splice(ropes.indexOf(r),1);gone.push(r.id);ver++;continue}r.len=+d.toFixed(3)} // put back further away: pay out more rope
    if(t.pull||A?.asm===C?.asm)continue;
    const at=(e,p)=>{if(!e.w){const o=new V(...e.l).applyQuaternion(e.part.lq).add(e.part.lp);return[e.part.asm.body,{x:o.x,y:o.y,z:o.z}]}r.post=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(p.x,p.y,p.z));return[r.post,{x:0,y:0,z:0}]},[b1,o1]=at(r.a,pa),[b2,o2]=at(r.b,pb);
    r.joint=world.createImpulseJoint(RAPIER.JointData.rope(Math.max(.05,r.len),o1,o2),b1,b2,true);r.joint.setContactsEnabled(true)}
  if(!quiet)for(const id of gone)lost(id)}
const D=new V();
export function before(dt){if(!ropes.length)return;refresh(); // bungee cords pull harder the further they stretch, and never push
  for(const r of ropes){const t=PARTS[r.id].tie.pull;if(!t||!r.sig)continue;const A=r.a.part?.asm.body,C=r.b.part?.asm.body;if(A===C)continue;const pa=spot(r.a),pb=spot(r.b);D.copy(pb).sub(pa);const d=D.length(),x=d-r.len*.8;if(x<=0||d<1e-3)continue;D.multiplyScalar(1/d);
    const free=b=>b&&!b.isFixed(),at=(b,p)=>{if(!b)return[0,0,0];const v=b.velocityAtPoint({x:p.x,y:p.y,z:p.z});return[v.x,v.y,v.z]},va=at(A,pa),vb=at(C,pb),rate=(vb[0]-va[0])*D.x+(vb[1]-va[1])*D.y+(vb[2]-va[2])*D.z;
    if(!free(A)&&!free(C)||(!free(A)||A.isSleeping())&&(!free(C)||C.isSleeping()))continue;
    const m=1/((free(A)?1/A.mass():0)+(free(C)?1/C.mass():0)),J=Math.max(0,Math.min(t[0]*x*dt+Math.max(-.3*m,Math.min(.3*m,t[1]*dt*rate)),6000*dt)),j={x:D.x*J,y:D.y*J,z:D.z*J};
    if(free(A))A.applyImpulseAtPoint(j,{x:pa.x,y:pa.y,z:pa.z},false);if(free(C))C.applyImpulseAtPoint({x:-j.x,y:-j.y,z:-j.z},{x:pb.x,y:pb.y,z:pb.z},false)}}
// --- drawing
const LOOK={rope:['fabric','#c9ab78',.014],chain:['metal','#aab1b6',0],bungee:['fabric','#e2601f',.011]};
function newMesh(id){const[m,c,r]=LOOK[id];let me;if(id==='chain'){me=new THREE.InstancedMesh(new THREE.TorusGeometry(.03,.0085,6,12).scale(1.35,1,1),M[m].clone(),240);me.material.vertexColors=false;me.material.color.set(c)}
  else{const g=new THREE.BufferGeometry(),n=(SEG+1)*RAD,ix=[];g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*3),3));g.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(n*3),3));for(let i=0;i<SEG;i++)for(let k=0;k<RAD;k++){const a=i*RAD+k,b=i*RAD+(k+1)%RAD;ix.push(a,a+RAD,b,b,a+RAD,b+RAD)}g.setIndex(ix);me=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:c,roughness:.9}));me.userData.r=r}
  me.castShadow=true;me.receiveShadow=true;me.frustumCulled=false;scene.add(me);return me}
const P=new V(),T=new V(),N=new V(),O=new V(),UP=new V(0,1,0),mx=new THREE.Matrix4(),q=new THREE.Quaternion(),q2=new THREE.Quaternion(),one=new V(1,1,1),XA=new V(1,0,0),half=new THREE.Quaternion().setFromAxisAngle(XA,Math.PI/2);
function draw(me,a,b,len){const d=a.distanceTo(b),sag=Math.min(len*.48,Math.sqrt(Math.max(0,.375*Math.max(d,len*.15)*(len-d)))),at=(t,o)=>{o.copy(a).lerp(b,t);o.y=Math.max(Math.min(.035,a.y,b.y),o.y-4*sag*t*(1-t));return o};me.visible=true;
  if(me.isInstancedMesh){const n=Math.max(2,Math.min(240,Math.round(Math.max(len,d)/.062)));for(let i=0;i<n;i++){const t=(i+.5)/n;at(t,P);at(Math.min(1,t+.01),T).sub(at(Math.max(0,t-.01),O)).normalize();q.setFromUnitVectors(XA,T);if(i%2)q.multiply(half);me.setMatrixAt(i,mx.compose(P,q,one))}me.count=n;me.instanceMatrix.needsUpdate=true;return}
  const ps=me.geometry.attributes.position,ns=me.geometry.attributes.normal,r=me.userData.r;for(let i=0;i<=SEG;i++){const t=i/SEG;at(t,P);at(Math.min(1,t+.02),T).sub(at(Math.max(0,t-.02),O)).normalize();N.crossVectors(T,Math.abs(T.y)>.95?XA:UP).normalize();O.crossVectors(N,T);for(let k=0;k<RAD;k++){const w=k/RAD*6.2832,c=Math.cos(w),s=Math.sin(w),x=N.x*c+O.x*s,y=N.y*c+O.y*s,z=N.z*c+O.z*s,j=i*RAD+k;ps.setXYZ(j,P.x+x*r,P.y+y*r,P.z+z*r);ns.setXYZ(j,x,y,z)}}ps.needsUpdate=ns.needsUpdate=true}
export function sync(){for(const r of ropes){if(!r.sig||[r.a,r.b].some(e=>!e.w&&!(e.part&&alive(e))))continue;const A=r.a.part?.asm,C=r.b.part?.asm;draw(r.mesh??=newMesh(r.id),spot(r.a,B.drawnPose),spot(r.b,B.drawnPose),A===C&&A?0:r.len)}
  const id=B.held.bp?.parts[0].id;if(pending.end&&(id!==pending.id||!alive(pending.end))){pending.end=null}
  if(pending.end){if(pending.mesh?.userData.id!==id){drop();pending.mesh=newMesh(id);pending.mesh.userData.id=id}draw(pending.mesh,spot(pending.end,B.drawnPose),B.held.mesh.position,0)}else drop()}
function drop(){if(pending.mesh){scene.remove(pending.mesh);pending.mesh.geometry.dispose();pending.mesh=null}}
