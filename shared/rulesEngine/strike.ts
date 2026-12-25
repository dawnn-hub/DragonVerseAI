import {projectile} from "./projectiles";
import {resolveCharacter,attackCount} from "./character";
import {grapplePenalty,type DamageOptions} from "./resolution";
import {z} from "zod";
import type {Character} from "../schema";
import {equippedWeapon as resolveWeapon} from "../expedition";
import {untrainedArmor,weaponProfile,weaponModifiers,getWeaponDamage,getWeaponDamageType} from "../combatStats";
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
  loadingShot?:true,melee?:boolean,hit:boolean,events:Trace,enemyId:string,hp:number,temporaryHp:number,sneakUsed:boolean,
  spent:boolean,remaining:number,round:number,slot:number
};
export function meleeProfile(character:Character){
  const weapon=resolveWeapon(character);
  const name=weapon?.name??"";
  const {tags,ranged}=weaponProfile(weapon);
  if(!weapon||ranged)
    return {name:"Unarmed strike",reach:5,unarmed:true};
  return {name,reach:/\breach\b|glaive|halberd|whip|pike|lance/.test(tags)?10:5,unarmed:false};
}

export const attacksPerAction=attackCount;

export function resolveStrike(character:Character,input:StrikeInput,liveDie:Die,usedSneak:boolean,opportunity=false,cover:0|2|5=0,
  applyDamage?:(r:ReturnType<typeof createResolver>,parts:Part[],options:DamageOptions,melee?:boolean)=>{hp:number;temporaryHp:number},
  vision?:{objectTarget?:boolean;secondary?:NonNullable<ReturnType<typeof resolveWeapon>>;fearVisible?:boolean;sunlightSensitivity?:boolean;loadingShot?:boolean;mounted?:boolean;smaller?:boolean;mageShield?:(r:ReturnType<typeof createResolver>)=>boolean;reckless?:boolean;attackerSees:boolean;defenderSees:boolean;parry?:()=>void}):StrikeResult {
    const sheet=resolveCharacter(character);
  character=sheet.hero;
  const {enemy}=input;
    const rules={...defaults,edition:input.edition,flanking:input.flanking};
    const secondary=input.edition==="2014"&&!opportunity?vision?.secondary:undefined;
    const weaponItem = secondary??(opportunity&&meleeProfile(character).unarmed?null:sheet.weapon);
    const {tags,ranged:isRanged,thrown:throwable,normal,far,baseName,heavy,twoHanded,ammunition}=weaponProfile(weaponItem);
    const legacy=input.edition==="2014",lance=legacy&&baseName==="lance";
    // A lance requires two hands on foot. Loading a hand crossbow requires
    // the second hand, even when a feat removes its attack-count restriction.
    const offHand=sheet.hero.equipment.offHand||sheet.hero.inventory.some(i=>/off.?hand/i.test(i.equippedSlot??"")||
      i.category==="shield"||i.type==="shield"||/\bshield\b/i.test(i.name));
    if(legacy&&offHand&&(lance?!vision?.mounted:twoHanded||ammunition))
      throw new RangeError("Free your other hand before attacking with "+weaponItem?.name);
    // Reject exhausted attacks before consuming dice or mutating a live target.
    const attacksUsed=input.slot+1;
    const attacks=attacksPerAction(character);
    const crossbowExpert=sheet.feats.has("crossbow expert");
    const loading=/loading|crossbow/.test(tags)&&!(crossbowExpert&&/crossbow/.test(tags));
    const slowed=legacy&&!opportunity&&active(input.playerConditions).has("slow");
    // Only the server-owned Inn Attack action records which attack consumed
    // Loading. Standalone strike requests must not control this state.
    const trackLoading=legacy&&!opportunity&&loading&&vision?.loadingShot!==undefined;
    if(trackLoading&&vision.loadingShot)throw new RangeError("Loading · one shot per action");
    const spent=attacksUsed>=attacks || (loading&&!trackLoading) || slowed;
    if(attacksUsed>attacks || (input.slot>0 && ((loading&&!trackLoading)||slowed))) throw new RangeError("Action spent");
    const weaponDamage = getWeaponDamage(weaponItem,character,false,input.edition);
    if(weaponDamage==="0")throw new RangeError("This weapon needs a special action rather than a damage roll");
    
    const playerPos = input.playerCombatPosition || { q: 0, r: 0 };
    const companionPositions=input.allies.map(position=>({position,isActive:true}));
    const hasFlanking = !isRanged && checkFlankingForPlayer(playerPos, enemy.position, companionPositions, playerPos);
    
    const distance = companionHexDistance(playerPos, enemy.position)*5;
    const reach=secondary?(/\breach\b|whip|lance/.test(tags)?10:5):meleeProfile(character).reach;
    const thrown = !opportunity && distance > reach && throwable;
    const rangedAttack = isRanged || thrown;
    if (distance > (rangedAttack ? far : reach)) {
      throw new RangeError("Target out of range ("+distance+" feet)");
    }
    const penalties=grapplePenalty(input.edition,input.playerConditions,enemy.id);
    if(rangedAttack&&distance>normal&&!(isRanged&&sheet.feats.has("sharpshooter")))penalties.push("long range");
    if(rangedAttack&&!crossbowExpert&&input.hostiles.some(pos=>companionHexDistance(playerPos,pos)<=1))
      penalties.push("hostile within 5 ft");
    const untrained=untrainedArmor(character,input.edition);
    if(untrained)penalties.push("untrained armor · "+untrained);
    if(lance&&distance<=5)penalties.push("lance within 5 ft");
    const size=(character as Character&{size?:string}).size;
    const small=size?/^(small|tiny)$/i.test(size):/halfling|gnome|\bgoblin\b|kobold/i.test(character.race);
    if(legacy&&heavy&&small)penalties.push("heavy weapon for small wielder");
    const blocked=active(input.playerConditions);
    if(cannotAct(blocked)) throw new RangeError("Cannot attack while incapacitated");
    const rulesRoll=createResolver(liveDie,rules);
    const weapon=weaponItem?.name||"Unarmed strike";
    const mods=weaponModifiers(character,weaponItem,isRanged,input.edition);
    if(legacy&&sheet.hero.inventory.filter(i=>i.category==="weapon"||i.damage||i.damageAmount).length>1)
      mods.damage=mods.damage.filter(m=>m.name!=="Dueling");
    if(secondary&&sheet.style!=="two weapon fighting")
      mods.damage=mods.damage.filter(m=>m.name!==mods.ability||m.value<0);
    const missile=legacy&&weaponItem&&isRanged&&!throwable?
      projectile(Array.isArray(sheet.carried)?sheet.carried:[],weaponItem)?.stack:undefined;
    const enabled=missile&&(!missile.requiresAttunement||missile.attuned);
    const bonus=enabled&&[1,2,3].includes(missile.magicBonus??0)?missile.magicBonus!:0;
    if(bonus){
      const modifier={name:missile!.name+" · ammunition",value:bonus};
      mods.attack.push(modifier);
      mods.damage.push(modifier);
    }
    const sharpshooter=sheet.feats.has("sharpshooter")&&isRanged;
    const hit=rulesRoll.attack({
      ...vision,castShield:()=>vision?.mageShield?.(rulesRoll)??false,parry:rangedAttack?undefined:vision?.parry,actor:character.name,weapon,target:enemy.name,ac:enemy.ac,cover:sharpshooter?0:cover,mods:mods.attack,
      attacker:input.playerConditions,defender:enemy.conditions,close:distance<=5,
      advantages:[...(legacy&&vision?.mounted&&vision.smaller&&!rangedAttack&&sheet.feats.has("mounted combatant")?["Mounted Combatant"]:[]),
        ...(rules.flanking&&hasFlanking&&!thrown?["flanking"]:[]),
        ...(vision?.reckless&&mods.ability==="STR"&&(rules.edition==="2024"||!opportunity&&!rangedAttack)?["Reckless Attack"]:[])],
      disadvantages:penalties,
      halflingLucky:legacy&&!!vision&&sheet.halflingLucky,
      criticalAt:sheet.criticalAt
    });
    let hp=enemy.currentHp,temporaryHp=enemy.temporaryHp;
    let sneakUsed=usedSneak;
    if(hit.hit){
      // Separate elemental riders before assigning weapon damage type or critical dice.
      const [base,...riders]=weaponDamage.split(/\s*\+\s*(?=\d*d\d+)/i);
      if(riders.length>8)throw new RangeError("Too many weapon damage riders");
      const type=typedDamage(base,getWeaponDamageType(weaponItem));
      const item=weaponItem as (typeof weaponItem & {magical?:boolean;isMagic?:boolean})|null;
      const magic=!!(enabled&&(bonus||missile.magical||missile.isMagic||/\bmagical\b/i.test(missile.properties??"")))||
        !item&&legacy&&sheet.levels.monk>=6||!!item&&(!item.requiresAttunement||item.attuned)&&
        !!(item.magicBonus||item.magical||item.isMagic||/\bmagical\b/i.test(item.properties??""));
      const parts:Part[]=[{name:weapon,dice:base,type,magic}];
      for(const dice of riders)parts.push({name:weapon+" rider",dice,type:typedDamage(dice,type),magic});
      if(!vision?.objectTarget&&sheet.levels.paladin>=11&&!rangedAttack&&(weaponItem||rules.edition==="2024"))
        parts.push({name:rules.edition==="2024"?"Radiant Strikes":"Improved Divine Smite",dice:"1d8",type:"radiant",magic:true});
      const adjacent=companionPositions.some(c=>companionHexDistance(c.position,enemy.position)<=1);
      if(!vision?.objectTarget && sheet.sneakDice && !sneakUsed && hit.mode!=="low" &&
         (hit.mode==="high"||adjacent) && (isRanged||/finesse|rapier|dagger|shortsword|scimitar|whip/.test(tags))){
        parts.push({name:"Sneak Attack",dice:sheet.sneakDice+"d6",type,magic});
        sneakUsed=true;
      }
      if((input.playerIsRaging||blocked.has("rage")) && mods.ability==="STR" && (!rangedAttack||rules.edition==="2024"))
        mods.damage.push({name:"Rage",value:sheet.levels.barbarian>=16?4:sheet.levels.barbarian>=9?3:2});
      // The Inn can target destructible webbing. Creature-only riders
      // do not attach to an object. Weapon damage riders still apply.
      if(!vision?.objectTarget)for(const key of blocked){
        const rider=BUFF_REGISTRY[key]?.effects.extraDamageOnHit;
        if(rider) parts.push({...rider,magic:true,name:BUFF_REGISTRY[key].name});
      }
      const marks=new Set<string>();
      for(const condition of enemy.conditions){
        if(condition.duration===0||condition.source!==character.id||marks.has(condition.id)||
          !["hex","hunters_mark"].includes(condition.id)) continue;
        marks.add(condition.id);
        parts.push({name:condition.name,dice:"1d6",magic:true,type:condition.id==="hex"?"necrotic":rules.edition==="2024"?"force":type});
      }
      const greatWeapon=sheet.style==="great weapon fighting"&&!rangedAttack&&twoHanded;
      const savage=hit.critical&&!rangedAttack&&weaponItem&&sheet.halfOrc&&input.edition==="2014"?1:0;
      const brutal=hit.critical&&!rangedAttack&&weaponItem&&input.edition==="2014"?
        [9,13,17].filter(level=>sheet.levels.barbarian>=level).length:0;
      // A silvered launcher does not silver its ammunition.
      const source=isRanged&&!throwable?missile:item;
      const silvered=legacy&&source&&((source as {silvered?:boolean}).silvered===true||
        /\bsilvered\b/i.test([source.name,source.properties].join(" ")));
      const options={critical:hit.critical,flat:mods.damage,greatWeapon,savage,brutal,...(silvered?{silvered:true}:{})};
      if(applyDamage){
        ({hp,temporaryHp}=applyDamage(rulesRoll,parts,options,!rangedAttack&&(!!weaponItem||rules.edition==="2024")));
      }else{
        const damage=rulesRoll.damage(parts,enemy,options);
        hp=Math.max(0,enemy.currentHp-damage.hpLoss);
        temporaryHp=damage.temporaryHp;
        if(!hp) rulesRoll.events.push({kind:"effect",message:enemy.name+" is defeated!"});
      }
    }
    return {...(trackLoading?{loadingShot:true as const}:{}),melee:!rangedAttack,hit:hit.hit,events:rulesRoll.events,enemyId:enemy.id,hp,temporaryHp,sneakUsed,spent,
      remaining:spent?0:attacks-attacksUsed,round:input.round,slot:input.slot};
}
