// SPDX-License-Identifier: GPL-3.0-only
// Moon and darkness calculations. No DOM and no storage.
'use strict';
function makeNight(rows,sizes,planner){
    const rad=Math.PI/180;
    const sin=x=>Math.sin(x*rad), cos=x=>Math.cos(x*rad);
    const clamp=x=>Math.max(-1,Math.min(1,x));

    // Truncated lunar series: about half a degree, for rise, set and glare.
    // RA and Dec are of date, about 0.4 degrees from the catalog's J2000 positions.
    function moon(time,site){
        if(!site)return null;
        const days=time/86400000-10957.5;
        const anomaly=134.963+13.064993*days;
        const node=93.272+13.229350*days;
        const elongation=297.850+12.190749*days;
        const sunAnomaly=357.529+0.98560028*days;
        const sunLon=280.459+0.98564736*days+1.915*sin(sunAnomaly)+0.020*sin(2*sunAnomaly);
        const lon=218.316+13.176396*days+6.289*sin(anomaly)+1.274*sin(2*elongation-anomaly)+
            0.658*sin(2*elongation)-0.186*sin(sunAnomaly);
        const lat=5.128*sin(node);
        const tilt=23.439;
        const ra=(Math.atan2(sin(lon)*cos(tilt)-Math.tan(lat*rad)*sin(tilt),cos(lon))/rad+360)%360;
        const dec=Math.asin(sin(lat)*cos(tilt)+cos(lat)*sin(tilt)*sin(lon))/rad;
        const geocentric=planner.horizontal(time,site)(null,[null,null,0,null,ra,dec]).alt;
        // Parallax: seen from the surface, the Moon sits up to 0.95 degrees lower.
        const alt=geocentric-0.951*cos(geocentric);
        const lit=(1-cos(lat)*cos(lon-sunLon))*50;
        return {alt,ra,dec,lit};
    }
    function separation(ra1,dec1,ra2,dec2){
        return Math.acos(clamp(sin(dec1)*sin(dec2)+cos(dec1)*cos(dec2)*cos(ra1-ra2)))/rad;
    }
    function darkness(time,site){
        const alt=planner.solarAltitude(time,site);
        return alt<=-18?'full':alt<=-12?'late':'none';
    }
    return {moon,separation,darkness};
}
if(typeof module!=='undefined')module.exports=makeNight;
