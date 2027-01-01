// Cars, built from the real length, width, height and wheelbase of cars you see on an American street.
// The body is one curved wall that runs round the car (nose, sides, tail) with the wheel arches cut out of it,
// a bonnet and boot laid on top, and a glasshouse. Lights, grilles, seams and trim are patches that follow that wall.
import * as THREE from 'three';
import {GB} from './gfx.js';
const V=THREE.Vector3,mix=(a,b,t)=>a+(b-a)*t,cl=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),lin=(a,b,n)=>Array.from({length:n+1},(_,i)=>mix(a,b,i/n));
const BLACK='#17191b',DARK='#0f1113';
function curve(pts){ // smooth line through [z,y] points, never overshooting
  const p=[...pts].sort((a,b)=>a[0]-b[0]),n=p.length,d=p.slice(1).map((q,i)=>(q[1]-p[i][1])/(q[0]-p[i][0])),m=p.map((_,i)=>i===0?d[0]:i===n-1?d[n-2]:d[i-1]*d[i]<=0?0:2*d[i-1]*d[i]/(d[i-1]+d[i]));
  return z=>{if(z<=p[0][0])return p[0][1];if(z>=p[n-1][0])return p[n-1][1];let i=0;while(z>p[i+1][0])i++;const h=p[i+1][0]-p[i][0],t=(z-p[i][0])/h,a=t*t,b=a*t;return(2*b-3*a+1)*p[i][1]+(b-2*a+t)*h*m[i]+(3*a-2*b)*p[i+1][1]+(b-a)*h*m[i+1]}}
