import type { Character } from "@shared/schema";
import type { QueryClient } from "@tanstack/react-query";
import type {Battle} from "@shared/rulesEngine/battle";
import type {RestClock} from "@shared/expedition";
type Recovery={clock:RestClock;resources:NonNullable<Battle["resources"]>};
import { useRef } from "react";

export function useRestMechanics({character, queryClient, toast, edition, resources, recover, checkRest}: {
  character: Character | null;
  queryClient: QueryClient;
  toast: (options: {title:string;description:string;variant?:"destructive"})=>void;
  edition:"2014"|"2024";
  resources:Recovery["resources"];
  recover: (long:boolean,result:Recovery)=>void;
  checkRest:(long:boolean)=>string|undefined;
}) {
  const pending = useRef(false);
  const rest = async (long: boolean) => {
    if (!character || pending.current) return;
    const reason=checkRest(long);
    if(reason){
      toast({title:"Unable to rest",description:reason,variant:"destructive"});
      return;
    }
    pending.current = true;
    try {
      const restoreSlots = long || character.class.toLowerCase() === "warlock";
      const response=await fetch(`/api/threshold/${character.id}/rest`,{
        method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({requestId:crypto.randomUUID(),long,edition,resources})
      });
      const result=await response.json();
      if(!response.ok){
        toast({title:"Unable to rest",description:result.message,variant:"destructive"});
        return;
      }
      recover(long,result);
      if(restoreSlots)await Promise.all(["threshold-session","/api/characters"].map(key =>
        queryClient.invalidateQueries({queryKey:[key,character.id]})));
      toast({title:long ? "Long Rest Complete" : "Short Rest Complete",
        description:long ? "Eight hours pass. Eligible party members recover HP and spell slots." : "One hour passes. Choose how many Hit Dice to spend." +
          (restoreSlots ? " Pact slots restored." : "")});
    } catch {
      toast({title:"Rest failed", description:"Could not save the party’s recovery. Try again.",variant:"destructive"});
    } finally { pending.current=false; }
  };
  return {handleLongRest:()=>rest(true), handleShortRest:()=>rest(false)};
}
