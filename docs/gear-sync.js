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
        const barlows=kit.scopes.map(barlowByte);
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
            scopeNames:names.slice(0,3),lensNames:names.slice(3)}));
    }
    function frame(id,op,offset=0,bytes=null){
        const chunk=bytes?.subarray(offset,offset+part);
        const packet=new DataView(new ArrayBuffer(op===1?10+chunk.length:op===2?8:6));
        packet.setUint8(0,4);packet.setUint8(1,op);packet.setUint32(2,id,true);
        if(op===1 || op===2)packet.setUint16(6,offset,true);
        if(op===1){
            packet.setUint16(8,bytes.length,true);
            new Uint8Array(packet.buffer,10).set(chunk);
        }
        return packet;
    }
    async function exchange(id,bytes,send,reply,report,outcomes){
        const tag=id.toString(16).padStart(8,'0');
        async function command(op,offset,expected){
            await send.writeValueWithResponse(frame(id,op,offset,bytes));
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
        await command(0,0,'ready');
        let offset=0,data;
        do{
            report('Reading equipment…');
            const [,size,hex]=await command(2,offset,'data');
            const total=Number(size);
            if(!Number.isInteger(total) || total<48 || total>max || (data && data.length!==total) ||
               !hex || !/^[0-9a-f]+$/.test(hex) || hex.length!==Math.min(total-offset,part)*2)invalid();
            if(!data)data=new Uint8Array(total);
            for(let i=0;i<hex.length;i+=2)data[offset++]=parseInt(hex.slice(i,i+2),16);
        }while(offset<data.length);
        const doc=decode(data);
        await command(3,0,'done');
        return doc;
    }
    return {encode,decode,frame,exchange,barlowByte};
})(typeof module==='undefined'?Equipment:require('./equipment.js'));
if(typeof module!=='undefined')module.exports=GearSync;
