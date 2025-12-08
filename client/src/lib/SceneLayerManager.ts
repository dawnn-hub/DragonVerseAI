export type ZoneType = 'haunted_forest' | 'frozen_caverns' | 'ruined_temple' | 'boss_arena';

export interface SceneLayer {
  id: string;
  zIndex: number;
  opacity: number;
  visible: boolean;
  parallaxFactor: number;
}

export interface GroundTile {
  x: number;
  y: number;
  tileType: string;
  variant: number;
  rotation: number;
}

export interface SceneObject {
  id: string;
  x: number;
  y: number;
  objectType: string;
  variant: number;
  scale: number;
  zOffset: number;
  interactive: boolean;
}

export interface LightSource {
  id: string;
  x: number;
  y: number;
  radius: number;
  intensity: number;
  color: string;
  flicker: boolean;
  flickerSpeed: number;
  flickerAmount: number;
}

export interface WeatherParticle {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  opacity: number;
  lifetime: number;
  maxLifetime: number;
  type: 'snow' | 'rain' | 'fog' | 'dust' | 'ember' | 'leaf';
}

export interface AmbientLight {
  color: string;
  intensity: number;
  direction: { x: number; y: number };
}

export interface ZoneVisualPackage {
  zone: ZoneType;
  name: string;
  groundTiles: string[];
  decorations: string[];
  ambientLight: AmbientLight;
  fogColor: string;
  fogDensity: number;
  weatherType: 'none' | 'snow' | 'rain' | 'fog' | 'dust' | 'embers';
  weatherIntensity: number;
  musicTrack?: string;
  ambientSounds?: string[];
}

export interface SceneState {
  zone: ZoneType;
  groundLayer: GroundTile[];
  objectLayer: SceneObject[];
  lightSources: LightSource[];
  weatherParticles: WeatherParticle[];
  ambientLight: AmbientLight;
  fogColor: string;
  fogDensity: number;
  timeOfDay: number;
  viewOffset: { x: number; y: number };
}

const ZONE_PACKAGES: Record<ZoneType, ZoneVisualPackage> = {
  haunted_forest: {
    zone: 'haunted_forest',
    name: 'The Whispering Woods',
    groundTiles: ['grass_dark', 'moss', 'dead_leaves', 'mud', 'roots'],
    decorations: ['gnarled_tree', 'dead_tree', 'mushroom_cluster', 'tombstone', 'hanging_moss', 'fog_patch', 'will_o_wisp'],
    ambientLight: { color: '#1a2f1a', intensity: 0.3, direction: { x: 0.5, y: -0.8 } },
    fogColor: '#2a3a2a',
    fogDensity: 0.4,
    weatherType: 'fog',
    weatherIntensity: 0.6,
  },
  frozen_caverns: {
    zone: 'frozen_caverns',
    name: 'The Crystal Depths',
    groundTiles: ['ice', 'snow', 'frozen_stone', 'crystal_floor', 'permafrost'],
    decorations: ['ice_pillar', 'crystal_cluster', 'frozen_waterfall', 'snow_drift', 'icicle', 'glowing_fungi', 'frozen_skeleton'],
    ambientLight: { color: '#4a6a8a', intensity: 0.5, direction: { x: 0, y: -1 } },
    fogColor: '#8ab4d4',
    fogDensity: 0.2,
    weatherType: 'snow',
    weatherIntensity: 0.8,
  },
  ruined_temple: {
    zone: 'ruined_temple',
    name: 'The Shattered Sanctum',
    groundTiles: ['cracked_stone', 'marble', 'rubble', 'mosaic', 'sand'],
    decorations: ['broken_pillar', 'fallen_statue', 'altar', 'torch_sconce', 'ancient_chest', 'rune_circle', 'skeleton_pile'],
    ambientLight: { color: '#8a7a5a', intensity: 0.4, direction: { x: -0.3, y: -0.7 } },
    fogColor: '#6a5a4a',
    fogDensity: 0.3,
    weatherType: 'dust',
    weatherIntensity: 0.5,
  },
  boss_arena: {
    zone: 'boss_arena',
    name: 'The Final Threshold',
    groundTiles: ['obsidian', 'lava_crack', 'bone_floor', 'ritual_stone', 'void_tile'],
    decorations: ['demon_statue', 'soul_cage', 'blood_fountain', 'ritual_circle', 'bone_throne', 'floating_crystal', 'portal_frame'],
    ambientLight: { color: '#4a1a2a', intensity: 0.6, direction: { x: 0, y: 0 } },
    fogColor: '#2a0a1a',
    fogDensity: 0.5,
    weatherType: 'embers',
    weatherIntensity: 0.7,
  },
};

