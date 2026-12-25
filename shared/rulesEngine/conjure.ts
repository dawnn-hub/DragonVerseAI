import {MONSTER_REGISTRY,type MonsterRegistryEntry} from "../monsterRegistry";

// The Inn DM selects one 2014 stat block for each Conjure Animals option.
export const beasts=["polar_bear","dire_wolf","black_bear","wolf"] as const;
export type Beast=typeof beasts[number];
const baseCount:Record<Beast,number>={polar_bear:1,dire_wolf:2,black_bear:4,wolf:8};
export function packSize(beast:Beast,tier:number){
  return baseCount[beast]*Math.floor((tier-1)/2);
}

type Profile=Pick<MonsterRegistryEntry,"name"|"hitDice"|"hitPoints"|"armorClass"|"speed"|"abilityScores"|"attacks">&{
  knockdown?:number;plural:string;portraitPath?:string;
};
// Basic Rules (2014), Black Bear and Polar Bear. Keep summoned stat blocks
// local so these choices cannot change the encounter generator.
const melee={type:"melee",normal:5} as const;
const forms:Record<Beast,Profile>={
  wolf:{...MONSTER_REGISTRY.wolf,knockdown:11,plural:"Wolves"},
  dire_wolf:{...MONSTER_REGISTRY.dire_wolf,knockdown:13,plural:"Dire Wolves"},
  black_bear:{
    name:"Black Bear",plural:"Black Bears",armorClass:11,hitPoints:19,hitDice:"3d8+6",speed:{walk:40,climb:30},
    abilityScores:{str:15,dex:10,con:14,int:2,wis:12,cha:7},
    attacks:[
      {name:"Bite",toHit:4,damage:"1d6+2",damageType:"piercing",range:melee},
      {name:"Claws",toHit:4,damage:"2d4+2",damageType:"slashing",range:melee}
    ]
  },
  polar_bear:{
    name:"Polar Bear",plural:"Polar Bears",armorClass:12,hitPoints:42,hitDice:"5d10+15",speed:{walk:40,swim:30},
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
