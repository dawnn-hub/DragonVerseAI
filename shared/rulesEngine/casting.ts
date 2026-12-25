import {consumeSpellSlot,findLowestAvailableSlot,getSpellSlots} from "../spellcasting";
import {PREPARED_SPELLS_BY_CLASS} from "../npcCompanions";
import type {Character,ClassFeatures} from "../schema";
import {classLevels,type LevelSource} from "./classLevels";
import type {Rules} from "./resolution";

// This symbol survives sheet projection but never enters the character JSON.
const catalog=Symbol("spell class lookup");
type Sheet=LevelSource&Pick<Character,"spells">&Partial<Pick<Character,"subclass">>&{
  [catalog]?:{spell:string;classes:string[]}
};
export function attachSpellClasses(hero:Sheet,spell:string,classes:string[]){
  if(classes.length)hero[catalog]={spell:key(spell),classes:classes.map(key)};
}
type Edition=Rules["edition"];
type Slots=Record<number,number>;
type Book={cantripsKnown?:unknown[];known?:unknown[];prepared?:unknown[];slotsMax?:Record<string,number>;
  slotsUsed?:Record<string,number>;pactUsed?:number;pactClassLevel?:number;bonusSlots?:Slots};
const key=(x:unknown)=>String(x??"").trim().toLowerCase().replace(/[-_ ]+/g," ");
// The Inn aiming dialog selects its own center and any creature choices.
const groundSpells=new Set(["slow","ice storm","flame strike","shatter","fireball","fog cloud","darkness","wall of force","conjure animals","entangle","web","hunger of hadar","spike growth","call lightning","moonbeam","cloud of daggers","create bonfire","flaming sphere"]);
export const innGroundAim=(name:string)=>groundSpells.has(key(name));
const full=new Set(["wizard","cleric","bard","sorcerer","druid"]);
const fullSlots=(level:number):Slots=>level>0?{...getSpellSlots("wizard",level)}:{};

// Only classes that have gained Spellcasting contribute. With one such class
// use its individual table even when another class grants Pact Magic.
export function classSpellSlots(hero:Sheet,edition:Edition="2014"){
  const levels=classLevels(hero),primary=key(hero.class);
  const subs=(hero.classFeatures as ClassFeatures|null)?.subclasses;
  const byClass:Record<string,Slots>={};
  let casterLevel=0;
  for(const [cls,n] of Object.entries(levels)){
    const sub=key(subs?.[cls]??(cls===primary?hero.subclass:""));
    if(full.has(cls)){
      byClass[cls]=fullSlots(n);
      casterLevel+=n;
    }else if(cls==="artificer"||(["paladin","ranger"].includes(cls)&&(edition==="2024"||n>=2))){
      byClass[cls]=fullSlots(Math.ceil(n/2));
      casterLevel+=cls==="artificer"||edition==="2024"?Math.ceil(n/2):Math.floor(n/2);
    }else if(n>=3&&((cls==="fighter"&&sub==="eldritch knight")||(cls==="rogue"&&sub==="arcane trickster"))){
      byClass[cls]=fullSlots(Math.ceil(n/3));
      casterLevel+=Math.floor(n/3);
    }
  }
  const tables=Object.values(byClass);
  const standard=tables.length===1?{...tables[0]}:fullSlots(casterLevel);
  const pact:Slots=levels.warlock?getSpellSlots("warlock",levels.warlock):{};
  if(levels.warlock)byClass.warlock=pact;
  const pactTier=Number(Object.keys(pact)[0]??0);
  return {standard,pact,pactTier,byClass,levels,multi:Object.keys(levels).length>1};
}

