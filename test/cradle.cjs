// SPDX-License-Identifier: GPL-3.0-only
// Run after test/mount.cjs to verify the downloaded sample STLs as well.
const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const source=fs.readFileSync('docs/mount.js','utf8');
const make=vm.runInNewContext(source.slice(source.indexOf('function geometry('),source.indexOf('function draw('))+'\nbinary',{TextEncoder});
// Downloads stand on end and use the default FDM allowance.
const exported=p=>Buffer.from(make({fit:.3,...p},'print'));
function verify(data,tunnels){
    const count=data.readUInt32LE(80),points=new Set(),edges=new Set();
    assert.equal(84+50*count,data.length);
    let volume=0;
    for(let i=0;i<count;i++){
        const at=84+i*50;
        const vector=offset=>[0,4,8].map(j=>data.readFloatLE(at+offset+j));
        const a=vector(12),b=vector(24),c=vector(36);
        const u=b.map((n,k)=>n-a[k]),v=c.map((n,k)=>n-a[k]);
        const cross=u.map((_,k)=>u[(k+1)%3]*v[(k+2)%3]-v[(k+1)%3]*u[(k+2)%3]);
        const length=Math.hypot(...cross);
        assert(length>1e-6);
        vector(0).forEach((value,k)=>assert(Math.abs(value-cross[k]/length)<1e-5));
        volume+=cross.reduce((sum,n,k)=>sum+n*a[k],0)/6;
        for(const [p,q] of [[a,b],[b,c],[c,a]]){
            points.add(String(p));
            const edge=p+'|'+q;
            assert(!edges.has(edge));
            edges.add(edge);
        }
    }
    for(const edge of edges)assert(edges.has(edge.split('|').reverse().join('|')));
    assert(volume>0);
    assert.equal(points.size-edges.size/2+count,2-2*tunnels);
    return count;
}
const sample={d:150,w:43,l:73,sw:16,st:2,pad:1,g:.6,from:22};
for(const band of [false,true]){
    const data=Buffer.from(make({...sample,band}));
    const path='build-sim/mount-'+(band?'keeper':'strap')+'.stl';
    if(fs.existsSync(path))assert(exported({...sample,band}).equals(fs.readFileSync(path)),path);
    console.log(verify(data,band?3:2),'triangles',band?3:2,'tunnels');
}
for(const [w,l,d,sw,st,from] of [[43,73,80,10,1.5,23],[50,84,250,20,2,28],[47,81,120,16,2,20],[60,105,400,24,3,33],[33,51,60,8,.5,10],[85,130,1000,30,4,60]]){
    for(const band of [false,true])verify(Buffer.from(make({...sample,w,l,d,sw,st,from,band})),band?3:2);
}
console.log('14 closed meshes passed winding, normal, volume and tunnel checks');
const locked={...sample,locked:true,height:16,rim:4,foam:0,radius:4.8,land:12,drop:1.2};
// Inspect the exported faces. Both end planes must remain unobstructed,
// and only the four corner zones can reach above the flat bed.
for(const [w,l,d,sw,st,radius] of [[43,73,150,16,2,4.8],[50,84,250,20,2,7],[47,81,120,16,2,5.5],[60,105,400,24,3,8],[30,50,80,6,.5,4],[85,130,1000,30,4,10]]){
    const p={...locked,w,l,d,sw,st,radius,land:radius+6};
    const bytes=Buffer.from(make(p)),corners=new Set();
    if(w===43 && fs.existsSync('build-sim/mount-flex.stl'))assert(exported(p).equals(fs.readFileSync('build-sim/mount-flex.stl')));
    verify(bytes,2);
    const bed=st+4;
    for(let i=84;i<bytes.length;i+=50){
        const triangle=[12,24,36].map(offset=>[0,4,8].map(j=>bytes.readFloatLE(i+offset+j)));
        for(const [x,y,z] of triangle){
            assert(Math.abs(y)<=l/2-.8+.0001,'end clearance');
            if(z>bed+.0001){
                assert(Math.abs(y)>=l/2-radius-4-.0001,'side opening');
                assert(Math.abs(x)>w/2-radius,'center stays clear');
            }
            if(z>bed+p.height+p.foam+.0001)corners.add([Math.sign(x),Math.sign(y)].join());
        }
    }
    assert.equal(corners.size,4);
}
verify(Buffer.from(make({...locked,foam:.8})),2);
assert.throws(()=>make({...locked,rim:3.2}),/clear rim/);
assert.throws(()=>make({...locked,g:.8}),/side gap/);
assert.throws(()=>make({...locked,land:9}),/clear side/);
assert.throws(()=>make({...locked,w:30,radius:8}),/corner radius/);
console.log('Six flexible trays passed mesh, four-corner retention geometry and port clearance checks');

