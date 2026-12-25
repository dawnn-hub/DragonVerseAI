import {getHexNeighbors,hexDistance,type CombatPosition as Hex} from "../combatAI";
import type {HexCell,ObjectType} from "../mapEngine";
import type {Battle,ForceWall} from "./battle";
import {darkvisionRange} from "./innDarkvision";

export type Cover=0|2|5|"total";
type Obscurity={center:Hex;name:string;tier:number};
export type SightMap={carriedLight?:number;carriedBright?:number;obscurity?:Obscurity;devilsSight?:boolean;playerTruesight?:boolean;playerTrueRange?:number;playerSeeInvisible?:number;q:number;r:number;rows:string[];voidCenter?:Hex;playerBlindsight?:number;dark?:{playerRange:number;nightGoggles?:true;lights:(Hex&{radius:number;bright?:number})[]}};
const barriers=new Set<ObjectType>(["boulder","ruins_wall","tent","shipwreck"]);
const thick=new Set<ObjectType>(["tree_oak","tree_pine","rock_large","ruins_pillar","cave_stalagmite","statue","wagon"]);
const low=new Set<ObjectType>(["tree_dead","rock_small","barrel","crate","well","altar","chest","cave_crystal"]);
const water="~";

// Store one character per tile. Water can block walking without blocking sight.
// Coordinates in the snapshot are relative to the encounter's origin.
export function sightMap(cells:Iterable<Pick<HexCell,"q"|"r"|"object"|"isWalkable">&Partial<Pick<HexCell,"isWater">>>,origin:Hex):SightMap{
  const tiles=Array.from(cells);
  let q=Infinity,r=Infinity,right=-Infinity,bottom=-Infinity;
  for(const h of tiles){
    q=Math.min(q,h.q);r=Math.min(r,h.r);right=Math.max(right,h.q);bottom=Math.max(bottom,h.r);
  }
  if(!tiles.length)return {q:0,r:0,rows:[]};
  const rows=Array.from({length:bottom-r+1},()=>Array<string>(right-q+1).fill("."));
  for(const h of tiles){
    const o=h.object;
    rows[h.r-r][h.q-q]=barriers.has(o)||o==="door"&&!h.isWalkable?"#":thick.has(o)?"5":low.has(o)?"2":
      h.isWater&&o!=="bridge"?water:".";
  }
  return {q:q-origin.q,r:r-origin.r,rows:rows.map(row=>row.join(""))};
}

function tile(map:SightMap|undefined,q:number,r:number){
  return map?.rows[r-map.r]?.[q-map.q];
}

export function solidBarrier(map:SightMap|undefined,position:Hex){
  return tile(map,position.q,position.r)==="#";
}

export function openWater(map:SightMap|undefined,position:Hex){
  return tile(map,position.q,position.r)===water;
}

export function waterHexes(map:SightMap|undefined):Hex[]{
  if(!map)return [];
  const cells:Hex[]=[];
  map.rows.forEach((row,r)=>{
    for(let q=row.indexOf(water);q>=0;q=row.indexOf(water,q+1))cells.push({q:map.q+q,r:map.r+r});
  });
  return cells;
}
function round(q:number,r:number){
  const s=-q-r;
  let x=Math.round(q),y=Math.round(r);
  const dx=Math.abs(x-q),dy=Math.abs(y-r),dz=Math.abs(Math.round(s)-s);
  if(dx>dy&&dx>dz)x=-y-Math.round(s);
  else if(dy>dz)y=-x-Math.round(s);
  return {q:x,r:y};
}
const same=(a:Hex,b:Hex)=>a.q===b.q&&a.r===b.r;

// A hex boundary lies on a line where two cube coordinates differ by
// an integer. Sample every open interval to include even short crossings.
// For a ray lying exactly along an edge, evaluate both sides consistently.
export function traceCover(map:SightMap|undefined,from:Hex,to:Hex,bodies:Hex[]=[]):Cover{
  if(hexDistance(from,to)<=1)return 0;
  return rayCover(map,from,to,bodies);
}

function rayCover(map:SightMap|undefined,from:Hex,to:Hex,bodies:Hex[],obscured?:(p:Hex)=>boolean):Cover{
  const dq=to.q-from.q,dr=to.r-from.r;
  const cuts=new Set([0,1]);
  for(const n of [dq-dr,2*dq+dr,dq+2*dr].map(Math.abs))
    for(let i=1;i<n;i++)cuts.add(i/n);
  const times=[...cuts].sort((a,b)=>a-b);
  const sides=[0,0];
  for(let i=1;i<times.length;i++){
    const t=(times[i-1]+times[i])/2;
    for(let side=0;side<2;side++){
      if(sides[side]===9)continue;
      const e=side?1e-7:-1e-7;
      const h=round(from.q+dq*t+e,from.r+dr*t+2*e);
      if(same(h,from)||same(h,to))continue;
      const cell=tile(map,h.q,h.r);
      const rating=cell==="#"||obscured?.(h)?9:cell==="5"?5:cell==="2"||bodies.some(p=>same(h,p))?2:0;
      sides[side]=Math.max(sides[side],rating);
    }
  }
  const clear=Math.min(...sides);
  if(clear===9)return "total";
  if(clear===5)return 5;
  return clear===2||Math.max(...sides)===9?2:0;
}

