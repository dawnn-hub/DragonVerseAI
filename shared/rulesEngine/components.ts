import type {Character,InventoryItem} from "../schema";
import type {Battle} from "./battle";
import {resolveCharacter} from "./character";
import {getSpellByName} from "../data/spellRegistry";
import {active} from "./resolution";

type Item=InventoryItem&{subtype?:string;costUnit?:string;costValue?:number;isFocus?:boolean;holySymbol?:boolean};
type Options={subtle?:boolean;ignoreMaterial?:boolean;source?:string};
type Check={reason?:string;legacyPouch?:boolean;consume?:Item;diamondGp?:number;diamonds?:{item:Item;count:number}[]};
const key=(s:unknown)=>String(s??"").toLowerCase().trim().replace(/[-_]+/g," ");
const costs:Record<string,{name:string;match:RegExp;gp:number;consume?:boolean}>={
  revivify:{name:"diamonds",match:/^diamonds?$/,gp:300,consume:true},
  "raise dead":{name:"a diamond",match:/^diamonds?$/,gp:500,consume:true},
  "chromatic orb":{name:"diamond",match:/^diamond$/,gp:50},
  "stoneskin":{name:"diamond dust",match:/^diamond dust$/,gp:100,consume:true},
  "greater restoration":{name:"diamond dust",match:/^diamond dust$/,gp:100,consume:true},
  "circle of death":{name:"powdered black pearl",match:/^(powdered black pearl|black pearl (dust|powder)|crushed black pearl|powder of a crushed black pearl)$/,gp:500}
};
const extras:Record<string,{v?:boolean;s?:boolean;m?:string}>={
  "guardian of faith":{v:true},
  "raise dead":{v:true,s:true,m:"a diamond"},
  "protection from poison":{v:true,s:true},
  darkvision:{v:true,s:true,m:"dried carrot or an agate"},
  "freedom of movement":{v:true,s:true,m:"a leather strap"},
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

// Revivify accepts multiple whole diamonds. Choose the least total value
// that pays the cost, then the fewest stones, then stable inventory order.
// The map stores only subtotals below 300 gp, in integer copper pieces.
// Split large stacks into binary chunks instead of iterating every gem.
function diamondPayment(carried:Item[],cost:{name:string;gp:number;match:RegExp}):Check{
  type Step={item:Item;count:number;total:number;stones:number;prev?:Step};
  const limit=cost.gp*100;
  const partial=new Map<number,Step|undefined>([[0,undefined]]);
  let best:Step|undefined;
  for(const item of new Set(carried)){
    if(!cost.match.test(key(item.name).replace(/\s*\([0-9]+\s*gp\)$/,"")))continue;
    const copper=gold(item)*100,value=Math.round(copper);
    let remaining=item.quantity??1;
    if(!Number.isSafeInteger(value)||value<=0||Math.abs(copper-value)>1e-6||
      !Number.isSafeInteger(remaining)||remaining<1)continue;
    remaining=Math.min(remaining,Math.ceil(limit/value));
    for(let chunk=1;remaining>0;chunk*=2){
      const count=Math.min(chunk,remaining);
      remaining-=count;
      for(const [sum,prev] of [...partial]){
        const total=sum+value*count,stones=(prev?.stones??0)+count;
        if(total>=limit){
          if(!best||total<best.total||total===best.total&&stones<best.stones)
            best={item,count,total,stones,prev};
        }else if(stones<(partial.get(total)?.stones??Infinity))
          partial.set(total,{item,count,total,stones,prev});
      }
    }
  }
  if(!best)return {reason:"Requires "+cost.name+" worth "+cost.gp+" gp"};
  const counts=new Map<Item,number>();
  for(let step:Step|undefined=best;step;step=step.prev)
    counts.set(step.item,(counts.get(step.item)??0)+step.count);
  return {diamondGp:best.total/100,diamonds:[...counts].reverse().map(([item,count])=>({item,count}))};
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
    if(name==="revivify"||name==="greater restoration")return diamondPayment(carried,cost);
    const sufficient=(i:Item)=>usable(i)&&cost.match.test(key(i.name).replace(/\s*\([0-9]+\s*gp\)$/, ""))&&gold(i)>=cost.gp;
    const item=name==="raise dead"?carried.filter(i=>Number.isSafeInteger(i.quantity??1)&&sufficient(i))
      .sort((a,b)=>gold(a)-gold(b))[0]:carried.find(sufficient);
    if(!item)return {reason:"Requires "+cost.name+" worth "+cost.gp+" gp"};
    return cost.consume?{consume:item}:{};
  }
  if(heldFocus||wornSymbol)return {};
  if(hands>=2)return {reason:"Free a hand to access spell components"};
  const supply=(i:Item)=>{
    const item=key(i.name);
    return item==="component pouch"||focus(i)||item===key(material)||
      name==="darkvision"&&["dried carrot","pinch of dried carrot","agate"].includes(item)||
      name==="freedom of movement"&&item==="leather strap"||
      name==="false life"&&["alcohol","distilled spirits"].includes(item);
  };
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
