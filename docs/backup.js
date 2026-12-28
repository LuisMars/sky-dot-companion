// SPDX-License-Identifier: GPL-3.0-only
// Only saved observing data crosses the file boundary. Never export browser or pairing state.
(()=>{
    const sitesKey=storageKey+':sites',seenKey=storageKey+':seen',keys=[logKey,storageKey,gearKey,sitesKey,seenKey];
    const raw=()=>keys.map(key=>localStorage.getItem(key));
    const maxBytes=16*1024*1024;
    function check(ok){if(!ok)throw Error('Invalid backup');}
    // Seen marks are catalog names. Unreadable or invalid stored entries are left out.
    const isMark=n=>typeof n==='string' && !!n.trim() && n.length<=80;
    function readSeen(){
        const raw=localStorage.getItem(seenKey);
        try{
            const value=JSON.parse(raw);
            return Array.isArray(value)?value.filter(isMark):[];
        }catch{return [];}
    }
    function validate(data){
        check(data?.format==='sky-dot' && data.version===1 && typeof data.created==='string' && Number.isFinite(Date.parse(data.created)));
        check(Array.isArray(data.log) && data.log.every(e=>typeof e?.name==='string' && e.name.trim() &&
            typeof e.note==='string' && typeof e.utc==='string' && (!e.utc || Number.isFinite(Date.parse(e.utc))) &&
            (e.setup===undefined || typeof e.setup==='string') && (e.source===undefined || e.source==='kode-dot')));
        check(validateLists(data.plans).every(currentList));
        if(data.sites!==undefined)check(Array.isArray(data.sites) && data.sites.every(s=>
            typeof s?.name==='string' && s.name.trim() && s.name.length<=40 &&
            (s.current===undefined || typeof s.current==='boolean') &&
            Array.isArray(s.point) && s.point.length===2 &&
            s.point.every((v,i)=>Number.isInteger(v) && Math.abs(v)<=(i?18000:9000)) &&
            (s.sky===undefined || isSky(s.sky)) && (s.bortle===undefined || isBortle(s.bortle))));
        if(data.seen!==undefined)check(Array.isArray(data.seen) && data.seen.length<=10000 && data.seen.every(isMark));
        if(data.gear!==null){
            Equipment.validate(data.gear);
            for(const [group,clear,size] of [['telescopes','clearTelescopes',3],['eyepieces','clearEyepieces',4]]){
                check(data.gear[group].length+(data.gear[clear]?.length || 0)===size);
            }
            Equipment.merge(defaults,data.gear);
        }
        return data;
    }
    function snapshot(includeSites){
        const gear=JSON.parse(localStorage.getItem(gearKey));
        const doc=validate({format:'sky-dot',version:1,created:new Date().toISOString(),
            log:readJournal(),plans:readLists(),seen:readSeen(),gear:gear?Equipment.backup(gear):null,
            ...(includeSites?{sites:JSON.parse(localStorage.getItem(sitesKey)??'[]')}:{})});
        check(new Blob([JSON.stringify(doc)]).size<=maxBytes);
        return doc;
    }
    const filename=doc=>'sky-dot-'+doc.created.replace(/[:.]/g,'-')+'-'+crypto.randomUUID().slice(0,8)+'.json';
    const message=s=>$('restoreMessage').textContent=s;
    $('saveBackup').onclick=()=>{
        try{
            const data=snapshot($('backupSites').checked);
            downloadJSON(filename(data),data,0);
        }catch{message('Could not read all saved data. Check browser storage.');}
    };

    // Merge only new entries. Never replace local gear, names or notes.
    let pending;
    function clearReview(){
        pending=null;
        $('confirmRestore').hidden=true;
        $('backupFile').value='';
    }
    function additions(existing,incoming,key){
        const known=new Set(existing.map(key));
        return incoming.filter(item=>{
            if(known.has(key(item)))return false;
            known.add(key(item));
            return true;
        });
    }
    function preview(doc){
        const before=raw(),local=snapshot(doc.sites!==undefined);
        const byName=item=>item.name.trim().toLowerCase();
        const log=additions(local.log,doc.log,observationKey);
        const plans=additions(local.plans,doc.plans,byName);
        const sites=additions(local.sites || [],doc.sites || [],byName);
        if(local.sites?.length)for(const site of sites)delete site.current;
        const seen=additions(local.seen,doc.seen || [],name=>name);
        check(local.seen.length+seen.length<=10000);
        const gear=doc.gear && !local.gear && !gearDirty?Equipment.merge(defaults,doc.gear):null;
        const changes=new Map();
        if(log.length)changes.set(logKey,[...log,...local.log]);
        if(plans.length)changes.set(storageKey,[...local.plans,...plans]);
        if(gear)changes.set(gearKey,gear);
        if(seen.length)changes.set(seenKey,[...local.seen,...seen]);
        if(sites.length)changes.set(sitesKey,[...local.sites,...sites]);
        const count=(items,label)=>items.length+' '+label+(items.length===1?'':'s');
        pending={before,changes};
        $('confirmRestore').hidden=!changes.size;
        message(new Date(doc.created).toLocaleString()+' · '+(changes.size?
            'Add '+count(log,'observation')+', '+count(plans,'plan')+', '+count(sites,'site')+(seen.length?', '+count(seen,'seen object'):'')+(gear?' and saved gear':'')+'.':
            'Nothing new to add.')+' Existing entries and gear stay unchanged.'+
            (doc.gear && !gear?' Skipped gear because this browser already has equipment or edits.':''));
    }
    $('readBackup').onclick=()=>{clearReview();message('');$('backupFile').click();};
    $('backupFile').onchange=async()=>{
        const file=$('backupFile').files[0];
        if(!file)return;
        try{
            check(file.size<=maxBytes);
            const doc=validate(JSON.parse(await file.text()));
            if($('backupFile').files[0]===file)preview(doc);
        }catch{clearReview();message('Cannot restore this file. Choose a valid Sky Dot backup up to 16 MB.');}
    };
    $('confirmRestore').onclick=async()=>{
        const review=pending;
        if(!review)return;
        $('confirmRestore').disabled=true;
        function commit(){
            if(pending!==review)return;
            const {before,changes}=review;
            clearReview();
            if(raw().some((v,i)=>v!==before[i]) || (changes.has(gearKey) && gearDirty)){
                message('Saved data changed. Choose the file again to review.');return;
            }
            const written=[];
            try{
                for(const [key,value] of changes){
                    localStorage.setItem(key,JSON.stringify(value));
                    written.push(key);
                }
            }catch{
                for(const key of written.reverse()){
                    const old=before[keys.indexOf(key)];
                    if(old===null)localStorage.removeItem(key);
                    else localStorage.setItem(key,old);
                }
                message('Not enough browser storage. No changes saved.');
                return;
            }
            if(changes.has(gearKey)){kit=loadKit();resetSync();showGear();}
            if(changes.has(sitesKey)){renderPlaces();if(!site)restorePlace();}
            renderLog();
            window.dispatchEvent(new Event('sky-save'));
            message('Restored to this browser. Your Dot is unchanged.');
        }
        try{
            if(navigator.locks)await navigator.locks.request(logKey,commit);
            else commit();
        }catch{message('Restore interrupted. Check saved items before trying again.');}
        finally{$('confirmRestore').disabled=false;}
    };
    $('openBackup').onclick=()=>{message('');$('backupDialog').showModal();};
    $('backupDialog').onclose=clearReview;
    if(route.get('backup')==='1' && view==='journal')$('openBackup').click();

    if(!window.showDirectoryPicker || !window.indexedDB)return;
    const db=new Promise((resolve,reject)=>{
        const request=indexedDB.open('sky-dot-backups',1);
        request.onupgradeneeded=()=>request.result.createObjectStore('folders');
        request.onsuccess=()=>resolve(request.result);
        request.onerror=()=>reject(request.error);
    });
    async function settings(value){
        const database=await db;
        return new Promise((resolve,reject)=>{
            const tx=database.transaction('folders',value===undefined?'readonly':'readwrite');
            const table=tx.objectStore('folders');
            const op=value===undefined?table.get(storageKey):value?table.put(value,storageKey):table.delete(storageKey);
            tx.oncomplete=()=>resolve(op.result);
            tx.onabort=()=>reject(tx.error);
        });
    }
    let timer,folder;
    const permission={mode:'readwrite'};
    function state(text,paused=false){
        $('folderState').textContent=text;
        $('backupHint').textContent=folder?(paused?'Backups paused. Open Backups to reconnect.':'Automatic backups · '+text):'Saved in this browser.';
        $('stopFolder').hidden=!folder;
        $('pickFolder').textContent=folder?(paused?'Reconnect':'Back up now'):'Choose folder';
        $('backupSites').disabled=!!folder;
        if(folder)$('backupSites').checked=folder.sites;
    }
    const locked=fn=>navigator.locks?navigator.locks.request(storageKey+':backup',fn):fn();
    async function write(force=false){
        folder=await settings();
        if(!folder){state('');return;}
        const {handle,sites}=folder;
        if(await handle.queryPermission(permission)!=='granted'){
            state('Allow access to '+handle.name+' to resume.',true);return;
        }
        const data=snapshot(sites);
        const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify({...data,created:null})));
        const digest=Array.from(new Uint8Array(hash)).join(',');
        if(force || folder.digest!==digest){
            const entry=await handle.getFileHandle(filename(data),{create:true});
            const stream=await entry.createWritable();
            try{await stream.write(JSON.stringify(data));await stream.close();}
            catch(e){await stream.abort().catch(()=>{});throw e;}
            folder.digest=digest;
            folder.last=data.created;
            await settings(folder);
        }
        state('Saved in '+handle.name+' · '+new Date(folder.last).toLocaleString());
    }
    const failed=()=>state('Backup failed. Check folder access, free space and saved data.',true);
    function schedule(){
        clearTimeout(timer);
        timer=setTimeout(()=>{timer=null;locked(()=>write()).catch(failed);},750);
    }
    $('pickFolder').onclick=async()=>{
        $('pickFolder').disabled=true;
        try{
            const handle=folder?.handle || await window.showDirectoryPicker(permission);
            if(await handle.requestPermission(permission)!=='granted'){state('Folder access declined.',true);return;}
            await locked(async()=>{
                if(!folder)await settings({handle,sites:$('backupSites').checked});
                await write(true);
            });
        }catch(e){if(e.name!=='AbortError')failed();}
        finally{$('pickFolder').disabled=false;}
    };
    $('stopFolder').onclick=()=>locked(async()=>{
        clearTimeout(timer);
        await settings(null);
        folder=null;
        $('backupSites').checked=false;
        state('Stopped. Previous files remain in the folder.');
    }).catch(failed);
    window.addEventListener('sky-save',schedule);
    document.addEventListener('visibilitychange',()=>{
        if(document.hidden && timer){clearTimeout(timer);timer=null;locked(()=>write()).catch(failed);}
    });
    locked(()=>write()).then(()=>$('folderOptions').hidden=false).catch(()=>{
        $('folderOptions').hidden=false;
        failed();
    });
})();
