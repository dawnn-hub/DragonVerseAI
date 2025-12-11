/**
 * Unified Rules Engine - Single Source of Truth for D&D 5E Combat
 * 
 * This module exports everything needed for combat from one place.
 * Use this instead of importing from scattered files.
 */

// Combat State Machine - Core combat logic
export {
  // Types
  type Position,
  type Attack,
  type ActiveCondition,
  type DeathSaveState,
  type ConcentrationState,
  type SpellSlots,
  type Combatant,
  type CombatLogEntry,
  type CombatLogType,
  type CombatState,
  type CombatPhase,
  type DamagePacket,
  type ConditionId,
  type CoverType,
  
  // Core functions
  initCombat,
  rollAllInitiative,
  startCombat,
  advanceTurn,
  endCombat,
  
  // Combat actions
  moveCombatant,
  attackTarget,
  applyDamage,
  applyHealing,
  addCondition,
  removeCondition,
  
  // State queries
  checkVictoryCondition,
  getCurrentCombatant,
  isPlayerTurn,
  isPartyTurn,
  getValidTargets,
  getValidMovePositions,
  getRemainingMovement,
  canAct,
  canUseBonusAction,
  canUseReaction,
  hasCondition,
  getCombatantsByType,
  
  // Factory functions
  createPlayerCombatant,
  createCompanionCombatant,
  createCombatantFromMonster,
  
  // Serialization
  serializeCombatState,
  deserializeCombatState,
  
  // Utilities
  rollDice,
  rollD20,
  rollWithAdvantage,
  rollWithDisadvantage,
  parseDamage,
  parseDamageCritical,
  hexDistance,
  hexToFeet,
  feetToHex,
  getHexNeighbors,
  getHexesInRange,
} from './CombatStateMachine';

// Combat AI - Decision making for enemies and companions
export {
  // Types
  type ClassAbility,
  type AbilityResult,
  type AIDecision,
  type CompanionDecision,
  type ThreatAssessment,
  
  // Class abilities registry
  CLASS_ABILITIES,
  
  // Enemy AI
  assessThreat,
  selectBestTarget,
  calculateBestMove,
  decideTurn,
  
  // Companion AI
  decideCompanionTurn,
  
  // Utilities
  getCombatantClass,
  getCombatantLevel,
  getCombatantRole,
  hasSpellSlotAvailable,
  findLowestAvailableSlot,
  findAlliesNeedingHealing,
  findUnconsciousAllies,
  findEnemies,
  findNearestEnemy,
  findPlayer,
  findSafePosition,
  checkFlanking,
  checkFlankingForPlayer,
} from './CombatAI';
