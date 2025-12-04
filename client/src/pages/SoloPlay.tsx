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
import type { Character, SoloSession, SoloMap, HexCell, DiceRoll, MonsterInstance, InitiativeEntry, CombatState, CombatantTurnState } from "@shared/schema";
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
  XCircle
} from "lucide-react";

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
  if (!res.ok) throw new Error("Failed to use ability");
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
  if (!res.ok) throw new Error("Failed to end turn");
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

const TERRAIN_COLORS: Record<string, string> = {
  floor: "#3a3a3a",
  wall: "#1a1a1a",
  water: "#1e4d6b",
  door: "#5c4033",
  lava: "#ff4500",
  pit: "#000000",
  stairs: "#4a4a4a",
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
  const [hoverHex, setHoverHex] = useState<{ q: number; r: number } | null>(null);

  const HEX_SIZE = 32;
  const OFFSET_X = 50;
  const OFFSET_Y = 50;

  const hexToPixel = (q: number, r: number) => {
    const x = HEX_SIZE * (Math.sqrt(3) * q + Math.sqrt(3)/2 * r) + OFFSET_X;
    const y = HEX_SIZE * (3/2 * r) + OFFSET_Y;
    return { x, y };
  };

  const pixelToHex = (x: number, y: number) => {
    const xOffset = x - OFFSET_X;
    const yOffset = y - OFFSET_Y;
    const q = (Math.sqrt(3)/3 * xOffset - 1/3 * yOffset) / HEX_SIZE;
    const r = (2/3 * yOffset) / HEX_SIZE;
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

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const layout = map.layout as HexCell[];

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    layout.forEach(cell => {
      const { x, y } = hexToPixel(cell.q, cell.r);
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
        ctx.fillStyle = '#0a0a0f';
        ctx.fill();
        ctx.strokeStyle = '#1a1a2f';
        ctx.lineWidth = 1;
        ctx.stroke();
        return;
      }

      ctx.fillStyle = TERRAIN_COLORS[cell.terrain] || '#3a3a3a';
      ctx.fill();

      if (hoverHex && hoverHex.q === cell.q && hoverHex.r === cell.r) {
        ctx.fillStyle = cell.walkable ? 'rgba(255, 215, 0, 0.3)' : 'rgba(255, 0, 0, 0.3)';
        ctx.fill();
      }

      if (selectedHex && selectedHex.q === cell.q && selectedHex.r === cell.r) {
        ctx.fillStyle = 'rgba(0, 255, 0, 0.4)';
        ctx.fill();
      }

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.lineWidth = 1;
      ctx.stroke();

      if (cell.contents === 'treasure') {
        ctx.fillStyle = '#ffd700';
        ctx.font = '14px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('💎', x, y);
      } else if (cell.contents === 'monster_spawn') {
        ctx.fillStyle = '#ff4444';
        ctx.font = '14px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('⚔️', x, y);
      }
    });

    const playerPos = hexToPixel(playerPosition.q, playerPosition.r);
    ctx.beginPath();
    ctx.arc(playerPos.x, playerPos.y, HEX_SIZE * 0.6, 0, 2 * Math.PI);
    ctx.fillStyle = '#4CAF50';
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('P', playerPos.x, playerPos.y);

  }, [map, playerPosition, hoverHex, selectedHex]);

  const handleMouseMove = (e: React.MouseEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setHoverHex(pixelToHex(x, y));
  };

  const handleClick = (e: React.MouseEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const hex = pixelToHex(x, y);
    onHexClick(hex.q, hex.r);
  };

  return (
    <canvas
      ref={canvasRef}
      width={600}
      height={500}
      className="cursor-crosshair rounded-lg"
      style={{ background: '#0a0a0f' }}
      onMouseMove={handleMouseMove}
      onClick={handleClick}
      data-testid="solo-hex-grid"
    />
  );
}

