// SPDX-License-Identifier: GPL-3.0-only
// Run against the local preview or set COMPANION_URL to the deployed site.
const {chromium,devices}=require('playwright');
const assert=require('node:assert/strict');
const url=process.env.COMPANION_URL || 'http://127.0.0.1:8765/';
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROME});
    try{
        const errors=[];
        async function phone(permissions=[]){
            const page=await browser.newPage({...devices['Pixel 5'],permissions});
            page.on('pageerror',err=>errors.push(err.message));
            page.setDefaultTimeout(7000);
            return page;
        }
        // Use the browser permission system, including restoring access after a denial.
        const p=await phone();
        await p.goto(new URL('?map=1',url).href);
        await p.click('#locate');
        await p.waitForFunction(()=>document.querySelector('#gps').textContent.includes('blocked'));
        assert.match(await p.textContent('#gps'),/Site controls.*Android Settings/);
        assert.match(await p.textContent('#permission'),/Blocked/);
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        assert.equal(await p.inputValue('#pair'),'');
        await p.context().grantPermissions(['geolocation']);
        await p.context().setGeolocation({latitude:40.4168,longitude:-3.7038,accuracy:27});
        await p.waitForFunction(()=>document.querySelector('#permission').textContent.includes('Allowed'));
        await p.click('#locate');
        await p.waitForFunction(()=>document.querySelector('#pair').value==='40.42, -3.70');
        assert.match(await p.textContent('#gps'),/27 m/);
        await p.context().setGeolocation(null);
        await p.click('#locate');
        await p.waitForFunction(()=>document.querySelector('#gps').textContent.includes('unavailable'));
        assert.match(await p.textContent('#gps'),/Android Location.*Previous site kept/);
        assert.equal(await p.inputValue('#pair'),'40.42, -3.70');
        await p.close();
        console.log('Chrome denial, permission recovery, rounding and unavailable position passed');

        const recovery=await phone(['geolocation']);
        await recovery.context().setGeolocation({latitude:-33.87,longitude:151.21,accuracy:35});
        await recovery.addInitScript(()=>{
            // Simulate a silent denial of the script call. Leave the actual
            // browser-managed permission button and its location event intact.
            navigator.geolocation.getCurrentPosition=(_,fail)=>fail({code:1});
        });
        await recovery.goto(new URL('?map=1',url).href);
        await recovery.click('#locate');
        if(await recovery.evaluate(()=>'HTMLGeolocationElement' in window)){
            await recovery.waitForFunction(()=>document.querySelector('#recover')?.isValid);
            await recovery.tap('#recover');
            await recovery.waitForFunction(()=>document.querySelector('#pair').value==='-33.87, 151.21');
            assert.match(await recovery.textContent('#gps'),/35 m/);
            assert(await recovery.isVisible('#locate'));
            console.log('Browser-managed location after a failed script request passed');
        }
        await recovery.close();

        const q=await phone();
        await q.addInitScript(()=>{
            window.fixes=[];
            Object.defineProperty(navigator,'geolocation',{value:{
                getCurrentPosition(ok,fail,opts){window.fixes.push({ok,fail,opts});}
            }});
            Object.defineProperty(navigator,'bluetooth',{value:{requestDevice(){throw Error('Unexpected Bluetooth request');}}});
        });
        await q.goto(new URL('?map=1',url).href);
        await q.clock.install();
        const tap=()=>q.click('#locate');
        const fail=code=>q.evaluate(c=>fixes.at(-1).fail({code:c}),code);
        const fix=accuracy=>q.evaluate(a=>fixes.at(-1).ok({coords:{latitude:0,longitude:0,accuracy:a}}),accuracy);
        const options=()=>q.evaluate(()=>fixes.map(f=>f.opts));
        assert.deepEqual(await options(),[]);
        await tap();
        await fail(3);
        const [quick,retry]=await options();
        assert.equal(quick.enableHighAccuracy,false);
        assert.equal(retry.enableHighAccuracy,true);
        assert.equal(retry.maximumAge,0);
        assert(retry.timeout>quick.timeout);
        await fix(22);
        assert.equal(await q.inputValue('#pair'),'0.00, 0.00');
        assert(await q.isEnabled('#sendSite'));
        await tap();
        assert(await q.isDisabled('#sendSite'));
        await fail(2);
        await fail(3);
        assert.match(await q.textContent('#gps'),/timed out/);
        assert.equal((await options()).length,4);
        await tap();
        await fix(3600);
        assert.match(await q.textContent('#gps'),/3.6 km/);
        assert.equal(await q.textContent('#locate'),'Improve accuracy');
        await tap();
        assert((await options()).at(-1).enableHighAccuracy);
        await q.fill('#pair','40,42; −3,70');
        await q.click('#set');
        await fix(25);
        assert.equal(await q.inputValue('#pair'),'40.42, -3.70');
        await tap();
        await tap();
        await fix(25);
        assert.match(await q.textContent('#gps'),/cancelled/);
        assert.equal(await q.inputValue('#pair'),'40.42, -3.70');
        await tap();
        await q.clock.fastForward(46000);
        assert.match(await q.textContent('#gps'),/No response/);
        await fix(25);
        assert.equal(await q.inputValue('#pair'),'40.42, -3.70');
        assert(await q.isDisabled('#set'));
        await q.fill('#pair','40.42,-3.70');
        await q.click('#set');
        await tap();
        await q.click('nav [data-go=plan]');
        await fix(25);
        assert.match(await q.textContent('#position'),/40.42° N/);
        await q.close();
        const basic=await phone();
        await basic.addInitScript(()=>Object.defineProperty(navigator,'geolocation',{value:undefined}));
        await basic.goto(new URL('?map=1',url).href);
        assert(await basic.isDisabled('#locate'));
        await basic.fill('#pair','-33.87, 151.21');
        await basic.click('#set');
        assert.match(await basic.textContent('#position'),/33.87° S/);
        assert.deepEqual(errors,[]);
        console.log('Retry, accuracy, cancellation, timeout, late callbacks and manual entry passed');
    } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
