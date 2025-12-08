import { useEffect, useRef, useCallback, useState, useMemo } from 'react';
import * as PIXI from 'pixi.js';
import type { MapZone, TerrainType, ObjectType, BiomeType } from '@shared/mapEngine';
import { getBiomeProfile, getTerrainColor, getObjectStyle } from '@shared/biomeStylizer';
import type { VisualKit, ParticleEffect } from '@shared/questSchema';

import grassTile from '@assets/generated_images/isometric_grass_terrain_tile_clean.png';
import forestTile from '@assets/generated_images/isometric_forest_terrain_tile_clean.png';
import dirtTile from '@assets/generated_images/isometric_dirt_terrain_tile_clean.png';
import stoneTile from '@assets/generated_images/isometric_stone_terrain_tile_clean.png';
import waterTile from '@assets/generated_images/isometric_water_terrain_tile_clean.png';
import snowTile from '@assets/generated_images/isometric_snow_terrain_tile_clean.png';
import swampTile from '@assets/generated_images/isometric_swamp_terrain_tile_clean.png';
import caveTile from '@assets/generated_images/isometric_cave_floor_tile_clean.png';
import sandTile from '@assets/generated_images/isometric_sand_terrain_tile_clean.png';

import oakTreeSprite from '@assets/generated_images/isometric_oak_tree_sprite_clean.png';
import pineTreeSprite from '@assets/generated_images/isometric_pine_tree_sprite_clean.png';
import boulderSprite from '@assets/generated_images/isometric_boulder_sprite_clean.png';
import chestSprite from '@assets/generated_images/isometric_treasure_chest_sprite_clean.png';
import bushSprite from '@assets/generated_images/isometric_bush_sprite_clean.png';
import ruinsSprite from '@assets/generated_images/isometric_ruins_pillar_sprite_clean.png';

import warriorSprite from '@assets/generated_images/isometric_warrior_character_sprite_clean.png';
import archerSprite from '@assets/generated_images/isometric_archer_character_sprite_clean.png';
import mageSprite from '@assets/generated_images/isometric_mage_character_sprite_clean.png';
import goblinSprite from '@assets/generated_images/isometric_goblin_enemy_sprite_clean.png';
import orcSprite from '@assets/generated_images/isometric_orc_enemy_sprite_clean.png';
import skeletonSprite from '@assets/generated_images/isometric_skeleton_enemy_sprite_clean.png';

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
  conditions?: string[];
}

interface LightSource {
  position: Position;
  color: string;
  intensity: number;
  radius: number;
  flicker: boolean;
}

interface SceneDirectorProps {
  zone: MapZone;
  playerPosition: Position;
  entities: Entity[];
  visibleHexes: Set<string>;
  selectedHex?: Position | null;
  highlightedHexes?: Set<string>;
  movementPath?: Position[];
  spellAoE?: { center: Position; radius: number; shape: 'sphere' | 'cone' | 'line' | 'cube' };
  lightSources?: LightSource[];
  visualKitOverrides?: Partial<VisualKit>;
  combatMode?: boolean;
  onHexClick?: (q: number, r: number) => void;
  onHexHover?: (q: number, r: number | null) => void;
  onEntityClick?: (entityId: string) => void;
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

function isometricToHex(screenX: number, screenY: number): { q: number; r: number } {
  const tileW = ISO_TILE_WIDTH;
  const tileH = ISO_TILE_HEIGHT;
  
  const q = (screenX / (tileW / 2) + screenY / (tileH / 2)) / 2;
  const r = (screenY / (tileH / 2) - screenX / (tileW / 2)) / 2;
  
  return { q: Math.round(q), r: Math.round(r) };
}

function hexColorToNumber(hex: string): number {
  return parseInt(hex.replace('#', ''), 16);
}

interface ParticleData {
  sprite: PIXI.Graphics;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
}

class ParticleSystem {
  private particles: ParticleData[] = [];
  private container: PIXI.Container;
  private effect: ParticleEffect;
  private bounds: { width: number; height: number };
  
  constructor(container: PIXI.Container, effect: ParticleEffect, bounds: { width: number; height: number }) {
    this.container = container;
    this.effect = effect;
    this.bounds = bounds;
    this.initialize();
  }
  
