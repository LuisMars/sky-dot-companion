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
    const loaded=new Set(), failed=new Set();
    const key=({x,y,z})=>z+'/'+x+'/'+y;
    let point=null, moving=false;
    function update(){
        if(moving || !panel.open)return;
        const center=map.getCenter(), z=map.getZoom();
        const tile=map.project(center,z).divideBy(256).floor();
        const id=key({x:tile.x,y:tile.y,z});
        point=[center.lat,center.lng];
        accept.disabled=z<8 || !loaded.has(id);
        help.textContent=failed.has(id)?'Map tile unavailable. Use a saved site or paste coordinates.':
            z<8?'Zoom in, then tap a spot or drag it under the crosshair.':
            accept.disabled?'Loading map at the crosshair…':
            'Crosshair · '+point.map(n=>n.toFixed(4)).join(', ');
    }
    map.on('movestart',()=>{moving=true;accept.disabled=true;});
    map.on('moveend',()=>{moving=false;update();});
    map.on('click',event=>map.panTo(event.latlng,{animate:false}));
    map.setView(start || [20,0],start?11:1);
    // Only the interactive viewport requests tiles. Let the browser use HTTP caching.
    const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
        referrerPolicy:'origin',noWrap:true,updateWhenIdle:true,keepBuffer:0
    });
    tiles.on('tileload tileerror tileunload',event=>{
        const id=key(event.coords);
        loaded.delete(id);
        failed.delete(id);
        if(event.type==='tileload')loaded.add(id);
        if(event.type==='tileerror')failed.add(id);
        update();
    });
    tiles.addTo(map);
    const stopShading=showLightPollution(map);
    const size=new ResizeObserver(()=>map.invalidateSize());
    size.observe($('landMap'));
    panel.onclose=()=>{
        stopShading();
        size.disconnect();
        map.remove();
        accept.onclick=null;
        panel.onclose=null;
    };
    $('closeMap').onclick=()=>panel.close();
    accept.onclick=()=>{
        update();
        if(!accept.disabled && point){
            apply(point,'Map pin');
            panel.close();
        }
    };
}

