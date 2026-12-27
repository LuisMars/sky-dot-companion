// SPDX-License-Identifier: GPL-3.0-only
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');

// Parse the data section, as mcp/server.mjs does for the catalog.
const read=name=>{
    const data=readFileSync(path.join(__dirname,'../docs',name+'.js'),'utf8').trim(),start='const '+name+'=';
    return JSON.parse(data.slice(data.indexOf(start)+start.length,-1));
};
const catalog=read('catalog'),sizes=read('sizes');
const size=name=>sizes[catalog.findIndex(row=>row[0]===name)];
const near=(name,value,tolerance)=>assert(Math.abs(size(name)-value)<=tolerance,name+' is '+size(name));

assert.equal(catalog.length,9761);
assert.equal(sizes.length,catalog.length);
near('M31',111,2);
near('M33',48,1);
near('M42',73,1);
catalog.forEach((row,i)=>{if(row[2]===0)assert.equal(sizes[i],0,row[0]);});
console.log('sizes ok');
