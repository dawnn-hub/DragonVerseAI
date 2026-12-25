import {endHeroismPools,loseHeroismPool} from "./innHeroism";
import {innHeroism,willingHeroism} from "@shared/rulesEngine/innHeroism";
import {innDarkvision} from "@shared/rulesEngine/innDarkvision";
import {innFreedom} from "@shared/rulesEngine/innFreedom";
import {fireFormHero} from "./fireForm";
import {prepareGuardian} from "./guardianCast";
import {prepareRevival} from "./innRevivify";
import {prepareSpiritualWeapon} from "./spiritualWeapon";
import {wardDeath} from "./innDeathWardHit";
import {lifeSpellSource} from "@shared/rulesEngine/lifeSpells";
import {lifeLevel,restorativeRoll} from "./lifeDomain";
import {greaterRestorationSource,prepareGreaterRestoration,prepareRestoration} from "./innRestoration";
import {mountActor,mountedHeal,mountId,mountWardKey,applyMountWard} from "./mounted";
import {expireFocus} from "./opportunity";
import {charmedBy,playerSlowed,slowLimit} from "@shared/rulesEngine/battle";
import {conjure,summonSpaces} from "./summons";
import {cleanupZone} from "./zoneRestraints";
import {validateDispel,dispel} from "./dispel";
import {mageShield,enemyCounter} from "./counterspell";
import {breakHiding} from "./scoutFeatures";
import {dead,dying} from "./firstAid";
import {createInitialDeathSaveState} from "@shared/combat";
import {castZone,isZone,validateZoneTarget} from "./spellZones";
import {inArea} from "@shared/rulesEngine/area";
import {checkComponents,spellComponents} from "@shared/rulesEngine/components";
import {friendlyArea,flameStrikeDamage,iceStormDamage,thunderwavePush} from "./areaDamage";
import {declareAttack} from "@shared/rulesEngine/abilities";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {heroAttackVision,sees,seesInvisible,threatens,observer} from "./battleVision";
import {monsterDamage} from "./monsterDamage";
import {grapplePenalty} from "@shared/rulesEngine/resolution";
import {coverBetween,forceCells,requirePath,spread,terrainCover} from "@shared/rulesEngine/cover";
import {untrainedArmor,calculateACWithBreakdown,getAbilityMod,getProficiencyBonus} from "@shared/combatStats";
import {hexDistance,type CombatPosition as Hex} from "@shared/combatAI";
import {BUFF_REGISTRY,SPELL_TO_BUFF_MAP} from "@shared/data/buffRegistry";
import {getSpellByName} from "@shared/data/spellRegistry";
import {MONSTER_REGISTRY} from "@shared/innMonsters";
import {nextCast,consumeBudget,darkvisionSource,freedomSource,spellSource,spellBudget,projectileCount} from "@shared/rulesEngine/casting";
import {active,cannotAct,type createResolver} from "@shared/rulesEngine/resolution";
import {command,type Battle,type Command,type Frame} from "@shared/rulesEngine/battle";
import type {Character,ClassFeatures} from "@shared/schema";
import {calculateSpellDamage,calculateSpellHealing,getSpellEffect,getSpellcastingInfo,type SpellEffect} from "@shared/spellcasting";

