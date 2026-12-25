import type {Character} from "@shared/schema";
import {hourMs,type InnVitals,type RestClock,type OngoingSpell} from "@shared/expedition";
import type {Battle} from "@shared/rulesEngine/battle";
import {active,cannotAct,type Status,type Trace} from "@shared/rulesEngine/resolution";
import {calculateACWithBreakdown,getAbilityMod} from "@shared/combatStats";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {applyMountWard,mountWardKey,mountedOptions} from "./mounted";
import {innParty} from "@shared/innParty";
import {MONSTER_REGISTRY} from "@shared/innMonsters";

// Keep one spell record per cast. Recruits use their stable Inn identity,
// never their party index, a summoned actor or a previous map coordinate.
const names={
  antitoxin:"Antitoxin",
  heroism:"Heroism",death_ward:"Death Ward",protection_from_poison:"Protection from Poison",beacon_of_hope:"Beacon of Hope",
  guidance:"Guidance",resistance_cantrip:"Resistance",
  armor_of_agathys:"Armor of Agathys",false_life:"False Life",mage_armor:"Mage Armor",see_invisibility:"See Invisibility",mirror_image:"Mirror Image",darkvision:"Darkvision",freedom_of_movement:"Freedom of Movement",
  blur:"Blur",greater_invisibility:"Greater Invisibility",invisibility:"Invisibility",
  stoneskin:"Stoneskin",shield_of_faith:"Shield of Faith",bless:"Bless"
} satisfies Record<OngoingSpell["id"],string>;
const focusLevels={heroism:1,beacon_of_hope:3,guidance:0,resistance_cantrip:0,blur:2,greater_invisibility:4,invisibility:2,stoneskin:4,shield_of_faith:1,bless:1};
const needsFocus=(id:string):id is keyof typeof focusLevels=>Object.hasOwn(focusLevels,id);
const validTier=(id:keyof typeof focusLevels,tier?:number)=>tier!==undefined&&
  Number.isInteger(tier)&&(focusLevels[id]===0?tier===0:tier>=focusLevels[id]&&tier<=9);
const canFocus=(f:Battle["frame"])=>f.hp>0&&!f.raging&&!cannotAct(active(f.conditions));
type Id=keyof typeof names;
const known=(id:string):id is Id=>Object.hasOwn(names,id);
// An expiring or incomplete save must never recreate destroyed duplicates.
// Only the casting action can grant a new set of three.
function survives(c:{id:string;images?:number}){
  return c.id!=="mirror_image"||c.images===1||c.images===2||c.images===3;
}
// Only the temporary HP from the original cast may travel. Never grant a
// fresh pool from the spell tier or attach a depleted effect to other HP.
const temporaryPool=(id:string)=>id==="armor_of_agathys"||id==="false_life";
function validPool(id:string,tier?:number,temp?:number):temp is number{
  return tier!==undefined&&Number.isInteger(tier)&&tier>=1&&tier<=9&&
    temp!==undefined&&Number.isInteger(temp)&&temp>=1&&temp<=5*tier+(id==="false_life"?3:0);
}
const recruits=new Set(innParty(1).map(a=>"companion-"+a.id));
type TravelStatus=Status & {targets?:string[];temp?:number;heroismTravel?:OngoingSpell["heroism"]};
const mountTarget=(id:string)=>typeof id==="string"&&/^mount:[a-zA-Z0-9:_ -]{1,80}$/.test(id);
const ward=(id:string):id is "death_ward"|"protection_from_poison"=>id==="death_ward"||id==="protection_from_poison";
const individual=(id:Id)=>ward(id)||id==="darkvision"||id==="freedom_of_movement";
function validTargets(id:Id,tier:number,targets?:string[]){
  if(individual(id))return Number.isInteger(tier)&&tier>=(id==="death_ward"||id==="freedom_of_movement"?4:2)&&tier<=9&&
    (targets===undefined||Array.isArray(targets)&&targets.length===1&&(recruits.has(targets[0])||id!=="freedom_of_movement"&&mountTarget(targets[0])));
  if(targets===undefined)return true; // Legacy self-only effect.
  const limit=id==="beacon_of_hope"?5:id==="bless"?tier+2:id==="invisibility"?tier-1:id==="heroism"?tier:1;
  return needsFocus(id)&&id!=="blur"&&Array.isArray(targets)&&targets.length>0&&
    targets.length<=Math.min(limit,id==="beacon_of_hope"?5:4)&&new Set(targets).size===targets.length&&
    targets.filter(mountTarget).length<=1&&
    targets.every(t=>t==="player"||recruits.has(t)||id==="beacon_of_hope"&&mountTarget(t));
}
const roundMs=6000;
// Show the current partial round, but never refund its elapsed time on exit.
// Older battle records have only whole rounds.
function combatTimer(ms:number){
  const duration=Math.ceil(ms/roundMs),elapsedMs=duration*roundMs-ms;
  return elapsedMs?{duration,elapsedMs}:{duration};
}
const timeLeft=(c:Status)=>c.duration*roundMs-(c.elapsedMs??0);
export const gameMs=(clock:RestClock|undefined|null,worldMs:number)=>worldMs+(clock?.elapsedHours??0)*hourMs;

