// SPDX-License-Identifier: GPL-3.0-only
'use strict';

// Parse locally. Never resolve a pasted URL or assume a place's viewport is its pin.
function readSite(text){
    const raw=text.trim().replace(/−/g,'-');
    const invalid={error:'Paste a map pin link or two numbers like 40.42, -3.70 or 40,42; -3,70.'};
    const noPin={error:'This link has no readable pin. Copy the coordinates or choose a spot on the map.'};
    function pair(s){
        if(!s) return null;
        const parts=s.includes(';') ? s.trim().split(/\s*;\s*/).map(s=>s.replace(',','.')) :
            s.trim().split(/\s*,\s*|\s+/);
        if(parts.length!==2 || !parts.every(n=>/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(n))) return null;
        return parts.map(Number);
    }
    const manual=pair(raw);
    if(manual) return {point:manual};
    if(raw.length>16384) return invalid;
    let url,path;
    try{
        url=new URL(raw);
        path=decodeURIComponent(url.pathname);
    } catch {return invalid;}
    const get=k=>url.searchParams.get(k);
    function point(s){
        const coords=pair(s);
        return coords?{point:coords,source:'Map pin'}:noPin;
    }
    if(url.protocol==='geo:') return point(get('q')?.replace(/\s*\(.*\)$/,'') || path.split(';')[0]);
    if(!['http:','https:'].includes(url.protocol)) return invalid;
    const host=url.hostname;
    if(host==='maps.app.goo.gl' || host==='goo.gl' || host==='maps.apple' || host==='maps.app.link')
        return {error:'This short link hides the pin. Open it in Maps and copy the coordinates, or tap Choose on map.'};
    if(/^(?:(?:www|maps)\.)?google\.(?:[a-z]{2,3}|com?\.[a-z]{2})$/.test(host)){
        if(get('destination')) return point(get('destination'));
        if(/\/dir\//.test(path)) return noPin;
        const marker=path.match(/!3d(-?[\d.]+)!4d(-?[\d.]+)(?=!|\/|$)/);
        if(marker) return point(marker[1]+','+marker[2]);
        const search=get('query') || get('q') || get('daddr') || path.match(/\/(?:place|search)\/([^/]+)/)?.[1];
        if(search) return point(search.replace(/\+/g,' ').replace(/^loc:/,''));
        const center=path.match(/^\/maps\/@(-?[\d.]+),(-?[\d.]+),/);
        if(center) return {point:[Number(center[1]),Number(center[2])],source:'Map center'};
    }
    if(host==='maps.apple.com') return point(get('coordinate') || get('daddr') || get('ll') || get('q'));
    if(/^(www\.)?openstreetmap\.org$/.test(host)){
        if(get('mlat') || get('mlon')) return point(get('mlat')+','+get('mlon'));
        const center=url.hash.match(/^#map=\d+(?:\.\d+)?\/(-?[\d.]+)\/(-?[\d.]+)(?:&|$)/);
        if(center) return {point:[Number(center[1]),Number(center[2])],source:'Map center'};
    }
    return noPin;
}

function openSiteMap(current,apply){
    const panel=$('mapPanel'), help=$('mapHelp'), accept=$('usePin');
    if(!navigator.onLine || !window.L){
        $('siteError').textContent='The map needs internet. Use a saved site, full pin link or coordinates offline.';
        return;
    }
    $('siteError').textContent='';
    accept.disabled=true;
    panel.showModal();
    const start=current && Math.abs(current[0])<8500?current.map(n=>n/100):null;
    const map=L.map('landMap',{attributionControl:false,minZoom:1,maxZoom:18,
        maxBounds:[[-85,-180],[85,180]],maxBoundsViscosity:1,zoomControl:false});
    L.control.zoom({position:'topright'}).addTo(map);
    let point=null;
    function update(){
        const center=map.getCenter();
        point=[center.lat,center.lng];
        accept.disabled=map.getZoom()<8;
        help.textContent=accept.disabled?'Zoom in, then tap a spot or drag it under the crosshair.':
            'Crosshair · '+point.map(n=>n.toFixed(4)).join(', ');
    }
    map.on('movestart',()=>{accept.disabled=true;});
    map.on('moveend',update);
    map.on('click',event=>map.panTo(event.latlng,{animate:false}));
    map.setView(start || [20,0],start?11:1);
    // Only the interactive viewport requests tiles. Let the browser use HTTP caching.
    const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
        referrerPolicy:'origin',noWrap:true,updateWhenIdle:true,keepBuffer:0
    }).addTo(map);
    tiles.on('tileerror',()=>{help.textContent='Map tile unavailable. Check your connection or paste coordinates.';});
    const size=new ResizeObserver(()=>map.invalidateSize());
    size.observe($('landMap'));
    panel.onclose=()=>{
        size.disconnect();
        map.remove();
        accept.onclick=null;
        panel.onclose=null;
    };
    $('closeMap').onclick=()=>panel.close();
    accept.onclick=()=>{
        if(!accept.disabled && point){
            apply(point,'Map pin');
            panel.close();
        }
    };
}

