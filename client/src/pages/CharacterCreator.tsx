import { useState, createContext, useContext, ReactNode, useEffect } from "react";
import { useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { 
  ChevronRight, ChevronLeft, Save, User, Users, Sword, 
  BookOpen, Dices, CheckCircle2, Sparkles, Shield, Heart,
  Eye, Footprints, MessageSquare, Scroll, Home, X,
  Flame, Music, Cross, Leaf, Swords, Hand, Sun, Target,
  Skull, Wand2, Moon, GraduationCap, Droplets, Hammer, 
  Wrench, Package, ScrollText, Star, Zap, type LucideIcon
} from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Link } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { isUnauthorizedError } from "@/lib/authUtils";
import { 
  createCharacter, 
  getAllRacesDetailed, 
  getAllClassesDetailed, 
  getAllBackgrounds,
  getSpells,
  type RaceDetail,
  type ClassDetail,
  type BackgroundDetail,
  type DndSpell
} from "@/lib/api";
import { getRaceImage } from "@/lib/raceImages";
import { 
  buildSpellsData, 
  getSpellcastingInfo,
  getCantripsKnown,
  getMaxPreparedSpells,
  CLASS_SPELLCASTING
} from "@shared/spellcasting";
import { 
  getRacialAbilityScoreBonuses, 
  getRacialAbilityScoreDescription 
} from "@shared/schema";

interface CharacterDraft {
  name: string;
  gender: 'male' | 'female' | '';
  level: number;
  alignment: string;
  race: RaceDetail | null;
  subrace: string;
  draconicAncestry: string;
  dndClass: ClassDetail | null;
  selectedSubclass: { name: string; slug: string; desc: string } | null;
  subclassChoice: string;
  selectedWeapon: string;
  selectedArmor: string;
  selectedGear: string;
  hasShield: boolean;
  background: BackgroundDetail | null;
  str: number;
  dex: number;
  con: number;
  int: number;
  wis: number;
  cha: number;
  abilityMethod: 'standard' | 'pointbuy' | 'manual';
  selectedLanguages: string[];
  hpRolls: number[];
  coins: { cp: number; sp: number; ep: number; gp: number; pp: number };
  inventory: InventoryItem[];
  equippedArmor: string | null;
  equippedShield: string | null;
  mainHandWeapon: string | null;
  offHandWeapon: string | null;
  attunedItems: string[];
  skills: Record<string, { proficient: boolean; expertise: boolean }>;
  selectedCantrips: string[];
  selectedSpells: string[];
}

// Equipment data based on D&D 5e SRD
// Weapon weights from PHB (in pounds)
const SIMPLE_WEAPONS = [
  { name: "Club", damage: "1d4 bludgeoning", properties: "Light", weight: 2 },
  { name: "Dagger", damage: "1d4 piercing", properties: "Finesse, Light, Thrown", weight: 1 },
  { name: "Greatclub", damage: "1d8 bludgeoning", properties: "Two-handed", weight: 10 },
  { name: "Handaxe", damage: "1d6 slashing", properties: "Light, Thrown", weight: 2 },
  { name: "Javelin", damage: "1d6 piercing", properties: "Thrown", weight: 2 },
  { name: "Light Hammer", damage: "1d4 bludgeoning", properties: "Light, Thrown", weight: 2 },
  { name: "Mace", damage: "1d6 bludgeoning", properties: "", weight: 4 },
  { name: "Quarterstaff", damage: "1d6 bludgeoning", properties: "Versatile (1d8)", weight: 4 },
  { name: "Sickle", damage: "1d4 slashing", properties: "Light", weight: 2 },
  { name: "Spear", damage: "1d6 piercing", properties: "Thrown, Versatile (1d8)", weight: 3 },
  { name: "Light Crossbow", damage: "1d8 piercing", properties: "Ammunition, Loading, Two-handed", weight: 5 },
  { name: "Dart", damage: "1d4 piercing", properties: "Finesse, Thrown", weight: 0.25 },
  { name: "Shortbow", damage: "1d6 piercing", properties: "Ammunition, Two-handed", weight: 2 },
  { name: "Sling", damage: "1d4 bludgeoning", properties: "Ammunition", weight: 0 },
];

const MARTIAL_WEAPONS = [
  { name: "Battleaxe", damage: "1d8 slashing", properties: "Versatile (1d10)", weight: 4 },
  { name: "Flail", damage: "1d8 bludgeoning", properties: "", weight: 2 },
  { name: "Glaive", damage: "1d10 slashing", properties: "Heavy, Reach, Two-handed", weight: 6 },
  { name: "Greataxe", damage: "1d12 slashing", properties: "Heavy, Two-handed", weight: 7 },
  { name: "Greatsword", damage: "2d6 slashing", properties: "Heavy, Two-handed", weight: 6 },
  { name: "Halberd", damage: "1d10 slashing", properties: "Heavy, Reach, Two-handed", weight: 6 },
  { name: "Lance", damage: "1d12 piercing", properties: "Reach, Special", weight: 6 },
  { name: "Longsword", damage: "1d8 slashing", properties: "Versatile (1d10)", weight: 3 },
  { name: "Maul", damage: "2d6 bludgeoning", properties: "Heavy, Two-handed", weight: 10 },
  { name: "Morningstar", damage: "1d8 piercing", properties: "", weight: 4 },
  { name: "Pike", damage: "1d10 piercing", properties: "Heavy, Reach, Two-handed", weight: 18 },
  { name: "Rapier", damage: "1d8 piercing", properties: "Finesse", weight: 2 },
  { name: "Scimitar", damage: "1d6 slashing", properties: "Finesse, Light", weight: 3 },
  { name: "Shortsword", damage: "1d6 piercing", properties: "Finesse, Light", weight: 2 },
  { name: "Trident", damage: "1d6 piercing", properties: "Thrown, Versatile (1d8)", weight: 4 },
  { name: "War Pick", damage: "1d8 piercing", properties: "", weight: 2 },
  { name: "Warhammer", damage: "1d8 bludgeoning", properties: "Versatile (1d10)", weight: 2 },
  { name: "Whip", damage: "1d4 slashing", properties: "Finesse, Reach", weight: 3 },
  { name: "Hand Crossbow", damage: "1d6 piercing", properties: "Ammunition, Light, Loading", weight: 3 },
  { name: "Heavy Crossbow", damage: "1d10 piercing", properties: "Ammunition, Heavy, Loading, Two-handed", weight: 18 },
  { name: "Longbow", damage: "1d8 piercing", properties: "Ammunition, Heavy, Two-handed", weight: 2 },
];

// Armor weights and strength requirements from PHB (in pounds)
const ARMOR_OPTIONS = [
  { name: "No Armor", ac: "10 + DEX", type: "none", weight: 0, baseAC: 10, strReq: 0, stealthDisadvantage: false },
  { name: "Padded", ac: "11 + DEX", type: "light", weight: 8, baseAC: 11, strReq: 0, stealthDisadvantage: true },
  { name: "Leather", ac: "11 + DEX", type: "light", weight: 10, baseAC: 11, strReq: 0, stealthDisadvantage: false },
  { name: "Studded Leather", ac: "12 + DEX", type: "light", weight: 13, baseAC: 12, strReq: 0, stealthDisadvantage: false },
  { name: "Hide", ac: "12 + DEX (max 2)", type: "medium", weight: 12, baseAC: 12, strReq: 0, stealthDisadvantage: false },
  { name: "Chain Shirt", ac: "13 + DEX (max 2)", type: "medium", weight: 20, baseAC: 13, strReq: 0, stealthDisadvantage: false },
  { name: "Scale Mail", ac: "14 + DEX (max 2)", type: "medium", weight: 45, baseAC: 14, strReq: 0, stealthDisadvantage: true },
  { name: "Breastplate", ac: "14 + DEX (max 2)", type: "medium", weight: 20, baseAC: 14, strReq: 0, stealthDisadvantage: false },
  { name: "Half Plate", ac: "15 + DEX (max 2)", type: "medium", weight: 40, baseAC: 15, strReq: 0, stealthDisadvantage: true },
  { name: "Ring Mail", ac: "14", type: "heavy", weight: 40, baseAC: 14, strReq: 0, stealthDisadvantage: true },
  { name: "Chain Mail", ac: "16", type: "heavy", weight: 55, baseAC: 16, strReq: 13, stealthDisadvantage: true },
  { name: "Splint", ac: "17", type: "heavy", weight: 60, baseAC: 17, strReq: 15, stealthDisadvantage: true },
  { name: "Plate", ac: "18", type: "heavy", weight: 65, baseAC: 18, strReq: 15, stealthDisadvantage: true },
];

const normalizeArmorName = (name: string | null | undefined): string | null => {
  if (!name || name === 'No Armor') return null;
  const lowerName = name.toLowerCase();
  
  const armorKeywords: { keyword: string; canonical: string }[] = [
    { keyword: 'half plate', canonical: 'Half Plate' },
    { keyword: 'breastplate', canonical: 'Breastplate' },
    { keyword: 'scale mail', canonical: 'Scale Mail' },
    { keyword: 'chain mail', canonical: 'Chain Mail' },
    { keyword: 'chain shirt', canonical: 'Chain Shirt' },
    { keyword: 'ring mail', canonical: 'Ring Mail' },
    { keyword: 'studded leather', canonical: 'Studded Leather' },
    { keyword: 'leather', canonical: 'Leather' },
    { keyword: 'splint', canonical: 'Splint' },
    { keyword: 'plate', canonical: 'Plate' },
    { keyword: 'hide', canonical: 'Hide' },
    { keyword: 'padded', canonical: 'Padded' },
    { keyword: 'mithral', canonical: 'Chain Shirt' },
    { keyword: 'elven chain', canonical: 'Chain Shirt' },
    { keyword: 'adamantine', canonical: 'Chain Mail' },
    { keyword: 'dwarven plate', canonical: 'Plate' },
  ];
  
  for (const { keyword, canonical } of armorKeywords) {
    if (lowerName.includes(keyword)) {
      return canonical;
    }
  }
  
  return null;
};

const findArmorByName = (name: string | null | undefined) => {
  if (!name) return null;
  
  const exact = ARMOR_OPTIONS.find(a => a.name === name);
  if (exact) return exact;
  
  const normalizedName = normalizeArmorName(name);
  if (!normalizedName) return null;
  
  return ARMOR_OPTIONS.find(a => a.name === normalizedName) || null;
};

// Inventory item types
type ItemCategory = 'weapon' | 'armor' | 'shield' | 'gear' | 'magic' | 'consumable' | 'focus' | 'other';

interface InventoryItem {
  id: string;
  name: string;
  category: ItemCategory;
  weight: number;
  quantity: number;
  equipped: boolean;
  attuned: boolean;
  isFocus: boolean;
  requiresAttunement: boolean;
  description?: string;
  properties?: string;
  damage?: string;
  acBonus?: number;
  magicBonus?: number;
  statModifiers?: { stat: string; value: number }[];
  saveBonus?: number;
  slot?: 'armor' | 'shield' | 'mainHand' | 'offHand' | 'ring' | 'amulet' | 'cloak' | 'boots' | 'belt' | 'gloves' | 'helm' | 'other';
}

// Common magic items for the inventory
const COMMON_MAGIC_ITEMS: Partial<InventoryItem>[] = [
  { name: "Ring of Protection", category: "magic", weight: 0, requiresAttunement: true, acBonus: 1, saveBonus: 1, slot: "ring", description: "+1 AC and saving throws while attuned" },
  { name: "Cloak of Protection", category: "magic", weight: 1, requiresAttunement: true, acBonus: 1, saveBonus: 1, slot: "cloak", description: "+1 AC and saving throws while attuned" },
  { name: "Amulet of Health", category: "magic", weight: 1, requiresAttunement: true, statModifiers: [{ stat: "con", value: 19 }], slot: "amulet", description: "Constitution becomes 19 while attuned" },
  { name: "Belt of Giant Strength (Hill)", category: "magic", weight: 1, requiresAttunement: true, statModifiers: [{ stat: "str", value: 21 }], slot: "belt", description: "Strength becomes 21 while attuned" },
  { name: "Gauntlets of Ogre Power", category: "magic", weight: 1, requiresAttunement: true, statModifiers: [{ stat: "str", value: 19 }], slot: "gloves", description: "Strength becomes 19 while attuned" },
  { name: "Headband of Intellect", category: "magic", weight: 0, requiresAttunement: true, statModifiers: [{ stat: "int", value: 19 }], slot: "helm", description: "Intelligence becomes 19 while attuned" },
  { name: "Periapt of Wisdom", category: "magic", weight: 0, requiresAttunement: true, statModifiers: [{ stat: "wis", value: 19 }], slot: "amulet", description: "Wisdom becomes 19 while attuned (homebrew)" },
  { name: "+1 Weapon", category: "weapon", weight: 0, requiresAttunement: false, magicBonus: 1, description: "+1 to attack and damage rolls" },
  { name: "+2 Weapon", category: "weapon", weight: 0, requiresAttunement: false, magicBonus: 2, description: "+2 to attack and damage rolls" },
  { name: "+3 Weapon", category: "weapon", weight: 0, requiresAttunement: false, magicBonus: 3, description: "+3 to attack and damage rolls" },
  { name: "+1 Shield", category: "shield", weight: 6, requiresAttunement: false, acBonus: 1, description: "+1 AC (in addition to shield's +2)" },
  { name: "+2 Shield", category: "shield", weight: 6, requiresAttunement: false, acBonus: 2, description: "+2 AC (in addition to shield's +2)" },
  { name: "+1 Armor", category: "armor", weight: 0, requiresAttunement: false, acBonus: 1, description: "+1 AC" },
  { name: "+2 Armor", category: "armor", weight: 0, requiresAttunement: false, acBonus: 2, description: "+2 AC" },
];

// Spellcasting focus items
const SPELLCASTING_FOCI: Partial<InventoryItem>[] = [
  { name: "Arcane Focus (Crystal)", category: "focus", weight: 1, isFocus: true, description: "Spellcasting focus for sorcerer, warlock, wizard" },
  { name: "Arcane Focus (Orb)", category: "focus", weight: 3, isFocus: true, description: "Spellcasting focus for sorcerer, warlock, wizard" },
  { name: "Arcane Focus (Rod)", category: "focus", weight: 2, isFocus: true, description: "Spellcasting focus for sorcerer, warlock, wizard" },
  { name: "Arcane Focus (Staff)", category: "focus", weight: 4, isFocus: true, description: "Spellcasting focus for sorcerer, warlock, wizard" },
  { name: "Arcane Focus (Wand)", category: "focus", weight: 1, isFocus: true, description: "Spellcasting focus for sorcerer, warlock, wizard" },
  { name: "Druidic Focus (Sprig of Mistletoe)", category: "focus", weight: 0, isFocus: true, description: "Spellcasting focus for druid" },
  { name: "Druidic Focus (Totem)", category: "focus", weight: 0, isFocus: true, description: "Spellcasting focus for druid" },
  { name: "Druidic Focus (Wooden Staff)", category: "focus", weight: 4, isFocus: true, description: "Spellcasting focus for druid" },
  { name: "Druidic Focus (Yew Wand)", category: "focus", weight: 1, isFocus: true, description: "Spellcasting focus for druid" },
  { name: "Holy Symbol (Amulet)", category: "focus", weight: 1, isFocus: true, description: "Spellcasting focus for cleric, paladin" },
  { name: "Holy Symbol (Emblem)", category: "focus", weight: 0, isFocus: true, description: "Spellcasting focus for cleric, paladin" },
  { name: "Holy Symbol (Reliquary)", category: "focus", weight: 2, isFocus: true, description: "Spellcasting focus for cleric, paladin" },
  { name: "Component Pouch", category: "gear", weight: 2, isFocus: true, description: "Contains material components for spells without gold cost" },
];

// Max attunement slots (normally 3, some features increase this)
const MAX_ATTUNEMENT_SLOTS = 3;

// Shield weight from PHB
const SHIELD_WEIGHT = 6;

// Gear packs (weight not tracked for adventuring gear packs)
const GEAR_PACKS = [
  { name: "Explorer's Pack", contents: "Backpack, bedroll, mess kit, tinderbox, 10 torches, 10 days rations, waterskin, 50 ft rope", weight: 0 },
  { name: "Dungeoneer's Pack", contents: "Backpack, crowbar, hammer, 10 pitons, 10 torches, tinderbox, 10 days rations, waterskin, 50 ft rope", weight: 0 },
  { name: "Burglar's Pack", contents: "Backpack, ball bearings, string, bell, 5 candles, crowbar, hammer, 10 pitons, hooded lantern, 2 flasks oil, 5 days rations, tinderbox, waterskin", weight: 0 },
  { name: "Priest's Pack", contents: "Backpack, blanket, 10 candles, tinderbox, alms box, 2 blocks incense, censer, vestments, 2 days rations, waterskin", weight: 0 },
  { name: "Scholar's Pack", contents: "Backpack, book of lore, bottle of ink, ink pen, 10 sheets parchment, little bag of sand, small knife", weight: 0 },
  { name: "Entertainer's Pack", contents: "Backpack, bedroll, 2 costumes, 5 candles, 5 days rations, waterskin, disguise kit", weight: 0 },
  { name: "Diplomat's Pack", contents: "Chest, 2 cases for maps/scrolls, fine clothes, bottle of ink, ink pen, lamp, 2 flasks oil, 5 sheets paper, vial perfume, sealing wax, soap", weight: 0 },
];

// Coin weight: 50 coins = 1 lb (per PHB)
const COINS_PER_POUND = 50;

// Racial weapon proficiencies mapping
const RACIAL_WEAPON_PROFICIENCIES: Record<string, string[]> = {
  "dwarf": ["Battleaxe", "Handaxe", "Light Hammer", "Warhammer"],
  "hill-dwarf": ["Battleaxe", "Handaxe", "Light Hammer", "Warhammer"],
  "mountain-dwarf": ["Battleaxe", "Handaxe", "Light Hammer", "Warhammer"],
  "elf": ["Longsword", "Shortsword", "Shortbow", "Longbow"],
  "high-elf": ["Longsword", "Shortsword", "Shortbow", "Longbow"],
  "wood-elf": ["Longsword", "Shortsword", "Shortbow", "Longbow"],
  "dark-elf": ["Rapier", "Shortsword", "Hand Crossbow"],
  "drow": ["Rapier", "Shortsword", "Hand Crossbow"],
  "hobgoblin": [], // Gets martial weapons category
  "githyanki": ["Longsword", "Shortsword", "Greatsword"],
};

// Races that grant martial weapon proficiency
const MARTIAL_WEAPON_RACES = ["hobgoblin"];

// Racial armor proficiencies
const RACIAL_ARMOR_PROFICIENCIES: Record<string, string[]> = {
  "mountain-dwarf": ["light", "medium"],
  "githyanki": ["light", "medium"],
};

// Parse weapon proficiencies from text (for traits parsing)
function parseWeaponProficienciesFromText(text: string): string[] {
  const weapons: string[] = [];
  const lowerText = text.toLowerCase();
  
  // Check for specific weapon mentions
  const weaponPatterns = [
    { pattern: /battleaxe/i, name: "Battleaxe" },
    { pattern: /handaxe/i, name: "Handaxe" },
    { pattern: /light hammer/i, name: "Light Hammer" },
    { pattern: /warhammer/i, name: "Warhammer" },
    { pattern: /longsword/i, name: "Longsword" },
    { pattern: /shortsword/i, name: "Shortsword" },
    { pattern: /shortbow/i, name: "Shortbow" },
    { pattern: /longbow/i, name: "Longbow" },
    { pattern: /rapier/i, name: "Rapier" },
    { pattern: /hand crossbow/i, name: "Hand Crossbow" },
    { pattern: /greatsword/i, name: "Greatsword" },
    { pattern: /scimitar/i, name: "Scimitar" },
  ];
  
  for (const { pattern, name } of weaponPatterns) {
    if (pattern.test(lowerText)) {
      weapons.push(name);
    }
  }
  
  return weapons;
}

// Get available weapons based on class AND race proficiencies
function getAvailableWeapons(
  classProfWeapons: string, 
  race: RaceDetail | null, 
  subrace: string
): typeof SIMPLE_WEAPONS {
  const classProf = classProfWeapons.toLowerCase();
  const weaponSet = new Set<string>();
  
  // Add class proficiency weapons
  if (classProf.includes('simple')) {
    SIMPLE_WEAPONS.forEach(w => weaponSet.add(w.name));
  }
  if (classProf.includes('martial')) {
    MARTIAL_WEAPONS.forEach(w => weaponSet.add(w.name));
  }
  
  // Specific class weapon mentions
  const classSpecificWeapons = ["rapier", "shortsword", "longsword", "hand crossbow", "scimitar"];
  for (const weapon of classSpecificWeapons) {
    if (classProf.includes(weapon)) {
      const found = [...SIMPLE_WEAPONS, ...MARTIAL_WEAPONS].find(
        w => w.name.toLowerCase() === weapon || w.name.toLowerCase().includes(weapon)
      );
      if (found) weaponSet.add(found.name);
    }
  }
  
  // Add racial weapon proficiencies
  if (race) {
    const raceSlug = race.slug?.toLowerCase() || race.name?.toLowerCase().replace(/\s+/g, '-') || '';
    const subraceSlug = subrace?.toLowerCase().replace(/\s+/g, '-') || '';
    
    // Check predefined racial proficiencies
    const racialWeapons = RACIAL_WEAPON_PROFICIENCIES[raceSlug] || 
                          RACIAL_WEAPON_PROFICIENCIES[subraceSlug] || [];
    racialWeapons.forEach(w => weaponSet.add(w));
    
    // Check if race grants martial weapons
    if (MARTIAL_WEAPON_RACES.includes(raceSlug) || MARTIAL_WEAPON_RACES.includes(subraceSlug)) {
      MARTIAL_WEAPONS.forEach(w => weaponSet.add(w.name));
    }
    
    // Parse traits for additional weapon proficiencies
    const traitsText = race.traits || '';
    const asiDesc = race.asi_desc || '';
    const parsedFromTraits = parseWeaponProficienciesFromText(traitsText + ' ' + asiDesc);
    parsedFromTraits.forEach(w => weaponSet.add(w));
  }
  
  // Convert set to weapon objects, maintaining order (simple first, then martial)
  const weapons: typeof SIMPLE_WEAPONS = [];
  
  // Add simple weapons first
  for (const weapon of SIMPLE_WEAPONS) {
    if (weaponSet.has(weapon.name)) {
      weapons.push(weapon);
    }
  }
  
  // Then add martial weapons
  for (const weapon of MARTIAL_WEAPONS) {
    if (weaponSet.has(weapon.name)) {
      weapons.push(weapon);
    }
  }
  
  // If no proficiencies found, default to simple weapons
  if (weapons.length === 0) {
    return [...SIMPLE_WEAPONS];
  }
  
  return weapons;
}

// Get available armor based on class AND race proficiencies
function getAvailableArmor(
  classProfArmor: string,
  race: RaceDetail | null,
  subrace: string
): typeof ARMOR_OPTIONS {
  const classProf = classProfArmor.toLowerCase();
  const armorTypes = new Set<string>(["none"]); // Always include "No Armor"
  
  // Add class armor proficiencies
  if (classProf.includes('light')) armorTypes.add('light');
  if (classProf.includes('medium')) armorTypes.add('medium');
  if (classProf.includes('heavy') || classProf.includes('all armor')) armorTypes.add('heavy');
  
  // Add racial armor proficiencies
  if (race) {
    const raceSlug = race.slug?.toLowerCase() || race.name?.toLowerCase().replace(/\s+/g, '-') || '';
    const subraceSlug = subrace?.toLowerCase().replace(/\s+/g, '-') || '';
    
    const racialArmor = RACIAL_ARMOR_PROFICIENCIES[raceSlug] || 
                        RACIAL_ARMOR_PROFICIENCIES[subraceSlug] || [];
    racialArmor.forEach(type => armorTypes.add(type));
  }
  
  // Filter armor options by available types
  return ARMOR_OPTIONS.filter(armor => armorTypes.has(armor.type));
}

// Check if shield proficiency is available from class or race
function canUseShield(classProfArmor: string, race: RaceDetail | null, subrace: string): boolean {
  const classProf = classProfArmor.toLowerCase();
  if (classProf.includes('shield')) return true;
  
  // Some races might grant shield proficiency (rare but possible)
  if (race) {
    const raceSlug = race.slug?.toLowerCase() || '';
    const subraceSlug = subrace?.toLowerCase().replace(/\s+/g, '-') || '';
    // Mountain dwarves and some others might have it
    if (raceSlug === 'mountain-dwarf' || subraceSlug === 'mountain-dwarf') {
      return true;
    }
  }
  
  return false;
}

const DRACONIC_ANCESTRY = [
  { dragon: "Black", damageType: "Acid", breathWeapon: "5 by 30 ft. line (Dex. save)" },
  { dragon: "Blue", damageType: "Lightning", breathWeapon: "5 by 30 ft. line (Dex. save)" },
  { dragon: "Brass", damageType: "Fire", breathWeapon: "5 by 30 ft. line (Dex. save)" },
  { dragon: "Bronze", damageType: "Lightning", breathWeapon: "5 by 30 ft. line (Dex. save)" },
  { dragon: "Copper", damageType: "Acid", breathWeapon: "5 by 30 ft. line (Dex. save)" },
  { dragon: "Gold", damageType: "Fire", breathWeapon: "15 ft. cone (Dex. save)" },
  { dragon: "Green", damageType: "Poison", breathWeapon: "15 ft. cone (Con. save)" },
  { dragon: "Red", damageType: "Fire", breathWeapon: "15 ft. cone (Dex. save)" },
  { dragon: "Silver", damageType: "Cold", breathWeapon: "15 ft. cone (Con. save)" },
  { dragon: "White", damageType: "Cold", breathWeapon: "15 ft. cone (Con. save)" },
];

// Subclass choices - subclasses that require additional selections
interface SubclassChoice {
  label: string;
  options: { value: string; label: string; description?: string }[];
}

const SUBCLASS_CHOICES: Record<string, SubclassChoice> = {
  // Barbarian subclasses
  "path-of-the-dragon": {
    label: "Dragon Type",
    options: DRACONIC_ANCESTRY.map(d => ({
      value: d.dragon,
      label: `${d.dragon} Dragon`,
      description: `${d.damageType} damage, ${d.breathWeapon}`
    }))
  },
  "path-of-the-totem-warrior": {
    label: "Totem Spirit",
    options: [
      { value: "Bear", label: "Bear", description: "Resistance to all damage except psychic while raging" },
      { value: "Eagle", label: "Eagle", description: "Dash as bonus action, opportunity attacks have disadvantage" },
      { value: "Elk", label: "Elk", description: "Walking speed increases by 15 feet while raging" },
      { value: "Tiger", label: "Tiger", description: "Add 10 feet to long jumps, 3 feet to high jumps" },
      { value: "Wolf", label: "Wolf", description: "Allies have advantage on melee attacks against hostile creatures within 5 feet of you" },
    ]
  },
  "path-of-the-storm-herald": {
    label: "Storm Aura",
    options: [
      { value: "Desert", label: "Desert", description: "Fire damage aura, ignite flammable objects" },
      { value: "Sea", label: "Sea", description: "Lightning damage, can shock creatures in water" },
      { value: "Tundra", label: "Tundra", description: "Cold damage aura, grant temporary hit points" },
    ]
  },
  "path-of-the-ancestral-guardian": {
    label: "Ancestral Protectors",
    options: [] // No specific choice needed
  },
  
  // Sorcerer subclasses
  "draconic-bloodline": {
    label: "Dragon Ancestor",
    options: DRACONIC_ANCESTRY.map(d => ({
      value: d.dragon,
      label: `${d.dragon} Dragon`,
      description: `${d.damageType} damage affinity`
    }))
  },
  "storm-sorcery": {
    label: "Storm Origin",
    options: [] // No specific choice
  },
  
  // Druid subclasses
  "circle-of-the-land": {
    label: "Land Type",
    options: [
      { value: "Arctic", label: "Arctic", description: "Cold terrain spells: hold person, spike growth, sleet storm" },
      { value: "Coast", label: "Coast", description: "Water terrain spells: mirror image, water walk, control water" },
      { value: "Desert", label: "Desert", description: "Arid terrain spells: blur, silence, create food and water" },
      { value: "Forest", label: "Forest", description: "Woodland spells: barkskin, call lightning, plant growth" },
      { value: "Grassland", label: "Grassland", description: "Plains spells: invisibility, daylight, freedom of movement" },
      { value: "Mountain", label: "Mountain", description: "Highland spells: spider climb, lightning bolt, stone shape" },
      { value: "Swamp", label: "Swamp", description: "Wetland spells: darkness, stinking cloud, locate creature" },
      { value: "Underdark", label: "Underdark", description: "Underground spells: web, gaseous form, greater invisibility" },
    ]
  },
  
  // Ranger subclasses
  "hunter": {
    label: "Hunter's Prey",
    options: [
      { value: "Colossus Slayer", label: "Colossus Slayer", description: "Extra 1d8 damage when enemy is below max HP" },
      { value: "Giant Killer", label: "Giant Killer", description: "Reaction attack when Large or larger creature attacks" },
      { value: "Horde Breaker", label: "Horde Breaker", description: "Attack a second creature within 5 feet" },
    ]
  },
  "beast-master": {
    label: "Companion Type",
    options: [
      { value: "Beast of the Land", label: "Beast of the Land", description: "Medium beast companion with charging attack" },
      { value: "Beast of the Sky", label: "Beast of the Sky", description: "Small flying companion with flyby attack" },
      { value: "Beast of the Sea", label: "Beast of the Sea", description: "Medium swimming companion with blinding strike" },
    ]
  },
  "gloom-stalker": {
    label: "Stalker Origin",
    options: [] // No specific choice
  },
  
  // Warlock subclasses
  "the-fiend": {
    label: "Fiendish Patron",
    options: [
      { value: "Archdevil", label: "Archdevil", description: "Devil lord from the Nine Hells" },
      { value: "Demon Lord", label: "Demon Lord", description: "Chaotic demon prince from the Abyss" },
      { value: "Yugoloth Lord", label: "Yugoloth Lord", description: "Mercenary fiend from Gehenna" },
    ]
  },
  "the-great-old-one": {
    label: "Eldritch Entity",
    options: [
      { value: "Cthulhu", label: "Cthulhu", description: "The dreaming god beneath the waves" },
      { value: "Dendar", label: "Dendar", description: "The Night Serpent who feeds on nightmares" },
      { value: "Ghaunadaur", label: "Ghaunadaur", description: "The Elder Eye, god of abominations" },
      { value: "Tharizdun", label: "Tharizdun", description: "The Chained God of eternal darkness" },
      { value: "Unknown", label: "Unknowable Entity", description: "A nameless horror from beyond the stars" },
    ]
  },
  "the-archfey": {
    label: "Fey Patron",
    options: [
      { value: "Summer Court", label: "Summer Court", description: "Titania and the Seelie fey" },
      { value: "Winter Court", label: "Winter Court", description: "The Queen of Air and Darkness" },
      { value: "The Green Lord", label: "The Green Lord", description: "Oberon, lord of nature" },
    ]
  },
  
  // Fighter subclasses
  "battle-master": {
    label: "Combat Superiority",
    options: [] // Maneuvers are selected at level up, not at subclass selection
  },
  
  // Cleric domains - usually don't need extra choices
  // Wizard schools - usually don't need extra choices
  // Monk traditions - usually don't need extra choices
  // Paladin oaths - usually don't need extra choices
  // Rogue archetypes - usually don't need extra choices
  // Bard colleges - usually don't need extra choices
};

// Custom icons for each class
const CLASS_ICONS: Record<string, LucideIcon> = {
  "barbarian": Flame,
  "bard": Music,
  "cleric": Cross,
  "druid": Leaf,
  "fighter": Swords,
  "monk": Hand,
  "paladin": Sun,
  "ranger": Target,
  "rogue": Skull,
  "sorcerer": Sparkles,
  "warlock": Moon,
  "wizard": GraduationCap,
  "blood-hunter": Droplets,
  "artificer": Hammer,
};

const STEPS = [
  { id: 'name', label: 'Name', icon: User },
  { id: 'race', label: 'Race', icon: Users },
  { id: 'class', label: 'Class', icon: Sword },
  { id: 'background', label: 'Background', icon: BookOpen },
  { id: 'abilities', label: 'Abilities', icon: Dices },
  { id: 'skills', label: 'Skills', icon: Target },
  { id: 'misc', label: 'Misc', icon: ScrollText },
  { id: 'review', label: 'Review', icon: CheckCircle2 },
];

// D&D 5e Complete Skills Data (PHB 2024)
interface SkillInfo {
  id: string;
  name: string;
  ability: 'str' | 'dex' | 'int' | 'wis' | 'cha';
  abilityName: string;
  description: string;
  examples: string[];
}

