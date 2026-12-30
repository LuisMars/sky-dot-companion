// SPDX-License-Identifier: GPL-3.0-only
// The night on the Plan screen: altitude chart, time cursor and target details.
'use strict';
{
    const step=5*minute, svgNS='http://www.w3.org/2000/svg';
    // The Sun's altitude below which each shade of the chart starts.
    const shades=[[90,'day'],[-0.833,'civil'],[-6,'nautical'],[-12,'astronomical'],[-18,'dark']];
    const compass=['N','NE','E','SE','S','SW','W','NW'];
    const direction=az=>compass[Math.floor((az+382.5)/45)%8];
    // The time the observer picked on the chart, or null to follow the clock and the plan.
    let picked=null,key='',shape=null,drawn=null;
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
        const today=[JSON.stringify(site),evening,session?.start,session?.duration].join();
        if(today===key)return shape;
        const noon=night.start(evening,[((12-shift)%24+24)%24,0],shift),end=noon+24*60*minute;
        const sun=[];
        for(let time=noon;time<=end;time+=step)sun.push({time,alt:planner.solarAltitude(time,site)});
        const down=sun.filter(({alt})=>alt<=-0.833);
        // Without a sunset, or without a sunrise, show the hours around local midnight.
        const whole=down.length && down.length<sun.length;
        let from=whole?down[0].time-30*minute:noon+6*60*minute;
        let to=whole?down[down.length-1].time+30*minute:noon+18*60*minute;
        if(session){
            from=Math.min(from,session.start);
            to=Math.max(to,session.start+session.duration*60*minute);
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
        return shape={from,to,noon,end,evening,bands,dark:bands.filter(band=>band.name==='dark')};
    }
    // Now while the night lasts, otherwise the planned start or the first full darkness.
    function cursor(){
        const {from,to,dark}=frame(),now=Date.now();
        if(picked!==null)return picked;
        if(now>=from && now<=to && (!session || now>=session.start))return Math.round(now/step)*step;
        return Math.min(to,Math.max(from,session?.start??dark[0]?.from??from));
    }

    function caption(){
        const {from,to,dark}=frame();
        const night=!dark.length?'No full darkness.':dark[0].from===from && dark[0].to===to?'Full dark throughout.':
            'Full dark '+localClock(dark[0].from)+' to '+localClock(dark[dark.length-1].to)+'.';
        $('planDark').textContent=night;
        $('planMoon').textContent=moonText(session?.start??from,session?session.start+session.duration*60*minute:to)+'.';
    }

    function render(assessed){
        const box=$('nightChart');
        box.hidden=!site || !saved.size;
        $('planCaption').hidden=box.hidden;
        if(box.hidden){drawn=null;return;}
        caption();
        const {from,to,bands}=frame(),svg=$('nightCurves');
        const width=box.clientWidth,height=box.clientHeight;
        if(!width)return;
        const top=20,bottom=height-22;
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
        const moon=[];
        for(let time=from;time<=to;time+=step)moon.push({time,alt:night.moon(time,site).alt});
        parts.push(draw('path',{class:'moon',d:line(moon)}));
        const tracks=new Map(),labels=[];
        // The chosen target is drawn last, on top.
        const order=[...saved].sort((a,b)=>(a===target)-(b===target));
        for(const id of order){
            const points=night.track(id,{site,from,to,step});
            tracks.set(id,points);
            const chosen=id===target?' chosen':'';
            parts.push(draw('path',{class:'curve'+chosen,d:line(points)}));
            for(const {start,end} of assessed?.get(id)?.spans || [])
                parts.push(draw('path',{class:'usable'+chosen,d:line(points.filter(({time})=>time>=start && time<=end))}));
        }
        if(session){
            const end=session.start+session.duration*60*minute;
            parts.push(draw('rect',{class:'outside',x:0,y:0,width:x(session.start),height:bottom}),
                draw('rect',{class:'outside',x:x(end),y:0,width:Math.max(0,width-x(end)),height:bottom}));
            for(const time of [session.start,end])parts.push(draw('line',{class:'edge',x1:x(time),x2:x(time),y1:0,y2:bottom}));
        }
        const floor=session?.floor??20;
        parts.push(draw('line',{class:'floor',x1:0,x2:width,y1:y(floor),y2:y(floor)}));
        for(const [alt,text] of [[floor,floor+'°'],[60,'60°']])
            parts.push(draw('text',{class:'scale',x:5,y:y(alt)-4},text));
        // Names go at the top of each curve, the chosen target first. Those without room are left out.
        const taken=[{x:0,y:y(60)-16,w:30,h:16},{x:0,y:y(floor)-16,w:30,h:16}];
        const name=(text,points,style)=>{
            const inside=points.filter(({time,alt})=>alt>=5 && (!session || time>=session.start && time<=session.start+session.duration*60*minute));
            const best=(inside.length?inside:points).reduce((a,b)=>b.alt>a.alt?b:a);
            if(best.alt<5)return;
            const w=text.length*6.7+4,left=Math.min(width-w-4,Math.max(4,x(best.time)-w/2));
            const above=Math.max(26,y(best.alt)-7);
            for(const base of [above,y(best.alt)+16]){
                const area={x:left,y:base-12,w,h:15};
                if(base>bottom-4 || taken.some(o=>o.x<area.x+w && area.x<o.x+o.w && o.y<area.y+15 && area.y<o.y+o.h))continue;
                taken.push(area);
                labels.push(draw('text',{class:'name'+style,x:left+w/2,y:base},text));
                return;
            }
        };
        for(const id of [...order].reverse())name(catalog[id][0],tracks.get(id),id===target?' chosen':'');
        name('Moon',moon,' moonName');
        parts.push(...labels);
        // Whole hours, as many as fit.
        const every=[1,2,3,4,6].find(n=>width/((to-from)/(n*60*minute))>=44) || 6;
        const hour=new Date(from);
        hour.setMinutes(0,0,0);
        for(let time=hour.getTime();time<=to;time+=60*minute){
            const clock=new Date(time).getHours();
            if(time<from || clock%every || x(time)<14 || x(time)>width-14)continue;
            parts.push(draw('line',{class:'tick',x1:x(time),x2:x(time),y1:bottom,y2:bottom+4}),
                draw('text',{class:'hour',x:x(time),y:height-5},String(clock).padStart(2,'0')));
        }
        const hand=draw('g',{class:'hand'});
        svg.setAttribute('viewBox',`0 0 ${width} ${height}`);
        svg.replaceChildren(...parts,hand);
        drawn={x,y,width,bottom,tracks,hand,from};
        const range=$('nightTime');
        range.min=0;
        range.max=(to-from)/step;
        point();
    }

    // Altitude and direction of a target at the cursor, as the rows show them.
    const angles=id=>{
        const {alt,az}=night.track(id,{site,from:cursor(),to:cursor(),step})[0];
        return {alt,az};
    };
    const angleText=({alt,az})=>alt<-0.57?'Below horizon':Math.round(alt)+'° '+direction(az);
    // Moves the cursor without rebuilding the list, so a drag stays smooth.
    function point(){
        if(!drawn)return;
        const time=cursor(),{x,y,width,bottom,hand,from}=drawn;
        const label=localClock(time),at=x(time),index=Math.round((time-from)/step);
        const marks=[draw('line',{x1:at,x2:at,y1:18,y2:bottom}),
            draw('text',{x:Math.min(width-22,Math.max(22,at)),y:13},label)];
        for(const [id,points] of drawn.tracks){
            const spot=points[index];
            if(spot?.alt>=0)marks.push(draw('circle',{class:id===target?'chosen':'',cx:at,cy:y(spot.alt),r:id===target?4:2.5}));
        }
        hand.replaceChildren(...marks);
        const range=$('nightTime');
        range.value=index;
        const band=shape.bands.find(({to})=>time<to) || shape.bands[shape.bands.length-1];
        range.setAttribute('aria-valuetext',label+', '+{day:'daylight',civil:'civil twilight',nautical:'nautical twilight',
            astronomical:'astronomical twilight',dark:'full darkness'}[band.name]);
        for(const row of $('saved').querySelectorAll('.object')){
            const angle=row.querySelector('.angle');
            if(angle)angle.textContent=angleText(angles(Number(row.dataset.id)));
        }
        const live=$('saved').querySelector('.facts');
        if(live)live.replaceWith(facts(target));
    }
    $('nightTime').oninput=event=>{
        picked=frame().from+Number(event.target.value)*step;
        point();
    };
    new ResizeObserver(()=>{if(view==='plan' && drawn && drawn.width!==$('nightChart').clientWidth)renderPlan();}).observe($('nightChart'));

    const sexagesimal=(value,units,digits)=>{
        const total=Math.round(Math.abs(value)*60*10**digits)/10**digits;
        return String(Math.floor(total/60)).padStart(2,'0')+units[0]+' '+(total%60).toFixed(digits).padStart(digits?3+digits:2,'0')+units[1];
    };
    const signed=(value,text)=>(value<0?'−':'+')+text;
    const arc=arcminutes=>arcminutes>=60?(arcminutes/60).toFixed(1)+'°':Number(arcminutes.toFixed(1))+'′';
    // Moons and shadows crossing Jupiter this night. The cursor redraws the facts, so keep them.
    let crossings=null,crossingsKey='';
    function jupiter(){
        const {from,to}=frame();
        if(crossingsKey!==key){crossingsKey=key;crossings=coming.jupiter({from,to});}
        return crossings;
    }
    // What an observer looks up: the night's times, the position at the cursor and the object itself.
    function facts(id){
        const [,,kind,mag]=catalog[id],{noon,end}=frame(),time=cursor();
        const list=document.createElement('dl');
        list.className='facts';
        const add=(term,value)=>{
            if(!value)return;
            const row=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');
            dt.textContent=term;
            dd.textContent=value;
            row.append(dt,dd);
            list.append(row);
        };
        const pass=night.passage(id,{site,from:noon,to:end}),now=angles(id);
        if(pass.transit){
            const {az}=night.track(id,{site,from:pass.transit,to:pass.transit,step})[0];
            add('Transit',localClock(pass.transit)+', '+Math.round(pass.transitAlt)+'° '+(Math.cos(az*rad)>0?'N':'S'));
        }
        add('Rises',pass.rise && localClock(pass.rise));
        add('Sets',pass.set && localClock(pass.set));
        if(!pass.rise && !pass.set)add('Horizon',pass.transitAlt>0?'Never sets':'Never rises');
        if(pass.transit){
            const hours=((time-pass.transit)/3600000*1.0027+36)%24-12;
            add('Hour angle',signed(hours,sexagesimal(hours,['h','m'],0)));
        }
        if(now.alt>0)add('Airmass',(1/(Math.sin(now.alt*rad)+0.50572*(now.alt+6.07995)**-1.6364)).toFixed(2));
        const place=kind===1?bodies.position(id,time,site):{ra:catalog[id][4],dec:catalog[id][5]};
        const moon=night.moon(time,site);
        if(catalog[id][0]!=='Moon')add('From the Moon',Math.round(night.separation(place.ra,place.dec,moon.ra,moon.dec))+'°');
        add('RA, J2000',sexagesimal(place.ra/15,['h','m'],1));
        add('Dec, J2000',signed(place.dec,sexagesimal(place.dec,['°','′'],0)));
        add('Constellation',Astronomy.Constellation(place.ra/15,place.dec).name);
        if(kind===1){
            const {mag:bright,diameter,lit}=bodies.info(id,time);
            add('Magnitude',bright.toFixed(1).replace('-','−'));
            add('Apparent size',diameter>=120?arc(diameter/60):diameter.toFixed(1)+'″');
            add('Sunlit',Math.round(lit)+'%');
            if(catalog[id][0]==='Jupiter')for(const {moon,kind,start,end} of jupiter())
                add(moon+(kind==='shadow'?' shadow':' transit'),localClock(start)+' to '+localClock(end));
        }else if(sizes[id]){
            add('Size',arc(sizes[id]));
            // From the longest diameter, so long thin galaxies are brighter than this.
            if(kind===4 || kind===5)add('Surface brightness','about '+(mag+2.5*Math.log10(Math.PI/4*(sizes[id]*60)**2)).toFixed(1));
        }
        const pick=observingScope() && finder.eyepiece(id,kit);
        if(pick)add('Eyepiece',kit.lenses[pick.index][0]+' mm'+(pick.multiplier>1?' + '+pick.multiplier+'× Barlow':'')+
            ', '+Math.round(pick.mag)+'×, '+pick.angle.toFixed(2)+'° field, '+pick.pupil.toFixed(1)+' mm exit pupil');
        return list;
    }

    window.nightView={render,facts,frame,cursor,
        angle:id=>angleText(angles(id)),
        // Moves the cursor to a time of this night. False when the chart does not show it.
        show(time){
            const {from,to}=frame();
            if(!drawn || time<from || time>to)return false;
            picked=Math.round(time/step)*step;
            point();
            return true;
        }};
}
