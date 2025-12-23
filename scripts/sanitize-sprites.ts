import sharp from 'sharp';
import * as fs from 'fs';
import * as path from 'path';

const ASSETS_DIR = path.join(process.cwd(), 'attached_assets', 'generated_images');

const CHECKER_COLORS = [
  { r: 243, g: 243, b: 243 },
  { r: 220, g: 220, b: 220 },
  { r: 204, g: 204, b: 204 },
  { r: 238, g: 238, b: 238 },
  { r: 255, g: 255, b: 255 },
  { r: 250, g: 250, b: 250 },
  { r: 245, g: 245, b: 245 },
  { r: 240, g: 240, b: 240 },
  { r: 235, g: 235, b: 235 },
  { r: 230, g: 230, b: 230 },
  { r: 225, g: 225, b: 225 },
];

const TOLERANCE = 15;

function isCheckerColor(r: number, g: number, b: number): boolean {
  for (const checker of CHECKER_COLORS) {
    if (
      Math.abs(r - checker.r) <= TOLERANCE &&
      Math.abs(g - checker.g) <= TOLERANCE &&
      Math.abs(b - checker.b) <= TOLERANCE
    ) {
      const grayDiff = Math.abs(r - g) + Math.abs(g - b) + Math.abs(r - b);
      if (grayDiff < 20) {
        return true;
      }
    }
  }
  return false;
}

async function sanitizeImage(inputPath: string, outputPath: string): Promise<boolean> {
  try {
    const image = sharp(inputPath);
    const metadata = await image.metadata();
    
    if (!metadata.width || !metadata.height) {
      console.log(`  Skipping ${path.basename(inputPath)}: invalid metadata`);
      return false;
    }

    const { data, info } = await image
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const pixels = new Uint8Array(data);
    let modifiedPixels = 0;

    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i];
      const g = pixels[i + 1];
      const b = pixels[i + 2];
      
      if (isCheckerColor(r, g, b)) {
        pixels[i + 3] = 0;
        modifiedPixels++;
      }
    }

    const sanitizedBuffer = Buffer.from(pixels);
    
    const sanitizedImage = sharp(sanitizedBuffer, {
      raw: {
        width: info.width,
        height: info.height,
        channels: 4
      }
    });
    
    const trimmedImage = sanitizedImage.trim({
      background: { r: 0, g: 0, b: 0, alpha: 0 },
      threshold: 10
    });
    
    await trimmedImage.png().toFile(outputPath);
    
    const trimmedMeta = await sharp(outputPath).metadata();
    const originalSize = `${info.width}x${info.height}`;
    const trimmedSize = `${trimmedMeta.width}x${trimmedMeta.height}`;
    
    console.log(`  Sanitized & trimmed ${path.basename(inputPath)} -> ${path.basename(outputPath)}`);
    console.log(`    Size: ${originalSize} -> ${trimmedSize} (${modifiedPixels} checker pixels removed)`);
    return true;
  } catch (error) {
    console.error(`  Error processing ${path.basename(inputPath)}:`, error);
    return false;
  }
}

