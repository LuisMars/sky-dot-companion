// SPDX-License-Identifier: GPL-3.0-only
'use strict';
const $=id=>document.getElementById(id);
const planner=makePlanner(catalog);
const types=planner.types;
function labelTheme(){
    const night=document.documentElement.dataset.theme==='night';
    $('theme').textContent=night?'Day':'Night';
    $('theme').setAttribute('aria-label',night?'Switch to daylight':'Switch to red night mode');
}
labelTheme();
$('theme').onclick=()=>{
    applyTheme(document.documentElement.dataset.theme!=='night');
    try{localStorage.setItem(themeKey,document.documentElement.dataset.theme);}catch{}
    labelTheme();
    if(view==='sky')renderSky();
};
const normalize=s=>s.toUpperCase().replace(/[^A-Z0-9]/g,'');
const names=catalog.map(([name,aliases])=>[name,...aliases.split('|')].map(normalize));
const starIds=catalog.flatMap((o,i)=>o[2]===0 && o[3]<4.2?[i]:[]);
const rad=Math.PI/180, saved=new Set();
let site=null, target=-1, view='site', filter='suggest', limit=16, busy=false;
const bluetooth=window.isSecureContext && !!navigator.bluetooth;
const help=!window.isSecureContext?'Open the HTTPS version for GPS and Bluetooth. You can still paste coordinates and plan here.':
    !bluetooth?'This browser can plan and show coordinates. Direct transfer needs Web Bluetooth, such as Chrome on Android.':
    'Pair in KodeOS first. Open Menu → Phone on the Kode Dot and leave it open to review the transfer.';
$('support').textContent=$('instructions').textContent=help;
$('locate').disabled=!window.isSecureContext || !navigator.geolocation;
if ($('locate').disabled) $('gps').textContent=window.isSecureContext?'Location unavailable. Paste coordinates below.':help;
$('connectionNote').hidden=bluetooth;
$('connectionNote').textContent=help;
function clock() {
    const s=new Date(Date.now()).toISOString().slice(11,16)+' UTC';
    $('clock').textContent=$('planTime').textContent=s;
}
function go(next) {
    if (next!=='site' && (locating || $('recover'))) stopLocation(locating?'Location cancelled.':'');
    view=next;
    for (const id of ['assist','site','sky','plan','lists','gear','journal','custom']) $(id).hidden=id!==view;
    for (const button of document.querySelectorAll('nav button'))
        button.setAttribute('aria-current',button.dataset.go===(['lists','assist','custom','journal'].includes(view)?'plan':view)?'page':'false');
    if (view==='assist') {resetReview();$('aiSetup').hidden=false;renderAssist();}
    if (view==='gear') {renderAdvice(); showGearPanel('setup');}
    if (view==='journal') renderLog();
    if (view==='custom') customPosition();
    if (view==='sky') renderSky();
    if (view==='lists') {
        document.querySelector('#lists .confirm')?.remove();
        $('listMessage').textContent='';
        renderLists();
    }
    if (view==='plan') renderPlan();
    window.scrollTo(0,0);
}
for (const el of document.querySelectorAll('[data-go]')) el.onclick=()=>go(el.dataset.go);
function setSite(lat,lon,source='') {
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat)>90 || Math.abs(lon)>180) {
        $('siteError').textContent='Enter latitude from −90 to 90 and longitude from −180 to 180.';
        return;
    }
    site=[Math.round(lat*100),Math.round(lon*100)];
    const label=site.map((n,i)=>(Math.abs(n)/100).toFixed(2)+'° '+(i?(n<0?'W':'E'):(n<0?'S':'N'))).join('  ');
    $('pair').value=site.map(n=>(n/100).toFixed(2)).join(', ');
    $('position').textContent=source?source+' · '+label:label;
    $('coords').textContent=label;
    $('siteError').textContent='';
    $('savePlace').hidden=false;
    $('placeReply').textContent=$('placeName').value='';
    renderPlaces();
    $('siteTransfer').hidden=!bluetooth;
    $('siteReply').textContent='';
    $('useSite').disabled=false;
    $('useSite').checked=!source;
    $('feedback').textContent='';
    if (view==='sky') renderSky();
    if (view==='lists') renderPicks();
    if (view==='plan') renderPlan();
}
function chooseSite(point,source){
    stopLocation('');
    setSite(point[0],point[1],source);
}
$('openMap').onclick=()=>{
    stopLocation('');
    openSiteMap(site,chooseSite);
};
$('set').onclick=()=>{
    stopLocation('');
    const {point,source,error}=readSite($('pair').value);
    if(error){$('siteError').textContent=error;return;}
    chooseSite(point,source);
};
// Mobile browsers can restore field values independently of the active site.
window.addEventListener('pageshow',()=>{if(!site)$('pair').value='';});
$('pair').onkeydown=e=>{if(e.key==='Enter') $('set').click();};
$('pair').oninput=()=>{
    stopLocation('');
    $('siteError').textContent=$('placeReply').textContent='';
    $('savePlace').hidden=true;
    $('siteTransfer').hidden=true;
    $('useSite').checked=false;
    $('useSite').disabled=true;
    site=null;
    $('coords').textContent='Not set';
    $('position').textContent='Tap Set to use this site';
    renderPlaces();
};
// getCurrentPosition cannot be aborted. Ignore callbacks after a manual edit,
// cancellation or retry, including when a permission prompt outlives our timer.
let locating=null, refine=false;
// Querying permission never asks for a position. Keep the actual request
// directly on the tap so Chrome receives the user gesture.
async function showPermission(){
    if($('locate').disabled || !navigator.permissions) return;
    try {
        const status=await navigator.permissions.query({name:'geolocation'});
        function render(){
            const labels={granted:'Allowed',denied:'Blocked',prompt:'Ask'};
            $('permission').textContent=status.state==='prompt'?'':'Location permission · '+labels[status.state];
            if(status.state==='granted' && !locating && $('recover')) stopLocation('Access allowed. Tap Use my location.');
        }
        status.onchange=render;
        render();
    } catch { /* Older browsers can still request location on tap. */ }
}
showPermission();
function removeRecovery(){
    $('recover')?.remove();
    $('locate').hidden=false;
}
function offerRecovery(){
    if(!('HTMLGeolocationElement' in window)) return;
    // Chrome can offer a new permission choice here even after a silent denial.
    const control=document.createElement('geolocation');
    control.id='recover';
    control.className='primary';
    control.addEventListener('click',()=>{
        if(control.isValid && !locating && !busy) requestLocation(false,control);
    });
    $('locate').hidden=true;
    $('locate').after(control);
}
function stopLocation(message,coarse=false) {
    removeRecovery();
    clearTimeout(locating?.timer);
    locating=null;
    refine=coarse;
    $('locate').textContent=coarse?'Improve accuracy':'Use my location';
    $('gps').textContent=message;
    $('sendSite').disabled=busy;
}
function locationError(code) {
    const android=/Android/i.test(navigator.userAgent);
    const chrome=android && /Chrome\//.test(navigator.userAgent);
    const permissions=chrome?
        'In Chrome, open ⋮ → Site controls → Permissions → Location. In Android Settings → Apps → Chrome → Permissions, allow Location while using the app.':
        'Allow location for this site and for your browser in your phone settings.';
    const service=android?'Turn on Android Location and check your browser’s location permission.':
        'Check that location services are on.';
    const message=code===1?'Location blocked. '+('HTMLGeolocationElement' in window?'Try the browser button above. ':'')+permissions:
        code===2?'Position unavailable. '+service+' Try again outdoors.':
        code===3?'Location timed out. Keep this tab open and try again with a clear view of the sky.':
        'Location request failed. '+service;
    stopLocation(message+(site?' Previous site kept.':' You can also paste coordinates below.'));
    if(code===1) offerRecovery();
}
function requestLocation(precise,control) {
    const attempt={};
    locating=attempt;
    $('siteError').textContent='';
    $('locate').textContent='Cancel location';
    $('sendSite').disabled=true;
    $('gps').textContent=precise?'Waiting for a more precise position…':'Finding your site… Allow location if asked.';
    // The browser timeout can exclude time waiting for permission.
    attempt.timer=setTimeout(()=>{
        if(locating!==attempt) return;
        stopLocation('No response. Check the location prompt and try again.'+(site?' Previous site kept.':''));
        offerRecovery();
    },45000);
    function failure(error) {
        if(locating!==attempt) return;
        const code=error?.name==='SecurityError'?1:error?.code;
        if(!precise && (code===2 || code===3)) {
            clearTimeout(attempt.timer);
            removeRecovery();
            requestLocation(true);
        } else locationError(code);
    }
    function success({coords}) {
        if(locating!==attempt) return;
        const {latitude,longitude,accuracy}=coords;
        if(!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude)>90 || Math.abs(longitude)>180) {
            failure({code:2});
            return;
        }
        const coarse=accuracy>1000;
        const radius=coarse?(accuracy/1000).toFixed(1)+' km':Math.ceil(accuracy)+' m';
        const estimate=Number.isFinite(accuracy) && accuracy>0?'Phone accuracy ±'+radius+'. ':'';
        stopLocation(estimate+(coarse?'Check the site before sending.':'Rounded to 0.01° for the Kode Dot.'),coarse);
        setSite(latitude,longitude);
    }
    if(control){
        control.onpromptdismiss=()=>failure({code:1});
        control.onlocation=()=>control.position?success(control.position):failure(control.error);
        return;
    }
    try {
        navigator.geolocation.getCurrentPosition(success,failure,{
            enableHighAccuracy:precise,maximumAge:0,timeout:precise?25000:8000
        });
    } catch(error) {failure(error);}
}
$('locate').onclick=()=>{
    if(locating) stopLocation('Location cancelled.'+(site?' Previous site kept.':''));
    else requestLocation(refine);
};