function wardRecipient(b:Battle,hero:Character,id:string){
  const m=b.mount;
  // A living animal can retain a ward when it cannot be ridden. Still
  // recheck the item against the sheet, including any fallen marker.
  const resources=m?.stable?{wind:false,rages:0,lay:0,...b.resources,
    features:{...b.resources?.features,["mount:damage:"+m.id]:0}}:b.resources;
  return mountedOptions(hero,{rules:b.rules,resources}).some(item=>mountWardKey(item.id)===id);
}

// False Life and Protection from Poison last an hour, or two with
// Extended Spell. Travel carries only the remaining duration and pool.
function validHourStatus(c:Status,maxRounds=1200){
  const elapsed=c.elapsedMs??0;
  return Number.isInteger(c.duration)&&c.duration>0&&c.duration<=maxRounds&&
    Number.isInteger(elapsed)&&elapsed>=0&&elapsed<roundMs;
}

function validHeroism(data:OngoingSpell["heroism"],remaining:number,targets?:string[]){
  return !!data&&Number.isSafeInteger(data.points)&&data.points>=0&&
    Number.isSafeInteger(remaining)&&remaining>0&&remaining<=20*roundMs&&
    (data.choice===undefined||data.choice==="keep"||data.choice==="replace")&&
    (data.choice===undefined||!targets||targets.includes("player"))&&
    (!data.pools||typeof data.pools==="object"&&!Array.isArray(data.pools)&&
      Object.entries(data.pools).every(([id,amount])=>(targets??["player"]).includes(id)&&
        Number.isSafeInteger(amount)&&amount>0&&amount<=data.points));
}

