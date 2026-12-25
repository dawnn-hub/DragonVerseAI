import {MONSTER_REGISTRY} from "@shared/innMonsters";
import {getAbilityMod,getProficiencyBonus} from "@shared/combatStats";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {active,type createResolver,type Trace} from "@shared/rulesEngine/resolution";
import type {Character} from "@shared/schema";
import {getScaledAbilityScores,NPC_CLASS_TEMPLATES} from "@shared/npcCompanions";
import type {Battle,Frame,Setup} from "@shared/rulesEngine/battle";
import {hexDistance} from "@shared/combatAI";
import {terrainCover} from "@shared/rulesEngine/cover";
import {observer,searchSense} from "./battleVision";
import {heroSunlightSensitivity} from "./innSunlight";
import {nearbySenses} from "./keenSenses";

type Actor=Pick<Frame["enemies"][number],"id"|"position"|"conditions">;

// Keep the same trained Perception, expertise and Observant bonuses for
// ambushes at initiative and a new attempt to hide during the encounter.
export function heroPassive(hero:Character,modern:boolean,sheet=resolveCharacter(hero)){
  const skill=(hero.skills as Record<string,{proficient?:boolean;expertise?:boolean}>)?.perception;
  const bonus=getProficiencyBonus(hero.level)*(skill?.expertise?2:skill?.proficient?1:0);
  return 10+getAbilityMod(sheet.hero.wis)+bonus+(!modern&&sheet.feats.has("observant")?5:0);
}
export function recruitPassive(p:{class:string;level:number}){
  const npc=NPC_CLASS_TEMPLATES[p.class.toLowerCase()];
  const wis=npc?getScaledAbilityScores(npc.baseStats,npc.primaryAbility,p.level).wis:10;
  return 10+getAbilityMod(wis);
}

export function rollAmbush(enemies:{monsterId:string}[],r:ReturnType<typeof createResolver>){
  return enemies.map(e=>{
    const m=MONSTER_REGISTRY[e.monsterId];
    return r.roll(m.name+" · Ambush Stealth",20,1,m.skills?.stealth??getAbilityMod(m.abilityScores.dex)).total;
  });
}

export function previewSurprise(hero:Character,party:Setup["party"],stealth:readonly number[],events:Trace){
  const surprised=new Set<string>();
  function check(id:string,name:string,passive:number){
    const missed=stealth.length>0&&stealth.every(n=>n>passive&&n>=15);
    if(missed)surprised.add(id);
    events.push({kind:"effect",message:name+" · passive Perception "+passive+
      (missed?" · surprised":" · spotted the ambush")});
  }
  check("player",hero.name,heroPassive(hero,true));
  for(const p of party)if(p.currentHp)check(p.id,p.name,recruitPassive(p));
  return surprised;
}

export function openingPerception(b:Battle,a:Actor,t:Actor,base:number,
  {glare=false,robe=false,keenHearing}: {glare?:boolean;robe?:boolean;keenHearing?:boolean}={}){
  const own=active(a.conditions);
  if(own.has("unconscious"))return;
  const penalized=own.has("poisoned");
  const ordinary=base-(penalized?5:0);
  const keen=keenHearing!==undefined&&nearbySenses(b,a,t,keenHearing).keen;
  if(keen)return {passive:penalized?base:base+5,sense:keen};
  // Inn acoustic ruling. Only nearby movement supplies a reliable cue.
  // A solid barrier blocks that cue. Magical darkness and fog do not.
  const audible=hexDistance(a.position,t.position)<=2&&!own.has("deafened")&&!own.has("silenced")&&
    !active(t.conditions).has("silenced")&&terrainCover(b,a.position,t.position)!=="total";
  const sight=searchSense(b,a,t);
  if(sight==="blindsight")return {passive:ordinary,sense:"blindsight"};
  if(sight==="unseen")return audible?{passive:ordinary,sense:"hearing"}:undefined;
  const visualPenalty=penalized||glare||sight==="dim";
  const visual=base+(robe?5:0)-(visualPenalty?5:0);
  return audible&&ordinary>=visual?{passive:ordinary,sense:"hearing"}:{passive:visual,sense:"sight"};
}

// Resolve the saved Stealth rolls against the actual opening positions and
// senses. One noticed threat prevents surprise for that observer only.
export function markOpeningSurprise(b:Battle,hero:Character,party:Setup["party"],stealth:readonly number[],events:Trace,
  revivalPenalty:(id:string)=>number){
  const sheet=resolveCharacter(hero);
  function check(a:Actor,name:string,base:number,alert=false){
    if(alert){
      events.push({kind:"effect",message:name+" · passive Perception "+base+" · Alert"});
      return;
    }
    const cues=b.frame.enemies.map((t,i)=>{
      const sense=openingPerception(b,a,t,base,a.id==="player"?{
        glare:heroSunlightSensitivity(b,hero,t.position),robe:!b.wild&&!!b.sight?.playerSeeInvisible
      }:undefined);
      return sense&&{...sense,stealth:stealth[i]};
    });
    const noticed=cues.find(c=>c&&c.stealth<=c.passive);
    if(!noticed)a.conditions.push({id:"surprised",name:"Surprised",duration:1,source:"Ambush"});
    const best=noticed??cues.reduce<(typeof cues)[number]>((top,cue)=>cue&&(!top||cue.passive>top.passive)?cue:top,undefined);
    events.push({kind:"effect",message:name+(best?" · passive Perception "+best.passive+" ("+best.sense+")":" · no sensory cue")+
      (noticed?" · spotted the ambush":" · surprised")});
  }
  check(observer(b),hero.name,heroPassive(hero,false,sheet),sheet.feats.has("alert"));
  for(const p of party){
    const actor=b.frame.party.find(a=>a.id===p.id&&a.currentHp>0);
    if(actor)check(actor,p.name,recruitPassive(p)-revivalPenalty(p.id));
  }
}
