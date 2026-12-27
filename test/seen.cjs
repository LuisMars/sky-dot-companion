// SPDX-License-Identifier: GPL-3.0-only
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const makePlanner=require('../docs/planner.js');
const makeSeen=require('../docs/seen.js');

const data=readFileSync(path.join(__dirname,'../docs/catalog.js'),'utf8').trim();
const rows=JSON.parse(data.slice(data.indexOf('const catalog=')+'const catalog='.length,-1));
const planner=makePlanner(rows);
const id=name=>planner.resolve([name])[0];
const m42=id('M42'),m31=id('M31');
const key='test:seen';

function fixture(log=[],stored){
    const items=new Map(stored===undefined?[]:[[key,stored]]);
    let writes=0;
    const storage={getItem:k=>items.get(k)??null,setItem:(k,v)=>{writes++;items.set(k,v);}};
    return {seen:makeSeen(planner,()=>log,storage,key),log,items,writes:()=>writes};
}
const ids=f=>[...f.seen.ids()];
const entry=name=>({name,note:'',utc:''});

// A logbook entry under any name hides the object. Custom and ambiguous names are ignored.
for(const name of ['Orion Nebula','NGC1976','m 42'])assert.deepEqual(ids(fixture([entry(name)])),[m42],name);
assert.deepEqual(ids(fixture([entry('My garden gnome'),entry(''),entry('x'.repeat(200)),entry('M31')])),[m31]);

// Marks are stored as catalog names and never touch the logbook.
let f=fixture();
assert.deepEqual(f.seen.marks(),[]);
assert.equal(f.seen.mark(m42),true);
assert.equal(f.seen.mark(m42),true);
assert.deepEqual(f.seen.marks(),[rows[m42][0]]);
assert.equal(f.items.get(key),JSON.stringify([rows[m42][0]]));
assert.deepEqual(ids(f),[m42]);
assert.deepEqual(f.log,[]);
assert.equal(f.seen.unmark(m42),true);
assert.deepEqual(f.seen.marks(),[]);
assert.deepEqual(ids(f),[]);
assert.equal(f.seen.mark(rows.length),false);
assert.deepEqual(f.seen.marks(),[]);

// The logbook's objects are known apart from the marks.
f=fixture([entry('Orion Nebula'),entry('gnome')]);
f.seen.mark(m31);
assert.deepEqual([...f.seen.logged()],[m42]);

// Unmarking a logged object leaves it seen.
f=fixture([entry('M42')]);
f.seen.mark(m42);
f.seen.unmark(m42);
assert.deepEqual(ids(f),[m42]);
assert.equal(f.log.length,1);

// Unmarking removes every stored name of that object and keeps names from a later catalog.
f=fixture([],JSON.stringify(['Orion Nebula','Future Object',rows[m31][0]]));
f.seen.unmark(m42);
assert.deepEqual(f.seen.marks(),['Future Object',rows[m31][0]]);

// Invalid entries are dropped on reading, without rewriting the stored value.
const mixed=JSON.stringify([rows[m42][0],'',' ',5,null,{},'x'.repeat(81),'Future Object']);
f=fixture([],mixed);
assert.deepEqual(f.seen.marks(),[rows[m42][0],'Future Object']);
assert.deepEqual(ids(f),[m42]);
assert.equal(f.writes(),0);
assert.equal(f.items.get(key),mixed);
for(const bad of ['not json','{}','"M42"','null'])assert.deepEqual(ids(fixture([],bad)),[],bad);

// Broken storage gives an empty set; an unreadable logbook still returns the marks.
const fail=()=>{throw Error('blocked');};
const broken=makeSeen(planner,fail,{getItem:fail,setItem:fail},key);
assert.deepEqual([...broken.ids()],[]);
assert.deepEqual(broken.marks(),[]);
assert.equal(broken.mark(m42),false);
assert.equal(broken.unmark(m42),false);
const unreadable=makeSeen(planner,fail,{getItem:()=>JSON.stringify([rows[m42][0]])},key);
assert.deepEqual([...unreadable.ids()],[m42]);
// A full storage reports failure.
assert.equal(makeSeen(planner,()=>[],{getItem:()=>null,setItem:fail},key).mark(m42),false);
// A read that fails never leads to a write over the stored marks.
let written=false;
const unread=makeSeen(planner,()=>[],{getItem:fail,setItem:()=>{written=true;}},key);
assert.equal(unread.mark(m42),false);
assert.equal(written,false);
// A name shared by two objects cannot say which one was seen.
const twins=rows.flatMap(([name],i)=>name==='HIP55203'?[i]:[]);
assert.equal(twins.length,2);
for(const twin of twins){
    f=fixture();
    assert.equal(f.seen.mark(twin),false);
    assert.equal(f.writes(),0);
}

// An unknown id never deletes stored names which do not resolve.
for(const unknown of [null,undefined,-1,rows.length]){
    f=fixture([],JSON.stringify(['Future Object','HIP55203',rows[m31][0]]));
    assert.equal(f.seen.unmark(unknown),false,String(unknown));
    assert.equal(f.writes(),0);
}

// Backups hold up to 10,000 marks.
f=fixture([],JSON.stringify(Array.from({length:10000},(_,i)=>'Object '+i)));
assert.equal(f.seen.mark(m42),false);
assert.equal(f.writes(),0);
f=fixture([],JSON.stringify(Array.from({length:9999},(_,i)=>'Object '+i)));
assert.equal(f.seen.mark(m42),true);
assert.equal(f.seen.marks().length,10000);
console.log('Seen names, marks, undo, invalid entries and broken storage passed.');
