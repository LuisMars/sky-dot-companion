// SPDX-License-Identifier: GPL-3.0-only
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const url=process.env.COMPANION_URL||'http://127.0.0.1:8765/';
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
    });
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.setDefaultTimeout(15000);
    const tap=s=>page.locator(s).first().click();
    const names=()=>page.locator('#saved .object>div').evaluateAll(nodes=>nodes.map(n=>n.firstChild.textContent));
    const shot=async label=>{
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),label);
        await page.screenshot({path:'build-sim/session-'+label+'-'+width+'.png'});
    };
    await page.goto(new URL('?map=1',url).href);
    await page.waitForFunction(()=>navigator.serviceWorker.controller);
    await page.fill('#pair','40.42,-3.70');
    await tap('#set');
    await tap('nav [data-go=plan]');
    await tap('#sessionLabel');
    await page.fill('#sessionStart','2027-03-28T02:30');
    await tap('#setSession');
    assert.match(await page.textContent('#sessionProblem'),/valid local/);
    await page.fill('#sessionStart','2026-12-28T22:00');
    await page.click('#sessionHoursChoices [value="6"]');
    await tap('#floorAltChoices [value="30°"]');
    assert.equal(await page.textContent('#sessionProblem'),'');
    await shot('inputs');
    await tap('#setSession');
    await tap('#add');
    assert.equal(await page.inputValue('#hours'),'session');
    assert.match(await page.textContent('#when'),/12-28 21:00 UTC/);
    assert.match(await page.textContent('#summary'),/above 30°/);
    const initial=['Moon','M42','Sirius','M31','M45'];
    for(const name of initial){
        await page.fill('#query',name);
        const add=page.locator('#results [aria-label="Add '+name+'"]').first();
        assert(await add.evaluate(button=>{
            button.focus();
            refresh();
            return button.isConnected && document.activeElement===button;
        }),'A minute tick must preserve the scheduled result');
        await add.click();
    }
    await tap('nav [data-go=plan]');
    assert.deepEqual(await names(),initial);
    assert.equal(await page.getAttribute('#planSite','data-end'),'2026-12-29T04:00');
    assert.match(await page.textContent('#planSite'),/22:00–04:00/);
    assert.match(await page.textContent('.window'),/Moving/);
    assert.match(await page.textContent('#saved'),/\+1d/);
    await tap('#settingFirst');
    assert.equal((await names())[0],'M31');
    await shot('windows');
    await tap('#undoSort');
    assert.deepEqual(await names(),initial);
    await tap('#reorder');
    await tap('[aria-label="Move M42 earlier"]');
    assert.equal((await names())[0],'M42');
    await shot('order');
    await tap('#reorder');
    const order=await names();
    await tap('[aria-label="Set M42 as target"]');
    await tap('#sendAim');
    await page.waitForFunction(()=>document.querySelector('#aimFeedback').textContent.includes('Applied'));
    const bytes=Buffer.from(await page.evaluate(()=>window.bytes));
    assert.equal(bytes.length,16);
    assert.equal(bytes[1],0);
    assert(bytes.subarray(6,14).every(x=>x===0));
    fs.writeFileSync('build-sim/from-aim.bin',bytes);
    await tap('#jumpSend');
    assert.equal(await page.locator('#planTransfer input').count(),0);
    await tap('#send');
    await page.waitForFunction(()=>document.querySelector('#feedback').textContent.includes('Applied'));
    const packet=Buffer.from(await page.evaluate(()=>window.bytes));
    assert.equal(packet[1],0);
    assert(packet.subarray(6,14).every(x=>x===0));
    assert.deepEqual(order,await page.evaluate(bytes=>bytes.map(i=>catalog[i][0]),order.map((_,i)=>packet.readUInt16LE(16+2*i))));
    await tap('#closeTransfer');
    await tap('#plan [data-go=lists]');
    await page.fill('#listName','Winter session');
    await tap('#storeList');
    const list=await page.evaluate(()=>JSON.parse(localStorage.getItem(storageKey))[0]);
    assert.deepEqual(Object.keys(list).sort(),['name','objects','session']);
    assert.deepEqual(list.session,{start:Date.parse('2026-12-28T21:00:00Z'),duration:6,floor:30});
    await ctx.setOffline(true);
    await page.reload();
    await tap('nav [data-go=plan]');
    await tap('#plan [data-go=lists]');
    await tap('[aria-label="Open Winter session"]');
    assert.deepEqual(await names(),order);
    assert.match(await page.textContent('#planSite'),/22:00–04:00/);
    assert.match(await page.textContent('#sessionSummary'),/Set a site/);
    assert.equal(await page.inputValue('#pair'),'');
    assert(await page.isHidden('#sendAim'));
    await tap('#sessionLabel');
    await tap('#clearSession');
    assert(await page.isHidden('#sessionSummary'));
    assert.match(await page.textContent('#listState'),/Unsaved/);
    assert.deepEqual(errors,[]);
    await ctx.close();
    console.log(width+' px · session, DST, windows, order, aim, clock and offline reopening passed');
 }
 await chooseNight(browser);
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});

