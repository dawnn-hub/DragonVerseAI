import {getRacialTraits,type Character,type EquipmentItem} from "./schema";

export const hourMs=3600000;
export const corpseLifetimeMs=10*24*hourMs;
type RevivalWindow={savedAt:number;until:number};
export type AllyVitals={
  arcaneRecoveryUsed?:true;
  revival?:RevivalWindow;
  corpse?:RevivalWindow;
  revivalPenalty?:number;
  hp:number;spent:number;used:Record<string,number>;wind:boolean;
  fallen?:import("./combat").DeathSaveState;wakeHours?:number;wakeAt?:number;
};
// Return the ten-day deadline from recorded game time. Older records
// with a trusted one-minute clock still give an exact time of death.
export function corpseDeadline(member:AllyVitals|undefined,now:number){
  if(member?.hp!==0||!member.fallen?.dead||!Number.isSafeInteger(now))return;
  const window=member.corpse??member.revival,limit=member.corpse?corpseLifetimeMs:60_000;
  if(!window||!Number.isSafeInteger(window.savedAt)||!Number.isSafeInteger(window.until)||
    window.savedAt>now||window.until<=window.savedAt||window.until-window.savedAt>limit)return;
  const until=window.until+(corpseLifetimeMs-limit);
  if(Number.isSafeInteger(until))return until;
}

export type OngoingSpell={
  id:"antitoxin"|"guidance"|"resistance_cantrip"|"armor_of_agathys"|"false_life"|"mage_armor"|"see_invisibility"|"mirror_image"|"blur"|"greater_invisibility"|"invisibility"|"stoneskin"|"shield_of_faith"|"bless"|"beacon_of_hope"|"death_ward"|"protection_from_poison"|"heroism"|"darkvision"|"freedom_of_movement";
  until:number;spellLevel?:number;images?:number;temp?:number;focus?:true;targets?:string[];
  heroism?:{points:number;pools?:Record<string,number>;choice?:import("./rulesEngine/innHeroism").HeroismPoolChoice};
};
export type TravelPack={
  beast:string;mighty?:boolean;tier:number;until:number;savedAt:number;order:"auto"|"defend";
  members:{id:string;currentHp:number;temporaryHp:number;drain?:number;order?:"auto"|"defend";clawTurns?:number;
    conditions:import("./rulesEngine/battle").Frame["conditions"]}[];
};
export type TravelZone={
  name:string;tier:number;dc:number;savedAt:number;until:number;
  quest:string;zone:string;salt:string;levels:number[];center:{q:number;r:number};
  wall?:import("./rulesEngine/battle").ForceWall;
  exempt?:string[];damageType?:"radiant"|"necrotic";aware?:string[];
  webCells?:{q:number;r:number;burnUntil?:number}[];
};
export type TravelWeapon=Pick<TravelZone,"tier"|"savedAt"|"until"|"quest"|"zone"|"salt"|"levels">&{
  position:{q:number;r:number};source:string
};
export type TravelGuardian=Pick<TravelZone,"tier"|"dc"|"savedAt"|"until"|"quest"|"zone"|"salt"|"levels">&{
  id:string;cells:{q:number;r:number}[];dealt:number
};
export type LifeDrainApplications=Record<string,{id:string;amount:number}[]>;
export type InnVitals={
  mountRecovery?:Record<string,{venomUntil?:number;wakeAt?:number}>;
  // Absolute game-time expiries for the hero and permanent recruits.
  venom?:Record<string,number>;
  // Server-owned Life Drain reductions for the hero and recruits.
  drain?:Record<string,number>;
  drainApplications?:LifeDrainApplications;
  guardianEffects?:TravelGuardian[];
  weaponEffect?:TravelWeapon;
  zoneEffect?:TravelZone;
  pack?:TravelPack;
  ongoing?:OngoingSpell[];
  allies?:Record<string,AllyVitals>;wakeHours?:number;wakeAt?:number;hp:number;spent:number;spentByDie?:Record<string,number>;rest?:string;song?:number};
export type InnRoster={revision:number;ids:string[]};
export type InnExpedition={requestId:string;quest:string;salt:string;levels:number[];rosterRevision:number};
export type RestClock={camp?:import("./innCamp").InterruptedCamp;roster?:InnRoster;expedition?:InnExpedition;careRolls?:import("./rulesEngine/resolution").Trace;restRolls?:import("./rulesEngine/resolution").Trace;mountRolls?:import("./rulesEngine/resolution").Trace;elapsedHours?:number;lastLongEnd?:number;ageWorldMs?:number;biologicalHours?:number};

