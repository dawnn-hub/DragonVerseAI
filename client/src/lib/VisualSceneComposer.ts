import { SceneLayerManager, type ZoneType, type SceneState } from './SceneLayerManager';

export type BiomeType = 'forest' | 'cavern' | 'ruins' | 'arctic' | 'swamp' | 'desert' | 'dungeon' | 'boss_arena';

export interface ViewState {
  offsetX: number;
  offsetY: number;
  scale: number;
  width: number;
  height: number;
}

export interface ComposerConfig {
  biome: BiomeType;
  mapWidth: number;
  mapHeight: number;
  hexSize: number;
  decorationDensity?: number;
  weatherIntensity?: number;
  timeOfDay?: number;
}

const BIOME_TO_ZONE: Record<BiomeType, ZoneType> = {
  forest: 'haunted_forest',
  cavern: 'frozen_caverns',
  ruins: 'ruined_temple',
  arctic: 'frozen_caverns',
  swamp: 'haunted_forest',
  desert: 'ruined_temple',
  dungeon: 'ruined_temple',
  boss_arena: 'boss_arena',
};

const BIOME_LIGHT_CONFIGS: Record<BiomeType, { color: string; radius: number; flicker: boolean; flickerAmount: number }[]> = {
  forest: [
    { color: '#44ff88', radius: 100, flicker: true, flickerAmount: 0.3 },
    { color: '#88ffaa', radius: 60, flicker: true, flickerAmount: 0.2 },
  ],
  cavern: [
    { color: '#88ccff', radius: 120, flicker: false, flickerAmount: 0 },
    { color: '#aaddff', radius: 80, flicker: true, flickerAmount: 0.1 },
  ],
  ruins: [
    { color: '#ffaa44', radius: 80, flicker: true, flickerAmount: 0.4 },
    { color: '#ff8822', radius: 60, flicker: true, flickerAmount: 0.3 },
  ],
  arctic: [
    { color: '#aaccff', radius: 150, flicker: false, flickerAmount: 0 },
  ],
  swamp: [
    { color: '#88ff88', radius: 70, flicker: true, flickerAmount: 0.5 },
    { color: '#44aa44', radius: 50, flicker: true, flickerAmount: 0.4 },
  ],
  desert: [
    { color: '#ffdd88', radius: 200, flicker: false, flickerAmount: 0 },
  ],
  dungeon: [
    { color: '#ff8844', radius: 60, flicker: true, flickerAmount: 0.5 },
    { color: '#ff6622', radius: 50, flicker: true, flickerAmount: 0.4 },
  ],
  boss_arena: [
    { color: '#ff4444', radius: 200, flicker: true, flickerAmount: 0.4 },
    { color: '#aa22ff', radius: 100, flicker: true, flickerAmount: 0.3 },
  ],
};

export class VisualSceneComposer {
  private sceneManager: SceneLayerManager;
  private viewState: ViewState;
  private config: ComposerConfig;
  private initialized: boolean = false;

  constructor(config: ComposerConfig) {
    this.config = config;
    this.viewState = {
      offsetX: 0,
      offsetY: 0,
      scale: 1,
      width: config.mapWidth * config.hexSize,
      height: config.mapHeight * config.hexSize,
    };

    const zoneType = BIOME_TO_ZONE[config.biome];
    this.sceneManager = new SceneLayerManager(zoneType);
  }

