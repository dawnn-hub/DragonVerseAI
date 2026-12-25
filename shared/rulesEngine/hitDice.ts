import {hitDie,type InnVitals} from "../expedition";
import {classLevels} from "./character";

export function hitDice(hero:Parameters<typeof classLevels>[0],v:Pick<InnVitals,"spent"|"spentByDie">){
  const counts=new Map<number,number>();
  for(const [cls,level] of Object.entries(classLevels(hero))){
    const sides=hitDie(cls);
    counts.set(sides,(counts.get(sides)??0)+level);
  }
  // Legacy saves only recorded the count and always rolled the primary class die.
  let unassigned=v.spent;
  const pools=Array.from(counts,([sides,total])=>{
    const spent=Math.min(total,v.spentByDie?.[sides]??0,unassigned);
    unassigned-=spent;
    return {sides,total,spent};
  }).sort((a,b)=>Number(b.sides===hitDie(hero.class))-Number(a.sides===hitDie(hero.class)));
  for(const p of pools){
    const n=Math.min(unassigned,p.total-p.spent);
    p.spent+=n;
    unassigned-=n;
  }
  return pools;
}

export function dieLedger(pools:ReturnType<typeof hitDice>){
  return pools.length>1?{spentByDie:Object.fromEntries(pools.map(p=>[p.sides,p.spent]))}:{};
}
