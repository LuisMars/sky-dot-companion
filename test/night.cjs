// SPDX-License-Identifier: GPL-3.0-only
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const makePlanner=require('../docs/planner.js');
const makeNight=require('../docs/night.js');

const data=readFileSync(path.join(__dirname,'../docs/catalog.js'),'utf8').trim();
const rows=JSON.parse(data.slice(data.indexOf('const catalog=')+'const catalog='.length,-1));
const sizeData=readFileSync(path.join(__dirname,'../docs/sizes.js'),'utf8').trim();
const sizes=JSON.parse(sizeData.slice(sizeData.indexOf('const sizes=')+'const sizes='.length,-1));
const night=makeNight(rows,sizes,makePlanner(rows));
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
assert.equal(rising[1].start-rising[0].end,300000);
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

assert.equal(night.assess(id('Jupiter'),evening),null);

// Made-up rows: a star 12 degrees from the Moon, and galaxies with and without a size.
const late=at('2026-12-28T01:00Z'),lunar=night.moon(late,madrid);
const extra=[['Near Moon','',0,1,lunar.ra,lunar.dec-12],
    ['No size','',4,6,0,0],['Spread out','',4,6,0,0]];
const made=makeNight(extra,[0,0,600],makePlanner(extra));
const close12=made.assess(0,session('2026-12-28T00:30Z',{duration:1}));
assert.equal(close12.reason,'near-moon');
assert.match(close12.text,/^Moon 1[123]° away$/);
assert.equal(made.tooFaint(1,150,18),false);
assert.equal(made.tooFaint(2,150,18),true);
console.log('night ok');
