import {wardLoss} from "./innDeathWardHit";
import {crossesForce} from "@shared/rulesEngine/cover";
import {mountedArea,mountActor,mountId} from "./mounted";
import {summonSave} from "./summons";
import {footprint,igniteWeb} from "./zoneRestraints";
import {zoneEnter} from "./spellZones";
import {canEnterWater,fireFormStep,hasFireForm} from "./fireForm";
import {getHexNeighbors,hexDistance,type CombatPosition as Hex} from "@shared/combatAI";
import {getAbilityMod,getProficiencyBonus,calculateSavingThrow} from "@shared/combatStats";
import {NPC_CLASS_TEMPLATES,getScaledAbilityScores} from "@shared/npcCompanions";
import {dangerSense} from "@shared/rulesEngine/abilities";
import {key,stillFighting,type Battle} from "@shared/rulesEngine/battle";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {coverBetween} from "@shared/rulesEngine/cover";
import {poisonSaveAdvantage,type createResolver,type Part} from "@shared/rulesEngine/resolution";
import type {Character} from "@shared/schema";
import type {SpellEffect} from "@shared/spellcasting";
import {defenses,fall,hurtHero,profile} from "./actorTurns";
import {sees} from "./battleVision";
import {partySave} from "./divineFeatures";
import {dead} from "./firstAid";
import {wildSave} from "./primalFeatures";

// The 2014 hail impact and cold are one simultaneous hit. Keep their
// damage types separate for defenses but share the save and concentration check.
export function iceStormDamage(r:ReturnType<typeof createResolver>,tier:number){
  const impact=r.roll("Ice Storm · bludgeoning",8,2+tier-4).total;
  const cold=r.roll("Ice Storm · cold",6,4).total;
  const parts:Part[]=[
    {name:"Ice Storm · bludgeoning",dice:String(impact),type:"bludgeoning",magic:true},
    {name:"Ice Storm · cold",dice:String(cold),type:"cold",magic:true}
  ];
  return {parts,total:impact+cold};
}

export function flameStrikeDamage(r:ReturnType<typeof createResolver>,tier:number,bonus:"fire"|"radiant"="fire"){
  const fire=r.roll("Flame Strike · fire",6,4+(bonus==="fire"?tier-5:0)).total;
  const radiant=r.roll("Flame Strike · radiant",6,4+(bonus==="radiant"?tier-5:0)).total;
  const parts:Part[]=[
    {name:"Flame Strike · fire",dice:String(fire),type:"fire",magic:true},
    {name:"Flame Strike · radiant",dice:String(radiant),type:"radiant",magic:true}
  ];
  return {parts,total:fire+radiant};
}

// 2014 Basic Rules, Damage Rolls and Areas of Effect. Use the same footprint
// and single damage roll as the hostile targets. Resolve every save before
// injury can break concentration or suppress an aura for later targets.
export function friendlyArea(b:Battle,hero:Character,r:ReturnType<typeof createResolver>,
  spell:SpellEffect,shared:number,dc:number,name:string,origin:Hex,
  contains:(p:Hex)=>boolean,around?:(p:Hex)=>boolean,pushed?:Set<string>,onlyId?:string,enemyCaster?:string,attackerId?:string,parts?:Part[]){
  if(b.rules.edition!=="2014"||!spell.damage||!spell.areaOfEffect||
    ["word of radiance","acid splash"].includes(name))return;
  const f=b.frame,stat=spell.save,type=String(spell.damage.type),dice=String(Math.max(0,shared));
  if((type==="fire"||parts?.some(p=>p.type==="fire"))&&!onlyId)
    igniteWeb(b,p=>contains(p)&&(coverBetween(b,origin,p)!=="total"||!!around?.(p)),r);
  const self={id:"player",position:b.position,currentHp:f.hp,temporaryHp:f.temp,conditions:f.conditions};
  const selfRange=spell.selfOnly||spell.range?.toLowerCase().startsWith("self");
  const hits=[];

  for(const a of [...f.party,self]){
    if(onlyId&&a.id!==onlyId)continue;
    const player=a.id==="player";
    // A self-range cone excludes the caster, who may be an enemy mage.
    if((player&&selfRange&&!enemyCaster)||dead(b,a.id)||!contains(a.position))continue;
    const cover=coverBetween(b,origin,a.position);
    if(cover==="total"&&!around?.(a.position))continue;
    const npc=!player&&b.levels?profile(b,a):undefined;
    const entry=b.initiative.combatants.find(t=>t.id===a.id);
    const label=player?hero.name:npc?.name??entry?.name??a.id;
    let saved=false;
    if(stat){
      let bonus=0;
      if(player)bonus=wildSave(b,stat)??calculateSavingThrow(hero,stat);
      else if(b.summons?.ids.includes(a.id))bonus=summonSave(b,a,stat)!;
      else if(npc){
        const cls=NPC_CLASS_TEMPLATES[npc.class.toLowerCase()];
        const stats=getScaledAbilityScores(cls.baseStats,cls.primaryAbility,npc.level);
        bonus=getAbilityMod(stats[stat])+(cls.savingThrows.includes(stat)?getProficiencyBonus(npc.level):0);
      }
      const conditions=player?defenses(b,hero):a.conditions;
      const danger=player&&stat==="dex"?dangerSense(hero,b,sees(b,self,{id:"origin",conditions:[],position:origin})):undefined;
      saved=partySave(b,hero,r,a.id,label,stat,bonus,dc,a.currentHp?conditions:
        [...conditions,{id:"unconscious",name:"Unconscious",duration:1,source:"fall"}],
        cover==="total"?0:cover,poisonSaveAdvantage(b.rules,conditions,spell.condition,spell.damage?.type==="poison")??danger);
    }
    if(!saved)pushed?.add(a.id);
    const levels=player?resolveCharacter(hero).levels:npc?{[npc.class.toLowerCase()]:npc.level}:{};
    const evasion=stat==="dex"&&spell.saveHalf&&(levels.rogue>=7||levels.monk>=7);
    if(evasion)r.events.push({kind:"effect",message:label+" · Evasion"});
    if(saved&&(evasion||!spell.saveHalf))continue;
    // Instant death uses the current maximum, including Life Drain.
    hits.push({a,label,half:saved||!!evasion,max:entry?.maxHp??npc?.maxHp??Infinity});
  }

  const mount=b.mount;
  if(!onlyId&&(mount?.hp||mount?.stable)&&contains(mount.position)){
    const cover=coverBetween(b,origin,mount.position);
    if(cover!=="total"||around?.(mount.position)){
      const saved=mountedArea(b,hero,r,spell,shared,dc,cover==="total"?0:cover,parts);
      if(saved===false&&!mount.riding&&mount.hp)pushed?.add(mountId);
    }
  }
  for(const {a,label,half,max} of hits){
    if(a.id==="player"){
      hurtHero(b,hero,{attackerId,attacker:enemyCaster??hero.name,attack:name,dice,damageType:type,critical:false,parts,
        ac:0,total:0,shield:null,dodge:false},false,r,half);
    }else{
      const hit=r.damage(parts??[{name,dice,type,magic:true}],a,{half}),prior=a.currentHp;
      a.currentHp=Math.max(0,prior-wardLoss(b,a,r,hit.hpLoss));
      a.temporaryHp=hit.temporaryHp;
      if(!a.currentHp)fall(b,a.id,hit.hpLoss-prior,max,r,!prior);
    }
    if(name.toLowerCase()==="cone of cold"&&dead(b,a.id))
      r.events.push({kind:"effect",message:label+" · frozen into a statue until thawed"});
    const hp=a.id==="player"?f.hp:a.currentHp;
    r.events.push({kind:"effect",message:label+" · "+name+" · "+hp+" HP remaining"});
  }
}

