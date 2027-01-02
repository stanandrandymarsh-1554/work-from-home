import {makeAdapt} from './adapt.js';
import './style.css';
import * as THREE from 'three';
import {initMaterials,makeSky,uniforms,manager,M} from './gfx.js';
import {initPhysics,world,RAPIER} from './physics.js';
import {buildWorld,interact,piles,computer,updateDoors} from './world.js';
import {interior} from './interior.js';
import {buildNature,initFx,updateFx,updateNature,chopTree,burst,trees,treeHooks,TREE_COL} from './nature.js';
import {PARTS,partMesh,nameOf} from './parts.js';
import * as B from './build.js';import * as R from './ropes.js';import {carMesh} from './cars.js';
import {P,EYE,initPlayer,moveFree,placeCamera,doSwing,teleport,freeSpot} from './player.js';
import {npcs,cars,moveCars,buildPeople,updatePeople,deliver,vanBusy,treeFelled,warn} from './people.js';
import {S,save,on,emit,earn,salary,bagAdd,bagTake,mail,hadSave} from './state.js';
import * as U from './ui.js';
import {record,undo,canUndo,setClock} from './undo.js';
import {openComputer,work} from './computer.js';
import {minimap,openMap} from './map.js';
import {startAudio,sfx,engine,rocketNoise,radioTick} from './audio.js';
import {SCRAP,inScrap,HOME} from './layout.js';
const V=THREE.Vector3,cv=document.getElementById('c'),Qs=new URLSearchParams(location.search);
const q=Qs.get('q')||S.opts.q||(U.isTouch?'medium':'high');
const QUAL={low:{dpr:1,grass:9000,grassSize:20,leaves:1600,sh:1024,range:24},medium:{dpr:1.75,grass:30000,grassSize:27,leaves:4200,sh:2048,range:30},high:{dpr:2,grass:78000,grassSize:42,leaves:7000,sh:4096,range:40,post:1}}[q];
const renderer=new THREE.WebGLRenderer({canvas:cv,antialias:!QUAL.post,powerPreference:'high-performance'});
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(70,1,.05,420);scene.add(camera);
let dpr=Math.min(devicePixelRatio||1,QUAL.dpr),composer=null;
const startEl=U.$('<div id="start"><h1>Work from home</h1><p>One easy job. One big garden. A scrapyard at the end of the road. Build whatever you want.</p><div class="load"><i></i></div></div>');
manager.onProgress=(u,a,b)=>{const i=startEl.querySelector('.load i');if(i)i.style.width=a/b*90+'%'};
const texReady=new Promise(r=>{manager.onLoad=r;setTimeout(r,20000)});

const sun=new THREE.DirectionalLight('#ffe3bd',4.1);sun.castShadow=true;sun.shadow.mapSize.set(QUAL.sh,QUAL.sh);const sr=QUAL.range;Object.assign(sun.shadow.camera,{left:-sr,right:sr,top:sr,bottom:-sr,near:1,far:150});sun.shadow.bias=-.0004;sun.shadow.normalBias=.035;sun.shadow.radius=2.5;scene.add(sun,sun.target);
const lx=new V(),ly=new V(),lc=new V();{const m=new THREE.Matrix4().lookAt(uniforms.uSun.value,new V(),new V(0,1,0));lx.setFromMatrixColumn(m,0);ly.setFromMatrixColumn(m,1)}
function sunFollow(){camera.getWorldDirection(lc);lc.y=0;lc.normalize().multiplyScalar(sr*.55).add(camera.position);const t=sr*2/QUAL.sh,a=lc.dot(lx),b=lc.dot(ly);lc.addScaledVector(lx,Math.round(a/t)*t-a).addScaledVector(ly,Math.round(b/t)*t-b);sun.target.position.copy(lc);sun.position.copy(lc).addScaledVector(uniforms.uSun.value,75)}
// iPhone home-screen apps opened sideways are told the screen is shorter than it is (WebKit bug 336512). Draw over the full screen anyway.
let W=1,H=1,seenW=0,seenH=0,dirty=true,short=false,tall=false;const iosApp=navigator.standalone===true;
function measure(){const w=innerWidth,h=innerHeight;if(w===seenW&&h===seenH)return;seenW=w;seenH=h;const a=Math.min(screen.width,screen.height),b=Math.max(screen.width,screen.height),was=[W,H,tall].join();W=w;H=h;short=false;
  // Upright, iOS cuts pinned elements off at the short height but still paints ordinary page content below it. Once the page is that tall it reports the full height,
  // so this must depend only on which way up the phone is, never on the reported height: otherwise it switches itself on and off for ever.
  tall=iosApp&&h>w&&Math.abs(w-a)<2;if(tall)H=b;else if(iosApp&&w>h&&Math.abs(w-b)<2&&a-h>1&&a-h<=110){H=a;short=true}
  const r=document.documentElement;r.classList.toggle('tall',tall);r.style.setProperty('--fh',H+'px');
  if([W,H,tall].join()===was)return;dirty=true;emit('layout');if(short&&started)barTip()}
addEventListener('scroll',()=>{if(scrollX||scrollY)scrollTo(0,0)});
let tipped=false;function barTip(){if(!tipped&&W>H){tipped=true;U.toast('Bar at the bottom? Turn your phone upright, then back.')}}
// Resizing wipes the canvas, so it only ever happens right before a frame is drawn (see frame()).
function resize(){dirty=false;renderer.setPixelRatio(dpr);renderer.setSize(W,H,false);cv.style.width=W+'px';cv.style.height=H+'px';document.documentElement.style.setProperty('--cy',H/2+'px');camera.aspect=W/H;camera.fov=W>H?68:80;camera.updateProjectionMatrix();if(composer){composer.setPixelRatio(dpr);composer.setSize(W,H)}}
// Trade resolution for frame rate, but not if it does not help (Low Power Mode caps the frame rate whatever we draw).
const top=()=>Math.min(devicePixelRatio||1,QUAL.dpr),sharp=makeAdapt({get:()=>dpr,set:v=>{dpr=v;dirty=true},max:top,floor:()=>Math.min(top(),Math.max(.75,top()*.7))});
function adapt(raw){if(!started||Qs.has('fix'))return;if(document.hidden)return sharp.pause();sharp.step(raw)}
for(const e of['visibilitychange','blur','focus','pageshow','resize'])(e==='visibilitychange'?document:window).addEventListener(e,()=>sharp.pause());

