// SPDX-License-Identifier: GPL-3.0-only
// Moon, darkness and target verdicts. No DOM and no storage.
'use strict';
function makeNight(rows,sizes,planner){
    const rad=Math.PI/180;
    const sin=x=>Math.sin(x*rad), cos=x=>Math.cos(x*rad);
    const clamp=x=>Math.max(-1,Math.min(1,x));
    const limits={
        step:300000, // Sampling interval, ms.
        deepKinds:[4,5], // Galaxies and nebulae need full darkness and little moonlight.
        pointKinds:[0,6], // Stars and double stars.
        moonUp:-0.826, // Altitude of the Moon's centre at rise and set, degrees.
        moonLit:25, // A Moon lit more than this, in percent, gets in the way.
        moonNear:15, // Degrees.
        deepMinutes:60, // Time without that Moon which a deep kind needs.
        // Naked-eye limit: zero - 5*log10(10^(offset - sky/5) + 1).
        eyeZero:7.93, eyeOffset:4.316, pupil:7, // Pupil in mm.
        // Magnitudes to keep in hand below the telescope limit.
        pointMargin:0.5, extendedMargin:1.5,
        // A deep kind needs sky >= surface - surfaceOffset - surfaceBonus*max(0, bonusMag - mag).
        surfaceOffset:2.3, surfaceBonus:1.2, bonusMag:6
    };

    // Truncated lunar series: about half a degree, for rise, set and glare.
    // RA and Dec are of date, about 0.4 degrees from the catalog's J2000 positions.
    function moon(time,site){
        if(!site)return null;
        const days=time/86400000-10957.5;
        const anomaly=134.963+13.064993*days;
        const node=93.272+13.229350*days;
        const elongation=297.850+12.190749*days;
        const sunAnomaly=357.529+0.98560028*days;
        const sunLon=280.459+0.98564736*days+1.915*sin(sunAnomaly)+0.020*sin(2*sunAnomaly);
        const lon=218.316+13.176396*days+6.289*sin(anomaly)+1.274*sin(2*elongation-anomaly)+
            0.658*sin(2*elongation)-0.186*sin(sunAnomaly);
        const lat=5.128*sin(node);
        const tilt=23.439;
        const ra=(Math.atan2(sin(lon)*cos(tilt)-Math.tan(lat*rad)*sin(tilt),cos(lon))/rad+360)%360;
        const dec=Math.asin(sin(lat)*cos(tilt)+cos(lat)*sin(tilt)*sin(lon))/rad;
        const geocentric=planner.horizontal(time,site)(null,[null,null,0,null,ra,dec]).alt;
        // Parallax: seen from the surface, the Moon sits up to 0.95 degrees lower.
        const alt=geocentric-0.951*cos(geocentric);
        const lit=(1-cos(lat)*cos(lon-sunLon))*50;
        return {alt,ra,dec,lit};
    }
    function separation(ra1,dec1,ra2,dec2){
        return Math.acos(clamp(sin(dec1)*sin(dec2)+cos(dec1)*cos(dec2)*cos(ra1-ra2)))/rad;
    }
    function darkness(time,site){
        const alt=planner.solarAltitude(time,site);
        return alt<=-18?'full':alt<=-12?'late':'none';
    }
    // sky is the sky brightness in magnitudes per square arcsecond, aperture is in mm.
    function tooFaint(id,aperture,sky){
        const [,,kind,mag]=rows[id];
        const eye=limits.eyeZero-5*Math.log10(10**(limits.eyeOffset-sky/5)+1);
        const scope=eye+5*Math.log10(aperture/limits.pupil);
        if(mag>scope-(limits.pointKinds.includes(kind)?limits.pointMargin:limits.extendedMargin))return true;
        const size=sizes[id];
        if(!limits.deepKinds.includes(kind) || !size)return false;
        const surface=mag+2.5*Math.log10(Math.PI/4*(size*60)**2);
        return sky<surface-limits.surfaceOffset-limits.surfaceBonus*Math.max(0,limits.bonusMag-mag);
    }

    // The Sun and Moon do not depend on the target: targets of one session share their samples.
    const cache=new Map();
    function samples(site,start,duration){
        const key=[site[0],site[1],start,duration].join();
        let list=cache.get(key);
        if(list)return list;
        list=[];
        // Each sample covers the time up to the next one, never past the end of the session.
        const end=start+duration*3600000;
        for(let time=start;time<end;time+=limits.step){
            const lunar=moon(time,site),up=lunar.alt>=limits.moonUp;
            list.push({time,until:Math.min(time+limits.step,end),at:planner.horizontal(time,site),dark:darkness(time,site),
                moon:lunar,up,glare:up && lunar.lit>limits.moonLit});
        }
        if(cache.size>=100)cache.clear();
        cache.set(key,list);
        return list;
    }

    // Verdict for one target in one session: duration in hours, floor in degrees.
    // Solar system objects have no fixed position and get null, as does a missing site.
    function assess(id,{site,start,duration,floor,aperture,sky}){
        const [,,kind,,ra,dec]=rows[id];
        if(kind===1 || !site)return null;
        const deep=limits.deepKinds.includes(kind);
        const spans=[];
        let above=false,best=null,peak=null,clear=0,previous=null;
        for(const sample of samples(site,start,duration)){
            const alt=sample.at(id).alt;
            above=above || alt>=floor;
            if(alt<floor || (sample.dark!=='full' && (deep || sample.dark!=='late'))){
                previous=null;
                continue;
            }
            if(previous && previous.up===sample.up && previous.glare===sample.glare){
                spans[spans.length-1].end=sample.until;
            }else spans.push({start:sample.time,end:sample.until,moon:sample.glare});
            if(!sample.glare)clear+=(sample.until-sample.time)/60000;
            previous=sample;
            if(!best || alt>peak){best=sample;peak=alt;}
        }
        const verdict=(reason,text)=>({spans,peak,peakTime:best?best.time:null,reason,text});
        if(!best)return verdict('low',above?'Not dark enough in these hours':`Below ${floor}° in these hours`);
        if(tooFaint(id,aperture,sky))return verdict('faint','Too faint for this sky');
        if(best.glare){
            const apart=separation(ra,dec,best.moon.ra,best.moon.dec);
            if(apart<limits.moonNear)return verdict('near-moon',`Moon ${Math.round(apart)}° away`);
        }
        if(deep && clear<limits.deepMinutes)return verdict('moonlight','Moonlight will hide faint detail');
        return verdict(null,'');
    }
    const localDate=d=>[d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,'0')).join('-');
    // Evenings from first ('YYYY-MM-DD') in local time. clock is the start time,
    // on the next calendar day when before noon. Targets are ids, the rest is as in assess.
    function nights({ids,site,first,count,clock:[hour,minute],duration,floor,aperture,sky}){
        if(!site)return [];
        const [year,month,day]=first.split('-').map(Number);
        const local=(i,h,m=0)=>new Date(year,month-1,day+i,h,m).getTime();
        const litAtMidnight=i=>moon(local(i+1,0),site).lit;
        return Array.from({length:count},(_,i)=>{
            const start=local(hour<12?i+1:i,hour,minute);
            // Full darkness between 18:00 and 07:00, in parts with and without the Moon.
            const from=local(i,18),to=local(i+1,7),bar=[];
            let previous=null;
            for(let time=from;time<to;time+=limits.step){
                if(darkness(time,site)!=='full'){previous=null;continue;}
                const lunar=moon(time,site),glare=lunar.alt>=limits.moonUp && lunar.lit>limits.moonLit;
                const end=(Math.min(time+limits.step,to)-from)/(to-from);
                if(previous===glare)bar[bar.length-1].to=end;
                else bar.push({from:(time-from)/(to-from),to:end,moon:glare});
                previous=glare;
            }
            // The whole night, from noon to noon.
            let fullDark=bar.length>0;
            for(let time=local(i,12);!fullDark && time<local(i+1,12);time+=limits.step)
                fullDark=darkness(time,site)==='full';
            const verdicts=ids.map(id=>assess(id,{site,start,duration,floor,aperture,sky})).filter(Boolean);
            const lit=litAtMidnight(i);
            return {date:localDate(new Date(year,month-1,day+i,12)),start,bar,
                good:verdicts.filter(v=>!v.reason).length,total:verdicts.length,fullDark,
                newMoon:lit<litAtMidnight(i-1) && lit<litAtMidnight(i+1)};
        });
    }
    return {moon,separation,darkness,tooFaint,assess,nights};
}
if(typeof module!=='undefined')module.exports=makeNight;
