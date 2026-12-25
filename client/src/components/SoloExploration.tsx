import {INN_BOSSES} from "@shared/innBosses";
import {inArea} from "@shared/rulesEngine/area";
import {obscuredArea,obscureRadius,forceCells,crossesWall,litOrInRange,playerSeesTarget,sightMap,solidBarrier,traceCover,type SightMap,type Cover} from "@shared/rulesEngine/cover";
import {reachable,key as movementKey} from "@shared/rulesEngine/battle";
import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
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
import { PhaserSceneRenderer } from './PhaserSceneRenderer';
import { BG2GameHUD, type DiceRoll } from './BG2HUD';
import {
  CharacterSheetOverlay,
  QuestLogOverlay
} from './GameOverlays';
import { type CombatLogEntry } from './CombatLogPanel';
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
import { generateChestLoot, type LootResult, type ChestRarity } from '@shared/lootEngine';
import type { ActiveCondition } from '@shared/rulesEngine/CombatStateMachine';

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
  portraitUrl?: string;
}

interface CombatEncounter {
  id: string;
  enemies: SpawnedEnemy[];
  description: string;
  initiative: 'player' | 'enemy';
  type: 'ambush' | 'patrol' | 'lair' | 'event';
  playerPosition: { q: number; r: number };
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
  portraitUrl?: string;
  conditions?: ActiveCondition[];
}

interface InlineCombatCompanion {
  id: string;
  name: string;
  class: string;
  position: { q: number; r: number };
  currentHp: number;
  maxHp: number;
  isActive: boolean;
  conditions?: ActiveCondition[];
}

export interface InlineCombatState {
  spellZone?:import("@shared/rulesEngine/battle").Battle["spellZone"];
  serverPhase?:string;
  battleEdition?:"2014"|"2024";
  dragExtra?:number;
  moveOptions?:Record<string,number>;
  sight?:SightMap;
  enemies: CombatEnemy[];
  companions?: InlineCombatCompanion[];
  turnOrder: { id: string; type: 'player' | 'enemy' | 'companion'; initiative: number }[];
  currentTurnIndex: number;
  combatLog: string[];
  playerActionUsed: boolean;
  playerBonusUsed: boolean;
  playerMovementUsed: number;
  playerCurrentHp: number;
  playerMaxHp: number;
  roundNumber: number;
  playerCombatPosition?: { q: number; r: number };
  combatOrigin?: { q: number; r: number };
  playerConditions?: ActiveCondition[];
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
  mapSeed?: number;
  onEncounter: (encounter: CombatEncounter) => void;
  onExit: () => void;
  onRest?: (type: 'short' | 'long',site:{q:number;r:number}) => void;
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
  concentrationSpell?: { name: string; duration: number } | null;
  onCastSpell?: (spellName: string, level?: number) => void;
  onEndConcentration?: () => void;
  lastDiceRoll?: DiceRoll | null;
  externalCombatLog?: CombatLogEntry[];
  onReturnToInn?: () => void;
  onUseAbility?: (abilityName: string) => void;
  onUseItem?: (itemName: string) => void;
  onPlayerCombatMove?: (newPos: { q: number; r: number }, movementCost: number) => void;
  onDash?: () => void;
  questZone?: MapZone;
  plannedEncounters?: Array<{
    id: string;
    hexPosition: { q: number; r: number };
    difficulty: string;
    monsterIds: string[];
    triggerRadius: number;
    triggered: boolean;
  }>;
  portalData?: Array<{
    id: string;
    type: 'entrance' | 'exit' | 'locked' | 'bidirectional';
    position: { q: number; r: number };
    targetZoneId?: string;
    isLocked: boolean;
  }>;
  onPortalUse?: (portalId: string, targetZoneId: string) => void;
  onQuestEncounterTrigger?: (encounterId: string, position: { q: number; r: number }) => void;
  onLootCollect?: (itemId: string, position: { q: number; r: number }) => void;
  onSelectCompanion?: (companionId: string | null) => void;
  onChestLoot?: (loot: LootResult, position: { q: number; r: number }) => void;
}

