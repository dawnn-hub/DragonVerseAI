// Only run with a disposable server and its matching disposable DATABASE_URL.
import assert from "node:assert/strict";
import {db} from "../server/storage.ts";
import {characters,innRecovery,questBattles} from "../shared/schema.ts";
import {eq} from "drizzle-orm";
import {GAME_TIME_SCALE} from "../shared/gameTime.ts";
let cookie="";
async function api(path,body,status=200){
  const res=await fetch(process.env.TEST_ORIGIN+"/api/"+path,{method:body?"POST":"GET",
    headers:{cookie,"Content-Type":"application/json","X-Forwarded-Proto":"https"},body:JSON.stringify(body)});
  cookie=res.headers.get("set-cookie")?.split(";")[0]??cookie;
  const data=await res.json();
  assert.equal(res.status,status,JSON.stringify(data).slice(0,220));
  return data;
}
try{
  await api("auth/register",{email:crypto.randomUUID()+"@example.org",password:crypto.randomUUID()});
  const pc=await api("characters",{name:"Reya",level:8,class:"wizard",race:"human",int:18});
  const spells={prepared:["Counterspell","Shield","Cloud of Daggers"],slotsMax:{1:2,2:2,3:2},slotsUsed:{}};
  await db.update(characters).set({spells,inventory:[],equipment:{}}).where(eq(characters.id,pc.id));
  const id=crypto.randomUUID(),base="threshold/"+pc.id,path=base+"/battles/"+id;
  const state={id,revision:0,phase:"others",rules:{edition:"2014",flanking:false,autoDodge:false},round:1,
    levels:[8],position:{q:0,r:0},movement:0,maxHp:40,slots:0,partyResources:{},monsters:[
      {id:"e",name:"Mage",template:"mage",ac:12,maxHp:40,resistances:[],immunities:[],vulnerabilities:[]}],
    frame:{hp:40,temp:0,action:false,bonus:false,conditions:[],party:[],enemies:[
      {id:"e",position:{q:2,r:0},currentHp:40,temporaryHp:0,conditions:[]}]},
    initiative:{currentIndex:0,combatants:[{id:"e",type:"enemy",name:"Mage",isActive:true},
      {id:"player",type:"player",name:"Reya",isActive:true}]}};
  await db.insert(questBattles).values({id,characterId:pc.id,state,terrain:{"0,0":5,"1,0":5,"2,0":5}});
  const send=(revision,command)=>({commandId:crypto.randomUUID(),revision,command});
  await api(path,send(0,{kind:"advance"}));
  const pending=await api(path+"?resume=1");
  assert.deepEqual(pending.battle.counter.tiers,[3]);
  const answer=send(1,{kind:"counter",tier:3});
  const [a,b]=await Promise.all([api(path,answer),api(path,answer)]);
  assert.deepEqual(a,b);
  assert.equal(a.battle.frame.hp,40);
  assert.equal(a.battle.phase,"player");
  await api(path,send(1,{kind:"counter",tier:3}),409);
  const cast=send(2,{kind:"cast",tier:2,spell:"Cloud of Daggers",target:"ground",center:{q:1,r:0}});
  const result=await api(path,cast);
  assert.ok(result.events.some(e=>e.message?.includes("interrupted")));
  assert.equal(result.battle.spellZone,undefined);
  assert.equal(result.battle.frame.action,true);
  assert.deepEqual(await api(path,cast),result);
  assert.deepEqual((await api(base)).character.spells.slotsUsed,{2:1,3:1});
  console.log("Reloaded a Mage interrupt, replayed simultaneous reactions and verified both slot debits once.");
  // Resume an already restrained caster. A replay must preserve both the
  // original Strength roll and the action debit, including on a failed roll.
  const web=result.battle;
  web.frame.action=false;
  web.frame.focus={spellName:"web",spellLevel:2,roundsCast:1};
  web.frame.conditions.push({id:"restrained",source:"inn-zone",duration:-1,name:"web",spellLevel:2});
  web.spellZone={name:"web",center:web.position,dc:14,tier:2,rounds:599,entered:[]};
  await db.update(questBattles).set({state:web}).where(eq(questBattles.id,id));
  const attempt=send(web.revision,{kind:"escapeZone"});
  const [first,retry]=await Promise.all([api(path,attempt),api(path,attempt)]);
  assert.deepEqual(first,retry);
  assert.equal(first.battle.frame.action,true);
  assert.equal(first.battle.revision,web.revision+1);
  assert.ok(first.events.some(e=>e.name?.includes("Strength to escape")||e.message?.includes("restrained by web")||e.message?.includes("escapes web")));
  const resumed=await api(path+"?resume=1");
  assert.deepEqual(resumed.battle.frame.conditions,first.battle.frame.conditions);
  assert.equal(resumed.battle.frame.action,true);
  assert.deepEqual((await api(base)).character.spells.slotsUsed,{2:1,3:1});
  console.log("Concurrent Web escapes preserve the check, action and slot balances on reload.");
  const infernal=await api("characters",{name:"Cinder",level:3,class:"fighter",race:"tiefling",cha:16});
  const ambush={...structuredClone(state),id:crypto.randomUUID(),levels:[3]};
  const duel="threshold/"+infernal.id+"/battles/"+ambush.id;
  await db.insert(questBattles).values({id:ambush.id,characterId:infernal.id,state:ambush,terrain:{"0,0":5,"1,0":5,"2,0":5}});
  const volley=await api(duel,send(0,{kind:"advance"}));
  assert.equal(volley.battle.pending?.innateRebuke,true);
  assert.equal(volley.battle.phase,"reaction");
  const offer=await api(duel+"?resume=1");
  assert.deepEqual(offer.battle.pending,volley.battle.pending);
  const respond=send(1,{kind:"react",choice:"rebuke",tier:2,innate:true});
  const [reply,duplicate]=await Promise.all([api(duel,respond),api(duel,respond)]);
  assert.deepEqual(reply,duplicate);
  assert.equal(reply.battle.frame.hp,volley.battle.frame.hp);
  assert.equal(reply.battle.resources.features.infernalLegacy,1);
  const final=await api(duel+"?resume=1");
  assert.equal(final.battle.resources.features.infernalLegacy,1);
  assert.equal(final.battle.pending,undefined);
  assert.equal(final.battle.phase,"player");
  console.log("Innate Rebuke survives reload and debits once without repeating missile damage.");
  const druid=await api("characters",{name:"Briar",level:5,class:"druid",race:"human",wis:16});
  await db.update(characters).set({spells:{prepared:["Conjure Animals"],slotsMax:{3:2},slotsUsed:{}},
    inventory:[],equipment:{}}).where(eq(characters.id,druid.id));
  const forest={...structuredClone(state),id:crypto.randomUUID(),levels:[5],phase:"player"};
  forest.initiative.currentIndex=1;
  forest.monsters[0].template="goblin";
  forest.monsters[0].name="Goblin";
  const packPath="threshold/"+druid.id+"/battles/"+forest.id;
  const terrain=Object.fromEntries(Array.from({length:12},(_,q)=>[q+",0",5]));
  await db.insert(questBattles).values({id:forest.id,characterId:druid.id,state:forest,terrain});
  const castPack=send(0,{kind:"cast",spell:"Conjure Animals",tier:3,target:"ground",center:{q:3,r:0},beast:"wolf"});
  const wolves=await api(packPath,castPack);
  assert.equal(wolves.battle.summons.ids.length,8);
  assert.deepEqual(await api(packPath,castPack),wolves);
  const focus=send(1,{kind:"summonOrder",order:"focus",target:"e"});
  const commanded=await api(packPath,focus);
  const packReload=await api(packPath+"?resume=1");
  assert.deepEqual(packReload.battle.summons,commanded.battle.summons);
  assert.equal(packReload.battle.summons.target,"e");
  assert.equal(packReload.battle.frame.party.length,8);
  assert.deepEqual((await api("threshold/"+druid.id)).character.spells.slotsUsed,{3:1});
  console.log("Replayed a wolf pack cast and restored the focused order with one slot spent.");
  const sentinel=await api("characters",{name:"Finch",level:10,class:"wizard",race:"human",int:18});
  await db.update(characters).set({spells:{prepared:["Magic Missile","Wall of Force"],slotsMax:{1:2,5:2},slotsUsed:{}},
    classFeatures:{feats:["War Caster","Mounted Combatant"]},
    inventory:[{id:"charger",name:"Warhorse",quantity:1}],equipment:{}}).where(eq(characters.id,sentinel.id));
  const sentry="threshold/"+sentinel.id;
  const fleeing={...structuredClone(state),id:crypto.randomUUID(),levels:[10]};
  Object.assign(fleeing.monsters[0],{name:"Zombie",template:"zombie"});
  fleeing.frame.enemies[0].position.q=1;
  fleeing.frame.enemies[0].conditions=["turned","no_reactions"].map(id=>({id,name:"Turn Undead",source:"turn-undead",duration:10}));
  fleeing.frame.action=true;
  const fleePath=sentry+"/battles/"+fleeing.id;
  await db.insert(questBattles).values({id:fleeing.id,characterId:sentinel.id,state:fleeing,terrain});
  const offered=await api(fleePath,send(0,{kind:"advance"}));
  const reactionReload=await api(fleePath+"?resume=1");
  assert.deepEqual(reactionReload.battle.opportunity,offered.battle.opportunity);
  assert.ok(reactionReload.battle.opportunity.spells.some(s=>s.spell==="magic missile"&&s.tier===1));
  const missile=send(1,{kind:"opportunity",choice:"cast",spell:"magic missile",tier:1});
  const [hit,again]=await Promise.all([api(fleePath,missile),api(fleePath,missile)]);
  assert.deepEqual(hit,again);
  assert.equal(hit.battle.frame.enemies[0].position.q,1);
  assert.ok(hit.battle.frame.enemies[0].currentHp<40);
  assert.equal(hit.battle.phase,"player");
  const mount=await api(fleePath,send(2,{kind:"mount",id:"charger"}));
  assert.equal(mount.battle.mount.guard,true);
  await api(fleePath,send(3,{kind:"mountGuard",enabled:false}));
  const wall={shape:"panels",count:3,direction:0};
  const panel=send(4,{kind:"cast",spell:"Wall of Force",tier:5,target:"ground",center:{q:2,r:0},wall});
  const [placed,retried]=await Promise.all([api(fleePath,panel),api(fleePath,panel)]);
  assert.deepEqual(placed,retried);
  const protectedRide=await api(fleePath+"?resume=1");
  assert.deepEqual(protectedRide.battle.spellZone.wall,wall);
  assert.equal(protectedRide.battle.mount.guard,false);
  assert.deepEqual((await api(sentry)).character.spells.slotsUsed,{1:1,5:1});
  console.log("Reloaded War Caster, mount redirection and force panels with one debit per duplicate spell request.");
  const rider=await api("characters",{name:"Aster",level:5,class:"fighter",race:"human"});
  await db.update(characters).set({inventory:[{id:"horse",name:"Warhorse",quantity:1}],equipment:{}})
    .where(eq(characters.id,rider.id));
  const rest="threshold/"+rider.id+"/rest";
  const short={edition:"2014",requestId:crypto.randomUUID(),long:false,
    resources:{features:{"mount:damage:horse":15},lay:0,rages:0,wind:false}};
  const [rested,repeated]=await Promise.all([api(rest,short),api(rest,short)]);
  assert.deepEqual(repeated,rested);
  assert.equal(rested.events.filter(x=>x.kind==="roll").length,1);
  assert.equal(rested.resources.features["mount:dice:horse"],1);
  assert.equal(rested.clock.elapsedHours,1);
  const overnight=await api(rest,{edition:"2014",requestId:crypto.randomUUID(),long:true});
  assert.equal(overnight.resources.features?.["mount:damage:horse"],undefined);
  assert.equal(overnight.resources.features?.["mount:dice:horse"]??0,0);
  assert.deepEqual(overnight.events,[]);
  await api(rest,short,409);
  console.log("Mount rest retries return identical dice, spend one hour, and cannot overwrite a later long rest.");
  // A stable hero with a lost encounter may choose natural recovery
  // independently of the explicit rescue house rule.
  cookie="";
  await api("auth/register",{email:crypto.randomUUID()+"@example.org",password:crypto.randomUUID()});
  const fallen=await api("characters",{name:"Dawn",level:3,class:"fighter",race:"human"});
  const defeat={...structuredClone(state),id:crypto.randomUUID(),levels:[3]};
  defeat.frame.hp=0;
  defeat.deathSaves={player:{successes:0,failures:0,stable:true,dead:false}};
  const rescue="threshold/"+fallen.id;
  await db.insert(questBattles).values({id:defeat.id,characterId:fallen.id,state:defeat,terrain});
  const exit=send(0,{kind:"leave"});
  const closed=await api(rescue+"/battles/"+defeat.id,exit);
  const wake=closed.events.find(e=>e.kind==="roll"&&e.sides===4);
  assert.ok(wake&&wake.total>=1&&wake.total<=4);
  assert.deepEqual(await api(rescue+"/battles/"+defeat.id,exit),closed);
  const waiting=(await api(rescue+"/recovery")).vitals;
  assert.equal(waiting.wakeHours,wake.total);
  assert.ok(waiting.wakeAt>Date.now()*GAME_TIME_SCALE);
  await api(rescue+"/rest",{requestId:crypto.randomUUID(),edition:"2014",long:true},422);
  const overdue={...waiting,wakeAt:Date.now()*GAME_TIME_SCALE-1};
  await db.update(innRecovery).set({vitals:overdue}).where(eq(innRecovery.characterId,fallen.id));
  assert.equal((await api(rescue+"/recovery?edition=2024")).vitals.hp,0);
  const naturallyAwake=(await api(rescue+"/recovery")).vitals;
  assert.equal(naturallyAwake.hp,1);
  assert.equal(naturallyAwake.spent,waiting.spent);
  assert.equal(naturallyAwake.wakeAt,undefined);
  await db.update(innRecovery).set({vitals:waiting}).where(eq(innRecovery.characterId,fallen.id));
  const wait={requestId:crypto.randomUUID(),edition:"2014",action:{kind:"wait"}};
  const [awakened,repeat]=await Promise.all([api(rescue+"/care",wait),api(rescue+"/care",wait)]);
  assert.equal(awakened.vitals.hp,1);
  assert.deepEqual(awakened.clock,repeat.clock);
  assert.ok(awakened.clock.elapsedHours>0&&awakened.clock.elapsedHours<=wake.total);
  assert.equal((await api(rescue+"/recovery")).vitals.wakeHours,undefined);
  await api(rescue+"/care",{...wait,requestId:crypto.randomUUID()},422);
  console.log("Stabilization persisted one d4, returned 1 HP and advanced time once on concurrent retries.");
  const archer=await api("characters",{name:"Yew",level:5,class:"fighter",race:"human",dex:16});
  await db.update(characters).set({equipment:{},inventory:[
    {name:"Longbow",equipped:true,type:"weapon",quantity:1},
    {name:"Arrows",type:"ammo",quantity:4},
    {name:"Silvered Arrows",type:"ammo",equippedSlot:"ammunition",quantity:1}
  ]}).where(eq(characters.id,archer.id));
  const bowDuel={...structuredClone(state),phase:"player",id:crypto.randomUUID(),levels:[5]};
  bowDuel.initiative.combatants.reverse();
  Object.assign(bowDuel.monsters[0],{name:"Goblin",template:"goblin"});
  bowDuel.frame.enemies[0].position.q=1;
  await db.insert(questBattles).values({id:bowDuel.id,characterId:archer.id,state:bowDuel,terrain});
  const bow="threshold/"+archer.id,bowDuelPath=bow+"/battles/"+bowDuel.id;
  await api(bowDuelPath,send(0,{kind:"ready",range:10,trigger:"afterAttack"}));
  await api(bowDuelPath,send(1,{kind:"end"}));
  await api(bowDuelPath,send(2,{kind:"advance"}));
  assert.equal((await api(bowDuelPath+"?resume=1")).battle.opportunity.afterAttack,true);
  assert.equal((await api(bow)).character.inventory[2].quantity,1);
  const shoot=send(3,{kind:"opportunity",choice:"strike"});
  const [shot,duplicateShot]=await Promise.all([api(bowDuelPath,shoot),api(bowDuelPath,shoot)]);
  assert.deepEqual(shot,duplicateShot);
  assert.deepEqual((await api(bow)).character.inventory.slice(1).map(i=>i.quantity),[4,0]);
  assert.equal((await api(bowDuelPath+"?resume=1")).battle.revision,4);
  console.log("A reloaded after-attack response spent the selected projectile once across concurrent requests.");
  const stormHero=await api("characters",{name:"Storm",level:9,class:"wizard",race:"human",int:18});
  await db.update(characters).set({equipment:{},inventory:[],
    spells:{prepared:["Ice Storm"],slotsMax:{4:2,5:1},slotsUsed:{}}}).where(eq(characters.id,stormHero.id));
  const stormBattle={...structuredClone(state),phase:"player",id:crypto.randomUUID(),levels:[9]};
  stormBattle.initiative.combatants.reverse();
  Object.assign(stormBattle.monsters[0],{name:"Ogre",template:"ogre",maxHp:100});
  Object.assign(stormBattle.frame.enemies[0],{currentHp:100,position:{q:8,r:0}});
  await db.insert(questBattles).values({id:stormBattle.id,characterId:stormHero.id,state:stormBattle,terrain});
  const stormBase="threshold/"+stormHero.id,stormPath=stormBase+"/battles/"+stormBattle.id;
  const hail=send(0,{kind:"cast",spell:"Ice Storm",target:"ground",tier:5,center:{q:5,r:0}});
  const [castHail,repeatHail]=await Promise.all([api(stormPath,hail),api(stormPath,hail)]);
  assert.deepEqual(castHail,repeatHail);
  assert.deepEqual(castHail.events.filter(e=>e.kind==="roll"&&[6,8].includes(e.sides)).map(e=>e.faces.length),[3,4]);
  assert.equal((await api(stormBase)).character.spells.slotsUsed[5],1);
  assert.deepEqual((await api(stormPath+"?resume=1")).battle.iceStorms,[{center:hail.command.center,caster:"player",round:1}]);
  const stepInHail=await api(stormPath,send(1,{kind:"move",to:{q:1,r:0}}));
  assert.equal(stepInHail.battle.movement,10);
  console.log("Upcast Ice Storm replayed one slot, two typed rolls and restored hail terrain on reload.");
  {
    const fighter=await api("characters",{name:"Bolt",level:5,class:"fighter",race:"human",dex:16});
    await db.update(characters).set({equipment:{},inventory:[
      {name:"Heavy Crossbow",equipped:true,type:"weapon",quantity:1},
      {name:"Bolts",type:"ammo",quantity:4}
    ]}).where(eq(characters.id,fighter.id));
    const bolts={...structuredClone(bowDuel),id:crypto.randomUUID()};
    await db.insert(questBattles).values({id:bolts.id,characterId:fighter.id,state:bolts,terrain});
    const boltBase="threshold/"+fighter.id,boltPath=boltBase+"/battles/"+bolts.id;
    const volley=send(0,{kind:"strike",target:"e"});
    const [one,two]=await Promise.all([api(boltPath,volley),api(boltPath,volley)]);
    assert.deepEqual(one,two);
    assert.equal(one.strike.remaining,1);
    assert.equal((await api(boltPath+"?resume=1")).battle.loadingShot,true);
    await api(boltPath,send(1,volley.command),422);
    assert.equal((await api(boltBase)).character.inventory[1].quantity,3);
    const shove=await api(boltPath,send(1,{kind:"shove",target:"e",mode:"prone"}));
    assert.equal(shove.battle.frame.action,true);
    const surge=send(2,{kind:"ability",name:"Action Surge"});
    assert.deepEqual(await api(boltPath,surge),await api(boltPath,surge));
    await api(boltPath,send(3,volley.command));
    assert.equal((await api(boltPath+"?resume=1")).battle.resources.surges,1);
    assert.equal((await api(boltBase)).character.inventory[1].quantity,2);
    console.log("Loading survived retries and reload, permitted a shove, and reset on one Action Surge.");
  }
  {
    // Start from a saved paid spell after the target passed its end-turn
    // save. The server owns the original command, dice and resource debit.
    const caster=await api("characters",{name:"Arden",level:8,class:"wizard",race:"human",int:18});
    await db.update(characters).set({equipment:{},inventory:[],spells:{
      prepared:["Magic Missile"],slotsMax:{4:1},slotsUsed:{4:1}}}).where(eq(characters.id,caster.id));
    const delayed={...structuredClone(state),id:crypto.randomUUID(),phase:"player",round:2,
      delayedCast:{command:{kind:"cast",spell:"Magic Missile",tier:4,target:"e"},round:1,source:"wizard"}};
    delayed.initiative.combatants.reverse();
    Object.assign(delayed.monsters[0],{name:"Ogre",template:"ogre"});
    await db.insert(questBattles).values({id:delayed.id,characterId:caster.id,state:delayed,terrain});
    const root="threshold/"+caster.id,endpoint=root+"/battles/"+delayed.id;
    assert.deepEqual((await api(endpoint+"?resume=1")).battle.delayedCast,delayed.delayedCast);
    const finish=send(0,{kind:"feature",id:"finish-cast"});
    const [first,replay]=await Promise.all([api(endpoint,finish),api(endpoint,finish)]);
    assert.deepEqual(first,replay);
    const result=(await api(endpoint+"?resume=1")).battle;
    assert.equal(result.delayedCast,undefined);
    assert.equal(result.frame.action,true);
    const roll=first.events.find(e=>e.sides===4);
    assert.equal(result.frame.enemies[0].currentHp,40-6*(roll.faces[0]+1));
    await api(endpoint,send(1,{kind:"completeCast"}),422);
    assert.deepEqual((await api(root)).character.spells.slotsUsed,{4:1});
    console.log("Concurrent completion of a saved Slow cast resolved six darts once without another slot.");
  }
}finally{await db.$client.end()}
