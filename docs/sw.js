// SPDX-License-Identifier: GPL-3.0-only
// Cache only published files. User data stays out of the service worker cache.
const prefix='astrohopper:'+self.registration.scope+':';
const release='011-8';
const version=prefix+release;
const root=self.registration.scope;
const entry=root+'?v='+release;
const urls=[entry,'app.js?v='+release,'sites.js?v='+release,'style.css?v='+release,
    'leaflet/leaflet.js','leaflet/leaflet.css','catalog.js','sky-dot.svg','theme.js','planner.js'].map(x=>new URL(x,root).href);
self.addEventListener('install',event=>{
    event.waitUntil((async()=>{
        const cache=await caches.open(version);
        await cache.addAll(urls.map(url=>new Request(url,{cache:'reload'})));
        await self.skipWaiting();
    })());
});
self.addEventListener('activate',event=>{
    event.waitUntil((async()=>{
        for (const key of await caches.keys()) {
            if (key.startsWith(prefix) && key!==version) await caches.delete(key);
        }
        await self.clients.claim();
    })());
});
self.addEventListener('fetch',event=>{
    const request=event.request;
    const path=request.url.startsWith(root)?request.url.slice(root.length):null;
    const key=['','index.html','?map=1','?v=011-5','?v=011-6','?v=011-7'].includes(path)?entry:request.url;
    if (request.method==='GET' && urls.includes(key)) {
        event.respondWith(caches.open(version).then(cache=>cache.match(key)).then(hit=>hit || fetch(request)));
    }
});
self.addEventListener('message',event=>{
    if(event.data!=='check-cache' || !event.ports[0]) return;
    event.waitUntil((async()=>{
        let complete=false;
        try {
            const cache=await caches.open(version);
            complete=(await Promise.all(urls.map(url=>cache.match(url)))).every(r=>r?.ok);
        } catch { /* Report a missing cache if storage became unavailable. */ }
        event.ports[0].postMessage(complete);
    })());
});
