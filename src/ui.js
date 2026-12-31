import {S,on,emit,salary,RANKS,save,wipe} from './state.js';
import {PARTS,nameOf,keyOf,CATS} from './parts.js';
import {sfx,setVol} from './audio.js';
export const $=(h,p=ui)=>{const t=document.createElement('template');t.innerHTML=h.trim();const e=t.content.firstChild;p.appendChild(e);return e};
const ui=document.getElementById('ui');const el={};let active=()=>false;
export const isTouch=matchMedia('(pointer:coarse)').matches||/[?&]touch/.test(location.search);
const icons=new Map();let iconFn=()=>'';export const setIconFn=f=>iconFn=f;
export const icon=(id,dim,color)=>{const k=keyOf(id,dim,color);if(!icons.has(k)){const u=iconFn(id,dim,color);if(!u)return'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';icons.set(k,u)}return icons.get(k)};
let sheet=null,onOpen=()=>{},onClose=()=>{};export const sheetOpen=()=>!!sheet;
export function openSheet(html,cls=''){closeSheet(true);sheet=$(`<div class="sheet">${`<div class="win ${cls}" role="dialog">${html}</div>`}</div>`);sheet.addEventListener('click',e=>{if(e.target===sheet||e.target.closest('.x'))closeSheet()});onOpen();return sheet}
export function closeSheet(q){if(sheet){sheet.remove();sheet=null;if(!q)onClose()}}
export const hooks=(o,c)=>{onOpen=o;onClose=c};
export function initHud(act){
  if(isTouch)document.body.classList.add('touch');
  el.dot=$('<div id="dot"></div>');el.cash=$('<div id="cash"><b></b><span><i></i><q style="quotes:none"></q></span></div>');el.goal=$('<div id="goal"></div>');
  el.mini=$('<button id="mini" aria-label="Open map"><canvas width="264" height="264"></canvas></button>');el.mini.onclick=()=>act('map');
  el.tools=$('<div id="tools"></div>');el.bag=$('<button class="chip">Bag</button>',el.tools);el.undo=$('<button class="chip" disabled>Undo</button>',el.tools);el.undo.onclick=()=>act('undo');el.menu=$('<button class="chip">Menu</button>',el.tools);el.bag.onclick=()=>act('bag');el.menu.onclick=()=>act('menu');
  el.hint=$('<div id="hint"></div>');el.keys=$('<div id="keys"></div>');el.bar=$('<div id="bar"></div>');el.toasts=$('<div id="toasts" aria-live="polite"></div>');
  if(isTouch){$('<div id="stickhome"></div>');el.pad=$('<div id="pad"></div>')}
  on('layout',()=>{lastK='';bar(act)});on('money',cash);on('bag',()=>bar(act));on('toast',toast);on('mail',()=>{sfx('mail');toast('New mail on your computer')});cash();bar(act);return el}
