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

export const raceImages: Record<string, string> = {
  'dragonborn': dragonbornImg,
  'dwarf': dwarfImg,
  'hill-dwarf': dwarfImg,
  'mountain-dwarf': dwarfImg,
  'elf': elfImg,
  'high-elf': elfImg,
  'wood-elf': elfImg,
  'dark-elf': drowImg,
  'drow': drowImg,
  'gnome': gnomeImg,
  'forest-gnome': gnomeImg,
  'rock-gnome': gnomeImg,
  'deep-gnome': gnomeImg,
  'svirfneblin': gnomeImg,
  'half-elf': halfElfImg,
  'half-orc': halfOrcImg,
  'halfling': halflingImg,
  'lightfoot-halfling': halflingImg,
  'stout-halfling': halflingImg,
  'human': humanImg,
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
  'orc': halfOrcImg,
  'centaur': alseidImg,
  'satyr': alseidImg,
  'warforged': humanImg,
  'changeling': humanImg,
  'shifter': catfolkImg,
  'tabaxi': catfolkImg,
  'leonin': catfolkImg,
  'bugbear': goblinImg,
  'hobgoblin': goblinImg,
  'yuan-ti': lizardfolkImg,
  'kenku': goblinImg,
  'tortle': lizardfolkImg,
  'triton': elfImg,
  'genasi': tieflingImg,
  'goliath': halfOrcImg,
  'firbolg': elfImg,
  'aarakocra': aasimarImg,
  'gith': elfImg,
  'githyanki': elfImg,
  'githzerai': elfImg,
  'mushroomfolk': mushroomfolkImg,
  'myconid': mushroomfolkImg,
  'satarre': satarreImg,
  'shade': shadeImg,
  'shadar-kai': shadeImg,
  'shadow': shadeImg,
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
