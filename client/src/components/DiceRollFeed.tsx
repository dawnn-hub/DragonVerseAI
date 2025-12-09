import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";

export interface DiceRoll {
  id: string;
  dieType: 'd4' | 'd6' | 'd8' | 'd10' | 'd12' | 'd20';
  result: number;
  modifier?: number;
  total?: number;
  label?: string;
  isCritical?: boolean;
  isCriticalFail?: boolean;
  timestamp: number;
}

interface DiceRollFeedProps {
  maxVisible?: number;
  feedDuration?: number;
}

const DIE_ICONS: Record<string, string> = {
  d4: "◆",
  d6: "⬡",
  d8: "◇",
  d10: "⬠",
  d12: "⬡",
  d20: "⬢",
};

const DIE_COLORS: Record<string, string> = {
  d4: "text-red-400",
  d6: "text-blue-400",
  d8: "text-green-400",
  d10: "text-purple-400",
  d12: "text-amber-400",
  d20: "text-cyan-400",
};

let rollIdCounter = 0;

export function useDiceRollFeed() {
  const [rolls, setRolls] = useState<DiceRoll[]>([]);
  
  const addRoll = useCallback((
    dieType: DiceRoll['dieType'],
    result: number,
    options?: {
      modifier?: number;
      label?: string;
      isCritical?: boolean;
      isCriticalFail?: boolean;
    }
  ) => {
    const roll: DiceRoll = {
      id: `roll-${rollIdCounter++}`,
      dieType,
      result,
      modifier: options?.modifier,
      total: options?.modifier !== undefined ? result + options.modifier : result,
      label: options?.label,
      isCritical: options?.isCritical,
      isCriticalFail: options?.isCriticalFail,
      timestamp: Date.now(),
    };
    
    setRolls(prev => [...prev.slice(-10), roll]);
  }, []);
  
  const clearRolls = useCallback(() => {
    setRolls([]);
  }, []);
  
  return { rolls, addRoll, clearRolls };
}

export function DiceRollFeed({ 
  maxVisible = 4,
  feedDuration = 5000,
}: DiceRollFeedProps & { rolls?: DiceRoll[] }) {
  const [displayRolls, setDisplayRolls] = useState<DiceRoll[]>([]);
  
  useEffect(() => {
    const cleanup = setInterval(() => {
      const now = Date.now();
      setDisplayRolls(prev => prev.filter(r => now - r.timestamp < feedDuration));
    }, 500);
    
    return () => clearInterval(cleanup);
  }, [feedDuration]);
  
  const visibleRolls = displayRolls.slice(-maxVisible);
  
  return (
    <div className="space-y-1" data-testid="dice-roll-feed">
      <AnimatePresence mode="popLayout">
        {visibleRolls.map((roll) => (
          <motion.div
            key={roll.id}
            initial={{ opacity: 0, x: 20, scale: 0.8 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: -20, scale: 0.8 }}
            transition={{ duration: 0.2 }}
            className={`flex items-center gap-2 px-2 py-1 rounded-md text-xs font-medium ${
              roll.isCritical 
                ? 'bg-yellow-900/80 border border-yellow-600/50 text-yellow-200' 
                : roll.isCriticalFail 
                  ? 'bg-red-900/80 border border-red-600/50 text-red-200'
                  : 'bg-stone-800/80 border border-stone-700/50 text-stone-200'
            }`}
          >
            <span className={`${DIE_COLORS[roll.dieType]} text-base`}>
              {DIE_ICONS[roll.dieType]}
            </span>
            <span className="text-stone-400">{roll.dieType}</span>
            <span className="text-white font-bold">
              {roll.result}
              {roll.modifier !== undefined && (
                <span className="text-stone-400">
                  {roll.modifier >= 0 ? '+' : ''}{roll.modifier}
                </span>
              )}
            </span>
            {roll.total !== undefined && roll.modifier !== undefined && (
              <span className="text-amber-300 font-bold">= {roll.total}</span>
            )}
            {roll.label && (
              <span className="text-stone-400 text-[10px] ml-1">({roll.label})</span>
            )}
            {roll.isCritical && <span className="text-yellow-400 font-bold">CRIT!</span>}
            {roll.isCriticalFail && <span className="text-red-400 font-bold">FUMBLE!</span>}
          </motion.div>
        ))}
      </AnimatePresence>
      
      {visibleRolls.length === 0 && (
        <div className="text-stone-600 text-xs text-center py-1">
          No recent rolls
        </div>
      )}
    </div>
  );
}

export function DiceRollFeedWithState({
  maxVisible = 4,
  feedDuration = 5000,
  rolls,
}: DiceRollFeedProps & { rolls: DiceRoll[] }) {
  const [displayRolls, setDisplayRolls] = useState<DiceRoll[]>([]);
  
  useEffect(() => {
    if (rolls.length > displayRolls.length) {
      const newRolls = rolls.slice(displayRolls.length);
      setDisplayRolls(prev => [...prev, ...newRolls]);
    }
  }, [rolls]);
  
  useEffect(() => {
    const cleanup = setInterval(() => {
      const now = Date.now();
      setDisplayRolls(prev => prev.filter(r => now - r.timestamp < feedDuration));
    }, 500);
    
    return () => clearInterval(cleanup);
  }, [feedDuration]);
  
  const visibleRolls = displayRolls.slice(-maxVisible);
  
  return (
    <div className="space-y-1" data-testid="dice-roll-feed">
      <AnimatePresence mode="popLayout">
        {visibleRolls.map((roll) => (
          <motion.div
            key={roll.id}
            initial={{ opacity: 0, x: 20, scale: 0.8 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: -20, scale: 0.8 }}
            transition={{ duration: 0.2 }}
            className={`flex items-center gap-2 px-2 py-1 rounded-md text-xs font-medium ${
              roll.isCritical 
                ? 'bg-yellow-900/80 border border-yellow-600/50 text-yellow-200' 
                : roll.isCriticalFail 
                  ? 'bg-red-900/80 border border-red-600/50 text-red-200'
                  : 'bg-stone-800/80 border border-stone-700/50 text-stone-200'
            }`}
          >
            <span className={`${DIE_COLORS[roll.dieType]} text-base`}>
              {DIE_ICONS[roll.dieType]}
            </span>
            <span className="text-stone-400">{roll.dieType}</span>
            <span className="text-white font-bold">
              {roll.result}
              {roll.modifier !== undefined && (
                <span className="text-stone-400">
                  {roll.modifier >= 0 ? '+' : ''}{roll.modifier}
                </span>
              )}
            </span>
            {roll.total !== undefined && roll.modifier !== undefined && (
              <span className="text-amber-300 font-bold">= {roll.total}</span>
            )}
            {roll.label && (
              <span className="text-stone-400 text-[10px] ml-1">({roll.label})</span>
            )}
            {roll.isCritical && <span className="text-yellow-400 font-bold">CRIT!</span>}
            {roll.isCriticalFail && <span className="text-red-400 font-bold">FUMBLE!</span>}
          </motion.div>
        ))}
      </AnimatePresence>
      
      {visibleRolls.length === 0 && (
        <div className="text-stone-600 text-xs text-center py-1">
          No recent rolls
        </div>
      )}
    </div>
  );
}
