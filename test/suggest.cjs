// SPDX-License-Identifier: GPL-3.0-only
// Tonight starts on the local clock.
process.env.TZ='Europe/Madrid';
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const makePlanner=require('../docs/planner.js');
const makeNight=require('../docs/night.js');
const Equipment=require('../docs/equipment.js');
const makeSuggest=require('../docs/suggest.js');

const load=(file,name)=>{
    const data=readFileSync(path.join(__dirname,'../docs',file),'utf8').trim();
    return JSON.parse(data.slice(data.indexOf('const '+name+'=')+('const '+name+'=').length,-1));
};
const rows=load('catalog.js','catalog'),sizes=load('sizes.js','sizes');
const planner=makePlanner(rows),night=makeNight(rows,sizes,planner,
    require('../docs/bodies.js')(rows,require('../docs/astronomy.browser.min.js')));
const {suggest,framing}=makeSuggest(rows,sizes,night,Equipment);
const id=name=>planner.resolve([name])[0];
const madrid=[4042,-370];
const evening={site:madrid,start:Date.parse('2027-01-07T19:30+01:00'),duration:3,floor:20,aperture:150,sky:21.3};
const names=list=>list.map(o=>rows[o.id][0]);

let began=performance.now();
const list=suggest(evening);
const cold=performance.now()-began;
assert(cold<300,'First run took '+Math.round(cold)+' ms');
assert(list.length>24,'Only '+list.length);
assert(list.every(o=>o.result && o.result.reason===null && o.result.peak>=20));
assert.deepEqual(names(suggest(evening)),names(list),'Same inputs, same order');

// Candidates.
for(const {id:i} of list){
    const [name,,kind,mag]=rows[i];
    assert(/^M\d/.test(name) && kind>=2 && kind<=7 || /^(NGC|IC)\d/.test(name) && kind>=2 && kind<=5 && mag<=10 ||
        kind===6 || kind===0 && mag<2.5 && !/^(HIP|Star )/.test(name),name);
}
assert.equal(new Set(list.map(o=>o.id)).size,list.length);

// Variety in the first page, whatever the sky.
const variety=found=>{
    const counts={};
    for(const {id:i} of found.slice(0,found.first))counts[rows[i][2]]=(counts[rows[i][2]]||0)+1;
    assert(found.first<=8);
    assert(Object.values(counts).every(n=>n<=3),JSON.stringify(counts));
    assert((counts[0]||0)<=2,JSON.stringify(counts));
};
for(const sky of [18.5,21.3])for(const date of ['2026-12-27','2027-01-07','2027-04-10','2027-07-10']){
    const found=suggest({...evening,sky,start:Date.parse(date+'T21:00Z')});
    variety(found);
    if(date!=='2026-12-27')assert.equal(found.first,8,date); // A bright Moon can leave too few kinds.
}
// Too few other kinds give a shorter first page. Later pages fill freely.
const equal={...night,assess:()=>({reason:null,peak:60}),headroom:()=>5,season:()=>null};
const few=makeSuggest(
    [...Array(6)].map((_,n)=>['M9'+n,'',2,4,80,30]).concat([['M31','',4,3.4,80,30]]),Array(7).fill(0),
    equal,Equipment).suggest(evening);
assert.equal(few.first,4);
assert.equal(few.length,7);

// NGC and IC nebulae need a common name: some catalog magnitudes of the rest are wrong.
// The wide named ones, such as NGC7000, never lead.
for(const sky of [18.5,21.3,21.8])for(const date of ['2026-12-27','2027-01-07','2027-07-10','2027-09-01','2027-11-05']){
    for(const clock of ['18:30','21:00']){
    const found=suggest({...evening,sky,start:Date.parse(date+'T'+clock+'Z')});
    for(const {id:i} of found){
        const [name,aliases,kind]=rows[i];
        assert(kind!==5 || !/^(NGC|IC)/.test(name) || aliases.split('|').some(a=>a && !/^(NGC|IC)\d/.test(a)),name);
    }
    const lead=names(found).slice(0,found.first);
    for(const name of ['NGC7000','IC5146','NGC6888','NGC1788'])assert(!lead.includes(name),date+' '+sky+' '+lead);
    }
}
assert(names(suggest({...evening,start:Date.parse('2027-09-01T20:00Z')})).includes('NGC7000'),'NGC7000 is still offered');

// Excluded ids never appear, under either of an object's catalog entries.
const excluded=new Set(list.slice(0,5).map(o=>o.id));
assert(suggest({...evening,exclude:excluded}).every(o=>!excluded.has(o.id)));
const summer={...evening,start:Date.parse('2027-07-10T22:30Z')};
const eagle=found=>names(found).filter(name=>name==='M16' || name==='IC4703');
assert.equal(eagle(suggest(summer)).length,1,'The Eagle Nebula appears once');
for(const name of ['M16','IC4703'])assert.deepEqual(eagle(suggest({...summer,exclude:new Set([id(name)])})),[],name);
assert.equal(suggest({...evening,limit:3}).length,3);

