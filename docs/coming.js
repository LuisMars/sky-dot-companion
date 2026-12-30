// SPDX-License-Identifier: GPL-3.0-only
// Events on the Plan screen: the one that night, and those of the next year.
'use strict';
{
    const calendar=makeEvents(Astronomy),day=24*60*minute;
    const month=new Intl.DateTimeFormat('en-GB',{month:'long',year:'numeric'});
    let key='',events=null,all=false,shownAbove=null,asked='',place='',drawn='';
    const evening=time=>night.evening(time,siteShift());
    // Solar eclipses belong to their calendar day, everything else to an evening.
    const onPlan=(event,start)=>event.type==='solar-eclipse'?
        localInput(event.time).slice(0,10)===localInput(start).slice(0,10):evening(event.time)===evening(start);
    // Hours with the best time in the middle, for the length chosen before, but not before the event starts.
    const opening=event=>localInput(Math.floor(Math.max(event.start,event.time-(session?.duration??3)*30*minute)/(15*minute))*15*minute);
    const about=event=>event.title+', best at '+localClock(event.time)+'. '+event.detail+'.';
    function row(event){
        const item=document.createElement('li'),button=document.createElement('button');
        const when=document.createElement('span'),what=document.createElement('span'),more=document.createElement('small');
        when.className='when';
        when.textContent=sessionDay(event.time).replace(/ (?=\d|[A-Z][a-z]+$)/g,'\u00a0');
        when.append(document.createElement('small'));
        when.lastChild.textContent=localClock(event.time);
        what.textContent=event.title;
        more.textContent=event.detail;
        what.append(more);
        button.append(when,what);
        button.dataset.event=event.title+event.time;
        button.onclick=()=>openHours(opening(event),about(event));
        item.append(button);
        return item;
    }
    function list(){
        // The event of the planned night is above the chart.
        const today=Date.now(),next=events.filter(event=>event.end>today && event!==shownAbove);
        const shown=all?next:next.slice(0,3),rows=[];
        const same=JSON.stringify([place,all,shown.map(({title,time})=>[title,time])]);
        $('coming').hidden=!next.length;
        if(same===drawn)return;
        drawn=same;
        // A rebuilt list keeps the keyboard on the same event, or on the line above the chart.
        const held=$('comingList').contains(document.activeElement)?document.activeElement.dataset.event:null;
        let current='';
        for(const event of shown){
            const name=month.format(event.time);
            if(all && name!==current){
                const heading=document.createElement('li');
                heading.className='month';
                heading.textContent=current=name;
                rows.push(heading);
            }
            rows.push(row(event));
        }
        $('comingList').replaceChildren(...rows);
        if(held)([...$('comingList').querySelectorAll('button')].find(button=>button.dataset.event===held) ||
            ($('planEvent').hidden?$('allComing'):$('planEvent'))).focus({preventScroll:true});
        $('allComing').hidden=next.length<=3;
        $('allComing').textContent=all?'Show fewer':'Show 12 months';
    }
    function tonight(){
        const start=session?.start??tonightStart();
        const found=events.find(event=>onPlan(event,start) && event.end>Date.now());
        const line=$('planEvent');
        line.hidden=!found;
        shownAbove=found;
        if(!found)return;
        line.textContent=found.title+', best at '+localClock(found.time)+
            (found.type==='solar-eclipse'?'. Use a certified solar filter.':'');
        line.onclick=()=>{
            if(!nightView.show(found.time))openHours(opening(found),about(found));
        };
    }
    // A year from today, and the planned evening when that lies outside it.
    let worker=null;
    try{worker=new Worker('events-worker.js'+new URL(document.currentScript.src).search);}
    catch{ /* Worked out in the page instead. */ }
    const local=question=>setTimeout(()=>answer({data:{key:question.key,
        events:question.ranges.flatMap(range=>calendar.year(range))}}),50);
    const answer=({data})=>{
        // An answer for a site or date since left is dropped.
        if(data.key!==asked || !site)return;
        key=data.key;
        // The two ranges can overlap by a day.
        events=data.events.filter(({title,time},i,all)=>all.findIndex(e=>e.title===title && Math.abs(e.time-time)<day)===i);
        tonight();
        list();
    };
    let question=null;
    if(worker){
        worker.onmessage=answer;
        worker.onerror=()=>{worker=null;if(question)local(question);};
    }
    function render(){
        if(!site){asked=key='';$('coming').hidden=$('planEvent').hidden=true;return;}
        const from=Date.parse(siteDate()+'T00:00'),at=session?.start??from;
        const far=at<from || at>=from+365*day;
        const now=[...site,from,far && evening(at)].join();
        if(now===key){asked=now;tonight();list();return;}
        $('planEvent').hidden=true;
        if(place!==site.join())$('coming').hidden=true;
        place=site.join();
        if(now===asked)return;
        asked=now;
        question={key:now,ranges:[{site,from,days:366},...far?[{site,from:at-day,days:3}]:[]]};
        if(worker)worker.postMessage(question);
        else local(question);
    }
    $('allComing').onclick=()=>{
        all=!all;
        list();
        if(!all)$('coming').scrollIntoView({block:'nearest'});
    };
    // Not named "coming": that is the element's id, which the browser makes a global.
    window.skyEvents={render,jupiter:range=>calendar.jupiter({site,...range})};
    // A page which opens on Plan was drawn before the chart and events had loaded.
    if(view==='plan')renderPlan();
}
