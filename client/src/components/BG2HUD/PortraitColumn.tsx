import { useState } from 'react';
import { Crown, Skull, Shield, Swords } from 'lucide-react';
import stoneTexture from '@assets/generated_images/medieval_stone_texture_tile.png';
import portraitFrame from '@assets/generated_images/portrait_frame_overlay.png';
import { calculateMaxHP, calculateAC } from '@shared/combatStats';
import { getConditionIcon } from '@shared/data/buffRegistry';
import type { Character } from '@shared/schema';
import type { ActiveCondition } from '@shared/rulesEngine/CombatStateMachine';

export interface PortraitEntity {
  id: string;
  name: string;
  currentHp: number;
  maxHp: number;
  ac: number;
  level?: number;
  class?: string;
  portraitUrl?: string;
  isPlayer?: boolean;
  isCompanion?: boolean;
  isEnemy?: boolean;
  conditions?: ActiveCondition[];
}

interface PortraitColumnProps {
  player: PortraitEntity;
  companions: PortraitEntity[];
  enemies?: PortraitEntity[];
  selectedId?: string | null;
  currentTurnId?: string | null;
  onSelectEntity?: (id: string, type: 'player' | 'companion' | 'enemy') => void;
  isInCombat?: boolean;
  fullCharacter?: Character | null;
}

function ConditionIconRow({ 
  conditions, 
  position 
}: { 
  conditions: ActiveCondition[]; 
  position: 'top-right' | 'bottom-left';
}) {
  const buffs = conditions.filter(c => c.isDebuff === false);
  const debuffs = conditions.filter(c => c.isDebuff !== false);
  const displayConditions = [...buffs.slice(0, 2), ...debuffs.slice(0, 2)].slice(0, 4);
  
  const positionClass = position === 'top-right' 
    ? 'top-1 right-1' 
    : 'bottom-6 left-1';
  
  return (
    <div className={`absolute ${positionClass} flex gap-0.5 flex-wrap max-w-[50px]`}>
      {displayConditions.map((condition, i) => {
        const icon = condition.icon || getConditionIcon(condition.id as string);
        const isBuff = condition.isDebuff === false;
        
        return (
          <div 
            key={`${condition.id}-${i}`}
            className={`relative group`}
            title={`${condition.name} (${condition.duration} rounds)`}
          >
            <div className={`
              w-5 h-5 rounded-full flex items-center justify-center text-[10px]
              border shadow-lg
              ${isBuff 
                ? 'bg-gradient-to-br from-green-700 to-green-900 border-green-400/60' 
                : 'bg-gradient-to-br from-red-700 to-red-900 border-red-400/60'}
            `}>
              {icon}
            </div>
            {condition.duration > 0 && condition.duration < 99 && (
              <div className={`
                absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full 
                flex items-center justify-center text-[7px] font-bold
                ${isBuff ? 'bg-green-500 text-white' : 'bg-red-500 text-white'}
                shadow-md
              `}>
                {condition.duration}
              </div>
            )}
            <div className="
              absolute bottom-full left-1/2 -translate-x-1/2 mb-1
              bg-stone-900/95 border border-amber-700/50 rounded px-1.5 py-0.5
              text-[9px] text-amber-100 whitespace-nowrap
              opacity-0 group-hover:opacity-100 transition-opacity
              pointer-events-none z-50 shadow-xl
            ">
              {condition.name}
              <span className="text-amber-400 ml-1">({condition.duration})</span>
            </div>
          </div>
        );
      })}
      {conditions.length > 4 && (
        <div className="w-5 h-5 rounded-full bg-stone-800/90 border border-stone-500/50 flex items-center justify-center text-[8px] text-stone-300 font-bold">
          +{conditions.length - 4}
        </div>
      )}
    </div>
  );
}

