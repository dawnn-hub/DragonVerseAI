import { useState, useCallback } from 'react';
import {
  Sword,
  Shield,
  Wand2,
  Heart,
  Zap,
  Flame,
  Package,
  Footprints,
  HandMetal,
  Crosshair,
  Coffee,
  Bed,
  Backpack,
  Scroll,
  BookOpen,
  SkipForward,
  Sparkles,
  CircleDot,
  Crown,
  ChevronUp,
  Target,
  Swords
} from 'lucide-react';
import type { ExplorationCharacter, CombatEnemy, InlineCombatState } from './SoloExploration';

interface ActionPanelProps {
  character: ExplorationCharacter;
  combatState?: InlineCombatState | null;
  selectedEnemy?: CombatEnemy | null;
  movementPoints: number;
  maxMovementPoints: number;
  preparedSpells?: Array<{ name: string; level: number; isHealing?: boolean; isBuff?: boolean }>;
  onAttackEnemy?: (enemy: CombatEnemy) => void;
  onEndTurn?: () => void;
  onCastSpell?: (spellName: string) => void;
  onRest: (type: 'short' | 'long') => void;
  onOpenInventory: () => void;
  onOpenQuestLog: () => void;
  onOpenCharacterSheet: () => void;
}

function OrnateButton({
  icon: Icon,
  label,
  onClick,
  disabled,
  variant = 'default',
  size = 'normal',
  badge,
  progress,
  hotkey,
  isActive
}: {
  icon: React.ElementType;
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  variant?: 'attack' | 'spell' | 'bonus' | 'reaction' | 'movement' | 'utility' | 'heal' | 'default';
  size?: 'small' | 'normal' | 'large';
  badge?: number | string;
  progress?: number;
  hotkey?: string;
  isActive?: boolean;
}) {
  const sizeClasses = {
    small: 'w-10 h-10',
    normal: 'w-12 h-12',
    large: 'w-14 h-14'
  };
  const iconSizes = {
    small: 'w-4 h-4',
    normal: 'w-5 h-5',
    large: 'w-6 h-6'
  };
  
  const colors: Record<string, { bg: string; border: string; glow: string; icon: string; ring: string }> = {
    attack: { 
      bg: 'from-red-800/90 via-red-900/95 to-red-950', 
      border: 'border-red-500/70', 
      glow: 'rgba(239,68,68,0.6)', 
      icon: 'text-red-100',
      ring: '#ef4444'
    },
    spell: { 
      bg: 'from-purple-800/90 via-purple-900/95 to-purple-950', 
      border: 'border-purple-500/70', 
      glow: 'rgba(168,85,247,0.6)', 
      icon: 'text-purple-100',
      ring: '#a855f7'
    },
    bonus: { 
      bg: 'from-amber-700/90 via-amber-800/95 to-amber-900', 
      border: 'border-amber-500/70', 
      glow: 'rgba(245,158,11,0.6)', 
      icon: 'text-amber-100',
      ring: '#f59e0b'
    },
    reaction: { 
      bg: 'from-cyan-800/90 via-cyan-900/95 to-cyan-950', 
      border: 'border-cyan-500/70', 
      glow: 'rgba(6,182,212,0.6)', 
      icon: 'text-cyan-100',
      ring: '#06b6d4'
    },
    movement: { 
      bg: 'from-blue-800/90 via-blue-900/95 to-blue-950', 
      border: 'border-blue-500/70', 
      glow: 'rgba(59,130,246,0.6)', 
      icon: 'text-blue-100',
      ring: '#3b82f6'
    },
    utility: { 
      bg: 'from-stone-700/90 via-stone-800/95 to-stone-900', 
      border: 'border-stone-500/50', 
      glow: 'rgba(120,113,108,0.4)', 
      icon: 'text-stone-100',
      ring: '#78716c'
    },
    heal: { 
      bg: 'from-emerald-700/90 via-emerald-800/95 to-emerald-900', 
      border: 'border-emerald-500/70', 
      glow: 'rgba(16,185,129,0.6)', 
      icon: 'text-emerald-100',
      ring: '#10b981'
    },
    default: { 
      bg: 'from-stone-700/90 via-stone-800/95 to-stone-900', 
      border: 'border-stone-500/50', 
      glow: 'rgba(120,113,108,0.4)', 
      icon: 'text-stone-200',
      ring: '#78716c'
    }
  };
  
  const c = colors[variant];
  const sizeClass = sizeClasses[size];
  const iconSize = iconSizes[size];

  return (
    <button
      className={`group relative ${sizeClass} transition-all duration-200 ${
        disabled ? 'opacity-40 cursor-not-allowed grayscale' : 'hover:-translate-y-1 hover:scale-105 active:scale-95'
      } ${isActive ? 'ring-2 ring-white/50 scale-105' : ''}`}
      onClick={onClick}
      disabled={disabled}
      title={label}
      data-testid={`action-${label.toLowerCase().replace(/\s+/g, '-')}`}
    >
      {!disabled && (
        <div 
          className="absolute -inset-1 rounded-xl blur-lg opacity-0 group-hover:opacity-100 transition-opacity duration-300"
          style={{ backgroundColor: c.glow }}
        />
      )}
      
      <div className={`absolute inset-0 rounded-xl bg-gradient-to-b ${c.bg} border-2 ${c.border} shadow-xl overflow-hidden`}>
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-white/10 via-transparent to-transparent" />
        <div className="absolute inset-[2px] rounded-lg border border-white/5" />
        <div className="absolute top-0 left-1 right-1 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent" />
        <div className="absolute bottom-0 left-2 right-2 h-px bg-gradient-to-r from-transparent via-black/30 to-transparent" />
        
        <svg className="absolute inset-0 w-full h-full opacity-10" viewBox="0 0 48 48">
          <defs>
            <pattern id={`runes-${label}`} patternUnits="userSpaceOnUse" width="12" height="12">
              <path d="M6 0 L12 6 L6 12 L0 6 Z" fill="none" stroke="currentColor" strokeWidth="0.5" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#runes-${label})`} />
        </svg>
      </div>
      
      {progress !== undefined && (
        <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 48 48">
          <circle cx="24" cy="24" r="21" fill="none" stroke="rgba(0,0,0,0.5)" strokeWidth="3" />
          <circle
            cx="24"
            cy="24"
            r="21"
            fill="none"
            stroke={c.ring}
            strokeWidth="3"
            strokeDasharray={132}
            strokeDashoffset={132 * (1 - progress / 100)}
            strokeLinecap="round"
            style={{ filter: `drop-shadow(0 0 4px ${c.ring})` }}
            className="transition-all duration-300"
          />
        </svg>
      )}
      
      <div className="relative z-10 flex flex-col items-center justify-center h-full">
        <Icon className={`${iconSize} ${disabled ? 'text-gray-500' : c.icon} drop-shadow-lg`} />
      </div>
      
      {badge !== undefined && (
        <div className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-gradient-to-b from-amber-400 to-amber-600 border border-amber-300 flex items-center justify-center shadow-lg">
          <span className="text-[9px] font-bold text-amber-900">{badge}</span>
        </div>
      )}
      
      {hotkey && !disabled && (
        <div className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 bg-black/95 rounded border border-stone-600/50 shadow-lg">
          <span className="text-[8px] text-amber-300/90 font-mono font-bold">{hotkey}</span>
        </div>
      )}
    </button>
  );
}

