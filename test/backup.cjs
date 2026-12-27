// SPDX-License-Identifier: GPL-3.0-only
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const url=process.env.COMPANION_URL || 'http://127.0.0.1:8765/';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--disable-webgl']});
 try{
    const p=await browser.newPage({viewport:{width:360,height:800}});
    const errors=[];
    p.on('pageerror',err=>errors.push(err.message));
    p.setDefaultTimeout(20000);
    // Stand in for the OS picker with a real, isolated Chromium directory.
    await p.addInitScript(()=>{
        window.dir=async()=>(await navigator.storage.getDirectory()).getDirectoryHandle('private',{create:true});
        window.showDirectoryPicker=dir;
        const permission=FileSystemHandle.prototype.queryPermission;
        FileSystemHandle.prototype.queryPermission=function(options){
            return sessionStorage.denied?Promise.resolve('prompt'):permission.call(this,options);
        };
        window.copies=async()=>{
            const files=[];
            for await(const entry of (await dir()).values()){
                const text=await (await entry.getFile()).text();
                if(text)files.push(JSON.parse(text));
            }
            return files;
        };
    });
    await p.goto(new URL('?backup=1',url).href);
    await p.waitForSelector('#pickFolder');
    await p.evaluate(()=>{
        localStorage.setItem(storageKey+':sites',JSON.stringify([{name:'Home',point:[4510,-400],current:true,sky:{value:21.4,from:'user'},bortle:4}]));
        localStorage.setItem(gearKey,JSON.stringify({...kit,scopeNames:['Saved scope','','']}));
        localStorage.setItem(storageKey,JSON.stringify([{name:'Night',objects:[[0,catalog[0][0]]]}]));
        localStorage.setItem('test-secret','private');
    });
    const download=async()=>{
        const event=p.waitForEvent('download');
        await p.click('#saveBackup');
        return JSON.parse(fs.readFileSync(await (await event).path(),'utf8'));
    };
    const manual=await download();
    assert.equal(manual.sites,undefined);
    assert(!JSON.stringify(manual).includes('test-secret'));
    assert.equal(manual.gear.telescopes[0].name,'Saved scope');
    await p.check('#backupSites');
    await p.click('#pickFolder');
    await p.waitForFunction(()=>$('folderState').textContent.includes('Saved in'));
    assert.equal((await p.evaluate(()=>copies())).length,1);
    await p.screenshot({path:'build-sim/backup-360.png'});
    await p.evaluate(()=>sessionStorage.denied='yes');
    await p.reload();
    await p.waitForSelector('#stopFolder');
    assert.equal(await p.textContent('#pickFolder'),'Reconnect');
    assert.equal((await p.evaluate(()=>copies())).length,1);
    await p.evaluate(()=>delete sessionStorage.denied);
    await p.click('#pickFolder');
    await p.waitForFunction(()=>$('folderState').textContent.includes('Saved in'));
    assert.equal((await p.evaluate(()=>copies())).length,2);
    await p.click('#backupDialog [data-close]');
    await p.fill('#logName','M42');
    await p.fill('#note','Windy');
    await p.click('#record');
    await p.waitForFunction(()=>readJournal().length===1);
    await assert.doesNotReject(async()=>{
        for(let i=0;i<100;i++){
            if(await p.evaluate(async()=>(await copies()).some(d=>d.log.length)))return;
            await p.waitForTimeout(100);
        }
        throw Error("No saved snapshot after update");
    });
    const data=await p.evaluate(async()=>(await copies()).find(d=>d.log.length));
    assert.deepEqual(data.sites[0].point,[4510,-400]);
    assert.equal(data.log[0].note,'Windy');
    await p.click('#openBackup');
    await p.click('#stopFolder');
    await p.waitForSelector('#stopFolder',{state:'hidden'});
    await p.evaluate(()=>localStorage.clear());
    await p.reload();
    const restore=async d=>p.setInputFiles('#backupFile',{name:'sample.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(d))});
    await restore({...data,sites:[{name:'bad',point:[10000,0]}]});
    await p.waitForFunction(()=>$('restoreMessage').textContent.startsWith('Cannot'));
    assert.equal(await p.evaluate(()=>readJournal().length),0);
    for(const bad of [{sky:{value:14.9,from:'user'}},{sky:{value:22.2,from:'user'}},{sky:{value:'21',from:'user'}},
        {sky:{value:21,from:'assumed'}},{sky:null},{bortle:0},{bortle:10},{bortle:2.5}]){
        await p.evaluate(()=>$('restoreMessage').textContent='');
        await restore({...data,sites:[{...data.sites[0],...bad}]});
        await p.waitForFunction(()=>$('restoreMessage').textContent.startsWith('Cannot'),null,{timeout:3000});
    }
    await restore(data);
    await p.waitForSelector('#confirmRestore');
    assert.equal(await p.evaluate(()=>readJournal().length),0);
    await p.evaluate(()=>localStorage.setItem(logKey,'[]'));
    await p.click('#confirmRestore');
    await p.waitForFunction(()=>$('restoreMessage').textContent.startsWith('Saved data changed'));
    await restore(data);
    await p.click('#confirmRestore');
    await p.waitForFunction(()=>$('restoreMessage').textContent.startsWith('Restored'));
    assert.deepEqual(await p.evaluate(()=>[readJournal()[0].note,readLists()[0].name,loadKit().scopeNames[0],stored(storageKey+':sites',[])[0].name]),['Windy','Night','Saved scope','Home']);
    assert.deepEqual(await p.evaluate(()=>{const s=stored(storageKey+':sites',[])[0];return [s.sky,s.bortle];}),[{value:21.4,from:'user'},4]);
    assert.deepEqual(await p.evaluate(()=>currentSky()),{value:21.4,from:'user'});
    await restore(data);
    await p.waitForFunction(()=>$('restoreMessage').textContent.includes('Nothing new'));
    assert.equal(await p.evaluate(()=>readJournal().length),1);
    await p.waitForTimeout(1200);
    assert.equal((await p.evaluate(()=>copies())).length,3);
    await restore({...data,sites:[{name:'Home',point:[4510,-400]},{name:'Elder',point:[100,200]}]});
    await p.click('#confirmRestore');
    await p.waitForFunction(()=>$('restoreMessage').textContent.startsWith('Restored'));
    assert.deepEqual(await p.evaluate(()=>stored(storageKey+':sites',[]).map(s=>[s.name,s.sky?.value??null])),[['Home',21.4],['Elder',null]]);
    await p.addInitScript(()=>{delete window.showDirectoryPicker;});
    await p.setViewportSize({width:320,height:680});
    await p.reload();
    await p.waitForSelector('#saveBackup');
    assert(!await p.isVisible('#pickFolder'));
    assert.equal((await download()).log[0].note,'Windy');
    assert(await p.evaluate(()=>$('backupDialog').scrollWidth<=$('backupDialog').clientWidth));
    assert.deepEqual(errors,[]);
    console.log('Private folder snapshots, reload, site consent, review, conflict, restore, duplicate and stop passed.');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