// L length, W width, H height, wb wheelbase, fo front overhang, wr wheel radius. z runs forwards from the middle.
// top: height of the shoulder along the car. g: cabin [rear foot, roof rear, roof front, windscreen foot]. nose/tail: [how deep the corner is, how square]
const KIND={
  sedan:{L:4.88,W:1.84,H:1.445,wb:2.82,fo:.97,wr:.335,sill:.2,top:[[2.44,.70],[2.1,.80],[1.5,.875],[.95,.93],[0,.945],[-1.2,.985],[-1.9,1.015],[-2.44,.97]],crown:.055,nose:[.62,2.5],tail:[.42,2.8],lean:[.12,.1],g:[-1.88,-.9,.28,1.2],arc:[.42,.16,.4,.14],rw:.6,
    side:[[-.18,-.16,'g'],[-.26,-.24,'b'],[-1.12,-.78,'g']],doors:[.72,-.22,-1.12],trim:'chrome',grille:{w:.66,y:[.27,.47],top:.84,slats:4},slit:{w:.5,y:[.60,.655]},head:{a:[.5,1.02],d:[.05,.17],tip:.45},tails:{a:[1.965,2.62],d:[.07,.2],tip:.5},rim:'five'},
  hatch:{L:4.28,W:1.80,H:1.455,wb:2.64,fo:.86,wr:.325,sill:.2,top:[[2.14,.74],[1.8,.85],[1.3,.93],[.95,.965],[0,.96],[-1.5,1.0],[-2.14,.98]],crown:.05,nose:[.5,2.7],tail:[.36,3.2],lean:[.1,.06],g:[-2.03,-1.62,.3,1.2],arc:[.38,.15,.26,.12],rw:.62,
    side:[[-.12,-.1,'g'],[-.2,-.18,'b'],[-1.12,-1.0,'g'],[-1.17,-1.05,'p'],[-1.45,-1.25,'g']],doors:[.72,-.16,-1.08],grille:{w:.6,y:[.26,.42],top:.8,slats:3},slit:{w:.56,y:[.63,.70],line:'#b3201a'},head:{a:[.56,1.03],d:[.05,.19],tip:.75},tails:{a:[1.97,2.5],d:[.05,.24],tip:.8},rim:'ten'},
  suv:{L:4.62,W:1.86,H:1.69,wb:2.66,fo:.93,wr:.36,sill:.27,top:[[2.31,.90],[2.0,1.01],[1.5,1.065],[.95,1.09],[0,1.08],[-1.5,1.12],[-2.31,1.08]],crown:.05,nose:[.5,2.9],tail:[.36,3.2],lean:[.09,.05],g:[-2.2,-1.88,.3,1.2],arc:[.36,.15,.24,.12],rw:.64,
    side:[[-.08,-.06,'g'],[-.16,-.14,'b'],[-1.08,-1.0,'g'],[-1.15,-1.07,'b'],[-1.72,-1.5,'g']],doors:[.74,-.12,-1.06],clad:.13,rails:1,grille:{w:.56,y:[.62,.86],top:1,slats:3,frame:1},low:{w:.66,y:[.33,.47]},head:{a:[.55,1.05],d:[.03,.16],tip:.5},tails:{a:[1.99,2.34],d:[-.02,.34],tip:.9,up:1},rim:'five'},
  fullsuv:{L:5.18,W:2.04,H:1.89,wb:2.95,fo:.98,wr:.40,sill:.34,top:[[2.59,1.08],[2.3,1.15],[1.7,1.185],[1.1,1.2],[0,1.2],[-2.59,1.2]],crown:.045,nose:[.38,3.6],tail:[.26,4.2],lean:[.05,.03],g:[-2.5,-2.3,.42,1.26],arc:[.32,.14,.18,.1],rw:.74,
    side:[[-.06,-.05,'g'],[-.15,-.14,'b'],[-1.06,-1.02,'g'],[-1.17,-1.13,'p'],[-2.16,-2.06,'g']],doors:[.82,-.1,-1.1],rails:1,steps:1,trim:'chrome',handle:'chrome',grille:{w:.6,y:[.66,1.0],top:1,slats:2,frame:1,bar:1},low:{w:.62,y:[.42,.53]},head:{a:[.6,1.0],d:[.06,.3],tip:.85,two:1},tails:{a:[2.0,2.36],d:[.02,.46],tip:1},rim:'six'},
  pickup:{L:5.89,W:2.03,H:1.95,wb:3.68,fo:.95,wr:.42,sill:.42,top:[[2.945,1.17],[2.7,1.225],[2.0,1.26],[1.25,1.27],[.9,1.25],[0,1.25],[-2.945,1.27]],crown:.045,nose:[.34,3.8],tail:[.16,5],lean:[.04,.02],g:[-1.05,-.98,.5,1.28],arc:[.32,.14,.1,.08],rw:.74,bed:-1.13,
    side:[[-.0,0,'g'],[-.1,-.09,'b'],[-.86,-.82,'g']],doors:[.9,-.05,-.95],handle:'chrome',steps:1,bumper:1,grille:{w:.62,y:[.76,1.12],top:1,slats:0,frame:1,bar:2},low:{w:.5,y:[.5,.58]},head:{a:[.62,1.0],d:[.05,.36],tip:.95,two:1},tails:{a:[2.02,2.44],d:[.04,.44],tip:1},rim:'six'},
  muscle:{L:4.79,W:1.92,H:1.38,wb:2.72,fo:.90,wr:.35,sill:.19,top:[[2.395,.77],[2.1,.86],[1.5,.92],[.9,.95],[0,.935],[-.9,1.0],[-1.4,1.02],[-2.1,1.0],[-2.395,.95]],crown:.06,nose:[.46,3.0],tail:[.34,3.4],lean:[.02,.1],g:[-1.9,-.72,-.08,.92],arc:[.38,.15,.36,.14],rw:.58,
    side:[[-.72,-.5,'g'],[-.8,-.58,'p'],[-1.2,-.72,'g']],doors:[.62,-.78],bulge:1,spoiler:1,grille:{w:.66,y:[.50,.70],top:.86,slats:0,mesh:1},low:{w:.62,y:[.25,.38]},head:{a:[.68,1.02],d:[.1,.2],tip:.6},tails:{bars:1,d:[.09,.28]},rim:'ten',rimc:'#3a3d40'},
  minivan:{L:5.16,W:1.99,H:1.75,wb:3.0,fo:.97,wr:.345,sill:.22,top:[[2.58,.80],[2.25,.94],[1.8,1.02],[1.3,1.07],[0,1.05],[-1.6,1.08],[-2.58,1.08]],crown:.05,nose:[.6,2.6],tail:[.38,3.2],lean:[.11,.05],g:[-2.46,-2.2,.55,1.62],arc:[.42,.16,.24,.12],rw:.7,
    side:[[.86,.38,'g'],[.8,.34,'p'],[-.02,-.02,'g'],[-.1,-.1,'b'],[-1.1,-1.06,'g'],[-1.18,-1.14,'b'],[-2.08,-1.92,'g']],doors:[.84,-.06,-1.14],rail:1,trim:'chrome',grille:{w:.62,y:[.46,.68],top:.9,slats:4,frame:1},low:{w:.62,y:[.27,.38]},head:{a:[.5,1.0],d:[.05,.17],tip:.5},tails:{a:[1.985,2.44],d:[.05,.3],tip:.8},rim:'ten'},
  van:{L:5.6,W:2.06,H:2.52,wb:3.3,fo:1.0,wr:.355,sill:.28,top:[[2.8,.98],[2.5,1.12],[2.1,1.22],[1.5,1.28],[0,1.3],[-2.8,1.3]],crown:.05,nose:[.42,3.1],tail:[.14,5],lean:[.08,.01],g:[-2.76,-2.72,1.2,2.16],arc:[.34,.2,.1,.08],rw:.86,bow:.025,box:1,
    side:[[1.62,1.0,'g'],[1.54,.94,'b'],[.76,.72,'g']],doors:[1.72,.7,-.6],rail:1,clad:.14,grille:{w:.6,y:[.66,.88],top:.95,slats:3},low:{w:.66,y:[.36,.5]},head:{a:[.62,1.06],d:[-.06,.24],tip:.7},tails:{a:[2.02,2.5],d:[-.35,.35],tip:1},rim:'steel'}};
