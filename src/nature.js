import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {M,tex,uniforms,rng,prep,cylGeo} from './gfx.js';
import {staticCyl} from './physics.js';
import {STREET_TREES,YARD_TREES,SCRAP} from './layout.js';
import {MASK,bushes,hard} from './world.js';
export const trees=[];
const V=THREE.Vector3;let leafMat,variants,scene;
const WIND=`
  #ifdef USE_INSTANCING
  vec3 ip=vec3(instanceMatrix[3][0],0.,instanceMatrix[3][2]);
  #else
  vec3 ip=vec3(0.);
  #endif
  float wp=dot(ip,vec3(.31,0.,.23))+position.x*.35+position.z*.3;
  float wa=smoothstep(1.,9.,position.y)*.11+.012;
  transformed+=vec3(sin(uTime*1.3+wp),sin(uTime*2.1+wp*1.7)*.35,cos(uTime*1.1+wp*1.2))*wa+vec3(sin(uTime*4.+position.y*3.+position.x*5.))*wa*.12;`;
function makeLeafMat(){
  const m=new THREE.MeshStandardMaterial({map:tex('leaves',true,false),alphaTest:.42,side:THREE.DoubleSide,roughness:.72,vertexColors:true,envMapIntensity:.85});
  m.onBeforeCompile=s=>{s.uniforms.uTime=uniforms.uTime;s.uniforms.uSunW=uniforms.uSun;
    s.vertexShader='uniform float uTime;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>'+WIND);
    s.fragmentShader='uniform vec3 uSunW;\n'+s.fragmentShader
      .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n normal=normalize(vNormal);')
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      { vec3 sv=normalize((viewMatrix*vec4(uSunW,0.)).xyz); float back=pow(saturate(dot(normalize(vViewPosition),-sv)),2.)*.5+.12;
        reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.05,1.15,.4)*back*.55; }`)};
  return m;
}
function limb(out,a,b,r0,r1,seg){const d=new V().subVectors(b,a),L=d.length(),g=prep(cylGeo(r1,r0,L,seg,true),'#cbbfb0');const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/1.5,uv.getY(i)/1.5);
  g.applyMatrix4(new THREE.Matrix4().compose(a.clone().addScaledVector(d,.5),new THREE.Quaternion().setFromUnitVectors(new V(0,1,0),d.normalize()),new V(1,1,1)));out.push(g)}
function card(out,p,size,c,r,centre,hue){
  const g=prep(new THREE.PlaneGeometry(size,size),new THREE.Color().setHSL(hue[0]+(r()-.5)*.03,hue[1],hue[2]*(.82+r()*.36)));
  const q=new THREE.Quaternion().setFromEuler(new THREE.Euler((r()-.5)*2.4,r()*6.28,(r()-.5)*2.4));g.applyMatrix4(new THREE.Matrix4().compose(p,q,new V(1,1,1)));
  const P=g.attributes.position,N=g.attributes.normal,v=new V();for(let i=0;i<P.count;i++){v.fromBufferAttribute(P,i).sub(centre);v.y=v.y*1.1+.6;v.normalize();N.setXYZ(i,v.x,v.y,v.z)}out.push(g);
}
function makeTree(seed,H,W,hue){
  const r=rng(seed),wood=[],leaf=[],tips=[];const th=H*.27;
  const base=new V(),top=new V((r()-.5)*.3,th,(r()-.5)*.3);limb(wood,new V(0,-.15,0),new V(top.x*.1,.45,0),.46,.29,12);limb(wood,new V(top.x*.1,.45,0),top,.29,.23,12);
  const grow=(p,dir,len,rad,d)=>{const e=p.clone().addScaledVector(dir,len);limb(wood,p,e,rad,rad*.66,d>2?9:6);if(d<3)tips.push(e.clone(),p.clone().lerp(e,.55));if(d===0)return;
    const n=d>2?3:2;for(let i=0;i<n;i++){const a=i/n*6.28+r()*1.6,s=.55+r()*.4;const nd=dir.clone().add(new V(Math.cos(a)*s,.12+r()*.2,Math.sin(a)*s)).normalize();grow(e,nd,len*(.66+r()*.16),rad*.62,d-1)}};
  for(let i=0;i<4;i++){const a=i/4*6.28+r();grow(top,new V(Math.cos(a)*W,1.05,Math.sin(a)*W).normalize(),H*.19,.15,3)}grow(top,new V(.05,1,.05).normalize(),H*.25,.19,3);
  const box=new THREE.Box3().setFromPoints(tips),c=box.getCenter(new V());c.y-=H*.08;
  for(const t of tips){if(t.y<th*1.05)continue;card(leaf,t.clone().add(new V((r()-.5)*.7,(r()-.3)*.6,(r()-.5)*.7)),2.1+r()*1.1,0,r,c,hue)}
  return{wood:mergeGeometries(wood),leaf:mergeGeometries(leaf),H}
}
const dm=new THREE.Object3D();
function setTree(t){dm.position.set(t.x,0,t.z);dm.rotation.set(0,t.ry,0);dm.scale.setScalar(Math.max(.0001,t.s*t.g));dm.updateMatrix();const v=variants[t.v];v.iw.setMatrixAt(t.i,dm.matrix);v.il.setMatrixAt(t.i,dm.matrix);v.iw.instanceMatrix.needsUpdate=v.il.instanceMatrix.needsUpdate=true}
export function buildNature(sc,maskTex,q){
  scene=sc;leafMat=makeLeafMat();const r=rng(5);
  variants=[[11,10.5,.75,[.25,.12,.92]],[23,9.4,.95,[.2,.2,.9]],[37,11.6,.62,[.29,.12,.84]]].map(a=>makeTree(...a));
  const list=[...STREET_TREES.map(t=>({...t,chop:true})),...YARD_TREES.map(t=>({...t,chop:true}))];
  for(let i=0;i<150;i++){const s=i%2?1:-1,x=-150+r()*300,z=s*(66+r()*18);list.push({x,z})}
  for(let i=0;i<46;i++){const e=i%2?1:-1;list.push({x:e*(107+r()*30)+(e>0?6:0),z:(i%4<2?-1:1)*(7+r()*50)})}
  for(let i=0;i<14;i++)list.push({x:66+r()*38,z:-12-r()*36});
  const per=variants.map(()=>[]),far=variants.map(()=>[]);list.forEach((t,k)=>{t.v=Math.floor(r()*3);t.ry=r()*6.28;t.s=t.chop?.82+r()*.16:.85+r()*.45;t.g=1;t.hp=5;t.state='up';t.i=(t.chop?per:far)[t.v].push(t)-1;t.id=k;if(t.chop){trees.push(t);t.col=staticCyl(t.x,1.6,t.z,.3*t.s,3.2);t.col.userTree=t}});
  variants.forEach((v,k)=>{v.iw=new THREE.InstancedMesh(v.wood,M.bark,per[k].length);v.il=new THREE.InstancedMesh(v.leaf,leafMat,per[k].length);for(const m of[v.iw,v.il]){m.castShadow=m.receiveShadow=true;m.frustumCulled=false;sc.add(m)}
    const fw=new THREE.InstancedMesh(v.wood,M.bark,far[k].length),fl=new THREE.InstancedMesh(v.leaf,leafMat,far[k].length);far[k].forEach((t,i)=>{dm.position.set(t.x,0,t.z);dm.rotation.set(0,t.ry,0);dm.scale.setScalar(t.s);dm.updateMatrix();fw.setMatrixAt(i,dm.matrix);fl.setMatrixAt(i,dm.matrix)});for(const m of[fw,fl]){m.computeBoundingSphere();sc.add(m)}});
  trees.forEach(setTree);
  // bushes
  const bl=[],br=rng(9);for(let i=0;i<34;i++){const a=br()*6.28,e=br()*1.5,R=.52;card(bl,new V(Math.cos(a)*Math.cos(e)*R,.42+Math.sin(e)*R*.9,Math.sin(a)*Math.cos(e)*R),.85,0,br,new V(0,.1,0),[.27,.2,.72])}
  const bm=new THREE.InstancedMesh(mergeGeometries(bl),leafMat,bushes.length);bushes.forEach(([x,z,s,y],i)=>{dm.position.set(x,y||0,z);dm.rotation.set(0,i*1.7,0);dm.scale.setScalar(s);dm.updateMatrix();bm.setMatrixAt(i,dm.matrix)});bm.castShadow=bm.receiveShadow=true;bm.frustumCulled=false;sc.add(bm);
  buildGrass(sc,maskTex,q);fallen(sc,r,q);
}
function buildGrass(sc,maskTex,q){
  const S=q.grassSize,n=q.grass;if(!n)return;
  const a=new THREE.PlaneGeometry(.42,.2).translate(0,.095,0),b=a.clone().rotateY(1.57),g0=mergeGeometries([a,b]);
  const g=new THREE.InstancedBufferGeometry();g.index=g0.index;g.setAttribute('position',g0.attributes.position);g.setAttribute('uv',g0.attributes.uv);
  const N=new Float32Array(g0.attributes.position.count*3);for(let i=0;i<N.length;i+=3)N[i+1]=1;g.setAttribute('normal',new THREE.BufferAttribute(N,3));
  const o=new Float32Array(n*4);for(let i=0;i<n;i++){o[i*4]=Math.random()*S;o[i*4+1]=Math.random()*S;o[i*4+2]=Math.random()*6.28;o[i*4+3]=.65+Math.random()*.75}g.setAttribute('off',new THREE.InstancedBufferAttribute(o,4));g.instanceCount=n;
  const m=new THREE.MeshStandardMaterial({map:tex('tuft',true,false),alphaTest:.35,side:THREE.DoubleSide,roughness:.9,envMapIntensity:.9});
  m.onBeforeCompile=s=>{s.uniforms.uTime=uniforms.uTime;s.uniforms.uCam=uniforms.uCam;s.uniforms.uMask={value:maskTex};
    s.vertexShader=`uniform float uTime;uniform vec3 uCam;uniform sampler2D uMask;attribute vec4 off;varying vec3 vTint;\n`+s.vertexShader.replace('#include <begin_vertex>',`
     vec2 w=uCam.xz+mod(off.xy-uCam.xz,${S.toFixed(1)})-${(S/2).toFixed(1)};
     vec2 mu=(w-vec2(${MASK.x0}.,${MASK.z0}.))/vec2(${MASK.w}.,${MASK.h}.);
     float k=texture2D(uMask,mu).r; float ds=distance(w,uCam.xz); float hs=step(.5,k)*off.w*(1.-smoothstep(${(S*.36).toFixed(1)},${(S*.49).toFixed(1)},ds));
     if(mu.x<0.||mu.x>1.||mu.y<0.||mu.y>1.)hs=0.;
     float patchy=sin(w.x*.61+sin(w.y*.43)*1.7)*sin(w.y*.53+w.x*.21); hs*=.86+.3*patchy;
     float ca=cos(off.z),sa=sin(off.z); vec3 transformed=vec3(position.x*ca-position.z*sa,position.y,position.x*sa+position.z*ca)*vec3(min(hs*1.6,1.),hs,min(hs*1.6,1.));
     float bend=position.y*position.y*22.; transformed.x+=sin(uTime*1.7+w.x*.6+w.y*.35)*.035*bend; transformed.z+=cos(uTime*1.3+w.y*.7)*.022*bend;
     transformed.xz+=w; transformed.y-=.012; vTint=mix(vec3(.80,.86,.62),vec3(1.12,1.08,.86),.5+.5*patchy)*(.86+.2*fract(off.z*7.));`);
    s.fragmentShader='varying vec3 vTint;\n'+s.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n diffuseColor.rgb*=vTint;').replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n normal=normalize(vNormal);')};
  const me=new THREE.Mesh(g,m);me.frustumCulled=false;me.receiveShadow=true;sc.add(me);
}
function surfaceY(x,z){if(Math.abs(z)<4)return -.072;for(const h of hard)if(x>h[0]&&x<h[2]&&z>h[1]&&z<h[3]){if(h[4]==='house'||h[4]==='porch')return null;if(z>35&&z<44.4&&x>2.6&&x<11)return .168;return .04}return .075}
function fallen(sc,r,q){
  const g=new THREE.PlaneGeometry(1,1,2,2).rotateX(-Math.PI/2),p=g.attributes.position;for(let i=0;i<9;i++)p.setY(i,(Math.abs(p.getX(i))+Math.abs(p.getZ(i)))*.13);g.computeVertexNormals();
  const n=q.leaves,m=new THREE.MeshStandardMaterial({map:tex('fallen',true,false),alphaTest:.5,side:THREE.DoubleSide,roughness:.8});
  const mats=[0,1,2,3].map(k=>{const gg=g.clone(),uv=gg.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,(uv.getX(i)+(k%2))/2,(uv.getY(i)+(k>>1))/2);const im=new THREE.InstancedMesh(gg,m,Math.ceil(n/4));im.receiveShadow=true;im.frustumCulled=false;let c=0,guard=0;
    while(c<im.count&&guard++<n*3){const t=trees[Math.floor(r()*trees.length)],a=r()*6.28,d=Math.pow(r(),.7)*8.5;let x=t.x+Math.cos(a)*d,z=t.z+Math.sin(a)*d;if(r()<.24){x=-12+r()*24;z=27+r()*20}else if(r()<.12){x=6+r()*4;z=8+r()*22}const y=surfaceY(x,z);if(y===null)continue;dm.position.set(x,y,z);dm.rotation.set((r()-.5)*.5,r()*6.28,(r()-.5)*.5);dm.scale.setScalar(.13+r()*.11);dm.updateMatrix();im.setMatrixAt(c++,dm.matrix)}
    im.count=c;sc.add(im)});
}
// ---------- particles
let fxm,fx=[];const FN=220,fc=new THREE.Color();
export function initFx(sc){fxm=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),new THREE.MeshStandardMaterial({side:THREE.DoubleSide,roughness:.9}),FN);fxm.frustumCulled=false;dm.position.set(0,-50,0);dm.scale.setScalar(.001);dm.updateMatrix();for(let i=0;i<FN;i++){fxm.setMatrixAt(i,dm.matrix);fxm.setColorAt(i,fc.set('#fff'))}sc.add(fxm)}
let fi=0;
export function burst(x,y,z,n,color,spread=1,size=.06,up=2){for(let k=0;k<n;k++){const i=fi++%FN;fx[i]={x:x+(Math.random()-.5)*spread*.5,y:y+(Math.random()-.5)*spread*.5,z:z+(Math.random()-.5)*spread*.5,vx:(Math.random()-.5)*3*spread,vy:Math.random()*up,vz:(Math.random()-.5)*3*spread,s:size*(.5+Math.random()),t:1.4+Math.random(),r:Math.random()*6,d:spread>1.5?2:.3};fxm.setColorAt(i,fc.set(Array.isArray(color)?color[k%color.length]:color));}fxm.instanceColor.needsUpdate=true}
export function updateFx(dt){let any=false;for(let i=0;i<FN;i++){const f=fx[i];if(!f)continue;any=true;f.t-=dt;f.vy-=9*dt;const k=Math.exp(-f.d*dt);f.vx*=k;f.vz*=k;f.vy*=k;f.x+=f.vx*dt;f.y=Math.max(.05,f.y+f.vy*dt);f.z+=f.vz*dt;f.r+=dt*5;dm.position.set(f.x,f.y,f.z);dm.rotation.set(f.r,f.r*1.3,0);dm.scale.setScalar(f.t>0?f.s*Math.min(1,f.t*2):.0001);dm.updateMatrix();fxm.setMatrixAt(i,dm.matrix);if(f.t<=0)fx[i]=null}if(any)fxm.instanceMatrix.needsUpdate=true}
// ---------- chopping
const falling=[];
export const TREE_COL=()=>['#5f7a2c','#7d9438','#4c6424','#a08a34'];
export function chopTree(t,from){ // returns 'hit' | 'fell'
  t.hp--;const a=Math.atan2(from.x-t.x,from.z-t.z);burst(t.x+Math.sin(a)*.35,1,t.z+Math.cos(a)*.35,8,['#d8b27c','#b98d58','#6d5a48'],.7,.05);burst(t.x,5.5,t.z,5,TREE_COL(),2.4,.13,.2);
  t.shake=.35;if(t.hp>0)return'hit';
  t.state='falling';const v=variants[t.v],g=new THREE.Group(),w=new THREE.Mesh(v.wood,M.bark),l=new THREE.Mesh(v.leaf,leafMat);for(const m of[w,l]){m.castShadow=true;g.add(m)}
  g.position.set(t.x,.35,t.z);g.scale.setScalar(t.s*t.g);const piv=new THREE.Group();piv.position.copy(g.position);g.position.set(0,-.35,0);g.rotation.y=t.ry;piv.add(g);scene.add(piv);
  t.col.setEnabled(false);t.g=0;setTree(t);
  if(!t.stump){t.stump=new THREE.Group();const s=new THREE.Mesh(prep(new THREE.CylinderGeometry(.28,.42,.4,14),'#a89b8b'),M.bark),c=new THREE.Mesh(prep(new THREE.CircleGeometry(.275,18).rotateX(-1.5708),'#fff'),M.wood);c.position.y=.202;s.castShadow=s.receiveShadow=c.receiveShadow=true;t.stump.add(s,c);t.stump.position.set(t.x,.2,t.z);t.stump.scale.setScalar(t.s);scene.add(t.stump)}t.stump.visible=true;
  falling.push({t,piv,a:0,v:.12,ax:new V(Math.cos(a),0,-Math.sin(a)).multiplyScalar(-1),dir:[-Math.sin(a),-Math.cos(a)],k:0});return'fell';
}
export function replant(t){if(t.state!=='stump')return;t.state='growing';t.g=.1;t.stump.visible=false;t.hp=5;t.col.setEnabled(true);setTree(t);burst(t.x,.2,t.z,10,['#6b4f36','#4e3b29'],.6,.06)}
export const treeHooks={down:null};
export function updateNature(dt){
  for(let i=falling.length-1;i>=0;i--){const f=falling[i];if(f.a<1.5){f.v+=dt*1.5*Math.sin(f.a+.12);f.a=Math.min(1.5,f.a+f.v*dt);f.piv.quaternion.setFromAxisAngle(f.ax,f.a);if(f.a>=1.5){const L=variants[f.t.v].H*f.t.s*.6;for(let k=0;k<4;k++)burst(f.t.x+f.dir[0]*L*(.5+k*.2),1,f.t.z+f.dir[1]*L*(.5+k*.2),18,TREE_COL(),2.4,.17,3);treeHooks.thud?.(f.t)}}
    else{f.k+=dt;if(f.k>.9){scene.remove(f.piv);falling.splice(i,1);f.t.state='stump';f.t.down=0;treeHooks.down?.(f.t,f.dir)}}}
  for(const t of trees){
    if(t.shake>0){t.shake-=dt;dm.position.set(t.x,0,t.z);const s=Math.max(0,t.shake)*.05;dm.rotation.set(Math.sin(t.shake*50)*s,t.ry,Math.cos(t.shake*43)*s);dm.scale.setScalar(t.s*t.g);if(t.g>0){dm.updateMatrix();const v=variants[t.v];v.iw.setMatrixAt(t.i,dm.matrix);v.il.setMatrixAt(t.i,dm.matrix);v.iw.instanceMatrix.needsUpdate=v.il.instanceMatrix.needsUpdate=true}}
    if(t.state==='stump'){t.down+=dt;if(t.down>45)replant(t)}
    else if(t.state==='growing'){t.g=Math.min(1,t.g+dt/70);setTree(t);if(t.g>=1)t.state='up'}
  }
}
