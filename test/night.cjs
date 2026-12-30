// SPDX-License-Identifier: GPL-3.0-only
// Night lists use local dates.
process.env.TZ='Europe/Madrid';
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const makePlanner=require('../docs/planner.js');
const makeNight=require('../docs/night.js');

const data=readFileSync(path.join(__dirname,'../docs/catalog.js'),'utf8').trim();
const rows=JSON.parse(data.slice(data.indexOf('const catalog=')+'const catalog='.length,-1));
const sizeData=readFileSync(path.join(__dirname,'../docs/sizes.js'),'utf8').trim();
const sizes=JSON.parse(sizeData.slice(sizeData.indexOf('const sizes=')+'const sizes='.length,-1));
const bodies=require('../docs/bodies.js')(rows,require('../docs/astronomy.browser.min.js'));
const night=makeNight(rows,sizes,makePlanner(rows),bodies);
const madrid=[4042,-370],at=iso=>Date.parse(iso);

// Full and new Moon.
assert(night.moon(at('2026-12-24T01:28Z'),madrid).lit>=99);
assert(night.moon(at('2027-01-07T20:24Z'),madrid).lit<=1);
// A day short of first quarter: the US Naval Observatory gives fracillum 46% at 12:00 UTC, read 2026-12-27.
// https://aa.usno.navy.mil/api/rstt/oneday?date=2027-01-15&coords=40.42,-3.70&tz=0
const quarter=night.moon(at('2027-01-15T12:00Z'),madrid).lit;
assert(Math.abs(quarter-46)<=1.5,'Moon is '+quarter.toFixed(1)+'% lit');
assert.equal(night.moon(at('2027-01-15T12:00Z'),null),null);

// US Naval Observatory, Madrid (40.42,-3.70), UTC, read 2026-12-27:
// https://aa.usno.navy.mil/api/rstt/oneday?date=YYYY-MM-DD&coords=40.42,-3.70&tz=0
const usno=[
    ['2026-12-28',{rise:'22:30',set:'10:46'}],
    ['2027-03-20',{rise:'16:28',set:'05:07'}],
    ['2027-06-15',{rise:'16:48',set:'01:50'}]
];
// USNO times the upper limb with 34' refraction: the centre is then
// 0.567 + 0.259 (semidiameter) degrees below the horizon.
const horizon=-0.826;
let longer=0;
for(const [date,events] of usno)for(const [event,clock] of Object.entries(events)){
    const start=at(date+'T00:00Z'),up=m=>night.moon(start+m*60000,madrid).alt>=horizon;
    const found=[];
    for(let m=1;m<1440;m++)if(up(m)!==up(m-1) && up(m)===(event==='rise'))found.push(m);
    assert.equal(found.length,1,date+' '+event);
    const [h,min]=clock.split(':').map(Number),late=found[0]-(h*60+min);
    assert(Math.abs(late)<=10,date+' '+event+' is off by '+late+' minutes');
    longer+=(event==='rise'?-late:late)/6;
}
// Without parallax the Moon rises early and sets late, by about 6 minutes each.
assert(Math.abs(longer)<4,'Moon stays up '+longer.toFixed(1)+' minutes too long');

const close=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' is not '+b);
close(night.separation(10,0,100,0),90);
close(night.separation(0,90,123,0),90);
close(night.separation(359,0,1,0),2);
close(night.separation(83.82,-5.39,83.82,-5.39),0);

assert.equal(night.darkness(at('2026-12-28T00:00Z'),madrid),'full');
assert.equal(night.darkness(at('2026-12-28T12:00Z'),madrid),'none');
assert.notEqual(night.darkness(at('2027-06-21T23:00Z'),[6000,0]),'full');
// At 50 N the midsummer Sun only reaches about 16.6 degrees below the horizon.
assert.equal(night.darkness(at('2027-06-22T00:00Z'),[5000,0]),'late');

