// SPDX-License-Identifier: GPL-3.0-only
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const url=process.env.COMPANION_URL||'http://127.0.0.1:8765/';
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROME});
    try{
        const errors=[];
        const p=await browser.newPage({viewport:{width:320,height:640}});
        p.on('pageerror',e=>errors.push(e.message));
        await p.addInitScript(()=>{
            window.stats={chooser:0,opened:0,writes:0,closed:0};
            const device=new EventTarget();
            device.id='remembered-dot';
            let tag;
            const service={async getCharacteristic(uuid){
                if(uuid.startsWith('814d2291'))return {async writeValueWithResponse(v){
                    stats.writes++;
                    tag=v.getUint32(2,true).toString(16).padStart(8,'0');
                }};
                if(!uuid.startsWith('814d2292'))throw Error('Incorrect reply characteristic');
                return {async readValue(){
                    if(window.drop){device.gatt.disconnect();throw new DOMException('lost','NetworkError');}
                    return new TextEncoder().encode(tag+' applied');
                }};
            }};
            device.gatt={
                connected:false,
                async connect(){
                    stats.opened++;
                    this.connected=true;
                    return {async getPrimaryService(){return service;}};
                },
                disconnect(){
                    if(!this.connected)return;
                    this.connected=false;
                    stats.closed++;
                    device.dispatchEvent(new Event('gattserverdisconnected'));
                }
            };
            Object.defineProperty(navigator,'bluetooth',{value:{
                async requestDevice(){stats.chooser++;return device;},
                async getDevices(){return [device];}
            }});
            Object.defineProperty(navigator,'clipboard',{value:{async writeText(text){window.copied=text;}}});
        });
        const click=selector=>p.locator(selector).click();
        const stats=()=>p.evaluate(()=>window.stats);
        const fits=()=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
            [...document.querySelectorAll('dialog[open]')].every(d=>d.scrollWidth<=d.clientWidth));
        await p.goto(url);
        await p.waitForFunction(()=>navigator.serviceWorker.controller);
        assert.equal(await p.textContent('#home .primary'),'Plan a session');
        assert.equal(await p.innerText('#installDot'),'Install on Kode Dot');
        await click('#installDot');
        assert(await p.isVisible('main > section#installGuide h1'));
        assert(await p.isHidden('#home'));
        await p.waitForFunction(()=>!document.querySelector('#buildStatus').textContent.startsWith('Checking'));
        if(fs.existsSync('docs/local-build/skyhopper-24.bin')){
            assert(await p.isVisible('#downloadDot'));
            const pending=p.waitForEvent('download');
            await click('#downloadDot');
            const file=await pending;
            assert.equal(file.suggestedFilename(),'skyhopper.bin');
            const bytes=fs.readFileSync(await file.path());
            assert.equal(createHash('sha256').update(bytes).digest('hex'),'7df19efe0a0948dc663519c6a773b122adf3b78155fcd19aaa02f959de961350');
        }else assert(await p.isHidden('#downloadDot'));
        assert(await fits());
        await click('#installedDot');
        assert.equal((await stats()).chooser,0);
        await click('#startLink');
        await p.waitForSelector('#endLink:visible');
        assert.deepEqual(await stats(),{chooser:1,opened:1,writes:0,closed:0});
        assert(await fits());
        await click('#homeSiteSend');
        await p.fill('#pair','40.42,-3.70');
        await click('#set');
        await click('#sendSite');
        await p.waitForSelector('#firstHop:visible');
        await click('nav [data-go=sky]');
        await p.fill('#query','Sirius');
        await p.locator('#results .object button').first().click();
        await click('#reviewPlan');
        assert(await p.isHidden('#planScope'));
        await click('#jumpSend');
        assert.match(await p.innerText('#planTransfer'),/Only targets go to the Dot/);
        assert.equal(await p.locator('#planTransfer input').count(),0);
        assert.equal(await p.textContent('#transferObjects'),'Sirius');
        await click('#send');
        await p.waitForFunction(()=>document.querySelector('#feedback').textContent.includes('Applied'));
        assert.deepEqual(await stats(),{chooser:1,opened:1,writes:2,closed:0});
        assert(await p.isVisible('#bringLog'));
        assert(await p.isHidden('#planMethods'));
        await click('#closeTransfer');
        assert(await p.isVisible('#returnLog'));
        await click('#jumpSend');
        await p.evaluate(()=>window.drop=true);
        await click('#send');
        await p.waitForFunction(()=>document.querySelector('#linkStatus').textContent==='Reconnect');
        await click('#closeTransfer');
        await click('#linkStatus');
        await click('#startLink');
        await p.waitForFunction(()=>document.querySelector('#linkStatus').textContent==='Connected');
        assert.deepEqual(await stats(),{chooser:1,opened:2,writes:3,closed:1});
        await p.reload();
        await p.waitForFunction(()=>document.querySelector('#linkStatus').textContent==='Reconnect');
        assert.equal(await p.textContent('#linkStatus'),'Reconnect');
        assert.deepEqual(await stats(),{chooser:0,opened:0,writes:0,closed:0});
        assert(await p.isVisible('#resumeLog'));
        await click('#linkStatus');
        await click('#startLink');
        await p.waitForFunction(()=>document.querySelector('#linkStatus').textContent==='Connected');
        assert.deepEqual(await stats(),{chooser:0,opened:1,writes:0,closed:0});
        await click('#endLink');
        assert.equal((await stats()).closed,1);
        await click('#closeDot');
        await p.context().setOffline(true);
        await p.reload();
        assert.equal(await p.innerText('#home .primary'),'Import observations');
        await click('#homeNext');
        assert(await p.isVisible('#pair'));
        await click('nav [data-go=home]');
        assert.equal(await p.innerText('#home .primary'),'Connect');
        assert.equal((await stats()).chooser,0);
        assert.equal(await p.innerText('#linkStatus'),'Connect');
        await click('#homeConnect');
        await click('#phoneLink');
        assert(await p.locator('#sharePhone img').evaluate(img=>img.naturalWidth===287));
        await click('#copyURL');
        assert.equal(await p.evaluate(()=>window.copied),'https://luismars.github.io/sky-dot-companion/');
        assert(await fits());
        // Exercise the post-publication guide without contacting any store.
        await click('#sharePhone [data-close]');
        await click('#closeDot');
        const fixture='https://app.kode.diy/app/fixture';
        await p.evaluate(link=>document.querySelector('meta[name=kode-listing]').content=link,fixture);
        await click('#toolsToggle');
        await click('#toolsInstall');
        assert(await p.isHidden('#testInstall'));
        assert(await p.isVisible('#openStore'));
        assert.equal(await p.getAttribute('#openStore','href'),fixture);
        await p.goto(new URL('?install=1',url).href);
        assert(await p.isVisible('#installGuide h1'));
        assert(await fits());
        assert.deepEqual(errors,[]);
        console.log('Install, first session, reused connection, dropped transfer, reconnect without replay and offline QR passed');
    }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
