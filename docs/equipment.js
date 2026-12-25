// SPDX-License-Identifier: GPL-3.0-only
'use strict';
// The public file and MCP tool use the slot numbers printed in the editor.
// Keep the original zero-based storage and Bluetooth layout behind this adapter.
const Equipment=(()=>{
    const integer=(minimum,maximum)=>({type:'integer',minimum,maximum});
    const mm=(minimum,maximum)=>({type:'number',minimum,maximum,multipleOf:0.1});
    const name={type:'string',maxLength:40,pattern:'^[^\\u0000-\\u001f\\u007f]*$',description:'Optional phone label. Use an empty string to clear it.'};
    // Nominal optical interfaces, in mm. Zero clears an optional size.
    const diameter=description=>({type:'number',enum:[0,24.5,31.75,50.8],description});
    const object=(properties,required)=>({type:'object',additionalProperties:false,properties,required});
    const slots=(maxItems,properties,optional={})=>({
        type:'array',maxItems,description:'Use each slot once. Omitted slots are unchanged.',
        items:object({slot:integer(1,maxItems),name,...properties,...optional},['slot',...Object.keys(properties)])
    });
    const schema={
        $schema:'http://json-schema.org/draft-07/schema#',
        $id:'https://luismars.github.io/sky-dot-companion/equipment.schema.json',
        title:'Sky Dot equipment v1',
        description:'Full backup or selected slots. Include both arrays, using [] for an unchanged group. Slot numbers start at 1. The phone checks unique slots and the active field ring before saving.',
        ...object({
            version:{type:'integer',const:1},
            activeScope:integer(1,3),
            fieldRing:{type:'boolean'},
            clearTelescopes:{type:'array',items:integer(1,3),maxItems:3,uniqueItems:true,description:'Telescope slots to empty after review.'},
            clearEyepieces:{type:'array',items:integer(1,4),maxItems:4,uniqueItems:true,description:'Eyepiece slots to empty after review.'},
            barlows:slots(32,{factor:mm(1.1,5)},{
                barrelMm:diameter('Barlow barrel facing the telescope.'),
                holderMm:diameter('Barlow holder facing the eyepiece.')
            }),
            clearBarlows:{type:'array',items:integer(1,32),maxItems:32,uniqueItems:true,description:'Shared Barlow slots to remove after review.'},
            telescopes:slots(3,{apertureMm:integer(20,1000),focalLengthMm:integer(100,9999)},{
                eyepieceSlot:{...integer(1,4),description:'Omit to keep the eyepiece assigned to this telescope on the phone.'},
                holderMm:diameter('Telescope eyepiece holder with any fitted adapter. Zero means unknown.'),
                barlowSlot:{...integer(0,32),description:'Shared Barlow used for this setup. Zero detaches it.'},
                barlowName:{...name,description:'Legacy Barlow label. An empty string clears it.'},
                barlowBarrelMm:diameter('Barlow barrel facing the telescope. Zero means unknown.'),
                barlowHolderMm:diameter('Barlow holder facing the eyepiece. Zero means unknown.'),
                barlowFactor:{...mm(1,5),description:'Legacy import and Dot transfer only. Use the barlows array for new equipment.'},
                barlowInUse:{type:'boolean',description:'True only when the configured Barlow is fitted.'}
            }),
            eyepieces:slots(4,{focalLengthMm:mm(1,80),apparentFieldDeg:integer(20,120),
                fieldStopMm:{...mm(0,60),description:'Use 0 for an unknown field stop.'}},{barrelMm:diameter('Eyepiece barrel diameter. Zero means unknown.'),
                includeInSuggestions:{type:'boolean'}})
        },['version','telescopes','eyepieces']),
        anyOf:['barlows','clearBarlows','telescopes','eyepieces','clearTelescopes','clearEyepieces'].map(key=>({
            required:[key],properties:{[key]:{minItems:1}}
        }))
    };
    // Validate the small set of keywords used above without downloading a schema
    // or executing generated code in the offline companion.
    function check(spec,value,path){
        function fail(reason){throw Error(path+' '+reason);}
        switch(spec.type){
        case 'object':
            if(!value || typeof value!=='object' || Array.isArray(value))fail('must be an object.');
            for(const k of spec.required)if(!Object.hasOwn(value,k))fail('needs '+k+'.');
            for(const k of Object.keys(value)){
                if(!Object.hasOwn(spec.properties,k))fail('has an unexpected field: '+k.slice(0,50)+'.');
                check(spec.properties[k],value[k],path+'.'+k);
            }
            break;
        case 'array': {
            if(!Array.isArray(value) || value.length>spec.maxItems)fail('must be an array of up to '+spec.maxItems+' entries.');
            const seen=new Set();
            value.forEach((v,i)=>{
                check(spec.items,v,path+'['+i+']');
                const slot=v.slot??v;
                if(seen.has(slot))fail('repeats slot '+slot+'.');
                seen.add(slot);
            });
            break;
        }
        case 'string':
            if(typeof value!=='string' || value.length>spec.maxLength || !new RegExp(spec.pattern).test(value))fail('must be a single line of up to 40 characters.');
            break;
        case 'boolean':
            if(typeof value!=='boolean')fail('must be true or false.');
            break;
        default:
            if(spec.enum){
                if(!spec.enum.includes(value))fail('must be one of '+spec.enum.join(', ')+'.');
            }else if(spec.const!==undefined){
                if(value!==spec.const)fail('must be '+spec.const+'.');
            }else if(!Number.isFinite(value) || value<spec.minimum || value>spec.maximum ||
                    !Number.isInteger(value*(spec.multipleOf?10:1))){
                fail('must be '+spec.minimum+' to '+spec.maximum+(spec.multipleOf?' with at most one decimal.':' in whole numbers.'));
            }
        }
    }
    const groups=[['telescopes','clearTelescopes',3],['eyepieces','clearEyepieces',4]];
    function validate(doc){
        check(schema,doc,'Equipment');
        for(const [group,clear] of groups){
            if(doc[group].some(row=>doc[clear]?.includes(row.slot)))throw Error('A slot cannot be filled and cleared together.');
        }
        if(doc.barlows?.some(b=>doc.clearBarlows?.includes(b.slot)))throw Error('A Barlow cannot be filled and cleared together.');
        if(!doc.barlows?.length && !doc.clearBarlows?.length && !groups.some(([group,clear])=>doc[group].length || doc[clear]?.length))throw Error('Include at least one telescope or eyepiece.');
        for(const s of doc.telescopes){
            if(s.barlowSlot!==undefined && s.barlowFactor!==undefined)throw Error('Use either a Barlow slot or a legacy factor.');
            if(s.barlowFactor===1 && (s.barlowName || s.barlowBarrelMm || s.barlowHolderMm))
                throw Error('A named or sized Barlow needs a multiplier above 1.');
            if(s.barlowInUse && !s.barlowSlot && (s.barlowFactor??1)<=1)throw Error('Choose a Barlow factor above 1 before turning it on.');
        }
        if(doc.fieldRing && doc.activeScope){
            const scope=doc.telescopes.find(s=>s.slot===doc.activeScope);
            const lens=doc.eyepieces.find(l=>l.slot===scope?.eyepieceSlot);
            if(scope && lens){
                const factor=scope.barlowInUse?(scope.barlowFactor || doc.barlows?.find(b=>b.slot===scope.barlowSlot)?.factor):1;
                // A partial import can reference an existing accessory. Check again after merge.
                if(!factor)return doc;
                const focal=scope.focalLengthMm*factor;
                const angle=lens.fieldStopMm?lens.fieldStopMm/focal*180/Math.PI:
                    lens.apparentFieldDeg*lens.focalLengthMm/focal;
                if(angle<0.01 || angle>30)throw Error('The active field must be 0.01° to 30°. Turn off the field ring or change the setup.');
            }
        }
        return doc;
    }
    function assigned(kit,index=kit.active){
        const link=kit.barlowLinks?.[index];
        if(link){
            const entry=kit.barlows?.find(b=>b.slot===link.slot);
            if(entry)return {...entry,inUse:link.inUse};
        }
        // Older local setups and firmware frames contain an inline factor.
        const scope=kit.scopes[index];
        if(!(scope?.[3]>1))return null;
        const info=kit.fit?.telescopes[index] || {};
        return {slot:index+1,factor:scope[3],inUse:!!scope[4],name:info.barlowName || '',
            barrelMm:info.barlowBarrelMm || 0,holderMm:info.barlowHolderMm || 0};
    }
    function deviceScope(kit,i){
        const scope=kit.scopes[i],b=assigned(kit,i);
        return b?[...scope.slice(0,3),b.factor,b.inUse]:scope;
    }
    function freeBarlowSlot(items){
        for(let slot=1;slot<=32;slot++)if(!items.some(b=>b.slot===slot))return slot;
        throw Error('All 32 Barlow slots are in use.');
    }
    // Optional browser-only details stay out of the Dot's fixed-size slot data.
    function backup(kit,withFit=true){
        const doc={version:1,fieldRing:kit.ring,telescopes:[],eyepieces:[]};
        if(withFit && kit.barlows?.length)doc.barlows=kit.barlows.map(b=>({...b}));
        if(kit.active!==-1)doc.activeScope=kit.active+1;
        for(const [group,clear,count] of groups){
            const scope=group==='telescopes';
            const values=scope?kit.scopes:kit.lenses;
            if(values.length!==count)throw Error('Incomplete slot table.');
            for(let i=0;i<count;i++){
                if(values[i]===null){
                    (doc[clear]??=[]).push(i+1);
                    continue;
                }
                const row={...(withFit && kit.fit?.[group][i]),slot:i+1,
                    name:(scope?kit.scopeNames:kit.lensNames)?.[i]??''};
                if(scope){
                    const [apertureMm,focalLengthMm,l]=values[i],b=assigned(kit,i);
                    Object.assign(row,{apertureMm,focalLengthMm});
                    if(!withFit || values[i].length>3){
                        row.barlowFactor=values[i][3]??b?.factor??1;
                        row.barlowInUse=values[i][4]??b?.inUse??false;
                    }else if(b){
                        row.barlowSlot=b?.slot || 0;
                        row.barlowInUse=!!b?.inUse;
                    }
                    if(l>=0)row.eyepieceSlot=l+1;
                }else{
                    const [focalLengthMm,apparentFieldDeg,fieldStopMm,includeInSuggestions=true]=values[i];
                    Object.assign(row,{focalLengthMm,apparentFieldDeg,fieldStopMm,includeInSuggestions});
                }
                doc[group].push(row);
            }
        }
        return doc;
    }
    function merge(kit,doc){
        validate(doc);
        const base=backup(kit);
        // Keep the physical slot numbers stable even when the last item is removed.
        const [scopes,lenses]=groups.map(([group,clear,count])=>{
            const slots=Array(count).fill(null);
            for(const row of base[group])slots[row.slot-1]=row;
            for(const slot of doc[clear] || [])slots[slot-1]=null;
            for(const row of doc[group]){
                const dest=slots[row.slot-1]??={name:'',barlowFactor:1,barlowInUse:false};
                if(row.barlowFactor===1){
                    delete dest.barlowName;
                    delete dest.barlowBarrelMm;
                    delete dest.barlowHolderMm;
                }
                Object.assign(dest,row);
                if(dest.barlowFactor===1 && (dest.barlowName || dest.barlowBarrelMm || dest.barlowHolderMm))throw Error('A named or sized Barlow needs a multiplier above 1.');
            }
            return slots;
        });
        const barlows=new Map((base.barlows || []).map(b=>[b.slot,b]));
        for(const slot of doc.clearBarlows || [])barlows.delete(slot);
        for(const b of doc.barlows || []){
            const item={name:'',barrelMm:0,holderMm:0,...barlows.get(b.slot),...b};
            item.name=item.name.trim();
            barlows.set(b.slot,item);
        }
        const links=scopes.map((s,i)=>{
            if(!s)return null;
            const update=doc.telescopes.find(row=>row.slot===i+1);
            let slot=s.barlowSlot || 0;
            if(update?.barlowFactor!==undefined || (!update?.barlowSlot && s.barlowFactor>1)){
                const old=barlows.get(slot);
                if(s.barlowFactor===1)return null;
                // A Dot can report only factor and fitted state. Keep local names
                // and barrel sizes when reading the same accessory back.
                const match=old?.factor===s.barlowFactor?old:[...barlows.values()].find(b=>
                    b.factor===s.barlowFactor && (!s.barlowName || s.barlowName===b.name) &&
                    (!s.barlowBarrelMm || b.barrelMm===s.barlowBarrelMm) &&
                    (!s.barlowHolderMm || b.holderMm===s.barlowHolderMm));
                slot=match?.slot || freeBarlowSlot([...barlows.values()]);
                barlows.set(slot,{slot,factor:s.barlowFactor,name:(s.barlowName??match?.name??'').trim(),
                    barrelMm:s.barlowBarrelMm??match?.barrelMm??0,holderMm:s.barlowHolderMm??match?.holderMm??0});
            }else if(update?.barlowName || update?.barlowBarrelMm || update?.barlowHolderMm){
                if(!slot)throw Error('A named or sized Barlow needs a multiplier above 1.');
                const b=barlows.get(slot);
                if(b)barlows.set(slot,{...b,name:s.barlowName??b.name,barrelMm:s.barlowBarrelMm??b.barrelMm,holderMm:s.barlowHolderMm??b.holderMm});
            }
            if(update?.barlowSlot && !barlows.has(slot))throw Error('Choose a saved Barlow.');
            return barlows.has(slot)?{slot,inUse:!!s.barlowInUse}:null;
        });
        const selected=(doc.activeScope??base.activeScope)-1;
        const active=scopes[selected]?selected:scopes.findIndex(Boolean);
        const first=lenses.findIndex(Boolean);
        const details=(row,fields)=>Object.fromEntries(fields.filter(k=>row?.[k]).map(k=>[k,row[k]]));
        const fit={
            telescopes:scopes.map(s=>details(s,['holderMm'])),
            eyepieces:lenses.map(e=>details(e,['barrelMm']))
        };
        const hasFit=[...fit.telescopes,...fit.eyepieces].some(row=>Object.keys(row).length);
        const next={
            ...(barlows.size?{barlows:[...barlows.values()].sort((a,b)=>a.slot-b.slot),barlowLinks:links}:{}),
            ...(hasFit?{fit}:{}),active,ring:active>=0 && first>=0 && (doc.fieldRing??base.fieldRing),
            scopes:scopes.map(s=>s && [s.apertureMm,s.focalLengthMm,lenses[s.eyepieceSlot-1]?s.eyepieceSlot-1:first]),
            lenses:lenses.map(l=>l && [l.focalLengthMm,l.apparentFieldDeg,l.fieldStopMm,...(l.includeInSuggestions===false?[false]:[])]),
            scopeNames:scopes.map(s=>s?.name.trim() || ''),lensNames:lenses.map(l=>l?.name.trim() || '')
        };
        validate(backup(next));
        return next;
    }
    function view(aperture,tube,[mm,afov,stop],factor=1){
        const mag=tube*factor/mm;
        return {mag,pupil:aperture/mag,angle:stop?stop/(tube*factor)*180/Math.PI:afov/mag,estimated:!stop};
    }
    function barrelFit(scope,lens,withBarlow){
        const joints=withBarlow?
            [[scope.holderMm,scope.barlowBarrelMm],[scope.barlowHolderMm,lens.barrelMm]]:
            [[scope.holderMm,lens.barrelMm]];
        if(joints.some(([a,b])=>a && b && a!==b))return 'mismatch';
        return joints.every(([a,b])=>a && b)?'match':'unknown';
    }
    function compare(kit,goal){
        if(!kit.scopes[kit.active])return [];
        const [aperture,tube]=kit.scopes[kit.active];
        const scope=kit.fit?.telescopes[kit.active] || {};
        const aim=Math.min(200,goal==='detail'?aperture:aperture/2);
        const choices=[];
        const attached=assigned(kit);
        for(const barlow of [null,...(kit.barlows || (attached?[attached]:[]))]){
            const multiplier=barlow?.factor || 1;
            const path=barlow?{...scope,barlowBarrelMm:barlow.barrelMm,barlowHolderMm:barlow.holderMm}:scope;
            kit.lenses.forEach((lens,index)=>{
                if(!lens || lens[3]===false)return;
                const fit=barrelFit(path,kit.fit?.eyepieces[index] || {},multiplier>1);
                if(fit==='mismatch')return;
                const v=view(aperture,tube,lens,multiplier);
                if(v.pupil<0.5 || v.pupil>7 || v.mag>200 || v.angle<0.01 || v.angle>30)return;
                const score=goal==='find'?-v.angle:Math.abs(Math.log(v.mag/aim));
                choices.push({...v,barlow,index,multiplier,score,fit,equivalentMm:lens[0]/multiplier});
            });
        }
        return choices.sort((a,b)=>Math.abs(a.score-b.score)<1e-5?
            a.multiplier-b.multiplier || a.index-b.index:a.score-b.score);
    }
    return {schema,validate,backup,merge,view,barrelFit,compare,assigned,deviceScope,freeBarlowSlot};
})();
if(typeof module!=='undefined')module.exports=Equipment;
