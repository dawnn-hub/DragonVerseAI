import {heroismChoice,heroismEffect} from "./innHeroism";
import {freedomOptions,spendFreedomMovement} from "./innFreedom";
import {freedomProtected} from "@shared/rulesEngine/innFreedom";
import {antitoxinOptions} from "./innAntitoxin";
import {protectionChoices} from "./protectionChoices";
import {escapeSpider,webEscapeOption} from "./webEscape";
import {douseAction,douseOptions} from "./douse";
import {webAttackOptions} from "./webAttack";
import {spiritualOptions,runSpiritual} from "./spiritualWeapon";
import {revivalOptions} from "./innRevivify";
import {guardianMenu} from "./guardianCast";
import {wardOptions} from "./innWards";
import {restorationOptions} from "./innRestoration";
import {divineStrikeOption} from "./divineStrike";
import {dualDefense,secondaryOptions} from "./twoWeapon";
import {nextCast} from "@shared/rulesEngine/casting";
import type {Character} from "@shared/schema";
import {slowLimit,playerSlowed,type Battle,type FeatureOption,type Command} from "@shared/rulesEngine/battle";
import {active,cannotAct,type createResolver} from "@shared/rulesEngine/resolution";
import {divineOptions,divineFeature} from "./divineFeatures";
import {primalOptions,primalFeature} from "./primalFeatures";
import {arcaneOptions,arcaneFeature} from "./arcaneFeatures";
import {scoutOptions,scoutFeature} from "./scoutFeatures";
import {mountFallChoice,chooseMountFall,dismountLandings,mountedCommand} from "./mounted";

const providers=[
  ["arcane:",arcaneOptions,arcaneFeature],["divine:",divineOptions,divineFeature],
  ["primal:",primalOptions,primalFeature],["scout:",scoutOptions,scoutFeature]
] as const;

export function featureOptions(hero:Character,b:Battle,terrain?:Record<string,number>):FeatureOption[]{
  if(b.phase!=="player"||b.smite||!b.frame.hp)return [];
  const choices:FeatureOption[]=providers.flatMap(([,options])=>options(hero,b));
  choices.unshift(...douseOptions(b),...protectionChoices(hero,b));
  choices.push(...antitoxinOptions(b,hero));
  const conditions=active(b.frame.conditions);
  if(b.rules.edition==="2014"&&!b.mount?.riding&&!cannotAct(conditions)&&!conditions.has("prone"))
    choices.push({id:"drop-prone",label:"Drop prone",cost:"Free"});
  const web=webEscapeOption(b);
  if(web)choices.unshift(web);
  choices.push(...freedomOptions(b));
  choices.push(...revivalOptions(hero,b),...wardOptions(hero,b),...spiritualOptions(hero,b,terrain),...restorationOptions(hero,b),...secondaryOptions(hero,b));
  if(dualDefense(hero,b))choices.push({id:"dual-info",label:"Dual Wielder",cost:"Free",reason:"+1 AC while both weapons are held"});
  const strike=divineStrikeOption(hero,b);
  if(strike)choices.push(strike);
  const m=b.mount;
  if(b.rules.edition==="2014"&&m&&(m.stable||m.venom))choices.unshift({
    id:"mount-status",cost:"Free",label:m.name+" · "+m.hp+"/"+m.maxHp+" HP"+(m.stable?" · stable":""),
    reason:m.venom?"Spider venom · paralyzed for "+m.venom+" rounds":"Unconscious · needs healing"
  });
  const fall=mountFallChoice(b);
  if(fall)choices.push(fall,...dismountLandings(b,hero,terrain));
  if(b.rules.edition==="2014"&&b.frame.conditions.some(c=>c.id==="mage_armor"&&c.source===hero.id&&c.duration>0))
    choices.push({id:"dismiss-armor",cost:"Action",label:"Dismiss Mage Armor"});
  const frost=b.frame.conditions.find(c=>c.id==="armor_of_agathys"&&c.source===hero.id&&c.duration>0);
  if(b.rules.edition==="2014"&&frost?.spellLevel&&b.frame.temp)
    choices.push({id:"agathys-info",label:"Armor of Agathys",cost:"Free",
      reason:b.frame.temp+" temporary HP · "+(5*frost.spellLevel)+" cold per melee hit"});
  if(b.rules.edition==="2014"&&b.frame.temp&&b.frame.conditions.some(c=>
    c.id==="false_life"&&c.source===hero.id&&c.duration>0))
    choices.push({id:"false-life-info",label:"False Life",cost:"Free",reason:b.frame.temp+" temporary HP"});
  const heroic=heroismEffect(b,"player");
  if(heroic&&heroic.heroismPoints){
    const poolChoice=heroic.heroismChoice??"auto";
    for(const [choice,label] of [
      ["auto","Keep the larger pool (preserve Armor of Agathys)"],
      ["keep","Keep any pre-existing pool"],
      ["replace","Take the Heroism pool"]
    ] as const)choices.push({id:"heroism:"+choice,cost:"Free",label:"Heroism · "+label,
      reason:choice===poolChoice?"Current preference":undefined});
  }
  const images=b.frame.conditions.find(c=>c.id==="mirror_image"&&c.source===hero.id&&c.duration>0)?.images;
  if(b.rules.edition==="2014"&&images)
    choices.push({id:"dismiss-images",cost:"Action",label:`Dismiss Mirror Image (${images} duplicate${images===1?"":"s"})`});
  const delayed=b.delayedCast;
  if(delayed&&b.rules.edition==="2014"){
    choices.unshift({id:"finish-cast",label:"Finish "+delayed.command.spell,cost:"Action",
      reason:delayed.round===b.round?"Next turn":
        !nextCast("2014",b.frame.casts,false,delayed.command.tier)?"Casting limit reached this turn":undefined});
  }
  if(playerSlowed(b))choices.push({id:"slow-info",cost:"Free",label:"Slow",
    reason:(freedomProtected(b.frame.conditions)?"Speed protected by Freedom of Movement":"Half speed on foot")+
      ", −2 AC and Dexterity saves, no reactions, one action or bonus action, one attack"});
  return choices.map(option=>{
    const reason=option.reason??(b.wild&&/^(divine:channelDivinity|scout:camouflage)/.test(option.id)?"Revert Wild Shape":option.cost==="Bonus"&&b.frame.bonus?"Bonus action spent":
      option.cost==="Action"&&(b.frame.action||b.slots)?"Action spent":undefined);
    const attackBlocked=playerSlowed(b)&&b.attacked&&/^primal:(bite|flurry):/.test(option.id);
    return {...option,reason:reason??slowLimit(b,option.cost)??(attackBlocked?"Slow · one attack per turn":undefined)};
  });
}

