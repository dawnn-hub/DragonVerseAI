import type { BiomeType, TerrainType, ObjectType } from './mapEngine';
import type { VisualKit, ParticleEffect, LightingPreset, WeatherType } from './questSchema';

export interface TerrainPalette {
  baseColor: string;
  variationColors: string[];
  texture: 'smooth' | 'rough' | 'crystalline' | 'organic' | 'liquid' | 'patterned';
  reflectivity: number;
  roughness: number;
  elevation: 'flat' | 'low' | 'medium' | 'high' | 'variable';
}

export interface ObjectStyle {
  baseScale: number;
  scaleVariance: number;
  rotationVariance: number;
  clusterChance: number;
  clusterSize: [number, number];
  shadowIntensity: number;
  heightOffset: number;
  sway: boolean;
  swaySpeed?: number;
  swayAmount?: number;
}

export interface BiomeVisualProfile {
  biomeType: BiomeType;
  name: string;
  
  terrainPalettes: Record<TerrainType, TerrainPalette>;
  objectStyles: Partial<Record<ObjectType, ObjectStyle>>;
  
  lighting: {
    ambientColor: string;
    ambientIntensity: number;
    sunColor: string;
    sunAngle: number;
    sunIntensity: number;
    shadowColor: string;
    shadowSoftness: number;
  };
  
  atmosphere: {
    fogColor: string;
    fogDensity: number;
    fogStart: number;
    fogEnd: number;
    skyColor: string;
    haziness: number;
  };
  
  particles: ParticleEffect[];
  
  audio: {
    ambient: string[];
    footsteps: string;
    weather?: string;
  };
  
  vignette: {
    color: string;
    intensity: number;
    radius: number;
  };
  
  colorGrading: {
    saturation: number;
    contrast: number;
    brightness: number;
    temperature: number;
    tint: string;
  };
}

export const LIGHTING_PRESETS: Record<LightingPreset, Partial<BiomeVisualProfile['lighting']>> = {
  daylight: {
    ambientColor: '#ffffff',
    ambientIntensity: 0.8,
    sunColor: '#fffacd',
    sunAngle: 45,
    sunIntensity: 1.0,
    shadowColor: '#1a1a2e',
    shadowSoftness: 0.3,
  },
  dusk: {
    ambientColor: '#ff9966',
    ambientIntensity: 0.5,
    sunColor: '#ff6b35',
    sunAngle: 15,
    sunIntensity: 0.6,
    shadowColor: '#2a1a3a',
    shadowSoftness: 0.5,
  },
  night: {
    ambientColor: '#1a1a3a',
    ambientIntensity: 0.2,
    sunColor: '#6666aa',
    sunAngle: -30,
    sunIntensity: 0.3,
    shadowColor: '#0a0a1a',
    shadowSoftness: 0.8,
  },
  torchlit: {
    ambientColor: '#1a1010',
    ambientIntensity: 0.15,
    sunColor: '#ff9944',
    sunAngle: 0,
    sunIntensity: 0.0,
    shadowColor: '#000000',
    shadowSoftness: 0.9,
  },
  moonlit: {
    ambientColor: '#2a2a5a',
    ambientIntensity: 0.35,
    sunColor: '#aabbff',
    sunAngle: 60,
    sunIntensity: 0.4,
    shadowColor: '#0a0a2a',
    shadowSoftness: 0.6,
  },
  eldritch: {
    ambientColor: '#2a1a3a',
    ambientIntensity: 0.3,
    sunColor: '#aa44ff',
    sunAngle: 30,
    sunIntensity: 0.5,
    shadowColor: '#1a0a2a',
    shadowSoftness: 0.7,
  },
  infernal: {
    ambientColor: '#3a1a1a',
    ambientIntensity: 0.4,
    sunColor: '#ff4422',
    sunAngle: -15,
    sunIntensity: 0.7,
    shadowColor: '#1a0a0a',
    shadowSoftness: 0.5,
  },
};

export const WEATHER_EFFECTS: Record<WeatherType, ParticleEffect[]> = {
  clear: [],
  rain: [
    { type: 'rain', density: 0.8, color: '#aabbcc', speed: 8, direction: 'down' },
  ],
  snow: [
    { type: 'snow', density: 0.5, color: '#ffffff', speed: 2, direction: 'down' },
  ],
  fog: [
    { type: 'dust', density: 0.3, color: '#888888', speed: 0.5, direction: 'random' },
  ],
  storm: [
    { type: 'rain', density: 1.0, color: '#99aacc', speed: 12, direction: 'down' },
  ],
  darkness: [
    { type: 'dust', density: 0.1, color: '#222222', speed: 0.2, direction: 'random' },
  ],
  magical: [
    { type: 'wisps', density: 0.3, color: '#aa66ff', speed: 1.5, direction: 'up' },
    { type: 'magic', density: 0.2, color: '#ff66aa', speed: 2, direction: 'random' },
  ],
};

