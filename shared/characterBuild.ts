import { getRacialAbilityScoreBonuses, getRacialTraits } from "./schema";

export const abilities = ["str","dex","con","int","wis","cha"] as const;
export type Ability = typeof abilities[number];
export type Scores = Record<Ability,number>;
type Ancestry = {slug:string; asi?:{attributes:string[]; value:number}[]};

export function ancestryScores(race: Ancestry | null, subrace:string) {
  const slug = getRacialTraits(subrace)?.abilityScores ? subrace : race?.slug ?? "";
  const bonuses = getRacialAbilityScoreBonuses(slug);
  if (!getRacialTraits(slug)?.abilityScores) {
    for(const {attributes,value} of race?.asi ?? []) {
      for (const attribute of attributes) {
        const key = abilities.find(k=>attribute.toLowerCase().startsWith(k));
        if(key) bonuses[key] += value;
        else if (/any|choose|other/i.test(attribute))
          bonuses.flexibleBonuses.push({amount:value,count:/two|2/i.test(attribute)?2:1});
      }
    }
  }
  return bonuses;
}

export function resolveBuild(base: Scores, bonuses: Scores) {
  const scores = {} as Scores;
  const sources = {} as Record<Ability, {base:number;racial:number;asi:number;magic:number;other:number}>;
  for (const key of abilities) {
    scores[key] = base[key] + bonuses[key];
    sources[key] = {base:base[key],racial:bonuses[key],asi:0,magic:0,other:0};
  }
  return {scores, sources};
}

export function startingHP(die:number, level:number, conMod:number, rolls:unknown) {
  let hp=Math.max(1,die+conMod);
  for(let i=0;i<level-1;i++) {
    const roll=Array.isArray(rolls) ? rolls[i] : undefined;
    const gain=Number.isInteger(roll) && roll>=1 && roll<=die ? roll : Math.floor(die/2)+1;
    hp+=Math.max(1,gain+conMod);
  }
  return hp;
}
