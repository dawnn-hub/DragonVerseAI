import {heroSunlightSensitivity} from "./innSunlight";
import {heroPassive,recruitPassive} from "./ambush";
import {searchSense,visibleFear} from "./battleVision";
import {nearbySenses} from "./keenSenses";
import {mountId} from "./mounted";
import {MONSTER_REGISTRY} from "@shared/innMonsters";
import {innParty} from "@shared/innParty";
import {summonForm} from "@shared/rulesEngine/conjure";
import type {Battle,Frame} from "@shared/rulesEngine/battle";
import {active,revivalPenalty,type createResolver} from "@shared/rulesEngine/resolution";
import type {Character} from "@shared/schema";

type Actor=Frame["enemies"][number];

// One check per shot. Each observer behind three-quarters cover
// compares the same result to their own senses and passive Perception.
function detectionDC(b:Battle,hero:Character,a:Actor,target:Actor){
  const sense=searchSense(b,target,a);
  if(sense==="blindsight"||sense==="unseen")return;
  const victim=active(target.conditions);
  let base:number,keenHearing:boolean|undefined,visualAdvantage=false;
  if(target.id==="player"){
    const form=b.wild&&MONSTER_REGISTRY[b.wild.form];
    base=Math.max(heroPassive(hero,false),form?.senses.passivePerception??0);
    if(form)keenHearing=true; // Wolf and Dire Wolf
    else visualAdvantage=!!b.sight?.playerSeeInvisible; // Attuned Robe of Eyes
  }else if(b.summons?.ids.includes(target.id)){
    const form=summonForm(b.summons.beast);
    base=form.passivePerception;
    keenHearing=form.keen==="Keen Hearing and Smell";
  }else if(target.id===mountId){
    // A trained mastiff has Perception proficiency and Keen Hearing.
    const name=b.mount?.name;
    base=name==="Mastiff"?13:name==="Camel"?9:10;
    if(name==="Mastiff")keenHearing=true;
  }else{
    const npc=innParty(b.levels[0]).find(p=>"companion-"+p.id===target.id);
    if(!npc)return;
    base=recruitPassive(npc)-revivalPenalty(target.conditions);
  }
  // All these beast forms can use smell. A visual bonus (Robe of
  // Eyes) still suffers dim light. Hearing and smell do not.
  const keen=keenHearing!==undefined&&nearbySenses(b,target,a,keenHearing).keen;
  const daylight=target.id==="player"&&heroSunlightSensitivity(b,hero,a.position);
  const penalty=victim.has("poisoned")||visibleFear(b,target,hero.id)||!keen&&(sense==="dim"||daylight);
  return base+(visualAdvantage||keen?5:0)-(penalty?5:0);
}

export function goblinShot(b:Battle,hero:Character,a:Actor,target:Actor,r:ReturnType<typeof createResolver>,protector?:Actor){
  if(b.rules.edition!=="2014"||b.effects?.nimbleEscape||!target.currentHp)return;
  const ids=active(a.conditions);
  if(ids.has("slow")||ids.has("faerie_fire"))return;
  const passive=detectionDC(b,hero,a,target);
  if(passive===undefined)return;
  const dis=ids.has("poisoned")||visibleFear(b,a,hero.id);
  const stealth=r.roll("Goblin · Nimble Escape · bonus action Hide · Stealth",20,dis?2:1,
    MONSTER_REGISTRY.goblin.skills!.stealth!,dis?"low":"sum");
  const hidden=stealth.total>passive;
  r.events.push({kind:"effect",message:"Goblin · Stealth "+stealth.total+" vs passive Perception "+passive+
    (hidden?" · hidden until the shot":" · spotted")});
  const guardDC=protector&&detectionDC(b,hero,a,protector);
  const evadesGuard=guardDC!==undefined&&stealth.total>guardDC;
  if(guardDC!==undefined)r.events.push({kind:"effect",message:"Protection · passive Perception "+guardDC+
    (evadesGuard?" · cannot see the archer":" · spotted the archer")});
  return {hidden,evadesGuard};
}

export function goblinHide(...args:Parameters<typeof goblinShot>){
  return goblinShot(...args)?.hidden??false;
}
