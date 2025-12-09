import { useMemo } from 'react';
import {
  MapPin,
  Compass,
  Eye,
  Skull,
  Star,
  ChevronUp
} from 'lucide-react';
import type { MapZone, HexCell } from '@shared/mapEngine';

interface MinimapProps {
  zone: MapZone | null;
  playerPosition: { q: number; r: number };
  revealedHexes: Set<string>;
  enemies?: Array<{ id: string; position?: { q: number; r: number } | null }>;
  pointsOfInterest?: Array<{ position: { q: number; r: number }; type: string; name: string }>;
  size?: 'small' | 'medium' | 'large';
}

const TERRAIN_COLORS: Record<string, string> = {
  forest: '#1a4d1a',
  dense_forest: '#0d330d',
  clearing: '#4a7c4a',
  grassland: '#5a8f5a',
  hills: '#8b7355',
  rocky: '#6b6b6b',
  mountains: '#4a4a4a',
  swamp: '#3d5c3d',
  water: '#2e5a8c',
  road: '#8b7355',
  ruins: '#5a4a3a',
  cave: '#2a2a2a',
  village: '#7a6a5a',
  camp: '#6a5a4a',
  shrine: '#6a5a8a',
  dungeon: '#1a1a1a'
};

function hexKey(q: number, r: number): string {
  return `${q},${r}`;
}

