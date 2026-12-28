// SPDX-License-Identifier: GPL-3.0-only
// Shared catalog matching and approximate stellar positions for web and stdio.
'use strict';
function makePlanner(rows){
    const types=['Star','Solar system','Open cluster','Globular cluster','Galaxy','Nebula','Double star','Asterism','Constellation'];
    const normalize=s=>s.toUpperCase().replace(/\s+/g,'');
    const exact=new Map(),alias=new Map();
    function index(map,key,i){
        if(!key)return;
        if(!map.has(key))map.set(key,i);
        else if(map.get(key)!==i)map.set(key,-1);
    }
    const names=rows.map(([name,aliases],i)=>{
        index(exact,normalize(name),i);
        const other=aliases.split('|').filter(Boolean).map(normalize);
        other.forEach(k=>index(alias,k,i));
        return [normalize(name),...other];
    });
    function resolve(input){
        if(!Array.isArray(input) || !input.length || input.length>32)throw Error('Choose 1 to 32 targets.');
        const ids=new Set();
        for(const name of input){
            if(typeof name!=='string' || name.length>80 || !name.trim())throw Error('Use one catalog name or ID per target.');
            const key=normalize(name),id=exact.get(key)??alias.get(key);
            if(id===undefined)throw Error('Unknown object “'+name+'”. Use a name from Sky.');
            if(id<0)throw Error('Ambiguous name “'+name+'”. Use a different catalog ID.');
            if(ids.has(id))throw Error('Repeated object “'+rows[id][0]+'”. Remove the duplicate.');
            ids.add(id);
        }
        return [...ids];
    }
    function search(query,limit){
        const q=normalize(query),hits=[];
        names.forEach((variants,id)=>{
            const rank=Math.min(...variants.map(s=>s===q?0:s.startsWith(q)?1:s.includes(q)?2:3));
            if(rank<3)hits.push({id,rank});
        });
        return hits.sort((a,b)=>a.rank-b.rank).slice(0,limit).map(({id})=>({
            name:rows[id][0],aliases:rows[id][1],type:types[rows[id][2]]
        }));
    }
    const rad=Math.PI/180;
    function horizontal(now,site){
        if(!site)return ()=>null;
        const lat=site[0]/100*rad, sl=Math.sin(lat), cl=Math.cos(lat);
        const lst=280.46061837+360.98564736629*(now/86400000-10957.5)+site[1]/100;
        return (i,coordinates)=>{
            const [,,kind,,ra,dec]=coordinates||rows[i];
            if(kind===1)return null;
            const h=(lst-ra)*rad,sd=Math.sin(dec*rad),cd=Math.cos(dec*rad);
            const up=sl*sd+cl*cd*Math.cos(h);
            return {alt:Math.asin(Math.max(-1,Math.min(1,up)))/rad,
                az:Math.atan2(-cd*Math.sin(h),cl*sd-sl*cd*Math.cos(h))};
        };
    }
    // Approximate solar coordinates and twilight limits from the US Naval Observatory.
    // https://aa.usno.navy.mil/faq/sun_approx and https://aa.usno.navy.mil/faq/RST_defs
    function solarAltitude(time,site){
        if(!site)return null;
        const days=time/86400000-10957.5;
        const anomaly=(357.529+0.98560028*days)*rad;
        const lon=(280.459+0.98564736*days+1.915*Math.sin(anomaly)+0.020*Math.sin(2*anomaly))*rad;
        const tilt=(23.439-0.00000036*days)*rad;
        const ra=Math.atan2(Math.cos(tilt)*Math.sin(lon),Math.cos(lon))/rad;
        const dec=Math.asin(Math.sin(tilt)*Math.sin(lon))/rad;
        return horizontal(time,site)(null,[null,null,0,null,ra,dec]).alt;
    }
    function sunlight(time,site){
        if(!site)return null;
        const alt=solarAltitude(time,site);
        const night=alt<=-18;
        const phase=night?'Night':alt>=-0.8333?'Daylight':'Twilight';
        // Stop at a day. At high latitudes there may be no transition.
        const step=300000;
        for(let t=(Math.floor(time/step)+1)*step;t<=time+86400000;t+=step){
            if((solarAltitude(t,site)<=-18)!==night)return {phase,transition:t};
        }
        return {phase,transition:null};
    }
    function candidates({site,start,duration,floor,aperture,light,exclude,includeWindows=false}){
        const cutoff=Math.min(9,Math.max(4,(light==='city'?5:light==='dark'?9:8)+2*Math.log10(aperture/150)));
        const positions=[];
        for(let i=0;site && i<=duration*12;i++)positions.push(horizontal(start+i*300000,site));
        const stars=[],dso=[];
        rows.forEach(([name,,kind,mag],id)=>{
            if(exclude?.has(id))return;
            if(kind===0 ? mag>=2.5 || /^(HIP|Star )/.test(name) :
               kind<2 || kind>7 || !/^M\d/.test(name) || mag>cutoff || (light==='city' && kind===4))return;
            const list=kind===0?stars:dso;
            const candidate={name,type:types[kind],mag};
            if(!site){list.push(candidate);return;}
            let peak=-90,first=-1,last=-1;
            const windows=[];
            positions.forEach((at,i)=>{
                const alt=at(id).alt;
                if(alt<floor)return;
                if(includeWindows){
                    if(last<0 || i!==last+1)windows.push([i*5,i*5]);
                    else windows[windows.length-1][1]=i*5;
                }
                if(first<0)first=i;
                last=i;peak=Math.max(peak,alt);
            });
            if(first<0)return;
            if(includeWindows)candidate.windows=windows;
            list.push({...candidate,peak:Math.round(peak),firstMinute:first*5,lastMinute:last*5});
        });
        const top=(a,n)=>a.sort((x,y)=>(x.mag-(x.peak??0)/12)-(y.mag-(y.peak??0)/12)).slice(0,n);
        return [...top(stars,10),...top(dso,22)];
    }
    return {resolve,search,horizontal,solarAltitude,sunlight,candidates,types};
}
if(typeof module!=='undefined')module.exports=makePlanner;
