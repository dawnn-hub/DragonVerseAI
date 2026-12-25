import {innHalflingLucky,pipId} from "./innHalflingLucky";
import {loseHeroismPool} from "./innHeroism";
import {wardDeath} from "./innDeathWardHit";
import {lifeLevel,preserveOption,restoreLife} from "./lifeDomain";
import {dying} from "./firstAid";
import {spellBudget} from "@shared/rulesEngine/casting";
import {componentFailure} from "@shared/rulesEngine/components";
import {getRacialTraits,type Character,type CharacterProficiencies} from "@shared/schema";
import {resolveCharacter} from "@shared/rulesEngine/character";
import type {Battle,FeatureOption,Frame,Command} from "@shared/rulesEngine/battle";
import {active,cannotAct,heroismProtected,type createResolver,type Status} from "@shared/rulesEngine/resolution";
import {coverBetween} from "@shared/rulesEngine/cover";
import {hexDistance} from "@shared/combatAI";
import {getAbilityMod,getProficiencyBonus} from "@shared/combatStats";
import {MONSTER_REGISTRY} from "@shared/innMonsters";
import {SPELL_TO_BUFF_MAP} from "@shared/data/buffRegistry";
import {innParty} from "@shared/innParty";
import {sees,observer,syncCourage,courage} from "./battleVision";

type Engine=ReturnType<typeof createResolver>;
type Actor=Frame["party"][number];
const log=(r:Engine,message:string)=>r.events.push({kind:"effect",message});
const spent=(b:Battle,key:string)=>b.resources?.features?.[key]??0;
function spend(b:Battle,key:string,n=1){
  const res=b.resources??={wind:false,rages:0,lay:0};
  (res.features??={})[key]=spent(b,key)+n;
}
const feet=(b:Battle,a:Pick<Actor,"position">)=>5*hexDistance(b.position,a.position);
const name=(b:Battle,id:string)=>b.initiative.combatants.find(a=>a.id===id)?.name??id;
const adjacent=(b:Battle,a:Pick<Actor,"position">,range:number)=>
  feet(b,a)<=range&&coverBetween(b,b.position,a.position)!=="total";
const monster=(b:Battle,a:Actor)=>MONSTER_REGISTRY[b.monsters.find(m=>m.id===a.id)!.template];
const canHear=(b:Battle,a:Pick<Actor,"position"|"conditions">,range:number)=>
  adjacent(b,a,range)&&!active(a.conditions).has("deafened")&&!active(a.conditions).has("silenced")&&!active(b.frame.conditions).has("silenced");
const allies=(b:Battle)=>[observer(b),...b.frame.party];
const spells=new Set(Object.values(SPELL_TO_BUFF_MAP));
const isSpell=(s:Status)=>s.duration!==0&&spells.has(s.id)&&!s.source.startsWith("inn-boss:");
function turnTargets(b:Battle){
  return b.frame.enemies.filter(a=>a.currentHp&&monster(b,a).type==="undead"&&feet(b,a)<=30&&
    (canHear(b,a,30)||sees(b,a,observer(b))));
}

