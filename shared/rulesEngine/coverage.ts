import {hasASIAtLevel} from "../leveling";

// Only advertise the specific behavior that has an Inn implementation.
export const innAutomation:Record<string,string>={
  indomitable:"Arm a failed saving throw reroll",
  hide:"Rogue bonus Stealth, detection, attack and movement reveal",
  "hide-action":"Stealth behind cover or out of view, followed by enemy Search",
  "divine-sense":"Current nearby signatures",
  "aura-of-protection":"Nearby ally and self saving throws",
  "cleansing-touch":"Remove a supported spell effect from self or adjacent ally",
  "channel-divinity-turn-undead":"Turn nearby undead and break turning on damage",
  "destroy-undead":"Destroy qualifying undead on failed Turn saves",
  "divine-intervention":"Mass Heal outcome with cooldown",
  "arcane-recovery":"Choose spent slots up to the short-rest budget",
  "font-of-magic":"Convert sorcery points and slots until long rest",
  metamagic:"Distant, Quickened, Subtle and Extended Spell",
  "bardic-inspiration":"Companion attack and saving throw assistance",
  "song-of-rest":"One additional recovery die per listener spending Hit Dice",
  countercharm:"Fear and charm save support",
  "flurry-of-blows":"Two separate unarmed attacks for one ki",
  "stunning-strike":"Qualifying player melee hits and Flurry",
  "favored-enemy":"Advantage on chosen creature category recall checks",
  "natural-explorer":"Expertise on proficient recall checks in familiar terrain",
  "primeval-awareness":"Detect qualifying creature types in the generated zone",
  "hide-in-plain-sight":"Ten stationary preparation actions and camouflage bonus",
  vanish:"Ranger bonus Hide",
  "eldritch-invocations":"Agonizing Blast, Eldritch Spear, Devil's Sight, Armor of Shadows and Fiendish Vigor",
  "pact-boon":"Pact of the Tome cantrip selection",
  "mystic-arcanum":"One supported spell per tier from 6 to 9",
  "wild-shape":"Wolf and Dire Wolf, overflow damage and reversion",
  "timeless-body":"One tenth aging on the saved expedition clock",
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
  "lay-on-hands":"Allocate touch healing and cure tracked conditions on yourself or a companion",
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
  {name:"Mobile",effect:"2014 · +10 ft speed, Dash ignores difficult terrain, melee attacks prevent that foe’s opportunity attacks this turn"},
  {name:"Sharpshooter",effect:"Ignore cover bonuses and long-range disadvantage with ranged weapons"},
  {name:"Crossbow Expert",effect:"Ignore crossbow loading and close-range disadvantage on ranged weapon attacks"}
];
export function featSlots(cls:string,level:number){
  return Array.from({length:level},(_,i)=>i+1).filter(n=>hasASIAtLevel(n,cls)).length;
}
