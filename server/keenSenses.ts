import {hexDistance} from "@shared/combatAI";
import type {Battle,Frame} from "@shared/rulesEngine/battle";
import {coverBetween} from "@shared/rulesEngine/cover";
import {active} from "@shared/rulesEngine/resolution";

type Actor=Frame["party"][number];

// Inn ruling shared by ambush and combat. A nearby scent or sound can
// qualify for Perception advantage, never line of sight or blindsight.
export function nearbySenses(b:Battle,a:Pick<Actor,"position"|"conditions">,t:Pick<Actor,"position"|"conditions">,keenHearing:boolean){
  const own=active(a.conditions),target=active(t.conditions);
  const audible=!own.has("deafened")&&!own.has("silenced")&&!target.has("silenced");
  const distance=hexDistance(a.position,t.position);
  const near=distance<=2&&coverBetween(b,a.position,t.position)!=="total";
  const keen=b.rules.edition!=="2014"||!near?undefined:distance<=1?"Keen Smell":
    audible&&keenHearing?"Keen Hearing":undefined;
  return {audible,keen,adjacent:near&&distance===1};
}