export const BIOME_VISUAL_PROFILES: Record<BiomeType, BiomeVisualProfile> = {
  plains: {
    biomeType: 'plains',
    name: 'Open Plains',
    terrainPalettes: {
      grass: { baseColor: '#7cb342', variationColors: ['#8bc34a', '#689f38', '#558b2f'], texture: 'organic', reflectivity: 0.1, roughness: 0.8, elevation: 'flat' },
      dirt: { baseColor: '#8d6e63', variationColors: ['#795548', '#6d4c41', '#a1887f'], texture: 'rough', reflectivity: 0.05, roughness: 0.9, elevation: 'low' },
      stone: { baseColor: '#9e9e9e', variationColors: ['#757575', '#616161', '#bdbdbd'], texture: 'rough', reflectivity: 0.2, roughness: 0.7, elevation: 'medium' },
      water: { baseColor: '#42a5f5', variationColors: ['#1e88e5', '#2196f3', '#64b5f6'], texture: 'liquid', reflectivity: 0.8, roughness: 0.1, elevation: 'flat' },
      deep_water: { baseColor: '#1565c0', variationColors: ['#0d47a1', '#1976d2'], texture: 'liquid', reflectivity: 0.7, roughness: 0.2, elevation: 'flat' },
      mud: { baseColor: '#5d4037', variationColors: ['#4e342e', '#6d4c41'], texture: 'organic', reflectivity: 0.3, roughness: 0.6, elevation: 'low' },
      sand: { baseColor: '#ffd54f', variationColors: ['#ffca28', '#ffb300', '#ffe082'], texture: 'smooth', reflectivity: 0.3, roughness: 0.5, elevation: 'flat' },
      snow: { baseColor: '#eceff1', variationColors: ['#ffffff', '#cfd8dc', '#b0bec5'], texture: 'crystalline', reflectivity: 0.9, roughness: 0.3, elevation: 'variable' },
      cave_floor: { baseColor: '#37474f', variationColors: ['#263238', '#455a64'], texture: 'rough', reflectivity: 0.1, roughness: 0.9, elevation: 'variable' },
      dungeon_floor: { baseColor: '#4e342e', variationColors: ['#3e2723', '#5d4037', '#6d4c41'], texture: 'patterned', reflectivity: 0.15, roughness: 0.7, elevation: 'flat' },
    },
    objectStyles: {
      tree_oak: { baseScale: 1.0, scaleVariance: 0.3, rotationVariance: 0.5, clusterChance: 0.2, clusterSize: [2, 4], shadowIntensity: 0.7, heightOffset: 0, sway: true, swaySpeed: 1.5, swayAmount: 0.02 },
      bush: { baseScale: 0.5, scaleVariance: 0.2, rotationVariance: 1.0, clusterChance: 0.4, clusterSize: [2, 5], shadowIntensity: 0.4, heightOffset: 0, sway: true, swaySpeed: 2, swayAmount: 0.03 },
      rock_small: { baseScale: 0.3, scaleVariance: 0.2, rotationVariance: 1.0, clusterChance: 0.3, clusterSize: [2, 4], shadowIntensity: 0.5, heightOffset: 0, sway: false },
    },
    lighting: {
      ambientColor: '#fffaf0',
      ambientIntensity: 0.75,
      sunColor: '#fff8dc',
      sunAngle: 45,
      sunIntensity: 0.9,
      shadowColor: '#2d3748',
      shadowSoftness: 0.4,
    },
    atmosphere: {
      fogColor: '#e8e4d9',
      fogDensity: 0.1,
      fogStart: 30,
      fogEnd: 100,
      skyColor: '#87ceeb',
      haziness: 0.1,
    },
    particles: [],
    audio: {
      ambient: ['wind_gentle', 'birds'],
      footsteps: 'grass',
    },
    vignette: {
      color: '#000000',
      intensity: 0.15,
      radius: 0.8,
    },
    colorGrading: {
      saturation: 1.1,
      contrast: 1.05,
      brightness: 1.0,
      temperature: 0.05,
      tint: '#fffef0',
    },
  },
  
  forest: {
    biomeType: 'forest',
    name: 'Woodland',
    terrainPalettes: {
      grass: { baseColor: '#558b2f', variationColors: ['#33691e', '#689f38', '#7cb342'], texture: 'organic', reflectivity: 0.08, roughness: 0.85, elevation: 'low' },
      dirt: { baseColor: '#5d4037', variationColors: ['#4e342e', '#6d4c41', '#795548'], texture: 'rough', reflectivity: 0.05, roughness: 0.9, elevation: 'low' },
      stone: { baseColor: '#616161', variationColors: ['#424242', '#757575'], texture: 'rough', reflectivity: 0.15, roughness: 0.8, elevation: 'medium' },
      water: { baseColor: '#26a69a', variationColors: ['#00897b', '#4db6ac'], texture: 'liquid', reflectivity: 0.6, roughness: 0.2, elevation: 'flat' },
      deep_water: { baseColor: '#00695c', variationColors: ['#004d40', '#00796b'], texture: 'liquid', reflectivity: 0.5, roughness: 0.3, elevation: 'flat' },
      mud: { baseColor: '#4e342e', variationColors: ['#3e2723', '#5d4037'], texture: 'organic', reflectivity: 0.25, roughness: 0.7, elevation: 'low' },
      sand: { baseColor: '#bcaaa4', variationColors: ['#a1887f', '#d7ccc8'], texture: 'smooth', reflectivity: 0.2, roughness: 0.6, elevation: 'flat' },
      snow: { baseColor: '#b0bec5', variationColors: ['#90a4ae', '#cfd8dc'], texture: 'crystalline', reflectivity: 0.7, roughness: 0.4, elevation: 'low' },
      cave_floor: { baseColor: '#263238', variationColors: ['#1a1a1a', '#37474f'], texture: 'rough', reflectivity: 0.08, roughness: 0.95, elevation: 'variable' },
      dungeon_floor: { baseColor: '#3e2723', variationColors: ['#2a1a1a', '#4e342e'], texture: 'patterned', reflectivity: 0.1, roughness: 0.75, elevation: 'flat' },
    },
    objectStyles: {
      tree_oak: { baseScale: 1.2, scaleVariance: 0.35, rotationVariance: 0.3, clusterChance: 0.5, clusterSize: [3, 7], shadowIntensity: 0.85, heightOffset: 0, sway: true, swaySpeed: 1.2, swayAmount: 0.015 },
      tree_pine: { baseScale: 1.4, scaleVariance: 0.3, rotationVariance: 0.2, clusterChance: 0.4, clusterSize: [2, 5], shadowIntensity: 0.8, heightOffset: 0, sway: true, swaySpeed: 1.0, swayAmount: 0.01 },
      bush: { baseScale: 0.6, scaleVariance: 0.25, rotationVariance: 1.0, clusterChance: 0.5, clusterSize: [3, 6], shadowIntensity: 0.5, heightOffset: 0, sway: true, swaySpeed: 1.8, swayAmount: 0.025 },
      rock_small: { baseScale: 0.35, scaleVariance: 0.25, rotationVariance: 1.0, clusterChance: 0.2, clusterSize: [1, 3], shadowIntensity: 0.6, heightOffset: 0, sway: false },
    },
    lighting: {
      ambientColor: '#2a5a2a',
      ambientIntensity: 0.45,
      sunColor: '#7cb342',
      sunAngle: 35,
      sunIntensity: 0.5,
      shadowColor: '#0a1a0a',
      shadowSoftness: 0.7,
    },
    atmosphere: {
      fogColor: '#1a3a1a',
      fogDensity: 0.25,
      fogStart: 15,
      fogEnd: 50,
      skyColor: '#4a8a4a',
      haziness: 0.3,
    },
    particles: [
      { type: 'dust', density: 0.15, color: '#aacc88', speed: 0.3, direction: 'random' },
      { type: 'spores', density: 0.05, color: '#ccffcc', speed: 0.8, direction: 'up' },
    ],
    audio: {
      ambient: ['forest_ambient', 'birds', 'leaves_rustle'],
      footsteps: 'leaves',
    },
    vignette: {
      color: '#0a1a0a',
      intensity: 0.35,
      radius: 0.6,
    },
    colorGrading: {
      saturation: 0.9,
      contrast: 1.15,
      brightness: 0.85,
      temperature: -0.1,
      tint: '#1a3a1a',
    },
  },
  
  dense_forest: {
    biomeType: 'dense_forest',
    name: 'Dark Forest',
    terrainPalettes: {
      grass: { baseColor: '#33691e', variationColors: ['#1b5e20', '#2e7d32', '#388e3c'], texture: 'organic', reflectivity: 0.05, roughness: 0.9, elevation: 'low' },
      dirt: { baseColor: '#3e2723', variationColors: ['#2a1a1a', '#4e342e', '#5d4037'], texture: 'rough', reflectivity: 0.03, roughness: 0.95, elevation: 'low' },
      stone: { baseColor: '#37474f', variationColors: ['#263238', '#455a64'], texture: 'rough', reflectivity: 0.1, roughness: 0.85, elevation: 'medium' },
      water: { baseColor: '#004d40', variationColors: ['#00332e', '#00695c'], texture: 'liquid', reflectivity: 0.4, roughness: 0.4, elevation: 'flat' },
      deep_water: { baseColor: '#002420', variationColors: ['#001a15', '#003d33'], texture: 'liquid', reflectivity: 0.3, roughness: 0.5, elevation: 'flat' },
      mud: { baseColor: '#2a1a1a', variationColors: ['#1a0a0a', '#3e2723'], texture: 'organic', reflectivity: 0.2, roughness: 0.8, elevation: 'low' },
      sand: { baseColor: '#5d4037', variationColors: ['#4e342e', '#6d4c41'], texture: 'smooth', reflectivity: 0.15, roughness: 0.7, elevation: 'flat' },
      snow: { baseColor: '#78909c', variationColors: ['#607d8b', '#90a4ae'], texture: 'crystalline', reflectivity: 0.5, roughness: 0.5, elevation: 'low' },
      cave_floor: { baseColor: '#1a1a1a', variationColors: ['#0a0a0a', '#263238'], texture: 'rough', reflectivity: 0.05, roughness: 0.98, elevation: 'variable' },
      dungeon_floor: { baseColor: '#2a1a1a', variationColors: ['#1a0a0a', '#3e2723'], texture: 'patterned', reflectivity: 0.08, roughness: 0.85, elevation: 'flat' },
    },
    objectStyles: {
      tree_oak: { baseScale: 1.5, scaleVariance: 0.4, rotationVariance: 0.25, clusterChance: 0.7, clusterSize: [4, 9], shadowIntensity: 0.95, heightOffset: 0, sway: true, swaySpeed: 0.8, swayAmount: 0.01 },
      tree_pine: { baseScale: 1.6, scaleVariance: 0.35, rotationVariance: 0.15, clusterChance: 0.6, clusterSize: [3, 7], shadowIntensity: 0.9, heightOffset: 0, sway: true, swaySpeed: 0.6, swayAmount: 0.008 },
      tree_dead: { baseScale: 1.3, scaleVariance: 0.4, rotationVariance: 0.3, clusterChance: 0.3, clusterSize: [1, 3], shadowIntensity: 0.85, heightOffset: 0, sway: false },
      bush: { baseScale: 0.7, scaleVariance: 0.3, rotationVariance: 1.0, clusterChance: 0.6, clusterSize: [3, 8], shadowIntensity: 0.6, heightOffset: 0, sway: true, swaySpeed: 1.2, swayAmount: 0.02 },
    },
    lighting: {
      ambientColor: '#0a1a0a',
      ambientIntensity: 0.2,
      sunColor: '#2a4a2a',
      sunAngle: 20,
      sunIntensity: 0.25,
      shadowColor: '#000000',
      shadowSoftness: 0.9,
    },
    atmosphere: {
      fogColor: '#0a1a0a',
      fogDensity: 0.5,
      fogStart: 8,
      fogEnd: 30,
      skyColor: '#1a2a1a',
      haziness: 0.6,
    },
    particles: [
      { type: 'dust', density: 0.2, color: '#334433', speed: 0.2, direction: 'random' },
      { type: 'spores', density: 0.15, color: '#66aa66', speed: 1.0, direction: 'up' },
    ],
    audio: {
      ambient: ['dark_forest_ambient', 'owl', 'creaking_trees'],
      footsteps: 'leaves',
    },
    vignette: {
      color: '#000000',
      intensity: 0.6,
      radius: 0.4,
    },
    colorGrading: {
      saturation: 0.6,
      contrast: 1.3,
      brightness: 0.6,
      temperature: -0.2,
      tint: '#0a2a0a',
    },
  },
  
  cave: {
    biomeType: 'cave',
    name: 'Cavern',
    terrainPalettes: {
      grass: { baseColor: '#263238', variationColors: ['#1a1a1a', '#37474f'], texture: 'organic', reflectivity: 0.05, roughness: 0.9, elevation: 'low' },
      dirt: { baseColor: '#1a1a1a', variationColors: ['#0a0a0a', '#2a2a2a'], texture: 'rough', reflectivity: 0.03, roughness: 0.95, elevation: 'low' },
      stone: { baseColor: '#455a64', variationColors: ['#37474f', '#546e7a', '#607d8b'], texture: 'rough', reflectivity: 0.15, roughness: 0.8, elevation: 'variable' },
      water: { baseColor: '#263238', variationColors: ['#1a2328', '#37474f'], texture: 'liquid', reflectivity: 0.5, roughness: 0.3, elevation: 'flat' },
      deep_water: { baseColor: '#0a1a1a', variationColors: ['#001010', '#1a2a2a'], texture: 'liquid', reflectivity: 0.4, roughness: 0.4, elevation: 'flat' },
      mud: { baseColor: '#1a1510', variationColors: ['#0a0a05', '#2a2520'], texture: 'organic', reflectivity: 0.2, roughness: 0.85, elevation: 'low' },
      sand: { baseColor: '#37474f', variationColors: ['#263238', '#455a64'], texture: 'smooth', reflectivity: 0.1, roughness: 0.75, elevation: 'flat' },
      snow: { baseColor: '#78909c', variationColors: ['#607d8b', '#90a4ae'], texture: 'crystalline', reflectivity: 0.4, roughness: 0.5, elevation: 'low' },
      cave_floor: { baseColor: '#37474f', variationColors: ['#263238', '#455a64', '#546e7a'], texture: 'rough', reflectivity: 0.08, roughness: 0.92, elevation: 'variable' },
      dungeon_floor: { baseColor: '#3e2723', variationColors: ['#2a1a1a', '#4e342e'], texture: 'patterned', reflectivity: 0.1, roughness: 0.8, elevation: 'flat' },
    },
    objectStyles: {
      cave_stalagmite: { baseScale: 0.8, scaleVariance: 0.4, rotationVariance: 0.1, clusterChance: 0.4, clusterSize: [2, 5], shadowIntensity: 0.7, heightOffset: 0, sway: false },
      cave_crystal: { baseScale: 0.5, scaleVariance: 0.3, rotationVariance: 0.5, clusterChance: 0.5, clusterSize: [3, 7], shadowIntensity: 0.3, heightOffset: 0, sway: false },
      rock_large: { baseScale: 1.0, scaleVariance: 0.35, rotationVariance: 0.5, clusterChance: 0.3, clusterSize: [1, 3], shadowIntensity: 0.8, heightOffset: 0, sway: false },
      boulder: { baseScale: 1.2, scaleVariance: 0.4, rotationVariance: 0.3, clusterChance: 0.2, clusterSize: [1, 2], shadowIntensity: 0.85, heightOffset: 0, sway: false },
    },
    lighting: {
      ambientColor: '#0a0a1a',
      ambientIntensity: 0.1,
      sunColor: '#666699',
      sunAngle: 0,
      sunIntensity: 0.0,
      shadowColor: '#000000',
      shadowSoftness: 0.95,
    },
    atmosphere: {
      fogColor: '#000005',
      fogDensity: 0.7,
      fogStart: 5,
      fogEnd: 20,
      skyColor: '#000000',
      haziness: 0.8,
    },
    particles: [
      { type: 'dust', density: 0.1, color: '#333344', speed: 0.1, direction: 'random' },
    ],
    audio: {
      ambient: ['cave_drips', 'wind_hollow'],
      footsteps: 'stone',
    },
    vignette: {
      color: '#000000',
      intensity: 0.75,
      radius: 0.35,
    },
    colorGrading: {
      saturation: 0.5,
      contrast: 1.4,
      brightness: 0.5,
      temperature: -0.15,
      tint: '#1a1a2a',
    },
  },
  
  dungeon: {
    biomeType: 'dungeon',
    name: 'Dungeon',
    terrainPalettes: {
      grass: { baseColor: '#1a1a1a', variationColors: ['#0a0a0a', '#2a2a2a'], texture: 'organic', reflectivity: 0.03, roughness: 0.95, elevation: 'flat' },
      dirt: { baseColor: '#2a1a1a', variationColors: ['#1a0a0a', '#3a2a2a'], texture: 'rough', reflectivity: 0.02, roughness: 0.98, elevation: 'low' },
      stone: { baseColor: '#5d4037', variationColors: ['#4e342e', '#6d4c41', '#795548'], texture: 'patterned', reflectivity: 0.2, roughness: 0.6, elevation: 'flat' },
      water: { baseColor: '#1a1a2a', variationColors: ['#0a0a1a', '#2a2a3a'], texture: 'liquid', reflectivity: 0.3, roughness: 0.5, elevation: 'flat' },
      deep_water: { baseColor: '#0a0a1a', variationColors: ['#000005', '#1a1a2a'], texture: 'liquid', reflectivity: 0.25, roughness: 0.6, elevation: 'flat' },
      mud: { baseColor: '#1a1010', variationColors: ['#0a0505', '#2a2020'], texture: 'organic', reflectivity: 0.15, roughness: 0.9, elevation: 'low' },
      sand: { baseColor: '#4e342e', variationColors: ['#3e2723', '#5d4037'], texture: 'smooth', reflectivity: 0.1, roughness: 0.8, elevation: 'flat' },
      snow: { baseColor: '#546e7a', variationColors: ['#455a64', '#607d8b'], texture: 'crystalline', reflectivity: 0.35, roughness: 0.55, elevation: 'low' },
      cave_floor: { baseColor: '#263238', variationColors: ['#1a2023', '#37474f'], texture: 'rough', reflectivity: 0.06, roughness: 0.93, elevation: 'variable' },
      dungeon_floor: { baseColor: '#5d4037', variationColors: ['#4e342e', '#6d4c41', '#795548', '#8d6e63'], texture: 'patterned', reflectivity: 0.18, roughness: 0.65, elevation: 'flat' },
    },
    objectStyles: {
      torch: { baseScale: 0.4, scaleVariance: 0.1, rotationVariance: 0.0, clusterChance: 0.0, clusterSize: [1, 1], shadowIntensity: 0.2, heightOffset: 0.5, sway: false },
      barrel: { baseScale: 0.5, scaleVariance: 0.15, rotationVariance: 0.5, clusterChance: 0.4, clusterSize: [2, 4], shadowIntensity: 0.6, heightOffset: 0, sway: false },
      crate: { baseScale: 0.45, scaleVariance: 0.2, rotationVariance: 0.25, clusterChance: 0.5, clusterSize: [2, 5], shadowIntensity: 0.55, heightOffset: 0, sway: false },
      chest: { baseScale: 0.5, scaleVariance: 0.1, rotationVariance: 0.1, clusterChance: 0.0, clusterSize: [1, 1], shadowIntensity: 0.5, heightOffset: 0, sway: false },
      altar: { baseScale: 0.8, scaleVariance: 0.1, rotationVariance: 0.0, clusterChance: 0.0, clusterSize: [1, 1], shadowIntensity: 0.7, heightOffset: 0, sway: false },
      statue: { baseScale: 1.0, scaleVariance: 0.15, rotationVariance: 0.1, clusterChance: 0.0, clusterSize: [1, 1], shadowIntensity: 0.75, heightOffset: 0, sway: false },
    },
    lighting: {
      ambientColor: '#1a1010',
      ambientIntensity: 0.12,
      sunColor: '#ff9944',
      sunAngle: 0,
      sunIntensity: 0.0,
      shadowColor: '#000000',
      shadowSoftness: 0.92,
    },
    atmosphere: {
      fogColor: '#0a0505',
      fogDensity: 0.6,
      fogStart: 6,
      fogEnd: 25,
      skyColor: '#000000',
      haziness: 0.7,
    },
    particles: [
      { type: 'dust', density: 0.08, color: '#443333', speed: 0.15, direction: 'random' },
      { type: 'embers', density: 0.02, color: '#ff6633', speed: 0.5, direction: 'up' },
    ],
    audio: {
      ambient: ['dungeon_ambient', 'torch_crackle', 'distant_chains'],
      footsteps: 'stone',
    },
    vignette: {
      color: '#1a0a0a',
      intensity: 0.65,
      radius: 0.4,
    },
    colorGrading: {
      saturation: 0.7,
      contrast: 1.35,
      brightness: 0.55,
      temperature: 0.15,
      tint: '#2a1a0a',
    },
  },
  
  mountain: {
    biomeType: 'mountain',
    name: 'Mountain Pass',
    terrainPalettes: {
      grass: { baseColor: '#78909c', variationColors: ['#607d8b', '#90a4ae', '#a1887f'], texture: 'organic', reflectivity: 0.12, roughness: 0.75, elevation: 'variable' },
      dirt: { baseColor: '#6d4c41', variationColors: ['#5d4037', '#795548', '#8d6e63'], texture: 'rough', reflectivity: 0.08, roughness: 0.88, elevation: 'medium' },
      stone: { baseColor: '#757575', variationColors: ['#616161', '#9e9e9e', '#bdbdbd'], texture: 'rough', reflectivity: 0.22, roughness: 0.7, elevation: 'high' },
      water: { baseColor: '#4fc3f7', variationColors: ['#29b6f6', '#81d4fa'], texture: 'liquid', reflectivity: 0.75, roughness: 0.15, elevation: 'flat' },
      deep_water: { baseColor: '#0288d1', variationColors: ['#0277bd', '#039be5'], texture: 'liquid', reflectivity: 0.65, roughness: 0.25, elevation: 'flat' },
      mud: { baseColor: '#5d4037', variationColors: ['#4e342e', '#6d4c41'], texture: 'organic', reflectivity: 0.2, roughness: 0.75, elevation: 'low' },
      sand: { baseColor: '#a1887f', variationColors: ['#8d6e63', '#bcaaa4'], texture: 'smooth', reflectivity: 0.18, roughness: 0.6, elevation: 'flat' },
      snow: { baseColor: '#ffffff', variationColors: ['#eceff1', '#cfd8dc', '#b0bec5'], texture: 'crystalline', reflectivity: 0.95, roughness: 0.25, elevation: 'variable' },
      cave_floor: { baseColor: '#37474f', variationColors: ['#263238', '#455a64'], texture: 'rough', reflectivity: 0.1, roughness: 0.88, elevation: 'variable' },
      dungeon_floor: { baseColor: '#5d4037', variationColors: ['#4e342e', '#6d4c41'], texture: 'patterned', reflectivity: 0.12, roughness: 0.72, elevation: 'flat' },
    },
    objectStyles: {
      rock_large: { baseScale: 1.3, scaleVariance: 0.45, rotationVariance: 0.4, clusterChance: 0.35, clusterSize: [2, 4], shadowIntensity: 0.8, heightOffset: 0, sway: false },
      boulder: { baseScale: 1.5, scaleVariance: 0.5, rotationVariance: 0.3, clusterChance: 0.25, clusterSize: [1, 3], shadowIntensity: 0.85, heightOffset: 0, sway: false },
      rock_small: { baseScale: 0.4, scaleVariance: 0.25, rotationVariance: 1.0, clusterChance: 0.5, clusterSize: [3, 7], shadowIntensity: 0.5, heightOffset: 0, sway: false },
    },
    lighting: {
      ambientColor: '#b0bec5',
      ambientIntensity: 0.65,
      sunColor: '#ffffff',
      sunAngle: 50,
      sunIntensity: 0.85,
      shadowColor: '#37474f',
      shadowSoftness: 0.35,
    },
    atmosphere: {
      fogColor: '#b0bec5',
      fogDensity: 0.2,
      fogStart: 25,
      fogEnd: 80,
      skyColor: '#90a4ae',
      haziness: 0.25,
    },
    particles: [
      { type: 'dust', density: 0.05, color: '#aaaaaa', speed: 1.5, direction: 'left' },
    ],
    audio: {
      ambient: ['wind_strong', 'rocks_falling'],
      footsteps: 'gravel',
      weather: 'wind',
    },
    vignette: {
      color: '#37474f',
      intensity: 0.2,
      radius: 0.75,
    },
    colorGrading: {
      saturation: 0.85,
      contrast: 1.1,
      brightness: 1.05,
      temperature: -0.1,
      tint: '#cfd8dc',
    },
  },
  
  swamp: {
    biomeType: 'swamp',
    name: 'Murky Swamp',
    terrainPalettes: {
      grass: { baseColor: '#33691e', variationColors: ['#2e5a1a', '#3d7523', '#4a822e'], texture: 'organic', reflectivity: 0.15, roughness: 0.7, elevation: 'low' },
      dirt: { baseColor: '#3e2723', variationColors: ['#2a1a15', '#4e342e', '#5d4037'], texture: 'rough', reflectivity: 0.1, roughness: 0.85, elevation: 'low' },
      stone: { baseColor: '#4e342e', variationColors: ['#3e2723', '#5d4037'], texture: 'rough', reflectivity: 0.12, roughness: 0.8, elevation: 'medium' },
      water: { baseColor: '#4a5d23', variationColors: ['#3d4e1a', '#5a6d30'], texture: 'liquid', reflectivity: 0.35, roughness: 0.55, elevation: 'flat' },
      deep_water: { baseColor: '#2a3d0a', variationColors: ['#1a2a00', '#3a4d15'], texture: 'liquid', reflectivity: 0.25, roughness: 0.65, elevation: 'flat' },
      mud: { baseColor: '#3e2723', variationColors: ['#2a1a15', '#4e342e', '#5d4037'], texture: 'organic', reflectivity: 0.35, roughness: 0.6, elevation: 'low' },
      sand: { baseColor: '#5d4037', variationColors: ['#4e342e', '#6d4c41'], texture: 'smooth', reflectivity: 0.15, roughness: 0.7, elevation: 'flat' },
      snow: { baseColor: '#90a4ae', variationColors: ['#78909c', '#b0bec5'], texture: 'crystalline', reflectivity: 0.5, roughness: 0.5, elevation: 'low' },
      cave_floor: { baseColor: '#263238', variationColors: ['#1a2023', '#37474f'], texture: 'rough', reflectivity: 0.08, roughness: 0.9, elevation: 'variable' },
      dungeon_floor: { baseColor: '#3e2723', variationColors: ['#2a1a15', '#4e342e'], texture: 'patterned', reflectivity: 0.1, roughness: 0.8, elevation: 'flat' },
    },
    objectStyles: {
      tree_dead: { baseScale: 1.1, scaleVariance: 0.4, rotationVariance: 0.4, clusterChance: 0.3, clusterSize: [1, 4], shadowIntensity: 0.7, heightOffset: 0, sway: false },
      bush: { baseScale: 0.6, scaleVariance: 0.3, rotationVariance: 1.0, clusterChance: 0.5, clusterSize: [2, 6], shadowIntensity: 0.45, heightOffset: 0, sway: true, swaySpeed: 0.8, swayAmount: 0.015 },
      rock_small: { baseScale: 0.35, scaleVariance: 0.2, rotationVariance: 1.0, clusterChance: 0.25, clusterSize: [1, 3], shadowIntensity: 0.5, heightOffset: 0, sway: false },
    },
    lighting: {
      ambientColor: '#3d4e23',
      ambientIntensity: 0.35,
      sunColor: '#7a9a4a',
      sunAngle: 25,
      sunIntensity: 0.4,
      shadowColor: '#1a2a0a',
      shadowSoftness: 0.75,
    },
    atmosphere: {
      fogColor: '#2a3d1a',
      fogDensity: 0.45,
      fogStart: 10,
      fogEnd: 40,
      skyColor: '#4a5d3a',
      haziness: 0.55,
    },
    particles: [
      { type: 'spores', density: 0.25, color: '#88aa55', speed: 0.4, direction: 'up' },
      { type: 'dust', density: 0.15, color: '#556633', speed: 0.2, direction: 'random' },
    ],
    audio: {
      ambient: ['swamp_ambient', 'frogs', 'insects'],
      footsteps: 'mud',
    },
    vignette: {
      color: '#1a2a0a',
      intensity: 0.45,
      radius: 0.5,
    },
    colorGrading: {
      saturation: 0.75,
      contrast: 1.2,
      brightness: 0.75,
      temperature: -0.05,
      tint: '#3a4a2a',
    },
  },
  
  ruins: {
    biomeType: 'ruins',
    name: 'Ancient Ruins',
    terrainPalettes: {
      grass: { baseColor: '#78909c', variationColors: ['#607d8b', '#90a4ae', '#b0bec5'], texture: 'organic', reflectivity: 0.1, roughness: 0.78, elevation: 'low' },
      dirt: { baseColor: '#6d4c41', variationColors: ['#5d4037', '#795548', '#8d6e63'], texture: 'rough', reflectivity: 0.07, roughness: 0.88, elevation: 'low' },
      stone: { baseColor: '#90a4ae', variationColors: ['#78909c', '#b0bec5', '#cfd8dc'], texture: 'patterned', reflectivity: 0.25, roughness: 0.55, elevation: 'variable' },
      water: { baseColor: '#4db6ac', variationColors: ['#26a69a', '#80cbc4'], texture: 'liquid', reflectivity: 0.65, roughness: 0.2, elevation: 'flat' },
      deep_water: { baseColor: '#00897b', variationColors: ['#00796b', '#009688'], texture: 'liquid', reflectivity: 0.55, roughness: 0.3, elevation: 'flat' },
      mud: { baseColor: '#5d4037', variationColors: ['#4e342e', '#6d4c41'], texture: 'organic', reflectivity: 0.22, roughness: 0.72, elevation: 'low' },
      sand: { baseColor: '#a1887f', variationColors: ['#8d6e63', '#bcaaa4'], texture: 'smooth', reflectivity: 0.2, roughness: 0.58, elevation: 'flat' },
      snow: { baseColor: '#cfd8dc', variationColors: ['#b0bec5', '#eceff1'], texture: 'crystalline', reflectivity: 0.8, roughness: 0.35, elevation: 'low' },
      cave_floor: { baseColor: '#455a64', variationColors: ['#37474f', '#546e7a'], texture: 'rough', reflectivity: 0.08, roughness: 0.88, elevation: 'variable' },
      dungeon_floor: { baseColor: '#6d4c41', variationColors: ['#5d4037', '#795548'], texture: 'patterned', reflectivity: 0.15, roughness: 0.68, elevation: 'flat' },
    },
    objectStyles: {
      ruins_pillar: { baseScale: 1.0, scaleVariance: 0.25, rotationVariance: 0.15, clusterChance: 0.3, clusterSize: [2, 4], shadowIntensity: 0.8, heightOffset: 0, sway: false },
      ruins_wall: { baseScale: 1.2, scaleVariance: 0.3, rotationVariance: 0.1, clusterChance: 0.2, clusterSize: [1, 3], shadowIntensity: 0.85, heightOffset: 0, sway: false },
      ruins_archway: { baseScale: 1.5, scaleVariance: 0.2, rotationVariance: 0.05, clusterChance: 0.0, clusterSize: [1, 1], shadowIntensity: 0.9, heightOffset: 0, sway: false },
      statue: { baseScale: 1.0, scaleVariance: 0.2, rotationVariance: 0.1, clusterChance: 0.0, clusterSize: [1, 1], shadowIntensity: 0.75, heightOffset: 0, sway: false },
      altar: { baseScale: 0.9, scaleVariance: 0.1, rotationVariance: 0.0, clusterChance: 0.0, clusterSize: [1, 1], shadowIntensity: 0.7, heightOffset: 0, sway: false },
      rock_large: { baseScale: 0.9, scaleVariance: 0.35, rotationVariance: 0.5, clusterChance: 0.25, clusterSize: [1, 3], shadowIntensity: 0.7, heightOffset: 0, sway: false },
    },
    lighting: {
      ambientColor: '#90a4ae',
      ambientIntensity: 0.55,
      sunColor: '#cfd8dc',
      sunAngle: 40,
      sunIntensity: 0.7,
      shadowColor: '#37474f',
      shadowSoftness: 0.5,
    },
    atmosphere: {
      fogColor: '#78909c',
      fogDensity: 0.18,
      fogStart: 20,
      fogEnd: 70,
      skyColor: '#90a4ae',
      haziness: 0.2,
    },
    particles: [
      { type: 'dust', density: 0.1, color: '#888899', speed: 0.3, direction: 'random' },
    ],
    audio: {
      ambient: ['wind_gentle', 'distant_echoes'],
      footsteps: 'stone',
    },
    vignette: {
      color: '#455a64',
      intensity: 0.25,
      radius: 0.7,
    },
    colorGrading: {
      saturation: 0.8,
      contrast: 1.08,
      brightness: 0.95,
      temperature: -0.08,
      tint: '#b0bec5',
    },
  },
  
  coast: {
    biomeType: 'coast',
    name: 'Coastal Shore',
    terrainPalettes: {
      grass: { baseColor: '#81c784', variationColors: ['#66bb6a', '#a5d6a7'], texture: 'organic', reflectivity: 0.12, roughness: 0.75, elevation: 'low' },
      dirt: { baseColor: '#a1887f', variationColors: ['#8d6e63', '#bcaaa4'], texture: 'rough', reflectivity: 0.1, roughness: 0.8, elevation: 'low' },
      stone: { baseColor: '#9e9e9e', variationColors: ['#757575', '#bdbdbd'], texture: 'rough', reflectivity: 0.2, roughness: 0.7, elevation: 'medium' },
      water: { baseColor: '#4fc3f7', variationColors: ['#29b6f6', '#81d4fa', '#b3e5fc'], texture: 'liquid', reflectivity: 0.85, roughness: 0.1, elevation: 'flat' },
      deep_water: { baseColor: '#0288d1', variationColors: ['#01579b', '#0277bd', '#039be5'], texture: 'liquid', reflectivity: 0.75, roughness: 0.2, elevation: 'flat' },
      mud: { baseColor: '#6d4c41', variationColors: ['#5d4037', '#795548'], texture: 'organic', reflectivity: 0.3, roughness: 0.65, elevation: 'low' },
      sand: { baseColor: '#fff59d', variationColors: ['#fff176', '#ffee58', '#fdd835'], texture: 'smooth', reflectivity: 0.35, roughness: 0.45, elevation: 'flat' },
      snow: { baseColor: '#ffffff', variationColors: ['#fafafa', '#f5f5f5'], texture: 'crystalline', reflectivity: 0.95, roughness: 0.2, elevation: 'low' },
      cave_floor: { baseColor: '#455a64', variationColors: ['#37474f', '#546e7a'], texture: 'rough', reflectivity: 0.08, roughness: 0.9, elevation: 'variable' },
      dungeon_floor: { baseColor: '#6d4c41', variationColors: ['#5d4037', '#795548'], texture: 'patterned', reflectivity: 0.12, roughness: 0.75, elevation: 'flat' },
    },
    objectStyles: {
      rock_small: { baseScale: 0.4, scaleVariance: 0.3, rotationVariance: 1.0, clusterChance: 0.35, clusterSize: [2, 5], shadowIntensity: 0.5, heightOffset: 0, sway: false },
      rock_large: { baseScale: 1.0, scaleVariance: 0.4, rotationVariance: 0.4, clusterChance: 0.2, clusterSize: [1, 3], shadowIntensity: 0.7, heightOffset: 0, sway: false },
    },
    lighting: {
      ambientColor: '#e1f5fe',
      ambientIntensity: 0.8,
      sunColor: '#fff8e1',
      sunAngle: 55,
      sunIntensity: 0.95,
      shadowColor: '#1565c0',
      shadowSoftness: 0.3,
    },
    atmosphere: {
      fogColor: '#b3e5fc',
      fogDensity: 0.08,
      fogStart: 40,
      fogEnd: 120,
      skyColor: '#81d4fa',
      haziness: 0.1,
    },
    particles: [],
    audio: {
      ambient: ['waves', 'seagulls', 'wind_gentle'],
      footsteps: 'sand',
    },
    vignette: {
      color: '#01579b',
      intensity: 0.1,
      radius: 0.85,
    },
    colorGrading: {
      saturation: 1.15,
      contrast: 1.0,
      brightness: 1.1,
      temperature: 0.05,
      tint: '#e1f5fe',
    },
  },
  
  river: {
    biomeType: 'river',
    name: 'Riverside',
    terrainPalettes: {
      grass: { baseColor: '#7cb342', variationColors: ['#689f38', '#8bc34a', '#9ccc65'], texture: 'organic', reflectivity: 0.12, roughness: 0.78, elevation: 'low' },
      dirt: { baseColor: '#795548', variationColors: ['#6d4c41', '#8d6e63'], texture: 'rough', reflectivity: 0.08, roughness: 0.85, elevation: 'low' },
      stone: { baseColor: '#78909c', variationColors: ['#607d8b', '#90a4ae'], texture: 'rough', reflectivity: 0.18, roughness: 0.72, elevation: 'medium' },
      water: { baseColor: '#4dd0e1', variationColors: ['#26c6da', '#80deea', '#b2ebf2'], texture: 'liquid', reflectivity: 0.8, roughness: 0.12, elevation: 'flat' },
      deep_water: { baseColor: '#00acc1', variationColors: ['#0097a7', '#00bcd4'], texture: 'liquid', reflectivity: 0.7, roughness: 0.22, elevation: 'flat' },
      mud: { baseColor: '#5d4037', variationColors: ['#4e342e', '#6d4c41'], texture: 'organic', reflectivity: 0.28, roughness: 0.68, elevation: 'low' },
      sand: { baseColor: '#d7ccc8', variationColors: ['#bcaaa4', '#efebe9'], texture: 'smooth', reflectivity: 0.22, roughness: 0.55, elevation: 'flat' },
      snow: { baseColor: '#eceff1', variationColors: ['#cfd8dc', '#fafafa'], texture: 'crystalline', reflectivity: 0.88, roughness: 0.28, elevation: 'low' },
      cave_floor: { baseColor: '#455a64', variationColors: ['#37474f', '#546e7a'], texture: 'rough', reflectivity: 0.08, roughness: 0.88, elevation: 'variable' },
      dungeon_floor: { baseColor: '#5d4037', variationColors: ['#4e342e', '#6d4c41'], texture: 'patterned', reflectivity: 0.12, roughness: 0.72, elevation: 'flat' },
    },
    objectStyles: {
      rock_small: { baseScale: 0.35, scaleVariance: 0.25, rotationVariance: 1.0, clusterChance: 0.3, clusterSize: [2, 4], shadowIntensity: 0.5, heightOffset: 0, sway: false },
      bush: { baseScale: 0.55, scaleVariance: 0.25, rotationVariance: 1.0, clusterChance: 0.4, clusterSize: [2, 5], shadowIntensity: 0.45, heightOffset: 0, sway: true, swaySpeed: 1.5, swayAmount: 0.02 },
      tree_oak: { baseScale: 1.1, scaleVariance: 0.3, rotationVariance: 0.4, clusterChance: 0.25, clusterSize: [1, 3], shadowIntensity: 0.75, heightOffset: 0, sway: true, swaySpeed: 1.3, swayAmount: 0.015 },
    },
    lighting: {
      ambientColor: '#e0f7fa',
      ambientIntensity: 0.72,
      sunColor: '#fff9c4',
      sunAngle: 48,
      sunIntensity: 0.88,
      shadowColor: '#006064',
      shadowSoftness: 0.38,
    },
    atmosphere: {
      fogColor: '#b2ebf2',
      fogDensity: 0.12,
      fogStart: 30,
      fogEnd: 90,
      skyColor: '#80deea',
      haziness: 0.15,
    },
    particles: [],
    audio: {
      ambient: ['river_flowing', 'birds', 'wind_gentle'],
      footsteps: 'grass',
    },
    vignette: {
      color: '#004d40',
      intensity: 0.15,
      radius: 0.8,
    },
    colorGrading: {
      saturation: 1.08,
      contrast: 1.02,
      brightness: 1.02,
      temperature: 0.02,
      tint: '#e0f7fa',
    },
  },
  
  village: {
    biomeType: 'village',
    name: 'Village',
    terrainPalettes: {
      grass: { baseColor: '#8bc34a', variationColors: ['#7cb342', '#9ccc65', '#aed581'], texture: 'organic', reflectivity: 0.1, roughness: 0.8, elevation: 'flat' },
      dirt: { baseColor: '#8d6e63', variationColors: ['#795548', '#a1887f', '#bcaaa4'], texture: 'smooth', reflectivity: 0.08, roughness: 0.75, elevation: 'flat' },
      stone: { baseColor: '#9e9e9e', variationColors: ['#757575', '#bdbdbd', '#e0e0e0'], texture: 'patterned', reflectivity: 0.22, roughness: 0.6, elevation: 'flat' },
      water: { baseColor: '#64b5f6', variationColors: ['#42a5f5', '#90caf9'], texture: 'liquid', reflectivity: 0.75, roughness: 0.15, elevation: 'flat' },
      deep_water: { baseColor: '#1e88e5', variationColors: ['#1976d2', '#2196f3'], texture: 'liquid', reflectivity: 0.65, roughness: 0.25, elevation: 'flat' },
      mud: { baseColor: '#6d4c41', variationColors: ['#5d4037', '#795548'], texture: 'organic', reflectivity: 0.25, roughness: 0.7, elevation: 'low' },
      sand: { baseColor: '#d7ccc8', variationColors: ['#bcaaa4', '#efebe9'], texture: 'smooth', reflectivity: 0.2, roughness: 0.55, elevation: 'flat' },
      snow: { baseColor: '#fafafa', variationColors: ['#f5f5f5', '#ffffff'], texture: 'crystalline', reflectivity: 0.9, roughness: 0.25, elevation: 'low' },
      cave_floor: { baseColor: '#455a64', variationColors: ['#37474f', '#546e7a'], texture: 'rough', reflectivity: 0.08, roughness: 0.88, elevation: 'variable' },
      dungeon_floor: { baseColor: '#795548', variationColors: ['#6d4c41', '#8d6e63'], texture: 'patterned', reflectivity: 0.15, roughness: 0.68, elevation: 'flat' },
    },
    objectStyles: {
      tent: { baseScale: 1.0, scaleVariance: 0.15, rotationVariance: 0.2, clusterChance: 0.0, clusterSize: [1, 1], shadowIntensity: 0.6, heightOffset: 0, sway: false },
      barrel: { baseScale: 0.45, scaleVariance: 0.15, rotationVariance: 0.5, clusterChance: 0.5, clusterSize: [2, 5], shadowIntensity: 0.5, heightOffset: 0, sway: false },
      crate: { baseScale: 0.4, scaleVariance: 0.2, rotationVariance: 0.3, clusterChance: 0.45, clusterSize: [2, 4], shadowIntensity: 0.45, heightOffset: 0, sway: false },
      wagon: { baseScale: 1.2, scaleVariance: 0.1, rotationVariance: 0.15, clusterChance: 0.0, clusterSize: [1, 1], shadowIntensity: 0.7, heightOffset: 0, sway: false },
      well: { baseScale: 0.8, scaleVariance: 0.1, rotationVariance: 0.0, clusterChance: 0.0, clusterSize: [1, 1], shadowIntensity: 0.6, heightOffset: 0, sway: false },
      signpost: { baseScale: 0.6, scaleVariance: 0.1, rotationVariance: 0.1, clusterChance: 0.0, clusterSize: [1, 1], shadowIntensity: 0.4, heightOffset: 0, sway: false },
    },
    lighting: {
      ambientColor: '#fff8e1',
      ambientIntensity: 0.78,
      sunColor: '#ffecb3',
      sunAngle: 52,
      sunIntensity: 0.92,
      shadowColor: '#5d4037',
      shadowSoftness: 0.32,
    },
    atmosphere: {
      fogColor: '#fff8e1',
      fogDensity: 0.05,
      fogStart: 50,
      fogEnd: 150,
      skyColor: '#bbdefb',
      haziness: 0.08,
    },
    particles: [],
    audio: {
      ambient: ['village_ambient', 'chickens', 'blacksmith'],
      footsteps: 'wood',
    },
    vignette: {
      color: '#3e2723',
      intensity: 0.1,
      radius: 0.88,
    },
    colorGrading: {
      saturation: 1.1,
      contrast: 1.0,
      brightness: 1.05,
      temperature: 0.1,
      tint: '#fff8e1',
    },
  },
  
  road: {
    biomeType: 'road',
    name: 'Trade Road',
    terrainPalettes: {
      grass: { baseColor: '#7cb342', variationColors: ['#689f38', '#8bc34a', '#9ccc65'], texture: 'organic', reflectivity: 0.1, roughness: 0.8, elevation: 'flat' },
      dirt: { baseColor: '#a1887f', variationColors: ['#8d6e63', '#bcaaa4', '#d7ccc8'], texture: 'smooth', reflectivity: 0.12, roughness: 0.65, elevation: 'flat' },
      stone: { baseColor: '#9e9e9e', variationColors: ['#757575', '#bdbdbd', '#e0e0e0'], texture: 'patterned', reflectivity: 0.2, roughness: 0.6, elevation: 'flat' },
      water: { baseColor: '#64b5f6', variationColors: ['#42a5f5', '#90caf9'], texture: 'liquid', reflectivity: 0.75, roughness: 0.15, elevation: 'flat' },
      deep_water: { baseColor: '#1e88e5', variationColors: ['#1976d2', '#2196f3'], texture: 'liquid', reflectivity: 0.65, roughness: 0.25, elevation: 'flat' },
      mud: { baseColor: '#6d4c41', variationColors: ['#5d4037', '#795548'], texture: 'organic', reflectivity: 0.28, roughness: 0.68, elevation: 'low' },
      sand: { baseColor: '#d7ccc8', variationColors: ['#bcaaa4', '#efebe9'], texture: 'smooth', reflectivity: 0.2, roughness: 0.55, elevation: 'flat' },
      snow: { baseColor: '#eceff1', variationColors: ['#cfd8dc', '#fafafa'], texture: 'crystalline', reflectivity: 0.85, roughness: 0.3, elevation: 'low' },
      cave_floor: { baseColor: '#455a64', variationColors: ['#37474f', '#546e7a'], texture: 'rough', reflectivity: 0.08, roughness: 0.88, elevation: 'variable' },
      dungeon_floor: { baseColor: '#6d4c41', variationColors: ['#5d4037', '#795548'], texture: 'patterned', reflectivity: 0.12, roughness: 0.72, elevation: 'flat' },
    },
    objectStyles: {
      signpost: { baseScale: 0.65, scaleVariance: 0.1, rotationVariance: 0.1, clusterChance: 0.0, clusterSize: [1, 1], shadowIntensity: 0.45, heightOffset: 0, sway: false },
      rock_small: { baseScale: 0.3, scaleVariance: 0.2, rotationVariance: 1.0, clusterChance: 0.25, clusterSize: [1, 3], shadowIntensity: 0.45, heightOffset: 0, sway: false },
    },
    lighting: {
      ambientColor: '#fff8e1',
      ambientIntensity: 0.75,
      sunColor: '#fff9c4',
      sunAngle: 50,
      sunIntensity: 0.9,
      shadowColor: '#5d4037',
      shadowSoftness: 0.35,
    },
    atmosphere: {
      fogColor: '#e8e0d5',
      fogDensity: 0.08,
      fogStart: 45,
      fogEnd: 130,
      skyColor: '#87ceeb',
      haziness: 0.1,
    },
    particles: [],
    audio: {
      ambient: ['wind_gentle', 'birds'],
      footsteps: 'gravel',
    },
    vignette: {
      color: '#3e2723',
      intensity: 0.12,
      radius: 0.85,
    },
    colorGrading: {
      saturation: 1.05,
      contrast: 1.02,
      brightness: 1.02,
      temperature: 0.05,
      tint: '#fff8e1',
    },
  },
};

