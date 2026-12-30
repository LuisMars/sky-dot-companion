// SPDX-License-Identifier: GPL-3.0-only
// The night on the Plan screen: altitude chart, time cursor and target details.
'use strict';
{
    const step=5*minute, svgNS='http://www.w3.org/2000/svg', chart=$('nightChart');
    // The Sun's altitude below which each shade of the chart starts.
    const shades=[[90,'day'],[-0.833,'civil'],[-6,'nautical'],[-12,'astronomical'],[-18,'dark']];
    const compass=['N','NE','E','SE','S','SW','W','NW'];
    const direction=az=>compass[Math.floor((az+382.5)/45)%8];
    const clocks=(from,to)=>localClock(from)+' to '+localClock(to);
    const sessionEnd=()=>session.start+session.duration*60*minute;
    // The time the observer picked on the chart, or null to follow the clock and the plan.
    let picked=null,key='',shape=null,drawn=null;
    // Curves and passages of the night in shape, worked out once for each target.
    const curves=new Map(),passes=new Map();
    const draw=(name,attributes,...children)=>{
        const element=document.createElementNS(svgNS,name);
        for(const [k,v] of Object.entries(attributes))element.setAttribute(k,v);
        element.append(...children);
        return element;
    };

    // Sunset to sunrise with half an hour around it, and always the planned hours.
    function frame(){
        const at=session?.start??tonightStart(),shift=siteShift();
        const evening=night.evening(at,shift);
        const today=[...site,evening,session?.start,session?.duration].join();
        if(today===key)return shape;
        // From the site's solar noon, which can be hours from noon on the clock.
        const day=24*60*minute,east=site[1]/36000*day-day/2;
        const noon=Math.round((night.start(evening,[((12-shift)%24+24)%24,0],shift)+east)/day)*day-east,end=noon+day;
        const sun=[];
        for(let time=noon;time<=end;time+=step)sun.push({time,alt:planner.solarAltitude(time,site)});
        const down=sun.filter(({alt})=>alt<=-0.833);
        // Without a sunset, or without a sunrise, show the hours around local midnight.
        const whole=down.length && down.length<sun.length;
        let from=whole?down[0].time-30*minute:noon+6*60*minute;
        let to=whole?down[down.length-1].time+30*minute:noon+18*60*minute;
        if(session){
            from=Math.min(from,session.start);
            to=Math.max(to,sessionEnd());
        }
        from=Math.floor(from/step)*step;
        to=Math.ceil(to/step)*step;
        const bands=[];
        for(let time=from;time<to;time+=step){
            const alt=planner.solarAltitude(time+step/2,site);
            const name=shades.filter(([limit])=>alt<=limit).pop()[1];
            if(bands[bands.length-1]?.name===name)bands[bands.length-1].to=time+step;
            else bands.push({name,from:time,to:time+step});
        }
        key=today;
        picked=null;
        curves.clear();
        passes.clear();
        shape={from,to,noon,end,bands,dark:bands.filter(band=>band.name==='dark'),
            sunset:whole && down[0].time,sunrise:whole && down[down.length-1].time};
        shape.moon=moonTimes(from,to);
        return shape;
    }
    // Now while the night lasts, otherwise the planned start or the first full darkness.
    function resting(){
        const {from,to,dark}=frame(),now=Date.now();
        if(now>=from && now<=to && (!session || now>=session.start))return Math.round(now/step)*step;
        return Math.min(to,Math.max(from,session?.start??dark[0]?.from??from));
    }
    // A target's curve over the whole chart, every five minutes.
    function curve(id){
        const {from,to}=frame();
        let points=curves.get(id);
        if(!points)curves.set(id,points=night.track(id,{site,from,to,step}));
        return points;
    }
    function cursor(){
        frame();
        return picked??resting();
    }

    // Full darkness, and the longest part of it with the Moon down.
    function darkText(){
        const {from,to,dark}=frame();
        if(!dark.length)return 'No full darkness this night.';
        const first=dark[0].from,last=dark[dark.length-1].to,clear=[];
        let all=0;
        for(const band of dark)for(let time=band.from;time<band.to;time+=step){
            all+=step;
            if(night.moon(time,site).alt>=night.moonUp)continue;
            const run=clear[clear.length-1];
            if(run?.to===time)run.to=time+step;
            else clear.push({from:time,to:time+step});
        }
        const best=clear.sort((a,b)=>(b.to-b.from)-(a.to-a.from))[0];
        return (first===from && last===to?'Full dark throughout':'Full dark '+clocks(first,last))+', '+
            (!best?'with the Moon up':best.to-best.from===all?'no Moon':best.from===first?'no Moon until '+localClock(best.to):
            best.to===last?'no Moon from '+localClock(best.from):'no Moon '+clocks(best.from,best.to))+'.';
    }

    function render(assessed){
        chart.hidden=$('planCaption').hidden=!site || !saved.size;
        if(chart.hidden){drawn=null;$('resetTime').hidden=$('chartKey').hidden=true;return;}
        const {from,to,bands,sunset,sunrise}=frame(),svg=$('nightCurves');
        $('planDark').textContent=darkText();
        $('planSun').textContent=sunset?'Sunset '+localClock(sunset)+', sunrise '+localClock(sunrise)+'.':'';
        const width=chart.clientWidth,height=chart.clientHeight;
        if(!width)return;
        // Text in the chart follows the reader's text size.
        const unit=parseFloat(getComputedStyle(document.documentElement).fontSize)/17;
        const top=20*unit,bottom=height-22*unit;
        const x=time=>(time-from)/(to-from)*width,y=alt=>bottom-Math.max(0,alt)/90*(bottom-top);
        const parts=bands.map(band=>draw('rect',{class:'sky '+band.name,x:x(band.from),y:0,
            width:x(band.to)-x(band.from)+.5,height:bottom}));
        for(const alt of [30,60])parts.push(draw('line',{class:'grid',x1:0,x2:width,y1:y(alt),y2:y(alt)}));
        // A path per stretch above the horizon.
        const line=points=>{
            let path='',open=false;
            for(const {time,alt} of points){
                if(alt<0){open=false;continue;}
                path+=(open?'L':'M')+x(time).toFixed(1)+' '+y(alt).toFixed(1);
                open=true;
            }
            return path;
        };
        const moon=curve(bodies.moon),tracks=new Map();
        // As a target the Moon has a curve of its own.
        const moonAlone=!saved.has(bodies.moon);
        if(moonAlone)parts.push(draw('path',{class:'moon',d:line(moon)}));
        // The chosen target is drawn last, on top.
        const order=[...saved].sort((a,b)=>(a===target)-(b===target)),heavy=[];
        for(const id of order){
            const points=curve(id);
            tracks.set(id,points);
            const chosen=id===target?' chosen':'';
            parts.push(draw('path',{class:'curve'+chosen,d:line(points)}));
            for(const {start,end,moon} of assessed?.get(id)?.spans || [])
                heavy.push(draw('path',{class:'usable'+chosen+(moon?' moonlit':''),
                    d:line(points.filter(({time})=>time>=start && time<=end))}));
        }
        if(session){
            const end=sessionEnd();
            parts.push(draw('rect',{class:'outside',x:0,y:0,width:x(session.start),height:bottom}),
                draw('rect',{class:'outside',x:x(end),y:0,width:Math.max(0,width-x(end)),height:bottom}));
            for(const time of [session.start,end])parts.push(draw('line',{class:'edge',x1:x(time),x2:x(time),y1:0,y2:bottom}));
        }
        const floor=session?.floor??20,least='min '+floor+'°';
        const scale=[[60,'60°'],...(floor===30?[]:[[30,'30°']]),[floor,least]];
        parts.push(draw('line',{class:'floor',x1:0,x2:width,y1:y(floor),y2:y(floor)}),...heavy);
        // The minimum is written under its line, the other altitudes over theirs.
        const scaleY=(alt,text)=>text===least?y(alt)+13*unit:y(alt)-4*unit;
        for(const [alt,text] of scale)parts.push(draw('text',{class:'scale',x:5,y:scaleY(alt,text)},text));
        // Names go at the top of each curve, the chosen target first. Those without room are left out.
        const taken=scale.map(([alt,text])=>({x:0,y:scaleY(alt,text)-12*unit,w:(text.length*6.5+8)*unit,h:15*unit}));
        const labels=[];
        const name=(text,points,chosen)=>{
            const inside=points.filter(({time,alt})=>alt>=5 && (!session || time>=session.start && time<=sessionEnd()));
            const best=(inside.length?inside:points).reduce((a,b)=>b.alt>a.alt?b:a);
            if(best.alt<5)return;
            const w=(text.length*6.9+4)*unit,left=Math.min(width-w-4,Math.max(4,x(best.time)-w/2));
            // Clear of the cursor's time at the top.
            for(const base of [Math.max(32*unit,y(best.alt)-7*unit),y(best.alt)+16*unit]){
                const area={x:left,y:base-12*unit,w,h:15*unit};
                if(base>bottom-4 || taken.some(o=>o.x<area.x+w && area.x<o.x+o.w && o.y<area.y+area.h && area.y<o.y+o.h))continue;
                taken.push(area);
                labels.push(draw('text',{class:'name'+chosen,x:left+w/2,y:base},text));
                return;
            }
        };
        for(const id of [...order].reverse())name(catalog[id][0],tracks.get(id),id===target?' chosen':'');
        if(moonAlone)name('Moon',moon,'');
        const hand=draw('g',{class:'hand'});
        parts.push(hand,...labels);
        // Whole hours, as many as fit.
        const every=[1,2,3,4,6].find(n=>width/((to-from)/(n*60*minute))>=44*unit) || 6;
        const hour=new Date(from);
        hour.setMinutes(0,0,0);
        for(let time=hour.getTime();time<=to;time+=60*minute){
            const clock=new Date(time).getHours();
            if(time<from || clock%every || x(time)<14*unit || x(time)>width-14*unit)continue;
            parts.push(draw('line',{class:'tick',x1:x(time),x2:x(time),y1:bottom,y2:bottom+4}),
                draw('text',{class:'hour',x:x(time),y:height-5*unit},String(clock).padStart(2,'0')));
        }
        svg.setAttribute('viewBox',`0 0 ${width} ${height}`);
        svg.classList.toggle('many',saved.size>8);
        svg.replaceChildren(...parts);
        $('chartKey').hidden=![...assessed?.values() || []].some(found=>found?.spans.some(({moon})=>moon));
        drawn={x,y,width,bottom,tracks,hand,from,to,unit};
        const range=$('nightTime');
        range.min=0;
        range.max=(to-from)/step;
        point();
    }

    // Read off the curve when the time is one of its samples.
    function angles(id,time=cursor()){
        const i=(time-frame().from)/step;
        return Number.isInteger(i) && curve(id)[i]?.time===time?curve(id)[i]:night.track(id,{site,from:time,to:time,step})[0];
    }
    const angleText=({alt,az})=>alt<-0.57?'Below horizon':Math.round(alt)+'° '+direction(az);
    // A drag writes many times over: leave alone what has not changed, to spare the layout.
    const write=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
    // Altitude and direction at the cursor, and what comes next.
    function mark(angle,id){
        const time=cursor(),now=angles(id,time);
        if(!angle.firstChild)angle.append('',document.createElement('small'));
        write(angle.firstChild,angleText(now)+' ');
        write(angle.lastChild,now.alt<-0.57?'':angles(id,time+step).alt>now.alt?'rising':'sinking');
    }
    // Moves the cursor without rebuilding the list, so a drag stays smooth.
    function point(){
        if(!drawn)return;
        const time=cursor(),{x,y,width,bottom,hand,from,to,unit}=drawn,real=Date.now();
        const label=localClock(time),at=x(time),index=Math.round((time-from)/step);
        const marks=[draw('line',{x1:at,x2:at,y1:18*unit,y2:bottom}),
            draw('text',{x:Math.min(width-22*unit,Math.max(22*unit,at)),y:13*unit},label)];
        // The real time, when the cursor is elsewhere in the night.
        if(real>=from && real<=to && Math.abs(real-time)>step)
            marks.push(draw('path',{class:'now',d:`M${x(real)-6} ${bottom}h12l-6 -9z`}));
        for(const [id,points] of drawn.tracks){
            const spot=points[index];
            if(spot?.alt>=0)marks.push(draw('circle',{class:id===target?'chosen':'',cx:at,cy:y(spot.alt),r:id===target?4:2.5}));
        }
        hand.replaceChildren(...marks);
        const rest=resting();
        $('resetTime').hidden=time===rest;
        write($('resetTime'),'Back to '+(Math.abs(rest-real)<=step?'now':localClock(rest)));
        write($('planMoon'),'Moon '+Math.round(night.moon(time,site).lit)+'% lit, '+shape.moon+'.');
        const range=$('nightTime');
        range.value=index;
        const band=shape.bands.find(({to})=>time<to) || shape.bands[shape.bands.length-1];
        range.setAttribute('aria-valuetext',label+', '+{day:'daylight',civil:'civil twilight',nautical:'nautical twilight',
            astronomical:'astronomical twilight',dark:'full darkness'}[band.name]);
        for(const row of $('saved').querySelectorAll('.object')){
            const angle=row.querySelector('.angle');
            if(angle)mark(angle,Number(row.dataset.id));
        }
        const live=$('saved').querySelector('.facts');
        if(live)live.replaceWith(facts(target));
    }

    // The arrow keys use the range. A tap or a sideways drag moves the time as well, and a
    // vertical swipe scrolls the page without changing it.
    $('nightTime').oninput=event=>{
        picked=frame().from+Number(event.target.value)*step;
        point();
    };
    let press=null;
    function move(event){
        const {left,width}=chart.getBoundingClientRect(),{from,to}=frame();
        const at=from+Math.min(1,Math.max(0,(event.clientX-left)/width))*(to-from);
        picked=Math.round(at/step)*step;
        point();
    }
    chart.onpointerdown=event=>{
        if(!drawn || event.button)return;
        press={x:event.clientX,dragging:event.pointerType==='mouse'};
        if(!press.dragging)return;
        chart.setPointerCapture(event.pointerId);
        move(event);
    };
    chart.onpointermove=event=>{
        if(!press)return;
        if(!press.dragging){
            if(Math.abs(event.clientX-press.x)<8)return;
            press.dragging=true;
            chart.setPointerCapture(event.pointerId);
        }
        move(event);
    };
    chart.onpointerup=event=>{
        if(press)move(event);
        press=null;
    };
    chart.onpointercancel=()=>{press=null;};
    $('resetTime').onclick=()=>{
        picked=null;
        point();
        $('nightTime').focus({preventScroll:true});
    };
    new ResizeObserver(()=>{if(view==='plan' && drawn && drawn.width!==chart.clientWidth)renderPlan();}).observe(chart);

    const sexagesimal=(value,units,digits)=>{
        const total=Math.round(Math.abs(value)*60*10**digits)/10**digits;
        return Math.floor(total/60)+units[0]+' '+(total%60).toFixed(digits).padStart(digits?3+digits:2,'0')+units[1];
    };
    const signed=(value,text)=>(value<0?'−':'+')+text;
    const arc=arcminutes=>arcminutes>=60?(arcminutes/60).toFixed(1)+'°':Number(arcminutes.toFixed(1))+'′';
    // Moons and shadows crossing Jupiter this night. The cursor redraws the facts, so keep them.
    let crossings=null,crossingsKey='';
    function jupiter(){
        const {from,to}=frame();
        if(crossingsKey!==key){crossingsKey=key;crossings=skyEvents.jupiter({from,to});}
        return crossings;
    }
    // What an observer looks up: the night's times, the position at the cursor and the object itself.
    function facts(id){
        const [name,,kind,mag]=catalog[id],{noon,end}=frame(),time=cursor();
        const list=document.createElement('dl');
        list.className='facts';
        const add=(term,value)=>{
            const row=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');
            dt.textContent=term;
            dd.textContent=value;
            row.append(dt,dd);
            list.append(row);
        };
        let pass=passes.get(id);
        if(!pass)passes.set(id,pass=night.passage(id,{site,from:noon,to:end}));
        const now=angles(id);
        if(pass.transit)add('Transit',localClock(pass.transit)+', '+Math.round(pass.transitAlt)+'° '+
            (Math.cos(angles(id,pass.transit).az*rad)>0?'N':'S'));
        add('Rises, sets',!pass.rise && !pass.set?(now.alt>0 || pass.transitAlt>0?'Never sets':'Never rises'):
            [pass.rise,pass.set].map(at=>at?localClock(at):'none').join(', '));
        add('Airmass at '+localClock(time),now.alt>0?
            (1/(Math.sin(now.alt*rad)+0.50572*(now.alt+6.07995)**-1.6364)).toFixed(2):'below horizon');
        const lat=site[0]/100*rad,alt=now.alt*rad,az=now.az*rad;
        const angle=Math.atan2(-Math.sin(az)*Math.cos(alt),
            Math.cos(lat)*Math.sin(alt)-Math.sin(lat)*Math.cos(alt)*Math.cos(az))/rad/15;
        add('Hour angle at '+localClock(time),signed(angle,sexagesimal(angle,['h','m'],0)));
        const place=kind===1?bodies.position(id,time,site):{ra:catalog[id][4],dec:catalog[id][5]};
        const moon=night.moon(time,site);
        if(name!=='Moon')add('From the Moon',Math.round(night.separation(place.ra,place.dec,moon.ra,moon.dec))+'°');
        add('RA, Dec J2000',sexagesimal(place.ra/15,['h','m'],1)+', '+signed(place.dec,sexagesimal(place.dec,['°','′'],0)));
        add('Constellation',Astronomy.Constellation(place.ra/15,place.dec).name);
        if(name==='Jupiter'){
            const found=jupiter();
            if(!found.length)add('Moon transits','none this night');
            for(const {moon,kind,start,end} of found)
                add(moon+(kind==='shadow'?' shadow':' transit'),clocks(start,end));
        }
        if(kind!==1 && sizes[id]){
            add('Size',arc(sizes[id]));
            // The average over the whole object. Cores are brighter.
            if(kind===4 || kind===5)
                add('Surface brightness','about '+(mag+2.5*Math.log10(Math.PI/4*(sizes[id]*60)**2)).toFixed(1)+' mag/arcsec²');
        }
        const pick=observingScope() && finder.eyepiece(id,kit);
        if(pick)add('Eyepiece',kit.lenses[pick.index][0]+' mm'+(pick.multiplier>1?' + '+pick.multiplier+'× Barlow':'')+
            ', '+Math.round(pick.mag)+'×, '+pick.angle.toFixed(2)+'° field, '+pick.pupil.toFixed(1)+' mm exit pupil');
        return list;
    }
    // Magnitude, apparent size and phase of a moving body, for its row. A nearly full disk needs no phase.
    function look(id){
        const {mag,diameter,lit}=bodies.info(id,cursor());
        return [mag.toFixed(1).replace('-','−')+' mag',diameter>=120?arc(diameter/60):diameter.toFixed(1)+'″',
            (id===bodies.moon || lit<90) && Math.round(lit)+'% lit'].filter(Boolean).join(' · ');
    }
    // The highest point: in the planned hours, or in the darkness of the night without them.
    function highest(id,found){
        if(session){
            if(!found || found.peakTime===null)return '';
            const end=sessionEnd(),last=found.spans[found.spans.length-1].end;
            if(last===end && found.peakTime>=end-step && angles(id,end).alt>found.peak)
                return 'Still rising, '+Math.round(angles(id,end).alt)+'° at '+localClock(end);
            return 'Highest '+Math.round(found.peak)+'° at '+localClock(found.peakTime);
        }
        const {from,to,dark}=frame();
        const first=dark[0]?.from??from,last=dark[dark.length-1]?.to??to;
        const best=curve(id).filter(({time})=>time>=first && time<=last).reduce((a,b)=>b.alt>a.alt?b:a);
        return best.alt<0?'':'Highest '+Math.round(best.alt)+'° at '+localClock(best.time)+(dark.length?' in the dark':'');
    }

    window.nightView={render,cursor,look,facts,mark,highest,
        // The minute passed: follow the clock unless the observer picked a time.
        tick:()=>{if(drawn && picked===null)point();},
        // Moves the cursor to a time of this night. False when the chart does not show it.
        show(time){
            const {from,to}=frame();
            if(!drawn || time<from || time>to)return false;
            picked=Math.round(time/step)*step;
            point();
            return true;
        }};
}
