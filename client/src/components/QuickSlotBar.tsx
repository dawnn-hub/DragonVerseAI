import { useMemo } from 'react';
import { Plus } from 'lucide-react';
import type { Character, EquipmentSlots, CharacterSpells, InventoryItem, EquipmentItem } from '@shared/schema';
import { 
  calculateAttackBonus, 
  calculateDamageBonus, 
  getWeaponDamage, 
  getWeaponDamageType,
  calculateSpellAttackBonus,
  getProficiencyBonus,
  getAbilityMod
} from '@shared/combatStats';
import meleeIcon from '@assets/generated_images/melee_attack_icon.png';
import rangedIcon from '@assets/generated_images/ranged_attack_icon.png';
import spellIcon from '@assets/generated_images/spell_casting_icon.png';
import potionIcon from '@assets/generated_images/health_potion_icon.png';
import dashIcon from '@assets/generated_images/dash_action_icon.png';
import dodgeIcon from '@assets/generated_images/dodge_action_icon.png';
import healingIcon from '@assets/generated_images/healing_magic_icon.png';
import hideIcon from '@assets/generated_images/hide_action_icon.png';
import interactIcon from '@assets/generated_images/navigation_compass_icon.png';

export type QuickSlotActionType = 
  | 'melee_attack' 
  | 'ranged_attack' 
  | 'spell' 
  | 'consumable' 
  | 'dash' 
  | 'dodge' 
  | 'hide'
  | 'second_wind'
  | 'healing_word'
  | 'interact'
  | 'empty';

export interface QuickSlotAction {
  id: string;
  type: QuickSlotActionType;
  name: string;
  icon?: string;
  iconType?: 'image' | 'lucide';
  lucideIcon?: React.ElementType;
  charges?: number;
  maxCharges?: number;
  cooldownRemaining?: number;
  requiresAction?: boolean;
  requiresBonusAction?: boolean;
  requiresTarget?: boolean;
  hotkey?: string;
  damageInfo?: string;
  spellLevel?: number;
  // Combat stats from character sheet
  attackBonus?: number;
  damageBonus?: number;
  damageType?: string;
  isRanged?: boolean;
  weaponItem?: EquipmentItem;
}

interface QuickSlotBarProps {
  character: Character;
  isInCombat: boolean;
  isPlayerTurn: boolean;
  actionUsed: boolean;
  bonusUsed: boolean;
  hasTarget: boolean;
  onExecuteAction: (action: QuickSlotAction) => void;
  onEndTurn?: () => void;
  onInteract?: () => void;
  interactableName?: string | null;
}

const SLOT_COUNT = 8;

const ACTION_ICONS: Record<QuickSlotActionType, string> = {
  melee_attack: meleeIcon,
  ranged_attack: rangedIcon,
  spell: spellIcon,
  consumable: potionIcon,
  dash: dashIcon,
  dodge: dodgeIcon,
  hide: hideIcon,
  second_wind: healingIcon,
  healing_word: healingIcon,
  interact: interactIcon,
  empty: '',
};

