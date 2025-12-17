import { useEffect, useRef, useState, useCallback } from 'react';
import Phaser from 'phaser';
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

interface PhaserSceneRendererProps {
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

class IsometricMapScene extends Phaser.Scene {
  private zone!: MapZone;
  private playerPosition!: Position;
  private entities!: Entity[];
  private visibleHexes!: Set<string>;
  private selectedHex?: Position | null;
  private highlightedHexes?: Set<string>;
  private portals?: PortalData[];
  private onHexClick?: (q: number, r: number) => void;
  private onHexHover?: (q: number, r: number | null) => void;
  
  private sceneContainer!: Phaser.GameObjects.Container;
  private isDragging = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private cameraOffsetX = 0;
  private cameraOffsetY = 0;
  private currentZoom = 1;
  private hasDragged = false;
  private assetsLoaded = false;

  constructor() {
    super({ key: 'IsometricMapScene' });
  }

  init(data: {
    zone: MapZone;
    playerPosition: Position;
    entities: Entity[];
    visibleHexes: Set<string>;
    selectedHex?: Position | null;
    highlightedHexes?: Set<string>;
    portals?: PortalData[];
    onHexClick?: (q: number, r: number) => void;
    onHexHover?: (q: number, r: number | null) => void;
  }) {
    this.zone = data.zone;
    this.playerPosition = data.playerPosition;
    this.entities = data.entities;
    this.visibleHexes = data.visibleHexes;
    this.selectedHex = data.selectedHex;
    this.highlightedHexes = data.highlightedHexes;
    this.portals = data.portals;
    this.onHexClick = data.onHexClick;
    this.onHexHover = data.onHexHover;
  }

  preload() {
    Object.entries(TERRAIN_TILES).forEach(([key, url]) => {
      if (url) this.load.image(`terrain_${key}`, url);
    });
    Object.entries(OBJECT_SPRITES).forEach(([key, url]) => {
      if (url) this.load.image(`object_${key}`, url);
    });
    Object.entries(CHARACTER_SPRITES).forEach(([key, url]) => {
      if (url) this.load.image(`char_${key}`, url);
    });
  }

  create() {
    this.assetsLoaded = true;
    this.sceneContainer = this.add.container(0, 0);
    
    this.input.on('pointerdown', this.handlePointerDown, this);
    this.input.on('pointermove', this.handlePointerMove, this);
    this.input.on('pointerup', this.handlePointerUp, this);
    this.input.on('wheel', this.handleWheel, this);
    
    this.renderScene();
  }

  updateData(data: {
    zone: MapZone;
    playerPosition: Position;
    entities: Entity[];
    visibleHexes: Set<string>;
    selectedHex?: Position | null;
    highlightedHexes?: Set<string>;
    portals?: PortalData[];
  }) {
    this.zone = data.zone;
    this.playerPosition = data.playerPosition;
    this.entities = data.entities;
    this.visibleHexes = data.visibleHexes;
    this.selectedHex = data.selectedHex;
    this.highlightedHexes = data.highlightedHexes;
    this.portals = data.portals;
    
    if (this.assetsLoaded) {
      this.renderScene();
    }
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer) {
    if (pointer.leftButtonDown()) {
      this.isDragging = true;
      this.hasDragged = false;
      this.dragStartX = pointer.x - this.cameraOffsetX;
      this.dragStartY = pointer.y - this.cameraOffsetY;
    }
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer) {
    if (this.isDragging) {
      const dx = Math.abs(pointer.x - this.dragStartX - this.cameraOffsetX);
      const dy = Math.abs(pointer.y - this.dragStartY - this.cameraOffsetY);
      if (dx > 5 || dy > 5) {
        this.hasDragged = true;
      }
      this.cameraOffsetX = pointer.x - this.dragStartX;
      this.cameraOffsetY = pointer.y - this.dragStartY;
      this.renderScene();
    } else {
      const { q, r } = this.screenToHex(pointer.x, pointer.y);
      this.onHexHover?.(q, r);
    }
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer) {
    if (this.isDragging && !this.hasDragged) {
      const { q, r } = this.screenToHex(pointer.x, pointer.y);
      this.onHexClick?.(q, r);
    }
    this.isDragging = false;
  }

  private handleWheel(_pointer: Phaser.Input.Pointer, _gameObjects: Phaser.GameObjects.GameObject[], _deltaX: number, deltaY: number) {
    const delta = deltaY > 0 ? -0.1 : 0.1;
    this.currentZoom = Phaser.Math.Clamp(this.currentZoom + delta, 0.5, 2.5);
    this.renderScene();
  }

