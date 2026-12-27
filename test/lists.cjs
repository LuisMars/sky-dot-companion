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
            // A redraw caused only by the clock keeps the keyboard and a row just marked.
            await p.evaluate(()=>{saved.clear();updateSiteActions();});
            await p.locator('#tonightList [aria-label^="Add "]:enabled').first().waitFor();
            const redraw=async()=>{
                await p.evaluate(()=>{
                    window.old=document.querySelector('#tonightList .object:last-child');
                    const later=Date.now()+16*60000;
                    Date.now=()=>later;
                    updateSiteActions();
                });
                await p.waitForFunction(()=>!window.old.isConnected);
            };
            const marked=(await names())[1];
            await tap('#tonightList [aria-label="Seen '+marked+'"]');
            const hiddenText=await p.innerText('#hiddenCount');
            await redraw();
            assert.equal(await p.evaluate(()=>document.activeElement.ariaLabel),'Undo '+marked,'focus');
            assert.equal(await p.locator('#tonightList [aria-label="Seen '+marked+'"],#tonightList [aria-label="Add '+marked+'"]').count(),0);
            assert.match(await rows.nth(1).innerText(),/Marked as seen/);
            assert.equal(await p.innerText('#hiddenCount'),hiddenText);
            const other=await p.locator('#tonightList [aria-label^="Add "]').nth(2).getAttribute('aria-label');
            await p.locator('#tonightList [aria-label="'+other+'"]').focus();
            await redraw();
            assert.equal(await p.evaluate(()=>document.activeElement.ariaLabel),other,'focus on a button');
            await tap('#tonightList [aria-label="Undo '+marked+'"]');
            // A marked object which is then logged loses its Seen button.
            await tap('#tonightList [aria-label="Seen '+marked+'"]');
            await tap('#hideSeen');
            await p.waitForFunction(name=>document.querySelector('#tonightList [aria-label="Seen '+name+'"][aria-pressed=true]'),marked);
            await p.evaluate(name=>{
                localStorage.setItem(logKey,JSON.stringify([{name,note:'',utc:new Date().toISOString()}]));
                dispatchEvent(new Event('sky-save'));
            },marked);
            await p.locator('#tonightList .object').filter({hasText:'In your logbook'}).waitFor({timeout:3000});
            assert.equal(await p.locator('#tonightList [aria-label="Seen '+marked+'"]').count(),0);
            await p.evaluate(()=>{localStorage.removeItem(logKey);localStorage.removeItem(storageKey+':seen');});
            await tap('#hideSeen');
            // A failed save or an Add all with nothing to add moves no focus later.
            const painted=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>setTimeout(done,50))));
            const stays=async label=>{
                await p.focus('#pair');
                await p.evaluate(()=>{saved.clear();for(let i=0;saved.size<32;i++)saved.add(i);updateSiteActions();});
                await painted();
                assert.equal(await p.evaluate(()=>document.activeElement.id),'pair',label);
                await p.evaluate(()=>{saved.clear();updateSiteActions();});
                await painted();
            };
            await painted();
            for(const button of await p.locator('#tonightList [aria-label^="Seen "]').all())
                await p.locator('#tonightList [aria-label^="Seen "]').first().click();
            await tap('#addTonight');
            await stays('Add all which added nothing');
            await p.evaluate(()=>{
                localStorage.setItem(storageKey+':seen',JSON.stringify(catalog.map(o=>o[0])));
                dispatchEvent(new Event('sky-save'));
            });
            await shows('#tonightEmpty','You’ve seen everything');
            await p.evaluate(()=>{window.setItem=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw Error('full');};});
            await tap('#tonightAction');
            await p.evaluate(()=>{Storage.prototype.setItem=window.setItem;});
            await stays('a failed save');
            await p.evaluate(()=>{localStorage.removeItem(storageKey+':seen');dispatchEvent(new Event('sky-save'));});
            await rows.first().waitFor();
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
        {
            // A clock which the test can move, from a winter midday.
            const ctx=await browser.newContext({viewport:{width:320,height:844},timezoneId:'Europe/Madrid',serviceWorkers:'block'});
            await ctx.addInitScript(()=>{window.now=Date.parse('2027-01-07T12:00:00Z');Date.now=()=>window.now;});
            const p=await ctx.newPage(), errors=[];
            p.setDefaultTimeout(6000);
            p.on('pageerror',e=>errors.push(e.message));
            await p.goto(new URL('?map=1',url).href);
            const tap=sel=>p.locator(sel).first().click();
            const rows=p.locator('#tonightList .object');
            const names=()=>p.locator('#tonightList .object>div').evaluateAll(nodes=>nodes.map(n=>n.firstChild.textContent));
            // The list is drawn after the next paint.
            const drawn=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>setTimeout(done))));
            const again=async()=>{await p.evaluate(()=>updateSiteActions());await drawn();};
            const focused=()=>p.evaluate(()=>document.activeElement.ariaLabel || document.activeElement.id);
            await tap('nav [data-go=site]');
            await p.fill('#pair','40.42, -3.70');
            await tap('#set');
            await rows.first().waitFor();
            const midday=await names();
            // An hour previewed in Explore does not move tonight.
            await tap('nav [data-go=sky]');
            await tap('#later');
            await tap('nav [data-go=site]');
            await drawn();
            assert.deepEqual(await names(),midday);
            await p.evaluate(()=>applyHours(null));

            // After dark the start follows the clock: the pages and messages stay.
            await p.evaluate(()=>{window.now=Date.parse('2027-01-07T20:01:00Z');});
            await again();
            const first=await rows.count();
            await tap('#moreTonight');
            await tap('#tonightList [aria-label^="Add "]');
            await drawn();
            const message=await p.innerText('#tonightStatus');
            assert.match(message,/^Added /);
            const open=await rows.count();
            await p.evaluate(()=>{
                window.reads=0;
                const ids=seen.ids;
                seen.ids=()=>(window.reads++,ids());
                window.now+=16*60000;
            });
            await again();
            assert.equal(await p.evaluate(()=>window.reads),1,'seen objects are read once per render');
            assert.equal(await rows.count(),open);
            assert.equal(await p.innerText('#tonightStatus'),message);
            await tap('#moreTonight');
            assert.equal(await rows.count(),open+8);
            assert(open>first);

            // With hidden objects shown, one in the logbook says so.
            const [logged]=await names();
            await p.evaluate(name=>{
                localStorage.setItem(logKey,JSON.stringify([{name,note:'',utc:'2027-01-01T20:00:00Z'}]));
                localStorage.setItem(hideKey,'0');
                dispatchEvent(new Event('sky-save'));
            },logged);
            await p.locator('#tonightList .object',{hasText:'In your logbook'}).first().waitFor();
            assert.equal(await p.locator('#tonightList [aria-label="Seen '+logged+'"]').count(),0);
            assert.equal(await p.locator('#tonightList .object',{hasText:'In your logbook'}).count(),1);
            assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
            await p.locator('#tonightList .object',{hasText:'In your logbook'}).evaluate(row=>row.scrollIntoView({block:'center'}));
            await p.screenshot({path:'build-sim/web-logbook-320.png'});

            // Everything seen: Show seen objects hands focus to the list.
            await p.evaluate(()=>{
                localStorage.removeItem(logKey);localStorage.removeItem(hideKey);
                localStorage.setItem(storageKey+':seen',JSON.stringify(catalog.map(o=>o[0])));
                dispatchEvent(new Event('sky-save'));
            });
            await p.locator('#tonightEmpty').filter({hasText:'seen everything'}).waitFor();
            await p.focus('#tonightAction');
            await p.keyboard.press('Enter');
            await rows.first().waitFor();
            assert.match(await focused(),/^(Add|Seen) /);
            // Add all, disabled at 32, hands focus to the list too.
            await p.evaluate(()=>{saved.clear();for(let i=9000;saved.size<31;i++)saved.add(i);});
            await again();
            await p.focus('#addTonight');
            await p.keyboard.press('Enter');
            await p.waitForFunction(()=>document.querySelector('#addTonight').disabled);
            await drawn();
            assert.match(await focused(),/^Seen /);

            // Everything suggested is in the plan.
            await p.evaluate(()=>{
                localStorage.removeItem(storageKey+':seen');
                const all=finder.suggest, few=['M45','M42'].map(n=>planner.resolve([n])[0]);
                finder.suggest=inputs=>{
                    const list=all(inputs).filter(o=>few.includes(o.id));
                    list.first=list.length;
                    return list;
                };
                saved.clear();
                dispatchEvent(new Event('sky-save'));
            });
            await p.waitForFunction(()=>document.querySelectorAll('#tonightList .object').length===2);
            await p.focus('#addTonight');
            await p.keyboard.press('Enter');
            await p.locator('#tonightEmpty').filter({hasText:'Everything we would suggest is in your plan.'}).waitFor();
            assert(await p.isHidden('#tonightAction'));
            assert(await p.isHidden('#addTonight'));
            assert.equal(await focused(),'tonightTitle');
            await p.screenshot({path:'build-sim/web-in-plan-320.png'});
            assert.deepEqual(errors,[]);
            await ctx.close();
            console.log('Tonight against Explore and the clock, logbook, plan and focus passed');
        }
    } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