// Keep elapsed game time and biological aging separate. A level change must
// never recalculate all the years already recorded in the expedition ledger.
export function ageClock(clock:RestClock,druidLevel:number,worldMs:number,durationHours=0){
  const ageWorldMs=Math.max(clock.ageWorldMs??worldMs,worldMs);
  const elapsed=(ageWorldMs-(clock.ageWorldMs??worldMs))/hourMs+durationHours;
  const biologicalHours=(clock.biologicalHours??clock.elapsedHours??0)+elapsed/(druidLevel>=18?10:1);
  return {ageWorldMs,biologicalHours};
}
export function canTrance(hero:Pick<Character,"race"|"subrace">,edition:"2014"|"2024"){
  if(edition!=="2014")return false;
  const ancestry=getRacialTraits(hero.race),subrace=hero.subrace?getRacialTraits(hero.subrace):null;
  return subrace?.tranceElf??ancestry?.tranceElf??false;
}

export function restWindow(clock:RestClock,long:boolean,worldMs:number,trance=false,credit=0){
  const now=worldMs+(clock.elapsedHours??0)*hourMs;
  const duration=long?(trance?4:8)-credit:1;
  const wait=long&&clock.lastLongEnd!==undefined?
    Math.max(0,clock.lastLongEnd+(24-duration)*hourMs-now):0;
  return {waitMinutes:Math.ceil(wait/60000),elapsedHours:(clock.elapsedHours??0)+duration,
    lastLongEnd:long?now+duration*hourMs:clock.lastLongEnd};
}

export function hitDie(cls:string){
  return ({barbarian:12, fighter:10, ranger:10, paladin:10, wizard:6, sorcerer:6} as Record<string,number>)[cls.toLowerCase()] ?? 8;
}

type Member = {currentHp:number; maxHp:number; class:string; level:number; con:number; spent:number};
export function restMember(member: Member, long: boolean, random = Math.random, edition:"2014"|"2024"="2014"): Member {
  const {currentHp, maxHp, level, spent, con} = member;
  if(currentHp<=0)return member;
  if (long) return {...member, currentHp:maxHp, spent:edition==="2024"?0:Math.max(0, spent - Math.max(1, Math.floor(level/2)))};
  if (currentHp >= maxHp || spent >= level || currentHp <= 0) return member;
  const die = hitDie(member.class);
  const recovery = Math.max(0, 1 + Math.floor(random()*die) + Math.floor((con-10)/2));
  return {...member, currentHp: Math.min(maxHp, currentHp+recovery), spent:spent+1};
}

export function equippedWeapon(hero: Pick<Character, "equipment"|"inventory">): EquipmentItem | null {
  const slots = (hero.equipment ?? {}) as Record<string, unknown>;
  const hand = slots.mainHand ?? slots.mainHandWeapon ?? slots.weapon;
  const inventory = Array.isArray(hero.inventory) ? hero.inventory : [];
  const ref = typeof hand === "object" && hand ? hand as EquipmentItem : undefined;
  const match = inventory.find(i => i.id && i.id === (ref?.id ?? hand)) ??
    inventory.find(i => i.name && i.name === (ref?.name ?? hand));
  const item = inventory.find(i => i.equipped && /main.?hand/i.test(i.slot || i.equippedSlot || "")) ??
    (match?.equipped !== false ? match : null) ??
    inventory.find(i => i.equipped && (i.category === "weapon" || i.type?.toLowerCase() === "weapon" || i.damageAmount || i.damage)) ??
    (!match ? ref : null);
  if (!item?.name) return null;
  const flags = item.properties?.weaponProperties ?? item.properties;
  return {...item, damage:item.damage ?? item.properties?.damage,
    properties: Array.isArray(flags) ? flags.join(", ") : typeof flags==="string" ? flags : ""};
}

export function rollWeaponDamage(dice:string, bonus:number, critical:boolean, roll:(dice:string)=>number) {
  const expression = dice.match(/\d+d\d+/i)?.[0];
  const base = expression ? roll(expression) + (critical ? roll(expression) : 0) : Number.parseInt(dice,10) || 0;
  return Math.max(0, base + bonus);
}

export function castTier(base:number, requested:number, slots:Record<string,number>) {
  if (base === 0) return 0;
  const level = Math.max(base, requested || base);
  return Object.keys(slots).map(Number).sort((a,b)=>a-b).find(l=>l>=level && slots[l]>0) ?? level;
}
