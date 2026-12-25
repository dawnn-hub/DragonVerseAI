import type {Express,RequestHandler} from "express";
import {and,eq} from "drizzle-orm";
import {z} from "zod";
import {characters,innRecovery,innRestRequests} from "@shared/schema";
import {setup} from "@shared/rulesEngine/battle";
import {recoverAbilities} from "@shared/rulesEngine/abilities";
import {restWindow} from "@shared/expedition";
import {GAME_TIME_SCALE} from "@shared/gameTime";
import {spellBudget} from "@shared/rulesEngine/casting";
import {createHash} from "node:crypto";
import {db} from "./storage";

const request=z.object({
  requestId:z.string().uuid(),long:z.boolean(),edition:z.enum(["2014","2024"]),
  resources:setup.shape.resources
});

export function registerInnRecovery(app:Express,auth:RequestHandler){
  app.get("/api/threshold/:characterId/recovery",auth,async(req,res,next)=>{
    try{
      const [row]=await db.select({resources:innRecovery.resources,clock:innRecovery.clock,active:innRecovery.activeBattle})
        .from(characters).leftJoin(innRecovery,eq(innRecovery.characterId,characters.id))
        .where(and(eq(characters.id,String(req.params.characterId)),eq(characters.userId,req.session.userId!)));
      if(!row)return void res.sendStatus(404);
      res.set("Cache-Control","no-store").json(row);
    }catch(e){next(e)}
  });
  app.post("/api/threshold/:characterId/rest",auth,async(req,res,next)=>{
    const parsed=request.safeParse(req.body);
    if(!parsed.success)return void res.status(400).json({message:"Invalid rest"});
    const {requestId,long,edition,resources}=parsed.data;
    const characterId=String(req.params.characterId);
    try{
      const result=await db.transaction(async tx=>{
        const [hero]=await tx.select().from(characters).where(and(eq(characters.id,characterId),
          eq(characters.userId,req.session.userId!))).for("update");
        if(!hero)return {status:404,message:"Character unavailable"};
        const [saved]=await tx.select().from(innRecovery).where(eq(innRecovery.characterId,characterId));
        if(saved?.activeBattle)return {status:409,message:"Finish the encounter first."};
        const key=JSON.stringify([characterId,requestId]);
        const fingerprint=createHash("sha256").update(JSON.stringify(parsed.data)).digest("hex");
        const [previous]=await tx.select().from(innRestRequests).where(eq(innRestRequests.key,key));
        if(previous&&previous.fingerprint!==fingerprint)return {status:409,message:"Rest request changed"};
        if(previous&&saved?.lastRequest!==requestId)return {status:409,message:"Rest already superseded"};
        if(saved?.lastRequest===requestId){
          if(saved.lastLong!==long)return {status:409,message:"Rest request changed"};
          return {status:200,resources:saved.resources,clock:saved.clock};
        }
        const {waitMinutes,...clock}=restWindow(saved?.clock??{},long,Date.now()*GAME_TIME_SCALE);
        if(waitMinutes)return {status:409,message:"Wait "+waitMinutes+" more game minutes before a long rest."};
        const recovered=recoverAbilities(saved?.resources??resources??{},long,edition);
        await tx.insert(innRestRequests).values({key,characterId,fingerprint});
        const update={resources:recovered,clock,lastRequest:requestId,lastLong:long};
        await tx.insert(innRecovery).values({characterId,...update})
          .onConflictDoUpdate({target:innRecovery.characterId,set:update});
        if(long||hero.class.toLowerCase()==="warlock"){
          const {book,max}=spellBudget(hero);
          const spells={...book,slotsMax:max,slotsUsed:{}};
          await tx.update(characters).set({spells}).where(eq(characters.id,characterId));
        }
        return {status:200,resources:recovered,clock};
      });
      res.status(result.status).json(result);
    }catch(e){next(e)}
  });
}