export function divineOptions(hero:Character,b:Battle):FeatureOption[]{
  const sheet=resolveCharacter(hero),{fighter,bard,cleric,paladin}=sheet.levels;
  const legacy=b.rules.edition==="2014",cha=getAbilityMod(sheet.hero.cha),uses=Math.max(1,cha);
  const result:FeatureOption[]=[];
  function add(id:string,label:string,cost:FeatureOption["cost"],limit?:number,reason?:string){
    const left=limit==null?null:Math.max(0,limit-spent(b,id.split(":")[0]));
    result.push({id:"divine:"+id,label:label+(left==null?"":" ("+left+")"),cost,reason:left===0?"Rest required":reason});
  }
  // Fallen allies aren't selectable through the usual enemy spell picker.
  // This shortcut is still an ordinary cast, including Slow and Counterspell.
  if(legacy&&hero.spells&&b.frame.party.some(a=>dying(b,a.id))){
    const {book}=spellBudget(hero,"2014"),meta=b.effects?.["arcane:metamagic"];
    const knows=[...book.cantripsKnown??[],...book.known??[]].some(entry=>{
      const label=typeof entry==="string"?entry:(entry as {name?:string})?.name;
      return typeof label==="string"&&/^spare[-_ ]+the[-_ ]+dying$/i.test(label.trim());
    });
    if(knows)for(const a of b.frame.party){
      if(!dying(b,a.id)||b.summons?.ids.includes(a.id))continue;
      const range=meta===2?30:5;
      const reason=feet(b,a)>range?"Move within "+range+" ft":!adjacent(b,a,range)?"Total cover":
        componentFailure(hero,b,"spare the dying",{subtle:meta===4});
      add("spare:"+a.id,"Spare the Dying · "+name(b,a.id),meta===1?"Bonus":"Action",undefined,reason);
    }
  }
  if(fighter>=9)add("indomitable",b.effects?.indomitable?"Cancel Indomitable":"Indomitable · next failed save","Free",1+Number(fighter>=13)+Number(fighter>=17));
  if(legacy&&paladin){
    add("divineSense","Divine Sense","Action",Math.max(0,1+cha));
    if(paladin>=14)for(const a of allies(b)){
      if(!adjacent(b,a,5)||b.deathSaves?.[a.id]?.dead)continue;
      a.conditions.forEach((s,i)=>{
        if(isSpell(s))add("cleansingTouch:"+a.id+":"+i,"End "+s.name+" · "+name(b,a.id),"Action",uses);
      });
    }
  }
  if(legacy&&cleric>=2){
    add("channelDivinity","Turn Undead","Action",1+Number(cleric>=6)+Number(cleric>=18),
      active(b.frame.conditions).has("silenced")?"Silenced":!turnTargets(b).length?"No undead in range":undefined);
    if(lifeLevel(hero,b))result.push(preserveOption(hero,b,cleric,1+Number(cleric>=6)+Number(cleric>=18)-spent(b,"channelDivinity")));
    if(cleric>=10)add("divineIntervention","Divine Intervention · Mass Heal","Action",1);
  }
  if(bard){
    for(const a of b.frame.party)if(a.currentHp&&canHear(b,a,60))
      add("bardicInspiration:"+a.id,"Inspire "+name(b,a.id),"Bonus",uses,active(a.conditions).has("bardic_inspiration")?"Already inspired":undefined);
    if(legacy&&bard>=6)add("countercharm","Countercharm","Action",undefined,active(b.frame.conditions).has("silenced")?"Silenced":undefined);
  }
  return result;
}