export function Minimap({ 
  zone, 
  playerPosition, 
  revealedHexes, 
  enemies = [],
  pointsOfInterest = [],
  size = 'medium' 
}: MinimapProps) {
  if (!zone || !zone.hexes || revealedHexes.size === 0) {
    return null;
  }
  
  const sizeConfig = {
    small: { containerSize: 120, hexSize: 4, padding: 8 },
    medium: { containerSize: 160, hexSize: 5, padding: 10 },
    large: { containerSize: 200, hexSize: 6, padding: 12 }
  };
  
  const config = sizeConfig[size];
  
  const { hexagons, bounds } = useMemo(() => {
    const hexList: Array<{ q: number; r: number; hex: HexCell; isRevealed: boolean }> = [];
    let minQ = Infinity, maxQ = -Infinity, minR = Infinity, maxR = -Infinity;
    
    zone.hexes.forEach((hex, key) => {
      const [qStr, rStr] = key.split(',');
      const q = parseInt(qStr);
      const r = parseInt(rStr);
      
      minQ = Math.min(minQ, q);
      maxQ = Math.max(maxQ, q);
      minR = Math.min(minR, r);
      maxR = Math.max(maxR, r);
      
      hexList.push({
        q,
        r,
        hex,
        isRevealed: revealedHexes.has(key)
      });
    });
    
    return {
      hexagons: hexList,
      bounds: { minQ, maxQ, minR, maxR }
    };
  }, [zone, revealedHexes]);
  
  const hexToPixel = (q: number, r: number) => {
    const size = config.hexSize;
    const centerQ = (bounds.minQ + bounds.maxQ) / 2;
    const centerR = (bounds.minR + bounds.maxR) / 2;
    
    const offsetQ = q - centerQ;
    const offsetR = r - centerR;
    
    const x = size * (3/2 * offsetQ);
    const y = size * (Math.sqrt(3)/2 * offsetQ + Math.sqrt(3) * offsetR);
    
    return {
      x: config.containerSize / 2 + x,
      y: config.containerSize / 2 + y
    };
  };
  
  const playerPixel = hexToPixel(playerPosition.q, playerPosition.r);
  
  const enemyPositions = enemies
    .filter(e => e.position && revealedHexes.has(hexKey(e.position.q, e.position.r)))
    .map(e => ({
      id: e.id,
      ...hexToPixel(e.position!.q, e.position!.r)
    }));
  
  const poiPositions = pointsOfInterest
    .filter(poi => revealedHexes.has(hexKey(poi.position.q, poi.position.r)))
    .map(poi => ({
      name: poi.name,
      type: poi.type,
      ...hexToPixel(poi.position.q, poi.position.r)
    }));
  
  return (
    <div 
      className="absolute top-20 right-4 z-40 pointer-events-auto"
      data-testid="minimap"
    >
      <div className="relative">
        <div className="absolute inset-0 bg-gradient-to-b from-black/80 via-stone-900/90 to-black/80 rounded-xl backdrop-blur-md" />
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI0MCIgaGVpZ2h0PSI0MCI+CjxwYXR0ZXJuIGlkPSJwIiB3aWR0aD0iNDAiIGhlaWdodD0iNDAiIHBhdHRlcm5Vbml0cz0idXNlclNwYWNlT25Vc2UiPgo8cGF0aCBkPSJNMjAgMCBMNDAgMjAgTDIwIDQwIEwwIDIwIFoiIGZpbGw9Im5vbmUiIHN0cm9rZT0icmdiYSgyNTUsMjU1LDI1NSwwLjAyKSIgc3Ryb2tlLXdpZHRoPSIxIi8+CjwvcGF0dGVybj4KPHJlY3Qgd2lkdGg9IjEwMCUiIGhlaWdodD0iMTAwJSIgZmlsbD0idXJsKCNwKSIvPgo8L3N2Zz4=')] opacity-50 rounded-xl" />
        <div className="absolute inset-[1px] rounded-xl border border-amber-700/30" />
        
        <div className="absolute top-0 left-0 w-5 h-5">
          <svg viewBox="0 0 20 20" className="w-full h-full text-amber-600/50">
            <path d="M0 0 L20 0 L20 4 L4 4 L4 20 L0 20 Z" fill="currentColor" />
          </svg>
        </div>
        <div className="absolute top-0 right-0 w-5 h-5">
          <svg viewBox="0 0 20 20" className="w-full h-full text-amber-600/50">
            <path d="M20 0 L0 0 L0 4 L16 4 L16 20 L20 20 Z" fill="currentColor" />
          </svg>
        </div>
        <div className="absolute bottom-0 left-0 w-5 h-5">
          <svg viewBox="0 0 20 20" className="w-full h-full text-amber-600/50">
            <path d="M0 20 L20 20 L20 16 L4 16 L4 0 L0 0 Z" fill="currentColor" />
          </svg>
        </div>
        <div className="absolute bottom-0 right-0 w-5 h-5">
          <svg viewBox="0 0 20 20" className="w-full h-full text-amber-600/50">
            <path d="M20 20 L0 20 L0 16 L16 16 L16 0 L20 0 Z" fill="currentColor" />
          </svg>
        </div>
        
        <div className="relative p-2">
          <div className="flex items-center justify-between mb-1 px-1">
            <div className="flex items-center gap-1">
              <Compass className="w-3 h-3 text-amber-400" />
              <span className="text-[10px] font-medium text-amber-300 uppercase tracking-wider">Map</span>
            </div>
            <span className="text-[9px] text-amber-400/60">{zone.name}</span>
          </div>
          
          <div 
            className="relative bg-black/50 rounded-lg overflow-hidden border border-stone-700/50"
            style={{ width: config.containerSize, height: config.containerSize }}
          >
            <svg 
              width={config.containerSize} 
              height={config.containerSize}
              className="absolute inset-0"
            >
              <defs>
                <filter id="minimap-glow">
                  <feGaussianBlur stdDeviation="1.5" result="coloredBlur"/>
                  <feMerge>
                    <feMergeNode in="coloredBlur"/>
                    <feMergeNode in="SourceGraphic"/>
                  </feMerge>
                </filter>
              </defs>
              
              {hexagons.map(({ q, r, hex, isRevealed }) => {
                const { x, y } = hexToPixel(q, r);
                const color = isRevealed 
                  ? TERRAIN_COLORS[hex.terrain] || '#3a3a3a'
                  : '#1a1a1a';
                
                return (
                  <circle
                    key={`${q},${r}`}
                    cx={x}
                    cy={y}
                    r={config.hexSize * 0.8}
                    fill={color}
                    stroke={isRevealed ? 'rgba(255,255,255,0.1)' : 'none'}
                    strokeWidth={0.5}
                  />
                );
              })}
              
              {poiPositions.map((poi, idx) => (
                <g key={`poi-${idx}`}>
                  <circle
                    cx={poi.x}
                    cy={poi.y}
                    r={config.hexSize * 1.2}
                    fill="rgba(168,85,247,0.3)"
                    stroke="#a855f7"
                    strokeWidth={1}
                  />
                  <Star
                    x={poi.x - 4}
                    y={poi.y - 4}
                    size={8}
                    className="text-purple-400"
                  />
                </g>
              ))}
              
              {enemyPositions.map((enemy) => (
                <g key={enemy.id}>
                  <circle
                    cx={enemy.x}
                    cy={enemy.y}
                    r={config.hexSize * 1.2}
                    fill="rgba(239,68,68,0.4)"
                    stroke="#ef4444"
                    strokeWidth={1}
                    className="animate-pulse"
                  />
                </g>
              ))}
              
              <g filter="url(#minimap-glow)">
                <circle
                  cx={playerPixel.x}
                  cy={playerPixel.y}
                  r={config.hexSize * 1.5}
                  fill="rgba(59,130,246,0.3)"
                  stroke="#3b82f6"
                  strokeWidth={1.5}
                />
                <circle
                  cx={playerPixel.x}
                  cy={playerPixel.y}
                  r={config.hexSize * 0.8}
                  fill="#3b82f6"
                />
              </g>
            </svg>
            
            <div className="absolute top-1 left-1/2 -translate-x-1/2">
              <ChevronUp className="w-3 h-3 text-amber-400/60" />
            </div>
          </div>
          
          <div className="flex items-center justify-between mt-1 px-1">
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-0.5">
                <div className="w-2 h-2 rounded-full bg-blue-500" />
                <span className="text-[8px] text-gray-400">You</span>
              </div>
              {enemies.length > 0 && (
                <div className="flex items-center gap-0.5">
                  <div className="w-2 h-2 rounded-full bg-red-500" />
                  <span className="text-[8px] text-gray-400">{enemies.length}</span>
                </div>
              )}
            </div>
            <div className="flex items-center gap-0.5">
              <Eye className="w-2.5 h-2.5 text-gray-500" />
              <span className="text-[8px] text-gray-500">{revealedHexes.size}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Minimap;
