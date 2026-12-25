import {isAttackTrigger,attackTriggerText} from "@shared/rulesEngine/readyAttack";
import {threatensCamp} from "@shared/innCamp";
import {pipId} from "./innHalflingLucky";
import {startHeroism} from "./innHeroism";
import {playerMoveOptions, playerRoutes, returnFromSharedHex} from "./innMovement";
import {pruneProtection} from "./protectionChoices";
import {pruneWebbing} from "./spiderWeb";
import {attackWeb} from "./webAttack";
import {enterDrainApplications,reducedMaximum,syncMaximums} from "./drainLedger";
import {fireFormHero,pruneBurning} from "./fireForm";
import {restorationCast} from "./innRestoration";
import {secondWeapon,secondaryOptions} from "./twoWeapon";
import {enterZone,leaveZone} from "./zoneTravel";
import {enterGuardians,leaveGuardians,guardianTerrain} from "./guardianTravel";
import {enterWeapon,leaveWeapon} from "./spiritualTravel";
import {enterRevivals} from "./revivalClock";
import {enterMountRecovery} from "./mountRecovery";
import {enterVenom,venomPoisons,activeVenom} from "./venomLedger";
import type {InnVitals,TravelPack,TravelZone,TravelWeapon} from "@shared/expedition";
import {enterSummons,leaveSummons} from "./summonTravel";
import {enterFocus,syncMageArmor} from "./innOngoing";
import {dispelTargets} from "./dispel";
import {projectMonsterDefenses,pruneEnemyFocus} from "./monsterDamage";
import {cleanupSummons,summonOrder} from "./summons";
import {mountedOptions,mountedCommand,mountedAllowed,mountedCheck,mountId} from "./mounted";
import {guardTiers} from "./counterspell";
import {warOptions,readySpell,readyOptions,cancelReadiedSpell} from "./readiedSpell";
import {mageShield} from "./counterspell";
import {cleanupZone,escapeZone,checkWitchBolt,moveZone,zoneEnter,zoneStart} from "./spellZones";
import {completeCast,hasInvocation,stopFocus} from "./battleSpells";
import {markOpeningSurprise,previewSurprise,rollAmbush} from "./ambush";
import {spendAmmunition} from "./ammunition";
import {innMenu,runFeature} from "./innFeatures";
import {primalAllowed,primalAfterStrike,primalCleanup} from "./primalFeatures";
import {afterScoutMovement,breakHiding} from "./scoutFeatures";
import {mistyStep,stepSources} from "./mistyStep";
import {resolveCharacter} from "@shared/rulesEngine/character";
import {declareAttack,abilityChoices} from "@shared/rulesEngine/abilities";
import {finishSaves,partyBudget} from "./partyRecovery";
import {defeated} from "./firstAid";
import {getRacialTraits,RACE_DARKVISION} from "@shared/schema";
import {syncSight,syncCourage,heroAttackVision,observer,threatens} from "./battleVision";
import {weaponHit,finishHit} from "./divineSmite";
import {guidedTotal} from "./guidance";
import {expireFocus,playerCanReady,rangedTrigger,reactionWeapon,reveal} from "./opportunity";
import {specialAttack} from "./shove";
import {checkGrip,release,needsBothHands,escapeGrip} from "./grapple";
import {sightMap,requirePath} from "@shared/rulesEngine/cover";
import {tendCompanion} from "./firstAid";
import {resolvePlayerAction} from "./playerActions";
import {innParty} from "@shared/innParty";
import {runActor,walkHero,encounterBoss,rememberAmbush} from "./actorTurns";
import {createHash,randomUUID} from "node:crypto";
import {QuestOrchestrator} from "../client/src/lib/QuestOrchestrator";
import {convertQuestTemplateToQuestBlock} from "../client/src/lib/questAdapter";
import {QUEST_TEMPLATES} from "@shared/innQuests";
import {getAbilityMod,calculateMaxHP,walkingSpeed,initiativeRules} from "@shared/combatStats";
import {getHexNeighbors,hexDistance,type CombatPosition as Hex} from "@shared/combatAI";
import {MONSTER_REGISTRY} from "@shared/innMonsters";
import {getScaledAbilityScores,NPC_CLASS_TEMPLATES} from "@shared/npcCompanions";
import {active,cannotAct,createResolver,defaults,validRevivalPenalty,type Die,type Trace} from "@shared/rulesEngine/resolution";
import {resolveStrike,type StrikeResult} from "@shared/rulesEngine/strike";
import {playerSlowed,slowLimit,stillFighting,currentSpeed,charmedBy,key,type Battle,type Setup,type Command,type Receipt} from "@shared/rulesEngine/battle";
import type {Character} from "@shared/schema";

function requireRule(ok:unknown,message:string):asserts ok {
  if(!ok) throw new RangeError(message);
}

// Placement and subsequent movement must use the same connected component.
// Walkable islands across a river are not legal spawns for this encounter.
export function entryComponent(costs:Record<string,number>){
  requireRule(costs["0,0"],"Invalid entry hex");
  const terrain:Record<string,number>={"0,0":costs["0,0"]};
  const queue:Hex[]=[{q:0,r:0}];
  for(let i=0;i<queue.length;i++){
    for(const pos of getHexNeighbors(queue[i].q,queue[i].r)){
      const k=key(pos);
      if(!costs[k]||terrain[k])continue;
      terrain[k]=costs[k];
      queue.push(pos);
    }
  }
  return terrain;
}