// ---------- input
const keys={},inp={x:[0,0,0,0,0],mx:0,mz:0,run:false,jump:false,jumpHeld:false},hold={primary:0};let started=false,stick=null,look=null;
const locked=()=>document.pointerLockElement===cv;
const turn=(dx,dy,k)=>{const s=S.opts.sens*k;P.yaw-=dx*s;P.pitch=Math.max(-1.5,Math.min(1.5,P.pitch-dy*s))};
const ADJK={KeyR:'adj:up',KeyF:'adj:down',ArrowLeft:'adj:left',ArrowRight:'adj:right',ArrowUp:'adj:away',ArrowDown:'adj:near',KeyQ:'adj:turnl',KeyE:'adj:turnr',KeyT:'adj:tipa',KeyG:'adj:tipn',KeyZ:'adj:rolll',KeyC:'adj:rollr',KeyX:'step',KeyN:'unadjust',KeyJ:'joint',Enter:'primary'};let rep=null,adjStep=1,noTake=0;
addEventListener('keydown',e=>{if(!started)return;if(e.code==='Escape'||e.code==='Tab'&&U.sheetOpen()){if(U.sheetOpen()){U.closeSheet();e.preventDefault()}return}if(U.sheetOpen()||ctlOpen&&B.drive.seat&&e.code==='Tab')return;if(['Space','Tab','ArrowUp','ArrowDown'].includes(e.code))e.preventDefault();if(e.repeat)return;if((e.ctrlKey||e.metaKey)&&e.code==='KeyZ'){e.preventDefault();return act('undo',true)}
  if(B.drive.seat){if(e.code==='KeyC')return act('controls',true);if(/^Digit[1-4]$/.test(e.code)){keys[e.code]=1;return}}
  if(B.held.adj){const a=ADJK[e.code];if(a){e.preventDefault();return act(a,true)}}keys[e.code]=1;
  const m={KeyE:'interact',KeyR:e.shiftKey?'rotfine':'rotate',KeyT:'tip',KeyG:'drop',KeyQ:'throw',KeyX:'stash',KeyC:'cut',KeyF:'pin',KeyV:'whole',KeyP:'paint',KeyB:'bag',Tab:'bag',KeyM:'map',KeyO:'menu',KeyN:'adjust',KeyJ:'joint',KeyL:'free',KeyU:'untie',KeyZ:'undo'}[e.code];if(m)act(m,true);else if(/^Digit[1-7]$/.test(e.code))act('slot',+e.code[5]-1)});
addEventListener('keyup',e=>{keys[e.code]=0;if(ADJK[e.code]===rep?.id)rep=null});addEventListener('blur',()=>{for(const k in keys)keys[k]=0;hold.primary=0});
cv.addEventListener('pointerdown',e=>{if(!started)return;if(e.pointerType==='mouse'){if(ctlOpen&&B.drive.seat){look={id:e.pointerId,x:e.clientX,y:e.clientY,moved:9};cv.setPointerCapture(e.pointerId);return}if(!locked()&&!look){try{const r=cv.requestPointerLock?.();r?.catch?.(()=>{noLock=true})}catch(_){noLock=true}if(noLock){look={id:e.pointerId,x:e.clientX,y:e.clientY,moved:0}}else return}if(locked()){if(e.button===0)act('primary',true);if(e.button===2)act(B.held.adj?'unadjust':'drop',true)}return}
  if(e.clientX<innerWidth*.45&&!stick&&!B.drive.seat){const el=U.$('<div id="stick"><i></i></div>');el.style.left=e.clientX+'px';el.style.top=e.clientY+'px';stick={id:e.pointerId,x:e.clientX,y:e.clientY,el}}else if(!look)look={id:e.pointerId,x:e.clientX,y:e.clientY,moved:0};cv.setPointerCapture(e.pointerId)});
let noLock=false;document.addEventListener('pointerlockerror',()=>{noLock=true});
addEventListener('pointermove',e=>{if(e.pointerType==='mouse'&&locked()){if(!U.sheetOpen())turn(e.movementX,e.movementY,.0021);return}
  if(stick?.id===e.pointerId){let dx=e.clientX-stick.x,dy=e.clientY-stick.y;const l=Math.hypot(dx,dy),m=54;if(l>m){dx*=m/l;dy*=m/l}stick.el.firstChild.style.transform=`translate(${dx}px,${dy}px)`;inp.sx=dx/m;inp.sz=-dy/m;inp.srun=l>m*1.25}
  else if(look?.id===e.pointerId){const dx=e.clientX-look.x,dy=e.clientY-look.y;look.moved+=Math.abs(dx)+Math.abs(dy);look.x=e.clientX;look.y=e.clientY;turn(dx,dy,e.pointerType==='mouse'?.004:.0052)}});
const up=e=>{if(e.pointerType==='mouse'&&locked()){hold.primary=0;return}if(stick?.id===e.pointerId){stick.el.remove();stick=null;inp.sx=inp.sz=0;inp.srun=false}if(look?.id===e.pointerId){if(look.moved<5&&noLock&&e.pointerType==='mouse'){act('primary',true);act('primary',false)}look=null}};
addEventListener('pointerup',up);addEventListener('pointercancel',up);cv.addEventListener('contextmenu',e=>e.preventDefault());for(const n of['gesturestart','dblclick'])document.addEventListener(n,e=>e.preventDefault(),{passive:false});
cv.addEventListener('wheel',e=>{e.preventDefault();if(B.held.adj)act(e.deltaY<0?'adj:up':'adj:down',true),rep=null;else if(B.held.bp)B.held.yaw+=Math.sign(e.deltaY)*Math.PI/12},{passive:false});
U.hooks(()=>{document.exitPointerLock?.();for(const k in keys)keys[k]=0},()=>{if(started&&!U.isTouch&&!noLock)try{cv.requestPointerLock()?.catch?.(()=>{})}catch(e){}});

