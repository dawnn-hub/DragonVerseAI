import type {Character,InventoryItem} from "../schema";
import type {Battle} from "./battle";
import {resolveCharacter} from "./character";
import {getSpellByName} from "../data/spellRegistry";
import {active} from "./resolution";

type Item=InventoryItem&{subtype?:string;costUnit?:string;costValue?:number;isFocus?:boolean;holySymbol?:boolean};
type Options={subtle?:boolean;ignoreMaterial?:boolean;source?:string};
type Check={reason?:string;legacyPouch?:boolean;consume?:Item};
const key=(s:unknown)=>String(s??"").toLowerCase().trim().replace(/[-_]+/g," ");
const costs:Record<string,{name:string;match:RegExp;gp:number;consume?:boolean}>={
  "chromatic orb":{name:"diamond",match:/^diamond$/,gp:50},
  "stoneskin":{name:"diamond dust",match:/^diamond dust$/,gp:100,consume:true},
  "circle of death":{name:"powdered black pearl",match:/^(powdered black pearl|black pearl (dust|powder)|crushed black pearl|powder of a crushed black pearl)$/,gp:500}
};
const extras:Record<string,{v?:boolean;s?:boolean;m?:string}>={
  "circle of death":{v:true,s:true,m:"powdered black pearl"},
  "finger of death":{v:true,s:true},"power word stun":{v:true},"power word kill":{v:true},
  "darkness":{v:true,m:"bat fur and pitch or coal"},"fog cloud":{v:true,s:true},
  "lightning lure":{v:true},"infestation":{v:true,s:true,m:"living flea"},
  "witch bolt":{v:true,s:true,m:"twig from a tree struck by lightning"},
  "ice knife":{s:true,m:"water"},"hunter's mark":{v:true}
};

// Keep counterspell visibility and hand/material checks on the same
// component list, including legacy cantrips absent from the registry.
export function spellComponents(spell:string){
  const name=key(spell);
  return extras[name]??getSpellByName(name)?.components??{v:true,s:true};
}

function gold(item:Item){
  const price=String(item.value??(item.costValue!=null?item.costValue+" "+(item.costUnit??"gp"):""));
  const match=/^\s*([0-9]+(?:\.\d+)?)\s*([csegp]p)?\s*$/i.exec(price);
  if(!match)return 0;
  const rate:Record<string,number>={cp:.01,sp:.1,ep:.5,gp:1,pp:10};
  return Number(match[1])*(rate[key(match[2])||"gp"]??0);
}

// A two-handed weapon needs both hands to attack, but can be held in one
// while casting. A hand holding a suitable focus can also supply gestures
// only for a spell with a material component.
type ComponentState={rules:Pick<Battle["rules"],"edition">;frame:Pick<Battle["frame"],"conditions">;grip?:Battle["grip"]};
export function checkComponents(hero:Character,b:ComponentState,spell:string,options:Options={}):Check{
  if(b.rules.edition!=="2014")return {};
  const name=key(spell),components=spellComponents(name);
  if(components.v&&!options.subtle&&active(b.frame.conditions).has("silenced"))
    return {reason:"Cannot provide a verbal component while silenced"};
  const sheet=resolveCharacter(hero),material=options.ignoreMaterial?undefined:components.m;
  const somatic=components.s&&!options.subtle&&!sheet.feats.has("war caster");
  if(!material&&!somatic)return {};
  const carried:Item[]=Array.isArray(sheet.carried)?sheet.carried:[];
  const cls=key(options.source??hero.class);
  const usable=(item:Item)=>item.quantity===undefined||item.quantity>0;
  const holy=["cleric","paladin"].includes(cls);
  const focus=(item:Item)=>{
    const description=key([item.name,item.subtype].join(" "));
    if(holy)return item.holySymbol||/holy symbol/.test(description);
    if(cls==="bard")return /musical instrument|\b(lute|lyre|flute|drum|bagpipes|shawm|viol|dulcimer|pan flute|horn)\b/.test(description);
    if(cls==="druid")return /druidic focus/.test(description);
    return ["wizard","warlock","sorcerer"].includes(cls)&&/arcane focus/.test(description);
  };
  let hands=b.grip?1:0,heldFocus=false,wornSymbol=false;
  for(const item of sheet.hero.inventory){
    const slot=key(item.equippedSlot),kind=key(item.category??item.type);
    const valid=focus(item as Item);
    const held=/main ?hand|off ?hand|weapon|shield/.test(slot)||kind==="weapon"||kind==="shield"||
      !!item.damage||/\bshield\b/.test(key(item.name));
    if(held){
      hands++;
      if(valid)heldFocus=true;
    }else if(valid&&holy&&/amulet|emblem/.test(key(item.name)))wornSymbol=true;
  }
  if(hands>=2&&somatic&&(!material||!heldFocus||costs[name]))
    return {reason:"Free a hand for the somatic component"};
  if(!material)return {};
  const cost=costs[name];
  if(cost){
    if(hands>=2)return {reason:"Free a hand to use "+cost.name};
    const item=carried.find(i=>usable(i)&&cost.match.test(key(i.name).replace(/\s*\([0-9]+\s*gp\)$/, ""))&&gold(i)>=cost.gp);
    if(!item)return {reason:"Requires "+cost.name+" worth "+cost.gp+" gp"};
    return cost.consume?{consume:item}:{};
  }
  if(heldFocus||wornSymbol)return {};
  if(hands>=2)return {reason:"Free a hand to access spell components"};
  const supply=(i:Item)=>key(i.name)==="component pouch"||focus(i)||key(i.name)===key(material);
  if(carried.some(i=>usable(i)&&supply(i)))return {};
  // Older characters had no casting-supply field. Only ordinary materials
  // receive this compatibility allowance. Empty recorded pouches stay empty.
  if(!carried.some(i=>supply(i)||i.isFocus||key(i.type)==="focus"||
    /arcane focus|druidic focus|holy symbol/.test(key(i.name))))return {legacyPouch:true};
  return {reason:"Requires a component pouch, suitable focus or "+material};
}

export function componentFailure(hero:Character,b:Battle,spell:string,options:Options={}){
  return checkComponents(hero,b,spell,options).reason;
}