// Verdicts.
const id=name=>{const i=rows.findIndex(row=>row[0]===name);assert(i>=0,name);return i;};
const faint=['M33','M101'],bright=['M31','M42','M13','M57'];
for(const name of faint)assert.equal(night.tooFaint(id(name),150,18),true,name+' at 18.0');
for(const name of bright)assert.equal(night.tooFaint(id(name),150,18),false,name+' at 18.0');
for(const name of [...faint,...bright])assert.equal(night.tooFaint(id(name),150,21.5),false,name+' at 21.5');

const hour=3600000;
const session=(iso,more)=>({site:madrid,start:at(iso),duration:3,floor:20,aperture:150,sky:21.3,...more});
const evening=session('2026-12-27T22:00Z'),newMoon=session('2027-01-07T22:00Z');
const judged=night.assess(id('M42'),evening);
assert.equal(judged.reason,'moonlight');
assert.equal(judged.text,'Moonlight will hide faint detail');
assert.equal(night.assess(id('M45'),evening).reason,null);
for(const name of ['M42','M45']){
    const verdict=night.assess(id(name),newMoon);
    assert.equal(verdict.reason,null,name);
    assert.equal(verdict.text,'',name);
    assert.deepEqual(verdict.spans,[{start:newMoon.start,end:newMoon.start+3*hour,moon:false}],name);
    assert(verdict.peak>=20 && verdict.peakTime>=newMoon.start && verdict.peakTime<=newMoon.start+3*hour,name);
}
assert.equal(night.assess(id('M42'),session('2027-01-07T22:00Z',{sky:16,aperture:20})).text,'Too faint for this sky');
assert.equal(night.assess(id('M33'),session('2027-01-07T20:00Z',{sky:18})).reason,'faint');

// The session splits at moonrise, about 21:15 UTC.
const rising=night.assess(id('M45'),session('2026-12-27T20:00Z',{duration:4})).spans;
assert.equal(rising.length,2);
assert.deepEqual(rising.map(span=>span.moon),[false,true]);
assert.equal(rising[1].start,rising[0].end);
assert(Math.abs(rising[1].start-at('2026-12-27T21:15Z'))<=20*60000);

const low=night.assess(id('Canopus'),evening);
assert.deepEqual(low,{spans:[],peak:null,peakTime:null,reason:'low',text:'Below 20° in these hours'});
assert.equal(night.assess(id('Canopus'),session('2026-12-27T22:00Z',{floor:35})).text,'Below 35° in these hours');
const noon=night.assess(id('Polaris'),session('2026-12-28T12:00Z',{floor:30}));
assert.equal(noon.reason,'low');
assert.equal(noon.text,'Not dark enough in these hours');
// Galaxies and nebulae need full darkness, other targets accept the end of twilight.
const midsummer=session('2027-06-21T23:30Z',{site:[5000,0],duration:1});
assert.equal(night.assess(id('M51'),midsummer).text,'Not dark enough in these hours');
assert.notEqual(night.assess(id('M13'),midsummer).reason,'low');

// Planets have verdicts of their own: the bright Moon does not matter to them.
assert.equal(night.assess(id('Jupiter'),evening).reason,null);
assert(night.assess(id('Jupiter'),evening).spans.every(span=>!span.moon));
// Without bodies.js they stay unjudged.
assert.equal(makeNight(rows,sizes,makePlanner(rows)).assess(id('Jupiter'),evening),null);

// Made-up rows: a star 12 degrees from the Moon, and galaxies with and without a size.
const late=at('2026-12-28T01:00Z'),lunar=night.moon(late,madrid);
const extra=[['Near Moon','',0,1,lunar.ra,lunar.dec-12],
    ['No size','',4,6,0,0],['Spread out','',4,6,0,0]];
