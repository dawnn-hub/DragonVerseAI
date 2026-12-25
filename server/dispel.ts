import {pruneEnemyFocus} from "./monsterDamage";
import {observer,visibleFear} from "./battleVision";
import {cleanupSummons} from "./summons";
import {cleanupZone} from "./spellZones";
import {reveal} from "./opportunity";
import {getAbilityMod,getProficiencyBonus} from "@shared/combatStats";
import {hexDistance} from "@shared/combatAI";
import {SPELL_TO_BUFF_MAP} from "@shared/data/buffRegistry";
import {getSpellEffect,getSpellcastingInfo} from "@shared/spellcasting";
import {classLevels} from "@shared/rulesEngine/classLevels";
import {requirePath} from "@shared/rulesEngine/cover";
import {active,type createResolver,type Status} from "@shared/rulesEngine/resolution";
import type {Battle} from "@shared/rulesEngine/battle";
import type {Character,ClassFeatures} from "@shared/schema";

type Engine=ReturnType<typeof createResolver>;
const zoneId="active-spell-zone";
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
  const entries=actors.filter(a=>!b.deathSaves?.[a.id]?.dead).map(a=>({
    id:a.id,name:b.initiative.combatants.find(t=>t.id===a.id)?.name??(a.id==="player"?hero.name:a.id),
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
  const stat=getSpellcastingInfo(source)?.spellcastingAbility??"INT";
  const levels=classLevels(hero),prof=getProficiencyBonus(hero.level);
  const sub=(hero.classFeatures as ClassFeatures|null)?.subclasses?.wizard??(hero.class.toLowerCase()==="wizard"?hero.subclass:"");
  const abjurer=levels.wizard>=10&&/^(school of )?abjuration$/i.test(sub??"");
  const mod=getAbilityMod(hero[stat.toLowerCase() as "int"|"cha"|"wis"]??10)+
    (abjurer?prof:levels.bard>=2?Math.floor(prof/2):0);
  const f=b.frame,ids=active(f.conditions),low=ids.has("poisoned")||visibleFear(b,observer(b),hero.id);
  const actor=id==="player"?f:[...f.party,...f.enemies].find(a=>a.id===id);
  for(const e of target.effects){
    const dc=10+e.tier;
    const success=tier>=e.tier||r.roll("Dispel Magic · "+e.name+" · DC "+dc,20,low?2:1,mod,low?"low":"sum").total>=dc;
    r.events.push({kind:"effect",message:target.name+" · "+e.name+(success?" dispelled":" resisted Dispel Magic")});
    if(!success)continue;
    if(id===zoneId){delete b.spellZone;delete f.focus;cleanupZone(b);}
    else if(e.condition.id==="summoned-fey")cleanupSummons(b,r.events,false,false,id);
    else if(actor){
      if(id==="player"&&e.condition.id==="armor_of_agathys"&&e.condition.source===hero.id)
        f.temp=0;
      actor.conditions=actor.conditions.filter(c=>c!==e.condition&&
        !(e.condition.id==="chill_touch"&&c.id==="chill_undead"&&c.source===e.condition.source));
      if(e.condition.id==="slow"&&e.condition.source!==hero.id){
        const caster=f.enemies.find(a=>a.id===e.condition.source);
        if(caster)pruneEnemyFocus(caster,r.events,false,b);
      }
      if(f.focus&&e.condition.source===hero.id&&SPELL_TO_BUFF_MAP[normalize(f.focus.spellName)]===e.condition.id&&
        ![f,...f.party,...f.enemies].some(a=>a.conditions.some(c=>c.duration!==0&&c.id===e.condition.id&&c.source===hero.id)))
        delete f.focus;
    }
  }
  reveal(b,f,hero.id,false);
}