function QuickSlot({
  action,
  index,
  isDisabled,
  onClick,
}: {
  action: QuickSlotAction | null;
  index: number;
  isDisabled: boolean;
  onClick: () => void;
}) {
  const hotkey = index < 9 ? `${index + 1}` : undefined;
  
  if (!action || action.type === 'empty') {
    return (
      <div 
        className="relative w-14 h-14 rounded-lg bg-stone-900/80 border border-stone-700/50 flex items-center justify-center cursor-not-allowed"
        data-testid={`quick-slot-${index}-empty`}
      >
        <Plus className="w-6 h-6 text-stone-600" />
        {hotkey && (
          <div className="absolute -top-1 -right-1 w-4 h-4 rounded bg-stone-800 border border-stone-600 flex items-center justify-center text-[10px] text-stone-400">
            {hotkey}
          </div>
        )}
      </div>
    );
  }
  
  const showCharges = action.charges !== undefined && action.maxCharges !== undefined;
  const onCooldown = action.cooldownRemaining !== undefined && action.cooldownRemaining > 0;
  
  return (
    <button
      onClick={onClick}
      disabled={isDisabled || onCooldown}
      className={`
        relative w-14 h-14 rounded-lg border-2 transition-all duration-200
        ${isDisabled || onCooldown
          ? 'bg-stone-900/80 border-stone-700/50 cursor-not-allowed opacity-50'
          : 'bg-gradient-to-b from-stone-800 to-stone-900 border-amber-700/60 hover:border-amber-500 hover:scale-105 cursor-pointer'
        }
        ${action.requiresTarget && !isDisabled ? 'ring-2 ring-red-500/50' : ''}
      `}
      data-testid={`quick-slot-${index}-${action.id}`}
    >
      {action.icon ? (
        <img 
          src={action.icon} 
          alt={action.name} 
          className={`w-10 h-10 mx-auto object-contain ${isDisabled ? 'grayscale' : ''}`}
        />
      ) : action.lucideIcon ? (
        <action.lucideIcon className={`w-8 h-8 mx-auto ${isDisabled ? 'text-stone-600' : 'text-amber-400'}`} />
      ) : (
        <img 
          src={ACTION_ICONS[action.type]} 
          alt={action.name} 
          className={`w-10 h-10 mx-auto object-contain ${isDisabled ? 'grayscale' : ''}`}
        />
      )}
      
      {showCharges && (
        <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-stone-900 border border-stone-600 text-[10px] text-stone-300">
          {action.charges}/{action.maxCharges}
        </div>
      )}
      
      {action.cooldownRemaining !== undefined && action.cooldownRemaining > 0 && (
        <div className="absolute inset-0 bg-black/60 rounded-lg flex items-center justify-center">
          <span className="text-lg text-red-400 font-bold">{action.cooldownRemaining}</span>
        </div>
      )}
      
      {hotkey && (
        <div className="absolute -top-1 -right-1 w-4 h-4 rounded bg-amber-800 border border-amber-600 flex items-center justify-center text-[10px] text-amber-100 font-bold">
          {hotkey}
        </div>
      )}
      
      {/* Attack bonus display for weapon/spell attacks */}
      {action.attackBonus !== undefined && (
        <div className="absolute -bottom-1 -left-1 px-1 py-0.5 rounded bg-green-800 border border-green-600 text-[9px] text-green-100 font-bold">
          {action.attackBonus >= 0 ? '+' : ''}{action.attackBonus}
        </div>
      )}
      
      <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] text-stone-400 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
        {action.name}
      </div>
    </button>
  );
}