export function runFeature(hero:Character,b:Battle,id:string,r:ReturnType<typeof createResolver>,terrain?:Record<string,number>,
  allocation?:Extract<Command,{kind:"feature"}>["allocation"]){
  // Rebuild from the locked sheet. Never trust labels, targets or costs in a saved menu.
  const option=featureOptions(hero,b,terrain).find(item=>item.id===id);
  if(option&&!option.reason&&(id==="heroism:auto"||id==="heroism:keep"||id==="heroism:replace")){
    heroismChoice(b,id==="heroism:keep"?"keep":id==="heroism:replace"?"replace":undefined);
    r.events.push({kind:"effect",message:option.label+" at the start of your next turn"});
    return;
  }
  if(id.startsWith("freedom:")&&option&&!option.reason){
    spendFreedomMovement(b,id,r.events);
    return;
  }
  if(id==="drop-prone"&&option&&!option.reason){
    b.frame.conditions.push({id:"prone",name:"Prone",duration:-1,source:"voluntary"});
    r.events.push({kind:"effect",message:"Dropped prone · no movement spent"});
    return;
  }
  if(id.startsWith("protect:")&&option&&!option.reason){
    const choice=id.slice("protect:".length);
    if(choice==="off")delete b.protect;
    else b.protect=choice;
    r.events.push({kind:"effect",message:option.label});
    return;
  }
  if(id==="escape-spider-web"&&option&&!option.reason){
    if(!escapeSpider(b,hero,r,"player"))throw new RangeError("Cannot escape spider webbing");
    return;
  }
  if(id.startsWith("douse:")&&option&&!option.reason){
    douseAction(b,id,r);
    return;
  }
  if(id.startsWith("spiritual:")&&option&&!option.reason){
    runSpiritual(hero,b,id,r,terrain);
    return;
  }
  if((id==="life:hold"||id==="life:arm")&&option&&!option.reason){
    if(id==="life:hold")(b.effects??={}).holdStrike=1;
    else delete b.effects?.holdStrike;
    r.events.push({kind:"effect",message:id==="life:hold"?"Divine Strike held back":"Divine Strike armed"});
    return;
  }
  if(id.startsWith("mount:")&&option&&!option.reason){
    if(id.startsWith("mount:land:")){
      const [q,s]=id.slice("mount:land:".length).split(",").map(Number);
      mountedCommand(hero,b,{kind:"dismount"},r);
      // The pending edge and paid movement survive reaction pauses.
      b.walk=[{q,r:s}];
      (b.effects??={}).dismountLanding=1;
    }else chooseMountFall(b,id,r.events);
    return;
  }
  if((id==="dismiss-armor"||id==="dismiss-images")&&option&&!option.reason){
    const armor=id==="dismiss-armor";
    b.frame.conditions=b.frame.conditions.filter(c=>c.id!==(armor?"mage_armor":"mirror_image")||c.source!==hero.id);
    b.frame.action=true;
    r.events.push({kind:"effect",message:(armor?"Mage Armor":"Mirror Image")+" dismissed"});
    return;
  }
  const provider=providers.find(([prefix])=>id.startsWith(prefix));
  if(!option||!provider||option.reason)throw new RangeError(option?.reason??"Feature unavailable");
  b.resources??={wind:false,lay:0,rages:0};
  b.resources.features??={};
  b.effects??={};
  provider[2](hero,b,id,r,allocation);
  if(option.cost==="Bonus")b.frame.bonus=true;
  if(option.cost==="Action")b.frame.action=true;
}

// Keep the Inn menu compact. The picker expands this one entry into the
// same validated commands used by runFeature on the locked battle revision.
export function innMenu(hero:Character,b:Battle,terrain:Record<string,number>):FeatureOption[]{
  const entries=featureOptions(hero,b,terrain);
  guardianMenu(b,terrain,entries);
  entries.unshift(...webAttackOptions(b,hero));
  const weapon=entries.filter(o=>o.id.startsWith("spiritual:")&&!o.reason);
  if(!weapon.length)return entries;
  return [{id:"command-weapon",label:"Command Spiritual Weapon",cost:"Bonus",weaponChoices:weapon.map(o=>o.id)},
    ...entries.filter(o=>!o.id.startsWith("spiritual:"))];
}
