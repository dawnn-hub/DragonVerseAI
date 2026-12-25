import {attunementLimit,loadout,resolveCharacter} from "@shared/rulesEngine/character";
import {getCharacterCombatStats} from "@shared/combatStats";
import { calculateMaxHP as characterHP } from "@shared/combatStats";
import { useState, useMemo, useEffect, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useParams, useLocation, Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Progress } from "@/components/ui/progress";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { queryClient } from "@/lib/queryClient";
import { getCharacter, updateCharacter, getSpellsByClass, type DndSpell } from "@/lib/api";
import type { Character, RacialTrait, DamageType, InnateSpell } from "@shared/schema";
import { 
  getRacialTraits, 
  RACIAL_TRAITS, 
  getRacialInnateSpells, 
  getAllDamageResistances, 
  getAllDamageImmunities,
  getAllConditionImmunities,
  getPassiveRacialAbilities,
  getRacialAbilityScoreBonuses,
  getRacialAbilityScoreDescription
} from "@shared/schema";
import { 
  getMaxSpellLevel, 
  getMaxPreparedSpells, 
  getSpellcastingInfo,
  canAccessSpellLevel,
  getSpellLimitLabel
} from "@shared/spellcasting";
import {
  getXPProgressPercent,
  getXPForNextLevel,
  getXPToNextLevel,
  formatXPProgress,
  canLevelUp
} from "@shared/progression";
import {
  getSubclassSelectionLevel,
  getSubclassOptions,
  needsSubclassChoice,
  getSubclassFeaturesAtLevel,
  getFeaturesAtLevel,
  CLASS_FEATURES,
  getSubclassById,
  type SubclassOption,
  type ClassFeature
} from "@shared/leveling";
import { getBackgroundById, type Background } from "@shared/backgrounds";
import {
  ArrowLeft,
  Save,
  Shield,
  Heart,
  Swords,
  Sparkles,
  BookOpen,
  Package,
  TrendingUp,
  Coins,
  Star,
  Wand2,
  Loader2,
  Plus,
  Minus,
  ChevronUp,
  Trash2,
  Check,
  X,
  User,
  Zap,
  Target,
  Crown,
  Gem,
  Shirt,
  Watch,
  Hand,
  Footprints,
  Circle,
  Crosshair,
  Link2,
  Sword,
  ShieldHalf,
  Backpack,
  Wrench,
  ScrollText,
  CircleDot,
  Hammer,
  ArrowUp,
  MoveUpRight,
  Wind,
  Grid3X3,
  Axe,
  Slice,
  Landmark,
  Search,
  ArrowLeftRight,
  Archive,
  type LucideIcon
} from "lucide-react";
import {
  EQUIPMENT_SLOTS,
  getRarityStyle,
  ITEM_CATEGORY_ICONS,
  WEAPON_SUBTYPE_ICONS,
  calculateEquipmentStats,
  type EquipmentSlotId,
  type CharacterInventoryItem
} from "@shared/equipment";
import {
  calculateACWithBreakdown,
  type ACBreakdown
} from "@shared/combatStats";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card";
import { Clock, Ruler, Timer, FlaskConical, ChevronDown } from "lucide-react";

// Icon mapping for equipment items - maps string names from equipment.ts to Lucide icons
const ICON_MAP: Record<string, LucideIcon> = {
  // Category icons
  Sword: Sword,
  Swords: Swords,
  Shield: Shield,
  ShieldHalf: ShieldHalf,
  Target: Target,
  Backpack: Backpack,
  Wrench: Wrench,
  Flask: FlaskConical,
  Scroll: ScrollText,
  Wand2: Wand2,
  Wand: Wand2,
  Scepter: Wand2,
  CircleDot: CircleDot,
  Sparkles: Sparkles,
  Crown: Crown,
  Gem: Gem,
  Crosshair: Crosshair,
  Hammer: Hammer,
  Circle: Circle,
  Package: Package,
  // Weapon subtype icons
  Axe: Axe,
  Knife: Sword,
  Gavel: Hammer,
  ArrowUp: ArrowUp,
  MoveUpRight: MoveUpRight,
  Slice: Slice,
  Link2: Link2,
  Link: Link2,
  Trident: ArrowUp,
  Pickaxe: Hammer,
  Wind: Wind,
  Grid3x3: Grid3X3,
  Grid3X3: Grid3X3,
  // Mount/vehicle fallbacks
  Horse: Package,
  Caravan: Package,
};

// Get icon for an item based on its category and subtype
function getItemIcon(category?: string, subtype?: string, weaponType?: string): LucideIcon {
  // First check weapon subtype for specific weapon icons
  if (category === 'weapon' && (subtype || weaponType)) {
    const weaponKey = (subtype || weaponType || '').toLowerCase();
    const weaponIconName = WEAPON_SUBTYPE_ICONS[weaponKey];
    if (weaponIconName && ICON_MAP[weaponIconName]) {
      return ICON_MAP[weaponIconName];
    }
  }
  
  // Fall back to category icon
  if (category) {
    const categoryIconName = ITEM_CATEGORY_ICONS[category];
    if (categoryIconName && ICON_MAP[categoryIconName]) {
      return ICON_MAP[categoryIconName];
    }
  }
  
  // Default icon
  return Package;
}

// ItemIcon component for rendering equipment icons
function ItemIcon({ category, subtype, weaponType, className = "w-4 h-4" }: { 
  category?: string; 
  subtype?: string;
  weaponType?: string;
  className?: string;
}) {
  const Icon = getItemIcon(category, subtype, weaponType);
  return <Icon className={className} />;
}

function SpellTooltip({ spell }: { spell: DndSpell }) {
  const desc = Array.isArray(spell.desc) ? spell.desc.join('\n\n') : spell.desc;
  const higherLevel = spell.higher_level 
    ? (Array.isArray(spell.higher_level) ? spell.higher_level.join('\n\n') : spell.higher_level)
    : null;
  const components = Array.isArray(spell.components) ? spell.components.join(', ') : spell.components;
  const spellLevel = typeof spell.level === 'number' ? spell.level : parseInt(spell.level as string) || 0;
  
  return (
    <div className="space-y-3 max-w-sm">
      <div>
        <h4 className="font-display text-lg text-amber-900">{spell.name}</h4>
        <p className="text-xs text-amber-700 italic">
          {spellLevel === 0 ? `${spell.school} cantrip` : `Level ${spellLevel} ${spell.school}`}
        </p>
      </div>
      
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="flex items-center gap-1 text-gray-600">
          <Clock className="w-3 h-3" />
          <span>{spell.casting_time}</span>
        </div>
        <div className="flex items-center gap-1 text-gray-600">
          <Ruler className="w-3 h-3" />
          <span>{spell.range}</span>
        </div>
        <div className="flex items-center gap-1 text-gray-600">
          <Timer className="w-3 h-3" />
          <span>{spell.duration}</span>
        </div>
        <div className="flex items-center gap-1 text-gray-600">
          <FlaskConical className="w-3 h-3" />
          <span>{components}</span>
        </div>
      </div>
      
      <div className="flex gap-2">
        {spell.concentration && (
          <Badge className="text-[10px] bg-purple-200 text-purple-800">Concentration</Badge>
        )}
        {spell.ritual && (
          <Badge className="text-[10px] bg-green-200 text-green-800">Ritual</Badge>
        )}
      </div>
      
      <Separator />
      
      <div className="text-xs text-gray-700 max-h-32 overflow-y-auto">
        <p className="whitespace-pre-wrap">{desc}</p>
      </div>
      
      {higherLevel && (
        <div className="text-xs">
          <p className="font-semibold text-amber-800">At Higher Levels:</p>
          <p className="text-gray-600 whitespace-pre-wrap">{higherLevel}</p>
        </div>
      )}
    </div>
  );
}

// D&D PHB-style Item Tooltip Component
interface ItemTooltipProps {
  item: any;
  character?: {
    str: number;
    dex: number;
    con: number;
    int: number;
    wis: number;
    cha: number;
    level: number;
    class: string;
  };
}

function ItemTooltip({ item, character }: ItemTooltipProps) {
  const itemData = item as any;
  
  // Calculate ability modifiers if character provided
  const strMod = character ? getModifier(character.str) : 0;
  const dexMod = character ? getModifier(character.dex) : 0;
  const profBonus = character ? getProficiencyBonus(character.level) : 2;
  
  // Determine item type category for header
  const getItemTypeHeader = () => {
    const type = itemData.type?.toLowerCase() || '';
    const category = itemData.category?.toLowerCase() || '';
    const subtype = itemData.subtype || '';
    const weaponType = itemData.weaponType || '';
    const armorType = itemData.armorType || '';
    const rarity = itemData.rarity || '';
    const magical = itemData.magical;
    
    let parts: string[] = [];
    
    if (type === 'weapon' || category === 'weapon') {
      parts.push('Weapon');
      const subparts: string[] = [];
      if (weaponType) subparts.push(weaponType);
      if (subtype) subparts.push(subtype);
      if (itemData.properties?.length > 0) {
        subparts.push(...itemData.properties.filter((p: string) => 
          ['finesse', 'versatile', 'two-handed', 'light', 'heavy', 'thrown', 'reach'].includes(p?.toLowerCase())
        ));
      }
      if (subparts.length > 0) {
        parts[0] = `Weapon (${subparts.join(', ')})`;
      }
    } else if (type === 'armor' || category === 'armor') {
      if (armorType) {
        parts.push(`Armor (${armorType})`);
      } else if (subtype) {
        parts.push(`Armor (${subtype})`);
      } else {
        parts.push('Armor');
      }
    } else if (category === 'shield' || type === 'shield' || itemData.name?.toLowerCase().includes('shield')) {
      parts.push('Armor (shield)');
    } else if (type === 'potion' || category === 'potion') {
      parts.push('Potion');
    } else if (type === 'wondrous' || category === 'wondrous item' || magical) {
      parts.push('Wondrous item');
    } else if (category === 'ring') {
      parts.push('Ring');
    } else if (category === 'rod') {
      parts.push('Rod');
    } else if (category === 'staff') {
      parts.push('Staff');
    } else if (category === 'wand') {
      parts.push('Wand');
    } else if (type === 'gear' || type === 'adventuring-gear') {
      parts.push('Adventuring gear');
    } else if (type === 'consumable') {
      parts.push('Consumable');
    } else if (type === 'treasure') {
      parts.push('Treasure');
    } else if (type === 'tool') {
      parts.push('Tool');
    } else {
      parts.push(type || category || 'Item');
    }
    
    if (rarity && rarity !== 'mundane' && rarity !== 'common') {
      return `${parts.join(' ')}, ${rarity}`;
    }
    
    return parts.join(' ');
  };
  
  // PHB weapon property lookup by weapon name
  const FINESSE_WEAPONS = ['dagger', 'dart', 'rapier', 'scimitar', 'shortsword', 'whip'];
  const LIGHT_WEAPONS = ['club', 'dagger', 'handaxe', 'light hammer', 'sickle', 'scimitar', 'shortsword'];
  const RANGED_WEAPONS = ['light crossbow', 'shortbow', 'longbow', 'heavy crossbow', 'hand crossbow', 'blowgun', 'sling'];
  const TWO_HANDED_WEAPONS = ['glaive', 'greataxe', 'greatsword', 'halberd', 'maul', 'pike', 'heavy crossbow', 'longbow', 'lance'];
  
  // Helper to check if a property exists (handles all formats)
  const hasProperty = (propName: string) => {
    const props = itemData.properties;
    const searchTerm = propName.toLowerCase();
    const itemName = (item.name || '').toLowerCase();
    
    // If properties is an array
    if (Array.isArray(props)) {
      const found = props.some((p: any) => {
        if (typeof p === 'string') return p.toLowerCase() === searchTerm;
        if (typeof p === 'object' && p?.name) return p.name.toLowerCase() === searchTerm;
        return false;
      });
      if (found) return true;
    }
    
    // If properties is an object map like { damage: "1d4", weaponProperties: ["finesse", "light"] }
    if (props && typeof props === 'object' && !Array.isArray(props)) {
      // Check weaponProperties array (for crafted items)
      const weaponProps = (props as any).weaponProperties;
      if (Array.isArray(weaponProps)) {
        if (weaponProps.some((p: string) => p.toLowerCase() === searchTerm)) return true;
      }
      // Check if the key exists (e.g., props.finesse)
      const keys = Object.keys(props);
      if (keys.some(k => k.toLowerCase() === searchTerm)) return true;
      // Also check values in case it's stored differently
      const values = Object.values(props);
      if (values.some((v: any) => typeof v === 'string' && v.toLowerCase().includes(searchTerm))) return true;
    }
    
    // Fallback: check the item description for the property name
    // This handles items like Rapier which has description: "Finesse"
    const desc = (item.description || '').toLowerCase();
    if (desc.includes(searchTerm)) return true;
    
    // Also check itemData.damage field for properties like "finesse, light"
    const damageStr = (itemData.damage || '').toLowerCase();
    if (damageStr.includes(searchTerm)) return true;
    
    // PHB lookup: check if the weapon name matches known weapon types
    if (searchTerm === 'finesse' && FINESSE_WEAPONS.some(w => itemName.includes(w))) return true;
    if (searchTerm === 'light' && LIGHT_WEAPONS.some(w => itemName.includes(w))) return true;
    if (searchTerm === 'ammunition' && RANGED_WEAPONS.some(w => itemName.includes(w))) return true;
    if (searchTerm === 'two-handed' && TWO_HANDED_WEAPONS.some(w => itemName.includes(w))) return true;
    
    return false;
  };
  
  // Calculate attack bonus for weapons
  const getAttackBonus = () => {
    const isFinesse = hasProperty('finesse');
    const isRanged = hasProperty('ammunition') || itemData.rangeNormal || itemData.rangeLong;
    
    const magicBonus = itemData.attackBonus || itemData.magicBonus || 0;
    
    let abilityMod = strMod;
    let abilityUsed: 'STR' | 'DEX' = 'STR';
    
    if (isRanged) {
      abilityMod = dexMod;
      abilityUsed = 'DEX';
    } else if (isFinesse) {
      // Finesse weapons always use the HIGHER of STR or DEX
      if (dexMod > strMod) {
        abilityMod = dexMod;
        abilityUsed = 'DEX';
      }
    }
    
    const total = abilityMod + profBonus + magicBonus;
    
    return { total, abilityMod, profBonus, magicBonus, isFinesse, isRanged, abilityUsed };
  };
  
  // Calculate damage for weapons
  const getDamageString = () => {
    // Check multiple sources for damage dice:
    // 1. itemData.damageAmount (equipment browser items)
    // 2. itemData.damage (some items store it here)
    // 3. itemData.properties?.damage (crafted items store it in properties)
    const props = itemData.properties;
    const propsObj = (props && typeof props === 'object' && !Array.isArray(props)) ? props : null;
    const damage = itemData.damageAmount || itemData.damage || propsObj?.damage;
    if (!damage) return null;
    
    const isFinesse = hasProperty('finesse');
    const isRanged = hasProperty('ammunition') || itemData.rangeNormal || itemData.rangeLong;
    
    const magicBonus = itemData.damageBonus || itemData.magicBonus || 0;
    // Also check properties for damageType
    const damageType = itemData.damageType || propsObj?.damageType || '';
    
    let abilityMod = strMod;
    if (isRanged) {
      abilityMod = dexMod;
    } else if (isFinesse) {
      // Finesse weapons always use the HIGHER of STR or DEX
      if (dexMod > strMod) {
        abilityMod = dexMod;
      }
    }
    
    const totalMod = abilityMod + magicBonus;
    const modStr = totalMod >= 0 ? `+${totalMod}` : `${totalMod}`;
    return `${damage}${modStr} ${damageType}`.trim();
  };
  
  // Format properties for display
  const getPropertiesDisplay = () => {
    const props: string[] = [];
    const itemProps = itemData.properties;
    
    if (Array.isArray(itemProps) && itemProps.length > 0) {
      props.push(...itemProps.map((p: any) => {
        // Handle both string and object formats
        const propName = typeof p === 'string' ? p : (p?.name || '');
        const lower = propName.toLowerCase();
        if (lower === 'versatile' && itemData.versatileDamage) {
          return `versatile (${itemData.versatileDamage})`;
        }
        if (lower === 'thrown' && (itemData.rangeNormal || itemData.rangeLong)) {
          return `thrown (${itemData.rangeNormal}/${itemData.rangeLong})`;
        }
        return propName;
      }).filter(Boolean));
    } else if (itemProps && typeof itemProps === 'object') {
      // Handle properties as object - extract from description or known fields
      const desc = (item.description || '').toLowerCase();
      if (desc.includes('finesse')) props.push('Finesse');
      if (desc.includes('light')) props.push('Light');
      if (desc.includes('thrown')) props.push('Thrown');
      if (desc.includes('two-handed')) props.push('Two-handed');
      if (desc.includes('versatile')) props.push('Versatile');
      if (desc.includes('heavy')) props.push('Heavy');
      if (desc.includes('reach')) props.push('Reach');
    }
    
    if (itemData.rangeNormal && !props.some(p => p.toLowerCase().includes('thrown'))) {
      props.push(`range ${itemData.rangeNormal}/${itemData.rangeLong || itemData.rangeNormal * 4}`);
    }
    return props;
  };
  
  // Get AC display for armor
  const getACDisplay = () => {
    if (itemData.acBase) {
      let acStr = `${itemData.acBase}`;
      if (itemData.acDexBonus !== false) {
        if (itemData.maxDexBonus !== undefined && itemData.maxDexBonus !== null) {
          acStr += ` + Dex modifier (max ${itemData.maxDexBonus})`;
        } else if (itemData.armorType?.toLowerCase() === 'light') {
          acStr += ' + Dex modifier';
        }
      }
      return acStr;
    }
    if (itemData.acBonus) {
      return `+${itemData.acBonus}`;
    }
    return null;
  };
  
  const isWeapon = itemData.type?.toLowerCase() === 'weapon' || itemData.category?.toLowerCase() === 'weapon';
  const isArmor = itemData.type?.toLowerCase() === 'armor' || itemData.category?.toLowerCase() === 'armor' || 
                  itemData.category?.toLowerCase() === 'shield' || itemData.name?.toLowerCase().includes('shield');
  const attackInfo = isWeapon ? getAttackBonus() : null;
  const damageStr = isWeapon ? getDamageString() : null;
  const properties = isWeapon ? getPropertiesDisplay() : [];
  const acDisplay = isArmor ? getACDisplay() : null;
  
  return (
    <div className="space-y-2 max-w-xs">
      {/* Header - Item Name */}
      <div className="border-b border-amber-400 pb-2">
        <h4 className="font-display font-bold text-lg text-amber-900 flex items-center gap-2">
          {item.name}
          {itemData.magical && <Sparkles className="w-4 h-4 text-purple-500" />}
        </h4>
        {/* Subheader - Type line in italics like PHB */}
        <p className="text-sm text-amber-700 italic">{getItemTypeHeader()}</p>
      </div>
      
      {/* Weapon Stats Block */}
      {isWeapon && (
        <div className="space-y-1.5 text-sm">
          {attackInfo && character && (
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="font-semibold text-amber-800">Attack:</span>
              <span className="text-amber-900">
                {attackInfo.total >= 0 ? '+' : ''}{attackInfo.total} to hit
              </span>
              <span className="text-xs text-amber-600">
                ({attackInfo.abilityUsed} {attackInfo.abilityMod >= 0 ? '+' : ''}{attackInfo.abilityMod}, 
                prof +{attackInfo.profBonus}
                {attackInfo.magicBonus > 0 && `, magic +${attackInfo.magicBonus}`})
              </span>
            </div>
          )}
          {damageStr && (
            <div className="flex items-baseline gap-2">
              <span className="font-semibold text-amber-800">Damage:</span>
              <span className="text-amber-900">{damageStr}</span>
            </div>
          )}
          {properties.length > 0 && (
            <div className="flex items-baseline gap-2">
              <span className="font-semibold text-amber-800">Properties:</span>
              <span className="text-amber-900 capitalize">{properties.join(', ')}</span>
            </div>
          )}
        </div>
      )}
      
      {/* Armor Stats Block */}
      {isArmor && (
        <div className="space-y-1.5 text-sm">
          {acDisplay && (
            <div className="flex items-baseline gap-2">
              <span className="font-semibold text-amber-800">Armor Class:</span>
              <span className="text-amber-900">{acDisplay}</span>
            </div>
          )}
          {itemData.stealthDisadvantage && (
            <div className="flex items-baseline gap-2">
              <span className="font-semibold text-amber-800">Stealth:</span>
              <span className="text-red-700">Disadvantage</span>
            </div>
          )}
          {itemData.strengthRequirement && (
            <div className="flex items-baseline gap-2">
              <span className="font-semibold text-amber-800">Strength:</span>
              <span className="text-amber-900">Requires STR {itemData.strengthRequirement}</span>
            </div>
          )}
        </div>
      )}
      
      {/* Magic Item Bonuses - check both top-level and properties */}
      {(() => {
        const props = (itemData.properties && typeof itemData.properties === 'object' && !Array.isArray(itemData.properties)) 
          ? itemData.properties as Record<string, any> : {};
        const acBonus = itemData.acBonus || props.acBonus;
        const saveBonus = itemData.savingThrowBonus || props.saveBonus || props.savingThrowBonus;
        const spellAttack = itemData.spellAttackBonus || props.spellAttackBonus;
        const spellDC = itemData.spellSaveDCBonus || props.spellSaveDCBonus;
        const setConstitution = props.setConstitution;
        const setStrength = props.setStrength;
        const setDexterity = props.setDexterity;
        const hasAnyBonus = acBonus || saveBonus || spellAttack || spellDC || setConstitution || setStrength || setDexterity;
        
        if (!hasAnyBonus && !itemData.magical) return null;
        
        return (
          <div className="space-y-1 text-sm">
            {acBonus && (
              <div className="flex items-baseline gap-2">
                <span className="font-semibold text-purple-800">Armor Class:</span>
                <span className="text-purple-900">+{acBonus}</span>
              </div>
            )}
            {saveBonus && (
              <div className="flex items-baseline gap-2">
                <span className="font-semibold text-purple-800">Saving Throws:</span>
                <span className="text-purple-900">+{saveBonus}</span>
              </div>
            )}
            {spellAttack && (
              <div className="flex items-baseline gap-2">
                <span className="font-semibold text-purple-800">Spell Attack:</span>
                <span className="text-purple-900">+{spellAttack}</span>
              </div>
            )}
            {spellDC && (
              <div className="flex items-baseline gap-2">
                <span className="font-semibold text-purple-800">Spell Save DC:</span>
                <span className="text-purple-900">+{spellDC}</span>
              </div>
            )}
            {setConstitution && (
              <div className="flex items-baseline gap-2">
                <span className="font-semibold text-purple-800">Constitution:</span>
                <span className="text-purple-900">Set to {setConstitution}</span>
              </div>
            )}
            {setStrength && (
              <div className="flex items-baseline gap-2">
                <span className="font-semibold text-purple-800">Strength:</span>
                <span className="text-purple-900">Set to {setStrength}</span>
              </div>
            )}
            {setDexterity && (
              <div className="flex items-baseline gap-2">
                <span className="font-semibold text-purple-800">Dexterity:</span>
                <span className="text-purple-900">Set to {setDexterity}</span>
              </div>
            )}
          </div>
        );
      })()}
      
      {/* Attunement - check both top-level and properties */}
      {(() => {
        const props = (itemData.properties && typeof itemData.properties === 'object' && !Array.isArray(itemData.properties)) 
          ? itemData.properties as Record<string, any> : {};
        const requiresAttunement = itemData.requiresAttunement || props.requiresAttunement;
        const attunementRestriction = itemData.attunementRestriction || props.attunementRestriction;
        
        if (!requiresAttunement) return null;
        
        return (
          <p className="text-sm text-purple-700 italic flex items-center gap-1">
            <Sparkles className="w-3 h-3" />
            (Requires Attunement{attunementRestriction ? ` ${attunementRestriction}` : ''})
          </p>
        );
      })()}
      
      {/* Weight and Value */}
      <div className="flex gap-4 text-xs text-amber-600">
        {itemData.weight !== undefined && itemData.weight > 0 && (
          <span>{itemData.weight} lb.</span>
        )}
        {itemData.costValue && (
          <span>{itemData.costValue} {itemData.costUnit || 'gp'}</span>
        )}
      </div>
      
      {/* Description - Italicized like PHB flavor text */}
      {item.description && (
        <div className="border-t border-amber-300 pt-2">
          <p className="text-sm text-amber-800 italic leading-relaxed max-h-32 overflow-y-auto">
            {item.description}
          </p>
        </div>
      )}
      
      {/* Quantity if more than 1 */}
      {item.quantity > 1 && (
        <p className="text-xs text-amber-600 font-medium">
          Quantity: {item.quantity}
        </p>
      )}
    </div>
  );
}