  private initialize() {
    const particleCount = Math.floor(this.effect.density * 100);
    
    for (let i = 0; i < particleCount; i++) {
      this.spawnParticle();
    }
  }
  
  private spawnParticle() {
    const particle = new PIXI.Graphics();
    const size = this.getParticleSize();
    const color = hexColorToNumber(this.effect.color);
    
    particle.circle(0, 0, size);
    particle.fill({ color, alpha: 0.6 });
    
    const x = Math.random() * this.bounds.width - this.bounds.width / 2;
    const y = Math.random() * this.bounds.height - this.bounds.height / 2;
    
    particle.x = x;
    particle.y = y;
    
    const velocity = this.getVelocity();
    
    this.particles.push({
      sprite: particle,
      x,
      y,
      vx: velocity.x,
      vy: velocity.y,
      life: Math.random() * 100,
      maxLife: 100 + Math.random() * 50,
      size
    });
    
    this.container.addChild(particle);
  }
  
  private getParticleSize(): number {
    switch (this.effect.type) {
      case 'dust': return 1 + Math.random() * 2;
      case 'embers': return 2 + Math.random() * 3;
      case 'snow': return 2 + Math.random() * 4;
      case 'rain': return 1;
      case 'spores': return 2 + Math.random() * 2;
      case 'webs': return 1 + Math.random();
      case 'wisps': return 3 + Math.random() * 5;
      case 'blood': return 2 + Math.random() * 3;
      case 'magic': return 2 + Math.random() * 4;
      default: return 2;
    }
  }
  
  private getVelocity(): { x: number; y: number } {
    const speed = this.effect.speed;
    
    switch (this.effect.direction) {
      case 'down': return { x: 0, y: speed };
      case 'up': return { x: (Math.random() - 0.5) * 0.5, y: -speed };
      case 'left': return { x: -speed, y: 0 };
      case 'right': return { x: speed, y: 0 };
      case 'random': return { 
        x: (Math.random() - 0.5) * speed * 2, 
        y: (Math.random() - 0.5) * speed * 2 
      };
      default: return { x: 0, y: 0 };
    }
  }
  
  update(delta: number) {
    for (const particle of this.particles) {
      particle.x += particle.vx * delta;
      particle.y += particle.vy * delta;
      particle.life += delta;
      
      particle.sprite.x = particle.x;
      particle.sprite.y = particle.y;
      
      const lifeRatio = particle.life / particle.maxLife;
      particle.sprite.alpha = Math.max(0, 0.6 * (1 - lifeRatio * lifeRatio));
      
      if (particle.life >= particle.maxLife ||
          particle.x < -this.bounds.width / 2 ||
          particle.x > this.bounds.width / 2 ||
          particle.y < -this.bounds.height / 2 ||
          particle.y > this.bounds.height / 2) {
        this.resetParticle(particle);
      }
    }
  }
  
  private resetParticle(particle: ParticleData) {
    particle.x = Math.random() * this.bounds.width - this.bounds.width / 2;
    
    if (this.effect.direction === 'down') {
      particle.y = -this.bounds.height / 2;
    } else if (this.effect.direction === 'up') {
      particle.y = this.bounds.height / 2;
    } else {
      particle.y = Math.random() * this.bounds.height - this.bounds.height / 2;
    }
    
    particle.life = 0;
    particle.sprite.alpha = 0.6;
    
    const velocity = this.getVelocity();
    particle.vx = velocity.x;
    particle.vy = velocity.y;
  }
  
  destroy() {
    for (const particle of this.particles) {
      this.container.removeChild(particle.sprite);
      particle.sprite.destroy();
    }
    this.particles = [];
  }
}

export function SceneDirector({
  zone,
  playerPosition,
  entities,
  visibleHexes,
  selectedHex,
  highlightedHexes,
  movementPath,
  spellAoE,
  lightSources = [],
  visualKitOverrides,
  combatMode = false,
  onHexClick,
  onHexHover,
  onEntityClick
}: SceneDirectorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const appRef = useRef<PIXI.Application | null>(null);
  const sceneContainerRef = useRef<PIXI.Container | null>(null);
  const texturesRef = useRef<Map<string, PIXI.Texture>>(new Map());
  const particleSystemsRef = useRef<ParticleSystem[]>([]);
  const [camera, setCamera] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1.5);
  const [texturesLoaded, setTexturesLoaded] = useState(false);
  const [time, setTime] = useState(0);
  