function ActionDivider() {
  return (
    <div className="flex flex-col items-center justify-center h-12 px-1">
      <div className="w-px h-full bg-gradient-to-b from-transparent via-amber-600/50 to-transparent" />
    </div>
  );
}

function ResourceOrb({
  current,
  max,
  label,
  color,
  icon: Icon
}: {
  current: number;
  max: number;
  label: string;
  color: 'red' | 'blue' | 'amber' | 'purple' | 'green';
  icon: React.ElementType;
}) {
  const pct = max > 0 ? (current / max) * 100 : 0;
  
  const colors = {
    red: { bg: 'from-red-900 to-red-950', ring: '#ef4444', text: 'text-red-200' },
    blue: { bg: 'from-blue-900 to-blue-950', ring: '#3b82f6', text: 'text-blue-200' },
    amber: { bg: 'from-amber-900 to-amber-950', ring: '#f59e0b', text: 'text-amber-200' },
    purple: { bg: 'from-purple-900 to-purple-950', ring: '#a855f7', text: 'text-purple-200' },
    green: { bg: 'from-emerald-900 to-emerald-950', ring: '#10b981', text: 'text-emerald-200' }
  };
  
  const c = colors[color];
  
  return (
    <div className="relative w-11 h-11" title={`${label}: ${current}/${max}`}>
      <div className={`absolute inset-0 rounded-full bg-gradient-to-b ${c.bg} border border-black/50 shadow-inner`} />
      
      <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 44 44">
        <circle cx="22" cy="22" r="18" fill="none" stroke="rgba(0,0,0,0.4)" strokeWidth="3" />
        <circle
          cx="22"
          cy="22"
          r="18"
          fill="none"
          stroke={c.ring}
          strokeWidth="3"
          strokeDasharray={113}
          strokeDashoffset={113 * (1 - pct / 100)}
          strokeLinecap="round"
          style={{ filter: `drop-shadow(0 0 3px ${c.ring})` }}
          className="transition-all duration-300"
        />
      </svg>
      
      <div className="absolute inset-0 flex items-center justify-center">
        <Icon className={`w-4 h-4 ${c.text} drop-shadow`} />
      </div>
      
      <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-1 py-0.5 bg-black/90 rounded text-center min-w-[24px]">
        <span className={`text-[9px] font-bold ${c.text}`}>{current}</span>
      </div>
    </div>
  );
}

