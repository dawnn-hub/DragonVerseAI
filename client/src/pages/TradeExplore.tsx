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
  ZoomOut
} from "lucide-react";
import { BUNNY_BERRY_REGIONS } from "@shared/tradeZones";
import { getMaterialsForRegion, type CraftingMaterialData } from "@shared/craftingMaterials";
import { BIOME_TILE_SETS, getTileForHex, OBSTACLE_TILES, CAMP_TILE, shouldBeObstacle } from "@/lib/biomeTiles";

const EXPLORE_GRID_SIZE = 30;
const BASE_HEX_SIZE = 40;
const CANVAS_WIDTH = 1200;
const CANVAS_HEIGHT = 900;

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
  const [camera, setCamera] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [hoverHex, setHoverHex] = useState<{ q: number; r: number } | null>(null);
  const [playerPosition, setPlayerPosition] = useState<{ q: number; r: number }>({ q: 15, r: 15 });
  const [isMoving, setIsMoving] = useState(false);
  const [playerImage, setPlayerImage] = useState<HTMLImageElement | null>(null);
  
  const [revealedHexes, setRevealedHexes] = useState<Set<string>>(new Set(['15,15']));
  const [materialNodes, setMaterialNodes] = useState<MaterialNode[]>([]);
  
  const [gatheringNode, setGatheringNode] = useState<MaterialNode | null>(null);
  const [gatherResult, setGatherResult] = useState<GatherResult | null>(null);
  const [isGathering, setIsGathering] = useState(false);
  
  const [combatEncounter, setCombatEncounter] = useState<any>(null);
  
  const [tileImages, setTileImages] = useState<Map<string, HTMLImageElement>>(new Map());
  const [tilesLoaded, setTilesLoaded] = useState(false);
  const [obstacleHexes, setObstacleHexes] = useState<Map<string, string>>(new Map());

  const { data: character, isLoading: characterLoading } = useQuery({
    queryKey: [`/api/characters/${characterId}`],
    queryFn: () => getCharacter(characterId!),
    enabled: !!characterId
  });

  const { data: hexData, isLoading: hexLoading } = useQuery({
    queryKey: [`/api/trade/characters/${characterId}/explore-hexes`, regionSlug],
    queryFn: async () => {
      const res = await fetch(`/api/trade/characters/${characterId}/explore-hexes?region=${regionSlug}`, { credentials: 'include' });
      if (!res.ok) return { hexes: [], currentPosition: { q: 15, r: 15 }, nodes: [] };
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

  useEffect(() => {
    if (hexData) {
      if (hexData.hexes && Array.isArray(hexData.hexes)) {
        const revealed = new Set<string>(hexData.hexes.map((h: any) => `${h.q},${h.r}`));
        revealed.add('15,15');
        setRevealedHexes(revealed);
      }
      if (hexData.currentPosition) {
        setPlayerPosition(hexData.currentPosition);
      }
      if (hexData.nodes && Array.isArray(hexData.nodes)) {
        setMaterialNodes(hexData.nodes);
      }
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
    const seed = regionSlug.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
    for (let q = 1; q <= EXPLORE_GRID_SIZE; q++) {
      for (let r = 1; r <= EXPLORE_GRID_SIZE; r++) {
        if (q === 15 && r === 15) continue;
        const result = shouldBeObstacle(q, r, seed);
        if (result.isObstacle && result.type) {
          obstacles.set(`${q},${r}`, result.type);
        }
      }
    }
    setObstacleHexes(obstacles);
  }, [regionSlug, tilesLoaded]);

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
        setPlayerPosition({ q: data.currentHex.q, r: data.currentHex.r });
        
        const newRevealed = new Set(revealedHexes);
        newRevealed.add(`${data.currentHex.q},${data.currentHex.r}`);
        
        for (let dq = -1; dq <= 1; dq++) {
          for (let dr = -1; dr <= 1; dr++) {
            if (Math.abs(dq + dr) <= 1) {
              const nq = data.currentHex.q + dq;
              const nr = data.currentHex.r + dr;
              if (nq >= 1 && nq <= EXPLORE_GRID_SIZE && nr >= 1 && nr <= EXPLORE_GRID_SIZE) {
                newRevealed.add(`${nq},${nr}`);
              }
            }
          }
        }
        setRevealedHexes(newRevealed);
        
        if (data.newlyExplored) {
          toast({
            title: "New Area Discovered!",
            description: `You explored deeper into ${region?.name || 'the region'}.`
          });
          
          const newNode = spawnMaterialNode(data.currentHex.q, data.currentHex.r);
          if (newNode) {
            setMaterialNodes(prev => [...prev, newNode]);
            toast({
              title: "Resource Found!",
              description: `You discovered ${newNode.material_name}!`
            });
          }
        }
        
        if (data.encounter) {
          setCombatEncounter(data.encounter);
        }
        
        queryClient.invalidateQueries({ queryKey: [`/api/trade/characters/${characterId}/explore-hexes`] });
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
    if (isMoving || isDragging) return;
    
    const dist = hexDistance(playerPosition, { q, r });
    const isObstacle = obstacleHexes.has(`${q},${r}`);
    
    if (dist === 0) {
      const node = getNodeAt(q, r);
      if (node) {
        setGatheringNode(node);
        setGatherResult(null);
      }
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
    
    if (dist === 1 && q >= 1 && q <= EXPLORE_GRID_SIZE && r >= 1 && r <= EXPLORE_GRID_SIZE) {
      setIsMoving(true);
      moveMutation.mutate({ targetQ: q, targetR: r });
    } else if (dist > 1) {
      toast({
        title: "Too Far",
        description: "You can only move to adjacent hexes. Click a neighboring tile.",
        variant: "destructive"
      });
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

    for (let q = 1; q <= EXPLORE_GRID_SIZE; q++) {
      for (let r = 1; r <= EXPLORE_GRID_SIZE; r++) {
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
          if (q === 15 && r === 15) {
            tileSrc = CAMP_TILE;
          } else if (isObstacle && obstacleType) {
            tileSrc = OBSTACLE_TILES[obstacleType as keyof typeof OBSTACLE_TILES] || getTileForHex(regionSlug, q, r);
          } else {
            tileSrc = getTileForHex(regionSlug, q, r);
          }
          
          const tileImg = tileImages.get(tileSrc);
          if (tileImg) {
            const imgSize = hexSize * 2.2;
            ctx.drawImage(tileImg, x - imgSize/2, y - imgSize/2, imgSize, imgSize);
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

        if (q === 15 && r === 15) {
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

        if (isObstacle && revealed && !(q === 15 && r === 15)) {
          ctx.save();
          ctx.font = `bold ${Math.floor(hexSize * 0.4)}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.shadowColor = 'rgba(0,0,0,0.6)';
          ctx.shadowBlur = 3;
          const obstacleIcon = obstacleType === 'rock' ? '🪨' : obstacleType === 'water' ? '💧' : '🌿';
          ctx.fillText(obstacleIcon, x, y);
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
    if (hex.q >= 1 && hex.q <= EXPLORE_GRID_SIZE && hex.r >= 1 && hex.r <= EXPLORE_GRID_SIZE) {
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
    if (hex.q >= 1 && hex.q <= EXPLORE_GRID_SIZE && hex.r >= 1 && hex.r <= EXPLORE_GRID_SIZE) {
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
  const totalHexes = EXPLORE_GRID_SIZE * EXPLORE_GRID_SIZE;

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
                  <p>Click adjacent hexes (highlighted in green) to move. Right-click drag to pan the map.</p>
                  <p>Zoom: {Math.round(zoom * 100)}%</p>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="space-y-4">
            <Card className="bg-stone-800/90 border-amber-600/40">
              <CardHeader className="pb-2">
                <CardTitle className="font-medieval text-amber-100 text-lg">
                  Available Materials
                </CardTitle>
                <CardDescription className="text-amber-200/70 text-xs">
                  Materials found in {region.name}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-1 max-h-32 overflow-y-auto">
                  {regionMaterials.slice(0, 8).map((mat) => (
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
                  ))}
                </div>
              </CardContent>
            </Card>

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
                  <div className="w-4 h-4 rounded" style={{ backgroundColor: biomeTexture.fog }} />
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
