import type {Battle,Command,Frame,Receipt,Setup,Started} from "@shared/rulesEngine/battle";

async function post<T>(url:string,value:unknown):Promise<T>{
  const body=JSON.stringify(value);
  for(let n=0;;n++){
    let response:Response;
    try{
      response=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body,signal:AbortSignal.timeout(10000)});
    }catch{
      if(!n) continue;
      throw Error("Connection interrupted. Retry the same action.");
    }
    if(response.status>=500&&!n) continue;
    const data=await response.json();
    if(!response.ok) throw Error(data.message??"Could not save the battle");
    return data;
  }
}
export class BattleLink {
  private revision=0;
  private phase:Battle["phase"];
  private round=1;
  private lastFrame:string;
  private tail=Promise.resolve();
  private retry?:{commandId:string;revision:number;command:Command};
  private constructor(private url:string,readonly start:Started){
    this.revision=start.battle.revision;
    this.round=start.battle.round;
    this.phase=start.battle.phase;
    this.lastFrame=JSON.stringify(start.battle.frame);
  }
  static async begin(hero:string,setup:Setup){
    const path="/api/threshold/"+hero+"/battles";
    const start=await post<Started>(path,setup);
    return new BattleLink(path+"/"+start.battle.id,start);
  }
  static async resume(hero:string,id:string){
    const path="/api/threshold/"+hero+"/battles/"+id;
    const response=await fetch(path,{cache:"no-store",signal:AbortSignal.timeout(10000)});
    if(!response.ok) throw Error("Encounter unavailable");
    const {battle,history}=await response.json();
    if(["left","won","lost"].includes(battle.phase)||!battle.salt) throw Error("This encounter has ended");
    return new BattleLink(path,{battle,checkpoint:history[0]?.result?.checkpoint,
      events:history.flatMap((e:{result:Started})=>e.result.events).slice(-18)});
  }
  private async send(command:Command){
    const body=this.retry&&JSON.stringify(command)===JSON.stringify(this.retry.command)?
      this.retry:{commandId:crypto.randomUUID(),revision:this.revision,command};
    this.retry=body;
    const result=await post<Receipt>(this.url,body);
    this.retry=undefined;
    if(result.battle)this.lastFrame=JSON.stringify(result.battle.frame);
    this.revision=result.revision;
    this.phase=result.phase;
    this.round=result.round;
    return result;
  }
  // Serialize background checkpoints and clicks. An interim React update while
  // enemies are acting must never reopen the previous player turn.
  run(round:number,frame:Frame,command?:Command){
    const task=this.tail.then(async()=>{
      if(["won","lost","left"].includes(this.phase)) return;
      if(command?.kind==="leave"||command?.kind==="advance"||command?.kind==="react")return this.send(command);
      if(this.phase!=="player"||round!==this.round){
        if(command) throw Error("Wait for your turn");
        return;
      }
      const snapshot=JSON.stringify(frame);
      if(snapshot!==this.lastFrame){
        await this.send({kind:"effects",frame});
        this.lastFrame=snapshot;
      }
      if(!command) return;
      const receipt=await this.send(command);
      if(receipt.strike){
        const target=frame.enemies.find(e=>e.id===receipt.strike!.enemyId);
        if(target){
          target.currentHp=receipt.strike.hp;
          target.temporaryHp=receipt.strike.temporaryHp;
          frame.action=receipt.strike.spent;
          frame.conditions=frame.conditions.filter(c=>c.id!=="invisibility"&&c.id!=="true_strike");
          this.lastFrame=JSON.stringify(frame);
        }
      }
      return receipt;
    });
    this.tail=task.then(()=>{},()=>{});
    return task;
  }
}
