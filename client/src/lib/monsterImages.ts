import stirgesImg from '@assets/generated_images/stirge_blood-sucking_creature.png';
import twigBlightImg from '@assets/generated_images/twig_blight_plant_creature.png';
import swarmInsectsImg from '@assets/generated_images/angry_bee_swarm_insects.png';
import shamblingMoundImg from '@assets/generated_images/shambling_mound_plant_monster.png';
import giantRabbitsImg from '@assets/generated_images/giant_aggressive_rabbit.png';
import koboldImg from '@assets/generated_images/kobold_reptile_humanoid.png';
import giantWeaselImg from '@assets/generated_images/giant_weasel_predator.png';
import giantBadgerImg from '@assets/generated_images/giant_aggressive_badger.png';
import swarmRatsImg from '@assets/generated_images/swarm_of_rats_vermin.png';
import direWolfImg from '@assets/generated_images/dire_wolf_alpha_predator.png';
import wolvesImg from '@assets/generated_images/wolf_pack_hunters.png';
import needleBlightsImg from '@assets/generated_images/needle_blight_thorny_plant.png';
import vineBlightsImg from '@assets/generated_images/vine_blight_entangling_plant.png';
import awakenedTreeImg from '@assets/generated_images/awakened_tree_guardian.png';
import swarmBatsImg from '@assets/generated_images/swarm_of_cave_bats.png';
import darkmantleImg from '@assets/generated_images/darkmantle_cave_predator.png';
import piercerImg from '@assets/generated_images/piercer_stalactite_creature.png';
import giantSpiderImg from '@assets/generated_images/giant_venomous_spider.png';
import grickImg from '@assets/generated_images/grick_tentacle_monster.png';
import giantFrogsImg from '@assets/generated_images/giant_swamp_frog.png';
import giantCrabImg from '@assets/generated_images/giant_armored_crab.png';
import grayOozeImg from '@assets/generated_images/gray_ooze_slime_blob.png';
import bullywugsImg from '@assets/generated_images/bullywug_frog_warrior.png';
import giantToadImg from '@assets/generated_images/giant_toad_predator.png';
import fireSnakesImg from '@assets/generated_images/fire_snake_flame_serpent.png';
import magminImg from '@assets/generated_images/magmin_fire_elemental.png';
import steamMephitImg from '@assets/generated_images/steam_mephit_elemental.png';
import smokeMephitImg from '@assets/generated_images/smoke_mephit_dark_elemental.png';
import magmaMephitImg from '@assets/generated_images/magma_mephit_lava_elemental.png';
import giantWolfSpidersImg from '@assets/generated_images/giant_wolf_spider_hunter.png';
import ettercapImg from '@assets/generated_images/ettercap_spider_humanoid.png';
import giantConstrictorSnakeImg from '@assets/generated_images/giant_constrictor_snake.png';
import swarmQuippersImg from '@assets/generated_images/quipper_swarm_piranha_fish.png';
import giantOctopusImg from '@assets/generated_images/giant_octopus_tentacles.png';
import crocodileImg from '@assets/generated_images/crocodile_swamp_reptile.png';
import hostileCreatureImg from '@assets/generated_images/hostile_creature_shadow_beast.png';
import dustMephitImg from '@assets/generated_images/dust_mephit_sand_elemental.png';
import iceMephitImg from '@assets/generated_images/ice_mephit_frost_elemental.png';
import mudMephitImg from '@assets/generated_images/mud_mephit_clay_elemental.png';
import feyPixiesImg from '@assets/generated_images/fey_pixie_fairy_sprite.png';
import thornmotherImg from '@assets/generated_images/thornmother_elder_shambling_mound.png';
import bunnarchImg from '@assets/generated_images/bunnarch_dire_wolverine_boss.png';
import elderoakImg from '@assets/generated_images/elderoak_awakened_tree_boss.png';
import crystalwyrmImg from '@assets/generated_images/crystalwyrm_basilisk_boss.png';
import mudmotherImg from '@assets/generated_images/mudmother_giant_toad_boss.png';
import emberclawImg from '@assets/generated_images/emberclaw_hell_hound_boss.png';
import silkweaverImg from '@assets/generated_images/silkweaver_phase_spider_queen.png';
import rustkingImg from '@assets/generated_images/rustking_spectator_beholder-kin.png';
import wolfPortrait from '@assets/generated_images/wolf_enemy_portrait.png';
import zombiePortrait from '@assets/generated_images/zombie_enemy_portrait.png';
import spiderPortrait from '@assets/generated_images/spider_enemy_portrait.png';
import bugbearPortrait from '@assets/generated_images/bugbear_enemy_portrait.png';
import ogrePortrait from '@assets/generated_images/ogre_enemy_portrait.png';
import banditPortrait from '@assets/generated_images/bandit_enemy_portrait.png';
import banditCaptainPortrait from '@assets/generated_images/bandit_captain_portrait.png';
import direWolfPortrait from '@assets/generated_images/dire_wolf_enemy_portrait.png';
import trollPortrait from '@assets/generated_images/troll_enemy_portrait.png';
import owlbearPortrait from '@assets/generated_images/owlbear_enemy_portrait.png';
import ghoulPortrait from '@assets/generated_images/ghoul_enemy_portrait.png';
import wightPortrait from '@assets/generated_images/wight_enemy_portrait.png';
import wraithPortrait from '@assets/generated_images/wraith_enemy_portrait.png';

