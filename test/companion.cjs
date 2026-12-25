// SPDX-License-Identifier: GPL-3.0-only
// Run from the app root with Playwright, with the local server running.
const { chromium }=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROME});
    try{
        for(const width of [320,390,430]){
            const page=await browser.newPage({viewport:{width,height:844},isMobile:true,hasTouch:true,
                permissions:['geolocation'],geolocation:{latitude:40.42,longitude:-3.70}});
            const errors=[];
            page.on('pageerror',e=>errors.push(e.message));
            await page.addInitScript(()=>{
                let now=Date.parse('2026-12-23T23:00:00Z')-90000;
                Date.now=()=>now;
                const service={
                    async getCharacteristic(uuid) {
                        if (uuid.startsWith('814d2291')) return {async writeValueWithResponse(v){
                            window.bytes=[...new Uint8Array(v.buffer)];
                            window.tag=v.getUint32(2,true).toString(16).padStart(8,'0');
                        }};
                        if(!uuid.startsWith('814d2292')) throw Error('Wrong reply UUID');
                        return {async readValue(){return new TextEncoder().encode(window.tag+' applied');}};
                    }
                };
                Object.defineProperty(navigator,'bluetooth',{value:{
                    async requestDevice({filters}) {
                        now+=90000;
                        if (!filters[0].services[0].startsWith('814d2290')) throw Error('Wrong service');
                        return {gatt:{async connect(){return {async getPrimaryService(){return service;}};}}};
                    }
                }});
            });
            await page.goto(process.env.COMPANION_URL||'http://127.0.0.1:8765/');
            assert.equal(await page.title(),'Sky Dot');
            assert.equal(await page.locator('header strong').textContent(),'Sky Dot');
            assert.equal(await page.locator('header img').evaluate(img=>img.naturalWidth),128);
            page.setDefaultTimeout(4000);
            const click=s=>page.locator(s).click();
            async function capture(name) {
                assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,name);
                await page.screenshot({path:'build-sim/'+name+'-'+width+'.png'});
            }
            await capture('web-home');
            await click('#homeNext');
            await capture('web-site');
            await page.fill('#pair','91, -3.70');await click('#set');
            assert.match(await page.textContent('#siteError'),/latitude/);
            await click('#locate');
            await page.waitForFunction(()=>document.querySelector('#position').textContent.includes('40.42'));
            await click('nav [data-go=sky]');
            await capture('web-sky');
            for (const q of ['M41','M 42','Sirius']) {
                await page.fill('#query',q);
                const first=page.locator('#results .object').first();
                assert((await first.textContent()).startsWith(q.replace(' ','')));
                await first.locator('button').click();
            }
            await click('nav [data-go=plan]');
            assert.equal(await page.textContent('#send'),'Send over Bluetooth');
            assert(await page.isHidden('#planTransfer'));
            await page.locator('#saved .object').first().locator('button').first().click();
            await capture('web-plan');
            await click('#jumpSend');
            assert.equal(await page.textContent('#transferObjects'),'M41, M42, Sirius');
            assert.match(await page.textContent('#activeTarget'),/M41/);
            await click('#send');
            await page.waitForFunction(()=>document.querySelector('#feedback').textContent.startsWith('Applied'));
            assert.equal(await page.textContent('#feedback'),'Applied on the Kode Dot.');
            await click('#closeTransfer');
            await click('nav [data-go=home]');
            await click('#linkStatus');
            assert.match(await page.textContent('#homeLast'),/Applied on the Kode Dot/);
            const bytes=await page.evaluate(()=>window.bytes);
            assert.equal(bytes.length,22);
            assert.equal(bytes[1],0);
            assert(bytes.slice(6,14).every(v=>v===0));
            fs.writeFileSync('build-sim/from-plan.bin',Buffer.from(bytes));
            // The firmware simulator also exercises legacy combined requests.
            const combined=await page.evaluate(()=>[...new Uint8Array(packet(1,{site,time:true,target,ids:[...saved]}).buffer)]);
            assert.equal(Buffer.from(combined).readUInt32LE(10),1798066800);
            fs.writeFileSync('build-sim/from-web.bin',Buffer.from(combined));
            assert.deepEqual(errors,[]);
            await page.close();
        }
        const basic=await browser.newPage();
        await basic.addInitScript(()=>Object.defineProperty(navigator,'bluetooth',{value:undefined}));
        await basic.goto(process.env.COMPANION_URL||'http://127.0.0.1:8765/');
        await basic.click('#linkStatus');
        assert(await basic.isVisible('#homeTransfers'));
        await basic.click('#closeDot');
        await basic.click('#homeNext');
        await basic.fill('#pair','-33.87, 151.21');
        await basic.click('#set');
        assert.match(await basic.textContent('#position'),/33.87° S/);
        await basic.click('nav [data-go=home]');
        await basic.click('#linkStatus');
        assert(await basic.isVisible('#homeManual'));
        assert.equal(await basic.textContent('#homeLat'),'-33.87°');
        assert.equal(await basic.textContent('#homeLon'),'151.21°');
        assert.match(await basic.textContent('#homeUTC'),/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
        await basic.click('#closeDot');
        await basic.click('nav [data-go=plan]');
        assert(await basic.isDisabled('#send'));
        await basic.evaluate(()=>navigator.serviceWorker.ready);
        await basic.waitForFunction(()=>navigator.serviceWorker.controller);
        await basic.context().setOffline(true);
        await basic.reload();
        assert.equal(await basic.inputValue('#pair'),'');
        await basic.click('nav [data-go=sky]');
        await basic.fill('#query','arcturus');
        assert((await basic.locator('#results .object').first().textContent()).startsWith('Arcturus'));
        console.log('Offline restart and catalog search passed');
        console.log('Site, sky, plan, mock Bluetooth, manual coordinate fallback and 320/390/430 px checks passed');
    } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