const DND_SKILLS: SkillInfo[] = [
  {
    id: 'acrobatics',
    name: 'Acrobatics',
    ability: 'dex',
    abilityName: 'Dexterity',
    description: 'Your Dexterity (Acrobatics) check covers your attempt to stay on your feet in a tricky situation, such as when you\'re trying to run across ice, balance on a tightrope, or stay upright on a rocking ship\'s deck.',
    examples: ['Balance on tightrope', 'Run on ice', 'Perform stunts, dives, rolls, flips', 'Keep balance on stormy ship deck']
  },
  {
    id: 'animalHandling',
    name: 'Animal Handling',
    ability: 'wis',
    abilityName: 'Wisdom',
    description: 'When there is any question whether you can calm down a domesticated animal, keep a mount from getting spooked, or intuit an animal\'s intentions, the DM might call for a Wisdom (Animal Handling) check.',
    examples: ['Calm a domesticated animal', 'Control mount when spooked', 'Understand animal\'s intent', 'Train an animal']
  },
  {
    id: 'arcana',
    name: 'Arcana',
    ability: 'int',
    abilityName: 'Intelligence',
    description: 'Your Intelligence (Arcana) check measures your ability to recall lore about spells, magic items, eldritch symbols, magical traditions, planes of existence, and inhabitants of those planes.',
    examples: ['Recall lore about spells', 'Identify magic items', 'Recognize magical traditions', 'Know about planes of existence']
  },
  {
    id: 'athletics',
    name: 'Athletics',
    ability: 'str',
    abilityName: 'Strength',
    description: 'Your Strength (Athletics) check covers difficult situations you encounter while climbing, jumping, or swimming.',
    examples: ['Climb a sheer cliff', 'Jump farther than normal', 'Swim in rough water', 'Break something', 'Avoid hazards while climbing']
  },
  {
    id: 'deception',
    name: 'Deception',
    ability: 'cha',
    abilityName: 'Charisma',
    description: 'Your Charisma (Deception) check determines whether you can convincingly hide the truth, either verbally or through your actions.',
    examples: ['Tell a convincing lie', 'Fast-talk a guard', 'Con a merchant', 'Pass yourself off in disguise', 'Maintain a straight face']
  },
  {
    id: 'history',
    name: 'History',
    ability: 'int',
    abilityName: 'Intelligence',
    description: 'Your Intelligence (History) check measures your ability to recall lore about historical events, legendary people, ancient kingdoms, past disputes, recent wars, and lost civilizations.',
    examples: ['Recall historical events', 'Know about legendary people', 'Remember ancient kingdoms', 'Understand past wars']
  },
  {
    id: 'insight',
    name: 'Insight',
    ability: 'wis',
    abilityName: 'Wisdom',
    description: 'Your Wisdom (Insight) check decides whether you can determine the true intentions of a creature, such as when searching out a lie or predicting someone\'s next move.',
    examples: ['Tell if someone is lying', 'Predict someone\'s next move', 'Discern mood and intentions', 'Detect changes in behavior']
  },
  {
    id: 'intimidation',
    name: 'Intimidation',
    ability: 'cha',
    abilityName: 'Charisma',
    description: 'When you attempt to influence someone through overt threats, hostile actions, or physical violence, the DM might ask you to make a Charisma (Intimidation) check.',
    examples: ['Pry information from prisoner', 'Convince thugs to back down', 'Use threats to get what you want', 'Awe someone into submission']
  },
  {
    id: 'investigation',
    name: 'Investigation',
    ability: 'int',
    abilityName: 'Intelligence',
    description: 'When you look around for clues and make deductions based on those clues, you make an Intelligence (Investigation) check.',
    examples: ['Deduce location of hidden object', 'Determine cause of wound', 'Find weak point in structure', 'Search for hidden knowledge']
  },
  {
    id: 'medicine',
    name: 'Medicine',
    ability: 'wis',
    abilityName: 'Wisdom',
    description: 'A Wisdom (Medicine) check lets you try to stabilize a dying companion or diagnose an illness.',
    examples: ['Stabilize a dying creature', 'Diagnose an illness', 'Determine what killed someone', 'Identify poison or disease']
  },
  {
    id: 'nature',
    name: 'Nature',
    ability: 'int',
    abilityName: 'Intelligence',
    description: 'Your Intelligence (Nature) check measures your ability to recall lore about terrain, plants and animals, the weather, and natural cycles.',
    examples: ['Identify plants and animals', 'Know about terrain types', 'Predict weather', 'Understand natural cycles']
  },
  {
    id: 'perception',
    name: 'Perception',
    ability: 'wis',
    abilityName: 'Wisdom',
    description: 'Your Wisdom (Perception) check lets you spot, hear, or otherwise detect the presence of something. It measures your general awareness of your surroundings.',
    examples: ['Hear conversation through door', 'Spot something obscured', 'Hear creature moving stealthily', 'Notice something easy to miss']
  },
  {
    id: 'performance',
    name: 'Performance',
    ability: 'cha',
    abilityName: 'Charisma',
    description: 'Your Charisma (Performance) check determines how well you can delight an audience with music, dance, acting, storytelling, or some other form of entertainment.',
    examples: ['Sing a song well', 'Dance as a distraction', 'Tell a captivating story', 'Entertain a crowd']
  },
  {
    id: 'persuasion',
    name: 'Persuasion',
    ability: 'cha',
    abilityName: 'Charisma',
    description: 'When you attempt to influence someone through tact, social graces, or good nature, the DM might ask you to make a Charisma (Persuasion) check.',
    examples: ['Convince chamberlain to grant audience', 'Negotiate peace', 'Foster friendships', 'Make civil request', 'Inspire a crowd']
  },
  {
    id: 'religion',
    name: 'Religion',
    ability: 'int',
    abilityName: 'Intelligence',
    description: 'Your Intelligence (Religion) check measures your ability to recall lore about deities, rites and prayers, religious hierarchies, holy symbols, and the practices of secret cults.',
    examples: ['Recall lore about gods', 'Know religious rituals', 'Identify holy symbols', 'Understand cult practices']
  },
  {
    id: 'sleightOfHand',
    name: 'Sleight of Hand',
    ability: 'dex',
    abilityName: 'Dexterity',
    description: 'Whenever you attempt an act of legerdemain or manual trickery, such as planting something on someone else or concealing an object on your person, make a Dexterity (Sleight of Hand) check.',
    examples: ['Pick someone\'s pocket', 'Conceal object on yourself', 'Plant object on someone', 'Perform legerdemain']
  },
  {
    id: 'stealth',
    name: 'Stealth',
    ability: 'dex',
    abilityName: 'Dexterity',
    description: 'Make a Dexterity (Stealth) check when you attempt to conceal yourself from enemies, slink past guards, slip away without being noticed, or sneak up on someone.',
    examples: ['Hide from enemies', 'Slip past guards', 'Sneak up on someone', 'Escape notice in shadows']
  },
  {
    id: 'survival',
    name: 'Survival',
    ability: 'wis',
    abilityName: 'Wisdom',
    description: 'The DM might ask you to make a Wisdom (Survival) check to follow tracks, hunt wild game, guide your group through frozen wastelands, or avoid natural hazards.',
    examples: ['Follow tracks', 'Hunt wild game', 'Guide through rough terrain', 'Avoid natural hazards', 'Predict weather', 'Build campfire']
  }
];

// Class skill options (from PHB)
const CLASS_SKILL_OPTIONS: Record<string, { choose: number; from: string[] }> = {
  barbarian: { choose: 2, from: ['animalHandling', 'athletics', 'intimidation', 'nature', 'perception', 'survival'] },
  bard: { choose: 3, from: ['acrobatics', 'animalHandling', 'arcana', 'athletics', 'deception', 'history', 'insight', 'intimidation', 'investigation', 'medicine', 'nature', 'perception', 'performance', 'persuasion', 'religion', 'sleightOfHand', 'stealth', 'survival'] },
  cleric: { choose: 2, from: ['history', 'insight', 'medicine', 'persuasion', 'religion'] },
  druid: { choose: 2, from: ['arcana', 'animalHandling', 'insight', 'medicine', 'nature', 'perception', 'religion', 'survival'] },
  fighter: { choose: 2, from: ['acrobatics', 'animalHandling', 'athletics', 'history', 'insight', 'intimidation', 'perception', 'survival'] },
  monk: { choose: 2, from: ['acrobatics', 'athletics', 'history', 'insight', 'religion', 'stealth'] },
  paladin: { choose: 2, from: ['athletics', 'insight', 'intimidation', 'medicine', 'persuasion', 'religion'] },
  ranger: { choose: 3, from: ['animalHandling', 'athletics', 'insight', 'investigation', 'nature', 'perception', 'stealth', 'survival'] },
  rogue: { choose: 4, from: ['acrobatics', 'athletics', 'deception', 'insight', 'intimidation', 'investigation', 'perception', 'performance', 'persuasion', 'sleightOfHand', 'stealth'] },
  sorcerer: { choose: 2, from: ['arcana', 'deception', 'insight', 'intimidation', 'persuasion', 'religion'] },
  warlock: { choose: 2, from: ['arcana', 'deception', 'history', 'intimidation', 'investigation', 'nature', 'religion'] },
  wizard: { choose: 2, from: ['arcana', 'history', 'insight', 'investigation', 'medicine', 'religion'] },
};

// Background skill proficiencies (common backgrounds)
const BACKGROUND_SKILLS: Record<string, string[]> = {
  acolyte: ['insight', 'religion'],
  charlatan: ['deception', 'sleightOfHand'],
  criminal: ['deception', 'stealth'],
  entertainer: ['acrobatics', 'performance'],
  'folk-hero': ['animalHandling', 'survival'],
  'guild-artisan': ['insight', 'persuasion'],
  hermit: ['medicine', 'religion'],
  noble: ['history', 'persuasion'],
  outlander: ['athletics', 'survival'],
  sage: ['arcana', 'history'],
  sailor: ['athletics', 'perception'],
  soldier: ['athletics', 'intimidation'],
  urchin: ['sleightOfHand', 'stealth'],
};

// D&D 5e Standard Languages
const STANDARD_LANGUAGES = [
  "Common", "Dwarvish", "Elvish", "Giant", "Gnomish", "Goblin", "Halfling", "Orc"
];

// D&D 5e Exotic Languages
const EXOTIC_LANGUAGES = [
  "Abyssal", "Celestial", "Draconic", "Deep Speech", "Infernal", 
  "Primordial", "Sylvan", "Undercommon"
];

// Race-specific and other languages from D&D 5e
const RACIAL_LANGUAGES = [
  "Aarakocra", "Aquan", "Auran", "Gith", "Gnoll", "Grung", "Ignan", "Kenku",
  "Leonin", "Loxodon", "Minotaur", "Quori", "Sphinx", "Terran", "Vedalken",
  "Void Speech", "Zemnian"
];

// All selectable languages combined
const ALL_LANGUAGES = [...STANDARD_LANGUAGES, ...EXOTIC_LANGUAGES, ...RACIAL_LANGUAGES];

const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8];
// Extended Point Buy costs - official D&D 5e rules plus extended range
// Official range is 8-15, but we allow 1-18 for flexibility
// Scores below 8 give back points (negative cost), scores above 15 cost more
const POINT_BUY_COSTS: Record<number, number> = {
  1: -7, 2: -6, 3: -5, 4: -4, 5: -3, 6: -2, 7: -1,  // Below standard (refunds)
  8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9,  // Official D&D 5e
  16: 12, 17: 15, 18: 19  // Extended (expensive)
};

const POINT_BUY_BUDGET = 27;

const ABILITY_NAMES: Record<string, string> = {
  str: "Strength",
  dex: "Dexterity", 
  con: "Constitution",
  int: "Intelligence",
  wis: "Wisdom",
  cha: "Charisma"
};

const CLASS_PRIMARY_ABILITIES: Record<string, string[]> = {
  barbarian: ["str", "con"],
  bard: ["cha", "dex"],
  cleric: ["wis", "str"],
  druid: ["wis", "con"],
  fighter: ["str", "con"],
  monk: ["dex", "wis"],
  paladin: ["str", "cha"],
  ranger: ["dex", "wis"],
  rogue: ["dex", "int"],
  sorcerer: ["cha", "con"],
  warlock: ["cha", "con"],
  wizard: ["int", "con"]
};

const initialDraft: CharacterDraft = {
  name: "",
  gender: "",
  level: 1,
  alignment: "",
  race: null,
  subrace: "",
  draconicAncestry: "",
  dndClass: null,
  selectedSubclass: null,
  subclassChoice: "",
  selectedWeapon: "",
  selectedArmor: "",
  selectedGear: "",
  hasShield: false,
  background: null,
  str: 10,
  dex: 10,
  con: 10,
  int: 10,
  wis: 10,
  cha: 10,
  abilityMethod: 'standard',
  selectedLanguages: [],
  hpRolls: [],
  coins: { cp: 0, sp: 0, ep: 0, gp: 15, pp: 0 },
  inventory: [],
  equippedArmor: null,
  equippedShield: null,
  mainHandWeapon: null,
  offHandWeapon: null,
  attunedItems: [],
  skills: {},
  selectedCantrips: [],
  selectedSpells: [],
};

// D&D 5e Proficiency Bonus by Level
const getProficiencyBonus = (level: number): number => {
  if (level >= 17) return 6;
  if (level >= 13) return 5;
  if (level >= 9) return 4;
  if (level >= 5) return 3;
  return 2;
};

// Generate HP rolls for levels above 1
const generateHpRolls = (hitDie: number, numLevels: number): number[] => {
  const rolls: number[] = [];
  for (let i = 0; i < numLevels; i++) {
    rolls.push(Math.floor(Math.random() * hitDie) + 1);
  }
  return rolls;
};

