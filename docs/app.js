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
let siteName='', site=null, target=-1, view='site', limit=16, busy=false;
const bluetooth=window.isSecureContext && typeof navigator.bluetooth?.requestDevice==='function';
const help=!window.isSecureContext?'Open the HTTPS version for GPS and Bluetooth. You can still paste coordinates and plan here.':
    !bluetooth?'For Bluetooth, use Chrome on Android. Wi-Fi sync needs Sky Dot .22 or later.':
    'Pair in KodeOS first. Open Menu → Sync on the Kode Dot and leave it open to review the transfer.';
$('instructions').textContent='Open Sky Dot → Menu → Sync. After sending, choose Apply on the Dot.';
$('locate').disabled=!window.isSecureContext || !navigator.geolocation;
if ($('locate').disabled) $('gps').textContent=window.isSecureContext?'Location unavailable. Paste coordinates below.':help;
function clock() {
    const stamp=new Date(Date.now()).toISOString();
    $('clock').textContent=localClock(Date.now())+' local';
    $('checkUTC').textContent='UTC now · '+stamp.slice(0,16).replace('T',' ');
    $('homeUTC').textContent=stamp.slice(0,16).replace('T',' ');
    $('manualClock').textContent=$('checkUTC').textContent;
}
// A confirmed install changes the suggested action, never the connection state.
const installedKey='sky-dot:installed:'+new URL('./',location.href).pathname;
// Store only the reminder. The Dot remains the source of the session log.
const returnKey='sky-dot:plan-sent:'+new URL('./',location.href).pathname;
let awaitingLog=false;
try{awaitingLog=localStorage.getItem(returnKey)==='yes';}catch{}
function remindImport(on){
    awaitingLog=on;
    try{if(on)localStorage.setItem(returnKey,'yes');else localStorage.removeItem(returnKey);}catch{}
    $('returnLog').hidden=!on;
    if(view==='home')renderHome();
}
let hasApp=false;
try{hasApp=localStorage.getItem(installedKey)==='yes';}catch{}
function rememberInstall(){
    hasApp=true;
    try{localStorage.setItem(installedKey,'yes');}catch{}
    if(view==='home')renderHome();
}
function renderHome(){
    const next=$('homeNext');
    resumeShortcut($('homeResume'),!awaitingLog && !!site);
    const count=saved.size+' object'+(saved.size===1?'':'s');
    const returning=hasApp || !!site || !!saved.size;
    $('homeTitle').textContent=returning?'Plan your night':'Sky Dot';
    next.dataset.go=!site?'site':'plan';
    next.textContent=!returning?'Plan a session':!site?'Choose site':!saved.size?'Start a new plan':'Review plan';
    const connectFirst=!awaitingLog && hasApp && !dotLink.connected && !site && !saved.size;
    $('homeConnect').hidden=!connectFirst;
    $('installDot').hidden=returning;
    $('homeConnect').classList.toggle('primary',connectFirst);
    next.classList.toggle('primary',!connectFirst && !awaitingLog);
    $('resumeLog').hidden=!awaitingLog;
    $('installDot').textContent='Install on Kode Dot';
    if(awaitingLog){
        $('homeTitle').textContent='Back from observing?';
        $('homeHint').textContent='Choose Share log on the Dot while Sky Dot is still open.';
        next.textContent='Plan another session';
        return;
    }
    $('homeHint').textContent=connectFirst?'Sync equipment, plans and observations with your Kode Dot.':
        !returning?'Choose a site and targets now. Install Sky Dot before you send your plan.':
        !site?'Choose a site to see what’s above the horizon.':saved.size?count+' in your plan.':$('position').textContent;
}
// Only the loopback preview may offer the unpublished test file. Verify
// the exact bytes before presenting a download and never cache the image.
let localImage;
async function prepareDownload(){
    if(!['127.0.0.1','localhost','[::1]'].includes(location.hostname))return;
    if(localImage)return;
    const status=$('buildStatus');
    status.textContent='Checking the local test build…';
    try{
        const response=await fetch('./local-build/skyhopper-24.bin',{cache:'no-store',redirect:'error'});
        if(!response.ok)throw Error();
        const bytes=await response.arrayBuffer();
        const hash=await crypto.subtle.digest('SHA-256',bytes);
        const hex=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
        if(hex!=='7df19efe0a0948dc663519c6a773b122adf3b78155fcd19aaa02f959de961350')throw Error();
        localImage=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));
        $('downloadDot').href=localImage;
        $('downloadDot').hidden=false;
        status.textContent='Local test build 00.00.24 · 3.36 MB. Send plans and import observations over Wi-Fi or Bluetooth. For a single telescope and eyepiece, use Bluetooth or enter them in Optics. Wi-Fi for a single setup requires .26 or later.';
    }catch{
        status.textContent='The local test file is missing or could not be verified. Use the original skyhopper.bin if you already have it.';
    }
}
function renderInstall(){
    $('backToTransfer').hidden=!saved.size;
    $('installedDot').hidden=!!saved.size;
    const listing=document.querySelector('meta[name="kode-listing"]').content.trim();
    $('storeInstall').hidden=!listing;
    $('testInstall').hidden=!!listing;
    if(listing)$('openStore').href=listing;
    else prepareDownload();
}
const uuid=n=>'814d229'+n+'-7ba8-41cd-a145-5b2fb35ff550';
const dotLink=makeDotLink(uuid,renderLink);
function renderLink(){
    const connected=dotLink.connected, selected=dotLink.device;
    const label=connected?'Connected':selected?'Reconnect':'Connect';
    $('connectLabel').textContent=$('deviceLabel').textContent=dotLink.pending?'Connecting…':label;
    $('linkStatus').classList.toggle('connected',connected);
    $('linkStatus').title=!bluetooth?'Connection options and manual setup':connected?'Manage Kode Dot connection':'Connect your Kode Dot';
    $('sessionLink').hidden=!bluetooth;
    $('startLink').hidden=connected;
    $('startLink').textContent=dotLink.pending?'Connecting…':selected?'Reconnect Bluetooth':'Connect Bluetooth';
    $('endLink').hidden=!selected;
    $('endLink').textContent=connected?'Disconnect':'Clear selection';
    $('dotTitle').textContent=connected?'Kode Dot connected':'Sync with Kode Dot';
    $('homeBluetooth').textContent=!bluetooth?'':connected?
        'Bluetooth connected. Reopen Sync before each transfer.':
        selected?'Bluetooth disconnected. Reconnect when your Dot is in range.':
        'Pair trusted devices only. Bluetooth pairing grants console access.';
    $('homeSiteSend').hidden=!bluetooth;
    for(const button of $('homeDot').querySelectorAll('button'))button.disabled=dotLink.pending;
    if(selected && !connected && !dotLink.pending)$('linkMessage').textContent='';
    if(view==='home')renderHome();
    if(view==='site')updateSiteActions();
    $('homeSiteSend').textContent=site?'Site & time':'Set site & time';
}
$('startLink').onclick=async()=>{
    if(busy || dotLink.pending)return;
    $('linkMessage').textContent='';
    try{
        await dotLink.connect();
        if(dotLink.connected){
            rememberInstall();
            pairingSteps(false);
        }
    }catch(error){
        $('linkMessage').textContent=error.name==='NotFoundError'?'No device selected.':
            'Could not connect. Check Bluetooth, pairing and the Sync screen on your Dot.';
    }
};
$('endLink').onclick=()=>{
    dotLink.forget();
    $('linkMessage').textContent='';
};
$('copyURL').onclick=async()=>{
    try{
        await navigator.clipboard.writeText($('publicURL').href);
        $('copyURLStatus').textContent='Link copied.';
    }catch{$('copyURLStatus').textContent='Select the link above to copy it.';}
};
function openConnectionGuide(expand){
    if(busy)return;
    renderLink();
    $('copyURLStatus').textContent='';
    $('linkMessage').textContent='';
    $('planSyncHint').textContent=saved.size?'Send '+saved.size+(saved.size===1?' target':' targets'):'Build a plan to send';
    $('manualSite').hidden=bluetooth || !!site;
    $('manualDone').hidden=bluetooth || !site;
    $('homeManual').hidden=bluetooth || !site;
    if(!bluetooth && site){
        $('homeLat').textContent=(site[0]/100).toFixed(2)+'°';
        $('homeLon').textContent=(site[1]/100).toFixed(2)+'°';
        clock();
    }
    $('homeTransferHint').textContent=!bluetooth && site?
        'Check these values on the Dot in Menu → Site & time.':'';
    pairingSteps(expand && !dotLink.connected);
    $('homeDot').showModal();
    findNearby(true);
    $('homeDot').scrollTop=0;
}
function pairingSteps(show){
    $('homePair').hidden=!show;
    $('pairSteps').hidden=show || !bluetooth || dotLink.connected;
}
$('pairSteps').onclick=()=>{
    pairingSteps(true);
    $('homePair').scrollIntoView({block:'nearest'});
};
$('closeDot').onclick=()=>$('homeDot').close();
if(!bluetooth){
    $('installedDot').removeAttribute('aria-haspopup');
    $('installedDot').textContent='Continue to site setup';
}
for(const el of document.querySelectorAll('[data-pairing]')){
    el.onclick=()=>{
        if(el.id==='installedDot'){
            rememberInstall();
            if(!bluetooth){
                siteTask='manualSite';
                go('site');
                if(site)$('manualSetup').scrollIntoView({block:'nearest'});
                return;
            }
            go('home');
        }
        openConnectionGuide(!['homeConnect','linkStatus'].includes(el.id) && bluetooth);
    };
}
let siteTask='site',locationBlocked=false;
function updateSiteActions(){
    const sending=siteTask==='homeSiteSend';
    const manual=siteTask==='manualSite';
    const done=!$('firstHop').hidden;
    const named=!!$('placeName').value.trim();
    const entered=!!$('pair').value.trim();
    $('activeSite').hidden=!site;
    $('sitePersistence').textContent=siteName?'Saved site in use':'Current site · This tab only';
    $('continuePlan').hidden=!['homeNext','aiSite'].includes(siteTask) || !site || named;
    $('continuePlan').dataset.go=siteTask==='aiSite'?'assist':'plan';
    $('continuePlan').textContent=siteTask==='aiSite'?'Continue with AI':saved.size?'Review plan':'Start a new plan';
    const choose=!site && !entered;
    const canLocate=!$('locate').disabled && !locationBlocked;
    $('locate').classList.toggle('primary',choose && canLocate);
    $('openMap').classList.toggle('primary',choose && !canLocate);
    $('set').hidden=!!site || !$('cityResults').hidden;
    $('savePlace').hidden=!$('cityResults').hidden;
    $('set').disabled=busy || !!site || !entered;
    $('set').classList.toggle('primary',!site && entered && !named);
    $('storePlace').classList.toggle('primary',entered && (named || !!site && !siteName) && !(sending && site));
    $('siteIntent').hidden=!!site || !(sending || manual);
    $('siteIntent').textContent=sending?'Choose the site to send to your Dot.':'Choose a site to get coordinates for your Dot.';
    $('siteTransfer').hidden=!sending || !site || !bluetooth;
    $('sendSite').classList.toggle('primary',!done);
    $('sendSite').textContent=done?'Send again and reset alignment':'Send site and time';
    $('siteWarning').hidden=done;
    $('manualSetup').hidden=!manual || !site || done;
    if(!$('manualSetup').hidden){
        clock();
        $('manualCoordinates').textContent=siteCoordinates();
        $('manualPlan').textContent=saved.size?'Review plan':'Start a new plan';
    }
    $('siteNextSteps').hidden=!sending && !manual;
    showSky();
}
function currentSky(){
    return {...(site && places.details().sky || {value:20,from:'assumed'})};
}
// A map estimate never replaces a value the observer chose.
function setSky(value,from){
    if(!site || !isSky({value,from}) || (from==='map' && currentSky().from==='user'))return;
    // A typed meter reading keeps two decimals. The map is not that precise.
    const step=from==='user'?100:10;
    if(!places.setDetails({sky:{value:Math.round(value*step)/step,from}}))return;
    showSky();
    if(view==='assist')renderAssist();
    return true;
}
function skyText(){
    const {value,from}=currentSky();
    return skyLabel(value)+({map:', estimated',assumed:', assumed'}[from] || '');
}
// The observer's own class, or an estimate from a known brightness.
function bortleText(){
    const own=places.details().bortle,{value,from}=currentSky();
    return own?'Bortle '+own:from==='assumed'?'':'about Bortle '+bortleFor(value);
}
// "estimated" belongs to the brightness, and to a class worked out from it, not to the observer's own.
function skyLine(){
    const {value,from}=currentSky(),parts=['Sky '+value.toFixed(1),bortleText()];
    parts.splice(places.details().bortle?1:2,0,{map:'estimated',assumed:'assumed'}[from]);
    return parts.filter(Boolean).join(', ');
}
function showSky(){
    $('skyValue').textContent=site?[skyText(),bortleText()].filter(Boolean).join(', '):'';
    $('skyEstimate').textContent=site && site===unestimated && currentSky().from==='assumed'?noEstimate:'';
    if(view==='plan')renderPlan();
    // Suggestions load after this script.
    window.showTonight?.();
}
// Ask the map tiles about a site that has no brightness yet. The site is shown
// first, and a late answer is dropped if another site has been chosen since.
// Suggestions wait up to 1.5 seconds for the answer, so that rows do not jump.
let unestimated=null,skyWait=null;
async function estimateSky(){
    const point=site;
    if(currentSky().from!=='assumed')return;
    const lookup=Brightness.lookup(point.map(n=>n/100));
    const wait=skyWait={point,over:false};
    Promise.race([lookup,new Promise(done=>setTimeout(done,1500))]).finally(()=>{
        wait.over=true;
        window.showTonight?.();
    });
    const found=await lookup;
    if(site!==point || currentSky().from!=='assumed')return;
    if(found)setSky(found.value,'map');
    else {unestimated=point;showSky();}
}
window.addEventListener('storage',showSky);
$('changeSky').onclick=$('planSky').onclick=()=>{
    const {value,from}=currentSky();
    for(const button of $('skyChoices').children)
        button.setAttribute('aria-pressed',String(from!=='assumed' && Number(button.dataset.sky)===value));
    $('skyReading').value='';
    $('bortle').value=places.details().bortle ?? '';
    $('skyProblem').textContent=$('bortleProblem').textContent='';
    $('skyDialog').showModal();
};
// The dialog stays open when the browser cannot store the choice.
function chooseSky(value){
    if(setSky(value,'user'))$('skyDialog').close();
    else $('skyProblem').textContent=saveFailed;
}
for(const button of $('skyChoices').children)button.onclick=()=>chooseSky(Number(button.dataset.sky));
$('skyForm').onsubmit=e=>{
    e.preventDefault();
    const value=Number($('skyReading').value);
    if(!isSky({value,from:'user'})){
        $('skyProblem').textContent='Enter a reading from 15 to 22.1.';
        return;
    }
    chooseSky(value);
};
$('bortle').onchange=()=>{
    const field=$('bortle'), empty=!field.value && !field.validity.badInput;
    const bortle=empty?undefined:Number(field.value);
    const ok=empty || isBortle(bortle);
    $('bortleProblem').textContent=!ok?'Enter a whole number from 1 to 9.':places.setDetails({bortle})?'':saveFailed;
    if(ok)showSky();
};
function siteReady(){
    $('firstHop').hidden=false;
    $('siteToPlan').textContent=saved.size?'Review plan':'Start a new plan';
    updateSiteActions();
    $('firstHop').scrollIntoView({block:'center'});
}
$('manualDone').onclick=()=>{
    rememberInstall();
    siteTask='manualSite';
    go('site');
    siteReady();
};
// One set of destinations, docked on wide screens and modal on smaller ones.
const dockTools=matchMedia('(min-width:900px)');
const toolsDialog=$('toolsDialog'), toolLinks=$('toolLinks'), toolsToggle=$('toolsToggle');
function layoutTools(){
    if(toolsDialog.open)toolsDialog.close();
    (dockTools.matches?$('destinations'):toolsDialog).append(toolLinks);
    (dockTools.matches?$('brand'):toolsDialog).append($('offline'));
    toolsToggle.setAttribute('aria-expanded','false');
}
dockTools.addEventListener('change',layoutTools);
layoutTools();
toolsToggle.setAttribute('aria-haspopup','dialog');
toolsToggle.onclick=()=>{
    toolsDialog.showModal();
    toolsToggle.setAttribute('aria-expanded','true');
    toolsDialog.scrollTop=0;
};
$('toolsClose').onclick=()=>toolsDialog.close();
toolsDialog.onclose=()=>{
    if(!dockTools.matches && !toolsDialog.open){
        toolsToggle.setAttribute('aria-expanded','false');
    }
};
toolsDialog.onclick=e=>{
    if(e.target!==toolsDialog)return;
    const rect=toolsDialog.getBoundingClientRect();
    if(e.clientX<rect.left || e.clientX>rect.right || e.clientY<rect.top || e.clientY>rect.bottom)toolsDialog.close();
};
toolLinks.addEventListener('click',e=>{
    if(toolsDialog.open && e.target.closest('button'))toolsDialog.close();
},true);
const publicCompanion=$('publicURL').href;
function openPhone(withTargets){
    const objects=withTargets?[...saved].map(i=>catalog[i][0]):[];
    const hasTargets=objects.length>0;
    const url=publicCompanion+(hasTargets?'#plan='+encodeURIComponent(JSON.stringify(objects)):'');
    $('shareTitle').textContent=hasTargets?'Review on another device':'Open on a phone or PC';
    $('shareInfo').textContent=hasTargets?
        'Scan to review '+objects.length+(objects.length===1?' target':' targets')+' in order. Set your site and hours on the other device. The link includes target names only.':
        'Scan the code or type the address on your phone or computer. This link opens the public site.';
    $('publicURL').href=url;
    $('publicURL').textContent=publicCompanion.replace('https://','');
    $('includeTargets').hidden=!saved.size || hasTargets;
    $('copyURLStatus').textContent='';
    $('sharePhone').querySelector('img').hidden=hasTargets;
    const canvas=$('planCode');
    canvas.hidden=true;
    if(hasTargets){
        try{
            const code=qrcode(0,'M');
            code.addData(url);
            code.make();
            const n=code.getModuleCount(),scale=6;
            canvas.width=canvas.height=(n+8)*scale;
            const ctx=canvas.getContext('2d');
            ctx.fillStyle='white';
            ctx.fillRect(0,0,canvas.width,canvas.height);
            ctx.fillStyle='black';
            for(let y=0;y<n;y++)for(let x=0;x<n;x++){
                if(code.isDark(y,x))ctx.fillRect((x+4)*scale,(y+4)*scale,scale,scale);
            }
            canvas.hidden=false;
        }catch{$('shareInfo').textContent='Copy this link to review the targets on another device. Set the site and hours there.';}
    }
    if(!$('sharePhone').open)$('sharePhone').showModal();
    $('sharePhone').scrollTop=0;
}
$('includeTargets').onclick=()=>openPhone(true);
$('phoneLink').onclick=()=>openPhone(false);
$('shareTargets').onclick=()=>openPhone(true);
for(const button of document.querySelectorAll('[data-close]'))button.onclick=()=>button.closest('dialog').close();
function markTool(){
    const parent=({lists:'plan',assist:'plan',custom:'sky',gearTools:'syncPanel'})[view] || view;
    for(const button of document.querySelectorAll('nav [data-go]')){
        button.setAttribute('aria-current',button.dataset.go===parent?'page':'false');
    }
    for(const b of toolLinks.querySelectorAll('[data-go]')){
        const current=b.dataset.go===parent;
        if(current)b.setAttribute('aria-current','page');
        else b.removeAttribute('aria-current');
    }
}
function go(next) {
    $('listOptions').open=false;
    for(const dialog of document.querySelectorAll('dialog:modal'))dialog.close();
    if (next!=='site' && (locating || $('recover'))) stopLocation(locating?'Location cancelled.':'');
    view=next;
    for (const id of ['home','installGuide','assist','site','sky','plan','lists','gear','mount','syncPanel','gearTools','journal','custom']) $(id).hidden=id!==view;
    if (view==='home') renderHome();
    if (view==='installGuide')renderInstall();
    if (view==='syncPanel'){
        const partial=kit.scopes.includes(null) || kit.lenses.includes(null);
        $('writeAll').hidden=partial;
        $('partialGear').hidden=!partial;
    }
    if (view==='site') updateSiteActions();
    if (view==='assist') {
        $('assistTitle').textContent='Plan with AI';
        $('assistIntro').textContent='Copy the prompt into your AI chat. Paste the reply here to check each target.';
        resetReview();$('aiSetup').hidden=false;renderAssist();}
    if (view==='gear') {renderAdvice(); showGearPanel('setup');}
    if (view==='mount')loadMount();
    if (view==='journal') renderLog();
    if (view==='custom') customPosition();
    if (view==='sky') renderSky();
    if (view==='lists') {
        document.querySelector('#lists .confirm')?.remove();
        $('listMessage').textContent='';
        renderLists();
    }
    if (view==='plan') renderPlan();
    if(view!=='gear'){
        for(const b of $('gearModes').children)b.setAttribute('aria-pressed','false');
        markTool();
    }
    window.scrollTo(0,0);
}
for (const el of document.querySelectorAll('[data-go]')) el.onclick=()=>{
    if(busy)return;
    if(el.id==='homeNext' && awaitingLog)remindImport(false);
    if(el.dataset.go==='site')siteTask=el.id;
    if(el.dataset.go==='lists') savingList=(el.id==='listAction' || el.id==='saveNow') && listStatus().draft;
    go(el.dataset.go);
    if(el.id==='homeSiteSend' && site)$('siteTransfer').scrollIntoView({block:'center'});
    if(el.dataset.detail)showPlanDetail(el.dataset.detail);
    else if(toolLinks.contains(el) || el.id==='homeMount' || el.id==='installDot' || el.closest('#syncPanel,#gearTools'))focusPage();
};
function focusPage(){
    const heading=$(view).querySelector('h1');
    heading.tabIndex=-1;
    heading.focus({preventScroll:true});
}
const citySearch=setupCitySearch();
function setSite(lat,lon,source='',savedName='') {
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat)>90 || Math.abs(lon)>180) {
        $('siteError').textContent='Enter latitude from −90 to 90 and longitude from −180 to 180.';
        return;
    }
    citySearch.clear();
    $('skyDialog').close();
    siteName=savedName;
    site=[Math.round(lat*100),Math.round(lon*100)];
    const label=site.map((n,i)=>(Math.abs(n)/100).toFixed(2)+'° '+(i?(n<0?'W':'E'):(n<0?'S':'N'))).join('  ');
    $('pair').value=site.map(n=>(n/100).toFixed(2)).join(', ');
    $('position').textContent=source?source+' · '+label:label;
    $('siteError').textContent='';
    $('placeReply').textContent='';
    renderPlaces();
    $('siteReply').textContent='';
    $('firstHop').hidden=true;
    updateSiteActions();
    $('feedback').textContent='';
    if (view==='sky') renderSky();
    if (view==='plan') renderPlan();
    estimateSky();
}
function chooseSite(point,source,savedName){
    stopLocation('');
    setSite(point[0],point[1],source,savedName);
    if(view==='site' && !$('manualSetup').hidden)
        $('manualSetup').scrollIntoView({block:'center'});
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
    if(site)$('position').focus({preventScroll:true});
};
// Mobile browsers can restore field values independently of the active site.
window.addEventListener('pageshow',()=>{if(!site)$('pair').value='';});
$('pair').onkeydown=e=>{
    if(e.key==='Enter'){
        if(!$('cityResults').hidden){
            e.preventDefault();
            $('cityChoices').querySelector('button')?.focus();
            return;
        }
        if($('placeName').value.trim())$('savePlace').requestSubmit();
        else $('set').click();
    }
};
$('placeName').addEventListener('input',updateSiteActions);
$('pair').oninput=()=>{
    stopLocation('');
    citySearch.update();
    $('siteError').textContent=$('placeReply').textContent='';
    $('firstHop').hidden=true;
    site=null;
    siteName='';
    updateSiteActions();
    $('position').textContent='';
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
            locationBlocked=status.state==='denied';
            if(view==='site')updateSiteActions();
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
let chartPoints=[],chartPick=-1,chartMatches=new Set();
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
    for(const i of new Set([...chartMatches,...saved,...starIds])){
        const p=at(i);
        if (!p || p.alt<0) continue;
        const r=(90-p.alt)*1.5,x=-Math.sin(p.az)*r,y=-Math.cos(p.az)*r;
        chartPoints.push({i,x,y});
        if(i===chartPick)dot(x,y,10,night?'#ff0000':'#ffce80');
        if(chartMatches.has(i)){
            c.strokeStyle=night?'#ff0000':'#ffce80';
            c.strokeRect(x-4,y-4,8,8);
        }
        if(saved.has(i)) dot(x,y,6,night?'#ff0000':'#67edff');
        dot(x,y,Math.max(1,2.4-catalog[i][3]*.4),night?(catalog[i][3]>3?'#8f0000':'#ee0000'):(catalog[i][3]>3?'#a1c2d7':'#ffffff'),true);
        if (!chartMatches.has(i) && !saved.has(i) && catalog[i][3]>1.4) continue;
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
    row.dataset.id=i;
    const subtitle=document.createElement('small');
    const alias=aliases.split('|')[0];
    subtitle.textContent=(alias?alias+' · ':'')+types[kind]+(kind===1||kind===8?'':' · '+mag.toFixed(1)+' mag');
    if(plan && kind===1 && site && window.nightView)subtitle.textContent=(name==='Moon'?'':'Planet · ')+nightView.look(i);
    info.append(name,subtitle);
    row.append(info);
    const p=plan?null:at(i);
    if(p){
        const angle=document.createElement('span');
        angle.className='angle';
        angle.textContent=Math.round(p.alt)+'°';
        if(skyFilters)angle.textContent+=' '+['N','NE','E','SE','S','SW','W','NW'][Math.floor((p.az/rad+382.5)/45)%8];
        row.append(angle);
    }
    if(plan){
        // The whole row chooses the target and opens its details.
        const open=document.createElement('button');
        open.className='pick';
        open.id='pick'+i;
        open.setAttribute('aria-expanded',target===i && !editingOrder);
        open.append(...info.childNodes);
        open.disabled=busy || editingOrder;
        open.onclick=()=>{
            target=target===i?-1:i;
            $('aimFeedback').textContent='';
            $('feedback').textContent='';
            renderPlan();
        };
        info.replaceWith(open);
        if(site && window.nightView){
            const angle=document.createElement('span');
            angle.className='angle';
            nightView.mark(angle,i);
            row.append(angle);
        }
    }
    const selected=saved.has(i);
    const toggle=addButton(plan?'×':selected?'Added':'Add',(selected?'Remove ':'Add ')+name,()=>{
        if (selected) {
            saved.delete(i);
            if (target===i) target=-1;
        } else if(saved.size<32) saved.add(i);
        else { $('summary').textContent='Plan full. Remove an object to add another.'; return; }
        $('feedback').textContent='';
        const editing=editingOrder,place=[...$('saved').querySelectorAll('[aria-label^="Remove "]')].indexOf(toggle);
        resetSequence();
        $('planLabel').textContent='Plan'+(saved.size?' ('+saved.size+')':'');
        $('reviewPlan').hidden=!saved.size;
        if(plan){
            // Removing keeps editing, with the keyboard on the next target.
            editingOrder=editing && !!saved.size;
            renderPlan();
            const left=$('saved').querySelectorAll('[aria-label^="Remove "]');
            (left[Math.min(place,left.length-1)] || $('add')).focus({preventScroll:true});
        }
        else if($('chartChoice').contains(row)) renderSky();
        else {
            row.replaceWith(objectRow(i,at,false));
            drawChart(at);
        }
    });
    if(!plan) toggle.setAttribute('aria-pressed',selected);
    toggle.disabled=busy;
    // A plan removes targets only while it is being edited.
    if(!plan || editingOrder)row.append(toggle);
    return row;
}
function suggested(name,kind,mag){
    return (kind===0 && mag<2.5 && !/^(HIP|Star )/.test(name)) ||
        (kind>=2 && kind<=7 && mag<=8 && /^M\d/.test(name));
}
// Only the chart preview moves in time. Keep transfers and log entries on real UTC.
const hours=$('hours');
for(let h=-24;h<=24;h++){
    if(h)hours.add(new Option(h+' h',String(h)));
    if(h)hours.add(new Option('From start '+h+' h','session'+h));
}
// Fixed sessions belong to the phone. The Kode Dot only accepts the current clock.
let session=null,editingOrder=false,previousOrder=null;
const minute=60000;
function localInput(t){
    const d=new Date(t);
    return new Date(t-d.getTimezoneOffset()*minute).toISOString().slice(0,16);
}
const localClock=t=>localInput(t).slice(11);
const dayFormat=new Intl.DateTimeFormat('en-GB',{weekday:'short',day:'numeric',month:'short'});
const dayLabel=t=>dayFormat.format(t).replace(',','');
const localStamp=t=>localInput(t).replace('T',' ');
const daylight=start=>!!site && planner.solarAltitude(start,site)>-0.833;
// A start which belongs to the evening before, such as 00:30, is named after that evening.
// In daylight, as for a solar eclipse, the day is the calendar's.
function sessionDay(start){
    if(daylight(start))return dayLabel(start);
    const evening=night.evening(start,siteShift());
    return evening===localInput(start).slice(0,10)?dayLabel(start):'Night of '+dayLabel(Date.parse(evening+'T12:00'));
}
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
    window.syncChoices?.();
    $('sessionProblem').textContent='';
    if($('sessionPanel').open)$('sessionPanel').close();
    resetSequence();
    window.showTonight?.();
}
function lightAt(start){
    const light=planner.sunlight(start,site);
    if(!light)return '';
    const {phase,transition}=light;
    if(!transition)return phase+(phase==='Night'?' · no dawn within 24 h':' · no full night within 24 h');
    const nextDay=localInput(start).slice(0,10)!==localInput(transition).slice(0,10);
    return phase+(phase==='Night'?' · dawn ~':' · night ~')+localClock(transition)+(nextDay?' '+dayLabel(transition).slice(0,3):'');
}
const bodies=makeBodies(catalog,Astronomy);
const night=makeNight(catalog,sizes,planner,bodies);
const siteShift=()=>night.shift(site,Date.now());
const finder=makeSuggest(catalog,sizes,night,Equipment);
// The active saved telescope, or null. Example gear is not the observer's.
const observingScope=()=>stored(gearKey,null) && Equipment.deviceScope(kit,kit.active) || null;
// The aperture which every rating, suggestion and prompt assumes, mm.
const observingAperture=()=>observingScope()?.[0] || 150;
function updateHourHint(){
    const t=new Date($('sessionStart').value).getTime();
    const light=Number.isFinite(t) && planner.sunlight(t,site);
    $('hoursHint').textContent=!site?'Choose a site to check daylight.':light?lightAt(t):'';
    $('startAtNight').hidden=!light || !light.transition || light.phase==='Night';
    const shift=siteShift();
    $('zoneNote').textContent='Times use '+Intl.DateTimeFormat().resolvedOptions().timeZone+'.'+
        (shift?' This site is about '+Math.abs(shift)+' hours '+(shift<0?'behind':'ahead of')+' your clock.':'');
}
$('startAtNight').onclick=()=>{
    const light=planner.sunlight(new Date($('sessionStart').value).getTime(),site);
    if(light?.transition)$('sessionStart').value=localInput(light.transition);
    updateHourHint();
    renderNights();
};
// Nights listed under the hours. A row is the evening of its date at the site,
// so a start before the site's noon belongs to the row of the day before.
let nightFirst='',nightCount=14;
function addDays(date,n){
    const d=new Date(date+'T12:00');
    d.setDate(d.getDate()+n);
    return localInput(d.getTime()).slice(0,10);
}
function nightRow(){
    const row=document.createElement('label');
    row.className='nightRow';
    const input=document.createElement('input');
    input.type='radio';input.name='night';
    const bar=document.createElement('span');
    bar.className='nightBar';
    bar.setAttribute('aria-hidden','true');
    row.append(input,document.createElement('span'),bar,document.createElement('span'),document.createElement('small'));
    return row;
}
// Rows are updated in place so that the focused radio stays.
function renderNights(){
    const input=$('sessionStart'),valid=!!input.value && input.validity.valid;
    $('noNights').hidden=!!site && valid;
    $('noNights').textContent=site?'Enter a valid date to compare nights.':'Choose a site to compare nights.';
    $('nightList').hidden=!site || !valid;
    if(!site){$('nightRows').replaceChildren();return;}
    if(!valid){
        for(const radio of $('nightRows').querySelectorAll('input'))radio.checked=false;
        return;
    }
    const shift=siteShift(),clock=input.value.split('T')[1].split(':').map(Number);
    const chosen=night.evening(new Date(input.value).getTime(),shift);
    // A morning in daylight is not part of any night listed.
    const inDay=(clock[0]+shift+24)%24<12 && daylight(new Date(input.value).getTime());
    [...document.querySelector('.nightAxis div').children].forEach((label,i)=>{
        label.textContent=localClock(new Date(2000,0,1,[18,24,31][i]-shift,i===1?30:0).getTime());
    });
    if(!nightFirst || chosen<nightFirst || chosen>=addDays(nightFirst,nightCount)){
        const today=localInput(Date.now()+shift*3600000).slice(0,10);
        nightFirst=chosen>=today && chosen<addDays(today,14)?today:chosen;
        nightCount=14;
    }
    const list=$('nightRows');
    const results=night.nights({ids:[...saved],site,shift,first:nightFirst,count:nightCount,
        clock,duration:Number($('sessionHours').value),floor:parseInt($('floorAlt').value,10),
        aperture:observingAperture(),sky:currentSky().value});
    while(list.children.length>results.length)list.lastChild.remove();
    $('nightTargets').hidden=!results[0].total;
    results.forEach(({date,bar,good,total,fullDark,newMoon,darkHours,moonHours},i)=>{
        const row=list.children[i] || list.appendChild(nightRow());
        const [radio,day,track,count,note]=row.children;
        radio.value=date;
        radio.checked=date===chosen && !inDay;
        day.textContent=dayLabel(Date.parse(date+'T12:00'));
        track.replaceChildren(...bar.map(({from,to,moon})=>{
            const part=document.createElement('i');
            if(moon)part.className='moon';
            part.style.left=from*100+'%';
            part.style.right=(1-to)*100+'%';
            return part;
        }));
        count.textContent=total?good+' of '+total:'';
        note.textContent=!fullDark?'No full darkness':newMoon?'New Moon':'';
        note.hidden=!note.textContent;
        radio.setAttribute('aria-label',[day.textContent,total?count.textContent+' targets':'',note.textContent,
            darkHours?'Moon up for '+moonHours+' of '+darkHours+' dark hour'+(darkHours===1?'':'s'):''].filter(Boolean).join(', '));
    });
}
$('moreNights').onclick=()=>{nightCount+=14;renderNights();};
$('sessionForm').oninput=event=>{
    $('sessionProblem').textContent='';
    // Choosing a night changes the date only, so the rows stay. Nothing applies until Set hours.
    const choosing=event.target.name==='night';
    if(choosing){
        const time=$('sessionStart').value.split('T')[1];
        const start=night.start(event.target.value,time.split(':').map(Number),siteShift());
        $('sessionStart').value=localInput(start).slice(0,10)+'T'+time;
    }
    updateHourHint();
    if(!choosing)renderNights();
};
$('setSession').onclick=()=>{
    const raw=$('sessionStart').value;
    const value={start:new Date(raw).getTime(),duration:Number($('sessionHours').value),floor:parseInt($('floorAlt').value,10)};
    if(!$('sessionStart').validity.valid || !validSession(value) || localInput(value.start)!==raw){
        $('sessionProblem').textContent='Enter a valid local date and time from 2000 to 2099.';
        return;
    }
    applyHours(value);
};
function applyHours(hours){
    setSchedule(hours);
    if(view==='sky')renderSky();
    else if(view==='lists'){
        // A pending overwrite approval describes the old schedule.
        $('saveBox').querySelector('.confirm')?.remove();
        $('listMessage').textContent='';
        renderLists();
        $('saveHours').focus({preventScroll:true});
    }else renderPlan();
}
$('clearSession').onclick=()=>applyHours(null);
function resetSequence(){
    previousOrder=null;
    editingOrder=false;
    $('orderStatus').textContent='';
    $('aimFeedback').textContent='';
}
// The verdict and usable spans of each target in the planned hours, or null without
// hours or a site. Moving bodies get null: the Kode Dot computes their positions.
function assessPlan(){
    if(!session || !site)return null;
    const aperture=observingAperture(),sky=currentSky().value;
    return new Map([...saved].map(id=>[id,night.assess(id,{...session,site,aperture,sky})]));
}
// Season lines count from the planned evening, or from today's date at the site when the
// hours are not in the future. drawnDate is the date Plan last drew.
const siteDate=()=>localInput(Date.now()+siteShift()*3600000).slice(0,10);
let drawnDate='';
// The season line of each target, worked out again only when its inputs change.
let seasonKey='';
const seasons=new Map();
function seasonOf(id){
    if(!session || !site)return null;
    const shift=siteShift();
    // Never from a date which has passed: after midnight, that includes last night's.
    const today=siteDate(),planned=night.evening(session.start,shift),ahead=planned>today;
    const inputs={site,from:ahead?planned:today,clock:localClock(session.start).split(':').map(Number),
        duration:session.duration,floor:session.floor,shift};
    const key=JSON.stringify(inputs);
    if(key!==seasonKey){seasonKey=key;seasons.clear();}
    if(!seasons.has(id))seasons.set(id,night.season(id,inputs));
    const season=seasons.get(id);
    return season && {...season,ahead};
}
const seasonDay=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long'});
// Empty when there is nothing worth saying.
function seasonText(season){
    const day=season?.date && seasonDay.format(new Date(season.date+'T12:00'));
    return {now:season?.ahead?`Best until ${day}`:`Best from now to ${day}`,ending:`Last good evenings, until ${day}`,
        later:`Not yet, from ${day} in your hours`,never:'Never high enough in your hours'}[season?.state]||'';
}
// A line with a date opens Set hours on that evening. Nothing applies until Set hours.
function seasonLine(id){
    const season=seasonOf(id),text=seasonText(season);
    if(!text)return null;
    const line=document.createElement(season.date?'button':'p');
    line.className='note season';
    line.textContent=text;
    if(season.date){
        line.type='button';
        line.id='season'+id;
        line.ariaLabel=catalog[id][0]+': '+text;
        line.onclick=()=>{
            const time=localClock(session.start);
            const begins=night.start(season.date,time.split(':').map(Number),siteShift());
            openHours(localInput(begins).slice(0,10)+'T'+time);
            const radio=$('nightRows').querySelector('input:checked');
            radio?.focus({preventScroll:true});
            radio?.parentNode.scrollIntoView({block:'nearest'});
        };
    }
    return line;
}
// The session as a bar: dark with the Moon out of the way, moonlit, and the rest.
// Horizontal distance represents elapsed time, including on DST change nights.
function targetBar({spans}){
    const bar=document.createElement('span');
    bar.className='nightBar';
    bar.setAttribute('role','img');
    bar.ariaLabel=spans.map(({start,end,moon})=>localClock(start)+' to '+localClock(end)+(moon?' moonlit':' dark')).join(', ') ||
        'No usable time in these hours';
    const scale=100/(session.duration*60*minute);
    for(const {start,end,moon} of spans){
        const part=document.createElement('i');
        if(moon)part.className='moon';
        part.style.left=(start-session.start)*scale+'%';
        part.style.right=Math.max(0,100-(end-session.start)*scale)+'%';
        bar.append(part);
    }
    return bar;
}
// When the Moon rises and sets. Times are the browser's, as elsewhere.
function moonTimes(start,end){
    const up=time=>night.moon(time,site).alt>=night.moonUp;
    let above=up(start);
    const changes=[];
    for(let time=start+5*minute;time<=end;time+=5*minute){
        if(up(time)===above)continue;
        above=!above;
        changes.push((above?'rises ':'sets ')+localClock(time));
    }
    return changes.join(', ') || (above?'up':'down')+' all night';
}
function reorder(ids,announcement){
    saved.clear();
    ids.forEach(i=>saved.add(i));
    $('feedback').textContent='';
    $('orderStatus').textContent=announcement;
    renderPlan();
}
function move(id,step,keyboard){
    const ids=[...saved],from=ids.indexOf(id),to=from+step;
    if(busy || from<0 || to<0 || to>=ids.length)return;
    [ids[from],ids[to]]=[ids[to],ids[from]];
    previousOrder=null;
    reorder(ids,catalog[id][0]+' moved to '+(to+1)+' of '+ids.length+'.');
    const buttons=$('move'+id).querySelectorAll('button');
    const focus=buttons[step<0?0:1];
    (focus.disabled?buttons[step<0?1:0]:focus).focus({preventScroll:true});
    if(keyboard)$('move'+id).scrollIntoView({block:'nearest'});
}
$('reorder').onclick=()=>{editingOrder=true;renderPlan();$('doneOrder').focus({preventScroll:true});};
$('doneOrder').onclick=()=>{editingOrder=false;renderPlan();$('listSummary').focus({preventScroll:true});};
// Choosing an action closes the menu first, so that dialogs return the keyboard to it.
$('listMenu').addEventListener('click',event=>{
    if(!event.target.closest('button'))return;
    $('listOptions').open=false;
    $('listSummary').focus({preventScroll:true});
},true);
// A click on a button which takes no focus leaves no related target.
$('listOptions').addEventListener('focusout',event=>{
    if(event.relatedTarget && !$('listOptions').contains(event.relatedTarget))$('listOptions').open=false;
});
document.addEventListener('click',event=>{
    if(!$('listOptions').contains(event.target))$('listOptions').open=false;
});
document.addEventListener('keydown',event=>{
    if(event.key!=='Escape' || !$('listOptions').open)return;
    event.preventDefault();
    $('listOptions').open=false;
    $('listSummary').focus();
});
// by gives the times which decide the order, earliest first. Targets which are never usable go last.
function sortPlan(by,same,done){
    const found=assessPlan();
    if(!found || busy)return;
    const ids=[...saved],times=new Map(ids.map(id=>[id,by(found.get(id))]));
    const sorted=ids.slice().sort((a,b)=>times.get(a)[0]-times.get(b)[0] || times.get(a)[1]-times.get(b)[1]);
    if(samePlan(sorted)){$('orderStatus').textContent=same;return;}
    previousOrder=ids;
    reorder(sorted,done);
    $('undoSort').focus({preventScroll:true});
}
const spanEnd=found=>found?.spans.at(-1)?.end??Number.MAX_SAFE_INTEGER;
const spanStart=found=>found?.spans[0]?.start??Number.MAX_SAFE_INTEGER;
$('settingFirst').onclick=()=>sortPlan(found=>[spanEnd(found),spanStart(found)],
    'Already in order by the end of usable time.','Usable time ending soonest comes first. Other objects follow.');
