import {innSpellEffect} from "@shared/rulesEngine/innSpellEffects";
import {lifeSpellSource,withLifeSpells} from "@shared/rulesEngine/lifeSpells";
import {innGroundAim} from "@shared/rulesEngine/casting";
import { useState } from 'react';
import { 
  Wand2, 
  Sparkles, 
  Heart, 
  Target,
  X,
  Flame,
  Zap,
  Skull,
  Wind,
  Droplet,
  Shield,
  Eye,
  Brain,
  CircleDot,
  ChevronRight,
  Lock,
  AlertCircle,
  Swords,
  Footprints,
  ShieldOff,
  HelpCircle,
  Clock,
  Hand,
  GripHorizontal,
  EyeOff
} from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { Character } from '@shared/schema';
import { SPELL_EFFECTS, getSpellEffect, getSpellSlots } from '@shared/spellcasting';
import { 
  getAbilitiesForCharacter, 
  getCombatActions,
  type ClassAbilityEntry,
  type ActionType
} from '@shared/data/classAbilityRegistry';

interface PreparedSpell {
  name: string;
  level: number;
  school?: string;
  concentration?: boolean;
  ritual?: boolean;
  description?: string;
}

interface ClassAbility {
  name: string;
  description: string;
  usesMax: number;
  usesRemaining: number;
  rechargeOn: 'short' | 'long' | 'none';
  actionType: 'action' | 'bonus' | 'reaction' | 'free';
  registryId?: string;
  category?: string;
}

interface ConsumableItem {
  name: string;
  quantity: number;
  effect: string;
  itemType: 'potion' | 'scroll' | 'poison' | 'food' | 'other';
}

interface SpellPanelProps {
  innAreas?:boolean;
  isOpen: boolean;
  onClose: () => void;
  character: Character;
  onCastSpell: (spellName: string, level: number) => void;
  selectedTargetId?: string | null;
  concentrationSpell?: { name: string; duration: number } | null;
}

interface AbilityPanelProps {
  isOpen: boolean;
  onClose: () => void;
  character: Character;
  onUseAbility: (abilityName: string) => void;
}

interface ItemPanelProps {
  isOpen: boolean;
  onClose: () => void;
  character: Character;
  onUseItem: (itemName: string) => void;
}

const SCHOOL_ICONS: Record<string, React.ElementType> = {
  evocation: Flame,
  necromancy: Skull,
  abjuration: Shield,
  conjuration: CircleDot,
  divination: Eye,
  enchantment: Brain,
  illusion: Wind,
  transmutation: Sparkles,
};

const SCHOOL_COLORS: Record<string, string> = {
  evocation: 'text-orange-400 bg-orange-900/30',
  necromancy: 'text-green-400 bg-green-900/30',
  abjuration: 'text-blue-400 bg-blue-900/30',
  conjuration: 'text-yellow-400 bg-yellow-900/30',
  divination: 'text-cyan-400 bg-cyan-900/30',
  enchantment: 'text-pink-400 bg-pink-900/30',
  illusion: 'text-purple-400 bg-purple-900/30',
  transmutation: 'text-amber-400 bg-amber-900/30',
};

function getSpellSchool(spellName: string,innAreas=false): string {
  const slug = spellName.toLowerCase().replace(/\s+/g, '-');
  const effect = (innAreas?innSpellEffect(spellName):undefined)??SPELL_EFFECTS[slug];
  return effect?.school || 'evocation';
}

function getSpellDetails(spellName: string,innAreas=false) {
  return (innAreas?innSpellEffect(spellName):undefined)??getSpellEffect(spellName);
}

function requiresTarget(spellName: string,innAreas=false): boolean {
  if(innAreas&&innGroundAim(spellName))return false;
  const details = getSpellDetails(spellName,innAreas);
  if (!details) return true;
  if (["disintegrate","wall of force","conjure animals","entangle","web","hunger of hadar","spike growth","call lightning","spirit guardians","dispel magic","moonbeam","cloud of daggers","create bonfire","flaming sphere"].includes(spellName.toLowerCase().replace(/[-_]/g," "))) return false;
  if (details.type === "healing" || details.type === "buff") return false;
  return details.targetType === 'creature' || details.targetType === 'area';
}

