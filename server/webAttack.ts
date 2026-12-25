import {heroSunlightSensitivity} from "./innSunlight";
import {hexDistance} from "@shared/combatAI";
import {weaponProfile} from "@shared/combatStats";
import {declareAttack} from "@shared/rulesEngine/abilities";
import {playerSlowed,slowLimit,type Battle,type FeatureOption} from "@shared/rulesEngine/battle";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {coverBetween,requirePath} from "@shared/rulesEngine/cover";
import {active,cannotAct,type Die} from "@shared/rulesEngine/resolution";
import {meleeProfile,resolveStrike} from "@shared/rulesEngine/strike";
import type {Character} from "@shared/schema";
import {spendAmmunition} from "./ammunition";
import {observer,sees,threatens,visibleFear} from "./battleVision";
import {needsBothHands} from "./grapple";
import {mountId} from "./mounted";
import {reveal} from "./opportunity";
import {clearWeb,webbed} from "./spiderWeb";

function positionOf(b:Battle,id:string){
  if(!webbed(b,id))return;
  if(id==="player")return b.position;
  if(id===mountId)return b.mount?.hp?b.mount.position:undefined;
  return b.frame.party.find(a=>a.id===id)?.position;
}

export function webAttackOptions(b:Battle,hero:Character):FeatureOption[]{
  if(!b.webbing||b.phase!=="player"||!b.frame.hp||b.smite||b.rules.edition!=="2014")return [];
  const sheet=resolveCharacter(hero),weapon=weaponProfile(sheet.weapon);
  const range=weapon.ranged||weapon.thrown?weapon.far:meleeProfile(hero).reach;
  const blocked=b.wild?"Revert Wild Shape":cannotAct(active(b.frame.conditions))?"Cannot act":
    b.frame.action?"Action spent":slowLimit(b,"Action")??(playerSlowed(b)&&b.attacked?"Slow · one attack per turn":
    b.grip&&needsBothHands(hero)?"Release the grapple first":undefined);
  const options:FeatureOption[]=[];
  for(const [id,web] of Object.entries(b.webbing)){
    const p=positionOf(b,id);
    if(!p)continue;
    const name=id===mountId?b.mount!.name:b.initiative.combatants.find(t=>t.id===id)?.name??id;
    options.push({id:"cut-web:"+id,cost:"Action",label:"Attack webbing · "+name+" · AC 10 · "+web.hp+" HP",
      reason:blocked??(hexDistance(b.position,p)*5>range?"Out of weapon range":
        coverBetween(b,b.position,p)==="total"?"Total cover":undefined)});
  }
  return options;
}

export function attackWeb(b:Battle,hero:Character,raw:Character,id:string,die:Die){
  const option=webAttackOptions(b,hero).find(o=>o.id==="cut-web:"+id);
  const position=positionOf(b,id),web=b.webbing?.[id];
  if(!option||option.reason||!position||!web)throw new RangeError(option?.reason??"No webbing to attack");
  const f=b.frame,pc=observer(b);
  const enemy={id:"web:"+id,name:"Spider webbing",ac:10,position,currentHp:web.hp,temporaryHp:0,
    conditions:[],resistances:[],immunities:["bludgeoning","poison","psychic"],vulnerabilities:["fire"],specialResistances:[]};
  const result=resolveStrike(hero,{battle:b.id,round:b.round,slot:b.slots,edition:"2014",flanking:false,
    playerCombatPosition:b.position,playerConditions:f.conditions,playerIsRaging:f.raging,allies:[],
    hostiles:f.enemies.filter(a=>threatens(b,a,pc)).map(a=>a.position),enemy},
    die,b.sneak,false,requirePath(b,b.position,position),undefined,{
      objectTarget:true,sunlightSensitivity:heroSunlightSensitivity(b,hero,position),attackerSees:sees(b,pc,enemy),defenderSees:true,fearVisible:visibleFear(b,pc,hero.id),
      mounted:!!b.mount?.riding,loadingShot:b.loadingShot??(b.slots>0),reckless:!!b.reckless});
  const events=result.events;
  declareAttack(b,events);
  if(result.loadingShot)b.loadingShot=true;
  b.slots++;
  f.action=result.spent;
  reveal(b,f,hero.id);
  spendAmmunition(raw,b,enemy.id,events,position);
  web.hp=result.hp;
  if(!web.hp)clearWeb(b,id);
  else events.push({kind:"effect",message:"Spider webbing · "+web.hp+" HP remaining"});
  return events;
}
