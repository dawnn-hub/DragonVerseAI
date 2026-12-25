import type {Character} from "@shared/schema";
import type {Battle,FeatureOption} from "@shared/rulesEngine/battle";
import type {createResolver} from "@shared/rulesEngine/resolution";
import {divineOptions,divineFeature} from "./divineFeatures";
import {primalOptions,primalFeature} from "./primalFeatures";
import {arcaneOptions,arcaneFeature} from "./arcaneFeatures";
import {scoutOptions,scoutFeature} from "./scoutFeatures";

const providers=[
  ["arcane:",arcaneOptions,arcaneFeature],["divine:",divineOptions,divineFeature],
  ["primal:",primalOptions,primalFeature],["scout:",scoutOptions,scoutFeature]
] as const;

export function featureOptions(hero:Character,b:Battle):FeatureOption[]{
  if(b.phase!=="player"||b.smite||!b.frame.hp)return [];
  return providers.flatMap(([,options])=>options(hero,b)).map(option=>{
    const reason=option.reason??(b.wild&&/^(divine:channelDivinity|scout:camouflage)/.test(option.id)?"Revert Wild Shape":option.cost==="Bonus"&&b.frame.bonus?"Bonus action spent":
      option.cost==="Action"&&(b.frame.action||b.slots)?"Action spent":undefined);
    return {...option,reason};
  });
}

export function runFeature(hero:Character,b:Battle,id:string,r:ReturnType<typeof createResolver>){
  // Rebuild from the locked sheet. Never trust labels, targets or costs in a saved menu.
  const option=featureOptions(hero,b).find(item=>item.id===id);
  const provider=providers.find(([prefix])=>id.startsWith(prefix));
  if(!option||!provider||option.reason)throw new RangeError(option?.reason??"Feature unavailable");
  b.resources??={wind:false,lay:0,rages:0};
  b.resources.features??={};
  b.effects??={};
  provider[2](hero,b,id,r);
  if(option.cost==="Bonus")b.frame.bonus=true;
  if(option.cost==="Action")b.frame.action=true;
}
