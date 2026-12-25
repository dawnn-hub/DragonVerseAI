import {hexDistance} from "@shared/combatAI";
import {getAbilityMod,getProficiencyBonus,martialArtsDie,untrainedArmor} from "@shared/combatStats";
import {charmedBy,type Battle,type PendingHit} from "@shared/rulesEngine/battle";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {coverBetween} from "@shared/rulesEngine/cover";
import {active,cannotAct,type createResolver,type Part} from "@shared/rulesEngine/resolution";
import type {Character} from "@shared/schema";
import {heroAttackVision,observer,threatens} from "./battleVision";
import {mageShield} from "./counterspell";
import {playerCanReact,reveal} from "./opportunity";
import {monsterDamage} from "./monsterDamage";
import {breakHiding} from "./scoutFeatures";

type Engine=ReturnType<typeof createResolver>;

// Only physical missiles from the Inn's ranged weapon attacks. A ranged
// spell or a boss's psychic blast never qualifies just because it has range.
const missiles:Record<string,number>={"Shortbow":6,"Longbow":8,"Light Crossbow":8,"Javelin":6,"Dagger":4};

export function missileOptions(b:Battle,hero:Character,p:PendingHit){
  const sheet=resolveCharacter(hero);
  const monk=sheet.levels.monk;
  if(b.rules.edition!=="2014"||!(monk>=3)||b.wild||!playerCanReact(b)||!Object.hasOwn(missiles,p.attack))return {};
  const shooter=b.frame.enemies.find(e=>e.id===p.attackerId);
  const def=b.monsters.find(e=>e.id===p.attackerId);
  const hands=Number(!!b.grip)+sheet.hero.inventory.filter(i=>
    /main.?hand|off.?hand/i.test(i.equippedSlot??i.slot??"")||i.category==="weapon"||i.category==="shield"||
    i.type==="weapon"||i.type==="shield"||!!i.damage||/\bshield\b/i.test(i.name)).length;
  // An ogre's oversized javelin cannot be caught in one hand.
  const canReturn=hands<2&&monk>(b.resources?.ki??0)&&shooter?.currentHp&&def&&!charmedBy(b,b.frame,shooter.id)&&
    !(def.template==="ogre"&&p.attack==="Javelin")&&hexDistance(b.position,shooter.position)<=12&&
    coverBetween(b,b.position,shooter.position)!=="total";
  return {deflect:true,returnMissile:!!canReturn};
}

// Roll only after the attack's own damage dice, before resistance or temp HP.
// A return is authorized in advance, but never spends ki on a partial block.
export function deflectMissile(b:Battle,hero:Character,p:PendingHit,r:Engine,returning:boolean){
  const options=missileOptions(b,hero,p);
  if(!p.deflect||!options.deflect||returning&&(!p.returnMissile||!options.returnMissile))
    throw new RangeError("Deflect Missiles choice unavailable");
  const sheet=resolveCharacter(hero),monk=sheet.levels.monk;
  const dex=getAbilityMod(sheet.hero.dex);
  let caught=false;
  b.reacted=true;
  return {
    reduce(amount:number){
      const reduction=r.roll("Deflect Missiles · DEX "+dex+" · monk "+monk,10,1,dex+monk).total;
      const left=Math.max(0,amount-Math.max(0,reduction));
      caught=left===0;
      r.events.push({kind:"reaction",message:"Deflect Missiles · "+amount+" → "+left+" damage"});
      return left;
    },
    finish(){
      if(!caught||!returning)return;
      const t=b.frame.enemies.find(e=>e.id===p.attackerId)!;
      const def=b.monsters.find(e=>e.id===p.attackerId)!;
      const pc=observer(b),distance=hexDistance(b.position,t.position)*5;
      const cover=coverBetween(b,b.position,t.position);
      if(cover==="total")return;
      const res=b.resources??={wind:false,lay:0,rages:0};
      res.ki=(res.ki??0)+1;
      r.events.push({kind:"reaction",message:"Caught and returned "+p.attack+" missile · 1 ki"});
      // Sage Advice (2014), Deflect Missiles. Use the better legal die,
      // with the monk's own modifier instead of the shooter's bonuses.
      const art=martialArtsDie(hero,null),sides=Math.max(art,missiles[p.attack]);
      const str=getAbilityMod(sheet.hero.str);
      const strength=p.attack==="Javelin"&&(!art||str>dex)||p.attack==="Dagger"&&str>dex;
      const ability={name:strength?"STR":"DEX",value:strength?str:dex};
      const penalties:string[]=[];
      const sharp=sheet.feats.has("sharpshooter");
      if(distance>20&&!sharp)penalties.push("long range");
      if(!sheet.feats.has("crossbow expert")&&b.frame.enemies.some(e=>threatens(b,e,pc)))
        penalties.push("hostile within 5 ft");
      if(untrainedArmor(hero,"2014"))penalties.push("untrained armor");
      const name="Returned "+p.attack+" missile";
      const hit=r.attack({...heroAttackVision(b,hero,pc,t),parry:undefined,castShield:()=>mageShield(b,hero,t,r),
        actor:hero.name,target:def.name,weapon:name,ac:def.ac,cover:sharp?0:cover,close:distance<=5,
        attacker:b.frame.conditions,defender:t.conditions,disadvantages:penalties,criticalAt:sheet.criticalAt,
        mods:[ability,{name:"Proficiency",value:getProficiencyBonus(hero.level)},{name:"Equipment",value:sheet.stats.rangedAttackBonus}]});
      reveal(b,b.frame,hero.id);breakHiding(b);
      if(!hit.hit)return;
      const parts:Part[]=[{name,dice:"1d"+sides,type:p.damageType}];
      if(p.attack==="Dagger"&&sheet.sneakDice&&hit.mode!=="low"&&(hit.mode==="high"||
        b.frame.party.some(a=>a.currentHp&&!cannotAct(active(a.conditions))&&hexDistance(a.position,t.position)<=1)))
        parts.push({name:"Sneak Attack",dice:sheet.sneakDice+"d6",type:p.damageType});
      monsterDamage(b,t)(r,parts,{critical:hit.critical,flat:[ability,{name:"Equipment",value:sheet.stats.rangedDamageBonus}]});
    }
  };
}