const GROUND_TILE_COLORS: Record<string, string[]> = {
  grass_dark: ['#1a3a1a', '#2a4a2a', '#1e3e1e'],
  moss: ['#2a5a2a', '#3a6a3a', '#1a4a1a'],
  dead_leaves: ['#4a3a2a', '#5a4a3a', '#3a2a1a'],
  mud: ['#3a2a1a', '#4a3a2a', '#2a1a0a'],
  roots: ['#2a1a0a', '#3a2a1a', '#4a3a2a'],
  ice: ['#8ab4d4', '#9ac4e4', '#7aa4c4'],
  snow: ['#e8f0f8', '#f0f8ff', '#d8e8f0'],
  frozen_stone: ['#6a7a8a', '#5a6a7a', '#7a8a9a'],
  crystal_floor: ['#a8c8e8', '#b8d8f8', '#98b8d8'],
  permafrost: ['#5a7a9a', '#4a6a8a', '#6a8aaa'],
  cracked_stone: ['#6a6a6a', '#5a5a5a', '#7a7a7a'],
  marble: ['#d8d8e0', '#e0e0e8', '#c8c8d0'],
  rubble: ['#5a5a5a', '#4a4a4a', '#6a6a6a'],
  mosaic: ['#8a7a6a', '#7a6a5a', '#9a8a7a'],
  sand: ['#c8b89a', '#d8c8aa', '#b8a88a'],
  obsidian: ['#1a1a2a', '#2a2a3a', '#0a0a1a'],
  lava_crack: ['#8a2a0a', '#aa4a2a', '#6a1a0a'],
  bone_floor: ['#d8d0c8', '#e0d8d0', '#c8c0b8'],
  ritual_stone: ['#3a2a4a', '#4a3a5a', '#2a1a3a'],
  void_tile: ['#0a0a1a', '#1a1a2a', '#000010'],
};

const DECORATION_CONFIGS: Record<string, { baseColor: string; accentColor: string; glowColor?: string; animated?: boolean }> = {
  gnarled_tree: { baseColor: '#2a1a0a', accentColor: '#1a3a1a' },
  dead_tree: { baseColor: '#3a2a1a', accentColor: '#2a1a0a' },
  mushroom_cluster: { baseColor: '#8a4a6a', accentColor: '#aa6a8a', glowColor: '#ff88aa', animated: true },
  tombstone: { baseColor: '#5a5a5a', accentColor: '#3a3a3a' },
  hanging_moss: { baseColor: '#3a5a3a', accentColor: '#2a4a2a' },
  fog_patch: { baseColor: '#4a5a4a', accentColor: '#6a7a6a', animated: true },
  will_o_wisp: { baseColor: '#88ffaa', accentColor: '#44ff88', glowColor: '#88ffaa', animated: true },
  ice_pillar: { baseColor: '#9ac4e4', accentColor: '#b8d8f8', glowColor: '#c8e8ff' },
  crystal_cluster: { baseColor: '#a8d8f8', accentColor: '#c8e8ff', glowColor: '#88ccff', animated: true },
  frozen_waterfall: { baseColor: '#88b4d4', accentColor: '#a8c4e4' },
  snow_drift: { baseColor: '#e8f0f8', accentColor: '#f8ffff' },
  icicle: { baseColor: '#a8c8e8', accentColor: '#c8e8ff' },
  glowing_fungi: { baseColor: '#4a8aaa', accentColor: '#6aaaca', glowColor: '#88ccff', animated: true },
  frozen_skeleton: { baseColor: '#c8d8e8', accentColor: '#a8b8c8' },
  broken_pillar: { baseColor: '#8a8a8a', accentColor: '#6a6a6a' },
  fallen_statue: { baseColor: '#7a7a7a', accentColor: '#5a5a5a' },
  altar: { baseColor: '#6a6a7a', accentColor: '#4a4a5a', glowColor: '#ffaa44' },
  torch_sconce: { baseColor: '#5a4a3a', accentColor: '#ff8844', glowColor: '#ffaa44', animated: true },
  ancient_chest: { baseColor: '#5a4a3a', accentColor: '#8a7a6a', glowColor: '#ffcc44' },
  rune_circle: { baseColor: '#4a3a5a', accentColor: '#8a6aaa', glowColor: '#aa88ff', animated: true },
  skeleton_pile: { baseColor: '#d8d0c8', accentColor: '#b8b0a8' },
  demon_statue: { baseColor: '#2a1a1a', accentColor: '#4a2a2a', glowColor: '#ff4444' },
  soul_cage: { baseColor: '#3a3a3a', accentColor: '#5a5a5a', glowColor: '#88aaff', animated: true },
  blood_fountain: { baseColor: '#4a2a2a', accentColor: '#8a1a1a', glowColor: '#ff2222', animated: true },
  ritual_circle: { baseColor: '#3a2a3a', accentColor: '#6a4a6a', glowColor: '#ff44aa', animated: true },
  bone_throne: { baseColor: '#d8d0c8', accentColor: '#a8a098' },
  floating_crystal: { baseColor: '#aa88ff', accentColor: '#cc88ff', glowColor: '#ff88ff', animated: true },
  portal_frame: { baseColor: '#2a1a3a', accentColor: '#4a2a5a', glowColor: '#aa44ff', animated: true },
};

