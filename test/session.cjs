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
    const option=async id=>{await page.click('#listOptions summary');await page.click('#'+id);};
    const names=()=>page.locator('#saved .pick').evaluateAll(nodes=>nodes.map(n=>n.firstChild.textContent));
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
    // The Moon, first in the list, has a highest point like any target.
    assert.match(await page.textContent('.window'),/^(Highest \d+° at|Still rising, \d+° at) \d\d:\d\d$/);
    assert.match(await page.locator('#saved .nightBar').first().getAttribute('aria-label'),/\d\d:\d\d to \d\d:\d\d/);
    await option('settingFirst');
    assert.equal((await names())[0],'M31');
    await shot('windows');
    await tap('#undoSort');
    assert.deepEqual(await names(),initial);
    await option('reorder');
    await tap('[aria-label="Move M42 earlier"]');
    assert.equal((await names())[0],'M42');
    await shot('order');
    await tap('#doneOrder');
    const order=await names();
    await tap('#pick'+await page.evaluate(()=>planner.resolve(['M42'])[0]));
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
    await option('listAction');
    await page.fill('#listName','Winter session');
    await tap('#storeList');
    const list=await page.evaluate(()=>JSON.parse(localStorage.getItem(storageKey))[0]);
    assert.deepEqual(Object.keys(list).sort(),['name','objects','session']);
    assert.deepEqual(list.session,{start:Date.parse('2026-12-28T21:00:00Z'),duration:6,floor:30});
    await ctx.setOffline(true);
    await page.reload();
    await tap('nav [data-go=plan]');
    await option('openList');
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
 await planScreen(browser);
 await seasons(browser);
 await chooseNight(browser);
 await otherSites(browser);
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});

