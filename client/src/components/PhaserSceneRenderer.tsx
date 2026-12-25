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

import treeSheet from '../assets/living-table-trees.png';
import {modelOpacity,treeModel} from '../lib/livingTable';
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

interface SpellTargetingProps {
  rangeHexes?: Set<string>;
  aoePreviewHexes?: Set<string>;
  aoeType?: 'sphere' | 'cone' | 'line' | 'cube' | 'cylinder' | 'square' | 'single';
}

interface PhaserSceneRendererProps {
  zone: MapZone;
  playerPosition: Position;
  entities: Entity[];
  visibleHexes: Set<string>;
  revealedHexes?: Set<string>;
  selectedHex?: Position | null;
  highlightedHexes?: Set<string>;
  portals?: PortalData[];
  spellTargeting?: SpellTargetingProps;
  onHexClick?: (q: number, r: number) => void;
  onHexHover?: (q: number, r: number | null) => void;
  onSpellEffect?: { type: string; targetId: string; sourceId: string } | null;
  onCombatEffect?: { type: 'attack' | 'hit' | 'miss' | 'critical'; targetId: string; damage?: number } | null;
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

interface EntityGameObject {
  container: Phaser.GameObjects.Container;
  sprite: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics;
  hpBar?: Phaser.GameObjects.Graphics;
  hpBarBg?: Phaser.GameObjects.Rectangle;
  nameLabel: Phaser.GameObjects.Text;
  selectionCircle: Phaser.GameObjects.Ellipse;

  idleTween?: Phaser.Tweens.Tween;
  lastPosition: Position;
  lastHp?: number;
}

class IsometricMapScene extends Phaser.Scene {
  private zone!: MapZone;
  private playerPosition!: Position;
  private entities!: Entity[];
  private visibleHexes!: Set<string>;
  private revealedHexes!: Set<string>;
  private selectedHex?: Position | null;
  private highlightedHexes?: Set<string>;
  private spellTargeting?: SpellTargetingProps;
  private portals?: PortalData[];
  private spellOverlayLayer!: Phaser.GameObjects.Container;
  private onHexClick?: (q: number, r: number) => void;
  private onHexHover?: (q: number, r: number | null) => void;
  
  private sceneContainer!: Phaser.GameObjects.Container;
  private terrainLayer!: Phaser.GameObjects.Container;
  private scenery:{model:Phaser.GameObjects.Image;width:number}[]=[];
  private shadowLayer!: Phaser.GameObjects.Container;
  private objectLayer!: Phaser.GameObjects.Container;
  private entityLayer!: Phaser.GameObjects.Container;
  private effectLayer!: Phaser.GameObjects.Container;
  private fogLayer!: Phaser.GameObjects.Container;
  
  private entityObjects: Map<string, EntityGameObject> = new Map();
  private particleEmitters: Map<string, Phaser.GameObjects.Particles.ParticleEmitter> = new Map();
  
  private isDragging = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private cameraOffsetX = 0;
  private cameraOffsetY = 0;
  private currentZoom = 1;
  private hasDragged = false;
  private assetsLoaded = false;
  private terrainRendered = false;
  private lastZoneId = '';

  constructor() {
    super({ key: 'IsometricMapScene' });
  }

  init(data: {
    zone: MapZone;
    playerPosition: Position;
    entities: Entity[];
    visibleHexes: Set<string>;
    revealedHexes?: Set<string>;
    selectedHex?: Position | null;
    highlightedHexes?: Set<string>;
    spellTargeting?: SpellTargetingProps;
    portals?: PortalData[];
    onHexClick?: (q: number, r: number) => void;
    onHexHover?: (q: number, r: number | null) => void;
  }) {
    this.zone = data.zone;
    this.playerPosition = data.playerPosition;
    this.entities = data.entities;
    this.visibleHexes = data.visibleHexes;
    this.revealedHexes = data.revealedHexes || data.visibleHexes;
    this.selectedHex = data.selectedHex;
    this.highlightedHexes = data.highlightedHexes;
    this.spellTargeting = data.spellTargeting;
    this.portals = data.portals;
    this.onHexClick = data.onHexClick;
    this.onHexHover = data.onHexHover;
  }

