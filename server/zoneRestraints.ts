import {restraintStats,strengthEscape} from "./webEscape";
import {getAbilityMod,calculateSavingThrow,getProficiencyBonus} from "@shared/combatStats";
import {getHexNeighbors,type CombatPosition as Hex} from "@shared/combatAI";
import {dangerSense} from "@shared/rulesEngine/abilities";
import {inArea} from "@shared/rulesEngine/area";
import {key,type Battle} from "@shared/rulesEngine/battle";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {coverBetween} from "@shared/rulesEngine/cover";
import {freedomProtected} from "@shared/rulesEngine/innFreedom";
import {type createResolver,type Status} from "@shared/rulesEngine/resolution";
import type {Character} from "@shared/schema";
import {defenses} from "./actorTurns";
import {observer,sees} from "./battleVision";
import {partySave} from "./divineFeatures";
import {dead} from "./firstAid";
import {wildSave} from "./primalFeatures";

type Zone=NonNullable<Battle["spellZone"]>;
type Engine=ReturnType<typeof createResolver>;
const marked=(s:Status)=>s.id==="restrained"&&s.source==="inn-zone";
export const binding=(name:string)=>name==="web"||name==="entangle";
export const footprint=(z:Zone,p:Hex)=>!z.burned?.includes(key(p))&&inArea(z.center,z.center,p,{type:"cube",size:20});
const inWeb=(b:Battle,z:Zone,p:Hex)=>footprint(z,p)&&coverBetween(b,z.center,p)!=="total";
// The Inn registry uses "spider" for the Giant Spider. Check its actual
// template, never the actor's display name or a different spider-like boss.
export function webWalker(b:Battle,id:string){
  return b.rules.edition==="2014"&&id!=="player"&&b.monsters.some(m=>m.id===id&&m.template==="spider");
}

// Web Sense locates a hidden creature. It gives neither sight nor a reveal
// for other enemies. Recheck connectivity after movement or a cell burning
// away. A separate strand from a ranged Web attack is not this spell.
export function webSense(b:Battle,id:string){
  const z=bindings(b);
  if(z?.name!=="web"||!webWalker(b,id))return false;
  const spider=b.frame.enemies.find(a=>a.id===id&&a.currentHp>0);
  const touches=(p:Hex)=>{
    const map=b.sight,cell=map?.rows[p.r-map.r]?.[p.q-map.q];
    return (!map||!!cell&&cell!=="#")&&inWeb(b,z,p);
  };
  if(!spider||!touches(spider.position)||!touches(b.position))return false;
  const queue=[spider.position],seen=new Set([key(spider.position)]),target=key(b.position);
  for(const cell of queue){
    if(key(cell)===target)return true;
    for(const p of getHexNeighbors(cell.q,cell.r)){
      const k=key(p);
      if(seen.has(k))continue;
      seen.add(k);
      if(touches(p))queue.push(p);
    }
  }
  return false;
}

export function igniteWeb(b:Battle,contains:(p:Hex)=>boolean,r:Engine){
  const z=bindings(b);
  if(z?.name!=="web")return;
  let count=0;
  const index=b.initiative.currentIndex;
  for(let q=z.center.q-3;q<=z.center.q+3;q++)for(let row=z.center.r-3;row<=z.center.r+3;row++){
    const p={q,r:row},cell=key(p);
    if(!inWeb(b,z,p)||z.burning?.[cell]||!contains(p))continue;
    (z.burning??={})[cell]={round:b.round,index};
    count++;
  }
  if(count)r.events.push({kind:"effect",message:"Web catches fire · "+count+" hexes"});
}

// A full round ends when the initiative count that lit this cell returns.
// A skipped or dead caster must not leave an everlasting fire.
export function expireWebFire(b:Battle,z:Zone){
  if(!z.burning)return;
  for(const [cell,lit] of Object.entries(z.burning)){
    if(b.round<=lit.round||b.round===lit.round+1&&b.initiative.currentIndex<lit.index)continue;
    (z.burned??=[]).push(cell);
    delete z.burning[cell];
  }
  cleanupZone(b);
}

