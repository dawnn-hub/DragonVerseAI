import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { 
  MapPin, 
  Eye, 
  AlertTriangle
} from 'lucide-react';
import { IsometricSceneRenderer } from './IsometricSceneRenderer';
import { GameHUD, type ActiveBuff, type PreparedSpell } from './GameHUD';
import {
  CharacterSheetOverlay,
  QuestLogOverlay,
  type LogEntry
} from './GameOverlays';
import { CombatLogPanel } from './CombatLogPanel';
import { Minimap } from './Minimap';
import { 
  generateMap, 
  hexKey, 
  getHexNeighbors,
  getHexesInRadius,
  hexDistance,
  BIOME_DEFINITIONS,
  type MapZone,
  type HexCell,
  type BiomeType 
} from '@shared/mapEngine';
import {
  checkForEncounter,
  createTravelState,
  updateTravelState,
  getMovableHexes,
  type TravelState,
  type EncounterResult,
  type SpawnedEnemy,
  type ReachableHex
} from '@shared/travelEncounters';
import type { Character } from '@shared/schema';
import type { QuestEvent } from '@/lib/QuestOrchestrator';

export interface ExplorationCharacter {
  id: string;
  name: string;
  level: number;
  class: string;
  race: string;
  currentHp: number;
  maxHp: number;
  ac: number;
  speed: number;
  perception: number;
  stealth: number;
  proficiencyBonus: number;
  portraitUrl?: string;
  abilities: {
    str: number;
    dex: number;
    con: number;
    int: number;
    wis: number;
    cha: number;
  };
}

export interface ExplorationCompanion {
  id: string;
  name: string;
  currentHp: number;
  maxHp: number;
  ac: number;
}

interface CombatEncounter {
  id: string;
  enemies: SpawnedEnemy[];
  description: string;
  initiative: 'player' | 'enemy';
  type: 'ambush' | 'patrol' | 'lair' | 'event';
}

interface ExplorationLog {
  id: string;
  timestamp: number;
  message: string;
  type: 'movement' | 'encounter' | 'discovery' | 'combat' | 'rest' | 'system';
}

export interface CombatEnemy {
  id: string;
  name: string;
  maxHp: number;
  currentHp: number;
  ac: number;
  attacks: { name: string; damage: string; toHit: number }[];
  cr: number;
  position: { q: number; r: number };
  initiative: number;
  isActive: boolean;
  isBoss?: boolean;
  spriteType?: string;
  templateId?: string;
}

export interface InlineCombatState {
  enemies: CombatEnemy[];
  turnOrder: { id: string; type: 'player' | 'enemy' | 'companion'; initiative: number }[];
  currentTurnIndex: number;
  combatLog: string[];
  playerActionUsed: boolean;
  playerBonusUsed: boolean;
  playerMovementUsed: number;
  playerCurrentHp: number;
  playerMaxHp: number;
  roundNumber: number;
}

interface QuestInfo {
  id: string;
  name: string;
  description: string;
  objectives: { id: string; type: 'kill' | 'collect' | 'explore' | 'escort' | 'boss'; target: string; count: number; current?: number }[];
  currentZone?: string;
  zoneIndex?: number;
  totalZones?: number;
  rewards?: { gold?: number; xp?: number; items?: string[] };
}

