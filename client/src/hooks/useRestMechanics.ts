import type { Character } from "@shared/schema";
import type { QueryClient } from "@tanstack/react-query";
import { getSpellSlots } from "@shared/spellcasting";
import { calculateMaxHP } from "@shared/combatStats";

interface ToastOptions {
  title: string;
  description?: string;
  variant?: "default" | "destructive";
}

export interface UseRestMechanicsOptions {
  character: Character | null;
  queryClient: QueryClient;
  toast: (options: ToastOptions) => void;
}

export interface UseRestMechanicsReturn {
  handleShortRest: () => Promise<void>;
  handleLongRest: () => Promise<void>;
}

export function useRestMechanics(options: UseRestMechanicsOptions): UseRestMechanicsReturn {
  const { character, queryClient, toast } = options;

  const handleLongRest = async (): Promise<void> => {
    if (!character) return;

    try {
      const currentSpells = (character.spells as {
        known?: string[];
        prepared?: string[];
        cantripsKnown?: string[];
        slotsMax?: Record<string, number>;
        slotsUsed?: Record<string, number>;
      } | null) ?? {};

      const calculatedSlots = getSpellSlots(character.class.toLowerCase(), character.level);
      const calculatedSlotsMax: Record<string, number> = {};
      for (const [level, count] of Object.entries(calculatedSlots)) {
        calculatedSlotsMax[level.toString()] = count;
      }

      const slotsMax = (currentSpells.slotsMax && Object.keys(currentSpells.slotsMax).length > 0)
        ? currentSpells.slotsMax
        : calculatedSlotsMax;

      const updatedSpells = {
        ...currentSpells,
        slotsMax,
        slotsUsed: {}
      };

      await fetch(`/api/characters/${character.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          spells: updatedSpells,
          currentHitPoints: calculateMaxHP(character)
        })
      });

      // Invalidate the correct query keys to refresh character data
      queryClient.invalidateQueries({ queryKey: ["threshold-session", character.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/characters", character.id] });

      const totalSlots = Object.values(slotsMax).reduce((sum, n) => sum + n, 0);
      toast({
        title: 'Long Rest Complete',
        description: totalSlots > 0
          ? `All ${totalSlots} spell slots and HP restored. You feel fully refreshed!`
          : 'HP fully restored. You feel refreshed!'
      });
    } catch (err) {
      console.error('Failed to restore spell slots:', err);
      toast({
        title: 'Long Rest Complete',
        description: 'You feel refreshed, but there was an issue saving.',
        variant: 'destructive'
      });
    }
  };

  const handleShortRest = async (): Promise<void> => {
    toast({
      title: 'Short Rest Complete',
      description: 'You catch your breath and recover some strength.'
    });
  };

  return {
    handleShortRest,
    handleLongRest
  };
}