// Targets first: the list options menu, editing, bars, verdicts and the Moon line.
async function planScreen(browser){
 for(const [width,height] of [[320,640],[390,844],[900,700],[1366,768]]){
    const ctx=await browser.newContext({viewport:{width,height},timezoneId:'Europe/Madrid'});
    await ctx.addInitScript(()=>{
        window.now=Date.parse('2026-12-27T18:00:00Z');
        Date.now=()=>window.now;
    });
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.setDefaultTimeout(8000);
    const tap=s=>page.locator(s).first().click();
    const open=()=>page.evaluate(()=>document.getElementById('listOptions').open);
    const focused=()=>page.evaluate(()=>document.activeElement.id||document.activeElement.tagName);
    const option=async id=>{await tap('#listOptions summary');await tap('#'+id);};
    const offered=()=>page.locator('#listMenu button:not([hidden])').allTextContents();
    const plan=names=>page.evaluate(names=>{
        saved.clear();
        const ids=typeof names==='number'?catalog.map((_,i)=>i).filter(i=>catalog[i][2]!==1).slice(0,names):planner.resolve(names);
        ids.forEach(i=>saved.add(i));
        renderPlan();
    },names);
    const set=async(time,floor='20°',hours='3')=>{
        await tap('#sessionLabel');
        await page.fill('#sessionStart',time);
        await tap('#sessionHoursChoices [value="'+hours+'"]');
        await tap('#floorAltChoices [value="'+floor+'"]');
        await tap('#setSession');
    };
    // What is shown under each target, up to the next one.
    const rows=()=>page.evaluate(()=>[...document.querySelectorAll('#saved .object')].map(row=>{
        const found={name:row.firstChild.firstChild.textContent,angle:row.querySelector('.angle')?.textContent||null,
            buttons:[...row.querySelectorAll('button')].map(b=>b.textContent)};
        for(let next=row.nextElementSibling;next && !next.matches('.object');next=next.nextElementSibling){
            if(next.matches('.window')){
                found.window=next.textContent;
                const bar=next.querySelector('.nightBar');
                if(bar)found.bar={label:bar.getAttribute('aria-label'),role:bar.getAttribute('role'),
                    parts:[...bar.children].map(part=>{const r=part.getBoundingClientRect(),style=getComputedStyle(part);
                        return {moon:part.className==='moon',left:r.left,right:r.right,color:style.backgroundColor};})};
            }else if(next.matches('.season'))found.season=next.textContent;
            else if(next.matches('.verdict'))found.verdict=next.textContent;
        }
        return found;
    }));
    const moonLine=()=>page.textContent('#planMoon');
    const flat=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
    await page.goto(new URL('?map=1',url).href);
    await page.fill('#pair','40.42,-3.70');
    await tap('#set');
    await tap('nav [data-go=plan]');

    // An empty plan offers only what applies.
    await tap('#listOptions summary');
    assert.deepEqual(await offered(),['Open a saved list']);
    await page.keyboard.press('Escape');
    assert(await page.isHidden('#saveNow'));
    assert(await page.isHidden('#listState'));
    assert(await page.isHidden('#planMoon'));

    const five=['M31','M42','M33','M45','M81'];
    await plan(five);
    const top=()=>page.evaluate(()=>{scrollTo(0,0);return document.querySelector('#saved .object').getBoundingClientRect().top;});
    const liveTop=await top();
    assert.match(await page.textContent('#listState'),/Unsaved/);
    assert(await page.isVisible('#saveNow'));
    assert.match(await page.getAttribute('#jumpSend','class'),/primary/);
    for(const row of await rows()){
        assert.match(row.angle,/^\d+° (N|NE|E|SE|S|SW|W|NW) (rising|sinking)$|^Below horizon $/);
        assert.equal(row.verdict,undefined);
        assert.equal(row.bar,undefined);
        assert.equal(row.buttons.length,1);
        assert(row.buttons[0].startsWith(row.name),'the row opens its target');
    }
    assert.match(await moonLine(),/^Moon \d+% lit, .+\.$/,'the Moon line is there without hours too');

    // By keyboard: it opens, Escape closes it and returns to the summary.
    const summary=page.locator('#listOptions summary');
    assert.equal(await summary.textContent(),'List options');
    await summary.focus();
    await page.keyboard.press('Enter');
    assert(await open());
    assert.deepEqual(await offered(),['Save list','Open a saved list','Reorder or remove','Share targets']);
    await page.keyboard.press('Tab');
    assert.equal(await focused(),'listAction');
    await page.keyboard.press('Escape');
    assert(!await open());
    assert.equal(await focused(),'listSummary');
    await page.keyboard.press('Space');
    assert(await open());
    await page.mouse.click(2,height/2);
    assert(!await open(),'a click outside closes it');
    await option('shareTargets');
    assert(await page.isVisible('#sharePhone'));
    assert(!await open());
    await page.keyboard.press('Escape');
    assert.equal(await focused(),'listSummary','the dialog returns to the menu');
    await option('openList');
    assert(await page.isVisible('#listLibrary'));
    await tap('nav [data-go=plan]');
    assert(!await open());
    await tap('#saveNow');
    assert(await page.isVisible('#listName'));
    assert(await page.isHidden('#listLibrary'),'save view');
    await tap('nav [data-go=plan]');

    // Removing is only possible while editing.
    assert.equal(await page.locator('#saved [aria-label^="Remove "]').count(),0);
    assert(await page.isHidden('#doneOrder'));
    await option('reorder');
    assert.equal(await page.locator('#saved [aria-label^="Remove "]').count(),5);
    assert.equal(await focused(),'doneOrder');
    await tap('#saved [aria-label="Remove M42"]');
    assert.equal(await page.locator('#saved [aria-label^="Remove "]').count(),4,'still editing');
    assert.equal(await page.evaluate(()=>document.activeElement.ariaLabel),'Remove M33');
    await tap('#listOptions summary');
    assert(!(await offered()).includes('Reorder or remove'));
    await page.keyboard.press('Escape');
    await tap('#doneOrder');
    assert.equal(await page.locator('#saved [aria-label^="Remove "]').count(),0);
    assert(await page.isHidden('#doneOrder'));
    assert.equal(await focused(),'listSummary');

    // With hours: a bar, the highest point and a verdict only for a problem.
    await plan(['M31','M42','M33','M13','Moon']);
    await set('2026-12-27T21:00');
    assert.match(await moonLine(),/^Moon 8\d% lit, rises (19|2\d):\d\d\.$/);
    let list=await rows();
    assert.deepEqual(list.map(r=>r.verdict),[undefined,undefined,'Too faint for this sky','Below 20° in these hours','Below 20° in these hours']);
    for(const row of list.slice(0,4)){
        assert.match(row.angle,/^\d+° (N|NE|E|SE|S|SW|W|NW) (rising|sinking)$|^Below horizon $/);
        assert.equal(row.bar.role,'img');
    }
    assert.match(list[0].window,/^Highest \d+° at \d\d:\d\d$/);
    assert.equal(list[3].window,'');
    assert.equal(list[3].bar.parts.length,0);
    assert.equal(list[3].bar.label,'No usable time in these hours');
    assert.deepEqual(list[0].bar.parts.map(p=>p.moon),[false,true]);
    assert(Math.abs(list[0].bar.parts[0].right-list[0].bar.parts[1].left)<0.5,'parts touch');
    assert.notEqual(list[0].bar.parts[0].color,list[0].bar.parts[1].color);
    assert.match(list[0].bar.label,/^21:00 to (\d\d:\d\d) dark, \1 to 00:00 moonlit$/);
    assert.match(list[4].angle,/^\d+° (N|NE|E|SE|S|SW|W|NW) (rising|sinking)$|^Below horizon $/,'the Moon has a position');
    // The Moon rises at 22:17 and only reaches 18° by midnight: no usable time, so no highest point.
    assert.equal(list[4].window,'');
    const verdict=await page.locator('#saved .verdict').first().evaluate(e=>[getComputedStyle(e).fontWeight,getComputedStyle(e).color,getComputedStyle(document.body).color]);
    assert.equal(verdict[0],'400');
    assert.equal(...await page.evaluate(()=>['.verdict','.window'].map(c=>getComputedStyle(document.querySelector('#saved '+c)).fontSize)),'verdict size');
    assert.equal(verdict[1],verdict[2]);
    await tap('#listOptions summary');
    assert.deepEqual(await offered(),['Save list','Open a saved list','Sort by best time','Sort by setting time','Reorder or remove','Share targets']);
    await page.keyboard.press('Escape');
    await plan(['M13','M42']);
    await option('settingFirst');
    assert(await page.isVisible('#undoSort'),'outside the menu');
    assert.equal(await focused(),'undoSort');
    await tap('#listOptions summary');
    assert(!(await offered()).includes('Sort by setting time'));
    await page.keyboard.press('Escape');
    await tap('#undoSort');
    assert(await page.isHidden('#undoSort'));

    // The Moon over the night, against Astronomy Engine's rise and set: 22:5x, 05:0x, 18:3x and 17:4x.
    for(const [time,line] of [['2027-01-12T21:00',/^Moon 2\d% lit, sets 22:[45]\d\.$/],['2027-01-02T21:00',/^Moon 2\d% lit, rises 05:[01]\d\.$/],
        ['2027-01-22T21:00',/^Moon (99|100)% lit, rises 18:[234]\d\.$/],['2027-01-07T21:00',/^Moon 0% lit, sets 17:[345]\d\.$/]]){
        await set(time);
        assert.match(await moonLine(),line,time);
    }

    // The place where the notes moved.
    assert(await page.isHidden('#planScope'));
    await tap('#jumpSend');
    assert.match(await page.innerText('#planTransfer'),/Only targets go to the Dot\. Set the site and clock on the Dot before observing\./);
    await tap('#closeTransfer');

    // Season lines follow the altitude and the hours.
    const seasons=async()=>(await rows()).map(r=>r.season||null);
    await plan(['M31','M42']);
    await set('2026-12-27T21:00');
    // A season with time left shows only in the open target's details.
    assert.deepEqual(await seasons(),[null,null]);
    const opened=async()=>{
        const found=[];
        for(let i=0;i<2;i++){
            await page.locator('#saved .pick').nth(i).click();
            found.push((await seasons())[i]);
            await page.locator('#saved .pick').nth(i).click();
        }
        return found;
    };
    const at20=await opened();
    assert.match(at20[0],/^Best from now to \d+ March$/);
    assert.equal(at20[1],'Best from now to 30 March');
    await set('2026-12-27T21:00','20°','2');
    assert.equal((await opened())[1],'Best from now to 3 April','duration');
    await set('2026-12-27T21:00','45°');
    const high=await seasons();
    assert.match(high[0],/^Last good evenings, until \d+ January$/,'ending');
    // Never, with the verdict already saying why: no line.
    list=await rows();
    assert.equal(list[1].verdict,'Below 45° in these hours');
    assert.equal(list[1].season,undefined);
    await plan(['NGC1359']);
    await set('2026-12-27T21:00','30°');
    assert.equal((await seasons())[0],'Never high enough in your hours');

    // After midnight and in the morning, no last date which has passed.
    await plan(['M2']);
    await set('2027-01-02T19:00');
    // M2 is up in these hours, so once its last evening has passed there is no line at all.
    for(const [now,line] of [['2027-01-02T09:00','Last good evenings, until 2 January'],['2027-01-03T01:00',null],
        ['2027-01-03T09:00',null]]){
        await page.evaluate(now=>{window.now=new Date(now).getTime();renderPlan();},now);
        assert.equal((await seasons())[0],line,now);
    }
    await page.evaluate(()=>{window.now=Date.parse('2026-12-27T18:00:00Z');});

    // A page left open: the timer and waking up redraw once the site's evening date changes.
    await plan(['M2','M42']);
    await set('2027-01-02T19:00');
    const clock=time=>page.evaluate(time=>{window.now=new Date(time).getTime();},time);
    const tick=()=>page.evaluate(()=>refresh());
    const wake=()=>page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
    // Redrawn for the new date: M2 loses its line.
    const current=()=>page.evaluate(()=>!document.getElementById('season'+planner.resolve(['M2'])[0]));
    const before=async()=>{await clock('2027-01-02T09:00');await page.evaluate(()=>renderPlan());assert(!await current());};
    const later=()=>clock('2027-01-03T09:00');
    const settled=async label=>{await page.waitForFunction(()=>!document.getElementById('season'+planner.resolve(['M2'])[0]),null,{timeout:2000}).catch(()=>{});assert(await current(),label);};
    for(const [label,wakeUp] of [['timer',tick],['visibility',wake]]){
        await before();await later();await wakeUp();
        assert(await current(),label);
    }
    await before();
    await option('reorder');
    await later();await tick();
    assert(!await current(),'not while editing');
    await tap('#doneOrder');
    await settled('after editing');
    await before();
    await tap('#listOptions summary');
    await later();await tick();
    assert(!await current(),'not with the menu open');
    await page.keyboard.press('Escape');
    await settled('after the menu');
    await before();
    await tap('#jumpSend');
    await later();await tick();
    assert(!await current(),'not with a dialog open');
    await tap('#closeTransfer');
    await settled('after the dialog');
    await before();
    await page.evaluate(()=>{busy=true;});
    await later();await tick();
    assert(!await current(),'not while sending');
    await page.evaluate(()=>{busy=false;});
    await tick();
    await settled('after sending');
    await clock('2026-12-27T18:00:00Z');

    // Sorting and the summary count dark, usable time, not altitude alone.
    await plan(['M31','M45']);
    await set('2026-12-27T17:00','20°','2');
    assert.equal(await page.textContent('#sessionSummary'),'0 of 2 targets suit these hours');
    // M13 sets before dark: above 20° earlier than Altair, but never usable.
    await plan(['M13','Altair']);
    await set('2026-12-27T17:00');
    assert.equal(await page.textContent('#sessionSummary'),'1 of 2 targets suits these hours');
    await option('settingFirst');
    assert.deepEqual((await rows()).map(r=>r.name),['Altair','M13']);

    // The menu closes when the keyboard leaves it.
    await page.locator('#listSummary').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    assert(await open(),'still inside');
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Shift+Tab');
    assert(!await open(),'left backwards');
    await page.locator('#listSummary').focus();
    await page.keyboard.press('Enter');
    for(let i=0;i<8 && await open();i++)await page.keyboard.press('Tab');
    assert(!await open(),'left forwards');
    // Nothing saves or opens a list while a transfer runs.
    const locked=await page.evaluate(()=>{
        busy=true;renderPlan();
        const found=['listAction','openList','saveNow'].map(id=>document.getElementById(id).disabled);
        busy=false;renderPlan();
        return found;
    });
    assert.deepEqual(locked,[true,true,true]);

    // A full plan redraws quickly, and keeps focus and scroll.
    await plan(32);
    await set('2026-12-27T21:00');
    const took=await page.evaluate(()=>{
        renderPlan();
        const began=performance.now();
        renderPlan();
        document.getElementById('saved').getBoundingClientRect();
        return performance.now()-began;
    });
    console.log(width+' px · redrawn with 32 targets and hours in '+Math.round(took)+' ms');
    assert(took<150,'redraw took '+took+' ms');
    for(const hours of ['set','live']){
        if(hours==='live'){await tap('#sessionLabel');await tap('#clearSession');}
        const kept=await page.evaluate(()=>{
            const button=document.querySelectorAll('#saved .pick')[10];
            button.scrollIntoView({block:'center'});
            button.focus();
            const before=[button.id,scrollY];
            window.now+=60000;
            refresh();renderPlan();
            return [before,[document.activeElement.id,scrollY]];
        });
        assert.deepEqual(kept[1],kept[0],hours);
    }

    // Both themes, without sideways scrolling, with tall enough controls.
    await page.evaluate(()=>{window.now=Date.parse('2026-12-27T18:00:00Z');});
    await plan(five);
    const shots=async name=>{
        for(const theme of ['day','night']){
            await page.evaluate(night=>applyTheme(night),theme==='night');
            await page.evaluate(()=>scrollTo(0,0));
            assert(await flat(),theme+' '+name);
            await page.screenshot({path:'build-sim/plan-'+name+'-'+theme+'-'+width+'.png'});
            if(theme==='night'){
                const colors=await page.locator('#plan :is(summary,button,p,.nightBar,.nightBar i)').evaluateAll(all=>all.filter(e=>e.offsetParent)
                    .flatMap(e=>{const s=getComputedStyle(e);return [s.color,s.backgroundColor,s.borderTopColor];}));
                for(const color of colors){
                    const [,green,blue]=color.match(/[\d.]+/g).map(Number);
                    assert(!green && !blue,name+' '+color);
                }
            }
        }
        await page.evaluate(()=>applyTheme(false));
    };
    await shots('live');
    await set('2026-12-27T21:00');
    const hoursTop=await top();
    console.log(width+' px · first target at y='+Math.round(liveTop)+' live, y='+Math.round(hoursTop)+' with hours');
    // The night chart comes first, and the first target still opens on the first screen.
    if(width===390){
        const [bottom,nav]=await page.evaluate(()=>{scrollTo(0,0);return [document.querySelector('#saved .pick').getBoundingClientRect().bottom,
            document.querySelector('nav [data-go=plan]').getBoundingClientRect().top];});
        assert(bottom<=nav,'first target ends at '+bottom+', below the navigation at '+nav);
        assert(liveTop<=700 && hoursTop<=700,'first target at '+liveTop+', '+hoursTop);
    }
    await shots('hours');
    await page.evaluate(()=>document.querySelectorAll('#saved .object')[2].scrollIntoView({block:'start'}));
    await page.screenshot({path:'build-sim/plan-targets-'+width+'.png'});
    await page.evaluate(()=>scrollTo(0,0));
    await tap('#listOptions summary');
    const heights=await page.locator('#listOptions summary,#listMenu button:not([hidden]),#add,#saveNow,#sessionLabel,#saved .object button')
        .evaluateAll(all=>all.map(e=>e.getBoundingClientRect().height));
    assert(heights.every(h=>h>=44),JSON.stringify(heights));
    const box=await page.locator('#listMenu').boundingBox();
    assert(box.x>=0 && box.x+box.width<=width,JSON.stringify(box));
    await shots('menu');
    await page.keyboard.press('Escape');
    await option('reorder');
    await shots('editing');
    assert.deepEqual(errors,[]);
    await ctx.close();
    console.log(width+' px · plan screen passed');
 }
}

