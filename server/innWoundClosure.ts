import type {Character} from "@shared/schema";
import {resolveCharacter} from "@shared/rulesEngine/character";

// The projection contains worn items only, and resolves slot references
// against the inventory. Older items may omit requiresAttunement.
export function wearsPeriapt(hero:Character){
  return resolveCharacter(hero).hero.inventory.some(i=>i.attuned===true&&
    /^periapt of wound closure$/i.test(String(i.name).trim()));
}
