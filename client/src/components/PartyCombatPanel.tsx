import { useState, useCallback } from 'react';
import {
  Crown,
  Shield,
  Heart,
  Skull,
  Swords,
  ChevronRight,
  Target,
  Sparkles,
  Zap,
  Flame,
  Droplet,
  AlertCircle,
  Eye,
  Footprints
} from 'lucide-react';
import type { ExplorationCharacter, ExplorationCompanion, CombatEnemy, InlineCombatState } from './SoloExploration';
import type { Character } from '@shared/schema';
import { calculateAC, calculateMaxHP } from '@shared/combatStats';

interface Condition {
  id: string;
  name: string;
  icon: 'poison' | 'fire' | 'prone' | 'stunned' | 'frightened' | 'restrained' | 'blinded' | 'charmed';
  duration?: number;
}

interface PartyCombatPanelProps {
  character: ExplorationCharacter;
  companions: ExplorationCompanion[];
  combatState?: InlineCombatState | null;
  selectedTargetId?: string | null;
  conditions?: Condition[];
  hasInspiration?: boolean;
  onSelectTarget?: (id: string, type: 'player' | 'companion' | 'enemy') => void;
  fullCharacter?: Character | null;
}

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

function getHpColor(pct: number): string {
  if (pct > 0.6) return '#22c55e';
  if (pct > 0.3) return '#eab308';
  return '#ef4444';
}

function getHpGradient(pct: number): { from: string; to: string } {
  if (pct > 0.6) return { from: '#22c55e', to: '#15803d' };
  if (pct > 0.3) return { from: '#eab308', to: '#a16207' };
  return { from: '#ef4444', to: '#b91c1c' };
}

