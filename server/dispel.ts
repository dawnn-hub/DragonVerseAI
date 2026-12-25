import {loseHeroismPool} from "./innHeroism";
import {mountActor,mountId,mountWardEntry} from "./mounted";
import {pruneEnemyFocus} from "./monsterDamage";
import {abjurationCheck} from "./abjurationCheck";
import {cleanupSummons} from "./summons";
import {cleanupZone} from "./spellZones";
import {reveal} from "./opportunity";
import {hexDistance} from "@shared/combatAI";
import {SPELL_TO_BUFF_MAP} from "@shared/data/buffRegistry";
import {getSpellEffect} from "@shared/spellcasting";
import {coverBetween,requirePath} from "@shared/rulesEngine/cover";
import type {createResolver,Status} from "@shared/rulesEngine/resolution";
import type {Battle} from "@shared/rulesEngine/battle";
import type {Character} from "@shared/schema";

type Engine=ReturnType<typeof createResolver>;
const zoneId="active-spell-zone",weaponId="active-spiritual-weapon";
const normalize=(s:string)=>s.toLowerCase().replace(/[-_]/g," ");
function spellLevel(b:Battle,hero:Character,c:Status){
  // Instantaneous spells can leave lasting injuries or conditions. Those
  // consequences (including Power Word Stun) are not ongoing spells.
  // Concentration bookkeeping is not a spell affecting the caster.
  if(c.id==="mage_slow")return;
  if(!c.name||!c.duration||SPELL_TO_BUFF_MAP[normalize(c.name)]!==c.id)return;
  if(c.spellLevel!==undefined)return c.spellLevel;
  // A pre-migration save can still identify a spell cast by this hero.
  if(c.source!==hero.id)return;
  if(b.frame.focus&&SPELL_TO_BUFF_MAP[normalize(b.frame.focus.spellName)]===c.id)
    return b.frame.focus.spellLevel;
  return getSpellEffect(c.name)?.level;
}

function targets(b:Battle,hero:Character){
  const f=b.frame;
  const actors=[{id:"player",position:b.position,conditions:f.conditions},...f.party,...f.enemies];
  // A stable mount still carries its wards. Inspect only the stored
  // spells, never the projected venom, paralysis or unconsciousness.
  const mount=mountActor(b,true);
  if(mount)actors.push({...mount,conditions:mountWardEntry(b)?.conditions??[]});
  const entries=actors.filter(a=>!b.deathSaves?.[a.id]?.dead).map(a=>({
    id:a.id,name:a.id===mountId?b.mount!.name:b.initiative.combatants.find(t=>t.id===a.id)?.name??(a.id==="player"?hero.name:a.id),
    position:a.position,effects:a.conditions.flatMap(condition=>{
      // One Chill Touch can have two expiry boundaries, but it is one
      // ongoing spell. Mockery, Ray of Frost and Shocking Grasp are instant.
      if(condition.duration&&condition.spellLevel!==undefined){
        if(condition.id==="guiding_bolt")return [{condition,tier:condition.spellLevel,name:"Guiding Bolt"}];
        if(condition.id==="chill_touch"||condition.id==="chill_undead"){
          if(condition.id==="chill_undead"&&a.conditions.some(c=>c.id==="chill_touch"&&c.duration&&c.source===condition.source))return [];
          return [{condition,tier:0,name:"Chill Touch"}];
        }
      }
      const tier=spellLevel(b,hero,condition);
      return tier===undefined?[]:[{condition,tier,name:condition.name}];
    })
  }));
  // A sustained conjuration is a spell effect on each individual spirit,
  // even when its condition list is empty. Use the original upcast level.
  const pack=b.summons;
  if(pack&&pack.rounds>0&&f.focus?.spellName.toLowerCase()==="conjure animals"){
    for(const entry of entries)if(pack.ids.includes(entry.id)){
      const name="Conjure Animals";
      entry.effects.push({name,tier:f.focus.spellLevel,condition:{id:"summoned-fey",name,source:hero.id,duration:pack.rounds}});
    }
  }
  for(const g of b.guardians??[]){
    if(g.rounds<=0||g.dealt>=60||!g.cells.length)continue;
    const anchor=g.cells[0];
    // Any reachable part of the Large effect is a legal target.
    const position=g.cells.filter(p=>coverBetween(b,b.position,p)!=="total")
      .sort((a,c)=>hexDistance(b.position,a)-hexDistance(b.position,c))[0]??anchor;
    entries.push({id:g.id,name:"Guardian at "+anchor.q+","+anchor.r,position,
      effects:[{name:"Guardian of Faith",tier:g.tier,condition:{
        id:g.id,name:"Guardian of Faith",source:hero.id,duration:g.rounds}}]});
  }
  const weapon=b.spiritualWeapon;
  if(weapon&&weapon.rounds>0)entries.push({
    id:weaponId,name:"Spectral weapon",position:weapon.position,
    effects:[{name:"Spiritual Weapon",tier:weapon.tier,condition:{
      id:weaponId,name:"Spiritual Weapon",source:hero.id,duration:weapon.rounds}}]
  });
  const z=b.spellZone;
  if(z&&z.name!=="wall of force"&&z.rounds>0&&f.focus?.spellName===z.name)entries.push({
    id:zoneId,name:"Spell area",position:z.center,
    effects:[{tier:z.tier,name:z.name,condition:{id:z.name,name:z.name,source:hero.id,duration:z.rounds}}]
  });
  return entries.filter(t=>t.effects.length);
}

