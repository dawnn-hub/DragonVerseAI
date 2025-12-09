import { useState, useCallback, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Moon,
  Sun,
  Cloud,
  CloudRain,
  Snowflake,
  CloudLightning,
  Backpack,
  Scroll,
  BookOpen,
  Sword,
  Shield,
  Heart,
  Sparkles,
  SkipForward,
  Flame,
  Droplet,
  AlertCircle,
  Skull,
  Footprints,
  Zap,
  Eye,
  Target,
  Crosshair,
  HandMetal,
  Wand2,
  Package,
  CircleDot,
  Coffee,
  Bed,
  ChevronRight,
  Crown,
  Swords
} from 'lucide-react';
import type { ExplorationCharacter, ExplorationCompanion, CombatEnemy, InlineCombatState } from './SoloExploration';

interface Condition {
  id: string;
  name: string;
  icon: 'poison' | 'fire' | 'prone' | 'stunned' | 'frightened' | 'restrained' | 'blinded' | 'charmed';
  duration?: number;
}

export interface ActiveBuff {
  id: string;
  name: string;
  icon: 'shield' | 'speed' | 'strength' | 'magic' | 'healing' | 'resistance' | 'rage' | 'focus';
  duration?: number;
  source?: string;
}

export interface PreparedSpell {
  name: string;
  level: number;
  school?: string;
  isHealing?: boolean;
  isBuff?: boolean;
}

interface GameHUDProps {
  character: ExplorationCharacter;
  companions: ExplorationCompanion[];
  partyName?: string;
  inGameTime?: { hour: number; minute: number };
  inGameDate?: string;
  weatherType?: 'clear' | 'cloudy' | 'rain' | 'storm' | 'snow';
  moonPhase?: 'new' | 'waxing' | 'full' | 'waning';
  lightLevel?: 'bright' | 'dim' | 'darkness';
  movementPoints: number;
  maxMovementPoints: number;
  combatState?: InlineCombatState | null;
  selectedEnemy?: CombatEnemy | null;
  conditions?: Condition[];
  activeBuffs?: ActiveBuff[];
  preparedSpells?: PreparedSpell[];
  hasInspiration?: boolean;
  concentrationSpell?: { name: string; duration: number } | null;
  onRest: (type: 'short' | 'long') => void;
  onOpenInventory: () => void;
  onOpenQuestLog: () => void;
  onOpenCharacterSheet: () => void;
  onAttackEnemy?: (enemy: CombatEnemy) => void;
  onEndTurn?: () => void;
  onSelectPartyMember?: (id: string) => void;
  onEndConcentration?: () => void;
  onCastSpell?: (spellName: string) => void;
  onRemoveBuff?: (buffId: string) => void;
}

const WEATHER_ICONS = {
  clear: Sun,
  cloudy: Cloud,
  rain: CloudRain,
  storm: CloudLightning,
  snow: Snowflake
};

const CONDITION_ICONS: Record<string, React.ElementType> = {
  poison: Droplet,
  fire: Flame,
  prone: Footprints,
  stunned: Zap,
  frightened: AlertCircle,
  restrained: Target,
  blinded: Eye,
  charmed: Sparkles
};

function formatTime(hour: number, minute: number): string {
  const h = hour % 12 || 12;
  const ampm = hour < 12 ? 'AM' : 'PM';
  return `${h}:${minute.toString().padStart(2, '0')} ${ampm}`;
}

function getHpColor(pct: number): string {
  if (pct > 0.6) return '#22c55e';
  if (pct > 0.3) return '#eab308';
  return '#ef4444';
}

