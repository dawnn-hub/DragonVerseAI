import {crossesForce} from "@shared/rulesEngine/cover";
import {mountedArea} from "./mounted";
import {summonSave} from "./summons";
import {igniteWeb} from "./zoneRestraints";
import {zoneEnter} from "./spellZones";
import {getHexNeighbors,hexDistance,type CombatPosition as Hex} from "@shared/combatAI";
import {getAbilityMod,getProficiencyBonus,calculateSavingThrow} from "@shared/combatStats";
import {NPC_CLASS_TEMPLATES,getScaledAbilityScores} from "@shared/npcCompanions";
import {dangerSense} from "@shared/rulesEngine/abilities";
import {key,type Battle} from "@shared/rulesEngine/battle";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {coverBetween} from "@shared/rulesEngine/cover";
import type {createResolver} from "@shared/rulesEngine/resolution";
import type {Character} from "@shared/schema";
import type {SpellEffect} from "@shared/spellcasting";
import {defenses,fall,hurtHero,profile} from "./actorTurns";
import {sees} from "./battleVision";
import {partySave} from "./divineFeatures";
import {dead} from "./firstAid";
import {wildSave} from "./primalFeatures";

// 2014 Basic Rules, Damage Rolls and Areas of Effect. Use the same footprint
// and single damage roll as the hostile targets. Resolve every save before
// injury can break concentration or suppress an aura for later targets.
export function friendlyArea(b:Battle,hero:Character,r:ReturnType<typeof createResolver>,
  spell:SpellEffect,shared:number,dc:number,name:string,origin:Hex,
  contains:(p:Hex)=>boolean,around?:(p:Hex)=>boolean,pushed?:Set<string>,onlyId?:string,enemyCaster?:string,attackerId?:string){
  if(b.rules.edition!=="2014"||!spell.damage||!spell.areaOfEffect||
    ["word of radiance","acid splash"].includes(name))return;
  const f=b.frame,stat=spell.save,type=String(spell.damage.type),dice=String(Math.max(0,shared));
  if(type==="fire"&&!onlyId)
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
        cover==="total"?0:cover,danger);
    }
    if(!saved)pushed?.add(a.id);
    const levels=player?resolveCharacter(hero).levels:npc?{[npc.class.toLowerCase()]:npc.level}:{};
    const evasion=stat==="dex"&&spell.saveHalf&&(levels.rogue>=7||levels.monk>=7);
    if(evasion)r.events.push({kind:"effect",message:label+" · Evasion"});
    if(saved&&(evasion||!spell.saveHalf))continue;
    hits.push({a,label,half:saved||!!evasion,max:npc?.maxHp??entry?.maxHp??Infinity});
  }

  const mount=b.mount;
  if(!onlyId&&mount?.hp&&contains(mount.position)){
    const cover=coverBetween(b,origin,mount.position);
    if(cover!=="total"||around?.(mount.position))mountedArea(b,hero,r,spell,shared,dc,cover==="total"?0:cover);
  }
  for(const {a,label,half,max} of hits){
    if(a.id==="player"){
      hurtHero(b,hero,{attackerId,attacker:enemyCaster??hero.name,attack:name,dice,damageType:type,critical:false,
        ac:0,total:0,shield:null,dodge:false},false,r,half);
    }else{
      const hit=r.damage([{name,dice,type,magic:true}],a,{half}),prior=a.currentHp;
      a.currentHp=Math.max(0,prior-hit.hpLoss);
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
  const occupied=new Set([key(origin),...actors.map(a=>key(a.position))]);
  const targets=actors.filter(a=>pushed.has(a.id)).sort((a,c)=>
    hexDistance(c.position,origin)-hexDistance(a.position,origin)||(a.id<c.id?-1:a.id>c.id?1:0));
  for(const a of targets){
    const start=a.position,d=hexDistance(origin,start);
    if(!d)continue;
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
      if(!next||!terrain[key(next)]||occupied.has(key(next))||crossesForce(b,a.position,next))break;
      occupied.delete(key(a.position));
      const prior=a.position;
      a.position=next;
      occupied.add(key(next));
      moved+=5;
      zoneEnter(b,hero,r,a.id,prior);
    }
    const label=b.initiative.combatants.find(t=>t.id===a.id)?.name??a.id;
    r.events.push({kind:"effect",message:label+" · Thunderwave · "+(moved?"pushed "+moved+" ft to "+key(a.position):"push blocked")});
  }
}