// 2014 Wall of Force. The ground grid models a dome and sphere with
// identical footprints. Existing saves without a shape use a 10 ft sphere.
type ForceState=Pick<Battle,"spellZone">&{frame:{focus?:{spellName:string}}};
const axes:Hex[]=[{q:1,r:0},{q:0,r:1},{q:-1,r:1},{q:-1,r:0},{q:0,r:-1},{q:1,r:-1}];

// For panels these are the cells bordering the wall on its selected side.
// They remain walkable. Only edges across the intervening surface are blocked.
export function forceCells(center:Hex,wall?:ForceWall):Hex[]{
  if(wall?.shape==="panels"){
    const d=axes[wall.direction];
    return Array.from({length:2*wall.count},(_,i)=>({q:center.q+d.q*i,r:center.r+d.r*i}));
  }
  const radius=(wall?.radius??10)/5,cells:Hex[]=[];
  for(let q=-radius;q<=radius;q++)for(let r=-radius;r<=radius;r++){
    const p={q:center.q+q,r:center.r+r};
    if(hexDistance(p,center)<=radius)cells.push(p);
  }
  return cells;
}

// Project to a local basis parallel to the panels and normal to them.
// Doubled integer coordinates put the surface between adjacent rows,
// clockwise from the chosen row. No creature straddles that surface.
// The intersection test is symmetric even for exact endpoint hits.
function crossesPanels(center:Hex,d:Hex,count:number,from:Hex,to:Hex){
  const normal=(p:Hex)=>2*(d.q*(p.r-center.r)-d.r*(p.q-center.q))-1;
  const a=normal(from),b=normal(to);
  if((a<0)===(b<0))return false;
  const along=(p:Hex)=>(2*d.q+d.r)*(p.q-center.q)+(d.q+2*d.r)*(p.r-center.r);
  const span=Math.abs(a)+Math.abs(b);
  const hit=along(from)*Math.abs(b)+along(to)*Math.abs(a);
  return hit>=-span&&hit<=(4*count-1)*span;
}

export function crossesForce(b:ForceState,from:Hex,to:Hex){
  const z=b.spellZone;
  return !!z&&b.frame.focus?.spellName===z.name&&crossesWall(z,from,to);
}

export function crossesWall(z:NonNullable<Battle["spellZone"]>,from:Hex,to:Hex){
  if(z.name!=="wall of force"||z.rounds<=0)return false;
  if(z.wall?.shape==="panels")return crossesPanels(z.center,axes[z.wall.direction],z.wall.count,from,to);
  const radius=(z.wall?.radius??10)/5;
  const inner=hexDistance(z.center,from)<=radius;
  if(inner!==(hexDistance(z.center,to)<=radius))return true;
  if(inner||hexDistance(from,to)<=1)return false;
  return intersectsFootprint(z.center,radius,from,to);
}

// Clip the segment to three pairs of parallel axial boundary planes.
// Sampling once per hex can miss a shallow crossing or change with direction.
function intersectsFootprint(center:Hex,radius:number,from:Hex,to:Hex){
  const boundary=radius+0.5;
  const q=from.q-center.q,r=from.r-center.r,dq=to.q-from.q,dr=to.r-from.r;
  let lo=0,hi=1;
  for(const [start,delta] of [[q,dq],[r,dr],[q+r,dq+dr]]){
    if(!delta){if(Math.abs(start)>boundary)return false;continue;}
    const a=(-boundary-start)/delta,c=(boundary-start)/delta;
    lo=Math.max(lo,Math.min(a,c));hi=Math.min(hi,Math.max(a,c));
  }
  return lo<hi;
}

export function coverBetween(b:Battle,from:Hex,to:Hex){
  if(crossesForce(b,from,to))return "total";
  return terrainCover(b,from,to);
}

export function terrainCover(b:Battle,from:Hex,to:Hex){
  // A 2014 Wraith can occupy a solid object. The normal ray skips its
  // endpoints, so check those explicitly when the object encloses it.
  if(b.rules?.edition==="2014"&&(solidBarrier(b.sight,from)||solidBarrier(b.sight,to))&&
    b.frame.enemies.some(a=>a.currentHp>0&&b.monsters?.some(m=>m.id===a.id&&m.template==="wraith")&&
      solidBarrier(b.sight,a.position)&&(same(a.position,from)||same(a.position,to))))return "total";
  const bodies=[...b.frame.party,...b.frame.enemies].filter(a=>a.currentHp>0).map(a=>a.position);
  if(b.frame.hp)bodies.push(b.position);
  return traceCover(b.sight,from,to,bodies);
}