function setupPlaces(key,apply){
    const list=$('placeList'),reply=$('placeReply'),name=$('placeName');
    function read(){
        const sites=JSON.parse(localStorage.getItem(key) || '[]');
        if(!Array.isArray(sites) || !sites.every(item=>item && typeof item.name==='string' &&
            item.name.length<=40 && Array.isArray(item.point) && item.point.length===2 &&
            item.point.every((v,i)=>Number.isInteger(v) && Math.abs(v)<=(i?18000:9000)))) throw Error();
        return sites;
    }
    function modify(fn){
        try {
            const sites=read();
            if(!fn(sites))return;
            localStorage.setItem(key,JSON.stringify(sites));
            render();
        } catch {reply.textContent='Could not save changes. Check browser storage.';}
    }
    function render(){
        let sites;
        try { sites=read(); }
        catch {reply.textContent='Saved sites unavailable. Check browser storage.';return;}
        list.replaceChildren();
        $('placeCount').textContent=sites.length?'Saved sites ('+sites.length+')':'Save a site';
        if(!sites.length) list.textContent=site?'':'Choose a site first to save it on this phone.';
        for(const item of sites){
            const row=document.createElement('div'), label=document.createElement('div'), coords=document.createElement('small');
            row.className='object';
            label.textContent=item.name;
            coords.textContent=item.point.map(n=>(n/100).toFixed(2)).join(', ');
            label.append(coords);
            const use=addButton('Use','Use '+item.name,()=>{
                if(busy)return;
                apply(item.point.map(n=>n/100),item.name);
                $('places').open=false;
            });
            const remove=addButton('Delete','Delete '+item.name,()=>{
                confirmChange(list,'Delete '+item.name+' from this phone?','Delete site',()=>modify(sites=>{
                    const i=sites.findIndex(s=>s.name===item.name && s.point.every((v,j)=>v===item.point[j]));
                    if(i>=0)sites.splice(i,1);
                    reply.textContent='Site removed.';
                    return true;
                }));
            });
            row.append(label,use,remove);
            list.append(row);
        }
    }
    $('storePlace').onclick=()=>modify(sites=>{
        const title=name.value.trim();
        if(!site || !title){reply.textContent='Choose a site and enter a name.';return false;}
        if(sites.some(s=>s.name.toLowerCase()===title.toLowerCase())){
            reply.textContent='That name is in use. Choose another name.';
            return false;
        }
        sites.push({name:title,point:site});
        name.value='';
        reply.textContent='Saved on this phone.';
        return true;
    });
    $('places').ontoggle=()=>{if($('places').open)render();};
    window.addEventListener('storage',e=>{if(e.key===key || !e.key)render();});
    render();
    return render;
}
