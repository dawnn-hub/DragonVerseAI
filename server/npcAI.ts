import type { SoloPartyMember, MonsterInstance, NPCRole, NPCEquipmentItem } from "@shared/schema";
import { hexDistance, getHexNeighbors, type HexPosition } from "@shared/combat";
import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

export interface NPCCombatState {
  id: string;
  name: string;
  npcClass: string;
  role: NPCRole;
  currentHp: number;
  maxHp: number;
  tempHp: number;
  ac: number;
  speed: number;
  position: HexPosition;
  str: number;
  dex: number;
  con: number;
  int: number;
  wis: number;
  cha: number;
  conditions: string[];
  equipment: NPCEquipmentItem[];
  preparedSpells: string[];
  knownCantrips: string[];
  spellSlots: Record<string, { used: number; max: number }>;
  classResources: Record<string, any>;
}

export interface NPCDecision {
  actionType: 'attack' | 'spell' | 'heal' | 'move' | 'ability' | 'disengage' | 'dodge' | 'help';
  targetId?: string;
  targetPosition?: HexPosition;
  spellName?: string;
  abilityName?: string;
  moveToPosition?: HexPosition;
  reasoning?: string;
}

export interface CombatContext {
  npc: NPCCombatState;
  playerPosition: HexPosition;
  playerHp: number;
  playerMaxHp: number;
  playerAc: number;
  allies: Array<{ id: string; name: string; position: HexPosition; hp: number; maxHp: number }>;
  enemies: MonsterInstance[];
  mapLayout: Array<{ q: number; r: number; terrain: string; isPassable: boolean }>;
}

function getAbilityMod(score: number): number {
  return Math.floor((score - 10) / 2);
}

function getLowestHpAlly(context: CombatContext): { id: string; name: string; hpPercent: number } | null {
  const allAllies = [
    { id: 'player', name: 'Player', hpPercent: context.playerHp / context.playerMaxHp },
    ...context.allies.map(a => ({
      id: a.id,
      name: a.name,
      hpPercent: a.hp / a.maxHp
    }))
  ];
  
  const injured = allAllies.filter(a => a.hpPercent < 1);
  if (injured.length === 0) return null;
  
  return injured.reduce((lowest, curr) => 
    curr.hpPercent < lowest.hpPercent ? curr : lowest
  );
}

function getNearestEnemy(npcPosition: HexPosition, enemies: MonsterInstance[]): MonsterInstance | null {
  if (enemies.length === 0) return null;
  
  const aliveEnemies = enemies.filter(e => e.currentHp > 0);
  if (aliveEnemies.length === 0) return null;
  
  return aliveEnemies.reduce((nearest, curr) => {
    const nearestDist = hexDistance(npcPosition, nearest.position);
    const currDist = hexDistance(npcPosition, curr.position);
    return currDist < nearestDist ? curr : nearest;
  });
}

function getWeakestEnemy(enemies: MonsterInstance[]): MonsterInstance | null {
  const aliveEnemies = enemies.filter(e => e.currentHp > 0);
  if (aliveEnemies.length === 0) return null;
  
  return aliveEnemies.reduce((weakest, curr) => 
    curr.currentHp < weakest.currentHp ? curr : weakest
  );
}

function hasAvailableSpellSlot(npc: NPCCombatState, minLevel: number = 1): boolean {
  for (const [level, slots] of Object.entries(npc.spellSlots)) {
    if (parseInt(level) >= minLevel && slots.max - slots.used > 0) {
      return true;
    }
  }
  return false;
}

function canCastHealingSpell(npc: NPCCombatState): boolean {
  const healingSpells = ['Cure Wounds', 'Healing Word', 'Mass Healing Word', 'Heal', 'Prayer of Healing'];
  return npc.preparedSpells.some(s => healingSpells.includes(s)) && hasAvailableSpellSlot(npc);
}

function getEquippedWeapon(npc: NPCCombatState): NPCEquipmentItem | null {
  return npc.equipment.find(e => e.type === 'weapon' && e.equipped) || null;
}

function isRangedWeapon(weapon: NPCEquipmentItem): boolean {
  if (!weapon.range) return false;
  return weapon.range.includes('/') || parseInt(weapon.range) > 5;
}