// ---------- what you are looking at
let plan=null,extra=[],ctl=[],ctlOpen=false,ctlT=0;const ctlPick=new Set();
// the controls panel. Everything here acts on whatever is picked in its picture.
function setControl([what,a,b]){const seat=B.drive.seat,l=ctl.filter(c=>ctlPick.has(c.p)&&B.asms.has(c.p.asm)),flash=c=>{const w=B.partPose(c.p).p;burst(w.x,w.y,w.z,12,'#7be086',1,.06)};ctlT=0;sfx('click');
  if(what==='sv'){for(const c of l)if(c.p.sv)B.setServo(c.p,a,+b);return}
  if(what==='bind'){const w=l.filter(c=>c.kind!=='engine');if(a==='reset'){for(const c of w)B.unbind(c,seat);return U.toast('Back to the normal buttons')}
    const mv=U.moves(w)[b],on=w.every((c,j)=>U.bound(c,a)===mv.v[j]),was=seat.nosteer;w.forEach((c,j)=>{if(U.bound(c,a)!==(on?0:mv.v[j]))B.bind(c,a,on?0:mv.v[j],seat)});if(seat.nosteer&&!was)U.toast('Car steering is off, so left and right only do what you pick');return}
  if(a==='none'){ctlPick.clear();return}if(a==='many'){ctlPick.many=!ctlPick.many;if(!ctlPick.many)ctlPick.clear();return}
  if(a==='all'){ctlPick.clear();ctlPick.many=true;for(const c of ctl)if(c.kind==='wheel'){ctlPick.add(c.p);flash(c)}return}
  if(a==='steer'){seat.nosteer=b==='1';return}if(a==='free'){for(const c of l)if(c.kind!=='engine'&&!!c.free!==(b==='1'))setFree(c.p,b==='1');return}
  if(a==='run'){for(const c of l)if(c.kind==='engine'){c.p.on=b==='1';c.p.asm.body.wakeUp()}return}
  const c=ctl[+a];if(!c)return;const had=ctlPick.has(c.p);if(!ctlPick.many)ctlPick.clear();had?ctlPick.delete(c.p):(ctlPick.add(c.p),flash(c))}
function setFree(p,v){if(B.driven(p))B.setFree(p,v);else p.free=v;const w=B.partPose(p).p;p.asm.body.wakeUp();burst(w.x,w.y,w.z,10,v?'#e8eceb':'#7be086',.9,.05);sfx('click')}
// ropes: point at one thing, then at another
function tieHere(){const id=B.held.bp.parts[0].id,h=B.held.hit,t=PARTS[id].tie,name=PARTS[id].name.toLowerCase();if(!h||h.part?.asm.contents)return U.toast('Point at something close to tie it to');const e=R.endAt(h),a=R.pending.end;
  if(!a){R.pending.id=id;R.pending.end=e;sfx('click');return U.toast(`Now point at where the other end of the ${name} goes`)}
  const d=R.endSpot(a).distanceTo(h.p);if(!a.part&&!e.part)return U.toast('One end has to be on something you can move');if(d<.1)return U.toast('That is the same spot');if(d>t.max)return U.toast(`Too far. It reaches ${t.max} metres`);
  R.pending.end=null;B.letGo();R.tie(id,a,e);sfx('fix');S.fixed=(S.fixed||0)+1;burst(h.p.x,h.p.y,h.p.z,5,'#e8c98f',.5,.03)}
let focus=null,chopCd=0,rummage=null;const dir=new V(),right=new V(),tmp=new V();
const inCone=(p,r,c)=>{tmp.copy(p).sub(camera.position);const d=tmp.length();return d<r&&(d<.5||tmp.dot(dir)/d>c)};
function findFocus(){
  if(B.drive.seat)return{t:'drive'};
  const h=B.cast(camera.position,dir,3.4,P.col);const hd=h?h.t:9;
  for(const n of npcs)if(!n.hidden&&inCone(tmp.set(n.x,n.y+1.3,n.z).clone(),2.8,.93))return{t:'npc',n};
  if(h?.part)return{t:'part',p:h.part,h};
  if(h){const t=trees.find(t=>t.col.handle===h.col.handle);if(t&&h.t<2.6&&t.g>.75)return{t:'tree',tree:t,h}}
  if(inCone(computer.pos,2.3,.9))return{t:'pc'};
  for(const i of interact)if(inCone(i.pos,i.r,.84))return{t:'int',i};
  for(const p of piles)if(inCone(p.pos,p.s+2.2,.8)&&hd<9)return{t:'pile',p};
  return null}
