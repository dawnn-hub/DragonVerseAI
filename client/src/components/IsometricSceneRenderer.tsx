import { useEffect, useRef, useCallback, useState } from 'react';
import * as PIXI from 'pixi.js';
import type { MapZone, BiomeType } from '@shared/mapEngine';

import snowyMountainBg from '@assets/generated_images/snowy_mountain_isometric_background.png';
import darkForestBg from '@assets/generated_images/dark_forest_isometric_background.png';
import ruinsBg from '@assets/generated_images/ancient_ruins_isometric_background.png';
import caveBg from '@assets/generated_images/underground_cave_isometric_background.png';
import plainsBg from '@assets/generated_images/plains_grassland_isometric_background.png';
import swampBg from '@assets/generated_images/swamp_bog_isometric_background.png';

const BIOME_BACKGROUNDS: Partial<Record<BiomeType, string>> = {
  mountain: snowyMountainBg,
  forest: darkForestBg,
  dense_forest: darkForestBg,
  ruins: ruinsBg,
  cave: caveBg,
  dungeon: caveBg,
  plains: plainsBg,
  swamp: swampBg,
  road: plainsBg,
  village: plainsBg,
  coast: plainsBg,
  river: plainsBg,
};

interface Position {
  q: number;
  r: number;
}

interface Entity {
  id: string;
  name: string;
  position: Position;
  type: 'player' | 'companion' | 'enemy' | 'npc' | 'ally';
  hp?: number;
  maxHp?: number;
}

interface IsometricSceneRendererProps {
  zone: MapZone;
  playerPosition: Position;
  entities: Entity[];
  visibleHexes: Set<string>;
  selectedHex?: Position | null;
  highlightedHexes?: Set<string>;
  onHexClick?: (q: number, r: number) => void;
  onHexHover?: (q: number, r: number | null) => void;
}

const ISO_TILE_WIDTH = 64;
const ISO_TILE_HEIGHT = 32;

function hexKey(q: number, r: number): string {
  return `${q},${r}`;
}

function hexToIsometric(q: number, r: number): { x: number; y: number } {
  const x = (q - r) * (ISO_TILE_WIDTH / 2);
  const y = (q + r) * (ISO_TILE_HEIGHT / 2);
  return { x, y };
}

function isometricToHex(screenX: number, screenY: number, offsetX: number, offsetY: number): { q: number; r: number } {
  const x = screenX - offsetX;
  const y = screenY - offsetY;
  
  const q = (x / (ISO_TILE_WIDTH / 2) + y / (ISO_TILE_HEIGHT / 2)) / 2;
  const r = (y / (ISO_TILE_HEIGHT / 2) - x / (ISO_TILE_WIDTH / 2)) / 2;
  
  return { q: Math.round(q), r: Math.round(r) };
}

