// SPDX-License-Identifier: GPL-3.0-only
// Map gestures use local test tiles. No coordinates leave the browser.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url=process.env.COMPANION_URL || 'http://127.0.0.1:8765/';
// Each saved site keeps its own sky brightness. Nothing carries over between sites.
async function skyBrightness(browser){
    const errors=[];
    async function open(seed){
        const p=await browser.newPage({viewport:{width:320,height:720}});
        p.setDefaultTimeout(7500);
        p.on('pageerror',err=>errors.push(err.message));
        await p.addInitScript(seed=>{
            if(sessionStorage.seeded)return;
            sessionStorage.seeded='yes';
            for(const [key,value] of seed)localStorage.setItem(key,value);
        },seed);
        await p.goto(new URL('?map=1',url).href);
        await p.waitForSelector('#changeSky',{state:'attached'});
        return p;
    }
    const probe=await open([]);
    const [sitesKey,lightKey]=await probe.evaluate(()=>[storageKey+':sites',gearKey+':light']);
    await probe.close();
    const old={name:'Old',point:[4042,-370],current:true}, other={name:'Other',point:[5150,2]};
    const p=await open([[sitesKey,JSON.stringify([old,other])]]);
    const line=()=>p.textContent('#skyValue');
    const current=()=>p.evaluate(()=>currentSky());
    const set=(value,from='user')=>p.evaluate(([v,f])=>setSky(v,f),[value,from]);
    const rows=()=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)),sitesKey);
    const use=name=>p.click('[aria-label="Use '+name+'"]');
    const once=async value=>{await p.fill('#pair',value);await p.click('#set');};
    const pick=async value=>{await p.click('#changeSky');await p.click('#skyChoices [data-sky="'+value+'"]');};
    assert.deepEqual(await current(),{value:20,from:'assumed'});
    assert.equal(await line(),'Sky brightness 20.0, suburban sky, assumed');
    await pick('18.5');
    assert(await p.isHidden('#skyDialog'));
    assert.equal(await line(),'Sky brightness 18.5, city sky, about Bortle 6');
    await use('Other');
    assert.equal((await current()).from,'assumed');
    await p.click('#changeSky');
    await p.fill('#skyReading','23');
    await p.press('#skyReading','Enter');
    assert(await p.isVisible('#skyDialog'));
    assert.match(await p.textContent('#skyProblem'),/15 to 22\.1/);
    assert.equal((await current()).from,'assumed');
    await p.fill('#skyReading','21.37');
    await p.press('#skyReading','Enter');
    assert.equal(await line(),'Sky brightness 21.4, rural sky, about Bortle 3');
    await use('Old');
    assert.equal((await current()).value,18.5);
    await p.reload();
    assert.deepEqual(await current(),{value:18.5,from:'user'});
    assert.deepEqual((await rows()).map(s=>s.sky),[{value:18.5,from:'user'},{value:21.37,from:'user'}]);
    for(const [value,word,bortle] of [[18.9,'city',6],[19,'suburban',6],[20.4,'suburban',4],[20.5,'rural',4],[21.4,'rural',3],[21.5,'dark',3],[15,'city',8],[22.1,'dark',1]]){
        await set(value);
        assert.equal(await line(),'Sky brightness '+value.toFixed(1)+', '+word+' sky, about Bortle '+bortle);
    }
    for(const bad of [14.9,22.2,NaN,'21',null]){
        await set(bad);
        assert.equal((await current()).value,22.1,String(bad));
    }
    await set(20,'guess');
    assert.equal((await current()).value,22.1);
    // A map estimate never overwrites the user's own value.
    await set(19.2,'map');
    assert.deepEqual(await current(),{value:22.1,from:'user'});
    // A typed site starts from nothing, and keeps its value for this session.
    await once('10, 10');
    assert.equal((await current()).from,'assumed');
    await set(19.2,'map');
    assert.equal(await line(),'Sky brightness 19.2, suburban sky, estimated, about Bortle 6');
    await set(19.4,'map');
    assert.equal((await current()).value,19.4);
    await pick('21.8');
    await once('11, 11');
    assert.equal((await current()).from,'assumed');
    await once('10, 10');
    assert.deepEqual(await current(),{value:21.8,from:'user'});
    await p.fill('#pair','11');
    assert(await p.isHidden('#skyValue'));
    await once('10, 10');
    await p.fill('#placeName','Peak');
    await p.click('#storePlace');
    assert.deepEqual((await rows()).find(s=>s.name==='Peak').sky,{value:21.8,from:'user'});
    // Bortle is a note only.
    await p.click('#changeSky');
    await p.fill('#bortle','4');
    await p.press('#bortle','Enter');
    assert.equal((await rows()).find(s=>s.name==='Peak').bortle,4);
    await p.fill('#bortle','12');
    await p.press('#bortle','Enter');
    assert.match(await p.textContent('#bortleProblem'),/1 to 9/);
    assert.equal((await rows()).find(s=>s.name==='Peak').bortle,4);
    assert.deepEqual(await current(),{value:21.8,from:'user'});
    assert(await p.evaluate(()=>$('skyDialog').scrollWidth<=$('skyDialog').clientWidth));
    await p.click('#skyDialog [data-close]');
    await use('Other');
    await p.click('#changeSky');
    assert.equal(await p.inputValue('#bortle'),'');
    await p.click('#skyDialog [data-close]');
    await use('Peak');
    await p.click('#changeSky');
    assert.equal(await p.inputValue('#bortle'),'4');
    assert.equal(await p.getAttribute('#skyChoices [data-sky="21.8"]','aria-pressed'),'true');
    await p.fill('#bortle','');
    await p.press('#bortle','Enter');
    assert.equal((await rows()).find(s=>s.name==='Peak').bortle,undefined);
    await p.keyboard.press('Escape');
    // Keyboard only.
    await p.focus('#changeSky');
    await p.keyboard.press('Enter');
    await p.focus('#skyChoices [data-sky="21.3"]');
    await p.keyboard.press('Enter');
    assert.equal((await current()).value,21.3);
    assert.equal(await p.evaluate(()=>document.activeElement.id),'changeSky');
    // Deleting the site in use keeps what is known about it for this session.
    await p.click('[aria-label="Delete Peak"]');
    await p.click('[aria-label="Delete site"]');
    assert.equal((await current()).value,21.3);
    // Lists and the AI prompt follow the site.
    await use('Other');
    await p.click('nav [data-go=site]');
    assert.equal(await p.locator('#light,#lightChoices').count(),0);
    // Suggestions are worked out after the next paint.
    const suggestions=async()=>{
        await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>setTimeout(done))));
        return p.textContent('#tonightList');
    };
    await set(21.8);
    const dark=await suggestions();
    await set(15);
    assert.notEqual(await suggestions(),dark,'A bright sky changes the suggestions');
    await set(21.8);
    assert.equal(await suggestions(),dark);
    await p.click('nav [data-go=plan]');
    await p.click('#plan [data-go=assist]');
    assert.match(await p.inputValue('#prompt'),/Sky brightness 21\.8, dark sky\./);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    // Screens for review.
    await p.click('nav [data-go=site]');
    await use('Old');
    for(const theme of ['day','night'])for(const width of [320,900]){
        await p.setViewportSize({width,height:720});
        await p.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
        await p.locator('#activeSite').scrollIntoViewIfNeeded();
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        await p.screenshot({path:'build-sim/sky-site-'+theme+'-'+width+'.png'});
        await p.click('#changeSky');
        await p.screenshot({path:'build-sim/sky-dialog-'+theme+'-'+width+'.png'});
        await p.click('#skyDialog [data-close]');
    }
    // A broken stored value is ignored and the sites still load.
    await p.evaluate(([key,site])=>localStorage.setItem(key,JSON.stringify([{...site,sky:{value:30,from:'user'},bortle:40}])),[sitesKey,old]);
    await p.reload();
    assert.equal(await p.locator('#placeList .object').count(),1);
    assert.equal((await current()).from,'assumed');
    await p.close();
    // The old setting moves to the current site once.
    for(const [stored,value] of [['city',18.5],['mixed',20],['dark',21.8]]){
        const q=await open([[sitesKey,JSON.stringify([old,other])],[lightKey,JSON.stringify(stored)]]);
        assert.deepEqual(await q.evaluate(()=>currentSky()),{value,from:'user'},stored);
        assert.equal(await q.evaluate(key=>localStorage.getItem(key),lightKey),null);
        await q.click('[aria-label="Use Other"]');
        assert.equal((await q.evaluate(()=>currentSky())).from,'assumed');
        await q.close();
    }
    const kept=await open([[sitesKey,JSON.stringify([{...old,sky:{value:21,from:'map'}}])],[lightKey,'"city"']]);
    assert.deepEqual(await kept.evaluate(()=>currentSky()),{value:21,from:'map'});
    assert.equal(await kept.evaluate(key=>localStorage.getItem(key),lightKey),null);
    await kept.close();
    const none=await open([[lightKey,'"city"']]);
    assert.equal(await none.evaluate(key=>localStorage.getItem(key),lightKey),'"city"');
    await none.close();
    // Deleting a site that is not in use leaves an unsaved site at the same coordinates alone.
    const twin={name:'B',point:[1000,1000],sky:{value:21,from:'user'},bortle:3};
    const remove=async page=>{
        await page.click('[aria-label="Delete B"]');
        await page.click('[aria-label="Delete site"]');
    };
    for(const typed of [false,true]){
        const q=await open([[sitesKey,JSON.stringify([twin,old])]]);
        const enter=async()=>{await q.fill('#pair','10, 10');await q.click('#set');};
        if(typed){
            await enter();
            await q.evaluate(()=>setSky(19,'user'));
        }
        await remove(q);
        if(!typed)await enter();
        assert.deepEqual(await q.evaluate(()=>currentSky()),typed?{value:19,from:'user'}:{value:20,from:'assumed'});
        assert.equal(await q.textContent('#skyValue'),
            typed?'Sky brightness 19.0, suburban sky, about Bortle 6':'Sky brightness 20.0, suburban sky, assumed');
        await q.click('#changeSky');
        assert.equal(await q.inputValue('#bortle'),'');
        await q.close();
    }
    // A delete which cannot be written stashes nothing for the same coordinates.
    const stuck=await open([[sitesKey,JSON.stringify([{...old,sky:{value:21,from:'user'}}])]]);
    await stuck.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError');};});
    await stuck.click('[aria-label="Delete Old"]');
    await stuck.click('[aria-label="Delete site"]');
    assert.equal(await stuck.locator('#placeList .object').count(),1);
    await stuck.fill('#pair','40.42, -3.70');
    await stuck.click('#set');
    assert.deepEqual(await stuck.evaluate(()=>currentSky()),{value:20,from:'assumed'});
    await stuck.close();
    // A failed write keeps the dialog open and says so.
    const full=await open([[sitesKey,JSON.stringify([old])]]);
    await full.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError');};});
    const failed='Could not save changes. Check browser storage.';
    await full.click('#changeSky');
    const unchanged=async problem=>{
        assert(await full.isVisible('#skyDialog'));
        assert.equal(await full.textContent(problem),failed);
        assert.deepEqual(await full.evaluate(()=>currentSky()),{value:20,from:'assumed'});
    };
    await full.click('#skyChoices [data-sky="18.5"]');
    await unchanged('#skyProblem');
    await full.click('#skyDialog [data-close]');
    await full.click('#changeSky');
    await full.fill('#skyReading','21.4');
    await full.press('#skyReading','Enter');
    await unchanged('#skyProblem');
    await full.fill('#bortle','4');
    await full.press('#bortle','Enter');
    await unchanged('#bortleProblem');
    await full.close();
    assert.deepEqual(errors,[]);
    console.log('Sky brightness per site, session values, Bortle note, migration and layout passed');
}
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROME});
    try{
        for(const width of [320,390,430]){
            const p=await browser.newPage({viewport:{width,height:720},hasTouch:true,isMobile:true});
            let blocked=false;
            const errors=[],tiles=[],external=[];
            p.setDefaultTimeout(7500);
            p.on('pageerror',err=>errors.push(err.message));
            p.on('request',req=>{
                if(new URL(req.url()).origin!==new URL(url).origin && !req.url().startsWith('data:'))external.push(req.url());
            });
            await p.route('https://tile.openstreetmap.org/**',r=>{
                if(blocked)return r.abort();
                tiles.push(r.request().headers().referer);
                return r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>'});
            });
            await p.addInitScript(()=>{
                navigator.geolocation.getCurrentPosition=ok=>{window.pending=ok;};
                Object.defineProperty(navigator,'bluetooth',{value:{requestDevice(){throw Error('Unexpected Bluetooth request');}}});
            });
            await p.goto(new URL('?map=1',url).href);
            await p.waitForFunction(()=>document.querySelector('#offline').innerText.includes('Ready offline'));
            const click=id=>p.click('#'+id);
            const set=async value=>{await p.fill('#pair',value);await click('set');};
            const pair=()=>p.inputValue('#pair');
            const fits=()=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
            assert(await fits());
            assert.equal(await p.evaluate(()=>typeof window.pending),'undefined');
            assert(await p.isVisible('#placeName'));
            assert.equal(await p.locator('#siteActions button.primary:visible').count(),1);
            assert(await p.isDisabled('#set'));
            assert(await p.isHidden('#places'));
            await p.reload();
            assert.equal(await pair(),'');
            await p.fill('#placeName','Back garden');
            await click('storePlace');
            assert(await p.textContent('#siteError'));
            await p.fill('#pair','91, -3.70');
            await click('storePlace');
            assert(await p.textContent('#siteError'));
            await p.fill('#placeName','');
            await click('locate');
            for(const [link,expected] of [
                ['https://www.google.es/maps/place/Peak/@10,20,6z/data=!4m1!3d40.4168!4d-3.7038!16s','40.42, -3.70'],
                ['https://www.google.com/maps/search/?api=1&query=40.42%2C-3.70','40.42, -3.70'],
                ['https://maps.google.com/?q=-33.87,+151.21','-33.87, 151.21'],
                ['https://www.google.com/maps/dir/?api=1&origin=33,33&destination=2,3','2.00, 3.00'],
                ['https://www.google.com/maps/place/1.5%2C+2.6/@-35,40,13z','1.50, 2.60'],
                ['https://www.google.com/maps/@-12.345,56.78,10z','-12.34, 56.78'],
                ['https://maps.apple.com/?ll=-23.55,-46.63&q=Pin','-23.55, -46.63'],
                ['geo:0,0?q=40.42,-3.70(Observatory)','40.42, -3.70'],
                ['https://www.openstreetmap.org/#map=10/33.1/14.22','33.10, 14.22'],
                ['https://www.openstreetmap.org/?mlat=40.42&mlon=-3.70#map=10/33/44','40.42, -3.70']
            ]){
                await set(link);
                assert.equal(await pair(),expected,link);
                assert(await p.isHidden('#siteNextSteps'));
                assert(await p.isVisible('#activeSite'));
                assert(await p.isVisible('#storePlace.primary'));
            }
            await p.evaluate(()=>pending({coords:{latitude:0,longitude:0,accuracy:1}}));
            assert.equal(await pair(),'40.42, -3.70');
            assert.equal(await p.evaluate(()=>localStorage.getItem(storageKey+':sites')),null);
            assert.deepEqual(external,[]);
            await p.fill('#placeName','Hilltop');
            await click('storePlace');
            assert.equal(await p.getAttribute('[aria-label="Use Hilltop"]','aria-pressed'),'true');
            await p.fill('#placeName','hilltop');
            await click('storePlace');
            assert.match(await p.textContent('#placeReply'),/in use/);
            await p.fill('#placeName','');
            for(const bad of ['https://maps.app.goo.gl/example','https://google.com/maps/place/town/@1,2,7z',
                'https://google.com/maps?q=91,2','https://maps.apple.com/?ll=10,222',
                'https://www.google.com/maps/dir/foo/bar/@1,2,10z/data=!3d4!4d5',
                'https://unrelated.example/?q=1,2','https://google.com/maps/place/%ZZ','geo:0,0?q=Paris']){
                await set(bad);
                assert(await p.textContent('#siteError'),bad);
                if(bad.includes('goo.gl'))assert.match(await p.textContent('#siteError'),/short link/);
                assert(await p.isHidden('#siteTransfer'));
            }
            assert.deepEqual(external,[]);
            await p.click('[aria-label="Use Hilltop"]');
            assert.match(await p.textContent('#position'),/Hilltop/);
            await p.fill('#placeName','Back garden');
            const buttonPosition=()=>p.locator('#storePlace').evaluate(b=>b.getBoundingClientRect().top+scrollY);
            const before=await buttonPosition();
            await p.fill('#pair','51.5, 0.02');
            assert.equal(await buttonPosition(),before);
            await p.press('#placeName','Enter');
            assert.equal(await p.locator('#placeList .object').count(),2);
            assert.match(await p.textContent('#placeReply'),/Saved Back garden/);
            await p.click('[aria-label="Use Hilltop"]');
            await click('openMap');
            await p.waitForSelector('.leaflet-tile-loaded');
            assert(tiles.length && tiles.every(t=>t===new URL(url).origin+'/'));
            assert(await fits());
            await p.waitForFunction(()=>!document.querySelector('#usePin').disabled);
            // The light layer is off until asked for, and the notice says where its data comes from.
            assert(!await p.isChecked('#lightLayer'));
            assert.equal(await p.locator('#landMap canvas.leaflet-tile').count(),0);
            assert.match(await p.textContent('#mapNotice'),/own host, only by 5 degree area/);
            await click('closeMap');
            assert.equal(await pair(),'40.42, -3.70');
            await click('openMap');
            await p.waitForSelector('.leaflet-tile-loaded');
            await p.tap('#landMap',{position:{x:50,y:110}});
            await click('usePin');
            assert.notEqual(await pair(),'40.42, -3.70');
            assert.match(await p.textContent('#position'),/Map pin/);
            blocked=true;
            await set('-33.87, 151.21'); // Request a region with no tiles in the image cache.
            const prior=await pair();
            await click('openMap');
            await p.waitForFunction(()=>document.querySelector('#mapHelp').textContent.includes('unavailable'));
            assert(await p.isDisabled('#usePin'));
            await click('closeMap');
            assert.equal(await pair(),prior);
            await p.context().setOffline(true);
            await p.reload();
            assert.equal(await pair(),'40.42, -3.70');
            assert.equal(await p.getAttribute('[aria-label="Use Hilltop"]','aria-pressed'),'true');
            await p.evaluate(()=>Object.defineProperty(navigator,'onLine',{value:false,configurable:true}));
            await click('openMap');
            assert.match(await p.textContent('#siteError'),/offline/);
            await p.click('[aria-label="Use Hilltop"]');
            assert.equal(await pair(),'40.42, -3.70');
            await p.click('nav [data-go=sky]');
            assert(await p.isVisible('#chart'));
            await p.click('nav [data-go=site]');
            await p.click('[aria-label="Delete Hilltop"]');
            await p.click('[aria-label="Delete site"]');
            assert.equal(await p.locator('#placeList .object').count(),1);
            await p.reload();
            assert.equal(await pair(),'51.50, 0.02');
            await p.click('[aria-label="Delete Back garden"]');
            await p.click('[aria-label="Delete site"]');
            assert(await p.isHidden('#places'));
            await p.reload();
            assert.equal(await pair(),'');
            // The page and search index must both work after an offline restart.
            await p.fill('#pair','Madrid');
            await p.waitForSelector('#cityChoices button');
            assert.match(await p.innerText('#cityChoices'),/Colombia/);
            assert.match(await p.innerText('#cityChoices'),/Spain/);
            await p.fill('#pair','Madrid, Colombia');
            await p.locator('#cityChoices button').first().click();
            assert.equal(await pair(),'4.73, -74.26');
            await click('set');
            assert.equal(await p.inputValue('#placeName'),'');
            assert(await p.isHidden('#places'));
            await p.fill('#pair','Sao Paulo, BR');
            await p.locator('#cityChoices button').first().click();
            assert.equal(await p.inputValue('#placeName'),'São Paulo');
            await p.fill('#pair','zzzzzzzzzzzzz');
            await p.waitForFunction(()=>document.querySelector('#cityStatus').textContent.includes('No match'));
            assert.equal(await p.locator('#cityChoices button').count(),0);
            await set('40.42,-3.70');
            assert.equal(await pair(),'40.42, -3.70');
            assert(await fits());
            assert.deepEqual(errors,[]);
            await p.close();
            console.log(width+' px · map links, GPS race, pin choice, local saves, offline reuse and removal passed');
        }
        await skyBrightness(browser);
    } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