// The light pollution overlay, its credit and the estimate for the crosshair.
function showLightPollution(map){
    const box=$('lightLayer'), line=$('mapSky'), credit=$('skyCredit'), link=credit.querySelector('a');
    const key=storageKey+':lightLayer';
    let layer=null, run=0;
    async function estimate(){
        const mine=++run;
        if(!layer || map.getZoom()<6){
            line.style.visibility='';
            line.textContent=layer?'Zoom in to see light pollution':'';
            return;
        }
        const center=map.getCenter();
        const found=await Brightness.lookup([center.lat,center.lng]);
        if(mine!==run)return;
        line.style.visibility='';
        line.textContent=found?skyLabel(found.value)+', estimated':noEstimate;
    }
    async function cite(){
        const info=await Brightness.source();
        if(!layer || !info)return;
        link.textContent=['Light pollution: '+info.name,info.license,info.year && 'data from '+info.year]
            .filter(Boolean).join(', ');
        link.title=String(info.credit || '');
        if(/^https:\/\//i.test(info.url))link.href=info.url;
        else link.removeAttribute('href');
        credit.hidden=false;
    }
    function show(){
        $('mapPanel').classList.toggle('shaded',box.checked);
        $('lightLegend').hidden=!box.checked;
        $('lightLegend').textContent=Brightness.readable()?'Darker areas have darker skies.':
            'Light pollution needs a newer browser.';
        credit.hidden=true;
        if(box.checked && Brightness.readable()){
            layer=Brightness.layer().addTo(map);
            cite();
        } else if(layer){
            layer.remove();
            layer=null;
        }
        estimate();
    }
    try{box.checked=localStorage.getItem(key)==='on';}catch{box.checked=false;}
    box.onchange=()=>{
        try{localStorage.setItem(key,box.checked?'on':'off');}catch{ /* Kept until the page closes. */ }
        show();
    };
    // The last point's estimate goes as soon as the map moves. Its space stays.
    const forget=()=>{run++;line.style.visibility='hidden';};
    map.on('movestart',forget);
    map.on('moveend',estimate);
    show();
    return ()=>{
        run++;
        box.onchange=null;
        layer=null;
    };
}

const noEstimate='No estimate here. Set it yourself.';
function skyLabel(value){
    // The word follows the number shown.
    const shown=value.toFixed(1);
    const word=shown<19?'city':shown<20.5?'suburban':shown<21.5?'rural':'dark';
    return 'Sky brightness '+shown+', '+word+' sky';
}

// The Bortle class which usually goes with a sky brightness, from the commonly published table.
// It is a rough match: the scale describes what an observer sees.
// ponytail: tied to World Atlas 2016. If the map data changes to David Lorenz's atlas, stop calling
// this for map values: he asks that his maps are not mixed with the Bortle scale.
function bortleFor(value){
    return [21.76,21.6,21.3,20.3,19.25,18.5,18].findIndex(least=>value>=least)+1 || 8;
}

// Sky brightness is in mag/arcsec² at the zenith. The saved Bortle class is only the observer's own note.
const isSky=sky=>Number.isFinite(sky?.value) && sky.value>=15 && sky.value<=22.1 && ['map','user'].includes(sky.from);
const isBortle=n=>Number.isInteger(n) && n>=1 && n<=9;

const saveFailed='Could not save changes. Check browser storage.';

function setupPlaces(key,apply){
    const list=$('placeList'),reply=$('placeReply'),name=$('placeName');
    function read(){
        const sites=JSON.parse(localStorage.getItem(key) || '[]');
        if(!Array.isArray(sites) || !sites.every(item=>item && typeof item.name==='string' &&
            item.name.length<=40 && Array.isArray(item.point) && item.point.length===2 &&
            item.point.every((v,i)=>Number.isInteger(v) && Math.abs(v)<=(i?18000:9000)))) throw Error();
        return sites;
    }
    // Sites in use but not saved keep their sky details until the page closes.
    const unsaved=new Map();
    // Map estimates which storage refused to keep with a saved site.
    const held=new Map();
    const samePoint=(item,point)=>item.point.every((v,i)=>v===point[i]);
    const inUse=item=>item.name===siteName && samePoint(item,site);
    const skyDetails=row=>({...(isSky(row?.sky) && {sky:row.sky}),...(isBortle(row?.bortle) && {bortle:row.bortle})});
    function savedInUse(){
        if(!siteName)return;
        try{return read().find(inUse);}catch{return;}
    }
    function details(){
        if(!site)return {};
        const row=savedInUse();
        return row?{...held.get(site.join()),...skyDetails(row)}:skyDetails(unsaved.get(site.join()));
    }
    function setDetails(patch){
        const change=row=>{
            Object.assign(row,patch);
            if(row.bortle===undefined)delete row.bortle;
            return row;
        };
        if(savedInUse()){
            // The observer did nothing to save a map estimate: a failure stays quiet.
            const estimate=patch.sky?.from==='map';
            if(modify(sites=>change(sites.find(inUse)),estimate))return true;
            if(estimate)held.set(site.join(),patch);
            return estimate;
        }
        unsaved.set(site.join(),change({...unsaved.get(site.join())}));
        return true;
    }
    function restore(){
        let sites;
        try{sites=read();}catch{return;}
        const last=sites.find(s=>s.current===true) || sites.at(-1);
        if(last)apply(last.point.map(n=>n/100),last.name,last.name);
    }
    function modify(fn,quiet){
        try {
            const sites=read();
            if(!fn(sites))return false;
            localStorage.setItem(key,JSON.stringify(sites));
            window.dispatchEvent(new Event("sky-save"));
            render();
            return true;
        } catch {if(!quiet)reply.textContent=saveFailed;return false;}
    }
    function render(){
        let sites;
        try { sites=read(); }
        catch {reply.textContent='Saved sites unavailable. Check browser storage.';return;}
        list.replaceChildren();
        $('places').hidden=!sites.length;
        for(const item of sites){
            const row=document.createElement('div'),coords=document.createElement('small');
            row.className='object';
            const use=addButton(item.name,'Use '+item.name,()=>{
                if(busy)return;
                name.value='';
                apply(item.point.map(n=>n/100),item.name,item.name);
                modify(rows=>{
                    for(const row of rows)row.current=row.name===item.name;
                    return true;
                });
                $('position').scrollIntoView({block:'center'});
            });
            coords.textContent=item.point.map(n=>(n/100).toFixed(2)).join(', ');
            use.append(coords);
            const current=site && item.point.every((v,i)=>v===site[i]) && siteName===item.name;
            use.setAttribute('aria-pressed',String(!!current));
            if(current)coords.textContent='In use · '+coords.textContent;
            const remove=addButton('Delete','Delete '+item.name,()=>{
                confirmChange(list,'Delete '+item.name+' from this browser?','Delete site',()=>{
                    let kept;
                    if(modify(sites=>{
                        const i=sites.findIndex(s=>s.name===item.name && s.point.every((v,j)=>v===item.point[j]));
                        if(i<0)return false;
                        if(site && inUse(item))kept={...held.get(item.point.join()),...skyDetails(sites[i])};
                        sites.splice(i,1);
                        return true;
                    })){
                        if(kept)unsaved.set(item.point.join(),kept);
                        if(current)apply(item.point.map(n=>n/100));
                        reply.textContent='Removed '+item.name+' from saved sites.';
                    }
                });
            });
            row.append(use,remove);
            list.append(row);
        }
    }
    name.oninput=()=>{reply.textContent='';};
    $('savePlace').onsubmit=e=>{
        e.preventDefault();
        if(busy)return;
        const title=name.value.trim();
        if(!title){
            reply.textContent='Enter a name for this site.';
            name.focus();
            return;
        }
        // A pasted location can be saved directly, even before pressing Set.
        const {point,error}=readSite($('pair').value);
        if(error || !point.every((v,i)=>Number.isFinite(v) && Math.abs(v)<=(i?180:90))){
            $('siteError').textContent=error || 'Enter latitude from −90 to 90 and longitude from −180 to 180.';
            $('pair').focus();
            return;
        }
        const rounded=point.map(v=>Math.round(v*100));
        const known=site && samePoint({point:rounded},site)?details():unsaved.get(rounded.join());
        if(!modify(sites=>{
            if(sites.some(s=>s.name.toLowerCase()===title.toLowerCase())){
                reply.textContent='That name is in use. Choose another name.';
                name.focus();
                return false;
            }
            for(const row of sites)delete row.current;
            sites.push({name:title,current:true,point:rounded,...known});
            return true;
        }))return;
        unsaved.delete(rounded.join());
        name.value='';
        apply(point,title,title);
        reply.textContent='Saved '+title+' in this browser.'+
            (point.some((v,i)=>v!==site[i]/100)?' Rounded to 0.01° for Kode Dot.':'');
    };
    window.addEventListener('storage',e=>{if(e.key===key || !e.key)render();});
    render();
    return {render,restore,details,setDetails};
}

// Search a bundled gazetteer. No typed location leaves the page.
function setupCitySearch(){
    const input=$('pair'), panel=$('cityResults'), choices=$('cityChoices'), status=$('cityStatus');
    let index, revision=0, suggested='';
    const normalize=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').trim();
    const countries=typeof Intl.DisplayNames==='function'?new Intl.DisplayNames(['en'],{type:'region'}):null;
    const country=code=>/^[A-Z]{2}$/.test(code)?countries?.of(code) || code:code;
    async function load(){
        const response=await fetch('cities.json');
        if(!response.ok)throw Error('Missing city data');
        const rows=await response.json();
        return rows.map(([name,code,region,lat,lon,ascii])=>({
            name,code,region,lat,lon,key:normalize(name),alias:normalize(ascii)
        }));
    }
    function clear(){
        revision++;
        choices.replaceChildren();
        panel.hidden=true;
        if(suggested && $('placeName').value===suggested)$('placeName').value='';
        suggested='';
    }
    function select(city){
        clear();
        input.value=[city.lat,city.lon].map(n=>(n/100).toFixed(2)).join(', ');
        if(!$('placeName').value.trim())$('placeName').value=suggested=city.name.slice(0,40);
        updateSiteActions();
        $('placeReply').textContent='Approximate city center. Save it here or choose Use once.';
        $('placeName').focus();
        $('placeName').select();
    }
    async function update(){
        clear();
        const value=input.value.trim();
        if(!/^\p{L}/u.test(value) || /[:/?=]/.test(value) || value.length>100)return;
        panel.hidden=false;
        const [q,area='']=normalize(value).split(',').map(s=>s.trim());
        if(!q){status.textContent='Enter a city name.';return;}
        const current=revision;
        status.textContent='Searching offline cities…';
        try{
            const cities=await (index??=load());
            if(current!==revision)return;
            const exact=[],prefix=[];
            for(const city of cities){
                if(!city.key.startsWith(q) && !city.alias.startsWith(q))continue;
                if(area && ![city.code,city.region,country(city.code)].some(s=>normalize(s).startsWith(area)))continue;
                const bucket=city.key===q || city.alias===q?exact:prefix;
                if(bucket.length<5)bucket.push(city);
            }
            const hits=[...exact,...prefix].slice(0,5);
            status.textContent=hits.length?'Choose a city center. Add a comma and country to narrow the results.':
                'No match in the offline index. Try a nearby city, coordinates or the map.';
            for(const city of hits){
                const b=document.createElement('button'), detail=document.createElement('small');
                b.type='button';
                b.textContent=[city.name,city.region,country(city.code)].filter(Boolean).join(', ');
                detail.textContent=[city.lat,city.lon].map(n=>(n/100).toFixed(2)+'°').join(', ');
                b.append(detail);
                b.onclick=()=>select(city);
                choices.append(b);
            }
        }catch{
            index=null;
            if(current===revision)status.textContent='City index unavailable. Enter coordinates or use your location.';
        }
    }
    return {clear,update};
}
