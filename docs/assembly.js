// SPDX-License-Identifier: GPL-3.0-only
// Dimensions in mm. The telescope axis and the top of the Dot point along +Y.
import * as T from './three/three.module.min.js';

const el=id=>document.getElementById('mount-'+id);
const viewer=el('viewer'), canvas=el('model'), diagram=el('diagram');
const gl=canvas.getContext('webgl2',{alpha:true,antialias:true});
function fallback(){
    el('openDiagram').hidden=true;
    diagram.querySelector('.dotHeading').hidden=true;
    diagram.open=true;
}
if(gl)start();
else fallback();

function start(){
    const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
    const camera=new T.OrthographicCamera(-1,1,1,-1,.1,5000);
    camera.up.set(0,0,1);
    const scene=new T.Scene(), model=new T.Group();
    scene.add(model,new T.HemisphereLight(0xffffff,0x8995ac,1.8));
    const key=new T.DirectionalLight(0xfff6e8,2.1);
    key.position.set(1,-2,4);
    scene.add(key);
    const rim=new T.DirectionalLight(0xd7e9ff,1.3);
    rim.position.set(-4,1,2);
    scene.add(rim);
    let flexible=false,yaw=.98,pitch=.55,zoom=1,apart=false,trayOnly=false,dotOnly=false,span=0,center=0,drag=null;
    const dark=()=>document.documentElement.dataset.theme==='night';
    const cream=0xf6ecd7,black=0x202530,teal=0x106268,amber=0xf59623;
    const paints=new Map();

    function part(shape,color,x=0,y=0,z=0){
        if(!paints.has(color)){
            const paint=new T.MeshStandardMaterial({color,roughness:.72,side:T.DoubleSide});
            if(dark()){
                const c=paint.color;
                c.setRGB((c.r*.35+c.g*.5+c.b*.15)*.53,0,0);
            }
            paints.set(color,paint);
        }
        const obj=new T.Mesh(shape,paints.get(color));
        obj.position.set(x,y,z);
        model.add(obj);
        return obj;
    }
    function rounded(w,l,h,r,color,x,y,z){
        r=Math.min(w/2,l/2,r);
        const bevel=Math.min(.45,h/5,r/3);
        const a=w/2-bevel,b=l/2-bevel,s=new T.Shape();
        r-=bevel;
        s.moveTo(-a+r,-b);
        const q=Math.PI/2;
        s.absarc(a-r,-b+r,r,-q,0,false);
        s.absarc(a-r,b-r,r,0,q,false);
        s.absarc(-a+r,b-r,r,q,2*q,false);
        s.absarc(-a+r,-b+r,r,2*q,3*q,false);
        return part(new T.ExtrudeGeometry(s,{depth:h-bevel*2,bevelSegments:2,bevelSize:bevel,bevelThickness:bevel,curveSegments:6}),color,x,y,z+bevel);
    }
    function disk(r,h,color,x,y,z){
        const obj=part(new T.CylinderGeometry(r,r,h,36),color,x,y,z+h/2);
        obj.rotation.x=Math.PI/2;
    }
    function line(coords,color,r=.45){
        const points=coords.map(v=>new T.Vector3(...v));
        for(let i=1;i<points.length;i++){
            const start=points[i-1],end=points[i];
            const v=end.clone().sub(start),mid=start.clone().lerp(end,.5);
            const segment=part(new T.CylinderGeometry(r,r,v.length(),8),color,...mid.toArray());
            segment.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());
        }
    }
    // A circular loop following the tube, with a straight run through the
    // tray tunnel between the two tangent points when a cradle is fitted.
    function belt(radius,axis,y,width,thickness,color,bridge){
        const shape=new T.Shape();
        const edge=bridge?.edge||0,high=bridge?bridge.z-axis:radius;
        const angle=bridge?Math.atan2(edge,high)+Math.acos(Math.min(1,radius/Math.hypot(edge,high))):0;
        function contour(r,direction){
            const h=high+r-radius;
            if(bridge)shape.lineTo(-edge*direction,h);
            for(let i=0;i<=128;i++){
                const t=angle+(Math.PI-angle)*2*i/128;
                shape.lineTo(-direction*r*Math.sin(t),r*Math.cos(t));
            }
            if(bridge)shape.lineTo(edge*direction,h);
        }
        shape.moveTo(bridge?edge:0,high);
        contour(radius,1);
        contour(radius+thickness,-1);
        shape.closePath();
        const mesh=part(new T.ExtrudeGeometry(shape,{depth:width,bevelEnabled:false}),color,0,y+width/2,axis);
        mesh.rotation.x=Math.PI/2;
    }
    // Loft from the back to the face, keeping the display area planar.
    // The parting line follows the back shoulder around all four corners.
    function housing(w,l,z,h,r,drop){
        const {cornerDrop}=viewer.assembly;
        const rings=[],vertices=[],indices=[],colors=[];
        const wall=new T.Color(dark()?0x9a0000:cream);
        const rear=new T.Color(dark()?0x830000:0xe6ddce);
        const seam=new T.Color(dark()?0x350000:0xbbb2a6);
        const back=Math.min(1.05,r*.22,h*.08),front=.58;
        const split=h*.18;
        // Layer entries contain edge inset, elevation, shoulder direction,
        // material colour and optional radial scale for the broad faces.
        for(let i=1;i<20;i++)rings.push([back,0,1,rear,i/20]);
        for(let i=0;i<=6;i++){
            const t=i*Math.PI/12;
            rings.push([back*(1-Math.sin(t)),back*(1-Math.cos(t)),1,rear]);
        }
        rings.push([0,split-.21,1,rear],[.035,split-.085,1,seam],
            [.035,split+.085,1,seam],[0,split+.21,1,wall],[0,h*.5,0,wall]);
        for(let i=0;i<=6;i++){
            const t=i*Math.PI/12;
            rings.push([front*(1-Math.cos(t)),h-front+front*Math.sin(t),-1,wall]);
        }
        for(let i=39;i>=1;i--)rings.push([front,h,-1,wall,i/40]);
        const cx=w/2-r,cy=l/2-r;
        // A short, gradual transition from the straight sides into the arcs.
        const perimeter=[];
        for(let k=0;k<4;k++){
            const a=k*Math.PI/2,dx=k===0||k===3?cx:-cx,dy=k<2?cy:-cy;
            for(let i=0;i<=20;i++){
                const t=a+i*Math.PI/40;
                perimeter.push([dx,dy,Math.cos(t),Math.sin(t)]);
            }
            const n=k%2?48:32;
            for(let i=1;i<n;i++){
                const t=Math.cos(i*Math.PI/n);
                perimeter.push([dx*(k%2?1:t),dy*(k%2?t:1),-Math.sin(a),Math.cos(a)]);
            }
        }
        const count=perimeter.length;
        for(const [inset,level,direction,color,scale=1] of rings){
            const start=vertices.length/3;
            for(const [px,py,nx,ny] of perimeter){
                let x=(px+(r-inset)*nx)*scale,y=(py+(r-inset)*ny)*scale;
                const easeX=Math.max(0,1-(w/2-Math.abs(x))/(r+3));
                const easeY=Math.max(0,1-(l/2-Math.abs(y))/(r+3));
                x-=Math.sign(x)*.24*easeX*easeY*easeY;
                y-=Math.sign(y)*.24*easeY*easeX*easeX;
                const taper=cornerDrop(x,y,w,l,r,drop);
                vertices.push(x,y,level+direction*taper);
                colors.push(color.r,color.g,color.b);
            }
            if(start)for(let j=0;j<count;j++){
                const a=start+j,b=start+(j+1)%count;
                indices.push(a-count,b-count,a,b-count,b,a);
            }
        }
        for(const end of [0,1]){
            const center=vertices.length/3,first=end?(rings.length-1)*count:0;
            vertices.push(0,0,end*h);
            const c=end?wall:rear;
            colors.push(c.r,c.g,c.b);
            for(let j=0;j<count;j++){
                const a=first+j,b=first+(j+1)%count;
                indices.push(center,end?a:b,end?b:a);
            }
        }
        const geo=new T.BufferGeometry();
        geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
        geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        const shell=part(geo,0xfffffe,0,0,z);
        shell.material.vertexColors=true;
        shell.material.color.set(0xffffff);
    }
    function details(w,l,z,height){
        const mid=z+height*.48;
        // Schematic positions from Kode's device overview. The header has
        // two rows of ten sockets. The four magnetic contacts are on the back.
        const block=(a,b,h,x,y,z,color=black)=>part(new T.BoxGeometry(a,b,h),color,x,y,z);
        const hole=(r,x,y,z,axis,color=0x101823)=>{
            const m=part(new T.CylinderGeometry(r,r,.24,16),color,x,y,z);
            if(axis==='x')m.rotation.z=Math.PI/2;
            if(axis==='z')m.rotation.x=Math.PI/2;
        };
        const pitch=Math.min(2.54,(w-10)/10);
        for(let i=0;i<10;i++)for(const row of [-1,1]){
            block(1.13,.25,1.13,(i-4.5)*pitch,l/2,mid+row*pitch/2,0x423e38);
        }
        // Match the rear measurement drawing and STL, viewed from the screen.
        const {wells,pocket}=viewer.assembly.cradle || {};
        const x=wells?(wells.centers[0]+wells.centers[1])/2:(pocket?.x??0);
        const y=wells?.y??pocket?.y??(-l*.09);
        const centers=wells?.centers || [x-7.1,x+7.1];
        const span=centers[1]-centers[0];
        rounded(span+4,3.8,.18,1.9,0xcac1ae,x,y,z-.12);
        for(const cx of centers)hole(Math.min(1.52,span*.16),cx,y,z-.18,'z',0x907f69);
        for(let i=0;i<4;i++)hole(Math.min(.83,span*.06),x+(i-1.5)*Math.min(2.54,span*.16),y,z-.18,'z',amber);
        for(const [a,b] of [[0,0],[1,0],[-1,0],[.5,.87],[-.5,.87],[.5,-.87],[-.5,-.87]]){
            hole(.55,-w/2,l*.257+a*2,mid+b*2,'x',0x584b42);
        }
        rounded(1.2,Math.min(12,l*.17),.3,.6,black,-w/2+.1,0,mid+height*.18).rotation.y=-Math.PI/2;
        rounded(height*.45,Math.min(11,l*.14),.36,1.3,black,w/2-.16,-.03*l,mid).rotation.y=Math.PI/2;
        rounded(Math.min(9,w*.31),3.3,.32,1.55,black,0,-l/2+.1,mid).rotation.x=Math.PI/2;
        block(6,.4,.7,0,-l/2,mid,0x7d838b);
        hole(.57,w*.29,-l/2,mid+height*.19,'y');
    }
    function device(w,l,z,glass,height=15.6,margin=w*.075,radius=4.8,drop=1.2){
        const pad=glass??l*.31;
        const controls=glass==null?pad:viewer.assembly.p.controls;
        const s=Math.min(w/43,controls/22);
        details(w,l,z,height);
        housing(w,l,z,height,radius,drop);
        z+=height-15.6;
        // The small triangular status light and lower tether opening sit on
        // opposite shoulders. Project them onto the same surface as the shell.
        for(const side of [-1,1]){
            const shape=new T.Shape();
            const size=Math.min(4.5,radius*.92);
            shape.moveTo(-size*.8,0);
            shape.quadraticCurveTo(0,0,0,-size*.8);
            shape.quadraticCurveTo(0,-size*1.1,-size*.19,-size*.91);
            shape.lineTo(-size*.91,-size*.19);
            shape.quadraticCurveTo(-size*1.1,0,-size*.8,0);
            const geo=new T.ShapeGeometry(shape,12),points=geo.attributes.position;
            const offset=Math.max(1.8,radius*.38);
            for(let i=0;i<points.count;i++){
                const x=side*(w/2-offset+points.getX(i)),y=side*(l/2-offset+points.getY(i));
                points.setXYZ(i,x,y,.12-viewer.assembly.cornerDrop(x,y,w,l,radius,drop));
            }
            geo.computeVertexNormals();
            part(geo,side>0?amber:0x81786b,0,0,z+15.6);
        }
        const sy=pad/2-2.5;
        const sh=l-pad-5;
        rounded(w-2*margin,sh,.65,Math.min(10,w*.21),0x071325,0,sy,z+15.6);
        const y=-l/2+controls/2;
        rounded(s*18,s*5.2,1.9,2.6,black,-w*.18,y,z+15.6);
        rounded(s*5.2,s*18,2,2.6,black,-w*.18,y,z+15.6);
        for(const sign of [-1,1]){
            const x=w*(.229+sign*.05);
            disk(4.5*s,1.2,black,x,y+sign*5.2*s,z+15.6);
            disk(3*s,1.4,sign>0?0x1997db:0xec384b,x,y+sign*5.2*s,z+16.8);
        }
        for(let i=0;i<39;i++){
            disk(i%7?.21:.44,.12,i%3?0xf78e65:0xeb3939,Math.sin(i*15)*(w-2*margin)*.38,sy+Math.cos(i*8)*sh*.35,z+16.27);
        }
        const cross=z+16.42;
        line([[-3,sy,cross],[3,sy,cross]],0xef4e3b,.17);
        line([[0,sy-3,cross],[0,sy+3,cross]],0xef4e3b,.17);
    }
    function printedPart(triangles,color,x,y,z){
        const geo=new T.BufferGeometry();
        geo.setAttribute('position',new T.Float32BufferAttribute(triangles.flat(2),3));
        geo.computeVertexNormals();
        return part(geo,color,x,y,z);
    }
    // Keep a rest copy of just the deforming vertices. The downloaded mesh
    // stays at rest. The motion illustrates opening the grips, not TPU strain.
    let rig=null,frame=0,progress=0;
    function fitRig(p,c,tray,floor){
        const shims=[];
        for(const side of [-1,1])for(const end of [-1,1]){
            if(p.foam)rounded(5,9,p.foam,1,black,side*(p.w/2-5),end*c.off,floor);
            const shim=part(new T.BoxGeometry(p.g,3.4,6),black,side*(p.w+p.g)/2,end*(p.l/2-p.radius-2),floor+4);
            shims.push([shim,shim.position.x,side*3.6,c.rise]);
        }
        const start=model.children.length;
        device(p.w,p.l,floor+p.foam,null,p.height,p.rim,p.radius,p.drop);
        const body=model.children.slice(start).map(obj=>[obj,obj.position.z]);
        const pos=tray.geometry.attributes.position;
        const vertices=[];
        for(let i=0;i<pos.count;i++){
            const t=Math.min(1,(pos.getZ(i)-c.top)/c.rise);
            if(t<=0)continue;
            const x=pos.getX(i);
            vertices.push([i,x,Math.sign(x)*t*t*(3-2*t)*(c.lip+1.6)]);
        }
        rig={body,vertices,pos,shims,lift:c.rise+11,baseCenter:center,baseSpan:span};
    }
    function pose(value){
        if(!rig)return;
        progress=value;
        const t=Math.min(value,1-value)*2;
        function ease(x){
            x=T.MathUtils.clamp(x,0,1);
            return x*x*(3-2*x);
        }
        const open=ease(t/.3),up=ease((t-.3)/.61);
        for(const [obj,z] of rig.body)obj.position.z=z+up*rig.lift;
        for(const [i,x,delta] of rig.vertices)rig.pos.setX(i,x+open*delta);
        for(const [shim,x,dx,h] of rig.shims){
            const t=4/h;
            shim.position.x=x+dx*open*t*t*(3-2*t);
            shim.rotation.y=Math.atan(dx*open*6*t*(1-t)/h);
        }
        rig.pos.needsUpdate=true;
        center=rig.baseCenter+up*rig.lift*.48;
        span=rig.baseSpan+up*rig.lift*.62;
        const stage=value===0 || value===1?'Seated':t>.91?'Lifted':
            value<.5?(t<.3?'Flex out':'Lift'):(t>.3?'Lower':'Release');
        el('step').textContent=stage;
        el('progress').value=Math.round(value*1000);
        el('progress').setAttribute('aria-valuetext',stage);
        el('apart').setAttribute('aria-pressed',String(t>.91));
        el('together').setAttribute('aria-pressed',String(t===0));
        draw();
    }
    function pause(){
        cancelAnimationFrame(frame);
        frame=0;
        el('play').textContent=progress===0||progress===1?'Play fit':'Resume';
    }
    el('play').onclick=()=>{
        if(frame)return pause();
        if(!rig)return;
        if(progress===1)progress=0;
        const start=performance.now()-progress*6200;
        function tick(now){
            if(!rig || !canvas.clientWidth)return pause();
            const t=Math.min(1,Math.max(0,(now-start)/6200));
            pose(t);
            if(t===1)return pause();
            frame=requestAnimationFrame(tick);
        }
        el('play').textContent='Pause';
        frame=requestAnimationFrame(tick);
    };
    el('progress').oninput=e=>{
        pose(Number(e.target.value)/1000);
        pause();
    };
    document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
    function build(){
        pause();
        rig=null;
        for(const child of model.children)child.geometry.dispose();
        model.clear();
        for(const m of paints.values())m.dispose();
        paints.clear();
        const data=viewer.assembly;
        viewer.hidden=!data;
        el('inspect').hidden=!data?.cradle;
        if(!data){el('views').hidden=true;return;}
        const {p,cradle:c,triangles}=data;
        if(!!(c && p.locked)!==flexible){
            flexible=!!(c && p.locked);
            apart=!flexible;
            resetCamera();
        }
        el('apart').textContent=flexible?'Lifted':'Exploded';
        if(!flexible)dotOnly=false;
        el('dot').hidden=!flexible;
        el('motion').hidden=!flexible || trayOnly || dotOnly;
        el('views').hidden=!flexible || !dotOnly;
        viewer.classList.toggle('flexGrip',flexible);
        el('edge').textContent='';
        for(const btn of el('views').children)btn.setAttribute('aria-pressed','false');
        if(!c && trayOnly){trayOnly=false;apart=true;resetCamera();}
        el('dot').setAttribute('aria-pressed',String(dotOnly));
        el('apart').setAttribute('aria-pressed',String(apart && !trayOnly && !dotOnly));
        el('together').setAttribute('aria-pressed',String(!apart && !trayOnly && !dotOnly));
        el('tray').setAttribute('aria-pressed',String(trayOnly));
        viewer.classList.toggle('trayOnly',trayOnly);
        const w=c?p.w:43,l=c?p.l:73,rad=p.d/2,axis=-rad;
        viewer.classList.toggle('dotOnly',dotOnly);
        if(dotOnly){
            device(w,l,0,null,p.height,p.rim,p.radius,p.drop);
            span=Math.max(l*1.12,w*1.5,p.height*2.7);
            center=p.height/2;
            el('key').textContent='Turn the Dot to see how the rim and rear seam curve at each corner. The profile is estimated from Kode’s photos.';
            draw();
            return;
        }
        const width=c?p.sw:16,thick=c?p.st:2,off=c?c.off:l*.27;
        const length=l*2.35,baseZ=c?3+p.pad:0;
        const lift=apart && !flexible?l*.66:0;
        const floor=c?baseZ+c.top:6;
        span=Math.max(137,l*1.94,w*2.5);
        center=floor+lift*.54-5;
        let tray;
        if(flexible){
            center=floor+c.rise*.38-5;
            span=Math.max(l*1.53,c.edge*3.5,c.depth*2,96);
        }
        if(c){
            tray=printedPart(triangles,flexible?0x047eb9:0xd78b3c,0,0,baseZ);
            if(trayOnly){
                span=Math.max(l*1.25,c.edge*3,c.depth*1.7);
                center=baseZ+(c.top+c.rise)/2;
                if(flexible)span=Math.max(l*1.42,c.edge*3.2,c.depth*2);
                el('key').textContent=c.wells?'Two magnet pockets. Check the spacing and polarity before fitting inserts.':
                    c.pocket?'Charging head recess. Cable exits to the '+c.pocket.exit+'.':
                    flexible?'Plain bed with four corner grips and two strap tunnels.':
                    p.band?'Plain bed with two strap tunnels and an upper elastic tunnel.':
                    'Plain bed with two strap tunnels and no retaining lip.';
                draw();
                return;
            }
        }
        part(new T.CylinderGeometry(rad,rad,length,156,1,true),0x8c9dad,0,0,axis);
        part(new T.CylinderGeometry(rad-1,rad-1,length,156,1,true),0x1e3040,0,0,axis);
        for(const sign of [-1,1]){
            const ring=part(new T.RingGeometry(rad-1,rad,156),0xd6e0e5,0,sign*length/2,axis);
            ring.rotation.x=Math.PI/2;
            const y=sign*off;
            const bridge=c?{edge:c.edge,z:baseZ+.5}:null;
            if(!c)belt(rad,axis,y,width+2,1,black);
            belt(rad+1,axis,y,width,thick,teal,bridge);
            for(const side of [-1,1]){
                belt(rad+1+thick,axis,y+side*(width/2-.65),.45,.12,0x44b7bc,
                    bridge?{...bridge,z:bridge.z+thick}:null);
            }
            if(!c){
                // Small contact patches follow the high point of the curved tube.
                // Separate the patches from the sleeve in the exploded view.
                const patchZ=floor+lift*.44-3;
                rounded(23,width-1,3,1,amber,0,y,patchZ);
                for(let x=-10;x<=10;x+=2)rounded(.75,width-2,.65,.25,0xbb5c12,x,y,patchZ-.5);
                if(apart)for(let k=0;k<6;k++){
                    const z=5+k*lift/7;
                    line([[0,y,z],[0,y,z+lift/14]],0xa35218,.38);
                }
            }
        }
        if(c){
            if(p.pad){
                const arc=Math.asin((c.edge-(flexible?1:0))/(rad+p.pad));
                const liner=part(new T.CylinderGeometry(rad+p.pad,rad+p.pad,flexible?l-6:l,48,1,true,-arc,2*arc),black,0,0,axis);
                liner.material.side=T.DoubleSide;
            }
            if(p.band && !apart){
                const x=c.edge+1.6,high=floor+lift+16.7,low=baseZ+p.st+5.5;
                for(let side of [-1,1])part(new T.BoxGeometry(1.5,4,high-low),0xbf3425,x*side,c.mid,(high+low)/2);
                for(let z of [low,high])part(new T.BoxGeometry(2*x+1.5,4,1.5),0xbf3425,0,c.mid,z);
            }
        }
        if(flexible)fitRig(p,c,tray,floor);
        else device(w,l,floor+lift,c&&p.band?p.glass:null);
        el('key').textContent=c?(apart?
            'Feed one strap through each lower tunnel. Select Tray only to inspect the curved base and openings.':
            p.band?'The narrow keeper crosses the gap below the glass. Check that the entire strip clears the controls.':
            'The Dot is shown resting in the tray. Add independent retention before tilting the telescope.'):
            apart?'Fix the two patches to the sleeve first, then press them onto the straps. Select Assembled to see the fit.':
            'The patches sit between the sleeve and straps. For a stable fit, check that neither end rocks when you press a button.';
        if(flexible){
            el('key').textContent='The animation shows how to ease the corners apart and lift the Dot. Actual flex depends on the print.';
            pose(apart ? .5 : 0);
            pause();
        }else draw();
    }
    function draw(){
        const width=canvas.clientWidth,height=canvas.clientHeight;
        if(!width||!height||!span)return;
        const ratio=width/height,half=span/2/zoom*Math.max(1,1.32/ratio);
        const ratioLimit=Math.min(2,window.devicePixelRatio);
        if(renderer.getPixelRatio()!==ratioLimit)renderer.setPixelRatio(ratioLimit);
        if(canvas.width!==Math.floor(width*ratioLimit)||canvas.height!==Math.floor(height*ratioLimit))
            renderer.setSize(width,height,false);
        Object.assign(camera,{left:-half*ratio,right:half*ratio,top:half,bottom:-half});
        camera.position.set(1250*Math.sin(yaw)*Math.cos(pitch),-1250*Math.cos(yaw)*Math.cos(pitch),center+1250*Math.sin(pitch));
        camera.lookAt(0,0,center);
        camera.updateProjectionMatrix();
        renderer.render(scene,camera);
    }
    function turn(x,y){
        yaw-=x;
        pitch=T.MathUtils.clamp(pitch+y,trayOnly||dotOnly?-1.55:-.25,1.55);
        draw();
    }
    function scale(f){zoom=T.MathUtils.clamp(zoom*f,.45,2.5);draw();}
    function resetCamera(){
        yaw=dotOnly ? .75 : flexible ? -2.35 : trayOnly ? .78 : .98;
        pitch=dotOnly ? .54 : flexible ? .8 : trayOnly ? .42 : .55;
        zoom=1;
    }
    function chooseView(mode){
        if(trayOnly!==(mode==='tray') || dotOnly!==(mode==='dot')){
            dotOnly=mode==='dot';
            trayOnly=mode==='tray';
            resetCamera();
        }
        apart=mode==='apart';
        build();
    }
    // Show the part being measured without moving the camera on every keystroke.
    function showStep(step){
        const openFit=step==='fit' && el('open').checked;
        const mode=step==='body' || step==='review' || openFit?'tray':step==='fit'?'apart':'together';
        chooseView(mode);
        resetCamera();
        if(mode==='tray'){pitch=1.14;yaw=.22;zoom=1.03;}
        draw();
    }
    viewer.addEventListener('mountstage',e=>showStep(e.detail));
    for(const mode of ['apart','together','dot','tray'])el(mode).onclick=()=>chooseView(mode);
    const angles={
        top:[Math.PI,'The two rows of ten sockets face out. Check the module housing and cable bend as well as the pins.'],
        left:[-Math.PI/2,'Keep the speaker grille and microSD slot clear. Allow space to push the card in and release it.'],
        right:[Math.PI/2,'Keep the black infrared window and its line of sight unobstructed.'],
        usb:[0,'Check the full width of the USB-C plug and leave the microphone hole on its right clear.']
    };
    for(const button of el('views').children)button.onclick=()=>{
        const [angle,note]=angles[button.dataset.edge];
        for(const b of el('views').children)b.setAttribute('aria-pressed',String(b===button));
        el('edge').textContent=note;
        yaw=angle;pitch=.21;zoom=1.14;
        draw();
        if(canvas.getBoundingClientRect().top<60)viewer.scrollIntoView({block:'start'});
    };
    el('inspect').onclick=()=>{
        chooseView('tray');
        viewer.scrollIntoView({block:'start'});
        canvas.focus({preventScroll:true});
    };
    el('in').onclick=()=>scale(1.18);
    el('out').onclick=()=>scale(1/1.18);
    el('reset').onclick=()=>{
        el('edge').textContent='';
        for(const btn of el('views').children)btn.setAttribute('aria-pressed','false');
        resetCamera();draw();
    };
    canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=e;};
    canvas.onlostpointercapture=()=>{drag=null;};
    canvas.onpointermove=e=>{
        if(!drag||drag.pointerId!==e.pointerId)return;
        turn((e.clientX-drag.clientX)*.01,(e.clientY-drag.clientY)*.01);
        drag=e;
    };
    canvas.onkeydown=e=>{
        const actions={ArrowUp:()=>turn(0,.14),ArrowDown:()=>turn(0,-.14),ArrowLeft:()=>turn(.14,0),ArrowRight:()=>turn(-.14,0),'+':()=>scale(1.18),'-':()=>scale(1/1.18)};
        if(actions[e.key]){e.preventDefault();actions[e.key]();}
    };
    viewer.addEventListener('assemblychange',build);
    new ResizeObserver(draw).observe(canvas);
    new MutationObserver(build).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    canvas.addEventListener('webglcontextlost',()=>{viewer.hidden=true;el('inspect').hidden=true;fallback();});
    build();
    const current=el('form').dataset.active;
    if(current && current!=='tube')showStep(current);
}
