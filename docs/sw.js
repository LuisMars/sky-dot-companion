// SPDX-License-Identifier: GPL-3.0-only
// Cache only published files. User data stays out of the service worker cache.
const prefix='astrohopper:'+self.registration.scope+':';
const release='030-1';
const version=prefix+release;
const root=self.registration.scope;
const entry=root+'?v='+release;
const urls=[entry,'NOTICE.md','licenses/AstroHopper.md','LICENSE','controls.js?v='+release,'phone-qr.png','rear-dock.svg','dot-link.js?v='+release,'nearby.js?v='+release,'backup.js?v='+release,'dot-host.js?v='+release,'assembly.js?v='+release,'three/three.module.min.js','three/three.core.min.js','mount.js?v='+release,'measure.js?v='+release,'app.js?v='+release,'sites.js?v='+release,'style.css?v='+release,
    'equipment.js?v='+release,'gear-sync.js?v='+release,'equipment.schema.json','leaflet/leaflet.js','leaflet/leaflet.css',
    'catalog.js','sizes.js','cities.json','qrcode.js','sky-dot.svg','manifest.webmanifest',
    ...[16,32,180,192,512].map(n=>'sky-dot-'+n+'.png'),'theme.js','planner.js?v='+release,'astronomy.browser.min.js','bodies.js?v='+release,'night.js?v='+release,'events.js?v='+release,'events-worker.js?v='+release,'nightview.js?v='+release,'coming.js?v='+release,'brightness.js?v='+release,'seen.js?v='+release,'suggest.js?v='+release,'tonight.js?v='+release].map(x=>new URL(x,root).href);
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
    const page=path!==null && /^(?:index\.html)?(?:\?(?:(?:map|log|backup|sky|plan|mount|case|gear|files|sync|power|magnets|install)=1|review=gear|(?:v|preview)=\d+-\d+)(?:&(?:v|preview)=\d+-\d+)?)?$/.test(path);
    const key=page?entry:request.url;
    if (request.method==='GET' && urls.includes(key)) {
        const requested=page && (new URL(request.url).searchParams.get('preview') || new URL(request.url).searchParams.get('v'));
        const cached=()=>caches.open(version).then(cache=>cache.match(key)).then(hit=>hit || fetch(request));
        event.respondWith(requested && requested!==release?fetch(request).catch(cached):cached());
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