const cutOk=p=>!!PARTS[p.id].cut&&!p.asm.contents;
const root=p=>B.rootOf(p.asm);let join=null,joinT=0;
const DISC={servo:['Turns with the servo','set its buttons from the driver seat'],piston:['Moves with the piston','set its buttons from the driver seat'],spring:['On the spring','it gives under weight'],shock:['On the shock absorber','it gives under weight'],turntable:['On the turntable','it turns freely'],joint:['On the ball joint','it swings every way']};
function joinText(){const j=join;if(!j)return['',''];if(j.tie){const e=R.pending.end,h=B.held.hit;return e?[h?`Other end, ${R.endSpot(e).distanceTo(h.p).toFixed(1)} m`:'Point at where the other end goes','']:['Point at something to tie it to','']}if(j.blocked)return['No room here','it would end up inside something'];const n=j.on?nameOf(j.on,j.dim):'';return j.servo?DISC[j.servo]:j.cog?['Geared to: '+n,'their shafts meet']:j.gear?['On the gearbox shaft','turns when the gears turn']:j.drives?['Motor drives: '+nameOf(j.drives),'spins when the engine runs']:j.mode==='motor'?['On the motor shaft','spins when the engine runs']:j.mode==='spin'?['Turns freely on: '+n,j.lift?'lifts it off the ground to fit':'']:j.mode==='solid'?[(j.fuse?'Fuses with: ':j.spins?'Spins with: ':'Fixed to: ')+n,j.fuse?'they become one piece':j.lift?'lifts it off the ground to fit':'']:j.mode==='pin'&&j.air?['Pinned in mid-air','touching nothing']:j.mode==='loose'&&B.held.snap&&B.held.hit?.part?['Not attached','it will drop when you let go']:['','']}
function options(){ // [id,label,key,main]
  if(U.sheetOpen()||B.held.adj)return[];if(B.drive.seat){const l=[['interact','Get out','E'],['controls',ctlOpen?'Close':'Controls','C']];if(ctl.some(c=>c.kind==='rocket'&&!c.free))l.push(['boost','Boost','Shift']);if(ctl.some(c=>c.kind==='prop'&&!c.free))l.push(['lift','Lift','Space']);if(!U.isTouch){const x=B.extras(B.drive.seat);if(x.length)l.push(['','Your buttons',x.join(' ')])}return l}
  if(B.held.bp&&PARTS[B.held.bp.parts[0].id].tie)return[['primary',R.pending.end?'Tie other end':'Tie here','Click',1],['stash','To bag','X']];
  if(B.held.bp){const s=B.held.snap,w=PARTS[B.held.bp.parts[0].id].wheel&&B.held.bp.parts.length===1,part=B.held.hit?.part;return[['primary',s?(w&&(!part||join?.mode==='loose')?'Put down':'Fix here'):'Let go','Click',1],['adjust','Adjust','N'],...(join?.can?[['joint',/spin|motor/.test(join.mode)?'Make solid':'Make it turn','J']]:[]),['rotate','Turn','R'],['tip','Tip over','T'],['drop','Drop loose','G'],['stash','To bag','X'],['throw','Throw','Q'],...(PARTS[B.held.bp.parts[0].id].cut&&B.held.bp.parts.length===1?[['cut','Cut','C']]:[])]}
  const j=['jump','Jump','Space'],f=focus;if(!f)return U.isTouch?[j]:[];
  if(f.t==='npc')return[['interact','Say hi','E',1],j];if(f.t==='pc')return[['interact','Sit down','E',1]];if(f.t==='int')return[['interact',f.i.label(),'E',1],j];
  if(f.t==='pile')return f.p.ready>now?[j]:[['interact','Rummage','E',1],j];if(f.t==='tree')return[['primary','Chop','Click',1],j];
  if(f.t==='part'){const p=f.p,d=PARTS[p.id],a=root(p);if(p.asm.contents)return[['interact','Open','E',1],j];const l=[];if(d.seat)l.push(['interact','Sit','E',1],['primary','Take','Click']);else{l.push(['primary','Take','Click',1]);if(d.gear)l.push(['interact','Swap direction','E']);if(d.toggle||d.rocket||d.prop)l.push(['interact',d.engine?(p.on?'Stop engine':'Start engine'):p.on?'Switch off':'Switch on','E'])}
    if(R.on(p).length)l.push(['untie','Untie','U']);l.push(['adjust','Adjust','N']);{const o=B.driven(p);if(o)l.push(['free',PARTS[o.id].servo?(B.isFree(o)?'Connect ':'Let ')+(PARTS[o.id].lin?'piston':'servo')+(B.isFree(o)?'':' loose'):B.isFree(o)?(B.steers(o)?'Connect steering':'Connect drive'):(B.steers(o)?'Swivel freely':'Spin freely'),'L'])}if(B.count(a)>1)l.push(['whole','Carry whole','V']);l.push(['pin',a.pinned?'Unpin':'Pin down','F']);if(cutOk(p))l.push(['cut',PARTS[p.id].cut===3?'Saw planks':'Cut in half','C']);l.push(['paint','Paint','P'],j);return l}
  return[j]}
function title(){const f=focus;if(U.sheetOpen())return['',''];if(B.held.bp)return joinText();if(!f||f.t==='drive')return['',''];
  if(f.t==='npc')return[f.n.name,'neighbour'];if(f.t==='pc')return['Your computer','work, parts, mail'];if(f.t==='int')return[f.i.label(),''];if(f.t==='pile')return['Scrap heap',f.p.ready>now?'picked clean for now':'who knows what is in there'];
  if(f.t==='tree')return[f.tree.lot.player?'Your tree':`${f.tree.lot.name}'s tree`,f.tree.lot.player?'yours to chop':'will be noticed'];
  if(f.t==='part'){const a=root(f.p),n=B.count(a);return[f.p.asm.contents?'Delivery':nameOf(f.p.id,f.p.dim),(n>1?n+' parts, ':'')+(a.pinned?'pinned down':'loose')]}return['','']}
const pocket=r=>{bagAdd(r);U.toast(nameOf(r.id,r.dim)+' to bag')};
const UNDO=new Set(['primary','drop','throw','stash','cut','slot','whole','pin','adjust','untie']);
function act(id,down){
  if(id==='undo'){if(down===false||U.sheetOpen())return;if(B.drive.seat)return U.toast('Get out first');rep=null;const r=undo();if(!r)return U.toast('Nothing to undo');if(r.adj&&r.adj.p.distanceTo(P.pos)<7){B.held.adj={...r.adj,from:false};B.held.snap=true}sfx('pick');U.toast('Undone');noTake=now+.4;return}
  if(id.startsWith('adj:')){if(down===false){if(rep?.id===id)rep=null}else if(B.held.adj){const r=B.nudge(id.slice(4),adjStep,right);rep={id,t:.38};if(r==='edge')rep.t=.5;sfx('click')}return}
  if(id==='controls'){if(down===false||!B.drive.seat)return;ctlOpen=!ctlOpen;ctlT=0;sfx('click');if(!U.isTouch){if(ctlOpen)document.exitPointerLock?.();else if(!noLock)try{cv.requestPointerLock()?.catch?.(()=>{})}catch(e){}}return}
  if(/^(ctl|bind|sv):/.test(id)){if(down!==false&&B.drive.seat)setControl(id.split(':'));return}
  if(id==='step'){adjStep=(adjStep+1)%3;sfx('click');return}
  if(id==='unadjust'){if(!B.held.adj)return;rep=null;if(B.held.adj.from){undo();U.toast('Put back')}else B.stopAdjust();noTake=now+.4;return}
  if(down!==false&&UNDO.has(id)&&!U.sheetOpen()&&!B.drive.seat){const p=focus?.t==='part'?focus.p:null;if(!p?.asm.contents&&(B.held.bp||p||id==='slot')){const f=()=>doAct(id,down);if(p)f.asm=root(p);record(B.held.bp?B.held.p:p?p.asm.pos:P.pos,f);return}}
  doAct(id,down)}