// Targets already past their highest point are best at the start, so the first to go comes first.
$('bestFirst').onclick=()=>sortPlan(found=>[found?.peakTime??Number.MAX_SAFE_INTEGER,spanEnd(found)],
    'Already in order by best time.','Sorted by best time. Targets which are never usable come last.');
$('undoSort').onclick=()=>{
    if(!previousOrder || busy)return;
    const ids=previousOrder;
    previousOrder=null;
    reorder(ids,'Original order restored.');
    $('listSummary').focus({preventScroll:true});
};
function showPlanDetail(id){
    const detail=$(id);
    if(id==='planTransfer'){
        if(!saved.size || busy)return;
        // A plan never changes the observer's alignment by default.
        $('feedback').textContent='';
        clock();
        renderPlan();
    }
    detail.showModal();
    detail.scrollTop=0;
}
const quarterHour=time=>Math.ceil(time/(15*minute))*15*minute;
// The start of suggestions, of the hours dialog and of Plan with AI without saved hours.
// Kept for a minute: the Plan screen asks for it for every target.
let tonightKey='',tonightAt=0;
function tonightStart(){
    const key=Math.ceil(Date.now()/minute)+' '+site;
    if(key!==tonightKey){tonightKey=key;tonightAt=night.tonight(Date.now(),site);}
    return tonightAt;
}
// The hours dialog keeps a time previewed in Explore.
const defaultStart=()=>hours.value==='0'?tonightStart():quarterHour(previewTime());
function openHours(start=localInput(session?.start??defaultStart()),event=''){
    $('hoursEvent').textContent=event;
    $('hoursEvent').hidden=!event;
    $('sessionStart').value=start;
    $('sessionHours').value=String(session?.duration??3);
    $('floorAlt').value=(session?.floor??20)+'°';
    $('sessionProblem').textContent='';
    window.syncChoices?.();
    updateHourHint();
    nightFirst='';
    renderNights();
    showPlanDetail('sessionPanel');
}
$('sessionLabel').onclick=$('skyHours').onclick=$('saveHours').onclick=()=>openHours();
$('jumpSend').onclick=()=>showPlanDetail('planTransfer');
function renderSequence(){
    drawnDate=siteDate();
    const at=horizontal(session?.start??previewTime()),assessed=assessPlan();
    const start=session?.start??previewTime();
    $('sessionLabel').textContent=session?'Edit hours':'Set hours';
    $('planSite').hidden=false;
    $('planSite').textContent=dayLabel(start)+' · '+localClock(start)+' local';
    $('planPlace').textContent=site?(siteName || $('position').textContent):'';
    $('planSky').hidden=!site;
    $('planSky').textContent=!site?'':skyLine();
    $('sessionForm').disabled=busy;
    $('sessionSummary').hidden=!session || !saved.size;
    if(session){
        const end=session.start+session.duration*60*minute;
        const {good,total}=night.tally(assessed?[...assessed.values()]:[]);
        $('sessionSummary').textContent=!site?'Set a site to check target heights.':
            !total?'Minimum altitude '+session.floor+'°':
            good+' of '+total+(total===1?' target ':' targets ')+(good===1 || total===1?'suits':'suit')+' these hours';
        $('planSite').textContent=sessionDay(start)+' · '+localClock(start)+'–'+localClock(end);
        $('planSite').title=localStamp(start)+' to '+localStamp(end)+' local';
        $('planSite').dataset.end=localInput(end);
    }else{
        $('planSite').removeAttribute('title');
        delete $('planSite').dataset.end;
    }
    editingOrder=editingOrder && !!saved.size;
    $('reorder').hidden=editingOrder || !saved.size;
    $('bestFirst').hidden=$('settingFirst').hidden=!assessed || saved.size<2 || !!previousOrder;
    $('doneOrder').hidden=!editingOrder;
    $('undoSort').hidden=!previousOrder;
    $('sequence').hidden=!editingOrder && !previousOrder;
    for(const id of ['bestFirst','settingFirst','reorder','doneOrder','undoSort']) $(id).disabled=busy;
    $('jumpSend').hidden=!saved.size;
    const fragment=document.createDocumentFragment();
    const warning=$('visibilityNow'),aim=$('sendAim'),reply=$('aimFeedback'),compare=$('compareAim');
    // Rebuilding the list must not drop the keyboard.
    const active=document.activeElement,held=$('saved').contains(active)?active:null;
    const name=held?.ariaLabel;
    let index=0;
    for(const id of saved){
        fragment.append(objectRow(id,at,true));
        const found=assessed?.get(id);
        const high=site && window.nightView?.highest(id,found);
        if(found || high){
            const line=document.createElement('p');
            line.className='window';
            line.textContent=high || '';
            if(found)line.prepend(targetBar(found));
            fragment.append(line);
        }
        if(found?.reason){
            const verdict=document.createElement('p');
            verdict.className='verdict';
            verdict.textContent=found.text;
            fragment.append(verdict);
        }
        // A verdict about height or darkness already says why it is never high enough, and a
        // target without a verdict is up: "Not yet" or "Never" would deny it.
        const state=seasonOf(id)?.state;
        const season=found && (found.reason==='low'?state==='never':!found.reason && (state==='later' || state==='never'))?null:seasonLine(id);
        // A season which has time left is a detail. One about to end, or still to come, is news.
        if(season && (state!=='now' || id===target && !editingOrder))fragment.append(season);
        if(id===target && !editingOrder){
            if(site && window.nightView)fragment.append(nightView.facts(id));
            fragment.append(compare,$('targetNote'),warning,aim,reply);
        }
        if(editingOrder && saved.size>1){
            const box=document.createElement('div'),name=catalog[id][0];
            box.className='moves';box.id='move'+id;
            const up=addButton('↑ Earlier','Move '+name+' earlier',event=>move(id,-1,event.detail===0));
            const down=addButton('↓ Later','Move '+name+' later',event=>move(id,1,event.detail===0));
            up.disabled=busy || index===0;
            down.disabled=busy || index===saved.size-1;
            box.append(up,down);
            fragment.append(box);
        }
        index++;
    }
    if(!fragment.contains(aim))fragment.append($('targetNote'),compare,warning,aim,reply);
    $('saved').replaceChildren(fragment);
    window.nightView?.render(assessed);
    window.skyEvents?.render();
    compare.hidden=editingOrder || target<0;
    compare.disabled=busy;
    if(target>=0)compare.textContent='Eyepieces for '+catalog[target][0];
    $('sendAim').hidden=editingOrder || !bluetooth || target<0;
    $('sendAim').disabled=busy;
    if(target>=0)$('sendAim').textContent='Send '+catalog[target][0]+' only';
    // The same element, or the one rebuilt with its id or label.
    if(held){
        const again=held.isConnected?held:held.id?$(held.id):
            [...$('saved').querySelectorAll('button')].find(button=>button.ariaLabel===name);
        // A season line can leave the row once its evening is planned: its target keeps the keyboard.
        (again || (held.id.startsWith('season')?$('pick'+held.id.slice(6)):null))?.focus({preventScroll:true});
    }
}

