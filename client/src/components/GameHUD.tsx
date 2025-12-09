import { useState, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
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
  Dices,
  Flame,
  Droplet,
  AlertCircle,
  Skull,
  Footprints,
  Zap,
  Eye,
  Target
} from 'lucide-react';
import type { ExplorationCharacter, ExplorationCompanion, CombatEnemy, InlineCombatState } from './SoloExploration';

interface Condition {
  id: string;
  name: string;
  icon: 'poison' | 'fire' | 'prone' | 'stunned' | 'frightened' | 'restrained' | 'blinded' | 'charmed';
  duration?: number;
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
  hasInspiration?: boolean;
  concentrationSpell?: { name: string; duration: number } | null;
  onRest: (type: 'short' | 'long') => void;
  onOpenInventory: () => void;
  onOpenQuestLog: () => void;
  onOpenCharacterSheet: () => void;
  onOpenDiceRoller?: () => void;
  onAttackEnemy?: (enemy: CombatEnemy) => void;
  onEndTurn?: () => void;
  onSelectPartyMember?: (id: string) => void;
  onEndConcentration?: () => void;
}

const WEATHER_ICONS = {
  clear: Sun,
  cloudy: Cloud,
  rain: CloudRain,
  storm: CloudLightning,
  snow: Snowflake
};

