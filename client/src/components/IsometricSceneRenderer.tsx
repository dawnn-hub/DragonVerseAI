import { useEffect, useRef, useCallback, useState } from 'react';
import * as PIXI from 'pixi.js';
import type { MapZone, TerrainType, ObjectType } from '@shared/mapEngine';

import grassTile from '@assets/generated_images/natural_isometric_grass_tile_clean.png';
import forestTile from '@assets/generated_images/natural_isometric_forest_tile_clean.png';
import dirtTile from '@assets/generated_images/natural_isometric_dirt_tile_clean.png';
import stoneTile from '@assets/generated_images/natural_isometric_stone_tile_clean.png';
import waterTile from '@assets/generated_images/natural_isometric_water_tile_clean.png';
import snowTile from '@assets/generated_images/natural_isometric_snow_tile_clean.png';
import swampTile from '@assets/generated_images/natural_isometric_swamp_tile_clean.png';
import caveTile from '@assets/generated_images/natural_isometric_cave_tile_clean.png';
import sandTile from '@assets/generated_images/natural_isometric_sand_tile_clean.png';

import oakTreeSprite from '@assets/generated_images/oak_tree_sprite_no_shadow_clean.png';
import pineTreeSprite from '@assets/generated_images/pine_tree_sprite_no_shadow_clean.png';
import boulderSprite from '@assets/generated_images/boulder_rock_sprite_no_shadow_clean.png';
import chestSprite from '@assets/generated_images/treasure_chest_sprite_no_shadow_clean.png';
import bushSprite from '@assets/generated_images/bush_shrub_sprite_no_shadow_clean.png';
import ruinsSprite from '@assets/generated_images/isometric_ruins_pillar_sprite_clean.png';

import warriorSprite from '@assets/generated_images/isometric_warrior_character_sprite_clean.png';
import archerSprite from '@assets/generated_images/isometric_archer_character_sprite_clean.png';
import mageSprite from '@assets/generated_images/isometric_mage_character_sprite_clean.png';
import goblinSprite from '@assets/generated_images/isometric_goblin_warrior_sprite_clean.png';
import orcSprite from '@assets/generated_images/isometric_orc_warrior_sprite_clean.png';
import skeletonSprite from '@assets/generated_images/isometric_skeleton_warrior_sprite_clean.png';
import wolfSprite from '@assets/generated_images/isometric_wolf_predator_sprite_clean.png';
import zombieSprite from '@assets/generated_images/isometric_zombie_undead_sprite_clean.png';
import spiderSprite from '@assets/generated_images/isometric_giant_spider_sprite_clean.png';
import bugbearSprite from '@assets/generated_images/isometric_bugbear_warrior_sprite_clean.png';
import ogreSprite from '@assets/generated_images/isometric_ogre_giant_sprite_clean.png';
import banditSprite from '@assets/generated_images/isometric_bandit_rogue_sprite_clean.png';
import banditCaptainSprite from '@assets/generated_images/isometric_bandit_captain_sprite_clean.png';
import direWolfSprite from '@assets/generated_images/isometric_dire_wolf_sprite_clean.png';
import trollSprite from '@assets/generated_images/isometric_troll_monster_sprite_clean.png';
import owlbearSprite from '@assets/generated_images/isometric_owlbear_creature_sprite_clean.png';
import ghoulSprite from '@assets/generated_images/isometric_ghoul_undead_sprite_clean.png';
import wightSprite from '@assets/generated_images/isometric_wight_undead_sprite_clean.png';
import wraithSprite from '@assets/generated_images/isometric_wraith_ghost_sprite_clean.png';

const TERRAIN_TILES: Partial<Record<TerrainType, string>> = {
  grass: grassTile,
  dirt: dirtTile,
  stone: stoneTile,
  water: waterTile,
  deep_water: waterTile,
  mud: swampTile,
  sand: sandTile,
  snow: snowTile,
  cave_floor: caveTile,
  dungeon_floor: stoneTile,
};