  preload() {
    // React supplies the zone on restart after Phaser's initial ready event.
    if(!this.zone)return;
    this.load.image('woodland',forestTile);
    this.load.spritesheet('table-trees',treeSheet,{frameWidth:627,frameHeight:627});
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
    if(!this.zone)return;
    if(!this.textures.exists('particle')){
      const dot=this.make.graphics({x:0,y:0},false);
      dot.fillStyle(0xffffff).fillCircle(4,4,4).generateTexture('particle',8,8);
      dot.destroy();
    }
    this.assetsLoaded = true;
    
    this.sceneContainer = this.add.container(0, 0);
    this.terrainLayer = this.add.container(0, 0);
    this.shadowLayer = this.add.container(0, 0);
    this.objectLayer = this.add.container(0, 0);
    this.spellOverlayLayer = this.add.container(0, 0);
    this.entityLayer = this.add.container(0, 0);
    this.effectLayer = this.add.container(0, 0);
    this.fogLayer = this.add.container(0, 0);
    
    this.sceneContainer.add([
      this.terrainLayer,
      this.shadowLayer,
      this.objectLayer,
      this.spellOverlayLayer,
      this.entityLayer,
      this.effectLayer,
      this.fogLayer
    ]);
    
    this.input.on('pointerdown', this.handlePointerDown, this);
    this.input.on('pointermove', this.handlePointerMove, this);
    this.input.on('pointerup', this.handlePointerUp, this);
    this.input.on('wheel', this.handleWheel, this);
    
    this.renderTerrain();
    this.renderEntities();
    this.updateCamera();
  }

  updateData(data: {
    zone: MapZone;
    playerPosition: Position;
    entities: Entity[];
    visibleHexes: Set<string>;
    revealedHexes?: Set<string>;
    selectedHex?: Position | null;
    highlightedHexes?: Set<string>;
    spellTargeting?: SpellTargetingProps;
    portals?: PortalData[];
    onHexClick?: (q: number, r: number) => void;
    onHexHover?: (q: number, r: number | null) => void;
  }) {
    const zoneChanged = this.zone?.id !== data.zone?.id;
    
    // Check if visibility contents changed (not just size)
    const oldVisibleKey = this.visibleHexes ? Array.from(this.visibleHexes).sort().join(',') : '';
    const newVisibleKey = data.visibleHexes ? Array.from(data.visibleHexes).sort().join(',') : '';
    const visibilityChanged = oldVisibleKey !== newVisibleKey;
    
    const oldRevealedKey = this.revealedHexes ? Array.from(this.revealedHexes).sort().join(',') : '';
    const newRevealedKey = data.revealedHexes ? Array.from(data.revealedHexes).sort().join(',') : '';
    const revealedChanged = oldRevealedKey !== newRevealedKey;
    
    // Check if spell targeting changed
    const oldSpellRange = this.spellTargeting?.rangeHexes?.size || 0;
    const newSpellRange = data.spellTargeting?.rangeHexes?.size || 0;
    const oldAoePreview = this.spellTargeting?.aoePreviewHexes?.size || 0;
    const newAoePreview = data.spellTargeting?.aoePreviewHexes?.size || 0;
    const spellTargetingChanged = oldSpellRange !== newSpellRange || oldAoePreview !== newAoePreview ||
      (this.spellTargeting?.aoeType !== data.spellTargeting?.aoeType);
    
    this.zone = data.zone;
    this.playerPosition = data.playerPosition;
    this.entities = data.entities;
    this.visibleHexes = data.visibleHexes;
    this.revealedHexes = data.revealedHexes || data.visibleHexes;
    this.selectedHex = data.selectedHex;
    this.highlightedHexes = data.highlightedHexes;
    this.spellTargeting = data.spellTargeting;
    const portalsChanged = this.portals?.some((p, i) => p.isLocked !== data.portals?.[i]?.isLocked) || this.portals?.length !== data.portals?.length;
    this.portals = data.portals;
    
    // Update callbacks to ensure they reference current props
    if (data.onHexClick) this.onHexClick = data.onHexClick;
    if (data.onHexHover) this.onHexHover = data.onHexHover;
    
    if (this.assetsLoaded) {
      // Re-render terrain when zone changes or visibility/revealed hexes change (for fog updates)
      if (zoneChanged || visibilityChanged || revealedChanged || portalsChanged) {
        this.terrainRendered = false;
        this.renderTerrain();
      }
      // Always update spell overlay when targeting changes
      if (spellTargetingChanged || this.spellTargeting) {
        this.renderSpellOverlay();
      }
      this.renderEntities();
      this.updateCamera();
    }
  }
  