function doAct(id,down){
  if(id==='jump'){inp.jumpTap=down;inp.jumpBtn=down;return}if(id==='boost'){inp.boost=down;return}if(id==='lift'){inp.lift=down;return}if(id==='primary'){hold.primary=down===true}
  if(down===false)return;
  if(id==='map')return openMap();if(id==='bag')return U.showBag(act);if(id==='menu')return U.showMenu({q,save:doSave,home(){getOut();teleport(-2,1.2,31)}});
  if(U.sheetOpen())return;const H=B.held,f=focus;
  if(id==='slot'){if(B.drive.seat)return;const r=S.bag[down===true?0:down];if(!r)return;if(H.bp)stash();const i=S.bag.indexOf(r);const t=bagTake(i<0?0:i);if(t){B.holdPart(t);sfx('pick')}return}
  if(H.bp){
    if(PARTS[H.bp.parts[0].id].tie&&id!=='stash'){if(id==='primary')tieHere();return}
    if(id==='joint'){if(join?.can){H.flip=!H.flip;joinT=0;sfx('click')}return}
    if(id==='adjust'){B.adjustHeld();sfx('click');return}
    if(H.adj&&id!=='primary'&&id!=='stash')return;
    if(H.blocked&&/^(primary|drop|throw)$/.test(id)||H.lift&&/^(drop|throw)$/.test(id))return U.toast('No room here. Move it clear first');
    if(H.fuse?.size&&/^(drop|throw)$/.test(id))return U.toast('It is inside something. Fix it here or move it clear');
    if(id==='primary'){const wasAdj=H.adj,on=B.cast(P.pos,{x:0,y:-1,z:0},1.1,P.col)?.part,r=B.place(true);if(B.place.lift&&on&&B.rootOf(on.asm)===B.place.root)P.pos.y+=B.place.lift;sfx(r!=='loose'?'fix':'drop');noTake=now+.5;if(r==='air')U.toast('Not touching anything, so it is pinned in mid-air');if(r==='loose'&&wasAdj)U.toast('A wheel needs something to go on');if(r==='motor'&&!join?.gear)U.toast('On the motor shaft. Start the engine to spin it.','good');if(r==='servo'&&/servo|piston/.test(join?.servo))U.toast(`On the ${join.servo}. Sit in the seat to move it.`,'good');if(r!=='loose'){S.fixed=(S.fixed||0)+1;burst(H.p.x,H.p.y,H.p.z,5,'#e8c98f',.5,.03)}hold.primary=0}
    if(id==='drop'){B.place(false);sfx('drop')}if(id==='throw'){const v=dir.clone().multiplyScalar(9);v.y+=2;B.place(false,v);sfx('drop')}
    if(id==='rotate')H.yaw+=Math.PI/4;if(id==='rotfine')H.yaw+=Math.PI/12;if(id==='tip'){H.pose=(H.pose+1)%4;sfx('click')}
    if(id==='stash')stash();if(id==='cut'){const c=B.cutRecord(H.bp.parts[0]);if(c){sfx('saw');burst(H.p.x,H.p.y,H.p.z,14,'#dcb888',.6,.03);B.letGo();c.slice(1).forEach(r=>bagAdd(r));B.holdPart(c[0]);U.toast('Cut. The rest is in your bag.')}else U.toast('That is as short as it goes')}
    return}
  if(!f)return;
  if(f.t==='drive'){if(id==='interact')getOut();return}
  if(id==='interact'){if(f.t==='npc')f.n.greet();if(f.t==='pc'){work.active=Math.max(work.active,60);S.seen.pc=1;openComputer(order)}if(f.t==='int'){f.i.act();sfx('door')}if(f.t==='pile'&&!(f.p.ready>now)&&!rummage)rummage={p:f.p,t:1.1}}
  if(f.t!=='part')return;const p=f.p,d=PARTS[p.id];if(!B.asms.has(p.asm))return;
  if(p.asm.contents){if(id==='interact'||id==='primary')openBox(p.asm);return}
  if(id==='untie'){const r=R.untie(p);if(r){bagAdd({id:r});sfx('pick');U.toast(PARTS[r].name+' to bag')}return}
  if(id==='adjust'){B.adjustPart(p);sfx('pick');return}
  if(id==='primary'){if(now<noTake)return;B.holdPart(B.take(p));sfx('pick');hold.primary=0}
  if(id==='interact'){if(d.seat){B.drive.seat=p;P.yaw=0;P.pitch=0;const a=p.asm;if(a.pinned&&a.wheels.some(w=>w.parts.some(x=>PARTS[x.id].wheel))){a.parts.forEach(x=>x.pinned=false);a.fix()}P.col.setEnabled(false);sfx('door');S.seen.drive=1;ctlT=0;{const n=B.setupServos(p);if(n)U.toast('Your servos and pistons are on buttons 1 to 4. Change that in Controls.','good')}if(stick){stick.el.remove();stick=null}inp.sx=inp.sz=0}
    else if(d.gear){p.on=!p.on;B.touch(p);p.asm.body.wakeUp();sfx('click');U.toast('It turns the other way now')}
    else if(d.toggle||d.rocket||d.prop){p.on=!p.on;if(p.light)p.light.intensity=p.on?6:0;p.asm.body.wakeUp();sfx('click')}}
  if(id==='free'){const o=B.driven(p);if(o){const v=!B.isFree(o);setFree(o,v);U.toast(PARTS[o.id].servo?(v?'It is loose and moves freely.':'It holds again.'):v?'Disconnected. It spins freely.':'Connected to the seat again.')}}
  if(id==='whole'){B.hold(B.takeAll(p.asm));sfx('pick')}
  if(id==='pin'){U.toast(B.togglePin(p)?'Pinned down':'Unpinned');sfx('fix')}
  if(id==='paint'){if(S.upgrades.paint)U.showPaint(c=>{if(B.asms.has(p.asm)){const f=()=>B.recolor(p,c);f.asm=root(p);record(p.asm.pos,f);sfx('click')}});else U.toast('Buy the paint set on PartsBay first (Extras)')}
  if(id==='cut'&&cutOk(p)){const w=B.partPose(p).p,c=B.cutRecord(p);if(!c)return U.toast('That is as short as it goes');const r=B.take(p),l=B.cutRecord(r);sfx('saw');burst(w.x,w.y,w.z,18,'#dcb888',.8,.035);l.forEach(pocket)}
}
function stash(){const b=B.held.bp;for(const r of B.flat(b))bagAdd(r);B.letGo();sfx('pick')}
function getOut(){const s=B.drive.seat;if(!s)return;const w=B.partPose(s),r=new V(1,0,0).applyQuaternion(w.q);B.drive.seat=null;const a=new THREE.Euler().setFromQuaternion(w.q,'YXZ').y;P.yaw+=a;P.pitch=0;{const s=freeSpot(w.p,r);teleport(s.x,s.y,s.z)}P.col.setEnabled(true);engine(false,0);rocketNoise(false)}
// ---------- deliveries
function order(cart){S.orders.push(Object.entries(cart));S.seen.order=1;doSave()}
let vanWait=4;
function dropBox(items){const a=B.spawn('box',7+Math.random()*2,.8,7.6+Math.random()*3);a.contents=items;U.toast('Delivery in your driveway','good')}
function openBox(a){for(const[id,n]of a.contents)bagAdd({id},n);const p=a.pos;burst(p.x,p.y+.3,p.z,22,['#c9a97c','#b99468','#efe9da'],1,.07);S.orders.splice(S.orders.indexOf(a.contents),1);a.contents=null;S.seen.opened=1;sfx('pick');U.toast('Everything is in your bag','good');doSave()}
// ---------- scrapyard stock
const LOOSE=['plank','plank','plank','pallet','pallet','beam','board','sheet','sheet','pipe','pipe','girder','barrel','barrel','wheel','wheel','castor','block','block','brick','tub','fridge','trolley','toilet','cone','door','seat','tube','tyre','tyre','hay','crate','crate','chair','ladder','sandbag','lintel','tank'];
const HEAP=[...LOOSE,'wheel','castor','engine','servo','lamp','radio','gnome','balloon','flag','glass','prop','rocket','seat','wheel','castor','slab','spring','spring','shock','rope','rope','chain','bungee','bracket','bracket','plate','dowel','anvil','sign','flamingo','headlight','turntable','joint','bevel','diff','piston','bigwheel'];
const pick=a=>a[Math.floor(Math.random()*a.length)];
function restock(n,far){for(let i=0;i<n;i++){let x,z,k=0;do{x=SCRAP.x0+3+Math.random()*34;z=SCRAP.z0+3+Math.random()*28}while(k++<12&&(piles.some(p=>Math.hypot(p.pos.x-x,p.pos.z-z)<p.s+1.4)||(x>90&&x<98.5&&z<20)||x<70&&z>25||far&&Math.hypot(P.pos.x-x,P.pos.z-z)<14));
  const id=pick(LOOSE);B.spawn(id,x,.75,z,{scrap:true,q:new THREE.Quaternion().setFromAxisAngle(new V(0,1,0),Math.random()*6.28)})}}