function buildOccupiedHexes(context: CombatContext): Set<string> {
  const occupied = new Set<string>();
  
  occupied.add(`${context.playerPosition.q},${context.playerPosition.r}`);
  occupied.add(`${context.npc.position.q},${context.npc.position.r}`);
  
  for (const ally of context.allies) {
    occupied.add(`${ally.position.q},${ally.position.r}`);
  }
  
  for (const enemy of context.enemies) {
    if (enemy.currentHp > 0) {
      occupied.add(`${enemy.position.q},${enemy.position.r}`);
    }
  }
  
  return occupied;
}

function findAdjacentHexNearEnemy(
  npcPosition: HexPosition,
  enemyPosition: HexPosition,
  mapLayout: Array<{ q: number; r: number; terrain: string; isPassable: boolean }>,
  occupiedHexes: Set<string>
): HexPosition {
  const neighbors = getHexNeighbors(enemyPosition);
  
  const mapWidth = mapLayout.reduce((max, t) => Math.max(max, t.q), 0) + 1;
  const mapHeight = mapLayout.reduce((max, t) => Math.max(max, t.r), 0) + 1;
  
  const validHexes = neighbors.filter(hex => {
    const key = `${hex.q},${hex.r}`;
    const mapTile = mapLayout.find(t => t.q === hex.q && t.r === hex.r);
    const isPassable = mapTile?.isPassable !== false;
    const isInBounds = hex.q >= 1 && hex.r >= 1 && hex.q < mapWidth - 1 && hex.r < mapHeight - 1;
    return isPassable && isInBounds && !occupiedHexes.has(key);
  });
  
  if (validHexes.length === 0) {
    return npcPosition;
  }
  
  return validHexes.reduce((best, curr) => {
    const bestDist = hexDistance(npcPosition, best);
    const currDist = hexDistance(npcPosition, curr);
    return currDist < bestDist ? curr : best;
  });
}

export function makeHealerDecision(context: CombatContext): NPCDecision {
  const { npc, playerHp, playerMaxHp, enemies } = context;
  const lowestAlly = getLowestHpAlly(context);
  
  // UNCONSCIOUS PLAYER (0 HP) - ABSOLUTE TOP PRIORITY - Must heal immediately!
  if (playerHp <= 0 && canCastHealingSpell(npc)) {
    const healingSpell = npc.preparedSpells.find(s => 
      ['Healing Word', 'Cure Wounds'].includes(s)
    ) || 'Healing Word';
    
    return {
      actionType: 'heal',
      spellName: healingSpell,
      targetId: 'player',
      reasoning: `${npc.name} rushes to cast ${healingSpell} on the unconscious player to revive them!`
    };
  }
  
  // CRITICAL HEALING: Anyone below 35% HP takes absolute priority
  if (lowestAlly && lowestAlly.hpPercent < 0.35 && canCastHealingSpell(npc)) {
    const healingSpell = npc.preparedSpells.find(s => 
      ['Healing Word', 'Cure Wounds', 'Mass Healing Word'].includes(s)
    );
    
    if (healingSpell) {
      return {
        actionType: 'heal',
        spellName: healingSpell,
        targetId: lowestAlly.id,
        reasoning: `${npc.name} rushes to cast ${healingSpell} on critically injured ${lowestAlly.name} (${Math.round(lowestAlly.hpPercent * 100)}% HP)!`
      };
    }
  }
  
  // Player critical check (below 30%)
  if (playerHp / playerMaxHp < 0.3 && canCastHealingSpell(npc)) {
    return {
      actionType: 'heal',
      spellName: npc.preparedSpells.find(s => ['Healing Word', 'Cure Wounds'].includes(s)) || 'Healing Word',
      targetId: 'player',
      reasoning: `${npc.name} heals the critically injured player`
    };
  }
  
  // MODERATE HEALING: Anyone below 50% HP still gets healed if enemies aren't threatening
  if (lowestAlly && lowestAlly.hpPercent < 0.5 && canCastHealingSpell(npc)) {
    const healingSpell = npc.preparedSpells.find(s => 
      ['Healing Word', 'Cure Wounds', 'Mass Healing Word'].includes(s)
    );
    
    if (healingSpell) {
      return {
        actionType: 'heal',
        spellName: healingSpell,
        targetId: lowestAlly.id,
        reasoning: `${npc.name} casts ${healingSpell} on ${lowestAlly.name} (${Math.round(lowestAlly.hpPercent * 100)}% HP)`
      };
    }
  }
  
  const nearestEnemy = getNearestEnemy(npc.position, enemies);
  if (nearestEnemy && hexDistance(npc.position, nearestEnemy.position) <= 1) {
    const weapon = getEquippedWeapon(npc);
    return {
      actionType: 'attack',
      targetId: nearestEnemy.id,
      reasoning: `${npc.name} attacks ${nearestEnemy.name} with ${weapon?.name || 'melee attack'}`
    };
  }
  
  const damageSpell = npc.preparedSpells.find(s => 
    ['Sacred Flame', 'Toll the Dead', 'Guiding Bolt', 'Spirit Guardians'].includes(s)
  ) || npc.knownCantrips.find(s => ['Sacred Flame', 'Toll the Dead'].includes(s));
  
  if (damageSpell && nearestEnemy) {
    return {
      actionType: 'spell',
      spellName: damageSpell,
      targetId: nearestEnemy.id,
      reasoning: `${npc.name} casts ${damageSpell} at ${nearestEnemy.name}`
    };
  }
  
  return {
    actionType: 'dodge',
    reasoning: `${npc.name} takes the Dodge action to protect themselves`
  };
}