export function getBiomeProfile(biome: BiomeType): BiomeVisualProfile {
  return BIOME_VISUAL_PROFILES[biome];
}

export function applyVisualKitOverrides(
  baseProfile: BiomeVisualProfile,
  visualKit: VisualKit
): BiomeVisualProfile {
  const lightingOverride = LIGHTING_PRESETS[visualKit.lightingPreset] || {};
  const weatherParticles = WEATHER_EFFECTS[visualKit.weatherOverlay] || [];
  
  return {
    ...baseProfile,
    lighting: {
      ...baseProfile.lighting,
      ...lightingOverride,
      ambientColor: visualKit.ambientColor || baseProfile.lighting.ambientColor,
    },
    atmosphere: {
      ...baseProfile.atmosphere,
      fogColor: visualKit.fogColor || baseProfile.atmosphere.fogColor,
      fogDensity: visualKit.fogDensity ?? baseProfile.atmosphere.fogDensity,
    },
    particles: [...baseProfile.particles, ...visualKit.particleEffects, ...weatherParticles],
    colorGrading: {
      saturation: visualKit.colorGrading.saturation ?? baseProfile.colorGrading.saturation,
      contrast: visualKit.colorGrading.contrast ?? baseProfile.colorGrading.contrast,
      brightness: visualKit.colorGrading.brightness ?? baseProfile.colorGrading.brightness,
      temperature: baseProfile.colorGrading.temperature,
      tint: visualKit.colorGrading.tint || baseProfile.colorGrading.tint,
    },
  };
}

export function getTerrainColor(biome: BiomeType, terrain: TerrainType, variation: number = 0): string {
  const profile = BIOME_VISUAL_PROFILES[biome];
  const palette = profile.terrainPalettes[terrain];
  
  if (!palette) {
    return '#808080';
  }
  
  if (variation === 0 || palette.variationColors.length === 0) {
    return palette.baseColor;
  }
  
  const index = Math.floor(Math.abs(variation) * palette.variationColors.length) % palette.variationColors.length;
  return palette.variationColors[index];
}

export function getObjectStyle(biome: BiomeType, objectType: ObjectType): ObjectStyle | null {
  const profile = BIOME_VISUAL_PROFILES[biome];
  return profile.objectStyles[objectType] || null;
}
