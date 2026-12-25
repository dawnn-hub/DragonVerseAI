import {resolveCharacter,attackCount} from "./character";
import {grapplePenalty,type DamageOptions} from "./resolution";
import {z} from "zod";
import type {Character} from "../schema";
import {equippedWeapon as resolveWeapon} from "../expedition";
import {weaponModifiers,getWeaponDamage,getWeaponDamageType} from "../combatStats";
import {checkFlankingForPlayer,hexDistance as companionHexDistance} from "../combatAI";
import {active,cannotAct,createResolver,damageType as typedDamage,defaults,type Die,type Part,type Trace} from "./resolution";
import {BUFF_REGISTRY} from "../data/buffRegistry";

const label=z.string().min(1).max(180);
const hex=z.object({q:z.number().int().min(-10000).max(10000),r:z.number().int()});
const conditions=z.array(z.object({
  id:label,name:label,source:z.string().max(180),duration:z.number().int()
})).max(64);
const traits=z.array(label).max(48).default([]);
export const strikeInput=z.object({
  battle:z.string().uuid(), round:z.number().int().positive().max(10000),
  slot:z.number().int().min(0).max(3),
  edition:z.enum(["2014","2024"]),flanking:z.boolean(),
  playerCombatPosition:hex,playerConditions:conditions,playerIsRaging:z.boolean(),
  allies:z.array(hex).max(32),hostiles:z.array(hex).max(128),
  enemy:z.object({
    id:label,name:label,ac:z.number().int().min(0).max(100),position:hex,
    currentHp:z.number().int().positive().max(1000000),temporaryHp:z.number().int().nonnegative().default(0),
    conditions,resistances:traits,immunities:traits,vulnerabilities:traits,specialResistances:traits
  })
}).strict();
export type StrikeInput=z.infer<typeof strikeInput>;
export type StrikeResult={
  events:Trace,enemyId:string,hp:number,temporaryHp:number,sneakUsed:boolean,
  spent:boolean,remaining:number,round:number,slot:number
};
export function meleeProfile(character:Character){
  const weapon=resolveWeapon(character);
  const name=weapon?.name??"";
  const tags=[name,weapon?.description,weapon?.properties,weapon?.range].join(" ").toLowerCase();
  if(!weapon||/bow|sling|dart|ammunition|ranged/.test(tags)&&!/thrown|javelin|spear|handaxe|dagger/.test(tags))
    return {name:"Unarmed strike",reach:5,unarmed:true};
  return {name,reach:/\breach\b|glaive|halberd|whip|pike|lance/.test(tags)?10:5,unarmed:false};
}

export const attacksPerAction=attackCount;

