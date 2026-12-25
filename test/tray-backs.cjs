// SPDX-License-Identifier: GPL-3.0-only
// Start a server for docs, then run node test/tray-backs.cjs and test/cradle.cjs.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const url=process.env.COMPANION_URL||'http://127.0.0.1:8765/';
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader']});
    try{
        const page=await browser.newPage({viewport:{width:1366,height:840}});
        page.setDefaultTimeout(75000);
        const errors=[];
        page.on('pageerror',err=>errors.push(err.message));
        const stage=name=>page.click('[data-stage='+name+']');
        const back=name=>page.click('[data-back='+name+']');
        const grip=name=>page.check('#mount-'+name);
        const selected=name=>page.getAttribute('[data-back='+name+']','aria-pressed');
        const save=async name=>{
            await stage('review');
            assert(await page.isVisible('#mount-backReview'));
            const file=page.waitForEvent('download');
            await page.click('#mount-download');
            await (await file).saveAs('build-sim/mount-'+name+'.stl');
            console.log(name,'exported');
        };
        fs.mkdirSync('build-sim',{recursive:true});
        await page.goto(new URL('?mount=1&grip=open',url).href);
        await page.waitForSelector('#mount-model:visible');
        assert(await page.isChecked('#mount-open'));
        await back('magnets');
        assert.match(await page.textContent('#mount-key'),/magnet pockets/);
        await page.screenshot({path:'build-sim/open-magnets.png'});
        await save('open-magnets');
        await stage('fit');
        await grip('locked');
        await grip('band');
        assert.equal(await selected('magnets'),'true');
        await save('elastic-magnets');
        await stage('body');
        await back('rear');
        assert(await page.isVisible('#mount-routeHome #mount-exitFront'));
        await page.check('#mount-exitFront');
        assert.match(await page.textContent('#mount-backSummary'),/front/);
        await page.click('#mount-backEdit');
        assert(await page.isChecked('#mount-routeDialog #mount-exitFront'));
        await page.check('#mount-exitRight');
        await page.click('#mount-power [data-close]');
        assert(await page.isChecked('#mount-routeHome #mount-exitRight'));
        await save('elastic-rear');
        await stage('fit');
        await grip('open');
        assert.equal(await selected('rear'),'true');
        await save('open-rear');
        await page.click('#mount-powerButton');
        await page.check('#mount-exitLeft');
        await page.click('#mount-power [data-close]');
        assert.match(await page.textContent('#mount-key'),/left/);
        await save('open-left');
        await stage('fit');
        await grip('band');
        await save('elastic-left');
        for(const [type,name] of [['band','elastic'],['locked','flex'],['open','open']]){
            await stage('fit');
            await grip(type);
            await stage('review');
            for(const end of ['Front','Back']){
                await page.click('#mount-powerButton');
                await page.check('#mount-exit'+end);
                await page.click('#mount-power [data-close]');
                assert.match(await page.textContent('#mount-key'),new RegExp(end.toLowerCase()));
                await save(name+'-'+end.toLowerCase());
            }
        }
        await stage('fit');
        await grip('open');
        await back('usb');
        assert.match(await page.textContent('#mount-key'),/no retaining lip/);
        await page.setViewportSize({width:320,height:680});
        await back('magnets');
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        await page.screenshot({path:'build-sim/open-mobile.png'});
        assert.deepEqual(errors,[]);
        console.log('Open tray, elastic, grip switching and mobile layout passed');
    }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
