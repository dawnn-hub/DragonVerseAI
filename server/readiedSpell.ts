import {withLifeSpells} from "@shared/rulesEngine/lifeSpells";
import {mountActor,mountId} from "./mounted";
import {dead} from "./firstAid";
import {hexDistance,type CombatPosition as Hex} from "@shared/combatAI";
import {MONSTER_REGISTRY} from "@shared/innMonsters";
import {charmedBy,type Battle} from "@shared/rulesEngine/battle";
import {spellBudget} from "@shared/rulesEngine/casting";
import {createResolver} from "@shared/rulesEngine/resolution";
import type {Character} from "@shared/schema";
import {getSpellEffect} from "@shared/spellcasting";
import {castSpell} from "./battleSpells";
import {observer,sees} from "./battleVision";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {coverBetween} from "@shared/rulesEngine/cover";
import {playerCanReact,playerCanReady,reactionWeapon} from "./opportunity";

type Engine=ReturnType<typeof createResolver>;
const available=(b:Battle)=>b.rules.edition==="2014"&&b.phase==="player"&&
  playerCanReady(b)&&!b.frame.action&&!b.slots&&!b.ready&&!b.wild&&!b.effects?.["arcane:metamagic"];

export function readyOptions(hero:Character,b:Battle){
  if(!available(b))return [];
  const options=spellOptions(hero,b);
  // A controlled mount moves with the rider, so it cannot independently
  // enter reach. Solo riders may instead trigger on its actual loss of HP.
  if(mountActor(b)&&!b.frame.party.some(a=>!dead(b,a.id)))
    return options.map(o=>o.spell==="cure wounds"?{...o,hitOnly:true}:o);
  return options;
}

function spellOptions(hero:Character,b:Battle,mover?:string){
  const options:{spell:string;tier:number;range:number}[]=[];
  const {book,max,used}=spellBudget(hero,"2014");
  const names=new Set<string>();
  for(const entry of [...book.prepared??[],...book.known??[],...book.cantripsKnown??[]]){
    const name=typeof entry==="string"?entry:(entry as {name?:string})?.name;
    if(typeof name==="string")names.add(name.trim().toLowerCase().replace(/[-_ ]+/g," "));
  }
  const slots=Object.keys(max).map(Number).filter(t=>t>=1&&t<=9&&max[t]>(used[t]??0));
  const r=createResolver(()=>{throw new Error("Preview must not roll dice");});
  for(const entry of withLifeSpells(hero,[...names],b.rules.edition)){
    const spell=entry.toLowerCase();
    const effect=getSpellEffect(spell);
    if(!effect)continue;
    const tiers=effect.level?slots.filter(t=>t>=effect.level):[0];
    if(!tiers.length)continue;
    // Validate once per spell, using the same path as the actual cast.
    try{
      if(mover){
        warSpell(hero,b,mover,spell,tiers[0],r,()=>{
          for(const tier of tiers)options.push({spell,tier,range:0});
        });
      }else castSpell(b,hero,{kind:"cast",spell,tier:tiers[0],target:""},r,undefined,undefined,{
        phase:"prepare",range:5,preview:range=>{
          for(const tier of tiers)options.push({spell,tier,range});
        }
      });
    }catch(e){if(!(e instanceof RangeError))throw e;}
  }
  return options;
}

function warTarget(hero:Character,b:Battle){
  const p=b.opportunity;
  if(!p||p.readied||b.phase!=="reaction"||b.rules.edition!=="2014"||b.wild||
    !playerCanReact(b)||!resolveCharacter(hero).feats.has("war caster"))return;
  const a=b.frame.enemies.find(x=>x.id===p.mover),reach=reactionWeapon(b,hero).reach;
  if(a?.currentHp&&!charmedBy(b,b.frame,a.id)&&p.path[0]&&hexDistance(a.position,b.position)*5<=reach&&
    hexDistance(p.path[0],b.position)*5>reach&&coverBetween(b,b.position,a.position)!=="total"&&
    sees(b,observer(b),a))return a.id;
}

export function warOptions(hero:Character,b:Battle){
  const target=warTarget(hero,b);
  if(target)return spellOptions(hero,b,target).map(({spell,tier})=>({spell,tier}));
}

function warSpell(hero:Character,b:Battle,target:string,spell:string,tier:number,r:Engine,preview?:()=>void){
  const targets=spell==="hold person"||spell==="hold monster"?[target]:undefined;
  castSpell(b,hero,{kind:"cast",spell,tier,target,targets},r,undefined,undefined,{phase:"warCaster",preview});
}

export function warCaster(hero:Character,b:Battle,spell:string|undefined,tier:number|undefined,r:Engine){
  const target=warTarget(hero,b);
  if(!target||!spell||tier===undefined||!b.opportunity?.spells?.some(s=>s.spell===spell&&s.tier===tier))
    throw new RangeError("War Caster spell unavailable");
  warSpell(hero,b,target,spell,tier,r);
}