// Many older books store names only. Prefer the matching spell list for
// common Inn spells before falling back to untagged subclass grants.
const arcane=["wizard","sorcerer","fighter","rogue"];
const listHints:Record<string,string[]>={
  darkness:[...arcane,"warlock"],"fog cloud":[...arcane,"druid","ranger"],
  "hellish rebuke":["warlock"],
  entangle:["druid"],web:["artificer","sorcerer","wizard"],
  disintegrate:["wizard","sorcerer"],"see invisibility":["artificer","bard","sorcerer","wizard"],
  "wall of force":["wizard"],"conjure animals":["druid","ranger"],
  "hunger of hadar":["warlock"],"spike growth":["druid","ranger"],
  "witch bolt":[...arcane,"warlock"],"spirit guardians":["cleric"],"call lightning":["druid"],
  "hold monster":["bard","sorcerer","warlock","wizard"],
  "dispel magic":["artificer","bard","cleric","druid","paladin","sorcerer","warlock","wizard"],
  moonbeam:["druid"],"flaming sphere":["druid","wizard"],"cloud of daggers":["bard","warlock","wizard","sorcerer"],
  "create bonfire":["artificer","druid","sorcerer","warlock","wizard"],counterspell:["warlock","wizard","sorcerer"],
  "magic missile":arcane,shield:arcane,fireball:arcane,"scorching ray":arcane,
  "fire bolt":[...arcane,"artificer"],"ray of frost":[...arcane,"artificer"],
  "misty step":[...arcane,"warlock"],"eldritch blast":["warlock"],hex:["warlock"],
  "hunter's mark":["ranger"],"hunters mark":["ranger"],"sacred flame":["cleric"],
  "healing word":["bard","cleric","druid"],"cure wounds":["cleric","druid","bard","ranger","paladin","artificer"],
  revivify:["cleric","paladin"],"raise dead":["bard","cleric","paladin"],
  "guardian of faith":["cleric"],
  "spiritual weapon":["cleric"],"beacon of hope":["cleric"],"death ward":["cleric","paladin"],
  "protection from poison":["artificer","cleric","druid","paladin","ranger"],
  "freedom of movement":["artificer","bard","cleric","druid","ranger"],
  darkvision:["artificer","druid","ranger","sorcerer","wizard"],
  "false life":["artificer","wizard","sorcerer"],heroism:["bard","paladin"],
  bless:["cleric","paladin"],"shield of faith":["cleric","paladin"],"guiding bolt":["cleric"]
};

for(const [cls,levels] of Object.entries(PREPARED_SPELLS_BY_CLASS)){
  for(const list of Object.values(levels))for(const name of [...list.cantrips,...list.spells]){
    const hints=listHints[key(name)]??=[];
    if(!hints.includes(cls))hints.push(cls);
  }
}

// Individual spell access never comes from the combined slot table. A tagged
// source is authoritative. For legacy name-only lists prefer the primary
// class if eligible, followed by the other casting classes on the sheet.
export function spellSource(hero:Sheet,name:string,baseLevel:number,edition:Edition="2014"){
  const {multi,byClass}=classSpellSlots(hero,edition);
  const primary=key(hero.class);
  if(!multi)return primary;
  const book=(hero.spells??{}) as Book;
  const entries=[...book.prepared??[],...book.known??[],...book.cantripsKnown??[]];
  const entry=entries.find(x=>x&&typeof x==="object"&&key((x as {name?:string}).name)===key(name)) as
    {sourceClass?:string;className?:string;class?:string}|undefined;
  const source=key(entry?.sourceClass??entry?.className??entry?.class);
  const candidates=source?[source]:[primary,...Object.keys(byClass)];
  const data=hero[catalog];
  const classes=data?.spell===key(name)?data.classes:undefined;
  const preferred=classes??(edition==="2014"&&["resistance","guidance"].includes(key(name))?["cleric","druid","artificer"]:
    edition==="2014"&&key(name)==="greater restoration"?["artificer","bard","cleric","druid"]:
    edition==="2014"&&key(name)==="lesser restoration"?["artificer","bard","cleric","druid","paladin","ranger"]:
    edition==="2014"&&key(name)==="spare the dying"?["cleric","artificer"]:
    edition==="2014"&&key(name)==="armor of agathys"?["warlock"]:
    edition==="2014"&&["chill touch","mirror image"].includes(key(name))?[...arcane,"warlock"]:
    Object.hasOwn(listHints,key(name))?listHints[key(name)]:[]);
  const matching=candidates.filter(cls=>Object.hasOwn(byClass,cls)&&
    (preferred.includes(cls)||(["fighter","rogue"].includes(cls)&&preferred.includes("wizard"))));
  const eligible=source?candidates:classes||matching.length?matching:candidates;
  return eligible.find(cls=>Object.hasOwn(byClass,cls)&&
    Math.max(...Object.keys(byClass[cls]).map(Number))>=baseLevel);
}

