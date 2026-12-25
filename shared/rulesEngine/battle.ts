import {attackTriggers,type AttackTrigger,type SwingResult} from "./readyAttack";
import {beasts} from "./conjure";
import {freedomProtected} from "./innFreedom";
import {z} from "zod";
import {getHexNeighbors,type CombatPosition as Hex} from "../combatAI";
import type {InitiativeState} from "../initiativeManager";
import type {StrikeResult} from "./strike";
import type {Trace} from "./resolution";

const id=z.string().min(1).max(200);
const coord=z.number().int().min(-4096).max(4096);
const pos=z.object({q:coord,r:coord}).strict();
export const forceWall=z.discriminatedUnion("shape",[
  z.object({shape:z.enum(["sphere","dome"]),radius:z.union([z.literal(5),z.literal(10)])}).strict(),
  z.object({shape:z.literal("panels"),direction:z.number().int().min(0).max(5),count:z.number().int().min(1).max(10)}).strict()
]);
export type ForceWall=z.infer<typeof forceWall>;
const hp=z.number().int().min(0).max(100000);
const level=z.number().int().min(1).max(20);
const conditions=z.array(z.object({
  heroismPoints:z.number().int().min(0).max(30).optional(),
  heroismChoice:z.enum(["keep","replace"]).optional(),heroismTemp:z.literal(true).optional(),
  revivalPenalty:z.number().int().min(1).max(4).optional(),
  id,name:id,spellLevel:z.number().int().min(0).max(9).optional(),mageArmorAC:hp.optional(),elapsedMs:z.number().int().min(0).max(5999).optional(),images:z.number().int().min(1).max(3).optional(),source:z.string().max(200),duration:z.number().int(),saveDC:z.number().optional(),saveType:z.string().optional()})).max(64);
const actor=z.object({id,position:pos,currentHp:hp,maxHp:hp.optional(),temporaryHp:hp,conditions});
export const setup=z.object({
  camp:z.enum(["short","long","trance"]).optional(),
  resources:z.object({features:z.record(z.string().regex(/^(?:mount:(?:damage|fallen|dice|drain):)?[a-zA-Z0-9:_ -]{1,80}$/),hp).optional(),wind:z.boolean(),ki:hp.optional(),relentless:hp.optional(),winds:hp.optional(),surges:hp.optional(),endurance:z.boolean().optional(),freeSmite:z.boolean().optional(),spentItems:z.array(id).max(100).optional(),rages:hp,lay:hp}).optional(),
  spentDice:z.number().int().min(0).max(20).optional(),
  checkpoint:z.string().max(60000).optional(),
  requestId:z.string().uuid(),quest:id,zone:id,encounter:id,salt:id,levels:z.array(level).min(1).max(12),
  origin:pos,hp,rules:z.object({edition:z.enum(["2014","2024"]),flanking:z.boolean(),autoDodge:z.boolean().default(true)}),
  party:z.array(z.object({id,name:id,class:id,level,currentHp:hp,maxHp:hp,
    spentDice:z.number().int().min(0).max(20).optional(),
    fallen:z.object({successes:hp.max(3),failures:hp.max(4),stable:z.boolean(),dead:z.boolean().optional()}).optional(),
    used:z.record(z.string(),hp).optional(),wind:z.boolean().optional()})).max(10)
}).strict();
export type Setup=z.infer<typeof setup>;