const made=makeNight(extra,[0,0,600],makePlanner(extra),bodies);
const close12=made.assess(0,session('2026-12-28T00:30Z',{duration:1}));
assert.equal(close12.reason,'near-moon');
assert.match(close12.text,/^Moon 1[123]° away$/);
assert.equal(made.tooFaint(1,150,18),false);
assert.equal(made.tooFaint(2,150,18),true);

// Each sample covers the 5 minutes after it, never past the end of the session.
const minute=60000,dark=session('2027-01-07T20:00Z',{duration:1});
const short=night.assess(id('M45'),{...dark,duration:7/60}).spans;
assert.deepEqual(short,[{start:dark.start,end:dark.start+7*minute,moon:false}]);
// Regulus is rising: its altitude late in the hour serves as the floor.
const regulus=after=>makePlanner(rows).horizontal(dark.start+after*minute,madrid)(id('Regulus')).alt-1e-6;
assert.deepEqual(night.assess(id('Regulus'),{...dark,floor:regulus(55)}).spans,
    [{start:dark.start+55*minute,end:dark.start+60*minute,moon:false}]);
assert.equal(night.assess(id('Regulus'),{...dark,floor:regulus(60)}).reason,'low');

// Another site or duration with the same start must not reuse samples.
assert.equal(night.assess(id('Canopus'),evening).reason,'low');
assert.notEqual(night.assess(id('Canopus'),{...evening,site:[-3000,-370]}).reason,'low');
for(const duration of [1,3]){
    const [span]=night.assess(id('M45'),{...newMoon,duration}).spans;
    assert.equal(span.end,newMoon.start+duration*hour,duration+' hours');
}

// Boundaries, with made-up rows. The galaxy stays high above Madrid all night.
const trial=(row,iso,more)=>{
    const one=makeNight([row],[0],makePlanner([row]),bodies);
    return one.assess(0,session(iso,{duration:1,...more}));
};
const galaxy=['Galaxy','',4,4,0,80];
// A deep kind needs 60 minutes without a bright Moon.
assert.equal(trial(galaxy,'2027-01-07T20:00Z').reason,null);
assert.equal(trial(galaxy,'2027-01-07T20:00Z',{duration:55/60}).reason,null,'no Moon, so nothing to blame it for');
// Usable for 40 minutes: a verdict only when the bright Moon takes some of them.
assert.equal(trial(galaxy,'2027-01-07T20:00Z',{duration:40/60}).reason,null);
assert.equal(trial(galaxy,'2027-01-13T19:00Z',{duration:40/60}).reason,'moonlight');
// M74 sets during that session, 50 usable minutes under a 0% Moon.
const setting=night.assess(id('M74'),session('2027-01-07T23:00Z'));
assert(setting.spans.length && setting.spans.every(span=>!span.moon));
assert(setting.spans.at(-1).end-setting.spans[0].start<60*minute,'M74 is usable for under an hour');
assert.equal(setting.reason,null,'M74 on 8 January');
// The Moon is up both evenings: 21% lit on 12 January, 29% on 13 January.
const thin=trial(galaxy,'2027-01-12T19:00Z');
assert.equal(thin.reason,null);
assert.deepEqual(thin.spans.map(span=>span.moon),[false]);
const thick=trial(galaxy,'2027-01-13T19:00Z');
assert.equal(thick.reason,'moonlight');
assert.deepEqual(thick.spans.map(span=>span.moon),[true]);
// A star next to the thin Moon is fine.
const crescent=night.moon(at('2027-01-12T19:30Z'),madrid);
assert.equal(trial(['Beside','',0,1,crescent.ra,crescent.dec-5],'2027-01-12T19:00Z').reason,null);
// A star just over 15 degrees from the bright Moon is fine too.
const beyond=['Beyond','',0,1,lunar.ra,lunar.dec-16],clearOf=trial(beyond,'2026-12-28T00:30Z');
const then=night.moon(clearOf.peakTime,madrid),apart=night.separation(beyond[4],beyond[5],then.ra,then.dec);
assert(apart>15 && apart<17,'apart '+apart);
assert.equal(clearOf.reason,null);
// At sky 18 and 150 mm the limit is 10.6: stars keep 0.5 in hand, other kinds 1.5.
for(const [kind,mag,expected] of [[0,10,false],[0,10.2,true],[6,10,false],[6,10.2,true],[2,9,false],[2,9.2,true]]){
    const row=[['Margin','',kind,mag,0,0]];
    assert.equal(makeNight(row,[0],makePlanner(row),bodies).tooFaint(0,150,18),expected,'kind '+kind+' at '+mag);
}

