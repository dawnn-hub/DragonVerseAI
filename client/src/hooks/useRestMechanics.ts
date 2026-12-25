import {classLevels} from "@shared/rulesEngine/classLevels";
import type { Character } from "@shared/schema";
import type { QueryClient } from "@tanstack/react-query";
import {describe,type Trace} from "@shared/rulesEngine/resolution";
import type {Battle} from "@shared/rulesEngine/battle";
import type {RestClock,InnVitals} from "@shared/expedition";
type Recovery={vitals:InnVitals;clock:RestClock;resources:NonNullable<Battle["resources"]>};
import { useRef } from "react";

export function useRestMechanics({character, queryClient, toast, edition, resources, hp, spent, recover, checkRest, interrupt}: {
  interrupt?:(kind:import("@shared/innCamp").CampKind)=>boolean;
  character: Character | null;
  queryClient: QueryClient;
  toast: (options: {title:string;description:string;variant?:"destructive"})=>void;
  hp?:number;spent:number;
  edition:"2014"|"2024";
  resources:Recovery["resources"];
  recover: (long:boolean,result:Recovery,trance:boolean)=>void;
  checkRest:(long:boolean,trance:boolean)=>string|undefined;
}) {
  const pending = useRef(false);
  const retry=useRef<{id:string;long:boolean;edition:typeof edition;arcane:boolean;trance:boolean;resumeCamp?:string;body:string}|null>(null);
  const rest = async (long: boolean,arcaneRecovery:number[]=[],trance=false,resumeCamp?:string) => {
    if (!character || pending.current) return;
    const queued=retry.current;
    const replay=queued?.id===character.id&&queued.long===long&&queued.edition===edition&&queued.resumeCamp===resumeCamp&&queued.trance===trance?queued:null;
    const reason=replay?undefined:checkRest(long,trance);
    if(reason){
      toast({title:"Unable to rest",description:reason,variant:"destructive"});
      return;
    }
    if(!replay&&!resumeCamp&&edition==="2014"&&interrupt?.(trance?"trance":long?"long":"short"))return;
    pending.current = true;
    try {
      // Pact slots can belong to a secondary class. Refresh the same book
      // that arcaneRest updated, regardless of which class was taken first.
      const pact = !!classLevels(character).warlock;
      const request=replay??{id:character.id,long,edition,trance,resumeCamp,arcane:arcaneRecovery.length>0,
        body:JSON.stringify({requestId:crypto.randomUUID(),long,edition,resources,hp,spent,resumeCamp,arcaneRecovery,...(trance?{trance:true}:{})})};
      retry.current=request;
      const {body,arcane}=request;
      const send=()=>fetch(`/api/threshold/${character.id}/rest`,{
        method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},
        body,signal:AbortSignal.timeout(15000)
      });
      const response=await send().catch(()=>send());
      const result=await response.json();
      if(response.status<500)retry.current=null;
      if(!response.ok){
        toast({title:"Unable to rest",description:result.message,variant:"destructive"});
        return;
      }
      recover(long,result,request.trance);
      if(long||pact||arcane)await Promise.all(["threshold-session","/api/characters"].map(key =>
        queryClient.invalidateQueries({queryKey:[key,character.id]})));
      const rolls:Trace=result.events??[];
      const recovery=rolls.map(describe).join(" ");
      toast({title:long ? "Long Rest Complete" : "Short Rest Complete",
        description:(resumeCamp?"The interrupted rest is complete.":long ? request.trance?"Four hours pass. Your hero completes a long rest.":"Eight hours pass. Eligible party members recover HP and spell slots." :
          "One hour passes. Choose how many Hit Dice to spend.") +
          (arcane?" Arcane Recovery restored the selected slots.":"") +
          (pact?" Pact slots restored.":"")+(recovery?" "+recovery:"")});
    } catch {
      toast({title:"Rest failed", description:"Could not save the party’s recovery. Try again.",variant:"destructive"});
    } finally { pending.current=false; }
  };
  return {resumeRest:(battle:string,trance:boolean)=>rest(true,[],trance,battle),handleLongRest:()=>rest(true), handleTrance:()=>rest(true,[],true), handleShortRest:(tiers?:number[])=>rest(false,tiers)};
}
