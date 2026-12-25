// SPDX-License-Identifier: GPL-3.0-only
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url=process.env.COMPANION_URL||'http://127.0.0.1:8765/';
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROME});
    try{
        const p=await browser.newPage();
        const errors=[];
        p.on('pageerror',e=>errors.push(e.message));
        await p.addInitScript(()=>{
            window.asked=[];
            Object.defineProperty(navigator,'bluetooth',{value:{
                requestDevice(){asked.push('Bluetooth');throw Error('Unexpected request');}
            }});
            navigator.geolocation.getCurrentPosition=()=>asked.push('location');
            const get=HTMLCanvasElement.prototype.getContext;
            HTMLCanvasElement.prototype.getContext=function(type,...args){
                return type==='webgl2'?null:get.call(this,type,...args);
            };
        });
        const fits=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        const home=()=>p.click('nav [data-go=home]');
        await p.goto(url);
        await p.waitForFunction(()=>document.querySelector('#offline').innerText.includes('Ready offline'));
        assert(await p.isVisible('#homeNext'));
        assert(await p.isHidden('#homeTransfers'));
        assert.equal(await p.locator('.homeActions button:visible').count(),2);
        assert(await p.isVisible('#homeMount'));
        await p.setViewportSize({width:320,height:600});
        await p.focus('#homeMount');
        await p.keyboard.press('Enter');
        assert(await p.isVisible('#mount-tube'));
        assert(await p.locator('#mount h1').evaluate(h=>document.activeElement===h));
        await home();
        assert(await p.isHidden('#homeLast'));
        for(const width of [320,390,920,1366]){
            await p.setViewportSize({width,height:800});
            await fits();
            await p.click('#linkStatus');
            assert(await p.isVisible('#homeTransfers'));
            await p.click('#pairSteps');
            assert(await p.isVisible('#homePair ol'));
            await fits();
            await p.keyboard.press('Escape');
            assert(await p.isHidden('#homeDot'));
        }
        await p.click('#homeNext');
        assert(await p.isVisible('#pair'));
        assert(await p.isHidden('#siteNextSteps'));
        await p.click('#linkStatus');
        await p.click('#homeSiteSend');
        assert(await p.isHidden('#siteTransfer'));
        await p.fill('#pair','40.42, -3.70');
        await p.click('#set');
        assert(await p.isVisible('#sendSite'));
        await p.click('nav [data-go=site]');
        assert(await p.isHidden('#sendSite'));
        assert(await p.isVisible('#activeSite'));
        await home();
        assert.match(await p.textContent('#homeHint'),/40.42/);
        await p.click('#homeNext');
        assert(await p.isVisible('#planWithAI'));
        await p.click('#add');
        await p.fill('#query','Sirius');
        await p.locator('#results .object button').first().click();
        await home();
        assert.match(await p.textContent('#homeHint'),/1 object/);
        await p.click('#homeNext');
        assert(await p.isVisible('#saved'));
        for(const [button,destination] of [['#homePlanSend','#planTransfer'],['#homeSiteSend','#sendSite'],['#homeSync','#readAll']]){
            await home();
            await p.click('#linkStatus');
            await p.click(button);
            assert(await p.isVisible(destination),destination);
            if(button==='#homePlanSend')await p.click('#closeTransfer');
        }
        await home();
        assert.deepEqual(await p.evaluate(()=>window.asked),[]);
        await p.click('#theme');
        await fits();
        await p.context().setOffline(true);
        await p.reload();
        assert(await p.isVisible('#home'));
        assert.equal(await p.getAttribute('#homeNext','data-go'),'site');
        await p.click('#homeMount');
        assert.equal(await p.locator('[data-guide] .measure svg').count(),8);
        await p.click('#mount-modeChoices [value="c"]');
        await p.fill('#mount-tube','628.3');
        assert.match(await p.getAttribute('[data-guide=tube] svg','aria-label'),/Diameter 200 mm, Circumference 628.3 mm/);
        await p.click('[data-stage=fit]');
        await p.fill('#mount-radius','');
        const corner='[data-guide=curve] .measure';
        assert.match(await p.getAttribute(corner+' svg','aria-label'),/Check value/);
        await p.fill('#mount-radius','5.2');
        await p.fill('#mount-drop','0');
        await p.setViewportSize({width:320,height:640});
        await fits();
        await p.click(corner);
        assert.match(await p.textContent('#mount-detailText'),/5.2 mm.*Corner drop · 0 mm/);
        assert(await p.locator('#mount-detail').evaluate(d=>d.scrollWidth<=d.clientWidth));
        await p.keyboard.press('Escape');
        assert(await p.locator(corner).evaluate(b=>b===document.activeElement));
        await p.check('#mount-band');
        await p.click('[data-guide=elastic] .measure');
        assert.match(await p.textContent('#mount-detailText'),/USB end/);
        await p.click('#mount-detailClose');
        assert(await p.isHidden('#mount-detail'));
        assert.deepEqual(errors,[]);
        console.log('Home, pairing help, transfer shortcuts, offline startup and measurement drawings passed');
    }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
