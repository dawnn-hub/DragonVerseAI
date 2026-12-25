import {randomUUID} from "node:crypto";
import {and,eq,inArray,ne,sql} from "drizzle-orm";
import {characters,craftedItems,thresholdSessions,type ActiveQuest,type Character} from "@shared/schema";
import {generateCombatLoot} from "@shared/lootEngine";
import {INN_BOSSES} from "@shared/innBosses";
import type {Battle} from "@shared/rulesEngine/battle";
import {MONSTER_REGISTRY} from "@shared/innMonsters";
import type {db} from "./storage";

type Tx=Parameters<Parameters<typeof db.transaction>[0]>[0];

// Called inside the same locked transaction as the winning command. Replayed
// commands read the stored receipt before entering this function.
export async function settleVictory(tx:Tx,hero:Character,b:Battle){
  if(b.phase!=="won"||b.victory||b.rules.edition==="2014"&&b.burning?.length||b.frame.enemies.some(e=>e.currentHp))throw new RangeError("Invalid victory");
  const quests=(hero.activeQuests??[]) as ActiveQuest[];
  const quest=quests.find(q=>q.questId===b.quest);
  if(!quest)throw new RangeError("Quest is no longer active");
  let [session]=await tx.select().from(thresholdSessions).where(eq(thresholdSessions.characterId,hero.id)).for("update");
  if(!session){
    const c=hero.coins as {gp?:number;pp?:number;ep?:number;sp?:number;cp?:number}|null;
    const gold=(c?.gp??0)+10*(c?.pp??0)+Math.floor((c?.ep??0)/2)+Math.floor((c?.sp??0)/10)+Math.floor((c?.cp??0)/100);
    [session]=await tx.insert(thresholdSessions).values({characterId:hero.id,gold}).returning();
  }
  const slain=new Set((session.bossesSlain??[]) as string[]);
  const enemies=b.monsters.filter(m=>!m.summoned).map(m=>{
    const entry=MONSTER_REGISTRY[m.template],isBoss=!!INN_BOSSES[m.template];
    if(isBoss)slain.add(m.template);
    return {name:m.name,cr:entry.challengeRating,xp:m.xp??entry.experiencePoints,isBoss};
  });
  const loot=generateCombatLoot(enemies);
  const partySize=1+b.frame.party.length;
  const xp=Math.floor(loot.xp/partySize);
  const items=loot.items.map(item=>({...item,id:randomUUID(),type:item.category||"misc",quantity:1}));
  const components=loot.components.map(item=>({...item,id:randomUUID(),type:"component",quantity:1}));
  // Retain the Inn's existing chance to discover another player's sold craft.
  // Only copy an item. Never modify the maker's inventory or crafting state.
  if(hero.userId&&Math.random()<0.1){
    const [drop]=await tx.select({item:craftedItems}).from(craftedItems)
      .innerJoin(characters,eq(characters.id,craftedItems.characterId))
      .where(and(eq(craftedItems.isSold,true),ne(characters.userId,hero.userId),
        inArray(craftedItems.rarity,["common","uncommon"]))).orderBy(sql`random()`).limit(1);
    if(drop){
      const c=drop.item,properties=c.properties as {damage?:string;damageType?:string}|null;
      const found={id:randomUUID(),name:c.generatedName,type:c.itemType,category:c.itemType,quantity:1,
        description:c.description+" · Crafted by "+c.crafterName,craftedBy:c.crafterName,source:"crafted:"+c.professionSlug,
        properties,damage:properties?.damage,damageType:properties?.damageType,rarity:c.rarity,value:c.gpValue};
      items.push(found);
      loot.items.push(found);
    }
  }
  const drops=[...items,...components];
  for(const o of quest.objectives??[]){
    let count=0;
    if(o.type==="boss")count=enemies.filter(m=>m.isBoss&&m.name===o.target).length;
    if(o.type==="kill")count=enemies.filter(m=>m.name.toLowerCase().includes(o.target.toLowerCase())).length;
    if(o.type==="collect")count=drops.filter(i=>i.name.toLowerCase()===o.target.toLowerCase()).length;
    if(o.type==="explore"&&o.target==="Unstable Chamber"&&b.zone==="cave-collapse_zone_1")count=1;
    if(count)o.current=Math.min(o.count,(o.current??0)+count);
  }
  await tx.update(characters).set({activeQuests:quests,experience:sql`${characters.experience} + ${xp}`,
    inventory:[...(Array.isArray(hero.inventory)?hero.inventory:[]),...drops]}).where(eq(characters.id,hero.id));
  await tx.update(thresholdSessions).set({bossesSlain:[...slain],gold:session.gold+loot.gold,
    updatedAt:new Date()}).where(eq(thresholdSessions.id,session.id));
  b.victory={...loot,xp,claimId:b.id,defeatedEnemies:enemies.map(m=>m.name),
    xpBreakdown:{totalXp:loot.xp,partySize,xpPerMember:xp,monsterXp:enemies.map(({name,xp})=>({name,xp}))}};
}
