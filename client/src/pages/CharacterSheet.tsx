import { useState, useMemo, useEffect } from "react";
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
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { queryClient } from "@/lib/queryClient";
import { getCharacter, updateCharacter, getSpellsByClass, type DndSpell } from "@/lib/api";
import type { Character } from "@shared/schema";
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
  Link2
} from "lucide-react";
import {
  EQUIPMENT_SLOTS,
  MAX_ATTUNEMENT_SLOTS,
  getRarityStyle,
  type EquipmentSlotId
} from "@shared/equipment";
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
import { Clock, Ruler, Timer, FlaskConical } from "lucide-react";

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
}

function EquipmentSlot({ slotId, item, onUnequip }: EquipmentSlotProps) {
  const slotInfo = EQUIPMENT_SLOTS[slotId];
  const icon = SLOT_ICONS[slotId];
  
  return (
    <HoverCard openDelay={200} closeDelay={100}>
      <HoverCardTrigger asChild>
        <div
          className={`w-16 h-16 rounded-lg border-2 flex flex-col items-center justify-center cursor-pointer transition-all ${
            item 
              ? 'border-amber-400 bg-amber-50 shadow-md hover:shadow-lg' 
              : 'border-dashed border-gray-300 bg-gray-50 hover:bg-gray-100'
          }`}
          data-testid={`equipment-slot-${slotId}`}
        >
          <div className={`${item ? 'text-amber-600' : 'text-gray-400'}`}>
            {icon}
          </div>
          <span className={`text-[10px] mt-1 ${item ? 'text-amber-700 font-medium' : 'text-gray-400'}`}>
            {slotInfo.name}
          </span>
        </div>
      </HoverCardTrigger>
      <HoverCardContent className="w-64 p-3">
        {item ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="font-display text-amber-900">{item.name}</h4>
              <Button
                size="sm"
                variant="ghost"
                className="h-6 w-6 p-0 text-red-500 hover:text-red-700"
                onClick={() => onUnequip(item.id)}
              >
                <X className="w-4 h-4" />
              </Button>
            </div>
            <Badge className="text-xs capitalize">{item.type}</Badge>
            {item.description && (
              <p className="text-xs text-gray-600">{item.description}</p>
            )}
            {(item as any).rarity && (
              <Badge className={`text-xs ${getRarityStyle((item as any).rarity).bgColor} ${getRarityStyle((item as any).rarity).textColor}`}>
                {(item as any).rarity}
              </Badge>
            )}
          </div>
        ) : (
          <div className="text-center text-gray-500">
            <p className="font-medium">{slotInfo.name}</p>
            <p className="text-xs mt-1">No item equipped</p>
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
  const [equipmentSearch, setEquipmentSearch] = useState("");
  const [equipmentRarity, setEquipmentRarity] = useState<string>("");
  const [equipmentCategory, setEquipmentCategory] = useState<string>("");
  const [equipmentMagical, setEquipmentMagical] = useState<string>("");
  const [selectedItemDetail, setSelectedItemDetail] = useState<any>(null);
  const [newItem, setNewItem] = useState<Partial<InventoryItem>>({ name: "", quantity: 1, type: "gear" });

  const { data: character, isLoading, error } = useQuery({
    queryKey: ['character', id],
    queryFn: () => getCharacter(id!),
    enabled: !!id && isAuthenticated,
    staleTime: 30000,
  });

  const isSpellcaster = character ? SPELLCASTING_CLASSES.includes(character.class.toLowerCase()) : false;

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

  const updateMutation = useMutation({
    mutationFn: (data: Partial<Character>) => updateCharacter(id!, data),
    onSuccess: (updatedCharacter) => {
      queryClient.setQueryData(['character', id], updatedCharacter);
      queryClient.invalidateQueries({ queryKey: ['characters'] });
      setHasUnsavedChanges(false);
      toast({
        title: "Changes Saved",
        description: "Your character has been updated.",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to save changes. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Initialize local state when character loads
  const characterId = character?.id;
  useEffect(() => {
    if (character) {
      const inv = (character.inventory as InventoryItem[]) || [];
      setEditedInventory(inv);
      setEditedCoins((character.coins as Coins) || { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 });
      const spells = (character.spells as { prepared?: string[] }) || {};
      setPreparedSpells(spells.prepared || []);
    }
  }, [characterId]);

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
  const maxHP = calculateMaxHP(character?.level || 1, conMod, hitDie);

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

  const handleSave = () => {
    updateMutation.mutate({
      inventory: editedInventory as any,
      coins: editedCoins as any,
      spells: { prepared: preparedSpells } as any,
    });
  };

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
            <div className={`w-16 h-16 rounded-xl bg-gradient-to-br ${classColor} flex items-center justify-center text-white shadow-lg border-2 border-amber-200 overflow-hidden`}>
              {character.portraitUrl ? (
                <img src={character.portraitUrl} alt={character.name} className="w-full h-full object-cover" />
              ) : (
                <span className="text-2xl font-bold font-display">{character.name.charAt(0)}</span>
              )}
            </div>

            {/* Character Info */}
            <div className="flex-1">
              <h1 className="text-2xl font-display text-amber-900">{character.name}</h1>
              <div className="flex items-center gap-3 text-sm text-amber-700">
                <Badge className={`bg-gradient-to-r ${classColor} text-white border-0`}>
                  Level {character.level} {character.class}
                </Badge>
                <span>{character.subrace || character.race}</span>
                {character.background && <span>• {character.background}</span>}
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
                  <span className="font-bold text-lg">
                    {10 + getModifier(character.dex)}
                  </span>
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

            {/* Save Button */}
            <Button 
              onClick={handleSave}
              disabled={!hasUnsavedChanges || updateMutation.isPending}
              className={`${hasUnsavedChanges ? 'bg-green-600 hover:bg-green-700' : 'bg-gray-400'} text-white`}
              data-testid="button-save"
            >
              {updateMutation.isPending ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Save className="w-4 h-4 mr-2" />
              )}
              {hasUnsavedChanges ? 'Save Changes' : 'Saved'}
            </Button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 py-6">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-4 mb-6 bg-amber-100 border border-amber-300">
            <TabsTrigger value="overview" className="data-[state=active]:bg-amber-200 font-display" data-testid="tab-overview">
              <User className="w-4 h-4 mr-2" />
              Overview
            </TabsTrigger>
            <TabsTrigger value="inventory" className="data-[state=active]:bg-amber-200 font-display" data-testid="tab-inventory">
              <Package className="w-4 h-4 mr-2" />
              Inventory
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
              {/* Ability Scores */}
              <Card className="parchment-light border-2 border-amber-200">
                <CardHeader className="pb-2">
                  <CardTitle className="font-display text-amber-800 flex items-center gap-2">
                    <Target className="w-5 h-5" />
                    Ability Scores
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      { name: 'STR', value: character.str },
                      { name: 'DEX', value: character.dex },
                      { name: 'CON', value: character.con },
                      { name: 'INT', value: character.int },
                      { name: 'WIS', value: character.wis },
                      { name: 'CHA', value: character.cha },
                    ].map(stat => (
                      <div key={stat.name} className="text-center p-3 bg-amber-50 rounded-lg border border-amber-200">
                        <div className="text-xs font-bold text-amber-600">{stat.name}</div>
                        <div className="text-2xl font-display text-amber-900">{stat.value}</div>
                        <div className="text-sm font-bold text-amber-700">
                          {formatModifier(getModifier(stat.value))}
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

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
                    <div className="text-center p-4 bg-blue-50 rounded-lg border border-blue-200">
                      <Shield className="w-6 h-6 mx-auto text-blue-500 mb-1" />
                      <div className="text-2xl font-bold text-blue-800">{10 + getModifier(character.dex)}</div>
                      <div className="text-xs text-blue-600">Armor Class</div>
                    </div>
                    <div className="text-center p-4 bg-amber-50 rounded-lg border border-amber-200">
                      <Zap className="w-6 h-6 mx-auto text-amber-600 mb-1" />
                      <div className="text-2xl font-bold text-amber-800">{30}</div>
                      <div className="text-xs text-amber-600">Speed</div>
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
                      <span className="font-medium text-amber-900">{character.subclass}</span>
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
            </div>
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
                      <EquipmentSlot 
                        slotId="head" 
                        item={editedInventory.find(i => (i as any).equippedSlot === 'head')} 
                        onUnequip={(itemId) => handleUnequipItem(itemId)}
                      />
                    </div>
                    
                    {/* Neck/Back Row */}
                    <div className="col-span-3 flex justify-center gap-3">
                      <EquipmentSlot 
                        slotId="neck" 
                        item={editedInventory.find(i => (i as any).equippedSlot === 'neck')} 
                        onUnequip={(itemId) => handleUnequipItem(itemId)}
                      />
                      <EquipmentSlot 
                        slotId="back" 
                        item={editedInventory.find(i => (i as any).equippedSlot === 'back')} 
                        onUnequip={(itemId) => handleUnequipItem(itemId)}
                      />
                    </div>
                    
                    {/* Main Body Row - Hands, Chest, Wrists */}
                    <div className="flex justify-end">
                      <EquipmentSlot 
                        slotId="wrists" 
                        item={editedInventory.find(i => (i as any).equippedSlot === 'wrists')} 
                        onUnequip={(itemId) => handleUnequipItem(itemId)}
                      />
                    </div>
                    <div className="flex justify-center">
                      <EquipmentSlot 
                        slotId="chest" 
                        item={editedInventory.find(i => (i as any).equippedSlot === 'chest' || (i as any).type === 'armor' && (i as any).equipped)} 
                        onUnequip={(itemId) => handleUnequipItem(itemId)}
                      />
                    </div>
                    <div className="flex justify-start">
                      <EquipmentSlot 
                        slotId="hands" 
                        item={editedInventory.find(i => (i as any).equippedSlot === 'hands')} 
                        onUnequip={(itemId) => handleUnequipItem(itemId)}
                      />
                    </div>
                    
                    {/* Waist Row */}
                    <div className="col-start-2 flex justify-center">
                      <EquipmentSlot 
                        slotId="waist" 
                        item={editedInventory.find(i => (i as any).equippedSlot === 'waist')} 
                        onUnequip={(itemId) => handleUnequipItem(itemId)}
                      />
                    </div>
                    
                    {/* Rings Row */}
                    <div className="col-span-3 flex justify-center gap-3">
                      <EquipmentSlot 
                        slotId="ring1" 
                        item={editedInventory.find(i => (i as any).equippedSlot === 'ring1')} 
                        onUnequip={(itemId) => handleUnequipItem(itemId)}
                      />
                      <EquipmentSlot 
                        slotId="ring2" 
                        item={editedInventory.find(i => (i as any).equippedSlot === 'ring2')} 
                        onUnequip={(itemId) => handleUnequipItem(itemId)}
                      />
                    </div>
                    
                    {/* Feet Row */}
                    <div className="col-start-2 flex justify-center">
                      <EquipmentSlot 
                        slotId="feet" 
                        item={editedInventory.find(i => (i as any).equippedSlot === 'feet')} 
                        onUnequip={(itemId) => handleUnequipItem(itemId)}
                      />
                    </div>
                    
                    {/* Weapons Row */}
                    <div className="col-span-3 mt-4 pt-4 border-t border-amber-200">
                      <div className="text-xs text-amber-600 text-center mb-2 font-medium">Weapons</div>
                      <div className="flex justify-center gap-3">
                        <EquipmentSlot 
                          slotId="mainHand" 
                          item={editedInventory.find(i => (i as any).equippedSlot === 'mainHand' || ((i as any).type === 'weapon' && (i as any).equipped && !(i as any).equippedSlot))} 
                          onUnequip={(itemId) => handleUnequipItem(itemId)}
                        />
                        <EquipmentSlot 
                          slotId="offHand" 
                          item={editedInventory.find(i => (i as any).equippedSlot === 'offHand')} 
                          onUnequip={(itemId) => handleUnequipItem(itemId)}
                        />
                        <EquipmentSlot 
                          slotId="ammunition" 
                          item={editedInventory.find(i => (i as any).equippedSlot === 'ammunition')} 
                          onUnequip={(itemId) => handleUnequipItem(itemId)}
                        />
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
                        {editedInventory.map((item) => (
                          <div
                            key={item.id}
                            className={`flex items-center justify-between p-3 rounded-lg border ${
                              item.type === 'consumable' ? 'bg-green-50 border-green-200' :
                              item.type === 'weapon' ? 'bg-red-50 border-red-200' :
                              item.type === 'armor' ? 'bg-blue-50 border-blue-200' :
                              item.type === 'treasure' ? 'bg-yellow-50 border-yellow-200' :
                              'bg-amber-50 border-amber-200'
                            }`}
                            data-testid={`item-${item.id}`}
                          >
                            <div className="flex items-center gap-3">
                              <Badge variant="outline" className="text-xs capitalize">
                                {item.type}
                              </Badge>
                              <span className="font-medium text-gray-900">{item.name}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-8 w-8 p-0"
                                onClick={() => handleItemQuantityChange(item.id, -1)}
                                data-testid={`button-item-minus-${item.id}`}
                              >
                                <Minus className="w-4 h-4" />
                              </Button>
                              <span className="w-8 text-center font-medium">{item.quantity}</span>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-8 w-8 p-0"
                                onClick={() => handleItemQuantityChange(item.id, 1)}
                                data-testid={`button-item-plus-${item.id}`}
                              >
                                <Plus className="w-4 h-4" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-8 w-8 p-0 text-red-500 hover:text-red-700 hover:bg-red-50"
                                onClick={() => handleRemoveItem(item.id)}
                                data-testid={`button-item-remove-${item.id}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </ScrollArea>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Spells Tab */}
          <TabsContent value="spells" className="space-y-6">
            {!isSpellcaster ? (
              <Card className="parchment-light border-2 border-amber-200 p-8 text-center">
                <Wand2 className="w-16 h-16 mx-auto text-amber-400 mb-4" />
                <h3 className="text-xl font-display text-amber-800 mb-2">No Spellcasting</h3>
                <p className="text-amber-600">
                  {character.class} characters don't have innate spellcasting abilities.
                </p>
              </Card>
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
                            toast({
                              title: "Coming Soon",
                              description: "Full level-up functionality will be available in the next update.",
                            });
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
          <ScrollArea className="flex-1 min-h-0 border border-amber-400 rounded-lg bg-amber-100/30">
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
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-medium text-sm text-gray-900">{item.name}</span>
                                  {item.magical && (
                                    <Sparkles className="w-3 h-3 text-purple-500" />
                                  )}
                                </div>
                                <div className="flex items-center gap-1 mt-1 flex-wrap">
                                  <Badge variant="outline" className="text-[10px] px-1 py-0 capitalize">
                                    {item.rarity || 'mundane'}
                                  </Badge>
                                  {item.category && (
                                    <Badge variant="secondary" className="text-[10px] px-1 py-0 capitalize">
                                      {item.category}
                                    </Badge>
                                  )}
                                  {item.acBase && (
                                    <Badge className="bg-blue-200 text-blue-800 text-[10px] px-1 py-0">
                                      AC {item.acBase}{item.acDexBonus ? '+DEX' : ''}
                                    </Badge>
                                  )}
                                  {item.acBonus && (
                                    <Badge className="bg-blue-200 text-blue-800 text-[10px] px-1 py-0">
                                      +{item.acBonus} AC
                                    </Badge>
                                  )}
                                  {item.damageAmount && (
                                    <Badge className="bg-red-200 text-red-800 text-[10px] px-1 py-0">
                                      {item.damageAmount} {item.damageType || ''}
                                    </Badge>
                                  )}
                                  {item.attackBonus && (
                                    <Badge className="bg-green-200 text-green-800 text-[10px] px-1 py-0">
                                      +{item.attackBonus} hit
                                    </Badge>
                                  )}
                                  {item.requiresAttunement && (
                                    <Badge className="bg-purple-200 text-purple-800 text-[10px] px-1 py-0">
                                      Attunement
                                    </Badge>
                                  )}
                                </div>
                              </div>
                              <Button
                                size="sm"
                                className="bg-amber-600 hover:bg-amber-700 h-7 px-2 shrink-0"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleAddEquipmentItem(item);
                                }}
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
          </ScrollArea>
          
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
    </div>
  );
}
