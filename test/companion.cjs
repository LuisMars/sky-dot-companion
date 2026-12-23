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
                const now=Date.parse('2026-12-23T23:00:00Z');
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
            assert.equal(await page.textContent('#send'),'Send to Kode Dot');
            assert.match(await page.textContent('label:has(#useList)'),/Save on Kode Dot/);
            await page.locator('#saved .object').first().locator('button').first().click();
            await capture('web-plan');
            await click('#send');
            await page.waitForFunction(()=>document.querySelector('#feedback').textContent.startsWith('Applied'));
            assert.equal(await page.textContent('#feedback'),'Applied on the Kode Dot.');
            const bytes=await page.evaluate(()=>window.bytes);
            assert.equal(bytes.length,22);
            fs.writeFileSync('build-sim/from-web.bin',Buffer.from(bytes));
            assert.deepEqual(errors,[]);
            await page.close();
        }
        const basic=await browser.newPage();
        await basic.addInitScript(()=>Object.defineProperty(navigator,'bluetooth',{value:undefined}));
        await basic.goto(process.env.COMPANION_URL||'http://127.0.0.1:8765/');
        await basic.fill('#pair','-33.87, 151.21');
        await basic.click('#set');
        assert.match(await basic.textContent('#position'),/33.87° S/);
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