// Apply the blast only after every target has saved. Move the outside row
// first so a nearer creature can enter a hex vacated by a farther one.
// This is forced movement, with no movement cost or opportunity attacks.
export function thunderwavePush(b:Battle,terrain:Record<string,number>,pushed:Set<string>,r:ReturnType<typeof createResolver>,hero:Character){
  if(b.rules.edition!=="2014")return;
  const origin=b.position;
  const actors=[...b.frame.enemies.filter(a=>a.currentHp>0),...b.frame.party.filter(a=>!dead(b,a.id))];
  // Even a mount that saved can prevent a nearer target from moving.
  const beast=mountActor(b,true);
  if(beast&&!b.mount!.riding)actors.push(beast);
  const targets=actors.filter(a=>pushed.has(a.id)).sort((a,c)=>
    hexDistance(c.position,origin)-hexDistance(a.position,origin)||(a.id<c.id?-1:a.id>c.id?1:0));
  for(const a of targets){
    const start=a.position,d=hexDistance(origin,start);
    if(!d)continue;
    const fire=hasFireForm(b,a.id);
    const blockers=fire?b.frame.enemies.filter(enemy=>stillFighting(b,enemy)):actors;
    const occupied=(cell:Hex)=>blockers.some(other=>other.id!==a.id&&key(other.position)===key(cell));
    let moved=0;
    for(let i=1;i<=2;i++){
      // Nearest hex to the extension of this particular caster-target ray.
      // Pick the direction before checking obstacles so a wall stops the
      // push instead of steering a creature around a corner.
      const error=(p:Hex)=>{
        const q=(p.q-start.q)*d-(start.q-origin.q)*i;
        const s=(p.r-start.r)*d-(start.r-origin.r)*i;
        return q*q+q*s+s*s;
      };
      const next=getHexNeighbors(a.position.q,a.position.r)
        .filter(p=>hexDistance(origin,p)===d+i).sort((u,v)=>error(u)-error(v))[0];
      if(!next||!terrain[key(next)]&&!canEnterWater(b,a.id,next)||occupied(next)||crossesForce(b,a.position,next))break;
      const prior=a.position;
      a.position=next;
      moved+=5;
      if(a===beast){
        // The mount actor is a projection. Zone damage reads the saved mount.
        b.mount!.position=next;
        const zone=b.spellZone;
        if(zone?.name==="web"&&!footprint(zone,next))delete zone.boundMount;
      }
      zoneEnter(b,hero,r,a.id,prior);
      if(fire){
        fireFormStep(b,hero,a,prior,r);
        if(!a.currentHp)break;
      }
      if(a===beast&&!b.mount!.hp)break;
    }
    const label=a===beast?b.mount!.name:b.initiative.combatants.find(t=>t.id===a.id)?.name??a.id;
    r.events.push({kind:"effect",message:label+" · Thunderwave · "+(moved?"pushed "+moved+" ft to "+key(a.position):"push blocked")});
  }
}
