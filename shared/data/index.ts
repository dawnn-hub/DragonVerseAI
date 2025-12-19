// Unified Data Registries - Single Source of Truth for Game Content
// This module consolidates all game data registries in one location

// Equipment Registry - All weapons, armor, shields, and items
export {
  EQUIPMENT_REGISTRY,
  getEquipmentById,
  getEquipmentByName,
  getWeapons,
  getArmor,
  getShields,
  getMagicItems,
  getEquipmentByRarity,
  getEquipmentByCategory,
  getSimpleWeapons,
  getMartialWeapons,
  getMeleeWeapons,
  getRangedWeapons,
  parseDamageDice,
  calculateAverageDamage,
  type EquipmentRegistryEntry,
} from './equipmentRegistry';

// Re-export equipment types from the source
export type {
  EquipmentItem,
  ItemCategory,
  ItemRarity,
  ArmorType,
  WeaponProperty,
  EquipmentSlotId,
  DamageType,
} from './equipmentRegistry';

// Spell Registry - All spell effects, damage, healing, conditions
export {
  SPELL_REGISTRY,
  getSpellById,
  getSpellByName,
  getSpellsByLevel,
  getCantrips,
  getSpellsBySchool,
  getSpellsByType,
  getDamageSpells,
  getHealingSpells,
  getBuffSpells,
  getDebuffSpells,
  getControlSpells,
  getConcentrationSpells,
  getSpellsRequiringSave,
  getSpellsWithAttackRoll,
  getCantripDamageDice,
  calculateSpellDamage,
  calculateSpellHealing,
  rollSpellDamage,
  formatSpellDamage,
  type SpellRegistryEntry,
  type SpellEffectType,
  type SpellDamageType,
  type SaveType,
  type SpellSchool,
  type AreaOfEffectType,
  type SpellDamage,
  type SpellHealing,
  type AreaOfEffect,
} from './spellRegistry';

// Monster Registry - All creature stat blocks
export {
  MONSTER_REGISTRY,
  getMonsterById,
  getAllMonsters,
  getMonstersByCR,
  getMonstersByCRRange,
  getMonstersByType,
  getMonstersBySize,
  calculateEncounterXP,
  getRandomMonsterByCR,
  getRandomMonsterByCRRange,
  monsterExists,
  getMonsterCount,
  getCreatureTypes,
  getAvailableCRs,
} from './monsterRegistry';

// Re-export monster types
export type {
  MonsterRegistryEntry,
  MonsterAttack,
  SpecialAbility,
  LegendaryAction,
  MonsterLore,
  AbilityScores,
  Speed,
  Senses,
  CreatureSize,
  CreatureType,
  Alignment,
  Condition,
  Skill,
} from './monsterRegistry';

// Class Ability Registry - All class features and combat actions
export {
  CLASS_ABILITY_REGISTRY,
  getAbilityById,
  getAbilitiesByClass,
  getAbilitiesForCharacter,
  getCombatActions,
  getAbilitiesByActionType,
  getAbilitiesByCategory,
  getBonusActions,
  getReactions,
  getSneakAttackDice,
  getRageDamageBonus,
  getRageUses,
  getBardicInspirationDie,
  getLayOnHandsPool,
  getDivineSmiteDamage,
  getKiPoints,
  getSorceryPoints,
  getMartialArtsDie,
  type ClassAbilityEntry,
  type ActionType,
  type RestType,
  type AbilityCategory,
} from './classAbilityRegistry';