// Keep a small, bounded cache of immutable generated zones. Never cache HP,
// commands or initiative rolls. Every encounter still checks quest ownership.
const plans=new Map<string,ReturnType<QuestOrchestrator["getState"]>>();
// Only server code may supply the clock and the expedition transfer.
type Travel={now:number;mountRecovery?:InnVitals["mountRecovery"];venom?:InnVitals["venom"];drain?:InnVitals["drain"];drainApplications?:InnVitals["drainApplications"];guardianEffects?:InnVitals["guardianEffects"];allies?:InnVitals["allies"];weaponEffect?:TravelWeapon;pack?:TravelPack;zoneEffect?:TravelZone};
export function createBattle(hero:Character,input:Setup,die:Die,ongoing:Battle["frame"]["conditions"]=[],travel?:Travel){
  const rawHero=hero,sheet=resolveCharacter(hero);
  hero=sheet.hero;
  const template=QUEST_TEMPLATES.find(q=>q.id===input.quest);
  requireRule(template&&Array.isArray(hero.activeQuests)&&hero.activeQuests.some(q=>q.questId===input.quest),"Quest is not active");
  requireRule(input.levels[0]===hero.level&&input.levels.length<=input.party.length+1,"Invalid party level");
  const planKey=JSON.stringify([template.id,input.salt,input.levels]);
  let plan=plans.get(planKey);
  if(!plan){
    const quest=convertQuestTemplateToQuestBlock(template);
    plan=new QuestOrchestrator(quest,hero.level,input.salt,input.levels).getState();
    if(plans.size>=8) plans.delete(plans.keys().next().value!);
    plans.set(planKey,plan);
  }
  const zone=plan.allZones.get(input.zone);
  const encounter=plan.encounterCache.get(input.zone)?.encounters.find(e=>e.id===input.encounter);
  requireRule(zone&&encounter?.enemies.length,"Unknown encounter");
  if(input.encounter.startsWith("socket_boss_")){
    const arena=plan.encounterCache.get(input.zone)?.bossEncounter;
    requireRule(template.bossId&&arena?.bossSpec.monsterId===template.bossId&&
      encounter.enemies.length===1&&encounter.enemies[0].monsterId===template.bossId,"Invalid boss encounter");
  }
  if(input.camp)requireRule(input.rules.edition==="2014"&&threatensCamp(zone.hexes,input.origin,encounter),"Encounter cannot reach camp");
  else requireRule(hexDistance(input.origin,encounter.hexPosition)<=encounter.triggerRadius,"Encounter out of reach");
  const costs:Record<string,number>={};
  const cells:Hex[]=[];
  for(const h of zone.hexes.values()) if(h.isWalkable){
    const p={q:h.q-input.origin.q,r:h.r-input.origin.r};
    costs[key(p)]=h.movementCost>=2?10:5;
    cells.push(p);
  }
  const terrain=entryComponent(costs);
  const roller=createResolver(die);
  const {guardians,ground}=enterGuardians(input,travel?.guardianEffects,travel?.now??0,terrain,
    1+input.party.length+encounter.enemies.length+(travel?.pack?.members?.length??0),entryComponent,roller.events);
  const occupied=new Set(["0,0"]);
  function spawn(preferred:Hex){
    const available=cells.filter(h=>ground[key(h)]&&!occupied.has(key(h)));
    const p=available.sort((a,b)=>hexDistance(a,preferred)-hexDistance(b,preferred))[0];
    requireRule(p,"No free cell");
    occupied.add(key(p));
    return p;
  }
  const drain:Record<string,number>={};
  function maximum(id:string,name:string,base:number){
    const amount=input.rules.edition==="2014"?travel?.drain?.[id]:undefined;
    const cap=reducedMaximum(base,amount);
    if(cap<base){
      drain[id]=amount!;
      roller.events.push({kind:"effect",message:name+" · Life Drain · maximum "+cap+" HP until long rest"});
    }
    return cap;
  }
  const maxHp=maximum("player",hero.name,calculateMaxHP(hero));
  const hp=Math.min(input.hp,maxHp);
  requireRule(hp>0,"Get help at the inn before starting a battle");
  const raised=(id:string)=>input.rules.edition==="2014"?
    validRevivalPenalty(travel?.allies?.[id]?.revivalPenalty):0;
  // Preserve encounter order. Two observers may rely on different senses
  // against the same foe. Neither needs another Stealth roll.
  const ambushStealth=encounter.socket.spawnPattern==="ambush"?rollAmbush(encounter.enemies,roller):undefined;
  const surpriseTraceAt=roller.events.length;
  const surprised=ambushStealth?.length&&input.rules.edition==="2024"?
    previewSurprise(hero,input.party,ambushStealth,roller.events):new Set<string>();
  const combatants:Battle["initiative"]["combatants"]=[];
  function add(id:string,name:string,type:"player"|"enemy"|"companion",dex:number,position:Hex,currentHp:number,maxHp:number){
    requireRule(!combatants.some(c=>c.id===id),"Duplicate actor");
    const dexMod=getAbilityMod(dex);
    const {bonus,mode:baseMode}=type==="player"?initiativeRules(hero,input.rules.edition,surprised.has(id)):
      {bonus:0,mode:input.rules.edition==="2024"&&surprised.has(id)?"low" as const:"sum" as const};
    // Initiative is a Dexterity check. Advantage cancels all sources of
    // disadvantage, including poison combined with untrained armor.
    const poisoned=input.rules.edition==="2014"&&type!=="enemy"&&travel&&
      activeVenom(travel.venom?.[id],travel.now)&&(type!=="player"||venomPoisons(hero));
    const mode=poisoned?(type==="player"&&sheet.initiativeAdvantage?"sum":"low"):baseMode;
    const label=mode==="high"?" · advantage":mode==="low"?" · disadvantage":"";
    const penalty=type==="companion"?raised(id):0;
    const lucky=input.rules.edition==="2014"&&(type==="player"?sheet.halflingLucky:type==="companion"&&id===pipId);
    const initiative=roller.roll(name+" · Initiative"+label+(penalty?" · Raise Dead −"+penalty:""),
      20,mode==="sum"?1:2,dexMod+bonus-penalty,mode,lucky).total;
    combatants.push({id,name,type,dexMod,initiative,position,currentHp,maxHp,isActive:currentHp>0,hasActed:false,hasMoved:false});
    const conditions:Battle["frame"]["conditions"]=[];
    if(penalty)conditions.push({id:"raise_dead",name:"Raise Dead · −"+penalty,duration:-1,
      source:"inn-revival",revivalPenalty:penalty});
    return {id,position,currentHp,temporaryHp:0,conditions};
  }
  const position={q:0,r:0};
  const pc=add("player",hero.name,"player",hero.dex,position,hp,maxHp);
  const monsters:Battle["monsters"]=[];
  const enemies=encounter.enemies.map((e,i)=>{
    const m=MONSTER_REGISTRY[e.monsterId];
    requireRule(m,"Missing monster template");
    const id="quest-enemy-"+encounter.id+"-"+i;
    monsters.push({id,template:e.monsterId,name:m.name,maxHp:m.hitPoints,ac:m.armorClass,resistances:m.damageResistances,xp:m.experiencePoints,
      immunities:m.damageImmunities,vulnerabilities:m.damageVulnerabilities});
    return add(id,m.name,"enemy",MONSTER_REGISTRY[e.monsterId].abilityScores.dex,
      spawn({q:e.position.q-input.origin.q,r:e.position.r-input.origin.r}),m.hitPoints,m.hitPoints);
  });
  for(const def of monsters)projectMonsterDefenses(def,input.rules.edition);
  const partyResources:Battle["partyResources"]={};
  const roster=innParty(hero.level);
  requireRule(input.party.length<=3,"Too many companions");
  const deathSaves:NonNullable<Battle["deathSaves"]>={};
  const party=input.party.map((p,i)=>{
    const template=roster.find(n=>"companion-"+n.id===p.id);
    requireRule(template&&template.class===p.class&&template.level===p.level&&template.maxHp===p.maxHp,"Invalid companion");
    if(!p.currentHp&&p.fallen){
      const {stable,successes,failures,dead}=p.fallen;
      deathSaves[p.id]={stable,successes,failures,dead:!!dead||failures>=3};
    }
    partyResources[p.id]=partyBudget(template,p,input.rules.edition);
    const npc=NPC_CLASS_TEMPLATES[p.class.toLowerCase()];
    const dex=npc?getScaledAbilityScores(npc.baseStats,npc.primaryAbility,p.level).dex:10;
    const cap=maximum(p.id,template.name,p.maxHp);
    const ally=add(p.id,template.name,"companion",dex,spawn({q:i%2?1:-1,r:i<2?-1:1}),Math.min(p.currentHp,cap),cap);
    if(!p.currentHp&&input.rules.edition==="2014")ally.conditions.push({id:"prone",name:"Prone",duration:-1,source:"fall"});
    return ally;
  });
  combatants.sort((a,b)=>b.initiative-a.initiative||b.dexMod-a.dexMod);
  const player=combatants[0].type==="player";
  const sight=sightMap(zone.hexes.values(),input.origin);
  if(input.rules.edition==="2014"&&sheet.stats.blindsight>0)sight.playerBlindsight=sheet.stats.blindsight;
  if(input.rules.edition==="2014"&&hasInvocation(hero,"Devil's Sight"))sight.devilsSight=true;
  if(zone.biome==="cave"||zone.biome==="dungeon"){
    const darkvision=(name:string)=>getRacialTraits(name)?.darkvision??
      RACE_DARKVISION[name.trim().toLowerCase().replace(/[ _]+/g,"-")];
    const playerRange=Math.max(sheet.stats.darkvision,(hero.subrace?darkvision(hero.subrace):undefined)??darkvision(hero.race)??0);
    const lights=[...zone.hexes.values()].filter(h=>h.object==="torch"||h.pointOfInterest==="camp")
      .map(h=>({q:h.q-input.origin.q,r:h.r-input.origin.r,bright:4,radius:input.rules.edition==="2014"&&h.object==="torch"?8:4}));
    sight.dark={playerRange,lights};
  }
  const nearbyTypes=[...new Set(plan.encounterCache.get(input.zone)?.encounters
    .flatMap(enc=>enc.enemies.map(e=>MONSTER_REGISTRY[e.monsterId]?.type)).filter(Boolean))];
  const battle:Battle={biome:zone.biome,nearbyTypes,sight,speed:walkingSpeed(hero,input.rules.edition),deathSaves,resources:structuredClone(input.resources),id:randomUUID(),partyResources,salt:input.salt,levels:input.levels,quest:input.quest,zone:input.zone,encounter:input.encounter,origin:input.origin,
    mapRevision:createHash("sha256").update(JSON.stringify({terrain,sight})).digest("hex"),rules:input.rules,revision:0,
    phase:player?"player":"opening",round:1,position,movement:0,maxHp,slots:0,sneak:false,monsters,
    initiative:{combatants,currentIndex:0,roundNumber:1,isPlayerTurn:player,turnPhase:"movement"},
    frame:{hp,temp:0,raging:false,conditions:pc.conditions,action:false,bonus:false,enemies,party}};
  // The surrounding expedition runs in accelerated time. Once initiative
  // starts, pause that snapshot and add only six seconds per combat round.
  if(input.rules.edition==="2014"&&travel&&Number.isSafeInteger(travel.now)&&
    plan.quest.zones.find(def=>def.id===input.zone)?.openSky)
    battle.dayClockAtStart=travel.now;
  if(Object.keys(drain).length)battle.drain=drain;
  enterDrainApplications(battle,travel?.drainApplications);
  // New Inn Mages trade Fly for Slow and Prestidigitation for
  // Shocking Grasp. Existing encounters retain the original loadout.
  if(input.rules.edition==="2014")for(const m of monsters){
    if(m.template!=="mage")continue;
    const effects=battle.effects??={};
    effects["mage:"+m.id+":slowPrepared"]=1;
    effects["mage:"+m.id+":shockPrepared"]=1;
  }
  if(input.rules.edition==="2014"&&travel?.mountRecovery)
    enterMountRecovery(battle,rawHero,travel.mountRecovery,travel.now,roller.events);
  if(input.rules.edition==="2014"&&ongoing.length){
    battle.frame.conditions.push(...ongoing);
    enterFocus(battle,hero,ongoing);
    // Initiative is a Dexterity check. An active Guidance handed off by
    // the server is spent here once, before we choose the opening actor.
    if(battle.frame.focus?.spellName==="guidance"){
      for(const t of combatants){
        if(t.type==="enemy"||!t.currentHp)continue;
        t.initiative=guidedTotal(battle,roller,hero.id,t.id,t.name+" · Initiative",t.initiative);
      }
      combatants.sort((a,b)=>b.initiative-a.initiative||b.dexMod-a.dexMod);
      battle.initiative.isPlayerTurn=combatants[0].type==="player";
      battle.phase=battle.initiative.isPlayerTurn?"player":"opening";
    }
    syncMageArmor(battle,hero,roller.events);
    for(const c of ongoing)if(battle.frame.conditions.includes(c)||battle.frame.party.some(a=>a.conditions.includes(c)))
      roller.events.push({kind:"effect",message:c.name+" continues · "+c.duration+" rounds remaining"});
  }
  if(travel?.venom)enterVenom(battle,travel.venom,travel.now,roller.events,hero);
  if(guardians.length)battle.guardians=guardians;
  if(travel)enterRevivals(battle,travel.allies,travel.now);
  syncSight(battle,hero);
  if(travel?.weaponEffect)enterWeapon(battle,travel.weaponEffect,travel.now,roller.events);
  if(travel?.zoneEffect&&!travel.pack&&!ongoing.some(c=>c.id==="guidance"))
    enterZone(battle,hero.id,travel.zoneEffect,travel.now,roller);
  if(input.rules.edition==="2014"&&ambushStealth?.length){
    // Sense checks need loaded conditions and actual spawn positions.
    // In 2014 surprise does not modify initiative or consume another die.
    const surpriseEvents:typeof roller.events=[];
    markOpeningSurprise(battle,hero,input.party,ambushStealth,surpriseEvents,raised);
    roller.events.splice(surpriseTraceAt,0,...surpriseEvents);
  }
  if(input.rules.edition==="2014"&&travel?.pack)
    enterSummons(battle,ground,travel.pack,travel.now,roller,ambushStealth,hero.id);
  syncCourage(battle,hero);
  const controller=encounterBoss(battle,ground,hero,roller);
  controller?.beforeTurn();
  // Automatic actors run zoneStart in runActor. When the hero wins
  // initiative, the first client command otherwise skips this boundary.
  if(battle.phase==="player")startHeroism(battle,"player",roller.events);
  if(battle.phase==="player"&&battle.spellZone){
    zoneStart(battle,hero,roller,"player",true);
    const turn=combatants.find(t=>t.type==="player")!;
    turn.currentHp=battle.frame.hp;
    turn.isActive=turn.currentHp>0;
    if(defeated(battle)){
      battle.phase="lost";
      battle.initiative.isPlayerTurn=false;
    }
  }
  controller?.phases();
  battle.dispelTargets=dispelTargets(battle,hero);
  battle.mounts=mountedOptions(rawHero,battle);
  battle.guardTiers=guardTiers(battle,hero);
  battle.readyOptions=readyOptions(hero,battle);
  battle.stepSources=stepSources(hero,battle);
  syncMaximums(battle);
  const openTerrain=guardianTerrain(battle,terrain);
  if(battle.rules.edition==="2014")battle.moveOptions=playerMoveOptions(battle,openTerrain,hero);
  battle.features=innMenu(hero,battle,openTerrain);
  battle.choices=abilityChoices(hero,battle);battle.cunning=bonusMovement(sheet,battle);
  return {battle,terrain,events:roller.events};
}

