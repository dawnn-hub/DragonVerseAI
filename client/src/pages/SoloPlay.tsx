import { useState, useEffect, useCallback, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Link, useParams, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { queryClient } from "@/lib/queryClient";
import type { Character, SoloSession, SoloMap, HexCell, DiceRoll, MonsterInstance, InitiativeEntry, CombatState, CombatantTurnState, ClassResources, TerrainFeature, CoverType, ActiveCondition, ConcentrationState } from "@shared/schema";
import { TERRAIN_FEATURE_REGISTRY } from "@shared/schema";
import { calculateMaxHP } from "@shared/combatStats";
import { getSpellEffect } from "@shared/spellcasting";
import { 
  ArrowLeft, 
  Heart, 
  Shield, 
  Swords,
  Loader2,
  Sparkles,
  Zap,
  Target,
  Move,
  RotateCcw,
  Map as MapIcon,
  User,
  Skull,
  Clock,
  Footprints,
  CrosshairIcon,
  Flag,
  Trophy,
  XCircle,
  BookOpen,
  Star,
  Wand2,
  Users,
  Moon,
  Sun,
  Dices,
  Plus,
  Minus,
  MessageSquare,
  Send,
  Compass,
  ChevronDown,
  ChevronUp,
  Coins,
  Package
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card";

interface SoloSessionData {
  session: SoloSession;
  character: Character;
  currentMap: SoloMap | null;
  activeEncounter: any;
  recentLogs: any[];
  loadout: any;
}

async function getSoloSession(id: string): Promise<SoloSessionData> {
  const res = await fetch(`/api/solo-sessions/${id}`);
  if (!res.ok) throw new Error("Failed to fetch session");
  return res.json();
}

async function movePlayer(sessionId: string, q: number, r: number): Promise<any> {
  const res = await fetch(`/api/solo-sessions/${sessionId}/move`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ q, r }),
  });
  if (!res.ok) throw new Error("Failed to move");
  return res.json();
}

async function useAbility(sessionId: string, ability: any): Promise<any> {
  const res = await fetch(`/api/solo-sessions/${sessionId}/ability`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(ability),
  });
  if (!res.ok) {
    const err = await res.json();
    if (err.resourceDepleted) {
      throw new Error(err.error || "Resource depleted");
    }
    throw new Error(err.error || "Failed to use ability");
  }
  return res.json();
}

async function startCombat(sessionId: string, encounterId: string): Promise<any> {
  const res = await fetch(`/api/solo-sessions/${sessionId}/encounters/${encounterId}/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
  if (!res.ok) throw new Error("Failed to start combat");
  return res.json();
}

async function getCombatState(sessionId: string): Promise<any> {
  const res = await fetch(`/api/solo-sessions/${sessionId}/combat`);
  if (!res.ok) throw new Error("Failed to get combat state");
  return res.json();
}

async function combatMove(sessionId: string, q: number, r: number): Promise<any> {
  const res = await fetch(`/api/solo-sessions/${sessionId}/combat/move`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ q, r }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || "Failed to move");
  }
  return res.json();
}

async function combatAttack(sessionId: string, targetId: string, isRanged: boolean = false): Promise<any> {
  const res = await fetch(`/api/solo-sessions/${sessionId}/combat/attack`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ targetId, isRanged }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || "Failed to attack");
  }
  return res.json();
}

async function endCombatTurn(sessionId: string): Promise<any> {
  const res = await fetch(`/api/solo-sessions/${sessionId}/combat/end-turn`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.details || err.error || "Failed to end turn");
  }
  return res.json();
}

async function fleeCombat(sessionId: string): Promise<any> {
  const res = await fetch(`/api/solo-sessions/${sessionId}/combat/flee`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
  if (!res.ok) throw new Error("Failed to flee");
  return res.json();
}

async function acknowledgeVictory(sessionId: string): Promise<any> {
  const res = await fetch(`/api/solo-sessions/${sessionId}/combat/acknowledge-victory`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
  if (!res.ok) throw new Error("Failed to acknowledge victory");
  return res.json();
}

async function rollDeathSave(sessionId: string): Promise<any> {
  const res = await fetch(`/api/solo-sessions/${sessionId}/combat/death-save`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || "Failed to roll death save");
  }
  return res.json();
}

async function takeRest(sessionId: string, restType: 'short' | 'long', hitDiceToSpend: number = 0): Promise<any> {
  const res = await fetch(`/api/solo-sessions/${sessionId}/rest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ restType, hitDiceToSpend }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || "Failed to rest");
  }
  return res.json();
}

async function getChatHistory(sessionId: string): Promise<any[]> {
  const res = await fetch(`/api/solo-sessions/${sessionId}/chat`);
  if (!res.ok) throw new Error("Failed to fetch chat");
  return res.json();
}

async function sendChatMessage(sessionId: string, message: string): Promise<{ response: string; travelInfo?: { locationName: string; environmentType: string } }> {
  const res = await fetch(`/api/solo-sessions/${sessionId}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message }),
  });
  if (!res.ok) throw new Error("Failed to send message");
  return res.json();
}

async function travelToLocation(sessionId: string, locationName: string, environmentType: string): Promise<any> {
  const res = await fetch(`/api/solo-sessions/${sessionId}/travel`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ locationName, environmentType }),
  });
  if (!res.ok) throw new Error("Failed to travel");
  return res.json();
}

interface MissionReward {
  type: 'gold' | 'item' | 'bonus_xp';
  name: string;
  description: string;
  value: number;
  rarity?: string;
}

async function completeObjective(sessionId: string): Promise<{
  success: boolean;
  message: string;
  xpReward: number;
  rewardOptions: MissionReward[];
  objectivesCompleted: number;
}> {
  const res = await fetch(`/api/solo-sessions/${sessionId}/complete-objective`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || "Failed to complete objective");
  }
  return res.json();
}

async function claimReward(sessionId: string, rewardIndex: number, xpReward: number): Promise<any> {
  const res = await fetch(`/api/solo-sessions/${sessionId}/claim-reward`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ rewardIndex, xpReward }),
  });
  if (!res.ok) throw new Error("Failed to claim reward");
  return res.json();
}

interface PartyMember {
  id: string;
  name: string;
  npcClass: string;
  role: string;
  level: number;
  currentHp: number;
  maxHp: number;
  ac: number;
  conditions: string[];
  isActive: boolean;
}

interface NPCClassInfo {
  id: string;
  name: string;
  role: string;
  roleDescription: string;
  hitDie: number;
  isSpellcaster: boolean;
  primaryAbility: string;
}

async function getPartyMembers(sessionId: string): Promise<PartyMember[]> {
  const res = await fetch(`/api/solo-sessions/${sessionId}/party`);
  if (!res.ok) throw new Error("Failed to fetch party");
  return res.json();
}

async function recruitPartyMember(sessionId: string, npcClass: string, level?: number): Promise<PartyMember> {
  const res = await fetch(`/api/solo-sessions/${sessionId}/party`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ npcClass, level }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || "Failed to recruit");
  }
  return res.json();
}

async function dismissPartyMember(sessionId: string, memberId: string): Promise<void> {
  const res = await fetch(`/api/solo-sessions/${sessionId}/party/${memberId}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Failed to dismiss");
}

async function getNPCClasses(): Promise<NPCClassInfo[]> {
  const res = await fetch("/api/npc-classes");
  if (!res.ok) throw new Error("Failed to fetch NPC classes");
  return res.json();
}

const TERRAIN_COLORS: Record<string, string> = {
  floor: "#3a3a3a",
  wall: "#1a1a1a",
  water: "#1e4d6b",
  door: "#5c4033",
  lava: "#ff4500",
  pit: "#000000",
  stairs: "#4a4a4a",
};

interface EnvironmentTextures {
  floor: { base: string; accent: string; pattern: 'solid' | 'gradient' | 'noise' };
  wall: { base: string; accent: string };
  water: { base: string; accent: string };
  special: { base: string; accent: string };
}

const ENVIRONMENT_TEXTURES: Record<string, EnvironmentTextures> = {
  dungeon: {
    floor: { base: '#2a2a35', accent: '#3a3a45', pattern: 'noise' },
    wall: { base: '#1a1a20', accent: '#252530' },
    water: { base: '#1e3d5b', accent: '#2a4d6b' },
    special: { base: '#4a3a2a', accent: '#5a4a3a' },
  },
  forest: {
    floor: { base: '#2d4a2d', accent: '#3d5a3d', pattern: 'gradient' },
    wall: { base: '#1a3a1a', accent: '#2a4a2a' },
    water: { base: '#1e4d6b', accent: '#2e5d7b' },
    special: { base: '#5a4a3a', accent: '#6a5a4a' },
  },
  cave: {
    floor: { base: '#3a3530', accent: '#4a4540', pattern: 'noise' },
    wall: { base: '#252320', accent: '#353330' },
    water: { base: '#1a3a4a', accent: '#2a4a5a' },
    special: { base: '#5a4030', accent: '#6a5040' },
  },
  swamp: {
    floor: { base: '#2a3a2a', accent: '#3a4a3a', pattern: 'gradient' },
    wall: { base: '#1a2a1a', accent: '#2a3a2a' },
    water: { base: '#2a4a3a', accent: '#3a5a4a' },
    special: { base: '#4a4a30', accent: '#5a5a40' },
  },
  ruins: {
    floor: { base: '#3a3a3a', accent: '#4a4a4a', pattern: 'noise' },
    wall: { base: '#2a2a2a', accent: '#3a3a3a' },
    water: { base: '#1e4d6b', accent: '#2e5d7b' },
    special: { base: '#5a5040', accent: '#6a6050' },
  },
  crypt: {
    floor: { base: '#252530', accent: '#353540', pattern: 'solid' },
    wall: { base: '#15151a', accent: '#202025' },
    water: { base: '#1a2a3a', accent: '#2a3a4a' },
    special: { base: '#3a3040', accent: '#4a4050' },
  },
  temple: {
    floor: { base: '#3a3a45', accent: '#4a4a55', pattern: 'gradient' },
    wall: { base: '#2a2a35', accent: '#3a3a45' },
    water: { base: '#2a4a6a', accent: '#3a5a7a' },
    special: { base: '#5a4a3a', accent: '#6a5a4a' },
  },
  desert: {
    floor: { base: '#5a4a30', accent: '#6a5a40', pattern: 'gradient' },
    wall: { base: '#4a3a20', accent: '#5a4a30' },
    water: { base: '#2a5a6a', accent: '#3a6a7a' },
    special: { base: '#6a5030', accent: '#7a6040' },
  },
  city: {
    floor: { base: '#4a4a4a', accent: '#5a5a5a', pattern: 'noise' },
    wall: { base: '#3a3a3a', accent: '#4a4a4a' },
    water: { base: '#2a4a5a', accent: '#3a5a6a' },
    special: { base: '#5a4a3a', accent: '#6a5a4a' },
  },
  village: {
    floor: { base: '#4a5a3a', accent: '#5a6a4a', pattern: 'gradient' },
    wall: { base: '#5a4530', accent: '#6a5540' },
    water: { base: '#2a4a5a', accent: '#3a5a6a' },
    special: { base: '#5a5040', accent: '#6a6050' },
  },
  mountain: {
    floor: { base: '#4a4a50', accent: '#5a5a60', pattern: 'noise' },
    wall: { base: '#3a3a40', accent: '#4a4a50' },
    water: { base: '#3a5a6a', accent: '#4a6a7a' },
    special: { base: '#5a5a55', accent: '#6a6a65' },
  },
  coast: {
    floor: { base: '#5a5a4a', accent: '#6a6a5a', pattern: 'gradient' },
    wall: { base: '#4a4a3a', accent: '#5a5a4a' },
    water: { base: '#2a5a7a', accent: '#3a6a8a' },
    special: { base: '#6a5a4a', accent: '#7a6a5a' },
  },
};

const TERRAIN_WALKABLE = ["floor", "door", "stairs"];

function DiceRollOverlay({ roll, onComplete }: { roll: DiceRoll | null; onComplete: () => void }) {
  const [visible, setVisible] = useState(false);
  const [showResult, setShowResult] = useState(false);

  useEffect(() => {
    if (roll) {
      setVisible(true);
      setShowResult(false);
      const timer = setTimeout(() => {
        setShowResult(true);
        const hideTimer = setTimeout(() => {
          setVisible(false);
          onComplete();
        }, 2000);
        return () => clearTimeout(hideTimer);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [roll, onComplete]);

  if (!visible || !roll) return null;

  return (
    <div className="fixed top-8 left-8 z-50 animate-in fade-in slide-in-from-top-4 duration-500">
      <div className="relative w-32 h-32">
        <div 
          className={`w-full h-full rounded-full bg-gradient-to-br from-purple-900 to-indigo-900 border-4 flex items-center justify-center
            ${roll.criticalHit ? 'border-yellow-400 shadow-lg shadow-yellow-400/50' : 
              roll.criticalMiss ? 'border-red-500 shadow-lg shadow-red-500/50' : 
              'border-purple-400 shadow-lg shadow-purple-400/30'}
            ${!showResult ? 'animate-pulse' : ''}
          `}
        >
          {!showResult ? (
            <div className="text-4xl animate-spin">🎲</div>
          ) : (
            <div className="text-center">
              <div className={`text-4xl font-bold ${
                roll.criticalHit ? 'text-yellow-400' : 
                roll.criticalMiss ? 'text-red-400' : 'text-white'
              }`}>
                {roll.total}
              </div>
              <div className="text-xs text-purple-300 mt-1">{roll.dice}</div>
              {roll.modifier !== 0 && (
                <div className="text-xs text-purple-400">
                  {roll.modifier > 0 ? '+' : ''}{roll.modifier}
                </div>
              )}
            </div>
          )}
        </div>
        {showResult && roll.criticalHit && (
          <div className="absolute -top-2 -right-2 bg-yellow-400 text-yellow-900 px-2 py-1 rounded text-xs font-bold animate-bounce">
            CRIT!
          </div>
        )}
        {showResult && roll.criticalMiss && (
          <div className="absolute -top-2 -right-2 bg-red-500 text-white px-2 py-1 rounded text-xs font-bold">
            MISS!
          </div>
        )}
      </div>
    </div>
  );
}

function CombatRollOverlay({ 
  rolls, 
  weaponInfo,
  onComplete 
}: { 
  rolls: DiceRoll[] | null; 
  weaponInfo: { name: string; damageDice: string; damageType: string } | null;
  onComplete: () => void;
}) {
  const [visible, setVisible] = useState(false);
  const [phase, setPhase] = useState<'rolling' | 'attack' | 'damage' | 'done'>('rolling');

  useEffect(() => {
    if (rolls && rolls.length > 0) {
      setVisible(true);
      setPhase('rolling');
      
      const timer1 = setTimeout(() => setPhase('attack'), 800);
      const timer2 = setTimeout(() => {
        if (rolls.length > 1) {
          setPhase('damage');
        } else {
          setPhase('done');
        }
      }, 2000);
      const timer3 = setTimeout(() => setPhase('done'), 3200);
      const timer4 = setTimeout(() => {
        setVisible(false);
        onComplete();
      }, 4500);
      
      return () => {
        clearTimeout(timer1);
        clearTimeout(timer2);
        clearTimeout(timer3);
        clearTimeout(timer4);
      };
    }
  }, [rolls, onComplete]);

  if (!visible || !rolls || rolls.length === 0) return null;

  const attackRoll = rolls.find(r => r.type === 'attack');
  const damageRoll = rolls.find(r => r.type === 'damage');
  const isHit = attackRoll && !attackRoll.criticalMiss && (attackRoll.criticalHit || damageRoll);
  const isCrit = attackRoll?.criticalHit;
  const isMiss = attackRoll?.criticalMiss || (!attackRoll?.criticalHit && !damageRoll);

  return (
    <div className="fixed top-20 left-4 z-50 animate-in fade-in slide-in-from-left-4 duration-300" data-testid="combat-roll-overlay">
      <div className="bg-gradient-to-br from-gray-900 to-gray-950 border-2 border-amber-600/50 rounded-lg p-4 shadow-2xl shadow-black/50 min-w-[280px]">
        {weaponInfo && (
          <div className="text-center mb-3 pb-2 border-b border-gray-700">
            <div className="text-amber-400 font-display text-lg">{weaponInfo.name}</div>
            <div className="text-gray-400 text-xs">{weaponInfo.damageDice} {weaponInfo.damageType}</div>
          </div>
        )}
        
        <div className="space-y-3">
          <div className={`flex items-center gap-3 p-2 rounded transition-all duration-300 ${
            phase === 'rolling' ? 'bg-purple-900/50 animate-pulse' :
            phase === 'attack' || phase === 'damage' || phase === 'done' ? 
              (isCrit ? 'bg-yellow-900/30 border border-yellow-500' : 
               isMiss ? 'bg-red-900/30 border border-red-500' : 
               'bg-green-900/30 border border-green-600') : 'bg-gray-800/50'
          }`}>
            <div className="w-12 h-12 rounded-lg bg-gradient-to-br from-purple-800 to-indigo-900 flex items-center justify-center border-2 border-purple-500">
              {phase === 'rolling' ? (
                <span className="text-2xl animate-spin">🎲</span>
              ) : (
                <span className={`text-2xl font-bold ${
                  isCrit ? 'text-yellow-400' : isMiss ? 'text-red-400' : 'text-white'
                }`}>
                  {attackRoll?.rolls[0] || '?'}
                </span>
              )}
            </div>
            <div className="flex-1">
              <div className="text-gray-400 text-xs uppercase">Attack Roll</div>
              {phase !== 'rolling' && attackRoll && (
                <div className="text-white font-medium">
                  <span className="text-purple-300">[{attackRoll.rolls[0]}]</span>
                  <span className="text-gray-400">+{attackRoll.modifier}</span>
                  <span className="text-white">=</span>
                  <span className={`font-bold ${isCrit ? 'text-yellow-400' : isMiss ? 'text-red-400' : 'text-green-400'}`}>
                    {attackRoll.total}
                  </span>
                </div>
              )}
            </div>
            {phase !== 'rolling' && (
              <div className={`px-2 py-1 rounded text-xs font-bold ${
                isCrit ? 'bg-yellow-500 text-yellow-900' : 
                isMiss ? 'bg-red-600 text-white' : 
                'bg-green-600 text-white'
              }`}>
                {isCrit ? 'CRIT!' : isMiss ? 'MISS' : 'HIT'}
              </div>
            )}
          </div>
          
          {damageRoll && (phase === 'damage' || phase === 'done') && (
            <div className={`flex items-center gap-3 p-2 rounded transition-all duration-300 ${
              phase === 'damage' ? 'bg-red-900/30 animate-pulse' : 'bg-red-900/20 border border-red-600/50'
            }`}>
              <div className="w-12 h-12 rounded-lg bg-gradient-to-br from-red-800 to-orange-900 flex items-center justify-center border-2 border-red-500">
                <span className="text-2xl font-bold text-red-200">
                  {damageRoll.total}
                </span>
              </div>
              <div className="flex-1">
                <div className="text-gray-400 text-xs uppercase">Damage</div>
                <div className="text-white font-medium">
                  <span className="text-red-300">[{damageRoll.rolls.join('+')}]</span>
                  {damageRoll.modifier !== 0 && (
                    <>
                      <span className="text-gray-400">{damageRoll.modifier > 0 ? '+' : ''}{damageRoll.modifier}</span>
                    </>
                  )}
                  <span className="text-white">=</span>
                  <span className="font-bold text-red-400">{damageRoll.total}</span>
                  {isCrit && <span className="text-yellow-400 ml-1">(x2)</span>}
                </div>
              </div>
              {weaponInfo && (
                <div className="text-xs text-red-300 capitalize">
                  {weaponInfo.damageType}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SoloHexGrid({ 
  map, 
  playerPosition,
  onHexClick,
  selectedHex
}: { 
  map: SoloMap;
  playerPosition: { q: number; r: number };
  onHexClick: (q: number, r: number) => void;
  selectedHex: { q: number; r: number } | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [hoverHex, setHoverHex] = useState<{ q: number; r: number } | null>(null);
  const [camera, setCamera] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [dragStartCamera, setDragStartCamera] = useState({ x: 0, y: 0 });

  const HEX_SIZE = 40;
  const CANVAS_WIDTH = 1400;
  const CANVAS_HEIGHT = 900;

  const environment = (map as any).environment || 'dungeon';
  const textures = ENVIRONMENT_TEXTURES[environment] || ENVIRONMENT_TEXTURES.dungeon;

  const hexToPixel = (q: number, r: number) => {
    const x = HEX_SIZE * (Math.sqrt(3) * q + Math.sqrt(3)/2 * r);
    const y = HEX_SIZE * (3/2 * r);
    return { x: x + camera.x, y: y + camera.y };
  };

  const pixelToHex = (screenX: number, screenY: number) => {
    const x = screenX - camera.x;
    const y = screenY - camera.y;
    const q = (Math.sqrt(3)/3 * x - 1/3 * y) / HEX_SIZE;
    const r = (2/3 * y) / HEX_SIZE;
    return roundHex(q, r);
  };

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

  const isRevealed = (q: number, r: number) => {
    const fogState = map.fogState as Array<{ q: number; r: number }>;
    return fogState.some(f => f.q === q && f.r === r);
  };

  const getTerrainColor = (terrain: string, cellQ: number, cellR: number): string => {
    const seed = (cellQ * 7 + cellR * 13) % 100;
    
    if (terrain === 'wall') {
      return seed < 50 ? textures.wall.base : textures.wall.accent;
    } else if (terrain === 'water') {
      return seed < 50 ? textures.water.base : textures.water.accent;
    } else if (terrain === 'door' || terrain === 'stairs') {
      return seed < 50 ? textures.special.base : textures.special.accent;
    } else if (terrain === 'lava') {
      return seed < 30 ? '#ff4500' : seed < 60 ? '#ff6600' : '#cc3300';
    } else if (terrain === 'pit') {
      return '#050508';
    } else {
      if (textures.floor.pattern === 'noise') {
        const variation = (seed % 20) - 10;
        const baseColor = textures.floor.base;
        return adjustBrightness(baseColor, variation);
      } else if (textures.floor.pattern === 'gradient') {
        return seed < 40 ? textures.floor.base : seed < 70 ? textures.floor.accent : blendColors(textures.floor.base, textures.floor.accent, 0.5);
      }
      return textures.floor.base;
    }
  };

  const adjustBrightness = (hex: string, percent: number): string => {
    const num = parseInt(hex.replace('#', ''), 16);
    const r = Math.min(255, Math.max(0, (num >> 16) + percent));
    const g = Math.min(255, Math.max(0, ((num >> 8) & 0x00FF) + percent));
    const b = Math.min(255, Math.max(0, (num & 0x0000FF) + percent));
    return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
  };

  const blendColors = (color1: string, color2: string, ratio: number): string => {
    const num1 = parseInt(color1.replace('#', ''), 16);
    const num2 = parseInt(color2.replace('#', ''), 16);
    const r = Math.round((num1 >> 16) * (1 - ratio) + (num2 >> 16) * ratio);
    const g = Math.round(((num1 >> 8) & 0xFF) * (1 - ratio) + ((num2 >> 8) & 0xFF) * ratio);
    const b = Math.round((num1 & 0xFF) * (1 - ratio) + (num2 & 0xFF) * ratio);
    return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
  };

  useEffect(() => {
    const playerPixel = {
      x: HEX_SIZE * (Math.sqrt(3) * playerPosition.q + Math.sqrt(3)/2 * playerPosition.r),
      y: HEX_SIZE * (3/2 * playerPosition.r)
    };
    setCamera({
      x: CANVAS_WIDTH / 2 - playerPixel.x,
      y: CANVAS_HEIGHT / 2 - playerPixel.y
    });
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const layout = map.layout as HexCell[];

    ctx.fillStyle = '#050508';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    layout.forEach(cell => {
      const { x, y } = hexToPixel(cell.q, cell.r);
      
      if (x < -HEX_SIZE * 2 || x > CANVAS_WIDTH + HEX_SIZE * 2 || 
          y < -HEX_SIZE * 2 || y > CANVAS_HEIGHT + HEX_SIZE * 2) {
        return;
      }

      const revealed = isRevealed(cell.q, cell.r);
      
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const angle = 2 * Math.PI / 6 * (i + 0.5);
        const px = x + HEX_SIZE * Math.cos(angle);
        const py = y + HEX_SIZE * Math.sin(angle);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();

      if (!revealed) {
        ctx.fillStyle = '#08080c';
        ctx.fill();
        ctx.strokeStyle = '#121218';
        ctx.lineWidth = 1;
        ctx.stroke();
        return;
      }

      ctx.fillStyle = getTerrainColor(cell.terrain, cell.q, cell.r);
      ctx.fill();

      if (cell.terrain === 'water') {
        const waveOffset = (Date.now() / 1000 + cell.q * 0.5 + cell.r * 0.3) % 1;
        ctx.globalAlpha = 0.15 + Math.sin(waveOffset * Math.PI * 2) * 0.1;
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      
      const feature = cell.feature as TerrainFeature | undefined;
      if (feature && feature !== 'none') {
        const featureProps = TERRAIN_FEATURE_REGISTRY[feature];
        if (featureProps) {
          const variant = cell.textureVariant || 0;
          
          ctx.save();
          
          if (featureProps.blocksVision) {
            ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
            ctx.shadowBlur = 8;
            ctx.shadowOffsetX = 3;
            ctx.shadowOffsetY = 3;
          }
          
          const featureColor = featureProps.color;
          const featureSize = HEX_SIZE * (featureProps.blocksVision ? 0.65 : 0.45);
          
          if (feature === 'rocks' || feature === 'boulder') {
            const numRocks = feature === 'boulder' ? 1 : 2 + (variant % 2);
            for (let i = 0; i < numRocks; i++) {
              const angle = (i * 2 * Math.PI / numRocks) + (variant * 0.3);
              const dist = feature === 'boulder' ? 0 : HEX_SIZE * 0.2;
              const rx = x + Math.cos(angle) * dist;
              const ry = y + Math.sin(angle) * dist;
              const size = featureSize * (feature === 'boulder' ? 1 : 0.5 + (variant % 3) * 0.1);
              
              ctx.beginPath();
              ctx.ellipse(rx, ry, size, size * 0.8, variant * 0.2, 0, Math.PI * 2);
              ctx.fillStyle = adjustBrightness(featureColor, (variant % 20) - 10);
              ctx.fill();
              ctx.strokeStyle = adjustBrightness(featureColor, -20);
              ctx.lineWidth = 1;
              ctx.stroke();
            }
          } else if (feature === 'tree' || feature === 'dense_trees') {
            const numTrees = feature === 'dense_trees' ? 3 : 1;
            for (let i = 0; i < numTrees; i++) {
              const angle = (i * 2 * Math.PI / numTrees) + (variant * 0.5);
              const dist = feature === 'dense_trees' ? HEX_SIZE * 0.15 : 0;
              const tx = x + Math.cos(angle) * dist;
              const ty = y + Math.sin(angle) * dist;
              
              ctx.beginPath();
              ctx.moveTo(tx, ty - featureSize);
              ctx.lineTo(tx - featureSize * 0.6, ty + featureSize * 0.3);
              ctx.lineTo(tx + featureSize * 0.6, ty + featureSize * 0.3);
              ctx.closePath();
              ctx.fillStyle = adjustBrightness(featureColor, (variant % 15) - 7);
              ctx.fill();
              
              ctx.fillStyle = '#3a2a1a';
              ctx.fillRect(tx - 3, ty + featureSize * 0.3, 6, featureSize * 0.3);
            }
          } else if (feature === 'pillar' || feature === 'stalagmite') {
            ctx.beginPath();
            ctx.moveTo(x, y - featureSize);
            ctx.lineTo(x - featureSize * 0.4, y + featureSize * 0.5);
            ctx.lineTo(x + featureSize * 0.4, y + featureSize * 0.5);
            ctx.closePath();
            ctx.fillStyle = featureColor;
            ctx.fill();
            ctx.strokeStyle = adjustBrightness(featureColor, -15);
            ctx.lineWidth = 1;
            ctx.stroke();
          } else if (feature === 'statue') {
            ctx.beginPath();
            ctx.arc(x, y - featureSize * 0.3, featureSize * 0.35, 0, Math.PI * 2);
            ctx.fillStyle = featureColor;
            ctx.fill();
            ctx.fillRect(x - featureSize * 0.2, y - featureSize * 0.1, featureSize * 0.4, featureSize * 0.7);
          } else if (feature === 'rubble' || feature === 'crates' || feature === 'barrel') {
            const numPieces = feature === 'rubble' ? 4 : (feature === 'crates' ? 2 : 1);
            for (let i = 0; i < numPieces; i++) {
              const px = x + (Math.random() - 0.5) * featureSize;
              const py = y + (Math.random() - 0.5) * featureSize;
              const size = featureSize * (0.3 + Math.random() * 0.2);
              ctx.fillStyle = adjustBrightness(featureColor, (variant * 5) - 10);
              ctx.fillRect(px - size/2, py - size/2, size, size);
            }
          } else if (feature === 'mushrooms') {
            for (let i = 0; i < 3; i++) {
              const angle = (i * 2 * Math.PI / 3) + variant * 0.4;
              const dist = HEX_SIZE * 0.2;
              const mx = x + Math.cos(angle) * dist;
              const my = y + Math.sin(angle) * dist;
              ctx.fillStyle = '#4a3030';
              ctx.fillRect(mx - 2, my, 4, featureSize * 0.4);
              ctx.beginPath();
              ctx.arc(mx, my, featureSize * 0.25, Math.PI, 0);
              ctx.fillStyle = adjustBrightness('#8a5a6a', variant * 3);
              ctx.fill();
            }
          } else if (feature === 'campfire') {
            ctx.beginPath();
            ctx.arc(x, y, featureSize * 0.4, 0, Math.PI * 2);
            ctx.fillStyle = '#3a2a1a';
            ctx.fill();
            ctx.font = `${Math.floor(featureSize)}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('🔥', x, y);
          } else {
            ctx.font = `${Math.floor(featureSize * 1.2)}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(featureProps.emoji, x, y);
          }
          
          ctx.restore();
          
          if (cell.cover && cell.cover !== 'none') {
            ctx.save();
            ctx.font = 'bold 10px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const coverIcon = cell.cover === 'half' ? '½' : cell.cover === 'threeQuarters' ? '¾' : '▮';
            const coverColor = cell.cover === 'full' ? '#ff6666' : cell.cover === 'threeQuarters' ? '#ffaa44' : '#88cc44';
            ctx.fillStyle = 'rgba(0,0,0,0.7)';
            ctx.beginPath();
            ctx.arc(x + HEX_SIZE * 0.3, y - HEX_SIZE * 0.3, 8, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = coverColor;
            ctx.fillText(coverIcon, x + HEX_SIZE * 0.3, y - HEX_SIZE * 0.3);
            ctx.restore();
          }
          
          if (cell.blocksVision) {
            ctx.save();
            ctx.strokeStyle = 'rgba(100, 50, 50, 0.4)';
            ctx.lineWidth = 2;
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            for (let i = 0; i < 6; i++) {
              const angle = 2 * Math.PI / 6 * (i + 0.5);
              const px = x + (HEX_SIZE - 3) * Math.cos(angle);
              const py = y + (HEX_SIZE - 3) * Math.sin(angle);
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      if (hoverHex && hoverHex.q === cell.q && hoverHex.r === cell.r) {
        ctx.fillStyle = cell.walkable ? 'rgba(255, 215, 0, 0.35)' : 'rgba(255, 50, 50, 0.35)';
        ctx.fill();
      }

      if (selectedHex && selectedHex.q === cell.q && selectedHex.r === cell.r) {
        ctx.fillStyle = 'rgba(50, 255, 100, 0.45)';
        ctx.fill();
        ctx.strokeStyle = '#50ff70';
        ctx.lineWidth = 3;
        ctx.stroke();
      } else {
        const borderBrightness = revealed ? 0.2 : 0.05;
        ctx.strokeStyle = `rgba(255, 255, 255, ${borderBrightness})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      if (cell.terrain === 'wall' && revealed && !cell.feature) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.beginPath();
        ctx.arc(x, y + 2, HEX_SIZE * 0.2, 0, Math.PI * 2);
        ctx.fill();
      }

      if (cell.contents === 'treasure') {
        ctx.save();
        ctx.shadowColor = '#ffd700';
        ctx.shadowBlur = 10;
        ctx.font = '20px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('💎', x, y);
        ctx.restore();
      } else if (cell.contents === 'monster_spawn') {
        ctx.save();
        ctx.shadowColor = '#ff4444';
        ctx.shadowBlur = 8;
        ctx.font = '20px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('⚔️', x, y);
        ctx.restore();
      } else if (cell.contents === 'rest_area') {
        ctx.save();
        ctx.shadowColor = '#4488ff';
        ctx.shadowBlur = 8;
        ctx.font = '18px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🏕️', x, y);
        ctx.restore();
      } else if (cell.contents === 'zone_exit') {
        // Draw zone exit portal
        ctx.save();
        ctx.shadowColor = '#00ffaa';
        ctx.shadowBlur = 15;
        
        // Draw swirling portal effect
        const time = Date.now() / 1000;
        ctx.beginPath();
        ctx.arc(x, y, HEX_SIZE * 0.5, 0, Math.PI * 2);
        const portalGrad = ctx.createRadialGradient(x, y, 0, x, y, HEX_SIZE * 0.5);
        portalGrad.addColorStop(0, 'rgba(0, 255, 170, 0.9)');
        portalGrad.addColorStop(0.5, 'rgba(0, 200, 150, 0.6)');
        portalGrad.addColorStop(1, 'rgba(0, 100, 80, 0.3)');
        ctx.fillStyle = portalGrad;
        ctx.fill();
        
        // Draw portal icon
        ctx.font = '22px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🌀', x, y);
        ctx.restore();
      } else if (cell.contents === 'objective') {
        // Draw objective marker with pulsing effect
        ctx.save();
        const pulseTime = Date.now() / 500;
        const pulseScale = 1 + Math.sin(pulseTime) * 0.1;
        
        // Glowing ring effect
        ctx.shadowColor = '#ff6600';
        ctx.shadowBlur = 20;
        
        // Draw objective glow
        ctx.beginPath();
        ctx.arc(x, y, HEX_SIZE * 0.55 * pulseScale, 0, Math.PI * 2);
        const objGrad = ctx.createRadialGradient(x, y, 0, x, y, HEX_SIZE * 0.55);
        objGrad.addColorStop(0, 'rgba(255, 200, 50, 0.95)');
        objGrad.addColorStop(0.5, 'rgba(255, 150, 0, 0.7)');
        objGrad.addColorStop(1, 'rgba(200, 100, 0, 0.4)');
        ctx.fillStyle = objGrad;
        ctx.fill();
        
        // Draw star icon for objective
        ctx.font = '24px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('⭐', x, y);
        ctx.restore();
      }
    });

    const playerPos = hexToPixel(playerPosition.q, playerPosition.r);
    
    ctx.save();
    ctx.shadowColor = '#4CAF50';
    ctx.shadowBlur = 15;
    
    ctx.beginPath();
    ctx.arc(playerPos.x, playerPos.y, HEX_SIZE * 0.55, 0, 2 * Math.PI);
    const gradient = ctx.createRadialGradient(
      playerPos.x - 5, playerPos.y - 5, 0,
      playerPos.x, playerPos.y, HEX_SIZE * 0.55
    );
    gradient.addColorStop(0, '#6AE66A');
    gradient.addColorStop(0.7, '#4CAF50');
    gradient.addColorStop(1, '#388E3C');
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.stroke();
    
    ctx.restore();

    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⚔', playerPos.x, playerPos.y);

  }, [map, playerPosition, hoverHex, selectedHex, camera, environment]);

  const getCanvasCoords = (e: React.PointerEvent | React.WheelEvent) => {
    const canvas = canvasRef.current;
    const rect = canvas?.getBoundingClientRect();
    if (!canvas || !rect) return null;
    
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;
    
    return { x, y, scaleX, scaleY };
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button === 0 || e.button === 1) {
      setIsDragging(true);
      setDragStart({ x: e.clientX, y: e.clientY });
      setDragStartCamera({ ...camera });
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const coords = getCanvasCoords(e);
    if (!coords) return;
    
    if (isDragging) {
      const dx = (e.clientX - dragStart.x) * coords.scaleX;
      const dy = (e.clientY - dragStart.y) * coords.scaleY;
      setCamera({
        x: dragStartCamera.x + dx,
        y: dragStartCamera.y + dy
      });
    } else {
      setHoverHex(pixelToHex(coords.x, coords.y));
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    const wasDragging = isDragging;
    const coords = getCanvasCoords(e);
    const dragDistance = Math.sqrt(
      Math.pow(e.clientX - dragStart.x, 2) + 
      Math.pow(e.clientY - dragStart.y, 2)
    );
    
    setIsDragging(false);
    (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    
    if ((!wasDragging || dragDistance < 5) && coords) {
      const hex = pixelToHex(coords.x, coords.y);
      onHexClick(hex.q, hex.r);
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const coords = getCanvasCoords(e);
    if (!coords) return;
    
    setCamera(prev => ({
      x: prev.x - e.deltaX * coords.scaleX,
      y: prev.y - e.deltaY * coords.scaleY
    }));
  };

  const centerOnPlayer = () => {
    const playerPixel = {
      x: HEX_SIZE * (Math.sqrt(3) * playerPosition.q + Math.sqrt(3)/2 * playerPosition.r),
      y: HEX_SIZE * (3/2 * playerPosition.r)
    };
    setCamera({
      x: CANVAS_WIDTH / 2 - playerPixel.x,
      y: CANVAS_HEIGHT / 2 - playerPixel.y
    });
  };

  return (
    <div ref={containerRef} className="relative">
      <canvas
        ref={canvasRef}
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        className={`rounded-xl shadow-2xl border border-gray-700 ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
        style={{ 
          background: '#050508',
          maxWidth: '100%',
          height: 'auto'
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => { setIsDragging(false); setHoverHex(null); }}
        onWheel={handleWheel}
        data-testid="solo-hex-grid"
      />
      <div className="absolute top-3 left-3 flex gap-2">
        <Badge className="bg-gray-900/90 text-amber-300 border-amber-600/50 text-xs px-2 py-1">
          {environment.charAt(0).toUpperCase() + environment.slice(1)}
        </Badge>
      </div>
      <div className="absolute top-3 right-3 flex gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={centerOnPlayer}
          className="bg-gray-900/90 border-amber-600/50 text-amber-300 hover:bg-amber-900/50 text-xs px-2 py-1"
          title="Center on player"
        >
          <Target className="w-4 h-4 mr-1" /> Center
        </Button>
      </div>
      <div className="absolute bottom-3 left-3 text-xs text-gray-400 bg-gray-900/80 px-2 py-1 rounded">
        Drag to pan • Click hex to move
      </div>
    </div>
  );
}

function ActionBar({ 
  character, 
  onUseAbility,
  onCastSpell,
  isActionPending
}: { 
  character: Character;
  onUseAbility: (ability: any) => void;
  onCastSpell: (spellName: string) => void;
  isActionPending: boolean;
}) {
  const [showSpells, setShowSpells] = useState(false);
  const classLower = character.class?.toLowerCase() || '';
  const classAbilities = getClassAbilities(
    classLower, 
    character.level, 
    character.subclass || undefined,
    character.race || undefined,
    character.subrace || undefined
  );
  const isCaster = ['wizard', 'sorcerer', 'cleric', 'druid', 'bard', 'warlock', 'paladin', 'ranger'].includes(classLower);

  return (
    <>
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40">
        <div className="flex items-center gap-2 p-3 bg-gradient-to-b from-gray-800 to-gray-900 rounded-xl border-2 border-amber-600/50 shadow-2xl">
          {classAbilities.map((ability, idx) => (
            <button
              key={ability.id}
              onClick={() => onUseAbility(ability)}
              disabled={isActionPending}
              className={`
                w-14 h-14 rounded-lg border-2 flex flex-col items-center justify-center
                transition-all duration-200 hover:scale-110 hover:brightness-125
                ${ability.type === 'attack' ? 'bg-red-900/80 border-red-500' : 
                  ability.type === 'spell' ? 'bg-purple-900/80 border-purple-500' : 
                  ability.type === 'heal' ? 'bg-green-900/80 border-green-500' :
                  'bg-blue-900/80 border-blue-500'}
                ${isActionPending ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
              `}
              title={`${ability.name}\n${ability.description}`}
              data-testid={`action-slot-${idx}`}
            >
              <span className="text-lg">{ability.icon}</span>
              <span className="text-[10px] text-white/80 mt-0.5 truncate w-full text-center px-1">
                {idx + 1}
              </span>
            </button>
          ))}
          
          {/* Spells Button for Casters */}
          {isCaster && (
            <>
              <div className="w-px h-12 bg-amber-600/50 mx-1" />
              <button
                onClick={() => setShowSpells(!showSpells)}
                disabled={isActionPending}
                className={`
                  w-14 h-14 rounded-lg border-2 flex flex-col items-center justify-center
                  transition-all duration-200 hover:scale-110 hover:brightness-125
                  bg-purple-900/80 border-purple-500
                  ${showSpells ? 'ring-2 ring-purple-400' : ''}
                  ${isActionPending ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
                `}
                title="Open Spellbook"
                data-testid="exploration-spells-button"
              >
                <Sparkles className="w-5 h-5 text-purple-300" />
                <span className="text-[10px] text-white/80 mt-0.5">Spells</span>
              </button>
            </>
          )}
          
          <div className="w-px h-12 bg-amber-600/50 mx-2" />
          <div className="text-xs text-amber-200/60 max-w-20 text-center">
            Press 1-6<br/>to use
          </div>
        </div>
      </div>
      
      {/* Exploration Spell Panel */}
      {showSpells && (
        <ExplorationSpellPanel
          character={character}
          onCast={(spell) => {
            onCastSpell(typeof spell === 'string' ? spell : spell.name);
            setShowSpells(false);
          }}
          onClose={() => setShowSpells(false)}
          isPending={isActionPending}
        />
      )}
    </>
  );
}

function ExplorationSpellPanel({
  character,
  onCast,
  onClose,
  isPending
}: {
  character: Character;
  onCast: (spell: any) => void;
  onClose: () => void;
  isPending: boolean;
}) {
  const [activeLevel, setActiveLevel] = useState<number>(0);
  const spellsData = (character.spells as any) || {};
  const classLower = character.class?.toLowerCase() || '';
  const isCaster = ['wizard', 'sorcerer', 'cleric', 'druid', 'bard', 'warlock', 'paladin', 'ranger'].includes(classLower);
  
  const KNOWN_CANTRIPS = [
    'acid splash', 'blade ward', 'booming blade', 'chill touch', 'create bonfire', 
    'dancing lights', 'eldritch blast', 'fire bolt', 'friends', 'frostbite',
    'green-flame blade', 'guidance', 'gust', 'infestation', 'light', 'lightning lure',
    'mage hand', 'magic stone', 'mending', 'message', 'minor illusion', 'mold earth',
    'poison spray', 'prestidigitation', 'primal savagery', 'produce flame', 'ray of frost',
    'resistance', 'sacred flame', 'shape water', 'shillelagh', 'shocking grasp',
    'spare the dying', 'sword burst', 'thaumaturgy', 'thorn whip', 'thunderclap',
    'toll the dead', 'true strike', 'vicious mockery', 'word of radiance'
  ];
  
  let rawCantrips = spellsData.cantripsKnown || spellsData.cantrips || [];
  let rawKnownSpells = spellsData.known || [];
  const preparedSpellIds = spellsData.prepared || [];
  const spellSlotsMax = spellsData.slotsMax || {};
  const spellSlotsUsed = spellsData.slotsUsed || {};
  
  if (rawCantrips.length === 0 && rawKnownSpells.length === 0 && preparedSpellIds.length > 0) {
    rawCantrips = preparedSpellIds.filter((spell: any) => {
      const name = (typeof spell === 'string' ? spell : spell.name || '').toLowerCase();
      return KNOWN_CANTRIPS.some(cantrip => name.includes(cantrip) || cantrip.includes(name));
    });
    rawKnownSpells = preparedSpellIds.filter((spell: any) => {
      const name = (typeof spell === 'string' ? spell : spell.name || '').toLowerCase();
      return !KNOWN_CANTRIPS.some(cantrip => name.includes(cantrip) || cantrip.includes(name));
    });
  }
  
  // Common cantrip/spell data for tooltips when stored as strings
  const SPELL_DATA: Record<string, { damage?: string; damageType?: string; description: string; range?: string; school?: string }> = {
    'fire bolt': { damage: '1d10', damageType: 'fire', description: 'Hurl a mote of fire at a creature. On hit, target takes fire damage.', range: '120 feet', school: 'Evocation' },
    'ray of frost': { damage: '1d8', damageType: 'cold', description: 'A frigid beam strikes a creature. On hit, it takes cold damage and speed is reduced by 10 feet.', range: '60 feet', school: 'Evocation' },
    'eldritch blast': { damage: '1d10', damageType: 'force', description: 'A beam of crackling energy streaks toward a creature. On hit, target takes force damage.', range: '120 feet', school: 'Evocation' },
    'sacred flame': { damage: '1d8', damageType: 'radiant', description: 'Flame-like radiance descends on a creature. Target must succeed on DEX save or take radiant damage.', range: '60 feet', school: 'Evocation' },
    'toll the dead': { damage: '1d8/1d12', damageType: 'necrotic', description: 'You point at one creature you can see. Target must succeed on WIS save or take necrotic damage (d12 if already damaged).', range: '60 feet', school: 'Necromancy' },
    'chill touch': { damage: '1d8', damageType: 'necrotic', description: 'A ghostly hand grasps at a creature. On hit, target takes necrotic damage and cannot regain HP until your next turn.', range: '120 feet', school: 'Necromancy' },
    'shocking grasp': { damage: '1d8', damageType: 'lightning', description: 'Lightning springs from your hand. On hit, target takes lightning damage and cannot take reactions.', range: 'Touch', school: 'Evocation' },
    'poison spray': { damage: '1d12', damageType: 'poison', description: 'A puff of noxious gas. Target must succeed on CON save or take poison damage.', range: '10 feet', school: 'Conjuration' },
    'acid splash': { damage: '1d6', damageType: 'acid', description: 'A bubble of acid hurls toward creatures. Target must succeed on DEX save or take acid damage.', range: '60 feet', school: 'Conjuration' },
    'produce flame': { damage: '1d8', damageType: 'fire', description: 'A flame appears in your hand. You can hurl it at a creature dealing fire damage.', range: '30 feet', school: 'Conjuration' },
    'vicious mockery': { damage: '1d4', damageType: 'psychic', description: 'You unleash insults laced with enchantment. Target must succeed on WIS save or take psychic damage and have disadvantage on next attack.', range: '60 feet', school: 'Enchantment' },
    'thorn whip': { damage: '1d6', damageType: 'piercing', description: 'You create a vine-like whip. On hit, target takes piercing damage and is pulled 10 feet closer.', range: '30 feet', school: 'Transmutation' },
    'word of radiance': { damage: '1d6', damageType: 'radiant', description: 'Burning radiance erupts from you. Each creature within range must succeed on CON save or take radiant damage.', range: '5 feet', school: 'Evocation' },
    'frostbite': { damage: '1d6', damageType: 'cold', description: 'You cause numbing frost to form. Target must succeed on CON save or take cold damage and have disadvantage on next weapon attack.', range: '60 feet', school: 'Evocation' },
    'thunderclap': { damage: '1d6', damageType: 'thunder', description: 'Each creature in range must succeed on CON save or take thunder damage.', range: '5 feet', school: 'Evocation' },
    'primal savagery': { damage: '1d10', damageType: 'acid', description: 'Your teeth or fingernails become sharp. Make a melee spell attack dealing acid damage.', range: 'Self', school: 'Transmutation' },
    'guidance': { description: 'Touch a willing creature. Once before the spell ends, they can add 1d4 to one ability check.', range: 'Touch', school: 'Divination' },
    'resistance': { description: 'Touch a willing creature. Once before the spell ends, they can add 1d4 to one saving throw.', range: 'Touch', school: 'Abjuration' },
    'light': { description: 'You touch an object. It sheds bright light in a 20-foot radius for 1 hour.', range: 'Touch', school: 'Evocation' },
    'mage hand': { description: 'A spectral hand appears that can manipulate objects, open containers, or perform simple tasks.', range: '30 feet', school: 'Conjuration' },
    'prestidigitation': { description: 'Create minor magical effects: clean/soil an object, light/snuff a flame, create trinkets, etc.', range: '10 feet', school: 'Transmutation' },
    'thaumaturgy': { description: 'Manifest minor divine wonders: boom your voice, cause flames to flicker, make ground tremble.', range: '30 feet', school: 'Transmutation' },
    'druidcraft': { description: 'Create minor natural effects: predict weather, make flower bloom, create sensory effects.', range: '30 feet', school: 'Transmutation' },
    'minor illusion': { description: 'Create a sound or image of an object. Investigation check to determine illusion.', range: '30 feet', school: 'Illusion' },
    'dancing lights': { description: 'Create up to four torch-sized lights that move as you direct them.', range: '120 feet', school: 'Evocation' },
    'spare the dying': { description: 'Touch a living creature at 0 HP. It becomes stable.', range: 'Touch', school: 'Necromancy' },
    'mending': { description: 'Repair a single break or tear in an object you touch.', range: 'Touch', school: 'Transmutation' },
    'message': { description: 'Whisper a message to a creature within range. They can reply in a whisper only you hear.', range: '120 feet', school: 'Transmutation' },
    'true strike': { description: 'You gain insight into the target\'s defenses. Next attack roll against target has advantage.', range: '30 feet', school: 'Divination' },
    'blade ward': { description: 'You gain resistance to bludgeoning, piercing, and slashing damage from weapon attacks.', range: 'Self', school: 'Abjuration' },
    'friends': { description: 'You have advantage on Charisma checks against one creature that isn\'t hostile.', range: 'Self', school: 'Enchantment' },
    'shillelagh': { damage: '1d8', damageType: 'bludgeoning', description: 'Your club or quarterstaff becomes magical, uses your spellcasting ability for attacks.', range: 'Touch', school: 'Transmutation' },
    'magic stone': { damage: '1d6', damageType: 'bludgeoning', description: 'Touch 1-3 pebbles. They become magical ranged weapons using your spellcasting ability.', range: 'Touch', school: 'Transmutation' },
    'booming blade': { damage: '1d8', damageType: 'thunder', description: 'Make a melee attack. If target moves before your next turn, it takes thunder damage.', range: '5 feet', school: 'Evocation' },
    'green-flame blade': { damage: '1d8', damageType: 'fire', description: 'Make a melee attack. Green fire leaps to a creature within 5 feet of original target.', range: '5 feet', school: 'Evocation' },
    'sword burst': { damage: '1d6', damageType: 'force', description: 'You create a circle of spectral blades. Each creature in range must succeed on DEX save or take force damage.', range: '5 feet', school: 'Conjuration' },
    // Level 1 Spells
    'magic missile': { level: 1, damage: '3d4+3', damageType: 'force', description: 'You create three glowing darts of magical force. Each dart automatically hits and deals 1d4+1 force damage.', range: '120 feet', school: 'Evocation' },
    'burning hands': { level: 1, damage: '3d6', damageType: 'fire', description: 'A thin sheet of flames shoots from your fingertips. Each creature in a 15-foot cone must make a DEX save or take fire damage.', range: 'Self (15-foot cone)', school: 'Evocation' },
    'thunderwave': { level: 1, damage: '2d8', damageType: 'thunder', description: 'A wave of thunderous force sweeps from you. Each creature in a 15-foot cube must make a CON save or take thunder damage and be pushed 10 feet.', range: 'Self (15-foot cube)', school: 'Evocation' },
    'cure wounds': { level: 1, damage: '1d8+mod', damageType: 'healing', description: 'A creature you touch regains hit points equal to 1d8 + your spellcasting modifier.', range: 'Touch', school: 'Evocation' },
    'healing word': { level: 1, damage: '1d4+mod', damageType: 'healing', description: 'A creature of your choice that you can see regains hit points equal to 1d4 + your spellcasting modifier.', range: '60 feet', school: 'Evocation', castingTime: '1 bonus action' },
    'guiding bolt': { level: 1, damage: '4d6', damageType: 'radiant', description: 'A flash of light streaks toward a creature. On hit, it takes radiant damage and the next attack against it has advantage.', range: '120 feet', school: 'Evocation' },
    'inflict wounds': { level: 1, damage: '3d10', damageType: 'necrotic', description: 'Make a melee spell attack. On hit, the target takes 3d10 necrotic damage.', range: 'Touch', school: 'Necromancy' },
    'shield': { level: 1, description: 'An invisible barrier of magical force protects you. Until the start of your next turn, you have a +5 bonus to AC.', range: 'Self', school: 'Abjuration', castingTime: '1 reaction' },
    'mage armor': { level: 1, description: 'You touch a willing creature. Its base AC becomes 13 + its DEX modifier for 8 hours.', range: 'Touch', school: 'Abjuration' },
    'sleep': { level: 1, description: 'Roll 5d8; creatures in a 20-foot radius are affected in order of current HP, falling unconscious.', range: '90 feet', school: 'Enchantment' },
    'charm person': { level: 1, description: 'You attempt to charm a humanoid. It must make a WIS save or be charmed by you for 1 hour.', range: '30 feet', school: 'Enchantment' },
    'detect magic': { level: 1, description: 'You sense the presence of magic within 30 feet. You can see a faint aura around any visible creature or object that bears magic.', range: 'Self', school: 'Divination', concentration: true },
    'identify': { level: 1, description: 'You learn the properties of a magic item or the spells affecting a creature or object.', range: 'Touch', school: 'Divination' },
    'bless': { level: 1, description: 'You bless up to three creatures. They can add 1d4 to attack rolls and saving throws for 1 minute.', range: '30 feet', school: 'Enchantment', concentration: true },
    'bane': { level: 1, description: 'Up to three creatures must make CHA saves. On a failure, they subtract 1d4 from attack rolls and saves.', range: '30 feet', school: 'Enchantment', concentration: true },
    'faerie fire': { level: 1, description: 'Objects and creatures in a 20-foot cube are outlined in light. Attacks against affected creatures have advantage.', range: '60 feet', school: 'Evocation', concentration: true },
    'entangle': { level: 1, description: 'Grasping weeds and vines sprout in a 20-foot square. Creatures must make STR save or be restrained.', range: '90 feet', school: 'Conjuration', concentration: true },
    'fog cloud': { level: 1, description: 'You create a 20-foot-radius sphere of fog. The area is heavily obscured.', range: '120 feet', school: 'Conjuration', concentration: true },
    'chromatic orb': { level: 1, damage: '3d8', damageType: 'varies', description: 'You hurl a 4-inch sphere of energy at a creature. Choose acid, cold, fire, lightning, poison, or thunder damage.', range: '90 feet', school: 'Evocation' },
    'witch bolt': { level: 1, damage: '1d12', damageType: 'lightning', description: 'A beam of crackling energy lances toward a creature. On hit, deals lightning damage and you can use your action each turn to deal 1d12 automatically.', range: '30 feet', school: 'Evocation', concentration: true },
    'hellish rebuke': { level: 1, damage: '2d10', damageType: 'fire', description: 'You point your finger at a creature that damaged you. It must make a DEX save or take fire damage.', range: '60 feet', school: 'Evocation', castingTime: '1 reaction' },
    'hex': { level: 1, damage: '1d6', damageType: 'necrotic', description: 'You curse a creature. Your attacks deal extra necrotic damage to it, and it has disadvantage on one ability check of your choice.', range: '90 feet', school: 'Enchantment', concentration: true },
    'hunter\'s mark': { level: 1, damage: '1d6', damageType: 'varies', description: 'You mark a creature as your quarry. You deal extra damage to it and have advantage on Perception/Survival checks to find it.', range: '90 feet', school: 'Divination', concentration: true },
    'divine favor': { level: 1, damage: '1d4', damageType: 'radiant', description: 'Your weapon attacks deal an extra 1d4 radiant damage on a hit.', range: 'Self', school: 'Evocation', concentration: true },
    'command': { level: 1, description: 'You speak a one-word command to a creature. It must succeed on a WIS save or follow the command on its next turn.', range: '60 feet', school: 'Enchantment' },
    'sanctuary': { level: 1, description: 'You ward a creature. Any creature that targets the warded creature with an attack must make a WIS save first.', range: '30 feet', school: 'Abjuration' },
    'shield of faith': { level: 1, description: 'A shimmering field appears around a creature. Its AC increases by 2 for up to 10 minutes.', range: '60 feet', school: 'Abjuration', concentration: true },
    'compelled duel': { level: 1, description: 'You attempt to compel a creature into a duel. It must make a WIS save or be drawn to you and have disadvantage on attacks against others.', range: '30 feet', school: 'Enchantment', concentration: true },
    'wrathful smite': { level: 1, damage: '1d6', damageType: 'psychic', description: 'Your next hit deals extra psychic damage and the target must make a WIS save or be frightened.', range: 'Self', school: 'Evocation', concentration: true },
    'thunderous smite': { level: 1, damage: '2d6', damageType: 'thunder', description: 'Your next hit deals extra thunder damage and may push the target 10 feet and knock it prone.', range: 'Self', school: 'Evocation', concentration: true },
    'searing smite': { level: 1, damage: '1d6', damageType: 'fire', description: 'Your next hit deals extra fire damage and ignites the target, dealing 1d6 fire damage at the start of each of its turns.', range: 'Self', school: 'Evocation', concentration: true },
    'dissonant whispers': { level: 1, damage: '3d6', damageType: 'psychic', description: 'You whisper a discordant melody. Target must make a WIS save or take psychic damage and flee.', range: '60 feet', school: 'Enchantment' },
    'heroism': { level: 1, description: 'A willing creature gains temporary HP equal to your spellcasting modifier at the start of each turn and is immune to being frightened.', range: 'Touch', school: 'Enchantment', concentration: true },
    'tasha\'s hideous laughter': { level: 1, description: 'A creature falls prone, becoming incapacitated and unable to stand up for the duration.', range: '30 feet', school: 'Enchantment', concentration: true },
    'ice knife': { level: 1, damage: '1d10+2d6', damageType: 'cold/piercing', description: 'You create a shard of ice and fling it. On hit, the target takes piercing damage, then the shard explodes dealing cold damage in a 5-foot radius.', range: '60 feet', school: 'Conjuration' },
    'absorb elements': { level: 1, description: 'Capture incoming energy to reduce damage and boost your next melee attack.', range: 'Self', school: 'Abjuration', castingTime: '1 reaction' },
    'feather fall': { level: 1, description: 'Choose up to five falling creatures. Their rate of descent slows to 60 feet per round, taking no falling damage.', range: '60 feet', school: 'Transmutation', castingTime: '1 reaction' },
    'grease': { level: 1, description: 'Slick grease covers a 10-foot square. Creatures entering or starting their turn there must succeed on a DEX save or fall prone.', range: '60 feet', school: 'Conjuration' },
    'longstrider': { level: 1, description: 'You touch a creature. Its speed increases by 10 feet for 1 hour.', range: 'Touch', school: 'Transmutation' },
    'jump': { level: 1, description: 'You touch a creature. Its jump distance is tripled for 1 minute.', range: 'Touch', school: 'Transmutation' },
    'expeditious retreat': { level: 1, description: 'You can take the Dash action as a bonus action on each of your turns.', range: 'Self', school: 'Transmutation', concentration: true },
    'false life': { level: 1, description: 'You gain 1d4 + 4 temporary hit points for 1 hour.', range: 'Self', school: 'Necromancy' },
    'ray of sickness': { level: 1, damage: '2d8', damageType: 'poison', description: 'A ray of sickening energy lashes out. On hit, the target takes poison damage and must make a CON save or be poisoned.', range: '60 feet', school: 'Necromancy' },
    'cause fear': { level: 1, description: 'You awaken the sense of mortality in a creature. It must succeed on a WIS save or become frightened of you.', range: '60 feet', school: 'Necromancy', concentration: true },
    'armor of agathys': { level: 1, description: 'You gain 5 temporary HP. While you have these HP, any creature that hits you with a melee attack takes 5 cold damage.', range: 'Self', school: 'Abjuration' },
    'arms of hadar': { level: 1, damage: '2d6', damageType: 'necrotic', description: 'Tendrils of dark energy erupt from you. Each creature within 10 feet must make a STR save or take necrotic damage and be unable to take reactions.', range: 'Self (10-foot radius)', school: 'Conjuration' },
    // Level 2 Spells
    'scorching ray': { level: 2, damage: '2d6 per ray', damageType: 'fire', description: 'You create three rays of fire and hurl them at targets. Each ray deals 2d6 fire damage on a hit.', range: '120 feet', school: 'Evocation' },
    'shatter': { level: 2, damage: '3d8', damageType: 'thunder', description: 'A loud noise painfully rings out. Each creature in a 10-foot radius must make a CON save or take thunder damage.', range: '60 feet', school: 'Evocation' },
    'hold person': { level: 2, description: 'A humanoid must succeed on a WIS save or be paralyzed for the duration.', range: '60 feet', school: 'Enchantment', concentration: true },
    'misty step': { level: 2, description: 'Briefly surrounded by silvery mist, you teleport up to 30 feet to an unoccupied space you can see.', range: 'Self', school: 'Conjuration', castingTime: '1 bonus action' },
    'spiritual weapon': { level: 2, damage: '1d8+mod', damageType: 'force', description: 'You create a floating, spectral weapon. You can make a melee spell attack with it as a bonus action on subsequent turns.', range: '60 feet', school: 'Evocation', castingTime: '1 bonus action' },
    'lesser restoration': { level: 2, description: 'You touch a creature and can end one disease or one condition afflicting it (blinded, deafened, paralyzed, or poisoned).', range: 'Touch', school: 'Abjuration' },
    'prayer of healing': { level: 2, damage: '2d8+mod', damageType: 'healing', description: 'Up to six creatures regain hit points equal to 2d8 + your spellcasting modifier.', range: '30 feet', school: 'Evocation' },
    'aid': { level: 2, description: 'Choose up to three creatures. Each target\'s hit point maximum and current HP increase by 5 for 8 hours.', range: '30 feet', school: 'Abjuration' },
    'invisibility': { level: 2, description: 'A creature you touch becomes invisible until the spell ends. The spell ends if the target attacks or casts a spell.', range: 'Touch', school: 'Illusion', concentration: true },
    'mirror image': { level: 2, description: 'Three illusory duplicates of yourself appear. Each duplicate has AC 10 + your DEX modifier.', range: 'Self', school: 'Illusion' },
    'blur': { level: 2, description: 'Your body becomes blurred. Attack rolls against you have disadvantage.', range: 'Self', school: 'Illusion', concentration: true },
    'suggestion': { level: 2, description: 'You suggest a course of activity to a creature. It must make a WIS save or pursue that course of action.', range: '30 feet', school: 'Enchantment', concentration: true },
    'web': { level: 2, description: 'You conjure a mass of sticky webs in a 20-foot cube. Creatures must make a DEX save or be restrained.', range: '60 feet', school: 'Conjuration', concentration: true },
    'darkness': { level: 2, description: 'Magical darkness spreads from a point within range, filling a 15-foot-radius sphere.', range: '60 feet', school: 'Evocation', concentration: true },
    'flame blade': { level: 2, damage: '3d6', damageType: 'fire', description: 'You evoke a fiery blade in your hand. You can use your action to make a melee spell attack dealing fire damage.', range: 'Self', school: 'Evocation', concentration: true },
    'moonbeam': { level: 2, damage: '2d10', damageType: 'radiant', description: 'A beam of pale light shines in a 5-foot-radius, 40-foot-high cylinder. Creatures in it must make a CON save or take radiant damage.', range: '120 feet', school: 'Evocation', concentration: true },
    'spike growth': { level: 2, damage: '2d4 per 5 feet', damageType: 'piercing', description: 'The ground in a 20-foot radius becomes covered in hard spikes. A creature takes piercing damage for every 5 feet it travels through the area.', range: '150 feet', school: 'Transmutation', concentration: true },
    'heat metal': { level: 2, damage: '2d8', damageType: 'fire', description: 'Choose a metal object. Any creature in contact with it takes fire damage and must make a CON save or drop it.', range: '60 feet', school: 'Transmutation', concentration: true },
    'branding smite': { level: 2, damage: '2d6', damageType: 'radiant', description: 'Your next hit deals extra radiant damage and the target becomes visible if invisible and sheds dim light.', range: 'Self', school: 'Evocation', concentration: true },
    'magic weapon': { level: 2, description: 'A nonmagical weapon you touch becomes a magic weapon with a +1 bonus to attack and damage rolls.', range: 'Touch', school: 'Transmutation', concentration: true },
    'crown of madness': { level: 2, description: 'One humanoid must succeed on a WIS save or be charmed. While charmed, it must use its action to make a melee attack against a creature you choose.', range: '120 feet', school: 'Enchantment', concentration: true },
    'phantasmal force': { level: 2, damage: '1d6', damageType: 'psychic', description: 'You craft an illusion in the mind of a creature. The target perceives the illusion as real and takes psychic damage from it.', range: '60 feet', school: 'Illusion', concentration: true },
    'silence': { level: 2, description: 'For the duration, no sound can be created within or pass through a 20-foot-radius sphere.', range: '120 feet', school: 'Illusion', concentration: true },
    'blindness/deafness': { level: 2, description: 'You can blind or deafen a foe. The target must make a CON save or be blinded or deafened for 1 minute.', range: '30 feet', school: 'Necromancy' },
    'ray of enfeeblement': { level: 2, description: 'A black beam saps the target\'s strength. On hit, the target deals only half damage with weapon attacks that use Strength.', range: '60 feet', school: 'Necromancy', concentration: true },
    'enlarge/reduce': { level: 2, description: 'You cause a creature or object to grow larger or smaller. Enlarged creatures have advantage on STR checks and deal +1d4 weapon damage.', range: '30 feet', school: 'Transmutation', concentration: true },
    'levitate': { level: 2, description: 'One creature or object rises vertically up to 20 feet and remains suspended there.', range: '60 feet', school: 'Transmutation', concentration: true },
    'spider climb': { level: 2, description: 'The creature gains the ability to climb difficult surfaces, including upside down on ceilings, without needing to make an ability check.', range: 'Touch', school: 'Transmutation', concentration: true },
    'alter self': { level: 2, description: 'You assume a different form, gaining aquatic adaptation, natural weapons, or a different appearance.', range: 'Self', school: 'Transmutation', concentration: true },
    'see invisibility': { level: 2, description: 'For the duration, you see invisible creatures and objects as if they were visible.', range: 'Self', school: 'Divination' },
    'detect thoughts': { level: 2, description: 'For the duration, you can read the surface thoughts of certain creatures.', range: 'Self', school: 'Divination', concentration: true },
    'locate object': { level: 2, description: 'You sense the direction to an object, as long as it is within 1,000 feet of you.', range: 'Self', school: 'Divination', concentration: true },
    'find traps': { level: 2, description: 'You sense the presence of any trap within range that is within line of sight.', range: '120 feet', school: 'Divination' },
    'zone of truth': { level: 2, description: 'You create a zone where creatures can\'t deliberately speak a lie.', range: '60 feet', school: 'Enchantment' },
    'calm emotions': { level: 2, description: 'You attempt to suppress strong emotions in creatures. Each humanoid must make a CHA save or be calmed.', range: '60 feet', school: 'Enchantment', concentration: true },
    'warding bond': { level: 2, description: 'You touch a creature and create a ward. The target gains +1 to AC and saves, and resistance to all damage. You take the same damage it takes.', range: 'Touch', school: 'Abjuration' },
    'pass without trace': { level: 2, description: 'You and creatures you choose gain +10 to Stealth checks and can\'t be tracked except by magical means.', range: 'Self', school: 'Abjuration', concentration: true },
    'protection from poison': { level: 2, description: 'You touch a creature and neutralize one poison affecting it. For the duration, the target has advantage on saves against being poisoned.', range: 'Touch', school: 'Abjuration' },
    'flaming sphere': { level: 2, damage: '2d6', damageType: 'fire', description: 'A 5-foot-diameter sphere of fire appears. Creatures that end their turn within 5 feet must make a DEX save or take fire damage.', range: '60 feet', school: 'Conjuration', concentration: true },
    'cloud of daggers': { level: 2, damage: '4d4', damageType: 'slashing', description: 'You create a cube of spinning daggers. A creature takes slashing damage when it enters or starts its turn in the area.', range: '60 feet', school: 'Conjuration', concentration: true },
    'melf\'s acid arrow': { level: 2, damage: '4d4 + 2d4', damageType: 'acid', description: 'A shimmering green arrow streaks toward a target. On a hit, the target takes acid damage immediately and at the end of its next turn.', range: '90 feet', school: 'Evocation' },
    'aganazzar\'s scorcher': { level: 2, damage: '3d8', damageType: 'fire', description: 'A line of roaring flame 30 feet long and 5 feet wide emanates from you. Each creature in the line must make a DEX save or take fire damage.', range: 'Self (30-foot line)', school: 'Evocation' },
    'dragon\'s breath': { level: 2, damage: '3d6', damageType: 'varies', description: 'You give a willing creature the ability to exhale energy in a 15-foot cone, dealing damage of a type you choose.', range: 'Touch', school: 'Transmutation', concentration: true },
    'shadow blade': { level: 2, damage: '2d8', damageType: 'psychic', description: 'You weave shadows into a blade of solidified gloom. It is a simple melee weapon with which you are proficient.', range: 'Self', school: 'Illusion', concentration: true },
    // Level 3 Spells
    'fireball': { level: 3, damage: '8d6', damageType: 'fire', description: 'A bright streak flashes to a point and erupts into flame. Each creature in a 20-foot-radius must make a DEX save or take fire damage.', range: '150 feet', school: 'Evocation' },
    'lightning bolt': { level: 3, damage: '8d6', damageType: 'lightning', description: 'A stroke of lightning in a 100-foot line. Each creature in the line must make a DEX save or take lightning damage.', range: 'Self (100-foot line)', school: 'Evocation' },
    'counterspell': { level: 3, description: 'You attempt to interrupt a creature casting a spell. If it\'s casting a spell of 3rd level or lower, the spell fails.', range: '60 feet', school: 'Abjuration', castingTime: '1 reaction' },
    'dispel magic': { level: 3, description: 'Choose one creature, object, or magical effect. Any spell of 3rd level or lower on the target ends.', range: '120 feet', school: 'Abjuration' },
    'haste': { level: 3, description: 'A willing creature gains +2 to AC, advantage on DEX saves, doubled speed, and an additional action on each turn.', range: '30 feet', school: 'Transmutation', concentration: true },
    'slow': { level: 3, description: 'Up to six creatures must make WIS saves. On failure, their speed is halved and they can\'t use reactions.', range: '120 feet', school: 'Transmutation', concentration: true },
    'fly': { level: 3, description: 'You touch a willing creature. It gains a flying speed of 60 feet for the duration.', range: 'Touch', school: 'Transmutation', concentration: true },
    'revivify': { level: 3, description: 'You touch a creature that has died within the last minute. It returns to life with 1 hit point.', range: 'Touch', school: 'Necromancy' },
    'spirit guardians': { level: 3, damage: '3d8', damageType: 'radiant/necrotic', description: 'Spirits guard you in a 15-foot radius. Creatures entering or starting their turn there take radiant or necrotic damage.', range: 'Self (15-foot radius)', school: 'Conjuration', concentration: true },
    'mass healing word': { level: 3, damage: '1d4+mod', damageType: 'healing', description: 'Up to six creatures regain hit points equal to 1d4 + your spellcasting modifier.', range: '60 feet', school: 'Evocation', castingTime: '1 bonus action' },
    'remove curse': { level: 3, description: 'At your touch, all curses affecting one creature or object end.', range: 'Touch', school: 'Abjuration' },
    'tongues': { level: 3, description: 'A creature you touch gains the ability to understand any spoken language and be understood by any creature that knows a language.', range: 'Touch', school: 'Divination' },
    'fear': { level: 3, description: 'Each creature in a 30-foot cone must succeed on a WIS save or become frightened.', range: 'Self (30-foot cone)', school: 'Illusion', concentration: true },
    'hypnotic pattern': { level: 3, description: 'You create a twisting pattern. Each creature in a 30-foot cube must make a WIS save or become charmed and incapacitated.', range: '120 feet', school: 'Illusion', concentration: true },
    'major image': { level: 3, description: 'You create an image of an object, creature, or visible phenomenon. It seems completely real.', range: '120 feet', school: 'Illusion', concentration: true },
    'call lightning': { level: 3, damage: '3d10', damageType: 'lightning', description: 'A storm cloud appears and you can call down lightning bolts. Each creature in a 5-foot radius must make a DEX save.', range: '120 feet', school: 'Conjuration', concentration: true },
    'sleet storm': { level: 3, description: 'Freezing rain and sleet fall in a 40-foot-tall, 20-foot-radius cylinder. The area is heavily obscured and difficult terrain.', range: '150 feet', school: 'Conjuration', concentration: true },
    'plant growth': { level: 3, description: 'All normal plants in a 100-foot radius become thick and overgrown, making the area difficult terrain.', range: '150 feet', school: 'Transmutation' },
    'conjure animals': { level: 3, description: 'You summon fey spirits that take the form of beasts to fight for you.', range: '60 feet', school: 'Conjuration', concentration: true },
    'vampiric touch': { level: 3, damage: '3d6', damageType: 'necrotic', description: 'Your touch drains life force. On hit, the target takes necrotic damage and you regain HP equal to half the damage dealt.', range: 'Self', school: 'Necromancy', concentration: true },
    'animate dead': { level: 3, description: 'You create an undead servant. Choose a pile of bones or a corpse; it becomes a skeleton or zombie under your control.', range: '10 feet', school: 'Necromancy' },
    'bestow curse': { level: 3, description: 'You touch a creature and it must succeed on a WIS save or become cursed.', range: 'Touch', school: 'Necromancy', concentration: true },
    'speak with dead': { level: 3, description: 'You grant a corpse the ability to answer up to five questions you pose.', range: '10 feet', school: 'Necromancy' },
    'protection from energy': { level: 3, description: 'A willing creature gains resistance to one damage type of your choice: acid, cold, fire, lightning, or thunder.', range: 'Touch', school: 'Abjuration', concentration: true },
    'magic circle': { level: 3, description: 'You create a cylinder that prevents certain creature types from entering, exiting, or affecting creatures within.', range: '10 feet', school: 'Abjuration' },
    'water breathing': { level: 3, description: 'Up to ten willing creatures can breathe underwater for 24 hours.', range: '30 feet', school: 'Transmutation' },
    'water walk': { level: 3, description: 'Up to ten willing creatures gain the ability to walk on liquid surfaces.', range: '30 feet', school: 'Transmutation' },
    'blinding smite': { level: 3, damage: '3d8', damageType: 'radiant', description: 'Your next hit deals extra radiant damage and the target must make a CON save or be blinded.', range: 'Self', school: 'Evocation', concentration: true },
    'crusader\'s mantle': { level: 3, damage: '1d4', damageType: 'radiant', description: 'Allies within 30 feet of you deal an extra 1d4 radiant damage when they hit with a weapon attack.', range: 'Self (30-foot radius)', school: 'Evocation', concentration: true },
    'aura of vitality': { level: 3, damage: '2d6', damageType: 'healing', description: 'Healing energy radiates from you. As a bonus action, you can restore 2d6 HP to one creature in the aura.', range: 'Self (30-foot radius)', school: 'Evocation', concentration: true },
    'hunger of hadar': { level: 3, damage: '2d6', damageType: 'cold', description: 'You open a gateway to the void. The 20-foot-radius sphere is difficult terrain, heavily obscured, and damages creatures within.', range: '150 feet', school: 'Conjuration', concentration: true },
    // Level 4+ Spells (common ones)
    'dimension door': { level: 4, description: 'You teleport yourself to any spot within range. You can also bring one willing creature with you.', range: '500 feet', school: 'Conjuration' },
    'greater invisibility': { level: 4, description: 'A creature becomes invisible for the duration. The invisibility doesn\'t end if the target attacks or casts a spell.', range: 'Touch', school: 'Illusion', concentration: true },
    'banishment': { level: 4, description: 'You attempt to send one creature to another plane. It must succeed on a CHA save or be banished.', range: '60 feet', school: 'Abjuration', concentration: true },
    'polymorph': { level: 4, description: 'You transform a creature into a different beast. The new form can have CR equal to or less than the target\'s level/CR.', range: '60 feet', school: 'Transmutation', concentration: true },
    'ice storm': { level: 4, damage: '2d8 + 4d6', damageType: 'bludgeoning/cold', description: 'Hail stones pound a 20-foot-radius, 40-foot-high cylinder. Creatures must make a DEX save or take damage. The area becomes difficult terrain.', range: '300 feet', school: 'Evocation' },
    'wall of fire': { level: 4, damage: '5d8', damageType: 'fire', description: 'You create a wall of fire on a solid surface. When a creature enters the wall or ends its turn there, it takes fire damage.', range: '120 feet', school: 'Evocation', concentration: true },
    'blight': { level: 4, damage: '8d8', damageType: 'necrotic', description: 'Necromantic energy washes over a creature. It must make a CON save or take necrotic damage.', range: '30 feet', school: 'Necromancy' },
    'death ward': { level: 4, description: 'You touch a creature. The first time the target would drop to 0 HP, it drops to 1 HP instead.', range: 'Touch', school: 'Abjuration' },
    'freedom of movement': { level: 4, description: 'A creature\'s movement is unaffected by difficult terrain, and spells/effects can\'t reduce its speed or cause paralysis/restraint.', range: 'Touch', school: 'Abjuration' },
    'stoneskin': { level: 4, description: 'A creature gains resistance to nonmagical bludgeoning, piercing, and slashing damage.', range: 'Touch', school: 'Abjuration', concentration: true },
    'fire shield': { level: 4, damage: '2d8', damageType: 'fire/cold', description: 'Flames or cold wreathe your body. You gain resistance to fire or cold and creatures hitting you in melee take damage.', range: 'Self', school: 'Evocation' },
    'guardian of faith': { level: 4, damage: '20', damageType: 'radiant', description: 'A Large spectral guardian appears. Hostile creatures that move within 10 feet of it must make a DEX save or take radiant damage.', range: '30 feet', school: 'Conjuration' },
    'staggering smite': { level: 4, damage: '4d6', damageType: 'psychic', description: 'Your next hit deals extra psychic damage and the target must make a WIS save or be stunned.', range: 'Self', school: 'Evocation', concentration: true },
    'phantasmal killer': { level: 4, damage: '4d10', damageType: 'psychic', description: 'You tap into a creature\'s nightmares. It must make a WIS save or become frightened and take psychic damage each turn.', range: '120 feet', school: 'Illusion', concentration: true },
    'confusion': { level: 4, description: 'Creatures in a 10-foot-radius sphere must make WIS saves or be unable to take reactions and behave randomly.', range: '90 feet', school: 'Enchantment', concentration: true },
    'dominate beast': { level: 4, description: 'You attempt to charm a beast. It must succeed on a WIS save or be charmed and obey your commands.', range: '60 feet', school: 'Enchantment', concentration: true },
    // Level 5 Spells
    'cone of cold': { level: 5, damage: '8d8', damageType: 'cold', description: 'A blast of cold air erupts in a 60-foot cone. Each creature must make a CON save or take cold damage.', range: 'Self (60-foot cone)', school: 'Evocation' },
    'hold monster': { level: 5, description: 'A creature must succeed on a WIS save or be paralyzed for the duration.', range: '90 feet', school: 'Enchantment', concentration: true },
    'mass cure wounds': { level: 5, damage: '3d8+mod', damageType: 'healing', description: 'Up to six creatures regain hit points equal to 3d8 + your spellcasting modifier.', range: '60 feet', school: 'Evocation' },
    'raise dead': { level: 5, description: 'You return a dead creature to life, provided it has been dead no longer than 10 days.', range: 'Touch', school: 'Necromancy' },
    'greater restoration': { level: 5, description: 'You imbue a creature with positive energy to undo a debilitating effect (charmed, petrified, one curse, ability score reduction, or HP max reduction).', range: 'Touch', school: 'Abjuration' },
    'flame strike': { level: 5, damage: '4d6+4d6', damageType: 'fire/radiant', description: 'A vertical column of divine fire roars down. Creatures in a 10-foot radius, 40-foot high cylinder must make a DEX save.', range: '60 feet', school: 'Evocation' },
    'destructive wave': { level: 5, damage: '5d6+5d6', damageType: 'thunder/radiant', description: 'You strike the ground, creating a burst of divine energy. Each creature within 30 feet must make a CON save.', range: 'Self (30-foot radius)', school: 'Evocation' },
    'banishing smite': { level: 5, damage: '5d10', damageType: 'force', description: 'Your next hit deals extra force damage and if the target has 50 HP or fewer after, it\'s banished.', range: 'Self', school: 'Abjuration', concentration: true },
    'telekinesis': { level: 5, description: 'You gain the ability to move or manipulate creatures or objects by thought.', range: '60 feet', school: 'Transmutation', concentration: true },
    'cloudkill': { level: 5, damage: '5d8', damageType: 'poison', description: 'You create a 20-foot-radius sphere of poisonous fog. Creatures in it must make a CON save or take poison damage.', range: '120 feet', school: 'Conjuration', concentration: true },
    'dominate person': { level: 5, description: 'You attempt to charm a humanoid. It must succeed on a WIS save or be charmed and obey your telepathic commands.', range: '60 feet', school: 'Enchantment', concentration: true },
    'synaptic static': { level: 5, damage: '8d6', damageType: 'psychic', description: 'You cause psychic energy to explode in a 20-foot-radius sphere. Creatures must make an INT save or take damage and subtract 1d6 from attack rolls/checks/saves.', range: '120 feet', school: 'Enchantment' },
    // Level 6+ Spells
    'chain lightning': { level: 6, damage: '10d8', damageType: 'lightning', description: 'You create a bolt of lightning that arcs to up to three other targets. Each must make a DEX save or take lightning damage.', range: '150 feet', school: 'Evocation' },
    'disintegrate': { level: 6, damage: '10d6+40', damageType: 'force', description: 'A thin green ray springs from your finger. On hit, the target takes massive force damage. If reduced to 0 HP, it\'s disintegrated.', range: '60 feet', school: 'Transmutation' },
    'heal': { level: 6, damage: '70', damageType: 'healing', description: 'A creature regains 70 hit points and is cured of blindness, deafness, and any diseases affecting it.', range: '60 feet', school: 'Evocation' },
    'blade barrier': { level: 6, damage: '6d10', damageType: 'slashing', description: 'You create a wall of whirling blades. A creature takes slashing damage when it enters or starts its turn in the wall.', range: '90 feet', school: 'Evocation', concentration: true },
    'circle of death': { level: 6, damage: '8d6', damageType: 'necrotic', description: 'A sphere of negative energy expands to a 60-foot radius. Each creature must make a CON save or take necrotic damage.', range: '150 feet', school: 'Necromancy' },
    'true seeing': { level: 6, description: 'A creature gains truesight to 120 feet, seeing through illusions, invisibility, and into the Ethereal Plane.', range: 'Touch', school: 'Divination' },
    'sunbeam': { level: 6, damage: '6d8', damageType: 'radiant', description: 'A beam of brilliant light flashes out from your hand. Creatures in the line must make a CON save or take radiant damage and be blinded.', range: 'Self (60-foot line)', school: 'Evocation', concentration: true },
    'harm': { level: 6, damage: '14d6', damageType: 'necrotic', description: 'You unleash a virulent disease on a creature. It must make a CON save; on failure, it takes massive necrotic damage.', range: '60 feet', school: 'Necromancy' },
    'finger of death': { level: 7, damage: '7d8+30', damageType: 'necrotic', description: 'You send negative energy coursing through a creature. It must make a CON save or take massive necrotic damage.', range: '60 feet', school: 'Necromancy' },
    'fire storm': { level: 7, damage: '7d10', damageType: 'fire', description: 'A storm made up of sheets of roaring flame appears. Each creature in the area must make a DEX save or take fire damage.', range: '150 feet', school: 'Evocation' },
    'regenerate': { level: 7, description: 'You touch a creature and stimulate its healing. The target regains 4d8+15 HP and continues to regain 1 HP every round.', range: 'Touch', school: 'Transmutation' },
    'resurrection': { level: 7, description: 'You touch a dead creature that has been dead for no more than a century. It returns to life with all its hit points.', range: 'Touch', school: 'Necromancy' },
    'divine word': { level: 7, description: 'You utter a divine word with overwhelming power. Creatures are affected based on their current HP.', range: '30 feet', school: 'Evocation' },
    'forcecage': { level: 7, description: 'An immobile, invisible, cube-shaped prison of magical force springs into existence around an area.', range: '100 feet', school: 'Evocation' },
    'prismatic spray': { level: 7, damage: '10d6', damageType: 'varies', description: 'Eight multicolored rays of light flash from your hand. Each ray has a different power and purpose.', range: 'Self (60-foot cone)', school: 'Evocation' },
    'power word stun': { level: 8, description: 'You speak a word of power that can stun a creature. If it has 150 HP or fewer, it is stunned.', range: '60 feet', school: 'Enchantment' },
    'sunburst': { level: 8, damage: '12d6', damageType: 'radiant', description: 'Brilliant sunlight flashes in a 60-foot radius. Creatures must make CON saves or take radiant damage and be blinded.', range: '150 feet', school: 'Evocation' },
    'holy aura': { level: 8, description: 'Divine light washes out from you. Creatures of your choice have advantage on all saving throws, and other creatures have disadvantage on attack rolls against them.', range: 'Self', school: 'Abjuration', concentration: true },
    'earthquake': { level: 8, description: 'You create a seismic disturbance. Creatures must make DEX saves or fall prone, and structures may take damage or collapse.', range: '500 feet', school: 'Evocation', concentration: true },
    'meteor swarm': { level: 9, damage: '40d6', damageType: 'fire/bludgeoning', description: 'Blazing orbs of fire plummet to four points you choose. Each creature in a 40-foot-radius must make a DEX save or take massive damage.', range: '1 mile', school: 'Evocation' },
    'power word kill': { level: 9, description: 'You utter a word of power that can compel a creature to die. If it has 100 HP or fewer, it dies.', range: '60 feet', school: 'Enchantment' },
    'wish': { level: 9, description: 'Wish is the mightiest spell a mortal creature can cast. You can duplicate any spell of 8th level or lower, or achieve a variety of powerful effects.', range: 'Self', school: 'Conjuration' },
    'true resurrection': { level: 9, description: 'You touch a creature dead for no longer than 200 years. The creature is restored to life with all its hit points.', range: 'Touch', school: 'Necromancy' },
    'mass heal': { level: 9, damage: '700', damageType: 'healing', description: 'A flood of healing energy flows from you. You restore up to 700 hit points, divided as you choose among any number of creatures.', range: '60 feet', school: 'Evocation' },
  };
  
  const enrichSpellData = (spell: any, defaultLevel: number = 0): any => {
    if (typeof spell === 'string') {
      const spellLower = spell.toLowerCase();
      const data = SPELL_DATA[spellLower];
      return {
        id: spell,
        name: spell,
        level: data?.level ?? defaultLevel,
        description: data?.description || (defaultLevel === 0 ? 'Cantrip spell' : 'A magical spell.'),
        damage: data?.damage,
        damageType: data?.damageType,
        range: data?.range,
        school: data?.school,
        castingTime: data?.castingTime || '1 action',
        concentration: data?.concentration
      };
    }
    // If it's already an object but missing data, try to enrich it
    const spellLower = (spell.name || '').toLowerCase();
    const data = SPELL_DATA[spellLower];
    if (data && (!spell.description || spell.description === 'Cantrip' || spell.description === 'Spell')) {
      return {
        ...spell,
        level: spell.level ?? data.level ?? defaultLevel,
        description: data.description,
        damage: spell.damage || data.damage,
        damageType: spell.damageType || data.damageType,
        range: spell.range || data.range,
        school: spell.school || data.school,
        castingTime: spell.castingTime || data.castingTime || '1 action',
        concentration: spell.concentration ?? data.concentration
      };
    }
    return spell;
  };
  
  const cantripsKnown = rawCantrips.map((s: any) => enrichSpellData(s, 0));
  
  const knownSpells = rawKnownSpells.map((s: any) => enrichSpellData(s, 1));
  
  const spellSlots: Record<string, { current: number; max: number }> = {};
  if (Object.keys(spellSlotsMax).length === 0 && isCaster) {
    spellSlots['1'] = { max: 2, current: 2 };
  } else {
    Object.keys(spellSlotsMax).forEach(level => {
      spellSlots[level] = {
        max: spellSlotsMax[level] || 0,
        current: Math.max(0, (spellSlotsMax[level] || 0) - (spellSlotsUsed[level] || 0))
      };
    });
  }
  
  const preparedSpells = knownSpells.filter((s: any) => {
    if (['sorcerer', 'bard', 'warlock', 'ranger'].includes(classLower)) {
      return true;
    }
    return preparedSpellIds.includes(s.id) || preparedSpellIds.includes(s.name) ||
      (preparedSpellIds.length === 0 && knownSpells.length > 0);
  });
  
  const spellsByLevel: Record<number, any[]> = { 0: cantripsKnown };
  preparedSpells.forEach((spell: any) => {
    const level = spell.level || 1;
    if (!spellsByLevel[level]) spellsByLevel[level] = [];
    spellsByLevel[level].push(spell);
  });
  
  const levels = Object.keys(spellsByLevel).map(Number).sort((a, b) => a - b);
  const hasSpells = cantripsKnown.length > 0 || preparedSpells.length > 0;
  
  if (!hasSpells) {
    return (
      <div className="fixed bottom-28 left-1/2 -translate-x-1/2 z-50 w-[400px]">
        <Card className="bg-gray-900/95 border-purple-600/50">
          <CardHeader className="py-2 px-4 flex flex-row items-center justify-between">
            <CardTitle className="text-purple-300 text-sm flex items-center gap-2">
              <Wand2 className="w-4 h-4" /> Spellbook
            </CardTitle>
            <button onClick={onClose} className="text-gray-400 hover:text-white text-xl">×</button>
          </CardHeader>
          <CardContent className="py-4 text-center text-gray-400">
            No spells available. Select spells during character creation.
          </CardContent>
        </Card>
      </div>
    );
  }
  
  return (
    <div className="fixed bottom-28 left-1/2 -translate-x-1/2 z-50 w-[500px] max-h-[350px]">
      <Card className="bg-gray-900/95 border-purple-600/50">
        <CardHeader className="py-2 px-4 flex flex-row items-center justify-between">
          <CardTitle className="text-purple-300 text-sm flex items-center gap-2">
            <Wand2 className="w-4 h-4" /> Spellbook (Exploration)
          </CardTitle>
          <button onClick={onClose} className="text-gray-400 hover:text-white text-xl">×</button>
        </CardHeader>
        
        {/* Spell Slots Display */}
        {Object.keys(spellSlots).length > 0 && (
          <div className="px-4 pb-2 flex flex-wrap gap-3 border-b border-gray-700">
            {Object.entries(spellSlots).map(([level, slots]) => (
              <div key={level} className="flex items-center gap-1 text-xs">
                <span className="text-gray-400">Lvl {level}:</span>
                <div className="flex gap-0.5">
                  {Array.from({ length: slots.max }).map((_, i) => (
                    <div 
                      key={i} 
                      className={`w-3 h-3 rounded-full ${i < slots.current ? 'bg-purple-500' : 'bg-gray-700'}`}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
        
        {/* Level Tabs */}
        <div className="px-4 py-2 flex gap-1 border-b border-gray-700 overflow-x-auto">
          {levels.map(level => (
            <button
              key={level}
              onClick={() => setActiveLevel(level)}
              className={`px-3 py-1 rounded text-xs whitespace-nowrap transition-colors ${
                activeLevel === level 
                  ? 'bg-purple-600 text-white' 
                  : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
              }`}
            >
              {level === 0 ? 'Cantrips' : `Level ${level}`}
              {level > 0 && spellSlots[level] && (
                <span className="ml-1 text-purple-300">({spellSlots[level].current}/{spellSlots[level].max})</span>
              )}
            </button>
          ))}
        </div>
        
        <CardContent className="py-3 px-4 max-h-[200px] overflow-y-auto">
          <div className="grid grid-cols-2 gap-2">
            {(spellsByLevel[activeLevel] || []).map((spell: any, idx: number) => {
              const noSlotsLeft = activeLevel > 0 && (!spellSlots[activeLevel] || spellSlots[activeLevel].current <= 0);
              const isDisabled = isPending || noSlotsLeft;
              
              return (
                <HoverCard key={idx} openDelay={200} closeDelay={100}>
                  <HoverCardTrigger asChild>
                    <button
                      onClick={() => onCast(spell)}
                      disabled={isDisabled}
                      title={noSlotsLeft ? 'No spell slots remaining' : undefined}
                      data-testid={`spell-button-${spell.id || spell.name?.toLowerCase().replace(/\s+/g, '-') || idx}`}
                      className={`p-2 rounded border text-left transition-colors hover:brightness-125 disabled:opacity-50 disabled:cursor-not-allowed border-purple-500 bg-purple-900/50`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-white text-sm font-medium truncate">{spell.name}</span>
                      </div>
                      {spell.damage && (
                        <div className="text-xs text-red-300 mt-0.5">{spell.damage} {spell.damageType || ''}</div>
                      )}
                      <div className="text-[10px] text-gray-400 mt-0.5 line-clamp-2">{spell.description?.substring(0, 60)}...</div>
                      {spell.concentration && (
                        <div className="text-[10px] text-yellow-400 mt-0.5">Concentration</div>
                      )}
                      {noSlotsLeft && (
                        <div className="text-[10px] text-red-400 mt-0.5">No slots</div>
                      )}
                    </button>
                  </HoverCardTrigger>
                  <HoverCardContent side="right" align="start" className="w-80 bg-gray-900 border-purple-600/50 text-white z-[60]">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h4 className="font-bold text-purple-300">{spell.name}</h4>
                        <Badge variant="outline" className="text-purple-400 border-purple-500/50">
                          {spell.level === 0 ? 'Cantrip' : `Level ${spell.level}`}
                        </Badge>
                      </div>
                      {spell.school && (
                        <p className="text-xs text-gray-400 italic">{spell.school}</p>
                      )}
                      <div className="text-xs space-y-1 text-gray-300">
                        {spell.castingTime && <p><span className="text-gray-500">Casting Time:</span> {spell.castingTime}</p>}
                        {spell.range && <p><span className="text-gray-500">Range:</span> {spell.range}</p>}
                        {spell.duration && <p><span className="text-gray-500">Duration:</span> {spell.duration}</p>}
                        {spell.components && <p><span className="text-gray-500">Components:</span> {spell.components}</p>}
                        {spell.damage && <p><span className="text-gray-500">Damage:</span> <span className="text-red-300">{spell.damage} {spell.damageType || ''}</span></p>}
                      </div>
                      <p className="text-sm text-gray-200 border-t border-gray-700 pt-2 max-h-32 overflow-y-auto">
                        {spell.description || 'No description available.'}
                      </p>
                      {spell.concentration && (
                        <p className="text-xs text-yellow-400 flex items-center gap-1">
                          <span>🎯</span> Requires Concentration
                        </p>
                      )}
                      {noSlotsLeft && (
                        <p className="text-xs text-red-400 flex items-center gap-1">
                          <span>⚠️</span> No spell slots remaining
                        </p>
                      )}
                    </div>
                  </HoverCardContent>
                </HoverCard>
              );
            })}
          </div>
          
          {(spellsByLevel[activeLevel] || []).length === 0 && (
            <div className="text-center text-gray-500 py-4">
              No {activeLevel === 0 ? 'cantrips' : `level ${activeLevel} spells`} prepared
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

interface ChatMessage {
  id: string;
  type: 'player_chat' | 'dm_chat';
  actor: string;
  payload: { message: string; travelInfo?: { locationName: string; environmentType: string } };
  timestamp: string;
}

function DMChatPanel({ 
  sessionId, 
  characterName,
  onTravel
}: { 
  sessionId: string;
  characterName: string;
  onTravel: (locationName: string, environmentType: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(true);
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [pendingTravel, setPendingTravel] = useState<{ locationName: string; environmentType: string } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  useEffect(() => {
    if (isOpen) {
      getChatHistory(sessionId)
        .then(logs => {
          setMessages(logs.reverse().map((log: any) => ({
            id: log.id,
            type: log.type,
            actor: log.actor,
            payload: log.payload,
            timestamp: log.timestamp
          })));
        })
        .catch(() => {});
    }
  }, [isOpen, sessionId]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = async () => {
    if (!message.trim() || isLoading) return;
    
    const userMessage = message.trim();
    setMessage('');
    setIsLoading(true);

    const tempId = Date.now().toString();
    setMessages(prev => [...prev, {
      id: tempId,
      type: 'player_chat',
      actor: characterName,
      payload: { message: userMessage },
      timestamp: new Date().toISOString()
    }]);

    try {
      const result = await sendChatMessage(sessionId, userMessage);
      
      setMessages(prev => [...prev, {
        id: (Date.now() + 1).toString(),
        type: 'dm_chat',
        actor: 'DM',
        payload: { message: result.response, travelInfo: result.travelInfo },
        timestamp: new Date().toISOString()
      }]);

      if (result.travelInfo) {
        setPendingTravel(result.travelInfo);
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to get DM response",
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleTravel = () => {
    if (pendingTravel) {
      onTravel(pendingTravel.locationName, pendingTravel.environmentType);
      setPendingTravel(null);
    }
  };

  return (
    <div className="fixed bottom-20 right-4 z-40">
      {!isOpen ? (
        <Button
          onClick={() => setIsOpen(true)}
          className="bg-purple-700 hover:bg-purple-600 text-white rounded-lg px-4 py-3 shadow-lg flex items-center gap-2"
          data-testid="open-dm-chat"
        >
          <MessageSquare className="w-5 h-5" />
          <span className="font-medium">Ask the DM</span>
        </Button>
      ) : (
        <Card className="w-80 bg-gray-900/95 border-purple-600/50 shadow-2xl">
          <CardHeader className="py-2 px-3 border-b border-purple-600/30 flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-purple-400" />
              <CardTitle className="text-purple-200 text-sm">Dungeon Master</CardTitle>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsOpen(false)}
              className="h-6 w-6 p-0 text-gray-400 hover:text-white"
            >
              <ChevronDown className="w-4 h-4" />
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <ScrollArea 
              ref={scrollRef}
              className="h-64 p-3"
            >
              {messages.length === 0 && (
                <div className="text-center text-gray-500 text-sm py-4">
                  Ask the DM about your adventure...
                </div>
              )}
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`mb-3 ${msg.type === 'player_chat' ? 'text-right' : ''}`}
                >
                  <div className={`inline-block max-w-[90%] rounded-lg px-3 py-2 ${
                    msg.type === 'player_chat' 
                      ? 'bg-blue-800/60 text-blue-100' 
                      : 'bg-purple-900/60 text-purple-100'
                  }`}>
                    <div className="text-xs opacity-70 mb-1">
                      {msg.actor}
                    </div>
                    <div className="text-sm whitespace-pre-wrap">
                      {msg.payload.message}
                    </div>
                  </div>
                </div>
              ))}
              {isLoading && (
                <div className="text-center py-2">
                  <Loader2 className="w-5 h-5 animate-spin text-purple-400 mx-auto" />
                </div>
              )}
            </ScrollArea>
            
            {pendingTravel && (
              <div className="px-3 pb-2">
                <Button
                  onClick={handleTravel}
                  className="w-full bg-amber-700 hover:bg-amber-600 text-white text-sm"
                  data-testid="travel-button"
                >
                  <Compass className="w-4 h-4 mr-2" />
                  Travel to {pendingTravel.locationName}
                </Button>
              </div>
            )}
            
            <div className="p-2 border-t border-purple-600/30">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                  placeholder="Talk to the DM..."
                  className="flex-1 bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-purple-500"
                  disabled={isLoading}
                  data-testid="dm-chat-input"
                />
                <Button
                  onClick={handleSend}
                  disabled={isLoading || !message.trim()}
                  className="bg-purple-700 hover:bg-purple-600"
                  data-testid="send-dm-message"
                >
                  <Send className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

const XP_FOR_LEVEL: Record<number, number> = {
  1: 0, 2: 300, 3: 900, 4: 2700, 5: 6500, 6: 14000, 7: 23000, 8: 34000,
  9: 48000, 10: 64000, 11: 85000, 12: 100000, 13: 120000, 14: 140000,
  15: 165000, 16: 195000, 17: 225000, 18: 265000, 19: 305000, 20: 355000,
};

function CharacterPanel({ character, session, onLevelUp }: { 
  character: Character; 
  session: SoloSession;
  onLevelUp?: () => void;
}) {
  const currentHp = session.currentHp ?? 0;
  const maxHp = session.maxHp ?? 1;
  const hpPercent = (currentHp / maxHp) * 100;
  
  const currentXP = character.experience || 0;
  const currentLevel = character.level;
  const xpForCurrentLevel = XP_FOR_LEVEL[currentLevel] || 0;
  const xpForNextLevel = currentLevel >= 20 ? null : XP_FOR_LEVEL[currentLevel + 1];
  const canLevelUp = xpForNextLevel !== null && currentXP >= xpForNextLevel;
  
  const xpProgress = xpForNextLevel !== null 
    ? ((currentXP - xpForCurrentLevel) / (xpForNextLevel - xpForCurrentLevel)) * 100
    : 100;

  return (
    <Card className="bg-gray-900/90 border-amber-600/50 backdrop-blur">
      <CardHeader className="py-3 px-4">
        <div className="flex items-center gap-3">
          {character.portraitUrl ? (
            <img 
              src={character.portraitUrl} 
              alt={character.name}
              className="w-12 h-12 rounded-full object-cover border-2 border-amber-600"
            />
          ) : (
            <div className="w-12 h-12 rounded-full bg-amber-900 flex items-center justify-center text-amber-100 font-bold text-lg border-2 border-amber-600">
              {character.name.charAt(0)}
            </div>
          )}
          <div className="flex-1">
            <CardTitle className="text-amber-100 text-lg">{character.name}</CardTitle>
            <div className="text-sm text-amber-300/70 flex items-center gap-2">
              Lvl {character.level} {character.class}
              {canLevelUp && (
                <Badge className="bg-green-600 text-white text-xs animate-pulse" data-testid="badge-level-up-ready">
                  Level Up!
                </Badge>
              )}
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent className="py-2 px-4 space-y-3">
        <div>
          <div className="flex justify-between text-sm mb-1">
            <span className="text-red-400 flex items-center gap-1">
              <Heart className="w-4 h-4" /> HP
            </span>
            <span className="text-red-300">
              {currentHp} / {maxHp}
            </span>
          </div>
          <Progress 
            value={hpPercent} 
            className="h-3 bg-gray-800"
          />
        </div>

        <div>
          <div className="flex justify-between text-sm mb-1">
            <span className="text-purple-400 flex items-center gap-1">
              <Star className="w-4 h-4" /> XP
            </span>
            <span className="text-purple-300">
              {currentXP.toLocaleString()} {xpForNextLevel !== null && `/ ${xpForNextLevel.toLocaleString()}`}
            </span>
          </div>
          <Progress 
            value={Math.min(100, xpProgress)} 
            className="h-2 bg-gray-800"
          />
          {canLevelUp && onLevelUp && (
            <Button 
              onClick={onLevelUp}
              className="w-full mt-2 bg-green-600 hover:bg-green-700 animate-pulse"
              data-testid="button-level-up"
            >
              <Sparkles className="w-4 h-4 mr-2" />
              Level Up to {currentLevel + 1}!
            </Button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          <div className="bg-gray-800 rounded p-2">
            <div className="text-amber-400 font-bold">{character.str}</div>
            <div className="text-gray-400">STR</div>
          </div>
          <div className="bg-gray-800 rounded p-2">
            <div className="text-amber-400 font-bold">{character.dex}</div>
            <div className="text-gray-400">DEX</div>
          </div>
          <div className="bg-gray-800 rounded p-2">
            <div className="text-amber-400 font-bold">{character.con}</div>
            <div className="text-gray-400">CON</div>
          </div>
        </div>

        {session.conditions && (session.conditions as string[]).length > 0 && (
          <div className="flex flex-wrap gap-1">
            {(session.conditions as string[]).map((condition: string) => (
              <Badge key={condition} variant="outline" className="text-yellow-400 border-yellow-400/50">
                {condition}
              </Badge>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function PartyPanel({ 
  sessionId, 
  characterLevel,
  isInCombat 
}: { 
  sessionId: string; 
  characterLevel: number;
  isInCombat: boolean;
}) {
  const [showRecruitModal, setShowRecruitModal] = useState(false);
  const [npcClasses, setNpcClasses] = useState<NPCClassInfo[]>([]);
  const { toast } = useToast();
  
  const { data: partyMembers = [], refetch } = useQuery({
    queryKey: ['party-members', sessionId],
    queryFn: () => getPartyMembers(sessionId),
    refetchInterval: 10000,
  });
  
  const recruitMutation = useMutation({
    mutationFn: ({ npcClass }: { npcClass: string }) => 
      recruitPartyMember(sessionId, npcClass, characterLevel),
    onSuccess: (newMember) => {
      toast({
        title: "Companion Recruited!",
        description: `${newMember.name} has joined your party.`,
      });
      setShowRecruitModal(false);
      refetch();
      queryClient.invalidateQueries({ queryKey: ['solo-session', sessionId] });
    },
    onError: (error: Error) => {
      toast({
        title: "Recruitment Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });
  
  const dismissMutation = useMutation({
    mutationFn: (memberId: string) => dismissPartyMember(sessionId, memberId),
    onSuccess: () => {
      toast({
        title: "Companion Dismissed",
        description: "The companion has left your party.",
      });
      refetch();
    },
  });
  
  const handleOpenRecruit = async () => {
    try {
      const classes = await getNPCClasses();
      setNpcClasses(classes);
      setShowRecruitModal(true);
    } catch {
      toast({
        title: "Error",
        description: "Could not load companion classes",
        variant: "destructive",
      });
    }
  };
  
  const getRoleIcon = (role: string) => {
    switch (role) {
      case 'healer': return '💚';
      case 'tank': return '🛡️';
      case 'striker': return '⚔️';
      case 'controller': return '✨';
      case 'support': return '🎵';
      default: return '👤';
    }
  };
  
  const getRoleColor = (role: string) => {
    switch (role) {
      case 'healer': return 'text-green-400 border-green-600';
      case 'tank': return 'text-blue-400 border-blue-600';
      case 'striker': return 'text-red-400 border-red-600';
      case 'controller': return 'text-purple-400 border-purple-600';
      case 'support': return 'text-yellow-400 border-yellow-600';
      default: return 'text-gray-400 border-gray-600';
    }
  };
  
  return (
    <>
      <Card className="bg-gray-900/90 border-amber-600/50 backdrop-blur">
        <CardHeader className="py-2 px-4">
          <div className="flex items-center justify-between">
            <CardTitle className="text-amber-100 text-sm flex items-center gap-2">
              <Users className="w-4 h-4" /> Party ({partyMembers.length}/3)
            </CardTitle>
            {partyMembers.length < 3 && !isInCombat && (
              <Button
                size="sm"
                variant="ghost"
                className="h-6 px-2 text-amber-400 hover:text-amber-300"
                onClick={handleOpenRecruit}
                data-testid="recruit-companion-btn"
              >
                <Plus className="w-4 h-4" />
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="py-2 px-4 space-y-2">
          {partyMembers.length === 0 ? (
            <div className="text-center text-gray-500 text-xs py-2">
              No companions yet.
              {!isInCombat && (
                <button 
                  className="block mx-auto mt-1 text-amber-500 hover:text-amber-400 underline"
                  onClick={handleOpenRecruit}
                >
                  Recruit one!
                </button>
              )}
            </div>
          ) : (
            partyMembers.map((member) => {
              const hpPercent = (member.currentHp / member.maxHp) * 100;
              return (
                <div 
                  key={member.id} 
                  className={`p-2 rounded border ${getRoleColor(member.role)} bg-gray-800/50`}
                  data-testid={`party-member-${member.id}`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <span>{getRoleIcon(member.role)}</span>
                      <div>
                        <div className="text-sm text-white font-medium">{member.name}</div>
                        <div className="text-[10px] text-gray-400">
                          Lvl {member.level} {member.npcClass}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <Badge variant="outline" className="text-xs text-gray-400 border-gray-600">
                        AC {member.ac}
                      </Badge>
                      {!isInCombat && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-5 w-5 p-0 text-red-400 hover:text-red-300 hover:bg-red-900/30"
                          onClick={() => dismissMutation.mutate(member.id)}
                          title="Dismiss companion"
                          data-testid={`dismiss-${member.id}`}
                        >
                          <XCircle className="w-3 h-3" />
                        </Button>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Heart className="w-3 h-3 text-red-400" />
                    <Progress 
                      value={hpPercent} 
                      className="h-2 flex-1 bg-gray-700"
                    />
                    <span className="text-xs text-red-300 w-12 text-right">
                      {member.currentHp}/{member.maxHp}
                    </span>
                  </div>
                  {member.conditions && member.conditions.length > 0 && (
                    <div className="flex gap-1 mt-1 flex-wrap">
                      {member.conditions.map((c: string) => (
                        <Badge key={c} variant="outline" className="text-[9px] text-yellow-400 border-yellow-500/50 px-1">
                          {c}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
      
      <Dialog open={showRecruitModal} onOpenChange={setShowRecruitModal}>
        <DialogContent className="bg-gray-900 border-amber-600 max-w-md">
          <DialogHeader>
            <DialogTitle className="text-amber-100 flex items-center gap-2">
              <Users className="w-5 h-5" /> Recruit Companion
            </DialogTitle>
            <DialogDescription className="text-gray-400">
              Choose a class for your new companion. They will join at level {characterLevel}.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-2 max-h-[400px] overflow-y-auto py-2">
            {npcClasses.map((cls) => (
              <button
                key={cls.id}
                className={`p-3 rounded border ${getRoleColor(cls.role)} bg-gray-800/50 hover:bg-gray-700/50 transition-colors text-left`}
                onClick={() => recruitMutation.mutate({ npcClass: cls.id })}
                disabled={recruitMutation.isPending}
                data-testid={`recruit-${cls.id}`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-lg">{getRoleIcon(cls.role)}</span>
                  <span className="text-white font-medium">{cls.name}</span>
                </div>
                <div className="text-[10px] text-gray-400 mb-1">
                  d{cls.hitDie} Hit Die | {cls.primaryAbility.toUpperCase()}
                </div>
                <div className="text-[10px] text-gray-500">
                  {cls.roleDescription}
                </div>
                {cls.isSpellcaster && (
                  <Badge variant="outline" className="text-[9px] text-purple-400 border-purple-500/50 mt-1">
                    Spellcaster
                  </Badge>
                )}
              </button>
            ))}
          </div>
          <DialogFooter>
            <Button 
              variant="ghost" 
              onClick={() => setShowRecruitModal(false)}
              className="text-gray-400"
            >
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function ActiveEffectsPanel({ 
  effects,
  concentrationSpell 
}: { 
  effects: ActiveCondition[];
  concentrationSpell?: { spellName: string; duration: number } | null;
}) {
  // Always show the panel so users know it exists
  
  const getEffectColor = (effect: ActiveCondition) => {
    if (effect.damageBonus || effect.advantageOn) return 'border-green-500 bg-green-900/50';
    if (effect.resistances) return 'border-blue-500 bg-blue-900/50';
    if (effect.grantAdvantageToEnemies) return 'border-orange-500 bg-orange-900/50';
    const debuffConditions = ['blinded', 'charmed', 'deafened', 'frightened', 'grappled', 'incapacitated', 
      'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious', 'exhaustion'];
    if (debuffConditions.some(c => effect.id.toLowerCase().includes(c))) {
      return 'border-red-500 bg-red-900/50';
    }
    return 'border-purple-500 bg-purple-900/50';
  };
  
  const getDurationText = (duration: number) => {
    if (duration === -1) return 'Permanent';
    if (duration === 0) return 'Ending';
    return `${duration} rd${duration !== 1 ? 's' : ''}`;
  };
  
  const getEffectIcon = (effect: ActiveCondition) => {
    if (effect.id.includes('rage')) return '💢';
    if (effect.id.includes('bless')) return '✨';
    if (effect.id.includes('shield') || effect.id.includes('blade-ward')) return '🛡️';
    if (effect.id.includes('haste')) return '⚡';
    if (effect.id.includes('poison')) return '☠️';
    if (effect.id.includes('blind')) return '👁️';
    if (effect.id.includes('stun')) return '💫';
    if (effect.id.includes('charm')) return '💖';
    if (effect.id.includes('mage-armor')) return '🧥';
    if (effect.id.includes('protection')) return '✝️';
    if (effect.damageBonus) return '⚔️';
    if (effect.resistances) return '🛡️';
    return '✧';
  };
  
  return (
    <Card className="bg-gray-900/90 border-amber-600/50 backdrop-blur">
      <CardHeader className="py-2 px-4">
        <CardTitle className="text-amber-100 text-sm flex items-center gap-2">
          <Clock className="w-4 h-4" /> Active Effects
        </CardTitle>
      </CardHeader>
      <CardContent className="py-2 px-4 space-y-2">
        {/* Concentration Spell */}
        {concentrationSpell && (
          <div className="p-2 rounded border border-yellow-500 bg-yellow-900/30 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-lg">🎯</span>
              <div>
                <div className="text-sm text-yellow-300 font-medium">{concentrationSpell.spellName}</div>
                <div className="text-[10px] text-yellow-400/70">Concentration</div>
              </div>
            </div>
            <Badge variant="outline" className="text-yellow-400 border-yellow-500/50">
              {concentrationSpell.duration === -1 ? '∞' : `${concentrationSpell.duration} rd`}
            </Badge>
          </div>
        )}
        
        {/* Active Conditions/Buffs */}
        {effects.map((effect, idx) => (
          <div 
            key={`${effect.id}-${idx}`} 
            className={`p-2 rounded border ${getEffectColor(effect)} flex items-center justify-between`}
          >
            <div className="flex items-center gap-2">
              <span className="text-lg">{getEffectIcon(effect)}</span>
              <div>
                <div className="text-sm text-white font-medium">{effect.name}</div>
                <div className="text-[10px] text-gray-400 truncate max-w-[150px]">{effect.source}</div>
              </div>
            </div>
            <div className="flex flex-col items-end">
              <Badge 
                variant="outline" 
                className={`
                  ${effect.duration <= 1 && effect.duration !== -1 ? 'text-red-400 border-red-500/50 animate-pulse' : 
                    effect.duration === -1 ? 'text-blue-400 border-blue-500/50' : 
                    'text-gray-300 border-gray-500/50'}
                `}
              >
                {getDurationText(effect.duration)}
              </Badge>
              {effect.endTrigger && (
                <span className="text-[9px] text-gray-500 mt-0.5">
                  Ends: {effect.endTrigger.replace(/_/g, ' ')}
                </span>
              )}
            </div>
          </div>
        ))}
        
        {effects.length === 0 && !concentrationSpell && (
          <div className="text-center text-gray-500 text-xs py-2">
            No active effects
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function CombatLog({ logs }: { logs: any[] }) {
  const bottomRef = useRef<HTMLDivElement>(null);
  
  useEffect(() => {
    if (bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs]);
  
  return (
    <Card className="bg-gray-900/90 border-amber-600/50 backdrop-blur h-48">
      <CardHeader className="py-2 px-4">
        <CardTitle className="text-amber-100 text-sm flex items-center gap-2">
          <Swords className="w-4 h-4" /> Combat Log
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <ScrollArea className="h-32 px-4">
          {logs.map((log, idx) => (
            <div key={log.id || idx} className="text-xs py-1 border-b border-gray-800 last:border-0">
              <span className={`
                ${log.type === 'attack' ? 'text-red-400' :
                  log.type === 'movement' ? 'text-blue-400' :
                  log.type === 'narrative' ? 'text-purple-400' :
                  log.type === 'discovery' ? 'text-yellow-400' :
                  'text-gray-400'}
              `}>
                [{log.type}]
              </span>{' '}
              <span className="text-gray-300">
                {log.result || log.payload?.message || JSON.stringify(log.payload)}
              </span>
            </div>
          ))}
          {logs.length === 0 && (
            <div className="text-gray-500 text-xs py-4 text-center">
              No actions yet...
            </div>
          )}
          <div ref={bottomRef} />
        </ScrollArea>
      </CardContent>
    </Card>
  );
}

function RestModal({ 
  isOpen, 
  onClose, 
  sessionId, 
  character, 
  session,
  onRestComplete,
  onEncounterTriggered
}: { 
  isOpen: boolean; 
  onClose: () => void; 
  sessionId: string; 
  character: Character; 
  session: SoloSession;
  onRestComplete: (result: any) => void;
  onEncounterTriggered: (encounterId: string) => void;
}) {
  const [restType, setRestType] = useState<'short' | 'long'>('short');
  const [hitDiceToSpend, setHitDiceToSpend] = useState(0);
  const [isResting, setIsResting] = useState(false);
  const [restResult, setRestResult] = useState<any>(null);

  const hitDiceRemaining = session.hitDiceRemaining ?? character.level;
  const hitDiceMax = character.level;
  const currentHp = session.currentHp ?? 0;
  const maxHp = session.maxHp ?? calculateMaxHP(character);

  const getHitDieType = (className: string): number => {
    const classHitDice: Record<string, number> = {
      'barbarian': 12,
      'fighter': 10, 'paladin': 10, 'ranger': 10,
      'bard': 8, 'cleric': 8, 'druid': 8, 'monk': 8, 'rogue': 8, 'warlock': 8,
      'sorcerer': 6, 'wizard': 6,
    };
    return classHitDice[className.toLowerCase()] || 8;
  };

  const hitDieType = getHitDieType(character.class);
  const conMod = Math.floor((character.con - 10) / 2);

  const handleRest = async () => {
    setIsResting(true);
    try {
      const result = await takeRest(sessionId, restType, restType === 'short' ? hitDiceToSpend : 0);
      setRestResult(result);
      if (result.success) {
        onRestComplete(result);
      }
    } catch (error: any) {
      setRestResult({ success: false, error: error.message });
    }
    setIsResting(false);
  };

  const handleClose = () => {
    setRestResult(null);
    setHitDiceToSpend(0);
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="bg-gray-900 border-amber-600/50 text-amber-100 max-w-md">
        <DialogHeader>
          <DialogTitle className="text-amber-200 flex items-center gap-2">
            {restType === 'short' ? <Clock className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            Take a Rest
          </DialogTitle>
          <DialogDescription className="text-gray-400">
            Recover HP, hit dice, and class features
          </DialogDescription>
        </DialogHeader>

        {restResult ? (
          <div className="space-y-4">
            {restResult.success ? (
              <div className="text-center space-y-3">
                <div className="text-4xl">
                  {restType === 'long' ? '🌙' : '⏱️'}
                </div>
                <p className="text-green-400 font-semibold">
                  {restResult.message}
                </p>
                {restResult.healing > 0 && (
                  <div className="text-lg text-green-300">
                    +{restResult.healing} HP healed
                  </div>
                )}
                {restResult.healingRolls && restResult.healingRolls.length > 0 && (
                  <div className="text-sm text-gray-400">
                    Dice rolls: {restResult.healingRolls.join(', ')} (+{conMod} CON each)
                  </div>
                )}
                {restResult.resourcesRecovered && restResult.resourcesRecovered.length > 0 && (
                  <div className="text-sm text-blue-300">
                    Recovered: {restResult.resourcesRecovered.join(', ')}
                  </div>
                )}
                <div className="text-amber-300">
                  HP: {restResult.currentHp}/{restResult.maxHp} | Hit Dice: {restResult.hitDiceRemaining}/{restResult.hitDiceMax}
                </div>
              </div>
            ) : restResult.interrupted ? (
              <div className="text-center space-y-3">
                <div className="text-4xl">⚔️</div>
                <p className="text-red-400 font-semibold">
                  {restResult.message}
                </p>
                {restResult.encounterId && (
                  <p className="text-amber-300 text-sm">
                    Prepare for battle!
                  </p>
                )}
              </div>
            ) : (
              <div className="text-center space-y-3">
                <div className="text-4xl">❌</div>
                <p className="text-red-400 font-semibold">
                  {restResult.error}
                </p>
              </div>
            )}
            <Button 
              onClick={() => {
                if (restResult.interrupted && restResult.encounterId) {
                  onEncounterTriggered(restResult.encounterId);
                  setRestResult(null);
                  setHitDiceToSpend(0);
                  onClose();
                } else {
                  handleClose();
                }
              }} 
              className={`w-full ${restResult.interrupted && restResult.encounterId ? 'bg-red-600 hover:bg-red-700' : 'bg-amber-600 hover:bg-amber-700'}`}
            >
              {restResult.interrupted && restResult.encounterId ? 'Fight!' : 'Continue'}
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex gap-2">
              <Button
                variant={restType === 'short' ? 'default' : 'outline'}
                className={`flex-1 ${restType === 'short' ? 'bg-blue-600' : 'border-gray-600'}`}
                onClick={() => setRestType('short')}
                data-testid="button-short-rest"
              >
                <Clock className="w-4 h-4 mr-2" />
                Short Rest
              </Button>
              <Button
                variant={restType === 'long' ? 'default' : 'outline'}
                className={`flex-1 ${restType === 'long' ? 'bg-indigo-600' : 'border-gray-600'}`}
                onClick={() => setRestType('long')}
                data-testid="button-long-rest"
              >
                <Moon className="w-4 h-4 mr-2" />
                Long Rest
              </Button>
            </div>

            <div className="bg-gray-800 rounded-lg p-4 space-y-3">
              {restType === 'short' ? (
                <>
                  <p className="text-sm text-gray-300">
                    <strong>Short Rest (1 hour):</strong> Spend hit dice to recover HP. 
                    Short rest features will recharge.
                  </p>
                  <div className="text-sm text-gray-400">
                    25% chance of random encounter
                  </div>

                  <div className="border-t border-gray-700 pt-3">
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-amber-200">Hit Dice to Spend:</span>
                      <span className="text-amber-400">
                        {hitDiceRemaining}d{hitDieType} available
                      </span>
                    </div>

                    <div className="flex items-center justify-center gap-4">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setHitDiceToSpend(Math.max(0, hitDiceToSpend - 1))}
                        disabled={hitDiceToSpend <= 0}
                        className="border-gray-600"
                      >
                        <Minus className="w-4 h-4" />
                      </Button>
                      <span className="text-2xl font-bold text-amber-100 w-12 text-center">
                        {hitDiceToSpend}
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setHitDiceToSpend(Math.min(hitDiceRemaining, hitDiceToSpend + 1))}
                        disabled={hitDiceToSpend >= hitDiceRemaining || currentHp >= maxHp}
                        className="border-gray-600"
                      >
                        <Plus className="w-4 h-4" />
                      </Button>
                    </div>

                    {hitDiceToSpend > 0 && (
                      <p className="text-center text-sm text-gray-400 mt-2">
                        Expected healing: {hitDiceToSpend}d{hitDieType}+{hitDiceToSpend * Math.max(0, conMod)} 
                        ({Math.floor(hitDiceToSpend * ((hitDieType + 1) / 2 + conMod))}-{hitDiceToSpend * (hitDieType + conMod)} HP)
                      </p>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <p className="text-sm text-gray-300">
                    <strong>Long Rest (8 hours):</strong> Recover all HP, half your hit dice,
                    all spell slots, and all class features.
                  </p>
                  <div className="text-sm text-gray-400">
                    15% chance of random encounter • Once per 24 hours
                  </div>
                  <div className="text-sm text-green-300 mt-2">
                    Will recover: {maxHp - currentHp} HP, {Math.max(1, Math.floor(hitDiceMax / 2))} hit dice
                  </div>
                </>
              )}

              <div className="flex justify-between text-sm pt-2 border-t border-gray-700">
                <span className="text-red-400">Current HP:</span>
                <span>{currentHp}/{maxHp}</span>
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={handleClose} className="border-gray-600">
                Cancel
              </Button>
              <Button 
                onClick={handleRest} 
                disabled={isResting || (restType === 'short' && hitDiceToSpend === 0 && currentHp >= maxHp)}
                className={restType === 'long' ? 'bg-indigo-600 hover:bg-indigo-700' : 'bg-blue-600 hover:bg-blue-700'}
                data-testid="button-confirm-rest"
              >
                {isResting ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Resting...
                  </>
                ) : (
                  <>
                    {restType === 'short' ? <Clock className="w-4 h-4 mr-2" /> : <Moon className="w-4 h-4 mr-2" />}
                    Take {restType === 'short' ? 'Short' : 'Long'} Rest
                  </>
                )}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

interface LevelUpModalProps {
  isOpen: boolean;
  onClose: () => void;
  characterId: string;
  character: Character;
  onLevelUpComplete: (result: any) => void;
}

function LevelUpModal({ isOpen, onClose, characterId, character, onLevelUpComplete }: LevelUpModalProps) {
  const [isLeveling, setIsLeveling] = useState(false);
  const [levelUpResult, setLevelUpResult] = useState<any>(null);
  const [asiChoices, setAsiChoices] = useState<Record<string, number>>({});
  const [showASI, setShowASI] = useState(false);
  const { toast } = useToast();

  const currentLevel = character.level;
  const newLevel = currentLevel + 1;
  
  const ASI_LEVELS = [4, 8, 12, 16, 19];
  const FIGHTER_EXTRA_ASI = [6, 14];
  const ROGUE_EXTRA_ASI = [10];
  
  const hasASI = ASI_LEVELS.includes(newLevel) || 
    (character.class.toLowerCase() === 'fighter' && FIGHTER_EXTRA_ASI.includes(newLevel)) ||
    (character.class.toLowerCase() === 'rogue' && ROGUE_EXTRA_ASI.includes(newLevel));
  
  const CLASS_HIT_DICE: Record<string, number> = {
    barbarian: 12, fighter: 10, paladin: 10, ranger: 10,
    monk: 8, cleric: 8, druid: 8, bard: 8, rogue: 8, warlock: 8,
    sorcerer: 6, wizard: 6,
  };
  
  const hitDie = CLASS_HIT_DICE[character.class.toLowerCase()] || 8;
  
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
  
  const handleLevelUp = async () => {
    if (hasASI && totalASI !== 2) {
      toast({
        title: "Incomplete ASI",
        description: "You must distribute all 2 ability score points.",
        variant: "destructive",
      });
      return;
    }
    
    setIsLeveling(true);
    try {
      const res = await fetch(`/api/characters/${characterId}/level-up`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          asiChoices: hasASI ? { abilities: asiChoices } : undefined 
        }),
      });
      
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to level up");
      }
      
      const result = await res.json();
      setLevelUpResult(result);
    } catch (error: any) {
      toast({
        title: "Level Up Failed",
        description: error.message,
        variant: "destructive",
      });
    }
    setIsLeveling(false);
  };
  
  const handleComplete = () => {
    if (levelUpResult) {
      onLevelUpComplete(levelUpResult);
    }
    setLevelUpResult(null);
    setAsiChoices({});
    setShowASI(false);
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleComplete}>
      <DialogContent className="bg-gray-900 border-amber-600/50 text-amber-100 max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-amber-200 flex items-center gap-2 text-xl">
            <Sparkles className="w-6 h-6 text-yellow-400" />
            Level Up!
          </DialogTitle>
          <DialogDescription className="text-gray-400">
            {character.name} is ready to advance to level {newLevel}!
          </DialogDescription>
        </DialogHeader>

        {levelUpResult ? (
          <div className="space-y-4">
            <div className="text-center space-y-4 py-4">
              <div className="text-6xl">🎉</div>
              <div className="text-2xl font-bold text-amber-200">
                Level {levelUpResult.levelUp.newLevel}!
              </div>
              
              <div className="bg-gray-800 rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-red-400 flex items-center gap-2">
                    <Heart className="w-5 h-5" /> HP Increase
                  </span>
                  <span className="text-green-400 text-lg font-bold">
                    +{levelUpResult.levelUp.hpGain.total}
                  </span>
                </div>
                <div className="text-sm text-gray-400">
                  Rolled 2d{levelUpResult.levelUp.hpGain.hitDie}: {levelUpResult.levelUp.hpGain.roll1} and {levelUpResult.levelUp.hpGain.roll2} 
                  (kept {levelUpResult.levelUp.hpGain.dieResult}) + {levelUpResult.levelUp.hpGain.conMod} CON
                </div>
                <div className="text-amber-300">
                  Max HP: {levelUpResult.levelUp.oldMaxHp} → {levelUpResult.levelUp.newMaxHp}
                </div>
              </div>
              
              {levelUpResult.levelUp.newFeatures && levelUpResult.levelUp.newFeatures.length > 0 && (
                <div className="bg-gray-800 rounded-lg p-4 text-left space-y-2">
                  <div className="text-amber-200 font-semibold flex items-center gap-2">
                    <BookOpen className="w-5 h-5" /> New Features
                  </div>
                  {levelUpResult.levelUp.newFeatures.map((feature: any, idx: number) => (
                    <div key={idx} className="border-l-2 border-amber-600 pl-3">
                      <div className="text-amber-100 font-medium">{feature.name}</div>
                      <div className="text-sm text-gray-400">{feature.description}</div>
                    </div>
                  ))}
                </div>
              )}
              
              {levelUpResult.levelUp.asiApplied && (
                <div className="bg-gray-800 rounded-lg p-4 text-left">
                  <div className="text-amber-200 font-semibold mb-2">Ability Score Increase</div>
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
                <div className="bg-gray-800 rounded-lg p-4 text-left">
                  <div className="text-amber-200 font-semibold mb-2 flex items-center gap-2">
                    <Wand2 className="w-5 h-5" /> Spell Slots Updated
                  </div>
                  <div className="flex gap-2 flex-wrap">
                    {Object.entries(levelUpResult.levelUp.newSpellSlots).map(([level, slots]) => (
                      <Badge key={level} variant="outline" className="border-purple-500 text-purple-300">
                        Level {level}: {slots as number} slots
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>
            
            <Button 
              onClick={handleComplete}
              className="w-full bg-amber-600 hover:bg-amber-700"
              data-testid="button-level-up-complete"
            >
              Continue Adventuring
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="bg-gray-800 rounded-lg p-4 space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-gray-300">Current Level</span>
                <span className="text-amber-200 font-bold text-lg">{currentLevel}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-300">New Level</span>
                <span className="text-green-400 font-bold text-lg">{newLevel}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-300">Hit Die</span>
                <span className="text-amber-200">
                  2d{hitDie} (take highest) + CON modifier
                </span>
              </div>
            </div>
            
            {hasASI && (
              <div className="bg-gray-800 rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-amber-200 font-semibold">Ability Score Improvement</div>
                  <Badge className={totalASI === 2 ? "bg-green-600" : "bg-yellow-600"}>
                    {totalASI}/2 points
                  </Badge>
                </div>
                <p className="text-sm text-gray-400">
                  Distribute 2 points among your abilities (max 20 per ability).
                </p>
                
                <div className="grid grid-cols-2 gap-2">
                  {['str', 'dex', 'con', 'int', 'wis', 'cha'].map(ability => {
                    const current = getAbilityValue(ability);
                    const bonus = asiChoices[ability] || 0;
                    const canIncrease = current + bonus < 20 && totalASI < 2;
                    
                    return (
                      <div key={ability} className="flex items-center justify-between bg-gray-700 rounded p-2">
                        <div>
                          <span className="text-amber-200 font-medium uppercase">{ability}</span>
                          <span className="text-gray-400 ml-2">{current}</span>
                          {bonus > 0 && <span className="text-green-400 ml-1">+{bonus}</span>}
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
              <Button variant="outline" onClick={onClose} className="border-gray-600">
                Cancel
              </Button>
              <Button 
                onClick={handleLevelUp}
                disabled={isLeveling || (hasASI && totalASI !== 2)}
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
                    <Sparkles className="w-4 h-4 mr-2" />
                    Level Up!
                  </>
                )}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

interface MissionCompleteModalProps {
  isOpen: boolean;
  onClose: () => void;
  message: string;
  xpReward: number;
  rewardOptions: MissionReward[];
  onClaimReward: (rewardIndex: number, xpReward: number) => void;
}

function MissionCompleteModal({ isOpen, onClose, message, xpReward, rewardOptions, onClaimReward }: MissionCompleteModalProps) {
  const [selectedReward, setSelectedReward] = useState<number | null>(null);
  
  const handleClaim = () => {
    if (selectedReward !== null) {
      const reward = rewardOptions[selectedReward];
      const totalXP = reward.type === 'bonus_xp' ? xpReward + reward.value : xpReward;
      onClaimReward(selectedReward, totalXP);
    }
  };
  
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="bg-gray-900 border-2 border-amber-600 max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-2xl font-display text-amber-400 flex items-center gap-2">
            <Star className="w-6 h-6 text-yellow-400 fill-yellow-400" />
            Mission Complete!
          </DialogTitle>
          <DialogDescription className="text-amber-200/80">
            {message}
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-4">
          <div className="text-center py-4 bg-amber-900/30 rounded-lg border border-amber-600/50">
            <div className="text-amber-400 text-sm">Base XP Reward</div>
            <div className="text-2xl font-bold text-amber-100">+{xpReward} XP</div>
          </div>
          
          <div className="space-y-2">
            <div className="text-amber-200 font-medium">Choose Your Reward:</div>
            {rewardOptions.map((reward, index) => (
              <div
                key={index}
                onClick={() => setSelectedReward(index)}
                className={`p-3 rounded-lg border cursor-pointer transition-all ${
                  selectedReward === index 
                    ? 'border-amber-500 bg-amber-900/50' 
                    : 'border-gray-700 bg-gray-800/50 hover:border-amber-600/50'
                }`}
                data-testid={`reward-option-${index}`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    {reward.type === 'gold' && <Coins className="w-5 h-5 text-yellow-400" />}
                    {reward.type === 'item' && <Package className="w-5 h-5 text-purple-400" />}
                    {reward.type === 'bonus_xp' && <Sparkles className="w-5 h-5 text-blue-400" />}
                    <div>
                      <div className="text-amber-100 font-medium">{reward.name}</div>
                      <div className="text-xs text-gray-400">{reward.description}</div>
                    </div>
                  </div>
                  {reward.rarity && (
                    <span className={`text-xs px-2 py-1 rounded ${
                      reward.rarity === 'common' ? 'bg-gray-700 text-gray-300' :
                      reward.rarity === 'uncommon' ? 'bg-green-900/50 text-green-400' :
                      reward.rarity === 'rare' ? 'bg-blue-900/50 text-blue-400' :
                      'bg-purple-900/50 text-purple-400'
                    }`}>
                      {reward.rarity}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
        
        <DialogFooter>
          <Button
            onClick={handleClaim}
            disabled={selectedReward === null}
            className="w-full bg-amber-600 hover:bg-amber-700"
            data-testid="button-claim-reward"
          >
            <Trophy className="w-4 h-4 mr-2" />
            Claim Reward
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const HEX_SIZE_COMBAT = 45;

// Spell targeting interface
interface SpellTargetingState {
  spellName: string;
  range: number; // in feet
  areaOfEffect?: { type: 'sphere' | 'cone' | 'line' | 'cube' | 'cylinder'; size: number };
  targetType: 'creature' | 'self' | 'area' | 'object';
  isSelfOnly?: boolean;
}

// Hex coordinate math helpers using axial coordinates (q, r) with s = -q - r
function hexDistance(a: { q: number; r: number }, b: { q: number; r: number }): number {
  return Math.max(Math.abs(a.q - b.q), Math.abs(a.r - b.r), Math.abs((a.q + a.r) - (b.q + b.r)));
}

// 6 hex directions in axial coordinates
const HEX_DIRECTIONS = [
  { q: 1, r: 0 },   // East
  { q: 1, r: -1 },  // Northeast
  { q: 0, r: -1 },  // Northwest
  { q: -1, r: 0 },  // West
  { q: -1, r: 1 },  // Southwest
  { q: 0, r: 1 },   // Southeast
];

// Get the closest hex direction index based on target position
function getHexDirection(origin: { q: number; r: number }, target: { q: number; r: number }): number {
  const dq = target.q - origin.q;
  const dr = target.r - origin.r;
  
  // Convert to angle and find closest hex direction
  const angle = Math.atan2(dr - dq * 0.5, dq * Math.sqrt(3) / 2);
  const normalized = ((angle + Math.PI * 2) % (Math.PI * 2));
  const dirIndex = Math.round(normalized / (Math.PI / 3)) % 6;
  return dirIndex;
}

// Helper to get hexes within a sphere/circle radius from center
function getHexesInSphere(center: { q: number; r: number }, radiusFeet: number): { q: number; r: number }[] {
  const radiusHexes = Math.floor(radiusFeet / 5);
  const hexes: { q: number; r: number }[] = [];
  
  for (let dq = -radiusHexes; dq <= radiusHexes; dq++) {
    for (let dr = -radiusHexes; dr <= radiusHexes; dr++) {
      const ds = -dq - dr;
      if (Math.max(Math.abs(dq), Math.abs(dr), Math.abs(ds)) <= radiusHexes) {
        hexes.push({ q: center.q + dq, r: center.r + dr });
      }
    }
  }
  return hexes;
}

// Helper to get hexes in a cone emanating from origin toward target
// D&D 5e cone: originates from caster, spreads in a direction
function getHexesInCone(
  origin: { q: number; r: number },
  target: { q: number; r: number },
  sizeFeet: number
): { q: number; r: number }[] {
  const hexes: { q: number; r: number }[] = [];
  const sizeHexes = Math.floor(sizeFeet / 5);
  
  if (sizeHexes === 0) return hexes;
  
  // Get primary direction
  const primaryDir = getHexDirection(origin, target);
  
  // Cone spreads: at distance d, it's d hexes wide (roughly 60° arc)
  // Use a fan pattern expanding from origin
  for (let dist = 1; dist <= sizeHexes; dist++) {
    // Width at this distance: roughly dist hexes on each side of center line
    const width = Math.floor((dist + 1) / 2);
    
    // Walk along the primary direction
    const dir = HEX_DIRECTIONS[primaryDir];
    const centerQ = origin.q + dir.q * dist;
    const centerR = origin.r + dir.r * dist;
    
    // Add center hex
    hexes.push({ q: centerQ, r: centerR });
    
    // Add hexes to the left and right of center line
    const leftDir = HEX_DIRECTIONS[(primaryDir + 1) % 6];
    const rightDir = HEX_DIRECTIONS[(primaryDir + 5) % 6];
    
    for (let w = 1; w <= width; w++) {
      // Check if perpendicular hexes are within cone distance
      const leftQ = centerQ + leftDir.q * w;
      const leftR = centerR + leftDir.r * w;
      if (hexDistance(origin, { q: leftQ, r: leftR }) <= sizeHexes) {
        hexes.push({ q: leftQ, r: leftR });
      }
      
      const rightQ = centerQ + rightDir.q * w;
      const rightR = centerR + rightDir.r * w;
      if (hexDistance(origin, { q: rightQ, r: rightR }) <= sizeHexes) {
        hexes.push({ q: rightQ, r: rightR });
      }
    }
  }
  
  return hexes;
}

// Helper to draw a hex line using lerp
function hexLerp(a: { q: number; r: number }, b: { q: number; r: number }, t: number): { q: number; r: number } {
  return {
    q: a.q + (b.q - a.q) * t,
    r: a.r + (b.r - a.r) * t
  };
}

function hexRound(q: number, r: number): { q: number; r: number } {
  let s = -q - r;
  let rq = Math.round(q);
  let rr = Math.round(r);
  let rs = Math.round(s);
  
  const qDiff = Math.abs(rq - q);
  const rDiff = Math.abs(rr - r);
  const sDiff = Math.abs(rs - s);
  
  if (qDiff > rDiff && qDiff > sDiff) {
    rq = -rr - rs;
  } else if (rDiff > sDiff) {
    rr = -rq - rs;
  }
  
  return { q: rq, r: rr };
}

// Helper to get hexes in a line from origin toward target
// D&D 5e line: originates from caster in a direction
function getHexesInLine(
  origin: { q: number; r: number },
  target: { q: number; r: number },
  lengthFeet: number,
  widthFeet: number = 5
): { q: number; r: number }[] {
  const hexes: { q: number; r: number }[] = [];
  const lengthHexes = Math.floor(lengthFeet / 5);
  const widthHexes = Math.max(0, Math.floor(widthFeet / 5) - 1);
  
  const dist = hexDistance(origin, target);
  if (dist === 0) {
    // If target is on origin, use a default direction
    for (let i = 1; i <= lengthHexes; i++) {
      hexes.push({ q: origin.q + i, r: origin.r });
    }
    return hexes;
  }
  
  // Create an extended target point for the line
  const extendedTarget = {
    q: origin.q + (target.q - origin.q) * (lengthHexes / dist),
    r: origin.r + (target.r - origin.r) * (lengthHexes / dist)
  };
  
  // Sample points along the line
  const n = lengthHexes + 1;
  const seen = new Set<string>();
  
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const lerped = hexLerp(origin, extendedTarget, t);
    const hex = hexRound(lerped.q, lerped.r);
    const key = `${hex.q},${hex.r}`;
    
    if (!seen.has(key) && hexDistance(origin, hex) <= lengthHexes && hexDistance(origin, hex) > 0) {
      seen.add(key);
      hexes.push(hex);
      
      // Add width (perpendicular hexes)
      if (widthHexes > 0) {
        // Get perpendicular directions
        const primaryDir = getHexDirection(origin, target);
        const leftDir = HEX_DIRECTIONS[(primaryDir + 1) % 6];
        const rightDir = HEX_DIRECTIONS[(primaryDir + 5) % 6];
        
        for (let w = 1; w <= widthHexes; w++) {
          const leftHex = { q: hex.q + leftDir.q * w, r: hex.r + leftDir.r * w };
          const rightHex = { q: hex.q + rightDir.q * w, r: hex.r + rightDir.r * w };
          const leftKey = `${leftHex.q},${leftHex.r}`;
          const rightKey = `${rightHex.q},${rightHex.r}`;
          
          if (!seen.has(leftKey)) {
            seen.add(leftKey);
            hexes.push(leftHex);
          }
          if (!seen.has(rightKey)) {
            seen.add(rightKey);
            hexes.push(rightHex);
          }
        }
      }
    }
  }
  
  return hexes;
}

// Helper to get hexes in a cube (square area in hex grid)
function getHexesInCube(center: { q: number; r: number }, sizeFeet: number): { q: number; r: number }[] {
  // Cube in D&D is measured from edge, so a 15ft cube has radius ~1.5 hexes
  const radiusHexes = Math.ceil(sizeFeet / 10);
  return getHexesInSphere(center, radiusHexes * 5);
}

const TERRAIN_TEXTURES: Record<string, { base: string; pattern?: string; border?: string }> = {
  floor: { base: '#4a4a3a', pattern: '#3d3d2d', border: '#5a5a4a' },
  wall: { base: '#2a2a2a', pattern: '#1a1a1a', border: '#3a3a3a' },
  door: { base: '#6b4423', pattern: '#5a3818', border: '#8b6243' },
  water: { base: '#2a4a6a', pattern: '#1a3a5a', border: '#3a5a7a' },
  grass: { base: '#3a5a2a', pattern: '#2a4a1a', border: '#4a6a3a' },
  stone: { base: '#5a5a5a', pattern: '#4a4a4a', border: '#6a6a6a' },
  treasure: { base: '#6a5a2a', pattern: '#5a4a1a', border: '#8a7a4a' },
  monster_spawn: { base: '#5a3a3a', pattern: '#4a2a2a', border: '#7a4a4a' },
};

const MONSTER_ICONS: Record<string, { color: string; symbol: string; bgColor: string }> = {
  goblin: { color: '#90EE90', symbol: 'G', bgColor: '#2d5a2d' },
  skeleton: { color: '#E8E8E8', symbol: '☠', bgColor: '#4a4a4a' },
  wolf: { color: '#8B4513', symbol: 'W', bgColor: '#3d2817' },
  orc: { color: '#228B22', symbol: 'O', bgColor: '#1a4a1a' },
  zombie: { color: '#9ACD32', symbol: 'Z', bgColor: '#3a4a2a' },
  giant_rat: { color: '#8B8B83', symbol: 'R', bgColor: '#4a4a43' },
  kobold: { color: '#CD853F', symbol: 'K', bgColor: '#5a3a1a' },
  bandit: { color: '#DC143C', symbol: 'B', bgColor: '#5a1a1a' },
  default: { color: '#FF6347', symbol: '?', bgColor: '#4a2a2a' },
};

interface NPCPartyMemberDisplay {
  id: string;
  name: string;
  npcClass: string;
  role: string;
  currentHp: number;
  maxHp: number;
  position: { q: number; r: number };
}

function CombatHexGrid({ 
  map, 
  playerPosition, 
  monsters,
  npcPartyMembers,
  npcPositions,
  onHexClick,
  onMonsterClick,
  selectedHex,
  selectedMonster,
  movementRange,
  playerPortrait,
  attackRange,
  rangedAttackRange,
  spellTargeting,
  onCancelSpellTargeting,
  onConfirmSpellTarget
}: { 
  map: SoloMap;
  playerPosition: { q: number; r: number };
  monsters: MonsterInstance[];
  npcPartyMembers?: NPCPartyMemberDisplay[];
  npcPositions?: Record<string, { q: number; r: number }>;
  onHexClick: (q: number, r: number) => void;
  onMonsterClick: (monster: MonsterInstance) => void;
  selectedHex: { q: number; r: number } | null;
  selectedMonster: MonsterInstance | null;
  movementRange: number;
  playerPortrait?: string;
  attackRange?: number;  // Melee attack range in feet (5 for most)
  rangedAttackRange?: number; // Ranged attack range in feet (60-120)
  spellTargeting?: SpellTargetingState | null;
  onCancelSpellTargeting?: () => void;
  onConfirmSpellTarget?: (monster: MonsterInstance) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [hoverHex, setHoverHex] = useState<{ q: number; r: number } | null>(null);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [lastPanPoint, setLastPanPoint] = useState({ x: 0, y: 0 });
  const [canvasSize, setCanvasSize] = useState({ width: 800, height: 600 });
  const [playerImage, setPlayerImage] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    if (playerPortrait) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => setPlayerImage(img);
      img.src = playerPortrait;
    }
  }, [playerPortrait]);

  useEffect(() => {
    const updateSize = () => {
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        setCanvasSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  useEffect(() => {
    if (playerPosition && canvasSize.width > 0) {
      const centerX = canvasSize.width / 2;
      const centerY = canvasSize.height / 2;
      const playerPixel = {
        x: HEX_SIZE_COMBAT * (3/2 * playerPosition.q),
        y: HEX_SIZE_COMBAT * (Math.sqrt(3)/2 * playerPosition.q + Math.sqrt(3) * playerPosition.r)
      };
      setPan({ x: centerX - playerPixel.x, y: centerY - playerPixel.y });
    }
  }, [playerPosition.q, playerPosition.r, canvasSize.width, canvasSize.height]);

  const hexToPixel = (q: number, r: number) => {
    const x = HEX_SIZE_COMBAT * (3/2 * q) + pan.x;
    const y = HEX_SIZE_COMBAT * (Math.sqrt(3)/2 * q + Math.sqrt(3) * r) + pan.y;
    return { x, y };
  };

  const pixelToHex = (x: number, y: number) => {
    const adjustedX = x - pan.x;
    const adjustedY = y - pan.y;
    const q = (2/3 * adjustedX) / HEX_SIZE_COMBAT;
    const r = (-1/3 * adjustedX + Math.sqrt(3)/3 * adjustedY) / HEX_SIZE_COMBAT;
    const s = -q - r;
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

  const drawHexWithTexture = (ctx: CanvasRenderingContext2D, x: number, y: number, terrain: string, contents?: string) => {
    const texture = TERRAIN_TEXTURES[contents || terrain] || TERRAIN_TEXTURES[terrain] || TERRAIN_TEXTURES.floor;
    
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const angle = 2 * Math.PI / 6 * (i + 0.5);
      const px = x + HEX_SIZE_COMBAT * Math.cos(angle);
      const py = y + HEX_SIZE_COMBAT * Math.sin(angle);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();

    const gradient = ctx.createRadialGradient(x, y, 0, x, y, HEX_SIZE_COMBAT);
    gradient.addColorStop(0, texture.base);
    gradient.addColorStop(0.7, texture.pattern || texture.base);
    gradient.addColorStop(1, texture.border || texture.base);
    ctx.fillStyle = gradient;
    ctx.fill();

    if (terrain === 'floor' || terrain === 'grass') {
      ctx.save();
      ctx.globalAlpha = 0.1;
      for (let i = 0; i < 5; i++) {
        const dotX = x + (Math.random() - 0.5) * HEX_SIZE_COMBAT * 1.2;
        const dotY = y + (Math.random() - 0.5) * HEX_SIZE_COMBAT * 1.2;
        ctx.beginPath();
        ctx.arc(dotX, dotY, 2, 0, Math.PI * 2);
        ctx.fillStyle = '#000';
        ctx.fill();
      }
      ctx.restore();
    }

    if (terrain === 'wall') {
      ctx.save();
      ctx.globalAlpha = 0.3;
      ctx.strokeStyle = '#555';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 10, y - 5);
      ctx.lineTo(x + 10, y - 5);
      ctx.moveTo(x - 5, y + 5);
      ctx.lineTo(x + 15, y + 5);
      ctx.stroke();
      ctx.restore();
    }

    if (terrain === 'door') {
      ctx.save();
      ctx.fillStyle = '#4a3010';
      ctx.fillRect(x - 8, y - 12, 16, 24);
      ctx.fillStyle = '#8a7030';
      ctx.beginPath();
      ctx.arc(x + 4, y, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (terrain === 'water') {
      ctx.save();
      ctx.globalAlpha = 0.4;
      ctx.strokeStyle = '#6af';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x - 15, y);
      ctx.quadraticCurveTo(x - 7, y - 5, x, y);
      ctx.quadraticCurveTo(x + 7, y + 5, x + 15, y);
      ctx.stroke();
      ctx.restore();
    }

    if (contents === 'treasure') {
      ctx.save();
      ctx.fillStyle = '#ffd700';
      ctx.beginPath();
      ctx.moveTo(x, y - 8);
      for (let i = 0; i < 5; i++) {
        const angle = (i * 4 * Math.PI) / 5 - Math.PI / 2;
        const r = i % 2 === 0 ? 8 : 4;
        ctx.lineTo(x + r * Math.cos(angle), y + r * Math.sin(angle));
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = canvasSize.width;
    canvas.height = canvasSize.height;

    const layout = map.layout as HexCell[];
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#0a0a0f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    layout.forEach(cell => {
      const { x, y } = hexToPixel(cell.q, cell.r);
      
      if (x < -HEX_SIZE_COMBAT * 2 || x > canvas.width + HEX_SIZE_COMBAT * 2 ||
          y < -HEX_SIZE_COMBAT * 2 || y > canvas.height + HEX_SIZE_COMBAT * 2) {
        return;
      }

      drawHexWithTexture(ctx, x, y, cell.terrain, cell.contents);

      const distToPlayer = hexDistance(cell, playerPosition);
      const distInFeet = distToPlayer * 5; // Each hex is 5 ft
      const inRange = distToPlayer <= Math.floor(movementRange / 5) && cell.walkable;
      
      // Attack range highlighting (melee - red/orange ring around player)
      if (attackRange && distInFeet <= attackRange && distInFeet > 0) {
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const angle = 2 * Math.PI / 6 * (i + 0.5);
          const px = x + HEX_SIZE_COMBAT * Math.cos(angle);
          const py = y + HEX_SIZE_COMBAT * Math.sin(angle);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = 'rgba(255, 100, 50, 0.25)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 100, 50, 0.6)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      
      // Ranged attack range highlighting (blue ring showing max range)
      if (rangedAttackRange && distInFeet <= rangedAttackRange && distInFeet > (attackRange || 5)) {
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const angle = 2 * Math.PI / 6 * (i + 0.5);
          const px = x + HEX_SIZE_COMBAT * Math.cos(angle);
          const py = y + HEX_SIZE_COMBAT * Math.sin(angle);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = 'rgba(50, 150, 255, 0.15)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(50, 150, 255, 0.4)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      
      // Movement range highlighting (green) - only when not spell targeting
      if (!spellTargeting && inRange && distToPlayer > 0) {
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const angle = 2 * Math.PI / 6 * (i + 0.5);
          const px = x + HEX_SIZE_COMBAT * Math.cos(angle);
          const py = y + HEX_SIZE_COMBAT * Math.sin(angle);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = 'rgba(100, 255, 100, 0.15)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(100, 255, 100, 0.4)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      
      // Spell targeting - range indicator (purple ring)
      if (spellTargeting && !spellTargeting.isSelfOnly) {
        const spellRangeHexes = Math.floor(spellTargeting.range / 5);
        const inSpellRange = distToPlayer <= spellRangeHexes && distToPlayer > 0;
        
        if (inSpellRange) {
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const angle = 2 * Math.PI / 6 * (i + 0.5);
            const px = x + HEX_SIZE_COMBAT * Math.cos(angle);
            const py = y + HEX_SIZE_COMBAT * Math.sin(angle);
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fillStyle = 'rgba(150, 100, 255, 0.2)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(150, 100, 255, 0.5)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
      
      // Spell targeting - area of effect visualization
      if (spellTargeting && spellTargeting.areaOfEffect && hoverHex) {
        let aoeHexes: { q: number; r: number }[] = [];
        const aoeType = spellTargeting.areaOfEffect.type;
        const aoeSize = spellTargeting.areaOfEffect.size;
        
        // Self-centered AoE (like Thunderwave, Burning Hands)
        if (spellTargeting.targetType === 'area' && spellTargeting.range === 0) {
          if (aoeType === 'cone') {
            aoeHexes = getHexesInCone(playerPosition, hoverHex, aoeSize);
          } else if (aoeType === 'sphere' || aoeType === 'cylinder') {
            aoeHexes = getHexesInSphere(playerPosition, aoeSize);
          } else if (aoeType === 'line') {
            aoeHexes = getHexesInLine(playerPosition, hoverHex, aoeSize, 5);
          } else if (aoeType === 'cube') {
            aoeHexes = getHexesInCube(playerPosition, aoeSize);
          }
        } else {
          // Targeted AoE (like Fireball - place center on target)
          if (aoeType === 'sphere' || aoeType === 'cylinder') {
            aoeHexes = getHexesInSphere(hoverHex, aoeSize);
          } else if (aoeType === 'cube') {
            aoeHexes = getHexesInCube(hoverHex, aoeSize);
          } else if (aoeType === 'cone') {
            aoeHexes = getHexesInCone(playerPosition, hoverHex, aoeSize);
          } else if (aoeType === 'line') {
            aoeHexes = getHexesInLine(playerPosition, hoverHex, aoeSize, 5);
          }
        }
        
        // Check if this cell is in the AoE
        const isInAoe = aoeHexes.some(h => h.q === cell.q && h.r === cell.r);
        if (isInAoe) {
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const angle = 2 * Math.PI / 6 * (i + 0.5);
            const px = x + HEX_SIZE_COMBAT * Math.cos(angle);
            const py = y + HEX_SIZE_COMBAT * Math.sin(angle);
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          // Orange/red for damage AoE
          ctx.fillStyle = 'rgba(255, 120, 50, 0.4)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 100, 30, 0.8)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      if (hoverHex && hoverHex.q === cell.q && hoverHex.r === cell.r) {
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const angle = 2 * Math.PI / 6 * (i + 0.5);
          const px = x + HEX_SIZE_COMBAT * Math.cos(angle);
          const py = y + HEX_SIZE_COMBAT * Math.sin(angle);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = cell.walkable ? 'rgba(255, 215, 0, 0.3)' : 'rgba(255, 0, 0, 0.3)';
        ctx.fill();
      }

      if (selectedHex && selectedHex.q === cell.q && selectedHex.r === cell.r) {
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const angle = 2 * Math.PI / 6 * (i + 0.5);
          const px = x + HEX_SIZE_COMBAT * Math.cos(angle);
          const py = y + HEX_SIZE_COMBAT * Math.sin(angle);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = 'rgba(0, 255, 0, 0.4)';
        ctx.fill();
        ctx.strokeStyle = '#0f0';
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const angle = 2 * Math.PI / 6 * (i + 0.5);
        const px = x + HEX_SIZE_COMBAT * Math.cos(angle);
        const py = y + HEX_SIZE_COMBAT * Math.sin(angle);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.lineWidth = 1;
      ctx.stroke();
    });

    monsters.filter(m => m.currentHp > 0).forEach(monster => {
      const { x, y } = hexToPixel(monster.position.q, monster.position.r);
      const monsterKey = monster.name.toLowerCase().replace(/\s+/g, '_');
      const iconData = MONSTER_ICONS[monsterKey] || MONSTER_ICONS.default;
      const tokenSize = HEX_SIZE_COMBAT * 0.75;
      
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, tokenSize, 0, 2 * Math.PI);
      const monsterGrad = ctx.createRadialGradient(x - 5, y - 5, 0, x, y, tokenSize);
      monsterGrad.addColorStop(0, iconData.bgColor);
      monsterGrad.addColorStop(1, '#1a0a0a');
      ctx.fillStyle = monsterGrad;
      ctx.fill();
      
      if (selectedMonster?.id === monster.id) {
        ctx.strokeStyle = '#ff0';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.shadowColor = '#ff0';
        ctx.shadowBlur = 10;
      } else {
        ctx.strokeStyle = iconData.color;
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      ctx.restore();

      ctx.fillStyle = iconData.color;
      ctx.font = `bold ${tokenSize}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(iconData.symbol, x, y);

      const hpPercent = monster.currentHp / monster.maxHp;
      const barWidth = tokenSize * 1.5;
      const barHeight = 6;
      const barY = y + tokenSize + 5;
      
      ctx.fillStyle = '#222';
      ctx.fillRect(x - barWidth/2 - 1, barY - 1, barWidth + 2, barHeight + 2);
      ctx.fillStyle = '#333';
      ctx.fillRect(x - barWidth/2, barY, barWidth, barHeight);
      ctx.fillStyle = hpPercent > 0.5 ? '#22c55e' : hpPercent > 0.25 ? '#eab308' : '#ef4444';
      ctx.fillRect(x - barWidth/2, barY, barWidth * hpPercent, barHeight);

      ctx.fillStyle = '#fff';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText(monster.name, x, barY + barHeight + 10);
      
      // Show distance to monster when in spell targeting mode
      if (spellTargeting) {
        // Use proper cube coordinate distance: max(|dq|, |dr|, |ds|) where s = -(q+r)
        const distHexes = hexDistance(monster.position, playerPosition);
        const distFeet = distHexes * 5;
        const spellRangeHexes = Math.floor(spellTargeting.range / 5);
        const inRange = distHexes <= spellRangeHexes;
        
        // Draw distance badge
        ctx.font = 'bold 11px sans-serif';
        const distText = `${distFeet} ft`;
        const textWidth = ctx.measureText(distText).width;
        
        // Badge background
        ctx.fillStyle = inRange ? 'rgba(50, 200, 50, 0.9)' : 'rgba(200, 50, 50, 0.9)';
        ctx.beginPath();
        ctx.roundRect(x - textWidth/2 - 4, barY + barHeight + 18, textWidth + 8, 16, 3);
        ctx.fill();
        
        // Badge text
        ctx.fillStyle = '#fff';
        ctx.fillText(distText, x, barY + barHeight + 28);
      }
    });

    const playerPos = hexToPixel(playerPosition.q, playerPosition.r);
    const playerTokenSize = HEX_SIZE_COMBAT * 0.8;
    
    ctx.save();
    ctx.beginPath();
    ctx.arc(playerPos.x, playerPos.y, playerTokenSize, 0, 2 * Math.PI);
    
    if (playerImage) {
      ctx.clip();
      ctx.drawImage(
        playerImage,
        playerPos.x - playerTokenSize,
        playerPos.y - playerTokenSize,
        playerTokenSize * 2,
        playerTokenSize * 2
      );
      ctx.restore();
      
      ctx.beginPath();
      ctx.arc(playerPos.x, playerPos.y, playerTokenSize, 0, 2 * Math.PI);
      ctx.strokeStyle = '#4CAF50';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      const playerGrad = ctx.createRadialGradient(playerPos.x - 5, playerPos.y - 5, 0, playerPos.x, playerPos.y, playerTokenSize);
      playerGrad.addColorStop(0, '#6BCF6B');
      playerGrad.addColorStop(1, '#2a6a2a');
      ctx.fillStyle = playerGrad;
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#fff';
      ctx.font = `bold ${playerTokenSize}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⚔', playerPos.x, playerPos.y);
    }

    // Draw NPC party member tokens
    if (npcPartyMembers && npcPositions) {
      const NPC_ROLE_COLORS: Record<string, { primary: string; secondary: string; icon: string }> = {
        healer: { primary: '#22c55e', secondary: '#166534', icon: '💚' },
        tank: { primary: '#3b82f6', secondary: '#1e40af', icon: '🛡️' },
        striker: { primary: '#ef4444', secondary: '#991b1b', icon: '⚔️' },
        controller: { primary: '#a855f7', secondary: '#6b21a8', icon: '✨' },
        support: { primary: '#eab308', secondary: '#a16207', icon: '🎵' },
        default: { primary: '#6b7280', secondary: '#374151', icon: '👤' }
      };
      
      npcPartyMembers.forEach((npc) => {
        const pos = npcPositions[npc.id];
        if (!pos || npc.currentHp <= 0) return;
        
        const npcPixel = hexToPixel(pos.q, pos.r);
        const tokenSize = HEX_SIZE_COMBAT * 0.7;
        const roleColors = NPC_ROLE_COLORS[npc.role] || NPC_ROLE_COLORS.default;
        
        // Draw token background
        ctx.save();
        ctx.beginPath();
        ctx.arc(npcPixel.x, npcPixel.y, tokenSize, 0, 2 * Math.PI);
        
        const npcGrad = ctx.createRadialGradient(
          npcPixel.x - 5, npcPixel.y - 5, 0, 
          npcPixel.x, npcPixel.y, tokenSize
        );
        npcGrad.addColorStop(0, roleColors.primary);
        npcGrad.addColorStop(1, roleColors.secondary);
        ctx.fillStyle = npcGrad;
        ctx.fill();
        
        // Draw border (ally indicator - cyan/teal)
        ctx.strokeStyle = '#00CED1';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
        
        // Draw role icon
        ctx.fillStyle = '#fff';
        ctx.font = `bold ${tokenSize * 0.8}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(roleColors.icon, npcPixel.x, npcPixel.y);
        
        // Draw HP bar
        const hpPercent = npc.currentHp / npc.maxHp;
        const barWidth = tokenSize * 1.5;
        const barHeight = 4;
        const barY = npcPixel.y + tokenSize + 5;
        
        ctx.fillStyle = '#222';
        ctx.fillRect(npcPixel.x - barWidth/2 - 1, barY - 1, barWidth + 2, barHeight + 2);
        ctx.fillStyle = '#333';
        ctx.fillRect(npcPixel.x - barWidth/2, barY, barWidth, barHeight);
        ctx.fillStyle = hpPercent > 0.5 ? '#22c55e' : hpPercent > 0.25 ? '#eab308' : '#ef4444';
        ctx.fillRect(npcPixel.x - barWidth/2, barY, barWidth * hpPercent, barHeight);
        
        // Draw name
        ctx.fillStyle = '#00CED1';
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText(npc.name, npcPixel.x, barY + barHeight + 10);
      });
    }

  }, [map, playerPosition, monsters, npcPartyMembers, npcPositions, hoverHex, selectedHex, selectedMonster, movementRange, pan, canvasSize, playerImage, attackRange, rangedAttackRange, spellTargeting]);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button === 0 || e.button === 1) {
      setIsPanning(true);
      setLastPanPoint({ x: e.clientX, y: e.clientY });
    }
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    if (isPanning) {
      setIsPanning(false);
      const moved = Math.abs(e.clientX - lastPanPoint.x) + Math.abs(e.clientY - lastPanPoint.y);
      if (moved < 5) {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (!rect) return;
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const hex = pixelToHex(x, y);

        const monster = monsters.find(m => 
          m.currentHp > 0 && m.position.q === hex.q && m.position.r === hex.r
        );
        
        if (monster) {
          onMonsterClick(monster);
        } else {
          onHexClick(hex.q, hex.r);
        }
      }
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isPanning) {
      const dx = e.clientX - lastPanPoint.x;
      const dy = e.clientY - lastPanPoint.y;
      setPan(prev => ({ x: prev.x + dx, y: prev.y + dy }));
      setLastPanPoint({ x: e.clientX, y: e.clientY });
    } else {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      setHoverHex(pixelToHex(x, y));
    }
  };

  const handleMouseLeave = () => {
    setIsPanning(false);
    setHoverHex(null);
  };

  return (
    <div 
      ref={containerRef} 
      className="w-full h-full relative overflow-hidden rounded-lg border-2 border-red-900/50"
      style={{ minHeight: '500px' }}
    >
      <canvas
        ref={canvasRef}
        className={`${isPanning ? 'cursor-grabbing' : spellTargeting ? 'cursor-crosshair' : 'cursor-pointer'}`}
        style={{ background: '#0a0a0f' }}
        onMouseDown={handleMouseDown}
        onMouseUp={handleMouseUp}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        data-testid="combat-hex-grid"
      />
      {spellTargeting && (
        <div className="absolute top-2 left-1/2 -translate-x-1/2 bg-purple-900/90 border border-purple-500 px-4 py-2 rounded-lg flex items-center gap-3 shadow-lg">
          <Wand2 className="w-5 h-5 text-purple-300" />
          <div className="text-purple-200">
            <span className="font-bold">{spellTargeting.spellName}</span>
            <span className="text-purple-400 ml-2">
              Range: {spellTargeting.range === 0 ? 'Self' : `${spellTargeting.range} ft (${Math.floor(spellTargeting.range / 5)} hexes)`}
              {spellTargeting.areaOfEffect && ` | AoE: ${spellTargeting.areaOfEffect.size}ft ${spellTargeting.areaOfEffect.type}`}
            </span>
          </div>
          {selectedMonster && onConfirmSpellTarget && (() => {
            const dist = hexDistance(selectedMonster.position, playerPosition);
            const distFeet = dist * 5;
            const inRange = distFeet <= spellTargeting.range || spellTargeting.range === 0;
            return inRange ? (
              <button 
                onClick={() => onConfirmSpellTarget(selectedMonster)}
                className="ml-2 bg-green-600 hover:bg-green-500 text-white px-3 py-1 rounded text-sm font-bold"
                data-testid="confirm-spell-target"
              >
                Cast on {selectedMonster.name} ({distFeet}ft)
              </button>
            ) : (
              <span className="ml-2 text-red-400 text-sm">
                {selectedMonster.name} out of range ({distFeet}ft)
              </span>
            );
          })()}
          {onCancelSpellTargeting && (
            <button 
              onClick={onCancelSpellTargeting}
              className="ml-2 text-red-400 hover:text-red-300 text-sm"
              data-testid="cancel-spell-targeting"
            >
              [Cancel]
            </button>
          )}
        </div>
      )}
      <div className="absolute bottom-2 left-2 bg-black/70 px-2 py-1 rounded text-xs text-gray-400">
        {spellTargeting ? 'Click to target spell | Right-click to cancel' : 'Drag to pan | Click to select'}
      </div>
    </div>
  );
}

function InitiativeTracker({ 
  initiativeOrder, 
  currentTurnId,
  monsters,
  playerName
}: { 
  initiativeOrder: InitiativeEntry[];
  currentTurnId: string;
  monsters: MonsterInstance[];
  playerName: string;
}) {
  return (
    <div className="flex items-center gap-2 p-2 bg-gray-900/95 rounded-lg border border-amber-600/50 shadow-xl">
      <div className="text-xs text-amber-400 font-bold mr-2">INIT</div>
      {initiativeOrder.map((entry, idx) => {
        const isCurrent = entry.id === currentTurnId;
        const monster = !entry.isPlayer ? monsters.find(m => m.id === entry.id) : null;
        const isDead = monster && monster.currentHp <= 0;
        const isNpc = (entry as any).isNpc === true;
        const isActualPlayer = entry.isPlayer && !isNpc;
        
        return (
          <div
            key={entry.id}
            className={`
              flex items-center gap-1 px-2 py-1 rounded
              ${isCurrent ? 'bg-amber-600 ring-2 ring-amber-400' : 'bg-gray-800'}
              ${isDead ? 'opacity-40 line-through' : ''}
            `}
            data-testid={`initiative-entry-${idx}`}
          >
            {isActualPlayer ? (
              <User className="w-3 h-3 text-green-400" />
            ) : isNpc ? (
              <Users className="w-3 h-3 text-blue-400" />
            ) : (
              <Skull className="w-3 h-3 text-red-400" />
            )}
            <span className={`text-xs font-medium ${isActualPlayer ? 'text-green-300' : isNpc ? 'text-blue-300' : 'text-red-300'}`}>
              {isActualPlayer ? playerName : entry.name}
            </span>
            <Badge variant="outline" className="text-[10px] h-4 px-1">
              {entry.initiative}
            </Badge>
          </div>
        );
      })}
    </div>
  );
}

function TurnStatusPanel({
  turnState,
  playerSpeed,
  currentHp,
  maxHp,
  round
}: {
  turnState: CombatantTurnState | null;
  playerSpeed: number;
  currentHp: number;
  maxHp: number;
  round: number;
}) {
  const hpPercent = (currentHp / maxHp) * 100;
  
  return (
    <Card className="bg-gray-900/95 border-red-900/50">
      <CardHeader className="py-2 px-4">
        <CardTitle className="text-red-400 text-sm flex items-center gap-2">
          <Clock className="w-4 h-4" /> Round {round} - Your Turn
        </CardTitle>
      </CardHeader>
      <CardContent className="py-2 px-4 space-y-2">
        <div className="flex items-center gap-2">
          <Heart className={`w-4 h-4 ${hpPercent < 25 ? 'text-red-500 animate-pulse' : 'text-red-400'}`} />
          <Progress value={hpPercent} className="h-3 flex-1" />
          <span className="text-xs text-red-300 w-16 text-right">{currentHp}/{maxHp}</span>
        </div>
        
        {turnState && (
          <>
            <div className="flex items-center gap-2">
              <Footprints className="w-4 h-4 text-blue-400" />
              <div className="flex-1 bg-gray-800 rounded h-2">
                <div 
                  className="h-full bg-blue-500 rounded transition-all"
                  style={{ width: `${(turnState.movementRemaining / playerSpeed) * 100}%` }}
                />
              </div>
              <span className="text-xs text-blue-300 w-16 text-right">{turnState.movementRemaining} ft</span>
            </div>
            
            <div className="flex gap-2 mt-2">
              <Badge 
                variant={turnState.actionUsed ? "secondary" : "default"} 
                className={`text-xs ${turnState.actionUsed ? 'opacity-50' : 'bg-red-600'}`}
              >
                Action {turnState.actionUsed ? '✓' : ''}
              </Badge>
              <Badge 
                variant={turnState.bonusActionUsed ? "secondary" : "default"}
                className={`text-xs ${turnState.bonusActionUsed ? 'opacity-50' : 'bg-orange-600'}`}
              >
                Bonus {turnState.bonusActionUsed ? '✓' : ''}
              </Badge>
              <Badge 
                variant={turnState.reactionUsed ? "secondary" : "default"}
                className={`text-xs ${turnState.reactionUsed ? 'opacity-50' : 'bg-purple-600'}`}
              >
                Reaction {turnState.reactionUsed ? '✓' : ''}
              </Badge>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function MonsterInfoPanel({ monster }: { monster: MonsterInstance | null }) {
  if (!monster) return null;
  
  const hpPercent = (monster.currentHp / monster.maxHp) * 100;
  
  return (
    <Card className="bg-gray-900/95 border-red-600/50">
      <CardHeader className="py-2 px-4">
        <CardTitle className="text-red-400 text-sm flex items-center gap-2">
          <Skull className="w-4 h-4" /> {monster.name}
        </CardTitle>
      </CardHeader>
      <CardContent className="py-2 px-4 space-y-2">
        <div className="flex items-center gap-2">
          <Heart className="w-4 h-4 text-red-500" />
          <Progress value={hpPercent} className="h-2 flex-1" />
          <span className="text-xs text-red-300">{monster.currentHp}/{monster.maxHp}</span>
        </div>
        <div className="flex gap-4 text-xs">
          <div><Shield className="w-3 h-3 inline mr-1 text-blue-400" />AC: {monster.ac}</div>
          <div><Footprints className="w-3 h-3 inline mr-1 text-green-400" />Speed: {monster.speed} ft</div>
        </div>
        <div className="text-xs text-gray-400 mt-1">
          <div className="font-semibold text-gray-300 mb-1">Actions:</div>
          {monster.actions.map((action, idx) => (
            <div key={idx} className="text-gray-400">
              {action.name}: +{action.attackBonus} to hit, {action.damage} {action.damageType}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

interface CharacterAction {
  id: string;
  name: string;
  type: 'action' | 'bonus_action' | 'reaction' | 'movement';
  icon: React.ReactNode;
  color: string;
  usesAction?: boolean;
  usesBonusAction?: boolean;
  description: string;
  available: boolean;
  onClick: () => void;
}

function CombatActionBar({
  selectedMonster,
  turnState,
  character,
  onAttack,
  onCastSpell,
  onUseAbility,
  onDash,
  onDodge,
  onDisengage,
  onEndTurn,
  onFlee,
  onRollDeathSave,
  isPending,
  onSetAttackMode,
  isUnconscious,
  deathSaves,
  deathSaveRolledThisTurn
}: {
  selectedMonster: MonsterInstance | null;
  turnState: CombatantTurnState | null;
  character: Character;
  onAttack: (isRanged: boolean) => void;
  onCastSpell: (spellName: string) => void;
  onUseAbility: (ability: CombatAction | string) => void;
  onDash: () => void;
  onDodge: () => void;
  onDisengage: () => void;
  onEndTurn: () => void;
  onFlee: () => void;
  onRollDeathSave: () => void;
  isPending: boolean;
  onSetAttackMode: (mode: 'melee' | 'ranged' | null) => void;
  isUnconscious: boolean;
  deathSaves?: { successes: number; failures: number; stable: boolean; dead: boolean };
  deathSaveRolledThisTurn?: boolean;
}) {
  const [showSpells, setShowSpells] = useState(false);
  const [showAbilities, setShowAbilities] = useState(false);
  const [showActions, setShowActions] = useState(false);
  const [activeTab, setActiveTab] = useState<'class' | 'subclass' | 'racial' | 'standard'>('class');
  const [bonusActionSpellCast, setBonusActionSpellCast] = useState(false);
  
  // Reset bonusActionSpellCast when a new turn starts (when actionUsed resets to false)
  useEffect(() => {
    if (turnState && !turnState.actionUsed && !turnState.bonusActionUsed) {
      setBonusActionSpellCast(false);
    }
  }, [turnState?.actionUsed, turnState?.bonusActionUsed]);
  
  const canAct = turnState && !turnState.actionUsed;
  const canBonusAction = turnState && !turnState.bonusActionUsed;
  const canReaction = turnState && !turnState.reactionUsed;
  const canAttack = canAct && selectedMonster;
  
  // Build the complete combat action catalog
  const actionCatalog = buildCombatActionCatalog(character);
  const classLower = character.class?.toLowerCase() || '';
  const spellsData = (character.spells as any) || {};
  
  const isCaster = ['wizard', 'sorcerer', 'cleric', 'druid', 'bard', 'warlock', 'paladin', 'ranger'].includes(classLower);
  
  // Known D&D 5e Cantrip names for legacy data detection
  const KNOWN_CANTRIPS = [
    'acid splash', 'blade ward', 'booming blade', 'chill touch', 'create bonfire', 
    'dancing lights', 'eldritch blast', 'fire bolt', 'friends', 'frostbite',
    'green-flame blade', 'guidance', 'gust', 'infestation', 'light', 'lightning lure',
    'mage hand', 'magic stone', 'mending', 'message', 'minor illusion', 'mold earth',
    'poison spray', 'prestidigitation', 'primal savagery', 'produce flame', 'ray of frost',
    'resistance', 'sacred flame', 'shape water', 'shillelagh', 'shocking grasp',
    'spare the dying', 'sword burst', 'thaumaturgy', 'thorn whip', 'thunderclap',
    'toll the dead', 'true strike', 'vicious mockery', 'word of radiance'
  ];
  
  // Get spells from character data - handle both rich objects and simple strings
  let rawCantrips = spellsData.cantripsKnown || spellsData.cantrips || [];
  let rawKnownSpells = spellsData.known || [];
  const preparedSpellIds = spellsData.prepared || [];
  const spellSlotsMax = spellsData.slotsMax || {};
  const spellSlotsUsed = spellsData.slotsUsed || {};
  
  // LEGACY DATA HANDLING: If cantripsKnown and known are empty but prepared has data,
  // split prepared into cantrips vs leveled spells based on known cantrip names
  if (rawCantrips.length === 0 && rawKnownSpells.length === 0 && preparedSpellIds.length > 0) {
    rawCantrips = preparedSpellIds.filter((spell: any) => {
      const name = (typeof spell === 'string' ? spell : spell.name || '').toLowerCase();
      return KNOWN_CANTRIPS.some(cantrip => name.includes(cantrip) || cantrip.includes(name));
    });
    rawKnownSpells = preparedSpellIds.filter((spell: any) => {
      const name = (typeof spell === 'string' ? spell : spell.name || '').toLowerCase();
      return !KNOWN_CANTRIPS.some(cantrip => name.includes(cantrip) || cantrip.includes(name));
    });
  }
  
  // Common cantrip/spell data for tooltips when stored as strings - comprehensive spell database
  const SPELL_DATA: Record<string, { level?: number; damage?: string; damageType?: string; description: string; range?: string; school?: string; castingTime?: string; concentration?: boolean }> = {
    // Cantrips
    'fire bolt': { damage: '1d10', damageType: 'fire', description: 'Hurl a mote of fire at a creature. On hit, target takes fire damage.', range: '120 feet', school: 'Evocation' },
    'ray of frost': { damage: '1d8', damageType: 'cold', description: 'A frigid beam strikes a creature. On hit, it takes cold damage and speed is reduced by 10 feet.', range: '60 feet', school: 'Evocation' },
    'eldritch blast': { damage: '1d10', damageType: 'force', description: 'A beam of crackling energy streaks toward a creature. On hit, target takes force damage.', range: '120 feet', school: 'Evocation' },
    'sacred flame': { damage: '1d8', damageType: 'radiant', description: 'Flame-like radiance descends on a creature. Target must succeed on DEX save or take radiant damage.', range: '60 feet', school: 'Evocation' },
    'toll the dead': { damage: '1d8/1d12', damageType: 'necrotic', description: 'You point at one creature you can see. Target must succeed on WIS save or take necrotic damage (d12 if already damaged).', range: '60 feet', school: 'Necromancy' },
    'chill touch': { damage: '1d8', damageType: 'necrotic', description: 'A ghostly hand grasps at a creature. On hit, target takes necrotic damage and cannot regain HP until your next turn.', range: '120 feet', school: 'Necromancy' },
    'shocking grasp': { damage: '1d8', damageType: 'lightning', description: 'Lightning springs from your hand. On hit, target takes lightning damage and cannot take reactions.', range: 'Touch', school: 'Evocation' },
    'poison spray': { damage: '1d12', damageType: 'poison', description: 'A puff of noxious gas. Target must succeed on CON save or take poison damage.', range: '10 feet', school: 'Conjuration' },
    'acid splash': { damage: '1d6', damageType: 'acid', description: 'A bubble of acid hurls toward creatures. Target must succeed on DEX save or take acid damage.', range: '60 feet', school: 'Conjuration' },
    'produce flame': { damage: '1d8', damageType: 'fire', description: 'A flame appears in your hand. You can hurl it at a creature dealing fire damage.', range: '30 feet', school: 'Conjuration' },
    'vicious mockery': { damage: '1d4', damageType: 'psychic', description: 'You unleash insults laced with enchantment. Target must succeed on WIS save or take psychic damage and have disadvantage on next attack.', range: '60 feet', school: 'Enchantment' },
    'thorn whip': { damage: '1d6', damageType: 'piercing', description: 'You create a vine-like whip. On hit, target takes piercing damage and is pulled 10 feet closer.', range: '30 feet', school: 'Transmutation' },
    'word of radiance': { damage: '1d6', damageType: 'radiant', description: 'Burning radiance erupts from you. Each creature within range must succeed on CON save or take radiant damage.', range: '5 feet', school: 'Evocation' },
    'frostbite': { damage: '1d6', damageType: 'cold', description: 'You cause numbing frost to form. Target must succeed on CON save or take cold damage and have disadvantage on next weapon attack.', range: '60 feet', school: 'Evocation' },
    'thunderclap': { damage: '1d6', damageType: 'thunder', description: 'Each creature in range must succeed on CON save or take thunder damage.', range: '5 feet', school: 'Evocation' },
    'primal savagery': { damage: '1d10', damageType: 'acid', description: 'Your teeth or fingernails become sharp. Make a melee spell attack dealing acid damage.', range: 'Self', school: 'Transmutation' },
    'guidance': { description: 'Touch a willing creature. Once before the spell ends, they can add 1d4 to one ability check.', range: 'Touch', school: 'Divination' },
    'resistance': { description: 'Touch a willing creature. Once before the spell ends, they can add 1d4 to one saving throw.', range: 'Touch', school: 'Abjuration' },
    'light': { description: 'You touch an object. It sheds bright light in a 20-foot radius for 1 hour.', range: 'Touch', school: 'Evocation' },
    'mage hand': { description: 'A spectral hand appears that can manipulate objects, open containers, or perform simple tasks.', range: '30 feet', school: 'Conjuration' },
    'prestidigitation': { description: 'Create minor magical effects: clean/soil an object, light/snuff a flame, create trinkets, etc.', range: '10 feet', school: 'Transmutation' },
    'thaumaturgy': { description: 'Manifest minor divine wonders: boom your voice, cause flames to flicker, make ground tremble.', range: '30 feet', school: 'Transmutation' },
    'druidcraft': { description: 'Create minor natural effects: predict weather, make flower bloom, create sensory effects.', range: '30 feet', school: 'Transmutation' },
    'minor illusion': { description: 'Create a sound or image of an object. Investigation check to determine illusion.', range: '30 feet', school: 'Illusion' },
    'dancing lights': { description: 'Create up to four torch-sized lights that move as you direct them.', range: '120 feet', school: 'Evocation' },
    'spare the dying': { description: 'Touch a living creature at 0 HP. It becomes stable.', range: 'Touch', school: 'Necromancy' },
    'mending': { description: 'Repair a single break or tear in an object you touch.', range: 'Touch', school: 'Transmutation' },
    'message': { description: 'Whisper a message to a creature within range. They can reply in a whisper only you hear.', range: '120 feet', school: 'Transmutation' },
    'true strike': { description: 'You gain insight into the target\'s defenses. Next attack roll against target has advantage.', range: '30 feet', school: 'Divination' },
    'blade ward': { description: 'You gain resistance to bludgeoning, piercing, and slashing damage from weapon attacks.', range: 'Self', school: 'Abjuration' },
    'friends': { description: 'You have advantage on Charisma checks against one creature that isn\'t hostile.', range: 'Self', school: 'Enchantment' },
    'shillelagh': { damage: '1d8', damageType: 'bludgeoning', description: 'Your club or quarterstaff becomes magical, uses your spellcasting ability for attacks.', range: 'Touch', school: 'Transmutation' },
    'magic stone': { damage: '1d6', damageType: 'bludgeoning', description: 'Touch 1-3 pebbles. They become magical ranged weapons using your spellcasting ability.', range: 'Touch', school: 'Transmutation' },
    'booming blade': { damage: '1d8', damageType: 'thunder', description: 'Make a melee attack. If target moves before your next turn, it takes thunder damage.', range: '5 feet', school: 'Evocation' },
    'green-flame blade': { damage: '1d8', damageType: 'fire', description: 'Make a melee attack. Green fire leaps to a creature within 5 feet of original target.', range: '5 feet', school: 'Evocation' },
    'sword burst': { damage: '1d6', damageType: 'force', description: 'You create a circle of spectral blades. Each creature in range must succeed on DEX save or take force damage.', range: '5 feet', school: 'Conjuration' },
    // Level 1 Spells
    'magic missile': { level: 1, damage: '3d4+3', damageType: 'force', description: 'You create three glowing darts of magical force. Each dart automatically hits and deals 1d4+1 force damage.', range: '120 feet', school: 'Evocation' },
    'burning hands': { level: 1, damage: '3d6', damageType: 'fire', description: 'A thin sheet of flames shoots from your fingertips. Each creature in a 15-foot cone must make a DEX save or take fire damage.', range: 'Self (15-foot cone)', school: 'Evocation' },
    'thunderwave': { level: 1, damage: '2d8', damageType: 'thunder', description: 'A wave of thunderous force sweeps from you. Each creature in a 15-foot cube must make a CON save or take thunder damage and be pushed 10 feet.', range: 'Self (15-foot cube)', school: 'Evocation' },
    'cure wounds': { level: 1, damage: '1d8+mod', damageType: 'healing', description: 'A creature you touch regains hit points equal to 1d8 + your spellcasting modifier.', range: 'Touch', school: 'Evocation' },
    'healing word': { level: 1, damage: '1d4+mod', damageType: 'healing', description: 'A creature of your choice that you can see regains hit points equal to 1d4 + your spellcasting modifier.', range: '60 feet', school: 'Evocation', castingTime: '1 bonus action' },
    'guiding bolt': { level: 1, damage: '4d6', damageType: 'radiant', description: 'A flash of light streaks toward a creature. On hit, it takes radiant damage and the next attack against it has advantage.', range: '120 feet', school: 'Evocation' },
    'inflict wounds': { level: 1, damage: '3d10', damageType: 'necrotic', description: 'Make a melee spell attack. On hit, the target takes 3d10 necrotic damage.', range: 'Touch', school: 'Necromancy' },
    'shield': { level: 1, description: 'An invisible barrier of magical force protects you. Until the start of your next turn, you have a +5 bonus to AC.', range: 'Self', school: 'Abjuration', castingTime: '1 reaction' },
    'mage armor': { level: 1, description: 'You touch a willing creature. Its base AC becomes 13 + its DEX modifier for 8 hours.', range: 'Touch', school: 'Abjuration' },
    'sleep': { level: 1, description: 'Roll 5d8; creatures in a 20-foot radius are affected in order of current HP, falling unconscious.', range: '90 feet', school: 'Enchantment' },
    'charm person': { level: 1, description: 'You attempt to charm a humanoid. It must make a WIS save or be charmed by you for 1 hour.', range: '30 feet', school: 'Enchantment' },
    'detect magic': { level: 1, description: 'You sense the presence of magic within 30 feet. You can see a faint aura around any visible creature or object that bears magic.', range: 'Self', school: 'Divination', concentration: true },
    'identify': { level: 1, description: 'You learn the properties of a magic item or the spells affecting a creature or object.', range: 'Touch', school: 'Divination' },
    'bless': { level: 1, description: 'You bless up to three creatures. They can add 1d4 to attack rolls and saving throws for 1 minute.', range: '30 feet', school: 'Enchantment', concentration: true },
    'bane': { level: 1, description: 'Up to three creatures must make CHA saves. On a failure, they subtract 1d4 from attack rolls and saves.', range: '30 feet', school: 'Enchantment', concentration: true },
    'faerie fire': { level: 1, description: 'Objects and creatures in a 20-foot cube are outlined in light. Attacks against affected creatures have advantage.', range: '60 feet', school: 'Evocation', concentration: true },
    'entangle': { level: 1, description: 'Grasping weeds and vines sprout in a 20-foot square. Creatures must make STR save or be restrained.', range: '90 feet', school: 'Conjuration', concentration: true },
    'fog cloud': { level: 1, description: 'You create a 20-foot-radius sphere of fog. The area is heavily obscured.', range: '120 feet', school: 'Conjuration', concentration: true },
    'chromatic orb': { level: 1, damage: '3d8', damageType: 'varies', description: 'You hurl a 4-inch sphere of energy at a creature. Choose acid, cold, fire, lightning, poison, or thunder damage.', range: '90 feet', school: 'Evocation' },
    'witch bolt': { level: 1, damage: '1d12', damageType: 'lightning', description: 'A beam of crackling energy lances toward a creature. On hit, deals lightning damage and you can use your action each turn to deal 1d12 automatically.', range: '30 feet', school: 'Evocation', concentration: true },
    'hellish rebuke': { level: 1, damage: '2d10', damageType: 'fire', description: 'You point your finger at a creature that damaged you. It must make a DEX save or take fire damage.', range: '60 feet', school: 'Evocation', castingTime: '1 reaction' },
    'hex': { level: 1, damage: '1d6', damageType: 'necrotic', description: 'You curse a creature. Your attacks deal extra necrotic damage to it, and it has disadvantage on one ability check of your choice.', range: '90 feet', school: 'Enchantment', concentration: true },
    'hunter\'s mark': { level: 1, damage: '1d6', damageType: 'varies', description: 'You mark a creature as your quarry. You deal extra damage to it and have advantage on Perception/Survival checks to find it.', range: '90 feet', school: 'Divination', concentration: true },
    'divine favor': { level: 1, damage: '1d4', damageType: 'radiant', description: 'Your weapon attacks deal an extra 1d4 radiant damage on a hit.', range: 'Self', school: 'Evocation', concentration: true },
    'command': { level: 1, description: 'You speak a one-word command to a creature. It must succeed on a WIS save or follow the command on its next turn.', range: '60 feet', school: 'Enchantment' },
    'sanctuary': { level: 1, description: 'You ward a creature. Any creature that targets the warded creature with an attack must make a WIS save first.', range: '30 feet', school: 'Abjuration' },
    'shield of faith': { level: 1, description: 'A shimmering field appears around a creature. Its AC increases by 2 for up to 10 minutes.', range: '60 feet', school: 'Abjuration', concentration: true },
    'compelled duel': { level: 1, description: 'You attempt to compel a creature into a duel. It must make a WIS save or be drawn to you and have disadvantage on attacks against others.', range: '30 feet', school: 'Enchantment', concentration: true },
    'wrathful smite': { level: 1, damage: '1d6', damageType: 'psychic', description: 'Your next hit deals extra psychic damage and the target must make a WIS save or be frightened.', range: 'Self', school: 'Evocation', concentration: true },
    'thunderous smite': { level: 1, damage: '2d6', damageType: 'thunder', description: 'Your next hit deals extra thunder damage and may push the target 10 feet and knock it prone.', range: 'Self', school: 'Evocation', concentration: true },
    'searing smite': { level: 1, damage: '1d6', damageType: 'fire', description: 'Your next hit deals extra fire damage and ignites the target, dealing 1d6 fire damage at the start of each of its turns.', range: 'Self', school: 'Evocation', concentration: true },
    'dissonant whispers': { level: 1, damage: '3d6', damageType: 'psychic', description: 'You whisper a discordant melody. Target must make a WIS save or take psychic damage and flee.', range: '60 feet', school: 'Enchantment' },
    'heroism': { level: 1, description: 'A willing creature gains temporary HP equal to your spellcasting modifier at the start of each turn and is immune to being frightened.', range: 'Touch', school: 'Enchantment', concentration: true },
    'tasha\'s hideous laughter': { level: 1, description: 'A creature falls prone, becoming incapacitated and unable to stand up for the duration.', range: '30 feet', school: 'Enchantment', concentration: true },
    'ice knife': { level: 1, damage: '1d10+2d6', damageType: 'cold/piercing', description: 'You create a shard of ice and fling it. On hit, the target takes piercing damage, then the shard explodes dealing cold damage in a 5-foot radius.', range: '60 feet', school: 'Conjuration' },
    'absorb elements': { level: 1, description: 'Capture incoming energy to reduce damage and boost your next melee attack.', range: 'Self', school: 'Abjuration', castingTime: '1 reaction' },
    'feather fall': { level: 1, description: 'Choose up to five falling creatures. Their rate of descent slows to 60 feet per round, taking no falling damage.', range: '60 feet', school: 'Transmutation', castingTime: '1 reaction' },
    'grease': { level: 1, description: 'Slick grease covers a 10-foot square. Creatures entering or starting their turn there must succeed on a DEX save or fall prone.', range: '60 feet', school: 'Conjuration' },
    'false life': { level: 1, description: 'You gain 1d4 + 4 temporary hit points for 1 hour.', range: 'Self', school: 'Necromancy' },
    'ray of sickness': { level: 1, damage: '2d8', damageType: 'poison', description: 'A ray of sickening energy lashes out. On hit, the target takes poison damage and must make a CON save or be poisoned.', range: '60 feet', school: 'Necromancy' },
    'armor of agathys': { level: 1, description: 'You gain 5 temporary HP. While you have these HP, any creature that hits you with a melee attack takes 5 cold damage.', range: 'Self', school: 'Abjuration' },
    'arms of hadar': { level: 1, damage: '2d6', damageType: 'necrotic', description: 'Tendrils of dark energy erupt from you. Each creature within 10 feet must make a STR save or take necrotic damage and be unable to take reactions.', range: 'Self (10-foot radius)', school: 'Conjuration' },
    // Level 2 Spells
    'scorching ray': { level: 2, damage: '2d6 per ray', damageType: 'fire', description: 'You create three rays of fire and hurl them at targets. Each ray deals 2d6 fire damage on a hit.', range: '120 feet', school: 'Evocation' },
    'shatter': { level: 2, damage: '3d8', damageType: 'thunder', description: 'A loud noise painfully rings out. Each creature in a 10-foot radius must make a CON save or take thunder damage.', range: '60 feet', school: 'Evocation' },
    'hold person': { level: 2, description: 'A humanoid must succeed on a WIS save or be paralyzed for the duration.', range: '60 feet', school: 'Enchantment', concentration: true },
    'misty step': { level: 2, description: 'Briefly surrounded by silvery mist, you teleport up to 30 feet to an unoccupied space you can see.', range: 'Self', school: 'Conjuration', castingTime: '1 bonus action' },
    'spiritual weapon': { level: 2, damage: '1d8+mod', damageType: 'force', description: 'You create a floating, spectral weapon. You can make a melee spell attack with it as a bonus action on subsequent turns.', range: '60 feet', school: 'Evocation', castingTime: '1 bonus action' },
    'lesser restoration': { level: 2, description: 'You touch a creature and can end one disease or one condition afflicting it (blinded, deafened, paralyzed, or poisoned).', range: 'Touch', school: 'Abjuration' },
    'prayer of healing': { level: 2, damage: '2d8+mod', damageType: 'healing', description: 'Up to six creatures regain hit points equal to 2d8 + your spellcasting modifier.', range: '30 feet', school: 'Evocation' },
    'aid': { level: 2, description: 'Choose up to three creatures. Each target\'s hit point maximum and current HP increase by 5 for 8 hours.', range: '30 feet', school: 'Abjuration' },
    'invisibility': { level: 2, description: 'A creature you touch becomes invisible until the spell ends. The spell ends if the target attacks or casts a spell.', range: 'Touch', school: 'Illusion', concentration: true },
    'mirror image': { level: 2, description: 'Three illusory duplicates of yourself appear. Each duplicate has AC 10 + your DEX modifier.', range: 'Self', school: 'Illusion' },
    'blur': { level: 2, description: 'Your body becomes blurred. Attack rolls against you have disadvantage.', range: 'Self', school: 'Illusion', concentration: true },
    'suggestion': { level: 2, description: 'You suggest a course of activity to a creature. It must make a WIS save or pursue that course of action.', range: '30 feet', school: 'Enchantment', concentration: true },
    'web': { level: 2, description: 'You conjure a mass of sticky webs in a 20-foot cube. Creatures must make a DEX save or be restrained.', range: '60 feet', school: 'Conjuration', concentration: true },
    'darkness': { level: 2, description: 'Magical darkness spreads from a point within range, filling a 15-foot-radius sphere.', range: '60 feet', school: 'Evocation', concentration: true },
    'flame blade': { level: 2, damage: '3d6', damageType: 'fire', description: 'You evoke a fiery blade in your hand. You can use your action to make a melee spell attack dealing fire damage.', range: 'Self', school: 'Evocation', concentration: true },
    'moonbeam': { level: 2, damage: '2d10', damageType: 'radiant', description: 'A beam of pale light shines in a 5-foot-radius, 40-foot-high cylinder. Creatures in it must make a CON save or take radiant damage.', range: '120 feet', school: 'Evocation', concentration: true },
    'spike growth': { level: 2, damage: '2d4 per 5 feet', damageType: 'piercing', description: 'The ground in a 20-foot radius becomes covered in hard spikes. A creature takes piercing damage for every 5 feet it travels through the area.', range: '150 feet', school: 'Transmutation', concentration: true },
    'heat metal': { level: 2, damage: '2d8', damageType: 'fire', description: 'Choose a metal object. Any creature in contact with it takes fire damage and must make a CON save or drop it.', range: '60 feet', school: 'Transmutation', concentration: true },
    'branding smite': { level: 2, damage: '2d6', damageType: 'radiant', description: 'Your next hit deals extra radiant damage and the target becomes visible if invisible and sheds dim light.', range: 'Self', school: 'Evocation', concentration: true },
    'magic weapon': { level: 2, description: 'A nonmagical weapon you touch becomes a magic weapon with a +1 bonus to attack and damage rolls.', range: 'Touch', school: 'Transmutation', concentration: true },
    'silence': { level: 2, description: 'For the duration, no sound can be created within or pass through a 20-foot-radius sphere.', range: '120 feet', school: 'Illusion', concentration: true },
    'blindness/deafness': { level: 2, description: 'You can blind or deafen a foe. The target must make a CON save or be blinded or deafened for 1 minute.', range: '30 feet', school: 'Necromancy' },
    'enlarge/reduce': { level: 2, description: 'You cause a creature or object to grow larger or smaller. Enlarged creatures have advantage on STR checks and deal +1d4 weapon damage.', range: '30 feet', school: 'Transmutation', concentration: true },
    'levitate': { level: 2, description: 'One creature or object rises vertically up to 20 feet and remains suspended there.', range: '60 feet', school: 'Transmutation', concentration: true },
    'spider climb': { level: 2, description: 'The creature gains the ability to climb difficult surfaces, including upside down on ceilings, without needing to make an ability check.', range: 'Touch', school: 'Transmutation', concentration: true },
    'see invisibility': { level: 2, description: 'For the duration, you see invisible creatures and objects as if they were visible.', range: 'Self', school: 'Divination' },
    'detect thoughts': { level: 2, description: 'For the duration, you can read the surface thoughts of certain creatures.', range: 'Self', school: 'Divination', concentration: true },
    'zone of truth': { level: 2, description: 'You create a zone where creatures can\'t deliberately speak a lie.', range: '60 feet', school: 'Enchantment' },
    'calm emotions': { level: 2, description: 'You attempt to suppress strong emotions in creatures. Each humanoid must make a CHA save or be calmed.', range: '60 feet', school: 'Enchantment', concentration: true },
    'warding bond': { level: 2, description: 'You touch a creature and create a ward. The target gains +1 to AC and saves, and resistance to all damage. You take the same damage it takes.', range: 'Touch', school: 'Abjuration' },
    'pass without trace': { level: 2, description: 'You and creatures you choose gain +10 to Stealth checks and can\'t be tracked except by magical means.', range: 'Self', school: 'Abjuration', concentration: true },
    'flaming sphere': { level: 2, damage: '2d6', damageType: 'fire', description: 'A 5-foot-diameter sphere of fire appears. Creatures that end their turn within 5 feet must make a DEX save or take fire damage.', range: '60 feet', school: 'Conjuration', concentration: true },
    'cloud of daggers': { level: 2, damage: '4d4', damageType: 'slashing', description: 'You create a cube of spinning daggers. A creature takes slashing damage when it enters or starts its turn in the area.', range: '60 feet', school: 'Conjuration', concentration: true },
    'melf\'s acid arrow': { level: 2, damage: '4d4 + 2d4', damageType: 'acid', description: 'A shimmering green arrow streaks toward a target. On a hit, the target takes acid damage immediately and at the end of its next turn.', range: '90 feet', school: 'Evocation' },
    'shadow blade': { level: 2, damage: '2d8', damageType: 'psychic', description: 'You weave shadows into a blade of solidified gloom. It is a simple melee weapon with which you are proficient.', range: 'Self', school: 'Illusion', concentration: true },
    // Level 3 Spells
    'fireball': { level: 3, damage: '8d6', damageType: 'fire', description: 'A bright streak flashes to a point and erupts into flame. Each creature in a 20-foot-radius must make a DEX save or take fire damage.', range: '150 feet', school: 'Evocation' },
    'lightning bolt': { level: 3, damage: '8d6', damageType: 'lightning', description: 'A stroke of lightning in a 100-foot line. Each creature in the line must make a DEX save or take lightning damage.', range: 'Self (100-foot line)', school: 'Evocation' },
    'counterspell': { level: 3, description: 'You attempt to interrupt a creature casting a spell. If it\'s casting a spell of 3rd level or lower, the spell fails.', range: '60 feet', school: 'Abjuration', castingTime: '1 reaction' },
    'dispel magic': { level: 3, description: 'Choose one creature, object, or magical effect. Any spell of 3rd level or lower on the target ends.', range: '120 feet', school: 'Abjuration' },
    'haste': { level: 3, description: 'A willing creature gains +2 to AC, advantage on DEX saves, doubled speed, and an additional action on each turn.', range: '30 feet', school: 'Transmutation', concentration: true },
    'slow': { level: 3, description: 'Up to six creatures must make WIS saves. On failure, their speed is halved and they can\'t use reactions.', range: '120 feet', school: 'Transmutation', concentration: true },
    'fly': { level: 3, description: 'You touch a willing creature. It gains a flying speed of 60 feet for the duration.', range: 'Touch', school: 'Transmutation', concentration: true },
    'revivify': { level: 3, description: 'You touch a creature that has died within the last minute. It returns to life with 1 hit point.', range: 'Touch', school: 'Necromancy' },
    'spirit guardians': { level: 3, damage: '3d8', damageType: 'radiant/necrotic', description: 'Spirits guard you in a 15-foot radius. Creatures entering or starting their turn there take radiant or necrotic damage.', range: 'Self (15-foot radius)', school: 'Conjuration', concentration: true },
    'mass healing word': { level: 3, damage: '1d4+mod', damageType: 'healing', description: 'Up to six creatures regain hit points equal to 1d4 + your spellcasting modifier.', range: '60 feet', school: 'Evocation', castingTime: '1 bonus action' },
    'remove curse': { level: 3, description: 'At your touch, all curses affecting one creature or object end.', range: 'Touch', school: 'Abjuration' },
    'tongues': { level: 3, description: 'A creature you touch gains the ability to understand any spoken language and be understood by any creature that knows a language.', range: 'Touch', school: 'Divination' },
    'fear': { level: 3, description: 'Each creature in a 30-foot cone must succeed on a WIS save or become frightened.', range: 'Self (30-foot cone)', school: 'Illusion', concentration: true },
    'hypnotic pattern': { level: 3, description: 'You create a twisting pattern. Each creature in a 30-foot cube must make a WIS save or become charmed and incapacitated.', range: '120 feet', school: 'Illusion', concentration: true },
    'major image': { level: 3, description: 'You create an image of an object, creature, or visible phenomenon. It seems completely real.', range: '120 feet', school: 'Illusion', concentration: true },
    'call lightning': { level: 3, damage: '3d10', damageType: 'lightning', description: 'A storm cloud appears and you can call down lightning bolts. Each creature in a 5-foot radius must make a DEX save.', range: '120 feet', school: 'Conjuration', concentration: true },
    'sleet storm': { level: 3, description: 'Freezing rain and sleet fall in a 40-foot-tall, 20-foot-radius cylinder. The area is heavily obscured and difficult terrain.', range: '150 feet', school: 'Conjuration', concentration: true },
    'vampiric touch': { level: 3, damage: '3d6', damageType: 'necrotic', description: 'Your touch drains life force. On hit, the target takes necrotic damage and you regain HP equal to half the damage dealt.', range: 'Self', school: 'Necromancy', concentration: true },
    'animate dead': { level: 3, description: 'You create an undead servant. Choose a pile of bones or a corpse; it becomes a skeleton or zombie under your control.', range: '10 feet', school: 'Necromancy' },
    'bestow curse': { level: 3, description: 'You touch a creature and it must succeed on a WIS save or become cursed.', range: 'Touch', school: 'Necromancy', concentration: true },
    'protection from energy': { level: 3, description: 'A willing creature gains resistance to one damage type of your choice: acid, cold, fire, lightning, or thunder.', range: 'Touch', school: 'Abjuration', concentration: true },
    'magic circle': { level: 3, description: 'You create a cylinder that prevents certain creature types from entering, exiting, or affecting creatures within.', range: '10 feet', school: 'Abjuration' },
    'water breathing': { level: 3, description: 'Up to ten willing creatures can breathe underwater for 24 hours.', range: '30 feet', school: 'Transmutation' },
    'blinding smite': { level: 3, damage: '3d8', damageType: 'radiant', description: 'Your next hit deals extra radiant damage and the target must make a CON save or be blinded.', range: 'Self', school: 'Evocation', concentration: true },
    'crusader\'s mantle': { level: 3, damage: '1d4', damageType: 'radiant', description: 'Allies within 30 feet of you deal an extra 1d4 radiant damage when they hit with a weapon attack.', range: 'Self (30-foot radius)', school: 'Evocation', concentration: true },
    'hunger of hadar': { level: 3, damage: '2d6', damageType: 'cold', description: 'You open a gateway to the void. The 20-foot-radius sphere is difficult terrain, heavily obscured, and damages creatures within.', range: '150 feet', school: 'Conjuration', concentration: true },
    // Level 4+ Spells
    'dimension door': { level: 4, description: 'You teleport yourself to any spot within range. You can also bring one willing creature with you.', range: '500 feet', school: 'Conjuration' },
    'greater invisibility': { level: 4, description: 'A creature becomes invisible for the duration. The invisibility doesn\'t end if the target attacks or casts a spell.', range: 'Touch', school: 'Illusion', concentration: true },
    'banishment': { level: 4, description: 'You attempt to send one creature to another plane. It must succeed on a CHA save or be banished.', range: '60 feet', school: 'Abjuration', concentration: true },
    'polymorph': { level: 4, description: 'You transform a creature into a different beast. The new form can have CR equal to or less than the target\'s level/CR.', range: '60 feet', school: 'Transmutation', concentration: true },
    'ice storm': { level: 4, damage: '2d8 + 4d6', damageType: 'bludgeoning/cold', description: 'Hail stones pound a 20-foot-radius, 40-foot-high cylinder. Creatures must make a DEX save or take damage. The area becomes difficult terrain.', range: '300 feet', school: 'Evocation' },
    'wall of fire': { level: 4, damage: '5d8', damageType: 'fire', description: 'You create a wall of fire on a solid surface. When a creature enters the wall or ends its turn there, it takes fire damage.', range: '120 feet', school: 'Evocation', concentration: true },
    'blight': { level: 4, damage: '8d8', damageType: 'necrotic', description: 'Necromantic energy washes over a creature. It must make a CON save or take necrotic damage.', range: '30 feet', school: 'Necromancy' },
    'death ward': { level: 4, description: 'You touch a creature. The first time the target would drop to 0 HP, it drops to 1 HP instead.', range: 'Touch', school: 'Abjuration' },
    'freedom of movement': { level: 4, description: 'A creature\'s movement is unaffected by difficult terrain, and spells/effects can\'t reduce its speed or cause paralysis/restraint.', range: 'Touch', school: 'Abjuration' },
    'stoneskin': { level: 4, description: 'A creature gains resistance to nonmagical bludgeoning, piercing, and slashing damage.', range: 'Touch', school: 'Abjuration', concentration: true },
    'fire shield': { level: 4, damage: '2d8', damageType: 'fire/cold', description: 'Flames or cold wreathe your body. You gain resistance to fire or cold and creatures hitting you in melee take damage.', range: 'Self', school: 'Evocation' },
    'staggering smite': { level: 4, damage: '4d6', damageType: 'psychic', description: 'Your next hit deals extra psychic damage and the target must make a WIS save or be stunned.', range: 'Self', school: 'Evocation', concentration: true },
    'phantasmal killer': { level: 4, damage: '4d10', damageType: 'psychic', description: 'You tap into a creature\'s nightmares. It must make a WIS save or become frightened and take psychic damage each turn.', range: '120 feet', school: 'Illusion', concentration: true },
    'confusion': { level: 4, description: 'Creatures in a 10-foot-radius sphere must make WIS saves or be unable to take reactions and behave randomly.', range: '90 feet', school: 'Enchantment', concentration: true },
    // Level 5+ Spells
    'cone of cold': { level: 5, damage: '8d8', damageType: 'cold', description: 'A blast of cold air erupts in a 60-foot cone. Each creature must make a CON save or take cold damage.', range: 'Self (60-foot cone)', school: 'Evocation' },
    'hold monster': { level: 5, description: 'A creature must succeed on a WIS save or be paralyzed for the duration.', range: '90 feet', school: 'Enchantment', concentration: true },
    'mass cure wounds': { level: 5, damage: '3d8+mod', damageType: 'healing', description: 'Up to six creatures regain hit points equal to 3d8 + your spellcasting modifier.', range: '60 feet', school: 'Evocation' },
    'raise dead': { level: 5, description: 'You return a dead creature to life, provided it has been dead no longer than 10 days.', range: 'Touch', school: 'Necromancy' },
    'greater restoration': { level: 5, description: 'You imbue a creature with positive energy to undo a debilitating effect (charmed, petrified, one curse, ability score reduction, or HP max reduction).', range: 'Touch', school: 'Abjuration' },
    'flame strike': { level: 5, damage: '4d6+4d6', damageType: 'fire/radiant', description: 'A vertical column of divine fire roars down. Creatures in a 10-foot radius, 40-foot high cylinder must make a DEX save.', range: '60 feet', school: 'Evocation' },
    'destructive wave': { level: 5, damage: '5d6+5d6', damageType: 'thunder/radiant', description: 'You strike the ground, creating a burst of divine energy. Each creature within 30 feet must make a CON save.', range: 'Self (30-foot radius)', school: 'Evocation' },
    'banishing smite': { level: 5, damage: '5d10', damageType: 'force', description: 'Your next hit deals extra force damage and if the target has 50 HP or fewer after, it\'s banished.', range: 'Self', school: 'Abjuration', concentration: true },
    'cloudkill': { level: 5, damage: '5d8', damageType: 'poison', description: 'You create a 20-foot-radius sphere of poisonous fog. Creatures in it must make a CON save or take poison damage.', range: '120 feet', school: 'Conjuration', concentration: true },
    'synaptic static': { level: 5, damage: '8d6', damageType: 'psychic', description: 'You cause psychic energy to explode in a 20-foot-radius sphere. Creatures must make an INT save or take damage and subtract 1d6 from attack rolls/checks/saves.', range: '120 feet', school: 'Enchantment' },
    // Level 6+ Spells
    'chain lightning': { level: 6, damage: '10d8', damageType: 'lightning', description: 'You create a bolt of lightning that arcs to up to three other targets. Each must make a DEX save or take lightning damage.', range: '150 feet', school: 'Evocation' },
    'disintegrate': { level: 6, damage: '10d6+40', damageType: 'force', description: 'A thin green ray springs from your finger. On hit, the target takes massive force damage. If reduced to 0 HP, it\'s disintegrated.', range: '60 feet', school: 'Transmutation' },
    'heal': { level: 6, damage: '70', damageType: 'healing', description: 'A creature regains 70 hit points and is cured of blindness, deafness, and any diseases affecting it.', range: '60 feet', school: 'Evocation' },
    'blade barrier': { level: 6, damage: '6d10', damageType: 'slashing', description: 'You create a wall of whirling blades. A creature takes slashing damage when it enters or starts its turn in the wall.', range: '90 feet', school: 'Evocation', concentration: true },
    'circle of death': { level: 6, damage: '8d6', damageType: 'necrotic', description: 'A sphere of negative energy expands to a 60-foot radius. Each creature must make a CON save or take necrotic damage.', range: '150 feet', school: 'Necromancy' },
    'true seeing': { level: 6, description: 'A creature gains truesight to 120 feet, seeing through illusions, invisibility, and into the Ethereal Plane.', range: 'Touch', school: 'Divination' },
    'sunbeam': { level: 6, damage: '6d8', damageType: 'radiant', description: 'A beam of brilliant light flashes out from your hand. Creatures in the line must make a CON save or take radiant damage and be blinded.', range: 'Self (60-foot line)', school: 'Evocation', concentration: true },
    'harm': { level: 6, damage: '14d6', damageType: 'necrotic', description: 'You unleash a virulent disease on a creature. It must make a CON save; on failure, it takes massive necrotic damage.', range: '60 feet', school: 'Necromancy' },
    'finger of death': { level: 7, damage: '7d8+30', damageType: 'necrotic', description: 'You send negative energy coursing through a creature. It must make a CON save or take massive necrotic damage.', range: '60 feet', school: 'Necromancy' },
    'fire storm': { level: 7, damage: '7d10', damageType: 'fire', description: 'A storm made up of sheets of roaring flame appears. Each creature in the area must make a DEX save or take fire damage.', range: '150 feet', school: 'Evocation' },
    'regenerate': { level: 7, description: 'You touch a creature and stimulate its healing. The target regains 4d8+15 HP and continues to regain 1 HP every round.', range: 'Touch', school: 'Transmutation' },
    'resurrection': { level: 7, description: 'You touch a dead creature that has been dead for no more than a century. It returns to life with all its hit points.', range: 'Touch', school: 'Necromancy' },
    'divine word': { level: 7, description: 'You utter a divine word with overwhelming power. Creatures are affected based on their current HP.', range: '30 feet', school: 'Evocation' },
    'forcecage': { level: 7, description: 'An immobile, invisible, cube-shaped prison of magical force springs into existence around an area.', range: '100 feet', school: 'Evocation' },
    'prismatic spray': { level: 7, damage: '10d6', damageType: 'varies', description: 'Eight multicolored rays of light flash from your hand. Each ray has a different power and purpose.', range: 'Self (60-foot cone)', school: 'Evocation' },
    'power word stun': { level: 8, description: 'You speak a word of power that can stun a creature. If it has 150 HP or fewer, it is stunned.', range: '60 feet', school: 'Enchantment' },
    'sunburst': { level: 8, damage: '12d6', damageType: 'radiant', description: 'Brilliant sunlight flashes in a 60-foot radius. Creatures must make CON saves or take radiant damage and be blinded.', range: '150 feet', school: 'Evocation' },
    'holy aura': { level: 8, description: 'Divine light washes out from you. Creatures of your choice have advantage on all saving throws, and other creatures have disadvantage on attack rolls against them.', range: 'Self', school: 'Abjuration', concentration: true },
    'meteor swarm': { level: 9, damage: '40d6', damageType: 'fire/bludgeoning', description: 'Blazing orbs of fire plummet to four points you choose. Each creature in a 40-foot-radius must make a DEX save or take massive damage.', range: '1 mile', school: 'Evocation' },
    'power word kill': { level: 9, description: 'You utter a word of power that can compel a creature to die. If it has 100 HP or fewer, it dies.', range: '60 feet', school: 'Enchantment' },
    'wish': { level: 9, description: 'Wish is the mightiest spell a mortal creature can cast. You can duplicate any spell of 8th level or lower, or achieve a variety of powerful effects.', range: 'Self', school: 'Conjuration' },
    'true resurrection': { level: 9, description: 'You touch a creature dead for no longer than 200 years. The creature is restored to life with all its hit points.', range: 'Touch', school: 'Necromancy' },
    'mass heal': { level: 9, damage: '700', damageType: 'healing', description: 'A flood of healing energy flows from you. You restore up to 700 hit points, divided as you choose among any number of creatures.', range: '60 feet', school: 'Evocation' },
  };
  
  const enrichSpellData = (spell: any, defaultLevel: number = 0): any => {
    if (typeof spell === 'string') {
      const spellLower = spell.toLowerCase();
      const data = SPELL_DATA[spellLower];
      return {
        id: spell,
        name: spell,
        level: data?.level ?? defaultLevel,
        description: data?.description || (defaultLevel === 0 ? 'Cantrip spell' : 'A magical spell.'),
        damage: data?.damage,
        damageType: data?.damageType,
        range: data?.range,
        school: data?.school,
        castingTime: data?.castingTime || '1 action',
        concentration: data?.concentration
      };
    }
    // If it's already an object but missing data, try to enrich it
    const spellLower = (spell.name || '').toLowerCase();
    const data = SPELL_DATA[spellLower];
    if (data && (!spell.description || spell.description === 'Cantrip' || spell.description === 'Spell')) {
      return {
        ...spell,
        level: spell.level ?? data.level ?? defaultLevel,
        description: data.description,
        damage: spell.damage || data.damage,
        damageType: spell.damageType || data.damageType,
        range: spell.range || data.range,
        school: spell.school || data.school,
        castingTime: spell.castingTime || data.castingTime || '1 action',
        concentration: spell.concentration ?? data.concentration
      };
    }
    return spell;
  };
  
  // Normalize cantrips to objects with enriched data
  const cantripsKnown = rawCantrips.map((s: any) => enrichSpellData(s, 0));
  
  // Normalize known spells to objects with enriched data
  const knownSpells = rawKnownSpells.map((s: any) => enrichSpellData(s, 1));
  
  // Calculate available spell slots - also provide defaults for casters without explicit slots
  const spellSlots: Record<string, { current: number; max: number }> = {};
  if (Object.keys(spellSlotsMax).length === 0 && isCaster) {
    // Default spell slots for level 1 full caster if not specified
    spellSlots['1'] = { max: 2, current: 2 };
  } else {
    Object.keys(spellSlotsMax).forEach(level => {
      spellSlots[level] = {
        max: spellSlotsMax[level] || 0,
        current: Math.max(0, (spellSlotsMax[level] || 0) - (spellSlotsUsed[level] || 0))
      };
    });
  }
  
  // For known casters (sorcerer, bard, warlock), all known spells are automatically prepared
  // For prepared casters, use the prepared list to filter
  const preparedSpells = knownSpells.filter((s: any) => {
    // If this is a known caster, all spells are prepared
    if (['sorcerer', 'bard', 'warlock', 'ranger'].includes(classLower)) {
      return true;
    }
    // Otherwise check if it's in the prepared list
    return preparedSpellIds.includes(s.id) || preparedSpellIds.includes(s.name) ||
      // If prepared is empty but known is populated, show all known spells
      (preparedSpellIds.length === 0 && knownSpells.length > 0);
  });
  
  // PHB Bonus Action Spellcasting Rule: If you cast a bonus action spell,
  // you can only cast cantrips with your action that turn
  const handleSpellCast = (spell: any) => {
    const isBonusAction = spell.castingTime?.toLowerCase().includes('bonus');
    if (isBonusAction) {
      setBonusActionSpellCast(true);
    }
    onCastSpell(typeof spell === 'string' ? spell : spell.name);
    setShowSpells(false);
  };
  
  if (isUnconscious) {
    const successes = deathSaves?.successes || 0;
    const failures = deathSaves?.failures || 0;
    const isStable = deathSaves?.stable || false;
    const canRollDeathSave = !deathSaveRolledThisTurn && !isStable;
    
    return (
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40">
        <div className="flex flex-col items-center gap-3 p-6 bg-gradient-to-b from-gray-900 to-black rounded-xl border-2 border-red-600 shadow-2xl shadow-red-900/50">
          <div className="text-center">
            <div className="text-red-500 font-display text-xl mb-2 animate-pulse">UNCONSCIOUS</div>
            <p className="text-gray-400 text-sm mb-4">You are dying. Roll a death save to survive.</p>
          </div>
          
          <div className="flex items-center gap-6 mb-4">
            <div className="text-center">
              <div className="text-green-400 text-xs uppercase tracking-wider mb-1">Successes</div>
              <div className="flex gap-1">
                {[0, 1, 2].map(i => (
                  <div key={i} className={`w-4 h-4 rounded-full border-2 ${i < successes ? 'bg-green-500 border-green-400' : 'border-gray-600'}`} />
                ))}
              </div>
            </div>
            <div className="w-px h-8 bg-gray-600" />
            <div className="text-center">
              <div className="text-red-400 text-xs uppercase tracking-wider mb-1">Failures</div>
              <div className="flex gap-1">
                {[0, 1, 2].map(i => (
                  <div key={i} className={`w-4 h-4 rounded-full border-2 ${i < failures ? 'bg-red-500 border-red-400' : 'border-gray-600'}`} />
                ))}
              </div>
            </div>
          </div>
          
          {isStable && (
            <div className="text-amber-400 text-sm mb-2">You are stable but unconscious.</div>
          )}
          
          <div className="flex gap-3">
            <button
              onClick={onRollDeathSave}
              disabled={isPending || !canRollDeathSave}
              className={`
                px-6 py-3 rounded-lg font-display text-lg
                transition-all duration-200
                ${canRollDeathSave 
                  ? 'bg-gradient-to-b from-red-700 to-red-900 border-2 border-red-500 text-white hover:scale-105 hover:brightness-110 cursor-pointer' 
                  : 'bg-gray-700 border-2 border-gray-600 text-gray-400 cursor-not-allowed'
                }
              `}
              data-testid="death-save-button"
            >
              {deathSaveRolledThisTurn ? 'Death Save Rolled' : 'Roll Death Save'}
            </button>
            
            <button
              onClick={onEndTurn}
              disabled={isPending}
              className={`
                px-4 py-3 rounded-lg border-2 border-gray-500 bg-gray-800 text-gray-300
                transition-all duration-200 hover:brightness-110
                ${isPending ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
              `}
              data-testid="end-turn-unconscious"
            >
              End Turn
            </button>
          </div>
        </div>
      </div>
    );
  }
  
  return (
    <>
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40">
        <div className="flex flex-col items-center gap-2">
          {/* Class Resources Display */}
          <ClassResourceDisplay 
            classLower={classLower}
            resources={initializeClassResources(classLower, character.level, Math.floor((character.cha - 10) / 2))}
            level={character.level}
          />
          
          {/* Action Economy Status Bar */}
          <div className="flex items-center gap-2 px-3 py-1.5 bg-gray-900/90 rounded-lg border border-gray-700 text-xs">
            <span className={`px-2 py-0.5 rounded ${canAct ? 'bg-green-600' : 'bg-gray-600'}`}>Action</span>
            <span className={`px-2 py-0.5 rounded ${canBonusAction ? 'bg-blue-600' : 'bg-gray-600'}`}>Bonus</span>
            <span className={`px-2 py-0.5 rounded ${canReaction ? 'bg-purple-600' : 'bg-gray-600'}`}>Reaction</span>
            <span className="px-2 py-0.5 rounded bg-amber-700">{turnState?.movementRemaining || 0} ft</span>
          </div>
          
          {/* Main Action Bar */}
          <div className="flex items-center gap-2 p-3 bg-gradient-to-b from-gray-800 to-gray-900 rounded-xl border-2 border-red-600/50 shadow-2xl">
            {/* Attacks */}
            <button
              onClick={() => onAttack(false)}
              disabled={isPending || !canAttack}
              onMouseEnter={() => onSetAttackMode('melee')}
              onMouseLeave={() => onSetAttackMode(null)}
              className={`
                w-14 h-14 rounded-lg border-2 flex flex-col items-center justify-center
                transition-all duration-200 hover:scale-110 hover:brightness-125
                bg-red-900/80 border-red-500
                ${(!canAttack || isPending) ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
              `}
              title="Melee Attack (5 ft range, uses Action)"
              data-testid="combat-action-melee"
            >
              <Swords className="w-5 h-5 text-red-300" />
              <span className="text-[10px] text-white/80 mt-0.5">Melee</span>
            </button>
            
            <button
              onClick={() => onAttack(true)}
              disabled={isPending || !canAttack}
              onMouseEnter={() => onSetAttackMode('ranged')}
              onMouseLeave={() => onSetAttackMode(null)}
              className={`
                w-14 h-14 rounded-lg border-2 flex flex-col items-center justify-center
                transition-all duration-200 hover:scale-110 hover:brightness-125
                bg-orange-900/80 border-orange-500
                ${(!canAttack || isPending) ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
              `}
              title="Ranged Attack (up to 120 ft, uses Action)"
              data-testid="combat-action-ranged"
            >
              <CrosshairIcon className="w-5 h-5 text-orange-300" />
              <span className="text-[10px] text-white/80 mt-0.5">Ranged</span>
            </button>
            
            <div className="w-px h-12 bg-gray-600 mx-1" />
            
            {/* Spells (if caster) */}
            {isCaster && (
              <button
                onClick={() => { setShowSpells(!showSpells); setShowAbilities(false); setShowActions(false); }}
                disabled={isPending}
                className={`
                  w-14 h-14 rounded-lg border-2 flex flex-col items-center justify-center
                  transition-all duration-200 hover:scale-110 hover:brightness-125
                  bg-purple-900/80 border-purple-500
                  ${showSpells ? 'ring-2 ring-purple-400' : ''}
                  ${isPending ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
                `}
                title="Cast Spell"
                data-testid="combat-action-spells"
              >
                <Sparkles className="w-5 h-5 text-purple-300" />
                <span className="text-[10px] text-white/80 mt-0.5">Spells</span>
              </button>
            )}
            
            {/* Class/Racial Abilities */}
            <button
              onClick={() => { setShowAbilities(!showAbilities); setShowSpells(false); setShowActions(false); }}
              disabled={isPending}
              className={`
                w-14 h-14 rounded-lg border-2 flex flex-col items-center justify-center
                transition-all duration-200 hover:scale-110 hover:brightness-125
                bg-cyan-900/80 border-cyan-500
                ${showAbilities ? 'ring-2 ring-cyan-400' : ''}
                ${isPending ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
              `}
              title="Class & Racial Abilities"
              data-testid="combat-action-abilities"
            >
              <Zap className="w-5 h-5 text-cyan-300" />
              <span className="text-[10px] text-white/80 mt-0.5">Abilities</span>
            </button>
            
            {/* Standard Actions Menu */}
            <button
              onClick={() => { setShowActions(!showActions); setShowSpells(false); setShowAbilities(false); }}
              disabled={isPending}
              className={`
                w-14 h-14 rounded-lg border-2 flex flex-col items-center justify-center
                transition-all duration-200 hover:scale-110 hover:brightness-125
                bg-indigo-900/80 border-indigo-500
                ${showActions ? 'ring-2 ring-indigo-400' : ''}
                ${isPending ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
              `}
              title="Standard Actions (Dash, Dodge, Hide, Help, etc.)"
              data-testid="combat-action-standard"
            >
              <BookOpen className="w-5 h-5 text-indigo-300" />
              <span className="text-[10px] text-white/80 mt-0.5">Actions</span>
            </button>
            
            <div className="w-px h-12 bg-gray-600 mx-1" />
            
            {/* Quick Actions */}
            <button
              onClick={onDash}
              disabled={isPending || !canAct}
              className={`
                w-14 h-14 rounded-lg border-2 flex flex-col items-center justify-center
                transition-all duration-200 hover:scale-110 hover:brightness-125
                bg-blue-900/80 border-blue-500
                ${(!canAct || isPending) ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
              `}
              title="Dash - Double your movement (uses Action)"
              data-testid="combat-action-dash"
            >
              <Move className="w-5 h-5 text-blue-300" />
              <span className="text-[10px] text-white/80 mt-0.5">Dash</span>
            </button>
            
            <button
              onClick={onDodge}
              disabled={isPending || !canAct}
              className={`
                w-14 h-14 rounded-lg border-2 flex flex-col items-center justify-center
                transition-all duration-200 hover:scale-110 hover:brightness-125
                bg-teal-900/80 border-teal-500
                ${(!canAct || isPending) ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
              `}
              title="Dodge - Attacks against you have disadvantage (uses Action)"
              data-testid="combat-action-dodge"
            >
              <Shield className="w-5 h-5 text-teal-300" />
              <span className="text-[10px] text-white/80 mt-0.5">Dodge</span>
            </button>
            
            <button
              onClick={onDisengage}
              disabled={isPending || !canAct}
              className={`
                w-14 h-14 rounded-lg border-2 flex flex-col items-center justify-center
                transition-all duration-200 hover:scale-110 hover:brightness-125
                bg-slate-700/80 border-slate-500
                ${(!canAct || isPending) ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
              `}
              title="Disengage - Move without provoking opportunity attacks (uses Action)"
              data-testid="combat-action-disengage"
            >
              <Footprints className="w-5 h-5 text-slate-300" />
              <span className="text-[10px] text-white/80 mt-0.5">Disengage</span>
            </button>
            
            <div className="w-px h-12 bg-gray-600 mx-1" />
            
            <button
              onClick={onFlee}
              disabled={isPending || (turnState?.actionUsed ?? false)}
              className={`
                w-14 h-14 rounded-lg border-2 flex flex-col items-center justify-center
                transition-all duration-200 hover:scale-110 hover:brightness-125
                bg-yellow-900/80 border-yellow-500
                ${(isPending || turnState?.actionUsed) ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
              `}
              title="Attempt to Flee Combat"
              data-testid="combat-action-flee"
            >
              <Flag className="w-5 h-5 text-yellow-300" />
              <span className="text-[10px] text-white/80 mt-0.5">Flee</span>
            </button>
            
            <div className="w-px h-12 bg-gray-600 mx-1" />
            
            <button
              onClick={onEndTurn}
              disabled={isPending}
              className={`
                w-16 h-14 rounded-lg border-2 flex flex-col items-center justify-center
                transition-all duration-200 hover:scale-110 hover:brightness-125
                bg-green-900/80 border-green-500
                ${isPending ? 'opacity-50 cursor-not-allowed animate-pulse' : 'cursor-pointer'}
              `}
              title="End Your Turn"
              data-testid="combat-action-end-turn"
            >
              <RotateCcw className={`w-5 h-5 text-green-300 ${isPending ? 'animate-spin' : ''}`} />
              <span className="text-[10px] text-white/80 mt-0.5">End Turn</span>
            </button>
          </div>
        </div>
      </div>
      
      {/* Comprehensive Spell Panel */}
      {showSpells && (
        <ComprehensiveSpellPanel
          cantrips={cantripsKnown}
          preparedSpells={preparedSpells}
          allKnownSpells={knownSpells}
          spellSlots={spellSlots}
          canAct={canAct ?? false}
          canBonusAction={canBonusAction ?? false}
          bonusActionSpellCast={bonusActionSpellCast}
          onCast={handleSpellCast}
          onClose={() => setShowSpells(false)}
          isPending={isPending}
          classLower={classLower}
        />
      )}
      
      {/* Comprehensive Abilities Panel */}
      {showAbilities && (
        <ComprehensiveAbilityPanel
          classFeatures={actionCatalog.classFeatures}
          subclassFeatures={actionCatalog.subclassFeatures}
          racialAbilities={actionCatalog.racialAbilities}
          reactions={actionCatalog.reactions}
          canAct={canAct ?? false}
          canBonusAction={canBonusAction ?? false}
          canReaction={canReaction ?? false}
          onUse={(ability) => {
            onUseAbility(ability);
            setShowAbilities(false);
          }}
          onClose={() => setShowAbilities(false)}
          isPending={isPending}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          character={character}
        />
      )}
      
      {/* Standard Actions Panel */}
      {showActions && (
        <StandardActionsPanel
          actions={actionCatalog.standardActions}
          canAct={canAct ?? false}
          onUse={(action) => {
            onUseAbility(action);
            setShowActions(false);
          }}
          onClose={() => setShowActions(false)}
          isPending={isPending}
        />
      )}
    </>
  );
}

// Comprehensive D&D 5e Combat Action System
interface CombatAction {
  id: string;
  name: string;
  icon: string;
  actionType: 'action' | 'bonus_action' | 'reaction' | 'free' | 'movement';
  category: 'attack' | 'spell' | 'class_feature' | 'racial' | 'standard' | 'item';
  description: string;
  damage?: string;
  damageType?: string;
  range?: string;
  usesMax?: number;
  usesRemaining?: number;
  rechargeOn?: 'short' | 'long' | 'dawn';
  requiresConcentration?: boolean;
  spellLevel?: number;
  resourceCost?: { type: string; amount: number };
  enabled?: boolean;
}

// PHB Standard Actions available to ALL characters
function getStandardCombatActions(): CombatAction[] {
  return [
    { id: 'dash', name: 'Dash', icon: '🏃', actionType: 'action', category: 'standard', description: 'Double your movement speed this turn' },
    { id: 'disengage', name: 'Disengage', icon: '🔙', actionType: 'action', category: 'standard', description: 'Your movement doesn\'t provoke opportunity attacks' },
    { id: 'dodge', name: 'Dodge', icon: '🛡️', actionType: 'action', category: 'standard', description: 'Attacks against you have disadvantage, Dex saves have advantage' },
    { id: 'help', name: 'Help', icon: '🤝', actionType: 'action', category: 'standard', description: 'Give an ally advantage on their next attack or ability check' },
    { id: 'hide', name: 'Hide', icon: '👁️', actionType: 'action', category: 'standard', description: 'Make a Stealth check to become hidden' },
    { id: 'ready', name: 'Ready', icon: '⏳', actionType: 'action', category: 'standard', description: 'Prepare an action to trigger on a condition' },
    { id: 'search', name: 'Search', icon: '🔍', actionType: 'action', category: 'standard', description: 'Make a Perception or Investigation check' },
    { id: 'use-object', name: 'Use Object', icon: '📦', actionType: 'action', category: 'item', description: 'Interact with an object that requires an action' },
  ];
}

// Comprehensive PHB Class Features by class and level
function getClassFeatures(classLower: string, level: number): CombatAction[] {
  const features: CombatAction[] = [];
  
  switch (classLower) {
    case 'barbarian':
      features.push({ id: 'rage', name: 'Rage', icon: '😤', actionType: 'bonus_action', category: 'class_feature', 
        description: 'Advantage on STR checks/saves, +2 melee damage, resistance to physical damage', 
        usesMax: Math.min(2 + Math.floor((level - 1) / 4), 6), rechargeOn: 'long' });
      if (level >= 2) features.push({ id: 'reckless-attack', name: 'Reckless Attack', icon: '💥', actionType: 'free', category: 'class_feature', 
        description: 'Advantage on melee STR attacks this turn, enemies have advantage on attacks against you' });
      if (level >= 2) features.push({ id: 'danger-sense', name: 'Danger Sense', icon: '⚡', actionType: 'reaction', category: 'class_feature', 
        description: 'Advantage on DEX saves against effects you can see' });
      if (level >= 5) features.push({ id: 'extra-attack', name: 'Extra Attack', icon: '⚔️', actionType: 'free', category: 'class_feature', 
        description: 'Attack twice when you take the Attack action' });
      if (level >= 5) features.push({ id: 'fast-movement', name: 'Fast Movement', icon: '🏃', actionType: 'free', category: 'class_feature', 
        description: '+10 ft speed while not wearing heavy armor' });
      break;

    case 'bard':
      features.push({ id: 'bardic-inspiration', name: 'Bardic Inspiration', icon: '🎵', actionType: 'bonus_action', category: 'class_feature', 
        description: `Give ally 1d${level >= 15 ? 12 : level >= 10 ? 10 : level >= 5 ? 8 : 6} to add to one roll`, 
        usesMax: Math.max(1, Math.floor((level >= 1 ? (level < 5 ? level : 5) : 0) + (level >= 5 ? 1 : 0))), rechargeOn: level >= 5 ? 'short' : 'long' });
      if (level >= 2) features.push({ id: 'song-of-rest', name: 'Song of Rest', icon: '🎶', actionType: 'free', category: 'class_feature', 
        description: `Allies regain extra 1d${level >= 17 ? 12 : level >= 13 ? 10 : level >= 9 ? 8 : 6} HP on short rest` });
      if (level >= 6) features.push({ id: 'countercharm', name: 'Countercharm', icon: '🎼', actionType: 'action', category: 'class_feature', 
        description: 'Allies within 30ft have advantage on saves vs charmed/frightened' });
      break;

    case 'cleric':
      features.push({ id: 'channel-divinity', name: 'Channel Divinity', icon: '✨', actionType: 'action', category: 'class_feature', 
        description: 'Channel divine energy for Turn Undead or domain feature', 
        usesMax: level >= 18 ? 3 : level >= 6 ? 2 : 1, rechargeOn: 'short' });
      if (level >= 2) features.push({ id: 'turn-undead', name: 'Turn Undead', icon: '☀️', actionType: 'action', category: 'class_feature', 
        description: 'Undead within 30ft must flee for 1 minute (WIS save)', resourceCost: { type: 'channel_divinity', amount: 1 } });
      if (level >= 5) features.push({ id: 'destroy-undead', name: 'Destroy Undead', icon: '💀', actionType: 'free', category: 'class_feature', 
        description: `Destroy undead of CR ${level >= 17 ? 4 : level >= 14 ? 3 : level >= 11 ? 2 : level >= 8 ? 1 : 0.5} or lower when turned` });
      if (level >= 10) features.push({ id: 'divine-intervention', name: 'Divine Intervention', icon: '🙏', actionType: 'action', category: 'class_feature', 
        description: 'Call on your deity for aid (d% ≤ level to succeed)', usesMax: 1, rechargeOn: 'long' });
      break;

    case 'druid':
      if (level >= 2) features.push({ id: 'wild-shape', name: 'Wild Shape', icon: '🐻', actionType: level >= 20 ? 'bonus_action' : 'action', category: 'class_feature', 
        description: `Transform into a beast (CR ${level >= 8 ? 1 : level >= 4 ? 0.5 : 0.25}, ${level >= 8 ? 'fly/swim' : level >= 4 ? 'swim' : 'no fly/swim'})`, 
        usesMax: 2, rechargeOn: 'short' });
      break;

    case 'fighter':
      features.push({ id: 'second-wind', name: 'Second Wind', icon: '💨', actionType: 'bonus_action', category: 'class_feature', 
        description: `Regain 1d10 + ${level} HP`, usesMax: 1, rechargeOn: 'short' });
      if (level >= 2) features.push({ id: 'action-surge', name: 'Action Surge', icon: '⚡', actionType: 'free', category: 'class_feature', 
        description: 'Take one additional action this turn', usesMax: level >= 17 ? 2 : 1, rechargeOn: 'short' });
      if (level >= 5) features.push({ id: 'extra-attack', name: 'Extra Attack', icon: '⚔️', actionType: 'free', category: 'class_feature', 
        description: `Attack ${level >= 20 ? 4 : level >= 11 ? 3 : 2} times when you take the Attack action` });
      if (level >= 9) features.push({ id: 'indomitable', name: 'Indomitable', icon: '💪', actionType: 'free', category: 'class_feature', 
        description: 'Reroll a failed saving throw', usesMax: level >= 17 ? 3 : level >= 13 ? 2 : 1, rechargeOn: 'long' });
      break;

    case 'monk':
      features.push({ id: 'martial-arts', name: 'Martial Arts', icon: '🥋', actionType: 'bonus_action', category: 'class_feature', 
        description: `Make an unarmed strike (1d${level >= 17 ? 10 : level >= 11 ? 8 : level >= 5 ? 6 : 4})` });
      if (level >= 2) {
        const kiPoints = level;
        features.push({ id: 'flurry-of-blows', name: 'Flurry of Blows', icon: '👊', actionType: 'bonus_action', category: 'class_feature', 
          description: 'After Attack action, make 2 unarmed strikes', resourceCost: { type: 'ki', amount: 1 } });
        features.push({ id: 'patient-defense', name: 'Patient Defense', icon: '🛡️', actionType: 'bonus_action', category: 'class_feature', 
          description: 'Take the Dodge action', resourceCost: { type: 'ki', amount: 1 } });
        features.push({ id: 'step-of-the-wind', name: 'Step of the Wind', icon: '💨', actionType: 'bonus_action', category: 'class_feature', 
          description: 'Take Dash or Disengage action, jump distance doubled', resourceCost: { type: 'ki', amount: 1 } });
      }
      if (level >= 3) features.push({ id: 'deflect-missiles', name: 'Deflect Missiles', icon: '🏹', actionType: 'reaction', category: 'class_feature', 
        description: `Reduce ranged damage by 1d10 + ${level} + DEX mod` });
      if (level >= 4) features.push({ id: 'slow-fall', name: 'Slow Fall', icon: '🪶', actionType: 'reaction', category: 'class_feature', 
        description: `Reduce falling damage by ${level * 5}` });
      if (level >= 5) {
        features.push({ id: 'stunning-strike', name: 'Stunning Strike', icon: '⭐', actionType: 'free', category: 'class_feature', 
          description: 'Target must CON save or be stunned until your next turn', resourceCost: { type: 'ki', amount: 1 } });
        features.push({ id: 'extra-attack', name: 'Extra Attack', icon: '⚔️', actionType: 'free', category: 'class_feature', 
          description: 'Attack twice when you take the Attack action' });
      }
      if (level >= 7) features.push({ id: 'evasion', name: 'Evasion', icon: '💨', actionType: 'free', category: 'class_feature', 
        description: 'Take no damage on successful DEX save, half on failed' });
      if (level >= 7) features.push({ id: 'stillness-of-mind', name: 'Stillness of Mind', icon: '🧘', actionType: 'action', category: 'class_feature', 
        description: 'End charmed or frightened condition on yourself' });
      break;

    case 'paladin':
      features.push({ id: 'divine-sense', name: 'Divine Sense', icon: '👁️', actionType: 'action', category: 'class_feature', 
        description: 'Detect celestials, fiends, and undead within 60ft', usesMax: 1 + Math.floor((level >= 1 ? 1 : 0)), rechargeOn: 'long' });
      features.push({ id: 'lay-on-hands', name: 'Lay on Hands', icon: '🙌', actionType: 'action', category: 'class_feature', 
        description: `Heal up to ${level * 5} HP total from your pool`, usesMax: level * 5, rechargeOn: 'long' });
      if (level >= 2) features.push({ id: 'divine-smite', name: 'Divine Smite', icon: '⚡', actionType: 'free', category: 'class_feature', 
        description: 'On hit, spend spell slot for +2d8 radiant damage (+1d8 per slot level, +1d8 vs undead/fiend)' });
      if (level >= 3) features.push({ id: 'channel-divinity-paladin', name: 'Channel Divinity', icon: '✨', actionType: 'action', category: 'class_feature', 
        description: 'Use your Sacred Oath channel divinity option', usesMax: 1, rechargeOn: 'short' });
      if (level >= 5) features.push({ id: 'extra-attack', name: 'Extra Attack', icon: '⚔️', actionType: 'free', category: 'class_feature', 
        description: 'Attack twice when you take the Attack action' });
      if (level >= 6) features.push({ id: 'aura-protection', name: 'Aura of Protection', icon: '🛡️', actionType: 'free', category: 'class_feature', 
        description: `+CHA mod to saves for allies within ${level >= 18 ? 30 : 10}ft` });
      if (level >= 11) features.push({ id: 'improved-divine-smite', name: 'Improved Divine Smite', icon: '⚡', actionType: 'free', category: 'class_feature', 
        description: 'All melee attacks deal +1d8 radiant damage' });
      if (level >= 14) features.push({ id: 'cleansing-touch', name: 'Cleansing Touch', icon: '✋', actionType: 'action', category: 'class_feature', 
        description: 'End one spell on yourself or willing creature', usesMax: Math.max(1, Math.floor(level / 5)), rechargeOn: 'long' });
      break;

    case 'ranger':
      if (level >= 3) features.push({ id: 'primeval-awareness', name: 'Primeval Awareness', icon: '🌲', actionType: 'action', category: 'class_feature', 
        description: 'Sense aberrations, celestials, dragons, elementals, fey, fiends, undead within 1 mile' });
      if (level >= 5) features.push({ id: 'extra-attack', name: 'Extra Attack', icon: '⚔️', actionType: 'free', category: 'class_feature', 
        description: 'Attack twice when you take the Attack action' });
      if (level >= 8) features.push({ id: 'lands-stride', name: "Land's Stride", icon: '🏃', actionType: 'free', category: 'class_feature', 
        description: 'Move through difficult terrain without extra cost' });
      if (level >= 14) features.push({ id: 'vanish', name: 'Vanish', icon: '👻', actionType: 'bonus_action', category: 'class_feature', 
        description: 'Hide as a bonus action, can\'t be tracked nonmagically' });
      break;

    case 'rogue':
      features.push({ id: 'sneak-attack', name: 'Sneak Attack', icon: '🗡️', actionType: 'free', category: 'class_feature', 
        description: `+${Math.ceil(level / 2)}d6 damage with advantage or ally adjacent to target (once per turn)` });
      if (level >= 2) features.push({ id: 'cunning-action', name: 'Cunning Action', icon: '💨', actionType: 'bonus_action', category: 'class_feature', 
        description: 'Dash, Disengage, or Hide as a bonus action' });
      if (level >= 5) features.push({ id: 'uncanny-dodge', name: 'Uncanny Dodge', icon: '🛡️', actionType: 'reaction', category: 'class_feature', 
        description: 'Halve damage from an attack you can see' });
      if (level >= 7) features.push({ id: 'evasion', name: 'Evasion', icon: '💨', actionType: 'free', category: 'class_feature', 
        description: 'Take no damage on successful DEX save, half on failed' });
      if (level >= 11) features.push({ id: 'reliable-talent', name: 'Reliable Talent', icon: '🎯', actionType: 'free', category: 'class_feature', 
        description: 'Treat rolls of 9 or lower as 10 for proficient skills' });
      if (level >= 14) features.push({ id: 'blindsense', name: 'Blindsense', icon: '👂', actionType: 'free', category: 'class_feature', 
        description: 'Sense hidden/invisible creatures within 10ft' });
      if (level >= 18) features.push({ id: 'elusive', name: 'Elusive', icon: '🌀', actionType: 'free', category: 'class_feature', 
        description: 'Attackers never have advantage against you' });
      break;

    case 'sorcerer':
      if (level >= 2) {
        features.push({ id: 'sorcery-points', name: 'Font of Magic', icon: '💫', actionType: 'bonus_action', category: 'class_feature', 
          description: `${level} sorcery points - convert to/from spell slots`, usesMax: level, rechargeOn: 'long' });
      }
      if (level >= 3) {
        features.push({ id: 'metamagic-careful', name: 'Careful Spell', icon: '🎯', actionType: 'free', category: 'class_feature', 
          description: 'Allies auto-succeed on spell saves (1 point)' });
        features.push({ id: 'metamagic-distant', name: 'Distant Spell', icon: '📏', actionType: 'free', category: 'class_feature', 
          description: 'Double spell range (1 point)' });
        features.push({ id: 'metamagic-empowered', name: 'Empowered Spell', icon: '💪', actionType: 'free', category: 'class_feature', 
          description: 'Reroll damage dice (1 point)' });
        features.push({ id: 'metamagic-extended', name: 'Extended Spell', icon: '⏰', actionType: 'free', category: 'class_feature', 
          description: 'Double spell duration (1 point)' });
        features.push({ id: 'metamagic-heightened', name: 'Heightened Spell', icon: '⬆️', actionType: 'free', category: 'class_feature', 
          description: 'Target has disadvantage on first save (3 points)' });
        features.push({ id: 'metamagic-quickened', name: 'Quickened Spell', icon: '⚡', actionType: 'free', category: 'class_feature', 
          description: 'Cast action spell as bonus action (2 points)' });
        features.push({ id: 'metamagic-subtle', name: 'Subtle Spell', icon: '🤫', actionType: 'free', category: 'class_feature', 
          description: 'Cast without V/S components (1 point)' });
        features.push({ id: 'metamagic-twinned', name: 'Twinned Spell', icon: '👯', actionType: 'free', category: 'class_feature', 
          description: 'Target two creatures (points = spell level)' });
      }
      break;

    case 'warlock':
      if (level >= 2) features.push({ id: 'eldritch-invocations', name: 'Eldritch Invocations', icon: '👁️', actionType: 'free', category: 'class_feature', 
        description: 'Various passive and active abilities from your pact' });
      if (level >= 11) features.push({ id: 'mystic-arcanum', name: 'Mystic Arcanum', icon: '📜', actionType: 'action', category: 'class_feature', 
        description: 'Cast a high-level spell once per long rest', usesMax: 1, rechargeOn: 'long' });
      break;

    case 'wizard':
      features.push({ id: 'arcane-recovery', name: 'Arcane Recovery', icon: '📚', actionType: 'free', category: 'class_feature', 
        description: `Recover ${Math.ceil(level / 2)} levels of spell slots on short rest (once per day)`, usesMax: 1, rechargeOn: 'long' });
      if (level >= 18) features.push({ id: 'spell-mastery', name: 'Spell Mastery', icon: '✨', actionType: 'free', category: 'class_feature', 
        description: 'Cast one 1st and one 2nd level spell at will' });
      if (level >= 20) features.push({ id: 'signature-spells', name: 'Signature Spells', icon: '📖', actionType: 'free', category: 'class_feature', 
        description: 'Two 3rd level spells always prepared, cast once each free per day' });
      break;
  }
  
  return features;
}

// Get subclass-specific features (PHB subclasses)
function getSubclassFeatures(classLower: string, subclass: string | undefined, level: number): CombatAction[] {
  const features: CombatAction[] = [];
  const subclassLower = subclass?.toLowerCase().replace(/\s+/g, '-') || '';
  
  // ========== BARBARIAN SUBCLASSES ==========
  if (classLower === 'barbarian') {
    // Path of the Berserker
    if (subclassLower.includes('berserker')) {
      if (level >= 3) features.push({ id: 'frenzy-attack', name: 'Frenzy Attack', icon: '😡', actionType: 'bonus_action', category: 'subclass_feature',
        description: 'While in frenzy rage, make one melee weapon attack as bonus action (causes exhaustion when rage ends)' });
      if (level >= 6) features.push({ id: 'mindless-rage', name: 'Mindless Rage', icon: '🧠', actionType: 'free', category: 'subclass_feature',
        description: "Can't be charmed or frightened while raging (passive)" });
      if (level >= 10) features.push({ id: 'intimidating-presence', name: 'Intimidating Presence', icon: '👁️', actionType: 'action', category: 'subclass_feature',
        description: 'Frighten a creature within 30ft (WIS save)' });
      if (level >= 14) features.push({ id: 'retaliation', name: 'Retaliation', icon: '↩️', actionType: 'reaction', category: 'subclass_feature',
        description: 'Make a melee attack against creature that damages you' });
    }
    // Path of the Totem Warrior
    if (subclassLower.includes('totem')) {
      if (level >= 3) features.push({ id: 'totem-spirit', name: 'Totem Spirit', icon: '🐺', actionType: 'free', category: 'subclass_feature',
        description: 'Bear: resist all damage except psychic while raging. Eagle: enemies have disadvantage on opportunity attacks. Wolf: allies have advantage on melee attacks vs creatures within 5ft of you' });
      if (level >= 6) features.push({ id: 'aspect-of-beast', name: 'Aspect of the Beast', icon: '🦅', actionType: 'free', category: 'subclass_feature',
        description: 'Gain a supernatural benefit from your totem animal' });
      if (level >= 14) features.push({ id: 'totemic-attunement', name: 'Totemic Attunement', icon: '🐻', actionType: 'free', category: 'subclass_feature',
        description: 'Bear: force enemies to attack you. Eagle: fly while raging. Wolf: knock large or smaller creatures prone on hit' });
    }
  }
  
  // ========== FIGHTER SUBCLASSES ==========
  if (classLower === 'fighter') {
    // Champion
    if (subclassLower.includes('champion')) {
      if (level >= 3) features.push({ id: 'improved-critical', name: 'Improved Critical', icon: '🎯', actionType: 'free', category: 'subclass_feature',
        description: 'Crit on 19-20 (18-20 at level 15)' });
      if (level >= 7) features.push({ id: 'remarkable-athlete', name: 'Remarkable Athlete', icon: '🏃', actionType: 'free', category: 'subclass_feature',
        description: 'Add half proficiency to STR/DEX/CON checks that don\'t use proficiency' });
      if (level >= 10) features.push({ id: 'additional-fighting-style', name: 'Additional Fighting Style', icon: '⚔️', actionType: 'free', category: 'subclass_feature',
        description: 'Choose a second fighting style' });
      if (level >= 18) features.push({ id: 'survivor', name: 'Survivor', icon: '❤️', actionType: 'free', category: 'subclass_feature',
        description: 'Regain 5+CON mod HP at start of turn if below half HP' });
    }
    // Battle Master
    if (subclassLower.includes('battle') || subclassLower.includes('master')) {
      if (level >= 3) {
        features.push({ id: 'superiority-dice', name: 'Superiority Dice', icon: '🎲', actionType: 'free', category: 'subclass_feature',
          description: `4d${level >= 18 ? 12 : level >= 10 ? 10 : 8} superiority dice for maneuvers`, 
          usesMax: level >= 15 ? 6 : level >= 7 ? 5 : 4, rechargeOn: 'short' });
        features.push({ id: 'maneuver-trip', name: 'Trip Attack', icon: '🦵', actionType: 'free', category: 'subclass_feature',
          description: 'Add superiority die to damage and knock prone (STR save)', resourceCost: { type: 'superiority_die', amount: 1 } });
        features.push({ id: 'maneuver-precision', name: 'Precision Attack', icon: '🎯', actionType: 'free', category: 'subclass_feature',
          description: 'Add superiority die to attack roll', resourceCost: { type: 'superiority_die', amount: 1 } });
        features.push({ id: 'maneuver-riposte', name: 'Riposte', icon: '↩️', actionType: 'reaction', category: 'subclass_feature',
          description: 'When enemy misses, make attack and add superiority die to damage', resourceCost: { type: 'superiority_die', amount: 1 } });
      }
      if (level >= 7) features.push({ id: 'know-your-enemy', name: 'Know Your Enemy', icon: '🔍', actionType: 'free', category: 'subclass_feature',
        description: 'Learn if target is equal/superior/inferior in two characteristics' });
    }
    // Eldritch Knight
    if (subclassLower.includes('eldritch') || subclassLower.includes('knight')) {
      if (level >= 3) features.push({ id: 'weapon-bond', name: 'Weapon Bond', icon: '🔗', actionType: 'action', category: 'subclass_feature',
        description: "Can't be disarmed of bonded weapon, can summon it as bonus action" });
      if (level >= 7) features.push({ id: 'war-magic', name: 'War Magic', icon: '⚔️', actionType: 'bonus_action', category: 'subclass_feature',
        description: 'When you cast a cantrip, make one weapon attack as bonus action' });
      if (level >= 10) features.push({ id: 'eldritch-strike', name: 'Eldritch Strike', icon: '✨', actionType: 'free', category: 'subclass_feature',
        description: 'Creature has disadvantage on save vs your spell after you hit it' });
    }
  }
  
  // ========== ROGUE SUBCLASSES ==========
  if (classLower === 'rogue') {
    // Thief
    if (subclassLower.includes('thief')) {
      if (level >= 3) features.push({ id: 'fast-hands', name: 'Fast Hands', icon: '✋', actionType: 'bonus_action', category: 'subclass_feature',
        description: 'Use object, pick lock, or disarm trap as bonus action' });
      if (level >= 3) features.push({ id: 'second-story-work', name: 'Second-Story Work', icon: '🧗', actionType: 'free', category: 'subclass_feature',
        description: 'Climb at full speed, add DEX mod to running jump distance' });
      if (level >= 9) features.push({ id: 'supreme-sneak', name: 'Supreme Sneak', icon: '🤫', actionType: 'free', category: 'subclass_feature',
        description: 'Advantage on Stealth if you move no more than half speed' });
      if (level >= 13) features.push({ id: 'use-magic-device', name: 'Use Magic Device', icon: '🪄', actionType: 'free', category: 'subclass_feature',
        description: 'Ignore class/race/level requirements for magic items' });
    }
    // Assassin
    if (subclassLower.includes('assassin')) {
      if (level >= 3) features.push({ id: 'assassinate', name: 'Assassinate', icon: '🗡️', actionType: 'free', category: 'subclass_feature',
        description: 'Advantage on attacks vs creatures that haven\'t acted. Crits against surprised creatures.' });
      if (level >= 9) features.push({ id: 'infiltration-expertise', name: 'Infiltration Expertise', icon: '🎭', actionType: 'free', category: 'subclass_feature',
        description: 'Create false identity with 7 days of work' });
      if (level >= 13) features.push({ id: 'imposter', name: 'Imposter', icon: '👥', actionType: 'free', category: 'subclass_feature',
        description: 'Unerringly mimic speech, writing, and behavior' });
    }
    // Arcane Trickster
    if (subclassLower.includes('arcane') || subclassLower.includes('trickster')) {
      if (level >= 3) features.push({ id: 'mage-hand-legerdemain', name: 'Mage Hand Legerdemain', icon: '✋', actionType: 'bonus_action', category: 'subclass_feature',
        description: 'Control mage hand as bonus action, invisible, can pick locks and disarm traps' });
      if (level >= 9) features.push({ id: 'magical-ambush', name: 'Magical Ambush', icon: '✨', actionType: 'free', category: 'subclass_feature',
        description: 'Disadvantage on saves vs your spells when hidden' });
      if (level >= 13) features.push({ id: 'versatile-trickster', name: 'Versatile Trickster', icon: '🎭', actionType: 'bonus_action', category: 'subclass_feature',
        description: 'Use mage hand to distract creature, giving you advantage' });
    }
  }
  
  // ========== MONK SUBCLASSES ==========
  if (classLower === 'monk') {
    // Way of the Open Hand
    if (subclassLower.includes('open') || subclassLower.includes('hand')) {
      if (level >= 3) features.push({ id: 'open-hand-technique', name: 'Open Hand Technique', icon: '✋', actionType: 'free', category: 'subclass_feature',
        description: 'On Flurry hit: knock prone (DEX save), push 15ft (STR save), or prevent reactions' });
      if (level >= 6) features.push({ id: 'wholeness-of-body', name: 'Wholeness of Body', icon: '❤️', actionType: 'action', category: 'subclass_feature',
        description: 'Heal 3x monk level HP', usesMax: 1, rechargeOn: 'long' });
      if (level >= 11) features.push({ id: 'tranquility', name: 'Tranquility', icon: '🕊️', actionType: 'free', category: 'subclass_feature',
        description: 'Sanctuary effect at end of long rest (WIS save to attack you)' });
      if (level >= 17) features.push({ id: 'quivering-palm', name: 'Quivering Palm', icon: '💀', actionType: 'free', category: 'subclass_feature',
        description: 'After hitting, spend 3 ki to set vibrations. Use action within days equal to monk level to deal 10d10 necrotic or reduce to 0 HP (CON save)' });
    }
    // Way of Shadow
    if (subclassLower.includes('shadow')) {
      if (level >= 3) features.push({ id: 'shadow-arts', name: 'Shadow Arts', icon: '🌑', actionType: 'action', category: 'subclass_feature',
        description: 'Spend 2 ki to cast darkness, darkvision, pass without trace, or silence' });
      if (level >= 6) features.push({ id: 'shadow-step', name: 'Shadow Step', icon: '👤', actionType: 'bonus_action', category: 'subclass_feature',
        description: 'Teleport 60ft from dim light/darkness to dim light/darkness. Gain advantage on first melee attack before end of turn.' });
      if (level >= 11) features.push({ id: 'cloak-of-shadows', name: 'Cloak of Shadows', icon: '🌚', actionType: 'action', category: 'subclass_feature',
        description: 'Become invisible in dim light or darkness until you attack or cast a spell' });
      if (level >= 17) features.push({ id: 'opportunist', name: 'Opportunist', icon: '🗡️', actionType: 'reaction', category: 'subclass_feature',
        description: 'When creature within 5ft is hit by attack from someone else, make melee attack against it' });
    }
    // Way of the Four Elements
    if (subclassLower.includes('four') || subclassLower.includes('element')) {
      if (level >= 3) {
        features.push({ id: 'elemental-attunement', name: 'Elemental Attunement', icon: '🌍', actionType: 'action', category: 'subclass_feature',
          description: 'Minor elemental effects (create fire, move earth, etc.)' });
        features.push({ id: 'fangs-of-fire-snake', name: 'Fangs of the Fire Snake', icon: '🔥', actionType: 'free', category: 'subclass_feature',
          description: 'Spend 1 ki: +10ft reach on unarmed strikes this turn, deal fire damage, spend 1 more ki for +1d10 fire' });
      }
      if (level >= 6) features.push({ id: 'fist-of-unbroken-air', name: 'Fist of Unbroken Air', icon: '💨', actionType: 'action', category: 'subclass_feature',
        description: 'Spend 2 ki: 30ft range, 3d10 bludgeoning, STR save or knocked back 20ft and prone' });
    }
  }
  
  // ========== PALADIN SUBCLASSES ==========
  if (classLower === 'paladin') {
    // Oath of Devotion
    if (subclassLower.includes('devotion')) {
      if (level >= 3) features.push({ id: 'sacred-weapon', name: 'Sacred Weapon', icon: '✨', actionType: 'action', category: 'subclass_feature',
        description: 'Add CHA to attack rolls, weapon emits bright light for 1 minute', resourceCost: { type: 'channel_divinity', amount: 1 } });
      if (level >= 3) features.push({ id: 'turn-the-unholy', name: 'Turn the Unholy', icon: '☀️', actionType: 'action', category: 'subclass_feature',
        description: 'Fiends and undead within 30ft must flee (WIS save)', resourceCost: { type: 'channel_divinity', amount: 1 } });
      if (level >= 7) features.push({ id: 'aura-of-devotion', name: 'Aura of Devotion', icon: '💫', actionType: 'free', category: 'subclass_feature',
        description: 'You and allies within 10ft cannot be charmed' });
      if (level >= 15) features.push({ id: 'purity-of-spirit', name: 'Purity of Spirit', icon: '👼', actionType: 'free', category: 'subclass_feature',
        description: 'Always under protection from evil and good' });
    }
    // Oath of Vengeance
    if (subclassLower.includes('vengeance')) {
      if (level >= 3) features.push({ id: 'abjure-enemy', name: 'Abjure Enemy', icon: '👁️', actionType: 'action', category: 'subclass_feature',
        description: 'One creature within 60ft: frightened, speed 0 (WIS save)', resourceCost: { type: 'channel_divinity', amount: 1 } });
      if (level >= 3) features.push({ id: 'vow-of-enmity', name: 'Vow of Enmity', icon: '🎯', actionType: 'bonus_action', category: 'subclass_feature',
        description: 'Advantage on attacks vs one creature for 1 minute', resourceCost: { type: 'channel_divinity', amount: 1 } });
      if (level >= 7) features.push({ id: 'relentless-avenger', name: 'Relentless Avenger', icon: '🏃', actionType: 'free', category: 'subclass_feature',
        description: 'When you hit with opportunity attack, move up to half speed (no opportunity attacks)' });
      if (level >= 15) features.push({ id: 'soul-of-vengeance', name: 'Soul of Vengeance', icon: '⚔️', actionType: 'reaction', category: 'subclass_feature',
        description: 'When creature under Vow of Enmity attacks, make a melee attack against it' });
    }
    // Oath of the Ancients
    if (subclassLower.includes('ancients') || subclassLower.includes('ancient')) {
      if (level >= 3) features.push({ id: 'natures-wrath', name: "Nature's Wrath", icon: '🌿', actionType: 'action', category: 'subclass_feature',
        description: 'Spectral vines restrain creature (STR or DEX save)', resourceCost: { type: 'channel_divinity', amount: 1 } });
      if (level >= 3) features.push({ id: 'turn-the-faithless', name: 'Turn the Faithless', icon: '🧚', actionType: 'action', category: 'subclass_feature',
        description: 'Fey and fiends within 30ft must flee (WIS save)', resourceCost: { type: 'channel_divinity', amount: 1 } });
      if (level >= 7) features.push({ id: 'aura-of-warding', name: 'Aura of Warding', icon: '🛡️', actionType: 'free', category: 'subclass_feature',
        description: 'You and allies within 10ft have resistance to spell damage' });
    }
  }
  
  // ========== CLERIC SUBCLASSES (DOMAINS) ==========
  if (classLower === 'cleric') {
    // Life Domain
    if (subclassLower.includes('life')) {
      if (level >= 1) features.push({ id: 'disciple-of-life', name: 'Disciple of Life', icon: '❤️', actionType: 'free', category: 'subclass_feature',
        description: 'Healing spells heal additional 2 + spell level HP' });
      if (level >= 2) features.push({ id: 'preserve-life', name: 'Preserve Life', icon: '💚', actionType: 'action', category: 'subclass_feature',
        description: 'Restore 5x cleric level HP divided among creatures within 30ft (max to half HP)', resourceCost: { type: 'channel_divinity', amount: 1 } });
      if (level >= 6) features.push({ id: 'blessed-healer', name: 'Blessed Healer', icon: '✨', actionType: 'free', category: 'subclass_feature',
        description: 'When you heal another, regain 2 + spell level HP' });
      if (level >= 17) features.push({ id: 'supreme-healing', name: 'Supreme Healing', icon: '💖', actionType: 'free', category: 'subclass_feature',
        description: 'Healing spells use max dice instead of rolling' });
    }
    // Light Domain
    if (subclassLower.includes('light')) {
      if (level >= 1) features.push({ id: 'warding-flare', name: 'Warding Flare', icon: '✨', actionType: 'reaction', category: 'subclass_feature',
        description: 'When attacked, impose disadvantage (enemy fails if blinded). Uses WIS mod per long rest', usesMax: 3, rechargeOn: 'long' });
      if (level >= 2) features.push({ id: 'radiance-of-dawn', name: 'Radiance of the Dawn', icon: '☀️', actionType: 'action', category: 'subclass_feature',
        description: 'Dispel magical darkness, 2d10+cleric level radiant damage in 30ft (CON save half)', resourceCost: { type: 'channel_divinity', amount: 1 } });
      if (level >= 6) features.push({ id: 'improved-flare', name: 'Improved Flare', icon: '💫', actionType: 'reaction', category: 'subclass_feature',
        description: 'Warding Flare can protect allies within 30ft' });
    }
    // War Domain
    if (subclassLower.includes('war')) {
      if (level >= 1) features.push({ id: 'war-priest', name: 'War Priest', icon: '⚔️', actionType: 'bonus_action', category: 'subclass_feature',
        description: 'Make one weapon attack as bonus action after Attack action', usesMax: 3, rechargeOn: 'long' });
      if (level >= 2) features.push({ id: 'guided-strike', name: 'Guided Strike', icon: '🎯', actionType: 'free', category: 'subclass_feature',
        description: '+10 to attack roll', resourceCost: { type: 'channel_divinity', amount: 1 } });
      if (level >= 6) features.push({ id: 'war-gods-blessing', name: "War God's Blessing", icon: '🙏', actionType: 'reaction', category: 'subclass_feature',
        description: "Grant ally within 30ft +10 to attack roll", resourceCost: { type: 'channel_divinity', amount: 1 } });
    }
  }
  
  // ========== WIZARD SUBCLASSES ==========
  if (classLower === 'wizard') {
    // Evocation
    if (subclassLower.includes('evocation') || subclassLower.includes('evoker')) {
      if (level >= 2) features.push({ id: 'sculpt-spells', name: 'Sculpt Spells', icon: '🎨', actionType: 'free', category: 'subclass_feature',
        description: 'Choose up to 1+spell level creatures to auto-succeed on evocation spell saves and take no damage' });
      if (level >= 6) features.push({ id: 'potent-cantrip', name: 'Potent Cantrip', icon: '✨', actionType: 'free', category: 'subclass_feature',
        description: 'Cantrips deal half damage on successful saves' });
      if (level >= 10) features.push({ id: 'empowered-evocation', name: 'Empowered Evocation', icon: '💥', actionType: 'free', category: 'subclass_feature',
        description: 'Add INT mod to evocation spell damage' });
      if (level >= 14) features.push({ id: 'overchannel', name: 'Overchannel', icon: '⚡', actionType: 'free', category: 'subclass_feature',
        description: 'Max damage on 1st-5th level evocation spell (take 2d12 necrotic per spell level after first use per long rest)' });
    }
    // Abjuration
    if (subclassLower.includes('abjur')) {
      if (level >= 2) features.push({ id: 'arcane-ward', name: 'Arcane Ward', icon: '🛡️', actionType: 'free', category: 'subclass_feature',
        description: `Ward with ${level * 2 + 2} HP, regains HP when you cast abjuration spells` });
      if (level >= 6) features.push({ id: 'projected-ward', name: 'Projected Ward', icon: '🛡️', actionType: 'reaction', category: 'subclass_feature',
        description: 'Use ward to absorb damage for ally within 30ft' });
      if (level >= 10) features.push({ id: 'improved-abjuration', name: 'Improved Abjuration', icon: '✨', actionType: 'free', category: 'subclass_feature',
        description: 'Add proficiency bonus to abjuration ability checks' });
    }
    // Divination
    if (subclassLower.includes('divin')) {
      if (level >= 2) features.push({ id: 'portent', name: 'Portent', icon: '🔮', actionType: 'free', category: 'subclass_feature',
        description: 'Roll 2 d20s after long rest. Replace any attack/save/ability check with these rolls.', usesMax: 2, rechargeOn: 'long' });
      if (level >= 6) features.push({ id: 'expert-divination', name: 'Expert Divination', icon: '📖', actionType: 'free', category: 'subclass_feature',
        description: 'Recover a spell slot (level < spell cast) when casting divination spell' });
      if (level >= 10) features.push({ id: 'third-eye', name: 'The Third Eye', icon: '👁️', actionType: 'action', category: 'subclass_feature',
        description: 'Gain darkvision 60ft, see ethereal, read any language, or see invisibility' });
    }
  }
  
  // ========== SORCERER SUBCLASSES ==========
  if (classLower === 'sorcerer') {
    // Draconic Bloodline
    if (subclassLower.includes('dragon') || subclassLower.includes('draconic')) {
      if (level >= 1) features.push({ id: 'draconic-resilience', name: 'Draconic Resilience', icon: '🐉', actionType: 'free', category: 'subclass_feature',
        description: '+1 HP per level, AC 13 + DEX when unarmored' });
      if (level >= 6) features.push({ id: 'elemental-affinity', name: 'Elemental Affinity', icon: '✨', actionType: 'free', category: 'subclass_feature',
        description: 'Add CHA to damage of ancestry damage type, spend 1 sorcery point for resistance' });
      if (level >= 14) features.push({ id: 'dragon-wings', name: 'Dragon Wings', icon: '🦇', actionType: 'bonus_action', category: 'subclass_feature',
        description: 'Sprout wings, gain fly speed equal to walking speed' });
      if (level >= 18) features.push({ id: 'draconic-presence', name: 'Draconic Presence', icon: '👁️', actionType: 'action', category: 'subclass_feature',
        description: 'Spend 5 sorcery points: 60ft aura of awe or fear for 1 minute (WIS save)' });
    }
    // Wild Magic
    if (subclassLower.includes('wild')) {
      if (level >= 1) features.push({ id: 'wild-magic-surge', name: 'Wild Magic Surge', icon: '🎲', actionType: 'free', category: 'subclass_feature',
        description: 'Roll d20 after casting. On 1, roll on Wild Magic table. (passive)' });
      if (level >= 1) features.push({ id: 'tides-of-chaos', name: 'Tides of Chaos', icon: '🌊', actionType: 'free', category: 'subclass_feature',
        description: 'Gain advantage on one attack/ability check/save', usesMax: 1, rechargeOn: 'long' });
      if (level >= 6) features.push({ id: 'bend-luck', name: 'Bend Luck', icon: '🍀', actionType: 'reaction', category: 'subclass_feature',
        description: 'Add or subtract 1d4 from creature\'s roll', resourceCost: { type: 'sorcery_points', amount: 2 } });
    }
  }
  
  // ========== WARLOCK SUBCLASSES ==========
  if (classLower === 'warlock') {
    // The Fiend
    if (subclassLower.includes('fiend')) {
      if (level >= 1) features.push({ id: 'dark-ones-blessing', name: "Dark One's Blessing", icon: '💀', actionType: 'free', category: 'subclass_feature',
        description: 'Gain CHA mod + warlock level temp HP when you reduce hostile to 0' });
      if (level >= 6) features.push({ id: 'dark-ones-luck', name: "Dark One's Own Luck", icon: '🎲', actionType: 'free', category: 'subclass_feature',
        description: 'Add 1d10 to ability check or save', usesMax: 1, rechargeOn: 'short' });
      if (level >= 10) features.push({ id: 'fiendish-resilience', name: 'Fiendish Resilience', icon: '🛡️', actionType: 'free', category: 'subclass_feature',
        description: 'Choose damage type resistance after short/long rest' });
    }
    // The Great Old One
    if (subclassLower.includes('great') || subclassLower.includes('old')) {
      if (level >= 1) features.push({ id: 'awakened-mind', name: 'Awakened Mind', icon: '🧠', actionType: 'free', category: 'subclass_feature',
        description: 'Telepathy 30ft with any creature that understands a language' });
      if (level >= 6) features.push({ id: 'entropic-ward', name: 'Entropic Ward', icon: '🛡️', actionType: 'reaction', category: 'subclass_feature',
        description: 'When attacked, impose disadvantage. If miss, gain advantage on next attack vs that creature.', usesMax: 1, rechargeOn: 'short' });
      if (level >= 10) features.push({ id: 'thought-shield', name: 'Thought Shield', icon: '🧠', actionType: 'free', category: 'subclass_feature',
        description: 'Resistance to psychic, thoughts can\'t be read' });
    }
    // The Archfey
    if (subclassLower.includes('fey') || subclassLower.includes('archfey')) {
      if (level >= 1) features.push({ id: 'fey-presence', name: 'Fey Presence', icon: '🧚', actionType: 'action', category: 'subclass_feature',
        description: 'Creatures in 10ft cube charmed or frightened until end of next turn (WIS save)', usesMax: 1, rechargeOn: 'short' });
      if (level >= 6) features.push({ id: 'misty-escape', name: 'Misty Escape', icon: '💨', actionType: 'reaction', category: 'subclass_feature',
        description: 'When damaged, turn invisible and teleport 60ft', usesMax: 1, rechargeOn: 'short' });
      if (level >= 10) features.push({ id: 'beguiling-defenses', name: 'Beguiling Defenses', icon: '🛡️', actionType: 'reaction', category: 'subclass_feature',
        description: 'Immune to charm, can reflect charm back (WIS save)' });
    }
  }
  
  // ========== RANGER SUBCLASSES ==========
  if (classLower === 'ranger') {
    // Hunter
    if (subclassLower.includes('hunter')) {
      if (level >= 3) features.push({ id: 'colossus-slayer', name: 'Colossus Slayer', icon: '🎯', actionType: 'free', category: 'subclass_feature',
        description: 'Once per turn, deal extra 1d8 damage to creature below max HP' });
      if (level >= 7) features.push({ id: 'escape-the-horde', name: 'Escape the Horde', icon: '🏃', actionType: 'free', category: 'subclass_feature',
        description: 'Opportunity attacks against you have disadvantage' });
      if (level >= 11) features.push({ id: 'volley', name: 'Volley', icon: '🏹', actionType: 'action', category: 'subclass_feature',
        description: 'Make a ranged attack against each creature within 10ft of a point in range' });
    }
    // Beast Master
    if (subclassLower.includes('beast')) {
      if (level >= 3) features.push({ id: 'rangers-companion', name: "Ranger's Companion", icon: '🐺', actionType: 'bonus_action', category: 'subclass_feature',
        description: 'Command companion to take Attack, Dash, Disengage, Dodge, or Help action' });
      if (level >= 7) features.push({ id: 'exceptional-training', name: 'Exceptional Training', icon: '🎓', actionType: 'bonus_action', category: 'subclass_feature',
        description: 'Companion can Dash, Disengage, Dodge, or Help as bonus action on your turn' });
      if (level >= 11) features.push({ id: 'bestial-fury', name: 'Bestial Fury', icon: '⚔️', actionType: 'free', category: 'subclass_feature',
        description: 'Companion attacks twice when you command it to Attack' });
    }
  }
  
  // ========== DRUID SUBCLASSES ==========
  if (classLower === 'druid') {
    // Circle of the Land
    if (subclassLower.includes('land')) {
      if (level >= 2) features.push({ id: 'natural-recovery', name: 'Natural Recovery', icon: '🌿', actionType: 'free', category: 'subclass_feature',
        description: 'Recover spell slots during short rest (total levels ≤ half druid level)', usesMax: 1, rechargeOn: 'long' });
      if (level >= 6) features.push({ id: 'lands-stride', name: "Land's Stride", icon: '🚶', actionType: 'free', category: 'subclass_feature',
        description: 'Move through nonmagical difficult terrain without extra cost, advantage on saves vs magical plants' });
      if (level >= 10) features.push({ id: 'natures-ward', name: "Nature's Ward", icon: '🛡️', actionType: 'free', category: 'subclass_feature',
        description: 'Immune to poison, disease, and charm/frighten by elementals or fey' });
    }
    // Circle of the Moon
    if (subclassLower.includes('moon')) {
      if (level >= 2) features.push({ id: 'combat-wild-shape', name: 'Combat Wild Shape', icon: '🐻', actionType: 'bonus_action', category: 'subclass_feature',
        description: 'Wild Shape as bonus action, spend spell slot to heal 1d8 per slot level' });
      if (level >= 2) features.push({ id: 'circle-forms', name: 'Circle Forms', icon: '🦁', actionType: 'free', category: 'subclass_feature',
        description: `Wild Shape into beasts up to CR ${level >= 18 ? 6 : level >= 15 ? 5 : level >= 12 ? 4 : level >= 9 ? 3 : level >= 6 ? 2 : 1}` });
      if (level >= 6) features.push({ id: 'primal-strike', name: 'Primal Strike', icon: '⚔️', actionType: 'free', category: 'subclass_feature',
        description: 'Beast form attacks count as magical' });
      if (level >= 10) features.push({ id: 'elemental-wild-shape', name: 'Elemental Wild Shape', icon: '🌍', actionType: 'free', category: 'subclass_feature',
        description: 'Spend 2 Wild Shape uses to become an elemental' });
    }
  }
  
  // ========== BARD SUBCLASSES ==========
  if (classLower === 'bard') {
    // College of Lore
    if (subclassLower.includes('lore')) {
      if (level >= 3) features.push({ id: 'cutting-words', name: 'Cutting Words', icon: '🎭', actionType: 'reaction', category: 'subclass_feature',
        description: 'Subtract Bardic Inspiration die from enemy attack, ability check, or damage roll' });
      if (level >= 6) features.push({ id: 'additional-magical-secrets', name: 'Additional Magical Secrets', icon: '📚', actionType: 'free', category: 'subclass_feature',
        description: 'Learn 2 spells from any class' });
      if (level >= 14) features.push({ id: 'peerless-skill', name: 'Peerless Skill', icon: '✨', actionType: 'free', category: 'subclass_feature',
        description: 'Add Bardic Inspiration to your own ability checks' });
    }
    // College of Valor
    if (subclassLower.includes('valor')) {
      if (level >= 3) features.push({ id: 'combat-inspiration', name: 'Combat Inspiration', icon: '⚔️', actionType: 'free', category: 'subclass_feature',
        description: 'Bardic Inspiration can be added to damage or AC (after attack roll)' });
      if (level >= 6) features.push({ id: 'extra-attack-valor', name: 'Extra Attack', icon: '⚔️', actionType: 'free', category: 'subclass_feature',
        description: 'Attack twice when you take the Attack action' });
      if (level >= 14) features.push({ id: 'battle-magic', name: 'Battle Magic', icon: '✨', actionType: 'bonus_action', category: 'subclass_feature',
        description: 'When you cast a spell, make one weapon attack as bonus action' });
    }
  }
  
  return features;
}

// Get racial abilities
function getRacialAbilities(race: string, subrace?: string): CombatAction[] {
  const abilities: CombatAction[] = [];
  const raceLower = race?.toLowerCase() || '';
  const subraceLower = subrace?.toLowerCase() || '';
  
  // Dragonborn
  if (raceLower.includes('dragonborn')) {
    abilities.push({ id: 'breath-weapon', name: 'Breath Weapon', icon: '🐉', actionType: 'action', category: 'racial', 
      description: '2d6 damage in 15ft cone or 30ft line (type based on ancestry)', usesMax: 1, rechargeOn: 'short' });
  }
  
  // Tiefling
  if (raceLower.includes('tiefling')) {
    abilities.push({ id: 'hellish-rebuke', name: 'Hellish Rebuke', icon: '🔥', actionType: 'reaction', category: 'racial', 
      description: '2d10 fire damage when hit (CHA save for half)', usesMax: 1, rechargeOn: 'long' });
  }
  
  // Aasimar
  if (raceLower.includes('aasimar')) {
    abilities.push({ id: 'healing-hands', name: 'Healing Hands', icon: '✋', actionType: 'action', category: 'racial', 
      description: 'Touch heal for your level in HP', usesMax: 1, rechargeOn: 'long' });
    if (subraceLower.includes('protector')) {
      abilities.push({ id: 'radiant-soul', name: 'Radiant Soul', icon: '👼', actionType: 'action', category: 'racial', 
        description: 'Fly 30ft, extra radiant damage for 1 minute', usesMax: 1, rechargeOn: 'long' });
    }
    if (subraceLower.includes('scourge')) {
      abilities.push({ id: 'radiant-consumption', name: 'Radiant Consumption', icon: '☀️', actionType: 'action', category: 'racial', 
        description: 'Radiant aura damages nearby creatures for 1 minute', usesMax: 1, rechargeOn: 'long' });
    }
    if (subraceLower.includes('fallen')) {
      abilities.push({ id: 'necrotic-shroud', name: 'Necrotic Shroud', icon: '💀', actionType: 'action', category: 'racial', 
        description: 'Frighten nearby enemies, extra necrotic damage for 1 minute', usesMax: 1, rechargeOn: 'long' });
    }
  }
  
  // Half-Orc
  if (raceLower.includes('half-orc')) {
    abilities.push({ id: 'relentless-endurance', name: 'Relentless Endurance', icon: '💪', actionType: 'reaction', category: 'racial', 
      description: 'Drop to 1 HP instead of 0 (once per long rest)', usesMax: 1, rechargeOn: 'long' });
    abilities.push({ id: 'savage-attacks', name: 'Savage Attacks', icon: '⚔️', actionType: 'free', category: 'racial', 
      description: 'Roll one extra damage die on critical hits' });
  }
  
  // Halfling
  if (raceLower.includes('halfling')) {
    abilities.push({ id: 'lucky', name: 'Lucky', icon: '🍀', actionType: 'free', category: 'racial', 
      description: 'Reroll natural 1s on attacks, saves, and ability checks' });
    if (subraceLower.includes('stout')) {
      abilities.push({ id: 'stout-resilience', name: 'Stout Resilience', icon: '🛡️', actionType: 'free', category: 'racial', 
        description: 'Advantage on saves vs poison, resistance to poison damage' });
    }
  }
  
  // Dwarf
  if (raceLower.includes('dwarf')) {
    abilities.push({ id: 'dwarven-resilience', name: 'Dwarven Resilience', icon: '🛡️', actionType: 'free', category: 'racial', 
      description: 'Advantage on saves vs poison, resistance to poison damage' });
  }
  
  // Elf
  if (raceLower.includes('elf')) {
    abilities.push({ id: 'fey-ancestry', name: 'Fey Ancestry', icon: '🧝', actionType: 'free', category: 'racial', 
      description: 'Advantage on saves vs charm, immune to magical sleep' });
    if (subraceLower.includes('high')) {
      abilities.push({ id: 'high-elf-cantrip', name: 'High Elf Cantrip', icon: '✨', actionType: 'action', category: 'racial', 
        description: 'You know one wizard cantrip' });
    }
    if (subraceLower.includes('wood')) {
      abilities.push({ id: 'mask-of-the-wild', name: 'Mask of the Wild', icon: '🌿', actionType: 'free', category: 'racial', 
        description: 'Hide when lightly obscured by natural phenomena' });
    }
    if (subraceLower.includes('drow') || subraceLower.includes('dark')) {
      abilities.push({ id: 'drow-magic', name: 'Drow Magic', icon: '🌙', actionType: 'action', category: 'racial', 
        description: 'Dancing Lights cantrip, Faerie Fire and Darkness at higher levels' });
    }
  }
  
  // Gnome
  if (raceLower.includes('gnome')) {
    abilities.push({ id: 'gnome-cunning', name: 'Gnome Cunning', icon: '🧠', actionType: 'free', category: 'racial', 
      description: 'Advantage on INT, WIS, CHA saves vs magic' });
  }
  
  return abilities;
}

// Build complete combat action catalog for a character
function buildCombatActionCatalog(character: Character): {
  standardActions: CombatAction[];
  classFeatures: CombatAction[];
  subclassFeatures: CombatAction[];
  racialAbilities: CombatAction[];
  spells: CombatAction[];
  reactions: CombatAction[];
} {
  const classLower = character.class?.toLowerCase() || '';
  const spellsData = character.spells as any || {};
  const featuresData = character.features as any[] || [];
  
  // Get all standard actions
  const standardActions = getStandardCombatActions();
  
  // Get class features
  const classFeatures = getClassFeatures(classLower, character.level);
  
  // Get subclass features
  const subclassFeatures = getSubclassFeatures(classLower, character.subclass || undefined, character.level);
  
  // Get racial abilities
  const racialAbilities = getRacialAbilities(character.race, character.subrace || undefined);
  
  // Build spell actions from character's actual spell data
  const spells: CombatAction[] = [];
  
  // Add cantrips
  if (spellsData.cantripsKnown) {
    spellsData.cantripsKnown.forEach((cantrip: any) => {
      spells.push({
        id: `spell-${cantrip.id || cantrip.name}`,
        name: cantrip.name,
        icon: '✨',
        actionType: cantrip.castingTime?.includes('bonus') ? 'bonus_action' : 
                   cantrip.castingTime?.includes('reaction') ? 'reaction' : 'action',
        category: 'spell',
        description: cantrip.description || 'Cantrip',
        damage: cantrip.damage,
        damageType: cantrip.damageType,
        range: cantrip.range,
        spellLevel: 0,
        requiresConcentration: cantrip.concentration
      });
    });
  }
  
  // Add known/prepared spells
  const knownSpells = spellsData.known || [];
  const preparedIds = spellsData.prepared || [];
  
  knownSpells.forEach((spell: any) => {
    const isPrepared = preparedIds.includes(spell.id) || preparedIds.includes(spell.name);
    if (isPrepared || !['cleric', 'druid', 'paladin', 'wizard'].includes(classLower)) {
      spells.push({
        id: `spell-${spell.id || spell.name}`,
        name: spell.name,
        icon: spell.level === 0 ? '✨' : '📜',
        actionType: spell.castingTime?.includes('bonus') ? 'bonus_action' : 
                   spell.castingTime?.includes('reaction') ? 'reaction' : 'action',
        category: 'spell',
        description: spell.description || `Level ${spell.level} spell`,
        damage: spell.damage,
        damageType: spell.damageType,
        range: spell.range,
        spellLevel: spell.level,
        requiresConcentration: spell.concentration,
        enabled: isPrepared || spell.level === 0
      });
    }
  });
  
  // Add character features stored in database
  featuresData.forEach((feature: any) => {
    if (feature.combatAction) {
      spells.push({
        id: `feature-${feature.id || feature.name}`,
        name: feature.name,
        icon: '⭐',
        actionType: feature.actionType || 'action',
        category: 'class_feature',
        description: feature.description,
        damage: feature.damage,
        damageType: feature.damageType,
        usesMax: feature.usesMax,
        usesRemaining: feature.usesRemaining,
        rechargeOn: feature.rechargeOn
      });
    }
  });
  
  // Separate reactions for easy access
  const reactions = [
    ...classFeatures.filter(f => f.actionType === 'reaction'),
    ...subclassFeatures.filter(f => f.actionType === 'reaction'),
    ...racialAbilities.filter(f => f.actionType === 'reaction'),
    ...spells.filter(s => s.actionType === 'reaction')
  ];
  
  return {
    standardActions,
    classFeatures: classFeatures.filter(f => f.actionType !== 'reaction'),
    subclassFeatures: subclassFeatures.filter(f => f.actionType !== 'reaction'),
    racialAbilities: racialAbilities.filter(f => f.actionType !== 'reaction'),
    spells: spells.filter(s => s.actionType !== 'reaction'),
    reactions
  };
}

// Legacy interface for backward compatibility
interface ClassAbility {
  id: string;
  name: string;
  icon: string;
  type: 'action' | 'bonus_action' | 'attack' | 'spell' | 'heal' | 'buff' | 'movement' | 'racial' | 'subclass';
  description: string;
  usesPerRest?: string;
}

// Legacy function for backward compatibility - returns abilities for ActionBar
function getClassAbilities(classLower: string, level: number, subclass?: string, race?: string, subrace?: string): ClassAbility[] {
  const baseAbilities: ClassAbility[] = [
    { id: 'move', name: 'Move', icon: '👟', type: 'movement', description: 'Move to a hex' },
  ];
  
  // Get class features
  const classFeatures = getClassFeatures(classLower, level);
  // Get subclass features
  const subclassFeatures = getSubclassFeatures(classLower, subclass, level);
  // Get racial abilities
  const racialAbilities = getRacialAbilities(race || '', subrace);
  
  // Combine and prioritize active abilities (those with action/bonus_action types)
  const allFeatures = [
    ...classFeatures,
    ...subclassFeatures,
    ...racialAbilities
  ];
  
  // Filter for usable abilities (not passive/free) and prioritize by action type
  const usableFeatures = allFeatures.filter(f => 
    f.actionType === 'action' || f.actionType === 'bonus_action' || 
    (f.usesMax && f.usesMax > 0) || f.category === 'racial'
  );
  
  const classAbilities: ClassAbility[] = usableFeatures.slice(0, 5).map(f => ({
    id: f.id,
    name: f.name,
    icon: f.icon,
    type: f.actionType === 'bonus_action' ? 'bonus_action' : 
          f.category === 'spell' ? 'spell' : 
          f.category === 'racial' ? 'racial' :
          f.category === 'subclass_feature' ? 'subclass' :
          f.id.includes('heal') || f.id.includes('hands') ? 'heal' : 'action',
    description: f.description,
    usesPerRest: f.usesMax ? `${f.usesMax}/${f.rechargeOn || 'long'} rest` : undefined
  }));
  
  return [
    ...baseAbilities,
    ...classAbilities,
    { id: 'rest', name: 'Rest', icon: '💤', type: 'heal', description: 'Short rest to recover' },
  ];
}

// Legacy function for backward compatibility
function getCombatClassAbilities(classLower: string, level: number): { name: string; type: 'action' | 'bonus_action'; description: string; usesPerRest?: string }[] {
  const features = getClassFeatures(classLower, level);
  return features
    .filter(f => f.actionType === 'action' || f.actionType === 'bonus_action')
    .map(f => ({
      name: f.name,
      type: f.actionType as 'action' | 'bonus_action',
      description: f.description,
      usesPerRest: f.usesMax ? `${f.usesMax}/${f.rechargeOn || 'long'} rest` : undefined
    }));
}

// Initialize class resources based on character class and level
function initializeClassResources(classLower: string, level: number, chaMod: number): ClassResources {
  const resources: ClassResources = {};
  
  switch (classLower) {
    case 'barbarian':
      resources.rageUses = { current: Math.min(2 + Math.floor((level - 1) / 4), 6), max: Math.min(2 + Math.floor((level - 1) / 4), 6) };
      break;
    case 'bard':
      const bardicMax = Math.max(1, chaMod);
      resources.bardicInspiration = { current: bardicMax, max: bardicMax };
      break;
    case 'cleric':
      resources.channelDivinity = { current: level >= 18 ? 3 : level >= 6 ? 2 : 1, max: level >= 18 ? 3 : level >= 6 ? 2 : 1 };
      break;
    case 'druid':
      resources.wildShapeUses = { current: 2, max: 2 };
      break;
    case 'fighter':
      if (level >= 2) resources.actionSurge = { current: level >= 17 ? 2 : 1, max: level >= 17 ? 2 : 1 };
      resources.secondWind = { current: 1, max: 1 };
      break;
    case 'monk':
      resources.kiPoints = { current: level, max: level };
      break;
    case 'paladin':
      resources.channelDivinity = { current: 1, max: 1 };
      resources.layOnHandsPool = level * 5;
      resources.divineSmite = true;
      break;
    case 'sorcerer':
      resources.sorceryPoints = { current: level, max: level };
      break;
    case 'warlock':
      // Warlock uses Pact Magic (spell slots) - handled separately
      break;
    case 'wizard':
      resources.arcaneRecovery = { usedThisDay: false };
      break;
  }
  
  return resources;
}

// Class Resource Display Component
function ClassResourceDisplay({ 
  classLower, 
  resources, 
  level 
}: { 
  classLower: string; 
  resources: ClassResources; 
  level: number;
}) {
  const getResourceItems = () => {
    const items: { name: string; current: number; max: number; color: string }[] = [];
    
    if (resources.rageUses) {
      items.push({ name: 'Rage', current: resources.rageUses.current, max: resources.rageUses.max, color: 'bg-red-500' });
    }
    if (resources.bardicInspiration) {
      items.push({ name: 'Bardic Inspiration', current: resources.bardicInspiration.current, max: resources.bardicInspiration.max, color: 'bg-pink-500' });
    }
    if (resources.channelDivinity) {
      items.push({ name: 'Channel Divinity', current: resources.channelDivinity.current, max: resources.channelDivinity.max, color: 'bg-yellow-500' });
    }
    if (resources.wildShapeUses) {
      items.push({ name: 'Wild Shape', current: resources.wildShapeUses.current, max: resources.wildShapeUses.max, color: 'bg-green-500' });
    }
    if (resources.actionSurge) {
      items.push({ name: 'Action Surge', current: resources.actionSurge.current, max: resources.actionSurge.max, color: 'bg-orange-500' });
    }
    if (resources.secondWind) {
      items.push({ name: 'Second Wind', current: resources.secondWind.current, max: resources.secondWind.max, color: 'bg-blue-400' });
    }
    if (resources.kiPoints) {
      items.push({ name: 'Ki Points', current: resources.kiPoints.current, max: resources.kiPoints.max, color: 'bg-cyan-500' });
    }
    if (resources.sorceryPoints) {
      items.push({ name: 'Sorcery Points', current: resources.sorceryPoints.current, max: resources.sorceryPoints.max, color: 'bg-purple-500' });
    }
    if (resources.layOnHandsPool !== undefined) {
      items.push({ name: 'Lay on Hands', current: resources.layOnHandsPool, max: level * 5, color: 'bg-amber-400' });
    }
    
    return items;
  };
  
  const resourceItems = getResourceItems();
  if (resourceItems.length === 0) return null;
  
  return (
    <div className="flex flex-wrap gap-2">
      {resourceItems.map((item, idx) => (
        <div key={idx} className="flex items-center gap-1 px-2 py-1 bg-gray-800/80 rounded border border-gray-700 text-xs">
          <span className="text-gray-400">{item.name}:</span>
          <div className="flex gap-0.5">
            {Array.from({ length: item.max }).map((_, i) => (
              <div 
                key={i} 
                className={`w-2.5 h-2.5 rounded-full ${i < item.current ? item.color : 'bg-gray-700'}`}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function SpellPanel({
  cantrips,
  spells,
  spellSlots,
  canAct,
  onCast,
  onClose,
  isPending
}: {
  cantrips: string[];
  spells: string[];
  spellSlots: Record<string, { current: number; max: number }>;
  canAct: boolean;
  onCast: (spell: string) => void;
  onClose: () => void;
  isPending: boolean;
}) {
  return (
    <div className="fixed bottom-28 left-1/2 -translate-x-1/2 z-50 w-[500px] max-h-[300px] overflow-auto">
      <Card className="bg-gray-900/95 border-purple-600/50">
        <CardHeader className="py-2 px-4 flex flex-row items-center justify-between">
          <CardTitle className="text-purple-300 text-sm flex items-center gap-2">
            <Sparkles className="w-4 h-4" /> Spells
          </CardTitle>
          <button onClick={onClose} className="text-gray-400 hover:text-white">×</button>
        </CardHeader>
        <CardContent className="py-2 px-4">
          {cantrips.length > 0 && (
            <div className="mb-3">
              <div className="text-xs text-gray-400 mb-1">Cantrips (At Will)</div>
              <div className="flex flex-wrap gap-2">
                {cantrips.map((cantrip, idx) => (
                  <button
                    key={idx}
                    onClick={() => onCast(cantrip)}
                    disabled={isPending || !canAct}
                    className="px-3 py-1.5 rounded bg-purple-800/50 border border-purple-500/50 text-purple-200 text-xs hover:bg-purple-700/50 disabled:opacity-50"
                  >
                    {cantrip}
                  </button>
                ))}
              </div>
            </div>
          )}
          
          {Object.keys(spellSlots).length > 0 && (
            <div className="mb-3">
              <div className="text-xs text-gray-400 mb-1">Spell Slots</div>
              <div className="flex gap-4 text-xs">
                {Object.entries(spellSlots).map(([level, slots]) => (
                  <div key={level} className="flex items-center gap-1">
                    <span className="text-gray-400">Lvl {level}:</span>
                    <span className={slots.current > 0 ? 'text-purple-300' : 'text-gray-600'}>
                      {slots.current}/{slots.max}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
          
          {spells.length > 0 && (
            <div>
              <div className="text-xs text-gray-400 mb-1">Prepared Spells</div>
              <div className="flex flex-wrap gap-2">
                {spells.map((spell, idx) => (
                  <button
                    key={idx}
                    onClick={() => onCast(spell)}
                    disabled={isPending || !canAct}
                    className="px-3 py-1.5 rounded bg-indigo-800/50 border border-indigo-500/50 text-indigo-200 text-xs hover:bg-indigo-700/50 disabled:opacity-50"
                  >
                    {spell}
                  </button>
                ))}
              </div>
            </div>
          )}
          
          {cantrips.length === 0 && spells.length === 0 && (
            <div className="text-center text-gray-500 py-4 text-sm">
              No spells prepared
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function AbilityPanel({
  abilities,
  canAct,
  canBonusAction,
  onUse,
  onClose,
  isPending
}: {
  abilities: { name: string; type: 'action' | 'bonus_action'; description: string; usesPerRest?: string }[];
  canAct: boolean;
  canBonusAction: boolean;
  onUse: (ability: string) => void;
  onClose: () => void;
  isPending: boolean;
}) {
  return (
    <div className="fixed bottom-28 left-1/2 -translate-x-1/2 z-50 w-[400px] max-h-[300px] overflow-auto">
      <Card className="bg-gray-900/95 border-cyan-600/50">
        <CardHeader className="py-2 px-4 flex flex-row items-center justify-between">
          <CardTitle className="text-cyan-300 text-sm flex items-center gap-2">
            <Zap className="w-4 h-4" /> Class Abilities
          </CardTitle>
          <button onClick={onClose} className="text-gray-400 hover:text-white">×</button>
        </CardHeader>
        <CardContent className="py-2 px-4 space-y-2">
          {abilities.map((ability, idx) => {
            const canUse = ability.type === 'action' ? canAct : canBonusAction;
            return (
              <button
                key={idx}
                onClick={() => onUse(ability.name)}
                disabled={isPending || !canUse}
                className="w-full p-2 rounded bg-cyan-800/30 border border-cyan-500/30 text-left hover:bg-cyan-700/40 disabled:opacity-50"
              >
                <div className="flex items-center justify-between">
                  <span className="text-cyan-200 text-sm font-medium">{ability.name}</span>
                  <span className={`text-xs px-2 py-0.5 rounded ${ability.type === 'action' ? 'bg-green-600/50' : 'bg-blue-600/50'}`}>
                    {ability.type === 'action' ? 'Action' : 'Bonus'}
                  </span>
                </div>
                <div className="text-xs text-gray-400 mt-1">{ability.description}</div>
                {ability.usesPerRest && (
                  <div className="text-xs text-amber-400/70 mt-0.5">{ability.usesPerRest}</div>
                )}
              </button>
            );
          })}
          
          {abilities.length === 0 && (
            <div className="text-center text-gray-500 py-4 text-sm">
              No class abilities available yet
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// Comprehensive Spell Panel - displays all character spells from database
function ComprehensiveSpellPanel({
  cantrips,
  preparedSpells,
  allKnownSpells,
  spellSlots,
  canAct,
  canBonusAction,
  bonusActionSpellCast,
  onCast,
  onClose,
  isPending,
  classLower
}: {
  cantrips: any[];
  preparedSpells: any[];
  allKnownSpells: any[];
  spellSlots: Record<string, { current: number; max: number }>;
  canAct: boolean;
  canBonusAction: boolean;
  bonusActionSpellCast: boolean;
  onCast: (spell: any) => void;
  onClose: () => void;
  isPending: boolean;
  classLower: string;
}) {
  const [activeLevel, setActiveLevel] = useState<number>(0);
  
  // Group spells by level
  const spellsByLevel: Record<number, any[]> = { 0: cantrips };
  preparedSpells.forEach((spell: any) => {
    const level = spell.level || 1;
    if (!spellsByLevel[level]) spellsByLevel[level] = [];
    spellsByLevel[level].push(spell);
  });
  
  const levels = Object.keys(spellsByLevel).map(Number).sort((a, b) => a - b);
  
  const getSpellTypeColor = (spell: any) => {
    const castingTime = spell.castingTime?.toLowerCase() || '';
    if (castingTime.includes('bonus')) return 'border-blue-500 bg-blue-900/50';
    if (castingTime.includes('reaction')) return 'border-purple-500 bg-purple-900/50';
    return 'border-indigo-500 bg-indigo-900/50';
  };
  
  const getActionType = (spell: any): string => {
    const castingTime = spell.castingTime?.toLowerCase() || '';
    if (castingTime.includes('bonus')) return 'Bonus';
    if (castingTime.includes('reaction')) return 'Reaction';
    return 'Action';
  };
  
  // PHB Bonus Action Spellcasting Rule:
  // If you cast a spell as a bonus action, you can only cast cantrips with your action that turn
  const canCastSpell = (spell: any): boolean => {
    const castingTime = spell.castingTime?.toLowerCase() || '';
    const isCantrip = (spell.level || 0) === 0;
    const isBonusActionSpell = castingTime.includes('bonus');
    
    // If a bonus action spell was cast this turn, only cantrips can be cast with action
    if (bonusActionSpellCast && !isCantrip && !isBonusActionSpell) {
      return false;
    }
    
    // Check if the appropriate action type is available
    if (isBonusActionSpell) return canBonusAction;
    return canAct;
  };
  
  // Get reason why spell can't be cast
  const getDisabledReason = (spell: any): string | null => {
    const castingTime = spell.castingTime?.toLowerCase() || '';
    const isCantrip = (spell.level || 0) === 0;
    const isBonusActionSpell = castingTime.includes('bonus');
    
    if (bonusActionSpellCast && !isCantrip && !isBonusActionSpell) {
      return 'PHB Rule: After casting a bonus action spell, you can only cast cantrips';
    }
    if (isBonusActionSpell && !canBonusAction) return 'Bonus action used';
    if (!isBonusActionSpell && !canAct) return 'Action used';
    return null;
  };
  
  return (
    <div className="fixed bottom-28 left-1/2 -translate-x-1/2 z-50 w-[600px] max-h-[400px]">
      <Card className="bg-gray-900/95 border-purple-600/50">
        <CardHeader className="py-2 px-4 flex flex-row items-center justify-between">
          <CardTitle className="text-purple-300 text-sm flex items-center gap-2">
            <Wand2 className="w-4 h-4" /> Spellbook
          </CardTitle>
          <button onClick={onClose} className="text-gray-400 hover:text-white text-xl">×</button>
        </CardHeader>
        
        {/* Spell Slots Display */}
        <div className="px-4 pb-2 flex flex-wrap gap-3 border-b border-gray-700">
          {Object.entries(spellSlots).map(([level, slots]) => (
            <div key={level} className="flex items-center gap-1 text-xs">
              <span className="text-gray-400">Lvl {level}:</span>
              <div className="flex gap-0.5">
                {Array.from({ length: slots.max }).map((_, i) => (
                  <div 
                    key={i} 
                    className={`w-3 h-3 rounded-full ${i < slots.current ? 'bg-purple-500' : 'bg-gray-700'}`}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
        
        {/* Level Tabs */}
        <div className="px-4 py-2 flex gap-1 border-b border-gray-700 overflow-x-auto">
          {levels.map(level => (
            <button
              key={level}
              onClick={() => setActiveLevel(level)}
              className={`px-3 py-1 rounded text-xs whitespace-nowrap transition-colors ${
                activeLevel === level 
                  ? 'bg-purple-600 text-white' 
                  : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
              }`}
            >
              {level === 0 ? 'Cantrips' : `Level ${level}`}
              {level > 0 && spellSlots[level] && (
                <span className="ml-1 text-purple-300">({spellSlots[level].current}/{spellSlots[level].max})</span>
              )}
            </button>
          ))}
        </div>
        
        {/* PHB Bonus Action Rule Warning */}
        {bonusActionSpellCast && (
          <div className="mx-4 mb-2 px-3 py-1.5 bg-yellow-900/50 border border-yellow-600/50 rounded text-xs text-yellow-300">
            PHB Rule: You cast a bonus action spell - only cantrips can be cast with your action this turn
          </div>
        )}
        
        <CardContent className="py-3 px-4 max-h-[250px] overflow-y-auto">
          <div className="grid grid-cols-2 gap-2">
            {(spellsByLevel[activeLevel] || []).map((spell: any, idx: number) => {
              const disabledReason = getDisabledReason(spell);
              const noSlotsLeft = activeLevel > 0 && (!spellSlots[activeLevel] || spellSlots[activeLevel].current <= 0);
              const isDisabled = isPending || !canCastSpell(spell) || noSlotsLeft;
              
              return (
                <HoverCard key={idx} openDelay={200} closeDelay={100}>
                  <HoverCardTrigger asChild>
                    <button
                      onClick={() => onCast(spell)}
                      disabled={isDisabled}
                      title={[disabledReason, noSlotsLeft ? 'No spell slots remaining' : null].filter(Boolean).join(' | ') || undefined}
                      data-testid={`combat-spell-button-${spell.id || spell.name?.toLowerCase().replace(/\s+/g, '-') || idx}`}
                      className={`p-2 rounded border text-left transition-colors hover:brightness-125 disabled:opacity-50 disabled:cursor-not-allowed ${getSpellTypeColor(spell)}`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-white text-sm font-medium truncate">{spell.name}</span>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded ${
                          getActionType(spell) === 'Bonus' ? 'bg-blue-600/70' : 
                          getActionType(spell) === 'Reaction' ? 'bg-purple-600/70' : 'bg-green-600/70'
                        }`}>
                          {getActionType(spell)}
                        </span>
                      </div>
                      {spell.damage && (
                        <div className="text-xs text-red-300 mt-0.5">{spell.damage} {spell.damageType || ''}</div>
                      )}
                      <div className="text-[10px] text-gray-400 mt-0.5 line-clamp-2">{spell.description?.substring(0, 80)}...</div>
                      {spell.concentration && (
                        <div className="text-[10px] text-yellow-400 mt-0.5">Concentration</div>
                      )}
                      {(disabledReason || noSlotsLeft) && (
                        <div className="text-[10px] text-red-400 mt-0.5">{disabledReason || 'No slots'}</div>
                      )}
                    </button>
                  </HoverCardTrigger>
                  <HoverCardContent side="top" align="center" className="w-80 bg-gray-900 border-purple-600/50 text-white z-[60]">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h4 className="font-bold text-purple-300">{spell.name}</h4>
                        <Badge variant="outline" className="text-purple-400 border-purple-500/50">
                          {spell.level === 0 ? 'Cantrip' : `Level ${spell.level}`}
                        </Badge>
                      </div>
                      {spell.school && (
                        <p className="text-xs text-gray-400 italic">{spell.school}</p>
                      )}
                      <div className="text-xs space-y-1 text-gray-300">
                        {spell.castingTime && <p><span className="text-gray-500">Casting Time:</span> {spell.castingTime}</p>}
                        {spell.range && <p><span className="text-gray-500">Range:</span> {spell.range}</p>}
                        {spell.duration && <p><span className="text-gray-500">Duration:</span> {spell.duration}</p>}
                        {spell.components && <p><span className="text-gray-500">Components:</span> {spell.components}</p>}
                        {spell.damage && <p><span className="text-gray-500">Damage:</span> {spell.damage} {spell.damageType || ''}</p>}
                      </div>
                      <p className="text-sm text-gray-200 border-t border-gray-700 pt-2 max-h-32 overflow-y-auto">
                        {spell.description || 'No description available.'}
                      </p>
                      {spell.concentration && (
                        <p className="text-xs text-yellow-400 flex items-center gap-1">
                          <span>🎯</span> Requires Concentration
                        </p>
                      )}
                      {(disabledReason || noSlotsLeft) && (
                        <p className="text-xs text-red-400 flex items-center gap-1">
                          <span>⚠️</span> {disabledReason || 'No spell slots remaining'}
                        </p>
                      )}
                    </div>
                  </HoverCardContent>
                </HoverCard>
              );
            })}
          </div>
          
          {(spellsByLevel[activeLevel] || []).length === 0 && (
            <div className="text-center text-gray-500 py-8">
              No {activeLevel === 0 ? 'cantrips' : `level ${activeLevel} spells`} prepared
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// Comprehensive Ability Panel - displays class features, racial abilities, and reactions
function ComprehensiveAbilityPanel({
  classFeatures,
  subclassFeatures,
  racialAbilities,
  reactions,
  canAct,
  canBonusAction,
  canReaction,
  onUse,
  onClose,
  isPending,
  activeTab,
  setActiveTab,
  character
}: {
  classFeatures: CombatAction[];
  subclassFeatures: CombatAction[];
  racialAbilities: CombatAction[];
  reactions: CombatAction[];
  canAct: boolean;
  canBonusAction: boolean;
  canReaction: boolean;
  onUse: (ability: CombatAction) => void;
  onClose: () => void;
  isPending: boolean;
  activeTab: 'class' | 'subclass' | 'racial' | 'standard';
  setActiveTab: (tab: 'class' | 'subclass' | 'racial' | 'standard') => void;
  character: Character;
}) {
  const canUseAbility = (ability: CombatAction): boolean => {
    switch (ability.actionType) {
      case 'action': return canAct;
      case 'bonus_action': return canBonusAction;
      case 'reaction': return canReaction;
      case 'free': return true;
      default: return true;
    }
  };
  
  const getActionTypeColor = (type: string) => {
    switch (type) {
      case 'action': return 'bg-green-600/70';
      case 'bonus_action': return 'bg-blue-600/70';
      case 'reaction': return 'bg-purple-600/70';
      case 'free': return 'bg-amber-600/70';
      default: return 'bg-gray-600/70';
    }
  };
  
  const getActionTypeLabel = (type: string) => {
    switch (type) {
      case 'action': return 'Action';
      case 'bonus_action': return 'Bonus';
      case 'reaction': return 'Reaction';
      case 'free': return 'Free';
      default: return type;
    }
  };
  
  const renderAbilityList = (abilities: CombatAction[]) => (
    <div className="space-y-2">
      {abilities.map((ability, idx) => (
        <button
          key={idx}
          onClick={() => onUse(ability)}
          disabled={isPending || !canUseAbility(ability)}
          className={`w-full p-2 rounded border text-left transition-colors hover:brightness-125 disabled:opacity-50 disabled:cursor-not-allowed
            ${ability.actionType === 'reaction' ? 'bg-purple-900/30 border-purple-500/50' :
              ability.actionType === 'bonus_action' ? 'bg-blue-900/30 border-blue-500/50' :
              ability.actionType === 'free' ? 'bg-amber-900/30 border-amber-500/50' :
              'bg-cyan-900/30 border-cyan-500/50'}`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-lg">{ability.icon}</span>
              <span className="text-white text-sm font-medium">{ability.name}</span>
            </div>
            <span className={`text-[10px] px-1.5 py-0.5 rounded ${getActionTypeColor(ability.actionType)}`}>
              {getActionTypeLabel(ability.actionType)}
            </span>
          </div>
          <div className="text-xs text-gray-400 mt-1 ml-7">{ability.description}</div>
          {ability.usesMax && (
            <div className="text-xs text-amber-400/70 mt-0.5 ml-7">
              Uses: {ability.usesRemaining ?? ability.usesMax}/{ability.usesMax} 
              {ability.rechargeOn && ` (${ability.rechargeOn} rest)`}
            </div>
          )}
          {ability.resourceCost && (
            <div className="text-xs text-cyan-400/70 mt-0.5 ml-7">
              Cost: {ability.resourceCost.amount} {ability.resourceCost.type}
            </div>
          )}
        </button>
      ))}
      {abilities.length === 0 && (
        <div className="text-center text-gray-500 py-4 text-sm">
          No abilities in this category
        </div>
      )}
    </div>
  );
  
  return (
    <div className="fixed bottom-28 left-1/2 -translate-x-1/2 z-50 w-[500px] max-h-[400px]">
      <Card className="bg-gray-900/95 border-cyan-600/50">
        <CardHeader className="py-2 px-4 flex flex-row items-center justify-between">
          <CardTitle className="text-cyan-300 text-sm flex items-center gap-2">
            <Star className="w-4 h-4" /> Abilities - {character.class} Lvl {character.level}
          </CardTitle>
          <button onClick={onClose} className="text-gray-400 hover:text-white text-xl">×</button>
        </CardHeader>
        
        {/* Tabs */}
        <div className="px-4 py-2 flex gap-2 border-b border-gray-700 overflow-x-auto">
          <button
            onClick={() => setActiveTab('class')}
            className={`px-3 py-1.5 rounded text-xs flex items-center gap-1 whitespace-nowrap ${
              activeTab === 'class' ? 'bg-cyan-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
            }`}
          >
            <Zap className="w-3 h-3" /> Class ({classFeatures.length})
          </button>
          {subclassFeatures.length > 0 && (
            <button
              onClick={() => setActiveTab('subclass')}
              className={`px-3 py-1.5 rounded text-xs flex items-center gap-1 whitespace-nowrap ${
                activeTab === 'subclass' ? 'bg-emerald-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
              }`}
            >
              <Star className="w-3 h-3" /> {character.subclass || 'Subclass'} ({subclassFeatures.length})
            </button>
          )}
          <button
            onClick={() => setActiveTab('racial')}
            className={`px-3 py-1.5 rounded text-xs flex items-center gap-1 whitespace-nowrap ${
              activeTab === 'racial' ? 'bg-cyan-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
            }`}
          >
            <Users className="w-3 h-3" /> Racial ({racialAbilities.length})
          </button>
          {reactions.length > 0 && (
            <button
              onClick={() => setActiveTab('standard')}
              className={`px-3 py-1.5 rounded text-xs flex items-center gap-1 whitespace-nowrap ${
                activeTab === 'standard' ? 'bg-purple-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
              }`}
            >
              <Shield className="w-3 h-3" /> Reactions ({reactions.length})
            </button>
          )}
        </div>
        
        <CardContent className="py-3 px-4 max-h-[280px] overflow-y-auto">
          {activeTab === 'class' && renderAbilityList(classFeatures)}
          {activeTab === 'subclass' && renderAbilityList(subclassFeatures)}
          {activeTab === 'racial' && renderAbilityList(racialAbilities)}
          {activeTab === 'standard' && renderAbilityList(reactions)}
        </CardContent>
      </Card>
    </div>
  );
}

// Standard Actions Panel - displays all PHB standard actions
function StandardActionsPanel({
  actions,
  canAct,
  onUse,
  onClose,
  isPending
}: {
  actions: CombatAction[];
  canAct: boolean;
  onUse: (action: CombatAction) => void;
  onClose: () => void;
  isPending: boolean;
}) {
  return (
    <div className="fixed bottom-28 left-1/2 -translate-x-1/2 z-50 w-[500px] max-h-[350px]">
      <Card className="bg-gray-900/95 border-indigo-600/50">
        <CardHeader className="py-2 px-4 flex flex-row items-center justify-between">
          <CardTitle className="text-indigo-300 text-sm flex items-center gap-2">
            <BookOpen className="w-4 h-4" /> Standard Combat Actions (PHB)
          </CardTitle>
          <button onClick={onClose} className="text-gray-400 hover:text-white text-xl">×</button>
        </CardHeader>
        <CardContent className="py-3 px-4 max-h-[280px] overflow-y-auto">
          <div className="grid grid-cols-2 gap-2">
            {actions.map((action, idx) => (
              <button
                key={idx}
                onClick={() => onUse(action)}
                disabled={isPending || !canAct}
                className="p-2 rounded border bg-indigo-900/30 border-indigo-500/50 text-left transition-colors hover:brightness-125 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <div className="flex items-center gap-2">
                  <span className="text-lg">{action.icon}</span>
                  <span className="text-white text-sm font-medium">{action.name}</span>
                </div>
                <div className="text-xs text-gray-400 mt-1 ml-7">{action.description}</div>
              </button>
            ))}
          </div>
          
          <div className="mt-3 p-2 rounded bg-gray-800/50 border border-gray-700">
            <div className="text-xs text-gray-400">
              <span className="text-indigo-400 font-medium">Tip:</span> All actions above use your Action for the turn.
              Quick actions (Dash, Dodge, Disengage) are also available in the main action bar.
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

interface VictoryLoot {
  coins: { gold: number; silver: number; copper: number };
  items: { name: string; rarity: string; type: string }[];
}

function VictoryOverlay({ 
  xp, 
  loot,
  onLootAll,
  onContinue 
}: { 
  xp: number;
  loot?: VictoryLoot;
  onLootAll: () => void;
  onContinue: () => void;
}) {
  const [looted, setLooted] = useState(false);
  
  const handleLoot = () => {
    onLootAll();
    setLooted(true);
  };
  
  const formatCoins = () => {
    if (!loot || !loot.coins) return "No treasure";
    const parts = [];
    if (loot.coins.gold > 0) parts.push(`${loot.coins.gold} gp`);
    if (loot.coins.silver > 0) parts.push(`${loot.coins.silver} sp`);
    if (loot.coins.copper > 0) parts.push(`${loot.coins.copper} cp`);
    return parts.length > 0 ? parts.join(', ') : "No coins";
  };
  
  const getRarityColor = (rarity: string) => {
    switch (rarity.toLowerCase()) {
      case 'common': return 'text-gray-300';
      case 'uncommon': return 'text-green-400';
      case 'rare': return 'text-blue-400';
      case 'very rare': return 'text-purple-400';
      case 'legendary': return 'text-amber-400';
      default: return 'text-gray-300';
    }
  };
  
  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center animate-in fade-in duration-500">
      <Card className="bg-gray-900 border-amber-500 p-6 text-center max-w-lg w-full mx-4">
        <Trophy className="w-16 h-16 mx-auto mb-3 text-amber-400 animate-bounce" />
        <h2 className="text-2xl font-display text-amber-100 mb-2">Victory!</h2>
        <p className="text-amber-300/70 mb-4 text-sm">You have defeated your enemies!</p>
        
        <div className="bg-amber-900/30 rounded-lg p-3 mb-4">
          <div className="text-xl font-bold text-amber-400">+{xp} XP</div>
          <div className="text-xs text-amber-300/60">Experience Gained</div>
        </div>
        
        {loot && (
          <div className="bg-gray-800/50 rounded-lg p-4 mb-4 text-left">
            <h3 className="text-amber-300 font-semibold text-sm mb-3 flex items-center gap-2">
              <Sparkles className="w-4 h-4" /> Treasure Found
            </h3>
            
            <div className="mb-3">
              <div className="text-xs text-gray-400 mb-1">Coins</div>
              <div className="text-amber-200 text-sm">{formatCoins()}</div>
            </div>
            
            {loot.items && loot.items.length > 0 && (
              <div>
                <div className="text-xs text-gray-400 mb-1">Items</div>
                <div className="space-y-1">
                  {loot.items.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between text-sm">
                      <span className={getRarityColor(item.rarity)}>{item.name}</span>
                      <span className="text-xs text-gray-500">{item.type}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            
            {!looted && (
              <Button 
                onClick={handleLoot}
                className="w-full mt-3 bg-amber-700 hover:bg-amber-600 text-white text-sm"
                data-testid="victory-loot-button"
              >
                <Sparkles className="w-4 h-4 mr-2" /> Collect All Loot
              </Button>
            )}
            
            {looted && (
              <div className="w-full mt-3 py-2 text-center text-green-400 text-sm">
                Loot collected!
              </div>
            )}
          </div>
        )}
        
        <div className="flex gap-3">
          <Button 
            onClick={onContinue}
            className="flex-1 bg-amber-600 hover:bg-amber-700 text-white"
            data-testid="victory-continue-button"
          >
            Continue Adventure
          </Button>
        </div>
      </Card>
    </div>
  );
}

function DefeatOverlay({ 
  onRetry 
}: { 
  onRetry: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center animate-in fade-in duration-500">
      <Card className="bg-gray-900 border-red-600 p-8 text-center max-w-md">
        <XCircle className="w-20 h-20 mx-auto mb-4 text-red-500" />
        <h2 className="text-3xl font-display text-red-400 mb-2">Defeated...</h2>
        <p className="text-gray-400 mb-6">You have fallen in battle. Your adventure ends here.</p>
        <Link href="/characters">
          <Button 
            variant="outline"
            className="border-red-600 text-red-400 hover:bg-red-900/30"
            data-testid="defeat-return-button"
          >
            Return to Characters
          </Button>
        </Link>
      </Card>
    </div>
  );
}

function CombatView({
  sessionId,
  encounter,
  combatMap,
  character,
  currentHp,
  maxHp,
  onCombatEnd,
  onCombatEnded,
  toast
}: {
  sessionId: string;
  encounter: any;
  combatMap: SoloMap;
  character: Character;
  currentHp: number;
  maxHp: number;
  onCombatEnd: () => void;
  onCombatEnded?: () => void;
  toast: any;
}) {
  const [selectedHex, setSelectedHex] = useState<{ q: number; r: number } | null>(null);
  const [selectedMonster, setSelectedMonster] = useState<MonsterInstance | null>(null);
  const [combatMessages, setCombatMessages] = useState<string[]>([encounter.message || 'Combat begins!']);
  const [victory, setVictory] = useState<{ xp: number; loot?: VictoryLoot } | null>(null);
  const [defeat, setDefeat] = useState(false);
  const [localHp, setLocalHp] = useState(currentHp);
  const [attackMode, setAttackMode] = useState<'melee' | 'ranged' | null>(null);
  const [currentRolls, setCurrentRolls] = useState<DiceRoll[] | null>(null);
  const [weaponInfo, setWeaponInfo] = useState<{ name: string; damageDice: string; damageType: string } | null>(null);
  const [spellTargeting, setSpellTargeting] = useState<SpellTargetingState | null>(null);
  
  const monsters = (encounter.monsters || []) as MonsterInstance[];
  const initiativeOrder = (encounter.initiativeOrder || []) as InitiativeEntry[];
  const combatState = encounter.combatState as CombatState;
  const playerPosition = encounter.playerPosition as { q: number; r: number };
  const playerTurnState = combatState?.turnStates?.['player'] || null;
  const playerConditions = combatState?.playerConditions || [];
  const playerConcentration = combatState?.playerConcentration || null;
  const round = encounter.round || 1;

  const playerSpeed = 30;

  const moveMutation = useMutation({
    mutationFn: ({ q, r }: { q: number; r: number }) => combatMove(sessionId, q, r),
    onSuccess: (result) => {
      setCombatMessages(prev => [...prev, result.message]);
      queryClient.invalidateQueries({ queryKey: ['solo-session', sessionId] });
      queryClient.invalidateQueries({ queryKey: ['combat', sessionId] });
      setSelectedHex(null);
    },
    onError: (error: Error) => {
      toast({
        title: "Cannot Move",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const attackMutation = useMutation({
    mutationFn: ({ targetId, isRanged }: { targetId: string; isRanged: boolean }) => 
      combatAttack(sessionId, targetId, isRanged),
    onSuccess: (result) => {
      if (result.rolls) {
        setCurrentRolls(result.rolls);
      }
      if (result.weaponInfo) {
        setWeaponInfo(result.weaponInfo);
      }
      setCombatMessages(prev => [...prev, result.message]);
      setSelectedMonster(null);
      
      if (result.victory) {
        setVictory({ 
          xp: result.victory.rewards?.totalXP || result.victory.experienceReward || 0,
          loot: result.victory.rewards || result.victory.loot 
        });
        onCombatEnded?.();
      } else {
        queryClient.invalidateQueries({ queryKey: ['solo-session', sessionId] });
        queryClient.invalidateQueries({ queryKey: ['combat', sessionId] });
      }
    },
    onError: (error: Error) => {
      toast({
        title: "Attack Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const endTurnMutation = useMutation({
    mutationFn: () => endCombatTurn(sessionId),
    onSuccess: (result) => {
      try {
        // Show NPC party member actions first
        if (result.npcActions && Array.isArray(result.npcActions)) {
          result.npcActions.forEach((action: any) => {
            if (action?.message) {
              setCombatMessages(prev => [...prev, `[Ally] ${action.message}`]);
            }
          });
        }
        // Then show monster actions
        if (result.monsterActions && Array.isArray(result.monsterActions)) {
          result.monsterActions.forEach((action: any) => {
            if (action?.message) {
              setCombatMessages(prev => [...prev, action.message]);
            }
          });
        }
        if (result.message) {
          setCombatMessages(prev => [...prev, result.message]);
        }
        if (result.currentHp !== undefined) {
          setLocalHp(result.currentHp);
        }
        
        // Update combat state with new NPC party member data (including HP changes from damage)
        if (result.npcPartyMembers) {
          setCombatState((prev: any) => {
            if (!prev) return prev; // Guard against null combat state
            return {
              ...prev,
              npcPartyMembers: result.npcPartyMembers,
              npcPositions: result.npcPositions || prev?.npcPositions || {}
            };
          });
        }
        
        queryClient.invalidateQueries({ queryKey: ['solo-session', sessionId] });
        queryClient.invalidateQueries({ queryKey: ['combat', sessionId] });
        
        if (result.victory) {
          setVictory({ 
            xp: result.victory.rewards?.totalXP || 0,
            loot: result.victory.rewards
          });
          onCombatEnded?.();
        } else if (result.defeat) {
          setDefeat(true);
          onCombatEnded?.();
          onCombatEnd();
        }
      } catch (err) {
        console.error("Error in endTurnMutation onSuccess:", err);
      }
    },
    onError: (error: Error) => {
      console.error("endTurnMutation error:", error);
      toast({
        title: "Error",
        description: error?.message || "Failed to end turn",
        variant: "destructive",
      });
    },
  });

  const fleeMutation = useMutation({
    mutationFn: () => fleeCombat(sessionId),
    onSuccess: (result) => {
      setCombatMessages(prev => [...prev, result.message]);
      if (result.success) {
        toast({
          title: "Escaped!",
          description: result.message,
        });
        onCombatEnded?.();
        onCombatEnd();
      } else {
        queryClient.invalidateQueries({ queryKey: ['solo-session', sessionId] });
        queryClient.invalidateQueries({ queryKey: ['combat', sessionId] });
      }
    },
    onError: () => {
      toast({
        title: "Flee Failed",
        description: "Could not escape",
        variant: "destructive",
      });
    },
  });

  const deathSaveMutation = useMutation({
    mutationFn: () => rollDeathSave(sessionId),
    onSuccess: (result) => {
      setCombatMessages(prev => [...prev, result.message]);
      if (result.rolls) {
        setCurrentRolls(result.rolls);
      }
      queryClient.invalidateQueries({ queryKey: ['solo-session', sessionId] });
      queryClient.invalidateQueries({ queryKey: ['combat', sessionId] });
      
      if (result.stabilized) {
        toast({
          title: "Stabilized!",
          description: "You are stable but still unconscious.",
        });
      } else if (result.revived) {
        toast({
          title: "Back on Your Feet!",
          description: `Critical success! You regain 1 HP.`,
        });
      } else if (result.dead) {
        setDefeat(true);
        onCombatEnded?.();
        onCombatEnd();
      }
    },
    onError: (error: Error) => {
      toast({
        title: "Death Save Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const spellMutation = useMutation({
    mutationFn: (spellData: { name: string; targetId?: string }) => 
      useAbility(sessionId, { 
        abilityId: spellData.name, 
        abilityType: 'spell', 
        targetId: spellData.targetId || selectedMonster?.id 
      }),
    onSuccess: (result) => {
      setCombatMessages(prev => [...prev, result.result || `Spell cast!`]);
      setSpellTargeting(null); // Clear spell targeting mode
      queryClient.invalidateQueries({ queryKey: ['solo-session', sessionId] });
      queryClient.invalidateQueries({ queryKey: ['combat', sessionId] });
      toast({
        title: "Spell Cast",
        description: result.result || "The spell takes effect.",
      });
    },
    onError: (error: Error) => {
      setSpellTargeting(null); // Clear spell targeting on error too
      toast({
        title: "Spell Failed",
        description: error.message || "Could not cast that spell.",
        variant: "destructive",
      });
    },
  });

  const abilityMutation = useMutation({
    mutationFn: (abilityData: { name: string; type: string }) => 
      useAbility(sessionId, { 
        abilityId: abilityData.name, 
        abilityType: abilityData.type, 
        targetId: selectedMonster?.id 
      }),
    onSuccess: (result) => {
      setCombatMessages(prev => [...prev, result.result || `Ability used!`]);
      queryClient.invalidateQueries({ queryKey: ['solo-session', sessionId] });
      queryClient.invalidateQueries({ queryKey: ['combat', sessionId] });
      toast({
        title: "Ability Used",
        description: result.result || "The ability takes effect.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Ability Failed",
        description: error.message || "Could not use that ability.",
        variant: "destructive",
      });
    },
  });

  const standardActionMutation = useMutation({
    mutationFn: (actionName: string) => 
      useAbility(sessionId, { abilityId: actionName, abilityType: 'standard_action' }),
    onSuccess: (result) => {
      let message = '';
      const action = result.abilityId?.toLowerCase() || '';
      if (action === 'dash') message = 'You take the Dash action, doubling your movement this turn.';
      else if (action === 'dodge') message = 'You take the Dodge action. Attacks have disadvantage against you.';
      else if (action === 'disengage') message = 'You take the Disengage action. No opportunity attacks.';
      else if (action === 'help') message = 'You take the Help action. An ally gains advantage.';
      else if (action === 'hide') message = 'You take the Hide action. Make a Stealth check.';
      else message = result.result || 'Action taken.';
      
      setCombatMessages(prev => [...prev, message]);
      queryClient.invalidateQueries({ queryKey: ['solo-session', sessionId] });
      queryClient.invalidateQueries({ queryKey: ['combat', sessionId] });
    },
    onError: (error: Error) => {
      toast({
        title: "Action Failed",
        description: error.message || "Could not perform that action.",
        variant: "destructive",
      });
    },
  });

  const handleHexClick = (q: number, r: number) => {
    // If in spell targeting mode, cast the spell at this hex (for AoE spells)
    if (spellTargeting) {
      // Check if click is in range
      const distToPlayer = Math.max(
        Math.abs(q - playerPosition.q),
        Math.abs(r - playerPosition.r),
        Math.abs((q + r) - (playerPosition.q + playerPosition.r))
      );
      const distInFeet = distToPlayer * 5;
      
      if (distInFeet <= spellTargeting.range || spellTargeting.range === 0) {
        // Convert spell name back to slug format
        const spellSlug = spellTargeting.spellName.toLowerCase().replace(/\s+/g, '-');
        spellMutation.mutate({ name: spellSlug, targetId: undefined });
        setSpellTargeting(null);
      } else {
        toast({
          title: "Out of Range",
          description: `${spellTargeting.spellName} has a range of ${spellTargeting.range} feet.`,
          variant: "destructive"
        });
      }
      return;
    }
    
    if (selectedHex && selectedHex.q === q && selectedHex.r === r) {
      moveMutation.mutate({ q, r });
      setSelectedHex(null);
    } else {
      setSelectedHex({ q, r });
      setSelectedMonster(null);
    }
  };

  const handleMonsterClick = (monster: MonsterInstance) => {
    // If in spell targeting mode, cast the spell at this monster
    if (spellTargeting) {
      // Check if monster is in range
      const distToPlayer = Math.max(
        Math.abs(monster.position.q - playerPosition.q),
        Math.abs(monster.position.r - playerPosition.r),
        Math.abs((monster.position.q + monster.position.r) - (playerPosition.q + playerPosition.r))
      );
      const distInFeet = distToPlayer * 5;
      
      if (distInFeet <= spellTargeting.range) {
        // Convert spell name back to slug format
        const spellSlug = spellTargeting.spellName.toLowerCase().replace(/\s+/g, '-');
        spellMutation.mutate({ name: spellSlug, targetId: monster.id });
        setSpellTargeting(null);
      } else {
        toast({
          title: "Out of Range",
          description: `${spellTargeting.spellName} has a range of ${spellTargeting.range} feet.`,
          variant: "destructive"
        });
      }
      return;
    }
    
    setSelectedMonster(monster);
    setSelectedHex(null);
  };

  const handleAttack = (isRanged: boolean) => {
    if (!selectedMonster) return;
    attackMutation.mutate({ targetId: selectedMonster.id, isRanged });
  };

  const handleCastSpell = (spellName: string) => {
    // Get spell effect to determine if we need targeting
    const spellEffect = getSpellEffect(spellName);
    
    if (spellEffect) {
      // Parse range from spell effect
      let rangeFeet = 60; // Default
      if (spellEffect.range) {
        const rangeStr = spellEffect.range.toLowerCase();
        if (rangeStr === 'self' || rangeStr.includes('self')) {
          rangeFeet = 0;
        } else if (rangeStr === 'touch') {
          rangeFeet = 5;
        } else {
          const match = rangeStr.match(/(\d+)/);
          if (match) rangeFeet = parseInt(match[1]);
        }
      }
      
      // Check if spell is self-only (no targeting needed)
      const isSelfOnly = spellEffect.selfOnly || spellEffect.targetType === 'self' || rangeFeet === 0;
      
      // Check if spell has AoE (needs targeting for placement)
      const hasAoE = spellEffect.areaOfEffect && rangeFeet > 0;
      
      // Check if spell needs a target
      const needsTarget = spellEffect.targetType === 'creature' || hasAoE;
      
      if (isSelfOnly && !hasAoE) {
        // Self spells cast immediately
        spellMutation.mutate({ name: spellName, targetId: selectedMonster?.id });
      } else if (needsTarget) {
        // Always enter spell targeting mode for targeted spells to show range visualization
        // This lets the user see the range ring and confirm the target
        const spellDisplayName = spellName.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
        setSpellTargeting({
          spellName: spellDisplayName,
          range: rangeFeet,
          areaOfEffect: spellEffect.areaOfEffect as SpellTargetingState['areaOfEffect'],
          targetType: spellEffect.targetType || 'creature',
          isSelfOnly: isSelfOnly
        });
        toast({
          title: "Select Target",
          description: `Click on a target or hex to cast ${spellDisplayName}. Range: ${rangeFeet} ft.`
        });
      } else {
        // Non-targeted spells cast immediately
        spellMutation.mutate({ name: spellName, targetId: selectedMonster?.id });
        setSpellTargeting(null);
      }
    } else {
      // Unknown spell, try to cast with default behavior
      spellMutation.mutate({ name: spellName, targetId: selectedMonster?.id });
    }
  };

  const handleUseAbility = (ability: CombatAction | string) => {
    if (typeof ability === 'string') {
      abilityMutation.mutate({ name: ability, type: 'class_feature' });
    } else {
      abilityMutation.mutate({ name: ability.id, type: ability.category || 'class_feature' });
    }
  };

  const handleDash = () => {
    standardActionMutation.mutate('Dash');
  };

  const handleDodge = () => {
    standardActionMutation.mutate('Dodge');
  };

  const handleDisengage = () => {
    standardActionMutation.mutate('Disengage');
  };

  const isPending = moveMutation.isPending || attackMutation.isPending || endTurnMutation.isPending || fleeMutation.isPending || deathSaveMutation.isPending || spellMutation.isPending || abilityMutation.isPending || standardActionMutation.isPending;

  if (victory) {
    return (
      <VictoryOverlay 
        xp={victory.xp} 
        loot={victory.loot}
        onLootAll={() => {
          toast({ title: "Loot Collected", description: "All treasure has been added to your inventory!" });
        }}
        onContinue={onCombatEnd} 
      />
    );
  }

  if (defeat) {
    return <DefeatOverlay onRetry={() => {}} />;
  }

  return (
    <div className="min-h-screen bg-gray-950 relative overflow-hidden">
      <CombatRollOverlay 
        rolls={currentRolls} 
        weaponInfo={weaponInfo}
        onComplete={() => {
          setCurrentRolls(null);
          setWeaponInfo(null);
        }} 
      />

      <div className="absolute top-4 left-4 z-30">
        <Badge variant="destructive" className="text-lg px-4 py-2">
          <Swords className="w-5 h-5 mr-2" /> COMBAT
        </Badge>
      </div>

      <div className="absolute top-4 right-4 z-30">
        <div className="bg-gradient-to-br from-red-900 to-red-950 border-2 border-red-600 rounded-lg px-4 py-3 shadow-lg shadow-red-900/50">
          <div className="text-center">
            <div className="text-red-400 text-xs font-medium uppercase tracking-wider mb-1">Round</div>
            <div className="text-4xl font-bold text-red-200 tabular-nums" data-testid="round-counter">
              {round}
            </div>
            <div className="text-red-400/60 text-[10px] mt-1">~{round * 6} seconds</div>
          </div>
        </div>
      </div>

      <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30">
        <InitiativeTracker
          initiativeOrder={initiativeOrder}
          currentTurnId={combatState?.currentTurnId || 'player'}
          monsters={monsters}
          playerName={character.name}
        />
      </div>

      <div className="flex h-screen pt-20 pb-24 px-4 gap-4">
        <div className="w-64 flex flex-col gap-4">
          <TurnStatusPanel
            turnState={playerTurnState}
            playerSpeed={playerSpeed}
            currentHp={localHp}
            maxHp={maxHp}
            round={round}
          />
          <ActiveEffectsPanel 
            effects={playerConditions}
            concentrationSpell={playerConcentration ? { 
              spellName: playerConcentration.spellName, 
              duration: playerConcentration.duration 
            } : null}
          />
          <MonsterInfoPanel monster={selectedMonster} />
        </div>

        <div className="flex-1 h-full">
          <CombatHexGrid
            map={combatMap}
            playerPosition={playerPosition}
            monsters={monsters}
            npcPartyMembers={(combatState as any)?.npcPartyMembers || []}
            npcPositions={(combatState as any)?.npcPositions || {}}
            onHexClick={handleHexClick}
            onMonsterClick={handleMonsterClick}
            selectedHex={selectedHex}
            selectedMonster={selectedMonster}
            movementRange={playerTurnState?.movementRemaining || 0}
            playerPortrait={character.portrait || undefined}
            attackRange={attackMode === 'melee' ? 5 : (selectedMonster ? 5 : undefined)}
            rangedAttackRange={attackMode === 'ranged' ? 120 : undefined}
            spellTargeting={spellTargeting}
            onCancelSpellTargeting={() => setSpellTargeting(null)}
            onConfirmSpellTarget={(monster) => {
              if (spellTargeting) {
                const spellSlug = spellTargeting.spellName.toLowerCase().replace(/\s+/g, '-');
                spellMutation.mutate({ name: spellSlug, targetId: monster.id });
                setSpellTargeting(null);
              }
            }}
          />
        </div>

        <div className="w-64 space-y-4">
          <Card className="bg-gray-900/95 border-red-900/50">
            <CardHeader className="py-2 px-4">
              <CardTitle className="text-red-400 text-sm flex items-center gap-2">
                <Swords className="w-4 h-4" /> Battle Log
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <ScrollArea className="h-64 px-4">
                {combatMessages.map((msg, idx) => (
                  <div key={idx} className="text-xs py-1 border-b border-gray-800 last:border-0 text-gray-300">
                    {msg}
                  </div>
                ))}
              </ScrollArea>
            </CardContent>
          </Card>
          
          <Card className="bg-gray-900/95 border-gray-700">
            <CardContent className="py-3 px-4 text-xs text-gray-400 space-y-1">
              <p><kbd className="bg-gray-800 px-1.5 py-0.5 rounded">Click</kbd> hex to select move</p>
              <p><kbd className="bg-gray-800 px-1.5 py-0.5 rounded">Click</kbd> enemy to target</p>
              <p>Green area = movement range</p>
            </CardContent>
          </Card>
        </div>
      </div>

      <CombatActionBar
        selectedMonster={selectedMonster}
        turnState={playerTurnState}
        character={character}
        onAttack={handleAttack}
        onCastSpell={handleCastSpell}
        onUseAbility={handleUseAbility}
        onDash={handleDash}
        onDodge={handleDodge}
        onDisengage={handleDisengage}
        onEndTurn={() => endTurnMutation.mutate()}
        onFlee={() => fleeMutation.mutate()}
        onRollDeathSave={() => deathSaveMutation.mutate()}
        isPending={isPending}
        onSetAttackMode={setAttackMode}
        isUnconscious={playerConditions.some((c: any) => c.id === 'unconscious')}
        deathSaves={combatState?.playerDeathSaves}
        deathSaveRolledThisTurn={playerTurnState?.deathSaveRolledThisTurn}
      />
    </div>
  );
}

export default function SoloPlay() {
  const { id } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [selectedHex, setSelectedHex] = useState<{ q: number; r: number } | null>(null);
  const [currentRoll, setCurrentRoll] = useState<DiceRoll | null>(null);
  const [showRestModal, setShowRestModal] = useState(false);
  const [showLevelUpModal, setShowLevelUpModal] = useState(false);
  const [showCombatView, setShowCombatView] = useState(false);
  const [lastEncounterId, setLastEncounterId] = useState<string | null>(null);
  const [pendingZoneTransition, setPendingZoneTransition] = useState<{
    targetZone: string;
    targetEnvironment: string;
    description: string;
  } | null>(null);
  const [missionCompletionData, setMissionCompletionData] = useState<{
    message: string;
    xpReward: number;
    rewardOptions: MissionReward[];
  } | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['solo-session', id],
    queryFn: () => getSoloSession(id!),
    enabled: !!id && isAuthenticated,
    refetchInterval: 5000,
  });

  const moveMutation = useMutation({
    mutationFn: ({ q, r }: { q: number; r: number }) => movePlayer(id!, q, r),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['solo-session', id] });
      if (result.encounterTriggered) {
        if (result.encounterTriggered.type === 'zone_exit') {
          setPendingZoneTransition({
            targetZone: result.encounterTriggered.targetZone,
            targetEnvironment: result.encounterTriggered.targetEnvironment,
            description: result.encounterTriggered.description
          });
          toast({
            title: "Zone Exit Found!",
            description: result.encounterTriggered.description,
          });
        } else if (result.encounterTriggered.type === 'objective_reached') {
          completeObjectiveMutation.mutate();
        } else if (result.encounterTriggered.type === 'treasure') {
          toast({
            title: "Treasure Found!",
            description: `You found ${result.encounterTriggered.gold} gold!`,
          });
        } else {
          toast({
            title: "Encounter!",
            description: "Combat begins!",
          });
        }
      }
      setSelectedHex(null);
    },
    onError: () => {
      toast({
        title: "Cannot Move",
        description: "That path is blocked.",
        variant: "destructive",
      });
    },
  });

  const abilityMutation = useMutation({
    mutationFn: (ability: any) => useAbility(id!, ability),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['solo-session', id] });
      if (result.rolls && result.rolls.length > 0) {
        setCurrentRoll(result.rolls[0]);
      }
      toast({
        title: result.rolls?.[0]?.criticalHit ? "Critical Hit!" : "Action Complete",
        description: result.result,
      });
    },
    onError: () => {
      toast({
        title: "Action Failed",
        description: "Could not perform that action.",
        variant: "destructive",
      });
    },
  });

  const handleHexClick = useCallback((q: number, r: number) => {
    if (!data?.currentMap) return;
    
    const layout = data.currentMap.layout as HexCell[];
    const hex = layout.find(h => h.q === q && h.r === r);
    
    if (!hex) return;
    
    if (selectedHex && selectedHex.q === q && selectedHex.r === r) {
      if (hex.walkable) {
        moveMutation.mutate({ q, r });
      }
      setSelectedHex(null);
    } else {
      setSelectedHex({ q, r });
    }
  }, [data?.currentMap, selectedHex, moveMutation]);

  const handleUseAbility = useCallback((ability: any) => {
    abilityMutation.mutate({
      abilityId: ability.id,
      abilityType: ability.type,
      targetPosition: selectedHex,
    });
  }, [selectedHex, abilityMutation]);

  const handleCastSpell = useCallback((spellName: string) => {
    abilityMutation.mutate({
      abilityId: spellName,
      abilityType: 'spell',
      targetPosition: selectedHex,
    });
  }, [selectedHex, abilityMutation]);

  const startCombatMutation = useMutation({
    mutationFn: ({ encounterId }: { encounterId: string }) => startCombat(id!, encounterId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['solo-session', id] });
      toast({
        title: "Combat Started!",
        description: "Roll for initiative!",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to start combat",
        variant: "destructive",
      });
    },
  });

  const handleCombatEnd = useCallback(async () => {
    // Call acknowledge-victory to finalize the combat on the backend
    try {
      await acknowledgeVictory(id!);
    } catch (error) {
      console.log("Victory already acknowledged or no victory pending");
    }
    setShowCombatView(false);
    setLastEncounterId(null);
    queryClient.invalidateQueries({ queryKey: ['solo-session', id] });
  }, [id]);
  
  // Track when an active encounter starts - keep showing combat view until user dismisses it
  useEffect(() => {
    if (data?.activeEncounter) {
      const encId = data.activeEncounter.id;
      const status = data.activeEncounter.status;
      
      // When a new active encounter starts, show combat view
      // Also keep combat view open for 'victory_pending' so player can see victory screen
      if ((status === 'active' || status === 'victory_pending') && encId !== lastEncounterId) {
        setShowCombatView(true);
        setLastEncounterId(encId);
      }
      
      // If status changed to victory_pending for the current encounter, keep combat view open
      if (status === 'victory_pending' && encId === lastEncounterId) {
        setShowCombatView(true);
      }
    }
  }, [data?.activeEncounter, lastEncounterId]);

  const travelMutation = useMutation({
    mutationFn: ({ locationName, environmentType }: { locationName: string; environmentType: string }) => 
      travelToLocation(id!, locationName, environmentType),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['solo-session', id] });
      toast({
        title: "Traveled to New Location",
        description: result.message,
      });
    },
    onError: () => {
      toast({
        title: "Travel Failed",
        description: "Could not travel to that location.",
        variant: "destructive",
      });
    },
  });

  const handleTravel = useCallback((locationName: string, environmentType: string) => {
    travelMutation.mutate({ locationName, environmentType });
  }, [travelMutation]);

  const completeObjectiveMutation = useMutation({
    mutationFn: () => completeObjective(id!),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['solo-session', id] });
      setMissionCompletionData({
        message: result.message,
        xpReward: result.xpReward,
        rewardOptions: result.rewardOptions
      });
      toast({
        title: "Mission Complete!",
        description: result.message,
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Could not complete objective.",
        variant: "destructive",
      });
    },
  });

  const claimRewardMutation = useMutation({
    mutationFn: ({ rewardIndex, xpReward }: { rewardIndex: number; xpReward: number }) => 
      claimReward(id!, rewardIndex, xpReward),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['solo-session', id] });
      setMissionCompletionData(null);
      toast({
        title: "Reward Claimed!",
        description: "Your reward has been added.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Could not claim reward.",
        variant: "destructive",
      });
    },
  });

  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      const key = parseInt(e.key);
      if (key >= 1 && key <= 6 && data?.character) {
        const abilities = getClassAbilities(data.character.class.toLowerCase(), data.character.level);
        if (abilities[key - 1]) {
          handleUseAbility(abilities[key - 1]);
        }
      }
    };
    window.addEventListener('keypress', handleKeyPress);
    return () => window.removeEventListener('keypress', handleKeyPress);
  }, [data?.character, handleUseAbility]);

  if (authLoading || isLoading) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-12 h-12 animate-spin text-amber-500 mx-auto mb-4" />
          <p className="text-amber-200">Generating your adventure...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <Card className="bg-gray-900 border-amber-600/50 p-8 text-center">
          <Shield className="w-16 h-16 mx-auto mb-4 text-amber-600" />
          <h2 className="text-2xl font-display text-amber-100 mb-2">Sign In Required</h2>
          <p className="text-amber-300/70 mb-6">Please sign in to play.</p>
          <Link href="/auth">
            <Button className="bg-amber-600 hover:bg-amber-700">Sign In</Button>
          </Link>
        </Card>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <Card className="bg-gray-900 border-red-600/50 p-8 text-center">
          <h2 className="text-2xl text-red-400 mb-4">Session Not Found</h2>
          <p className="text-gray-400 mb-6">This solo adventure may have ended or doesn't exist.</p>
          <Link href="/characters">
            <Button variant="outline" className="border-amber-600 text-amber-400">
              Back to Characters
            </Button>
          </Link>
        </Card>
      </div>
    );
  }

  const { session, character, currentMap, recentLogs, activeEncounter } = data;
  const playerPosition = currentMap?.playerPosition as { q: number; r: number } || { q: 1, r: 1 };

  if (activeEncounter && activeEncounter.status === 'pending') {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <Card className="bg-gray-900 border-red-600/50 p-8 text-center max-w-md">
          <Swords className="w-16 h-16 mx-auto mb-4 text-red-500 animate-pulse" />
          <h2 className="text-2xl font-display text-red-400 mb-2">Encounter!</h2>
          <p className="text-gray-400 mb-6">{activeEncounter.description || "Enemies lurk ahead!"}</p>
          <Button 
            onClick={() => startCombatMutation.mutate({ encounterId: activeEncounter.id })}
            disabled={startCombatMutation.isPending}
            className="bg-red-600 hover:bg-red-700 text-white px-8"
            data-testid="start-combat-button"
          >
            {startCombatMutation.isPending ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <Swords className="w-4 h-4 mr-2" />
            )}
            Enter Combat
          </Button>
        </Card>
        <DMChatPanel
          sessionId={id!}
          characterName={character.name}
          onTravel={handleTravel}
        />
      </div>
    );
  }

  // Show combat view if showCombatView is true (persists until user clicks Continue Adventure)
  // This prevents the victory screen from disappearing when the encounter status changes
  if (showCombatView && activeEncounter && activeEncounter.combatMapId) {
    const combatMapData = currentMap;
    
    return (
      <CombatViewWrapper
        sessionId={id!}
        activeEncounter={activeEncounter}
        character={character}
        characterName={character.name}
        currentHp={session.currentHp ?? 0}
        maxHp={session.maxHp ?? 1}
        onCombatEnd={handleCombatEnd}
        onTravel={handleTravel}
        toast={toast}
      />
    );
  }

  return (
    <div className="min-h-screen bg-gray-950 relative overflow-hidden">
      <DiceRollOverlay roll={currentRoll} onComplete={() => setCurrentRoll(null)} />

      <div className="absolute top-4 left-4 z-30">
        <Link href="/characters">
          <Button 
            variant="outline" 
            size="sm" 
            className="gap-2 bg-gray-900/80 border-amber-600/50 text-amber-200 hover:bg-gray-800"
            data-testid="button-back"
          >
            <ArrowLeft className="w-4 h-4" />
            Exit
          </Button>
        </Link>
      </div>

      <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30">
        <div className="bg-gray-900/90 backdrop-blur px-6 py-2 rounded-lg border border-amber-600/50">
          <h1 className="text-xl font-display text-amber-100">{session.campaignName}</h1>
          <p className="text-xs text-amber-300/60 text-center">{currentMap?.name}</p>
        </div>
      </div>

      <div className="flex h-screen pt-16 pb-24 px-4 gap-4">
        <div className="w-64 flex flex-col gap-4 overflow-y-auto">
          <CharacterPanel 
            character={character} 
            session={session} 
            onLevelUp={() => setShowLevelUpModal(true)}
          />
          <PartyPanel 
            sessionId={session.id} 
            characterLevel={character.level}
            isInCombat={!!activeEncounter && activeEncounter.status === 'active'}
          />
          {/* Active effects in exploration mode - derived from session conditions */}
          <ActiveEffectsPanel 
            effects={(session.conditions as string[] || []).map(c => ({
              id: c,
              name: c.charAt(0).toUpperCase() + c.slice(1),
              source: 'Condition',
              duration: -1
            }))}
            concentrationSpell={null}
          />
          <CombatLog logs={recentLogs || []} />
        </div>

        <div className="flex-1 flex items-center justify-center">
          {currentMap && (
            <SoloHexGrid
              map={currentMap}
              playerPosition={playerPosition}
              onHexClick={handleHexClick}
              selectedHex={selectedHex}
            />
          )}
        </div>

        <div className="w-64 space-y-4">
          <Card className="bg-gray-900/90 border-amber-600/50 backdrop-blur">
            <CardHeader className="py-2 px-4">
              <CardTitle className="text-amber-100 text-sm flex items-center gap-2">
                <Moon className="w-4 h-4" /> Rest
              </CardTitle>
            </CardHeader>
            <CardContent className="py-2 px-4">
              <Button
                onClick={() => setShowRestModal(true)}
                className="w-full bg-indigo-600 hover:bg-indigo-700"
                data-testid="button-open-rest"
              >
                <Moon className="w-4 h-4 mr-2" />
                Take a Rest
              </Button>
              <p className="text-xs text-gray-400 mt-2 text-center">
                Recover HP and abilities
              </p>
            </CardContent>
          </Card>

          <Card className="bg-gray-900/90 border-amber-600/50 backdrop-blur">
            <CardHeader className="py-2 px-4">
              <CardTitle className="text-amber-100 text-sm flex items-center gap-2">
                <MapIcon className="w-4 h-4" /> Controls
              </CardTitle>
            </CardHeader>
            <CardContent className="py-2 px-4 text-xs text-gray-400 space-y-2">
              <p><kbd className="bg-gray-800 px-1.5 py-0.5 rounded">Click</kbd> Select hex</p>
              <p><kbd className="bg-gray-800 px-1.5 py-0.5 rounded">Double-click</kbd> Move</p>
              <p><kbd className="bg-gray-800 px-1.5 py-0.5 rounded">1-6</kbd> Use ability</p>
            </CardContent>
          </Card>

          <Card className="bg-gray-900/90 border-amber-600/50 backdrop-blur">
            <CardHeader className="py-2 px-4">
              <CardTitle className="text-amber-100 text-sm flex items-center gap-2">
                <Target className="w-4 h-4" /> Objective
              </CardTitle>
            </CardHeader>
            <CardContent className="py-2 px-4">
              <p className="text-xs text-gray-300">
                {(session.narrativeState as any)?.mainObjective || "Explore and survive!"}
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      <ActionBar 
        character={character} 
        onUseAbility={handleUseAbility}
        onCastSpell={handleCastSpell}
        isActionPending={abilityMutation.isPending}
      />

      <RestModal
        isOpen={showRestModal}
        onClose={() => setShowRestModal(false)}
        sessionId={id!}
        character={character}
        session={session}
        onRestComplete={(result) => {
          queryClient.invalidateQueries({ queryKey: ['solo-session', id] });
          toast({
            title: result.restType === 'long' ? "Long Rest Complete" : "Short Rest Complete",
            description: result.message,
          });
          setShowRestModal(false);
        }}
        onEncounterTriggered={(encounterId) => {
          setLastEncounterId(encounterId);
          queryClient.invalidateQueries({ queryKey: ['solo-session', id] });
          toast({
            title: "Ambush!",
            description: "Hostile creatures attack while you were resting!",
            variant: "destructive",
          });
          // Automatically start combat for the rest encounter
          startCombatMutation.mutate({ encounterId });
        }}
      />

      <LevelUpModal
        isOpen={showLevelUpModal}
        onClose={() => setShowLevelUpModal(false)}
        characterId={character.id}
        character={character}
        onLevelUpComplete={(result) => {
          queryClient.invalidateQueries({ queryKey: ['solo-session', id] });
          queryClient.invalidateQueries({ queryKey: ['character', character.id] });
          toast({
            title: "Level Up Complete!",
            description: `${character.name} is now level ${result.levelUp.newLevel}!`,
          });
          setShowLevelUpModal(false);
        }}
      />

      {missionCompletionData && (
        <MissionCompleteModal
          isOpen={!!missionCompletionData}
          onClose={() => setMissionCompletionData(null)}
          message={missionCompletionData.message}
          xpReward={missionCompletionData.xpReward}
          rewardOptions={missionCompletionData.rewardOptions}
          onClaimReward={(rewardIndex, xpReward) => {
            claimRewardMutation.mutate({ rewardIndex, xpReward });
          }}
        />
      )}

      {/* Zone Transition Dialog */}
      <Dialog open={!!pendingZoneTransition} onOpenChange={(open) => !open && setPendingZoneTransition(null)}>
        <DialogContent className="sm:max-w-md bg-gradient-to-b from-amber-50 to-amber-100 border-2 border-amber-700">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl text-amber-900 flex items-center gap-2">
              🌀 Zone Exit Discovered
            </DialogTitle>
            <DialogDescription className="text-amber-700">
              {pendingZoneTransition?.description}
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <div className="p-4 bg-amber-200/50 rounded-lg border border-amber-400">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-gradient-to-br from-emerald-400 to-teal-500 rounded-full flex items-center justify-center text-2xl">
                  🌀
                </div>
                <div>
                  <p className="font-bold text-amber-900">{pendingZoneTransition?.targetZone}</p>
                  <p className="text-sm text-amber-700">Environment: {pendingZoneTransition?.targetEnvironment}</p>
                </div>
              </div>
            </div>
            <p className="mt-4 text-sm text-amber-700">
              Traveling to a new zone will generate a fresh map with new encounters, treasures, and challenges.
            </p>
          </div>
          <DialogFooter className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => setPendingZoneTransition(null)}
              className="border-amber-600 text-amber-800"
              data-testid="button-cancel-travel"
            >
              Stay Here
            </Button>
            <Button
              onClick={() => {
                if (pendingZoneTransition) {
                  travelMutation.mutate({
                    locationName: pendingZoneTransition.targetZone,
                    environmentType: pendingZoneTransition.targetEnvironment
                  });
                  setPendingZoneTransition(null);
                }
              }}
              className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700"
              disabled={travelMutation.isPending}
              data-testid="button-confirm-travel"
            >
              {travelMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                  Traveling...
                </>
              ) : (
                <>Travel to {pendingZoneTransition?.targetZone}</>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DMChatPanel
        sessionId={id!}
        characterName={character.name}
        onTravel={handleTravel}
      />
    </div>
  );
}

function CombatViewWrapper({
  sessionId,
  activeEncounter,
  character,
  characterName,
  currentHp,
  maxHp,
  onCombatEnd,
  onTravel,
  toast
}: {
  sessionId: string;
  activeEncounter: any;
  character: Character;
  characterName: string;
  currentHp: number;
  maxHp: number;
  onCombatEnd: () => void;
  onTravel: (locationName: string, environmentType: string) => void;
  toast: any;
}) {
  const [combatEnded, setCombatEnded] = useState(false);
  const encounterId = activeEncounter?.id;
  
  useEffect(() => {
    setCombatEnded(false);
  }, [encounterId]);
  
  const { data: combatData, isLoading } = useQuery({
    queryKey: ['combat', sessionId],
    queryFn: () => getCombatState(sessionId),
    refetchInterval: combatEnded ? false : 2000,
  });

  const handleCombatEnded = useCallback(() => {
    setCombatEnded(true);
  }, []);

  if (isLoading || !combatData) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-12 h-12 animate-spin text-red-500 mx-auto mb-4" />
          <p className="text-red-200">Loading combat...</p>
        </div>
        <DMChatPanel
          sessionId={sessionId}
          characterName={characterName}
          onTravel={onTravel}
        />
      </div>
    );
  }

  return (
    <>
      <CombatView
        sessionId={sessionId}
        encounter={combatData.encounter}
        combatMap={combatData.combatMap}
        character={character}
        currentHp={combatData.currentHp || currentHp}
        maxHp={combatData.maxHp || maxHp}
        onCombatEnd={onCombatEnd}
        onCombatEnded={handleCombatEnded}
        toast={toast}
      />
      <DMChatPanel
        sessionId={sessionId}
        characterName={characterName}
        onTravel={onTravel}
      />
    </>
  );
}
