// SPDX-License-Identifier: GPL-3.0-only
// Cache only published files. User data stays out of the service worker cache.
const prefix='astrohopper:'+self.registration.scope+':';
const release='014-3';
const version=prefix+release;
const root=self.registration.scope;
const entry=root+'?v='+release;
const urls=[entry,'app.js?v='+release,'sites.js?v='+release,'style.css?v='+release,
    'equipment.js?v='+release,'gear-sync.js?v='+release,'equipment.schema.json','leaflet/leaflet.js','leaflet/leaflet.css',
    'catalog.js','sky-dot.svg','theme.js','planner.js'].map(x=>new URL(x,root).href);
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
    // Review fragments are client-side data. Serve the same cached shell
    // when an offline phone opens a link in a fresh navigation.
    const path=request.url.startsWith(root)?request.url.slice(root.length).split('#',1)[0]:null;
    const key=['','index.html','?map=1','?gear=1','?gear=1&v=014-2','?files=1','?review=gear','?sync=1','?v=014-2','?v=014-1','?v=013-1','?v=011-10','?v=011-5','?v=011-6','?v=011-7','?v=011-8','?v=011-9'].includes(path)?entry:request.url;
    if (request.method==='GET' && urls.includes(key)) {
        event.respondWith(caches.open(version).then(cache=>cache.match(key)).then(hit=>hit || fetch(request)));
    }
});
self.addEventListener('message',event=>{
    if((event.data!=='check-cache' && event.data!=='check-cache:'+release) || !event.ports[0]) return;
    event.waitUntil((async()=>{
        let complete=false;
        try {
            const cache=await caches.open(version);
            complete=(await Promise.all(urls.map(url=>cache.match(url)))).every(r=>r?.ok);
        } catch { /* Report a missing cache if storage became unavailable. */ }
        event.ports[0].postMessage(complete);
    })());
});
