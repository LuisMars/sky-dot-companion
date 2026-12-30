// SPDX-License-Identifier: GPL-3.0-only
// The screens agree about tonight, verdicts, the telescope, seasons and dates.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url=process.env.COMPANION_URL||'http://127.0.0.1:8765/';
const madrid='40.42,-3.70';
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROME});
    const errors=[];
    async function open(now,{pair=madrid,timezoneId='Europe/Madrid',theme}={}){
        const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId});
        await ctx.addInitScript(now=>{window.now=Date.parse(now);Date.now=()=>window.now;},now);
        const page=await ctx.newPage();
        page.on('pageerror',err=>errors.push(err.message));
        page.setDefaultTimeout(8000);
        await page.goto(new URL('?map=1',url).href);
        await page.fill('#pair',pair);
        await page.click('#set');
        if(theme)await page.click('#theme');
        return page;
    }
    const plan=(page,names)=>page.evaluate(names=>{
        saved.clear();
        planner.resolve(names).forEach(i=>saved.add(i));
        go('plan');
        renderPlan();
    },names);
    const hoursAt=(page,start,duration=3)=>page.evaluate(([start,duration])=>
        applyHours({start:new Date(start).getTime(),duration,floor:20}),[start,duration]);
    const seasonLines=page=>page.locator('#saved .season').allTextContents();
    const tests={
        async 'tonight without full darkness'(){
            const page=await open('2027-06-10T13:00:00Z',{pair:'51.51,-0.13',timezoneId:'Europe/London'});
            await page.locator('#tonightList .object').first().waitFor();
            await page.evaluate(()=>openHours());
            const start=await page.inputValue('#sessionStart');
            assert(start>='2027-06-10T22:00' && start<'2027-06-11T01:00',start);
            const prompt=await page.evaluate(()=>{renderAssist();return $('prompt').value;});
            assert(prompt.includes(start.replace('T',' ')+' to '),prompt.split('\n')[1]);
            assert.match(prompt,/\nCandidates\n./);
        },
        async 'one meaning of good'(){
            const page=await open('2026-12-27T18:00:00Z');
            await page.evaluate(()=>setSky(20,'user'));
            await plan(page,['M31','M42','M45','M33','M101','M81','Jupiter']);
            for(const start of ['2026-12-27T22:00','2027-01-07T23:00']){
                await hoursAt(page,start);
                await page.evaluate(()=>openHours());
                const row=await page.locator('.nightRow:has(:checked)>span:last-of-type').textContent();
                await page.click('#sessionPanel [data-close]');
                const [,good,total]=row.match(/^(\d+) of (\d+)$/);
                assert.equal(total,'7','the planet is counted');
                assert.equal(await page.textContent('#sessionSummary'),good+' of 7 targets '+(good==='1'?'suits':'suit')+' these hours',start);
                const verdicts=await page.locator('#saved .verdict').allTextContents();
                assert.equal(7-verdicts.length,Number(good),verdicts.join());
                assert(verdicts.includes('Too faint for this sky'));
            }
            await plan(page,['M45']);
            assert.equal(await page.textContent('#sessionSummary'),'1 of 1 target suits these hours');
            await plan(page,['Jupiter']);
            assert.equal(await page.textContent('#sessionSummary'),'1 of 1 target suits these hours');
        },
        async 'one telescope'(){
            const page=await open('2026-12-27T18:00:00Z');
            await page.evaluate(()=>setSky(18.5,'user'));
            await plan(page,['M76','M45']);
            await hoursAt(page,'2027-01-07T20:00');
            const aperture=()=>page.evaluate(()=>observingAperture());
            const faint=()=>page.locator('#saved .verdict',{hasText:'Too faint'}).count();
            const prompt=()=>page.evaluate(()=>{renderAssist();return [$('prompt').value,$('aiSummary').textContent];});
            assert.equal(await faint(),1,'M76 is too faint at 150 mm');
            assert.equal(await aperture(),150);
            const [text,summary]=await prompt();
            assert(text.includes('No saved telescope. A 150 mm aperture is assumed.'),text);
            assert(!/eyepiece|EP \d|200 mm|Example|\d mm native/i.test(text),text);
            assert.match(summary,/Shares an assumed 150 mm aperture, sky estimates/);
            await page.evaluate(()=>{remember(gearKey,kit);renderPlan();});
            assert.equal(await aperture(),200);
            assert.equal(await faint(),0);
            assert.match((await prompt())[0],/Saved optics — 200 mm aperture/);
        },
        async 'season lines follow the planned evening'(){
            const page=await open('2027-01-07T18:00:00Z');
            await plan(page,['M13','M42']);
            await hoursAt(page,'2027-01-07T23:00');
            // A season with time left is in the open target's details.
            const pick=async name=>page.click('#pick'+await page.evaluate(name=>planner.resolve([name])[0],name));
            await pick('M42');
            assert.match((await seasonLines(page))[1],/^Best from now to \d+ \w+$/,'tonight');
            const line=page.locator('#saved button.season').first();
            const later=await line.textContent();
            const [,day,month]=later.match(/^Not yet, from (\d+) (\w+) in your hours$/);
            await line.click();
            await page.click('#setSession');
            assert((await page.textContent('#planSite')).includes(day+' '+month.slice(0,3)),later);
            await pick('M13');
            assert.match((await seasonLines(page))[0],/^Best until \d+ \w+$/);
            // A past session still counts from today.
            await hoursAt(page,'2027-01-02T23:00');
            assert.equal((await seasonLines(page))[0],later);
        },
        async 'no later season under a target which is up'(){
            const page=await open('2027-01-12T18:00:00Z');
            await page.evaluate(()=>setSky(20,'user'));
            await plan(page,['M31','Arcturus','M13']);
            await hoursAt(page,'2027-01-13T00:30');
            const under=await page.evaluate(()=>[...document.querySelectorAll('#saved .object')].map(row=>{
                const found={};
                for(let next=row.nextElementSibling;next && !next.matches('.object');next=next.nextElementSibling){
                    if(next.matches('.verdict'))found.verdict=next.textContent;
                    if(next.matches('.season'))found.season=next.textContent;
                }
                return found;
            }));
            assert.deepEqual(under.slice(0,2),[{},{}],'M31 and Arcturus are up');
            // With a verdict the line stays.
            assert.equal(under[2].verdict,'Below 20° in these hours');
            assert.match(under[2].season,/^Not yet, from \d+ \w+ in your hours$/);
        },
        async 'a start after midnight is named by its evening'(){
            const page=await open('2026-12-27T18:00:00Z');
            await plan(page,['M42']);
            const names=()=>page.evaluate(()=>[$('planSite').textContent,$('tonightTitle').textContent]);
            const heading=async start=>{
                await page.evaluate(()=>go('site'));
                await page.waitForFunction(start=>$('tonightTitle').textContent.startsWith(start),start);
                return names();
            };
            await hoursAt(page,'2027-01-06T00:30');
            assert.deepEqual(await heading('Night of'),['Night of Tue 5 Jan · 00:30–03:30','Night of Tue 5 Jan']);
            await hoursAt(page,'2027-01-05T21:00');
            assert.deepEqual(await heading('Tue'),['Tue 5 Jan · 21:00–00:00','Tue 5 Jan']);
            // Santiago is 6 hours behind this clock: 02:30 here is the evening before there.
            const far=await open('2026-12-27T18:00:00Z',{pair:'-33.45,-70.67'});
            await plan(far,['M42']);
            await hoursAt(far,'2026-12-29T02:30');
            assert.equal(await far.textContent('#planSite'),'Night of Mon 28 Dec · 02:30–05:30');
        },
        async 'full storage keeps a map estimate quietly'(){
            const page=await open('2026-12-27T18:00:00Z');
            await page.fill('#placeName','Roof');
            await page.click('#storePlace');
            const found=await page.evaluate(()=>{
                const setItem=Storage.prototype.setItem;
                $('placeReply').textContent='';
                Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError');};
                const kept=setSky(19.2,'map');
                const found={kept,sky:currentSky(),line:$('skyValue').textContent,reply:$('placeReply').textContent};
                // A choice of the observer still needs the storage.
                found.chosen=setSky(18.5,'user')||false;
                Storage.prototype.setItem=setItem;
                setSky(21,'user');
                found.after=currentSky();
                return found;
            });
            assert.deepEqual(found,{kept:true,sky:{value:19.2,from:'map'},line:'Sky brightness 19.2, suburban sky, estimated, about Bortle 6',
                reply:'',chosen:false,after:{value:21,from:'user'}});
        },
        async 'the Moon is always a percentage'(){
            const page=await open('2026-12-27T18:00:00Z');
            await plan(page,['M42']);
            await hoursAt(page,'2027-01-07T21:00');
            assert.match(await page.textContent('#planMoon'),/^Moon [01]% lit, sets 17:[34]\d\.$/);
        },
        async 'a meter reading keeps two decimals'(){
            const page=await open('2026-12-27T18:00:00Z');
            await page.fill('#placeName','Roof');
            await page.click('#storePlace');
            await page.click('#changeSky');
            await page.fill('#skyReading','18.96');
            await page.press('#skyReading','Enter');
            assert.equal(await page.evaluate(()=>currentSky().value),18.96);
            assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem(storageKey+':sites'))[0].sky.value),18.96);
            assert.equal(await page.textContent('#skyValue'),'Sky brightness 19.0, suburban sky, about Bortle 6');
        },
        async 'moonlit time stands out in Night mode'(){
            const page=await open('2026-12-27T18:00:00Z',{theme:'night'});
            await plan(page,['M31']);
            await hoursAt(page,'2026-12-27T21:00');
            const colors=await page.evaluate(()=>['#saved .nightBar','#saved .nightBar i:not(.moon)','#saved .nightBar i.moon']
                .map(s=>getComputedStyle(document.querySelector(s)).backgroundColor.match(/\d+/g).map(Number)));
            const light=([r,g,b])=>{
                assert.deepEqual([g,b],[0,0],'red and black only');
                const c=r/255;
                return 0.2126*(c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4);
            };
            const [track,dark,moon]=colors.map(light),ratio=(a,b)=>(a+0.05)/(b+0.05);
            assert(ratio(moon,track)>=1.6,'moonlit to track '+ratio(moon,track).toFixed(2));
            assert(ratio(dark,moon)>=1.8,'dark to moonlit '+ratio(dark,moon).toFixed(2));
        }
    };
    const only=process.argv[2];
    let failed=0;
    try{
        for(const [name,run] of Object.entries(tests)){
            if(only && !name.includes(only))continue;
            try{
                await run();
                assert.deepEqual(errors,[]);
                console.log('ok   '+name);
            }catch(err){
                failed++;
                console.log('FAIL '+name+': '+err.message.split('\n').slice(0,6).join(' / '));
            }
            errors.length=0;
            for(const ctx of browser.contexts())await ctx.close();
        }
    }finally{await browser.close();}
    process.exitCode=failed?1:0;
})().catch(err=>{console.error(err);process.exitCode=1;});