export const MONSTER_PORTRAITS: Record<string, string> = {
  'wolf': wolfPortrait,
  'zombie': zombiePortrait,
  'spider': spiderPortrait,
  'giant spider': spiderPortrait,
  'giant_spider': spiderPortrait,
  'bugbear': bugbearPortrait,
  'ogre': ogrePortrait,
  'bandit': banditPortrait,
  'bandit_captain': banditCaptainPortrait,
  'bandit captain': banditCaptainPortrait,
  'dire_wolf': direWolfPortrait,
  'dire wolf': direWolfPortrait,
  'troll': trollPortrait,
  'owlbear': owlbearPortrait,
  'ghoul': ghoulPortrait,
  'wight': wightPortrait,
  'wraith': wraithPortrait,
};

export function getMonsterPortrait(monsterName: string): string | undefined {
  const lowerName = monsterName.toLowerCase().replace(/ /g, '_');
  return MONSTER_PORTRAITS[lowerName] || MONSTER_PORTRAITS[monsterName.toLowerCase()];
}

export const MONSTER_IMAGES: Record<string, string> = {
  'stirges': stirgesImg,
  'twig blight': twigBlightImg,
  'twig blights': twigBlightImg,
  'swarm of insects': swarmInsectsImg,
  'shambling mound': shamblingMoundImg,
  'bunny swarm': giantRabbitsImg,
  'giant rabbits': giantRabbitsImg,
  'kobold scavengers': koboldImg,
  'giant weasel': giantWeaselImg,
  'giant badger': giantBadgerImg,
  'swarm of rats': swarmRatsImg,
  'dire wolf': direWolfImg,
  'wolves': wolvesImg,
  'needle blights': needleBlightsImg,
  'vine blights': vineBlightsImg,
  'awakened tree': awakenedTreeImg,
  'swarm of bats': swarmBatsImg,
  'darkmantle': darkmantleImg,
  'piercer': piercerImg,
  'giant spider': giantSpiderImg,
  'giant spiders': giantSpiderImg,
  'grick': grickImg,
  'giant frogs': giantFrogsImg,
  'giant frog': giantFrogsImg,
  'giant crab': giantCrabImg,
  'giant crabs': giantCrabImg,
  'gray ooze': grayOozeImg,
  'bullywugs': bullywugsImg,
  'giant toad': giantToadImg,
  'fire snakes': fireSnakesImg,
  'magmin': magminImg,
  'steam mephit': steamMephitImg,
  'smoke mephit': smokeMephitImg,
  'magma mephit': magmaMephitImg,
  'giant wolf spiders': giantWolfSpidersImg,
  'ettercap': ettercapImg,
  'giant constrictor snake': giantConstrictorSnakeImg,
  'swarm of quippers': swarmQuippersImg,
  'giant octopus': giantOctopusImg,
  'crocodile': crocodileImg,
  'hostile creature': hostileCreatureImg,
  'dust mephit': dustMephitImg,
  'ice mephit': iceMephitImg,
  'mud mephits': mudMephitImg,
  'fey pixies': feyPixiesImg,
  'sprite': feyPixiesImg,
  'dryad': awakenedTreeImg,
  'azer': magminImg,
  'thornmother': thornmotherImg,
  'thornmother (elder shambling mound)': thornmotherImg,
  'bunnarch': bunnarchImg,
  'bunnarch (dire wolverine)': bunnarchImg,
  'elderoak': elderoakImg,
  'elderoak (awakened tree)': elderoakImg,
  'crystalwyrm': crystalwyrmImg,
  'crystalwyrm (basilisk)': crystalwyrmImg,
  'the mudmother': mudmotherImg,
  'the mudmother (giant toad)': mudmotherImg,
  'emberclaw': emberclawImg,
  'emberclaw (hell hound)': emberclawImg,
  'silkweaver matron': silkweaverImg,
  'silkweaver matron (phase spider)': silkweaverImg,
  'rustking': rustkingImg,
  'rustking (spectator)': rustkingImg,
};

export function getMonsterImage(monsterName: string): string | undefined {
  const lowerName = monsterName.toLowerCase();
  return MONSTER_IMAGES[lowerName] || MONSTER_IMAGES['hostile creature'];
}
