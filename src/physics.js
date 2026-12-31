import RAPIER from '@dimforge/rapier3d-compat';
export {RAPIER};
export let world;
const G=(m,f)=>(m<<16|f)>>>0;
export const GRP={STATIC:G(1,0xffff),PART:G(2,0xffff),PLAYER:G(4,0xffff),WHEEL:G(2,0xffff),CAR:G(8,0xffff)};
export async function initPhysics(){await RAPIER.init();world=new RAPIER.World({x:0,y:-9.81,z:0});return world}
export function staticBox(x,y,z,sx,sy,sz,ry=0,rx=0,rz=0){
  const d=RAPIER.ColliderDesc.cuboid(sx/2,sy/2,sz/2).setTranslation(x,y,z).setFriction(.9).setCollisionGroups(GRP.STATIC);
  if(rx||ry||rz){const cx=Math.cos(rx/2),s1=Math.sin(rx/2),cy=Math.cos(ry/2),s2=Math.sin(ry/2),cz=Math.cos(rz/2),s3=Math.sin(rz/2);
    d.setRotation({x:s1*cy*cz+cx*s2*s3,y:cx*s2*cz-s1*cy*s3,z:cx*cy*s3-s1*s2*cz,w:cx*cy*cz+s1*s2*s3})} // YXZ order
  return world.createCollider(d);
}
export function staticCyl(x,y,z,r,h){return world.createCollider(RAPIER.ColliderDesc.cylinder(h/2,r).setTranslation(x,y,z).setCollisionGroups(GRP.STATIC))}