function VitalityOrb({ 
  currentHp, 
  maxHp, 
  size = 'normal',
  showNumbers = true 
}: { 
  currentHp: number; 
  maxHp: number; 
  size?: 'normal' | 'small';
  showNumbers?: boolean;
}) {
  const pct = maxHp > 0 ? Math.max(0, Math.min(1, currentHp / maxHp)) : 0;
  const colors = getHpGradient(pct);
  const orbSize = size === 'small' ? 32 : 44;
  const strokeWidth = size === 'small' ? 3 : 4;
  const radius = (orbSize / 2) - strokeWidth;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - pct);
  
  return (
    <div className="relative" style={{ width: orbSize, height: orbSize }}>
      <svg 
        className="absolute inset-0 -rotate-90" 
        viewBox={`0 0 ${orbSize} ${orbSize}`}
      >
        <defs>
          <linearGradient id={`hp-orb-${currentHp}-${maxHp}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={colors.from} />
            <stop offset="100%" stopColor={colors.to} />
          </linearGradient>
          <filter id="hp-glow">
            <feGaussianBlur stdDeviation="1.5" result="coloredBlur"/>
            <feMerge>
              <feMergeNode in="coloredBlur"/>
              <feMergeNode in="SourceGraphic"/>
            </feMerge>
          </filter>
        </defs>
        
        <circle
          cx={orbSize / 2}
          cy={orbSize / 2}
          r={radius}
          fill="none"
          stroke="rgba(0,0,0,0.6)"
          strokeWidth={strokeWidth + 1}
        />
        
        <circle
          cx={orbSize / 2}
          cy={orbSize / 2}
          r={radius}
          fill="none"
          stroke={`url(#hp-orb-${currentHp}-${maxHp})`}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          filter="url(#hp-glow)"
          className="transition-all duration-500 ease-out"
        />
      </svg>
      
      <div className="absolute inset-0 flex items-center justify-center">
        <div 
          className="rounded-full flex items-center justify-center"
          style={{
            width: orbSize - strokeWidth * 4,
            height: orbSize - strokeWidth * 4,
            background: `radial-gradient(circle at 30% 30%, ${colors.from}40, ${colors.to}20)`
          }}
        >
          {showNumbers && (
            <Heart 
              className="drop-shadow-lg" 
              style={{ 
                width: size === 'small' ? 12 : 16, 
                height: size === 'small' ? 12 : 16,
                color: colors.from
              }} 
            />
          )}
        </div>
      </div>
    </div>
  );
}

function ACBadge({ ac, size = 'normal' }: { ac: number; size?: 'normal' | 'small' }) {
  const badgeSize = size === 'small' ? 28 : 36;
  
  return (
    <div 
      className="relative flex items-center justify-center"
      style={{ width: badgeSize, height: badgeSize }}
    >
      <svg viewBox="0 0 36 36" className="absolute inset-0 w-full h-full">
        <defs>
          <linearGradient id="ac-shield" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#3b82f6" />
            <stop offset="50%" stopColor="#1d4ed8" />
            <stop offset="100%" stopColor="#1e3a8a" />
          </linearGradient>
          <filter id="ac-glow">
            <feGaussianBlur stdDeviation="1" result="blur"/>
            <feMerge>
              <feMergeNode in="blur"/>
              <feMergeNode in="SourceGraphic"/>
            </feMerge>
          </filter>
        </defs>
        
        <path
          d="M18 2 L32 8 L32 18 C32 26 24 32 18 34 C12 32 4 26 4 18 L4 8 L18 2"
          fill="url(#ac-shield)"
          stroke="#60a5fa"
          strokeWidth="1.5"
          filter="url(#ac-glow)"
        />
        
        <path
          d="M18 4 L30 9 L30 18 C30 25 23 30 18 32"
          fill="none"
          stroke="rgba(255,255,255,0.2)"
          strokeWidth="1"
        />
      </svg>
      
      <span 
        className="relative z-10 font-bold text-blue-100 drop-shadow-lg"
        style={{ fontSize: size === 'small' ? 10 : 12 }}
      >
        {ac}
      </span>
    </div>
  );
}

function EntityCard({
  id,
  name,
  portraitUrl,
  currentHp,
  maxHp,
  ac,
  isPlayer,
  isEnemy,
  isSelected,
  isCurrentTurn,
  isDead,
  initiative,
  conditions = [],
  hasInspiration,
  isBoss,
  onClick
}: {
  id: string;
  name: string;
  portraitUrl?: string;
  currentHp: number;
  maxHp: number;
  ac: number;
  isPlayer?: boolean;
  isEnemy?: boolean;
  isSelected?: boolean;
  isCurrentTurn?: boolean;
  isDead?: boolean;
  initiative?: number;
  conditions?: Condition[];
  hasInspiration?: boolean;
  isBoss?: boolean;
  onClick?: () => void;
}) {
  const pct = maxHp > 0 ? Math.max(0, Math.min(1, currentHp / maxHp)) : 0;
  const initials = name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
  const hpColor = getHpColor(pct);
  
  const borderColor = isPlayer 
    ? 'border-amber-500/60' 
    : isEnemy 
    ? 'border-red-500/40' 
    : 'border-blue-500/40';
    
  const bgGradient = isPlayer
    ? 'from-amber-950/90 via-stone-900/95 to-stone-950/90'
    : isEnemy
    ? 'from-red-950/90 via-stone-900/95 to-stone-950/90'
    : 'from-blue-950/90 via-stone-900/95 to-stone-950/90';

  const selectedBorder = isPlayer
    ? 'border-amber-400'
    : isEnemy
    ? 'border-red-400'
    : 'border-blue-400';

  return (
    <button
      className={`
        group relative w-full text-left transition-all duration-300 
        ${isSelected ? 'scale-[1.02] z-10' : 'hover:scale-[1.01]'}
        ${isDead ? 'opacity-50 grayscale' : ''}
        ${!isDead ? 'cursor-pointer' : 'cursor-not-allowed'}
      `}
      onClick={!isDead ? onClick : undefined}
      disabled={isDead}
      data-testid={`entity-card-${id}`}
    >
      {isSelected && !isDead && (
        <div className={`absolute -inset-1 rounded-xl blur-md ${
          isEnemy ? 'bg-red-500/30' : 'bg-amber-500/30'
        } animate-pulse`} />
      )}
      
      {isCurrentTurn && (
        <div className="absolute -left-1.5 top-1/2 -translate-y-1/2 z-20">
          <div className="w-5 h-5 rounded-full bg-gradient-to-r from-amber-400 to-yellow-500 border border-amber-300 flex items-center justify-center shadow shadow-amber-500/50 animate-pulse">
            <ChevronRight className="w-3 h-3 text-amber-900" />
          </div>
        </div>
      )}
      
      <div className={`
        relative overflow-hidden rounded-xl border-2 transition-all duration-200
        ${isSelected ? selectedBorder : borderColor}
        bg-gradient-to-r ${bgGradient}
        shadow-lg hover:shadow-xl
      `}>
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI2MCIgaGVpZ2h0PSI2MCI+CjxwYXR0ZXJuIGlkPSJwIiB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHBhdHRlcm5Vbml0cz0idXNlclNwYWNlT25Vc2UiPgo8cGF0aCBkPSJNMzAgMCBMNjAgMzAgTDMwIDYwIEwwIDMwIFoiIGZpbGw9Im5vbmUiIHN0cm9rZT0icmdiYSgyNTUsMjU1LDI1NSwwLjAyKSIgc3Ryb2tlLXdpZHRoPSIxIi8+CjwvcGF0dGVybj4KPHJlY3Qgd2lkdGg9IjEwMCUiIGhlaWdodD0iMTAwJSIgZmlsbD0idXJsKCNwKSIvPgo8L3N2Zz4=')] opacity-50" />
        
        <div className="absolute top-0 left-4 right-4 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent" />
        
        <div className="relative flex items-center gap-2 p-2">
          <div className="relative flex-shrink-0">
            <div className={`
              w-10 h-10 rounded overflow-hidden border shadow
              ${isPlayer ? 'border-amber-600/60' : isEnemy ? 'border-red-600/60' : 'border-blue-600/60'}
              ${isDead ? 'grayscale' : ''}
            `}>
              {portraitUrl ? (
                <img src={portraitUrl} alt={name} className="w-full h-full object-cover" />
              ) : (
                <div className={`
                  w-full h-full flex items-center justify-center
                  ${isEnemy 
                    ? 'bg-gradient-to-br from-red-800 to-red-950' 
                    : 'bg-gradient-to-br from-amber-800 to-stone-900'
                  }
                `}>
                  <span className="text-xs font-bold text-white/90 font-serif">{initials}</span>
                </div>
              )}
              
              {isDead && (
                <div className="absolute inset-0 bg-black/70 flex items-center justify-center">
                  <Skull className="w-4 h-4 text-red-500 drop-shadow-lg" />
                </div>
              )}
            </div>
            
            {isPlayer && (
              <div className="absolute -top-0.5 -left-0.5 w-4 h-4 rounded-full bg-gradient-to-br from-amber-500 to-amber-700 border border-amber-400 flex items-center justify-center shadow">
                <Crown className="w-2.5 h-2.5 text-amber-100" />
              </div>
            )}
            
            {isBoss && (
              <div className="absolute -top-0.5 -left-0.5 w-4 h-4 rounded-full bg-gradient-to-br from-purple-500 to-purple-700 border border-purple-400 flex items-center justify-center shadow">
                <Skull className="w-2.5 h-2.5 text-purple-100" />
              </div>
            )}
            
            {hasInspiration && !isDead && (
              <div className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-gradient-to-br from-yellow-400 to-amber-500 border border-yellow-300 flex items-center justify-center shadow animate-pulse">
                <Sparkles className="w-2.5 h-2.5 text-yellow-900" />
              </div>
            )}
          </div>
          
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1 mb-0.5">
              <span className={`
                font-semibold text-[11px] truncate font-serif
                ${isPlayer ? 'text-amber-200' : isEnemy ? 'text-red-200' : 'text-blue-200'}
              `}>
                {name}
              </span>
              {initiative !== undefined && (
                <span className="text-[8px] px-1 py-0.5 rounded bg-black/40 text-gray-400 font-mono">
                  {initiative}
                </span>
              )}
            </div>
            
            <div className="h-2 bg-black/40 rounded-full overflow-hidden border border-white/5 mb-1">
              <div 
                className="h-full rounded-full transition-all duration-500 ease-out relative"
                style={{ 
                  width: `${pct * 100}%`,
                  background: `linear-gradient(90deg, ${hpColor}, ${hpColor}cc)`
                }}
              >
                <div className="absolute inset-0 bg-gradient-to-b from-white/20 to-transparent" />
              </div>
            </div>
            
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1">
                <Heart className="w-3 h-3" style={{ color: hpColor }} />
                <span className={`text-[11px] font-mono font-bold ${
                  pct > 0.3 ? 'text-gray-300' : 'text-red-400'
                }`}>
                  {currentHp}/{maxHp}
                </span>
              </div>
              
              <div className="flex items-center gap-1">
                <Shield className="w-3 h-3 text-blue-400" />
                <span className="text-[11px] font-mono font-bold text-blue-300">{ac}</span>
              </div>
            </div>
          </div>
        </div>
        
        {conditions.length > 0 && (
          <div className="px-2 pb-1.5 flex gap-0.5 flex-wrap">
            {conditions.slice(0, 3).map(c => {
              const Icon = CONDITION_ICONS[c.icon] || AlertCircle;
              return (
                <div
                  key={c.id}
                  className="flex items-center gap-0.5 px-1 py-0.5 rounded bg-red-900/40 border border-red-700/40"
                  title={`${c.name}${c.duration ? ` (${c.duration} rounds)` : ''}`}
                >
                  <Icon className="w-2.5 h-2.5 text-red-300" />
                </div>
              );
            })}
          </div>
        )}
        
        {!isDead && (
          <div className="absolute right-2 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity">
            <div className={`
              w-6 h-6 rounded-full flex items-center justify-center
              ${isEnemy ? 'bg-red-600/80' : 'bg-amber-600/80'}
            `}>
              <Target className="w-3.5 h-3.5 text-white" />
            </div>
          </div>
        )}
      </div>
    </button>
  );
}

export function PartyCombatPanel({
  character,
  companions,
  combatState,
  selectedTargetId,
  conditions = [],
  hasInspiration = false,
  onSelectTarget,
  fullCharacter
}: PartyCombatPanelProps) {
  const isInCombat = !!combatState;
  const liveEnemies = combatState?.enemies.filter(e => e.currentHp > 0) || [];
  const deadEnemies = combatState?.enemies.filter(e => e.currentHp <= 0) || [];
  
  const currentTurnId = combatState?.turnOrder[combatState.currentTurnIndex]?.id;
  
  const playerMaxHp = fullCharacter 
    ? calculateMaxHP(fullCharacter)
    : character.maxHp;
  const playerCurrentHp = combatState?.playerCurrentHp ?? character.currentHp;
  const playerAC = fullCharacter 
    ? calculateAC(fullCharacter)
    : character.ac;
  
  return (
    <div className="absolute left-0 top-14 bottom-32 z-40 w-56 pointer-events-none">
      <div className="h-full ml-2 pointer-events-auto overflow-hidden flex flex-col">
        <div className="relative flex-1 overflow-hidden rounded-lg">
          <div className="absolute inset-0 bg-gradient-to-b from-stone-900/95 via-stone-950/98 to-black/95 backdrop-blur-sm" />
          
          <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI2MCIgaGVpZ2h0PSI2MCI+CjxwYXR0ZXJuIGlkPSJwIiB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHBhdHRlcm5Vbml0cz0idXNlclNwYWNlT25Vc2UiPgo8cGF0aCBkPSJNMzAgMCBMNjAgMzAgTDMwIDYwIEwwIDMwIFoiIGZpbGw9Im5vbmUiIHN0cm9rZT0icmdiYSgyNTUsMjU1LDI1NSwwLjAxKSIgc3Ryb2tlLXdpZHRoPSIxIi8+CjwvcGF0dGVybj4KPHJlY3Qgd2lkdGg9IjEwMCUiIGhlaWdodD0iMTAwJSIgZmlsbD0idXJsKCNwKSIvPgo8L3N2Zz4=')] opacity-50" />
          
          <div className="absolute inset-0 border-2 border-amber-800/30 rounded-xl" />
          <div className="absolute inset-[3px] border border-amber-900/20 rounded-lg" />
          
          <div className="absolute top-0 left-6 right-6 h-px bg-gradient-to-r from-transparent via-amber-500/40 to-transparent" />
          <div className="absolute bottom-0 left-6 right-6 h-px bg-gradient-to-r from-transparent via-amber-800/30 to-transparent" />
          
          <div className="absolute top-0 left-0 w-8 h-8">
            <svg viewBox="0 0 32 32" className="w-full h-full text-amber-700/50">
              <path d="M0 0 L32 0 L32 4 L4 4 L4 32 L0 32 Z" fill="currentColor" />
            </svg>
          </div>
          <div className="absolute top-0 right-0 w-8 h-8">
            <svg viewBox="0 0 32 32" className="w-full h-full text-amber-700/50">
              <path d="M32 0 L0 0 L0 4 L28 4 L28 32 L32 32 Z" fill="currentColor" />
            </svg>
          </div>
          <div className="absolute bottom-0 left-0 w-8 h-8">
            <svg viewBox="0 0 32 32" className="w-full h-full text-amber-700/50">
              <path d="M0 32 L32 32 L32 28 L4 28 L4 0 L0 0 Z" fill="currentColor" />
            </svg>
          </div>
          <div className="absolute bottom-0 right-0 w-8 h-8">
            <svg viewBox="0 0 32 32" className="w-full h-full text-amber-700/50">
              <path d="M32 32 L0 32 L0 28 L28 28 L28 0 L32 0 Z" fill="currentColor" />
            </svg>
          </div>
          
          <div className="relative h-full overflow-y-auto scrollbar-thin scrollbar-thumb-amber-800/50 scrollbar-track-transparent p-2 space-y-2">
            <div>
              <div className="flex items-center gap-1.5 mb-2">
                <div className="w-4 h-4 rounded-full bg-gradient-to-br from-amber-600 to-amber-800 border border-amber-500/50 flex items-center justify-center">
                  <Crown className="w-2.5 h-2.5 text-amber-200" />
                </div>
                <span className="text-amber-300 font-serif font-semibold text-[10px] tracking-wide">PARTY</span>
                <div className="flex-1 h-px bg-gradient-to-r from-amber-700/50 to-transparent" />
              </div>
              
              <div className="space-y-2">
                <EntityCard
                  id={character.id}
                  name={character.name}
                  portraitUrl={character.portraitUrl}
                  currentHp={playerCurrentHp}
                  maxHp={playerMaxHp}
                  ac={playerAC}
                  isPlayer
                  isSelected={selectedTargetId === character.id}
                  isCurrentTurn={currentTurnId === character.id}
                  isDead={playerCurrentHp <= 0}
                  conditions={conditions}
                  hasInspiration={hasInspiration}
                  initiative={combatState?.turnOrder.find(t => t.id === character.id)?.initiative}
                  onClick={() => onSelectTarget?.(character.id, 'player')}
                />
                
                {companions.map(comp => (
                  <EntityCard
                    key={comp.id}
                    id={comp.id}
                    name={comp.name}
                    currentHp={comp.currentHp}
                    maxHp={comp.maxHp}
                    ac={comp.ac}
                    isSelected={selectedTargetId === comp.id}
                    isCurrentTurn={currentTurnId === comp.id}
                    isDead={comp.currentHp <= 0}
                    initiative={combatState?.turnOrder.find(t => t.id === comp.id)?.initiative}
                    onClick={() => onSelectTarget?.(comp.id, 'companion')}
                  />
                ))}
              </div>
            </div>
            
            {isInCombat && (liveEnemies.length > 0 || deadEnemies.length > 0) && (
              <div>
                <div className="flex items-center gap-1.5 mb-2 mt-2">
                  <div className="w-4 h-4 rounded-full bg-gradient-to-br from-red-600 to-red-800 border border-red-500/50 flex items-center justify-center">
                    <Swords className="w-2.5 h-2.5 text-red-200" />
                  </div>
                  <span className="text-red-300 font-serif font-semibold text-[10px] tracking-wide">ENEMIES</span>
                  <div className="flex-1 h-px bg-gradient-to-r from-red-700/50 to-transparent" />
                  {combatState && (
                    <span className="text-[8px] px-1.5 py-0.5 rounded bg-red-900/50 border border-red-700/30 text-red-300 font-mono">
                      R{combatState.roundNumber}
                    </span>
                  )}
                </div>
                
                <div className="space-y-2">
                  {liveEnemies.map(enemy => (
                    <EntityCard
                      key={enemy.id}
                      id={enemy.id}
                      name={enemy.name}
                      portraitUrl={enemy.portraitUrl}
                      currentHp={enemy.currentHp}
                      maxHp={enemy.maxHp}
                      ac={enemy.ac}
                      isEnemy
                      isSelected={selectedTargetId === enemy.id}
                      isCurrentTurn={currentTurnId === enemy.id}
                      isDead={enemy.currentHp <= 0}
                      isBoss={enemy.isBoss}
                      initiative={enemy.initiative}
                      onClick={() => onSelectTarget?.(enemy.id, 'enemy')}
                    />
                  ))}
                  
                  {deadEnemies.map(enemy => (
                    <EntityCard
                      key={enemy.id}
                      id={enemy.id}
                      name={enemy.name}
                      portraitUrl={enemy.portraitUrl}
                      currentHp={0}
                      maxHp={enemy.maxHp}
                      ac={enemy.ac}
                      isEnemy
                      isDead
                      isBoss={enemy.isBoss}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default PartyCombatPanel;
