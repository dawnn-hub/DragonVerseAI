import { useState, useEffect, useMemo } from "react";
import { useParams, useLocation } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowLeft,
  MapPin,
  Compass,
  Gem,
  TreePine,
  Flower2,
  Shell,
  Mountain,
  Droplets,
  Leaf,
  Diamond,
  Tent,
  Loader2,
  Footprints,
  Package,
  Clock,
  type LucideIcon
} from "lucide-react";
import { BUNNY_BERRY_HILLS, BUNNY_BERRY_REGIONS, getRegionForHex, isCampHex, type TradeRegionData } from "@shared/tradeZones";
import { getMaterialBySlug } from "@shared/craftingMaterials";
import bunnyHillsBackground from "@assets/generated_images/bunny_hills_with_blacksmith.png";

const HEX_SIZE = 28;
const GRID_SIZE = BUNNY_BERRY_HILLS.gridSize;

const REGION_COLORS: Record<string, string> = {
  "berry-burrows": "#8B4513",
  "berry-meadows": "#90EE90",
  "bunny-warrens": "#DEB887",
  "timber-thickets": "#228B22",
  "crystal-caves": "#87CEEB",
  "pottery-pits": "#CD853F",
  "forge-foothills": "#B22222",
  "weavers-weald": "#DDA0DD",
  "tinkers-tarns": "#4682B4"
};

const REGION_ICONS: Record<string, LucideIcon> = {
  "berry-burrows": Tent,
  "berry-meadows": Flower2,
  "bunny-warrens": Shell,
  "timber-thickets": TreePine,
  "crystal-caves": Diamond,
  "pottery-pits": Droplets,
  "forge-foothills": Mountain,
  "weavers-weald": Leaf,
  "tinkers-tarns": Droplets
};

function hexToPixel(q: number, r: number) {
  const offsetQ = q - 5.5;
  const offsetR = r - 5.5;
  const x = HEX_SIZE * (3/2 * offsetQ);
  const y = HEX_SIZE * (Math.sqrt(3)/2 * offsetQ + Math.sqrt(3) * offsetR);
  return { x: x + 300, y: y + 300 };
}

function getHexPath(cx: number, cy: number, size: number) {
  const points = [];
  for (let i = 0; i < 6; i++) {
    const angle = Math.PI / 180 * (60 * i - 30);
    points.push(`${cx + size * Math.cos(angle)},${cy + size * Math.sin(angle)}`);
  }
  return `M ${points.join(' L ')} Z`;
}

function hexDistance(a: { q: number; r: number }, b: { q: number; r: number }) {
  return (Math.abs(a.q - b.q) + Math.abs(a.q + a.r - b.q - b.r) + Math.abs(a.r - b.r)) / 2;
}

interface HexTile {
  q: number;
  r: number;
  regionSlug: string;
  revealed: boolean;
  hasNode: boolean;
  nodeMaterial?: string;
}

interface ZoneState {
  current_hex_q: number;
  current_hex_r: number;
  explored_hexes: Array<{ q: number; r: number }>;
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
  
  const [selectedHex, setSelectedHex] = useState<HexTile | null>(null);
  const [playerPosition, setPlayerPosition] = useState<{ q: number; r: number }>({ q: BUNNY_BERRY_HILLS.campHexQ, r: BUNNY_BERRY_HILLS.campHexR });
  const [isMoving, setIsMoving] = useState(false);

  const { data: character, isLoading: characterLoading } = useQuery({
    queryKey: [`/api/characters/${characterId}`],
    queryFn: () => getCharacter(characterId!),
    enabled: !!characterId
  });

  const { data: zoneState, isLoading: stateLoading } = useQuery({
    queryKey: [`/api/trade/characters/${characterId}/zone-state`],
    queryFn: async () => {
      const res = await fetch(`/api/trade/characters/${characterId}/zone-state`, { credentials: 'include' });
      if (!res.ok) return null;
      return res.json();
    },
    enabled: !!characterId
  });

  const { data: hexData } = useQuery({
    queryKey: [`/api/trade/characters/${characterId}/hexes`],
    queryFn: async () => {
      const res = await fetch(`/api/trade/characters/${characterId}/hexes`, { credentials: 'include' });
      if (!res.ok) return { hexes: [], currentPosition: { q: 5, r: 5 } };
      return res.json();
    },
    enabled: !!characterId
  });
  
  const hexMap = hexData?.hexes || [];

