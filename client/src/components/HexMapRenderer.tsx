import { useRef, useEffect, useState, useCallback } from 'react';
import type { HexCell, MapZone, TerrainType, ObjectType } from '@shared/mapEngine';
import { hexToPixel, hexKey, getHexNeighbors, hexDistance } from '@shared/mapEngine';

const TERRAIN_COLORS: Record<TerrainType, string> = {
  grass: '#4a7c59',
  dirt: '#8b7355',
  stone: '#6b6b6b',
  water: '#3d7ea6',
  deep_water: '#1e4a6e',
  cave_floor: '#3d3d3d',
  dungeon_floor: '#2d2d2d',
  mud: '#5c4a3d',
  sand: '#d4b896',
  snow: '#e8e8e8',
};

interface ObjectStyle {
  type: 'tree' | 'rock' | 'structure' | 'item' | 'decoration';
  color: string;
  secondaryColor?: string;
  size: number;
}

const OBJECT_STYLES: Partial<Record<ObjectType, ObjectStyle>> = {
  tree_oak: { type: 'tree', color: '#2d5a27', secondaryColor: '#8b4513', size: 0.8 },
  tree_pine: { type: 'tree', color: '#1a4a1a', secondaryColor: '#5c4033', size: 0.7 },
  tree_dead: { type: 'tree', color: '#5c4033', secondaryColor: '#3d2817', size: 0.6 },
  boulder: { type: 'rock', color: '#6b6b6b', secondaryColor: '#4a4a4a', size: 0.6 },
  rock_large: { type: 'rock', color: '#7a7a7a', secondaryColor: '#5a5a5a', size: 0.5 },
  rock_small: { type: 'rock', color: '#8a8a8a', size: 0.3 },
  ruins_pillar: { type: 'structure', color: '#a0a0a0', secondaryColor: '#707070', size: 0.4 },
  ruins_wall: { type: 'structure', color: '#909090', secondaryColor: '#606060', size: 0.5 },
  ruins_archway: { type: 'structure', color: '#b0b0b0', size: 0.6 },
  cave_stalagmite: { type: 'rock', color: '#5a5a5a', secondaryColor: '#3a3a3a', size: 0.5 },
  cave_crystal: { type: 'item', color: '#9966cc', secondaryColor: '#cc99ff', size: 0.4 },
  chest: { type: 'item', color: '#cd853f', secondaryColor: '#ffd700', size: 0.4 },
  bridge: { type: 'structure', color: '#8b7355', size: 0.9 },
  campfire: { type: 'decoration', color: '#ff6600', secondaryColor: '#ffcc00', size: 0.4 },
  bush: { type: 'decoration', color: '#3a6b35', size: 0.35 },
  tent: { type: 'structure', color: '#d2b48c', secondaryColor: '#8b4513', size: 0.6 },
  well: { type: 'structure', color: '#808080', secondaryColor: '#4169e1', size: 0.45 },
  signpost: { type: 'decoration', color: '#8b4513', size: 0.3 },
  shrine: { type: 'structure', color: '#daa520', secondaryColor: '#ffffff', size: 0.5 },
};

interface Position {
  q: number;
  r: number;
}

interface Entity {
  id: string;
  name: string;
  position: Position;
  type: 'player' | 'companion' | 'enemy' | 'npc';
  hp?: number;
  maxHp?: number;
}

interface HexMapRendererProps {
  zone: MapZone;
  playerPosition: Position;
  entities: Entity[];
  visibleHexes: Set<string>;
  selectedHex?: Position | null;
  highlightedHexes?: Set<string>;
  hexSize?: number;
  onHexClick?: (q: number, r: number) => void;
  onHexHover?: (q: number, r: number | null) => void;
}