export function dispelTargets(b:Battle,hero:Character){
  if(b.rules.edition!=="2014")return [];
  return targets(b,hero).map(t=>({id:t.id,name:t.name,spells:t.effects.map(e=>e.name+" (level "+e.tier+")")}));
}
export function validateDispel(b:Battle,hero:Character,id:string,limit:number){
  if(b.rules.edition!=="2014")throw new RangeError("Dispel Magic is available in 2014 combat");
  const target=targets(b,hero).find(t=>t.id===id);
  if(!target)throw new RangeError("Choose a target with an ongoing spell");
  if(hexDistance(b.position,target.position)*5>limit)throw new RangeError("Dispel Magic out of range");
  requirePath(b,b.position,target.position);
}

export function dispel(b:Battle,hero:Character,id:string,tier:number,source:string,r:Engine){
  const target=targets(b,hero).find(t=>t.id===id);
  if(!target)return;
  const f=b.frame;
  const actor=id==="player"?f:id===mountId?mountWardEntry(b):[...f.party,...f.enemies].find(a=>a.id===id);
  for(const e of target.effects){
    const dc=10+e.tier;
    if(e.condition.id==="guidance"&&!actor?.conditions.includes(e.condition))continue;
    const success=tier>=e.tier||abjurationCheck(b,hero,r,source,"Dispel Magic · "+e.name+" · DC "+dc,dc);
    r.events.push({kind:"effect",message:target.name+" · "+e.name+(success?" dispelled":" resisted Dispel Magic")});
    if(!success)continue;
    if(b.guardians?.some(g=>g.id===id)){
      b.guardians=b.guardians.filter(g=>g.id!==id);
      if(!b.guardians.length)delete b.guardians;
    }
    else if(id===weaponId)delete b.spiritualWeapon;
    else if(id===zoneId){delete b.spellZone;delete f.focus;cleanupZone(b);}
    else if(e.condition.id==="summoned-fey")cleanupSummons(b,r.events,false,false,id);
    else if(actor){
      loseHeroismPool(b,id,e.condition);
      if(id==="player"&&(e.condition.id==="armor_of_agathys"||e.condition.id==="false_life")&&e.condition.source===hero.id)
        f.temp=0;
      actor.conditions=actor.conditions.filter(c=>c!==e.condition&&
        !(e.condition.id==="chill_touch"&&c.id==="chill_undead"&&c.source===e.condition.source));
      if(e.condition.id==="slow"&&e.condition.source!==hero.id){
        const caster=f.enemies.find(a=>a.id===e.condition.source);
        if(caster)pruneEnemyFocus(caster,r.events,false,b);
      }
      if(f.focus&&e.condition.source===hero.id&&SPELL_TO_BUFF_MAP[normalize(f.focus.spellName)]===e.condition.id&&
        ![f,...f.party,...f.enemies,...b.mountWards??[]].some(a=>a.conditions.some(c=>c.duration!==0&&c.id===e.condition.id&&c.source===hero.id)))
        delete f.focus;
    }
  }
  reveal(b,f,hero.id,false);
}
