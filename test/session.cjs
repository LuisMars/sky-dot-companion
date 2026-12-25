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
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
