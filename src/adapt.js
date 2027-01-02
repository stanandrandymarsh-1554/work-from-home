// Drawing resolution. It drops only when the game is steadily slow and dropping helps, ignores one-off hitches
// (a screenshot, a notification, coming back to the app), and always works its way back up.
export function makeAdapt({get,set,max,floor}){
  let t=0,n=0,slow=0,good=0,trial=null,ceil=9,ceilT=0,rest=0,hush=0,fails=0;
  const clear=()=>{t=n=slow=good=0},put=v=>{v=Math.max(floor(),Math.min(max(),v));if(Math.abs(v-get())>.02)set(v)};
  const pause=(s=2)=>{if(trial&&!trial.up)put(trial.from);trial=null;clear();hush=Math.max(hush,s)}; // whatever was being measured doesn't count
  const step=dt=>{if(dt>.12){pause(1.5);return}if(hush>0){hush-=dt;return}if(ceilT>0&&(ceilT-=dt)<=0)ceil=9;
    t+=dt;n++;if(t<1.6)return;const f=n/t;t=n=0;if(rest>0){rest--;if(get()>=Math.min(max(),ceil)-.03)return}
    if(trial){const k=trial;trial=null;if(k.up){if(f<46){ceil=k.from;ceilT=60;put(k.from);return}}else if(f<k.f*1.08){put(k.from);rest=25*2**Math.min(4,fails++);return}else fails=0}
    if(f<43&&!rest){good=0;if(++slow>=3&&get()>floor()+.02){slow=0;trial={from:get(),f};put(get()*.85)}return}slow=0;
    const mx=Math.min(max(),ceil);if(f>50&&get()<mx-.03){if(++good>=2){good=0;trial={from:get(),f,up:1};put(Math.min(mx,get()*1.2))}}else good=0};
  return{step,pause}}