// Approximate J2000 sky for planning. The Kode Dot computes the final pointing
// including precession and moving solar system objects with Astronomy Engine.
function horizontal(now) {return planner.horizontal(now,site);}
let chartPoints=[],chartPick=-1;
$('chart').onclick=event=>{
    const rect=$('chart').getBoundingClientRect();
    const x=(event.clientX-rect.left)*320/rect.width-160;
    const y=(event.clientY-rect.top)*320/rect.height-160;
    let distance=16*320/rect.width, pick=-1;
    for(const point of chartPoints){
        const d=Math.hypot(point.x-x,point.y-y);
        if(d<distance){distance=d;pick=point.i;}
    }
    chartPick=pick===chartPick?-1:pick;
    drawChart(horizontal(previewTime()));
};
function drawChart(at) {
    const canvas=$('chart');
    chartPoints=[];
    $('chartChoice').replaceChildren();
    canvas.hidden=!site;
    if (!site) {chartPick=-1;return;}
    const c=canvas.getContext('2d'),night=document.documentElement.dataset.theme==='night';
    c.setTransform(2,0,0,2,320,320);
    c.lineWidth=1;
    c.clearRect(-160,-160,320,320);
    const dot=(x,y,r,color,fill=false)=>{
        c.beginPath(); c.arc(x,y,r,0,2*Math.PI);
        if(fill){c.fillStyle=color;c.fill();}else{c.strokeStyle=color;c.stroke();}
    };
    for(const r of [45,90,135]) dot(0,0,r,night?(r===135?'#920000':'#490000'):(r===135?'#94b6d2':'#375171'));
    c.fillStyle=night?'#d80000':'#e4f6ff'; c.textAlign='center'; c.font='14px system-ui';
    for (const [letter,x,y] of [['N',0,-141],['S',0,155],['E',-149,5],['W',149,5]]) c.fillText(letter,x,y);
    const labels=[];
    c.font='12px system-ui';
    for(const i of new Set([...saved,...starIds])){
        const p=at(i);
        if (!p || p.alt<0) continue;
        const r=(90-p.alt)*1.5,x=-Math.sin(p.az)*r,y=-Math.cos(p.az)*r;
        chartPoints.push({i,x,y});
        if(i===chartPick)dot(x,y,10,night?'#ff0000':'#ffce80');
        if(saved.has(i)) dot(x,y,6,night?'#ff0000':'#67edff');
        dot(x,y,Math.max(1,2.4-catalog[i][3]*.4),night?(catalog[i][3]>3?'#8f0000':'#ee0000'):(catalog[i][3]>3?'#a1c2d7':'#ffffff'),true);
        if (!saved.has(i) && catalog[i][3]>1.4) continue;
        const name=catalog[i][0],w=c.measureText(name).width;
        const tx=x+(x>0?-1:1)*(9+w/2);
        if(Math.hypot(Math.abs(tx)+w/2,Math.abs(y)+8)>133 ||
            labels.some(a=>Math.abs(a.x-tx)<(a.w+w)/2+4 && Math.abs(a.y-y)<15)) continue;
        labels.push({x:tx,y,w,name});
    }
    if(chartPoints.some(point=>point.i===chartPick)){
        const row=objectRow(chartPick,at,false);
        row.append(addButton('×','Close chart selection',()=>{chartPick=-1;drawChart(at);}));
        $('chartChoice').append(row);
    }else chartPick=-1;
    c.fillStyle=night?'#ed0000':'#e4f6ff';
    for (const {x,y,name} of labels) {
        c.strokeStyle=night?'#000':'#102039'; c.lineWidth=3;
        c.strokeText(name,x,y+4);
        c.fillText(name,x,y+4);
    }
}
function addButton(label,description,fn) {
    const b=document.createElement('button');
    b.textContent=label; b.ariaLabel=description; b.onclick=fn;
    return b;
}
function objectRow(i,at,plan) {
    const [name,aliases,kind,mag]=catalog[i];
    const row=document.createElement('div'), info=document.createElement('div');
    row.className='object';
    const subtitle=document.createElement('small');
    const alias=aliases.split('|')[0];
    subtitle.textContent=(alias?alias+' · ':'')+types[kind]+(kind===1||kind===8?'':' · '+mag.toFixed(1)+' mag');
    info.append(name,subtitle);
    row.append(info);
    const p=at(i);
    if (p) {
        const angle=document.createElement('span');
        angle.className='angle';
        angle.textContent=Math.round(p.alt)+'°';
        row.append(angle);
    }
    if (plan) {
        const select=addButton(target===i?'Target':'Aim','Set '+name+' as target',()=>{
            target=target===i?-1:i;
            $('aimFeedback').textContent='';
            $('feedback').textContent='';
            renderPlan();
        });
        select.setAttribute('aria-pressed',target===i);
        select.disabled=busy;
        row.append(select);
    }
    const selected=saved.has(i);
    const toggle=addButton(plan?'×':selected?'✓':'+',(selected?'Remove ':'Add ')+name,()=>{
        if (selected) {
            saved.delete(i);
            if (target===i) target=-1;
        } else if(saved.size<32) saved.add(i);
        else { $('summary').textContent='Plan full. Remove an object to add another.'; return; }
        $('feedback').textContent='';
        resetSequence();
        $('planLabel').textContent='Plan'+(saved.size?' ('+saved.size+')':'');
        if(plan) renderPlan();
        else if($('chartChoice').contains(row)) renderSky();
        else {
            row.replaceWith(objectRow(i,at,false));
            drawChart(at);
        }
    });
    if(!plan) toggle.setAttribute('aria-pressed',selected);
    toggle.disabled=busy;
    row.append(toggle);
    return row;
}
function suggested(name,kind,mag){
    return (kind===0 && mag<2.5 && !/^(HIP|Star )/.test(name)) ||
        (kind>=2 && kind<=7 && mag<=8 && /^M\d/.test(name));
}
// Only the sky preview moves forward. Keep transfers and log entries on real UTC.
const hours=$('hours');
for(let h=1;h<=24;h++) hours.add(new Option('In '+h+(h===1?' hour':' hours'),String(h)));
// Fixed sessions belong to the phone. The Kode Dot only accepts the current clock.
let session=null,editingOrder=false,previousOrder=null;
const minute=60000;
function localInput(t){
    const d=new Date(t);
    return new Date(t-d.getTimezoneOffset()*minute).toISOString().slice(0,16);
}
const localClock=t=>localInput(t).slice(11);
const localStamp=t=>localInput(t).replace('T',' ');
function validSession(s){
    return !!s && Number.isSafeInteger(s.start) && s.start>=946598400000 && s.start<4102531200000 &&
        [1,2,3,4,6,8,12].includes(s.duration) && [10,20,30,45].includes(s.floor);
}
function setSchedule(value){
    session=value;
    $('sessionStart').value=localInput(session?.start??Math.ceil(Date.now()/(15*minute))*15*minute);
    $('sessionHours').value=String(session?.duration??3);
    $('floorAlt').value=(session?.floor??20)+'°';
    hours.querySelector('[value="session"]')?.remove();
    if(session) hours.add(new Option('Session start · '+localStamp(session.start)+' local','session'));
    hours.value=session?'session':'0';
    $('sessionProblem').textContent='';
    $('sessionPanel').open=false;
    resetSequence();
}
$('sessionForm').oninput=()=>{$('sessionProblem').textContent='';};
$('setSession').onclick=()=>{
    const raw=$('sessionStart').value;
    const value={start:new Date(raw).getTime(),duration:Number($('sessionHours').value),floor:parseInt($('floorAlt').value,10)};
    if(!$('sessionStart').validity.valid || !validSession(value) || localInput(value.start)!==raw){
        $('sessionProblem').textContent='Enter a valid local date and time from 2000 to 2099.';
        return;
    }
    setSchedule(value);
    renderPlan();
};
$('clearSession').onclick=()=>{setSchedule(null);renderPlan();};
function resetSequence(){
    previousOrder=null;
    editingOrder=false;
    $('orderStatus').textContent='';
    $('aimFeedback').textContent='';
}
// A sample every five minutes. Keep distinct windows if a target dips below
// the cutoff and returns. Positions for moving bodies are computed on the Kode Dot.
function planWindows(){
    if(!session || !site)return null;
    const samples=[];
    for(let i=0;i<=session.duration*12;i++){
        const time=session.start+i*5*minute;
        samples.push({time,at:horizontal(time)});
    }
    return new Map([...saved].map(id=>{
        const spans=[];
        let last=null,peak=-Infinity,best=0;
        for(const {time,at} of samples){
            const pos=at(id);
            if(!pos)return [id,null];
            if(pos.alt<session.floor){last=null;continue;}
            if(!last){last={start:time,end:time};spans.push(last);}
            last.end=time;
            if(pos.alt>peak){peak=pos.alt;best=time;}
        }
        return [id,{spans,peak,best}];
    }));
}
function windowLabel(win){
    if(!win)return 'Moving object. Check its position on the Kode Dot.';
    if(!win.spans.length)return 'Below '+session.floor+'° at every sample';
    const when=t=>localClock(t)+(localInput(t).slice(0,10)===localInput(session.start).slice(0,10)?'':' (+1d)');
    const spans=win.spans.map(s=>s.end===s.start?when(s.start):when(s.start)+'–'+when(s.end)).join(', ');
    return spans+' · High '+Math.round(win.peak)+'° at '+when(win.best);
}
function reorder(ids,announcement){
    saved.clear();
    ids.forEach(i=>saved.add(i));
    $('feedback').textContent='';
    $('orderStatus').textContent=announcement;
    renderPlan();
}
function move(id,step){
    const ids=[...saved],from=ids.indexOf(id),to=from+step;
    if(busy || from<0 || to<0 || to>=ids.length)return;
    [ids[from],ids[to]]=[ids[to],ids[from]];
    previousOrder=null;
    reorder(ids,catalog[id][0]+' moved to '+(to+1)+' of '+ids.length+'.');
    const buttons=$('move'+id).querySelectorAll('button');
    const focus=buttons[step<0?0:1];
    (focus.disabled?buttons[step<0?1:0]:focus).focus({preventScroll:true});
    $('move'+id).scrollIntoView({block:'center'});
}
$('reorder').onclick=()=>{editingOrder=!editingOrder;renderPlan();};
$('settingFirst').onclick=()=>{
    const windows=planWindows();
    if(!windows || busy)return;
    const ids=[...saved];
    const end=id=>windows.get(id)?.spans[0]?.end??Infinity;
    const start=id=>windows.get(id)?.spans[0]?.start??Infinity;
    const sorted=ids.slice().sort((a,b)=>end(a)-end(b)||start(a)-start(b));
    if(samePlan(sorted)){$('orderStatus').textContent='Already in order by first window end.';return;}
    previousOrder=ids;
    reorder(sorted,'Earliest window ends first. Unavailable objects follow.');
};
$('undoSort').onclick=()=>{
    if(!previousOrder || busy)return;
    const ids=previousOrder;
    previousOrder=null;
    reorder(ids,'Original order restored.');
};
$('jumpSend').onclick=()=>$('options').scrollIntoView({block:'start'});
function renderSequence(){
    const at=horizontal(session?.start??previewTime()),windows=planWindows();
    $('sessionLabel').textContent=session?localStamp(session.start)+' local · '+session.duration+' h · ≥'+session.floor+'°':'Set date and observing hours';
    $('sessionForm').disabled=busy;
    $('sessionSummary').hidden=!session;
    if(session){
        const end=session.start+session.duration*60*minute;
        const eligible=windows?[...windows.values()].filter(w=>w?.spans.length).length:0;
        $('sessionSummary').textContent=!saved.size?'Until '+localStamp(end)+' local. Add targets to check their altitude.':windows?
            'Until '+localStamp(end)+' local. '+eligible+' of '+saved.size+' reach '+session.floor+'°.\nAltitudes at start. Times are local, sampled every 5 min.':
            'Set a site to see observing windows. Your scheduled hours stay on this phone.';
    }
    $('sequence').hidden=saved.size<2;
    $('reorder').textContent=editingOrder?'Done':'Reorder';
    $('reorder').setAttribute('aria-pressed',String(editingOrder));
    $('settingFirst').hidden=!windows || !!previousOrder;
    $('undoSort').hidden=!previousOrder;
    for(const id of ['settingFirst','reorder','undoSort']) $(id).disabled=busy;
    $('jumpSend').hidden=saved.size<4 || !bluetooth;
    const fragment=document.createDocumentFragment();
    const aim=$('sendAim'),reply=$('aimFeedback'),compare=$('compareAim');
    let index=0;
    for(const id of saved){
        fragment.append(objectRow(id,at,true));
        if(windows){
            const win=windows.get(id),line=document.createElement('p');
            line.className='window'+(win?.spans.length?'':' low');
            line.textContent=windowLabel(win);
            fragment.append(line);
        }
        if(id===target && !editingOrder)fragment.append(compare,aim,reply);
        if(editingOrder && saved.size>1){
            const box=document.createElement('div'),name=catalog[id][0];
            box.className='moves';box.id='move'+id;
            const up=addButton('↑ Earlier','Move '+name+' earlier',()=>move(id,-1));
            const down=addButton('↓ Later','Move '+name+' later',()=>move(id,1));
            up.disabled=busy || index===0;
            down.disabled=busy || index===saved.size-1;
            box.append(up,down);
            fragment.append(box);
        }
        index++;
    }
    if(!fragment.contains(aim))fragment.append(compare,aim,reply);
    $('saved').replaceChildren(fragment);
    compare.hidden=editingOrder || target<0;
    compare.disabled=busy;
    if(target>=0)compare.textContent='Eyepieces for '+catalog[target][0];
    $('sendAim').hidden=editingOrder || !bluetooth || target<0;
    $('sendAim').disabled=busy;
    if(target>=0)$('sendAim').textContent='Send '+catalog[target][0]+' only';
}