// The season line under each target, and the hours it opens.
async function seasons(browser){
 for(const [width,height] of [[320,640],[390,844],[1366,768]]){
    const ctx=await browser.newContext({viewport:{width,height},timezoneId:'Europe/Madrid'});
    await ctx.addInitScript(()=>{Date.now=()=>Date.parse('2026-12-27T18:00:00Z');});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.setDefaultTimeout(15000);
    const tap=s=>page.locator(s).first().click();
    const lines=page.locator('#saved .season'),buttons=page.locator('#saved button.season');
    const plan=names=>page.evaluate(names=>{
        saved.clear();
        const ids=typeof names==='number'?catalog.map((_,i)=>i).filter(i=>catalog[i][2]!==1).slice(0,names):planner.resolve(names);
        ids.forEach(i=>saved.add(i));
        renderPlan();
    },names);
    const set=async(time,floor='20°')=>{
        await tap('#sessionLabel');
        await page.fill('#sessionStart',time);
        await tap('#sessionHoursChoices [value="3"]');
        await tap('#floorAltChoices [value="'+floor+'"]');
        await tap('#setSession');
    };
    await page.goto(new URL('?map=1',url).href);
    // Without a site there is nothing to say, even with hours.
    await tap('nav [data-go=plan]');
    await plan(['M42']);
    await set('2026-12-27T21:00');
    assert.equal(await lines.count(),0);
    await tap('nav [data-go=site]');
    await page.fill('#pair','40.42,-3.70');
    await tap('#set');
    await tap('nav [data-go=plan]');
    await tap('#sessionLabel');
    await tap('#clearSession');
    await plan(['M42','M13','M31','M45','Moon','Polaris']);
    assert.equal(await lines.count(),0,'no hours, no seasons');
    await set('2027-01-05T21:00');
    // A row shows a line only for news. A season with time left is in the open target's details.
    const rowLines=()=>page.evaluate(()=>[...document.querySelectorAll('#saved .object')].map(row=>{
        for(let next=row.nextElementSibling;next && !next.matches('.object');next=next.nextElementSibling)
            if(next.matches('.season'))return next.textContent;
        return null;
    }));
    const closed=await rowLines();
    assert.deepEqual(closed.map(Boolean),[false,true,false,false,false,false]);
    assert.equal(await lines.count(),1);
    // One line per open target. None for the Moon, nor for a target always in season.
    const under=[];
    for(let i=0;i<6;i++){
        await page.locator('#saved .pick').nth(i).click();
        under.push((await rowLines())[i]);
        await page.locator('#saved .pick').nth(i).click();
    }
    assert.match(under[0],/^Best until \d+ (March|April)$/);
    assert.match(under[1],/^Not yet, from \d+ April in your hours$/);
    assert.match(under[2],/^Best until \d+ (February|March)$/);
    assert.match(under[3],/^Best until \d+ (March|April)$/);
    assert.deepEqual(under.slice(4),[null,null]);
    assert.equal(await buttons.count(),1);
    assert.equal(await page.getAttribute('#saved button.season >> nth=0','aria-label'),'M13: '+under[1]);

    // A redraw with nothing changed calculates nothing.
    await page.evaluate(()=>{window.seasonCalls=0;window.seasonTime=0;const season=night.season;
        night.season=(...args)=>{const began=performance.now(),result=season(...args);seasonTime+=performance.now()-began;seasonCalls++;return result;};});
    await page.evaluate(()=>{refresh();renderPlan();});
    assert.equal(await page.evaluate(()=>seasonCalls),0);
    // A full plan, with no evening sampled yet.
    await plan(32);
    await page.evaluate(()=>{seasonCalls=0;seasonTime=0;});
    await set('2027-01-05T22:00');
    const [calls,took]=await page.evaluate(()=>[seasonCalls,seasonTime]);
    console.log(width+' px · 32 seasons in '+Math.round(took)+' ms');
    assert.equal(calls,32);
    assert(took<200,'seasons took '+took+' ms');
    await page.evaluate(()=>renderPlan());
    assert.equal(await page.evaluate(()=>seasonCalls),32,'kept');

    // Quiet text, still a full tap target, close to its window line.
    await plan(['M42','M13','M31']);
    await set('2027-01-05T21:00');
    await page.mouse.move(0,0);
    const look=await buttons.first().evaluate(button=>{
        const style=getComputedStyle(button),box=button.getBoundingClientRect();
        const above=button.previousElementSibling.getBoundingClientRect(),below=button.nextElementSibling.getBoundingClientRect();
        return {height:box.height,border:style.borderTopStyle,back:style.backgroundColor,line:style.textDecorationLine,
            color:style.color,muted:getComputedStyle(document.querySelector('.note')).color,
            gap:box.top-above.bottom,after:below.top-box.bottom};
    });
    assert(look.height>=44 && look.height<50,JSON.stringify(look));
    assert.deepEqual([look.border,look.back,look.line],['none','rgba(0, 0, 0, 0)','none']);
    assert.equal(look.color,look.muted);
    assert(look.gap<=0 && look.gap>=-10 && look.after<=4,JSON.stringify(look));
    await buttons.first().hover();
    assert.equal(await buttons.first().evaluate(b=>getComputedStyle(b).textDecorationLine),'underline');
    for(const theme of ['day','night']){
        await page.evaluate(night=>applyTheme(night),theme==='night');
        await page.evaluate(()=>document.querySelector('#saved .season').scrollIntoView({block:'center'}));
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),theme);
        await page.screenshot({path:'build-sim/season-'+theme+'-'+width+'.png'});
        if(theme==='night'){
            const colors=await lines.evaluateAll(all=>all.map(e=>getComputedStyle(e).color));
            assert(colors.every(c=>/^rgb\(\d+, 0, 0\)$/.test(c)),colors.join());
        }
    }

    // It opens Set hours on that evening with the same clock time, hours and altitude.
    const session=()=>page.evaluate(()=>JSON.stringify(session));
    const before=await session();
    const evening=await page.evaluate(()=>night.season(planner.resolve(['M13'])[0],
        {site,from:'2026-12-27',clock:[21,0],duration:3,floor:20}).date);
    const shown=()=>page.evaluate(()=>{
        const radio=document.querySelector('#nightRows input:checked'),row=radio.parentNode.getBoundingClientRect();
        return {value:radio.value,seen:radio.parentNode.contains(document.elementFromPoint(row.x+row.width/2,row.y+row.height/2)),
            focused:document.activeElement===radio};
    });
    await buttons.first().focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    assert.equal(await buttons.first().evaluate(b=>getComputedStyle(b).textDecorationLine),'underline');
    await page.keyboard.press('Enter');
    assert(await page.isVisible('#sessionPanel'));
    assert.equal(await page.inputValue('#sessionStart'),evening+'T21:00');
    assert.equal(await page.inputValue('#sessionHours'),'3');
    assert.equal(await page.inputValue('#floorAlt'),'20°');
    assert.deepEqual(await shown(),{value:evening,seen:true,focused:true});
    assert.equal(await session(),before,'nothing applies yet');
    await page.screenshot({path:'build-sim/season-open-'+width+'.png'});
    await page.keyboard.press('Escape');
    assert(await page.isHidden('#sessionPanel'));
    assert.equal(await session(),before);
    assert.equal(await page.getAttribute('#planSite','data-end'),'2027-01-06T00:00');
    assert(await buttons.first().evaluate(b=>document.activeElement===b));
    await page.keyboard.press('Enter');
    await tap('#setSession');
    assert.equal(await page.getAttribute('#planSite','data-end'),(await page.evaluate(d=>addDays(d,1),evening))+'T00:00');
    // Planned for that evening, M13 is in season: the line moves to its details and the row keeps focus.
    assert.equal(await page.locator('#season'+await page.evaluate(()=>planner.resolve(['M13'])[0])).count(),0);
    assert.equal(await page.evaluate(()=>document.activeElement.id),
        await page.evaluate(()=>'pick'+planner.resolve(['M13'])[0]),'focus stays on the target');
    // The other openers still start from the saved hours.
    await tap('#sessionLabel');
    assert.equal(await page.inputValue('#sessionStart'),evening+'T21:00');
    await tap('#sessionPanel [data-close]');
    assert.deepEqual(errors,[]);
    await ctx.close();
    console.log(width+' px · season lines passed');
 }
}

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
    assert.equal(await page.textContent('#zoneNote'),'Times use Europe/Madrid.');
    assert(await page.isVisible('#zoneNote'),'without a site');
    await page.fill('#sessionStart','');
    assert(await page.isVisible('#zoneNote'),'without a date');
    await close();
    await tap('nav [data-go=site]');
    await page.fill('#pair','40.42,-3.70');
    await tap('#set');
    await tap('nav [data-go=plan]');
    await open();
    assert.equal(await radios.count(),14);
    assert.equal((await texts())[0],'Sun 27 Dec');
    assert(await page.isHidden('#nightTargets'),'no counts for an empty plan');
    // It is twilight: the default is tonight's nightfall.
    const nightfall=await start();
    assert.match(nightfall,/^2026-12-27T19:\d[05]$/);
    assert(await page.evaluate(value=>{
        const t=Date.parse(value);
        return planner.solarAltitude(t,site)<=-18 && planner.solarAltitude(t-300000,site)>-18;
    },nightfall));
    assert.equal(await page.inputValue('#sessionHours'),'3');
    assert(await page.isHidden('#startAtNight'));
    assert.equal(await page.textContent('#zoneNote'),'Times use Europe/Madrid.');
    assert(await page.evaluate(()=>document.querySelector('#nights .nightKey').compareDocumentPosition(document.getElementById('zoneNote'))&Node.DOCUMENT_POSITION_FOLLOWING));
    const chips=await page.locator('#sessionHoursChoices button').evaluateAll(all=>all.map(b=>[b.offsetTop,b.offsetWidth]));
    assert(chips.every(([,w])=>w>=44),JSON.stringify(chips));
    assert.equal(new Set(chips.map(([y])=>y)).size,width<390?2:1,JSON.stringify(chips));
    if(width>=390){
        const places=await page.evaluate(()=>({
            rows:[...document.querySelectorAll('#nightRows label')].slice(0,2).map(r=>r.getBoundingClientRect().bottom),
            actions:document.querySelector('.sessionActions').getBoundingClientRect().top
        }));
        assert(width!==390 || places.rows.every(bottom=>bottom<=places.actions),JSON.stringify(places));
        await page.screenshot({path:'build-sim/nights-day-open-'+width+'.png'});
    }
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
    assert.equal(await start(),nightfall);
    await page.fill('#sessionStart','2026-12-27T23:00');
    const rows=await texts();
    assert.match(rows[0],/^Sun 27 Dec \d of 5$/);
    assert.match(rows.find(t=>t.startsWith('Thu 7 Jan')),/^Thu 7 Jan \d of 5 New Moon$/);
    assert.notEqual(rows[0].match(/(\d) of/)[1],rows[11].match(/(\d) of/)[1]);
    assert.equal(rows.filter(t=>t.includes('New Moon')).length,1);
    assert.match(await radios.nth(11).getAttribute('aria-label'),/^Thu 7 Jan, \d of 5 targets, New Moon, Moon up for 0 of 11 dark hours$/);
    assert.equal(await page.locator('#nightRows .nightBar[aria-hidden=true]').count(),14);
    assert.equal(await page.locator('#nights legend').innerText(),'Choose a night');
    assert.match(await page.locator('#nights .nightKey').innerText(),/Dark, no Moon\s+Moon is up/);
    assert.equal(await chosen(),'2026-12-27');

    assert.match(await radios.first().getAttribute('aria-label'),/, Moon up for \d+ of \d+ dark hours/);

    // Arrow keys choose a night: the date changes, the time and focus stay.
    await page.evaluate(()=>{window.calls=0;const nights=night.nights;night.nights=o=>(calls++,nights(o));});
    await radios.first().focus();
    await page.keyboard.press('ArrowDown');
    assert.equal(await chosen(),'2026-12-28');
    assert.equal(await focused(),'2026-12-28');
    assert.equal(await start(),'2026-12-28T23:00');
    await page.keyboard.press('ArrowDown');
    assert.equal(await focused(),'2026-12-29');
    assert(await page.isHidden('#sessionSummary'),'nothing applies before Set hours');
    assert.equal(await page.evaluate(()=>calls),0,'choosing a night keeps the rows');

    // Hours and altitude refresh the counts and keep focus on the control.
    const before=await texts();
    await page.locator('#floorAltChoices [value="45°"]').focus();
    await page.keyboard.press('Enter');
    assert.notDeepEqual(await texts(),before);
    assert.equal(await focused(),'45°');
    await tap('#floorAltChoices [value="20°"]');
    assert.deepEqual(await texts(),before);
    assert.equal(await page.evaluate(()=>calls),2);
    await tap('#sessionHoursChoices [value="2"]');
    assert.equal(await page.evaluate(()=>calls),3);
    await tap('#sessionHoursChoices [value="3"]');

    // No date, no night.
    for(const value of ['','1999-01-01T23:00']){
        await page.fill('#sessionStart',value);
        assert(await page.isVisible('text=Enter a valid date to compare nights.'),value);
        assert(await page.isHidden('#nightList'));
        assert.equal(await chosen(),undefined);
    }
    await page.fill('#sessionStart','2026-12-29T23:00');
    assert.equal(await chosen(),'2026-12-29');
    assert(await page.isHidden('#noNights'));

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
        const backdrop=await page.evaluate(()=>getComputedStyle(document.getElementById('sessionPanel'),'::backdrop').backgroundColor);
        assert.equal(backdrop.startsWith('rgba(0, 0, 0,'),theme==='night',theme+' '+backdrop);
    }
    // The Moon and planets count like any target.
    await close();
    await plan(['Moon']);
    await open();
    assert.match((await texts())[0],/^Sat 27 Mar [01] of 1$/);
    assert(await page.isVisible('#nightTargets'));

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

