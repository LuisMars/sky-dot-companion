// SPDX-License-Identifier: GPL-3.0-only
// The Plan screen: night chart, time cursor, target details, Bortle and events.
process.env.TZ='Europe/Madrid';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const Astronomy=require('../docs/astronomy.browser.min.js');
const url=process.env.COMPANION_URL||'http://127.0.0.1:8765/';
const minute=60000,hour=60*minute;
const madrid=[40.42,-3.70];
const clock=(time,zone='Europe/Madrid')=>new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:zone}).format(time);
const minutes=text=>{const [h,m]=text.split(':').map(Number);return h*60+m;};
// Difference of two clock times, minutes, across midnight.
const apart=(a,b)=>{const d=Math.abs(minutes(a)-minutes(b));return Math.min(d,1440-d);};

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME});
 try{
    for(const step of [chart,touch,details,sorting,bortle,events,skies,layout,offline,eclipse,opening,times]){
        await step(browser);
        console.log(step.name+' passed');
    }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});

async function open(browser,now,{width=390,height=844,site=madrid,zone='Europe/Madrid',touch=false,worker=false}={}){
    const ctx=await browser.newContext({viewport:{width,height},timezoneId:zone,hasTouch:touch,isMobile:touch,
        serviceWorkers:worker?'allow':'block'});
    await ctx.addInitScript(now=>{
        window.now=now;
        Date.now=()=>window.now;
    },Date.parse(now));
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.on('console',message=>{if(message.type()==='error')errors.push(message.text()+' '+(message.location().url||''));});
    page.setDefaultTimeout(15000);
    await page.goto(new URL('?map=1',url).href);
    if(worker)await page.waitForFunction(()=>navigator.serviceWorker.controller);
    if(site){
        await page.fill('#pair',site.join(','));
        await page.click('#set');
    }
    await page.click('nav [data-go=plan]');
    const done=async()=>{
        // The brightness map is another repository: without it the estimate is a 404.
        assert.deepEqual(errors.filter(e=>!e.includes('sky-dot-light')),[]);
        await ctx.close();
    };
    return {ctx,page,done};
}
const plan=(page,names)=>page.evaluate(names=>{
    saved.clear();
    if(names.length)planner.resolve(names).forEach(id=>saved.add(id));
    target=-1;
    renderPlan();
},names);
const idOf=(page,name)=>page.evaluate(name=>planner.resolve([name])[0],name);
async function setHours(page,start,duration='3'){
    await page.click('#sessionLabel');
    await page.fill('#sessionStart',start);
    await page.click('#sessionHoursChoices [value="'+duration+'"]');
    await page.click('#setSession');
}
const cursor=page=>page.evaluate(()=>({value:Number($('nightTime').value),max:Number($('nightTime').max),
    text:$('nightTime').getAttribute('aria-valuetext')}));
const angles=page=>page.locator('#saved .angle').allTextContents();
const flat=page=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
const comingList=page=>page.waitForSelector('#coming:not([hidden])').then(()=>page.locator('#comingList button').allTextContents());

