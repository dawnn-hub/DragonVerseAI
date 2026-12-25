import {z} from "zod";
import type {TravelZone} from "@shared/expedition";
import {forceWall,key,type Battle} from "@shared/rulesEngine/battle";
import {active,cannotAct,type createResolver} from "@shared/rulesEngine/resolution";
import {getSpellEffect} from "@shared/spellcasting";
import {footprint} from "./zoneRestraints";
import {hiddenSpikes} from "./spellZones";

const round=6000,guardians="spirit guardians",spikes="spike growth";
const id=z.string().min(1).max(200);
const coordinate=z.number().int().min(-8192).max(8192);
const friends=z.array(z.string().regex(/^companion-[a-z0-9_-]+$/i)).max(3);
const transfer=z.object({
  name:z.enum(["wall of force","darkness","fog cloud","spirit guardians","spike growth","call lightning","entangle",
    "web","moonbeam","flaming sphere","cloud of daggers","hunger of hadar","create bonfire"]),
  quest:id,salt:id,zone:id,levels:z.array(z.number().int().min(1).max(20)).min(1).max(12),
  savedAt:z.number().finite(),until:z.number().finite(),tier:z.number().int().min(0).max(9),
  dc:z.number().int().positive(),center:z.object({q:coordinate,r:coordinate}),
  wall:forceWall.optional(),damageType:z.enum(["radiant","necrotic"]).optional(),
  webCells:z.array(z.object({q:coordinate,r:coordinate,burnUntil:z.number().finite().optional()})).max(64).optional(),
  exempt:friends.optional(),aware:friends.optional()
});
const allowed=(b:Battle)=>b.rules.edition==="2014"&&b.frame.hp>0&&!b.frame.raging&&
  !cannotAct(active(b.frame.conditions))&&!b.summons;
function validated(input:unknown,now:number){
  const parsed=transfer.safeParse(input);
  if(!parsed.success||!Number.isFinite(now))return;
  const p=parsed.data,spell=getSpellEffect(p.name),duration=p.until-p.savedAt;
  if(!spell?.duration||p.tier<spell.level||(!spell.level&&p.tier!==0)||p.savedAt>now||p.until<=now||
    duration>2*spell.duration*round||duration%round!==0||
    (p.name===guardians&&(!p.exempt||!p.damageType))||
    (p.name!=="wall of force"&&p.wall))return;
  if(p.webCells){
    if(p.name!=="web"||new Set(p.webCells.map(key)).size!==p.webCells.length)return;
    if(p.webCells.some(cell=>cell.burnUntil!==undefined&&cell.burnUntil>p.savedAt+2*round))return;
  }
  return p;
}

// Battle coordinates are offsets from a movable encounter origin. Only
// map coordinates and stable recruit identities can cross that boundary.
export function leaveZone(b:Battle,now:number):TravelZone|undefined{
  const z=b.spellZone,f=b.frame.focus;
  if(!z||!b.origin||!allowed(b)||z.name!==f?.spellName||z.tier!==f.spellLevel)return;
  const elapsed=z.elapsedMs??0;
  if(!Number.isInteger(elapsed)||elapsed<0||elapsed>=round)return;
  const savedAt=now-elapsed;
  const recruits=b.frame.party.filter(a=>a.id.startsWith("companion-")).map(a=>a.id);
  // Fire occupies a cell for one initiative cycle. Save its independent
  // partial clock and the holes already burned through the web.
  const webCells:TravelZone["webCells"]=[];
  if(z.name==="web"){
    for(const cell of [...z.burned??[],...Object.keys(z.burning??{})]){
      const [q,r]=cell.split(",").map(Number),fire=z.burning?.[cell];
      webCells.push({q:q+b.origin.q,r:r+b.origin.r,
        ...(fire?{burnUntil:now+round-(fire.elapsedMs??0)}:{})});
    }
  }
  return validated({
    name:z.name,tier:z.tier,dc:z.dc,savedAt,until:savedAt+round*z.rounds,
    quest:b.quest,zone:b.zone,salt:b.salt,levels:b.levels,
    center:{q:b.origin.q+z.center.q,r:b.origin.r+z.center.r},
    wall:z.wall,damageType:z.damageType,webCells:webCells.length?webCells:undefined,
    exempt:z.name===guardians?recruits.filter(id=>z.exempt?.includes(id)):undefined,
    aware:z.name===spikes?recruits.filter(id=>!z.unaware?.includes(id)):undefined
  },now);
}

export function enterZone(b:Battle,heroId:string,input:TravelZone,now:number,r:ReturnType<typeof createResolver>){
  if(!allowed(b)||b.frame.focus||b.spellZone)return;
  const p=validated(input,now);
  if(!p)return;
  const mobile=p.name===guardians;
  if(!mobile&&(p.quest!==b.quest||p.salt!==b.salt||p.zone!==b.zone||
    JSON.stringify(p.levels)!==JSON.stringify(b.levels))){
    r.events.push({kind:"effect",message:p.name+" ends · left the original map"});
    return;
  }
  const rounds=Math.ceil((p.until-now)/round);
  const center=mobile?{...b.position}:{q:p.center.q-b.origin.q,r:p.center.r-b.origin.r};
  // Never recast. In particular Call Lightning gets no free bolt, Entangle
  // does not repeat its initial save and new allies get no aura exemption.
  b.frame.focus={spellName:p.name,spellLevel:p.tier,roundsCast:1};
  b.spellZone={name:p.name,tier:p.tier,dc:p.dc,center,rounds,elapsedMs:rounds*round-(p.until-now),entered:[],
    ...(p.wall?{wall:p.wall}:{}),...(mobile?{damageType:p.damageType,exempt:p.exempt}:{})};
  if(p.name==="web")for(const cell of p.webCells??[]){
    const local={q:cell.q-b.origin.q,r:cell.r-b.origin.r};
    if(!footprint(b.spellZone,local))continue;
    if(cell.burnUntil===undefined||cell.burnUntil<=now)(b.spellZone.burned??=[]).push(key(local));
    else (b.spellZone.burning??={})[key(local)]={round:b.round,index:0,elapsedMs:round-(cell.burnUntil-now)};
  }
  if(p.name===spikes)b.spellZone.unaware=hiddenSpikes(b,r,b.spellZone,heroId,p.aware??[]);
  r.events.push({kind:"effect",message:p.name+" continues · "+rounds+" rounds remaining"});
}