// Comparing nights inside Observing hours.
async function chooseNight(browser){
 for(const [width,height] of [[320,640],[390,844],[1366,768]]){
    const ctx=await browser.newContext({viewport:{width,height},timezoneId:'Europe/Madrid'});
    await ctx.addInitScript(()=>{Date.now=()=>Date.parse('2026-12-27T18:00:00Z');});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.setDefaultTimeout(15000);
    const tap=s=>page.locator(s).first().click();
    const radios=page.locator('#nightRows input');
    const chosen=()=>page.evaluate(()=>document.querySelector('#nightRows input:checked')?.value);
    const focused=()=>page.evaluate(()=>document.activeElement.value||document.activeElement.id);
    const texts=()=>page.locator('#nightRows label').allInnerTexts().then(all=>all.map(t=>t.replace(/\s+/g,' ').trim()));
    const start=()=>page.inputValue('#sessionStart');
    const open=async()=>{await tap('#sessionLabel');};
    const close=()=>tap('#sessionPanel [data-close]');
    const plan=names=>page.evaluate(names=>{
        saved.clear();
        const ids=typeof names==='number'?catalog.map((_,i)=>i).filter(i=>catalog[i][2]!==1).slice(0,names):planner.resolve(names);
        ids.forEach(i=>saved.add(i));
        renderPlan();
    },names);
    await page.goto(new URL('?map=1',url).href);
    await tap('nav [data-go=plan]');
    await open();
    assert(await page.isVisible('text=Choose a site to compare nights.'));
    assert.equal(await radios.count(),0);
    assert(await page.isHidden('#moreNights'));
    await close();
    await tap('nav [data-go=site]');
    await page.fill('#pair','40.42,-3.70');
    await tap('#set');
    await tap('nav [data-go=plan]');
    await open();
    assert.equal(await radios.count(),14);
    assert.equal((await texts())[0],'Sun 27 Dec');
    assert(await page.isHidden('#nightTargets'),'no counts for an empty plan');
    await close();

    // Opening with a full plan, with nothing sampled yet.
    await plan(32);
    const took=await page.evaluate(()=>{
        const began=performance.now();
        document.getElementById('sessionLabel').click();
        document.getElementById('sessionPanel').getBoundingClientRect();
        return performance.now()-began;
    });
    assert.match((await texts())[0],/of 32/);
    console.log(width+' px · opened with 32 targets in '+Math.round(took)+' ms');
    assert(took<200,'opening took '+took+' ms');
    await close();

    await plan(['M31','M42','M33','M45','M81']);
    await open();
    assert.equal(await start(),'2026-12-27T19:00');
    await page.fill('#sessionStart','2026-12-27T23:00');
    const rows=await texts();
    assert.match(rows[0],/^Sun 27 Dec \d of 5$/);
    assert.match(rows.find(t=>t.startsWith('Thu 7 Jan')),/^Thu 7 Jan \d of 5 New Moon$/);
    assert.notEqual(rows[0].match(/(\d) of/)[1],rows[11].match(/(\d) of/)[1]);
    assert.equal(rows.filter(t=>t.includes('New Moon')).length,1);
    assert.match(await radios.nth(11).getAttribute('aria-label'),/^Thu 7 Jan, \d of 5 targets, New Moon$/);
    assert.equal(await page.locator('#nightRows .nightBar[aria-hidden=true]').count(),14);
    assert.equal(await page.locator('#nights legend').innerText(),'Choose a night');
    assert.match(await page.locator('.nightKey').innerText(),/Dark, no Moon\s+Moon is up/);
    assert.equal(await chosen(),'2026-12-27');

    // Arrow keys choose a night: the date changes, the time and focus stay.
    await radios.first().focus();
    await page.keyboard.press('ArrowDown');
    assert.equal(await chosen(),'2026-12-28');
    assert.equal(await focused(),'2026-12-28');
    assert.equal(await start(),'2026-12-28T23:00');
    await page.keyboard.press('ArrowDown');
    assert.equal(await focused(),'2026-12-29');
    assert(await page.isHidden('#sessionSummary'),'nothing applies before Set hours');

    // Hours and altitude refresh the counts and keep focus on the control.
    const before=await texts();
    await page.locator('#floorAltChoices [value="45°"]').focus();
    await page.keyboard.press('Enter');
    assert.notDeepEqual(await texts(),before);
    assert.equal(await focused(),'45°');
    await tap('#floorAltChoices [value="20°"]');
    assert.deepEqual(await texts(),before);

    // Before noon, a row means the evening before.
    await page.fill('#sessionStart','2026-12-28T00:30');
    assert.equal(await chosen(),'2026-12-27');
    await tap('#nightRows label:nth-child(3)');
    assert.equal(await start(),'2026-12-30T00:30');
    assert.equal(await chosen(),'2026-12-29');

    // A date outside the list starts the list there. 28 March 2027 is 23 hours long.
    await page.fill('#sessionStart','2027-03-27T23:00');
    assert.equal(await focused(),'2027-03-27T23:00');
    assert.match((await texts())[0],/^Sat 27 Mar/);
    assert.equal(await chosen(),'2027-03-27');
    await tap('#moreNights');
    assert.equal(await radios.count(),28);
    assert.equal(await focused(),'moreNights');
    await tap('#nightRows label:nth-child(20)');
    assert.equal(await radios.count(),28);
    assert.equal(await start(),'2027-04-15T23:00');
    await tap('#nightRows label:nth-child(1)');
    await tap('#sessionHoursChoices [value="4"]');
    await tap('#setSession');
    assert.equal(await page.getAttribute('#planSite','data-end'),'2027-03-28T04:00');
    assert.match(await page.textContent('#planSite'),/23:00–04:00/);

    // Reopening starts from today again, or from the chosen date when it is far.
    await open();
    assert.equal(await radios.count(),14);
    assert.match((await texts())[0],/^Sat 27 Mar/);
    await page.fill('#sessionStart','2026-12-30T22:00');
    assert.match((await texts())[0],/^Sun 27 Dec/);
    await page.fill('#sessionStart','2026-12-27T23:00');

    // Set hours stays in view, and nothing scrolls sideways.
    for(const theme of ['day','night']){
        await page.evaluate(night=>applyTheme(night),theme==='night');
        for(const [place,scroll] of [['top',0],['end',1e5]]){
            await page.evaluate(y=>{document.getElementById('sessionPanel').scrollTop=y;},scroll);
            assert(await page.evaluate(()=>{
                const panel=document.getElementById('sessionPanel'),button=document.getElementById('setSession');
                const box=button.getBoundingClientRect();
                return panel.scrollWidth<=panel.clientWidth && document.documentElement.scrollWidth<=innerWidth &&
                    document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)===button;
            }),theme+' '+place);
            await page.screenshot({path:'build-sim/nights-'+theme+'-'+place+'-'+width+'.png'});
        }
    }
    // A plan of solar system objects has nothing to count.
    await close();
    await plan(['Moon']);
    await open();
    assert.equal((await texts())[0],'Sat 27 Mar');
    assert(await page.isHidden('#nightTargets'));

    // No astronomical darkness.
    await close();
    await tap('nav [data-go=site]');
    await page.fill('#pair','60.00,10.00');
    await tap('#set');
    await tap('nav [data-go=plan]');
    await open();
    await page.fill('#sessionStart','2027-06-20T23:00');
    assert.match((await texts())[0],/No full darkness$/);
    assert.deepEqual(errors,[]);
    await ctx.close();
    console.log(width+' px · night rows, keys, dates and layout passed');
 }
}