export function QuickSlotBar({
  character,
  isInCombat,
  isPlayerTurn,
  actionUsed,
  bonusUsed,
  hasTarget,
  onExecuteAction,
  onEndTurn,
  onInteract,
  interactableName,
}: QuickSlotBarProps) {
  const slots = useMemo(() => {
    const actions: (QuickSlotAction | null)[] = [];
    
    // Add interact action first if there's an interactable target (exploration mode)
    if (!isInCombat && interactableName) {
      actions.push({
        id: 'interact',
        type: 'interact',
        name: `Interact: ${interactableName}`,
        requiresAction: false,
        hotkey: '1',
      });
    }
    
    const equipment = character.equipment as EquipmentSlots | null;
    const spells = character.spells as CharacterSpells | null;
    const inventory = character.inventory as InventoryItem[] | string[] | null;
    
    // Get main hand weapon name from equipment slots
    const mainWeaponName = (equipment as any)?.mainHandWeapon || (equipment as any)?.weapon;
    const inventoryItems = Array.isArray(inventory) ? inventory : [];
    
    // Find the actual weapon item in inventory
    const mainWeaponItem = inventoryItems.find((item): item is InventoryItem => {
      if (typeof item === 'string') return false;
      return item.name === mainWeaponName || (item.type?.toLowerCase() === 'weapon' && item.equipped === true);
    });
    
    // Helper to determine if weapon is ranged
    const isWeaponRanged = (name: string | undefined): boolean => {
      if (!name) return false;
      const nameLower = name.toLowerCase();
      return ['longbow', 'shortbow', 'crossbow', 'sling', 'dart', 'javelin', 'bow'].some(w => nameLower.includes(w));
    };
    
    // Create weapon action with proper calculated stats
    const createWeaponAction = (
      weaponItem: EquipmentItem | null, 
      weaponName: string, 
      isRanged: boolean,
      actionId: string,
      hotkey: string,
      requiresBonusAction: boolean = false
    ): QuickSlotAction => {
      // Calculate attack bonus using character sheet as source of truth
      const attackBonus = calculateAttackBonus(character, weaponItem, isRanged);
      const damageBonus = calculateDamageBonus(character, weaponItem, isRanged);
      const damageDice = getWeaponDamage(weaponItem, character);
      const damageType = getWeaponDamageType(weaponItem);
      
      // Format damage info: "1d8+5 slashing"
      const damageModStr = damageBonus >= 0 ? `+${damageBonus}` : `${damageBonus}`;
      const damageInfo = `${damageDice}${damageModStr} ${damageType}`;
      
      return {
        id: actionId,
        type: isRanged ? 'ranged_attack' : 'melee_attack',
        name: weaponName,
        requiresAction: !requiresBonusAction,
        requiresBonusAction,
        requiresTarget: true,
        hotkey,
        damageInfo,
        attackBonus,
        damageBonus,
        damageType,
        isRanged,
        weaponItem: weaponItem || undefined,
      };
    };
    
    // Main weapon attack
    if (mainWeaponName || mainWeaponItem) {
      const weaponName = mainWeaponName || mainWeaponItem?.name || 'Weapon';
      const isRanged = isWeaponRanged(weaponName);
      actions.push(createWeaponAction(
        mainWeaponItem as unknown as EquipmentItem | null, 
        weaponName, 
        isRanged, 
        'main-attack', 
        '1'
      ));
    } else {
      // Unarmed strike
      const attackBonus = calculateAttackBonus(character, null, false);
      const damageBonus = calculateDamageBonus(character, null, false);
      const damageDice = getWeaponDamage(null, character);
      const damageModStr = damageBonus >= 0 ? `+${damageBonus}` : `${damageBonus}`;
      
      actions.push({
        id: 'unarmed',
        type: 'melee_attack',
        name: 'Unarmed Strike',
        requiresAction: true,
        requiresTarget: true,
        hotkey: '1',
        damageInfo: `${damageDice}${damageModStr} bludgeoning`,
        attackBonus,
        damageBonus,
        damageType: 'bludgeoning',
        isRanged: false,
      });
    }
    
    // Offhand weapon (for two-weapon fighting)
    const offhandWeaponName = (equipment as any)?.offHandWeapon;
    if (offhandWeaponName) {
      const offhandItem = inventoryItems.find((item): item is InventoryItem => {
        if (typeof item === 'string') return false;
        return item.name === offhandWeaponName;
      });
      
      // Two-weapon fighting doesn't add ability mod to offhand damage unless Fighting Style
      const hastwfStyle = (character as any).classFeatures?.fightingStyle?.toLowerCase()?.includes('two-weapon');
      const offhandWeapon = offhandItem as unknown as EquipmentItem | null;
      const offhandAttackBonus = calculateAttackBonus(character, offhandWeapon, false);
      const offhandDamageBonus = hastwfStyle ? calculateDamageBonus(character, offhandWeapon, false) : 0;
      const offhandDamageDice = getWeaponDamage(offhandWeapon, character);
      const offhandDamageType = getWeaponDamageType(offhandWeapon);
      const offhandModStr = offhandDamageBonus >= 0 ? `+${offhandDamageBonus}` : `${offhandDamageBonus}`;
      
      actions.push({
        id: 'offhand-attack',
        type: 'melee_attack',
        name: offhandWeaponName,
        requiresBonusAction: true,
        requiresTarget: true,
        hotkey: '2',
        damageInfo: `${offhandDamageDice}${offhandDamageBonus !== 0 ? offhandModStr : ''} ${offhandDamageType}`,
        attackBonus: offhandAttackBonus,
        damageBonus: offhandDamageBonus,
        damageType: offhandDamageType,
        isRanged: false,
      });
    }
    
    // Find a ranged weapon if not already the main weapon
    const rangedEquipment = inventoryItems.find((item): item is InventoryItem => {
      if (typeof item === 'string') return false;
      const name = item.name?.toLowerCase() || '';
      const desc = item.description?.toLowerCase() || '';
      const isRangedType = ['longbow', 'shortbow', 'crossbow', 'sling'].some(w => name.includes(w)) ||
        desc.includes('ammunition') || desc.includes('ranged');
      return item.type?.toLowerCase() === 'weapon' && isRangedType && item.name !== mainWeaponName;
    });
    
    if (rangedEquipment) {
      actions.push(createWeaponAction(
        rangedEquipment as unknown as EquipmentItem,
        rangedEquipment.name,
        true,
        'ranged-attack',
        `${actions.length + 1}`
      ));
    }
    
    // Spell attacks - use spell attack bonus from character sheet
    const knownSpells = spells?.known || [];
    const spellAttackBonus = calculateSpellAttackBonus(character);
    const damageSpells = knownSpells.slice(0, 2);
    damageSpells.forEach((spell: { name: string; level?: number }) => {
      actions.push({
        id: `spell-${spell.name}`,
        type: 'spell',
        name: spell.name,
        requiresAction: true,
        requiresTarget: true,
        hotkey: `${actions.length + 1}`,
        spellLevel: spell.level || 1,
        attackBonus: spellAttackBonus,
      });
    });
    
    if (character.class === 'Fighter') {
      actions.push({
        id: 'second-wind',
        type: 'second_wind',
        name: 'Second Wind',
        requiresBonusAction: true,
        charges: 1,
        maxCharges: 1,
        hotkey: `${actions.length + 1}`,
        damageInfo: `1d10+${character.level}`,
      });
    }
    
    if (character.class === 'Cleric' || character.class === 'Bard') {
      const wisMod = getAbilityMod(character.wis);
      const healingModStr = wisMod >= 0 ? `+${wisMod}` : `${wisMod}`;
      actions.push({
        id: 'healing-word',
        type: 'healing_word',
        name: 'Healing Word',
        requiresBonusAction: true,
        requiresTarget: true,
        hotkey: `${actions.length + 1}`,
        spellLevel: 1,
        damageInfo: `1d4${healingModStr} healing`,
        attackBonus: spellAttackBonus, // For reference
      });
    }
    
    // Add cantrips for spellcasters (if any)
    const cantripsRaw = spells?.cantripsKnown || [];
    // Handle both string arrays and SpellEntry arrays
    const cantripNames = cantripsRaw.map((c: unknown) => 
      typeof c === 'string' ? c : (c as { name?: string })?.name || ''
    ).filter(Boolean);
    
    const attackCantrips = cantripNames.filter((name: string) => {
      const cLower = name.toLowerCase();
      return cLower.includes('bolt') || cLower.includes('ray') || cLower.includes('blade') || 
             cLower.includes('touch') || cLower.includes('splash') || cLower.includes('fire');
    }).slice(0, 2);
    
    attackCantrips.forEach((cantripName: string) => {
      actions.push({
        id: `cantrip-${cantripName}`,
        type: 'spell',
        name: cantripName,
        requiresAction: true,
        requiresTarget: true,
        hotkey: `${actions.length + 1}`,
        spellLevel: 0,
        attackBonus: spellAttackBonus,
      });
    });
    
    const potions = inventoryItems.filter((item): item is InventoryItem => {
      if (typeof item === 'string') {
        return item.toLowerCase().includes('potion') || item.toLowerCase().includes('elixir');
      }
      return (item as InventoryItem).name?.toLowerCase().includes('potion') || 
             (item as InventoryItem).name?.toLowerCase().includes('elixir');
    });
    if (potions.length > 0) {
      const potionName = typeof potions[0] === 'string' ? potions[0] : potions[0].name;
      actions.push({
        id: 'potion',
        type: 'consumable',
        name: potionName,
        requiresAction: true,
        charges: potions.length,
        maxCharges: potions.length,
        hotkey: `${actions.length + 1}`,
      });
    }
    
    actions.push({
      id: 'dash',
      type: 'dash',
      name: 'Dash',
      requiresAction: true,
      hotkey: `${actions.length + 1}`,
    });
    
    actions.push({
      id: 'dodge',
      type: 'dodge',
      name: 'Dodge',
      requiresAction: true,
      hotkey: `${actions.length + 1}`,
    });
    
    while (actions.length < SLOT_COUNT) {
      actions.push(null);
    }
    
    return actions.slice(0, SLOT_COUNT);
  }, [character, isInCombat, interactableName]);
  
  const canUseAction = (action: QuickSlotAction | null): boolean => {
    if (!action || action.type === 'empty') return false;
    if (!isInCombat) return true;
    if (!isPlayerTurn) return false;
    if (action.requiresAction && actionUsed) return false;
    if (action.requiresBonusAction && bonusUsed) return false;
    if (action.requiresTarget && !hasTarget) return false;
    if (action.charges !== undefined && action.charges <= 0) return false;
    return true;
  };
  
  return (
    <div className="flex items-center gap-2 bg-gradient-to-b from-stone-900/90 to-stone-950/95 rounded-xl p-3 border border-amber-900/40 backdrop-blur-sm shadow-lg">
      <div className="flex items-center gap-1 group">
        {slots.map((action, idx) => (
          <QuickSlot
            key={action?.id || `empty-${idx}`}
            action={action}
            index={idx}
            isDisabled={!canUseAction(action)}
            onClick={() => action && onExecuteAction(action)}
          />
        ))}
      </div>
      
      {isInCombat && isPlayerTurn && (
        <>
          <div className="w-px h-12 bg-amber-900/50" />
          
          <div className="flex flex-col gap-1 text-xs">
            <div className={`px-2 py-0.5 rounded ${actionUsed ? 'bg-stone-800 text-stone-500' : 'bg-green-900/60 text-green-400'}`}>
              {actionUsed ? '✗' : '✓'} Action
            </div>
            <div className={`px-2 py-0.5 rounded ${bonusUsed ? 'bg-stone-800 text-stone-500' : 'bg-amber-900/60 text-amber-400'}`}>
              {bonusUsed ? '✗' : '✓'} Bonus
            </div>
          </div>
          
          <div className="w-px h-12 bg-amber-900/50" />
          
          <button
            onClick={onEndTurn}
            className="px-4 py-2 bg-gradient-to-b from-amber-700 to-amber-800 hover:from-amber-600 hover:to-amber-700 text-amber-100 rounded-lg border border-amber-600 font-semibold text-sm transition-all"
            data-testid="button-end-turn-quick"
          >
            End Turn
          </button>
        </>
      )}
    </div>
  );
}

export default QuickSlotBar;
