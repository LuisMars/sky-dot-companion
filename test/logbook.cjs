// SPDX-License-Identifier: GPL-3.0-only
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url=process.env.COMPANION_URL || 'http://127.0.0.1:8765/';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--disable-webgl'],timeout:90000});
 try{
    const context=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Europe/Madrid'});
    context.setDefaultTimeout(45000);
    const p=await context.newPage(),q=await context.newPage(),errors=[];
    for(const t of [p,q]){
        t.on('pageerror',err=>errors.push(err.message));
        await t.goto(new URL('?sky=1',url).href);
        await t.waitForFunction(()=>navigator.serviceWorker.controller);
    }
    const journal=async t=>{
        await t.click('#toolsToggle');
        await t.click('#toolLinks [data-go=journal]');
    };
    const plan=()=>p.click('nav [data-go=plan]');
    const aim=async id=>p.click('#pick'+await p.evaluate(id=>planner.resolve([id])[0],id));
    const record=async t=>{
        await t.click('#record');
        await t.waitForFunction(()=>!$('record').disabled && $('note').value==='');
    };
    const snapshot=t=>t.evaluate(()=>JSON.parse(localStorage.getItem(logKey)));
    await journal(q);
    for(const id of ['M42','Sirius']){
        await p.fill('#query',id);
        await p.click('#results [aria-label="Add '+id+'"]');
    }
    await p.click('#reviewPlan');
    await aim('M42');
    await journal(p);
    assert.equal(await p.inputValue('#logName'),'M42');
    await plan();
    await aim('Sirius');
    await journal(p);
    assert.equal(await p.inputValue('#logName'),'Sirius');
    await p.fill('#note','first tab');
    await plan();
    await aim('M42');
    await journal(p);
    assert.equal(await p.inputValue('#logName'),'Sirius');
    await q.fill('#logName','M42');
    await q.fill('#note','second tab');
    await record(p);
    assert.equal((await snapshot(p))[0].setup,'No gear recorded');
    assert.equal(await q.inputValue('#note'),'second tab');
    await record(q);
    const entries=await snapshot(p);
    assert.deepEqual(entries.map(e=>e.name),['M42','Sirius']);
    assert(entries.every(e=>!('site' in e) && e.setup==='No gear recorded'));
    await p.waitForFunction(()=>$('history').childElementCount===2);
    await context.setOffline(true);
    await p.reload();
    await journal(p);
    assert.deepEqual(await snapshot(p),entries);
    await p.screenshot({path:'build-sim/logbook-390.png'});
    await p.click('#history [aria-label="Delete M42"]');
    await p.click('#history .confirm [aria-label=Delete]');
    await q.waitForFunction(()=>$('history').childElementCount===1);
    assert.deepEqual((await snapshot(q)).map(e=>e.name),['Sirius']);
    assert.deepEqual(errors,[]);
    console.log('Logbook passed for aim changes, drafts, absent gear, two tabs, offline reload and deletion');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
