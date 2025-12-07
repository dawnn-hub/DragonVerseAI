import berryMeadows1 from '@assets/generated_images/berry_meadows_hex_tile_1.png';
import berryMeadows2 from '@assets/generated_images/berry_meadows_hex_tile_2.png';
import berryMeadows3 from '@assets/generated_images/berry_meadows_hex_tile_3.png';

import bunnyWarrens1 from '@assets/generated_images/bunny_warren_ground_texture_1.png';
import bunnyWarrens2 from '@assets/generated_images/bunny_warren_ground_texture_2.png';
import bunnyWarrens3 from '@assets/generated_images/bunny_warren_ground_texture_3.png';
import bunnyWarrens4 from '@assets/generated_images/bunny_warren_ground_texture_4.png';
import bunnyWarrens5 from '@assets/generated_images/bunny_warren_ground_texture_5.png';
import bunnyWarrens6 from '@assets/generated_images/bunny_warren_ground_texture_6.png';
import bunnyWarrens7 from '@assets/generated_images/bunny_warren_ground_texture_7.png';

import potteryPits1 from '@assets/generated_images/pottery_pits_hex_tile_1.png';
import potteryPits2 from '@assets/generated_images/pottery_pits_hex_tile_2.png';
import potteryPits3 from '@assets/generated_images/pottery_pits_hex_tile_3.png';

import crystalCaves1 from '@assets/generated_images/crystal_caves_hex_tile_1.png';
import crystalCaves2 from '@assets/generated_images/crystal_caves_hex_tile_2.png';
import crystalCaves3 from '@assets/generated_images/crystal_caves_hex_tile_3.png';

import forgeFoothills1 from '@assets/generated_images/forge_foothills_hex_tile_1.png';
import forgeFoothills2 from '@assets/generated_images/forge_foothills_hex_tile_2.png';
import forgeFoothills3 from '@assets/generated_images/forge_foothills_hex_tile_3.png';

import timberThickets1 from '@assets/generated_images/timber_thickets_hex_tile_1.png';
import timberThickets2 from '@assets/generated_images/timber_thickets_hex_tile_2.png';
import timberThickets3 from '@assets/generated_images/timber_thickets_hex_tile_3.png';

import tinkerTarns1 from '@assets/generated_images/tinker_tarns_hex_tile_1.png';
import tinkerTarns2 from '@assets/generated_images/tinker_tarns_hex_tile_2.png';
import tinkerTarns3 from '@assets/generated_images/tinker_tarns_hex_tile_3.png';

import weaversWeald1 from '@assets/generated_images/weavers_weald_hex_tile_1.png';
import weaversWeald2 from '@assets/generated_images/weavers_weald_hex_tile_2.png';
import weaversWeald3 from '@assets/generated_images/weavers_weald_hex_tile_3.png';

import campTile from '@assets/generated_images/camp_hex_tile.png';
import rockObstacle from '@assets/generated_images/rock_obstacle_tile.png';
import bushObstacle from '@assets/generated_images/bush_obstacle_tile.png';
import waterObstacle1 from '@assets/generated_images/underground_water_texture_1.png';
import waterObstacle2 from '@assets/generated_images/underground_water_texture_2.png';
import waterObstacle3 from '@assets/generated_images/underground_water_texture_3.png';

export interface BiomeTileSet {
  tiles: string[];
  obstacles: string[];
  fogColor: string;
  ambientColor: string;
}

