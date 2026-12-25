import {pickGuardian} from "./innGuardianPicker";
import {pickWeapon} from "./innWeaponPicker";
import {divideLife} from "./innPreserveLife";
import {chooseRecipients} from "./innRecipients";
import type {Battle,Command,Receipt,Setup,Started} from "@shared/rulesEngine/battle";

async function post<T>(url:string,value:unknown,timeout=10000):Promise<T>{
  const body=JSON.stringify(value);
  for(let n=0;;n++){
    let response:Response;
    try{
      response=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body,signal:AbortSignal.timeout(timeout)});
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
// Before the Inn ledger, companion Hit Dice were stored separately from
// their combat stats. Freeze the import for a retry of the same setup.
const pendingStarts=new WeakMap<Setup,{hero:string;input:Setup}>();
function initialParty(hero:string,setup:Setup):Setup{
  if(setup.rules.edition!=="2014"||!setup.party.length)return setup;
  const prior=pendingStarts.get(setup);
  if(prior?.hero===hero&&prior.input.requestId===setup.requestId)return prior.input;
  let input=setup;
  try{
    const saved=JSON.parse(sessionStorage.getItem("threshold-party-v1:"+hero)??"null");
    const spent=saved?.spentByNpc;
    if(spent&&typeof spent==="object"&&!Array.isArray(spent)){
      input={...setup,party:setup.party.map(p=>{
        const count=spent[p.id];
        return p.spentDice===undefined&&Number.isSafeInteger(count)&&count>0?
          {...p,spentDice:Math.min(p.level,count)}:p;
      })};
    }
  }catch{ /* Missing, unavailable or malformed legacy storage. */ }
  pendingStarts.set(setup,{hero,input});
  return input;
}

export class BattleLink {
  private current:Battle;
  private revision=0;
  private phase:Battle["phase"];
  private round=1;
  private tail=Promise.resolve();
  private retry?:{commandId:string;revision:number;command:Command};
  private constructor(private url:string,readonly start:Started){
    this.current=start.battle;
    this.revision=start.battle.revision;
    this.round=start.battle.round;
    this.phase=start.battle.phase;
  }
  static async begin(hero:string,setup:Setup){
    const path="/api/threshold/"+hero+"/battles";
    const start=await post<Started>(path,initialParty(hero,setup),45000);
    return new BattleLink(path+"/"+start.battle.id,start);
  }
  static async resume(hero:string,id:string){
    const path="/api/threshold/"+hero+"/battles/"+id;
    const response=await fetch(path+"?resume=1",{cache:"no-store",signal:AbortSignal.timeout(10000)});
    if(!response.ok) throw Error("Encounter unavailable");
    const {battle,checkpoint,events}=await response.json();
    if(["left","won","lost"].includes(battle.phase)||!battle.salt) throw Error("This encounter has ended");
    return new BattleLink(path,{battle,checkpoint,events});
  }
  private async send(command:Command){
    const body=this.retry&&JSON.stringify(command)===JSON.stringify(this.retry.command)?
      this.retry:{commandId:crypto.randomUUID(),revision:this.revision,command};
    this.retry=body;
    const result=await post<Receipt>(this.url,body);
    this.retry=undefined;
    if(result.battle)this.current=result.battle;
    this.revision=result.revision;
    this.phase=result.phase;
    this.round=result.round;
    return result;
  }
  // Queue intents only. The server owns the entire frame.
  run(round:number,command:Command){
    const task=this.tail.then(async()=>{
      if(["won","lost","left"].includes(this.phase)) return;
      if(!["leave","advance","react","counter","dropFocus","opportunity","release"].includes(command.kind)&&(this.phase!=="player"||round!==this.round))
        throw Error("Wait for your turn");
      if(command.kind==="feature"&&command.id==="divine:preserveLife"){
        const selected=await divideLife(this.current,command);
        if(!selected)return;
        return this.send(selected);
      }
      if(command.kind==="feature"&&this.current.rules.edition==="2014"){
        const guardian=/^ward:guardian:([4-9])$/.exec(command.id);
        if(guardian){
          const selected=await pickGuardian(this.current,Number(guardian[1]));
          if(!selected)return;
          return this.send(selected);
        }
        const cast=/^ward:weapon:([2-9])$/.exec(command.id);
        if(cast||command.id==="command-weapon"){
          const selected=await pickWeapon(this.current,cast?Number(cast[1]):undefined);
          if(!selected)return;
          return this.send(selected);
        }
        const revival=/^revive:([3-9]):(companion-[a-z0-9-]+)$/.exec(command.id);
        if(revival)return this.send({kind:"cast",spell:"Revivify",tier:Number(revival[1]),target:revival[2]});
        const ward=/^ward:(beacon|death|poison):([2-9])$/.exec(command.id);
        if(ward)command={kind:"cast",spell:ward[1]==="poison"?"Protection from Poison":ward[1]==="death"?"Death Ward":"Beacon of Hope",
          tier:Number(ward[2]),target:"player"};
      }
      if(command.kind==="cast"){
        const selected=await chooseRecipients(this.current,command);
        if(!selected)return;
        return this.send(selected);
      }
      return this.send(command);
    });
    this.tail=task.then(()=>{},()=>{});
    return task;
  }
}
