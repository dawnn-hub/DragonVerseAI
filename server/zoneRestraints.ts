import {guidedTotal} from "./guidance";
import {getAbilityMod,calculateSavingThrow,getProficiencyBonus} from "@shared/combatStats";
import type {CombatPosition as Hex} from "@shared/combatAI";
import {MONSTER_REGISTRY} from "@shared/innMonsters";
import {NPC_CLASS_TEMPLATES,getScaledAbilityScores} from "@shared/npcCompanions";
import {dangerSense} from "@shared/rulesEngine/abilities";
import {inArea} from "@shared/rulesEngine/area";
import {key,type Battle} from "@shared/rulesEngine/battle";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {coverBetween} from "@shared/rulesEngine/cover";
import {active,cannotAct,type createResolver,type Status} from "@shared/rulesEngine/resolution";
import type {Character} from "@shared/schema";
import {defenses,profile} from "./actorTurns";
import {observer,sees,visibleFear} from "./battleVision";
import {partySave,inspiration} from "./divineFeatures";
import {dead} from "./firstAid";
import {wildSave} from "./primalFeatures";

type Zone=NonNullable<Battle["spellZone"]>;
type Engine=ReturnType<typeof createResolver>;
const marked=(s:Status)=>s.id==="restrained"&&s.source==="inn-zone";
export const binding=(name:string)=>name==="web"||name==="entangle";
export const footprint=(z:Zone,p:Hex)=>!z.burned?.includes(key(p))&&inArea(z.center,z.center,p,{type:"cube",size:20});
const inWeb=(b:Battle,z:Zone,p:Hex)=>footprint(z,p)&&coverBetween(b,z.center,p)!=="total";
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
    if(!z||z.name==="web"&&!inWeb(b,z,p))a.conditions=a.conditions.filter(s=>!marked(s));
  }
}

function actorStats(b:Battle,hero:Character,id:string){
  const def=b.monsters.find(m=>m.id===id);
  const monster=def&&MONSTER_REGISTRY[def.template];
  const ally=b.frame.party.find(a=>a.id===id);
  const npc=ally&&b.levels?profile(b,ally):undefined;
  const cls=npc&&NPC_CLASS_TEMPLATES[npc.class.toLowerCase()];
  const scores=monster?.abilityScores??(npc&&cls?getScaledAbilityScores(cls.baseStats,cls.primaryAbility,npc.level):
    b.wild&&id==="player"?MONSTER_REGISTRY[b.wild.form].abilityScores:hero);
  return {monster,ally,npc,cls,scores,label:def?.name??npc?.name??(id==="player"?hero.name:id)};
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
  const {monster,npc,cls,scores,label}=actorStats(b,hero,id);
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
  const z=bindings(b),a=holder(b,id),pc=id==="player";
  if(!z||!a||!a.conditions.some(marked)||!("currentHp" in a?a.currentHp:b.frame.hp))return false;
  if(pc&&(b.frame.action||b.slots))return false;
  const ids=active(pc?defenses(b,hero):a.conditions);
  if(cannotAct(ids)||ids.has("surprised"))return false;
  const {scores,label,ally}=actorStats(b,hero,id);
  const levels=pc?resolveCharacter(hero).levels:undefined;
  const half=levels&&(levels.bard>=2||levels.fighter>=7&&/champion/i.test(hero.subclass??""))?
    (levels.fighter>=7&&/champion/i.test(hero.subclass??"")?Math.ceil:Math.floor)(getProficiencyBonus(hero.level)/2):0;
  const mod=getAbilityMod(scores.str??10)+half;
  const from="currentHp" in a?a:observer(b);
  const high=ids.has("rage"),low=ids.has("poisoned")||visibleFear(b,from,hero.id)||ids.has("armor_penalty");
  if(pc)b.frame.action=true;
  const roll=r.roll(label+" · Strength to escape "+z.name+" DC "+z.dc,20,high===low?1:2,mod,high===low?"sum":high?"high":"low");
  let total=roll.total;
  if(levels&&levels.barbarian>=18)total=Math.max(total,scores.str??10);
  total=guidedTotal(b,r,hero.id,id,"Strength to escape "+z.name,total,z.dc);
  if(ally&&total<z.dc)total+=inspiration(b,ally,r)(z.dc-total);
  if(total>=z.dc)a.conditions=a.conditions.filter(s=>!marked(s));
  r.events.push({kind:"effect",message:label+(total>=z.dc?" escapes ":" remains restrained by ")+z.name});
  return true;
}
