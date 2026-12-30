// SPDX-License-Identifier: GPL-3.0-only
// Sky brightness from the map tiles. Every tile here is synthetic.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const zlib=require('node:zlib');
const url=process.env.COMPANION_URL || 'http://127.0.0.1:8765/';
const data=new URL('../sky-dot-light/',url).href;
const none='No estimate here. Set it yourself.';
const N=600;
const source={name:'World Atlas 2016',year:2015,license:'CC BY-NC 4.0',
    credit:'Sky brightness: synthetic test credit, CC BY-NC 4.0.',url:'https://doi.org/10.5880/GFZ.1.4.2016.001'};

const mpsas=v=>22-2.5*Math.log10(1+(5/195)*(Math.exp(0.0195*v)-1));
// Steps of one between neighbours, so every difference fits in a signed byte.
const gradient=(x,y)=>(row,col)=>(x%10)*12+(y%10)*3+Math.floor(row/10)+Math.floor(col/20);
function encode(value){
    const a=new Int8Array(N*N+1);
    const first=value(0,0);
    a[0]=first>>7;a[1]=first-128*a[0];
    for(let r=0;r<N;r++){
        if(r)a[N*r+1]=value(r,0)-value(r-1,0);
        for(let c=1;c<N;c++)a[N*r+1+c]=value(r,c)-value(r,c-1);
    }
    return Buffer.from(a.buffer);
}
const tile=(x,y,value=gradient(x,y))=>zlib.gzipSync(encode(value),{level:1});
// The value the decoder should find, following the tile format's own lookup rule.
function expected(lat,lon){
    const east=(lon+180+360)%360, north=lat+65;
    const x=Math.floor(east/5)+1, y=Math.floor(north/5)+1;
    const col=Math.min(Math.floor((east-5*(x-1))*120),599), row=Math.min(Math.floor((north-5*(y-1))*120),599);
    return {name:x+'_'+y,value:mpsas(gradient(x,y)(row,col))};
}
const close=(got,want,label)=>assert(got && Math.abs(got.value-want)<=0.03,label+': '+JSON.stringify(got)+' is not '+want);

const light=([r,g,b])=>.27*r+.51*g+.12*b;
// Colours as they appear on screen, at fractions of the map's width and height.
async function colours(p,points){
    await p.waitForTimeout(350); // Leaflet fades tiles in.
    const png=(await p.locator('#landMap').screenshot()).toString('base64');
    return p.evaluate(async([png,points])=>{
        const img=new Image();
        img.src='data:image/png;base64,'+png;
        await img.decode();
        const canvas=document.createElement('canvas');
        canvas.width=img.width;canvas.height=img.height;
        const c=canvas.getContext('2d');
        c.drawImage(img,0,0);
        return points.map(([x,y])=>[...c.getImageData(Math.round(img.width*x),Math.round(img.height*y),1,1).data].slice(0,3));
    },[png,points]);
}

