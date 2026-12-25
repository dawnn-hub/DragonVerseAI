import type {Character,ClassFeatures} from "@shared/schema";
import type {Battle,FeatureOption} from "@shared/rulesEngine/battle";
import type {createResolver} from "@shared/rulesEngine/resolution";
import {classLevels} from "@shared/rulesEngine/character";
import {spellBudget,consumeBudget} from "@shared/rulesEngine/casting";

import {castSpell,metamagic,hasInvocation,hasMetamagic} from "./battleSpells";
import {hexDistance} from "@shared/combatAI";
import {observer,sees} from "./battleVision";

type Resources=NonNullable<Battle["resources"]>;
const price=[0,2,3,5,6,7];
const arcanum=["Circle of Death","Finger of Death","Power Word Stun","Power Word Kill"];
const tome=["Fire Bolt","Ray of Frost","Sacred Flame","Poison Spray","Chill Touch","Vicious Mockery","Acid Splash","Eldritch Blast"];
const key=(s:unknown)=>typeof s==="string"?s.trim().toLowerCase().replace(/[-_ ]+/g," "):"";
const grant=(tier:number)=>"arcane:slot:"+tier;
const spent="arcane:spent",recovery="arcane:recovery";

// Called under the same character lock as the rest journal. Check the whole
// request before changing any slots, including repeated selections of one tier.
export function arcaneRest(hero:Character,resources:Resources,long:boolean,tiers:number[]=[],edition:Battle["rules"]["edition"]="2014"){
  const {wizard=0,sorcerer=0,warlock=0}=classLevels(hero);
  const charges={...resources.features};
  const {book,max,used,pactSpent}=spellBudget(hero,edition);
  const slotsMax={...max},slotsUsed={...used};
  if(tiers.length){
    if(long||!wizard||charges[recovery])throw new RangeError("Arcane Recovery unavailable");
    let budget=Math.ceil(wizard/2);
    for(const tier of tiers){
      const maxAtTier=slotsMax[tier],spentAtTier=slotsUsed[tier];
      if(!Number.isInteger(tier)||tier<1||tier>5||tier>budget||!maxAtTier||!(spentAtTier>(pactSpent[tier]??0))||
        edition==="2014"&&(!Number.isSafeInteger(maxAtTier)||!Number.isSafeInteger(spentAtTier)||spentAtTier>maxAtTier))
        throw new RangeError("Choose spent slots within the Arcane Recovery limit");
      budget-=tier;
      slotsUsed[tier]--;
    }
    charges[recovery]=1;
  }
  if(long){
    // Flexible Casting writes the same temporary grant to the spellbook
    // and resource journal. A restored character can have only one copy.
    // Never infer a grant just because a custom maximum exceeds the table.
    // Derived multiclass maxima include only book-recorded grants. A
    // journal-only debit there would remove a normal class slot.
    const custom=sorcerer===hero.level&&book.slotsMax&&Object.keys(book.slotsMax).length;
    for(let i=1;i<=5;i++){
      const bonus=book.bonusSlots?.[i]??0;
      const created=edition!=="2014"?charges[grant(i)]??0:
        sorcerer<2?0:custom?charges[grant(i)]??bonus:bonus;
      if(!Number.isSafeInteger(created)||created<=0)continue;
      slotsMax[i]=Math.max(0,(slotsMax[i]??0)-created);
      if(!slotsMax[i])delete slotsMax[i];
    }
    for(const k of Object.keys(charges))if(k.startsWith("arcane:"))delete charges[k];
  }else if(sorcerer>=20&&charges[spent])charges[spent]=Math.max(0,charges[spent]-4);
  resources.features=charges;
  for(const [tier,count] of Object.entries(pactSpent)){
    if(!count)continue;
    slotsUsed[tier]-=count;
    if(!slotsUsed[tier])delete slotsUsed[tier];
  }
  if(long||tiers.length||warlock){
    // Even a single-class sheet can hold extra, non-Pact slots. Only the
    // Pact portion deducted above refreshes on a 2014 short rest.
    const clearAll=long||edition==="2024"&&warlock===hero.level;
    const restored={...book,slotsMax,slotsUsed:clearAll?{}:slotsUsed};
    delete restored.pactUsed;
    if(long&&sorcerer>=2)delete restored.bonusSlots;
    hero.spells=restored;
  }
}