// Restore nested frames in place so references held by a simulation stay live.
// Battle snapshots contain only JSON objects, arrays and scalar values.
function restoreFrame(target:object,source:object){
  const live=target as Record<string,unknown>,saved=source as Record<string,unknown>;
  for(const key of Object.keys(live))if(!Object.hasOwn(saved,key))delete live[key];
  for(const [key,value] of Object.entries(saved)){
    const current=live[key];
    if(value===current)continue;
    if(value&&current&&typeof value==="object"&&typeof current==="object"&&Array.isArray(value)===Array.isArray(current))
      restoreFrame(current,value);
    else live[key]=value;
  }
  if(Array.isArray(target)&&Array.isArray(source))target.length=source.length;
}

// In-memory simulations need the same rollback guarantee as database callers.
// Keep successful object identities for consumers holding actor references.
export function advanceBattle(b:Battle,terrain:Record<string,number>,hero:Character,c:Command,die:Die,travel?:Travel):Receipt{
  const before=structuredClone(b);
  const sheetState={...hero,spells:structuredClone(hero.spells),inventory:structuredClone(hero.inventory)};
  try{
    const receipt=applyCommand(b,terrain,sheetState,c,die,travel);
    hero.spells=sheetState.spells;
    hero.inventory=sheetState.inventory;
    return receipt;
  }catch(error){
    restoreFrame(b,before);
    throw error;
  }
}