interface InventoryItem {
  id: string;
  name: string;
  quantity: number;
  type: string;
  weight?: number;
  value?: string;
  description?: string;
  equipped?: boolean;
  isConsumable?: boolean;
}

interface Coins {
  cp: number;
  sp: number;
  ep: number;
  gp: number;
  pp: number;
}

const CLASS_COLORS: Record<string, string> = {
  barbarian: "from-red-600 to-red-800",
  bard: "from-pink-500 to-purple-600",
  cleric: "from-yellow-400 to-amber-600",
  druid: "from-green-500 to-emerald-700",
  fighter: "from-orange-500 to-red-600",
  monk: "from-cyan-400 to-blue-600",
  paladin: "from-yellow-300 to-amber-500",
  ranger: "from-green-600 to-teal-700",
  rogue: "from-gray-600 to-gray-800",
  sorcerer: "from-red-500 to-purple-600",
  warlock: "from-purple-600 to-indigo-800",
  wizard: "from-blue-500 to-indigo-700",
};

function getModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

function formatModifier(mod: number): string {
  return mod >= 0 ? `+${mod}` : `${mod}`;
}

function getProficiencyBonus(level: number): number {
  if (level >= 17) return 6;
  if (level >= 13) return 5;
  if (level >= 9) return 4;
  if (level >= 5) return 3;
  return 2;
}

function calculateMaxHP(level: number, conMod: number, hitDie: number): number {
  const level1HP = hitDie + conMod;
  if (level === 1) return Math.max(1, level1HP);
  const avgRoll = Math.ceil(hitDie / 2) + 1;
  return Math.max(1, level1HP) + (level - 1) * Math.max(1, avgRoll + conMod);
}

function getHitDie(className: string): number {
  const hitDice: Record<string, number> = {
    barbarian: 12,
    fighter: 10,
    paladin: 10,
    ranger: 10,
    bard: 8,
    cleric: 8,
    druid: 8,
    monk: 8,
    rogue: 8,
    warlock: 8,
    sorcerer: 6,
    wizard: 6,
  };
  return hitDice[className.toLowerCase()] || 8;
}

const SPELLCASTING_CLASSES = ['wizard', 'sorcerer', 'cleric', 'druid', 'bard', 'warlock', 'paladin', 'ranger', 'artificer'];

// Equipment Slot Icons mapping
const SLOT_ICONS: Record<EquipmentSlotId, React.ReactNode> = {
  head: <Crown className="w-5 h-5" />,
  neck: <Gem className="w-5 h-5" />,
  back: <Shirt className="w-5 h-5" />,
  chest: <Shield className="w-5 h-5" />,
  wrists: <Watch className="w-5 h-5" />,
  hands: <Hand className="w-5 h-5" />,
  waist: <Circle className="w-5 h-5" />,
  ring1: <Circle className="w-4 h-4" />,
  ring2: <Circle className="w-4 h-4" />,
  feet: <Footprints className="w-5 h-5" />,
  mainHand: <Swords className="w-5 h-5" />,
  offHand: <Shield className="w-5 h-5" />,
  ammunition: <Target className="w-5 h-5" />,
};

interface EquipmentSlotProps {
  slotId: EquipmentSlotId;
  item?: InventoryItem;
  onUnequip: (itemId: string) => void;
  onEquip: (itemId: string, slotId: EquipmentSlotId) => void;
  canAcceptItem: (itemId: string, slotId: EquipmentSlotId) => boolean;
  character?: {
    str: number;
    dex: number;
    con: number;
    int: number;
    wis: number;
    cha: number;
    level: number;
    class: string;
  };
}

function EquipmentSlot({ slotId, item, onUnequip, onEquip, canAcceptItem, character }: EquipmentSlotProps) {
  const slotInfo = EQUIPMENT_SLOTS[slotId];
  const icon = SLOT_ICONS[slotId];
  const [isDragOver, setIsDragOver] = useState(false);
  const [canDrop, setCanDrop] = useState(false);
  
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    const itemId = e.dataTransfer.types.includes('text/plain') ? 'pending' : '';
    if (itemId && !item) {
      setIsDragOver(true);
    }
  };
  
  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    if (!item) {
      setIsDragOver(true);
      try {
        const itemId = e.dataTransfer.getData('text/plain');
        if (itemId) {
          setCanDrop(canAcceptItem(itemId, slotId));
        }
      } catch {
        setCanDrop(true);
      }
    }
  };
  
  const handleDragLeave = () => {
    setIsDragOver(false);
    setCanDrop(false);
  };
  
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    setCanDrop(false);
    const itemId = e.dataTransfer.getData('text/plain');
    if (itemId && canAcceptItem(itemId, slotId)) {
      onEquip(itemId, slotId);
    }
  };
  
  return (
    <HoverCard openDelay={200} closeDelay={100}>
      <HoverCardTrigger asChild>
        <div
          className={`w-16 h-16 rounded-lg border-2 flex flex-col items-center justify-center cursor-pointer transition-all ${
            item 
              ? 'border-amber-400 bg-amber-50 shadow-md hover:shadow-lg' 
              : isDragOver 
                ? canDrop 
                  ? 'border-green-400 bg-green-50 border-solid ring-2 ring-green-200'
                  : 'border-red-400 bg-red-50 border-solid'
                : 'border-dashed border-gray-300 bg-gray-50 hover:bg-gray-100'
          }`}
          data-testid={`equipment-slot-${slotId}`}
          onDragOver={handleDragOver}
          onDragEnter={handleDragEnter}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <div className={`${item ? 'text-amber-600' : isDragOver && canDrop ? 'text-green-600' : 'text-gray-400'}`}>
            {icon}
          </div>
          <span className={`text-[10px] mt-1 ${item ? 'text-amber-700 font-medium' : isDragOver && canDrop ? 'text-green-700 font-medium' : 'text-gray-400'}`}>
            {slotInfo.name}
          </span>
        </div>
      </HoverCardTrigger>
      <HoverCardContent className="w-80 p-4 parchment-light">
        {item ? (
          <div className="space-y-2">
            <div className="flex justify-end">
              <Button
                size="sm"
                variant="ghost"
                className="h-6 w-6 p-0 text-red-500 hover:text-red-700"
                onClick={() => onUnequip(item.id)}
                data-testid={`button-unequip-${slotId}`}
              >
                <X className="w-4 h-4" />
              </Button>
            </div>
            <ItemTooltip item={item} character={character} />
          </div>
        ) : (
          <div className="text-center text-amber-700">
            <p className="font-medium">{slotInfo.name}</p>
            <p className="text-xs mt-1 text-amber-600">{slotInfo.description}</p>
            <p className="text-xs mt-2 text-amber-500 italic">Drag item here to equip</p>
          </div>
        )}
      </HoverCardContent>
    </HoverCard>
  );
}

