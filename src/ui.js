import {S,on,emit,salary,RANKS,save,wipe} from './state.js';
import {PARTS,nameOf,keyOf,CATS} from './parts.js';
import {sfx,setVol} from './audio.js';
import {TORQUE} from './build.js';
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
    e.addEventListener('pointerdown',q=>{q.preventDefault();if(pid!==null&&e.hasPointerCapture?.(pid))return;pid=q.pointerId;e.setPointerCapture?.(pid);at(q)});e.addEventListener('pointermove',q=>{if(q.pointerId===pid)at(q)});e.addEventListener('pointerup',off);e.addEventListener('pointercancel',off);e.addEventListener('lostpointercapture',off);return e};
  steer=[mk('steer',[['Steer left',-90],['Steer right',90]],'x'),mk('pedals',[['Forward',0],['Reverse',180]],'z')]}
// The controls panel: a picture of the machine from above, and the settings of whatever is picked on it.
let ctlKey='',planKey='';const KEY=[['u','Up',0],['d','Down',180],['l','Left',-90],['r','Right',90],['1','Button 1'],['2','Button 2'],['3','Button 3'],['4','Button 4']];
// what a button does to one item: +1/-1 about its axis, 0 nothing. Untouched items show their normal behaviour.
export const bound=(c,k)=>c.keys?c.keys[k]||0:c.kind==='swivel'?(k==='l'?1:k==='r'?-1:0):k==='u'?c.def||0:k==='d'?-c.def||0:0;
const thrust=c=>c.kind==='rocket'||c.kind==='prop';
// the movements you can put on buttons, for everything picked at once: {t, s: small print, v: value per item}
export function moves(l){l=l.filter(c=>c.kind!=='engine');if(!l.length)return[];
  if(l.every(thrust))return[{t:l.every(c=>c.kind==='rocket')?'Fires':'Runs',s:l.every(c=>c.kind==='rocket')?'as well as Boost':l.every(c=>c.kind==='prop')?'as well as Lift':'',v:l.map(()=>1)}];
  if(l.every(c=>c.roll)){const same=new Set(l.map(c=>c.roll)).size===1,w=v=>same?(v<0?'clockwise':'counter-clockwise'):'';return[{t:'Rolls forward',s:w(l[0].roll),v:l.map(c=>c.roll),i:'f'},{t:'Rolls back',s:w(-l[0].roll),v:l.map(c=>-c.roll),i:'b'}]}
  if(l.every(c=>c.lin))return[{t:'Pushes out',v:l.map(()=>1),i:'f'},{t:'Pulls in',v:l.map(()=>-1),i:'b'}];
  if(l.every(c=>c.kind==='swivel'))return[{t:'Turns left',v:l.map(()=>1),i:'ccw'},{t:'Turns right',v:l.map(()=>-1),i:'cw'}];
  return[{t:'Clockwise',v:l.map(c=>thrust(c)?1:-1),i:'cw'},{t:'Counter-clockwise',v:l.map(()=>1),i:'ccw'}]}
