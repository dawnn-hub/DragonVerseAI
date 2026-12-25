import type {Character} from "@shared/schema";
import type {Battle,FeatureOption} from "@shared/rulesEngine/battle";
import type {Part} from "@shared/rulesEngine/resolution";
import {lifeLevel} from "./lifeDomain";

// 2014 Life Domain. Once on the cleric's own turn, even with Action
// Surge. Keep the choice in battle state, independent of other riders.
export function divineStrikeOption(hero:Character,b:Battle):FeatureOption|undefined{
  const level=lifeLevel(hero,b);
  if(level<8||b.phase!=="player"||b.effects?.divineStrikeRound===b.round)return;
  const dice=level>=14?"2d8":"1d8";
  return b.effects?.holdStrike
    ?{id:"life:arm",cost:"Free",label:"Divine Strike · add "+dice+" radiant to next weapon hit"}
    :{id:"life:hold",cost:"Free",label:"Divine Strike · hold back "+dice+" radiant"};
}
export function divineStrike(hero:Character,b:Battle,parts:Part[]){
  if(b.effects?.holdStrike||!divineStrikeOption(hero,b))return parts;
  (b.effects??={}).divineStrikeRound=b.round;
  return [...parts,{name:"Divine Strike",dice:lifeLevel(hero,b)>=14?"2d8":"1d8",type:"radiant" as const,magic:true}];
}