export function resolveStrike(character:Character,input:StrikeInput,liveDie:Die,usedSneak:boolean,opportunity=false,cover:0|2|5=0,
  applyDamage?:(r:ReturnType<typeof createResolver>,parts:Part[],options:DamageOptions,melee?:boolean)=>{hp:number;temporaryHp:number},
  vision?:{reckless?:boolean;attackerSees:boolean;defenderSees:boolean;parry?:()=>void}):StrikeResult {
    const sheet=resolveCharacter(character);
  character=sheet.hero;
  const {enemy}=input;
    const rules={...defaults,edition:input.edition,flanking:input.flanking};
    const equippedWeapon = opportunity&&meleeProfile(character).unarmed?null:sheet.weapon;
    const weaponDesc = equippedWeapon?.description?.toLowerCase() || "";
    const weaponName = equippedWeapon?.name?.toLowerCase() || "";
    const isRanged = !opportunity && (weaponDesc.includes("ammunition") || weaponDesc.includes("ranged") || 
      weaponName.includes("bow") || weaponName.includes("crossbow") || weaponName.includes("dart") || 
      weaponName.includes("sling"));
    
    const weaponItem = equippedWeapon;
    const weaponDamage = getWeaponDamage(weaponItem, character);
    
    const playerPos = input.playerCombatPosition || { q: 0, r: 0 };
    const companionPositions=input.allies.map(position=>({position,isActive:true}));
    const hasFlanking = !isRanged && checkFlankingForPlayer(playerPos, enemy.position, companionPositions, playerPos);
    
    const distance = companionHexDistance(playerPos, enemy.position)*5;
    const tags = [weaponDesc,weaponName,weaponItem?.properties,weaponItem?.range].join(" ").toLowerCase();
    const thrown = !opportunity && distance > 5 && /thrown|javelin|dagger|handaxe|spear/.test(tags);
    const ranges = tags.match(/(\d+)\s*\/\s*(\d+)/);
    const rangeDefaults = /longbow/.test(tags) ? [150,600] : /heavy crossbow/.test(tags) ? [100,400] :
      /hand crossbow|sling/.test(tags) ? [30,120] : /javelin/.test(tags) ? [30,120] :
      thrown || /dart/.test(tags) ? [20,60] : [80,320];
    const [normal,far] = ranges ? [Number(ranges[1]),Number(ranges[2])] : rangeDefaults;
    const rangedAttack = isRanged || thrown;
    const reach = meleeProfile(character).reach;
    if (distance > (rangedAttack ? far : reach)) {
      throw new RangeError("Target out of range ("+distance+" feet)");
    }
    const disadvantage = rangedAttack && ((distance>normal&&!(isRanged&&sheet.feats.has("sharpshooter"))) || !sheet.feats.has("crossbow expert")&&input.hostiles.some(pos=>
      companionHexDistance(playerPos,pos)<=1));
    const blocked=active(input.playerConditions);
    if(cannotAct(blocked)) throw new RangeError("Cannot attack while incapacitated");
    const rulesRoll=createResolver(liveDie,rules);
    const weapon=weaponItem?.name||"Unarmed strike";
    const mods=weaponModifiers(character,weaponItem,isRanged);
    const crossbowExpert=sheet.feats.has("crossbow expert");
    const sharpshooter=sheet.feats.has("sharpshooter")&&isRanged;
    const hit=rulesRoll.attack({
      ...vision,parry:rangedAttack?undefined:vision?.parry,actor:character.name,weapon,target:enemy.name,ac:enemy.ac,cover:sharpshooter?0:cover,mods:mods.attack,
      attacker:input.playerConditions,defender:enemy.conditions,close:distance<=5,
      advantages:[...(rules.flanking&&hasFlanking&&!thrown?["flanking"]:[]),
        ...(vision?.reckless&&mods.ability==="STR"&&(rules.edition==="2024"||!opportunity&&!rangedAttack)?["Reckless Attack"]:[])],
      disadvantages:[...grapplePenalty(input.edition,input.playerConditions,enemy.id),...(disadvantage?[distance>normal?"long range":"hostile within 5 ft"]:[])],
      criticalAt:sheet.criticalAt
    });
    let hp=enemy.currentHp,temporaryHp=enemy.temporaryHp;
    let sneakUsed=usedSneak;
    if(hit.hit){
      const type=typedDamage(weaponDamage,getWeaponDamageType(weaponItem));
      const magic=!!(weaponItem?.magicBonus || (weaponItem as {magical?:boolean})?.magical);
      const parts:Part[]=[{name:weapon,dice:weaponDamage,type,magic}];
      if(sheet.levels.paladin>=11&&!rangedAttack&&(weaponItem||rules.edition==="2024"))
        parts.push({name:rules.edition==="2024"?"Radiant Strikes":"Improved Divine Smite",dice:"1d8",type:"radiant",magic:true});
      const adjacent=companionPositions.some(c=>companionHexDistance(c.position,enemy.position)<=1);
      if(sheet.sneakDice && !sneakUsed && hit.mode!=="low" &&
         (hit.mode==="high"||adjacent) && (isRanged||/finesse|rapier|dagger|shortsword|scimitar|whip/.test(tags))){
        parts.push({name:"Sneak Attack",dice:sheet.sneakDice+"d6",type,magic});
        sneakUsed=true;
      }
      if((input.playerIsRaging||blocked.has("rage")) && mods.ability==="STR" && (!rangedAttack||rules.edition==="2024"))
        mods.damage.push({name:"Rage",value:sheet.levels.barbarian>=16?4:sheet.levels.barbarian>=9?3:2});
      for(const key of blocked){
        const rider=BUFF_REGISTRY[key]?.effects.extraDamageOnHit;
        if(rider) parts.push({...rider,magic:true,name:BUFF_REGISTRY[key].name});
      }
      for(const condition of enemy.conditions){
        if(condition.source!==character.id || !["hex","hunters_mark"].includes(condition.id)) continue;
        parts.push({name:condition.name,dice:"1d6",magic:true,type:condition.id==="hex"?"necrotic":rules.edition==="2024"?"force":type});
      }
      const greatWeapon=sheet.style==="great weapon fighting"&&!rangedAttack&&
        /two.handed|greatsword|greataxe|maul|glaive|halberd|pike/.test(tags);
      const savage=hit.critical&&!rangedAttack&&weaponItem&&sheet.halfOrc&&input.edition==="2014"?1:0;
      const brutal=hit.critical&&!rangedAttack&&weaponItem&&input.edition==="2014"?
        [9,13,17].filter(level=>sheet.levels.barbarian>=level).length:0;
      const options={critical:hit.critical,flat:mods.damage,greatWeapon,savage,brutal};
      if(applyDamage){
        ({hp,temporaryHp}=applyDamage(rulesRoll,parts,options,!rangedAttack&&(!!weaponItem||rules.edition==="2024")));
      }else{
        const damage=rulesRoll.damage(parts,enemy,options);
        hp=Math.max(0,enemy.currentHp-damage.hpLoss);
        temporaryHp=damage.temporaryHp;
        if(!hp) rulesRoll.events.push({kind:"effect",message:enemy.name+" is defeated!"});
      }
    }
    const attacksUsed=input.slot+1;
    const attacks=attacksPerAction(character);
    const loading=/loading|crossbow/.test(tags)&&!(crossbowExpert&&/crossbow/.test(tags));
    const spent=attacksUsed>=attacks || loading;
    if(attacksUsed>attacks || (input.slot>0 && loading)) throw new RangeError("Action spent");
    return {events:rulesRoll.events,enemyId:enemy.id,hp,temporaryHp,sneakUsed,spent,
      remaining:spent?0:attacks-attacksUsed,round:input.round,slot:input.slot};
}
