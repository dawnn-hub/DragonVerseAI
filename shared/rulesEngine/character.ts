import {classLevels,type LevelSource} from "./classLevels";
export {classLevels} from "./classLevels";
import {getSubclassById} from "../leveling";
import {calculateEquipmentStats,type CharacterInventoryItem} from "../equipment";
import {getRacialTraits,type Character} from "../schema";
import {equippedWeapon} from "../expedition";
import {spellBudget} from "./casting";

export const scoreNames={str:"strength",dex:"dexterity",con:"constitution",int:"intelligence",wis:"wisdom",cha:"charisma"} as const;
const key=(value:unknown)=>String(value??"").trim().toLowerCase().replace(/[-_]+/g," ");
const object=(x:unknown):Record<string,any>=>x&&typeof x==="object"&&!Array.isArray(x)?x as Record<string,any>:{};
const number=(x:unknown)=>Number.isSafeInteger(x)?Number(x):0;
const names=(x:unknown)=>Array.isArray(x)?x.map(v=>key(typeof v==="string"?v:v?.name)):[];
const resolved=Symbol("derived sheet");
// Early records sometimes stored a subrace as the whole race label.
const legacyHalflings=new Set(["lightfoot","stout","ghostwise","halfling lightfoot","halfling stout",
  "halfling ghostwise","ghostwise halfling","mark of healing halfling","mark of hospitality halfling"]);

export function attunementLimit(hero:LevelSource){
  const {artificer}=classLevels(hero);
  return 3+[10,14,18].filter(t=>artificer>=t).length;
}

export function fightingStyles(cls:string,level:number){
  switch(key(cls)){
    case "fighter":return level>=1?["Archery","Defense","Dueling","Great Weapon Fighting","Protection","Two-Weapon Fighting"]:[];
    case "paladin":return level>=2?["Defense","Dueling","Great Weapon Fighting","Protection"]:[];
    case "ranger":return level>=2?["Archery","Defense","Dueling","Two-Weapon Fighting"]:[];
    default:return [];
  }
}

