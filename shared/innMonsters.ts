import {INN_BOSSES} from "@shared/innBosses";
import {MONSTER_REGISTRY as ordinary,type MonsterRegistryEntry,type DamageType,type CreatureSize} from "@shared/monsterRegistry";
export type {MonsterRegistryEntry,MonsterAttack} from "@shared/monsterRegistry";

// Encounter-only stats for the Inn's original bosses. The shared display
// templates supply HP, defenses, attacks and CR. No global registry mutation.
const stats:Record<string,[CreatureSize,number[],DamageType[]]>={
  "echo-spider-queen":["Large",[18,16,16,10,14,12],["piercing","bludgeoning"]],
  "ironclad-warlord":["Medium",[20,12,18,12,14,16],["slashing","bludgeoning"]],
  "vampire-spawn":["Medium",[16,16,16,12,12,14],["slashing","piercing"]],
  "storm-myrmidon":["Large",[18,18,16,10,14,12],["thunder","lightning"]],
  "threshold-overlord":["Huge",[22,16,20,20,18,20],["necrotic","force","psychic"]]
};
const xp:Record<number,number>={5:1800,6:2300,7:2900,15:13000};
export const MONSTER_REGISTRY:Record<string,MonsterRegistryEntry>={...ordinary};
for(const [id,b] of Object.entries(INN_BOSSES)){
  const [size,[str,dex,con,int,wis,cha],types]=stats[id];
  MONSTER_REGISTRY[id]={
    id,name:b.name,type:b.creatureType,size,alignment:"unaligned",armorClass:b.ac,hitPoints:b.maxHp,
    hitDice:String(b.maxHp),speed:{walk:b.speed},abilityScores:{str,dex,con,int,wis,cha},
    damageResistances:b.resistances,damageImmunities:b.immunities,damageVulnerabilities:b.vulnerabilities,
    conditionImmunities:b.conditionImmunities,challengeRating:b.cr,experiencePoints:xp[b.cr],
    senses:{darkvision:60,passivePerception:10+Math.floor((wis-10)/2),blindsight:id==="echo-spider-queen"?10:undefined},
    attacks:b.attacks.map((w,i)=>({...w,damageType:types[i],reach:w.range.type==="melee"?w.range.normal:undefined})),
    legendaryActionCount:b.legendaryActions,languages:[],spritePath:"",portraitPath:"",
    lore:{description:b.name,habitat:"",behavior:"",tactics:"",weaknesses:""}
  };
}

// 2014 Basic Rules, Mage. This encounter starts without pre-cast Mage Armor.
export const INN_MAGE:MonsterRegistryEntry={
  id:"mage",name:"Mage",size:"Medium",type:"humanoid",alignment:"any alignment",
  armorClass:12,hitPoints:40,hitDice:"9d8",speed:{walk:30},
  abilityScores:{str:9,dex:14,con:11,int:17,wis:12,cha:11},savingThrows:{int:6,wis:4},
  skills:{arcana:6,history:6},damageResistances:[],damageImmunities:[],damageVulnerabilities:[],
  conditionImmunities:[],senses:{passivePerception:11},languages:["Common","Draconic","Elvish","Dwarvish"],
  challengeRating:6,experiencePoints:2300,
  attacks:[{name:"Dagger",damage:"1d4+2",damageType:"piercing",toHit:5,range:{type:"melee",normal:5},reach:5}],
  spritePath:ordinary.bandit.spritePath,portraitPath:ordinary.bandit.portraitPath,
  lore:{description:"An arcane duelist.",habitat:"Ruins",behavior:"Keeps enemies in sight.",
    tactics:"Fires Magic Missile or Fire Bolt and interrupts spellcasters.",weaknesses:"Break line of sight or cast Shield."}
};
MONSTER_REGISTRY.mage=INN_MAGE;

// Only the Inn bestiary presents the 2014 combat engine's attack details.
MONSTER_REGISTRY.spider={...ordinary.spider,attacks:ordinary.spider.attacks.map(attack=>{
  if(attack.name==="Bite")return {...attack,additionalEffects:
    "2014 · DC 11 Constitution save for half of 2d8 poison damage. If the poison drops you to 0 HP, you stabilize. Its poison and paralysis last an hour, even after healing."};
  if(attack.name==="Web")return {...attack,additionalEffects:
    "2014 · Recharge 5–6. A hit restrains you. Use an action for a DC 12 Strength check or attack the strands (AC 10, 5 HP). Fire deals double damage. Bludgeoning, poison and psychic damage have no effect."};
  return attack;
})};