// Nights: a row is the evening of its date, in local time.
const planner=makePlanner(rows);
const five=['M31','M42','M33','M45','M81'].map(name=>planner.resolve([name])[0]);
const picks={ids:five,site:madrid,first:'2026-12-27',count:14,clock:[23,0],duration:3,floor:20,aperture:150,sky:20.5};
const local=ms=>new Date(ms).toLocaleString('sv-SE').slice(0,16);
const list=night.nights(picks);
assert.equal(list.length,14);
assert.deepEqual([list[0].date,list[5].date,list[13].date],['2026-12-27','2027-01-01','2027-01-09']);
assert.equal(local(list[0].start),'2026-12-27 23:00');
for(const row of list){
    assert.equal(row.total,5);
    assert.equal(row.fullDark,true);
}
const seventh=list.find(row=>row.date==='2027-01-07');
assert.notEqual(list[0].good,seventh.good,'27 December and 7 January: '+list[0].good);
assert.deepEqual(list.filter(row=>row.newMoon).map(row=>row.date),['2027-01-07']);
// One New Moon per lunation, also when it is the first or last row.
assert.equal(night.nights({...picks,count:60}).filter(row=>row.newMoon).length,2);
assert.equal(night.nights({...picks,first:'2027-01-07',count:1})[0].newMoon,true);
// Counts are the verdicts of that night, planets included: Jupiter is up and dark enough.
const jupiter=planner.resolve(['Jupiter'])[0];
const mixed=night.nights({...picks,ids:[jupiter,...five],count:1})[0];
assert.deepEqual([mixed.good,mixed.total],[list[0].good+1,6]);
assert.equal(list[0].good,five.filter(id=>!night.assess(id,{...picks,start:list[0].start}).reason).length);
// A start before noon is on the next calendar day.
assert.equal(local(night.nights({...picks,clock:[0,30],count:1})[0].start),'2026-12-28 00:30');
assert.equal(local(night.nights({...picks,clock:[12,0],count:1})[0].start),'2026-12-27 12:00');
// Summer time starts on 28 March 2027: wall-clock times and real hours.
const spring=night.nights({...picks,first:'2027-03-27',count:3,clock:[22,0]});
assert.deepEqual(spring.map(row=>local(row.start)),['2027-03-27 22:00','2027-03-28 22:00','2027-03-29 22:00']);
assert.deepEqual(spring.map(row=>row.date),['2027-03-27','2027-03-28','2027-03-29']);
const across=night.nights({...picks,first:'2027-03-27',count:1,clock:[23,0],duration:4})[0];
assert.equal(local(across.start),'2027-03-27 23:00');
assert.equal(local(across.start+4*3600000),'2027-03-28 04:00');
// M81 stays above 20° all that night: its span is the whole session.
const {spans}=night.assess(five[4],{...picks,start:across.start,duration:4});
assert.deepEqual([spans[0].start,spans[spans.length-1].end],[across.start,across.start+4*3600000]);
// The bar covers 18:00 to 07:00 and shows full darkness only.
for(const row of [...list,...spring]){
    const [year,month,day]=row.date.split('-').map(Number);
    const from=new Date(year,month-1,day,18).getTime(),length=new Date(year,month-1,day+1,7).getTime()-from;
    assert(row.bar.length,row.date);
    row.bar.forEach((part,i)=>{
        assert(part.from>=0 && part.to<=1 && part.from<part.to,row.date);
        const before=row.bar[i-1];
        if(before){
            assert(part.from===before.to,'parts touch '+row.date);
            assert.notEqual(part.moon,before.moon);
        }
        const middle=from+(part.from+part.to)/2*length,lunar=night.moon(middle,madrid);
        assert.equal(night.darkness(middle,madrid),'full');
        assert.equal(part.moon,lunar.alt>=-0.826 && lunar.lit>25,row.date);
    });
}
assert(list[0].bar.some(part=>part.moon));
assert(seventh.bar.every(part=>!part.moon));
// No astronomical darkness at 60° N in June.
const north=night.nights({...picks,site:[6000,-370],first:'2027-06-20',count:3});
assert(north.every(row=>!row.fullDark && !row.bar.length));
assert.deepEqual(night.nights({...picks,site:null}),[]);
// Far from the browser's clock the night window follows the site's solar time.
const santiago=[-3345,-7067],tokyo=[3568,13969],december=at('2026-12-27T18:00Z');
assert.equal(night.shift(madrid,december),0);
assert.equal(night.shift(madrid,at('2027-06-20T12:00Z')),0);
assert.equal(night.shift(santiago,december),-6);
assert.equal(night.shift(tokyo,december),8);
assert.equal(night.shift([0,6000],december),0,'3 hours change nothing');
assert.equal(night.shift([0,6100],december),3,'just over 3 hours');
assert.equal(night.shift(null,december),0);
// Site noon divides the evenings.
assert.equal(local(night.start('2026-12-27',[2,30],-6)),'2026-12-28 02:30');
assert.equal(local(night.start('2026-12-27',[18,0],-6)),'2026-12-27 18:00');
assert.equal(local(night.start('2026-12-27',[17,0],-6)),'2026-12-28 17:00');
assert.equal(local(night.start('2026-12-27',[10,0],8)),'2026-12-27 10:00');
assert.equal(local(night.start('2026-12-27',[3,0],8)),'2026-12-28 03:00');
for(const [when,shift,date] of [['2026-12-28 02:30',-6,'2026-12-27'],['2026-12-27 17:59',-6,'2026-12-26'],
    ['2026-12-27 19:00',8,'2026-12-27'],['2026-12-27 03:59',8,'2026-12-26'],['2026-12-28 00:30',0,'2026-12-27']])
    assert.equal(night.evening(Date.parse(when.replace(' ','T')),shift),date,when+' at '+shift);
