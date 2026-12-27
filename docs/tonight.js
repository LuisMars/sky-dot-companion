// SPDX-License-Identifier: GPL-3.0-only
// Suggestions on the Site screen, under the chosen site.
'use strict';
{
    const full='Plan full. Remove an object to add another.';
    // key covers every input. base leaves out the plan and seen objects, which keep the pages open.
    let key='',base='',place='',pages=1,hidden=0,pending=false,focus=-1;
    function inputs(){
        // Without saved gear, assume a telescope and say nothing about eyepieces.
        const scope=stored(gearKey,null) && Equipment.deviceScope(kit,kit.active);
        return {site,start:session?.start??defaultStart(),duration:session?.duration??3,floor:session?.floor??20,
            aperture:scope?scope[0]:150,sky:currentSky().value,gear:!!scope};
    }
    const keys=context=>{
        const same=JSON.stringify([context,!!session,hidesSeen()]);
        return [same,JSON.stringify([same,context.gear && kit,[...saved],[...seen.ids()],busy])];
    };
    const status=text=>$('tonightStatus').textContent=text;
    // Other saves announce themselves this way, and folder backups listen for it.
    function seenChanged(){
        key=keys(inputs())[1];
        window.dispatchEvent(new Event('sky-save'));
    }
    function count(change){
        hidden+=change;
        $('hiddenCount').textContent=hidden?hidden+' hidden':'';
    }
    function add(ids){
        if(!ids.length)return;
        const before=saved.size;
        for(const id of ids)if(saved.size<32)saved.add(id);
        const added=saved.size-before;
        if(!added)return status(full);
        $('feedback').textContent='';
        resetSequence();
        $('planLabel').textContent='Plan ('+saved.size+')';
        status((ids.length===1?'Added '+catalog[ids[0]][0]+'.':'Added '+added+(saved.size===32?'.':' to your plan.'))+
            (saved.size===32?' Plan full at 32 targets.':''));
        updateSiteActions();
    }
    function row(id,result,context){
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
                focus=[...$('tonightList').children].indexOf(element);
                add([id]);
            });
            plan.disabled=busy || saved.size>=32;
            const known=seen.ids().has(id);
            const mark=addButton('Seen','Seen '+name,()=>{
                if(!(known?seen.unmark(id):seen.mark(id)))return status('Could not save changes. Check browser storage.');
                status('');
                // A logbook entry keeps an object seen, with or without a mark.
                if(known){seenChanged();show();return;}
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
        const context=inputs(),[same,all]=keys(context);
        if(all===key){$('tonight').hidden=false;return;}
        if(same!==base){pages=1;status('');}
        base=same;key=all;place=site.join();
        const ids=hidesSeen()?seen.ids():new Set();
        const every=finder.suggest({...context,exclude:saved});
        const list=ids.size?finder.suggest({...context,exclude:new Set([...saved,...ids])}):every;
        const shown=list.slice(0,list.first+8*(pages-1));
        const day=session?dayLabel(context.start):'Tonight';
        $('tonightTitle').textContent=day+(context.gear?' with your '+context.aperture+' mm':'');
        $('tonightGear').hidden=context.gear;
        $('hideSeen').checked=hidesSeen();
        hidden=0;
        count(every.length-list.length);
        $('tonightList').replaceChildren(...shown.map(({id,result})=>row(id,result,context)));
        const empty=!list.length, allSeen=empty && every.length>0;
        $('tonightEmpty').hidden=$('tonightAction').hidden=!empty;
        $('tonightEmpty').textContent=allSeen?'You’ve seen everything we would suggest tonight.':'Nothing suitable in these hours.';
        $('tonightAction').textContent=allSeen?'Show seen objects':'Set hours';
        $('tonightAction').onclick=allSeen?()=>hide(false):()=>openHours();
        $('moreTonight').hidden=shown.length>=list.length;
        $('addTonight').hidden=empty;
        $('addTonight').disabled=busy || saved.size>=32;
        $('tonight').hidden=false;
        if(focus>=0){
            const rows=$('tonightList').children;
            rows[Math.min(focus,rows.length-1)]?.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
            focus=-1;
        }
    }
    function hide(value){
        try{localStorage.setItem(hideKey,value?'1':'0');}
        catch{$('hideSeen').checked=hidesSeen();return status('Could not save changes. Check browser storage.');}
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
        render();
        $('tonightList').children[first]?.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
    };
    $('addTonight').onclick=()=>add([...$('tonightList').querySelectorAll('.object')]
        .filter(element=>element.querySelector('.angle')).map(element=>Number(element.dataset.id)));
    $('toPlaces').onclick=()=>{
        $('places').scrollIntoView();
        $('placeList').querySelector('button')?.focus({preventScroll:true});
    };
    window.addEventListener('sky-save',showTonight);
    window.showTonight=showTonight;
    showTonight();
}
