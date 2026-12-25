// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import Equipment from '../docs/equipment.js';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
const client=new Client({name:'catalog-test',version:'1.0.0'});
const io=new StdioClientTransport({command:process.execPath,args:[fileURLToPath(new URL('server.mjs',import.meta.url))]});
const call=(name,args)=>client.callTool({name,arguments:args});
async function result(name,args){
    const r=await call(name,args);
    assert(!r.isError,r.content[0].text);
    return JSON.parse(r.content[0].text);
}
try{
    await client.connect(io);
    const tools=(await client.listTools()).tools;
    assert.equal(tools.length,4);
    assert.equal(tools.find(t=>t.name==='build_sky_equipment').inputSchema.properties.telescopes.maxItems,3);
    assert.deepEqual(JSON.parse(readFileSync(new URL('../docs/equipment.schema.json',import.meta.url))),Equipment.schema);
    const scope={slot:2,name:'Travel',apertureMm:90,focalLengthMm:625,eyepieceSlot:3};
    const lens={slot:3,name:'Wide',focalLengthMm:12.3,apparentFieldDeg:62,fieldStopMm:11.2};
    const gear={version:1,activeScope:2,fieldRing:true,telescopes:[scope],eyepieces:[lens]};
    const response=await result('build_sky_equipment',gear);
    assert.deepEqual(response.equipment,gear);
    assert.deepEqual(JSON.parse(decodeURIComponent(new URL(response.reviewUrl).hash.slice(11))),gear);
    assert.equal(new URL(response.reviewUrl).search,'?gear=1');
    const travelKit={...gear,telescopes:[{...scope,barlowFactor:2.5,barlowInUse:true,barlowName:"Short",holderMm:50.8,barlowBarrelMm:50.8,barlowHolderMm:31.75}],
        eyepieces:[{...lens,includeInSuggestions:false,barrelMm:31.75}]};
    const travelReview=await result('build_sky_equipment',travelKit);
    assert.deepEqual(travelReview.equipment,travelKit);
    assert.deepEqual(JSON.parse(decodeURIComponent(new URL(travelReview.reviewUrl).hash.slice(11))),travelKit);
    await result('build_sky_equipment',{version:1,telescopes:[],eyepieces:[lens]});
    const partial={version:1,telescopes:[{slot:2,apertureMm:90,focalLengthMm:625,barlowFactor:2}],eyepieces:[]};
    assert.deepEqual((await result('build_sky_equipment',partial)).equipment,partial);
    for(const bad of [{version:2},{site:[1,2]},{telescopes:[scope,scope]},{telescopes:[],eyepieces:[]},
        {telescopes:[{...scope,barlowFactor:5.1}]},{eyepieces:[{...lens,barrelMm:27}]},
        {telescopes:[{...scope,eyepieceSlot:0}]},
        {eyepieces:[{...lens,slot:0}]},{eyepieces:[{...lens,focalLengthMm:10.15}]},
        {telescopes:[{...scope,apertureMm:1001}]},{eyepieces:[{...lens,name:'a'.repeat(41)}]},
        {eyepieces:[{...lens,fieldStopMm:0,focalLengthMm:80,apparentFieldDeg:120}],telescopes:[{...scope,focalLengthMm:100}]}]){
        assert((await call('build_sky_equipment',{...gear,...bad})).isError,JSON.stringify(bad));
    }
    console.log('Equipment schema, partial updates, review links, invalid slots and field limits passed');
    assert.equal((await result('search_sky_catalog',{query:'NGC 1976'}))[0].name,'M42');
    const choices=await result('suggest_observing_targets',{latitude:40.42,longitude:-3.7,startUTC:'2026-12-23T23:00:00Z',sky:'city'});
    assert(choices.some(p=>p.name==='M45') && choices.every(p=>p.type!=='Galaxy' && p.peak>=20));
    const {reviewUrl}=await result('build_sky_plan',{targets:['Pleiades','M 42','Sirius']});
    assert.deepEqual(JSON.parse(decodeURIComponent(new URL(reviewUrl).hash.slice(6))),['M45','M42','Sirius']);
    for(const targets of [['unknown 22'],['M42','NGC1976'],['HIP55203'],Array(33).fill('M42')])
        assert((await call('build_sky_plan',{targets})).isError);
    console.log('MCP catalog, visibility, review links and invalid targets passed');
    console.log(reviewUrl);
}finally{await client.close();}
