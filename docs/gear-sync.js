// SPDX-License-Identifier: GPL-3.0-only
'use strict';
// Type 4 uses the existing paired service. A request never carries a site,
// clock, plan or NFC identifier. Unknown firmware rejects the first write.
const GearSync=((Equipment)=>{
    const max=892, part=80;
    const invalid=()=>{throw Error('Incomplete or invalid equipment reply. Nothing imported.');};
    function barlowByte([,,,factor=1,inUse=false]){
        return factor>1?Math.round(factor*10)|(inUse?128:0):0;
    }
    function encode(kit){
        if(kit.scopes.includes(null) || kit.lenses.includes(null))throw Error('Full sync requires all seven slots. Send the selected setup from Gear instead.');
        Equipment.validate(Equipment.backup(kit));
        const out=new Uint8Array(max),view=new DataView(out.buffer);
        let offset=0;
        function word(n){view.setUint16(offset,Math.round(n),true);offset+=2;}
        out[offset++]=kit.active;
        out[offset++]=kit.ring?1:0;
        for(const [a,f,e] of kit.scopes){word(a);word(f);out[offset++]=e;}
        for(const [f,a,s] of kit.lenses){word(f*10);word(a);word(s*10);}
        for(const label of [...kit.scopeNames,...kit.lensNames]){
            const bytes=new TextEncoder().encode(label);
            if(bytes.length>120 || new TextDecoder().decode(bytes)!==label)throw Error('Check the equipment names.');
            out[offset++]=bytes.length;
            out.set(bytes,offset);
            offset+=bytes.length;
        }
        const barlows=kit.scopes.map((_,i)=>barlowByte(Equipment.deviceScope(kit,i)));
        const excluded=kit.lenses.reduce((n,l,i)=>l[3]===false?n|(1<<i):n,0);
        if(barlows.some(Boolean) || excluded){
            out[1]|=128;
            out.set(barlows,offset);
            offset+=3;
            out[offset++]=excluded;
        }
        return out.slice(0,offset);
    }
    function decode(data){
        if(data.length<48 || data.length>max || (data[1]&127)>1)invalid();
        const view=new DataView(data.buffer,data.byteOffset,data.byteLength);
        let offset=2;
        function word(){offset+=2;return view.getUint16(offset-2,true);}
        const scopes=Array.from({length:3},()=>[word(),word(),data[offset++]]);
        const lenses=Array.from({length:4},()=>[word()/10,word(),word()/10]);
        const names=Array.from({length:7},()=>{
            const size=data[offset++];
            if(size===undefined || size>120 || offset+size>data.length)invalid();
            const name=new TextDecoder('utf-8',{fatal:true}).decode(data.subarray(offset,offset+size));
            offset+=size;
            return name;
        });
        if(data[1]&128){
            if(offset+4!==data.length)invalid();
            for(const scope of scopes){
                const b=data[offset++],factor=b&127;
                if(b && (factor<11 || factor>50))invalid();
                if(b)scope.push(factor/10,!!(b&128));
            }
            const mask=data[offset++];
            if(mask>=16)invalid();
            lenses.forEach((lens,i)=>{if(mask&(1<<i))lens.push(false);});
        }
        if(offset!==data.length)invalid();
        return Equipment.validate(Equipment.backup({active:data[0],ring:!!(data[1]&1),scopes,lenses,
            scopeNames:names.slice(0,3),lensNames:names.slice(3)},false));
    }
    function frame(id,op,offset=0,bytes=null,optics=false){
        const chunk=bytes?.subarray(offset,offset+part);
        const packet=new DataView(new ArrayBuffer(op===1?10+chunk.length:op===2?(optics?9:8):6));
        packet.setUint8(0,4);packet.setUint8(1,op);packet.setUint32(2,id,true);
        if(op===1 || op===2)packet.setUint16(6,offset,true);
        if(op===2 && optics)packet.setUint8(8,2);
        if(op===1){
            packet.setUint16(8,bytes.length,true);
            new Uint8Array(packet.buffer,10).set(chunk);
        }
        return packet;
    }
    function decodeObserved(bytes,catalogSize){
        const fail=()=>{throw Error('Invalid observation list. Nothing imported.');};
        const stride=bytes[1]===2?13:6;
        if(bytes[0]!==76 || ![1,2].includes(bytes[1]) || bytes[2]>64 || bytes.length!==3+stride*bytes[2])fail();
        const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
        const entries=[],seen=new Set();
        for(let pos=3;pos<bytes.length;pos+=stride){
            const id=view.getUint16(pos,true),seconds=view.getUint32(pos+2,true);
            if(id>=catalogSize || seen.has(id) || (seconds && (seconds<946684800 || seconds>=4102444800)))fail();
            seen.add(id);
            const entry={id,seconds};
            if(stride===13){
                const a=view.getUint16(pos+6,true),f=view.getUint16(pos+8,true);
                const e=view.getUint16(pos+10,true),b=bytes[pos+12];
                if(a<20 || a>1000 || f<100 || f>9999 || e<10 || e>800 || (b && (b<11 || b>50)))fail();
                entry.setup=a+'/'+f+' mm · '+e/10+' mm'+(b?' · '+b/10+'× Barlow':'');
            }
            entries.push(entry);
        }
        return entries;
    }
    async function exchange(id,bytes,send,reply,report,outcomes,observedCatalogSize=0){
        const observed=observedCatalogSize>0;
        if(observed && bytes)invalid();
        const tag=id.toString(16).padStart(8,'0');
        let optics=false;
        async function command(op,offset,expected){
            await send.writeValueWithResponse(frame(id,op,offset,bytes,optics && op===2 && offset===0));
            let end=performance.now()+6000,review=false;
            while(performance.now()<end){
                await new Promise(resolve=>setTimeout(resolve,review?450:100));
                const [tx,status,...args]=new TextDecoder().decode(await reply.readValue()).split(' ');
                if(tx!==tag)continue;
                if(status==='review'){
                    if(!review){
                        end=performance.now()+65000;
                        report(bytes?'Review all slots on your Kode Dot and choose Apply or Decline.':
                            'Choose Share or Decline on your Kode Dot.');
                        review=true;
                    }
                    continue;
                }
                if(status===expected){
                    // The preceding reply may still be visible until the app handles the write.
                    if(status==='next' && +args[0]!==offset+part)continue;
                    if(status==='data' && +args[0]!==offset)continue;
                    return args;
                }
                if(status==='invalid' && observed)throw Error('Update Sky Dot to 00.00.19 or later to share observations.');
                if(status==='invalid')throw Error('Check the data and install Sky Dot 00.00.14 or later for Barlow sync.');
                if(status==='storage')throw Error('The Kode Dot could not save the equipment.');
                if(Object.hasOwn(outcomes,status))throw Error(outcomes[status]);
            }
            throw Error('Sync timed out. Check both screens before retrying.');
        }
        if(bytes){
            for(let pos=0;pos<bytes.length;pos+=part){
                report('Sending equipment… '+Math.floor(pos/bytes.length*100)+'%');
                await command(1,pos,pos+part<bytes.length?'next':'applied');
            }
            return null;
        }
        const capabilities=await command(observed?4:0,0,'ready');
        optics=observed && capabilities.includes('optics');
        let offset=0,data;
        do{
            report(observed?'Reading observations…':'Reading equipment…');
            const [,size,hex]=await command(2,offset,'data');
            const total=Number(size);
            if(!Number.isInteger(total) || total<(observed?3:48) || total>(observed?(optics?835:387):max) || (data && data.length!==total) ||
               !hex || !/^[0-9a-f]+$/.test(hex) || hex.length!==Math.min(total-offset,part)*2)invalid();
            if(!data)data=new Uint8Array(total);
            for(let i=0;i<hex.length;i+=2)data[offset++]=parseInt(hex.slice(i,i+2),16);
        }while(offset<data.length);
        const doc=observed?decodeObserved(data,observedCatalogSize):decode(data);
        await command(3,0,'done');
        return doc;
    }
    return {encode,decode,decodeObserved,frame,exchange,barlowByte};
})(typeof module==='undefined'?Equipment:require('./equipment.js'));
if(typeof module!=='undefined')module.exports=GearSync;