function cash(){el.cash.querySelector('b').textContent='$'+Math.floor(S.money).toLocaleString('en-US')}
export function status(ok,next){const t=ok?`Available · $${salary()*2}/min`:`Away · $${salary()}/min`;const q=el.cash.querySelector('q');if(q.textContent!==t){q.textContent=t;el.cash.querySelector('i').className=ok?'ok':''}}
function bar(act){const n=isTouch?(innerWidth>innerHeight?(innerWidth>820?5:3):6):7;el.bar.innerHTML='';for(let i=0;i<Math.min(n,S.bag.length);i++){const b=S.bag[i];const s=$(`<button class="slot ${b?'':'empty'}" ${b?`aria-label="${nameOf(b.id,b.dim)}"`:'tabindex="-1"'}>${b?`<img alt="" src="${icon(b.id,b.dim,b.color)}"><b>${b.n}</b>`:''}<u>${i+1}</u></button>`,el.bar);s.onclick=()=>b&&act('slot',i)}}
export function toast(t,c=''){const l=el.toasts;while(l.children.length>2)l.firstChild.remove();const e=$(`<div class="toast ${c}"></div>`,l);e.textContent=t;setTimeout(()=>e.remove(),3200)}
export const undoable=v=>{if(el.undo.disabled===v)el.undo.disabled=!v};
// fine adjustment panel
const ADJ=[['up','Up','R'],['away','Away','↑'],['down','Down','F'],['turnl','Turn left','Q'],['tipa','Tip away','T'],['turnr','Turn right','E'],['left','Left','←'],['near','Closer','↓'],['right','Right','→'],['rolll','Roll left','Z'],['tipn','Tip closer','G'],['rollr','Roll right','C']];
export function adjust(on,act,step,back,joint){
  if(!on){if(el.adj){el.adj.remove();el.adj=null;document.body.classList.remove('adjusting')}return}
  if(!el.adj){document.body.classList.add('adjusting');el.adj=$('<div id="adj"><div class="g"></div><div class="f"></div></div>');const g=el.adj.firstChild,f=el.adj.lastChild,key=k=>isTouch?'':`<kbd>${k}</kbd>`;
    const tap=(b,id,rep)=>{const st=e=>{e.preventDefault();b.setPointerCapture?.(e.pointerId);act(id,true)},en=e=>{e.preventDefault();if(rep)act(id,false)};b.addEventListener('pointerdown',st);b.addEventListener('pointerup',en);b.addEventListener('pointercancel',en)};
    ADJ.forEach(([id,l,k],i)=>tap($(`<button class="${i%6>2?'r':''}">${l}${key(k)}</button>`,g),'adj:'+id,1));
    el.stepB=$('<button></button>',f);tap(el.stepB,'step');el.jointB=$('<button></button>',f);tap(el.jointB,'joint');tap($(`<button>${back}${key('N')}</button>`,f),'unadjust');tap($(`<button class="main">Fix here${key(isTouch?'':'Click')}</button>`,f),'primary',1)}
  if(el.jointB.dataset.t!==joint){el.jointB.dataset.t=joint;el.jointB.innerHTML=joint+(isTouch||!joint?'':'<kbd>J</kbd>');el.jointB.classList.toggle('off',!joint)}
  const t=['Small steps','Medium steps','Big steps'][step];if(el.stepB.dataset.t!==t){el.stepB.dataset.t=t;el.stepB.innerHTML=t+(isTouch?'':'<kbd>X</kbd>')}}
// driver's seat: arrow buttons on touch, and the list of what the seat controls
let steer=null;const arrow=d=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5l8 12H4z" transform="rotate(${d} 12 12)"/></svg>`;
export function driving(on,set){if(document.body.classList.contains('driving')===on)return;document.body.classList.toggle('driving',on);lastK='';if(!isTouch)return;if(steer){steer.forEach(e=>e.remove());steer=null;set(0,0)}if(!on)return;
  const v={x:0,z:0},mk=(id,a,ax)=>{const e=$(`<div id="${id}" role="group"><button aria-label="${a[0][0]}">${arrow(a[0][1])}</button><button aria-label="${a[1][0]}">${arrow(a[1][1])}</button></div>`);let pid=null;
    const at=q=>{const r=e.getBoundingClientRect(),first=ax==='x'?q.clientX<r.left+r.width/2:q.clientY<r.top+r.height/2;v[ax]=(first?1:-1)*(ax==='x'?-1:1);e.children[0].classList.toggle('on',first);e.children[1].classList.toggle('on',!first);set(v.x,v.z)},off=q=>{if(q.pointerId!==pid)return;pid=null;v[ax]=0;for(const c of e.children)c.classList.remove('on');set(v.x,v.z)};
    e.addEventListener('pointerdown',q=>{q.preventDefault();if(pid!==null)return;pid=q.pointerId;e.setPointerCapture?.(pid);at(q)});e.addEventListener('pointermove',q=>{if(q.pointerId===pid)at(q)});e.addEventListener('pointerup',off);e.addEventListener('pointercancel',off);e.addEventListener('lostpointercapture',off);return e};
  steer=[mk('steer',[['Steer left',-90],['Steer right',90]],'x'),mk('pedals',[['Forward',0],['Reverse',180]],'z')]}
let ctlKey='';
// what an arrow does to one item: +1/-1 about its axis, 0 nothing. Unbound items show their normal behaviour.
export const bound=(c,k)=>c.keys?c.keys[k]||0:k==='u'?c.def||0:k==='d'?-c.def||0:0;
const thrust=c=>c.kind==='rocket'||c.kind==='prop';
export function bindOptions(l){const o=[{t:'Nothing',v:l.map(()=>0)}],add=(t,f,s)=>o.push({t,v:l.map(f),s});if(l.every(thrust))return add('Fires',()=>1),o;
  const T=(c,v)=>thrust(c)?1:v,r=l.filter(c=>c.roll),mix=r.length>1&&new Set(r.map(c=>c.roll)).size>1,say=v=>r.length&&!mix&&r.length===l.length?(r[0].roll===v?'rolls forward':'rolls back'):l.every(c=>c.kind==='swivel')?(v<0?'turns right':'turns left'):mix?'wheels oppose':'';
  if(mix&&r.length===l.length){add('Roll forward',c=>c.roll);add('Roll back',c=>-c.roll)}
  add('Clockwise',c=>T(c,-1),say(-1));add('Counter-clockwise',c=>T(c,1),say(1));return o}