export const frame=z.object({
  dodge:z.boolean().optional(),rageTurns:hp.optional(),
  casts:z.object({bonusSpell:z.boolean(),slotSpell:z.boolean()}).optional(),
  focus:z.object({spellName:id,spellLevel:hp,roundsCast:hp}).optional(),
  hp,temp:hp,conditions,raging:z.boolean(),action:z.boolean(),bonus:z.boolean(),
  enemies:z.array(actor).max(80),party:z.array(actor).max(42)
}).strict();
export type Frame=z.infer<typeof frame>;
export const command=z.discriminatedUnion("kind",[
  z.object({kind:z.literal("feature"),id:z.string().min(1).max(512),
    allocation:z.array(z.object({target:id,amount:z.number().int().min(1).max(100)}).strict()).min(1).max(44).optional()}).strict(),
  z.object({kind:z.literal("advance")}).strict(),
  z.object({kind:z.literal("opportunity"),recipient:id.optional(),useSentinel:z.literal(true).optional(),choice:z.enum(["strike","pass","cast"]),spell:id.optional(),tier:z.number().int().min(0).max(9).optional()}).strict(),
  z.object({kind:z.literal("disengage"),bonus:z.boolean()}).strict(),
  z.object({kind:z.literal("summonOrder"),order:z.enum(["auto","focus","defend"]),target:id.optional()}).strict(),
  z.object({kind:z.literal("react"),innate:z.boolean().optional(),choice:z.enum(["shield","dodge","pass","rebuke","duelist","deflect","return"]),tier:z.number().int().min(1).max(9).optional(),target:id.optional()}).strict(),
  z.object({kind:z.literal("counter"),tier:z.number().int().min(3).max(9).nullable(),shield:z.boolean().optional()}).strict(),
  z.object({kind:z.literal("readySpell"),trigger:z.enum([...attackTriggers,"afterMove","afterCast","allyEntry","allyHit","allySpell","allySpellDown"]).optional(),spell:id,tier:z.number().int().min(0).max(9),range:z.number().int().min(5).max(600).multipleOf(5)}).strict(),
  z.object({kind:z.literal("moveZone"),to:pos}).strict(),
  z.object({kind:z.literal("dropFocus")}).strict(),
  z.object({kind:z.literal("completeCast")}).strict(),
  z.object({kind:z.literal("cast"),spell:id,guardianDirection:z.number().int().min(0).max(5).optional(),restore:z.object({id,name:id,source:z.string().max(200)}).strict().optional(),keepTemp:z.boolean().optional(),flameBonus:z.enum(["fire","radiant"]).optional(),wall:forceWall.optional(),beast:z.enum(beasts).optional(),counterTier:z.number().int().min(3).max(9).optional(),center:pos.optional(),tier:z.number().int().min(0).max(9),target:id,targets:z.array(id).min(1).max(11).optional()}).strict(),
  z.object({kind:z.literal("lay"),target:id,amount:hp.max(100),remedies:z.array(z.number().int().min(0).max(63)).max(20)}).strict(),
  z.object({kind:z.literal("ability"),name:z.enum(["Dodge","Rage","End Rage","Extend Rage","Second Wind","Lay on Hands","Action Surge","Reckless Attack","Patient Defense","Step of the Wind","Step of the Wind (Disengage)","Stillness of Mind"])}).strict(),
  z.object({kind:z.literal("drink"),name:id,fast:z.literal(true).optional()}).strict(),
  z.object({kind:z.literal("stabilize"),target:id}).strict(),
  z.object({kind:z.literal("grapple"),target:id}).strict(),
  z.object({kind:z.literal("ready"),trigger:z.enum([...attackTriggers,"afterMove","afterCast"]).optional(),range:z.number().int().min(5).max(600).multipleOf(5).optional()}).strict(),
  z.object({kind:z.literal("help"),target:id,ally:id}).strict(),
  z.object({kind:z.literal("escape")}).strict(),
  z.object({kind:z.literal("release")}).strict(),
  z.object({kind:z.literal("shove"),target:id,mode:z.enum(["push","prone"])}).strict(),
  z.object({kind:z.literal("smite"),tier:z.number().int().min(0).max(9).nullable()}).strict(),
  z.object({kind:z.literal("strike"),target:id,counterTier:z.number().int().min(3).max(9).optional()}).strict(),
  z.object({kind:z.literal("step"),to:pos,tier:z.number().int().min(0).max(9),item:id.optional()}).strict(),
  z.object({kind:z.literal("move"),to:pos}).strict(),
  z.object({kind:z.literal("escapeZone")}).strict(),
  z.object({kind:z.literal("stand")}).strict(),
  z.object({kind:z.literal("mount"),id,independent:z.literal(true).optional()}).strict(),
  z.object({kind:z.literal("dismount")}).strict(),
  z.object({kind:z.literal("mountGuard"),enabled:z.boolean()}).strict(),
  z.object({kind:z.literal("mountAction"),action:z.enum(["dash","disengage","dodge"])}).strict(),
  z.object({kind:z.literal("dash"),bonus:z.boolean().optional()}).strict(),
  z.object({kind:z.literal("end")}).strict(),
  z.object({kind:z.literal("leave"),revive:z.object({
    target:id,tier:z.number().int().min(3).max(9)
  }).strict().optional()}).strict(),
]);
export type Command=z.infer<typeof command>;
export const envelope=z.object({commandId:z.string().uuid(),revision:z.number().int().nonnegative(),command}).strict();
export type PendingHit={
  melee?:boolean;
  parts?:import("./resolution").Part[];
  attackerId?:string;duelist?:number;deflect?:boolean;returnMissile?:boolean;rebuke?:number[];innateRebuke?:boolean;
  returnTargets?:{id:string;name:string;feet:number;position:Hex}[];
  caughtMissile?:true;
  attacker:string;attack:string;ac:number;total:number;critical:boolean;shield:number|null;dodge:boolean;
  dice:string;damageType:string;proneDC?:number;ghoulClaws?:boolean;
};
export type FeatureOption={id:string;label:string;cost:"Action"|"Bonus"|"Free";reason?:string;
  guardianChoices?:[number,number,number][];
  weaponChoices?:string[];
  preserveLife?:{pool:number;recipients:{id:string;name:string;hp:number;cap:number}[]}};