// Inventory owns the item's live state. Older saves sometimes have a complete
// item only in a slot, sometimes the same item in both places.
export function loadout(hero:Pick<Character,"inventory"|"equipment">){
  const inventory:Record<string,any>[]=Array.isArray(hero.inventory)?hero.inventory.filter(i=>i?.name):[];
  const slots:Record<string,any>={},items:Record<string,any>[]=[];
  const seen=new Set<unknown>();
  function include(item:Record<string,any>,slot?:string){
    // Animal armor never grants its AC or modifiers to the rider.
    if(/\bbarding$/i.test(String(item.name).trim()))return;
    const id=item.visibleId??item.id??item;
    if(seen.has(id)||item.equipped===false||item.quantity===0)return;
    seen.add(id);
    const props=object(item.properties),mods={...props,...object(item.modifiers)};
    const requires=item.requiresAttunement??props.requiresAttunement;
    const enabled=!requires||item.attuned===true;
    const normalized={...item,equipped:true,equippedSlot:slot,requiresAttunement:!!requires,
      category:item.category??item.type,modifiers:mods,baseAC:item.baseAC??item.acBase,
      savingThrowBonus:number(item.savingThrowBonus??item.saveBonus??props.saveBonus),
      magicBonus:enabled?number(item.magicBonus??props.magicBonus):0,
      attackBonus:enabled?number(item.attackBonus??mods.attackBonus):0};
    if(!enabled)Object.assign(normalized,{modifiers:{},magical:false,acBonus:undefined});
    if(slot)slots[slot]=normalized;
    items.push(normalized);
  }
  for(const [slot,entry] of Object.entries(object(hero.equipment))){
    if(!entry)continue;
    const ref=object(entry),id=ref.visibleId??ref.id??entry;
    const match=inventory.find(i=>i.visibleId===id||i.id===id)??
      inventory.find(i=>i.name===(ref.name??entry)&&!ref.id&&!ref.visibleId);
    if(match||ref.name)include(match??ref,match?.equippedSlot??slot);
  }
  for(const item of inventory)if(item.equipped||item.equippedSlot)include(item,item.equippedSlot??item.slot);
  const weapon=equippedWeapon({equipment:slots,inventory:items});
  const effects=items.map(i=>{
    const mods={...i.modifiers};
    const set={...object(mods.abilityScoreSet)};
    for(const mod of Array.isArray(i.statModifiers)?i.statModifiers:[]){
      const name=scoreNames[mod?.stat as keyof typeof scoreNames];
      if(name)set[name]=Math.max(number(set[name]),number(mod.value));
    }
    for(const name of Object.values(scoreNames)){
      const fixed=mods["set"+name[0].toUpperCase()+name.slice(1)];
      if(number(fixed))set[name]=fixed;
    }
    mods.abilityScoreSet=set;
    for(const k of ["speedBonus","initiativeBonus","maxHpBonus","maxHpBonusPerLevel","spellAttackBonus","spellSaveDCBonus"])
      mods[k]=number(i[k]??mods[k]);
    for(const k of ["damageResistances","damageImmunities","conditionImmunities"])mods[k]=names(i[k]??mods[k]);
    // A weapon's own bonuses apply only when striking with that weapon.
    const isWeapon=i.category==="weapon"||i.damage||i.damageAmount;
    if(isWeapon){delete mods.attackBonus;delete mods.damageBonus;}
    if(i.acBonus!=null)delete mods.acBonus;
    for(const k of ["acBonus","attackBonus","damageBonus","savingThrowBonus","meleeAttackBonus","rangedAttackBonus","meleeDamageBonus","rangedDamageBonus","darkvision","blindsight"])
      mods[k]=number(mods[k]);
    for(const k of ["abilityScoreBonuses","savingThrowBonuses","abilityScoreSet"]){
      const values=object(mods[k]);
      mods[k]=Object.fromEntries(Object.entries(scoreNames).map(([short,name])=>[name,number(values[name]??values[short])]));
    }
    return {...i,modifiers:mods,attackBonus:isWeapon?0:i.attackBonus,damageBonus:isWeapon?0:i.damageBonus};
  });
  const stats=calculateEquipmentStats(effects as CharacterInventoryItem[]);
  const enabled=items.filter(i=>!i.requiresAttunement||i.attuned===true);
  const initiativeAdvantage=enabled.some(i=>i.modifiers.initiativeAdvantage===true);
  const stepItems=enabled.filter(i=>i.modifiers.grantedSpell?.name==="Misty Step"&&
    i.modifiers.grantedSpell?.recharge==="long"&&typeof (i.visibleId??i.id)==="string")
    .map(i=>({id:String(i.visibleId??i.id),name:String(i.name)}));
  return {stats,weapon,items,slots,initiativeAdvantage,stepItems};
}

function collegeOfValor(hero:LevelSource){
  const id=object(object(hero.classFeatures).subclasses).bard??(key(hero.class)==="bard"?(hero as Character).subclass:"");
  return typeof id==="string"&&getSubclassById("bard",id)?.id==="valor";
}

export function attackCount(hero:LevelSource){
  const levels=classLevels(hero);
  // Extra Attack never stacks. Fighter 11/20 takes precedence even for a bard first.
  if(levels.fighter>=11)return levels.fighter>=20?4:3;
  if(levels.bard>=6&&collegeOfValor(hero))return 2;
  return ["fighter","monk","barbarian","ranger","paladin"].some(c=>levels[c]>=5)?2:1;
}

