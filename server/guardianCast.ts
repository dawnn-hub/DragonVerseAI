import {getHexNeighbors,hexDistance,type CombatPosition as Hex} from "@shared/combatAI";
import {key,stillFighting,type Battle,type Command,type FeatureOption} from "@shared/rulesEngine/battle";
import {coverBetween,crossesForce} from "@shared/rulesEngine/cover";
import {observer,sees} from "./battleVision";

type Cast=Extract<Command,{kind:"cast"}>;
type Terrain=Record<string,number>|undefined;
const label="Guardian of Faith";

// A Large space occupies a triangle of adjacent hexes. The chosen anchor
// must be within casting range. All three cells must be visible and open.
function placement(b:Battle,terrain:Terrain,limit:number){
  const caster=observer(b);
  const occupied=new Set([key(b.position),...b.frame.party.map(a=>key(a.position)),
    ...b.frame.enemies.filter(a=>stillFighting(b,a)).map(a=>key(a.position)),
    ...(b.guardians??[]).filter(g=>g.rounds>0).flatMap(g=>g.cells.map(key))]);
  if(b.mount?.hp)occupied.add(key(b.mount.position));
  const checked=new Map<string,boolean>();
  function open(p:Hex){
    const id=key(p);
    if(!checked.has(id))checked.set(id,!!terrain?.[id]&&!occupied.has(id)&&
      b.sight?.rows[p.r-b.sight.r]?.[p.q-b.sight.q]!=="#"&&coverBetween(b,b.position,p)!=="total"&&
      sees(b,caster,{id:"ground",position:p,conditions:[]}));
    return checked.get(id);
  }
  return (anchor:Hex,direction:number)=>{
    if(!Number.isInteger(direction)||direction<0||direction>5||hexDistance(b.position,anchor)*5>limit||!open(anchor))return;
    const adjacent=getHexNeighbors(anchor.q,anchor.r);
    const left=adjacent[direction],right=adjacent[(direction+1)%6];
    if(!open(left)||!open(right)||crossesForce(b,anchor,left)||crossesForce(b,anchor,right)||crossesForce(b,left,right))return;
    return [{...anchor},left,right];
  };
}

// Send one compact list of legal orientations shared across all slot
// choices. Rebuild it after each action as movement or visibility changes.
export function guardianMenu(b:Battle,terrain:Terrain,entries:FeatureOption[]){
  if(b.rules.edition!=="2014")return;
  for(const g of b.guardians??[])if(g.rounds>0)entries.push({
    id:"guardian-info:"+g.id,cost:"Free",label:label+" · "+g.cells.map(key).join(" / "),
    reason:g.dealt+"/60 damage · "+g.rounds+" rounds left"
  });
  const casts=entries.filter(o=>o.id.startsWith("ward:guardian:")&&!o.reason);
  if(!casts.length||!terrain)return;
  const radius=b.effects?.["arcane:metamagic"]===2?12:6;
  const allowed=placement(b,terrain,radius*5);
  const sites:NonNullable<FeatureOption["guardianChoices"]>=[];
  for(let q=b.position.q-radius;q<=b.position.q+radius;q++){
    for(let r=b.position.r-radius;r<=b.position.r+radius;r++){
      let mask=0;
      for(let d=0;d<6;d++)if(allowed({q,r},d))mask|=1<<d;
      if(mask)sites.push([q,r,mask]);
    }
  }
  if(sites.length)casts[0].guardianChoices=sites;
  else for(const o of casts)o.reason="Need three visible open hexes";
}

// Recheck the actual placement against the locked frame, including when
// a delayed cast completes. Payment and Counterspell precede installation.
export function prepareGuardian(b:Battle,c:Cast,terrain:Terrain,limit:number,dc:number,rounds:number){
  const cells=b.rules.edition==="2014"&&c.target==="ground"&&!c.targets&&c.center&&
    placement(b,terrain,limit)(c.center,c.guardianDirection??-1);
  if(!cells)throw new RangeError("Choose three visible open hexes for Guardian of Faith");
  const id="guardian-"+b.id+"-"+b.revision;
  return ()=>{
    (b.guardians??=[]).push({id,cells,tier:c.tier,dc,rounds,dealt:0});
    return label+" · "+cells.map(key).join(" / ")+" · DC "+dc+" · "+rounds+" rounds";
  };
}