const OBJECT_SPRITES: Partial<Record<ObjectType, string>> = {
  tree_oak: oakTreeSprite,
  tree_pine: pineTreeSprite,
  tree_dead: pineTreeSprite,
  bush: bushSprite,
  rock_small: boulderSprite,
  rock_large: boulderSprite,
  boulder: boulderSprite,
  ruins_pillar: ruinsSprite,
  ruins_wall: ruinsSprite,
  ruins_archway: ruinsSprite,
  chest: chestSprite,
  shrine: ruinsSprite,
  altar: ruinsSprite,
  statue: ruinsSprite,
  cave_stalagmite: boulderSprite,
  cave_crystal: boulderSprite,
};

const CHARACTER_SPRITES: Record<string, string> = {
  player_warrior: warriorSprite,
  player_archer: archerSprite,
  player_mage: mageSprite,
  player: archerSprite,
  companion: warriorSprite,
  ally: mageSprite,
  enemy_goblin: goblinSprite,
  enemy_orc: orcSprite,
  enemy_skeleton: skeletonSprite,
  enemy_skeleton_archer: skeletonSprite,
  enemy_wolf: wolfSprite,
  enemy_zombie: zombieSprite,
  enemy_spider: spiderSprite,
  enemy_giant_spider: spiderSprite,
  enemy_bugbear: bugbearSprite,
  enemy_ogre: ogreSprite,
  enemy_bandit: banditSprite,
  enemy_bandit_captain: banditCaptainSprite,
  enemy_dire_wolf: direWolfSprite,
  enemy_troll: trollSprite,
  enemy_owlbear: owlbearSprite,
  enemy_ghoul: ghoulSprite,
  enemy_wight: wightSprite,
  enemy_wraith: wraithSprite,
  enemy_spectre: wraithSprite,
  enemy_fire_elemental: wraithSprite,
  enemy_shadow: skeletonSprite,
  enemy: goblinSprite,
  npc: mageSprite,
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
  spriteType?: string;
}

interface PortalData {
  id: string;
  position: Position;
  type: 'entrance' | 'exit' | 'locked' | 'bidirectional';
  targetZoneId: string;
  isLocked?: boolean;
}

interface IsometricSceneRendererProps {
  zone: MapZone;
  playerPosition: Position;
  entities: Entity[];
  visibleHexes: Set<string>;
  selectedHex?: Position | null;
  highlightedHexes?: Set<string>;
  portals?: PortalData[];
  onHexClick?: (q: number, r: number) => void;
  onHexHover?: (q: number, r: number | null) => void;
}

const ISO_TILE_WIDTH = 128;
const ISO_TILE_HEIGHT = 64;
const TILE_SCALE = 0.5;

function hexKey(q: number, r: number): string {
  return `${q},${r}`;
}

function hexToIsometric(q: number, r: number): { x: number; y: number } {
  const x = (q - r) * (ISO_TILE_WIDTH * TILE_SCALE / 2);
  const y = (q + r) * (ISO_TILE_HEIGHT * TILE_SCALE / 2);
  return { x, y };
}

function isometricToHex(screenX: number, screenY: number): { q: number; r: number } {
  const tileW = ISO_TILE_WIDTH * TILE_SCALE;
  const tileH = ISO_TILE_HEIGHT * TILE_SCALE;
  
  const q = (screenX / (tileW / 2) + screenY / (tileH / 2)) / 2;
  const r = (screenY / (tileH / 2) - screenX / (tileW / 2)) / 2;
  
  return { q: Math.round(q), r: Math.round(r) };
}

