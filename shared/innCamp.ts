import {getHexNeighbors,hexDistance,hexKey,type CombatPosition as Hex} from "./combatAI";

export type CampKind="short"|"long"|"trance";
export type InterruptedCamp={
  battle:string;kind:CampKind;zone:string;origin:Hex;salt:string;
  hours:number;eligible:string[];resume?:true;
};

// Inn encounter policy: an ordinary patrol can travel one hex beyond its
// usual trigger while the party rests. Do not pull a boss or cross a wall.
export function threatensCamp(map:ReadonlyMap<string,{isWalkable:boolean;pointOfInterest?:string}>,
  origin:Hex,encounter:{id:string;hexPosition:Hex;triggerRadius:number}){
  if(encounter.id.startsWith("socket_boss_"))return false;
  const start=hexKey(origin.q,origin.r),tile=map.get(start);
  const reach=encounter.triggerRadius+1;
  if(!tile?.isWalkable||tile.pointOfInterest==="rest_point"||hexDistance(origin,encounter.hexPosition)>reach)return false;
  const seen=new Set([start]),queue=[{...origin,steps:0}];
  for(const {q,r,steps} of queue){
    if(q===encounter.hexPosition.q&&r===encounter.hexPosition.r)return true;
    if(steps>=reach)continue;
    for(const next of getHexNeighbors(q,r)){
      const k=hexKey(next.q,next.r);
      if(seen.has(k)||!map.get(k)?.isWalkable)continue;
      seen.add(k);
      queue.push({...next,steps:steps+1});
    }
  }
  return false;
}