setSchedule(null);
const previewTime=()=>hours.value==='session' && session?session.start:Date.now()+Number(hours.value)*3600000;
const previewLabel=()=>new Date(previewTime()).toISOString().slice(5,16).replace('T',' ')+' UTC';
const previewFloor=()=>hours.value==='session' && session?session.floor:20;
function showPreview(anchor){
    const future=hours.value!=='0';
    if($(anchor).nextElementSibling!==$('preview')) $(anchor).after($('preview'));
    $('preview').hidden=!site;
    $('when').hidden=!future;
    $('when').textContent=previewLabel()+' · Preview only. The Kode Dot receives the current time.';
    $('skyHeading').textContent=site && future?'Sky preview':'Sky now';
    $('pickHeading').textContent='Above '+previewFloor()+'°'+(site && future?' in preview':' now');
}
hours.onchange=()=>{if(view==='lists') renderPicks();else renderSky();};
function renderSky(){
    showPreview('skyHeading');
    const at=horizontal(previewTime()), q=normalize($('query').value);
    $('skySite').hidden=!!site;
    $('skyNote').textContent=site?'Tap a star to identify it. Rings mark your plan. East is left.':'Set a site for the chart and altitudes, or search the catalog below.';
    drawChart(at);
    for(const id of ['suggest','stars','deep','all']) $(id).setAttribute('aria-pressed',id===filter);
    const hits=[];
    catalog.forEach(([name,,kind,mag],i)=>{
        if(filter==='stars' && kind!==0) return;
        if(filter==='deep' && (kind<2 || kind>7)) return;
        if(filter==='suggest' && !suggested(name,kind,mag)) return;
        const rank=!q?1:names[i].reduce((r,s)=>Math.max(r,s===q?3:s.startsWith(q)?2:s.includes(q)?1:0),0);
        if(!rank) return;
        const p=at(i);
        if(filter==='suggest' && p && p.alt<previewFloor()) return;
        hits.push({i,rank,score:mag-(p?p.alt/12:0)});
    });
    hits.sort((a,b)=>b.rank-a.rank || b.score-a.score);
    $('summary').textContent=hits.length?hits.length+' objects'+(site && filter==='suggest'?' above '+previewFloor()+'°':'')+' · Tap + to add':'No matches. Try All or a shorter name.';
    $('results').replaceChildren(...hits.slice(0,limit).map(o=>objectRow(o.i,at,false)));
    $('more').hidden=hits.length<=limit;
}
for (const id of ['suggest','stars','deep','all']) $(id).onclick=()=>{filter=id;limit=16;renderSky();};
$('query').oninput=()=>{filter=$('query').value?'all':'suggest';limit=16;renderSky();};
$('more').onclick=()=>{limit+=30;renderSky();};
// Observing lists never contain coordinates. Named sites require a separate save.
const storageKey='astrohopper:lists:'+new URL('./',location.href).pathname;
const renderPlaces=setupPlaces(storageKey+':sites',chooseSite);
function readLists(){
    const raw=localStorage.getItem(storageKey);
    const lists=raw===null?[]:JSON.parse(raw);
    if(!Array.isArray(lists) || !lists.every(l=>l && typeof l.name==='string' && l.name.length<=40 && (l.session===undefined || validSession(l.session)) &&
        Array.isArray(l.objects) && l.objects.length>0 && l.objects.length<=32 &&
        l.objects.every(o=>Array.isArray(o) && Number.isInteger(o[0]) && typeof o[1]==='string') &&
        new Set(l.objects.map(o=>o[0])).size===l.objects.length)) throw Error('Unreadable lists');
    return lists;
}
const currentList=l=>l.objects.every(([i,name])=>catalog[i]?.[0]===name);
const samePlan=ids=>ids.length===saved.size && [...saved].every((id,n)=>id===ids[n]);
function sameSchedule(value){
    return session?value?.start===session.start && value.duration===session.duration && value.floor===session.floor:!value;
}
function listStatus(){
    if(!saved.size) return '';
    try {
        const match=readLists().find(l=>currentList(l) && sameSchedule(l.session) && samePlan(l.objects.map(o=>o[0])));
        if(match) return 'On this phone · '+match.name;
    } catch { return 'Phone storage unavailable. Keep this tab open.'; }
    return 'Unsaved plan. Save a list before closing this tab.';
}
function commitLists(lists){
    try {
        localStorage.setItem(storageKey,JSON.stringify(lists));
        return true;
    } catch {
        $('listMessage').textContent='Could not save changes. Keep this tab open and check browser storage.';
        return false;
    }
}
// Keep confirmations in the red interface, including on a phone in light mode.
function confirmChange(parent,text,label,act){
    const box=document.createElement('div'), prompt=document.createElement('p');
    box.className='confirm';
    prompt.textContent=text;
    const yes=addButton(label,label,()=>{box.remove();act();});
    const no=addButton('Cancel','Cancel',()=>{box.remove();});
    box.append(prompt,yes,no);
    parent.closest('section').querySelector('.confirm')?.remove();
    parent.append(box);
    box.scrollIntoView({block:'nearest'});
    no.focus({preventScroll:true});
}
function openPlan(ids,schedule=null){
    if(!samePlan(ids) || !sameSchedule(schedule)){
        saved.clear();
        ids.forEach(i=>saved.add(i));
        target=-1;
        $('feedback').textContent='';
        resetSequence();
        $('planLabel').textContent='Plan'+(saved.size?' ('+saved.size+')':'');
    }
    setSchedule(schedule);
    $('listName').value='';
    go('plan');
}
$('newPlan').onclick=()=>{
    confirmChange($('newBox'),'Clear the active plan and Aim? Saved lists will stay on this phone.','Clear plan',()=>openPlan([]));
};
function listRow(name,ids,remove,schedule=session){
    const row=document.createElement('div'), title=document.createElement('strong');
    row.className='listRow';
    title.textContent=name;
    const preview=document.createElement('small');
    preview.textContent=ids?ids.length+' · '+ids.map(i=>catalog[i][0]).join(', '):'Catalog changed. This list cannot be opened safely.';
    if(schedule && ids)preview.textContent=localStamp(schedule.start)+' local · '+schedule.duration+' h · ≥'+schedule.floor+'° · '+preview.textContent;
    row.append(title,preview);
    if(ids) {
        const open=()=>openPlan(ids,schedule);
        row.append(addButton('Open','Open '+name,()=>{
            if(saved.size && (!samePlan(ids) || !sameSchedule(schedule)))
                confirmChange(row,'Replace the plan and observing hours and clear Aim? Saved lists will stay on this phone.','Replace',open);
            else open();
        }));
    }
    if(remove) row.append(addButton('Delete','Delete '+name,()=>{
        confirmChange(row,'Delete “'+name+'” from this phone? The active plan and your Kode Dot will stay unchanged.','Delete',remove);
    }));
    return row;
}
function renderLists(){
    $('newBox').hidden=$('saveBox').hidden=!saved.size;
    $('saveLabel').textContent='List name · '+saved.size+(saved.size===1?' object':' objects');
    $('backPlan').textContent=saved.size?'Review plan ('+saved.size+')':'Build a plan from Sky';
    $('backPlan').onclick=()=>go(saved.size?'plan':'sky');
    $('library').replaceChildren();
    $('storeList').disabled=false;
    try {
        const lists=readLists();
        const update=(next,message)=>{
            try {
                if(JSON.stringify(readLists())!==JSON.stringify(lists)){
                    renderLists();
                    $('listMessage').textContent='Lists changed in another tab. Please review and try again.';
                    return;
                }
            } catch { renderLists();return; }
            if(!commitLists(next)) return;
            $('listName').value='';
            renderLists();
            $('listMessage').textContent=message;
        };
        $('storeList').onclick=()=>{
            const name=$('listName').value.trim();
            if(!name){$('listMessage').textContent='Enter a list name.';$('listName').focus();return;}
            const entry={name,objects:[...saved].map(i=>[i,catalog[i][0]])};
            if(session)entry.session={...session};
            const rest=lists.filter(l=>l.name.toLowerCase()!==name.toLowerCase());
            const store=()=>update([entry,...rest],'Saved “'+name+'” on this phone.');
            if(rest.length===lists.length) store();
            else confirmChange($('saveBox'),'Replace the saved list “'+name+'”?','Replace',store);
        };
        if(!lists.length) $('library').textContent='No saved lists yet. Open a suggestion or add objects from Sky.';
        for(const l of lists) $('library').append(listRow(l.name,currentList(l)?l.objects.map(o=>o[0]):null,
            ()=>update(lists.filter(other=>other!==l),'Deleted “'+l.name+'” from this phone.'),l.session??null));
    } catch {
        $('library').textContent='Cannot read local lists. Check browser storage. You can still plan in this tab.';
        $('storeList').disabled=true;
    }
    renderPicks();
}
function renderPicks(){
    showPreview('pickHeading');
    $('picks').replaceChildren();
    $('pickSite').hidden=!!site;
    const aperture=kit.scopes[kit.active][0], light=$('light').value;
    const cutoff=Math.min(9,Math.max(4,(light==='city'?5:light==='dark'?9:8)+2*Math.log10(aperture/150)));
    $('pickNote').textContent=site?'Scope '+(kit.active+1)+' · '+aperture+' mm. Messier cutoff '+cutoff.toFixed(1)+' mag. Approximate shortlist by brightness and altitude. Check twilight and local conditions.':
        'Set a site for bright stars and Messier objects above your horizon.';
    if(!site) return;
    const at=horizontal(previewTime());
    for(const [label,isStar] of [['Bright stars',true],['Messier objects',false]]){
        const picks=[];
        catalog.forEach(([name,,kind,mag],i)=>{
            if(isStar ? kind!==0 || !suggested(name,kind,mag) :
                kind<2 || kind>7 || !/^M\d/.test(name) || mag>cutoff || (light==='city' && kind===4)) return;
            const alt=at(i).alt;
            if(alt>=previewFloor()) picks.push({i,score:mag-alt/12});
        });
        const ids=picks.sort((a,b)=>a.score-b.score).slice(0,8).map(o=>o.i);
        if(ids.length) $('picks').append(listRow(label,ids));
        else {
            const empty=document.createElement('p');
            empty.textContent=label+' · None match above '+previewFloor()+'°.';
            $('picks').append(empty);
        }
    }
}
$('listName').oninput=()=>{$('saveBox').querySelector('.confirm')?.remove();$('listMessage').textContent='';};
$('listName').onkeydown=e=>{if(e.key==='Enter') $('storeList').click();};

