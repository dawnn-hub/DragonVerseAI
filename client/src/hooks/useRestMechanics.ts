import {classLevels} from "@shared/rulesEngine/classLevels";
import type { Character } from "@shared/schema";
import type { QueryClient } from "@tanstack/react-query";
import {describe,type Trace} from "@shared/rulesEngine/resolution";
import type {Battle} from "@shared/rulesEngine/battle";
import type {RestClock,InnVitals} from "@shared/expedition";
type Recovery={vitals:InnVitals;clock:RestClock;resources:NonNullable<Battle["resources"]>};
import { useRef } from "react";

export function useRestMechanics({character, queryClient, toast, edition, resources, hp, spent, recover, checkRest}: {
  character: Character | null;
  queryClient: QueryClient;
  toast: (options: {title:string;description:string;variant?:"destructive"})=>void;
  hp?:number;spent:number;
  edition:"2014"|"2024";
  resources:Recovery["resources"];
  recover: (long:boolean,result:Recovery)=>void;
  checkRest:(long:boolean)=>string|undefined;
}) {
  const pending = useRef(false);
  const retry=useRef<{id:string;long:boolean;arcane:boolean;body:string}|null>(null);
  const rest = async (long: boolean,arcaneRecovery:number[]=[]) => {
    if (!character || pending.current) return;
    const reason=checkRest(long);
    if(reason){
      toast({title:"Unable to rest",description:reason,variant:"destructive"});
      return;
    }
    pending.current = true;
    try {
      // Pact slots can belong to a secondary class. Refresh the same book
      // that arcaneRest updated, regardless of which class was taken first.
      const pact = !!classLevels(character).warlock;
      if(retry.current?.id!==character.id||retry.current.long!==long){
        retry.current={id:character.id,long,arcane:arcaneRecovery.length>0,body:JSON.stringify({requestId:crypto.randomUUID(),long,edition,resources,hp,spent,arcaneRecovery})};
      }
      // A retry belongs to the original rest, even if the player changed
      // the recovery picker after losing its response.
      const {body,arcane}=retry.current;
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
      recover(long,result);
      if(long||pact||arcane)await Promise.all(["threshold-session","/api/characters"].map(key =>
        queryClient.invalidateQueries({queryKey:[key,character.id]})));
      const rolls:Trace=result.events??[];
      const recovery=rolls.map(describe).join(" ");
      toast({title:long ? "Long Rest Complete" : "Short Rest Complete",
        description:(long ? "Eight hours pass. Eligible party members recover HP and spell slots." : "One hour passes. Choose how many Hit Dice to spend.") +
          (arcane?" Arcane Recovery restored the selected slots.":"") +
          (pact?" Pact slots restored.":"")+(recovery?" "+recovery:"")});
    } catch {
      toast({title:"Rest failed", description:"Could not save the party’s recovery. Try again.",variant:"destructive"});
    } finally { pending.current=false; }
  };
  return {handleLongRest:()=>rest(true), handleShortRest:(tiers?:number[])=>rest(false,tiers)};
}