export function requirePath(b:Battle,from:Hex,to:Hex){
  const cover=coverBetween(b,from,to);
  if(cover==="total")throw new RangeError("Total cover blocks the target. Move to a clear angle.");
  return cover;
}

// Spells that wrap around corners can reach a tile via an open path within
// the radius. A solid wall with no short path around it still protects.
export function spread(map:SightMap|undefined,center:Hex,feet:number,b?:ForceState){
  const queue=[{...center,d:0}],seen=new Set([center.q+","+center.r]);
  for(let i=0;i<queue.length;i++){
    const p=queue[i];
    if(p.d+5>feet)continue;
    for(const h of getHexNeighbors(p.q,p.r)){
      const key=h.q+","+h.r,cell=tile(map,h.q,h.r);
      if(seen.has(key)||cell==="#"||map&&!cell||b&&crossesForce(b,p,h))continue;
      seen.add(key);queue.push({...h,d:p.d+5});
    }
  }
  return (h:Hex)=>seen.has(h.q+","+h.r);
}

export function visible(observer:Set<string>,target:Set<string>,seeInvisible=false){
  if(observer.has("blinded")||observer.has("blindness")||target.has("hidden"))return false;
  return seeInvisible||observer.has("see_invisibility")||observer.has("truesight")||target.has("faerie_fire")||!["invisible","invisibility","greater_invisibility"].some(k=>target.has(k));
}

// Treat the void as an opaque footprint, never as physical cover. Ordinary
// darkvision and nearby light cannot reveal a creature across it.
export function crossesVoid(center:Hex,from:Hex,to:Hex){
  return intersectsFootprint(center,4,from,to);
}

// 2014 Fog Cloud and Darkness spread around corners. Cache the flood fill
// on the immutable terrain rows, never in a battle receipt. A higher slot
// changes the radius only for fog. All distances here are in hexes.
export function obscureRadius(name:string,tier:number){
  return name==="fog cloud"?4*tier:name==="darkness"?3:0;
}
type Area=(p:Hex)=>boolean;
const clouds=new WeakMap<string[],{key:string;area:Area}>();
export function obscuredArea(map:SightMap|undefined,center:Hex,name:string,tier:number):Area{
  const radius=obscureRadius(name,tier);
  if(!radius)return ()=>false;
  if(!map)return p=>hexDistance(center,p)<=radius;
  const key=[center.q,center.r,radius,map.q,map.r].join(",");
  const cached=clouds.get(map.rows);
  if(cached?.key===key)return cached.area;
  const area=spread(map,center,5*radius);
  clouds.set(map.rows,{key,area});
  return area;
}

// Check both sides of a ray on a hex edge exactly as for solid cover.
// The fog itself must never supply cover or increase movement cost.
export function obscures(map:SightMap|undefined,z:Obscurity,from:Hex,to:Hex){
  const radius=obscureRadius(z.name,z.tier);
  if(!radius||!intersectsFootprint(z.center,radius,from,to))return false;
  const area=obscuredArea(map,z.center,z.name,z.tier);
  return area(from)||area(to)||rayCover(map,from,to,[],area)==="total";
}

// Distinguish the bright core from the dim fringe for Perception. Older
// maps have just one radius and retain their previous illumination.
export function illumination(map:SightMap|undefined,to:Hex):"bright"|"dim"|"dark"{
  if(!map?.dark)return "bright";
  let dim=false;
  for(const light of map.dark.lights){
    const distance=hexDistance(light,to);
    if(distance>light.radius||map.voidCenter&&crossesVoid(map.voidCenter,light,to)||
      map.obscurity&&obscures(map,map.obscurity,light,to)||traceCover(map,light,to)==="total")continue;
    const bright=light.bright??light.radius;
    if(bright>0&&distance<=bright)return "bright";
    dim=true;
  }
  return dim?"dim":"dark";
}

// Darkness is evaluated at the target. A combatant in shadow can see
// someone in torchlight even when the reverse is not true.
export function litOrInRange(map:SightMap|undefined,from:Hex,to:Hex,range?:number,edition?:Battle["rules"]["edition"]){
  // Only the player preview omits the range. Monster checks must never
  // inherit a character's equipment or racial senses.
  if(range===undefined&&map?.playerBlindsight&&hexDistance(from,to)*5<=map.playerBlindsight)return true;
  if(map?.voidCenter&&crossesVoid(map.voidCenter,from,to))return false;
  const pierce=range===undefined&&(map?.playerTruesight||map?.devilsSight&&hexDistance(from,to)<=24||
    map?.playerTrueRange&&hexDistance(from,to)*5<=map.playerTrueRange);
  if(map?.obscurity&&(!pierce||map.obscurity.name!=="darkness")&&obscures(map,map.obscurity,from,to))return false;
  if(pierce)return true;
  if(!map?.dark)return true;
  // Zero means no darkvision. Sharing a hex with a mount or another
  // creature does not give sight in darkness. Keep legacy previews intact.
  const feet=range??map.dark.playerRange;
  return (edition!=="2014"||feet>0)&&hexDistance(from,to)*5<=feet||illumination(map,to)!=="dark";
}