type Actor=Frame["enemies"][number];
const feet=(a:Hex,b:Hex)=>5*hexDistance(a,b);
const normalize=(s:string)=>s.trim().toLowerCase().replace(/[’']/g,"").replace(/[-_ ]+/g," ");
const statusSpells=new Set(["death ward","see invisibility","bless","bane","faerie fire","hex","hunter's mark",
  "shield of faith","mage armor","blur","invisibility","greater invisibility","true strike","stoneskin"]);
function requireRule(ok:unknown,message:string):asserts ok{
  if(!ok)throw new RangeError(message);
}

// Check a known poison before payment. If the choice is random, roll
// only after the spell resolves, never on a countered or delayed attempt.
function prepareNeutralization(b:Battle,target:Actor,choice:Extract<Command,{kind:"cast"}>["restore"]){
  const poisons=target.conditions.filter(s=>s.id==="poisoned"&&s.duration!==0);
  const chosen=choice&&poisons.find(s=>s.id===choice.id&&s.name===choice.name&&s.source===choice.source);
  requireRule(!choice||chosen,"Choose an active poison on the target");
  return (r:ReturnType<typeof createResolver>)=>{
    if(!poisons.length)return;
    const poison=chosen??poisons[poisons.length===1?0:r.roll("Protection from Poison · random poison",poisons.length).kept-1];
    const spider=poison.source==="inn-spider-venom";
    if(target.id===mountId&&spider){
      delete b.mount!.venom;
      delete b.mount!.venomElapsedMs;
    }
    target.conditions=target.conditions.filter(c=>c!==poison&&!(spider&&c.source===poison.source&&c.id==="paralyzed"));
    r.events.push({kind:"effect",message:"Protection from Poison · "+(spider?"Giant Spider venom":poison.name)+" neutralized"});
  };
}

export function stopFocus(b:Battle,source:string){
  const f=b.frame;
  delete b.spellZone;
  cleanupZone(b);
  if(!f.focus)return;
  if(f.focus.spellName==="Readied spell")delete b.ready;
  const id=SPELL_TO_BUFF_MAP[f.focus.spellName.toLowerCase()];
  if(id==="heroism")endHeroismPools(b,source);
  const keep=(s:Frame["conditions"][number])=>s.id!==id||s.source!==source;
  f.conditions=f.conditions.filter(keep);
  for(const a of [...f.enemies,...f.party,...b.mountWards??[]])a.conditions=a.conditions.filter(keep);
  delete f.focus;
}

// Only explicit armor metadata qualifies. AC, a shield, and a creature's
// name don't establish that the target wears metal armor.
const metalArmor=new Set(["chain shirt","scale mail","breastplate","half plate","ring mail","chain mail","splint","plate","metal"]);
export const wearsMetal=(type?:string)=>type?.split(",").some(s=>metalArmor.has(s.trim().toLowerCase().replace(/ armor$/,"")));

// The shared catalog also serves legacy games. Never mutate a catalog entry
// when applying the rules selected for a particular encounter.
function battleEffect(name:string,edition:Battle["rules"]["edition"]):SpellEffect|null{
  if(name==="heroism")return edition==="2014"?innHeroism:null;
  if(edition==="2014"&&name==="greater restoration")return {type:"healing",school:"abjuration",level:5,range:"Touch",targetType:"creature"};
  if(name==="darkvision")return edition==="2014"?innDarkvision:null;
  if(name==="freedom of movement")return edition==="2014"?innFreedom:null;
  if(name==="false life"&&edition!=="2014")return null;
  if(name==="protection from poison")return edition==="2014"?
    {type:"buff",school:"abjuration",level:2,range:"Touch",targetType:"creature",condition:"protection_from_poison",duration:600}:null;
  if(edition==="2014"&&name==="guardian of faith")return {type:"summon",school:"conjuration",level:4,
    range:"30 feet",targetType:"area",duration:4800};
  if(edition==="2014"&&name==="death ward")return {type:"buff",school:"abjuration",level:4,range:"Touch",targetType:"creature",condition:"death_ward",duration:4800};
  if(edition==="2014"&&name==="beacon of hope")return {type:"buff",school:"abjuration",level:3,range:"30 feet",targetType:"creature",condition:"beacon_of_hope",duration:10,concentration:true};
  const spell=getSpellEffect(name);
  if(!spell||edition!=="2014"&&(name==="disintegrate"||name==="see invisibility"))return null;
  if(name==="sword burst")return {...spell,areaOfEffect:{type:"sphere",size:5}};
  if(name==="primal savagery")return {...spell,range:"Touch"};
  if(edition==="2014")return spell;
  if(spell.healing){
    const healing=spell.healing;
    switch(name){
      case "healing word":
      case "cure wounds":
        return {...spell,healing:{...healing,dice:2,perLevel:{dice:2,sides:healing.sides}}};
      case "mass healing word":return {...spell,healing:{...healing,dice:2}};
      case "mass cure wounds":return {...spell,healing:{...healing,dice:5}};
    }
  }
  if(spell.damage){
    switch(name){
      case "inflict wounds":
        return {...spell,attackType:"none",save:"con",saveHalf:true,damage:{...spell.damage,dice:2}};
      case "poison spray":return {...spell,save:undefined,attackType:"ranged",range:"30 feet"};
      case "chill touch":return {...spell,attackType:"melee",range:"Touch",damage:{...spell.damage,sides:10}};
      case "vicious mockery":return {...spell,damage:{...spell.damage,sides:6}};
      case "acid splash":return {...spell,areaOfEffect:{type:"sphere",size:5}};
    }
  }
  return spell;
}

// Indices are persisted for this turn. Append future options after these.
export const metamagic=[
  {name:"Quickened Spell",cost:2},{name:"Distant Spell",cost:1},
  {name:"Extended Spell",cost:1},{name:"Subtle Spell",cost:1}
];
function hasChoice(hero:Character,key:"invocations"|"metamagic",name:string,limit:number){
  const selected=(hero.classFeatures as ClassFeatures|null)?.[key];
  return Array.isArray(selected)&&selected.slice(0,limit).some(value=>typeof value==="string"&&normalize(value)===normalize(name));
}
export function hasMetamagic(hero:Character,name:string){
  const level=resolveCharacter(hero).levels.sorcerer;
  return level>=3&&hasChoice(hero,"metamagic",name,2+Number(level>=10)+Number(level>=17));
}
export function hasInvocation(hero:Character,name:string){
  const level=resolveCharacter(hero).levels.warlock;
  return level>=2&&hasChoice(hero,"invocations",name,2+[5,7,9,12,15,18].filter(n=>level>=n).length);
}
const arcanum:Record<string,SpellEffect>={
  "circle of death":{type:"damage",level:6,school:"necromancy",save:"con",saveHalf:true,
    damage:{dice:8,sides:6,type:"necrotic"},areaOfEffect:{type:"sphere",size:60},range:"150 feet"},
  "finger of death":{type:"damage",level:7,school:"necromancy",save:"con",saveHalf:true,
    damage:{dice:7,sides:8,bonus:30,type:"necrotic"},range:"60 feet"},
  "power word stun":{type:"control",level:8,school:"enchantment",range:"60 feet"},
  "power word kill":{type:"control",level:9,school:"enchantment",range:"60 feet"}
};

type Hold={phase:"prepare";range:number;preview?:(limit:number)=>void}|{phase:"release"}|{phase:"warCaster";preview?:()=>void};
// Internal modes only. Client commands cannot bypass the normal casting costs.
export function castSpell(b:Battle,hero:Character,c:Extract<Command,{kind:"cast"}>,r:ReturnType<typeof createResolver>,grant?:"warlock",terrain?:Record<string,number>,hold?:Hold){
  return resolveCast(b,hero,c,r,grant,terrain,hold);
}

// Slow delays the effect of a one-action spell. Like the Mage, the player
// commits its cost on the first action and offers one interrupt at completion.
// The second command has no client-editable target, spell, source or tier.
export function completeCast(b:Battle,hero:Character,r:ReturnType<typeof createResolver>,terrain?:Record<string,number>){
  const pending=b.delayedCast,f=b.frame,ids=active(f.conditions);
  requireRule(pending&&b.rules.edition==="2014"&&b.phase==="player"&&pending.round+1===b.round,"No delayed spell due");
  requireRule(f.hp>0&&!cannotAct(ids)&&!f.action&&!b.slots&&!slowLimit(b,"Action"),"Cannot spend an action to finish casting");
  requireRule(nextCast("2014",f.casts,false,pending.command.tier),"Casting limit reached this turn");
  delete b.delayedCast;
  try{
    return resolveCast(b,hero,pending.command,r,pending.grant,terrain,undefined,pending);
  }catch(error){
    // Target, cover or casting requirements can change before the next
    // turn. Consume this attempt, but never swallow a resolution error.
    if(!(error instanceof RangeError)||f.action)throw error;
    f.action=true;
    r.events.push({kind:"effect",message:"Slow · "+pending.command.spell+" wasted · "+error.message});
    return r.events;
  }
}

function resolveCast(b:Battle,hero:Character,c:Extract<Command,{kind:"cast"}>,r:ReturnType<typeof createResolver>,grant?:"warlock",terrain?:Record<string,number>,hold?:Hold,finishing?:Battle["delayedCast"]){
  const releasing=hold?.phase==="release",reacting=hold?.phase==="warCaster";
  const f=b.frame,{tier}=c,{book,max,used}=spellBudget(hero,b.rules.edition);
  const log=(message:string)=>r.events.push({kind:"effect",message});
  const armor=!b.wild&&untrainedArmor(hero,b.rules.edition);
  requireRule(releasing||!armor,"Cannot cast without training in "+armor);
  const key=normalize(c.spell),name=key==="hunters mark"?"hunter's mark":key;
  if(releasing)requireRule(b.ready?.spell===name&&b.ready.tier===tier&&f.focus?.spellName==="Readied spell"&&
    f.focus.spellLevel===tier&&!b.reacted&&!c.center&&!grant,"No matching held spell");
  const spell=grant&&tier>=6?arcanum[name]:battleEffect(name,b.rules.edition),time=getSpellByName(name)?.castingTime;
  requireRule(spell&&name!=="shield"&&(!time||["action","1 action","bonus action"].includes(time)),"Spell unavailable as a turn action");
  const ready=spell.level?(book.prepared?.length?book.prepared:book.known):[...book.cantripsKnown??[],...book.known??[]];
  const listed=ready?.some(entry=>{
    const s=typeof entry==="string"?entry:(entry as {name?:string})?.name;
    return typeof s==="string"&&normalize(s)===key;
  });
  // A prepared copy keeps its own class. A domain-only copy always uses
  // Wisdom, even if the primary class can learn a spell of the same name.
  const domain=lifeSpellSource(hero,name,b.rules.edition);
  const source=finishing?finishing.source:releasing?b.ready?.source:grant?"warlock":
    name==="greater restoration"&&b.rules.edition==="2014"?greaterRestorationSource(hero):
    name==="darkvision"?darkvisionSource(hero):
    name==="freedom of movement"?freedomSource(hero):
    domain&&!listed?domain:spellSource(hero,name,spell.level,b.rules.edition)??domain;
  requireRule(source,"Spell unavailable at these class levels");
  requireRule(releasing||grant||listed||domain,"Spell is not known or prepared");
  if(!releasing&&!finishing)requireRule(grant?tier===spell.level:spell.level?tier>=spell.level&&(max[tier]??0)>(used[tier]??0):tier===0,"Invalid or exhausted spell slot");
  const selected=finishing?finishing.metamagic:b.effects?.["arcane:metamagic"];
  const meta=releasing||reacting?undefined:metamagic[(selected??0)-1];
  const spent=b.resources?.features?.["arcane:spent"]??0;
  if(meta&&!finishing){
    const level=resolveCharacter(hero).levels.sorcerer??0;
    requireRule(b.rules.edition==="2014"&&spent+meta.cost<=level&&hasMetamagic(hero,meta.name),
      "Metamagic unavailable");
    if(meta.name==="Extended Spell")requireRule((spell.duration??0)>=10,"Extended Spell needs a duration of at least a minute");
  }
  const components=spellComponents(name);
  const materialFree=grant==="warlock"&&(name==="mage armor"||name==="false life");
  // Missing metadata defaults to verbal, except known nonverbal legacy spells.
  const verbal=components?!!components.v:name!=="ice knife";
  if(!releasing)requireRule(!f.raging&&(!verbal||meta?.name==="Subtle Spell"||!active(f.conditions).has("silenced")),"Cannot cast right now");
  const supplies:ReturnType<typeof checkComponents>=releasing?{}:checkComponents(hero,b,name,{source,subtle:meta?.name==="Subtle Spell",
    ignoreMaterial:materialFree||!!finishing&&["stoneskin","revivify","greater restoration"].includes(name)});
  requireRule(!supplies.reason,supplies.reason??"Missing spell component");
  let bonus=time==="bonus action"||["healing word","mass healing word","hex","hunter's mark","shield of faith"].includes(name);
  if(meta?.name==="Quickened Spell"){
    requireRule(!bonus,"Only action spells can be quickened");
    bonus=true;
  }
  requireRule(bonus||!b.surged||b.rules.edition!=="2024","Action Surge cannot grant a Magic action");
  const slowed=!reacting&&!releasing&&playerSlowed(b);
  if(slowed){
    const blocked=slowLimit(b,bonus?"Bonus":"Action");
    if(blocked)throw new RangeError(blocked);
    if(!hold&&!(name==="spiritual weapon"&&c.target==="ground")&&(spell.attackType==="melee"||spell.attackType==="ranged"))requireRule(!b.attacked,"Slow allows one attack per turn");
  }
  const history=nextCast(b.rules.edition,f.casts,bonus,tier);
  if(!releasing&&!reacting)requireRule(history&&!(bonus?f.bonus:f.action||b.slots),"Casting limit reached this turn");

  const ability=getSpellcastingInfo(source)?.spellcastingAbility??"INT";
  const mod=getAbilityMod(hero[ability.toLowerCase() as "int"|"wis"|"cha"]??10);
  const gear=resolveCharacter(hero).stats;
  const prof=getProficiencyBonus(hero.level),dc=8+mod+prof+gear.spellSaveDCBonus;
  const range=spell.range?.toLowerCase()??"";
  const beam=name==="eldritch blast"&&b.rules.edition==="2014";
  let limit=beam&&hasInvocation(hero,"Eldritch Spear")?300:range.includes("touch")?5:parseInt(range)||0;
  if(meta?.name==="Distant Spell"){
    requireRule(limit>=5&&!spell.selfOnly&&spell.targetType!=="self","Distant Spell needs touch or a range of at least 5 feet");
    limit=range.includes("touch")?30:limit*2;
  }
  const spare=b.rules.edition==="2014"&&name==="spare the dying";
  const area=spell.areaOfEffect,friend=spare||spell.type==="healing"||spell.type==="buff";
  const damage=spell.type==="damage"&&spell.damage;
  const holdLabel=name==="hold person"?"Hold Person":
    name==="hold monster"&&b.rules.edition==="2014"?"Hold Monster":undefined;
  const holdCount=1+tier-spell.level;
  const slowing=name==="slow"&&b.rules.edition==="2014";
  const mirror=name==="mirror image"&&b.rules.edition==="2014";
  const agathys=name==="armor of agathys"&&b.rules.edition==="2014";
  const falseLife=name==="false life";
  const wardHP=agathys||falseLife;
  requireRule(c.keepTemp===undefined||wardHP,"This spell does not grant a temporary HP choice");
  const beacon=b.rules.edition==="2014"&&name==="beacon of hope";
  const heroic=b.rules.edition==="2014"&&name==="heroism";
  const nightSight=name==="darkvision";
  const freedom=name==="freedom of movement";
  const antidote=b.rules.edition==="2014"&&name==="protection from poison";
  const support=beacon||b.rules.edition==="2014"&&(name==="guidance"||name==="resistance");
  const status=heroic||nightSight||freedom||support||antidote||wardHP||mirror||slowing||holdLabel||statusSpells.has(name)?SPELL_TO_BUFF_MAP[name]:undefined;
  const healing=spell.type==="healing"&&spell.healing&&spell.healing.dice>0&&!spell.concentration;
  const word=grant&&(name==="power word kill"||name==="power word stun");
  const zone=isZone(name,b.rules.edition);
  const guardian=b.rules.edition==="2014"&&name==="guardian of faith";
  requireRule(c.guardianDirection===undefined||guardian,"Only Guardian of Faith can choose a footprint");
  if(c.wall!==undefined)requireRule(name==="wall of force"&&zone&&command.safeParse(c).success,
    "Choose a valid Wall of Force shape");
  const summoning=name==="conjure animals"&&b.rules.edition==="2014";
  requireRule(c.beast===undefined||summoning,"Beast choice requires Conjure Animals");
  const hail=name==="ice storm"&&b.rules.edition==="2014";
  const flame=name==="flame strike"&&b.rules.edition==="2014";
  requireRule(c.flameBonus===undefined||flame&&tier>5&&["fire","radiant"].includes(c.flameBonus),"Only an upcast Flame Strike can assign extra dice");
  const aimed=b.rules.edition==="2014"&&c.target==="ground"&&(slowing||hail||flame||name==="fireball"||name==="shatter");
  if(aimed&&c.center&&b.sight){
    const tile=b.sight.rows[c.center.r-b.sight.r]?.[c.center.q-b.sight.q];
    requireRule(tile&&tile!=="#","Choose a point on the battlefield");
  }
  const spiritual=name==="spiritual weapon"&&b.rules.edition==="2014";
  const aura=zone&&name==="spirit guardians";
  if(aura)requireRule(c.target==="player"&&!c.center&&!c.targets,"Spirit Guardians surrounds the caster");
  else if(spiritual)requireRule(!hold&&!c.targets,"Spiritual Weapon requires a single location or target");
  else requireRule(zone||guardian||summoning||aimed?c.target==="ground"&&c.center&&(slowing||!c.targets):!c.center,"Choose a valid spell target");
  const witch=name==="witch bolt"&&b.rules.edition==="2014";
  const dispelling=name==="dispel magic"&&b.rules.edition==="2014";
  const reviving=name==="revivify"&&b.rules.edition==="2014";
  const restoring=name==="lesser restoration"&&b.rules.edition==="2014";
  const greaterRestoring=name==="greater restoration"&&b.rules.edition==="2014";
  requireRule(c.restore===undefined||restoring||greaterRestoring||antidote,"Affliction choices require a supported spell");
  requireRule(guardian||reviving||restoring||greaterRestoring||spare||summoning||witch||dispelling||zone||word||status||healing||damage&&damage.dice>0&&!spell.concentration&&
    (spell.save||spell.attackType==="ranged"||spell.attackType==="melee"||name==="magic missile"),"This spell needs additional rules. No slot spent.");
  // A War Caster reaction targets only the provoking creature. Multi-ray
  // spells use the same target for every ray. Areas and splash are excluded.
  if(reacting)requireRule(b.rules.edition==="2014"&&!grant&&!bonus&&!zone&&!area&&!friend&&
    (damage||holdLabel)&&!["ice knife","green flame blade","hellish rebuke"].includes(name)&&
    !c.center&&!c.counterTier&&b.opportunity?.mover===c.target&&!b.opportunity.readied&&
    b.phase==="reaction"&&!b.reacted&&resolveCharacter(hero).feats.has("war caster"),
    "Invalid War Caster reaction");
  // Resolve perception and counterspells once, at casting time. A later
  // release spends only a reaction and never consumes another component.
  // A countered, delayed or otherwise early-returning spell still ends
  // ordinary Invisibility on the caster. Retain other linked recipients.
  function revealCast(){
    f.conditions=f.conditions.filter(s=>s.id!=="invisibility");
    if(b.rules.edition==="2014"&&f.focus?.spellName.toLowerCase()==="invisibility")
      expireFocus(b,hero.id);
  }
  function payAndCounter(){
    if(finishing)log(hero.name+" completes "+name+" · Slow");
    else log(hero.name+(reacting?" casts with War Caster ":hold?" readies ":" casts ")+name+(grant&&tier?" · no slot":tier?" · slot "+tier:" · cantrip"));
    if(!finishing&&supplies.legacyPouch)log("Legacy sheet · starter component pouch assumed");
    if(hold?.phase==="prepare"||spell!.concentration||zone)stopFocus(b,hero.id);
    if(reacting)b.reacted=true;
    else{
      f.casts=history!;
      if(bonus)f.bonus=true;else f.action=true;
    }
    if(!finishing&&meta){
      const resources=b.resources??{wind:false,lay:0,rages:0};
      resources.features={...resources.features,"arcane:spent":spent+meta.cost};
      b.resources=resources;
      delete b.effects!["arcane:metamagic"];
      log(meta.name+" · "+meta.cost+" SP");
    }
    if(!finishing&&tier&&!grant)hero.spells=consumeBudget(hero,tier,b.rules.edition);
    if(!finishing&&supplies.consume){
      supplies.consume.quantity=(supplies.consume.quantity??1)-1;
      log("Consumed "+supplies.consume.name);
    }
    if(!finishing&&supplies.diamonds)for(const {item,count} of supplies.diamonds){
      item.quantity=(item.quantity??1)-count;
      log("Consumed "+count+" × "+item.name);
    }
    const perceptible=meta?.name!=="Subtle Spell"||!materialFree&&!!components?.m||name==="ice knife"||witch;
    if(!finishing&&c.counterTier!==undefined){
      requireRule(!hold&&!grant&&!bonus&&b.rules.edition==="2014","Cannot protect this cast with Counterspell");
      const remaining=spellBudget(hero,b.rules.edition);
      requireRule(!b.reacted&&(remaining.max[c.counterTier]??0)>(remaining.used[c.counterTier]??0),
        "Choose a separate unused slot for Counterspell");
    }
    if(!finishing&&slowed&&!bonus&&r.roll("Slow · "+name+" delayed on 11+",20).total>=11){
      revealCast();
      // Ready expires before next turn starts. A delayed spell cannot be
      // held in time for that trigger or turn into an ordinary targeted cast.
      if(hold?.phase==="prepare"){
        log("Slow · Ready expires before "+name+" can be completed · spell wasted");
        return true;
      }
      b.delayedCast={command:structuredClone(c),round:b.round,source:source!,
        ...(grant?{grant}:{}),...(selected?{metamagic:selected}:{})};
      log("Slow · use your next turn’s action to complete "+name+" or lose the spell");
      return true;
    }
    if(perceptible&&enemyCounter(b,hero,name,tier,r,c.counterTier)){
      revealCast();
      return true;
    }
    return false;
  }
  if(guardian){
    requireRule(!hold&&c.center&&c.guardianDirection!==undefined,"Choose a space for the guardian");
    const place=prepareGuardian(b,c,terrain,limit,dc,meta?.name==="Extended Spell"?9600:4800);
    if(!payAndCounter())log(place());
    revealCast();
    return r.events;
  }
  if(spiritual){
    const place=prepareSpiritualWeapon(hero,b,c,terrain,limit,source,meta?.name==="Extended Spell"?20:10);
    // Casting again ends the previous weapon even if the new spell is countered.
    delete b.spiritualWeapon;
    if(!payAndCounter())place(r);
    revealCast();
    return r.events;
  }
  if(name==="disintegrate"&&c.target==="active-spell-zone"){
    const z=b.spellZone;
    requireRule(!hold&&!c.targets&&z?.name==="wall of force"&&z.rounds>0&&f.focus?.spellName===z.name,
      "Choose an active Wall of Force");
    // The wall is transparent and invisible. Check a surface cell, not the
    // center or an occupant behind the wall. Terrain still blocks the ray.
    let reachable=false;
    for(const p of forceCells(z.center,z.wall)){
      if(z.wall?.shape!=="panels"&&feet(z.center,p)!==(z.wall?.radius??10))continue;
      const distance=feet(b.position,p);
      if(distance>limit||terrainCover(b,b.position,p)==="total")continue;
      if(b.sight){
        const tile=b.sight.rows[p.r-b.sight.r]?.[p.q-b.sight.q];
        if(!tile||tile==="#")continue;
      }
      if(gear.blindsight>0&&distance<=gear.blindsight||
        seesInvisible(b,p)&&sees(b,observer(b),{id:"wall",position:p,conditions:[]})){
        reachable=true;
        break;
      }
    }
    requireRule(reachable,"Disintegrate needs a visible wall surface in range. Try See Invisibility.");
    if(!payAndCounter()){
      stopFocus(b,hero.id);
      log("Disintegrate destroys Wall of Force");
    }
    revealCast();
    return r.events;
  }
  if(summoning){
    requireRule(!hold&&c.center,"Choose a visible space for Conjure Animals");
    const spaces=summonSpaces(b,terrain,c.center,tier,limit,c.beast);
    if(!payAndCounter())conjure(b,hero,r,spaces,tier,meta?.name==="Extended Spell"?1200:600,c.beast);
    revealCast();
    return r.events;
  }
  if(reviving){
    requireRule(!hold&&!c.targets&&!c.center,"Revivify needs one fallen recruit");
    // Check time of death, identity, range and cover on this revision.
    // A delayed completion rechecks eligibility without another debit.
    const restore=prepareRevival(b,c,limit);
    if(!payAndCounter())log(restore());
    revealCast();
    return r.events;
  }
  if(restoring||greaterRestoring){
    requireRule(!hold&&!c.targets&&!c.center,"Restoration needs one creature");
    const remedy=greaterRestoring?prepareGreaterRestoration(b,c,limit):prepareRestoration(b,c,limit);
    c={...c,restore:remedy.restore};
    if(!payAndCounter())log(remedy.apply());
    revealCast();
    return r.events;
  }
  if(dispelling){
    requireRule(!hold&&!c.targets&&!c.center,"Dispel Magic needs one target");
    validateDispel(b,hero,c.target,limit);
    if(!payAndCounter())dispel(b,hero,c.target,tier,source,r);
    revealCast();
    return r.events;
  }
  if(hold?.phase==="prepare"){
    requireRule(b.rules.edition==="2014"&&!meta&&!grant&&!bonus&&!area&&!zone&&
      (friend?name==="cure wounds"&&healing&&(f.party.some(a=>!dead(b,a.id))||!!mountActor(b)):damage||holdLabel)&&!spell.selfOnly&&spell.targetType!=="self"&&
      Number.isInteger(hold.range)&&hold.range>=5&&hold.range%5===0&&hold.range<=limit,
      "Choose a single-target action spell and a trigger within range");
    if(hold.preview){hold.preview(limit);return r.events;}
    if(!payAndCounter()){
      revealCast();
      f.focus={spellName:"Readied spell",spellLevel:tier,roundsCast:0};
      b.ready={weapon:name,spell:name,source,tier,reach:hold.range};
      log("Holding "+name+" · concentration · trigger within "+hold.range+" ft");
    }
    return r.events;
  }
  const center=aura?b.position:c.center;
  if(zone&&center){
    validateZoneTarget(b,name,center);
    requireRule(feet(b.position,center)<=limit,"Target out of range");
    requirePath(b,b.position,center);
    if(name==="create bonfire")requireRule(sees(b,{id:"player",position:b.position,conditions:f.conditions},
      {id:"center",position:center,conditions:[]}),"You must see the ground");
    if(!payAndCounter()){
      revealCast();
      f.focus={spellName:name,spellLevel:tier,roundsCast:0};
      castZone(b,hero,r,name,tier,dc,center,(spell.duration??10)*(meta?.name==="Extended Spell"?2:1),c.wall);
    }
    return r.events;
  }
  const self={id:"player",position:b.position,currentHp:f.hp,temporaryHp:f.temp,conditions:f.conditions};
  const mount=(!hold||releasing)&&(beacon||antidote||nightSight||name==="death ward"||healing)?mountActor(b,true):undefined;
  const allies=[self,...f.party,...(mount?[mount]:[])],foes=f.enemies.filter(a=>a.currentHp>0);
  const target=aimed&&c.center?{...self,id:"ground",position:c.center,conditions:[]}:
    (friend?allies:foes).find(a=>a.id===c.target);
  requireRule(target&&!b.deathSaves?.[target.id]?.dead,"Select a valid "+(friend?"ally":"enemy"));
  if(antidote)requireRule(!dead(b,target.id)&&(!b.summons?.ids.includes(target.id)||target.currentHp>0),"Choose a living creature");
  // Inn recruits are living humanoids. Summons disappear at zero HP.
  if(spare)requireRule(target!==self&&!b.summons?.ids.includes(target.id)&&dying(b,target.id),
    "Choose a dying companion");
  if(support)requireRule(!b.summons?.ids.includes(target.id),"Changing concentration releases this summon");
  if(heroic)requireRule(willingHeroism(target)&&!b.summons?.ids.includes(target.id),
    "Heroism needs a willing, conscious companion or yourself");
  if(nightSight)requireRule(willingHeroism(target),"Darkvision needs a willing, conscious creature");
  if(freedom)requireRule(willingHeroism(target)&&!b.summons?.ids.includes(target.id),
    "Freedom of Movement needs a willing, conscious companion or yourself");
  if(name==="mage armor"){
    requireRule(target===self&&!calculateACWithBreakdown(hero).armorType,"Mage Armor requires an unarmored caster");
  }
  const selfRange=range.startsWith("self")||spell.selfOnly;
  if(!area&&(selfRange||spell.targetType==="self"))requireRule(target===self,"This spell targets only the caster");
  const reach=selfRange&&area?area.size:selfRange?0:limit;
  requireRule(feet(b.position,target.position)<=reach,"Target out of range");
  // Check the chosen point before any expenditure or concentration change.
  requirePath(b,b.position,target.position);
  const needsSight=name==="disintegrate"||word||!!holdLabel||["magic missile","healing word","mass healing word","hex","hunter's mark",
    "sacred flame","vicious mockery","toll the dead","bane","blight","finger of death"].includes(name)||
    (b.rules.edition==="2014"&&["poison spray","acid splash"].includes(name));
  const seen=(a:Actor)=>!needsSight||sees(b,self,a);
  requireRule(seen(target),"You must be able to see the target");
  const origin=area&&!selfRange&&!friend?target.position:b.position;
  if(name==="mass cure wounds"&&b.rules.edition==="2024")
    requireRule(sees(b,self,{id:"center",position:target.position,conditions:[]}),"You must see the center of the healing area");
  const around=area&&name==="fireball"&&b.rules.edition==="2014"?spread(b.sight,origin,area.size,b):undefined;
  let targets=[target];
  const projectiles=projectileCount(name,tier,hero.level);
  const recipients=b.rules.edition==="2014"&&friend?
    (beacon?allies.length:heroic?tier:name==="bless"?tier+2:name==="invisibility"?tier-1:0):0;
  if(c.targets!==undefined&&!slowing){
    requireRule(Array.isArray(c.targets)&&c.targets.length>0&&c.targets[0]===c.target,
      "Select the primary target first");
    if(recipients){
      requireRule(c.targets.length<=recipients&&new Set(c.targets).size===c.targets.length,
        "Choose distinct allies within the spell's target limit");
    }else if(holdLabel){
      requireRule(c.targets.length<=holdCount&&new Set(c.targets).size===c.targets.length,
        "Choose distinct targets within the "+holdLabel+" target limit");
    }else requireRule(projectiles>0&&c.targets.length===projectiles,
      "Assign exactly one target per projectile");
  }
  if(recipients&&c.targets){
    targets=c.targets.map(id=>{
      const ally=allies.find(a=>a.id===id);
      requireRule(ally&&!b.deathSaves?.[id]?.dead&&!b.summons?.ids.includes(id)&&
        feet(b.position,ally.position)<=reach,"Choose allies in range who remain after concentration changes");
      if(heroic)requireRule(willingHeroism(ally),
        "Heroism needs willing, conscious creatures");
      requirePath(b,b.position,ally.position);
      return ally;
    });
  }else if(slowing&&area){
    const ids=c.targets??[c.target];
    requireRule(ids.length>0&&ids.length<=6&&new Set(ids).size===ids.length,"Choose one to six distinct enemies");
    targets=ids.map(id=>{
      const foe=foes.find(a=>a.id===id);
      requireRule(foe&&!charmedBy(b,f,id)&&inArea(b.position,origin,foe.position,area)&&
        coverBetween(b,origin,foe.position)!=="total","Choose enemies inside the Slow cube");
      return foe;
    });
  }else if(projectiles){
    targets=Array.from(c.targets??Array<string>(projectiles).fill(c.target),id=>{
      const foe=foes.find(a=>a.id===id);
      requireRule(foe&&!b.deathSaves?.[foe.id]?.dead&&feet(b.position,foe.position)<=reach&&seen(foe),"Invalid projectile target");
      requirePath(b,b.position,foe.position);
      return foe;
    });
  }else if(area&&!friend){
    const center=selfRange&&area.type==="cube"&&b.rules.edition==="2014"?{...target.position,fromFace:true}:
      selfRange&&area.type!=="line"&&area.type!=="cone"?b.position:target.position;
    targets=foes.filter(a=>inArea(b.position,center,a.position,area)&&
      (coverBetween(b,origin,a.position)!=="total"||around?.(a.position)));
  }else if(["bless","bane","mass healing word","mass cure wounds"].includes(name)){
    const center=name==="mass cure wounds"?target.position:b.position;
    const radius=name==="mass cure wounds"?30:limit;
    const others=(friend?allies:foes).filter(a=>a!==target&&seen(a)&&coverBetween(b,center,a.position)!=="total"&&
      feet(center,a.position)<=radius&&!b.deathSaves?.[a.id]?.dead);
    targets=[target,...others].slice(0,name.startsWith("mass")?6:2+tier);
  }
  requireRule(aimed||targets.length,"No targets in the area");
  if(!friend&&!area)requireRule(!targets.some(t=>charmedBy(b,f,t.id)),"Cannot target the creature charming you");
  const monster=(a:Actor)=>{
    const def=b.monsters.find(m=>m.id===a.id);
    requireRule(def&&MONSTER_REGISTRY[def.template],"Unknown enemy target");
    return MONSTER_REGISTRY[def.template];
  };
  if(holdLabel){
    const person=name==="hold person";
    const eligible=(a:Actor)=>person?monster(a).type==="humanoid":monster(a).type!=="undead";
    requireRule(eligible(target),person?"Hold Person requires a humanoid":"Hold Monster cannot affect undead");
    // Existing clients omit the list and fill eligible targets in roster order.
    // An explicit list is exact, even when it deliberately leaves capacity unused.
    const extra=c.targets?Array.from(c.targets.slice(1),id=>foes.find(a=>a.id===id)):foes.filter(a=>a!==target);
    for(const foe of extra){
      if(targets.length>=holdCount)break;
      if(!foe||b.deathSaves?.[foe.id]?.dead||!eligible(foe)||
          feet(b.position,foe.position)>reach||!seen(foe)||coverBetween(b,b.position,foe.position)==="total"){
        requireRule(!c.targets,"Choose eligible, visible targets in range for "+holdLabel);
        continue;
      }
      if(b.rules.edition==="2014"&&targets.some(other=>feet(foe.position,other.position)>30)){
        requireRule(!c.targets,holdLabel+" targets must be within 30 feet of each other");
        continue;
      }
      targets.push(foe);
    }
  }
  for(const a of targets){
    requireRule(a===mount||b.initiative.combatants.some(t=>t.id===a.id),"Target missing from initiative");
    if(!friend)monster(a);
  }

  const neutralize=antidote?prepareNeutralization(b,target,c.restore):undefined;
  if(reacting&&hold.preview){hold.preview();return r.events;}
  if(releasing){
    log(hero.name+" releases "+name);
    stopFocus(b,hero.id);
  }else if(payAndCounter())return r.events;
  if(slowed&&targets.length>1&&(spell.attackType==="melee"||spell.attackType==="ranged")){
    targets=targets.slice(0,1);
    log("Slow · one spell attack this turn");
  }
  self.conditions=f.conditions;
  neutralize?.(r);
  const heal=spell.healing&&calculateSpellHealing(spell,tier,mod);
  const life=heal?lifeLevel(hero,b):0;
  const amount=heal&&restorativeRoll(r,name,heal,tier,life);
  let healedAnother=false;
  const dice=damage&&calculateSpellDamage(spell,tier,hero.level,mod);
  if(dice&&name==="toll the dead"&&target.currentHp>=b.monsters.find(m=>m.id===target.id)!.maxHp)dice.sides=8;
  const pushed=name==="thunderwave"&&b.rules.edition==="2014"?new Set<string>():undefined;
  const mixed=hail?iceStormDamage(r,tier):flame?flameStrikeDamage(r,tier,c.flameBonus):undefined;
  if(hail){
    (b.iceStorms??=[]).push({caster:"player",center:{...origin},round:b.round});
    log("Ice Storm · difficult terrain within 20 ft of "+origin.q+", "+origin.r+" until your next turn ends");
  }
  const shared=mixed?.total??(area&&dice?r.roll(name,dice.sides,dice.dice,dice.bonus).total:undefined);
  let applied=false;
  let missile:number|undefined;
  const threatened=foes.some(a=>threatens(b,a,self));
  for(const [index,a] of targets.entries()){
    const info=a===mount?b.mount!:b.initiative.combatants.find(t=>t.id===a.id)!;
    const def=b.monsters.find(m=>m.id===a.id);
    const m=def&&monster(a),save=spell.save;
    const obstruction=coverBetween(b,origin,a.position);
    const cover=obstruction==="total"||name==="sacred flame"?0:obstruction;
    if(name==="blight"&&b.rules.edition==="2014"&&(m?.type==="construct"||m?.type==="undead")){
      log(info.name+" · unaffected by Blight");
      continue;
    }
    if(holdLabel&&m?.conditionImmunities.includes("paralyzed")){
      log(info.name+" is immune to "+name);
      continue;
    }
    if(name==="vicious mockery"&&b.rules.edition==="2014"){
      const hearing=active(a.conditions);
      if(hearing.has("deafened")||hearing.has("silenced")||active(f.conditions).has("silenced")){
        log(info.name+" cannot hear Vicious Mockery · no effect");
        continue;
      }
    }
    const plant=name==="blight"&&m?.type==="plant";
    const saved=!!(m&&save&&!(plant&&b.rules.edition==="2024")&&r.save(info.name,save,m.savingThrows?.[save]??getAbilityMod(m.abilityScores[save]),dc,a.conditions,cover));
    if(!saved)pushed?.add(a.id);
    if(saved&&!spell.saveHalf)continue;
    if(spare){
      (b.deathSaves??={})[a.id]={...createInitialDeathSaveState(),stable:true};
      log("Spare the Dying · "+info.name+" is stable at 0 HP");
      continue;
    }
    if(word&&m){
      if(name==="power word kill"){
        if(a.currentHp>100)log(info.name+" · above 100 HP, no effect");
        else if(!wardDeath(b,a,r,"Power Word Kill")){
          a.currentHp=0;
          if(b.regeneration)delete b.regeneration[a.id];
          log(info.name+" · slain");
        }
      }else if(a.currentHp>150||m.conditionImmunities.includes("stunned")){
        log(info.name+" · unaffected");
      }else{
        a.conditions=a.conditions.filter(s=>s.name!==name);
        a.conditions.push({id:"stunned",name,source:hero.id,spellLevel:tier,duration:-1,saveType:"con",saveDC:dc});
        log(info.name+" · stunned");
      }
    }else if(amount){
      const gain=Math.min(amount(a.conditions),Math.max(0,info.maxHp-a.currentHp));
      a.currentHp+=gain;
      if(a===mount&&gain)mountedHeal(b,hero,a.currentHp);
      if(gain>0&&a!==self)healedAnother=true;
      if(gain&&b.deathSaves)delete b.deathSaves[a.id];
      log(info.name+" recovers "+gain+" HP");
    }else if(status){
      if(m&&m.conditionImmunities.some(id=>id===spell.condition||id===status)){
        log(info.name+" is immune to "+name);continue;
      }
      let duration=spell.conditionDuration??spell.duration??BUFF_REGISTRY[status].defaultDuration;
      if(name==="mage armor")duration=4800;
      if(name==="hex"||name==="hunter's mark"){
        duration=tier>=5?14400:tier>=3?4800:tier===2&&name==="hex"&&b.rules.edition==="2024"?2400:600;
        if(b.effects)delete b.effects.markRecast;
      }
      if(meta?.name==="Extended Spell")duration=Math.min(duration*2,14400);
      if(wardHP){
        const label=agathys?"Armor of Agathys":"False Life";
        const points=agathys?5*tier:r.roll(label,4,1,4+5*(tier-1)).total;
        if(c.keepTemp&&f.temp){
          log(label+" · kept the existing temporary HP");
          continue;
        }
        // Only the selected pool supplies temporary HP. In particular,
        // replacing Armor of Agathys removes its cold retaliation.
        for(const effect of f.conditions)loseHeroismPool(b,"player",effect);
        f.temp=points;
        a.conditions=a.conditions.filter(s=>s.id!=="armor_of_agathys"&&s.id!=="false_life");
        log(label+" · "+points+" temporary HP");
      }
      if(!nightSight&&!freedom)a.conditions=a.conditions.filter(s=>s.id!==status);
      a.conditions.push({id:status,name,...(mirror?{images:3}:{}),...(heroic?{heroismPoints:Math.max(0,mod)}:{}),source:hero.id,spellLevel:tier,duration,...(!heroic?{saveDC:dc,saveType:save}:{})});
      if(a===mount)applyMountWard(b,mountWardKey(b.mount!.id),a.conditions[a.conditions.length-1]);
      log(info.name+" · "+name+" for "+(nightSight||freedom?duration/600+" hours":duration+" rounds"));
      applied=true;
    }else if(dice&&damage&&def){
      const label=projectiles?name+" "+(index+1):name;
      if(name==="magic missile"&&(active(a.conditions).has("shield")||mageShield(b,hero,a,r,releasing?undefined:c.counterTier))){
        log(info.name+" · Shield blocks "+label);
        continue;
      }
      let critical=false;
      const attack=spell.attackType==="melee"||spell.attackType==="ranged";
      if(attack){
        const vision=heroAttackVision(b,hero,self,a,spell.attackType==="melee");
        const shock=b.rules.edition==="2014"&&name==="shocking grasp";
        if(!releasing&&!reacting)declareAttack(b,r.events,spell.attackType==="melee"?a.id:undefined);
        const hit=r.attack({...vision,castShield:()=>mageShield(b,hero,a,r,releasing?undefined:c.counterTier),parry:spell.attackType==="melee"?vision.parry:undefined,actor:hero.name,weapon:label,target:def.name,ac:def.ac,cover,close:feet(b.position,a.position)<=5,
          mods:[{name:ability,value:mod},{name:"Proficiency",value:prof},{name:"Equipment",value:gear.spellAttackBonus}],attacker:f.conditions,defender:a.conditions,
          advantages:shock&&wearsMetal(m?.armorType)?["Metal armor"]:undefined,
          disadvantages:[...grapplePenalty(b.rules.edition,f.conditions,a.id),...(spell.attackType==="ranged"&&threatened?["enemy within 5 ft"]:[])]});
        if(releasing||reacting)breakHiding(b);
        f.conditions=f.conditions.filter(s=>s.id!=="true_strike"&&s.id!=="invisibility");
        self.conditions=f.conditions;
        if(!hit.hit)continue;
        critical=hit.critical;
        if(b.rules.edition==="2014"&&name==="ray of frost"){
          // This is a hit rider, independent of damage or cold resistance.
          // Duration 1 expires on the caster's tick, including readied casts.
          a.conditions=a.conditions.filter(s=>s.id!=="ray_of_frost"||s.source!==hero.id);
          a.conditions.push({id:"ray_of_frost",name:"Ray of Frost",source:hero.id,duration:1});
          log(def.name+" · Ray of Frost · speed −10 ft until your next turn");
        }
        // A hit denies reactions even through lightning immunity.
        if(shock){
          a.conditions=a.conditions.filter(s=>s.id!=="no_reactions"||s.name!=="Shocking Grasp"||s.source!==hero.id);
          a.conditions.push({id:"no_reactions",name:"Shocking Grasp",source:hero.id,duration:-1});
          log(def.name+" · Shocking Grasp · no reactions until the start of its next turn");
        }
      }
      if(b.rules.edition==="2014"){
        // Replacing a rider refreshes it. Attack riders have already checked
        // for misses. Vicious Mockery reaches here only on a failed save.
        const rider=(id:string,title:string,duration:number)=>{
          a.conditions=a.conditions.filter(s=>s.id!==id||s.source!==hero.id);
          a.conditions.push({id,name:title,duration,source:hero.id,spellLevel:tier});
        };
        if(name==="chill touch"){
          rider("chill_touch","Chill Touch",1);
          if(m?.type==="undead")rider("chill_undead","Chill Touch · undead",2);
          log(def.name+" · cannot regain HP until your next turn"+(m?.type==="undead"?" · disadvantage against you through that turn":""));
        }else if(name==="guiding bolt"){
          rider("guiding_bolt","Guiding Bolt",2);
          log(def.name+" · next attack against this target has advantage through your next turn");
        }else if(name==="vicious mockery"){
          // A reaction during this enemy's turn must survive its current end.
          const during=b.initiative.combatants[b.initiative.currentIndex]?.id===a.id;
          rider("vicious_mockery","Vicious Mockery",during?-2:-1);
          log(def.name+" · disadvantage on its next attack through its next turn");
        }
      }
      const expression=plant&&b.rules.edition==="2014"?String(dice.dice*dice.sides+dice.bonus):name==="magic missile"?
        b.rules.edition==="2014"?String(missile??=r.roll("Magic Missile · force per dart",4,1,1).total):"1d4+1":name==="scorching ray"?"2d6":name==="eldritch blast"?"1d10":
        shared!==undefined?String(shared):dice.dice+"d"+dice.sides+(dice.bonus>=0?"+":"")+dice.bonus;
      const parts=[{name:label,dice:expression,type:String(damage.type),magic:true}];
      if(attack&&a.conditions.some(s=>s.id==="hex"&&s.source===hero.id))
        parts.push({name:"Hex",dice:"1d6",type:"necrotic",magic:true});
      if(attack&&b.rules.edition==="2024"&&a.conditions.some(s=>s.id==="hunters_mark"&&s.source===hero.id&&s.duration!==0))
        parts.push({name:"Hunter's Mark",dice:"1d6",type:"force",magic:true});
      const flat=beam&&hasInvocation(hero,"Agonizing Blast")?[{name:"Agonizing Blast",value:getAbilityMod(hero.cha??10)}]:undefined;
      monsterDamage(b,a,name==="disintegrate")(r,mixed?.parts??parts,{critical,half:saved,flat});
      if(spell.attackType==="melee")fireFormHero(b,hero,a,r);
      if(name==="disintegrate"&&!a.currentHp){
        // A survival feature can leave a target standing. Only decide
        // disintegration after reductions, temporary HP and survival rolls.
        if(b.regeneration)delete b.regeneration[a.id];
        log(def.name+" · disintegrated to dust");
      }
      if(witch&&a.currentHp){
        applied=true;
        b.spellZone={name,tier,dc,target:a.id,reach:limit,center:{...a.position},entered:[],
          rounds:(spell.duration??10)*(meta?.name==="Extended Spell"?2:1)};
        log("Witch Bolt links "+def.name+" · "+limit+" ft");
      }
      log(def.name+" · "+a.currentHp+" HP remaining");
    }
  }
  // Blessed Healer applies once to the cast even if several allies recover.
  if(healedAnother&&tier>0&&life>=6){
    const gain=Math.min(2+tier,Math.max(0,b.maxHp-self.currentHp));
    self.currentHp+=gain;
    if(gain)log("Blessed Healer · "+hero.name+" regains "+gain+" HP");
  }
  // Offensive spells can hurt the caster on contact. Only allied effects use the proxy.
  if(friend)f.hp=self.currentHp;
  if(friend)f.conditions=self.conditions;
  if(b.rules.edition==="2014"&&area&&damage&&shared!==undefined){
    const center=selfRange&&area.type==="cube"&&b.rules.edition==="2014"?{...target.position,fromFace:true}:
      selfRange&&area.type!=="line"&&area.type!=="cone"?b.position:target.position;
    friendlyArea(b,hero,r,spell,shared,dc,name,origin,p=>inArea(b.position,center,p,area),around,pushed,undefined,undefined,undefined,mixed?.parts);
    if(pushed&&terrain)thunderwavePush(b,terrain,pushed,r,hero);
  }
  f.conditions=f.conditions.filter(s=>s.id!=="invisibility"||name==="invisibility");
  if(applied&&spell.concentration)f.focus={spellName:name,spellLevel:tier,roundsCast:0};
  // An attack or spell can end invisibility on the caster. Keep concentration
  // when another creature remains affected by the caster's spell.
  if(f.focus){
    const id=SPELL_TO_BUFF_MAP[f.focus.spellName.toLowerCase()];
    const affected=(a:Pick<Actor,"conditions">)=>a.conditions.some(s=>s.id===id&&s.source===hero.id);
    if(id&&!affected(f)&&!f.party.some(affected)&&!f.enemies.some(affected)&&!b.mountWards?.some(affected))delete f.focus;
  }
  return r.events;
}
