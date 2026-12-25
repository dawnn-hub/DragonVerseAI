import {z} from "zod";
import type {TravelPack} from "@shared/expedition";
import {frame,key,reachable,type Battle,type Frame} from "@shared/rulesEngine/battle";
import {beasts,packSize,summonForm} from "@shared/rulesEngine/conjure";
import {active,cannotAct,type createResolver} from "@shared/rulesEngine/resolution";
import {joinPack,summonName} from "./summons";
import {openingPerception} from "./ambush";

const spell="conjure animals";
const roundMs=6000;
const order=z.enum(["auto","defend"]);
const travel=z.object({
  tier:z.number().int().min(3).max(9),beast:z.enum(beasts),mighty:z.boolean().optional(),
  until:z.number().finite(),savedAt:z.number().finite(),order,
  members:z.array(z.object({
    id:z.string().regex(/^summon-(0|[1-9]\d{0,15})-(0|[1-9]\d?)$/),
    currentHp:z.number().int().positive(),temporaryHp:z.number().int().min(0).max(100000),
    drain:z.number().int().nonnegative().optional(),
    clawTurns:z.number().int().min(1).max(10).optional(),
    order:order.optional(),conditions:frame.shape.conditions
  })).min(1).max(32)
});
function validPack(input:TravelPack,now:number){
  const parsed=travel.safeParse(input);
  if(!parsed.success||!Number.isFinite(now))return;
  const p=parsed.data;
  if(now<p.savedAt||p.until<=now||p.until-p.savedAt>1200*roundMs||(p.until-p.savedAt)%roundMs!==0)return;
  const limit=packSize(p.beast,p.tier),maxHp=summonForm(p.beast,p.mighty).hitPoints;
  const revision=p.members[0].id.split("-")[1];
  const seen=new Set<string>();
  for(const m of p.members){
    const [,cast,index]=m.id.split("-");
    if(seen.has(m.id)||cast!==revision||Number(index)>=limit||m.currentHp>maxHp-(m.drain??0))return;
    seen.add(m.id);
  }
  return p;
}
function canConcentrate(b:Battle){
  return b.rules.edition==="2014"&&b.frame.hp>0&&!b.frame.raging&&!cannotAct(active(b.frame.conditions));
}

// Map bindings, local actor IDs, Dodge, surprise and monster concentration
// must not attach to new creatures in the next encounter. Ghoul paralysis
// has its own turn-end clock and still allows a save after travel.
function portable(list:Frame["conditions"],elapsed:number,offsetMs:number,caster?:string):Frame["conditions"]{
  return list.flatMap<Frame["conditions"][number]>(c=>{
    if(c.id==="death_ward"||c.id==="protection_from_poison"||c.id==="darkvision"||c.id==="freedom_of_movement"){
      const poison=c.id==="protection_from_poison",freedom=c.id==="freedom_of_movement",tier=c.spellLevel;
      if((poison||c.id==="death_ward")&&list.filter(s=>s.id===c.id).length!==1||!caster||c.source!==caster||tier===undefined||
         !Number.isInteger(tier)||tier<(c.id==="death_ward"||freedom?4:2)||tier>9)return [];
      // The ward can start mid-pack-round. On withdrawal, express its clock
      // relative to the pack's savedAt. On re-entry subtract the full age.
      const before=c.duration*roundMs-(c.elapsedMs??0),left=before-offsetMs;
      if(!Number.isInteger(left)||left<=0||before<=0||Math.min(left,before)>(poison||freedom?1200:9600)*roundMs)return [];
      const duration=Math.ceil(left/roundMs),elapsedMs=duration*roundMs-left;
      const name=poison?"Protection from Poison":c.id==="death_ward"?"Death Ward":freedom?"Freedom of Movement":"Darkvision";
      return [{id:c.id,name,source:caster,spellLevel:c.spellLevel,duration,...(elapsedMs?{elapsedMs}:{})}];
    }
    if(c.id==="prone"&&c.duration===-1)return [{id:c.id,name:c.name,source:"Travel",duration:-1}];
    if(!["blinded","deafened","poisoned","stunned","silenced"].includes(c.id)||
      c.duration<=elapsed||c.duration>1200||c.spellLevel!==undefined)return [];
    return [{id:c.id,name:c.name,source:"Travel",duration:c.duration-elapsed}];
  });
}
export function leaveSummons(b:Battle,now:number,caster?:string):TravelPack|undefined{
  const pack=b.summons,f=b.frame;
  if(!pack||!canConcentrate(b)||f.focus?.spellName.toLowerCase()!==spell||
    !Number.isInteger(pack.rounds)||pack.rounds<=0)return;
  // A target-specific order never follows a reused enemy ID to another map.
  const directive=(d?:string)=>d==="defend"?"defend" as const:"auto" as const;
  const elapsedMs=pack.elapsedMs??0;
  if(!Number.isInteger(elapsedMs)||elapsedMs<0||elapsedMs>=roundMs)return;
  const members=pack.ids.flatMap(id=>{
    const a=f.party.find(p=>p.id===id);
    if(!a||a.currentHp<=0)return [];
    const heard=pack.orders?.[id];
    const clawTurns=a.conditions.some(c=>c.id==="paralyzed"&&c.source==="Ghoul claws")?b.clawTurns?.[id]:undefined;
    return [{id,currentHp:a.currentHp,temporaryHp:a.temporaryHp,conditions:portable(a.conditions,0,-elapsedMs,caster),
      ...(b.drain?.[id]?{drain:b.drain[id]}:{}),...(clawTurns?{clawTurns}:{}),...(heard?{order:directive(heard.order)}:{})}];
  });
  // Anchor at the start of the partial round. Alternating withdrawal and
  // re-entry must never renew the last fraction of a round.
  const savedAt=now-elapsedMs;
  return validPack({beast:pack.beast,mighty:pack.mighty,tier:f.focus.spellLevel,members,
    savedAt,until:savedAt+pack.rounds*roundMs,order:directive(pack.order)},now);
}