// Under 30 days of good evenings left outranks an equal target with more.
const twins=[['M901','',2,5,80,30],['M902','',2,5,80,30],['M903','',2,5,80,30]];
const left={1:29,2:30};
let asked=0;
const ranked=makeSuggest(twins,[0,0,0],{...equal,season:(i,{from})=>{
    asked++;
    assert.equal(from,'2027-01-07');
    const last=new Date(Date.parse(from)+(left[i]||200)*86400000).toISOString().slice(0,10);
    return {state:left[i]?'ending':'now',date:last};
}},Equipment).suggest(evening);
assert.deepEqual(ranked.map(o=>o.id),[1,0,2]);
assert.equal(asked,3);
// Seasons are only worked out for the best by the other terms.
asked=0;
makeSuggest(rows,sizes,{...night,season:()=>(asked++,null)},Equipment).suggest(evening);
assert(asked>0 && asked<=60,asked+' seasons');

// Without a site there is nothing to judge: brightness alone ranks.
const anywhere=suggest({...evening,site:null});
assert(anywhere.length>24 && anywhere.every(o=>o.result===null));
variety(anywhere);

// Eyepiece advice from the saved gear.
const kit=(lenses,barlows=[])=>Equipment.merge({active:0,ring:false,scopes:[null,null,null],lenses:[null,null,null,null]},{
    version:1,barlows,telescopes:[{slot:1,apertureMm:150,focalLengthMm:750,eyepieceSlot:1}],
    eyepieces:lenses.map(([focalLengthMm,apparentFieldDeg,fieldStopMm],n)=>({slot:n+1,focalLengthMm,apparentFieldDeg,fieldStopMm}))});
const oneDegree=kit([[15,50,13.1]]);
assert.equal(framing(id('M31'),oneDegree),'Wider than the view, use your lowest power');
assert.equal(framing(id('M31'),null),'');
// 25 mm: 1.67 degrees at 30x. 10 mm: 0.67 degrees at 75x.
const two=kit([[25,50,0],[10,50,0]]);
assert.equal(framing(id('M42'),two),'Fits your 25 mm eyepiece');
assert.equal(framing(id('M13'),two),'Fits your 10 mm eyepiece');
// M57 is small enough for one power per millimetre of aperture.
assert.equal(framing(id('M57'),kit([[25,50,0],[10,50,0]],[{slot:1,factor:2}])),'Fits your 10 mm eyepiece with your 2x Barlow');
// Stars have no size. Large open cluster sizes are too unsure to say anything.
assert.equal(framing(id('Vega'),two),'');
assert(sizes[id('M7')]>=15);
assert.equal(framing(id('M7'),two),'');
assert(sizes[id('M36')]<15);
assert.match(framing(id('M36'),two),/^Fits your/);
assert.equal(framing(id('M31'),{...two,active:-1}),'');
// Nearest twice the size, at most 0.7 per mm of aperture: the example kit is 200 mm.
const sample={active:0,ring:false,scopes:[[200,1200,0],[80,480,1],[150,750,0]],lenses:[[25,50,0],[32,50,0],[12.5,60,0],[6,68,0]]};
const example=Equipment.merge(sample,Equipment.backup(sample));
const advice=Object.fromEntries(['M81','M42','M57','NGC869'].map(name=>[name,framing(id(name),example)]));
console.log('Example kit:',JSON.stringify(advice));
assert.deepEqual(advice,{M81:'Fits your 12.5 mm eyepiece',M42:'Fits your 32 mm eyepiece',
    M57:'Fits your 6 mm eyepiece',NGC869:'Fits your 12.5 mm eyepiece'});
// When every view which fits is over the cap, the lowest power still serves.
assert.equal(framing(id('M13'),kit([[5,68,0],[6,68,0]])),'Fits your 6 mm eyepiece');

for(const date of ['2026-12-27','2027-01-07'])for(const sky of [18.5,21.3]){
    const start=night.start(date,[19,30],0);
    began=performance.now();
    const found=suggest({...evening,start,sky});
    console.log(date,sky,Math.round(performance.now()-began)+' ms,',found.length+' found, first page '+found.first+':',
        found.slice(0,16).map(o=>rows[o.id][0]+' '+Math.round(o.result.peak)+'°').join(', '));
}
console.log('Cold run '+Math.round(cold)+' ms. Candidates, variety, exclusion, seasons and eyepiece advice passed.');