const freedomClasses=new Set(["artificer","bard","cleric","druid","ranger"]);
export function freedomSource(hero:Character){
  const {byClass}=classSpellSlots(hero,"2014");
  const source=spellSource(hero,"Freedom of Movement",4,"2014");
  if(!source||!Object.keys(byClass[source]??{}).some(tier=>Number(tier)>=4))return;
  if(freedomClasses.has(source))return source;
  const oath=(hero.classFeatures as ClassFeatures|null)?.subclasses?.paladin??
    (key(hero.class)==="paladin"?hero.subclass:undefined);
  if(source==="paladin"&&/(?:^|[-_ ])devotion$/i.test(oath??""))return source;
}

const darkvisionClasses=new Set(["artificer","druid","ranger","rogue","fighter","sorcerer","wizard"]);
export function darkvisionSource(hero:Character){
  const {byClass,levels}=classSpellSlots(hero,"2014");
  const source=spellSource(hero,"Darkvision",2,"2014");
  if(!source||!Object.keys(byClass[source]??{}).some(tier=>Number(tier)>=2))return;
  if(darkvisionClasses.has(source))return source;
  // A known copy in a bard's book can come from Magical Secrets.
  if(source==="bard"){
    const subclass=(hero.classFeatures as ClassFeatures|null)?.subclasses?.bard??(key(hero.class)==="bard"?hero.subclass:undefined);
    if(levels.bard>=10||levels.bard>=6&&/(?:^|[-_ ])lore$/i.test(subclass??""))return source;
  }
}

// Pact slots move together when Warlock level increases. Rebase only the
// recorded Pact portion of a shared tier, leaving expended Spellcasting
// slots in place. A read-only projection must never mutate the saved book.
function currentBook(saved:Book,tables:ReturnType<typeof classSpellSlots>):Book{
  const {pact,pactTier,levels,multi}=tables;
  if(!pactTier)return saved;
  const level=levels.warlock,prior=saved.pactClassLevel;
  const book={...saved,pactClassLevel:level};
  if(!prior||!Number.isSafeInteger(prior)||prior<1||prior>=level)return book;
  const previous=getSpellSlots("warlock",prior);
  const oldTier=Number(Object.keys(previous)[0]);
  // Only replace a cached standard Pact table. Preserve custom maxima.
  if(!multi&&saved.slotsMax&&Object.keys(saved.slotsMax).length){
    if(Object.keys(saved.slotsMax).length!==1||saved.slotsMax[oldTier]!==previous[oldTier])return book;
    book.slotsMax={...pact};
  }
  if(oldTier===pactTier)return book;
  const used={...saved.slotsUsed};
  const recorded=multi?saved.pactUsed??0:used[oldTier]??0;
  const moved=Number.isSafeInteger(recorded)?Math.max(0,Math.min(recorded,previous[oldTier],used[oldTier]??0)):0;
  if(moved){
    used[oldTier]-=moved;
    if(!used[oldTier])delete used[oldTier];
    used[pactTier]=(used[pactTier]??0)+moved;
    book.slotsUsed=used;
  }
  book.pactUsed=moved;
  return book;
}

