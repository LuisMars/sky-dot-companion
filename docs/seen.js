// SPDX-License-Identifier: GPL-3.0-only
// Objects already seen: logbook entries under any name, plus marks kept apart as catalog names.
'use strict';
function makeSeen(planner,readJournal,storage,key){
    const resolve=name=>{try{return planner.resolve([name])[0];}catch{return null;}};
    // An empty search lists every object in catalog order.
    let catalogNames;
    const nameOf=id=>(catalogNames??=planner.search('',Infinity))[id]?.name;
    // Throws only if storage itself does. Unknown names stay: a later catalog may have them.
    function parse(){
        const raw=storage.getItem(key);
        try{
            const value=JSON.parse(raw);
            return Array.isArray(value)?value.filter(n=>typeof n==='string' && n.trim() && n.length<=80):[];
        }catch{return [];}
    }
    function marks(){
        try{return parse();}catch{return [];}
    }
    function change(edit){
        try{
            storage.setItem(key,JSON.stringify(edit(parse())));
            return true;
        }catch{return false;}
    }
    // A name shared by two objects cannot be stored. Backups hold up to 10,000 marks.
    function mark(id){
        const name=nameOf(id);
        return !!name && resolve(name)===id && change(list=>{
            if(list.includes(name))return list;
            if(list.length>=10000)throw Error('Too many marks');
            return [...list,name];
        });
    }
    // An unknown id would match every name which does not resolve.
    const unmark=id=>!!nameOf(id) && change(list=>list.filter(name=>resolve(name)!==id));
    function known(names){
        const found=new Set(names.map(resolve));
        found.delete(null);
        return found;
    }
    // Objects with a logbook entry, which no unmark can hide.
    function logged(){
        try{return known(readJournal().map(e=>e.name));}catch{return new Set();}
    }
    const ids=()=>new Set([...known(marks()),...logged()]);
    return {ids,mark,unmark,marks,logged};
}
if(typeof module!=='undefined')module.exports=makeSeen;