function QuickButton({
  icon: Icon,
  label,
  onClick,
  variant = 'default'
}: {
  icon: React.ElementType;
  label: string;
  onClick?: () => void;
  variant?: 'default' | 'highlight' | 'rest';
}) {
  const variants = {
    default: 'from-stone-700/80 to-stone-800/80 border-stone-600/40 hover:border-stone-500/60',
    highlight: 'from-amber-700/80 to-amber-800/80 border-amber-600/50 hover:border-amber-500/70',
    rest: 'from-blue-800/80 to-blue-900/80 border-blue-600/50 hover:border-blue-500/70'
  };
  
  return (
    <button
      className={`relative w-9 h-9 rounded-lg bg-gradient-to-b ${variants[variant]} border transition-all duration-200 hover:scale-105 active:scale-95 shadow-lg`}
      onClick={onClick}
      title={label}
      data-testid={`quick-${label.toLowerCase().replace(/\s+/g, '-')}`}
    >
      <div className="absolute inset-[1px] rounded-md border border-white/5" />
      <Icon className="w-4 h-4 text-amber-200/90 mx-auto relative z-10" />
    </button>
  );
}

export function ActionPanel({
  character,
  combatState,
  selectedEnemy,
  movementPoints,
  maxMovementPoints,
  preparedSpells = [],
  onAttackEnemy,
  onEndTurn,
  onCastSpell,
  onRest,
  onOpenInventory,
  onOpenQuestLog,
  onOpenCharacterSheet
}: ActionPanelProps) {
  const isInCombat = !!combatState;
  const isPlayerTurn = combatState && combatState.turnOrder[combatState.currentTurnIndex]?.type === 'player';
  const movementPct = maxMovementPoints > 0 ? (movementPoints / maxMovementPoints) * 100 : 0;
  
  const combatSpells = preparedSpells.filter(s => !s.isHealing && !s.isBuff);
  const healingSpells = preparedSpells.filter(s => s.isHealing);
  
  return (
    <div className="absolute bottom-0 left-0 right-0 z-40 pointer-events-none">
      {isInCombat && isPlayerTurn && (
        <div className="flex justify-center mb-3 pointer-events-auto">
          <button
            className="group relative px-10 py-3 transition-all duration-200 hover:scale-105 active:scale-95"
            onClick={onEndTurn}
            data-testid="btn-end-turn"
          >
            <div className="absolute inset-0 bg-gradient-to-b from-red-600 via-red-700 to-red-900 rounded-xl border-2 border-red-400 shadow-2xl" />
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-white/10 via-transparent to-transparent rounded-xl" />
            <div className="absolute inset-[2px] rounded-lg border border-red-300/20" />
            <div className="absolute -inset-2 bg-red-500/25 rounded-2xl blur-xl animate-pulse" />
            
            <div className="relative flex items-center gap-2">
              <SkipForward className="w-5 h-5 text-white drop-shadow-lg" />
              <span className="text-white font-bold text-lg tracking-wide drop-shadow-lg">END TURN</span>
            </div>
          </button>
        </div>
      )}
      
      <div className="relative mx-3 mb-3">
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-stone-900/90 to-stone-800/80 rounded-xl backdrop-blur-md" />
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI0MCIgaGVpZ2h0PSI0MCI+CjxwYXR0ZXJuIGlkPSJwIiB3aWR0aD0iNDAiIGhlaWdodD0iNDAiIHBhdHRlcm5Vbml0cz0idXNlclNwYWNlT25Vc2UiPgo8cGF0aCBkPSJNMjAgMCBMNDAgMjAgTDIwIDQwIEwwIDIwIFoiIGZpbGw9Im5vbmUiIHN0cm9rZT0icmdiYSgyNTUsMjU1LDI1NSwwLjAyKSIgc3Ryb2tlLXdpZHRoPSIxIi8+CjwvcGF0dGVybj4KPHJlY3Qgd2lkdGg9IjEwMCUiIGhlaWdodD0iMTAwJSIgZmlsbD0idXJsKCNwKSIvPgo8L3N2Zz4=')] opacity-50 rounded-xl" />
        <div className="absolute inset-[1px] rounded-xl border border-amber-700/30" />
        <div className="absolute top-0 left-8 right-8 h-px bg-gradient-to-r from-transparent via-amber-500/40 to-transparent" />
        <div className="absolute bottom-0 left-8 right-8 h-px bg-gradient-to-r from-transparent via-amber-800/30 to-transparent" />
        
        <div className="absolute top-0 left-0 w-8 h-8">
          <svg viewBox="0 0 32 32" className="w-full h-full text-amber-600/50">
            <path d="M0 0 L32 0 L32 6 L6 6 L6 32 L0 32 Z" fill="currentColor" />
            <path d="M2 2 L28 2 L28 4 L4 4 L4 28 L2 28 Z" fill="rgba(255,255,255,0.05)" />
          </svg>
        </div>
        <div className="absolute top-0 right-0 w-8 h-8">
          <svg viewBox="0 0 32 32" className="w-full h-full text-amber-600/50">
            <path d="M32 0 L0 0 L0 6 L26 6 L26 32 L32 32 Z" fill="currentColor" />
          </svg>
        </div>
        <div className="absolute bottom-0 left-0 w-8 h-8">
          <svg viewBox="0 0 32 32" className="w-full h-full text-amber-600/50">
            <path d="M0 32 L32 32 L32 26 L6 26 L6 0 L0 0 Z" fill="currentColor" />
          </svg>
        </div>
        <div className="absolute bottom-0 right-0 w-8 h-8">
          <svg viewBox="0 0 32 32" className="w-full h-full text-amber-600/50">
            <path d="M32 32 L0 32 L0 26 L26 26 L26 0 L32 0 Z" fill="currentColor" />
          </svg>
        </div>
        
        <div className="relative flex items-center justify-between py-3 px-5 pointer-events-auto">
          <div className="flex items-center gap-3">
            <div className="relative">
              <div className="w-14 h-14 rounded-full overflow-hidden border-2 border-amber-600/60 shadow-lg bg-gradient-to-br from-stone-700 to-stone-900">
                {character.portraitUrl ? (
                  <img src={character.portraitUrl} alt={character.name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Crown className="w-6 h-6 text-amber-400" />
                  </div>
                )}
              </div>
              <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-black/90 rounded-full border border-amber-700/50">
                <span className="text-[10px] font-bold text-amber-200">Lv{character.level}</span>
              </div>
            </div>
            
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <ResourceOrb
                  current={combatState?.playerCurrentHp ?? character.currentHp}
                  max={combatState?.playerMaxHp ?? character.maxHp}
                  label="HP"
                  color="red"
                  icon={Heart}
                />
                <ResourceOrb
                  current={movementPoints}
                  max={maxMovementPoints}
                  label="Movement"
                  color="blue"
                  icon={Footprints}
                />
              </div>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            {isInCombat ? (
              <>
                <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-black/30 border border-amber-700/30">
                  <span className="text-[10px] text-amber-400/70 font-medium uppercase tracking-wider">Actions</span>
                </div>
                
                <OrnateButton 
                  icon={Sword} 
                  label="Attack" 
                  variant="attack" 
                  size="large"
                  onClick={() => selectedEnemy && onAttackEnemy?.(selectedEnemy)}
                  disabled={combatState?.playerActionUsed || !selectedEnemy || !isPlayerTurn}
                  hotkey="A" 
                />
                <OrnateButton 
                  icon={Wand2} 
                  label="Cast Spell" 
                  variant="spell" 
                  size="large"
                  onClick={() => {
                    const spell = combatSpells[0];
                    if (spell) onCastSpell?.(spell.name);
                  }}
                  disabled={combatState?.playerActionUsed || !isPlayerTurn || combatSpells.length === 0}
                  badge={combatSpells.length > 0 ? combatSpells.length : undefined}
                  hotkey="S" 
                />
                
                <ActionDivider />
                
                <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-black/30 border border-amber-700/30">
                  <span className="text-[10px] text-amber-400/70 font-medium uppercase tracking-wider">Bonus</span>
                </div>
                
                <OrnateButton 
                  icon={Zap} 
                  label="Bonus Action" 
                  variant="bonus"
                  onClick={() => {
                    const spell = healingSpells[0];
                    if (spell) onCastSpell?.(spell.name);
                  }}
                  disabled={combatState?.playerBonusUsed || !isPlayerTurn}
                  hotkey="B" 
                />
                <OrnateButton 
                  icon={Heart} 
                  label="Healing" 
                  variant="heal"
                  onClick={() => {
                    const spell = healingSpells[0];
                    if (spell) onCastSpell?.(spell.name);
                  }}
                  disabled={combatState?.playerBonusUsed || !isPlayerTurn || healingSpells.length === 0}
                  badge={healingSpells.length > 0 ? healingSpells.length : undefined}
                  hotkey="H" 
                />
                
                <ActionDivider />
                
                <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-black/30 border border-amber-700/30">
                  <span className="text-[10px] text-amber-400/70 font-medium uppercase tracking-wider">Other</span>
                </div>
                
                <OrnateButton 
                  icon={Package} 
                  label="Use Item" 
                  variant="utility"
                  onClick={onOpenInventory}
                  hotkey="I" 
                />
                <OrnateButton 
                  icon={HandMetal} 
                  label="Dash/Dodge" 
                  variant="default"
                  disabled={combatState?.playerActionUsed || !isPlayerTurn}
                  hotkey="D" 
                />
                <OrnateButton 
                  icon={Shield} 
                  label="Reaction" 
                  variant="reaction"
                  disabled
                  hotkey="R" 
                />
              </>
            ) : (
              <>
                <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-black/30 border border-amber-700/30">
                  <span className="text-[10px] text-amber-400/70 font-medium uppercase tracking-wider">Explore</span>
                </div>
                
                <OrnateButton icon={Crosshair} label="Interact" variant="default" size="large" hotkey="F" />
                <OrnateButton 
                  icon={Package} 
                  label="Inventory" 
                  variant="utility"
                  onClick={onOpenInventory}
                  hotkey="I" 
                />
                
                <ActionDivider />
                
                <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-black/30 border border-amber-700/30">
                  <span className="text-[10px] text-amber-400/70 font-medium uppercase tracking-wider">Rest</span>
                </div>
                
                <OrnateButton 
                  icon={Coffee} 
                  label="Short Rest" 
                  variant="utility"
                  onClick={() => onRest('short')}
                  hotkey="R" 
                />
                <OrnateButton 
                  icon={Bed} 
                  label="Long Rest" 
                  variant="utility"
                  onClick={() => onRest('long')}
                  hotkey="L" 
                />
              </>
            )}
          </div>
          
          <div className="flex items-center gap-2">
            <div className="flex flex-col gap-1.5">
              <div className="flex gap-1.5">
                <QuickButton icon={Backpack} label="Inventory" onClick={onOpenInventory} variant="highlight" />
                <QuickButton icon={Scroll} label="Quest Log" onClick={onOpenQuestLog} />
              </div>
              <div className="flex gap-1.5">
                <QuickButton icon={BookOpen} label="Character" onClick={onOpenCharacterSheet} />
                <QuickButton icon={Coffee} label="Short Rest" onClick={() => onRest('short')} variant="rest" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ActionPanel;