async function chart(browser){
    const {page,done}=await open(browser,'2026-12-27T21:00:00Z');
    assert(await page.isHidden('#nightChart'));
    assert(await page.isHidden('#planCaption'));
    await plan(page,['M31','M42','M45']);
    assert(await page.isVisible('#nightChart'));
    assert(await page.locator('#nightCurves path.curve').count()===3);
    // Now, to the five minutes.
    assert.match((await cursor(page)).text,/^22:00, full darkness$/);
    assert(await page.isHidden('#resetTime'));
    const before=await cursor(page),rows=await angles(page);
    await page.focus('#nightTime');
    for(let i=0;i<12;i++)await page.keyboard.press('ArrowRight');
    assert.equal((await cursor(page)).value,before.value+12);
    assert.match((await cursor(page)).text,/^23:00/);
    assert.notDeepEqual(await angles(page),rows,'row angles follow the cursor');
    assert.equal(await page.textContent('#resetTime'),'Back to now');
    await page.click('#resetTime');
    assert.equal((await cursor(page)).value,before.value);
    assert.deepEqual(await angles(page),rows);
    assert(await page.isHidden('#resetTime'));
    assert.equal(await page.evaluate(()=>document.activeElement.id),'nightTime');

    // With hours set the cursor rests at the start, then follows the clock.
    await page.evaluate(()=>{window.now=Date.parse('2026-12-27T17:30:00Z');});
    await setHours(page,'2026-12-27T21:00');
    assert.match((await cursor(page)).text,/^21:00/);
    await page.evaluate(()=>{window.now=Date.parse('2026-12-27T22:10:00Z');refresh();});
    assert.match((await cursor(page)).text,/^23:10/,'the minute refresh moves the cursor');
    // A picked time stays.
    await page.focus('#nightTime');
    await page.keyboard.press('ArrowLeft');
    await page.evaluate(()=>{window.now+=15*60000;refresh();});
    assert.match((await cursor(page)).text,/^23:05/);
    assert.equal(await page.textContent('#resetTime'),'Back to now');
    await page.click('#resetTime');
    assert.match((await cursor(page)).text,/^23:25/);
    await plan(page,[]);
    assert(await page.isHidden('#nightChart'));
    assert(await page.isHidden('#resetTime'));
    await done();
}

async function touch(browser){
    const {ctx,page,done}=await open(browser,'2026-12-27T21:00:00Z',{touch:true,height:700});
    await plan(page,['M31','M42','M45','M33','M81','M13','M57','M51']);
    const session=await ctx.newCDPSession(page);
    const swipe=async(dx,dy)=>{
        const box=await page.locator('#nightChart').boundingBox();
        const x=box.x+box.width/3,y=box.y+box.height/2;
        const send=(type,i)=>session.send('Input.dispatchTouchEvent',
            {type,touchPoints:type==='touchEnd'?[]:[{x:x+dx*i/10,y:y+dy*i/10}]});
        await send('touchStart',0);
        for(let i=1;i<=10;i++){await send('touchMove',i);await page.waitForTimeout(16);}
        await send('touchEnd');
        await page.waitForTimeout(400);
    };
    const before=await cursor(page);
    await swipe(4,-160);
    assert.equal((await cursor(page)).value,before.value,'a swipe up leaves the time alone');
    assert(await page.evaluate(()=>scrollY)>50,'and scrolls the page');
    await page.evaluate(()=>scrollTo(0,0));
    await swipe(4,160);
    assert.equal((await cursor(page)).value,before.value,'a swipe down at the top as well');
    await page.evaluate(()=>scrollTo(0,0));
    await swipe(150,3);
    assert((await cursor(page)).value>before.value+6,'a sideways drag moves the time');
    await page.tap('#resetTime');
    assert.equal((await cursor(page)).value,before.value);
    await page.locator('#nightChart').tap({position:{x:20,y:100}});
    assert((await cursor(page)).value<before.value,'a tap moves the time');
    await done();
}

