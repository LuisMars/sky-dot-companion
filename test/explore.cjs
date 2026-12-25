// SPDX-License-Identifier: GPL-3.0-only
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url=process.env.COMPANION_URL || 'http://127.0.0.1:8765/';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--disable-webgl'],timeout:90000});
 try{
    const p=await browser.newPage({viewport:{width:360,height:800},timezoneId:'Europe/Madrid'});
    p.setDefaultTimeout(60000);
    const errors=[];
    p.on('pageerror',err=>{errors.push(err.message);console.error(err.message);});
    const shot=async label=>p.screenshot({path:'build-sim/sky-filter-'+label+'.png'});
    await p.goto(new URL('?sky=1',url).href);
    await p.waitForFunction(()=>navigator.serviceWorker.controller);
    await p.click('#openFilters');
    assert(await p.isHidden('#altFilter'));
    await p.click('#objectType [value=solar]');
    assert(await p.isHidden('#magFilter'));
    assert.equal(await p.textContent('#applyFilters'),'Show 8 objects');
    await p.click('#skyFilters [data-close]');
    await p.evaluate(()=>{
        setSite(40.42,-3.70,'','Observatory');
        setSchedule({start:Date.parse('2026-12-29T21:30Z'),duration:3,floor:20});
        renderSky();
    });
    await p.click('#openFilters');
    await p.click('#objectType [value=clusters]');
    await p.click('#brightness [value="6"]');
    await p.click('#direction [value=E]');
    await shot('dialog');
    const count=await p.textContent('#applyFilters');
    assert.match(count,/Show [1-9]/);
    await p.click('#applyFilters');
    assert.equal(await p.textContent('#summary'),count.slice(5));
    assert(await p.isHidden('#chart'));
    await shot('list');
    await p.click('#toggleChart');
    assert(await p.isVisible('#chart'));
    assert.equal(await p.evaluate(()=>chartMatches.size),8);
    await shot('highlights');
    await p.click('#toggleChart');
    const check=async()=>p.evaluate(()=>{
        const at=horizontal(previewTime());
        const hits=skyMatches(skyFilters,'',at);
        return hits.map(({i})=>{
            const {alt,az}=at(i);
            return [catalog[i][2],catalog[i][3],alt,(az*180/Math.PI+360)%360];
        });
    });
    const first=await check();
    assert(first.length>0 && first.every(([kind,mag,alt,az])=>[2,3].includes(kind)&&mag<=6 && alt>=20 && az>=45 && az<135));
    await p.click('#later');
    const later=await check();
    assert.notDeepEqual(first,later);
    assert(later.every(([,mag,alt,az])=>mag<=6 && alt>=20 && az>=45 && az<135));
    await p.click('#scheduled');
    await p.fill('#query','M42');
    assert.equal(await p.locator('#results .object').count(),0);
    await p.click('#clearFilters');
    assert(await p.isVisible('#results [aria-label="Add M42"]'));
    await p.click('#clearQuery');
    await p.context().setOffline(true);
    for(const width of [320,1366]){
        await p.setViewportSize({width,height:width===320?640:800});
        await p.click('#openFilters');
        await p.click('#objectType [value=nebulae]');
        await shot('choose-'+width);
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
           $('skyFilters').scrollWidth<=$('skyFilters').clientWidth &&
           [...document.querySelectorAll('#skyFilters button')].every(b=>b.scrollWidth<=b.clientWidth)));
        await p.click('#applyFilters');
        await shot('results-'+width);
        assert(await p.isVisible('[aria-label="Add M42"]'));
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        await p.click('#clearFilters');
    }
    assert.deepEqual(errors,[]);
    console.log('Explore passed for catalog, sky filters, time, search, reset, offline and phone/desktop layout');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