function renderPlan(){
    $('listState').textContent=listStatus();
    $('previewWarning').hidden=!!session || !site || !saved.size || !Number(hours.value);
    $('previewWarning').textContent='Altitudes at '+previewLabel()+'. Change preview time in Sky. Phone time always sends the current time.';
    $('total').textContent=saved.size+' / 32';
    $('listAction').textContent=saved.size?'Save or open':'Open a list';
    renderSequence();
    $('targetNote').textContent=target>=0?'Aim at '+catalog[target][0]+'. Sending it alone keeps your alignment, site and saved list.':
        saved.size?'Choose Aim to make one object the current target. Saved entries are merged.':'Add objects from Sky or open a list. You can also send just your site and time.';
    $('reset').hidden=!$('useSite').checked && !$('useTime').checked;
    $('send').disabled=!bluetooth || busy || !(target>=0 || $('useSite').checked || $('useTime').checked || (saved.size && $('useList').checked));
    $('send').hidden=!bluetooth;
    $('mergeNote').hidden=!bluetooth || !saved.size;
    $('send').textContent=busy?'Waiting for Kode Dot…':'Send to Kode Dot';
    $('options').disabled=busy;
    $('add').disabled=busy;
    for(const b of document.querySelectorAll('[data-go],#gearModes button')) b.disabled=busy;
}
$('options').onchange=()=>{ $('feedback').textContent='';renderPlan(); };

const uuid=n=>'814d229'+n+'-7ba8-41cd-a145-5b2fb35ff550';
function packet(id,plan) {
    const bytes=new DataView(new ArrayBuffer(16+2*plan.ids.length));
    bytes.setUint8(0,1);
    bytes.setUint8(1,plan.site?1:0);
    bytes.setUint32(2,id,true);
    if(plan.site) {
        bytes.setInt16(6,plan.site[0],true);
        bytes.setInt16(8,plan.site[1],true);
    }
    bytes.setUint32(10,plan.time?Math.floor(Date.now()/1000):0,true);
    bytes.setUint16(14,plan.target<0?65535:plan.target,true);
    plan.ids.forEach((v,i)=>bytes.setUint16(16+2*i,v,true));
    return bytes;
}
const outcomes={
    applied:'Applied on the Kode Dot.',
    declined:'Declined on the Kode Dot. Nothing changed.',
    expired:'The review expired. Send again when ready.',
    full:'Your Kode Dot can save 32 objects. Remove some or uncheck Save on Kode Dot.',
    setup:'Include both location and time for first setup.',
    invalid:'The Kode Dot could not read this request. Check the app version.',
    closed:'Open Menu → Phone on your Kode Dot and try again.',
    busy:'Finish the current review on the Kode Dot before sending again.',
    storage:'The Kode Dot could not save the plan. Nothing changed.'
};
async function sendRequest(build,feedback='feedback'){
    if(busy || !bluetooth) return;

    const id=crypto.getRandomValues(new Uint32Array(1))[0], tag=id.toString(16).padStart(8,'0');
    let device, written=false;
    const report=s=>$(feedback).textContent=s;
    const payload=build(id);
    const sync=feedback==='syncStatus';
    removeRecovery();
    $('gearTransfer').disabled=$('openMap').disabled=$('locate').disabled=$('sendSite').disabled=$('pair').disabled=$('set').disabled=$('gearForm').disabled=$('customForm').disabled=true;
    busy=true;
    $('syncControls').disabled=true;
    renderPlan();
    report('Choose your paired Kode Dot.');
    $(feedback).scrollIntoView({block:'center'});
    try{
        device=await navigator.bluetooth.requestDevice({filters:[{services:[uuid(0)]}]});
        const server=await device.gatt.connect();
        const service=await server.getPrimaryService(uuid(0));
        const send=await service.getCharacteristic(uuid(1));
        const reply=await service.getCharacteristic(uuid(2));
        if(sync){
            try{
                const incoming=await GearSync.exchange(id,payload,send,reply,report,outcomes);
                if(incoming){
                    if(stored(gearKey,null) && !gearDiff(Equipment.backup(kit),incoming).length){
                        report('All equipment already matches this phone.');
                        return;
                    }
                    syncReview=true;
                    showGearPanel('gearTools');
                    $('gearJSON').value=JSON.stringify(incoming,null,2);
                    $('gearFile').value='';
                    report('Equipment received. Review it below.');
                    reviewGear(true);
                    $('gearResult').scrollIntoView({block:'center'});
                }else report('All equipment saved on your Kode Dot.');
            }catch(error){
                report(error instanceof DOMException?'Bluetooth interrupted. Check both screens before retrying.':error.message);
            }
            return;
        }
        await send.writeValueWithResponse(payload);
        written=true;
        report('Waiting for confirmation on the Kode Dot.');
        const end=Date.now()+65000;
        while(Date.now()<end) {
            await new Promise(resolve=>setTimeout(resolve,750));
            const [tx,status]=new TextDecoder().decode(await reply.readValue()).split(' ');
            if(tx!==tag) continue;
            if(status==='review') { report('Check the details on the Kode Dot and choose Apply or Decline.'); continue; }
            if(!Object.hasOwn(outcomes,status)) break;
            report(outcomes[status]);
            if(status==='applied' && (feedback==='feedback' || feedback==='siteReply')) {
                $('useTime').checked=false;
                $('useSite').checked=false;
            }
            return;
        }
        report('No final confirmation received. Check the Kode Dot before sending again.');
    }catch(error){
        report(written?'Connection lost. Check the Kode Dot before sending again.':
            error.name==='NotFoundError'?'No device selected. Pair in KodeOS first and open Phone on the Kode Dot.':
            'Unable to send. Check Bluetooth, pairing and the Sky Dot version.');
    }finally{
        if(device?.gatt?.connected) device.gatt.disconnect();
        busy=false;
        $('syncControls').disabled=!bluetooth;
        $('locate').disabled=!window.isSecureContext || !navigator.geolocation;
        $('gearTransfer').disabled=$('openMap').disabled=$('sendSite').disabled=$('pair').disabled=$('set').disabled=$('gearForm').disabled=$('customForm').disabled=false;
        renderPlan();
    }
};
$('sendSite').onclick=()=>{
    if(site)sendRequest(id=>packet(id,{site,time:true,target:-1,ids:[]}),'siteReply');
};
$('sendAim').onclick=()=>{
    if(target>=0)sendRequest(id=>packet(id,{site:null,time:false,target,ids:[]}),'aimFeedback');
};
$('send').onclick=()=>sendRequest(id=>packet(id,{site:$('useSite').checked?site:null,time:$('useTime').checked,
    target,ids:$('useList').checked?[...saved]:[]}));