export function divineFeature(hero:Character,b:Battle,id:string,r:Engine,
  allocation?:Extract<Command,{kind:"feature"}>["allocation"]){
  const option=divineOptions(hero,b).find(o=>o.id===id);
  if(!option||option.reason)throw new RangeError("Divine or bard feature unavailable");
  const [,key,target,index]=id.split(":"),f=b.frame;
  const {levels:{cleric,bard},hero:pc}=resolveCharacter(hero);
  if(option.preserveLife){
    restoreLife(hero,b,r,option.preserveLife,allocation);
    spend(b,"channelDivinity");
    return;
  }
  if(key==="indomitable"){
    const e=b.effects??={};
    e.indomitable=e.indomitable?0:1;
    log(r,e.indomitable?"Indomitable · reroll the next failed save":"Indomitable cancelled");
    return;
  }
  if(key==="countercharm"){
    f.conditions=f.conditions.filter(c=>c.id!=="countercharm");
    f.conditions.push({id:key,name:"Countercharm",duration:-1,source:hero.id});
    log(r,"Countercharm · fear and charm save advantage until end of next turn");
    (b.effects??={}).countercharm=b.round;
    return;
  }
  if(key==="divineIntervention"){
    const success=cleric>=20||r.roll("Divine Intervention · need "+cleric+" or lower",100).total<=cleric;
    spend(b,key,success?7:1);
    if(!success){log(r,"Divine Intervention failed · retry after long rest");return;}
    let pool=700;
    const party=innParty(b.levels[0]);
    for(const a of allies(b)){
      if(!adjacent(b,a,60)||!sees(b,observer(b),a)||b.deathSaves?.[a.id]?.dead)continue;
      const ally=f.party.find(x=>x.id===a.id);
      // Summoned fey have a combat maximum but no entry in the Inn's hireling roster.
      const max=ally?b.initiative.combatants.find(t=>t.id===ally.id)?.maxHp??
        party.find(p=>"companion-"+p.id===ally.id)!.maxHp:b.maxHp;
      const gain=Math.min(pool,Math.max(0,max-(ally?ally.currentHp:f.hp)));
      if(ally)ally.currentHp+=gain;else f.hp+=gain;
      if(gain&&b.deathSaves)delete b.deathSaves[a.id];
      pool-=gain;
      for(let i=a.conditions.length-1;i>=0;i--)if(["blinded","deafened","blindness"].includes(a.conditions[i].id))a.conditions.splice(i,1);
      log(r,"Divine Intervention · Mass Heal · "+name(b,a.id)+" +"+gain+" HP");
    }
    return;
  }
  spend(b,key);
  if(key==="bardicInspiration"){
    const die=bard>=15?12:bard>=10?10:bard>=5?8:6;
    const a=f.party.find(x=>x.id===target)!;
    a.conditions.push({id:"bardic_inspiration",name:"Bardic Inspiration d"+die,duration:100,source:hero.id});
    (b.effects??={})["inspire:"+a.id]=die;
    log(r,name(b,a.id)+" gains Bardic Inspiration d"+die);
  }else if(key==="divineSense"){
    const results=f.enemies.filter(a=>a.currentHp&&adjacent(b,a,60)&&["undead","fiend","celestial"].includes(monster(b,a).type));
    log(r,"Divine Sense · "+(results.map(a=>monster(b,a).type+" at "+a.position.q+","+a.position.r).join(" · ")||"nothing detected"));
  }else if(key==="cleansingTouch"){
    const a=allies(b).find(x=>x.id===target)!;
    const [spell]=a.conditions.splice(Number(index),1);
    loseHeroismPool(b,a.id,spell);
    if(f.focus&&SPELL_TO_BUFF_MAP[f.focus.spellName.toLowerCase()]===spell.id&&
       ![...allies(b),...f.enemies,...b.mountWards??[]].some(x=>x.conditions.some(c=>c.id===spell.id&&c.source===hero.id)))delete f.focus;
    log(r,"Cleansing Touch · ended "+spell.name+" on "+name(b,a.id));
  }else if(key==="channelDivinity"){
    const dc=8+getProficiencyBonus(pc.level)+getAbilityMod(pc.wis);
    const cr=cleric>=17?4:cleric>=14?3:cleric>=11?2:cleric>=8?1:cleric>=5?0.5:-1;
    for(const a of turnTargets(b)){
      const m=monster(b,a);
      if(r.save(m.name,"wis",m.savingThrows?.wis??getAbilityMod(m.abilityScores.wis),dc,a.conditions,0,
        m.specialAbilities?.some(x=>x.name==="Turn Resistance")?"Turn Resistance":undefined))continue;
      if(m.challengeRating<=cr){
        if(wardDeath(b,a,r,"Destroy Undead"))continue;
        a.currentHp=0;
        log(r,"Destroy Undead · "+m.name+" destroyed");
      }else{
        a.conditions=a.conditions.filter(c=>c.source!=="turn-undead");
        for(const id of ["turned","no_reactions"])a.conditions.push({id,name:"Turn Undead",source:"turn-undead",duration:10});
        log(r,m.name+" turned for up to ten rounds or until damaged");
      }
    }
  }
}

export function inspiration(b:Battle,a:Actor,r:Engine){
  return (needed:number)=>{
    const key="inspire:"+a.id,die=b.effects?.[key]??0;
    if(needed<1||needed>die||!active(a.conditions).has("bardic_inspiration"))return 0;
    a.conditions=a.conditions.filter(c=>c.id!=="bardic_inspiration");
    delete b.effects![key];
    return r.roll(name(b,a.id)+" · Bardic Inspiration",die).total;
  };
}

