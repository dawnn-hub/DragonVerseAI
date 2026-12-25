import {guidedTotal} from "./guidance";
import {crossesForce} from "@shared/rulesEngine/cover";
import {hexDistance} from "@shared/combatAI";
import {getAbilityMod} from "@shared/combatStats";
import {innParty,type Companion} from "@shared/innParty";
import {getScaledAbilityScores,NPC_CLASS_TEMPLATES} from "@shared/npcCompanions";
import type {Battle,Frame} from "@shared/rulesEngine/battle";
import {active,revivalPenalty,type createResolver} from "@shared/rulesEngine/resolution";
import type {Character} from "@shared/schema";
import {consumeSpellSlot,findLowestAvailableSlot,getSpellSlots} from "@shared/spellcasting";
import {sees,visibleFear} from "./battleVision";
import {inspiration} from "./divineFeatures";
import {blockedReaction,reveal} from "./opportunity";

type Actor=Frame["party"][number];
type Engine=ReturnType<typeof createResolver>;
type Hit=Pick<ReturnType<Engine["attack"]>,"hit"|"canShield"|"canDodge">;

function available(b:Battle,a:Actor){
  if(b.rules.edition!=="2014"||!a.currentHp||b.spentReactions?.includes(a.id)||!b.levels?.[0])return;
  const ids=active(a.conditions);
  if(blockedReaction(b,ids))return;
  return innParty(b.levels[0]).find(n=>"companion-"+n.id===a.id);
}

// Reactions use the same persisted spell slots and reaction as companion
// actions and opportunity attacks. Prefer a guaranteed counter if available.
function cast(b:Battle,a:Actor,npc:Companion,name:string,incoming=0){
  const resource=b.partyResources?.[a.id];
  if(!resource||!npc.preparedSpells.includes(name))return;
  const max=getSpellSlots(npc.class.toLowerCase(),npc.level);
  const lowest=(level:number)=>findLowestAvailableSlot(resource.used,max,level);
  const tier=name==="Shield"?lowest(1):lowest(Math.max(3,incoming))??lowest(3);
  if(!tier)return;
  resource.used=consumeSpellSlot(resource.used,tier);
  (b.spentReactions??=[]).push(a.id);
  return tier;
}

export function expireCompanionShield(a:Actor){
  a.conditions=a.conditions.filter(c=>c.id!=="shield"||c.source!==a.id);
}

export function companionDefense(b:Battle,hero:Character,r:Engine,a:Actor,hit:Hit){
  if(!hit.hit)return;
  const npc=available(b,a);
  if(!npc)return;
  if(hit.canDodge&&npc.class==="Rogue"&&npc.level>=5){
    (b.spentReactions??=[]).push(a.id);
    r.events.push({kind:"reaction",message:npc.name+" · Uncanny Dodge · attack damage halved"});
    return "dodge";
  }
  if(!hit.canShield||active(a.conditions).has("shield"))return;
  if(shield(b,hero,r,a,npc,false))return "shield";
}

function shield(b:Battle,hero:Character,r:Engine,a:Actor,npc:Companion,missile:boolean){
  if(active(a.conditions).has("silenced"))return false;
  const tier=cast(b,a,npc,"Shield");
  if(!tier)return false;
  reveal(b,a,hero.id,false);
  // The general round tick runs on the player's initiative. This expires
  // separately at the start of this particular companion's next turn.
  a.conditions.push({id:"shield",name:"Shield",duration:-1,source:a.id,spellLevel:tier});
  const outcome=missile?"+5 AC until next turn":"+5 AC, attack misses";
  r.events.push({kind:"reaction",message:npc.name+" · Shield (level "+tier+") · "+outcome});
  return true;
}

// No saving throw or attack roll. The Shield trigger is being targeted,
// so even an unseen caster's entire volley can be stopped by a single slot.
export function preferMissileShield(b:Battle,a:Actor){
  if(b.rules.edition!=="2014")return false;
  const ids=active(a.conditions);
  if(ids.has("shield"))return true;
  const npc=available(b,a),resource=b.partyResources?.[a.id];
  return !!(npc&&resource&&!ids.has("silenced")&&npc.preparedSpells.includes("Shield")&&
    findLowestAvailableSlot(resource.used,getSpellSlots(npc.class.toLowerCase(),npc.level),1));
}

export function companionMissileShield(b:Battle,hero:Character,r:Engine,a:Actor){
  if(b.rules.edition!=="2014")return false;
  if(active(a.conditions).has("shield"))return true;
  const npc=available(b,a);
  return !!npc&&shield(b,hero,r,a,npc,true);
}

export function companionCounter(b:Battle,hero:Character,r:Engine,caster:Actor,spell:string,incoming:number,
  respond?:(responder:Actor,tier:number,name:string)=>boolean){
  if(b.rules.edition!=="2014")return false;
  for(const a of b.frame.party){
    const npc=available(b,a);
    if(!npc||!npc.preparedSpells.includes("Counterspell")||hexDistance(a.position,caster.position)>12||crossesForce(b,a.position,caster.position)||!sees(b,a,caster))continue;
    // The 2014 spell has a somatic component only, so silence is no bar.
    const tier=cast(b,a,npc,"Counterspell",incoming);
    if(!tier)continue;
    // Spend before permitting a response. An interrupted spell still ends
    // ordinary Invisibility but never makes an ability check.
    const interrupted=respond?.(a,tier,npc.name);
    reveal(b,a,hero.id,false);
    if(interrupted)continue;
    let success=true;
    if(incoming>tier){
      const cls=NPC_CLASS_TEMPLATES[npc.class.toLowerCase()];
      const stats=getScaledAbilityScores(cls.baseStats,cls.primaryAbility,npc.level);
      const mod=getAbilityMod(stats[cls.primaryAbility]);
      const poisoned=active(a.conditions).has("poisoned"),frightened=visibleFear(b,a);
      const low=poisoned||frightened;
      const reasons=(poisoned?" · poisoned":"")+(frightened?" · frightened":"");
      const dc=10+incoming;
      const penalty=revivalPenalty(a.conditions);
      const check=r.roll(npc.name+" · Counterspell check DC "+dc+reasons+(penalty?" · Raise Dead −"+penalty:""),
        20,low?2:1,mod-penalty,low?"low":"sum").total;
      const total=guidedTotal(b,r,hero.id,a.id,npc.name+" · Counterspell",check,dc);
      success=total+inspiration(b,a,r)(dc-total)>=dc;
    }
    r.events.push({kind:"reaction",message:npc.name+" · Counterspell (level "+tier+") · "+spell+
      (success?" interrupted":" continues")});
    if(success)return true;
  }
  return false;
}
