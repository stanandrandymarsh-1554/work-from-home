// World layout in metres. Road runs along X; the player's lot is on the south (+Z) side.
export const ROAD_W=4, VERGE=6.4, WALK=8, FRONT=17, BACK=27, YARD=47, LOT=24, END=118;
export const FLOOR=.5;
const L=(i,x,s,name,color,style,extra={})=>({i,x,s,name,color,...style,...extra});
export const LOTS=[
  L(0,0,1,'You','#5d6b80',{storeys:1},{player:true}),
  L(1,-24,1,'Brenda','#d9d4c5',{storeys:2},{car:'#8c1f22',kind:'sedan'}),
  L(2,24,1,'Doug','#8fa08c',{storeys:1},{car:'#23364f',kind:'pickup'}),
  L(3,-48,1,'Marcy','#e6e6e2',{storeys:2},{car:'#e8e8e6',kind:'suv'}),
  L(4,48,1,'Hank','#b9a98a',{storeys:1},{car:'#3b3d40',kind:'muscle'}),
  L(5,0,-1,'Linda','#eeeae0',{storeys:2},{car:'#c9ccd0',kind:'sedan'}),
  L(6,-24,-1,'Phil','#6f7f8c',{storeys:2},{car:'#2f5a3c',kind:'minivan'}),
  L(7,24,-1,'Tammy','#c7b8b0',{storeys:2},{car:'#d9a521',kind:'hatch'}),
  L(8,-48,-1,'Gus','#7d8a72',{storeys:1},{car:'#4a2f28',kind:'pickup'}),
  L(9,48,-1,'Yolanda','#dfe3e6',{storeys:2},{car:'#1c4c74',kind:'fullsuv'}),
];
export const HOME=LOTS[0];
// lot-local (lx,lz) -> world; lz grows away from the road
export const toWorld=(l,lx,lz)=>[l.x+lx*l.s,lz*l.s];
export const SCRAP={x0:64,x1:104,z0:9,z1:47};
export const inScrap=(x,z)=>x>SCRAP.x0-1&&x<SCRAP.x1+1&&z>SCRAP.z0-1&&z<SCRAP.z1+1;
export const DRIVE_X=8.2;
export const DOOR_X=-2;
// street trees: two per lot
export const STREET_TREES=LOTS.flatMap(l=>[-9.4,3.2].map(lx=>{const[x,z]=toWorld(l,lx,5.3);return{x,z,lot:l}}));
export const YARD_TREES=[[-9,43],[9.4,41]].flatMap(([lx,lz],k)=>LOTS.filter(l=>!l.player&&(l.i+k)%2).map(l=>{const[x,z]=toWorld(l,lx,lz);return{x,z,lot:l,yard:true}}));
