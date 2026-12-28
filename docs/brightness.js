// SPDX-License-Identifier: GPL-3.0-only
// Sky brightness from static tiles on this site's own host, in mag/arcsec² at the
// zenith. The tile format is described in the README of the sky-dot-light repository.
'use strict';
const Brightness=(()=>{
    const base=new URL('../sky-dot-light/',new URL('./',location.href)).href;
    const cacheName='sky-dot-light', sourceURL=base+'source.json';
    const size=600, bytes=size*size+1;
    const kept=60, decoded=48; // Tiles kept in Cache Storage and in memory.
    const south=-60, north=75;
    const brightest=15, step=0.0195, scale=5/195;
    const stored=v=>22-2.5*Math.log10(1+scale*(Math.exp(step*v)-1));
    // A tile may hold 0, no artificial light (22.0), up to 11 mag/arcsec². Anything
    // else means a damaged file. Flares and city centres go past 15, so estimates stop there.
    const most=Math.floor(Math.log((10**((22-11)/2.5)-1)/scale+1)/step);
    const table=Float32Array.from({length:most+1},(_,v)=>stored(v));

    // Storage may be missing or blocked. Everything still works online without it.
    const cache=async()=>{try{return await caches.open(cacheName);}catch{return null;}};
    const fromCache=async url=>{try{return await (await cache())?.match(url);}catch{return undefined;}};

    async function fromNetwork(url){
        const response=await fetch(url);
        if(!response.ok)throw Error('No file');
        return response;
    }
    async function decode(buffer){
        let raw=new Uint8Array(buffer);
        // A server may already have removed the gzip layer.
        if(raw[0]===0x1f && raw[1]===0x8b){
            const stream=new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'));
            raw=new Uint8Array(await new Response(stream).arrayBuffer());
        }
        if(raw.length!==bytes)throw Error('Wrong tile size');
        const a=new Int8Array(raw.buffer,raw.byteOffset,raw.length);
        const values=new Int16Array(size*size);
        let first=128*a[0]+a[1];
        for(let row=0;row<size;row++){
            if(row)first+=a[size*row+1];
            let v=first;
            for(let col=0;col<size;col++){
                if(col)v+=a[size*row+1+col];
                if(v<0 || v>most)throw Error('Value out of range');
                values[size*row+col]=v;
            }
        }
        return values;
    }
    async function keep(url,buffer){
        try{
            const store=await cache();
            await store.put(url,new Response(buffer));
            const tiles=(await store.keys()).filter(r=>r.url.startsWith(base+'tiles/'));
            for(const old of tiles.slice(0,Math.max(0,tiles.length-kept)))await store.delete(old);
        }catch{ /* The tile is still usable. */ }
    }
    async function load(url){
        const hit=await fromCache(url);
        if(hit){
            try{return await decode(await hit.arrayBuffer());}
            catch{await (await cache())?.delete(url);}
        }
        const buffer=await (await fromNetwork(url)).arrayBuffer();
        const values=await decode(buffer);
        await keep(url,buffer);
        return values;
    }
    const memory=new Map();
    // x counts 5 degree tiles east from 180 W and y north from 65 S, both from 1.
    function tile(x,y){
        if(!readable())return Promise.resolve(null);
        const url=base+'tiles/'+x+'_'+y+'.dat.gz';
        let found=memory.get(url);
        if(found){memory.delete(url);memory.set(url,found);return found;}
        checkSource();
        found=load(url).catch(()=>{memory.delete(url);return null;});
        memory.set(url,found);
        if(memory.size>decoded)memory.delete(memory.keys().next().value);
        return found;
    }
    const readable=()=>typeof DecompressionStream==='function';
    const covered=lat=>lat>=south && lat<north;
    // One wrap only: a second one rounds a point on a cell edge into the cell to its west.
    const eastOf=lon=>{const east=(lon+180)%360;return east<0?east+360:east;};

    async function lookup([lat,lon]){
        if(!readable() || !covered(lat) || !Number.isFinite(lon))return null;
        const east=eastOf(lon), up=lat+65;
        const x=Math.floor(east/5)+1, y=Math.floor(up/5)+1;
        const values=await tile(x,y);
        if(!values)return null;
        const col=Math.min(Math.floor((east-5*(x-1))*120),size-1);
        const row=Math.min(Math.floor((up-5*(y-1))*120),size-1);
        return {value:Math.max(brightest,table[values[size*row+col]])};
    }

    // Name, year, credit and link of the data. New data drops the tiles kept from the old.
    async function source(){
        const before=await fromCache(sourceURL);
        const previous=before && await before.text().catch(()=>null);
        try{
            const text=await (await fromNetwork(sourceURL)).text();
            const info=JSON.parse(text);
            if(typeof info?.name!=='string')throw Error('No name');
            if(text!==previous){
                try{
                    const store=await cache();
                    if(previous){
                        memory.clear();
                        for(const request of await store.keys())await store.delete(request);
                    }
                    await store.put(sourceURL,new Response(text));
                }catch{ /* Nothing was kept. */ }
            }
            return info;
        }catch{
            try{return previous?JSON.parse(previous):null;}catch{return null;}
        }
    }
    let checked=false;
    function checkSource(){
        if(checked)return;
        checked=true;
        source();
    }

    // Overlay. Each value is mixed from the four nearest cells, so zooming in stays smooth.
    const samples=128, around=360*120;
    async function paint(canvas,map,coords){
        const night=document.documentElement.dataset.theme==='night';
        const at=i=>(i+0.5)*256/samples;
        const corner=coords.scaleBy(L.point(256,256));
        const lats=[], lons=[];
        for(let i=0;i<samples;i++){
            const point=map.unproject(corner.add([at(i),at(i)]),coords.z);
            lats.push(point.lat);
            lons.push(point.lng);
        }
        const firstRow=(south+65)*120, lastRow=(north+65)*120-1;
        const clampRow=row=>Math.max(firstRow,Math.min(lastRow,row));
        const rows=lats.map(lat=>{
            if(!covered(lat))return null;
            const r=(lat+65)*120-0.5, r0=Math.floor(r);
            return [clampRow(r0),clampRow(r0+1),r-r0];
        });
        const cols=lons.map(lon=>{
            const c=eastOf(lon)*120-0.5, c0=Math.floor(c);
            return [(c0+around)%around,(c0+1)%around,c-c0];
        });
        const need=new Map();
        for(const row of rows)if(row)for(const r of row.slice(0,2))
            for(const col of cols)for(const c of col.slice(0,2)){
                const x=Math.floor(c/size)+1, y=Math.floor(r/size)+1;
                need.set(x*100+y,[x,y]);
            }
        const tiles=new Map(await Promise.all([...need].map(async([id,[x,y]])=>[id,await tile(x,y)])));
        const value=(r,c)=>{
            const values=tiles.get((Math.floor(c/size)+1)*100+Math.floor(r/size)+1);
            return values?table[values[size*(r%size)+c%size]]:NaN;
        };
        canvas.width=canvas.height=samples;
        const context=canvas.getContext('2d'), image=context.createImageData(samples,samples);
        for(let j=0;j<samples;j++){
            const row=rows[j];
            if(!row)continue;
            const [r0,r1,fr]=row;
            for(let i=0;i<samples;i++){
                const [c0,c1,fc]=cols[i];
                const low=value(r0,c0)*(1-fc)+value(r0,c1)*fc, high=value(r1,c0)*(1-fc)+value(r1,c1)*fc;
                const mpsas=low*(1-fr)+high*fr;
                if(Number.isNaN(mpsas))continue;
                image.data.set(shade(mpsas,night),4*(j*samples+i));
            }
        }
        context.putImageData(image,0,0);
    }
    // Darker shade, darker sky: pale blue to navy by day, red to black at night.
    // The Night map filter shows a gray g as red 0.92 - 0.9g, so draw that inverse.
    const pale=[0xe2,0xee,0xf4], navy=[0x10,0x20,0x39];
    function shade(mpsas,night){
        const dark=Math.max(0,Math.min(1,(mpsas-18)/4));
        if(!night)return [...pale.map((c,i)=>c+(navy[i]-c)*dark),255];
        const gray=(0.92-(1-dark)*0xbe/255)/0.9*255;
        return [gray,gray,gray,255];
    }
    // How strongly the shade covers the map. Place names need more of it left at night.
    const strength=()=>document.documentElement.dataset.theme==='night'?0.25:0.55;
    function layer(){
        const Shades=L.GridLayer.extend({
            createTile(coords,done){
                const canvas=document.createElement('canvas');
                paint(canvas,this._map || this.owner,coords).then(()=>done(null,canvas),err=>done(err,canvas));
                return canvas;
            },
            onAdd(map){
                this.owner=map;
                L.GridLayer.prototype.onAdd.call(this,map);
                // Night and day shades differ.
                this.themes=new MutationObserver(()=>{this.setOpacity(strength());this.redraw();});
                this.themes.observe(document.documentElement,{attributeFilter:['data-theme']});
            },
            onRemove(map){
                this.themes.disconnect();
                L.GridLayer.prototype.onRemove.call(this,map);
            }
        });
        return new Shades({minZoom:6,maxZoom:18,noWrap:true,zIndex:2,opacity:strength(),
            updateWhenIdle:true,keepBuffer:0});
    }
    return {lookup,layer,source,readable};
})();