for(const [name,site,clock,target,first] of [['Santiago',santiago,[2,30],'Canopus','2026-12-28 00:00'],
    ['Tokyo',tokyo,[19,0],'Arcturus','2026-12-27 10:00']]){
    const [row]=night.nights({...picks,site,clock,ids:[planner.resolve([target])[0]],count:1,shift:night.shift(site,december)});
    assert.equal(row.date,'2026-12-27',name);
    assert.deepEqual([row.good,row.total,row.fullDark],[1,1,true],name);
    // The bar is whole: the night starts and ends inside the shifted window.
    assert(row.bar[0].from>0 && row.bar[row.bar.length-1].to<1,name+' '+JSON.stringify(row.bar));
    const middle=Date.parse(first.replace(' ','T'))+(row.bar[0].from+row.bar[0].to)/2*13*3600000;
    assert.equal(night.darkness(middle,site),'full',name);
    assert.deepEqual(night.nights({...picks,site,clock,count:1}),night.nights({...picks,site,clock,count:1,shift:night.shift(site)}));
}
// Dark hours for screen readers, and how many of them have the Moon.
assert(list[0].darkHours>=10 && list[0].darkHours<=11 && list[0].moonHours>0 && list[0].moonHours<=list[0].darkHours);
assert.equal(seventh.moonHours,0);
assert.deepEqual([north[0].darkHours,north[0].moonHours],[0,0]);
// Seasons: the evenings on which a target is usable in the same hours.
const hours={site:madrid,from:'2026-12-27',clock:[21,0],duration:3,floor:20,shift:0};
const later=(date,n)=>{const d=new Date(date+'T12:00');d.setDate(d.getDate()+n);return d.toLocaleDateString('sv-SE');};
// A second reading of the rule, to check the returned dates: true, false, or null for no darkness.
function good(table,target,date,{site,clock,duration,floor,shift}){
    const deep=[4,5].includes(table[target][2]),all=makePlanner(table);
    const begins=night.start(date,clock,shift);
    let dark=0,usable=0;
    // Darkness every 5 minutes, altitude at the middle of its quarter of an hour.
    for(let time=begins;time<begins+duration*hour;time+=5*minute){
        const level=night.darkness(time+2.5*minute,site);
        if(level==='none' || (deep && level!=='full'))continue;
        dark+=5;
        const quarter=time-(time-begins)%(15*minute);
        if(all.horizontal(quarter+7.5*minute,site)(target).alt>=floor)usable+=5;
    }
    return dark<15?null:usable>=Math.min(60,dark);
}
function checked(target,more,table=rows){
    const options={...hours,...more},found=makeNight(table,[],makePlanner(table),bodies).season(target,options);
    if(found?.date){
        const label=table[target][0]+' '+found.state+' '+found.date+' from '+options.from;
        assert.equal(good(table,target,found.date,options),true,label);
        assert.notEqual(good(table,target,later(found.date,found.state==='later'?-1:1),options),true,label+' next');
        // The run is unbroken between the two dates.
        for(let date=options.from;date<found.date;date=later(date,1))
            assert(good(table,target,date,options)!==(found.state==='later'),label+' breaks on '+date);
    }
    return found;
}
const orion=checked(id('M42'));
assert.equal(orion.state,'now');
assert(orion.date>'2027-02-15' && orion.date<'2027-04-15',orion.date);
const hercules=checked(id('M13'));
assert.equal(hercules.state,'later');
assert.match(hercules.date,/^2027-/);
const circle=[['Far south','',0,1,0,-70],['Pole star','',0,1,0,89]];
assert.deepEqual(checked(0,{},circle),{state:'never',date:null});
assert.deepEqual(checked(1,{},circle),{state:'always',date:null});
// 45 days or fewer to the last good evening is ending.
assert.deepEqual(checked(id('M42'),{from:later(orion.date,-45)}),{state:'ending',date:orion.date});
assert.deepEqual(checked(id('M42'),{from:later(orion.date,-46)}),{state:'now',date:orion.date});
assert.deepEqual(checked(id('M42'),{from:orion.date}),{state:'ending',date:orion.date});
// Runs crossing 1 January.
assert.equal(checked(id('M45')).state,'now');
assert(checked(id('M45')).date>'2027-01-01');
assert.equal(checked(id('M31'),{from:'2026-11-01'}).state,'now');
assert(checked(id('M31'),{from:'2026-11-01'}).date>'2027-01-01');
// Midsummer evenings in Madrid are hardly dark at these hours: they do not end a season.
for(const name of ['M13','M51']){
    const summer=checked(id(name),{from:'2027-05-01'});
    assert.equal(summer.state,'now',name);
    assert(summer.date>'2027-07-01',name+' '+summer.date);
}
// 60 N, where June has no darkness at all, and a southern site far from the clock.
const oslo={site:[6000,1000]},santiagoHours={site:[-3345,-7067],shift:-6,clock:[3,0]};
for(const where of [oslo,santiagoHours])for(const name of ['M13','M42','M31','M45','M8'])
    for(const from of ['2026-12-27','2027-06-10'])checked(id(name),{...where,from});
