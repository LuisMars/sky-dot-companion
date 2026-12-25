// SPDX-License-Identifier: GPL-3.0-only
// Discovery reads only the public identity. A code is entered for one task,
// stays in this tab's memory and is never added to a URL or saved.
(()=>{
    let search,device,action,transfer;
    const labels={
        plan:['Send plan','Send plan'],
        setup:['Send selected setup','Send setup'],
        readGear:['Receive equipment','Read gear'],
        writeGear:['Send equipment','Send gear'],
        log:['Import observations','Read log']
    };
    const close=()=>{
        search?.abort();
        $('wifiCode').value=$('wifiIP').value='';
        device=transfer=null;
    };
    function wifiLink(host,code){
        const header=new Uint8Array(24);
        header.set(new TextEncoder().encode(code));
        crypto.getRandomValues(header.subarray(8));
        async function command(frame){
            const data=new Uint8Array(header.length+(frame?.byteLength || 0));
            data.set(header);
            if(frame)data.set(new Uint8Array(frame.buffer,frame.byteOffset,frame.byteLength),header.length);
            try{return await host.sync(data);}
            catch{throw Error('Wi-Fi sync stopped. Check the code and the result on your Dot before retrying.');}
        }
        return {
            send:{writeValueWithResponse:command},
            reply:{readValue:()=>command()},
            clear(){header.fill(0);}
        };
    }
    async function probe(home=false,address=''){
        search?.abort();
        const controller=search=new AbortController();
        const label=home?$('homeWifi'):$('wifiStatus');
        if(home)$('syncIntro').hidden=false;
        label.textContent='Looking for Sky Dot on Wi-Fi…';
        device=null;
        $('wifiCode').value='';
        $('wifiRead').hidden=$('wifiManual').hidden=true;
        try{
            const host=await DotHost.find('sky-dot',address,controller.signal);
            if(!host.read && !host.sync)throw Error();
            if(controller.signal.aborted)return;
            label.textContent=host.sync?'Found Sky Dot on Wi-Fi':'Found Sky Dot on Wi-Fi. This version shares logs only. Use Bluetooth for plans and equipment or update to .22.';
            if(home){$('syncIntro').hidden=true;return;}
            if(!host.sync && action!=='log'){
                $('wifiManual').hidden=false;
                return;
            }
            device=host;
            $('wifiRead').hidden=false;
        }catch(e){
            if(controller.signal.aborted)return;
            label.textContent=home?'':
                e.message.startsWith('Use the private')?e.message:address?
                    'No Dot at this address. Check the IP and local network access.':
                    'Once the code appears, choose Find Dot. Leave the IP blank for automatic discovery.';
            if(!home)$('wifiManual').hidden=false;
        }
    }
    $('homeDot').addEventListener('close',()=>{if(!$('observedDialog').open && !$('wifiDialog').open)search?.abort();});
    $('resumeLog').onclick=$('returnLog').onclick=$('bringLog').onclick=$('homeImport').onclick=()=>{
        if(busy)return;
        go('journal');
        $('openObserved').click();
    };
    for(const id of ['observedDialog','wifiDialog']){
        $(id).addEventListener('close',()=>{if(!$(id).open && $(id).contains($('wifiPanel')))close();});
    }
    $('wifiDialog').oncancel=e=>{if(busy)e.preventDefault();};
    $('findWifi').onclick=()=>probe(false,$('wifiIP').value.trim());
    $('wifiSubmit').onclick=async()=>{
        const code=$('wifiCode').value.trim(),log=action==='log';
        const report=s=>$(log?'observedStatus':'wifiOutcome').textContent=s;
        if(!device || !/^\d{8}$/.test(code)){report('Enter the eight digits shown on your Dot.');return;}
        const active=search,host=device;
        $('wifiCode').value='';
        const lock=on=>{
            for(const id of ['wifiSubmit','readObserved','closeWifi','closeObserved','findWifi'])$(id).disabled=on;
        };
        lock(true);
        try{
            if(host.sync){
                const link=wifiLink(host,code);
                try{await transfer(link);}
                finally{link.clear();}
            }else if(log){
                report('Reading observations…');
                const entries=GearSync.decodeObserved(await host.read(code),catalog.length);
                if(active.signal.aborted)return;
                reviewObserved(entries,report);
            }
            if(active.signal.aborted)return;
            $('wifiRead').hidden=true;
            $('wifiStatus').textContent='For another transfer, reopen Wi-Fi on your Dot and choose Find Dot.';
            $('wifiManual').hidden=false;
        }catch{
            if(!active.signal.aborted)report('Could not read the log. Check your code or reopen Wi-Fi and try again.');
        }finally{lock(false);}
    };
    window.openWifi=(task,send)=>{
        close();
        action=task;
        transfer=send;
        const log=task==='log';
        $(log?'observedWifiSlot':'wifiSlot').append($('wifiPanel'));
        $('wifiPanel').hidden=false;
        $('wifiTitle').textContent=labels[task][0];
        $('wifiSubmit').textContent=labels[task][1];
        $('wifiOutcome').textContent='';
        $('wifiHeading').hidden=!log;
        $('wifiInstructions').textContent=task==='setup'?
            'On Sky Dot .26 or later, open Menu → Sync → Wi-Fi sync. On older versions, enter the setup in Menu → Optics. '+logSetup(true):
            !bluetooth && log?'This browser uses Wi-Fi. Tap Wi-Fi sync on the Dot to show the code.':
            'Choose Wi-Fi sync on your Dot.';
        if(!log)$('wifiDialog').showModal();
        probe();
    };
    window.findNearby=probe;
    // The Dot QR and its local web page open the same task chooser. Discovery
    // reads only the public identity. No code, transfer or pairing in the link.
    if(view==='home' && route.get('connect')==='1' && !location.hash){
        const clean=new URL(location.href);
        clean.searchParams.delete('connect');
        history.replaceState(null,'',clean);
        openConnectionGuide(false);
    }
})();
