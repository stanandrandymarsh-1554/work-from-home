// Page: network first, so every deploy shows up on the next launch. Hashed assets: cache first.
const C='wfh-1';
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  const put=r=>{if(r.ok){const c=r.clone();e.waitUntil(caches.open(C).then(k=>k.put(e.request,c)))}return r};
  if(u.pathname.startsWith('/assets/'))e.respondWith(caches.match(e.request).then(h=>h||fetch(e.request).then(put)));
  else e.respondWith(fetch(e.request).then(async r=>{if(r.ok&&e.request.mode==='navigate'){const t=await r.clone().text(),c=await caches.open(C);for(const k of await c.keys()){const p=new URL(k.url).pathname;if(p.startsWith('/assets/index-')&&!t.includes(p))c.delete(k)}}return put(r)}).catch(()=>caches.match(e.request).then(h=>h||caches.match('/'))));
});