interface SoloExplorationProps {
  character: ExplorationCharacter;
  companions: ExplorationCompanion[];
  biome: BiomeType;
  mapSize?: number;
  onEncounter: (encounter: CombatEncounter) => void;
  onExit: () => void;
  onRest?: (type: 'short' | 'long') => void;
  combatState?: InlineCombatState | null;
  selectedEnemy?: CombatEnemy | null;
  onSelectEnemy?: (enemy: CombatEnemy | null) => void;
  onAttackEnemy?: (enemy: CombatEnemy) => void;
  onEndTurn?: () => void;
  onOpenInventory?: () => void;
  onOpenQuestLog?: () => void;
  onOpenCharacterSheet?: () => void;
  fullCharacter?: Character | null;
  questInfo?: QuestInfo | null;
  questEvents?: readonly QuestEvent[];
  completedQuests?: string[];
  onEquipItem?: (itemId: string, equip: boolean) => Promise<void>;
  gameTime?: { hour: number; minute: number };
  weatherType?: 'clear' | 'cloudy' | 'rain' | 'storm' | 'snow';
  activeBuffs?: ActiveBuff[];
  preparedSpells?: PreparedSpell[];
  concentrationSpell?: { name: string; duration: number } | null;
  onCastSpell?: (spellName: string) => void;
  onRemoveBuff?: (buffId: string) => void;
  onEndConcentration?: () => void;
}

