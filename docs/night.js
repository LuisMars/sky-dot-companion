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
        surfaceOffset:2.3, surfaceBonus:1.2, bonusMag:6,
        nightDark:3600000, // Darkness left before dawn for tonight to start now, ms.
        seasonStep:900000, // Altitude sampling interval within an evening, ms.
        seasonDarkStep:300000, // Darkness is finer: a few minutes decide whether an evening counts.
        seasonMinutes:60, // Usable time which makes an evening good, or all the dark time if shorter.
        seasonDark:15, // Evenings with less dark time than this are skipped, minutes.
        seasonDays:366, // Evenings looked at.
        seasonBridge:3, // Skipped evenings from the first one which still leave a good run current.
        ending:45 // Days to the last good evening.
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
    // When tonight starts, rounded up to a quarter hour once it has. The night, from one
    // local noon to the next, counts from the Sun at -18 degrees, or at -12 if it never
    // gets to -18. Past the middle of that darkness with under an hour of it left, the next
    // night is meant.
    // Without either darkness, or without a site, tonight starts now.
    function tonight(time,site){
        const now=Math.ceil(time/900000)*900000;
        if(!site)return now;
        const day=86400000,east=site[1]/36000*day;
        const noon=Math.floor((time+east-day/2)/day)*day+day/2-east;
        for(const from of [noon,noon+day])for(const level of [-18,-12]){
            let first=null,end=null;
            for(let t=Math.ceil(from/limits.step)*limits.step;t<from+day;t+=limits.step){
                if(planner.solarAltitude(t,site)>level)continue;
                first??=t;
                end=t+limits.step;
            }
            if(first===null)continue;
            if(time<first)return first;
            if(end-time>=limits.nightDark || time<(first+end)/2)return now;
            break; // This night is over: look at the next one.
        }
        return now;
    }
    // sky is the sky brightness in magnitudes per square arcsecond, aperture is in mm.
    // Magnitudes to spare under this sky and aperture. Negative is too faint.
    function headroom(id,aperture,sky){
        const [,,kind,mag]=rows[id];
        const eye=limits.eyeZero-5*Math.log10(10**(limits.eyeOffset-sky/5)+1);
        const scope=eye+5*Math.log10(aperture/limits.pupil);
        const spare=scope-(limits.pointKinds.includes(kind)?limits.pointMargin:limits.extendedMargin)-mag;
        const size=sizes[id];
        if(!limits.deepKinds.includes(kind) || !size)return spare;
        const surface=mag+2.5*Math.log10(Math.PI/4*(size*60)**2);
        return Math.min(spare,sky-(surface-limits.surfaceOffset-limits.surfaceBonus*Math.max(0,limits.bonusMag-mag)));
    }
    const tooFaint=(id,aperture,sky)=>headroom(id,aperture,sky)<0;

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
        let above=false,best=null,peak=null,usable=0,clear=0,previous=null;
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
            const minutes=(sample.until-sample.time)/60000;
            usable+=minutes;
            if(!sample.glare)clear+=minutes;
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
        // Only when the Moon takes time away: a short window alone is not its fault.
        if(deep && clear<Math.min(limits.deepMinutes,usable))return verdict('moonlight','Moonlight will hide faint detail');
        return verdict(null,'');
    }
    // Verdicts which are good, out of all of them. Moving bodies have none.
    function tally(verdicts){
        const judged=verdicts.filter(Boolean);
        return {good:judged.filter(v=>!v.reason).length,total:judged.length};
    }
    const localDate=d=>[d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,'0')).join('-');
    // Hours the site's solar time is ahead of the local clock. 3 hours or less count as none.
    function shift(site,time=Date.now()){
        if(!site)return 0;
        const hours=site[1]/1500+new Date(time).getTimezoneOffset()/60;
        return Math.abs(hours)>3?Math.round(hours):0;
    }
    // An evening runs from the site's noon to the next one. Times are local wall-clock times.
    function evening(time,shift){
        const d=new Date(time);
        return localDate(new Date(d.getFullYear(),d.getMonth(),d.getDate(),d.getHours()+shift-12,d.getMinutes()));
    }
    // The start on the clock [h,m] in the evening of date ('YYYY-MM-DD').
    function start(date,[hour,minute],shift){
        const [year,month,day]=date.split('-').map(Number);
        const later=Math.ceil((12-shift-hour-minute/60)/24);
        return new Date(year,month-1,day+later,hour,minute).getTime();
    }
    // Evenings from first ('YYYY-MM-DD'). clock is the local start time.
    // Targets are ids, the rest is as in assess.
    function nights({ids,site,first,count,clock,duration,floor,aperture,sky,shift:ahead=shift(site)}){
        if(!site)return [];
        const [year,month,day]=first.split('-').map(Number);
        // An hour of the site's day, on the local clock.
        const local=(i,h)=>new Date(year,month-1,day+i,h-ahead).getTime();
        const litAtMidnight=i=>moon(local(i+1,0),site).lit;
        return Array.from({length:count},(_,i)=>{
            const date=localDate(new Date(year,month-1,day+i,12));
            const begins=start(date,clock,ahead);
            // Full darkness between 18:00 and 07:00, in parts with and without the Moon.
            const from=local(i,18),to=local(i+1,7),bar=[];
            let previous=null,dark=0,moonlit=0;
            for(let time=from;time<to;time+=limits.step){
                if(darkness(time,site)!=='full'){previous=null;continue;}
                const lunar=moon(time,site),glare=lunar.alt>=limits.moonUp && lunar.lit>limits.moonLit;
                const until=Math.min(time+limits.step,to),end=(until-from)/(to-from);
                dark+=until-time;
                if(glare)moonlit+=until-time;
                if(previous===glare)bar[bar.length-1].to=end;
                else bar.push({from:(time-from)/(to-from),to:end,moon:glare});
                previous=glare;
            }
            // The whole night, from noon to noon.
            let fullDark=bar.length>0;
            for(let time=local(i,12);!fullDark && time<local(i+1,12);time+=limits.step)
                fullDark=darkness(time,site)==='full';
            const verdicts=ids.map(id=>assess(id,{site,start:begins,duration,floor,aperture,sky}));
            const lit=litAtMidnight(i);
            return {date,start:begins,bar,darkHours:Math.round(dark/3600000),moonHours:Math.round(moonlit/3600000),
                ...tally(verdicts),fullDark,
                newMoon:lit<litAtMidnight(i-1) && lit<litAtMidnight(i+1)};
        });
    }
    // Dates and darkness do not depend on the target: a plan shares these evenings.
    let yearKey='',year=[];
    function evenings(site,from,clock,duration,ahead){
        const key=[...site,from,...clock,duration,ahead].join();
        if(key!==yearKey){yearKey=key;year=[];}
        const [y,month,day]=from.split('-').map(Number);
        return i=>{
            if(year[i])return year[i];
            const date=localDate(new Date(y,month-1,day+i,12)),samples=[];
            const begins=start(date,clock,ahead),end=begins+duration*3600000;
            for(let time=begins;time<end;time+=limits.seasonStep){
                // Slices are judged at their middle, so that rising and setting targets come out even.
                const to=Math.min(time+limits.seasonStep,end);
                let full=0,late=0;
                for(let part=time;part<to;part+=limits.seasonDarkStep){
                    const length=Math.min(limits.seasonDarkStep,to-part),level=darkness(part+length/2,site);
                    if(level==='full')full+=length/60000;
                    else if(level==='late')late+=length/60000;
                }
                if(full+late)samples.push({full,late,at:planner.horizontal((time+to)/2,site)});
            }
            return year[i]={date,samples};
        };
    }
    // When the target is usable in the same hours over the next year, ignoring the Moon.
    // from is the evening to start at ('YYYY-MM-DD'), the rest is as in nights.
    // state is now, ending, later, never or always. date is the last good evening of
    // the current run (now, ending) or the first of the next one (later).
    function season(id,{site,from,clock,duration,floor,shift:ahead=shift(site)}){
        const kind=rows[id][2];
        if(kind===1 || !site)return null;
        const at=evenings(site,from,clock,duration,ahead),deep=limits.deepKinds.includes(kind);
        // true or false for a good or bad evening, null for one without darkness to judge.
        const judge=i=>{
            let dark=0,usable=0;
            for(const sample of at(i).samples){
                const minutes=deep?sample.full:sample.full+sample.late;
                if(!minutes)continue;
                dark+=minutes;
                if(sample.at(id).alt>=floor)usable+=minutes;
            }
            return dark<limits.seasonDark?null:usable>=Math.min(limits.seasonMinutes,dark);
        };
        // Every evening is judged: sampling can break a run for a day or two near its end.
        let good=null,last=0;
        for(let i=0;i<limits.seasonDays;i++){
            const found=judge(i);
            if(found===null)continue;
            // A first good evening this far ahead is not the run of tonight.
            if(good===null && found && i>limits.seasonBridge)return {state:'later',date:at(i).date};
            if(good===null)good=found;
            if(found===good){last=i;continue;}
            if(!good)return {state:'later',date:at(i).date};
            return {state:last<=limits.ending?'ending':'now',date:at(last).date};
        }
        return good===null?null:{state:good?'always':'never',date:null};
    }
    return {moonUp:limits.moonUp,moon,separation,darkness,tonight,headroom,tooFaint,assess,tally,shift,evening,start,nights,season};
}
if(typeof module!=='undefined')module.exports=makeNight;