export default function CharacterSheet() {
  const { id } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  
  const [activeTab, setActiveTab] = useState("overview");
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [editedInventory, setEditedInventory] = useState<InventoryItem[]>([]);
  const [editedCoins, setEditedCoins] = useState<Coins>({ cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 });
  const [preparedSpells, setPreparedSpells] = useState<string[]>([]);
  const [showAddItemDialog, setShowAddItemDialog] = useState(false);
  const [showEquipmentBrowser, setShowEquipmentBrowser] = useState(false);
  const [showLevelUpModal, setShowLevelUpModal] = useState(false);
  const [isLeveling, setIsLeveling] = useState(false);
  const [levelUpResult, setLevelUpResult] = useState<any>(null);
  const [asiChoices, setAsiChoices] = useState<Record<string, number>>({});
  const [selectedSubclass, setSelectedSubclass] = useState<string | null>(null);
  const [equipmentSearch, setEquipmentSearch] = useState("");
  const [equipmentRarity, setEquipmentRarity] = useState<string>("");
  const [equipmentCategory, setEquipmentCategory] = useState<string>("");
  const [equipmentMagical, setEquipmentMagical] = useState<string>("");
  const [selectedItemDetail, setSelectedItemDetail] = useState<any>(null);
  const [newItem, setNewItem] = useState<Partial<InventoryItem>>({ name: "", quantity: 1, type: "gear" });
  const [bankSearch, setBankSearch] = useState("");
  const [depositQuantity, setDepositQuantity] = useState<Record<string, number>>({});
  const [withdrawQuantity, setWithdrawQuantity] = useState<Record<string, number>>({});
  const [coinTransferAmount, setCoinTransferAmount] = useState<Record<string, number>>({ cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 });

  const { data: character, isLoading, error } = useQuery({
    queryKey: ['character', id],
    queryFn: () => getCharacter(id!),
    enabled: !!id && isAuthenticated,
    staleTime: 0, // Always fetch fresh data for real-time inventory updates
    refetchOnWindowFocus: true,
    refetchOnMount: 'always', // Force refetch when navigating back from exploration
  });

  const isSpellcaster = character ? SPELLCASTING_CLASSES.includes(character.class.toLowerCase()) : false;
  
  const MAX_ATTUNEMENT_SLOTS=character?attunementLimit(character):3;
  const equipmentStats = useMemo(()=>loadout({inventory:editedInventory,equipment:{}}).stats,[editedInventory]);
  const combatPreview=useMemo(()=>{
    if(!character)return null;
    const sheet=resolveCharacter({...character,inventory:editedInventory,equipment:{}});
    return {...getCharacterCombatStats(sheet.hero),weapon:sheet.weapon?.name??"Unarmed strike",
      attacks:sheet.attacks,criticalAt:sheet.criticalAt,style:sheet.style};
  },[character,editedInventory]);

  const acBreakdown = useMemo((): ACBreakdown => {
    if (!character) return {
      total: 10,
      base: 10,
      dexBonus: 0,
      shieldBonus: 0,
      armorMagicBonus: 0,
      shieldMagicBonus: 0,
      otherBonuses: 0,
      sources: [],
      isNaturalArmor: false,
      isUnarmoredDefense: false,
    };
    
    const buildEquipmentFromStats = () => {
      const equipment: Record<string, any> = {};
      for (const { slot, item } of equipmentStats.equippedItems) {
        equipment[slot] = item;
      }
      return equipment;
    };
    
    const characterWithEditedEquipment = {
      ...character,
      inventory: editedInventory,
      equipment: buildEquipmentFromStats(),
    };
    
    return calculateACWithBreakdown(characterWithEditedEquipment as any);
  }, [character, editedInventory, equipmentStats]);
  
  const calculatedAC = acBreakdown.total;
  
  const calculatedSpeed=combatPreview?.speed??30;

  const { data: classSpells = [] } = useQuery({
    queryKey: ['class-spells-db', character?.class],
    queryFn: async () => {
      if (!character) return [];
      return getSpellsByClass(character.class);
    },
    enabled: !!character && isSpellcaster,
  });

  // Equipment query (mundane + magic)
  const { data: equipmentData, isLoading: equipmentLoading } = useQuery({
    queryKey: ['equipment', equipmentSearch, equipmentRarity, equipmentCategory, equipmentMagical],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (equipmentSearch) params.append('search', equipmentSearch);
      if (equipmentRarity) params.append('rarity', equipmentRarity);
      if (equipmentCategory) params.append('category', equipmentCategory);
      if (equipmentMagical) params.append('magical', equipmentMagical);
      params.append('limit', '100');
      
      const response = await fetch(`/api/equipment?${params.toString()}`);
      if (!response.ok) throw new Error('Failed to fetch equipment');
      return response.json();
    },
    enabled: showEquipmentBrowser,
    staleTime: 60000,
  });
  
  const equipmentItems = equipmentData?.items || [];

  // Profession progress query for trade skills (uses character?.id after character loads)
  const { data: professionProgress = [] } = useQuery({
    queryKey: ['profession-progress', character?.id],
    queryFn: async () => {
      if (!character?.id) return [];
      const response = await fetch(`/api/trade/characters/${character.id}/professions`);
      if (!response.ok) return [];
      return response.json();
    },
    enabled: !!character?.id && isAuthenticated,
    staleTime: 30000,
  });

  // Active crafting projects query (uses character?.id after character loads)
  const { data: craftingProjects = [] } = useQuery({
    queryKey: ['crafting-projects', character?.id],
    queryFn: async () => {
      if (!character?.id) return [];
      const response = await fetch(`/api/trade/characters/${character.id}/projects`);
      if (!response.ok) return [];
      return response.json();
    },
    enabled: !!character?.id && isAuthenticated,
    staleTime: 10000,
    refetchInterval: 30000, // Refresh every 30 seconds for timer sync
  });

  const updateMutation = useMutation({
    mutationFn: (data: Partial<Character>) => updateCharacter(id!, data),
    onSuccess: (updatedCharacter) => {
      queryClient.setQueryData(['character', id], updatedCharacter);
      queryClient.invalidateQueries({ queryKey: ['characters'] });
      setHasUnsavedChanges(false);
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to save changes. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Refs for auto-save
  const autoSaveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isInitialLoadRef = useRef(true);
  const initialLoadTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Helper to clear auto-save timeout
  const clearAutoSaveTimeout = () => {
    if (autoSaveTimeoutRef.current) {
      clearTimeout(autoSaveTimeoutRef.current);
      autoSaveTimeoutRef.current = null;
    }
  };

  // Initialize local state when character loads or character data changes
  const characterId = character?.id;
  const characterInventoryJson = JSON.stringify(character?.inventory || []);
  const characterCoinsJson = JSON.stringify(character?.coins || {});
  const characterSpellsJson = JSON.stringify((character?.spells as any)?.prepared || []);
  
  useEffect(() => {
    if (character) {
      isInitialLoadRef.current = true;
      clearAutoSaveTimeout();
      
      const inv = (character.inventory as InventoryItem[]) || [];
      setEditedInventory(inv);
      setEditedCoins((character.coins as Coins) || { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 });
      const spells = (character.spells as { prepared?: string[] }) || {};
      setPreparedSpells(spells.prepared || []);
      
      if (initialLoadTimeoutRef.current) {
        clearTimeout(initialLoadTimeoutRef.current);
      }
      initialLoadTimeoutRef.current = setTimeout(() => {
        isInitialLoadRef.current = false;
        initialLoadTimeoutRef.current = null;
      }, 100);
    }
    
    return () => {
      if (initialLoadTimeoutRef.current) {
        clearTimeout(initialLoadTimeoutRef.current);
        initialLoadTimeoutRef.current = null;
      }
    };
  }, [characterId, characterInventoryJson, characterCoinsJson, characterSpellsJson]);

  // Auto-save when inventory, coins, or spells change
  useEffect(() => {
    clearAutoSaveTimeout();
    
    if (isInitialLoadRef.current || !hasUnsavedChanges || !character || updateMutation.isPending) {
      return;
    }

    autoSaveTimeoutRef.current = setTimeout(() => {
      autoSaveTimeoutRef.current = null;
      updateMutation.mutate({
        inventory: editedInventory as any,
        coins: editedCoins as any,
        spells: { prepared: preparedSpells } as any,
      });
    }, 1000);

    return clearAutoSaveTimeout;
  }, [editedInventory, editedCoins, preparedSpells, hasUnsavedChanges, character, updateMutation.isPending]);

  // All useMemo hooks must be before early returns
  const spellsByLevel = useMemo(() => {
    const grouped: Record<number, DndSpell[]> = {};
    classSpells.forEach((spell: DndSpell) => {
      const level = typeof spell.level === 'string' 
        ? (spell.level.toLowerCase() === 'cantrip' ? 0 : parseInt(spell.level) || 0)
        : spell.level;
      if (!grouped[level]) grouped[level] = [];
      grouped[level].push(spell);
    });
    return grouped;
  }, [classSpells]);

  // Computed values that don't need to be hooks
  const classKey = character?.class?.toLowerCase() || '';
  const classColor = CLASS_COLORS[classKey] || "from-gray-500 to-gray-700";
  const profBonus = getProficiencyBonus(character?.level || 1);
  const conMod = getModifier(character?.con || 10);
  const hitDie = getHitDie(character?.class || 'fighter');
  const maxHP = combatPreview?.maxHp??1;

  // Spellcasting calculations
  const spellcastingInfo = character ? getSpellcastingInfo(character.class) : null;
  const maxSpellLevel = character ? getMaxSpellLevel(character.class, character.level) : 0;
  const maxPreparedSpells = character ? getMaxPreparedSpells(
    character.class,
    character.level,
    { int: character.int || 10, wis: character.wis || 10, cha: character.cha || 10 }
  ) : 0;
  const spellLimitLabel = character ? getSpellLimitLabel(character.class) : 'Prepared Spells';
  const isAtSpellLimit = preparedSpells.filter(s => {
    const spell = classSpells.find((cs: DndSpell) => cs.name === s);
    return spell && (typeof spell.level === 'number' ? spell.level : parseInt(spell.level as string) || 0) > 0;
  }).length >= maxPreparedSpells;

  // Early returns after all hooks
  if (authLoading || isLoading) {
    return (
      <div className="min-h-screen parchment flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-12 h-12 text-amber-600 animate-spin mx-auto mb-4" />
          <p className="text-amber-800 font-display text-lg">Loading character...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    setLocation("/auth");
    return null;
  }

  if (error || !character) {
    return (
      <div className="min-h-screen parchment flex items-center justify-center">
        <Card className="p-8 text-center">
          <h2 className="text-xl font-display text-red-800 mb-4">Character Not Found</h2>
          <p className="text-amber-700 mb-4">This character doesn't exist or you don't have permission to view it.</p>
          <Link href="/characters">
            <Button variant="outline">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Characters
            </Button>
          </Link>
        </Card>
      </div>
    );
  }

  const handleCoinChange = (coinType: keyof Coins, value: number) => {
    setEditedCoins(prev => ({ ...prev, [coinType]: Math.max(0, value) }));
    setHasUnsavedChanges(true);
  };

  const handleAddItem = () => {
    if (!newItem.name) return;
    const item: InventoryItem = {
      id: `item-${Date.now()}`,
      name: newItem.name,
      quantity: newItem.quantity || 1,
      type: newItem.type || "gear",
      isConsumable: newItem.type === "consumable",
    };
    setEditedInventory(prev => [...prev, item]);
    setNewItem({ name: "", quantity: 1, type: "gear" });
    setShowAddItemDialog(false);
    setHasUnsavedChanges(true);
  };

  const handleRemoveItem = (itemId: string) => {
    setEditedInventory(prev => prev.filter(i => i.id !== itemId));
    setHasUnsavedChanges(true);
  };

  const handleItemQuantityChange = (itemId: string, delta: number) => {
    setEditedInventory(prev => prev.map(item => {
      if (item.id === itemId) {
        const newQty = Math.max(0, item.quantity + delta);
        if (newQty === 0) return item;
        return { ...item, quantity: newQty };
      }
      return item;
    }));
    setHasUnsavedChanges(true);
  };

  const handleUnequipItem = (itemId: string) => {
    setEditedInventory(prev => prev.map(item => {
      if (item.id === itemId) {
        return { ...item, equipped: false, equippedSlot: undefined } as any;
      }
      return item;
    }));
    setHasUnsavedChanges(true);
    toast({
      title: "Item Unequipped",
      description: "The item has been removed from its equipment slot.",
    });
  };
  
  const canAcceptItemInSlot = (itemId: string, slotId: EquipmentSlotId): boolean => {
    const item = editedInventory.find(i => i.id === itemId) as any;
    if (!item) return false;
    
    const slotDef = EQUIPMENT_SLOTS[slotId];
    const itemCategory = item.category || item.type;
    const itemSubtype = (item.subtype || item.name || '').toLowerCase();
    const itemName = (item.name || '').toLowerCase();
    
    if (itemCategory && slotDef.validCategories.includes(itemCategory)) {
      return true;
    }
    
    if (slotDef.validSubtypes && slotDef.validSubtypes.length > 0) {
      for (const validSubtype of slotDef.validSubtypes) {
        if (itemSubtype.includes(validSubtype)) {
          return true;
        }
      }
    }
    
    if (slotId === 'mainHand' || slotId === 'offHand') {
      if (item.type === 'weapon' || itemCategory === 'weapon') return true;
    }
    
    if (slotId === 'chest' && item.type === 'armor') return true;
    
    // Special handling for crafted items - check item type directly
    if ((slotId === 'ring1' || slotId === 'ring2') && (item.type === 'ring' || itemName.includes('ring'))) {
      return true;
    }
    if (slotId === 'neck' && (item.type === 'amulet' || itemName.includes('amulet') || itemName.includes('necklace') || itemName.includes('pendant'))) {
      return true;
    }
    
    return false;
  };
  
  const handleEquipToSlot = (itemId: string, slotId: EquipmentSlotId) => {
    if (!canAcceptItemInSlot(itemId, slotId)) {
      toast({
        title: "Cannot Equip",
        description: "This item cannot be equipped in that slot.",
        variant: "destructive",
      });
      return;
    }
    
    const existingInSlot = editedInventory.find(i => (i as any).equippedSlot === slotId);
    if (existingInSlot) {
      handleUnequipItem(existingInSlot.id);
    }
    
    setEditedInventory(prev => prev.map(item => {
      if (item.id === itemId) {
        return { ...item, equipped: true, equippedSlot: slotId } as any;
      }
      return item;
    }));
    setHasUnsavedChanges(true);
    
    const item = editedInventory.find(i => i.id === itemId);
    toast({
      title: "Item Equipped",
      description: `${item?.name || 'Item'} equipped to ${EQUIPMENT_SLOTS[slotId].name}.`,
    });
  };

  const handleToggleAttunement = (itemId: string) => {
    const currentItem = editedInventory.find(i => i.id === itemId);
    if (!currentItem) return;
    
    const isCurrentlyAttuned = (currentItem as any).attuned;
    const attunedCount = editedInventory.filter(i => (i as any).attuned).length;
    
    // Check if we can attune (limit of 3)
    if (!isCurrentlyAttuned && attunedCount >= MAX_ATTUNEMENT_SLOTS) {
      toast({
        title: "Attunement Limit Reached",
        description: `You can only attune to ${MAX_ATTUNEMENT_SLOTS} magic items at once. Unattune from another item first.`,
        variant: "destructive",
      });
      return;
    }
    
    setEditedInventory(prev => prev.map(item => {
      if (item.id === itemId) {
        return { ...item, attuned: !isCurrentlyAttuned } as any;
      }
      return item;
    }));
    setHasUnsavedChanges(true);
    
    toast({
      title: isCurrentlyAttuned ? "Attunement Broken" : "Item Attuned",
      description: isCurrentlyAttuned 
        ? "You are no longer attuned to this item."
        : "You have attuned to this magic item.",
    });
  };

  const handleAddEquipmentItem = (item: any) => {
    const itemType = item.category === 'weapon' ? 'weapon' :
                     item.category === 'armor' || item.category === 'shield' ? 'armor' :
                     item.category === 'potion' ? 'consumable' :
                     item.magical ? 'magic' : 'gear';
    
    const isStackable = item.category === 'potion' || 
                        item.category === 'consumable' || 
                        item.category === 'crafting' || 
                        item.category === 'ammunition' ||
                        itemType === 'consumable';
    const stackLimit = isStackable ? 100 : 1;
    
    if (isStackable) {
      const existingItem = editedInventory.find(i => {
        if (i.name !== item.name) return false;
        if (i.type !== itemType) return false;
        const itemQty = i.quantity || 1;
        const itemStackLimit = (i as any).stackLimit || stackLimit;
        return itemQty < itemStackLimit;
      });
      
      if (existingItem) {
        const currentQty = existingItem.quantity || 1;
        const effectiveStackLimit = (existingItem as any).stackLimit || stackLimit;
        
        setEditedInventory(prev => prev.map(i => {
          if (i.id === existingItem.id) {
            return { 
              ...i, 
              quantity: Math.min(currentQty + 1, effectiveStackLimit),
              isStackable: true,
              stackLimit: effectiveStackLimit,
            } as any;
          }
          return i;
        }));
        setHasUnsavedChanges(true);
        
        toast({
          title: "Item Stacked",
          description: `${item.name} added to existing stack (${Math.min(currentQty + 1, effectiveStackLimit)}/${effectiveStackLimit}).`,
        });
        return;
      }
    }
    
    const newInventoryItem: InventoryItem = {
      id: `${item.slug || item.id}_${Date.now()}`,
      name: item.name,
      quantity: 1,
      type: itemType,
      description: item.description || '',
      equipped: false,
      weight: item.weight,
      value: item.costValue ? `${item.costValue} ${item.costUnit || 'gp'}` : undefined,
      rarity: item.rarity,
      requiresAttunement: item.requiresAttunement,
      attunementRequirement: item.attunementRestriction,
      acBase: item.acBase,
      acBonus: item.acBonus,
      attackBonus: item.attackBonus,
      damageBonus: item.damageBonus,
      damageAmount: item.damageAmount,
      damageType: item.damageType,
      properties: item.properties,
      validSlots: item.validSlots,
      magical: item.magical,
      sourceSlug: item.slug,
      isStackable,
      stackLimit: isStackable ? stackLimit : undefined,
      isConsumable: item.category === 'potion' || item.category === 'consumable',
    } as any;
    
    setEditedInventory(prev => [...prev, newInventoryItem]);
    setHasUnsavedChanges(true);
    
    toast({
      title: "Item Added",
      description: `${item.name} has been added to your inventory.`,
    });
  };

  const handleTogglePreparedSpell = (spellName: string, spellLevel: number) => {
    const spell = classSpells.find((s: DndSpell) => s.name === spellName);
    const level = spellLevel;
    
    // Check if spell level is accessible
    if (level > 0 && level > maxSpellLevel) {
      toast({
        title: "Spell Too High Level",
        description: `You need to be a higher level to ${spellcastingInfo?.type === 'known' ? 'learn' : 'prepare'} level ${level} spells.`,
        variant: "destructive",
      });
      return;
    }
    
    setPreparedSpells(prev => {
      if (prev.includes(spellName)) {
        return prev.filter(s => s !== spellName);
      }
      
      // Count non-cantrip spells for limit check
      const currentNonCantrips = prev.filter(s => {
        const sp = classSpells.find((cs: DndSpell) => cs.name === s);
        const spLevel = sp ? (typeof sp.level === 'number' ? sp.level : parseInt(sp.level as string) || 0) : 0;
        return spLevel > 0;
      }).length;
      
      // Check if at limit (cantrips don't count toward limit)
      if (level > 0 && currentNonCantrips >= maxPreparedSpells) {
        toast({
          title: "Spell Limit Reached",
          description: `You can only ${spellcastingInfo?.type === 'known' ? 'know' : 'prepare'} ${maxPreparedSpells} spells at your current level.`,
          variant: "destructive",
        });
        return prev;
      }
      
      return [...prev, spellName];
    });
    setHasUnsavedChanges(true);
  };

  return (
    <div className="min-h-screen parchment">
      {/* Sticky Header */}
      <div className="sticky top-0 z-50 bg-gradient-to-b from-amber-100 to-amber-50 border-b-2 border-amber-300 shadow-lg">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center gap-6">
            {/* Back Button */}
            <Link href="/characters">
              <Button variant="ghost" size="sm" className="text-amber-700 hover:text-amber-900" data-testid="button-back">
                <ArrowLeft className="w-5 h-5" />
              </Button>
            </Link>

            {/* Portrait */}
            <div className={`flex-shrink-0 w-16 h-16 rounded-xl bg-gradient-to-br ${classColor} flex items-center justify-center text-white shadow-lg border-2 border-amber-200 overflow-hidden`}>
              {character.portraitUrl ? (
                <img src={character.portraitUrl} alt={character.name} className="w-full h-full object-cover" />
              ) : (
                <span className="text-2xl font-bold font-display">{character.name.charAt(0)}</span>
              )}
            </div>

            {/* Character Info */}
            <div className="flex-1 min-w-0">
              <h1 className="text-2xl font-display text-amber-900 truncate">{character.name}</h1>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-amber-700">
                <Badge className={`bg-gradient-to-r ${classColor} text-white border-0 flex-shrink-0`}>
                  Level {character.level} {character.class}{character.subclass ? ` (${getSubclassOptions(character.class).find(s => s.id === character.subclass)?.name || character.subclass})` : ''}
                </Badge>
                <span className="whitespace-nowrap">{character.subrace || character.race}</span>
                {character.background && <span className="whitespace-nowrap">• {character.background}</span>}
              </div>
            </div>

            {/* Quick Stats */}
            <div className="hidden md:flex items-center gap-6">
              <div className="text-center">
                <div className="flex items-center gap-1 text-red-600">
                  <Heart className="w-4 h-4 fill-current" />
                  <span className="font-bold text-lg">{maxHP}</span>
                </div>
                <div className="text-xs text-amber-600">HP</div>
              </div>
              <div className="text-center">
                <div className="flex items-center gap-1 text-blue-600">
                  <Shield className="w-4 h-4" />
                  <span className="font-bold text-lg">{calculatedAC}</span>
                </div>
                <div className="text-xs text-amber-600">AC</div>
              </div>
              <div className="text-center">
                <div className="font-bold text-lg text-amber-800">+{profBonus}</div>
                <div className="text-xs text-amber-600">Prof</div>
              </div>
            </div>

            {/* XP Progress Bar */}
            <div className="hidden lg:flex flex-col gap-1 min-w-[200px]" data-testid="xp-progress-section">
              <div className="flex items-center justify-between text-xs">
                <span className="text-amber-700 font-medium flex items-center gap-1">
                  <Star className="w-3 h-3 text-yellow-500 fill-current" />
                  Experience
                </span>
                <span className="text-amber-600 font-bold">
                  {formatXPProgress(character.experience || 0, character.level)}
                </span>
              </div>
              <div className="relative">
                <Progress 
                  value={getXPProgressPercent(character.experience || 0, character.level)} 
                  className="h-3 bg-amber-200/50 border border-amber-300"
                />
                <div 
                  className="absolute inset-0 h-3 rounded-full overflow-hidden"
                  style={{
                    background: `linear-gradient(90deg, 
                      rgba(251,191,36,0.8) 0%, 
                      rgba(245,158,11,0.9) ${getXPProgressPercent(character.experience || 0, character.level)}%, 
                      rgba(217,119,6,0.3) ${getXPProgressPercent(character.experience || 0, character.level)}%,
                      transparent 100%)`,
                    width: `${getXPProgressPercent(character.experience || 0, character.level)}%`,
                    boxShadow: canLevelUp(character.experience || 0, character.level) 
                      ? '0 0 10px rgba(251,191,36,0.8), 0 0 20px rgba(251,191,36,0.4)' 
                      : 'none',
                    animation: canLevelUp(character.experience || 0, character.level) 
                      ? 'pulse 2s ease-in-out infinite' 
                      : 'none'
                  }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px] text-amber-600">
                <span>Level {character.level}</span>
                {character.level < 20 ? (
                  <span className={canLevelUp(character.experience || 0, character.level) ? 'text-green-600 font-bold' : ''}>
                    {canLevelUp(character.experience || 0, character.level) 
                      ? '✨ Ready to Level Up!' 
                      : `${getXPToNextLevel(character.experience || 0, character.level).toLocaleString()} XP to Level ${character.level + 1}`}
                  </span>
                ) : (
                  <span className="text-amber-500 font-bold">MAX LEVEL</span>
                )}
              </div>
            </div>

            {/* Echoing Threshold Button */}
            <Link href={`/threshold/${id}`}>
              <Button
                variant="outline"
                size="sm"
                className="hidden md:flex items-center gap-2 border-purple-400 bg-purple-50 text-purple-800 hover:bg-purple-100"
                data-testid="button-threshold"
              >
                <Sword className="w-4 h-4" />
                The Threshold
              </Button>
            </Link>

            {/* Trade Skills Button */}
            <Link href={`/trade/${id}`}>
              <Button
                variant="outline"
                size="sm"
                className="hidden md:flex items-center gap-2 border-amber-400 bg-amber-50 text-amber-800 hover:bg-amber-100"
                data-testid="button-trade-skills"
              >
                <Hammer className="w-4 h-4" />
                Trade Skills
              </Button>
            </Link>

            {/* Auto-save Status Indicator */}
            <div 
              className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm ${
                updateMutation.isPending 
                  ? 'bg-amber-100 text-amber-800' 
                  : hasUnsavedChanges 
                    ? 'bg-amber-50 text-amber-700' 
                    : 'bg-green-100 text-green-800'
              }`}
              data-testid="autosave-status"
            >
              {updateMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : hasUnsavedChanges ? (
                <>
                  <Save className="w-4 h-4" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>All changes saved</span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 py-6">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-5 mb-6 bg-amber-100 border border-amber-300">
            <TabsTrigger value="overview" className="data-[state=active]:bg-amber-200 font-display" data-testid="tab-overview">
              <User className="w-4 h-4 mr-2" />
              Overview
            </TabsTrigger>
            <TabsTrigger value="inventory" className="data-[state=active]:bg-amber-200 font-display" data-testid="tab-inventory">
              <Package className="w-4 h-4 mr-2" />
              Inventory
            </TabsTrigger>
            <TabsTrigger value="bank" className="data-[state=active]:bg-amber-200 font-display" data-testid="tab-bank">
              <Landmark className="w-4 h-4 mr-2" />
              Bank
            </TabsTrigger>
            <TabsTrigger value="spells" className="data-[state=active]:bg-amber-200 font-display" data-testid="tab-spells">
              <Sparkles className="w-4 h-4 mr-2" />
              Spells
            </TabsTrigger>
            <TabsTrigger value="levelup" className="data-[state=active]:bg-amber-200 font-display" data-testid="tab-levelup">
              <TrendingUp className="w-4 h-4 mr-2" />
              Level Up
            </TabsTrigger>
          </TabsList>

          {/* Overview Tab */}
          <TabsContent value="overview" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {/* Ability Scores with Detailed Breakdown */}
              {(() => {
                // Use stored abilityBreakdown if available (new characters)
                // Otherwise fallback to estimation for legacy characters
                const abilityBreakdown = character.abilityBreakdown as any;
                const hasBreakdownData = abilityBreakdown && !abilityBreakdown.legacyImport;
                
                // Calculate racial ability score bonuses (fallback for legacy)
                const raceName = character.subrace || character.race || 'human';
                const racialBonuses = getRacialAbilityScoreBonuses(raceName);
                
                // Get magic item bonuses from equipped items
                // Returns both additive bonuses and "set to" effects
                const getMagicItemEffects = (ability: string): { 
                  additive: { bonus: number; sources: string[] };
                  setTo: { value: number; source: string } | null;
                } => {
                  let additiveBonus = 0;
                  const additiveSources: string[] = [];
                  let setToEffect: { value: number; source: string } | null = null;
                  const equipment = character.equipment as any || {};
                  
                  // Check all equipment slots for stat modifiers
                  Object.values(equipment).forEach((item: any) => {
                    if (!item || typeof item !== 'object') return;
                    
                    // Check if item requires attunement - if so, must be attuned
                    if (item.requiresAttunement && !item.attuned) {
                      return;
                    }
                    
                    // Check if item grants stat modifiers (using EquipmentItem.statModifiers format)
                    if (item.statModifiers && Array.isArray(item.statModifiers)) {
                      item.statModifiers.forEach((mod: { stat: string; value: number; type?: string }) => {
                        const modStat = mod.stat.toLowerCase();
                        const targetAbility = ability.toLowerCase();
                        if (modStat === targetAbility || 
                            modStat === ABILITY_FULL_NAMES[targetAbility]?.toLowerCase()) {
                          // Check if this is a "set to" effect (value >= 19 suggests set-to like Amulet of Health)
                          if (mod.type === 'set' || mod.value >= 19) {
                            // "Set to" effect - take the highest one
                            if (!setToEffect || mod.value > setToEffect.value) {
                              setToEffect = { value: mod.value, source: item.name };
                            }
                          } else {
                            // Additive bonus
                            additiveBonus += mod.value;
                            additiveSources.push(`${item.name}: +${mod.value}`);
                          }
                        }
                      });
                    }
                  });
                  
                  return { 
                    additive: { bonus: additiveBonus, sources: additiveSources },
                    setTo: setToEffect
                  };
                };
                
                const ABILITY_FULL_NAMES: Record<string, string> = {
                  str: 'Strength', dex: 'Dexterity', con: 'Constitution',
                  int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma'
                };
                
                // Get breakdown from stored data or estimate
                const getAbilityBreakdown = (key: string) => {
                  if (hasBreakdownData && abilityBreakdown[key]) {
                    return abilityBreakdown[key];
                  }
                  // Fallback for legacy characters - estimate
                  const racialBonusValue = racialBonuses[key as keyof typeof racialBonuses];
                  const racialBonus = typeof racialBonusValue === 'number' ? racialBonusValue : 0;
                  const currentValue = character[key as keyof typeof character] as number;
                  return {
                    base: currentValue - racialBonus,
                    racial: racialBonus,
                    asi: 0,
                    magic: 0,
                    other: 0,
                  };
                };
                
                const abilities = [
                  { key: 'str', name: 'STR', fullName: 'Strength', value: character.str },
                  { key: 'dex', name: 'DEX', fullName: 'Dexterity', value: character.dex },
                  { key: 'con', name: 'CON', fullName: 'Constitution', value: character.con },
                  { key: 'int', name: 'INT', fullName: 'Intelligence', value: character.int },
                  { key: 'wis', name: 'WIS', fullName: 'Wisdom', value: character.wis },
                  { key: 'cha', name: 'CHA', fullName: 'Charisma', value: character.cha },
                ];
                
                return (
                  <Card className="parchment-light border-2 border-amber-200">
                    <CardHeader className="pb-2">
                      <CardTitle className="font-display text-amber-800 flex items-center gap-2">
                        <Target className="w-5 h-5" />
                        Ability Scores
                        <span className="text-xs font-normal text-amber-600">(hover for breakdown)</span>
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="grid grid-cols-3 gap-3">
                        {abilities.map(stat => {
                          // Get breakdown from stored data or estimate
                          const breakdown = getAbilityBreakdown(stat.key);
                          const magicEffects = getMagicItemEffects(stat.key);
                          const hasSetTo = magicEffects.setTo !== null || breakdown.setTo;
                          const hasAdditive = magicEffects.additive.bonus > 0;
                          
                          // Check if we have any modifiers to show
                          const hasModifiers = 
                            breakdown.racial > 0 || 
                            breakdown.asi > 0 || 
                            breakdown.magic > 0 || 
                            breakdown.other > 0 ||
                            hasAdditive || 
                            hasSetTo;
                          
                          // Build breakdown lines for tooltip - complete Base + Racial + ASI + Magic + Other
                          const breakdownLines: string[] = [];
                          
                          // Handle "set to" items first (like Amulet of Health)
                          if (hasSetTo) {
                            const setSource = breakdown.setToSource || magicEffects.setTo?.source || 'Magic Item';
                            const setValue = breakdown.setTo || magicEffects.setTo?.value || stat.value;
                            breakdownLines.push(`${setSource}: Set to ${setValue}`);
                            breakdownLines.push('---');
                            breakdownLines.push(`Effective score: ${stat.value}`);
                          } else {
                            // Full breakdown: Base + Racial + ASI + Magic + Other = Total
                            breakdownLines.push(`Base score: ${breakdown.base}`);
                            
                            if (breakdown.racial > 0) {
                              breakdownLines.push(`Racial (${character.race}): +${breakdown.racial}`);
                            }
                            
                            if (breakdown.asi > 0) {
                              breakdownLines.push(`ASI/Feats: +${breakdown.asi}`);
                            } else if (!hasBreakdownData && character.level >= 4) {
                              // Legacy character - show note about possible ASIs
                              const asiCount = Math.floor((character.level - 1) / 4);
                              if (asiCount > 0) {
                                breakdownLines.push(`(May include up to ${asiCount} ASI/Feats)`);
                              }
                            }
                            
                            // Magic item bonuses (combine stored + current equipped)
                            const totalMagic = breakdown.magic + magicEffects.additive.bonus;
                            if (totalMagic > 0) {
                              if (magicEffects.additive.sources.length > 0) {
                                magicEffects.additive.sources.forEach(s => breakdownLines.push(s));
                              } else {
                                breakdownLines.push(`Magic Items: +${totalMagic}`);
                              }
                            }
                            
                            if (breakdown.other > 0) {
                              breakdownLines.push(`Other bonuses: +${breakdown.other}`);
                            }
                            
                            breakdownLines.push('---');
                            breakdownLines.push(`Total: ${stat.value}`);
                          }
                          
                          return (
                            <Tooltip key={stat.name}>
                              <TooltipTrigger asChild>
                                <div className={`text-center p-3 bg-amber-50 rounded-lg border border-amber-200 cursor-help transition-colors hover:bg-amber-100 ${hasModifiers ? 'ring-1 ring-emerald-300/50' : ''}`}>
                                  <div className="text-xs font-bold text-amber-600">{stat.name}</div>
                                  <div className="text-2xl font-display text-amber-900">{stat.value}</div>
                                  <div className="text-sm font-bold text-amber-700">
                                    {formatModifier(getModifier(stat.value))}
                                  </div>
                                  {hasModifiers && (
                                    <div className="text-[10px] mt-1 space-x-1">
                                      {hasSetTo && <span className="text-purple-600">set {breakdown.setTo || magicEffects.setTo?.value}</span>}
                                      {!hasSetTo && breakdown.racial > 0 && <span className="text-emerald-600">+{breakdown.racial} race</span>}
                                      {!hasSetTo && breakdown.asi > 0 && <span className="text-amber-600">+{breakdown.asi} ASI</span>}
                                      {!hasSetTo && (breakdown.magic > 0 || hasAdditive) && <span className="text-blue-600">+{breakdown.magic + magicEffects.additive.bonus} magic</span>}
                                    </div>
                                  )}
                                </div>
                              </TooltipTrigger>
                              <TooltipContent side="top" className="bg-amber-950 text-amber-100 border-amber-700 max-w-xs">
                                <div className="text-sm font-bold mb-1">{stat.fullName}</div>
                                <div className="text-xs space-y-0.5">
                                  {breakdownLines.map((line, i) => (
                                    <div key={i} className={line === '---' ? 'border-t border-amber-700 my-1' : ''}>
                                      {line !== '---' && line}
                                    </div>
                                  ))}
                                </div>
                                <div className="text-xs text-amber-400 mt-1">
                                  Modifier: {formatModifier(getModifier(stat.value))}
                                </div>
                                {!hasBreakdownData && (
                                  <div className="text-[10px] text-amber-500/70 mt-1 italic">
                                    Legacy character - breakdown estimated
                                  </div>
                                )}
                              </TooltipContent>
                            </Tooltip>
                          );
                        })}
                      </div>
                    </CardContent>
                  </Card>
                );
              })()}

              {/* Combat Stats */}
              <Card className="parchment-light border-2 border-amber-200">
                <CardHeader className="pb-2">
                  <CardTitle className="font-display text-amber-800 flex items-center gap-2">
                    <Swords className="w-5 h-5" />
                    Combat
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="text-center p-4 bg-red-50 rounded-lg border border-red-200">
                      <Heart className="w-6 h-6 mx-auto text-red-500 fill-current mb-1" />
                      <div className="text-2xl font-bold text-red-800">{maxHP}</div>
                      <div className="text-xs text-red-600">Hit Points</div>
                    </div>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <div className="text-center p-4 bg-blue-50 rounded-lg border border-blue-200 cursor-help">
                          <Shield className="w-6 h-6 mx-auto text-blue-500 mb-1" />
                          <div className="text-2xl font-bold text-blue-800">
                            {calculatedAC}
                          </div>
                          <div className="text-xs text-blue-600">Armor Class</div>
                          {acBreakdown.sources.length > 0 && (
                            <div className="text-[10px] text-blue-500 mt-1">
                              {acBreakdown.armorName || (acBreakdown.isNaturalArmor ? 'Natural Armor' : acBreakdown.isUnarmoredDefense ? 'Unarmored' : 'Base 10')}
                              {acBreakdown.shieldBonus > 0 && ` + Shield +${acBreakdown.shieldBonus}`}
                            </div>
                          )}
                        </div>
                      </TooltipTrigger>
                      <TooltipContent side="bottom" className="bg-blue-900 text-white p-3 max-w-xs">
                        <div className="font-bold mb-2">AC Breakdown</div>
                        <div className="space-y-1 text-sm">
                          <div className="flex justify-between">
                            <span>Base:</span>
                            <span>{acBreakdown.base}</span>
                          </div>
                          {acBreakdown.dexBonus !== 0 && (
                            <div className="flex justify-between">
                              <span>DEX Bonus:</span>
                              <span>+{acBreakdown.dexBonus}</span>
                            </div>
                          )}
                          {acBreakdown.shieldBonus > 0 && (
                            <div className="flex justify-between">
                              <span>Shield:</span>
                              <span>+{acBreakdown.shieldBonus}</span>
                            </div>
                          )}
                          {acBreakdown.armorMagicBonus > 0 && (
                            <div className="flex justify-between">
                              <span>Armor Magic:</span>
                              <span>+{acBreakdown.armorMagicBonus}</span>
                            </div>
                          )}
                          {acBreakdown.shieldMagicBonus > 0 && (
                            <div className="flex justify-between">
                              <span>Shield Magic:</span>
                              <span>+{acBreakdown.shieldMagicBonus}</span>
                            </div>
                          )}
                          {acBreakdown.otherBonuses > 0 && (
                            <div className="flex justify-between">
                              <span>Other Bonuses:</span>
                              <span>+{acBreakdown.otherBonuses}</span>
                            </div>
                          )}
                          <div className="border-t border-blue-700 pt-1 mt-1 font-bold flex justify-between">
                            <span>Total:</span>
                            <span>{acBreakdown.total}</span>
                          </div>
                        </div>
                        {acBreakdown.sources.length > 0 && (
                          <div className="mt-2 pt-2 border-t border-blue-700 text-xs text-blue-200">
                            Sources: {acBreakdown.sources.join(', ')}
                          </div>
                        )}
                      </TooltipContent>
                    </Tooltip>
                    <div className="text-center p-4 bg-amber-50 rounded-lg border border-amber-200">
                      <Zap className="w-6 h-6 mx-auto text-amber-600 mb-1" />
                      <div className="text-2xl font-bold text-amber-800">
                        {calculatedSpeed}
                      </div>
                      <div className="text-xs text-amber-600">Speed</div>
                      {equipmentStats.flySpeed > 0 && <div className="text-[10px] text-purple-600 mt-1">Fly {equipmentStats.flySpeed} ft</div>}
                    </div>
                    <div className="text-center p-4 bg-purple-50 rounded-lg border border-purple-200">
                      <Star className="w-6 h-6 mx-auto text-purple-500 mb-1" />
                      <div className="text-2xl font-bold text-purple-800">+{profBonus}</div>
                      <div className="text-xs text-purple-600">Proficiency</div>
                    </div>
                  </div>
                  <div className="mt-4 text-center p-3 bg-gray-50 rounded-lg border border-gray-200">
                    <div className="text-sm text-gray-600">Hit Dice</div>
                    <div className="text-xl font-bold text-gray-800">{character.level}d{hitDie}</div>
                  </div>
                </CardContent>
              </Card>

              {/* Defenses Card */}
              {(() => {
                const raceName = character.subrace || character.race || 'human';
                
                // Clone arrays to avoid mutating shared data
                const damageResistances = [...getAllDamageResistances(raceName, character.class, character.level)];
                const damageImmunities = [...getAllDamageImmunities(raceName)];
                const conditionImmunities = [...getAllConditionImmunities(raceName)];
                
                // Add equipment resistances (safely to cloned arrays)
                if (equipmentStats.damageResistances) {
                  equipmentStats.damageResistances.forEach((r: DamageType) => {
                    if (!damageResistances.find(dr => dr.type === r)) {
                      damageResistances.push({ type: r, source: 'Equipment' });
                    }
                  });
                }
                if (equipmentStats.damageImmunities) {
                  equipmentStats.damageImmunities.forEach((i: DamageType) => {
                    if (!damageImmunities.find(di => di.type === i)) {
                      damageImmunities.push({ type: i, source: 'Equipment' });
                    }
                  });
                }
                if (equipmentStats.conditionImmunities) {
                  equipmentStats.conditionImmunities.forEach((c: string) => {
                    if (!conditionImmunities.find(ci => ci.condition === c)) {
                      conditionImmunities.push({ condition: c as any, source: 'Equipment' });
                    }
                  });
                }
                
                const hasDefenses = damageResistances.length > 0 || damageImmunities.length > 0 || conditionImmunities.length > 0;
                
                if (!hasDefenses) return null;
                
                return (
                  <Card className="parchment-light border-2 border-blue-200">
                    <CardHeader className="pb-2">
                      <CardTitle className="font-display text-blue-800 flex items-center gap-2">
                        <Shield className="w-5 h-5" />
                        Defenses
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {/* Damage Resistances */}
                      {damageResistances.length > 0 && (
                        <div className="py-2">
                          <div className="text-xs text-blue-600 uppercase tracking-wide mb-2">Damage Resistances</div>
                          <div className="flex flex-wrap gap-1">
                            {damageResistances.map((r, idx) => (
                              <Badge 
                                key={`${r.type}-${idx}`} 
                                className="bg-blue-100 text-blue-800 border border-blue-300"
                                title={`Source: ${r.source}`}
                              >
                                {r.type.charAt(0).toUpperCase() + r.type.slice(1)}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}
                      
                      {/* Damage Immunities */}
                      {damageImmunities.length > 0 && (
                        <div className="py-2 border-t border-blue-100">
                          <div className="text-xs text-purple-600 uppercase tracking-wide mb-2">Damage Immunities</div>
                          <div className="flex flex-wrap gap-1">
                            {damageImmunities.map((i, idx) => (
                              <Badge 
                                key={`${i.type}-${idx}`} 
                                className="bg-purple-100 text-purple-800 border border-purple-300"
                                title={`Source: ${i.source}`}
                              >
                                {i.type.charAt(0).toUpperCase() + i.type.slice(1)}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}
                      
                      {/* Condition Immunities */}
                      {conditionImmunities.length > 0 && (
                        <div className="py-2 border-t border-blue-100">
                          <div className="text-xs text-yellow-600 uppercase tracking-wide mb-2">Condition Immunities</div>
                          <div className="flex flex-wrap gap-1">
                            {conditionImmunities.map((c, idx) => (
                              <Badge 
                                key={`${c.condition}-${idx}`} 
                                className="bg-yellow-100 text-yellow-800 border border-yellow-300"
                                title={`Source: ${c.source}`}
                              >
                                {c.condition.charAt(0).toUpperCase() + c.condition.slice(1)}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })()}

              {/* Character Details */}
              <Card className="parchment-light border-2 border-amber-200">
                <CardHeader className="pb-2">
                  <CardTitle className="font-display text-amber-800 flex items-center gap-2">
                    <BookOpen className="w-5 h-5" />
                    Details
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex justify-between items-center py-2 border-b border-amber-100">
                    <span className="text-amber-600">Race</span>
                    <span className="font-medium text-amber-900">{character.subrace || character.race}</span>
                  </div>
                  <div className="flex justify-between items-center py-2 border-b border-amber-100">
                    <span className="text-amber-600">Class</span>
                    <span className="font-medium text-amber-900">{character.class}</span>
                  </div>
                  {character.subclass && (
                    <div className="flex justify-between items-center py-2 border-b border-amber-100">
                      <span className="text-amber-600">Subclass</span>
                      <span className="font-medium text-purple-800">{getSubclassOptions(character.class).find(s => s.id === character.subclass)?.name || character.subclass}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center py-2 border-b border-amber-100">
                    <span className="text-amber-600">Background</span>
                    <span className="font-medium text-amber-900">{character.background || 'None'}</span>
                  </div>
                  <div className="flex justify-between items-center py-2">
                    <span className="text-amber-600">Level</span>
                    <Badge className="bg-amber-600 text-white">{character.level}</Badge>
                  </div>
                </CardContent>
              </Card>

              {/* Racial Traits Card */}
              {(() => {
                // Check both subrace and base race for traits (subrace-specific traits may override or add to base)
                const subrace = (character.subrace || '').toLowerCase().replace(/\s+/g, '-');
                const race = (character.race || 'human').toLowerCase().replace(/\s+/g, '-');
                
                const subraceTraits = subrace ? getRacialTraits(subrace) : null;
                const raceTraits = getRacialTraits(race);
                
                // Merge traits, with subrace taking precedence for scalar values
                // Arrays are combined (deduplicated) rather than replaced
                const traits = {
                  ...raceTraits,
                  ...subraceTraits,
                  // Combine arrays rather than replacing (deduplicate by value for primitives, by name for objects)
                  resistances: [...(raceTraits?.resistances || []), ...(subraceTraits?.resistances || [])].filter((v, i, a) => a.indexOf(v) === i),
                  immunities: [...(raceTraits?.immunities || []), ...(subraceTraits?.immunities || [])].filter((v, i, a) => a.indexOf(v) === i),
                  conditionImmunities: [...(raceTraits?.conditionImmunities || []), ...(subraceTraits?.conditionImmunities || [])].filter((v, i, a) => a.indexOf(v) === i),
                  savingThrowAdvantage: [...(raceTraits?.savingThrowAdvantage || []), ...(subraceTraits?.savingThrowAdvantage || [])].filter((v, i, a) => a.indexOf(v) === i),
                  skillProficiencies: [...(raceTraits?.skillProficiencies || []), ...(subraceTraits?.skillProficiencies || [])].filter((v, i, a) => a.indexOf(v) === i),
                  weaponProficiencies: [...(raceTraits?.weaponProficiencies || []), ...(subraceTraits?.weaponProficiencies || [])].filter((v, i, a) => a.indexOf(v) === i),
                  armorProficiencies: [...(raceTraits?.armorProficiencies || []), ...(subraceTraits?.armorProficiencies || [])].filter((v, i, a) => a.indexOf(v) === i),
                  toolProficiencies: [...(raceTraits?.toolProficiencies || []), ...(subraceTraits?.toolProficiencies || [])].filter((v, i, a) => a.indexOf(v) === i),
                  // Combine special features by name (deduplicate)
                  specialFeatures: [...(raceTraits?.specialFeatures || []), ...(subraceTraits?.specialFeatures || [])]
                    .filter((f, i, arr) => arr.findIndex(x => x.name === f.name) === i),
                } as typeof raceTraits;
                if (!traits) return null;
                
                const hasTraits = traits.resistances?.length || traits.immunities?.length || 
                                 traits.conditionImmunities?.length || traits.savingThrowAdvantage?.length ||
                                 traits.weaponProficiencies?.length || traits.armorProficiencies?.length ||
                                 traits.skillProficiencies?.length || traits.innateSpellcasting ||
                                 traits.rerollOnes || traits.relentlessEndurance || traits.breathWeapon ||
                                 traits.naturalArmor || traits.swimSpeed || traits.flySpeed || traits.climbSpeed ||
                                 traits.feyAncestry || traits.gnomeCunning || traits.braveHalfling ||
                                 traits.sunlightSensitivity || traits.powerfulBuild ||
                                 traits.specialFeatures?.length || traits.darkvision || 
                                 traits.armoredCasing || traits.mechanicalNature || traits.sentrysRest ||
                                 traits.builtForSuccess || traits.healingMachine || traits.amphibious;
                
                if (!hasTraits) return null;
                
                return (
                  <Card className="parchment-light border-2 border-emerald-200">
                    <CardHeader className="pb-2">
                      <CardTitle className="font-display text-emerald-800 flex items-center gap-2">
                        <Sparkles className="w-5 h-5" />
                        Racial Traits
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {/* Damage Resistances */}
                      {traits.resistances && traits.resistances.length > 0 && (
                        <div className="py-2 border-b border-emerald-100">
                          <div className="text-sm text-emerald-600 font-medium mb-1">Damage Resistances</div>
                          <div className="flex flex-wrap gap-1">
                            {traits.resistances.map((r: DamageType) => (
                              <Badge key={r} className="bg-blue-100 text-blue-800 border-blue-300">
                                {r.charAt(0).toUpperCase() + r.slice(1)}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}
                      
                      {/* Damage Immunities */}
                      {traits.immunities && traits.immunities.length > 0 && (
                        <div className="py-2 border-b border-emerald-100">
                          <div className="text-sm text-emerald-600 font-medium mb-1">Damage Immunities</div>
                          <div className="flex flex-wrap gap-1">
                            {traits.immunities.map((i: DamageType) => (
                              <Badge key={i} className="bg-purple-100 text-purple-800 border-purple-300">
                                {i.charAt(0).toUpperCase() + i.slice(1)}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}
                      
                      {/* Condition Immunities */}
                      {traits.conditionImmunities && traits.conditionImmunities.length > 0 && (
                        <div className="py-2 border-b border-emerald-100">
                          <div className="text-sm text-emerald-600 font-medium mb-1">Condition Immunities</div>
                          <div className="flex flex-wrap gap-1">
                            {traits.conditionImmunities.map((c: string) => (
                              <Badge key={c} className="bg-yellow-100 text-yellow-800 border-yellow-300">
                                {c.charAt(0).toUpperCase() + c.slice(1)}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}
                      
                      {/* Saving Throw Advantages */}
                      {traits.savingThrowAdvantage && traits.savingThrowAdvantage.length > 0 && (
                        <div className="py-2 border-b border-emerald-100">
                          <div className="text-sm text-emerald-600 font-medium mb-1">Saving Throw Advantage</div>
                          <div className="flex flex-wrap gap-1">
                            {traits.savingThrowAdvantage.map((s: string) => (
                              <Badge key={s} className="bg-green-100 text-green-800 border-green-300">
                                vs {s.charAt(0).toUpperCase() + s.slice(1)}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}
                      
                      {/* Special Abilities */}
                      <div className="py-2 space-y-2">
                        {traits.rerollOnes && (
                          <div className="flex items-center gap-2 text-sm">
                            <Badge className="bg-amber-100 text-amber-800 border-amber-300">Lucky</Badge>
                            <span className="text-gray-600">Reroll 1s on attacks, saves, and ability checks</span>
                          </div>
                        )}
                        {traits.relentlessEndurance && (
                          <div className="flex items-center gap-2 text-sm">
                            <Badge className="bg-red-100 text-red-800 border-red-300">Relentless Endurance</Badge>
                            <span className="text-gray-600">Drop to 1 HP instead of 0 (1/long rest)</span>
                          </div>
                        )}
                        {traits.feyAncestry && (
                          <div className="flex items-center gap-2 text-sm">
                            <Badge className="bg-pink-100 text-pink-800 border-pink-300">Fey Ancestry</Badge>
                            <span className="text-gray-600">Advantage vs charmed, immune to magical sleep</span>
                          </div>
                        )}
                        {traits.gnomeCunning && (
                          <div className="flex items-center gap-2 text-sm">
                            <Badge className="bg-indigo-100 text-indigo-800 border-indigo-300">Gnome Cunning</Badge>
                            <span className="text-gray-600">Advantage on INT/WIS/CHA saves vs magic</span>
                          </div>
                        )}
                        {traits.braveHalfling && (
                          <div className="flex items-center gap-2 text-sm">
                            <Badge className="bg-orange-100 text-orange-800 border-orange-300">Brave</Badge>
                            <span className="text-gray-600">Advantage on saves vs frightened</span>
                          </div>
                        )}
                        {traits.sunlightSensitivity && (
                          <div className="flex items-center gap-2 text-sm">
                            <Badge className="bg-gray-100 text-gray-800 border-gray-300">Sunlight Sensitivity</Badge>
                            <span className="text-gray-600">Disadvantage on attacks/Perception in sunlight</span>
                          </div>
                        )}
                        {traits.powerfulBuild && (
                          <div className="flex items-center gap-2 text-sm">
                            <Badge className="bg-stone-100 text-stone-800 border-stone-300">Powerful Build</Badge>
                            <span className="text-gray-600">Count as Large for carrying capacity</span>
                          </div>
                        )}
                        {traits.breathWeapon && (
                          <div className="flex items-center gap-2 text-sm">
                            <Badge className="bg-red-100 text-red-800 border-red-300">Breath Weapon</Badge>
                            <span className="text-gray-600">
                              {traits.breathWeapon.damage} {traits.breathWeapon.damageType} ({traits.breathWeapon.shape} {traits.breathWeapon.size})
                            </span>
                          </div>
                        )}
                        {traits.naturalArmor && (
                          <div className="flex items-center gap-2 text-sm">
                            <Badge className="bg-slate-100 text-slate-800 border-slate-300">Natural Armor</Badge>
                            <span className="text-gray-600">Base AC {traits.naturalArmor}</span>
                          </div>
                        )}
                        {traits.swimSpeed && (
                          <div className="flex items-center gap-2 text-sm">
                            <Badge className="bg-cyan-100 text-cyan-800 border-cyan-300">Swim Speed</Badge>
                            <span className="text-gray-600">{traits.swimSpeed} ft</span>
                          </div>
                        )}
                        {traits.flySpeed && (
                          <div className="flex items-center gap-2 text-sm">
                            <Badge className="bg-sky-100 text-sky-800 border-sky-300">Fly Speed</Badge>
                            <span className="text-gray-600">{traits.flySpeed} ft</span>
                          </div>
                        )}
                        {traits.climbSpeed && (
                          <div className="flex items-center gap-2 text-sm">
                            <Badge className="bg-amber-100 text-amber-800 border-amber-300">Climb Speed</Badge>
                            <span className="text-gray-600">{traits.climbSpeed} ft</span>
                          </div>
                        )}
                      </div>
                      
                      {/* Darkvision */}
                      {traits.darkvision && (
                        <div className="flex items-center gap-2 text-sm py-1">
                          <Badge className="bg-violet-100 text-violet-800 border-violet-300">Darkvision</Badge>
                          <span className="text-gray-600">{traits.darkvision} ft</span>
                        </div>
                      )}
                      
                      {/* Special Features (detailed racial abilities) */}
                      {traits.specialFeatures && traits.specialFeatures.length > 0 && (
                        <div className="py-2 border-t border-emerald-100 mt-2">
                          <div className="text-sm text-emerald-600 font-medium mb-2">Special Features</div>
                          <div className="space-y-2">
                            {traits.specialFeatures.map((feature: { name: string; description: string; usesPerRest?: string; usesCount?: number | string }) => (
                              <Collapsible key={feature.name} className="border border-emerald-200 rounded-lg">
                                <CollapsibleTrigger className="flex items-center justify-between w-full p-2 hover:bg-emerald-50 rounded-lg transition-colors">
                                  <div className="flex items-center gap-2">
                                    <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300">
                                      {feature.name}
                                    </Badge>
                                    {feature.usesPerRest && feature.usesPerRest !== 'atWill' && (
                                      <span className="text-xs text-emerald-600">
                                        ({feature.usesCount === 'proficiency' ? 'Prof. bonus' : feature.usesCount}/{feature.usesPerRest === 'longRest' ? 'long rest' : 'short rest'})
                                      </span>
                                    )}
                                  </div>
                                  <ChevronDown className="w-4 h-4 text-emerald-600" />
                                </CollapsibleTrigger>
                                <CollapsibleContent className="p-3 pt-0">
                                  <p className="text-sm text-gray-600 leading-relaxed">{feature.description}</p>
                                </CollapsibleContent>
                              </Collapsible>
                            ))}
                          </div>
                        </div>
                      )}
                      
                      {/* Innate Spellcasting */}
                      {traits.innateSpellcasting && (
                        <div className="py-2 border-t border-emerald-100">
                          <div className="text-sm text-emerald-600 font-medium mb-2">Innate Spellcasting ({traits.innateSpellcasting.ability})</div>
                          <div className="space-y-2">
                            {traits.innateSpellcasting.spells.map((spell: { name: string; level: number; atLevel: number; usesPerDay: number }) => {
                              const isAvailable = character.level >= spell.atLevel;
                              const spellDisplayName = spell.name.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
                              return (
                                <div 
                                  key={spell.name} 
                                  className={`flex items-center justify-between p-2 rounded-lg border ${
                                    isAvailable 
                                      ? 'bg-purple-50 border-purple-200' 
                                      : 'bg-gray-100 border-gray-200 opacity-60'
                                  }`}
                                >
                                  <div className="flex items-center gap-2">
                                    <Wand2 className={`w-4 h-4 ${isAvailable ? 'text-purple-500' : 'text-gray-400'}`} />
                                    <span className={`font-medium ${isAvailable ? 'text-purple-900' : 'text-gray-500'}`}>
                                      {spellDisplayName}
                                    </span>
                                    <Badge className={`text-xs ${
                                      spell.level === 0 
                                        ? 'bg-indigo-100 text-indigo-700' 
                                        : 'bg-purple-100 text-purple-700'
                                    }`}>
                                      {spell.level === 0 ? 'Cantrip' : `Level ${spell.level}`}
                                    </Badge>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <span className={`text-xs ${isAvailable ? 'text-purple-600' : 'text-gray-400'}`}>
                                      {spell.usesPerDay === -1 ? 'At Will' : `${spell.usesPerDay}/day`}
                                    </span>
                                    {!isAvailable && (
                                      <Badge className="bg-gray-200 text-gray-600 text-xs">
                                        Lv {spell.atLevel}
                                      </Badge>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })()}
            </div>

            {/* Background Details Section */}
            {(character.background || Object.keys(character.backgroundDetails ?? {}).length > 0) && (
              <Card className="parchment-light border-2 border-teal-200">
                <CardHeader className="pb-2">
                  <CardTitle className="font-display text-teal-800 flex items-center gap-2">
                    <BookOpen className="w-5 h-5" />
                    Character story {character.background && ' · ' + character.background}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {(() => {
                    const bgData = getBackgroundById(character.background?.toLowerCase().replace(/\s+/g, '-') || '');
                    const details = (character.backgroundDetails || {}) as any;
                    
                    return (
                      <div className="space-y-4">
                        {[details.customLineage, details.customSubclass, details.gender, details.alignment].filter(Boolean).join(" · ")}
                        {details.languages?.length > 0 && <p>Languages — {details.languages.join(", ")}</p>}
                        {details.backstory && <p className="whitespace-pre-wrap break-words">{details.backstory}</p>}
                        {/* Background Feature */}
                        {bgData && (
                          <div className="p-3 bg-teal-50 rounded-lg border border-teal-200">
                            <div className="font-medium text-teal-900 mb-1">{bgData.feature}</div>
                            <p className="text-sm text-teal-700">{bgData.featureDescription}</p>
                          </div>
                        )}

                        {/* Proficiencies from Background */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {bgData?.skillProficiencies && bgData.skillProficiencies.length > 0 && (
                            <div className="p-2 bg-teal-50 rounded-lg border border-teal-100">
                              <div className="text-xs text-teal-600 uppercase tracking-wide mb-1">Skill Proficiencies</div>
                              <div className="flex flex-wrap gap-1">
                                {bgData.skillProficiencies.map(skill => (
                                  <Badge key={skill} className="bg-teal-100 text-teal-800">{skill}</Badge>
                                ))}
                              </div>
                            </div>
                          )}
                          {bgData?.toolProficiencies && bgData.toolProficiencies.length > 0 && (
                            <div className="p-2 bg-teal-50 rounded-lg border border-teal-100">
                              <div className="text-xs text-teal-600 uppercase tracking-wide mb-1">Tool Proficiencies</div>
                              <div className="flex flex-wrap gap-1">
                                {bgData.toolProficiencies.map(tool => (
                                  <Badge key={tool} className="bg-amber-100 text-amber-800">{tool}</Badge>
                                ))}
                              </div>
                            </div>
                          )}
                          {bgData?.languages && bgData.languages > 0 && (
                            <div className="p-2 bg-teal-50 rounded-lg border border-teal-100">
                              <div className="text-xs text-teal-600 uppercase tracking-wide mb-1">Languages</div>
                              <Badge className="bg-purple-100 text-purple-800">{bgData.languages} additional language{bgData.languages > 1 ? 's' : ''}</Badge>
                            </div>
                          )}
                        </div>

                        {/* Personality Traits Section */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {details.personalityTraits && details.personalityTraits.length > 0 && (
                            <div className="p-2 bg-amber-50 rounded-lg border border-amber-100">
                              <div className="text-xs text-amber-600 uppercase tracking-wide mb-1">Personality Traits</div>
                              {details.personalityTraits.map((trait: string, idx: number) => (
                                <p key={idx} className="text-sm text-amber-900 italic">"{trait}"</p>
                              ))}
                            </div>
                          )}
                          {details.ideals && details.ideals.length > 0 && (
                            <div className="p-2 bg-blue-50 rounded-lg border border-blue-100">
                              <div className="text-xs text-blue-600 uppercase tracking-wide mb-1">Ideals</div>
                              {details.ideals.map((ideal: string, idx: number) => (
                                <p key={idx} className="text-sm text-blue-900">{ideal}</p>
                              ))}
                            </div>
                          )}
                          {details.bonds && details.bonds.length > 0 && (
                            <div className="p-2 bg-green-50 rounded-lg border border-green-100">
                              <div className="text-xs text-green-600 uppercase tracking-wide mb-1">Bonds</div>
                              {details.bonds.map((bond: string, idx: number) => (
                                <p key={idx} className="text-sm text-green-900">{bond}</p>
                              ))}
                            </div>
                          )}
                          {details.flaws && details.flaws.length > 0 && (
                            <div className="p-2 bg-red-50 rounded-lg border border-red-100">
                              <div className="text-xs text-red-600 uppercase tracking-wide mb-1">Flaws</div>
                              {details.flaws.map((flaw: string, idx: number) => (
                                <p key={idx} className="text-sm text-red-900">{flaw}</p>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </CardContent>
              </Card>
            )}

            {/* Class Features Section - Full Width */}
            <Card className="parchment-light border-2 border-indigo-200">
              <CardHeader className="pb-2">
                <CardTitle className="font-display text-indigo-800 flex items-center gap-2">
                  <Crown className="w-5 h-5" />
                  Class Features
                  <Badge className="ml-2 bg-indigo-100 text-indigo-700">
                    {character.class} Level {character.level}
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                {combatPreview&&<div className="mb-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
                  <div className="font-semibold">{combatPreview.weapon} · {combatPreview.attacks} {combatPreview.attacks===1?"attack":"attacks"} per action</div>
                  <div>To hit {combatPreview.attackBonus>=0?"+":""}{combatPreview.attackBonus} · Damage {combatPreview.damageDice} {combatPreview.damageBonus>=0?"+":""}{combatPreview.damageBonus} · Critical {combatPreview.criticalAt===20?"20":combatPreview.criticalAt+"–20"}</div>
                  {combatPreview.style&&<p className="capitalize">{combatPreview.style}</p>}
                  <div className="mt-1 flex flex-wrap gap-2">Saves {Object.entries(combatPreview.savingThrows).map(([ability,n])=>
                    <span key={ability}>{ability.toUpperCase()} {n>=0?"+":""}{n}</span>)}</div>
                </div>}
                {(() => {
                  const classLower = character.class.toLowerCase();
                  const classFeatures = CLASS_FEATURES[classLower] || [];
                  const earnedFeatures = classFeatures.filter(f => f.level <= character.level);
                  const pendingFeatures = classFeatures.filter(f => f.level > character.level && f.level <= character.level + 3);
                  
                  const subclassData = character.subclass ? getSubclassById(character.class, character.subclass) : null;
                  const subclassFeatures = subclassData?.features.filter(f => f.level <= character.level) || [];
                  const pendingSubclassFeatures = subclassData?.features.filter(f => f.level > character.level && f.level <= character.level + 3) || [];

                  return (
                    <div className="space-y-4">
                      {/* Current Features */}
                      <div>
                        <h4 className="text-sm font-medium text-indigo-700 mb-2">Your Features ({earnedFeatures.length + subclassFeatures.length})</h4>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                          {earnedFeatures.map((feature, idx) => (
                            <div
                              key={`${feature.name}-${idx}`}
                              className="p-3 bg-indigo-50 rounded-lg border border-indigo-200 hover:bg-indigo-100 transition-colors"
                              data-testid={`class-feature-${idx}`}
                            >
                              <div className="flex items-center justify-between mb-1">
                                <span className="font-medium text-indigo-900">{feature.name}</span>
                                <Badge className="bg-indigo-100 text-indigo-600 text-xs">Lv {feature.level}</Badge>
                              </div>
                              <p className="text-xs text-indigo-700 line-clamp-2">{feature.description}</p>
                            </div>
                          ))}
                          {subclassFeatures.map((feature, idx) => (
                            <div
                              key={`sub-${feature.name}-${idx}`}
                              className="p-3 bg-purple-50 rounded-lg border border-purple-200 hover:bg-purple-100 transition-colors"
                              data-testid={`subclass-feature-${idx}`}
                            >
                              <div className="flex items-center justify-between mb-1">
                                <span className="font-medium text-purple-900">{feature.name}</span>
                                <Badge className="bg-purple-100 text-purple-600 text-xs">Lv {feature.level}</Badge>
                              </div>
                              <p className="text-xs text-purple-700 line-clamp-2">{feature.description}</p>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Upcoming Features */}
                      {(pendingFeatures.length > 0 || pendingSubclassFeatures.length > 0) && (
                        <div>
                          <h4 className="text-sm font-medium text-amber-700 mb-2">Coming Soon</h4>
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                            {pendingFeatures.map((feature, idx) => (
                              <div
                                key={`pending-${feature.name}-${idx}`}
                                className="p-3 bg-amber-50 rounded-lg border border-amber-200 opacity-70"
                              >
                                <div className="flex items-center justify-between mb-1">
                                  <span className="font-medium text-amber-800">{feature.name}</span>
                                  <Badge className="bg-amber-100 text-amber-600 text-xs">Lv {feature.level}</Badge>
                                </div>
                                <p className="text-xs text-amber-700 line-clamp-2">{feature.description}</p>
                              </div>
                            ))}
                            {pendingSubclassFeatures.map((feature, idx) => (
                              <div
                                key={`pending-sub-${feature.name}-${idx}`}
                                className="p-3 bg-amber-50 rounded-lg border border-amber-200 opacity-70"
                              >
                                <div className="flex items-center justify-between mb-1">
                                  <span className="font-medium text-amber-800">{feature.name}</span>
                                  <Badge className="bg-amber-100 text-amber-600 text-xs">Lv {feature.level}</Badge>
                                </div>
                                <p className="text-xs text-amber-700 line-clamp-2">{feature.description}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </CardContent>
            </Card>

            {/* Professions & Crafting Card */}
            <Card className="parchment-light border-2 border-teal-200">
              <CardHeader className="pb-2">
                <CardTitle className="font-display text-teal-800 flex items-center gap-2">
                  <Hammer className="w-5 h-5" />
                  Trade Skills
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Learned Professions */}
                {professionProgress.length > 0 ? (
                  <div>
                    <h4 className="text-sm font-medium text-teal-700 mb-2">Learned Professions ({professionProgress.length})</h4>
                    <div className="space-y-2">
                      {professionProgress.map((prof: any) => (
                        <div key={prof.profession_id} className="p-2 bg-teal-50 rounded-lg border border-teal-100">
                          <div className="flex items-center justify-between">
                            <span className="font-medium text-teal-900">{prof.professionDetails?.name || prof.profession_id}</span>
                            <Badge className="bg-teal-100 text-teal-700">{prof.rankDetails?.label || prof.rankDetails?.name || 'Novice'}</Badge>
                          </div>
                          <div className="mt-1">
                            <div className="flex justify-between text-xs text-teal-600 mb-1">
                              <span>XP: {prof.current_xp || 0}</span>
                              <span>Next Rank: {prof.nextRankXp || prof.rankDetails?.nextRankXp || 100} XP</span>
                            </div>
                            <Progress 
                              value={prof.progressToNextRank || ((prof.current_xp || 0) / (prof.nextRankXp || prof.rankDetails?.nextRankXp || 100)) * 100} 
                              className="h-1 bg-teal-100" 
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-3 text-sm text-teal-600">
                    <p>No professions learned yet.</p>
                    <p className="text-xs mt-1">Visit Bunny Berry Hills to learn crafting professions!</p>
                  </div>
                )}

                {/* Active Crafting Projects */}
                {craftingProjects.filter((p: any) => p.status === 'in_progress').length > 0 && (
                  <div className="border-t border-teal-100 pt-3">
                    <h4 className="text-sm font-medium text-amber-700 mb-2 flex items-center gap-2">
                      <Timer className="w-4 h-4" />
                      Active Projects
                    </h4>
                    <div className="space-y-2">
                      {craftingProjects
                        .filter((p: any) => p.status === 'in_progress')
                        .map((project: any) => {
                          const progressPercent = project.target_gp_value > 0 
                            ? Math.min(100, Math.round((project.current_progress / project.target_gp_value) * 100))
                            : 0;
                          return (
                            <div key={project.id} className="p-2 bg-amber-50 rounded-lg border border-amber-200">
                              <div className="flex items-center justify-between mb-1">
                                <span className="font-medium text-amber-900 text-sm">{project.recipe_name}</span>
                                <Badge className="bg-amber-100 text-amber-700 text-xs">{progressPercent}%</Badge>
                              </div>
                              <Progress value={progressPercent} className="h-2 bg-amber-100" />
                              <div className="flex justify-between text-xs text-amber-600 mt-1">
                                <span>{project.profession_name || project.profession_id}</span>
                                <span>{project.current_progress}/{project.target_gp_value} GP</span>
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}

                {/* Link to Trade Skills Zone */}
                <div className="pt-2 border-t border-teal-100">
                  <Link href={`/trade/${id}`}>
                    <Button 
                      variant="outline" 
                      size="sm" 
                      className="w-full border-teal-300 text-teal-700 hover:bg-teal-50"
                      data-testid="button-goto-trade-zone"
                    >
                      <Hammer className="w-4 h-4 mr-2" />
                      Go to Bunny Berry Hills
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Inventory Tab */}
          <TabsContent value="inventory" className="space-y-6">
            {/* Equipment Slots and Attunement Row */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              {/* Equipment Slots - Visual Paper Doll */}
              <Card className="parchment-light border-2 border-amber-200">
                <CardHeader className="pb-2">
                  <CardTitle className="font-display text-amber-800 flex items-center gap-2">
                    <User className="w-5 h-5" />
                    Equipment Slots
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-3 gap-3">
                    {/* Head Row */}
                    <div className="col-start-2 flex justify-center">
                      <EquipmentSlot slotId="head" item={editedInventory.find(i => (i as any).equippedSlot === 'head')} onUnequip={handleUnequipItem} onEquip={handleEquipToSlot} canAcceptItem={canAcceptItemInSlot} character={{ str: character.str, dex: character.dex, con: character.con, int: character.int, wis: character.wis, cha: character.cha, level: character.level, class: character.class }} />
                    </div>
                    
                    {/* Neck/Back Row */}
                    <div className="col-span-3 flex justify-center gap-3">
                      <EquipmentSlot slotId="neck" item={editedInventory.find(i => (i as any).equippedSlot === 'neck')} onUnequip={handleUnequipItem} onEquip={handleEquipToSlot} canAcceptItem={canAcceptItemInSlot} character={{ str: character.str, dex: character.dex, con: character.con, int: character.int, wis: character.wis, cha: character.cha, level: character.level, class: character.class }} />
                      <EquipmentSlot slotId="back" item={editedInventory.find(i => (i as any).equippedSlot === 'back')} onUnequip={handleUnequipItem} onEquip={handleEquipToSlot} canAcceptItem={canAcceptItemInSlot} character={{ str: character.str, dex: character.dex, con: character.con, int: character.int, wis: character.wis, cha: character.cha, level: character.level, class: character.class }} />
                    </div>
                    
                    {/* Main Body Row - Hands, Chest, Wrists */}
                    <div className="flex justify-end">
                      <EquipmentSlot slotId="wrists" item={editedInventory.find(i => (i as any).equippedSlot === 'wrists')} onUnequip={handleUnequipItem} onEquip={handleEquipToSlot} canAcceptItem={canAcceptItemInSlot} character={{ str: character.str, dex: character.dex, con: character.con, int: character.int, wis: character.wis, cha: character.cha, level: character.level, class: character.class }} />
                    </div>
                    <div className="flex justify-center">
                      <EquipmentSlot slotId="chest" item={editedInventory.find(i => (i as any).equippedSlot === 'chest' || (i as any).type === 'armor' && (i as any).equipped)} onUnequip={handleUnequipItem} onEquip={handleEquipToSlot} canAcceptItem={canAcceptItemInSlot} character={{ str: character.str, dex: character.dex, con: character.con, int: character.int, wis: character.wis, cha: character.cha, level: character.level, class: character.class }} />
                    </div>
                    <div className="flex justify-start">
                      <EquipmentSlot slotId="hands" item={editedInventory.find(i => (i as any).equippedSlot === 'hands')} onUnequip={handleUnequipItem} onEquip={handleEquipToSlot} canAcceptItem={canAcceptItemInSlot} character={{ str: character.str, dex: character.dex, con: character.con, int: character.int, wis: character.wis, cha: character.cha, level: character.level, class: character.class }} />
                    </div>
                    
                    {/* Waist Row */}
                    <div className="col-start-2 flex justify-center">
                      <EquipmentSlot slotId="waist" item={editedInventory.find(i => (i as any).equippedSlot === 'waist')} onUnequip={handleUnequipItem} onEquip={handleEquipToSlot} canAcceptItem={canAcceptItemInSlot} character={{ str: character.str, dex: character.dex, con: character.con, int: character.int, wis: character.wis, cha: character.cha, level: character.level, class: character.class }} />
                    </div>
                    
                    {/* Rings Row */}
                    <div className="col-span-3 flex justify-center gap-3">
                      <EquipmentSlot slotId="ring1" item={editedInventory.find(i => (i as any).equippedSlot === 'ring1')} onUnequip={handleUnequipItem} onEquip={handleEquipToSlot} canAcceptItem={canAcceptItemInSlot} character={{ str: character.str, dex: character.dex, con: character.con, int: character.int, wis: character.wis, cha: character.cha, level: character.level, class: character.class }} />
                      <EquipmentSlot slotId="ring2" item={editedInventory.find(i => (i as any).equippedSlot === 'ring2')} onUnequip={handleUnequipItem} onEquip={handleEquipToSlot} canAcceptItem={canAcceptItemInSlot} character={{ str: character.str, dex: character.dex, con: character.con, int: character.int, wis: character.wis, cha: character.cha, level: character.level, class: character.class }} />
                    </div>
                    
                    {/* Feet Row */}
                    <div className="col-start-2 flex justify-center">
                      <EquipmentSlot slotId="feet" item={editedInventory.find(i => (i as any).equippedSlot === 'feet')} onUnequip={handleUnequipItem} onEquip={handleEquipToSlot} canAcceptItem={canAcceptItemInSlot} character={{ str: character.str, dex: character.dex, con: character.con, int: character.int, wis: character.wis, cha: character.cha, level: character.level, class: character.class }} />
                    </div>
                    
                    {/* Weapons Row */}
                    <div className="col-span-3 mt-4 pt-4 border-t border-amber-200">
                      <div className="text-xs text-amber-600 text-center mb-2 font-medium">Weapons</div>
                      <div className="flex justify-center gap-3">
                        <EquipmentSlot slotId="mainHand" item={editedInventory.find(i => (i as any).equippedSlot === 'mainHand' || ((i as any).type === 'weapon' && (i as any).equipped && !(i as any).equippedSlot))} onUnequip={handleUnequipItem} onEquip={handleEquipToSlot} canAcceptItem={canAcceptItemInSlot} character={{ str: character.str, dex: character.dex, con: character.con, int: character.int, wis: character.wis, cha: character.cha, level: character.level, class: character.class }} />
                        <EquipmentSlot slotId="offHand" item={editedInventory.find(i => (i as any).equippedSlot === 'offHand')} onUnequip={handleUnequipItem} onEquip={handleEquipToSlot} canAcceptItem={canAcceptItemInSlot} character={{ str: character.str, dex: character.dex, con: character.con, int: character.int, wis: character.wis, cha: character.cha, level: character.level, class: character.class }} />
                        <EquipmentSlot slotId="ammunition" item={editedInventory.find(i => (i as any).equippedSlot === 'ammunition')} onUnequip={handleUnequipItem} onEquip={handleEquipToSlot} canAcceptItem={canAcceptItemInSlot} character={{ str: character.str, dex: character.dex, con: character.con, int: character.int, wis: character.wis, cha: character.cha, level: character.level, class: character.class }} />
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Attunement Panel */}
              <Card className="parchment-light border-2 border-purple-200">
                <CardHeader className="pb-2">
                  <CardTitle className="font-display text-purple-800 flex items-center gap-2">
                    <Link2 className="w-5 h-5" />
                    Attuned Items ({editedInventory.filter(i => (i as any).attuned).length}/{MAX_ATTUNEMENT_SLOTS})
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {/* Attunement Slots */}
                    {[0, 1, 2].map((slotIndex) => {
                      const attunedItems = editedInventory.filter(i => (i as any).attuned);
                      const item = attunedItems[slotIndex];
                      return (
                        <div
                          key={slotIndex}
                          className={`p-3 rounded-lg border-2 border-dashed ${
                            item 
                              ? 'border-purple-400 bg-purple-50' 
                              : 'border-gray-300 bg-gray-50'
                          }`}
                          data-testid={`attunement-slot-${slotIndex}`}
                        >
                          {item ? (
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <Sparkles className="w-4 h-4 text-purple-500" />
                                <span className="font-medium text-purple-900">{item.name}</span>
                                {(item as any).rarity && (
                                  <Badge className={`text-xs ${getRarityStyle((item as any).rarity).bgColor} ${getRarityStyle((item as any).rarity).textColor}`}>
                                    {(item as any).rarity}
                                  </Badge>
                                )}
                              </div>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 w-6 p-0 text-purple-500 hover:text-purple-700"
                                onClick={() => handleToggleAttunement(item.id)}
                                data-testid={`button-unattune-${item.id}`}
                              >
                                <X className="w-4 h-4" />
                              </Button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 text-gray-400">
                              <Circle className="w-4 h-4" />
                              <span className="text-sm">Empty Attunement Slot</span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                    <p className="text-xs text-purple-600 mt-2">
                      You can attune to a maximum of {MAX_ATTUNEMENT_SLOTS} magic items at once. 
                      Some items require attunement by a specific class.
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Equipment Bonuses Summary */}
            {(equipmentStats.meleeAttackBonus !== 0 || equipmentStats.rangedAttackBonus !== 0 || 
              equipmentStats.savingThrowBonus !== 0 || equipmentStats.spellAttackBonus !== 0 ||
              equipmentStats.damageResistances.length > 0 || equipmentStats.equippedItems.length > 0) && (
              <Card className="parchment-light border-2 border-green-200">
                <CardHeader className="pb-2">
                  <CardTitle className="font-display text-green-800 flex items-center gap-2">
                    <TrendingUp className="w-5 h-5" />
                    Equipment Bonuses
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {(equipmentStats.meleeAttackBonus !== 0 || equipmentStats.meleeDamageBonus !== 0) && (
                      <div className="text-center p-3 bg-red-50 rounded-lg border border-red-200">
                        <Swords className="w-5 h-5 mx-auto text-red-600 mb-1" />
                        <div className="font-bold text-red-800">
                          {equipmentStats.meleeAttackBonus > 0 ? '+' : ''}{equipmentStats.meleeAttackBonus} / {equipmentStats.meleeDamageBonus > 0 ? '+' : ''}{equipmentStats.meleeDamageBonus}
                        </div>
                        <div className="text-xs text-red-600">Melee Hit/Dmg</div>
                      </div>
                    )}
                    {(equipmentStats.rangedAttackBonus !== 0 || equipmentStats.rangedDamageBonus !== 0) && (
                      <div className="text-center p-3 bg-blue-50 rounded-lg border border-blue-200">
                        <Target className="w-5 h-5 mx-auto text-blue-600 mb-1" />
                        <div className="font-bold text-blue-800">
                          {equipmentStats.rangedAttackBonus > 0 ? '+' : ''}{equipmentStats.rangedAttackBonus} / {equipmentStats.rangedDamageBonus > 0 ? '+' : ''}{equipmentStats.rangedDamageBonus}
                        </div>
                        <div className="text-xs text-blue-600">Ranged Hit/Dmg</div>
                      </div>
                    )}
                    {equipmentStats.savingThrowBonus !== 0 && (
                      <div className="text-center p-3 bg-purple-50 rounded-lg border border-purple-200">
                        <Shield className="w-5 h-5 mx-auto text-purple-600 mb-1" />
                        <div className="font-bold text-purple-800">+{equipmentStats.savingThrowBonus}</div>
                        <div className="text-xs text-purple-600">All Saves</div>
                      </div>
                    )}
                    {equipmentStats.spellAttackBonus !== 0 && (
                      <div className="text-center p-3 bg-indigo-50 rounded-lg border border-indigo-200">
                        <Wand2 className="w-5 h-5 mx-auto text-indigo-600 mb-1" />
                        <div className="font-bold text-indigo-800">+{equipmentStats.spellAttackBonus}</div>
                        <div className="text-xs text-indigo-600">Spell Attack</div>
                      </div>
                    )}
                    {equipmentStats.spellSaveDCBonus !== 0 && (
                      <div className="text-center p-3 bg-violet-50 rounded-lg border border-violet-200">
                        <Sparkles className="w-5 h-5 mx-auto text-violet-600 mb-1" />
                        <div className="font-bold text-violet-800">+{equipmentStats.spellSaveDCBonus}</div>
                        <div className="text-xs text-violet-600">Spell DC</div>
                      </div>
                    )}
                    {equipmentStats.initiativeBonus !== 0 && (
                      <div className="text-center p-3 bg-amber-50 rounded-lg border border-amber-200">
                        <Zap className="w-5 h-5 mx-auto text-amber-600 mb-1" />
                        <div className="font-bold text-amber-800">+{equipmentStats.initiativeBonus}</div>
                        <div className="text-xs text-amber-600">Initiative</div>
                      </div>
                    )}
                  </div>
                  {equipmentStats.damageResistances.length > 0 && (
                    <div className="mt-3 p-2 bg-green-50 rounded border border-green-200">
                      <div className="text-xs text-green-700 font-medium mb-1">Damage Resistances</div>
                      <div className="flex flex-wrap gap-1">
                        {equipmentStats.damageResistances.map((r: string) => (
                          <Badge key={r} className="bg-green-200 text-green-800 text-xs capitalize">{r}</Badge>
                        ))}
                      </div>
                    </div>
                  )}
                  {equipmentStats.damageImmunities.length > 0 && (
                    <div className="mt-2 p-2 bg-yellow-50 rounded border border-yellow-200">
                      <div className="text-xs text-yellow-700 font-medium mb-1">Damage Immunities</div>
                      <div className="flex flex-wrap gap-1">
                        {equipmentStats.damageImmunities.map((r: string) => (
                          <Badge key={r} className="bg-yellow-200 text-yellow-800 text-xs capitalize">{r}</Badge>
                        ))}
                      </div>
                    </div>
                  )}
                  {equipmentStats.stealthDisadvantage && (
                    <div className="mt-2 p-2 bg-orange-50 rounded border border-orange-200">
                      <div className="text-xs text-orange-700">⚠️ Stealth Disadvantage from armor</div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Currency and Items Row */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Coins */}
              <Card className="parchment-light border-2 border-amber-200">
                <CardHeader className="pb-2">
                  <CardTitle className="font-display text-amber-800 flex items-center gap-2">
                    <Coins className="w-5 h-5" />
                    Currency
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {[
                      { key: 'pp', label: 'Platinum', color: 'bg-gray-100 border-gray-300 text-gray-800' },
                      { key: 'gp', label: 'Gold', color: 'bg-yellow-50 border-yellow-300 text-yellow-800' },
                      { key: 'ep', label: 'Electrum', color: 'bg-blue-50 border-blue-300 text-blue-800' },
                      { key: 'sp', label: 'Silver', color: 'bg-gray-50 border-gray-300 text-gray-700' },
                      { key: 'cp', label: 'Copper', color: 'bg-orange-50 border-orange-300 text-orange-800' },
                    ].map(coin => (
                      <div key={coin.key} className={`flex items-center justify-between p-3 rounded-lg border ${coin.color}`}>
                        <span className="font-medium">{coin.label}</span>
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8 w-8 p-0"
                            onClick={() => handleCoinChange(coin.key as keyof Coins, editedCoins[coin.key as keyof Coins] - 1)}
                            data-testid={`button-${coin.key}-minus`}
                          >
                            <Minus className="w-4 h-4" />
                          </Button>
                          <Input
                            type="number"
                            value={editedCoins[coin.key as keyof Coins]}
                            onChange={(e) => handleCoinChange(coin.key as keyof Coins, parseInt(e.target.value) || 0)}
                            className="w-20 text-center h-8"
                            data-testid={`input-${coin.key}`}
                          />
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8 w-8 p-0"
                            onClick={() => handleCoinChange(coin.key as keyof Coins, editedCoins[coin.key as keyof Coins] + 1)}
                            data-testid={`button-${coin.key}-plus`}
                          >
                            <Plus className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/* Items */}
              <Card className="lg:col-span-2 parchment-light border-2 border-amber-200">
                <CardHeader className="pb-2 flex flex-row items-center justify-between">
                  <CardTitle className="font-display text-amber-800 flex items-center gap-2">
                    <Package className="w-5 h-5" />
                    Items ({editedInventory.length})
                  </CardTitle>
                  <div className="flex gap-2">
                    <Button 
                      size="sm" 
                      variant="outline"
                      className="border-amber-400 text-amber-700 hover:bg-amber-50" 
                      onClick={() => setShowEquipmentBrowser(true)}
                      data-testid="button-browse-equipment"
                    >
                      <Package className="w-4 h-4 mr-1" />
                      Browse Equipment
                    </Button>
                    <Dialog open={showAddItemDialog} onOpenChange={setShowAddItemDialog}>
                      <DialogTrigger asChild>
                        <Button size="sm" className="bg-amber-600 hover:bg-amber-700" data-testid="button-add-item">
                          <Plus className="w-4 h-4 mr-1" />
                          Add Item
                        </Button>
                      </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>Add New Item</DialogTitle>
                        <DialogDescription>Add an item to your inventory.</DialogDescription>
                      </DialogHeader>
                      <div className="space-y-4 py-4">
                        <div>
                          <Label>Item Name</Label>
                          <Input
                            value={newItem.name || ''}
                            onChange={(e) => setNewItem(prev => ({ ...prev, name: e.target.value }))}
                            placeholder="Healing Potion"
                            data-testid="input-new-item-name"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <Label>Quantity</Label>
                            <Input
                              type="number"
                              value={newItem.quantity || 1}
                              onChange={(e) => setNewItem(prev => ({ ...prev, quantity: parseInt(e.target.value) || 1 }))}
                              min={1}
                              data-testid="input-new-item-quantity"
                            />
                          </div>
                          <div>
                            <Label>Type</Label>
                            <Select
                              value={newItem.type || 'gear'}
                              onValueChange={(value) => setNewItem(prev => ({ ...prev, type: value }))}
                            >
                              <SelectTrigger data-testid="select-new-item-type">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="gear">Gear</SelectItem>
                                <SelectItem value="weapon">Weapon</SelectItem>
                                <SelectItem value="armor">Armor</SelectItem>
                                <SelectItem value="consumable">Consumable</SelectItem>
                                <SelectItem value="treasure">Treasure</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      </div>
                      <DialogFooter>
                        <Button variant="outline" onClick={() => setShowAddItemDialog(false)}>Cancel</Button>
                        <Button onClick={handleAddItem} className="bg-amber-600 hover:bg-amber-700" data-testid="button-confirm-add-item">
                          Add Item
                        </Button>
                      </DialogFooter>
                    </DialogContent>
                    </Dialog>
                  </div>
                </CardHeader>
                <CardContent>
                  <ScrollArea className="h-[400px]">
                    {editedInventory.length === 0 ? (
                      <div className="text-center py-12 text-amber-600">
                        <Package className="w-12 h-12 mx-auto mb-3 opacity-50" />
                        <p>Your inventory is empty</p>
                        <p className="text-sm mt-1">Click "Add Item" to get started</p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {editedInventory.map((item) => {
                          const itemData = item as any;
                          const itemCategory = itemData.category || item.type;
                          const isEquipped = itemData.equippedSlot || itemData.equipped;
                          return (
                            <HoverCard key={item.id}>
                              <HoverCardTrigger asChild>
                                <div
                                  draggable={!isEquipped}
                                  onDragStart={(e) => {
                                    e.dataTransfer.setData('text/plain', item.id);
                                    e.dataTransfer.effectAllowed = 'move';
                                  }}
                                  className={`flex items-center justify-between p-3 rounded-lg border cursor-grab active:cursor-grabbing hover:shadow-md transition-all ${
                                    isEquipped ? 'ring-2 ring-green-400 ' : ''
                                  }${
                                    item.type === 'consumable' ? 'bg-green-50 border-green-200' :
                                    item.type === 'weapon' ? 'bg-red-50 border-red-200' :
                                    item.type === 'armor' ? 'bg-blue-50 border-blue-200' :
                                    item.type === 'treasure' ? 'bg-yellow-50 border-yellow-200' :
                                    'bg-amber-50 border-amber-200'
                                  }`}
                                  data-testid={`item-${item.id}`}
                                >
                                  <div className="flex items-center gap-3">
                                    <div className={`w-8 h-8 rounded-md border flex items-center justify-center shrink-0 ${isEquipped ? 'bg-green-200/50 border-green-400' : 'bg-amber-200/50 border-amber-400'}`}>
                                      <ItemIcon category={itemCategory} subtype={itemData.subtype} weaponType={itemData.weaponType} className={`w-4 h-4 ${isEquipped ? 'text-green-800' : 'text-amber-800'}`} />
                                    </div>
                                    <div className="flex flex-col">
                                      <div className="flex items-center gap-2">
                                        <span className="font-medium text-gray-900">{item.name}</span>
                                        {isEquipped && <Badge className="bg-green-600 text-white text-[9px] px-1 py-0">Equipped</Badge>}
                                      </div>
                                      <div className="flex items-center gap-1 flex-wrap">
                                        <Badge variant="outline" className="text-[10px] px-1 py-0 capitalize">{item.type}</Badge>
                                        {itemData.damageAmount && <Badge className="bg-red-200 text-red-800 text-[10px] px-1 py-0">{itemData.damageAmount}</Badge>}
                                        {itemData.acBase && <Badge className="bg-blue-200 text-blue-800 text-[10px] px-1 py-0">AC {itemData.acBase}</Badge>}
                                        {itemData.acBonus && <Badge className="bg-blue-200 text-blue-800 text-[10px] px-1 py-0">+{itemData.acBonus} AC</Badge>}
                                        {itemData.attackBonus && <Badge className="bg-green-200 text-green-800 text-[10px] px-1 py-0">+{itemData.attackBonus} hit</Badge>}
                                        {itemData.magical && <Sparkles className="w-3 h-3 text-purple-500" />}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    {!isEquipped && (
                                      <>
                                        <Button size="sm" variant="ghost" className="h-8 w-8 p-0" onClick={() => handleItemQuantityChange(item.id, -1)} data-testid={`button-item-minus-${item.id}`}>
                                          <Minus className="w-4 h-4" />
                                        </Button>
                                        <span className="w-8 text-center font-medium">{item.quantity}</span>
                                        <Button size="sm" variant="ghost" className="h-8 w-8 p-0" onClick={() => handleItemQuantityChange(item.id, 1)} data-testid={`button-item-plus-${item.id}`}>
                                          <Plus className="w-4 h-4" />
                                        </Button>
                                      </>
                                    )}
                                    {isEquipped && itemData.equippedSlot && (
                                      <Button size="sm" variant="outline" className="h-8 px-2 text-amber-700 border-amber-300" onClick={() => handleUnequipItem(item.id)} data-testid={`button-unequip-item-${item.id}`}>
                                        Unequip
                                      </Button>
                                    )}
                                    <Button size="sm" variant="ghost" className="h-8 w-8 p-0 text-red-500 hover:text-red-700 hover:bg-red-50" onClick={() => handleRemoveItem(item.id)} data-testid={`button-item-remove-${item.id}`}>
                                      <Trash2 className="w-4 h-4" />
                                    </Button>
                                  </div>
                                </div>
                              </HoverCardTrigger>
                              <HoverCardContent className="w-80 p-4 parchment-light rounded-lg z-[100]" side="left" align="start" sideOffset={8} avoidCollisions={true} collisionPadding={20}>
                                <ItemTooltip 
                                  item={item} 
                                  character={{
                                    str: character.str,
                                    dex: character.dex,
                                    con: character.con,
                                    int: character.int,
                                    wis: character.wis,
                                    cha: character.cha,
                                    level: character.level,
                                    class: character.class,
                                  }}
                                />
                              </HoverCardContent>
                            </HoverCard>
                          );
                        })}
                      </div>
                    )}
                  </ScrollArea>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Bank Tab - 50 Slot Storage */}
          <TabsContent value="bank" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Bank Storage */}
              <Card className="parchment-light border-2 border-amber-200">
                <CardHeader className="pb-2">
                  <CardTitle className="font-display text-amber-800 flex items-center gap-2">
                    <Archive className="w-5 h-5" />
                    Bank Storage
                    <Badge className="ml-2 bg-amber-100 text-amber-700">
                      {((character.bank as any[]) || []).length} / 50 slots
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-amber-600 mb-4">
                    Store items here to free up inventory space. Bank items don't affect your encumbrance.
                  </p>
                  
                  {/* Bank Search */}
                  <div className="relative mb-4">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-amber-500" />
                    <Input
                      placeholder="Search bank..."
                      value={bankSearch}
                      onChange={(e) => setBankSearch(e.target.value)}
                      className="pl-10 border-amber-300"
                      data-testid="input-bank-search"
                    />
                  </div>

                  {/* Bank Grid - 50 slots */}
                  <ScrollArea className="h-[400px]">
                    <div className="grid grid-cols-5 gap-2">
                      {(() => {
                        const bank = (character.bank as any[]) || [];
                        const filteredBank = bankSearch 
                          ? bank.filter(item => item.name?.toLowerCase().includes(bankSearch.toLowerCase()))
                          : bank;
                        
                        return filteredBank.map((item, index) => (
                          <div
                            key={item.id || index}
                            className="relative group aspect-square border border-amber-300 rounded-lg bg-amber-50 hover:bg-amber-100 transition-colors flex flex-col items-center justify-center p-1 cursor-pointer"
                            data-testid={`bank-slot-${index}`}
                          >
                            <div className="text-xs font-medium text-amber-800 truncate w-full text-center">
                              {item.name}
                            </div>
                            {item.quantity > 1 && (
                              <Badge className="absolute bottom-0 right-0 text-[10px] h-4 px-1 bg-amber-600">
                                {item.quantity}
                              </Badge>
                            )}
                            <div className="absolute inset-0 bg-black/80 opacity-0 group-hover:opacity-100 transition-opacity rounded-lg flex flex-col items-center justify-center gap-1 p-1">
                              <span className="text-xs text-white truncate w-full text-center">{item.name}</span>
                              <Button
                                size="sm"
                                variant="secondary"
                                className="h-6 text-xs px-2"
                                onClick={async () => {
                                  const qty = withdrawQuantity[item.id] || 1;
                                  try {
                                    const res = await fetch(`/api/characters/${id}/bank/withdraw`, {
                                      method: 'POST',
                                      headers: { 'Content-Type': 'application/json' },
                                      body: JSON.stringify({ itemId: item.id, quantity: qty }),
                                      credentials: 'include'
                                    });
                                    if (res.ok) {
                                      queryClient.invalidateQueries({ queryKey: ['character', id] });
                                    }
                                  } catch (error) {
                                    console.error('Withdraw failed:', error);
                                  }
                                }}
                                data-testid={`withdraw-${item.id}`}
                              >
                                Withdraw
                              </Button>
                            </div>
                          </div>
                        ));
                      })()}
                      {/* Empty slots */}
                      {Array.from({ length: Math.max(0, 50 - ((character.bank as any[]) || []).length) }).map((_, i) => (
                        <div
                          key={`empty-${i}`}
                          className="aspect-square border border-dashed border-amber-200 rounded-lg bg-amber-50/50 flex items-center justify-center"
                        >
                          <span className="text-amber-300 text-xs">Empty</span>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>

              {/* Deposit from Inventory */}
              <Card className="parchment-light border-2 border-amber-200">
                <CardHeader className="pb-2">
                  <CardTitle className="font-display text-amber-800 flex items-center gap-2">
                    <ArrowLeftRight className="w-5 h-5" />
                    Deposit Items
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-amber-600 mb-4">
                    Click items from your inventory to deposit them into your bank.
                  </p>
                  
                  <ScrollArea className="h-[400px]">
                    <div className="space-y-2">
                      {editedInventory.filter(item => !(item as any).equipped).map((item, index) => {
                        const itemData = item as any;
                        return (
                          <div
                            key={item.id || index}
                            className="flex items-center justify-between p-2 bg-amber-50 rounded-lg border border-amber-200 hover:bg-amber-100 transition-colors"
                            data-testid={`deposit-item-${index}`}
                          >
                            <div className="flex items-center gap-2 flex-1 min-w-0">
                              <div className="flex-1 min-w-0">
                                <div className="font-medium text-amber-900 truncate">{item.name}</div>
                                <div className="text-xs text-amber-600">
                                  Qty: {item.quantity} | {itemData.type || 'gear'}
                                </div>
                              </div>
                            </div>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs border-amber-300 hover:bg-amber-200"
                              onClick={async () => {
                                try {
                                  const res = await fetch(`/api/characters/${id}/bank/deposit`, {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ itemId: item.id, quantity: 1 }),
                                    credentials: 'include'
                                  });
                                  if (res.ok) {
                                    queryClient.invalidateQueries({ queryKey: ['character', id] });
                                  }
                                } catch (error) {
                                  console.error('Deposit failed:', error);
                                }
                              }}
                              data-testid={`deposit-${item.id}`}
                            >
                              Deposit
                            </Button>
                          </div>
                        );
                      })}
                      {editedInventory.filter(item => !(item as any).equipped).length === 0 && (
                        <div className="text-center text-amber-600 py-8">
                          No items in inventory to deposit
                        </div>
                      )}
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>
            </div>

            {/* Bank Coins */}
            <Card className="parchment-light border-2 border-amber-200">
              <CardHeader className="pb-2">
                <CardTitle className="font-display text-amber-800 flex items-center gap-2">
                  <Coins className="w-5 h-5" />
                  Bank Vault - Coin Storage
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-amber-600 mb-4">
                  Store coins here. Bank coins don't count towards your encumbrance.
                </p>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Current Bank Coins */}
                  <div>
                    <h4 className="font-medium text-amber-800 mb-2">Bank Coins</h4>
                    <div className="flex flex-wrap gap-2">
                      {(['pp', 'gp', 'ep', 'sp', 'cp'] as const).map(coin => {
                        const bankCoins = (character.bankCoins as any) || { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
                        const coinColors: Record<string, string> = {
                          cp: 'bg-orange-100 text-orange-800 border-orange-300',
                          sp: 'bg-gray-100 text-gray-800 border-gray-300',
                          ep: 'bg-blue-100 text-blue-800 border-blue-300',
                          gp: 'bg-yellow-100 text-yellow-800 border-yellow-300',
                          pp: 'bg-purple-100 text-purple-800 border-purple-300',
                        };
                        return (
                          <div
                            key={coin}
                            className={`px-3 py-2 rounded-lg border ${coinColors[coin]} font-medium`}
                          >
                            {bankCoins[coin] || 0} {coin.toUpperCase()}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Your Coins */}
                  <div>
                    <h4 className="font-medium text-amber-800 mb-2">Your Coins (Inventory)</h4>
                    <div className="flex flex-wrap gap-2">
                      {(['pp', 'gp', 'ep', 'sp', 'cp'] as const).map(coin => {
                        const coinColors: Record<string, string> = {
                          cp: 'bg-orange-100 text-orange-800 border-orange-300',
                          sp: 'bg-gray-100 text-gray-800 border-gray-300',
                          ep: 'bg-blue-100 text-blue-800 border-blue-300',
                          gp: 'bg-yellow-100 text-yellow-800 border-yellow-300',
                          pp: 'bg-purple-100 text-purple-800 border-purple-300',
                        };
                        return (
                          <div
                            key={coin}
                            className={`px-3 py-2 rounded-lg border ${coinColors[coin]} font-medium`}
                          >
                            {editedCoins[coin] || 0} {coin.toUpperCase()}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Coin Transfer */}
                <div className="mt-6 pt-4 border-t border-amber-200">
                  <h4 className="font-medium text-amber-800 mb-3">Transfer Coins</h4>
                  <div className="grid grid-cols-5 gap-3">
                    {(['cp', 'sp', 'ep', 'gp', 'pp'] as const).map(coin => (
                      <div key={coin} className="space-y-2">
                        <Label className="text-xs text-amber-700">{coin.toUpperCase()}</Label>
                        <Input
                          type="number"
                          min={0}
                          value={coinTransferAmount[coin] || 0}
                          onChange={(e) => setCoinTransferAmount(prev => ({ ...prev, [coin]: parseInt(e.target.value) || 0 }))}
                          className="h-8 text-center border-amber-300"
                          data-testid={`coin-transfer-${coin}`}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-3 mt-4">
                    <Button
                      variant="outline"
                      className="flex-1 border-amber-300 hover:bg-amber-100"
                      onClick={async () => {
                        for (const [coinType, amount] of Object.entries(coinTransferAmount)) {
                          if (amount > 0) {
                            try {
                              await fetch(`/api/characters/${id}/bank/deposit-coins`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ coinType, amount }),
                                credentials: 'include'
                              });
                            } catch (error) {
                              console.error('Deposit coins failed:', error);
                            }
                          }
                        }
                        queryClient.invalidateQueries({ queryKey: ['character', id] });
                        setCoinTransferAmount({ cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 });
                      }}
                      data-testid="deposit-coins"
                    >
                      Deposit to Bank
                    </Button>
                    <Button
                      variant="outline"
                      className="flex-1 border-amber-300 hover:bg-amber-100"
                      onClick={async () => {
                        for (const [coinType, amount] of Object.entries(coinTransferAmount)) {
                          if (amount > 0) {
                            try {
                              await fetch(`/api/characters/${id}/bank/withdraw-coins`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ coinType, amount }),
                                credentials: 'include'
                              });
                            } catch (error) {
                              console.error('Withdraw coins failed:', error);
                            }
                          }
                        }
                        queryClient.invalidateQueries({ queryKey: ['character', id] });
                        setCoinTransferAmount({ cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 });
                      }}
                      data-testid="withdraw-coins"
                    >
                      Withdraw from Bank
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Spells Tab */}
          <TabsContent value="spells" className="space-y-6">
            {/* Racial Innate Spells - Always show if character has them */}
            {(() => {
              const raceName = character.subrace || character.race || 'human';
              const innateSpells = getRacialInnateSpells(raceName, character.level);
              const pendingSpells = (() => {
                const traits = getRacialTraits(raceName);
                if (!traits?.innateSpellcasting) return [];
                return traits.innateSpellcasting.spells
                  .filter(s => character.level < s.atLevel)
                  .map(s => ({
                    name: s.name.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
                    atLevel: s.atLevel,
                    level: s.level,
                    usesPerDay: s.usesPerDay
                  }));
              })();
              
              if (innateSpells.length === 0 && pendingSpells.length === 0) return null;
              
              return (
                <Card className="parchment-light border-2 border-purple-200">
                  <CardHeader className="pb-2">
                    <CardTitle className="font-display text-purple-800 flex items-center gap-2">
                      <Sparkles className="w-5 h-5" />
                      Racial Innate Spells
                      <Badge className="ml-2 bg-purple-100 text-purple-700">
                        {innateSpells.length} Available
                      </Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-purple-600 mb-4">
                      These spells are granted by your {character.subrace || character.race} heritage. They don't require spell slots.
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {innateSpells.map(spell => (
                        <div 
                          key={spell.slug}
                          className="flex items-center justify-between p-3 bg-purple-50 rounded-lg border border-purple-200"
                          data-testid={`innate-spell-${spell.slug}`}
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-purple-200 flex items-center justify-center">
                              <Wand2 className="w-5 h-5 text-purple-700" />
                            </div>
                            <div>
                              <div className="font-medium text-purple-900">{spell.name}</div>
                              <div className="text-xs text-purple-600">
                                {spell.level === 0 ? 'Cantrip' : `Level ${spell.level}`} · {spell.spellcastingAbility}
                              </div>
                            </div>
                          </div>
                          <Badge className={`${
                            spell.usesPerDay === -1 
                              ? 'bg-green-100 text-green-700' 
                              : 'bg-amber-100 text-amber-700'
                          }`}>
                            {spell.usesPerDay === -1 ? 'At Will' : `${spell.usesPerDay}/day`}
                          </Badge>
                        </div>
                      ))}
                      {pendingSpells.map(spell => (
                        <div 
                          key={spell.name}
                          className="flex items-center justify-between p-3 bg-gray-100 rounded-lg border border-gray-200 opacity-60"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-gray-200 flex items-center justify-center">
                              <Wand2 className="w-5 h-5 text-gray-400" />
                            </div>
                            <div>
                              <div className="font-medium text-gray-600">{spell.name}</div>
                              <div className="text-xs text-gray-500">
                                {spell.level === 0 ? 'Cantrip' : `Level ${spell.level}`}
                              </div>
                            </div>
                          </div>
                          <Badge className="bg-gray-200 text-gray-600">
                            Unlocks Lv {spell.atLevel}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              );
            })()}
            
            {!isSpellcaster ? (
              (() => {
                const raceName = character.subrace || character.race || 'human';
                const innateSpells = getRacialInnateSpells(raceName, character.level);
                if (innateSpells.length > 0) {
                  return (
                    <Card className="parchment-light border-2 border-amber-200 p-6 text-center">
                      <p className="text-amber-600">
                        {character.class} characters don't have class spellcasting, but you have racial innate spells above!
                      </p>
                    </Card>
                  );
                }
                return (
                  <Card className="parchment-light border-2 border-amber-200 p-8 text-center">
                    <Wand2 className="w-16 h-16 mx-auto text-amber-400 mb-4" />
                    <h3 className="text-xl font-display text-amber-800 mb-2">No Spellcasting</h3>
                    <p className="text-amber-600">
                      {character.class} characters don't have innate spellcasting abilities.
                    </p>
                  </Card>
                );
              })()
            ) : (
              <div className="space-y-4">
                {/* Spellcasting Info Bar */}
                <Card className="parchment-light border-2 border-amber-200">
                  <CardContent className="py-4">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <div className="text-center">
                          <div className="text-xs text-amber-600 uppercase tracking-wide">Spellcasting</div>
                          <div className="font-display text-amber-800">{spellcastingInfo?.spellcastingAbility}</div>
                        </div>
                        <Separator orientation="vertical" className="h-8" />
                        <div className="text-center">
                          <div className="text-xs text-amber-600 uppercase tracking-wide">Max Spell Level</div>
                          <div className="font-display text-amber-800">{maxSpellLevel === 0 ? 'Cantrips Only' : `Level ${maxSpellLevel}`}</div>
                        </div>
                        <Separator orientation="vertical" className="h-8" />
                        <div className="text-center">
                          <div className="text-xs text-amber-600 uppercase tracking-wide">{spellLimitLabel}</div>
                          <div className="font-display text-amber-800">
                            <span className={preparedSpells.filter(s => {
                              const sp = classSpells.find((cs: DndSpell) => cs.name === s);
                              return sp && (typeof sp.level === 'number' ? sp.level : 0) > 0;
                            }).length >= maxPreparedSpells ? 'text-red-600' : ''}>
                              {preparedSpells.filter(s => {
                                const sp = classSpells.find((cs: DndSpell) => cs.name === s);
                                return sp && (typeof sp.level === 'number' ? sp.level : 0) > 0;
                              }).length}
                            </span>
                            {' / '}{maxPreparedSpells}
                          </div>
                        </div>
                      </div>
                      <Badge className={`${spellcastingInfo?.type === 'known' ? 'bg-purple-200 text-purple-800' : 'bg-blue-200 text-blue-800'}`}>
                        {spellcastingInfo?.type === 'known' ? 'Known Caster' : 'Prepared Caster'}
                      </Badge>
                    </div>
                  </CardContent>
                </Card>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Prepared/Known Spells */}
                  <Card className="parchment-light border-2 border-amber-200">
                    <CardHeader className="pb-2">
                      <CardTitle className="font-display text-amber-800 flex items-center gap-2">
                        <Star className="w-5 h-5 text-yellow-500 fill-current" />
                        {spellLimitLabel}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ScrollArea className="h-[300px]">
                        {preparedSpells.length === 0 ? (
                          <p className="text-center text-amber-600 py-8">
                            No spells {spellcastingInfo?.type === 'known' ? 'known' : 'prepared'}. Select spells from the list.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {preparedSpells.map((spellName) => {
                              const spell = classSpells.find((s: DndSpell) => s.name === spellName);
                              const spellLevel = spell ? (typeof spell.level === 'number' ? spell.level : 0) : 0;
                              return (
                                <HoverCard key={spellName} openDelay={200} closeDelay={100}>
                                  <HoverCardTrigger asChild>
                                    <div
                                      className="flex items-center justify-between p-2 bg-indigo-50 rounded-lg border border-indigo-200 cursor-pointer"
                                    >
                                      <div className="flex items-center gap-2">
                                        <Sparkles className="w-4 h-4 text-indigo-500" />
                                        <span className="font-medium text-indigo-900">{spellName}</span>
                                        {spell && (
                                          <Badge className="text-xs bg-indigo-200 text-indigo-800">
                                            {spellLevel === 0 ? 'Cantrip' : `Level ${spellLevel}`}
                                          </Badge>
                                        )}
                                      </div>
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleTogglePreparedSpell(spellName, spellLevel);
                                        }}
                                        className="text-red-500 hover:text-red-700"
                                        data-testid={`button-unprepare-${spellName.toLowerCase().replace(/\s+/g, '-')}`}
                                      >
                                        <X className="w-4 h-4" />
                                      </Button>
                                    </div>
                                  </HoverCardTrigger>
                                  {spell && (
                                    <HoverCardContent className="w-80 parchment-light border-2 border-amber-200" side="right">
                                      <SpellTooltip spell={spell} />
                                    </HoverCardContent>
                                  )}
                                </HoverCard>
                              );
                            })}
                          </div>
                        )}
                      </ScrollArea>
                    </CardContent>
                  </Card>

                  {/* Available Spells */}
                  <Card className="parchment-light border-2 border-amber-200">
                    <CardHeader className="pb-2">
                      <CardTitle className="font-display text-amber-800 flex items-center gap-2">
                        <BookOpen className="w-5 h-5" />
                        Available Spells
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ScrollArea className="h-[300px]">
                        {Object.keys(spellsByLevel).sort((a, b) => Number(a) - Number(b)).map(levelStr => {
                          const level = Number(levelStr);
                          const levelSpells = spellsByLevel[level];
                          const isAccessible = level === 0 || level <= maxSpellLevel;
                          
                          return (
                            <div key={level} className="mb-4">
                              <div className={`sticky top-0 px-2 py-1 rounded font-display text-sm mb-2 flex items-center justify-between ${
                                isAccessible ? 'bg-amber-100 text-amber-800' : 'bg-gray-200 text-gray-500'
                              }`}>
                                <span>{level === 0 ? 'Cantrips' : `Level ${level} Spells`}</span>
                                {!isAccessible && (
                                  <Badge className="text-[10px] bg-gray-300 text-gray-600">
                                    Requires Level {level === 1 ? 1 : level === 2 ? 3 : level === 3 ? 5 : level === 4 ? 7 : level === 5 ? 9 : level === 6 ? 11 : level === 7 ? 13 : level === 8 ? 15 : 17}
                                  </Badge>
                                )}
                              </div>
                              <div className="space-y-1">
                                {levelSpells.map((spell: DndSpell) => {
                                  const isPrepared = preparedSpells.includes(spell.name);
                                  const spellLevel = typeof spell.level === 'number' ? spell.level : 0;
                                  const canSelect = isAccessible && (isPrepared || spellLevel === 0 || !isAtSpellLimit);
                                  
                                  return (
                                    <HoverCard key={spell.name} openDelay={200} closeDelay={100}>
                                      <HoverCardTrigger asChild>
                                        <div
                                          className={`flex items-center justify-between p-2 rounded-lg border transition-colors ${
                                            !isAccessible 
                                              ? 'bg-gray-100 border-gray-200 opacity-50 cursor-not-allowed'
                                              : isPrepared 
                                                ? 'bg-indigo-100 border-indigo-300 cursor-pointer' 
                                                : canSelect
                                                  ? 'bg-white border-gray-200 hover:bg-gray-50 cursor-pointer'
                                                  : 'bg-gray-50 border-gray-200 opacity-60 cursor-not-allowed'
                                          }`}
                                          onClick={() => {
                                            if (isAccessible && canSelect) {
                                              handleTogglePreparedSpell(spell.name, spellLevel);
                                            }
                                          }}
                                          data-testid={`spell-option-${spell.slug || spell.name.toLowerCase().replace(/\s+/g, '-')}`}
                                        >
                                          <div className="flex items-center gap-2">
                                            <span className={`font-medium ${
                                              !isAccessible ? 'text-gray-400' : isPrepared ? 'text-indigo-900' : 'text-gray-900'
                                            }`}>
                                              {spell.name}
                                            </span>
                                            {spell.concentration && (
                                              <Badge className="text-[10px] bg-purple-200 text-purple-800">C</Badge>
                                            )}
                                            {spell.ritual && (
                                              <Badge className="text-[10px] bg-green-200 text-green-800">R</Badge>
                                            )}
                                          </div>
                                          <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                                            !isAccessible 
                                              ? 'border-gray-300 bg-gray-200'
                                              : isPrepared 
                                                ? 'bg-indigo-500 border-indigo-500' 
                                                : 'border-gray-300'
                                          }`}>
                                            {isPrepared && <Check className="w-3 h-3 text-white" />}
                                          </div>
                                        </div>
                                      </HoverCardTrigger>
                                      <HoverCardContent className="w-80 parchment-light border-2 border-amber-200" side="left">
                                        <SpellTooltip spell={spell} />
                                      </HoverCardContent>
                                    </HoverCard>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </ScrollArea>
                    </CardContent>
                  </Card>
                </div>
              </div>
            )}
          </TabsContent>

          {/* Level Up Tab */}
          <TabsContent value="levelup" className="space-y-6">
            <Card className="parchment-light border-2 border-amber-200">
              <CardHeader>
                <CardTitle className="font-display text-amber-800 flex items-center gap-2">
                  <TrendingUp className="w-5 h-5" />
                  Level Up Your Character
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-center py-8">
                  {/* Current Level */}
                  <div className="inline-flex items-center justify-center w-24 h-24 rounded-full bg-gradient-to-br from-amber-400 to-amber-600 text-white mb-6">
                    <div>
                      <div className="text-3xl font-display">{character.level}</div>
                      <div className="text-xs opacity-80">Current</div>
                    </div>
                  </div>
                  
                  {/* XP Progress Display */}
                  <div className="max-w-md mx-auto mb-6">
                    <div className="flex items-center justify-between text-sm mb-2">
                      <span className="text-amber-700 font-medium flex items-center gap-1">
                        <Star className="w-4 h-4 text-yellow-500 fill-current" />
                        Experience Progress
                      </span>
                      <span className="text-amber-600 font-bold">
                        {formatXPProgress(character.experience || 0, character.level)}
                      </span>
                    </div>
                    <div className="relative h-4 bg-amber-200/50 rounded-full border border-amber-300 overflow-hidden">
                      <div 
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${getXPProgressPercent(character.experience || 0, character.level)}%`,
                          background: 'linear-gradient(90deg, #fbbf24, #f59e0b, #d97706)',
                          boxShadow: canLevelUp(character.experience || 0, character.level) 
                            ? '0 0 15px rgba(251,191,36,0.8), inset 0 1px 0 rgba(255,255,255,0.3)' 
                            : 'inset 0 1px 0 rgba(255,255,255,0.3)',
                        }}
                      />
                    </div>
                    <div className="text-xs text-amber-600 mt-1">
                      {character.level < 20 
                        ? `${getXPToNextLevel(character.experience || 0, character.level).toLocaleString()} XP needed for Level ${character.level + 1}`
                        : 'Maximum level reached!'
                      }
                    </div>
                  </div>

                  {character.level < 20 && (
                    <>
                      <div className="flex items-center justify-center gap-4 mb-8">
                        <ChevronUp className={`w-8 h-8 ${canLevelUp(character.experience || 0, character.level) ? 'text-green-500 animate-bounce' : 'text-amber-500'}`} />
                        <div className={`w-24 h-24 rounded-full flex items-center justify-center text-white ${
                          canLevelUp(character.experience || 0, character.level) 
                            ? 'bg-gradient-to-br from-green-400 to-green-600 shadow-lg shadow-green-500/50' 
                            : 'bg-gradient-to-br from-gray-400 to-gray-500 opacity-60'
                        }`}>
                          <div>
                            <div className="text-3xl font-display">{character.level + 1}</div>
                            <div className="text-xs opacity-80">Next Level</div>
                          </div>
                        </div>
                      </div>

                      <div className="max-w-md mx-auto space-y-4 mb-8">
                        <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                          <span className="text-red-800">HP Increase</span>
                          <span className="font-bold text-red-900">+{Math.ceil(hitDie / 2) + 1 + conMod} HP</span>
                        </div>
                        {character.level + 1 >= 5 && character.level < 5 && (
                          <div className="flex items-center justify-between p-3 bg-purple-50 rounded-lg">
                            <span className="text-purple-800">Proficiency Bonus</span>
                            <span className="font-bold text-purple-900">+2 → +3</span>
                          </div>
                        )}
                        <div className="flex items-center justify-between p-3 bg-blue-50 rounded-lg">
                          <span className="text-blue-800">Hit Dice</span>
                          <span className="font-bold text-blue-900">{character.level}d{hitDie} → {character.level + 1}d{hitDie}</span>
                        </div>
                      </div>

                      <Button 
                        size="lg" 
                        className={`px-8 ${
                          canLevelUp(character.experience || 0, character.level)
                            ? 'bg-gradient-to-r from-green-500 to-green-600 hover:from-green-600 hover:to-green-700 text-white shadow-lg shadow-green-500/30'
                            : 'bg-gray-300 text-gray-500 cursor-not-allowed'
                        }`}
                        disabled={!canLevelUp(character.experience || 0, character.level)}
                        onClick={() => {
                          if (canLevelUp(character.experience || 0, character.level)) {
                            setLevelUpResult(null);
                            setAsiChoices({});
                            setSelectedSubclass(null);
                            setShowLevelUpModal(true);
                          }
                        }}
                        data-testid="button-level-up"
                      >
                        <Crown className="w-5 h-5 mr-2" />
                        {canLevelUp(character.experience || 0, character.level) 
                          ? `Level Up to ${character.level + 1}` 
                          : 'Not Enough XP'
                        }
                      </Button>
                      
                      {!canLevelUp(character.experience || 0, character.level) && (
                        <p className="text-sm text-amber-600 mt-4">
                          Earn more experience in Solo Play or hosted games to unlock the next level!
                        </p>
                      )}
                      {canLevelUp(character.experience || 0, character.level) && (
                        <p className="text-sm text-green-600 mt-4 font-medium">
                          ✨ You have enough XP! Leveling up will roll your HP and unlock new features.
                        </p>
                      )}
                    </>
                  )}
                  
                  {character.level >= 20 && (
                    <div className="text-center">
                      <Crown className="w-16 h-16 mx-auto text-amber-500 mb-4" />
                      <p className="text-xl font-display text-amber-800 mb-2">Maximum Level Achieved!</p>
                      <p className="text-amber-600">Your character has reached the pinnacle of power.</p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Equipment Browser Dialog */}
      <Dialog open={showEquipmentBrowser} onOpenChange={setShowEquipmentBrowser}>
        <DialogContent className="max-w-6xl max-h-[92vh] overflow-hidden flex flex-col parchment-light">
          <DialogHeader>
            <DialogTitle className="font-display text-amber-900 flex items-center gap-2">
              <Package className="w-5 h-5 text-amber-700" />
              Equipment Compendium
            </DialogTitle>
            <DialogDescription className="text-amber-800">
              Browse weapons, armor, gear, and magic items from D&D 5e SRD. Hover over items for full details.
            </DialogDescription>
          </DialogHeader>
          
          {/* Filters */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 py-3">
            <div>
              <Label className="text-xs text-amber-700">Search</Label>
              <Input
                placeholder="Search items..."
                value={equipmentSearch}
                onChange={(e) => setEquipmentSearch(e.target.value)}
                className="border-amber-300 h-9"
                data-testid="input-equipment-search"
              />
            </div>
            <div>
              <Label className="text-xs text-amber-700">Category</Label>
              <Select value={equipmentCategory || "all"} onValueChange={(v) => setEquipmentCategory(v === "all" ? "" : v)}>
                <SelectTrigger className="h-9" data-testid="select-equipment-category">
                  <SelectValue placeholder="All Categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  <SelectItem value="weapon">Weapons</SelectItem>
                  <SelectItem value="armor">Armor</SelectItem>
                  <SelectItem value="shield">Shields</SelectItem>
                  <SelectItem value="adventuringGear">Adventuring Gear</SelectItem>
                  <SelectItem value="tool">Tools</SelectItem>
                  <SelectItem value="ammunition">Ammunition</SelectItem>
                  <SelectItem value="potion">Potions</SelectItem>
                  <SelectItem value="ring">Rings</SelectItem>
                  <SelectItem value="rod">Rods</SelectItem>
                  <SelectItem value="staff">Staves</SelectItem>
                  <SelectItem value="wand">Wands</SelectItem>
                  <SelectItem value="wondrousItem">Wondrous Items</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs text-amber-700">Rarity</Label>
              <Select value={equipmentRarity || "all"} onValueChange={(v) => setEquipmentRarity(v === "all" ? "" : v)}>
                <SelectTrigger className="h-9" data-testid="select-equipment-rarity">
                  <SelectValue placeholder="All Rarities" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Rarities</SelectItem>
                  <SelectItem value="mundane">Mundane</SelectItem>
                  <SelectItem value="common">Common</SelectItem>
                  <SelectItem value="uncommon">Uncommon</SelectItem>
                  <SelectItem value="rare">Rare</SelectItem>
                  <SelectItem value="very rare">Very Rare</SelectItem>
                  <SelectItem value="legendary">Legendary</SelectItem>
                  <SelectItem value="artifact">Artifact</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs text-amber-700">Type</Label>
              <Select value={equipmentMagical || "all"} onValueChange={(v) => setEquipmentMagical(v === "all" ? "" : v)}>
                <SelectTrigger className="h-9" data-testid="select-equipment-magical">
                  <SelectValue placeholder="All Types" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Items</SelectItem>
                  <SelectItem value="false">Mundane Only</SelectItem>
                  <SelectItem value="true">Magical Only</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          
          {/* Results */}
          <div className="flex-1 min-h-0 overflow-y-auto border border-amber-400 rounded-lg bg-amber-100/30">
            <div className="p-3">
              {equipmentLoading ? (
                <div className="flex items-center justify-center py-12">
                  <div className="animate-spin w-8 h-8 border-4 border-amber-600 border-t-transparent rounded-full" />
                  <span className="ml-3 text-amber-800">Loading equipment...</span>
                </div>
              ) : equipmentItems.length === 0 ? (
                <div className="text-center py-12 text-amber-700">
                  <Package className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>No equipment found</p>
                  <p className="text-sm mt-1">Try adjusting your search filters</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {equipmentItems.map((item: any) => {
                    const rarityColors: Record<string, string> = {
                      mundane: 'bg-amber-50 border-amber-300',
                      common: 'bg-amber-50 border-amber-400',
                      uncommon: 'bg-green-100 border-green-500',
                      rare: 'bg-blue-100 border-blue-500',
                      'very rare': 'bg-purple-100 border-purple-500',
                      legendary: 'bg-orange-100 border-orange-500',
                      artifact: 'bg-red-100 border-red-500',
                    };
                    const rarityColor = rarityColors[item.rarity?.toLowerCase()] || 'bg-amber-50 border-amber-300';
                    
                    return (
                      <HoverCard key={item.id || item.slug}>
                        <HoverCardTrigger asChild>
                          <div
                            className={`p-3 rounded-lg border-2 ${rarityColor} hover:shadow-md transition-all cursor-pointer`}
                            data-testid={`equipment-item-${item.slug}`}
                          >
                            <div className="flex items-start gap-2">
                              <div className="w-8 h-8 rounded-md bg-amber-200/50 border border-amber-400 flex items-center justify-center shrink-0">
                                <ItemIcon category={item.category} subtype={item.subtype} weaponType={item.weaponType} className="w-4 h-4 text-amber-800" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-medium text-sm text-gray-900">{item.name}</span>
                                  {item.magical && <Sparkles className="w-3 h-3 text-purple-500" />}
                                </div>
                                <div className="flex items-center gap-1 mt-1 flex-wrap">
                                  <Badge variant="outline" className="text-[10px] px-1 py-0 capitalize">{item.rarity || 'mundane'}</Badge>
                                  {item.category && <Badge variant="secondary" className="text-[10px] px-1 py-0 capitalize">{item.category}</Badge>}
                                  {item.acBase && <Badge className="bg-blue-200 text-blue-800 text-[10px] px-1 py-0">AC {item.acBase}{item.acDexBonus ? '+DEX' : ''}</Badge>}
                                  {item.acBonus && <Badge className="bg-blue-200 text-blue-800 text-[10px] px-1 py-0">+{item.acBonus} AC</Badge>}
                                  {item.damageAmount && <Badge className="bg-red-200 text-red-800 text-[10px] px-1 py-0">{item.damageAmount} {item.damageType || ''}</Badge>}
                                  {item.attackBonus && <Badge className="bg-green-200 text-green-800 text-[10px] px-1 py-0">+{item.attackBonus} hit</Badge>}
                                  {item.requiresAttunement && <Badge className="bg-purple-200 text-purple-800 text-[10px] px-1 py-0">Attunement</Badge>}
                                </div>
                              </div>
                              <Button
                                size="sm"
                                className="bg-amber-600 hover:bg-amber-700 h-7 px-2 shrink-0"
                                onClick={(e) => { e.stopPropagation(); handleAddEquipmentItem(item); }}
                                data-testid={`button-add-equipment-${item.slug}`}
                              >
                                <Plus className="w-3 h-3" />
                              </Button>
                            </div>
                          </div>
                        </HoverCardTrigger>
                        <HoverCardContent className="w-96 max-h-[70vh] overflow-y-auto p-4 parchment-light rounded-lg z-[100]" side="top" align="center" sideOffset={8} avoidCollisions={true} collisionPadding={{ top: 20, bottom: 20, left: 20, right: 20 }}>
                          <div className="space-y-3">
                            <div>
                              <h4 className="font-display font-semibold text-lg flex items-center gap-2 text-amber-900">
                                {item.name}
                                {item.magical && <Sparkles className="w-4 h-4 text-purple-600" />}
                              </h4>
                              <div className="flex items-center gap-2 mt-1 flex-wrap">
                                <Badge variant="outline" className="capitalize border-amber-600 text-amber-800">{item.rarity || 'Mundane'}</Badge>
                                {item.category && <Badge variant="secondary" className="capitalize bg-amber-200 text-amber-900">{item.category}</Badge>}
                                {item.subtype && <span className="text-xs text-amber-700">({item.subtype})</span>}
                              </div>
                            </div>
                            
                            {/* Stats Grid */}
                            <div className="grid grid-cols-2 gap-2 text-sm">
                              {item.acBase && (
                                <div className="bg-amber-100/50 rounded p-2 border border-amber-300">
                                  <div className="text-xs text-amber-700 font-medium">Armor Class</div>
                                  <div className="font-bold text-amber-900">
                                    {item.acBase}{item.acDexBonus ? (item.maxDexBonus !== undefined ? ` + DEX (max ${item.maxDexBonus})` : ' + DEX') : ''}
                                  </div>
                                </div>
                              )}
                              {item.acBonus && (
                                <div className="bg-amber-100/50 rounded p-2 border border-amber-300">
                                  <div className="text-xs text-amber-700 font-medium">AC Bonus</div>
                                  <div className="font-bold text-amber-900">+{item.acBonus}</div>
                                </div>
                              )}
                              {item.damageAmount && (
                                <div className="bg-amber-100/50 rounded p-2 border border-amber-300">
                                  <div className="text-xs text-amber-700 font-medium">Damage</div>
                                  <div className="font-bold text-amber-900">
                                    {item.damageAmount} {item.damageType || ''}
                                    {item.versatileDamage && <span className="text-xs font-normal"> ({item.versatileDamage} versatile)</span>}
                                  </div>
                                </div>
                              )}
                              {item.attackBonus && (
                                <div className="bg-amber-100/50 rounded p-2 border border-amber-300">
                                  <div className="text-xs text-amber-700 font-medium">Attack Bonus</div>
                                  <div className="font-bold text-amber-900">+{item.attackBonus}</div>
                                </div>
                              )}
                              {item.damageBonus && !item.attackBonus && (
                                <div className="bg-amber-100/50 rounded p-2 border border-amber-300">
                                  <div className="text-xs text-amber-700 font-medium">Damage Bonus</div>
                                  <div className="font-bold text-amber-900">+{item.damageBonus}</div>
                                </div>
                              )}
                              {item.rangeNormal && (
                                <div className="bg-amber-100/50 rounded p-2 border border-amber-300">
                                  <div className="text-xs text-amber-700 font-medium">Range</div>
                                  <div className="font-bold text-amber-900">
                                    {item.rangeNormal}{item.rangeLong ? `/${item.rangeLong}` : ''} ft
                                  </div>
                                </div>
                              )}
                              {item.costValue && (
                                <div className="bg-amber-100/50 rounded p-2 border border-amber-300">
                                  <div className="text-xs text-amber-700 font-medium">Cost</div>
                                  <div className="font-bold text-amber-900">{item.costValue} {item.costUnit || 'gp'}</div>
                                </div>
                              )}
                              {item.weight && (
                                <div className="bg-amber-100/50 rounded p-2 border border-amber-300">
                                  <div className="text-xs text-amber-700 font-medium">Weight</div>
                                  <div className="font-bold text-amber-900">{item.weight} lb{item.weight !== 1 ? 's' : ''}</div>
                                </div>
                              )}
                            </div>
                            
                            {/* Properties */}
                            {item.properties?.length > 0 && (
                              <div>
                                <div className="text-xs text-amber-700 font-medium mb-1">Properties</div>
                                <div className="flex flex-wrap gap-1">
                                  {item.properties.map((prop: string) => (
                                    <Badge key={prop} variant="outline" className="text-xs capitalize border-amber-500 text-amber-800">
                                      {prop.replace(/([A-Z])/g, ' $1').trim()}
                                    </Badge>
                                  ))}
                                </div>
                              </div>
                            )}
                            
                            {/* Valid Slots */}
                            {item.validSlots?.length > 0 && (
                              <div>
                                <div className="text-xs text-amber-700 font-medium mb-1">Equip Slots</div>
                                <div className="flex flex-wrap gap-1">
                                  {item.validSlots.map((slot: string) => (
                                    <Badge key={slot} className="bg-amber-200 text-amber-800 text-xs capitalize border border-amber-400">
                                      {slot.replace(/([A-Z])/g, ' $1').replace('1', ' (L)').replace('2', ' (R)').trim()}
                                    </Badge>
                                  ))}
                                </div>
                              </div>
                            )}
                            
                            {/* Attunement & Requirements */}
                            {(item.requiresAttunement || item.strengthRequirement || item.stealthDisadvantage) && (
                              <div className="flex flex-wrap gap-2 text-xs">
                                {item.requiresAttunement && (
                                  <div className="flex items-center gap-1 text-purple-800 font-medium">
                                    <Sparkles className="w-3 h-3" />
                                    <span>Requires Attunement{item.attunementRestriction ? ` ${item.attunementRestriction}` : ''}</span>
                                  </div>
                                )}
                                {item.strengthRequirement && (
                                  <span className="text-amber-800 font-medium">Requires STR {item.strengthRequirement}</span>
                                )}
                                {item.stealthDisadvantage && (
                                  <span className="text-red-800 font-medium">Stealth Disadvantage</span>
                                )}
                              </div>
                            )}
                            
                            {/* Description */}
                            {item.description && (
                              <div>
                                <div className="text-xs text-amber-700 font-medium mb-1">Description</div>
                                <p className="text-sm text-amber-900 max-h-32 overflow-y-auto leading-relaxed">
                                  {item.description}
                                </p>
                              </div>
                            )}
                            
                            <Button
                              className="w-full bg-amber-600 hover:bg-amber-700"
                              onClick={() => handleAddEquipmentItem(item)}
                            >
                              <Plus className="w-4 h-4 mr-2" />
                              Add to Inventory
                            </Button>
                          </div>
                        </HoverCardContent>
                      </HoverCard>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
          
          <DialogFooter className="pt-3 border-t border-amber-400">
            <div className="text-sm text-amber-800 mr-auto font-medium">
              {equipmentData?.total || equipmentItems.length} items found
              {equipmentData?.hasMore && ' (showing first 100)'}
            </div>
            <Button variant="outline" className="border-amber-600 text-amber-800 hover:bg-amber-100" onClick={() => setShowEquipmentBrowser(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Level Up Modal */}
      <Dialog open={showLevelUpModal} onOpenChange={(open) => {
        if (!open) {
          setShowLevelUpModal(false);
          setLevelUpResult(null);
          setAsiChoices({});
          setSelectedSubclass(null);
        }
      }}>
        <DialogContent className="max-w-lg parchment-light">
          <DialogHeader>
            <DialogTitle className="font-display text-amber-900 flex items-center gap-2 text-xl">
              <Crown className="w-6 h-6 text-amber-600" />
              Level Up!
            </DialogTitle>
            <DialogDescription className="text-amber-800">
              {character?.name} is ready to advance to level {(character?.level || 0) + 1}!
            </DialogDescription>
          </DialogHeader>

          {levelUpResult ? (
            <div className="space-y-4">
              <div className="text-center space-y-4 py-4">
                <div className="text-6xl">🎉</div>
                <div className="text-2xl font-bold text-amber-900 font-display">
                  Level {levelUpResult.levelUp.newLevel}!
                </div>
                
                <div className="bg-amber-100 rounded-lg p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-red-700 flex items-center gap-2">
                      <Heart className="w-5 h-5" /> HP Increase
                    </span>
                    <span className="text-green-700 text-lg font-bold">
                      +{levelUpResult.levelUp.hpGain.total}
                    </span>
                  </div>
                  <div className="text-sm text-amber-700">
                    Rolled 2d{levelUpResult.levelUp.hpGain.hitDie}: {levelUpResult.levelUp.hpGain.roll1} and {levelUpResult.levelUp.hpGain.roll2} 
                    (kept {levelUpResult.levelUp.hpGain.dieResult}) + {levelUpResult.levelUp.hpGain.conMod} CON
                  </div>
                  <div className="text-amber-800">
                    Max HP: {levelUpResult.levelUp.oldMaxHp} → {levelUpResult.levelUp.newMaxHp}
                  </div>
                </div>
                
                {levelUpResult.levelUp.subclassChosen && (
                  <div className="bg-purple-100 rounded-lg p-4 text-center border-2 border-purple-300">
                    <div className="text-purple-900 font-semibold flex items-center justify-center gap-2">
                      <Star className="w-5 h-5 text-purple-600" /> Path Chosen
                    </div>
                    <div className="text-lg font-bold text-purple-800 mt-1">
                      {levelUpResult.levelUp.subclassChosen}
                    </div>
                  </div>
                )}
                
                {levelUpResult.levelUp.newFeatures && levelUpResult.levelUp.newFeatures.length > 0 && (
                  <div className="bg-amber-100 rounded-lg p-4 text-left space-y-2">
                    <div className="text-amber-900 font-semibold flex items-center gap-2">
                      <BookOpen className="w-5 h-5" /> New Features
                    </div>
                    {levelUpResult.levelUp.newFeatures.map((feature: any, idx: number) => (
                      <div key={idx} className="border-l-2 border-amber-600 pl-3">
                        <div className="text-amber-900 font-medium">{feature.name}</div>
                        <div className="text-sm text-amber-700">{feature.description}</div>
                      </div>
                    ))}
                  </div>
                )}
                
                {levelUpResult.levelUp.asiApplied && (
                  <div className="bg-amber-100 rounded-lg p-4 text-left">
                    <div className="text-amber-900 font-semibold mb-2">Ability Score Increase</div>
                    <div className="flex gap-2 flex-wrap">
                      {Object.entries(levelUpResult.levelUp.asiApplied.abilities || {}).map(([ability, increase]) => (
                        increase ? (
                          <Badge key={ability} className="bg-green-600 text-white">
                            {ability.toUpperCase()} +{increase as number}
                          </Badge>
                        ) : null
                      ))}
                    </div>
                  </div>
                )}
                
                {levelUpResult.levelUp.newSpellSlots && Object.keys(levelUpResult.levelUp.newSpellSlots).length > 0 && (
                  <div className="bg-amber-100 rounded-lg p-4 text-left">
                    <div className="text-amber-900 font-semibold mb-2 flex items-center gap-2">
                      <Wand2 className="w-5 h-5" /> Spell Slots Updated
                    </div>
                    <div className="flex gap-2 flex-wrap">
                      {Object.entries(levelUpResult.levelUp.newSpellSlots).map(([level, slots]) => (
                        <Badge key={level} variant="outline" className="border-purple-600 text-purple-800">
                          Level {level}: {slots as number} slots
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              
              <Button 
                onClick={() => {
                  queryClient.invalidateQueries({ queryKey: ['character', id] });
                  setShowLevelUpModal(false);
                  setLevelUpResult(null);
                  setAsiChoices({});
                  setSelectedSubclass(null);
                }}
                className="w-full bg-amber-600 hover:bg-amber-700"
                data-testid="button-level-up-complete"
              >
                Continue
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              {(() => {
                const newLevel = (character?.level || 0) + 1;
                const ASI_LEVELS = [4, 8, 12, 16, 19];
                const FIGHTER_EXTRA_ASI = [6, 14];
                const ROGUE_EXTRA_ASI = [10];
                const classLower = character?.class?.toLowerCase() || '';
                const hasASI = ASI_LEVELS.includes(newLevel) || 
                  (classLower === 'fighter' && FIGHTER_EXTRA_ASI.includes(newLevel)) ||
                  (classLower === 'rogue' && ROGUE_EXTRA_ASI.includes(newLevel));
                const totalASI = Object.values(asiChoices).reduce((sum, val) => sum + val, 0);
                
                const handleASIChange = (ability: string, delta: number) => {
                  const current = asiChoices[ability] || 0;
                  const newVal = Math.max(0, Math.min(2, current + delta));
                  const currentTotal = Object.values(asiChoices).reduce((sum, val) => sum + val, 0);
                  const otherTotal = currentTotal - current;
                  
                  if (otherTotal + newVal <= 2) {
                    setAsiChoices({ ...asiChoices, [ability]: newVal });
                  }
                };
                
                const getAbilityValue = (ability: string): number => {
                  if (!character) return 10;
                  switch (ability) {
                    case 'str': return character.str;
                    case 'dex': return character.dex;
                    case 'con': return character.con;
                    case 'int': return character.int;
                    case 'wis': return character.wis;
                    case 'cha': return character.cha;
                    default: return 10;
                  }
                };
                
                const requiresSubclass = character ? needsSubclassChoice(character.class, newLevel, character.subclass) : false;
                const subclassOptions = character ? getSubclassOptions(character.class) : [];
                const subclassSelectionLevel = character ? getSubclassSelectionLevel(character.class) : null;
                
                const handleLevelUp = async () => {
                  if (hasASI && totalASI !== 2) {
                    toast({
                      title: "Incomplete ASI",
                      description: "You must distribute all 2 ability score points.",
                      variant: "destructive",
                    });
                    return;
                  }
                  
                  if (requiresSubclass && !selectedSubclass) {
                    toast({
                      title: "Choose Your Path",
                      description: "You must select a subclass to continue.",
                      variant: "destructive",
                    });
                    return;
                  }
                  
                  setIsLeveling(true);
                  try {
                    const res = await fetch(`/api/characters/${id}/level-up`, {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ 
                        asiChoices: hasASI ? { abilities: asiChoices } : undefined,
                        subclassChoice: requiresSubclass ? selectedSubclass : undefined
                      }),
                    });
                    
                    if (!res.ok) {
                      const err = await res.json();
                      throw new Error(err.error || "Failed to level up");
                    }
                    
                    const result = await res.json();
                    setLevelUpResult(result);
                    toast({
                      title: "Level Up Complete!",
                      description: `${character?.name} is now level ${result.levelUp.newLevel}!`,
                    });
                  } catch (error: any) {
                    toast({
                      title: "Level Up Failed",
                      description: error.message,
                      variant: "destructive",
                    });
                  }
                  setIsLeveling(false);
                };

                return (
                  <>
                    <div className="bg-amber-100 rounded-lg p-4 space-y-3">
                      <div className="flex justify-between items-center">
                        <span className="text-amber-800">Current Level</span>
                        <span className="text-amber-900 font-bold text-lg">{character?.level}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-amber-800">New Level</span>
                        <span className="text-green-700 font-bold text-lg">{newLevel}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-amber-800">Hit Die</span>
                        <span className="text-amber-900">
                          2d{hitDie} (take highest) + CON modifier
                        </span>
                      </div>
                    </div>
                    
                    {requiresSubclass && subclassOptions.length > 0 && (
                      <div className="bg-purple-100 rounded-lg p-4 space-y-3 border-2 border-purple-300">
                        <div className="flex items-center gap-2">
                          <Star className="w-5 h-5 text-purple-600" />
                          <div className="text-purple-900 font-semibold">Choose Your Path</div>
                        </div>
                        <p className="text-sm text-purple-700">
                          At level {subclassSelectionLevel}, you must choose a specialization for your {character?.class}.
                        </p>
                        
                        <div className="space-y-2">
                          {subclassOptions.map((subclass) => {
                            const isSelected = selectedSubclass === subclass.id;
                            const subclassFeatures = subclass.features.filter(f => f.level === newLevel);
                            
                            return (
                              <div 
                                key={subclass.id}
                                className={`p-3 rounded-lg border-2 cursor-pointer transition-all ${
                                  isSelected 
                                    ? 'border-purple-600 bg-purple-50 shadow-md' 
                                    : 'border-purple-200 bg-white hover:border-purple-400'
                                }`}
                                onClick={() => setSelectedSubclass(subclass.id)}
                                data-testid={`subclass-option-${subclass.id}`}
                              >
                                <div className="flex items-center gap-2">
                                  <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                                    isSelected ? 'border-purple-600 bg-purple-600' : 'border-purple-300'
                                  }`}>
                                    {isSelected && <Check className="w-3 h-3 text-white" />}
                                  </div>
                                  <span className={`font-semibold ${isSelected ? 'text-purple-900' : 'text-purple-800'}`}>
                                    {subclass.name}
                                  </span>
                                </div>
                                <p className="text-sm text-purple-700 mt-1 ml-6">{subclass.description}</p>
                                
                                {subclassFeatures.length > 0 && (
                                  <div className="mt-2 ml-6 space-y-1">
                                    <div className="text-xs font-medium text-purple-600">Features at this level:</div>
                                    {subclassFeatures.map((feature, idx) => (
                                      <div key={idx} className="text-xs text-purple-700 pl-2 border-l-2 border-purple-300">
                                        <span className="font-medium">{feature.name}:</span> {feature.description.substring(0, 100)}...
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    
                    {hasASI && (
                      <div className="bg-amber-100 rounded-lg p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="text-amber-900 font-semibold">Ability Score Improvement</div>
                          <Badge className={totalASI === 2 ? "bg-green-600" : "bg-yellow-600"}>
                            {totalASI}/2 points
                          </Badge>
                        </div>
                        <p className="text-sm text-amber-700">
                          Distribute 2 points among your abilities (max 20 per ability).
                        </p>
                        
                        <div className="grid grid-cols-2 gap-2">
                          {['str', 'dex', 'con', 'int', 'wis', 'cha'].map(ability => {
                            const current = getAbilityValue(ability);
                            const bonus = asiChoices[ability] || 0;
                            const canIncrease = current + bonus < 20 && totalASI < 2;
                            
                            return (
                              <div key={ability} className="flex items-center justify-between bg-amber-50 rounded p-2 border border-amber-200">
                                <div>
                                  <span className="text-amber-900 font-medium uppercase">{ability}</span>
                                  <span className="text-amber-700 ml-2">{current}</span>
                                  {bonus > 0 && <span className="text-green-600 ml-1">+{bonus}</span>}
                                </div>
                                <div className="flex gap-1">
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-6 w-6 p-0"
                                    onClick={() => handleASIChange(ability, -1)}
                                    disabled={bonus <= 0}
                                  >
                                    <Minus className="w-3 h-3" />
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-6 w-6 p-0"
                                    onClick={() => handleASIChange(ability, 1)}
                                    disabled={!canIncrease}
                                  >
                                    <Plus className="w-3 h-3" />
                                  </Button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <DialogFooter className="gap-2">
                      <Button variant="outline" onClick={() => setShowLevelUpModal(false)} className="border-amber-600">
                        Cancel
                      </Button>
                      <Button 
                        onClick={handleLevelUp}
                        disabled={isLeveling || (hasASI && totalASI !== 2) || (requiresSubclass && !selectedSubclass)}
                        className="bg-green-600 hover:bg-green-700"
                        data-testid="button-confirm-level-up"
                      >
                        {isLeveling ? (
                          <>
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            Leveling Up...
                          </>
                        ) : (
                          <>
                            <Crown className="w-4 h-4 mr-2" />
                            Level Up!
                          </>
                        )}
                      </Button>
                    </DialogFooter>
                  </>
                );
              })()}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