export function HexMapRenderer({
  zone,
  playerPosition,
  entities,
  visibleHexes,
  selectedHex,
  highlightedHexes = new Set(),
  hexSize = 48,
  onHexClick,
  onHexHover,
}: HexMapRendererProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [camera, setCamera] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [hoveredHex, setHoveredHex] = useState<Position | null>(null);
  
  const drawObject = useCallback((ctx: CanvasRenderingContext2D, x: number, y: number, object: ObjectType, size: number) => {
    const style = OBJECT_STYLES[object];
    if (!style) return;
    
    const radius = size * style.size;
    
    ctx.save();
    
    switch (style.type) {
      case 'tree':
        ctx.fillStyle = style.secondaryColor || '#5c4033';
        ctx.fillRect(x - radius * 0.15, y, radius * 0.3, radius * 0.6);
        
        ctx.beginPath();
        ctx.arc(x, y - radius * 0.2, radius * 0.7, 0, Math.PI * 2);
        ctx.fillStyle = style.color;
        ctx.fill();
        
        ctx.beginPath();
        ctx.arc(x - radius * 0.3, y - radius * 0.1, radius * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x + radius * 0.3, y - radius * 0.1, radius * 0.4, 0, Math.PI * 2);
        ctx.fill();
        break;
        
      case 'rock':
        ctx.beginPath();
        ctx.ellipse(x, y + radius * 0.1, radius * 0.8, radius * 0.5, 0, 0, Math.PI * 2);
        ctx.fillStyle = style.color;
        ctx.fill();
        if (style.secondaryColor) {
          ctx.beginPath();
          ctx.ellipse(x - radius * 0.2, y - radius * 0.1, radius * 0.3, radius * 0.25, 0.3, 0, Math.PI * 2);
          ctx.fillStyle = style.secondaryColor;
          ctx.fill();
        }
        break;
        
      case 'structure':
        ctx.fillStyle = style.color;
        ctx.fillRect(x - radius * 0.4, y - radius * 0.6, radius * 0.8, radius * 1.2);
        if (style.secondaryColor) {
          ctx.fillStyle = style.secondaryColor;
          ctx.fillRect(x - radius * 0.35, y - radius * 0.5, radius * 0.7, radius * 0.15);
        }
        break;
        
      case 'item':
        ctx.beginPath();
        ctx.roundRect(x - radius * 0.5, y - radius * 0.3, radius, radius * 0.6, radius * 0.1);
        ctx.fillStyle = style.color;
        ctx.fill();
        if (style.secondaryColor) {
          ctx.beginPath();
          ctx.arc(x, y, radius * 0.15, 0, Math.PI * 2);
          ctx.fillStyle = style.secondaryColor;
          ctx.fill();
        }
        break;
        
      case 'decoration':
        if (object === 'campfire') {
          ctx.beginPath();
          ctx.arc(x, y, radius * 0.5, 0, Math.PI * 2);
          ctx.fillStyle = style.secondaryColor || '#ffcc00';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(x, y - radius * 0.2, radius * 0.3, 0, Math.PI * 2);
          ctx.fillStyle = style.color;
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(x, y, radius * 0.5, 0, Math.PI * 2);
          ctx.fillStyle = style.color;
          ctx.fill();
        }
        break;
    }
    
    ctx.restore();
  }, []);
  
  useEffect(() => {
    const playerPixel = hexToPixel(playerPosition.q, playerPosition.r, hexSize);
    const canvas = canvasRef.current;
    if (canvas) {
      setCamera({
        x: playerPixel.x - canvas.width / 2 / zoom,
        y: playerPixel.y - canvas.height / 2 / zoom,
      });
    }
  }, [playerPosition, hexSize, zoom]);
  
  const getHexCorners = useCallback((centerX: number, centerY: number, size: number) => {
    const corners: { x: number; y: number }[] = [];
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 3) * i;
      corners.push({
        x: centerX + size * Math.cos(angle),
        y: centerY + size * Math.sin(angle),
      });
    }
    return corners;
  }, []);
  
  const pixelToHex = useCallback((px: number, py: number): Position => {
    const worldX = px / zoom + camera.x;
    const worldY = py / zoom + camera.y;
    
    const q = (2/3 * worldX) / hexSize;
    const r = (-1/3 * worldX + Math.sqrt(3)/3 * worldY) / hexSize;
    
    return { q: Math.round(q), r: Math.round(r) };
  }, [camera, zoom, hexSize]);
  
  const render = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.scale(zoom, zoom);
    ctx.translate(-camera.x, -camera.y);
    
    const viewLeft = camera.x - hexSize * 2;
    const viewRight = camera.x + canvas.width / zoom + hexSize * 2;
    const viewTop = camera.y - hexSize * 2;
    const viewBottom = camera.y + canvas.height / zoom + hexSize * 2;
    
    const hexesToRender: { hex: HexCell; x: number; y: number }[] = [];
    
    for (const [key, hex] of Array.from(zone.hexes.entries())) {
      const { x, y } = hexToPixel(hex.q, hex.r, hexSize);
      
      if (x < viewLeft || x > viewRight || y < viewTop || y > viewBottom) continue;
      
      hexesToRender.push({ hex, x, y });
    }
    
    hexesToRender.sort((a, b) => a.y - b.y);
    
    for (const { hex, x, y } of hexesToRender) {
      const hexKeyStr = hexKey(hex.q, hex.r);
      const isVisible = visibleHexes.has(hexKeyStr);
      const isRevealed = hex.revealed || isVisible;
      
      if (!isRevealed) {
        const corners = getHexCorners(x, y, hexSize);
        ctx.beginPath();
        ctx.moveTo(corners[0].x, corners[0].y);
        for (let i = 1; i < corners.length; i++) {
          ctx.lineTo(corners[i].x, corners[i].y);
        }
        ctx.closePath();
        ctx.fillStyle = '#1a1a2e';
        ctx.fill();
        ctx.strokeStyle = '#0d0d1a';
        ctx.lineWidth = 1;
        ctx.stroke();
        continue;
      }
      
      const corners = getHexCorners(x, y, hexSize);
      
      ctx.beginPath();
      ctx.moveTo(corners[0].x, corners[0].y);
      for (let i = 1; i < corners.length; i++) {
        ctx.lineTo(corners[i].x, corners[i].y);
      }
      ctx.closePath();
      
      ctx.fillStyle = TERRAIN_COLORS[hex.terrain] || '#4a7c59';
      ctx.fill();
      
      if (hex.isRoad) {
        ctx.fillStyle = 'rgba(139, 119, 101, 0.5)';
        ctx.fill();
      }
      
      ctx.beginPath();
      ctx.moveTo(corners[0].x, corners[0].y);
      for (let i = 1; i < corners.length; i++) {
        ctx.lineTo(corners[i].x, corners[i].y);
      }
      ctx.closePath();
      
      const isSelected = selectedHex && selectedHex.q === hex.q && selectedHex.r === hex.r;
      const isHighlighted = highlightedHexes.has(hexKeyStr);
      const isHovered = hoveredHex && hoveredHex.q === hex.q && hoveredHex.r === hex.r;
      
      if (isSelected) {
        ctx.strokeStyle = '#ffd700';
        ctx.lineWidth = 3;
      } else if (isHighlighted) {
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 2;
      } else if (isHovered) {
        ctx.strokeStyle = '#60a5fa';
        ctx.lineWidth = 2;
      } else {
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.lineWidth = 1;
      }
      ctx.stroke();
      
      if (hex.object && hex.object !== 'none') {
        drawObject(ctx, x, y, hex.object, hexSize);
      }
      
      if (!isVisible && isRevealed) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(corners[0].x, corners[0].y);
        for (let i = 1; i < corners.length; i++) {
          ctx.lineTo(corners[i].x, corners[i].y);
        }
        ctx.closePath();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.fill();
        ctx.restore();
      }
    }
    
    for (const entity of entities) {
      const { x, y } = hexToPixel(entity.position.q, entity.position.r, hexSize);
      const entityHexKey = hexKey(entity.position.q, entity.position.r);
      
      if (!visibleHexes.has(entityHexKey)) continue;
      
      const radius = hexSize * 0.4;
      
      ctx.beginPath();
      ctx.arc(x, y, radius + 2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.fill();
      
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      
      switch (entity.type) {
        case 'player':
          ctx.fillStyle = '#3b82f6';
          break;
        case 'companion':
          ctx.fillStyle = '#22c55e';
          break;
        case 'enemy':
          ctx.fillStyle = '#ef4444';
          break;
        case 'npc':
          ctx.fillStyle = '#a855f7';
          break;
        default:
          ctx.fillStyle = '#6b7280';
      }
      ctx.fill();
      
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
      
      if (entity.hp !== undefined && entity.maxHp !== undefined) {
        const hpBarWidth = hexSize * 0.8;
        const hpBarHeight = 6;
        const hpPercent = entity.hp / entity.maxHp;
        
        ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
        ctx.fillRect(x - hpBarWidth/2, y - radius - 12, hpBarWidth, hpBarHeight);
        
        ctx.fillStyle = hpPercent > 0.5 ? '#22c55e' : hpPercent > 0.25 ? '#eab308' : '#ef4444';
        ctx.fillRect(x - hpBarWidth/2, y - radius - 12, hpBarWidth * hpPercent, hpBarHeight);
      }
      
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.fillText(entity.name.charAt(0), x, y + 4);
    }
    
    ctx.restore();
    
    drawMinimap(ctx, canvas.width, canvas.height);
  }, [zone, camera, zoom, hexSize, visibleHexes, selectedHex, highlightedHexes, hoveredHex, entities, getHexCorners, drawObject]);
  
  const drawMinimap = useCallback((ctx: CanvasRenderingContext2D, canvasWidth: number, canvasHeight: number) => {
    const minimapSize = 150;
    const minimapPadding = 10;
    const minimapX = canvasWidth - minimapSize - minimapPadding;
    const minimapY = minimapPadding;
    
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillRect(minimapX, minimapY, minimapSize, minimapSize);
    ctx.strokeStyle = '#8b7355';
    ctx.lineWidth = 2;
    ctx.strokeRect(minimapX, minimapY, minimapSize, minimapSize);
    
    const scaleX = minimapSize / (zone.width * hexSize * 1.5);
    const scaleY = minimapSize / (zone.height * hexSize * Math.sqrt(3));
    const scale = Math.min(scaleX, scaleY) * 0.8;
    
    for (const [, hex] of Array.from(zone.hexes.entries())) {
      if (!hex.revealed && !visibleHexes.has(hexKey(hex.q, hex.r))) continue;
      
      const { x: hx, y: hy } = hexToPixel(hex.q, hex.r, hexSize);
      const mx = minimapX + (hx * scale) + minimapSize * 0.1;
      const my = minimapY + (hy * scale) + minimapSize * 0.1;
      
      ctx.fillStyle = getTerrainColor(hex.terrain);
      ctx.fillRect(mx, my, 3, 3);
    }
    
    const { x: px, y: py } = hexToPixel(playerPosition.q, playerPosition.r, hexSize);
    const playerMx = minimapX + (px * scale) + minimapSize * 0.1;
    const playerMy = minimapY + (py * scale) + minimapSize * 0.1;
    
    ctx.fillStyle = '#3b82f6';
    ctx.beginPath();
    ctx.arc(playerMx, playerMy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    ctx.stroke();
  }, [zone, hexSize, playerPosition, visibleHexes]);
  
  useEffect(() => {
    render();
  }, [render]);
  
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    
    const resizeObserver = new ResizeObserver(() => {
      canvas.width = container.clientWidth;
      canvas.height = container.clientHeight;
      render();
    });
    
    resizeObserver.observe(container);
    canvas.width = container.clientWidth;
    canvas.height = container.clientHeight;
    
    return () => resizeObserver.disconnect();
  }, [render]);
  
  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button === 0) {
      setIsDragging(true);
      setDragStart({ x: e.clientX, y: e.clientY });
    }
  };
  
  const handleMouseMove = (e: React.MouseEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    const hex = pixelToHex(x, y);
    setHoveredHex(hex);
    onHexHover?.(hex.q, hex.r);
    
    if (isDragging) {
      const dx = (e.clientX - dragStart.x) / zoom;
      const dy = (e.clientY - dragStart.y) / zoom;
      setCamera(prev => ({ x: prev.x - dx, y: prev.y - dy }));
      setDragStart({ x: e.clientX, y: e.clientY });
    }
  };
  
  const handleMouseUp = (e: React.MouseEvent) => {
    if (isDragging) {
      setIsDragging(false);
      
      const dx = Math.abs(e.clientX - dragStart.x);
      const dy = Math.abs(e.clientY - dragStart.y);
      
      if (dx < 5 && dy < 5) {
        const canvas = canvasRef.current;
        if (canvas) {
          const rect = canvas.getBoundingClientRect();
          const x = e.clientX - rect.left;
          const y = e.clientY - rect.top;
          const hex = pixelToHex(x, y);
          onHexClick?.(hex.q, hex.r);
        }
      }
    }
  };
  
  const handleMouseLeave = () => {
    setIsDragging(false);
    setHoveredHex(null);
    onHexHover?.(0, null);
  };
  
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    setZoom(prev => Math.min(2, Math.max(0.3, prev * delta)));
  };
  
  return (
    <div 
      ref={containerRef}
      className="w-full h-full relative overflow-hidden bg-gray-900"
      data-testid="hex-map-container"
    >
      <canvas
        ref={canvasRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseLeave}
        onWheel={handleWheel}
        data-testid="hex-map-canvas"
      />
      
      <div className="absolute bottom-4 left-4 bg-black/70 text-white px-3 py-2 rounded text-sm">
        <div>Position: ({playerPosition.q}, {playerPosition.r})</div>
        <div>Zoom: {(zoom * 100).toFixed(0)}%</div>
        {hoveredHex && (
          <div>Hover: ({hoveredHex.q}, {hoveredHex.r})</div>
        )}
      </div>
      
      <div className="absolute bottom-4 right-4 flex gap-2">
        <button
          className="bg-black/70 text-white w-10 h-10 rounded hover:bg-black/90 text-xl"
          onClick={() => setZoom(prev => Math.min(2, prev * 1.2))}
          data-testid="zoom-in-button"
        >
          +
        </button>
        <button
          className="bg-black/70 text-white w-10 h-10 rounded hover:bg-black/90 text-xl"
          onClick={() => setZoom(prev => Math.max(0.3, prev * 0.8))}
          data-testid="zoom-out-button"
        >
          -
        </button>
        <button
          className="bg-black/70 text-white px-4 h-10 rounded hover:bg-black/90 text-sm"
          onClick={() => {
            const playerPixel = hexToPixel(playerPosition.q, playerPosition.r, hexSize);
            const canvas = canvasRef.current;
            if (canvas) {
              setCamera({
                x: playerPixel.x - canvas.width / 2 / zoom,
                y: playerPixel.y - canvas.height / 2 / zoom,
              });
            }
          }}
          data-testid="center-player-button"
        >
          Center
        </button>
      </div>
    </div>
  );
}

function getTerrainColor(terrain: TerrainType): string {
  switch (terrain) {
    case 'grass': return '#4ade80';
    case 'dirt': return '#a1887f';
    case 'stone': return '#9e9e9e';
    case 'water': return '#60a5fa';
    case 'deep_water': return '#3b82f6';
    case 'cave_floor': return '#455a64';
    case 'dungeon_floor': return '#5d4037';
    case 'mud': return '#6d4c41';
    case 'sand': return '#ffd54f';
    case 'snow': return '#e0e0e0';
    default: return '#666666';
  }
}

export default HexMapRenderer;