export function leaveEffects(b:Battle,hero:Character,now:number,prior?:InnVitals|null):OngoingSpell[]{
  if(b.rules.edition!=="2014")return [];
  const f=b.frame,saved:OngoingSpell[]=[];
  for(const c of f.conditions){
    if(c.source!==hero.id||!known(c.id)||needsFocus(c.id)||!survives(c)||!(c.duration>0))continue;
    if(c.id==="protection_from_poison"&&(!validHourStatus(c)||!validTargets(c.id,c.spellLevel??0)))continue;
    if(c.id==="darkvision"&&(!validHourStatus(c,9600)||!validTargets(c.id,c.spellLevel??0)))continue;
    if(c.id==="freedom_of_movement"&&(!validHourStatus(c)||!validTargets(c.id,c.spellLevel??0)))continue;
    if(c.id==="antitoxin"&&(!validHourStatus(c)||c.duration>600||c.spellLevel!==undefined))continue;
    const entry:OngoingSpell={id:c.id,spellLevel:c.spellLevel,until:now+timeLeft(c)};
    if(c.id==="mirror_image")entry.images=c.images;
    if(temporaryPool(c.id)){
      if(!validPool(c.id,c.spellLevel,f.temp)||c.id==="false_life"&&!validHourStatus(c))continue;
      entry.temp=f.temp;
    }
    saved.push(entry);
  }
  const mounts=b.mountWards?.filter(a=>a.conditions.length&&
    wardRecipient(b,hero,a.id))??[];
  for(const a of [...f.party??[],...mounts]){
    if(!recruits.has(a.id)&&!mounts.includes(a)||b.deathSaves?.[a.id]?.dead)continue;
    for(const c of a.conditions){
      if(!known(c.id)||!individual(c.id)||c.source!==hero.id||!(c.duration>0)||!validTargets(c.id,c.spellLevel??0,[a.id]))continue;
      if(c.id==="protection_from_poison"&&!validHourStatus(c))continue;
      if(c.id==="darkvision"&&!validHourStatus(c,9600))continue;
      if(c.id==="freedom_of_movement"&&!validHourStatus(c))continue;
      saved.push({id:c.id,spellLevel:c.spellLevel,until:now+timeLeft(c),targets:[a.id]});
    }
  }
  // A dismissed recruit's clock continues in world time. A present one
  // can lose the spell in combat, so never reapply its old ledger entry.
  if(prior?.ongoing)for(const c of savedEffects(prior,now)){
    const target=c.targets?.[0];
    if((c.id==="protection_from_poison"||c.id==="darkvision"||c.id==="freedom_of_movement")&&target&&recruits.has(target)&&
      !f.party.some(a=>a.id===target)&&!prior.allies?.[target]?.fallen?.dead)saved.push(c);
  }
  if(!f.focus||!canFocus(f))return saved;
  const name=f.focus.spellName.toLowerCase(),tier=f.focus.spellLevel;
  const id=name==="resistance"?"resistance_cantrip":name.replaceAll(" ","_");
  if(!needsFocus(id)||!validTier(id,tier))return saved;
  const linked=(c:Status)=>c.source===hero.id&&c.id===id&&c.duration!==0;
  if(f.enemies.some(a=>a.conditions.some(linked)))return saved;
  const targets:string[]=[];
  let remaining=Infinity;
  let heroic:OngoingSpell["heroism"];
  for(const a of [{id:"player",conditions:f.conditions},...f.party,...mounts]){
    if(b.deathSaves?.[a.id]?.dead)continue;
    for(const c of a.conditions.filter(linked)){
      if(c.spellLevel!==tier||!Number.isInteger(c.duration)||c.duration<1)return saved;
      targets.push(a.id);
      remaining=Math.min(remaining,timeLeft(c));
      if(id==="heroism"){
        if(c.heroismPoints===undefined||heroic&&heroic.points!==c.heroismPoints)return saved;
        heroic??={points:c.heroismPoints};
        const pool=a.id==="player"?f.temp:"temporaryHp" in a&&typeof a.temporaryHp==="number"?a.temporaryHp:0;
        if(c.heroismTemp&&pool)(heroic.pools??={})[a.id]=pool;
        if(a.id==="player"&&c.heroismChoice)heroic.choice=c.heroismChoice;
      }
    }
  }
  if(!targets.length)return saved;
  const group=targets.length===1&&targets[0]==="player"?undefined:targets;
  if(validTargets(id,tier,group)&&(id!=="heroism"||validHeroism(heroic,remaining,group)))
    saved.unshift({id,spellLevel:tier,until:now+remaining,focus:true,...(group?{targets:group}:{}),
      ...(heroic?{heroism:heroic}:{})});
  return saved;
}