export function spellBudget(hero:Sheet,edition:Edition="2014"){
  const tables=classSpellSlots(hero,edition);
  const book=currentBook((hero.spells??{}) as Book,tables);
  const {multi,standard,pact,pactTier,levels}=tables;
  const max:Slots={...standard};
  if(pactTier)max[pactTier]=(max[pactTier]??0)+pact[pactTier];
  // A single-class custom book can narrow or extend its own class table.
  // Legacy multiclass maxima often encode the primary class at total level.
  const custom=!multi&&book.slotsMax&&Object.keys(book.slotsMax).length;
  if(custom){
    for(const k of Object.keys(max))delete max[Number(k)];
    Object.assign(max,book.slotsMax);
  }else if(levels.sorcerer){
    for(const [k,count] of Object.entries(book.bonusSlots??{})){
      const tier=Number(k);
      if(tier>=1&&tier<=5&&Number.isInteger(tier)&&Number.isSafeInteger(count)&&count>0)
        max[tier]=(max[tier]??0)+count;
    }
  }
  const used=book.slotsUsed??{};
  const pactSpent:Slots={};
  if(pactTier){
    const total=used[pactTier]??0;
    // Legacy mixed books lack provenance. Only credit pact usage that
    // could not have come from the shared pool, avoiding free short rests.
    const proven=Math.max(0,total-((max[pactTier]??0)-pact[pactTier]));
    const marked=Number.isSafeInteger(book.pactUsed)?book.pactUsed!:0;
    pactSpent[pactTier]=Math.min(total,pact[pactTier],Math.max(0,marked,proven));
  }
  const ready=book.prepared?.length?book.prepared:book.known??[];
  const shield=ready.some(entry=>{
    const name=typeof entry==="string"?entry:(entry as {name?:string})?.name;
    return key(name)==="shield";
  })&&!!spellSource(hero,"shield",1,edition);
  return {book,max,used,pact,pactSpent,shieldTier:shield?findLowestAvailableSlot(used,max,1):null};
}

// Slot commands select a tier. Prefer the expiring short-rest supply at an
// overlapping tier and persist its exact contribution across reloads.
export function consumeBudget(hero:Sheet,tier:number,edition:Edition="2014"){
  const {book,max,used,pact,pactSpent}=spellBudget(hero,edition);
  const spent=used[tier]??0;
  if(!Number.isInteger(tier)||tier<1||tier>9||!Number.isSafeInteger(spent)||spent<0||spent>=(max[tier]??0))
    throw new RangeError("Invalid or exhausted spell slot");
  const pactUsed=pactSpent[tier]??0;
  return {...book,slotsMax:max,slotsUsed:consumeSpellSlot(used,tier),
    ...(pact[tier]?{pactUsed:Math.min(pact[tier],pactUsed+1)}:{})};
}

export type CastHistory={bonusSpell:boolean;slotSpell:boolean};
export function nextCast(edition:Rules["edition"],prior:CastHistory|undefined,bonus:boolean,tier:number):CastHistory|null {
  if(!Number.isInteger(tier)||tier<0||tier>9||bonus&&prior?.bonusSpell)return null;
  const slot=tier>0;
  if(edition==="2014" && ((prior?.bonusSpell&&slot)||(prior?.slotSpell&&bonus))) return null;
  if(edition==="2024" && prior?.slotSpell&&slot) return null;
  return {bonusSpell:bonus||!!prior?.bonusSpell,slotSpell:slot||!!prior?.slotSpell};
}

// Projectile spells take an exact list. Hold Person uses a separate optional list.
export function projectileCount(spell:string,tier:number,level:number){
  switch(spell.trim().toLowerCase().replace(/[-_ ]+/g," ")){
    case "magic missile":return tier+2;
    case "scorching ray":return tier+1;
    case "eldritch blast":return 1+Number(level>=5)+Number(level>=11)+Number(level>=17);
    default:return 0;
  }
}