export function makeTankDecision(context: CombatContext): NPCDecision {
  const { npc, enemies, playerPosition, mapLayout } = context;
  
  const nearestEnemyToPlayer = enemies
    .filter(e => e.currentHp > 0)
    .reduce((nearest, curr) => {
      if (!nearest) return curr;
      const nearestDist = hexDistance(playerPosition, nearest.position);
      const currDist = hexDistance(playerPosition, curr.position);
      return currDist < nearestDist ? curr : nearest;
    }, null as MonsterInstance | null);
  
  if (nearestEnemyToPlayer && hexDistance(npc.position, nearestEnemyToPlayer.position) <= 1) {
    const weapon = getEquippedWeapon(npc);
    return {
      actionType: 'attack',
      targetId: nearestEnemyToPlayer.id,
      reasoning: `${npc.name} attacks ${nearestEnemyToPlayer.name} to protect the party`
    };
  }
  
  const nearestEnemy = getNearestEnemy(npc.position, enemies);
  if (nearestEnemy) {
    const distance = hexDistance(npc.position, nearestEnemy.position);
    
    if (distance <= 1) {
      return {
        actionType: 'attack',
        targetId: nearestEnemy.id,
        reasoning: `${npc.name} attacks ${nearestEnemy.name}`
      };
    }
    
    const occupiedHexes = buildOccupiedHexes(context);
    const adjacentHex = findAdjacentHexNearEnemy(npc.position, nearestEnemy.position, mapLayout, occupiedHexes);
    
    return {
      actionType: 'move',
      moveToPosition: adjacentHex,
      targetId: nearestEnemy.id,
      reasoning: `${npc.name} moves to engage ${nearestEnemy.name}`
    };
  }
  
  return {
    actionType: 'dodge',
    reasoning: `${npc.name} takes a defensive stance`
  };
}

export function makeStrikerDecision(context: CombatContext): NPCDecision {
  const { npc, enemies, mapLayout } = context;
  
  const weakestEnemy = getWeakestEnemy(enemies);
  const weapon = getEquippedWeapon(npc);
  
  if (weapon && isRangedWeapon(weapon) && weakestEnemy) {
    const distance = hexDistance(npc.position, weakestEnemy.position);
    const range = parseInt(weapon.range?.split('/')[0] || '60');
    
    if (distance <= range / 5) {
      return {
        actionType: 'attack',
        targetId: weakestEnemy.id,
        reasoning: `${npc.name} attacks ${weakestEnemy.name} with ${weapon.name}`
      };
    }
  }
  
  const nearestEnemy = getNearestEnemy(npc.position, enemies);
  if (nearestEnemy && hexDistance(npc.position, nearestEnemy.position) <= 1) {
    return {
      actionType: 'attack',
      targetId: nearestEnemy.id,
      reasoning: `${npc.name} attacks ${nearestEnemy.name} in melee`
    };
  }
  
  if (nearestEnemy) {
    const occupiedHexes = buildOccupiedHexes(context);
    const adjacentHex = findAdjacentHexNearEnemy(npc.position, nearestEnemy.position, mapLayout, occupiedHexes);
    
    return {
      actionType: 'move',
      moveToPosition: adjacentHex,
      targetId: nearestEnemy.id,
      reasoning: `${npc.name} moves to attack ${nearestEnemy.name}`
    };
  }
  
  return {
    actionType: 'dodge',
    reasoning: `${npc.name} looks for targets`
  };
}

