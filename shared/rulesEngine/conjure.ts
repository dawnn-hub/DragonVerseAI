import {MONSTER_REGISTRY,type MonsterRegistryEntry} from "../monsterRegistry";

// The Inn DM offers these 2014 stat blocks at each Conjure Animals tier.
export const beasts=["polar_bear","dire_wolf","black_bear","wolf","brown_bear","giant_badger","tiger","saber_toothed_tiger","lion","panther"] as const;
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
  packTactics?:boolean;
  pounce?:{dc:number;primary:"Claw"|"Bite"};
  cr:keyof typeof baseCount;darkvision?:number;knockdown?:number;plural:string;portraitPath?:string;
};
// Basic Rules (2014), monster stat blocks. Keep summoned stat blocks
// local so these choices cannot change the encounter generator.
const melee={type:"melee",normal:5} as const;
const forms:Record<Beast,Profile>={
  wolf:{...MONSTER_REGISTRY.wolf,passivePerception:MONSTER_REGISTRY.wolf.senses.passivePerception,
    keen:"Keen Hearing and Smell",packTactics:true,cr:"1/4",knockdown:11,plural:"Wolves"},
  dire_wolf:{...MONSTER_REGISTRY.dire_wolf,passivePerception:MONSTER_REGISTRY.dire_wolf.senses.passivePerception,
    keen:"Keen Hearing and Smell",packTactics:true,cr:"1",knockdown:13,plural:"Dire Wolves"},
  lion:{
    passivePerception:13,keen:"Keen Smell",packTactics:true,pounce:{dc:13,primary:"Bite"},
    cr:"1",name:"Lion",plural:"Lions",armorClass:12,hitPoints:26,hitDice:"4d10+4",speed:{walk:50},
    abilityScores:{str:17,dex:15,con:13,int:3,wis:12,cha:8},
    attacks:[
      {name:"Bite",toHit:5,damage:"1d8+3",damageType:"piercing",range:melee},
      {name:"Claw",toHit:5,damage:"1d6+3",damageType:"slashing",range:melee}
    ]
  },
  panther:{
    passivePerception:14,keen:"Keen Smell",pounce:{dc:12,primary:"Bite"},
    cr:"1/4",name:"Panther",plural:"Panthers",armorClass:12,hitPoints:13,hitDice:"3d8",speed:{walk:50,climb:40},
    abilityScores:{str:14,dex:15,con:10,int:3,wis:14,cha:7},
    attacks:[
      {name:"Bite",toHit:4,damage:"1d6+2",damageType:"piercing",range:melee},
      {name:"Claw",toHit:4,damage:"1d4+2",damageType:"slashing",range:melee}
    ]
  },
  tiger:{
    passivePerception:13,keen:"Keen Smell",darkvision:60,pounce:{dc:13,primary:"Bite"},
    cr:"1",name:"Tiger",plural:"Tigers",armorClass:12,hitPoints:37,hitDice:"5d10+10",speed:{walk:40},
    abilityScores:{str:17,dex:15,con:14,int:3,wis:12,cha:8},
    attacks:[
      {name:"Bite",toHit:5,damage:"1d10+3",damageType:"piercing",range:melee},
      {name:"Claw",toHit:5,damage:"1d8+3",damageType:"slashing",range:melee}
    ]
  },
  // The 2014 saber-toothed tiger has a printed +5 on both damage rolls
  // and no darkvision. Neither is derived from the ordinary tiger.
  saber_toothed_tiger:{
    passivePerception:13,keen:"Keen Smell",pounce:{dc:14,primary:"Claw"},
    cr:"2",name:"Saber-Toothed Tiger",plural:"Saber-Toothed Tigers",armorClass:12,hitPoints:52,hitDice:"7d10+14",speed:{walk:40},
    abilityScores:{str:18,dex:14,con:15,int:3,wis:12,cha:8},
    attacks:[
      {name:"Bite",toHit:6,damage:"1d10+5",damageType:"piercing",range:melee},
      {name:"Claw",toHit:6,damage:"2d6+5",damageType:"slashing",range:melee}
    ]
  },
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

// Keep the selection preview and the in-battle companion profile in sync.
// Pack Tactics grants advantage independently of knockdown on a wolf's bite.
export function summonTraits(m:Profile){
  const traits:string[]=[];
  if(m.packTactics)traits.push("Pack Tactics");
  if(m.pounce)traits.push("Pounce");
  else if(m.attacks.length>1)traits.push("Multiattack");
  return [...traits,m.keen];
}
