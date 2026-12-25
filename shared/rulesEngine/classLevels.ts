import type {Character} from "../schema";
const key=(value:unknown)=>String(value??"").trim().toLowerCase().replace(/[-_]+/g," ");
const object=(x:unknown):Record<string,unknown>=>x&&typeof x==="object"&&!Array.isArray(x)?x as Record<string,unknown>:{};
const number=(x:unknown)=>Number.isSafeInteger(x)?Number(x):0;
export type LevelSource=Pick<Character,"class"|"level">&Partial<Pick<Character,"classFeatures">>;
export function classLevels(hero:LevelSource){
  const primary=key(hero.class),levels=object(object(hero.classFeatures).classLevels);
  const entries=Object.entries(levels).map(([cls,n])=>[key(cls),number(n)] as const);
  const result:Record<string,number>=Object.fromEntries(entries);
  return result[primary]&&Object.keys(result).length===entries.length&&entries.every(([,n])=>n>0)&&
    entries.reduce((sum,[,n])=>sum+n,0)===hero.level?result:{[primary]:hero.level};
}