function OrnateFrame({ children, className = "", glow = false }: { children: React.ReactNode; className?: string; glow?: boolean }) {
  return (
    <div className={`relative ${className}`}>
      {glow && (
        <div className="absolute -inset-2 bg-gradient-to-r from-amber-500/20 via-yellow-400/30 to-amber-500/20 blur-xl animate-pulse" />
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-stone-800 via-stone-900 to-stone-950 rounded-lg" />
      <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI2MCIgaGVpZ2h0PSI2MCI+CjxwYXR0ZXJuIGlkPSJwIiB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHBhdHRlcm5Vbml0cz0idXNlclNwYWNlT25Vc2UiPgo8cGF0aCBkPSJNMzAgMCBMNjAgMzAgTDMwIDYwIEwwIDMwIFoiIGZpbGw9Im5vbmUiIHN0cm9rZT0icmdiYSgyNTUsMjU1LDI1NSwwLjAzKSIgc3Ryb2tlLXdpZHRoPSIxIi8+CjwvcGF0dGVybj4KPHJlY3Qgd2lkdGg9IjEwMCUiIGhlaWdodD0iMTAwJSIgZmlsbD0idXJsKCNwKSIvPgo8L3N2Zz4=')] opacity-50 rounded-lg" />
      <div className="absolute inset-[2px] rounded-md border border-amber-700/30" />
      <div className="absolute top-0 left-4 right-4 h-px bg-gradient-to-r from-transparent via-amber-500/50 to-transparent" />
      <div className="absolute bottom-0 left-4 right-4 h-px bg-gradient-to-r from-transparent via-amber-700/30 to-transparent" />
      <div className="absolute top-0 left-0 w-6 h-6">
        <svg viewBox="0 0 24 24" className="w-full h-full text-amber-600/60">
          <path d="M0 0 L24 0 L24 4 L4 4 L4 24 L0 24 Z" fill="currentColor" />
          <path d="M2 2 L20 2 L20 3 L3 3 L3 20 L2 20 Z" fill="rgba(255,255,255,0.1)" />
        </svg>
      </div>
      <div className="absolute top-0 right-0 w-6 h-6">
        <svg viewBox="0 0 24 24" className="w-full h-full text-amber-600/60">
          <path d="M24 0 L0 0 L0 4 L20 4 L20 24 L24 24 Z" fill="currentColor" />
          <path d="M22 2 L4 2 L4 3 L21 3 L21 20 L22 20 Z" fill="rgba(255,255,255,0.1)" />
        </svg>
      </div>
      <div className="absolute bottom-0 left-0 w-6 h-6">
        <svg viewBox="0 0 24 24" className="w-full h-full text-amber-600/60">
          <path d="M0 24 L24 24 L24 20 L4 20 L4 0 L0 0 Z" fill="currentColor" />
        </svg>
      </div>
      <div className="absolute bottom-0 right-0 w-6 h-6">
        <svg viewBox="0 0 24 24" className="w-full h-full text-amber-600/60">
          <path d="M24 24 L0 24 L0 20 L20 20 L20 0 L24 0 Z" fill="currentColor" />
        </svg>
      </div>
      <div className="relative z-10">{children}</div>
    </div>
  );
}

function PortraitFrame({
  name,
  portraitUrl,
  currentHp,
  maxHp,
  isPlayer,
  isSelected,
  conditions = [],
  hasInspiration,
  onClick,
  classIcon
}: {
  name: string;
  portraitUrl?: string;
  currentHp: number;
  maxHp: number;
  isPlayer?: boolean;
  isSelected?: boolean;
  conditions?: Condition[];
  hasInspiration?: boolean;
  onClick?: () => void;
  classIcon?: React.ElementType;
}) {
  const pct = Math.max(0, Math.min(1, currentHp / maxHp));
  const isDead = currentHp <= 0;
  const initials = name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
  const hpColor = getHpColor(pct);
  const ClassIcon = classIcon || Crown;

  return (
    <div
      className={`group relative cursor-pointer transition-all duration-300 ${isSelected ? 'scale-110 z-20' : 'hover:scale-105'}`}
      onClick={onClick}
      data-testid={`portrait-${name.toLowerCase().replace(/\s+/g, '-')}`}
    >
      {isPlayer && (
        <div className="absolute -inset-3 bg-gradient-radial from-amber-400/20 to-transparent rounded-full blur-xl animate-pulse" />
      )}
      
      <div className={`relative w-20 h-20 ${isDead ? 'grayscale' : ''}`}>
        <svg className="absolute inset-0 w-full h-full" viewBox="0 0 80 80">
          <defs>
            <linearGradient id={`frame-${name}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#78350f" />
              <stop offset="50%" stopColor="#451a03" />
              <stop offset="100%" stopColor="#78350f" />
            </linearGradient>
            <linearGradient id={`hp-${name}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={hpColor} />
              <stop offset="100%" stopColor={hpColor} stopOpacity="0.6" />
            </linearGradient>
            <filter id="glow">
              <feGaussianBlur stdDeviation="2" result="coloredBlur"/>
              <feMerge>
                <feMergeNode in="coloredBlur"/>
                <feMergeNode in="SourceGraphic"/>
              </feMerge>
            </filter>
          </defs>
          
          <circle cx="40" cy="40" r="38" fill="url(#frame-${name})" />
          <circle cx="40" cy="40" r="35" fill="#1c1917" />
          
          <circle
            cx="40"
            cy="40"
            r="36"
            fill="none"
            stroke="#0a0a0a"
            strokeWidth="4"
          />
          <circle
            cx="40"
            cy="40"
            r="36"
            fill="none"
            stroke={`url(#hp-${name})`}
            strokeWidth="4"
            strokeDasharray={`${pct * 226} 226`}
            strokeLinecap="round"
            transform="rotate(-90 40 40)"
            filter="url(#glow)"
            className="transition-all duration-500"
          />
          
          {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
            <circle
              key={angle}
              cx={40 + 36 * Math.cos((angle - 90) * Math.PI / 180)}
              cy={40 + 36 * Math.sin((angle - 90) * Math.PI / 180)}
              r="3"
              fill="#78350f"
              stroke="#d97706"
              strokeWidth="1"
            />
          ))}
          
          {isPlayer && (
            <>
              <path d="M40 2 L45 10 L40 8 L35 10 Z" fill="#d97706" />
              <path d="M40 78 L45 70 L40 72 L35 70 Z" fill="#d97706" />
              <path d="M2 40 L10 35 L8 40 L10 45 Z" fill="#d97706" />
              <path d="M78 40 L70 35 L72 40 L70 45 Z" fill="#d97706" />
            </>
          )}
        </svg>
        
        <div className="absolute inset-[10px] rounded-full overflow-hidden bg-gradient-to-br from-stone-700 to-stone-900">
          {portraitUrl ? (
            <img src={portraitUrl} alt={name} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-amber-900/50 to-stone-900">
              <span className="text-amber-200 font-bold text-2xl font-serif drop-shadow-lg">{initials}</span>
            </div>
          )}
          
          {isDead && (
            <div className="absolute inset-0 bg-black/80 flex items-center justify-center">
              <Skull className="w-10 h-10 text-red-600 drop-shadow-[0_0_10px_rgba(220,38,38,0.8)]" />
            </div>
          )}
        </div>
        
        <div className="absolute -bottom-1 left-1/2 -translate-x-1/2">
          <div className="px-3 py-1 bg-gradient-to-b from-stone-800 to-stone-900 rounded-full border border-amber-700/50 shadow-lg">
            <span className={`text-xs font-bold font-mono ${pct > 0.3 ? 'text-amber-200' : 'text-red-400'}`}>
              {currentHp}/{maxHp}
            </span>
          </div>
        </div>
        
        {hasInspiration && !isDead && (
          <div className="absolute -top-2 -right-2 w-8 h-8">
            <div className="absolute inset-0 bg-yellow-400 rounded-full blur-md animate-pulse" />
            <div className="relative w-full h-full bg-gradient-to-br from-yellow-300 via-amber-400 to-yellow-600 rounded-full border-2 border-yellow-200 flex items-center justify-center shadow-xl">
              <Sparkles className="w-4 h-4 text-yellow-900" />
            </div>
          </div>
        )}
        
        {conditions.length > 0 && (
          <div className="absolute -bottom-5 left-1/2 -translate-x-1/2 flex gap-1">
            {conditions.slice(0, 3).map(c => {
              const Icon = CONDITION_ICONS[c.icon] || AlertCircle;
              return (
                <div
                  key={c.id}
                  className="w-6 h-6 rounded-full bg-gradient-to-b from-red-700 to-red-900 border-2 border-red-500 flex items-center justify-center shadow-lg"
                  title={`${c.name}${c.duration ? ` (${c.duration} rounds)` : ''}`}
                >
                  <Icon className="w-3.5 h-3.5 text-red-100" />
                </div>
              );
            })}
          </div>
        )}
        
        {isPlayer && (
          <div className="absolute -top-2 -left-2 w-7 h-7 bg-gradient-to-br from-amber-600 to-amber-800 rounded-full border-2 border-amber-400 flex items-center justify-center shadow-lg">
            <ClassIcon className="w-4 h-4 text-amber-100" />
          </div>
        )}
      </div>
      
      <div className="absolute -bottom-8 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-all duration-200 pointer-events-none">
        <div className="px-3 py-1 bg-black/95 rounded border border-amber-700/50 shadow-xl whitespace-nowrap">
          <span className="text-xs text-amber-200 font-serif">{name}</span>
        </div>
      </div>
    </div>
  );
}

function RuneActionButton({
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
  variant?: 'attack' | 'spell' | 'bonus' | 'reaction' | 'movement' | 'utility' | 'default';
  size?: 'normal' | 'large';
  badge?: number | string;
  progress?: number;
  hotkey?: string;
  isActive?: boolean;
}) {
  const sizeClass = size === 'large' ? 'w-16 h-16' : 'w-14 h-14';
  const iconSize = size === 'large' ? 'w-7 h-7' : 'w-5 h-5';
  
  const colors: Record<string, { bg: string; border: string; glow: string; icon: string }> = {
    attack: { bg: 'from-red-800 via-red-900 to-red-950', border: 'border-red-500/60', glow: 'rgba(239,68,68,0.5)', icon: 'text-red-200' },
    spell: { bg: 'from-purple-800 via-purple-900 to-purple-950', border: 'border-purple-500/60', glow: 'rgba(168,85,247,0.5)', icon: 'text-purple-200' },
    bonus: { bg: 'from-amber-700 via-amber-800 to-amber-900', border: 'border-amber-500/60', glow: 'rgba(245,158,11,0.5)', icon: 'text-amber-100' },
    reaction: { bg: 'from-cyan-800 via-cyan-900 to-cyan-950', border: 'border-cyan-500/60', glow: 'rgba(6,182,212,0.5)', icon: 'text-cyan-200' },
    movement: { bg: 'from-blue-800 via-blue-900 to-blue-950', border: 'border-blue-500/60', glow: 'rgba(59,130,246,0.5)', icon: 'text-blue-200' },
    utility: { bg: 'from-stone-700 via-stone-800 to-stone-900', border: 'border-stone-500/60', glow: 'rgba(120,113,108,0.3)', icon: 'text-stone-200' },
    default: { bg: 'from-stone-700 via-stone-800 to-stone-900', border: 'border-stone-500/60', glow: 'rgba(120,113,108,0.3)', icon: 'text-stone-200' }
  };
  
  const c = colors[variant];

  return (
    <button
      className={`group relative ${sizeClass} transition-all duration-200 ${
        disabled ? 'opacity-40 cursor-not-allowed' : 'hover:-translate-y-1 hover:scale-105 active:scale-95'
      }`}
      onClick={onClick}
      disabled={disabled}
      title={label}
      data-testid={`action-${label.toLowerCase().replace(/\s+/g, '-')}`}
    >
      {!disabled && (
        <div 
          className="absolute -inset-1 rounded-xl blur-md opacity-0 group-hover:opacity-100 transition-opacity"
          style={{ backgroundColor: c.glow }}
        />
      )}
      
      <div className={`absolute inset-0 rounded-xl bg-gradient-to-b ${c.bg} border-2 ${c.border} shadow-xl`}>
        <div className="absolute inset-[3px] rounded-lg border border-white/5" />
        <div className="absolute top-0 left-2 right-2 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent" />
        
        <svg className="absolute inset-0 w-full h-full opacity-20" viewBox="0 0 56 56">
          <defs>
            <pattern id="runes" patternUnits="userSpaceOnUse" width="14" height="14">
              <path d="M7 0 L14 7 L7 14 L0 7 Z" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="0.5" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#runes)" />
        </svg>
      </div>
      
      {progress !== undefined && (
        <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 56 56">
          <circle cx="28" cy="28" r="25" fill="none" stroke="rgba(0,0,0,0.5)" strokeWidth="3" />
          <circle
            cx="28"
            cy="28"
            r="25"
            fill="none"
            stroke="#3b82f6"
            strokeWidth="3"
            strokeDasharray={157}
            strokeDashoffset={157 * (1 - progress / 100)}
            strokeLinecap="round"
            style={{ filter: 'drop-shadow(0 0 4px rgba(59,130,246,0.8))' }}
          />
        </svg>
      )}
      
      <div className="relative z-10 flex flex-col items-center justify-center h-full">
        <Icon className={`${iconSize} ${disabled ? 'text-gray-600' : c.icon} drop-shadow-lg`} />
      </div>
      
      {badge !== undefined && (
        <div className="absolute -top-2 -right-2 min-w-[22px] h-[22px] px-1.5 rounded-full bg-gradient-to-b from-amber-400 to-amber-600 border-2 border-amber-300 flex items-center justify-center shadow-lg">
          <span className="text-[10px] font-bold text-amber-900">{badge}</span>
        </div>
      )}
      
      {hotkey && !disabled && (
        <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-black/90 rounded border border-stone-600 shadow-lg">
          <span className="text-[10px] text-amber-300 font-mono font-bold">{hotkey}</span>
        </div>
      )}
    </button>
  );
}

function QuickActionButton({
  icon: Icon,
  label,
  onClick,
  variant = 'default'
}: {
  icon: React.ElementType;
  label: string;
  onClick?: () => void;
  variant?: 'default' | 'highlight';
}) {
  return (
    <button
      className={`group relative w-11 h-11 rounded-lg transition-all duration-200 hover:-translate-y-0.5 hover:scale-105 active:scale-95 ${
        variant === 'highlight'
          ? 'bg-gradient-to-b from-amber-700 to-amber-900 border-2 border-amber-500/60'
          : 'bg-gradient-to-b from-stone-700 to-stone-900 border-2 border-stone-500/40'
      } shadow-lg`}
      onClick={onClick}
      title={label}
      data-testid={`btn-${label.toLowerCase().replace(/\s+/g, '-')}`}
    >
      <div className="absolute inset-[2px] rounded-md border border-white/5" />
      <div className="absolute top-0 left-1 right-1 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent" />
      <Icon className="w-5 h-5 text-amber-200 mx-auto relative z-10" />
    </button>
  );
}

export function GameHUD({
  character,
  companions,
  partyName = "The Threshold Seekers",
  inGameTime = { hour: 14, minute: 30 },
  inGameDate = "3rd of Flamerule",
  weatherType = 'clear',
  moonPhase = 'waxing',
  lightLevel = 'bright',
  movementPoints,
  maxMovementPoints,
  combatState,
  selectedEnemy,
  conditions = [],
  activeBuffs = [],
  preparedSpells = [],
  hasInspiration = false,
  concentrationSpell,
  onRest,
  onOpenInventory,
  onOpenQuestLog,
  onOpenCharacterSheet,
  onAttackEnemy,
  onEndTurn,
  onSelectPartyMember,
  onEndConcentration,
  onCastSpell,
  onRemoveBuff
}: GameHUDProps) {
  const WeatherIcon = WEATHER_ICONS[weatherType];
  const isInCombat = !!combatState;
  const isPlayerTurn = combatState && combatState.turnOrder[combatState.currentTurnIndex]?.type === 'player';
  const movementPct = maxMovementPoints > 0 ? (movementPoints / maxMovementPoints) * 100 : 0;

  return (
    <>
      {/* ════════════════════════════════════════════════════════════════════
          TOP BAR - Ornate glass panel with campaign info
      ════════════════════════════════════════════════════════════════════ */}
      <div className="absolute top-0 left-0 right-0 z-40 pointer-events-none">
        <OrnateFrame className="mx-4 mt-3" glow={isInCombat}>
          <div className="flex items-center justify-between h-14 px-8 pointer-events-auto">
            <div className="flex items-center gap-4">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-amber-600 to-amber-800 border-2 border-amber-400 flex items-center justify-center shadow-lg">
                <Crown className="w-4 h-4 text-amber-100" />
              </div>
              <div>
                <div className="text-amber-300 font-serif text-lg tracking-wide font-semibold drop-shadow-lg">
                  {partyName}
                </div>
                {isInCombat && (
                  <div className="flex items-center gap-2 text-xs text-red-400 animate-pulse">
                    <Swords className="w-3 h-3" />
                    <span className="font-bold">COMBAT - Round {combatState?.roundNumber}</span>
                  </div>
                )}
              </div>
            </div>
            
            <div className="flex items-center gap-8">
              <div className="flex flex-col items-center">
                <span className="text-amber-100 font-mono text-xl tracking-wider drop-shadow-lg">
                  {formatTime(inGameTime.hour, inGameTime.minute)}
                </span>
                <span className="text-amber-400/80 text-xs font-serif italic">
                  {inGameDate}
                </span>
              </div>
            </div>
            
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-3 px-4 py-2 bg-black/30 rounded-lg border border-stone-700/50">
                <div className="flex items-center gap-1.5" title={`Moon: ${moonPhase}`}>
                  <Moon className={`w-5 h-5 ${
                    moonPhase === 'full' ? 'text-yellow-200 drop-shadow-[0_0_10px_rgba(254,240,138,0.8)]' : 
                    moonPhase === 'new' ? 'text-gray-700' : 'text-gray-400'
                  }`} />
                </div>
                <div className="w-px h-4 bg-stone-600" />
                <div className="flex items-center gap-1.5" title={weatherType}>
                  <WeatherIcon className={`w-5 h-5 ${
                    weatherType === 'clear' ? 'text-yellow-400' :
                    weatherType === 'storm' ? 'text-purple-400 animate-pulse' :
                    weatherType === 'rain' ? 'text-blue-400' :
                    'text-gray-400'
                  }`} />
                </div>
                <div className="w-px h-4 bg-stone-600" />
                <div className="flex items-center gap-1.5" title={`Light: ${lightLevel}`}>
                  {lightLevel === 'bright' && <Sun className="w-5 h-5 text-yellow-400 drop-shadow-[0_0_8px_rgba(250,204,21,0.6)]" />}
                  {lightLevel === 'dim' && <Sun className="w-5 h-5 text-orange-500 opacity-70" />}
                  {lightLevel === 'darkness' && <Moon className="w-5 h-5 text-indigo-400" />}
                </div>
              </div>
            </div>
          </div>
        </OrnateFrame>
      </div>

      {/* ════════════════════════════════════════════════════════════════════
          CONCENTRATION ORB - Arcane timer with animated ring
      ════════════════════════════════════════════════════════════════════ */}
      {concentrationSpell && (
        <div
          className="absolute top-24 right-8 z-50 cursor-pointer group"
          onClick={onEndConcentration}
          title="Click to end concentration"
          data-testid="concentration-orb"
        >
          <div className="relative w-20 h-20">
            <div className="absolute inset-0 bg-purple-500/30 rounded-full blur-2xl animate-pulse" />
            <div className="absolute inset-0 bg-gradient-to-br from-purple-900/90 to-indigo-950/90 rounded-full border-4 border-purple-600/50 shadow-2xl" />
            
            <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 80 80">
              <defs>
                <linearGradient id="concGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#a855f7" />
                  <stop offset="100%" stopColor="#6366f1" />
                </linearGradient>
              </defs>
              <circle cx="40" cy="40" r="35" fill="none" stroke="rgba(0,0,0,0.4)" strokeWidth="6" />
              <circle
                cx="40"
                cy="40"
                r="35"
                fill="none"
                stroke="url(#concGrad)"
                strokeWidth="5"
                strokeDasharray={220}
                strokeDashoffset={220 * (1 - (concentrationSpell.duration / 600))}
                strokeLinecap="round"
                style={{ filter: 'drop-shadow(0 0 8px rgba(168,85,247,0.9))' }}
              />
            </svg>
            
            <div className="absolute inset-0 flex items-center justify-center">
              <Sparkles className="w-8 h-8 text-purple-200 animate-pulse drop-shadow-lg" />
            </div>
            
            <div className="absolute inset-0 flex items-center justify-center bg-red-900/90 rounded-full opacity-0 group-hover:opacity-100 transition-opacity border-4 border-red-500">
              <span className="text-red-200 font-bold text-2xl">✕</span>
            </div>
          </div>
          
          <div className="mt-2 px-3 py-1 bg-black/90 rounded-full border border-purple-600/50 text-center shadow-lg">
            <span className="text-xs text-purple-200 font-medium">{concentrationSpell.name}</span>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════
          ACTIVE BUFFS/DEBUFFS BAR - Right side under concentration
      ════════════════════════════════════════════════════════════════════ */}
      {(activeBuffs.length > 0 || conditions.length > 0) && (
        <div className="absolute top-24 right-8 z-40 flex flex-col gap-2 pointer-events-auto" style={{ marginTop: concentrationSpell ? '100px' : '0' }}>
          {activeBuffs.map(buff => (
            <div
              key={buff.id}
              className="group relative flex items-center gap-2 px-3 py-2 bg-gradient-to-r from-green-900/90 to-emerald-950/90 rounded-lg border-2 border-green-600/50 shadow-lg cursor-pointer hover:border-green-400 transition-colors"
              onClick={() => onRemoveBuff?.(buff.id)}
              title={`${buff.name}${buff.duration ? ` - ${buff.duration} rounds` : ''}`}
              data-testid={`buff-${buff.id}`}
            >
              <div className="w-8 h-8 rounded-full bg-green-800/50 flex items-center justify-center border border-green-500/30">
                {buff.icon === 'shield' && <Shield className="w-4 h-4 text-green-300" />}
                {buff.icon === 'speed' && <Zap className="w-4 h-4 text-yellow-300" />}
                {buff.icon === 'strength' && <Sword className="w-4 h-4 text-orange-300" />}
                {buff.icon === 'magic' && <Sparkles className="w-4 h-4 text-purple-300" />}
                {buff.icon === 'healing' && <Heart className="w-4 h-4 text-pink-300" />}
                {buff.icon === 'resistance' && <Shield className="w-4 h-4 text-blue-300" />}
                {buff.icon === 'rage' && <Flame className="w-4 h-4 text-red-400" />}
                {buff.icon === 'focus' && <Target className="w-4 h-4 text-amber-300" />}
              </div>
              <div className="flex flex-col">
                <span className="text-xs font-medium text-green-200">{buff.name}</span>
                {buff.duration && <span className="text-[10px] text-green-400/70">{buff.duration} rounds</span>}
              </div>
              <div className="absolute inset-0 flex items-center justify-center bg-red-900/80 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity">
                <span className="text-red-200 text-xs font-bold">Remove</span>
              </div>
            </div>
          ))}
          {conditions.map(cond => {
            const CondIcon = CONDITION_ICONS[cond.icon] || AlertCircle;
            return (
              <div
                key={cond.id}
                className="flex items-center gap-2 px-3 py-2 bg-gradient-to-r from-red-900/90 to-rose-950/90 rounded-lg border-2 border-red-600/50 shadow-lg"
                title={`${cond.name}${cond.duration ? ` - ${cond.duration} rounds` : ''}`}
                data-testid={`condition-${cond.id}`}
              >
                <div className="w-8 h-8 rounded-full bg-red-800/50 flex items-center justify-center border border-red-500/30">
                  <CondIcon className="w-4 h-4 text-red-300" />
                </div>
                <div className="flex flex-col">
                  <span className="text-xs font-medium text-red-200">{cond.name}</span>
                  {cond.duration && <span className="text-[10px] text-red-400/70">{cond.duration} rounds</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════
          OUT OF COMBAT SPELL MENU - Beneficial spells available
      ════════════════════════════════════════════════════════════════════ */}
      {!isInCombat && preparedSpells.filter(s => s.isHealing || s.isBuff).length > 0 && (
        <div className="absolute right-8 top-1/2 -translate-y-1/2 z-40 pointer-events-auto">
          <OrnateFrame className="w-56">
            <div className="p-3">
              <div className="text-center mb-2">
                <span className="text-amber-300 font-serif text-sm font-semibold">Beneficial Spells</span>
              </div>
              <div className="space-y-1">
                {preparedSpells.filter(s => s.isHealing || s.isBuff).map((spell, idx) => (
                  <button
                    key={idx}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-stone-800/50 hover:bg-stone-700/50 border border-stone-600/30 hover:border-amber-600/50 transition-colors text-left"
                    onClick={() => onCastSpell?.(spell.name)}
                    data-testid={`btn-cast-${spell.name.toLowerCase().replace(/\s+/g, '-')}`}
                  >
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center ${
                      spell.isHealing ? 'bg-pink-900/50 border border-pink-500/30' : 'bg-blue-900/50 border border-blue-500/30'
                    }`}>
                      {spell.isHealing ? (
                        <Heart className="w-3 h-3 text-pink-300" />
                      ) : (
                        <Sparkles className="w-3 h-3 text-blue-300" />
                      )}
                    </div>
                    <div className="flex-1">
                      <div className="text-xs text-amber-200">{spell.name}</div>
                      <div className="text-[10px] text-gray-500">Level {spell.level}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </OrnateFrame>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════
          INITIATIVE LADDER - Slides in from left during combat
      ════════════════════════════════════════════════════════════════════ */}
      <div className={`absolute left-0 top-24 z-40 transition-all duration-700 ease-out ${
        isInCombat ? 'translate-x-0 opacity-100' : '-translate-x-full opacity-0'
      }`}>
        {combatState && (
          <OrnateFrame className="ml-4 w-24">
            <div className="py-3">
              <div className="text-center mb-3 px-2">
                <div className="text-red-400 font-bold text-xs font-mono tracking-wider">INITIATIVE</div>
                <div className="mt-1 flex items-center justify-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse shadow-lg shadow-red-500/50" />
                  <span className="text-amber-300 font-bold font-mono">R{combatState.roundNumber}</span>
                </div>
              </div>
              
              <div className="px-2 space-y-2 max-h-[350px] overflow-y-auto">
                {combatState.turnOrder.map((turn, idx) => {
                  const isCurrentTurn = idx === combatState.currentTurnIndex;
                  const enemy = combatState.enemies.find(e => e.id === turn.id);
                  const isPlayer = turn.type === 'player';
                  const isCompanion = turn.type === 'companion';
                  const name = isPlayer ? character.name : enemy?.name || 'Unknown';
                  const initials = name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
                  const isDead = !isPlayer && enemy && enemy.currentHp <= 0;

                  return (
                    <div
                      key={turn.id}
                      className={`relative flex flex-col items-center p-2 rounded-lg transition-all duration-300 ${
                        isCurrentTurn
                          ? 'bg-gradient-to-r from-amber-800/80 to-amber-900/60 border-2 border-amber-400 shadow-lg scale-105'
                          : isDead
                          ? 'opacity-30'
                          : 'bg-stone-800/50 border border-stone-700/50'
                      }`}
                    >
                      <div className={`w-12 h-12 rounded-full flex items-center justify-center border-2 ${
                        isPlayer ? 'bg-gradient-to-br from-green-700 to-green-900 border-green-400' :
                        isCompanion ? 'bg-gradient-to-br from-blue-700 to-blue-900 border-blue-400' :
                        'bg-gradient-to-br from-red-700 to-red-900 border-red-400'
                      } shadow-lg`}>
                        {isDead ? (
                          <Skull className="w-5 h-5 text-red-300" />
                        ) : (
                          <span className="text-white font-bold text-sm">{initials}</span>
                        )}
                      </div>
                      
                      <div className="mt-1 px-2 py-0.5 bg-black/60 rounded text-center">
                        <span className="text-[10px] text-gray-400 font-mono">{turn.initiative}</span>
                      </div>
                      
                      {isCurrentTurn && (
                        <div className="absolute -right-1 top-1/2 -translate-y-1/2">
                          <ChevronRight className="w-4 h-4 text-amber-400 animate-pulse" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </OrnateFrame>
        )}
      </div>

      {/* ════════════════════════════════════════════════════════════════════
          BOTTOM HUD - Party portraits, action bar, quick buttons
      ════════════════════════════════════════════════════════════════════ */}
      <div className="absolute bottom-0 left-0 right-0 z-40 pointer-events-none">
        {isInCombat && isPlayerTurn && (
          <div className="flex justify-center mb-4 pointer-events-auto">
            <button
              className="group relative px-12 py-4 transition-all duration-200 hover:scale-105 active:scale-95"
              onClick={onEndTurn}
              data-testid="btn-end-turn"
            >
              <div className="absolute inset-0 bg-gradient-to-b from-red-600 via-red-700 to-red-900 rounded-xl border-4 border-red-400 shadow-2xl" />
              <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI0MCIgaGVpZ2h0PSI0MCI+CjxwYXR0ZXJuIGlkPSJwIiB3aWR0aD0iNDAiIGhlaWdodD0iNDAiIHBhdHRlcm5Vbml0cz0idXNlclNwYWNlT25Vc2UiPgo8cGF0aCBkPSJNMjAgMCBMNDAgMjAgTDIwIDQwIEwwIDIwIFoiIGZpbGw9Im5vbmUiIHN0cm9rZT0icmdiYSgyNTUsMjU1LDI1NSwwLjA1KSIgc3Ryb2tlLXdpZHRoPSIxIi8+CjwvcGF0dGVybj4KPHJlY3Qgd2lkdGg9IjEwMCUiIGhlaWdodD0iMTAwJSIgZmlsbD0idXJsKCNwKSIvPgo8L3N2Zz4=')] opacity-50 rounded-xl" />
              <div className="absolute inset-[3px] rounded-lg border border-red-300/30" />
              <div className="absolute -inset-2 bg-red-500/30 rounded-2xl blur-xl animate-pulse" />
              
              <div className="relative flex items-center gap-3">
                <SkipForward className="w-7 h-7 text-white drop-shadow-lg" />
                <span className="text-white font-bold text-xl tracking-wide drop-shadow-lg">END TURN</span>
              </div>
            </button>
          </div>
        )}
        
        <OrnateFrame className="mx-4 mb-4">
          <div className="flex items-center justify-between py-4 px-6 pointer-events-auto">
            <div className="flex items-center gap-4">
              <PortraitFrame
                name={character.name}
                portraitUrl={character.portraitUrl}
                currentHp={combatState?.playerCurrentHp ?? character.currentHp}
                maxHp={combatState?.playerMaxHp ?? character.maxHp}
                isPlayer
                isSelected
                conditions={conditions}
                hasInspiration={hasInspiration}
                onClick={() => onSelectPartyMember?.(character.id)}
                classIcon={Sword}
              />
              
              {companions.map(comp => (
                <PortraitFrame
                  key={comp.id}
                  name={comp.name}
                  currentHp={comp.currentHp}
                  maxHp={comp.maxHp}
                  onClick={() => onSelectPartyMember?.(comp.id)}
                />
              ))}
            </div>

            <div className="flex items-center gap-3">
              {isInCombat ? (
                <>
                  <RuneActionButton icon={Sword} label="Attack" variant="attack" size="large"
                    onClick={() => selectedEnemy && onAttackEnemy?.(selectedEnemy)}
                    disabled={combatState?.playerActionUsed || !selectedEnemy || !isPlayerTurn}
                    hotkey="A" />
                  <RuneActionButton icon={Wand2} label="Cast Spell" variant="spell" size="large"
                    onClick={() => {
                      const combatSpell = preparedSpells.find(s => !s.isHealing && !s.isBuff);
                      if (combatSpell) onCastSpell?.(combatSpell.name);
                    }}
                    disabled={combatState?.playerActionUsed || !isPlayerTurn || preparedSpells.filter(s => !s.isHealing && !s.isBuff).length === 0}
                    hotkey="S" />
                  <RuneActionButton icon={Zap} label="Bonus Action" variant="bonus"
                    onClick={() => {
                      const bonusSpell = preparedSpells.find(s => s.isHealing);
                      if (bonusSpell) onCastSpell?.(bonusSpell.name);
                    }}
                    disabled={combatState?.playerBonusUsed || !isPlayerTurn}
                    hotkey="B" />
                  <RuneActionButton icon={Package} label="Use Item" variant="utility"
                    onClick={onOpenInventory}
                    hotkey="I" />
                  <RuneActionButton icon={HandMetal} label="Dash/Dodge" variant="default"
                    disabled={combatState?.playerActionUsed || !isPlayerTurn}
                    hotkey="D" />
                  <RuneActionButton icon={Shield} label="Reaction" variant="reaction"
                    disabled
                    hotkey="R" />
                  <RuneActionButton icon={Footprints} label="Movement" variant="movement"
                    progress={movementPct}
                    hotkey="M" />
                </>
              ) : (
                <>
                  <RuneActionButton icon={Crosshair} label="Interact" variant="default" size="large" hotkey="F" />
                  <RuneActionButton icon={Package} label="Inventory" variant="utility"
                    onClick={onOpenInventory}
                    hotkey="I" />
                  <RuneActionButton icon={Footprints} label="Movement" variant="movement"
                    progress={movementPct} />
                </>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex gap-2">
                <QuickActionButton icon={Coffee} label="Short Rest" onClick={() => onRest('short')} />
                <QuickActionButton icon={Bed} label="Long Rest" onClick={() => onRest('long')} />
              </div>
              <div className="flex gap-2">
                <QuickActionButton icon={Backpack} label="Inventory" onClick={onOpenInventory} variant="highlight" />
                <QuickActionButton icon={Scroll} label="Quest Log" onClick={onOpenQuestLog} />
              </div>
              <QuickActionButton icon={BookOpen} label="Character Sheet" onClick={onOpenCharacterSheet} />
            </div>
          </div>
        </OrnateFrame>
      </div>

    </>
  );
}

export default GameHUD;
