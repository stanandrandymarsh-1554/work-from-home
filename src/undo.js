// Undo: before each building action remember every assembly; to undo, put back only what that action (or its fallout) changed.
import * as THREE from 'three';
import * as B from './build.js';
import * as R from './ropes.js';
import {S,bagAdd,bagTake,emit} from './state.js';
import {keyOf,PARTS} from './parts.js';
const stack=[],V=THREE.Vector3;let t0=()=>0;
export const setClock=f=>t0=f;export const canUndo=()=>stack.length>0;
const bag=()=>new Map(S.bag.map(b=>[keyOf(b.id,b.dim,b.color),{...b}]));
const cp=o=>o&&JSON.parse(JSON.stringify(o));
const heldNow=()=>B.held.bp?{bp:cp(B.held.bp),yaw:B.held.yaw,pose:B.held.pose,adj:B.held.adj?{p:B.held.adj.p.clone(),q:B.held.adj.q.clone(),f:B.held.adj.f.clone()}:null}:null;
const flies=a=>a.parts.some(p=>PARTS[p.id].lift||p.run);
export function record(at,fn){ // run fn; if it changed anything, it becomes one undo step
  const rec={at:at.clone(),t:t0(),fixed:S.fixed||0,held:heldNow(),ropes:R.save(),list:new Map()};const v0=R.version();
  for(const a of B.asms)if(!a.host)rec.list.set(a.uid,{rev:a.rev,bp:null,a,p:a.pos,q:a.quat,scrap:a.scrap,own:a.own});
  const near=[...rec.list.values()].filter(s=>s.p.distanceTo(at)<9||s.a===fn.asm);for(const s of near)s.bp=cp(B.capture(s.a));
  for(const s of rec.list.values())delete s.a;
  const r0=B.revision(),b0=bag(),h0=B.held.bp;fn();R.refresh();const b1=bag();rec.bag=[];
  for(const k of new Set([...b0.keys(),...b1.keys()])){const d=(b0.get(k)?.n||0)-(b1.get(k)?.n||0);if(d)rec.bag.push([b0.get(k)||b1.get(k),d])}
  if(B.revision()!==r0||R.version()!==v0||rec.bag.length||B.held.bp!==h0){stack.push(rec);if(stack.length>40)stack.shift();return true}}
export function undo(){
  const r=stack.pop();if(!r)return false;B.letGo();
  const live=new Map([...B.asms].filter(a=>!a.host).map(a=>[a.uid,a])),boxes=new Map();
  for(const[id,a]of live){const s=r.list.get(id);if(!s){if(!a.spawned)B.removeAsm(a);continue}
    const moved=s.bp&&a.pos.distanceTo(s.p)+a.quat.angleTo(s.q)*.3>.03&&s.p.distanceTo(r.at)<6&&!(a.driven>r.t)&&!flies(a);
    if(a.rev!==s.rev||moved){if(!s.bp){r.list.delete(id);continue}boxes.set(id,a.contents);B.removeAsm(a)}else r.list.delete(id)}
  for(const[id,s]of r.list){if(!s.bp)continue;const a=B.build(s.bp,s.p,s.q);a.uid=id;a.rev=s.rev;a.scrap=s.scrap;a.spawned=s.own;a.contents=boxes.get(id)||null}
  for(const[b,d]of r.bag){if(d>0)bagAdd(b,d);else{const k=keyOf(b.id,b.dim,b.color);for(let i=0;i<-d;i++){const j=S.bag.findIndex(x=>keyOf(x.id,x.dim,x.color)===k);if(j<0)break;bagTake(j)}}}
  S.fixed=r.fixed;if(r.held){B.hold(r.held.bp);B.held.yaw=r.held.yaw;B.held.pose=r.held.pose}R.load(r.ropes);return r.held||true}
