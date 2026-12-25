// SPDX-License-Identifier: GPL-3.0-only
// Based on Sky Dot’s standalone saddle generator. All dimensions are in mm.
(()=>{
'use strict';
const $=id=>document.getElementById('mount-'+id);
let printed=false;
// Share only measured parameters and printable geometry with the optional viewer.
function preview(p,cradle){
    const detail=p?{p,cradle,cornerDrop,triangles:cradle?faces(p):null}:null;
    $('viewer').assembly=detail;
    $('viewer').dispatchEvent(new Event('assemblychange'));
}
const fmt=n=>Number(n.toFixed(1));
function settings(){
    const d=Number($('tube').value)/($('mode').value==='c'?Math.PI:1);
    const [w,l,sw,st,g,pad,controls,glass]=['w','l','sw','st','g','pad','controls','glass'].map(k=>Number($(k).value));
    const from=(controls+glass)/2;
    const locked=$('locked').checked,band=$('band').checked;
    const [height,rim,foam,radius,land,drop]=['height','rim','foam','radius','land','drop'].map(k=>Number($(k).value));
    const dock=printed && $('rear').checked ? values('pocket'):null;
    const magnets=printed && $('magnets').checked ? values('discs'):null;
    function values(id){
        const fields=[...$(id).querySelectorAll('input[type=number]'),$('left'),$('bottom')];
        return Object.fromEntries(fields.map(field=>[field.name,field.valueAsNumber]));
    }
    const fit=dock || magnets?Number($('fit').value):0;
    if(dock)dock.side=Number($('cableExit').querySelector('[name=cableSide]:checked').value);
    return {d,w,l,sw,st,g,pad,from,band,controls,glass,locked,height,rim,foam,radius,land,drop,dock,magnets,fit,material:material()};
}
// Rigid prints can locate the case but must not be bent over it.
const materials={
    tpu:{fit:.3,flexible:true,note:'Print in TPU, standing on end as exported. Add supports under the two upper grips and keep them out of the strap tunnels.'},
    petg:{fit:.3,note:'Print in PETG or ASA, standing on end as exported. Avoid PLA. It softens in a hot car.'},
    flexresin:{fit:.15,flexible:true,note:'Use a flexible resin. Tilt the part if it pulls off the plate and keep supports off the grip lips. Wash and cure it fully before fitting.'},
    toughresin:{fit:.15,note:'Use a tough resin, not a standard brittle one. Keep supports off the bed that holds the Dot. Wash and cure it fully before fitting.'}
};
function material(){return $('material').querySelector(':checked').value;}
function geometry({d,w,l,sw,st,g,pad,from,band,locked,height,rim,foam,radius,land,drop,dock,magnets,fit=0}){
    if((dock || magnets) && !(fit>=0 && fit<=1))throw Error('Use 0 to 1 mm of extra room in the pockets.');
    if(locked && (drop<0 || drop>Math.min(radius*.5,height*.2)))throw Error('Check corner drop. It must fit within half the radius and one fifth of the shell height.');
    const wall=locked?2.8:2.5;
    const rise=locked?height+foam:6,lip=2,margin=g+.5;
    const x0=w/2+g,y0=l/2+g,edge=x0+wall,r=d/2+pad;
    const end=locked?l/2-.8:y0+2.5,grip=radius+4;
    const off=y0*.54,half=sw/2+1,mid=from-l/2,opening=x0-6;
    if(d<2.5*edge) throw Error('This tube is too narrow for the cradle width.');
    if(half+3>=Math.min(off,(locked?end:y0)-off)) throw Error('Use narrower webbing to leave material beside each tunnel.');
    if(band && (from<8 || from>l-8)) throw Error('Move the keeper center at least 8 mm from either end.');
    if(locked){
        if(g>.7)throw Error('Use a side gap of 0.7 mm or less to keep the grips on the rim.');
        if(rim<lip+margin+.2-1e-6)throw Error('A grip could touch the glass or a control. Allow at least '+(lip+margin+.2).toFixed(1)+' mm of clear rim.');
        if(radius>w/4 || grip>=l/3)throw Error('Check the corner radius against the case width and length.');
        if(grip+.5>land)throw Error('The corner grips need '+(grip+.5).toFixed(1)+' mm of clear side at each end. Check the speaker and slots before printing.');
    }
    // Seat a removable charging head above the intact strap tunnels.
    // C is measured looking at the rear. The mesh looks down on the screen.
    // A cable must clear the side walls of the open tray as well as the flex grips.
    const clearY=locked?Math.min(off-5.5,l/2-grip-2):.4*y0;
    let pocket=null;
    if(dock){
        const {depth,cable,left,bottom,side}=dock,width=dock.width+fit,length=dock.length+fit;
        if(![width,length,depth,cable,left,bottom].every(v=>Number.isFinite(v) && v>0) ||
            ![-2,-1,1,2].includes(side))throw Error('Enter all six measurements for the rear connector.');
        const x=w/2-left,y=bottom-l/2;
        const along=Math.abs(side)===2;
        if(depth<1 || depth>12 || width<4 || length<4 || cable<1 || cable>(along?width:length)-2)
            throw Error('Use a 1–12 mm recess, a pocket at least 4 × 4 mm and an exit at least 1 mm narrower on each side.');
        if(Math.abs(x)+width/2>w/2-3)throw Error('Leave 3 mm of bed on each side of the connector.');
        if(Math.abs(y)+length/2>clearY)
            throw Error('Move the connector closer to the center to clear the tray sides.');
        if(band && !along && Math.abs(y-mid)<cable/2+2)
            throw Error('This cable exit overlaps the elastic keeper. Choose the front or back exit.');
        const endClearance=locked?Math.min(w/2-radius,foam?w/2-8.5:Infinity):opening-1;
        if(along && Math.abs(x)+cable/2>endClearance)
            throw Error('Move the pocket toward the center or narrow the cable slot to clear the corners and pads.');
        const exit={1:'right','-1':'left',2:'front (expansion end)','-2':'back (USB-C end)'}[side];
        pocket={x,y,width,length,depth,cable,side,along,exit};
    }
    let wells=null;
    if(magnets){
        const {spacing,left,bottom}=magnets,diameter=magnets.diameter+fit,depth=magnets.depth+fit;
        if(dock || ![diameter,depth,spacing,left,bottom].every(Number.isFinite) ||
            magnets.diameter<2 || magnets.diameter>8 || magnets.depth<1 || magnets.depth>6 || spacing-diameter<2)
            throw Error('Check the magnet dimensions. Leave at least 2 mm between the two pockets.');
        const x=w/2-left,y=bottom-l/2,radius=diameter/2;
        if(Math.abs(x)+(spacing+diameter)/2>w/2-3 || Math.abs(y)+radius>clearY)
            throw Error('The magnet pockets must clear the grips, pads and tray edges.');
        wells={centers:[x-spacing/2,x+spacing/2],y,radius,depth};
    }
    const top=st+4+(band?5.5:0)+(pocket?.depth || wells?.depth || 0);
    return {x0,y0,edge,end,r,off,half,mid,opening,top,wall,rise,lip,margin,grip,pocket,wells,
        front:end,depth:top+rise+(locked?5.4:3)+r-Math.sqrt(r*r-edge*edge)};
}
// Measured from the flat face to the midpoint of the corner in plan.
// Each plane of constant x+y cuts a diagonal across the rounded shoulder.
// Keep the middle of the face flat, then blend down to the corner.
function cornerDrop(x,y,w,l,radius,drop){
    const fromCorner=w/2-Math.abs(x)+l/2-Math.abs(y);
    const diagonal=(2-Math.SQRT2)*radius;
    const run=radius+3;
    const t=Math.max(0,Math.min(1,(run-fromCorner)/(run-diagonal)));
    return drop*t*t*(1.55-.55*t);
}
// Triangulate only exposed faces. Adjacent grid cells share corner vertices.
function surface(cells,point){
    const triangles=[];
    for(const key of cells){
        const cell=key.split(',').map(Number);
        for(let axis=0;axis<3;axis++) for(let sign of [-1,1]){
            const next=cell.slice();next[axis]+=sign;
            if(cells.has(next.join())) continue;
            const q=[[0,0],[1,0],[1,1],[0,1]].map(([a,b])=>{
                const v=cell.slice();
                v[axis]+=sign>0?1:0;v[(axis+1)%3]+=a;v[(axis+2)%3]+=b;
                return point(v);
            });
            if(sign<0)q.reverse();
            triangles.push([q[0],q[1],q[2]],[q[0],q[2],q[3]]);
        }
    }
    return triangles;
}
function pocketRows({pocket:slot,wells},xs,ys,gridX){
    if(slot || wells){
        // Insert exact wall stations without creating slivers next to existing rows.
        const insert=(values,v)=>{
            const i=values.findIndex(a=>Math.abs(a-v)<.001);
            if(i<0)values.push(v);else values[i]=v;
        };
        if(wells){
            // A regular grid at each bore keeps the projected rim symmetric.
            for(let i=-6;i<=6;i++){
                const v=i*wells.radius/6;
                for(const center of wells.centers)insert(xs,gridX(center+v));
                insert(ys,wells.y+v);
            }
        }else for(const sign of [-1,1]){
            insert(xs,gridX(slot.x+sign*slot.width/2));
            insert(ys,slot.y+sign*slot.length/2);
            if(slot.along)insert(xs,gridX(slot.x+sign*slot.cable/2));
            else insert(ys,slot.y+sign*slot.cable/2);
        }
    }
}
function insidePocket({pocket:slot,wells},x,y){
    if(wells)return Math.abs(y-wells.y)<wells.radius &&
        wells.centers.some(center=>Math.abs(x-center)<wells.radius);
    const dx=x-slot.x,dy=Math.abs(y-slot.y);
    return (Math.abs(dx)<slot.width/2 && dy<slot.length/2) ||
        (slot.along ? (y-slot.y)*slot.side>0 && Math.abs(dx)<slot.cable/2 :
            dx*slot.side>0 && dy<slot.cable/2);
}
// Project only the bed and bore floor. The tunnels below stay unchanged.
function pocketPoint(wells,x,y,z){
    if(wells && Math.abs(y-wells.y)<=wells.radius+.00001){
        for(const center of wells.centers){
            const dx=x-center,dy=y-wells.y,rr=2*wells.radius**2;
            if(Math.abs(dx)<=wells.radius+.00001)return [
                center+dx*Math.sqrt(1-dy*dy/rr),wells.y+dy*Math.sqrt(1-dx*dx/rr),z
            ].map(Math.fround);
        }
    }
    return [x,y,z].map(Math.fround);
}
// A single flexible saddle. At each end the inner surface follows the
// measured corner arc. Its return resists lengthwise motion without a bar.
// All rows stop 0.8 mm short of the end planes, even below the device.
function bumperFaces(p,c,part){
    const {edge,off,half,end,wall,top,rise,lip,grip,r}=c;
    const {radius,g,w,l}=p;
    const tangent=l/2-radius,start=l/2-grip;
    const stations=[off-half,off+half,start,start+.35,start+1,start+2,start+3,tangent];
    for(let i=1;i<=12;i++)stations.push(tangent+(radius-.8)*i/12);
    const core=Math.ceil(w/2),inside=core+4,outer=inside+6;
    const {pocket:slot,wells}=c;
    const xs=Array.from({length:2*outer+1},(_,i)=>i-outer);
    const ys=stations.flatMap(v=>[-v,v]);
    pocketRows(c,xs,ys,x=>x*core/(w/2-lip));
    ys.push(...tileRows(c,part));
    xs.sort((a,b)=>a-b);
    const y=[...new Set(ys.map(v=>+v.toFixed(5)))].sort((a,b)=>a-b);
    const z=[0,0,p.st+1,top,top+rise*.28,top+rise*.65,top+rise,top+rise+2.4];
    const cut=slot || wells;
    if(cut)z.splice(3,0,top-cut.depth);
    const deck=cut?4:3;
    const cells=new Set();
    for(let i=0;i<xs.length-1;i++)for(let j=0;j<y.length-1;j++){
        const mx=(xs[i]+xs[i+1])/2,my=(y[j]+y[j+1])/2;
        const a=Math.abs(mx),b=Math.abs(my);
        for(let k=0;k<z.length-1;k++){
            if(k===1 && Math.abs(b-off)<half)continue;
            if(k===3 && cut && insidePocket(c,mx*(w/2-lip)/core,my))continue;
            if(k>=deck && (b<start || a<(k===deck+3?core:inside)))continue;
            if(outsidePart(p,c,part,mx*(w/2-lip)/core,my,z[k]))continue;
            cells.add([i,j,k].join());
        }
    }
    return surface(cells,([i,j,k])=>{
        const a=Math.abs(xs[i]),b=Math.abs(y[j]);
        const t=Math.max(0,b-tangent),arc=radius+g;
        const inner=w/2-radius+Math.sqrt(arc*arc-t*t);
        // Roll the grip away from the face near the LED and lanyard.
        const reach=(lip+g)*(1-.8*(t/(radius-.8))**2);
        const outerFraction=Math.max(0,(a-inside)/6);
        const s=Math.min(1,Math.max(0,(b-start)/2));
        let u=a<=core?(inner-reach)*a/core:
            a<inside?inner-reach*(inside-a)/4:inner+wall*outerFraction;
        // Keep the channel straight where the grip grid curves inward.
        if(slot?.along && a<=core && b>tangent){
            const limit=Math.abs(slot.x)+slot.cable/2,flat=w/2-lip;
            const x=flat*a/core;
            u=x<=limit?x:limit+(x-limit)*(inner-reach-limit)/(flat-limit);
        }
        let h=k?z[k]:-3-r+Math.sqrt(r*r-u*u);
        if(k===1 || k===2)h+=(k===1?-1:1)*.65*outerFraction**2;
        if(k===deck)h-=.55*outerFraction**3;
        if(k>deck){
            // The underside has to clear the highest point reached if
            // the case shifts. Keep the top skin above that same surface
            // even for the maximum corner drop and largest edge bevel.
            const trim=1-Math.sqrt(1-(1-s)**2);
            if(k>=deck+3){
                const x=Math.min(inner-g,u),inset=g+.35;
                const relief=cornerDrop(x-inset,b-inset,w,l,radius,p.drop);
                h-=relief;
                if(k===deck+4){
                    const bevel=.85*outerFraction**4+.55*Math.max(0,(inside-a)/4)**4+.6*trim;
                    const roll=cornerDrop(x,b,w,l,radius,p.drop)-relief;
                    h-=Math.min(1.2,bevel+roll*.48);
                    u-=.45*outerFraction**3;
                }
            }
            if(a<=inside)u+=trim*reach*.48*(inside-a)/4;
        }
        const x=Math.sign(xs[i])*u;
        return pocketPoint(k>=3?wells:null,x,y[j],h);
    });
}
// A quick test print keeps one real corner, or a tile around the pocket.
function tileRows({pocket:slot,wells},part){
    if(part!=='pocket')return [];
    const half=(slot?slot.length/2:wells.radius)+2,y=(slot || wells).y;
    return [y-half,y+half];
}
function outsidePart(p,{off,half,pocket:slot,wells,top},part,x,y,z){
    if(!part)return false;
    if(part==='corner')return x<p.w/2-14 || y>-(p.locked?Math.min(off+half,p.l/2-p.radius-4):off+half);
    const floor=top-(slot || wells).depth,[tileLow,tileHigh]=tileRows({pocket:slot,wells},part);
    const reach=slot?slot.width/2:wells.centers[1]+wells.radius-(wells.centers[0]+wells.centers[1])/2;
    const center=slot?slot.x:(wells.centers[0]+wells.centers[1])/2;
    // Include the solid layer below the pocket and nothing above the bed.
    return z===null || z<p.st+.99 || z>floor+.01 || y<tileLow || y>tileHigh || Math.abs(x-center)>reach+3;
}
function faces(p,part){
    const c=geometry(p);
    if(p.locked)return bumperFaces(p,c,part);
    const {x0,y0,end,r,off,half,mid,opening,top,wall}=c;
    const sorted=a=>Array.from(new Set(a.map(t=>+t.toFixed(5)))).sort((a,b)=>a-b);
    const corners=[-1,1].flatMap(sign=>
        Array.from({length:7},(_,i)=>sign*(x0+2.5*Math.sin(i*Math.PI/12))));
    const xs=[...corners,...Array.from({length:33},(_,i)=>opening*(i-16)/16)];
    const ramp=[-1,1].flatMap(sign=>[.4,.44,.49,.55,.62,.68].map(f=>sign*f*y0));
    const ys=[-end,end,-y0,y0,...ramp,off-half,off+half,-off-half,-off+half,...(p.band?[mid-3,mid+3]:[])];
    const cut=c.pocket || c.wells;
    pocketRows(c,xs,ys,x=>x);
    ys.push(...tileRows(c,part));
    const x=sorted(xs),y=sorted(ys);
    const z=[null,0,p.st+1,...(p.band?[p.st+4,p.st+7]:[])];
    const floor=z.length;
    if(cut)z.push(top-cut.depth);
    z.push(top,top+6);
    const cells=new Set();
    for(let i=0;i<x.length-1;i++) for(let j=0;j<y.length-1;j++){
        const u=Math.abs((x[i]+x[i+1])/2),t=(y[j]+y[j+1])/2,v=Math.abs(t);
        for(let k=0;k<z.length-1;k++){
            if(k===1 && Math.abs(v-off)<half) continue;
            if(p.band && k===3 && Math.abs(t-mid)<3) continue;
            if(cut && k===floor && insidePocket(c,(x[i]+x[i+1])/2,t))continue;
            if(outsidePart(p,c,part,(x[i]+x[i+1])/2,t,z[k]))continue;
            if(k===z.length-2 && !((u>x0 && v>.4*y0+1e-5)||(v>y0 && u>opening)))continue;
            cells.add([i,j,k].join());
        }
    }
    function point([i,j,k]){
        const u=x[i], v=y[j], outside=Math.max(0,Math.abs(u)-x0);
        let height=k?z[k]:-3-r+Math.sqrt(r*r-u*u);
        // Flare the tunnel mouths on both sides for easier threading.
        // Leave the internal strap clearance and the keeper tunnel unchanged.
        if(k===1 || k===2)height+=(k===1?-1:1)*.8*(outside/wall)**2;
        if(k===z.length-1){
            // Low, swept ends at both finger openings. Round the outside rim.
            const t=Math.max(0,Math.min(1,(Math.abs(v)/y0-.4)/.28));
            const bevel=Math.max(0,outside-1.6,Math.abs(v)-y0-1.6);
            height-=4.2*(1-t*t*(3-2*t))+bevel;
        }
        const round=Math.sqrt(Math.max(0,2.1**2-Math.max(0,outside-.4)**2));
        const along=Math.abs(v)>y0?Math.sign(v)*(y0+.4+round):v;
        return pocketPoint(k>=floor?c.wells:null,u,along,height);
    }
    return surface(cells,point);
}
// Stand the part on its USB-C end. Tunnel roofs become short and the
// grips bend along the layers.
function upright(triangles,offset=0){
    let low=Infinity,left=Infinity;
    for(const t of triangles)for(const [x,y] of t){low=Math.min(low,y);left=Math.min(left,x);}
    return triangles.map(t=>t.map(([x,y,z])=>[x-left+offset,-z,y-low].map(Math.fround)));
}
function binary(p,layout){
    let tris;
    if(layout==='test'){
        tris=upright(faces(p,'corner'));
        if(p.dock || p.magnets){
            const width=Math.max(...tris.flat().map(v=>v[0]));
            tris=tris.concat(upright(faces(p,'pocket'),width+8));
        }
    }else tris=layout==='print'?upright(faces(p)):faces(p);
    const buf=new ArrayBuffer(84+50*tris.length),v=new DataView(buf);
    new Uint8Array(buf).set(new TextEncoder().encode('Sky Dot cradle, prototype in mm'));
    v.setUint32(80,tris.length,true);
    let at=84;
    for(const [a,b,c] of tris){
        const u=b.map((x,i)=>x-a[i]),w=c.map((x,i)=>x-a[i]);
        const n=[0,1,2].map(i=>u[(i+1)%3]*w[(i+2)%3]-w[(i+1)%3]*u[(i+2)%3]);
        const len=Math.hypot(...n);
        if(len<1e-6)throw Error('Degenerate face. Check dimensions.');
        for(const x of [...n.map(k=>k/len),...a,...b,...c]){v.setFloat32(at,x,true);at+=4;}
        at+=2;
    }
    return buf;
}
function draw(p,c){
    const locked=c && p.locked;
    const w=c?p.w:43,l=c?p.l:73,scale=Math.min(210/l,148/w,locked?Math.min(96/(c.edge+5),116/c.front):Infinity),W=w*scale,L=l*scale;
    const cx=208,cy=176,X=cx-W/2,Y=cy-L/2,offset=c?c.off*scale:L*.27;
    const sw=scale*(c?p.sw:16),r=Math.max(83,Math.min(185,p.d*scale/2));
    const ink='var(--main)',red='var(--strap)',lines='var(--edge)';
    let svg='';
    function rect(x,y,width,height,fill,stroke='none',rx=0){
        svg+='<rect x="'+x+'" y="'+y+'" width="'+width+'" height="'+height+'" fill="'+fill+'" stroke="'+stroke+'" rx="'+rx+'"/>';
    }
    function path(d,color=ink,thick=1,fill='none'){
        svg+='<path d="'+d+'" stroke="'+color+'" stroke-width="'+thick+'" fill="'+fill+'" stroke-linejoin="round"/>';
    }
    function label(x,y,t,col=ink,size=16){
        svg+='<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+col+'">'+t+'</text>';
    }
    rect(0,0,520,350,'var(--paper)');
    rect(cx-r,0,2*r,350,'var(--tube)');
    for(let side of [-1,1]){
        for(let i of [0,5,14]) path('M'+(cx+side*(r-i))+' 0v350','var(--line)');
    }
    for(let y of [cy-offset,cy+offset]){
        rect(cx-r,y-sw/2,r*2,sw,'var(--strap)','var(--strap)');
        for(let x=cx-r+6;x<cx+r-3;x+=5)path('M'+x+' '+(y-sw/2+3)+'v'+(sw-6),'var(--weave)',1.3);
    }
    if(c){
        const E=c.edge*scale,H=c.end*scale;
        rect(cx-E,cy-c.front*scale,2*E,H+c.front*scale,'var(--tray)',ink,locked?(p.radius+2)*scale:2);
        if(!locked)for(let a of [-1,1]) for(let b of [-1,1])
            path('M'+(cx+a*(E-20))+' '+(cy+b*(H-4))+'H'+(cx+a*(E-4))+'V'+(cy+b*(H*.42)),ink,5);
    }
    rect(X,Y,W,L,'var(--shell)','var(--edge)',locked?p.radius*scale:W*.17);
    const bandY=Y+L-p.from*scale;
    const seam=(c&&p.band)?Y+L-p.controls*scale:Y+L*.68;
    const scrH=(c&&p.band)?L-(p.glass+3)*scale:L*.60;
    const margin=locked?p.rim*scale:W*.067;
    rect(X+margin,Y+3*scale,W-2*margin,scrH,'var(--display)',lines,W*.14);
    const sx=cx,sy=Y+3*scale+scrH/2;
    if(scrH>32){
        path('M'+(sx-10)+' '+sy+'h20M'+sx+' '+(sy-10)+'v20',red,1.3);
        for(let [a,b] of [[.28,-.27],[.18,.25],[-.26,-.1],[-.19,.31],[.03,-.33]]){
            svg+='<circle cx="'+(cx+W*a)+'" cy="'+(sy+scrH*b)+'" r="1.8" fill="var(--star)"/>';
        }
    }
    const by=(seam+Y+L)/2;
    const k=Math.min(W*.125,(Y+L-seam)*.28);
    path('M'+(cx-W*.21-k)+' '+by+'h'+(2*k)+'M'+(cx-W*.21)+' '+(by-k)+'v'+(2*k),ink,k*.72);
    for(let i of [-1,1])svg+='<circle cx="'+(cx+W*.22)+'" cy="'+(by+i*k*.75)+'" r="'+(k*.55)+'" fill="var(--band)" stroke="'+ink+'"/>';
    if(locked){
        for(const a of [-1,1])for(const b of [-1,1]){
            const x=cx+a*(w/2+.5)*scale,y=cy+b*(l/2-c.grip+1)*scale;
            path('M'+x+' '+y+'v'+(b*3*scale)+'q0 '+(b*(p.radius-2)*scale)+' '+(-a*2.7*scale)+' '+(b*(p.radius-2)*scale),'var(--accent)',4*scale);
        }
    }
    if(c&&p.band)rect(X-10,bandY-2*scale,W+20,4*scale,'var(--band)',ink,3);
    path('M208 47V12m-7 8 7-8 7 8',red,2);
    label(226,30,'Toward sky');
    label(223,328,'USB end');
    path('M208 308v18',ink);
    function call(y,x,y2,t,sub){
        path('M'+x+' '+y+'H325L354 '+y2+'H368',ink,1.3);
        rect(369,y2-19,149,44,'var(--paper)');
        label(375,y2-1,t);label(375,y2+17,sub,'var(--muted)',14);
    }
    if(locked)call(Y,cx+10,73,'Expansion','Open end');
    else call(cy-offset,cx+W/2+13,73,'Tube straps',fmt(c?p.sw:16)+' mm wide');
    if(locked)call(Y+(c.grip-2)*scale,cx+(c.x0+1)*scale,155,'Corner grips','Flexible rim');
    else call(cy+5,cx+W/2,155,c?'Cradle':'Hook strips',c?'Curved base':'Behind sleeve');
    if(c&&p.band)call(bandY,X+W+8,236,'Keeper','4 mm elastic');
    else if(locked)call(cy+offset,cx+c.edge*scale+5,236,'Tube straps',fmt(p.sw)+' mm wide');
    else call(cy+offset,cx+W/2+13,236,'Spacing',fmt(2*offset/scale)+' mm centers');
    svg=svg.replaceAll('font-size="16"','font-size="19"').replaceAll('font-size="14"','font-size="17"');
    $('plan').innerHTML=svg;
    if(!c)return;
    // End section through a lower tunnel. The keeper tunnel lies at a different axial station.
    svg='';
    const f=Math.min(118/c.edge,137/c.depth),e=c.edge*f,h=c.top*f;
    const bed=locked?13+(c.rise+5)*f:37;
    const base=bed+h+3*f,xx=163-e,span=2*e;
    const sag=(c.r-Math.sqrt(c.r*c.r-c.edge*c.edge))*f;
    const bottom=base+sag;
    rect(0,0,500,208,'var(--paper)');
    const arc='M'+xx+' '+bottom+' A'+c.r*f+' '+c.r*f+' 0 0 1 '+(xx+span)+' '+bottom;
    const center=base+c.r*f,tubeR=p.d*f/2;
    svg+='<defs><clipPath id="mount-cutaway"><rect width="333" height="208"/></clipPath></defs>';
    svg+='<circle clip-path="url(#mount-cutaway)" cx="163" cy="'+center+'" r="'+tubeR+'" fill="var(--tube)" stroke="var(--edge)"/>';
    if(p.pad)path(arc,'var(--band)',2*p.pad*f);
    path(arc+' V'+bed+'H'+xx+'Z',ink,1.3,'var(--tray)');
    rect(xx,bed+h-(p.st+1)*f,span,(p.st+1)*f,'var(--paper)',ink);
    const strapY=bed+h-(p.st+1)*f/2;
    const belt=tubeR+p.st*f/2,dy=center-strapY;
    const alpha=Math.atan2(e,dy)+Math.acos(belt/Math.hypot(e,dy));
    const a=belt*Math.sin(alpha),b=center-belt*Math.cos(alpha);
    svg+='<g clip-path="url(#mount-cutaway)">';
    path('M'+(163-a)+' '+b+'L'+xx+' '+strapY+'H'+(xx+span)+'L'+(163+a)+' '+b+'A'+belt+' '+belt+' 0 1 1 '+(163-a)+' '+b,red,p.st*f);
    svg+='</g>';
    if(locked){
        // Section at the strap center, in the open span between the grips.
        const rimY=bed-c.rise*f;
        rect(163-w*f/2,rimY,w*f,p.height*f,'var(--shell)',ink,3);
        if(p.foam)for(const side of [-1,1])rect(163+side*w*.32*f-3*f,bed-p.foam*f,6*f,p.foam*f,ink);
        rect(163-(w/2-p.rim)*f,rimY-f,(w-p.rim*2)*f,f,'var(--display)',ink);
    }else{
        rect(163-w*f/2,11,w*f,26,'var(--shell)',ink,6);
        svg+='<text x="163" y="30" text-anchor="middle" font-size="16" fill="'+ink+'">Kode Dot</text>';
    }
    function leader(y,t,title,col,x=163+e*.55){
        path('M'+x+' '+y+' H296 L331 '+t+' H345',col);
        label(352,t+5,title,col,18);
    }
    if(locked)leader(bed-(c.rise-p.height/2)*f,27,'Open side',ink,163+w*f/2);
    else leader(42,27,'Flat bed',ink);
    leader(strapY,74,'Tube strap','var(--strap)');
    if(p.pad)leader(base+f*(c.r-Math.sqrt(c.r*c.r-(c.edge*.55)**2)),125,'Liner',ink);
    leader(Math.min(194,base+51),173,'Tube',ink);
    $('section').innerHTML=svg;
}
function sample(p){return (p.w===43 && p.l===73) || Math.abs(p.d-150)<.001;}
function update(){
    const p=settings(),cMode=$('mode').value==='c';
    $('magnets').disabled=$('rear').disabled=!printed;
    if($('rear').disabled)$('usb').checked=true;
    $('cableExit').hidden=!p.dock;
    $('pocket').hidden=$('pocket').disabled=!p.dock;
    $('discs').hidden=$('discs').disabled=!p.magnets;
    $('location').hidden=$('location').disabled=!p.dock && !p.magnets;
    $('powerHelp').hidden=!!(p.dock || p.magnets);
    $('magnetNote').hidden=!p.magnets;
    $('powerWarning').hidden=!!p.magnets;
    const format=p.dock?'Pogo + cable':p.magnets?'Magnets only':'Plain';
    $('powerButton').textContent=printed?'Tray back · '+format:'Power';
    $('power').querySelector('.powerRoutes').hidden=!printed;
    document.getElementById('powerTitle').textContent=printed?'Tray back':'External power';
    $('backSummary').textContent=format+(p.dock || p.magnets?' · Check estimated dimensions':'');
    $('backReview').hidden=!printed;
    $('backEdit').hidden=$('cutNotice').hidden=!p.dock && !p.magnets;
    for(const button of $('backs').querySelectorAll('button')){
        const input=$(button.dataset.back);
        button.disabled=input.disabled;
        button.setAttribute('aria-pressed',String(input.checked));
    }
    $('powerStatus').textContent='';
    if(p.dock)$('cord').setAttribute('d',{
        1:'M62 63H120','-1':'M62 63H4',2:'M62 63V4','-2':'M62 63V122'
    }[p.dock.side]);
    $('keeper').hidden=!p.band;
    $('gripFit').hidden=$('hardware').hidden=$('pads').hidden=!p.locked;
    $('access').hidden=true;
    $('clearance').textContent='';
    if(printed)$('intro').textContent=p.locked?
        'Four flexible corners curl over the rim. Both ends stay open for the expansion header and USB-C. Two straps hold the saddle on the tube.':
        p.band?'Two straps hold the tray on the tube. A narrow elastic loop holds the Dot in its pocket.':
        'This tray is open. Add a separate fastener before tilting the telescope.';
    $('download').disabled=$('testPiece').disabled=true;
    $('fitRow').hidden=!p.dock && !p.magnets;
    const stock=materials[p.material],brittle=p.locked && !stock.flexible;
    $('materialNote').textContent=brittle?'This material can snap at the flex grips. Go back to Grip and choose Elastic, or pick a flexible material.':stock.note;
    $('materialNote').classList.toggle('warning',brittle);
    $('section').setAttribute('hidden','');
    $('status').textContent='';
    $('secure').textContent='';
    $('size').textContent='';
    $('parts').hidden=true;
    const valid=$('tube').checkValidity() && p.d>=30 && p.d<=1000.0001;
    const extra=printed?60:20;
    $('od').textContent=valid?fmt(p.d)+' mm':'Check size';
    $('cut').textContent=valid?Math.ceil(((cMode?Number($('tube').value):Math.PI*p.d)+100+extra)/10-1e-6)+' cm':'Unavailable';
    $('allowance').textContent=valid?'Includes 10 cm overlap and '+extra/10+' cm for routing. Check before cutting.':'Enter an outside diameter between 30 and 1000 mm, or the equivalent circumference.';
    $('plan').parentElement.hidden=!valid;
    $('caption').textContent=printed?'Schematic only. Check the actual bezel and control positions.':'Example spacing for a 73 mm long sleeve. Match the two attachment points on your own sleeve.';
    if(!valid){
        $('status').textContent='Check the outside tube size in Tube.';
        return preview(null);
    }
    if(!printed){draw(p,null);preview(p,null);return;}
    try{
        for(let i of document.querySelectorAll('#mount-printBlock input[type=number]')){
            if(!(i.closest('#mount-gripFit, #mount-keeper')?.hidden) && !i.checkValidity())throw Error('Check the measurements. '+i.validationMessage);
        }
        if(p.band && (p.glass>p.l-5 || p.controls<5 || p.glass-p.controls<5.99999))throw Error('The band needs at least 6 mm of clear space inside the shell. Check both distances or turn off the keeper.');
        if($('power').querySelector('input:invalid'))throw Error('Check the pocket dimensions and center position.');
        const c=geometry(p);
        if(c.pocket){
            const q=c.pocket;
            $('backSummary').textContent='Pogo + cable · '+q.exit+' exit';
            $('powerStatus').textContent='Pocket '+p.dock.width+' × '+p.dock.length+' × '+q.depth+' mm'+(p.fit?', plus '+p.fit+' mm of room':'')+'. '+q.cable+' mm exit to the '+q.exit+'. Bed raised '+q.depth+' mm.';
        }
        if(p.magnets){
            const m=p.magnets;
            $('powerStatus').textContent='Two Ø'+m.diameter+' × '+m.depth+' mm pockets'+(p.fit?', plus '+p.fit+' mm of room':'')+', '+m.spacing+' mm apart.';
        }
        $('parts').hidden=false;
        $('roll').textContent='Two '+$('cut').textContent+' lengths of '+fmt(p.sw)+' mm double-sided hook-and-loop tape.';
        $('tunnel').textContent='Each lower tunnel is '+fmt(2*c.half)+' × '+fmt(p.st+1)+' mm. Thread a single layer. Overlap the ends underneath the telescope.';
        $('liner').textContent=p.pad?'A nonslip rubber liner, '+fmt(p.pad)+' mm thick when compressed.':'No liner allowance. Check the fit and protect the telescope finish.';
        $('retention').textContent=p.band?'A separate 4 mm flat elastic keeper, up to 2 mm thick. Check that the entire band clears the glass and buttons.':'A separate retainer for the Dot. The tray corners locate the sleeve but cannot stop it lifting out.';
        $('size').textContent='Tray '+fmt(2*c.edge)+' × '+fmt(c.end+c.front)+' × '+fmt(c.depth)+' mm. Strap centers '+fmt(c.off*2)+' mm apart.'+(p.band?' Keeper center '+fmt(p.from)+' mm from the USB end.':'');
        $('secure').textContent=p.band?'Thread the elastic through the upper tunnel. Close it over the clear strip between the buttons and glass. Check that no key is pressed and the Kode Dot cannot lift out.':'Use low-profile reclosable strips only on a compatible sleeve. For silicone, use a separate mechanical retainer. Keep the rear contacts clear. The tray corners alone cannot hold the Kode Dot.';
        $('method').textContent='The slots flare at the exits. Keep the two straps parallel and check each closure separately.';
        if(p.locked){
            $('access').hidden=false;
            $('edge').textContent='';
            $('method').textContent='Test the fit on a bench. The flexible corners should hold the rim without touching the screen, LED or controls.';
            $('retention').textContent='One flexible printed saddle, for example a TPU prototype. Check how well the corners spring back and whether tightening the straps bends the bed.';
            $('pads').textContent=(p.foam?'Add pads under the case, '+fmt(p.foam)+' mm compressed. ':'')+'Shim the side gaps ('+fmt(p.g)+' mm) inside the grips. Keep the rear contacts clear of pressure.';
            $('secure').textContent='Support the Dot and ease the grips outward. Lower the case between them. Release all four over the rim, then check for movement. Remove any module before lifting the Dot out.';
            $('clearance').textContent='Each grip reaches '+fmt(c.grip)+' mm along the side. The middle '+fmt(p.l-2*c.grip)+' mm stays open. Nominal rim overlap is '+c.lip+' mm, with '+fmt(p.rim-c.lip-c.margin)+' mm estimated clearance after allowing for the gap and 0.5 mm of variation.';
        }
        if(c.pocket || c.wells){
            $('size').textContent+=' '+$('powerStatus').textContent;
            const parts=p.locked?$('pads'):$('retention');
            parts.textContent+=c.wells?' Secure and insulate both inserts below the tray surface.':
                p.locked && p.foam?' Check the connector height with those pads compressed.':' Check connector height with the case seated.';
        }
        if(!p.locked && !p.band){
            $('clearance').textContent='Use a separate tether before tilting the telescope.'+(c.wells || c.pocket?' Magnetic holding force is untested.':'');
        }
        draw(p,c);
        preview(p,c);
        $('section').removeAttribute('hidden');
        $('download').disabled=$('testPiece').disabled=false;
        $('download').textContent=p.locked?(sample(p)?'Sample tray STL':'Tray STL'):sample(p)?'Download sample STL':'Download cradle STL';
    } catch(e){
        preview(null);
        $('status').textContent=e.message;
        if(p.dock || p.magnets)$('powerStatus').textContent=e.message;
        $('plan').parentElement.hidden=true;
        $('access').hidden=true;
    }
}
const sleeveIntro=$('intro').textContent;
function select(mode){
    printed=mode;
    $('piece').textContent=printed?'Cradle':'Hook patches';
    $('side').toggleAttribute('hidden',printed);
    if(!printed)$('intro').textContent=sleeveIntro;
    $('tray').hidden=!printed;
    $('simple').setAttribute('aria-pressed',String(!printed));
    $('saddle').setAttribute('aria-pressed',String(printed));
    $('simpleSteps').hidden=printed;
    $('printSteps').hidden=$('printBlock').hidden=!printed;
    update();
}
$('simple').onclick=()=>select(false);
$('saddle').onclick=()=>select(true);
$('mode').onchange=()=>{
    const a=Number($('tube').value);
    if(a>0)$('tube').value=+(a*($('mode').value==='c'?Math.PI:1/Math.PI)).toFixed(6);
    update();
};
$('form').oninput=e=>{
    if(e.target.name==='cableSide')showBack();
    else if(e.target!==$('mode'))update();
};
function showBack(){
    update();
    $('viewer').dispatchEvent(new CustomEvent('mountstage',{detail:'review'}));
}
for(const button of $('backs').querySelectorAll('button'))button.onclick=()=>{
    $(button.dataset.back).checked=true;
    showBack();
};
$('power').oninput=showBack;
$('form').addEventListener('input',e=>{
    if(e.target===$('w') && !$('left').dataset.edited)$('left').value=fmt(Number($('w').value)/2);
    if(e.target===$('l') && !$('bottom').dataset.edited)$('bottom').value=fmt(Number($('l').value)*.41);
},true);
for(const key of ['left','bottom'])$(key).oninput=()=>{$(key).dataset.edited='yes';};
function save(test){
    const p=settings();
    update();
    if($('download').disabled)return;
    try{
        const data=binary(p,test?'test':'print');
        const link=document.createElement('a');
        link.href=URL.createObjectURL(new Blob([data],{type:'model/stl'}));
        link.download='sky-dot-'+(test?'fit-test-':'')+(sample(p)?'sample-':'')+p.w+'x'+p.l+'-tube-'+fmt(p.d)+(p.locked?'-flex':p.band?'-keeper':'')+(p.dock?'-dock-'+geometry(p).pocket.exit.split(' ')[0]:p.magnets?'-magnets':'')+'.stl';
        link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),3000);
    }catch(e){$('status').textContent=e.message;}
}
$('download').onclick=()=>save(false);
$('testPiece').onclick=()=>save(true);
$('material').onchange=()=>{
    if(!$('fit').dataset.edited)$('fit').value=materials[material()].fit;
    update();
};
$('fit').oninput=()=>{$('fit').dataset.edited='yes';};
select(true);
})();