clock();
go('site');
function refresh(){
    clock();
    if(view==='sky') renderSky();
    if(view==='custom' && !busy) customPosition();
    if(view==='plan' && !busy && !editingOrder && !$('sessionPanel').open && !session) renderPlan();
    if(view==='lists' && !$('picks').querySelector('.confirm')) renderPicks();
}
setInterval(refresh,60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden) refresh();});
// Ask the controlling worker to check its own complete, versioned cache.
const unavailable='Offline unavailable';
const pageRelease=new URL(document.currentScript.src).searchParams.get('v');
let cacheCheck=0;
function checkOffline(){
    const check=++cacheCheck;
    const controller=navigator.serviceWorker.controller;
    if(!controller) { $('offline').textContent=unavailable; return; }
    const channel=new MessageChannel();
    const timeout=setTimeout(()=>{
        channel.port1.close();
        if(check===cacheCheck)$('offline').textContent=unavailable;
    },10000);
    channel.port1.onmessage=event=>{
        clearTimeout(timeout);
        channel.port1.close();
        if(check!==cacheCheck)return;
        $('offline').textContent=event.data===true?'Ready offline':unavailable;
    };
    // A previous worker may still control this tab while the new cache installs.
    controller.postMessage('check-cache:'+pageRelease,[channel.port2]);
}
if ('serviceWorker' in navigator && window.isSecureContext && location.protocol!=='file:') {
    const initial=setTimeout(()=>{$('offline').textContent=unavailable;},15000);
    navigator.serviceWorker.addEventListener('controllerchange',checkOffline);
    navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready)
        .then(()=>{clearTimeout(initial);checkOffline();}).catch(()=>{clearTimeout(initial);$('offline').textContent=unavailable;});
    document.addEventListener('visibilitychange',()=>{
        if(!document.hidden) checkOffline();
    });
} else $('offline').textContent=unavailable;

// Equipment and observing notes stay local unless the user initiates a transfer.
const gearKey=storageKey+':gear', logKey=storageKey+':log';
function stored(key,fallback){
    try {return JSON.parse(localStorage.getItem(key))??fallback;} catch {return fallback;}
}
function remember(key,value){
    try {localStorage.setItem(key,JSON.stringify(value)); return true;} catch {return false;}
}
const defaults={active:0,ring:false,scopes:[[200,1200,0],[80,480,1],[150,750,0]],
    lenses:[[25,50,0],[32,50,0],[12.5,60,0],[6,68,0]]};
function loadKit(){
    const existing=stored(gearKey,null);
    try{
        const data=Equipment.validate(Equipment.backup(existing || defaults));
        if(data.telescopes.length!==3 || data.eyepieces.length!==4)throw Error();
        return Equipment.merge(defaults,data);
    }catch{
        return Equipment.merge(defaults,Equipment.backup(defaults));
    }
}
let kit=loadKit();
let gearDirty=false, adviceFor=null, syncReview=false;
function showGearPanel(id){
    for(const button of $('gearModes').children){
        const panel=$(button.getAttribute('aria-controls'));
        panel.hidden=panel.id!==id;
        button.setAttribute('aria-pressed',String(!panel.hidden));
    }
    window.scrollTo(0,0);
}
for(const button of $('gearModes').children){
    button.onclick=()=>showGearPanel(button.getAttribute('aria-controls'));
}
$('jumpLens').onclick=()=>{
    $('lens').focus({preventScroll:true});
    $('lens').scrollIntoView({block:'center'});
};
$('jumpScope').onclick=()=>{
    $('scope').focus({preventScroll:true});
    window.scrollTo(0,0);
};
let shownScope,shownLens,scopeEdited=false,lensEdited=false;
function barlowLabel(scope){
    return scope.barlowFactor>1?scope.barlowFactor+'× Barlow '+(scope.barlowInUse?'on':'off'):'No Barlow';
}
function renderAdvice(){
    const kind=target<0?0:catalog[target][2];
    const star=target>=0 && (kind===0 || kind===6);
    $('adviceTitle').textContent=target>=0?'Eyepieces for '+catalog[target][0]:'Compare eyepieces';
    $('returnAim').hidden=$('gearPlan').hidden=target<0;
    $('gearPlan').textContent=target>=0?'Back to '+catalog[target][0]:'Back to plan';
    $('goal').options[2].textContent=star?'Split a close pair':'Fine detail';
    if(adviceFor!==target){
        adviceFor=target;
        $('goal').value=[1,6].includes(kind)?'detail':[3,4,5].includes(kind)?'observe':'find';
        $('alternatives').open=false;
    }
    const goal=$('goal').value, choices=Equipment.compare(kit,goal);
    $('adviceWhy').textContent=goal==='find'?'Start with the widest usable field to locate and center the target.':
        goal==='observe'?'A 2 mm exit pupil is a starting point for balancing brightness and magnification.':
        star?'For a close pair, try more power in steady air. The catalog does not give the separation.':
        'Try a 1 mm exit pupil in steady air. Reduce power if the image softens.';
    const result=$('adviceResult'),others=$('otherLenses');
    result.replaceChildren();
    others.replaceChildren();
    $('draftHint').textContent='Unsaved changes in Setup';
    $('draftHint').hidden=!gearDirty;
    $('alternatives').hidden=gearDirty || choices.length<2;
    if(gearDirty){
        result.textContent='Save or discard your edits in Setup before comparing.';
        return;
    }
    if(!choices.length){
        result.textContent=kit.lenses.every(l=>l[3]===false)?'Include at least one eyepiece in suggestions.':
            'No combination within the limits. Check your scope and eyepiece values.';
        return;
    }
    for(const [rank,pick] of choices.entries()){
        const row=document.createElement('div'),label=document.createElement('strong'),metrics=document.createElement('small');
        const i=pick.index;
        const description=(kit.lensNames[i]?kit.lensNames[i]+' · ':'')+kit.lenses[i][0]+' mm'+
            (pick.multiplier===1?' · No Barlow':' + '+pick.multiplier+'× Barlow');
        label.textContent='EP '+(i+1)+' · '+description;
        metrics.textContent=pick.mag.toFixed(1)+'× · '+(pick.estimated?'~':'')+pick.angle.toFixed(2)+'° field · '+pick.pupil.toFixed(2)+' mm pupil';
        row.append(label,metrics);
        const scope=kit.scopes[kit.active];
        if(scope[2]===i && !!scope[4]===(pick.multiplier>1)){
            const used=document.createElement('small');
            used.textContent='Current setup';
            row.append(used);
        }else{
            const preview=addButton('Review setup','Review '+description,()=>{
                if(gearDirty || busy)return;
                showGearPanel('setup');
                showGear();
                $('lens').value=i;
                $('barlowInUse').checked=pick.multiplier>1;
                showLens();
                $('lens').dispatchEvent(new Event('input',{bubbles:true}));
                $('gearStatus').textContent='Review the eyepiece and Barlow before saving.';
                $('power').scrollIntoView({block:'center'});
            });
            preview.className='wide';
            row.append(preview);
        }
        (rank?others:result).append(row);
    }
}
$('goal').onchange=renderAdvice;
$('compareAim').onclick=()=>{
    go('gear');
    showGearPanel('advisor');
};

