import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
const urls=import.meta.glob('./tex/*.webp',{eager:true,query:'?url',import:'default'});
export const manager=new THREE.LoadingManager();
const loader=new THREE.TextureLoader(manager);
export const uniforms={uTime:{value:0},uCam:{value:new THREE.Vector3()},uSun:{value:new THREE.Vector3(-.52,.62,-.48).normalize()}};
let aniso=8;
export function tex(n,srgb=true,rep=true){
  const t=loader.load(urls[`./tex/${n}.webp`]);if(srgb)t.colorSpace=THREE.SRGBColorSpace;
  if(rep)t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=aniso;return t;
}
// tile = metres covered by one texture repeat
const T={};export const M={};
const def=(n,tile,o)=>{T[n]=tile;M[n]=new THREE.MeshStandardMaterial({vertexColors:true,...o});M[n].name=n;return M[n]};
const pbr=(n,ns=1)=>({map:tex(n),normalMap:tex(n+'_n',false),normalScale:new THREE.Vector2(ns,ns)});
function macro(m,scale,amt){ // break up visible tiling by re-sampling the map at a large scale
  m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
  { vec3 mc=texture2D(map,vMapUv*${scale.toFixed(4)}).rgb; vec3 av=textureLod(map,vMapUv,9.).rgb; diffuseColor.rgb*=mix(vec3(1.),clamp(mc/max(av,vec3(.02)),.5,1.6),${amt.toFixed(2)}); }`)};
  m.customProgramCacheKey=()=>'macro'+scale+amt;
}
export function initMaterials(maxAniso){
  aniso=Math.min(8,maxAniso);
  macro(def('lawn',3.2,{...pbr('lawn',.9),roughness:.95}),.083,.7);
  macro(def('asphalt',4,{...pbr('asphalt',.8),roughness:.88}),.11,.8);
  macro(def('concrete',3,{...pbr('concrete',.8),roughness:.86}),.13,.6);
  macro(def('dirt',4,{...pbr('dirt',1),roughness:.97}),.12,.6);
  def('siding',1.36,{...pbr('siding',1),roughness:.62});
  def('shingle',2.4,{...pbr('shingle',1),roughness:.9});
  def('brick',1.2,{...pbr('brick',1),roughness:.9});
  def('wood',1.1,{...pbr('wood',.7),roughness:.72});
  def('osb',1.6,{...pbr('osb',.6),roughness:.8});
  def('bark',1.5,{...pbr('bark',1.4),roughness:.95});
  def('metal',1.5,{...pbr('metal',.4),roughness:.38,metalness:.85});
  def('rust',1.4,{...pbr('rust',.8),roughness:.75,metalness:.35});
  def('trim',1,{roughness:.42});           // painted wood / vinyl
  def('plastic',1,{roughness:.5});
  def('rubber',1,{roughness:.9});
  def('paint',1,{roughness:.28,metalness:.35}); // powder-coat
  def('chrome',1,{roughness:.14,metalness:1});
  def('fabric',1.1,{roughness:1,normalMap:tex('dirt_n',false),normalScale:new THREE.Vector2(.35,.35)});
  def('plaster',3,{roughness:.93,envMapIntensity:.42});
  def('floor',1.3,{...pbr('wood',.35),roughness:.42,envMapIntensity:.4});
  def('glow',1,{emissive:'#fff1cf',emissiveIntensity:2.2});
  T.glass=1;M.glass=new THREE.MeshStandardMaterial({color:'#121b22',roughness:.04,metalness:.55,envMapIntensity:1.5});
  T.pane=1;M.pane=new THREE.MeshStandardMaterial({color:'#dfeef2',roughness:.03,metalness:.1,transparent:true,opacity:.14,depthWrite:false});
}
const _c=new THREE.Color();
export function prep(g,color='#fff'){ // normalise a geometry so it can be merged
  if(g.index)g=g.toNonIndexed();
  for(const k of Object.keys(g.attributes))if(!['position','normal','uv'].includes(k))g.deleteAttribute(k);
  const n=g.attributes.position.count,a=new Float32Array(n*3);_c.set(color);
  for(let i=0;i<n;i++){a[i*3]=_c.r;a[i*3+1]=_c.g;a[i*3+2]=_c.b}
  g.setAttribute('color',new THREE.BufferAttribute(a,3));return g;
}
export function boxGeo(sx,sy,sz,grain){ // UVs in metres
  const g=new THREE.BoxGeometry(sx,sy,sz),uv=g.attributes.uv,p=g.attributes.position;
  const ax=grain||(sy>sx&&sy>sz?'y':sz>sx?'z':'x');
  for(let f=0;f<6;f++)for(let v=0;v<4;v++){
    const i=f*4+v,x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    let u,w,ua,wa;if(f<2){u=z;w=y;ua='z';wa='y'}else if(f<4){u=x;w=z;ua='x';wa='z'}else{u=x;w=y;ua='x';wa='y'}
    if(grain!=='n'&&wa===ax)[u,w]=[w,u];uv.setXY(i,u,w);
  }return g;
}
export const cylGeo=(r0,r1,h,seg=20,open=false)=>{const g=new THREE.CylinderGeometry(r0,r1,h,seg,1,open),uv=g.attributes.uv,n=g.attributes.normal;
  for(let i=0;i<uv.count;i++)if(Math.abs(n.getY(i))<.9)uv.setXY(i,uv.getY(i)*h,uv.getX(i)*Math.PI*2*Math.max(r0,r1));else uv.setXY(i,uv.getX(i)*r0*2,uv.getY(i)*r0*2);return g};
const _m=new THREE.Matrix4(),_q=new THREE.Quaternion(),_e=new THREE.Euler(),_p=new THREE.Vector3(),_s=new THREE.Vector3(1,1,1);
export const mat4=(x,y,z,rx=0,ry=0,rz=0)=>new THREE.Matrix4().compose(_p.set(x,y,z),_q.setFromEuler(_e.set(rx,ry,rz,'YXZ')),_s);
export class GB{ // geometry batcher: one mesh per material
  constructor(base){this.g={};this.base=base||new THREE.Matrix4()}
  add(mat,geo,color,m,uoff){geo=prep(geo,color);
    const uv=geo.attributes.uv,k=1/(T[mat]||1);
    for(let i=0;i<uv.count;i++)uv.setXY(i,(uv.getX(i)+(uoff?uoff[0]:0))*k,(uv.getY(i)+(uoff?uoff[1]:0))*k);
    if(m)geo.applyMatrix4(m);geo.applyMatrix4(this.base);(this.g[mat]??=[]).push(geo);return this}
  box(mat,color,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0,grain){return this.add(mat,boxGeo(sx,sy,sz,grain),color,mat4(x,y,z,rx,ry,rz),grain==='n'?[sz>sx?z:x,y]:[(x*1.7+z*2.3)%5,(y*3.1+x)%5])}
  cyl(mat,color,x,y,z,r0,r1,h,seg=20,rx=0,ry=0,rz=0){return this.add(mat,cylGeo(r0,r1,h,seg),color,mat4(x,y,z,rx,ry,rz))}
  sph(mat,color,x,y,z,r,sx=1,sy=1,sz=1,seg=16){return this.add(mat,new THREE.SphereGeometry(r,seg,Math.ceil(seg*.7)).scale(sx,sy,sz),color,mat4(x,y,z))}
  tor(mat,color,x,y,z,r,t,rx=0,ry=0,rz=0,arc=6.2832,seg=28){return this.add(mat,new THREE.TorusGeometry(r,t,10,seg,arc),color,mat4(x,y,z,rx,ry,rz))}
  build(cast=true,recv=true){const G=new THREE.Group();for(const k in this.g){const me=new THREE.Mesh(mergeGeometries(this.g[k]),M[k]);me.castShadow=cast&&k!=='pane';me.receiveShadow=recv;me.userData.mat=k;G.add(me)}return G}
}
// ---------- sky + image based light
export function makeSky(renderer,scene){
  const mat=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms:{uSun:uniforms.uSun,uTime:uniforms.uTime,uEnv:{value:0}},
  vertexShader:`varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}`,
  fragmentShader:`varying vec3 d;uniform vec3 uSun;uniform float uTime,uEnv;
  float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
  void main(){vec3 v=normalize(d);float y=max(v.y,0.);
   vec3 c=mix(vec3(.60,.71,.82),vec3(.13,.28,.55),pow(y,.52));
   float s=max(dot(v,uSun),0.);c+=vec3(1.,.82,.58)*(pow(s,7.)*.16+pow(s,90.)*.35);
   if(v.y>.01){vec2 p=v.xz/(v.y+.16)*1.25+uTime*.0035;float f=fb(p+fb(p*1.7)*.35);float cl=smoothstep(.47,.76,f);
     float sh=fb(p+uSun.xz*.22);vec3 cc=mix(vec3(1.02,1.,.97),vec3(.60,.65,.72),smoothstep(.35,.8,sh));cc+=vec3(1.,.8,.5)*pow(s,6.)*.35;
     c=mix(c,cc,cl*.86*smoothstep(.01,.16,v.y));}
   c+=vec3(1.,.93,.8)*smoothstep(.9994,.9998,s)*mix(14.,0.,uEnv);
   if(v.y<0.)c=mix(c,vec3(.17,.20,.11),smoothstep(0.,-.12,v.y)*uEnv);
   gl_FragColor=vec4(c,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`});
  const sky=new THREE.Mesh(new THREE.SphereGeometry(300,32,20),mat);sky.frustumCulled=false;sky.renderOrder=-1;
  const es=new THREE.Scene();mat.uniforms.uEnv.value=1;es.add(sky);
  const pm=new THREE.PMREMGenerator(renderer);scene.environment=pm.fromScene(es,0,.1,1000).texture;pm.dispose();
  mat.uniforms.uEnv.value=0;scene.add(sky);scene.environmentIntensity=.62;
  scene.fog=new THREE.Fog('#a9bccb',55,250);return sky;
}
export const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
