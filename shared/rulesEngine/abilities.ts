import {layTargets} from "./layOnHands";
import {getRageUses} from "../data/classAbilityRegistry";
import {calculateACWithBreakdown} from "../combatStats";
import type {Character} from "../schema";
import {playerSlowed,slowLimit,type Battle,type Command} from "./battle";
import {active,cannotAct} from "./resolution";
import {resolveCharacter} from "./character";

type Ability=Extract<Command,{kind:"ability"}>["name"];
export type Choice={name:Ability;cost:"Action"|"Bonus"|"Free";reason?:string;remaining?:number;lay?:{targets:ReturnType<typeof layTargets>;modern:boolean}};

// Both the Inn controls and the command handler consume the same decision.
export function abilityChoices(hero:Character,b:Battle):Choice[]{
  const sheet=resolveCharacter(hero),f=b.frame,used=b.resources,modern=b.rules.edition==="2024";
  const {fighter,barbarian,paladin,monk}=sheet.levels,missing=f.hp<b.maxHp;
  const choices:Choice[]=[];
  function offer(name:Ability,cost:Choice["cost"],reason?:string,remaining?:number){
    const blocked=cost==="Bonus"?f.bonus?"Bonus action spent":undefined:
      cost==="Action"&&(f.action||b.slots)?"Action spent":undefined;
    choices.push({name,cost,reason:reason||blocked||slowLimit(b,cost),remaining:remaining==null||!Number.isFinite(remaining)?undefined:Math.max(0,remaining)});
  }
  offer("Dodge","Action");
  if(fighter){
    const winds=modern?2+Number(fighter>=4)+Number(fighter>=10):1;
    const left=winds-(used?.winds??Number(!!used?.wind));
    offer("Second Wind","Bonus",left<=0?"Rest to recover Second Wind":!missing?"Full HP":undefined,left);
    if(sheet.surgeUses){
      const available=sheet.surgeUses-(used?.surges??0);
      offer("Action Surge","Free",playerSlowed(b)?"Slow · no additional action":b.surged?"Already surged this turn":available<=0?"Rest to recover Action Surge":
        !f.action&&(modern||!b.loadingShot)?"Finish your action first":undefined,available);
    }
  }
  if(barbarian){
    if(f.raging&&(!modern||barbarian<15))offer(modern?"Extend Rage":"End Rage","Bonus");
    const left=getRageUses(modern?Math.min(19,barbarian):barbarian)-(used?.rages??0);
    offer("Rage","Bonus",f.raging?"Already raging":left<=0?"Rest to recover Rage":
      calculateACWithBreakdown(sheet.hero).armorType==="heavy"?"Remove heavy armor":undefined,left);
  }
  if(barbarian>=2){
    offer("Reckless Attack","Free",b.reckless?"Already declared":b.attacked?"Declare before first attack":undefined);
  }
  if(monk>=2){
    const left=monk-(used?.ki??0),ids=active(f.conditions);
    const exhausted=left<=0?"Rest to recover "+(modern?"Focus":"Ki"):undefined;
    const pinned=ids.has("grappled")||ids.has("restrained");
    offer("Patient Defense","Bonus",exhausted,left);
    if(!b.mount?.riding)offer("Step of the Wind","Bonus",exhausted||(pinned?"Speed is zero":undefined),left);
    if(!modern){
      if(!b.mount?.riding)offer("Step of the Wind (Disengage)","Bonus",exhausted||(b.disengaged?"Already disengaged":undefined),left);
      if(monk>=7&&(ids.has("charmed")||ids.has("frightened")))offer("Stillness of Mind","Action");
    }
  }
  if(paladin){
    const left=paladin*5-(used?.lay??0);
    const targets=layTargets(hero,b,paladin);
    offer("Lay on Hands",modern?"Bonus":"Action",left<=0?"Long rest required":
      !targets.some(t=>t.missing||left>=5&&t.remedies.length)?"No eligible target in reach":undefined,left);
    choices[choices.length-1].lay={targets,modern};
  }
  return choices;
}

// Only rest clears these counters. Battle completion leaves them intact.
export function recoverAbilities(used:Partial<NonNullable<Battle["resources"]>>,long:boolean,edition:"2014"|"2024",bardLevel=0,keepMountResources=false):NonNullable<Battle["resources"]>{
  const features={...used.features};
  for(const key of ["channelDivinity","wildShape"])delete features[key];
  if(long||bardLevel>=5)delete features.bardicInspiration;
  if(long){
    delete features.infernalLegacy;
    if(!keepMountResources)for(const key of Object.keys(features)){
      if(key.startsWith("mount:damage:"))delete features[key];
      if(edition==="2014"&&key.startsWith("mount:drain:")&&!features["mount:fallen:"+key.slice("mount:drain:".length)])
        delete features[key];
    }
    for(const key of ["indomitable","cleansingTouch","divineSense"])delete features[key];
    if(features.divineIntervention>1)features.divineIntervention--;
    else delete features.divineIntervention;
  }
  const winds=long||edition==="2014"?0:Math.max(0,(used.winds??Number(!!used.wind))-1);
  return {
    ...(used.features?{features}:{}),ki:0,relentless:0,surges:0,wind:winds>0,winds,
    rages:long?0:Math.max(0,(used.rages??0)-(edition==="2024"?1:0)),
    lay:long?0:used.lay??0,
    spentItems:long?[]:used.spentItems??[],
    freeSmite:!long&&!!used.freeSmite,
    endurance:!long&&!!used.endurance
  };
}

// Declaring without attacking never opens the hero to incoming advantage.
export function declareAttack(b:Battle,events:import("./resolution").Trace,meleeTarget?:string){
  if(meleeTarget&&b.mobileTargets&&!b.mobileTargets.includes(meleeTarget)){
    b.mobileTargets.push(meleeTarget);
    const name=b.monsters.find(m=>m.id===meleeTarget)?.name??"Target";
    events.push({kind:"effect",message:"Mobile · "+name+" cannot make an opportunity attack against you this turn"});
  }
  b.attacked=true;
  if(b.reckless!=="armed")return;
  b.reckless="active";
  events.push({kind:"effect",message:"Reckless Attack · attacks against you have advantage until your next turn"});
}

export function dangerSense(hero:Character,b:Battle,visible:boolean){
  const ids=active(b.frame.conditions);
  if(!(resolveCharacter(hero).levels.barbarian>=2)||!b.frame.hp||cannotAct(ids))return;
  if(b.rules.edition==="2014"&&(!visible||ids.has("blinded")||ids.has("deafened")))return;
  return "Danger Sense";
}