  const biomeProfile = useMemo(() => {
    return getBiomeProfile(zone.biome);
  }, [zone.biome]);

  useEffect(() => {
    if (!containerRef.current || appRef.current) return;

    const app = new PIXI.Application();
    
    const initApp = async () => {
      await app.init({
        resizeTo: containerRef.current!,
        backgroundColor: hexColorToNumber(biomeProfile.atmosphere.skyColor),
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
      
      app.ticker.add((ticker) => {
        setTime(prev => prev + ticker.deltaTime * 0.016);
        
        for (const ps of particleSystemsRef.current) {
          ps.update(ticker.deltaTime * 0.5);
        }
      });
    };

    initApp();

    return () => {
      for (const ps of particleSystemsRef.current) {
        ps.destroy();
      }
      particleSystemsRef.current = [];
      
      if (appRef.current) {
        appRef.current.destroy(true);
        appRef.current = null;
      }
    };
  }, [biomeProfile]);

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

  const calculateLightIntensity = useCallback((hexQ: number, hexR: number): number => {
    let totalLight = biomeProfile.lighting.ambientIntensity;
    
    for (const light of lightSources) {
      const dist = Math.sqrt(
        Math.pow(hexQ - light.position.q, 2) + 
        Math.pow(hexR - light.position.r, 2)
      );
      
      if (dist < light.radius) {
        const falloff = 1 - (dist / light.radius);
        let intensity = light.intensity * falloff * falloff;
        
        if (light.flicker) {
          intensity *= 0.8 + Math.sin(time * 10 + hexQ + hexR) * 0.2;
        }
        
        totalLight += intensity;
      }
    }
    
    const playerDist = Math.sqrt(
      Math.pow(hexQ - playerPosition.q, 2) + 
      Math.pow(hexR - playerPosition.r, 2)
    );
    if (playerDist < 4) {
      totalLight += 0.3 * (1 - playerDist / 4);
    }
    
    return Math.min(1, totalLight);
  }, [biomeProfile, lightSources, playerPosition, time]);

  const renderScene = useCallback(() => {
    const app = appRef.current;
    const sceneContainer = sceneContainerRef.current;
    if (!app || !sceneContainer || !texturesLoaded) return;

    sceneContainer.removeChildren();
    
    for (const ps of particleSystemsRef.current) {
      ps.destroy();
    }
    particleSystemsRef.current = [];

    const { x: playerIsoX, y: playerIsoY } = hexToIsometric(playerPosition.q, playerPosition.r);
    const offsetX = app.screen.width / 2 - playerIsoX * zoom - camera.x;
    const offsetY = app.screen.height / 2 - playerIsoY * zoom - camera.y;

    sceneContainer.x = offsetX;
    sceneContainer.y = offsetY;
    sceneContainer.scale.set(zoom);

    const baseLayer = new PIXI.Container();
    baseLayer.zIndex = 0;
    
    const terrainLayer = new PIXI.Container();
    terrainLayer.zIndex = 1;
    terrainLayer.sortableChildren = true;
    
    const shadowLayer = new PIXI.Container();
    shadowLayer.zIndex = 2;
    shadowLayer.sortableChildren = true;
    
    const objectLayer = new PIXI.Container();
    objectLayer.zIndex = 3;
    objectLayer.sortableChildren = true;
    
    const movementLayer = new PIXI.Container();
    movementLayer.zIndex = 4;
    
    const highlightLayer = new PIXI.Container();
    highlightLayer.zIndex = 5;
    
    const playerGlowLayer = new PIXI.Container();
    playerGlowLayer.zIndex = 6;
    
    const aoeLayer = new PIXI.Container();
    aoeLayer.zIndex = 7;

    const fogLayer = new PIXI.Container();
    fogLayer.zIndex = 8;
    
    const lightingLayer = new PIXI.Container();
    lightingLayer.zIndex = 9;
    
    const particleLayer = new PIXI.Container();
    particleLayer.zIndex = 10;
    
    const uiLayer = new PIXI.Container();
    uiLayer.zIndex = 11;

    const sortedHexes = Array.from(zone.hexes.entries())
      .map(([, hex]) => hex)
      .sort((a, b) => (a.q + a.r) - (b.q + b.r));

    for (const hex of sortedHexes) {
      const isVisible = visibleHexes.has(hexKey(hex.q, hex.r));
      const isRevealed = hex.revealed || isVisible;
      
      if (!isRevealed) continue;

      const { x, y } = hexToIsometric(hex.q, hex.r);
      const depthIndex = (hex.q + hex.r) * 10;
      
      const lightIntensity = isVisible ? calculateLightIntensity(hex.q, hex.r) : 0.3;
      
      const terrainTexture = getTerrainTexture(hex.terrain);
      if (terrainTexture) {
        const tile = new PIXI.Sprite(terrainTexture);
        tile.anchor.set(0.5, 0.5);
        tile.x = x;
        tile.y = y;
        tile.width = ISO_TILE_WIDTH;
        tile.height = ISO_TILE_HEIGHT;
        tile.alpha = isVisible ? Math.max(0.4, lightIntensity) : 0.25;
        tile.zIndex = depthIndex;
        
        if (!isVisible && isRevealed) {
          tile.tint = hexColorToNumber(biomeProfile.lighting.shadowColor);
        } else {
          const ambientTint = hexColorToNumber(biomeProfile.lighting.ambientColor);
          tile.tint = ambientTint;
        }
        
        terrainLayer.addChild(tile);
      } else {
        const fallbackTile = new PIXI.Graphics();
        const hw = ISO_TILE_WIDTH / 2;
        const hh = ISO_TILE_HEIGHT / 2;
        
        const baseColor = hexColorToNumber(getTerrainColor(zone.biome, hex.terrain, Math.random()));
        
        fallbackTile.poly([x - hw, y, x, y - hh, x + hw, y, x, y + hh]);
        fallbackTile.fill({ color: baseColor, alpha: isVisible ? lightIntensity : 0.3 });
        fallbackTile.stroke({ width: 1, color: 0x000000, alpha: 0.2 });
        fallbackTile.zIndex = depthIndex;
        terrainLayer.addChild(fallbackTile);
      }
      
      if (hex.object && hex.object !== 'none' && isVisible) {
        const objTexture = getObjectTexture(hex.object);
        const objectStyle = getObjectStyle(zone.biome, hex.object);
        
        if (objTexture) {
          const objSprite = new PIXI.Sprite(objTexture);
          objSprite.anchor.set(0.5, 0.85);
          objSprite.x = x;
          objSprite.y = y - (hex.elevation * 10);
          
          let scale = 0.08;
          if (objectStyle) {
            scale = objectStyle.baseScale * 0.08;
            scale *= 1 + (Math.random() - 0.5) * objectStyle.scaleVariance;
            
            if (objectStyle.sway && objectStyle.swaySpeed && objectStyle.swayAmount) {
              objSprite.rotation = Math.sin(time * objectStyle.swaySpeed + hex.q + hex.r) * objectStyle.swayAmount;
            }
          } else if (hex.object.includes('tree')) {
            scale = 0.12;
          }
          
          objSprite.scale.set(scale);
          const isTree = hex.object.includes('tree');
          objSprite.zIndex = depthIndex + (isTree ? 8 : 5);
          objSprite.alpha = Math.max(0.6, lightIntensity);
          objectLayer.addChild(objSprite);
          
          if (objectStyle && objectStyle.shadowIntensity > 0) {
            const shadow = new PIXI.Graphics();
            shadow.ellipse(x, y + 5, 10 * scale * 8, 5 * scale * 8);
            shadow.fill({ color: 0x000000, alpha: objectStyle.shadowIntensity * 0.2 * lightIntensity });
            shadow.zIndex = depthIndex;
            shadowLayer.addChild(shadow);
          }
        }
      }
      
      if (movementPath && movementPath.length > 1) {
        const pathIndex = movementPath.findIndex(p => p.q === hex.q && p.r === hex.r);
        if (pathIndex >= 0) {
          const pathDot = new PIXI.Graphics();
          const progress = pathIndex / (movementPath.length - 1);
          const pathColor = combatMode ? 0xffd700 : 0x60a5fa;
          
          pathDot.circle(x, y, 4);
          pathDot.fill({ color: pathColor, alpha: 0.6 + Math.sin(time * 4 + pathIndex) * 0.2 });
          
          if (pathIndex < movementPath.length - 1) {
            const nextHex = movementPath[pathIndex + 1];
            const { x: nx, y: ny } = hexToIsometric(nextHex.q, nextHex.r);
            pathDot.moveTo(x, y);
            pathDot.lineTo(nx, ny);
            pathDot.stroke({ width: 2, color: pathColor, alpha: 0.4 });
          }
          
          movementLayer.addChild(pathDot);
        }
      }
      
      if (selectedHex && selectedHex.q === hex.q && selectedHex.r === hex.r) {
        const selectTile = new PIXI.Graphics();
        const hw = ISO_TILE_WIDTH / 2;
        const hh = ISO_TILE_HEIGHT / 2;
        selectTile.poly([x - hw, y, x, y - hh, x + hw, y, x, y + hh]);
        selectTile.stroke({ width: 3, color: 0xffd700, alpha: 0.9 + Math.sin(time * 6) * 0.1 });
        selectTile.fill({ color: 0xffd700, alpha: 0.2 });
        highlightLayer.addChild(selectTile);
      } else if (highlightedHexes && highlightedHexes.has(hexKey(hex.q, hex.r))) {
        const moveTile = new PIXI.Graphics();
        const hw = ISO_TILE_WIDTH / 2;
        const hh = ISO_TILE_HEIGHT / 2;
        const moveColor = combatMode ? 0x22c55e : 0x60a5fa;
        moveTile.poly([x - hw, y, x, y - hh, x + hw, y, x, y + hh]);
        moveTile.stroke({ width: 2, color: moveColor, alpha: 0.7 });
        moveTile.fill({ color: moveColor, alpha: 0.15 });
        highlightLayer.addChild(moveTile);
      }
      
      if (!isVisible && isRevealed) {
        const fogTile = new PIXI.Graphics();
        const hw = ISO_TILE_WIDTH / 2;
        const hh = ISO_TILE_HEIGHT / 2;
        const fogColor = hexColorToNumber(biomeProfile.atmosphere.fogColor);
        fogTile.poly([x - hw, y, x, y - hh, x + hw, y, x, y + hh]);
        fogTile.fill({ color: fogColor, alpha: Math.min(0.6, biomeProfile.atmosphere.fogDensity * 0.8) });
        fogLayer.addChild(fogTile);
      }
    }

    if (spellAoE) {
      for (let dq = -spellAoE.radius; dq <= spellAoE.radius; dq++) {
        for (let dr = -spellAoE.radius; dr <= spellAoE.radius; dr++) {
          const dist = Math.sqrt(dq * dq + dr * dr);
          if (dist <= spellAoE.radius) {
            const q = spellAoE.center.q + dq;
            const r = spellAoE.center.r + dr;
            const { x, y } = hexToIsometric(q, r);
            
            const aoeTile = new PIXI.Graphics();
            const hw = ISO_TILE_WIDTH / 2;
            const hh = ISO_TILE_HEIGHT / 2;
            aoeTile.poly([x - hw, y, x, y - hh, x + hw, y, x, y + hh]);
            aoeTile.fill({ color: 0xff4444, alpha: 0.3 + Math.sin(time * 4) * 0.1 });
            aoeTile.stroke({ width: 2, color: 0xff6644, alpha: 0.6 });
            aoeLayer.addChild(aoeTile);
          }
        }
      }
    }

    const sortedEntities = [...entities].sort((a, b) => 
      (a.position.q + a.position.r) - (b.position.q + b.position.r)
    );

    for (const entity of sortedEntities) {
      if (!visibleHexes.has(hexKey(entity.position.q, entity.position.r))) continue;
      
      const { x, y } = hexToIsometric(entity.position.q, entity.position.r);
      const lightIntensity = calculateLightIntensity(entity.position.q, entity.position.r);
      const depthIndex = (entity.position.q + entity.position.r) * 10;
      
      if (entity.type === 'player') {
        const glowContainer = new PIXI.Container();
        
        for (let i = 3; i > 0; i--) {
          const glow = new PIXI.Graphics();
          const glowSize = 20 + i * 8;
          const glowAlpha = (0.15 - i * 0.03) * (0.7 + Math.sin(time * 3) * 0.3);
          glow.circle(0, 0, glowSize);
          glow.fill({ color: 0x4ade80, alpha: glowAlpha });
          glowContainer.addChild(glow);
        }
        
        const coreGlow = new PIXI.Graphics();
        coreGlow.circle(0, 0, 16);
        coreGlow.fill({ color: 0x22c55e, alpha: 0.4 + Math.sin(time * 4) * 0.15 });
        glowContainer.addChild(coreGlow);
        
        glowContainer.x = x;
        glowContainer.y = y - 10;
        playerGlowLayer.addChild(glowContainer);
      }
      
      const entityContainer = new PIXI.Container();
      entityContainer.zIndex = depthIndex + 3;
      entityContainer.eventMode = 'static';
      entityContainer.cursor = 'pointer';
      entityContainer.on('pointerdown', () => onEntityClick?.(entity.id));
      
      const selectionCircle = new PIXI.Graphics();
      selectionCircle.ellipse(0, 5, 14, 7);
      
      let circleColor: number;
      let glowColor: number;
      switch (entity.type) {
        case 'player':
          circleColor = 0x22c55e;
          glowColor = 0x4ade80;
          break;
        case 'ally':
        case 'companion':
          circleColor = 0x3b82f6;
          glowColor = 0x60a5fa;
          break;
        case 'enemy':
          circleColor = 0xef4444;
          glowColor = 0xf87171;
          break;
        default:
          circleColor = 0xfbbf24;
          glowColor = 0xfcd34d;
      }
      
      selectionCircle.ellipse(0, 5, 16, 8);
      selectionCircle.fill({ color: glowColor, alpha: 0.2 + Math.sin(time * 3) * 0.1 });
      selectionCircle.ellipse(0, 5, 14, 7);
      selectionCircle.fill({ color: circleColor, alpha: 0.5 });
      selectionCircle.stroke({ width: 2, color: circleColor, alpha: 0.9 });
      entityContainer.addChild(selectionCircle);
      
      const charTexture = getCharacterTexture(entity.type, entity.spriteType);
      if (charTexture) {
        const charSprite = new PIXI.Sprite(charTexture);
        charSprite.anchor.set(0.5, 0.9);
        charSprite.scale.set(0.06);
        charSprite.alpha = Math.max(0.7, lightIntensity);
        entityContainer.addChild(charSprite);
      } else {
        const fallbackChar = new PIXI.Graphics();
        fallbackChar.circle(0, -18, 6);
        fallbackChar.fill(0xf5deb3);
        fallbackChar.roundRect(-8, -12, 16, 18, 3);
        fallbackChar.fill(circleColor);
        entityContainer.addChild(fallbackChar);
      }
      
      if (entity.hp !== undefined && entity.maxHp !== undefined) {
        const hpBarBg = new PIXI.Graphics();
        hpBarBg.roundRect(-18, -36, 36, 6, 2);
        hpBarBg.fill(0x1a1a1a);
        hpBarBg.stroke({ width: 1, color: 0x333333 });
        entityContainer.addChild(hpBarBg);
        
        const hpPercent = Math.max(0, Math.min(1, entity.hp / entity.maxHp));
        const hpColor = hpPercent > 0.5 ? 0x22c55e : hpPercent > 0.25 ? 0xeab308 : 0xef4444;
        
        const hpBar = new PIXI.Graphics();
        hpBar.roundRect(-16, -34, 32 * hpPercent, 2, 1);
        hpBar.fill(hpColor);
        entityContainer.addChild(hpBar);
      }
      
      if (entity.conditions && entity.conditions.length > 0) {
        let conditionX = -10 * (entity.conditions.length - 1) / 2;
        for (const condition of entity.conditions) {
          const conditionIcon = new PIXI.Graphics();
          conditionIcon.circle(conditionX, -45, 6);
          
          let conditionColor = 0x888888;
          if (condition === 'poisoned') conditionColor = 0x22c55e;
          else if (condition === 'burning') conditionColor = 0xef4444;
          else if (condition === 'frozen') conditionColor = 0x60a5fa;
          else if (condition === 'blessed') conditionColor = 0xfbbf24;
          else if (condition === 'prone') conditionColor = 0x8b5cf6;
          
          conditionIcon.fill({ color: conditionColor, alpha: 0.8 });
          conditionIcon.stroke({ width: 1, color: 0x000000, alpha: 0.5 });
          entityContainer.addChild(conditionIcon);
          conditionX += 10;
        }
      }
      
      if (combatMode || entity.type === 'player') {
        const nameText = new PIXI.Text({
          text: entity.name,
          style: {
            fontFamily: 'Arial, sans-serif',
            fontSize: 9,
            fontWeight: 'bold',
            fill: 0xffffff,
            stroke: { color: 0x000000, width: 2 },
            align: 'center'
          }
        });
        nameText.anchor.set(0.5, 1);
        nameText.y = -42;
        entityContainer.addChild(nameText);
      }
      
      entityContainer.x = x;
      entityContainer.y = y;
      
      objectLayer.addChild(entityContainer);
    }

    for (const light of lightSources) {
      const { x, y } = hexToIsometric(light.position.q, light.position.r);
      
      const lightGlow = new PIXI.Graphics();
      const lightColor = hexColorToNumber(light.color);
      
      for (let r = light.radius * ISO_TILE_WIDTH / 2; r > 0; r -= 5) {
        const alpha = (r / (light.radius * ISO_TILE_WIDTH / 2)) * 0.15 * light.intensity;
        lightGlow.circle(x, y - 10, r);
        lightGlow.fill({ color: lightColor, alpha });
      }
      
      lightingLayer.addChild(lightGlow);
    }

    const allParticleEffects = [
      ...biomeProfile.particles,
      ...(visualKitOverrides?.particleEffects || [])
    ];
    
    for (const effect of allParticleEffects) {
      const ps = new ParticleSystem(particleLayer, effect, {
        width: zone.width * ISO_TILE_WIDTH,
        height: zone.height * ISO_TILE_HEIGHT
      });
      particleSystemsRef.current.push(ps);
    }

    const vignette = new PIXI.Graphics();
    const vignetteColor = hexColorToNumber(biomeProfile.vignette.color);
    const screenWidth = app.screen.width / zoom;
    const screenHeight = app.screen.height / zoom;
    const centerX = (playerIsoX);
    const centerY = (playerIsoY);
    
    for (let i = 0; i < 5; i++) {
      const radius = screenWidth * (biomeProfile.vignette.radius + i * 0.1);
      const alpha = biomeProfile.vignette.intensity * (1 - i / 5) * 0.3;
      vignette.circle(centerX, centerY, radius);
      vignette.stroke({ width: screenWidth * 0.1, color: vignetteColor, alpha });
    }
    uiLayer.addChild(vignette);

    sceneContainer.addChild(baseLayer);
    sceneContainer.addChild(terrainLayer);
    sceneContainer.addChild(shadowLayer);
    sceneContainer.addChild(objectLayer);
    sceneContainer.addChild(movementLayer);
    sceneContainer.addChild(highlightLayer);
    sceneContainer.addChild(playerGlowLayer);
    sceneContainer.addChild(aoeLayer);
    sceneContainer.addChild(fogLayer);
    sceneContainer.addChild(lightingLayer);
    sceneContainer.addChild(particleLayer);
    sceneContainer.addChild(uiLayer);
  }, [
    zone, playerPosition, entities, visibleHexes, selectedHex, highlightedHexes,
    movementPath, spellAoE, lightSources, visualKitOverrides, combatMode,
    camera, zoom, texturesLoaded, biomeProfile, time,
    calculateLightIntensity, getTerrainTexture, getObjectTexture, getCharacterTexture,
    onEntityClick
  ]);

  useEffect(() => {
    if (texturesLoaded) {
      renderScene();
    }
  }, [renderScene, texturesLoaded]);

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
        (screenY - offsetY) / zoom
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
      (screenY - offsetY) / zoom
    );
    
    onHexClick?.(q, r);
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.15 : 0.15;
    setZoom(prev => Math.max(0.5, Math.min(3, prev + delta)));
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
      data-testid="scene-director"
    />
  );
}
