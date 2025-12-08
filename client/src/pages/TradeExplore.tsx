import { useState, useEffect, useRef, useCallback } from "react";
import { useParams, useLocation } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  ArrowLeft,
  ArrowRight,
  Tent,
  Loader2,
  Dices,
  Package,
  Pickaxe,
  Skull,
  Swords,
  Heart,
  MapPin,
  Move,
  ZoomIn,
  ZoomOut,
  Search,
  Eye,
  ScrollText,
  Sparkles,
  Star,
  Coins
} from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { BUNNY_BERRY_REGIONS } from "@shared/tradeZones";
import { getMaterialsForRegion, type CraftingMaterialData } from "@shared/craftingMaterials";
import { BIOME_TILE_SETS, getTileForHex, CAMP_TILE, shouldBeObstacle, getObstacleForHex, getObstacleName } from "@/lib/biomeTiles";
import { getMaterialImage } from "@/lib/materialImages";
import { getMonsterImage } from "@/lib/monsterImages";
import { getSpellDamageModifiers, calculateMaxHP } from "@shared/combatStats";

const HEX_RADIUS = 24;
const BASE_HEX_SIZE = 40;
const CANVAS_WIDTH = 1200;
const CANVAS_HEIGHT = 900;

function isInsideHexMap(q: number, r: number): boolean {
  const s = -q - r;
  return Math.abs(q) <= HEX_RADIUS && Math.abs(r) <= HEX_RADIUS && Math.abs(s) <= HEX_RADIUS;
}

function getHexMapCoordinates(): Array<{ q: number; r: number }> {
  const coords: Array<{ q: number; r: number }> = [];
  for (let q = -HEX_RADIUS; q <= HEX_RADIUS; q++) {
    const r1 = Math.max(-HEX_RADIUS, -q - HEX_RADIUS);
    const r2 = Math.min(HEX_RADIUS, -q + HEX_RADIUS);
    for (let r = r1; r <= r2; r++) {
      coords.push({ q, r });
    }
  }
  return coords;
}

const HEX_MAP_COORDS = getHexMapCoordinates();

function getHexCount(): number {
  return HEX_MAP_COORDS.length;
}

const BIOME_TEXTURES: Record<string, { base: string; accent: string; fog: string; light: string }> = {
  "meadow": { base: "#4a7c32", accent: "#5d9340", fog: "#1a2a12", light: "#6ba348" },
  "underground": { base: "#6b5344", accent: "#7d6354", fog: "#2a211a", light: "#8d7564" },
  "forest": { base: "#1e5522", accent: "#2a6b2e", fog: "#0c220e", light: "#3a8540" },
  "cave": { base: "#3d4a6b", accent: "#4d5a7b", fog: "#1a1f2a", light: "#5d6a8b" },
  "wetland": { base: "#7a6b5a", accent: "#8a7b6a", fog: "#2a251f", light: "#9a8b7a" },
  "volcanic": { base: "#8b3a1a", accent: "#a04a2a", fog: "#2a120a", light: "#c05a3a" },
  "enchanted-forest": { base: "#5a3a6b", accent: "#6a4a7b", fog: "#221a2a", light: "#7a5a8b" },
  "lakeside": { base: "#3a5a7b", accent: "#4a6a8b", fog: "#152230", light: "#5a7a9b" },
  "tidal": { base: "#3a5a7b", accent: "#4a6a8b", fog: "#152230", light: "#5a7a9b" },
  "camp": { base: "#6b5a3a", accent: "#7b6a4a", fog: "#2a2318", light: "#8b7a5a" }
};

const RARITY_COLORS: Record<string, string> = {
  common: "#9ca3af",
  uncommon: "#22c55e",
  rare: "#3b82f6",
  epic: "#a855f7"
};

interface MaterialNode {
  id: string;
  hex_q: number;
  hex_r: number;
  material_id: string;
  material_name?: string;
  rarity?: string;
  quantity_remaining: number;
  dc_base: number;
  current_dc: number;
  attempts: number;
  is_destroyed: boolean;
  depleted: boolean;
}

interface GatherResult {
  success: boolean;
  roll: number;
  dc: number;
  quantity: number;
  message: string;
  nodeDestroyed?: boolean;
  nodeDepleted?: boolean;
  criticalFail?: boolean;
  criticalSuccess?: boolean;
}

interface ActivityLogEntry {
  id: string;
  timestamp: Date;
  type: 'search' | 'gather' | 'encounter' | 'move' | 'find';
  roll?: number;
  modifier?: number;
  total?: number;
  dc?: number;
  success?: boolean;
  message: string;
  rarity?: string;
}

interface SearchResult {
  roll: number;
  modifier: number;
  total: number;
  foundMaterial?: CraftingMaterialData;
  encounter?: any;
  message: string;
}

interface CombatEncounter {
  monsterName: string;
  cr: string;
  count: number;
  description: string;
  estimatedAC: number;
  estimatedHP: number;
}

interface AttackOption {
  name: string;
  type: 'weapon' | 'cantrip' | 'spell' | 'ability';
  attackBonus: number;
  damageDice: string;
  damageBonus: number;
  damageType: string;
  breakdown: string[];
  spellLevel?: number;
  abilityType?: 'sneak_attack' | 'divine_smite' | 'rage' | 'second_wind' | 'action_surge' | 'flurry_of_blows';
  requiresCheck?: { type: 'stealth' | 'athletics'; dc: number };
  bonusDamageDice?: string;
  resourceCost?: { type: string; amount: number };
  isToggle?: boolean;
  healingDice?: string;
  healingBonus?: number;
}

interface CombatResult {
  attackRoll: number;
  attackBonus: number;
  totalAttack: number;
  targetAC: number;
  hit: boolean;
  critical: boolean;
  criticalMiss: boolean;
  damageRoll?: number;
  damageBonus?: number;
  totalDamage?: number;
  monsterHP: number;
  monsterDefeated: boolean;
  playerDefeated: boolean;
  monsterAttack?: {
    roll: number;
    bonus: number;
    total: number;
    playerAC: number;
    hit: boolean;
    critical: boolean;
    damage?: number;
    message: string;
  };
  message: string;
}

async function getCharacter(id: string) {
  const res = await fetch(`/api/characters/${id}`, { credentials: 'include' });
  if (!res.ok) return null;
  return res.json();
}

