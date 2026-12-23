// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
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
    assert.equal((await client.listTools()).tools.length,3);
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
