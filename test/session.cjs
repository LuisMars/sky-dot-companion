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
 await seasons(browser);
 await chooseNight(browser);
 await otherSites(browser);
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});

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
    // One line under the window line. None for the Moon, nor for a target always in season.
    const under=await page.evaluate(()=>[...document.querySelectorAll('#saved .object')].map(row=>{
        const next=row.nextElementSibling.nextElementSibling;
        return next?.classList.contains('season')?next.textContent:null;
    }));
    assert.match(under[0],/^Best from now to \d+ (March|April)$/);
    assert.match(under[1],/^Not yet, from \d+ April in your hours$/);
    assert.match(under[2],/^Best from now to \d+ (February|March)$/);
    assert.match(under[3],/^Best from now to \d+ (March|April)$/);
    assert.deepEqual(under.slice(4),[null,null]);
    assert.equal(await lines.count(),4);
    assert.equal(await buttons.count(),4);
    assert.equal(await page.getAttribute('#saved button.season >> nth=0','aria-label'),'M42: '+under[0]);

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
    await buttons.nth(1).focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    assert.equal(await buttons.nth(1).evaluate(b=>getComputedStyle(b).textDecorationLine),'underline');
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
    assert(await buttons.nth(1).evaluate(b=>document.activeElement===b));
    await page.keyboard.press('Enter');
    await tap('#setSession');
    assert.equal(await page.getAttribute('#planSite','data-end'),(await page.evaluate(d=>addDays(d,1),evening))+'T00:00');
    assert(await buttons.nth(1).evaluate(b=>document.activeElement===b),'focus stays on the line');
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
    assert(await page.evaluate(()=>document.querySelector('.nightKey').compareDocumentPosition(document.getElementById('zoneNote'))&Node.DOCUMENT_POSITION_FOLLOWING));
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
    assert.match(await page.locator('.nightKey').innerText(),/Dark, no Moon\s+Moon is up/);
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