async function details(browser){
    const {page,done}=await open(browser,'2027-01-10T18:00:00Z');
    await plan(page,['M42','Sirius']);
    const id=await idOf(page,'Sirius'),row='#pick'+id;
    const state=()=>page.evaluate(()=>[document.activeElement.id,document.activeElement.getAttribute('aria-expanded'),
        document.querySelectorAll('#saved .facts').length]);
    await page.click(row);
    assert.deepEqual(await state(),['pick'+id,'true',1]);
    await page.click(row);
    assert.deepEqual(await state(),['pick'+id,'false',0]);
    await page.keyboard.press('Enter');
    assert.deepEqual(await state(),['pick'+id,'true',1]);
    await page.keyboard.press('Enter');
    assert.deepEqual(await state(),['pick'+id,'false',0]);
    await page.keyboard.press('Enter');

    // Against Astronomy Engine, from the catalog's J2000 position.
    const [ra,dec]=await page.evaluate(id=>[catalog[id][4],catalog[id][5]],id);
    const observer=new Astronomy.Observer(madrid[0],madrid[1],0),noon=new Date('2027-01-10T11:00:00Z');
    Astronomy.DefineStar('Star1',ra/15,dec,1000);
    const transit=Astronomy.SearchHourAngle('Star1',observer,0,noon);
    const rise=Astronomy.SearchRiseSet('Star1',observer,1,noon,1),set=Astronomy.SearchRiseSet('Star1',observer,-1,noon,1);
    const facts=()=>page.locator('#saved .facts div').evaluateAll(nodes=>Object.fromEntries(
        nodes.map(n=>[n.querySelector('dt').textContent,n.querySelector('dd').textContent])));
    let found=await facts();
    const [at,top]=found.Transit.split(', ');
    assert(apart(at,clock(transit.time.date))<=2,'transit '+at+' '+clock(transit.time.date));
    assert(Math.abs(parseInt(top)-transit.hor.altitude)<=1,'transit altitude '+top+' '+transit.hor.altitude);
    assert(top.endsWith(' S'),top);
    const [up,down]=found['Rises, sets'].split(', ');
    assert(apart(up,clock(rise.date))<=3,'rise '+up+' '+clock(rise.date));
    assert(apart(down,clock(set.date))<=3,'set '+down+' '+clock(set.date));
    // Airmass at the cursor, by Pickering (2002) from the altitude without refraction.
    await page.focus('#nightTime');
    for(const steps of [0,48]){
        for(let i=0;i<steps;i++)await page.keyboard.press('ArrowRight');
        found=await facts();
        const term=Object.keys(found).find(k=>k.startsWith('Airmass'));
        const local=term.split(' at ')[1],[h,m]=local.split(':').map(Number);
        const time=new Date(2027,0,h<12?11:10,h,m);
        const equator=Astronomy.Equator('Star1',time,observer,true,true);
        const altitude=Astronomy.Horizon(time,observer,equator.ra,equator.dec).altitude;
        if(altitude<=0){assert.equal(found[term],'below horizon');continue;}
        const airmass=1/Math.sin((altitude+244/(165+47*altitude**1.1))*Math.PI/180);
        assert(Math.abs(Number(found[term])-airmass)<=Math.max(.02,airmass*.02),
            'airmass '+found[term]+' '+airmass+' at '+local);
    }
    await done();

    // Jupiter's moons on a night with a transit and a shadow, JPL Horizons as in events.cjs.
    const jupiter=await open(browser,'2027-02-11T18:00:00Z');
    await plan(jupiter.page,['Jupiter']);
    await jupiter.page.click('#pick'+await idOf(jupiter.page,'Jupiter'));
    const rows=await jupiter.page.locator('#saved .facts div').allTextContents();
    for(const [label,from,to] of [['Io transit','20:54','23:15'],['Io shadow','20:55','23:16']]){
        const line=rows.find(r=>r.startsWith(label));
        assert(line,label+': '+rows);
        const [a,b]=line.slice(label.length).split(' to ');
        assert(apart(a,from)<=6 && apart(b,to)<=6,line);
    }
    await jupiter.done();
}

async function sorting(browser){
    const {page,done}=await open(browser,'2027-01-10T18:00:00Z');
    const names=['M42','M31','M81','M45'];
    await plan(page,names);
    await setHours(page,'2027-01-10T20:00','6');
    const shown=()=>page.locator('#saved .pick').evaluateAll(nodes=>nodes.map(n=>n.firstChild.textContent));
    const before=await shown();
    await page.click('#listOptions summary');
    await page.click('#bestFirst');
    // By the time each is highest, from the start of the hours.
    const peaks=await page.evaluate(()=>[...document.querySelectorAll('#saved .object')].map(row=>{
        const line=row.nextElementSibling.textContent;
        return line.startsWith('Still rising')?'99:99':line.match(/(\d\d:\d\d)/)[1];
    }));
    const order=peaks.map(t=>t==='99:99'?9999:(minutes(t)-minutes('20:00')+1440)%1440);
    assert.deepEqual(order,[...order].sort((a,b)=>a-b),'highest points in order: '+peaks);
    assert.notDeepEqual(await shown(),before);
    assert.equal(await page.evaluate(()=>document.activeElement.id),'undoSort');
    await page.click('#undoSort');
    assert.deepEqual(await shown(),before);
    await done();
}

