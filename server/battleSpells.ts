import {declareAttack} from "@shared/rulesEngine/abilities";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {attackVision,sees,threatens} from "./battleVision";
import {monsterDamage} from "./monsterDamage";
import {grapplePenalty} from "@shared/rulesEngine/resolution";
import {coverBetween,requirePath,spread} from "@shared/rulesEngine/cover";
import {calculateACWithBreakdown,getAbilityMod,getProficiencyBonus} from "@shared/combatStats";
import {hexDistance,type CombatPosition as Hex} from "@shared/combatAI";
import {BUFF_REGISTRY,SPELL_TO_BUFF_MAP} from "@shared/data/buffRegistry";
import {getSpellByName} from "@shared/data/spellRegistry";
import {MONSTER_REGISTRY} from "@shared/innMonsters";
import {nextCast,spellBudget,projectileCount} from "@shared/rulesEngine/casting";
import {active,type createResolver} from "@shared/rulesEngine/resolution";
import type {Battle,Command,Frame} from "@shared/rulesEngine/battle";
import type {Character} from "@shared/schema";
import {calculateSpellDamage,calculateSpellHealing,consumeSpellSlot,getSpellEffect,getSpellcastingInfo,type SpellEffect} from "@shared/spellcasting";

type Actor=Frame["enemies"][number];
const feet=(a:Hex,b:Hex)=>5*hexDistance(a,b);
const normalize=(s:string)=>s.trim().toLowerCase().replace(/[’']/g,"").replace(/[-_ ]+/g," ");
const statusSpells=new Set(["bless","bane","faerie fire","hold person","hex","hunter's mark",
  "shield of faith","mage armor","blur","invisibility","greater invisibility","true strike","stoneskin"]);
function requireRule(ok:unknown,message:string):asserts ok{
  if(!ok)throw new RangeError(message);
}

export function stopFocus(b:Battle,source:string){
  const f=b.frame;
  if(!f.focus)return;
  const id=SPELL_TO_BUFF_MAP[f.focus.spellName.toLowerCase()];
  const keep=(s:Frame["conditions"][number])=>s.id!==id||s.source!==source;
  f.conditions=f.conditions.filter(keep);
  for(const a of [...f.enemies,...f.party])a.conditions=a.conditions.filter(keep);
  delete f.focus;
}

// The shared catalog also serves legacy games. Never mutate a catalog entry
// when applying the rules selected for a particular encounter.
function battleEffect(name:string,edition:Battle["rules"]["edition"]):SpellEffect|null{
  const spell=getSpellEffect(name);
  if(!spell||edition==="2014")return spell;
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

// Use hex distances for range. Project centers onto the caster-to-target axis
// for a five-foot line or a cone as wide as its distance from the origin.
function inArea(origin:Hex,aim:Hex,p:Hex,area:NonNullable<SpellEffect["areaOfEffect"]>){
  const {type,size}=area;
  if(type==="sphere"||type==="cylinder")return feet(aim,p)<=size;
  const xy=(h:Hex,c:Hex)=>[5*(h.q-c.q+(h.r-c.r)/2),5*Math.sqrt(3)*(h.r-c.r)/2];
  if(type==="cube"||type==="square")return xy(p,aim).every(x=>Math.abs(x)<=size/2);
  const [x,y]=xy(aim,origin),[a,b]=xy(p,origin),len=Math.hypot(x,y);
  const along=(x*a+y*b)/len,across=Math.abs(x*b-y*a)/len;
  return along>0&&along<=size+1e-6&&across<=(type==="cone"?along/2:2.5)+1e-6;
}

export function castSpell(b:Battle,hero:Character,c:Extract<Command,{kind:"cast"}>,r:ReturnType<typeof createResolver>){
  const f=b.frame,{tier}=c,{book,max,used}=spellBudget(hero);
  const log=(message:string)=>r.events.push({kind:"effect",message});
  const key=normalize(c.spell),name=key==="hunters mark"?"hunter's mark":key;
  const spell=battleEffect(name,b.rules.edition),time=getSpellByName(name)?.castingTime;
  requireRule(spell&&name!=="shield"&&(!time||["action","1 action","bonus action"].includes(time)),"Spell unavailable as a turn action");
  const ready=spell.level?(book.prepared?.length?book.prepared:book.known):[...book.cantripsKnown??[],...book.known??[]];
  requireRule(ready?.some(entry=>{
    const s=typeof entry==="string"?entry:(entry as {name?:string})?.name;
    return typeof s==="string"&&normalize(s)===key;
  }),"Spell is not known or prepared");
  requireRule(spell.level?tier>=spell.level&&(max[tier]??0)>(used[tier]??0):tier===0,"Invalid or exhausted spell slot");
  requireRule(!f.raging&&!active(f.conditions).has("silenced"),"Cannot cast right now");
  const bonus=time==="bonus action"||["healing word","mass healing word","hex","hunter's mark","shield of faith"].includes(name);
  requireRule(bonus||!b.surged||b.rules.edition!=="2024","Action Surge cannot grant a Magic action");
  const history=nextCast(b.rules.edition,f.casts,bonus,tier);
  requireRule(history&&!(bonus?f.bonus:f.action||b.slots),"Casting limit reached this turn");

  const ability=getSpellcastingInfo(hero.class)?.spellcastingAbility??"INT";
  const mod=getAbilityMod(hero[ability.toLowerCase() as "int"|"wis"|"cha"]??10);
  const gear=resolveCharacter(hero).stats;
  const prof=getProficiencyBonus(hero.level),dc=8+mod+prof+gear.spellSaveDCBonus;
  const range=spell.range?.toLowerCase()??"";
  const limit=range.includes("touch")?5:parseInt(range)||0;
  const area=spell.areaOfEffect,friend=spell.type==="healing"||spell.type==="buff";
  const damage=spell.type==="damage"&&spell.damage;
  const status=statusSpells.has(name)?SPELL_TO_BUFF_MAP[name]:undefined;
  const healing=spell.type==="healing"&&spell.healing&&spell.healing.dice>0&&!spell.concentration;
  requireRule(status||healing||damage&&damage.dice>0&&!spell.concentration&&
    (spell.save||spell.attackType==="ranged"||spell.attackType==="melee"||name==="magic missile"),"This spell needs additional rules. No slot spent.");
  const self={id:"player",position:b.position,currentHp:f.hp,temporaryHp:f.temp,conditions:f.conditions};
  const allies=[self,...f.party],foes=f.enemies.filter(a=>a.currentHp>0);
  const target=(friend?allies:foes).find(a=>a.id===c.target);
  requireRule(target&&!b.deathSaves?.[target.id]?.dead,"Select a valid "+(friend?"ally":"enemy"));
  if(name==="mage armor"){
    requireRule(target===self&&!calculateACWithBreakdown(hero).armorType,"Mage Armor requires an unarmored caster");
  }
  const selfRange=range.startsWith("self")||spell.selfOnly;
  if(!area&&(selfRange||spell.targetType==="self"))requireRule(target===self,"This spell targets only the caster");
  const reach=selfRange&&area?area.size:selfRange?0:limit;
  requireRule(feet(b.position,target.position)<=reach,"Target out of range");
  // Check the chosen point before any expenditure or concentration change.
  requirePath(b,b.position,target.position);
  const needsSight=["magic missile","healing word","mass healing word","hold person","hex","hunter's mark",
    "sacred flame","vicious mockery","toll the dead","bane"].includes(name)||
    (b.rules.edition==="2014"&&["poison spray","acid splash"].includes(name));
  const seen=(a:Actor)=>!needsSight||sees(b,self,a);
  requireRule(seen(target),"You must be able to see the target");
  const origin=area&&!selfRange&&!friend?target.position:b.position;
  const around=area&&name==="fireball"&&b.rules.edition==="2014"?spread(b.sight,origin,area.size):undefined;
  let targets=[target];
  const projectiles=projectileCount(name,tier,hero.level);
  if(c.targets)requireRule(projectiles&&c.targets.length===projectiles&&c.targets[0]===c.target,
    "Assign exactly one target per projectile");
  if(projectiles){
    targets=(c.targets??Array<string>(projectiles).fill(c.target)).map(id=>{
      const foe=foes.find(a=>a.id===id);
      requireRule(foe&&seen(foe)&&feet(b.position,foe.position)<=reach,"Invalid projectile target");
      requirePath(b,b.position,foe.position);
      return foe;
    });
  }else if(area&&!friend){
    const center=selfRange&&area.type!=="line"&&area.type!=="cone"?b.position:target.position;
    targets=foes.filter(a=>inArea(b.position,center,a.position,area)&&
      (coverBetween(b,origin,a.position)!=="total"||around?.(a.position)));
  }else if(["bless","bane","mass healing word","mass cure wounds"].includes(name)){
    const others=(friend?allies:foes).filter(a=>a!==target&&seen(a)&&coverBetween(b,b.position,a.position)!=="total"&&feet(b.position,a.position)<=limit&&!b.deathSaves?.[a.id]?.dead&&
      (name!=="mass cure wounds"||feet(target.position,a.position)<=30));
    targets=[target,...others].slice(0,name.startsWith("mass")?6:2+tier);
  }
  requireRule(targets.length,"No targets in the area");
  const monster=(a:Actor)=>MONSTER_REGISTRY[b.monsters.find(m=>m.id===a.id)!.template];
  if(name==="hold person"){
    requireRule(monster(target).type==="humanoid","Hold Person requires a humanoid");
    for(const foe of foes){
      if(targets.length>=tier-1)break;
      if(foe===target||monster(foe).type!=="humanoid"||feet(b.position,foe.position)>reach||!seen(foe))continue;
      if(b.rules.edition==="2014"&&targets.some(other=>feet(foe.position,other.position)>30))continue;
      targets.push(foe);
    }
  }

  log(hero.name+" casts "+name+(tier?" · slot "+tier:" · cantrip"));
  if(spell.concentration)stopFocus(b,hero.id);
  self.conditions=f.conditions;
  const heal=spell.healing&&calculateSpellHealing(spell,tier,mod);
  const amount=heal?Math.max(0,r.roll(name,heal.sides,heal.dice,heal.bonus).total):0;
  const dice=damage&&calculateSpellDamage(spell,tier,hero.level,mod);
  const shared=area&&dice?r.roll(name,dice.sides,dice.dice,dice.bonus).total:undefined;
  let applied=false;
  const threatened=foes.some(a=>threatens(b,a,self));
  for(const [index,a] of targets.entries()){
    const info=b.initiative.combatants.find(t=>t.id===a.id)!;
    const def=b.monsters.find(m=>m.id===a.id);
    const m=def&&monster(a),save=spell.save;
    const obstruction=coverBetween(b,origin,a.position);
    const cover=obstruction==="total"||name==="sacred flame"?0:obstruction;
    const saved=!!(m&&save&&r.save(info.name,save,m.savingThrows?.[save]??getAbilityMod(m.abilityScores[save]),dc,a.conditions,cover));
    if(saved&&!spell.saveHalf)continue;
    if(heal){
      const gain=Math.min(amount,info.maxHp-a.currentHp);
      a.currentHp+=gain;
      if(gain&&b.deathSaves)delete b.deathSaves[a.id];
      log(info.name+" recovers "+gain+" HP");
    }else if(status){
      if(m&&m.conditionImmunities.some(id=>id===spell.condition||id===status)){
        log(info.name+" is immune to "+name);continue;
      }
      const duration=spell.conditionDuration??spell.duration??BUFF_REGISTRY[status].defaultDuration;
      a.conditions=a.conditions.filter(s=>s.id!==status);
      a.conditions.push({id:status,name,source:hero.id,duration,saveDC:dc,saveType:save});
      log(info.name+" · "+name+" for "+duration+" rounds");
      applied=true;
    }else if(dice&&damage&&def){
      const label=projectiles?name+" "+(index+1):name;
      if(name==="magic missile"&&active(a.conditions).has("shield")){
        log(info.name+" · Shield blocks "+label);
        continue;
      }
      let critical=false;
      const attack=spell.attackType==="melee"||spell.attackType==="ranged";
      if(attack){
        const vision=attackVision(b,self,a);
        declareAttack(b,r.events);
        const hit=r.attack({...vision,parry:spell.attackType==="melee"?vision.parry:undefined,actor:hero.name,weapon:label,target:def.name,ac:def.ac,cover,close:feet(b.position,a.position)<=5,
          mods:[{name:ability,value:mod},{name:"Proficiency",value:prof},{name:"Equipment",value:gear.spellAttackBonus}],attacker:f.conditions,defender:a.conditions,
          disadvantages:[...grapplePenalty(b.rules.edition,f.conditions,a.id),...(spell.attackType==="ranged"&&threatened?["enemy within 5 ft"]:[])]});
        f.conditions=f.conditions.filter(s=>s.id!=="true_strike"&&s.id!=="invisibility");
        self.conditions=f.conditions;
        if(!hit.hit)continue;
        critical=hit.critical;
      }
      const expression=name==="magic missile"?"1d4+1":name==="scorching ray"?"2d6":name==="eldritch blast"?"1d10":
        shared!==undefined?String(shared):dice.dice+"d"+dice.sides+(dice.bonus>=0?"+":"")+dice.bonus;
      const parts=[{name:label,dice:expression,type:String(damage.type),magic:true}];
      if(attack&&a.conditions.some(s=>s.id==="hex"&&s.source===hero.id))
        parts.push({name:"Hex",dice:"1d6",type:"necrotic",magic:true});
      monsterDamage(b,a)(r,parts,{critical,half:saved});
      log(def.name+" · "+a.currentHp+" HP remaining");
    }
  }
  f.hp=self.currentHp;
  if(friend)f.conditions=self.conditions;
  f.conditions=f.conditions.filter(s=>s.id!=="invisibility"||name==="invisibility");
  if(applied&&spell.concentration)f.focus={spellName:name,spellLevel:tier,roundsCast:0};
  // An attack or spell can end invisibility on the caster. Keep concentration
  // when another creature remains affected by the caster's spell.
  if(f.focus){
    const id=SPELL_TO_BUFF_MAP[f.focus.spellName.toLowerCase()];
    const affected=(a:Pick<Actor,"conditions">)=>a.conditions.some(s=>s.id===id&&s.source===hero.id);
    if(id&&!affected(f)&&!f.party.some(affected)&&!f.enemies.some(affected))delete f.focus;
  }
  f.casts=history;
  if(bonus)f.bonus=true;else f.action=true;
  if(tier)hero.spells={...book,slotsUsed:consumeSpellSlot(used,tier)};
  return r.events;
}