export function enterSummons(b:Battle,terrain:Record<string,number>,saved:TravelPack|undefined,now:number,
  r:ReturnType<typeof createResolver>,stealth?:readonly number[],caster?:string){
  if(!saved||!canConcentrate(b)||b.frame.focus||b.summons)return;
  const p=validPack(saved,now);
  if(!p||b.frame.party.length+p.members.length>42||p.members.some(m=>b.initiative.combatants.some(t=>t.id===m.id)))return;
  // Walk in with the party, never across a disconnected pocket or through
  // an enemy. Friendly spaces can be crossed but are not destinations.
  const blocked=new Set(b.frame.party.map(a=>key(a.position)));
  if(b.mount?.hp)blocked.add(key(b.mount.position));
  const spaces:Battle["position"][]=[];
  for(const cell of reachable(b.position,terrain,b.frame.enemies.map(a=>a.position),Infinity)){
    if(!blocked.has(key(cell.pos)))spaces.push(cell.pos);
    if(spaces.length===p.members.length)break;
  }
  if(spaces.length!==p.members.length)throw new RangeError("Not enough room for the pack. Approach from another hex or wait for the spell to expire.");
  const elapsed=Math.floor((now-p.savedAt)/roundMs);
  const rounds=Math.ceil((p.until-now)/roundMs);
  const elapsedMs=rounds*roundMs-(p.until-now);
  const form=summonForm(p.beast,p.mighty);
  const orders:NonNullable<NonNullable<Battle["summons"]>["orders"]>={};
  const members=p.members.map((m,i)=>{
    const conditions=portable(m.conditions,elapsed,now-p.savedAt,caster);
    if(m.clawTurns&&m.clawTurns>elapsed){
      (b.clawTurns??={})[m.id]=m.clawTurns-elapsed;
      conditions.push({id:"paralyzed",name:"Paralyzed",source:"Ghoul claws",duration:-1});
    }
    // Restore the reduced ceiling before group initiative is projected.
    if(m.drain)(b.drain??={})[m.id]=m.drain;
    if(m.order&&m.order!==p.order)orders[m.id]={order:m.order};
    return {id:m.id,position:spaces[i],currentHp:m.currentHp,temporaryHp:m.temporaryHp,conditions};
  });
  const ids=joinPack(b,r,members,p.beast,!!p.mighty,true);
  b.summons={ids,beast:p.beast,rounds,elapsedMs,order:p.order,...(p.mighty?{mighty:true}:{}),
    ...(Object.keys(orders).length?{orders}:{})};
  // The 2014 ambush uses each enemy's original Stealth. Compare only
  // applicable senses. Poison cancels advantage, dim light matters only
  // for a visual check, and noticing a threat does not reveal it to allies.
  if(stealth?.length)for(const a of members){
    const noticed=b.frame.enemies.some((t,i)=>{
      const cue=openingPerception(b,a,t,form.passivePerception,{keenHearing:form.keen==="Keen Hearing and Smell"});
      if(!cue||!(stealth[i]<=cue.passive))return false;
      r.events.push({kind:"effect",message:summonName(b,a.id)+" · "+cue.sense+
        " · passive Perception "+cue.passive+" · noticed the ambush"});
      return true;
    });
    if(!noticed)a.conditions.push({id:"surprised",name:"Surprised",duration:1,source:"Ambush"});
  }
  b.frame.focus={spellName:spell,spellLevel:p.tier,roundsCast:0};
  r.events.push({kind:"effect",message:"Conjure Animals continues · "+ids.length+" spirits · "+rounds+" rounds remaining"});
}
