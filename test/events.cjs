// SPDX-License-Identifier: GPL-3.0-only
const assert=require('node:assert/strict');
const Astronomy=require('../docs/astronomy.browser.min.js');
const makeEvents=require('../docs/events.js');

const events=makeEvents(Astronomy);
const at=iso=>Date.parse(iso),iso=time=>new Date(time).toISOString();
const madrid=[4042,-370],luxor=[2569,3264],buenosAires=[-3460,-5838],sydney=[-3387,15121],
    tromso=[6965,1896],tokyo=[3568,13969];
const near=(time,published,minutes,what)=>assert(Math.abs(time-at(published))<=minutes*60000,
    `${what}: ${iso(time)}, published ${published}`);
const search=(site,from,days)=>events.year({site,from:at(from),days});
const one=(list,type,title)=>{
    const found=list.filter(e=>e.type===type && (!title || e.title.includes(title)));
    assert.equal(found.length,1,`${type} ${title||''}: ${found.map(e=>e.title+' '+iso(e.time))}`);
    return found[0];
};

const started=performance.now();
const year=search(madrid,'2027-01-01T00:00Z',366);
console.log('year():',Math.round(performance.now()-started),'ms,',year.length,'events');
const south=search(sydney,'2027-01-01T00:00Z',366),north=search(tromso,'2027-01-01T00:00Z',366);

// Shape and text.
for(const list of [year,south,north]){
    assert.deepEqual(list.map(e=>e.time),list.map(e=>e.time).sort((a,b)=>a-b));
    for(const e of list){
        assert.deepEqual(Object.keys(e),['type','time','start','end','title','detail','bodies']);
        assert(e.start<=e.time && e.time<=e.end,e.title+' '+iso(e.time));
        assert(e.bodies.length);
        assert(!/[—–→!]|\d:\d\d|NaN|undefined|Infinity/.test(e.title+' '+e.detail),e.title+': '+e.detail);
        if(e.type==='solar-eclipse')assert(e.detail.includes('Use a certified solar filter'));
    }
}

// Solar eclipses, timeanddate.com, local times converted to UTC. Read 2026-12-30.
// https://www.timeanddate.com/eclipse/in/spain/madrid?iso=20270802 (CEST): 9:45, 10:51, 12:02.
// Coverage 86.3%: https://snowy.es/eclipse-2027/madrid
let e=one(year,'solar-eclipse');
near(e.start,'2027-08-02T07:45Z',2,'Madrid start');
near(e.time,'2027-08-02T08:51Z',2,'Madrid maximum');
near(e.end,'2027-08-02T10:02Z',2,'Madrid end');
assert.equal(e.title,'Partial solar eclipse, 86% covered');
// https://www.timeanddate.com/eclipse/in/egypt/luxor?iso=20270802 (EEST): total for 6 min 22 s,
// 11:40, 13:05, 14:26.
e=one(search(luxor,'2027-08-01T00:00Z',3),'solar-eclipse');
assert.equal(e.title,'Total solar eclipse');
near(e.start,'2027-08-02T08:40Z',2,'Luxor start');
near(e.time,'2027-08-02T10:05Z',2,'Luxor maximum');
near(e.end,'2027-08-02T11:26Z',2,'Luxor end');
const [,minutes,seconds]=e.detail.match(/Total for (\d+) min (\d+) s/);
assert(Math.abs(minutes*60+Number(seconds)-382)<=8,e.detail);
// https://www.timeanddate.com/eclipse/in/argentina/buenos-aires?iso=20270206 (ART): 10:46, 12:31, 14:15.
e=one(search(buenosAires,'2027-02-05T00:00Z',3),'solar-eclipse');
near(e.start,'2027-02-06T13:46Z',2,'Buenos Aires start');
near(e.time,'2027-02-06T15:31Z',2,'Buenos Aires maximum');
near(e.end,'2027-02-06T17:15Z',2,'Buenos Aires end');
assert(e.title.startsWith('Partial'));