export function controls(list,act,edit,seat){if(!list){if(el.ctl){el.ctl.remove();el.ctl=null;ctlKey=''}return}
  const st=c=>c.kind==='engine'?(c.p.on?['Always running',1]:['Runs with the arrows',0]):c.free?[/wheel|swivel|shaft/.test(c.kind)?'Free':'Disconnected',0]:[c.keys?'Your buttons':c.kind==='wheel'?'Driven':c.kind==='swivel'?'Steers':'Connected',1];
  const sel=edit?list.filter(c=>edit.has(c.p)):[],K=[['u','Up',0],['d','Down',180],['l','Left',-90],['r','Right',90]],opt=sel.length?bindOptions(sel):[],cell=k=>opt.find(o=>sel.every((c,j)=>o.v[j]===bound(c,k)))||{t:'Mixed'};
  const k=list.map(c=>c.name+st(c)[0]+(edit?.has(c.p)||'')).join()+!!edit+seat.nosteer+K.map(x=>sel.length?cell(x[0]).t+cell(x[0]).s:'').join();if(el.ctl&&k===ctlKey)return;ctlKey=k;
  el.ctl??=$('<div id="ctl"></div>');const top=el.ctl.scrollTop;el.ctl.innerHTML='';el.ctl.classList.toggle('edit',!!edit);const row=(h,on,id,c='')=>{const b=$(`<button class="${on?'on ':''}${c}" aria-pressed="${!!on}">${h}</button>`,el.ctl);b.onclick=()=>act(id,true)},key=t=>isTouch?'':`<kbd>${t}</kbd>`;
  if(!list.length){$('<p>Nothing to control yet. Add wheels, a rocket or a propeller.</p>',el.ctl);return}
  if(edit)$(`<p>${sel.length?'Tap an arrow to change what it does.':'Pick one or more, then set the arrows.'}</p>`,el.ctl);
  if(sel.length){for(const[x,n,d]of K){const o=cell(x);row(`${arrow(d)}<i><b>${o.t}</b>${o.s?`<span>${o.s}</span>`:''}</i>`,0,'bind:'+x,'ar');el.ctl.lastChild.setAttribute('aria-label',`${n}: ${o.t}`)}}
  list.forEach((c,i)=>{if(edit&&c.kind==='engine')return;const[t,on]=st(c);row(`<b>${i>8?'':key(i+1)}${c.name}</b><span>${edit?(edit.has(c.p)?'Picked':c.keys?'Your buttons':'Normal buttons'):t}</span>`,edit?edit.has(c.p):on,'ctl:'+i)});
  const w=list.filter(c=>c.kind==='wheel');
  if(edit){if(sel.some(c=>c.keys))row(`<b>${key('X')}Back to normal</b>`,0,'bind:reset','act');row(`<b>${key('B')}Done</b>`,0,'bind','act go2')}
  else{if(w.length>1)row(`<b>${w.some(c=>!c.free)?'Free all wheels':'Drive all wheels'}</b>`,0,'ctl:all','act');if(w.length)row(`<b>Car steering</b><span>${seat.nosteer?'Off':'On'}</span>`,!seat.nosteer,'ctl:steer');row(`<b>${key('B')}Change buttons</b>`,0,'bind','act go2')}
  el.ctl.scrollTop=top}