export type MountOption={untrainedBarding?:boolean;ac?:number;barding?:string;guard?:boolean;id:string;name:string;speed:number;hp:number;maxHp:number;large:boolean};
export type Battle={
  // Fire Elemental ignition belongs to each victim, not to the attacker.
  burning?:string[];
  fireFormEntries?:{turn:string;targets:Record<string,string[]>};
  webbing?:Record<string,{source:string;hp:number}>;
  webSpent?:string[];
  drain?:Record<string,number>;
  drainApplications?:import("../expedition").LifeDrainApplications;
  guardians?:{id:string;cells:Hex[];tier:number;dc:number;rounds:number;elapsedMs?:number;dealt:number;turn?:string;entered?:string[]}[];
  spiritualWeapon?:{position:Hex;tier:number;source:string;rounds:number;elapsedMs?:number};
  delayedCast?:{command:Extract<Command,{kind:"cast"}>;round:number;source:string;metamagic?:number;grant?:"warlock"};
  companionCasts?:Record<string,{spell:string;tier:number;target:string;round:number}>;
  slowCasts?:Record<string,{targets?:string[];spell:string;tier:number;center?:Hex;target?:string;targetName?:string;round:number}>;
  iceStorms?:{caster:string;center:Hex;round:number}[];
  summons?:{ids:string[];rounds:number;elapsedMs?:number;beast:string;mighty?:boolean;order?:"auto"|"focus"|"defend";target?:string;
    orders?:Record<string,{order:"auto"|"focus"|"defend";target?:string}>};
  mounts?:MountOption[];
  // Stable inventory identity survives dismounts and later encounters.
  mountWards?:{id:string;conditions:Frame["conditions"]}[];
  mount?:MountOption&{independent?:true;riding:boolean;position:Hex;personal:number;movement:number;action?:"dash"|"disengage"|"dodge"|"attack";dodgeLost?:boolean;changed?:boolean;prone?:boolean;paralysis?:number;
    stable?:boolean;venom?:number;venomElapsedMs?:number;wakeRounds?:number;wakeElapsedMs?:number};

  features?:FeatureOption[];
  effects?:Record<string,number>;
  wild?:import("../../server/primalFeatures").WildForm;
  stunTarget?:string;
  biome?:string;
  nearbyTypes?:string[];
  boss?:{
    id:string;template:string;phase:number;points:number;lastLair:Record<string,number>;
    lastAction?:string;interrupt?:boolean;warning?:string;warCry?:boolean;
    scheduledRound?:number;
  };
  victory?:import("../lootEngine").LootResult&{
    claimId:string;defeatedEnemies:string[];
    xpBreakdown:{totalXp:number;partySize:number;xpPerMember:number;monsterXp:{name:string;xp:number}[]};
  };
  courageRange?:10|30;
  feralSenses?:boolean;
  elusive?:boolean;
  sight?:import("./cover").SightMap;
  dayClockAtStart?:number;
  speed?:number;
  dashes?:number;
  mobileTargets?:string[];
  grip?:{target:string;source:string;dc:number;light:boolean};
  disengaged?:boolean;
  spentReactions?:string[];
  walk?:Hex[];
  moveOptions?:Record<string,number>;
  walkEntry?:Hex;
  walkMountId?:string;
  mountWalk?:{path:Hex[];track:Hex[]};
  ready?:{completedCast?:{caster:string;spell:string;partyHp?:Record<string,number>};trigger?:"afterMove"|"afterCast"|AttackTrigger|"allyEntry"|"allyHit"|"allySpell"|"allySpellDown";weapon:string;reach:number;ranged?:boolean;spell?:string;tier?:number;source?:string};
  readyOptions?:{spell:string;tier:number;range:number;hitOnly?:boolean}[];
  spellZone?:{elapsedMs?:number;wall?:ForceWall;boundMount?:boolean;name:string;center:Hex;tier:number;dc:number;rounds:number;entered:string[];turn?:string;target?:string;reach?:number;burning?:Record<string,{round:number;index:number;elapsedMs?:number}>;burned?:string[];unaware?:string[];exempt?:string[];damageType?:string};
  guardTiers?:number[];
  dispelTargets?:{id:string;name:string;spells:string[]}[];
  counter?:{cube?:Hex;targets?:string[];target?:string;targetName?:string;center?:Hex;caster:string;name:string;spell:string;tier:number;tiers:number[];shield?:number};
  opportunity?:{afterMove?:true;sentinelAlternative?:string;attackTrigger?:AttackTrigger;sentinel?:boolean;recipients?:{id:string;name:string;hp:number;maxHp:number}[];healing?:"allyEntry"|"allyHit"|"allySpell"|"allySpellDown";movementSpent?:number;transitEntry?:Hex;afterCast?:string;afterAttack?:boolean;spells?:{spell:string;tier:number}[];readied?:boolean;ranged?:boolean;mover:string;target:string;path:Hex[];weapon:string;name:string};
  resources?:Setup["resources"];
  surged?:boolean;
  attacked?:boolean;
  reckless?:"armed"|"active";
  choices?:import("./abilities").Choice[];
  cunning?:boolean;
  smite?:{target:string;parts:import("./resolution").Part[];options:Omit<import("./resolution").DamageOptions,"onDamage">;
    choices:{tier:number;dice:string}[]};
  stepSources?:{label:string;tier:number;item?:string}[];
  revivals?:Record<string,{round:number;turn?:string;remainingMs:number;bodyMs?:number}>;
  deathSaves?:Record<string,import("../combat").DeathSaveState>;
  clawTurns?:Record<string,number>;
  ambushed?:string[];
  regeneration?:Record<string,"pending"|"blocked">;
  sequence?:{actor:string;target:string;weapons:string[];outcome?:SwingResult};
  help?:{target:string;ally:string};
  // Opt-in Protection style reaction. An actor id or "any" for this encounter.
  protect?:string;
  pending?:PendingHit;reacted?:boolean;partyResources:Record<string,{used:Record<string,number>;wind:boolean}>;
  salt:string;levels:number[];

  id:string;revision:number;quest:string;zone:string;encounter:string;origin:Hex;mapRevision:string;
  rules:Setup["rules"];initiative:InitiativeState;round:number;phase:"opening"|"player"|"others"|"reaction"|"lost"|"won"|"left";
  position:Hex;movement:number;slots:number;loadingShot?:boolean;sneak:boolean;maxHp:number;frame:Frame;
  monsters:{id:string;template:string;summoned?:boolean;xp?:number;name:string;maxHp:number;ac:number;resistances:string[];immunities:string[];vulnerabilities:string[]}[];
};
// 2014 Charmed prevents hostile targeting of the source, including on
// reactions. The Inn vampire also takes the next action with its Gaze.
export function charmedBy(b:Battle,actor:Pick<Frame,"conditions">,target:string){
  return b.rules.edition==="2014"&&actor.conditions.some(c=>c.id==="charmed"&&c.duration!==0&&
    (c.source===target||c.source==="inn-boss:Charm Gaze"&&target===b.boss?.id));
}

