import { useState, useCallback, useEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  X,
  Heart,
  Shield,
  Sword,
  Wand2,
  Sparkles,
  Backpack,
  Scroll,
  BookOpen,
  Coins,
  Star,
  Dices,
  Target,
  Zap,
  User,
  Crown,
  ChevronRight,
  ChevronLeft,
  Check,
  CircleDot,
  MapPin,
  Skull
} from 'lucide-react';
import type { Character } from '@shared/schema';
import type { QuestEvent } from '@/lib/QuestOrchestrator';
import { calculateMaxHP as sharedCalculateMaxHP, calculateAC as sharedCalculateAC, getAbilityMod, getProficiencyBonus } from '@shared/combatStats';

interface QuestObjective {
  id: string;
  type: 'kill' | 'collect' | 'explore' | 'escort' | 'boss';
  target: string;
  count: number;
  current?: number;
}

interface QuestInfo {
  id: string;
  name: string;
  description: string;
  objectives: QuestObjective[];
  currentZone?: string;
  zoneIndex?: number;
  totalZones?: number;
  portalGateItem?: string;
  rewards?: {
    gold?: number;
    xp?: number;
    items?: string[];
  };
}

interface CharacterSheetOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  character: Character | null;
  onEquipItem?: (itemId: string, equip: boolean) => Promise<void>;
  defaultTab?: 'equipment' | 'inventory' | 'spells';
}

interface QuestLogOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  activeQuest: QuestInfo | null;
  questEvents: readonly QuestEvent[];
  completedQuests: string[];
}

interface DiceRollerOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  onRoll?: (result: DiceRollResult) => void;
}

interface NarrativeLogProps {
  entries: LogEntry[];
  maxVisible?: number;
}

export interface LogEntry {
  id: string;
  timestamp: number;
  message: string;
  type: 'combat' | 'exploration' | 'discovery' | 'rest' | 'system' | 'quest' | 'loot';
  details?: string;
}

export interface DiceRollResult {
  dice: string;
  rolls: number[];
  modifier: number;
  total: number;
  label?: string;
}

function formatModifier(mod: number): string {
  return mod >= 0 ? `+${mod}` : `${mod}`;
}