let lastK='';
export function prompts(title,sub,list,act){ // list: [id,label,key,main]
  const k=title+'|'+sub+'|'+list.map(a=>a[0]+a[1]).join();if(k===lastK)return;lastK=k;
  el.hint.innerHTML='';if(title){el.hint.append(title);if(sub)$(`<small></small>`,el.hint).textContent=sub}el.dot.classList.toggle('on',!!title);
  if(el.pad){el.pad.innerHTML='';const hasMain=list.some(a=>a[3]),wide=innerWidth>innerHeight;let c=0;const cells=(hasMain?[[2,0],[2,1],...(wide?[[3,0],[3,1]]:[]),[0,2],[1,2],[2,2],[3,2],[0,3],[1,3]]:[[0,0],[1,0],[2,0],[3,0]]);for(const[id,l,,main]of[...list].sort((a,b)=>(b[3]|0)-(a[3]|0))){const b=$(`<button class="${main?'main':''}"></button>`,el.pad);b.textContent=l;const[cx,cy]=main?[0,0]:cells[c++]||[3,3];b.style.setProperty('--x',cx);b.style.setProperty('--y',cy);const st=e=>{e.preventDefault();b.setPointerCapture?.(e.pointerId);act(id,true)},en=e=>{e.preventDefault();act(id,false)};b.addEventListener('pointerdown',st);b.addEventListener('pointerup',en);b.addEventListener('pointercancel',en)}}
  else el.keys.innerHTML=list.filter(a=>a[2]).map(a=>`<span><kbd>${a[2]}</kbd>${a[1]}</span>`).join('')}
export const goal=t=>{if(el.goal.textContent!==t){el.goal.textContent=t;el.goal.classList.toggle('hide',!t)}};
const bubs=new Map();
export function bubbles(list,proj){for(const[n,b]of bubs)if(!list.includes(n)){b.remove();bubs.delete(n)}for(const n of list){let b=bubs.get(n);if(!b){b=$('<div class="bub"><span></span><small></small></div>');b.lastChild.textContent=n.name;bubs.set(n,b)}if(b.firstChild.textContent!==n.say.t)b.firstChild.textContent=n.say.t;b.classList.toggle('mad',!!n.mad);const p=proj(n);b.style.display=p?'':'none';if(p)b.style.transform=`translate(${p[0]}px,${p[1]}px) translate(-50%,-100%)`}}
export function showBag(act){const s=openSheet(`<div class="top"><h2>Bag</h2><button class="x">Close</button></div><div class="body"><div class="grid"></div></div>`),g=s.querySelector('.grid');
  if(!S.bag.length)g.outerHTML='<p>Nothing in here yet. Order parts on the computer, or take what you like from the scrapyard at the east end of the road.</p>';
  else S.bag.forEach((b,i)=>{const e=$(`<button class="item"><img alt="" src="${icon(b.id,b.dim,b.color)}"><b>${nameOf(b.id,b.dim)}</b><em>${b.n}</em></button>`,g);e.onclick=()=>{closeSheet();act('slot',i)}})}
export const COLORS=['#c2372b','#e0762a','#e9b92f','#4f8f3f','#2d6a4f','#3b8ea5','#27548a','#5b3f7d','#d4739a','#f2efe6','#8c9296','#22262a'];
export function showPaint(cb){const s=openSheet('<div class="top"><h2>Paint it</h2><button class="x">Close</button></div><div class="body"><div class="sw"></div><p><button class="alt" style="width:100%">Strip paint</button></p></div>','fit');for(const c of COLORS)$(`<button style="background:${c}" aria-label="Paint ${c}"></button>`,s.querySelector('.sw')).onclick=()=>{closeSheet();cb(c)};s.querySelector('.alt').onclick=()=>{closeSheet();cb(null)}}
export function showMenu(o){const s=openSheet(`<div class="top"><h2>Menu</h2><button class="x">Back to it</button></div><div class="body set">
 <div><b>Graphics</b><div class="seg" id="q">${['low','medium','high'].map(q=>`<button data-q="${q}" class="${o.q===q?'on':''}">${q[0].toUpperCase()+q.slice(1)}</button>`).join('')}</div><small>Changing this reloads the game. Your save is kept.</small></div>
 <label>Look speed<input id="sens" type="range" min=".3" max="2.5" step=".05" value="${S.opts.sens}"></label><label>Volume<input id="vol" type="range" min="0" max="1" step=".05" value="${S.opts.vol}"></label>
 <button class="alt" id="stuck">Take me home</button><button class="alt" id="wipe">Start over</button></div>`,'fit');
 s.querySelector('#q').onclick=e=>{const q=e.target.dataset.q;if(q){S.opts.q=q;o.save();location.reload()}};s.querySelector('#sens').oninput=e=>S.opts.sens=+e.target.value;s.querySelector('#vol').oninput=e=>{S.opts.vol=+e.target.value;setVol(S.opts.vol)};s.querySelector('#stuck').onclick=()=>{closeSheet();o.home()};let sure=0;s.querySelector('#wipe').onclick=e=>{if(sure++)wipe();else e.target.textContent='Tap again to delete your save'}}
