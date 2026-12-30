// SPDX-License-Identifier: GPL-3.0-only
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url=process.env.COMPANION_URL || 'http://127.0.0.1:8765/';
const kit={active:1,ring:true,scopes:[[110,600,0],[80,480,0,2,false],[145,880,3]],
    lenses:[[24.1,70,21.2],[32,50,0],[12.5,60,0],[20,68,0,false]],
    scopeNames:['Wide','Travel 80','Big scope'],lensNames:['Gran campo','A','Ø 12.5','Luna']};
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROME});
    try{
        for(const width of [320,390,430]){
            const p=await browser.newPage({viewport:{width,height:800},isMobile:true,hasTouch:true});
            const errors=[];
            p.setDefaultTimeout(7500);
            p.on('pageerror',err=>errors.push(err.message));
            await p.goto(new URL('?map=1',url).href);
            await p.waitForFunction(()=>document.querySelector('#offline').innerText.includes('Ready offline'));
            await p.evaluate(k=>localStorage.setItem(gearKey,JSON.stringify(k)),kit);
            await p.reload();
            await p.evaluate(()=>{saved.add(catalog.findIndex(o=>o[0]==='Sirius'));go('plan');});
            await p.click('#pick'+await p.evaluate(()=>planner.resolve(['Sirius'])[0]));
            await p.click('#compareAim');
            assert.equal(await p.inputValue('#goal'),'find');
            assert.match(await p.textContent('#adviceResult'),/EP 2.*No Barlow.*15.0×/);
            await p.click('#goalChoices [value="detail"]');
            assert.match(await p.textContent('#adviceResult'),/EP 3.*2× Barlow.*76.8×/);
            const snap=async label=>{
                assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
                await p.screenshot({path:'build-sim/ux-'+label+'-'+width+'.png'});
            };
            await snap('pair');
            assert(await p.isVisible('#otherLenses'));
            assert(!/EP 4/.test(await p.textContent('#otherLenses')));
            await p.click('#adviceResult button');
            const getKit=()=>p.evaluate(()=>JSON.parse(localStorage.getItem(gearKey)));
            assert.deepEqual(await getKit(),kit);
            assert.equal(await p.inputValue('#lens'),'2');
            assert(await p.isChecked('#barlowInUse'));
            assert.match(await p.textContent('#power'),/76.8×.*0.78°/);
            await snap('preview');
            await p.click('#discardGear');
            await p.click('[aria-controls=advisor]');
            assert.deepEqual(await getKit(),kit);
            await p.click('#adviceResult button');
            await p.click('#saveGear');
            const edited=structuredClone(kit);
            edited.scopes[1]=[80,480,2];
            edited.barlows=[{slot:1,name:'',factor:2,barrelMm:0,holderMm:0}];
            edited.barlowLinks=[null,{slot:1,inUse:true},null];
            assert.deepEqual(await getKit(),edited);
            assert.deepEqual(await p.evaluate(()=>[...new Uint8Array(gearPacket(42).buffer)].slice(18)),[148,0]);
            await p.click('#editLens');
            await p.click('#includeLens');
            await p.click('#saveGear');
            assert(!/EP 3/.test(await p.textContent('#adviceResult')));
            assert.deepEqual(await p.evaluate(()=>[...new Uint8Array(gearPacket(42).buffer)].slice(18)),[148,1]);
            await p.click('#editBarlow');
            await p.fill('#barlow','0.5');
            assert(await p.isDisabled('#saveGear'));
            assert(await p.isHidden('#scopeChoices'));
            assert.equal(await p.inputValue('#scope'),'1');
            assert.equal(await p.inputValue('#barlow'),'0.5');
            await p.fill('#barlow','');
            assert(!await p.isChecked('#barlowInUse'));
            await p.click('#discardGear');
            await p.click('#gearPlan');
            assert.match(await p.textContent('#compareAim'),/Sirius/);
            await p.context().setOffline(true);
            await p.reload();
            await p.click('nav [data-go=gear]');
            assert.equal(await p.inputValue('#barlow'),'2');
            assert(await p.isChecked('#barlowInUse'));
            assert(!await p.isChecked('#includeLens'));
            assert.deepEqual(errors,[]);
            console.log(width+' px · target, Barlow, alternate lenses, review, undo, transfer and offline storage passed');
            await p.close();
        }
    }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
