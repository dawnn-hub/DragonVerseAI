import dragonbornImg from '@assets/generated_images/dragonborn_fantasy_character_portrait.png';
import dwarfImg from '@assets/generated_images/dwarf_fantasy_character_portrait.png';
import elfImg from '@assets/generated_images/elf_fantasy_character_portrait.png';
import gnomeImg from '@assets/generated_images/gnome_fantasy_character_portrait.png';
import halfElfImg from '@assets/generated_images/half-elf_fantasy_character_portrait.png';
import halfOrcImg from '@assets/generated_images/half-orc_fantasy_character_portrait.png';
import halflingImg from '@assets/generated_images/halfling_fantasy_character_portrait.png';
import humanImg from '@assets/generated_images/human_fantasy_character_portrait.png';
import tieflingImg from '@assets/generated_images/tiefling_fantasy_character_portrait.png';
import drowImg from '@assets/generated_images/drow_fantasy_character_portrait.png';
import alseidImg from '@assets/generated_images/alseid_deer_fey_portrait.png';
import catfolkImg from '@assets/generated_images/catfolk_feline_humanoid_portrait.png';
import darakhulImg from '@assets/generated_images/darakhul_undead_ghoul_portrait.png';
import derroImg from '@assets/generated_images/derro_underground_dwarf_portrait.png';
import erinaImg from '@assets/generated_images/erina_hedgehog_folk_portrait.png';
import koboldImg from '@assets/generated_images/kobold_reptilian_humanoid_portrait.png';
import minotaurImg from '@assets/generated_images/minotaur_bull_humanoid_portrait.png';
import lizardfolkImg from '@assets/generated_images/lizardfolk_reptile_humanoid_portrait.png';
import goblinImg from '@assets/generated_images/goblin_small_humanoid_portrait.png';
import aasimarImg from '@assets/generated_images/aasimar_celestial_humanoid_portrait.png';
import mushroomfolkImg from '@assets/generated_images/mushroomfolk_fungal_humanoid_portrait.png';
import satarreImg from '@assets/generated_images/satarre_grey_alien_humanoid_portrait.png';
import shadeImg from '@assets/generated_images/shade_shadow_humanoid_portrait.png';
import centaurImg from '@assets/generated_images/centaur_horse_humanoid_portrait.png';
import goliathImg from '@assets/generated_images/goliath_giant_humanoid_portrait.png';
import firbolgImg from '@assets/generated_images/firbolg_gentle_giant_portrait.png';
import tabaxiImg from '@assets/generated_images/tabaxi_cat_humanoid_portrait.png';
import kenkuImg from '@assets/generated_images/kenku_crow_humanoid_portrait.png';
import tortleImg from '@assets/generated_images/tortle_turtle_humanoid_portrait.png';
import tritonImg from '@assets/generated_images/triton_aquatic_humanoid_portrait.png';
import aarakocraImg from '@assets/generated_images/aarakocra_bird_humanoid_portrait.png';
import genasiImg from '@assets/generated_images/genasi_fire_elemental_portrait.png';
import warforgedImg from '@assets/generated_images/warforged_construct_humanoid_portrait.png';

export const raceImages: Record<string, string> = {
  'dragonborn': dragonbornImg,
  'dwarf': dwarfImg,
  'hill-dwarf': dwarfImg,
  'mountain-dwarf': dwarfImg,
  'duergar': dwarfImg,
  'elf': elfImg,
  'high-elf': elfImg,
  'wood-elf': elfImg,
  'dark-elf': drowImg,
  'drow': drowImg,
  'eladrin': elfImg,
  'sea-elf': tritonImg,
  'gnome': gnomeImg,
  'forest-gnome': gnomeImg,
  'rock-gnome': gnomeImg,
  'deep-gnome': gnomeImg,
  'svirfneblin': gnomeImg,
  'half-elf': halfElfImg,
  'half-orc': halfOrcImg,
  'orc': halfOrcImg,
  'halfling': halflingImg,
  'lightfoot-halfling': halflingImg,
  'stout-halfling': halflingImg,
  'ghostwise-halfling': halflingImg,
  'human': humanImg,
  'variant-human': humanImg,
  'tiefling': tieflingImg,
  'alseid': alseidImg,
  'catfolk': catfolkImg,
  'darakhul': darakhulImg,
  'derro': derroImg,
  'erina': erinaImg,
  'kobold': koboldImg,
  'minotaur': minotaurImg,
  'lizardfolk': lizardfolkImg,
  'goblin': goblinImg,
  'aasimar': aasimarImg,
  'protector-aasimar': aasimarImg,
  'scourge-aasimar': aasimarImg,
  'fallen-aasimar': aasimarImg,
  'mushroomfolk': mushroomfolkImg,
  'myconid': mushroomfolkImg,
  'satarre': satarreImg,
  'shade': shadeImg,
  'shadar-kai': shadeImg,
  'shadow': shadeImg,
  'centaur': centaurImg,
  'goliath': goliathImg,
  'firbolg': firbolgImg,
  'tabaxi': tabaxiImg,
  'leonin': tabaxiImg,
  'shifter': tabaxiImg,
  'kenku': kenkuImg,
  'tortle': tortleImg,
  'triton': tritonImg,
  'aarakocra': aarakocraImg,
  'genasi': genasiImg,
  'air-genasi': genasiImg,
  'earth-genasi': genasiImg,
  'fire-genasi': genasiImg,
  'water-genasi': tritonImg,
  'warforged': warforgedImg,
  'changeling': humanImg,
  'kalashtar': humanImg,
  'bugbear': goblinImg,
  'hobgoblin': goblinImg,
  'yuan-ti': lizardfolkImg,
  'yuan-ti-pureblood': lizardfolkImg,
  'gith': elfImg,
  'githyanki': elfImg,
  'githzerai': elfImg,
  'grung': lizardfolkImg,
  'locathah': tritonImg,
  'loxodon': goliathImg,
  'vedalken': elfImg,
  'simic-hybrid': tritonImg,
  'verdan': goblinImg,
  'satyr': alseidImg,
  'fairy': aasimarImg,
  'harengon': erinaImg,
  'owlin': aarakocraImg,
  'autognome': warforgedImg,
  'hadozee': tabaxiImg,
  'plasmoid': mushroomfolkImg,
  'thri-kreen': lizardfolkImg,
  'rabbitfolk': erinaImg,
  'mousefolk': erinaImg,
  'ratfolk': erinaImg,
  'bearfolk': goliathImg,
  'trollkin': halfOrcImg,
  'ravenfolk': kenkuImg,
  'huginn': kenkuImg,
};

export function getRaceImage(raceSlug: string): string | null {
  const normalizedSlug = raceSlug.toLowerCase().replace(/\s+/g, '-');
  
  if (raceImages[normalizedSlug]) {
    return raceImages[normalizedSlug];
  }
  
  for (const [key, img] of Object.entries(raceImages)) {
    if (normalizedSlug.includes(key) || key.includes(normalizedSlug)) {
      return img;
    }
  }
  
  return humanImg;
}