// Lunar eclipses. NASA catalog, https://eclipse.gsfc.nasa.gov/LEcat5/LE2001-2100.html : penumbral
// magnitudes in 2027 are 0.93 (Feb 20), 0.00 (Jul 18) and 0.55 (Aug 17), so only the first shows.
const lunar=year.filter(e=>e.type==='lunar-eclipse');
assert.deepEqual(lunar.map(e=>[e.title,iso(e.time).slice(0,10)]),[['Penumbral lunar eclipse','2027-02-20']]);
// https://www.timeanddate.com/eclipse/in/spain/madrid?iso=20280112 (CET): 4:45, 5:13, 5:41.
e=one(search(madrid,'2028-01-11T00:00Z',3),'lunar-eclipse','Partial');
near(e.start,'2028-01-12T03:45Z',3,'2028-01 start');
near(e.time,'2028-01-12T04:13Z',2,'2028-01 maximum');
near(e.end,'2028-01-12T04:41Z',3,'2028-01 end');
// https://www.timeanddate.com/eclipse/in/spain/madrid?iso=20281231 (CET): moonrise 17:53, totality
// ends 18:27, partial phase ends 19:36.
e=one(search(madrid,'2028-12-30T00:00Z',3),'lunar-eclipse','Total');
near(e.start,'2028-12-31T16:53Z',4,'2028-12 moonrise');
near(e.end,'2028-12-31T18:36Z',3,'2028-12 end');
assert(e.time>e.start && e.time<=at('2028-12-31T17:27Z'),'Best moment is in totality: '+iso(e.time));
assert(e.detail.includes('only part of it'),e.detail);

// Oppositions and greatest elongations, National Astronomical Observatory of Japan, UTC:
// https://eco.mtk.nao.ac.jp/cgi-bin/koyomi/cande/phenomena_en.cgi?lst=0&year=2027
// The event is the best time of the nearest night.
for(const [body,published] of [['Jupiter','2027-02-11T00:29Z'],['Mars','2027-02-19T15:51Z'],
    ['Neptune','2027-09-28T14:19Z'],['Saturn','2027-10-18T00:36Z'],['Uranus','2027-11-30T09:22Z']])
    near(one(year,'opposition',body).time,published,18*60,body+' opposition');
const elongations=year.filter(e=>e.type==='elongation');
for(const [body,published,angle] of [['Venus','2027-01-03T18:00Z',47],['Mercury','2027-02-03T06:00Z',18],
    ['Mercury','2027-03-17T07:00Z',28],['Mercury','2027-05-28T10:00Z',23],['Mercury','2027-07-15T19:00Z',21],
    ['Mercury','2027-11-04T09:00Z',19]]){
    const found=elongations.find(e=>e.bodies[0]===body && Math.abs(e.time-at(published))<36*3600000);
    assert(found,body+' elongation '+published);
    assert(found.detail.includes(`${angle}° from the Sun`),found.detail);
}
// The elongation of 2027-09-24 is too low from Madrid and high from Sydney.
assert(!elongations.some(e=>iso(e.time).startsWith('2027-09')));
assert(south.some(e=>e.type==='elongation' && iso(e.time).startsWith('2027-09')));

// Meteor showers: the dates of maximum in Table 5 of the IMO calendar 2027.
const showers={Quadrantid:'01-04','April Lyrid':'04-23','Eta Aquariid':'05-06','Southern Delta Aquariid':'07-31',
    Perseid:'08-13',Orionid:'10-22',Leonid:'11-18',Geminid:'12-14',Ursid:'12-23'};
assert.equal(year.filter(e=>e.type==='meteors').length,9);
for(const [name,date] of Object.entries(showers))
    near(one(year,'meteors',name+' meteors').time,`2027-${date}T00:00Z`,31*60,name);
// Northern radiants stay low from Sydney, southern Delta Aquariids climb high.
for(const name of ['Quadrantid','Perseid','Ursid'])assert(!south.some(e=>e.title.startsWith(name)),name);
one(south,'meteors','Southern Delta');
// No dark sky at Tromso in the summer.
assert(!north.some(e=>['meteors','pairing'].includes(e.type) && /^2027-0[5-8]/.test(iso(e.time))));
one(north,'meteors','Geminid');