assert.equal(checked(id('M13'),oslo).state,'later');
assert.deepEqual(checked(1,oslo,circle),{state:'always',date:null});
assert.equal(checked(id('M42'),santiagoHours).state,'now');
// The end dates hold against a reading by the minute.
const near=(date,expected)=>assert(Math.abs(Date.parse(date)-Date.parse(expected))<=2*86400000,date+' is not near '+expected);
near(checked(id('M31')).date,'2027-02-27');
near(checked(id('M13')).date,'2027-04-17');
// Skipped evenings only bridge gaps in a run: a first good evening months away is later.
// On 10 June M51 has some 12 minutes of full darkness: too few to count.
for(const [name,duration,from] of [['M51',3,'2027-06-10'],['M51',3,'2027-06-20'],['M8',3,'2027-06-10'],['M31',2,'2027-06-10']]){
    const summer=checked(id(name),{from,duration});
    assert.equal(summer.state,'later',name);
    assert(summer.date>'2027-06-20',name+' '+summer.date);
}
assert.equal(checked(id('M13'),{...oslo,from:'2027-06-10'}).state,'later');
// Up to 3 skipped evenings the run is current, beyond that it is later, even for a target never out of season.
for(const [table,target,more,current] of [[circle,1,oslo,'always'],[rows,id('M51'),{},null]]){
    let dark='2027-06-20';
    while(good(table,target,dark,{...hours,...more})===null)dark=later(dark,1);
    assert(dark>'2027-06-20' && good(table,target,dark,{...hours,...more}),dark);
    const within=checked(target,{...more,from:later(dark,-3)},table);
    if(current)assert.equal(within.state,current);
    else assert(['now','ending'].includes(within.state) && within.date>=dark,within.state+' '+within.date);
    assert.deepEqual(checked(target,{...more,from:later(dark,-4)},table),{state:'later',date:dark});
}
// Planets and the Moon move: no seasons for them.
// Nothing to say for the Sun's family, without a site, or without any dark evening.
assert.equal(night.season(id('Jupiter'),hours),null);
assert.equal(night.season(id('M42'),{...hours,site:null}),null);
assert.equal(night.season(id('M42'),{...hours,clock:[12,0]}),null);
// Tonight: when the Sun reaches -18 in the coming night, else -12, else now.
const london=[5151,-13],quarter15=15*minute,ceil=time=>Math.ceil(time/quarter15)*quarter15;
const nightfall=(time,site,level)=>{
    const sun=t=>makePlanner(rows).solarAltitude(t,site);
    const t=night.tonight(at(time),site);
    assert(sun(t)<=level && sun(t-5*minute)>level,time+' starts '+new Date(t).toISOString()+' at '+sun(t).toFixed(1));
    return t;
};
const june=nightfall('2027-06-10T13:00Z',london,-12);
assert(june>at('2027-06-10T21:00Z') && june<at('2027-06-11T00:00Z'),'London, 10 June');
assert.equal(night.tonight(at('2027-06-10T23:30Z'),london),at('2027-06-10T23:30Z'),'already below -12');
// 07:00 and 06:30 in Madrid in winter: the Sun reaches -18 again in the evening.
for(const time of ['2027-01-05T06:00Z','2027-01-05T05:30Z']){
    const next=nightfall(time,madrid,-18);
    assert(next>at('2027-01-05T18:00Z') && next<at('2027-01-05T19:00Z'),time);
}
assert.equal(night.tonight(at('2027-01-05T04:07Z'),madrid),ceil(at('2027-01-05T04:07Z')),'over an hour of darkness left');
assert.equal(night.tonight(at('2027-01-04T23:00Z'),madrid),at('2027-01-04T23:00Z'));
assert(night.tonight(at('2027-01-04T17:30Z'),madrid)>at('2027-01-04T18:00Z'),'evening twilight waits for -18');
// London, 21 May: 50 minutes of full darkness, 23:35 to 00:25 UTC. Its first half is tonight,
// past the middle it is the next night.
assert.equal(night.tonight(at('2027-05-21T23:40Z'),london),at('2027-05-21T23:45Z'),'first half');
const nextNight=nightfall('2027-05-22T00:05Z',london,-12);
assert(nextNight>at('2027-05-22T20:00Z') && nextNight<at('2027-05-23T00:00Z'),'second half');
// 65 N in June: not even -12.
for(const time of ['2027-06-10T12:02Z','2027-06-10T23:02Z'])
    assert.equal(night.tonight(at(time),[6500,2500]),ceil(at(time)),time);
