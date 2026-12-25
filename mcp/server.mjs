// SPDX-License-Identifier: GPL-3.0-only
import {readFileSync} from 'node:fs';
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js';
import {z} from 'zod';
import makePlanner from '../docs/planner.js';
import Equipment from '../docs/equipment.js';

// Parse the data section of the same offline catalog served to phones.
const data=readFileSync(new URL('../docs/catalog.js',import.meta.url),'utf8').trim();
const rows=JSON.parse(data.slice(data.indexOf('const catalog=')+'const catalog='.length,-1));
const planner=makePlanner(rows);
const server=new McpServer({name:'sky-dot-companion',version:'0.2.0'});
const annotations={readOnlyHint:true,destructiveHint:false,openWorldHint:false};
const answer=value=>({content:[{type:'text',text:JSON.stringify(value)}]});
const problem=text=>({content:[{type:'text',text}],isError:true});

server.registerTool('search_sky_catalog',{
    description:'Find canonical Sky Dot target names by object name, alias or catalog code. Prefer exact names when building a plan.',
    inputSchema:{query:z.string().trim().min(1).max(80),limit:z.number().int().min(1).max(30).default(8)},
    annotations
},async({query,limit})=>answer(planner.search(query,limit)));

server.registerTool('suggest_observing_targets',{
    description:'Rank bright stars and Messier objects for a site and UTC start. Use only a location explicitly supplied for planning. Approximate, sampled every 5 minutes. Check darkness, Moon and obstructions separately.',
    inputSchema:{
        latitude:z.number().min(-90).max(90),
        longitude:z.number().min(-180).max(180).describe('East positive, west negative'),
        startUTC:z.string().datetime().describe('ISO 8601 UTC timestamp ending in Z'),
        hours:z.number().int().min(1).max(12).default(3),
        minimumAltitude:z.number().min(0).max(85).default(20),
        apertureMm:z.number().min(20).max(1000).default(150),
        sky:z.enum(['city','mixed','dark']).default('mixed')
    },annotations
},async({latitude,longitude,startUTC,hours,minimumAltitude,apertureMm,sky})=>{
    const start=Date.parse(startUTC);
    if(!(start>=946684800000 && start<4102444800000))return problem('Choose a UTC start from 2000 to 2099.');
    return answer(planner.candidates({site:[Math.round(latitude*100),Math.round(longitude*100)],
        start,duration:hours,floor:minimumAltitude,aperture:apertureMm,light:sky}));
});

server.registerTool('build_sky_plan',{
    description:'Validate an ordered list and create a Sky Dot review link for the phone. The link carries only catalog names. The observer chooses whether to import and send it.',
    inputSchema:{targets:z.array(z.string().trim().min(1).max(80)).min(1).max(32)},
    annotations
},async({targets})=>{
    try{
        const names=planner.resolve(targets).map(i=>rows[i][0]);
        return answer({targets:names,reviewUrl:'https://luismars.github.io/sky-dot-companion/#plan='+encodeURIComponent(JSON.stringify(names))});
    }catch(error){return problem(error.message);}
});
// Expose the same slots, units and ranges as the offline phone editor.
function equipmentInput(spec){
    let rule;
    switch(spec.type){
    case 'object':
        rule=z.strictObject(Object.fromEntries(Object.entries(spec.properties).map(([key,field])=>{
            const input=equipmentInput(field);
            return [key,spec.required.includes(key)?input:input.optional()];
        })));
        break;
    case 'array':rule=z.array(equipmentInput(spec.items)).max(spec.maxItems);break;
    case 'string':rule=z.string().max(spec.maxLength).regex(new RegExp(spec.pattern));break;
    case 'boolean':rule=z.boolean();break;
    case 'integer':rule=spec.const!==undefined?z.literal(spec.const):z.int().min(spec.minimum).max(spec.maximum);break;
    case 'number':rule=spec.enum?z.literal(spec.enum):z.number().min(spec.minimum).max(spec.maximum).multipleOf(spec.multipleOf);break;
    default:throw Error('Unsupported equipment type');
    }
    return spec.description?rule.describe(spec.description):rule;
}
server.registerTool('build_sky_equipment',{
    description:'Prepare a Sky Dot equipment backup or selected slots and a phone review link. Identify gear by name, suggest unused slots, and ask for missing specifications and barrel sizes. Suggest short names. Store each shared Barlow in the barlows array, preserving native focal lengths. Use [] for an unchanged group. Link contains equipment and labels. No access to saved gear or Bluetooth.',
    inputSchema:equipmentInput(Equipment.schema),annotations
},async input=>{
    try{
        const equipment=Equipment.validate(input);
        const reviewUrl='https://luismars.github.io/sky-dot-companion/?gear=1#equipment='+encodeURIComponent(JSON.stringify(equipment));
        return answer({equipment,reviewUrl});
    }catch(error){return problem(error.message);}
});
await server.connect(new StdioServerTransport());
