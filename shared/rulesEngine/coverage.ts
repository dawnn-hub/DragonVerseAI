import {hasASIAtLevel} from "../leveling";

// Only advertise the specific behavior that has an Inn implementation.
export const innAutomation:Record<string,string>={
  "second-wind":"Bonus action and rest recovery",
  "action-surge":"Additional action after a spent action",
  "feral-instinct":"Initiative advantage",
  "brutal-critical":"Extra melee weapon dice in 2014 rules",
  "reckless-attack":"Declare before attacking, Strength weapon advantage and incoming exposure",
  "danger-sense":"Dexterity saves against lair effects and 2024 grapples",
  "relentless-rage":"Survival saves with escalating DC until rest",
  "patient-defense":"Dodge, 2024 Disengage and Heightened Focus temporary HP",
  "step-of-the-wind":"Bonus Dash or Disengage, combined with 2024 Focus",
  "stillness-of-mind":"2014 action to end one charm or fear",
  rage:"Physical resistance and Strength damage",
  "sneak-attack":"Eligible weapon hits",
  "cunning-action":"Dash and Disengage",
  "uncanny-dodge":"Incoming attack reaction",
  evasion:"Chain Lightning in the Storm Myrmidon lair",
  "lay-on-hands":"Self healing, up to 5 HP per use",
  "divine-smite":"Melee hits during your Attack action",
  attack:"Equipped weapon",
  dash:"Movement",
  disengage:"Opportunity attack prevention",
  dodge:"Defensive action",
  help:"Assist a companion's attack",
  ready:"Melee interception",
  "use-object":"Healing potions",
  shove:"Push or knock prone",
  grapple:"Grab, drag and release"
};

export const featChoices=[
  {name:"Tough",effect:"+2 maximum HP per level"},
  {name:"Alert",effect:"Initiative bonus"},
  {name:"Mobile",effect:"+10 ft walking speed in 2014 rules"},
  {name:"Sharpshooter",effect:"Ignore cover bonuses and long-range disadvantage with ranged weapons"},
  {name:"Crossbow Expert",effect:"Ignore crossbow loading and close-range disadvantage on ranged weapon attacks"}
];
export function featSlots(cls:string,level:number){
  return Array.from({length:level},(_,i)=>i+1).filter(n=>hasASIAtLevel(n,cls)).length;
}