const number=id=>$(id).valueAsNumber;
function previewGear(){
    const a=number('aperture'), f=number('tube'), e=number('focal'), field=number('afov'), stop=number('stop');
    const factor=number('barlow');
    $('fitBarlow').hidden=!(factor>1);
    if(!(factor>1))$('barlowInUse').checked=false;
    const {mag,angle}=Equipment.view(a,f,[e,field,stop],$('barlowInUse').checked?factor:1);
    const ok=[...$('gearForm').querySelectorAll('input')].every(i=>i.validity.valid) &&
        (!$('ring').checked || (angle>=0.01 && angle<=30));
    $('power').textContent=ok?$('focal').value+' mm'+($('barlowInUse').checked?' + '+factor+'× Barlow':' · No Barlow')+'\n'+
        mag.toFixed(1)+'× · '+(stop?'':'~')+angle.toFixed(2)+'° field · '+(a/mag).toFixed(2)+' mm pupil':
        !$('barlow').validity.valid?'Use a Barlow from 1.1× to 5× in steps of 0.1, or leave it blank.':
        'Check the values. The field ring supports 0.01° to 30°.';
    $('sendGear').textContent=gearDirty?'Save and send setup':'Send selected setup';
    $('saveGear').disabled=$('sendGear').disabled=!ok;
    return ok;
}
function showLens(){
    const i=Number($('lens').value), [e,angle,stop]=kit.lenses[i];
    shownLens=i;
    lensEdited=false;
    $('lensName').value=kit.lensNames[i];
    $('includeLens').checked=kit.lenses[i][3]!==false;
    $('focal').value=e; $('afov').value=angle; $('stop').value=stop;
    previewGear();
}
function showGear(index=kit.active){
    function options(id,names,label){
        names.forEach((name,i)=>$(id).options[i].textContent=label+' '+(i+1)+(name?' · '+name:''));
    }
    options('scope',kit.scopeNames,'Scope');
    options('lens',kit.lensNames,'Eyepiece');
    shownScope=index;
    scopeEdited=false;
    $('scope').value=index;
    $('scopeName').value=kit.scopeNames[index];
    const [a,f,l]=kit.scopes[index];
    $('aperture').value=a; $('tube').value=f; $('lens').value=l;
    $('barlow').value=kit.scopes[index][3]??'';
    $('barlowInUse').checked=!!kit.scopes[index][4];
    $('ring').checked=kit.ring;
    showLens();
    const [aperture,tube,lens]=kit.scopes[kit.active];
    $('siteKit').textContent=stored(gearKey,null)?
        (kit.scopeNames[kit.active] || 'Scope '+(kit.active+1))+' · '+aperture+'/'+tube+' mm · '+kit.lenses[lens][0]+' mm eyepiece':
        'Telescope, Barlow and eyepieces';
    $('kitSummary').textContent=(stored(gearKey,null)?'Active · ':'Example · ')+(kit.scopeNames[kit.active] || 'Scope '+(kit.active+1))+
        ' · '+aperture+'/'+tube+' mm · '+kit.lenses[lens][0]+' mm eyepiece · '+
        barlowLabel(Equipment.backup(kit).telescopes[kit.active]);
    renderAdvice();
}
function keepEdits(id,index){
    $(id).value=index;
    $('gearStatus').textContent='Save or discard your edits before switching slots.';
    $('gearStatus').scrollIntoView({block:'center'});
}
$('scope').onchange=()=>{
    if(scopeEdited || lensEdited)return keepEdits('scope',shownScope);
    showGear(Number($('scope').value));
    $('gearStatus').textContent='Save to remember this scope.';
};
$('lens').onchange=()=>{
    if(lensEdited)return keepEdits('lens',shownLens);
    showLens();
    $('gearStatus').textContent='Save to remember this eyepiece.';
};
$('gearForm').oninput=event=>{
    const id=event.target.id;
    if(['lensName','focal','afov','stop','includeLens'].includes(id))lensEdited=true;
    else if(id!=='scope')scopeEdited=true;
    gearDirty=true;
    renderAdvice();
    resetSync();
    $('discardGear').hidden=false;
    clearGearReview();
    previewGear();
    $('gearStatus').textContent=$('backupStatus').textContent='';
};
$('discardGear').onclick=()=>{
    gearDirty=false;
    $('discardGear').hidden=true;
    $('gearStatus').textContent=$('backupStatus').textContent='';
    showGear();
    clearGearReview();
};
function saveGear(){
    if(!previewGear())return false;
    const index=Number($('scope').value),lens=Number($('lens').value);
    const draft=Equipment.backup(kit);
    draft.telescopes[index]={slot:index+1,name:$('scopeName').value,apertureMm:number('aperture'),
        focalLengthMm:number('tube'),eyepieceSlot:lens+1,
        barlowFactor:number('barlow') || 1,barlowInUse:$('barlowInUse').checked};
    draft.eyepieces[lens]={slot:lens+1,name:$('lensName').value,focalLengthMm:number('focal'),
        apparentFieldDeg:number('afov'),fieldStopMm:number('stop'),includeInSuggestions:$('includeLens').checked};
    draft.activeScope=index+1;
    draft.fieldRing=$('ring').checked;
    try{kit=Equipment.merge(kit,draft);}
    catch(error){$('gearStatus').textContent=error.message;return false;}
    gearDirty=false;
    $('discardGear').hidden=true;
    clearGearReview();
    $('gearStatus').textContent=remember(gearKey,kit)?'Saved on this phone.':'Storage unavailable. Kept in this tab only.';
    showGear();
    return true;
}
function gearPacket(id){
    const barlow=GearSync.barlowByte(kit.scopes[kit.active]);
    const excluded=kit.lenses[kit.scopes[kit.active][2]][3]===false;
    const data=new DataView(new ArrayBuffer(barlow || excluded?20:18));
    if(barlow || excluded){
        data.setUint8(18,barlow);
        data.setUint8(19,Number(excluded));
    }
    data.setUint8(0,2);
    data.setUint8(1,kit.ring?1:0);
    data.setUint32(2,id,true);
    const [a,f,l]=kit.scopes[kit.active], [e,field,stop]=kit.lenses[l];
    data.setUint8(6,kit.active); data.setUint8(7,l);
    [a,f,e*10,field,stop*10].forEach((value,i)=>data.setUint16(8+i*2,Math.round(value),true));
    return data;
}
$('saveGear').onclick=()=>{
    saveGear();
    if($('gearStatus').getBoundingClientRect().bottom>window.innerHeight-80) {
        $('draftHint').textContent=$('gearStatus').textContent;
        $('draftHint').hidden=false;
        $('draftHint').scrollIntoView({block:'nearest'});
    }
};
document.querySelector('#gear [data-go=lists]').onclick=()=>{if(saveGear()) go('lists');};
$('sendGear').onclick=()=>{if(saveGear()) sendRequest(gearPacket,'gearStatus');};
function resetSync(){
    $('syncConfirm').hidden=true;
    $('syncSlots').replaceChildren();
    $('syncStatus').textContent=bluetooth?'':help;
}
function canSync(){
    if(gearDirty || $('gearJSON').value.trim()){
        $('syncStatus').textContent=gearDirty?'Save or discard your edits in Setup first.':'Finish or clear the pending import in Files & AI first.';
        return false;
    }
    return !busy && bluetooth;
}
$('syncControls').disabled=!bluetooth;
resetSync();
$('readAll').onclick=()=>{
    resetSync();
    if(canSync())sendRequest(()=>null,'syncStatus');
};
$('writeAll').onclick=()=>{
    resetSync();
    if(!canSync())return;
    if(!stored(gearKey,null)){
        $('syncStatus').textContent='These are example slots. Set up and save your equipment first.';
        return;
    }
    const doc=Equipment.backup(kit);
    const line=(label,detail)=>{
        const row=document.createElement('div'),desc=document.createElement('small');
        desc.textContent=detail;
        row.append(label,desc);
        $('syncSlots').append(row);
    };
    for(const s of doc.telescopes)line('Scope '+s.slot+(s.name?' · '+s.name:''),
        s.apertureMm+'/'+s.focalLengthMm+' mm · Eyepiece '+s.eyepieceSlot+' · '+barlowLabel(s));
    for(const e of doc.eyepieces)line('Eyepiece '+e.slot+(e.name?' · '+e.name:''),
        e.focalLengthMm+' mm · '+e.apparentFieldDeg+'° · '+(e.fieldStopMm?e.fieldStopMm+' mm stop':'Stop unknown')+(e.includeInSuggestions===false?' · Skip in suggestions':''));
    line('Active scope '+doc.activeScope,'Field ring '+(doc.fieldRing?'on':'off'));
    $('syncConfirm').hidden=false;
    $('syncConfirm').scrollIntoView({block:'start'});
};
$('cancelSync').onclick=resetSync;
$('confirmSync').onclick=()=>{
    if($('syncConfirm').hidden || !canSync())return;
    resetSync();
    try{
        const bytes=GearSync.encode(kit);
        sendRequest(()=>bytes,'syncStatus');
    }
    catch(error){$('syncStatus').textContent=error.message;}
};
$('light').value=stored(gearKey+':light','mixed');
if(!$('light').value) $('light').value='mixed';
$('light').onchange=()=>{remember(gearKey+':light',$('light').value);renderPicks();};
showGear();

