import {availableAntitoxin,isAntitoxin} from "@shared/rulesEngine/innAntitoxin";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {active, type Trace} from "@shared/rulesEngine/resolution";
import {slowLimit, type Battle, type FeatureOption} from "@shared/rulesEngine/battle";
import type {Character,ClassFeatures} from "@shared/schema";

export {isAntitoxin};

function vial(hero: Character) {
  return availableAntitoxin(resolveCharacter(hero).carried);
}

export function fastAntitoxin(hero: Character) {
  const primary = hero.class.trim().toLowerCase();
  const chosen = (hero.classFeatures as ClassFeatures | undefined)?.subclasses?.rogue ?? (primary === "rogue" ? hero.subclass : undefined);
  return resolveCharacter(hero).levels.rogue >= 3 && chosen?.trim().toLowerCase() === "thief";
}

export function antitoxinOptions(battle: Battle, hero: Character): FeatureOption[] {
  if (battle.rules.edition !== "2014" || battle.wild || !vial(hero)) return [];
  const options: FeatureOption[] = [{id:"drink-antitoxin", label:"Drink Antitoxin · poison saves", cost:"Action"}];
  if (fastAntitoxin(hero)) options.push({id:"drink-antitoxin:fast", label:"Drink Antitoxin · Fast Hands", cost:"Bonus"});
  return options;
}

export function drinkAntitoxin(battle: Battle, hero: Character, fast: boolean, events: Trace) {
  if (battle.rules.edition !== "2014" || battle.wild || fast && !fastAntitoxin(hero))
    throw new RangeError("Antitoxin use unavailable");
  const frame = battle.frame;
  const cost = fast ? "Bonus" : "Action";
  const blocked = slowLimit(battle, cost);
  if (blocked) throw new RangeError(blocked);
  if (fast ? frame.bonus : frame.action || battle.slots)
    throw new RangeError(fast ? "Bonus action spent" : "Action spent");
  const inventory = Array.isArray(hero.inventory) ? hero.inventory : [];
  const item = availableAntitoxin(inventory);
  if (!item) throw new RangeError("No Antitoxin in inventory");

  if ((item.quantity ?? 1) > 1) item.quantity = (item.quantity ?? 1) - 1;
  else inventory.splice(inventory.indexOf(item), 1);
  if (fast) frame.bonus = true;
  else frame.action = true;

  const type = hero.race.trim().toLowerCase().replace(/[ _-]+/g, "");
  if (type === "autognome" || type === "construct" || type === "undead") {
    events.push({kind:"effect", message:"Antitoxin · no benefit to a construct or undead creature"});
    return;
  }
  const already = active(frame.conditions).has("antitoxin");
  frame.conditions = frame.conditions.filter(status => status.id !== "antitoxin");
  frame.conditions.push({id:"antitoxin", name:"Antitoxin", source:hero.id, duration:600});
  events.push({kind:"effect", message:"Antitoxin · "+(already?"renewed":"advantage on poison saves")+" for 1 hour"});
}
