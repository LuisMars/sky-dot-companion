// SPDX-License-Identifier: GPL-3.0-only
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const url=process.env.COMPANION_URL || 'http://127.0.0.1:8765/';
const legacy={active:0,ring:false,scopes:[[110,600,0],[80,480,1],[150,750,0]],lenses:[[25,50,0],[32,50,0],[12.5,60,0],[6,68,0]]};
const patch={version:1,telescopes:[],eyepieces:[{slot:1,name:'Wide 23',focalLengthMm:23.1,apparentFieldDeg:60,fieldStopMm:0}]};
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROME});
    try{
        for(const width of [320,390,430]){
            const errors=[];
            const phone=async()=>{
                const p=await browser.newPage({viewport:{width,height:800},isMobile:true,hasTouch:true});
                p.on('pageerror',e=>errors.push(e.message));
                p.setDefaultTimeout(7500);
                await p.addInitScript(()=>{
                    Object.defineProperty(navigator,'clipboard',{value:{async writeText(text){window.copied=text;}}});
                    Object.defineProperty(navigator,'bluetooth',{value:{async requestDevice(){window.sent=true;throw Error();}}});
                });
                await p.goto(new URL('?map=1',url).href);
                await p.waitForFunction(()=>document.querySelector('#offline').innerText.includes('Ready offline'));
                return p;
            };
            let p=await phone();
            const click=id=>p.click('#'+id),fill=(id,text)=>p.fill('#'+id,String(text));
            const input=id=>p.inputValue('#'+id);
            const open=async()=>{await p.click('#toolsToggle');await p.click('#toolLinks [data-go=syncPanel]');await p.click('#syncPanel [data-go=gearTools]');};
            const data=()=>p.evaluate(()=>JSON.parse(localStorage.getItem(gearKey)));
            const visibleResult=async()=>{
                const result=await p.locator('#gearResult').boundingBox();
                const nav=await p.locator('nav').boundingBox();
                assert(result && result.y>=0 && result.y+result.height<=nav.y,'Review feedback must be visible above navigation');
            };
            const shot=async label=>{
                assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),label);
                await p.screenshot({path:'build-sim/gear-'+label+'-'+width+'.png'});
            };
            await p.evaluate(k=>localStorage.setItem(gearKey,JSON.stringify(k)),legacy);
            await p.reload();
            await p.click('nav [data-go=gear]');
            assert.equal(await input('aperture'),'110');
            await p.click('#scopeChoices [value="1"]');
            await p.click('#lensChoices [value="2"]');
            await p.click('#editScope');
            await fill('scopeName','Travel 90');
            await fill('tube',625);
            await fill('aperture',90);
            await click('saveGear');
            await click('editLens');
            await fill('lensName','Wide 12.5');
            await fill('focal',12.5);
            await fill('afov',62);
            await fill('stop',11);
            await click('ring');
            await click('saveGear');
            const original=await data();
            await open();
            await click('copyGear');
            const copied=JSON.parse(await p.evaluate(()=>window.copied));
            const download=p.waitForEvent('download');
            await click('backupGear');
            const bytes=fs.readFileSync(await (await download).path());
            const backup=JSON.parse(bytes);
            assert.deepEqual(backup,copied);
            assert.equal(backup.activeScope,2);
            assert.equal(backup.fieldRing,true);
            assert.equal(backup.telescopes.length,3);
            assert.equal(backup.eyepieces.length,4);
            assert.equal(backup.telescopes[1].eyepieceSlot,3);
            assert.equal(backup.eyepieces[2].name,'Wide 12.5');
            assert.deepEqual(Object.keys(backup).sort(),['activeScope','eyepieces','fieldRing','telescopes','version']);
            await p.close();
            p=await phone();
            await open();
            await shot('backup');
            await p.setInputFiles('#gearFile',{name:'backup.json',mimeType:'application/json',buffer:bytes});
            await p.waitForSelector('#gearReview');
            assert.equal(await data(),null);
            assert.match(await p.textContent('#gearChanges'),/Travel 90/);
            await shot('review');
            await click('applyGear');
            assert.deepEqual(await data(),original);
            assert.equal(await input('scopeName'),'Travel 90');
            assert.match(await p.textContent('#power'),/50.0× · 1.01°/);
            const packet=Buffer.from(await p.evaluate(()=>[...new Uint8Array(gearPacket(42).buffer)]));
            assert.equal(packet.length,18);
            assert.deepEqual([...packet.subarray(6,8)],[1,2]);
            assert.deepEqual([8,10,12,14,16].map(i=>packet.readUInt16LE(i)),[90,625,125,62,110]);
            await p.click('#fileGearAI');
            await click('copyGearPrompt');
            const prompt=await p.evaluate(()=>window.copied);
            assert.match(prompt,/Never invent/);
            assert(!prompt.includes('Travel 90'));
            await p.click('#gearAI [data-close]');
            for(const bad of ['{','a'.repeat(16500),...[
                {...patch,version:2},{...patch,latitude:10},{...patch,eyepieces:[...patch.eyepieces,...patch.eyepieces]},
                {...patch,telescopes:[{slot:1,apertureMm:80,focalLengthMm:500,eyepieceSlot:5}]},
                {...patch,eyepieces:[{...patch.eyepieces[0],slot:0}]},
                {...patch,eyepieces:[{...patch.eyepieces[0],focalLengthMm:12.51}]},
                {...patch,eyepieces:[{...patch.eyepieces[0],extra:1}]},
                {version:1,telescopes:[],eyepieces:[]}
            ].map(d=>JSON.stringify(d))]){
                await fill('gearJSON',bad);
                await click('reviewGear');
                assert(await p.isHidden('#applyGear'));
                assert(await p.textContent('#gearResult'));
                await visibleResult();
                assert.deepEqual(await data(),original);
            }
            await fill('gearJSON',JSON.stringify(patch));
            await click('reviewGear');
            assert.match(await p.textContent('#gearChanges'),/scopes 1, 3/);
            await fill('gearJSON','{}');
            assert(await p.isHidden('#applyGear'));
            await fill('gearJSON',JSON.stringify(patch));
            await p.click('nav [data-go=gear]');
            await p.click('#editScope');
            await fill('tube','620');
            await open();
            await click('reviewGear');
            assert.match(await p.textContent('#gearResult'),/Save your edits/);
            await p.click('nav [data-go=gear]');
            await click('discardGear');
            await open();
            assert.equal(await input('tube'),'625');
            await click('reviewGear');
            await p.evaluate(()=>{Storage.prototype.setItem=()=>{throw Error('Storage unavailable');};});
            await click('applyGear');
            assert.match(await p.textContent('#gearResult'),/Nothing changed/);
            assert.deepEqual(await data(),original);
            await click('cancelGear');
            await p.evaluate(()=>{delete Storage.prototype.setItem;});
            await p.context().setOffline(true);
            await p.reload();
            const link=new URL('?gear=1',url).href+'#equipment='+encodeURIComponent(JSON.stringify(patch));
            await p.goto(link);
            await p.waitForSelector('#gearReview');
            assert.equal(await p.evaluate(()=>location.hash),'');
            assert.deepEqual(await data(),original);
            await click('cancelGear');
            assert.deepEqual(await data(),original);
            await p.goto(link);
            await p.waitForSelector('#gearReview');
            await click('applyGear');
            const changed=await data();
            assert.deepEqual(changed.scopes,original.scopes);
            assert.deepEqual(changed.lenses.slice(1),original.lenses.slice(1));
            assert.deepEqual(changed.lenses[0],[23.1,60,0]);
            assert.equal(changed.lensNames[0],'Wide 23');
            assert.equal(changed.active,1);
            assert.equal(await p.evaluate(()=>!!window.sent),false);
            await p.reload();
            await p.waitForSelector('#gearFile');
            assert.equal(await input('scopeName'),'Travel 90');
            assert.equal((await p.evaluate(async()=>await (await fetch('equipment.schema.json')).json())).properties.version.const,1);
            const partial={version:1,telescopes:[1,2].map(slot=>({
                slot,name:'Refractor '+slot,apertureMm:80,focalLengthMm:500,barlowFactor:slot+1
            })),eyepieces:[]};
            const text=JSON.stringify(partial);
            await fill('gearJSON',text);
            await click('reviewGear');
            await visibleResult();
            assert.match(await p.innerText('#gearResult'),/assignments for scopes 1, 2/);
            assert.equal(await p.locator('#gearChanges strong:visible').count(),4);
            assert.equal(await p.locator('#gearChanges small:visible').count(),4);
            assert.match(await p.innerText('#gearChanges'),/Eyepiece 3 · Barlow 2 available/);
            assert.deepEqual(await data(),changed);
            await click('cancelGear');
            await p.click('nav [data-go=site]');
            await p.click('nav [data-go=plan]');
            await p.click('#listOptions summary');
            await p.click('#openList');
            await p.click('#lists [data-go=assist]');
            await fill('incoming','```json\n'+text+'\n```');
            await click('checkPlan');
            await visibleResult();
            await click('applyGear');
            const updated=await data();
            assert.deepEqual(updated.scopes,[[80,500,0],[80,500,2],changed.scopes[2]]);
            assert.deepEqual(updated.barlows.map(b=>b.factor),[2,3]);
            assert.deepEqual(updated.lenses,changed.lenses);
            assert.equal(updated.active,changed.active);
            await fill('gearJSON',text);
            await click('reviewGear');
            await visibleResult();
            assert.match(await p.innerText('#gearResult'),/matches/);
            assert(await p.isHidden('#applyGear'));
            assert.equal(await p.evaluate(()=>!!window.sent),false);
            await p.close();
            assert.deepEqual(errors,[]);
            console.log(width+' px · old slots, phone migration, import review, draft protection, offline links and transfer bytes passed');
        }
    }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