// The 2014 Inn preview uses the same current conditions and gear ranges
// as the server. A clear path to a hex does not reveal a hidden creature.
type Mark={id:string;duration:number};
export function playerSeesTarget(map:SightMap|undefined,from:Hex,to:Hex,actor:Mark[]=[],target:Mark[]=[]){
  const flags=(list:Mark[])=>new Set(list.filter(c=>c.duration!==0).map(c=>c.id.toLowerCase().replace(/[ -]/g,"_")));
  const own=flags(actor),other=flags(target),distance=hexDistance(from,to)*5;
  if(own.has("unconscious")||other.has("hidden")||traceCover(map,from,to)==="total")return false;
  if(map?.playerBlindsight&&distance<=map.playerBlindsight)return true;
  const range=Math.max(map?.playerTrueRange??0,map?.playerSeeInvisible??0);
  return visible(own,other,range>0&&distance<=range)&&litOrInRange(map,from,to,undefined,"2014");
}

// Derive dynamic light for both the Inn sight preview and server decisions.
// Never mutate the terrain snapshot or leave light behind when a spell moves.
export function spellLight(b:Pick<Battle,"sight"|"spellZone"|"frame"|"wild"|"rules"|"position"|"monsters">):SightMap|undefined{
  // The two supported 2014 wolf forms lack special senses. Equipment
  // melds while transformed. Preserve the real map for reversion.
  const base=b.wild&&b.sight?{...b.sight,playerBlindsight:0,playerTrueRange:0,playerSeeInvisible:0,
    dark:b.sight.dark&&{...b.sight.dark,playerRange:0,nightGoggles:undefined}}:b.sight,z=b.spellZone;
  let map=base&&b.frame.conditions?.some(s=>s.duration!==0&&s.id==="truesight")?{...base,playerTruesight:true}:base;
  if(!map)return;
  if(map.dark&&b.rules?.edition==="2014"){
    const range=darkvisionRange(b.frame.conditions,map.dark.playerRange,map.dark.nightGoggles);
    if(range!==map.dark.playerRange)map={...map,dark:{...map.dark,playerRange:range}};
    // Rebuild from live positions for each visibility query. Copies contain
    // only coordinates and radius, never condition or inventory references.
    const sources:(Hex&{radius:number;bright:number})[]=[];
    const add=(p:Hex,radius:number,bright=0)=>sources.push({q:p.q,r:p.r,radius,bright});
    if(!b.wild&&map.carriedLight)add(b.position,map.carriedLight,map.carriedBright??map.carriedLight);
    const outlined=(effects:Battle["frame"]["conditions"])=>effects.some(c=>c.id==="faerie_fire"&&c.duration!==0);
    if(outlined(b.frame.conditions))add(b.position,2);
    for(const a of b.frame.party)if(outlined(a.conditions))add(a.position,2);
    const elementals=new Set(b.monsters.filter(m=>m.template==="fire_elemental").map(m=>m.id));
    for(const a of b.frame.enemies){
      if(a.currentHp>0&&elementals.has(a.id))add(a.position,12,6);
      else if(outlined(a.conditions))add(a.position,2);
      // Guiding Bolt lights the target's own space only. It grants no
      // ability to see invisible creatures or through opaque terrain.
      else if(a.currentHp>0&&a.conditions.some(c=>c.id==="guiding_bolt"&&c.duration!==0))add(a.position,0);
    }
    if(sources.length&&map.dark)map={...map,dark:{...map.dark,lights:[...map.dark.lights,...sources]}};
  }
  if(!z||z.rounds<=0||b.frame.focus?.spellName!==z.name)return map;
  if(obscureRadius(z.name,z.tier)&&map)return {...map,obscurity:{name:z.name,center:z.center,tier:z.tier}};
  if(z.name==="hunger of hadar"&&map)return {...map,voidCenter:z.center};
  if(!map?.dark)return map;
  // Both bright and dim light allow sight. This check is for visibility only.
  const radius=z.name==="flaming sphere"?8:z.name==="moonbeam"?1:0;
  if(!radius)return map;
  return {...map,dark:{...map.dark,lights:[...map.dark.lights,{...z.center,radius,bright:z.name==="flaming sphere"?4:0}]}};
}
