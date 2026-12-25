import {MONSTER_REGISTRY,type MonsterRegistryEntry} from "../monsterRegistry";

// The Inn DM offers these 2014 stat blocks at each Conjure Animals tier.
export const beasts=["polar_bear","dire_wolf","black_bear","wolf","brown_bear","giant_badger"] as const;
export type Beast=typeof beasts[number];
const baseCount={"2":1,"1":2,"1/2":4,"1/4":8};
export function packSize(beast:Beast,tier:number){
  return baseCount[forms[beast].cr]*Math.floor((tier-1)/2);
}
export function summonLabel(beast:Beast,tier:number){
  const m=forms[beast],count=packSize(beast,tier);
  return count+" "+(count===1?m.name:m.plural)+" · CR "+m.cr;
}

type Profile=Pick<MonsterRegistryEntry,"name"|"hitDice"|"hitPoints"|"armorClass"|"speed"|"abilityScores"|"attacks">&{
  passivePerception:number;keen:"Keen Smell"|"Keen Hearing and Smell";
  cr:keyof typeof baseCount;darkvision?:number;knockdown?:number;plural:string;portraitPath?:string;
};
// Basic Rules (2014), monster stat blocks. Keep summoned stat blocks
// local so these choices cannot change the encounter generator.
const melee={type:"melee",normal:5} as const;
const forms:Record<Beast,Profile>={
  wolf:{...MONSTER_REGISTRY.wolf,passivePerception:MONSTER_REGISTRY.wolf.senses.passivePerception,
    keen:"Keen Hearing and Smell",cr:"1/4",knockdown:11,plural:"Wolves"},
  dire_wolf:{...MONSTER_REGISTRY.dire_wolf,passivePerception:MONSTER_REGISTRY.dire_wolf.senses.passivePerception,
    keen:"Keen Hearing and Smell",cr:"1",knockdown:13,plural:"Dire Wolves"},
  giant_badger:{
    passivePerception:11,keen:"Keen Smell",
    cr:"1/4",name:"Giant Badger",plural:"Giant Badgers",armorClass:10,hitPoints:13,hitDice:"2d8+4",
    speed:{walk:30,burrow:10},darkvision:30,
    abilityScores:{str:13,dex:10,con:15,int:2,wis:12,cha:5},
    attacks:[
      {name:"Bite",toHit:3,damage:"1d6+1",damageType:"piercing",range:melee},
      {name:"Claws",toHit:3,damage:"2d4+1",damageType:"slashing",range:melee}
    ]
  },
  black_bear:{
    passivePerception:13,keen:"Keen Smell",
    cr:"1/2",name:"Black Bear",plural:"Black Bears",armorClass:11,hitPoints:19,hitDice:"3d8+6",speed:{walk:40,climb:30},
    abilityScores:{str:15,dex:10,con:14,int:2,wis:12,cha:7},
    attacks:[
      {name:"Bite",toHit:4,damage:"1d6+2",damageType:"piercing",range:melee},
      {name:"Claws",toHit:4,damage:"2d4+2",damageType:"slashing",range:melee}
    ]
  },
  brown_bear:{
    passivePerception:13,keen:"Keen Smell",
    cr:"1",name:"Brown Bear",plural:"Brown Bears",armorClass:11,hitPoints:34,hitDice:"4d10+12",speed:{walk:40,climb:30},
    abilityScores:{str:19,dex:10,con:16,int:2,wis:13,cha:7},
    attacks:[
      {name:"Bite",toHit:6,damage:"1d8+4",damageType:"piercing",range:melee},
      {name:"Claws",toHit:6,damage:"2d6+4",damageType:"slashing",range:melee}
    ]
  },
  polar_bear:{
    passivePerception:13,keen:"Keen Smell",
    cr:"2",name:"Polar Bear",plural:"Polar Bears",armorClass:12,hitPoints:42,hitDice:"5d10+15",speed:{walk:40,swim:30},
    abilityScores:{str:20,dex:10,con:16,int:2,wis:13,cha:7},
    attacks:[
      {name:"Bite",toHit:7,damage:"1d8+5",damageType:"piercing",range:melee},
      {name:"Claws",toHit:7,damage:"2d6+5",damageType:"slashing",range:melee}
    ]
  }
};
export function summonForm(beast:string|undefined,mighty=false){
  const m=forms[beasts.find(id=>id===beast)??"dire_wolf"];
  return mighty?{...m,hitPoints:m.hitPoints+2*parseInt(m.hitDice,10)}:m;
}
