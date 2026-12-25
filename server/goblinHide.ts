import {heroPassive,recruitPassive} from "./ambush";
import {searchSense,visibleFear} from "./battleVision";
import {mountId} from "./mounted";
import {MONSTER_REGISTRY} from "@shared/innMonsters";
import {innParty} from "@shared/innParty";
import {summonForm} from "@shared/rulesEngine/conjure";
import type {Battle,Frame} from "@shared/rulesEngine/battle";
import {active,type createResolver} from "@shared/rulesEngine/resolution";
import type {Character} from "@shared/schema";

type Actor=Frame["enemies"][number];

// Like the adventurer's Hide action, the Inn treats three-quarters
// terrain cover as sufficient to break clear sight. Compare only the
// intended victim's Perception. This hide lasts for exactly one shot.
export function goblinHide(b:Battle,hero:Character,a:Actor,target:Actor,r:ReturnType<typeof createResolver>){
  if(b.rules.edition!=="2014"||b.effects?.nimbleEscape||!target.currentHp)return false;
  const ids=active(a.conditions);
  if(ids.has("slow")||ids.has("faerie_fire"))return false;
  const sense=searchSense(b,target,a);
  if(sense==="blindsight"||sense==="unseen")return false;
  const victim=active(target.conditions);
  let base:number,advantage=false;
  if(target.id==="player"){
    const form=b.wild&&MONSTER_REGISTRY[b.wild.form];
    base=Math.max(heroPassive(hero,false),form?.senses.passivePerception??0);
    advantage=!form&&!!b.sight?.playerSeeInvisible; // Attuned Robe of Eyes
  }else if(b.summons?.ids.includes(target.id)){
    const form=summonForm(b.summons.beast);
    base=form.passivePerception;
    advantage=form.keen==="Keen Hearing and Smell"&&!victim.has("deafened")&&
      !victim.has("silenced")&&!ids.has("silenced");
  }else if(target.id===mountId){
    // A trained mastiff has Perception proficiency and Keen Hearing.
    const name=b.mount?.name;
    base=name==="Mastiff"?13:name==="Camel"?9:10;
    advantage=name==="Mastiff"&&!victim.has("deafened")&&!victim.has("silenced")&&!ids.has("silenced");
  }else{
    const npc=innParty(b.levels[0]).find(p=>"companion-"+p.id===target.id);
    if(!npc)return false;
    base=recruitPassive(npc);
  }
  const penalty=victim.has("poisoned")||visibleFear(b,target,hero.id)||sense==="dim"&&
    !(advantage&&target.id!=="player");
  const passive=base+(advantage?5:0)-(penalty?5:0);
  const dis=ids.has("poisoned")||visibleFear(b,a,hero.id);
  const stealth=r.roll("Goblin · Nimble Escape · bonus action Hide · Stealth",20,dis?2:1,
    MONSTER_REGISTRY.goblin.skills!.stealth!,dis?"low":"sum");
  const hidden=stealth.total>passive;
  r.events.push({kind:"effect",message:"Goblin · Stealth "+stealth.total+" vs passive Perception "+passive+
    (hidden?" · hidden until the shot":" · spotted")});
  return hidden;
}