export class SceneLayerManager {
  private state: SceneState;
  private particleIdCounter = 0;
  private animationTime = 0;

  constructor(zone: ZoneType = 'haunted_forest') {
    const pkg = ZONE_PACKAGES[zone];
    this.state = {
      zone,
      groundLayer: [],
      objectLayer: [],
      lightSources: [],
      weatherParticles: [],
      ambientLight: pkg.ambientLight,
      fogColor: pkg.fogColor,
      fogDensity: pkg.fogDensity,
      timeOfDay: 0.5,
      viewOffset: { x: 0, y: 0 },
    };
  }

  getState(): SceneState {
    return this.state;
  }

  getZonePackage(): ZoneVisualPackage {
    return ZONE_PACKAGES[this.state.zone];
  }

  setZone(zone: ZoneType): void {
    const pkg = ZONE_PACKAGES[zone];
    this.state.zone = zone;
    this.state.ambientLight = pkg.ambientLight;
    this.state.fogColor = pkg.fogColor;
    this.state.fogDensity = pkg.fogDensity;
    this.state.groundLayer = [];
    this.state.objectLayer = [];
    this.state.lightSources = [];
    this.state.weatherParticles = [];
  }

  generateGroundLayer(width: number, height: number, hexSize: number): void {
    const pkg = ZONE_PACKAGES[this.state.zone];
    this.state.groundLayer = [];

    for (let row = 0; row < height; row++) {
      for (let col = 0; col < width; col++) {
        const tileType = pkg.groundTiles[Math.floor(Math.random() * pkg.groundTiles.length)];
        const xOffset = row % 2 === 1 ? hexSize * 0.75 : 0;
        
        this.state.groundLayer.push({
          x: col * hexSize * 1.5 + xOffset,
          y: row * hexSize * 0.866,
          tileType,
          variant: Math.floor(Math.random() * 3),
          rotation: Math.floor(Math.random() * 6) * 60,
        });
      }
    }
  }

  generateDecorations(width: number, height: number, hexSize: number, density: number = 0.3): void {
    const pkg = ZONE_PACKAGES[this.state.zone];
    this.state.objectLayer = [];

    const numDecorations = Math.floor(width * height * density);
    
    for (let i = 0; i < numDecorations; i++) {
      const objectType = pkg.decorations[Math.floor(Math.random() * pkg.decorations.length)];
      const col = Math.random() * width;
      const row = Math.random() * height;
      const xOffset = Math.floor(row) % 2 === 1 ? hexSize * 0.75 : 0;

      this.state.objectLayer.push({
        id: `dec_${i}`,
        x: col * hexSize * 1.5 + xOffset + (Math.random() - 0.5) * hexSize * 0.5,
        y: row * hexSize * 0.866 + (Math.random() - 0.5) * hexSize * 0.3,
        objectType,
        variant: Math.floor(Math.random() * 3),
        scale: 0.8 + Math.random() * 0.4,
        zOffset: Math.random() * 10,
        interactive: objectType === 'ancient_chest' || objectType === 'altar',
      });
    }

    this.state.objectLayer.sort((a, b) => a.y - b.y);
  }