  private renderSpellOverlay() {
    this.spellOverlayLayer.removeAll(true);
    
    if (!this.spellTargeting) return;
    
    const { rangeHexes, aoePreviewHexes, aoeType } = this.spellTargeting;
    const hw = ISO_TILE_WIDTH * TILE_SCALE / 2;
    const hh = ISO_TILE_HEIGHT * TILE_SCALE / 2;
    
    // Render spell range hexes (purple outline for valid targets)
    if (rangeHexes && rangeHexes.size > 0) {
      for (const key of rangeHexes) {
        const [q, r] = key.split(',').map(Number);
        const { x, y } = hexToIsometric(q, r);
        const depth = (q + r) * 10 + 1;
        
        // Skip if it's part of AoE preview (will be rendered separately)
        if (aoePreviewHexes?.has(key)) continue;
        
        const graphics = this.add.graphics();
        graphics.lineStyle(2, 0x9966ff, 0.6);
        graphics.fillStyle(0x9966ff, 0.15);
        graphics.beginPath();
        graphics.moveTo(x - hw, y);
        graphics.lineTo(x, y - hh);
        graphics.lineTo(x + hw, y);
        graphics.lineTo(x, y + hh);
        graphics.closePath();
        graphics.strokePath();
        graphics.fillPath();
        graphics.setDepth(depth);
        this.spellOverlayLayer.add(graphics);
      }
    }
    
    // Render AoE preview hexes (colored based on AoE type)
    if (aoePreviewHexes && aoePreviewHexes.size > 0) {
      let aoeColor = 0xff6600; // Default orange
      let aoeAlpha = 0.4;
      
      switch (aoeType) {
        case 'sphere':
        case 'cylinder':
          aoeColor = 0xff4400; // Red/orange for explosion
          break;
        case 'cone':
          aoeColor = 0xffaa00; // Yellow/orange for cone
          break;
        case 'line':
          aoeColor = 0x00aaff; // Blue for line (lightning)
          break;
        case 'cube':
        case 'square':
          aoeColor = 0x44ff44; // Green for cube
          break;
        case 'single':
          aoeColor = 0xff0000; // Red for single target
          aoeAlpha = 0.5;
          break;
      }
      
      for (const key of aoePreviewHexes) {
        const [q, r] = key.split(',').map(Number);
        const { x, y } = hexToIsometric(q, r);
        const depth = (q + r) * 10 + 2;
        
        const graphics = this.add.graphics();
        graphics.lineStyle(2.5, aoeColor, 0.9);
        graphics.fillStyle(aoeColor, aoeAlpha);
        graphics.beginPath();
        graphics.moveTo(x - hw, y);
        graphics.lineTo(x, y - hh);
        graphics.lineTo(x + hw, y);
        graphics.lineTo(x, y + hh);
        graphics.closePath();
        graphics.strokePath();
        graphics.fillPath();
        graphics.setDepth(depth);
        this.spellOverlayLayer.add(graphics);
      }
    }
  }

  playSpellEffect(type: string, targetId: string) {
    const entityObj = this.entityObjects.get(targetId);
    if (!entityObj) return;
    
    const { x, y } = entityObj.container;
    
    let color: number;
    let particleCount: number;
    let speed: number;
    let lifespan: number;
    
    switch (type) {
      case 'fire':
      case 'fire_bolt':
      case 'fireball':
        color = 0xff4400;
        particleCount = 30;
        speed = 100;
        lifespan = 800;
        this.createFireEffect(x, y - 20);
        break;
      case 'ice':
      case 'ray_of_frost':
      case 'ice_storm':
        color = 0x66ccff;
        particleCount = 25;
        speed = 80;
        lifespan = 600;
        this.createIceEffect(x, y - 20);
        break;
      case 'lightning':
      case 'shocking_grasp':
      case 'lightning_bolt':
        color = 0xffff00;
        particleCount = 40;
        speed = 200;
        lifespan = 300;
        this.createLightningEffect(x, y - 20);
        break;
      case 'heal':
      case 'cure_wounds':
      case 'healing_word':
        color = 0x44ff44;
        particleCount = 20;
        speed = 50;
        lifespan = 1000;
        this.createHealEffect(x, y - 20);
        break;
      default:
        color = 0xaa88ff;
        particleCount = 15;
        speed = 60;
        lifespan = 500;
        this.createMagicEffect(x, y - 20, color);
    }
  }