export function CharacterSheetOverlay({ isOpen, onClose, character, onEquipItem, defaultTab = 'equipment' }: CharacterSheetOverlayProps) {
  const [isTogglingEquip, setIsTogglingEquip] = useState<string | null>(null);
  
  if (!character) return null;
  
  const maxHp = sharedCalculateMaxHP(character);
  const currentHp = maxHp;
  const ac = sharedCalculateAC(character);
  const profBonus = getProficiencyBonus(character.level);
  
  const abilities = [
    { name: 'STR', score: character.str || 10 },
    { name: 'DEX', score: character.dex || 10 },
    { name: 'CON', score: character.con || 10 },
    { name: 'INT', score: character.int || 10 },
    { name: 'WIS', score: character.wis || 10 },
    { name: 'CHA', score: character.cha || 10 },
  ];
  
  const inventory = (character.inventory as Array<{ id?: string; name: string; type?: string; quantity?: number; equipped?: boolean }>) || [];
  const equippedItems = inventory.filter(i => i.equipped);
  const backpackItems = inventory.filter(i => !i.equipped);
  
  const handleToggleEquip = async (itemId: string, currentlyEquipped: boolean) => {
    if (!onEquipItem || isTogglingEquip) return;
    setIsTogglingEquip(itemId);
    try {
      await onEquipItem(itemId, !currentlyEquipped);
    } finally {
      setIsTogglingEquip(null);
    }
  };
  
  const spells = (character.spells as { prepared?: string[]; slotsMax?: Record<string, number>; slotsUsed?: Record<string, number> }) || {};
  const preparedSpells = spells.prepared || [];
  
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="w-[95vw] max-w-2xl max-h-[85vh] bg-gradient-to-b from-stone-900 to-stone-950 border-2 border-amber-700/50 text-white overflow-hidden">
        <DialogHeader className="pb-2 border-b border-amber-700/30">
          <DialogTitle className="flex items-center gap-3 text-amber-200 font-serif text-xl">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-amber-600 to-amber-800 border-2 border-amber-400 flex items-center justify-center">
              <User className="w-5 h-5 text-amber-100" />
            </div>
            <div>
              <div>{character.name}</div>
              <div className="text-sm font-normal text-amber-400/80">
                Level {character.level} {character.race} {character.class}
              </div>
            </div>
          </DialogTitle>
        </DialogHeader>
        
        <div className="py-4 space-y-4 max-h-[60vh] overflow-y-auto">
          <div className="grid grid-cols-3 gap-2 md:gap-4">
            <div className="bg-black/40 rounded-lg p-3 border border-red-800/50 text-center">
              <Heart className="w-6 h-6 text-red-400 mx-auto mb-1" />
              <div className="text-2xl font-bold text-red-300">{currentHp}/{maxHp}</div>
              <div className="text-xs text-gray-400">Hit Points</div>
            </div>
            <div className="bg-black/40 rounded-lg p-3 border border-blue-800/50 text-center">
              <Shield className="w-6 h-6 text-blue-400 mx-auto mb-1" />
              <div className="text-2xl font-bold text-blue-300">{ac}</div>
              <div className="text-xs text-gray-400">Armor Class</div>
            </div>
            <div className="bg-black/40 rounded-lg p-3 border border-amber-800/50 text-center">
              <Star className="w-6 h-6 text-amber-400 mx-auto mb-1" />
              <div className="text-2xl font-bold text-amber-300">+{profBonus}</div>
              <div className="text-xs text-gray-400">Proficiency</div>
            </div>
          </div>
          
          <div className="bg-black/30 rounded-lg p-3 border border-stone-700/50">
            <h4 className="text-sm font-semibold text-amber-300 mb-3">Ability Scores</h4>
            <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
              {abilities.map(({ name, score }) => {
                const mod = getAbilityMod(score);
                return (
                  <div key={name} className="text-center bg-stone-800/50 rounded-lg p-2">
                    <div className="text-xs text-gray-400">{name}</div>
                    <div className="text-lg font-bold text-white">{score}</div>
                    <div className={`text-sm ${mod >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                      {formatModifier(mod)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          
          <Tabs defaultValue={defaultTab} className="w-full">
            <TabsList className="w-full bg-stone-800/50">
              <TabsTrigger value="equipment" className="flex-1">
                <Sword className="w-4 h-4 mr-1" />
                Equipment
              </TabsTrigger>
              <TabsTrigger value="inventory" className="flex-1">
                <Backpack className="w-4 h-4 mr-1" />
                Inventory
              </TabsTrigger>
              <TabsTrigger value="spells" className="flex-1">
                <Wand2 className="w-4 h-4 mr-1" />
                Spells
              </TabsTrigger>
            </TabsList>
            
            <TabsContent value="equipment" className="mt-3">
              <div className="bg-black/30 rounded-lg p-3 border border-stone-700/50 space-y-2">
                {equippedItems.length > 0 ? equippedItems.map((item, idx) => (
                  <div key={item.id || idx} className="flex items-center justify-between p-2 bg-stone-800/50 rounded group">
                    <span className="text-amber-200">{item.name}</span>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="border-green-600 text-green-400">Equipped</Badge>
                      {onEquipItem && item.id && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="opacity-0 group-hover:opacity-100 text-red-400 hover:text-red-300 hover:bg-red-900/30 h-7 px-2"
                          onClick={() => handleToggleEquip(item.id!, true)}
                          disabled={isTogglingEquip === item.id}
                          data-testid={`btn-unequip-${item.id}`}
                        >
                          {isTogglingEquip === item.id ? 'Removing...' : 'Unequip'}
                        </Button>
                      )}
                    </div>
                  </div>
                )) : (
                  <div className="text-center text-gray-500 py-4">No equipment</div>
                )}
              </div>
            </TabsContent>
            
            <TabsContent value="inventory" className="mt-3">
              <ScrollArea className="h-[150px]">
                <div className="bg-black/30 rounded-lg p-3 border border-stone-700/50 space-y-1">
                  {backpackItems.length > 0 ? backpackItems.map((item, idx) => {
                    const canEquip = item.type && ['weapon', 'armor', 'shield', 'focus', 'accessory'].some(t => 
                      item.type?.toLowerCase().includes(t)
                    );
                    return (
                      <div key={item.id || idx} className="flex items-center justify-between p-2 bg-stone-800/30 rounded text-sm group">
                        <span className="text-gray-300">{item.name}</span>
                        <div className="flex items-center gap-2">
                          {item.quantity && item.quantity > 1 && (
                            <Badge variant="secondary" className="text-xs">x{item.quantity}</Badge>
                          )}
                          {onEquipItem && item.id && canEquip && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="opacity-0 group-hover:opacity-100 text-green-400 hover:text-green-300 hover:bg-green-900/30 h-6 px-2 text-xs"
                              onClick={() => handleToggleEquip(item.id!, false)}
                              disabled={isTogglingEquip === item.id}
                              data-testid={`btn-equip-${item.id}`}
                            >
                              {isTogglingEquip === item.id ? '...' : 'Equip'}
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  }) : (
                    <div className="text-center text-gray-500 py-4">Backpack is empty</div>
                  )}
                </div>
              </ScrollArea>
            </TabsContent>
            
            <TabsContent value="spells" className="mt-3">
              <div className="bg-black/30 rounded-lg p-3 border border-stone-700/50">
                {preparedSpells.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {preparedSpells.map((spell, idx) => (
                      <div key={idx} className="flex items-center gap-2 p-2 bg-purple-900/30 rounded border border-purple-700/30">
                        <Sparkles className="w-4 h-4 text-purple-400" />
                        <span className="text-purple-200 text-sm">{spell}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center text-gray-500 py-4">No spells prepared</div>
                )}
              </div>
            </TabsContent>
          </Tabs>
          
          <div className="bg-black/30 rounded-lg p-3 border border-amber-800/30">
            <div className="flex items-center justify-between">
              <span className="text-amber-200 flex items-center gap-2">
                <Coins className="w-4 h-4 text-yellow-500" />
                Gold
              </span>
              <span className="text-yellow-400 font-bold">
                {(character.coins as { gp?: number })?.gp || 0} gp
              </span>
            </div>
          </div>
        </div>
        
        <div className="pt-3 border-t border-amber-700/30">
          <Button
            onClick={onClose}
            className="w-full bg-amber-700 hover:bg-amber-600 text-white"
          >
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function QuestLogOverlay({ isOpen, onClose, activeQuest, questEvents, completedQuests }: QuestLogOverlayProps) {
  const [currentPage, setCurrentPage] = useState(0);
  
  useEffect(() => {
    if (isOpen) setCurrentPage(0);
  }, [isOpen]);
  
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="w-[95vw] max-w-xl max-h-[80vh] p-0 overflow-hidden bg-[#2a1f14] border-4 border-amber-900 rounded-lg shadow-2xl">
        <div 
          className="relative p-8"
          style={{
            backgroundImage: `url("data:image/svg+xml,%3Csvg width='100' height='100' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)' opacity='0.05'/%3E%3C/svg%3E")`,
            backgroundColor: '#d4b896'
          }}
        >
          <button
            onClick={onClose}
            className="absolute top-2 right-2 w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-amber-900/80 hover:bg-amber-800 flex items-center justify-center text-amber-200 z-10"
          >
            <X className="w-5 h-5" />
          </button>
          
          <div className="text-center mb-6">
            <h2 className="text-3xl font-serif text-amber-900 tracking-wide" style={{ fontFamily: 'Cinzel, serif' }}>
              Quest Journal
            </h2>
            <div className="w-32 h-1 bg-gradient-to-r from-transparent via-amber-700 to-transparent mx-auto mt-2" />
          </div>
          
          {activeQuest ? (
            <div className="space-y-4">
              <div className="text-center">
                <h3 className="text-xl font-serif text-amber-800 font-bold">{activeQuest.name}</h3>
                <p className="text-sm text-amber-700/80 italic mt-1">{activeQuest.description}</p>
              </div>
              
              {activeQuest.currentZone && (
                <div className="space-y-2">
                  <div className="flex items-center justify-center gap-2 text-sm text-amber-800">
                    <MapPin className="w-4 h-4" />
                    <span>{activeQuest.currentZone}</span>
                    {activeQuest.zoneIndex !== undefined && activeQuest.totalZones && (
                      <Badge className="bg-amber-700 text-amber-100">
                        Zone {activeQuest.zoneIndex + 1}/{activeQuest.totalZones}
                      </Badge>
                    )}
                  </div>
                  <div className="bg-blue-900/20 border border-blue-700/40 rounded-lg p-3 text-center">
                    <h4 className="text-xs font-bold text-blue-700 mb-1">CURRENT ZONE GOAL</h4>
                    <p className="text-sm text-blue-800">
                      {activeQuest.zoneIndex !== undefined && activeQuest.totalZones ? (
                        activeQuest.zoneIndex === (activeQuest.totalZones || 1) - 1 ? (
                          <span><strong>Final Zone:</strong> Complete all objectives and defeat any remaining enemies. The exit portal will take you to quest completion!</span>
                        ) : activeQuest.portalGateItem ? (
                          <span>
                            <strong>Explore</strong> this area and defeat enemies. 
                            <strong className="text-amber-600"> Find the exit portal</strong> to proceed. 
                            <em className="block mt-1 text-amber-700">Portal requires: <strong>{activeQuest.portalGateItem}</strong> or a <strong>Mysterious Key</strong></em>
                          </span>
                        ) : (
                          <span><strong>Explore</strong> this area to find encounters and treasure. <strong>Find the exit portal</strong> (look for the glowing purple portal at the edge of the map) to proceed to the next zone.</span>
                        )
                      ) : (
                        <span>Explore the zone, defeat enemies, and find the exit portal to progress.</span>
                      )}
                    </p>
                  </div>
                </div>
              )}
              
              <div className="bg-amber-900/10 rounded-lg p-4 border border-amber-800/30">
                <h4 className="text-sm font-semibold text-amber-800 mb-3 flex items-center gap-2">
                  <Target className="w-4 h-4" />
                  Objectives
                </h4>
                <div className="space-y-3">
                  {activeQuest.objectives.map((obj) => {
                    const progress = Math.min(100, ((obj.current || 0) / obj.count) * 100);
                    const isComplete = (obj.current || 0) >= obj.count;
                    
                    return (
                      <div key={obj.id} className={`p-3 rounded ${isComplete ? 'bg-green-900/20 border border-green-700/30' : 'bg-amber-800/10'}`}>
                        <div className="flex items-center justify-between mb-1">
                          <div className="flex items-center gap-2">
                            {isComplete ? (
                              <Check className="w-4 h-4 text-green-600" />
                            ) : (
                              <CircleDot className="w-4 h-4 text-amber-700" />
                            )}
                            <span className={`text-sm ${isComplete ? 'text-green-700 line-through' : 'text-amber-900'}`}>
                              {obj.type === 'kill' && `Defeat ${obj.count} ${obj.target}`}
                              {obj.type === 'collect' && `Collect ${obj.count} ${obj.target}`}
                              {obj.type === 'explore' && `Explore ${obj.target}`}
                              {obj.type === 'escort' && `Escort ${obj.target}`}
                              {obj.type === 'boss' && `Defeat ${obj.target}`}
                            </span>
                          </div>
                          <span className="text-xs text-amber-700">
                            {obj.current || 0}/{obj.count}
                          </span>
                        </div>
                        <Progress value={progress} className="h-1.5" />
                      </div>
                    );
                  })}
                </div>
              </div>
              
              {activeQuest.rewards && (
                <div className="bg-amber-800/10 rounded-lg p-3 border border-amber-700/30">
                  <h4 className="text-xs font-semibold text-amber-700 mb-2">Rewards</h4>
                  <div className="flex items-center gap-4 text-sm">
                    {activeQuest.rewards.gold && (
                      <div className="flex items-center gap-1 text-yellow-700">
                        <Coins className="w-4 h-4" />
                        <span>{activeQuest.rewards.gold} gold</span>
                      </div>
                    )}
                    {activeQuest.rewards.xp && (
                      <div className="flex items-center gap-1 text-purple-700">
                        <Star className="w-4 h-4" />
                        <span>{activeQuest.rewards.xp} XP</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
              
              {questEvents.length > 0 && (
                <div className="mt-4">
                  <h4 className="text-xs font-semibold text-amber-700 mb-2">Recent Events</h4>
                  <ScrollArea className="h-24">
                    <div className="space-y-1 text-xs text-amber-800/70">
                      {questEvents.slice(-5).reverse().map((event, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <ChevronRight className="w-3 h-3" />
                          <span>{event.type.replace(/_/g, ' ')}</span>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                </div>
              )}
            </div>
          ) : (
            <div className="text-center py-8">
              <Scroll className="w-12 h-12 text-amber-700/50 mx-auto mb-4" />
              <p className="text-amber-800/60 italic">No active quest</p>
              <p className="text-sm text-amber-700/50 mt-2">
                Speak to the patrons at the inn to accept a quest.
              </p>
            </div>
          )}
          
          {completedQuests.length > 0 && (
            <div className="mt-6 pt-4 border-t border-amber-800/30">
              <h4 className="text-xs font-semibold text-amber-700 mb-2">Completed Quests</h4>
              <div className="flex flex-wrap gap-2">
                {completedQuests.map((q, idx) => (
                  <Badge key={idx} className="bg-green-800/50 text-green-200 border border-green-700/50">
                    <Check className="w-3 h-3 mr-1" />
                    {q}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function DiceRollerOverlay({ isOpen, onClose, onRoll }: DiceRollerOverlayProps) {
  const [selectedDice, setSelectedDice] = useState<string>('d20');
  const [modifier, setModifier] = useState(0);
  const [rollResult, setRollResult] = useState<DiceRollResult | null>(null);
  const [isRolling, setIsRolling] = useState(false);
  
  const diceTypes = [
    { name: 'd4', sides: 4, color: 'from-red-600 to-red-800' },
    { name: 'd6', sides: 6, color: 'from-orange-600 to-orange-800' },
    { name: 'd8', sides: 8, color: 'from-yellow-600 to-yellow-800' },
    { name: 'd10', sides: 10, color: 'from-green-600 to-green-800' },
    { name: 'd12', sides: 12, color: 'from-blue-600 to-blue-800' },
    { name: 'd20', sides: 20, color: 'from-purple-600 to-purple-800' },
    { name: 'd100', sides: 100, color: 'from-pink-600 to-pink-800' },
  ];
  
  const rollDice = useCallback(() => {
    const dice = diceTypes.find(d => d.name === selectedDice);
    if (!dice) return;
    
    setIsRolling(true);
    
    setTimeout(() => {
      const roll = Math.floor(Math.random() * dice.sides) + 1;
      const result: DiceRollResult = {
        dice: selectedDice,
        rolls: [roll],
        modifier: modifier,
        total: roll + modifier,
        label: modifier !== 0 ? `${selectedDice}${modifier >= 0 ? '+' : ''}${modifier}` : selectedDice
      };
      
      setRollResult(result);
      setIsRolling(false);
      onRoll?.(result);
    }, 800);
  }, [selectedDice, modifier, diceTypes, onRoll]);
  
  const isCritical = rollResult && selectedDice === 'd20' && rollResult.rolls[0] === 20;
  const isCritFail = rollResult && selectedDice === 'd20' && rollResult.rolls[0] === 1;
  
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="w-[95vw] max-w-md bg-gradient-to-b from-stone-900 to-stone-950 border-2 border-amber-700/50 text-white">
        <DialogHeader>
          <DialogTitle className="text-center text-amber-200 font-serif text-xl flex items-center justify-center gap-2">
            <Dices className="w-6 h-6" />
            Dice Roller
          </DialogTitle>
        </DialogHeader>
        
        <div className="py-4 space-y-6">
          <div className="flex flex-wrap justify-center gap-2">
            {diceTypes.map(dice => (
              <button
                key={dice.name}
                onClick={() => setSelectedDice(dice.name)}
                className={`w-14 h-14 rounded-lg bg-gradient-to-b ${dice.color} border-2 transition-all ${
                  selectedDice === dice.name 
                    ? 'border-white scale-110 shadow-lg' 
                    : 'border-white/30 hover:border-white/60'
                } flex items-center justify-center font-bold text-white shadow-md`}
              >
                {dice.name}
              </button>
            ))}
          </div>
          
          <div className="flex items-center justify-center gap-4">
            <span className="text-gray-400">Modifier:</span>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setModifier(m => m - 1)}
                className="w-8 h-8 p-0"
              >
                -
              </Button>
              <span className="w-12 text-center text-lg font-bold text-amber-200">
                {modifier >= 0 ? `+${modifier}` : modifier}
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setModifier(m => m + 1)}
                className="w-8 h-8 p-0"
              >
                +
              </Button>
            </div>
          </div>
          
          <div className="relative h-32 flex items-center justify-center">
            {isRolling ? (
              <div className="text-6xl font-bold text-amber-400 animate-bounce">🎲</div>
            ) : rollResult ? (
              <div className={`text-center ${isCritical ? 'animate-pulse' : ''}`}>
                <div className={`text-6xl font-bold ${
                  isCritical ? 'text-green-400' : isCritFail ? 'text-red-400' : 'text-amber-200'
                }`}>
                  {rollResult.total}
                </div>
                <div className="text-sm text-gray-400 mt-2">
                  {rollResult.rolls[0]} {rollResult.modifier !== 0 && `${rollResult.modifier >= 0 ? '+' : ''}${rollResult.modifier}`}
                </div>
                {isCritical && <div className="text-green-400 font-bold mt-1">CRITICAL!</div>}
                {isCritFail && <div className="text-red-400 font-bold mt-1">CRITICAL FAIL!</div>}
              </div>
            ) : (
              <div className="text-gray-500 italic">Click Roll to cast the dice</div>
            )}
          </div>
          
          <Button
            onClick={rollDice}
            disabled={isRolling}
            className="w-full bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-white font-bold py-3 text-lg"
          >
            {isRolling ? 'Rolling...' : `Roll ${selectedDice}`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function NarrativeLog({ entries, maxVisible = 5 }: NarrativeLogProps) {
  const visibleEntries = entries.slice(-maxVisible);
  
  const getEntryStyle = (type: LogEntry['type']) => {
    switch (type) {
      case 'combat':
        return 'bg-red-900/60 border-red-700/50 text-red-200';
      case 'discovery':
        return 'bg-amber-900/60 border-amber-700/50 text-amber-200';
      case 'quest':
        return 'bg-purple-900/60 border-purple-700/50 text-purple-200';
      case 'loot':
        return 'bg-yellow-900/60 border-yellow-700/50 text-yellow-200';
      case 'rest':
        return 'bg-blue-900/60 border-blue-700/50 text-blue-200';
      case 'exploration':
        return 'bg-green-900/60 border-green-700/50 text-green-200';
      case 'system':
      default:
        return 'bg-stone-800/60 border-stone-600/50 text-gray-300';
    }
  };
  
  const getEntryIcon = (type: LogEntry['type']) => {
    switch (type) {
      case 'combat': return <Sword className="w-3 h-3" />;
      case 'discovery': return <Sparkles className="w-3 h-3" />;
      case 'quest': return <Target className="w-3 h-3" />;
      case 'loot': return <Coins className="w-3 h-3" />;
      case 'rest': return <Heart className="w-3 h-3" />;
      case 'exploration': return <MapPin className="w-3 h-3" />;
      default: return <ChevronRight className="w-3 h-3" />;
    }
  };
  
  if (entries.length === 0) return null;
  
  return (
    <div className="absolute bottom-32 left-4 right-4 max-w-md z-30 pointer-events-none">
      <div className="space-y-1">
        {visibleEntries.map((entry, idx) => {
          const age = Date.now() - entry.timestamp;
          const opacity = Math.max(0.4, 1 - (idx / maxVisible) * 0.3);
          
          return (
            <div
              key={entry.id}
              className={`flex items-start gap-2 px-3 py-2 rounded-lg border backdrop-blur-sm text-sm transition-all ${getEntryStyle(entry.type)}`}
              style={{ opacity }}
            >
              <span className="mt-0.5">{getEntryIcon(entry.type)}</span>
              <span>{entry.message}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export { sharedCalculateMaxHP as calculateMaxHP, sharedCalculateAC as calculateAC, getAbilityMod as getAbilityModifier };
