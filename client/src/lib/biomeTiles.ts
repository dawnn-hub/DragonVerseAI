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

import berryBramble from '@assets/generated_images/berry_meadows_bramble_texture_1.png';
import berryCart from '@assets/generated_images/berry_meadows_cart_wreckage_texture.png';

import bunnyWarrenSinkhole from '@assets/generated_images/bunny_warrens_sinkhole_texture.png';
import bunnyWarrenSpore from '@assets/generated_images/bunny_warrens_spore_mound_texture.png';

import timberRoots from '@assets/generated_images/timber_thickets_root_mass_texture.png';
import timberHedge from '@assets/generated_images/timber_thickets_hedge_wall_texture.png';

import crystalSpire from '@assets/generated_images/crystal_caves_crystal_spire_texture.png';
import crystalGeode from '@assets/generated_images/crystal_caves_geode_fissure_texture.png';

import potteryMud from '@assets/generated_images/pottery_pits_mud_pit_texture.png';
import potteryKiln from '@assets/generated_images/pottery_pits_clay_kiln_texture.png';

import forgeLava from '@assets/generated_images/forge_foothills_lava_vent_texture.png';
import forgeSlag from '@assets/generated_images/forge_foothills_slag_boulder_texture.png';

import weaverCocoon from '@assets/generated_images/weavers_weald_cocoon_cluster_texture.png';
import weaverWeb from '@assets/generated_images/weavers_weald_arcane_web_texture.png';

import tinkerGears from '@assets/generated_images/tinkers_tarns_flooded_gears_texture.png';
import tinkerAutomaton from '@assets/generated_images/tinkers_tarns_automaton_wreckage_texture.png';

export interface BiomeTileSet {
  tiles: string[];
  obstacles: string[];
  fogColor: string;
  ambientColor: string;
}

export const BIOME_TILE_SETS: Record<string, BiomeTileSet> = {
  "berry-meadows": {
    tiles: [berryMeadows1, berryMeadows2, berryMeadows3],
    obstacles: [berryBramble, berryCart],
    fogColor: "#1a2a12",
    ambientColor: "#4a7c32"
  },
  "bunny-warrens": {
    tiles: [bunnyWarrens1, bunnyWarrens2, bunnyWarrens3, bunnyWarrens4, bunnyWarrens5, bunnyWarrens6, bunnyWarrens7],
    obstacles: [bunnyWarrenSinkhole, bunnyWarrenSpore],
    fogColor: "#2a211a",
    ambientColor: "#6b5344"
  },
  "pottery-pits": {
    tiles: [potteryPits1, potteryPits2, potteryPits3],
    obstacles: [potteryMud, potteryKiln],
    fogColor: "#2a251f",
    ambientColor: "#7a6b5a"
  },
  "crystal-caves": {
    tiles: [crystalCaves1, crystalCaves2, crystalCaves3],
    obstacles: [crystalSpire, crystalGeode],
    fogColor: "#1a1f2a",
    ambientColor: "#3d4a6b"
  },
  "forge-foothills": {
    tiles: [forgeFoothills1, forgeFoothills2, forgeFoothills3],
    obstacles: [forgeLava, forgeSlag],
    fogColor: "#2a120a",
    ambientColor: "#8b3a1a"
  },
  "timber-thickets": {
    tiles: [timberThickets1, timberThickets2, timberThickets3],
    obstacles: [timberRoots, timberHedge],
    fogColor: "#0c220e",
    ambientColor: "#1e5522"
  },
  "tinkers-tarns": {
    tiles: [tinkerTarns1, tinkerTarns2, tinkerTarns3],
    obstacles: [tinkerGears, tinkerAutomaton],
    fogColor: "#152230",
    ambientColor: "#3a5a7b"
  },
  "weavers-weald": {
    tiles: [weaversWeald1, weaversWeald2, weaversWeald3],
    obstacles: [weaverCocoon, weaverWeb],
    fogColor: "#221a2a",
    ambientColor: "#5a3a6b"
  }
};

export const BIOME_OBSTACLE_NAMES: Record<string, string[]> = {
  "berry-meadows": ["Thorned Bramble", "Berry Cart Wreckage"],
  "bunny-warrens": ["Burrow Sinkhole", "Spore Mound"],
  "pottery-pits": ["Bubbling Mud Pit", "Clay Kiln"],
  "crystal-caves": ["Crystal Spire", "Geode Fissure"],
  "forge-foothills": ["Lava Vent", "Slag Boulder"],
  "timber-thickets": ["Root Mass", "Hedge Wall"],
  "tinkers-tarns": ["Flooded Gearworks", "Automaton Wreckage"],
  "weavers-weald": ["Cocoon Cluster", "Arcane Web"]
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

export function getObstacleForHex(regionSlug: string, obstacleIndex: number, q: number = 0, r: number = 0): string {
  const tileSet = BIOME_TILE_SETS[regionSlug];
  if (!tileSet || !tileSet.obstacles.length) {
    return BIOME_TILE_SETS["berry-meadows"].obstacles[0];
  }
  const index = Math.abs(obstacleIndex) % tileSet.obstacles.length;
  return tileSet.obstacles[index];
}

export function getObstacleName(regionSlug: string, obstacleIndex: number): string {
  const names = BIOME_OBSTACLE_NAMES[regionSlug];
  if (!names || !names.length) return "Impassable Terrain";
  const index = Math.abs(obstacleIndex) % names.length;
  return names[index];
}

export function shouldBeObstacle(q: number, r: number, seed: number = 0): { isObstacle: boolean; obstacleIndex: number } {
  if (q === 15 && r === 15) return { isObstacle: false, obstacleIndex: 0 };
  if (Math.abs(q - 15) <= 2 && Math.abs(r - 15) <= 2) return { isObstacle: false, obstacleIndex: 0 };
  
  const noise1 = simpleNoise(q * 0.15, r * 0.15, seed + 100);
  const noise2 = simpleNoise(q * 0.3 + 50, r * 0.3 + 50, seed + 200);
  const combined = (noise1 + noise2 * 0.5) / 1.5;
  
  const mazeNoise = simpleNoise(q * 0.4, r * 0.4, seed + 300);
  const isMazeWall = mazeNoise > 0.65 && mazeNoise < 0.85;
  
  const clusterNoise = simpleNoise(q * 0.08, r * 0.08, seed + 400);
  const isInCluster = clusterNoise > 0.7;
  
  if (isMazeWall || (isInCluster && combined > 0.6)) {
    const typeNoise = simpleNoise(q * 0.5, r * 0.5, seed + 600);
    const obstacleIndex = typeNoise < 0.5 ? 0 : 1;
    return { isObstacle: true, obstacleIndex };
  }
  
  return { isObstacle: false, obstacleIndex: 0 };
}