function savedEffects(prior:InnVitals|null|undefined,now:number){
  const live=(prior?.ongoing??[]).filter(c=>known(c.id)&&Number.isFinite(c.until)&&c.until>now&&survives(c)&&
    validTargets(c.id,c.spellLevel??0,c.targets)&&
    (c.id!=="antitoxin"||c.targets===undefined&&c.spellLevel===undefined&&Number.isSafeInteger(c.until-now)&&c.until-now<=hourMs)&&
    (c.id!=="protection_from_poison"&&c.id!=="false_life"&&c.id!=="freedom_of_movement"||Number.isSafeInteger(c.until-now)&&c.until-now<=2*hourMs)&&
    (c.id!=="darkvision"||Number.isSafeInteger(c.until-now)&&c.until-now<=16*hourMs)&&
    (!temporaryPool(c.id)||validPool(c.id,c.spellLevel,c.temp))&&
    (c.id!=="heroism"||validHeroism(c.heroism,c.until-now,c.targets)));
  // Never infer concentration from an orphan condition or choose arbitrarily
  // between two contradictory saved spells. Old non-focus records still work.
  const single=live.filter(c=>c.focus===true&&needsFocus(c.id)).length===1;
  const singlePool=live.filter(c=>temporaryPool(c.id)).length===1;
  // Darkvision castings carry independent timers and slots but project one sense.
  const uniqueIndividual=(entry:OngoingSpell)=>!ward(entry.id)||
    live.filter(c=>c.id===entry.id&&c.targets?.[0]===entry.targets?.[0]).length===1;
  return live.filter(uniqueIndividual).filter(c=>needsFocus(c.id)?single&&c.focus===true&&!!prior&&prior.hp>0&&
    validTier(c.id,c.spellLevel):!c.focus&&(!temporaryPool(c.id)||singlePool));
}

export function carryEffects(v:InnVitals,prior:InnVitals|null|undefined,hero:Character,now:number){
  const saved=savedEffects(prior,now).filter(c=>(!c.focus||v.hp>0)&&
    (c.id!=="mage_armor"||!calculateACWithBreakdown(hero,"2014").armorType));
  if(saved.length)v.ongoing=saved;
  else delete v.ongoing;
}

// A field cast ends ordinary Invisibility on the caster alone. Replace
// records instead of mutating them, as retries can still share the old rows.
export function revealInField(v:InnVitals){
  if(!v.ongoing?.some(c=>c.id==="invisibility"&&(!c.targets||c.targets.includes("player"))))return false;
  v.ongoing=v.ongoing.flatMap(c=>{
    if(c.id!=="invisibility")return [c];
    const targets=c.targets?.filter(id=>id!=="player");
    return targets?.length?[{...c,targets}]:[];
  });
  return true;
}

export function enterEffects(hero:Character,prior:InnVitals|null|undefined,now:number):TravelStatus[]{
  return savedEffects(prior,now).map(c=>({
    id:c.id,name:names[c.id],source:hero.id,spellLevel:c.spellLevel,...combatTimer(c.until-now),
    ...(temporaryPool(c.id)?{temp:c.temp}:{}),
    ...(c.id==="heroism"&&c.heroism?{heroismTravel:structuredClone(c.heroism)}:{}),
    ...(c.targets?{targets:[...c.targets]}:{}),...(c.id==="mirror_image"?{images:c.images}:{})
  }));
}

