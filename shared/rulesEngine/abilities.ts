import {getRageUses} from "../data/classAbilityRegistry";
import {calculateACWithBreakdown} from "../combatStats";
import type {Character} from "../schema";
import type {Battle,Command} from "./battle";
import {resolveCharacter} from "./character";

type Ability=Extract<Command,{kind:"ability"}>["name"];
export type Choice={name:Ability;cost:"Action"|"Bonus"|"Free";reason?:string;remaining?:number};

// Both the Inn controls and the command handler consume the same decision.
export function abilityChoices(hero:Character,b:Battle):Choice[]{
  const sheet=resolveCharacter(hero),f=b.frame,used=b.resources,modern=b.rules.edition==="2024";
  const {fighter,barbarian,paladin}=sheet.levels,missing=f.hp<b.maxHp;
  const choices:Choice[]=[];
  function offer(name:Ability,cost:Choice["cost"],reason?:string,remaining?:number){
    const blocked=cost==="Bonus"?f.bonus?"Bonus action spent":undefined:
      cost==="Action"&&(f.action||b.slots)?"Action spent":undefined;
    choices.push({name,cost,reason:reason||blocked,remaining:remaining==null||!Number.isFinite(remaining)?undefined:Math.max(0,remaining)});
  }
  offer("Dodge","Action");
  if(fighter){
    const winds=modern?2+Number(fighter>=4)+Number(fighter>=10):1;
    const left=winds-(used?.winds??Number(!!used?.wind));
    offer("Second Wind","Bonus",left<=0?"Rest to recover Second Wind":!missing?"Full HP":undefined,left);
    if(sheet.surgeUses){
      const available=sheet.surgeUses-(used?.surges??0);
      offer("Action Surge","Free",b.surged?"Already surged this turn":available<=0?"Rest to recover Action Surge":
        !f.action?"Finish your action first":undefined,available);
    }
  }
  if(barbarian){
    const left=getRageUses(barbarian)-(used?.rages??0);
    offer("Rage","Bonus",f.raging?"Already raging":left<=0?"Rest to recover Rage":
      calculateACWithBreakdown(sheet.hero).armorType==="heavy"?"Remove heavy armor":undefined,left);
  }
  if(paladin){
    const left=paladin*5-(used?.lay??0);
    offer("Lay on Hands",modern?"Bonus":"Action",left<=0?"Long rest required":!missing?"Full HP":undefined,left);
  }
  return choices;
}

// Only rest clears these counters. Battle completion leaves them intact.
export function recoverAbilities(used:Partial<NonNullable<Battle["resources"]>>,long:boolean,edition:"2014"|"2024"):NonNullable<Battle["resources"]>{
  const winds=long||edition==="2014"?0:Math.max(0,(used.winds??Number(!!used.wind))-1);
  return {
    surges:0,wind:winds>0,winds,
    rages:long?0:Math.max(0,(used.rages??0)-(edition==="2024"?1:0)),
    lay:long?0:used.lay??0,
    spentItems:long?[]:used.spentItems??[],
    freeSmite:!long&&!!used.freeSmite,
    endurance:!long&&!!used.endurance
  };
}