  initialize(): void {
    if (this.initialized) return;

    const { mapWidth, mapHeight, hexSize, decorationDensity = 0.25 } = this.config;

    this.sceneManager.generateGroundLayer(mapWidth, mapHeight, hexSize);
    this.sceneManager.generateDecorations(mapWidth, mapHeight, hexSize, decorationDensity);

    const lightConfigs = BIOME_LIGHT_CONFIGS[this.config.biome];
    const centerX = (mapWidth * hexSize) / 2;
    const centerY = (mapHeight * hexSize) / 2;

    lightConfigs.forEach((light, index) => {
      const angle = (index / lightConfigs.length) * Math.PI * 2;
      const distance = Math.min(centerX, centerY) * 0.6;
      const x = centerX + Math.cos(angle) * distance;
      const y = centerY + Math.sin(angle) * distance;

      this.sceneManager.addLightSource(x, y, {
        radius: light.radius,
        color: light.color,
        flicker: light.flicker,
        flickerAmount: light.flickerAmount,
      });
    });

    this.sceneManager.addLightSource(centerX, centerY, {
      radius: 150,
      color: lightConfigs[0]?.color || '#ffaa44',
      flicker: true,
      flickerAmount: 0.2,
    });

    if (this.config.timeOfDay !== undefined) {
      this.sceneManager.setTimeOfDay(this.config.timeOfDay);
    }

    this.initialized = true;
  }

  getSceneManager(): SceneLayerManager {
    return this.sceneManager;
  }

  getState(): SceneState {
    return this.sceneManager.getState();
  }

  getViewState(): ViewState {
    return this.viewState;
  }

  setBiome(biome: BiomeType): void {
    if (biome === this.config.biome) return;

    this.config.biome = biome;
    const zoneType = BIOME_TO_ZONE[biome];
    this.sceneManager.setZone(zoneType);
    this.initialized = false;
    this.initialize();
  }

  setViewOffset(offsetX: number, offsetY: number): void {
    this.viewState.offsetX = offsetX;
    this.viewState.offsetY = offsetY;
    this.sceneManager.setViewOffset(offsetX, offsetY);
  }

  setScale(scale: number): void {
    this.viewState.scale = Math.max(0.5, Math.min(2, scale));
  }

  centerOnPosition(hexQ: number, hexR: number, hexSize: number): void {
    const x = hexQ * hexSize * 1.5;
    const yOffset = hexQ % 2 === 1 ? hexSize * 0.5 : 0;
    const y = hexR * hexSize * 0.866 + yOffset;

    this.setViewOffset(
      x - this.viewState.width / 2,
      y - this.viewState.height / 2
    );
  }

  setWeatherIntensity(intensity: number): void {
    const pkg = this.sceneManager.getZonePackage();
    const state = this.sceneManager.getState();
    state.fogDensity = pkg.fogDensity * intensity;
  }

  setTimeOfDay(time: number): void {
    this.sceneManager.setTimeOfDay(time);
  }

  update(deltaMs: number): void {
    this.sceneManager.update(deltaMs);
  }

  addDynamicLight(x: number, y: number, color: string, radius: number): string {
    return this.sceneManager.addLightSource(x, y, {
      color,
      radius,
      flicker: true,
      flickerAmount: 0.3,
    });
  }

  removeDynamicLight(id: string): void {
    this.sceneManager.removeLightSource(id);
  }

  triggerZoneTransition(newBiome: BiomeType): void {
    this.setBiome(newBiome);
  }

  static mapQuestBiomeToComposerBiome(questBiome: string): BiomeType {
    const mapping: Record<string, BiomeType> = {
      'forest': 'forest',
      'woodland': 'forest',
      'haunted_forest': 'forest',
      'dark_forest': 'forest',
      'cavern': 'cavern',
      'cave': 'cavern',
      'underground': 'cavern',
      'ice_cave': 'arctic',
      'frozen': 'arctic',
      'arctic': 'arctic',
      'tundra': 'arctic',
      'ruins': 'ruins',
      'temple': 'ruins',
      'ancient': 'ruins',
      'swamp': 'swamp',
      'marsh': 'swamp',
      'bog': 'swamp',
      'desert': 'desert',
      'wasteland': 'desert',
      'dungeon': 'dungeon',
      'crypt': 'dungeon',
      'tomb': 'dungeon',
      'boss': 'boss_arena',
      'boss_arena': 'boss_arena',
      'final': 'boss_arena',
    };

    const lowercaseBiome = questBiome.toLowerCase();
    
    for (const [key, value] of Object.entries(mapping)) {
      if (lowercaseBiome.includes(key)) {
        return value;
      }
    }

    return 'forest';
  }
}