// JPL Horizons, observer at Sydney, 2027-03-19 09:10 UTC: Moon at 09h22m48.02s +16°25'35", 1973" wide,
// Jupiter at 09h22m50.63s +16°26'27", altitude 29.5°. The planet is 64" from the centre, so behind it.
e=one(south,'pairing','Moon occults Jupiter');
near(e.time,'2027-03-19T09:10Z',40,'occultation');
assert(e.detail.includes('29° up in the northeast'),e.detail);
// Every pairing is within its limit.
for(const p of [...year,...south].filter(e=>e.type==='pairing' && !e.title.includes('occults')))
    assert(parseFloat(p.title.match(/([\d.]+)°/)[1])<=(p.bodies[0]==='Moon'?2:1.5),p.title);

// A span with nothing in it, and no site.
assert.deepEqual(search(madrid,'2027-06-20T00:00Z',5),[]);
assert.deepEqual(events.year({site:null,from:at('2027-01-01T00:00Z'),days:366}),[]);
// The time of day asked at does not move an event which is still to come.
assert.deepEqual(search(madrid,'2027-05-12T07:37Z',2),search(madrid,'2027-05-12T00:00Z',2));

// Jupiter's moons against JPL Horizons, quantity 12 (visibility), 1 minute steps, read 2026-12-30.
// Transits: observer at the geocentre. Shadows: observer at the Sun, moved to Earth by the
// difference of the light times. Horizons flags a moon while any of it is on the disk, these
// are the times of its centre, so each end may differ by the few minutes a moon takes to cross
// the limb; the middle must agree.
function transit(site,from,to,moon,kind,start,end){
    const list=events.jupiter({site,from:at(from),to:at(to)});
    const found=list.filter(e=>e.moon===moon && e.kind===kind);
    assert.equal(found.length,1,`${moon} ${kind} ${from}`);
    const [{start:a,end:b}]=found,what=`${moon} ${kind}`;
    // null: that end is cut off at the site.
    if(start)near(a,start,6,what+' start');
    if(end)near(b,end,6,what+' end');
    if(start && end)near((a+b)/2,iso((at(start)+at(end))/2),2.5,what+' middle');
    return found[0];
}
const night=['2027-02-11T17:00Z','2027-02-12T06:00Z'];
transit(madrid,...night,'Io','transit','2027-02-11T19:54Z','2027-02-11T22:15Z');
transit(madrid,...night,'Io','shadow','2027-02-11T19:55Z','2027-02-11T22:16Z');
transit(madrid,'2027-02-13T17:00Z','2027-02-14T06:00Z','Europa','transit','2027-02-13T18:49Z','2027-02-13T21:45Z');
transit(madrid,'2027-02-13T17:00Z','2027-02-14T06:00Z','Europa','shadow','2027-02-13T18:57Z','2027-02-13T21:55Z');
// Away from opposition the shadow and the moon are an hour apart.
const april=['2027-04-12T18:00Z','2027-04-13T06:00Z'];
transit(madrid,...april,'Io','transit','2027-04-12T22:59Z','2027-04-13T01:20Z');
// Jupiter sinks below 10° in Madrid before this shadow leaves at 02:30.
const low=transit(madrid,...april,'Io','shadow','2027-04-13T00:08Z',null);
assert(low.end<at('2027-04-13T02:30Z'));
transit(madrid,'2027-04-17T18:00Z','2027-04-18T06:00Z','Ganymede','shadow','2027-04-17T20:45Z','2027-04-18T00:31Z');
// From Tokyo, Ganymede's transit is under way when Jupiter gets 10° up: only the end compares.
const ganymede=transit(tokyo,'2027-02-12T08:00Z','2027-02-12T20:00Z','Ganymede','transit',
    null,'2027-02-12T12:31Z');
assert(ganymede.start>at('2027-02-12T08:46Z'));
// Clipped to the interval asked for.
const clipped=events.jupiter({site:madrid,from:at('2027-02-11T20:30Z'),to:at('2027-02-11T21:00Z')});
assert(clipped.length===2 && clipped.every(e=>iso(e.start)==='2027-02-11T20:30:00.000Z' &&
    iso(e.end)==='2027-02-11T21:00:00.000Z'));
// Daylight, when Horizons has Io in transit from 14:20 to 16:41.
assert.deepEqual(events.jupiter({site:madrid,from:at('2027-02-13T12:00Z'),to:at('2027-02-13T16:00Z')}),[]);
assert.deepEqual(events.jupiter({site:null,from:at(night[0]),to:at(night[1])}),[]);
console.log('events ok');
