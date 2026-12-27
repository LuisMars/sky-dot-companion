// SPDX-License-Identifier: GPL-3.0-only
// Start a server for docs, then run node test/discovery.cjs.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url=process.env.COMPANION_URL || 'http://127.0.0.1:8765/';
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROME});
    try{
        const context=await browser.newContext({viewport:{width:1366,height:768}});
        const p=await context.newPage();
        const errors=[];
        p.on('pageerror',e=>errors.push(e.message));
        const fits=async()=>{
            const info=await p.evaluate(()=>{
                const box=document.querySelector('#linkStatus').getBoundingClientRect();
                return [
                    document.documentElement.scrollWidth<=innerWidth,
                    box.left>=0 && box.right<=innerWidth && box.top>=0 && box.bottom<=innerHeight,
                    [...document.querySelectorAll('dialog[open]')].every(d=>d.scrollWidth<=d.clientWidth),
                    [...document.querySelectorAll('button')].every(b=>!getComputedStyle(b).textDecorationLine.includes('underline')),
                    document.querySelectorAll('details:not(#listOptions)').length===0,
                    [...document.querySelectorAll('select')].every(s=>s.hidden)
                ];
            });
            assert.deepEqual(info,[true,true,true,true,true,true]);
        };
        const tab=id=>p.click('nav [data-go='+id+']');
        // Media queries settle a frame after the viewport changes.
        const size=async(width,height)=>{
            await p.setViewportSize({width,height});
            await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
        };
        await p.goto(url);
        await p.waitForFunction(()=>navigator.serviceWorker.controller);
        assert.equal(await p.locator('nav button').count(),5);
        assert(await p.isHidden('#toolsToggle'));
        assert(await p.isVisible('#toolLinks'));
        await fits();
        await p.click('#toolLinks [data-go=journal]');
        assert(await p.isVisible('#journal'));
        assert.equal(await p.getAttribute('#toolLinks [aria-current]','data-go'),'journal');
        await tab('plan');
        assert(await p.isVisible('#emptyPlan'));
        assert(await p.isHidden('#planTransfer'));
        assert(await p.isHidden('#jumpSend'));
        assert(await p.isHidden('#shareTargets'));
        await p.click('#sessionLabel');
        await p.click('#sessionPanel [data-close]');
        await tab('gear');
        await p.click('[aria-controls=advisor]');
        assert(await p.isVisible('#adviceResult'));
        await p.click('#linkStatus');
        assert(await p.isVisible('#homeDot'));
        await p.keyboard.press('Escape');
        assert(await p.isVisible('#advisor'));
        await size(320,640);
        await p.click('#toolsToggle');
        await p.keyboard.press('Escape');
        await p.waitForFunction(()=>document.querySelector('#toolsToggle').getAttribute('aria-expanded')==='false');
        assert.equal(await p.evaluate(()=>document.activeElement.id),'toolsToggle');
        assert.equal(await p.locator('#toolsPhone').count(),0);
        await p.click('#linkStatus');
        await p.click('#phoneLink');
        assert(await p.isVisible('#sharePhone img'));
        assert(await p.isHidden('#toolsDialog'));
        await p.keyboard.press('Escape');
        await p.keyboard.press('Escape');
        await tab('gear');
        await p.click('#addScope');
        await p.fill('#scopeName','Travel');
        await p.click('#toolsToggle');
        await size(900,700);
        await p.waitForSelector('#toolsDialog',{state:'hidden'});
        assert.equal(await p.inputValue('#scopeName'),'Travel');
        await fits();
        await p.click('#discardGear');
        await tab('plan');
        await p.click('#listOptions summary');
        await p.click('#openList');
        await tab('site');
        await p.fill('#pair','40.42,-3.70');
        await p.click('#set');
        await tab('sky');
        for(const name of ['M42','Sirius']){
            await p.fill('#query',name);
            await p.click('#results [aria-label="Add '+name+'"]');
        }
        await tab('plan');
        await p.click('#listOptions summary');
        await p.click('#shareTargets');
        const shared=new URL(await p.getAttribute('#publicURL','href'));
        assert.equal(shared.origin,'https://luismars.github.io');
        assert.deepEqual(JSON.parse(decodeURIComponent(shared.hash.slice(6))),['M42','Sirius']);
        assert(await p.isVisible('#planCode'));
        await fits();
        await p.context().setOffline(true);
        const phone=await p.context().newPage();
        await phone.setViewportSize({width:360,height:720});
        await phone.goto(url+shared.hash);
        assert.equal(await phone.locator('#reviewTargets li').count(),2);
        assert.equal(await phone.inputValue('#pair'),'');
        assert.equal(await phone.textContent('#planLabel'),'Plan');
        await phone.click('#appendPlan');
        assert.equal(await phone.textContent('#planLabel'),'Plan (2)');
        await phone.close();
        await p.keyboard.press('Escape');
        await p.keyboard.press('Escape');
        await tab('gear');
        assert.equal(await p.locator('#gear img').count(),0);
        assert.equal(await p.locator('#gearModes button').count(),2);
        assert.equal(await p.locator('#toolLinks [data-go=gearTools]').count(),0);
        for(const id of ['mount','syncPanel']){
            await p.click('#toolLinks [data-go='+id+']');
            assert(await p.isVisible('#'+id+' h1'));
            assert(await p.isHidden('#gear'));
            assert.equal(await p.locator('#destinations [aria-current=page]').count(),1);
        }
        await p.click('#syncPanel [data-go=gearTools]');
        assert(await p.isVisible('#gearFile'));
        assert.equal(await p.getAttribute('#toolLinks [data-go=syncPanel]','aria-current'),'page');
        await tab('gear');
        for(const w of [320,360,430,899,900,1024,1366]){
            await size(w,740);
            await fits();
        }
        await size(390,800);
        await p.click('#toolsToggle');
        await p.click('#toolLinks [data-go=mount]');
        await p.waitForFunction(()=>!document.getElementById('mount-viewer').hidden || document.getElementById('mount-diagram').open);
        for(const [index,name] of ['tube','body','strap','fit','review'].entries()){
            await p.click('[data-stage='+name+']');
            assert.equal(await p.textContent('#mount-count'),'Step '+(index+1)+' of 5');
            const title=await p.locator('#mount-stageTitle').boundingBox();
            assert(title.y>=60 && title.y<460);
            assert(await p.isHidden('#mount-viewer'));
            await fits();
        }
        await p.click('#mount-swap');
        assert(await p.isHidden('#mount-form'));
        assert(await p.isVisible('#mount-model') || await p.isVisible('#mount-plan'));
        await p.click('#mount-swap');
        assert(await p.isVisible('#mount-summary'));
        for(const id of ['mount-supplies','mount-assembly','mount-dock']){
            await p.click('[data-dialog='+id+']');
            assert(await p.isVisible('#'+id));
            if(id==='mount-dock'){
                await p.click('#baseMagnets');
                assert(await p.isHidden('#dockCorners'));
                assert(await p.isVisible('#baseConcept'));
                await p.click('#gripMagnets');
                assert(await p.isVisible('#dockCorners'));
                assert(await p.isVisible('#gripConcept'));
            }
            await fits();
            await p.keyboard.press('Escape');
        }
        assert.deepEqual(errors,[]);
        console.log('Sidebar, menu focus, drafts, offline target handoff and standalone pages passed');
    }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