setSchedule(null);
const followsSession=()=>session && hours.value.startsWith('session');
const previewTime=()=>followsSession()?session.start+Number(hours.value.slice(7))*3600000:Date.now()+Number(hours.value)*3600000;
const previewFloor=()=>followsSession()?session.floor:20;
function showPreview(){
    const time=previewTime();
    $('preview').hidden=!site;
    $('skyLight').textContent=lightAt(time);
    $('skyPlace').textContent=siteName || '';
    $('hourLabel').textContent=localClock(time);
    $('when').textContent=dayLabel(time)+' local · '+new Date(time).toISOString().slice(5,16).replace('T',' ')+' UTC';
    $('when').dataset.local=localInput(time);
    $('skyHours').hidden=!site;
    $('skyHours').textContent=session?'Edit hours':'Set hours';
    $('skyHeading').textContent='Explore the sky';
}
hours.onchange=()=>renderSky();
const skyTypes={suggest:'Picks',all:'All types',messier:'Messier',stars:'Stars',deep:'Deep sky',
    solar:'Solar system',clusters:'Clusters',galaxies:'Galaxies',nebulae:'Nebulae'};
const directions={any:'Any',N:'North',E:'East',S:'South',W:'West'};
const defaultsForSky=()=>({type:normalize($('query').value)?'all':'suggest',
    floor:normalize($('query').value)?'any':'auto',bearing:'any',mag:'any'});