// Compare the printable contact surfaces for flat and curved cases.
// The grip rolls down but the strap channels and lower bed must not move.
for(const [radius,drop] of [[4,2],[4.8,1.2],[4.8,2.4],[6,3],[10,3]]){
    const p={...locked,radius,drop,land:16};
    const flat=Buffer.from(make({...p,drop:0})),curved=Buffer.from(make(p));
    if(drop===1.2 && fs.existsSync('build-sim/mount-flat.stl'))assert(exported({...p,drop:0}).equals(fs.readFileSync('build-sim/mount-flat.stl')));
    verify(curved,2);
    const bed=p.st+4,lip=bed+p.height+p.foam;
    const contacts=new Map(),tops=[];
    let lower=0;
    for(let i=84;i<flat.length;i+=50){
        for(const v of [12,24,36]){
            const read=(data,n)=>data.readFloatLE(i+v+n);
            const x=read(flat,0),y=read(flat,4),z=read(flat,8),h=read(curved,8);
            assert.equal(read(curved,0),x);
            assert.equal(read(curved,4),y);
            if(z<lip-.001)assert.equal(h,z);
            else if(z<lip+.001){
                assert(h<=lip+.001);
                if(h<lip-.05)lower++;
                contacts.set([x,y].join(),h);
            }else tops.push([x,y,h]);
        }
    }
    assert(lower>0);
    for(const [x,y,z] of tops){
        const bottom=contacts.get([x,y].join());
        if(bottom!==undefined)assert(z-bottom>=1.1999,'lip wall');
    }
}
assert.throws(()=>make({...locked,drop:2.5}),/corner drop/);
console.log('Flat and curved profiles, lip separation and unchanged lower beds passed');

// These are synthetic pocket sizes. They do not describe the Kode desk dock.
const estimate={width:19.7,length:7,depth:8.3,cable:5,left:21.5,bottom:29.9,side:1};
const estimatedTray=Buffer.from(make({...locked,dock:estimate}));
verify(estimatedTray,2);
if(fs.existsSync('build-sim/mount-estimate.stl'))
    assert(exported({...locked,dock:estimate}).equals(fs.readFileSync('build-sim/mount-estimate.stl')));
const dock={width:26,length:10,depth:4,cable:5,left:21.5,bottom:35,side:1};
for(const side of [-1,1]){
    for(const left of [20.4,21.5]){
        const bytes=Buffer.from(make({...locked,dock:{...dock,side,left}}));
        verify(bytes,2);
        if(side===1 && left===21.5 && fs.existsSync('build-sim/mount-dock.stl'))
            assert(exported({...locked,dock:{...dock,side,left}}).equals(fs.readFileSync('build-sim/mount-dock.stl')));
        const exits=new Set();
        for(let i=84;i<bytes.length;i+=50){
            const x=bytes.readFloatLE(i+12),y=bytes.readFloatLE(i+16),z=bytes.readFloatLE(i+20);
            if(bytes.readFloatLE(i+8)>.99 && Math.abs(x)>24 && Math.abs(y+1.5)<2.51 && Math.abs(z-6)<.001)exits.add(Math.sign(x));
        }
        assert.deepEqual([...exits],[side]);
    }
}
for(const bad of [{depth:0},{bottom:5},{left:7},{width:42},{cable:10},{length:NaN}]){
    assert.throws(()=>make({...locked,dock:{...dock,...bad}}));
}
console.log('Charging pockets passed both cable exits, mesh and collision checks');

