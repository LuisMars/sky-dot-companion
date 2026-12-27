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
            const rows=p.locator('#tonightList .object');
            const names=()=>p.locator('#tonightList .object>div').evaluateAll(nodes=>nodes.map(n=>n.firstChild.textContent));
            const planned=()=>p.evaluate(()=>[...saved].map(i=>catalog[i][0]));
            const option=async id=>{await tap('#listOptions summary');await tap('#'+id);};
            const shows=(sel,text)=>p.locator(sel).filter({hasText:text}).waitFor();
            await tap('nav [data-go=site]');
            assert(await p.isHidden('#tonight'));
            await p.fill('#pair','40.42, -3.70');
            await tap('#set');
            await rows.first().waitFor();
            // No saved gear: a 150 mm telescope and no eyepiece line.
            assert.equal(await p.innerText('#tonightTitle'),'Tonight');
            assert.match(await p.innerText('#tonightGear'),/Assuming a 150 mm telescope\./);
            assert.equal(await p.locator('#tonightList .fit').count(),0);
            assert(await p.isChecked('#hideSeen'));
            const first=await names();
            assert(first.length>0 && first.length<=8);
            await shot('tonight');
            // Add by keyboard. The row leaves the suggestions and the plan keeps its order.
            const add=p.locator('#tonightList [aria-label="Add '+first[0]+'"]');
            await add.focus();
            await p.keyboard.press('Enter');
            await shows('#tonightStatus','Added '+first[0]);
            await p.waitForFunction(name=>!document.querySelector('#tonightList [aria-label="Add '+name+'"]'),first[0]);
            assert.deepEqual(await planned(),[first[0]]);
            assert.match(await p.evaluate(()=>document.activeElement.ariaLabel),/^Add /);
            // Seen keeps the row, with Undo, until the list is rebuilt.
            const before=await names();
            await p.evaluate(()=>{window.backups=0;addEventListener('sky-save',()=>window.backups++);});
            await tap('#tonightList [aria-label="Seen '+before[0]+'"]');
            await shows('#tonightList .object:first-child','Marked as seen');
            assert.equal(await p.innerText('#hiddenCount'),'1 hidden');
            assert.equal(await p.evaluate(()=>window.backups),1);
            await shot('seen');
            await tap('#tonightList [aria-label="Undo '+before[0]+'"]');
            assert.equal(await p.locator('#tonightList [aria-label="Seen '+before[0]+'"]').count(),1);
            assert.equal(await p.innerText('#hiddenCount'),'');
            assert.deepEqual(await p.evaluate(()=>seen.marks()),[]);
            // A failed save says so and leaves the row.
            await p.evaluate(()=>{window.setItem=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw Error('full');};});
            await tap('#tonightList [aria-label="Seen '+before[0]+'"]');
            assert.equal(await p.innerText('#tonightStatus'),'Could not save changes. Check browser storage.');
            assert.equal(await p.locator('#tonightList .object').filter({hasText:'Marked as seen'}).count(),0);
            await p.evaluate(()=>{Storage.prototype.setItem=window.setItem;});
            await tap('#tonightList [aria-label="Seen '+before[0]+'"]');
            // Unchecking shows it again. The choice is remembered.
            await tap('#hideSeen');
            await p.waitForFunction(name=>document.querySelector('#tonightList [aria-label="Seen '+name+'"][aria-pressed=true]'),before[0]);
            assert.equal(await p.evaluate(()=>localStorage.getItem(storageKey+':hideSeen')),'0');
            await tap('#hideSeen');
            await p.waitForFunction(name=>!document.querySelector('#tonightList [aria-label="Seen '+name+'"]'),before[0]);
            // Show more, then add all shown.
            const page=await rows.count();
            await tap('#moreTonight');
            assert.equal(await rows.count(),page+8);
            const shown=await names();
            await tap('#addTonight');
            await shows('#tonightStatus','Added '+shown.length);
            assert.deepEqual(await planned(),[first[0],...shown]);
            // Every telescope view fits at phone width, in both themes.
            await tap('#theme');
            await shot('tonight-night');
            await tap('#theme');
            // At 32 targets nothing more is added.
            await p.evaluate(()=>{for(let i=0;saved.size<31;i++)saved.add(i);updateSiteActions();});
            await p.waitForFunction(()=>document.querySelector('#tonightList [aria-label^="Add "]:enabled'));
            await rows.first().waitFor();
            await tap('#addTonight');
            await shows('#tonightStatus','Added 1. Plan full at 32 targets.');
            await p.waitForFunction(()=>document.querySelector('#addTonight').disabled);
            assert(await p.locator('#tonightList [aria-label^="Add "]').evaluateAll(all=>all.length>0 && all.every(b=>b.disabled)));
            // Saved gear names the telescope and its eyepiece. Hours name the night.
            await p.evaluate(()=>{saved.clear();remember(gearKey,kit);updateSiteActions();});
            await shows('#tonightTitle','Tonight with your 200 mm');
            assert(await p.isHidden('#tonightGear'));
            assert(await p.locator('#tonightList .fit').count()>0);
            await shot('gear');
            await p.evaluate(()=>applyHours({start:Date.parse('2027-01-07T19:00:00Z'),duration:3,floor:20}));
            await shows('#tonightTitle','Thu 7 Jan with your 200 mm');
            // Daylight hours suggest nothing and offer to change them.
            await p.evaluate(()=>applyHours({start:Date.parse('2027-01-07T11:00:00Z'),duration:2,floor:20}));
            await shows('#tonightEmpty','Nothing suitable in these hours.');
            await tap('#tonightAction');
            assert(await p.isVisible('#sessionPanel'));
            await tap('#sessionPanel [data-close]');
            await p.evaluate(()=>applyHours(null));
            await rows.first().waitFor();
            // Everything seen.
            const marks=await p.evaluate(()=>JSON.stringify(seen.marks()));
            await p.evaluate(()=>{
                localStorage.setItem(storageKey+':seen',JSON.stringify(catalog.map(o=>o[0])));
                dispatchEvent(new Event('sky-save'));
            });
            await shows('#tonightEmpty','You’ve seen everything we would suggest tonight.');
            await shot('all-seen');
            await tap('#tonightAction');
            await rows.first().waitFor();
            assert(!await p.isChecked('#hideSeen'));
            await p.evaluate(marks=>{localStorage.setItem(storageKey+':seen',marks);localStorage.removeItem(gearKey);},marks);
            await tap('#hideSeen');
            // Saved sites stay one tap away on a phone.
            await p.fill('#placeName','Roof');
            await tap('#storePlace');
            await tap('#toPlaces');
            assert.equal(await p.evaluate(()=>document.activeElement.ariaLabel),'Use Roof');
            await tap('[aria-label="Delete Roof"]');
            await tap('[aria-label="Delete site"]');
            assert(await p.isHidden('#toPlaces'));
            // A plan from the suggestions, saved as a list.
            await rows.first().waitFor();
            await tap('#addTonight');
            const added=await planned();
            await tap('nav [data-go=plan]');
            await option('listAction');
            assert.equal(await p.locator('#picks,#listSuggestions').count(),0);
            await p.fill('#listName','Winter');
            await tap('#storeList');
            assert.equal(await p.innerText('#planTitle'),'Winter');
            assert.match(await p.innerText('#listState'),/Saved/);
            await option('openList');
            await tap('nav [data-go=plan]');
            await option('openList');
            await tap('#backPlan');
            // Saved: only opening applies. Saving again starts from the save view.
            await tap('#listOptions summary');
            assert(await p.isHidden('#listAction'));
            assert(await p.isHidden('#saveNow'));
            await p.keyboard.press('Escape');
            await tap('#saved [aria-label^="Set "]');
            await option('openList');
            await shot('lists');
            await p.fill('#listName','WINTER');
            await tap('#storeList');
            await tap('#saveBox [aria-label="Cancel"]');
            assert.equal(await p.locator('#library .listRow').count(),1);
            await tap('#backPlan');
            await option('reorder');
            await tap('#saved [aria-label^="Remove "]');
            await tap('#doneOrder');
            await tap('#saveNow');
            await p.fill('#listName','Stars');
            await tap('#storeList');
            assert.equal(await p.innerText('#planTitle'),'Stars');
            await option('openList');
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
            await option('openList');
            const kept=await p.evaluate(()=>JSON.parse(localStorage.getItem(storageKey)).find(l=>l.name==='Winter').objects.map(o=>o[1]));
            await tap('#library [aria-label="Open Winter"]');
            assert.deepEqual(await p.locator('#saved .object>div').evaluateAll(nodes=>nodes.map(n=>n.firstChild.textContent)),kept);
            assert(await p.isHidden('#saved [aria-pressed=true]'));
            assert.match(await p.textContent('#listState'),/Winter/);
            await option('openList');
            await tap('#library [aria-label="Delete Winter"]');
            await tap('#library .confirm [aria-label="Cancel"]');
            await tap('#library [aria-label="Delete Winter"]');
            await tap('#library .confirm [aria-label="Delete"]');
            assert.equal(await p.locator('#library .listRow').count(),1);
            await tap('#backPlan');
            assert.equal(await p.locator('#saved .object').count(),kept.length);
            await option('listAction');
            await tap('#browseLists');
            await tap('#newPlan');
            await tap('#newBox [aria-label="Clear plan"]');
            assert.equal(await p.locator('#saved .object').count(),0);
            assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem(storageKey)).length),1);
            await option('openList');
            await tap('#library [aria-label="Open Stars"]');
            await p.evaluate(()=>localStorage.setItem(storageKey,'{broken'));
            await option('openList');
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
            console.log(width+' px · suggestions, seen, saved lists, offline reopen, storage and cache failure checks passed');
        }
    } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
