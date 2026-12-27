// SPDX-License-Identifier: GPL-3.0-only
// Suggestions on the Site screen, under the chosen site.
'use strict';
{
    const full='Plan full. Remove an object to add another.';
    // key covers every input. base leaves out the plan and seen objects, which keep the pages open.
    // still leaves out only the start: when it alone is unchanged, the clock caused the redraw.
    let key='',still='',base='',place='',pages=1,hidden=0,pending=false,focus=-1,addedAll=false;
    function inputs(){
        // Without saved gear, assume a telescope and say nothing about eyepieces.
        const scope=stored(gearKey,null) && Equipment.deviceScope(kit,kit.active);
        return {site,start:session?.start??tonightStart(),duration:session?.duration??3,floor:session?.floor??20,
            aperture:scope?scope[0]:150,sky:currentSky().value,gear:!!scope};
    }
    // Without saved hours the start follows the clock, so it is not part of base.
    const keys=(context,ids)=>{
        const {start,...fixed}=context;
        const same=JSON.stringify([fixed,session && start,hidesSeen()]);
        const unclocked=JSON.stringify([same,context.gear && kit,[...saved],[...ids],[...seen.logged()],busy]);
        return [same,unclocked+start,unclocked];
    };
    const status=text=>$('tonightStatus').textContent=text;
    // Other saves announce themselves this way, and folder backups listen for it.
    function seenChanged(){
        [,key,still]=keys(inputs(),seen.ids());
        window.dispatchEvent(new Event('sky-save'));
    }
    function count(change){
        hidden+=change;
        $('hiddenCount').textContent=hidden?hidden+' hidden':'';
    }
    function add(ids){
        if(!ids.length)return false;
        const before=saved.size;
        for(const id of ids)if(saved.size<32)saved.add(id);
        const added=saved.size-before;
        if(!added){status(full);return false;}
        $('feedback').textContent='';
        resetSequence();
        $('planLabel').textContent='Plan ('+saved.size+')';
        status((ids.length===1?'Added '+catalog[ids[0]][0]+'.':'Added '+added+(saved.size===32?'.':' to your plan.'))+
            (saved.size===32?' Plan full at 32 targets.':''));
        updateSiteActions();
        return true;
    }
    // Focus on the first button from the nth row on, or on the heading of an empty list.
    function land(n){
        const rows=$('tonightList').children;
        const button=rows[Math.min(n,rows.length-1)]?.querySelector('button:not(:disabled)');
        (button || $('tonightTitle')).focus({preventScroll:true});
    }
    // known: seen by a mark or the logbook. logged: in the logbook.
    function row(id,result,context,known,logged){
        const [name,aliases,kind,mag]=catalog[id];
        const element=document.createElement('div');
        element.className='object';
        element.dataset.id=id;
        function show(){
            const info=document.createElement('div'),note=document.createElement('small');
            const angle=document.createElement('span'),unit=document.createElement('small');
            const alias=aliases.split('|')[0];
            note.textContent=(alias?alias+' · ':'')+types[kind]+' · '+mag.toFixed(1)+' mag';
            info.append(name,note);
            const advice=finder.framing(id,context.gear?kit:null);
            if(advice){
                const fit=document.createElement('small');
                fit.className='fit';
                fit.textContent=advice;
                info.append(fit);
            }
            angle.className='angle';
            unit.textContent='peak';
            angle.append(Math.round(result.peak)+'°',unit);
            const plan=addButton('Add','Add '+name,()=>{
                const at=[...$('tonightList').children].indexOf(element);
                if(add([id]))focus=at;
            });
            plan.disabled=busy || saved.size>=32;
            if(logged && !hidesSeen()){
                const text=document.createElement('small');
                text.textContent='In your logbook';
                element.replaceChildren(info,angle,plan,text);
                return;
            }
            const mark=addButton('Seen','Seen '+name,()=>{
                if(!(known?seen.unmark(id):seen.mark(id)))return status('Could not save changes. Check browser storage.');
                status('');
                if(known){known=false;seenChanged();show();return;}
                const done=document.createElement('div'),text=document.createElement('small');
                text.textContent='Marked as seen';
                done.append(name,text);
                const undo=addButton('Undo','Undo '+name,()=>{
                    if(!seen.unmark(id))return status('Could not save changes. Check browser storage.');
                    status('');
                    if(hidesSeen())count(-1);
                    seenChanged();
                    show();
                    element.querySelector('button:last-child').focus();
                });
                element.replaceChildren(done,undo);
                if(hidesSeen())count(1);
                seenChanged();
                undo.focus();
            });
            mark.setAttribute('aria-pressed',String(known));
            mark.disabled=busy;
            element.replaceChildren(info,angle,plan,mark);
        }
        show();
        return element;
    }
    function render(){
        pending=false;
        if(view!=='site' || !site)return;
        // The site's estimate is on its way: draw once, when it is known.
        if(skyWait?.point===site && !skyWait.over && currentSky().from==='assumed')return;
        const context=inputs(),ids=seen.ids(),[same,all,unclocked]=keys(context,ids);
        if(all===key){$('tonight').hidden=false;return;}
        const clockOnly=!!key && unclocked===still;
        if(same!==base){pages=1;status('');}
        base=same;key=all;still=unclocked;place=site.join();
        const every=finder.suggest({...context,exclude:saved});
        const list=hidesSeen() && ids.size?finder.suggest({...context,exclude:new Set([...saved,...ids])}):every;
        const logged=seen.logged();
        const shown=list.slice(0,list.first+8*(pages-1));
        const day=session?dayLabel(context.start):'Tonight';
        $('tonightTitle').textContent=day+(context.gear?' with your '+context.aperture+' mm':'');
        $('tonightGear').hidden=context.gear;
        $('hideSeen').checked=hidesSeen();
        hidden=0;
        count(every.length-list.length);
        // A redraw the observer did not ask for keeps the rows just marked, with their Undo,
        // and the keyboard. A marked row is the one without an altitude.
        const rows=$('tonightList').children;
        const marked=clockOnly?[...rows].flatMap((element,at)=>element.querySelector('.angle')?[]:[{element,at}]):[];
        const held=clockOnly && $('tonightList').contains(document.activeElement)?document.activeElement:null;
        const label=held?.ariaLabel,heldAt=held?[...rows].indexOf(held.closest('.object')):-1;
        const next=shown.filter(({id})=>!marked.some(({element})=>Number(element.dataset.id)===id))
            .map(({id,result})=>row(id,result,context,ids.has(id),logged.has(id)));
        for(const {element,at} of marked)next.splice(at,0,element);
        $('tonightList').replaceChildren(...next);
        if(held){
            const again=[...$('tonightList').querySelectorAll('button')].find(button=>button.ariaLabel===label);
            if(again)again.focus({preventScroll:true});
            else land(heldAt);
        }
        const empty=!list.length && !marked.length, allSeen=empty && every.length>0;
        const planned=empty && !allSeen && saved.size>0 && finder.suggest(context).length>0;
        $('tonightEmpty').hidden=!empty;
        $('tonightAction').hidden=!empty || planned;
        $('tonightEmpty').textContent=allSeen?'You’ve seen everything we would suggest tonight.':
            planned?'Everything we would suggest is in your plan.':'Nothing suitable in these hours.';
        $('tonightAction').textContent=allSeen?'Show seen objects':'Set hours';
        $('tonightAction').onclick=allSeen?()=>{focus=0;hide(false);}:()=>openHours();
        $('moreTonight').hidden=shown.length>=list.length;
        $('addTonight').hidden=empty;
        $('addTonight').disabled=busy || saved.size>=32;
        $('tonight').hidden=false;
        if(focus>=0){
            land(focus);
            focus=-1;
        }
        // Add all cannot keep focus once it is disabled or gone.
        if(addedAll && (empty || saved.size>=32))land(0);
        addedAll=false;
    }
    function hide(value){
        try{localStorage.setItem(hideKey,value?'1':'0');}
        catch{focus=-1;$('hideSeen').checked=hidesSeen();return status('Could not save changes. Check browser storage.');}
        showTonight();
    }
    // The site shows first: the calculation waits until it has been painted.
    function showTonight(){
        const sending=siteTask==='homeSiteSend' || siteTask==='manualSite';
        if(!site || sending || site.join()!==place)$('tonight').hidden=true;
        if(view!=='site' || !site || sending || pending)return;
        pending=true;
        requestAnimationFrame(()=>setTimeout(render));
    }
    $('hideSeen').onchange=()=>hide($('hideSeen').checked);
    $('moreTonight').onclick=()=>{
        const first=$('tonightList').children.length;
        pages++;key='';
        focus=first;
        render();
    };
    $('addTonight').onclick=()=>{
        addedAll=add([...$('tonightList').querySelectorAll('.object')]
            .filter(element=>element.querySelector('.angle')).map(element=>Number(element.dataset.id)));
    };
    $('toPlaces').onclick=()=>{
        $('places').scrollIntoView();
        $('placeList').querySelector('button')?.focus({preventScroll:true});
    };
    window.addEventListener('sky-save',showTonight);
    window.showTonight=showTonight;
    showTonight();
}
