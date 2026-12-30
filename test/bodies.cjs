// SPDX-License-Identifier: GPL-3.0-only
// Planets, the Moon and precession against values published by others, not by the library.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const Astronomy=require('../docs/astronomy.browser.min.js');
const makePlanner=require('../docs/planner.js');
const makeNight=require('../docs/night.js');
const makeBodies=require('../docs/bodies.js');

const data=readFileSync(path.join(__dirname,'../docs/catalog.js'),'utf8').trim();
const rows=JSON.parse(data.slice(data.indexOf('const catalog=')+'const catalog='.length,-1));
const planner=makePlanner(rows),bodies=makeBodies(rows,Astronomy),night=makeNight(rows,[],planner,bodies);
const id=name=>{const i=rows.findIndex(row=>row[0]===name);assert(i>=0,name);return i;};
const rad=Math.PI/180,at=iso=>Date.parse(iso),minute=60000;
const apart=(alt1,az1,alt2,az2)=>night.separation(az1,alt1,az2,alt2);
const near=(value,expected,tolerance,label)=>
    assert(Math.abs(value-expected)<=tolerance,label+': '+value+', published '+expected);

const madrid=[4042,-370],sydney=[-3387,15121];
// JPL Horizons API, https://ssd.jpl.nasa.gov/api/horizons.api , read 2026-12-30. Observer table,
// CENTER='coord@399', the site at height 0, QUANTITIES='1,4,9,10,13,23': astrometric ICRF RA and Dec,
// airless apparent azimuth and elevation, magnitude, percent lit, diameter in arcseconds, elongation.
const horizons=[
    [madrid,'2027-01-15T21:00Z',{
        Moon:[21.14550,13.74157,248.970603,42.788637,-10.181,49.74768,1897.409,89.5638],
        Mercury:[306.87553,-21.25282,271.362585,-35.421538,-1.052,96.01598,5.024712,9.1587],
        Venus:[247.47443,-18.59831,356.220405,-68.200188,-4.412,56.20198,21.77931,46.5129],
        Mars:[162.86299,11.37943,77.044545,2.142295,-0.530,95.38600,11.63292,135.1064],
        Jupiter:[147.46628,14.16905,84.567492,15.488008,-2.494,99.79051,44.16529,150.2401],
        Saturn:[8.93650,1.24587,248.329128,25.415412,0.770,99.74767,17.25369,73.6137],
        Uranus:[59.45512,20.33187,197.489841,69.229729,5.643,99.95852,3.744717,126.4430],
        Neptune:[1.97915,-0.63337,252.123581,19.120237,7.781,99.97724,2.257135,66.4690]}],
    [sydney,'2027-06-15T10:00Z',{
        Moon:[218.41164,-20.17861,46.298380,71.537930,-11.588,87.49009,1859.855,138.4812],
        Mercury:[95.57351,21.28520,278.680341,-26.755620,3.530,5.11748,11.66611,11.6507],
        Venus:[66.39167,20.88776,261.895034,-50.754688,-3.874,96.23482,10.13687,15.7171],
        Mars:[165.26853,7.32545,310.463554,34.759877,0.916,89.28061,6.468509,79.8926],
        Jupiter:[144.78715,15.01974,300.301669,15.297188,-1.858,99.35008,33.73660,58.3945],
        Saturn:[24.03148,7.48023,179.360896,-63.749252,0.652,99.78407,16.88278,58.7525],
        Uranus:[64.65209,21.28642,261.229431,-52.373956,5.808,99.99396,3.461407,17.2344],
        Neptune:[6.16057,1.14632,148.602430,-53.261188,7.783,99.97239,2.270739,77.6142]}]
];
let worst=0,worstAlt=0;
for(const [site,iso,table] of horizons)for(const [name,[ra,dec,az,alt,mag,lit,diameter,elongation]] of Object.entries(table)){
    const time=at(iso),i=id(name),moon=name==='Moon',label=name+' '+iso;
    const found=bodies.position(i,time,site),off=night.separation(found.ra,found.dec,ra,dec);
    worst=Math.max(worst,off);
    assert(off<0.02,label+' is '+off.toFixed(4)+'° off');
    const seen=planner.horizontal(time,site)(null,[null,null,0,null,found.ra,found.dec]);
    const miss=apart(seen.alt,seen.az/rad,alt,az);
    worstAlt=Math.max(worstAlt,miss);
    // Nutation is left out, and aberration is only partly in the J2000 values.
    assert(miss<0.03,label+' is '+miss.toFixed(4)+'° off in the sky');
    const info=bodies.info(i,time);
    // Models of the Moon's brightness differ most. info() is as from the Earth's centre.
    near(info.mag,mag,moon?0.4:0.15,label+' magnitude');
    near(info.lit,lit,moon?0.8:0.2,label+' lit');
    near(info.diameter,diameter,diameter*(moon?0.025:0.005),label+' diameter');
    near(info.elongation,elongation,moon?1.2:0.1,label+' elongation');
}

// Interpolation against asking the library at once, a fortnight at odd times.
for(const name of Object.keys(horizons[0][2]))for(let time=at('2027-03-01T00:17Z');time<at('2027-03-15T00:00Z');time+=97*minute){
    const exact=Astronomy.Equator(name,new Date(time),new Astronomy.Observer(40.42,-3.70,0),false,true);
    const found=bodies.position(id(name),time,madrid);
    assert(night.separation(found.ra,found.dec,exact.ra*15,exact.dec)<0.03,name+' '+new Date(time).toISOString());
}