function PortraitCard({
  entity,
  isSelected,
  isCurrentTurn,
  onClick,
  size = 'normal'
}: {
  entity: PortraitEntity;
  isSelected?: boolean;
  isCurrentTurn?: boolean;
  onClick?: () => void;
  size?: 'normal' | 'small';
}) {
  const [isHovered, setIsHovered] = useState(false);
  const hpPercent = Math.max(0, Math.min(100, (entity.currentHp / entity.maxHp) * 100));
  const isDead = entity.currentHp <= 0;
  const isLowHp = hpPercent <= 25 && !isDead;
  
  // Responsive portrait sizes - smaller on tablets, minimum touch target
  const height = size === 'small' ? 'h-16 lg:h-20' : 'h-20 lg:h-28';
  const portraitHeight = size === 'small' ? 'h-14 lg:h-16' : 'h-18 lg:h-24';
  
  return (
    <button
      className={`
        relative w-full ${height} flex-shrink-0
        transition-all duration-200
        ${onClick ? 'cursor-pointer' : 'cursor-default'}
        ${isSelected ? 'scale-[1.02]' : ''}
        ${isHovered ? 'brightness-110' : ''}
      `}
      onClick={onClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      data-testid={`portrait-${entity.id}`}
    >
      <div className={`
        relative w-full h-full rounded overflow-hidden
        border-2 transition-colors
        ${isSelected ? 'border-amber-400 shadow-lg shadow-amber-500/40' : 
          isCurrentTurn ? 'border-green-400 shadow-lg shadow-green-500/30' :
          entity.isEnemy ? 'border-red-800/60' : 'border-amber-800/50'}
        ${isDead ? 'grayscale' : ''}
      `}>
        {entity.portraitUrl ? (
          <img
            src={entity.portraitUrl}
            alt={entity.name}
            className={`absolute inset-0 w-full h-full object-cover ${entity.isEnemy ? 'object-center' : 'object-top'} ${isDead ? 'opacity-50' : ''}`}
            style={{ transform: 'scale(0.85)', transformOrigin: 'center top' }}
          />
        ) : (
          <div className={`
            absolute inset-0 flex items-center justify-center
            ${entity.isEnemy ? 'bg-gradient-to-b from-red-900 to-red-950' : 'bg-gradient-to-b from-stone-700 to-stone-900'}
          `}>
            {entity.isEnemy ? (
              <Skull className="w-10 h-10 text-red-400/60" />
            ) : (
              <Crown className="w-10 h-10 text-amber-400/60" />
            )}
          </div>
        )}
        
        <div 
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage: `url(${portraitFrame})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            mixBlendMode: 'overlay',
            opacity: 0.6
          }}
        />
        
        <div 
          className="absolute bottom-0 left-0 right-0 h-full pointer-events-none"
          style={{
            background: `linear-gradient(to top, 
              ${isDead ? 'rgba(127,29,29,0.9)' : 
                isLowHp ? 'rgba(127,29,29,0.8)' : 
                hpPercent > 60 ? 'rgba(22,101,52,0.6)' : 'rgba(161,98,7,0.6)'} 0%,
              transparent ${100 - hpPercent}%)`
          }}
        />
        
        <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-black/60">
          <div 
            className={`h-full transition-all duration-300 ${
              isDead ? 'bg-red-900' :
              isLowHp ? 'bg-red-500' :
              hpPercent > 60 ? 'bg-green-500' : 'bg-yellow-500'
            }`}
            style={{ width: `${hpPercent}%` }}
          />
        </div>
        
        <div className="absolute bottom-2 left-1 right-1 flex items-center justify-between text-[10px] font-bold">
          <span className="text-white drop-shadow-lg bg-black/40 px-1 rounded">
            {entity.currentHp}/{entity.maxHp}
          </span>
          <span className="text-amber-200 drop-shadow-lg bg-black/40 px-1 rounded flex items-center gap-0.5">
            <Shield className="w-2.5 h-2.5" />
            {entity.ac}
          </span>
        </div>
        
        {entity.isPlayer && (
          <div className="absolute top-1 left-1">
            <div className="w-5 h-5 rounded-full bg-gradient-to-br from-amber-500 to-amber-700 border border-amber-400 flex items-center justify-center">
              <Crown className="w-3 h-3 text-amber-100" />
            </div>
          </div>
        )}
        
        {isCurrentTurn && (
          <div className="absolute top-1 right-1">
            <div className="w-5 h-5 rounded-full bg-gradient-to-br from-green-500 to-green-700 border border-green-400 flex items-center justify-center animate-pulse">
              <Swords className="w-3 h-3 text-green-100" />
            </div>
          </div>
        )}
        
        {entity.conditions && entity.conditions.length > 0 && !isCurrentTurn && (
          <ConditionIconRow conditions={entity.conditions} position="top-right" />
        )}
        
        {entity.conditions && entity.conditions.length > 0 && isCurrentTurn && (
          <ConditionIconRow conditions={entity.conditions} position="bottom-left" />
        )}
        
        {isDead && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/50">
            <Skull className="w-12 h-12 text-red-500/80" />
          </div>
        )}
      </div>
      
      <div className="absolute -top-0.5 left-1 right-1 text-center z-10">
        <span className={`
          text-[10px] font-serif font-bold px-1 py-0.5 rounded
          ${entity.isEnemy ? 'text-red-300 bg-red-950/80' : 'text-amber-200 bg-stone-950/80'}
          drop-shadow-lg inline-block max-w-full truncate
        `}>
          {entity.name}
          {entity.level && !entity.isEnemy && <span className="text-amber-400/70 ml-1">Lv{entity.level}</span>}
        </span>
      </div>
    </button>
  );
}

export function PortraitColumn({
  player,
  companions,
  enemies = [],
  selectedId,
  currentTurnId,
  onSelectEntity,
  isInCombat = false,
  fullCharacter
}: PortraitColumnProps) {
  const playerWithStats = fullCharacter ? {
    ...player,
    maxHp: calculateMaxHP(fullCharacter),
    ac: calculateAC(fullCharacter)
  } : player;

  const liveEnemies = enemies.filter(e => e.currentHp > 0);
  const deadEnemies = enemies.filter(e => e.currentHp <= 0);

  return (
    <div 
      className="h-full flex flex-col relative"
      style={{
        backgroundImage: `url(${stoneTexture})`,
        backgroundSize: '128px 128px',
        backgroundRepeat: 'repeat'
      }}
    >
      <div className="absolute inset-0 bg-gradient-to-l from-black/60 via-transparent to-black/40 pointer-events-none" />
      <div className="absolute inset-y-0 left-0 w-[3px] bg-gradient-to-b from-amber-900/80 via-amber-700/60 to-amber-900/80" />
      <div className="absolute inset-y-0 left-[3px] w-[1px] bg-amber-950/80" />
      
      <div className="relative flex-1 flex flex-col p-2 gap-3 overflow-y-auto scrollbar-thin scrollbar-thumb-amber-800/50 scrollbar-track-transparent">
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 px-1">
            <Crown className="w-3.5 h-3.5 text-amber-500" />
            <span className="text-amber-300 font-serif text-[10px] tracking-wider font-semibold uppercase">Party</span>
            <div className="flex-1 h-px bg-gradient-to-r from-amber-700/50 to-transparent" />
          </div>
          
          <PortraitCard
            entity={{ ...playerWithStats, isPlayer: true }}
            isSelected={selectedId === player.id}
            isCurrentTurn={currentTurnId === player.id}
            onClick={() => onSelectEntity?.(player.id, 'player')}
          />
          
          {companions.map(companion => (
            <PortraitCard
              key={companion.id}
              entity={{ ...companion, isCompanion: true }}
              isSelected={selectedId === companion.id}
              isCurrentTurn={currentTurnId === companion.id}
              onClick={() => onSelectEntity?.(companion.id, 'companion')}
            />
          ))}
        </div>
        
        {isInCombat && liveEnemies.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-red-900/30">
            <div className="flex items-center gap-1.5 px-1">
              <Skull className="w-3.5 h-3.5 text-red-500" />
              <span className="text-red-400 font-serif text-[10px] tracking-wider font-semibold uppercase">Enemies</span>
              <div className="flex-1 h-px bg-gradient-to-r from-red-700/50 to-transparent" />
            </div>
            
            {liveEnemies.map(enemy => (
              <PortraitCard
                key={enemy.id}
                entity={{ ...enemy, isEnemy: true }}
                isSelected={selectedId === enemy.id}
                isCurrentTurn={currentTurnId === enemy.id}
                onClick={() => onSelectEntity?.(enemy.id, 'enemy')}
                size="small"
              />
            ))}
          </div>
        )}
        
        {isInCombat && deadEnemies.length > 0 && (
          <div className="space-y-1 pt-2 opacity-50">
            <div className="flex items-center gap-1.5 px-1">
              <Skull className="w-3 h-3 text-stone-500" />
              <span className="text-stone-500 font-serif text-[9px] tracking-wider font-semibold uppercase">Defeated</span>
            </div>
            {deadEnemies.slice(0, 2).map(enemy => (
              <PortraitCard
                key={enemy.id}
                entity={{ ...enemy, isEnemy: true }}
                size="small"
              />
            ))}
          </div>
        )}
      </div>
      
      <div className="absolute top-0 left-0 right-0 h-4 bg-gradient-to-b from-stone-950 to-transparent pointer-events-none" />
      <div className="absolute bottom-0 left-0 right-0 h-4 bg-gradient-to-t from-stone-950 to-transparent pointer-events-none" />
    </div>
  );
}