export const BIOME_TILE_SETS: Record<string, BiomeTileSet> = {
  "berry-meadows": {
    tiles: [berryMeadows1, berryMeadows2, berryMeadows3],
    obstacles: [rockObstacle, bushObstacle],
    fogColor: "#1a2a12",
    ambientColor: "#4a7c32"
  },
  "bunny-warrens": {
    tiles: [bunnyWarrens1, bunnyWarrens2, bunnyWarrens3, bunnyWarrens4, bunnyWarrens5, bunnyWarrens6, bunnyWarrens7],
    obstacles: [rockObstacle, bushObstacle],
    fogColor: "#2a211a",
    ambientColor: "#6b5344"
  },
  "pottery-pits": {
    tiles: [potteryPits1, potteryPits2, potteryPits3],
    obstacles: [rockObstacle, waterObstacle1],
    fogColor: "#2a251f",
    ambientColor: "#7a6b5a"
  },
  "crystal-caves": {
    tiles: [crystalCaves1, crystalCaves2, crystalCaves3],
    obstacles: [rockObstacle],
    fogColor: "#1a1f2a",
    ambientColor: "#3d4a6b"
  },
  "forge-foothills": {
    tiles: [forgeFoothills1, forgeFoothills2, forgeFoothills3],
    obstacles: [rockObstacle],
    fogColor: "#2a120a",
    ambientColor: "#8b3a1a"
  },
  "timber-thickets": {
    tiles: [timberThickets1, timberThickets2, timberThickets3],
    obstacles: [rockObstacle, bushObstacle],
    fogColor: "#0c220e",
    ambientColor: "#1e5522"
  },
  "tinkers-tarns": {
    tiles: [tinkerTarns1, tinkerTarns2, tinkerTarns3],
    obstacles: [waterObstacle1, waterObstacle2, rockObstacle],
    fogColor: "#152230",
    ambientColor: "#3a5a7b"
  },
  "weavers-weald": {
    tiles: [weaversWeald1, weaversWeald2, weaversWeald3],
    obstacles: [bushObstacle, rockObstacle],
    fogColor: "#221a2a",
    ambientColor: "#5a3a6b"
  }
};

export const OBSTACLE_TILES = {
  rock: rockObstacle,
  bush: bushObstacle,
  water: [waterObstacle1, waterObstacle2, waterObstacle3]
};

export const CAMP_TILE = campTile;

function simpleNoise(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233 + seed * 43758.5453) * 43758.5453;
  return n - Math.floor(n);
}

export function getTileForHex(regionSlug: string, q: number, r: number): string {
  const tileSet = BIOME_TILE_SETS[regionSlug];
  if (!tileSet) return BIOME_TILE_SETS["berry-meadows"].tiles[0];
  
  const clusterScale = 3.5;
  const clusterQ = Math.floor(q / clusterScale);
  const clusterR = Math.floor(r / clusterScale);
  
  const noise1 = simpleNoise(clusterQ * 0.7, clusterR * 0.7, 1);
  const noise2 = simpleNoise(clusterQ * 1.3 + 100, clusterR * 1.3 + 100, 2);
  const combined = (noise1 + noise2 * 0.5) / 1.5;
  
  const tileIndex = Math.floor(combined * tileSet.tiles.length * 1.5) % tileSet.tiles.length;
  return tileSet.tiles[Math.abs(tileIndex)];
}

export function getObstacleForHex(regionSlug: string, obstacleType: string, q: number = 0, r: number = 0): string {
  if (obstacleType === "rock") return rockObstacle;
  if (obstacleType === "water") {
    const waterTiles = [waterObstacle1, waterObstacle2, waterObstacle3];
    const index = Math.abs((q * 7 + r * 13) % waterTiles.length);
    return waterTiles[index];
  }
  if (obstacleType === "bush") return bushObstacle;
  return rockObstacle;
}

export function shouldBeObstacle(q: number, r: number, seed: number = 0): { isObstacle: boolean; type: string | null } {
  if (q === 15 && r === 15) return { isObstacle: false, type: null };
  if (Math.abs(q - 15) <= 2 && Math.abs(r - 15) <= 2) return { isObstacle: false, type: null };
  
  const noise1 = simpleNoise(q * 0.15, r * 0.15, seed + 100);
  const noise2 = simpleNoise(q * 0.3 + 50, r * 0.3 + 50, seed + 200);
  const combined = (noise1 + noise2 * 0.5) / 1.5;
  
  const mazeNoise = simpleNoise(q * 0.4, r * 0.4, seed + 300);
  const isMazeWall = mazeNoise > 0.65 && mazeNoise < 0.85;
  
  const clusterNoise = simpleNoise(q * 0.08, r * 0.08, seed + 400);
  const isInCluster = clusterNoise > 0.7;
  
  const riverNoise = simpleNoise(q * 0.05, r * 0.2, seed + 500);
  const isRiver = riverNoise > 0.75 && riverNoise < 0.85;
  
  if (isRiver) {
    return { isObstacle: true, type: "water" };
  }
  
  if (isMazeWall || (isInCluster && combined > 0.6)) {
    const typeNoise = simpleNoise(q * 0.5, r * 0.5, seed + 600);
    if (typeNoise < 0.4) return { isObstacle: true, type: "rock" };
    if (typeNoise < 0.7) return { isObstacle: true, type: "bush" };
    return { isObstacle: true, type: "water" };
  }
  
  return { isObstacle: false, type: null };
}