const CONDITION_ICONS = {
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

function getHpColor(current: number, max: number): string {
  const pct = current / max;
  if (pct > 0.5) return 'stroke-green-500';
  if (pct > 0.25) return 'stroke-yellow-500';
  return 'stroke-red-500';
}

function HpRing({ current, max, size = 64 }: { current: number; max: number; size?: number }) {
  const radius = (size - 8) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = Math.max(0, Math.min(1, current / max));
  const offset = circumference * (1 - pct);
  
  return (
    <svg width={size} height={size} className="absolute inset-0">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="rgba(0,0,0,0.5)"
        strokeWidth={4}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        className={`${getHpColor(current, max)} transition-all duration-300`}
        strokeWidth={4}
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
    </svg>
  );
}

function PartyPortrait({
  name,
  currentHp,
  maxHp,
  isPlayer,
  isSelected,
  conditions = [],
  hasInspiration,
  onClick
}: {
  name: string;
  currentHp: number;
  maxHp: number;
  isPlayer?: boolean;
  isSelected?: boolean;
  conditions?: Condition[];
  hasInspiration?: boolean;
  onClick?: () => void;
}) {
  const initials = name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
  const isDead = currentHp <= 0;
  
  return (
    <div
      className={`relative cursor-pointer transition-transform hover:scale-105 ${isSelected ? 'ring-2 ring-amber-400' : ''}`}
      onClick={onClick}
      data-testid={`portrait-${name.toLowerCase().replace(/\s+/g, '-')}`}
    >
      <div className={`relative w-16 h-16 rounded-full ${isPlayer ? 'bg-gradient-to-br from-amber-700 to-amber-900' : 'bg-gradient-to-br from-blue-700 to-blue-900'} flex items-center justify-center border-2 ${isDead ? 'border-gray-600 opacity-60' : 'border-amber-500/50'}`}>
        <HpRing current={currentHp} max={maxHp} size={64} />
        <span className="text-white font-bold text-lg z-10">{initials}</span>
        <span className="absolute text-xs text-white font-bold z-20">{currentHp}</span>
      </div>
      
      {isDead && (
        <div className="absolute inset-0 flex items-center justify-center">
          <Skull className="w-8 h-8 text-red-500" />
        </div>
      )}
      
      {hasInspiration && !isDead && (
        <div className="absolute -top-1 -right-1 w-5 h-5 bg-amber-500 rounded-full flex items-center justify-center animate-pulse">
          <Sparkles className="w-3 h-3 text-white" />
        </div>
      )}
      
      {conditions.length > 0 && (
        <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 flex gap-0.5">
          {conditions.slice(0, 3).map(c => {
            const Icon = CONDITION_ICONS[c.icon];
            return (
              <div key={c.id} className="w-4 h-4 rounded-full bg-black/80 flex items-center justify-center">
                <Icon className="w-3 h-3 text-red-400" />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ActionSlot({
  icon: Icon,
  label,
  onClick,
  disabled,
  cooldown,
  usesRemaining,
  isReaction,
  isMovement,
  movementValue
}: {
  icon: React.ElementType;
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  cooldown?: number;
  usesRemaining?: number;
  isReaction?: boolean;
  isMovement?: boolean;
  movementValue?: number;
}) {
  return (
    <button
      className={`relative w-14 h-14 rounded-lg transition-all ${
        disabled
          ? 'bg-gray-800/80 opacity-50 cursor-not-allowed'
          : isReaction
          ? 'bg-purple-900/80 hover:bg-purple-800 border border-purple-500/50'
          : 'bg-gradient-to-b from-amber-800/90 to-amber-900/90 hover:from-amber-700 hover:to-amber-800 border border-amber-500/50 hover:border-amber-400'
      } flex flex-col items-center justify-center shadow-lg`}
      onClick={onClick}
      disabled={disabled}
      title={label}
      data-testid={`action-${label.toLowerCase().replace(/\s+/g, '-')}`}
    >
      <Icon className={`w-6 h-6 ${disabled ? 'text-gray-500' : 'text-amber-100'}`} />
      
      {isMovement && movementValue !== undefined && (
        <svg className="absolute inset-0" viewBox="0 0 56 56">
          <circle
            cx="28"
            cy="28"
            r="24"
            fill="none"
            stroke="rgba(59, 130, 246, 0.3)"
            strokeWidth={3}
          />
          <circle
            cx="28"
            cy="28"
            r="24"
            fill="none"
            stroke="rgb(59, 130, 246)"
            strokeWidth={3}
            strokeDasharray={`${movementValue * 1.5} 150`}
            strokeLinecap="round"
            transform="rotate(-90 28 28)"
          />
        </svg>
      )}
      
      {usesRemaining !== undefined && (
        <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-amber-600 text-xs text-white flex items-center justify-center font-bold">
          {usesRemaining}
        </span>
      )}
      
      {cooldown !== undefined && cooldown > 0 && (
        <div className="absolute inset-0 bg-black/60 rounded-lg flex items-center justify-center">
          <span className="text-white font-bold">{cooldown}</span>
        </div>
      )}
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
  hasInspiration = false,
  concentrationSpell,
  onRest,
  onOpenInventory,
  onOpenQuestLog,
  onOpenCharacterSheet,
  onOpenDiceRoller,
  onAttackEnemy,
  onEndTurn,
  onSelectPartyMember,
  onEndConcentration
}: GameHUDProps) {
  const WeatherIcon = WEATHER_ICONS[weatherType];
  const isPlayerTurn = combatState && combatState.turnOrder[combatState.currentTurnIndex]?.type === 'player';
  
  return (
    <>
      {/* Top Bar */}
      <div className="absolute top-0 left-0 right-0 h-10 bg-gradient-to-b from-black/80 to-transparent pointer-events-none z-40">
        <div className="flex items-center justify-between h-full px-4 pointer-events-auto">
          <div className="text-amber-300 font-serif text-sm tracking-wide">
            {partyName}
          </div>
          
          <div className="flex items-center gap-4 text-sm">
            <span className="text-gray-300">
              {formatTime(inGameTime.hour, inGameTime.minute)}
            </span>
            <span className="text-amber-200/80">
              {inGameDate}
            </span>
          </div>
          
          <div className="flex items-center gap-3 text-gray-300">
            <div className="flex items-center gap-1" title={`Moon: ${moonPhase}`}>
              <Moon className={`w-4 h-4 ${moonPhase === 'full' ? 'text-yellow-300' : 'text-gray-400'}`} />
            </div>
            <div className="flex items-center gap-1" title={weatherType}>
              <WeatherIcon className="w-4 h-4" />
            </div>
            <div className="flex items-center gap-1" title={`Light: ${lightLevel}`}>
              {lightLevel === 'bright' && <Sun className="w-4 h-4 text-yellow-400" />}
              {lightLevel === 'dim' && <Sun className="w-4 h-4 text-orange-400 opacity-60" />}
              {lightLevel === 'darkness' && <Moon className="w-4 h-4 text-gray-500" />}
            </div>
          </div>
        </div>
      </div>
      
      {/* Concentration Orb - Top Right */}
      {concentrationSpell && (
        <div
          className="absolute top-14 right-4 z-50 cursor-pointer"
          onClick={onEndConcentration}
          title="Click to end concentration"
          data-testid="concentration-orb"
        >
          <div className="relative w-12 h-12">
            <svg className="w-full h-full" viewBox="0 0 48 48">
              <circle cx="24" cy="24" r="20" fill="rgba(139, 92, 246, 0.3)" />
              <circle
                cx="24"
                cy="24"
                r="18"
                fill="none"
                stroke="rgb(139, 92, 246)"
                strokeWidth={3}
                strokeDasharray="113"
                strokeDashoffset={113 * (1 - (concentrationSpell.duration / 600))}
                strokeLinecap="round"
                transform="rotate(-90 24 24)"
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-purple-300" />
            </div>
          </div>
          <div className="text-xs text-purple-300 text-center mt-1 max-w-[60px] truncate">
            {concentrationSpell.name}
          </div>
        </div>
      )}
      
      {/* Bottom Action Bar */}
      <div className="absolute bottom-0 left-0 right-0 h-24 bg-gradient-to-t from-black/90 via-black/70 to-transparent z-40">
        <div className="flex items-end justify-between h-full px-4 pb-3">
          
          {/* Left Zone - Party Strip */}
          <div className="flex items-center gap-2">
            <PartyPortrait
              name={character.name}
              currentHp={combatState?.playerCurrentHp ?? character.currentHp}
              maxHp={combatState?.playerMaxHp ?? character.maxHp}
              isPlayer
              isSelected
              conditions={conditions}
              hasInspiration={hasInspiration}
              onClick={() => onSelectPartyMember?.(character.id)}
            />
            {companions.map(c => (
              <PartyPortrait
                key={c.id}
                name={c.name}
                currentHp={c.currentHp}
                maxHp={c.maxHp}
                onClick={() => onSelectPartyMember?.(c.id)}
              />
            ))}
          </div>
          
          {/* Center Zone - Action Bar */}
          <div className="flex items-center gap-2">
            {combatState ? (
              <>
                <ActionSlot
                  icon={Sword}
                  label="Attack"
                  onClick={() => selectedEnemy && onAttackEnemy?.(selectedEnemy)}
                  disabled={combatState.playerActionUsed || !selectedEnemy || !isPlayerTurn}
                />
                <ActionSlot
                  icon={Sparkles}
                  label="Cast Spell"
                  disabled={combatState.playerActionUsed || !isPlayerTurn}
                />
                <ActionSlot
                  icon={Zap}
                  label="Bonus Action"
                  disabled={combatState.playerBonusUsed || !isPlayerTurn}
                />
                <ActionSlot
                  icon={Backpack}
                  label="Use Item"
                  onClick={onOpenInventory}
                />
                <ActionSlot
                  icon={Footprints}
                  label="Dash/Dodge"
                  disabled={combatState.playerActionUsed || !isPlayerTurn}
                />
                <ActionSlot
                  icon={Shield}
                  label="Reaction"
                  isReaction
                  disabled
                />
                <ActionSlot
                  icon={Footprints}
                  label="Movement"
                  isMovement
                  movementValue={(movementPoints / maxMovementPoints) * 100}
                />
              </>
            ) : (
              <>
                <ActionSlot icon={Eye} label="Search" />
                <ActionSlot icon={Sword} label="Attack" disabled />
                <ActionSlot icon={Sparkles} label="Cast Spell" disabled />
                <ActionSlot icon={Backpack} label="Use Item" onClick={onOpenInventory} />
                <ActionSlot
                  icon={Footprints}
                  label="Movement"
                  isMovement
                  movementValue={(movementPoints / maxMovementPoints) * 100}
                />
              </>
            )}
          </div>
          
          {/* Right Zone - Quick Buttons */}
          <div className="flex flex-col gap-1.5">
            <div className="flex gap-1.5">
              <Button
                size="sm"
                variant="ghost"
                className="w-9 h-9 p-0 bg-gray-800/80 hover:bg-gray-700"
                onClick={() => onRest('short')}
                title="Short Rest"
                data-testid="btn-short-rest"
              >
                <Moon className="w-4 h-4 text-blue-300" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="w-9 h-9 p-0 bg-gray-800/80 hover:bg-gray-700"
                onClick={() => onRest('long')}
                title="Long Rest"
                data-testid="btn-long-rest"
              >
                <Sun className="w-4 h-4 text-amber-300" />
              </Button>
            </div>
            <div className="flex gap-1.5">
              <Button
                size="sm"
                variant="ghost"
                className="w-9 h-9 p-0 bg-gray-800/80 hover:bg-gray-700"
                onClick={onOpenInventory}
                title="Inventory"
                data-testid="btn-inventory"
              >
                <Backpack className="w-4 h-4 text-amber-200" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="w-9 h-9 p-0 bg-gray-800/80 hover:bg-gray-700"
                onClick={onOpenQuestLog}
                title="Quest Log"
                data-testid="btn-quest-log"
              >
                <Scroll className="w-4 h-4 text-amber-200" />
              </Button>
            </div>
            <Button
              size="sm"
              variant="ghost"
              className="w-full h-9 p-0 bg-gray-800/80 hover:bg-gray-700"
              onClick={onOpenCharacterSheet}
              title="Character Sheet"
              data-testid="btn-character-sheet"
            >
              <BookOpen className="w-4 h-4 text-amber-200" />
            </Button>
          </div>
        </div>
        
        {/* Combat End Turn Button - Center Bottom */}
        {combatState && isPlayerTurn && (
          <div className="absolute bottom-28 left-1/2 -translate-x-1/2">
            <Button
              size="lg"
              className="bg-red-700 hover:bg-red-600 text-white px-8 py-3 text-lg font-bold animate-pulse shadow-lg shadow-red-900/50"
              onClick={onEndTurn}
              data-testid="btn-end-turn"
            >
              <SkipForward className="w-5 h-5 mr-2" />
              End Turn
            </Button>
          </div>
        )}
      </div>
      
      {/* Dice Roller Button - Bottom Right */}
      <Button
        size="sm"
        variant="ghost"
        className="absolute bottom-28 right-4 w-12 h-12 rounded-full bg-amber-900/80 hover:bg-amber-800 border border-amber-600/50 z-50"
        onClick={onOpenDiceRoller}
        title="Dice Roller"
        data-testid="btn-dice-roller"
      >
        <Dices className="w-6 h-6 text-amber-200" />
      </Button>
      
      {/* Combat Initiative Ladder - Left Side */}
      {combatState && (
        <div className="absolute left-4 top-16 bottom-28 w-16 bg-black/70 rounded-lg border border-gray-700 z-40 overflow-hidden">
          <div className="text-xs text-center py-2 bg-red-900/80 text-red-200 font-bold border-b border-gray-700">
            R{combatState.roundNumber}
          </div>
          <ScrollArea className="h-full">
            <div className="p-2 space-y-2">
              {combatState.turnOrder.map((turn, idx) => {
                const isCurrentTurn = idx === combatState.currentTurnIndex;
                const enemy = combatState.enemies.find(e => e.id === turn.id);
                const isPlayer = turn.type === 'player';
                const name = isPlayer ? character.name : enemy?.name || 'Unknown';
                const initials = name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
                
                return (
                  <div
                    key={turn.id}
                    className={`relative w-12 h-12 rounded-full mx-auto flex items-center justify-center transition-all ${
                      isCurrentTurn
                        ? 'ring-2 ring-amber-400 ring-offset-2 ring-offset-black scale-110'
                        : ''
                    } ${
                      isPlayer
                        ? 'bg-green-800'
                        : turn.type === 'companion'
                        ? 'bg-blue-800'
                        : 'bg-red-800'
                    }`}
                    title={`${name} (${turn.initiative})`}
                  >
                    <span className="text-white font-bold text-xs">{initials}</span>
                    <span className="absolute -bottom-1 text-[10px] text-gray-400">
                      {turn.initiative}
                    </span>
                    {isCurrentTurn && (
                      <div className="absolute -right-1 -top-1 w-3 h-3 bg-amber-400 rounded-full animate-ping" />
                    )}
                  </div>
                );
              })}
            </div>
          </ScrollArea>
        </div>
      )}
    </>
  );
}

export default GameHUD;