export function SoloExploration({
  character,
  companions,
  biome,
  mapSize = 60,
  onEncounter,
  onExit,
  onRest,
  combatState,
  selectedEnemy,
  onSelectEnemy,
  onAttackEnemy,
  onEndTurn,
  onOpenInventory,
  onOpenQuestLog,
  onOpenCharacterSheet,
  fullCharacter,
  questInfo,
  questEvents = [],
  completedQuests = [],
  onEquipItem,
  gameTime,
  weatherType,
  activeBuffs = [],
  preparedSpells = [],
  concentrationSpell,
  onCastSpell,
  onRemoveBuff,
  onEndConcentration
}: SoloExplorationProps) {
  const [zone, setZone] = useState<MapZone | null>(null);
  const [playerPosition, setPlayerPosition] = useState({ q: 0, r: 0 });
  const [travelState, setTravelState] = useState<TravelState | null>(null);
  const [visibleHexes, setVisibleHexes] = useState<Set<string>>(new Set());
  const [revealedHexes, setRevealedHexes] = useState<Set<string>>(new Set());
  const [movementPoints, setMovementPoints] = useState(character.speed / 5);
  const [explorationLog, setExplorationLog] = useState<ExplorationLog[]>([]);
  const [selectedHex, setSelectedHex] = useState<{ q: number; r: number } | null>(null);
  const [highlightedHexes, setHighlightedHexes] = useState<Set<string>>(new Set());
  const [hexMovementData, setHexMovementData] = useState<Map<string, ReachableHex>>(new Map());
  const [isResting, setIsResting] = useState(false);
  const [entities, setEntities] = useState<{
    id: string;
    name: string;
    position: { q: number; r: number };
    type: 'player' | 'companion' | 'enemy' | 'npc';
    hp?: number;
    maxHp?: number;
    spriteType?: string;
  }[]>([]);
  
  const [showCharacterSheet, setShowCharacterSheet] = useState(false);
  const [showQuestLog, setShowQuestLog] = useState(false);
  const [narrativeEntries, setNarrativeEntries] = useState<LogEntry[]>([]);
  const [inventoryTab, setInventoryTab] = useState<'equipment' | 'inventory' | 'spells'>('equipment');
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);
  
  const addNarrativeEntry = useCallback((message: string, type: LogEntry['type']) => {
    const entry: LogEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      timestamp: Date.now(),
      message,
      type
    };
    setNarrativeEntries(prev => [...prev.slice(-20), entry]);
  }, []);
  
  useEffect(() => {
    const seed = Date.now();
    const newZone = generateMap(mapSize, mapSize, biome, seed);
    setZone(newZone);
    
    const entrance = newZone.entrances[0] || { q: Math.floor(mapSize / 2), r: Math.floor(mapSize / 2) };
    setPlayerPosition(entrance);
    setTravelState(createTravelState(biome));
    
    addLog(`You enter ${newZone.name}. ${newZone.description}`, 'system');
    addNarrativeEntry(`You enter ${newZone.name}.`, 'exploration');
  }, [biome, mapSize, addNarrativeEntry]);
  
  const calculateVisibility = useCallback((pos: { q: number; r: number }) => {
    if (!zone) return new Set<string>();
    
    const biomeDef = BIOME_DEFINITIONS[biome];
    const wisdomMod = Math.floor((character.abilities.wis - 10) / 2);
    const perceptionBonus = character.perception;
    
    let baseRadius = biomeDef.baseVisibilityRadius;
    
    if (perceptionBonus >= 7) baseRadius += 2;
    else if (perceptionBonus >= 4) baseRadius += 1;
    
    const visible = new Set<string>();
    const hexesInRange = getHexesInRadius(pos.q, pos.r, baseRadius);
    
    for (const hex of hexesInRange) {
      const key = hexKey(hex.q, hex.r);
      const hexCell = zone.hexes.get(key);
      if (!hexCell) continue;
      
      const distance = hexDistance(pos.q, pos.r, hex.q, hex.r);
      const effectiveRadius = baseRadius + hexCell.visibilityModifier;
      
      if (distance <= effectiveRadius) {
        visible.add(key);
        hexCell.revealed = true;
      }
    }
    
    return visible;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zone, biome, character.abilities.wis, character.perception]);
  
  useEffect(() => {
    const newVisible = calculateVisibility(playerPosition);
    setVisibleHexes(newVisible);
    setRevealedHexes(prev => {
      const updated = new Set(prev);
      newVisible.forEach(hex => updated.add(hex));
      return updated;
    });
    
    const classToSprite: Record<string, string> = {
      fighter: 'player_warrior',
      barbarian: 'player_warrior',
      paladin: 'player_warrior',
      ranger: 'player_archer',
      rogue: 'player_archer',
      monk: 'player_archer',
      wizard: 'player_mage',
      sorcerer: 'player_mage',
      warlock: 'player_mage',
      cleric: 'player_mage',
      druid: 'player_mage',
      bard: 'player_mage',
    };
    const playerSpriteType = classToSprite[character.class.toLowerCase()] || 'player';
    
    const playerEntity = {
      id: 'player',
      name: character.name,
      position: playerPosition,
      type: 'player' as const,
      hp: character.currentHp,
      maxHp: character.maxHp,
      spriteType: playerSpriteType
    };
    
    const companionEntities = companions.map((c, i) => ({
      id: `companion-${c.id}`,
      name: c.name,
      position: {
        q: playerPosition.q + (i % 2 === 0 ? 1 : -1),
        r: playerPosition.r + (i < 2 ? 0 : 1)
      },
      type: 'companion' as const,
      hp: c.currentHp,
      maxHp: c.maxHp
    }));
    
    setEntities(prev => {
      const enemyEntities = prev.filter(e => e.type === 'enemy' || e.type === 'npc');
      return [playerEntity, ...companionEntities, ...enemyEntities];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerPosition.q, playerPosition.r, character.currentHp, character.maxHp, character.name, companions.length]);
  
  useEffect(() => {
    if (!zone) return;
    
    const currentHex = zone.hexes.get(hexKey(playerPosition.q, playerPosition.r));
    if (!currentHex) return;
    
    const movable = getMovableHexes(currentHex, zone, movementPoints);
    const highlighted = new Set(movable.map(h => hexKey(h.q, h.r)));
    const moveData = new Map(movable.map(h => [hexKey(h.q, h.r), h]));
    setHighlightedHexes(highlighted);
    setHexMovementData(moveData);
  }, [zone, playerPosition, movementPoints]);
  
  useEffect(() => {
    setSelectedTargetId(selectedEnemy ? selectedEnemy.id : null);
  }, [selectedEnemy]);
  
  useEffect(() => {
    if (!combatState) {
      setEntities(prev => prev.filter(e => e.type !== 'enemy'));
      setSelectedTargetId(null);
      return;
    }
    
    const livingEnemies = combatState.enemies.filter(e => e.currentHp > 0);
    
    setEntities(prev => {
      const nonEnemyEntities = prev.filter(e => e.type !== 'enemy');
      const enemyEntities = livingEnemies.map(e => ({
        id: e.id,
        name: e.name,
        position: e.position,
        type: 'enemy' as const,
        hp: e.currentHp,
        maxHp: e.maxHp,
        spriteType: e.spriteType || `enemy_${e.templateId || 'wolf'}`
      }));
      return [...nonEnemyEntities, ...enemyEntities];
    });
  }, [combatState]);
  
  const addLog = useCallback((message: string, type: ExplorationLog['type']) => {
    setExplorationLog(prev => [
      {
        id: `log-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        timestamp: Date.now(),
        message,
        type
      },
      ...prev.slice(0, 99)
    ]);
  }, []);
  
  const handleSelectTarget = useCallback((id: string, type: 'player' | 'companion' | 'enemy') => {
    setSelectedTargetId(id);
    
    if (type === 'enemy' && combatState && onSelectEnemy) {
      const enemy = combatState.enemies.find(e => e.id === id);
      if (enemy) {
        onSelectEnemy(enemy);
      }
    }
  }, [combatState, onSelectEnemy]);
  
  const handleHexClick = useCallback((q: number, r: number) => {
    if (!zone || !travelState) return;
    
    const targetKey = hexKey(q, r);
    const targetHex = zone.hexes.get(targetKey);
    if (!targetHex) return;
    
    if (combatState) {
      const enemyOnHex = combatState.enemies.find(
        e => e.position && e.position.q === q && e.position.r === r && e.currentHp > 0
      );
      if (enemyOnHex) {
        handleSelectTarget(enemyOnHex.id, 'enemy');
        addLog(`Target selected: ${enemyOnHex.name}`, 'combat');
        return;
      }
    }
    
    const currentHex = zone.hexes.get(hexKey(playerPosition.q, playerPosition.r));
    if (!currentHex) return;
    
    const distance = hexDistance(playerPosition.q, playerPosition.r, q, r);
    
    if (!targetHex.isWalkable) {
      addLog(`You cannot move there - the path is blocked.`, 'system');
      return;
    }
    
    if (!highlightedHexes.has(targetKey)) {
      if (distance > movementPoints) {
        addLog(`Too far to reach this turn. Rest to recover movement.`, 'system');
      } else {
        addLog(`Cannot reach that hex - path may be blocked.`, 'system');
      }
      setSelectedHex({ q, r });
      return;
    }
    
    const reachableHex = hexMovementData.get(targetKey);
    if (!reachableHex) {
      addLog(`Cannot find path to that hex.`, 'system');
      return;
    }
    
    const { path } = reachableHex;
    
    let currentTravelState = travelState;
    let costSpent = 0;
    let stepsCompleted = 0;
    let finalPosition = playerPosition;
    
    for (const pathHex of path) {
      const hex = zone.hexes.get(hexKey(pathHex.q, pathHex.r));
      if (!hex) continue;
      
      costSpent += hex.movementCost;
      stepsCompleted++;
      finalPosition = { q: pathHex.q, r: pathHex.r };
      
      currentTravelState = updateTravelState(currentTravelState, hex);
      
      const encounterResult = checkForEncounter(
        currentTravelState,
        hex,
        zone,
        character.level,
        1 + companions.length
      );
      
      if (encounterResult.triggered) {
        setMovementPoints(movementPoints - costSpent);
        setPlayerPosition(finalPosition);
        setTravelState(currentTravelState);
        handleEncounterResult(encounterResult, hex);
        addLog(`Your journey is interrupted after ${stepsCompleted} hex${stepsCompleted > 1 ? 'es' : ''}!`, 'encounter');
        return;
      }
      
      if (hex.pointOfInterest) {
        handlePointOfInterest(hex);
      }
    }
    
    setMovementPoints(movementPoints - costSpent);
    setPlayerPosition(finalPosition);
    setTravelState(currentTravelState);
    
    const terrainName = targetHex.terrain.replace('_', ' ');
    if (targetHex.isRoad) {
      addLog(`You travel ${stepsCompleted} hex${stepsCompleted > 1 ? 'es' : ''} along the road.`, 'movement');
    } else {
      addLog(`You move ${stepsCompleted} hex${stepsCompleted > 1 ? 'es' : ''} through ${terrainName} (cost: ${costSpent}).`, 'movement');
    }
    
    if (targetHex.pointOfInterest === 'exit') {
      addLog(`You've found an exit from this area!`, 'discovery');
    }
  }, [zone, travelState, playerPosition, movementPoints, character, companions, addLog, highlightedHexes, hexMovementData, combatState, onSelectEnemy]);
  
  const handleEncounterResult = useCallback((result: EncounterResult, hex: HexCell) => {
    if (result.encounterType === 'event') {
      addLog(result.description, 'discovery');
      return;
    }
    
    addLog(result.description, 'encounter');
    
    const enemyEntities = result.enemies.map(e => ({
      id: e.id,
      name: e.name,
      position: e.position,
      type: 'enemy' as const,
      hp: e.hp,
      maxHp: e.maxHp,
      spriteType: `enemy_${e.templateId}`
    }));
    
    setEntities(prev => [...prev, ...enemyEntities]);
    
    setTimeout(() => {
      onEncounter({
        id: `encounter-${Date.now()}`,
        enemies: result.enemies,
        description: result.description,
        initiative: result.initiative,
        type: result.encounterType as 'ambush' | 'patrol' | 'lair' | 'event'
      });
    }, 1500);
  }, [addLog, onEncounter]);
  
  const handlePointOfInterest = useCallback((hex: HexCell) => {
    switch (hex.pointOfInterest) {
      case 'treasure':
        addLog(`You discover a hidden cache of treasure!`, 'discovery');
        break;
      case 'rest_point':
        addLog(`You find a safe place to rest.`, 'discovery');
        break;
      case 'merchant':
        addLog(`A traveling merchant offers their wares.`, 'discovery');
        break;
      case 'secret':
        addLog(`You uncover a hidden secret!`, 'discovery');
        break;
      case 'entrance':
        addLog(`The entrance to this area.`, 'system');
        break;
      case 'exit':
        addLog(`An exit leading to the next area.`, 'discovery');
        break;
    }
  }, [addLog]);
  
  const handleRest = useCallback((type: 'short' | 'long') => {
    setIsResting(true);
    
    if (type === 'short') {
      addLog(`You take a short rest, catching your breath...`, 'rest');
      setMovementPoints(character.speed / 5);
    } else {
      addLog(`You set up camp for a long rest...`, 'rest');
      setMovementPoints(character.speed / 5);
    }
    
    setTimeout(() => {
      setIsResting(false);
      onRest?.(type);
      addLog(`Your rest is complete. You feel refreshed.`, 'rest');
    }, type === 'short' ? 1000 : 2000);
  }, [character, addLog, onRest]);
  
  const handleHexHover = useCallback((q: number, r: number | null) => {
    if (r === null) {
      setSelectedHex(null);
      return;
    }
    setSelectedHex({ q, r });
  }, []);
  
  if (!zone) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-amber-500 mx-auto mb-4"></div>
          <p className="text-amber-200">Generating map...</p>
        </div>
      </div>
    );
  }
  
  const biomeDef = BIOME_DEFINITIONS[biome];
  const currentHex = zone.hexes.get(hexKey(playerPosition.q, playerPosition.r));
  
  const maxMovementPoints = character.speed / 5;
  
  return (
    <div className="relative w-full h-full bg-gray-900">
      {/* Full-screen map container */}
      <div className="absolute inset-0">
        <IsometricSceneRenderer
          zone={zone}
          playerPosition={playerPosition}
          entities={entities}
          visibleHexes={revealedHexes}
          selectedHex={selectedHex}
          highlightedHexes={highlightedHexes}
          onHexClick={handleHexClick}
          onHexHover={handleHexHover}
        />
      </div>
      
      {/* Location Info - Top Left (offset for party panel) */}
      <div className="absolute top-14 left-80 bg-black/70 backdrop-blur-sm rounded-lg p-3 text-white max-w-xs z-30 transition-all">
        <h3 className="font-bold text-amber-400 flex items-center gap-2 font-serif">
          <MapPin className="w-4 h-4" />
          {zone.name}
        </h3>
        <p className="text-sm text-gray-300 mt-1">{zone.description}</p>
        {currentHex && (
          <div className="mt-2 text-xs space-y-1">
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="text-xs">
                {currentHex.terrain.replace('_', ' ')}
              </Badge>
              {currentHex.isRoad && (
                <Badge variant="secondary" className="text-xs">Road</Badge>
              )}
            </div>
            <div className="flex items-center gap-1 text-gray-400">
              <Eye className="w-3 h-3" />
              <span>Visibility: {biomeDef.baseVisibilityRadius} hexes</span>
            </div>
            <div className="flex items-center gap-1 text-gray-400">
              <AlertTriangle className="w-3 h-3" />
              <span>Danger: {biomeDef.ambientDanger}/5</span>
            </div>
          </div>
        )}
      </div>
      
      {/* Game HUD Overlay */}
      <GameHUD
        character={character}
        companions={companions}
        movementPoints={movementPoints}
        maxMovementPoints={maxMovementPoints}
        combatState={combatState}
        selectedEnemy={selectedEnemy}
        selectedTargetId={selectedTargetId}
        onRest={handleRest}
        onOpenInventory={() => {
          setInventoryTab('inventory');
          setShowCharacterSheet(true);
        }}
        onOpenQuestLog={() => setShowQuestLog(true)}
        onOpenCharacterSheet={() => {
          setInventoryTab('equipment');
          setShowCharacterSheet(true);
        }}
        onAttackEnemy={onAttackEnemy}
        onEndTurn={onEndTurn}
        onSelectPartyMember={() => {}}
        onSelectTarget={handleSelectTarget}
        inGameTime={gameTime}
        weatherType={weatherType}
        activeBuffs={activeBuffs}
        preparedSpells={preparedSpells}
        concentrationSpell={concentrationSpell}
        onCastSpell={onCastSpell}
        onRemoveBuff={onRemoveBuff}
        onEndConcentration={onEndConcentration}
      />
      
      {/* Combat Log Panel - Bottom Left */}
      <CombatLogPanel entries={narrativeEntries} maxVisible={5} />
      
      {/* Minimap - Top Right */}
      <Minimap
        zone={zone}
        playerPosition={playerPosition}
        revealedHexes={revealedHexes}
        enemies={combatState?.enemies.filter(e => e.position && e.currentHp > 0).map(e => ({
          id: e.id,
          position: e.position
        })) || []}
        size="medium"
      />
      
      {/* Modal Overlays */}
      {fullCharacter && (
        <CharacterSheetOverlay
          isOpen={showCharacterSheet}
          onClose={() => setShowCharacterSheet(false)}
          character={fullCharacter}
          onEquipItem={onEquipItem}
          defaultTab={inventoryTab}
        />
      )}
      
      {questInfo && (
        <QuestLogOverlay
          isOpen={showQuestLog}
          onClose={() => setShowQuestLog(false)}
          activeQuest={questInfo}
          completedQuests={completedQuests}
          questEvents={questEvents as QuestEvent[]}
        />
      )}
      
    </div>
  );
}

function getLogStyle(type: ExplorationLog['type']): string {
  switch (type) {
    case 'encounter':
      return 'bg-red-900/50 text-red-200 border border-red-700';
    case 'discovery':
      return 'bg-amber-900/50 text-amber-200 border border-amber-700';
    case 'combat':
      return 'bg-red-800/50 text-red-100 border border-red-600';
    case 'rest':
      return 'bg-blue-900/50 text-blue-200 border border-blue-700';
    case 'movement':
      return 'bg-gray-700/50 text-gray-300';
    case 'system':
    default:
      return 'bg-gray-800/50 text-gray-400';
  }
}

export default SoloExploration;
