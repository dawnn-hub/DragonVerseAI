import type { Character } from "@shared/schema";
import type { QueryClient } from "@tanstack/react-query";
import { getSpellSlots } from "@shared/spellcasting";
import { useRef } from "react";

export function useRestMechanics({character, queryClient, toast, recover, checkRest}: {
  character: Character | null;
  queryClient: QueryClient;
  toast: (options: {title:string;description:string;variant?:"destructive"})=>void;
  recover: (long:boolean)=>void;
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
      if (restoreSlots) {
        const response = await fetch(`/api/characters/${character.id}`, {
          method:"PATCH", credentials:"include", headers:{"Content-Type":"application/json"},
          body:JSON.stringify({spells:{slotsMax:getSpellSlots(character.class, character.level), slotsUsed:{}}})
        });
        if (!response.ok) throw new Error("Could not save rest");
        await Promise.all(["threshold-session","/api/characters"].map(key =>
          queryClient.invalidateQueries({queryKey:[key,character.id]})));
      }
      recover(long);
      toast({title:long ? "Long Rest Complete" : "Short Rest Complete",
        description:long ? "Eight hours pass. Eligible party members recover HP and spell slots." : "One hour passes. Choose how many Hit Dice to spend." +
          (restoreSlots ? " Pact slots restored." : "")});
    } catch {
      toast({title:"Rest failed", description:"Could not save the party’s recovery. Try again.",variant:"destructive"});
    } finally { pending.current=false; }
  };
  return {handleLongRest:()=>rest(true), handleShortRest:()=>rest(false)};
}