const stockLeft=()=>[...B.asms].filter(a=>a.scrap&&inScrap(a.group.position.x,a.group.position.z)).length;
// ---------- saving
function doSave(){S.builds=B.saveBuilds(a=>a.contents||(a.scrap&&inScrap(a.group.position.x,a.group.position.z)));if(B.held.bp)S.builds.push({v:2,bp:B.held.bp,p:[P.pos.x,1.2,P.pos.z],q:[0,0,0,1]});S.ropes=R.save();if(!B.drive.seat)S.pos=[P.pos.x,P.pos.y,P.pos.z,P.yaw];save()}
addEventListener('visibilitychange',()=>{if(document.hidden&&started)doSave()});addEventListener('pagehide',()=>started&&doSave());
// ---------- goals
function goalText(){if(!S.seen.pc)return'Go into your house and use the computer in the office.';if(S.tasks<3)return`Do some "work" on the computer (${S.tasks}/3).`;if(!S.seen.order)return'Order some parts on PartsBay.';if(!S.seen.opened)return S.orders.length?'Wait for the van, then open the box in your driveway.':'Order some parts on PartsBay.';if((S.fixed||0)<5)return`Build something. Fix 5 parts together (${S.fixed||0}/5).`;if(!S.seen.scrap)return'Walk east to the scrapyard. Everything there is free.';if(!S.seen.drive)return'Put wheels, an engine and a seat on something, then sit in it.';return''}
// ---------- icons
function iconMaker(){const sc=new THREE.Scene();sc.environment=scene.environment;sc.environmentIntensity=.9;const l=new THREE.DirectionalLight('#fff',3);l.position.set(-2,4,3);sc.add(l,new THREE.HemisphereLight('#fff','#ccc',scene.environment?.5:1.4));const c=new THREE.PerspectiveCamera(24,1,.1,50),S1=144,rt=new THREE.WebGLRenderTarget(S1,S1,{samples:4,colorSpace:THREE.SRGBColorSpace}),buf=new Uint8Array(S1*S1*4),can=document.createElement('canvas');can.width=can.height=S1;const x=can.getContext('2d');
  return(id,dim,color)=>{const m=partMesh(id,dim,color);sc.add(m);const b=new THREE.Box3().setFromObject(m),s=b.getBoundingSphere(new THREE.Sphere());const z=b.getSize(new THREE.Vector3()),r=s.radius/Math.sin(.2)*(z.y>1.8*Math.max(z.x,z.z)?1.02:.86);c.position.set(s.center.x+r*.5,s.center.y+r*.42,s.center.z+r*.76);c.lookAt(s.center);const tm=renderer.toneMapping,cc=new THREE.Color();renderer.getClearColor(cc);const ca=renderer.getClearAlpha();renderer.setClearColor(0,0);renderer.setRenderTarget(rt);renderer.clear();renderer.render(sc,c);renderer.readRenderTargetPixels(rt,0,0,S1,S1,buf);renderer.setRenderTarget(null);renderer.setClearColor(cc,ca);sc.remove(m);
    const im=x.createImageData(S1,S1),g=v=>{v=v/255;v=v*1.15;v=v/(1+v*.25);return Math.min(255,255*(v<=.0031308?v*12.92:1.055*Math.pow(v,1/2.4)-.055))};for(let y=0;y<S1;y++)for(let i=0;i<S1;i++){const a=((S1-1-y)*S1+i)*4,o=(y*S1+i)*4;for(let k=0;k<3;k++)im.data[o+k]=rt.texture.colorSpace===THREE.SRGBColorSpace?Math.min(255,buf[a+k]*1.05):g(buf[a+k]);im.data[o+3]=buf[a+3]}x.putImageData(im,0,0);return can.toDataURL()}}