(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--disable-webgl']});
    const errors=[];
    // A page with its own storage. state decides what the data host answers.
    async function open({width=390,height=844,init,serviceWorkers='block'}={}){
        const context=await browser.newContext({viewport:{width,height},serviceWorkers});
        const state={requests:[],tiles:new Map(),source:{...source},offline:false,hold:null};
        await context.route(data+'**',async route=>{
            const name=route.request().url().slice(data.length);
            state.requests.push(name);
            if(state.offline)return route.abort('internetdisconnected');
            if(name==='source.json')return route.fulfill({json:state.source});
            const match=name.match(/^tiles\/(\d+)_(\d+)\.dat\.gz$/);
            if(!match)return route.fulfill({status:404,body:''});
            const id=match[1]+'_'+match[2];
            if(state.hold?.id===id)await state.hold.wait;
            const made=state.tiles.has(id)?state.tiles.get(id):tile(+match[1],+match[2]);
            if(made===404)return route.fulfill({status:404,body:''});
            return route.fulfill({contentType:'application/gzip',body:made});
        });
        await context.route('https://tile.openstreetmap.org/**',r=>r.fulfill({contentType:'image/svg+xml',
            body:'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#f2efe9"/></svg>'}));
        const p=await context.newPage();
        p.setDefaultTimeout(7500);
        p.on('pageerror',err=>errors.push(err.message));
        if(init)await p.addInitScript(init);
        await p.goto(new URL('?map=1',url).href);
        await p.waitForSelector('#changeSky',{state:'attached'});
        return {p,context,state,tileRequests:()=>state.requests.filter(n=>n.startsWith('tiles/'))};
    }
    const lookup=(p,point)=>p.evaluate(point=>Brightness.lookup(point),point);
    const once=async(p,value)=>{await p.fill('#pair',value);await p.click('#set');};
    const line=p=>p.textContent('#skyValue');
    const note=p=>p.textContent('#skyEstimate');
    const estimated=p=>p.waitForFunction(()=>currentSky().from==='map');
    const failed=p=>p.waitForFunction(text=>document.querySelector('#skyEstimate').textContent===text,none);
    const cached=p=>p.evaluate(async()=>(await (await caches.open('sky-dot-light')).keys())
        .map(r=>r.url.split('/sky-dot-light/').pop()).filter(n=>n.startsWith('tiles/')));
    try{
        // Decoding, tile edges and the covered latitudes.
        {
            const {p,context,state,tileRequests}=await open();
            const asked=new Set(); // A tile already read is not requested again.
            for(const point of [[40.42,-3.70],[40,-5],[40,-0.000001],[44.999999,-3.3],[-33.87,151.21],
                [-60,-180],[74.999,179.999],[10,180],[10,-180],[0,0]]){
                state.requests.length=0;
                const want=expected(...point);
                close(await lookup(p,point),want.value,point.join());
                assert.deepEqual(tileRequests(),asked.has(want.name)?[]:['tiles/'+want.name+'.dat.gz'],point.join());
                asked.add(want.name);
            }
            assert.equal(expected(10,180).name,'1_16');
            // -3.70 is exactly the west edge of column 156.
            state.tiles.set('36_14',tile(36,14,(r,c)=>c<156?100:200));
            close(await lookup(p,[1,-3.70]),mpsas(200),'cell edge');
            // Flares and city centres are brighter than 15. The tile is good and the estimate stops at 15.
            state.tiles.set('7_14',tile(7,14,()=>620));
            assert.deepEqual(await lookup(p,[1,-149]),{value:15});
            state.requests.length=0;
            for(const point of [[80,0],[75,0],[-60.001,0],[-70,0],[NaN,0]])
                assert.equal(await lookup(p,point),null,point.join());
            assert.deepEqual(state.requests,[]);
            await context.close();
            console.log('Decoded values, tile edges, longitude 180 and latitude range passed');
        }
        // A bad tile gives no estimate and is not kept.
        {
            const {p,context,state}=await open();
            const bad={
                '1_14':404,
                '2_14':Buffer.from('not a gzip file'),
                '3_14':zlib.gzipSync(Buffer.alloc(N*N)),
                '4_14':zlib.gzipSync(Buffer.alloc(N*N+2)),
                '5_14':tile(5,14,()=>-30), // darker than 22.1
                '6_14':tile(6,14,()=>800) // brighter than any sky
            };
            for(const [id,body] of Object.entries(bad)){
                state.tiles.set(id,body);
                const lon=-180+5*(Number(id.split('_')[0])-1)+1;
                assert.equal(await lookup(p,[1,lon]),null,id);
                await once(p,'1, '+lon);
                await failed(p);
                assert.equal(await line(p),'Sky brightness 20.0, suburban sky, assumed',id);
                assert.deepEqual(await p.evaluate(()=>currentSky()),{value:20,from:'assumed'},id);
            }
            assert.deepEqual(await cached(p),[]);
            // A later good answer is used: nothing bad was remembered.
            state.tiles.delete('2_14');
            close(await lookup(p,[1,-174]),expected(1,-174).value,'retry');
            await once(p,'80, 10');
            await failed(p);
            state.offline=true;
            await once(p,'20, 20');
            await failed(p);
            // Choosing a value removes the note.
            await p.click('#changeSky');
            await p.click('#skyChoices [data-sky="21.3"]');
            assert.equal(await note(p),'');
            await context.close();
            console.log('404, corrupt, wrong size, out of range, offline and polar sites passed');
        }
        // Chosen sites get an estimate, and only when they need one.
        {
            const {p,context,state,tileRequests}=await open();
            const want=expected(40.42,-3.70);
            await once(p,'40.42, -3.70');
            await estimated(p);
            const word=want.value<19?'city':want.value<20.5?'suburban':want.value<21.5?'rural':'dark';
            assert.equal(await line(p),'Sky brightness '+want.value.toFixed(1)+', '+word+' sky, estimated, about Bortle '+
                ([21.76,21.6,21.3,20.3,19.25,18.5,18].findIndex(least=>want.value>=least)+1 || 8));
            assert.equal(await note(p),'');
            assert.deepEqual(tileRequests(),['tiles/'+want.name+'.dat.gz']);
            assert.equal(await p.inputValue('#bortle'),'');
            // Saving keeps the estimate with the site.
            await p.fill('#placeName','Garden');
            await p.click('#storePlace');
            assert.equal((await p.evaluate(()=>places.details())).sky.from,'map');
            assert.equal((await p.evaluate(()=>places.details())).bortle,undefined);
            // A saved site without a brightness is estimated when the page opens.
            await p.evaluate(()=>localStorage.setItem(storageKey+':sites',JSON.stringify([{name:'Old',point:[5150,2],current:true}])));
            await p.reload();
            await estimated(p);
            // The user's value is never replaced, and needs no tile.
            await p.click('#changeSky');
            await p.fill('#skyReading','21.9');
            await p.press('#skyReading','Enter');
            state.requests.length=0;
            await p.click('[aria-label="Use Old"]');
            await p.reload();
            await p.waitForTimeout(200);
            assert.deepEqual(await p.evaluate(()=>currentSky()),{value:21.9,from:'user'});
            assert.deepEqual(tileRequests(),[]);
            // Set by the user while the lookup is still running.
            let release;
            state.hold={id:expected(10,10).name,wait:new Promise(done=>release=done)};
            await once(p,'10, 10');
            await p.evaluate(()=>setSky(18.5,'user'));
            release();
            state.hold=null;
            await p.waitForTimeout(400);
            assert.deepEqual(await p.evaluate(()=>currentSky()),{value:18.5,from:'user'});
            // A late answer never lands on another site, and the site shows at once.
            state.hold={id:expected(30,30).name,wait:new Promise(done=>release=done)};
            await once(p,'30, 30');
            assert.equal(await line(p),'Sky brightness 20.0, suburban sky, assumed');
            await once(p,'80, 30');
            await failed(p);
            release();
            state.hold=null;
            await p.waitForTimeout(400);
            assert.deepEqual(await p.evaluate(()=>currentSky()),{value:20,from:'assumed'});
            assert.equal(await note(p),none);
            await context.close();
            console.log('Site estimates, saved sites, user values and late answers passed');
        }
        // Suggestions wait a moment for the map's estimate, so rows do not jump.
        {
            const {p,context,state}=await open();
            await p.click('nav [data-go=site]');
            const watch=()=>p.evaluate(()=>{
                window.builds=[];
                new MutationObserver(()=>window.builds.push(currentSky().from))
                    .observe(document.querySelector('#tonightList'),{childList:true});
            });
            await watch();
            let release;
            state.hold={id:expected(40.42,-3.70).name,wait:new Promise(done=>release=done)};
            await once(p,'40.42, -3.70');
            await p.waitForTimeout(400);
            assert.equal(await p.textContent('#position'),'40.42° N  3.70° W');
            assert.equal(await line(p),'Sky brightness 20.0, suburban sky, assumed');
            assert.deepEqual(await p.evaluate(()=>window.builds),[]);
            release();
            state.hold=null;
            await p.waitForSelector('#tonightList .object');
            await p.waitForTimeout(400);
            assert.deepEqual(await p.evaluate(()=>window.builds),['map']);
            // A slow answer is not waited for past 1.5 seconds.
            state.hold={id:expected(10,10).name,wait:new Promise(done=>release=done)};
            const began=Date.now();
            await p.evaluate(()=>{window.builds=[];});
            await once(p,'10, 10');
            await p.waitForFunction(()=>window.builds.length,null,{timeout:4000});
            const waited=Date.now()-began;
            assert(waited>=1400 && waited<3500,waited+' ms');
            assert.deepEqual(await p.evaluate(()=>window.builds),['assumed']);
            release();
            state.hold=null;
            await p.waitForFunction(()=>currentSky().from==='map');
            await context.close();
            console.log('Suggestions waiting for the estimate passed');
        }
        // Tiles are kept, at most 60, and survive a reload without the data host.
        {
            const {p,context,state,tileRequests}=await open();
            for(let x=1;x<=62;x++)assert(await lookup(p,[1,-180+5*(x-1)+1]),String(x));
            const names=await cached(p);
            assert.equal(names.length,60);
            assert.equal(names[0],'tiles/3_14.dat.gz');
            assert.equal(names[59],'tiles/62_14.dat.gz');
            await p.reload();
            state.offline=true;
            state.requests.length=0;
            close(await lookup(p,[1,-119]),expected(1,-119).value,'offline cache');
            assert.deepEqual(tileRequests(),[]);
            assert.equal(await lookup(p,[1,-179]),null); // evicted
            // New data behind source.json drops the old tiles.
            state.offline=false;
            state.source={...source,name:'Other atlas',year:2025};
            await p.evaluate(()=>Brightness.source());
            assert.deepEqual(await cached(p),[]);
            state.offline=true;
            assert.equal((await p.evaluate(()=>Brightness.source())).name,'Other atlas');
            await context.close();
            console.log('Tile cache, 60 tile limit, offline reuse and data change passed');
        }
        // Older browsers and blocked storage.
        {
            const open1=await open({init:()=>{Object.defineProperty(window,'caches',{value:undefined});}});
            close(await lookup(open1.p,[1,1]),expected(1,1).value,'no Cache Storage');
            // A desktop view at zoom 6 needs many tiles. 48 stay in memory.
            for(let x=1;x<=48;x++)assert(await lookup(open1.p,[1,-180+5*(x-1)+1]),String(x));
            open1.state.offline=true;
            close(await lookup(open1.p,[1,-179]),expected(1,-179).value,'first of 48 still in memory');
            await open1.context.close();
            const open2=await open({init:()=>{delete window.DecompressionStream;}});
            assert.equal(await lookup(open2.p,[1,1]),null);
            await once(open2.p,'1, 1');
            await failed(open2.p);
            await open2.p.click('#openMap');
            await open2.p.click('#lightLayer');
            await open2.p.waitForTimeout(500);
            assert.equal(await open2.p.textContent('#lightLegend'),'Light pollution needs a newer browser.');
            assert(await open2.p.isVisible('#lightLegend'));
            assert.equal(await open2.p.locator('#landMap canvas.leaflet-tile').count(),0);
            assert(await open2.p.isHidden('#skyCredit'));
            assert.deepEqual(open2.tileRequests(),[]);
            await open2.context.close();
            console.log('No Cache Storage and no DecompressionStream passed');
        }
        // The service worker's cleanup leaves the tiles alone.
        {
            const {p,context}=await open({serviceWorkers:'allow'});
            await p.waitForFunction(()=>navigator.serviceWorker.controller);
            const stale=await p.evaluate(async()=>{
                const registration=await navigator.serviceWorker.ready;
                const name='astrohopper:'+registration.scope+':old';
                await caches.open(name);
                await (await caches.open('sky-dot-light')).put('../sky-dot-light/tiles/1_2.dat.gz',new Response('kept'));
                await registration.unregister();
                return name;
            });
            await p.reload();
            await p.waitForFunction(async name=>!(await caches.keys()).includes(name),stale);
            assert.deepEqual(await cached(p),['tiles/1_2.dat.gz']);
            await context.close();
            console.log('Service worker keeps the tile cache passed');
        }
        // Rows run south to north, checked across the edge between two tiles at 40 N.
        {
            const {p,context,state,tileRequests}=await open();
            // In each tile the north half is bright and the south half dark.
            const halves=(r,c)=>Math.max(0,Math.min(300,100*(r-297)));
            state.tiles.set('36_21',tile(36,21,halves));
            state.tiles.set('36_22',tile(36,22,halves));
            await once(p,'40.00, -2.50');
            await estimated(p);
            state.requests.length=0;
            await p.click('#openMap');
            await p.waitForFunction(()=>!document.querySelector('#usePin').disabled);
            await p.click('#lightLayer');
            await p.waitForSelector('#landMap canvas.leaflet-tile-loaded');
            // North of the edge is the dark south half of 36_22, south of it the bright north half of 36_21.
            const [north,south]=await colours(p,[[.25,.2],[.25,.8]]);
            assert(light(north)<light(south)-30,'north '+north+' / south '+south);
            assert.deepEqual(tileRequests(),['tiles/36_21.dat.gz']);
            await context.close();
            console.log('Row order across a tile edge passed');
        }
        // The map layer.
        for(const [width,height] of [[320,568],[390,844],[1366,768]]){
            const {p,context,state,tileRequests}=await open({width,height});
            // Bright west of 2.5 W, dark east of it.
            state.tiles.set('36_22',tile(36,22,(r,c)=>Math.max(0,Math.min(300,100*(300-c))))); // Steps fit a signed byte.
            // A saved site with its own value, so only the map asks for tiles.
            await p.evaluate(()=>localStorage.setItem(storageKey+':sites',JSON.stringify([
                {name:'Edge',point:[4042,-250],current:true,sky:{value:21,from:'user'}}])));
            await p.reload();
            await p.waitForFunction(()=>currentSky().from==='user');
            state.requests.length=0;
            await p.click('#openMap');
            await p.waitForFunction(()=>!document.querySelector('#usePin').disabled);
            assert(!await p.isChecked('#lightLayer'));
            assert(await p.isHidden('#lightLegend'));
            assert(await p.isHidden('#skyCredit'));
            assert.equal(await p.textContent('#mapSky'),'');
            assert.deepEqual(state.requests,[]);
            await p.focus('#lightLayer');
            await p.keyboard.press('Space');
            await p.waitForSelector('#landMap canvas.leaflet-tile-loaded');
            assert.equal(await p.textContent('#lightLegend'),'Darker areas have darker skies.');
            await p.waitForSelector('#skyCredit a[href]');
            assert.equal(await p.textContent('#skyCredit'),'Light pollution: World Atlas 2016, CC BY-NC 4.0, data from 2015');
            assert.equal(await p.getAttribute('#skyCredit a','href'),source.url);
            assert.equal(await p.getAttribute('#skyCredit a','title'),source.credit);
            await p.waitForFunction(()=>/^Sky brightness \d\d\.\d, \w+ sky, estimated$/.test(document.querySelector('#mapSky').textContent));
            assert(tileRequests().length>0,'the layer asked for a tile');
            assert(tileRequests().every(n=>n==='tiles/36_22.dat.gz'),tileRequests().join());
            // The estimate sits directly under the crosshair coordinates.
            const gap=await p.evaluate(()=>$('mapSky').getBoundingClientRect().top-$('mapHelp').getBoundingClientRect().bottom);
            assert(Math.abs(gap)<=4,width+' px gap '+gap);
            const strength=()=>p.evaluate(()=>Number(document.querySelector('#landMap canvas.leaflet-tile').closest('.leaflet-layer').style.opacity || 1));
            assert.equal(await strength(),0.55);
            const fits=()=>p.evaluate(()=>{
                const panel=$('mapPanel'), button=$('usePin').getBoundingClientRect();
                return document.documentElement.scrollWidth<=innerWidth && panel.scrollWidth<=panel.clientWidth &&
                    panel.scrollHeight<=panel.clientHeight && button.bottom<=innerHeight && button.top>=0 &&
                    $('landMap').getBoundingClientRect().height>=150;
            });
            assert(await fits(),width+' px layout');
            const sides=[[.2,.7],[.8,.7]];
            const [dayBright,dayDark]=await colours(p,sides);
            assert(light(dayDark)<light(dayBright)-30,'day '+dayBright+' / '+dayDark);
            assert(dayDark[2]>dayDark[0],'day shade is blue');
            await p.screenshot({path:'build-sim/light-day-'+width+'.png'});
            await p.evaluate(()=>applyTheme(true));
            await p.waitForSelector('#landMap canvas.leaflet-tile-loaded');
            const [nightBright,nightDark]=await colours(p,sides);
            const atNight=await strength();
            assert(atNight>=0.2 && atNight<=0.4,'night strength '+atNight);
            for(const [r,g,b] of [nightBright,nightDark])assert(g<=2 && b<=2,'night is red only: '+[r,g,b]);
            assert(nightDark[0]<nightBright[0]-20,'night '+nightBright+' / '+nightDark);
            assert(await fits(),width+' px night layout');
            await p.screenshot({path:'build-sim/light-night-'+width+'.png'});
            await p.evaluate(()=>applyTheme(false));
            await p.waitForFunction(()=>Number(document.querySelector('#landMap canvas.leaflet-tile')?.closest('.leaflet-layer').style.opacity)===0.55);
            // A new point drops the old estimate at once, and nothing moves.
            const buttonTop=()=>p.evaluate(()=>$('usePin').getBoundingClientRect().top);
            const before=await buttonTop();
            const shown=await p.textContent('#mapHelp');
            await p.evaluate(()=>{
                const lookup=Brightness.lookup;
                window.held=new Promise(done=>window.release=done);
                Brightness.lookup=async point=>{await held;Brightness.lookup=lookup;return lookup(point);};
            });
            await p.click('#landMap',{position:{x:60,y:120}}); // The tapped spot moves under the crosshair.
            await p.waitForFunction(text=>document.querySelector('#mapHelp').textContent!==text,shown);
            assert(await p.isHidden('#mapSky'),'old estimate still shown');
            assert(Math.abs(await buttonTop()-before)<=1,'the button moved');
            await p.evaluate(()=>release());
            await p.waitForSelector('#mapSky',{state:'visible'});
            // Wide zooms hide the layer and ask for no data.
            await p.waitForFunction(()=>!document.querySelector('.leaflet-control-zoom-out').classList.contains('leaflet-disabled'));
            const zoomOut=async()=>{await p.click('.leaflet-control-zoom-out');await p.waitForTimeout(300);};
            for(let i=0;i<5;i++)await zoomOut(); // 11 to 6
            assert.notEqual(await p.textContent('#mapSky'),'Zoom in to see light pollution');
            await p.waitForTimeout(1500); // Let zoom 6 finish asking for its tiles.
            state.requests.length=0;
            await zoomOut();
            await p.waitForFunction(()=>document.querySelector('#mapSky').textContent==='Zoom in to see light pollution');
            await p.waitForFunction(()=>!document.querySelector('#landMap canvas.leaflet-tile'));
            assert.deepEqual(tileRequests(),[]);
            await p.click('#closeMap');
            await p.click('#openMap');
            assert(await p.isChecked('#lightLayer'),'remembered');
            await p.waitForSelector('#landMap canvas.leaflet-tile-loaded');
            await p.click('#lightLayer');
            assert.equal(await p.locator('#landMap canvas.leaflet-tile').count(),0);
            assert(await p.isHidden('#skyCredit'));
            assert.equal(await p.textContent('#mapSky'),'');
            await p.click('#closeMap');
            await context.close();
            console.log(width+' px · light layer, legend, credit, day and Night shades passed');
        }
        // source.json is shown as text, and only https links are followed.
        {
            const {p,context,state}=await open();
            state.source={...source,name:'<img src=x onerror=alert(1)>',url:'javascript:alert(1)'};
            await once(p,'40.42, -3.70');
            await p.click('#openMap');
            await p.click('#lightLayer');
            await p.waitForFunction(()=>document.querySelector('#skyCredit').textContent.includes('<img'));
            assert.equal(await p.locator('#skyCredit img').count(),0);
            assert.equal(await p.getAttribute('#skyCredit a','href'),null);
            await p.click('#closeMap');
            assert.match(await p.textContent('#mapNotice'),/OpenStreetMap.*5 degree/);
            await context.close();
            console.log('Credit text, link check and map notice passed');
        }
        assert.deepEqual(errors,[]);
    } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