export default function CharacterCreator() {
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<CharacterDraft>(initialDraft);
  const [standardArrayAssignments, setStandardArrayAssignments] = useState<Record<string, number>>({});
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { isAuthenticated, isLoading: authLoading } = useAuth();

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      toast({
        title: "Sign In Required",
        description: "Please sign in to create a character.",
        variant: "destructive",
      });
      setTimeout(() => {
        window.location.href = "/auth";
      }, 500);
    }
  }, [isAuthenticated, authLoading, toast]);

  const { data: races = [], isLoading: loadingRaces } = useQuery({
    queryKey: ['races-detailed'],
    queryFn: getAllRacesDetailed,
  });

  const { data: classes = [], isLoading: loadingClasses } = useQuery({
    queryKey: ['classes-detailed'],
    queryFn: getAllClassesDetailed,
  });

  const { data: backgrounds = [], isLoading: loadingBackgrounds } = useQuery({
    queryKey: ['backgrounds'],
    queryFn: getAllBackgrounds,
  });

  // Fetch class spells for spellcasting classes
  const fullCasterClasses = ['wizard', 'sorcerer', 'cleric', 'druid', 'bard'];
  const pactCasterClasses = ['warlock'];
  const halfCasterClasses = ['paladin', 'ranger', 'artificer'];
  const classSlug = draft.dndClass?.slug.toLowerCase() || '';
  const isFullCaster = fullCasterClasses.includes(classSlug);
  const isPactCaster = pactCasterClasses.includes(classSlug);
  const isHalfCaster = halfCasterClasses.includes(classSlug);
  const hasCantrips = isFullCaster || isPactCaster || classSlug === 'artificer';
  const isSpellcaster = isFullCaster || isPactCaster || isHalfCaster;
  
  const getMaxSpellLevelForFullCaster = (level: number): number => {
    if (level >= 17) return 9;
    if (level >= 15) return 8;
    if (level >= 13) return 7;
    if (level >= 11) return 6;
    if (level >= 9) return 5;
    if (level >= 7) return 4;
    if (level >= 5) return 3;
    if (level >= 3) return 2;
    return 1;
  };
  
  const getMaxSpellLevelForPactCaster = (level: number): number => {
    if (level >= 9) return 5;
    if (level >= 7) return 4;
    if (level >= 5) return 3;
    if (level >= 3) return 2;
    return 1;
  };
  
  const getMaxSpellLevelForHalfCaster = (level: number): number => {
    if (classSlug === 'artificer') {
      if (level < 1) return 0;
      if (level >= 17) return 5;
      if (level >= 13) return 4;
      if (level >= 9) return 3;
      if (level >= 5) return 2;
      return 1;
    }
    if (level < 2) return 0;
    if (level >= 17) return 5;
    if (level >= 13) return 4;
    if (level >= 9) return 3;
    if (level >= 5) return 2;
    return 1;
  };
  
  const draftLevel = draft.level || 1;
  
  const { data: classSpells = [] } = useQuery({
    queryKey: ['class-spells', draft.dndClass?.slug, draftLevel],
    queryFn: async () => {
      if (!draft.dndClass) return [];
      const allSpells = await getSpells('', 1000);
      const className = draft.dndClass.name.toLowerCase();
      const classSlug = draft.dndClass.slug.toLowerCase();
      
      const classNamePatterns = [
        className,
        classSlug,
        `${className} spells`,
        `${classSlug} spells`,
      ];
      
      return allSpells.filter((spell: DndSpell) => {
        const spellClasses = spell.classes || [];
        const matchesClass = spellClasses.some((c: string | { name: string }) => {
          const classStr = (typeof c === 'string' ? c : c.name).toLowerCase().trim();
          const normalizedClass = classStr.replace(/\s+spells?$/i, '');
          return normalizedClass.includes(className) || 
                 normalizedClass.includes(classSlug) ||
                 className.includes(normalizedClass) ||
                 classSlug.includes(normalizedClass);
        });
        
        if (!matchesClass) return false;
        
        const spellLevel = typeof spell.level === 'string' ? 
          (spell.level.toLowerCase() === 'cantrip' ? 0 : parseInt(spell.level) || 0) : 
          spell.level;
        
        if (halfCasterClasses.includes(classSlug)) {
          const hasCantripsForClass = classSlug === 'artificer';
          if (spellLevel === 0 && !hasCantripsForClass) return false;
          if (spellLevel === 0) return true;
          const maxLevel = getMaxSpellLevelForHalfCaster(draftLevel);
          return maxLevel > 0 && spellLevel <= maxLevel;
        }
        
        if (pactCasterClasses.includes(classSlug)) {
          if (spellLevel === 0) return true;
          const maxLevel = getMaxSpellLevelForPactCaster(draftLevel);
          return spellLevel <= maxLevel;
        }
        
        if (spellLevel === 0) return true;
        
        const maxLevel = getMaxSpellLevelForFullCaster(draftLevel);
        return spellLevel <= maxLevel;
      });
    },
    enabled: !!draft.dndClass && isSpellcaster,
  });

  const createCharacterMutation = useMutation({
    mutationFn: createCharacter,
    onSuccess: (character) => {
      toast({
        title: "Character Created!",
        description: `${character.name} is ready for adventure.`,
      });
      queryClient.invalidateQueries({ queryKey: ['characters'] });
      setLocation("/characters");
    },
    onError: (error) => {
      if (isUnauthorizedError(error as Error)) {
        toast({
          title: "Session Expired",
          description: "Please sign in again.",
          variant: "destructive",
        });
        setTimeout(() => {
          window.location.href = "/api/login";
        }, 500);
        return;
      }
      const errorMessage = (error as any)?.message || "Failed to create character. Please try again.";
      toast({
        title: "Error",
        description: errorMessage.includes("5 characters") ? errorMessage : "Failed to create character. Please try again.",
        variant: "destructive",
      });
    },
  });

  const updateDraft = (updates: Partial<CharacterDraft>) => {
    setDraft(prev => ({ ...prev, ...updates }));
  };

  // Generate unique ID for inventory items
  const generateItemId = () => `item_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

  // Add item to inventory
  const addToInventory = (item: Partial<InventoryItem>) => {
    const newItem: InventoryItem = {
      id: generateItemId(),
      name: item.name || "Unknown Item",
      category: item.category || "other",
      weight: item.weight || 0,
      quantity: item.quantity || 1,
      equipped: false,
      attuned: false,
      isFocus: item.isFocus || false,
      requiresAttunement: item.requiresAttunement || false,
      description: item.description,
      properties: item.properties,
      damage: item.damage,
      acBonus: item.acBonus,
      magicBonus: item.magicBonus,
      statModifiers: item.statModifiers,
      saveBonus: item.saveBonus,
      slot: item.slot,
    };
    setDraft(prev => ({
      ...prev,
      inventory: [...prev.inventory, newItem]
    }));
    return newItem.id;
  };

  // Remove item from inventory
  const removeFromInventory = (itemId: string) => {
    setDraft(prev => {
      const item = prev.inventory.find(i => i.id === itemId);
      const updates: Partial<CharacterDraft> = {
        inventory: prev.inventory.filter(i => i.id !== itemId)
      };
      
      // If item was equipped/attuned, unequip/unattune it
      if (item) {
        if (prev.equippedArmor === itemId) updates.equippedArmor = null;
        if (prev.equippedShield === itemId) updates.equippedShield = null;
        if (prev.mainHandWeapon === itemId) updates.mainHandWeapon = null;
        if (prev.offHandWeapon === itemId) updates.offHandWeapon = null;
        if (prev.attunedItems.includes(itemId)) {
          updates.attunedItems = prev.attunedItems.filter(id => id !== itemId);
        }
      }
      
      return { ...prev, ...updates };
    });
  };

  // Equip armor (auto-unequips previous armor)
  const equipArmor = (itemId: string) => {
    setDraft(prev => {
      const item = prev.inventory.find(i => i.id === itemId);
      if (!item || item.category !== 'armor') return prev;
      
      // Update the inventory to mark this item as equipped and others as not
      const updatedInventory = prev.inventory.map(i => ({
        ...i,
        equipped: i.id === itemId ? true : (i.category === 'armor' ? false : i.equipped)
      }));
      
      return {
        ...prev,
        inventory: updatedInventory,
        equippedArmor: itemId
      };
    });
  };

  // Unequip armor
  const unequipArmor = () => {
    setDraft(prev => ({
      ...prev,
      inventory: prev.inventory.map(i => ({
        ...i,
        equipped: i.id === prev.equippedArmor ? false : i.equipped
      })),
      equippedArmor: null
    }));
  };

  // Equip shield (auto-unequips previous shield)
  const equipShield = (itemId: string) => {
    setDraft(prev => {
      const item = prev.inventory.find(i => i.id === itemId);
      if (!item || item.category !== 'shield') return prev;
      
      const updatedInventory = prev.inventory.map(i => ({
        ...i,
        equipped: i.id === itemId ? true : (i.category === 'shield' ? false : i.equipped)
      }));
      
      return {
        ...prev,
        inventory: updatedInventory,
        equippedShield: itemId
      };
    });
  };

  // Unequip shield
  const unequipShield = () => {
    setDraft(prev => ({
      ...prev,
      inventory: prev.inventory.map(i => ({
        ...i,
        equipped: i.id === prev.equippedShield ? false : i.equipped
      })),
      equippedShield: null
    }));
  };

  // Wield weapon in main hand
  const wieldMainHand = (itemId: string) => {
    setDraft(prev => {
      const item = prev.inventory.find(i => i.id === itemId);
      if (!item || item.category !== 'weapon') return prev;
      
      const updatedInventory = prev.inventory.map(i => ({
        ...i,
        equipped: i.id === itemId ? true : (i.id === prev.mainHandWeapon ? false : i.equipped)
      }));
      
      return {
        ...prev,
        inventory: updatedInventory,
        mainHandWeapon: itemId
      };
    });
  };

  // Wield weapon in off hand
  const wieldOffHand = (itemId: string) => {
    setDraft(prev => {
      const item = prev.inventory.find(i => i.id === itemId);
      if (!item || item.category !== 'weapon') return prev;
      
      const updatedInventory = prev.inventory.map(i => ({
        ...i,
        equipped: i.id === itemId ? true : (i.id === prev.offHandWeapon ? false : i.equipped)
      }));
      
      return {
        ...prev,
        inventory: updatedInventory,
        offHandWeapon: itemId
      };
    });
  };

  // Sheathe weapon (unequip from hands)
  const sheatheWeapon = (hand: 'main' | 'off') => {
    setDraft(prev => {
      const itemId = hand === 'main' ? prev.mainHandWeapon : prev.offHandWeapon;
      if (!itemId) return prev;
      
      return {
        ...prev,
        inventory: prev.inventory.map(i => ({
          ...i,
          equipped: i.id === itemId ? false : i.equipped
        })),
        [hand === 'main' ? 'mainHandWeapon' : 'offHandWeapon']: null
      };
    });
  };

  // Attune to magic item (max 3 normally)
  const attuneItem = (itemId: string) => {
    setDraft(prev => {
      const item = prev.inventory.find(i => i.id === itemId);
      if (!item || !item.requiresAttunement) return prev;
      if (prev.attunedItems.includes(itemId)) return prev;
      if (prev.attunedItems.length >= MAX_ATTUNEMENT_SLOTS) {
        toast({
          title: "Attunement Limit Reached",
          description: `You can only attune to ${MAX_ATTUNEMENT_SLOTS} items. Unattune from another item first.`,
          variant: "destructive"
        });
        return prev;
      }
      
      const updatedInventory = prev.inventory.map(i => ({
        ...i,
        attuned: i.id === itemId ? true : i.attuned,
        equipped: i.id === itemId ? true : i.equipped
      }));
      
      return {
        ...prev,
        inventory: updatedInventory,
        attunedItems: [...prev.attunedItems, itemId]
      };
    });
  };

  // Break attunement
  const unattuneItem = (itemId: string) => {
    setDraft(prev => ({
      ...prev,
      inventory: prev.inventory.map(i => ({
        ...i,
        attuned: i.id === itemId ? false : i.attuned
      })),
      attunedItems: prev.attunedItems.filter(id => id !== itemId)
    }));
  };

  // Toggle equipment on/off for general items
  const toggleEquipped = (itemId: string) => {
    setDraft(prev => ({
      ...prev,
      inventory: prev.inventory.map(i => ({
        ...i,
        equipped: i.id === itemId ? !i.equipped : i.equipped
      }))
    }));
  };

  // Get effective stats after magic item modifiers
  const getEffectiveStats = () => {
    let stats = {
      str: draft.str,
      dex: draft.dex,
      con: draft.con,
      int: draft.int,
      wis: draft.wis,
      cha: draft.cha
    };
    
    // Apply stat modifiers from attuned items
    draft.inventory
      .filter(item => item.attuned && item.statModifiers)
      .forEach(item => {
        item.statModifiers?.forEach(mod => {
          const statKey = mod.stat as keyof typeof stats;
          if (statKey in stats) {
            // "Set to X" type items (like Amulet of Health) - use the value directly if higher
            stats[statKey] = Math.max(stats[statKey], mod.value);
          }
        });
      });
    
    return stats;
  };

  // Get total AC bonus from magic items
  const getMagicACBonus = () => {
    return draft.inventory
      .filter(item => (item.equipped || item.attuned) && item.acBonus)
      .reduce((total, item) => total + (item.acBonus || 0), 0);
  };

  // Get total save bonus from magic items
  const getMagicSaveBonus = () => {
    return draft.inventory
      .filter(item => item.attuned && item.saveBonus)
      .reduce((total, item) => total + (item.saveBonus || 0), 0);
  };

  // Check if character has a spellcasting focus equipped
  const hasSpellcastingFocus = () => {
    return draft.inventory.some(item => item.isFocus && (item.equipped || item.category === 'gear'));
  };

  // Get armor proficiency status for current armor - considers both selectedArmor and equipped inventory armor
  const getArmorProficiencyStatus = () => {
    // First check equipped armor from inventory, then fall back to selectedArmor
    const equippedArmorItem = draft.equippedArmor 
      ? draft.inventory.find(i => i.id === draft.equippedArmor)
      : null;
    const activeArmorName = equippedArmorItem?.name || draft.selectedArmor;
    
    const armor = findArmorByName(activeArmorName);
    if (!armor || armor.type === 'none') return { isProficient: true, type: 'none' };
    
    const classProfArmor = (draft.dndClass?.prof_armor || '').toLowerCase();
    const raceSlug = draft.race?.slug?.toLowerCase() || '';
    const subraceSlug = draft.subrace?.toLowerCase().replace(/\s+/g, '-') || '';
    const racialArmor = RACIAL_ARMOR_PROFICIENCIES[raceSlug] || RACIAL_ARMOR_PROFICIENCIES[subraceSlug] || [];
    
    let isProficient = false;
    if (armor.type === 'light' && (classProfArmor.includes('light') || racialArmor.includes('light'))) {
      isProficient = true;
    } else if (armor.type === 'medium' && (classProfArmor.includes('medium') || racialArmor.includes('medium'))) {
      isProficient = true;
    } else if (armor.type === 'heavy' && classProfArmor.includes('heavy')) {
      isProficient = true;
    }
    
    return { isProficient, type: armor.type };
  };

  // Check heavy armor strength requirement - considers both selectedArmor and equipped inventory armor
  const getArmorStrengthPenalty = () => {
    // First check equipped armor from inventory, then fall back to selectedArmor
    const equippedArmorItem = draft.equippedArmor 
      ? draft.inventory.find(i => i.id === draft.equippedArmor)
      : null;
    const activeArmorName = equippedArmorItem?.name || draft.selectedArmor;
    
    const armor = findArmorByName(activeArmorName);
    if (!armor || armor.strReq === 0) return 0;
    
    const effectiveStats = getEffectiveStats();
    if (effectiveStats.str < armor.strReq) {
      return 10; // Speed reduced by 10 ft
    }
    return 0;
  };

  const getMod = (score: number) => {
    const mod = Math.floor((score - 10) / 2);
    return mod >= 0 ? `+${mod}` : `${mod}`;
  };

  const getPointBuyTotal = () => {
    return Object.entries({ str: draft.str, dex: draft.dex, con: draft.con, int: draft.int, wis: draft.wis, cha: draft.cha })
      .reduce((total, [_, val]) => total + (POINT_BUY_COSTS[val] || 0), 0);
  };

  // Check if increasing an ability score would exceed the point budget
  const canIncreaseAbility = (ability: string) => {
    const currentVal = draft[ability as keyof CharacterDraft] as number;
    if (currentVal >= 18) return false; // Max score
    
    const currentTotal = getPointBuyTotal();
    const currentCost = POINT_BUY_COSTS[currentVal] || 0;
    const newCost = POINT_BUY_COSTS[currentVal + 1] || 0;
    const costDifference = newCost - currentCost;
    
    return (currentTotal + costDifference) <= POINT_BUY_BUDGET;
  };

  // Get remaining points available
  const getPointsRemaining = () => {
    return POINT_BUY_BUDGET - getPointBuyTotal();
  };

  const assignStandardArray = (ability: string, value: number) => {
    const newAssignments = { ...standardArrayAssignments };
    Object.keys(newAssignments).forEach(key => {
      if (newAssignments[key] === value) delete newAssignments[key];
    });
    newAssignments[ability] = value;
    setStandardArrayAssignments(newAssignments);
    
    const stats = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
    Object.entries(newAssignments).forEach(([key, val]) => {
      stats[key as keyof typeof stats] = val;
    });
    updateDraft(stats);
  };

  const handleSave = () => {
    if (!draft.name || !draft.race || !draft.dndClass) {
      toast({ title: "Incomplete", description: "Please complete all required steps.", variant: "destructive" });
      return;
    }
    // Check if dragonborn requires draconic ancestry
    if (draft.race.slug === 'dragonborn' && !draft.draconicAncestry) {
      toast({ title: "Incomplete", description: "Please select your Draconic Ancestry.", variant: "destructive" });
      return;
    }
    
    // Build starting inventory from selected equipment
    const startingInventory: Array<{
      id: string;
      name: string;
      type: string;
      weight: number;
      quantity: number;
      equipped?: boolean;
      damage?: string;
      description?: string;
    }> = [];
    const equipment: Record<string, any> = {};
    
    // Add selected weapon
    if (draft.selectedWeapon) {
      const allWeapons = [...SIMPLE_WEAPONS, ...MARTIAL_WEAPONS];
      const weaponData = allWeapons.find(w => w.name === draft.selectedWeapon);
      if (weaponData) {
        const weaponItem = {
          id: `weapon_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          name: weaponData.name,
          type: 'weapon',
          weight: weaponData.weight,
          quantity: 1,
          equipped: true,
          damage: weaponData.damage,
          description: weaponData.properties,
        };
        startingInventory.push(weaponItem);
        equipment.mainHandWeapon = weaponItem.name;
      }
    }
    
    // Add selected armor
    if (draft.selectedArmor && draft.selectedArmor !== 'No Armor') {
      const armorData = ARMOR_OPTIONS.find(a => a.name === draft.selectedArmor);
      if (armorData) {
        const armorItem = {
          id: `armor_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          name: armorData.name,
          type: 'armor',
          weight: armorData.weight,
          quantity: 1,
          equipped: true,
          description: `AC: ${armorData.ac}`,
        };
        startingInventory.push(armorItem);
        equipment.equippedArmor = armorItem.name;
      }
    }
    
    // Add shield if selected
    if (draft.hasShield) {
      const shieldItem = {
        id: `shield_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        name: 'Shield',
        type: 'armor',
        weight: SHIELD_WEIGHT,
        quantity: 1,
        equipped: true,
        description: '+2 AC',
      };
      startingInventory.push(shieldItem);
      equipment.equippedShield = 'Shield';
    }
    
    // Add gear pack
    if (draft.selectedGear) {
      const gearPack = GEAR_PACKS.find(g => g.name === draft.selectedGear);
      if (gearPack) {
        const gearItem = {
          id: `gear_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          name: gearPack.name,
          type: 'gear',
          weight: gearPack.weight,
          quantity: 1,
          equipped: false,
          description: gearPack.contents,
        };
        startingInventory.push(gearItem);
      }
    }
    
    // Build character features array
    const features: Array<{
      id: string;
      name: string;
      source: string;
      level?: number;
      description: string;
      isPassive: boolean;
      combatAction?: boolean;
      actionType?: string;
    }> = [];
    
    // Parse racial traits from race description
    if (draft.race && draft.race.traits) {
      const traitLines = draft.race.traits.split(/\n\n+|\*\*\*/).filter(Boolean);
      for (const trait of traitLines) {
        const match = trait.match(/^\*?\*?([^*.]+?)\*?\*?[.:]?\s*([\s\S]+)$/);
        if (match) {
          const traitName = match[1].trim().replace(/^\*+|\*+$/g, '').trim();
          const traitDesc = match[2].trim();
          if (traitName && traitDesc && traitName.length < 50) {
            features.push({
              id: `race_${traitName.toLowerCase().replace(/\s+/g, '_')}_${Date.now()}`,
              name: traitName,
              source: 'race',
              description: traitDesc.slice(0, 500),
              isPassive: true,
            });
          }
        }
      }
      
      // Also add common racial traits based on race name
      const raceName = draft.race.name.toLowerCase();
      const subraceStr = draft.subrace || '';
      
      // Add known racial features based on race
      const knownRacialFeatures: Record<string, Array<{ name: string; desc: string; passive: boolean }>> = {
        'elf': [
          { name: 'Darkvision', desc: 'You can see in dim light within 60 feet as if it were bright light, and in darkness as if it were dim light.', passive: true },
          { name: 'Fey Ancestry', desc: 'You have advantage on saving throws against being charmed, and magic cannot put you to sleep.', passive: true },
          { name: 'Trance', desc: 'Elves do not sleep. Instead they meditate deeply for 4 hours a day.', passive: true },
        ],
        'dwarf': [
          { name: 'Darkvision', desc: 'You can see in dim light within 60 feet as if it were bright light, and in darkness as if it were dim light.', passive: true },
          { name: 'Dwarven Resilience', desc: 'You have advantage on saving throws against poison, and you have resistance against poison damage.', passive: true },
          { name: 'Stonecunning', desc: 'Whenever you make a History check related to the origin of stonework, you are considered proficient and add double your proficiency bonus.', passive: true },
        ],
        'halfling': [
          { name: 'Lucky', desc: 'When you roll a 1 on an attack roll, ability check, or saving throw, you can reroll the die and must use the new roll.', passive: true },
          { name: 'Brave', desc: 'You have advantage on saving throws against being frightened.', passive: true },
          { name: 'Halfling Nimbleness', desc: 'You can move through the space of any creature that is of a size larger than yours.', passive: true },
        ],
        'human': [
          { name: 'Versatile', desc: 'Humans gain +1 to all ability scores and proficiency in one skill of their choice.', passive: true },
        ],
        'dragonborn': [
          { name: 'Breath Weapon', desc: 'You can use your action to exhale destructive energy based on your draconic ancestry.', passive: false },
          { name: 'Damage Resistance', desc: 'You have resistance to the damage type associated with your draconic ancestry.', passive: true },
        ],
        'gnome': [
          { name: 'Darkvision', desc: 'You can see in dim light within 60 feet as if it were bright light, and in darkness as if it were dim light.', passive: true },
          { name: 'Gnome Cunning', desc: 'You have advantage on all Intelligence, Wisdom, and Charisma saving throws against magic.', passive: true },
        ],
        'half-elf': [
          { name: 'Darkvision', desc: 'You can see in dim light within 60 feet as if it were bright light, and in darkness as if it were dim light.', passive: true },
          { name: 'Fey Ancestry', desc: 'You have advantage on saving throws against being charmed, and magic cannot put you to sleep.', passive: true },
          { name: 'Skill Versatility', desc: 'You gain proficiency in two skills of your choice.', passive: true },
        ],
        'half-orc': [
          { name: 'Darkvision', desc: 'You can see in dim light within 60 feet as if it were bright light, and in darkness as if it were dim light.', passive: true },
          { name: 'Relentless Endurance', desc: 'When you are reduced to 0 HP but not killed, you can drop to 1 HP instead. Once per long rest.', passive: false },
          { name: 'Savage Attacks', desc: 'When you score a critical hit with a melee weapon attack, you can roll one of the weapon\'s damage dice one additional time.', passive: true },
        ],
        'tiefling': [
          { name: 'Darkvision', desc: 'You can see in dim light within 60 feet as if it were bright light, and in darkness as if it were dim light.', passive: true },
          { name: 'Hellish Resistance', desc: 'You have resistance to fire damage.', passive: true },
          { name: 'Infernal Legacy', desc: 'You know the thaumaturgy cantrip. At 3rd level you can cast hellish rebuke once per long rest.', passive: false },
        ],
      };
      
      // Add known racial features if race found
      for (const [raceKey, raceFeatures] of Object.entries(knownRacialFeatures)) {
        if (raceName.includes(raceKey) || raceKey.includes(raceName)) {
          for (const feat of raceFeatures) {
            if (!features.some(f => f.name.toLowerCase() === feat.name.toLowerCase())) {
              features.push({
                id: `race_${feat.name.toLowerCase().replace(/\s+/g, '_')}_${Date.now()}`,
                name: feat.name,
                source: 'race',
                description: feat.desc,
                isPassive: feat.passive,
                combatAction: !feat.passive,
              });
            }
          }
          break;
        }
      }
    }
    
    // Add dragonborn ancestry if selected
    if (draft.draconicAncestry) {
      const ancestry = DRACONIC_ANCESTRY.find(d => d.dragon === draft.draconicAncestry);
      if (ancestry) {
        features.push({
          id: `race_draconic_ancestry_${Date.now()}`,
          name: `${ancestry.dragon} Dragon Ancestry`,
          source: 'race',
          description: `Your breath weapon deals ${ancestry.damageType} damage (${ancestry.breathWeapon}). You have resistance to ${ancestry.damageType} damage.`,
          isPassive: true,
        });
      }
    }
    
    // Parse class features from class description
    if (draft.dndClass) {
      const className = draft.dndClass.name.toLowerCase();
      const characterLevel = draft.level || 1;
      
      // Common class features at level 1
      const classFeatures: Record<string, Array<{ name: string; desc: string; level: number; passive: boolean; action?: string }>> = {
        'barbarian': [
          { name: 'Rage', desc: 'In battle, you fight with primal ferocity. Bonus action to enter rage for +2 damage, resistance to physical damage, advantage on STR checks.', level: 1, passive: false, action: 'bonus' },
          { name: 'Unarmored Defense', desc: 'While not wearing armor, your AC equals 10 + DEX modifier + CON modifier. You can use a shield.', level: 1, passive: true },
        ],
        'bard': [
          { name: 'Bardic Inspiration', desc: 'You can inspire others with your words or music. As a bonus action, give one creature a Bardic Inspiration die (d6).', level: 1, passive: false, action: 'bonus' },
          { name: 'Spellcasting', desc: 'You have learned to cast spells using your charisma. Spell save DC = 8 + proficiency + CHA modifier.', level: 1, passive: true },
        ],
        'cleric': [
          { name: 'Spellcasting', desc: 'As a conduit for divine power, you can cast cleric spells. Spell save DC = 8 + proficiency + WIS modifier.', level: 1, passive: true },
          { name: 'Divine Domain', desc: 'Choose a domain related to your deity. Your domain grants domain spells and features.', level: 1, passive: true },
        ],
        'druid': [
          { name: 'Druidic', desc: 'You know Druidic, the secret language of druids. You can speak and leave hidden messages in Druidic.', level: 1, passive: true },
          { name: 'Spellcasting', desc: 'Drawing on the divine essence of nature, you can cast druid spells. Spell save DC = 8 + proficiency + WIS modifier.', level: 1, passive: true },
        ],
        'fighter': [
          { name: 'Fighting Style', desc: 'You adopt a particular style of fighting as your specialty.', level: 1, passive: true },
          { name: 'Second Wind', desc: 'You have a limited well of stamina. Bonus action to regain 1d10 + fighter level HP. Once per short rest.', level: 1, passive: false, action: 'bonus' },
        ],
        'monk': [
          { name: 'Unarmored Defense', desc: 'While not wearing armor or shield, your AC equals 10 + DEX modifier + WIS modifier.', level: 1, passive: true },
          { name: 'Martial Arts', desc: 'You can use DEX instead of STR for monk weapons and unarmed strikes. Your unarmed strike uses a d4 damage die.', level: 1, passive: true },
        ],
        'paladin': [
          { name: 'Divine Sense', desc: 'As an action, you can detect celestials, fiends, and undead within 60 feet.', level: 1, passive: false, action: 'action' },
          { name: 'Lay on Hands', desc: 'You have a pool of healing power equal to 5 x paladin level. As an action, restore HP from this pool.', level: 1, passive: false, action: 'action' },
        ],
        'ranger': [
          { name: 'Favored Enemy', desc: 'You have significant experience studying, tracking, hunting, and even talking to a certain type of enemy.', level: 1, passive: true },
          { name: 'Natural Explorer', desc: 'You are adept at traveling and surviving in the wilderness.', level: 1, passive: true },
        ],
        'rogue': [
          { name: 'Expertise', desc: 'Choose two of your skill proficiencies. Your proficiency bonus is doubled for ability checks using those skills.', level: 1, passive: true },
          { name: 'Sneak Attack', desc: 'Once per turn, deal extra 1d6 damage when you have advantage or an ally within 5 ft of the target.', level: 1, passive: true },
          { name: 'Thieves\' Cant', desc: 'A secret mix of dialect, jargon, and code that allows you to hide messages in seemingly normal conversation.', level: 1, passive: true },
        ],
        'sorcerer': [
          { name: 'Spellcasting', desc: 'An event in your past left a mark of arcane power. Spell save DC = 8 + proficiency + CHA modifier.', level: 1, passive: true },
          { name: 'Sorcerous Origin', desc: 'Choose a sorcerous origin that describes the source of your innate magical power.', level: 1, passive: true },
        ],
        'warlock': [
          { name: 'Otherworldly Patron', desc: 'You have struck a bargain with an otherworldly being of your choice.', level: 1, passive: true },
          { name: 'Pact Magic', desc: 'You can cast warlock spells using spell slots that recharge on a short rest.', level: 1, passive: true },
        ],
        'wizard': [
          { name: 'Spellcasting', desc: 'As a student of arcane magic, you have a spellbook. Spell save DC = 8 + proficiency + INT modifier.', level: 1, passive: true },
          { name: 'Arcane Recovery', desc: 'Once per day during a short rest, recover spell slots with combined level up to half your wizard level (rounded up).', level: 1, passive: false },
        ],
      };
      
      // Add class features
      for (const [classKey, classFeatList] of Object.entries(classFeatures)) {
        if (className.includes(classKey)) {
          for (const feat of classFeatList) {
            if (feat.level <= characterLevel) {
              features.push({
                id: `class_${feat.name.toLowerCase().replace(/\s+/g, '_')}_${Date.now()}`,
                name: feat.name,
                source: 'class',
                level: feat.level,
                description: feat.desc,
                isPassive: feat.passive,
                combatAction: !feat.passive,
                actionType: feat.action,
              });
            }
          }
          break;
        }
      }
    }
    
    // Add subclass features
    if (draft.selectedSubclass) {
      features.push({
        id: `subclass_${draft.selectedSubclass.slug}_${Date.now()}`,
        name: draft.selectedSubclass.name,
        source: 'subclass',
        level: 1,
        description: draft.selectedSubclass.desc?.slice(0, 500) || `You have chosen the ${draft.selectedSubclass.name} path.`,
        isPassive: true,
      });
      
      // Add subclass choice if applicable
      if (draft.subclassChoice) {
        features.push({
          id: `subclass_choice_${Date.now()}`,
          name: draft.subclassChoice,
          source: 'subclass',
          level: 1,
          description: `Your chosen specialization within ${draft.selectedSubclass.name}.`,
          isPassive: true,
        });
      }
    }
    
    // Add background feature
    if (draft.background && draft.background.feature) {
      features.push({
        id: `background_${draft.background.slug}_${Date.now()}`,
        name: draft.background.feature,
        source: 'background',
        description: draft.background.feature_desc || `Feature from the ${draft.background.name} background.`,
        isPassive: true,
      });
    }
    
    // Build skills object with background skills included
    const backgroundSlug = draft.background?.slug?.toLowerCase() || '';
    const backgroundSkills = BACKGROUND_SKILLS[backgroundSlug] || [];
    const finalSkills: Record<string, { proficient: boolean; expertise: boolean }> = {};
    
    // Add all skills from draft
    Object.entries(draft.skills).forEach(([skillId, skill]) => {
      if (skill.proficient) {
        finalSkills[skillId] = { proficient: true, expertise: skill.expertise || false };
      }
    });
    
    // Ensure background skills are included
    backgroundSkills.forEach(skillId => {
      finalSkills[skillId] = { proficient: true, expertise: false };
    });
    
    // Build spells data for spellcasting classes
    const classSlug = draft.dndClass.slug.toLowerCase();
    const spellcastingInfo = getSpellcastingInfo(classSlug);
    let spellsData = {};
    
    if (spellcastingInfo) {
      // For known casters (bard, sorcerer, warlock, ranger), selected spells are both known and prepared
      // For prepared casters (wizard, cleric, druid, paladin), selected spells are the prepared ones
      const knownSpells = spellcastingInfo.type === 'known' ? draft.selectedSpells : draft.selectedSpells;
      const preparedSpells = draft.selectedSpells;
      
      spellsData = buildSpellsData(
        classSlug,
        draft.level,
        draft.selectedCantrips,
        knownSpells,
        preparedSpells
      );
    }
    
    // Build ability score breakdown for transparency
    const raceName = draft.subrace || draft.race.slug || draft.race.name;
    const racialBonuses = getRacialAbilityScoreBonuses(raceName);
    
    // Calculate base scores (current value - racial bonus)
    // Note: At character creation, abilities include racial bonuses
    const abilityBreakdown = {
      str: { base: draft.str - (racialBonuses.str || 0), racial: racialBonuses.str || 0, asi: 0, magic: 0, other: 0 },
      dex: { base: draft.dex - (racialBonuses.dex || 0), racial: racialBonuses.dex || 0, asi: 0, magic: 0, other: 0 },
      con: { base: draft.con - (racialBonuses.con || 0), racial: racialBonuses.con || 0, asi: 0, magic: 0, other: 0 },
      int: { base: draft.int - (racialBonuses.int || 0), racial: racialBonuses.int || 0, asi: 0, magic: 0, other: 0 },
      wis: { base: draft.wis - (racialBonuses.wis || 0), racial: racialBonuses.wis || 0, asi: 0, magic: 0, other: 0 },
      cha: { base: draft.cha - (racialBonuses.cha || 0), racial: racialBonuses.cha || 0, asi: 0, magic: 0, other: 0 },
      legacyImport: false,
      lastUpdated: new Date().toISOString(),
    };
    
    createCharacterMutation.mutate({
      name: draft.name,
      race: draft.race.slug,
      subrace: draft.subrace || null,
      draconicAncestry: draft.draconicAncestry || null,
      class: draft.dndClass.slug,
      subclass: draft.selectedSubclass?.slug || null,
      str: draft.str,
      dex: draft.dex,
      con: draft.con,
      int: draft.int,
      wis: draft.wis,
      cha: draft.cha,
      userId: null,
      inventory: startingInventory,
      equipment: equipment,
      coins: draft.coins,
      features: features,
      skills: finalSkills,
      background: draft.background?.slug || null,
      spells: spellsData,
      abilityBreakdown: abilityBreakdown,
    });
  };

  const canProceed = () => {
    switch (STEPS[step].id) {
      case 'name': return draft.name.length >= 2;
      case 'race': return draft.race !== null;
      case 'class': return draft.dndClass !== null;
      case 'background': return true;
      case 'abilities': return true;
      case 'skills': {
        const classSlug = draft.dndClass?.slug?.toLowerCase() || '';
        const classOptions = CLASS_SKILL_OPTIONS[classSlug];
        const requiredClassSkills = classOptions?.choose || 0;
        
        const backgroundSlug = draft.background?.slug?.toLowerCase() || '';
        const backgroundSkills = BACKGROUND_SKILLS[backgroundSlug] || [];
        
        const selectedClassSkills = Object.entries(draft.skills)
          .filter(([skillId, skill]) => skill.proficient && !backgroundSkills.includes(skillId))
          .length;
        
        return selectedClassSkills >= requiredClassSkills;
      }
      case 'review': return true;
      default: return true;
    }
  };

  return (
    <div className="min-h-screen flex bg-background">
      {/* Sidebar Navigation */}
      <div className="w-72 glass-dark border-r border-primary/20 p-6 flex flex-col">
        {/* Header with Home Button */}
        <div className="flex items-center justify-between mb-8">
          <h2 className="font-display text-2xl gradient-text text-glow-subtle">Character Builder</h2>
          <Link href="/">
            <Button variant="ghost" size="icon" className="hover:bg-primary/10 hover:text-primary" data-testid="button-home">
              <Home className="w-5 h-5" />
            </Button>
          </Link>
        </div>
        <nav className="space-y-2 flex-1">
          {STEPS.map((s, idx) => {
            const Icon = s.icon;
            const isActive = idx === step;
            const isCompleted = idx < step;
            const isAccessible = idx <= step;
            
            return (
              <button
                key={s.id}
                onClick={() => isAccessible && setStep(idx)}
                disabled={!isAccessible}
                data-testid={`nav-${s.id}`}
                className={`
                  w-full flex items-center gap-4 px-4 py-3 rounded-xl text-left transition-all duration-300
                  ${isActive ? 'bg-gradient-to-r from-primary/20 to-primary/5 border border-primary/40 glow-gold-sm' : ''}
                  ${isCompleted ? 'text-primary hover:bg-primary/10' : ''}
                  ${!isAccessible ? 'text-muted-foreground/40 cursor-not-allowed' : 'cursor-pointer hover:bg-white/5'}
                `}
              >
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold transition-all
                  ${isActive ? 'bg-primary text-primary-foreground glow-gold-sm' : ''}
                  ${isCompleted ? 'bg-primary/20 text-primary border border-primary/30' : ''}
                  ${!isActive && !isCompleted ? 'bg-muted/50 text-muted-foreground' : ''}
                `}>
                  {isCompleted ? <CheckCircle2 className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
                </div>
                <div className="flex flex-col">
                  <span className={`font-serif font-medium ${isActive ? 'text-primary' : ''}`}>{s.label}</span>
                  <span className="text-xs text-muted-foreground/60">Step {idx + 1}</span>
                </div>
              </button>
            );
          })}
        </nav>

        {/* Character Preview Card */}
        <div className="mt-auto pt-6 border-t border-primary/10">
          <div className="bg-gradient-to-br from-primary/10 to-transparent rounded-xl p-4 border border-primary/20">
            <div className="flex items-center gap-2 mb-3">
              <Sparkles className="w-4 h-4 text-primary" />
              <h3 className="text-sm font-bold text-primary">Character Preview</h3>
            </div>
            <div className="space-y-2">
              <p className="font-display text-lg text-glow-subtle">{draft.name || "Unnamed Hero"}</p>
              <div className="flex flex-wrap gap-2">
                {draft.race && <Badge variant="outline" className="border-primary/30 text-primary">{draft.race.name}</Badge>}
                {draft.dndClass && <Badge variant="outline" className="border-accent/30 text-accent">{draft.dndClass.name}</Badge>}
              </div>
              {draft.background && (
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  <BookOpen className="w-3 h-3" />
                  {draft.background.name}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <div className="flex-1 overflow-auto p-8">
          {/* Step 1: Name - Matching Race/Class parchment-light style */}
          {STEPS[step].id === 'name' && (
            <div className="max-w-2xl mx-auto space-y-6 animate-in fade-in">
              <div className="text-center mb-8">
                <h1 className="text-3xl font-display text-primary mb-2">Name Your Hero</h1>
                <p className="text-muted-foreground">Every legend begins with a name.</p>
              </div>
              
              <Card className="parchment-light rounded-xl overflow-hidden">
                <CardContent className="p-8 space-y-8">
                  {/* Character Name */}
                  <div>
                    <Label htmlFor="name" className="text-lg font-bold text-amber-900 block mb-4">Character Name</Label>
                    <Input 
                      id="name" 
                      data-testid="input-character-name"
                      value={draft.name}
                      onChange={(e) => updateDraft({ name: e.target.value })}
                      className="bg-amber-50/80 border-amber-300 font-display text-2xl h-14 text-center text-amber-900 placeholder:text-amber-500 focus:border-amber-600 focus:ring-amber-500/30"
                      placeholder="Enter your character's name..."
                    />
                  </div>
                  
                  {/* Gender Selection */}
                  <div>
                    <Label className="text-lg font-bold text-amber-900 block mb-4">Gender</Label>
                    <div className="flex gap-4 justify-center">
                      <div
                        data-testid="gender-male"
                        onClick={() => updateDraft({ gender: 'male' })}
                        className={`flex-1 max-w-[200px] p-6 rounded-xl border-2 cursor-pointer transition-all text-center
                          ${draft.gender === 'male' 
                            ? 'border-amber-600 bg-amber-100 ring-2 ring-amber-500/30' 
                            : 'border-amber-300 hover:border-amber-500 bg-amber-50/50'
                          }`}
                      >
                        <div className={`w-16 h-16 mx-auto mb-3 rounded-full flex items-center justify-center ${
                          draft.gender === 'male' ? 'bg-blue-200' : 'bg-blue-100'
                        }`}>
                          <User className={`w-8 h-8 ${draft.gender === 'male' ? 'text-blue-700' : 'text-blue-500'}`} />
                        </div>
                        <span className={`font-bold text-lg ${draft.gender === 'male' ? 'text-amber-900' : 'text-amber-700'}`}>
                          Male
                        </span>
                      </div>
                      <div
                        data-testid="gender-female"
                        onClick={() => updateDraft({ gender: 'female' })}
                        className={`flex-1 max-w-[200px] p-6 rounded-xl border-2 cursor-pointer transition-all text-center
                          ${draft.gender === 'female' 
                            ? 'border-amber-600 bg-amber-100 ring-2 ring-amber-500/30' 
                            : 'border-amber-300 hover:border-amber-500 bg-amber-50/50'
                          }`}
                      >
                        <div className={`w-16 h-16 mx-auto mb-3 rounded-full flex items-center justify-center ${
                          draft.gender === 'female' ? 'bg-pink-200' : 'bg-pink-100'
                        }`}>
                          <User className={`w-8 h-8 ${draft.gender === 'female' ? 'text-pink-700' : 'text-pink-500'}`} />
                        </div>
                        <span className={`font-bold text-lg ${draft.gender === 'female' ? 'text-amber-900' : 'text-amber-700'}`}>
                          Female
                        </span>
                      </div>
                    </div>
                  </div>
                  
                  {/* Starting Level and Alignment Row */}
                  <div className="grid grid-cols-2 gap-6">
                    {/* Starting Level */}
                    <div>
                      <Label className="text-lg font-bold text-amber-900 block mb-4">Starting Level</Label>
                      <Select
                        value={String(draft.level || 1)}
                        onValueChange={(value) => {
                          const newLevel = parseInt(value);
                          const hitDieMatch = draft.dndClass?.hit_dice?.match(/d(\d+)/);
                          const hitDie = hitDieMatch ? parseInt(hitDieMatch[1]) : 8;
                          const newRolls = newLevel > 1 ? generateHpRolls(hitDie, newLevel - 1) : [];
                          updateDraft({ level: newLevel, hpRolls: newRolls });
                        }}
                      >
                        <SelectTrigger 
                          data-testid="select-level"
                          className="bg-amber-50/80 border-amber-300 text-amber-900 h-12 text-lg font-bold"
                        >
                          <SelectValue placeholder="Select level" />
                        </SelectTrigger>
                        <SelectContent 
                          className="bg-amber-50 border-amber-300 max-h-60 overflow-y-auto"
                          position="popper"
                          sideOffset={4}
                        >
                          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20].map((lvl) => (
                            <SelectItem 
                              key={lvl} 
                              value={String(lvl)}
                              className="text-amber-900 hover:bg-amber-100 focus:bg-amber-100"
                            >
                              Level {lvl}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    
                    {/* Alignment */}
                    <div>
                      <Label className="text-lg font-bold text-amber-900 block mb-4">Alignment</Label>
                      <Select
                        value={draft.alignment || ''}
                        onValueChange={(value) => updateDraft({ alignment: value })}
                      >
                        <SelectTrigger 
                          data-testid="select-alignment"
                          className="bg-amber-50/80 border-amber-300 text-amber-900 h-12 text-lg"
                        >
                          <SelectValue placeholder="Select alignment" />
                        </SelectTrigger>
                        <SelectContent className="bg-amber-50 border-amber-300">
                          {[
                            { value: 'lawful-good', label: 'Lawful Good' },
                            { value: 'neutral-good', label: 'Neutral Good' },
                            { value: 'chaotic-good', label: 'Chaotic Good' },
                            { value: 'lawful-neutral', label: 'Lawful Neutral' },
                            { value: 'true-neutral', label: 'True Neutral' },
                            { value: 'chaotic-neutral', label: 'Chaotic Neutral' },
                            { value: 'lawful-evil', label: 'Lawful Evil' },
                            { value: 'neutral-evil', label: 'Neutral Evil' },
                            { value: 'chaotic-evil', label: 'Chaotic Evil' },
                          ].map((align) => (
                            <SelectItem 
                              key={align.value} 
                              value={align.value}
                              className="text-amber-900 hover:bg-amber-100 focus:bg-amber-100"
                            >
                              {align.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* Step 2: Race */}
          {STEPS[step].id === 'race' && (
            <div className="h-full flex flex-col animate-in fade-in">
              <div className="text-center mb-6">
                <h1 className="text-3xl font-display text-primary mb-2">Choose Your Race</h1>
                <p className="text-muted-foreground">Your ancestry shapes your abilities and traits.</p>
              </div>
              
              <div className="flex-1 flex gap-6 min-h-0">
                {/* Race List */}
                <div className="w-96 flex-shrink-0">
                  <ScrollArea className="h-[calc(100vh-280px)]">
                    {loadingRaces ? (
                      <div className="text-center py-8 text-muted-foreground">Loading races...</div>
                    ) : (
                      <div className="space-y-3 pr-4">
                        {races.map((race) => {
                          // Use the short description from the API
                          const shortDesc = race.shortDesc || race.desc?.slice(0, 100) || 'Select to view details';
                          
                          return (
                            <Card
                              key={race.slug}
                              data-testid={`race-${race.slug}`}
                              onClick={() => updateDraft({ race, subrace: "", draconicAncestry: "" })}
                              className={`selection-card p-4 cursor-pointer rounded-xl
                                ${draft.race?.slug === race.slug ? 'selected ring-2 ring-primary' : ''}
                              `}
                            >
                              <div className="flex gap-4 items-start">
                                <div className="w-20 h-20 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 border border-primary/30 flex items-center justify-center overflow-hidden shrink-0 shadow-md">
                                  <img src={getRaceImage(race.slug)!} alt={race.name} className="w-full h-full object-cover" />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center justify-between gap-2 mb-2">
                                    <h3 className="font-serif font-bold text-lg text-foreground">{race.name}</h3>
                                    <Badge className="text-xs bg-primary/20 text-primary border-0 px-2 py-1">
                                      {race.speed?.walk || 30}ft
                                    </Badge>
                                  </div>
                                  <p className="text-sm text-muted-foreground leading-relaxed">{shortDesc || 'Select to view details'}</p>
                                </div>
                              </div>
                            </Card>
                          );
                        })}
                      </div>
                    )}
                  </ScrollArea>
                </div>

                {/* Race Details */}
                <div className="flex-1 min-w-0">
                  {draft.race ? (
                    <ScrollArea className="h-[calc(100vh-280px)]">
                      <Card className="parchment-light rounded-xl">
                        <CardContent className="p-6 space-y-6">
                          <div className="flex gap-6">
                            <div className="w-32 h-32 rounded-xl bg-gradient-to-br from-amber-100 to-amber-50 border-2 border-primary/30 flex items-center justify-center overflow-hidden shrink-0 shadow-lg">
                              {getRaceImage(draft.race.slug) ? (
                                <img src={getRaceImage(draft.race.slug)!} alt={draft.race.name} className="w-full h-full object-cover" />
                              ) : (
                                <Users className="w-12 h-12 text-primary/40" />
                              )}
                            </div>
                            <div className="flex-1">
                              <h2 className="text-3xl font-display text-amber-900 mb-1">{draft.race.name}</h2>
                              <p className="text-sm italic text-amber-700/70">{draft.race.document__title || "SRD 5.1"}</p>
                              <p className="text-sm leading-relaxed mt-3 text-amber-900/80">{draft.race.desc}</p>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-4 text-sm">
                            <div className="flex items-start gap-2 p-3 bg-amber-100/50 rounded-lg">
                              <Sparkles className="w-4 h-4 text-amber-700 mt-0.5" />
                              <div>
                                <strong className="text-amber-900">Ability Scores</strong>
                                <p className="text-amber-800/70">{draft.race.asi_desc}</p>
                              </div>
                            </div>
                            <div className="flex items-start gap-2 p-3 bg-amber-100/50 rounded-lg">
                              <Footprints className="w-4 h-4 text-amber-700 mt-0.5" />
                              <div>
                                <strong className="text-amber-900">Speed</strong>
                                <p className="text-amber-800/70">{draft.race.speed_desc}</p>
                              </div>
                            </div>
                            <div className="flex items-start gap-2 p-3 bg-amber-100/50 rounded-lg">
                              <Eye className="w-4 h-4 text-amber-700 mt-0.5" />
                              <div>
                                <strong className="text-amber-900">Vision</strong>
                                <p className="text-amber-800/70">{draft.race.vision || "Normal"}</p>
                              </div>
                            </div>
                            <div className="flex items-start gap-2 p-3 bg-amber-100/50 rounded-lg">
                              <MessageSquare className="w-4 h-4 text-amber-700 mt-0.5" />
                              <div>
                                <strong className="text-amber-900">Languages</strong>
                                <p className="text-amber-800/70">{draft.race.languages}</p>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-start gap-2 p-3 bg-amber-100/50 rounded-lg">
                            <Users className="w-4 h-4 text-amber-700 mt-0.5" />
                            <div>
                              <strong className="text-amber-900">Size</strong>
                              <p className="text-amber-800/70">{draft.race.size}</p>
                            </div>
                          </div>

                          {draft.race.age && (
                            <div className="p-3 bg-amber-100/50 rounded-lg">
                              <strong className="text-sm text-amber-900">Age</strong>
                              <p className="text-sm text-amber-800/70">{draft.race.age}</p>
                            </div>
                          )}

                          {draft.race.traits && (
                            <Accordion type="single" collapsible className="bg-amber-100/30 rounded-lg">
                              <AccordionItem value="traits" className="border-amber-300/50">
                                <AccordionTrigger className="font-serif text-amber-900 px-3">Racial Traits</AccordionTrigger>
                                <AccordionContent className="px-3">
                                  <div className="text-sm whitespace-pre-wrap leading-relaxed text-amber-900/80">
                                    {draft.race.traits}
                                  </div>
                                </AccordionContent>
                              </AccordionItem>
                            </Accordion>
                          )}

                          {draft.race.subraces && draft.race.subraces.length > 0 && (
                            <div>
                              <Label className="font-serif text-lg mb-3 block text-amber-900">Choose Subrace</Label>
                              <RadioGroup 
                                value={draft.subrace} 
                                onValueChange={(val) => updateDraft({ subrace: val })}
                              >
                                {draft.race.subraces.map((sub) => (
                                  <div key={sub.slug} className="flex items-start space-x-3 p-3 rounded-lg border border-amber-300/50 hover:bg-amber-100/50 bg-amber-50/50">
                                    <RadioGroupItem value={sub.slug} id={sub.slug} className="border-amber-600" />
                                    <Label htmlFor={sub.slug} className="cursor-pointer flex-1">
                                      <span className="font-bold text-amber-900">{sub.name}</span>
                                      <p className="text-xs text-amber-800/70 mt-1">{sub.desc}</p>
                                    </Label>
                                  </div>
                                ))}
                              </RadioGroup>
                            </div>
                          )}

                          {/* Draconic Ancestry for Dragonborn */}
                          {draft.race.slug === 'dragonborn' && (
                            <div className="mt-4">
                              <Label className="font-serif text-lg mb-3 block text-amber-900">
                                Choose Draconic Ancestry <span className="text-red-600">*</span>
                              </Label>
                              <p className="text-sm text-amber-800/70 mb-3">
                                Your draconic ancestry determines your breath weapon type and damage resistance.
                              </p>
                              <RadioGroup 
                                value={draft.draconicAncestry} 
                                onValueChange={(val) => updateDraft({ draconicAncestry: val })}
                                data-testid="draconic-ancestry-select"
                              >
                                <div className="grid grid-cols-2 gap-2">
                                  {DRACONIC_ANCESTRY.map((ancestry) => (
                                    <div 
                                      key={ancestry.dragon} 
                                      className={`flex items-start space-x-3 p-3 rounded-lg border cursor-pointer transition-all
                                        ${draft.draconicAncestry === ancestry.dragon 
                                          ? 'border-primary bg-primary/10 ring-2 ring-primary/30' 
                                          : 'border-amber-300/50 hover:bg-amber-100/50 bg-amber-50/50'
                                        }`}
                                      onClick={() => updateDraft({ draconicAncestry: ancestry.dragon })}
                                    >
                                      <RadioGroupItem 
                                        value={ancestry.dragon} 
                                        id={`dragon-${ancestry.dragon}`} 
                                        className="border-amber-600 mt-1" 
                                      />
                                      <Label htmlFor={`dragon-${ancestry.dragon}`} className="cursor-pointer flex-1">
                                        <span className="font-bold text-amber-900">{ancestry.dragon} Dragon</span>
                                        <p className="text-xs text-amber-800/70 mt-1">
                                          <span className="font-semibold">Damage:</span> {ancestry.damageType}
                                        </p>
                                        <p className="text-xs text-amber-800/70">
                                          <span className="font-semibold">Breath:</span> {ancestry.breathWeapon}
                                        </p>
                                      </Label>
                                    </div>
                                  ))}
                                </div>
                              </RadioGroup>
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    </ScrollArea>
                  ) : (
                    <div className="h-full flex items-center justify-center text-muted-foreground">
                      Select a race to view details
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Step 3: Class */}
          {STEPS[step].id === 'class' && (
            <div className="h-full flex flex-col animate-in fade-in">
              <div className="text-center mb-6">
                <h1 className="text-3xl font-display text-primary mb-2">Choose Your Class</h1>
                <p className="text-muted-foreground">Your class defines your abilities and role in combat.</p>
              </div>
              
              <div className="flex-1 flex gap-6 min-h-0">
                {/* Class List */}
                <div className="w-96 flex-shrink-0">
                  <ScrollArea className="h-[calc(100vh-280px)]">
                    {loadingClasses ? (
                      <div className="text-center py-8 text-muted-foreground">Loading classes...</div>
                    ) : (
                      <div className="space-y-3 pr-4">
                        {classes.map((cls) => {
                          // Use the short description from the API
                          const shortDesc = cls.shortDesc || cls.desc?.slice(0, 100) || 'Select to view details';
                          // Get the custom icon for this class
                          const ClassIcon = CLASS_ICONS[cls.slug.toLowerCase()] || Sword;
                          
                          return (
                            <Card
                              key={cls.slug}
                              data-testid={`class-${cls.slug}`}
                              onClick={() => {
                                const hitDieMatch = cls.hit_dice?.match(/d(\d+)/);
                                const hitDie = hitDieMatch ? parseInt(hitDieMatch[1]) : 8;
                                const newRolls = (draft.level || 1) > 1 ? generateHpRolls(hitDie, (draft.level || 1) - 1) : [];
                                updateDraft({ dndClass: cls, selectedSubclass: null, selectedWeapon: "", selectedArmor: "", selectedGear: "", hasShield: false, hpRolls: newRolls });
                              }}
                              className={`selection-card p-4 cursor-pointer rounded-xl
                                ${draft.dndClass?.slug === cls.slug ? 'selected ring-2 ring-accent' : ''}
                              `}
                            >
                              <div className="flex gap-4 items-center">
                                <div className="w-20 h-20 rounded-xl bg-gradient-to-br from-accent/20 to-accent/5 border border-accent/30 flex items-center justify-center shrink-0 shadow-md">
                                  <ClassIcon className="w-10 h-10 text-accent" />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center justify-between gap-2 mb-1">
                                    <h3 className="font-serif font-bold text-lg text-foreground">{cls.name}</h3>
                                    <Badge className="text-xs bg-accent/20 text-accent border-0 px-2 py-1">
                                      <Heart className="w-3 h-3 mr-1" />
                                      {cls.hit_dice}
                                    </Badge>
                                  </div>
                                  <p className="text-sm text-muted-foreground leading-snug">{shortDesc}</p>
                                </div>
                              </div>
                            </Card>
                          );
                        })}
                      </div>
                    )}
                  </ScrollArea>
                </div>

                {/* Class Details - Polished Design */}
                <div className="flex-1 min-w-0">
                  {draft.dndClass ? (
                    <ScrollArea className="h-[calc(100vh-280px)]">
                      <Card className="parchment-light rounded-xl overflow-hidden">
                        <CardContent className="p-0">
                          {/* Class Header - Hero Style */}
                          <div className="bg-gradient-to-br from-amber-100 via-amber-50 to-orange-50 p-6 border-b border-amber-200">
                            <div className="flex gap-5">
                              <div className="w-24 h-24 rounded-2xl bg-gradient-to-br from-amber-200 to-amber-100 border-2 border-amber-300 flex items-center justify-center shadow-lg shrink-0">
                                {(() => {
                                  const DetailIcon = CLASS_ICONS[draft.dndClass!.slug.toLowerCase()] || Sword;
                                  return <DetailIcon className="w-12 h-12 text-amber-700" />;
                                })()}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-start justify-between gap-3">
                                  <div>
                                    <h2 className="text-2xl font-display text-amber-900">{draft.dndClass.name}</h2>
                                    <p className="text-xs text-amber-600 mt-0.5">{draft.dndClass.document__title || "System Reference Document"}</p>
                                  </div>
                                  <Badge className="bg-amber-700 text-white border-0 px-3 py-1 text-sm font-bold shrink-0">
                                    <Heart className="w-3.5 h-3.5 mr-1.5" />
                                    {draft.dndClass.hit_dice}
                                  </Badge>
                                </div>
                                <p className="text-sm leading-relaxed mt-3 text-amber-800">{draft.dndClass.desc}</p>
                              </div>
                            </div>
                          </div>
                          
                          <div className="p-6 space-y-5">
                            {/* Core Stats - Compact Grid */}
                            <div className="grid grid-cols-2 gap-3">
                              <div className="p-3 bg-gradient-to-br from-red-50 to-amber-50 rounded-xl border border-red-200/50">
                                <div className="flex items-center gap-2 mb-1">
                                  <Heart className="w-4 h-4 text-red-600" />
                                  <span className="text-xs font-bold text-red-800 uppercase tracking-wide">Hit Points</span>
                                </div>
                                <p className="text-sm text-red-900 font-medium">{draft.dndClass.hp_at_1st_level}</p>
                              </div>
                              <div className="p-3 bg-gradient-to-br from-purple-50 to-amber-50 rounded-xl border border-purple-200/50">
                                <div className="flex items-center gap-2 mb-1">
                                  <Sparkles className="w-4 h-4 text-purple-600" />
                                  <span className="text-xs font-bold text-purple-800 uppercase tracking-wide">Saving Throws</span>
                                </div>
                                <p className="text-sm text-purple-900 font-medium">{draft.dndClass.prof_saving_throws}</p>
                              </div>
                            </div>

                            {/* Proficiencies Section */}
                            <div className="space-y-3">
                              <h3 className="text-sm font-bold text-amber-900 uppercase tracking-wide flex items-center gap-2">
                                <div className="w-1.5 h-4 bg-amber-600 rounded-full"></div>
                                Proficiencies
                              </h3>
                              <div className="grid grid-cols-1 gap-2">
                                <div className="flex items-start gap-3 p-3 bg-amber-50/80 rounded-lg border border-amber-200/50">
                                  <Shield className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
                                  <div className="min-w-0">
                                    <span className="text-xs font-semibold text-amber-700 uppercase">Armor</span>
                                    <p className="text-sm text-amber-900">{draft.dndClass.prof_armor || "None"}</p>
                                  </div>
                                </div>
                                <div className="flex items-start gap-3 p-3 bg-amber-50/80 rounded-lg border border-amber-200/50">
                                  <Sword className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
                                  <div className="min-w-0">
                                    <span className="text-xs font-semibold text-amber-700 uppercase">Weapons</span>
                                    <p className="text-sm text-amber-900">{draft.dndClass.prof_weapons || "None"}</p>
                                  </div>
                                </div>
                                <div className="flex items-start gap-3 p-3 bg-amber-50/80 rounded-lg border border-amber-200/50">
                                  <BookOpen className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
                                  <div className="min-w-0">
                                    <span className="text-xs font-semibold text-amber-700 uppercase">Skills</span>
                                    <p className="text-sm text-amber-900">{draft.dndClass.prof_skills}</p>
                                  </div>
                                </div>
                              </div>
                            </div>
                            
                            {/* Spellcasting - Show early if applicable */}
                            {draft.dndClass.spellcasting_ability && (
                              <div className="p-3 bg-gradient-to-br from-indigo-50 to-purple-50 rounded-xl border border-indigo-200/50">
                                <div className="flex items-center gap-2 mb-1">
                                  <Wand2 className="w-4 h-4 text-indigo-600" />
                                  <span className="text-xs font-bold text-indigo-800 uppercase tracking-wide">Spellcasting Ability</span>
                                </div>
                                <p className="text-sm text-indigo-900 font-medium">{draft.dndClass.spellcasting_ability}</p>
                              </div>
                            )}

                            {/* Equipment & Class Table - Accordion Style */}
                            <Accordion type="multiple" defaultValue={["equipment"]} className="rounded-xl overflow-hidden border border-amber-200">
                            <AccordionItem value="equipment" className="border-amber-300/50">
                              <AccordionTrigger className="font-serif text-amber-900 px-3">Starting Equipment</AccordionTrigger>
                              <AccordionContent className="px-3 pb-4">
                                {(() => {
                                  const weapons = getAvailableWeapons(draft.dndClass?.prof_weapons || '', draft.race, draft.subrace);
                                  const armors = getAvailableArmor(draft.dndClass?.prof_armor || '', draft.race, draft.subrace);
                                  const shieldAllowed = canUseShield(draft.dndClass?.prof_armor || '', draft.race, draft.subrace);
                                  
                                  // Compute racial proficiency note
                                  const raceSlug = draft.race?.slug?.toLowerCase() || '';
                                  const subraceSlug = draft.subrace?.toLowerCase().replace(/\s+/g, '-') || '';
                                  const racialWeaponNote = RACIAL_WEAPON_PROFICIENCIES[raceSlug] || RACIAL_WEAPON_PROFICIENCIES[subraceSlug];
                                  const racialArmorNote = RACIAL_ARMOR_PROFICIENCIES[raceSlug] || RACIAL_ARMOR_PROFICIENCIES[subraceSlug];
                                  
                                  return (
                                    <div className="text-sm leading-relaxed text-amber-900/80 space-y-4">
                                      {/* Proficiency Sources */}
                                      {(racialWeaponNote || racialArmorNote) && (
                                        <div className="p-2 bg-amber-200/40 rounded-lg border border-amber-300/50 text-xs">
                                          <span className="font-medium text-amber-800">Racial Bonus: </span>
                                          <span className="text-amber-700">
                                            Your {draft.race?.name} heritage grants additional proficiencies
                                            {racialWeaponNote ? ` (${racialWeaponNote.join(', ')})` : ''}
                                            {racialArmorNote ? ` + ${racialArmorNote.join('/')} armor` : ''}
                                          </span>
                                        </div>
                                      )}
                                      
                                      {/* Weapon Selection */}
                                      <div className="space-y-2">
                                        <Label className="text-xs text-amber-700 font-medium flex items-center gap-2">
                                          <Sword className="w-3 h-3" />
                                          Weapon
                                        </Label>
                                        <p className="text-xs text-amber-600 -mt-1">
                                          Class: {draft.dndClass?.prof_weapons || 'Simple weapons'}
                                        </p>
                                        <Select
                                          value={draft.selectedWeapon}
                                          onValueChange={(value) => updateDraft({ selectedWeapon: value })}
                                        >
                                          <SelectTrigger 
                                            className="w-full bg-amber-50 border-amber-300 text-amber-900"
                                            data-testid="select-weapon"
                                          >
                                            <SelectValue placeholder="Choose a weapon..." />
                                          </SelectTrigger>
                                          <SelectContent className="bg-amber-50 border-amber-300 max-h-60 overflow-y-auto">
                                            {weapons.map((weapon) => (
                                              <SelectItem 
                                                key={weapon.name} 
                                                value={weapon.name}
                                                className="text-amber-900 focus:bg-amber-100"
                                              >
                                                <span className="font-medium">{weapon.name}</span>
                                                <span className="text-amber-700 ml-2 text-xs">({weapon.damage})</span>
                                              </SelectItem>
                                            ))}
                                          </SelectContent>
                                        </Select>
                                        {draft.selectedWeapon && (
                                          <p className="text-xs text-amber-600 italic">
                                            {weapons.find(w => w.name === draft.selectedWeapon)?.properties || ''}
                                          </p>
                                        )}
                                      </div>
                                      
                                      {/* Armor Selection */}
                                      <div className="space-y-2">
                                        <Label className="text-xs text-amber-700 font-medium flex items-center gap-2">
                                          <Shield className="w-3 h-3" />
                                          Armor
                                        </Label>
                                        <p className="text-xs text-amber-600 -mt-1">
                                          Class: {draft.dndClass?.prof_armor || 'No armor proficiency'}
                                        </p>
                                        <Select
                                          value={draft.selectedArmor}
                                          onValueChange={(value) => updateDraft({ selectedArmor: value })}
                                        >
                                          <SelectTrigger 
                                            className="w-full bg-amber-50 border-amber-300 text-amber-900"
                                            data-testid="select-armor"
                                          >
                                            <SelectValue placeholder="Choose armor..." />
                                          </SelectTrigger>
                                          <SelectContent className="bg-amber-50 border-amber-300 max-h-60 overflow-y-auto">
                                            {armors.map((armor) => (
                                              <SelectItem 
                                                key={armor.name} 
                                                value={armor.name}
                                                className="text-amber-900 focus:bg-amber-100"
                                              >
                                                <span className="font-medium">{armor.name}</span>
                                                <span className="text-amber-700 ml-2 text-xs">(AC: {armor.ac})</span>
                                              </SelectItem>
                                            ))}
                                          </SelectContent>
                                        </Select>
                                      </div>
                                      
                                      {/* Shield Option */}
                                      {shieldAllowed && (
                                        <div className="flex items-center gap-3 p-2 rounded-lg bg-amber-100/50">
                                          <Checkbox 
                                            id="shield-checkbox"
                                            checked={draft.hasShield}
                                            onCheckedChange={(checked) => updateDraft({ hasShield: checked === true })}
                                            className="border-amber-600 data-[state=checked]:bg-amber-700"
                                            data-testid="checkbox-shield"
                                          />
                                          <Label htmlFor="shield-checkbox" className="cursor-pointer text-amber-900 flex items-center gap-2">
                                            <Shield className="w-4 h-4" />
                                            Shield (+2 AC)
                                          </Label>
                                        </div>
                                      )}
                                      
                                      {/* Gear Pack Selection */}
                                      <div className="space-y-2">
                                        <Label className="text-xs text-amber-700 font-medium flex items-center gap-2">
                                          <BookOpen className="w-3 h-3" />
                                          Adventuring Gear
                                        </Label>
                                        <Select
                                          value={draft.selectedGear}
                                          onValueChange={(value) => updateDraft({ selectedGear: value })}
                                        >
                                          <SelectTrigger 
                                            className="w-full bg-amber-50 border-amber-300 text-amber-900"
                                            data-testid="select-gear"
                                          >
                                            <SelectValue placeholder="Choose a gear pack..." />
                                          </SelectTrigger>
                                          <SelectContent className="bg-amber-50 border-amber-300 max-h-60 overflow-y-auto">
                                            {GEAR_PACKS.map((pack) => (
                                              <SelectItem 
                                                key={pack.name} 
                                                value={pack.name}
                                                className="text-amber-900 focus:bg-amber-100"
                                              >
                                                {pack.name}
                                              </SelectItem>
                                            ))}
                                          </SelectContent>
                                        </Select>
                                        {draft.selectedGear && (
                                          <p className="text-xs text-amber-600 italic">
                                            {GEAR_PACKS.find(p => p.name === draft.selectedGear)?.contents || ''}
                                          </p>
                                        )}
                                      </div>
                                      
                                      {/* Equipment Summary */}
                                      {(draft.selectedWeapon || draft.selectedArmor || draft.selectedGear) && (
                                        <div className="mt-4 p-3 bg-amber-200/50 rounded-lg border border-amber-300">
                                          <p className="text-xs text-amber-700 font-bold mb-2">Your Equipment:</p>
                                          <div className="space-y-1 text-xs">
                                            {draft.selectedWeapon && (
                                              <div className="flex items-center gap-2">
                                                <Sword className="w-3 h-3 text-amber-600" />
                                                <span>{draft.selectedWeapon}</span>
                                              </div>
                                            )}
                                            {draft.selectedArmor && draft.selectedArmor !== 'No Armor' && (
                                              <div className="flex items-center gap-2">
                                                <Shield className="w-3 h-3 text-amber-600" />
                                                <span>{draft.selectedArmor}</span>
                                              </div>
                                            )}
                                            {draft.hasShield && (
                                              <div className="flex items-center gap-2">
                                                <Shield className="w-3 h-3 text-amber-600" />
                                                <span>Shield</span>
                                              </div>
                                            )}
                                            {draft.selectedGear && (
                                              <div className="flex items-center gap-2">
                                                <BookOpen className="w-3 h-3 text-amber-600" />
                                                <span>{draft.selectedGear}</span>
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })()}
                              </AccordionContent>
                            </AccordionItem>
                            
                            {/* Class Level Table */}
                            {draft.dndClass.parsedTable && draft.dndClass.parsedTable.headers.length > 0 && (
                              <AccordionItem value="class-table" className="border-amber-300/50">
                                <AccordionTrigger className="font-serif text-amber-900 px-3">Class Table</AccordionTrigger>
                                <AccordionContent className="px-3 pb-3">
                                  <div className="overflow-x-auto">
                                    <table className="w-full text-xs border-collapse">
                                      <thead>
                                        <tr className="bg-amber-200/50">
                                          {draft.dndClass.parsedTable.headers.map((header, i) => (
                                            <th key={i} className="border border-amber-300/50 px-2 py-1 text-left text-amber-900 font-bold">
                                              {header}
                                            </th>
                                          ))}
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {draft.dndClass.parsedTable.rows.map((row, rowIdx) => (
                                          <tr key={rowIdx} className={rowIdx % 2 === 0 ? 'bg-amber-50/50' : 'bg-amber-100/30'}>
                                            {row.map((cell, cellIdx) => (
                                              <td key={cellIdx} className="border border-amber-300/50 px-2 py-1 text-amber-800">
                                                {cell}
                                              </td>
                                            ))}
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                </AccordionContent>
                              </AccordionItem>
                            )}
                            </Accordion>

                            {/* Subclasses Section - Polished */}
                            {draft.dndClass.archetypes && draft.dndClass.archetypes.length > 0 && (
                              <div className="space-y-3">
                                <h3 className="text-sm font-bold text-amber-900 uppercase tracking-wide flex items-center gap-2">
                                  <div className="w-1.5 h-4 bg-amber-600 rounded-full"></div>
                                  {draft.dndClass.subtypes_name || "Subclasses"}
                                </h3>
                                <p className="text-xs text-amber-700 italic">Choose your specialization (selected at the appropriate level)</p>
                                <div className="grid grid-cols-2 gap-2">
                                  {draft.dndClass.archetypes.map((arch) => (
                                    <div 
                                      key={arch.slug} 
                                      onClick={() => updateDraft({ selectedSubclass: arch, subclassChoice: "" })}
                                      data-testid={`subclass-${arch.slug}`}
                                      className={`p-3 rounded-xl border-2 cursor-pointer transition-all
                                        ${draft.selectedSubclass?.slug === arch.slug 
                                          ? 'border-amber-600 bg-amber-100 shadow-md' 
                                          : 'border-amber-200 bg-amber-50/50 hover:border-amber-400 hover:bg-amber-100/50'
                                        }`}
                                    >
                                      <span className={`font-bold text-sm ${draft.selectedSubclass?.slug === arch.slug ? 'text-amber-900' : 'text-amber-800'}`}>
                                        {arch.name}
                                      </span>
                                      {/* Show indicator if subclass has choices */}
                                      {SUBCLASS_CHOICES[arch.slug]?.options.length > 0 && (
                                        <span className="ml-2 text-xs text-amber-600">*</span>
                                      )}
                                    </div>
                                  ))}
                                </div>
                                
                                {/* Selected Subclass Description */}
                                {draft.selectedSubclass && (
                                  <div className="p-4 rounded-xl bg-gradient-to-br from-amber-100 to-orange-50 border-2 border-amber-300 shadow-sm animate-in fade-in slide-in-from-top-2">
                                    <h4 className="font-display font-bold text-amber-900 text-lg mb-2">{draft.selectedSubclass.name}</h4>
                                    <p className="text-sm text-amber-800 leading-relaxed mb-3">
                                      {draft.selectedSubclass.desc || "This subclass provides unique abilities and features as you level up."}
                                    </p>
                                    
                                    {/* Subclass Choice Selection */}
                                    {(() => {
                                      const subclassChoiceData = SUBCLASS_CHOICES[draft.selectedSubclass.slug];
                                      if (!subclassChoiceData || subclassChoiceData.options.length === 0) return null;
                                      
                                      return (
                                        <div className="mt-4 pt-4 border-t border-amber-300">
                                          <Label className="text-sm font-bold text-amber-900 flex items-center gap-2 mb-3">
                                            <Sparkles className="w-4 h-4 text-amber-600" />
                                            {subclassChoiceData.label}
                                          </Label>
                                          <div className="grid grid-cols-1 gap-2">
                                            {subclassChoiceData.options.map((option) => (
                                              <div
                                                key={option.value}
                                                onClick={() => updateDraft({ subclassChoice: option.value })}
                                                data-testid={`subclass-choice-${option.value}`}
                                                className={`p-3 rounded-lg border cursor-pointer transition-all
                                                  ${draft.subclassChoice === option.value
                                                    ? 'border-amber-600 bg-amber-200/50 ring-1 ring-amber-500'
                                                    : 'border-amber-200 bg-white/50 hover:border-amber-400 hover:bg-amber-50'
                                                  }`}
                                              >
                                                <div className="flex items-center justify-between">
                                                  <span className={`font-semibold text-sm ${draft.subclassChoice === option.value ? 'text-amber-900' : 'text-amber-800'}`}>
                                                    {option.label}
                                                  </span>
                                                  {draft.subclassChoice === option.value && (
                                                    <CheckCircle2 className="w-4 h-4 text-amber-700" />
                                                  )}
                                                </div>
                                                {option.description && (
                                                  <p className="text-xs text-amber-600 mt-1">{option.description}</p>
                                                )}
                                              </div>
                                            ))}
                                          </div>
                                        </div>
                                      );
                                    })()}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    </ScrollArea>
                  ) : (
                    <div className="h-full flex items-center justify-center">
                      <div className="text-center">
                        <Sword className="w-16 h-16 mx-auto text-muted-foreground/30 mb-4" />
                        <p className="text-muted-foreground">Select a class to view details</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Step 4: Background */}
          {STEPS[step].id === 'background' && (
            <div className="h-full flex flex-col animate-in fade-in">
              <div className="text-center mb-6">
                <h1 className="text-3xl font-display text-primary mb-2">Choose Your Background</h1>
                <p className="text-muted-foreground">Your background describes your life before becoming an adventurer.</p>
              </div>
              
              <div className="flex-1 flex gap-6 min-h-0">
                {/* Background List - Matches Class List Style */}
                <div className="w-96 flex-shrink-0">
                  <ScrollArea className="h-[calc(100vh-280px)]">
                    {loadingBackgrounds ? (
                      <div className="text-center py-8 text-muted-foreground">Loading backgrounds...</div>
                    ) : (
                      <div className="space-y-3 pr-4">
                        {backgrounds.map((bg) => (
                          <Card
                            key={bg.slug}
                            data-testid={`background-${bg.slug}`}
                            onClick={() => updateDraft({ background: bg })}
                            className={`selection-card p-4 cursor-pointer rounded-xl
                              ${draft.background?.slug === bg.slug ? 'selected ring-2 ring-accent' : ''}
                            `}
                          >
                            <div className="flex gap-4 items-center">
                              <div className="w-20 h-20 rounded-xl bg-gradient-to-br from-accent/20 to-accent/5 border border-accent/30 flex items-center justify-center shrink-0 shadow-md">
                                <BookOpen className="w-10 h-10 text-accent" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-2 mb-1">
                                  <h3 className="font-serif font-bold text-lg text-foreground">{bg.name}</h3>
                                </div>
                                <p className="text-sm text-muted-foreground leading-snug line-clamp-2">{bg.skill_proficiencies}</p>
                              </div>
                            </div>
                          </Card>
                        ))}
                      </div>
                    )}
                  </ScrollArea>
                </div>

                {/* Background Details - Matches Class Details Style */}
                <div className="flex-1 min-w-0">
                  {draft.background ? (
                    <ScrollArea className="h-[calc(100vh-280px)]">
                      <Card className="parchment-light rounded-xl overflow-hidden">
                        <CardContent className="p-0">
                          {/* Background Header - Hero Style (matches Class) */}
                          <div className="bg-gradient-to-br from-amber-100 via-amber-50 to-orange-50 p-6 border-b border-amber-200">
                            <div className="flex gap-5">
                              <div className="w-24 h-24 rounded-2xl bg-gradient-to-br from-amber-200 to-amber-100 border-2 border-amber-300 flex items-center justify-center shadow-lg shrink-0">
                                <BookOpen className="w-12 h-12 text-amber-700" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-start justify-between gap-3">
                                  <div>
                                    <h2 className="text-2xl font-display text-amber-900">{draft.background.name}</h2>
                                    <p className="text-xs text-amber-600 mt-0.5">Character Background</p>
                                  </div>
                                </div>
                                <p className="text-sm leading-relaxed mt-3 text-amber-800">
                                  {draft.background.desc?.replace(/[#*`]/g, '').replace(/\n+/g, ' ').trim().slice(0, 200) || "This background shapes your character's history and worldview."}...
                                </p>
                              </div>
                            </div>
                          </div>
                          
                          <div className="p-6 space-y-5">
                            {/* Core Stats - Compact Grid (matches Class) */}
                            <div className="grid grid-cols-2 gap-3">
                              <div className="p-3 bg-gradient-to-br from-blue-50 to-amber-50 rounded-xl border border-blue-200/50">
                                <div className="flex items-center gap-2 mb-1">
                                  <Sparkles className="w-4 h-4 text-blue-600" />
                                  <span className="text-xs font-bold text-blue-800 uppercase tracking-wide">Skill Proficiencies</span>
                                </div>
                                <p className="text-sm text-blue-900 font-medium">{draft.background.skill_proficiencies || "None"}</p>
                              </div>
                              <div className="p-3 bg-gradient-to-br from-emerald-50 to-amber-50 rounded-xl border border-emerald-200/50">
                                <div className="flex items-center gap-2 mb-1">
                                  <Wrench className="w-4 h-4 text-emerald-600" />
                                  <span className="text-xs font-bold text-emerald-800 uppercase tracking-wide">Tool Proficiencies</span>
                                </div>
                                <p className="text-sm text-emerald-900 font-medium">{draft.background.tool_proficiencies || "None"}</p>
                              </div>
                            </div>

                            {/* Proficiencies Section (matches Class) */}
                            <div className="space-y-3">
                              <h3 className="text-sm font-bold text-amber-900 uppercase tracking-wide flex items-center gap-2">
                                <div className="w-1.5 h-4 bg-amber-600 rounded-full"></div>
                                Details
                              </h3>
                              <div className="grid grid-cols-1 gap-2">
                                {draft.background.languages && (
                                  <div className="flex items-start gap-3 p-3 bg-amber-50/80 rounded-lg border border-amber-200/50">
                                    <ScrollText className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
                                    <div className="min-w-0">
                                      <span className="text-xs font-semibold text-amber-700 uppercase">Languages</span>
                                      <p className="text-sm text-amber-900">{draft.background.languages}</p>
                                    </div>
                                  </div>
                                )}
                                <div className="flex items-start gap-3 p-3 bg-amber-50/80 rounded-lg border border-amber-200/50">
                                  <Package className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
                                  <div className="min-w-0">
                                    <span className="text-xs font-semibold text-amber-700 uppercase">Equipment</span>
                                    <p className="text-sm text-amber-900">{draft.background.equipment || "Standard adventuring gear"}</p>
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* Feature (highlighted like Class features) */}
                            {draft.background.feature && (
                              <div className="p-3 bg-gradient-to-br from-amber-50 to-yellow-50 rounded-xl border border-amber-200/50">
                                <div className="flex items-center gap-2 mb-1">
                                  <Star className="w-4 h-4 text-amber-600" />
                                  <span className="text-xs font-bold text-amber-800 uppercase tracking-wide">Feature: {draft.background.feature}</span>
                                </div>
                                <p className="text-sm text-amber-900 leading-relaxed">
                                  {draft.background.feature_desc?.replace(/[#*`]/g, '').replace(/\n+/g, ' ').trim()}
                                </p>
                              </div>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    </ScrollArea>
                  ) : (
                    <div className="h-full flex items-center justify-center">
                      <div className="text-center">
                        <BookOpen className="w-16 h-16 mx-auto text-muted-foreground/30 mb-4" />
                        <p className="text-muted-foreground">Select a background to view details</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Step 5: Abilities */}
          {STEPS[step].id === 'abilities' && (
            <div className="h-full flex flex-col animate-in fade-in">
              <div className="text-center mb-6">
                <h1 className="text-3xl font-display text-primary mb-2">Ability Scores</h1>
                <p className="text-muted-foreground">Determine your character's fundamental attributes.</p>
              </div>
              
              <div className="flex-1 flex gap-6 min-h-0">
                {/* Left Sidebar - Class & Background Context */}
                <div className="w-80 flex-shrink-0">
                  <ScrollArea className="h-[calc(100vh-280px)]">
                    <div className="space-y-4 pr-4">
                      {/* Class Info Card */}
                      {draft.dndClass && (
                        <Card className="selection-card p-4 rounded-xl">
                          <div className="flex items-center gap-3 mb-3">
                            {(() => {
                              const ClassIcon = CLASS_ICONS[draft.dndClass.slug.toLowerCase()] || Sword;
                              return (
                                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-accent/20 to-accent/5 border border-accent/30 flex items-center justify-center">
                                  <ClassIcon className="w-6 h-6 text-accent" />
                                </div>
                              );
                            })()}
                            <div>
                              <h3 className="font-serif font-bold text-foreground">{draft.dndClass.name}</h3>
                              <p className="text-xs text-muted-foreground">Your Class</p>
                            </div>
                          </div>
                          
                          <div className="space-y-3">
                            {/* Primary Abilities */}
                            <div className="p-2 bg-amber-100/50 rounded-lg border border-amber-200/50">
                              <div className="flex items-center gap-2 mb-1">
                                <Target className="w-3.5 h-3.5 text-amber-700" />
                                <span className="text-xs font-bold text-amber-800 uppercase">Primary Abilities</span>
                              </div>
                              <div className="flex gap-1.5 flex-wrap">
                                {(CLASS_PRIMARY_ABILITIES[draft.dndClass.slug.toLowerCase()] || ['str', 'con']).map((ab) => (
                                  <Badge key={ab} className="bg-amber-600 text-white text-xs px-2 py-0.5">
                                    {ab.toUpperCase()}
                                  </Badge>
                                ))}
                              </div>
                            </div>
                            
                            {/* Saving Throws */}
                            <div className="p-2 bg-purple-100/50 rounded-lg border border-purple-200/50">
                              <div className="flex items-center gap-2 mb-1">
                                <Shield className="w-3.5 h-3.5 text-purple-700" />
                                <span className="text-xs font-bold text-purple-800 uppercase">Saving Throws</span>
                              </div>
                              <p className="text-sm text-purple-900">{draft.dndClass.prof_saving_throws}</p>
                            </div>
                            
                            {/* Spellcasting */}
                            {draft.dndClass.spellcasting_ability && (
                              <div className="p-2 bg-indigo-100/50 rounded-lg border border-indigo-200/50">
                                <div className="flex items-center gap-2 mb-1">
                                  <Wand2 className="w-3.5 h-3.5 text-indigo-700" />
                                  <span className="text-xs font-bold text-indigo-800 uppercase">Spellcasting</span>
                                </div>
                                <p className="text-sm text-indigo-900">{draft.dndClass.spellcasting_ability}</p>
                              </div>
                            )}
                            
                            {/* Hit Points */}
                            <div className="p-2 bg-red-100/50 rounded-lg border border-red-200/50">
                              <div className="flex items-center gap-2 mb-1">
                                <Heart className="w-3.5 h-3.5 text-red-700" />
                                <span className="text-xs font-bold text-red-800 uppercase">Hit Points</span>
                              </div>
                              <p className="text-sm text-red-900">{draft.dndClass.hp_at_1st_level}</p>
                            </div>
                          </div>
                        </Card>
                      )}
                      
                      {/* Background Info Card */}
                      {draft.background && (
                        <Card className="selection-card p-4 rounded-xl">
                          <div className="flex items-center gap-3 mb-3">
                            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-accent/20 to-accent/5 border border-accent/30 flex items-center justify-center">
                              <BookOpen className="w-6 h-6 text-accent" />
                            </div>
                            <div>
                              <h3 className="font-serif font-bold text-foreground">{draft.background.name}</h3>
                              <p className="text-xs text-muted-foreground">Your Background</p>
                            </div>
                          </div>
                          
                          <div className="p-2 bg-blue-100/50 rounded-lg border border-blue-200/50">
                            <div className="flex items-center gap-2 mb-1">
                              <Sparkles className="w-3.5 h-3.5 text-blue-700" />
                              <span className="text-xs font-bold text-blue-800 uppercase">Skill Proficiencies</span>
                            </div>
                            <p className="text-sm text-blue-900">{draft.background.skill_proficiencies}</p>
                          </div>
                        </Card>
                      )}
                      
                      {/* Race Bonuses Card */}
                      {draft.race && (() => {
                        // Parse racial ability bonuses - try API data first, then fallback to local helpers
                        const racialBonuses: Record<string, number> = {};
                        const flexibleBonuses: { amount: number; count: number }[] = [];
                        
                        // Try to get bonuses from local helper functions first (for extended race data)
                        const localBonuses = getRacialAbilityScoreBonuses(draft.race.slug || draft.race.name);
                        const hasLocalData = Object.values(localBonuses).some(v => v > 0);
                        
                        if (hasLocalData) {
                          // Use local data from RACIAL_TRAITS
                          Object.assign(racialBonuses, localBonuses);
                          // Check if local data indicates flexible bonuses
                          const localDesc = getRacialAbilityScoreDescription(draft.race.slug || draft.race.name);
                          if (localDesc.toLowerCase().includes('choose') || localDesc.toLowerCase().includes('any')) {
                            // Parse flexible from description
                            const twoMatch = localDesc.match(/two|2/i);
                            flexibleBonuses.push({ amount: 1, count: twoMatch ? 2 : 1 });
                          }
                        } else if (draft.race.asi) {
                          // Fallback to API data parsing
                          draft.race.asi.forEach(asi => {
                            asi.attributes.forEach(attr => {
                              const attrLower = attr.toLowerCase();
                              // Check for flexible bonuses (choose any ability)
                              if (attrLower.includes('any') || attrLower.includes('choose') || attrLower.includes('other')) {
                                // Try to detect count from attribute text
                                const twoMatch = attrLower.match(/two|2/);
                                const count = twoMatch ? 2 : 1;
                                flexibleBonuses.push({ amount: asi.value, count });
                              } else if (attrLower.includes('strength') || attrLower === 'str') {
                                racialBonuses.str = (racialBonuses.str || 0) + asi.value;
                              } else if (attrLower.includes('dexterity') || attrLower === 'dex') {
                                racialBonuses.dex = (racialBonuses.dex || 0) + asi.value;
                              } else if (attrLower.includes('constitution') || attrLower === 'con') {
                                racialBonuses.con = (racialBonuses.con || 0) + asi.value;
                              } else if (attrLower.includes('intelligence') || attrLower === 'int') {
                                racialBonuses.int = (racialBonuses.int || 0) + asi.value;
                              } else if (attrLower.includes('wisdom') || attrLower === 'wis') {
                                racialBonuses.wis = (racialBonuses.wis || 0) + asi.value;
                              } else if (attrLower.includes('charisma') || attrLower === 'cha') {
                                racialBonuses.cha = (racialBonuses.cha || 0) + asi.value;
                              }
                            });
                          });
                        }
                        
                        const hasFlexible = flexibleBonuses.length > 0;
                        
                        return (
                          <Card className="selection-card p-4 rounded-xl">
                            <div className="flex items-center gap-3 mb-3">
                              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-accent/20 to-accent/5 border border-accent/30 flex items-center justify-center overflow-hidden">
                                {getRaceImage(draft.race.slug) ? (
                                  <img 
                                    src={getRaceImage(draft.race.slug) || undefined} 
                                    alt={draft.race.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <Users className="w-6 h-6 text-accent" />
                                )}
                              </div>
                              <div>
                                <h3 className="font-serif font-bold text-foreground">{draft.race.name}</h3>
                                <p className="text-xs text-muted-foreground">Your Race</p>
                              </div>
                            </div>
                            
                            <div className="p-2 bg-emerald-100/50 rounded-lg border border-emerald-200/50 space-y-2">
                              <div className="flex items-center gap-2">
                                <Dices className="w-3.5 h-3.5 text-emerald-700" />
                                <span className="text-xs font-bold text-emerald-800 uppercase">Ability Bonuses</span>
                              </div>
                              
                              {/* Detailed breakdown grid */}
                              <div className="grid grid-cols-3 gap-1">
                                {['str', 'dex', 'con', 'int', 'wis', 'cha'].map((ability) => {
                                  const bonus = racialBonuses[ability] || 0;
                                  return (
                                    <div 
                                      key={ability} 
                                      className={`text-center p-1.5 rounded ${
                                        bonus > 0 
                                          ? 'bg-emerald-200/60 border border-emerald-300' 
                                          : 'bg-gray-100/50 border border-gray-200/50'
                                      }`}
                                    >
                                      <div className="text-[10px] font-bold text-emerald-800 uppercase">{ability}</div>
                                      <div className={`text-sm font-bold ${
                                        bonus > 0 ? 'text-emerald-700' : 'text-gray-400'
                                      }`}>
                                        {bonus > 0 ? `+${bonus}` : '-'}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                              
                              {/* Flexible bonuses indicator */}
                              {hasFlexible && (
                                <div className="p-2 bg-purple-100/60 rounded border border-purple-200">
                                  <div className="text-xs font-bold text-purple-800">Flexible Bonuses:</div>
                                  {flexibleBonuses.map((fb, i) => (
                                    <div key={i} className="text-xs text-purple-700">
                                      +{fb.amount} to {fb.count === 1 ? 'one ability' : `${fb.count} abilities`} of your choice
                                    </div>
                                  ))}
                                </div>
                              )}
                              
                              {/* Original description */}
                              <p className="text-xs text-emerald-800 italic mt-1">{draft.race.asi_desc}</p>
                            </div>
                          </Card>
                        );
                      })()}
                      
                      {/* Quick Reference */}
                      <Card className="selection-card p-4 rounded-xl">
                        <h4 className="font-serif font-bold text-foreground mb-3 flex items-center gap-2">
                          <Scroll className="w-4 h-4 text-accent" />
                          Modifier Reference
                        </h4>
                        <div className="grid grid-cols-2 gap-1 text-xs">
                          <div className="flex justify-between px-2 py-1 bg-muted/30 rounded">
                            <span>8-9</span><span className="text-red-600">-1</span>
                          </div>
                          <div className="flex justify-between px-2 py-1 bg-muted/30 rounded">
                            <span>10-11</span><span className="text-muted-foreground">+0</span>
                          </div>
                          <div className="flex justify-between px-2 py-1 bg-muted/30 rounded">
                            <span>12-13</span><span className="text-green-600">+1</span>
                          </div>
                          <div className="flex justify-between px-2 py-1 bg-muted/30 rounded">
                            <span>14-15</span><span className="text-green-600">+2</span>
                          </div>
                          <div className="flex justify-between px-2 py-1 bg-muted/30 rounded">
                            <span>16-17</span><span className="text-green-600">+3</span>
                          </div>
                          <div className="flex justify-between px-2 py-1 bg-muted/30 rounded">
                            <span>18-19</span><span className="text-green-600">+4</span>
                          </div>
                        </div>
                      </Card>
                    </div>
                  </ScrollArea>
                </div>
                
                {/* Main Content - Ability Score Assignment */}
                <div className="flex-1 min-w-0">
                  <ScrollArea className="h-[calc(100vh-280px)]">
                    <Card className="parchment-light rounded-xl overflow-hidden">
                      <CardContent className="p-0">
                        {/* Hero Header - Matches Class Page Style */}
                        <div className="bg-gradient-to-br from-amber-100 via-amber-50 to-orange-50 p-6 border-b border-amber-200">
                          <div className="flex gap-5">
                            <div className="w-24 h-24 rounded-2xl bg-gradient-to-br from-amber-200 to-amber-100 border-2 border-amber-300 flex items-center justify-center shadow-lg shrink-0">
                              <Dices className="w-12 h-12 text-amber-700" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-3">
                                <div>
                                  <h2 className="text-2xl font-display text-amber-900">Ability Scores</h2>
                                  <p className="text-xs text-amber-600 mt-0.5">Character Attributes</p>
                                </div>
                                {draft.abilityMethod === 'pointbuy' && (
                                  <Badge className={`${getPointsRemaining() >= 0 ? 'bg-amber-700' : 'bg-red-600'} text-white border-0 px-3 py-1 text-sm font-bold shrink-0`}>
                                    {getPointsRemaining()} pts remaining
                                  </Badge>
                                )}
                              </div>
                              <p className="text-sm leading-relaxed mt-3 text-amber-800">
                                Your ability scores define your character's physical and mental attributes. Higher scores provide better modifiers for skills and combat.
                              </p>
                            </div>
                          </div>
                        </div>
                        
                        <div className="p-6 space-y-5">
                          {/* Method Selection - Matches Class Proficiencies Style */}
                          <div className="space-y-3">
                            <h3 className="text-sm font-bold text-amber-900 uppercase tracking-wide flex items-center gap-2">
                              <div className="w-1.5 h-4 bg-amber-600 rounded-full"></div>
                              Generation Method
                            </h3>
                            <Tabs value={draft.abilityMethod} onValueChange={(v) => updateDraft({ abilityMethod: v as any })}>
                              <TabsList className="grid w-full grid-cols-3 bg-amber-100/50 border border-amber-200">
                                <TabsTrigger value="standard" data-testid="method-standard" className="data-[state=active]:bg-amber-600 data-[state=active]:text-white text-amber-800">Standard Array</TabsTrigger>
                                <TabsTrigger value="pointbuy" data-testid="method-pointbuy" className="data-[state=active]:bg-amber-600 data-[state=active]:text-white text-amber-800">Point Buy</TabsTrigger>
                                <TabsTrigger value="manual" data-testid="method-manual" className="data-[state=active]:bg-amber-600 data-[state=active]:text-white text-amber-800">Manual Entry</TabsTrigger>
                              </TabsList>
                            </Tabs>
                            <div className="flex items-start gap-3 p-3 bg-amber-50/80 rounded-lg border border-amber-200/50">
                              <Scroll className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
                              <div className="min-w-0">
                                <span className="text-xs font-semibold text-amber-700 uppercase">Method Rules</span>
                                {draft.abilityMethod === 'standard' && (
                                  <p className="text-sm text-amber-900">Assign each value from the standard array (15, 14, 13, 12, 10, 8) to an ability. Each value can only be used once.</p>
                                )}
                                {draft.abilityMethod === 'pointbuy' && (
                                  <p className="text-sm text-amber-900">Spend 27 points to build your scores. Standard range is 8-15. Scores below 8 refund points (down to 1). Scores above 15 cost extra (up to 18). The + button is disabled when you can't afford an increase.</p>
                                )}
                                {draft.abilityMethod === 'manual' && (
                                  <p className="text-sm text-amber-900">Enter ability scores manually. Useful for rolled stats or custom values (range: 3-20).</p>
                                )}
                              </div>
                            </div>
                          </div>
                          
                          {/* Core Stats Grid - Matches Class Hit Points/Saving Throws Style */}
                          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                            {['str', 'dex', 'con', 'int', 'wis', 'cha'].map((ability) => {
                              const val = draft[ability as keyof CharacterDraft] as number;
                              const mod = Math.floor((val - 10) / 2);
                              const isPrimary = draft.dndClass && (CLASS_PRIMARY_ABILITIES[draft.dndClass.slug.toLowerCase()] || []).includes(ability);
                              const isSavingThrow = draft.dndClass?.prof_saving_throws?.toLowerCase().includes(ABILITY_NAMES[ability].toLowerCase());
                              
                              // Color based on ability type
                              const colorClass = isPrimary 
                                ? 'from-amber-50 to-yellow-50 border-amber-300' 
                                : isSavingThrow 
                                  ? 'from-purple-50 to-amber-50 border-purple-200/50'
                                  : 'from-amber-50/50 to-orange-50/30 border-amber-200/50';
                              
                              return (
                                <div 
                                  key={ability} 
                                  className={`p-3 bg-gradient-to-br ${colorClass} rounded-xl border`}
                                >
                                  {/* Ability Header */}
                                  <div className="flex items-center justify-between mb-2">
                                    <div className="flex items-center gap-2">
                                      {isPrimary ? (
                                        <Target className="w-4 h-4 text-amber-600" />
                                      ) : isSavingThrow ? (
                                        <Shield className="w-4 h-4 text-purple-600" />
                                      ) : (
                                        <Dices className="w-4 h-4 text-amber-600" />
                                      )}
                                      <div>
                                        <span className="text-xs font-bold text-amber-800 uppercase tracking-wide">{ABILITY_NAMES[ability]}</span>
                                      </div>
                                    </div>
                                    <div className="flex gap-1">
                                      {isPrimary && (
                                        <span className="text-[10px] font-bold text-amber-600 bg-amber-100 px-1.5 py-0.5 rounded">PRIMARY</span>
                                      )}
                                      {isSavingThrow && (
                                        <span className="text-[10px] font-bold text-purple-600 bg-purple-100 px-1.5 py-0.5 rounded">SAVE</span>
                                      )}
                                    </div>
                                  </div>
                                  
                                  {/* Score Display & Controls */}
                                  <div className="flex items-center justify-center gap-2 mb-2">
                                    {draft.abilityMethod === 'standard' ? (
                                      <div className="flex gap-1 flex-wrap justify-center">
                                        {STANDARD_ARRAY.map((arrVal) => {
                                          const isUsed = Object.values(standardArrayAssignments).includes(arrVal) && 
                                                         standardArrayAssignments[ability] !== arrVal;
                                          const isSelected = standardArrayAssignments[ability] === arrVal;
                                          return (
                                            <Button
                                              key={arrVal}
                                              variant={isSelected ? "default" : "outline"}
                                              size="sm"
                                              disabled={isUsed}
                                              onClick={() => assignStandardArray(ability, arrVal)}
                                              className={`w-8 h-8 p-0 text-xs ${isUsed ? 'opacity-30' : ''} ${isSelected ? 'bg-amber-600 hover:bg-amber-700 border-amber-600' : 'border-amber-300 text-amber-800'}`}
                                            >
                                              {arrVal}
                                            </Button>
                                          );
                                        })}
                                      </div>
                                    ) : (
                                      <>
                                        <Button
                                          variant="outline"
                                          size="icon"
                                          disabled={draft.abilityMethod === 'pointbuy' ? val <= 1 : val <= 3}
                                          onClick={() => updateDraft({ [ability]: val - 1 })}
                                          className="h-8 w-8 border-amber-300 text-amber-800"
                                        >-</Button>
                                        <div className={`w-14 h-14 rounded-xl bg-gradient-to-br border-2 flex flex-col items-center justify-center shadow-inner ${
                                          val < 8 ? 'from-red-100 to-red-50 border-red-300' : 
                                          val > 15 ? 'from-green-100 to-green-50 border-green-300' : 
                                          'from-amber-100 to-amber-50 border-amber-300'
                                        }`}>
                                          <span className={`font-display text-xl ${val < 8 ? 'text-red-900' : val > 15 ? 'text-green-900' : 'text-amber-900'}`}>{val}</span>
                                        </div>
                                        <Button
                                          variant="outline"
                                          size="icon"
                                          disabled={draft.abilityMethod === 'pointbuy' ? !canIncreaseAbility(ability) : val >= 20}
                                          onClick={() => updateDraft({ [ability]: val + 1 })}
                                          className="h-8 w-8 border-amber-300 text-amber-800"
                                        >+</Button>
                                      </>
                                    )}
                                  </div>
                                  
                                  {/* Modifier Display */}
                                  <div className="text-center">
                                    <p className={`text-sm font-bold ${
                                      mod > 0 ? 'text-green-700' :
                                      mod < 0 ? 'text-red-600' :
                                      'text-amber-700'
                                    }`}>
                                      Modifier: {mod >= 0 ? `+${mod}` : mod}
                                    </p>
                                    {draft.abilityMethod === 'pointbuy' && (
                                      <p className={`text-xs ${(POINT_BUY_COSTS[val] || 0) < 0 ? 'text-green-600' : 'text-amber-600'}`}>
                                        {(POINT_BUY_COSTS[val] || 0) < 0 ? `Refund: ${Math.abs(POINT_BUY_COSTS[val])} pts` : `Cost: ${POINT_BUY_COSTS[val] || 0} pts`}
                                      </p>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                          
                          {/* Summary Section with Full Breakdown */}
                          {(() => {
                            // Calculate racial bonuses for summary
                            const getRacialBonusForSummary = (ability: string): number => {
                              if (!draft.race?.asi) return 0;
                              let bonus = 0;
                              const abilityLower = ability.toLowerCase();
                              const abilityMap: Record<string, string[]> = {
                                'str': ['strength', 'str'],
                                'dex': ['dexterity', 'dex'],
                                'con': ['constitution', 'con'],
                                'int': ['intelligence', 'int'],
                                'wis': ['wisdom', 'wis'],
                                'cha': ['charisma', 'cha']
                              };
                              const validNames = abilityMap[abilityLower] || [];
                              draft.race.asi.forEach(asi => {
                                asi.attributes.forEach(attr => {
                                  const attrLower = attr.toLowerCase();
                                  if (validNames.some(name => attrLower.includes(name))) {
                                    bonus += asi.value;
                                  }
                                });
                              });
                              return bonus;
                            };
                            
                            return (
                              <div className="space-y-3">
                                <h3 className="text-sm font-bold text-amber-900 uppercase tracking-wide flex items-center gap-2">
                                  <div className="w-1.5 h-4 bg-amber-600 rounded-full"></div>
                                  Final Scores (Base + Racial Bonus)
                                </h3>
                                <div className="grid grid-cols-6 gap-2">
                                  {['str', 'dex', 'con', 'int', 'wis', 'cha'].map((ability) => {
                                    const baseVal = draft[ability as keyof CharacterDraft] as number;
                                    const racialBonus = getRacialBonusForSummary(ability);
                                    const finalVal = baseVal + racialBonus;
                                    const mod = Math.floor((finalVal - 10) / 2);
                                    
                                    return (
                                      <div key={ability} className="text-center p-2 bg-amber-50/80 rounded-lg border border-amber-200/50">
                                        <div className="text-xs font-bold text-amber-700 uppercase">{ability}</div>
                                        
                                        {/* Show breakdown: base + racial = final */}
                                        {racialBonus > 0 ? (
                                          <>
                                            <div className="text-[10px] text-amber-600">
                                              {baseVal} <span className="text-emerald-600">+{racialBonus}</span>
                                            </div>
                                            <div className="text-lg font-display text-amber-900">{finalVal}</div>
                                          </>
                                        ) : (
                                          <div className="text-lg font-display text-amber-900">{finalVal}</div>
                                        )}
                                        
                                        <div className={`text-sm font-bold ${mod >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                          {mod >= 0 ? `+${mod}` : mod}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                      </CardContent>
                    </Card>
                  </ScrollArea>
                </div>
              </div>
            </div>
          )}

          {/* Step 6: Skills */}
          {STEPS[step].id === 'skills' && (() => {
            const classSlug = draft.dndClass?.slug?.toLowerCase() || '';
            const classOptions = CLASS_SKILL_OPTIONS[classSlug];
            const classSkillsAvailable = classOptions?.from || [];
            const classSkillsToChoose = classOptions?.choose || 0;
            
            const backgroundSlug = draft.background?.slug?.toLowerCase() || '';
            const backgroundSkills = BACKGROUND_SKILLS[backgroundSlug] || [];
            
            const selectedClassSkills = Object.entries(draft.skills)
              .filter(([skillId, skill]) => skill.proficient && !backgroundSkills.includes(skillId))
              .length;
            
            const remainingClassChoices = Math.max(0, classSkillsToChoose - selectedClassSkills);
            
            const toggleSkill = (skillId: string) => {
              const isBackgroundSkill = backgroundSkills.includes(skillId);
              if (isBackgroundSkill) return;
              
              const currentSkill = draft.skills[skillId] || { proficient: false, expertise: false };
              const isCurrentlyProficient = currentSkill.proficient;
              
              if (!isCurrentlyProficient && selectedClassSkills >= classSkillsToChoose) {
                return;
              }
              
              setDraft(prev => ({
                ...prev,
                skills: {
                  ...prev.skills,
                  [skillId]: { proficient: !isCurrentlyProficient, expertise: false }
                }
              }));
            };
            
            const getAbilityMod = (ability: string) => {
              const score = draft[ability as keyof CharacterDraft] as number || 10;
              return Math.floor((score - 10) / 2);
            };
            
            const getSkillBonus = (skill: SkillInfo, isProficient: boolean) => {
              const abilityMod = getAbilityMod(skill.ability);
              const profBonus = isProficient ? getProficiencyBonus(draft.level) : 0;
              return abilityMod + profBonus;
            };
            
            const groupedSkills = {
              str: DND_SKILLS.filter(s => s.ability === 'str'),
              dex: DND_SKILLS.filter(s => s.ability === 'dex'),
              int: DND_SKILLS.filter(s => s.ability === 'int'),
              wis: DND_SKILLS.filter(s => s.ability === 'wis'),
              cha: DND_SKILLS.filter(s => s.ability === 'cha'),
            };
            
            const abilityLabels: Record<string, { name: string; color: string }> = {
              str: { name: 'Strength', color: 'red' },
              dex: { name: 'Dexterity', color: 'green' },
              int: { name: 'Intelligence', color: 'blue' },
              wis: { name: 'Wisdom', color: 'amber' },
              cha: { name: 'Charisma', color: 'purple' },
            };
            
            return (
              <div className="flex-1 p-6 overflow-auto animate-in fade-in" data-testid="skills-step">
                <div className="max-w-5xl mx-auto">
                  <div className="text-center mb-6">
                    <h1 className="text-3xl font-display text-primary mb-2">Choose Your Skills</h1>
                    <p className="text-muted-foreground">
                      Select your areas of expertise based on your class and background.
                    </p>
                  </div>
                  
                  <Card className="parchment-light rounded-xl overflow-hidden mb-6">
                    <CardContent className="p-6">
                      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                        <div className="flex items-center gap-6">
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className="bg-amber-100 text-amber-800 border-amber-300">
                              Background: {draft.background?.name || 'None'}
                            </Badge>
                            <span className="text-sm text-amber-700">
                              ({backgroundSkills.length} skills granted)
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className="bg-blue-100 text-blue-800 border-blue-300">
                              Class: {draft.dndClass?.name || 'None'}
                            </Badge>
                            <span className="text-sm text-blue-700">
                              (Choose {classSkillsToChoose} from list)
                            </span>
                          </div>
                        </div>
                        <div className={`text-lg font-bold ${remainingClassChoices > 0 ? 'text-red-600' : 'text-green-600'}`}>
                          {remainingClassChoices > 0 
                            ? `${remainingClassChoices} more choice${remainingClassChoices > 1 ? 's' : ''} needed`
                            : 'All skills selected!'
                          }
                        </div>
                      </div>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {Object.entries(groupedSkills).map(([ability, skills]) => {
                          const { name: abilityName, color } = abilityLabels[ability];
                          const abilityScore = draft[ability as keyof CharacterDraft] as number || 10;
                          const abilityMod = Math.floor((abilityScore - 10) / 2);
                          
                          return (
                            <div key={ability} className={`bg-${color}-50/50 rounded-lg border border-${color}-200/50 p-4`}>
                              <div className="flex items-center justify-between mb-3">
                                <h3 className={`font-bold text-${color}-800 uppercase tracking-wide text-sm`}>
                                  {abilityName}
                                </h3>
                                <div className={`text-xs font-medium text-${color}-600 bg-${color}-100 px-2 py-0.5 rounded`}>
                                  {abilityScore} ({abilityMod >= 0 ? '+' : ''}{abilityMod})
                                </div>
                              </div>
                              
                              <div className="space-y-2">
                                {skills.map(skill => {
                                  const isBackgroundSkill = backgroundSkills.includes(skill.id);
                                  const isProficient = isBackgroundSkill || draft.skills[skill.id]?.proficient;
                                  const isClassOption = classSkillsAvailable.includes(skill.id);
                                  const skillBonus = getSkillBonus(skill, isProficient);
                                  const canSelect = !isBackgroundSkill && isClassOption && (isProficient || selectedClassSkills < classSkillsToChoose);
                                  
                                  return (
                                    <Tooltip key={skill.id}>
                                      <TooltipTrigger asChild>
                                        <div
                                          data-testid={`skill-${skill.id}`}
                                          onClick={() => canSelect && toggleSkill(skill.id)}
                                          className={`
                                            flex items-center justify-between p-2 rounded-lg transition-all
                                            ${isBackgroundSkill 
                                              ? 'bg-amber-200/80 border-2 border-amber-400 cursor-default' 
                                              : isProficient
                                                ? 'bg-blue-200/80 border-2 border-blue-400 cursor-pointer'
                                                : isClassOption
                                                  ? canSelect 
                                                    ? 'bg-white/50 border border-gray-300 hover:border-blue-400 hover:bg-blue-50/50 cursor-pointer'
                                                    : 'bg-gray-100/50 border border-gray-200 cursor-not-allowed opacity-60'
                                                  : 'bg-gray-100/30 border border-gray-200 cursor-not-allowed opacity-40'
                                            }
                                          `}
                                        >
                                          <div className="flex items-center gap-2">
                                            <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center
                                              ${isProficient 
                                                ? isBackgroundSkill 
                                                  ? 'border-amber-600 bg-amber-500' 
                                                  : 'border-blue-600 bg-blue-500' 
                                                : 'border-gray-400 bg-white'
                                              }`}
                                            >
                                              {isProficient && <CheckCircle2 className="w-3 h-3 text-white" />}
                                            </div>
                                            <span className={`text-sm font-medium ${isProficient ? 'text-gray-900' : 'text-gray-600'}`}>
                                              {skill.name}
                                            </span>
                                            {isBackgroundSkill && (
                                              <Badge variant="outline" className="text-xs bg-amber-50 text-amber-700 border-amber-300 px-1 py-0">
                                                BG
                                              </Badge>
                                            )}
                                          </div>
                                          <div className={`font-mono font-bold text-sm ${skillBonus >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                            {skillBonus >= 0 ? '+' : ''}{skillBonus}
                                          </div>
                                        </div>
                                      </TooltipTrigger>
                                      <TooltipContent side="right" className="max-w-xs bg-amber-50 border-amber-300 text-amber-900">
                                        <div className="space-y-2">
                                          <div className="font-bold">{skill.name} ({skill.abilityName})</div>
                                          <p className="text-sm">{skill.description}</p>
                                          <div className="text-xs text-amber-700">
                                            <strong>Examples:</strong> {skill.examples.join(', ')}
                                          </div>
                                          {isBackgroundSkill && (
                                            <div className="text-xs text-amber-600 font-medium mt-1">
                                              Granted by {draft.background?.name} background
                                            </div>
                                          )}
                                          {!isClassOption && !isBackgroundSkill && (
                                            <div className="text-xs text-gray-500 font-medium mt-1">
                                              Not available for {draft.dndClass?.name}
                                            </div>
                                          )}
                                        </div>
                                      </TooltipContent>
                                    </Tooltip>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </CardContent>
                  </Card>
                  
                  <Card className="parchment-light rounded-xl overflow-hidden">
                    <CardContent className="p-4">
                      <h3 className="font-bold text-amber-900 mb-3">Skill Proficiencies Summary</h3>
                      <div className="flex flex-wrap gap-2">
                        {DND_SKILLS.filter(skill => backgroundSkills.includes(skill.id) || draft.skills[skill.id]?.proficient).map(skill => {
                          const isBackgroundSkill = backgroundSkills.includes(skill.id);
                          const skillBonus = getSkillBonus(skill, true);
                          return (
                            <Badge 
                              key={skill.id}
                              className={`${isBackgroundSkill ? 'bg-amber-600' : 'bg-blue-600'} text-white`}
                            >
                              {skill.name} ({skill.abilityName.slice(0, 3)}) +{skillBonus}
                            </Badge>
                          );
                        })}
                        {DND_SKILLS.filter(skill => backgroundSkills.includes(skill.id) || draft.skills[skill.id]?.proficient).length === 0 && (
                          <span className="text-amber-600 text-sm italic">No skills selected yet</span>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </div>
            );
          })()}

          {/* Step 7: Misc - Languages & Inventory */}
          {STEPS[step].id === 'misc' && (() => {
            // Parse language information from race, class, and background
            const parseLanguages = () => {
              const knownLanguages: string[] = [];
              const classLanguages: string[] = [];
              let raceChoices = 0;
              let backgroundChoices = 0;
              
              // Parse race languages
              if (draft.race?.languages) {
                const langText = draft.race.languages;
                const langTextLower = langText.toLowerCase();
                
                // Extract known languages from the text using ALL_LANGUAGES
                ALL_LANGUAGES.forEach(lang => {
                  if (langTextLower.includes(lang.toLowerCase())) {
                    if (!knownLanguages.includes(lang)) {
                      knownLanguages.push(lang);
                    }
                  }
                });
                
                // Check for language choices in race (patterns like "one other language", "two languages of your choice")
                const raceChoiceMatch = langTextLower.match(/(\d+|one|two|three|four)\s+(?:other\s+)?(?:language|languages)\s*(?:of\s+(?:your|the player's)\s+choice)?/i);
                if (raceChoiceMatch) {
                  const numWord = raceChoiceMatch[1].toLowerCase();
                  raceChoices = numWord === 'one' ? 1 : numWord === 'two' ? 2 : numWord === 'three' ? 3 : numWord === 'four' ? 4 : parseInt(numWord) || 0;
                }
                
                // Also check for "additional language" pattern
                if (langTextLower.includes('additional language') || langTextLower.includes('one language')) {
                  if (raceChoices === 0) raceChoices = 1;
                }
              }
              
              // Parse class languages (Druids get Druidic, Rogues get Thieves' Cant)
              if (draft.dndClass) {
                const className = draft.dndClass.name.toLowerCase();
                if (className === 'druid') {
                  classLanguages.push('Druidic');
                }
                if (className === 'rogue') {
                  classLanguages.push("Thieves' Cant");
                }
              }
              
              // Parse background languages
              if (draft.background?.languages) {
                const bgLangText = draft.background.languages;
                const bgLangTextLower = bgLangText.toLowerCase();
                
                // Check for specific languages mentioned
                ALL_LANGUAGES.forEach(lang => {
                  if (bgLangTextLower.includes(lang.toLowerCase()) && !knownLanguages.includes(lang)) {
                    knownLanguages.push(lang);
                  }
                });
                
                // Check for "Thieves' Cant" specifically
                if (bgLangTextLower.includes("thieves' cant") || bgLangTextLower.includes("thieves cant")) {
                  if (!classLanguages.includes("Thieves' Cant")) {
                    classLanguages.push("Thieves' Cant");
                  }
                }
                
                // Check for language choices (patterns like "Two of your choice", "One language of your choice")
                const bgChoiceMatch = bgLangTextLower.match(/(\d+|one|two|three|four)\s*(?:language|languages)?\s*(?:of\s+(?:your|the player's)\s+choice)?/i);
                if (bgChoiceMatch && !bgLangTextLower.includes("thieves")) {
                  const numWord = bgChoiceMatch[1].toLowerCase();
                  backgroundChoices = numWord === 'one' ? 1 : numWord === 'two' ? 2 : numWord === 'three' ? 3 : numWord === 'four' ? 4 : parseInt(numWord) || 0;
                }
              }
              
              const totalChoices = raceChoices + backgroundChoices;
              const remainingChoices = Math.max(0, totalChoices - draft.selectedLanguages.length);
              
              return { knownLanguages, classLanguages, raceChoices, backgroundChoices, totalChoices, remainingChoices };
            };
            
            const { knownLanguages, classLanguages, raceChoices, backgroundChoices, totalChoices, remainingChoices } = parseLanguages();
            
            return (
            <div className="h-full flex flex-col animate-in fade-in">
              <div className="text-center mb-6">
                <h1 className="text-3xl font-display text-primary mb-2">Languages & Inventory</h1>
                <p className="text-muted-foreground">Choose your languages and review your starting equipment.</p>
              </div>

              <div className="flex-1 flex gap-6 min-h-0">
                {/* Left Panel - Language Selection */}
                <div className="w-96 flex-shrink-0">
                  <ScrollArea className="h-[calc(100vh-280px)]">
                    <div className="space-y-4 pr-4">
                      {/* Language Slots Header */}
                      {totalChoices > 0 && (
                        <Card className={`border-2 ${remainingChoices > 0 ? 'bg-amber-500/10 border-amber-500/50' : 'bg-green-500/10 border-green-500/50'}`}>
                          <CardContent className="p-4">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-amber-100">Language Choices</span>
                              <Badge className={remainingChoices > 0 ? 'bg-amber-600' : 'bg-green-600'}>
                                {draft.selectedLanguages.length} / {totalChoices} selected
                              </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground mt-1">
                              {raceChoices > 0 && `Race: ${raceChoices} choice${raceChoices > 1 ? 's' : ''}`}
                              {raceChoices > 0 && backgroundChoices > 0 && ' | '}
                              {backgroundChoices > 0 && `Background: ${backgroundChoices} choice${backgroundChoices > 1 ? 's' : ''}`}
                            </p>
                          </CardContent>
                        </Card>
                      )}
                      
                      {/* Known Languages from Race */}
                      <Card className="bg-[#1a1a2e]/90 border-amber-900/30">
                        <CardContent className="p-4">
                          <h3 className="text-sm font-bold text-amber-400 uppercase tracking-wide mb-3 flex items-center gap-2">
                            <Users className="w-4 h-4" />
                            Racial Languages
                          </h3>
                          {knownLanguages.length > 0 ? (
                            <div className="flex flex-wrap gap-2">
                              {knownLanguages.map((lang, idx) => (
                                <Badge 
                                  key={idx} 
                                  className="bg-green-600/20 text-green-300 border-green-600/40 font-medium"
                                >
                                  <CheckCircle2 className="w-3 h-3 mr-1" />
                                  {lang}
                                </Badge>
                              ))}
                            </div>
                          ) : (
                            <p className="text-sm text-muted-foreground">No race selected</p>
                          )}
                        </CardContent>
                      </Card>
                      
                      {/* Class Languages */}
                      {classLanguages.length > 0 && (
                        <Card className="bg-[#1a1a2e]/90 border-amber-900/30">
                          <CardContent className="p-4">
                            <h3 className="text-sm font-bold text-amber-400 uppercase tracking-wide mb-3 flex items-center gap-2">
                              <Sword className="w-4 h-4" />
                              Class Languages
                            </h3>
                            <div className="flex flex-wrap gap-2">
                              {classLanguages.map((lang, idx) => (
                                <Badge 
                                  key={idx} 
                                  className="bg-purple-600/20 text-purple-300 border-purple-600/40 font-medium"
                                >
                                  <Star className="w-3 h-3 mr-1" />
                                  {lang}
                                </Badge>
                              ))}
                            </div>
                            <p className="text-xs text-muted-foreground mt-2">
                              {classLanguages.includes('Druidic') && 'Druidic is the secret language of druids.'}
                              {classLanguages.includes("Thieves' Cant") && "Thieves' Cant is a secret mix of dialect and code."}
                            </p>
                          </CardContent>
                        </Card>
                      )}

                      {/* Standard Languages */}
                      <Card className="bg-[#1a1a2e]/90 border-amber-900/30">
                        <CardContent className="p-4">
                          <h3 className="text-sm font-bold text-amber-400 uppercase tracking-wide mb-3">
                            Standard Languages
                          </h3>
                          <div className="grid grid-cols-2 gap-2">
                            {STANDARD_LANGUAGES.map((lang) => {
                              const isKnown = knownLanguages.includes(lang);
                              const isSelected = draft.selectedLanguages.includes(lang);
                              const canSelect = !isKnown && (isSelected || remainingChoices > 0);
                              return (
                                <div
                                  key={lang}
                                  data-testid={`lang-${lang.toLowerCase()}`}
                                  onClick={() => {
                                    if (isKnown) return;
                                    if (isSelected) {
                                      updateDraft({ selectedLanguages: draft.selectedLanguages.filter(l => l !== lang) });
                                    } else if (remainingChoices > 0) {
                                      updateDraft({ selectedLanguages: [...draft.selectedLanguages, lang] });
                                    }
                                  }}
                                  className={`p-2 rounded-lg border text-sm font-medium transition-all
                                    ${isKnown 
                                      ? 'bg-green-500/20 border-green-500/40 text-green-300 cursor-default' 
                                      : isSelected
                                        ? 'bg-primary/20 border-primary/60 text-primary cursor-pointer'
                                        : canSelect
                                          ? 'bg-[#252540]/50 border-amber-900/20 text-amber-100 hover:border-primary/50 cursor-pointer'
                                          : 'bg-[#252540]/30 border-amber-900/10 text-amber-100/40 cursor-not-allowed'
                                    }`}
                                >
                                  <div className="flex items-center gap-2">
                                    {isKnown && <CheckCircle2 className="w-4 h-4 text-green-400" />}
                                    {isSelected && !isKnown && <CheckCircle2 className="w-4 h-4 text-primary" />}
                                    {lang}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </CardContent>
                      </Card>

                      {/* Exotic Languages */}
                      <Card className="bg-[#1a1a2e]/90 border-amber-900/30">
                        <CardContent className="p-4">
                          <h3 className="text-sm font-bold text-amber-400 uppercase tracking-wide mb-3">
                            Exotic Languages
                          </h3>
                          <div className="grid grid-cols-2 gap-2">
                            {EXOTIC_LANGUAGES.map((lang) => {
                              const isKnown = knownLanguages.includes(lang);
                              const isSelected = draft.selectedLanguages.includes(lang);
                              const canSelect = !isKnown && (isSelected || remainingChoices > 0);
                              return (
                                <div
                                  key={lang}
                                  data-testid={`lang-${lang.toLowerCase()}`}
                                  onClick={() => {
                                    if (isKnown) return;
                                    if (isSelected) {
                                      updateDraft({ selectedLanguages: draft.selectedLanguages.filter(l => l !== lang) });
                                    } else if (remainingChoices > 0) {
                                      updateDraft({ selectedLanguages: [...draft.selectedLanguages, lang] });
                                    }
                                  }}
                                  className={`p-2 rounded-lg border text-sm font-medium transition-all
                                    ${isKnown 
                                      ? 'bg-green-500/20 border-green-500/40 text-green-300 cursor-default' 
                                      : isSelected
                                        ? 'bg-primary/20 border-primary/60 text-primary cursor-pointer'
                                        : canSelect
                                          ? 'bg-[#252540]/50 border-amber-900/20 text-amber-100 hover:border-primary/50 cursor-pointer'
                                          : 'bg-[#252540]/30 border-amber-900/10 text-amber-100/40 cursor-not-allowed'
                                    }`}
                                >
                                  <div className="flex items-center gap-2">
                                    {isKnown && <CheckCircle2 className="w-4 h-4 text-green-400" />}
                                    {isSelected && !isKnown && <CheckCircle2 className="w-4 h-4 text-primary" />}
                                    {lang}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </CardContent>
                      </Card>

                      {/* Racial/Rare Languages */}
                      <Card className="bg-[#1a1a2e]/90 border-amber-900/30">
                        <CardContent className="p-4">
                          <h3 className="text-sm font-bold text-amber-400 uppercase tracking-wide mb-3">
                            Racial & Rare Languages
                          </h3>
                          <div className="grid grid-cols-2 gap-2">
                            {RACIAL_LANGUAGES.map((lang) => {
                              const isKnown = knownLanguages.includes(lang);
                              const isSelected = draft.selectedLanguages.includes(lang);
                              const canSelect = !isKnown && (isSelected || remainingChoices > 0);
                              return (
                                <div
                                  key={lang}
                                  data-testid={`lang-${lang.toLowerCase().replace(/\s+/g, '-')}`}
                                  onClick={() => {
                                    if (isKnown) return;
                                    if (isSelected) {
                                      updateDraft({ selectedLanguages: draft.selectedLanguages.filter(l => l !== lang) });
                                    } else if (remainingChoices > 0) {
                                      updateDraft({ selectedLanguages: [...draft.selectedLanguages, lang] });
                                    }
                                  }}
                                  className={`p-2 rounded-lg border text-sm font-medium transition-all
                                    ${isKnown 
                                      ? 'bg-green-500/20 border-green-500/40 text-green-300 cursor-default' 
                                      : isSelected
                                        ? 'bg-primary/20 border-primary/60 text-primary cursor-pointer'
                                        : canSelect
                                          ? 'bg-[#252540]/50 border-amber-900/20 text-amber-100 hover:border-primary/50 cursor-pointer'
                                          : 'bg-[#252540]/30 border-amber-900/10 text-amber-100/40 cursor-not-allowed'
                                    }`}
                                >
                                  <div className="flex items-center gap-2">
                                    {isKnown && <CheckCircle2 className="w-4 h-4 text-green-400" />}
                                    {isSelected && !isKnown && <CheckCircle2 className="w-4 h-4 text-primary" />}
                                    {lang}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </CardContent>
                      </Card>
                    </div>
                  </ScrollArea>
                </div>

                {/* Right Panel - Inventory Review */}
                <div className="flex-1 min-w-0">
                  <ScrollArea className="h-[calc(100vh-280px)]">
                    <Card className="parchment h-full">
                      <CardContent className="p-6">
                        <h2 className="text-xl font-display text-amber-900 mb-4 flex items-center gap-2">
                          <Package className="w-5 h-5" />
                          Starting Inventory
                        </h2>
                        
                        <div className="space-y-4">
                          {/* Weapons */}
                          <div className="space-y-2">
                            <h3 className="text-sm font-bold text-amber-900 uppercase tracking-wide flex items-center gap-2">
                              <Sword className="w-4 h-4" />
                              Weapons
                            </h3>
                            <div className="bg-amber-50/80 rounded-lg p-3 border border-amber-200/50">
                              {draft.selectedWeapon ? (
                                <div className="flex items-center justify-between">
                                  <span className="font-medium text-amber-900">{draft.selectedWeapon}</span>
                                  {(() => {
                                    const weapon = [...SIMPLE_WEAPONS, ...MARTIAL_WEAPONS].find(w => w.name === draft.selectedWeapon);
                                    return weapon && (
                                      <span className="text-sm text-amber-700">{weapon.damage}</span>
                                    );
                                  })()}
                                </div>
                              ) : (
                                <span className="text-sm text-amber-600 italic">No weapon selected</span>
                              )}
                            </div>
                          </div>

                          {/* Armor */}
                          <div className="space-y-2">
                            <h3 className="text-sm font-bold text-amber-900 uppercase tracking-wide flex items-center gap-2">
                              <Shield className="w-4 h-4" />
                              Armor
                            </h3>
                            <div className="bg-amber-50/80 rounded-lg p-3 border border-amber-200/50">
                              {draft.selectedArmor ? (
                                <div className="flex items-center justify-between">
                                  <span className="font-medium text-amber-900">{draft.selectedArmor}</span>
                                  {draft.hasShield && (
                                    <Badge className="bg-amber-600/20 text-amber-800 border-amber-600/40">
                                      +Shield
                                    </Badge>
                                  )}
                                </div>
                              ) : (
                                <span className="text-sm text-amber-600 italic">No armor selected</span>
                              )}
                            </div>
                          </div>

                          {/* Gear/Tools */}
                          <div className="space-y-2">
                            <h3 className="text-sm font-bold text-amber-900 uppercase tracking-wide flex items-center gap-2">
                              <Wrench className="w-4 h-4" />
                              Gear & Tools
                            </h3>
                            <div className="bg-amber-50/80 rounded-lg p-3 border border-amber-200/50">
                              {draft.selectedGear ? (
                                <span className="font-medium text-amber-900">{draft.selectedGear}</span>
                              ) : (
                                <span className="text-sm text-amber-600 italic">No gear selected</span>
                              )}
                            </div>
                          </div>

                          {/* Background Equipment */}
                          {draft.background && (
                            <div className="space-y-2">
                              <h3 className="text-sm font-bold text-amber-900 uppercase tracking-wide flex items-center gap-2">
                                <Scroll className="w-4 h-4" />
                                Background Equipment
                              </h3>
                              <div className="bg-amber-50/80 rounded-lg p-3 border border-amber-200/50">
                                {draft.background.equipment ? (
                                  <div className="text-sm text-amber-900 whitespace-pre-line">
                                    {draft.background.equipment
                                      .replace(/###\s*/g, '')
                                      .replace(/\*\*/g, '')
                                      .replace(/\*/g, '')}
                                  </div>
                                ) : (
                                  <span className="text-sm text-amber-600 italic">No background equipment</span>
                                )}
                              </div>
                            </div>
                          )}

                          {/* Languages Summary */}
                          <div className="space-y-2 pt-4 border-t border-amber-200/50">
                            <h3 className="text-sm font-bold text-amber-900 uppercase tracking-wide flex items-center gap-2">
                              <MessageSquare className="w-4 h-4" />
                              Known Languages
                            </h3>
                            <div className="flex flex-wrap gap-2">
                              {knownLanguages.map((lang, idx) => (
                                <Badge 
                                  key={`known-${idx}`} 
                                  className="bg-green-100 text-green-800 border-green-300"
                                >
                                  {lang} (Racial)
                                </Badge>
                              ))}
                              {classLanguages.map((lang, idx) => (
                                <Badge 
                                  key={`class-${idx}`} 
                                  className="bg-purple-100 text-purple-800 border-purple-300"
                                >
                                  {lang} (Class)
                                </Badge>
                              ))}
                              {draft.selectedLanguages.map((lang, idx) => (
                                <Badge 
                                  key={`selected-${idx}`} 
                                  className="bg-amber-100 text-amber-800 border-amber-300"
                                >
                                  {lang} (Chosen)
                                </Badge>
                              ))}
                              {(knownLanguages.length === 0 && classLanguages.length === 0 && draft.selectedLanguages.length === 0) && (
                                <span className="text-sm text-amber-600 italic">No languages selected</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </ScrollArea>
                </div>
              </div>
            </div>
            );
          })()}

          {/* Step 7: Review - Official D&D 5e Character Sheet with Dark Glass Styling */}
          {STEPS[step].id === 'review' && (() => {
            // Calculate racial ability bonuses from the asi array
            const getRacialBonus = (ability: string): number => {
              if (!draft.race?.asi) return 0;
              let bonus = 0;
              const abilityLower = ability.toLowerCase();
              const abilityMap: Record<string, string[]> = {
                'str': ['strength', 'str'],
                'dex': ['dexterity', 'dex'],
                'con': ['constitution', 'con'],
                'int': ['intelligence', 'int'],
                'wis': ['wisdom', 'wis'],
                'cha': ['charisma', 'cha']
              };
              const validNames = abilityMap[abilityLower] || [];
              draft.race.asi.forEach(asi => {
                asi.attributes.forEach(attr => {
                  const attrLower = attr.toLowerCase();
                  if (validNames.some(name => attrLower.includes(name))) {
                    bonus += asi.value;
                  }
                });
              });
              return bonus;
            };
            
            // Calculate final ability scores with racial bonuses
            const finalStr = draft.str + getRacialBonus('str');
            const finalDex = draft.dex + getRacialBonus('dex');
            const finalCon = draft.con + getRacialBonus('con');
            const finalInt = draft.int + getRacialBonus('int');
            const finalWis = draft.wis + getRacialBonus('wis');
            const finalCha = draft.cha + getRacialBonus('cha');
            
            // Calculate modifiers from FINAL scores
            const strMod = Math.floor((finalStr - 10) / 2);
            const dexMod = Math.floor((finalDex - 10) / 2);
            const conMod = Math.floor((finalCon - 10) / 2);
            const intMod = Math.floor((finalInt - 10) / 2);
            const wisMod = Math.floor((finalWis - 10) / 2);
            const chaMod = Math.floor((finalCha - 10) / 2);
            
            // Proficiency bonus scales with level (D&D 5e rules)
            const profBonus = getProficiencyBonus(draft.level || 1);
            const characterLevel = draft.level || 1;
            
            // Calculate HP (D&D 5e rules: max HP at level 1, rolls for subsequent levels)
            const hitDieMatch = draft.dndClass?.hit_dice?.match(/d(\d+)/);
            const hitDieValue = hitDieMatch ? parseInt(hitDieMatch[1]) : 8;
            const level1HP = hitDieValue + conMod;
            
            // Calculate total HP for levels > 1 using stored rolls
            const calculateTotalHP = () => {
              if (characterLevel === 1) return Math.max(1, level1HP);
              // Level 1 gets max, subsequent levels use the stored rolls + CON mod each (min 1 per level per PHB)
              let totalHP = Math.max(1, level1HP);
              const rolls = draft.hpRolls || [];
              for (let i = 0; i < characterLevel - 1; i++) {
                const roll = rolls[i] || Math.ceil(hitDieValue / 2) + 1; // Use average if no roll stored
                totalHP += Math.max(1, roll + conMod); // Minimum 1 HP per level
              }
              return totalHP;
            };
            const maxHP = calculateTotalHP();
            
            // Hit Dice display (e.g., "5d10" for level 5 Fighter)
            const dieType = hitDieMatch ? `d${hitDieMatch[1]}` : 'd8';
            const hitDiceDisplay = `${characterLevel}${dieType}`;
            
            // Calculate AC following PHB armor rules
            // Light armor: base + full DEX
            // Medium armor: base + DEX (max +2)
            // Heavy armor: base only (no DEX)
            const getBaseAC = () => {
              const className = draft.dndClass?.name?.toLowerCase() || '';
              
              // Determine the active armor - check equipped inventory armor first, then fall back to selectedArmor
              const equippedArmorItem = draft.equippedArmor 
                ? draft.inventory.find(i => i.id === draft.equippedArmor)
                : null;
              const activeArmorName = equippedArmorItem?.name || draft.selectedArmor;
              
              // Use findArmorByName to properly match magic armor variants to their base type
              const armor = findArmorByName(activeArmorName);
              
              // Unarmored Defense check (no armor worn, can use shield for Barbarian)
              if (!armor || armor.type === 'none') {
                // Barbarian: 10 + DEX + CON (can use shield)
                if (className === 'barbarian') {
                  return 10 + dexMod + conMod;
                }
                // Monk: 10 + DEX + WIS (no shield)
                if (className === 'monk') {
                  return 10 + dexMod + wisMod;
                }
                // Normal unarmored: 10 + DEX
                return 10 + dexMod;
              }
              
              // Calculate AC based on armor type using PHB rules
              if (armor.type === 'light') {
                return armor.baseAC + dexMod;
              } else if (armor.type === 'medium') {
                return armor.baseAC + Math.min(dexMod, 2);
              } else if (armor.type === 'heavy') {
                return armor.baseAC;
              }
              return 10 + dexMod;
            };
            const magicACBonus = getMagicACBonus();
            // Check if shield is equipped from inventory or from hasShield toggle
            const hasEquippedShield = draft.equippedShield !== null || draft.hasShield;
            const totalAC = getBaseAC() + (hasEquippedShield ? 2 : 0) + magicACBonus;
            
            // Calculate speed with armor penalties
            const baseSpeed = draft.race?.speed?.walk || 30;
            const armorStrPenalty = getArmorStrengthPenalty();
            const speed = Math.max(0, baseSpeed - armorStrPenalty);
            const initiative = dexMod;
            
            // Check if proficient in Perception (will be calculated after skills are defined)
            const classSkillsTextPrecheck = (draft.dndClass?.prof_skills || '').toLowerCase();
            const bgSkillsTextPrecheck = (draft.background?.skill_proficiencies || '').toLowerCase();
            const allSkillsPrecheck = classSkillsTextPrecheck + ' ' + bgSkillsTextPrecheck;
            const isPerceptionProficient = allSkillsPrecheck.includes('perception');
            const passivePerception = 10 + wisMod + (isPerceptionProficient ? profBonus : 0);
            
            // Parse languages
            const parseKnownLanguages = () => {
              const langs: string[] = [];
              if (draft.race?.languages) {
                ALL_LANGUAGES.forEach(lang => {
                  if (draft.race?.languages?.toLowerCase().includes(lang.toLowerCase()) && !langs.includes(lang)) {
                    langs.push(lang);
                  }
                });
              }
              return langs;
            };
            const knownLangs = parseKnownLanguages();
            const classLangs: string[] = [];
            if (draft.dndClass?.name.toLowerCase() === 'druid') classLangs.push('Druidic');
            if (draft.dndClass?.name.toLowerCase() === 'rogue') classLangs.push("Thieves' Cant");
            const allLangs = Array.from(new Set([...knownLangs, ...classLangs, ...draft.selectedLanguages]));
            
            const savingThrows = draft.dndClass?.prof_saving_throws || '';
            
            const SKILLS = [
              { name: 'Acrobatics', ability: 'DEX', mod: dexMod, desc: 'Balance, tumbling, and aerial maneuvers', example: 'Walk a tightrope, land safely from a fall, dodge through obstacles' },
              { name: 'Animal Handling', ability: 'WIS', mod: wisMod, desc: 'Calm, control, or understand animals', example: 'Calm a spooked horse, train a pet, sense an animal\'s mood' },
              { name: 'Arcana', ability: 'INT', mod: intMod, desc: 'Knowledge of magic, spells, and magical creatures', example: 'Identify a spell, recall lore about magical items, recognize arcane symbols' },
              { name: 'Athletics', ability: 'STR', mod: strMod, desc: 'Climbing, jumping, swimming, and feats of strength', example: 'Climb a cliff, swim against a current, break down a door' },
              { name: 'Deception', ability: 'CHA', mod: chaMod, desc: 'Mislead others through lies or disguise', example: 'Bluff past a guard, forge a document, maintain a false identity' },
              { name: 'History', ability: 'INT', mod: intMod, desc: 'Recall lore about events, places, and cultures', example: 'Remember an ancient battle, identify a noble house\'s heraldry' },
              { name: 'Insight', ability: 'WIS', mod: wisMod, desc: 'Determine true intentions and read body language', example: 'Sense if someone is lying, detect hidden motives, read emotions' },
              { name: 'Intimidation', ability: 'CHA', mod: chaMod, desc: 'Influence through threats and hostile actions', example: 'Frighten prisoners, stare down a rival, demand information' },
              { name: 'Investigation', ability: 'INT', mod: intMod, desc: 'Find clues and make deductions', example: 'Search for secret doors, analyze crime scenes, decode ciphers' },
              { name: 'Medicine', ability: 'WIS', mod: wisMod, desc: 'Diagnose illness and stabilize the dying', example: 'Stabilize a dying ally, diagnose a disease, treat poison' },
              { name: 'Nature', ability: 'INT', mod: intMod, desc: 'Knowledge of terrain, plants, weather, and animals', example: 'Identify a plant, predict weather, recall facts about beasts' },
              { name: 'Perception', ability: 'WIS', mod: wisMod, desc: 'Spot, hear, or detect hidden things', example: 'Notice an ambush, hear whispered conversation, spot a trap' },
              { name: 'Performance', ability: 'CHA', mod: chaMod, desc: 'Entertain through music, dance, acting, or storytelling', example: 'Play an instrument, deliver a speech, act in a play' },
              { name: 'Persuasion', ability: 'CHA', mod: chaMod, desc: 'Influence through tact, charm, or good nature', example: 'Negotiate a deal, convince a guard, inspire allies' },
              { name: 'Religion', ability: 'INT', mod: intMod, desc: 'Knowledge of deities, rites, and religious symbols', example: 'Identify a god\'s symbol, recall religious practices, recognize holy sites' },
              { name: 'Sleight of Hand', ability: 'DEX', mod: dexMod, desc: 'Manual trickery and fine motor skills', example: 'Pick a pocket, plant an item, perform card tricks' },
              { name: 'Stealth', ability: 'DEX', mod: dexMod, desc: 'Hide and move silently', example: 'Sneak past guards, hide in shadows, follow someone unseen' },
              { name: 'Survival', ability: 'WIS', mod: wisMod, desc: 'Track creatures, navigate, and live off the land', example: 'Follow tracks, find food and water, avoid natural hazards' },
            ];
            
            // AC breakdown for display - follows PHB armor rules exactly
            // This must match the getBaseAC() calculation used for totalAC
            const getACBreakdown = () => {
              const breakdown: { label: string; value: number; note?: string }[] = [];
              let armorType: 'none' | 'light' | 'medium' | 'heavy' = 'none';
              let calculatedTotal = 0;
              const className = draft.dndClass?.name?.toLowerCase() || '';
              
              // Determine the active armor - check equipped inventory armor first, then fall back to selectedArmor
              const equippedArmorItem = draft.equippedArmor 
                ? draft.inventory.find(i => i.id === draft.equippedArmor)
                : null;
              const activeArmorName = equippedArmorItem?.name || draft.selectedArmor;
              
              // Use findArmorByName to properly match magic armor variants to their base type
              const armor = findArmorByName(activeArmorName);
              
              if (!armor || armor.type === 'none') {
                // Unarmored Defense for Barbarian and Monk
                if (className === 'barbarian') {
                  breakdown.push({ label: 'Unarmored Defense (Barbarian)', value: 10, note: '10 + DEX + CON' });
                  breakdown.push({ label: 'DEX Modifier', value: dexMod });
                  breakdown.push({ label: 'CON Modifier', value: conMod });
                  calculatedTotal = 10 + dexMod + conMod;
                } else if (className === 'monk') {
                  breakdown.push({ label: 'Unarmored Defense (Monk)', value: 10, note: '10 + DEX + WIS' });
                  breakdown.push({ label: 'DEX Modifier', value: dexMod });
                  breakdown.push({ label: 'WIS Modifier', value: wisMod });
                  calculatedTotal = 10 + dexMod + wisMod;
                } else {
                  breakdown.push({ label: 'Unarmored Base', value: 10 });
                  breakdown.push({ label: 'DEX Modifier', value: dexMod });
                  calculatedTotal = 10 + dexMod;
                }
              } else {
                armorType = armor.type as 'light' | 'medium' | 'heavy';
                let dexContribution = 0;
                
                // Display the actual armor name (which may be a magic variant) with type
                const displayName = activeArmorName || armor.name;
                breakdown.push({ label: `${displayName} (${armorType})`, value: armor.baseAC });
                
                // Calculate DEX contribution per PHB rules
                if (armorType === 'light') {
                  // Light armor: add full DEX modifier
                  dexContribution = dexMod;
                  breakdown.push({ label: 'DEX Modifier', value: dexContribution });
                } else if (armorType === 'medium') {
                  // Medium armor: DEX modifier capped at +2 (but can still be negative)
                  dexContribution = Math.min(dexMod, 2);
                  const note = dexMod > 2 ? `(your +${dexMod} capped to +2)` : '';
                  breakdown.push({ label: 'DEX (max +2)', value: dexContribution, note });
                } else if (armorType === 'heavy') {
                  // Heavy armor: no DEX bonus or penalty
                  dexContribution = 0;
                  if (dexMod !== 0) {
                    breakdown.push({ label: 'DEX Modifier', value: 0, note: `(your ${dexMod >= 0 ? '+' : ''}${dexMod} ignored)` });
                  }
                }
                
                calculatedTotal = armor.baseAC + dexContribution;
              }
              
              // Check for shield from inventory or from hasShield toggle
              const hasEquippedShield = draft.equippedShield !== null || draft.hasShield;
              if (hasEquippedShield) {
                const shieldItem = draft.equippedShield 
                  ? draft.inventory.find(i => i.id === draft.equippedShield)
                  : null;
                const shieldLabel = shieldItem ? shieldItem.name : 'Shield';
                breakdown.push({ label: shieldLabel, value: 2 });
                calculatedTotal += 2;
              }
              
              // Add magic item AC bonuses
              const magicBonus = getMagicACBonus();
              if (magicBonus > 0) {
                const magicItems = draft.inventory.filter(item => (item.equipped || item.attuned) && item.acBonus).map(i => i.name);
                breakdown.push({ 
                  label: 'Magic Items', 
                  value: magicBonus, 
                  note: magicItems.length > 0 ? `(${magicItems.join(', ')})` : undefined 
                });
                calculatedTotal += magicBonus;
              }
              
              return { breakdown, armorType, calculatedTotal };
            };
            const { breakdown: acBreakdown, armorType: selectedArmorType, calculatedTotal: breakdownTotal } = getACBreakdown();
            
            // Parse racial senses (darkvision, etc.)
            const parseSenses = () => {
              const senses: { name: string; range?: string; desc: string }[] = [];
              const vision = draft.race?.vision || '';
              if (vision.toLowerCase().includes('darkvision')) {
                const rangeMatch = vision.match(/(\d+)\s*(?:feet|ft)/i);
                senses.push({ 
                  name: 'Darkvision', 
                  range: rangeMatch ? `${rangeMatch[1]} ft.` : '60 ft.',
                  desc: 'See in dim light as bright light, darkness as dim light (no color).'
                });
              }
              if (vision.toLowerCase().includes('superior darkvision')) {
                senses.push({ name: 'Superior Darkvision', range: '120 ft.', desc: 'Extended darkvision range.' });
              }
              if (vision.toLowerCase().includes('blindsight')) {
                senses.push({ name: 'Blindsight', desc: 'Perceive surroundings without relying on sight.' });
              }
              if (vision.toLowerCase().includes('tremorsense')) {
                senses.push({ name: 'Tremorsense', desc: 'Detect creatures through ground vibrations.' });
              }
              return senses;
            };
            const senses = parseSenses();
            
            // Carrying capacity (STR x 15) per PHB, with size adjustments
            // Small creatures: normal capacity (Powerful Build races like halflings can carry more)
            // Tiny creatures: halved capacity
            // Large creatures: doubled capacity
            const sizeRaw = draft.race?.size_raw?.toLowerCase() || 'medium';
            const hasPowerfulBuild = (draft.race?.traits || '').toLowerCase().includes('powerful build');
            
            // Size multiplier for carrying capacity (PHB rules)
            let sizeMultiplier = 1;
            if (sizeRaw.includes('tiny')) sizeMultiplier = 0.5;
            else if (sizeRaw.includes('large')) sizeMultiplier = 2;
            else if (sizeRaw.includes('huge')) sizeMultiplier = 4;
            else if (sizeRaw.includes('gargantuan')) sizeMultiplier = 8;
            
            // Powerful Build trait (Orcs, Goliaths, etc.) counts as one size larger
            if (hasPowerfulBuild && sizeMultiplier < 2) sizeMultiplier *= 2;
            
            const carryingCapacity = Math.floor(finalStr * 15 * sizeMultiplier);
            const pushDragLift = Math.floor(finalStr * 30 * sizeMultiplier);
            
            // Encumbrance thresholds per PHB Variant Encumbrance rules (also affected by size)
            const encumberedThreshold = Math.floor(finalStr * 5 * sizeMultiplier);  // Speed -10 ft
            const heavilyEncumberedThreshold = Math.floor(finalStr * 10 * sizeMultiplier);  // Speed -20 ft, disadvantage on ability checks, attacks, saves using STR, DEX, CON
            
            // Calculate current carry weight
            const calculateCarryWeight = () => {
              let totalWeight = 0;
              
              // Weapon weight
              if (draft.selectedWeapon) {
                const weapon = [...SIMPLE_WEAPONS, ...MARTIAL_WEAPONS].find(w => w.name === draft.selectedWeapon);
                if (weapon) totalWeight += weapon.weight || 0;
              }
              
              // Armor weight
              if (draft.selectedArmor) {
                const armor = ARMOR_OPTIONS.find(a => a.name === draft.selectedArmor);
                if (armor) totalWeight += armor.weight || 0;
              }
              
              // Shield weight
              if (draft.hasShield) {
                totalWeight += SHIELD_WEIGHT;
              }
              
              // Gear pack weight
              if (draft.selectedGear) {
                const gear = GEAR_PACKS.find(g => g.name === draft.selectedGear);
                if (gear) totalWeight += gear.weight || 0;
              }
              
              // Coin weight (50 coins = 1 lb per PHB)
              // Default starting gold is 15 GP
              const coins = draft.coins || { cp: 0, sp: 0, ep: 0, gp: 15, pp: 0 };
              const totalCoins = coins.cp + coins.sp + coins.ep + coins.gp + coins.pp;
              totalWeight += totalCoins / COINS_PER_POUND;
              
              return Math.round(totalWeight * 10) / 10; // Round to 1 decimal
            };
            const currentCarryWeight = calculateCarryWeight();
            
            // Determine encumbrance status
            const getEncumbranceStatus = () => {
              if (currentCarryWeight > carryingCapacity) {
                return { status: 'overloaded', color: 'red', effects: 'Speed 0, cannot move' };
              } else if (currentCarryWeight > heavilyEncumberedThreshold) {
                return { status: 'heavily encumbered', color: 'orange', effects: 'Speed -20 ft, disadvantage on STR/DEX/CON checks, attacks, and saves' };
              } else if (currentCarryWeight > encumberedThreshold) {
                return { status: 'encumbered', color: 'yellow', effects: 'Speed -10 ft' };
              }
              return { status: 'normal', color: 'green', effects: 'No penalties' };
            };
            const encumbranceStatus = getEncumbranceStatus();
            
            // Parse weapon proficiencies
            const weaponProfs = draft.dndClass?.prof_weapons || 'None';
            const armorProfs = draft.dndClass?.prof_armor || 'None';
            const toolProfs = draft.dndClass?.prof_tools || draft.background?.tool_proficiencies || 'None';
            
            const classSkillsText = (draft.dndClass?.prof_skills || '').toLowerCase();
            const bgSkillsText = (draft.background?.skill_proficiencies || '').toLowerCase();
            const allSkillsText = classSkillsText + ' ' + bgSkillsText;
            
            const cleanMarkdown = (text: string) => {
              return text.replace(/###\s*/g, '').replace(/\*\*\*/g, '').replace(/\*\*/g, '').replace(/\*/g, '').replace(/__/g, '').replace(/_/g, ' ').trim();
            };
            
            return (
            <div className="h-full flex animate-in fade-in gap-4">
              {/* Left Sidebar - Character Summary */}
              <div className="w-80 flex-shrink-0">
                <ScrollArea className="h-[calc(100vh-200px)]">
                  <div className="space-y-3 pr-2">
                    {/* Character Identity Card */}
                    <Card className="parchment-light border-amber-300">
                      <CardContent className="p-4">
                        <div className="text-center mb-3">
                          <h2 className="text-2xl font-display text-amber-900">{draft.name || 'Unnamed Hero'}</h2>
                          <p className="text-amber-700 text-sm">
                            {draft.gender && `${draft.gender.charAt(0).toUpperCase() + draft.gender.slice(1)} `}
                            {draft.race?.name} {draft.dndClass?.name}
                          </p>
                          {draft.background && (
                            <Badge className="mt-1 bg-amber-200 text-amber-800 border-amber-400 text-xs">
                              {draft.background.name}
                            </Badge>
                          )}
                        </div>
                        
                        {/* Subclass */}
                        {draft.selectedSubclass && (
                          <div className="mt-3 p-2 bg-purple-100 rounded-lg border border-purple-300">
                            <div className="flex items-center gap-2">
                              <Sparkles className="w-4 h-4 text-purple-600" />
                              <span className="font-bold text-purple-800 text-sm">{draft.selectedSubclass.name}</span>
                            </div>
                            {draft.subclassChoice && (
                              <div className="text-xs text-purple-600 mt-1">{draft.subclassChoice}</div>
                            )}
                          </div>
                        )}
                        
                        {/* Level & Alignment */}
                        <div className="grid grid-cols-2 gap-2 mt-3">
                          <div className="bg-amber-100 rounded-lg p-2 text-center border border-amber-300">
                            <div className="text-2xl font-display text-amber-800">{characterLevel}</div>
                            <div className="text-xs text-amber-600 uppercase">Level</div>
                          </div>
                          <div className="bg-amber-100 rounded-lg p-2 text-center border border-amber-300">
                            <div className="text-sm font-bold text-amber-800">
                              {draft.alignment ? draft.alignment.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') : '—'}
                            </div>
                            <div className="text-xs text-amber-600 uppercase">Alignment</div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                    
                    {/* Ability Scores */}
                    <Card className="parchment-light border-amber-300">
                      <CardContent className="p-4">
                        <h3 className="text-sm font-bold text-amber-800 uppercase tracking-wide mb-3 text-center border-b border-amber-300 pb-2">
                          Ability Scores
                        </h3>
                        <div className="grid grid-cols-2 gap-2">
                          {[
                            { name: 'STR', full: 'Strength', base: draft.str, bonus: getRacialBonus('str'), final: finalStr, mod: strMod },
                            { name: 'DEX', full: 'Dexterity', base: draft.dex, bonus: getRacialBonus('dex'), final: finalDex, mod: dexMod },
                            { name: 'CON', full: 'Constitution', base: draft.con, bonus: getRacialBonus('con'), final: finalCon, mod: conMod },
                            { name: 'INT', full: 'Intelligence', base: draft.int, bonus: getRacialBonus('int'), final: finalInt, mod: intMod },
                            { name: 'WIS', full: 'Wisdom', base: draft.wis, bonus: getRacialBonus('wis'), final: finalWis, mod: wisMod },
                            { name: 'CHA', full: 'Charisma', base: draft.cha, bonus: getRacialBonus('cha'), final: finalCha, mod: chaMod },
                          ].map((stat) => (
                            <div key={stat.name} className="bg-amber-100 rounded-lg p-2 text-center border border-amber-300">
                              <div className="text-xs font-bold text-amber-700 uppercase">{stat.name}</div>
                              <div className="text-2xl font-display text-amber-900">{stat.final}</div>
                              <div className={`text-sm font-bold ${stat.mod >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                                {stat.mod >= 0 ? `+${stat.mod}` : stat.mod}
                              </div>
                              {stat.bonus !== 0 && (
                                <div className="text-[10px] text-purple-700">+{stat.bonus} racial</div>
                              )}
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                    
                    {/* Combat Stats */}
                    <Card className="parchment-light border-amber-300">
                      <CardContent className="p-4">
                        <div className="grid grid-cols-4 gap-2 text-center">
                          <div className="bg-red-100 rounded-lg p-2 border border-red-300">
                            <div className="text-2xl font-display text-red-700">{maxHP}</div>
                            <div className="text-[10px] text-red-600 uppercase">HP</div>
                          </div>
                          <div className="bg-blue-100 rounded-lg p-2 border border-blue-300">
                            <div className="text-2xl font-display text-blue-700">{totalAC}</div>
                            <div className="text-[10px] text-blue-600 uppercase">AC</div>
                          </div>
                          <div className="bg-green-100 rounded-lg p-2 border border-green-300">
                            <div className={`text-2xl font-display ${initiative >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                              {initiative >= 0 ? `+${initiative}` : initiative}
                            </div>
                            <div className="text-[10px] text-green-600 uppercase">Init</div>
                          </div>
                          <div className="bg-amber-200 rounded-lg p-2 border border-amber-400">
                            <div className="text-2xl font-display text-amber-800">{speed}</div>
                            <div className="text-[10px] text-amber-700 uppercase">Speed</div>
                          </div>
                        </div>
                        
                        {/* Hit Points Detail with roll breakdown for levels > 1 */}
                        <div className="mt-3 p-2 bg-amber-100 rounded-lg border border-amber-300">
                          <div className="flex items-center gap-2 text-xs">
                            <Heart className="w-4 h-4 text-red-600" />
                            <span className="text-amber-800 font-bold">Hit Points Breakdown</span>
                          </div>
                          <div className="text-xs text-amber-700 mt-1">
                            {characterLevel === 1 ? (
                              <span>Level 1: {hitDieValue} (max {draft.dndClass?.hit_dice || 'd8'}) + {conMod >= 0 ? `+${conMod}` : conMod} CON = <strong className="text-red-700">{maxHP}</strong></span>
                            ) : (
                              <ScrollArea className="max-h-24">
                                <div className="space-y-0.5">
                                  <div>Level 1: {hitDieValue} (max) + {conMod >= 0 ? `+${conMod}` : conMod} CON = {Math.max(1, level1HP)}</div>
                                  {(draft.hpRolls || []).map((roll, idx) => {
                                    const rawGain = roll + conMod;
                                    const actualGain = Math.max(1, rawGain);
                                    return (
                                      <div key={idx} className="text-amber-600">
                                        Level {idx + 2}: rolled {roll} + {conMod >= 0 ? `+${conMod}` : conMod} CON = {rawGain < 1 ? `${rawGain} → ${actualGain} (min 1)` : actualGain}
                                      </div>
                                    );
                                  })}
                                  <div className="font-bold text-red-700 pt-1 border-t border-amber-300">Total HP: {maxHP}</div>
                                </div>
                              </ScrollArea>
                            )}
                          </div>
                        </div>
                        
                        {/* Proficiency & Hit Dice */}
                        <div className="grid grid-cols-2 gap-2 mt-2">
                          <div className="bg-amber-100 rounded-lg p-2 flex items-center gap-2 border border-amber-300">
                            <div className="text-lg font-bold text-amber-800">+{profBonus}</div>
                            <div className="text-xs text-amber-700">Proficiency</div>
                          </div>
                          <div className="bg-amber-100 rounded-lg p-2 flex items-center gap-2 border border-amber-300">
                            <div className="text-lg font-bold text-amber-800">{hitDiceDisplay}</div>
                            <div className="text-xs text-amber-700">Hit Dice</div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                    
                    {/* Saving Throws */}
                    <Card className="parchment-light border-amber-300">
                      <CardContent className="p-4">
                        <h3 className="text-sm font-bold text-amber-800 uppercase tracking-wide mb-3 flex items-center gap-2">
                          <Shield className="w-4 h-4" />
                          Saving Throws
                        </h3>
                        <div className="space-y-1">
                          {(() => {
                            const magicSaveBonus = getMagicSaveBonus();
                            return [
                              { name: 'Strength', mod: strMod },
                              { name: 'Dexterity', mod: dexMod },
                              { name: 'Constitution', mod: conMod },
                              { name: 'Intelligence', mod: intMod },
                              { name: 'Wisdom', mod: wisMod },
                              { name: 'Charisma', mod: chaMod },
                            ].map((save) => {
                              const isProficient = savingThrows.toLowerCase().includes(save.name.toLowerCase().slice(0, 3));
                              const total = save.mod + (isProficient ? profBonus : 0) + magicSaveBonus;
                              return (
                                <div key={save.name} className={`flex items-center gap-2 text-sm p-1.5 rounded ${isProficient ? 'bg-green-100' : ''}`}>
                                  <div className={`w-3 h-3 rounded-full border-2 ${isProficient ? 'bg-amber-600 border-amber-500' : 'border-amber-400'}`}></div>
                                  <span className={`w-8 font-bold ${total >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                                    {total >= 0 ? `+${total}` : total}
                                  </span>
                                  <span className={`${isProficient ? 'text-amber-900' : 'text-amber-700'}`}>{save.name}</span>
                                  {magicSaveBonus > 0 && (
                                    <span className="text-xs text-purple-600">(+{magicSaveBonus} magic)</span>
                                  )}
                                </div>
                              );
                            });
                          })()}
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                </ScrollArea>
              </div>
              
              {/* Main Content Area */}
              <div className="flex-1 min-w-0">
                <ScrollArea className="h-[calc(100vh-200px)]">
                  <div className="space-y-4 pr-2">
                    {/* Skills Section - Expanded with descriptions */}
                    <Card className="parchment-light border-amber-300">
                      <CardContent className="p-4">
                        <h3 className="text-sm font-bold text-amber-800 uppercase tracking-wide mb-3 flex items-center gap-2 border-b border-amber-300 pb-2">
                          <Star className="w-4 h-4" />
                          Skills
                          <span className="text-xs font-normal text-amber-600 ml-auto">Hover for details</span>
                        </h3>
                        <div className="space-y-1">
                          {SKILLS.map((skill) => {
                            const isProficient = allSkillsText.includes(skill.name.toLowerCase());
                            const total = skill.mod + (isProficient ? profBonus : 0);
                            return (
                              <Tooltip key={skill.name}>
                                <TooltipTrigger asChild>
                                  <div className={`flex items-center gap-2 text-sm p-2 rounded cursor-help transition-colors hover:bg-amber-200/50 ${isProficient ? 'bg-green-100 hover:bg-green-200/70' : ''}`}>
                                    <div className={`w-3 h-3 rounded-full border-2 flex-shrink-0 ${isProficient ? 'bg-amber-600 border-amber-500' : 'border-amber-400'}`}></div>
                                    <span className={`w-8 font-bold ${total >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                                      {total >= 0 ? `+${total}` : total}
                                    </span>
                                    <span className={`flex-1 ${isProficient ? 'text-amber-900 font-medium' : 'text-amber-700'}`}>{skill.name}</span>
                                    <span className="text-amber-600 text-xs bg-amber-100 px-1.5 py-0.5 rounded">({skill.ability})</span>
                                  </div>
                                </TooltipTrigger>
                                <TooltipContent side="right" className="max-w-xs bg-amber-50 border-amber-300 text-amber-900 p-3">
                                  <div className="space-y-2">
                                    <div className="font-bold text-amber-800">{skill.name} ({skill.ability})</div>
                                    <p className="text-sm">{skill.desc}</p>
                                    <div className="text-xs text-amber-700 border-t border-amber-200 pt-2">
                                      <span className="font-medium">Examples:</span> {skill.example}
                                    </div>
                                    <div className="text-xs text-amber-600">
                                      Modifier: {skill.mod >= 0 ? `+${skill.mod}` : skill.mod} {isProficient && `+ ${profBonus} (proficiency) = ${total >= 0 ? `+${total}` : total}`}
                                    </div>
                                  </div>
                                </TooltipContent>
                              </Tooltip>
                            );
                          })}
                        </div>
                        <div className="mt-3 pt-3 border-t border-amber-300">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-amber-800 text-sm font-bold">Passive Wisdom (Perception)</span>
                            <span className="text-xl font-display text-amber-700">{passivePerception}</span>
                          </div>
                          <div className="text-xs text-amber-600">
                            10 + WIS ({wisMod >= 0 ? `+${wisMod}` : wisMod}){isPerceptionProficient && ` + Proficiency (+${profBonus})`} = {passivePerception}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                    
                    {/* Combat Statistics */}
                    <Card className="parchment-light border-amber-300">
                      <CardContent className="p-4">
                        <h3 className="text-sm font-bold text-amber-800 uppercase tracking-wide mb-3 flex items-center gap-2 border-b border-amber-300 pb-2">
                          <Shield className="w-4 h-4" />
                          Combat Statistics
                        </h3>
                        <div className="grid grid-cols-2 gap-4">
                          {/* AC Breakdown */}
                          <div className="bg-amber-100 rounded-lg p-3 border border-amber-300">
                            <div className="flex items-center justify-between mb-2">
                              <span className="font-bold text-amber-800">Armor Class</span>
                              <span className="text-2xl font-display text-blue-700">{totalAC}</span>
                            </div>
                            <div className="text-xs text-amber-700 space-y-1">
                              {acBreakdown.map((item, idx) => (
                                <div key={idx} className="flex justify-between items-start">
                                  <span className="flex-1">{item.label}:</span>
                                  <div className="text-right">
                                    <span className="font-medium">{item.value >= 0 && idx > 0 ? '+' : ''}{item.value}</span>
                                    {item.note && <div className="text-amber-500 text-[10px]">{item.note}</div>}
                                  </div>
                                </div>
                              ))}
                              <div className="border-t border-amber-300 pt-1 flex justify-between font-bold">
                                <span>Total AC:</span>
                                <span className="text-blue-700">{totalAC}</span>
                              </div>
                            </div>
                          </div>
                          
                          {/* Senses */}
                          <div className="bg-purple-50 rounded-lg p-3 border border-purple-300">
                            <div className="font-bold text-purple-800 mb-2 flex items-center gap-2">
                              <Eye className="w-4 h-4" />
                              Senses
                            </div>
                            {senses.length > 0 ? (
                              <div className="space-y-2">
                                {senses.map((sense, idx) => (
                                  <div key={idx} className="text-sm">
                                    <div className="font-medium text-purple-700">
                                      {sense.name} {sense.range && <span className="text-purple-600">({sense.range})</span>}
                                    </div>
                                    <div className="text-xs text-purple-600">{sense.desc}</div>
                                  </div>
                                ))}
                                <div className="text-xs text-amber-700 pt-1 border-t border-purple-200">
                                  Passive Perception: {passivePerception}
                                </div>
                              </div>
                            ) : (
                              <div className="text-sm text-amber-700">
                                <div>Normal Vision</div>
                                <div className="text-xs text-amber-600 mt-1">Passive Perception: {passivePerception}</div>
                              </div>
                            )}
                          </div>
                          
                          {/* Carrying Capacity & Weight */}
                          <div className={`rounded-lg p-3 border ${
                            encumbranceStatus.color === 'red' ? 'bg-red-50 border-red-300' :
                            encumbranceStatus.color === 'orange' ? 'bg-orange-50 border-orange-300' :
                            encumbranceStatus.color === 'yellow' ? 'bg-yellow-50 border-yellow-300' :
                            'bg-amber-100 border-amber-300'
                          }`}>
                            <div className="font-bold text-amber-800 mb-2 flex items-center gap-2">
                              <Package className="w-4 h-4" />
                              Carrying Capacity
                            </div>
                            
                            {/* Weight Bar */}
                            <div className="mb-2">
                              <div className="flex justify-between text-xs mb-1">
                                <span className="text-amber-700">Current Load</span>
                                <span className={`font-bold ${
                                  encumbranceStatus.color === 'red' ? 'text-red-600' :
                                  encumbranceStatus.color === 'orange' ? 'text-orange-600' :
                                  encumbranceStatus.color === 'yellow' ? 'text-yellow-600' :
                                  'text-green-600'
                                }`}>
                                  {currentCarryWeight} / {carryingCapacity} lbs
                                </span>
                              </div>
                              <div className="h-2 bg-amber-200 rounded-full overflow-hidden">
                                <div 
                                  className={`h-full transition-all ${
                                    encumbranceStatus.color === 'red' ? 'bg-red-500' :
                                    encumbranceStatus.color === 'orange' ? 'bg-orange-500' :
                                    encumbranceStatus.color === 'yellow' ? 'bg-yellow-500' :
                                    'bg-green-500'
                                  }`}
                                  style={{ width: `${Math.min((currentCarryWeight / carryingCapacity) * 100, 100)}%` }}
                                />
                              </div>
                            </div>
                            
                            {/* Encumbrance Status */}
                            {encumbranceStatus.status !== 'normal' && (
                              <div className={`text-xs p-2 rounded mb-2 ${
                                encumbranceStatus.color === 'red' ? 'bg-red-100 text-red-700' :
                                encumbranceStatus.color === 'orange' ? 'bg-orange-100 text-orange-700' :
                                'bg-yellow-100 text-yellow-700'
                              }`}>
                                <div className="font-bold uppercase">{encumbranceStatus.status}</div>
                                <div>{encumbranceStatus.effects}</div>
                              </div>
                            )}
                            
                            <div className="text-sm space-y-1">
                              <div className="flex justify-between">
                                <span className="text-amber-700">Max Carry:</span>
                                <span className="font-medium text-amber-900">{carryingCapacity} lbs</span>
                              </div>
                              <div className="flex justify-between text-xs">
                                <span className="text-amber-600">Encumbered at:</span>
                                <span className="text-amber-700">{encumberedThreshold} lbs</span>
                              </div>
                              <div className="flex justify-between text-xs">
                                <span className="text-amber-600">Heavily Encumbered at:</span>
                                <span className="text-amber-700">{heavilyEncumberedThreshold} lbs</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-amber-700">Push/Drag/Lift:</span>
                                <span className="font-medium text-amber-900">{pushDragLift} lbs</span>
                              </div>
                            </div>
                          </div>
                          
                          {/* Movement & Initiative */}
                          {(() => {
                            // Calculate effective speed based on encumbrance AND armor strength penalty
                            let encumbranceReduction = 0;
                            if (encumbranceStatus.status === 'overloaded') encumbranceReduction = speed; // Speed 0
                            else if (encumbranceStatus.status === 'heavily encumbered') encumbranceReduction = 20;
                            else if (encumbranceStatus.status === 'encumbered') encumbranceReduction = 10;
                            
                            // Note: speed already includes armorStrPenalty from earlier calculation
                            // Now we apply encumbrance on top of that
                            const totalReduction = encumbranceReduction + armorStrPenalty;
                            const effectiveSpeed = Math.max(0, baseSpeed - totalReduction);
                            const hasPenalty = totalReduction > 0;
                            
                            return (
                              <div className={`rounded-lg p-3 border ${
                                hasPenalty ? 'bg-yellow-50 border-yellow-300' : 'bg-green-50 border-green-300'
                              }`}>
                                <div className={`font-bold mb-2 flex items-center gap-2 ${
                                  hasPenalty ? 'text-yellow-800' : 'text-green-800'
                                }`}>
                                  <Zap className="w-4 h-4" />
                                  Movement & Initiative
                                </div>
                                <div className="text-sm space-y-1">
                                  <div className="flex justify-between">
                                    <span className={hasPenalty ? 'text-yellow-700' : 'text-green-700'}>Speed:</span>
                                    <span className={`font-medium ${hasPenalty ? 'text-yellow-900' : 'text-green-900'}`}>
                                      {effectiveSpeed} ft.
                                      {totalReduction > 0 && baseSpeed > 0 && (
                                        <span className="text-red-500 text-xs ml-1">(-{totalReduction})</span>
                                      )}
                                    </span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span className={hasPenalty ? 'text-yellow-700' : 'text-green-700'}>Initiative:</span>
                                    <span className={`font-medium ${hasPenalty ? 'text-yellow-900' : 'text-green-900'}`}>
                                      {initiative >= 0 ? `+${initiative}` : initiative}
                                    </span>
                                  </div>
                                </div>
                                {hasPenalty && (
                                  <div className="text-xs text-yellow-600 mt-2 space-y-0.5">
                                    <div>Base speed: {baseSpeed} ft.</div>
                                    {armorStrPenalty > 0 && (
                                      <div className="text-red-600">Heavy armor STR req. not met: -{armorStrPenalty} ft</div>
                                    )}
                                    {encumbranceReduction > 0 && (
                                      <div>Encumbrance: -{encumbranceReduction} ft</div>
                                    )}
                                  </div>
                                )}
                                {!hasPenalty && (
                                  <div className="text-xs text-green-600 mt-2">
                                    Initiative = DEX modifier ({dexMod >= 0 ? `+${dexMod}` : dexMod})
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                      </CardContent>
                    </Card>
                    
                    {/* Proficiencies Section */}
                    <Card className="parchment-light border-amber-300">
                      <CardContent className="p-4">
                        <h3 className="text-sm font-bold text-amber-800 uppercase tracking-wide mb-3 border-b border-amber-300 pb-2">
                          Proficiencies
                        </h3>
                        <div className="grid grid-cols-2 gap-4">
                          {draft.dndClass?.prof_armor && (
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 text-amber-800">
                                <Shield className="w-4 h-4" />
                                <span className="font-bold text-sm">Armor</span>
                              </div>
                              <p className="text-amber-700 text-sm pl-6">{draft.dndClass.prof_armor}</p>
                            </div>
                          )}
                          {draft.dndClass?.prof_weapons && (
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 text-amber-800">
                                <Sword className="w-4 h-4" />
                                <span className="font-bold text-sm">Weapons</span>
                              </div>
                              <p className="text-amber-700 text-sm pl-6">{draft.dndClass.prof_weapons}</p>
                            </div>
                          )}
                          {(draft.dndClass?.prof_tools || draft.background?.tool_proficiencies) && (
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 text-amber-800">
                                <Wand2 className="w-4 h-4" />
                                <span className="font-bold text-sm">Tools</span>
                              </div>
                              <p className="text-amber-700 text-sm pl-6">
                                {[draft.dndClass?.prof_tools, draft.background?.tool_proficiencies].filter(Boolean).join(', ') || 'None'}
                              </p>
                            </div>
                          )}
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 text-amber-800">
                              <MessageSquare className="w-4 h-4" />
                              <span className="font-bold text-sm">Languages</span>
                            </div>
                            <p className="text-amber-700 text-sm pl-6">{allLangs.length > 0 ? allLangs.join(', ') : 'Common'}</p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                    
                    {/* Features & Traits */}
                    <Card className="parchment-light border-amber-300">
                      <CardContent className="p-4">
                        <h3 className="text-sm font-bold text-amber-800 uppercase tracking-wide mb-3 border-b border-amber-300 pb-2">
                          Features & Traits
                        </h3>
                        <div className="space-y-4">
                          {/* Racial Traits */}
                          {draft.race && (
                              <div className="bg-purple-50 rounded-lg p-3 border border-purple-300">
                                <div className="flex items-center gap-2 text-purple-700 mb-2">
                                  <Users className="w-4 h-4" />
                                  <span className="font-bold">{draft.race.name} Racial Traits</span>
                                </div>
                                <div className="space-y-1 text-sm text-amber-800">
                                  <p><span className="text-amber-900 font-medium">Size:</span> {draft.race.size_raw || draft.race.size}</p>
                                  <p><span className="text-amber-900 font-medium">Speed:</span> {speed} ft.</p>
                                  {draft.race.vision && (
                                    <p><span className="text-amber-900 font-medium">Vision:</span> {draft.race.vision.split('.')[0]}</p>
                                  )}
                                  {draft.race.asi_desc && (
                                    <p><span className="text-green-700 font-medium">Ability Scores:</span> {cleanMarkdown(draft.race.asi_desc)}</p>
                                  )}
                                  {draft.race.traits && (
                                    <details className="mt-2">
                                      <summary className="text-purple-700 text-sm cursor-pointer hover:text-purple-900 font-medium">
                                        View Racial Traits
                                      </summary>
                                      <div className="mt-2 p-2 bg-purple-100 rounded text-amber-700 text-sm whitespace-pre-wrap">
                                        {cleanMarkdown(draft.race.traits)}
                                      </div>
                                    </details>
                                  )}
                                </div>
                              </div>
                            )}
                            
                            {/* Class Features */}
                            {draft.dndClass && (
                              <div className="bg-blue-50 rounded-lg p-3 border border-blue-300">
                                <div className="flex items-center gap-2 text-blue-700 mb-2">
                                  <BookOpen className="w-4 h-4" />
                                  <span className="font-bold">{draft.dndClass.name} Class Features</span>
                                  <Badge className="ml-auto bg-blue-200 text-blue-800 text-xs">Level {characterLevel}</Badge>
                                </div>
                                <div className="space-y-2 text-sm text-amber-800">
                                  <div className="grid grid-cols-2 gap-2">
                                    <p><span className="text-amber-900 font-medium">Hit Dice:</span> {hitDiceDisplay}</p>
                                    <p><span className="text-amber-900 font-medium">Saving Throws:</span> {draft.dndClass.prof_saving_throws}</p>
                                  </div>
                                  
                                  {/* Level-specific features from class table */}
                                  {draft.dndClass.parsedTable && draft.dndClass.parsedTable.headers.length > 0 && (() => {
                                    const featureIdx = draft.dndClass.parsedTable.headers.findIndex(h => h.toLowerCase().includes('feature'));
                                    const profBonusIdx = draft.dndClass.parsedTable.headers.findIndex(h => h.toLowerCase().includes('proficiency'));
                                    const currentRow = draft.dndClass.parsedTable.rows[characterLevel - 1];
                                    
                                    if (currentRow) {
                                      const levelFeatures = featureIdx >= 0 ? currentRow[featureIdx] : null;
                                      const tableProfBonus = profBonusIdx >= 0 ? currentRow[profBonusIdx] : null;
                                      
                                      return (
                                        <div className="mt-2 pt-2 border-t border-blue-200">
                                          <div className="font-medium text-blue-800 mb-1">Level {characterLevel} Features:</div>
                                          {tableProfBonus && (
                                            <div className="text-xs text-blue-700 mb-1">
                                              <span className="font-medium">Proficiency Bonus:</span> {tableProfBonus}
                                            </div>
                                          )}
                                          {levelFeatures && levelFeatures !== '—' && levelFeatures !== '-' && (
                                            <div className="bg-blue-100 rounded p-2">
                                              <p className="text-blue-900 text-sm">{levelFeatures}</p>
                                            </div>
                                          )}
                                          {(!levelFeatures || levelFeatures === '—' || levelFeatures === '-') && (
                                            <p className="text-blue-600 text-xs italic">No new features at this level (ability score improvement or existing features)</p>
                                          )}
                                        </div>
                                      );
                                    }
                                    return null;
                                  })()}
                                  
                                  {/* Parsed Class Abilities with Details */}
                                  {draft.dndClass.desc && (() => {
                                    const parseClassAbilities = (desc: string) => {
                                      const abilities: Array<{
                                        name: string;
                                        description: string;
                                        actionType?: string;
                                        uses?: string;
                                      }> = [];
                                      
                                      const sections = desc.split(/\n###\s+|\n##\s+|\n\*\*([^*]+)\*\*\n/).filter(s => s.trim());
                                      
                                      for (const section of sections) {
                                        const lines = section.split('\n');
                                        const title = lines[0]?.trim().replace(/^\*\*|\*\*$/g, '');
                                        if (!title || title.length < 3 || title.length > 50) continue;
                                        
                                        const body = lines.slice(1).join('\n').trim();
                                        if (!body || body.length < 20) continue;
                                        
                                        let actionType: string | undefined;
                                        const lowerBody = body.toLowerCase();
                                        if (/\bbonus action\b/.test(lowerBody)) actionType = 'Bonus Action';
                                        else if (/\bas a reaction\b/.test(lowerBody)) actionType = 'Reaction';
                                        else if (/\bas an action\b|\buse your action\b|\byour action to\b/.test(lowerBody)) actionType = 'Action';
                                        
                                        let uses: string | undefined;
                                        if (/once (per|before a).*long rest/i.test(body)) uses = '1/Long Rest';
                                        else if (/once (per|before a).*short( or long)? rest/i.test(body)) uses = '1/Short Rest';
                                        else if (/number of times equal to your (\w+) modifier/i.test(body)) {
                                          const modMatch = body.match(/number of times equal to your (\w+) modifier/i);
                                          uses = modMatch ? `${modMatch[1].substring(0, 3).toUpperCase()} mod/Rest` : 'Mod/Rest';
                                        }
                                        else if (/\bat will\b/i.test(body)) uses = 'At Will';
                                        
                                        abilities.push({
                                          name: title,
                                          description: cleanMarkdown(body),
                                          actionType,
                                          uses
                                        });
                                      }
                                      
                                      return abilities.slice(0, 12);
                                    };
                                    
                                    const abilities = parseClassAbilities(draft.dndClass.desc);
                                    
                                    if (abilities.length === 0) return null;
                                    
                                    return (
                                      <div className="mt-3 pt-2 border-t border-blue-200">
                                        <div className="font-medium text-blue-800 mb-2">Class Abilities</div>
                                        <div className="space-y-2 max-h-80 overflow-y-auto">
                                          {abilities.map((ability, idx) => (
                                            <details key={idx} className="bg-blue-100 rounded-lg border border-blue-200" data-testid={`ability-${ability.name.toLowerCase().replace(/\s+/g, '-')}`}>
                                              <summary className="p-2 cursor-pointer hover:bg-blue-200/50 flex items-center justify-between">
                                                <span className="font-medium text-blue-900">{ability.name}</span>
                                                <div className="flex items-center gap-1.5">
                                                  {ability.actionType && (
                                                    <Badge className={`text-[10px] px-1.5 ${
                                                      ability.actionType === 'Action' ? 'bg-red-200 text-red-800' :
                                                      ability.actionType === 'Bonus Action' ? 'bg-orange-200 text-orange-800' :
                                                      'bg-cyan-200 text-cyan-800'
                                                    }`}>{ability.actionType}</Badge>
                                                  )}
                                                  {ability.uses && (
                                                    <Badge className="bg-green-200 text-green-800 text-[10px] px-1.5">{ability.uses}</Badge>
                                                  )}
                                                </div>
                                              </summary>
                                              <div className="p-2 border-t border-blue-200 bg-blue-50 text-xs text-amber-700 whitespace-pre-wrap max-h-40 overflow-y-auto">
                                                {ability.description}
                                              </div>
                                            </details>
                                          ))}
                                        </div>
                                      </div>
                                    );
                                  })()}
                                  
                                  {/* Accumulated features from all levels */}
                                  {draft.dndClass.parsedTable && draft.dndClass.parsedTable.headers.length > 0 && characterLevel > 1 && (() => {
                                    const featureIdx = draft.dndClass.parsedTable.headers.findIndex(h => h.toLowerCase().includes('feature'));
                                    if (featureIdx < 0) return null;
                                    
                                    const allFeatures: string[] = [];
                                    for (let i = 0; i < characterLevel; i++) {
                                      const row = draft.dndClass.parsedTable.rows[i];
                                      if (row && row[featureIdx] && row[featureIdx] !== '—' && row[featureIdx] !== '-') {
                                        allFeatures.push(`Lvl ${i + 1}: ${row[featureIdx]}`);
                                      }
                                    }
                                    
                                    if (allFeatures.length > 1) {
                                      return (
                                        <details className="mt-2">
                                          <summary className="text-blue-700 text-xs cursor-pointer hover:text-blue-900">
                                            View all {allFeatures.length} features (Levels 1-{characterLevel})
                                          </summary>
                                          <div className="space-y-1 text-xs text-blue-700 pl-2 mt-1">
                                            {allFeatures.map((f, idx) => (
                                              <p key={idx}>{f}</p>
                                            ))}
                                          </div>
                                        </details>
                                      );
                                    }
                                    return null;
                                  })()}
                                  
                                  {draft.dndClass.desc && (
                                    <details className="mt-2">
                                      <summary className="text-amber-700 text-xs cursor-pointer hover:text-amber-900">
                                        View full class description
                                      </summary>
                                      <div className="mt-1 p-2 bg-blue-100 rounded text-amber-700 text-xs whitespace-pre-wrap">
                                        {cleanMarkdown(draft.dndClass.desc)}
                                      </div>
                                    </details>
                                  )}
                                </div>
                              </div>
                            )}
                            
                            {/* Subclass Features */}
                            {draft.selectedSubclass && (
                              <div className="bg-purple-50 rounded-lg p-3 border border-purple-300">
                                <div className="flex items-center gap-2 text-purple-700 mb-2">
                                  <Sparkles className="w-4 h-4" />
                                  <span className="font-bold">{draft.selectedSubclass.name}</span>
                                  {draft.subclassChoice && (
                                    <Badge className="bg-purple-200 text-purple-800 text-xs">{draft.subclassChoice}</Badge>
                                  )}
                                </div>
                                <details>
                                  <summary className="text-purple-700 text-sm cursor-pointer hover:text-purple-900 font-medium">
                                    View Subclass Features
                                  </summary>
                                  <div className="mt-2 p-2 bg-purple-100 rounded text-amber-700 text-sm whitespace-pre-wrap">
                                    {cleanMarkdown(draft.selectedSubclass.desc)}
                                  </div>
                                </details>
                              </div>
                            )}
                            
                            {/* Background Feature */}
                            {draft.background && (
                              <div className="bg-amber-50 rounded-lg p-3 border border-amber-400">
                                <div className="flex items-center gap-2 text-amber-800 mb-2">
                                  <ScrollText className="w-4 h-4" />
                                  <span className="font-bold">{draft.background.name} Background</span>
                                </div>
                                {draft.background.feature && (
                                  <div className="space-y-1 text-sm text-amber-700">
                                    <p><span className="text-amber-900 font-medium">Feature:</span> {draft.background.feature}</p>
                                    {draft.background.feature_desc && (
                                      <details className="mt-1">
                                        <summary className="text-amber-700 text-xs cursor-pointer hover:text-amber-900 font-medium">
                                          View Feature Description
                                        </summary>
                                        <div className="mt-1 p-2 bg-amber-100 rounded text-amber-600 text-sm whitespace-pre-wrap">
                                          {cleanMarkdown(draft.background.feature_desc)}
                                        </div>
                                      </details>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}
                        </div>
                      </CardContent>
                    </Card>
                    
                    {/* Spells & Cantrips Section - For Spellcasting Classes */}
                    {isSpellcaster && classSpells.length > 0 && (
                      <Card className="parchment-light border-amber-300">
                        <CardContent className="p-4">
                          <h3 className="text-sm font-bold text-amber-800 uppercase tracking-wide mb-3 border-b border-amber-300 pb-2 flex items-center gap-2">
                            <Wand2 className="w-4 h-4" />
                            Spells & Cantrips
                            <Badge className="ml-auto bg-indigo-200 text-indigo-800 text-xs">
                              {draft.dndClass?.spellcasting_ability || 'Spellcaster'}
                            </Badge>
                          </h3>
                          
                          {/* Spellcasting Stats */}
                          <div className="bg-indigo-50 rounded-lg p-3 border border-indigo-200 mb-4">
                            <div className="grid grid-cols-3 gap-3 text-center">
                              <div>
                                <div className="text-xs text-indigo-600 uppercase font-bold">Ability</div>
                                <div className="text-lg font-bold text-indigo-900">
                                  {draft.dndClass?.spellcasting_ability?.substring(0, 3).toUpperCase() || 'N/A'}
                                </div>
                                <div className="text-xs text-indigo-500">
                                  {isPactCaster ? 'Pact Magic' : isHalfCaster ? 'Half-Caster' : 'Full Caster'}
                                </div>
                              </div>
                              <div>
                                <div className="text-xs text-indigo-600 uppercase font-bold">Spell Save DC</div>
                                <div className="text-lg font-bold text-indigo-900">
                                  {(() => {
                                    const ability = draft.dndClass?.spellcasting_ability?.toLowerCase() || '';
                                    const abilityScore = ability.includes('int') ? finalInt :
                                                        ability.includes('wis') ? finalWis :
                                                        ability.includes('cha') ? finalCha : 10;
                                    const mod = Math.floor((abilityScore - 10) / 2);
                                    return 8 + profBonus + mod;
                                  })()}
                                </div>
                                <div className="text-xs text-indigo-500">8 + prof + mod</div>
                              </div>
                              <div>
                                <div className="text-xs text-indigo-600 uppercase font-bold">Spell Attack</div>
                                <div className="text-lg font-bold text-indigo-900">
                                  {(() => {
                                    const ability = draft.dndClass?.spellcasting_ability?.toLowerCase() || '';
                                    const abilityScore = ability.includes('int') ? finalInt :
                                                        ability.includes('wis') ? finalWis :
                                                        ability.includes('cha') ? finalCha : 10;
                                    const mod = Math.floor((abilityScore - 10) / 2);
                                    const bonus = profBonus + mod;
                                    return bonus >= 0 ? `+${bonus}` : bonus;
                                  })()}
                                </div>
                                <div className="text-xs text-indigo-500">prof + mod</div>
                              </div>
                            </div>
                            {isHalfCaster && classSlug !== 'artificer' && characterLevel < 2 && (
                              <div className="mt-2 pt-2 border-t border-indigo-200 text-xs text-indigo-600 text-center italic">
                                Spellcasting unlocks at level 2 for {draft.dndClass?.name}. At level 2, you'll be able to prepare and cast 1st-level spells.
                              </div>
                            )}
                            {isFullCaster && (
                              <div className="mt-2 pt-2 border-t border-indigo-200 text-xs text-indigo-500 text-center">
                                Max spell level at current level: {getMaxSpellLevelForFullCaster(characterLevel)}
                              </div>
                            )}
                            {isPactCaster && (
                              <div className="mt-2 pt-2 border-t border-indigo-200 text-xs text-indigo-500 text-center">
                                Max spell level: {getMaxSpellLevelForPactCaster(characterLevel)} (Pact Magic - max 5th level)
                              </div>
                            )}
                            {isHalfCaster && (classSlug === 'artificer' || characterLevel >= 2) && (
                              <div className="mt-2 pt-2 border-t border-indigo-200 text-xs text-indigo-500 text-center">
                                Max spell level at current level: {getMaxSpellLevelForHalfCaster(characterLevel)} (Half-caster progression)
                              </div>
                            )}
                          </div>
                          
                          {/* Cantrips - Only for classes with cantrips */}
                          {hasCantrips && (() => {
                            const cantrips = classSpells.filter((s: DndSpell) => s.level === 0 || s.level === '0' || s.level === 'Cantrip');
                            if (cantrips.length === 0) return null;
                            const maxCantrips = getCantripsKnown(classSlug, characterLevel);
                            const selectedCount = draft.selectedCantrips.length;
                            return (
                              <div className="mb-4">
                                <div className="flex items-center gap-2 mb-2">
                                  <Star className="w-4 h-4 text-yellow-600" />
                                  <span className="font-bold text-amber-800">Select Cantrips</span>
                                  <Badge className={`text-xs ${selectedCount === maxCantrips ? 'bg-green-200 text-green-800' : 'bg-yellow-200 text-yellow-800'}`}>
                                    {selectedCount}/{maxCantrips} selected
                                  </Badge>
                                </div>
                                <div className="space-y-2 max-h-80 overflow-y-auto">
                                  {cantrips.slice(0, 30).map((spell: DndSpell, idx: number) => {
                                    const spellId = spell.name;
                                    const isSelected = draft.selectedCantrips.includes(spellId);
                                    const canSelect = isSelected || selectedCount < maxCantrips;
                                    const descText = Array.isArray(spell.desc) ? spell.desc.join(' ') : spell.desc;
                                    const damageMatch = descText.match(/(\d+d\d+(?:\s*\+\s*\d+)?)\s*(?:(\w+)\s+)?damage/i);
                                    const damage = damageMatch ? `${damageMatch[1]}${damageMatch[2] ? ` ${damageMatch[2]}` : ''}` : null;
                                    
                                    return (
                                      <div key={idx} className={`bg-yellow-50 rounded-lg border ${isSelected ? 'border-green-400 bg-green-50' : 'border-yellow-200'}`} data-testid={`spell-cantrip-${spell.slug || spell.name.toLowerCase().replace(/\s+/g, '-')}`}>
                                        <div 
                                          className={`p-2 flex items-center gap-3 ${canSelect ? 'cursor-pointer hover:bg-yellow-100' : 'opacity-50'}`}
                                          onClick={() => {
                                            if (!canSelect && !isSelected) return;
                                            if (isSelected) {
                                              setDraft({...draft, selectedCantrips: draft.selectedCantrips.filter(c => c !== spellId)});
                                            } else {
                                              setDraft({...draft, selectedCantrips: [...draft.selectedCantrips, spellId]});
                                            }
                                          }}
                                        >
                                          <Checkbox 
                                            checked={isSelected} 
                                            disabled={!canSelect && !isSelected}
                                            className="border-amber-400 data-[state=checked]:bg-green-600" 
                                          />
                                          <span className="font-medium text-amber-900 flex-1">{spell.name}</span>
                                          <div className="flex items-center gap-2 text-xs">
                                            {damage && <Badge className="bg-red-200 text-red-800 text-[10px] px-1">{damage}</Badge>}
                                            <span className="text-amber-600">{spell.school}</span>
                                            {spell.concentration && <Badge className="bg-purple-200 text-purple-800 text-[10px] px-1">C</Badge>}
                                          </div>
                                        </div>
                                        <details className="border-t border-yellow-200">
                                          <summary className="p-1 px-2 text-xs text-amber-600 cursor-pointer hover:bg-yellow-100">
                                            View details
                                          </summary>
                                          <div className="p-3 bg-yellow-100/50 text-sm">
                                            <div className="grid grid-cols-2 gap-2 mb-2 text-xs">
                                              <div><span className="font-bold text-amber-800">Casting Time:</span> <span className="text-amber-700">{spell.casting_time}</span></div>
                                              <div><span className="font-bold text-amber-800">Range:</span> <span className="text-amber-700">{spell.range}</span></div>
                                              <div><span className="font-bold text-amber-800">Duration:</span> <span className="text-amber-700">{spell.duration}</span></div>
                                              <div><span className="font-bold text-amber-800">Components:</span> <span className="text-amber-700">{Array.isArray(spell.components) ? spell.components.join(', ') : spell.components}</span></div>
                                            </div>
                                            <div className="text-amber-700 text-xs whitespace-pre-wrap max-h-40 overflow-y-auto">
                                              {Array.isArray(spell.desc) ? spell.desc.join('\n\n') : spell.desc}
                                            </div>
                                          </div>
                                        </details>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })()}
                          
                          {/* Level 1 Spells */}
                          {(() => {
                            const level1Spells = classSpells.filter((s: DndSpell) => s.level === 1 || s.level === '1');
                            if (level1Spells.length === 0) return null;
                            const maxSpells = getMaxPreparedSpells(classSlug, characterLevel, {
                              int: finalInt,
                              wis: finalWis,
                              cha: finalCha
                            });
                            const selectedCount = draft.selectedSpells.length;
                            return (
                              <div>
                                <div className="flex items-center gap-2 mb-2">
                                  <Sparkles className="w-4 h-4 text-blue-600" />
                                  <span className="font-bold text-amber-800">Select 1st Level Spells</span>
                                  <Badge className={`text-xs ${selectedCount >= maxSpells ? 'bg-green-200 text-green-800' : 'bg-blue-200 text-blue-800'}`}>
                                    {selectedCount}/{maxSpells} selected
                                  </Badge>
                                </div>
                                <div className="space-y-2 max-h-80 overflow-y-auto">
                                  {level1Spells.slice(0, 30).map((spell: DndSpell, idx: number) => {
                                    const spellId = spell.name;
                                    const isSelected = draft.selectedSpells.includes(spellId);
                                    const canSelect = isSelected || selectedCount < maxSpells;
                                    const descText = Array.isArray(spell.desc) ? spell.desc.join(' ') : spell.desc;
                                    const damageMatch = descText.match(/(\d+d\d+(?:\s*\+\s*\d+)?)\s*(?:(\w+)\s+)?damage/i);
                                    const damage = damageMatch ? `${damageMatch[1]}${damageMatch[2] ? ` ${damageMatch[2]}` : ''}` : null;
                                    const healMatch = descText.match(/regains?\s*(\d+d\d+(?:\s*\+\s*\d+)?)\s*hit\s*points/i);
                                    const healing = healMatch ? healMatch[1] : null;
                                    
                                    return (
                                      <div key={idx} className={`bg-blue-50 rounded-lg border ${isSelected ? 'border-green-400 bg-green-50' : 'border-blue-200'}`} data-testid={`spell-level1-${spell.slug || spell.name.toLowerCase().replace(/\s+/g, '-')}`}>
                                        <div 
                                          className={`p-2 flex items-center gap-3 ${canSelect ? 'cursor-pointer hover:bg-blue-100' : 'opacity-50'}`}
                                          onClick={() => {
                                            if (!canSelect && !isSelected) return;
                                            if (isSelected) {
                                              setDraft({...draft, selectedSpells: draft.selectedSpells.filter(s => s !== spellId)});
                                            } else {
                                              setDraft({...draft, selectedSpells: [...draft.selectedSpells, spellId]});
                                            }
                                          }}
                                        >
                                          <Checkbox 
                                            checked={isSelected} 
                                            disabled={!canSelect && !isSelected}
                                            className="border-blue-400 data-[state=checked]:bg-green-600" 
                                          />
                                          <span className="font-medium text-amber-900 flex-1">{spell.name}</span>
                                          <div className="flex items-center gap-2 text-xs">
                                            {damage && <Badge className="bg-red-200 text-red-800 text-[10px] px-1">{damage}</Badge>}
                                            {healing && <Badge className="bg-green-200 text-green-800 text-[10px] px-1">Heal: {healing}</Badge>}
                                            <span className="text-blue-600">{spell.school}</span>
                                            {spell.ritual && <Badge className="bg-emerald-200 text-emerald-800 text-[10px] px-1">R</Badge>}
                                            {spell.concentration && <Badge className="bg-purple-200 text-purple-800 text-[10px] px-1">C</Badge>}
                                          </div>
                                        </div>
                                        <details className="border-t border-blue-200">
                                          <summary className="p-1 px-2 text-xs text-blue-600 cursor-pointer hover:bg-blue-100">
                                            View details
                                          </summary>
                                          <div className="p-3 bg-blue-100/50 text-sm">
                                            <div className="grid grid-cols-2 gap-2 mb-2 text-xs">
                                              <div><span className="font-bold text-amber-800">Casting Time:</span> <span className="text-amber-700">{spell.casting_time}</span></div>
                                              <div><span className="font-bold text-amber-800">Range:</span> <span className="text-amber-700">{spell.range}</span></div>
                                              <div><span className="font-bold text-amber-800">Duration:</span> <span className="text-amber-700">{spell.duration}</span></div>
                                              <div><span className="font-bold text-amber-800">Components:</span> <span className="text-amber-700">{Array.isArray(spell.components) ? spell.components.join(', ') : spell.components}</span></div>
                                            </div>
                                            <div className="text-amber-700 text-xs whitespace-pre-wrap max-h-40 overflow-y-auto">
                                              {Array.isArray(spell.desc) ? spell.desc.join('\n\n') : spell.desc}
                                            </div>
                                            {spell.higher_level && (
                                              <div className="mt-2 pt-2 border-t border-blue-200">
                                                <span className="font-bold text-blue-800 text-xs">At Higher Levels:</span>
                                                <div className="text-blue-700 text-xs">
                                                  {Array.isArray(spell.higher_level) ? spell.higher_level.join('\n') : spell.higher_level}
                                                </div>
                                              </div>
                                            )}
                                          </div>
                                        </details>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })()}
                        </CardContent>
                      </Card>
                    )}
                    
                    {/* Equipment & Inventory Section */}
                    <Card className="parchment-light border-amber-300">
                      <CardContent className="p-4">
                        <h3 className="text-sm font-bold text-amber-800 uppercase tracking-wide mb-3 border-b border-amber-300 pb-2">
                          Equipment & Inventory
                        </h3>
                        
                        {/* Equipment Slots - Official D&D 5e Layout */}
                        <div className="grid grid-cols-2 gap-4 mb-4">
                          {/* Worn Armor Slot (1 slot) */}
                          <div className="bg-amber-50 rounded-lg p-3 border border-amber-300">
                            <div className="flex items-center gap-2 text-amber-800 text-sm font-bold mb-2">
                              <Shield className="w-4 h-4" />
                              Worn Armor
                              <span className="text-xs text-amber-500 font-normal">(1 slot)</span>
                            </div>
                            {draft.selectedArmor && draft.selectedArmor !== "No Armor" ? (
                              <div className="space-y-2">
                                <div className="flex items-center gap-2 bg-amber-100 rounded p-2 border border-amber-300">
                                  <Checkbox checked={true} className="border-amber-400 data-[state=checked]:bg-amber-600" disabled />
                                  <div className="flex-1">
                                    <div className="font-medium text-amber-900 text-sm">{draft.selectedArmor}</div>
                                    {(() => {
                                      const armor = ARMOR_OPTIONS.find(a => a.name === draft.selectedArmor);
                                      const profStatus = getArmorProficiencyStatus();
                                      const strPenalty = getArmorStrengthPenalty();
                                      return armor && (
                                        <div className="text-xs space-y-1">
                                          <div className="flex justify-between text-amber-700">
                                            <span>AC: {armor.baseAC}{armor.type === 'light' ? ' + DEX' : armor.type === 'medium' ? ' + DEX (max 2)' : ''}</span>
                                            <span>{armor.weight} lbs</span>
                                          </div>
                                          {!profStatus.isProficient && (
                                            <div className="text-red-600 font-medium flex items-center gap-1">
                                              <X className="w-3 h-3" />
                                              Not proficient! Disadvantage on STR/DEX checks, attacks, saves. Cannot cast spells.
                                            </div>
                                          )}
                                          {armor.strReq > 0 && (
                                            <div className={strPenalty > 0 ? "text-red-600" : "text-amber-600"}>
                                              Requires STR {armor.strReq} {strPenalty > 0 && `(Speed -${strPenalty} ft)`}
                                            </div>
                                          )}
                                          {armor.stealthDisadvantage && (
                                            <div className="text-amber-600">Stealth: Disadvantage</div>
                                          )}
                                        </div>
                                      );
                                    })()}
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div className="text-amber-600 text-sm italic p-2">
                                {(() => {
                                  const className = draft.dndClass?.name?.toLowerCase() || '';
                                  const hasUnarmoredDefense = className === 'barbarian' || className === 'monk';
                                  if (hasUnarmoredDefense) {
                                    return `Unarmored Defense active (${className === 'barbarian' ? '10 + DEX + CON' : '10 + DEX + WIS'})`;
                                  }
                                  return "No armor worn (AC = 10 + DEX)";
                                })()}
                              </div>
                            )}
                          </div>
                          
                          {/* Shield Slot (1 slot) */}
                          <div className="bg-amber-50 rounded-lg p-3 border border-amber-300">
                            <div className="flex items-center gap-2 text-amber-800 text-sm font-bold mb-2">
                              <Shield className="w-4 h-4" />
                              Shield
                              <span className="text-xs text-amber-500 font-normal">(1 slot)</span>
                            </div>
                            {draft.hasShield ? (
                              <div className="flex items-center gap-2 bg-amber-100 rounded p-2 border border-amber-300">
                                <Checkbox checked={true} className="border-amber-400 data-[state=checked]:bg-amber-600" disabled />
                                <div className="flex-1">
                                  <div className="font-medium text-amber-900 text-sm">Shield</div>
                                  <div className="text-xs text-amber-700 flex justify-between">
                                    <span>+2 AC</span>
                                    <span>{SHIELD_WEIGHT} lbs</span>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div className="text-amber-600 text-sm italic p-2">No shield equipped</div>
                            )}
                          </div>
                        </div>
                        
                        {/* Wielded Weapons */}
                        <div className="bg-amber-50 rounded-lg p-3 border border-amber-300 mb-4">
                          <div className="flex items-center gap-2 text-amber-800 text-sm font-bold mb-2">
                            <Swords className="w-4 h-4" />
                            Wielded Weapons
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            {/* Main Hand */}
                            <div className="space-y-1">
                              <div className="text-xs text-amber-600 font-medium">Main Hand</div>
                              {draft.selectedWeapon ? (
                                <div className="flex items-center gap-2 bg-amber-100 rounded p-2 border border-amber-300">
                                  <Checkbox checked={true} className="border-amber-400 data-[state=checked]:bg-amber-600" disabled />
                                  <div className="flex-1">
                                    <div className="font-medium text-amber-900 text-sm">{draft.selectedWeapon}</div>
                                    {(() => {
                                      const weapon = [...SIMPLE_WEAPONS, ...MARTIAL_WEAPONS].find(w => w.name === draft.selectedWeapon);
                                      const effectiveStats = getEffectiveStats();
                                      const effStrMod = Math.floor((effectiveStats.str - 10) / 2);
                                      const effDexMod = Math.floor((effectiveStats.dex - 10) / 2);
                                      const isFinesse = weapon?.properties?.includes('Finesse');
                                      const isRanged = weapon?.properties?.includes('Ammunition');
                                      const attackMod = isRanged ? effDexMod : (isFinesse ? Math.max(effStrMod, effDexMod) : effStrMod);
                                      const magicBonus = draft.inventory.find(i => i.equipped && i.category === 'weapon' && i.magicBonus)?.magicBonus || 0;
                                      return weapon && (
                                        <div className="text-xs text-amber-700">
                                          <span className="text-green-700 font-bold">+{attackMod + profBonus + magicBonus}</span> | {weapon.damage}{magicBonus > 0 ? ` +${magicBonus}` : ''} | {weapon.weight} lbs
                                        </div>
                                      );
                                    })()}
                                  </div>
                                </div>
                              ) : (
                                <div className="text-amber-600 text-xs italic p-2 bg-amber-100/50 rounded border border-amber-200">Empty</div>
                              )}
                            </div>
                            
                            {/* Off Hand */}
                            <div className="space-y-1">
                              <div className="text-xs text-amber-600 font-medium">Off Hand</div>
                              {draft.hasShield ? (
                                <div className="text-amber-600 text-xs italic p-2 bg-amber-100/50 rounded border border-amber-200">
                                  Shield equipped
                                </div>
                              ) : (
                                <div className="text-amber-600 text-xs italic p-2 bg-amber-100/50 rounded border border-amber-200">
                                  Empty (can dual-wield light weapons)
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                        
                        {/* Attuned Magic Items (3 slots) */}
                        <div className="bg-purple-50 rounded-lg p-3 border border-purple-300 mb-4">
                          <div className="flex items-center justify-between text-purple-800 text-sm font-bold mb-2">
                            <div className="flex items-center gap-2">
                              <Sparkles className="w-4 h-4" />
                              Attuned Items
                            </div>
                            <span className="text-xs text-purple-500 font-normal">
                              {draft.attunedItems.length} / {MAX_ATTUNEMENT_SLOTS} slots
                            </span>
                          </div>
                          <div className="space-y-2">
                            {draft.inventory.filter(item => item.attuned).map((item) => (
                              <div key={item.id} className="flex items-center gap-2 bg-purple-100 rounded p-2 border border-purple-300">
                                <Checkbox 
                                  checked={true} 
                                  className="border-purple-400 data-[state=checked]:bg-purple-600"
                                  onCheckedChange={() => unattuneItem(item.id)}
                                />
                                <div className="flex-1">
                                  <div className="font-medium text-purple-900 text-sm">{item.name}</div>
                                  {item.description && (
                                    <div className="text-xs text-purple-700">{item.description}</div>
                                  )}
                                </div>
                                <Button 
                                  variant="ghost" 
                                  size="sm"
                                  className="h-6 w-6 p-0 text-purple-600 hover:text-red-600 hover:bg-red-100"
                                  onClick={() => removeFromInventory(item.id)}
                                >
                                  <X className="w-3 h-3" />
                                </Button>
                              </div>
                            ))}
                            {draft.attunedItems.length === 0 && (
                              <div className="text-purple-600 text-sm italic p-2">No attuned items</div>
                            )}
                            {draft.attunedItems.length < MAX_ATTUNEMENT_SLOTS && (
                              <div className="text-xs text-purple-500 mt-2">
                                {MAX_ATTUNEMENT_SLOTS - draft.attunedItems.length} attunement slot{MAX_ATTUNEMENT_SLOTS - draft.attunedItems.length !== 1 ? 's' : ''} available
                              </div>
                            )}
                          </div>
                        </div>
                        
                        {/* Other Equipped Items */}
                        <div className="bg-amber-50 rounded-lg p-3 border border-amber-300 mb-4">
                          <div className="flex items-center gap-2 text-amber-800 text-sm font-bold mb-2">
                            <Package className="w-4 h-4" />
                            Other Equipped (Worn Items)
                          </div>
                          <div className="text-xs text-amber-600 mb-2">Rings, cloaks, boots, belts, gloves, etc.</div>
                          <div className="space-y-2">
                            {draft.inventory.filter(item => item.equipped && !item.attuned && item.category !== 'armor' && item.category !== 'shield' && item.category !== 'weapon').map((item) => (
                              <div key={item.id} className="flex items-center gap-2 bg-amber-100 rounded p-2 border border-amber-300">
                                <Checkbox 
                                  checked={item.equipped}
                                  className="border-amber-400 data-[state=checked]:bg-amber-600"
                                  onCheckedChange={() => toggleEquipped(item.id)}
                                />
                                <div className="flex-1">
                                  <div className="font-medium text-amber-900 text-sm">{item.name}</div>
                                  {item.description && (
                                    <div className="text-xs text-amber-700">{item.description}</div>
                                  )}
                                </div>
                                <span className="text-xs text-amber-600">{item.weight} lbs</span>
                              </div>
                            ))}
                            {draft.inventory.filter(item => item.equipped && !item.attuned && item.category !== 'armor' && item.category !== 'shield' && item.category !== 'weapon').length === 0 && (
                              <div className="text-amber-600 text-sm italic p-2">No other items equipped</div>
                            )}
                          </div>
                        </div>
                        
                        {/* Backpack / Carried Items */}
                        <div className="bg-amber-50 rounded-lg p-3 border border-amber-300 mb-4">
                          <div className="flex items-center justify-between text-amber-800 text-sm font-bold mb-2">
                            <div className="flex items-center gap-2">
                              <Package className="w-4 h-4" />
                              Backpack / Carried
                            </div>
                          </div>
                          
                          {/* Starting Gear Pack */}
                          {draft.selectedGear && (
                            <div className="bg-amber-100 rounded p-2 border border-amber-300 mb-2">
                              <div className="flex justify-between items-center">
                                <div className="font-medium text-amber-900 text-sm">{draft.selectedGear}</div>
                                {(() => {
                                  const gear = GEAR_PACKS.find(g => g.name === draft.selectedGear);
                                  return gear && <span className="text-xs text-amber-600">{gear.weight} lbs</span>;
                                })()}
                              </div>
                              {(() => {
                                const gear = GEAR_PACKS.find(g => g.name === draft.selectedGear);
                                return gear && (
                                  <div className="text-xs text-amber-700 mt-1">{gear.contents}</div>
                                );
                              })()}
                            </div>
                          )}
                          
                          {/* Inventory Items in Backpack */}
                          <div className="space-y-2">
                            {draft.inventory.filter(item => !item.equipped).map((item) => (
                              <div key={item.id} className="flex items-center gap-2 bg-amber-100/50 rounded p-2 border border-amber-200">
                                <Checkbox 
                                  checked={false}
                                  className="border-amber-400"
                                  onCheckedChange={() => {
                                    if (item.requiresAttunement) {
                                      attuneItem(item.id);
                                    } else {
                                      toggleEquipped(item.id);
                                    }
                                  }}
                                />
                                <div className="flex-1">
                                  <div className="flex items-center gap-2">
                                    <span className="text-amber-900 text-sm">{item.name}</span>
                                    {item.quantity > 1 && <span className="text-xs text-amber-600">×{item.quantity}</span>}
                                    {item.requiresAttunement && (
                                      <Badge variant="outline" className="text-xs border-purple-400 text-purple-600">Req. Attunement</Badge>
                                    )}
                                  </div>
                                  {item.description && (
                                    <div className="text-xs text-amber-600">{item.description}</div>
                                  )}
                                </div>
                                <span className="text-xs text-amber-600">{item.weight * item.quantity} lbs</span>
                                <Button 
                                  variant="ghost" 
                                  size="sm"
                                  className="h-6 w-6 p-0 text-amber-600 hover:text-red-600 hover:bg-red-100"
                                  onClick={() => removeFromInventory(item.id)}
                                >
                                  <X className="w-3 h-3" />
                                </Button>
                              </div>
                            ))}
                          </div>
                          
                          {/* Background Equipment */}
                          {draft.background?.equipment && (
                            <details className="mt-3">
                              <summary className="text-xs text-amber-700 cursor-pointer hover:text-amber-900 font-medium">
                                Background Equipment (from {draft.background.name})
                              </summary>
                              <div className="mt-1 p-2 bg-amber-100 rounded text-amber-700 text-xs whitespace-pre-wrap">
                                {cleanMarkdown(draft.background.equipment)}
                              </div>
                            </details>
                          )}
                        </div>
                        
                        {/* Add Magic Item Quick-Add */}
                        <details className="bg-purple-50 rounded-lg p-3 border border-purple-300 mb-4">
                          <summary className="flex items-center gap-2 text-purple-800 text-sm font-bold cursor-pointer">
                            <Sparkles className="w-4 h-4" />
                            Add Magic Item
                          </summary>
                          <div className="mt-3 grid grid-cols-2 gap-2">
                            {COMMON_MAGIC_ITEMS.map((item, idx) => (
                              <Button
                                key={idx}
                                variant="outline"
                                size="sm"
                                className="text-xs border-purple-300 text-purple-700 hover:bg-purple-100 justify-start h-auto py-2"
                                onClick={() => addToInventory(item)}
                              >
                                <div className="text-left">
                                  <div className="font-medium">{item.name}</div>
                                  <div className="text-purple-500 text-xs">{item.description}</div>
                                </div>
                              </Button>
                            ))}
                          </div>
                        </details>
                        
                        {/* Add Spellcasting Focus */}
                        {draft.dndClass && ['wizard', 'sorcerer', 'warlock', 'cleric', 'druid', 'paladin', 'bard'].includes(draft.dndClass.slug?.toLowerCase() || '') && (
                          <details className="bg-blue-50 rounded-lg p-3 border border-blue-300 mb-4">
                            <summary className="flex items-center gap-2 text-blue-800 text-sm font-bold cursor-pointer">
                              <Wand2 className="w-4 h-4" />
                              Spellcasting Focus
                              {hasSpellcastingFocus() && <CheckCircle2 className="w-4 h-4 text-green-600" />}
                            </summary>
                            <div className="mt-3 grid grid-cols-2 gap-2">
                              {SPELLCASTING_FOCI.filter(focus => {
                                const className = draft.dndClass?.slug?.toLowerCase() || '';
                                if (['wizard', 'sorcerer', 'warlock'].includes(className)) {
                                  return focus.name?.includes('Arcane') || focus.name === 'Component Pouch';
                                }
                                if (['cleric', 'paladin'].includes(className)) {
                                  return focus.name?.includes('Holy') || focus.name === 'Component Pouch';
                                }
                                if (className === 'druid') {
                                  return focus.name?.includes('Druidic') || focus.name === 'Component Pouch';
                                }
                                if (className === 'bard') {
                                  return focus.name === 'Component Pouch' || focus.description?.includes('instrument');
                                }
                                return true;
                              }).map((focus, idx) => (
                                <Button
                                  key={idx}
                                  variant="outline"
                                  size="sm"
                                  className="text-xs border-blue-300 text-blue-700 hover:bg-blue-100 justify-start"
                                  onClick={() => addToInventory({ ...focus, equipped: true })}
                                >
                                  {focus.name}
                                </Button>
                              ))}
                            </div>
                            {hasSpellcastingFocus() && (
                              <div className="mt-2 text-xs text-green-600">
                                ✓ You can use your focus for spells with material components (no gold cost)
                              </div>
                            )}
                          </details>
                        )}
                        
                        {/* Money */}
                        <div className="pt-3 border-t border-amber-300">
                          <div className="flex justify-between items-center mb-2">
                            <div className="text-sm text-amber-800 font-bold">Money</div>
                            <div className="text-xs text-amber-600">
                              {(() => {
                                const coins = draft.coins || { cp: 0, sp: 0, ep: 0, gp: 15, pp: 0 };
                                const totalCoins = coins.cp + coins.sp + coins.ep + coins.gp + coins.pp;
                                const coinWeight = Math.round((totalCoins / COINS_PER_POUND) * 10) / 10;
                                return `${totalCoins} coins = ${coinWeight} lbs`;
                              })()}
                            </div>
                          </div>
                          <div className="grid grid-cols-5 gap-2 text-center">
                            {[
                              { name: 'CP', key: 'cp' as const },
                              { name: 'SP', key: 'sp' as const },
                              { name: 'EP', key: 'ep' as const },
                              { name: 'GP', key: 'gp' as const },
                              { name: 'PP', key: 'pp' as const },
                            ].map((coin) => (
                              <div key={coin.name} className="bg-amber-100 rounded-lg p-2 border border-amber-300">
                                <div className="text-lg font-bold text-amber-800">
                                  {(draft.coins || { cp: 0, sp: 0, ep: 0, gp: 15, pp: 0 })[coin.key]}
                                </div>
                                <div className="text-xs text-amber-600">{coin.name}</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                    
                    {/* Attacks & Spellcasting */}
                    <Card className="parchment-light border-amber-300">
                      <CardContent className="p-4">
                        <h3 className="text-sm font-bold text-amber-800 uppercase tracking-wide mb-3 border-b border-amber-300 pb-2">
                          Attacks & Spellcasting
                        </h3>
                        <div className="grid grid-cols-4 gap-2 text-xs font-bold text-amber-700 uppercase mb-2">
                          <div>Name</div>
                          <div className="text-center">Atk Bonus</div>
                          <div>Damage/Type</div>
                          <div>Properties</div>
                        </div>
                        {draft.selectedWeapon ? (() => {
                          const weapon = [...SIMPLE_WEAPONS, ...MARTIAL_WEAPONS].find(w => w.name === draft.selectedWeapon);
                          const isFinesse = weapon?.properties?.includes('Finesse');
                          const attackMod = isFinesse ? Math.max(strMod, dexMod) : strMod;
                          return (
                            <div className="grid grid-cols-4 gap-2 text-sm bg-amber-100 p-2 rounded border border-amber-300">
                              <div className="text-amber-900 font-medium">{draft.selectedWeapon}</div>
                              <div className="text-center text-green-700 font-bold">+{attackMod + profBonus}</div>
                              <div className="text-amber-800">{weapon?.damage}</div>
                              <div className="text-amber-600 text-xs">{weapon?.properties || '—'}</div>
                            </div>
                          );
                        })() : (
                          <div className="text-amber-600 text-sm italic text-center py-4">No attacks configured</div>
                        )}
                      </CardContent>
                    </Card>
                    
                    {/* Personality */}
                    <Card className="parchment-light border-amber-300">
                      <CardContent className="p-4">
                        <h3 className="text-sm font-bold text-amber-800 uppercase tracking-wide mb-3 border-b border-amber-300 pb-2">
                          Personality
                        </h3>
                        <div className="grid grid-cols-2 gap-4">
                          {[
                            { name: 'Personality Traits', placeholder: 'Choose from background options...' },
                            { name: 'Ideals', placeholder: 'Choose from background options...' },
                            { name: 'Bonds', placeholder: 'Choose from background options...' },
                            { name: 'Flaws', placeholder: 'Choose from background options...' },
                          ].map((field) => (
                            <div key={field.name} className="space-y-1">
                              <div className="text-xs text-amber-800 font-bold uppercase">{field.name}</div>
                              <div className="bg-amber-50 rounded-lg p-2 border border-dashed border-amber-400 min-h-[60px]">
                                <span className="text-amber-600 text-sm italic">{field.placeholder}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                        {draft.background?.suggested_characteristics && (
                          <div className="mt-4 pt-3 border-t border-amber-300">
                            <div className="text-xs text-amber-700">
                              See {draft.background.name} background for personality options
                            </div>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                    
                    {/* Death Saves */}
                    <Card className="parchment-light border-amber-300">
                      <CardContent className="p-4">
                        <h3 className="text-sm font-bold text-amber-800 uppercase tracking-wide mb-3 border-b border-amber-300 pb-2">
                          Death Saves
                        </h3>
                        <div className="flex justify-center gap-8">
                          <div className="text-center">
                            <div className="text-green-700 text-sm font-bold mb-2">Successes</div>
                            <div className="flex gap-2">
                              {[1,2,3].map(i => (
                                <div key={i} className="w-6 h-6 rounded-full border-2 border-green-500 bg-amber-50"></div>
                              ))}
                            </div>
                          </div>
                          <div className="text-center">
                            <div className="text-red-700 text-sm font-bold mb-2">Failures</div>
                            <div className="flex gap-2">
                              {[1,2,3].map(i => (
                                <div key={i} className="w-6 h-6 rounded-full border-2 border-red-500 bg-amber-50"></div>
                              ))}
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                </ScrollArea>
              </div>
            </div>
            );
          })()}
        </div>

        {/* Footer Navigation */}
        <div className="p-4 border-t border-[#8B4513]/20 bg-background/80 backdrop-blur flex justify-between">
          <Button 
            variant="outline" 
            onClick={() => setStep(s => Math.max(0, s - 1))}
            disabled={step === 0}
            data-testid="button-back"
          >
            <ChevronLeft className="w-4 h-4 mr-2" /> Back
          </Button>
          
          {step < STEPS.length - 1 ? (
            <Button 
              onClick={() => setStep(s => Math.min(STEPS.length - 1, s + 1))}
              disabled={!canProceed()}
              data-testid="button-next"
            >
              Next <ChevronRight className="w-4 h-4 ml-2" />
            </Button>
          ) : (
            <Button 
              onClick={handleSave}
              disabled={createCharacterMutation.isPending || !draft.name || !draft.race || !draft.dndClass}
              className="bg-green-700 hover:bg-green-800"
              data-testid="button-create-character"
            >
              {createCharacterMutation.isPending ? "Creating..." : "Create Character"} 
              <Save className="w-4 h-4 ml-2" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
