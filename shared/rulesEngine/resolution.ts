import type {HeroismPoolChoice} from "./innHeroism";
import {freedomProtected,magicalBinding} from "./innFreedom";
import { BUFF_REGISTRY } from "../data/buffRegistry";
import { DAMAGE_TYPES, resolveDamage, type DamageTypeId } from "../damageTypes";

export type Die = (sides:number)=>number;
export type Rules = {edition:"2014"|"2024"; flanking:boolean; autoDodge:boolean; showDice:boolean};
export const defaults:Rules={edition:"2014",flanking:true,autoDodge:true,showDice:true};
export type Status={spellLevel?:number;mageArmorAC?:number;elapsedMs?:number;images?:number;heroismPoints?:number;heroismTemp?:true;heroismChoice?:HeroismPoolChoice;id:string;name:string;source:string;duration:number;revivalPenalty?:number};
export type Defense={
  resistances?:string[];immunities?:string[];vulnerabilities?:string[];specialResistances?:string[];
  conditions?:Status[]; temporaryHp?:number;
};
export type Part={name:string;dice:string;type:string;magic?:boolean};
export type Modifier={name:string;value:number};
type Roll={kind:"roll";name:string;sides:number;faces:number[];kept:number;bonus:number;total:number;
  reroll?:{source:"Halfling Lucky";index:number;from:1;to:number}};
type Event=Roll|{kind:"attack"|"reaction"|"damage"|"save"|"absorb"|"effect";message:string};
export type Trace=Event[];
export function describe(e:Event) {
  if(e.kind!=="roll") return e.message;
  return e.name+" d"+e.sides+" ["+e.faces.join(", ")+"]"+(e.faces.length>1&&e.sides===20?" → "+e.kept:"")+
    (e.bonus?" "+signed(e.bonus):"")+" = "+e.total;
}
function signed(n:number){return n<0?String(n):"+"+n}
export function damageType(label:string, fallback="bludgeoning") {
  const value=label.toLowerCase();
  return DAMAGE_TYPES.find(t=>value.includes(t)) ??
    (/bow|arrow|bite|spear|dagger|rapier|pierc|shortsword|javelin|dart|pike|lance/.test(value)?"piercing":
    /axe|sword|claw|scimitar|glaive|halberd|whip/.test(value)?"slashing":fallback);
}
const statusKey=(c:Status)=>c.id.toLowerCase().replace(/[ -]/g,"_");
export function heroismProtected(list:Status[]){
  return list.some(c=>c.id==="heroism"&&c.duration>0&&Number.isSafeInteger(c.heroismPoints)&&c.heroismPoints!>=0);
}
export function active(list:Status[]=[]){
  const freedom=freedomProtected(list);
  const effects=new Set(list.filter(c=>c.duration!==0&&(!freedom||!magicalBinding(c))).map(statusKey));
  // Existing fear remains on its original clock while Heroism suppresses it.
  if(effects.has("frightened")&&heroismProtected(list))effects.delete("frightened");
  return effects;
}
export function validRevivalPenalty(value:number|undefined){
  return value!==undefined&&Number.isInteger(value)&&value>=1&&value<=4?value:0;
}
export function revivalPenalty(list:readonly Status[]=[]){
  let penalty=0;
  for(const status of list)if(status.id==="raise_dead"&&status.duration!==0)
    penalty=Math.max(penalty,validRevivalPenalty(status.revivalPenalty));
  return penalty;
}

// 2014 Protection from Poison is not advantage on all saves or even
// every Constitution save. The effect must threaten the poisoned condition.
// Poison damage resistance is independent and handled by damage().
export function poisonSaveAdvantage(rules:Pick<Rules,"edition">,list:Status[],condition?:string,poisonDamage=false){
  if(rules.edition!=="2014")return;
  const ids=active(list);
  if(condition==="poisoned"&&ids.has("protection_from_poison"))return "Protection from Poison";
  if((condition==="poisoned"||poisonDamage)&&ids.has("antitoxin"))return "Antitoxin";
}