export function mobileDash(b:Battle){
  return b.rules.edition==="2014"&&!!b.mobileTargets&&!!b.dashes&&!b.mount?.riding;
}

export function playerSlowed(b:Battle){
  return b.rules.edition==="2014"&&b.frame.conditions.some(c=>c.duration!==0&&c.id.toLowerCase()==="slow");
}

// Distinguish a blocked choice from an actual expenditure. This lets a
// condition ending mid-turn restore choices without refunding anything.
export function slowLimit(b:Battle,cost:"Action"|"Bonus"|"Free"){
  if(cost==="Free"||!playerSlowed(b))return;
  if(cost==="Action"?b.frame.bonus:b.frame.action||b.slots)
    return "Slow · choose an action or a bonus action this turn";
}

export function freedomMoving(b:Battle,id="player"){
  if(b.rules.edition!=="2014")return false;
  if(id==="player")return !b.mount?.riding&&freedomProtected(b.frame.conditions);
  if(id==="inn-mount"){
    const mount=b.mount;
    return !!mount?.hp&&freedomProtected(b.mountWards?.find(a=>a.id==="mount:"+mount.id)?.conditions);
  }
  return freedomProtected(b.frame.party.find(a=>a.id===id)?.conditions);
}

export function playerMoveActor(b:Battle){
  return b.mount?.riding?"inn-mount":"player";
}