async function main() {
  console.log('Sanitizing sprite images to remove checkered backgrounds...\n');

  const spriteFiles = [
    // Environment sprites
    'isometric_oak_tree_sprite.png',
    'isometric_pine_tree_sprite.png',
    'isometric_boulder_sprite.png',
    'isometric_bush_sprite.png',
    'isometric_treasure_chest_sprite.png',
    'isometric_ruins_pillar_sprite.png',
    'isometric_warrior_character_sprite.png',
    'isometric_archer_character_sprite.png',
    'isometric_mage_character_sprite.png',
    'isometric_goblin_enemy_sprite.png',
    'isometric_orc_enemy_sprite.png',
    'isometric_skeleton_enemy_sprite.png',
    'isometric_grass_terrain_tile.png',
    'isometric_forest_terrain_tile.png',
    'isometric_dirt_terrain_tile.png',
    'isometric_stone_terrain_tile.png',
    'isometric_water_terrain_tile.png',
    'isometric_snow_terrain_tile.png',
    'isometric_swamp_terrain_tile.png',
    'isometric_cave_floor_tile.png',
    'isometric_sand_terrain_tile.png',
    'isometric_oak_tree_sprite_transparent.png',
    'isometric_pine_tree_sprite_transparent.png',
    'isometric_boulder_sprite_transparent.png',
    'isometric_bush_sprite_transparent.png',
    'clean_goblin_sprite.png',
    'clean_skeleton_sprite.png',
    'clean_wolf_sprite.png',
    'clean_zombie_sprite.png',
    'clean_orc_sprite.png',
    'clean_spider_sprite.png',
    'clean_bugbear_sprite.png',
    'clean_ogre_sprite.png',
    'clean_bandit_sprite.png',
    'clean_bandit_captain_sprite.png',
    'clean_dire_wolf_sprite.png',
    'clean_troll_sprite.png',
    'clean_owlbear_sprite.png',
    'clean_ghoul_sprite.png',
    'clean_wight_sprite.png',
    'clean_wraith_sprite.png',
    // New monster battle sprites
    'isometric_goblin_warrior_sprite.png',
    'isometric_skeleton_warrior_sprite.png',
    'isometric_wolf_predator_sprite.png',
    'isometric_zombie_undead_sprite.png',
    'isometric_orc_warrior_sprite.png',
    'isometric_giant_spider_sprite.png',
    'isometric_bugbear_warrior_sprite.png',
    'isometric_ogre_giant_sprite.png',
    'isometric_troll_monster_sprite.png',
    'isometric_wight_undead_sprite.png',
    'isometric_wraith_ghost_sprite.png',
    'isometric_bandit_rogue_sprite.png',
    'isometric_bandit_captain_sprite.png',
    'isometric_dire_wolf_sprite.png',
    'isometric_owlbear_creature_sprite.png',
    'isometric_ghoul_undead_sprite.png',
    // Monster portraits
    'goblin_monster_portrait.png',
    'skeleton_monster_portrait.png',
    'wolf_beast_portrait.png',
    'zombie_undead_portrait.png',
    'orc_warrior_portrait.png',
    'giant_spider_portrait.png',
    'bugbear_monster_portrait.png',
    'ogre_giant_portrait.png',
    'troll_monster_portrait.png',
    'wight_undead_portrait.png',
    'wraith_specter_portrait.png',
    'bandit_rogue_portrait.png',
    'bandit_captain_portrait.png',
    'dire_wolf_beast_portrait.png',
    'owlbear_creature_portrait.png',
    'ghoul_undead_portrait.png',
    // New natural ground textures (December 2025)
    'grass_ground_seamless_texture.png',
    'forest_floor_seamless_texture.png',
    'dirt_path_seamless_texture.png',
    'stone_ground_seamless_texture.png',
    'water_surface_seamless_texture.png',
    'swamp_ground_seamless_texture.png',
    'snow_ground_seamless_texture.png',
    'sand_ground_seamless_texture.png',
    'cave_floor_seamless_texture.png',
    // New object sprites without shadows (December 2025)
    'oak_tree_sprite_no_shadow.png',
    'pine_tree_sprite_no_shadow.png',
    'bush_shrub_sprite_no_shadow.png',
    'boulder_rock_sprite_no_shadow.png',
    'ruins_pillar_sprite_no_shadow.png',
    'treasure_chest_sprite_no_shadow.png',
    // New natural isometric tiles (December 2025)
    'natural_isometric_grass_tile.png',
    'natural_isometric_forest_tile.png',
    'natural_isometric_dirt_tile.png',
    'natural_isometric_stone_tile.png',
    'natural_isometric_water_tile.png',
    'natural_isometric_swamp_tile.png',
    'natural_isometric_snow_tile.png',
    'natural_isometric_sand_tile.png',
    'natural_isometric_cave_tile.png',
  ];

  let successCount = 0;
  
  for (const file of spriteFiles) {
    const inputPath = path.join(ASSETS_DIR, file);
    
    if (!fs.existsSync(inputPath)) {
      console.log(`  Skipping ${file}: file not found`);
      continue;
    }

    const baseName = file.replace('.png', '');
    const outputName = baseName.includes('_clean') ? file : `${baseName}_clean.png`;
    const outputPath = path.join(ASSETS_DIR, outputName);

    const success = await sanitizeImage(inputPath, outputPath);
    if (success) successCount++;
  }

  console.log(`\nSanitization complete. ${successCount} images processed.`);
}

main().catch(console.error);
