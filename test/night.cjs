// SPDX-License-Identifier: GPL-3.0-only
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const makePlanner=require('../docs/planner.js');
const makeNight=require('../docs/night.js');

const data=readFileSync(path.join(__dirname,'../docs/catalog.js'),'utf8').trim();
const rows=JSON.parse(data.slice(data.indexOf('const catalog=')+'const catalog='.length,-1));
const night=makeNight(rows,[],makePlanner(rows));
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
console.log('night ok');
