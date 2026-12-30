// SPDX-License-Identifier: GPL-3.0-only
// Moon and planet positions and appearance from Astronomy Engine. No DOM and no storage.
'use strict';
function makeBodies(rows,Astronomy){
    const rad=Math.PI/180;
    // Equatorial radii in km (IAU Working Group on Cartographic Coordinates, 2015).
    const radius={Moon:1737.4,Mercury:2440.53,Venus:6051.8,Mars:3396.19,Jupiter:71492,Saturn:60268,
        Uranus:25559,Neptune:24764};
    const au=149597870.7;
    // The library is slow enough to matter, so it is asked on a time grid and interpolated.
    // Against asking it each time: under 0.01 degrees for the Moon and 0.03 for planets.
    const hour=3600000, day=24*hour;
    // One series per body and site, keyed by numbers: string keys cost more than the arithmetic.
    const series=new Map();
    let held=0;
    // Four numbers for every grid point.
    function between(key,time,step,exact){
        let values=series.get(key);
        if(!values)series.set(key,values=new Map());
        const i=Math.floor(time/step),part=time/step-i;
        const at=n=>{
            let value=values.get(n);
            if(!value){
                if(++held>20000){series.forEach(v=>v.clear());held=1;}
                values.set(n,value=exact(new Date(n*step)));
            }
            return value;
        };
        const a=at(i);
        if(!part)return a;
        const b=at(i+1);
        return [a[0]+(b[0]-a[0])*part, a[1]+(b[1]-a[1])*part, a[2]+(b[2]-a[2])*part, a[3]+(b[3]-a[3])*part];
    }
    const body=id=>rows[id]?.[2]===1 && radius[rows[id][0]]?rows[id][0]:null;

    const unit=(x,y,z)=>({ra:(Math.atan2(y,x)/rad+360)%360,dec:Math.atan2(z,Math.hypot(x,y))/rad});
    // Topocentric J2000 position in degrees, as seen from site [lat*100,lon*100].
    function position(id,time,site){
        const name=body(id);
        if(!name || !site)return null;
        const observer=()=>new Astronomy.Observer(site[0]/100,site[1]/100,0);
        // The Moon is near enough to move as the observer turns with the Earth: interpolate it
        // from the Earth's centre, which changes smoothly, and take the observer off each time.
        if(name==='Moon'){
            const [x,y,z]=between(id,time,3*hour,date=>{
                const v=Astronomy.GeoMoon(date);
                return [v.x,v.y,v.z,0];
            });
            const from=Astronomy.ObserverVector(new Date(time),observer(),false);
            return unit(x-from.x,y-from.y,z-from.z);
        }
        // Planets hardly shift with the observer's turning: a day apart is enough.
        const [x,y,z]=between(((site[0]+9000)*36001+site[1]+18000)*16384+id,time,day,date=>{
            const {ra,dec}=Astronomy.Equator(name,date,observer(),false,true);
            const cd=Math.cos(dec*rad);
            return [cd*Math.cos(ra*15*rad),cd*Math.sin(ra*15*rad),Math.sin(dec*rad),0];
        });
        return unit(x,y,z);
    }
    // Magnitude (Saturn with its rings), apparent equatorial diameter in arcseconds,
    // percent of the disk lit and degrees from the Sun, as seen from the Earth's centre.
    function info(id,time){
        const name=body(id);
        if(!name)return null;
        const [mag,diameter,lit,elongation]=between(-1-id,time,name==='Moon'?6*hour:day,date=>{
            const seen=Astronomy.Illumination(name,date);
            // gc runs from the Earth to the body, hc from the Sun: gc - hc points at the Sun.
            const {gc,hc}=seen, sx=gc.x-hc.x, sy=gc.y-hc.y, sz=gc.z-hc.z;
            const angle=Math.acos((gc.x*sx+gc.y*sy+gc.z*sz)/Math.hypot(gc.x,gc.y,gc.z)/Math.hypot(sx,sy,sz))/rad;
            return [seen.mag,2*Math.asin(radius[name]/(seen.geo_dist*au))/rad*3600,seen.phase_fraction*100,angle];
        });
        return {mag,diameter,lit,elongation};
    }
    const moon=rows.findIndex((row,id)=>body(id)==='Moon');
    return {position,info,moon};
}
if(typeof module!=='undefined')module.exports=makeBodies;