function derive(raw:Character){
  const {stats,weapon,items,slots,initiativeAdvantage,stepItems}=loadout(raw);
  const hero={...raw,equipment:slots,inventory:items};
  for(const k of Object.keys(scoreNames) as (keyof typeof scoreNames)[]){
    const name=scoreNames[k];
    hero[k]=Math.max((raw[k]??10)+stats.abilityBonuses[name],stats.abilitySetValues[name]??0);
  }
  const levels=classLevels(raw),features=object(raw.classFeatures);
  // Project only the added weapon training, never the secondary class's full
  // starting list. This copy is shared by attacks, Defensive Duelist and previews.
  const training:string[]=[];
  if(levels.monk)training.push("simple weapons","shortsword");
  if(levels.warlock)training.push("simple weapons");
  if(levels.bard>=3&&collegeOfValor(raw))training.push("martial weapons");
  if(training.length){
    const known=object(raw.proficiencies);
    hero.proficiencies={...known,weapons:[...new Set([...(Array.isArray(known.weapons)?known.weapons:[]),...training])]};
  }
  const feats=new Set([...names(features.feats),...names(Array.isArray(raw.features)?
    raw.features.filter(f=>key(f?.source)==="feat"&&(!f.level||f.level<=raw.level)):[])]);
  const ancestry=[getRacialTraits(raw.race||""),raw.subrace?getRacialTraits(raw.subrace):null];
  const race=key(raw.race).replace(/[()]/g," ").replace(/\s+/g," ").trim();
  const halflingLucky=!!getRacialTraits(race)?.rerollOnes||legacyHalflings.has(race);
  const halfOrc=key(raw.race)==="half orc";
  const fighter=levels.fighter??0,rogue=levels.rogue??0;
  const champion=key(features.subclasses?.fighter??(key(raw.class)==="fighter"?raw.subclass:""))==="champion";
  const style=key(features.fightingStyle);
  const savant=levels.artificer>=15&&getSubclassById(raw.class,raw.subclass??"")?.id==="alchemist";
  if(savant){
    stats.damageResistances.push("acid","poison");
    stats.conditionImmunities.push("poisoned");
  }
  for(const trait of ancestry){
    if(trait?.innateSpellcasting?.spells.some(s=>key(s.name)==="misty step"&&raw.level>=s.atLevel))
      stepItems.push({id:"ancestry:"+trait.name,name:trait.name});
  }
  const result={hero,carried:raw.inventory,stats,weapon,levels,feats,style,halfOrc,champion,halflingLucky,
    sunlightSensitivity:ancestry[1]?.sunlightSensitivity??ancestry[0]?.sunlightSensitivity??false,
    initiativeAdvantage:initiativeAdvantage||levels.barbarian>=7,stepItems,attacks:attackCount(raw),
    criticalAt:champion&&fighter>=3?(fighter>=15?18:19):20,
    sneakDice:Math.ceil(rogue/2),cunning:rogue>=2,uncanny:rogue>=5,
    surgeUses:fighter>=2?(fighter>=17?2:1):0,
    resistances:[...new Set([...stats.damageResistances,...ancestry.flatMap(t=>t?.resistances??[])])],
    immunities:[...new Set([...stats.damageImmunities,...ancestry.flatMap(t=>t?.immunities??[])])],
    conditionImmunities:[...new Set([...stats.conditionImmunities,...ancestry.flatMap(t=>t?.conditionImmunities??[])])],
    spells:spellBudget(raw)};
  // Only tag a derived copy. A new command always reads the current sheet.
  Object.defineProperty(hero,resolved,{value:result});
  return result;
}
export function resolveCharacter(hero:Character):ReturnType<typeof derive>{
  return (hero as Character&{[resolved]?:ReturnType<typeof derive>})[resolved]??derive(hero);
}

// 2014 Protection requires a wielded shield. Read the projected loadout so
// a stale equipment slot cannot override an explicitly unequipped item.
export function hasProtection(hero:Character):boolean{
  const sheet=resolveCharacter(hero);
  if(sheet.style!=="protection"||!(sheet.levels.fighter>=1||sheet.levels.paladin>=2))return false;
  return sheet.hero.inventory.some(item=>{
    const slot=key(item.equippedSlot).replaceAll(" ","");
    if(slot&&!/^(?:(?:main|off)hand(?:weapon)?|(?:equipped)?shield)$/.test(slot))return false;
    if((item.quantity??1)<=0)return false;
    if([item.category,item.type,item.armorType,item.subtype].some(kind=>key(kind)==="shield"))return true;
    // Old armor records sometimes carry only the item's display name.
    // Shield of Faith, rings and scrolls do not count as physical shields.
    return ["","armor","gear","magic","magic item"].includes(key(item.category))&&
      /^(?:\+[1-3] )?(?:wooden |steel )?shield(?:,? \+[1-3])?$/.test(key(item.name));
  });
}