  private createAtmosphericFog(x: number, y: number, depth: number) {
    const hw = ISO_TILE_WIDTH * TILE_SCALE / 2;
    const hh = ISO_TILE_HEIGHT * TILE_SCALE / 2;
    
    // Create multiple layered fog elements for atmospheric effect
    
    // Base fog layer - semi-transparent with gradient-like effect using multiple overlapping shapes
    const baseFog = this.add.graphics();
    baseFog.fillStyle(0x1a1a2e, 0.4);
    baseFog.beginPath();
    baseFog.moveTo(x - hw, y);
    baseFog.lineTo(x, y - hh);
    baseFog.lineTo(x + hw, y);
    baseFog.lineTo(x, y + hh);
    baseFog.closePath();
    baseFog.fillPath();
    baseFog.setDepth(depth + 100);
    this.fogLayer.add(baseFog);
    
    // Add subtle inner fog layer for depth
    const innerFog = this.add.graphics();
    innerFog.fillStyle(0x2a2a4e, 0.25);
    innerFog.beginPath();
    innerFog.moveTo(x - hw * 0.7, y);
    innerFog.lineTo(x, y - hh * 0.7);
    innerFog.lineTo(x + hw * 0.7, y);
    innerFog.lineTo(x, y + hh * 0.7);
    innerFog.closePath();
    innerFog.fillPath();
    innerFog.setDepth(depth + 101);
    this.fogLayer.add(innerFog);
    
    // Add misty wisps using circles with varying opacity
    const wispCount = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < wispCount; i++) {
      const offsetX = (Math.random() - 0.5) * hw * 0.8;
      const offsetY = (Math.random() - 0.5) * hh * 0.6;
      const size = 8 + Math.random() * 12;
      const alpha = 0.08 + Math.random() * 0.12;
      
      const wisp = this.add.circle(x + offsetX, y + offsetY, size, 0x4a5568, alpha);
      wisp.setDepth(depth + 102);
      this.fogLayer.add(wisp);
    }
    
    // Add subtle edge glow for softer transitions
    const edgeGlow = this.add.graphics();
    edgeGlow.fillStyle(0x0f0f1a, 0.15);
    edgeGlow.beginPath();
    edgeGlow.moveTo(x - hw * 1.1, y);
    edgeGlow.lineTo(x, y - hh * 1.1);
    edgeGlow.lineTo(x + hw * 1.1, y);
    edgeGlow.lineTo(x, y + hh * 1.1);
    edgeGlow.closePath();
    edgeGlow.fillPath();
    edgeGlow.setDepth(depth + 99);
    this.fogLayer.add(edgeGlow);
  }

  private createFireEffect(x: number, y: number) {
    const particles = this.add.particles(x, y, 'particle', {
      speed: { min: 50, max: 150 },
      angle: { min: 250, max: 290 },
      scale: { start: 1.5, end: 0 },
      blendMode: 'ADD',
      lifespan: 600,
      tint: [0xff4400, 0xff8800, 0xffcc00],
      frequency: 20,
      quantity: 3,
      emitting: true
    });
    particles.setDepth(1000);
    this.effectLayer.add(particles);
    
    this.time.delayedCall(800, () => {
      particles.stop();
      this.time.delayedCall(600, () => particles.destroy());
    });
  }

  private createIceEffect(x: number, y: number) {
    const particles = this.add.particles(x, y, 'particle', {
      speed: { min: 30, max: 80 },
      angle: { min: 0, max: 360 },
      scale: { start: 1, end: 0.2 },
      alpha: { start: 1, end: 0 },
      blendMode: 'ADD',
      lifespan: 800,
      tint: [0x66ccff, 0xaaddff, 0xffffff],
      frequency: 30,
      quantity: 2,
      emitting: true
    });
    particles.setDepth(1000);
    this.effectLayer.add(particles);
    
    this.time.delayedCall(600, () => {
      particles.stop();
      this.time.delayedCall(800, () => particles.destroy());
    });
  }

  private createLightningEffect(x: number, y: number) {
    const flash = this.add.rectangle(x, y, 60, 80, 0xffff88, 0.8);
    flash.setDepth(999);
    this.effectLayer.add(flash);
    
    this.tweens.add({
      targets: flash,
      alpha: 0,
      scaleX: 1.5,
      scaleY: 1.5,
      duration: 150,
      yoyo: true,
      repeat: 2,
      onComplete: () => flash.destroy()
    });
    
    const particles = this.add.particles(x, y, 'particle', {
      speed: { min: 100, max: 250 },
      angle: { min: 0, max: 360 },
      scale: { start: 0.8, end: 0 },
      blendMode: 'ADD',
      lifespan: 200,
      tint: 0xffff00,
      frequency: 10,
      quantity: 5,
      emitting: true
    });
    particles.setDepth(1000);
    this.effectLayer.add(particles);
    
    this.time.delayedCall(400, () => {
      particles.stop();
      this.time.delayedCall(200, () => particles.destroy());
    });
  }

  private createHealEffect(x: number, y: number) {
    const particles = this.add.particles(x, y + 20, 'particle', {
      speed: { min: 20, max: 60 },
      angle: { min: 260, max: 280 },
      scale: { start: 1.2, end: 0 },
      alpha: { start: 1, end: 0 },
      blendMode: 'ADD',
      lifespan: 1200,
      tint: [0x44ff44, 0x88ff88, 0xaaffaa],
      frequency: 40,
      quantity: 2,
      emitting: true
    });
    particles.setDepth(1000);
    this.effectLayer.add(particles);
    
    const glow = this.add.circle(x, y, 30, 0x44ff44, 0.3);
    glow.setDepth(998);
    this.effectLayer.add(glow);
    
    this.tweens.add({
      targets: glow,
      scale: 1.5,
      alpha: 0,
      duration: 800,
      onComplete: () => glow.destroy()
    });
    
    this.time.delayedCall(1000, () => {
      particles.stop();
      this.time.delayedCall(1200, () => particles.destroy());
    });
  }