async function bortle(browser){
    const {page,done}=await open(browser,'2027-01-10T18:00:00Z');
    const line=()=>page.textContent('#planSky');
    assert.equal(await line(),'Sky 20.0, assumed');
    await page.evaluate(()=>setSky(20.9,'map'));
    assert.equal(await line(),'Sky 20.9, about Bortle 4, estimated');
    await page.click('#planSky');
    await page.fill('#bortle','3');
    await page.locator('#bortle').press('Tab');
    await page.click('#skyDialog [data-close]');
    assert.equal(await line(),'Sky 20.9, estimated, Bortle 3');
    await page.click('#planSky');
    await page.fill('#bortle','');
    await page.locator('#bortle').press('Tab');
    await page.click('#skyDialog [data-close]');
    assert.equal(await line(),'Sky 20.9, about Bortle 4, estimated');
    await done();
}

async function events(browser){
    // Jupiter is at opposition in the night of 10 February 2027.
    const {page,done}=await open(browser,'2027-02-10T18:00:00Z');
    await plan(page,['Jupiter','M42']);
    await page.waitForSelector('#planEvent:not([hidden])');
    const line=await page.textContent('#planEvent'),best=line.match(/best at (\d\d:\d\d)$/)[1];
    assert.match(line,/Jupiter/);
    const before=await cursor(page);
    await page.click('#planEvent');
    const after=await cursor(page);
    assert.notEqual(after.value,before.value);
    assert(apart(after.text.slice(0,5),best)<=3,after.text+' '+best);
    assert(await page.isHidden('#sessionPanel'));

    const list=await comingList(page);
    assert.equal(list.length,3);
    await page.click('#allComing');
    assert(await page.locator('#comingList button').count()>3);
    await page.click('#allComing');
    const first=page.locator('#comingList button').first(),title=await first.evaluate(b=>b.children[1].firstChild.textContent);
    const at=await first.locator('.when small').textContent();
    const stored=await page.evaluate(()=>[session,$('planSite').textContent]);
    await first.click();
    assert(await page.isVisible('#sessionPanel'));
    const about=await page.textContent('#hoursEvent');
    assert(about.startsWith(title+', best at '+at+'.'),about);
    const start=await page.inputValue('#sessionStart'),duration=Number(await page.inputValue('#sessionHours'));
    const inside=(minutes(at)-minutes(start.slice(11))+1440)%1440;
    assert(inside<=duration*60,'best '+at+' in '+start+' + '+duration);
    await page.click('#sessionPanel [data-close]');
    assert.deepEqual(await page.evaluate(()=>[session,$('planSite').textContent]),stored,'nothing changes until Set hours');
    await first.click();
    await page.click('#setSession');
    assert.equal(await page.evaluate(()=>localInput(session.start)),start);

    // Another site: another chart and other events.
    await page.evaluate(()=>setSchedule(null));
    await page.evaluate(()=>renderPlan());
    await page.waitForTimeout(500);
    const madridSun=await page.textContent('#planSun'),madridList=await comingList(page);
    await page.evaluate(()=>setSite(-33.87,151.21));
    await page.waitForFunction(old=>$('planSun').textContent!==old,madridSun);
    await page.waitForTimeout(500);
    assert.notDeepEqual(await comingList(page),madridList);
    await done();
}

