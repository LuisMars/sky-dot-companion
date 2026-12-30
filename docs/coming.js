// SPDX-License-Identifier: GPL-3.0-only
// Events on the Plan screen: the one that night, and those of the next year.
'use strict';
{
    const calendar=makeEvents(Astronomy),day=24*60*minute;
    const month=new Intl.DateTimeFormat('en-GB',{month:'long',year:'numeric'});
    let key='',events=null,all=false,shownAbove=null;
    const evening=time=>night.evening(time,siteShift());
    // The planned evening can lie after the year which starts today: look there as well.
    function find(){
        const from=Date.parse(siteDate()+'T00:00'),at=session?.start??from;
        const list=calendar.year({site,from,days:366});
        if(at>=from && at<from+365*day)return list;
        return [...list,...calendar.year({site,from:at-day,days:3})];
    }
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
        button.onclick=()=>openHours(opening(event),about(event));
        item.append(button);
        return item;
    }
    function list(){
        // The event of the planned night is above the chart.
        const today=Date.now(),next=events.filter(event=>event.end>today && event!==shownAbove);
        const shown=all?next:next.slice(0,3),rows=[];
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
        $('allComing').hidden=next.length<=3;
        $('allComing').textContent=all?'Show fewer':'Show 12 months';
        $('coming').hidden=!next.length;
    }
    function tonight(){
        const planned=evening(session?.start??tonightStart());
        const found=events.find(event=>evening(event.time)===planned);
        const line=$('planEvent');
        line.hidden=!found;
        shownAbove=found;
        if(!found)return;
        line.textContent=found.title+', best at '+localClock(found.time);
        line.onclick=()=>{
            if(!nightView.show(found.time))openHours(opening(found),about(found));
        };
    }
    // The plan shows first: a year of events takes a moment to work out.
    let waiting=0;
    function render(){
        if(!site){$('coming').hidden=$('planEvent').hidden=true;return;}
        const now=[...site,siteDate(),session && evening(session.start)].join();
        // A wait for a site since left must not finish.
        clearTimeout(waiting);
        if(now===key){tonight();list();return;}
        $('planEvent').hidden=true;
        waiting=setTimeout(()=>{
            if(view!=='plan' || !site)return;
            key=now;
            events=find();
            tonight();
            list();
        },50);
    }
    $('allComing').onclick=()=>{
        all=!all;
        list();
        if(!all)$('coming').scrollIntoView({block:'nearest'});
    };
    window.coming={render,jupiter:range=>calendar.jupiter({site,...range})};
}
