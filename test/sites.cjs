// SPDX-License-Identifier: GPL-3.0-only
// Map gestures use local test tiles. No coordinates leave the browser.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url=process.env.COMPANION_URL || 'http://127.0.0.1:8765/';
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
    } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