export default function TradeExplore() {
  const { id: characterId, regionSlug } = useParams<{ id: string; regionSlug: string }>();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const region = BUNNY_BERRY_REGIONS.find(r => r.slug === regionSlug);
  const regionMaterials = regionSlug ? getMaterialsForRegion(regionSlug) : [];
  const biomeTexture = region?.biome ? BIOME_TEXTURES[region.biome] : BIOME_TEXTURES.meadow;
  
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const hasInitializedRef = useRef(false);
  const [camera, setCamera] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [hoverHex, setHoverHex] = useState<{ q: number; r: number } | null>(null);
  const [playerPosition, setPlayerPosition] = useState<{ q: number; r: number }>({ q: 0, r: 0 });
  const [isMoving, setIsMoving] = useState(false);
  const [playerImage, setPlayerImage] = useState<HTMLImageElement | null>(null);
  
  const [revealedHexes, setRevealedHexes] = useState<Set<string>>(new Set(['0,0']));
  const [materialNodes, setMaterialNodes] = useState<MaterialNode[]>([]);
  
  const [gatheringNode, setGatheringNode] = useState<MaterialNode | null>(null);
  const [gatherResult, setGatherResult] = useState<GatherResult | null>(null);
  const [isGathering, setIsGathering] = useState(false);
  
  const [combatEncounter, setCombatEncounter] = useState<CombatEncounter | null>(null);
  const [combatResult, setCombatResult] = useState<CombatResult | null>(null);
  const [combatMonsterHP, setCombatMonsterHP] = useState(0);
  const [selectedAttack, setSelectedAttack] = useState<AttackOption | null>(null);
  const [showProfessionXPDialog, setShowProfessionXPDialog] = useState(false);
  const [combatXPReward, setCombatXPReward] = useState(0);
  const [xpApplied, setXpApplied] = useState(false);
  const [playerCurrentHP, setPlayerCurrentHP] = useState<number | null>(null);
  const [encounterSlotsUsed, setEncounterSlotsUsed] = useState<Record<string, number>>({});
  const [showLevelUpDialog, setShowLevelUpDialog] = useState(false);
  const [levelUpInfo, setLevelUpInfo] = useState<{
    professionName: string;
    oldRank: string;
    newRank: string;
    newRankDetails: { bonus: number; dcReduction: number; critSuccessBonus: number; perks: string[] };
    unlockedRecipes: { name: string; rarity: string; description: string }[];
  } | null>(null);
  
  const [tileImages, setTileImages] = useState<Map<string, HTMLImageElement>>(new Map());
  const [tilesLoaded, setTilesLoaded] = useState(false);
  const [obstacleHexes, setObstacleHexes] = useState<Map<string, string>>(new Map());
  
  const [activityLog, setActivityLog] = useState<ActivityLogEntry[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<SearchResult | null>(null);
  const [foundMaterial, setFoundMaterial] = useState<CraftingMaterialData | null>(null);
  const [gatherQuantityRoll, setGatherQuantityRoll] = useState<{ 
    roll: number; 
    dc: number; 
    quantity: number; 
    message: string; 
    modifier?: number; 
    total?: number; 
    skill?: string;
    breakdown?: string[];
  } | null>(null);
  const [showSearchDialog, setShowSearchDialog] = useState(false);
  const [showGatherDialog, setShowGatherDialog] = useState(false);
  const activityLogRef = useRef<HTMLDivElement>(null);
  const [searchedHexes, setSearchedHexes] = useState<Set<string>>(new Set());
  
  // Quest completion state
  const [showQuestCompleteDialog, setShowQuestCompleteDialog] = useState(false);
  const [completingQuest, setCompletingQuest] = useState<any>(null);
  const [selectedXpDestination, setSelectedXpDestination] = useState<string>('adventure');
  const [isCompletingQuest, setIsCompletingQuest] = useState(false);

  const { data: character, isLoading: characterLoading } = useQuery({
    queryKey: [`/api/characters/${characterId}`],
    queryFn: () => getCharacter(characterId!),
    enabled: !!characterId
  });

  const { data: hexData, isLoading: hexLoading } = useQuery({
    queryKey: [`/api/trade/characters/${characterId}/explore-hexes`, regionSlug],
    queryFn: async () => {
      const res = await fetch(`/api/trade/characters/${characterId}/explore-hexes?region=${regionSlug}`, { credentials: 'include' });
      if (!res.ok) return { hexes: [], currentPosition: { q: 0, r: 0 }, nodes: [] };
      return res.json();
    },
    enabled: !!characterId && !!regionSlug
  });

  const { data: materials } = useQuery({
    queryKey: [`/api/trade/characters/${characterId}/materials`],
    queryFn: async () => {
      const res = await fetch(`/api/trade/characters/${characterId}/materials`, { credentials: 'include' });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!characterId
  });

  const { data: trainedProfessions } = useQuery({
    queryKey: [`/api/trade/characters/${characterId}/professions`],
    queryFn: async () => {
      const res = await fetch(`/api/trade/characters/${characterId}/professions`, { credentials: 'include' });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : (data.professions || data.progress || []);
    },
    enabled: !!characterId
  });

  const { data: activeQuests } = useQuery({
    queryKey: [`/api/trade/characters/${characterId}/quests`],
    queryFn: async () => {
      const res = await fetch(`/api/trade/characters/${characterId}/quests`, { credentials: 'include' });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!characterId,
    staleTime: 0
  });

  useEffect(() => {
    if (hexData && !hasInitializedRef.current) {
      hasInitializedRef.current = true;
      setPlayerPosition({ q: 0, r: 0 });
      
      const revealed = new Set<string>();
      if (hexData.hexes && Array.isArray(hexData.hexes)) {
        hexData.hexes.forEach((h: any) => revealed.add(`${h.q},${h.r}`));
      }
      revealed.add('0,0');
      setRevealedHexes(revealed);
      
      if (hexData.nodes && Array.isArray(hexData.nodes)) {
        setMaterialNodes(hexData.nodes);
      }
    }
  }, [hexData]);

  useEffect(() => {
    if (character && obstacleHexes.size > 0) {
      const newRevealed = new Set(revealedHexes);
      const visible = calculateVisibleHexes(playerPosition);
      visible.forEach(hex => newRevealed.add(hex));
      if (newRevealed.size > revealedHexes.size) {
        setRevealedHexes(newRevealed);
      }
    }
  }, [character, playerPosition, obstacleHexes.size]);

  useEffect(() => {
    if (character?.portraitUrl) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => setPlayerImage(img);
      img.src = character.portraitUrl;
    }
  }, [character?.portraitUrl]);

  useEffect(() => {
    if (character && playerCurrentHP === null) {
      const maxHP = character.maxHitPoints || character.hitPoints || calculateMaxHP(character);
      const currentHP = character.currentHitPoints ?? character.hitPoints ?? maxHP;
      setPlayerCurrentHP(currentHP);
    }
  }, [character, playerCurrentHP]);

  const getCurrentHourEpoch = useCallback(() => {
    return Math.floor(Date.now() / (1000 * 60 * 60));
  }, []);

  const getTimeUntilNextReset = useCallback(() => {
    const now = Date.now();
    const nextHour = (Math.floor(now / (1000 * 60 * 60)) + 1) * (1000 * 60 * 60);
    return nextHour - now;
  }, []);

  const [hourEpoch, setHourEpoch] = useState(getCurrentHourEpoch());

  useEffect(() => {
    const checkForReset = () => {
      const currentEpoch = getCurrentHourEpoch();
      if (currentEpoch !== hourEpoch) {
        setHourEpoch(currentEpoch);
        setPlayerPosition({ q: 0, r: 0 });
        setRevealedHexes(new Set(['0,0']));
        setSearchedHexes(new Set());
        setMaterialNodes([]);
        setTilesLoaded(false);
      }
    };

    const interval = setInterval(checkForReset, 1000);
    return () => clearInterval(interval);
  }, [hourEpoch, getCurrentHourEpoch]);

  useEffect(() => {
    if (!regionSlug || tilesLoaded) return;
    
    const tileSet = BIOME_TILE_SETS[regionSlug];
    if (!tileSet) return;
    
    const imagesToLoad: string[] = [...tileSet.tiles, ...tileSet.obstacles, CAMP_TILE];
    const loadedImages = new Map<string, HTMLImageElement>();
    let loadedCount = 0;
    
    imagesToLoad.forEach(src => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        loadedImages.set(src, img);
        loadedCount++;
        if (loadedCount === imagesToLoad.length) {
          setTileImages(loadedImages);
          setTilesLoaded(true);
        }
      };
      img.onerror = () => {
        loadedCount++;
        if (loadedCount === imagesToLoad.length) {
          setTileImages(loadedImages);
          setTilesLoaded(true);
        }
      };
      img.src = src;
    });
    
    const obstacles = new Map<string, string>();
    const baseSeed = regionSlug.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
    const seed = baseSeed + hourEpoch;
    for (const { q, r } of HEX_MAP_COORDS) {
      if (q === 0 && r === 0) continue;
      const result = shouldBeObstacle(q, r, seed);
      if (result.isObstacle) {
        obstacles.set(`${q},${r}`, String(result.obstacleIndex));
      }
    }
    setObstacleHexes(obstacles);
  }, [regionSlug, tilesLoaded, hourEpoch]);

  useEffect(() => {
    if (activityLogRef.current) {
      activityLogRef.current.scrollTop = activityLogRef.current.scrollHeight;
    }
  }, [activityLog.length]);

  useEffect(() => {
    const hexSize = BASE_HEX_SIZE * zoom;
    const playerPixel = {
      x: hexSize * (Math.sqrt(3) * playerPosition.q + Math.sqrt(3)/2 * playerPosition.r),
      y: hexSize * (3/2 * playerPosition.r)
    };
    setCamera({
      x: CANVAS_WIDTH / 2 - playerPixel.x,
      y: CANVAS_HEIGHT / 2 - playerPixel.y
    });
  }, [zoom]);

  const hexSize = BASE_HEX_SIZE * zoom;

  const hexToPixel = useCallback((q: number, r: number) => {
    const x = hexSize * (Math.sqrt(3) * q + Math.sqrt(3)/2 * r);
    const y = hexSize * (3/2 * r);
    return { x: x + camera.x, y: y + camera.y };
  }, [camera, hexSize]);

  const pixelToHex = useCallback((screenX: number, screenY: number) => {
    const x = screenX - camera.x;
    const y = screenY - camera.y;
    const q = (Math.sqrt(3)/3 * x - 1/3 * y) / hexSize;
    const r = (2/3 * y) / hexSize;
    return roundHex(q, r);
  }, [camera, hexSize]);

  const roundHex = (q: number, r: number) => {
    let s = -q - r;
    let rq = Math.round(q);
    let rr = Math.round(r);
    let rs = Math.round(s);

    const q_diff = Math.abs(rq - q);
    const r_diff = Math.abs(rr - r);
    const s_diff = Math.abs(rs - s);

    if (q_diff > r_diff && q_diff > s_diff) {
      rq = -rr - rs;
    } else if (r_diff > s_diff) {
      rr = -rq - rs;
    }
    
    return { q: rq, r: rr };
  };

  const hexDistance = (a: { q: number; r: number }, b: { q: number; r: number }) => {
    return Math.max(
      Math.abs(a.q - b.q),
      Math.abs(a.r - b.r),
      Math.abs((a.q + a.r) - (b.q + b.r))
    );
  };

  const isRevealed = (q: number, r: number) => {
    return revealedHexes.has(`${q},${r}`);
  };

  const getNodeAt = (q: number, r: number): MaterialNode | null => {
    return materialNodes.find((n: MaterialNode) => 
      n.hex_q === q && n.hex_r === r && !n.depleted && !n.is_destroyed
    ) || null;
  };

  const getTerrainColor = (q: number, r: number, revealed: boolean): string => {
    if (!revealed) return biomeTexture.fog;
    
    const seed = (q * 7 + r * 13) % 100;
    if (seed < 40) return biomeTexture.base;
    if (seed < 80) return biomeTexture.accent;
    return biomeTexture.light;
  };

  const getVisionRange = (): number => {
    if (!character) return 4;
    const passivePerception = 10 + (character.wisdomMod || 0) + (character.proficiencyBonus || 2);
    return Math.min(8, Math.max(3, Math.floor(passivePerception / 3)));
  };

  const isObstacleBlocking = (obstacleType: string): boolean => {
    return obstacleType === 'rock' || obstacleType === 'bush';
  };

  const hasLineOfSight = useCallback((from: { q: number; r: number }, to: { q: number; r: number }): boolean => {
    const dist = hexDistance(from, to);
    if (dist === 0) return true;
    if (dist === 1) return true;
    
    const steps = dist;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const q = from.q + (to.q - from.q) * t;
      const r = from.r + (to.r - from.r) * t;
      const hex = roundHex(q, r);
      
      const obstacleType = obstacleHexes.get(`${hex.q},${hex.r}`);
      if (obstacleType && isObstacleBlocking(obstacleType)) {
        return false;
      }
    }
    return true;
  }, [obstacleHexes]);

  const calculateVisibleHexes = useCallback((fromPos: { q: number; r: number }): Set<string> => {
    const visible = new Set<string>();
    const visionRange = getVisionRange();
    
    for (let dq = -visionRange; dq <= visionRange; dq++) {
      for (let dr = -visionRange; dr <= visionRange; dr++) {
        const targetQ = fromPos.q + dq;
        const targetR = fromPos.r + dr;
        
        if (!isInsideHexMap(targetQ, targetR)) continue;
        
        const dist = hexDistance(fromPos, { q: targetQ, r: targetR });
        if (dist > visionRange) continue;
        
        if (hasLineOfSight(fromPos, { q: targetQ, r: targetR })) {
          visible.add(`${targetQ},${targetR}`);
        }
      }
    }
    
    return visible;
  }, [hasLineOfSight, character]);

  const addLogEntry = (entry: Omit<ActivityLogEntry, 'id' | 'timestamp'>) => {
    const newEntry: ActivityLogEntry = {
      ...entry,
      id: `log-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date()
    };
    setActivityLog(prev => [...prev.slice(-49), newEntry]);
    setTimeout(() => {
      activityLogRef.current?.scrollTo({ top: activityLogRef.current.scrollHeight, behavior: 'smooth' });
    }, 100);
  };

  const getSearchModifier = (): { modifier: number; skill: string } => {
    if (!character) return { modifier: 0, skill: 'Perception' };
    
    const perceptionMod = (character.wisdomMod || 0) + (character.skills?.perception ? (character.proficiencyBonus || 2) : 0);
    const investigationMod = (character.intelligenceMod || 0) + (character.skills?.investigation ? (character.proficiencyBonus || 2) : 0);
    
    if (investigationMod > perceptionMod) {
      return { modifier: investigationMod, skill: 'Investigation' };
    }
    return { modifier: perceptionMod, skill: 'Perception' };
  };

  const getRarityDC = (rarity: string): number => {
    switch (rarity) {
      case 'common': return 8;
      case 'uncommon': return 12;
      case 'rare': return 16;
      case 'epic': return 20;
      default: return 10;
    }
  };

  const getGatherModifier = (): { modifier: number; skill: string; breakdown: string[] } => {
    if (!character) return { modifier: 0, skill: 'Wisdom', breakdown: [] };
    
    const breakdown: string[] = [];
    let modifier = 0;
    let skill = 'Wisdom';
    
    const wisMod = character.wisdomMod || 0;
    modifier += wisMod;
    breakdown.push(`WIS ${wisMod >= 0 ? '+' : ''}${wisMod}`);
    
    if (character.skills?.nature?.proficient) {
      const profBonus = character.proficiencyBonus || 2;
      modifier += profBonus;
      breakdown.push(`Nature +${profBonus}`);
      skill = 'Nature';
    }
    
    if (character.skills?.survival?.proficient) {
      const profBonus = character.proficiencyBonus || 2;
      if (!character.skills?.nature?.proficient) {
        modifier += profBonus;
        breakdown.push(`Survival +${profBonus}`);
        skill = 'Survival';
      }
    }
    
    const inv = character.inventory as Array<{ name?: string; type?: string }> | undefined;
    if (Array.isArray(inv)) {
      const hasHerbalistKit = inv.some(i => 
        i.name?.toLowerCase().includes('herbalism kit') || 
        i.name?.toLowerCase().includes("herbalist's kit")
      );
      if (hasHerbalistKit && region?.biome === 'meadow') {
        modifier += 2;
        breakdown.push(`Herbalism Kit +2`);
      }
      
      const hasProspectorsPick = inv.some(i => i.name?.toLowerCase().includes("prospector's pick"));
      if (hasProspectorsPick && (region?.biome === 'cave' || region?.biome === 'volcanic')) {
        modifier += 2;
        breakdown.push(`Prospector's Pick +2`);
      }
      
      const hasGatheringGloves = inv.some(i => i.name?.toLowerCase().includes('gathering gloves'));
      if (hasGatheringGloves) {
        modifier += 1;
        breakdown.push(`Gathering Gloves +1`);
      }
    }
    
    return { modifier, skill, breakdown };
  };

  const getAbilityMod = (score: number | undefined): number => {
    if (score === undefined || score === null) return 0;
    return Math.floor((score - 10) / 2);
  };

  const getHitDieType = (className: string): number => {
    const classHitDice: Record<string, number> = {
      'barbarian': 12,
      'fighter': 10, 'paladin': 10, 'ranger': 10,
      'bard': 8, 'cleric': 8, 'druid': 8, 'monk': 8, 'rogue': 8, 'warlock': 8,
      'sorcerer': 6, 'wizard': 6
    };
    return classHitDice[className.toLowerCase()] || 8;
  };

  const calculateMaxHP = (char: any): number => {
    if (!char) return 10;
    
    const hitDie = getHitDieType(char.class || '');
    const conMod = getAbilityMod(char.con ?? 10);
    const level = char.level || 1;
    
    let hp = hitDie + conMod;
    
    for (let i = 2; i <= level; i++) {
      hp += Math.floor(hitDie / 2) + 1 + conMod;
    }
    
    return Math.max(hp, 1);
  };

  const getAttackOptions = (): AttackOption[] => {
    if (!character) return [];
    
    const options: AttackOption[] = [];
    const profBonus = character.proficiencyBonus || 2;
    
    const stats = (character as any).stats || (character as any).abilityScores || character || {};
    const strMod = character.strengthMod ?? getAbilityMod(character.str ?? stats.strength ?? stats.str ?? 10);
    const dexMod = character.dexterityMod ?? getAbilityMod(character.dex ?? stats.dexterity ?? stats.dex ?? 10);
    const intMod = character.intelligenceMod ?? getAbilityMod(character.int ?? stats.intelligence ?? stats.int ?? 10);
    const wisMod = character.wisdomMod ?? getAbilityMod(character.wis ?? stats.wisdom ?? stats.wis ?? 10);
    const chaMod = character.charismaMod ?? getAbilityMod(character.cha ?? stats.charisma ?? stats.cha ?? 10);
    
    const getSpellcastingMod = (): number => {
      const cls = (character.class || '').toLowerCase();
      if (['wizard'].includes(cls)) return intMod;
      if (['cleric', 'druid', 'ranger'].includes(cls)) return wisMod;
      if (['bard', 'paladin', 'sorcerer', 'warlock'].includes(cls)) return chaMod;
      return Math.max(intMod, wisMod, chaMod);
    };
    
    const spellMod = getSpellcastingMod();
    
    const equipment = character.equipment as Record<string, any> | undefined;
    const inventory = character.inventory as Array<{ 
      name?: string; 
      type?: string; 
      damage?: string;
      damageDice?: string;
      damageType?: string;
      equipped?: boolean;
      attackBonus?: number;
      damageBonus?: number;
      properties?: string[];
    }> | undefined;
    
    const findWeaponInInventory = (weaponRef: string | undefined) => {
      if (!weaponRef || !inventory) return null;
      const refLower = weaponRef.toLowerCase().trim();
      return inventory.find(item => {
        const isWeapon = item.type?.toLowerCase() === 'weapon' || 
          (item as any).category?.toLowerCase() === 'weapon' ||
          !!(item.damage || item.damageDice);
        if (!isWeapon) return false;
        
        const nameMatch = item.name?.toLowerCase().trim() === refLower;
        const idMatch = typeof (item as any).id === 'string' && (item as any).id.toLowerCase().trim() === refLower;
        const slugMatch = typeof (item as any).slug === 'string' && (item as any).slug.toLowerCase().trim() === refLower;
        const itemIdMatch = typeof (item as any).itemId === 'string' && (item as any).itemId.toLowerCase().trim() === refLower;
        return nameMatch || idMatch || slugMatch || itemIdMatch;
      });
    };
    
    const extractWeaponRef = (equipRef: any): string | undefined => {
      if (!equipRef) return undefined;
      if (typeof equipRef === 'string') return equipRef;
      if (typeof equipRef === 'object') {
        return equipRef.name || equipRef.id || equipRef.itemId || equipRef.slug || undefined;
      }
      return undefined;
    };
    
    const mainHandWeaponName = extractWeaponRef(equipment?.mainHandWeapon) || extractWeaponRef(equipment?.mainHand);
    const offHandWeaponName = extractWeaponRef(equipment?.offHandWeapon) || extractWeaponRef(equipment?.offHand);
    const rangedWeaponName = extractWeaponRef(equipment?.rangedWeapon) || extractWeaponRef(equipment?.ranged);
    
    const mainHandWeapon = findWeaponInInventory(mainHandWeaponName) || 
      (typeof equipment?.mainHand === 'object' ? equipment.mainHand : null);
    const offHandWeapon = findWeaponInInventory(offHandWeaponName) ||
      (typeof equipment?.offHand === 'object' ? equipment.offHand : null);
    const rangedWeapon = findWeaponInInventory(rangedWeaponName) ||
      (typeof equipment?.ranged === 'object' ? equipment.ranged : null);
    
    const equippedWeapons = inventory?.filter(item => 
      item.type?.toLowerCase() === 'weapon' && item.equipped
    ) || [];
    
    const addWeaponOption = (weapon: any, slot: string) => {
      if (!weapon || !weapon.name) return;
      
      const isFinesse = weapon.properties?.includes('finesse') || 
        weapon.name.toLowerCase().includes('rapier') ||
        weapon.name.toLowerCase().includes('dagger') ||
        weapon.name.toLowerCase().includes('shortsword') ||
        weapon.name.toLowerCase().includes('scimitar');
      
      const isRanged = weapon.category === 'ranged' || 
        weapon.name.toLowerCase().includes('bow') ||
        weapon.name.toLowerCase().includes('crossbow') ||
        weapon.name.toLowerCase().includes('sling');
      
      const abilityMod = isRanged ? dexMod : (isFinesse ? Math.max(strMod, dexMod) : strMod);
      const attackBonus = abilityMod + profBonus + (weapon.attackBonus || 0);
      const damageBonus = abilityMod + (weapon.damageBonus || 0);
      
      let damageDice = weapon.damageDice || '1d6';
      let damageType = weapon.damageType || 'slashing';
      
      if (weapon.damage && typeof weapon.damage === 'string') {
        const damageMatch = weapon.damage.match(/^(\d+d\d+(?:\s*\+\s*\d+)?)\s*(\w+)?/i);
        if (damageMatch) {
          damageDice = damageMatch[1].replace(/\s/g, '');
          if (damageMatch[2]) {
            damageType = damageMatch[2].toLowerCase();
          }
        }
      }
      
      const breakdown = [];
      breakdown.push(isRanged ? `DEX ${dexMod >= 0 ? '+' : ''}${dexMod}` : 
        (isFinesse ? `${strMod >= dexMod ? 'STR' : 'DEX'} ${abilityMod >= 0 ? '+' : ''}${abilityMod}` : 
          `STR ${strMod >= 0 ? '+' : ''}${strMod}`));
      breakdown.push(`Prof +${profBonus}`);
      if (weapon.attackBonus) breakdown.push(`Magic +${weapon.attackBonus}`);
      
      const alreadyAdded = options.some(opt => opt.name === weapon.name);
      if (!alreadyAdded) {
        options.push({
          name: weapon.name,
          type: 'weapon',
          attackBonus,
          damageDice,
          damageBonus,
          damageType,
          breakdown
        });
      }
    };
    
    if (mainHandWeapon) addWeaponOption(mainHandWeapon, 'mainHand');
    if (offHandWeapon && offHandWeapon.type?.toLowerCase() !== 'shield') addWeaponOption(offHandWeapon, 'offHand');
    if (rangedWeapon) addWeaponOption(rangedWeapon, 'ranged');
    
    equippedWeapons.forEach(weapon => addWeaponOption(weapon, 'equipped'));
    
    if (options.length === 0) {
      const unarmedBonus = strMod + profBonus;
      options.push({
        name: 'Unarmed Strike',
        type: 'weapon',
        attackBonus: unarmedBonus,
        damageDice: '1',
        damageBonus: strMod,
        damageType: 'bludgeoning',
        breakdown: [`STR ${strMod >= 0 ? '+' : ''}${strMod}`, `Prof +${profBonus}`]
      });
    }
    
    interface SpellData {
      cantripsKnown?: Array<{ name?: string; damage?: string; damageType?: string; level?: number } | string>;
      known?: Array<{ name?: string; damage?: string; damageType?: string; level?: number; id?: string }>;
      prepared?: string[];
      slotsMax?: Record<string, number>;
      slotsUsed?: Record<string, number>;
    }
    
    const spells = character.spells as SpellData | undefined;
    const cantripsRaw = spells?.cantripsKnown || [];
    const knownSpells = spells?.known || [];
    const preparedSpellIds = spells?.prepared || [];
    
    const characterSpellSlots = character.spellSlots as Record<string, { used: number; max: number }> | undefined;
    let slotsMax: Record<string, number> = spells?.slotsMax || {};
    let slotsUsed: Record<string, number> = spells?.slotsUsed || {};
    
    if (characterSpellSlots && Object.keys(characterSpellSlots).length > 0) {
      for (const [level, slot] of Object.entries(characterSpellSlots)) {
        if (slot && typeof slot.max === 'number') {
          slotsMax[level] = slot.max;
          slotsUsed[level] = slot.used || 0;
        }
      }
    }
    
    const allPreparedStrings = preparedSpellIds.filter((s): s is string => typeof s === 'string');
    
    const cls = (character.class || '').toLowerCase();
    let abilityName = 'CHA';
    if (['wizard'].includes(cls)) abilityName = 'INT';
    if (['cleric', 'druid', 'ranger'].includes(cls)) abilityName = 'WIS';
    
    const spellAttackBonus = spellMod + profBonus;
    const characterLevel = character.level || 1;
    
    const DAMAGE_CANTRIPS: Record<string, { dice: string; type: string; scaling?: boolean }> = {
      'fire bolt': { dice: '1d10', type: 'fire', scaling: true },
      'firebolt': { dice: '1d10', type: 'fire', scaling: true },
      'eldritch blast': { dice: '1d10', type: 'force', scaling: true },
      'eldritchblast': { dice: '1d10', type: 'force', scaling: true },
      'sacred flame': { dice: '1d8', type: 'radiant', scaling: true },
      'sacredflame': { dice: '1d8', type: 'radiant', scaling: true },
      'toll the dead': { dice: '1d12', type: 'necrotic', scaling: true },
      'tollthedead': { dice: '1d12', type: 'necrotic', scaling: true },
      'chill touch': { dice: '1d8', type: 'necrotic', scaling: true },
      'chilltouch': { dice: '1d8', type: 'necrotic', scaling: true },
      'ray of frost': { dice: '1d8', type: 'cold', scaling: true },
      'rayoffrost': { dice: '1d8', type: 'cold', scaling: true },
      'shocking grasp': { dice: '1d8', type: 'lightning', scaling: true },
      'shockinggrasp': { dice: '1d8', type: 'lightning', scaling: true },
      'acid splash': { dice: '1d6', type: 'acid', scaling: true },
      'acidsplash': { dice: '1d6', type: 'acid', scaling: true },
      'poison spray': { dice: '1d12', type: 'poison', scaling: true },
      'poisonspray': { dice: '1d12', type: 'poison', scaling: true },
      'produce flame': { dice: '1d8', type: 'fire', scaling: true },
      'produceflame': { dice: '1d8', type: 'fire', scaling: true },
      'thorn whip': { dice: '1d6', type: 'piercing', scaling: true },
      'thornwhip': { dice: '1d6', type: 'piercing', scaling: true },
      'vicious mockery': { dice: '1d4', type: 'psychic', scaling: true },
      'viciousmockery': { dice: '1d4', type: 'psychic', scaling: true },
      'word of radiance': { dice: '1d6', type: 'radiant', scaling: true },
      'wordofradiance': { dice: '1d6', type: 'radiant', scaling: true },
      'frostbite': { dice: '1d6', type: 'cold', scaling: true },
      'thunderclap': { dice: '1d6', type: 'thunder', scaling: true },
      'primal savagery': { dice: '1d10', type: 'acid', scaling: true },
      'primalsavagery': { dice: '1d10', type: 'acid', scaling: true },
      'sword burst': { dice: '1d6', type: 'force', scaling: true },
      'swordburst': { dice: '1d6', type: 'force', scaling: true },
      'mind sliver': { dice: '1d6', type: 'psychic', scaling: true },
      'mindsliver': { dice: '1d6', type: 'psychic', scaling: true },
      'create bonfire': { dice: '1d8', type: 'fire', scaling: true },
      'createbonfire': { dice: '1d8', type: 'fire', scaling: true },
    };
    
    const DAMAGE_SPELLS: Record<string, { dice: string; type: string; level: number }> = {
      'magic missile': { dice: '3d4+3', type: 'force', level: 1 },
      'burning hands': { dice: '3d6', type: 'fire', level: 1 },
      'chromatic orb': { dice: '3d8', type: 'varies', level: 1 },
      'guiding bolt': { dice: '4d6', type: 'radiant', level: 1 },
      'inflict wounds': { dice: '3d10', type: 'necrotic', level: 1 },
      'thunderwave': { dice: '2d8', type: 'thunder', level: 1 },
      'witch bolt': { dice: '1d12', type: 'lightning', level: 1 },
      'ice knife': { dice: '2d10', type: 'cold', level: 1 },
      'chaos bolt': { dice: '2d8+1d6', type: 'varies', level: 1 },
      'scorching ray': { dice: '6d6', type: 'fire', level: 2 },
      'shatter': { dice: '3d8', type: 'thunder', level: 2 },
      'melf\'s acid arrow': { dice: '4d4', type: 'acid', level: 2 },
      'acid arrow': { dice: '4d4', type: 'acid', level: 2 },
      'fireball': { dice: '8d6', type: 'fire', level: 3 },
      'lightning bolt': { dice: '8d6', type: 'lightning', level: 3 },
      'vampiric touch': { dice: '3d6', type: 'necrotic', level: 3 },
      'spirit guardians': { dice: '3d8', type: 'radiant', level: 3 },
      'ice storm': { dice: '2d8+4d6', type: 'cold', level: 4 },
      'blight': { dice: '8d8', type: 'necrotic', level: 4 },
      'cone of cold': { dice: '8d8', type: 'cold', level: 5 },
      'flame strike': { dice: '4d6+4d6', type: 'fire', level: 5 },
    };
    
    const getCantripDice = (baseDice: string, level: number): string => {
      const match = baseDice.match(/(\d+)d(\d+)/);
      if (!match) return baseDice;
      const dieSize = parseInt(match[2]);
      let numDice = 1;
      if (level >= 17) numDice = 4;
      else if (level >= 11) numDice = 3;
      else if (level >= 5) numDice = 2;
      return `${numDice}d${dieSize}`;
    };
    
    const processCantrip = (cantripName: string) => {
      if (!cantripName) return;
      
      const cantripLower = cantripName.toLowerCase().replace(/[^a-z ]/g, '');
      const cantripData = DAMAGE_CANTRIPS[cantripLower] || DAMAGE_CANTRIPS[cantripLower.replace(/ /g, '')];
      
      if (cantripData) {
        const alreadyAdded = options.some(opt => opt.name.toLowerCase() === cantripName.toLowerCase());
        if (alreadyAdded) return;
        
        const scaledDice = cantripData.scaling ? getCantripDice(cantripData.dice, characterLevel) : cantripData.dice;
        const damageType = cantripData.type;
        
        const spellDamageMods = getSpellDamageModifiers(character as any, damageType, true);
        const totalDamageBonus = spellDamageMods.bonusDamage;
        
        const breakdown = [`${abilityName} ${spellMod >= 0 ? '+' : ''}${spellMod}`, `Prof +${profBonus}`];
        if (spellDamageMods.sources.length > 0) {
          breakdown.push(...spellDamageMods.sources);
        }
        
        options.push({
          name: cantripName,
          type: 'cantrip',
          attackBonus: spellAttackBonus,
          damageDice: scaledDice,
          damageBonus: totalDamageBonus,
          damageType: damageType,
          breakdown
        });
      }
    };
    
    cantripsRaw.forEach(cantrip => {
      const cantripName = typeof cantrip === 'string' ? cantrip : (cantrip.name || '');
      processCantrip(cantripName);
    });
    
    allPreparedStrings.forEach(spellName => {
      processCantrip(spellName);
    });
    
    const hasAvailableSlot = (spellLevel: number): boolean => {
      for (let lvl = spellLevel; lvl <= 9; lvl++) {
        const max = slotsMax[String(lvl)] || 0;
        const characterUsed = slotsUsed[String(lvl)] || 0;
        const encounterUsed = encounterSlotsUsed[String(lvl)] || 0;
        const totalUsed = characterUsed + encounterUsed;
        if (max > totalUsed) return true;
      }
      return false;
    };
    
    const getAvailableSlotForLevel = (spellLevel: number): number | null => {
      for (let lvl = spellLevel; lvl <= 9; lvl++) {
        const max = slotsMax[String(lvl)] || 0;
        const characterUsed = slotsUsed[String(lvl)] || 0;
        const encounterUsed = encounterSlotsUsed[String(lvl)] || 0;
        const totalUsed = characterUsed + encounterUsed;
        if (max > totalUsed) return lvl;
      }
      return null;
    };
    
    const getRemainingSlots = (level: number): number => {
      const max = slotsMax[String(level)] || 0;
      const characterUsed = slotsUsed[String(level)] || 0;
      const encounterUsed = encounterSlotsUsed[String(level)] || 0;
      return Math.max(0, max - characterUsed - encounterUsed);
    };
    
    const getPreparedSpells = () => {
      const prepared: Array<{ name: string; level: number; damage?: string; damageType?: string }> = [];
      
      knownSpells.forEach(spell => {
        if (!spell.name) return;
        const spellId = spell.id || spell.name.toLowerCase().replace(/\s+/g, '-');
        const isPrepared = preparedSpellIds.includes(spellId) || preparedSpellIds.includes(spell.name);
        
        if (isPrepared && spell.level && spell.level > 0 && hasAvailableSlot(spell.level)) {
          if (spell.damage || spell.damageType) {
            prepared.push({
              name: spell.name,
              level: spell.level,
              damage: spell.damage,
              damageType: spell.damageType
            });
          }
        }
      });
      
      allPreparedStrings.forEach(spellName => {
        const spellLower = spellName.toLowerCase().replace(/[^a-z ]/g, '').replace(/-/g, ' ');
        
        if (DAMAGE_CANTRIPS[spellLower] || DAMAGE_CANTRIPS[spellLower.replace(/ /g, '')]) {
          return;
        }
        
        const spellData = DAMAGE_SPELLS[spellLower] || DAMAGE_SPELLS[spellLower.replace(/ /g, '')];
        if (spellData) {
          const alreadyAdded = prepared.some(s => s.name.toLowerCase() === spellLower || s.name.toLowerCase() === spellName.toLowerCase());
          if (!alreadyAdded) {
            prepared.push({
              name: spellName,
              level: spellData.level,
              damage: spellData.dice,
              damageType: spellData.type
            });
          }
        }
      });
      
      return prepared;
    };
    
    const preparedDamageSpells = getPreparedSpells();
    
    preparedDamageSpells.forEach(spell => {
      if (!hasAvailableSlot(spell.level)) return;
      
      let damageDice = spell.damage || '1d6';
      const damageType = spell.damageType || 'magic';
      
      const spellLower = spell.name.toLowerCase().replace(/[^a-z ]/g, '');
      const knownSpellData = DAMAGE_SPELLS[spellLower];
      if (knownSpellData) {
        damageDice = knownSpellData.dice;
      }
      
      const spellDamageMods = getSpellDamageModifiers(character as any, damageType, false);
      const totalDamageBonus = spellDamageMods.bonusDamage;
      
      const remaining = getRemainingSlots(spell.level);
      const breakdown = [`${abilityName} ${spellMod >= 0 ? '+' : ''}${spellMod}`, `Prof +${profBonus}`, `Lvl ${spell.level} (${remaining} slots)`];
      if (spellDamageMods.sources.length > 0) {
        breakdown.push(...spellDamageMods.sources);
      }
      
      options.push({
        name: `${spell.name} (Lvl ${spell.level})`,
        type: 'spell',
        attackBonus: spellAttackBonus,
        damageDice: damageDice,
        damageBonus: totalDamageBonus,
        damageType: damageType,
        breakdown,
        spellLevel: spell.level
      });
    });
    
    const classResources = character.classResources as Record<string, any> | undefined;
    
    if (cls === 'rogue') {
      const sneakAttackDice = Math.ceil(characterLevel / 2);
      const mainWeapon = options.find(o => o.type === 'weapon');
      if (mainWeapon) {
        options.push({
          name: `Ambush Attack (+${sneakAttackDice}d6)`,
          type: 'ability',
          abilityType: 'sneak_attack',
          attackBonus: mainWeapon.attackBonus,
          damageDice: mainWeapon.damageDice,
          damageBonus: mainWeapon.damageBonus,
          bonusDamageDice: `${sneakAttackDice}d6`,
          damageType: mainWeapon.damageType,
          breakdown: [...mainWeapon.breakdown, `Ambush bonus +${sneakAttackDice}d6 (Rogue Sneak Attack)`]
        });
      }
    }
    
    if (cls === 'fighter') {
      const secondWindAvailable = classResources?.secondWind?.current > 0 || 
        (classResources?.secondWind === undefined && characterLevel >= 1);
      if (secondWindAvailable) {
        options.push({
          name: 'Second Wind',
          type: 'ability',
          abilityType: 'second_wind',
          attackBonus: 0,
          damageDice: '0',
          damageBonus: 0,
          damageType: 'healing',
          healingDice: '1d10',
          healingBonus: characterLevel,
          breakdown: [`Heal 1d10+${characterLevel} HP`, '1/short rest'],
          resourceCost: { type: 'secondWind', amount: 1 }
        });
      }
      
      const actionSurgeAvailable = characterLevel >= 2 && 
        (classResources?.actionSurge?.current > 0 || classResources?.actionSurge === undefined);
      if (actionSurgeAvailable) {
        const mainWeapon = options.find(o => o.type === 'weapon');
        if (mainWeapon) {
          options.push({
            name: 'Action Surge (Extra Attack)',
            type: 'ability',
            abilityType: 'action_surge',
            attackBonus: mainWeapon.attackBonus,
            damageDice: mainWeapon.damageDice,
            damageBonus: mainWeapon.damageBonus,
            damageType: mainWeapon.damageType,
            breakdown: [...mainWeapon.breakdown, 'Extra attack action'],
            resourceCost: { type: 'actionSurge', amount: 1 }
          });
        }
      }
    }
    
    if (cls === 'barbarian') {
      const rageAvailable = classResources?.rageUses?.current > 0 || 
        (classResources?.rageUses === undefined && characterLevel >= 1);
      if (rageAvailable) {
        const rageDamageBonus = characterLevel >= 16 ? 4 : characterLevel >= 9 ? 3 : 2;
        const mainWeapon = options.find(o => o.type === 'weapon');
        if (mainWeapon) {
          options.push({
            name: `Rage Attack (+${rageDamageBonus} damage)`,
            type: 'ability',
            abilityType: 'rage',
            attackBonus: mainWeapon.attackBonus,
            damageDice: mainWeapon.damageDice,
            damageBonus: mainWeapon.damageBonus + rageDamageBonus,
            damageType: mainWeapon.damageType,
            breakdown: [...mainWeapon.breakdown, `Rage +${rageDamageBonus} damage`],
            resourceCost: { type: 'rageUses', amount: 1 },
            isToggle: true
          });
        }
      }
    }
    
    if (cls === 'paladin') {
      const hasSpellSlot = Object.keys(slotsMax).some(lvl => {
        const max = slotsMax[lvl] || 0;
        const used = slotsUsed[lvl] || 0;
        const encounterUsed = encounterSlotsUsed[String(lvl)] || 0;
        return max > used + encounterUsed;
      });
      
      if (hasSpellSlot && characterLevel >= 2) {
        const mainWeapon = options.find(o => o.type === 'weapon');
        if (mainWeapon) {
          options.push({
            name: 'Divine Smite (2d8 radiant)',
            type: 'ability',
            abilityType: 'divine_smite',
            attackBonus: mainWeapon.attackBonus,
            damageDice: mainWeapon.damageDice,
            damageBonus: mainWeapon.damageBonus,
            bonusDamageDice: '2d8',
            damageType: mainWeapon.damageType,
            breakdown: [...mainWeapon.breakdown, '+2d8 radiant (1st level slot)'],
            spellLevel: 1
          });
        }
      }
    }
    
    if (cls === 'monk') {
      const kiAvailable = characterLevel >= 2 && 
        (classResources?.kiPoints?.current >= 1 || classResources?.kiPoints === undefined);
      if (kiAvailable) {
        const martialArtsDie = characterLevel >= 17 ? '1d10' : characterLevel >= 11 ? '1d8' : characterLevel >= 5 ? '1d6' : '1d4';
        options.push({
          name: 'Flurry of Blows (2 strikes)',
          type: 'ability',
          abilityType: 'flurry_of_blows',
          attackBonus: dexMod + profBonus,
          damageDice: `2x${martialArtsDie}`,
          damageBonus: dexMod * 2,
          damageType: 'bludgeoning',
          breakdown: [`DEX ${dexMod >= 0 ? '+' : ''}${dexMod}`, `Prof +${profBonus}`, '2 unarmed strikes', '1 ki point'],
          resourceCost: { type: 'kiPoints', amount: 1 }
        });
      }
    }
    
    return options;
  };

  const getMonsterAC = (cr: string): number => {
    const crNum = cr.includes('/') ? 
      (cr === '1/8' ? 0.125 : cr === '1/4' ? 0.25 : cr === '1/2' ? 0.5 : 0) : 
      parseFloat(cr) || 0;
    
    if (crNum <= 0.25) return 11;
    if (crNum <= 0.5) return 12;
    if (crNum <= 1) return 13;
    if (crNum <= 2) return 14;
    if (crNum <= 4) return 15;
    if (crNum <= 8) return 16;
    return 17;
  };

  const getMonsterHP = (cr: string): number => {
    const crNum = cr.includes('/') ? 
      (cr === '1/8' ? 0.125 : cr === '1/4' ? 0.25 : cr === '1/2' ? 0.5 : 0) : 
      parseFloat(cr) || 0;
    
    if (crNum <= 0) return 5;
    if (crNum <= 0.125) return 7;
    if (crNum <= 0.25) return 10;
    if (crNum <= 0.5) return 15;
    if (crNum <= 1) return 22;
    if (crNum <= 2) return 35;
    if (crNum <= 3) return 50;
    return 50 + Math.floor(crNum * 15);
  };

  const getCRXP = (cr: string): number => {
    const crNum = cr.includes('/') ? 
      (cr === '1/8' ? 0.125 : cr === '1/4' ? 0.25 : cr === '1/2' ? 0.5 : 0) : 
      parseFloat(cr) || 0;
    
    if (crNum <= 0) return 5;
    if (crNum <= 0.125) return 10;
    if (crNum <= 0.25) return 15;
    if (crNum <= 0.5) return 25;
    if (crNum <= 1) return 50;
    if (crNum <= 2) return 75;
    if (crNum <= 3) return 100;
    return 50 + Math.floor(crNum * 50);
  };

  const getMonsterAttackBonus = (cr: string): number => {
    const crNum = cr.includes('/') ? 
      (cr === '1/8' ? 0.125 : cr === '1/4' ? 0.25 : cr === '1/2' ? 0.5 : 0) : 
      parseFloat(cr) || 0;
    
    if (crNum <= 0.25) return 2;
    if (crNum <= 0.5) return 3;
    if (crNum <= 1) return 4;
    if (crNum <= 2) return 5;
    if (crNum <= 4) return 6;
    if (crNum <= 8) return 7;
    return 8 + Math.floor((crNum - 8) / 4);
  };

  const getMonsterDamage = (cr: string): { dice: string; avg: number } => {
    const crNum = cr.includes('/') ? 
      (cr === '1/8' ? 0.125 : cr === '1/4' ? 0.25 : cr === '1/2' ? 0.5 : 0) : 
      parseFloat(cr) || 0;
    
    if (crNum <= 0.125) return { dice: '1d4', avg: 2 };
    if (crNum <= 0.25) return { dice: '1d6', avg: 3 };
    if (crNum <= 0.5) return { dice: '1d8', avg: 4 };
    if (crNum <= 1) return { dice: '1d10', avg: 5 };
    if (crNum <= 2) return { dice: '2d6', avg: 7 };
    if (crNum <= 4) return { dice: '2d8', avg: 9 };
    if (crNum <= 8) return { dice: '2d10', avg: 11 };
    return { dice: '3d8', avg: 13 };
  };

  const getPlayerAC = (): number => {
    if (!character) return 10;
    
    const dexMod = getAbilityMod(character.dex ?? 10);
    
    const equipment = character.equipment as Record<string, any> | undefined;
    const inventory = character.inventory as Array<{ 
      name?: string; 
      type?: string; 
      armorClass?: number;
      ac?: number;
      equipped?: boolean;
      category?: string;
    }> | undefined;
    
    let baseAC = 10 + dexMod;
    let armorAC = 0;
    let shieldBonus = 0;
    
    const armorSlot = equipment?.armor || equipment?.bodyArmor;
    if (armorSlot) {
      const armorName = typeof armorSlot === 'string' ? armorSlot : armorSlot?.name;
      if (armorName && inventory) {
        const armor = inventory.find(i => 
          i.name?.toLowerCase() === armorName.toLowerCase() && 
          (i.type === 'armor' || i.category === 'armor')
        );
        if (armor) {
          armorAC = armor.armorClass || armor.ac || 0;
        }
      }
    }
    
    const shieldSlot = equipment?.shield || equipment?.offHand;
    if (shieldSlot) {
      const shieldName = typeof shieldSlot === 'string' ? shieldSlot : shieldSlot?.name;
      if (shieldName?.toLowerCase().includes('shield')) {
        shieldBonus = 2;
      }
    }
    
    if (armorAC > 0) {
      return armorAC + shieldBonus;
    }
    
    return baseAC + shieldBonus;
  };

  const rollDice = (diceStr: string): number => {
    if (diceStr === '1' || diceStr === '0') return parseInt(diceStr) || 1;
    
    const match = diceStr.match(/(\d+)d(\d+)/);
    if (!match) return parseInt(diceStr) || 1;
    
    const [, count, sides] = match;
    let total = 0;
    for (let i = 0; i < parseInt(count); i++) {
      total += Math.floor(Math.random() * parseInt(sides)) + 1;
    }
    return total;
  };

  const handleCombatAttack = () => {
    if (!selectedAttack || !combatEncounter) return;
    
    if (selectedAttack.abilityType === 'second_wind' && selectedAttack.healingDice) {
      const healRoll = rollDice(selectedAttack.healingDice);
      const totalHeal = healRoll + (selectedAttack.healingBonus || 0);
      const maxHP = calculateMaxHP(character);
      const currentHP = playerCurrentHP ?? maxHP;
      const newHP = Math.min(maxHP, currentHP + totalHeal);
      setPlayerCurrentHP(newHP);
      
      addLogEntry({
        type: 'find',
        message: `Second Wind! Healed ${totalHeal} HP (${healRoll}+${selectedAttack.healingBonus}). HP: ${newHP}/${maxHP}`
      });
      
      toast({
        title: "Second Wind!",
        description: `You heal ${totalHeal} HP (now at ${newHP}/${maxHP}).`
      });
      
      setCombatResult({
        attackRoll: 0,
        attackBonus: 0,
        totalAttack: 0,
        targetAC: 0,
        hit: true,
        critical: false,
        criticalMiss: false,
        monsterHP: combatMonsterHP,
        monsterDefeated: false,
        playerDefeated: false,
        message: `Second Wind heals you for ${totalHeal} HP!`
      });
      return;
    }
    
    const usedSpellSlot = (selectedAttack.type === 'spell' || selectedAttack.abilityType === 'divine_smite') && selectedAttack.spellLevel;
    if (usedSpellSlot) {
      const spellLevel = selectedAttack.spellLevel!;
      setEncounterSlotsUsed(prev => ({
        ...prev,
        [String(spellLevel)]: (prev[String(spellLevel)] || 0) + 1
      }));
    }
    
    
    const attackRoll = Math.floor(Math.random() * 20) + 1;
    const critical = attackRoll === 20;
    const criticalMiss = attackRoll === 1;
    const totalAttack = attackRoll + selectedAttack.attackBonus;
    const targetAC = combatEncounter.estimatedAC;
    const hit = critical || (!criticalMiss && totalAttack >= targetAC);
    
    let damageRoll = 0;
    let totalDamage = 0;
    let newMonsterHP = combatMonsterHP;
    let bonusDamageRoll = 0;
    
    if (hit) {
      if (selectedAttack.abilityType === 'flurry_of_blows') {
        const dieMatch = selectedAttack.damageDice.match(/2x(\d+d\d+)/);
        const singleDie = dieMatch ? dieMatch[1] : '1d4';
        const attack1 = rollDice(singleDie);
        const attack2 = rollDice(singleDie);
        damageRoll = attack1 + attack2;
        if (critical) {
          damageRoll += rollDice(singleDie) + rollDice(singleDie);
        }
      } else {
        damageRoll = rollDice(selectedAttack.damageDice);
        if (critical) {
          damageRoll += rollDice(selectedAttack.damageDice);
        }
      }
      
      if (selectedAttack.bonusDamageDice) {
        if (selectedAttack.abilityType === 'sneak_attack' || selectedAttack.abilityType === 'divine_smite') {
          bonusDamageRoll = rollDice(selectedAttack.bonusDamageDice);
          if (critical) bonusDamageRoll += rollDice(selectedAttack.bonusDamageDice);
        }
      }
      
      totalDamage = damageRoll + bonusDamageRoll + selectedAttack.damageBonus;
      newMonsterHP = Math.max(0, combatMonsterHP - totalDamage);
      setCombatMonsterHP(newMonsterHP);
    }
    
    const monsterDefeated = newMonsterHP <= 0;
    
    let message = '';
    let bonusDetails = '';
    
    if (selectedAttack.abilityType === 'sneak_attack' && bonusDamageRoll > 0) {
      bonusDetails = ` (+${bonusDamageRoll} ambush)`;
    } else if (selectedAttack.abilityType === 'divine_smite' && bonusDamageRoll > 0) {
      bonusDetails = ` (+${bonusDamageRoll} radiant)`;
    } else if (selectedAttack.abilityType === 'flurry_of_blows') {
      bonusDetails = ' (2 strikes)';
    } else if (selectedAttack.abilityType === 'rage') {
      bonusDetails = ' (raging)';
    }
    
    if (criticalMiss) {
      message = 'Critical Miss! Your attack goes wide.';
    } else if (critical) {
      message = `CRITICAL HIT! You deal ${totalDamage} ${selectedAttack.damageType} damage${bonusDetails}!`;
    } else if (hit) {
      message = `Hit! You deal ${totalDamage} ${selectedAttack.damageType} damage${bonusDetails}.`;
    } else {
      message = `Miss! Your attack doesn't connect (needed ${targetAC}).`;
    }
    
    
    let monsterAttack: CombatResult['monsterAttack'] = undefined;
    let playerDefeated = false;
    let newPlayerHP = playerCurrentHP ?? calculateMaxHP(character);
    
    if (!monsterDefeated) {
      const monsterAttackRoll = Math.floor(Math.random() * 20) + 1;
      const monsterAttackBonus = getMonsterAttackBonus(combatEncounter.cr);
      const monsterCritical = monsterAttackRoll === 20;
      const monsterCritMiss = monsterAttackRoll === 1;
      const monsterTotalAttack = monsterAttackRoll + monsterAttackBonus;
      const playerAC = getPlayerAC();
      const monsterHit = monsterCritical || (!monsterCritMiss && monsterTotalAttack >= playerAC);
      
      let monsterDamage = 0;
      let monsterMessage = '';
      
      if (monsterHit) {
        const damageInfo = getMonsterDamage(combatEncounter.cr);
        monsterDamage = rollDice(damageInfo.dice);
        if (monsterCritical) {
          monsterDamage += rollDice(damageInfo.dice);
        }
        newPlayerHP = Math.max(0, newPlayerHP - monsterDamage);
        setPlayerCurrentHP(newPlayerHP);
        
        if (monsterCritical) {
          monsterMessage = `CRITICAL HIT! ${combatEncounter.monsterName} deals ${monsterDamage} damage!`;
        } else {
          monsterMessage = `${combatEncounter.monsterName} hits you for ${monsterDamage} damage!`;
        }
      } else if (monsterCritMiss) {
        monsterMessage = `${combatEncounter.monsterName}'s attack goes wide!`;
      } else {
        monsterMessage = `${combatEncounter.monsterName} misses! (needed ${playerAC})`;
      }
      
      monsterAttack = {
        roll: monsterAttackRoll,
        bonus: monsterAttackBonus,
        total: monsterTotalAttack,
        playerAC,
        hit: monsterHit,
        critical: monsterCritical,
        damage: monsterHit ? monsterDamage : undefined,
        message: monsterMessage
      };
      
      playerDefeated = newPlayerHP <= 0;
      
      addLogEntry({
        type: 'encounter',
        roll: monsterAttackRoll,
        modifier: monsterAttackBonus,
        total: monsterTotalAttack,
        dc: playerAC,
        success: monsterHit,
        message: monsterMessage
      });
    }
    
    if (monsterDefeated) {
      message += ' The creature is defeated!';
      const xp = getCRXP(combatEncounter.cr);
      setCombatXPReward(xp);
    }
    
    if (playerDefeated) {
      message += ' You have been defeated!';
      toast({
        title: "Defeated!",
        description: "You have fallen in combat. No XP earned.",
        variant: "destructive"
      });
    }
    
    setCombatResult({
      attackRoll,
      attackBonus: selectedAttack.attackBonus,
      totalAttack,
      targetAC,
      hit,
      critical,
      criticalMiss,
      damageRoll: hit ? damageRoll : undefined,
      damageBonus: hit ? selectedAttack.damageBonus : undefined,
      totalDamage: hit ? totalDamage : undefined,
      monsterHP: newMonsterHP,
      monsterDefeated,
      playerDefeated,
      monsterAttack,
      message
    });
    
    addLogEntry({
      type: 'encounter',
      roll: attackRoll,
      modifier: selectedAttack.attackBonus,
      total: totalAttack,
      dc: targetAC,
      success: hit,
      message: `${selectedAttack.name}: ${message}`
    });
    
    if (usedSpellSlot) {
      setSelectedAttack(null);
    }
  };

  const handleFlee = () => {
    const fleeRoll = Math.floor(Math.random() * 20) + 1;
    const stats = (character as any)?.stats || (character as any)?.abilityScores || character || {};
    const dexMod = character?.dexterityMod ?? getAbilityMod(character?.dex ?? stats.dexterity ?? stats.dex ?? 10);
    const total = fleeRoll + dexMod;
    const success = total >= 12;
    
    if (success) {
      toast({
        title: "Escaped!",
        description: `You fled successfully (DEX check: ${fleeRoll}+${dexMod}=${total} vs DC 12).`
      });
      closeCombatDialog();
    } else {
      toast({
        title: "Failed to Escape",
        description: `You couldn't get away (DEX check: ${fleeRoll}+${dexMod}=${total} vs DC 12). The creature attacks!`,
        variant: "destructive"
      });
    }
    
    addLogEntry({
      type: 'encounter',
      roll: fleeRoll,
      modifier: dexMod,
      total,
      dc: 12,
      success,
      message: success ? 'Successfully fled from combat!' : 'Failed to flee - creature blocks escape!'
    });
  };

  const closeCombatDialog = async () => {
    setCombatEncounter(null);
    setCombatResult(null);
    setCombatMonsterHP(0);
    setSelectedAttack(null);
    setCombatXPReward(0);
    setXpApplied(false);
    setShowProfessionXPDialog(false);
    setEncounterSlotsUsed({});
    
    if (character && characterId) {
      try {
        const maxHp = calculateMaxHP(character);
        const resetSpellSlots: Record<string, { used: number; max: number }> = {};
        if (character.spellSlots) {
          for (const [level, slot] of Object.entries(character.spellSlots as Record<string, { used: number; max: number }>)) {
            resetSpellSlots[level] = { used: 0, max: slot.max };
          }
        }
        
        await fetch(`/api/characters/${characterId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            currentHp: maxHp,
            spellSlots: resetSpellSlots
          })
        });
        
        queryClient.invalidateQueries({ queryKey: [`/api/characters/${characterId}`] });
        
        addLogEntry({
          type: 'find',
          message: `After the encounter, you rest and recover. HP restored to ${maxHp}. All spell slots recovered.`
        });
      } catch (err) {
        console.error("Failed to heal after encounter:", err);
      }
    }
  };

  const startCombat = (encounter: CombatEncounter) => {
    const ac = getMonsterAC(encounter.cr);
    const hp = getMonsterHP(encounter.cr);
    setCombatEncounter({
      ...encounter,
      estimatedAC: ac,
      estimatedHP: hp
    });
    setCombatMonsterHP(hp);
    setCombatResult(null);
    setSelectedAttack(null);
    setCombatXPReward(0);
    setXpApplied(false);
  };

  const isHexSearched = (q: number, r: number): boolean => {
    return searchedHexes.has(`${q},${r}`);
  };

  const handleSearch = () => {
    if (isSearching || regionMaterials.length === 0) return;
    
    const hexKey = `${playerPosition.q},${playerPosition.r}`;
    if (searchedHexes.has(hexKey)) {
      toast({
        title: "Already Searched",
        description: "You've already thoroughly searched this area.",
        variant: "destructive"
      });
      return;
    }
    
    setSearchedHexes(prev => new Set(Array.from(prev).concat(hexKey)));
    setIsSearching(true);
    setSearchResult(null);
    setFoundMaterial(null);
    setGatherQuantityRoll(null);
    
    setTimeout(() => {
      const roll = Math.floor(Math.random() * 20) + 1;
      const { modifier, skill } = getSearchModifier();
      const total = roll + modifier;
      
      if (roll === 1) {
        const encounter: CombatEncounter = {
          monsterName: "Hostile Creature",
          cr: "1",
          count: 1,
          description: "Your search disturbed something dangerous!",
          estimatedAC: 13,
          estimatedHP: 22
        };
        startCombat(encounter);
        addLogEntry({
          type: 'encounter',
          roll,
          modifier,
          total,
          message: `Nat 1! ${skill} check failed - encountered hostile creature!`,
        });
        setSearchResult({ roll, modifier, total, encounter, message: "Critical Fail! You disturbed something dangerous!" });
        setIsSearching(false);
        setShowSearchDialog(true);
        return;
      }
      
      let foundMat: CraftingMaterialData | null = null;
      
      if (total >= 20) {
        const epicMats = regionMaterials.filter(m => m.rarity === 'epic');
        const rareMats = regionMaterials.filter(m => m.rarity === 'rare');
        foundMat = epicMats.length > 0 ? epicMats[Math.floor(Math.random() * epicMats.length)] : 
                   rareMats.length > 0 ? rareMats[Math.floor(Math.random() * rareMats.length)] : null;
      } else if (total >= 16) {
        const rareMats = regionMaterials.filter(m => m.rarity === 'rare');
        const uncommonMats = regionMaterials.filter(m => m.rarity === 'uncommon');
        foundMat = rareMats.length > 0 ? rareMats[Math.floor(Math.random() * rareMats.length)] :
                   uncommonMats.length > 0 ? uncommonMats[Math.floor(Math.random() * uncommonMats.length)] : null;
      } else if (total >= 12) {
        const uncommonMats = regionMaterials.filter(m => m.rarity === 'uncommon');
        const commonMats = regionMaterials.filter(m => m.rarity === 'common');
        foundMat = uncommonMats.length > 0 ? uncommonMats[Math.floor(Math.random() * uncommonMats.length)] :
                   commonMats.length > 0 ? commonMats[Math.floor(Math.random() * commonMats.length)] : null;
      } else if (total >= 8) {
        const commonMats = regionMaterials.filter(m => m.rarity === 'common');
        foundMat = commonMats.length > 0 ? commonMats[Math.floor(Math.random() * commonMats.length)] : null;
      }
      
      if (roll === 20 && !foundMat) {
        const allMats = [...regionMaterials].sort((a, b) => {
          const rarityOrder = { epic: 0, rare: 1, uncommon: 2, common: 3 };
          return (rarityOrder[a.rarity as keyof typeof rarityOrder] || 3) - (rarityOrder[b.rarity as keyof typeof rarityOrder] || 3);
        });
        foundMat = allMats[0] || null;
      }
      
      let message = '';
      if (foundMat) {
        message = roll === 20 ? `Natural 20! You found ${foundMat.name}!` : `Success! You found ${foundMat.name}!`;
        addLogEntry({
          type: 'find',
          roll,
          modifier,
          total,
          message: `${skill} (${roll}+${modifier}=${total}): Found ${foundMat.name}!`,
          rarity: foundMat.rarity
        });
        setFoundMaterial(foundMat);
      } else {
        message = `You searched but found nothing useful.`;
        addLogEntry({
          type: 'search',
          roll,
          modifier,
          total,
          success: false,
          message: `${skill} (${roll}+${modifier}=${total}): Nothing found.`
        });
      }
      
      setSearchResult({ roll, modifier, total, foundMaterial: foundMat || undefined, message });
      setIsSearching(false);
      setShowSearchDialog(true);
    }, 800);
  };

  const handleGatherQuantityRoll = async () => {
    if (!foundMaterial) return;
    
    const roll = Math.floor(Math.random() * 20) + 1;
    const dc = getRarityDC(foundMaterial.rarity);
    const { modifier: gatherMod, skill: gatherSkill, breakdown } = getGatherModifier();
    const total = roll + gatherMod;
    
    let quantity = 0;
    let message = '';
    
    if (roll === 20) {
      quantity = 4;
      message = "Natural 20! Double the harvest!";
    } else if (roll === 1) {
      quantity = 1;
      message = "Natural 1! You only managed to salvage 1.";
    } else if (total >= dc) {
      const margin = total - dc;
      quantity = Math.min(3, 2 + Math.floor(margin / 5));
      message = `Success! Gathered ${quantity} materials.`;
    } else {
      quantity = 1;
      message = "Failed the DC but still got 1.";
    }
    
    setGatherQuantityRoll({ roll, dc, quantity, message, modifier: gatherMod, total, skill: gatherSkill, breakdown });
    
    addLogEntry({
      type: 'gather',
      roll,
      modifier: gatherMod,
      total,
      dc,
      success: total >= dc,
      message: `${gatherSkill} (${roll}+${gatherMod}=${total} vs DC ${dc}): ${quantity}x ${foundMaterial.name}`,
      rarity: foundMaterial.rarity
    });
    
    try {
      const res = await fetch(`/api/trade/characters/${characterId}/add-material`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ 
          materialId: foundMaterial.slug, 
          quantity: quantity 
        })
      });
      const data = await res.json();
      
      await queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/materials`] });
      await queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/quests`] });
      
      toast({
        title: `+${quantity} ${foundMaterial.name}`,
        description: data.questUpdated ? `Added to inventory! Quest progress updated.` : `Added to your inventory!`
      });
    } catch (e) {
      console.error("Failed to add material:", e);
    }
  };

  const closeSearchDialog = () => {
    setShowSearchDialog(false);
    setSearchResult(null);
    setFoundMaterial(null);
    setGatherQuantityRoll(null);
  };

  const spawnMaterialNode = (q: number, r: number): MaterialNode | null => {
    if (regionMaterials.length === 0) return null;
    if (Math.random() > 0.25) return null;
    
    const totalWeight = regionMaterials.reduce((sum, m) => sum + m.dropWeight, 0);
    let roll = Math.random() * totalWeight;
    let selectedMaterial: CraftingMaterialData | null = null;
    
    for (const material of regionMaterials) {
      roll -= material.dropWeight;
      if (roll <= 0) {
        selectedMaterial = material;
        break;
      }
    }
    
    if (!selectedMaterial) selectedMaterial = regionMaterials[0];
    
    const node: MaterialNode = {
      id: `temp-${q}-${r}-${Date.now()}`,
      hex_q: q,
      hex_r: r,
      material_id: selectedMaterial.slug,
      material_name: selectedMaterial.name,
      rarity: selectedMaterial.rarity,
      quantity_remaining: selectedMaterial.rarity === 'common' ? 3 : selectedMaterial.rarity === 'uncommon' ? 2 : 1,
      dc_base: selectedMaterial.gatherDC,
      current_dc: selectedMaterial.gatherDC,
      attempts: 0,
      is_destroyed: false,
      depleted: false
    };
    
    return node;
  };

  const moveMutation = useMutation({
    mutationFn: async ({ targetQ, targetR }: { targetQ: number; targetR: number }) => {
      const res = await fetch(`/api/trade/characters/${characterId}/explore-move`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ targetQ, targetR, regionSlug })
      });
      return res.json();
    },
    onSuccess: (data) => {
      if (data.success) {
        const newPos = { q: data.currentHex.q, r: data.currentHex.r };
        setPlayerPosition(newPos);
        
        const newRevealed = new Set(revealedHexes);
        const visibleFromNew = calculateVisibleHexes(newPos);
        visibleFromNew.forEach(hex => newRevealed.add(hex));
        setRevealedHexes(newRevealed);
        
        addLogEntry({
          type: 'move',
          message: `Moved to hex (${newPos.q}, ${newPos.r})`
        });
        
        if (data.newlyExplored) {
          toast({
            title: "New Area Discovered!",
            description: `You explored deeper into ${region?.name || 'the region'}.`
          });
        }
        
        if (data.encounter) {
          startCombat({
            ...data.encounter,
            count: data.encounter.count || 1,
            description: data.encounter.description || 'A creature attacks!'
          });
        }
        
        queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/explore-hexes`] });
        
        // Refresh quest data if progress was updated
        if (data.questProgressUpdated) {
          queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/quests`] });
        }
      }
      setIsMoving(false);
    },
    onError: () => {
      setIsMoving(false);
      toast({
        title: "Movement Failed",
        description: "Could not move to that location.",
        variant: "destructive"
      });
    }
  });

  const gatherMutation = useMutation({
    mutationFn: async ({ nodeId }: { nodeId: string }) => {
      const res = await fetch(`/api/trade/characters/${characterId}/gather-roll`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ nodeId })
      });
      return res.json();
    },
    onSuccess: (data) => {
      setGatherResult(data);
      setIsGathering(false);
      
      if (gatheringNode) {
        setMaterialNodes(prev => prev.map(n => {
          if (n.id === gatheringNode.id) {
            return {
              ...n,
              current_dc: data.newDc || n.current_dc + 2,
              attempts: (n.attempts || 0) + 1,
              quantity_remaining: Math.max(0, n.quantity_remaining - (data.quantity || 0)),
              depleted: data.nodeDepleted || false,
              is_destroyed: data.nodeDestroyed || false
            };
          }
          return n;
        }));
      }
      
      queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/materials`] });
      
      // Also refresh quests in case gathering updated quest progress
      if (data.success) {
        queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/quests`] });
      }
      
      if (data.nodeDepleted || data.nodeDestroyed) {
        setTimeout(() => {
          setGatheringNode(null);
          setGatherResult(null);
        }, 3000);
      }
    },
    onError: () => {
      setIsGathering(false);
      toast({
        title: "Gathering Failed",
        description: "Something went wrong while gathering.",
        variant: "destructive"
      });
    }
  });

  const completeQuestMutation = useMutation({
    mutationFn: async ({ questId, xpDestination }: { questId: string; xpDestination: string }) => {
      const res = await fetch(`/api/trade/characters/${characterId}/quests/${questId}/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ xpDestination })
      });
      return res.json();
    },
    onSuccess: (data) => {
      setIsCompletingQuest(false);
      setShowQuestCompleteDialog(false);
      setCompletingQuest(null);
      
      if (data.success) {
        toast({
          title: "Quest Completed!",
          description: data.message || "You have successfully completed the quest."
        });
        
        // Refresh quests and character data
        queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/quests`] });
        queryClient.invalidateQueries({ queryKey: [`/api/characters/${characterId}`] });
        queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/professions`] });
      } else {
        toast({
          title: "Completion Failed",
          description: data.error || "Could not complete the quest.",
          variant: "destructive"
        });
      }
    },
    onError: () => {
      setIsCompletingQuest(false);
      toast({
        title: "Quest Completion Failed",
        description: "Something went wrong.",
        variant: "destructive"
      });
    }
  });

  const handleCompleteQuest = (quest: any) => {
    setCompletingQuest(quest);
    setSelectedXpDestination('adventure');
    setShowQuestCompleteDialog(true);
  };

  const confirmCompleteQuest = () => {
    if (!completingQuest) return;
    setIsCompletingQuest(true);
    completeQuestMutation.mutate({
      questId: completingQuest.id,
      xpDestination: selectedXpDestination
    });
  };

  const handleHexClick = (q: number, r: number) => {
    if (isMoving || isDragging) return;
    
    const dist = hexDistance(playerPosition, { q, r });
    const isObstacle = obstacleHexes.has(`${q},${r}`);
    const revealed = isRevealed(q, r);
    
    if (dist === 0) {
      const node = getNodeAt(q, r);
      if (node) {
        setGatheringNode(node);
        setGatherResult(null);
      }
      return;
    }
    
    if (!revealed) {
      toast({
        title: "Unknown Territory",
        description: "You can't see that area yet. Explore closer first.",
        variant: "destructive"
      });
      return;
    }
    
    if (isObstacle) {
      const obstacleType = obstacleHexes.get(`${q},${r}`);
      const obstacleNames: Record<string, string> = {
        rock: "Large boulders block your path",
        water: "Deep water blocks your path",
        bush: "Dense thorny brambles block your path"
      };
      toast({
        title: "Impassable Terrain",
        description: obstacleNames[obstacleType || 'rock'] || "You cannot move there.",
        variant: "destructive"
      });
      return;
    }
    
    if (isInsideHexMap(q, r)) {
      setIsMoving(true);
      moveMutation.mutate({ targetQ: q, targetR: r });
    }
  };

  const handleGatherRoll = () => {
    if (!gatheringNode || !gatheringNode.id || isGathering) return;
    
    if (gatheringNode.id.startsWith('temp-')) {
      setIsGathering(true);
      const roll = Math.floor(Math.random() * 20) + 1;
      const wisModifier = character?.wisdomMod || 0;
      const total = roll + wisModifier;
      const dc = gatheringNode.current_dc;
      const success = total >= dc;
      const criticalSuccess = roll === 20;
      const criticalFail = roll === 1;
      
      let quantity = 0;
      let message = "";
      let nodeDepleted = false;
      let nodeDestroyed = false;
      
      if (criticalFail) {
        nodeDestroyed = true;
        message = "Critical Failure! The resource node crumbles apart!";
      } else if (criticalSuccess) {
        quantity = 2;
        message = "Critical Success! You gathered bonus materials!";
      } else if (success) {
        quantity = 1;
        message = "Success! You gathered materials.";
      } else {
        message = "Failed to gather. The DC increases...";
      }
      
      const newQuantity = gatheringNode.quantity_remaining - quantity;
      if (newQuantity <= 0 && !nodeDestroyed) {
        nodeDepleted = true;
        message += " The node is depleted.";
      }
      
      const processGather = async () => {
        if (success && quantity > 0) {
          try {
            await fetch(`/api/trade/characters/${characterId}/add-material`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify({ 
                materialId: gatheringNode.material_id, 
                quantity: quantity 
              })
            });
            await queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/materials`] });
            await queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/quests`] });
          } catch (e) {
            console.error("Failed to add material:", e);
          }
        }
        
        setGatherResult({
          success,
          roll: total,
          dc,
          quantity,
          message,
          nodeDepleted,
          nodeDestroyed,
          criticalFail,
          criticalSuccess
        });
        
        if (nodeDepleted || nodeDestroyed) {
          setMaterialNodes(prev => prev.filter(n => n.id !== gatheringNode.id));
        } else {
          setMaterialNodes(prev => prev.map(n => {
            if (n.id === gatheringNode.id) {
              return {
                ...n,
                current_dc: n.current_dc + 2,
                attempts: (n.attempts || 0) + 1,
                quantity_remaining: Math.max(0, newQuantity)
              };
            }
            return n;
          }));
        }
        
        setIsGathering(false);
        
        if (nodeDepleted || nodeDestroyed) {
          setTimeout(() => {
            setGatheringNode(null);
            setGatherResult(null);
          }, 3000);
        }
      };
      
      processGather();
      return;
    }
    
    setIsGathering(true);
    gatherMutation.mutate({ nodeId: gatheringNode.id });
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const tileSet = regionSlug ? BIOME_TILE_SETS[regionSlug] : null;
    const fogColor = tileSet?.fogColor || biomeTexture.fog;

    ctx.fillStyle = '#0a0a0f';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    const drawHexPath = (x: number, y: number) => {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const angle = 2 * Math.PI / 6 * (i + 0.5);
        const px = x + hexSize * Math.cos(angle);
        const py = y + hexSize * Math.sin(angle);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };

    for (const { q, r } of HEX_MAP_COORDS) {
        const { x, y } = hexToPixel(q, r);
        
        if (x < -hexSize * 2 || x > CANVAS_WIDTH + hexSize * 2 ||
            y < -hexSize * 2 || y > CANVAS_HEIGHT + hexSize * 2) {
          continue;
        }

        const revealed = isRevealed(q, r);
        const isObstacle = obstacleHexes.has(`${q},${r}`);
        const obstacleType = obstacleHexes.get(`${q},${r}`);
        
        drawHexPath(x, y);
        
        if (revealed && tilesLoaded && regionSlug) {
          ctx.save();
          ctx.clip();
          
          let tileSrc: string;
          if (q === 0 && r === 0) {
            tileSrc = CAMP_TILE;
          } else if (isObstacle && obstacleType !== undefined) {
            const obstacleIndex = parseInt(obstacleType, 10) || 0;
            tileSrc = getObstacleForHex(regionSlug, obstacleIndex, q, r);
          } else {
            tileSrc = getTileForHex(regionSlug, q, r);
          }
          
          const tileImg = tileImages.get(tileSrc);
          if (tileImg) {
            const imgSize = hexSize * 2.2;
            const rotationIndex = Math.abs((q * 7 + r * 13 + q * r) % 6);
            const rotation = (rotationIndex * 60) * Math.PI / 180;
            
            ctx.translate(x, y);
            ctx.rotate(rotation);
            ctx.drawImage(tileImg, -imgSize/2, -imgSize/2, imgSize, imgSize);
            ctx.rotate(-rotation);
            ctx.translate(-x, -y);
          } else {
            ctx.fillStyle = getTerrainColor(q, r, revealed);
            ctx.fillRect(x - hexSize, y - hexSize, hexSize * 2, hexSize * 2);
          }
          ctx.restore();
          
          drawHexPath(x, y);
        } else if (revealed) {
          ctx.fillStyle = getTerrainColor(q, r, revealed);
          ctx.fill();
        } else {
          ctx.fillStyle = fogColor;
          ctx.fill();
          ctx.strokeStyle = '#1a1a20';
          ctx.lineWidth = 1;
          ctx.stroke();
          continue;
        }

        if (q === 0 && r === 0) {
          ctx.save();
          ctx.fillStyle = '#ffd700';
          ctx.font = `bold ${Math.floor(hexSize * 0.6)}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.shadowColor = 'rgba(0,0,0,0.8)';
          ctx.shadowBlur = 4;
          ctx.fillText('⛺', x, y);
          ctx.restore();
        }


        const node = getNodeAt(q, r);
        if (node && !(q === playerPosition.q && r === playerPosition.r) && !isObstacle) {
          ctx.save();
          const rarityColor = RARITY_COLORS[node.rarity || 'common'];
          ctx.fillStyle = rarityColor;
          ctx.shadowColor = rarityColor;
          ctx.shadowBlur = 8;
          ctx.font = `bold ${Math.floor(hexSize * 0.45)}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('💎', x, y);
          ctx.restore();
        }

        const dist = hexDistance(playerPosition, { q, r });
        if (dist === 1 && !isObstacle) {
          drawHexPath(x, y);
          ctx.fillStyle = 'rgba(100, 255, 100, 0.15)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(100, 255, 100, 0.4)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        if (hoverHex && hoverHex.q === q && hoverHex.r === r) {
          drawHexPath(x, y);
          ctx.fillStyle = isObstacle ? 'rgba(255, 100, 100, 0.3)' : 'rgba(255, 215, 0, 0.3)';
          ctx.fill();
        }

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    const { x: px, y: py } = hexToPixel(playerPosition.q, playerPosition.r);
    const tokenSize = hexSize * 0.65;
    
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, tokenSize, 0, 2 * Math.PI);
    
    if (playerImage) {
      ctx.save();
      ctx.clip();
      ctx.drawImage(playerImage, px - tokenSize, py - tokenSize, tokenSize * 2, tokenSize * 2);
      ctx.restore();
    } else {
      const playerGrad = ctx.createRadialGradient(px - 5, py - 5, 0, px, py, tokenSize);
      playerGrad.addColorStop(0, '#4a90d9');
      playerGrad.addColorStop(1, '#1a3050');
      ctx.fillStyle = playerGrad;
      ctx.fill();
    }
    
    ctx.strokeStyle = '#ffd700';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();

  }, [hexToPixel, playerPosition, revealedHexes, materialNodes, hoverHex, playerImage, camera, hexSize, biomeTexture, tilesLoaded, tileImages, obstacleHexes, regionSlug]);

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (isDragging) {
      const dx = e.clientX - dragStart.x;
      const dy = e.clientY - dragStart.y;
      setCamera(prev => ({ x: prev.x + dx, y: prev.y + dy }));
      setDragStart({ x: e.clientX, y: e.clientY });
      return;
    }
    
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const scaleX = CANVAS_WIDTH / rect.width;
    const scaleY = CANVAS_HEIGHT / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;
    const hex = pixelToHex(x, y);
    if (isInsideHexMap(hex.q, hex.r)) {
      setHoverHex(hex);
    } else {
      setHoverHex(null);
    }
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button === 1 || e.button === 2) {
      setIsDragging(true);
      setDragStart({ x: e.clientX, y: e.clientY });
    }
  };

  const handleCanvasMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (isDragging) {
      setIsDragging(false);
      return;
    }
    
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const scaleX = CANVAS_WIDTH / rect.width;
    const scaleY = CANVAS_HEIGHT / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;
    const hex = pixelToHex(x, y);
    if (isInsideHexMap(hex.q, hex.r)) {
      handleHexClick(hex.q, hex.r);
    }
  };

  const handleZoom = (delta: number) => {
    setZoom(prev => Math.max(0.5, Math.min(2, prev + delta)));
  };

  const centerOnPlayer = () => {
    const playerPixel = {
      x: hexSize * (Math.sqrt(3) * playerPosition.q + Math.sqrt(3)/2 * playerPosition.r),
      y: hexSize * (3/2 * playerPosition.r)
    };
    setCamera({
      x: CANVAS_WIDTH / 2 - playerPixel.x,
      y: CANVAS_HEIGHT / 2 - playerPixel.y
    });
  };

  if (characterLoading || hexLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-amber-950 to-stone-900 flex items-center justify-center">
        <Loader2 className="w-12 h-12 text-amber-400 animate-spin" />
      </div>
    );
  }

  if (!character) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-amber-950 to-stone-900 flex items-center justify-center">
        <Card className="bg-stone-800/90 border-amber-600/40">
          <CardContent className="p-6 text-center">
            <p className="text-amber-200">Character not found</p>
            <Button onClick={() => setLocation('/')} className="mt-4">Go Home</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!region) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-amber-950 to-stone-900 flex items-center justify-center">
        <Card className="bg-stone-800/90 border-amber-600/40">
          <CardContent className="p-6 text-center">
            <p className="text-amber-200">Region not found: {regionSlug}</p>
            <Button onClick={() => setLocation(`/trade/${characterId}`)} className="mt-4">Back to Trade Skills</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const currentNode = getNodeAt(playerPosition.q, playerPosition.r);
  const exploredCount = revealedHexes.size;
  const totalHexes = getHexCount();

  return (
    <div className="min-h-screen bg-gradient-to-b from-amber-950 via-stone-900 to-stone-950">
      <div className="border-b border-amber-600/30 bg-stone-900/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="container mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button 
              variant="ghost" 
              size="sm"
              onClick={() => setLocation(`/trade/${characterId}`)}
              className="text-amber-200 hover:text-amber-100"
              data-testid="button-back"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Camp
            </Button>
            <div className="h-6 w-px bg-amber-600/30" />
            <div className="flex items-center gap-2">
              {character.portraitUrl && (
                <img 
                  src={character.portraitUrl} 
                  alt={character.name}
                  className="w-8 h-8 rounded-full border-2 border-amber-500"
                />
              )}
              <span className="font-medieval text-amber-100">{character.name}</span>
            </div>
          </div>
          
          <div className="flex items-center gap-4 text-sm">
            <Badge 
              variant="outline" 
              className="border-amber-600/50 text-amber-200"
              style={{ borderColor: region.color, color: region.color }}
            >
              <MapPin className="w-3 h-3 mr-1" />
              {region.name}
            </Badge>
            <Badge variant="outline" className="border-amber-600/50 text-amber-200">
              <Heart className="w-3 h-3 mr-1 text-red-400" />
              {character.currentHp || character.maxHp}/{character.maxHp} HP
            </Badge>
            <Badge variant="outline" className="border-amber-600/50 text-amber-200">
              Explored: {exploredCount}/{totalHexes}
            </Badge>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          <div className="lg:col-span-3">
            <Card className="bg-stone-800/90 border-amber-600/40 overflow-hidden">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="font-medieval text-amber-100 flex items-center gap-2">
                      <Tent className="w-5 h-5" />
                      {region.name} - Exploration
                    </CardTitle>
                    <CardDescription className="text-amber-200/70">
                      {region.description}
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleZoom(-0.2)}
                      className="border-amber-600/50 text-amber-200"
                      data-testid="button-zoom-out"
                    >
                      <ZoomOut className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={centerOnPlayer}
                      className="border-amber-600/50 text-amber-200"
                      data-testid="button-center"
                    >
                      <Move className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleZoom(0.2)}
                      className="border-amber-600/50 text-amber-200"
                      data-testid="button-zoom-in"
                    >
                      <ZoomIn className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-4">
                <div 
                  ref={containerRef}
                  className="relative rounded-lg overflow-hidden border border-amber-600/30"
                  style={{ aspectRatio: `${CANVAS_WIDTH}/${CANVAS_HEIGHT}` }}
                >
                  <canvas
                    ref={canvasRef}
                    width={CANVAS_WIDTH}
                    height={CANVAS_HEIGHT}
                    className="w-full h-full cursor-pointer"
                    onMouseMove={handleCanvasMouseMove}
                    onMouseDown={handleCanvasMouseDown}
                    onMouseUp={handleCanvasMouseUp}
                    onContextMenu={(e) => e.preventDefault()}
                    data-testid="canvas-hex-grid"
                  />
                  
                  {isMoving && (
                    <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                      <div className="bg-stone-800/90 rounded-lg p-4 flex items-center gap-3">
                        <Loader2 className="w-5 h-5 text-amber-400 animate-spin" />
                        <span className="text-amber-100">Moving...</span>
                      </div>
                    </div>
                  )}
                </div>
                
                <div className="mt-4 flex items-center justify-between text-sm text-amber-200/70">
                  <p>Click any revealed hex to move. Right-click drag to pan the map.</p>
                  <p>Vision: {getVisionRange()} hexes | Zoom: {Math.round(zoom * 100)}%</p>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="space-y-4">
            <Card className="bg-stone-800/90 border-amber-600/40">
              <CardHeader className="pb-2">
                <CardTitle className="font-medieval text-amber-100 text-lg">
                  Found Materials
                </CardTitle>
                <CardDescription className="text-amber-200/70 text-xs">
                  {character?.inventory?.some((item: any) => item.name === 'Berry Compass') 
                    ? `All materials in ${region.name}` 
                    : 'Materials you have discovered'}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-1 max-h-32 overflow-y-auto">
                  {character?.inventory?.some((item: any) => item.name === 'Berry Compass') ? (
                    regionMaterials.slice(0, 8).map((mat) => (
                      <div key={mat.slug} className="flex items-center justify-between text-xs">
                        <span className="text-amber-200">{mat.name}</span>
                        <Badge 
                          variant="outline" 
                          className="text-xs px-1"
                          style={{ borderColor: RARITY_COLORS[mat.rarity], color: RARITY_COLORS[mat.rarity] }}
                        >
                          {mat.rarity}
                        </Badge>
                      </div>
                    ))
                  ) : (() => {
                    const regionMaterialSlugs = new Set(regionMaterials.map(m => m.slug));
                    const foundInRegion = materials?.filter((mat: any) => regionMaterialSlugs.has(mat.material_id)) || [];
                    return foundInRegion.length > 0 ? (
                      foundInRegion.map((mat: any, idx: number) => {
                        const matDetails = regionMaterials.find(m => m.slug === mat.material_id);
                        return (
                          <div key={idx} className="flex items-center justify-between text-xs">
                            <span className="text-amber-200">{matDetails?.name || mat.material_id?.replace(/-/g, ' ')}</span>
                            <Badge 
                              variant="outline" 
                              className="text-xs px-1"
                              style={{ borderColor: RARITY_COLORS[matDetails?.rarity || 'common'], color: RARITY_COLORS[matDetails?.rarity || 'common'] }}
                            >
                              {matDetails?.rarity || 'common'}
                            </Badge>
                          </div>
                        );
                      })
                    ) : (
                      <p className="text-amber-200/50 text-xs italic">Search tiles to discover materials</p>
                    );
                  })()}
                </div>
              </CardContent>
            </Card>

            <Card className={`${isHexSearched(playerPosition.q, playerPosition.r) ? 'bg-stone-700/40 border-stone-500/40' : 'bg-blue-900/40 border-blue-500/40'}`}>
              <CardHeader className="pb-2">
                <CardTitle className={`font-medieval text-lg flex items-center gap-2 ${isHexSearched(playerPosition.q, playerPosition.r) ? 'text-stone-400' : 'text-blue-100'}`}>
                  <Search className="w-5 h-5" />
                  Search Area
                </CardTitle>
                <CardDescription className={`text-xs ${isHexSearched(playerPosition.q, playerPosition.r) ? 'text-stone-400/70' : 'text-blue-200/70'}`}>
                  {isHexSearched(playerPosition.q, playerPosition.r) 
                    ? 'Already searched this tile'
                    : `Uses ${getSearchModifier().skill} (+${getSearchModifier().modifier})`
                  }
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button 
                  onClick={handleSearch}
                  disabled={isSearching || isHexSearched(playerPosition.q, playerPosition.r)}
                  className={`w-full ${isHexSearched(playerPosition.q, playerPosition.r) ? 'bg-stone-600 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-500'}`}
                  data-testid="button-search"
                >
                  {isSearching ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : isHexSearched(playerPosition.q, playerPosition.r) ? (
                    <Eye className="w-4 h-4 mr-2 opacity-50" />
                  ) : (
                    <Eye className="w-4 h-4 mr-2" />
                  )}
                  {isSearching ? 'Searching...' : isHexSearched(playerPosition.q, playerPosition.r) ? 'Already Searched' : 'Search This Tile'}
                </Button>
              </CardContent>
            </Card>

            {activeQuests && activeQuests.length > 0 && (
              <Card className="bg-purple-900/40 border-purple-500/40">
                <CardHeader className="pb-2">
                  <CardTitle className="font-medieval text-purple-100 text-lg flex items-center gap-2">
                    <ScrollText className="w-5 h-5" />
                    Quest Tracker
                  </CardTitle>
                  <CardDescription className="text-purple-200/70 text-xs">
                    {activeQuests.length} active quest{activeQuests.length !== 1 ? 's' : ''}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3 max-h-64 overflow-y-auto">
                    {activeQuests.map((quest: any) => {
                      const rarity = quest.rarity || 'common';
                      const rarityBorderColors: Record<string, string> = {
                        common: 'border-gray-500/50',
                        uncommon: 'border-green-500/50',
                        rare: 'border-blue-500/50',
                        epic: 'border-purple-400',
                      };
                      const rarityBadgeColors: Record<string, string> = {
                        common: 'bg-gray-600',
                        uncommon: 'bg-green-600',
                        rare: 'bg-blue-600',
                        epic: 'bg-purple-600',
                      };
                      return (
                        <div key={quest.id} className={`p-2 bg-purple-950/50 rounded border-2 ${rarityBorderColors[rarity] || rarityBorderColors.common}`}>
                          <div className="flex items-center justify-between mb-2">
                            <div className="text-sm font-medium text-purple-100">{quest.title}</div>
                            <Badge className={`${rarityBadgeColors[rarity] || rarityBadgeColors.common} text-xs capitalize`}>
                              {rarity}
                            </Badge>
                          </div>
                          {quest.objectives?.map((obj: any, idx: number) => {
                            const current = obj.currentProgress ?? obj.current ?? 0;
                            const target = obj.quantity ?? (typeof obj.target === 'number' ? obj.target : 1);
                            const progress = Math.min(100, (current / target) * 100);
                            return (
                              <div key={idx} className="mb-1">
                                <div className="flex items-center justify-between text-xs text-purple-200/70">
                                  <span className={obj.completed ? 'line-through text-purple-400/50' : ''}>
                                    {obj.description || `${obj.type}: ${target}`}
                                  </span>
                                  <span className="text-purple-300 font-medium">
                                    {current}/{target}
                                  </span>
                                </div>
                                <div className="w-full bg-purple-950 rounded-full h-1.5 mt-0.5">
                                  <div 
                                    className={`h-1.5 rounded-full transition-all ${obj.completed ? 'bg-green-500' : 'bg-purple-500'}`}
                                    style={{ width: `${progress}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                          <div className="flex items-center gap-3 mt-2 pt-2 border-t border-purple-700/30">
                            <div className="flex items-center gap-1 text-xs">
                              <Coins className="w-3 h-3 text-yellow-400" />
                              <span className="text-yellow-200 font-medium">{quest.rewardGold || 0} gp</span>
                            </div>
                            <div className="flex items-center gap-1 text-xs">
                              <Star className="w-3 h-3 text-purple-300" />
                              <span className="text-purple-200 font-medium">{quest.rewardXp || 0} XP</span>
                            </div>
                          </div>
                          {(() => {
                            const allCompleted = quest.objectives?.every((obj: any) => {
                              const current = obj.currentProgress ?? obj.current ?? 0;
                              const target = obj.quantity ?? (typeof obj.target === 'number' ? obj.target : 1);
                              return current >= target || obj.completed;
                            });
                            if (allCompleted) {
                              return (
                                <Button
                                  onClick={() => handleCompleteQuest(quest)}
                                  className="w-full mt-2 bg-green-600 hover:bg-green-500 text-white"
                                  data-testid={`button-complete-quest-${quest.id}`}
                                >
                                  <Sparkles className="w-4 h-4 mr-2" />
                                  Complete Quest
                                </Button>
                              );
                            }
                            return null;
                          })()}
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            )}

            {currentNode && (
              <Card className="bg-emerald-900/40 border-emerald-500/40">
                <CardHeader className="pb-2">
                  <CardTitle className="font-medieval text-emerald-100 text-lg flex items-center gap-2">
                    <Pickaxe className="w-5 h-5" />
                    Resource Node
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-emerald-200">{currentNode.material_name || currentNode.material_id?.replace(/-/g, ' ')}</span>
                    <Badge 
                      variant="outline"
                      style={{ borderColor: RARITY_COLORS[currentNode.rarity || 'common'], color: RARITY_COLORS[currentNode.rarity || 'common'] }}
                    >
                      {currentNode.rarity}
                    </Badge>
                  </div>
                  <Button 
                    onClick={() => {
                      setGatheringNode(currentNode);
                      setGatherResult(null);
                    }}
                    className="w-full bg-emerald-600 hover:bg-emerald-500"
                    data-testid="button-gather"
                  >
                    <Pickaxe className="w-4 h-4 mr-2" />
                    Gather Resources
                  </Button>
                </CardContent>
              </Card>
            )}

            <Card className="bg-stone-800/90 border-amber-600/40">
              <CardHeader className="pb-2">
                <CardTitle className="font-medieval text-amber-100 text-lg flex items-center gap-2">
                  <Package className="w-5 h-5" />
                  Inventory
                </CardTitle>
              </CardHeader>
              <CardContent>
                {materials && materials.length > 0 ? (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {materials.map((mat: any, idx: number) => (
                      <div key={idx} className="flex justify-between items-center text-sm">
                        <span className="text-amber-200 capitalize">{mat.material_id?.replace(/-/g, ' ')}</span>
                        <Badge variant="outline" className="border-amber-600/50">x{mat.quantity}</Badge>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-amber-200/50 text-sm">No materials collected yet</p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        <Card className="bg-stone-800/90 border-amber-600/40 mt-6">
          <CardHeader className="pb-2">
            <CardTitle className="font-medieval text-amber-100 text-lg flex items-center gap-2">
              <ScrollText className="w-5 h-5" />
              Activity Log
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div 
              ref={activityLogRef}
              className="h-32 overflow-y-auto flex flex-wrap gap-2"
            >
              {activityLog.length === 0 ? (
                <p className="text-amber-200/50 italic text-sm">No activity yet. Try searching!</p>
              ) : (
                activityLog.map((entry) => (
                  <div 
                    key={entry.id} 
                    className={`p-2 rounded inline-flex items-start gap-2 ${
                      entry.type === 'encounter' ? 'bg-red-900/30 border-l-2 border-red-500' :
                      entry.type === 'find' ? 'bg-emerald-900/30 border-l-2 border-emerald-500' :
                      entry.type === 'gather' ? 'bg-blue-900/30 border-l-2 border-blue-500' :
                      entry.type === 'move' ? 'bg-stone-700/30' :
                      'bg-stone-800/50'
                    }`}
                  >
                    {entry.roll !== undefined && (
                      <Badge 
                        variant="outline" 
                        className={`text-xs px-1 ${
                          entry.roll === 20 ? 'border-yellow-500 text-yellow-400' :
                          entry.roll === 1 ? 'border-red-500 text-red-400' :
                          'border-amber-600/50'
                        }`}
                      >
                        {entry.roll}
                      </Badge>
                    )}
                    <span className={`text-sm ${
                      entry.type === 'encounter' ? 'text-red-300' :
                      entry.type === 'find' ? 'text-emerald-300' :
                      entry.type === 'gather' ? 'text-blue-300' :
                      'text-amber-200/70'
                    }`}>
                      {entry.message}
                    </span>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <Dialog open={!!gatheringNode} onOpenChange={(open) => !open && setGatheringNode(null)}>
        <DialogContent className="bg-stone-800 border-amber-600/50 max-w-md">
          <DialogHeader>
            <DialogTitle className="font-medieval text-amber-100 flex items-center gap-2">
              <Pickaxe className="w-5 h-5 text-emerald-400" />
              Gathering: {gatheringNode?.material_name || gatheringNode?.material_id?.replace(/-/g, ' ')}
            </DialogTitle>
            <DialogDescription className="text-amber-200/70">
              Roll to gather resources. DC increases with each attempt. Critical fail destroys the node!
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            {gatheringNode && (
              <div className="bg-stone-900/50 rounded-lg p-4 space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-amber-200/70">Current DC:</span>
                  <span className="text-amber-100 font-bold">{gatheringNode.current_dc || gatheringNode.dc_base}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-amber-200/70">Attempts Made:</span>
                  <span className="text-amber-100">{gatheringNode.attempts || 0}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-amber-200/70">Resources Remaining:</span>
                  <span className="text-amber-100">{gatheringNode.quantity_remaining || '?'}</span>
                </div>
              </div>
            )}
            
            {gatherResult && (
              <div className={`rounded-lg p-4 border ${
                gatherResult.criticalFail 
                  ? 'bg-red-900/40 border-red-500/50' 
                  : gatherResult.criticalSuccess
                    ? 'bg-yellow-900/40 border-yellow-500/50'
                    : gatherResult.success 
                      ? 'bg-emerald-900/40 border-emerald-500/50'
                      : 'bg-stone-900/50 border-stone-600/50'
              }`}>
                <div className="flex items-center gap-3 mb-2">
                  <div className="flex items-center gap-2">
                    <Dices className="w-5 h-5 text-amber-400" />
                    <span className="text-2xl font-bold text-amber-100">{gatherResult.roll}</span>
                  </div>
                  <span className="text-amber-200/70">vs DC {gatherResult.dc}</span>
                </div>
                
                <p className={`text-sm font-medium ${
                  gatherResult.criticalFail 
                    ? 'text-red-300' 
                    : gatherResult.criticalSuccess
                      ? 'text-yellow-300'
                      : gatherResult.success 
                        ? 'text-emerald-300'
                        : 'text-stone-400'
                }`}>
                  {gatherResult.message}
                </p>
                
                {gatherResult.success && gatherResult.quantity > 0 && (
                  <p className="text-emerald-200 mt-2">
                    +{gatherResult.quantity} {gatheringNode?.material_name || gatheringNode?.material_id?.replace(/-/g, ' ')}
                  </p>
                )}
              </div>
            )}
          </div>
          
          <DialogFooter className="gap-2">
            {!gatherResult?.nodeDepleted && !gatherResult?.nodeDestroyed && (
              <Button
                onClick={handleGatherRoll}
                disabled={isGathering}
                className="bg-emerald-600 hover:bg-emerald-500"
                data-testid="button-roll-gather"
              >
                {isGathering ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Dices className="w-4 h-4 mr-2" />
                )}
                Roll to Gather
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => {
                setGatheringNode(null);
                setGatherResult(null);
              }}
              className="border-amber-600/50 text-amber-200"
            >
              {gatherResult?.nodeDepleted || gatherResult?.nodeDestroyed ? 'Close' : 'Cancel'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!combatEncounter} onOpenChange={(open) => !open && closeCombatDialog()}>
        <DialogContent className="bg-stone-800 border-red-600/50 max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-medieval text-red-100 flex items-center gap-2">
              <Swords className="w-5 h-5 text-red-400" />
              Combat Encounter!
            </DialogTitle>
            <DialogDescription className="text-amber-200/70">
              {combatResult?.playerDefeated 
                ? 'You have fallen in combat!' 
                : combatResult?.monsterDefeated 
                ? 'Victory! The creature has been defeated!' 
                : 'Choose your attack and roll to hit!'}
            </DialogDescription>
          </DialogHeader>
          
          {combatEncounter && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-blue-900/30 rounded-lg p-3 border border-blue-500/40">
                  <div className="flex items-center gap-2 mb-2">
                    <div className="w-10 h-10 rounded-full bg-stone-900/50 border-2 border-blue-500/50 overflow-hidden">
                      {character?.portraitUrl ? (
                        <img src={character.portraitUrl} alt={character.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Heart className="w-5 h-5 text-blue-400" />
                        </div>
                      )}
                    </div>
                    <div className="flex-1">
                      <p className="text-blue-100 font-medium text-sm">{character?.name || 'You'}</p>
                      <div className="flex items-center gap-2 text-xs text-blue-200/70">
                        <span>AC {getPlayerAC()}</span>
                        <span>|</span>
                        <div className="flex items-center gap-1">
                          <Heart className="w-3 h-3 text-blue-400" />
                          <span className="text-blue-100 font-bold">
                            {playerCurrentHP ?? calculateMaxHP(character)}/{calculateMaxHP(character)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="w-full h-2 bg-stone-700 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-blue-500 transition-all duration-300"
                      style={{ 
                        width: `${Math.max(0, ((playerCurrentHP ?? calculateMaxHP(character)) / calculateMaxHP(character)) * 100)}%` 
                      }}
                    />
                  </div>
                </div>

                <div className="bg-red-900/30 rounded-lg p-3 border border-red-500/40">
                  <div className="flex items-center gap-2 mb-2">
                    {getMonsterImage(combatEncounter.monsterName) ? (
                      <img 
                        src={getMonsterImage(combatEncounter.monsterName)} 
                        alt={combatEncounter.monsterName}
                        className="w-10 h-10 object-cover rounded-full border-2 border-red-500/50 bg-stone-900/50"
                      />
                    ) : (
                      <div className="w-10 h-10 flex items-center justify-center bg-stone-900/50 rounded-full border-2 border-red-500/50">
                        <Skull className="w-5 h-5 text-red-400" />
                      </div>
                    )}
                    <div className="flex-1">
                      <p className="text-red-100 font-medium text-sm">{combatEncounter.monsterName}</p>
                      <div className="flex items-center gap-2 text-xs text-red-200/70">
                        <span>CR {combatEncounter.cr}</span>
                        <span>|</span>
                        <span>AC {combatEncounter.estimatedAC}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 mb-1">
                    <Heart className="w-3 h-3 text-red-400" />
                    <span className={`font-bold text-sm ${combatMonsterHP <= 0 ? 'text-gray-500' : 'text-red-100'}`}>
                      {combatMonsterHP}/{combatEncounter.estimatedHP}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-stone-700 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-red-500 transition-all duration-300"
                      style={{ width: `${Math.max(0, (combatMonsterHP / (combatEncounter.estimatedHP || 1)) * 100)}%` }}
                    />
                  </div>
                </div>
              </div>

              {!combatResult?.monsterDefeated && (
                <>
                  <div className="space-y-2">
                    <p className="text-amber-200/80 text-sm font-medium">Choose Your Attack:</p>
                    <div className="grid gap-2 max-h-40 overflow-y-auto">
                      {getAttackOptions().map((option, idx) => (
                        <button
                          key={idx}
                          onClick={() => setSelectedAttack(option)}
                          className={`text-left p-3 rounded-lg border transition-all ${
                            selectedAttack?.name === option.name
                              ? 'bg-red-800/50 border-red-500'
                              : 'bg-stone-700/50 border-stone-600 hover:border-red-500/50'
                          }`}
                          data-testid={`button-attack-${idx}`}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              {option.type === 'spell' ? (
                                <span className="text-blue-400">✧</span>
                              ) : option.type === 'cantrip' ? (
                                <span className="text-purple-400">✦</span>
                              ) : (
                                <Swords className="w-4 h-4 text-amber-400" />
                              )}
                              <span className="text-amber-100 font-medium">{option.name}</span>
                              {option.type === 'spell' && option.spellLevel && (
                                <Badge variant="outline" className="text-xs border-blue-500/50 text-blue-300 ml-1">
                                  Slot
                                </Badge>
                              )}
                            </div>
                            <Badge variant="outline" className="text-xs border-amber-600/50 text-amber-200">
                              +{option.attackBonus} to hit
                            </Badge>
                          </div>
                          <div className="text-xs text-amber-200/60 mt-1">
                            {option.damageDice}{option.damageBonus > 0 ? `+${option.damageBonus}` : ''} {option.damageType} | {option.breakdown.join(' + ')}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {selectedAttack && (
                    <div className="bg-stone-700/50 rounded-lg p-3 text-center">
                      <p className="text-amber-200/70 text-sm">
                        Attack with <span className="text-amber-100 font-medium">{selectedAttack.name}</span>:
                        D20+{selectedAttack.attackBonus} vs AC {combatEncounter.estimatedAC}
                      </p>
                    </div>
                  )}
                </>
              )}

              {combatResult && (
                <div className={`rounded-lg p-4 border ${
                  combatResult.critical ? 'bg-yellow-900/40 border-yellow-500/50' :
                  combatResult.criticalMiss ? 'bg-red-900/40 border-red-500/50' :
                  combatResult.hit ? 'bg-emerald-900/40 border-emerald-500/50' :
                  'bg-stone-900/50 border-stone-600/50'
                }`}>
                  <div className="flex items-center justify-center gap-4 mb-3">
                    <div className="text-center">
                      <div className={`text-4xl font-bold ${
                        combatResult.critical ? 'text-yellow-400' :
                        combatResult.criticalMiss ? 'text-red-400' :
                        combatResult.hit ? 'text-emerald-400' :
                        'text-stone-400'
                      }`}>
                        {combatResult.attackRoll}
                      </div>
                      <div className="text-xs text-amber-200/70">D20 Roll</div>
                    </div>
                    <div className="text-2xl text-amber-200/50">+</div>
                    <div className="text-center">
                      <div className="text-2xl font-bold text-amber-200">{combatResult.attackBonus}</div>
                      <div className="text-xs text-amber-200/70">Attack Mod</div>
                    </div>
                    <div className="text-2xl text-amber-200/50">=</div>
                    <div className="text-center">
                      <div className="text-3xl font-bold text-amber-100">{combatResult.totalAttack}</div>
                      <div className="text-xs text-amber-200/70">vs AC {combatResult.targetAC}</div>
                    </div>
                  </div>
                  
                  {combatResult.hit && combatResult.totalDamage !== undefined && (
                    <div className="flex items-center justify-center gap-2 mb-2">
                      <span className="text-amber-200/70">Damage:</span>
                      <span className="text-2xl font-bold text-red-400">{combatResult.totalDamage}</span>
                      <span className="text-amber-200/60 text-sm">
                        ({combatResult.damageRoll}{combatResult.damageBonus && combatResult.damageBonus > 0 ? `+${combatResult.damageBonus}` : ''})
                      </span>
                    </div>
                  )}
                  
                  <p className={`text-center font-medium ${
                    combatResult.critical ? 'text-yellow-300' :
                    combatResult.criticalMiss ? 'text-red-300' :
                    combatResult.hit ? 'text-emerald-300' :
                    'text-stone-400'
                  }`}>
                    {combatResult.message}
                  </p>
                  
                  {combatResult.monsterAttack && (
                    <div className={`mt-4 pt-4 border-t border-stone-600/50 rounded-lg p-3 ${
                      combatResult.monsterAttack.critical ? 'bg-red-900/40 border border-red-500/50' :
                      combatResult.monsterAttack.hit ? 'bg-orange-900/40 border border-orange-500/50' :
                      'bg-stone-900/50 border border-stone-600/50'
                    }`}>
                      <p className="text-xs text-amber-200/60 mb-2 text-center">Monster's Turn</p>
                      <div className="flex items-center justify-center gap-3 mb-2">
                        <div className="text-center">
                          <div className={`text-2xl font-bold ${
                            combatResult.monsterAttack.critical ? 'text-red-400' :
                            combatResult.monsterAttack.hit ? 'text-orange-400' :
                            'text-stone-400'
                          }`}>
                            {combatResult.monsterAttack.roll}
                          </div>
                          <div className="text-xs text-amber-200/60">D20</div>
                        </div>
                        <div className="text-xl text-amber-200/50">+</div>
                        <div className="text-center">
                          <div className="text-lg font-bold text-amber-200">{combatResult.monsterAttack.bonus}</div>
                          <div className="text-xs text-amber-200/60">Mod</div>
                        </div>
                        <div className="text-xl text-amber-200/50">=</div>
                        <div className="text-center">
                          <div className="text-2xl font-bold text-amber-100">{combatResult.monsterAttack.total}</div>
                          <div className="text-xs text-amber-200/60">vs AC {combatResult.monsterAttack.playerAC}</div>
                        </div>
                      </div>
                      {combatResult.monsterAttack.hit && combatResult.monsterAttack.damage && (
                        <div className="flex items-center justify-center gap-2 mb-1">
                          <span className="text-amber-200/70 text-sm">Damage taken:</span>
                          <span className="text-xl font-bold text-red-400">{combatResult.monsterAttack.damage}</span>
                        </div>
                      )}
                      <p className={`text-center text-sm ${
                        combatResult.monsterAttack.critical ? 'text-red-300' :
                        combatResult.monsterAttack.hit ? 'text-orange-300' :
                        'text-stone-400'
                      }`}>
                        {combatResult.monsterAttack.message}
                      </p>
                    </div>
                  )}

                  {combatResult.playerDefeated && (
                    <div className="mt-3 p-3 bg-red-900/50 rounded-lg text-center border border-red-500/50">
                      <p className="text-red-300 font-bold text-lg">Defeated!</p>
                      <p className="text-red-200/70 text-sm">You have fallen in combat. No XP earned.</p>
                    </div>
                  )}

                  {combatResult.monsterDefeated && combatXPReward > 0 && (
                    <div className="mt-3 p-2 bg-emerald-900/40 rounded-lg text-center">
                      <p className="text-emerald-300 font-medium">
                        {xpApplied ? 'XP Claimed!' : `+${combatXPReward} Profession XP Available!`}
                      </p>
                      {!xpApplied && (
                        <Button
                          onClick={() => setShowProfessionXPDialog(true)}
                          size="sm"
                          className="mt-2 bg-emerald-600 hover:bg-emerald-500"
                          data-testid="button-claim-profession-xp"
                        >
                          Choose Profession
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          
          <DialogFooter className="gap-2">
            {combatResult?.playerDefeated ? (
              <Button
                onClick={closeCombatDialog}
                className="bg-red-600 hover:bg-red-500"
                data-testid="button-combat-close-defeated"
              >
                Accept Defeat
              </Button>
            ) : !combatResult?.monsterDefeated ? (
              <>
                <Button
                  onClick={handleCombatAttack}
                  disabled={!selectedAttack}
                  className="bg-red-600 hover:bg-red-500 disabled:opacity-50"
                  data-testid="button-combat-attack"
                >
                  <Dices className="w-4 h-4 mr-2" />
                  Roll Attack
                </Button>
                <Button
                  variant="outline"
                  onClick={handleFlee}
                  className="border-amber-600/50 text-amber-200"
                  data-testid="button-combat-flee"
                >
                  Flee (DEX DC 12)
                </Button>
              </>
            ) : (
              <Button
                onClick={closeCombatDialog}
                className="bg-emerald-600 hover:bg-emerald-500"
                data-testid="button-combat-close"
              >
                Continue Exploring
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showSearchDialog} onOpenChange={(open) => !open && closeSearchDialog()}>
        <DialogContent className="bg-stone-800 border-blue-600/50 max-w-md">
          <DialogHeader>
            <DialogTitle className="font-medieval text-blue-100 flex items-center gap-2">
              <Search className="w-5 h-5 text-blue-400" />
              Search Results
            </DialogTitle>
            <DialogDescription className="text-amber-200/70">
              {foundMaterial ? 'You found something!' : 'Searching the area...'}
            </DialogDescription>
          </DialogHeader>
          
          {searchResult && (
            <div className="space-y-4">
              <div className={`rounded-lg p-4 border ${
                searchResult.roll === 20 ? 'bg-yellow-900/40 border-yellow-500/50' :
                searchResult.roll === 1 ? 'bg-red-900/40 border-red-500/50' :
                searchResult.foundMaterial ? 'bg-emerald-900/40 border-emerald-500/50' :
                'bg-stone-900/50 border-stone-600/50'
              }`}>
                <div className="flex items-center justify-center gap-4 mb-3">
                  <div className="text-center">
                    <div className={`text-4xl font-bold ${
                      searchResult.roll === 20 ? 'text-yellow-400' :
                      searchResult.roll === 1 ? 'text-red-400' :
                      'text-blue-300'
                    }`}>
                      {searchResult.roll}
                    </div>
                    <div className="text-xs text-amber-200/70">D20 Roll</div>
                  </div>
                  <div className="text-2xl text-amber-200/50">+</div>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-amber-200">{searchResult.modifier}</div>
                    <div className="text-xs text-amber-200/70">{getSearchModifier().skill}</div>
                  </div>
                  <div className="text-2xl text-amber-200/50">=</div>
                  <div className="text-center">
                    <div className="text-3xl font-bold text-amber-100">{searchResult.total}</div>
                    <div className="text-xs text-amber-200/70">Total</div>
                  </div>
                </div>
                
                <p className={`text-center font-medium ${
                  searchResult.roll === 20 ? 'text-yellow-300' :
                  searchResult.roll === 1 ? 'text-red-300' :
                  searchResult.foundMaterial ? 'text-emerald-300' :
                  'text-stone-400'
                }`}>
                  {searchResult.message}
                </p>
              </div>

              {foundMaterial && !gatherQuantityRoll && (
                <div className="bg-emerald-900/30 rounded-lg p-4 border border-emerald-500/40">
                  <div className="flex items-center gap-4 mb-3">
                    {getMaterialImage(foundMaterial.slug) && (
                      <img 
                        src={getMaterialImage(foundMaterial.slug)} 
                        alt={foundMaterial.name}
                        className="w-16 h-16 object-contain rounded-lg border border-emerald-500/40 bg-stone-800/50"
                      />
                    )}
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <span className="text-emerald-100 font-medium text-lg">{foundMaterial.name}</span>
                        <Badge 
                          variant="outline"
                          style={{ borderColor: RARITY_COLORS[foundMaterial.rarity], color: RARITY_COLORS[foundMaterial.rarity] }}
                        >
                          {foundMaterial.rarity}
                        </Badge>
                      </div>
                      <p className="text-emerald-200/60 text-xs mt-1">{foundMaterial.description}</p>
                    </div>
                  </div>
                  <p className="text-emerald-200/70 text-sm mb-2">
                    Roll to determine how much you gather. DC {getRarityDC(foundMaterial.rarity)} based on rarity.
                  </p>
                  {getGatherModifier().breakdown.length > 0 && (
                    <div className="bg-stone-800/50 rounded p-2 mb-3 text-xs text-amber-200/80">
                      <span className="font-medium">Your modifiers: </span>
                      {getGatherModifier().breakdown.join(', ')} = <span className="text-emerald-400">+{getGatherModifier().modifier}</span>
                    </div>
                  )}
                  <Button 
                    onClick={handleGatherQuantityRoll}
                    className="w-full bg-emerald-600 hover:bg-emerald-500"
                    data-testid="button-gather-roll"
                  >
                    <Dices className="w-4 h-4 mr-2" />
                    Roll to Gather (D20{getGatherModifier().modifier > 0 ? `+${getGatherModifier().modifier}` : ''} vs DC {getRarityDC(foundMaterial.rarity)})
                  </Button>
                </div>
              )}

              {gatherQuantityRoll && foundMaterial && (
                <div className={`rounded-lg p-4 border ${
                  gatherQuantityRoll.roll === 20 ? 'bg-yellow-900/40 border-yellow-500/50' :
                  gatherQuantityRoll.roll === 1 ? 'bg-red-900/40 border-red-500/50' :
                  (gatherQuantityRoll.total || gatherQuantityRoll.roll) >= gatherQuantityRoll.dc ? 'bg-emerald-900/40 border-emerald-500/50' :
                  'bg-stone-900/50 border-stone-600/50'
                }`}>
                  {getMaterialImage(foundMaterial.slug) && (
                    <div className="flex justify-center mb-3">
                      <img 
                        src={getMaterialImage(foundMaterial.slug)} 
                        alt={foundMaterial.name}
                        className="w-20 h-20 object-contain rounded-lg border border-amber-500/40 bg-stone-800/50"
                      />
                    </div>
                  )}
                  <div className="flex items-center justify-center gap-4 mb-3">
                    <div className="text-center">
                      <div className={`text-4xl font-bold ${
                        gatherQuantityRoll.roll === 20 ? 'text-yellow-400' :
                        gatherQuantityRoll.roll === 1 ? 'text-red-400' :
                        'text-blue-300'
                      }`}>
                        {gatherQuantityRoll.roll}
                      </div>
                      <div className="text-xs text-amber-200/70">D20 Roll</div>
                    </div>
                    {gatherQuantityRoll.modifier !== undefined && gatherQuantityRoll.modifier !== 0 && (
                      <>
                        <div className="text-2xl text-amber-200/50">+</div>
                        <div className="text-center">
                          <div className="text-2xl font-bold text-amber-200">{gatherQuantityRoll.modifier}</div>
                          <div className="text-xs text-amber-200/70">{gatherQuantityRoll.skill || 'Modifier'}</div>
                        </div>
                        <div className="text-2xl text-amber-200/50">=</div>
                        <div className="text-center">
                          <div className={`text-3xl font-bold ${
                            (gatherQuantityRoll.total || gatherQuantityRoll.roll) >= gatherQuantityRoll.dc ? 'text-emerald-400' : 'text-stone-400'
                          }`}>
                            {gatherQuantityRoll.total}
                          </div>
                          <div className="text-xs text-amber-200/70">Total</div>
                        </div>
                      </>
                    )}
                    <div className="text-2xl text-amber-200/50">vs</div>
                    <div className="text-center">
                      <div className="text-2xl font-bold text-amber-200">DC {gatherQuantityRoll.dc}</div>
                      <div className="text-xs text-amber-200/70">{foundMaterial.rarity}</div>
                    </div>
                  </div>
                  
                  {gatherQuantityRoll.breakdown && gatherQuantityRoll.breakdown.length > 0 && (
                    <div className="text-center mb-2 text-xs text-amber-200/60">
                      Modifiers: {gatherQuantityRoll.breakdown.join(', ')}
                    </div>
                  )}
                  
                  <p className={`text-center font-medium mb-2 ${
                    gatherQuantityRoll.roll === 20 ? 'text-yellow-300' :
                    gatherQuantityRoll.roll === 1 ? 'text-red-300' :
                    (gatherQuantityRoll.total || gatherQuantityRoll.roll) >= gatherQuantityRoll.dc ? 'text-emerald-300' :
                    'text-stone-400'
                  }`}>
                    {gatherQuantityRoll.message}
                  </p>
                  
                  <div className="text-center">
                    <Badge 
                      className={`text-lg px-3 py-1 ${
                        gatherQuantityRoll.roll === 20 ? 'bg-yellow-600' :
                        (gatherQuantityRoll.total || gatherQuantityRoll.roll) >= gatherQuantityRoll.dc ? 'bg-emerald-600' :
                        'bg-stone-600'
                      }`}
                    >
                      +{gatherQuantityRoll.quantity} {foundMaterial.name}
                    </Badge>
                  </div>
                </div>
              )}
            </div>
          )}
          
          <DialogFooter>
            <Button
              variant="outline"
              onClick={closeSearchDialog}
              className="border-amber-600/50 text-amber-200"
            >
              {gatherQuantityRoll ? 'Done' : foundMaterial ? 'Skip Gathering' : 'Close'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showProfessionXPDialog} onOpenChange={setShowProfessionXPDialog}>
        <DialogContent className="bg-stone-800 border-emerald-600/50 max-w-md">
          <DialogHeader>
            <DialogTitle className="font-medieval text-emerald-100 flex items-center gap-2">
              <Package className="w-5 h-5 text-emerald-400" />
              Combat Experience
            </DialogTitle>
            <DialogDescription className="text-amber-200/70">
              Choose where to apply {combatXPReward} XP from this victory.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-2 max-h-64 overflow-y-auto">
            <button
              disabled={xpApplied}
              onClick={async () => {
                if (xpApplied) return;
                setXpApplied(true);
                
                try {
                  const res = await fetch(`/api/trade/characters/${characterId}/adventure-xp`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({ xpAmount: combatXPReward })
                  });
                  
                  if (res.ok) {
                    const data = await res.json();
                    addLogEntry({
                      type: 'find',
                      message: `Character +${combatXPReward} adventure XP from combat victory`
                    });
                    queryClient.invalidateQueries({ queryKey: [`/api/characters/${characterId}`] });
                    
                    toast({
                      title: "Adventure XP Gained!",
                      description: `Your character gained ${combatXPReward} XP toward their next level.`
                    });
                    setShowProfessionXPDialog(false);
                  } else {
                    toast({
                      title: "XP Applied",
                      description: `Character would gain ${combatXPReward} adventure XP.`
                    });
                    setShowProfessionXPDialog(false);
                  }
                } catch (err) {
                  toast({
                    title: "XP Applied",
                    description: `Character would gain ${combatXPReward} adventure XP.`
                  });
                  setShowProfessionXPDialog(false);
                }
              }}
              className={`w-full text-left p-3 rounded-lg border bg-blue-900/30 border-blue-600/50 hover:border-blue-500 transition-all ${xpApplied ? 'opacity-50 cursor-not-allowed' : ''}`}
              data-testid="button-adventure-xp"
            >
              <div className="flex items-center justify-between">
                <span className="text-blue-100 font-medium">Adventure XP</span>
                <Badge variant="outline" className="text-xs border-blue-600/50 text-blue-400">
                  +{combatXPReward} XP
                </Badge>
              </div>
              <p className="text-xs text-blue-200/60 mt-1">Add to character level progression</p>
            </button>
            
            <div className="border-t border-stone-600 my-2 pt-2">
              <p className="text-xs text-amber-200/50 mb-2">Or apply to a crafting profession:</p>
            </div>
            
            {(() => {
              const professionsList = (trainedProfessions || []) as Array<{
                profession_id?: string;
                professionDetails?: { slug?: string; name?: string; description?: string };
                id?: string;
                name?: string;
                current_xp?: number;
                rank?: string;
              }>;
              
              if (professionsList.length === 0) {
                return (
                  <div className="text-center py-4 text-amber-200/60">
                    <p className="text-sm">No professions trained yet.</p>
                  </div>
                );
              }
              
              return professionsList.map(profEntry => {
                const profId = profEntry.profession_id || profEntry.professionDetails?.slug || profEntry.id || 'unknown';
                const profName = profEntry.professionDetails?.name || profEntry.name || profId;
                const profDesc = profEntry.professionDetails?.description || `${profEntry.rank || 'Novice'} crafting profession`;
                
                return (
                  <button
                    key={profId}
                    disabled={xpApplied}
                    onClick={async () => {
                      if (xpApplied) return;
                      setXpApplied(true);
                      
                      try {
                        const res = await fetch(`/api/trade/characters/${characterId}/profession-xp`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          credentials: 'include',
                          body: JSON.stringify({ 
                            professionId: profId, 
                            xpAmount: combatXPReward 
                          })
                        });
                        
                        if (res.ok) {
                          const data = await res.json();
                          
                          addLogEntry({
                            type: 'find',
                            message: `${profName} +${combatXPReward} XP from combat victory`
                          });
                          queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/professions`] });
                          
                          if (data.levelUp) {
                            setLevelUpInfo({
                              professionName: data.professionName || profName,
                              oldRank: data.levelUp.oldRank,
                              newRank: data.levelUp.newRank,
                              newRankDetails: data.levelUp.newRankDetails,
                              unlockedRecipes: data.levelUp.unlockedRecipes || []
                            });
                            setShowProfessionXPDialog(false);
                            setShowLevelUpDialog(true);
                          } else {
                            toast({
                              title: "Experience Gained!",
                              description: `${profName} gained ${combatXPReward} XP from combat.`
                            });
                            setShowProfessionXPDialog(false);
                          }
                        } else {
                          toast({
                            title: "XP Applied",
                            description: `${profName} would gain ${combatXPReward} XP (endpoint pending).`
                          });
                          setShowProfessionXPDialog(false);
                        }
                      } catch (err) {
                        toast({
                          title: "XP Applied",
                          description: `${profName} would gain ${combatXPReward} XP.`
                        });
                        setShowProfessionXPDialog(false);
                      }
                    }}
                    className={`w-full text-left p-3 rounded-lg border bg-stone-700/50 border-stone-600 hover:border-emerald-500/50 transition-all ${xpApplied ? 'opacity-50 cursor-not-allowed' : ''}`}
                    data-testid={`button-profession-${profId}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-amber-100 font-medium">{profName}</span>
                      <Badge variant="outline" className="text-xs border-emerald-600/50 text-emerald-400">
                        +{combatXPReward} XP
                      </Badge>
                    </div>
                    <p className="text-xs text-amber-200/60 mt-1">{profDesc}</p>
                  </button>
                );
              });
            })()}
          </div>
          
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setShowProfessionXPDialog(false);
              }}
              className="border-amber-600/50 text-amber-200"
            >
              {xpApplied ? 'Close' : 'Skip'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showQuestCompleteDialog} onOpenChange={setShowQuestCompleteDialog}>
        <DialogContent className="bg-stone-800 border-emerald-600/50 max-w-md">
          <DialogHeader>
            <DialogTitle className="font-medieval text-emerald-100 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-yellow-400" />
              Complete Quest
            </DialogTitle>
            <DialogDescription className="text-amber-200/70">
              {completingQuest?.title}
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div className="p-3 bg-stone-700/50 rounded-lg border border-stone-600">
              <h4 className="text-sm font-semibold text-amber-200 mb-2">Rewards</h4>
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <Coins className="w-5 h-5 text-yellow-400" />
                  <span className="text-yellow-200 font-medium">{completingQuest?.rewardGold || 0} gold</span>
                </div>
                <div className="flex items-center gap-2">
                  <Star className="w-5 h-5 text-purple-400" />
                  <span className="text-purple-200 font-medium">{completingQuest?.rewardXp || 0} XP</span>
                </div>
              </div>
            </div>
            
            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-amber-200">Where should the XP go?</h4>
              
              <button
                onClick={() => setSelectedXpDestination('adventure')}
                className={`w-full text-left p-3 rounded-lg border transition-all ${
                  selectedXpDestination === 'adventure' 
                    ? 'bg-blue-900/50 border-blue-500' 
                    : 'bg-stone-700/50 border-stone-600 hover:border-blue-500/50'
                }`}
                data-testid="button-xp-adventure"
              >
                <div className="flex items-center justify-between">
                  <span className="text-amber-100 font-medium">Adventure XP</span>
                  {selectedXpDestination === 'adventure' && (
                    <Badge className="bg-blue-600 text-xs">Selected</Badge>
                  )}
                </div>
                <p className="text-xs text-amber-200/60 mt-1">Add to your character's level progression</p>
              </button>
              
              {(() => {
                const professionsList = (trainedProfessions || []) as Array<{
                  profession_id?: string;
                  professionDetails?: { slug?: string; name?: string; description?: string };
                  id?: string;
                  name?: string;
                  current_xp?: number;
                  rank?: string;
                }>;
                
                if (professionsList.length === 0) {
                  return null;
                }
                
                return professionsList.map(profEntry => {
                  const profId = profEntry.profession_id || profEntry.professionDetails?.slug || profEntry.id || 'unknown';
                  const profName = profEntry.professionDetails?.name || profEntry.name || profId;
                  const profRank = profEntry.rank || 'Novice';
                  const profXp = profEntry.current_xp || 0;
                  
                  return (
                    <button
                      key={profId}
                      onClick={() => setSelectedXpDestination(profId)}
                      className={`w-full text-left p-3 rounded-lg border transition-all ${
                        selectedXpDestination === profId 
                          ? 'bg-emerald-900/50 border-emerald-500' 
                          : 'bg-stone-700/50 border-stone-600 hover:border-emerald-500/50'
                      }`}
                      data-testid={`button-xp-profession-${profId}`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-amber-100 font-medium">{profName}</span>
                        {selectedXpDestination === profId && (
                          <Badge className="bg-emerald-600 text-xs">Selected</Badge>
                        )}
                      </div>
                      <p className="text-xs text-amber-200/60 mt-1">{profRank} - {profXp} XP</p>
                    </button>
                  );
                });
              })()}
            </div>
          </div>
          
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setShowQuestCompleteDialog(false);
                setCompletingQuest(null);
              }}
              className="border-amber-600/50 text-amber-200"
            >
              Cancel
            </Button>
            <Button
              onClick={confirmCompleteQuest}
              disabled={isCompletingQuest}
              className="bg-emerald-600 hover:bg-emerald-500"
              data-testid="button-confirm-complete"
            >
              {isCompletingQuest ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Completing...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 mr-2" />
                  Complete & Claim
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showLevelUpDialog} onOpenChange={setShowLevelUpDialog}>
        <DialogContent className="bg-gradient-to-b from-amber-900 to-stone-900 border-2 border-yellow-500/70 max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-medieval text-2xl text-yellow-300 flex items-center justify-center gap-3">
              <Sparkles className="w-7 h-7 text-yellow-400 animate-pulse" />
              Level Up!
              <Sparkles className="w-7 h-7 text-yellow-400 animate-pulse" />
            </DialogTitle>
            <DialogDescription className="text-amber-200/80 text-center">
              Your crafting skills have improved!
            </DialogDescription>
          </DialogHeader>
          
          {levelUpInfo && (
            <div className="space-y-4">
              <div className="text-center p-4 bg-yellow-900/30 rounded-lg border border-yellow-600/40">
                <h3 className="text-xl font-medieval text-amber-100 mb-2">
                  {levelUpInfo.professionName}
                </h3>
                <div className="flex items-center justify-center gap-3 text-lg">
                  <span className="text-stone-400">{levelUpInfo.oldRank}</span>
                  <ArrowRight className="w-5 h-5 text-yellow-400" />
                  <span className="text-yellow-300 font-bold">{levelUpInfo.newRank}</span>
                </div>
              </div>
              
              <div className="space-y-2 p-3 bg-stone-800/50 rounded-lg">
                <h4 className="text-sm font-semibold text-amber-200 flex items-center gap-2">
                  <Star className="w-4 h-4 text-yellow-400" />
                  New Bonuses
                </h4>
                <ul className="space-y-1 text-sm text-amber-100/80">
                  {levelUpInfo.newRankDetails?.perks?.map((perk, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-emerald-400 mt-0.5">+</span>
                      {perk}
                    </li>
                  ))}
                </ul>
              </div>
              
              {levelUpInfo.unlockedRecipes.length > 0 && (
                <div className="space-y-2 p-3 bg-emerald-900/30 rounded-lg border border-emerald-600/30">
                  <h4 className="text-sm font-semibold text-emerald-200 flex items-center gap-2">
                    <ScrollText className="w-4 h-4 text-emerald-400" />
                    New Recipes Unlocked!
                  </h4>
                  <div className="space-y-2 max-h-32 overflow-y-auto">
                    {levelUpInfo.unlockedRecipes.map((recipe, i) => (
                      <div key={i} className="flex items-center justify-between p-2 bg-stone-800/50 rounded">
                        <span className="text-amber-100 text-sm">{recipe.name}</span>
                        <Badge className={
                          recipe.rarity === 'common' ? 'bg-gray-600' :
                          recipe.rarity === 'uncommon' ? 'bg-green-600' :
                          recipe.rarity === 'rare' ? 'bg-blue-600' :
                          'bg-purple-600'
                        }>
                          {recipe.rarity}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          
          <DialogFooter>
            <Button
              onClick={() => {
                setShowLevelUpDialog(false);
                setLevelUpInfo(null);
              }}
              className="w-full bg-gradient-to-r from-yellow-600 to-amber-600 hover:from-yellow-500 hover:to-amber-500 text-white font-medieval"
              data-testid="button-close-levelup"
            >
              Continue Adventuring
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