  private createMagicEffect(x: number, y: number, color: number) {
    const particles = this.add.particles(x, y, 'particle', {
      speed: { min: 30, max: 80 },
      angle: { min: 0, max: 360 },
      scale: { start: 1, end: 0 },
      blendMode: 'ADD',
      lifespan: 600,
      tint: color,
      frequency: 25,
      quantity: 2,
      emitting: true
    });
    particles.setDepth(1000);
    this.effectLayer.add(particles);
    
    this.time.delayedCall(500, () => {
      particles.stop();
      this.time.delayedCall(600, () => particles.destroy());
    });
  }

  playCombatEffect(type: 'attack' | 'hit' | 'miss' | 'critical', targetId: string, damage?: number) {
    const entityObj = this.entityObjects.get(targetId);
    if (!entityObj) return;
    
    const container = entityObj.container;
    
    switch (type) {
      case 'attack':
        this.tweens.add({
          targets: container,
          scaleX: 1.15,
          scaleY: 0.9,
          duration: 100,
          yoyo: true,
          ease: 'Power2'
        });
        break;
        
      case 'hit':
        this.tweens.add({
          targets: container,
          x: container.x + Phaser.Math.Between(-8, 8),
          duration: 50,
          yoyo: true,
          repeat: 3,
          ease: 'Power1'
        });
        
        const flash = this.add.rectangle(container.x, container.y - 20, 40, 50, 0xff0000, 0.6);
        flash.setDepth(container.depth + 1);
        this.effectLayer.add(flash);
        this.tweens.add({
          targets: flash,
          alpha: 0,
          duration: 200,
          onComplete: () => flash.destroy()
        });
        
        if (damage) {
          this.showDamageNumber(container.x, container.y - 50, damage, false);
        }
        break;
        
      case 'critical':
        this.tweens.add({
          targets: container,
          x: container.x + Phaser.Math.Between(-12, 12),
          duration: 40,
          yoyo: true,
          repeat: 5,
          ease: 'Power1'
        });
        
        const critFlash = this.add.rectangle(container.x, container.y - 20, 50, 60, 0xffff00, 0.8);
        critFlash.setDepth(container.depth + 1);
        this.effectLayer.add(critFlash);
        this.tweens.add({
          targets: critFlash,
          alpha: 0,
          scaleX: 1.5,
          scaleY: 1.5,
          duration: 300,
          onComplete: () => critFlash.destroy()
        });
        
        if (damage) {
          this.showDamageNumber(container.x, container.y - 50, damage, true);
        }
        break;
        
      case 'miss':
        const missText = this.add.text(container.x, container.y - 40, 'MISS', {
          fontFamily: 'Arial, sans-serif',
          fontSize: '14px',
          fontStyle: 'bold',
          color: '#888888',
          stroke: '#000000',
          strokeThickness: 2,
        });
        missText.setOrigin(0.5, 0.5);
        missText.setDepth(1000);
        this.effectLayer.add(missText);
        
        this.tweens.add({
          targets: missText,
          y: missText.y - 30,
          alpha: 0,
          duration: 800,
          ease: 'Power2',
          onComplete: () => missText.destroy()
        });
        break;
    }
  }

  private showDamageNumber(x: number, y: number, damage: number, isCritical: boolean) {
    const text = this.add.text(x, y, `-${damage}`, {
      fontFamily: 'Arial, sans-serif',
      fontSize: isCritical ? '20px' : '16px',
      fontStyle: 'bold',
      color: isCritical ? '#ffff00' : '#ff4444',
      stroke: '#000000',
      strokeThickness: 3,
    });
    text.setOrigin(0.5, 0.5);
    text.setDepth(1000);
    this.effectLayer.add(text);
    
    if (isCritical) {
      const critLabel = this.add.text(x, y - 18, 'CRIT!', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ff8800',
        stroke: '#000000',
        strokeThickness: 2,
      });
      critLabel.setOrigin(0.5, 0.5);
      critLabel.setDepth(1000);
      this.effectLayer.add(critLabel);
      
      this.tweens.add({
        targets: critLabel,
        y: critLabel.y - 40,
        alpha: 0,
        duration: 1200,
        ease: 'Power2',
        onComplete: () => critLabel.destroy()
      });
    }
    
    this.tweens.add({
      targets: text,
      y: text.y - 50,
      alpha: 0,
      duration: 1000,
      ease: 'Power2',
      onComplete: () => text.destroy()
    });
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
      this.updateCamera();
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
    this.updateCamera();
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