export function IsometricSceneRenderer({
  zone,
  playerPosition,
  entities,
  visibleHexes,
  selectedHex,
  highlightedHexes,
  portals,
  onHexClick,
  onHexHover
}: IsometricSceneRendererProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const appRef = useRef<PIXI.Application | null>(null);
  const sceneContainerRef = useRef<PIXI.Container | null>(null);
  const texturesRef = useRef<Map<string, PIXI.Texture>>(new Map());
  const [camera, setCamera] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [texturesLoaded, setTexturesLoaded] = useState(false);
  const hasDraggedRef = useRef(false);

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

      await loadAllTextures();
      setTexturesLoaded(true);
    };

    initApp();

    return () => {
      if (appRef.current) {
        appRef.current.destroy(true);
        appRef.current = null;
      }
    };
  }, []);

  const loadAllTextures = async () => {
    const textures = texturesRef.current;
    
    const allAssets = [
      ...Object.entries(TERRAIN_TILES),
      ...Object.entries(OBJECT_SPRITES),
      ...Object.entries(CHARACTER_SPRITES),
    ];
    
    for (const [key, url] of allAssets) {
      if (url && !textures.has(url)) {
        try {
          const texture = await PIXI.Assets.load(url);
          textures.set(url, texture);
        } catch (e) {
          console.warn(`Failed to load texture for ${key}:`, e);
        }
      }
    }
  };

  const getTerrainTexture = useCallback((terrain: TerrainType): PIXI.Texture | null => {
    const url = TERRAIN_TILES[terrain] || TERRAIN_TILES.grass;
    return url ? texturesRef.current.get(url) || null : null;
  }, []);

  const getObjectTexture = useCallback((object: ObjectType): PIXI.Texture | null => {
    const url = OBJECT_SPRITES[object];
    return url ? texturesRef.current.get(url) || null : null;
  }, []);

  const getCharacterTexture = useCallback((entityType: string, spriteType?: string): PIXI.Texture | null => {
    const key = spriteType || entityType;
    const url = CHARACTER_SPRITES[key] || CHARACTER_SPRITES[entityType];
    return url ? texturesRef.current.get(url) || null : null;
  }, []);

  const renderScene = useCallback(() => {
    const app = appRef.current;
    const sceneContainer = sceneContainerRef.current;
    if (!app || !sceneContainer || !texturesLoaded) return;

    sceneContainer.removeChildren();

    const { x: playerIsoX, y: playerIsoY } = hexToIsometric(playerPosition.q, playerPosition.r);
    const offsetX = app.screen.width / 2 - playerIsoX * zoom - camera.x;
    const offsetY = app.screen.height / 2 - playerIsoY * zoom - camera.y;

    sceneContainer.x = offsetX;
    sceneContainer.y = offsetY;
    sceneContainer.scale.set(zoom);

    const terrainLayer = new PIXI.Container();
    terrainLayer.zIndex = 0;
    
    const highlightLayer = new PIXI.Container();
    highlightLayer.zIndex = 1;
    
    const shadowLayer = new PIXI.Container();
    shadowLayer.zIndex = 2;
    shadowLayer.sortableChildren = true;
    
    const objectLayer = new PIXI.Container();
    objectLayer.zIndex = 3;
    objectLayer.sortableChildren = true;
    
    const playerGlowLayer = new PIXI.Container();
    playerGlowLayer.zIndex = 4;

    const fogLayer = new PIXI.Container();
    fogLayer.zIndex = 5;

    const sortedHexes = Array.from(zone.hexes.entries())
      .map(([, hex]) => hex)
      .sort((a, b) => (a.q + a.r) - (b.q + b.r));

    for (const hex of sortedHexes) {
      const isVisible = visibleHexes.has(hexKey(hex.q, hex.r));
      const isRevealed = hex.revealed || isVisible;
      
      if (!isRevealed) continue;

      const { x, y } = hexToIsometric(hex.q, hex.r);
      
      const terrainTexture = getTerrainTexture(hex.terrain);
      if (terrainTexture) {
        const tile = new PIXI.Sprite(terrainTexture);
        tile.anchor.set(0.5, 0.5);
        tile.x = x;
        tile.y = y;
        tile.width = ISO_TILE_WIDTH * TILE_SCALE;
        tile.height = ISO_TILE_HEIGHT * TILE_SCALE;
        tile.alpha = isVisible ? 1 : 0.5;
        tile.zIndex = hex.q + hex.r;
        terrainLayer.addChild(tile);
      }
      
      if (hex.object && hex.object !== 'none' && isVisible) {
        const objTexture = getObjectTexture(hex.object);
        if (objTexture) {
          const objSprite = new PIXI.Sprite(objTexture);
          objSprite.anchor.set(0.5, 0.85);
          objSprite.x = x;
          objSprite.y = y;
          
          const isTree = hex.object.includes('tree');
          const objScale = isTree ? 0.12 : 0.08;
          objSprite.scale.set(objScale);
          objSprite.zIndex = (hex.q + hex.r) * 10 + (isTree ? 8 : 5);
          
          const dq = hex.q - playerPosition.q;
          const dr = hex.r - playerPosition.r;
          const distToPlayer = Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr));
          
          if (distToPlayer <= 3) {
            objSprite.alpha = 0.35;
          }
          
          objectLayer.addChild(objSprite);
          
          const shadow = new PIXI.Graphics();
          shadow.ellipse(x, y + 5, 10 * objScale * 8, 5 * objScale * 8);
          const shadowAlpha = distToPlayer <= 3 ? 0.08 : 0.2;
          shadow.fill({ color: 0x000000, alpha: shadowAlpha });
          shadow.zIndex = (hex.q + hex.r) * 10;
          shadowLayer.addChild(shadow);
        }
      }
      
      if (selectedHex && selectedHex.q === hex.q && selectedHex.r === hex.r) {
        const selectTile = new PIXI.Graphics();
        const hw = ISO_TILE_WIDTH * TILE_SCALE / 2;
        const hh = ISO_TILE_HEIGHT * TILE_SCALE / 2;
        selectTile.poly([x - hw, y, x, y - hh, x + hw, y, x, y + hh]);
        selectTile.stroke({ width: 3, color: 0xffd700, alpha: 1 });
        selectTile.fill({ color: 0xffd700, alpha: 0.25 });
        highlightLayer.addChild(selectTile);
      } else if (highlightedHexes && highlightedHexes.has(hexKey(hex.q, hex.r))) {
        const moveTile = new PIXI.Graphics();
        const hw = ISO_TILE_WIDTH * TILE_SCALE / 2;
        const hh = ISO_TILE_HEIGHT * TILE_SCALE / 2;
        moveTile.poly([x - hw, y, x, y - hh, x + hw, y, x, y + hh]);
        moveTile.stroke({ width: 1.5, color: 0x60a5fa, alpha: 0.6 });
        moveTile.fill({ color: 0x60a5fa, alpha: 0.08 });
        highlightLayer.addChild(moveTile);
      }
      
      if (!isVisible && isRevealed) {
        const fogTile = new PIXI.Graphics();
        const hw = ISO_TILE_WIDTH * TILE_SCALE / 2;
        const hh = ISO_TILE_HEIGHT * TILE_SCALE / 2;
        fogTile.poly([x - hw, y, x, y - hh, x + hw, y, x, y + hh]);
        fogTile.fill({ color: 0x0a0a15, alpha: 0.5 });
        fogLayer.addChild(fogTile);
      }
    }

    // Render portals
    if (portals) {
      for (const portal of portals) {
        if (!visibleHexes.has(hexKey(portal.position.q, portal.position.r))) continue;
        
        const { x, y } = hexToIsometric(portal.position.q, portal.position.r);
        const depthIndex = (portal.position.q + portal.position.r) * 10;
        
        const portalContainer = new PIXI.Container();
        portalContainer.zIndex = depthIndex + 2;
        
        // Portal base glow (swirling magical energy)
        const portalColor = portal.isLocked ? 0xef4444 : 0x8b5cf6;
        const portalGlow = portal.isLocked ? 0xfca5a5 : 0xc4b5fd;
        
        // Outer glow rings
        for (let i = 4; i > 0; i--) {
          const ring = new PIXI.Graphics();
          ring.circle(0, -15, 18 + i * 6);
          ring.fill({ color: portalGlow, alpha: 0.08 - i * 0.015 });
          portalContainer.addChild(ring);
        }
        
        // Portal frame (stone archway look)
        const frame = new PIXI.Graphics();
        frame.rect(-16, -40, 32, 45);
        frame.fill({ color: 0x4a4a4a, alpha: 0.9 });
        frame.stroke({ width: 2, color: 0x6b6b6b });
        portalContainer.addChild(frame);
        
        // Portal inner swirl (magical vortex)
        const innerPortal = new PIXI.Graphics();
        innerPortal.rect(-12, -36, 24, 37);
        innerPortal.fill({ color: portalColor, alpha: 0.85 });
        portalContainer.addChild(innerPortal);
        
        // Swirling energy core
        const energyCore = new PIXI.Graphics();
        energyCore.circle(0, -18, 8);
        energyCore.fill({ color: 0xffffff, alpha: 0.6 });
        portalContainer.addChild(energyCore);
        
        // Portal label
        const portalLabel = new PIXI.Text({
          text: portal.isLocked ? 'Locked' : portal.targetZoneId.replace(/_/g, ' ').slice(0, 12),
          style: {
            fontFamily: 'Arial, sans-serif',
            fontSize: 9,
            fontWeight: 'bold',
            fill: portal.isLocked ? 0xfca5a5 : 0xc4b5fd,
            stroke: { color: 0x000000, width: 2 },
          }
        });
        portalLabel.anchor.set(0.5, 0.5);
        portalLabel.y = 15;
        portalContainer.addChild(portalLabel);
        
        portalContainer.x = x;
        portalContainer.y = y;
        objectLayer.addChild(portalContainer);
      }
    }

    for (const entity of entities) {
      if (!visibleHexes.has(hexKey(entity.position.q, entity.position.r))) continue;
      
      const { x, y } = hexToIsometric(entity.position.q, entity.position.r);
      const depthIndex = (entity.position.q + entity.position.r) * 10;
      
      if (entity.type === 'player') {
        const glowContainer = new PIXI.Container();
        for (let i = 3; i > 0; i--) {
          const glow = new PIXI.Graphics();
          glow.circle(0, 0, 20 + i * 8);
          glow.fill({ color: 0x4ade80, alpha: 0.12 - i * 0.03 });
          glowContainer.addChild(glow);
        }
        const coreGlow = new PIXI.Graphics();
        coreGlow.circle(0, 0, 16);
        coreGlow.fill({ color: 0x22c55e, alpha: 0.4 });
        glowContainer.addChild(coreGlow);
        glowContainer.x = x;
        glowContainer.y = y - 10;
        playerGlowLayer.addChild(glowContainer);
      }
      
      const entityContainer = new PIXI.Container();
      entityContainer.zIndex = depthIndex + 3;
      
      const selectionCircle = new PIXI.Graphics();
      selectionCircle.ellipse(0, 5, 18, 9);
      
      if (entity.type === 'player') {
        selectionCircle.fill({ color: 0x22c55e, alpha: 0.5 });
        selectionCircle.stroke({ width: 2, color: 0x22c55e });
      } else if (entity.type === 'ally' || entity.type === 'companion') {
        selectionCircle.fill({ color: 0x3b82f6, alpha: 0.5 });
        selectionCircle.stroke({ width: 2, color: 0x3b82f6 });
      } else if (entity.type === 'enemy') {
        selectionCircle.fill({ color: 0xef4444, alpha: 0.5 });
        selectionCircle.stroke({ width: 2, color: 0xef4444 });
      } else {
        selectionCircle.fill({ color: 0xfbbf24, alpha: 0.5 });
        selectionCircle.stroke({ width: 2, color: 0xfbbf24 });
      }
      entityContainer.addChild(selectionCircle);
      
      const charTexture = getCharacterTexture(entity.type, entity.spriteType);
      if (charTexture) {
        const charSprite = new PIXI.Sprite(charTexture);
        charSprite.anchor.set(0.5, 1.0);
        charSprite.scale.set(0.08);
        charSprite.y = 8;
        entityContainer.addChild(charSprite);
      } else {
        const fallbackChar = new PIXI.Graphics();
        let bodyColor: number;
        let headColor = 0xf5deb3;
        switch (entity.type) {
          case 'player': bodyColor = 0x3b82f6; break;
          case 'ally': case 'companion': bodyColor = 0x22c55e; break;
          case 'enemy': 
            bodyColor = 0xef4444;
            headColor = 0x8b4513;
            break;
          default: bodyColor = 0xfbbf24;
        }
        
        fallbackChar.circle(0, -22, 8);
        fallbackChar.fill(headColor);
        fallbackChar.roundRect(-10, -14, 20, 22, 4);
        fallbackChar.fill(bodyColor);
        
        if (entity.type === 'enemy') {
          const enemyIcon = new PIXI.Graphics();
          enemyIcon.moveTo(-5, -8);
          enemyIcon.lineTo(0, -3);
          enemyIcon.lineTo(5, -8);
          enemyIcon.stroke({ width: 2, color: 0xffffff });
        }
        
        entityContainer.addChild(fallbackChar);
      }
      
      if (entity.hp !== undefined && entity.maxHp !== undefined) {
        const hpBarBg = new PIXI.Graphics();
        hpBarBg.roundRect(-22, -42, 44, 7, 2);
        hpBarBg.fill(0x1a1a1a);
        hpBarBg.stroke({ width: 1, color: 0x333333 });
        entityContainer.addChild(hpBarBg);
        
        const hpPercent = Math.max(0, Math.min(1, entity.hp / entity.maxHp));
        const hpColor = hpPercent > 0.5 ? 0x22c55e : hpPercent > 0.25 ? 0xeab308 : 0xef4444;
        
        const hpBar = new PIXI.Graphics();
        hpBar.roundRect(-20, -40, 40 * hpPercent, 3, 1);
        hpBar.fill(hpColor);
        entityContainer.addChild(hpBar);
      }
      
      const nameText = new PIXI.Text({
        text: entity.name,
        style: {
          fontFamily: 'Arial, sans-serif',
          fontSize: 11,
          fontWeight: 'bold',
          fill: 0xffffff,
          stroke: { color: 0x000000, width: 3 },
          align: 'center'
        }
      });
      nameText.anchor.set(0.5, 1);
      nameText.y = -48;
      entityContainer.addChild(nameText);
      
      entityContainer.x = x;
      entityContainer.y = y;
      
      objectLayer.addChild(entityContainer);
    }

    sceneContainer.addChild(terrainLayer);
    sceneContainer.addChild(highlightLayer);
    sceneContainer.addChild(shadowLayer);
    sceneContainer.addChild(objectLayer);
    sceneContainer.addChild(playerGlowLayer);
    sceneContainer.addChild(fogLayer);
  }, [zone, playerPosition, entities, visibleHexes, selectedHex, highlightedHexes, camera, zoom, texturesLoaded, getTerrainTexture, getObjectTexture, getCharacterTexture]);

  useEffect(() => {
    if (texturesLoaded) {
      renderScene();
    }
  }, [renderScene, texturesLoaded]);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button === 0) {
      setIsDragging(true);
      hasDraggedRef.current = false;
      setDragStart({ x: e.clientX - camera.x, y: e.clientY - camera.y });
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDragging) {
      hasDraggedRef.current = true;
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
        (screenY - offsetY) / zoom
      );
      
      onHexHover?.(q, r);
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleClick = (e: React.MouseEvent) => {
    if (hasDraggedRef.current) return;
    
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
      (screenY - offsetY) / zoom
    );
    
    onHexClick?.(q, r);
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.1 : 0.1;
    setZoom(prev => Math.max(0.5, Math.min(2.5, prev + delta)));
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