type Option=FeatureOption&{spell?:string;tier?:number;target?:string;keepTemp?:boolean};
function pendingMark(hero:Character,b:Battle){
  const spell=b.frame.focus?.spellName;
  if(spell!=="hunter's mark"&&spell!=="hex")return;
  if(!(spell==="hunter's mark"&&b.rules.edition==="2024")&&!b.effects?.markRecast)return;
  const id=spell==="hex"?"hex":"hunters_mark";
  for(const enemy of b.frame.enemies){
    const mark=enemy.conditions.find(s=>s.id===id&&s.source===hero.id&&s.duration!==0);
    if(mark&&!enemy.currentHp)return {enemy,mark};
  }
}
function available(hero:Character,b:Battle):Option[]{
  const {sorcerer=0,warlock=0}=classLevels(hero);
  const sheet=(hero.classFeatures??{}) as ClassFeatures;
  const choices=sheet.selectedOptions??{},charges=b.resources?.features??{};
  const {max,used,book}=spellBudget(hero,b.rules.edition);
  const out:Option[]=[];
  const pending=pendingMark(hero,b);
  if(pending)b.frame.enemies.forEach((foe,i)=>{
    if(foe.currentHp<=0||hexDistance(b.position,foe.position)>18||!sees(b,observer(b),foe))return;
    const name=b.monsters.find(m=>m.id===foe.id)?.name??foe.id;
    out.push({id:"arcane:transfer:"+i,cost:"Bonus",label:"Move "+pending.mark.name+" → "+name+" #"+(i+1)});
  });
  if(b.rules.edition!=="2014")return out;
  if(sorcerer>=2){
    const points=sorcerer-(charges[spent]??0);
    for(let i=1;i<=9;i++){
      if(price[i]&&price[i]<=points)out.push({id:"arcane:create:"+i,cost:"Bonus",
        label:"Create slot "+i+" · "+price[i]+" of "+points+" SP"});
      if((max[i]??0)>(used[i]??0)&&points<sorcerer)out.push({id:"arcane:convert:"+i,cost:"Bonus",
        label:"Spend slot "+i+" · +"+Math.min(i,sorcerer-points)+" SP ("+points+"/"+sorcerer+")"});
    }
    if(sorcerer>=3)metamagic.forEach(({name,cost},i)=>{
      if(!hasMetamagic(hero,name))return;
      const armed=b.effects?.["arcane:metamagic"]===i+1;
      out.push({id:"arcane:meta:"+(i+1),cost:"Free",label:(armed?"Cancel ":"Next cast · ")+name+" · "+cost+" SP",
        reason:!armed&&points<cost?"Insufficient sorcery points":undefined});
    });
  }
  // Beast Spells applies to Druid spells, not Warlock grants.
  if(b.wild)return out;
  const castCost=b.effects?.["arcane:metamagic"]===1?"Bonus":"Action";
  if(warlock>=2&&hasInvocation(hero,"Armor of Shadows")){
    out.push({id:"arcane:armor",label:"Armor of Shadows · Mage Armor",cost:castCost,spell:"Mage Armor",tier:1,target:"player"});
  }
  if(warlock>=2&&hasInvocation(hero,"Fiendish Vigor")){
    const label="Fiendish Vigor · False Life";
    const cast={cost:castCost,spell:"False Life",tier:1,target:"player"} as const;
    out.push({id:"arcane:vigor",label:label+(b.frame.temp?" · replace temporary HP":""),...cast});
    if(b.frame.temp)out.push({id:"arcane:vigor:keep",label:label+" · keep current temporary HP",...cast,keepTemp:true});
  }
  function targeted(prefix:string,index:number,spell:string,tier:number){
    for(const [i,foe] of b.frame.enemies.entries()){
      if(foe.currentHp<=0)continue;
      const name=b.monsters.find(m=>m.id===foe.id)?.name??foe.id;
      out.push({id:"arcane:"+prefix+":"+index+":"+i,cost:castCost,label:spell+" → "+name+" #"+(i+1),
        spell,tier,target:foe.id});
    }
  }
  if(warlock>=3&&["tome","pact of the tome"].includes(key(sheet.pactBoon))){
    const picks=new Set([choices.tome1,choices.tome2,choices.tome3].map(key));
    tome.forEach((spell,i)=>{if(picks.has(key(spell)))targeted("tome",i,spell,0)});
  }
  arcanum.forEach((spell,i)=>{
    const tier=i+6;
    if(warlock<11+2*i||charges["arcane:arcanum:"+tier])return;
    const pick=choices["mysticArcanum"+tier];
    if(pick?key(pick)===key(spell):book.known?.some(s=>key(s)===key(spell)))targeted("arcanum",tier,spell,tier);
  });
  return out;
}