// Nights without the usual shape.
async function skies(browser){
    const check=async(label,now,options,dark,sun)=>{
        const {page,done}=await open(browser,now,options);
        await plan(page,['M31','M42','M45','M13','Vega','Moon','Saturn']);
        assert(await page.isVisible('#nightChart'),label);
        assert.match(await page.textContent('#planDark'),dark,label);
        assert.match(await page.textContent('#planSun'),sun,label);
        await page.focus('#nightTime');
        await page.keyboard.press('Home');
        const from=await cursor(page);
        await page.keyboard.press('End');
        const to=await cursor(page);
        assert.equal(from.value,0,label);
        assert.equal(to.value,to.max,label);
        assert((await angles(page)).every(a=>/^(-?\d+° (N|NE|E|SE|S|SW|W|NW) (rising|sinking)|Below horizon )$/.test(a)),
            label+': '+await angles(page));
        await page.click('#saved .pick');
        assert(!/NaN|undefined|Invalid/.test(await page.textContent('#plan')),label);
        await page.waitForTimeout(400);
        return {page,done,from,to};
    };
    const summer=await check('Tromso in June','2027-06-21T20:00:00Z',{site:[69.65,18.96],zone:'Europe/Oslo'},
        /^No full darkness this night\.$/,/^$/);
    await summer.done();
    const polar=await check('polar night','2026-12-27T20:00:00Z',{site:[78.22,15.65],zone:'Europe/Oslo'},
        /Full dark/,/^$/);
    await polar.done();
    // Sydney seen from a browser in Madrid: the night is in the site's evening, at the browser's clock.
    const far=await check('far site','2027-01-10T08:00:00Z',{site:[-33.87,151.21]},/Full dark/,/^Sunset \d\d:\d\d, sunrise \d\d:\d\d\.$/);
    assert.match(await far.page.textContent('#zoneNote').then(t=>t||''),/^$|behind|ahead/);
    const [,set,rise]=(await far.page.textContent('#planSun')).match(/Sunset (\d\d:\d\d), sunrise (\d\d:\d\d)/);
    // timeanddate: Sydney sunset 20:10 and sunrise 5:57 AEDT on 10 January, ten hours ahead of CET.
    assert(apart(set,'10:10')<=6 && apart(rise,'19:56')<=8,set+' '+rise);
    await far.done();
    // Both clock changes, with the whole night in the hours.
    for(const [start,now,jump] of [['2027-03-27T22:00','2027-03-27T12:00:00Z',['01:55','03:00']],
        ['2027-10-30T22:00','2027-10-30T12:00:00Z',['02:55','02:00']]]){
        const {page,done}=await open(browser,now);
        await plan(page,['M31','M45']);
        await setHours(page,start,'8');
        await page.focus('#nightTime');
        await page.keyboard.press('Home');
        const clocks=[];
        const max=(await cursor(page)).max;
        for(let i=0;i<max;i++){
            clocks.push((await cursor(page)).text.slice(0,5));
            await page.keyboard.press('ArrowRight');
        }
        assert(clocks.some((c,i)=>c===jump[0] && clocks[i+1]===jump[1]),start+': '+jump);
        assert(await page.locator('#nightCurves text.hour').count()>3);
        await done();
    }
}

async function layout(browser){
    for(const [width,height] of [[320,640],[390,844],[900,700],[1366,768]]){
        const {page,done}=await open(browser,'2027-01-10T18:00:00Z',{width,height});
        await page.evaluate(()=>{
            const planets=catalog.map((_,i)=>i).filter(i=>catalog[i][2]===1);
            const others=catalog.map((_,i)=>i).filter(i=>catalog[i][2]!==1);
            // The longest names of each kind stress the rows.
            const long=[...others].sort((a,b)=>catalog[b][1].length-catalog[a][1].length);
            [...planets,...long].slice(0,32).forEach(i=>saved.add(i));
            renderPlan();
        });
        assert.equal(await page.locator('#saved .object').count(),32);
        for(const hours of [false,true]){
            if(hours)await setHours(page,'2027-01-10T21:00');
            await page.click('#saved .pick');
            await page.waitForTimeout(300);
            assert(await flat(page)<=0,width+' px overflows by '+await flat(page));
            await page.screenshot({path:'build-sim/plan-'+width+(hours?'-hours':'')+'.png'});
            await page.click('#saved .pick');
        }
        await comingList(page);
        await page.click('#allComing');
        assert(await flat(page)<=0,width+' px events');
        await done();
    }
}