export function IsometricSceneRenderer({
  zone,
  playerPosition,
  entities,
  visibleHexes,
  selectedHex,
  highlightedHexes,
  onHexClick,
  onHexHover
}: IsometricSceneRendererProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const appRef = useRef<PIXI.Application | null>(null);
  const sceneContainerRef = useRef<PIXI.Container | null>(null);
  const [camera, setCamera] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    if (!containerRef.current || appRef.current) return;

    const app = new PIXI.Application();
    
    const initApp = async () => {
      await app.init({
        resizeTo: containerRef.current!,
        backgroundColor: 0x1a1a2e,
        antialias: true,
        resolution: window.devicePixelRatio || 1,
        autoDensity: true,
      });
      
      containerRef.current!.appendChild(app.canvas);
      appRef.current = app;

      const sceneContainer = new PIXI.Container();
      sceneContainer.sortableChildren = true;
      app.stage.addChild(sceneContainer);
      sceneContainerRef.current = sceneContainer;

      renderScene();
    };

    initApp();

    return () => {
      if (appRef.current) {
        appRef.current.destroy(true);
        appRef.current = null;
      }
    };
  }, []);

  const getTerrainColor = useCallback((terrain: string): number => {
    switch (terrain) {
      case 'grass': return 0x4a7c59;
      case 'forest': return 0x2d5a3d;
      case 'dense_forest': return 0x1e3d28;
      case 'water': return 0x3b82f6;
      case 'shallow_water': return 0x60a5fa;
      case 'mountain': return 0x6b7280;
      case 'hill': return 0x8b7355;
      case 'swamp': return 0x556b2f;
      case 'sand': return 0xd4a574;
      case 'snow': return 0xe8eaed;
      case 'ice': return 0xb8d4e8;
      case 'stone': return 0x5c5c5c;
      case 'path': return 0x9c8b7a;
      case 'road': return 0x7a6a5a;
      case 'cave_floor': return 0x3d3d3d;
      case 'dungeon_floor': return 0x4a4a4a;
      default: return 0x4a7c59;
    }
  }, []);

  const renderScene = useCallback(async () => {
    const app = appRef.current;
    const sceneContainer = sceneContainerRef.current;
    if (!app || !sceneContainer) return;

    sceneContainer.removeChildren();

    const backgroundLayer = new PIXI.Container();
    backgroundLayer.zIndex = -1;
    
    const bgImageUrl = BIOME_BACKGROUNDS[zone.biome];
    if (bgImageUrl) {
      try {
        const bgTexture = await PIXI.Assets.load(bgImageUrl);
        const bgSprite = new PIXI.Sprite(bgTexture);
        
        const mapWidth = zone.width * ISO_TILE_WIDTH;
        const mapHeight = zone.height * ISO_TILE_HEIGHT * 2;
        
        bgSprite.width = Math.max(mapWidth * 2, app.screen.width * 3);
        bgSprite.height = Math.max(mapHeight * 2, app.screen.height * 3);
        bgSprite.x = -bgSprite.width / 2;
        bgSprite.y = -bgSprite.height / 3;
        bgSprite.alpha = 0.85;
        
        backgroundLayer.addChild(bgSprite);
      } catch (e) {
        console.warn('Could not load background image:', e);
      }
    }

    const { x: playerIsoX, y: playerIsoY } = hexToIsometric(playerPosition.q, playerPosition.r);
    const offsetX = app.screen.width / 2 - playerIsoX * zoom - camera.x;
    const offsetY = app.screen.height / 2 - playerIsoY * zoom - camera.y;

    sceneContainer.x = offsetX;
    sceneContainer.y = offsetY;
    sceneContainer.scale.set(zoom);
    
    const movementLayer = new PIXI.Container();
    movementLayer.zIndex = 0;
    movementLayer.alpha = 0.3;
    
    const entityLayer = new PIXI.Container();
    entityLayer.zIndex = 2;
    entityLayer.sortableChildren = true;

    const fogLayer = new PIXI.Container();
    fogLayer.zIndex = 3;

    for (const [, hex] of Array.from(zone.hexes.entries())) {
      const isVisible = visibleHexes.has(hexKey(hex.q, hex.r));
      const isRevealed = hex.revealed || isVisible;
      
      if (!isRevealed) continue;

      const { x, y } = hexToIsometric(hex.q, hex.r);
      
      if (selectedHex && selectedHex.q === hex.q && selectedHex.r === hex.r) {
        const selectTile = new PIXI.Graphics();
        selectTile.poly([
          x - ISO_TILE_WIDTH / 2, y,
          x, y - ISO_TILE_HEIGHT / 2,
          x + ISO_TILE_WIDTH / 2, y,
          x, y + ISO_TILE_HEIGHT / 2,
        ]);
        selectTile.stroke({ width: 3, color: 0xffd700, alpha: 1 });
        selectTile.fill({ color: 0xffd700, alpha: 0.2 });
        movementLayer.addChild(selectTile);
      } else if (highlightedHexes && highlightedHexes.has(hexKey(hex.q, hex.r))) {
        const moveTile = new PIXI.Graphics();
        moveTile.poly([
          x - ISO_TILE_WIDTH / 2, y,
          x, y - ISO_TILE_HEIGHT / 2,
          x + ISO_TILE_WIDTH / 2, y,
          x, y + ISO_TILE_HEIGHT / 2,
        ]);
        moveTile.stroke({ width: 2, color: 0x60a5fa, alpha: 0.8 });
        moveTile.fill({ color: 0x60a5fa, alpha: 0.15 });
        movementLayer.addChild(moveTile);
      }
      
      if (!isVisible) {
        const fogTile = new PIXI.Graphics();
        fogTile.poly([
          x - ISO_TILE_WIDTH / 2, y,
          x, y - ISO_TILE_HEIGHT / 2,
          x + ISO_TILE_WIDTH / 2, y,
          x, y + ISO_TILE_HEIGHT / 2,
        ]);
        fogTile.fill({ color: 0x000000, alpha: 0.6 });
        fogLayer.addChild(fogTile);
      }
    }

    for (const entity of entities) {
      if (!visibleHexes.has(hexKey(entity.position.q, entity.position.r))) continue;
      
      const { x, y } = hexToIsometric(entity.position.q, entity.position.r);
      
      const entityContainer = new PIXI.Container();
      entityContainer.zIndex = y + 200;
      
      const selectionCircle = new PIXI.Graphics();
      selectionCircle.ellipse(0, 8, 16, 8);
      
      if (entity.type === 'player') {
        selectionCircle.fill({ color: 0x22c55e, alpha: 0.6 });
        selectionCircle.stroke({ width: 2, color: 0x22c55e });
      } else if (entity.type === 'ally') {
        selectionCircle.fill({ color: 0x3b82f6, alpha: 0.6 });
        selectionCircle.stroke({ width: 2, color: 0x3b82f6 });
      } else {
        selectionCircle.fill({ color: 0xef4444, alpha: 0.6 });
        selectionCircle.stroke({ width: 2, color: 0xef4444 });
      }
      entityContainer.addChild(selectionCircle);
      
      const characterSprite = new PIXI.Graphics();
      
      let bodyColor: number;
      switch (entity.type) {
        case 'player':
          bodyColor = 0x3b82f6;
          break;
        case 'ally':
          bodyColor = 0x22c55e;
          break;
        case 'enemy':
          bodyColor = 0xef4444;
          break;
        default:
          bodyColor = 0x6b7280;
      }
      
      characterSprite.circle(0, -20, 8);
      characterSprite.fill(0xf5deb3);
      
      characterSprite.roundRect(-10, -12, 20, 20, 4);
      characterSprite.fill(bodyColor);
      
      characterSprite.rect(-12, -8, 4, 16);
      characterSprite.fill(bodyColor);
      characterSprite.rect(8, -8, 4, 16);
      characterSprite.fill(bodyColor);
      
      characterSprite.rect(-6, 8, 5, 12);
      characterSprite.fill(bodyColor);
      characterSprite.rect(1, 8, 5, 12);
      characterSprite.fill(bodyColor);
      
      entityContainer.addChild(characterSprite);
      
      if (entity.hp !== undefined && entity.maxHp !== undefined) {
        const hpBarBg = new PIXI.Graphics();
        hpBarBg.rect(-20, -35, 40, 6);
        hpBarBg.fill(0x1a1a1a);
        entityContainer.addChild(hpBarBg);
        
        const hpPercent = entity.hp / entity.maxHp;
        const hpColor = hpPercent > 0.5 ? 0x22c55e : hpPercent > 0.25 ? 0xeab308 : 0xef4444;
        
        const hpBar = new PIXI.Graphics();
        hpBar.rect(-19, -34, 38 * hpPercent, 4);
        hpBar.fill(hpColor);
        entityContainer.addChild(hpBar);
      }
      
      const nameText = new PIXI.Text({
        text: entity.name,
        style: {
          fontFamily: 'Arial',
          fontSize: 10,
          fill: 0xffffff,
          stroke: { color: 0x000000, width: 2 },
          align: 'center'
        }
      });
      nameText.anchor.set(0.5, 1);
      nameText.y = -40;
      entityContainer.addChild(nameText);
      
      entityContainer.x = x;
      entityContainer.y = y;
      
      entityLayer.addChild(entityContainer);
    }

    sceneContainer.addChild(backgroundLayer);
    sceneContainer.addChild(movementLayer);
    sceneContainer.addChild(entityLayer);
    sceneContainer.addChild(fogLayer);
  }, [zone, playerPosition, entities, visibleHexes, selectedHex, highlightedHexes, camera, zoom]);

  useEffect(() => {
    renderScene();
  }, [renderScene]);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button === 0) {
      setIsDragging(true);
      setDragStart({ x: e.clientX - camera.x, y: e.clientY - camera.y });
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDragging) {
      setCamera({
        x: e.clientX - dragStart.x,
        y: e.clientY - dragStart.y
      });
    } else {
      const app = appRef.current;
      if (!app) return;
      
      const rect = containerRef.current!.getBoundingClientRect();
      const screenX = e.clientX - rect.left;
      const screenY = e.clientY - rect.top;
      
      const { x: playerIsoX, y: playerIsoY } = hexToIsometric(playerPosition.q, playerPosition.r);
      const offsetX = app.screen.width / 2 - playerIsoX * zoom - camera.x;
      const offsetY = app.screen.height / 2 - playerIsoY * zoom - camera.y;
      
      const { q, r } = isometricToHex(
        (screenX - offsetX) / zoom,
        (screenY - offsetY) / zoom,
        0,
        0
      );
      
      onHexHover?.(q, r);
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleClick = (e: React.MouseEvent) => {
    if (isDragging) return;
    
    const app = appRef.current;
    if (!app) return;
    
    const rect = containerRef.current!.getBoundingClientRect();
    const screenX = e.clientX - rect.left;
    const screenY = e.clientY - rect.top;
    
    const { x: playerIsoX, y: playerIsoY } = hexToIsometric(playerPosition.q, playerPosition.r);
    const offsetX = app.screen.width / 2 - playerIsoX * zoom - camera.x;
    const offsetY = app.screen.height / 2 - playerIsoY * zoom - camera.y;
    
    const { q, r } = isometricToHex(
      (screenX - offsetX) / zoom,
      (screenY - offsetY) / zoom,
      0,
      0
    );
    
    onHexClick?.(q, r);
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.1 : 0.1;
    setZoom(prev => Math.max(0.5, Math.min(2, prev + delta)));
  };

  return (
    <div
      ref={containerRef}
      className="w-full h-full cursor-grab active:cursor-grabbing"
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onClick={handleClick}
      onWheel={handleWheel}
      data-testid="isometric-scene-renderer"
    />
  );
}
