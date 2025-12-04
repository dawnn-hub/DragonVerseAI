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
  'half-elf': halfElfImg,
  'half-orc': halfOrcImg,
  'halfling': halflingImg,
  'lightfoot-halfling': halflingImg,
  'stout-halfling': halflingImg,
  'human': humanImg,
  'tiefling': tieflingImg,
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
  
  return null;
}
