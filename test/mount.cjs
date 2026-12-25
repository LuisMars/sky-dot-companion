// SPDX-License-Identifier: GPL-3.0-only
// Start a server for docs, then run node test/mount.cjs.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const url=process.env.COMPANION_URL||'http://127.0.0.1:8765/';
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader']});
    try{
        const page=await browser.newPage({viewport:{width:1366,height:900}});
        const errors=[];
        page.on('pageerror',e=>errors.push(e.message));
        const fits=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        const mount=async()=>{
            if(await page.isVisible('#toolsToggle'))await page.click('#toolsToggle');
            await page.click('#toolLinks [data-go=mount]');
        };
        const stage=name=>page.click('[data-stage='+name+']');
        const click=id=>page.click('#mount-'+id);
        const fill=(id,value)=>page.fill('#mount-'+id,String(value));
        fs.mkdirSync('build-sim',{recursive:true});
        await page.goto(url);
        await page.waitForFunction(()=>document.querySelector('#offline').innerText.includes('Ready offline'));
        await page.click('nav [data-go=gear]');
        await mount();
        assert.equal(await page.textContent('#mount-cut'),'64 cm');
        assert.match(await page.textContent('#mount-tunnel'),/18 × 3 mm/);
        await click('simple');
        assert.equal(await page.textContent('#mount-cut'),'60 cm');
        await page.click('#mount-modeChoices [value="c"]');
        await fill('tube',600);
        assert.equal(await page.textContent('#mount-cut'),'72 cm');
        await page.click('nav [data-go=gear]');
        await page.click('#addScope');
        await page.fill('#tube','480');
        await mount();
        assert.equal(await page.inputValue('#mount-tube'),'600');
        await click('saddle');
        assert.equal(await page.textContent('#mount-cut'),'76 cm');
        await page.click('#mount-modeChoices [value="d"]');
        await fill('tube',150);
        await stage('strap');
        await fill('sw',30);
        assert(await page.isDisabled('#mount-download'));
        await fill('sw',16);
        assert.equal(await page.inputValue('#tube'),'480');
        for(const [width,height] of [[320,640],[390,840],[900,750],[1440,900]]){
            await page.setViewportSize({width,height});
            await fits();
            for(const tab of ['site','sky','plan','gear']){
                await page.click('nav [data-go='+tab+']');
                await fits();
            }
            await mount();
        }
        await page.context().setOffline(true);
        await page.goto(new URL('?mount=1',url).href);
        await page.waitForSelector('#mount-model:visible');
        await click('tray');
        assert.match(await page.textContent('#mount-key'),/Plain bed/);
        await click('together');
        await page.focus('#mount-model');
        await page.keyboard.press('ArrowRight');
        await click('in');
        await click('reset');
        await click('apart');
        await click('saddle');
        const save=async name=>{
            await stage('review');
            const file=page.waitForEvent('download');
            await click('download');
            const path='build-sim/mount-'+name+'.stl';
            await (await file).saveAs(path);
            const bytes=fs.readFileSync(path);
            const count=await page.evaluate(()=>document.querySelector('#mount-viewer').assembly.triangles.length);
            assert.equal(bytes.length,84+50*count);
            assert.equal(bytes.readUInt32LE(80),count);
        };
        assert(await page.isChecked('#mount-locked'));
        assert.equal(await page.textContent('#mount-apart'),'Lifted');
        await stage('review');
        assert.match(await page.textContent('#mount-materialNote'),/TPU/);
        assert(await page.isHidden('#mount-fitRow'));
        for(const [name,text] of [['petg',/can snap/],['toughresin',/can snap/],['flexresin',/flexible resin/]]){
            await page.check('#mount-material [value='+name+']');
            assert.match(await page.textContent('#mount-materialNote'),text);
            assert.equal(await page.inputValue('#mount-fit'),name==='petg'?'0.3':'0.15');
        }
        await page.check('#mount-material [value=tpu]');
        const piece=page.waitForEvent('download');
        await click('testPiece');
        assert.match((await piece).suggestedFilename(),/^sky-dot-fit-test-/);
        assert.match(await page.textContent('#mount-retention'),/flexible printed/);
        assert.doesNotMatch(await page.innerText('#mountPanel'),/screw|M3|heat-set|crossbar/i);
        await click('together');
        await click('play');
        // Pause inside the page before slow GPU frames can finish the loop
        // while Playwright waits for the button to become stable.
        await page.waitForFunction(()=>{
            const t=Number(document.getElementById('mount-progress').value);
            if(t<=80 || t===1000)return false;
            document.getElementById('mount-play').click();
            return true;
        });
        assert.equal(await page.textContent('#mount-play'),'Resume');
        await fill('progress',500);
        assert.equal(await page.textContent('#mount-step'),'Lifted');
        await click('play');
        await page.waitForFunction(()=>document.getElementById('mount-progress').value==='1000');
        assert.equal(await page.textContent('#mount-step'),'Seated');
        await click('dot');
        for(const [edge,port] of [['top','sockets'],['left','microSD'],['right','infrared'],['usb','microphone']]){
            await page.click('[data-edge='+edge+']');
            assert((await page.textContent('#mount-edge')).includes(port));
        }
        await click('dot');
        assert.equal(await page.getAttribute('#mount-dot','aria-pressed'),'true');
        assert(await page.isHidden('#mount-motion'));
        await page.focus('#mount-model');
        await page.keyboard.press('ArrowDown');
        await stage('fit');
        await fill('drop',0);
        await save('flat');
        await stage('fit');
        await fill('drop',2.5);
        assert(await page.isDisabled('#mount-download'));
        assert.match(await page.textContent('#mount-status'),/corner drop/);
        await fill('drop',1.2);
        await click('together');
        await save('flex');
        await stage('body');
        await page.click('[data-back=magnets]');
        assert.match(await page.textContent('#mount-powerStatus'),/Two Ø4/);
        assert.equal(await page.getAttribute('#mount-tray','aria-pressed'),'true');
        assert(await page.isHidden('#mount-powerButton'));
        await click('backEdit');
        assert(await page.isHidden('#mount-power > .powerRoutes'));
        assert(await page.isVisible('#mount-location svg'));
        await page.click('#mount-power [data-close]');
        await save('magnets');
        await stage('body');
        await page.click('[data-back=rear]');
        assert.match(await page.textContent('#mount-powerStatus'),/19.7 × 7 × 8.3/);
        await save('estimate');
        await click('powerButton');
        const dimension=name=>'#mount-power input[name='+name+']:visible';
        await page.fill(dimension('width'),'');
        assert(await page.isDisabled('#mount-download'));
        for(const [name,value] of Object.entries({width:26,length:10,depth:4,cable:5,left:21.5,bottom:35})){
            await page.fill(dimension(name),String(value));
        }
        assert.match(await page.textContent('#mount-powerStatus'),/exit to the right/);
        await page.click('#mount-power [data-close]');
        await save('dock');
        await click('powerButton');
        await page.fill(dimension('bottom'),'6');
        assert(await page.isDisabled('#mount-download'));
        await click('usb');
        await page.click('#mount-power [data-close]');
        assert(await page.isEnabled('#mount-download'));
        await save('plain');
        const mesh=kind=>fs.readFileSync('build-sim/mount-'+kind+'.stl');
        assert(mesh('plain').equals(mesh('flex')));
        assert(!mesh('magnets').equals(mesh('plain')));
        assert(!mesh('magnets').equals(mesh('estimate')));
        assert(!fs.readFileSync('build-sim/mount-flex.stl').equals(fs.readFileSync('build-sim/mount-flat.stl')));
        await stage('fit');
        await fill('rim',3);
        assert(await page.isDisabled('#mount-download'));
        assert.match(await page.textContent('#mount-status'),/clear rim/);
        await fill('rim',4);
        await stage('strap');
        await fill('g',1);
        assert(await page.isDisabled('#mount-download'));
        await fill('g',.6);
        await stage('fit');
        await fill('land',9);
        assert.match(await page.textContent('#mount-status'),/clear side/);
        await fill('land',12);
        assert.equal(await page.inputValue('#mount-foam'),'0');
        await fill('foam',.8);
        await fill('height',19);
        assert.match(await page.textContent('#mount-size'),/71\.4/);
        await fill('radius','');
        assert(await page.isDisabled('#mount-download'));
        await page.check('#mount-open');
        assert(await page.isHidden('#mount-motion'));
        await save('strap');
        await stage('fit');
        await page.check('#mount-band');
        await fill('glass',24);
        assert(await page.isDisabled('#mount-download'));
        await fill('glass',25);
        await save('keeper');
        await page.click('#theme');
        assert(await page.isVisible('#mount-model'));
        const fallback=await browser.newPage();
        await fallback.addInitScript(()=>{
            const get=HTMLCanvasElement.prototype.getContext;
            HTMLCanvasElement.prototype.getContext=function(type,...args){
                return type==='webgl2'?null:get.call(this,type,...args);
            };
        });
        await fallback.goto(new URL('?mount=1',url).href);
        await fallback.waitForSelector('#mount-plan:visible');
        assert.match(await fallback.textContent('#mount-plan'),/Expansion/);
        assert.match(await fallback.textContent('#mount-section'),/Open side/);
        assert(!await fallback.isVisible('#mount-model'));
        assert.deepEqual(errors,[]);
        console.log('Mount sizing, optics isolation, desktop and phone layouts, offline 3D, STL and 2D fallback passed');
    }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
