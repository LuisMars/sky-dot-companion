// SPDX-License-Identifier: GPL-3.0-only
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url=process.env.COMPANION_URL||'http://127.0.0.1:8765/';
const link=url+'#plan='+encodeURIComponent(JSON.stringify(['M45','M42','Sirius']));
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME});
 try{
 for(const width of [320,390,430]){
    const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,timezoneId:'Europe/Madrid'});
    await ctx.addInitScript(()=>{
        Date.now=()=>Date.parse('2026-12-23T23:00:00Z');
        const service={async getCharacteristic(uuid){
            if(uuid.startsWith('814d2291')) return {async writeValueWithResponse(v){
                window.bytes=[...new Uint8Array(v.buffer)];
                window.tag=v.getUint32(2,true).toString(16).padStart(8,'0');
            }};
            return {async readValue(){return new TextEncoder().encode(window.tag+' applied');}};
        }};
        Object.defineProperty(navigator,'bluetooth',{value:{
            async requestDevice(){return {gatt:{async connect(){return {async getPrimaryService(){return service;}};}}};}
        }});
        Object.defineProperty(navigator,'clipboard',{value:{async writeText(text){window.copied=text;}}});
    });
    let p=await ctx.newPage();
    const errors=[];
    p.on('pageerror',err=>errors.push(err.message));
    p.setDefaultTimeout(7500);
    const tap=s=>p.locator(s).first().click();
    const shot=async label=>{
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),label);
        await p.screenshot({path:'build-sim/assist-'+label+'-'+width+'.png'});
    };
    await p.goto(new URL('?map=1',url).href);
    await p.waitForFunction(()=>navigator.serviceWorker.controller);
    assert.equal(await p.getAttribute('html','data-theme'),'day');
    await p.fill('#pair','40.42,-3.70');
    await tap('#set');
    await shot('site');
    assert(await p.isHidden('#sendSite'));
    await tap('#linkStatus');
    await tap('#homeSiteSend');
    await tap('#sendSite');
    await p.waitForFunction(()=>document.querySelector('#siteReply').textContent.includes('Applied'));
    assert(await p.isVisible('#firstHop'));
    const bytes=Buffer.from(await p.evaluate(()=>window.bytes));
    assert.equal(bytes.length,16);
    assert.equal(bytes[1],1);
    assert.equal(bytes.readInt16LE(6),4042);
    assert.equal(bytes.readInt16LE(8),-370);
    assert.equal(bytes.readUInt16LE(14),65535);
    await tap('#siteToPlan');
    await shot('build');
    await tap('#planWithAI');
    await tap('#copyPrompt');
    const text=await p.evaluate(()=>window.copied);
    assert.match(text,/M45/);
    assert(!/40\.42|-3\.70|4042|latitude|longitude/.test(text));
    await shot('prompt');
    // Candidates are tonight's suggestions, without seen objects unless they are shown.
    assert.match(text,/minutes \d/);
    const candidates=()=>p.evaluate(()=>$('prompt').value.split('\nCandidates\n')[1].split('\n').map(line=>line.split(' | ')[0]));
    const offered=await candidates();
    assert.deepEqual(offered,await p.evaluate(()=>{
        const {value:sky}=currentSky();
        const list=finder.suggest({site,start:defaultStart(),duration:3,floor:20,aperture:200,sky,exclude:seen.ids()});
        let stars=0,others=0;
        return list.filter(o=>catalog[o.id][2]===0?stars++<10:others++<22).map(o=>catalog[o.id][0]);
    }));
    await p.evaluate(name=>{seen.mark(planner.resolve([name])[0]);renderAssist();},offered[0]);
    assert(!(await candidates()).includes(offered[0]));
    await p.evaluate(()=>{localStorage.setItem(storageKey+':hideSeen','0');renderAssist();});
    assert((await candidates()).includes(offered[0]));
    await p.evaluate(()=>{localStorage.removeItem(storageKey+':hideSeen');localStorage.removeItem(storageKey+':seen');renderAssist();});
    const reply=await p.locator('#incoming').boundingBox();
    assert(reply.y>=0 && reply.y+reply.height<await p.evaluate(()=>innerHeight-60));
    for(const bad of ['M42, NGC 1976','M42, <img onerror=alert()>','HIP55203','M42, something unknown',Array(33).fill('M42').join(',')]){
        await p.fill('#incoming',bad);await tap('#checkPlan');
        assert(await p.isHidden('#acceptPlan'));
        assert.equal(await p.evaluate(()=>saved.size),0);
    }
    await p.fill('#incoming','1. M 42\n2. Pleiades');
    await tap('#checkPlan');
    assert.equal(await p.locator('#reviewTargets li').count(),2);
    // The review shows the highest altitude in the hours of the prompt, as the suggestions do.
    const peaks=await p.evaluate(()=>['M42','M45'].map(name=>{
        const id=planner.resolve([name])[0];
        let peak=-90;
        for(let m=0;m<=180;m+=5)peak=Math.max(peak,planner.horizontal(tonightStart()+m*60000,site)(id).alt);
        return Math.round(peak)+'° peak';
    }));
    const notes=await p.locator('#reviewTargets small').allTextContents();
    assert(notes.every((note,i)=>note.includes(peaks[i]) && !note.includes('preview')),notes+' / '+peaks);
    // Both count usable time only: Vega is highest before dark, M13 is never usable.
    if(width===390){
        const found=await p.evaluate(()=>{
            applyHours({start:new Date(2026,11,23,17).getTime(),duration:3,floor:20});
            go('assist');
            $('incoming').value='Vega, M13';
            $('checkPlan').click();
            const hourly=name=>{
                const id=planner.resolve([name])[0];
                let peak=-90;
                for(let m=0;m<=180;m+=5)peak=Math.max(peak,planner.horizontal(session.start+m*60000,site)(id).alt);
                return Math.round(peak);
            };
            const usable=night.assess(planner.resolve(['Vega'])[0],{...session,site,aperture:200,sky:currentSky().value}).peak;
            const notes=[...document.querySelectorAll('#reviewTargets small')].map(e=>e.textContent);
            const result={notes,usable:Math.round(usable),vega:hourly('Vega'),m13:hourly('M13')};
            applyHours(null);
            return result;
        });
        assert(found.usable<found.vega,JSON.stringify(found));
        assert(found.notes[0].includes(' · '+found.usable+'° peak'),JSON.stringify(found));
        assert(found.notes[1].includes(' · '+found.m13+'° peak'),JSON.stringify(found));
        await p.evaluate(()=>{go('assist');});
        await p.fill('#incoming','1. M 42\n2. Pleiades');
        await tap('#checkPlan');
    }
    // Explore's preview does not move tonight.
    const tonight=await p.evaluate(()=>{renderAssist();return $('prompt').value;});
    const previewed=await p.evaluate(()=>{hours.value='2';renderAssist();const text=$('prompt').value;hours.value='0';return text;});
    assert.equal(previewed,tonight);
    await tap('#appendPlan');
    assert.deepEqual(await p.evaluate(()=>[...saved].map(i=>catalog[i][0])),['M42','M45']);
    await tap('#listOptions summary');
    await tap('#listAction');
    await tap('#browseLists');
    await tap('#lists [data-go=assist]');
    await p.fill('#incoming','Sirius');
    await tap('#checkPlan');
    await tap('#replacePlan');
    await tap('#replacePrompt [aria-label=Cancel]');
    assert.equal(await p.evaluate(()=>saved.size),2);
    await tap('#theme');
    await ctx.setOffline(true);
    await p.reload();
    assert.equal(await p.getAttribute('html','data-theme'),'night');
    assert.equal(await p.inputValue('#pair'),'');
    await shot('night');
    await p.goto(link);
    await p.waitForFunction(()=>document.querySelectorAll('#reviewTargets li').length===3);
    assert.equal(await p.evaluate(()=>saved.size),0);
    assert.equal(await p.evaluate(()=>!!window.bytes),false);
    assert.equal(await p.evaluate(()=>location.hash),'');
    await tap('#theme');
    await shot('review');
    await tap('#appendPlan');
    assert.deepEqual(await p.evaluate(()=>[...saved].map(i=>catalog[i][0])),['M45','M42','Sirius']);
    assert.deepEqual(errors,[]);
    await ctx.close();
    console.log(width+' px · site transfer, theme, prompt, import, offline link and draft protection passed');
 }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