// ---------- main loop
let blend=1,idling=0,now=0,last=0,saveT=15,stockT=20,exhaust=0,hudEl,tick=0;
// Physics always advances in steps of exactly the same size, whatever the frame rate, and drawing blends between the last two.
// Steps of changing size make the solver over-correct joints and contacts: a 21 ms frame used to run 20 ms and then 1 ms, which threw whole builds about.
const STEP=1/120;let owed=0;
function advance(dt){owed=Math.min(owed+dt,STEP*9);const n=Math.floor(owed/STEP+1e-6);for(let i=0;i<n;i++){B.markAll();P.was.copy(P.pos);moveCars(1/(n-i));step(STEP)}owed=Math.max(0,owed-n*STEP);return owed/STEP}
function step(dt){
  world.timestep=dt;B.machines(dt,(p,d)=>{if((exhaust+=dt)>.02){exhaust=0;tmp.copy(d).normalize();burst(p.x-tmp.x*.5,p.y-tmp.y*.5,p.z-tmp.z*.5,2,['#ffb43c','#ff7a2c','#ddd'],.5,.13,.5)}});
  R.before(dt);if(!B.drive.seat)moveFree(dt,inp);B.stepWorld();inp.jump=false}
function frame(ts){
  requestAnimationFrame(frame);const raw=Math.min(.1,(ts-last)/1000||.016);last=ts;let dt=raw;now+=dt;uniforms.uTime.value=now;
  const paused=U.sheetOpen();
  if(started){
    const kx=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0),kz=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0);let x=kx+(inp.sx||0)+(B.drive.seat&&inp.px||0),z=kz+(inp.sz||0)+(B.drive.seat&&inp.pz||0);const l=Math.hypot(x,z);if(B.drive.seat){x=Math.max(-1,Math.min(1,x));z=Math.max(-1,Math.min(1,z))}else if(l>1){x/=l;z/=l}if(paused)x=z=0;inp.mx=x;inp.mz=z;inp.run=!!(keys.ShiftLeft||inp.srun);inp.jumpHeld=!!(keys.Space||inp.jumpBtn);inp.jump=!paused&&!!(inp.jump||keys.Space||inp.jumpTap);inp.jumpTap=false;
    const D=B.drive;if(D.seat&&!B.asms.has(D.seat.asm))D.seat=null;D.f=D.seat?z:0;D.s=D.seat?x:0;D.boost=!!(keys.ShiftLeft||inp.boost);D.up=!!(keys.Space||inp.lift);for(let i=1;i<5;i++)D.x[i]=D.seat&&!paused&&(keys['Digit'+i]||inp.x[i])?1:0;
    blend=advance(dt);
    if(D.seat){const w=B.partPose(D.seat);P.pos.copy(w.p);const v=D.seat.asm.body.linvel(),sp=Math.hypot(v.x,v.z);engine(D.seat.asm.parts.some(p=>PARTS[p.id].engine),Math.min(1.4,sp/9+Math.abs(D.f)*.3));if(new V(0,1,0).applyQuaternion(w.q).y<-.2&&sp<1&&(tick%60===0))U.toast('Upside down. Get out and flip it.')}
    let roc=false,rad=0;for(const a of B.asms)for(const p of a.parts){const d=PARTS[p.id];if(d.rocket&&p.run)roc=true;if(d.radio&&p.on)rad=Math.max(rad,1-a.group.position.distanceTo(camera.position)/22)}rocketNoise(roc);if(!D.seat){let e=0;for(const a of B.asms)for(const p of a.parts)if(PARTS[p.id].engine&&p.on&&a.group.position.distanceTo(camera.position)<14)e=1;if(e||idling)engine(!!e,.22);idling=e}radioTick(rad);
    updatePeople(dt,P.pos);
    // deliveries
    if(S.orders.length&&!vanBusy()){const waiting=S.orders.find(o=>![...B.asms].some(a=>a.contents===o));if(waiting&&(vanWait-=dt)<0){vanWait=4;deliver(()=>dropBox(waiting))}}
    // pay: always something, double when your status is green
    work.active-=dt;const ok=!!S.upgrades.jiggler||work.active>0;S.money+=salary()*(ok?2:1)*dt/60;S.played+=dt;
    if((stockT-=dt)<0){stockT=25;if(stockLeft()<26)restock(2,true)}if((saveT-=dt)<0){saveT=12;doSave()}
    if(!S.seen.scrap&&inScrap(P.pos.x,P.pos.z))S.seen.scrap=1;
    if(rummage){rummage.t-=dt;if(Math.random()<dt*9){burst(rummage.p.pos.x,1,rummage.p.pos.z,3,['#8a6a4e','#777'],1.2,.07);sfx('step',1)}if(rummage.t<=0){const id=pick(HEAP);rummage.p.ready=now+18;rummage=null;bagAdd({id});sfx('pick');U.toast('Found: '+PARTS[id].name,'good')}}
    if(rep&&B.held.adj&&(rep.t-=dt)<0){if(B.nudge(rep.id.slice(4),adjStep,right)==='edge')rep.t=.35;else rep.t=/up|down|left$|right$|away|near/.test(rep.id)?.08:.2}
    U.driving(!!D.seat,(x,z)=>{inp.px=x;inp.pz=z});if(D.seat){if((ctlT-=dt)<0){ctlT=.3;ctl=B.controls(D.seat);extra=B.extras(D.seat);if(ctlOpen)plan=B.plan(D.seat)}for(const p of ctlPick)if(!ctl.some(c=>c.p===p))ctlPick.delete(p);U.controls(ctlOpen&&!paused?ctl:null,act,ctlPick,D.seat,ctlOpen?plan:null);U.extras(extra,(i,v)=>inp.x[i]=v)}else{ctl=[];ctlPick.clear();ctlPick.many=false;U.controls(null);U.extras([],(i,v)=>inp.x[i]=v)}
    B.setNow(now);U.undoable(canUndo()&&!B.drive.seat);document.body.classList.toggle('noroom',!!B.held.adj&&B.blocked());U.adjust(!!B.held.adj&&!paused,act,adjStep,B.held.adj?.from?'Put back':'Back to hand',join?.can?(/spin|motor/.test(join.mode)?'Make solid':'Make it turn'):'');if(chopCd>0)chopCd-=dt;if(hold.primary&&focus?.t==='tree'&&!B.held.bp&&chopCd<=0&&!paused){chopCd=.55;doSwing();const t=focus.tree;setTimeout(()=>{if(t.state==='falling')return;sfx('chop');if(chopTree(t,camera.position)==='fell'){S.trees++;treeFelled(t)}else if(t.hp===4)warn(t)},150)}
    U.status(ok);if(++tick%6===0){U.goal(goalText());const c=hudEl.cash.querySelector('b'),v='$'+Math.floor(S.money).toLocaleString('en-US');if(c.textContent!==v)c.textContent=v}
  }else updatePeople(dt,P.pos);
  updateDoors(dt);updateNature(dt);updateFx(dt);B.syncAll(dt,blend);R.sync();
  if(started)placeCamera(camera,dt,!!B.held.bp,blend);else{const a=now*.02;camera.position.set(-7.6+Math.sin(a)*.6,2,43.6);camera.lookAt(3.5+Math.sin(a)*2,1.5,33)}
  camera.updateMatrixWorld();camera.getWorldDirection(dir);right.setFromMatrixColumn(camera.matrixWorld,0);uniforms.uCam.value.copy(camera.position);
  if(started){B.aim(camera.position,dir,right,dt,P.col);focus=findFocus();if(!B.held.bp)join=null;else if(now>=joinT||!join){joinT=now+.12;join=B.preview()}const t=title();U.prompts(t[0],t[1],options(),act);
    U.bubbles(npcs.filter(n=>n.say&&!n.hidden&&camera.position.distanceTo(n.root.position)<26),n=>{tmp.set(n.x,n.y+2.0,n.z).project(camera);return tmp.z>1?null:[(tmp.x*.5+.5)*W,(-tmp.y*.5+.5)*H]});minimap(hudEl.mini.firstChild,dt)}
  sunFollow();measure();adapt(raw);if(dirty)resize();if(composer)composer.render(dt);else renderer.render(scene,camera);
}
async function boot(){
  measure();resize();initMaterials(renderer.capabilities.getMaxAnisotropy());makeSky(renderer,scene);await initPhysics();const mask=buildWorld(scene);buildNature(scene,mask,QUAL);initFx(scene);B.initBuild(scene);R.initRopes(scene,id=>{bagAdd({id});U.toast(PARTS[id].name+' came off, back in your bag')});buildPeople(scene);initPlayer(camera);world.step();
  treeHooks.thud=()=>sfx('crash');treeHooks.down=(t,d)=>{for(let k=0;k<3;k++)B.spawn('log',t.x+d[0]*(1.6+k*2.1),.5,t.z+d[1]*(1.6+k*2.1),{q:new THREE.Quaternion().setFromAxisAngle(new V(0,1,0),Math.atan2(-d[1],d[0]))})};
  if(S.builds){B.loadBuilds(S.builds);R.load(S.ropes)}else{const y=(id,x,h,z,r=0)=>B.spawn(id,x,h,z,{q:new THREE.Quaternion().setFromAxisAngle(new V(0,1,0),r)});for(let i=0;i<5;i++)y('plank',7,.3+i*.07,37+(i%2)*.23,.06*i);y('pallet',4,.35,38,.1);y('pallet',4.05,.52,38.03,.16);y('box',9.6,.5,41,.4);y('block',4.6,.4,42.6);y('block',5.2,.4,42.4,.5);y('barrel',9.7,.7,36.3);y('wheel',3.6,.4,41.2);y('wheel',3.7,.65,41.25);y('gnome',-9.4,.35,33.5,.8);mail('Synergex HR','Welcome aboard','We are thrilled to have you.\n\nYou will be paid whether or not you do anything. If your status is green you will be paid double. We cannot explain this and ask that you do not bring it up.\n\nSynergex HR')}
  restock(34);if(S.pos&&hadSave){teleport(S.pos[0],Math.max(.95,S.pos[1])+.1,S.pos[2]);P.yaw=S.pos[3]}else{teleport(-4.5,1,43);P.yaw=-.5}
  hudEl=U.initHud(act);U.setIconFn(iconMaker());for(const k of Object.keys(hudEl))hudEl[k].classList?.add('hide');document.getElementById('stickhome')?.classList.add('hide');
  if(QUAL.post){try{const[{EffectComposer},{N8AOPass},{OutputPass},{UnrealBloomPass},{SMAAPass}]=await Promise.all([import('three/addons/postprocessing/EffectComposer.js'),import('n8ao'),import('three/addons/postprocessing/OutputPass.js'),import('three/addons/postprocessing/UnrealBloomPass.js'),import('three/addons/postprocessing/SMAAPass.js')]);
    const rt=new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType});const c=new EffectComposer(renderer,rt),ao=new N8AOPass(scene,camera,W,H);Object.assign(ao.configuration,{aoRadius:1.6,distanceFalloff:1,intensity:3.2,gammaCorrection:false});ao.setQualityMode('Medium');ao.configuration.halfRes=true;c.addPass(ao);c.addPass(new UnrealBloomPass(new THREE.Vector2(256,256),.12,.6,1.1));c.addPass(new OutputPass());c.addPass(new SMAAPass());composer=c;dirty=true}catch(e){console.warn('post-processing off',e)}}
  await texReady;for(const s of S.bag)U.icon(s.id,s.dim,s.color);if(S.bag.length)emit('bag');
  startEl.querySelector('.load').remove();const b=U.$(`<button class="go">${hadSave?'Carry on':'Clock in'}</button>`,startEl);U.$(`<small>${U.isTouch?'Left thumb walks, right thumb looks. Push the stick further to run.':'WASD to walk, mouse to look, click to take and fix. Shift runs.'}</small>`,startEl);
  b.onclick=()=>{startAudio();startEl.remove();started=true;if(short)barTip();for(const k of Object.keys(hudEl))hudEl[k].classList?.remove('hide');document.getElementById('stickhome')?.classList.remove('hide');if(!U.isTouch)try{cv.requestPointerLock()?.catch?.(()=>{noLock=true})}catch(e){noLock=true}};
  setClock(()=>now);cv.addEventListener('webglcontextlost',()=>started&&doSave());requestAnimationFrame(frame);window.game={R,carMesh,cars,updatePeople,advance,moveFree,getOut,tris:()=>interior.tris,S,B,P,npcs,act,trees,world,piles,THREE,camera,scene,renderer,keys,hold,inp,get focus(){return focus},teleport,order,treeFelled,chopTree,setRes(d){dpr=d;dirty=true},get adj(){return B.held.adj},get size(){return[W,H,short]}};document.body.dataset.ready=1;
}
boot().catch(e=>{console.error(e);const l=startEl.querySelector('.load');if(l)l.outerHTML='<p>The game could not start. It needs a browser with WebGL 2. Try updating, or reload the page.</p>'});
if('serviceWorker'in navigator&&import.meta.env.PROD&&location.protocol==='https:'&&!window.__SINGLE__)addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));
