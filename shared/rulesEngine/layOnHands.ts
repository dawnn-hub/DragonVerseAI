import {hexDistance} from "../combatAI";
import type {Character} from "../schema";
import type {Battle} from "./battle";
import {crossesForce} from "./cover";

export function layTargets(hero:Character,b:Battle,level:number){
  const modern=b.rules.edition==="2024";
  const cures=new Set(["poisoned"]);
  if(!modern)cures.add("diseased");
  if(modern&&level>=14)
    for(const id of ["blinded","charmed","deafened","frightened","paralyzed","stunned"])cures.add(id);
  const self={id:"player",position:b.position,currentHp:b.frame.hp,conditions:b.frame.conditions};
  const targets=[self,...b.frame.party].flatMap(a=>{
    if(b.deathSaves?.[a.id]?.dead||hexDistance(b.position,a.position)>1||crossesForce(b,b.position,a.position))return [];
    if(a===self&&!modern&&/^(undead|construct)$/i.test(hero.race))return [];
    const info=b.initiative.combatants.find(c=>c.id===a.id);
    const missing=Math.max(0,(a===self?b.maxHp:info?.maxHp??a.currentHp)-a.currentHp);
    const remedies=a.conditions.flatMap((c,index)=>c.duration!==0&&cures.has(c.id.toLowerCase())?
      [{index,name:c.name,source:c.source}]:[]);
    return missing||remedies.length?[{id:a.id,name:info?.name??a.id,missing,remedies}]:[];
  });
  const m=b.mount;
  if(!modern&&m&&(m.hp||m.stable)&&hexDistance(b.position,m.position)<=1&&!crossesForce(b,b.position,m.position)){
    const missing=Math.max(0,m.maxHp-m.hp);
    // The mount's statuses are projected by the server. Its single curable
    // poison uses a stable index, independent of Dodge and equipment.
    const remedies=m.venom?[{index:0,name:"Spider venom and paralysis",source:"Giant Spider"}]:[];
    if(missing||remedies.length)targets.push({id:"inn-mount",name:m.name,missing,remedies});
  }
  return targets;
}