function customPosition(){
    const name=$('customName').value.trim(), ra=number('ra'), dec=number('dec');
    const ok=/^[ -~]{1,20}$/.test(name) && $('ra').validity.valid && $('dec').validity.valid;
    const pos=ok?horizontal(Date.now())(0,['','',0,0,ra,dec]):null;
    $('customPosition').textContent=!ok?'Enter a name and both coordinates to 0.001° or coarser.':
        pos?'Altitude '+pos.alt.toFixed(1)+'° · Azimuth '+((pos.az/rad+360)%360).toFixed(1)+'°':'Set a site for altitude and azimuth.';
    $('sendCustom').disabled=!ok;
    return ok;
}
function customPacket(id){
    const name=new TextEncoder().encode($('customName').value.trim());
    const data=new DataView(new ArrayBuffer(14+name.length));
    data.setUint8(0,3); data.setUint32(2,id,true);
    data.setUint32(6,Math.round(number('ra')*1000),true);
    data.setUint32(10,Math.round((number('dec')+90)*1000),true);
    new Uint8Array(data.buffer,14).set(name);
    return data;
}
$('customForm').oninput=()=>{customPosition();$('customStatus').textContent='';};
$('sendCustom').onclick=()=>{if(customPosition()) sendRequest(customPacket,'customStatus');};
if(!bluetooth){
    $('sendGearNote').hidden=$('sendGear').hidden=$('sendCustom').hidden=true;
    $('gearStatus').textContent=$('customStatus').textContent=help;
}

const historyData=stored(logKey,[]);
const journal=Array.isArray(historyData)?historyData.filter(e=>e && typeof e.name==='string' &&
    typeof e.note==='string' && typeof e.utc==='string'):[];
function renderLog(){
    $('planned').replaceChildren(...Array.from(saved,i=>new Option(catalog[i][0])));
    if(!$('logName').value && target>=0) $('logName').value=catalog[target][0];
    $('exportLog').disabled=!journal.length;
    $('history').replaceChildren();
    for(const entry of journal){
        const row=document.createElement('article');
        const title=document.createElement('h2'), stamp=document.createElement('small'), note=document.createElement('p');
        title.textContent=entry.name;
        stamp.textContent=entry.utc.slice(0,16).replace('T',' ')+' UTC · '+entry.setup;
        note.textContent=entry.note;
        row.append(title,stamp,note,addButton('Delete','Delete '+entry.name,()=>{
            confirmChange(row,'Delete this observation?','Delete',()=>{
                if(!journal.includes(entry)) return;
                const next=journal.filter(e=>e!==entry);
                if(!remember(logKey,next)) { $('logStatus').textContent='Storage unavailable. Nothing deleted.';return; }
                journal.splice(journal.indexOf(entry),1);
                renderLog();
            });
        }));
        $('history').append(row);
    }
}
$('record').onclick=()=>{
    const name=$('logName').value.trim();
    if(!name){$('logStatus').textContent='Enter an object name.';return;}
    const [a,f,l]=kit.scopes[kit.active];
    const entry={name,utc:new Date(Date.now()).toISOString(),note:$('note').value.trim(),
        setup:a+'/'+f+' mm · '+kit.lenses[l][0]+' mm'+(kit.scopes[kit.active][4]?' + '+kit.scopes[kit.active][3]+'× Barlow':'')};
    journal.unshift(entry);
    if(!remember(logKey,journal)){
        journal.shift(); $('logStatus').textContent='Could not save. Your note is still in the editor.';return;
    }
    $('note').value='';$('logName').value='';
    $('logStatus').textContent='Observation saved.';
    renderLog();
};
function downloadJSON(name,data){
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
    const a=document.createElement('a');
    a.href=url; a.download=name; a.click();
    setTimeout(()=>URL.revokeObjectURL(url),5000);
}
$('exportLog').onclick=()=>downloadJSON('sky-dot-log.json',journal);

// The only outgoing AI action is copying a prompt at the observer's request.
function renderAssist(){
    const scope=kit.scopes[kit.active],light=$('light').value;
    const start=session?.start??previewTime(),duration=session?.duration??0,floor=session?.floor??20;
    const picks=site?planner.candidates({site,start,duration,floor,aperture:scope[0],light}):[];
    $('aiSite').hidden=!!site;
    $('copyStatus').textContent='';
    $('aiSummary').textContent=site?
        picks.length+' candidates · '+localStamp(start)+' local · '+scope[0]+' mm. The prompt includes equipment and estimated visibility. No GPS coordinates or log entries.':
        'Set a site for altitude estimates, or ask for help with a general list. No coordinates or notes are copied.';
    $('prompt').value=[
        'Help me plan a visual telescope session in Sky Dot. Goal: '+$('interest').value+'.',
        'Scope: '+scope[0]+' mm aperture, '+scope[1]+' mm focal length, '+kit.lenses[scope[2]][0]+' mm eyepiece. '+barlowLabel(Equipment.backup(kit).telescopes[kit.active])+'. Sky: '+$('light').selectedOptions[0].text+'.',
        'Return just an ordered list of up to 8 distinct catalog names, one per line. No numbering, markdown, coordinates or explanations.',
        site?'Choose only from these candidates, with short hops and earlier setting targets first. Altitude cutoff '+floor+' degrees. '+(duration?'Times are first and last qualifying minutes from the start of a '+duration+' hour session.':'This is a single snapshot.')+' Assume I will check darkness and local conditions.':
            'Use Messier IDs or named bright stars. I will check visibility locally.',
        ...picks.map(p=>[p.name,p.type,'mag '+p.mag,'high '+p.peak+' deg',duration?'minutes '+p.firstMinute+' to '+p.lastMinute:''].filter(Boolean).join(' | '))
    ].join('\n');
    $('copyPrompt').disabled=!!site && !picks.length;
    if($('copyPrompt').disabled)$('copyStatus').textContent='No matches. Try another observing time or a lower altitude limit.';
}
$('interest').onchange=renderAssist;
$('copyPrompt').onclick=async()=>{
    try{
        await navigator.clipboard.writeText($('prompt').value);
        $('copyStatus').textContent='Copied. Paste into your chat, then bring the list back here.';
    }catch{
        $('promptPanel').open=true;
        $('prompt').select();
        $('copyStatus').textContent='Select and copy the prompt above.';
    }
};
let reviewed=null;
function resetReview(){
    reviewed=null;
    $('acceptPlan').hidden=true;
    $('importStatus').textContent='';
    $('reviewTargets').replaceChildren();
    $('replacePrompt').replaceChildren();
}
$('incoming').oninput=resetReview;
function reviewAI(){
    resetReview();
    try{
        const text=$('incoming').value.trim();
        if(text.length>2048)throw Error('Plan too long. Use up to 32 names.');
        const input=text.startsWith('[')?JSON.parse(text):text.split(/[,;\n]+/).map(x=>x.trim().replace(/^(?:[-*•]|\d+[.)])\s+/,'')).filter(Boolean);
        reviewed=planner.resolve(input);
    }catch(error){
        $('importStatus').textContent=error instanceof SyntaxError?'Check the list format or use one name per line.':error.message;
        return;
    }
    const at=horizontal(session?.start??previewTime());
    for(const id of reviewed){
        const li=document.createElement('li'),note=document.createElement('small');
        const pos=at(id);
        note.textContent=types[catalog[id][2]]+(pos?' · '+Math.round(pos.alt)+'° '+(session?'at start':'in preview'):site?' · Check on Kode Dot':'')+
            (saved.has(id)?' · In plan':'');
        li.append(catalog[id][0],note);
        $('reviewTargets').append(li);
    }
    const count=new Set([...saved,...reviewed]).size;
    $('acceptPlan').hidden=false;
    $('appendPlan').disabled=count>32 || count===saved.size;
    $('appendPlan').textContent=saved.size?'Add '+(count-saved.size)+' new targets':'Use this plan';
    $('replacePlan').hidden=!saved.size;
    $('importStatus').textContent=count>32?'Adding these would exceed 32 targets. Shorten the list or replace the draft.':
        reviewed.length+' matched. Check the order. Your Kode Dot stays unchanged until you send.';
}
$('checkPlan').onclick=()=>{
    const text=unwrapJSON($('incoming').value);
    if(text.startsWith('{') && /"(telescopes|eyepieces)"\s*:/.test(text)){
        resetReview();
        if($('gearJSON').value.trim() && $('gearJSON').value.trim()!==text){
            $('importStatus').textContent='Equipment detected. Finish the current import in Gear → Files & AI first.';
            $('importStatus').scrollIntoView({block:'center'});
            return;
        }
        go('gear');
        showGearPanel('gearTools');
        $('gearJSON').value=text;
        reviewGear();
        return;
    }
    reviewAI();
    $('importStatus').scrollIntoView({block:'center'});
};
function useReview(replace){
    if(!reviewed || busy)return;
    const ids=replace?reviewed:[...new Set([...saved,...reviewed])];
    if(ids.length>32)return;
    resetReview();
    $('incoming').value='';
    openPlan(ids,session);
}
$('appendPlan').onclick=()=>useReview(false);
$('replacePlan').onclick=()=>confirmChange($('replacePrompt'),'Replace the current draft and clear Aim? Saved lists will stay on this phone.','Replace',()=>useReview(true));
// A shared link can open a review only. Never apply changes or contact a Kode Dot from a URL.
function openSharedPlan(){
    if(!location.hash.startsWith('#plan='))return;
    const raw=location.hash.slice(6);
    history.replaceState(null,'',location.pathname+location.search);
    go('assist');
    $('aiSetup').hidden=true;
    try{
        if(raw.length>6144)throw Error();
        const plan=JSON.parse(decodeURIComponent(raw));
        const ids=planner.resolve(plan);
        $('incoming').value=ids.map(i=>catalog[i][0]).join('\n');
        reviewAI();
    }catch{
        $('importStatus').textContent='Invalid plan link. Paste up to 32 catalog names below.';
    }
    $('incoming').scrollIntoView({block:'center'});
}
window.addEventListener('hashchange',openSharedPlan);
openSharedPlan();

