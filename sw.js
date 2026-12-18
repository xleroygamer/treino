/* Service worker: funciona sem internet e baixa versões novas.
   Para lançar uma atualização: mude VERSION aqui (e em app.js). */
const VERSION='1.0.0';
const CACHE='tm-'+VERSION;
const CORE=['./','index.html','app.js','data.js','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png'];
self.addEventListener('install',e=>{ e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE))); });
self.addEventListener('activate',e=>{ e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE&&k!=='tm-img'&&k!=='tm-fonts').map(k=>caches.delete(k)))).then(()=>self.clients.claim())); });
self.addEventListener('message',e=>{ if(e.data==='skip') self.skipWaiting(); });
self.addEventListener('fetch',e=>{
  const req=e.request; if(req.method!=='GET') return;
  const url=new URL(req.url);
  if(url.hostname.includes('fonts.googleapis.com')||url.hostname.includes('fonts.gstatic.com')){
    e.respondWith(caches.open('tm-fonts').then(c=>c.match(req).then(r=>r||fetch(req).then(res=>{c.put(req,res.clone());return res;}).catch(()=>r))));
    return;
  }
  if(url.origin!==location.origin) return;
  if(url.pathname.includes('/img/')){
    e.respondWith(caches.open('tm-img').then(c=>c.match(req).then(r=>r||fetch(req).then(res=>{if(res.ok)c.put(req,res.clone());return res;}))));
    return;
  }
  e.respondWith(caches.match(req,{ignoreSearch:true}).then(r=>r||fetch(req).catch(()=>caches.match('index.html'))));
});
