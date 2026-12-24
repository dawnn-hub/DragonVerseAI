import type {Express,RequestHandler} from "express";
import {randomInt,randomBytes,createHash} from "node:crypto";
import {eq,and,desc,gte,sql} from "drizzle-orm";
import {characters,questBattles,weaponStrikes as strikes,rollInvites as invites} from "@shared/schema";
import {strikeInput,resolveStrike} from "@shared/rulesEngine/strike";
import {db} from "./storage";

const fail=(status:number,message:string)=>Object.assign(new Error(message),{status});
const fresh=sql`${invites.created} > now() - interval '4 hours'`;

export function registerStrikes(app:Express,auth:RequestHandler){
  const base="/api/threshold/:characterId";
  app.post(base+"/strike",auth,async(req,res,next)=>{
    const parsed=strikeInput.safeParse(req.body);
    if(!parsed.success) return void res.status(400).json({message:"Invalid battlefield data"});
    const input=parsed.data;
    const characterId=String(req.params.characterId);
    const key=(slot:number)=>JSON.stringify([characterId,input.battle,input.round,slot]);
    const fingerprint=createHash("sha256").update(JSON.stringify(input)).digest("hex");
    try{
      const result=await db.transaction(async tx=>{
        // Lock before reading the slot so competing requests see the committed roll.
        const [hero]=await tx.select().from(characters).where(and(eq(characters.id,characterId),
          eq(characters.userId,req.session.userId!))).for("update");
        if(!hero) throw fail(404,"Character unavailable");
        const [managed]=await tx.select({id:questBattles.id}).from(questBattles).where(eq(questBattles.id,input.battle));
        if(managed) throw fail(409,"Use the quest battle command endpoint");
        const find=async(slot:number)=>(await tx.select().from(strikes).where(eq(strikes.key,key(slot))))[0];
        const prior=await find(input.slot);
        if(prior){
          if(prior.fingerprint!==fingerprint) throw fail(409,"This attack already resolved with different inputs");
          return prior.result;
        }
        const previous=input.slot ? (await find(input.slot-1))?.result : undefined;
        if(input.slot && (!previous || previous.spent)) throw fail(409,"No extra attack available");
        for(let i=input.slot-1;i>=0;i--){
          const last=i===input.slot-1?previous:(await find(i))?.result;
          if(last?.enemyId===input.enemy.id){
            if(last.hp!==input.enemy.currentHp || last.temporaryHp!==input.enemy.temporaryHp)
              throw fail(409,"Target HP changed since the last attack");
            break;
          }
        }
        const result=resolveStrike(hero,input,sides=>randomInt(1,sides+1),previous?.sneakUsed??false);
        await tx.insert(strikes).values({key:key(input.slot),characterId,fingerprint,result});
        return result;
      });
      res.json(result);
    }catch(e){next(e instanceof RangeError?fail(422,e.message):e)}
  });

  app.post(base+"/roll-invite",auth,async(req,res,next)=>{
    try{
      const characterId=String(req.params.characterId);
      const [hero]=await db.select({id:characters.id}).from(characters).where(and(
        eq(characters.id,characterId),eq(characters.userId,req.session.userId!)));
      if(!hero) throw fail(404,"Character unavailable");
      const filter=eq(invites.characterId,characterId);
      if(req.body.action==="stop") await db.delete(invites).where(filter);
      else if(req.body.action==="start"){
        const code=randomBytes(12).toString("hex");
        await db.insert(invites).values({characterId,code}).onConflictDoUpdate({
          target:invites.characterId,set:{code,created:sql`clock_timestamp()`}});
      }else if(req.body.action!=="status") throw fail(400,"Unknown invite action");
      const [invite]=await db.select({code:invites.code}).from(invites).where(and(filter,fresh));
      res.set("Cache-Control","no-store").json({code:invite?.code??null});
    }catch(e){next(e)}
  });

  // Codes stay out of URLs and request logs. Never expose the full character or inputs.
  app.post("/api/watch-strikes",auth,async(req,res,next)=>{
    try{
      const code=req.body?.code;
      if(typeof code!=="string"||!/^[0-9a-f]{24}$/.test(code)) throw fail(400,"Invalid code");
      const rows=await db.select({result:strikes.result}).from(invites)
        .leftJoin(strikes,and(eq(strikes.characterId,invites.characterId),gte(strikes.created,invites.created)))
        .where(and(eq(invites.code,code),fresh)).orderBy(desc(strikes.created)).limit(12);
      if(!rows.length) throw fail(404,"Sharing ended or code expired");
      res.set("Cache-Control","no-store").json(rows.flatMap(({result:r})=>r?
        [{events:r.events,hp:r.hp,round:r.round,slot:r.slot}]:[]));
    }catch(e){next(e)}
  });
}
