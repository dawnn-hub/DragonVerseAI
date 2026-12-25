import {innDarkvision,isDarkvision} from "./innDarkvision";
import {innHeroism,isHeroism} from "./innHeroism";
import {innFreedom,isFreedomOfMovement} from "./innFreedom";

// Used only by the 2014 single-player Inn controls.
export function innSpellEffect(name:string){
  if(isHeroism(name))return innHeroism;
  if(isDarkvision(name))return innDarkvision;
  if(isFreedomOfMovement(name))return innFreedom;
}
