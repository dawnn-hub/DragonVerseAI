import berriesImg from '@assets/generated_images/colorful_fantasy_berries_basket.png';
import herbsImg from '@assets/generated_images/common_medicinal_herbs_bundle.png';
import dyesImg from '@assets/generated_images/colorful_natural_dye_bottles.png';
import honeyImg from '@assets/generated_images/golden_wild_honeycomb.png';
import feyBerriesImg from '@assets/generated_images/magical_fey_berries_glowing.png';
import glowBerriesImg from '@assets/generated_images/luminescent_glow_berries_epic.png';
import peltsImg from '@assets/generated_images/soft_bunny_pelts_stack.png';
import bonesImg from '@assets/generated_images/small_bunny_bones_pile.png';
import mushroomsImg from '@assets/generated_images/cave_mushroom_variety.png';
import bunnyHornsImg from '@assets/generated_images/magical_bunny_horns_rare.png';
import kingPeltImg from '@assets/generated_images/legendary_king_bunny_pelt.png';
import logsImg from '@assets/generated_images/quality_wood_logs_stack.png';
import barkImg from '@assets/generated_images/fibrous_tree_bark_strips.png';
import resinsImg from '@assets/generated_images/amber_tree_resin_jar.png';
import vinesImg from '@assets/generated_images/coiled_sturdy_vines.png';
import heartwoodImg from '@assets/generated_images/magical_ancient_heartwood.png';
import ancientWoodImg from '@assets/generated_images/legendary_primordial_wood.png';
import ironOreImg from '@assets/generated_images/raw_iron_ore_chunks.png';
import gemsImg from '@assets/generated_images/uncut_rough_gemstones.png';
import crystalsImg from '@assets/generated_images/clear_crystal_shards.png';
import stoneImg from '@assets/generated_images/quality_stone_blocks_masonry.png';
import prismaticShardsImg from '@assets/generated_images/prismatic_rainbow_crystals_epic.png';
import clayImg from '@assets/generated_images/smooth_potters_clay.png';
import pigmentsImg from '@assets/generated_images/colorful_mineral_pigments_jars.png';
import reedsImg from '@assets/generated_images/flexible_river_reeds_bundle.png';
import fossilsImg from '@assets/generated_images/ancient_fossils_remains.png';
import volcanicAshImg from '@assets/generated_images/volcanic_ash_bowl.png';
import metalOreImg from '@assets/generated_images/refined_metal_ore_silver.png';
import coalImg from '@assets/generated_images/black_smithing_coal_pile.png';
import sulfurImg from '@assets/generated_images/yellow_sulfur_crystals.png';
import lavaRocksImg from '@assets/generated_images/dark_porous_lava_rocks.png';
import dragonfireOreImg from '@assets/generated_images/dragonfire_ore_epic_flames.png';
import fibersImg from '@assets/generated_images/strong_plant_fibers_bundle.png';
import spiderSilkImg from '@assets/generated_images/shimmering_spider_silk_strands.png';
import dyePlantsImg from '@assets/generated_images/vibrant_dye_plant_flowers.png';
import enchantedVinesImg from '@assets/generated_images/enchanted_magical_vines_glowing.png';
import scrapsImg from '@assets/generated_images/mechanical_scraps_gears.png';
import glassSandImg from '@assets/generated_images/fine_glass_sand_bowl.png';
import fishScalesImg from '@assets/generated_images/iridescent_fish_scales_pile.png';
import aquaticHerbsImg from '@assets/generated_images/aquatic_water_herbs.png';
import sunkenRelicsImg from '@assets/generated_images/sunken_relics_artifacts_epic.png';

export const MATERIAL_IMAGES: Record<string, string> = {
  'berries': berriesImg,
  'herbs': herbsImg,
  'dyes': dyesImg,
  'honey': honeyImg,
  'fey-berries': feyBerriesImg,
  'glow-berries': glowBerriesImg,
  'pelts': peltsImg,
  'bones': bonesImg,
  'mushrooms': mushroomsImg,
  'bunny-horns': bunnyHornsImg,
  'king-pelt': kingPeltImg,
  'logs': logsImg,
  'bark': barkImg,
  'resins': resinsImg,
  'vines': vinesImg,
  'heartwood': heartwoodImg,
  'ancient-wood': ancientWoodImg,
  'iron-ore': ironOreImg,
  'gems': gemsImg,
  'crystals': crystalsImg,
  'stone': stoneImg,
  'prismatic-shards': prismaticShardsImg,
  'clay': clayImg,
  'pigments': pigmentsImg,
  'reeds': reedsImg,
  'fossils': fossilsImg,
  'volcanic-ash': volcanicAshImg,
  'metal-ore': metalOreImg,
  'coal': coalImg,
  'sulfur': sulfurImg,
  'lava-rocks': lavaRocksImg,
  'dragonfire-ore': dragonfireOreImg,
  'fibers': fibersImg,
  'spider-silk': spiderSilkImg,
  'dye-plants': dyePlantsImg,
  'enchanted-vines': enchantedVinesImg,
  'scraps': scrapsImg,
  'glass-sand': glassSandImg,
  'fish-scales': fishScalesImg,
  'aquatic-herbs': aquaticHerbsImg,
  'sunken-relics': sunkenRelicsImg,
};

export function getMaterialImage(slug: string): string | undefined {
  return MATERIAL_IMAGES[slug];
}
