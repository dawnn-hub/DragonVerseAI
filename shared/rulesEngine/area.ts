import {hexDistance,type CombatPosition as Hex} from "../combatAI";
import type {SpellEffect} from "../spellcasting";
const feet=(a:Hex,b:Hex)=>5*hexDistance(a,b);

// A self-range cube starts at the center of its near face. The chosen
// target sets its direction. Ranged cubes still use a chosen center.
type Aim=Hex & {fromFace?:boolean};

// Use hex distances for range. Project centers onto the caster-to-target axis
// for a five-foot line or a cone as wide as its distance from the origin.
export function inArea(origin:Hex,aim:Aim,p:Hex,area:NonNullable<SpellEffect["areaOfEffect"]>){
  const {type,size}=area;
  if(type==="sphere"||type==="cylinder")return feet(aim,p)<=size;
  const xy=(h:Hex,c:Hex)=>[5*(h.q-c.q+(h.r-c.r)/2),5*Math.sqrt(3)*(h.r-c.r)/2];
  if((type==="cube"&&!aim.fromFace)||type==="square")return xy(p,aim).every(x=>Math.abs(x)<=size/2);
  const [x,y]=xy(aim,origin),[a,b]=xy(p,origin),len=Math.hypot(x,y);
  if(!len)return false;
  const along=(x*a+y*b)/len,across=Math.abs(x*b-y*a)/len;
  const width=type==="cube"?size:type==="cone"?along:5;
  return along>1e-6&&along<=size+1e-6&&across<=width/2+1e-6;
}