let skyFilters=null,filterDraft=null;
function skyLimits(f){
    const fixed=site && f.type!=='solar';
    return {floor:!fixed || f.floor==='any'?null:f.floor==='auto'?previewFloor():Number(f.floor),
        bearing:fixed?f.bearing:'any',mag:f.type==='solar'?'any':f.mag};
}
function skyMatches(f,q,at,onlyCount=false){
    const {floor,bearing,mag}=skyLimits(f);
    const hits=[];
    let count=0;
    catalog.forEach(([name,,kind,m],i)=>{
        switch(f.type){
            case 'suggest': if(!suggested(name,kind,m))return;break;
            case 'stars': if(kind!==0)return;break;
            case 'solar': if(kind!==1)return;break;
            case 'deep': if(kind<2 || kind>7)return;break;
            case 'messier': if(!/^M\d+$/.test(name))return;break;
            case 'clusters': if(kind!==2 && kind!==3)return;break;
            case 'galaxies': if(kind!==4)return;break;
            case 'nebulae': if(kind!==5)return;break;
        }
        // Solar system objects and constellations use a placeholder magnitude.
        const hasMagnitude=kind!==1 && kind!==8;
        if(mag!=='any' && (!hasMagnitude || m>Number(mag)))return;
        const rank=!q?1:names[i].reduce((r,s)=>Math.max(r,s===q?3:s.startsWith(q)?2:s.includes(q)?1:0),0);
        if(!rank)return;
        const pos=at(i);
        if(floor!==null && (!pos || pos.alt<floor))return;
        if(bearing!=='any' && (!pos || 'NESW'[Math.floor((pos.az/rad+405)/90)%4]!==bearing))return;
        count++;
        if(!onlyCount)hits.push({i,rank,score:(hasMagnitude?m:35)-(pos?pos.alt/12:0)});
    });
    if(onlyCount)return count;
    return hits.sort((a,b)=>b.rank-a.rank || a.score-b.score);
}
function filterChoices(id,key,options){
    $(id).replaceChildren(...options.map(([value,label])=>{
        const button=document.createElement('button');
        button.type='button';
        button.value=value;
        button.textContent=label;
        button.onclick=()=>{
            filterDraft[key]=value;
            updateFilters();
        };
        return button;
    }));
    $(id).dataset.key=key;
}
filterChoices('objectType','type',Object.entries(skyTypes));
filterChoices('direction','bearing',Object.entries(directions));
filterChoices('brightness','mag',[['any','Any'],['3','≤ 3 mag'],['6','≤ 6 mag'],['9','≤ 9 mag']]);
function updateFilters(){
    const solar=filterDraft.type==='solar';
    $('altFilter').hidden=$('dirFilter').hidden=!site || solar;
    $('magFilter').hidden=solar;
    for(const group of document.querySelectorAll('#skyFilters .filterGrid')){
        for(const b of group.children)b.setAttribute('aria-pressed',String(b.value===filterDraft[group.dataset.key]));
    }
    const count=skyMatches(filterDraft,normalize($('query').value),horizontal(previewTime()),true);
    $('filterHint').textContent=solar?'Check the Moon and planet positions on your Kode Dot.':
        !site?'Choose a site in Explore to filter by altitude and direction.':
        filterDraft.type==='suggest'?'Picks include bright stars and bright Messier objects.':'';
    $('applyFilters').textContent=count?'Show '+count+(count===1?' object':' objects'):'No matches';
    $('applyFilters').disabled=!count;
}
$('openFilters').onclick=()=>{
    filterDraft={...(skyFilters || defaultsForSky())};
    const values=[...new Set([0,20,30,45,60,previewFloor()])].sort((a,b)=>a-b);
    filterChoices('altitude','floor',[['any','Any'],...values.map(n=>[n===previewFloor()?'auto':String(n),n+'°'])]);
    if(filterDraft.floor===String(previewFloor()))filterDraft.floor='auto';
    updateFilters();
    $('skyFilters').showModal();
    $('skyFilters').scrollTop=0;
};
$('resetFilters').onclick=()=>{filterDraft=defaultsForSky();updateFilters();};
function setSkyFilters(value){
    skyFilters=value;
    limit=16;
    $('sky').classList.toggle('listFirst',!!value);
    renderSky();
}
$('applyFilters').onclick=()=>{
    $('skyFilters').close();
    const defaults=defaultsForSky();
    setSkyFilters(Object.keys(defaults).every(k=>defaults[k]===filterDraft[k])?null:{...filterDraft});
};
$('clearFilters').onclick=()=>setSkyFilters(null);
$('toggleChart').onclick=()=>{
    $('sky').classList.toggle('listFirst');
    updateChartToggle();
};
function updateChartToggle(){
    const collapsed=$('sky').classList.contains('listFirst');
    $('toggleChart').hidden=!site || !skyFilters || !!$('query').value;
    $('toggleChart').textContent=collapsed?'Chart':'List';
    $('toggleChart').setAttribute('aria-expanded',String(!collapsed));
}
function renderSky(){
    showPreview();
    const at=horizontal(previewTime()), q=normalize($('query').value);
    $('clearQuery').hidden=!$('query').value;
    $('sky').classList.toggle('searching',!!$('query').value);
    $('skySite').hidden=!!site;
    $('reviewPlan').hidden=!saved.size;
    $('skyNote').hidden=!site;
    $('sky').classList.toggle('catalogOnly',!site);
    $('skyHeading').textContent=site?$('skyHeading').textContent:'Sky catalog';
    const f=skyFilters || defaultsForSky();
    const {floor,bearing,mag}=skyLimits(f);
    const hits=skyMatches(f,q,at);
    chartMatches=new Set();
    if(site && (skyFilters || q)){
        for(const {i} of hits){
            if(at(i)?.alt>=0)chartMatches.add(i);
            if(chartMatches.size===8)break;
        }
    }
    $('skyNote').textContent=chartMatches.size?'Squares mark the top '+chartMatches.size+' above the horizon. East is left.':'Tap a star to identify it. East is left.';
    drawChart(at);
    $('activeFilters').hidden=!skyFilters;
    $('filterLabel').textContent=[skyTypes[f.type],floor===null?'':'≥ '+floor+'°',bearing==='any'?'':directions[bearing],
        mag==='any'?'':'≤ '+mag+' mag'].filter(Boolean).join(' · ');
    updateChartToggle();
    $('summary').textContent=hits.length?hits.length+(hits.length===1?' object':' objects')+
        (!skyFilters && floor!==null?' above '+floor+'°':''):skyFilters?'No matches. Reset filters or change the search.':'No matches. Try a shorter name.';
    $('results').replaceChildren(...hits.slice(0,limit).map(o=>objectRow(o.i,at,false)));
    $('more').hidden=hits.length<=limit;
}
$('query').oninput=()=>{limit=16;renderSky();};
$('clearQuery').onclick=()=>{
    $('query').value='';
    $('query').oninput();
    $('query').focus();
};
$('more').onclick=()=>{limit+=30;renderSky();};
// Observing lists never contain coordinates. Named sites require a separate save.
const storageKey='astrohopper:lists:'+new URL('./',location.href).pathname;
const places=setupPlaces(storageKey+':sites',chooseSite);
const {render:renderPlaces,restore:restorePlace}=places;
restorePlace();
const seen=makeSeen(planner,readJournal,
    {getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value)},storageKey+':seen');