// Default starts and sites far from the browser's clock.
async function otherSites(browser){
 const open=async(now,pair,names=[])=>{
    const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Europe/Madrid'});
    await ctx.addInitScript(now=>{Date.now=()=>Date.parse(now);},now);
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.setDefaultTimeout(15000);
    await page.goto(new URL('?map=1',url).href);
    await page.fill('#pair',pair);
    await page.click('#set');
    await page.click('nav [data-go=plan] >> visible=true');
    await page.evaluate(names=>{if(names.length)planner.resolve(names).forEach(i=>saved.add(i));renderPlan();},names);
    await page.click('#sessionLabel');
    const state=()=>page.evaluate(()=>{
        const checked=document.querySelector('#nightRows input:checked');
        return {start:document.getElementById('sessionStart').value,row:checked?.value,
            text:checked?.parentNode.innerText.replace(/\s+/g,' ').trim(),
            axis:[...document.querySelectorAll('.nightAxis div span')].map(s=>s.textContent),
            zone:document.getElementById('zoneNote').textContent};
    });
    return {page,state,done:async()=>{assert.deepEqual(errors,[]);await ctx.close();}};
 };
 // Already dark: start now. No full darkness within a day: as before.
 let at=await open('2026-12-27T22:00:00Z','40.42,-3.70');
 assert.equal((await at.state()).start,'2026-12-27T23:00');
 assert.deepEqual((await at.state()).axis,['18:00','00:30','07:00']);
 await at.done();
 at=await open('2027-06-20T10:00:00Z','60.00,10.00');
 assert.equal((await at.state()).start,'2027-06-20T12:00');
 await at.done();
 // Santiago is in daylight at 19:00 in Madrid.
 at=await open('2026-12-27T18:00:00Z','-33.45,-70.67',['Canopus']);
 let now=await at.state();
 assert.match(now.start,/^2026-12-28T0[23]:\d[05]$/);
 assert.equal(now.row,'2026-12-27');
 assert.equal(now.text,'Sun 27 Dec 1 of 1');
 assert.deepEqual(now.axis,['00:00','06:30','13:00']);
 assert.equal(now.zone,'Times use Europe/Madrid. This site is about 6 hours behind your clock.');
 await at.page.screenshot({path:'build-sim/nights-day-santiago-390.png'});
 await at.page.focus('#nightRows input:checked');
 await at.page.keyboard.press('ArrowDown');
 const next=await at.state();
 assert.deepEqual([next.row,next.start],['2026-12-28','2026-12-29'+now.start.slice(10)]);
 await at.done();
 // In Tokyo it is already 03:00: the evening of the 27th is still running.
 at=await open('2026-12-27T18:00:00Z','35.68,139.69',['Arcturus']);
 now=await at.state();
 assert.deepEqual([now.start,now.row,now.text],['2026-12-27T19:00','2026-12-27','Sun 27 Dec 1 of 1']);
 assert.deepEqual(now.axis,['10:00','16:30','23:00']);
 assert.equal(now.zone,'Times use Europe/Madrid. This site is about 8 hours ahead of your clock.');
 await at.done();
 console.log('default start and far sites passed');
}
