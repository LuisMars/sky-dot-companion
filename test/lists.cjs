// SPDX-License-Identifier: GPL-3.0-only
// Run with the static companion preview available. No Bluetooth device needed.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url=process.env.COMPANION_URL||'http://127.0.0.1:8765/';
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROME});
    try{
        for(const width of [320,390,430]){
            const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true});
            const errors=[];
            await ctx.addInitScript(()=>{Date.now=()=>Date.parse('2026-12-23T23:00:00Z');});
            async function open(){
                const page=await ctx.newPage();
                page.setDefaultTimeout(6000);
                page.on('pageerror',e=>errors.push(e.message));
                await page.goto(new URL('?map=1',url).href);
                await page.waitForFunction(()=>document.querySelector('#offline').textContent.includes('Ready offline'));
                await page.locator('header img').evaluate(img=>img.decode());
                return page;
            }
            let p=await open();
            const tap=sel=>p.locator(sel).first().click();
            async function shot(name){
                assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
                await p.screenshot({path:'build-sim/web-'+name+'-'+width+'.png'});
            }
            await shot('ready');
            await tap('nav [data-go=plan]');
            await tap('#plan [data-go=lists]');
            assert(await p.isVisible('#pickSite'));
            assert(await p.isHidden('#saveBox'));
            await tap('#pickSite');
            await p.fill('#pair','40.42, -3.70');
            await tap('#set');
            await tap('nav [data-go=plan]');
            await tap('#plan [data-go=lists]');
            await shot('picks');
            assert.equal(await p.locator('#picks .listRow').count(),2);
            await tap('#picks [aria-label="Open Messier objects"]');
            const names=await p.locator('#saved .object>div').evaluateAll(nodes=>nodes.map(n=>n.firstChild.textContent));
            assert(names.length>0 && names.length<=8 && names.every(s=>/^M\d/.test(s)));
            assert(await p.locator('#saved .angle').evaluateAll(nodes=>nodes.every(n=>parseInt(n.textContent)>=20)));
            await tap('#saved button');
            await tap('#plan [data-go=lists]');
            await p.fill('#listName','Winter');
            await tap('#storeList');
            assert.equal(await p.innerText('#planTitle'),'Winter');
            assert.match(await p.innerText('#listState'),/Saved/);
            await tap('#listAction');
            await shot('lists');
            await p.fill('#listName','WINTER');
            await tap('#storeList');
            await tap('#saveBox [aria-label="Cancel"]');
            assert.equal(await p.locator('#library .listRow').count(),1);
            await tap('#picks [aria-label="Open Bright stars"]');
            await tap('#picks [aria-label="Replace"]');
            assert(await p.isHidden('#saved [aria-pressed=true]'));
            await tap('#plan [data-go=lists]');
            await p.fill('#listName','Stars');
            await tap('#storeList');
            assert.equal(await p.innerText('#planTitle'),'Stars');
            await tap('#listAction');
            const stored=await p.evaluate(()=>JSON.parse(localStorage.getItem(storageKey)));
            assert.equal(stored.length,2);
            for(const l of stored){
                assert.deepEqual(Object.keys(l),['name','objects']);
                assert(l.objects.every(o=>o.length===2 && Number.isInteger(o[0]) && typeof o[1]==='string'));
            }
            // Close the tab completely. Reopen with the network disabled.
            await p.close();
            await ctx.setOffline(true);
            p=await open();
            assert.equal(await p.inputValue('#pair'),'');
            await tap('nav [data-go=plan]');
            await tap('#plan [data-go=lists]');
            await tap('#library [aria-label="Open Winter"]');
            assert.deepEqual(await p.locator('#saved .object>div').evaluateAll(nodes=>nodes.map(n=>n.firstChild.textContent)),names);
            assert(await p.isHidden('#saved [aria-pressed=true]'));
            assert.match(await p.textContent('#listState'),/Winter/);
            await tap('#plan [data-go=lists]');
            await tap('#library [aria-label="Delete Winter"]');
            await tap('#library .confirm [aria-label="Cancel"]');
            await tap('#library [aria-label="Delete Winter"]');
            await tap('#library .confirm [aria-label="Delete"]');
            assert.equal(await p.locator('#library .listRow').count(),1);
            await tap('#backPlan');
            assert.equal(await p.locator('#saved .object').count(),names.length);
            await tap('#plan [data-go=lists]');
            await tap('#browseLists');
            await tap('#newPlan');
            await tap('#newBox [aria-label="Clear plan"]');
            assert.equal(await p.locator('#saved .object').count(),0);
            assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem(storageKey)).length),1);
            await tap('#plan [data-go=lists]');
            await tap('#library [aria-label="Open Stars"]');
            await p.evaluate(()=>localStorage.setItem(storageKey,'{broken'));
            await tap('#plan [data-go=lists]');
            assert(await p.isDisabled('#storeList'));
            assert.equal(await p.evaluate(()=>localStorage.getItem(storageKey)),'{broken');
            await p.evaluate(async()=>{
                const key=(await caches.keys()).find(k=>k.startsWith('astrohopper:'));
                await (await caches.open(key)).delete(new URL('catalog.js',location.href));
                checkOffline();
            });
            await p.waitForFunction(()=>document.querySelector('#offline').textContent.includes('Online only'));
            assert.deepEqual(errors,[]);
            await ctx.close();
            console.log(width+' px · suggestions, saved lists, offline reopen, storage and cache failure checks passed');
        }
    } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