export function SoloExploration({
  character,
  companions,
  biome,
  mapSize = 60,
  mapSeed,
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
  concentrationSpell,
  onCastSpell,
  onEndConcentration,
  lastDiceRoll,
  externalCombatLog = [],
  onReturnToInn,
  onUseAbility,
  onUseItem,
  onPlayerCombatMove,
  onDash,
  questZone,
  plannedEncounters,
  portalData,
  onPortalUse,
  onQuestEncounterTrigger,
  onLootCollect,
  onSelectCompanion,
  onChestLoot
}: SoloExplorationProps) {
  const [zone, setZone] = useState<MapZone | null>(null);
  const [playerPosition, setPlayerPosition] = useState({ q: 0, r: 0 });
  const [travelState, setTravelState] = useState<TravelState | null>(null);
  const [visibleHexes, setVisibleHexes] = useState<Set<string>>(new Set());
  const [revealedHexes, setRevealedHexes] = useState<Set<string>>(new Set());
  const [explorationLog, setExplorationLog] = useState<ExplorationLog[]>([]);
  const [selectedHex, setSelectedHex] = useState<{ q: number; r: number } | null>(null);
  const [highlightedHexes, setHighlightedHexes] = useState<Set<string>>(new Set());
  const [hexMovementData, setHexMovementData] = useState<Map<string, ReachableHex>>(new Map());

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
  const [narrativeEntries, setNarrativeEntries] = useState<CombatLogEntry[]>([]);
  const [inventoryTab, setInventoryTab] = useState<'equipment' | 'inventory' | 'spells'>('equipment');
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);
  const localTriggeredEncountersRef = useRef<Set<string>>(new Set());
  const [lootedHexes, setLootedHexes] = useState<Set<string>>(new Set());
  
  const addNarrativeEntry = useCallback((message: string, type: CombatLogEntry['type']) => {
    const entry: CombatLogEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      timestamp: Date.now(),
      message,
      type
    };
    setNarrativeEntries(prev => [...prev.slice(-20), entry]);
  }, []);
  
  const stableSeedRef = useRef<number | null>(null);
  
  useEffect(() => {
    // Reset local triggered encounters tracking when zone changes
    localTriggeredEncountersRef.current.clear();
    
    // If quest zone is provided, use it directly instead of generating
    if (questZone) {
      setZone(questZone);
      // Find a valid entrance position
      let entrance = questZone.entrances[0] || { q: Math.floor(questZone.width / 2), r: Math.floor(questZone.height / 2) };
      // Validate the entrance is on a walkable hex
      const entranceHex = questZone.hexes.get(hexKey(entrance.q, entrance.r));
      if (!entranceHex || !entranceHex.isWalkable) {
        // Find any walkable hex near the center
        const centerQ = Math.floor(questZone.width / 2);
        const centerR = Math.floor(questZone.height / 2);
        for (const [key, hex] of questZone.hexes) {
          if (hex.isWalkable) {
            entrance = { q: hex.q, r: hex.r };
            break;
          }
        }
      }
      setPlayerPosition(entrance);
      setTravelState(createTravelState(questZone.biome as BiomeType));
      addLog(`You enter ${questZone.name}. ${questZone.description || 'The area stretches before you.'}`, 'system');
      addNarrativeEntry(`You enter ${questZone.name}.`, 'exploration');
      return;
    }
    
    // Fallback to legacy map generation for non-quest exploration
    if (stableSeedRef.current === null) {
      stableSeedRef.current = mapSeed ?? Date.now();
    }
    const seed = stableSeedRef.current;
    
    const newZone = generateMap(mapSize, mapSize, biome, seed);
    setZone(newZone);
    
    // Find a valid entrance position
    let entrance = newZone.entrances[0] || { q: Math.floor(mapSize / 2), r: Math.floor(mapSize / 2) };
    // Validate the entrance is on a walkable hex
    const entranceHex = newZone.hexes.get(hexKey(entrance.q, entrance.r));
    if (!entranceHex || !entranceHex.isWalkable) {
      // Find any walkable hex near the center
      for (const [key, hex] of newZone.hexes) {
        if (hex.isWalkable) {
          entrance = { q: hex.q, r: hex.r };
          break;
        }
      }
    }
    setPlayerPosition(entrance);
    setTravelState(createTravelState(biome));
    
    addLog(`You enter ${newZone.name}. ${newZone.description}`, 'system');
    addNarrativeEntry(`You enter ${newZone.name}.`, 'exploration');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questZone, biome, mapSize]);
  
  const zoneSight=useMemo(()=>zone?sightMap(zone.hexes.values(),{q:0,r:0}):undefined,[zone]);
  const sight=combatState?combatState.sight:zoneSight;
  const offsetQ=combatState?.combatOrigin?.q??0,offsetR=combatState?.combatOrigin?.r??0;
  const inBattle=!!combatState;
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
      
      if (distance <= effectiveRadius && traceCover(sight,
          {q:pos.q-offsetQ,r:pos.r-offsetR},{q:hex.q-offsetQ,r:hex.r-offsetR})!=="total") {
        visible.add(key);
        hexCell.revealed = true;
      }
    }
    
    return visible;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zone, biome, character.abilities.wis, character.perception,sight,offsetQ,offsetR]);
  
  useEffect(() => {
    // Validate player position is on a valid hex, otherwise find a valid one
    if (zone) {
      const playerKey = hexKey(playerPosition.q, playerPosition.r);
      const playerHex = zone.hexes.get(playerKey);
      if (!playerHex || !playerHex.isWalkable) {
        // Player is off the map, find a valid position
        for (const [key, hex] of zone.hexes) {
          if (hex.isWalkable) {
            setPlayerPosition({ q: hex.q, r: hex.r });
            return; // Early return to re-trigger this effect with valid position
          }
        }
      }
    }
    
    const newVisible = calculateVisibility(playerPosition);
    setVisibleHexes(newVisible);
    setRevealedHexes(prev => {
      const updated = new Set(prev);
      newVisible.forEach(hex => updated.add(hex));
      return updated;
    });
    
    // Combat entities use their initiative positions instead of the travel formation.
    if(inBattle)return;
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
    
    // Position companions on valid adjacent hexes
    const companionEntities = companions.map((c, i) => {
      // Try different offsets to find a valid hex for the companion
      const offsets = [
        { q: (i % 2 === 0 ? 1 : -1), r: (i < 2 ? 0 : 1) },
        { q: 1, r: 0 },
        { q: -1, r: 0 },
        { q: 0, r: 1 },
        { q: 0, r: -1 },
        { q: 1, r: -1 },
        { q: -1, r: 1 }
      ];
      
      let validPosition = playerPosition; // Default to player position if no valid hex found
      for (const offset of offsets) {
        const testPos = { q: playerPosition.q + offset.q, r: playerPosition.r + offset.r };
        const testHex = zone?.hexes.get(hexKey(testPos.q, testPos.r));
        if (testHex && testHex.isWalkable) {
          validPosition = testPos;
          break;
        }
      }
      
      return {
        id: `companion-${c.id}`,
        name: c.name,
        position: validPosition,
        type: 'companion' as const,
        hp: c.currentHp,
        maxHp: c.maxHp
      };
    });
    
    setEntities(prev => {
      const enemyEntities = prev.filter(e => e.type === 'enemy' || e.type === 'npc');
      return [playerEntity, ...companionEntities, ...enemyEntities];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerPosition.q, playerPosition.r, character.currentHp, character.maxHp, character.name, companions.length,calculateVisibility,inBattle]);
  
  const maxMovementRange = Math.floor(character.speed / 5);
  
  useEffect(() => {
    if (!zone) return;
    
    // During combat, calculate highlights based on combat position and remaining movement
    if (combatState) {
      const origin = combatState.combatOrigin || { q: 0, r: 0 };
      const combatWorldPos = {
        q: (combatState.playerCombatPosition?.q || 0) + origin.q,
        r: (combatState.playerCombatPosition?.r || 0) + origin.r
      };
      const currentHex = zone.hexes.get(hexKey(combatWorldPos.q, combatWorldPos.r));
      if (!currentHex) return;
      
      const movementRemaining = (character.speed || 30) - combatState.playerMovementUsed;
      if(combatState.moveOptions){
        const highlights=Object.keys(combatState.moveOptions).map(key=>{
          const [q,r]=key.split(",").map(Number);
          return hexKey(q+origin.q,r+origin.r);
        });
        setHighlightedHexes(new Set(highlights));
        setHexMovementData(new Map());
        return;
      }
      if(combatState.serverPhase){
        const ids=new Set(combatState.playerConditions?.map(c=>c.id));
        const cells=new Set<string>();
        if(combatState.serverPhase==="player"&&combatState.playerCurrentHp>0&&!ids.has("grappled")&&!ids.has("restrained")){
          const blocked=[...combatState.enemies,...combatState.companions??[]].filter(a=>a.currentHp>0)
            .map(a=>({q:a.position.q+origin.q,r:a.position.r+origin.r}));
          const terrain:Record<string,number>={};
          const area=combatState.spellZone;
          for(const h of zone.hexes.values())if(h.isWalkable){
            const p={q:h.q-origin.q,r:h.r-origin.r};
            const difficult=area&&!area.burned?.includes(movementKey(p))&&(["web","entangle"].includes(area.name)?
              inArea(area.center,area.center,p,{type:"square",size:20}):
              ["hunger of hadar","spike growth"].includes(area.name)&&hexDistance(p.q,p.r,area.center.q,area.center.r)<=4)
              &&traceCover(combatState.sight,area.center,p)!=="total";
            terrain[movementKey(h)]=(difficult||h.movementCost>=2?10:5)+(ids.has("prone")?5:0)+(combatState.dragExtra??0);
          }
          for(const {pos} of reachable(combatWorldPos,terrain,blocked,movementRemaining,
            area?.name==="wall of force"?(a,b)=>crossesWall(area,
              {q:a.q-origin.q,r:a.r-origin.r},{q:b.q-origin.q,r:b.r-origin.r}):undefined))
            cells.add(hexKey(pos.q,pos.r));
        }
        setHighlightedHexes(cells);
        setHexMovementData(new Map());
        return;
      }
      const combatMoveRange = Math.floor(movementRemaining / 5);
      
      const movable = getMovableHexes(currentHex, zone, combatMoveRange);
      const highlighted = new Set(movable.map(h => hexKey(h.q, h.r)));
      const moveData = new Map(movable.map(h => [hexKey(h.q, h.r), h]));
      setHighlightedHexes(highlighted);
      setHexMovementData(moveData);
      return;
    }
    
    // Exploration mode
    const currentHex = zone.hexes.get(hexKey(playerPosition.q, playerPosition.r));
    if (!currentHex) return;
    
    const movable = getMovableHexes(currentHex, zone, maxMovementRange);
    const highlighted = new Set(movable.map(h => hexKey(h.q, h.r)));
    const moveData = new Map(movable.map(h => [hexKey(h.q, h.r), h]));
    setHighlightedHexes(highlighted);
    setHexMovementData(moveData);
  }, [zone, playerPosition, maxMovementRange, combatState, character.speed]);
  
  useEffect(() => {
    setSelectedTargetId(selectedEnemy ? selectedEnemy.id : null);
  }, [selectedEnemy]);
  
  // Update player entity position during combat based on playerCombatPosition
  useEffect(() => {
    if (!combatState) return;
    
    const origin = combatState.combatOrigin || { q: 0, r: 0 };
    const combatWorldPos = {
      q: (combatState.playerCombatPosition?.q || 0) + origin.q,
      r: (combatState.playerCombatPosition?.r || 0) + origin.r
    };
    
    // Keep fog, camera and post-combat travel at the restored world hex.
    setPlayerPosition(prev=>prev.q===combatWorldPos.q&&prev.r===combatWorldPos.r?prev:combatWorldPos);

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
    
    setEntities(prev => {
      const nonPlayerEntities = prev.filter(e => e.id !== 'player');
      const playerEntity = {
        id: 'player',
        name: character.name,
        position: combatWorldPos,
        type: 'player' as const,
        hp: character.currentHp,
        maxHp: character.maxHp,
        spriteType: playerSpriteType
      };
      return [playerEntity, ...nonPlayerEntities];
    });
  }, [combatState?.playerCombatPosition?.q, combatState?.playerCombatPosition?.r, combatState?.combatOrigin, character.name, character.currentHp, character.maxHp, character.class]);
  
  useEffect(() => {
    if (!combatState) {
      setEntities(prev => prev.filter(e => e.type !== 'enemy'));
      setSelectedTargetId(null);
      return;
    }
    
    const livingEnemies = combatState.enemies.filter(e => e.currentHp > 0);
    const livingCompanions = (combatState.companions || []).filter(c => c.isActive && c.currentHp > 0);
    const origin = combatState.combatOrigin || { q: 0, r: 0 };
    
    setEntities(prev => {
      // Keep only the player entity
      const playerEntity = prev.find(e => e.type === 'player');
      
      const enemyEntities = livingEnemies.map(e => ({
        id: e.id,
        name: e.name,
        position: {
          q: e.position.q + origin.q,
          r: e.position.r + origin.r,
        },
        type: 'enemy' as const,
        hp: e.currentHp,
        maxHp: e.maxHp,
        spriteType: e.spriteType || `enemy_${e.templateId || 'wolf'}`
      }));
      
      // Update companion entities from combatState with correct positions
      const companionEntities = livingCompanions.map(c => ({
        id: c.id,
        name: c.name,
        position: {
          q: c.position.q + origin.q,
          r: c.position.r + origin.r,
        },
        type: 'companion' as const,
        hp: c.currentHp,
        maxHp: c.maxHp,
        spriteType: `companion_${c.class.toLowerCase()}`
      }));
      
      return playerEntity 
        ? [playerEntity, ...companionEntities, ...enemyEntities]
        : [...companionEntities, ...enemyEntities];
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
      // Clear companion selection when enemy is selected
      if (onSelectCompanion) {
        onSelectCompanion(null);
      }
    } else if (type === 'companion' && onSelectCompanion) {
      // Notify parent about companion selection for healing spell targeting
      onSelectCompanion(id);
      // Clear enemy selection when companion is selected
      if (onSelectEnemy) {
        onSelectEnemy(null);
      }
    } else if (type === 'player' && onSelectCompanion) {
      // Clear companion selection when player is selected (self-target)
      onSelectCompanion(null);
    }
  }, [combatState, onSelectEnemy, onSelectCompanion]);
  
  const handleHexClick = useCallback((q: number, r: number) => {
    if (!zone || !travelState) return;
    
    const targetKey = hexKey(q, r);
    const targetHex = zone.hexes.get(targetKey);
    if (!targetHex) return;
    
    if (combatState) {
      const origin = combatState.combatOrigin || { q: 0, r: 0 };
      
      // Check for enemy on hex - unified targeting
      const enemyOnHex = combatState.enemies.find(
        e => e.position && 
             e.position.q + origin.q === q && 
             e.position.r + origin.r === r && 
             e.currentHp > 0
      );
      if (enemyOnHex) {
        handleSelectTarget(enemyOnHex.id, 'enemy');
        addLog(`Target selected: ${enemyOnHex.name}`, 'combat');
        return;
      }
      
      // Check for companion on hex - unified targeting for healing spells
      const companionOnHex = combatState.companions?.find(
        c => c.position && 
             c.position.q + origin.q === q && 
             c.position.r + origin.r === r && 
             c.isActive
      );
      if (companionOnHex) {
        handleSelectTarget(companionOnHex.id, 'companion');
        addLog(`Ally selected: ${companionOnHex.name}`, 'system');
        return;
      }
      
      // Check for player on hex - self-targeting
      const playerWorldPos = {
        q: (combatState.playerCombatPosition?.q || 0) + origin.q,
        r: (combatState.playerCombatPosition?.r || 0) + origin.r
      };
      if (playerWorldPos.q === q && playerWorldPos.r === r) {
        handleSelectTarget('player', 'player');
        addLog(`Self selected`, 'system');
        return;
      }
      
      const isPlayerTurn = combatState.turnOrder[combatState.currentTurnIndex]?.type === 'player';
      if (!isPlayerTurn) {
        addLog(`It's not your turn to move.`, 'system');
        return;
      }
      
      if(combatState.moveOptions){
        const destination={q:q-origin.q,r:r-origin.r};
        const cost=combatState.moveOptions[movementKey(destination)];
        if(cost===undefined){
          addLog("That hex is outside your available movement.", "system");
          return;
        }
        onPlayerCombatMove?.(destination,cost);
        return;
      }

      // playerWorldPos already defined above for self-targeting check
      const movementCost = hexDistance(playerWorldPos.q, playerWorldPos.r, q, r) * 5;
      const movementRemaining = (character.speed || 30) - combatState.playerMovementUsed;
      
      // Don't allow 0-distance moves (clicking on own hex)
      if (movementCost === 0) {
        return;
      }
      
      if (movementCost > movementRemaining) {
        addLog(`Not enough movement remaining (need ${movementCost}ft, have ${movementRemaining}ft).`, 'system');
        return;
      }
      
      if (!targetHex.isWalkable) {
        addLog(`That hex is blocked.`, 'system');
        return;
      }
      
      const newCombatPos = { q: q - origin.q, r: r - origin.r };
      
      if (onPlayerCombatMove) {
        onPlayerCombatMove(newCombatPos, movementCost);
      }
      return;
    }
    
    const currentHex = zone.hexes.get(hexKey(playerPosition.q, playerPosition.r));
    if (!currentHex) return;
    
    const distance = hexDistance(playerPosition.q, playerPosition.r, q, r);
    
    if (!targetHex.isWalkable) {
      addLog(`You cannot move there - the path is blocked.`, 'system');
      return;
    }
    
    if (!highlightedHexes.has(targetKey)) {
      addLog(`Cannot reach that hex - path may be blocked or too far.`, 'system');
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
      
      // Check for quest-planned encounters first
      if (plannedEncounters && onQuestEncounterTrigger) {
        const questEnc = plannedEncounters.find(enc => 
          !enc.triggered && 
          !localTriggeredEncountersRef.current.has(enc.id) &&
          hexDistance(finalPosition.q, finalPosition.r, enc.hexPosition.q, enc.hexPosition.r) <= enc.triggerRadius
        );
        if (questEnc) {
          // Mark as triggered locally immediately to prevent re-triggering
          localTriggeredEncountersRef.current.add(questEnc.id);
          setPlayerPosition(finalPosition);
          setTravelState(currentTravelState);
          addLog(`Enemies ahead! You've encountered a ${questEnc.difficulty} threat!`, 'encounter');
          onQuestEncounterTrigger(questEnc.id, finalPosition);
          return;
        }
      }
      
      const encounterResult = checkForEncounter(
        currentTravelState,
        hex,
        zone,
        character.level,
        1 + companions.length
      );
      
      if (!questZone && encounterResult.triggered) {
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
    
    // Check for portal at destination
    if (portalData && onPortalUse) {
      const portal = portalData.find(p => p.position.q === q && p.position.r === r);
      if (portal && !portal.isLocked && portal.targetZoneId) {
        addLog(`You approach the portal to ${portal.targetZoneId}...`, 'discovery');
        onPortalUse(portal.id, portal.targetZoneId);
        return;
      }
    }
  }, [zone, questZone, travelState, playerPosition, character, companions, addLog, highlightedHexes, hexMovementData, combatState, onSelectEnemy, onPlayerCombatMove, handleSelectTarget, plannedEncounters, onQuestEncounterTrigger, portalData, onPortalUse]);
  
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
        type: result.encounterType as 'ambush' | 'patrol' | 'lair' | 'event',
        playerPosition: { ...playerPosition }
      });
    }, 1500);
  }, [addLog, onEncounter, playerPosition]);
  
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
  
  const handleInteract = useCallback((hexPosition: { q: number; r: number }, hex: HexCell) => {
    const key = zone?.id + ":" + hexKey(hexPosition.q, hexPosition.r);
    
    if (hex.pointOfInterest === 'treasure') {
      if (lootedHexes.has(key)) {
        addNarrativeEntry('This chest has already been opened.', 'exploration');
        return;
      }
      
      const chestRarity: ChestRarity = questInfo?.zoneIndex && questInfo.zoneIndex >= 2 ? 'uncommon' : 'common';
      const loot = generateChestLoot(character.level, chestRarity);
      if (typeof hex.metadata?.questItem === "string") {
        loot.items.push({name:hex.metadata.questItem,rarity:"common",value:0,description:"Quest item",category:"quest"});
      }
      
      setLootedHexes(prev => new Set([...prev, key]));
      
      addNarrativeEntry(`You open the chest and find:`, 'loot');
      if (loot.gold > 0) {
        addNarrativeEntry(`  ${loot.gold} gold pieces`, 'loot');
      }
      for (const item of loot.items) {
        addNarrativeEntry(`  ${item.name} (${item.rarity})`, 'loot');
      }
      for (const comp of loot.components) {
        addNarrativeEntry(`  ${comp.name}`, 'loot');
      }
      if (loot.xp > 0) {
        addNarrativeEntry(`  +${loot.xp} XP`, 'loot');
      }
      
      addLog(`Opened chest: ${loot.gold}gp, ${loot.items.length} items`, 'discovery');
      
      onChestLoot?.(loot, hexPosition);
    } else if (hex.pointOfInterest === 'exit') {
      const portal = portalData?.find(p => 
        p.position.q === hexPosition.q && p.position.r === hexPosition.r
      );
      
      if (portal) {
        if (portal.isLocked) {
          addNarrativeEntry('This portal is locked. Complete the area objectives to unlock it.', 'exploration');
        } else if (portal.targetZoneId) {
          addNarrativeEntry('You step through the portal...', 'exploration');
          addLog('Portal activated!', 'discovery');
          onPortalUse?.(portal.id, portal.targetZoneId);
        } else {
          addNarrativeEntry('You have completed this area!', 'exploration');
          addLog('Quest zone completed!', 'discovery');
          onPortalUse?.(portal.id, 'complete');
        }
      } else {
        addNarrativeEntry('An exit leading to the next area.', 'exploration');
      }
    } else if (hex.pointOfInterest === 'rest_point') {
      addNarrativeEntry('You can rest here safely.', 'exploration');
    } else if (hex.pointOfInterest === 'merchant') {
      addNarrativeEntry('A traveling merchant offers their wares.', 'exploration');
    } else if (hex.object && hex.object !== 'none') {
      addNarrativeEntry(`You examine the ${hex.object}.`, 'exploration');
    }
  }, [zone, lootedHexes, character.level, questInfo, addNarrativeEntry, addLog, onChestLoot, portalData, onPortalUse]);
  
  const handleRest = useCallback((type: 'short' | 'long') => {
    if(!combatState)onRest?.(type,playerPosition);
  }, [onRest, combatState,playerPosition]);
  
  // Follow the existing movement handler so travel costs and encounter
  // triggers still run on every traversed hex. Never teleport to a boss.
  const lair=plannedEncounters?.find(e=>!e.triggered&&e.id.startsWith("socket_boss_"));
  const approachLair=useMemo(()=>{
    if(!lair||!zone||combatState||zone!==questZone)return;
    const terrain:Record<string,number>={};
    for(const h of zone.hexes.values())if(h.isWalkable)terrain[hexKey(h.q,h.r)]=Math.max(1,h.movementCost);
    for(const cell of reachable(playerPosition,terrain,[],Infinity)){
      if(hexDistance(cell.pos.q,cell.pos.r,lair.hexPosition.q,lair.hexPosition.r)>lair.triggerRadius)continue;
      const next=cell.path.slice().reverse().find(h=>hexMovementData.has(hexKey(h.q,h.r)));
      if(next)return {next,steps:cell.path.length,engage:next===cell.pos};
    }
  },[lair,zone,questZone,combatState,playerPosition,hexMovementData]);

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
  
  const hazard=combatState?.spellZone;
  const footprint=new Set<string>();
  if(hazard&&hazard.name!=="call lightning"&&hazard.name!=="witch bolt"){
    const q=offsetQ+hazard.center.q,r=offsetR+hazard.center.r;
    if(!hazard.burned?.includes(movementKey(hazard.center)))footprint.add(hexKey(q,r));
    if(["entangle","web"].includes(hazard.name))
      for(let dq=-3;dq<=3;dq++)for(let dr=-3;dr<=3;dr++)
        if(!hazard.burned?.includes(movementKey({q:hazard.center.q+dq,r:hazard.center.r+dr}))&&inArea({q,r},{q,r},{q:q+dq,r:r+dr},{type:"square",size:20}))
          footprint.add(hexKey(q+dq,r+dr));
    const obscurity=obscureRadius(hazard.name,hazard.tier);
    if(obscurity){
      const covers=obscuredArea(combatState?.sight,hazard.center,hazard.name,hazard.tier);
      for(let x=-obscurity;x<=obscurity;x++)for(let y=-obscurity;y<=obscurity;y++)
        if(covers({q:hazard.center.q+x,r:hazard.center.r+y}))footprint.add(hexKey(q+x,r+y));
    }
    if(hazard.name==="wall of force")
      for(const cell of forceCells(hazard.center,hazard.wall))footprint.add(hexKey(cell.q+offsetQ,cell.r+offsetR));
    const radius=hazard.name==="spirit guardians"?3:["spike growth","hunger of hadar"].includes(hazard.name)?4:0;
    if(radius)for(let dq=-radius;dq<=radius;dq++)for(let dr=-radius;dr<=radius;dr++)
      if(hexDistance(0,0,dq,dr)<=radius)footprint.add(hexKey(q+dq,r+dr));
    if(hazard.name==="moonbeam"||hazard.name==="flaming sphere")
      for(const cell of getHexNeighbors(q,r))footprint.add(hexKey(cell.q,cell.r));
  }
  const aim=combatState?.serverPhase==="player"&&combatState.enemies.find(e=>e.id===selectedTargetId&&e.currentHp>0);
  const at=combatState?.playerCombatPosition;
  const preview=selectedHex&&highlightedHexes.has(hexKey(selectedHex.q,selectedHex.r))?
    {q:selectedHex.q-offsetQ,r:selectedHex.r-offsetR}:null;
  const bodies=combatState?[...combatState.enemies,...combatState.companions??[]].filter(a=>a.currentHp>0).map(a=>a.position):[];
  const shot=(from:{q:number;r:number},to:{q:number;r:number})=>{
    const enclosed=aim&&combatState?.battleEdition==="2014"&&aim.templateId==="wraith"&&solidBarrier(sight,to);
    const cover:Cover=enclosed||hazard&&crossesWall(hazard,from,to)?"total":traceCover(sight,from,to,bodies);
    const distance=5*hexDistance(from.q,from.r,to.q,to.r);
    const dark=aim&&combatState?.battleEdition==="2014"
      ?!playerSeesTarget(sight,from,to,combatState.playerConditions,aim.conditions)
      :!litOrInRange(sight,from,to);
    const label=cover==="total"?"Total cover · blocked":cover===5?"¾ cover · +5 AC":cover===2?"Half cover · +2 AC":dark?"Open path":"Clear";
    return <span className={cover==="total"||dark?"text-red-300":cover?"text-amber-300":"text-emerald-300"}>{distance} ft · {label}{dark&&cover!=="total"?" · Unseen":""}</span>;
  };
  const maxMovementPoints = character.speed / 5;
  
  return (
    <div className="relative w-full h-full bg-gray-900">
      {/* Full-screen map container */}
      <div className="absolute inset-0">
        <PhaserSceneRenderer
          zone={zone}
          playerPosition={playerPosition}
          entities={entities}
          visibleHexes={visibleHexes}
          revealedHexes={revealedHexes}
          selectedHex={selectedHex}
          highlightedHexes={highlightedHexes}
          spellTargeting={hazard?{aoePreviewHexes:footprint,aoeType:footprint.size>1?"sphere":"cube"}:undefined}
          portals={portalData?.map(p => ({
            id: p.id,
            position: p.position,
            type: p.type,
            targetZoneId: p.targetZoneId || '',
            isLocked: p.isLocked
          }))}
          onHexClick={handleHexClick}
          onHexHover={handleHexHover}
        />
      </div>
      
      {lair&&approachLair&&<button type="button" data-testid="approach-inn-boss"
        className="absolute z-40 top-3 left-1/2 -translate-x-1/2 rounded-lg border border-amber-700 bg-stone-950/95 px-4 py-2 text-sm text-amber-100 shadow-xl hover:border-amber-300 focus-visible:outline-amber-300"
        onClick={()=>handleHexClick(approachLair.next.q,approachLair.next.r)}>
        <span className="block font-serif font-semibold">{INN_BOSSES[lair.monsterIds[0]]?.name??"Boss lair"}</span>
        <span className="text-xs text-amber-300">{approachLair.engage?"Enter combat":"Approach lair"} · {approachLair.steps} hexes away</span>
      </button>}

      {aim&&at&&<div className="pointer-events-none absolute z-40 left-1/2 -translate-x-1/2 rounded-lg border border-amber-700/70 bg-stone-950/95 text-stone-200 shadow-xl px-4 py-2 text-xs text-center"
        style={{bottom:"calc(var(--hud-bottom-height) + 10px)"}} data-testid="target-cover">
        <div><strong className="text-amber-100">{aim.name}</strong> · {shot(at,aim.position)}</div>
        {preview?<div className="mt-1">From highlighted hex · {shot(preview,aim.position)}</div>:
          <div className="text-stone-400 mt-1">Hover a reachable hex to preview your shot</div>}
      </div>}

      {/* BG2-Style Game HUD Overlay */}
      <BG2GameHUD
        character={character}
        companions={companions}
        combatState={combatState}
        selectedTargetId={selectedTargetId}
        combatLog={[...narrativeEntries, ...externalCombatLog].sort((a, b) => 
          parseInt(a.id.split('-')[1] || '0') - parseInt(b.id.split('-')[1] || '0')
        ).slice(-20)}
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
        onSelectTarget={handleSelectTarget}
        onCastSpell={onCastSpell}
        onUseAbility={onUseAbility}
        onUseItem={onUseItem}
        onDash={onDash}
        onInteract={() => {
          const currentHex = zone?.hexes.get(hexKey(playerPosition.q, playerPosition.r));
          if (currentHex?.pointOfInterest || (currentHex?.object && currentHex.object !== 'none')) {
            handleInteract(playerPosition, currentHex);
            return;
          }
          const neighbors = getHexNeighbors(playerPosition.q, playerPosition.r);
          for (const neighbor of neighbors) {
            const hex = zone?.hexes.get(hexKey(neighbor.q, neighbor.r));
            if (hex?.pointOfInterest || (hex?.object && hex.object !== 'none')) {
              handleInteract(neighbor, hex);
              return;
            }
          }
        }}
        fullCharacter={fullCharacter}
        lastDiceRoll={lastDiceRoll}
        onReturnToInn={onReturnToInn}
        concentrationSpell={concentrationSpell}
        nearbyInteractable={(() => {
          const currentHex = zone?.hexes.get(hexKey(playerPosition.q, playerPosition.r));
          const currentKey = hexKey(playerPosition.q, playerPosition.r);
          if (currentHex?.pointOfInterest) {
            if (currentHex.pointOfInterest === 'treasure' && lootedHexes.has(zone?.id + ":" + currentKey)) {
              return { type: 'looted_chest', name: 'Empty Chest' };
            }
            return { type: currentHex.pointOfInterest, name: currentHex.pointOfInterest };
          }
          if (currentHex?.object && currentHex.object !== 'none') {
            return { type: currentHex.object, name: currentHex.object };
          }
          const neighbors = getHexNeighbors(playerPosition.q, playerPosition.r);
          for (const neighbor of neighbors) {
            const hex = zone?.hexes.get(hexKey(neighbor.q, neighbor.r));
            const neighborKey = hexKey(neighbor.q, neighbor.r);
            if (hex?.pointOfInterest) {
              if (hex.pointOfInterest === 'treasure' && lootedHexes.has(zone?.id + ":" + neighborKey)) {
                return { type: 'looted_chest', name: 'Empty Chest' };
              }
              return { type: hex.pointOfInterest, name: hex.pointOfInterest };
            }
            if (hex?.object && hex.object !== 'none') {
              return { type: hex.object, name: hex.object };
            }
          }
          return null;
        })()}
      />
      
      {/* Minimap - positioned next to portrait column with responsive offset */}
      <div className="absolute top-0 z-30" style={{ right: 'var(--hud-right-col)' }}>
        <Minimap
          zone={zone}
          playerPosition={playerPosition}
          revealedHexes={revealedHexes}
          enemies={combatState?.enemies.filter(e => e.position && e.currentHp > 0).map(e => {
            const origin = combatState.combatOrigin || { q: 0, r: 0 };
            return {
              id: e.id,
              position: {
                q: e.position.q + origin.q,
                r: e.position.r + origin.r,
              }
            };
          }) || []}
          size="large"
        />
      </div>
      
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
