// SPDX-License-Identifier: GPL-3.0-only
// Sky events seen from one site, and Jupiter's moons. No DOM and no storage.
'use strict';
function makeEvents(Astronomy){
    const day=86400000,minute=60000;
    const limits={
        up:10, // Degrees: lowest altitude for oppositions, pairings and Jupiter.
        low:5, // Mercury and Venus at greatest elongation are low: degrees with the Sun at -6.
        radiant:20, // A radiant which stays lower than this in the dark is left out.
        dark:-6, // Sun altitude for planets, degrees.
        meteorDark:-12, // Sun altitude for meteors.
        planetGap:1.5,moonGap:2, // Widest pairings, degrees.
        // A penumbral eclipse shows as a faint shading only when the penumbra reaches
        // this far across the Moon (penumbral magnitude). Weaker ones are left out.
        penumbral:0.7
    };
    const planets=['Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune'];
    const radii={Sun:695700,Moon:1737.4,Mars:3396,Jupiter:71492,Saturn:60268,Uranus:25559,Neptune:24764}; // km, equatorial.
    // Table 5 of the IMO Meteor Shower Calendar 2027, https://imo.net/files/meteor-shower/cal2027.pdf
    // [name, solar longitude of the maximum (J2000), ZHR, radiant RA and Dec in degrees]
    const showers=[
        ['Quadrantid',283.15,80,230,49],
        ['April Lyrid',32.32,18,271,34],
        ['Eta Aquariid',45.5,50,338,-1],
        ['Southern Delta Aquariid',128,25,340,-16],
        ['Perseid',140.0,110,48,58],
        ['Orionid',208,20,95,16],
        ['Leonid',235.27,15,152,22],
        ['Geminid',262.2,150,112,33],
        ['Ursid',270.7,10,217,76]
    ];
    const km=Astronomy.KM_PER_AU,deg=180/Math.PI;
    const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
    const length=a=>Math.sqrt(dot(a,a));
    const direction=az=>['north','northeast','east','southeast','south','southwest','west','northwest'][Math.round(az/45)%8];
    const where=at=>`${Math.round(at.altitude)}° up in the ${direction(at.azimuth)}`;

    function observing(site){
        const observer=new Astronomy.Observer(site[0]/100,site[1]/100,0);
        const offset=site[1]/36000*day; // Local solar time ahead of UTC.
        // Geocentric J2000 positions come from a cubic through samples this far apart, days:
        // a full ephemeris call at every step is too slow for a phone.
        const spacing={Moon:0.5,Mercury:2,Venus:4},samples=new Map(),frames=new Map();
        function position(body,time){
            const step=(spacing[body]||8)*day,i=Math.floor(time/step),p=time/step-i;
            const weights=[-p*(p-1)*(p-2)/6,(p+1)*(p-1)*(p-2)/2,-(p+1)*p*(p-2)/2,(p+1)*p*(p-1)/6];
            let x=0,y=0,z=0;
            for(let n=0;n<4;n++){
                const key=body+(i+n-1);
                let v=samples.get(key);
                if(!v)samples.set(key,v=Astronomy.GeoVector(body,new Date((i+n-1)*step),true));
                x+=weights[n]*v.x;y+=weights[n]*v.y;z+=weights[n]*v.z;
            }
            return {x,y,z};
        }
        // Precession and nutation hardly change in a day, so one rotation serves a whole day
        // and only the Earth's turn is worked out at each step. That is far cheaper than the
        // library's full horizon transform.
        const tilts=new Map();
        const phi=site[0]/100/deg,east=site[1]/100;
        const squash=(1-1/298.257223563)**2; // WGS 84.
        const curve=6378.137/km/Math.sqrt(Math.cos(phi)**2+squash*Math.sin(phi)**2);
        const axial=curve*Math.cos(phi),polar=curve*squash*Math.sin(phi);
        function tilt(time){
            const key=Math.floor(time/day);
            let found=tilts.get(key);
            if(!found)tilts.set(key,found=Astronomy.Rotation_EQJ_EQD(new Date((key+0.5)*day)));
            return found.rot;
        }
        // Where a body, or a fixed J2000 direction, is seen: {altitude,azimuth,dist,vec}.
        // vec is topocentric, equator of date.
        function look(body,time){
            const named=typeof body==='string',v=named?position(body,time):body,r=tilt(time);
            // Sidereal time at the site.
            const turn=((280.46061837+360.98564736629*(time/day-10957.5)+east)%360)/deg;
            const cos=Math.cos(turn),sin=Math.sin(turn);
            const vec={
                x:r[0][0]*v.x+r[1][0]*v.y+r[2][0]*v.z-(named?axial*cos:0),
                y:r[0][1]*v.x+r[1][1]*v.y+r[2][1]*v.z-(named?axial*sin:0),
                z:r[0][2]*v.x+r[1][2]*v.y+r[2][2]*v.z-(named?polar:0)
            };
            const dist=length(vec);
            const meridian=(vec.x*cos+vec.y*sin)/dist,across=(vec.y*cos-vec.x*sin)/dist,axis=vec.z/dist;
            const zenith=meridian*Math.cos(phi)+axis*Math.sin(phi);
            const northward=axis*Math.cos(phi)-meridian*Math.sin(phi);
            const altitude=Math.asin(Math.max(-1,Math.min(1,zenith)))*deg;
            return {altitude:altitude+Astronomy.Refraction('normal',altitude),
                azimuth:(Math.atan2(across,northward)*deg+360)%360,dist:named?dist:Infinity,vec};
        }
        // The local solar midnight nearest to time.
        const midnight=time=>Math.round((time+offset)/day)*day-offset;
        const noonBefore=time=>Math.floor((time+offset)/day)*day-offset+day/2;
        return {observer,position,look,midnight,noonBefore};
    }
    const lit=(body,time)=>Math.round(Astronomy.Illumination(body,new Date(time)).phase_fraction*100);
    const magnitude=(body,time)=>Astronomy.Illumination(body,new Date(time)).mag.toFixed(1).replace('-','−');
    const event=(type,time,start,end,title,detail,bodies)=>({type,time:Math.round(time),
        start:Math.round(start),end:Math.round(end),title,detail,bodies});

    // The part of from..to with body above the horizon: its ends, and the moment nearest peak,
    // preferring one with the body 3 degrees clear of the horizon.
    function above(seen,body,from,to,peak){
        let first=null,last=null,best=null,clear=null;
        const step=2*minute,nearer=(t,old)=>old===null || Math.abs(t-peak)<Math.abs(old-peak);
        for(let time=from;time<to+step;time+=step){
            const t=Math.min(time,to),{altitude}=seen.look(body,t);
            if(altitude<=0)continue;
            first??=t;
            last=t;
            if(nearer(t,best))best=t;
            if(altitude>=3 && nearer(t,clear))clear=t;
        }
        if(first===null)return null;
        if(seen.look(body,peak).altitude>=3)return {first,last,best:peak};
        return {first,last,best:clear??best};
    }

    // Part of the Sun's disk which the Moon covers, 0 to 1.
    function covered(seen,time){
        const sun=seen.look('Sun',time),moon=seen.look('Moon',time);
        const R=Math.asin(radii.Sun/(sun.dist*km)),r=Math.asin(radii.Moon/(moon.dist*km));
        const d=Astronomy.AngleBetween(sun.vec,moon.vec)/deg;
        if(d>=R+r)return 0;
        if(d<=Math.abs(R-r))return r>=R?1:r*r/(R*R);
        const a=Math.acos((d*d+R*R-r*r)/(2*d*R)),b=Math.acos((d*d+r*r-R*R)/(2*d*r));
        return (R*R*(a-Math.sin(2*a)/2)+r*r*(b-Math.sin(2*b)/2))/(Math.PI*R*R);
    }
    function solarEclipses(seen,from,to){
        const list=[];
        for(let e=Astronomy.SearchLocalSolarEclipse(new Date(from-day),seen.observer);
            e.peak.time.date.getTime()<to;e=Astronomy.NextLocalSolarEclipse(e.peak.time,seen.observer)){
            const peak=e.peak.time.date.getTime();
            const up=above(seen,'Sun',e.partial_begin.time.date.getTime(),e.partial_end.time.date.getTime(),peak);
            if(!up)continue;
            // Total or annular only if the Sun is up for some of that phase.
            const central=e.total_begin &&
                above(seen,'Sun',e.total_begin.time.date.getTime(),e.total_end.time.date.getTime(),peak);
            const time=central?central.best:up.best;
            const percent=Math.round((time===peak?e.obscuration:covered(seen,time))*100);
            if(percent<1)continue;
            const sun=seen.look('Sun',time);
            let title,detail;
            if(central){
                const total=e.kind==='total';
                const seconds=Math.round((e.total_end.time.date-e.total_begin.time.date)/1000);
                title=(total?'Total':'Annular')+' solar eclipse';
                detail=`${total?'Total':'Annular'} for ${Math.floor(seconds/60)} min ${seconds%60} s, `+
                    `${total?'':percent+'% covered, '}Sun ${where(sun)}`;
            }else{
                title=`Partial solar eclipse, ${Math.min(percent,99)}% covered`;
                detail=(time===peak?'At maximum the':seen.look('Sun',peak).altitude>0?'The':'Below the horizon at maximum. The')+
                    ` Sun is ${where(sun)}`;
            }
            list.push(event('solar-eclipse',time,up.first,up.last,title,
                detail+'. Use a certified solar filter',['Sun','Moon']));
        }
        return list;
    }

    // How far the penumbra reaches across the Moon at mid eclipse, in Moon diameters.
    function penumbralMagnitude(time){
        const moon=Astronomy.GeoVector('Moon',time,true),sun=Astronomy.GeoVector('Sun',time,true);
        const m=length(moon)*km,s=length(sun)*km;
        const apart=Math.PI-Astronomy.AngleBetween(moon,sun)/deg;
        const semi=Math.asin(radii.Moon/m),sunSemi=Math.asin(radii.Sun/s);
        // Earth's shadow cone, with 1% for the atmosphere.
        const penumbra=1.01*(6378/m+6378/s)+sunSemi;
        return (penumbra+semi-apart)/(2*semi);
    }
    function lunarEclipses(seen,from,to){
        const list=[];
        for(let e=Astronomy.SearchLunarEclipse(new Date(from-day));e.peak.date.getTime()<to;
            e=Astronomy.NextLunarEclipse(e.peak)){
            const peak=e.peak.date.getTime(),faint=e.kind==='penumbral';
            if(faint && penumbralMagnitude(e.peak)<limits.penumbral)continue;
            const half=(faint?e.sd_penum:e.sd_partial)*minute;
            const up=above(seen,'Moon',peak-half,peak+half,peak);
            if(!up)continue;
            const length=Math.round(2*e.sd_total),parts=[];
            // For a total eclipse the best moment is within totality, if any of that is in view.
            const total=e.kind==='total' &&
                above(seen,'Moon',peak-e.sd_total*minute,peak+e.sd_total*minute,peak);
            const time=total?total.best:up.best,moon=seen.look('Moon',time);
            if(e.kind==='total'){
                if(!total)parts.push('Totality is below the horizon here');
                else parts.push(total.last-total.first<2*e.sd_total*minute-minute?
                    `Totality lasts ${length} min, only part of it with the Moon up`:`Totality lasts ${length} min`);
            }else if(faint)parts.push('A slight shading on one side of the Moon');
            else parts.push(`${Math.max(1,Math.round(e.obscuration*100))}% of the Moon in the umbra`);
            if(seen.look('Moon',peak).altitude<=0)parts.push('Moon below the horizon at mid eclipse');
            parts.push('Moon '+where(moon));
            list.push(event('lunar-eclipse',time,up.first,up.last,
                e.kind[0].toUpperCase()+e.kind.slice(1)+' lunar eclipse',parts.join('. '),['Moon']));
        }
        return list;
    }

    function oppositions(seen,from,to){
        const list=[];
        for(const body of planets.slice(2)){
            for(let found=Astronomy.SearchRelativeLongitude(body,0,new Date(from-day));found.date.getTime()<to;
                found=Astronomy.SearchRelativeLongitude(body,0,new Date(found.date.getTime()+30*day))){
                const middle=seen.midnight(found.date.getTime());
                let best=null,first=null,last=null;
                for(let time=middle-day/2;time<=middle+day/2;time+=10*minute){
                    const at=seen.look(body,time);
                    if(at.altitude<limits.up || seen.look('Sun',time).altitude>limits.dark)continue;
                    first??=time;
                    last=time;
                    if(!best || at.altitude>best.at.altitude)best={time,at};
                }
                if(!best)continue;
                const size=2*Math.asin(radii[body]/(best.at.dist*km))*deg*3600;
                list.push(event('opposition',best.time,first,last,body+' at opposition',
                    `Magnitude ${magnitude(body,best.time)}, ${size.toFixed(1)}″ across, ${where(best.at)}`,[body]));
            }
        }
        return list;
    }

    function elongations(seen,from,to){
        const list=[];
        for(const body of ['Mercury','Venus']){
            let found=Astronomy.SearchMaxElongation(body,new Date(from-day));
            for(;found.time.date.getTime()<to;
                found=Astronomy.SearchMaxElongation(body,new Date(found.time.date.getTime()+10*day))){
                const noon=seen.noonBefore(found.time.date.getTime());
                const evening=found.visibility==='evening';
                const dusk=Astronomy.SearchAltitude('Sun',seen.observer,evening?-1:1,
                    new Date(evening?noon:noon-day/2),0.6,limits.dark);
                if(!dusk)continue;
                const time=dusk.date.getTime(),at=seen.look(body,time);
                if(at.altitude<limits.low)continue;
                // From sunset to the planet setting, or from its rise to sunrise.
                const horizon=(who,way)=>Astronomy.SearchRiseSet(who,seen.observer,way,
                    new Date(evening?time-day/8:time-day/4),0.6)?.date.getTime();
                const start=(evening?horizon('Sun',-1):horizon(body,1))??time;
                const end=(evening?horizon(body,-1):horizon('Sun',1))??time;
                list.push(event('elongation',time,Math.min(start,time),Math.max(end,time),
                    `${body} at greatest elongation`,
                    `${evening?'Evening':'Morning'} sky, ${Math.round(found.elongation)}° from the Sun. `+
                    `${where(at)} at ${evening?'dusk':'dawn'}, magnitude ${magnitude(body,time)}, `+
                    `${lit(body,time)}% lit`,[body]));
            }
        }
        return list;
    }

    // Geocentric directions, sampled once a day, find the dates worth a closer look.
    function pairings(seen,from,to){
        // Whole days, so that the results do not depend on the time of day asked at.
        const first=(Math.floor(from/day)-2)*day,count=Math.ceil((to-from)/day)+5;
        const unit=v=>{const n=length(v);return {x:v.x/n,y:v.y/n,z:v.z/n};};
        const tracks=planets.map(body=>Array.from({length:count},(_,i)=>
            unit(seen.position(body,first+i*day))));
        const apart=(a,b)=>Math.acos(Math.max(-1,Math.min(1,dot(a,b)/length(a)/length(b))))*deg;
        // A body this close to the Sun cannot be 10 degrees up with the Sun 6 degrees down.
        const suns=Array.from({length:count},(_,i)=>unit(seen.position('Sun',first+i*day)));
        const clear=tracks.map(track=>track.map((v,i)=>apart(v,suns[i])>limits.up-limits.dark-2));
        // Closest visible moment in a span: both high enough and the sky dark enough.
        function closest(a,b,begin,finish,step){
            let best=null,start=null,end=null;
            for(let time=begin;time<=finish;time+=step){
                if(seen.look('Sun',time).altitude>limits.dark)continue;
                const one=seen.look(a,time);
                if(one.altitude<limits.up)continue;
                const two=seen.look(b,time);
                if(two.altitude<limits.up)continue;
                const gap=Astronomy.AngleBetween(one.vec,two.vec);
                // Between near equal separations, the higher view wins.
                const score=gap-0.002*Math.min(one.altitude,two.altitude);
                if(!best || score<best.score)best={time,gap,score,one,two};
            }
            return best;
        }
        const list=[];
        function add(a,b,best){
            if(best.time<from || best.time>=to)return;
            // The span: while this night keeps them in view and about as close.
            const near=time=>seen.look('Sun',time).altitude<=limits.dark &&
                [a,b].every(body=>seen.look(body,time).altitude>=limits.up) &&
                Astronomy.AngleBetween(seen.look(a,time).vec,seen.look(b,time).vec)<=best.gap+0.5;
            let start=best.time,end=best.time;
            while(start>best.time-day/2 && near(start-10*minute))start-=10*minute;
            while(end<best.time+day/2 && near(end+10*minute))end+=10*minute;
            const moon=a==='Moon';
            const hidden=moon && best.gap<Math.asin(radii.Moon/(best.one.dist*km))*deg;
            const low=best.one.altitude<best.two.altitude?best.one:best.two;
            list.push(event('pairing',best.time,start,end,
                hidden?`Moon occults ${b}`:`${a} ${best.gap.toFixed(1)}° from ${b}`,
                moon?`Moon ${lit('Moon',best.time)}% lit, ${where(low)}`:
                    `${a} magnitude ${magnitude(a,best.time)}, ${b} magnitude ${magnitude(b,best.time)}, ${where(low)}`,
                [a,b]));
        }
        for(let i=0;i<planets.length;i++)for(let j=i+1;j<planets.length;j++){
            const near=k=>k<count && apart(tracks[i][k],tracks[j][k])<limits.planetGap+1;
            for(let k=0;k<count;k++){
                if(!near(k))continue;
                let best=null;
                for(;near(k);k++){
                    // Skip days too wide to qualify at any hour.
                    if(apart(tracks[i][k],tracks[j][k])>limits.planetGap+1 || !clear[i][k] || !clear[j][k])continue;
                    const found=closest(planets[i],planets[j],first+k*day,first+(k+1)*day-1,20*minute);
                    if(found && (!best || found.score<best.score))best=found;
                }
                if(best && best.gap<=limits.planetGap)add(planets[i],planets[j],best);
            }
        }
        // The Moon moves about 13 degrees a day: look every six hours.
        const quarter=day/4,moons=Array.from({length:(count-1)*4},(_,n)=>
            unit(seen.position('Moon',first+n*quarter)));
        for(let i=0;i<5;i++){
            const gaps=moons.map((moon,n)=>{
                const a=tracks[i][n>>2],b=tracks[i][(n>>2)+1],part=(n%4)/4;
                return apart(moon,{x:a.x+(b.x-a.x)*part,y:a.y+(b.y-a.y)*part,z:a.z+(b.z-a.z)*part});
            });
            for(let n=1;n<gaps.length-1;n++){
                // Six hours from the closest sample the gap is at most 3 degrees more, and
                // parallax takes up to 1.
                if(gaps[n]>7 || gaps[n]>gaps[n-1] || gaps[n]>gaps[n+1])continue;
                if(!clear[i][n>>2])continue;
                const at=first+n*quarter;
                const rough=closest('Moon',planets[i],at-0.75*day,at+0.75*day,20*minute);
                if(!rough || rough.gap>limits.moonGap+0.3)continue;
                const best=closest('Moon',planets[i],rough.time-20*minute,rough.time+20*minute,2*minute);
                if(best.gap<=limits.moonGap)add('Moon',planets[i],best);
            }
        }
        return list;
    }

    // Ecliptic longitude of the Sun, equinox J2000.
    const toEcliptic=Astronomy.Rotation_EQJ_ECL();
    function solarLongitude(time){
        const v=Astronomy.RotateVector(toEcliptic,Astronomy.GeoVector('Sun',time,true));
        return Math.atan2(v.y,v.x)*deg;
    }
    function meteors(seen,from,to){
        const list=[];
        for(let year=new Date(from).getUTCFullYear()-1;year<=new Date(to).getUTCFullYear();year++){
            for(const [name,longitude,rate,ra,dec] of showers){
                // The Sun is at longitude 280 about January 1.
                const guess=Date.UTC(year,0,1)+((longitude-280+360)%360)/0.98565*day;
                if(guess<from-4*day || guess>to+4*day)continue;
                const peak=Astronomy.Search(time=>((solarLongitude(time)-longitude+540)%360)-180,
                    Astronomy.MakeTime(new Date(guess-3*day)),Astronomy.MakeTime(new Date(guess+3*day)));
                if(!peak)continue;
                const source={x:Math.cos(dec/deg)*Math.cos(ra/deg),y:Math.cos(dec/deg)*Math.sin(ra/deg),
                    z:Math.sin(dec/deg)};
                const middle=seen.midnight(peak.date.getTime());
                let best=null,start=null,end=null;
                for(let time=middle-day/2;time<=middle+day/2;time+=10*minute){
                    const sun=seen.look('Sun',time).altitude;
                    if(sun>limits.meteorDark)continue;
                    const radiant=seen.look(source,time);
                    if(radiant.altitude<limits.radiant)continue;
                    start??=time;
                    end=time;
                    // The rate goes with the sine of the altitude; a bright Moon hides faint meteors.
                    const moon=seen.look('Moon',time).altitude>0?lit('Moon',time):0;
                    const score=Math.sin(radiant.altitude/deg)*(1-0.6*moon/100)*(sun>-18?0.8:1);
                    if(!best || score>best.score)best={time,score,radiant};
                }
                if(!best)continue;
                const moonUp=seen.look('Moon',best.time).altitude>0;
                list.push(event('meteors',best.time,start,end,`${name} meteors peak`,
                    `ZHR ${rate}. Radiant ${where(best.radiant)}, `+
                    `Moon ${lit('Moon',best.time)}% lit and ${moonUp?'up':'below the horizon'}`,[name+'s']));
            }
        }
        return list;
    }

    // Events seen from site ([lat*100, lon*100]) in days from the time from, in ms.
    function year({site,from,days=366}){
        if(!site)return [];
        const seen=observing(site),to=from+days*day;
        return [solarEclipses,lunarEclipses,oppositions,elongations,pairings,meteors]
            .flatMap(find=>find(seen,from,to))
            .filter(e=>e.end>=from && e.time<to)
            .sort((a,b)=>a.time-b.time);
    }

    // Transits of Jupiter's large moons and of their shadows, clipped to from..to and to
    // the time with Jupiter high enough in a dark enough sky.
    function jupiter({site,from,to}){
        if(!site)return [];
        const seen=observing(site);
        const names=['Io','Europa','Ganymede','Callisto'];
        const flattening=71492/66854; // Equatorial over polar radius.
        const cache=new Map();
        // What is on the disk at time: a Set of 'Io transit' and the like.
        function disk(time){
            let found=cache.get(time);
            if(found)return found;
            found=new Set();
            cache.set(time,found);
            if(seen.look('Sun',time).altitude>limits.dark || seen.look('Jupiter',time).altitude<limits.up)
                return found;
            const now=Astronomy.MakeTime(new Date(time));
            const centre=Astronomy.GeoVector('Jupiter',now,false),here=Astronomy.ObserverVector(now,seen.observer,false);
            const sight={x:centre.x-here.x,y:centre.y-here.y,z:centre.z-here.z};
            // Light left Jupiter this long ago.
            const left=now.AddDays(-length(sight)/Astronomy.C_AUDAY);
            const sun=Astronomy.HelioVector('Jupiter',left);
            const pole=Astronomy.RotationAxis('Jupiter',left).north;
            // Stretch along the pole, so that the planet is a sphere.
            const round=v=>{
                const along=(flattening-1)*dot(v,pole);
                return {x:v.x+along*pole.x,y:v.y+along*pole.y,z:v.z+along*pole.z};
            };
            const moons=Astronomy.JupiterMoons(left);
            const toEarth=round({x:-sight.x,y:-sight.y,z:-sight.z}),toSun=round({x:-sun.x,y:-sun.y,z:-sun.z});
            for(const name of names){
                const moon=round(moons[name.toLowerCase()]);
                for(const [kind,towards] of [['transit',toEarth],['shadow',toSun]]){
                    const along=dot(moon,towards)/length(towards);
                    if(along>0 && Math.sqrt(Math.max(0,dot(moon,moon)-along*along))<=radii.Jupiter/km)
                        found.add(name+' '+kind);
                }
            }
            return found;
        }
        // The change between two times, to a few seconds.
        function edge(key,a,b){
            const was=disk(a).has(key);
            while(b-a>5000){
                const middle=Math.round((a+b)/2);
                if(disk(middle).has(key)===was)a=middle;
                else b=middle;
            }
            return b;
        }
        const list=[],open=new Map();
        const close=(key,end)=>{
            const [moon,kind]=key.split(' ');
            list.push({moon,kind,start:open.get(key),end});
            open.delete(key);
        };
        let previous=from;
        for(let time=from;;time=Math.min(time+5*minute,to)){
            const now=disk(time);
            for(const key of now)if(!open.has(key))open.set(key,time===from?from:edge(key,previous,time));
            for(const key of [...open.keys()])if(!now.has(key))close(key,edge(key,previous,time));
            if(time>=to)break;
            previous=time;
        }
        for(const key of [...open.keys()])close(key,to);
        return list.sort((a,b)=>a.start-b.start);
    }
    return {year,jupiter};
}
if(typeof module!=='undefined')module.exports=makeEvents;
