import { useState } from 'react';
import {
  Sword,
  Wand2,
  Shield,
  Heart,
  Zap,
  Target,
  Footprints,
  SkipForward,
  Sparkles,
  Flame,
  Crown,
  Hand,
  Plus
} from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import stoneTexture from '@assets/generated_images/medieval_stone_texture_tile.png';
import buttonBg from '@assets/generated_images/quick_action_button_background.png';
import portraitFrame from '@assets/generated_images/portrait_frame_overlay.png';
import { calculateMaxHP, calculateAC } from '@shared/combatStats';
import type { Character } from '@shared/schema';
import type { CombatLogEntry } from '../CombatLogPanel';
import { SpellPanel, AbilityPanel, ItemPanel } from './ActionBarPanels';

interface ActionSlot {
  id: string;
  icon: React.ElementType;
  label: string;
  hotkey: string;
  type: 'attack' | 'spell' | 'ability' | 'item' | 'empty';
  onClick?: () => void;
  disabled?: boolean;
  cooldown?: number;
}

interface DiceRoll {
  diceType: number;
  result: number;
  modifier?: number;
  total?: number;
  label?: string;
  timestamp: number;
}

interface BottomCommandBarProps {
  innAreas?:boolean;
  character: {
    id: string;
    name: string;
    currentHp: number;
    maxHp: number;
    ac: number;
    level: number;
    class: string;
    portraitUrl?: string;
  };
  isInCombat: boolean;
  isPlayerTurn: boolean;
  actionUsed: boolean;
  bonusUsed: boolean;
  movementRemaining?: number;
  maxMovement?: number;
  onAttack?: () => void;
  onCastSpell?: (spellName: string, level?: number) => void;
  onEndTurn?: () => void;
  onUseAbility?: (abilityName: string) => void;
  onUseItem?: (itemName: string) => void;
  onInteract?: () => void;
  onDash?: () => void;
  combatLog?: CombatLogEntry[];
  fullCharacter?: Character | null;
  lastDiceRoll?: DiceRoll | null;
  selectedTargetId?: string | null;
  concentrationSpell?: { name: string; duration: number } | null;
  nearbyInteractable?: { type: string; name: string } | null;
}