// A backup contains only optics and their phone labels. File, paste and MCP
// links share the same review path and never invoke Bluetooth.
const maxGearLength=16384;
function unwrapJSON(value){
    const text=value.trim();
    const block=text.match(/^```(?:json)?\s*\n([\s\S]*?)\n\s*```$/i);
    return block?block[1].trim():text;
}
let gearReview=null, readGeneration=0;
function clearGearReview(message=''){
    ++readGeneration;
    gearReview=null;
    $('gearReview').hidden=true;
    $('gearChanges').replaceChildren();
    $('gearResult').textContent=message;
}
function gearDiff(before,after){
    const changes=[];
    const row=(label,oldValue,newValue)=>{
        if(oldValue===newValue)return;
        changes.push({label,oldValue,newValue});
    };
    const scope=s=>[s.name,s.apertureMm+'/'+s.focalLengthMm+' mm','Eyepiece '+s.eyepieceSlot,barlowLabel(s)].filter(Boolean).join(' · ');
    const lens=e=>[e.name,e.focalLengthMm+' mm',e.apparentFieldDeg+'°',e.fieldStopMm?e.fieldStopMm+' mm stop':'Stop unknown',e.includeInSuggestions===false?'Skip in suggestions':''].filter(Boolean).join(' · ');
    after.telescopes.forEach((s,i)=>row('Scope '+s.slot,scope(before.telescopes[i]),scope(s)));
    after.eyepieces.forEach((e,i)=>{
        const scopes=after.telescopes.filter(s=>s.eyepieceSlot===e.slot).map(s=>s.slot);
        row('Eyepiece '+e.slot+(scopes.length?' · used by '+(scopes.length>1?'scopes ':'scope ')+scopes.join(', '):''),
            lens(before.eyepieces[i]),lens(e));
    });
    row('Active telescope','Scope '+before.activeScope,'Scope '+after.activeScope);
    row('Field ring',before.fieldRing?'On':'Off',after.fieldRing?'On':'Off');
    return changes;
}
function reviewGear(fromDevice=false){
    clearGearReview();
    try{
        if(gearDirty)throw Error('Save your edits in Setup or discard them before reviewing. Your import will stay here.');
        const raw=$('gearJSON').value.trim();
        if(!raw)throw Error('Paste equipment JSON or choose a backup file first.');
        if(raw.length>maxGearLength)throw Error('Use an equipment file up to 16 KB.');
        const parsed=JSON.parse(unwrapJSON(raw));
        const next=Equipment.merge(kit,parsed);
        const changes=gearDiff(Equipment.backup(kit),Equipment.backup(next));
        if(!changes.length){
            if(fromDevice===true && !stored(gearKey,null)){
                gearReview=next;
                $('gearReview').hidden=false;
                $('gearResult').textContent='This matches the examples. Save all seven slots on this phone?';
            }else $('gearResult').textContent='This matches the equipment shown on this phone.';
            return;
        }
        for(const {label,oldValue,newValue} of changes){
            const item=document.createElement('div'),title=document.createElement('strong'),was=document.createElement('small');
            title.textContent=label;
            was.textContent='Was '+oldValue;
            item.append(title,was,document.createTextNode('Now '+newValue));
            $('gearChanges').append(item);
        }
        gearReview=next;
        $('gearReview').hidden=false;
        const kept=parsed.telescopes.filter(s=>s.eyepieceSlot===undefined).map(s=>s.slot);
        $('gearResult').textContent='Review '+changes.length+(changes.length===1?' change':' changes')+' before saving.'+
            (kept.length?' Keeping current eyepiece assignments for '+(kept.length===1?'scope ':'scopes ')+kept.join(', ')+'.':'');
    }catch(error){
        clearGearReview(error instanceof SyntaxError?'Paste just the JSON object or choose a Sky Dot equipment backup.':error.message);
    }finally{
        $('gearResult').scrollIntoView({block:'start'});
    }
}
$('gearJSON').oninput=()=>{syncReview=false;clearGearReview();$('gearFile').value='';};
$('reviewGear').onclick=()=>reviewGear();
$('gearFile').onchange=async()=>{
    const file=$('gearFile').files[0];
    if(!file)return;
    syncReview=false;
    $('gearJSON').value='';
    clearGearReview();
    const generation=readGeneration;
    if(file.size>maxGearLength){clearGearReview('Use an equipment file up to 16 KB.');return;}
    try{
        const text=await file.text();
        if(generation!==readGeneration)return;
        $('gearJSON').value=text;
        reviewGear();
    }catch{if(generation===readGeneration)clearGearReview('Could not read the file. Try pasting the JSON.');}
};
function finishGear(message){
    clearGearReview(message);
    $('gearJSON').value=$('gearFile').value=$('backupStatus').textContent='';
    if(syncReview){
        syncReview=false;
        showGearPanel('syncPanel');
        $('syncStatus').textContent=message;
    }else $('gearResult').scrollIntoView({block:'center'});
}
$('cancelGear').onclick=()=>finishGear('Cancelled. Equipment unchanged.');
$('applyGear').onclick=()=>{
    if(!gearReview || busy || gearDirty)return;
    if(!remember(gearKey,gearReview)){
        $('gearResult').textContent='Storage unavailable. Nothing changed. Keep your backup and try again.';
        return;
    }
    kit=gearReview;
    resetSync();
    showGear();
    $('gearStatus').textContent='';
    finishGear('Equipment saved on this phone.');
};
window.addEventListener('storage',event=>{
    if(event.key!==gearKey && event.key!==null)return;
    resetSync();
    if(gearDirty){clearGearReview('Equipment changed in another tab. Check your edits before saving.');return;}
    kit=loadKit();
    showGear();
    clearGearReview('Equipment changed in another tab. Review again before saving.');
});
$('gearPrompt').value=[
    'Help me set up my real telescope equipment in Sky Dot. Ask which numbered slots to update and ask for missing specifications. Never invent product details. Use 0 for an unknown field stop.',
    'Return only a JSON object with version 1 and both arrays. Include only the slots I want to change. Omit activeScope and fieldRing to preserve them. Omit name to keep a label. Use [] for an unchanged group.',
    'Scope slots 1–3. Aperture 20–1000 mm and focal length 100–9999 mm in whole numbers. Eyepiece slots 1–4 are shared. Focal length 1–80 mm and field stop 0–60 mm to one decimal. Apparent field 20–120 whole degrees. Names up to 40 characters.',
    'Omit eyepieceSlot to keep a telescope’s current eyepiece. Omit barlowInUse to keep its fitted state. A barlowFactor alone specifies an available Barlow.',
    'For each eyepiece, set includeInSuggestions to false for unused slots or true to compare it.',
    'Each telescope can include barlowFactor (1 for none, otherwise 1.1 to 5 in tenths) and barlowInUse (boolean). Enter the focal length without that Barlow.',
    'Example format only. Replace these examples with my specifications.',
    '{"version":1,"activeScope":1,"fieldRing":false,"telescopes":[{"slot":1,"name":"Travel scope","apertureMm":80,"focalLengthMm":480,"eyepieceSlot":2}],"eyepieces":[{"slot":2,"name":"Wide","focalLengthMm":24,"apparentFieldDeg":68,"fieldStopMm":0}]}',
    'Schema '+Equipment.schema.$id
].join('\n');
async function copyEquipment(text,status,fallback){
    try{
        await navigator.clipboard.writeText(text);
        status.textContent='Copied. Paste into your chosen app.';
    }catch{status.textContent=fallback;}
}
$('copyGearPrompt').onclick=()=>copyEquipment($('gearPrompt').value,$('gearCopyStatus'),'Select the prompt above and copy it manually.');
function exportGear(copy){
    if(gearDirty){$('backupStatus').textContent='Save your edits in Setup before exporting.';return;}
    const doc=Equipment.backup(kit);
    if(copy)copyEquipment(JSON.stringify(doc,null,2),$('backupStatus'),'Clipboard unavailable. Download JSON instead.');
    else{
        downloadJSON('sky-dot-equipment.json',doc);
        $('backupStatus').textContent='Equipment backup prepared.';
    }
}
$('copyGear').onclick=()=>exportGear(true);
$('backupGear').onclick=()=>exportGear(false);
function openSharedEquipment(){
    if(!location.hash.startsWith('#equipment='))return;
    const raw=location.hash.slice('#equipment='.length);
    history.replaceState(null,'',location.pathname+'?files=1');
    go('gear');
    showGearPanel('gearTools');
    if($('gearJSON').value.trim()){
        clearGearReview('An import is already open. Finish or clear it before reopening the link.');
        return;
    }
    try{
        if(raw.length>maxGearLength)throw Error();
        $('gearJSON').value=decodeURIComponent(raw);
        reviewGear();
    }catch{clearGearReview('Invalid equipment link. Try a JSON backup.');}
}
window.addEventListener('hashchange',openSharedEquipment);
const route=new URLSearchParams(location.search);
const openFiles=route.get('files')==='1' || route.get('review')==='gear';
if(view==='site' && (openFiles || route.get('gear')==='1' || route.get('sync')==='1')){
    go('gear');
    if(route.get('sync')==='1')showGearPanel('syncPanel');
    else if(openFiles)showGearPanel('gearTools');
}
openSharedEquipment();
