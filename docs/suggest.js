// SPDX-License-Identifier: GPL-3.0-only
// Targets for one session and telescope, and eyepiece advice. No DOM and no storage.
'use strict';
function makeSuggest(rows,sizes,night,Equipment){
    const weights={
        headroom:1, // Per magnitude to spare below the faint limit: easier to see.
        headroomCap:2, // Past this every target is easy, so altitude and interest decide.
        altitude:1/12, // Per degree of highest altitude: less air and light pollution to look through.
        altitudeCap:45, // Higher than this is hardly better, and objects which never climb far keep their place.
        messier:1.5, // Messier objects are the usual showpieces of a small telescope.
        // A common name marks a famous sight, such as the Orion Nebula. Catalog numbers do not count,
        // nor do the nicknames of NGC and IC objects fainter than namedMagnitude.
        named:2,
        namedMagnitude:6,
        star:-2, // A named star is a single point, with little to look at.
        ending:1, // Last chance: fewer than endingDays of good evenings are left.
        endingDays:30,
        // NGC and IC nebulae wider than diffuseSize arcminutes, such as NGC7000: the catalog magnitude
        // flatters them, and most need a filter. Small ones are planetary nebulae, which show well.
        diffuse:-3,
        diffuseSize:5,
        seasons:60 // Only this many of the best by the other terms get a season, which is slow to work out.
    };
    const firstPage=8, perKind=3, stars=2;
    const commonName=aliases=>aliases.split('|').some(alias=>alias && !/^(NGC|IC)\d/.test(alias));
    // NGC and IC nebulae need a common name: some catalog magnitudes of the rest are wrong.
    const candidate=([name,aliases,kind,mag])=>!/^(HIP|Star )/.test(name) && (
        /^M\d/.test(name) && kind>=2 && kind<=7 ||
        /^(NGC|IC)\d/.test(name) && kind>=2 && kind<=5 && mag<=10 && (kind!==5 || commonName(aliases)) ||
        kind===6 || kind===0 && mag<2.5);
    const ids=rows.flatMap((row,id)=>candidate(row)?[id]:[]);
    // Some objects have two catalog entries which share a name: they count as one.
    const byName=new Map(),same=new Map(ids.map(id=>[id,new Set([id])]));
    for(const id of ids){
        const [name,aliases]=rows[id];
        for(const key of [name,...aliases.split('|')].filter(Boolean).map(s=>s.toUpperCase().replace(/\s+/g,''))){
            const other=byName.get(key);
            if(other===undefined){byName.set(key,id);continue;}
            const group=same.get(other);
            for(const member of same.get(id)){group.add(member);same.set(member,group);}
        }
    }
    const famous=new Set(ids.filter(id=>{
        const [name,aliases,kind,mag]=rows[id];
        return kind!==0 && (/^M\d/.test(name) || mag<=weights.namedMagnitude) && commonName(aliases);
    }));
    const order=(a,b)=>b.score-a.score || a.id-b.id;

    let seasonKey='';
    const seasons=new Map();
    // True when the last good evening is near.
    function ending(id,inputs){
        if(!seasons.has(id))seasons.set(id,night.season(id,inputs));
        const season=seasons.get(id);
        return season?.state==='ending' &&
            (Date.parse(season.date)-Date.parse(inputs.from))/86400000<weights.endingDays;
    }

    // duration in hours, floor in degrees, aperture in mm. Without a site, brightness alone ranks.
    // Returns [{id,result}] best first. Its first property is the length of the first page.
    function suggest({site,start,duration,floor,aperture,sky,exclude,limit=Infinity}){
        const found=[];
        for(const id of ids){
            const [name,,kind,,,dec]=rows[id];
            if([...same.get(id)].some(member=>exclude?.has(member)))continue;
            // Cheap checks first: brightness, and whether the target ever climbs high enough here.
            const spare=night.headroom(id,aperture,sky);
            if(spare<0 || site && 90-Math.abs(site[0]/100-dec)<floor)continue;
            const result=site?night.assess(id,{site,start,duration,floor,aperture,sky}):null;
            if(result?.reason)continue;
            const score=weights.headroom*Math.min(spare,weights.headroomCap)+weights.altitude*Math.min(result?.peak||0,weights.altitudeCap)+
                (/^M\d/.test(name)?weights.messier:0)+(famous.has(id)?weights.named:0)+
                (kind===0?weights.star:0)+
                (kind===5 && !/^M\d/.test(name) && sizes[id]>weights.diffuseSize?weights.diffuse:0);
            found.push({id,result,score});
        }
        found.sort(order);
        if(site){
            const ahead=night.shift(site,start),time=new Date(start);
            const inputs={site,from:night.evening(start,ahead),clock:[time.getHours(),time.getMinutes()],duration,floor,shift:ahead};
            const key=JSON.stringify(inputs);
            if(key!==seasonKey){seasonKey=key;seasons.clear();}
            for(const target of found.slice(0,weights.seasons))
                if(ending(target.id,inputs))target.score+=weights.ending;
            found.sort(order);
        }
        // Keep the best of each object, then mix kinds in the first page. Later pages fill freely.
        const taken=new Set(),counts={},first=[],rest=[];
        for(const {id,result} of found){
            if(taken.has(id))continue;
            for(const member of same.get(id))taken.add(member);
            const kind=rows[id][2];
            if(first.length<firstPage && (counts[kind]||0)<(kind===0?stars:perKind)){
                counts[kind]=(counts[kind]||0)+1;
                first.push({id,result});
            }else rest.push({id,result});
        }
        const list=[...first,...rest].slice(0,limit);
        list.first=Math.min(first.length,list.length);
        return list;
    }

    // Catalog sizes of large open clusters are often far too small.
    const sized=id=>sizes[id] && !(rows[id][2]===2 && sizes[id]>=15);
    // The saved eyepiece which frames this target, or undefined when none is wide enough.
    function framed(id,views,kit){
        const size=sizes[id];
        const fits=views.filter(view=>view.angle*60>=size);
        // Nearest twice the size, without more power than a small target or this aperture takes well.
        const most=(size<=3?1:0.7)*kit.scopes[kit.active][0];
        const off=view=>Math.abs(view.angle*60-2*size);
        return fits.filter(view=>view.mag<=most).sort((a,b)=>off(a)-off(b))[0] ||
            fits.sort((a,b)=>a.mag-b.mag)[0];
    }
    // The view to start with: framed when the size is known, high power for planets and double
    // stars, and otherwise the widest.
    function eyepiece(id,kit){
        const views=Equipment.compare(kit,[1,6].includes(rows[id][2])?'detail':'find');
        return sized(id) && framed(id,views,kit) || views[0];
    }
    // One line about the saved eyepiece for this target, or '' when there is nothing sure to say.
    function framing(id,kit){
        if(!kit || !sized(id))return '';
        const views=Equipment.compare(kit,'find');
        if(!views.length)return '';
        const best=framed(id,views,kit);
        if(!best)return 'Wider than the view, use your lowest power';
        return 'Fits your '+kit.lenses[best.index][0]+' mm eyepiece'+
            (best.multiplier>1?' with your '+best.multiplier+'x Barlow':'');
    }
    return {suggest,framing,eyepiece,weights};
}
if(typeof module!=='undefined')module.exports=makeSuggest;
