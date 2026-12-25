// SPDX-License-Identifier: GPL-3.0-only
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url=process.env.COMPANION_URL || 'http://127.0.0.1:8765/';
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROME});
    try{
        for(const width of [390,1366,320]){
            const p=await browser.newPage({viewport:{width,height:width===320?640:820}});
            p.setDefaultTimeout(12000);
            const errors=[];
            p.on('pageerror',err=>{errors.push(err.message);console.error(err.message);});
            const click=id=>p.click('#'+id);
            const shot=async label=>{
                assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),label);
                await p.screenshot({path:'build-sim/editor-'+label+'-'+width+'.png'});
            };
            const get=()=>p.evaluate(()=>JSON.parse(localStorage.getItem(gearKey)));
            const add=async (key,fields)=>{
                await click('add'+key);
                for(const [id,value] of Object.entries(fields))await p.fill('#'+id,String(value));
                assert(await p.isEnabled('#saveGear'));
                await shot(key);
                await click('saveGear');
            };
            const remove=async key=>{
                await click('edit'+key);
                await click('deleteGear');
                await p.click('#gearRemoval [aria-label=Delete]');
            };
            await p.goto(new URL('?gear=1',url).href);
            await p.waitForFunction(()=>navigator.serviceWorker.controller);
            await shot('first');
            await add('Scope',{scopeName:'Travel 80',aperture:80,tube:480});
            assert.deepEqual((await get()).scopes,[[80,480,-1],null,null]);
            assert(await p.isHidden('#sendGear'));
            await add('Lens',{lensName:'Wide',focal:24,afov:68});
            assert(await p.isVisible('#sendGear'));
            await add('Lens',{lensName:'Detail',focal:8,afov:60});
            await add('Scope',{scopeName:'Backyard',aperture:150,tube:750});
            await shot('setup');
            await click('open-gearAI');
            assert(!/Backyard/.test(await p.inputValue('#gearPrompt')));
            await click('includeGear');
            assert.match(await p.inputValue('#gearPrompt'),/Backyard/);
            await p.click('#gearAI [data-close]');
            await click('open-gearAI');
            assert(!/Backyard/.test(await p.inputValue('#gearPrompt')));
            await p.keyboard.press('Escape');
            await click('editScope');
            await click('deleteGear');
            await p.click('#gearRemoval [aria-label=Cancel]');
            await click('discardGear');
            assert.equal((await get()).scopeNames[1],'Backyard');
            await remove('Lens');
            assert.deepEqual((await get()).lenses,[[24,68,0],null,null,null]);
            assert.deepEqual((await get()).scopes,[[80,480,0],[150,750,0],null]);
            await p.click('#scopeChoices [value="0"]');
            await remove('Scope');
            await p.context().setOffline(true);
            await p.reload();
            assert.equal(await p.inputValue('#scopeName'),'Backyard');
            assert.equal((await get()).active,1);
            assert(await p.isHidden('#scopeChoices [value="0"]'));
            assert(await p.isHidden('#lensChoices [value="1"]'));
            await p.click('[aria-controls=advisor]');
            assert.doesNotMatch(await p.textContent('#adviceResult'),/Detail/);
            await p.click('[aria-controls=setup]');
            await remove('Scope');
            await remove('Lens');
            await p.reload();
            assert(await p.isHidden('#editLens'));
            assert(await p.isHidden('#editScope'));
            await click('open-gearAI');
            await shot('ai');
            const proposal=JSON.parse((await p.inputValue('#gearPrompt')).split('\n').find(line=>line.startsWith('{')));
            await p.fill('#gearJSON',JSON.stringify(proposal));
            await click('reviewGear');
            assert.equal((await get()).active,-1);
            await click('applyGear');
            assert(await p.isHidden('#gearAI'));
            assert.equal((await get()).scopeNames[0],'Travel 80/480');
            assert.equal((await get()).lenses[0],null);
            assert(await p.isVisible('#editBarlow'));
            await remove('Scope');
            await remove('Lens');
            await add('Lens',{lensName:'First',focal:20,afov:50});
            assert.equal((await get()).active,-1);
            assert(await p.isHidden('#sendGear'));
            await add('Scope',{scopeName:'Second',aperture:90,tube:650});
            assert.deepEqual((await get()).scopes[0],[90,650,0]);
            assert(await p.isVisible('#sendGear'));
            assert.deepEqual(errors,[]);
            await p.close();
            console.log(width,'px · create, cancel, delete, stable slots, offline restore and AI review passed');
        }
    }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
