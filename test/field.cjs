// SPDX-License-Identifier: GPL-3.0-only
const {chromium}=require('playwright');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const url=process.env.COMPANION_URL||'http://127.0.0.1:8765/';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME});
 try {
    for(const width of [320,390,430]){
        const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true});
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
        const p=await ctx.newPage(),errors=[];
        p.on('pageerror',err=>errors.push(err.message));
        p.setDefaultTimeout(15000);
        const tap=s=>p.locator(s).first().click();
        const fill=(id,val)=>p.fill('#'+id,String(val));
        const shot=async label=>{
            assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),label);
            await p.screenshot({path:'build-sim/phone-'+label+'-'+width+'.png'});
        };
        await p.goto(new URL('?map=1',url).href);
        await p.waitForFunction(()=>navigator.serviceWorker.controller);
        await fill('pair','40.42,-3.70');
        await tap('#set');
        await tap('[data-go=gear]');
        await tap('#exampleKit');
        await p.click('#scopeChoices [value="1"]');
        await p.click('#lensChoices [value="2"]');
        await tap('#editScope');
        await fill('aperture',19);
        assert(await p.isDisabled('#sendGear'));
        await fill('aperture',90);
        await fill('tube',625);
        await tap('#saveGear');
        await tap('#editLens');
        await fill('focal',12.5);
        await fill('afov',62);
        await fill('stop',11);
        await tap('#ring');
        assert.match(await p.textContent('#power'),/50.0× · 1.01°/);
        await shot('gear');
        await tap('#saveGear');
        await tap('#sendGear');
        await p.locator('#gearStatus').filter({hasText:'Applied'}).waitFor();
        const gear=Buffer.from(await p.evaluate(()=>window.bytes));
        assert.equal(gear.length,18);
        fs.writeFileSync('build-sim/from-gear.bin',gear);
        await tap('#findTargets');
        assert(await p.isVisible('#sky'));
        await tap('nav [data-go=plan]');
        await tap('#listOptions summary');
        await tap('#openList');
        const chooseSky=async value=>{
            await tap('nav [data-go=site]');
            await tap('#changeSky');
            await p.click('#skyChoices [data-sky="'+value+'"]');
            await tap('nav [data-go=plan]');
            await tap('#listOptions summary');
            await tap('#openList');
        };
        await chooseSky('18.5');
        await tap('nav [data-go=site]');
        await p.locator('#tonightTitle').filter({hasText:'with your 90 mm'}).waitFor();
        await chooseSky('21.8');
        await tap('nav [data-go=sky]');
        for(let i=0;i<4;i++)await tap('#later');
        assert.match(await p.textContent('#when'),/12-24 03:00 UTC/);
        assert.equal(await p.inputValue('#hours'),'4');
        assert.equal(await p.evaluate(()=>packet(1,{ids:[],target:-1,time:true}).getUint32(10,true)),1798066800);
        await shot('later');
        await tap('#now');
        await tap('#sky [data-go=custom]');
        await fill('customName','Test J2000');
        await fill('ra',360);
        await fill('dec',24.117);
        assert(await p.isDisabled('#sendCustom'));
        await fill('ra',56.75);
        assert.match(await p.textContent('#customPosition'),/Altitude/);
        await shot('custom');
        await tap('#sendCustom');
        await p.locator('#customStatus').filter({hasText:'Applied'}).waitFor();
        const custom=Buffer.from(await p.evaluate(()=>window.bytes));
        assert.equal(custom.length,24);
        fs.writeFileSync('build-sim/from-custom.bin',custom);
        await tap('nav [data-go=site]');
        await tap('nav [data-go=plan]');
        await tap('#toolsToggle');
        await tap('#toolLinks [data-go=journal]');
        await fill('logName','M45');
        await fill('note','Blue-white stars');
        await tap('#record');
        await shot('log');
        const download=p.waitForEvent('download');
        await tap('#exportLog');
        const log=JSON.parse(fs.readFileSync(await (await download).path(),'utf8'));
        assert.equal(log[0].name,'M45');
        assert(!('site' in log[0]));
        await ctx.setOffline(true);
        await p.reload();
        await tap('nav [data-go=gear]');
        assert.equal(await p.inputValue('#tube'),'625');
        await tap('nav [data-go=site]');
        await tap('nav [data-go=plan]');
        await tap('#toolsToggle');
        await tap('#toolLinks [data-go=journal]');
        assert.match(await p.textContent('#history'),/Blue-white stars/);
        await tap('#history button');
        await tap('#history .confirm button');
        await p.waitForFunction(()=>!document.querySelector('#history article'));
        assert.equal(await p.locator('#history article').count(),0);
        assert.deepEqual(errors,[]);
        await ctx.close();
        console.log(width+' px · equipment, conditions, custom position, log export and offline recovery passed');
    }
 } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
