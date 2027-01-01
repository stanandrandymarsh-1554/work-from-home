// The home office: PartsBay, the job, mail.
import {S,emit,earn,spend,save,salary,RANKS,mail} from './state.js';
import {PARTS,CATS} from './parts.js';
import {openSheet,closeSheet,$,icon,toast} from './ui.js';
import {sfx} from './audio.js';
export const work={active:0};let tab='shop',cat='Timber',cart={};
const UP={jiggler:{name:'Mouse jiggler',price:180,desc:'Keeps your status green for ever. HR does not know about these.'},paint:{name:'Paint set',price:30,desc:'Unlocks painting for any part you look at.'}};
const rnd=n=>Math.floor(Math.random()*n);
export function openComputer(order){
  const s=openSheet(`<div class="top"><h2 id="ttl"></h2><button data-t="shop">PartsBay</button><button data-t="work">Work</button><button data-t="mail">Mail</button><button class="x">Get up</button></div><div id="view" style="display:contents"></div>`),v=s.querySelector('#view');
  s.querySelector('.top').addEventListener('click',e=>{const t=e.target.dataset.t;if(t){tab=t;sfx('click');draw()}});
  const draw=()=>{s.querySelectorAll('[data-t]').forEach(b=>{b.classList.toggle('on',b.dataset.t===tab);if(b.dataset.t==='mail'){const n=S.mail.filter(m=>m.new).length;b.textContent=n?`Mail (${n})`:'Mail'}});s.querySelector('#ttl').textContent='$'+Math.floor(S.money).toLocaleString('en-US');v.innerHTML='';({shop,work:job,mail:inbox})[tab]()};
  function shop(){const c=$('<div class="cats"></div>',v);for(const k of[...CATS,'Extras']){const b=$(`<button class="${k===cat?'on':''}">${k}</button>`,c);b.onclick=()=>{cat=k;sfx('click');draw()}}
    const g=$('<div class="grid"></div>',$('<div class="body"></div>',v)),foot=$('<div class="foot"><p></p><button class="alt">Clear</button><button class="go">Order</button></div>',v);
    const total=()=>Object.entries(cart).reduce((a,[k,n])=>a+PARTS[k].price*n,0),upd=()=>{const t=total(),n=Object.values(cart).reduce((a,b)=>a+b,0);foot.querySelector('p').textContent=n?`${n} item${n>1?'s':''}, $${t}. Free delivery to your driveway.`:'Tap parts to add them to your order.';foot.querySelector('.go').disabled=!n||t>S.money;foot.querySelector('.go').textContent=t>S.money?'Too expensive':'Order'};
    if(cat==='Extras')for(const k in UP){const u=UP[k],e=$(`<button class="item"><b>${u.name}</b><small>${u.desc}</small><span>${S.upgrades[k]?'Owned':'$'+u.price}</span></button>`,g);e.onclick=()=>{if(S.upgrades[k])return;if(spend(u.price)){S.upgrades[k]=1;sfx('cash');toast(u.name+' is yours','good');save();draw()}else{sfx('bad');toast('Not enough money','bad')}}}
    else for(const p of Object.values(PARTS)){if(p.cat!==cat||!p.price)continue;const e=$(`<button class="item"><img alt="" src="${icon(p.id)}"><b>${p.name}</b>${p.desc?`<small>${p.desc}</small>`:''}<span>$${p.price}</span></button>`,g),bd=()=>{e.querySelector('em')?.remove();if(cart[p.id])$(`<em>${cart[p.id]}</em>`,e)};bd();e.onclick=()=>{cart[p.id]=(cart[p.id]||0)+1;sfx('click');bd();upd()}}
    foot.querySelector('.alt').onclick=()=>{cart={};draw()};foot.querySelector('.go').onclick=()=>{if(!spend(total()))return;order(cart);cart={};sfx('cash');draw();toast('Ordered. The van is on its way.','good')};upd()}
  function inbox(){const b=$('<div class="body"></div>',v);if(!S.mail.length)b.innerHTML='<p>No mail. Enjoy it.</p>';for(const m of S.mail){const e=$('<div class="mail"><small></small><b></b><span></span></div>',b);e.children[0].textContent=m.from;e.children[1].textContent=m.subject;e.children[2].textContent=m.body;m.new=0}}
  function job(){const b=$('<div class="body"></div>',v),j=$('<div class="job"></div>',b),c=$('<div class="card"></div>',j),info=$('<p></p>',j);
    const tell=()=>{const need=12*(S.rank+1),done=S.tasks-12*S.rank*(S.rank+1)/2;info.textContent=`${RANKS[S.rank]} at Synergex. Base pay $${salary()}/min, double while your status is green.`+(S.rank<RANKS.length-1?` ${need-done} more clicks to promotion.`:'')};
    const done=msg=>{const pay=Math.round((5+rnd(4))*(1+S.rank*.2));S.tasks++;work.active=100;earn(pay,'task');sfx('cash');s.querySelector('#ttl').textContent='$'+Math.floor(S.money).toLocaleString('en-US');if(S.rank<RANKS.length-1&&S.tasks>=12*(S.rank+1)*(S.rank+2)/2){S.rank++;mail('Synergex HR','Congratulations, '+RANKS[S.rank],`Your clicking has been noticed.\n\nYou are now ${RANKS[S.rank]}. Your base pay is $${salary()} a minute. Your duties are identical.`);msg='Promoted to '+RANKS[S.rank]}c.innerHTML=`<h3>${msg}</h3><p>+$${pay}</p>`;tell();setTimeout(()=>c.isConnected&&next(),750)};
    let last=-1;const next=()=>{let k;do k=rnd(TASKS.length);while(k===last);last=k;c.innerHTML='';TASKS[k](c,done)};tell();next()}
  draw();
}
const btns=(c,l,f)=>{const r=$('<div class="row"></div>',c);for(const t of l){const b=$('<button></button>',r);b.textContent=t;b.onclick=()=>f(t)}return r};
const h=(c,t,p)=>{$('<h3></h3>',c).textContent=t;if(p)$('<p></p>',c).textContent=p};
const pick=a=>a[rnd(a.length)];
const TASKS=[
  (c,d)=>{h(c,'Is this a box?','Both answers are acceptable.');$(`<div style="width:90px;height:90px;background:#b98f5c;border-radius:${pick([4,45,24])}px"></div>`,c);btns(c,['Yes','No'],()=>d('Verified. Thank you.'))},
  (c,d)=>{h(c,`Invoice #${1000+rnd(9000)}`,`${pick(['Desk plants','One (1) stapler, premium','Synergy, bulk','Meeting about meetings','Toner, probably'])}: $${(rnd(90000)+100).toLocaleString('en-US')}`);btns(c,['Approve','Also approve'],()=>d('Approved.'))},
  (c,d)=>{h(c,pick(['Re: Re: Fwd: Quick question','URGENT (not urgent)','Circling back','Can we hop on a call?']),pick(['"Just checking you saw my last email about my earlier email?"','"Thoughts?"','"Can you action this by end of play yesterday?"']));btns(c,pick([['Noted.','Per my last email','Great point'],['Let me loop in someone else','Sounds good','Sent from my phone']]),()=>d('Sent. Nobody will read it.'))},
  (c,d)=>{h(c,'Align the synergy','Drag it all the way to the right.');const i=$('<input type="range" min="0" max="100" value="0" aria-label="Synergy">',c);let ok=0;i.oninput=()=>{if(+i.value>=98&&!ok){ok=1;d('Synergy aligned.')}}},
  (c,d)=>{h(c,'Select every square with a meeting that could have been an email');const w=['Standup','Lunch','All-hands','Nap','Sync','Pre-sync','Dentist','Retro','Kick-off'],g=$('<div class="cap"></div>',c);for(const t of w){const b=$('<button></button>',g);b.textContent=t;b.onclick=()=>b.classList.toggle('on')}btns(c,['Submit'],()=>d('Correct. It was all of them.'))},
  (c,d)=>{const n=3+rnd(3);let k=n;h(c,'Press the button',`${n} times. This is the job.`);const r=btns(c,[`Press (${k})`],()=>{sfx('click');if(--k<=0)d('Excellent pressing.');else r.firstChild.textContent=`Press (${k})`})},
  (c,d)=>{const n=pick(['Q3 numbers','Q3 numbers FINAL','Q3 numbers FINAL v2 (use this one)']);h(c,`Rename "${n}"`,'Pick a better name.');btns(c,['Q3 numbers FINAL final','asdf','Untitled 14'],()=>d('Saved to the wrong folder.'))},
];
