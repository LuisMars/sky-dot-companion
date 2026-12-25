// SPDX-License-Identifier: GPL-3.0-only
// Local measurement drawings. Values come from the form even when its
// combination of measurements cannot yet produce a printable cradle.
(()=>{
'use strict';
const el=id=>document.getElementById('mount-'+id);
const dialog=el('detail');
const guides={
    tube:['Telescope tube','Measure straight through the center, from outside edge to outside edge. Exclude the liner.','Wrap a flexible tape once around the tube at the mount position. Keep the tape square to the tube. Enter either measurement.'],
    body:['Case dimensions','Measure across the widest part of the fitted case.','Measure from the USB end to the expansion end. Remove any plug or module first.'],
    strap:['Strap dimensions','Measure across the tape, perpendicular to its long edges.','Measure one layer, including the hooks and loops. Keep the overlap outside the tunnel.'],
    seat:['Case and tube fit','Leave this much space on each side between the case and the cradle wall. Use shims to take up play.','Measure the rubber layer between the saddle and telescope under strap tension. Use zero if you omit it.'],
    depth:['Case thickness','Measure from the back of your fitted case to its front rim, excluding the glass and buttons. The starting value of 16 mm is an example.','Leave at 0 for a bare tray. If you add padding under the case, enter its thickness when compressed. Keep it clear of the contacts.'],
    clear:['Corner clearance','Measure the narrowest strip of case available to a grip. Stop at the glass, LED, lanyard hole or a control, whichever comes first.','Measure along each side from each end to the first opening or control. Use the shortest distance, including the speaker grille.'],
    curve:['Two views of a corner','Look straight down at the case. Match a radius gauge to the outside curve. The radius runs from the center of the arc to its edge.','Bridge the flat rim with a straightedge. Measure down to the midpoint of the rounded corner. Use the smallest of the four readings. A flat rim has zero drop.'],
    elastic:['Space for the keeper','From the USB end, measure to the farthest edge of any raised button or the D-pad.','From the same end, measure to the nearest edge of the glass. The two measurements must leave at least 6 mm clear across the whole face.']
};
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const fmt=n=>Number.isFinite(n)?String(+n.toFixed(1)):'—';
const shape=(d,fill='none',stroke='var(--edge)',width=1.3)=>`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
const box=(x,y,w,h,r,fill,stroke='var(--edge)')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="1"/>`;
const text=(x,y,s,size=15,anchor='middle')=>`<text x="${x}" y="${y}" fill="currentColor" font-size="${size}" text-anchor="${anchor}">${s}</text>`;
const dim=(i,d,label)=>`<g class="dim${i}">${shape(d,'none','currentColor',1.65)}${label}</g>`;
const line=(x,y,u,v)=>`M${x} ${y}L${u} ${v}`;
const h=(x,u,y)=>line(x,y,u,y)+`M${x} ${y-4}v8M${u} ${y-4}v8`;
const v=(x,y,b)=>line(x,y,x,b)+`M${x-4} ${y}h8M${x-4} ${b}h8`;
const ink='var(--display)',caseFill='var(--panel)',bed='var(--tray)',tube='var(--tube)',pad='var(--band)',web='var(--strap)';
const render={
    tube([d,c]){
        const wrap=el('mode').value==='c';
        return `<g class="${wrap?'secondary':'primaryMeasure'}">`+
            box(13,11,82,82,41,bed)+box(20,18,68,68,34,caseFill)+
            shape('M54 46v12M48 52h12')+
            dim(0,h(13,95,52),text(54,41,fmt(d),14)+text(54,113,'Diameter',14))+'</g>'+
            `<g class="${wrap?'primaryMeasure':'secondary'}">`+
            shape('M182 16L277 7C319 5 320 84 277 87L182 96Z',bed)+
            shape('M182 16C224 16 224 96 182 96C140 96 140 16 182 16Z',tube)+
            shape('M182 22C216 22 216 90 182 90C148 90 148 22 182 22Z',caseFill)+
            shape('M220 12Q192 14 193 44','none',web,1.2).replace('<path','<path stroke-dasharray="3 4"')+
            dim(1,'M220 12C264 9 266 88 220 92M226 86l-6 6 8 3',text(278,50,fmt(c),14)+text(233,113,'Circumference',14))+'</g>';
    },
    body([w,l]){
        const f=Math.min(105/(w||43),114/(l||73)),W=(w||43)*f,L=(l||73)*f,x=86-W/2,y=93-L/2;
        return box(x,y,W,L,W*.11,caseFill)+box(x+W*.08,y+L*.07,W*.84,L*.58,W*.14,ink)+
            shape(`M${86-W*.1} ${y+L*.36}h${W*.2}m${-W*.1} ${-L*.06}v${L*.12}`,'none','var(--star)')+
            shape(`M${x+W*.17} ${y+L*.81}h${W*.28}m${-W*.14} ${-L*.09}v${L*.18}`,'none',ink,4)+
            box(x+W*.68,y+L*.7,8,8,4,web)+box(x+W*.6,y+L*.82,8,8,4,pad)+
            dim(0,h(x,x+W,27)+line(x,27,x,y-2)+line(x+W,27,x+W,y-2),text(86,19,fmt(w)))+
            dim(1,v(x+W+13,y,y+L),text(x+W+21,98,fmt(l),15,'start'));
    },
    strap([sw,st]){
        const width=clamp(sw*4,32,104),thick=clamp(st*7,6,26),x=82-width/2,r=x+width;
        let svg=shape(`M${x} 98l48 -61h${width}l-48 61Z`,web)+
            shape(`M${r} 98l48 -61v${thick}l-48 61Z`,ink)+box(x,98,width,thick,1,bed);
        for(let i=4;i<width;i+=5)svg+=shape(`M${x+i} 94l42 -53`,'none','var(--weave)',1);
        for(let i=3;i<width-4;i+=5)svg+=shape(`M${x+i} 99q2 -6 4 0`,'none',ink,1.2);
        return svg+dim(0,h(x,r,137),text(82,155,fmt(sw)))+
            dim(1,v(r+12,98,98+thick),text(r+20,103+thick/2,fmt(st),15,'start'));
    },
    seat([g,p]){
        const gap=clamp(g*24,5,35),liner=clamp(p*10,0,20);
        return shape('M14 30h26v55h145v15Q90 90 14 116Z',bed)+
            box(40+gap,36,145-gap,49,7,caseFill)+
            shape(`M14 ${116+liner}Q90 ${90+liner} 185 ${100+liner}V138H14Z`,tube)+
            (liner?shape(`M14 116Q90 90 185 100v${liner}Q90 ${90+liner} 14 ${116+liner}Z`,pad):'')+
            dim(0,h(40,40+gap,25)+`M40 25v29M${40+gap} 25v29`,text(40+gap/2,16,fmt(g)))+
            dim(1,v(169,99,99+liner)+'M169 '+(99+liner)+'V139l-10 9',text(142,157,fmt(p)));
    },
    depth([height,foam]){
        const H=clamp(height*3.3,36,75),b=foam?clamp(foam*13,5,21):0,y=100-H;
        return box(24,100+b,156,15,2,bed)+(b?box(76,100,60,b,1,pad):'')+
            box(33,y,138,H,9,caseFill)+box(49,y-5,49,5,2,ink)+box(127,y-11,19,11,4,ink)+
            shape('M41 94H163')+dim(0,v(22,y,100)+`M22 ${y}h27M22 100h27`,text(20,y-9,fmt(height)))+
            (b?dim(1,v(147,100,100+b)+`M147 ${100+b}v21`,text(147,139+b,fmt(foam))):'');
    },
    clear([rim,land]){
        const margin=clamp(rim*6,0,65),stop=clamp(land*5.2,15,102),x=77+margin;
        return shape('M48 143V53Q48 24 77 24H181V143Z',bed)+
            shape('M77 143V53Q77 24 106 24H181V143Z',caseFill)+
            shape(`M${x} 136V72q0 -22 22 -22H177V136Z`,ink)+
            box(55,24+stop,15,23,6,ink)+
            dim(0,h(77,x,78)+`M${77+margin/2} 78v32`,text(77+margin/2,126,fmt(rim)))+
            dim(1,v(29,24,24+stop)+`M29 24h48M29 ${24+stop}h26`,text(28,16,fmt(land)));
    },
    curve([radius,drop]){
        const r=clamp(radius*7,25,55),cx=25+r,cy=12+r,d=clamp(drop*11,0,33);
        return shape(`M25 78V${cy}A${r} ${r} 0 0 1 ${cx} 12H107V78Z`,caseFill)+
            shape(`M${cx-4} ${cy}h8m-4 -4v8`)+
            dim(0,line(cx,cy,cx-r*.707,cy-r*.707)+line(cx,cy,116,cy),text(122,cy+5,'R '+fmt(radius),15,'start'))+
            shape(`M20 150V104H76Q108 104 131 ${104+d}V150Z`,caseFill)+
            shape('M20 98H180V104H20Z',bed)+
            dim(1,v(144,104,104+d)+`M131 ${104+d}h13`,text(151,111+d/2,fmt(drop),15,'start'));
    },
    elastic([keys,glass]){
        const scale=110/Math.max(30,keys||0,glass||0),a=139-keys*scale,b=139-glass*scale;
        return box(50,14,100,125,14,caseFill)+box(57,18,86,Math.max(1,b-18),9,ink)+
            box(66,a,22,Math.min(16,139-a),4,ink)+box(116,a,16,Math.min(16,139-a),8,ink)+
            (a>b?box(48,b+1,104,Math.max(0,a-b-2),1,pad):'')+
            dim(0,v(38,a,139)+`M38 ${a}h28M38 139h24`,text(24,Math.min(a-6,124),fmt(keys)))+
            dim(1,v(162,b,139)+`M143 ${b}h19M138 139h24`,text(174,b-7,fmt(glass)))+
            text(100,155,'USB-C',12);
    }
};
for(const group of document.querySelectorAll('#mount-form [data-guide]')){
    const name=group.dataset.guide, [title,...tips]=guides[name],isTube=name==='tube';
    const fields=[...group.querySelectorAll('input')];
    const labels=isTube?['Diameter','Circumference']:fields.map(i=>i.parentElement.textContent.trim());
    const button=document.createElement('button');
    button.type='button';
    button.className='measure';
    button.setAttribute('aria-haspopup','dialog');
    button.setAttribute('aria-label','Enlarge drawing for '+title.toLowerCase());
    const unit=n=>Number.isFinite(n)?fmt(n)+' mm':'Check value';
    function values(){
        if(!isTube)return fields.map(i=>i.validity.valid?i.valueAsNumber:null);
        const d=fields[0].valueAsNumber/(el('mode').value==='c'?Math.PI:1);
        return d>=30 && d<=1000.0001?[d,d*Math.PI]:[null,null];
    }
    function paint(){
        const numbers=values();
        const legend=labels.map((label,j)=>label+' '+unit(numbers[j])).join(', ');
        button.innerHTML=`<svg role="img" aria-label="${legend}" viewBox="0 0 ${isTube?'320 122':'200 165'}">${render[name](numbers)}</svg>`;
    }
    group.prepend(button);
    group.addEventListener('input',paint);
    if(isTube)el('mode').addEventListener('change',paint);
    button.onclick=()=>{
        paint();
        el('detailTitle').textContent=title;
        el('detailImage').replaceChildren(button.firstElementChild.cloneNode(true));
        const list=el('detailText');
        list.replaceChildren();
        const nums=values();
        labels.forEach((label,i)=>{
            const dt=document.createElement('dt'),dd=document.createElement('dd');
            dt.className='dim'+i;
            dt.textContent=label+' · '+unit(nums[i]);
            dd.textContent=tips[i];
            list.append(dt,dd);
        });
        dialog.showModal();
        dialog.scrollTop=0;
    };
    paint();
}
el('detailClose').onclick=()=>dialog.close();
})();