export function makeControllerDecision(context: CombatContext): NPCDecision {
  const { npc, enemies } = context;
  
  const aoeSpells = npc.preparedSpells.filter(s => 
    ['Fireball', 'Sleep', 'Hypnotic Pattern', 'Web', 'Entangle', 'Spirit Guardians'].includes(s)
  );
  
  const clusteredEnemies = enemies.filter(e => e.currentHp > 0).length >= 2;
  
  if (clusteredEnemies && aoeSpells.length > 0 && hasAvailableSpellSlot(npc, 2)) {
    const spell = aoeSpells[0];
    const centerEnemy = enemies.find(e => e.currentHp > 0);
    if (centerEnemy) {
      return {
        actionType: 'spell',
        spellName: spell,
        targetPosition: centerEnemy.position,
        reasoning: `${npc.name} casts ${spell} targeting multiple enemies`
      };
    }
  }
  
  const singleTargetSpells = npc.preparedSpells.filter(s =>
    ['Magic Missile', 'Scorching Ray', 'Chromatic Orb', 'Hold Person'].includes(s)
  );
  
  const weakestEnemy = getWeakestEnemy(enemies);
  if (weakestEnemy && singleTargetSpells.length > 0 && hasAvailableSpellSlot(npc)) {
    return {
      actionType: 'spell',
      spellName: singleTargetSpells[0],
      targetId: weakestEnemy.id,
      reasoning: `${npc.name} casts ${singleTargetSpells[0]} at ${weakestEnemy.name}`
    };
  }
  
  const damageCantrip = npc.knownCantrips.find(s => 
    ['Fire Bolt', 'Ray of Frost', 'Eldritch Blast', 'Toll the Dead'].includes(s)
  );
  
  if (damageCantrip && weakestEnemy) {
    return {
      actionType: 'spell',
      spellName: damageCantrip,
      targetId: weakestEnemy.id,
      reasoning: `${npc.name} casts ${damageCantrip} at ${weakestEnemy.name}`
    };
  }
  
  return {
    actionType: 'dodge',
    reasoning: `${npc.name} prepares for the next opportunity`
  };
}

export function makeSupportDecision(context: CombatContext): NPCDecision {
  const { npc, playerHp, playerMaxHp, enemies, allies } = context;
  
  const lowestAlly = getLowestHpAlly(context);
  if (lowestAlly && lowestAlly.hpPercent < 0.5 && canCastHealingSpell(npc)) {
    return {
      actionType: 'heal',
      spellName: 'Healing Word',
      targetId: lowestAlly.id,
      reasoning: `${npc.name} heals ${lowestAlly.name}`
    };
  }
  
  const buffSpells = npc.preparedSpells.filter(s =>
    ['Bless', 'Shield of Faith', 'Haste', 'Heroism', 'Aid'].includes(s)
  );
  
  if (buffSpells.length > 0 && hasAvailableSpellSlot(npc)) {
    return {
      actionType: 'spell',
      spellName: buffSpells[0],
      targetId: 'player',
      reasoning: `${npc.name} casts ${buffSpells[0]} to strengthen the party`
    };
  }
  
  const debuffSpells = npc.preparedSpells.filter(s =>
    ['Faerie Fire', 'Vicious Mockery', 'Dissonant Whispers', 'Hold Person'].includes(s)
  );
  
  const strongestEnemy = enemies
    .filter(e => e.currentHp > 0)
    .reduce((strongest, curr) => 
      curr.currentHp > (strongest?.currentHp || 0) ? curr : strongest
    , null as MonsterInstance | null);
  
  if (debuffSpells.length > 0 && strongestEnemy && hasAvailableSpellSlot(npc)) {
    return {
      actionType: 'spell',
      spellName: debuffSpells[0],
      targetId: strongestEnemy.id,
      reasoning: `${npc.name} uses ${debuffSpells[0]} against ${strongestEnemy.name}`
    };
  }
  
  const damageCantrip = npc.knownCantrips.find(s => 
    ['Vicious Mockery', 'Sacred Flame'].includes(s)
  );
  
  const nearestEnemy = getNearestEnemy(npc.position, enemies);
  if (damageCantrip && nearestEnemy) {
    return {
      actionType: 'spell',
      spellName: damageCantrip,
      targetId: nearestEnemy.id,
      reasoning: `${npc.name} casts ${damageCantrip} at ${nearestEnemy.name}`
    };
  }
  
  return {
    actionType: 'help',
    targetId: 'player',
    reasoning: `${npc.name} assists the party with the Help action`
  };
}