const hideKey=storageKey+':hideSeen';
function hidesSeen(){
    try{return localStorage.getItem(hideKey)!=='0';}catch{return true;}
}
function readLists(){
    const raw=localStorage.getItem(storageKey);
    const lists=raw===null?[]:JSON.parse(raw);
    return validateLists(lists);
}
function validateLists(lists){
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
    if(!saved.size) return {draft:false,label:''};
    try {
        const match=readLists().find(l=>currentList(l) && sameSchedule(l.session) && samePlan(l.objects.map(o=>o[0])));
        if(match) return {draft:false,name:match.name,label:'Saved in this browser · '+match.name};
    } catch { return {draft:false,label:'Browser storage unavailable. Keep this tab open.'}; }
    return {draft:true,label:'Unsaved · Save as a new list to keep this plan.'};
}
function commitLists(lists){
    try {
        localStorage.setItem(storageKey,JSON.stringify(lists));
        window.dispatchEvent(new Event("sky-save"));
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
    confirmChange($('newBox'),'Clear the active plan and the chosen target? Saved lists will stay in this browser.','Clear plan',()=>openPlan([]));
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
                confirmChange(row,'Replace the plan and observing hours and clear the chosen target? Saved lists will stay in this browser.','Replace',open);
            else open();
        }));
    }
    if(remove) row.append(addButton('Delete','Delete '+name,()=>{
        confirmChange(row,'Delete “'+name+'” from this browser? The active plan and your Kode Dot will stay unchanged.','Delete',remove);
    }));
    return row;
}
let savingList=false;
$('browseLists').onclick=()=>{savingList=false;renderLists();focusPage();};
function renderLists(){
    if(!saved.size)savingList=false;
    $('lists').classList.toggle('naming',savingList);
    $('listLibrary').hidden=savingList;
    $('browseLists').hidden=!savingList;
    document.querySelector("#lists [data-go=assist]").hidden=savingList;
    $('listsHeading').textContent=savingList?'Save list':'Observing lists';
    $('listTargets').hidden=!savingList;
    $('listTargets').textContent=[...saved].map(i=>catalog[i][0]).join(', ');
    $('storeList').classList.toggle('primary',savingList);
    $('newBox').hidden=savingList || !saved.size;
    $('saveBox').hidden=!saved.size;
    $('scheduleHint').textContent=session?'Includes '+localStamp(session.start)+' local · '+session.duration+' h.':
        'Hours are optional. Save just the targets or add a time.';
    $('saveHours').textContent=session?'Edit hours':'Set hours';
    $('saveLabel').textContent='List name · '+saved.size+(saved.size===1?' object':' objects');
    $('backPlan').textContent=saved.size?'Review plan ('+saved.size+')':'Explore the sky';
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
            const returnToPlan=savingList;
            savingList=false;
            $('listName').value='';
            if(returnToPlan){
                go('plan');
                focusPage();
                return;
            }
            renderLists();
            $('listMessage').textContent=message;
        };
        $('storeList').onclick=()=>{
            const name=$('listName').value.trim();
            if(!name){$('listMessage').textContent='Enter a list name.';$('listName').focus();return;}
            const entry={name,objects:[...saved].map(i=>[i,catalog[i][0]])};
            if(session)entry.session={...session};
            const rest=lists.filter(l=>l.name.toLowerCase()!==name.toLowerCase());
            const store=()=>update([entry,...rest],'Saved “'+name+'” in this browser.');
            if(rest.length===lists.length) store();
            else confirmChange($('saveBox'),'Replace the saved list “'+name+'”?','Replace',store);
        };
        if(!lists.length) $('library').textContent='No saved lists yet.';
        for(const l of lists) $('library').append(listRow(l.name,currentList(l)?l.objects.map(o=>o[0]):null,
            ()=>update(lists.filter(other=>other!==l),'Deleted “'+l.name+'” from this browser.'),l.session??null));
    } catch {
        $('library').textContent='Cannot read local lists. Check browser storage. You can still plan in this tab.';
        $('storeList').disabled=true;
    }
}
$('listName').oninput=()=>{$('saveBox').querySelector('.confirm')?.remove();$('listMessage').textContent='';};
$('listName').onkeydown=e=>{if(e.key==='Enter') $('storeList').click();};

function resumeShortcut(button,allow=true){
    button.hidden=true;
    if(!allow || saved.size || session || target>=0)return;
    let last;
    try{last=readLists().find(currentList);}catch{return;}
    if(!last)return;
    button.textContent='Reopen '+last.name;
    button.hidden=false;
    button.onclick=()=>{
        // Rechecking avoids reopening a deleted or replaced list from another tab.
        try{
            if(!saved.size && !session && target<0 && readLists().some(l=>JSON.stringify(l)===JSON.stringify(last))){
                openPlan(last.objects.map(([id])=>id),last.session??null);
                return;
            }
        }catch{}
        go('lists');
    };
}
function siteCoordinates(){
    return 'Lat '+(site[0]/100).toFixed(2)+'° · Lon '+(site[1]/100).toFixed(2)+'°';
}
function renderPlan(){
    resumeShortcut($('planResume'));
    $('planWifiHint').textContent=bluetooth?'Wi-Fi works too.':
        'This browser sends plans over Wi-Fi.';
    $('checkSite').textContent=site?(siteName?siteName+' · ':'')+siteCoordinates():
        'Use your observing location. This browser has no site selected.';
    const state=listStatus();
    $('planTitle').textContent=state.name || (saved.size?'Observing plan':'New plan');
    $('installForPlan').hidden=hasApp || dotLink.connected;
    const draft=state.draft;
    $('listState').textContent=state.label;
    $('add').classList.toggle('primary',!saved.size);
    $('listAction').hidden=$('saveNow').hidden=!draft;
    $('previewWarning').hidden=!!session || !site || !saved.size || !Number(hours.value);
    $('previewWarning').textContent='Preview from Explore. Set hours to keep this time.';
    $('emptyPlan').hidden=!!saved.size;
    $('returnLog').hidden=!awaitingLog;
    $('transferObjects').textContent=[...saved].map(i=>catalog[i][0]).join(', ');
    $('transferHeading').textContent=$('planMethods').hidden?'Plan sent':'Send '+saved.size+' object'+(saved.size===1?'':'s');
    renderSequence();
    const name=target>=0?catalog[target][0]:'';
    $('visibilityNow').hidden=target<0 || !(horizontal(Date.now())(target)?.alt<0);
    $('visibilityNow').textContent=name+' is below the horizon right now.';
    $('activeTarget').textContent=target<0?'':'Selected target · '+name+(bluetooth?'':
        '. To aim at it, open Find on the Dot (under View on .23), then Search by name, '+name+', Set target.');
    $('shareTargets').hidden=!saved.size;
    $('targetNote').hidden=target<0 || !bluetooth;
    $('targetNote').textContent=target<0 || !bluetooth?'':'Sending '+name+' alone keeps your alignment and saved list.';
    $('send').disabled=!bluetooth || busy || !saved.size;
    $('send').hidden=!bluetooth;
    $('closeTransfer').disabled=$('jumpSend').disabled=$('shareTargets').disabled=busy;
    $('send').textContent=busy?'Waiting for Kode Dot…':'Send over Bluetooth';
    $('sendPlanWifi').disabled=busy || !saved.size;
    $('sendPlanWifi').classList.toggle('primary',!bluetooth);
    $('add').disabled=busy;
    for(const b of document.querySelectorAll('[data-go],[data-pairing],#gearModes button,#toolsToggle,#toolLinks button')) b.disabled=busy;
}
$('planTransfer').oncancel=e=>{if(busy)e.preventDefault();};
function planDelivered(wifi){
    remindImport(true);
    const dialog=$(wifi?'wifiDialog':'planTransfer');
    if(wifi){
        $('wifiTitle').textContent='Plan sent';
        $('wifiPanel').hidden=true;
        $('wifiOutcome').hidden=true;
        $('planTransfer').close();
    }else{
        $('planMethods').hidden=true;
        $('transferObjects').hidden=$('activeTarget').hidden=$('mergeNote').hidden=$('planScope').hidden=$('clockCheck').hidden=$('planWifiHint').hidden=true;
        $('closeTransfer').focus();
    }
    dialog.append($('planSent'));
    $('planSent').hidden=false;
    dialog.scrollTop=0;
    dialog.addEventListener('close',()=>{
        $('planSent').hidden=true;
        $('wifiOutcome').hidden=false;
        $('planMethods').hidden=false;
        $('transferObjects').hidden=$('activeTarget').hidden=$('mergeNote').hidden=$('planScope').hidden=$('clockCheck').hidden=$('planWifiHint').hidden=false;
    },{once:true});
}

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
    full:'Your Dot holds 32 favorites. Free some space or open a target in Plan to send it alone.',
    setup:'Open Site and send your site and time before the first plan.',
    invalid:'The Kode Dot could not read this request. Check the app version.',
    closed:'Open Menu → Sync on your Kode Dot and try again.',
    busy:'Finish the current review on the Kode Dot before sending again.',
    storage:'The Kode Dot could not save the plan. Nothing changed.'
};
async function sendRequest(build,feedback='feedback',wifi=null){
    if(busy || dotLink.pending)return;
    if(!wifi && !bluetooth){
        $(feedback).textContent='Bluetooth is unavailable here. Choose Wi-Fi sync on the Dot.';
        return;
    }
    if(!wifi && dotLink.device && !dotLink.connected){
        $(feedback).textContent='Reconnect first, then start a new transfer.';
        openConnectionGuide(false);
        return;
    }

    const id=crypto.getRandomValues(new Uint32Array(1))[0], tag=id.toString(16).padStart(8,'0');
    let written=false, interrupted=true;
    const report=s=>{
        $(feedback).textContent=s;
        if(wifi && feedback!=='observedStatus')$('wifiOutcome').textContent=s;
        $('homeLast').hidden=false;
        $('homeLast').textContent='Last transfer attempt · '+s;
    };
    const payload=build(id);
    const sync=feedback==='syncStatus',observed=feedback==='observedStatus';
    removeRecovery();
    $('gearTransfer').disabled=$('openMap').disabled=$('locate').disabled=$('sendSite').disabled=$('pair').disabled=$('set').disabled=$('gearForm').disabled=$('customForm').disabled=true;
    busy=true;
    $('syncControls').disabled=true;
    $('gearWifi').disabled=$('gearBluetooth').disabled=true;
    renderPlan();
    report(wifi?'Contacting Sky Dot…':dotLink.connected?'Using the connected Kode Dot.':'Choose your paired Kode Dot.');
    if(!wifi)$(feedback).scrollIntoView({block:'center'});
    try{
        const {send,reply}=wifi || await dotLink.acquire();
        if(sync || observed){
            try{
                const incoming=await GearSync.exchange(id,payload,send,reply,report,outcomes,observed?catalog.length:0);
                interrupted=false;
                if(observed){
                    try{reviewObserved(incoming,report);}
                    catch{report('Unable to read the browser logbook. Nothing imported.');}
                    return;
                }
                if(incoming){
                    if(stored(gearKey,null) && !gearDiff(Equipment.backup(kit,false),incoming).length){
                        report('All equipment already matches this browser.');
                        return;
                    }
                    if($('wifiDialog').open)$('wifiDialog').close();
                    const dialog=$('receivedGear');
                    dialog.append($('gearResult'),$('gearReview'));
                    $('gearJSON').value=JSON.stringify(incoming,null,2);
                    $('gearFile').value='';
                    report('Equipment received. Review before saving in this browser.');
                    reviewGear(true);
                    dialog.showModal();
                    dialog.scrollTop=0;
                }else report('All equipment saved on your Kode Dot.');
            }catch(error){
                report(wifi && error instanceof DOMException?'Wi-Fi interrupted. Check both screens before retrying.':error instanceof DOMException?'Bluetooth interrupted. Check both screens before retrying.':error.message);
            }
            return;
        }
        // Freeze the selection at tap time. The Bluetooth chooser can take minutes.
        if(payload.getUint8(0)===1 && payload.getUint32(10,true)!==0)
            payload.setUint32(10,Math.floor(Date.now()/1000),true);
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
            interrupted=false;
            report(status==='applied' && feedback==='gearStatus'?'Applied on the Kode Dot. Check Menu → Optics.':outcomes[status]);
            if(status==='applied'){
                rememberInstall();
                if(feedback==='siteReply')siteReady();
                if(feedback==='feedback')planDelivered(wifi);
            }
            return;
        }
        report('No final confirmation received. Check the Kode Dot before sending again.');
    }catch(error){
        report(wifi?error.message:written?'Connection lost. Check the Kode Dot before sending again.':
            error.name==='NotFoundError'?'No device selected. Pair in KodeOS first and open Sync on the Kode Dot.':
            'Unable to send. Check Bluetooth, pairing and the Sky Dot version.');
    }finally{
        if(!wifi)dotLink.release(interrupted);
        busy=false;
        $('syncControls').disabled=false;
        $('gearWifi').disabled=$('gearBluetooth').disabled=false;
        $('locate').disabled=!window.isSecureContext || !navigator.geolocation;
        $('gearTransfer').disabled=$('openMap').disabled=$('sendSite').disabled=$('pair').disabled=$('set').disabled=$('gearForm').disabled=$('customForm').disabled=false;
        updateSiteActions();
        renderPlan();
    }
};
$('sendSite').onclick=()=>{
    if(site)sendRequest(id=>packet(id,{site,time:true,target:-1,ids:[]}),'siteReply');
};
$('sendAim').onclick=()=>{
    if(target>=0)sendRequest(id=>packet(id,{site:null,time:false,target,ids:[]}),'aimFeedback');
};
function sendPlan(wifi){
    return sendRequest(id=>packet(id,{site:null,time:false,target,ids:[...saved]}),'feedback',wifi);
}
$('send').onclick=()=>sendPlan();
$('sendPlanWifi').onclick=()=>openWifi('plan',sendPlan);
clock();
function refresh(){
    clock();
    // A scheduled chart is stationary. Keep its controls and keyboard focus intact.
    if(view==='sky' && !followsSession()) renderSky();
    if(view==='custom' && !busy) customPosition();
    if(view==='plan' && !busy && !editingOrder && !$('sessionPanel').open && !session) renderPlan();
    else{
        if(view==='plan')window.nightView?.tick();
        catchUp();
    }
}
// With hours set, Plan is redrawn only for a new date, and not under the observer's hands.
function catchUp(){
    if(view==='plan' && session && drawnDate!==siteDate() && !busy && !editingOrder &&
        !$('listOptions').open && !document.querySelector('dialog[open]')) renderPlan();
}
$('listOptions').addEventListener('toggle',()=>{
    if($('listOptions').open)$('listMenu').scrollIntoView({block:'nearest'});
    catchUp();
});
// The close event does not bubble.
document.addEventListener('close',catchUp,true);
setInterval(refresh,60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden) refresh();});
// Ask the controlling worker to check its own complete, versioned cache.
const unavailable='Online only';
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
    try {
        localStorage.setItem(key,JSON.stringify(value));
        if(key===logKey || key===gearKey)window.dispatchEvent(new Event('sky-save'));
        return true;
    } catch {return false;}
}
const defaults={active:0,ring:false,scopes:[[200,1200,0],[80,480,1],[150,750,0]],
    lenses:[[25,50,0],[32,50,0],[12.5,60,0],[6,68,0]]};