function ActionBar({ 
  character, 
  onUseAbility,
  isActionPending
}: { 
  character: Character;
  onUseAbility: (ability: any) => void;
  isActionPending: boolean;
}) {
  const classAbilities = getClassAbilities(character.class.toLowerCase(), character.level);

  return (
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
        <div className="w-px h-12 bg-amber-600/50 mx-2" />
        <div className="text-xs text-amber-200/60 max-w-20 text-center">
          Press 1-6<br/>to use
        </div>
      </div>
    </div>
  );
}

function CharacterPanel({ character, session }: { character: Character; session: SoloSession }) {
  const currentHp = session.currentHp ?? 0;
  const maxHp = session.maxHp ?? 1;
  const hpPercent = (currentHp / maxHp) * 100;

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
          <div>
            <CardTitle className="text-amber-100 text-lg">{character.name}</CardTitle>
            <div className="text-sm text-amber-300/70">
              Lvl {character.level} {character.class}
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

function CombatLog({ logs }: { logs: any[] }) {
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
        </ScrollArea>
      </CardContent>
    </Card>
  );
}

const HEX_SIZE_COMBAT = 45;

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

function CombatHexGrid({ 
  map, 
  playerPosition, 
  monsters,
  onHexClick,
  onMonsterClick,
  selectedHex,
  selectedMonster,
  movementRange,
  playerPortrait
}: { 
  map: SoloMap;
  playerPosition: { q: number; r: number };
  monsters: MonsterInstance[];
  onHexClick: (q: number, r: number) => void;
  onMonsterClick: (monster: MonsterInstance) => void;
  selectedHex: { q: number; r: number } | null;
  selectedMonster: MonsterInstance | null;
  movementRange: number;
  playerPortrait?: string;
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
      const inRange = distToPlayer <= Math.floor(movementRange / 5) && cell.walkable;
      
      if (inRange && distToPlayer > 0) {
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

  }, [map, playerPosition, monsters, hoverHex, selectedHex, selectedMonster, movementRange, pan, canvasSize, playerImage]);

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
        className={`${isPanning ? 'cursor-grabbing' : 'cursor-crosshair'}`}
        style={{ background: '#0a0a0f' }}
        onMouseDown={handleMouseDown}
        onMouseUp={handleMouseUp}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        data-testid="combat-hex-grid"
      />
      <div className="absolute bottom-2 left-2 bg-black/70 px-2 py-1 rounded text-xs text-gray-400">
        Drag to pan | Click to select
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
            {entry.isPlayer ? (
              <User className="w-3 h-3 text-green-400" />
            ) : (
              <Skull className="w-3 h-3 text-red-400" />
            )}
            <span className={`text-xs font-medium ${entry.isPlayer ? 'text-green-300' : 'text-red-300'}`}>
              {entry.isPlayer ? playerName : entry.name}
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
  isPending
}: {
  selectedMonster: MonsterInstance | null;
  turnState: CombatantTurnState | null;
  character: Character;
  onAttack: (isRanged: boolean) => void;
  onCastSpell: (spellName: string) => void;
  onUseAbility: (abilityName: string) => void;
  onDash: () => void;
  onDodge: () => void;
  onDisengage: () => void;
  onEndTurn: () => void;
  onFlee: () => void;
  isPending: boolean;
}) {
  const [showSpells, setShowSpells] = useState(false);
  const [showAbilities, setShowAbilities] = useState(false);
  
  const canAct = turnState && !turnState.actionUsed;
  const canBonusAction = turnState && !turnState.bonusActionUsed;
  const canAttack = canAct && selectedMonster;
  
  const classLower = character.class?.toLowerCase() || '';
  const spells = (character.spells as any) || {};
  const features = (character.features as any[]) || [];
  
  const isCaster = ['wizard', 'sorcerer', 'cleric', 'druid', 'bard', 'warlock', 'paladin', 'ranger'].includes(classLower);
  const cantrips = spells.cantrips || [];
  const preparedSpells = spells.prepared || [];
  const spellSlots = spells.slots || {};
  
  const classAbilities = getCombatClassAbilities(classLower, character.level);
  
  return (
    <>
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40">
        <div className="flex flex-col items-center gap-2">
          <div className="flex items-center gap-2 px-3 py-1.5 bg-gray-900/90 rounded-lg border border-gray-700 text-xs">
            <span className={`px-2 py-0.5 rounded ${canAct ? 'bg-green-600' : 'bg-gray-600'}`}>Action</span>
            <span className={`px-2 py-0.5 rounded ${canBonusAction ? 'bg-blue-600' : 'bg-gray-600'}`}>Bonus</span>
            <span className={`px-2 py-0.5 rounded ${!turnState?.reactionUsed ? 'bg-purple-600' : 'bg-gray-600'}`}>Reaction</span>
            <span className="px-2 py-0.5 rounded bg-amber-700">{turnState?.movementRemaining || 0} ft</span>
          </div>
          
          <div className="flex items-center gap-2 p-3 bg-gradient-to-b from-gray-800 to-gray-900 rounded-xl border-2 border-red-600/50 shadow-2xl">
            <button
              onClick={() => onAttack(false)}
              disabled={isPending || !canAttack}
              className={`
                w-14 h-14 rounded-lg border-2 flex flex-col items-center justify-center
                transition-all duration-200 hover:scale-110 hover:brightness-125
                bg-red-900/80 border-red-500
                ${(!canAttack || isPending) ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
              `}
              title="Melee Attack"
              data-testid="combat-action-melee"
            >
              <Swords className="w-5 h-5 text-red-300" />
              <span className="text-[10px] text-white/80 mt-0.5">Melee</span>
            </button>
            
            <button
              onClick={() => onAttack(true)}
              disabled={isPending || !canAttack}
              className={`
                w-14 h-14 rounded-lg border-2 flex flex-col items-center justify-center
                transition-all duration-200 hover:scale-110 hover:brightness-125
                bg-orange-900/80 border-orange-500
                ${(!canAttack || isPending) ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
              `}
              title="Ranged Attack"
              data-testid="combat-action-ranged"
            >
              <CrosshairIcon className="w-5 h-5 text-orange-300" />
              <span className="text-[10px] text-white/80 mt-0.5">Ranged</span>
            </button>
            
            <div className="w-px h-12 bg-gray-600 mx-1" />
            
            {isCaster && (
              <button
                onClick={() => setShowSpells(!showSpells)}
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
            
            {classAbilities.length > 0 && (
              <button
                onClick={() => setShowAbilities(!showAbilities)}
                disabled={isPending}
                className={`
                  w-14 h-14 rounded-lg border-2 flex flex-col items-center justify-center
                  transition-all duration-200 hover:scale-110 hover:brightness-125
                  bg-cyan-900/80 border-cyan-500
                  ${showAbilities ? 'ring-2 ring-cyan-400' : ''}
                  ${isPending ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
                `}
                title="Class Abilities"
                data-testid="combat-action-abilities"
              >
                <Zap className="w-5 h-5 text-cyan-300" />
                <span className="text-[10px] text-white/80 mt-0.5">Abilities</span>
              </button>
            )}
            
            <div className="w-px h-12 bg-gray-600 mx-1" />
            
            <button
              onClick={onDash}
              disabled={isPending || !canAct}
              className={`
                w-14 h-14 rounded-lg border-2 flex flex-col items-center justify-center
                transition-all duration-200 hover:scale-110 hover:brightness-125
                bg-blue-900/80 border-blue-500
                ${(!canAct || isPending) ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
              `}
              title="Dash - Double your movement"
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
              title="Dodge - Attacks against you have disadvantage"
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
              title="Disengage - Move without provoking opportunity attacks"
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
              title="Attempt to Flee"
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
      
      {showSpells && (
        <SpellPanel
          cantrips={cantrips}
          spells={preparedSpells}
          spellSlots={spellSlots}
          canAct={canAct ?? false}
          onCast={(spell) => {
            onCastSpell(spell);
            setShowSpells(false);
          }}
          onClose={() => setShowSpells(false)}
          isPending={isPending}
        />
      )}
      
      {showAbilities && (
        <AbilityPanel
          abilities={classAbilities}
          canAct={canAct ?? false}
          canBonusAction={canBonusAction ?? false}
          onUse={(ability) => {
            onUseAbility(ability);
            setShowAbilities(false);
          }}
          onClose={() => setShowAbilities(false)}
          isPending={isPending}
        />
      )}
    </>
  );
}

interface ClassAbility {
  id: string;
  name: string;
  icon: string;
  type: 'action' | 'bonus_action' | 'attack' | 'spell' | 'heal' | 'buff' | 'movement';
  description: string;
  usesPerRest?: string;
}

function getClassAbilities(classLower: string, level: number): ClassAbility[] {
  const baseAbilities: ClassAbility[] = [
    { id: 'attack', name: 'Attack', icon: '\u2694\uFE0F', type: 'attack', description: 'Basic melee attack' },
    { id: 'move', name: 'Move', icon: '\uD83D\uDC5F', type: 'movement', description: 'Move to a hex' },
  ];
  
  const classAbilities: ClassAbility[] = [];
  
  switch (classLower) {
    case 'fighter':
      if (level >= 1) classAbilities.push({ id: 'second-wind', name: 'Second Wind', icon: '\uD83D\uDCA8', type: 'heal', description: 'Regain 1d10 + level HP', usesPerRest: '1/short rest' });
      if (level >= 2) classAbilities.push({ id: 'action-surge', name: 'Action Surge', icon: '\u26A1', type: 'buff', description: 'Take an additional action', usesPerRest: '1/short rest' });
      break;
    case 'rogue':
      if (level >= 1) classAbilities.push({ id: 'sneak-attack', name: 'Sneak Attack', icon: '\uD83D\uDDE1\uFE0F', type: 'attack', description: `Extra ${Math.ceil(level / 2)}d6 damage with advantage` });
      if (level >= 2) classAbilities.push({ id: 'cunning-action', name: 'Cunning Action', icon: '\uD83D\uDCA8', type: 'bonus_action', description: 'Dash, Disengage, or Hide' });
      break;
    case 'barbarian':
      if (level >= 1) classAbilities.push({ id: 'rage', name: 'Rage', icon: '\uD83D\uDE24', type: 'buff', description: '+2 damage, resistance', usesPerRest: `${Math.min(2 + Math.floor(level / 4), 6)}/long rest` });
      if (level >= 2) classAbilities.push({ id: 'reckless-attack', name: 'Reckless', icon: '\u2694\uFE0F', type: 'attack', description: 'Advantage on attacks' });
      break;
    case 'cleric':
      classAbilities.push({ id: 'sacred-flame', name: 'Sacred Flame', icon: '\u2600\uFE0F', type: 'spell', description: 'Radiant damage cantrip' });
      classAbilities.push({ id: 'cure-wounds', name: 'Cure Wounds', icon: '\uD83D\uDC9A', type: 'heal', description: 'Heal 1d8+WIS' });
      if (level >= 1) classAbilities.push({ id: 'turn-undead', name: 'Turn Undead', icon: '\u2728', type: 'action', description: 'Undead must flee' });
      break;
    case 'paladin':
      if (level >= 2) classAbilities.push({ id: 'divine-smite', name: 'Divine Smite', icon: '\u26A1', type: 'attack', description: 'Add 2d8 radiant damage' });
      classAbilities.push({ id: 'lay-on-hands', name: 'Lay on Hands', icon: '\uD83D\uDE4F', type: 'heal', description: 'Heal from pool' });
      break;
    case 'monk':
      if (level >= 1) classAbilities.push({ id: 'flurry', name: 'Flurry', icon: '\uD83D\uDC4A', type: 'attack', description: 'Two unarmed strikes (1 ki)', usesPerRest: `${level} ki/short rest` });
      if (level >= 2) classAbilities.push({ id: 'patient-defense', name: 'Patient Defense', icon: '\uD83D\uDEE1\uFE0F', type: 'bonus_action', description: 'Dodge as bonus (1 ki)' });
      break;
    case 'wizard':
      classAbilities.push({ id: 'firebolt', name: 'Fire Bolt', icon: '\uD83D\uDD25', type: 'spell', description: 'Ranged fire attack' });
      classAbilities.push({ id: 'magic-missile', name: 'Magic Missile', icon: '\u2728', type: 'spell', description: 'Auto-hit force damage' });
      break;
    case 'sorcerer':
      classAbilities.push({ id: 'firebolt', name: 'Fire Bolt', icon: '\uD83D\uDD25', type: 'spell', description: 'Ranged fire attack' });
      if (level >= 2) classAbilities.push({ id: 'sorcery-points', name: 'Sorcery', icon: '\uD83D\uDCAB', type: 'buff', description: 'Metamagic', usesPerRest: `${level}/long rest` });
      break;
    case 'warlock':
      classAbilities.push({ id: 'eldritch-blast', name: 'Eldritch Blast', icon: '\uD83D\uDCAB', type: 'spell', description: 'Force damage cantrip' });
      break;
    case 'bard':
      classAbilities.push({ id: 'vicious-mockery', name: 'Vicious Mockery', icon: '\uD83C\uDFB5', type: 'spell', description: 'Psychic damage + disadvantage' });
      if (level >= 1) classAbilities.push({ id: 'inspiration', name: 'Inspiration', icon: '\uD83C\uDFB6', type: 'buff', description: 'Give ally bonus die' });
      break;
    case 'druid':
      classAbilities.push({ id: 'produce-flame', name: 'Produce Flame', icon: '\uD83D\uDD25', type: 'spell', description: 'Fire damage cantrip' });
      if (level >= 2) classAbilities.push({ id: 'wild-shape', name: 'Wild Shape', icon: '\uD83D\uDC3B', type: 'buff', description: 'Transform into beast', usesPerRest: '2/short rest' });
      break;
    case 'ranger':
      classAbilities.push({ id: 'hunters-mark', name: "Hunter's Mark", icon: '\uD83C\uDFAF', type: 'spell', description: '+1d6 damage to target' });
      break;
    default:
      classAbilities.push({ id: 'special', name: 'Special', icon: '\u2728', type: 'spell', description: 'Class special ability' });
  }
  
  return [
    ...baseAbilities,
    ...classAbilities,
    { id: 'rest', name: 'Rest', icon: '\uD83D\uDCA4', type: 'heal', description: 'Short rest to recover' },
  ];
}

function getCombatClassAbilities(classLower: string, level: number): { name: string; type: 'action' | 'bonus_action'; description: string; usesPerRest?: string }[] {
  const abilities: { name: string; type: 'action' | 'bonus_action'; description: string; usesPerRest?: string }[] = [];
  
  switch (classLower) {
    case 'fighter':
      if (level >= 1) abilities.push({ name: 'Second Wind', type: 'bonus_action', description: 'Regain 1d10 + level HP', usesPerRest: '1/short rest' });
      if (level >= 2) abilities.push({ name: 'Action Surge', type: 'action', description: 'Take an additional action', usesPerRest: '1/short rest' });
      break;
    case 'rogue':
      if (level >= 1) abilities.push({ name: 'Sneak Attack', type: 'action', description: `Extra ${Math.ceil(level / 2)}d6 damage with advantage` });
      if (level >= 2) abilities.push({ name: 'Cunning Action', type: 'bonus_action', description: 'Dash, Disengage, or Hide' });
      break;
    case 'barbarian':
      if (level >= 1) abilities.push({ name: 'Rage', type: 'bonus_action', description: '+2 damage, resistance to physical', usesPerRest: `${Math.min(2 + Math.floor(level / 4), 6)}/long rest` });
      if (level >= 2) abilities.push({ name: 'Reckless Attack', type: 'action', description: 'Advantage on attacks (they have advantage on you)' });
      break;
    case 'cleric':
      if (level >= 2) abilities.push({ name: 'Turn Undead', type: 'action', description: 'Undead must flee from you' });
      break;
    case 'paladin':
      if (level >= 2) abilities.push({ name: 'Divine Smite', type: 'action', description: 'Add 2d8 radiant damage to melee hit' });
      abilities.push({ name: 'Lay on Hands', type: 'action', description: 'Heal from your pool (5 x level HP)' });
      break;
    case 'monk':
      if (level >= 1) abilities.push({ name: 'Flurry of Blows', type: 'bonus_action', description: 'Two unarmed strikes (1 ki)', usesPerRest: `${level} ki/short rest` });
      if (level >= 2) abilities.push({ name: 'Patient Defense', type: 'bonus_action', description: 'Dodge as bonus action (1 ki)' });
      if (level >= 2) abilities.push({ name: 'Step of the Wind', type: 'bonus_action', description: 'Dash/Disengage bonus (1 ki)' });
      break;
    case 'sorcerer':
      if (level >= 2) abilities.push({ name: 'Sorcery Points', type: 'bonus_action', description: 'Use for metamagic', usesPerRest: `${level}/long rest` });
      break;
    case 'bard':
      if (level >= 1) abilities.push({ name: 'Bardic Inspiration', type: 'bonus_action', description: `Give ally 1d${level >= 15 ? 12 : level >= 10 ? 10 : level >= 5 ? 8 : 6} bonus` });
      break;
    case 'druid':
      if (level >= 2) abilities.push({ name: 'Wild Shape', type: 'action', description: 'Transform into a beast', usesPerRest: '2/short rest' });
      break;
  }
  
  return abilities;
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
    if (!loot) return "No treasure";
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
            
            {loot.items.length > 0 && (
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
  toast
}: {
  sessionId: string;
  encounter: any;
  combatMap: SoloMap;
  character: Character;
  currentHp: number;
  maxHp: number;
  onCombatEnd: () => void;
  toast: any;
}) {
  const [selectedHex, setSelectedHex] = useState<{ q: number; r: number } | null>(null);
  const [selectedMonster, setSelectedMonster] = useState<MonsterInstance | null>(null);
  const [combatMessages, setCombatMessages] = useState<string[]>([encounter.message || 'Combat begins!']);
  const [victory, setVictory] = useState<{ xp: number; loot?: VictoryLoot } | null>(null);
  const [defeat, setDefeat] = useState(false);
  const [localHp, setLocalHp] = useState(currentHp);
  
  const monsters = (encounter.monsters || []) as MonsterInstance[];
  const initiativeOrder = (encounter.initiativeOrder || []) as InitiativeEntry[];
  const combatState = encounter.combatState as CombatState;
  const playerPosition = encounter.playerPosition as { q: number; r: number };
  const playerTurnState = combatState?.turnStates?.['player'] || null;
  const round = encounter.round || 1;

  const playerSpeed = 30;

  const moveMutation = useMutation({
    mutationFn: ({ q, r }: { q: number; r: number }) => combatMove(sessionId, q, r),
    onSuccess: (result) => {
      setCombatMessages(prev => [...prev, result.message]);
      queryClient.invalidateQueries({ queryKey: ['solo-session', sessionId] });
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
      setCombatMessages(prev => [...prev, result.message]);
      queryClient.invalidateQueries({ queryKey: ['solo-session', sessionId] });
      setSelectedMonster(null);
      
      if (result.victory) {
        setVictory({ 
          xp: result.victory.experienceReward,
          loot: result.victory.loot 
        });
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
      result.monsterActions?.forEach((action: any) => {
        setCombatMessages(prev => [...prev, action.message]);
      });
      setCombatMessages(prev => [...prev, result.message]);
      setLocalHp(result.currentHp);
      queryClient.invalidateQueries({ queryKey: ['solo-session', sessionId] });
      
      if (result.defeat) {
        setDefeat(true);
      }
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to end turn",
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
        onCombatEnd();
      } else {
        queryClient.invalidateQueries({ queryKey: ['solo-session', sessionId] });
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

  const handleHexClick = (q: number, r: number) => {
    if (selectedHex && selectedHex.q === q && selectedHex.r === r) {
      moveMutation.mutate({ q, r });
      setSelectedHex(null);
    } else {
      setSelectedHex({ q, r });
      setSelectedMonster(null);
    }
  };

  const handleMonsterClick = (monster: MonsterInstance) => {
    setSelectedMonster(monster);
    setSelectedHex(null);
  };

  const handleAttack = (isRanged: boolean) => {
    if (!selectedMonster) return;
    attackMutation.mutate({ targetId: selectedMonster.id, isRanged });
  };

  const isPending = moveMutation.isPending || attackMutation.isPending || endTurnMutation.isPending || fleeMutation.isPending;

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
      <div className="absolute top-4 left-4 z-30">
        <Badge variant="destructive" className="text-lg px-4 py-2">
          <Swords className="w-5 h-5 mr-2" /> COMBAT
        </Badge>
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
          <MonsterInfoPanel monster={selectedMonster} />
        </div>

        <div className="flex-1 h-full">
          <CombatHexGrid
            map={combatMap}
            playerPosition={playerPosition}
            monsters={monsters}
            onHexClick={handleHexClick}
            onMonsterClick={handleMonsterClick}
            selectedHex={selectedHex}
            selectedMonster={selectedMonster}
            movementRange={playerTurnState?.movementRemaining || 0}
            playerPortrait={character.portrait || undefined}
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
        onCastSpell={(spell) => {
          toast({ title: "Spell Cast", description: `Casting ${spell}...` });
        }}
        onUseAbility={(ability) => {
          toast({ title: "Ability Used", description: `Using ${ability}...` });
        }}
        onDash={() => {
          toast({ title: "Dash", description: "You take the Dash action, doubling your movement this turn." });
        }}
        onDodge={() => {
          toast({ title: "Dodge", description: "You take the Dodge action. Attacks against you have disadvantage until your next turn." });
        }}
        onDisengage={() => {
          toast({ title: "Disengage", description: "You take the Disengage action. Your movement doesn't provoke opportunity attacks." });
        }}
        onEndTurn={() => endTurnMutation.mutate()}
        onFlee={() => fleeMutation.mutate()}
        isPending={isPending}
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
        toast({
          title: result.encounterTriggered.type === 'treasure' 
            ? "Treasure Found!" 
            : "Encounter!",
          description: result.encounterTriggered.type === 'treasure'
            ? `You found ${result.encounterTriggered.gold} gold!`
            : "Combat begins!",
        });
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

  const handleCombatEnd = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['solo-session', id] });
  }, [id]);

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
      </div>
    );
  }

  if (activeEncounter && activeEncounter.status === 'active' && activeEncounter.combatMapId) {
    const combatMapData = currentMap;
    
    return (
      <CombatViewWrapper
        sessionId={id!}
        activeEncounter={activeEncounter}
        character={character}
        currentHp={session.currentHp ?? 0}
        maxHp={session.maxHp ?? 1}
        onCombatEnd={handleCombatEnd}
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
        <div className="w-64 flex flex-col gap-4">
          <CharacterPanel character={character} session={session} />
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
        isActionPending={abilityMutation.isPending}
      />
    </div>
  );
}

function CombatViewWrapper({
  sessionId,
  activeEncounter,
  character,
  currentHp,
  maxHp,
  onCombatEnd,
  toast
}: {
  sessionId: string;
  activeEncounter: any;
  character: Character;
  currentHp: number;
  maxHp: number;
  onCombatEnd: () => void;
  toast: any;
}) {
  const { data: combatData, isLoading } = useQuery({
    queryKey: ['combat', sessionId],
    queryFn: () => getCombatState(sessionId),
    refetchInterval: 2000,
  });

  if (isLoading || !combatData) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-12 h-12 animate-spin text-red-500 mx-auto mb-4" />
          <p className="text-red-200">Loading combat...</p>
        </div>
      </div>
    );
  }

  return (
    <CombatView
      sessionId={sessionId}
      encounter={combatData.encounter}
      combatMap={combatData.combatMap}
      character={character}
      currentHp={combatData.currentHp || currentHp}
      maxHp={combatData.maxHp || maxHp}
      onCombatEnd={onCombatEnd}
      toast={toast}
    />
  );
}
