// SPDX-License-Identifier: GPL-3.0-or-later
// Dot Host by LuisMars. Look up one service, never sweep a network.
window.DotHost=Object.freeze({
    async find(name,address='',signal){
        if(!/^[a-z0-9][a-z0-9-]{0,30}$/.test(name))throw Error('Invalid service');
        if(address){
            const parts=address.split('.');
            const [a,b]=parts.map(Number);
            if(parts.length!==4 || !parts.every(p=>/^(0|[1-9]\d{0,2})$/.test(p) && Number(p)<=255) ||
               !(a===10 || a===192 && b===168 || a===172 && b>=16 && b<=31))
                throw Error('Use the private IPv4 address on your Dot.');
        }
        const base='http://'+(address || name+'.local');
        async function request(path,options={}){
            const controller=new AbortController();
            const timer=setTimeout(()=>controller.abort(),4000);
            const cancel=()=>controller.abort();
            if(signal?.aborted)cancel();
            signal?.addEventListener('abort',cancel,{once:true});
            try{
                const r=await fetch(base+path,{...options,mode:'cors',credentials:'omit',
                    cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal});
                if(!r.ok || Number(r.headers.get('content-length'))>512)throw Error('Dot unavailable');
                const reader=r.body.getReader(),data=new Uint8Array(512);
                let length=0;
                for(;;){
                    const {value,done}=await reader.read();
                    if(done)return data.slice(0,length);
                    if(length+value.length>512){await reader.cancel();throw Error('Unexpected reply');}
                    data.set(value,length);
                    length+=value.length;
                }
            }finally{
                clearTimeout(timer);
                signal?.removeEventListener('abort',cancel);
            }
        }
        const info=JSON.parse(new TextDecoder().decode(await request('/.well-known/dot-host')));
        if(info?.dotHost!==1 || info.app!==name)throw Error('Different service');
        const sync=info.sync===1?body=>{
            if(!(body instanceof Uint8Array) || body.length>128)throw Error('Invalid sync request');
            return request('/api/sync',{method:'POST',body});
        }:null;
        return Object.freeze({base,sync,read:info.read===true?code=>{
            if(!/^[0-9]{8}$/.test(code))throw Error('Enter eight digits');
            return request('/api/read',{method:'POST',body:code});
        }:null});
    }
});