async function offline(browser){
    const {ctx,page,done}=await open(browser,'2027-02-10T18:00:00Z',{worker:true});
    await ctx.setOffline(true);
    await page.reload();
    await page.fill('#pair',madrid.join(','));
    await page.click('#set');
    await page.click('nav [data-go=plan]');
    await plan(page,['Jupiter','M42']);
    assert(await page.isVisible('#nightChart'));
    await page.click('#saved .pick');
    assert.match(await page.textContent('#saved .facts'),/Constellation/);
    await page.waitForSelector('#planEvent:not([hidden])');
    assert.equal((await comingList(page)).length,3);
    await done();
}

async function eclipse(browser){
    const {page,done}=await open(browser,'2027-07-31T18:00:00Z');
    await plan(page,['M13']);
    await comingList(page);
    const item=page.locator('#comingList button',{hasText:'solar eclipse'}).first();
    assert.match(await item.locator('.when').innerText(),/^Mon\s2\sAug\s+10:51$/);
    assert.match(await item.innerText(),/Use a certified solar filter/);
    await item.click();
    assert.match(await page.inputValue('#sessionStart'),/^2027-08-02T09/);
    await page.click('#setSession');
    assert.match(await page.textContent('#planSite'),/^Mon 2 Aug · 09:\d\d/);
    assert.match(await page.textContent('#planEvent'),/solar eclipse.*Use a certified solar filter/);
    await done();
}
async function opening(browser){
    const {page,done}=await open(browser,'2026-12-30T18:00:00Z');
    // The whole page starts when it opens on Plan, also without a site.
    await page.goto(new URL('?plan=1',url).href);
    await page.evaluate(site=>{
        setSite(...site);
        go('plan');
        planner.resolve(['M42']).forEach(id=>saved.add(id));
        renderPlan();
    },madrid);
    assert(await page.isVisible('#nightChart'));
    assert.equal((await comingList(page)).length,3);
    await done();

    // Without the worker the page works the events out itself.
    const plain=await open(browser,'2026-12-30T18:00:00Z',{site:null});
    await plain.page.addInitScript(()=>{window.Worker=function(){throw Error('blocked');};});
    await plain.page.goto(new URL('?map=1',url).href);
    await plain.page.fill('#pair',madrid.join(','));
    await plain.page.click('#set');
    await plain.page.click('nav [data-go=plan]');
    assert.equal((await comingList(plain.page)).length,3);
    await plain.done();
}
async function times(browser){
    // Nome: the Sun is up from 12:02 to 15:57, so noon on the clock is still before sunrise.
    const nome=await open(browser,'2026-12-21T22:00:00Z',{site:[64.5,-165.41],zone:'America/Nome'});
    await plan(nome.page,['M31']);
    const [,set,rise]=(await nome.page.textContent('#planSun')).match(/Sunset (\S+), sunrise (\S+)\./);
    assert(apart(set,'15:57')<=6 && apart(rise,'12:02')<=6,set+' '+rise);
    await nome.done();
    // The hour angle of the Moon follows the Moon, not the stars: sidereal time less right ascension.
    const {page,done}=await open(browser,'2027-01-20T17:00:00Z');
    await plan(page,['Moon']);
    const [shown,expected]=await page.evaluate(()=>{
        target=bodies.moon;
        renderPlan();
        const time=nightView.cursor(),at=new Date(time);
        const here=new Astronomy.Observer(site[0]/100,site[1]/100,0);
        const ra=Astronomy.Equator('Moon',at,here,true,true).ra;
        const row=[...document.querySelectorAll('.facts div')].find(row=>row.textContent.startsWith('Hour angle'));
        return [row.lastChild.textContent,((Astronomy.SiderealTime(at)+site[1]/1500-ra+36)%24)-12];
    });
    const [,sign,h,m]=shown.match(/^([−+])(\d+)h (\d+)m$/);
    assert(Math.abs((sign==='−'?-1:1)*(Number(h)+m/60)-expected)<0.03,shown+' '+expected);
    await done();
}
