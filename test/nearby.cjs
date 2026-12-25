// SPDX-License-Identifier: GPL-3.0-only
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url=process.env.COMPANION_URL || 'http://127.0.0.1:8765/';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--disable-webgl']});
 try{
    const p=await browser.newPage({viewport:{width:360,height:800},serviceWorkers:'block'});
    const errors=[],calls=[];
    p.on('pageerror',err=>errors.push(err.message));
    p.setDefaultTimeout(15000);
    let available=true;
    await p.route(/^http:\/\/(sky-dot\.local|192\.168\.1\.20)\//,async route=>{
        const req=route.request(),u=new URL(req.url());
        calls.push([u.hostname,u.pathname,req.method()]);
        const headers={'Access-Control-Allow-Origin':new URL(url).origin};
        if(req.method()==='GET'){
            assert.equal(u.pathname,'/.well-known/dot-host');
            return route.fulfill({headers,json:{dotHost:1,app:available || u.hostname!=='sky-dot.local'?'sky-dot':'other',read:true}});
        }
        assert.equal(req.method(),'POST');
        assert.equal(u.pathname,'/api/read');
        assert.equal(u.search,'');
        assert(!req.headers().referer && !req.headers().cookie);
        if(req.postData()!=='12345678')return route.fulfill({status:403,headers});
        await route.fulfill({headers,body:Buffer.from([76,1,1,0,0,0,0,0,0])});
    });
    await p.goto(url);
    await p.click('#linkStatus');
    await p.waitForFunction(()=>$('homeWifi').textContent.startsWith('Found'));
    assert.deepEqual(calls,[['sky-dot.local','/.well-known/dot-host','GET']]);
    await p.click('#homeImport');
    await p.waitForSelector('#wifiCode');
    await p.screenshot({path:'build-sim/nearby-360.png'});
    assert(!calls.some(c=>c[2]==='POST'));
    await p.fill('#wifiCode','00000000');
    await p.click('#wifiSubmit');
    await p.waitForFunction(()=>$('observedStatus').textContent.includes('Could not'));
    assert.equal(await p.inputValue('#wifiCode'),'');
    const read=async()=>{
        await p.fill('#wifiCode','12345678');
        await p.click('#wifiSubmit');
    };
    await read();
    await p.waitForSelector('#saveObserved');
    assert.equal(await p.locator('#history article').count(),0);
    await p.click('#saveObserved');
    await p.waitForSelector('#history article');
    assert.equal(await p.evaluate(()=>readJournal()[0].utc),'');
    available=false;
    await p.click('#openObserved');
    await p.waitForSelector('#wifiIP');
    for(const address of ['192.168.01.2','127.0.0.1','10.1.1.1@invalid','8.8.8.8','172.32.0.1','10.4.0.256']){
        await p.fill('#wifiIP',address);
        await p.click('#findWifi');
        await p.waitForFunction(()=>$('wifiStatus').textContent.includes('private IPv4'));
    }
    await p.fill('#wifiIP','192.168.1.20');
    await p.click('#findWifi');
    await read();
    await p.waitForFunction(()=>$('observedStatus').textContent.includes('already'));
    assert.equal(await p.locator('#history article').count(),1);
    assert.equal(calls.at(-1)[0],'192.168.1.20');
    assert.deepEqual(errors,[]);
    console.log('Wi-Fi identity check, wrong code, review, unknown time, private IP fallback and deduplication passed.');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