// Rise, transit and set. Planets: Horizons as above with R_T_S_ONLY='TVH' and STEP_SIZE='1m'.
// The Moon: US Naval Observatory, https://aa.usno.navy.mil/api/rstt/oneday , read 2026-12-30,
// its set in Madrid from Horizons as it falls on the next day. null: not given for the window.
const events=[
    [madrid,'2027-01-15T12:00Z',{
        Mercury:{transit:'15T13:03',set:'15T17:50',rise:'16T08:18'},
        Venus:{set:'15T14:03',rise:'16T04:10',transit:'16T09:07'},
        Mars:{rise:'15T20:46',transit:'16T03:27',set:'16T10:08'},
        Jupiter:{rise:'15T19:34',transit:'16T02:25',set:'16T09:17'},
        Saturn:{transit:'15T17:13',set:'15T23:19',rise:'16T11:02'},
        Uranus:{rise:'15T13:18',transit:'15T20:34',set:'16T03:50'},
        Neptune:{transit:'15T16:45',set:'15T22:45',rise:'16T10:41'}}],
    [madrid,'2027-01-15T10:00Z',{Moon:{rise:'15T11:02',transit:'15T17:57',set:'16T01:04'}}],
    [sydney,'2027-06-15T03:00Z',{Moon:{rise:'15T03:49',transit:'15T10:58',set:'15T18:14'}}],
    [sydney,'2027-06-15T04:00Z',{
        Mercury:{set:'15T07:49',rise:'15T21:40',transit:'16T02:42'},
        Venus:{set:'15T05:52',rise:'15T19:46',transit:'16T00:50'},
        Mars:{transit:'15T07:25',set:'15T13:07',rise:'16T01:39'},
        Jupiter:{transit:'15T06:03',set:'15T11:24',rise:'16T00:39'},
        Saturn:{rise:'15T16:16',transit:'15T21:58',set:'16T03:39'},
        Uranus:{set:'15T05:45',rise:'15T19:38',transit:'16T00:40'},
        Neptune:{rise:'15T14:48',transit:'15T20:46',set:'16T02:44'}}]
];
let late=0;
for(const [site,from,table] of events)for(const [name,expected] of Object.entries(table)){
    const found=night.passage(id(name),{site,from:at(from),to:at(from)+23.9*3600000});
    for(const [event,clock] of Object.entries(expected)){
        const off=(found[event]-at('2027-'+from.slice(5,7)+'-'+clock+'Z'))/minute;
        late=Math.max(late,Math.abs(off));
        assert(Math.abs(off)<=3,`${name} ${event} from ${from} is off by ${off.toFixed(1)} minutes`);
    }
}

// Precession. US Naval Observatory, https://aa.usno.navy.mil/api/celnav , read 2026-12-30:
// hc, the computed altitude, and zn, the azimuth, of the navigational stars.
const stars=[
    [madrid,'2027-01-15T21:00Z',{Polaris:[41.002035,359.729426],Sirius:[24.124992,142.779454],
        Regulus:[10.601126,83.419187],Capella:[78.826756,55.499118],Kochab:[25.576021,7.046143],
        Diphda:[12.445034,233.127235],Alphard:[4.87542,105.891242]}],
    [sydney,'2027-06-15T10:00Z',{Canopus:[16.463439,216.793269],Acrux:[58.622743,195.180843],
        Spica:[67.269478,352.338303],Antares:[52.293627,90.583978],Miaplacidus:[39.651663,204.206677],
        Arcturus:[36.311601,11.232255],Regulus:[22.556923,303.108183]}]
];
let starOff=0,unprecessed=0;
for(const [site,iso,table] of stars)for(const [name,[alt,az]] of Object.entries(table)){
    const time=at(iso),seen=planner.horizontal(time,site)(id(name));
    const miss=apart(seen.alt,seen.az/rad,alt,az);
    starOff=Math.max(starOff,miss);
    assert(miss<0.03,name+' is '+miss.toFixed(4)+'° off');
    // The same formula without precession, to show what it is worth.
    const [,,,,ra,dec]=rows[id(name)],lat=site[0]/100*rad;
    const h=(280.46061837+360.98564736629*(time/86400000-10957.5)+site[1]/100-ra)*rad,d=dec*rad;
    const old=Math.asin(Math.sin(lat)*Math.sin(d)+Math.cos(lat)*Math.cos(d)*Math.cos(h))/rad;
    const oldAz=Math.atan2(-Math.cos(d)*Math.sin(h),Math.cos(lat)*Math.sin(d)-Math.sin(lat)*Math.cos(d)*Math.cos(h))/rad;
    unprecessed=Math.max(unprecessed,apart(old,oldAz,alt,az));
}
assert(unprecessed>0.3,'Without precession the worst star was only '+unprecessed+'° off');

// Only the Moon and planets, and only with a site, have positions.
assert.equal(bodies.position(id('Vega'),0,madrid),null);
assert.equal(bodies.position(id('Mars'),0,null),null);
assert.equal(bodies.info(id('Vega'),0),null);
assert.equal(bodies.moon,id('Moon'));
console.log(`bodies ok: position ${worst.toFixed(4)}°, in the sky ${worstAlt.toFixed(4)}°, events ${late.toFixed(1)} min, `+
    `stars ${starOff.toFixed(4)}° (${unprecessed.toFixed(2)}° without precession)`);
