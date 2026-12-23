// SPDX-License-Identifier: GPL-3.0-only
'use strict';
// The public file and MCP tool use the slot numbers printed in the editor.
// Keep the original zero-based storage and Bluetooth layout behind this adapter.
const Equipment=(()=>{
    const integer=(minimum,maximum)=>({type:'integer',minimum,maximum});
    const mm=(minimum,maximum)=>({type:'number',minimum,maximum,multipleOf:0.1});
    const name={type:'string',maxLength:40,pattern:'^[^\\u0000-\\u001f\\u007f]*$',description:'Optional phone label. Use an empty string to clear it.'};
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
            telescopes:slots(3,{apertureMm:integer(20,1000),focalLengthMm:integer(100,9999)},{
                eyepieceSlot:{...integer(1,4),description:'Omit to keep the eyepiece assigned to this telescope on the phone.'},
                barlowFactor:{...mm(1,5),description:'Barlow magnification. Use 1 for none and specify the telescope focal length without it.'},
                barlowInUse:{type:'boolean',description:'True only when the configured Barlow is fitted.'}
            }),
            eyepieces:slots(4,{focalLengthMm:mm(1,80),apparentFieldDeg:integer(20,120),
                fieldStopMm:{...mm(0,60),description:'Use 0 for an unknown field stop.'}},{includeInSuggestions:{type:'boolean'}})
        },['version','telescopes','eyepieces']),
        anyOf:[{properties:{telescopes:{minItems:1}}},{properties:{eyepieces:{minItems:1}}}]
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
                if(seen.has(v.slot))fail('repeats slot '+v.slot+'.');
                seen.add(v.slot);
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
            if(spec.const!==undefined){
                if(value!==spec.const)fail('must be '+spec.const+'.');
            }else if(!Number.isFinite(value) || value<spec.minimum || value>spec.maximum ||
                    !Number.isInteger(value*(spec.multipleOf?10:1))){
                fail('must be '+spec.minimum+' to '+spec.maximum+(spec.multipleOf?' with at most one decimal.':' in whole numbers.'));
            }
        }
    }
    function validate(doc){
        check(schema,doc,'Equipment');
        if(!doc.telescopes.length && !doc.eyepieces.length)throw Error('Include at least one telescope or eyepiece.');
        for(const s of doc.telescopes){
            if(s.barlowInUse && (s.barlowFactor??1)<=1)throw Error('Choose a Barlow factor above 1 before turning it on.');
        }
        if(doc.fieldRing && doc.activeScope){
            const scope=doc.telescopes.find(s=>s.slot===doc.activeScope);
            const lens=doc.eyepieces.find(l=>l.slot===scope?.eyepieceSlot);
            if(scope && lens){
                const focal=scope.focalLengthMm*(scope.barlowInUse?scope.barlowFactor:1);
                const angle=lens.fieldStopMm?lens.fieldStopMm/focal*180/Math.PI:
                    lens.apparentFieldDeg*lens.focalLengthMm/focal;
                if(angle<0.01 || angle>30)throw Error('The active field must be 0.01° to 30°. Turn off the field ring or change the setup.');
            }
        }
        return doc;
    }
    function backup(kit){
        return {
            version:1,activeScope:kit.active+1,fieldRing:kit.ring,
            telescopes:kit.scopes.map(([apertureMm,focalLengthMm,l,barlowFactor=1,barlowInUse=false],i)=>({
                slot:i+1,name:kit.scopeNames?.[i]??'',apertureMm,focalLengthMm,eyepieceSlot:l+1,barlowFactor,barlowInUse
            })),
            eyepieces:kit.lenses.map(([focalLengthMm,apparentFieldDeg,fieldStopMm,includeInSuggestions=true],i)=>({
                slot:i+1,name:kit.lensNames?.[i]??'',focalLengthMm,apparentFieldDeg,fieldStopMm,includeInSuggestions
            }))
        };
    }
    function merge(kit,doc){
        validate(doc);
        const all=backup(kit);
        for(const group of ['telescopes','eyepieces']){
            for(const row of doc[group]) Object.assign(all[group][row.slot-1],row);
        }
        all.activeScope=doc.activeScope??all.activeScope;
        all.fieldRing=doc.fieldRing??all.fieldRing;
        validate(all);
        return {
            active:all.activeScope-1,ring:all.fieldRing,
            scopes:all.telescopes.map(s=>[s.apertureMm,s.focalLengthMm,s.eyepieceSlot-1,...(s.barlowFactor>1?[s.barlowFactor,s.barlowInUse]:[])]),
            lenses:all.eyepieces.map(l=>[l.focalLengthMm,l.apparentFieldDeg,l.fieldStopMm,...(l.includeInSuggestions===false?[false]:[])]),
            scopeNames:all.telescopes.map(s=>s.name.trim()),lensNames:all.eyepieces.map(l=>l.name.trim())
        };
    }
    function view(aperture,tube,[mm,afov,stop],factor=1){
        const mag=tube*factor/mm;
        return {mag,pupil:aperture/mag,angle:stop?stop/(tube*factor)*180/Math.PI:afov/mag,estimated:!stop};
    }
    function compare(kit,goal){
        const [aperture,tube,,factor=1]=kit.scopes[kit.active];
        const aim=Math.min(200,goal==='detail'?aperture:aperture/2);
        const choices=[];
        for(const multiplier of factor>1?[1,factor]:[1]){
            kit.lenses.forEach((lens,index)=>{
                if(lens[3]===false)return;
                const v=view(aperture,tube,lens,multiplier);
                if(v.pupil<0.5 || v.pupil>7 || v.mag>200 || v.angle<0.01 || v.angle>30)return;
                const score=goal==='find'?-v.angle:Math.abs(Math.log(v.mag/aim));
                choices.push({...v,index,multiplier,score});
            });
        }
        return choices.sort((a,b)=>Math.abs(a.score-b.score)<1e-5?
            a.multiplier-b.multiplier || a.index-b.index:a.score-b.score);
    }
    return {schema,validate,backup,merge,view,compare};
})();
if(typeof module!=='undefined')module.exports=Equipment;
