import { useState } from 'react';
import {
  Sword,
  Shield,
  Backpack,
  Scroll,
  Map,
  Coffee,
  Bed,
  BookOpen,
  Wand2,
  Target,
  Settings
} from 'lucide-react';
import stoneTexture from '@assets/generated_images/medieval_stone_texture_tile.png';
import buttonBg from '@assets/generated_images/quick_action_button_background.png';

interface QuickAction {
  id: string;
  icon: React.ElementType;
  label: string;
  hotkey: string;
  onClick?: () => void;
  disabled?: boolean;
}

interface LeftQuickColumnProps {
  onOpenInventory: () => void;
  onOpenQuestLog: () => void;
  onOpenCharacterSheet: () => void;
  onRest: (type: 'short' | 'long') => void;
  onOpenMap?: () => void;
  onOpenSpellbook?: () => void;
  isInCombat?: boolean;
}

export function LeftQuickColumn({
  onOpenInventory,
  onOpenQuestLog,
  onOpenCharacterSheet,
  onRest,
  onOpenMap,
  onOpenSpellbook,
  isInCombat = false
}: LeftQuickColumnProps) {
  const [hoveredSlot, setHoveredSlot] = useState<string | null>(null);

  const quickActions: QuickAction[] = [
    { id: 'weapon', icon: Sword, label: 'Select Weapon', hotkey: 'W', onClick: onOpenCharacterSheet },
    { id: 'armor', icon: Shield, label: 'Equipment', hotkey: 'E', onClick: onOpenCharacterSheet },
    { id: 'inventory', icon: Backpack, label: 'Inventory', hotkey: 'I', onClick: onOpenInventory },
    { id: 'spellbook', icon: Wand2, label: 'Spellbook', hotkey: 'B', onClick: onOpenSpellbook },
    { id: 'journal', icon: Scroll, label: 'Quest Log', hotkey: 'J', onClick: onOpenQuestLog },
    { id: 'map', icon: Map, label: 'World Map', hotkey: 'M', onClick: onOpenMap },
    { id: 'character', icon: BookOpen, label: 'Character', hotkey: 'C', onClick: onOpenCharacterSheet },
    { id: 'target', icon: Target, label: 'Select Target', hotkey: 'T' },
    { id: 'rest_short', icon: Coffee, label: 'Short Rest', hotkey: 'R', onClick: () => onRest('short'), disabled: isInCombat },
    { id: 'rest_long', icon: Bed, label: 'Long Rest', hotkey: 'L', onClick: () => onRest('long'), disabled: isInCombat },
    { id: 'options', icon: Settings, label: 'Options', hotkey: 'O' },
  ];

  return (
    <div 
      className="h-full flex flex-col"
      style={{
        backgroundImage: `url(${stoneTexture})`,
        backgroundSize: '128px 128px',
        backgroundRepeat: 'repeat'
      }}
    >
      <div className="absolute inset-0 bg-gradient-to-r from-black/60 via-transparent to-black/40 pointer-events-none" />
      <div className="absolute inset-y-0 right-0 w-[3px] bg-gradient-to-b from-amber-900/80 via-amber-700/60 to-amber-900/80" />
      <div className="absolute inset-y-0 right-[3px] w-[1px] bg-amber-950/80" />
      
      <div className="relative flex-1 grid grid-cols-2 gap-2 p-3 content-start overflow-y-auto scrollbar-none">
        {quickActions.map((action) => {
          const Icon = action.icon;
          const isHovered = hoveredSlot === action.id;
          
          return (
            <button
              key={action.id}
              className={`
                relative w-full aspect-square flex items-center justify-center
                transition-all duration-150 group
                ${action.disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer hover:scale-105'}
                ${isHovered ? 'z-10' : 'z-0'}
              `}
              onClick={action.disabled ? undefined : action.onClick}
              onMouseEnter={() => setHoveredSlot(action.id)}
              onMouseLeave={() => setHoveredSlot(null)}
              disabled={action.disabled}
              data-testid={`quick-action-${action.id}`}
            >
              <div 
                className="absolute inset-0 rounded"
                style={{
                  backgroundImage: `url(${buttonBg})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center'
                }}
              />
              <div className={`
                absolute inset-0 rounded border-2 transition-colors
                ${isHovered && !action.disabled ? 'border-amber-400/80 shadow-lg shadow-amber-500/30' : 'border-amber-900/50'}
              `} />
              
              <Icon className={`
                relative w-8 h-8 transition-colors drop-shadow-lg
                ${isHovered && !action.disabled ? 'text-amber-200' : 'text-amber-100/90'}
              `} />
              
              <span className="absolute bottom-0.5 right-1 text-[9px] font-bold text-amber-400/70 font-mono">
                {action.hotkey}
              </span>
              
              {isHovered && (
                <div className="absolute left-full ml-2 px-2 py-1 bg-stone-900/95 border border-amber-700/50 rounded whitespace-nowrap z-50 pointer-events-none">
                  <span className="text-amber-200 text-xs font-serif">{action.label}</span>
                  <span className="text-amber-500/70 text-xs ml-2">({action.hotkey})</span>
                </div>
              )}
            </button>
          );
        })}
      </div>
      
      <div className="absolute top-0 left-0 right-0 h-6 bg-gradient-to-b from-stone-950 to-transparent pointer-events-none" />
      <div className="absolute bottom-0 left-0 right-0 h-6 bg-gradient-to-t from-stone-950 to-transparent pointer-events-none" />
    </div>
  );
}
