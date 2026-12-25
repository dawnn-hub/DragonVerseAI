import type {Character,ClassFeatures} from "../schema";
import {getSubclassById} from "../leveling";
import {classLevels} from "./classLevels";
import {classSpellSlots,spellBudget,spellSource} from "./casting";
import type {Rules} from "./resolution";

type Edition=Rules["edition"];
const key=(name:string)=>name.trim().toLowerCase().replace(/[-_ ]+/g," ");

// Only spells with implemented Inn actions. The thresholds refer to cleric
// levels, never total character level or the combined multiclass slot table.
const domain=[
  {name:"Bless",at:1},
  {name:"Cure Wounds",at:1},
  {name:"Lesser Restoration",at:3},
  {name:"Spiritual Weapon",at:3,picker:true},
  {name:"Beacon of Hope",at:5,picker:true},
  {name:"Revivify",at:5,picker:true},
  {name:"Death Ward",at:7,picker:true},
  {name:"Guardian of Faith",at:7,picker:true},
  {name:"Mass Cure Wounds",at:9},
  {name:"Raise Dead",at:9,picker:true}
];

export function lifeClericLevel(hero:Character,edition:Edition){
  if(edition!=="2014")return 0;
  const id=(hero.classFeatures as ClassFeatures|null)?.subclasses?.cleric??
    (key(hero.class)==="cleric"?hero.subclass:null);
  if(typeof id!=="string"||getSubclassById("cleric",id)?.id!=="life")return 0;
  return classLevels(hero).cleric??0;
}

export function lifeSpellSource(hero:Character,name:string,edition:Edition){
  const spell=domain.find(s=>key(s.name)===key(name));
  return spell&&lifeClericLevel(hero,edition)>=spell.at?"cleric":undefined;
}

export function raiseDeadSource(hero:Character,edition:Edition){
  if(edition!=="2014")return;
  const grant=lifeSpellSource(hero,"Raise Dead",edition);
  if(grant)return grant;
  const {book}=spellBudget(hero,edition);
  const ready=book.prepared?.length?book.prepared:book.known;
  const listed=ready?.some(entry=>{
    const name=typeof entry==="string"?entry:(entry as {name?:string})?.name;
    return typeof name==="string"&&key(name)==="raise dead";
  });
  if(!listed)return;
  const source=spellSource(hero,"Raise Dead",5,edition);
  if(source&&["bard","cleric","paladin"].includes(source)&&
    (classSpellSlots(hero,edition).byClass[source]?.[5]??0)>0)return source;
}

// Return a new list for the Inn spell panel and Ready. Never insert the
// automatic spells into a book used by slot spending or daily preparation.
export function withLifeSpells(hero:Character,names:readonly string[],edition:Edition){
  // Inn feature pickers handle target selection and tier choice. These
  // spells have no general spell-panel action or single-target Ready mode.
  if(edition==="2014")names=names.filter(name=>typeof name!=="string"||
    !domain.some(spell=>spell.picker&&key(spell.name)===key(name)));
  const level=lifeClericLevel(hero,edition);
  if(!level)return [...names];
  const visible=new Map<string,string>();
  for(const name of names)if(typeof name==="string")visible.set(key(name),name);
  for(const spell of domain)if(level>=spell.at&&!spell.picker)visible.set(key(spell.name),spell.name);
  return [...visible.values()];
}
