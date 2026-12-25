// SPDX-License-Identifier: GPL-3.0-only
// One optional GATT session per tab. Keep the selection scoped to this tab.
// Never start a transfer here, including when a link comes back.
'use strict';
function makeDotLink(uuid,changed){
    let selected=null, link=null, pending=false, generation=0, active=null;
    const key='sky-dot:device:'+new URL('./',location.href).pathname;
    // Some browsers can return a previously authorised device after a reload.
    // Finding it does not mean it is nearby. Reconnecting still takes a tap.
    async function restore(){
        if(typeof navigator.bluetooth?.getDevices!=='function')return;
        const ticket=generation;
        try{
            const id=sessionStorage.getItem(key);
            if(!id)return;
            const devices=await navigator.bluetooth.getDevices();
            if(ticket!==generation || selected || pending || active)return;
            selected=devices.find(device=>device.id===id) || null;
            if(selected)changed();
            else sessionStorage.removeItem(key);
        }catch{/* The device chooser still works when storage is disabled. */}
    }
    const choose=()=>navigator.bluetooth.requestDevice({filters:[{services:[uuid(0)]}]});
    const close=device=>{
        if(device?.gatt?.connected)device.gatt.disconnect();
    };
    function dropped(){
        link=null;
        changed();
    }
    function forget(keepSelection=false){
        if(!keepSelection)try{sessionStorage.removeItem(key);}catch{}
        generation++;
        pending=false;
        selected?.removeEventListener('gattserverdisconnected',dropped);
        close(selected);
        selected=link=null;
        changed();
    }
    async function discover(device){
        const server=await device.gatt.connect();
        const service=await server.getPrimaryService(uuid(0));
        const send=await service.getCharacteristic(uuid(1));
        const reply=await service.getCharacteristic(uuid(2));
        return {device,send,reply};
    }
    async function connect(){
        if(pending || active || link)return;
        const ticket=++generation;
        pending=true;
        changed();
        let device;
        try{
            device=selected || await choose();
            if(ticket!==generation)return;
            const connected=await discover(device);
            if(ticket!==generation){close(device);return;}
            if(!device.gatt.connected)throw Error('Disconnected');
            selected=device;
            if(device.id && typeof navigator.bluetooth.getDevices==='function'){
                try{sessionStorage.setItem(key,device.id);}catch{}
            }
            selected.addEventListener('gattserverdisconnected',dropped);
            link=connected;
        }catch(error){
            close(device);
            if(ticket===generation)throw error;
        }finally{
            if(ticket===generation){
                pending=false;
                changed();
            }
        }
    }
    async function acquire(){
        if(pending || active)throw Error('Bluetooth is busy');
        if(selected){
            if(!link || !selected.gatt.connected){
                dropped();
                throw Error('Reconnect the Dot');
            }
            active=selected;
            return link;
        }
        const ticket=++generation;
        const device=await choose();
        if(ticket!==generation)throw Error('Cancelled');
        active=device;
        const once=await discover(device);
        if(ticket!==generation){close(device);throw Error('Cancelled');}
        return once;
    }
    function release(interrupted){
        // A dropped request may still be awaiting confirmation on the Dot.
        // Closing the link cancels the pending review on supported firmware.
        if(active && (interrupted || active!==selected))close(active);
        active=null;
    }
    window.addEventListener('pagehide',()=>{
        release(true);
        forget(true);
    });
    return {
        restore,connect,forget,acquire,release,
        get pending(){return pending;},
        get connected(){return !!link && !!selected?.gatt.connected;},
        get device(){return selected;}
    };
}