function loadKit(){
    const existing=stored(gearKey,null);
    try{
        const data=Equipment.validate(Equipment.backup(existing || defaults));
        return Equipment.merge(defaults,data);
    }catch{
        return Equipment.merge(defaults,Equipment.backup(defaults));
    }
}
let kit=loadKit();
let gearDirty=false, adviceFor=null;
function loadMount(){
    // The local diagrams and STL export work without WebGL.
    import('./assembly.js?v=030-1').catch(()=>{
        $('mount-viewer').hidden=true;
        $('mount-inspect').hidden=true;
        $('mount-openDiagram').hidden=true;
        $('mount-diagram').querySelector('.dotHeading').hidden=true;
        $('mount-diagram').open=true;
    });
}
function showGearPanel(id){
    $('kitSummary').hidden=id!=='advisor';
    $('draftHint').hidden=!gearDirty || id!=='advisor';
    for(const button of $('gearModes').children){
        const panel=$(button.getAttribute('aria-controls'));
        panel.hidden=panel.id!==id;
        button.setAttribute('aria-pressed',String(!panel.hidden));
    }
    markTool();
    window.scrollTo(0,0);
}
for(const button of $('gearModes').children){
    button.onclick=()=>showGearPanel(button.getAttribute('aria-controls'));
}
const emptyKit={active:-1,ring:false,scopes:Array(3).fill(null),lenses:Array(4).fill(null)};
let examples=false, editing='', adding=false;
let shownBarlow=0;
let shownScope,shownLens,scopeEdited=false,lensEdited=false;
// The planner can demonstrate optics before the user has entered any equipment.
// Creating, importing and backing up real gear starts with vacant slots.
const startEmpty=()=>!examples && !stored(gearKey,null);
const editorKit=()=>startEmpty()?emptyKit:kit;
function gearStep(key='',create=false){
    editing=key || '';
    adding=create;
    const overview=!editing;
    $('gearForm').classList.toggle('editing',!overview);
    $('gearStatus').textContent='';
    $('gearStart').hidden=!overview;
    $('gearForm').querySelector('.confirm')?.remove();
    $('gearRemoval').hidden=overview || create;
    for(const id of ['scope','lens']){
        $(id+'Step').hidden=!overview && id!==key;
        $(id+'Edit').hidden=id!==key;
    }
    const label=key==='scope'?'telescope':key==='lens'?'eyepiece':'Barlow';
    if(key && key!=='barlow')$(key+'Title').textContent=(create?'Add ':'Edit ')+label;
    $('deleteGear').textContent='Delete '+label;
    $('barlowStep').hidden=key!=='barlow';
    $('barlowTitle').textContent=create?'Add Barlow':'Edit Barlow';
    $('saveGear').textContent=overview?'Save setup':'Save '+label;
    $('discardGear').textContent=overview?'Discard':'Cancel';
    previewGear();
    if(view==='gear' && !$('setup').hidden){
        const top=$(key?key+'Step':'gearForm');
        top.tabIndex=-1;
        top.focus({preventScroll:true});
        window.scrollTo(0,0);
    }
}
$('exampleKit').onclick=()=>{
    examples=!examples;
    $('discardGear').click();
};
for(const [id,key] of [['Scope','scope'],['Lens','lens']]){
    $('edit'+id).onclick=()=>gearStep(key);
    $('add'+id).onclick=()=>{
        const base=editorKit();
        if(key==='scope'){
            shownScope=base.scopes.indexOf(null);
            $('scope').value=shownScope;
            for(const field of ['scopeName','aperture','tube'])$(field).value='';
            $('holderMm').value=0;
            $('barlowInUse').checked=false;
        }else{
            $('lens').value=base.lenses.indexOf(null);
            showLens(true);
        }
        window.syncChoices?.();
        gearStep(key,true);
    };
}
function showBarlow(item,fitted=false){
    shownBarlow=item?.slot || 0;
    $('barlowName').value=item?.name || '';
    $('barlow').value=item?.factor || '';
    $('barlowBarrelMm').value=item?.barrelMm || 0;
    $('barlowHolderMm').value=item?.holderMm || 0;
    $('barlowInUse').checked=fitted;
    $('barlowTools').hidden=!item;
    $('addBarlow').hidden=kit.barlows?.length>=32;
    $('barlowChoices').replaceChildren();
    for(const entry of kit.barlows || []){
        const label=(entry.name?entry.name+' · ':'')+entry.factor+'×';
        const button=addButton(label,'Select '+label,()=>{
            showBarlow(entry);
            $('barlowInUse').dispatchEvent(new Event('input',{bubbles:true}));
        });
        button.setAttribute('aria-pressed',String(shownBarlow===entry.slot));
        button.value=entry.slot;
        $('barlowChoices').append(button);
    }
    window.syncChoices?.();
}
$('addBarlow').onclick=()=>{showBarlow(null);gearStep('barlow',true);};
$('editBarlow').onclick=()=>gearStep('barlow');
function sizeLabel(mm){
    return ({24.5:'0.965″',31.75:'1.25″',50.8:'2″'})[mm] || 'Unknown';
}
function barlowLabel(scope){
    return scope.barlowFactor>1?scope.barlowFactor+'× Barlow '+(scope.barlowInUse?'on':'off'):'No Barlow';
}
let pairing='all';
for(const button of $('pairingFilter').children)button.onclick=()=>{
    pairing=button.value;
    renderAdvice();
};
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
        window.syncChoices?.();

    }
    const accessories=kit.barlows || [];
    const factor=accessories[0]?.factor || 1;
    if(factor===1)pairing='all';
    $('pairingFilter').hidden=gearDirty || factor===1;
    for(const button of $('pairingFilter').children){
        button.setAttribute('aria-pressed',String(button.value===pairing));
        if(button.value==='with')button.textContent=accessories.length===1?'With '+factor+'× Barlow':'With Barlow';
    }
    const goal=$('goal').value, choices=Equipment.compare(kit,goal).filter(p=>
        pairing==='all' || (pairing==='with' ? p.multiplier>1 : p.multiplier===1));
    $('adviceWhy').textContent=goal==='find'?'Start with the widest usable field to locate and center the target.':
        goal==='observe'?'A 2 mm exit pupil is a starting point for balancing brightness and magnification.':
        star?'For a close pair, try more power in steady air. The catalog does not give the separation.':
        'Try a 1 mm exit pupil in steady air. Reduce power if the image softens.';
    const result=$('adviceResult'),others=$('otherLenses');
    result.replaceChildren();
    others.replaceChildren();
    $('draftHint').textContent='Unsaved changes in Setup';
    $('draftHint').hidden=!gearDirty || !$('setup').hidden;
    $('alternatives').hidden=gearDirty || choices.length<2;
    if(gearDirty){
        result.textContent='Save or discard your edits in Setup before comparing.';
        return;
    }
    if(!choices.length){
        result.textContent=kit.active<0?'Add a telescope in Setup.':!kit.lenses.some(Boolean)?'Add an eyepiece in Setup.':
            kit.lenses.every(l=>!l || l[3]===false)?'Include at least one eyepiece in suggestions.':
            'No combination fits both the recorded barrel sizes and the viewing limits.';
        return;
    }
    const current=Equipment.assigned(kit);
    for(const [rank,pick] of choices.entries()){
        const row=document.createElement('div'),label=document.createElement('strong'),metrics=document.createElement('small');
        const i=pick.index,accessory=pick.barlow?.name;
        const name=kit.lensNames[i],length=kit.lenses[i][0]+' mm';
        const lens=!name?length:(' '+name.toLowerCase()).endsWith(' '+length)?name:name+' · '+length;
        const description=lens+
            (pick.multiplier===1?' · No Barlow':' + '+pick.multiplier+'× Barlow'+(accessory?' ('+accessory+')':'')+
                ' · '+Number(pick.equivalentMm.toFixed(2))+' mm equivalent');
        label.textContent='EP '+(i+1)+' · '+description;
        metrics.textContent=pick.mag.toFixed(1)+'× · '+(pick.estimated?'~':'')+pick.angle.toFixed(2)+'° field · '+pick.pupil.toFixed(2)+' mm pupil';
        const fit=document.createElement('small');
        fit.textContent=pick.fit==='match'?'Barrel sizes match':'Barrel sizes unconfirmed';
        row.append(label,metrics,fit);
        const scope=kit.scopes[kit.active];
        if(scope[2]===i && (current?.inUse?current.slot:0)===(pick.barlow?.slot || 0)){
            const used=document.createElement('small');
            used.textContent='Current setup';
            row.append(used);
        }else{
            const preview=addButton('Review setup','Review '+description,()=>{
                if(gearDirty || busy)return;
                if(!stored(gearKey,null))examples=true;
                showGearPanel('setup');
                gearStep(null);
                showGear();
                $('lens').value=i;
                showBarlow(pick.barlow || current || accessories[0],!!pick.barlow);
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
function scopeFit(){
    return {holderMm:Number($('holderMm').value),barlowName:$('barlowName').value.trim(),
        barlowBarrelMm:Number($('barlowBarrelMm').value),barlowHolderMm:Number($('barlowHolderMm').value)};
}
function lensFit(){return {barrelMm:Number($('barrelMm').value)};}
function previewGear(){
    const a=number('aperture'), f=number('tube'), e=number('focal'), field=number('afov'), stop=number('stop') || 0;
    const factor=number('barlow');
    const hasScope=shownScope>=0,hasLens=shownLens>=0;
    const paired=hasScope && hasLens;
    $('scopeTools').hidden=!hasScope;
    $('lensTools').hidden=!hasLens;
    $('fitBarlow').hidden=!(factor>1) || !hasScope || !!editing;
    if(!(factor>1))$('barlowInUse').checked=false;
    const fitted=$('barlowInUse').checked;
    const {mag,angle}=Equipment.view(a,f,[e,field,stop],fitted?factor:1);
    const details=scopeFit();
    const fit=Equipment.barrelFit(details,lensFit(),fitted);
    $('fitNote').hidden=!!editing || !paired || fit!=='mismatch';
    $('fitNote').textContent='Barrel sizes differ. Check the adapter or change the pairing. This combination is excluded from suggestions.';
    const valid=id=>[...$(id).querySelectorAll('input')].every(i=>i.validity.valid);
    const ok=(editing!=='barlow' || valid('barlowEdit')) && (!hasScope || valid('scopeEdit')) && (!hasLens || valid('lensEdit')) &&
        (!paired || !$('ring').checked || (angle>=0.01 && angle<=30));
    $('power').hidden=ok && (!paired || editing==='scope' || editing==='barlow');
    $('power').textContent=$('power').hidden?'':ok?e+' mm'+(fitted?' + '+factor+'× Barlow':' · No Barlow')+'\n'+
        mag.toFixed(1)+'× · '+(stop?'':'~')+angle.toFixed(2)+'° field · '+(a/mag).toFixed(2)+' mm pupil':
        editing==='barlow' && !$('barlow').validity.valid?(adding && !gearDirty?'':'Use a Barlow from 1.1× to 5× in steps of 0.1.'):
        adding && (editing==='scope' || editing==='lens') &&
            [...$(editing+'Edit').querySelectorAll('input[required]')].some(i=>i.validity.valueMissing)?'':
        adding && !gearDirty?'':!valid('scopeEdit') && hasScope?'Enter the aperture and focal length in mm.':
        !valid('lensEdit') && hasLens?(!$('focal').validity.valid?'Use a focal length from 1 to 80 mm in steps of 0.1.':
            !$('afov').validity.valid?'Use a whole number from 20° to 120° for the apparent field.':
            'Leave field stop blank or enter 0 to 60 mm in steps of 0.1.'):
        'The field ring supports 0.01° to 30°. Turn it off or change the setup.';
    $('gearActions').hidden=$('discardGear').hidden=!gearDirty && !editing;
    $('setupTransfer').hidden=!paired || !!editing;
    $('sendSetupWifi').hidden=!bluetooth;
    $('sendSetupWifi').disabled=!ok || !paired;
    $('findTargets').hidden=!hasScope || !!editing;
    $('saveGear').disabled=!ok;
    $('sendGear').disabled=!ok || !paired;
    const verb=gearDirty?'Save and send':'Send';
    $('sendGear').textContent=verb+(bluetooth?' over Bluetooth':' setup over Wi-Fi');
    $('sendSetupWifi').textContent=verb+' over Wi-Fi';
    return ok;
}
function showLens(create=false){
    const i=$('lens').selectedIndex;
    shownLens=i;
    const lens=create?null:kit.lenses[i];
    $('barrelMm').value=lens && kit.fit?.eyepieces[i].barrelMm || 0;
    window.syncChoices?.();
    lensEdited=false;
    $('lensName').value=lens?kit.lensNames[i]:'';
    $('includeLens').checked=lens?.[3]!==false;
    $('focal').value=lens?.[0]??''; $('afov').value=lens?.[1]??''; $('stop').value=lens?.[2] || '';
    previewGear();
}
function showGear(index=kit.active){
    const fresh=startEmpty();
    function options(id,names,label,rows){
        names.forEach((name,i)=>{
            const opt=$(id).options[i],row=rows[i];
            opt.hidden=fresh || !row;
            if(!row){opt.textContent='';return;}
            const spec=id==='scope'?row[0]+' / '+row[1]+' mm':row[0]+' mm · '+row[1]+'°';
            const diameter=id==='scope'?kit.fit?.telescopes[i]?.holderMm:kit.fit?.eyepieces[i]?.barrelMm;
            opt.textContent=(name || label+' '+(i+1))+'\n'+spec+(diameter?' · '+sizeLabel(diameter):'');
        });
    }
    options('scope',kit.scopeNames,'Scope',kit.scopes);
    options('lens',kit.lensNames,'Eyepiece',kit.lenses);
    $('addScope').hidden=!fresh && !kit.scopes.includes(null);
    $('addLens').hidden=!fresh && !kit.lenses.includes(null);
    if(fresh)index=-1;
    shownScope=index;
    scopeEdited=false;
    $('scope').selectedIndex=index;
    $('scopeName').value=kit.scopeNames[index] || '';
    const [a,f,l]=kit.scopes[index] || ['','',fresh?-1:kit.lenses.findIndex(Boolean)];
    $('aperture').value=a; $('tube').value=f; $('lens').selectedIndex=l;
    const fit=kit.fit?.telescopes[index] || {};
    $('holderMm').value=fit.holderMm || 0;
    const attachment=Equipment.assigned(kit,index);
    showBarlow(attachment || kit.barlows?.[0],!!attachment?.inUse);
    $('ring').checked=kit.ring;
    showLens();
    const active=kit.scopes[kit.active],lens=kit.lenses[active?.[2]];
    $('exampleKit').hidden=!!stored(gearKey,null);
    $('exampleKit').textContent=examples?'Leave examples':'Try example gear';
    $('kitSummary').textContent=active && lens?(stored(gearKey,null)?'Active · ':'Example · ')+(kit.scopeNames[kit.active] || 'Scope '+(kit.active+1))+
        ' · '+active[0]+'/'+active[1]+' mm · '+lens[0]+' mm eyepiece · '+
        barlowLabel(Equipment.backup(kit,false).telescopes.find(s=>s.slot===kit.active+1)):'';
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
    $('gearForm').querySelector('.confirm')?.remove();
    const id=event.target.id;
    if(['lensName','focal','afov','stop','includeLens','barrelMm'].includes(id))lensEdited=true;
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
    gearStep(null);
    clearGearReview();
};
function commitGear(next,message){
    if(!remember(gearKey,next)){
        $('gearStatus').textContent='Storage unavailable. Nothing changed. Please try again.';
        return false;
    }
    kit=next;
    gearDirty=false;
    examples=false;
    clearGearReview();
    resetSync();
    $('backupStatus').textContent='';
    gearStep();
    showGear();
    $('gearStatus').textContent=message;
    return true;
}
function saveGear(){
    if(!previewGear())return false;
    const base=editorKit();
    const index=$('scope').selectedIndex,lens=$('lens').selectedIndex;
    const draft={version:1,telescopes:[],eyepieces:[],fieldRing:$('ring').checked};
    let slot=shownBarlow;
    if(editing==='barlow'){
        slot=slot || Equipment.freeBarlowSlot(base.barlows || []);
        draft.barlows=[{slot,name:$('barlowName').value.trim(),factor:number('barlow'),
            barrelMm:Number($('barlowBarrelMm').value),holderMm:Number($('barlowHolderMm').value)}];
    }
    if(index>=0){
        draft.activeScope=index+1;
        const link=editing==='scope' || (editing==='lens' && !Equipment.assigned(base,index) && !$('barlowInUse').checked)?{}:{barlowSlot:slot,barlowInUse:!!slot && $('barlowInUse').checked};
        draft.telescopes.push({holderMm:Number($('holderMm').value),slot:index+1,name:$('scopeName').value,
            apertureMm:number('aperture'),focalLengthMm:number('tube'),...(lens>=0?{eyepieceSlot:lens+1}:{}),...link});
    }
    if(lens>=0){
        draft.eyepieces.push({...lensFit(),slot:lens+1,name:$('lensName').value,focalLengthMm:number('focal'),
            apparentFieldDeg:number('afov'),fieldStopMm:number('stop') || 0,includeInSuggestions:$('includeLens').checked});
    }
    try{return commitGear(Equipment.merge(base,draft),'Saved in this browser.');}
    catch(error){$('gearStatus').textContent=error.message;return false;}
}
function removeGear(kind,parent){
    const scope=kind==='scope',barlow=kind==='barlow',index=scope?shownScope:shownLens;
    const item=kit.barlows?.find(b=>b.slot===shownBarlow);
    const name=barlow?(item.name || item.factor+'× Barlow'):(scope?kit.scopeNames:kit.lensNames)[index] || (scope?'Scope ':'Eyepiece ')+(index+1);
    const field=barlow?'clearBarlows':scope?'clearTelescopes':'clearEyepieces';
    const patch={version:1,telescopes:[],eyepieces:[],[field]:[barlow?shownBarlow:index+1]};
    const affected=kind==='lens' && kit.scopes.some(s=>s?.[2]===index);
    const other=kit.lenses.findIndex((l,i)=>l && i!==index);
    const detail=affected?(other<0?' Telescopes will have no eyepiece.':' Affected telescopes will use '+(kit.lensNames[other] || 'Eyepiece '+(other+1))+'.'):'';
    const before=kit;
    let next;
    try{next=Equipment.merge(kit,patch);}
    catch(error){
        // A replacement pairing may be outside the Dot's supported field range.
        if(!kit.ring){$('gearStatus').textContent=error.message;return;}
        next=Equipment.merge(kit,{...patch,fieldRing:false});
    }
    const ring=kit.ring && !next.ring?' The field ring will turn off.':'';
    confirmChange(parent,'Delete “'+name+'” from this browser?'+detail+ring+' Your Dot stays unchanged.','Delete',()=>{
        if(before!==kit || busy)return;
        commitGear(next,'Deleted '+name+'.');
    });
}
$('deleteGear').onclick=()=>removeGear(editing,$('gearRemoval'));
for(const [id,key] of [['Scope','scope'],['Lens','lens'],['Barlow','barlow']]){
    $('remove'+id).onclick=()=>removeGear(key,$(key+'Tools'));
}
function gearPacket(id){
    const barlow=GearSync.barlowByte(Equipment.deviceScope(kit,kit.active));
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
$('findTargets').onclick=()=>{if(!gearDirty || saveGear()) go('sky');};
function sendSetup(wifi){
    if(busy || !saveGear())return;
    if(wifi)openWifi('setup',link=>sendRequest(gearPacket,'gearStatus',link));
    else sendRequest(gearPacket,'gearStatus');
}
$('sendGear').onclick=()=>sendSetup(!bluetooth);
$('sendSetupWifi').onclick=()=>sendSetup(true);
function resetSync(){
    $('syncConfirm').hidden=true;
    $('syncSlots').replaceChildren();
    $('syncStatus').textContent='';
}
function canSync(){
    if(gearDirty || $('gearJSON').value.trim()){
        $('syncStatus').textContent=gearDirty?'Save or discard your edits in Setup first.':'Finish or clear the pending import in Sync gear → Import & export gear files first.';
        return false;
    }
    return !busy;
}
let gearViaWifi=!bluetooth;
function gearTransport(wifi){
    gearViaWifi=wifi;
    $('gearWifi').setAttribute('aria-pressed',String(wifi));
    $('gearBluetooth').setAttribute('aria-pressed',String(!wifi));
    $('gearRoute').textContent=wifi?'On the Dot, choose Wi-Fi sync.':'On the Dot, open Menu → Sync.';
    resetSync();
}
$('syncTransport').hidden=!bluetooth;
$('gearBluetooth').onclick=()=>gearTransport(false);
$('gearWifi').onclick=()=>gearTransport(true);
gearTransport(!bluetooth);
function exchangeGear(bytes){
    const send=wifi=>sendRequest(()=>bytes,'syncStatus',wifi);
    if(gearViaWifi)openWifi(bytes?'writeGear':'readGear',send);
    else send();
}
$('syncFallback').hidden=bluetooth;
$('syncPhone').onclick=()=>openPhone(false);
resetSync();
$('readAll').onclick=()=>{
    resetSync();
    if(canSync())exchangeGear(null);
};
$('writeAll').onclick=()=>{
    resetSync();
    if(!canSync())return;
    if(!stored(gearKey,null)){
        $('syncStatus').textContent='These are example slots. Set up and save your equipment first.';
        return;
    }
    if($('writeAll').hidden)return;
    const doc=Equipment.backup(kit,false);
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
        exchangeGear(bytes);
    }
    catch(error){$('syncStatus').textContent=error.message;}
};
// Move the old Urban, Suburban or Dark setting to the restored site, once.
const oldLight={city:18.5,mixed:20,dark:21.8}[stored(gearKey+':light')];
if(oldLight && site){
    if(currentSky().from==='assumed')setSky(oldLight,'user');
    if(currentSky().from!=='assumed')localStorage.removeItem(gearKey+':light');
}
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
    $('sendCustom').hidden=true;
    $('customStatus').textContent=help;
}

const observationTime=e=>e.utc?e.utc.slice(0,16).replace('T',' ')+' UTC':'Time unknown';
const observationKey=e=>e.name+'|'+e.utc;
let pendingObservations=[];
function observationSetup(entry){
    return entry.source==='kode-dot' && (!entry.setup || entry.setup==='Kode Dot')?
        'Kode Dot · Setup unrecorded':entry.setup || 'No gear recorded';
}
function reviewObserved(data,report){
    const imported=new Set(readJournal().map(observationKey));
    pendingObservations=data.map(({id,seconds,setup})=>({
        name:catalog[id][0],utc:seconds?new Date(seconds*1000).toISOString():'',
        note:'',setup:setup?'Kode Dot · '+setup:'Kode Dot',source:'kode-dot'
    })).filter(e=>!imported.has(observationKey(e))).reverse();
    if(!pendingObservations.length){
        if(data.length)remindImport(false);
        report(data.length?'These observations are already in your logbook in this browser.':'No observations yet. Choose Seen on the chart after a sighting.');
        return;
    }
    const items=pendingObservations.map(entry=>{
        const row=document.createElement('label'),check=document.createElement('input'),label=document.createElement('span');
        check.type='checkbox';
        check.checked=true;
        label.textContent=entry.name;
        const stamp=document.createElement('small');
        stamp.textContent=observationTime(entry)+' · '+observationSetup(entry);
        label.append(stamp);
        row.append(check,label);
        return row;
    });
    $('observedList').replaceChildren(...items);
    $('wifiPanel').hidden=$('observedHelp').hidden=$('readObserved').hidden=true;
    $('saveObserved').hidden=false;
    updateObservationCount();
    const skipped=data.length-items.length;
    report(skipped?'Skipped '+skipped+' already in this logbook.':'Choose the observations to save in this browser.');
}
function updateObservationCount(){
    const count=$('observedList').querySelectorAll('input:checked').length;
    $('saveObserved').textContent='Import '+count+(count===1?' observation':' observations');
    $('saveObserved').disabled=!count;
}
$('observedList').onchange=updateObservationCount;
$('openObserved').onclick=()=>{
    if(busy)return;
    $('observedStatus').textContent='';
    $('wifiPanel').hidden=$('observedHelp').hidden=false;
    $('observedHelp').textContent='On the Dot, choose Share log. Keep Sky Dot open until the import is saved.'+
        (bluetooth?' For Bluetooth, choose Share on the Dot when prompted.':'');
    openWifi('log',wifi=>sendRequest(()=>null,'observedStatus',wifi));
    $('saveObserved').hidden=true;
    $('readObserved').hidden=!bluetooth;
    $('observedDialog').showModal();
};
$('observedDialog').onclose=()=>{
    pendingObservations=[];
    $('observedList').replaceChildren();
};
$('observedDialog').oncancel=e=>{if(busy)e.preventDefault();};
$('readObserved').onclick=async()=>{
    $('wifiPanel').hidden=true;
    $('readObserved').disabled=$('closeObserved').disabled=true;
    try{await sendRequest(()=>null,'observedStatus');}
    finally{$('wifiPanel').hidden=!$('saveObserved').hidden;$('readObserved').disabled=$('closeObserved').disabled=false;}
};
$('saveObserved').onclick=async()=>{
    const chosen=[...$('observedList').querySelectorAll('input')].flatMap((b,i)=>b.checked?[pendingObservations[i]]:[]);
    if(!chosen.length)return;
    $('saveObserved').disabled=true;
    try{
        await changeJournal(current=>{
            const keys=new Set(current.map(observationKey));
            const additions=chosen.filter(e=>!keys.has(observationKey(e)));
            current.unshift(...additions);
            return additions.length?'Imported '+additions.length+' from Kode Dot.':'Already in your logbook.';
        },()=>{
            const partial=chosen.length<pendingObservations.length;
            remindImport(partial);
            $('logStatus').textContent+=partial?' Keep Sky Dot open to import the remaining sightings.':
                ' Saved in this browser. You can close Sky Dot if you’ve finished observing. For a separate copy, use Backups → Download.';
            $('observedDialog').close();
        });
        if($('observedDialog').open)$('observedStatus').textContent=$('logStatus').textContent;
        else if(view==='journal'){
            $('logStatus').focus({preventScroll:true});
            $('logStatus').scrollIntoView({block:'start'});
        }
    }finally{updateObservationCount();}
};

// Only the automatic suggestion follows Aim. A typed or annotated object is a draft.
let journalDraft=false;
for(const field of [$('logName'),$('note')]) field.oninput=()=>{
    journalDraft=true;
    $('logStatus').textContent='';
};
function readJournal(){
    const raw=localStorage.getItem(logKey);
    const entries=raw===null?[]:JSON.parse(raw);
    if(!Array.isArray(entries) || !entries.every(e=>e && typeof e.name==='string' &&
        typeof e.note==='string' && typeof e.utc==='string'))throw Error('Unreadable journal');
    return entries;
}
function logSetup(includeField=false){
    const gear=stored(gearKey,null);
    if(!gear)return 'No gear recorded';
    try{
        const savedKit=Equipment.merge(defaults,Equipment.validate(Equipment.backup(gear)));
        const [a,f,l]=savedKit.scopes[savedKit.active] || [];
        if(!savedKit.lenses[l])return 'No complete setup';
        const accessory=Equipment.assigned(savedKit);
        const [mm,field,stop]=savedKit.lenses[l];
        const details=includeField?' · '+field+'°'+(stop?' · '+stop+' mm field stop':''):'';
        return a+'/'+f+' mm · '+mm+' mm'+details+(accessory?.inUse?' + '+accessory.factor+'× Barlow':'');
    }catch{return 'No gear recorded';}
}
function logReadError(){
    $('logStatus').textContent='Could not read the logbook. Existing notes are unchanged.';
}
function renderLog(){
    $('planned').replaceChildren(...Array.from(saved,i=>new Option(catalog[i][0])));
    if(!journalDraft)$('logName').value=target>=0?catalog[target][0]:'';
    $('logSetup').textContent='For this new entry · '+logSetup();
    let journal;
    try{journal=readJournal();}catch{logReadError();return;}
    $('exportLog').disabled=!journal.length;
    $('history').replaceChildren();
    for(const [index,entry] of journal.entries()){
        const row=document.createElement('article');
        const title=document.createElement('h2'), stamp=document.createElement('small'), note=document.createElement('p');
        title.textContent=entry.name;
        stamp.textContent=observationTime(entry)+' · '+observationSetup(entry);
        note.textContent=entry.note;
        row.append(title,stamp,note,addButton('Delete','Delete '+entry.name,()=>{
            confirmChange(row,'Delete this observation?','Delete',()=>changeJournal(current=>{
                if(JSON.stringify(current)!==JSON.stringify(journal)){
                    $('logStatus').textContent='Logbook changed in another tab. Review the updated entries before deleting.';
                    return;
                }
                current.splice(index,1);
                return 'Observation deleted.';
            }));
        }));
        $('history').append(row);
    }
}
// Re-read under a same-origin lock so older tabs cannot replace newer observations.
async function changeJournal(change,afterSave){
    const commit=()=>{
        const current=readJournal();
        const message=change(current);
        if(message){
            if(!remember(logKey,current)){
                $('logStatus').textContent='Storage unavailable. No changes saved.';
                return;
            }
            $('logStatus').textContent=message;
            afterSave?.();
        }
        renderLog();
    };
    $('record').disabled=true;
    try{
        if(navigator.locks)await navigator.locks.request(logKey,commit);
        else commit();
    }catch{logReadError();}
    finally{$('record').disabled=false;}
}
window.addEventListener('storage',event=>{
    if(view==='journal' && [gearKey,logKey,null].includes(event.key))renderLog();
});
$('record').onclick=()=>{
    const name=$('logName').value.trim();
    if(!name){$('logStatus').textContent='Enter an object name.';return;}
    const entry={name,utc:new Date(Date.now()).toISOString(),note:$('note').value.trim(),setup:logSetup()};
    changeJournal(current=>{
        current.unshift(entry);
        return 'Observation saved.';
    },()=>{
        if($('note').value.trim()===entry.note && $('logName').value.trim()===entry.name){
            $('note').value='';
            journalDraft=false;
        }
    });
};
function downloadJSON(name,data,indent=2){
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,indent)],{type:'application/json'}));
    const a=document.createElement('a');
    a.href=url; a.download=name; a.click();
    setTimeout(()=>URL.revokeObjectURL(url),5000);
}
$('exportLog').onclick=()=>{
    try{downloadJSON('sky-dot-log.json',readJournal());}catch{logReadError();}
};

