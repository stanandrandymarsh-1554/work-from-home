import {LOTS,SCRAP,HOME} from './layout.js';
import {hard,piles} from './world.js';
import {trees} from './nature.js';
import {npcs,cars} from './people.js';
import {asms} from './build.js';
import {P} from './player.js';
import {openSheet} from './ui.js';
const K=8,X0=-125,Z0=-62,W=250,H=124;let base;
const px=(x,z)=>[(x-X0)*K,(z-Z0)*K];
function bake(){base=document.createElement('canvas');base.width=W*K;base.height=H*K;const c=base.getContext('2d');c.fillStyle='#7f9a58';c.fillRect(0,0,base.width,base.height);
  const col={walk:'#cfcac0',road:'#565b5f',path:'#d9d4c9',porch:'#e9e6de',dirt:'#b59b78'};
  const R=(h,f)=>{const[a,b]=px(h[0],h[1]);c.fillStyle=f;c.fillRect(a,b,(h[2]-h[0])*K,(h[3]-h[1])*K)};
  for(const k of['road','walk','dirt','path','porch'])for(const h of hard)if(h[4]===k)R(h,col[k]);
  c.strokeStyle='#e9c65a';c.lineWidth=2;c.beginPath();c.moveTo(...px(-125,0));c.lineTo(...px(125,0));c.stroke();
  c.strokeStyle='#f3f1ea';c.lineWidth=2.5;for(const l of LOTS){const s=l.s,[a,b]=px(l.x-12,s>0?22:-47);c.strokeRect(a,b,24*K,25*K)}
  c.strokeStyle='#7d5a3c';c.lineWidth=5;{const[a,b]=px(SCRAP.x0,SCRAP.z0);c.strokeRect(a,b,40*K,38*K)}
  for(const h of hard)if(h[4]==='house'){const l=h[5];R([h[0]-.4,h[1]-.4,h[2]+.4,h[3]+.4],l.player?'#c2372b':'#3c4a57');const[a,b]=px((h[0]+h[2])/2,(h[1]+h[3])/2);c.strokeStyle='#0003';c.lineWidth=3;c.beginPath();c.moveTo(a-7*K,b);c.lineTo(a+7*K,b);c.stroke()}
}
function draw(c,scale,cx,cz,w,h,labels){if(!base)bake();c.fillStyle='#7f9a58';c.fillRect(0,0,w,h);const s=scale/K,T=(x,z)=>[w/2+(x-cx)*scale,h/2+(z-cz)*scale];const[ox,oy]=T(X0,Z0);c.drawImage(base,ox,oy,base.width*s,base.height*s);
  const u=Math.max(1,scale/5);
  for(const t of trees){const[x,y]=T(t.x,t.z);c.fillStyle=t.g>.6?'#3f6a2ecc':'#8a6a44';c.beginPath();c.arc(x,y,(t.g>.6?2.1:.7)*scale,0,7);c.fill()}
  c.fillStyle='#8c7c6a';for(const p of piles){const[x,y]=T(p.pos.x,p.pos.z);c.beginPath();c.arc(x,y,p.s*scale*.8,0,7);c.fill()}
  for(const k of cars){if(!k.g.visible)continue;const[x,y]=T(k.x,k.z);c.save();c.translate(x,y);c.rotate(-k.yaw);c.fillStyle=k.kind==='van'?'#f0a321':'#e6ebee';c.strokeStyle='#23282b';c.lineWidth=u;c.beginPath();c.rect(-1*scale,-2.2*scale,2*scale,4.4*scale);c.fill();c.stroke();c.restore()}
  c.fillStyle='#8a5a2c';for(const a of asms){const q=a.group.position;if(a.scrap)continue;const[x,y]=T(q.x,q.z);const r=Math.max(2,Math.min(4,a.parts.length*.6+1)*u*.8);c.fillStyle=a.contents?'#f0a321':'#8a5a2c';c.fillRect(x-r/2,y-r/2,r,r)}
  for(const n of npcs){if(n.hidden)continue;const[x,y]=T(n.x,n.z);c.fillStyle=n.mad?'#ff4a2c':'#fff';c.strokeStyle='#23282b';c.lineWidth=u;c.beginPath();c.arc(x,y,3*u,0,7);c.fill();c.stroke()}
  {const[x,y]=T(P.pos.x,P.pos.z);c.save();c.translate(x,y);c.rotate(-P.yaw);c.fillStyle='#7be086';c.strokeStyle='#10240f';c.lineWidth=1.5*u;c.beginPath();c.moveTo(0,-7*u);c.lineTo(5*u,5.5*u);c.lineTo(0,3*u);c.lineTo(-5*u,5.5*u);c.closePath();c.fill();c.stroke();c.restore()}
  if(labels){c.textAlign='center';c.textBaseline='middle';const fs=Math.max(11,Math.min(26,scale*2.1));const tx=(t,x,z,f='#fff')=>{const[a,b]=T(x,z);c.font=`700 ${fs}px system-ui`;c.lineWidth=fs*.28;c.strokeStyle='#1a1f21';c.lineJoin='round';c.strokeText(t,a,b);c.fillStyle=f;c.fillText(t,a,b)};
    for(const l of LOTS)tx(l.player?'Home':l.name,l.x-2*l.s,l.s*22);tx('Scrapyard',84,27);tx('Maple Row',-78,0);tx('Your garden',0,39)}
}
let t=0;export function minimap(el,dt){t-=dt;if(t>0)return;t=.12;const c=el.getContext('2d');draw(c,4.2,P.pos.x,P.pos.z,264,264,false)}
let raf;export function openMap(){const s=openSheet('<div class="top"><h2>Maple Row</h2><button class="x">Close</button></div><div id="map" style="flex:1;min-height:0"><canvas></canvas></div>'),cv=s.querySelector('canvas'),bx=s.querySelector('#map');
  cancelAnimationFrame(raf);const f=()=>{if(!cv.isConnected)return;const d=Math.min(2,devicePixelRatio),w=bx.clientWidth*d,h=bx.clientHeight*d;if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}const sc=Math.min(w/174,h/100),cx=w/sc>200?10:21;draw(cv.getContext('2d'),sc,cx,0,w,h,true);raf=requestAnimationFrame(f)};f()}