const spinIcon={cw:'<path d="M5 12a7 7 0 1 1 2.5 5.4M5 7v5h5" transform="matrix(-1 0 0 1 24 0)"/>',ccw:'<path d="M5 12a7 7 0 1 1 2.5 5.4M5 7v5h5"/>',f:'<path d="M12 19V6M6.5 11.5 12 6l5.5 5.5"/>',b:'<path d="M12 5v13M6.5 12.5 12 18l5.5-5.5"/>'};
const MARK={wheel:'<rect x="11" y="6" width="10" height="20" rx="3.5"/>',flat:'<circle cx="16" cy="16" r="9.5"/><circle class="h" cx="16" cy="16" r="3"/>',swivel:'<circle cx="16" cy="16" r="9.5"/><rect class="h" x="13.5" y="8.5" width="5" height="15" rx="2"/>',shaft:'<rect x="5" y="13" width="22" height="6" rx="2"/>',servo:'<rect x="6" y="6" width="20" height="20" rx="4"/><circle class="h" cx="16" cy="16" r="6"/><path class="a" d="M16 16V9"/>',engine:'<path d="M7 11h4V8h10v3h4v11H7z"/>',rocket:'<path d="M16 5c4 4 5 8 5 12l3 6H8l3-6c0-4 1-8 5-12z"/>',prop:'<ellipse cx="9" cy="16" rx="6.5" ry="3"/><ellipse cx="23" cy="16" rx="6.5" ry="3"/><circle cx="16" cy="16" r="3"/>'};
const torqueText=i=>TORQUE[i]?`${TORQUE[i]} N·m<small>holds ${TORQUE[i]<100?(TORQUE[i]/9.81).toFixed(TORQUE[i]<20?1:0):Math.round(TORQUE[i]/9.81)} kg at 1 m</small>`:'No limit<small>full strength</small>';
const forceText=i=>TORQUE[i]?`${TORQUE[i]*10} N<small>lifts ${Math.round(TORQUE[i]*10/9.81)} kg</small>`:'No limit<small>full strength</small>';
const STATES={wheel:['Driven','Spins freely'],swivel:['Steers','Swings freely'],shaft:['Driven','Spins freely'],servo:['On','Loose'],rocket:['On','Off'],prop:['On','Off']};
export function controls(list,act,pick,seat,plan){if(!list){if(el.ctl){el.ctl.remove();el.ctl=null;ctlKey=planKey='';document.body.classList.remove('ctling')}return}
  const sel=list.filter(c=>pick.has(c.p)),M=moves(sel),eng=sel.filter(c=>c.kind==='engine'),movers=sel.filter(c=>c.kind!=='engine'),servos=sel.filter(c=>c.kind==='servo');
  if(!el.ctl){document.body.classList.add('ctling');el.ctl=$('<div id="ctl" role="group" aria-label="Controls"><div class="plan"><div class="pic"></div><div class="pk"></div></div><div class="card"></div></div>')}
  const go=(b,id)=>{b.dataset.id=id;b.onclick=()=>act(id,true);return b},focus=document.activeElement?.closest?.('#ctl')&&document.activeElement.dataset.id;let drew=false;
  // the picture
  const pic=el.ctl.querySelector('.pic'),pw=pic.clientWidth||150,ph=pic.clientHeight||190,mk=list.map(c=>c.name+c.kind+!!c.flat).join(),pk=pw+'x'+ph+mk+list.map(c=>!!c.free+!!c.keys+pick.has(c.p)+c.c.x.toFixed(1)+c.c.z.toFixed(1)).join()+plan.map(o=>o.pts.map(q=>q[0].toFixed(1)+q[1].toFixed(1)).join('')).join();
  if(!pic.firstChild||pic.dataset.k!==mk){pic.dataset.k=mk;drew=true;pic.innerHTML='<div></div>';for(const[i,c]of list.entries())go($(`<button class="mk" aria-label="${c.name}"><svg viewBox="0 0 32 32">${MARK[c.flat?'flat':c.kind]}</svg></button>`,pic),'ctl:'+i);pic.onclick=e=>{if(!e.target.closest('button'))act('ctl:none',true)};
    const t=el.ctl.querySelector('.pk');t.innerHTML='';if(list.filter(c=>c.kind==='wheel').length>1)go($('<button>All wheels</button>',t),'ctl:all');if(list.length>1)go($('<button>Pick several</button>',t),'ctl:many')}
  if(pk!==planKey){planKey=pk;const X=plan.flatMap(o=>o.pts.map(q=>q[0])),Z=plan.flatMap(o=>o.pts.map(q=>q[1])),x0=Math.min(...X),x1=Math.max(...X),z0=Math.min(...Z),z1=Math.max(...Z),k=Math.min((pw-34)/Math.max(x1-x0,.5),(ph-34)/Math.max(z1-z0,.5),110),at=(x,z)=>[pw/2+(x-(x0+x1)/2)*k,ph/2+(z-(z0+z1)/2)*k];
    pic.firstChild.innerHTML=`<svg width="${pw}" height="${ph}" aria-hidden="true">${plan.map(o=>`<polygon class="${o.seat?'me':''}" points="${o.pts.map(q=>at(...q).map(n=>n.toFixed(1)).join()).join(' ')}"/>`).join('')}${(([x,y])=>`<path class="fw" d="M${x} ${y-8}l6 11h-12z"/>`)(at(0,0))}</svg>`;
    const R=list.map(c=>{const[x,y]=at(c.c.x,c.c.z);return{c,x,y}}),D=Math.min(38,Math.sqrt(pw*ph/Math.max(1,list.length))*.8);
    for(let n=0;n<60;n++){for(let i=0;i<R.length;i++)for(let j=i+1;j<R.length;j++){const a=R[i],b=R[j];let dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);if(d>=D)continue;if(d<.5){dx=Math.cos(i*2.4+j);dy=Math.sin(i*2.4+j);d=1}const m=(D-d)/2/d;a.x-=dx*m;a.y-=dy*m;b.x+=dx*m;b.y+=dy*m}for(const r of R){r.x=Math.max(19,Math.min(pw-19,r.x));r.y=Math.max(19,Math.min(ph-19,r.y))}}
    for(const{c,x,y}of R){const b=pic.children[1+list.indexOf(c)],on=pick.has(c.p);b.classList.toggle('free',!!c.free);b.classList.toggle('own',!!c.keys&&c.kind!=='servo');b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);b.style.left=x.toFixed(1)+'px';b.style.top=y.toFixed(1)+'px'}}
  {const b=el.ctl.querySelector('[data-id="ctl:many"]');if(b&&b.classList.contains('on')!==!!pick.many||b&&!b.hasAttribute('aria-pressed')){b.classList.toggle('on',!!pick.many);b.setAttribute('aria-pressed',!!pick.many)}}
  // the card
  const lit=(m,k)=>movers.length&&movers.every((c,j)=>m.v[j]&&bound(c,k)===m.v[j]),some=(m,k)=>movers.some((c,j)=>m.v[j]&&bound(c,k)===m.v[j]);
  const ck=list.length+'|'+sel.map(c=>c.name+c.kind+!!c.free+!!c.p.on+!!c.keys+JSON.stringify({...c.p.sv,torque:0})).join()+!!seat.nosteer+M.map(m=>m.t+m.s+KEY.map(k=>lit(m,k[0])?2:some(m,k[0])?1:0).join('')).join();
  if(ck!==ctlKey){ctlKey=ck;drew=true;const E=el.ctl.querySelector('.card'),top=E.scrollTop;E.innerHTML='';
    const seg=(label,opts,cur,id,to=E)=>{const r=$(`<div class="rw" role="group" aria-label="${label}">${label?`<span>${label}</span>`:''}<div class="sg"></div></div>`,to);opts.forEach((t,i)=>go($(`<button class="${cur===i?'on':''}" aria-pressed="${cur===i}">${t}</button>`,r.lastChild),id+i));return r},all=(l,f)=>{const v=f(l[0]);return l.every(c=>f(c)===v)?v:-1};
    if(!list.length)$('<p>Nothing to control yet. Add wheels, a servo, a piston, a rocket or a propeller.</p>',E);
    else if(!sel.length){$('<h3>Tap a part in the picture</h3>',E);$('<p>Then choose which buttons move it.</p>',E);if(list.some(c=>/wheel|swivel|engine/.test(c.kind)))seg('Car steering',['On','Off'],seat.nosteer?1:0,'ctl:steer:')}
    else{const kinds=new Set(sel.map(c=>c.kind)),h=$('<div class="hd"><h3></h3></div>',E);h.firstChild.textContent=sel.length===1?sel[0].name:sel.length+(kinds.size===1&&/wheel|servo|rocket/.test(sel[0].kind)?` ${sel.every(c=>c.lin)?'piston':sel[0].kind}s`:' parts');
      if(movers.length)seg('',kinds.size===1?STATES[sel[0].kind]:['On','Off'],all(movers,c=>c.free?1:0),'ctl:free:',h);
      if(eng.length)seg(movers.length?'Engine runs':'Runs',['With the arrows','All the time'],all(eng,c=>c.p.on?1:0),'ctl:run:');
      if(movers.length&&!movers.every(c=>c.free))for(const[n,m]of M.entries()){const r=$(`<div class="mv"><div class="tt">${m.i?`<svg viewBox="0 0 24 24" aria-hidden="true">${spinIcon[m.i]}</svg>`:''}<b>${m.t}</b>${m.s?`<span>${m.s}</span>`:''}</div><div class="ch"></div></div>`,E);
        for(const[k,name,d]of KEY){const on=lit(m,k);go($(`<button class="${on?'on':some(m,k)?'half':''}" aria-pressed="${!!on}" aria-label="${m.t}: ${name}">${d===undefined?k:arrow(d)}</button>`,r.lastChild),`bind:${k}:${n}`)}}
      if(servos.length&&servos.length===sel.length&&!movers.every(c=>c.free)){const q=$('<div class="st"></div>',E);seg('When you let go',['Stays','Goes back'],all(servos,c=>c.p.sv.back),'sv:back:',q);const lin=servos.every(c=>c.lin);if(lin||!servos.some(c=>c.lin))seg(lin?'Reaches':'Turns up to',lin?['15 cm','30 cm','45 cm']:['45°','90°','180°','No limit'],all(servos,c=>c.p.sv.reach),'sv:reach:',q);seg('Speed',['Slow','Medium','Fast'],all(servos,c=>c.p.sv.speed),'sv:speed:',q);
        const r=$(`<label class="tq"><span>${servos.every(c=>c.lin)?'Force':'Torque'}</span><input type="range" min="0" max="${TORQUE.length-1}" step="1" aria-label="Strength"><b></b></label>`,E);r.children[1].oninput=e=>act('sv:torque:'+e.target.value,true)}
      if(movers.some(c=>c.keys&&c.kind!=='servo'))go($('<button class="rs">Back to normal buttons</button>',E),'bind:reset')}
    E.scrollTop=top}
  const tq=el.ctl.querySelector('.tq');if(tq){const v=servos[0].p.sv.torque,t=servos.some(c=>c.p.sv.torque!==v)?'Mixed':servos.every(c=>c.lin)?forceText(v):torqueText(v);if(tq.children[1].value!==String(v))tq.children[1].value=v;if(tq.lastChild.innerHTML!==t){tq.lastChild.innerHTML=t;tq.children[1].setAttribute('aria-valuetext',t.replace(/<[^>]*>/g,' '))}}
  if(drew&&focus)el.ctl.querySelector(`[data-id="${focus}"]`)?.focus()}
// the extra buttons, 1 to 4: only the ones something uses
export function extras(l,set){const k=l.join('');if((el.xs?.dataset.k||'')===k)return;el.xs?.remove();el.xs=null;for(let i=1;i<5;i++)set(i,0);if(!k||!isTouch)return;
  el.xs=$(`<div id="xs" data-k="${k}"></div>`);for(const n of l){const b=$(`<button aria-label="Button ${n}">${n}</button>`,el.xs),v=on=>e=>{e.preventDefault();if(on)b.setPointerCapture?.(e.pointerId);b.classList.toggle('on',on);set(+n,on?1:0)};b.addEventListener('pointerdown',v(true));for(const t of['pointerup','pointercancel','lostpointercapture'])b.addEventListener(t,v(false))}}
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
