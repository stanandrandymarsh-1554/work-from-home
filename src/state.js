const KEY='work-from-home-save-1';
export const S={money:150,bag:[],tasks:0,rank:0,anger:{},upgrades:{},orders:[],mail:[],builds:null,trees:0,fines:0,played:0,pos:null,tut:0,opts:{q:null,sens:1,vol:.7},seen:{}};
export let hadSave=false,frozen=false;
try{const r=localStorage.getItem(KEY);if(r){Object.assign(S,JSON.parse(r));hadSave=true}}catch(e){}
export const save=()=>{if(frozen)return;try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}};
export const wipe=()=>{frozen=true;try{localStorage.removeItem(KEY)}catch(e){}location.reload()};
const L={};export const on=(k,f)=>(L[k]??=[]).push(f),emit=(k,...a)=>(L[k]||[]).forEach(f=>f(...a));
export const RANKS=['Trainee Clicker','Assistant Clicker','Clicker','Senior Clicker','Lead Clicker','Regional Head of Clicking','VP, Clicking','Chief Clicking Officer'];
export const salary=()=>Math.round(30*(1+S.rank*.2));
export function earn(n,why){S.money+=n;emit('money',n,why)}
export function spend(n){if(S.money<n)return false;S.money-=n;emit('money',-n);return true}
import {keyOf,PARTS} from './parts.js';
export function bagAdd(r,n=1){if(r.on!==undefined)r={id:r.id,dim:r.dim,color:r.color};const k=keyOf(r.id,r.dim,r.color),s=S.bag.find(b=>keyOf(b.id,b.dim,b.color)===k);if(s)s.n+=n;else S.bag.push({id:r.id,dim:r.dim||undefined,color:r.color||undefined,n});emit('bag')}
export function bagTake(i){const b=S.bag[i];if(!b)return null;if(--b.n<=0)S.bag.splice(i,1);emit('bag');return{id:b.id,dim:b.dim,color:b.color}}
export function mail(from,subject,body){S.mail.unshift({from,subject,body,new:1});S.mail.length=Math.min(S.mail.length,20);emit('mail')}
