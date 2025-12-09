import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { 
  MapPin, 
  Sword, 
  Swords,
  Shield, 
  Heart, 
  Eye, 
  Footprints,
  AlertTriangle,
  Compass,
  Moon,
  Sun,
  Target,
  SkipForward
} from 'lucide-react';
import { IsometricSceneRenderer } from './IsometricSceneRenderer';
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
  onEndTurn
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
  }[]>([]);
  
  useEffect(() => {
    const seed = Date.now();
    const newZone = generateMap(mapSize, mapSize, biome, seed);
    setZone(newZone);
    
    const entrance = newZone.entrances[0] || { q: Math.floor(mapSize / 2), r: Math.floor(mapSize / 2) };
    setPlayerPosition(entrance);
    setTravelState(createTravelState(biome));
    
    addLog(`You enter ${newZone.name}. ${newZone.description}`, 'system');
  }, [biome, mapSize]);
  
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
  }, [zone, biome, character]);
  
  useEffect(() => {
    const newVisible = calculateVisibility(playerPosition);
    setVisibleHexes(newVisible);
    setRevealedHexes(prev => {
      const updated = new Set(prev);
      newVisible.forEach(hex => updated.add(hex));
      return updated;
    });
    
    const playerEntity = {
      id: 'player',
      name: character.name,
      position: playerPosition,
      type: 'player' as const,
      hp: character.currentHp,
      maxHp: character.maxHp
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
    
    setEntities([playerEntity, ...companionEntities]);
  }, [playerPosition, character, companions, calculateVisibility]);
  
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
  
  const handleHexClick = useCallback((q: number, r: number) => {
    if (!zone || !travelState) return;
    
    const targetKey = hexKey(q, r);
    const targetHex = zone.hexes.get(targetKey);
    if (!targetHex) return;
    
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
  }, [zone, travelState, playerPosition, movementPoints, character, companions, addLog, highlightedHexes, hexMovementData]);
  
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
      maxHp: e.maxHp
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
  
  return (
    <div className="flex h-full bg-gray-900">
      <div className="flex-1 relative">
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
        
        {combatState && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-red-900/90 rounded-lg px-4 py-2 text-white flex items-center gap-2 border border-red-600 animate-pulse">
            <Swords className="w-5 h-5 text-red-300" />
            <span className="font-bold text-red-100">COMBAT</span>
            <span className="text-red-200">Round {combatState.roundNumber}</span>
          </div>
        )}
        
        <div className="absolute top-4 left-4 bg-black/80 rounded-lg p-3 text-white max-w-xs">
          <h3 className="font-bold text-amber-400 flex items-center gap-2">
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
      </div>
      
      <div className="w-80 bg-gray-800 border-l border-gray-700 flex flex-col">
        <div className="p-4 border-b border-gray-700">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-bold text-white">{character.name}</h3>
            <Badge variant="outline">Lvl {character.level}</Badge>
          </div>
          
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Heart className="w-4 h-4 text-red-500" />
              <Progress 
                value={(character.currentHp / character.maxHp) * 100}
                className="flex-1 h-2"
              />
              <span className="text-xs text-gray-400">
                {character.currentHp}/{character.maxHp}
              </span>
            </div>
            
            <div className="flex items-center gap-2">
              <Footprints className="w-4 h-4 text-blue-500" />
              <Progress 
                value={(movementPoints / (character.speed / 5)) * 100}
                className="flex-1 h-2"
              />
              <span className="text-xs text-gray-400">
                {movementPoints.toFixed(1)} / {character.speed / 5}
              </span>
            </div>
            
            <div className="flex gap-4 text-xs text-gray-400">
              <div className="flex items-center gap-1">
                <Shield className="w-3 h-3" />
                AC {character.ac}
              </div>
              <div className="flex items-center gap-1">
                <Eye className="w-3 h-3" />
                +{character.perception}
              </div>
            </div>
          </div>
        </div>
        
        {companions.length > 0 && (
          <div className="p-4 border-b border-gray-700">
            <h4 className="text-sm font-semibold text-gray-400 mb-2">Companions</h4>
            <div className="space-y-2">
              {companions.map(c => (
                <div key={c.id} className="flex items-center justify-between text-sm">
                  <span className="text-white">{c.name}</span>
                  <div className="flex items-center gap-2">
                    <Progress 
                      value={(c.currentHp / c.maxHp) * 100}
                      className="w-16 h-1"
                    />
                    <span className="text-xs text-gray-400">
                      {c.currentHp}/{c.maxHp}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        
        {combatState ? (
          <>
            <div className="p-4 border-b border-gray-700">
              <h4 className="text-sm font-semibold text-red-400 mb-2 flex items-center gap-2">
                <Swords className="w-4 h-4" />
                Initiative Order
              </h4>
              <div className="space-y-1">
                {combatState.turnOrder.map((turn, idx) => {
                  const isCurrentTurn = idx === combatState.currentTurnIndex;
                  const enemy = combatState.enemies.find(e => e.id === turn.id);
                  return (
                    <div 
                      key={turn.id}
                      className={`flex items-center justify-between p-2 rounded text-xs ${
                        isCurrentTurn 
                          ? 'bg-red-800 text-white border border-red-500' 
                          : 'bg-gray-700/50 text-gray-300'
                      }`}
                    >
                      <span className={turn.type === 'player' ? 'text-green-400' : turn.type === 'enemy' ? 'text-red-400' : 'text-blue-400'}>
                        {turn.type === 'player' ? character.name : enemy?.name || 'Unknown'}
                      </span>
                      <span className="text-gray-400">{turn.initiative}</span>
                    </div>
                  );
                })}
              </div>
            </div>
            
            <div className="p-4 border-b border-gray-700">
              <h4 className="text-sm font-semibold text-red-400 mb-2">Combat Actions</h4>
              <div className="space-y-2">
                {selectedEnemy ? (
                  <Button
                    size="sm"
                    className="w-full bg-red-700 hover:bg-red-600"
                    onClick={() => onAttackEnemy?.(selectedEnemy)}
                    disabled={combatState.playerActionUsed || combatState.turnOrder[combatState.currentTurnIndex]?.type !== 'player'}
                  >
                    <Sword className="w-4 h-4 mr-2" />
                    Attack {selectedEnemy.name}
                  </Button>
                ) : (
                  <div className="text-xs text-gray-400 text-center py-2">
                    Click an enemy to target them
                  </div>
                )}
                
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={() => onEndTurn?.()}
                  disabled={combatState.turnOrder[combatState.currentTurnIndex]?.type !== 'player'}
                >
                  <SkipForward className="w-4 h-4 mr-2" />
                  End Turn
                </Button>
              </div>
              
              <div className="mt-3 flex gap-2">
                <Badge variant={combatState.playerActionUsed ? 'secondary' : 'default'} className="text-xs">
                  Action {combatState.playerActionUsed ? '✓' : '○'}
                </Badge>
                <Badge variant={combatState.playerBonusUsed ? 'secondary' : 'default'} className="text-xs">
                  Bonus {combatState.playerBonusUsed ? '✓' : '○'}
                </Badge>
              </div>
            </div>
          </>
        ) : (
          <div className="p-4 border-b border-gray-700">
            <h4 className="text-sm font-semibold text-gray-400 mb-2">Actions</h4>
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleRest('short')}
                disabled={isResting}
                className="text-xs"
              >
                <Moon className="w-3 h-3 mr-1" />
                Short Rest
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleRest('long')}
                disabled={isResting}
                className="text-xs"
              >
                <Sun className="w-3 h-3 mr-1" />
                Long Rest
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={onExit}
                className="col-span-2 text-xs"
              >
                <Compass className="w-3 h-3 mr-1" />
                Return to Inn
              </Button>
            </div>
          </div>
        )}
        
        <div className="flex-1 overflow-hidden">
          <h4 className="text-sm font-semibold text-gray-400 p-4 pb-2">Exploration Log</h4>
          <ScrollArea className="h-full px-4 pb-4">
            <div className="space-y-2">
              {explorationLog.map(log => (
                <div 
                  key={log.id}
                  className={`text-xs p-2 rounded ${getLogStyle(log.type)}`}
                >
                  {log.message}
                </div>
              ))}
            </div>
          </ScrollArea>
        </div>
      </div>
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