// Called after appending the validated ledger entries, before initiative
// effects. Remaining rounds live on the status, not the zone action counter.
export function enterFocus(b:Battle,hero:Character,ongoing:TravelStatus[]){
  const f=b.frame;
  const available=(target:string)=>mountTarget(target)&&
    wardRecipient(b,hero,target);
  for(const c of ongoing){
    if(!f.conditions.includes(c))continue;
    if(temporaryPool(c.id)){
      const temp=c.temp;
      delete c.temp;
      if(b.rules.edition==="2014"&&f.temp===0&&c.source===hero.id&&c.duration>0&&validPool(c.id,c.spellLevel,temp))
        f.temp=temp;
      else f.conditions=f.conditions.filter(s=>s!==c);
      continue;
    }
    if(known(c.id)&&individual(c.id)){
      const recipient=c.targets?.[0]??"player";
      const valid=b.rules.edition==="2014"&&c.source===hero.id&&c.duration>0&&
        (c.id!=="protection_from_poison"||validHourStatus(c))&&(c.id!=="darkvision"||validHourStatus(c,9600))&&
        (c.id!=="freedom_of_movement"||validHourStatus(c))&&validTargets(c.id,c.spellLevel??0,c.targets)&&!b.deathSaves?.[recipient]?.dead;
      delete c.targets;
      if(!valid||recipient!=="player")f.conditions=f.conditions.filter(s=>s!==c);
      if(valid&&available(recipient))applyMountWard(b,recipient,c);
      else if(valid&&recipient!=="player")f.party.find(a=>a.id===recipient)?.conditions.push(c);
      continue;
    }
    if(!needsFocus(c.id))continue;
    const targets=c.targets,heroic=c.heroismTravel;
    delete c.targets;
    delete c.heroismTravel;
    const valid=b.rules.edition==="2014"&&!f.focus&&canFocus(f)&&c.source===hero.id&&
      c.duration>0&&validTier(c.id,c.spellLevel)&&validTargets(c.id,c.spellLevel!,targets)&&
      (c.id!=="heroism"||validHeroism(heroic,timeLeft(c),targets));
    // The casting range does not restrict an existing spell. A missing
    // recruit is never replaced with a different companion or the hero.
    let applied=valid&&(!targets||targets.includes("player"));
    if(!applied)f.conditions=f.conditions.filter(s=>s!==c);
    if(!valid)continue;
    if(c.id==="heroism"&&heroic){
      c.heroismPoints=heroic.points;
      if(applied){
        c.heroismChoice=heroic.choice;
        if(heroic.pools?.player&&!f.temp){f.temp=heroic.pools.player;c.heroismTemp=true;}
      }
      for(const a of f.party){
        if(!targets?.includes(a.id)||b.deathSaves?.[a.id]?.dead)continue;
        const link:Status={...c,heroismChoice:undefined,heroismTemp:undefined};
        const pool=heroic.pools?.[a.id];
        if(pool&&!a.temporaryHp){a.temporaryHp=pool;link.heroismTemp=true;}
        a.conditions.push(applied?link:Object.assign(c,link));
        applied=true;
      }
      if(applied)f.focus={spellName:"heroism",spellLevel:c.spellLevel!,roundsCast:0};
      continue;
    }
    for(const a of f.party){
      if(!targets?.includes(a.id)||b.deathSaves?.[a.id]?.dead)continue;
      a.conditions.push(applied?{...c}:c);
      applied=true;
    }
    const mount=targets?.find(available);
    if(mount&&c.id==="beacon_of_hope"){
      applyMountWard(b,mount,applied?{...c}:c);
      applied=true;
    }
    if(!applied)continue;
    f.focus={spellName:names[c.id].toLowerCase(),spellLevel:c.spellLevel!,roundsCast:0};
  }
}

// Armor replaces the base calculation, not a shield or other AC bonuses.
// Re-evaluate from the locked sheet after equipment or form changes.
export function syncMageArmor(b:Battle,hero:Character,events:Trace){
  if(b.rules.edition!=="2014")return;
  const armor=b.frame.conditions.find(c=>c.id==="mage_armor"&&c.source===hero.id&&c.duration>0);
  if(!armor)return;
  if(b.wild){
    armor.mageArmorAC=13+getAbilityMod(MONSTER_REGISTRY[b.wild.form].abilityScores.dex);
    return;
  }
  const sheet=resolveCharacter(hero).hero,ac=calculateACWithBreakdown(sheet,"2014");
  if(ac.armorType){
    b.frame.conditions=b.frame.conditions.filter(c=>c!==armor);
    events.push({kind:"effect",message:"Mage Armor ends · armor equipped"});
    return;
  }
  armor.mageArmorAC=13+getAbilityMod(sheet.dex)+ac.shieldBonus+ac.shieldMagicBonus+ac.otherBonuses;
}