// a grid of points turned into smooth skin. mat(i,j) picks what each square is made of; ref is a point inside (or outside, for a hollow)
function sheet(gb,P,mat,ref,hollow){
  const n=P.length,m=P[0].length,pos=new Float32Array(n*m*3),at=(i,j)=>i*m+j,A=new V(),B=new V(),C=new V(),N=new V();P.forEach((r,i)=>r.forEach((p,j)=>p.toArray(pos,at(i,j)*3)));
  let s=0;for(let i=0;i<n-1;i++)for(let j=0;j<m-1;j++){A.copy(P[i+1][j+1]).sub(P[i][j]);B.copy(P[i][j+1]).sub(P[i+1][j]);N.crossVectors(A,B);C.copy(P[i][j]).add(P[i+1][j+1]).multiplyScalar(.5).sub(ref);s+=N.dot(C)}
  const f=(s>0)!==!!hollow,sets={},all=[];for(let i=0;i<n-1;i++)for(let j=0;j<m-1;j++){const k=typeof mat==='string'?mat:mat(i,j);if(!k)continue;const a=at(i,j),b=at(i+1,j),c=at(i+1,j+1),d=at(i,j+1),l=f?[a,b,c,a,c,d]:[a,c,b,a,d,c];(sets[k]??=[]).push(...l);all.push(...l)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(n*m*2),2));g.setIndex(all);g.computeVertexNormals();
  for(const k in sets){const h=g.clone();h.setIndex(sets[k]);const[a,c]=k.split('|');gb.add(a,h,c)}}
const loop=(a,hw,zf,zr,df,dr,nf,nr)=>{const p=(t,n)=>Math.pow(Math.max(0,t),2/n); // where you are after going a (0 nose, 1-2 side, 3 tail) round a rounded rectangle
  if(a<1)return[hw*p(Math.sin(a*Math.PI/2),nf),zf-df+df*p(Math.cos(a*Math.PI/2),nf)];if(a<=2)return[hw,mix(zf-df,zr+dr,a-1)];return[hw*p(Math.cos((a-2)*Math.PI/2),nr),zr+dr-dr*p(Math.sin((a-2)*Math.PI/2),nr)]};
function wheel(k){
  const gb=new GB(),r=k.wr,w=k.W>1.95?.26:.215,R=r*(k.rim==='steel'?.62:k.rim==='six'?.63:.69),T=-Math.PI/2,o=w/2,put=(m,g,c)=>gb.add(m,g.rotateZ(T),c),L=(m,c,p,n=30)=>put(m,new THREE.LatheGeometry(p.map(q=>new THREE.Vector2(...q)),n),c),c=k.rimc||(k.rim==='steel'?'#8b9093':'#c6cacd');
  L('rubber','#202123',[[R-.01,-o+.01],[r-.035,-o],[r-.008,-o+.018],[r,-o+.05],[r,o-.05],[r-.008,o-.018],[r-.035,o],[R+.012,o-.004],[R-.008,o-.02]]);
  L('chrome',c,[[R-.02,o-.055],[R-.014,o-.014],[R+.002,o-.012],[R+.006,o-.02]]);put('rubber',new THREE.CylinderGeometry(R-.01,R-.01,.01,30).translate(0,o-.085,0),'#121315');put('metal',new THREE.CylinderGeometry(R*.72,R*.72,.012,28).translate(0,o-.075,0),'#70767a');
  const sp=(a,wi,x0=0)=>{const g=new THREE.BoxGeometry(wi,.03,R*.8).translate(x0,0,R*.56);const p=g.attributes.position;for(let i=0;i<p.count;i++)if(p.getZ(i)<R*.4)p.setY(i,p.getY(i)+.012);g.computeVertexNormals();put('chrome',g.rotateY(a).translate(0,o-.038,0),c)};
  if(k.rim==='steel'){put('metal',new THREE.CylinderGeometry(R-.02,R-.02,.02,30).translate(0,o-.05,0),c);for(let i=0;i<8;i++){const a=i*.7854;put('rubber',new THREE.CylinderGeometry(.022,.022,.006,10).translate(Math.sin(a)*R*.72,o-.038,Math.cos(a)*R*.72),DARK)}put('plastic',new THREE.CylinderGeometry(R*.34,R*.4,.03,24).translate(0,o-.03,0),'#2a2d30')}
  else{const n=k.rim==='ten'?10:k.rim==='six'?6:5;for(let i=0;i<n;i++){const a=i/n*6.2832;if(n===5){sp(a-.13,.026);sp(a+.13,.026)}else sp(a,n===6?.062:.024)}put('chrome',new THREE.CylinderGeometry(R*.2,R*.24,.04,20).translate(0,o-.03,0),c);put('rubber',new THREE.CylinderGeometry(R*.13,R*.13,.006,16).translate(0,o-.008,0),'#25282a');for(let i=0;i<5;i++){const a=i*1.2566+.3;put('metal',new THREE.CylinderGeometry(.008,.008,.012,6).translate(Math.sin(a)*R*.18,o-.012,Math.cos(a)*R*.18),'#555')}}
  return gb.build()}
