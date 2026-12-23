// SPDX-License-Identifier: GPL-3.0-only
// Cache only published files. User data stays out of the service worker cache.
const prefix='astrohopper:'+self.registration.scope+':';
const version=prefix+'011-4';
const urls=['./','index.html','app.js','style.css','catalog.js','sky-dot.svg','theme.js','planner.js'].map(x=>new URL(x,self.registration.scope).href);
self.addEventListener('install',event=>{
    event.waitUntil(caches.open(version).then(cache=>cache.addAll(urls)));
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
    if (request.method==='GET' && urls.includes(request.url)) {
        event.respondWith(caches.open(version).then(cache=>cache.match(request)).then(hit=>hit || fetch(request)));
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
