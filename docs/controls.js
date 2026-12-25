// SPDX-License-Identifier: GPL-3.0-only
// Keep the planner's existing values and events behind direct choices.
(()=>{
'use strict';
const el=id=>document.getElementById(id);
for(const button of document.querySelectorAll('[data-dialog]')){
    button.onclick=()=>{
        const dialog=el(button.dataset.dialog);
        if(dialog.id==='mount-power')el('mount-routeDialog').append(el('mount-cableExit'));
        dialog.showModal();
        dialog.scrollTop=0;
    };
}
function choose(field,value){
    if(field.value===value || field.matches(':disabled'))return;
    field.value=value;
    field.dispatchEvent(new Event('input',{bubbles:true}));
    field.dispatchEvent(new Event('change',{bubbles:true}));
    syncChoices();
}
const sets=[];
for(const field of document.querySelectorAll('select:not(#hours)')){
    const group=document.createElement('div');
    group.className='choices';
    group.id=field.id+'Choices';
    group.setAttribute('role','group');
    const label=field.labels[0] || field.previousElementSibling;
    if(label && label.tagName==='LABEL'){
        label.id=field.id+'Label';
        label.removeAttribute('for');
        group.setAttribute('aria-labelledby',label.id);
    }else group.setAttribute('aria-label',field.getAttribute('aria-label'));
    for(const option of field.options){
        const button=document.createElement('button');
        button.type='button';
        button.value=option.value;
        button.onclick=()=>choose(field,option.value);
        group.append(button);
        sets.push({field,button,option});
    }
    field.after(group);
}
const preview=el('hours');
function syncChoices(){
    for(const {field,button,option} of sets){
        if(field.id==='scope' || field.id==='lens')button.hidden=option.hidden;
        const short=field.id==='sessionHours'?option.value:option.textContent;
        if(button.textContent!==short)button.textContent=short;
        button.setAttribute('aria-pressed',String(option.selected));
    }
    const value=preview.value;
    const planned=value.startsWith('session');
    const offset=planned?Number(value.slice(7)):Number(value);
    el('earlier').disabled=offset===-24;
    el('later').disabled=offset===24;
    el('now').setAttribute('aria-pressed',String(value==='0'));
    el('scheduled').hidden=!preview.querySelector('[value=session]') || preview.value==='session';
}
window.syncChoices=syncChoices;
el('now').onclick=()=>choose(preview,'0');
el('scheduled').onclick=()=>choose(preview,'session');
function shiftHour(delta){
    const value=preview.value;
    if(!value.startsWith('session'))return choose(preview,String(Number(value)+delta));
    const offset=Number(value.slice(7))+delta;
    choose(preview,'session'+(offset || ''));
}
el('earlier').onclick=()=>shiftHour(-1);
el('later').onclick=()=>shiftHour(1);
syncChoices();

for(const button of [el('gripMagnets'),el('baseMagnets')]){
    button.onclick=()=>{
        const grip=button===el('gripMagnets');
        el('gripMagnets').setAttribute('aria-pressed',String(grip));
        el('baseMagnets').setAttribute('aria-pressed',String(!grip));
        el('dockCorners').style.display=grip?'':'none';
        el('dockLabel').textContent=grip?'Two insert pockets':'Two steel inserts';
        el('gripConcept').hidden=!grip;
        el('baseConcept').hidden=grip;
    };
}
const m=id=>el('mount-'+id);
function previewMode(active){
    el('mountPanel').classList.toggle('previewing',active);
    m('swap').setAttribute('aria-expanded',String(active));
    m('swap').textContent=active?'Back to sizing':'Preview';
}
m('swap').onclick=()=>{
    previewMode(!el('mountPanel').classList.contains('previewing'));
    window.scrollTo(0,0);
};
m('inspect').addEventListener('click',()=>{
    if(!dockTools.matches)previewMode(true);
});
dockTools.addEventListener('change',()=>previewMode(false));
const steps=[...m('stages').children];
let stage=0;
function review(){
    const values=[
        ['Tube diameter',m('od').textContent],
        ['Dot with case',m('w').value+' × '+m('l').value+(m('locked').checked?' × '+m('height').value:'')+' mm'],
        ['Two straps',m('sw').value+' × '+m('st').value+' mm, '+m('cut').textContent+' each'],
        ['Compressed liner',m('pad').value+' mm'],
        ['Retention',m('locked').checked?'Flex grip':m('band').checked?'Elastic':'Open tray']
    ];
    m('summary').replaceChildren();
    for(const [label,value] of values){
        const dt=document.createElement('dt'),dd=document.createElement('dd');
        dt.textContent=label;
        dd.textContent=value;
        m('summary').append(dt,dd);
    }
}
function showBackOptions(){
    const current=steps[stage].dataset.stage;
    const openFit=current==='fit' && m('open').checked;
    m('openNotice').hidden=!openFit;
    m('backOptions').hidden=current!=='body' && !openFit;
    m('power').classList.toggle('editingPocket',!m('backOptions').hidden);
}
m('gripStep').addEventListener('change',e=>{
    if(e.target.name!=='retainer')return;
    showBackOptions();
    m('viewer').dispatchEvent(new CustomEvent('mountstage',{detail:'fit'}));
});
function step(index,scroll=true){
    stage=index;
    const cradle=m('saddle').getAttribute('aria-pressed')==='true';
    const current=steps[stage].dataset.stage;
    for(const [i,button] of steps.entries()){
        if(i===stage)button.setAttribute('aria-current','step');
        else button.removeAttribute('aria-current');
    }
    m('stages').hidden=m('stepActions').hidden=!cradle;
    m('tubeBlock').hidden=current!=='tube';
    m('printBlock').hidden=!cradle || current==='tube';
    showBackOptions();
    m('gripStep').hidden=current!=='fit';
    m('review').hidden=current!=='review';
    m('count').textContent=cradle?'Step '+(stage+1)+' of '+steps.length:'Sleeve';
    m('what').hidden=!cradle || current==='body' || current==='fit';
    m('powerButton').hidden=cradle && current!=='review';
    document.querySelector('[data-dialog=mount-dock]').hidden=!cradle || !['body','review'].includes(current);
    document.querySelector('[data-dialog=mount-assembly]').hidden=cradle && current==='body';
    m('form').dataset.active=current;
    m('example').hidden=current==='review';
    m('stageTitle').textContent=['Tube size (mm)','Measure the case','Straps and liner','Choose a grip','Check the fit'][stage];
    for(const name of ['body','strap','seat']){
        document.querySelector('[data-guide='+name+']').hidden=(name==='body'?'body':'strap')!==current;
    }
    m('prev').hidden=!stage;
    m('next').hidden=stage===steps.length-1;
    if(current==='review')review();
    else m('next').textContent='Next · '+steps[stage+1].textContent;
    m('viewer').dispatchEvent(new CustomEvent('mountstage',{detail:current}));
    if(scroll){
        steps[stage].focus({preventScroll:true});
        const row=m('stages').getBoundingClientRect();
        // Keep the active fields next to the selected step on small screens.
        if(row.top<70 || row.top>innerHeight*.28)m('stages').scrollIntoView({block:'start'});
    }
}
steps.forEach((button,i)=>button.onclick=()=>step(i));
m('next').onclick=()=>step(stage+1);
m('prev').onclick=()=>step(stage-1);
for(const type of ['simple','saddle'])m(type).addEventListener('click',()=>step(0,false));
const openTray=view==='mount' && route.get('grip')==='open';
if(openTray)m('open').click();
step(openTray?3:view==='mount' && route.get('case')==='1'?1:0,false);
m('power').addEventListener('close',()=>m('routeHome').append(m('cableExit')));
if(view==='mount'){
    if(route.get('power')==='1')m('powerButton').click();
    else if(route.get('magnets')==='1')m('dock').showModal();
}
})();
