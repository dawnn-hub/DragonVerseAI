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
    this.phase=start.battle.phase;
    this.lastFrame=JSON.stringify(start.battle.frame);
  }
  static async begin(hero:string,setup:Setup){
    const path="/api/threshold/"+hero+"/battles";
    const start=await post<Started>(path,setup);
    return new BattleLink(path+"/"+start.battle.id,start);
  }
  private async send(command:Command){
    const body=this.retry&&JSON.stringify(command)===JSON.stringify(this.retry.command)?
      this.retry:{commandId:crypto.randomUUID(),revision:this.revision,command};
    this.retry=body;
    const result=await post<Receipt>(this.url,body);
    this.retry=undefined;
    this.revision=result.revision;
    this.phase=result.phase;
    this.round=result.round;
    return result;
  }
  // Serialize background checkpoints and clicks. An interim React update while
  // enemies are acting must never reopen the previous player turn.
  run(round:number,frame:Frame,command?:Command){
    const task=this.tail.then(async()=>{
      if(this.phase==="won"||this.phase==="left") return;
      if(command?.kind==="leave") return this.send(command);
      const ready=this.phase==="opening"||this.phase==="others";
      if(round!==this.round+Number(this.phase==="others")){
        if(command) throw Error("Wait for the next turn");
        return;
      }
      const snapshot=JSON.stringify(frame);
      if(ready||snapshot!==this.lastFrame){
        await this.send({kind:ready?"ready":"effects",frame});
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