  private updateCamera() {
    const { x: playerIsoX, y: playerIsoY } = hexToIsometric(this.playerPosition.q, this.playerPosition.r);
    const offsetX = this.cameras.main.width / 2 - playerIsoX * this.currentZoom - this.cameraOffsetX;
    const offsetY = this.cameras.main.height / 2 - playerIsoY * this.currentZoom - this.cameraOffsetY;
    
    this.sceneContainer.setPosition(offsetX, offsetY);
    this.sceneContainer.setScale(this.currentZoom);
  }

  private clearPartyView(){
    const party=this.entities.filter(e=>e.type==='ally'||e.type==='companion')
      .filter(e=>this.visibleHexes.has(hexKey(e.position.q,e.position.r)))
      .map(e=>hexToIsometric(e.position.q,e.position.r));
    party.push(hexToIsometric(this.playerPosition.q,this.playerPosition.r));
    for(const {model,width} of this.scenery){
      const opacity=modelOpacity(model.x,model.y-5,width,model.displayHeight,party);
      if(model.alpha!==opacity)model.setAlpha(opacity);
    }
  }

  private renderTerrain() {
    this.terrainLayer.removeAll(true);
    this.shadowLayer.removeAll(true);
    this.objectLayer.removeAll(true);
    this.fogLayer.removeAll(true);

    this.scenery=[];
    const sortedHexes = Array.from(this.zone.hexes.entries())
      .map(([, hex]) => hex)
      .sort((a, b) => (a.q + a.r) - (b.q + b.r));

    for (const hex of sortedHexes) {
      const key = hexKey(hex.q, hex.r);
      const isVisible = this.visibleHexes.has(key);
      const isRevealed = this.revealedHexes.has(key) || hex.revealed || isVisible;
      
      if (!isRevealed) continue;

      const { x, y } = hexToIsometric(hex.q, hex.r);
      const depth = (hex.q + hex.r) * 10;
      
      const terrainKey = hex.terrain==="grass"&&hex.object.startsWith("tree_") ? "woodland" : `terrain_${hex.terrain}`;
      if (this.textures.exists(terrainKey)) {
        const tile = this.add.image(x, y, terrainKey);
        tile.setDisplaySize(ISO_TILE_WIDTH * TILE_SCALE, ISO_TILE_HEIGHT * TILE_SCALE);
        if(hex.terrain==="grass"){
          const variation=treeModel("ground",hex.q,hex.r);
          tile.setFlipX(variation.flip).setTint([0xc5b9a3,0xd4c6a6,0xc0b89f,0xd2bc9c][variation.height%4]);
        }
        tile.setAlpha(isVisible ? 1 : 0.5);
        tile.setDepth(depth);
        this.terrainLayer.add(tile);
      } else if (this.textures.exists('terrain_grass')) {
        const tile = this.add.image(x, y, 'terrain_grass');
        tile.setDisplaySize(ISO_TILE_WIDTH * TILE_SCALE, ISO_TILE_HEIGHT * TILE_SCALE);
        tile.setAlpha(isVisible ? 1 : 0.5);
        tile.setDepth(depth);
        this.terrainLayer.add(tile);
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
        this.terrainLayer.add(graphics);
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
        this.terrainLayer.add(graphics);
      }
      
      if ((hex.object !== "none" || hex.pointOfInterest === "treasure") && isVisible) {
        const treasure=hex.pointOfInterest==='treasure';
        const tree=!treasure&&hex.object.startsWith('tree_')?treeModel(hex.object,hex.q,hex.r):null;
        const objKey=treasure?'object_chest':tree?'table-trees':`object_${hex.object}`;
        if (this.textures.exists(objKey)) {
          const obj=this.add.image(x,y+5,objKey,tree?.frame).setOrigin(.5,.98);
          if(tree){
            obj.setScale(tree.height/obj.height).setFlipX(tree.flip).setTint(tree.tint);
          }else obj.setScale(.08);
          obj.setDepth(depth+5);
          const width=obj.displayWidth*(tree?.frame===1 ? .56 : 1);
          if(!treasure)this.scenery.push({model:obj,width});
          // Draw low shadows after all terrain and below all standing models.
          // The projected silhouette shares the roots, frame and facing of the tree.
          if(tree){
            const cast=this.add.image(x,y,objKey,tree.frame).setOrigin(.5,.98)
              .setFlipX(tree.flip).setScale(obj.scaleX*.66,obj.scaleY*.32)
              .setRotation(2.09).setTintFill(0x192017).setAlpha(.20);
            this.shadowLayer.add(cast);
          }
          const foot=Math.min(32,width*(tree?.frame===1 ? .60 : tree ? .38 : .54));
          for(const [size,alpha] of [[1.32,.10],[1,.18],[.68,.24]]){
            this.shadowLayer.add(this.add.ellipse(x,y+1,foot*size,foot*.33*size,0x211b13,alpha));
          }
          this.objectLayer.add(obj);
        }
      }
      
      if (!isVisible && isRevealed) {
        this.createAtmosphericFog(x, y, depth);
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
          this.objectLayer.add(ring);
        }
        
        const frame = this.add.rectangle(x, y - 17.5, 32, 45, 0x4a4a4a, 0.9);
        frame.setStrokeStyle(2, 0x6b6b6b);
        frame.setDepth(depth + 1);
        this.objectLayer.add(frame);
        
        const inner = this.add.rectangle(x, y - 17.5, 24, 37, portalColor, 0.85);
        inner.setDepth(depth + 2);
        this.objectLayer.add(inner);
        
        const core = this.add.circle(x, y - 18, 8, 0xffffff, 0.6);
        core.setDepth(depth + 3);
        this.objectLayer.add(core);
        
        this.tweens.add({
          targets: core,
          scale: 1.3,
          alpha: 0.3,
          duration: 1000,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut'
        });
        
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
        this.objectLayer.add(label);
      }
    }
    