export function arcaneOptions(hero:Character,b:Battle):FeatureOption[]{
  return available(hero,b).map(({id,cost,label,reason})=>({id,cost,label,reason}));
}
export function arcaneFeature(hero:Character,b:Battle,id:string,r:ReturnType<typeof createResolver>){
  const option=available(hero,b).find(o=>o.id===id);
  if(!option||option.reason||option.cost==="Bonus"&&b.frame.bonus)throw new RangeError("Arcane feature unavailable");
  const [,action,index]=id.split(":"),tier=Number(index);
  const resources=b.resources??{wind:false,lay:0,rages:0};
  const charges={...resources.features};
  if(action==="transfer"){
    const pending=pendingMark(hero,b);
    if(!pending)throw new RangeError("No mark to move");
    // Moving an existing effect is not casting again. Preserve its remaining
    // duration and caster, including when the caster is currently silenced.
    pending.enemy.conditions=pending.enemy.conditions.filter(s=>s!==pending.mark);
    b.frame.enemies[tier].conditions.push(pending.mark);
    if(b.effects)delete b.effects.markRecast;
  }else if(action==="meta"){
    const effects=b.effects??={};
    if(effects["arcane:metamagic"]===tier)delete effects["arcane:metamagic"];
    else effects["arcane:metamagic"]=tier;
  }else if(action==="create"||action==="convert"){
    const {book,max}=spellBudget(hero,b.rules.edition);
    if(action==="create"){
      charges[spent]=(charges[spent]??0)+price[tier];
      charges[grant(tier)]=(charges[grant(tier)]??0)+1;
      hero.spells={...book,slotsMax:{...max,[tier]:(max[tier]??0)+1},
        bonusSlots:{...book.bonusSlots,[tier]:(book.bonusSlots?.[tier]??0)+1}};
    }else{
      charges[spent]=Math.max(0,charges[spent]-tier);
      hero.spells=consumeBudget(hero,tier,b.rules.edition);
    }
    resources.features=charges;
    b.resources=resources;
  }else if(option.spell&&option.target){
    // The server re-derives the spell and target from the current options.
    castSpell(b,hero,{kind:"cast",spell:option.spell,target:option.target,tier:option.tier!,
      ...(option.keepTemp?{keepTemp:true}:{})},r,"warlock");
    if(action==="arcanum"){
      const saved=b.resources??resources;
      saved.features={...saved.features,["arcane:arcanum:"+tier]:1};
      b.resources=saved;
    }
  }else throw new RangeError("Unknown arcane feature");
  r.events.push({kind:"effect",message:option.label});
}