  const { data: materials } = useQuery({
    queryKey: [`/api/trade/characters/${characterId}/materials`],
    queryFn: async () => {
      const res = await fetch(`/api/trade/characters/${characterId}/materials`, { credentials: 'include' });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!characterId
  });

  useEffect(() => {
    if (zoneState) {
      setPlayerPosition({ 
        q: zoneState.current_hex_q || 5, 
        r: zoneState.current_hex_r || 5 
      });
    } else if (hexData?.currentPosition) {
      setPlayerPosition(hexData.currentPosition);
    }
  }, [zoneState, hexData]);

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
        queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/zone-state`] });
        
        if (data.newlyExplored) {
          toast({
            title: "New Area Explored!",
            description: `You discovered ${data.region?.name || 'unknown territory'}.`
          });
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
    mutationFn: async ({ hexQ, hexR, materialSlug }: { hexQ: number; hexR: number; materialSlug?: string }) => {
      const res = await fetch(`/api/trade/characters/${characterId}/gather`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ hexQ, hexR, materialSlug })
      });
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/materials`] });
      queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/hexes`] });
      
      toast({
        title: data.success ? "Gathering Success!" : "Gathering Failed",
        description: data.message,
        variant: data.success ? "default" : "destructive"
      });
    }
  });

  const generateMapHexes = useMemo(() => {
    const hexes: HexTile[] = [];
    for (let q = 1; q <= GRID_SIZE; q++) {
      for (let r = 1; r <= GRID_SIZE; r++) {
        const region = getRegionForHex(q, r);
        const revealedHex = hexMap?.find((h: any) => h.q === q && h.r === r);
        hexes.push({
          q,
          r,
          regionSlug: region?.slug || "berry-meadows",
          revealed: !!revealedHex,
          hasNode: revealedHex?.hasNode || false,
          nodeMaterial: revealedHex?.nodeMaterial
        });
      }
    }
    return hexes;
  }, [hexMap]);

  const handleHexClick = (hex: HexTile) => {
    const distance = hexDistance(playerPosition, { q: hex.q, r: hex.r });
    
    if (distance === 0) {
      setSelectedHex(hex);
      return;
    }
    
    if (distance === 1 && !isMoving) {
      setIsMoving(true);
      moveMutation.mutate({ targetQ: hex.q, targetR: hex.r });
    } else if (distance > 1) {
      toast({
        title: "Too Far",
        description: "You can only move to adjacent hexes. Move closer first!",
        variant: "destructive"
      });
    }
    
    setSelectedHex(hex);
  };

  const handleGather = () => {
    if (selectedHex && selectedHex.q === playerPosition.q && selectedHex.r === playerPosition.r) {
      gatherMutation.mutate({ 
        hexQ: selectedHex.q, 
        hexR: selectedHex.r,
        materialSlug: selectedHex.nodeMaterial 
      });
    }
  };

  if (characterLoading || stateLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center parchment-bg">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin text-amber-600 mx-auto mb-4" />
          <p className="text-amber-700">Loading Exploration...</p>
        </div>
      </div>
    );
  }

  if (!character) {
    return (
      <div className="min-h-screen flex items-center justify-center parchment-bg">
        <div className="text-amber-800">Character not found</div>
      </div>
    );
  }

  const currentRegionData = getRegionForHex(playerPosition.q, playerPosition.r);
  const currentRegion = currentRegionData?.slug || "berry-burrows";
  const RegionIcon = REGION_ICONS[currentRegion] || MapPin;

  return (
    <div className="min-h-screen relative">
      <div 
        className="fixed inset-0 z-0"
        style={{
          backgroundImage: `url(${bunnyHillsBackground})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center bottom',
          backgroundRepeat: 'no-repeat'
        }}
      />
      
      <div className="relative z-10 p-4">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-center justify-between mb-4">
            <Button
              variant="outline"
              onClick={() => setLocation(`/trade/${characterId}`)}
              className="bg-amber-100/90 hover:bg-amber-200"
              data-testid="button-back-to-trade"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Trade Skills
            </Button>
            
            <div className="flex items-center gap-4 bg-amber-100/90 rounded-lg px-4 py-2">
              <div className="flex items-center gap-2">
                <RegionIcon className="w-5 h-5 text-amber-700" />
                <span className="font-display text-amber-800">{currentRegionData?.name || 'Unknown'}</span>
              </div>
              <Badge className="bg-amber-600">
                ({playerPosition.q}, {playerPosition.r})
              </Badge>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
            <div className="lg:col-span-3">
              <Card className="parchment-light border-2 border-amber-200">
                <CardHeader className="pb-2">
                  <CardTitle className="font-display text-amber-800 flex items-center gap-2">
                    <Compass className="w-5 h-5" />
                    Exploration Map
                  </CardTitle>
                  <CardDescription>
                    Click adjacent hexes to move. Your character is shown as 🧙
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="relative w-full aspect-square max-w-[600px] mx-auto bg-amber-50/80 rounded-lg border border-amber-200 overflow-hidden">
                    <svg viewBox="0 0 600 600" className="w-full h-full">
                      <defs>
                        {Object.entries(REGION_COLORS).map(([slug, baseColor]) => (
                          <linearGradient key={`gradient-${slug}`} id={`explore-gradient-${slug}`} x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stopColor={baseColor} stopOpacity="1" />
                            <stop offset="50%" stopColor={baseColor} stopOpacity="0.85" />
                            <stop offset="100%" stopColor={baseColor} stopOpacity="0.95" />
                          </linearGradient>
                        ))}
                        <filter id="explore-fog">
                          <feGaussianBlur stdDeviation="2" />
                          <feColorMatrix type="matrix" values="0.3 0 0 0 0.2  0 0.3 0 0 0.2  0 0 0.3 0 0.2  0 0 0 0.7 0" />
                        </filter>
                      </defs>
                      
                      {generateMapHexes.map((hex) => {
                        const pos = hexToPixel(hex.q, hex.r);
                        const isSelected = selectedHex?.q === hex.q && selectedHex?.r === hex.r;
                        const isPlayer = playerPosition.q === hex.q && playerPosition.r === hex.r;
                        const distance = hexDistance(playerPosition, { q: hex.q, r: hex.r });
                        const isAdjacent = distance === 1;
                        
                        return (
                          <g
                            key={`${hex.q},${hex.r}`}
                            onClick={() => handleHexClick(hex)}
                            className={`cursor-pointer transition-transform ${isAdjacent ? 'hover:scale-105' : ''}`}
                            data-testid={`explore-hex-${hex.q}-${hex.r}`}
                          >
                            <path
                              d={getHexPath(pos.x, pos.y, HEX_SIZE - 2)}
                              fill={hex.revealed ? `url(#explore-gradient-${hex.regionSlug})` : "#555555"}
                              stroke={
                                isPlayer ? "#FFD700" :
                                isSelected ? "#FFA500" :
                                isAdjacent && hex.revealed ? "#90EE90" :
                                "#8B4513"
                              }
                              strokeWidth={isPlayer ? 4 : isSelected ? 3 : isAdjacent ? 2 : 1}
                              opacity={hex.revealed ? 1 : 0.5}
                              filter={hex.revealed ? undefined : "url(#explore-fog)"}
                            />
                            
                            {isPlayer && (
                              <text
                                x={pos.x}
                                y={pos.y + 5}
                                textAnchor="middle"
                                fontSize="20"
                              >
                                🧙
                              </text>
                            )}
                            
                            {hex.hasNode && hex.revealed && !isPlayer && (
                              <circle
                                cx={pos.x}
                                cy={pos.y}
                                r={8}
                                fill="#FFD700"
                                stroke="#8B4513"
                                strokeWidth={2}
                              />
                            )}
                            
                            {isCampHex(hex.q, hex.r) && !isPlayer && (
                              <text
                                x={pos.x}
                                y={pos.y + 5}
                                textAnchor="middle"
                                fontSize="16"
                              >
                                🏕️
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                  
                  <div className="mt-4 flex items-center justify-center gap-4 text-sm">
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 rounded border-2 border-yellow-500 bg-yellow-100" />
                      <span className="text-amber-700">Your Position</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 rounded border-2 border-green-400 bg-green-100" />
                      <span className="text-amber-700">Can Move</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 rounded-full bg-yellow-400 border border-amber-600" />
                      <span className="text-amber-700">Resource Node</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="space-y-4">
              <Card className="parchment-light border-2 border-amber-200">
                <CardHeader className="pb-2">
                  <CardTitle className="font-display text-amber-800 text-lg flex items-center gap-2">
                    <Footprints className="w-5 h-5" />
                    Current Location
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-center gap-2">
                    <RegionIcon className="w-5 h-5 text-amber-600" />
                    <span className="font-medium text-amber-800">{currentRegionData?.name || 'Unknown'}</span>
                  </div>
                  
                  <p className="text-sm text-amber-700">
                    {currentRegionData?.description?.slice(0, 100) || 'Unexplored territory.'}...
                  </p>
                  
                  {selectedHex && selectedHex.q === playerPosition.q && selectedHex.r === playerPosition.r && (
                    <div className="pt-2 border-t border-amber-200">
                      <Button
                        onClick={handleGather}
                        disabled={gatherMutation.isPending}
                        className="w-full bg-amber-600 hover:bg-amber-700"
                        data-testid="button-gather"
                      >
                        {gatherMutation.isPending ? (
                          <Loader2 className="w-4 h-4 animate-spin mr-2" />
                        ) : (
                          <Gem className="w-4 h-4 mr-2" />
                        )}
                        Gather Resources
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="parchment-light border-2 border-amber-200">
                <CardHeader className="pb-2">
                  <CardTitle className="font-display text-amber-800 text-lg flex items-center gap-2">
                    <Package className="w-5 h-5" />
                    Gathered Materials
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {materials && materials.length > 0 ? (
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {materials.map((item: any, idx: number) => {
                        const materialData = getMaterialBySlug(item.material_id);
                        return (
                          <div key={idx} className="flex justify-between items-center text-sm">
                            <span className="text-amber-800">{materialData?.name || item.material_id}</span>
                            <Badge variant="outline" className="bg-amber-50">
                              x{item.quantity}
                            </Badge>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-sm text-amber-600 italic">No materials gathered yet.</p>
                  )}
                </CardContent>
              </Card>

              <Card className="parchment-light border-2 border-amber-200">
                <CardHeader className="pb-2">
                  <CardTitle className="font-display text-amber-800 text-lg flex items-center gap-2">
                    <Clock className="w-5 h-5" />
                    Travel Time
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-amber-700">
                    Each hex takes approximately <strong>1 hour</strong> to traverse on foot.
                  </p>
                  <p className="text-xs text-amber-600 mt-2">
                    Stay alert for encounters while exploring!
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