    this.terrainRendered = true;
  }

  private renderEntities() {
    this.clearPartyView();
    const currentEntityIds = new Set(this.entities.map(e => e.id));
    
    for (const [id, entityObj] of this.entityObjects) {
      if (!currentEntityIds.has(id)) {
        entityObj.idleTween?.stop();
        entityObj.container.destroy();
        this.entityObjects.delete(id);
      }
    }

    for (const entity of this.entities) {
      if (!this.visibleHexes.has(hexKey(entity.position.q, entity.position.r))) {
        const existing = this.entityObjects.get(entity.id);
        if (existing) {
          existing.container.setVisible(false);
        }
        continue;
      }
      
      const { x: targetX, y: targetY } = hexToIsometric(entity.position.q, entity.position.r);
      const depth = (entity.position.q + entity.position.r) * 10 + 3;
      
      let entityObj = this.entityObjects.get(entity.id);
      
      if (!entityObj) {
        entityObj = this.createEntityObject(entity, targetX, targetY, depth);
        this.entityObjects.set(entity.id, entityObj);
        this.entityLayer.add(entityObj.container);
      } else {
        entityObj.container.setVisible(true);
        
        const lastPos = entityObj.lastPosition;
        if (lastPos.q !== entity.position.q || lastPos.r !== entity.position.r) {
          this.tweens.add({
            targets: entityObj.container,
            x: targetX,
            y: targetY,
            duration: 300,
            ease: 'Power2'
          });
          entityObj.lastPosition = { ...entity.position };
        }
        
        entityObj.container.setDepth(depth);
        
        if (entity.hp !== undefined && entity.maxHp !== undefined && entityObj.hpBar && entityObj.hpBarBg) {
          const hpPercent = Math.max(0, Math.min(1, entity.hp / entity.maxHp));
          const hpColor = hpPercent > 0.5 ? 0x22c55e : hpPercent > 0.25 ? 0xeab308 : 0xef4444;
          const hpWidth = 40 * hpPercent;
          
          entityObj.hpBar.clear();
          if (hpWidth > 0) {
            entityObj.hpBar.fillStyle(hpColor, 1);
            entityObj.hpBar.fillRoundedRect(-20, -60, hpWidth, 3, 1);
          }
          
          if (entityObj.lastHp !== undefined && entity.hp < entityObj.lastHp) {
            this.playCombatEffect('hit', entity.id, entityObj.lastHp - entity.hp);
          }
          entityObj.lastHp = entity.hp;
        }
      }
    }
  }

  private createEntityObject(entity: Entity, x: number, y: number, depth: number): EntityGameObject {
    const container = this.add.container(x, y);
    container.setDepth(depth);
    
    const circleColor=entity.type==='player'?0xffd47b:entity.type==='enemy'?0xd95c49:
      entity.type==='npc'?0xc8b694:0x82b9cf;
    // Low bevel and a narrow enamel rim keep team colors readable on busy terrain.
    container.add(this.add.ellipse(1,3,39,19,0x171009,.38));
    container.add(this.add.ellipse(0,2,36,18,0x372819));
    const selectionCircle=this.add.ellipse(0,0,36,18,0x514538,.95);
    selectionCircle.setStrokeStyle(entity.type==='player'?2:1.5,circleColor);
    container.add(selectionCircle);
    
    const charKey = `char_${entity.spriteType || entity.type}`;
    const fallbackKey = `char_${entity.type}`;
    
    let sprite: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics;
    
    // Sprites are now trimmed - small offset to anchor character feet on selection circle
    const spriteYOffset = 3;
    
    if (this.textures.exists(charKey)) {
      sprite = this.add.image(0, spriteYOffset, charKey);
      sprite.setScale(54/sprite.height);
      (sprite as Phaser.GameObjects.Image).setOrigin(0.5, 1.0);
    } else if (this.textures.exists(fallbackKey)) {
      sprite = this.add.image(0, spriteYOffset, fallbackKey);
      sprite.setScale(54/sprite.height);
      (sprite as Phaser.GameObjects.Image).setOrigin(0.5, 1.0);
    } else {
      sprite = this.add.graphics();
      let bodyColor: number;
      let headColor = 0xf5deb3;
      switch (entity.type) {
        case 'player': bodyColor = 0x3b82f6; break;
        case 'ally': case 'companion': bodyColor = 0x22c55e; break;
        case 'enemy': bodyColor = 0xef4444; headColor = 0x8b4513; break;
        default: bodyColor = 0xfbbf24;
      }
      (sprite as Phaser.GameObjects.Graphics).fillStyle(headColor, 1);
      (sprite as Phaser.GameObjects.Graphics).fillCircle(0, -22, 8);
      (sprite as Phaser.GameObjects.Graphics).fillStyle(bodyColor, 1);
      (sprite as Phaser.GameObjects.Graphics).fillRoundedRect(-10, -14, 20, 22, 4);
    }
    container.add(sprite);
    
    let hpBar: Phaser.GameObjects.Graphics | undefined;
    let hpBarBg: Phaser.GameObjects.Rectangle | undefined;
    
    if (entity.hp !== undefined && entity.maxHp !== undefined) {
      hpBarBg = this.add.rectangle(0, -58.5, 44, 7, 0x1a1a1a);
      hpBarBg.setStrokeStyle(1, 0x333333);
      container.add(hpBarBg);
      
      const hpPercent = Math.max(0, Math.min(1, entity.hp / entity.maxHp));
      const hpColor = hpPercent > 0.5 ? 0x22c55e : hpPercent > 0.25 ? 0xeab308 : 0xef4444;
      const hpWidth = 40 * hpPercent;
      
      hpBar = this.add.graphics();
      if (hpWidth > 0) {
        hpBar.fillStyle(hpColor, 1);
        hpBar.fillRoundedRect(-20, -60, hpWidth, 3, 1);
      }
      container.add(hpBar);
    }
    
    const nameLabel = this.add.text(0, hpBar ? -64 : -54, entity.name, {
      fontFamily: 'Arial, sans-serif',
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#ffffff',
      stroke: '#000000',
      strokeThickness: 3,
      align: 'center',
    });
    nameLabel.setOrigin(0.5, 1);
    container.add(nameLabel);
    
    const idleTween = sprite instanceof Phaser.GameObjects.Image ? this.tweens.add({
      targets: sprite,
      scaleY: sprite.scaleY * 0.98,
      duration: 800 + Math.random() * 400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    }) : undefined;
    
    return {
      container,
      sprite,
      hpBar,
      hpBarBg,
      nameLabel,
      selectionCircle,

      idleTween,
      lastPosition: { ...entity.position },
      lastHp: entity.hp
    };
  }
}