export function carMesh(kind,color){
  const k=KIND[kind],gb=new GB(),h=k.L/2,hw=k.W/2,ra=k.wr+(k.wr>.38?.075:.05),axles=[h-k.fo,h-k.fo-k.wb],top=curve(k.top),[g0,g1,g2,g3]=k.g,SH=.075,mid=new V(0,.7,0),paint='paint|'+color;
  const plan=a=>{const[x,z]=loop(a,hw,h,-h,k.nose[0],k.tail[0],k.nose[1],k.tail[1]);return[x*(1-.045*Math.pow(Math.abs(z/h),4)),z]};
  const aOf=z=>{let lo=0,hi=3;for(let i=0;i<24;i++){const m=(lo+hi)/2;plan(m)[1]>z?lo=m:hi=m}return(lo+hi)/2};
  const norm=a=>{const e=.004,p=plan(Math.max(0,a-e)),q=plan(Math.min(3,a+e)),x=-(q[1]-p[1]),z=q[0]-p[0],l=Math.hypot(x,z)||1;return a<e?[0,1]:a>3-e?[0,-1]:[x/l,z/l]};
  const skin=(a,y,out=0)=>{const[x,z]=plan(a),[nx,nz]=norm(a),t=cl((y-k.sill)/(top(z)-k.sill),0,1.1),f=Math.max(0,nz),b=Math.max(0,-nz);
    const o=(t<.32?.05*((.32-t)/.32)**2:0)+(t>.7?SH*((t-.7)/.3)**2.2:0)+f*f*k.lean[0]*t*t+b*b*k.lean[1]*t*t-Math.abs(nx)*(.012*Math.exp(-(((t-.7)/.07)**2))-.008*Math.exp(-(((t-.45)/.16)**2)))-(f+b)*.02*Math.exp(-(((t-.3)/.16)**2))-out;return new V(x-nx*o,y,z-nz*o)};
  const foot=z=>{let y=k.sill;for(const w of axles)if(Math.abs(z-w)<ra)y=Math.max(y,k.wr+Math.sqrt(ra*ra-(z-w)**2));return y};
  // --- lower body
  const as=new Set([...lin(0,1,11),...lin(1,2,9),...lin(2,3,9)]);for(const w of axles){for(const t of lin(0,Math.PI,11))as.add(aOf(w+Math.cos(t)*ra*.9995));as.add(aOf(w+ra+.002));as.add(aOf(w-ra-.002))}
  const A=[...as].sort((a,b)=>a-b).filter((a,i,l)=>!i||a-l[i-1]>1e-5),both=f=>[...A.slice(1).reverse().map(a=>f(a,-1)),...A.map(a=>f(a,1))],mir=(p,s)=>{p.x*=s;return p},rows=[0,.1,.22,.36,.52,.62,.69,.75,.83,.9,.96,1];
  sheet(gb,both((a,s)=>{const z=plan(a)[1],y0=foot(z),y1=top(z);return rows.map(v=>mir(skin(a,mix(y0,y1,v)),s))}),paint,mid);
  const edge=a=>skin(a,top(plan(a)[1])),crown=(x,z,xe)=>k.crown*(xe/hw)**2*(1-(x/Math.max(xe,.01))**2)+(k.bulge&&z>g3-.3?.03*cl((z-g3+.3)/.4)*cl((h-.35-z)/.5)*Math.exp(-(((Math.abs(x)-.3)/.1)**2)):0),deckY=(x,z)=>{const e=edge(aOf(z));return e.y+crown(Math.min(Math.abs(x),e.x),z,e.x)};
  const US=lin(-1,1,k.bulge?18:8),cut=k.bed??-9;
  for(const part of k.bed?[A.filter(a=>plan(a)[1]>=cut)]:[A])sheet(gb,part.map(a=>{const e=edge(a);return US.map(u=>new V(e.x*u,e.y+crown(e.x*u,e.z,e.x),e.z))}),(i)=>{const z=plan(part[i])[1];return z<g3-.45&&z>g0+.5?null:paint},new V(0,0,0));
  // under it all
  gb.box('rubber',DARK,0,k.sill+.24,0,k.W-.62,.46,k.L-.9);{const fl=(a,b)=>gb.box('rubber',DARK,0,k.sill+.04,(a+b)/2,k.W-.24,.05,Math.abs(a-b));fl(h-.35,axles[0]+ra);fl(axles[0]-ra,axles[1]+ra);fl(axles[1]-ra,-h+.25)}
  for(const s of[-1,1])for(const w of axles){const ts=lin(-.25,Math.PI+.25,18),arc=(t,r,o)=>{const z=w+Math.cos(t)*r,y=Math.max(k.sill,k.wr+Math.sin(t)*r);return mir(skin(aOf(z),y,o),s)};
    sheet(gb,ts.map(t=>{const p=arc(t,ra,0);return[p,new V(s*(hw-.16),p.y,p.z),new V(s*.5,p.y,p.z)]}),'rubber|'+DARK,new V(s*hw*.8,k.wr,w),true);
    const wd=k.clad?.065:.02,c=k.clad?'rubber|#232629':paint;sheet(gb,ts.map(t=>[arc(t,ra-.004,-.01),arc(t,ra-.002,.014),arc(t,ra+wd*.8,.014),arc(t,ra+wd,-.004)]),c,mid)}
  // --- patches that follow the wall: from a0 to a1 round the car, between two heights
  const patch=(a0,a1,y0,y1,out,mat,nu=10,nv=3,one)=>{const f=(y,u,a)=>typeof y==='function'?y(u,a):y;for(const s of one?[1]:[-1,1])sheet(gb,lin(0,1,nu).map(u=>{const a=mix(a0,a1,u);return lin(0,1,nv).map(v=>mir(skin(a,mix(f(y0,u,a),f(y1,u,a),v),out),s))}),mat,mid)};
  const T=a=>top(plan(a)[1]),xA=x=>{let lo=0,hi=1;for(let i=0;i<20;i++){const m=(lo+hi)/2;plan(m)[0]<x?lo=m:hi=m}return lo},xT=x=>{let lo=2,hi=3;for(let i=0;i<20;i++){const m=(lo+hi)/2;plan(m)[0]>x?lo=m:hi=m}return lo};
  const line=(pts,w=.008,c=DARK)=>{for(const s of[-1,1])sheet(gb,pts.map((p,i)=>{const q=pts[Math.min(i+1,pts.length-1)],r=pts[Math.max(0,i-1)],d=q.p.clone().sub(r.p).cross(p.n).normalize().multiplyScalar(w/2);return[mir(p.p.clone().add(d),s),mir(p.p.clone().sub(d),s)]}),'rubber|'+c,mid)};
  const on=(z,y)=>{const a=aOf(z),[x,n]=norm(a);return{p:skin(a,y,.0025),n:new V(x,0,n)}},deck=(x,z)=>({p:new V(x,deckY(x,z)+.003,z),n:new V(0,1,0)});
  for(const[i,z]of k.doors.entries()){const last=i===k.doors.length-1,near=axles[1]+ra+.05;line(lin(0,1,12).map(t=>{const y=mix(k.sill+.07,top(z)-.004,t);let Z=z;if(last&&z<near+.25){const d=Math.max(0,1-(y-k.sill)/(ra+k.wr-k.sill+.02));Z=Math.max(z,axles[1]+Math.sqrt(Math.max(0,(ra+.045)**2-(y-k.wr)**2)));if(y<k.wr)Z=axles[1]+ra+.045}return on(Z,y)}))}
  {const a=k.doors[0],b=Math.max(k.doors.at(-1),axles[1]+ra+.045);line(lin(a,b,10).map(z=>on(z,k.sill+.07)))} // sill
  {const x=.8*hw;line(lin(h-k.nose[0]*.62,g3-.22,10).map(z=>deck(Math.min(x,edge(aOf(z)).x-.05),z)))} // bonnet
  if(!k.bed&&g1>-h+.9){const z0=g0-.02,z1=-h+k.tail[0]*.5;line(lin(z0,z1,6).map(z=>deck(Math.min(.78*hw,edge(aOf(z)).x-.04),z)));const a=aOf(z1);patch(xT(.74*hw),3,.56,.567,.003,'rubber|'+DARK,8,1)}
  else patch(xT(.8*hw),3,k.sill+.28,k.sill+.288,.003,'rubber|'+DARK,8,1);
  if(k.rail)patch(aOf(-.7),aOf(-h+.5),T(1.6)-.19,T(1.6)-.178,.003,'rubber|'+DARK,8,1);
  k.doors.slice(0,-1).forEach((z,i)=>{const hz=(k.doors[i+1]??z)+(k.rail&&i?.95:.16),y=top(hz)-.13,p=skin(aOf(hz),y,0);for(const s of[-1,1]){gb.rb('rubber',BLACK,s*(p.x-.004),y,hz,.012,.045,.13,.005);gb.rb(k.handle||'paint',k.handle?'#d5d9dc':color,s*(p.x+.018),y+.004,hz,.018,.026,.19,.008)}});
  // --- trim along the bottom
  const B0=k.sill;if(k.clad){const c='rubber|#232629';patch(aOf(axles[0]-ra-.06),aOf(axles[1]+ra+.06),B0,B0+k.clad,.012,c,12,2);patch(0,aOf(axles[0]+ra+.05),B0,B0+k.clad,.01,c,12,2);patch(aOf(axles[1]-ra-.05),3,B0,B0+k.clad+.06,.01,c,12,2)}
  else{patch(aOf(axles[0]-ra-.02),aOf(axles[1]+ra+.02),B0-.01,B0+.045,.004,'rubber|'+BLACK,8,1);patch(xT(hw*.86),3,B0-.005,B0+.13,.004,'rubber|'+BLACK,10,2)}
  if(k.steps)for(const s of[-1,1])gb.rb('rubber','#25282a',s*(hw-.02),B0-.02,(axles[0]+axles[1])/2,.17,.045,k.wb-ra*2-.25,.02);
  // --- face
  const G=k.grille,N=G.w*hw,grille=(w,y0,y1,t,mat,out)=>{const wa=y=>w*mix(1,t,(y-y0)/(y1-y0));for(const s of[1])sheet(gb,lin(-1,1,20).map(u=>lin(0,1,4).map(v=>{const y=mix(y0,y1,v),x=wa(y)*u;return mir(skin(xA(Math.abs(x)),y,out),x<0?-1:1)})),mat,mid)};
  if(G.frame)grille(N+.035,G.y[0]-.03,G.y[1]+.03,G.top,'chrome|#d3d7da',.006);grille(N,...G.y,G.top,'rubber|#0c0d0f',.011);
  const n=G.slats||0;for(let i=1;i<=n;i++){const y=mix(...G.y,i/(n+1)),w=N*mix(1,G.top,i/(n+1))-.01;grille(w,y-.007,y+.007,1,k.trim||G.frame?'chrome|#9aa0a4':'paint|#3a3e41',.02)}
  for(let i=0;i<(G.bar||0);i++){const y=mix(...G.y,(i+1)/(G.bar+1));grille(N-.01,y-.024,y+.024,1,'chrome|#d3d7da',.026)}
  if(G.mesh)for(const y of lin(G.y[0]+.03,G.y[1]-.03,4))grille(N*mix(1,G.top,(y-G.y[0])/(G.y[1]-G.y[0]))-.02,y-.003,y+.003,1,'paint|#34383b',.016);
  if(!k.box)grille(.055,mix(...G.y,.5)-.03+(k.slit?k.slit.y[0]-mix(...G.y,.5)+.03:0),mix(...G.y,.5)+.03+(k.slit?k.slit.y[1]-mix(...G.y,.5)-.03:0),1,'chrome|#e3e6e8',.034); // a plain badge, no maker's
  if(k.slit){grille(k.slit.w*hw,...k.slit.y,1.04,'rubber|#0f1113',.007);if(k.slit.line)grille(k.slit.w*hw-.06,k.slit.y[0]-.004,k.slit.y[0]+.005,1,'paint|'+k.slit.line,.011)}
  if(k.low)grille(k.low.w*hw,...k.low.y,.94,'rubber|#101214',.006);
  if(k.bumper)for(const[a0,a1,y0,y1]of[[0,1.0,.47,.68],[2.0,3,.5,.72]]){patch(a0,a1,y0,y1,.035,'chrome|#cfd4d7',14,3);for(const y of[y0,y1])patch(a0,a1,y-.001,y+.001,.02,'chrome|#aeb4b8',14,1);if(!a0)grille(.5,y0+.05,y0+.13,.95,'rubber|#121416',.04)}
  {const H=k.head,am=.9,[a0,a1]=H.a,[d0,d1]=H.d,hi=(u,a)=>T(a)-d0-.01,lo=(u,a)=>T(a)-mix(d1,mix(d0,d1,H.tip),u),in1=(f,g)=>(u,a)=>mix(lo(u,a),hi(u,a),f);patch(a0,a1,lo,hi,.005,'rubber|#1a1d20',14,4);const m=mix(a0,a1,.08),q=mix(a0,a1,.9);
    patch(m,q,(u,a)=>mix(lo(u*.82+.08,a),hi(0,a),.14),(u,a)=>mix(lo(u*.82+.08,a),hi(0,a),.86),.009,'chrome|#aab2b8',14,4);const lamp=(f,r)=>{const a=mix(a0,a1,f),y=mix(lo(f,a),hi(f,a),.5),p=skin(a,y,.012),[x,z]=norm(a);for(const s of[-1,1]){gb.add('glow',new THREE.SphereGeometry(r,12,7).scale(1,1,.35),'#fff',new THREE.Matrix4().makeRotationY(Math.atan2(s*x,z)).setPosition(s*p.x,p.y,p.z));gb.add('chrome',new THREE.TorusGeometry(r*1.18,r*.16,5,16),'#dfe3e6',new THREE.Matrix4().makeRotationY(Math.atan2(s*x,z)).setPosition(s*p.x,p.y,p.z))}};
    const hh=(d1-d0)*.5;if(H.two){const a=mix(a0,a1,.42),x=norm(a),y0=mix(lo(.42,a),hi(.42,a),.28),y1=mix(lo(.42,a),hi(.42,a),.72);for(const y of[y0,y1]){const p=skin(a,y,.012);for(const s of[-1,1])gb.add('glow',new THREE.SphereGeometry(.042,12,7).scale(1.35,1,.35),'#fff',new THREE.Matrix4().makeRotationY(Math.atan2(s*x[0],x[1])).setPosition(s*p.x,p.y,p.z))}}else{lamp(.26,Math.min(.048,hh*.72));lamp(.56,Math.min(.042,hh*.6))}
    patch(mix(a0,a1,am),mix(a0,a1,.985),(u,a)=>mix(lo(mix(am,1,u),a),hi(1,a),.12),(u,a)=>mix(lo(mix(am,1,u),a),hi(1,a),H.two||k.box?.42:.8),.011,'paint|#d9781c',4,2)}
  // --- tail
  const TL=k.tails;if(TL.bars){patch(xT(.86*hw),3,(u,a)=>T(a)-TL.d[1]-.02,(u,a)=>T(a)-TL.d[0]+.02,.005,'rubber|#121416',14,3);for(let i=0;i<3;i++){const x=.8*hw-i*.095;patch(xT(x),xT(x-.07),(u,a)=>T(a)-TL.d[1],(u,a)=>T(a)-TL.d[0],.013,'paint|#b81a16',3,2);patch(xT(x-.02),xT(x-.05),(u,a)=>T(a)-TL.d[1]+.03,(u,a)=>T(a)-TL.d[0]-.03,.017,'paint|#e0372c',2,2)}}
  else{const[a0,a1]=TL.a,[d0,d1]=TL.d,hi=(u,a)=>T(a)-Math.max(d0,.012),lo=(u,a)=>T(a)-mix(mix(d0,d1,TL.tip),d1,Math.sin(u*1.57));patch(a0,a1,lo,hi,.007,'paint|#8f1310',12,4);patch(mix(a0,a1,.2),mix(a0,a1,.94),(u,a)=>mix(lo(u,a),hi(u,a),.55),(u,a)=>mix(lo(u,a),hi(u,a),.84),.012,'paint|#d8281f',10,2);patch(mix(a0,a1,.45),mix(a0,a1,.92),(u,a)=>mix(lo(1,a),hi(1,a),.16),(u,a)=>mix(lo(1,a),hi(1,a),.4),.012,'plastic|#e9e6e0',6,2);
    if(k.trim&&!k.bed)patch(xT(.5*hw),3,T(3)-.185,T(3)-.165,.012,'chrome|#d3d7da',8,1)}
  const py=k.bumper?.86:k.bed?.8:g1>-h+.9?k.sill+.33:top(-h)-.3,pz=skin(3,py,0).z;gb.rb('trim','#f0eee6',0,py,pz-.012,.31,.155,.012,.005);gb.box('trim','#2c4a7c',0,py-.004,pz-.019,.2,.05,.003);gb.box('trim','#b5402f',0,py+.056,pz-.019,.24,.014,.003);
  if(!k.box&&!k.bumper)for(const s of kind==='muscle'?[-1,1]:[1])gb.add('chrome',new THREE.CylinderGeometry(.036,.036,.14,16,1,true).rotateX(Math.PI/2),'#b9bec2',new THREE.Matrix4().makeTranslation(s*hw*.56,k.sill+.02,-h+.09));
  if(k.spoiler)gb.rb('paint',color,0,deckY(0,-h+.2)+.035,-h+.19,k.W*.72,.02,.13,.009,.12);
  // --- cabin: a loop at the foot of the glass and one at the roof, with the wall between them
  const[bf,tf,br,tr]=k.arc,bw=edge(1.5).x-.012,rw=k.rw,bow=k.bow??.03,yr=z=>k.H-.05-.045*Math.pow(Math.abs(2*(z-(g1+g2)/2)/(g2-g1)),2.4),front=.8,back=.24;
  const C=[];const add=(a,zb,zt,m)=>C.push({a,zb,zt,m});for(const a of[0,.16,.32,.48,.62,.73])add(a,0,0,'w');add(front-.03,0,0,'b');for(const a of[front,.88,.95])add(a,0,0,'p');
  const s0=g3-bf,t0=g2-tf,s1=g0+br,t1=g1+tr;add(1,s0,t0,'p');let pz0=s0-.05,pt0=t0-.03;for(const[zb,zt,m]of k.side){if(m==='g'){add(1.5,pz0,pt0,'b');for(const t of[.0,.33,.66])add(1.5,mix(pz0-.022,zb+.022,t),mix(pt0-.02,zt+.02,t),'g');add(1.5,zb+.022,zt+.02,'b')}else add(1.5,pz0,pt0,m);pz0=zb;pt0=zt}
  add(1.5,pz0,pt0,'p');for(const t of[.35,.7])add(1.5,mix(pz0,s1,t),mix(pt0,t1,t),'p');for(const a of[2,2.08,2.16])add(a,s1,t1,'p');add(2+back,0,0,'b');for(const a of[2+back+.03,2.4,2.55,2.7,2.85,3])add(a,0,0,'r');
  const VS=[0,.035,.07,.25,.45,.65,.8,.865,.9,.95,1],gp=(c,v)=>{const side=c.a>=1&&c.a<=2,b=side?[bw,c.zb]:loop(c.a,bw,g3,g0,bf,br,2.3,2.6),t=side?[rw,c.zt]:loop(c.a,rw,g2,g1,tf,tr,2.3,2.6),y0=deckY(b[0],b[1])-.02,y1=yr(t[1]),e=v>.9?(v-.9)*.25:0,q=bow*Math.sin(Math.PI*v);
    const nx=side?1:c.a<1?Math.sin(c.a*1.571):Math.cos((c.a-2)*1.571),nz=side?0:c.a<1?Math.cos(c.a*1.571):-Math.sin((c.a-2)*1.571);return new V(mix(b[0],t[0],v)+nx*(q-e*.6),mix(y0,y1,v),mix(b[1],t[1],v)+nz*(q-e*.6))};
  const cols=[...C.slice(1).reverse().map(c=>[c,-1]),...C.map(c=>[c,1])],nC=C.length-1;
  const what=(c,j)=>{let m=c.m;if(k.box&&c.a>2)return c.a>=2.4&&c.a<2.8?(j>=2&&j<=5?'glass|#fff':j===1||j===6?'rubber|'+DARK:paint):paint;if(m==='p')return paint;const g=j>=2&&j<=6;if(m==='b')return j>=1&&j<=7?'rubber|'+DARK:paint;if(j<1)return paint;if(j===1&&k.trim&&m==='g')return'chrome|#d3d7da';if(m==='w')return j<=7?(j===1||j===7?'rubber|'+DARK:'glass|#fff'):paint;if(g)return'glass|#fff';return j<=7?'rubber|'+DARK:paint};
  sheet(gb,cols.map(([c,s])=>VS.map(v=>mir(gp(c,v),s))),(i,j)=>what(C[i<nC?nC-1-i:i-nC],j),new V(0,k.H*.7,(g0+g3)/2));
  sheet(gb,C.map(c=>{const e=gp(c,1);return lin(-1,1,8).map(u=>new V(e.x*u,e.y+.05*(e.x/rw)**2*(1-Math.abs(u)**2.6),e.z))}),paint,new V(0,0,0));
  {const wz=g3-.02;for(const x of[-.42,.18]){const a=new V(x,deckY(x,wz)+.03,wz-.04),b=gp({a:x<0?.1:.5},.16);gb.tube('rubber',BLACK,[[a.x,a.y,a.z],[x+.3,a.y+.035,a.z-.05],[x+.52,a.y+.03,a.z-.075]],.007,8,5)}} // wipers
  for(const s of[-1,1]){const z=s0-.16,y=top(z)+.1,x=bw+.15;gb.rb('rubber',BLACK,s*(x-.1),y-.055,z,.16,.03,.07,.012);gb.rb(k.box||k.clad?'rubber':'paint',k.box||k.clad?'#232629':color,s*x,y,z,.2,k.W>1.95?.21:.145,.13,.055);gb.rb('glass','#fff',s*x,y,z-.066,.15,k.W>1.95?.15:.1,.014,.005)}
  if(k.rails)for(const s of[-1,1]){const x=rw-.06,y=z=>yr(z)+.075;gb.tube('rubber','#22262a',lin(t0-.05,t1+.1,8).map((z,i)=>[s*x,y(z)-(i===0||i===8?.045:0),z]),.017,24,7)}
  if(!k.box&&!k.bed)gb.rb('paint',color,0,yr(g1+.2)+.06,g1+.22,.035,.06,.14,.016);
  if(k.H>1.4&&g1<-h+.9&&!k.box)gb.rb('paint',color,0,yr(g1)+.006,g1-.005,rw*1.42,.034,.17,.012,-.16); // lip over the tailgate glass
  if(k.bed){ // open load bed: capped rails, liner and tailgate
    const bz=-h+.1,fl=.82,iw=hw-.17,e=edge(aOf(-2)),y=e.y,len=cut-bz,cz=(cut+bz)/2;const bs=A.filter(a=>plan(a)[1]<cut+.02);sheet(gb,[...bs.map(a=>edge(a)).map(p=>[p,new V(Math.min(p.x,iw),y,Math.max(p.z,bz))])],paint,new V(0,0,cz));sheet(gb,[...bs.map(a=>edge(a)).map(p=>[new V(-p.x,p.y,p.z),new V(-Math.min(p.x,iw),y,Math.max(p.z,bz))])],paint,new V(0,0,cz));
    gb.box('rubber','#1d2022',0,fl,cz,iw*2,.03,len);for(const s of[-1,1]){gb.box('rubber','#25282b',s*(iw+.012),(fl+y)/2,cz,.03,y-fl,len);gb.box('rubber','#25282b',s*(iw-.09),fl+.1,axles[1],.2,.2,ra*1.7);gb.rb('rubber',BLACK,s*(iw+.05),y+.008,cz,.1,.022,len,.008)}gb.box('rubber','#25282b',0,(fl+y)/2,bz-.012,iw*2,y-fl,.03);gb.box('paint',color,0,(fl+y)/2,cut+.015,hw*2-.2,y-fl,.05);for(let i=0;i<9;i++)gb.box('rubber','#2b2f32',-iw+.12+i*(iw*2-.24)/8,fl+.02,cz,.05,.015,len-.05);
    gb.rb('rubber',BLACK,0,y-.1,-h-.006,.2,.05,.02,.006)}
  if(k.box){line(lin(k.sill+.2,top(-h)-.01,5).map(y=>({p:skin(3,y,.004),n:new V(0,0,-1)})),.014);line(lin(0,.93,8).map(v=>{const p=gp({a:3},v);p.z-=.004;return{p,n:new V(0,0,-1)}}),.014);gb.rb('rubber',BLACK,.1,top(-h)-.16,skin(3,1,0).z-.012,.05,.16,.025,.008);gb.rb('rubber','#232629',0,k.sill+.1,-h-.03,k.W*.86,.1,.12,.02)} // back doors, handle, step
  const g=gb.build(),wheels=[],wm=wheel(k),tw=k.W>1.95?.26:.215;for(const s of[-1,1])for(const z of axles){const w=wm.clone();w.position.set(s*(hw-tw/2-.035),k.wr,z);if(s<0)w.rotation.y=Math.PI;g.add(w);wheels.push(w)}
  if(k.box){const c=document.createElement('canvas');c.width=512;c.height=160;const x=c.getContext('2d');x.fillStyle='#f0a321';x.fillRect(0,0,512,160);x.fillStyle='#22262a';x.font='800 78px system-ui';x.textAlign='center';x.fillText('PartsBay',256,86);x.font='600 34px system-ui';x.fillText('probably on time',256,132);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;const m=new THREE.MeshStandardMaterial({map:t,roughness:.4}),d=1.85;const zc=-1.1,pa=gp({a:1.5,zb:zc,zt:zc},.25),pb=gp({a:1.5,zb:zc,zt:zc},.75);for(const s of[-1,1]){const p=new THREE.Mesh(new THREE.PlaneGeometry(2.5,.78),m);p.position.set(s*((pa.x+pb.x)/2+bow*.35+.006),(pa.y+pb.y)/2,zc);p.rotation.set(0,s*Math.PI/2,0);p.rotateX(-Math.atan2(pa.x-pb.x,pb.y-pa.y));g.add(p)}}
  return{g,wheels,k:{L:k.L,W:k.W,roof:k.H,g:k.g},wr:k.wr};
}