  addLightSource(x: number, y: number, options: Partial<LightSource> = {}): string {
    const id = `light_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    this.state.lightSources.push({
      id,
      x,
      y,
      radius: options.radius ?? 100,
      intensity: options.intensity ?? 0.8,
      color: options.color ?? '#ffaa44',
      flicker: options.flicker ?? true,
      flickerSpeed: options.flickerSpeed ?? 3,
      flickerAmount: options.flickerAmount ?? 0.2,
    });
    return id;
  }

  removeLightSource(id: string): void {
    this.state.lightSources = this.state.lightSources.filter(l => l.id !== id);
  }

  spawnWeatherParticle(): void {
    const pkg = ZONE_PACKAGES[this.state.zone];
    if (pkg.weatherType === 'none') return;

    const id = `wp_${this.particleIdCounter++}`;
    const viewWidth = 1200;
    const viewHeight = 800;

    let particle: WeatherParticle;

    switch (pkg.weatherType) {
      case 'snow':
        particle = {
          id,
          x: Math.random() * viewWidth,
          y: -10,
          vx: (Math.random() - 0.5) * 20,
          vy: 30 + Math.random() * 20,
          size: 2 + Math.random() * 4,
          opacity: 0.5 + Math.random() * 0.5,
          lifetime: 0,
          maxLifetime: 10000,
          type: 'snow',
        };
        break;

      case 'rain':
        particle = {
          id,
          x: Math.random() * viewWidth,
          y: -10,
          vx: -20,
          vy: 200 + Math.random() * 100,
          size: 1 + Math.random() * 2,
          opacity: 0.3 + Math.random() * 0.4,
          lifetime: 0,
          maxLifetime: 3000,
          type: 'rain',
        };
        break;

      case 'fog':
        particle = {
          id,
          x: Math.random() * viewWidth,
          y: Math.random() * viewHeight,
          vx: 5 + Math.random() * 10,
          vy: (Math.random() - 0.5) * 5,
          size: 50 + Math.random() * 100,
          opacity: 0.1 + Math.random() * 0.2,
          lifetime: 0,
          maxLifetime: 15000,
          type: 'fog',
        };
        break;

      case 'dust':
        particle = {
          id,
          x: Math.random() * viewWidth,
          y: Math.random() * viewHeight,
          vx: 10 + Math.random() * 20,
          vy: -5 + Math.random() * 10,
          size: 1 + Math.random() * 3,
          opacity: 0.3 + Math.random() * 0.4,
          lifetime: 0,
          maxLifetime: 8000,
          type: 'dust',
        };
        break;

      case 'embers':
        particle = {
          id,
          x: Math.random() * viewWidth,
          y: viewHeight + 10,
          vx: (Math.random() - 0.5) * 30,
          vy: -50 - Math.random() * 50,
          size: 2 + Math.random() * 4,
          opacity: 0.6 + Math.random() * 0.4,
          lifetime: 0,
          maxLifetime: 5000,
          type: 'ember',
        };
        break;

      default:
        return;
    }

    this.state.weatherParticles.push(particle);
  }

  update(deltaMs: number): void {
    this.animationTime += deltaMs;
    const deltaSec = deltaMs / 1000;
    const pkg = ZONE_PACKAGES[this.state.zone];

    for (const light of this.state.lightSources) {
      if (light.flicker) {
        const flickerPhase = Math.sin(this.animationTime * light.flickerSpeed * 0.01);
        light.intensity = 0.8 + flickerPhase * light.flickerAmount;
      }
    }

    for (let i = this.state.weatherParticles.length - 1; i >= 0; i--) {
      const p = this.state.weatherParticles[i];
      p.x += p.vx * deltaSec;
      p.y += p.vy * deltaSec;
      p.lifetime += deltaMs;

      if (p.lifetime > p.maxLifetime || p.y > 900 || p.y < -50 || p.x > 1300 || p.x < -100) {
        this.state.weatherParticles.splice(i, 1);
      }
    }

    const targetParticleCount = Math.floor(50 * pkg.weatherIntensity);
    while (this.state.weatherParticles.length < targetParticleCount) {
      this.spawnWeatherParticle();
    }
  }

  getGroundTileColor(tileType: string, variant: number): string {
    const colors = GROUND_TILE_COLORS[tileType];
    if (!colors) return '#333333';
    return colors[variant % colors.length];
  }

  getDecorationConfig(objectType: string): typeof DECORATION_CONFIGS[string] | undefined {
    return DECORATION_CONFIGS[objectType];
  }

  setTimeOfDay(time: number): void {
    this.state.timeOfDay = Math.max(0, Math.min(1, time));
    const pkg = ZONE_PACKAGES[this.state.zone];
    
    const nightFactor = Math.cos(time * Math.PI * 2) * 0.5 + 0.5;
    this.state.ambientLight = {
      ...pkg.ambientLight,
      intensity: pkg.ambientLight.intensity * (0.3 + 0.7 * (1 - nightFactor)),
    };
  }

  setViewOffset(x: number, y: number): void {
    this.state.viewOffset = { x, y };
  }

  static getZonePackages(): Record<ZoneType, ZoneVisualPackage> {
    return ZONE_PACKAGES;
  }
}