function holder(b:Battle,id:string){
  return id==="player"?b.frame:[...b.frame.enemies,...b.frame.party].find(a=>a.id===id);
}
function bindings(b:Battle){
  const z=b.spellZone;
  if(z&&binding(z.name)&&z.rounds>0&&b.frame.focus?.spellName===z.name)return z;
}

// Entangle persists until freed or concentration ends. Web also ends for
// an individual creature displaced outside the affected ground.
export function cleanupZone(b:Battle){
  const z=bindings(b);
  for(const a of [b.frame,...b.frame.enemies,...b.frame.party]){
    if(!a.conditions.some(marked))continue;
    const p="position" in a?a.position:b.position;
    if(!z||z.name==="web"&&(!inWeb(b,z,p)||"id" in a&&webWalker(b,a.id)))
      a.conditions=a.conditions.filter(s=>!marked(s));
  }
}

export function restrain(b:Battle,hero:Character,r:Engine,id:string,prior?:Hex){
  const z=bindings(b),a=holder(b,id);
  if(!z||!a||dead(b,id))return;
  const pc=id==="player",p="position" in a?a.position:b.position;
  if(prior){
    if(z.name!=="web")return;
    cleanupZone(b);
    // A shove during another creature's turn is not a Web entry save.
    if(z.turn!==b.round+":"+id||inWeb(b,z,prior))return;
  }
  if(!inWeb(b,z,p))return;
  if(b.rules.edition==="2014"&&freedomProtected(a.conditions))return;
  if(z.name==="web"&&webWalker(b,id)){
    // Clear a stale spell restraint loaded from a pre-Web Walker save.
    if(a.conditions.some(marked))a.conditions=a.conditions.filter(s=>!marked(s));
    if("currentHp" in a&&a.currentHp)r.events.push({kind:"effect",message:"Giant Spider · Web Walker ignores the webbing"});
    return;
  }
  const {monster,npc,cls,scores,label}=restraintStats(b,hero,id);
  const hp="currentHp" in a?a.currentHp:b.frame.hp;
  if(monster&&!hp)return;
  if(monster?.conditionImmunities.includes("restrained")||pc&&resolveCharacter(hero).conditionImmunities.includes("restrained")){
    r.events.push({kind:"effect",message:label+" · immune to restraint"});
    return;
  }
  const stat=z.name==="web"?"dex":"str";
  const base=getAbilityMod(scores[stat]??10);
  const bonus=pc?wildSave(b,stat)??calculateSavingThrow(hero,stat):monster?.savingThrows?.[stat]??
    base+(npc&&cls?.savingThrows.includes(stat)?getProficiencyBonus(npc.level):0);
  const cover=coverBetween(b,z.center,p);
  if(cover==="total")return;
  const conditions=pc?defenses(b,hero):a.conditions;
  const statuses=hp?conditions:[...conditions,{id:"unconscious",name:"Unconscious",source:"fall",duration:1}];
  const advantage=pc&&stat==="dex"?dangerSense(hero,b,sees(b,observer(b),{id:"web",position:z.center,conditions:[]})):undefined;
  const saved=monster?r.save(label,stat,bonus,z.dc,statuses,cover):
    partySave(b,hero,r,id,label,stat,bonus,z.dc,statuses,cover,advantage,"restrained");
  // A subsequent successful Web save does not replace the escape check.
  if(saved||a.conditions.some(marked))return;
  a.conditions.push({id:"restrained",name:z.name,spellLevel:z.tier,duration:-1,source:"inn-zone",saveDC:z.dc});
  if(pc)b.frame.dodge=false;
  r.events.push({kind:"effect",message:label+" · restrained by "+z.name});
}

// Legacy Web and Entangle use a straight Strength check, not Athletics.
// A true result means the action was spent, even if the check failed.
export function escapeZone(b:Battle,hero:Character,r:Engine,id:string){
  cleanupZone(b);
  const z=bindings(b),a=holder(b,id);
  if(!z||!a||!a.conditions.some(marked)||b.rules.edition==="2014"&&freedomProtected(a.conditions))return false;
  return strengthEscape(b,hero,r,id,z.name,z.dc,()=>{a.conditions=a.conditions.filter(s=>!marked(s))});
}