export function riderSpeed(b:Battle){
  return playerSlowed(b)&&!freedomProtected(b.frame.conditions)?Math.floor((b.speed??30)/2):b.speed??30;
}

export function currentSpeed(b:Battle){
  if(b.mount?.riding)return b.mount.independent||b.mount.venom||b.mount.paralysis||
    b.spellZone?.boundMount&&!freedomMoving(b,"inn-mount")||
    b.rules.edition==="2014"&&(b.webbing?.["inn-mount"]?.hp??0)>0?0:b.mount.speed;
  const speed=riderSpeed(b);
  return b.grip&&!b.grip.light&&b.rules.edition==="2014"?Math.floor(speed/2):speed;
}

export function dragCost(b:Battle){
  return b.grip&&!b.grip.light&&b.rules.edition==="2024"?5:0;
}

export type Receipt={battle?:Battle;revision:number;phase:Battle["phase"];round:number;events:Trace;strike?:StrikeResult;movement:number;position:Hex};
export type Started={battle:Battle;events:Trace;checkpoint?:string};
export const key=(h:Hex)=>h.q+","+h.r;
export function* reachable(start:Hex,terrain:Record<string,number>,occupied:Hex[],budget:number,blockedEdge?:(from:Hex,to:Hex)=>boolean,transit?:ReadonlySet<string>){
  const blocked=new Set(occupied.map(key));
  const queue=[{pos:start,cost:0,path:[] as Hex[]}];
  const costs=new Map([[key(start),0]]);
  while(queue.length){
    queue.sort((a,b)=>b.cost-a.cost);
    const cur=queue.pop()!;
    if(cur.cost!==costs.get(key(cur.pos))) continue;
    if(cur.cost>0&&!transit?.has(key(cur.pos)))yield cur;
    for(const pos of getHexNeighbors(cur.pos.q,cur.pos.r)){
      const k=key(pos),step=terrain[k],cost=cur.cost+step;
      if(!step||blocked.has(k)||cost>budget||cost>=(costs.get(k)??Infinity)||blockedEdge?.(cur.pos,pos)) continue;
      costs.set(k,cost);
      queue.push({pos,cost,path:[...cur.path,pos]});
    }
  }
}
export function route(start:Hex,to:Hex,terrain:Record<string,number>,occupied:Hex[],budget:number,blockedEdge?:(from:Hex,to:Hex)=>boolean){
  for(const cell of reachable(start,terrain,occupied,budget,blockedEdge))if(key(cell.pos)===key(to))return cell;
  return null;
}

// Plan the entire detour before taking this turn's affordable prefix.
export function approach(start:Hex,target:Hex,terrain:Record<string,number>,occupied:Hex[],budget:number,blockedEdge?:(from:Hex,to:Hex)=>boolean){
  const path=route(start,target,terrain,occupied.filter(h=>key(h)!==key(target)),Infinity,blockedEdge);
  const steps:Hex[]=[];
  let pos=start,cost=0;
  for(const step of path?.path??[]){
    if(key(step)===key(target)||cost+terrain[key(step)]>budget) break;
    cost+=terrain[key(step)];
    pos=step;steps.push(step);
  }
  return {pos,cost,steps};
}

export function stillFighting(b:Battle,a:Frame["enemies"][number]){
  return a.currentHp>0||b.regeneration?.[a.id]==="pending";
}