export function SpellPanel({
  innAreas,
  isOpen, 
  onClose, 
  character, 
  onCastSpell,
  selectedTargetId,
  concentrationSpell
}: SpellPanelProps) {
  const [chosenTier, setChosenTier] = useState(0);
  const [expandedLevel, setExpandedLevel] = useState<number | null>(0);
  
  if (!isOpen) return null;
  
  const spellsData = character.spells as { 
    cantripsKnown?: Array<string | { id: string; name: string; level: number; school?: string; concentration?: boolean }>;
    known?: Array<string | { id: string; name: string; level: number; school?: string; concentration?: boolean }>;
    prepared?: string[];
    slotsMax?: Record<string, number>;
    slotsUsed?: Record<string, number>;
  } | null;
  
  const extractSpellName = (spell: string | { name: string }): string => {
    return typeof spell === 'string' ? spell : spell.name;
  };
  
  const extractSpellInfo = (spell: string | { name: string; level?: number; school?: string; concentration?: boolean }) => {
    if (typeof spell === 'string') {
      return { name: spell, level: 0, school: undefined, concentration: undefined };
    }
    return spell;
  };
  
  const cantrips = (spellsData?.cantripsKnown || []).map(s => extractSpellName(s));
  const selectedSpells = spellsData?.prepared?.length ? spellsData.prepared.map(extractSpellName) : (spellsData?.known || []).map(s => extractSpellName(s));
  
  const preparedSpells = innAreas ? withLifeSpells(character,selectedSpells,"2014") : selectedSpells;
  // Fallback: Calculate spell slots from class/level if character.spells.slotsMax is empty
  const calculatedSlots = getSpellSlots(character.class?.toLowerCase() || '', character.level || 1);
  const calculatedSlotsMax: Record<string, number> = {};
  for (const [level, count] of Object.entries(calculatedSlots)) {
    calculatedSlotsMax[level.toString()] = count;
  }
  
  const slotsMax = (spellsData?.slotsMax && Object.keys(spellsData.slotsMax).length > 0) 
    ? spellsData.slotsMax 
    : calculatedSlotsMax;
  const slotsUsed = spellsData?.slotsUsed || {};
  
  const spellsByLevel: Record<number, PreparedSpell[]> = { 0: [] };
  
  cantrips.forEach(name => {
    const details = getSpellDetails(name,innAreas);
    spellsByLevel[0].push({
      name,
      level: 0,
      school: details?.school,
      concentration: details?.concentration,
    });
  });
  
  preparedSpells.forEach(name => {
    const details = getSpellDetails(name,innAreas);
    const level = details?.level ?? 1;
    if (!spellsByLevel[level]) spellsByLevel[level] = [];
    spellsByLevel[level].push({
      name,
      level,
      school: details?.school,
      concentration: details?.concentration,
    });
  });
  
  const getSlotInfo = (level: number) => {
    const slotKey = level.toString();
    return { max: slotsMax[slotKey] || 0, used: slotsUsed[slotKey] || 0 };
  };
  
  const availableTiers = Object.keys(slotsMax).map(Number).filter(l=>getSlotInfo(l).used < getSlotInfo(l).max).sort((a,b)=>a-b);
  const tierFor = (level:number) => level === 0 ? 0 :
    (chosenTier >= level && availableTiers.includes(chosenTier) ? chosenTier : availableTiers.find(l=>l>=level));
  const handleCastSpell = (spell: PreparedSpell) => {
    const tier = tierFor(spell.level);
    if (tier === undefined) return;
    if (spell.level > 0) {
      const { max, used } = getSlotInfo(tier);
      if (used >= max) return;
    }
    
    if (requiresTarget(spell.name,innAreas) && !selectedTargetId && spell.level > 0) {
      return;
    }
    
    onCastSpell(spell.name, tier);
    onClose();
  };
  
  const formatSpellName = (name: string) => {
    return name.split('-').map(word => 
      word.charAt(0).toUpperCase() + word.slice(1)
    ).join(' ');
  };
  
  const levelLabels: Record<number, string> = {
    0: 'Cantrips',
    1: '1st Level',
    2: '2nd Level', 
    3: '3rd Level',
    4: '4th Level',
    5: '5th Level',
    6: '6th Level',
    7: '7th Level',
    8: '8th Level',
    9: '9th Level',
  };

  return (
    <div 
      className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-[400px] max-h-[400px] bg-stone-900/95 border-2 border-amber-700/60 rounded-lg shadow-2xl overflow-hidden z-50"
      data-testid="spell-panel"
    >
      <div className="flex items-center justify-between px-4 py-2 bg-gradient-to-r from-purple-900/60 to-stone-900/60 border-b border-amber-700/40">
        <div className="flex items-center gap-2">
          <Wand2 className="w-5 h-5 text-purple-400" />
          <span className="text-amber-200 font-serif font-bold">Cast Spell</span>
        </div>
        <button 
          onClick={onClose}
          className="text-stone-400 hover:text-amber-200 transition-colors"
          data-testid="close-spell-panel"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
      
      {availableTiers.length > 0 && <label className="flex justify-between px-3 py-2 text-amber-100 text-sm">
        Cast using
        <select className="bg-stone-900 border border-amber-800 rounded" value={availableTiers.includes(chosenTier)?chosenTier:0}
          onChange={e=>setChosenTier(Number(e.target.value))}>
          <option value={0}>Lowest available slot</option>
          {availableTiers.map(l=><option key={l} value={l}>Level {l} ({slotsMax[l]-(slotsUsed[l]||0)} left)</option>)}
        </select>
      </label>}
      {concentrationSpell && (
        <div className="px-4 py-2 bg-purple-900/40 border-b border-purple-700/40 flex items-center gap-2">
          <CircleDot className="w-4 h-4 text-purple-400 animate-pulse" />
          <span className="text-purple-300 text-sm">Concentrating: {formatSpellName(concentrationSpell.name)}</span>
        </div>
      )}
      
      {!selectedTargetId && (
        <div className="px-4 py-2 bg-amber-900/40 border-b border-amber-700/40 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-amber-400" />
          <span className="text-amber-300 text-xs">Healing defaults to you. Select an enemy for attacks or choose a hex for persistent spells.</span>
        </div>
      )}
      
      <ScrollArea className="max-h-[320px]">
        <div className="p-2">
          {Object.entries(spellsByLevel)
            .filter(([, spells]) => spells.length > 0)
            .sort(([a], [b]) => parseInt(a) - parseInt(b))
            .map(([levelStr, levelSpells]) => {
              const level = parseInt(levelStr);
              const isExpanded = expandedLevel === level;
              const { max, used } = level > 0 ? getSlotInfo(level) : { max: 0, used: 0 };
              const slotsRemaining = max - used;
              
              return (
                <div key={level} className="mb-1">
                  <button
                    className={`w-full flex items-center justify-between px-3 py-2 rounded transition-colors ${
                      isExpanded ? 'bg-amber-900/40' : 'hover:bg-stone-800/60'
                    }`}
                    onClick={() => setExpandedLevel(isExpanded ? null : level)}
                    data-testid={`spell-level-${level}`}
                  >
                    <div className="flex items-center gap-2">
                      <ChevronRight className={`w-4 h-4 text-amber-400 transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
                      <span className="text-amber-200 font-serif">{levelLabels[level]}</span>
                      <span className="text-stone-500 text-sm">({levelSpells.length})</span>
                    </div>
                    {level > 0 && (
                      <div className="flex items-center gap-1">
                        {Array.from({ length: max }).map((_, i) => (
                          <div 
                            key={i}
                            className={`w-2 h-2 rounded-full ${
                              i < slotsRemaining ? 'bg-purple-400' : 'bg-stone-600'
                            }`}
                          />
                        ))}
                        <span className="text-stone-400 text-xs ml-1">{slotsRemaining}/{max}</span>
                      </div>
                    )}
                  </button>
                  
                  {isExpanded && (
                    <div className="pl-6 pr-2 pb-2 space-y-1">
                      {levelSpells.map((spell) => {
                        const school = spell.school || getSpellSchool(spell.name,innAreas);
                        const SchoolIcon = SCHOOL_ICONS[school] || Wand2;
                        const colorClass = SCHOOL_COLORS[school] || 'text-purple-400 bg-purple-900/30';
                        const needsTarget = requiresTarget(spell.name,innAreas);
                        const canCast = tierFor(level) !== undefined;
                        const hasValidTarget = !needsTarget || selectedTargetId;
                        const isReaction=/^(shield|counterspell|hellish rebuke)$/i.test(spell.name.trim().replace(/[-_]/g," "));
                        const isDisabled = isReaction || !canCast || (level > 0 && needsTarget && !hasValidTarget);
                        
                        return (
                          <button
                            key={spell.name}
                            className={`w-full flex items-center gap-2 px-3 py-2 rounded transition-colors ${
                              isDisabled 
                                ? 'opacity-40 cursor-not-allowed' 
                                : 'hover:bg-purple-900/40 cursor-pointer'
                            }`}
                            onClick={() => !isDisabled && handleCastSpell(spell)}
                            disabled={isDisabled}
                            data-testid={`spell-${spell.name}`}
                          >
                            <div className={`p-1 rounded ${colorClass}`}>
                              <SchoolIcon className="w-4 h-4" />
                            </div>
                            <span className="text-amber-100 font-serif text-sm flex-1 text-left">
                              {formatSpellName(spell.name)}{isReaction?" · Reaction":""}
                              {innAreas&&lifeSpellSource(character,spell.name,"2014")?" · Life Domain":""}
                            </span>
                            {spell.concentration && (
                              <span title="Concentration"><CircleDot className="w-3 h-3 text-purple-400" /></span>
                            )}
                            {!isReaction && needsTarget && !selectedTargetId && level > 0 && (
                              <span title="Requires target"><Target className="w-3 h-3 text-amber-400" /></span>
                            )}
                            {!canCast && <span title="No slots"><Lock className="w-3 h-3 text-red-400" /></span>}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
            
          {Object.values(spellsByLevel).every(s => s.length === 0) && (
            <div className="text-center py-8 text-stone-500 font-serif">
              No spells prepared
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

const ABILITY_ICONS: Record<string, React.ElementType> = {
  'second-wind': Heart,
  'action-surge': Zap,
  'rage': Flame,
  'reckless-attack': Swords,
  'sneak-attack': Target,
  'cunning-action': Footprints,
  'hide': EyeOff,
  'divine-smite': Sparkles,
  'lay-on-hands': Heart,
  'channel-divinity-turn-undead': Shield,
  'wild-shape': CircleDot,
  'bardic-inspiration': Sparkles,
  'flurry-of-blows': Swords,
  'patient-defense': Shield,
  'step-of-the-wind': Wind,
  'stunning-strike': Zap,
  'attack': Swords,
  'dash': Footprints,
  'disengage': ShieldOff,
  'dodge': Shield,
  'hide-action': EyeOff,
  'help': HelpCircle,
  'ready': Clock,
  'use-object': Hand,
  'shove': GripHorizontal,
  'grapple': GripHorizontal,
};

const ACTION_TYPE_COLORS: Record<ActionType, { bg: string; text: string }> = {
  action: { bg: 'bg-red-900/40', text: 'text-red-300' },
  bonus_action: { bg: 'bg-green-900/40', text: 'text-green-300' },
  reaction: { bg: 'bg-blue-900/40', text: 'text-blue-300' },
  free: { bg: 'bg-purple-900/40', text: 'text-purple-300' },
  special: { bg: 'bg-amber-900/40', text: 'text-amber-300' },
};

function getDisplayActionType(actionType: ActionType): string {
  switch (actionType) {
    case 'action': return 'Action';
    case 'bonus_action': return 'Bonus';
    case 'reaction': return 'Reaction';
    case 'free': return 'Free';
    case 'special': return 'Special';
  }
}

function convertRegistryAbilityToLocal(ability: ClassAbilityEntry): ClassAbility {
  const restMap: Record<string, 'short' | 'long' | 'none'> = {
    short: 'short',
    long: 'long',
    unlimited: 'none',
  };
  
  const actionMap: Record<ActionType, 'action' | 'bonus' | 'reaction' | 'free'> = {
    action: 'action',
    bonus_action: 'bonus',
    reaction: 'reaction',
    free: 'free',
    special: 'free',
  };

  return {
    name: ability.name,
    description: ability.description,
    usesMax: ability.restType === 'unlimited' ? -1 : 1,
    usesRemaining: ability.restType === 'unlimited' ? -1 : 1,
    rechargeOn: restMap[ability.restType] || 'none',
    actionType: actionMap[ability.actionType] || 'action',
    registryId: ability.id,
    category: ability.category,
  };
}


export function AbilityPanel({ 
  isOpen, 
  onClose, 
  character, 
  onUseAbility 
}: AbilityPanelProps) {
  const [activeCategory, setActiveCategory] = useState<'class' | 'combat'>('class');
  
  if (!isOpen) return null;
  
  const classKey = character.class.toLowerCase().split(' ')[0];
  
  const classResources = ((character as any).classResources || {}) as Record<string, { current: number; max: number }>;
  
  const registryClassAbilities = getAbilitiesForCharacter(classKey, character.level)
    .filter(a => a.class.toLowerCase() !== 'all')
    .map(convertRegistryAbilityToLocal);
  
  const combatActions = getCombatActions()
    .filter(a => !['attack'].includes(a.id))
    .map(convertRegistryAbilityToLocal);
  
  const resourceTracking = classResources;

  const getAbilityUses = (abilityName: string): { current: number; max: number } => {
    const key = abilityName.toLowerCase().replace(/\s+/g, '_');
    if (resourceTracking[key]) {
      return resourceTracking[key];
    }
    const ability = registryClassAbilities.find(a => a.name === abilityName);
    if (ability && ability.usesMax > 0) {
      return { current: ability.usesRemaining, max: ability.usesMax };
    }
    return { current: -1, max: -1 };
  };
  
  const handleUseAbility = (abilityName: string) => {
    const uses = getAbilityUses(abilityName);
    if (uses.max > 0 && uses.current <= 0) return;
    
    onUseAbility(abilityName);
    onClose();
  };
  
  const displayedAbilities = activeCategory === 'class' ? registryClassAbilities : combatActions;

  return (
    <div 
      className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-[380px] max-h-[450px] bg-stone-900/95 border-2 border-amber-700/60 rounded-lg shadow-2xl overflow-hidden z-50"
      data-testid="ability-panel"
    >
      <div className="flex items-center justify-between px-4 py-2 bg-gradient-to-r from-amber-900/60 to-stone-900/60 border-b border-amber-700/40">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-amber-400" />
          <span className="text-amber-200 font-serif font-bold">Use Ability</span>
        </div>
        <button 
          onClick={onClose}
          className="text-stone-400 hover:text-amber-200 transition-colors"
          data-testid="close-ability-panel"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
      
      <div className="flex border-b border-amber-700/40">
        <button
          className={`flex-1 px-4 py-2 text-sm font-serif transition-colors ${
            activeCategory === 'class' 
              ? 'bg-amber-900/40 text-amber-200 border-b-2 border-amber-400' 
              : 'text-stone-400 hover:text-amber-200 hover:bg-stone-800/40'
          }`}
          onClick={() => setActiveCategory('class')}
          data-testid="tab-class-abilities"
        >
          {character.class} Features
        </button>
        <button
          className={`flex-1 px-4 py-2 text-sm font-serif transition-colors ${
            activeCategory === 'combat' 
              ? 'bg-amber-900/40 text-amber-200 border-b-2 border-amber-400' 
              : 'text-stone-400 hover:text-amber-200 hover:bg-stone-800/40'
          }`}
          onClick={() => setActiveCategory('combat')}
          data-testid="tab-combat-actions"
        >
          Combat Actions
        </button>
      </div>
      
      <ScrollArea className="max-h-[360px]">
        <div className="p-2 space-y-1">
          {displayedAbilities.map((ability) => {
            const uses = getAbilityUses(ability.name);
            const isLimited = uses.max > 0;
            const isAvailable = !isLimited || uses.current > 0;
            const Icon = ABILITY_ICONS[ability.registryId || ''] || Zap;
            const actionTypeKey = ability.actionType === 'bonus' ? 'bonus_action' : 
                                  ability.actionType === 'reaction' ? 'reaction' :
                                  ability.actionType === 'free' ? 'free' :
                                  ability.actionType === 'action' ? 'action' : 'special';
            const typeColors = ACTION_TYPE_COLORS[actionTypeKey as ActionType] || ACTION_TYPE_COLORS.action;
            
            return (
              <button
                key={ability.name}
                className={`w-full flex items-start gap-3 px-3 py-2 rounded transition-colors text-left ${
                  !isAvailable 
                    ? 'opacity-40 cursor-not-allowed' 
                    : 'hover:bg-amber-900/40 cursor-pointer'
                }`}
                onClick={() => isAvailable && handleUseAbility(ability.name)}
                disabled={!isAvailable}
                data-testid={`ability-${ability.name.toLowerCase().replace(/\s+/g, '-')}`}
              >
                <div className="p-1.5 rounded bg-amber-900/40 shrink-0">
                  <Icon className="w-4 h-4 text-amber-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-amber-100 font-serif text-sm font-medium">
                      {ability.name}
                    </span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded ${typeColors.bg} ${typeColors.text}`}>
                      {getDisplayActionType(actionTypeKey as ActionType)}
                    </span>
                    {ability.category && (
                      <span className="text-[9px] px-1 py-0.5 rounded bg-stone-800/60 text-stone-400">
                        {ability.category}
                      </span>
                    )}
                  </div>
                  <p className="text-stone-400 text-xs mt-0.5 line-clamp-2">
                    {ability.description}
                  </p>
                </div>
                {isLimited && (
                  <div className="flex items-center gap-1 shrink-0">
                    {Array.from({ length: Math.min(uses.max, 6) }).map((_, i) => (
                      <div 
                        key={i}
                        className={`w-2 h-2 rounded-full ${
                          i < uses.current ? 'bg-amber-400' : 'bg-stone-600'
                        }`}
                      />
                    ))}
                    {uses.max > 6 && (
                      <span className="text-stone-400 text-xs ml-1">{uses.current}/{uses.max}</span>
                    )}
                  </div>
                )}
              </button>
            );
          })}
          
          {displayedAbilities.length === 0 && (
            <div className="text-center py-8 text-stone-500 font-serif">
              {activeCategory === 'class' 
                ? `No class abilities available for ${character.class}` 
                : 'No combat actions available'}
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

const ITEM_TYPE_ICONS: Record<string, React.ElementType> = {
  potion: Droplet,
  scroll: Wand2,
  poison: Skull,
  food: Heart,
  other: CircleDot,
};

const ITEM_TYPE_COLORS: Record<string, string> = {
  potion: 'text-red-400 bg-red-900/30',
  scroll: 'text-blue-400 bg-blue-900/30',
  poison: 'text-green-400 bg-green-900/30',
  food: 'text-amber-400 bg-amber-900/30',
  other: 'text-stone-400 bg-stone-900/30',
};

function categorizeItem(name: string): { type: ConsumableItem['itemType']; effect: string } {
  const lowerName = name.toLowerCase();
  
  if (lowerName.includes('potion') || lowerName.includes('elixir')) {
    if (lowerName.includes('healing')) {
      if (lowerName.includes('greater')) return { type: 'potion', effect: 'Heal 4d4+4 HP' };
      if (lowerName.includes('superior')) return { type: 'potion', effect: 'Heal 8d4+8 HP' };
      if (lowerName.includes('supreme')) return { type: 'potion', effect: 'Heal 10d4+20 HP' };
      return { type: 'potion', effect: 'Heal 2d4+2 HP' };
    }
    if (lowerName.includes('invisibility')) return { type: 'potion', effect: 'Become invisible for 1 hour' };
    if (lowerName.includes('speed')) return { type: 'potion', effect: 'Haste effect for 1 minute' };
    if (lowerName.includes('resistance')) return { type: 'potion', effect: 'Resistance to damage type' };
    return { type: 'potion', effect: 'Magical effect' };
  }
  
  if (lowerName.includes('scroll')) {
    return { type: 'scroll', effect: 'Cast spell from scroll' };
  }
  
  if (lowerName.includes('poison') || lowerName.includes('venom')) {
    return { type: 'poison', effect: 'Apply to weapon (1 minute)' };
  }
  
  if (lowerName.includes('ration') || lowerName.includes('food') || lowerName.includes('berry')) {
    return { type: 'food', effect: 'Restore sustenance' };
  }
  
  if (lowerName.includes('antidote')) {
    return { type: 'potion', effect: 'Cure poison condition' };
  }
  
  return { type: 'other', effect: 'Use item' };
}

export function ItemPanel({ 
  isOpen, 
  onClose, 
  character, 
  onUseItem 
}: ItemPanelProps) {
  if (!isOpen) return null;
  
  const inventory = (character.inventory || []) as Array<{
    id?: string;
    name: string;
    quantity?: number;
    type?: string;
    equipped?: boolean;
    isConsumable?: boolean;
  }>;
  
  const consumables: ConsumableItem[] = inventory
    .filter(item => {
      if (item.isConsumable) return true;
      const lowerName = item.name.toLowerCase();
      return (
        lowerName.includes('potion') ||
        lowerName.includes('scroll') ||
        lowerName.includes('poison') ||
        lowerName.includes('antidote') ||
        lowerName.includes('elixir') ||
        lowerName.includes('oil') ||
        lowerName.includes('ration') ||
        lowerName.includes('berry') ||
        lowerName.includes('goodberry') ||
        item.type === 'potion' ||
        item.type === 'scroll' ||
        item.type === 'consumable'
      );
    })
    .map(item => {
      const { type, effect } = categorizeItem(item.name);
      return {
        name: item.name,
        quantity: item.quantity || 1,
        effect,
        itemType: type,
      };
    });
  
  const handleUseItem = (itemName: string) => {
    onUseItem(itemName);
    onClose();
  };

  return (
    <div 
      className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-[320px] max-h-[400px] bg-stone-900/95 border-2 border-amber-700/60 rounded-lg shadow-2xl overflow-hidden z-50"
      data-testid="item-panel"
    >
      <div className="flex items-center justify-between px-4 py-2 bg-gradient-to-r from-green-900/60 to-stone-900/60 border-b border-amber-700/40">
        <div className="flex items-center gap-2">
          <Heart className="w-5 h-5 text-green-400" />
          <span className="text-amber-200 font-serif font-bold">Use Item</span>
        </div>
        <button 
          onClick={onClose}
          className="text-stone-400 hover:text-amber-200 transition-colors"
          data-testid="close-item-panel"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
      
      <ScrollArea className="max-h-[340px]">
        <div className="p-2 space-y-1">
          {consumables.map((item, index) => {
            const Icon = ITEM_TYPE_ICONS[item.itemType] || CircleDot;
            const colorClass = ITEM_TYPE_COLORS[item.itemType] || ITEM_TYPE_COLORS.other;
            
            return (
              <button
                key={`${item.name}-${index}`}
                className="w-full flex items-center gap-3 px-3 py-2 rounded transition-colors hover:bg-green-900/40 cursor-pointer text-left"
                onClick={() => handleUseItem(item.name)}
                data-testid={`item-${item.name.toLowerCase().replace(/\s+/g, '-')}`}
              >
                <div className={`p-1.5 rounded ${colorClass}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <span className="text-amber-100 font-serif text-sm block">
                    {item.name}
                  </span>
                  <span className="text-stone-400 text-xs">
                    {item.effect}
                  </span>
                </div>
                <span className="text-amber-400 font-bold text-sm">
                  ×{item.quantity}
                </span>
              </button>
            );
          })}
          
          {consumables.length === 0 && (
            <div className="text-center py-8 text-stone-500 font-serif">
              No consumable items
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