function ActionButton({
  slot,
  isHovered,
  onHover,
  size = 'normal'
}: {
  slot: ActionSlot;
  isHovered: boolean;
  onHover: (id: string | null) => void;
  size?: 'normal' | 'large';
}) {
  const Icon = slot.icon;
  // Use responsive CSS variable classes for touch-friendly sizing
  const sizeClass = size === 'large' ? 'hud-action-btn-lg' : 'hud-action-btn touch-target';
  const iconSize = size === 'large' ? 'w-6 h-6 lg:w-7 lg:h-7' : 'w-5 h-5 lg:w-6 lg:h-6';
  
  const typeColors = {
    attack: 'from-red-600/30 to-red-900/30',
    spell: 'from-purple-600/30 to-purple-900/30',
    ability: 'from-amber-600/30 to-amber-900/30',
    item: 'from-green-600/30 to-green-900/30',
    empty: 'from-stone-600/20 to-stone-900/20'
  };
  
  return (
    <button
      className={`
        relative ${sizeClass} flex items-center justify-center flex-shrink-0
        transition-all duration-150 group
        ${slot.disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer hover:scale-105'}
        ${isHovered ? 'z-10' : 'z-0'}
      `}
      onClick={slot.disabled ? undefined : slot.onClick}
      onMouseEnter={() => onHover(slot.id)}
      onMouseLeave={() => onHover(null)}
      disabled={slot.disabled}
      data-testid={`action-slot-${slot.id}`}
    >
      <div 
        className="absolute inset-0 rounded"
        style={{
          backgroundImage: `url(${buttonBg})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center'
        }}
      />
      
      <div className={`absolute inset-0 rounded bg-gradient-to-br ${typeColors[slot.type]} pointer-events-none`} />
      
      <div className={`
        absolute inset-0 rounded border-2 transition-colors
        ${isHovered && !slot.disabled ? 'border-amber-400/80 shadow-lg shadow-amber-500/30' : 'border-amber-900/50'}
      `} />
      
      {slot.type !== 'empty' && (
        <Icon className={`
          relative ${iconSize} transition-colors drop-shadow-lg
          ${isHovered && !slot.disabled ? 'text-amber-200' : 'text-amber-100/90'}
        `} />
      )}
      
      <span className="absolute bottom-0.5 right-1 text-[8px] font-bold text-amber-400/70 font-mono">
        {slot.hotkey}
      </span>
      
      {slot.cooldown && slot.cooldown > 0 && (
        <div className="absolute inset-0 rounded bg-black/60 flex items-center justify-center">
          <span className="text-amber-400 font-bold text-lg">{slot.cooldown}</span>
        </div>
      )}
      
      {isHovered && slot.type !== 'empty' && (
        <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 px-2 py-1 bg-stone-900/95 border border-amber-700/50 rounded whitespace-nowrap z-50 pointer-events-none">
          <span className="text-amber-200 text-xs font-serif">{slot.label}</span>
        </div>
      )}
    </button>
  );
}

function DiceIcon({ sides, size = 48 }: { sides: number; size?: number }) {
  const diceFaces: Record<number, string> = {
    4: 'M24 8L8 40h32L24 8z',
    6: 'M8 8h32v32H8V8z',
    8: 'M24 4L4 24l20 20 20-20L24 4z',
    10: 'M24 4L8 20v8l16 16 16-16v-8L24 4z',
    12: 'M24 2L6 12v18l18 10 18-10V12L24 2z',
    20: 'M24 2L4 16v16l20 14 20-14V16L24 2z'
  };
  
  return (
    <svg 
      viewBox="0 0 48 48" 
      width={size} 
      height={size}
      className="drop-shadow-lg"
    >
      <defs>
        <linearGradient id="diceGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fbbf24" />
          <stop offset="50%" stopColor="#d97706" />
          <stop offset="100%" stopColor="#92400e" />
        </linearGradient>
        <filter id="diceShadow">
          <feDropShadow dx="1" dy="2" stdDeviation="2" floodOpacity="0.5" />
        </filter>
      </defs>
      <path
        d={diceFaces[sides] || diceFaces[20]}
        fill="url(#diceGradient)"
        stroke="#78350f"
        strokeWidth="2"
        filter="url(#diceShadow)"
      />
      <text
        x="24"
        y="28"
        textAnchor="middle"
        fill="#1c1917"
        fontSize="12"
        fontWeight="bold"
        fontFamily="serif"
      >
        d{sides}
      </text>
    </svg>
  );
}

function DiceDisplay({ diceRoll }: { diceRoll: DiceRoll | null | undefined }) {
  if (!diceRoll) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-1 opacity-40">
        <DiceIcon sides={20} size={40} />
        <span className="text-stone-500 text-[10px] font-serif">No roll</span>
      </div>
    );
  }
  
  const isNat20 = diceRoll.diceType === 20 && diceRoll.result === 20;
  const isNat1 = diceRoll.diceType === 20 && diceRoll.result === 1;
  
  return (
    <div className={`
      w-full min-w-0 flex flex-col items-center justify-center h-full gap-0.5
      ${isNat20 ? 'animate-pulse' : ''}
    `}>
      <DiceIcon sides={diceRoll.diceType} size={36} />
      <div className={`
        text-2xl font-bold font-serif drop-shadow-lg
        ${isNat20 ? 'text-green-400' : isNat1 ? 'text-red-400' : 'text-amber-200'}
      `}>
        {diceRoll.result}
      </div>
      {diceRoll.modifier !== undefined && diceRoll.modifier !== 0 && (
        <div className="text-[10px] text-stone-400 font-mono">
          {diceRoll.modifier >= 0 ? '+' : ''}{diceRoll.modifier} = {diceRoll.total ?? (diceRoll.result + diceRoll.modifier)}
        </div>
      )}
      {diceRoll.label && (
        <div className="text-[9px] text-amber-400/70 font-serif truncate max-w-full">
          {diceRoll.label}
        </div>
      )}
    </div>
  );
}

export function BottomCommandBar({
  innAreas,
  character,
  isInCombat,
  isPlayerTurn,
  actionUsed,
  bonusUsed,
  movementRemaining = 30,
  maxMovement = 30,
  onAttack,
  onCastSpell,
  onEndTurn,
  onUseAbility,
  onUseItem,
  onInteract,
  onDash,
  combatLog = [],
  fullCharacter,
  lastDiceRoll,
  selectedTargetId,
  concentrationSpell,
  nearbyInteractable
}: BottomCommandBarProps) {
  const [hoveredSlot, setHoveredSlot] = useState<string | null>(null);
  const [openPanel, setOpenPanel] = useState<'spell' | 'ability' | 'item' | null>(null);
  
  const playerMaxHp = fullCharacter ? calculateMaxHP(fullCharacter) : character.maxHp;
  const playerAC = fullCharacter ? calculateAC(fullCharacter) : character.ac;
  const hpPercent = Math.max(0, Math.min(100, (character.currentHp / playerMaxHp) * 100));
  
  const togglePanel = (panel: 'spell' | 'ability' | 'item') => {
    setOpenPanel(openPanel === panel ? null : panel);
  };
  
  const hasInteractable = !!nearbyInteractable;
  
  const combatSlots: ActionSlot[] = isInCombat ? [
    { id: 'attack', icon: Sword, label: 'Attack', hotkey: '1', type: 'attack', onClick: onAttack, disabled: actionUsed || !isPlayerTurn },
    { id: 'spell', icon: Wand2, label: 'Cast Spell', hotkey: '2', type: 'spell', onClick: () => togglePanel('spell'), disabled: !isPlayerTurn },
    { id: 'ability', icon: Sparkles, label: 'Use Ability', hotkey: '3', type: 'ability', onClick: () => togglePanel('ability'), disabled: !isPlayerTurn },
    { id: 'item', icon: Heart, label: 'Use Item', hotkey: '4', type: 'item', onClick: () => togglePanel('item'), disabled: !isPlayerTurn },
    { id: 'dash', icon: Footprints, label: 'Dash', hotkey: '5', type: 'ability', onClick: onDash, disabled: actionUsed || !isPlayerTurn },
    { id: 'slot6', icon: Plus, label: 'Quick Slot', hotkey: '6', type: 'empty' },
    { id: 'slot7', icon: Plus, label: 'Quick Slot', hotkey: '7', type: 'empty' },
    { id: 'endturn', icon: SkipForward, label: 'End Turn', hotkey: '8', type: 'ability', onClick: onEndTurn, disabled: !isPlayerTurn },
  ] : [
    { id: 'interact', icon: Hand, label: nearbyInteractable ? `Interact: ${nearbyInteractable.name}` : 'Interact', hotkey: '1', type: 'ability', onClick: onInteract, disabled: !hasInteractable },
    { id: 'spell', icon: Wand2, label: 'Cast Spell', hotkey: '2', type: 'spell', onClick: () => togglePanel('spell') },
    { id: 'ability', icon: Sparkles, label: 'Use Ability', hotkey: '3', type: 'ability', onClick: () => togglePanel('ability') },
    { id: 'item', icon: Heart, label: 'Use Item', hotkey: '4', type: 'item', onClick: () => togglePanel('item') },
    { id: 'slot5', icon: Plus, label: 'Quick Slot', hotkey: '5', type: 'empty' },
    { id: 'slot6', icon: Plus, label: 'Quick Slot', hotkey: '6', type: 'empty' },
    { id: 'slot7', icon: Plus, label: 'Quick Slot', hotkey: '7', type: 'empty' },
    { id: 'slot8', icon: Plus, label: 'Quick Slot', hotkey: '8', type: 'empty' },
  ];

  return (
    <div 
      className="h-full flex relative"
      style={{
        backgroundImage: `url(${stoneTexture})`,
        backgroundSize: '128px 128px',
        backgroundRepeat: 'repeat'
      }}
    >
      <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-black/60 pointer-events-none" />
      <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-amber-900/80 via-amber-700/60 to-amber-900/80" />
      <div className="absolute inset-x-0 top-[3px] h-[1px] bg-amber-950/80" />
      
      <div className="relative w-60 h-full flex items-center justify-center p-3">
        <div className="relative w-24 h-full rounded-lg overflow-hidden border-2 border-amber-700/60 shadow-xl">
          {character.portraitUrl ? (
            <img
              src={character.portraitUrl}
              alt={character.name}
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-b from-stone-700 to-stone-900 flex items-center justify-center">
              <Crown className="w-12 h-12 text-amber-400/60" />
            </div>
          )}
          
          <div 
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage: `url(${portraitFrame})`,
              backgroundSize: 'cover',
              mixBlendMode: 'overlay',
              opacity: 0.5
            }}
          />
          
          <div 
            className="absolute bottom-0 left-0 right-0 pointer-events-none"
            style={{
              height: `${100 - hpPercent}%`,
              background: 'linear-gradient(to bottom, transparent, rgba(0,0,0,0.7))'
            }}
          />
          
          <div className="absolute bottom-0 left-0 right-0 h-2 bg-black/60">
            <div 
              className={`h-full transition-all duration-300 ${
                hpPercent <= 25 ? 'bg-red-500' :
                hpPercent <= 60 ? 'bg-yellow-500' : 'bg-green-500'
              }`}
              style={{ width: `${hpPercent}%` }}
            />
          </div>
          
          <div className="absolute top-1 left-1 right-1 flex justify-between">
            <span className="text-[9px] font-bold text-white bg-black/50 px-1 rounded">
              Lv{character.level}
            </span>
            <span className="text-[9px] font-bold text-amber-200 bg-black/50 px-1 rounded flex items-center gap-0.5">
              <Shield className="w-2.5 h-2.5" />
              {playerAC}
            </span>
          </div>
          
          <div className="absolute bottom-3 left-0 right-0 text-center">
            <span className="text-[10px] font-bold text-white bg-black/60 px-1 py-0.5 rounded">
              {character.currentHp}/{playerMaxHp}
            </span>
          </div>
        </div>
        
        <div className="ml-2 flex flex-col justify-center gap-1">
          <div className="text-amber-200 font-serif text-sm font-bold truncate max-w-20 drop-shadow-lg">
            {character.name}
          </div>
          <div className="text-amber-400/70 text-[10px] font-serif">
            {character.class}
          </div>
          {isInCombat && (
            <div className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
              isPlayerTurn ? 'bg-green-900/60 text-green-300' : 'bg-stone-800/60 text-stone-400'
            }`}>
              {isPlayerTurn ? 'YOUR TURN' : 'WAITING...'}
            </div>
          )}
        </div>
      </div>
      
      <div className="absolute left-60 top-2 bottom-2 w-[2px] bg-gradient-to-b from-amber-800/50 via-amber-600/30 to-amber-800/50" />
      
      <div className="relative flex-1 flex items-center justify-center px-4 gap-2">
        {combatSlots.map((slot) => (
          <ActionButton
            key={slot.id}
            slot={slot}
            isHovered={hoveredSlot === slot.id}
            onHover={setHoveredSlot}
            size={slot.id === 'attack' || slot.id === 'endturn' ? 'large' : 'normal'}
          />
        ))}
        
        {fullCharacter && (
          <>
            <SpellPanel
              innAreas={innAreas}
              isOpen={openPanel === 'spell'}
              onClose={() => setOpenPanel(null)}
              character={fullCharacter}
              onCastSpell={(spellName, level) => {
                onCastSpell?.(spellName, level);
                setOpenPanel(null);
              }}
              selectedTargetId={selectedTargetId}
              concentrationSpell={concentrationSpell}
            />
            
            <AbilityPanel
              isOpen={openPanel === 'ability'}
              onClose={() => setOpenPanel(null)}
              character={fullCharacter}
              onUseAbility={(abilityName) => {
                onUseAbility?.(abilityName);
                setOpenPanel(null);
              }}
            />
            
            <ItemPanel
              isOpen={openPanel === 'item'}
              onClose={() => setOpenPanel(null)}
              character={fullCharacter}
              onUseItem={(itemName) => {
                onUseItem?.(itemName);
                setOpenPanel(null);
              }}
            />
          </>
        )}
      </div>
      
      <div className="absolute right-[360px] top-2 bottom-2 w-[2px] bg-gradient-to-b from-amber-800/50 via-amber-600/30 to-amber-800/50" />
      
      <div className="relative w-20 h-full overflow-hidden pointer-events-none flex flex-col items-center justify-center p-1 border-r border-amber-900/30">
        <DiceDisplay diceRoll={lastDiceRoll} />
      </div>
      
      <div className="relative w-[280px] h-full flex flex-col p-2">
        <div className="flex items-center gap-1.5 mb-1">
          <div className="w-2 h-2 rounded-full bg-amber-600" />
          <span className="text-amber-400/80 text-[10px] font-serif uppercase tracking-wider">Combat Log</span>
        </div>
        
        <ScrollArea className="flex-1 pr-2">
          <div className="space-y-1">
            {combatLog.slice(-8).map((entry, i) => (
              <div 
                key={i} 
                className={`text-[11px] font-serif leading-tight ${
                  entry.type === 'damage' || entry.type === 'death' ? 'text-red-300' :
                  entry.type === 'heal' ? 'text-green-300' :
                  entry.type === 'combat' ? 'text-amber-300' :
                  entry.type === 'loot' || entry.type === 'discovery' ? 'text-yellow-300' :
                  'text-stone-300'
                }`}
              >
                {entry.message}
              </div>
            ))}
            {combatLog.length === 0 && (
              <div className="text-stone-500 text-[11px] italic font-serif">
                No recent events...
              </div>
            )}
          </div>
        </ScrollArea>
      </div>
    </div>
  );
}