  private screenToHex(screenX: number, screenY: number): { q: number; r: number } {
    const { x: playerIsoX, y: playerIsoY } = hexToIsometric(this.playerPosition.q, this.playerPosition.r);
    const offsetX = this.cameras.main.width / 2 - playerIsoX * this.currentZoom - this.cameraOffsetX;
    const offsetY = this.cameras.main.height / 2 - playerIsoY * this.currentZoom - this.cameraOffsetY;
    
    return isometricToHex(
      (screenX - offsetX) / this.currentZoom,
      (screenY - offsetY) / this.currentZoom
    );
  }

  private renderScene() {
    this.sceneContainer.removeAll(true);
    
    const { x: playerIsoX, y: playerIsoY } = hexToIsometric(this.playerPosition.q, this.playerPosition.r);
    const offsetX = this.cameras.main.width / 2 - playerIsoX * this.currentZoom - this.cameraOffsetX;
    const offsetY = this.cameras.main.height / 2 - playerIsoY * this.currentZoom - this.cameraOffsetY;
    
    this.sceneContainer.setPosition(offsetX, offsetY);
    this.sceneContainer.setScale(this.currentZoom);

    const sortedHexes = Array.from(this.zone.hexes.entries())
      .map(([, hex]) => hex)
      .sort((a, b) => (a.q + a.r) - (b.q + b.r));

    for (const hex of sortedHexes) {
      const isVisible = this.visibleHexes.has(hexKey(hex.q, hex.r));
      const isRevealed = hex.revealed || isVisible;
      
      if (!isRevealed) continue;

      const { x, y } = hexToIsometric(hex.q, hex.r);
      const depth = (hex.q + hex.r) * 10;
      
      const terrainKey = `terrain_${hex.terrain}`;
      if (this.textures.exists(terrainKey)) {
        const tile = this.add.image(x, y, terrainKey);
        tile.setDisplaySize(ISO_TILE_WIDTH * TILE_SCALE, ISO_TILE_HEIGHT * TILE_SCALE);
        tile.setAlpha(isVisible ? 1 : 0.5);
        tile.setDepth(depth);
        this.sceneContainer.add(tile);
      } else if (this.textures.exists('terrain_grass')) {
        const tile = this.add.image(x, y, 'terrain_grass');
        tile.setDisplaySize(ISO_TILE_WIDTH * TILE_SCALE, ISO_TILE_HEIGHT * TILE_SCALE);
        tile.setAlpha(isVisible ? 1 : 0.5);
        tile.setDepth(depth);
        this.sceneContainer.add(tile);
      }
      
      if (hex.object && hex.object !== 'none' && isVisible) {
        const objKey = `object_${hex.object}`;
        if (this.textures.exists(objKey)) {
          const isTree = hex.object.includes('tree');
          const objScale = isTree ? 0.12 : 0.08;
          
          const dq = hex.q - this.playerPosition.q;
          const dr = hex.r - this.playerPosition.r;
          const distToPlayer = Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr));
          
          const obj = this.add.image(x, y - 10, objKey);
          obj.setScale(objScale);
          obj.setOrigin(0.5, 0.85);
          obj.setDepth(depth + (isTree ? 8 : 5));
          if (distToPlayer <= 3) obj.setAlpha(0.35);
          this.sceneContainer.add(obj);
          
          const shadowAlpha = distToPlayer <= 3 ? 0.08 : 0.2;
          const shadow = this.add.ellipse(x, y + 5, 10 * objScale * 16, 5 * objScale * 16, 0x000000, shadowAlpha);
          shadow.setDepth(depth);
          this.sceneContainer.add(shadow);
        }
      }
      
      if (this.selectedHex && this.selectedHex.q === hex.q && this.selectedHex.r === hex.r) {
        const hw = ISO_TILE_WIDTH * TILE_SCALE / 2;
        const hh = ISO_TILE_HEIGHT * TILE_SCALE / 2;
        const graphics = this.add.graphics();
        graphics.lineStyle(3, 0xffd700, 1);
        graphics.fillStyle(0xffd700, 0.25);
        graphics.beginPath();
        graphics.moveTo(x - hw, y);
        graphics.lineTo(x, y - hh);
        graphics.lineTo(x + hw, y);
        graphics.lineTo(x, y + hh);
        graphics.closePath();
        graphics.strokePath();
        graphics.fillPath();
        graphics.setDepth(depth + 1);
        this.sceneContainer.add(graphics);
      } else if (this.highlightedHexes && this.highlightedHexes.has(hexKey(hex.q, hex.r))) {
        const hw = ISO_TILE_WIDTH * TILE_SCALE / 2;
        const hh = ISO_TILE_HEIGHT * TILE_SCALE / 2;
        const graphics = this.add.graphics();
        graphics.lineStyle(1.5, 0x60a5fa, 0.6);
        graphics.fillStyle(0x60a5fa, 0.08);
        graphics.beginPath();
        graphics.moveTo(x - hw, y);
        graphics.lineTo(x, y - hh);
        graphics.lineTo(x + hw, y);
        graphics.lineTo(x, y + hh);
        graphics.closePath();
        graphics.strokePath();
        graphics.fillPath();
        graphics.setDepth(depth + 1);
        this.sceneContainer.add(graphics);
      }
      
