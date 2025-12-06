import { useState, useEffect, useRef, useCallback } from "react";
import { useParams, useLocation } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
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
  Tent,
  Loader2,
  Dices,
  Package,
  Pickaxe,
  Skull,
  Swords,
  Heart,
  Shield
} from "lucide-react";
import { BUNNY_BERRY_HILLS, BUNNY_BERRY_REGIONS, getRegionForHex, isCampHex } from "@shared/tradeZones";

const HEX_SIZE = 45;
const CANVAS_WIDTH = 900;
const CANVAS_HEIGHT = 700;
const GRID_SIZE = BUNNY_BERRY_HILLS.gridSize;

const BIOME_TEXTURES: Record<string, { base: string; accent: string; fog: string }> = {
  "meadow": { base: "#4a7c32", accent: "#5d9340", fog: "#1a2a12" },
  "underground": { base: "#6b5344", accent: "#7d6354", fog: "#2a211a" },
  "forest": { base: "#1e5522", accent: "#2a6b2e", fog: "#0c220e" },
  "cave": { base: "#3d4a6b", accent: "#4d5a7b", fog: "#1a1f2a" },
  "wetland": { base: "#7a6b5a", accent: "#8a7b6a", fog: "#2a251f" },
  "volcanic": { base: "#8b3a1a", accent: "#a04a2a", fog: "#2a120a" },
  "enchanted-forest": { base: "#5a3a6b", accent: "#6a4a7b", fog: "#221a2a" },
  "tidal": { base: "#3a5a7b", accent: "#4a6a8b", fog: "#152230" },
  "camp": { base: "#6b5a3a", accent: "#7b6a4a", fog: "#2a2318" }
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

async function getCharacter(id: string) {
  const res = await fetch(`/api/characters/${id}`, { credentials: 'include' });
  if (!res.ok) return null;
  return res.json();
}

export default function TradeExplore() {
  const { id: characterId } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [camera, setCamera] = useState({ x: 0, y: 0 });
  const [hoverHex, setHoverHex] = useState<{ q: number; r: number } | null>(null);
  const [selectedHex, setSelectedHex] = useState<{ q: number; r: number } | null>(null);
  const [playerPosition, setPlayerPosition] = useState<{ q: number; r: number }>({ 
    q: BUNNY_BERRY_HILLS.campHexQ, 
    r: BUNNY_BERRY_HILLS.campHexR 
  });
  const [isMoving, setIsMoving] = useState(false);
  const [playerImage, setPlayerImage] = useState<HTMLImageElement | null>(null);
  
  const [gatheringNode, setGatheringNode] = useState<MaterialNode | null>(null);
  const [gatherResult, setGatherResult] = useState<GatherResult | null>(null);
  const [isGathering, setIsGathering] = useState(false);
  
  const [combatEncounter, setCombatEncounter] = useState<any>(null);

  const { data: character, isLoading: characterLoading } = useQuery({
    queryKey: [`/api/characters/${characterId}`],
    queryFn: () => getCharacter(characterId!),
    enabled: !!characterId
  });

  const { data: hexData, isLoading: hexLoading } = useQuery({
    queryKey: [`/api/trade/characters/${characterId}/hexes`],
    queryFn: async () => {
      const res = await fetch(`/api/trade/characters/${characterId}/hexes`, { credentials: 'include' });
      if (!res.ok) return { hexes: [], currentPosition: { q: 5, r: 5 }, nodes: [] };
      return res.json();
    },
    enabled: !!characterId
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

  const revealedHexes = hexData?.hexes || [];
  const materialNodes = hexData?.nodes || [];

  useEffect(() => {
    if (hexData?.currentPosition) {
      setPlayerPosition(hexData.currentPosition);
    }
  }, [hexData]);

  useEffect(() => {
    if (character?.portraitUrl) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => setPlayerImage(img);
      img.src = character.portraitUrl;
    }
  }, [character?.portraitUrl]);

  useEffect(() => {
    const playerPixel = hexToPixel(playerPosition.q, playerPosition.r);
    setCamera({
      x: CANVAS_WIDTH / 2 - playerPixel.x,
      y: CANVAS_HEIGHT / 2 - playerPixel.y
    });
  }, []);

  const hexToPixel = useCallback((q: number, r: number) => {
    const x = HEX_SIZE * (Math.sqrt(3) * q + Math.sqrt(3)/2 * r);
    const y = HEX_SIZE * (3/2 * r);
    return { x: x + camera.x, y: y + camera.y };
  }, [camera]);

  const pixelToHex = useCallback((screenX: number, screenY: number) => {
    const x = screenX - camera.x;
    const y = screenY - camera.y;
    const q = (Math.sqrt(3)/3 * x - 1/3 * y) / HEX_SIZE;
    const r = (2/3 * y) / HEX_SIZE;
    return roundHex(q, r);
  }, [camera]);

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
    return revealedHexes.some((h: any) => h.q === q && h.r === r);
  };

  const getNodeAt = (q: number, r: number): MaterialNode | null => {
    return materialNodes.find((n: MaterialNode) => 
      n.hex_q === q && n.hex_r === r && !n.depleted && !n.is_destroyed
    ) || null;
  };

  const getBiomeForHex = (q: number, r: number): string => {
    if (isCampHex(q, r)) return "camp";
    const region = getRegionForHex(q, r);
    return region?.biome || "meadow";
  };

  const getTerrainColor = (q: number, r: number, revealed: boolean): string => {
    const biome = getBiomeForHex(q, r);
    const texture = BIOME_TEXTURES[biome] || BIOME_TEXTURES.meadow;
    
    if (!revealed) return texture.fog;
    
    const seed = (q * 7 + r * 13) % 100;
    return seed < 50 ? texture.base : texture.accent;
  };

  const moveMutation = useMutation({
    mutationFn: async ({ targetQ, targetR }: { targetQ: number; targetR: number }) => {
      const res = await fetch(`/api/trade/characters/${characterId}/move`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ targetQ, targetR })
      });
      return res.json();
    },
    onSuccess: (data) => {
      if (data.success) {
        setPlayerPosition({ q: data.currentHex.q, r: data.currentHex.r });
        queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/hexes`] });
        
        if (data.newlyExplored) {
          const region = getRegionForHex(data.currentHex.q, data.currentHex.r);
          toast({
            title: "New Area Discovered!",
            description: `You explored ${region?.name || 'unknown territory'}.`
          });
        }
        
        if (data.nodeSpawned) {
          toast({
            title: "Resource Found!",
            description: `You discovered a ${data.nodeMaterial} deposit nearby.`
          });
        }
        
        if (data.encounter) {
          setCombatEncounter(data.encounter);
        }
      }
      setIsMoving(false);
      setSelectedHex(null);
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
      queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/hexes`] });
      queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/materials`] });
      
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

  const handleHexClick = (q: number, r: number) => {
    if (isMoving) return;
    
    const dist = hexDistance(playerPosition, { q, r });
    
    if (dist === 0) {
      const node = getNodeAt(q, r);
      if (node) {
        setGatheringNode(node);
        setGatherResult(null);
      }
      return;
    }
    
    if (dist === 1 && q >= 1 && q <= GRID_SIZE && r >= 1 && r <= GRID_SIZE) {
      setIsMoving(true);
      moveMutation.mutate({ targetQ: q, targetR: r });
    } else if (dist > 1) {
      setSelectedHex({ q, r });
      toast({
        title: "Too Far",
        description: "You can only move to adjacent hexes. Click a neighboring tile.",
        variant: "destructive"
      });
    }
  };

  const handleGatherRoll = () => {
    if (!gatheringNode || !gatheringNode.id || isGathering) return;
    setIsGathering(true);
    gatherMutation.mutate({ nodeId: gatheringNode.id });
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#0a0a0f';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    for (let q = 1; q <= GRID_SIZE; q++) {
      for (let r = 1; r <= GRID_SIZE; r++) {
        const { x, y } = hexToPixel(q, r);
        
        if (x < -HEX_SIZE * 2 || x > CANVAS_WIDTH + HEX_SIZE * 2 ||
            y < -HEX_SIZE * 2 || y > CANVAS_HEIGHT + HEX_SIZE * 2) {
          continue;
        }

        const revealed = isRevealed(q, r);
        const terrainColor = getTerrainColor(q, r, revealed);
        
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const angle = 2 * Math.PI / 6 * (i + 0.5);
          const px = x + HEX_SIZE * Math.cos(angle);
          const py = y + HEX_SIZE * Math.sin(angle);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        
        ctx.fillStyle = terrainColor;
        ctx.fill();

        if (!revealed) {
          ctx.strokeStyle = '#1a1a20';
          ctx.lineWidth = 1;
          ctx.stroke();
          continue;
        }

        if (isCampHex(q, r)) {
          ctx.save();
          ctx.fillStyle = '#ffd700';
          ctx.font = 'bold 20px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('⛺', x, y);
          ctx.restore();
        }

        const node = getNodeAt(q, r);
        if (node && !(q === playerPosition.q && r === playerPosition.r)) {
          ctx.save();
          ctx.fillStyle = '#00ffaa';
          ctx.font = 'bold 18px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('💎', x, y);
          ctx.restore();
        }

        const dist = hexDistance(playerPosition, { q, r });
        if (dist === 1) {
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const angle = 2 * Math.PI / 6 * (i + 0.5);
            const px = x + HEX_SIZE * Math.cos(angle);
            const py = y + HEX_SIZE * Math.sin(angle);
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

        if (hoverHex && hoverHex.q === q && hoverHex.r === r) {
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const angle = 2 * Math.PI / 6 * (i + 0.5);
            const px = x + HEX_SIZE * Math.cos(angle);
            const py = y + HEX_SIZE * Math.sin(angle);
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fillStyle = 'rgba(255, 215, 0, 0.3)';
          ctx.fill();
        }

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    const { x: px, y: py } = hexToPixel(playerPosition.q, playerPosition.r);
    const tokenSize = HEX_SIZE * 0.75;
    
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

  }, [hexToPixel, playerPosition, revealedHexes, materialNodes, hoverHex, playerImage, camera]);

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const scaleX = CANVAS_WIDTH / rect.width;
    const scaleY = CANVAS_HEIGHT / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;
    const hex = pixelToHex(x, y);
    if (hex.q >= 1 && hex.q <= GRID_SIZE && hex.r >= 1 && hex.r <= GRID_SIZE) {
      setHoverHex(hex);
    } else {
      setHoverHex(null);
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const scaleX = CANVAS_WIDTH / rect.width;
    const scaleY = CANVAS_HEIGHT / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;
    const hex = pixelToHex(x, y);
    if (hex.q >= 1 && hex.q <= GRID_SIZE && hex.r >= 1 && hex.r <= GRID_SIZE) {
      handleHexClick(hex.q, hex.r);
    }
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

  const currentRegion = getRegionForHex(playerPosition.q, playerPosition.r);
  const currentNode = getNodeAt(playerPosition.q, playerPosition.r);
  const exploredCount = revealedHexes.length;
  const totalHexes = GRID_SIZE * GRID_SIZE;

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
                <CardTitle className="font-medieval text-amber-100 flex items-center gap-2">
                  <Tent className="w-5 h-5" />
                  Bunny Berry Hills - Exploration
                </CardTitle>
                {currentRegion && (
                  <CardDescription className="text-amber-200/70">
                    Current Location: {currentRegion.name}
                  </CardDescription>
                )}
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
                    onClick={handleCanvasClick}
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
                
                <div className="mt-4 text-sm text-amber-200/70">
                  <p>Click adjacent hexes (highlighted in green) to move. Dark hexes are unexplored - fog of war lifts as you explore!</p>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="space-y-4">
            {currentNode && (
              <Card className="bg-emerald-900/40 border-emerald-500/40">
                <CardHeader className="pb-2">
                  <CardTitle className="font-medieval text-emerald-100 text-lg flex items-center gap-2">
                    <Pickaxe className="w-5 h-5" />
                    Resource Node
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-emerald-200 capitalize mb-3">{currentNode.material_id?.replace(/-/g, ' ')}</p>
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

            <Card className="bg-stone-800/90 border-amber-600/40">
              <CardHeader className="pb-2">
                <CardTitle className="font-medieval text-amber-100 text-lg">Legend</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 rounded-full bg-gradient-to-br from-blue-400 to-blue-800 border-2 border-yellow-400" />
                  <span className="text-amber-200">Your Character</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-lg">⛺</span>
                  <span className="text-amber-200">Camp (Safe Zone)</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-lg">💎</span>
                  <span className="text-amber-200">Resource Node</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 rounded bg-green-500/30 border border-green-500/60" />
                  <span className="text-amber-200">Movement Range</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 rounded bg-stone-800 border border-stone-600" />
                  <span className="text-amber-200">Unexplored (Fog)</span>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      <Dialog open={!!gatheringNode} onOpenChange={(open) => !open && setGatheringNode(null)}>
        <DialogContent className="bg-stone-800 border-amber-600/50 max-w-md">
          <DialogHeader>
            <DialogTitle className="font-medieval text-amber-100 flex items-center gap-2">
              <Pickaxe className="w-5 h-5 text-emerald-400" />
              Gathering: {gatheringNode?.material_id?.replace(/-/g, ' ')}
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
                    +{gatherResult.quantity} {gatheringNode?.material_id?.replace(/-/g, ' ')}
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

      <Dialog open={!!combatEncounter} onOpenChange={(open) => !open && setCombatEncounter(null)}>
        <DialogContent className="bg-stone-800 border-red-600/50 max-w-md">
          <DialogHeader>
            <DialogTitle className="font-medieval text-red-100 flex items-center gap-2">
              <Swords className="w-5 h-5 text-red-400" />
              Encounter!
            </DialogTitle>
            <DialogDescription className="text-amber-200/70">
              You've stumbled upon hostile creatures!
            </DialogDescription>
          </DialogHeader>
          
          {combatEncounter && (
            <div className="bg-red-900/30 rounded-lg p-4">
              <div className="flex items-center gap-3">
                <Skull className="w-8 h-8 text-red-400" />
                <div>
                  <p className="text-red-100 font-medium">{combatEncounter.monsterName}</p>
                  <p className="text-red-200/70 text-sm">CR {combatEncounter.cr}</p>
                </div>
              </div>
            </div>
          )}
          
          <DialogFooter>
            <Button
              onClick={() => setCombatEncounter(null)}
              className="bg-red-600 hover:bg-red-500"
            >
              <Swords className="w-4 h-4 mr-2" />
              Fight! (Coming Soon)
            </Button>
            <Button
              variant="outline"
              onClick={() => setCombatEncounter(null)}
              className="border-amber-600/50 text-amber-200"
            >
              Flee
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
