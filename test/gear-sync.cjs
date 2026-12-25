// SPDX-License-Identifier: GPL-3.0-only
// Test the wire codec without a browser or Bluetooth adapter.
const assert=require('node:assert/strict');
const Equipment=require('../docs/equipment.js');
const {encode,decode,frame,exchange}=require('../docs/gear-sync.js');
const kit={active:1,ring:true,scopes:[[110,600,0],[90,625,2],[145,880,3]],
    lenses:[[24.1,70,21.2],[32,50,0],[12.5,62,11],[6.3,68,0]],
    scopeNames:['Wide','Viaje 🌒','星'.repeat(40)],lensNames:['Gran campo','A','Ø 12.5','Luna']};
for(const name of ['', '星'.repeat(40)]){
    const fixture={...kit,scopeNames:Array(3).fill(name),lensNames:Array(4).fill(name)};
    const bytes=encode(fixture);
    assert.equal(bytes.length,name?888:48);
    assert.deepEqual(decode(bytes),Equipment.backup(fixture,false));
}
const complete={...kit,scopes:[[110,600,0,1.5,true],[90,625,2,2,false],[145,880,3,3,true]],
    lenses:[[24.1,70,21.2],[32,50,0,false],[12.5,62,11],[6.3,68,0]]};
const extended=encode(complete);
assert.deepEqual(decode(extended),Equipment.backup(complete,false));
assert.deepEqual([...extended.slice(-4)],[143,20,158,2]);
assert.throws(()=>decode(extended.slice(0,-1)));
assert.throws(()=>encode({...kit,scopes:[[110,600,0,5.1,true],...kit.scopes.slice(1)]}));
assert(!Equipment.compare(complete,'find').some(v=>v.index===1));
assert(!Equipment.compare(kit,'detail').some(v=>v.multiplier!==1));
assert(!Equipment.compare({...kit,lenses:kit.lenses.map(l=>[...l,false])},'find').length);
// Physical interfaces are checked for each optical path independently.
// The device still gets only its native slots and the Barlow factor/state.
const fitted=Equipment.merge(complete,{version:1,
    telescopes:[{slot:2,apertureMm:90,focalLengthMm:625,holderMm:50.8,barlowName:'Reducer',
        barlowBarrelMm:50.8,barlowHolderMm:31.75}],
    eyepieces:[{slot:3,focalLengthMm:12.5,apparentFieldDeg:62,fieldStopMm:11,barrelMm:31.75}]});
assert.deepEqual(encode(fitted),extended);
assert.deepEqual(Equipment.merge(fitted,decode(extended)),fitted);
assert.deepEqual(Equipment.merge(kit,Equipment.backup(fitted)),fitted);
const pairings=Equipment.compare(fitted,'detail').filter(v=>v.index===2);
assert.deepEqual(pairings.map(v=>[v.multiplier,v.equivalentMm,v.mag,v.fit]),[
    [2,6.25,100,'match'],[1.5,12.5/1.5,75,'unknown'],[3,12.5/3,150,'unknown']]);
assert.equal(Equipment.barrelFit({holderMm:31.75},{barrelMm:31.75},false),'match');
assert.equal(Equipment.barrelFit({holderMm:31.75},{barrelMm:31.75},true),'unknown');
assert.equal(Equipment.barrelFit({holderMm:31.75,barlowBarrelMm:50.8},{},true),'mismatch');
assert.throws(()=>Equipment.merge(kit,{version:1,telescopes:[{slot:2,apertureMm:90,focalLengthMm:625,barlowName:'2x'}],eyepieces:[]}));
const removed=Equipment.merge(fitted,{version:1,telescopes:[{slot:2,apertureMm:90,focalLengthMm:625,barlowFactor:1,barlowInUse:false}],eyepieces:[]});
assert.deepEqual(removed.fit.telescopes[1],{holderMm:50.8});
console.log('Barrel paths, separate combinations, backup and unchanged Dot transfer passed');
const bytes=encode(kit);
assert.deepEqual(decode(bytes),Equipment.backup(kit,false));
assert.throws(()=>decode(bytes.slice(0,-1)));
assert.throws(()=>decode(new Uint8Array([...bytes,0])));
for(const [at,value] of [[0,3],[1,2],[6,4],[41,121],[42,0],[43,255]]){
    const broken=bytes.slice();broken[at]=value;
    assert.throws(()=>decode(broken));
}
const id=0x12345678;
assert.deepEqual([...new Uint8Array(frame(id,0).buffer)],[4,0,120,86,52,18]);
assert.equal(frame(id,1,0,bytes).byteLength,90);
assert.equal(frame(id,2,80).getUint16(6,true),80);
async function read(replies){
    const sent=[];
    const send={async writeValueWithResponse(v){sent.push(v.getUint8(1));}};
    const reply={async readValue(){assert(replies.length);return new TextEncoder().encode(replies.shift());}};
    const doc=await exchange(id,null,send,reply,()=>{},{declined:'Declined'});
    return {sent,doc};
}
(async()=>{
    const replies=['deadcafe ready','12345678 review','12345678 ready'];
    for(let i=0;i<bytes.length;i+=80){
        const hex=Buffer.from(bytes.subarray(i,i+80)).toString('hex');
        replies.push('12345678 data '+i+' '+bytes.length+' '+hex);
    }
    replies.push('12345678 done');
    const {sent,doc}=await read(replies);
    assert.deepEqual(sent,[0,...Array(Math.ceil(bytes.length/80)).fill(2),3]);
    assert.deepEqual(doc,Equipment.backup(kit,false));
    await assert.rejects(read(['12345678 declined']),/Declined/);
    await assert.rejects(read(['12345678 invalid']),/00.00.14/);
    await assert.rejects(read(['12345678 ready','12345678 data 0 48 ff']),/Incomplete/);
    console.log('Equipment wire limits, matching replies, invalid frames and refusal passed');
})().catch(err=>{console.error(err);process.exitCode=1;});
const sparse=Equipment.merge(fitted,{version:1,telescopes:[],eyepieces:[],clearTelescopes:[2],clearEyepieces:[1,3]});
assert.equal(sparse.active,0);
assert.deepEqual(sparse.scopes[0].slice(0,3),[110,600,1]);
assert.equal(sparse.scopes[1],null);
assert(!Equipment.compare(sparse,'find').some(v=>[0,2].includes(v.index)));
const file=Equipment.backup(sparse);
assert.deepEqual(file.clearTelescopes,[2]);
assert.deepEqual(file.clearEyepieces,[1,3]);
assert.deepEqual(Equipment.merge(fitted,file),sparse);
assert.throws(()=>encode(sparse),/Full sync/);
assert.throws(()=>Equipment.validate({...file,clearTelescopes:[1]}));
assert.throws(()=>Equipment.validate({...file,clearEyepieces:[1,1]}));
console.log('Vacant slots, optics, backup restoration and full sync protection passed');