const magnets={diameter:4,depth:3.6,spacing:14.2,left:21.5,bottom:29.9};
for(const m of [magnets,{...magnets,diameter:5.2,spacing:15.5,left:20.8,bottom:34.2},{...magnets,diameter:3.2,spacing:14,bottom:36.5}]){
    const data=Buffer.from(make({...locked,magnets:m}));
    verify(data,2);
    if(m===magnets && fs.existsSync('build-sim/mount-magnets.stl'))assert(exported({...locked,magnets:m}).equals(fs.readFileSync('build-sim/mount-magnets.stl')));
    const centers=[-1,1].map(s=>locked.w/2-m.left+s*m.spacing/2);
    const counts=[0,0];
    for(let i=84;i<data.length;i+=50){
        const x=data.readFloatLE(i+12),y=data.readFloatLE(i+16),z=data.readFloatLE(i+20);
        if(Math.abs(z-6)>.0001 || Math.abs(data.readFloatLE(i+8))>.0001)continue;
        for(const [index,cx] of centers.entries()){
            const radius=Math.hypot(x-cx,y-(m.bottom-locked.l/2));
            if(Math.abs(radius-m.diameter/2)<.0001)counts[index]++;
        }
    }
    assert(counts.every(n=>n>=36),'two circular bores');
}
for(const bad of [{spacing:4},{diameter:0},{bottom:10},{depth:7},{left:0}]){
    assert.throws(()=>make({...locked,magnets:{...magnets,...bad}}));
}
assert.throws(()=>make({...locked,magnets,dock}));
console.log('Magnet-only trays passed bore, manifold and clearance checks');

// Both non-flex trays use their own rim and keep the original tunnels.
for(const band of [false,true]){
    const p={...sample,band},floor=sample.st+4+(band?5.5:0);
    for(const variant of ['magnets','rear','left']){
        const back=variant==='magnets'?{magnets}:{dock:{...estimate,side:variant==='left'?-1:1}};
        const bytes=Buffer.from(make({...p,...back}));
        verify(bytes,band?3:2);
        const file='build-sim/mount-'+(band?'elastic':'open')+'-'+variant+'.stl';
        if(fs.existsSync(file))assert(exported({...p,...back}).equals(fs.readFileSync(file)),file);
        const sides=new Set(),bores=[0,0];
        for(let i=84;i<bytes.length;i+=50){
            const x=bytes.readFloatLE(i+12),y=bytes.readFloatLE(i+16),z=bytes.readFloatLE(i+20);
            if(Math.abs(z-floor)>.0001)continue;
            if(back.dock && bytes.readFloatLE(i+8)>.99 && Math.abs(x)>24 && Math.abs(y+6.6)<2.51)sides.add(Math.sign(x));
            if(back.magnets && Math.abs(bytes.readFloatLE(i+8))<.0001)
                for(const j of [0,1])if(Math.abs(Math.hypot(x-(j-.5)*magnets.spacing,y+6.6)-2)<.0001)bores[j]++;
        }
        if(back.dock)assert.deepEqual([...sides],[back.dock.side]);
        else assert(bores.every(n=>n>=36),'two bores above the tunnels');
    }
    assert.throws(()=>make({...p,dock:{...estimate,bottom:12}}),/tray sides/);
    assert.throws(()=>make({...p,magnets,dock}));
}
console.log('Open tray and elastic passed both cable exits, round magnet pockets and tunnel checks');

