import {z} from "zod";
import {getHexNeighbors,type CombatPosition as Hex} from "../combatAI";
import type {InitiativeState} from "../initiativeManager";
import type {StrikeResult} from "./strike";
import type {Trace} from "./resolution";

const id=z.string().min(1).max(200);
const coord=z.number().int().min(-4096).max(4096);
const pos=z.object({q:coord,r:coord}).strict();
const hp=z.number().int().min(0).max(100000);
const level=z.number().int().min(1).max(20);
const conditions=z.array(z.object({id,name:id,source:z.string().max(200),duration:z.number().int()})).max(64);
const actor=z.object({id,position:pos,currentHp:hp,temporaryHp:hp,conditions});
export const setup=z.object({
  requestId:z.string().uuid(),quest:id,zone:id,encounter:id,salt:id,levels:z.array(level).min(1).max(12),
  origin:pos,hp,rules:z.object({edition:z.enum(["2014","2024"]),flanking:z.boolean()}),
  party:z.array(z.object({id,name:id,class:id,level,currentHp:hp,maxHp:hp})).max(10)
}).strict();
export type Setup=z.infer<typeof setup>;

// Transitional boundary for actors and spell effects still simulated by the client.
// Never accept hero movement, initiative, attack counts or monster defenses here.
export const frame=z.object({
  hp,temp:hp,conditions,raging:z.boolean(),action:z.boolean(),bonus:z.boolean(),
  enemies:z.array(actor).max(80),party:z.array(actor).max(10)
}).strict();
export type Frame=z.infer<typeof frame>;
export const command=z.discriminatedUnion("kind",[
  z.object({kind:z.literal("ready"),frame}).strict(),
  z.object({kind:z.literal("effects"),frame}).strict(),
  z.object({kind:z.literal("strike"),target:id}).strict(),
  z.object({kind:z.literal("move"),to:pos}).strict(),
  z.object({kind:z.literal("dash")}).strict(),
  z.object({kind:z.literal("end")}).strict(),
  z.object({kind:z.literal("leave")}).strict(),
]);
export type Command=z.infer<typeof command>;
export const envelope=z.object({commandId:z.string().uuid(),revision:z.number().int().nonnegative(),command}).strict();
export type Battle={
  id:string;revision:number;quest:string;zone:string;encounter:string;origin:Hex;mapRevision:string;
  rules:Setup["rules"];initiative:InitiativeState;round:number;phase:"opening"|"player"|"others"|"won"|"left";
  position:Hex;movement:number;slots:number;sneak:boolean;maxHp:number;frame:Frame;
  monsters:{id:string;template:string;name:string;maxHp:number;ac:number;resistances:string[];immunities:string[];vulnerabilities:string[]}[];
};
export type Receipt={revision:number;phase:Battle["phase"];round:number;events:Trace;strike?:StrikeResult;movement:number;position:Hex};
export type Started={battle:Battle;events:Trace};
export const key=(h:Hex)=>h.q+","+h.r;
export function route(start:Hex,to:Hex,terrain:Record<string,number>,occupied:Hex[],budget:number){
  const blocked=new Set(occupied.map(key));
  const queue=[{pos:start,cost:0,path:[] as Hex[]}];
  const costs=new Map([[key(start),0]]);
  while(queue.length){
    queue.sort((a,b)=>b.cost-a.cost);
    const cur=queue.pop()!;
    if(cur.cost!==costs.get(key(cur.pos))) continue;
    if(key(cur.pos)===key(to)&&cur.cost>0) return cur;
    for(const pos of getHexNeighbors(cur.pos.q,cur.pos.r)){
      const k=key(pos),step=terrain[k],cost=cur.cost+step;
      if(!step||blocked.has(k)||cost>budget||cost>=(costs.get(k)??Infinity)) continue;
      costs.set(k,cost);
      queue.push({pos,cost,path:[...cur.path,pos]});
    }
  }
  return null;
}

// Plan the entire detour before taking this turn's affordable prefix.
export function approach(start:Hex,target:Hex,terrain:Record<string,number>,occupied:Hex[],budget:number){
  const path=route(start,target,terrain,occupied.filter(h=>key(h)!==key(target)),Infinity);
  let pos=start,cost=0;
  for(const step of path?.path??[]){
    if(key(step)===key(target)||cost+terrain[key(step)]>budget) break;
    cost+=terrain[key(step)];
    pos=step;
  }
  return {pos,cost};
}