      if (!isVisible && isRevealed) {
        const hw = ISO_TILE_WIDTH * TILE_SCALE / 2;
        const hh = ISO_TILE_HEIGHT * TILE_SCALE / 2;
        const fog = this.add.graphics();
        fog.fillStyle(0x0a0a15, 0.5);
        fog.beginPath();
        fog.moveTo(x - hw, y);
        fog.lineTo(x, y - hh);
        fog.lineTo(x + hw, y);
        fog.lineTo(x, y + hh);
        fog.closePath();
        fog.fillPath();
        fog.setDepth(depth + 100);
        this.sceneContainer.add(fog);
      }
    }

    if (this.portals) {
      for (const portal of this.portals) {
        if (!this.visibleHexes.has(hexKey(portal.position.q, portal.position.r))) continue;
        
        const { x, y } = hexToIsometric(portal.position.q, portal.position.r);
        const depth = (portal.position.q + portal.position.r) * 10 + 2;
        
        const portalColor = portal.isLocked ? 0xef4444 : 0x8b5cf6;
        const portalGlow = portal.isLocked ? 0xfca5a5 : 0xc4b5fd;
        
        for (let i = 4; i > 0; i--) {
          const ring = this.add.circle(x, y - 15, 18 + i * 6, portalGlow, 0.08 - i * 0.015);
          ring.setDepth(depth);
          this.sceneContainer.add(ring);
        }
        
        const frame = this.add.rectangle(x, y - 17.5, 32, 45, 0x4a4a4a, 0.9);
        frame.setStrokeStyle(2, 0x6b6b6b);
        frame.setDepth(depth + 1);
        this.sceneContainer.add(frame);
        
        const inner = this.add.rectangle(x, y - 17.5, 24, 37, portalColor, 0.85);
        inner.setDepth(depth + 2);
        this.sceneContainer.add(inner);
        
        const core = this.add.circle(x, y - 18, 8, 0xffffff, 0.6);
        core.setDepth(depth + 3);
        this.sceneContainer.add(core);
        
        const labelText = portal.isLocked ? 'Locked' : portal.targetZoneId.replace(/_/g, ' ').slice(0, 12);
        const label = this.add.text(x, y + 15, labelText, {
          fontFamily: 'Arial, sans-serif',
          fontSize: '9px',
          fontStyle: 'bold',
          color: portal.isLocked ? '#fca5a5' : '#c4b5fd',
          stroke: '#000000',
          strokeThickness: 2,
        });
        label.setOrigin(0.5, 0.5);
        label.setDepth(depth + 4);
        this.sceneContainer.add(label);
      }
    }