function spendAttackEffect(list:Status[]=[],key:string){
  // Defense and reaction views copy the array but share the status objects.
  // All overlapping instances applied to this one roll expire together.
  for(const c of list)if(statusKey(c)===key)c.duration=0;
}
export function cannotAct(ids:Set<string>){
  return ["unconscious","incapacitated","stunned","paralyzed","petrified","hold_person"].some(key=>ids.has(key));
}
export function tick(list:Status[]){
  return list.filter(c=>c.duration!==1&&c.duration!==0).map(c=>c.duration>0?{...c,duration:c.duration-1}:c);
}
export function extraAC(list:Status[]=[]){
  let n=0;
  for(const key of active(list)) if(["shield","shield_of_faith","haste","slow"].includes(key)) n+=BUFF_REGISTRY[key]?.effects.acBonus??0;
  return n;
}
export function effectiveAC(base:number,list:Status[]=[],mageBase=base){
  const ids=active(list);
  const total=(ids.has("mage_armor")?Math.max(base,mageBase,...list.filter(s=>s.id==="mage_armor"&&s.duration!==0).map(s=>s.mageArmorAC??0)):base)+extraAC(list);
  const armored=total+Number(ids.has("dual_wielder"));
  return ids.has("barkskin")?Math.max(16,armored):armored;
}
export type Attack={
  actor:string;target:string;weapon:string;ac:number;mods:Modifier[];
  attacker?:Status[];defender?:Status[];close:boolean;advantages?:string[];disadvantages?:string[];
  feralSenses?:boolean;elusive?:boolean;sunlightSensitivity?:boolean;mountedCombatant?:boolean;halflingLucky?:boolean;
  inspire?:(needed:number)=>number;parry?:()=>void;castShield?:()=>boolean;attackerSees?:boolean;defenderSees?:boolean;fearVisible?:boolean;
  mageBase?:number;cover?:0|2|5;criticalAt?:number;reaction?:"shield"|"uncanny_dodge";ignoresBlur?:boolean;
};
export type DamageOptions={silvered?:boolean;reduce?:(amount:number)=>number;greatWeapon?:boolean;savage?:number;brutal?:number;onDamage?:(type:string)=>void;critical?:boolean;half?:boolean;uncanny?:boolean;flat?:Modifier[]};
export function createResolver(die:Die, rules:Rules=defaults) {
  const events:Trace=[];
  function roll(name:string,sides:number,count=1,bonus=0,mode:"high"|"low"|"sum"="sum",halflingLucky=false){
    if(!Number.isInteger(count)||count<1||count>200||!Number.isInteger(sides)||sides<2||sides>1000) throw Error("Invalid dice");
    function face(){
      const n=die(sides);
      if(!Number.isInteger(n)||n<1||n>sides) throw Error("Invalid die face");
      return n;
    }
    const faces=Array.from({length:count},face);
    const one=halflingLucky&&rules.edition==="2014"&&sides===20?faces.indexOf(1):-1;
    let reroll:Roll["reroll"];
    if(one>=0){
      // Replace only one die before applying advantage or disadvantage.
      // A replacement 1 is final, even when the other original die was 1.
      const to=face();
      faces[one]=to;
      reroll={source:"Halfling Lucky",index:one,from:1,to};
      name+=" · Halfling Lucky (1 → "+to+")";
    }
    const kept=mode==="high"?Math.max(...faces):mode==="low"?Math.min(...faces):faces.reduce((a,b)=>a+b,0);
    const event:Roll={kind:"roll",name,sides,faces,kept,bonus,total:kept+bonus,...(reroll?{reroll}:{})};
    events.push(event);
    return event;
  }
  function check(name:string,mods:Modifier[],ids:Set<string>,advantages:string[],disadvantages:string[],save=false,halflingLucky=false){
    const adv=advantages.length>0, dis=disadvantages.length>0;
    const mode=adv===dis?"sum":adv?"high":"low";
    const parts=[...mods];
    for(const key of ids){
      const buff=BUFF_REGISTRY[key];
      if(key==="bless"||key==="bane"){
        parts.push({name:buff.name,value:(key==="bane"?-1:1)*roll(buff.name,4).kept});
      } else {
        const bonus=save?buff?.effects.savingThrowBonus:buff?.effects.attackBonus;
        if(bonus && key!=="true_strike"&&!(rules.edition==="2014"&&(key==="slow"||key==="resistance_cantrip"))) parts.push({name:buff.name,value:bonus});
      }
    }
    const why=[adv?"advantage ("+advantages.join(", ")+")":"",dis?"disadvantage ("+disadvantages.join(", ")+")":"",adv&&dis?"cancelled":""].filter(Boolean);
    const components=parts.filter(p=>p.value).map(p=>p.name+" "+signed(p.value));
    const result=roll([name,...why,...components].join(" · "),20,mode==="sum"?1:2,parts.reduce((n,p)=>n+p.value,0),mode,halflingLucky);
    return {...result,mode};
  }
  function revivalMods(mods:Modifier[],list:Status[]|undefined){
    const penalty=rules.edition==="2014"?revivalPenalty(list):0;
    return penalty?[...mods,{name:"Raise Dead",value:-penalty}]:mods;
  }
  function attack(a:Attack){
    const own=active(a.attacker), target=active(a.defender);
    if(rules.edition==="2014"&&a.fearVisible===false)own.delete("frightened");
    const good=[...(a.advantages??[])],bad=[...(a.disadvantages??[])];
    if(rules.edition==="2014"){
      if(a.sunlightSensitivity)bad.push("Sunlight Sensitivity");
      if(a.mountedCombatant)good.push("Mounted Combatant");
    }
    const unseen=(s:Set<string>)=>!s.has("faerie_fire")&&["invisible","invisibility","greater_invisibility"].some(k=>s.has(k));
    const attackerSees=a.attackerSees??(!own.has("blinded")&&!own.has("blindness")&&!unseen(target));
    const defenderSees=a.defenderSees??(!target.has("blinded")&&!target.has("blindness")&&!unseen(own));
    // Alert removes only the unseen attacker's advantage. It never grants
    // the sight needed for Dodge, Uncanny Dodge or a parry.
    if(!defenderSees&&!(rules.edition==="2014"&&target.has("alert")))good.push("unseen attacker");
    const feral=!attackerSees&&rules.edition==="2014"&&a.feralSenses;
    if(!attackerSees&&!feral)bad.push("unseen target");
    for(const key of ["prone","restrained","poisoned","frightened","disoriented"]) if(own.has(key)) bad.push(key);
    for(const key of ["restrained","stunned","paralyzed","hold_person","petrified","unconscious"]) if(target.has(key)) good.push(key);
    if(target.has("faerie_fire")&&attackerSees) good.push("faerie fire");
    if(target.has("prone")) (a.close?good:bad).push("prone target");
    if(target.has("blur")&&attackerSees&&!a.ignoresBlur) bad.push("blur");
    if(target.has("dodge")&&!cannotAct(target)&&defenderSees&&!target.has("restrained")&&!target.has("grappled")) bad.push("dodge");
    if(own.has("true_strike")) good.push("true strike");
    const guided=rules.edition==="2014"&&target.has("guiding_bolt");
    const mocked=rules.edition==="2014"&&own.has("vicious_mockery");
    if(guided)good.push("Guiding Bolt");
    if(mocked)bad.push("Vicious Mockery");
    const elusive=rules.edition==="2014"&&a.elusive&&!cannotAct(target)&&good.length>0;
    if(elusive)good.length=0;
    const title=a.actor+" · "+a.weapon+" → "+a.target+(feral?" · Feral Senses":"")+(elusive?" · Elusive":"");
    const test=check(title,revivalMods(a.mods,a.attacker),own,good,bad,false,a.halflingLucky);
    // The roll itself consumes these effects, even on cancellation or a miss.
    if(guided)spendAttackEffect(a.defender,"guiding_bolt");
    if(mocked)spendAttackEffect(a.attacker,"vicious_mockery");
    const ac=effectiveAC(a.ac,a.defender,a.mageBase)+(a.cover??0);
    const naturalCrit=test.kept>=(a.criticalAt??20);
    if(!naturalCrit&&test.kept!==1&&test.total<ac&&a.inspire)test.total+=a.inspire(ac-test.total);
    let hit=naturalCrit||(test.kept!==1&&test.total>=ac);
    let reaction:Attack["reaction"];
    const canReact=hit&&!cannotAct(target)&&!target.has("no_reactions")&&!target.has("slow")&&!target.has("surprised");
    const canShield=canReact&&!naturalCrit&&test.total<ac+5&&!target.has("shield");
    const canDodge=canReact&&defenderSees;
    const parried=!!a.parry&&canReact&&defenderSees&&!naturalCrit&&test.total<ac+2;
    if(parried){
      a.parry!();
      hit=false;
      events.push({kind:"reaction",message:a.target+" · Parry raises AC to "+(ac+2)});
    }else if(canShield&&(a.reaction==="shield"||a.castShield?.())){
      reaction="shield"; hit=false;
      events.push({kind:"reaction",message:"Shield interrupts the hit · AC "+ac+" → "+(ac+5)});
    } else if(a.reaction==="uncanny_dodge"&&rules.autoDodge&&canDodge) reaction="uncanny_dodge";
    const critical=hit&&(naturalCrit||(a.close&&["paralyzed","unconscious","hold_person"].some(k=>target.has(k))));
    events.push({kind:"attack",message:title+" · "+test.total+" vs AC "+(ac+(parried?2:reaction==="shield"?5:0))+
      (a.cover?" (cover +"+a.cover+")":"")+" · "+(critical?"CRITICAL":hit?"HIT":"MISS")});
    return {hit,critical,reaction,mode:test.mode,ac,total:test.total,
      canShield:canShield&&!reaction&&!parried,canDodge:canDodge&&!reaction&&!parried};
  }
  // The Inn spends Resistance after other modifiers, before Inspiration,
  // and only when a d4 can still turn a failure into a success. The
  // defense projections share status objects with the live actors.
  function resistance(list:Status[],needed:number){
    if(rules.edition!=="2014"||needed<1||needed>4)return 0;
    for(let i=list.length-1;i>=0;i--){
      const effect=list[i];
      if(effect.duration===0||statusKey(effect)!=="resistance_cantrip")continue;
      effect.duration=0;
      return roll("Resistance",4).total;
    }
    return 0;
  }
  function save(name:string,key:string,bonus:number,dc:number,list:Status[]=[],cover=0,advantage?:string,inspire?:(needed:number)=>number,halflingLucky=false){
    const ids=active(list);
    if(["str","dex"].includes(key)&&["unconscious","paralyzed","hold_person","stunned","petrified"].some(k=>ids.has(k))){
      events.push({kind:"save",message:name+" · "+key+" save automatically fails"});
      return false;
    }
    const good:string[]=[],bad:string[]=[];
    if(advantage)good.push(advantage);
    if(rules.edition==="2014"&&key==="wis"&&ids.has("beacon_of_hope"))good.push("Beacon of Hope");
    if((key==="str"||key==="dex")&&ids.has("armor_penalty"))bad.push("untrained armor");
    if(key==="dex"){
      if(ids.has("restrained")) bad.push("restrained");
      if(ids.has("haste")) good.push("haste");
      if(ids.has("dodge")&&!cannotAct(ids)&&!ids.has("restrained")&&!ids.has("grappled")) good.push("dodge");
    }
    if(key==="str"&&ids.has("rage")) good.push("rage");
    const mods=[{name:key.toUpperCase(),value:bonus},{name:"cover",value:key==="dex"?cover:0}];
    if(rules.edition==="2014"&&key==="dex"&&ids.has("slow"))mods.push({name:"Slow",value:-2});
    const test=check(name+" save",revivalMods(mods,list),ids,good,bad,true,halflingLucky);
    test.total+=resistance(list,dc-test.total);
    if(inspire&&test.total<dc)test.total+=inspire(dc-test.total);
    const passed=test.total>=dc;
    events.push({kind:"save",message:name+" · "+test.total+" vs DC "+dc+" · "+(passed?"saved":"failed")});
    return passed;
  }
  function damage(parts:Part[],defense:Defense,options:DamageOptions={}){
    const ids=active(defense.conditions);
    const resistances=[...(defense.resistances??[])],immunities=[...(defense.immunities??[])],vulnerabilities=[...(defense.vulnerabilities??[])];
    for(const id of ids){
      const effects=BUFF_REGISTRY[id]?.effects;
      if(id==="stoneskin"&&rules.edition==="2014") resistances.push("nonmagical");
      else resistances.push(...(effects?.resistances??[]));
      immunities.push(...(effects?.immunities??[]));
      vulnerabilities.push(...(effects?.vulnerabilities??[]));
    }
    if(ids.has("petrified")) resistances.push(...DAMAGE_TYPES);
    // Round once per damage type unless a defense distinguishes its sources.
    function resolve(packet:{type:DamageTypeId;amount:number;isMagical:boolean}){
      return resolveDamage({...packet,source:"combat"},resistances as DamageTypeId[],immunities as DamageTypeId[],
        vulnerabilities as DamageTypeId[],defense.specialResistances);
    }
    const groups=new Map<string,{type:DamageTypeId;amount:number;isMagical:boolean}>();
    parts.forEach((p,i)=>{
      const type=damageType(p.type) as DamageTypeId;
      const profile=resolve({type,amount:0,isMagical:!!p.magic});
      const key=type+" "+(profile.modifierReason??"normal");
      const packet=groups.get(key)??{type,amount:0,isMagical:!!p.magic};
      const parsed=p.dice.trim().match(/^(?:(\d*)d(\d+)|([+-]?\d+))(?:\s*([+-])\s*(\d+))?/i);
      if(!parsed) throw new RangeError("Unsupported damage expression "+p.dice);
      const flat=i===0?(options.flat??[]).filter(m=>m.value):[];
      const bonus=Number(parsed[3]??0)+(parsed[4]==="-"?-1:1)*Number(parsed[5]??0)+flat.reduce((n,m)=>n+m.value,0);
      if(!Number.isSafeInteger(bonus))throw new RangeError("Invalid damage modifier");
      const name=[p.name,...flat.map(m=>m.name+" "+signed(m.value))].join(" · ");
      if(parsed[2]){
        const sides=+parsed[2],extra=i===0&&options.critical?(options.savage??0)+(options.brutal??0):0;
        const result=roll(name+(extra&&options.savage?" · Savage Attacks":"")+(extra&&options.brutal?" · Brutal Critical":""),sides,Number(parsed[1]||1)*(options.critical?2:1)+extra,bonus);
        packet.amount+=result.total;
        if(i===0&&options.greatWeapon){
          for(const face of result.faces)if(face<=2){
            const replacement=rules.edition==="2024"?3:roll("Great Weapon Fighting",sides).total;
            packet.amount+=replacement-face;
            events.push({kind:"effect",message:"Great Weapon Fighting · "+face+" → "+replacement});
          }
        }
      }
      else { packet.amount+=bonus; events.push({kind:"effect",message:name+" = "+bonus}); }
      groups.set(key,packet);
    });
    let total=0;
    for(const packet of groups.values()){
      packet.amount=Math.max(0,packet.amount);
      if(options.reduce)packet.amount=options.reduce(packet.amount);
      if(options.half) packet.amount=Math.floor(packet.amount/2);
      if(options.uncanny&&packet.amount>0){
        packet.amount=Math.floor(packet.amount/2);
        events.push({kind:"reaction",message:"Uncanny Dodge halves "+packet.type+" to "+packet.amount});
      }
      const result=resolve(packet);
      if(result.finalAmount>0)options.onDamage?.(packet.type);
      total+=result.finalAmount;
      events.push({kind:"damage",message:packet.type+" "+packet.amount+(options.half?" after save":"")+" · "+(result.modifierReason??"normal")+" → "+result.finalAmount});
    }
    const temp=defense.temporaryHp??0, absorbed=Math.min(temp,total);
    events.push({kind:"absorb",message:total+" damage · "+absorbed+" absorbed · "+(total-absorbed)+" HP lost"});
    return {total,hpLoss:total-absorbed,temporaryHp:temp-absorbed};
  }
  function concentration(name:string,damage:number,hp:number,bonus:number,list:Status[]){
    if(hp<=0||cannotAct(active(list))) return false;
    const dc=Math.max(10,Math.floor(damage/2));
    return damage<=0||save(name+" concentration","con",bonus,rules.edition==="2024"?Math.min(30,dc):dc,list);
  }
  function deathRoll(name:string,list:Status[],halflingLucky=false){
    const ids=active(list);
    const advantage=rules.edition==="2014"&&ids.has("beacon_of_hope")?["Beacon of Hope"]:[];
    return check(name+" · Death save",revivalMods([],list),ids,advantage,[],true,halflingLucky);
  }
  function hasBeacon(list:Status[]){
    return rules.edition==="2014"&&active(list).has("beacon_of_hope");
  }
  function healing(name:string,sides:number,count:number,bonus:number,list:Status[]){
    if(!hasBeacon(list))return Math.max(0,roll(name,sides,count,bonus).total);
    const total=Math.max(0,sides*count+bonus);
    events.push({kind:"effect",message:"Beacon of Hope · "+name+" · "+total+" HP"});
    return total;
  }
  return {events,attack,save,damage,concentration,roll,deathRoll,resistance,hasBeacon,healing};
}

export function grapplePenalty(edition:Rules["edition"],conditions:Status[],target:string){
  return edition==="2024"&&conditions.some(c=>c.id==="grappled"&&c.duration!==0&&c.source!==target)?["grappled"]:[];
}