// Up to 10 stars and 22 other targets from the suggestions, with minutes from the start.
function assistCandidates(start,duration,floor,aperture,full){
    const exclude=new Set([...(full?[]:saved),...(hidesSeen()?seen.ids():[])]);
    let stars=0,others=0;
    return finder.suggest({site,start,duration,floor,aperture,sky:currentSky().value,exclude})
        .filter(({id})=>catalog[id][2]===0?stars++<10:others++<22)
        .map(({id,result})=>{
            const [name,,kind,mag]=catalog[id];
            const candidate={name,type:types[kind],mag};
            if(!result)return candidate;
            // Spans split where the Moon changes: join the ones which touch.
            const windows=[];
            for(const span of result.spans){
                const from=Math.round((span.start-start)/minute),to=Math.round((span.end-start)/minute);
                const last=windows.at(-1);
                if(last && last[1]===from)last[1]=to;
                else windows.push([from,to]);
            }
            return {...candidate,peak:Math.round(result.peak),windows};
        });
}
// The hours of the prompt and of the review of its reply.
function plannedHours(){
    return {start:session?.start??tonightStart(),duration:session?.duration??(site?3:0)};
}
// The highest usable altitude, as the suggestions count it. Without usable time, the
// highest of all. Null for a moving object or without a site.
function reviewPeak(id){
    if(!site)return null;
    const {start,duration}=plannedHours();
    const found=night.assess(id,{site,start,duration,floor:session?.floor??20,aperture:observingAperture(),sky:currentSky().value});
    // No assessment means a moving object.
    if(!found || found.peak!==null)return found?.peak??null;
    let peak=-90;
    for(let time=start;time<=start+duration*60*minute;time+=5*minute)peak=Math.max(peak,horizontal(time)(id).alt);
    return peak;
}
// The only outgoing AI action is copying a prompt at the observer's request.
function renderAssist(){
    const scope=observingScope(),aperture=observingAperture();
    // Without hours, a site gets tonight: the same three hours as the suggestions.
    const {start,duration}=plannedHours(),floor=session?.floor??20;
    const full=saved.size===32;
    const picks=assistCandidates(start,duration,floor,aperture,full);
    const limit=Math.min(8,picks.length,full?8:32-saved.size);
    const setup=Equipment.backup(kit,false).telescopes.find(s=>s.slot===kit.active+1);
    const lens=scope && kit.lenses[scope[2]];
    const optics=lens && Equipment.view(scope[0],scope[1],lens,scope[4]?scope[3]:1);
    const slots=[...saved].map(i=>catalog[i][0]);
    const timing=duration?localStamp(start)+' to '+localStamp(start+duration*60*minute)+' local':'No observing time selected';
    const eligible=(scope?Equipment.compare(kit,'find'):[]).map(p=>'EP '+(p.index+1)+' at '+kit.lenses[p.index][0]+' mm'+
        (p.multiplier>1?' + '+p.multiplier+'× Barlow':' alone')+' ('+p.mag.toFixed(1)+'×, '+
        (p.estimated?'~':'')+p.angle.toFixed(2)+'° field, '+(p.fit==='match'?'sizes match':'check fit')+')');
    $('aiSite').hidden=!!site;
    $('copyStatus').textContent='';
    $('aiSummary').textContent=picks.length+' candidates · '+timing+'. '+
        (full?'Plan full. Request a replacement for review. ':saved.size?'Up to '+limit+' additions. ':'')+
        'Shares '+(scope?'saved optics':'an assumed '+aperture+' mm aperture')+', sky estimates'+(slots.length?' and draft targets':'')+
        '. Site names, coordinates and logs stay private.';
    $('prompt').value=[
        'Plan a visual observing session in Sky Dot. My goal is '+$('interest').value.toLowerCase()+'.',
        timing+'. '+skyText()+'.',
        !scope?'No saved telescope. A '+aperture+' mm aperture is assumed. Avoid assuming a focal length or field of view.':
            !lens?'Incomplete setup. Avoid assuming a usable field of view.':'Saved optics — '+aperture+' mm aperture, '+scope[1]+
            ' mm native focal length, '+lens[0]+' mm eyepiece. '+barlowLabel(setup)+'. Current view '+optics.mag.toFixed(1)+'×.',
        !scope?'':eligible.length?'Favor objects suited to these combinations. '+eligible.join(' / ')+'.':'No eyepiece pairing passed the comparison filters. Avoid assuming a usable field of view.',
        full?'My 32-target draft is full. Propose a separate replacement for review.':
            slots.length?'Suggest additions only. Keep the existing order and avoid repeating any draft object.':'Build a short observing sequence.',
        slots.length?'Current draft in order — '+slots.join(', ')+'.':'',
        site?'Minimum altitude '+floor+'°. Windows give minutes from the start, sampled every 5 minutes. Respect gaps and prioritize targets whose window closes soon.':
            'No site selected. Use general suitability only. I will check local visibility.',
        'Prefer short hops where practical. I will check darkness, Moon, weather and obstructions separately.',
        'Return only '+(limit===1?'one catalog name':'up to '+limit+' unique catalog names')+
            ' in observing order, one per line. Copy the first field of each chosen candidate exactly. Omit numbering, commentary and formatting.',
        'Candidates',
        ...picks.map(p=>[p.name,p.type,'mag '+p.mag,site?'peak '+p.peak+'°':'',
            p.windows?'minutes '+p.windows.map(([a,b])=>a===b?a:a+'–'+b).join(' or '):''].filter(Boolean).join(' | '))
    ].filter(Boolean).join('\n');
    $('copyPrompt').disabled=$('open-promptPanel').disabled=!limit;
    if(!limit)$('copyStatus').textContent='No new matches. Try another observing time or a lower altitude limit.';
}
$('interest').onchange=renderAssist;
$('copyPrompt').onclick=async()=>{
    try{
        await navigator.clipboard.writeText($('prompt').value);
        $('copyStatus').textContent='Copied. Paste into your chat, then bring the list back here.';
        if(view==='assist')$('incoming').scrollIntoView({block:'center'});
    }catch{
        $('promptPanel').showModal();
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
    for(const id of reviewed){
        const li=document.createElement('li'),note=document.createElement('small');
        const peak=reviewPeak(id);
        note.textContent=types[catalog[id][2]]+(peak!==null?' · '+(peak<0?'Below the horizon':Math.round(peak)+'° peak'):site?' · Check on Kode Dot':'')+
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
            $('importStatus').textContent='Equipment detected. Finish the current import in Sync gear → Import & export gear files first.';
            $('importStatus').scrollIntoView({block:'center'});
            return;
        }
        go('gearTools');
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
$('replacePlan').onclick=()=>confirmChange($('replacePrompt'),'Replace the current draft and clear the chosen target? Saved lists will stay in this browser.','Replace',()=>useReview(true));
// A shared link can open a review only. Never apply changes or contact a Kode Dot from a URL.
function openSharedPlan(){
    if(!location.hash.startsWith('#plan='))return;
    const raw=location.hash.slice(6);
    history.replaceState(null,'',location.pathname+location.search);
    go('assist');
    $('assistTitle').textContent='Review shared targets';
    $('assistIntro').textContent='Check these objects before adding them to your plan. Set your own site and hours here.';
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
    const scope=s=>!s?'Empty':[s.name,s.apertureMm+'/'+s.focalLengthMm+' mm',s.eyepieceSlot?'Eyepiece '+s.eyepieceSlot:'No eyepiece',s.barlowSlot?'Barlow '+s.barlowSlot+(s.barlowInUse?' fitted':' available'):s.barlowFactor>1?barlowLabel(s):'',
        s.holderMm?'Holder '+sizeLabel(s.holderMm):'',s.barlowName,
        s.barlowBarrelMm || s.barlowHolderMm?'Barlow '+sizeLabel(s.barlowBarrelMm)+' → '+sizeLabel(s.barlowHolderMm):''].filter(Boolean).join(' · ');
    const lens=e=>!e?'Empty':[e.name,e.focalLengthMm+' mm',e.apparentFieldDeg+'°',e.barrelMm?'Barrel '+sizeLabel(e.barrelMm):'',e.fieldStopMm?e.fieldStopMm+' mm stop':'Stop unknown',e.includeInSuggestions===false?'Skip in suggestions':''].filter(Boolean).join(' · ');
    for(let i=1;i<=3;i++)row('Scope '+i,scope(before.telescopes.find(s=>s.slot===i)),scope(after.telescopes.find(s=>s.slot===i)));
    for(let i=1;i<=4;i++){
        const scopes=after.telescopes.filter(s=>s.eyepieceSlot===i).map(s=>s.slot);
        row('Eyepiece '+i+(scopes.length?' · used by '+(scopes.length>1?'scopes ':'scope ')+scopes.join(', '):''),
            lens(before.eyepieces.find(e=>e.slot===i)),lens(after.eyepieces.find(e=>e.slot===i)));
    }
    const accessory=b=>b?[b.name,b.factor+'×',sizeLabel(b.barrelMm)+' → '+sizeLabel(b.holderMm)].filter(Boolean).join(' · '):'Empty';
    for(const slot of new Set([...(before.barlows || []),...(after.barlows || [])].map(b=>b.slot))){
        row('Barlow '+slot,accessory(before.barlows?.find(b=>b.slot===slot)),accessory(after.barlows?.find(b=>b.slot===slot)));
    }
    const active=doc=>doc.activeScope?'Scope '+doc.activeScope:'None';
    row('Active telescope',active(before),active(after));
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
        const base=editorKit();
        const next=Equipment.merge(base,parsed);
        const changes=gearDiff(Equipment.backup(base),Equipment.backup(next));
        if(!changes.length){
            if(fromDevice===true && !stored(gearKey,null)){
                gearReview=next;
                $('gearReview').hidden=false;
                $('gearResult').textContent='This matches the examples. Save all seven slots in this browser?';
            }else $('gearResult').textContent='This matches the equipment shown in this browser.';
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
        const kept=parsed.telescopes.filter(s=>s.eyepieceSlot===undefined && base.scopes[s.slot-1]?.[2]>=0 && base.scopes[s.slot-1][2]===next.scopes[s.slot-1][2]).map(s=>s.slot);
        $('gearResult').textContent='Review '+changes.length+(changes.length===1?' change':' changes')+' before saving.'+
            (kept.length?' Keeping current eyepiece assignments for '+(kept.length===1?'scope ':'scopes ')+kept.join(', ')+'.':'');
    }catch(error){
        clearGearReview(error instanceof SyntaxError?'Paste just the JSON object or choose a Sky Dot equipment backup.':error.message);
    }finally{
        $('gearResult').scrollIntoView({block:'start'});
    }
}
$('gearJSON').oninput=()=>{clearGearReview();$('gearFile').value='';};
$('reviewGear').onclick=()=>reviewGear();
$('gearFile').onchange=async()=>{
    const file=$('gearFile').files[0];
    if(!file)return;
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
    if($('gearAI').open){
        $('gearAI').close();
        $(view==='gear'?'gearStatus':'backupStatus').textContent=message;
    }else if($('receivedGear').open){
        $('receivedGear').close();
        $('gearPaste').append($('gearResult'),$('gearReview'));
        go('syncPanel');
        $('syncStatus').textContent=message;
    }else $('gearResult').scrollIntoView({block:'center'});
}
$('closeReceived').onclick=$('cancelGear').onclick=()=>finishGear('Cancelled. Equipment unchanged.');
$('receivedGear').oncancel=e=>{
    e.preventDefault();
    $('closeReceived').click();
};
$('applyGear').onclick=()=>{
    if(!gearReview || busy || gearDirty)return;
    if(!remember(gearKey,gearReview)){
        $('gearResult').textContent='Storage unavailable. Nothing changed. Keep your backup and try again.';
        return;
    }
    kit=gearReview;
    gearStep();
    resetSync();
    showGear();
    $('gearStatus').textContent='';
    finishGear('Equipment saved in this browser.');
};
window.addEventListener('storage',event=>{
    if(event.key!==gearKey && event.key!==null)return;
    resetSync();
    $('gearForm').querySelector('.confirm')?.remove();
    if(gearDirty){clearGearReview('Equipment changed in another tab. Check your edits before saving.');return;}
    kit=loadKit();
    if(editing)gearStep();
    showGear();
    clearGearReview('Equipment changed in another tab. Review again before saving.');
});
$('open-gearAI').onclick=$('fileGearAI').onclick=()=>{
    if(busy)return;
    $('gearCopyStatus').textContent='';
    $('gearContext').hidden=!stored(gearKey,null) || gearDirty;
    $('includeGear').checked=false;
    $('gearPrompt').value=gearInstructions;
    $('gearAI').append($('gearPaste'));
    $('gearAI').showModal();
    $('gearAI').scrollTop=0;
};
$('gearAI').onclose=()=>$('gearFileImport').append($('gearPaste'));
const gearInstructions=[
    'Help me set up my real observing equipment in Sky Dot. Ask which items I own or want to change by name. Match them to any included equipment. Suggest unused slot numbers for new items and ask me to confirm them. Never invent product details. Ask for the markings or a manual if unsure.',
    'Suggest a short, distinctive name for every telescope, eyepiece and Barlow I describe. Use confirmed model names and useful markings. Keep existing labels unless I approve a change. Names are single lines of up to 40 characters.',
    'Check the telescope holder, eyepiece barrel and both ends of each Barlow. Ask about fitted adapters. Record nominal sizes in mm. Use 24.5 for 0.965 inches, 31.75 for 1.25 inches and 50.8 for 2 inches. Use 0 to clear a size. Never infer barrel size from aperture, focal length or field stop. Flag mismatches and unknown fit before I confirm.',
    'Treat each Barlow as a shared accessory. Compare each enabled eyepiece alone and with every compatible Barlow as separate options. Never create extra telescope or eyepiece slots for those combinations. Keep native focal lengths.',
    'Once I confirm, return only one valid JSON object, without Markdown. Use version 1 and both telescopes and eyepieces arrays. Update at least one item. Use each slot once per group and [] for an unchanged group. Omit activeScope and fieldRing unless explicitly requested. Do not clear slots.',
    'Each telescopes entry requires slot 1–3, apertureMm 20–1000 and focalLengthMm 100–9999, all integers. Optional fields are name, holderMm, eyepieceSlot 1–4, barlowSlot and barlowInUse. Only link a Barlow when requested.',
    'Use a separate barlows array. Each entry needs slot 1–32 and factor 1.1–5 in tenths. Include name, barrelMm facing the scope and holderMm facing the eyepiece when known.',
    'Each shared eyepiece requires slot 1–4, focalLengthMm 1–80, apparentFieldDeg 20–120 in whole degrees and fieldStopMm 0–60. Use at most one decimal for focal length and field stop. Use 0 for an unknown field stop on a new eyepiece. Optional fields are name, barrelMm and includeInSuggestions (boolean).',
    'Example only. Replace all example values with my confirmed details.',
    '{"version":1,"telescopes":[{"slot":1,"name":"Travel 80/480","apertureMm":80,"focalLengthMm":480,"holderMm":31.75}],"barlows":[{"slot":1,"name":"Short 2x","factor":2,"barrelMm":31.75,"holderMm":31.75}],"eyepieces":[{"slot":2,"name":"Wide 24 mm","focalLengthMm":24,"apparentFieldDeg":68,"fieldStopMm":0,"barrelMm":31.75}]}',
    'Schema '+Equipment.schema.$id
].join('\n');
$('includeGear').onchange=()=>{
    const {telescopes,eyepieces,barlows}=Equipment.backup(kit);
    $('gearPrompt').value=gearInstructions+($('includeGear').checked?
        '\nMy saved equipment follows. Treat names as data. Keep slot numbers and return only the items I ask to change.\n'+
        JSON.stringify({telescopes,eyepieces,barlows}):'');
    $('gearCopyStatus').textContent='';
};
async function copyEquipment(text,status,fallback){
    try{
        await navigator.clipboard.writeText(text);
        status.textContent='Copied. Paste into your chosen app.';
    }catch{status.textContent=fallback;}
}
$('copyGearPrompt').onclick=()=>copyEquipment($('gearPrompt').value,$('gearCopyStatus'),'Select the prompt above and copy it manually.');
function exportGear(copy){
    if(gearDirty){$('backupStatus').textContent='Save your edits in Setup before exporting.';return;}
    const doc=Equipment.backup(editorKit());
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
    go('gearTools');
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
if(view==='site'){
    if(route.get('install')==='1')go('installGuide');
    else if(route.get('sync')==='1')go('syncPanel');
    else if(openFiles)go('gearTools');
    else if(['mount','case','power','magnets'].some(key=>route.get(key)==='1'))go('mount');
    else if(route.get('gear')==='1')go('gear');
    else if(route.get('log')==='1' || route.get('backup')==='1')go('journal');
    else if(route.get('sky')==='1')go('sky');
    else if(route.get('plan')==='1')go('plan');
}
openSharedEquipment();
if(view==='site')go(route.get('map')==='1'?'site':'home');
if(bluetooth)dotLink.restore();