assert.equal(night.tonight(at('2027-06-10T12:02Z'),null),ceil(at('2027-06-10T12:02Z')));
// A planet may be looked at before the sky is dark: Venus at dusk or dawn from sunset,
// Jupiter only from -6 degrees and Neptune from -12.
const twilight=(name,time)=>night.assess(id(name),session(time,{duration:10/60,floor:0,sky:22,aperture:400}));
const sunAt=time=>makePlanner(rows).solarAltitude(at(time),madrid);
assert(sunAt('2027-01-15T07:15Z')>-6 && sunAt('2027-01-15T07:15Z')<-2);
assert.equal(twilight('Venus','2027-01-15T07:15Z').reason,null,'Venus in the dawn');
assert.equal(twilight('Jupiter','2027-01-15T07:15Z').text,'Not dark enough in these hours');
assert(sunAt('2027-01-15T18:00Z')<-6 && sunAt('2027-01-15T18:10Z')>-12);
assert.equal(twilight('Saturn','2027-01-15T18:00Z').reason,null);
assert.equal(twilight('Neptune','2027-01-15T18:00Z').text,'Not dark enough in these hours');
// A magnitude check remains: Neptune, about 7.9, is beyond a 20 mm aperture under a city sky.
assert.equal(night.assess(id('Neptune'),session('2027-01-15T20:00Z',{duration:1,sky:17,aperture:20})).text,'Too faint for this sky');
// Track: both ends included, degrees, the same altitude as the planner gives.
const course=night.track(id('Vega'),{site:madrid,from:at('2027-01-15T18:00Z'),to:at('2027-01-15T18:12Z')});
assert.deepEqual(course.map(p=>(p.time-course[0].time)/minute),[0,5,10,12]);
assert(course.every(p=>p.az>=0 && p.az<360));
assert.equal(course[0].alt,makePlanner(rows).horizontal(course[0].time,madrid)(id('Vega')).alt);
assert.equal(night.track(id('Mars'),{site:madrid,from:course[0].time,to:course[0].time+hour,step:hour/2}).length,3);
// Circumpolar: a transit and no rise or set. Never rising: nothing at all.
const day={site:madrid,from:at('2027-01-15T12:00Z'),to:at('2027-01-16T12:00Z')};
const polaris=night.passage(id('Polaris'),day);
assert.deepEqual([polaris.rise,polaris.set],[null,null]);
// Upper culmination: latitude plus 0.63 degrees of polar distance, not minus.
assert(Math.abs(polaris.transitAlt-(40.42+90-89.38))<0.03,'Polaris culminates at '+polaris.transitAlt);
assert.deepEqual(night.passage(id('Acrux'),day),{rise:null,transit:null,set:null,transitAlt:null});
const acrux=night.passage(id('Acrux'),{...day,site:[-7000,0]});
assert(acrux.rise===null && acrux.set===null && acrux.transitAlt>0);
// Nothing happens in a window without events, and there is no passage without a site.
assert.deepEqual(night.passage(id('Vega'),{...day,to:day.from+minute}),{rise:null,transit:null,set:null,transitAlt:null});
assert.equal(night.passage(id('Vega'),{...day,site:null}),null);
// Good targets and their total, unjudged ones left out.
assert.deepEqual(night.tally([{reason:null},{reason:'faint'},null]),{good:1,total:2});
console.log('night ok');
