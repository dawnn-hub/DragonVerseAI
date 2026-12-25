import type {Battle} from "@shared/rulesEngine/battle";
import {resolveCharacter} from "@shared/rulesEngine/character";
import type {Character} from "@shared/schema";

export const pipId="companion-pip-nimblefingers";

export function innHalflingLucky(b:Battle,id:string,hero?:Character){
  if(b.rules?.edition!=="2014")return false;
  return id==="player"?!!hero&&resolveCharacter(hero).halflingLucky:
    id===pipId&&b.frame.party.some(a=>a.id===id);
}