function applyCommand(b:Battle,terrain:Record<string,number>,hero:Character,c:Command,die:Die,travel?:Travel):Receipt{
  const baseTerrain=terrain;
  terrain=guardianTerrain(b,baseTerrain);
  // Route the combat feature menu through the same server-only completion
  // checks. A browser cannot submit a new spell, tier, target or price.
  if(c.kind==="feature"&&c.allocation&&c.id!=="divine:preserveLife")throw new RangeError("Unexpected healing allocation");
  if(c.kind==="feature"&&c.id==="finish-cast")c={kind:"completeCast"};
  if(c.kind==="feature"&&(c.id==="drink-antitoxin"||c.id==="drink-antitoxin:fast"))
    c={kind:"drink",name:"Antitoxin",...(c.id.endsWith(":fast")?{fast:true}:{})};
  if(b.rules.edition==="2014"&&c.kind==="feature"&&c.id.startsWith("divine:spare:"))
    c={kind:"cast",spell:"Spare the Dying",tier:0,target:c.id.slice("divine:spare:".length)};
  if(c.kind==="feature"&&c.id.startsWith("restore:"))c=restorationCast(c.id,b);
  let secondary:ReturnType<typeof secondWeapon>;
  if(c.kind==="feature"&&c.id.startsWith("offhand:")){
    const id=c.id;
    secondary=secondWeapon(hero,b);
    requireRule(secondary&&secondaryOptions(hero,b).some(o=>o.id===id),"Off-hand attack unavailable");
    c={kind:"strike",target:id.slice("offhand:".length)};
  }
  const raw=hero,sheet=resolveCharacter(raw);
  hero=sheet.hero;
  rememberAmbush(b,hero);
  syncSight(b,hero);
  syncCourage(b,hero);
  const f=b.frame;
  if(b.rules.edition==="2014"&&sheet.feats.has("mobile")&&b.phase==="player")b.mobileTargets??=[];
  else if(!sheet.feats.has("mobile")||b.rules.edition!=="2014")delete b.mobileTargets;
  const pendingCast=b.delayedCast;
  pruneBurning(b);
  const hadFoes=f.enemies.some(e=>stillFighting(b,e));
  const playerTurn=b.phase==="player",priorLink=b.spellZone,priorAction=f.action,priorSlots=b.slots;
  let events:Trace=[],strike:StrikeResult|undefined;
  const gearEvents:Trace=[];
  syncMageArmor(b,hero,gearEvents);
  const log=(message:string)=>events.push({kind:"effect",message});
  requireRule(b.phase!=="lost"&&b.phase!=="left"&&b.phase!=="won","Battle is closed");
  // A confirmed 2014 hit still owes weapon damage and contact effects
  // when the player declines to spend a slot. Allow withdrawal from
  // legacy empty prompts that have no damage packet to resolve.
  const canWithdraw=c.kind==="leave"&&(b.rules.edition!=="2014"||!b.smite?.parts.length);
  requireRule(!b.smite||c.kind==="smite"||canWithdraw,"Resolve Divine Smite first");
  requireRule(c.kind!=="leave"||!b.burning,"The party is still burning. Resume combat and use Douse flames before withdrawing.");
  primalAllowed(b,hero,c);
  const from=key(b.position);
  if(c.kind==="smite"){
    const r=createResolver(die,{...defaults,...b.rules});
    finishHit(hero,b,c.tier,r);
    events=r.events;
  }else if(c.kind==="leave"){
    delete b.smite;
    returnFromSharedHex(b,terrain);
    delete b.walk;
    b.phase="left";
    log("Party withdrew");
  }
  else if(c.kind==="release"){
    requireRule(b.grip,"No active hold");
    release(b,events,"released voluntarily");
  }else if(c.kind==="dropFocus"){
    requireRule(f.focus,"No active concentration");
    log("Concentration ended · "+f.focus.spellName);
    stopFocus(b,hero.id);
  }else if(c.kind==="counter"||c.kind==="advance"||c.kind==="react"||c.kind==="opportunity"||c.kind==="end"){
    const shot=c.kind==="opportunity"&&c.choice==="strike"&&b.opportunity?.ranged?b.opportunity.mover:undefined;
    events=runActor(b,terrain,hero,c,die);
    if(shot)spendAmmunition(raw,b,shot,events);
  }else{
    requireRule(b.phase==="player","Wait for your turn");
    mountedAllowed(b,c);
    const speed=currentSpeed(b);
    if(c.kind==="strike"||c.kind==="grapple"||c.kind==="shove")
      requireRule(!charmedBy(b,f,c.target),"Cannot attack the creature charming you");
    const foes=f.enemies.filter(e=>e.currentHp>0);
    const allies=f.party.filter(e=>e.currentHp>0);
    {
      const ids=active(f.conditions);
      requireRule(f.hp>0&&!cannotAct(ids),"Cannot act");
      if(b.rules.edition==="2014"&&ids.has("surprised")&&!sheet.feats.has("alert")){
        requireRule(sheet.levels.barbarian>=7&&c.kind==="ability"&&c.name==="Rage","Surprised until end of turn");
        f.conditions=f.conditions.filter(s=>s.id.toLowerCase()!=="surprised");
      }
      // Ability, feature and spell menus validate their own cost. Check
      // direct commands before rolling, spending resources or moving.
      if(playerSlowed(b)){
        switch(c.kind){
          case "strike":case "shove":case "grapple":
            requireRule(!b.attacked,"Slow · one attack per turn");
            break;
        }
        let blocked:string|undefined;
        switch(c.kind){
          case "step":blocked=slowLimit(b,"Bonus");break;
          case "disengage":case "dash":blocked=slowLimit(b,c.bonus?"Bonus":"Action");break;
          case "moveZone":blocked=slowLimit(b,b.spellZone?.name==="flaming sphere"?"Bonus":"Action");break;
          case "drink":blocked=slowLimit(b,c.fast?"Bonus":"Action");break;
          case "completeCast":case "strike":case "shove":case "grapple":case "escape":case "escapeZone":
          case "ready":case "readySpell":case "help":case "stabilize":case "lay":
            blocked=slowLimit(b,"Action");break;
        }
        if(blocked)throw new RangeError(blocked);
      }
      if(c.kind==="completeCast"){
        requireRule(b.rules.edition==="2014"&&b.delayedCast&&b.round===b.delayedCast.round+1,
          "No delayed spell to finish this turn");
        requireRule(!f.action&&!b.slots,"Action already spent");
        const r=createResolver(die,{...defaults,...b.rules});
        completeCast(b,hero,r,terrain);
        events=r.events;
      }else if(c.kind==="summonOrder"){
        summonOrder(b,c,events);
      }else if(c.kind==="mount"||c.kind==="dismount"||c.kind==="mountGuard"||c.kind==="mountAction"){
        const r=createResolver(die,{...defaults,...b.rules});
        const prior=b.position;
        mountedCommand(raw,b,c,r);
        if(c.kind==="mount"&&hexDistance(prior,b.position)>0)zoneEnter(b,hero,r,"player",prior,false,false);
        events=r.events;
      }else if(c.kind==="feature"&&c.id.startsWith("cut-web:")){
        events=attackWeb(b,hero,raw,c.id.slice("cut-web:".length),die);
      }else if(c.kind==="feature"){
        const r=createResolver(die,{...defaults,...b.rules});
        runFeature(hero,b,c.id,r,terrain,c.allocation);
        if(b.effects?.dismountLanding&&b.walk)r.events.push(...walkHero(b,terrain,hero,die));
        events=r.events;
      }else if(c.kind==="shove"||c.kind==="grapple"){
        events=specialAttack(b,terrain,hero,c,die);
        if(b.rules.edition==="2014")declareAttack(b,events,c.target);
        else (b.effects??={}).rageExtend=1;
      }else if(c.kind==="escapeZone"){
        const r=createResolver(die,{...defaults,...b.rules});
        requireRule(escapeZone(b,hero,r,"player"),"No spell restraint to escape");
        events=r.events;
      }else if(c.kind==="escape"){
        const r=createResolver(die,{...defaults,...b.rules});
        escapeGrip(b,hero,r);
        events=r.events;
      }else if(c.kind==="readySpell"||c.kind==="moveZone"){
        const r=createResolver(die,{...defaults,...b.rules});
        if(c.kind==="readySpell"){
          const healing=c.spell.trim().toLowerCase().replace(/[-_ ]+/g," ")==="cure wounds";
          requireRule(!c.trigger||b.rules.edition==="2014"&&
            (healing?c.trigger==="allyEntry"||c.trigger==="allyHit"||c.trigger==="allySpell"||c.trigger==="allySpellDown":isAttackTrigger(c.trigger)||c.trigger==="afterMove"||c.trigger==="afterCast"),
            "Choose a 2014 spell matching this trigger");
          readySpell(hero,b,c.spell,c.tier,c.range,r,c.trigger);
          if(c.trigger&&b.ready){
            b.ready.trigger=c.trigger;
            r.events.push({kind:"effect",message:c.trigger==="allyEntry"?"Ready · when a wounded companion enters reach":
              c.trigger==="allySpellDown"?"Ready · when a visible enemy spell drops a companion in reach to 0 HP":
              c.trigger==="allySpell"?"Ready · when a visible enemy spell costs a companion in reach HP":
              c.trigger==="allyHit"?"Ready · when a visible enemy wounds an ally or mount in reach on its turn":
              c.trigger==="afterMove"?"Ready · after a visible enemy moves a step in range":
              c.trigger==="afterCast"?"Ready · after a visible enemy completes a one-action spell on its turn":
              "Ready · after a visible enemy "+attackTriggerText[c.trigger]+" on its turn"});
          }
        }
        else{
          requireRule(terrain[key(c.to)],"Choose an open hex");
          moveZone(b,hero,r,c.to,terrain);
        }
        events=r.events;
      }else if(c.kind==="ready"){
        requireRule(!b.ready,"Already holding a readied action");
        requireRule(!f.action&&!b.slots&&playerCanReady(b),"Ready action unavailable");
        const {name,reach}=c.range?rangedTrigger(b,hero,c.range):reactionWeapon(b,hero);
        requireRule(!c.trigger||b.rules.edition==="2014","This trigger requires 2014 rules");
        b.ready={weapon:name,reach,...(c.trigger?{trigger:c.trigger}:{}),...(c.range?{ranged:true}:{})};
        f.action=true;
        log("Ready · "+name+(c.trigger==="afterMove"?" after an enemy moves a step within ":c.trigger==="afterCast"?" after an enemy completes a one-action spell within ":c.trigger?" after an enemy "+attackTriggerText[c.trigger]+" on its turn within ":" when a visible enemy enters ")+reach+" ft");
      }else if(c.kind==="help"){
        requireRule(!f.action&&!b.slots,"Action already spent");
        const target=foes.find(a=>a.id===c.target);
        const ally=allies.find(a=>a.id===c.ally);
        requireRule(target&&ally&&hexDistance(target.position,b.position)===1,"Choose an adjacent foe and a conscious ally");
        requirePath(b,b.position,target.position);
        b.help={ally:ally.id,target:target.id};
        f.action=true;
        log("Help · "+b.initiative.combatants.find(t=>t.id===ally.id)!.name+" has advantage on the first attack against "+b.monsters.find(m=>m.id===target.id)!.name);
      }else if(c.kind==="stabilize"){
        const r=createResolver(die);
        tendCompanion(b,hero,c.target,r);
        events=r.events;
      }else if(c.kind==="cast"||c.kind==="ability"||c.kind==="lay"||c.kind==="drink"){
        // Floating weapons use the sight map, including water and other
        // non-walkable spaces. Their spell handler still checks walls and range.
        if(c.kind==="cast"&&c.center&&!(b.rules.edition==="2014"&&/^spiritual[-_ ]+weapon$/i.test(c.spell.trim())))
          requireRule(terrain[key(c.center)],"Choose an open hex");
        events=resolvePlayerAction(b,c.kind==="drink"?raw:hero,c,die,terrain);
      }else if(c.kind==="step"){
        const prior=b.position;
        const r=createResolver(die,{...defaults,...b.rules});
        const result=mistyStep(hero,b,terrain,c,r);
        r.events.push({kind:"effect",message:result});
        if(b.position!==prior)zoneEnter(b,hero,r,"player",prior,true);
        events.push(...r.events);
      }else if(c.kind==="move"){
        requireRule(!["restrained","grappled","petrified"].some(id=>ids.has(id)),"Movement prevented");
        const {cells,blockedByFear}=playerRoutes(b,terrain,hero);
        requireRule(!blockedByFear(b.position,c.to),"Frightened · cannot approach the source of fear");
        const destination=key(c.to);
        let path:Battle["walk"];
        for(const cell of cells)if(key(cell.pos)===destination){
          path=cell.path;
          break;
        }
        requireRule(path,"Blocked route or insufficient movement");
        b.walk=path;
        events=walkHero(b,terrain,hero,die);
      }else if(c.kind==="disengage"||c.kind==="dash"){
        requireRule(c.kind!=="dash"||!ids.has("grappled")&&!ids.has("restrained"),"Speed is zero");
        requireRule(c.kind==="dash"||!b.disengaged,"Already disengaged");
        if(c.bonus){
          requireRule(bonusMovement(sheet,b)&&!f.bonus,"Bonus movement unavailable");
          f.bonus=true;
        }else{
          requireRule(!f.action&&!b.slots,"Action already spent");
          f.action=true;
        }
        const label=c.bonus?(sheet.cunning?"Cunning Action":c.kind==="dash"?"Step of the Wind":"Patient Defense")+" · ":"";
        if(c.kind==="dash"){
          b.dashes=(b.dashes??0)+1;
          b.movement-=speed;
          log(label+"Dash · "+speed+" ft extra movement");
        }else{
          b.disengaged=true;
          log(label+"Disengage · movement avoids opportunity attacks this turn");
        }
      }else if(c.kind==="stand"){
        requireRule((b.rules.edition!=="2014"||speed>0&&!b.mount?.riding)&&ids.has("prone")&&!ids.has("grappled")&&!ids.has("restrained")&&b.movement<=speed-Math.floor(speed/2),
          "Cannot stand without half your speed available");
        f.conditions=f.conditions.filter(x=>x.id!=="prone");
        b.movement+=Math.floor(speed/2);
        log("Stood up · "+Math.floor(speed/2)+" ft of movement spent");
      }else{
        requireRule(secondary||!f.action&&b.slots<4,"Action already spent");
        const target=foes.find(e=>e.id===c.target),def=b.monsters.find(m=>m.id===c.target);
        requireRule(target&&def,"Target is not active");
        requireRule(!b.grip||!needsBothHands(hero),"Release the grapple before using this weapon");
        const counterTier=c.kind==="strike"?c.counterTier:undefined;
        if(counterTier!==undefined)requireRule(guardTiers(b,hero).includes(counterTier),"Counterspell guard unavailable");
        strike=resolveStrike(hero,{battle:b.id,round:b.round,slot:secondary?0:b.slots,...b.rules,
          playerCombatPosition:b.position,playerConditions:f.conditions,playerIsRaging:f.raging,
          allies:allies.filter(a=>!cannotAct(active(a.conditions))).map(a=>a.position),hostiles:foes.filter(e=>threatens(b,e,observer(b))).map(e=>e.position),
          enemy:{...def,...target,specialResistances:[]}},die,b.sneak,false,requirePath(b,b.position,target.position),weaponHit(hero,b,target),{secondary,...heroAttackVision(b,hero,observer(b),target),loadingShot:b.loadingShot??(b.slots>0),mageShield:r=>mageShield(b,hero,target,r,counterTier),reckless:!!b.reckless});
        declareAttack(b,events,strike.melee?target.id:undefined);
        target.currentHp=strike.hp;target.temporaryHp=strike.temporaryHp;
        primalAfterStrike(b,hero,target.id,strike.hit);
        if(strike.loadingShot)b.loadingShot=true;
        b.sneak=strike.sneakUsed;
        if(secondary){
          f.bonus=true;
          log("Two-Weapon Fighting · "+secondary.name+" · bonus action");
        }else{
          f.action=strike.spent;b.slots++;
          if(strike.melee&&secondWeapon(hero,b))(b.effects??={}).pairedRound=b.round;
        }
        reveal(b,f,hero.id);
        events.push(...strike.events);
        if(strike.hit&&strike.melee&&!b.smite){
          const contact=createResolver(die,{...defaults,...b.rules});
          fireFormHero(b,hero,target,contact);
          events.push(...contact.events);
        }
        if(!secondary)spendAmmunition(raw,b,target.id,events);
      }
    }
  }
  if(b.effects?.hidden||b.effects?.camouflage){
    if(from!==key(b.position))afterScoutMovement(b);
    if(c.kind==="opportunity"&&c.choice==="cast"||["cast","completeCast","readySpell","strike","step","grapple","shove"].includes(c.kind)||
      c.kind==="feature"&&/^(cut-web:|primal:(bite|flurry)|arcane:(tome|arcanum|armor|vigor))/.test(c.id))breakHiding(b);
    else if(b.effects.camouflage&&c.kind!=="end"&&c.kind!=="advance"&&
      !(c.kind==="feature"&&(c.id.startsWith("protect:")||c.id.startsWith("heroism:")||["scout:hide","scout:quick","scout:camouflage","drop-prone"].includes(c.id))))delete b.effects.camouflage;
  }
  if(b.mount&&!b.walk){
    const r=createResolver(die,{...defaults,...b.rules});
    mountedCheck(b,hero,r);
    events.push(...r.events);
  }
  if(b.phase!=="left"&&b.phase!=="reaction"){
    const r=createResolver(die,{...defaults,...b.rules});
    encounterBoss(b,terrain,hero,r)?.phases();
    events.push(...r.events);
    if(defeated(b))b.phase="lost";
  }
  // A dismissed or fallen spirit cannot hold up victory, even if it
  // vanished on the same hit that killed the last hostile.
  if(b.burning&&b.summons)cleanupSummons(b,events,false,true);
  pruneBurning(b);
  if(b.phase!=="left"&&b.phase!=="lost"&&!b.frame.enemies.some(e=>stillFighting(b,e))){
    if(!b.burning)b.phase="won";
    else if(hadFoes)log("Enemies defeated · use Douse flames under Combat features to put out the fire.");
  }
  if(["won","lost","left"].includes(b.phase))primalCleanup(b,events);
  checkGrip(b,events);
  const closed=["won","lost","left"].includes(b.phase);
  if(closed){
    delete b.mountWalk;
    delete b.delayedCast;
    delete b.companionCasts;
    delete b.slowCasts;
  }
  else if(playerTurn&&pendingCast&&b.round>pendingCast.round&&c.kind!=="completeCast"&&
    ((!priorAction&&f.action)||b.slots>priorSlots)&&c.kind!=="end"&&
    // A successful save can leave a fighter with a second action available.
    (playerSlowed(b)||b.surged||sheet.surgeUses<=(b.resources?.surges??0))){
    if(b.delayedCast===pendingCast)delete b.delayedCast;
    log("Slow · another action taken, "+pendingCast.command.spell+" wasted");
  }
  if(b.ready?.spell&&f.focus?.spellName!=="Readied spell")delete b.ready;
  if((b.rules.edition!=="2014"&&b.reacted)||!f.hp||cannotAct(active(f.conditions))||closed){
    if(b.ready?.spell)cancelReadiedSpell(b);
    delete b.ready;
  }
  if(closed&&travel)travel.guardianEffects=leaveGuardians(b,travel.now);
  if(closed&&travel)travel.weaponEffect=leaveWeapon(b,travel.now);
  if(closed&&travel)travel.zoneEffect=leaveZone(b,travel.now);
  if(b.spellZone&&(closed||f.focus?.spellName.toLowerCase()!==b.spellZone.name.toLowerCase()))delete b.spellZone;
  cleanupZone(b);
  checkWitchBolt(b,events,playerTurn&&priorLink===b.spellZone&&c.kind!=="moveZone"&&
    ((!priorAction&&f.action)||b.slots>priorSlots));
  if(b.rules.edition==="2014"&&["guidance","resistance"].includes(f.focus?.spellName.toLowerCase()??""))
    expireFocus(b,hero.id);
  if(closed&&travel)travel.pack=leaveSummons(b,travel.now,hero.id);
  cleanupSummons(b,events,closed,false,undefined,closed&&!!travel?.pack);
  pruneBurning(b);
  pruneWebbing(b,closed);
  pruneProtection(b,closed);
  for(const a of f.enemies)pruneEnemyFocus(a,events,false,b);
  if(closed)finishSaves(b,hero,die,events);
  if(gearEvents.length)events.unshift(...gearEvents);
  syncMageArmor(b,hero,events);
  b.mounts=mountedOptions(raw,b);
  b.dispelTargets=dispelTargets(b,hero);
  b.guardTiers=guardTiers(b,hero);
  b.readyOptions=readyOptions(hero,b);
  if(b.opportunity)b.opportunity.spells=warOptions(hero,b);
  raw.spells=hero.spells;
  b.stepSources=stepSources(hero,b);
  syncMaximums(b);
  const openTerrain=guardianTerrain(b,baseTerrain);
  if(b.rules.edition==="2014")b.moveOptions=playerMoveOptions(b,openTerrain,hero);
  b.features=innMenu(hero,b,openTerrain);
  b.choices=abilityChoices(hero,b);b.cunning=bonusMovement(sheet,b);
  b.revision++;
  const order=b.initiative;
  order.roundNumber=b.round;
  order.isPlayerTurn=b.phase==="player";

  for(const a of order.combatants){
    if(a.id===mountId&&b.mount?.independent){
      a.position=b.mount.position;
      a.currentHp=b.mount.hp;
      a.maxHp=b.mount.maxHp;
      a.isActive=a.currentHp>0;
      continue;
    }
    const actor=[...b.frame.party,...b.frame.enemies].find(e=>e.id===a.id);
    a.position=actor?.position??b.position;a.currentHp=actor?.currentHp??b.frame.hp;a.isActive=a.currentHp>0;
  }
  return {battle:b,revision:b.revision,position:b.position,movement:b.movement,phase:b.phase,round:b.round,events,strike};
}

function bonusMovement(sheet:ReturnType<typeof resolveCharacter>,battle:Battle){
  return sheet.cunning||(battle.rules.edition==="2024"&&sheet.levels.monk>=2);
}
