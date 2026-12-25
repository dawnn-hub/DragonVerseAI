import type {Character} from "@shared/schema";
import type {Battle,FeatureOption} from "@shared/rulesEngine/battle";
import {hasProtection,resolveCharacter} from "@shared/rulesEngine/character";
import {dead} from "./firstAid";

function available(b:Battle,id:string){
  if(id==="inn-mount")return !!(b.mount?.hp||b.mount?.stable);
  const ally=b.frame.party.find(a=>a.id===id);
  return !!ally&&!dead(b,id)&&(ally.currentHp>0||!b.summons?.ids.includes(id));
}

export function pruneProtection(b:Battle,closed:boolean){
  if(b.protect&&(closed||(b.protect!=="any"&&!available(b,b.protect))))delete b.protect;
}

// The player chooses whom to protect ahead of time. This never reserves a
// reaction. Range, sight, shield and availability are checked on each attack.
export function protectionChoices(hero:Character,b:Battle):FeatureOption[]{
  if(b.rules.edition!=="2014")return [];
  const options:FeatureOption[]=[];
  if(b.protect)options.push({id:"protect:off",label:"Protection · stop automatic reactions",cost:"Free"});
  const sheet=resolveCharacter(hero);
  if(sheet.style!=="protection"||!(sheet.levels.fighter>=1||sheet.levels.paladin>=2))return options;
  if(!hasProtection(hero)||b.wild){
    options.push({id:"protect:any",label:"Protection · automatic reaction",cost:"Free",
      reason:b.wild?"Revert Wild Shape":"Equip a shield"});
    return options;
  }
  const offer=(id:string,name:string)=>{
    const current=id===b.protect;
    options.push({id:"protect:"+id,cost:"Free",
      label:"Protection · auto-react for "+name+" within 5 ft",
      reason:current?(b.reacted?"On · reaction spent":"On"):undefined});
  };
  offer("any","any ally");
  for(const a of b.frame.party)if(available(b,a.id))
    offer(a.id,b.initiative.combatants.find(t=>t.id===a.id)?.name??a.id);
  if(b.mount&&available(b,"inn-mount"))offer("inn-mount",b.mount.name);
  return options;
}