    for (const entity of this.entities) {
      if (!this.visibleHexes.has(hexKey(entity.position.q, entity.position.r))) continue;
      
      const { x, y } = hexToIsometric(entity.position.q, entity.position.r);
      const depth = (entity.position.q + entity.position.r) * 10 + 3;
      
      if (entity.type === 'player') {
        for (let i = 3; i > 0; i--) {
          const glow = this.add.circle(x, y - 10, 20 + i * 8, 0x4ade80, 0.12 - i * 0.03);
          glow.setDepth(depth - 1);
          this.sceneContainer.add(glow);
        }
        const coreGlow = this.add.circle(x, y - 10, 16, 0x22c55e, 0.4);
        coreGlow.setDepth(depth - 1);
        this.sceneContainer.add(coreGlow);
      }
      
      let circleColor: number;
      switch (entity.type) {
        case 'player': circleColor = 0x22c55e; break;
        case 'ally': case 'companion': circleColor = 0x3b82f6; break;
        case 'enemy': circleColor = 0xef4444; break;
        default: circleColor = 0xfbbf24;
      }
      
      const ellipse = this.add.ellipse(x, y + 5, 36, 18, circleColor, 0.5);
      ellipse.setStrokeStyle(2, circleColor);
      ellipse.setDepth(depth);
      this.sceneContainer.add(ellipse);
      
      const charKey = `char_${entity.spriteType || entity.type}`;
      const fallbackKey = `char_${entity.type}`;
      
      if (this.textures.exists(charKey)) {
        const sprite = this.add.image(x, y + 8, charKey);
        sprite.setScale(0.08);
        sprite.setOrigin(0.5, 1.0);
        sprite.setDepth(depth + 1);
        this.sceneContainer.add(sprite);
      } else if (this.textures.exists(fallbackKey)) {
        const sprite = this.add.image(x, y + 8, fallbackKey);
        sprite.setScale(0.08);
        sprite.setOrigin(0.5, 1.0);
        sprite.setDepth(depth + 1);
        this.sceneContainer.add(sprite);
      } else {
        let bodyColor: number;
        let headColor = 0xf5deb3;
        switch (entity.type) {
          case 'player': bodyColor = 0x3b82f6; break;
          case 'ally': case 'companion': bodyColor = 0x22c55e; break;
          case 'enemy': bodyColor = 0xef4444; headColor = 0x8b4513; break;
          default: bodyColor = 0xfbbf24;
        }
        
        const head = this.add.circle(x, y - 22, 8, headColor);
        head.setDepth(depth + 1);
        this.sceneContainer.add(head);
        
        const body = this.add.rectangle(x, y - 3, 20, 22, bodyColor);
        body.setDepth(depth + 1);
        this.sceneContainer.add(body);
      }
      
      if (entity.hp !== undefined && entity.maxHp !== undefined) {
        const hpBg = this.add.rectangle(x, y - 38.5, 44, 7, 0x1a1a1a);
        hpBg.setStrokeStyle(1, 0x333333);
        hpBg.setDepth(depth + 2);
        this.sceneContainer.add(hpBg);
        
        const hpPercent = Math.max(0, Math.min(1, entity.hp / entity.maxHp));
        const hpColor = hpPercent > 0.5 ? 0x22c55e : hpPercent > 0.25 ? 0xeab308 : 0xef4444;
        const hpWidth = 40 * hpPercent;
        
        if (hpWidth > 0) {
          const hpBar = this.add.rectangle(x - 20 + hpWidth / 2, y - 38.5, hpWidth, 3, hpColor);
          hpBar.setDepth(depth + 3);
          this.sceneContainer.add(hpBar);
        }
      }
      
      const nameLabel = this.add.text(x, y - 48, entity.name, {
        fontFamily: 'Arial, sans-serif',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#000000',
        strokeThickness: 3,
        align: 'center',
      });
      nameLabel.setOrigin(0.5, 1);
      nameLabel.setDepth(depth + 4);
      this.sceneContainer.add(nameLabel);
    }
  }
}

export function PhaserSceneRenderer({
  zone,
  playerPosition,
  entities,
  visibleHexes,
  selectedHex,
  highlightedHexes,
  portals,
  onHexClick,
  onHexHover
}: PhaserSceneRendererProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const sceneRef = useRef<IsometricMapScene | null>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    if (!containerRef.current || gameRef.current) return;

    const config: Phaser.Types.Core.GameConfig = {
      type: Phaser.AUTO,
      parent: containerRef.current,
      width: containerRef.current.clientWidth,
      height: containerRef.current.clientHeight,
      backgroundColor: '#1a1a2e',
      scene: IsometricMapScene,
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      render: {
        antialias: true,
        pixelArt: false,
      },
    };

    const game = new Phaser.Game(config);
    gameRef.current = game;

    game.events.once('ready', () => {
      const scene = game.scene.getScene('IsometricMapScene') as IsometricMapScene;
      sceneRef.current = scene;
      
      scene.scene.restart({
        zone,
        playerPosition,
        entities,
        visibleHexes,
        selectedHex,
        highlightedHexes,
        portals,
        onHexClick,
        onHexHover,
      });
      
      setIsReady(true);
    });

    return () => {
      if (gameRef.current) {
        gameRef.current.destroy(true);
        gameRef.current = null;
        sceneRef.current = null;
      }
    };
  }, []);

  const updateScene = useCallback(() => {
    if (sceneRef.current && isReady) {
      sceneRef.current.updateData({
        zone,
        playerPosition,
        entities,
        visibleHexes,
        selectedHex,
        highlightedHexes,
        portals,
      });
    }
  }, [zone, playerPosition, entities, visibleHexes, selectedHex, highlightedHexes, portals, isReady]);

  useEffect(() => {
    updateScene();
  }, [updateScene]);

  return (
    <div
      ref={containerRef}
      className="w-full h-full cursor-grab active:cursor-grabbing"
      data-testid="phaser-scene-renderer"
    />
  );
}
