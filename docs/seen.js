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
    function mark(id){
        const name=nameOf(id);
        return !!name && change(list=>list.includes(name)?list:[...list,name]);
    }
    const unmark=id=>change(list=>list.filter(name=>resolve(name)!==id));
    function ids(){
        let log=[];
        try{log=readJournal();}catch{}
        const found=new Set([...marks(),...log.map(e=>e.name)].map(resolve));
        found.delete(null);
        return found;
    }
    return {ids,mark,unmark,marks};
}
if(typeof module!=='undefined')module.exports=makeSeen;