export function PhaserSceneRenderer({
  zone,
  playerPosition,
  entities,
  visibleHexes,
  revealedHexes,
  selectedHex,
  highlightedHexes,
  portals,
  spellTargeting,
  onHexClick,
  onHexHover,
  onSpellEffect,
  onCombatEffect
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
        revealedHexes,
        selectedHex,
        highlightedHexes,
        spellTargeting,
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
        revealedHexes,
        selectedHex,
        highlightedHexes,
        spellTargeting,
        portals,
        onHexClick,
        onHexHover,
      });
    }
  }, [zone, playerPosition, entities, visibleHexes, revealedHexes, selectedHex, highlightedHexes, spellTargeting, portals, isReady, onHexClick, onHexHover]);

  useEffect(() => {
    updateScene();
  }, [updateScene]);

  useEffect(() => {
    if (sceneRef.current && onSpellEffect) {
      sceneRef.current.playSpellEffect(onSpellEffect.type, onSpellEffect.targetId);
    }
  }, [onSpellEffect]);

  useEffect(() => {
    if (sceneRef.current && onCombatEffect) {
      sceneRef.current.playCombatEffect(onCombatEffect.type, onCombatEffect.targetId, onCombatEffect.damage);
    }
  }, [onCombatEffect]);

  return (
    <div
      ref={containerRef}
      className="w-full h-full cursor-grab active:cursor-grabbing"
      data-testid="phaser-scene-renderer"
    />
  );
}