// A living mount is a friendly creature even when the paladin has dismounted.
// Its current position, not the rider's, determines aura range and cover.
export function aura(b:Battle,hero:Character,target:string|NonNullable<Battle["mount"]>,r:Engine){
  const {levels:{paladin},hero:pc}=resolveCharacter(hero);
  if(!(paladin>=6)||!b.frame.hp)return 0;
  const ids=active(b.frame.conditions);
  if(ids.has("unconscious")||b.rules.edition==="2024"&&cannotAct(ids))return 0;
  const a=typeof target!=="string"?target:target==="player"?observer(b):b.frame.party.find(x=>x.id===target);
  if(!a||!adjacent(b,a,paladin>=18?30:10))return 0;
  const bonus=Math.max(1,getAbilityMod(pc.cha));
  const label=typeof target==="string"?name(b,target):target.name;
  log(r,"Aura of Protection · "+label+" +"+bonus);
  return bonus;
}

export function partySave(b:Battle,hero:Character,r:Engine,id:string,label:string,stat:string,bonus:number,dc:number,
  list:Status[],cover=0,advantage?:string,condition?:string){
  const ally=b.frame.party.find(x=>x.id===id);
  if(condition==="frightened"&&(ally||id==="player")){
    if(b.rules.edition==="2014"&&heroismProtected(list)){
      log(r,"Heroism · "+label+" immune to frightened");
      return true;
    }
    syncCourage(b,hero);
    if(courage(b,ally??observer(b))){
      log(r,"Aura of Courage · "+label+" immune to frightened");
      return true;
    }
  }
  if((condition==="frightened"||condition==="charmed")&&active(b.frame.conditions).has("countercharm")&&
    !cannotAct(active(b.frame.conditions))&&b.frame.hp&&canHear(b,ally??observer(b),30))advantage="Countercharm";
  if(b.rules.edition==="2014"){
    if(id==="player"&&(condition==="frightened"||condition==="charmed")){
      const traits=[hero.race,hero.subrace].map(s=>s&&getRacialTraits(s));
      if(condition==="frightened"&&traits.some(t=>t&&t.braveHalfling))advantage="Brave";
      if(condition==="charmed"&&traits.some(t=>t&&t.feyAncestry))advantage="Fey Ancestry";
    }
    if(ally&&id===pipId&&condition==="frightened")advantage="Brave";
    if(ally&&id==="companion-lirael-whisper"&&condition==="charmed")advantage="Fey Ancestry";
    if(stat==="wis"){
      // The base save already includes equipment, primary class and sheet
      // proficiencies. Slippery Mind only supplies a missing proficiency.
      const trained=(hero.proficiencies as CharacterProficiencies|null)?.savingThrows?.includes("wis")||
        ["cleric","druid","paladin","warlock","wizard"].includes(hero.class.toLowerCase());
      const level=id==="player"&&!trained&&resolveCharacter(hero).levels.rogue>=15?hero.level:
        ally&&id===pipId?b.levels?.[0]:0;
      if(level>=15){
        bonus+=getProficiencyBonus(level);
        label+=" · Slippery Mind";
      }
    }
  }
  const total=bonus+aura(b,hero,id,r);
  const lucky=innHalflingLucky(b,id,hero);
  if(r.save(label,stat,total,dc,list,cover,advantage,ally?inspiration(b,ally,r):undefined,lucky))return true;
  const fighter=resolveCharacter(hero).levels.fighter;
  if(id!=="player"||!b.effects?.indomitable||!(fighter>=9)||spent(b,"indomitable")>=1+Number(fighter>=13)+Number(fighter>=17))return false;
  if(["str","dex"].includes(stat)&&["unconscious","paralyzed","hold_person","stunned","petrified"].some(k=>active(list).has(k)))return false;
  spend(b,"indomitable");delete b.effects.indomitable;
  return r.save(label+" · Indomitable",stat,total+(b.rules.edition==="2024"?fighter:0),dc,list,cover,advantage,undefined,lucky);
}