export function readySpell(hero:Character,b:Battle,spell:string,tier:number,range:number,r:Engine,
  trigger?:Extract<import("@shared/rulesEngine/battle").Command,{kind:"readySpell"}>["trigger"]){
  if(trigger!=="allyHit"&&/^cure[-_ ]+wounds$/i.test(spell.trim())&&
    !b.frame.party.some(a=>!dead(b,a.id))&&mountActor(b))throw new RangeError("Ready healing for a mount after an attack");
  if(!available(b))throw new RangeError("Cannot ready a spell right now");
  castSpell(b,hero,{kind:"cast",spell,tier,target:""},r,undefined,undefined,{phase:"prepare",range});
}

export function canRelease(b:Battle,targetId:string){
  const ready=b.ready;
  if(!ready?.spell||!ready.source||ready.tier===undefined||b.rules.edition!=="2014"||
    b.frame.focus?.spellName!=="Readied spell"||b.frame.focus.spellLevel!==ready.tier||!playerCanReact(b))return false;
  if(targetId===mountId){
    // A hit can leave a venom victim alive at zero HP. Allow that
    // release without offering a new HP-loss trigger for a downed mount.
    const mount=mountActor(b,true);
    return !!mount&&ready.spell==="cure wounds"&&ready.trigger==="allyHit"&&
      mount.currentHp<b.mount!.maxHp&&hexDistance(b.position,mount.position)*5<=ready.reach&&
      coverBetween(b,b.position,mount.position)!=="total"&&sees(b,observer(b),mount);
  }
  const info=b.initiative.combatants.find(a=>a.id===targetId);
  if(!info||dead(b,targetId))return false;
  if(ready.spell==="cure wounds"){
    const ally=b.frame.party.find(a=>a.id===targetId);
    return !!ally&&ally.currentHp<info.maxHp&&hexDistance(b.position,ally.position)*5<=ready.reach&&
      coverBetween(b,b.position,ally.position)!=="total"&&sees(b,observer(b),ally);
  }
  const foe=b.frame.enemies.find(a=>a.id===targetId);
  const m=b.monsters.find(a=>a.id===targetId);
  if(!foe?.currentHp||!m||!MONSTER_REGISTRY[m.template]||charmedBy(b,b.frame,foe.id)||
    coverBetween(b,b.position,foe.position)==="total")return false;
  if(ready.spell==="hold monster"&&MONSTER_REGISTRY[m.template].type==="undead")return false;
  if(ready.spell==="hold person"&&MONSTER_REGISTRY[m.template].type!=="humanoid")return false;
  return hexDistance(b.position,foe.position)*5<=ready.reach&&sees(b,observer(b),foe);
}

export function releaseSpell(hero:Character,b:Battle,targetId:string,r:Engine){
  const {spell,tier}=b.ready??{};
  if(!spell||tier===undefined||!canRelease(b,targetId))throw new RangeError("Spell release unavailable");
  castSpell(b,hero,{kind:"cast",spell,tier,target:targetId,targets:spell==="hold person"||spell==="hold monster"?[targetId]:undefined},
    r,undefined,undefined,{phase:"release"});
  b.reacted=true;
}

// For an entry pause, keep the exact unwalked path and original attack
// target. A response must never restart the ally's turn or buy new movement.
// The original command without a trigger retains automatic healing.
export function healOnEntry(hero:Character,b:Battle,allyId:string,prior:Hex,r:Engine,remaining?:{path:Hex[];target:string}){
  if(b.ready?.spell!=="cure wounds"||b.ready.trigger==="allyHit"||hexDistance(b.position,prior)*5<=b.ready.reach||
    !canRelease(b,allyId))return false;
  if(!b.ready.trigger){
    releaseSpell(hero,b,allyId,r);
    return false;
  }
  if(b.ready.trigger!=="allyEntry"||!remaining)return false;
  const info=b.initiative.combatants[b.initiative.currentIndex];
  if(info.id!==allyId||info.type!=="companion")return false;
  const ally=b.frame.party.find(a=>a.id===allyId)!;
  b.opportunity={...remaining,readied:true,healing:"allyEntry",mover:allyId,name:info.name,
    weapon:"Cure Wounds · "+ally.currentHp+"/"+info.maxHp+" HP"};
  b.phase="reaction";
  r.events.push({kind:"reaction",message:info.name+" entered reach · release Cure Wounds or pass"});
  return true;
}

export function cancelReadiedSpell(b:Battle){
  if(b.ready?.spell)delete b.ready;
  if(b.frame.focus?.spellName==="Readied spell")delete b.frame.focus;
}
