// SPDX-License-Identifier: GPL-3.0-only
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url=process.env.COMPANION_URL || 'http://127.0.0.1:8765/';
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROME});
    try{
        for(const [width,height] of [[320,640],[390,800],[430,890]]){
            const p=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true});
            const errors=[];
            p.on('pageerror',e=>errors.push(e.message));
            p.setDefaultTimeout(13000);
            const tapTab=id=>p.tap('nav [data-go='+id+']');
            const mode=async id=>{
                if(id==='advisor')return p.tap('[aria-controls=advisor]');
                await p.tap('#toolsToggle');
                await p.tap('#toolLinks [data-go='+id+']');
            };
            const fits=async()=>{
                assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
                assert.equal(await p.locator('nav [aria-current=page]').count(),1);
            };
            await p.goto(url);
            await p.waitForFunction(()=>document.querySelector('#offline').innerText.includes('Ready offline'));
            await fits();
            const nav=await p.locator('nav').boundingBox();
            assert(nav.y+nav.height<=height+1);
            for(const b of await p.locator('nav button').all()){
                const r=await b.boundingBox();
                assert(r.width>=44 && r.height>=44 && r.x>=0 && r.x+r.width<=width+1);
            }
            await tapTab('gear');
            assert(await p.isHidden('#scopeName'));
            assert(await p.isHidden('#lensName'));
            await p.tap('#exampleKit');
            await p.tap('#editScope');
            await p.locator('#tube').scrollIntoViewIfNeeded();
            const tube=await p.locator('#tube').boundingBox();
            assert(tube.y+tube.height<=nav.y);
            await p.fill('#scopeName','Travel');
            await p.fill('#aperture','80');
            await p.fill('#tube','480');
            await mode('advisor');
            assert.match(await p.textContent('#adviceResult'),/edits in Setup/);
            await mode('syncPanel');
            await p.tap('#syncPanel [data-go=gearTools]');
            assert(await p.isVisible('#gearFile'));
            await p.tap('#gearTools [data-go=syncPanel]');
            if(await p.evaluate(()=>!!navigator.bluetooth))assert(await p.isVisible('#readAll'));
            else{
                assert(await p.isVisible('#readAll'));
                await p.tap('#syncPhone');
                assert(await p.isVisible('#sharePhone'));
                await p.tap('#sharePhone [data-close]');
            }
            await tapTab('sky');
            await tapTab('gear');
            assert.equal(await p.inputValue('#scopeName'),'Travel');
            await p.tap('#saveGear');
            await p.tap('#editLens');
            assert(await p.isVisible('#lensName'));
            await p.fill('#lensName','Wide');
            await p.tap('#saveGear');
            await mode('advisor');
            assert.match(await p.textContent('#kitSummary'),/Travel.*80\/480/);
            await tapTab('site');
            await p.fill('#pair','40.42,-3.70');
            await p.tap('#set');
            await tapTab('sky');
            const point=await p.evaluate(()=>{
                const box=document.querySelector('#chart').getBoundingClientRect();
                const star=chartPoints.find(q=>Math.hypot(q.x,q.y)<90);
                return {x:box.x+(star.x+160)*box.width/320,y:box.y+(star.y+160)*box.height/320};
            });
            await p.touchscreen.tap(point.x,point.y);
            await p.locator('#chartChoice button').first().tap();
            assert.equal(await p.textContent('#planLabel'),'Plan (1)');
            await tapTab('plan');
            assert.equal(await p.locator('#saved .object').count(),1);
            await p.tap('#theme');
            await fits();
            await p.context().setOffline(true);
            await p.goto(new URL('?gear=1&v=014-2',url).href);
            assert.equal(await p.inputValue('#lensName'),'Wide');
            await p.tap('#editScope');
            assert(await p.isVisible('#scopeName'));
            assert.equal(await p.getAttribute('html','data-theme'),'night');
            await fits();
            assert.deepEqual(errors,[]);
            await p.close();
            console.log(width+' px · Gear, drafts, saved setup, chart taps, plan, night and offline link passed');
        }
    }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