export async function decideNPCAction(context: CombatContext): Promise<NPCDecision> {
  const { npc } = context;
  
  switch (npc.role) {
    case 'healer':
      return makeHealerDecision(context);
    case 'tank':
      return makeTankDecision(context);
    case 'striker':
      return makeStrikerDecision(context);
    case 'controller':
      return makeControllerDecision(context);
    case 'support':
      return makeSupportDecision(context);
    default:
      return makeStrikerDecision(context);
  }
}

export async function decideNPCActionWithAI(context: CombatContext): Promise<NPCDecision> {
  const { npc, playerHp, playerMaxHp, enemies, allies } = context;
  
  try {
    const enemyInfo = enemies
      .filter(e => e.currentHp > 0)
      .map(e => `${e.name}: ${e.currentHp}/${e.maxHp} HP at position (${e.position.q}, ${e.position.r})`)
      .join('\n');
    
    const allyInfo = allies
      .map(a => `${a.name}: ${a.hp}/${a.maxHp} HP at position (${a.position.q}, ${a.position.r})`)
      .join('\n') || 'None';
    
    const spellInfo = npc.preparedSpells.length > 0 
      ? `Prepared Spells: ${npc.preparedSpells.join(', ')}\nCantrips: ${npc.knownCantrips.join(', ')}`
      : 'No spells available';
    
    const slotInfo = Object.entries(npc.spellSlots)
      .map(([level, slots]) => `Level ${level}: ${slots.max - slots.used}/${slots.max}`)
      .join(', ') || 'No spell slots';
    
    const prompt = `You are ${npc.name}, a level ${npc.role} ${npc.npcClass} in D&D 5e combat. Decide your action.

YOUR STATUS:
- HP: ${npc.currentHp}/${npc.maxHp}
- AC: ${npc.ac}
- Position: (${npc.position.q}, ${npc.position.r})
- Role: ${npc.role} (${getRoleDescription(npc.role)})
- ${spellInfo}
- Spell Slots: ${slotInfo}

PLAYER:
- HP: ${playerHp}/${playerMaxHp} (${Math.round(playerHp / playerMaxHp * 100)}%)
- Position: (${context.playerPosition.q}, ${context.playerPosition.r})

ALLIES:
${allyInfo}

ENEMIES:
${enemyInfo}

Based on your role as a ${npc.role}, what is the best tactical action? Consider:
- Healers should prioritize keeping allies alive
- Tanks should engage enemies and protect squishy allies
- Strikers should deal maximum damage to weakened foes
- Controllers should use area spells when enemies cluster
- Support should buff allies or debuff enemies

Respond with JSON: {"actionType": "attack|spell|heal|move|dodge", "targetId": "enemy_id or player", "spellName": "spell name if casting", "reasoning": "brief explanation"}`;

    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" },
      max_tokens: 200
    });

    const response = JSON.parse(completion.choices[0].message.content || '{}');
    return {
      actionType: response.actionType || 'attack',
      targetId: response.targetId,
      spellName: response.spellName,
      reasoning: response.reasoning || `${npc.name} takes action`
    };
  } catch (error) {
    console.error('AI NPC decision failed, using fallback:', error);
    return decideNPCAction(context);
  }
}

function getRoleDescription(role: NPCRole): string {
  switch (role) {
    case 'healer': return 'Prioritize healing wounded allies';
    case 'tank': return 'Engage enemies in melee, protect squishies';
    case 'striker': return 'Deal maximum damage to priority targets';
    case 'controller': return 'Use area effects and crowd control';
    case 'support': return 'Buff allies and debuff enemies';
    default: return 'Act tactically';
  }
}