for(const [profile,p,end] of [['flex',locked,35.7],['open',sample,39.6],['elastic',{...sample,band:true},39.6]]){
    const floor=p.st+4+(p.band?5.5:0);
    for(const side of [2,-2])for(const [left,cable] of [[21.5,5],[19.1,9]]){
        const bytes=Buffer.from(make({...p,dock:{...estimate,side,left,cable}}));
        verify(bytes,p.band?3:2);
        const file='build-sim/mount-'+profile+(side>0?'-front':'-back')+'.stl';
        if(left===21.5 && fs.existsSync(file))assert(exported({...p,dock:{...estimate,side,left,cable}}).equals(fs.readFileSync(file)),file);
        const xs=[];
        for(let i=84;i<bytes.length;i+=50){
            if(bytes.readFloatLE(i+8)<.99)continue;
            for(let j=i+12;j<i+48;j+=12){
                const x=bytes.readFloatLE(j),y=bytes.readFloatLE(j+4),z=bytes.readFloatLE(j+8);
                if(Math.abs(Math.abs(y)-end)>.0001 || Math.abs(z-floor)>.0001)continue;
                assert.equal(Math.sign(y),Math.sign(side));
                xs.push(x);
            }
        }
        assert(Math.abs(Math.min(...xs)-(p.w/2-left-cable/2))<.0001);
        assert(Math.abs(Math.max(...xs)-(p.w/2-left+cable/2))<.0001);
    }
    for(const bad of [{side:3},{side:2,cable:18},{side:-2,width:7,left:6.5,cable:5}]){
        assert.throws(()=>make({...p,dock:{...estimate,...bad}}));
    }
}
console.log('Front and back slot widths and positions passed on all trays');
assert.throws(()=>make({...sample,band:true,dock:{...estimate,bottom:25.5}}),/elastic keeper/);
verify(Buffer.from(make({...sample,band:true,dock:{...estimate,bottom:25.5,side:2}})),3);

// Print files stand on the bed. The allowance widens pockets, never the tray.
const vertices=data=>Array.from({length:data.readUInt32LE(80)*3},(_,n)=>
    [0,4,8].map(j=>data.readFloatLE(84+Math.floor(n/3)*50+12+n%3*12+j)));
const span=(points,axis)=>Math.max(...points.map(v=>v[axis]))-Math.min(...points.map(v=>v[axis]));
for(const p of [locked,sample,{...sample,band:true}])for(const back of [{},{magnets},{dock:estimate}]){
    const q={...p,...back},flat=vertices(Buffer.from(make(q))),print=exported(q),up=vertices(print);
    verify(print,p.band?3:2);
    assert.equal(Math.min(...up.map(v=>v[2])),0);
    for(const [a,b] of [[0,0],[2,1]])assert(Math.abs(span(up,a)-span(flat,b))<.001,'same tray size');
    const test=vertices(Buffer.from(make({fit:.3,...q},'test')));
    assert.equal(Math.min(...test.map(v=>v[2])),0);
    assert(span(test,2)<15 && span(test,1)<=span(up,1)+.001,'small test piece');
    // Each separate piece reaches the bed.
    if(back.magnets || back.dock)assert(test.some(v=>v[0]>18.5 && v[2]===0),'pocket tile on the bed');
    else assert(span(test,0)<18.5);
}
const bore=fit=>{
    const c=[7.1,-6.6],rim=vertices(Buffer.from(make({...locked,magnets,fit}))).filter(v=>Math.abs(v[2]-6)<.0001 && Math.hypot(v[0]-c[0],v[1]-c[1])<2.6);
    return 2*Math.max(...rim.map(v=>v[0]-c[0]));
};
assert(Math.abs(bore(0)-4)<.001 && Math.abs(bore(.3)-4.3)<.001,'bore allowance');
assert.throws(()=>make({...locked,magnets,fit:2}),/extra room/);
console.log('Print orientation, pocket allowance and fit test pieces passed');
