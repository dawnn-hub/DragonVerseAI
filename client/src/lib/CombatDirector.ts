import type { PlannedEncounter, PlannedBossEncounter, PlannedEnemy } from '@shared/encounterPlanner';
import type { MapZone, HexCell } from '@shared/mapEngine';
import type { LairAction, BossSpec } from '@shared/questSchema';
import { hexKey, hexDistance, getHexNeighbors } from '@shared/mapEngine';
import { 
  rollInitiative, 
  sortInitiativeOrder, 
  type InitiativeRoll,
  type TurnState,
  type CombatActionId,
  calculateAttackAdvantageState,
  resolveAttackRoll,
  checkOpportunityAttack,
  type AttackContext
} from '@shared/combat';
import { BossPhaseController, type BossPhaseEvent } from './BossPhaseController';

export interface LairActionState {
  action: LairAction;
  cooldownRemaining: number;
  usedThisRound: boolean;
  normalizedTriggerValues: number[];
}

export interface CombatantToken {
  id: string;
  name: string;
  type: 'player' | 'ally' | 'enemy' | 'boss';
  position: { q: number; r: number };
  hp: number;
  maxHp: number;
  ac: number;
  speed: number;
  initiative: number;
  conditions: string[];
  isConcentrating: boolean;
  concentrationSpell?: string;
  hasReaction: boolean;
  turnState: CombatTurnState;
  stats: {
    str: number;
    dex: number;
    con: number;
    int: number;
    wis: number;
    cha: number;
  };
  attacks: CombatantAttack[];
  spells?: CombatantSpell[];
  legendaryActionsRemaining?: number;
  legendaryActionsMax?: number;
  lairActions?: LairActionState[];
}

export interface CombatTurnState {
  movementRemaining: number;
  actionUsed: boolean;
  bonusActionUsed: boolean;
  reactionUsed: boolean;
  hasDisengaged: boolean;
  hasDodged: boolean;
}

export interface CombatantAttack {
  name: string;
  attackBonus: number;
  reach: number;
  damage: string;
  damageType: string;
  isRanged: boolean;
  range?: number;
  longRange?: number;
}

export interface CombatantSpell {
  name: string;
  level: number;
  school: string;
  range: number;
  aoeType?: 'cone' | 'sphere' | 'cube' | 'line' | 'cylinder';
  aoeSize?: number;
  saveDC?: number;
  saveType?: string;
  damage?: string;
  damageType?: string;
  isConcentration: boolean;
}

export interface MovementPath {
  hexes: { q: number; r: number }[];
  cost: number;
  triggersOpportunityAttack: boolean;
  opportunityAttackFrom?: string;
}

export interface AoETemplate {
  type: 'cone' | 'sphere' | 'cube' | 'line' | 'cylinder';
  origin: { q: number; r: number };
  direction?: number;
  size: number;
  affectedHexes: { q: number; r: number }[];
  color: string;
}

export interface FlankingAura {
  targetId: string;
  flankerIds: [string, string];
  targetPosition: { q: number; r: number };
}

export type CombatPhase = 'pre_combat' | 'initiative' | 'combat' | 'victory' | 'defeat' | 'fled';

export interface CombatEvent {
  type: 'combat_start' | 'round_start' | 'turn_start' | 'action' | 'bonus_action' | 
        'reaction' | 'movement' | 'attack' | 'spell_cast' | 'damage' | 'heal' |
        'condition_applied' | 'condition_removed' | 'death' | 'turn_end' | 
        'round_end' | 'legendary_action' | 'lair_action' | 'combat_end';
  data: Record<string, unknown>;
  timestamp: number;
}

export type CombatEventListener = (event: CombatEvent) => void;

export interface CombatDirectorState {
  phase: CombatPhase;
  round: number;
  combatants: CombatantToken[];
  initiativeOrder: InitiativeRoll[];
  currentTurnIndex: number;
  selectedAction?: CombatActionId;
  selectedTarget?: string;
  aoeTemplate?: AoETemplate;
  movementHighlight: { q: number; r: number; cost: number; reachable: boolean }[];
  flankingAuras: FlankingAura[];
  threatZones: Map<string, { q: number; r: number }[]>;
}

export class CombatDirector {
  private state: CombatDirectorState;
  private zone: MapZone;
  private encounter: PlannedEncounter | PlannedBossEncounter;
  private eventListeners: CombatEventListener[] = [];
  private eventLog: CombatEvent[] = [];
  private bossPhaseController: BossPhaseController | null = null;
  private bossTurnCounts: Map<string, number> = new Map();
  
  constructor(
    zone: MapZone,
    encounter: PlannedEncounter | PlannedBossEncounter,
    playerTokens: CombatantToken[]
  ) {
    this.zone = zone;
    this.encounter = encounter;
    
    const enemyTokens = this.createEnemyTokens(encounter);
    
    this.state = {
      phase: 'pre_combat',
      round: 0,
      combatants: [...playerTokens, ...enemyTokens],
      initiativeOrder: [],
      currentTurnIndex: 0,
      movementHighlight: [],
      flankingAuras: [],
      threatZones: new Map()
    };
    
    this.calculateThreatZones();
    this.initializeBossPhaseController();
  }
  
  private initializeBossPhaseController(): void {
    const isBossEncounter = 'bossSpec' in this.encounter;
    if (!isBossEncounter) return;
    
    const bossEnc = this.encounter as PlannedBossEncounter;
    const boss = bossEnc.bossSpec;
    const bossToken = this.state.combatants.find(c => c.type === 'boss');
    if (!bossToken) return;
    
    this.bossPhaseController = new BossPhaseController(boss, this.zone);
    
    this.bossPhaseController.addEventListener((event: BossPhaseEvent) => {
      this.handleBossPhaseEvent(event);
    });
    
    this.bossTurnCounts.set(bossToken.id, 0);
  }
  
  private handleBossPhaseEvent(event: BossPhaseEvent): void {
    const bossToken = this.state.combatants.find(c => c.type === 'boss');
    if (!bossToken) return;
    
    switch (event.type) {
      case 'phase_transition':
        this.emitEvent({
          type: 'lair_action',
          data: {
            source: 'phase_change',
            bossId: bossToken.id,
            phaseIndex: event.data.phaseIndex,
            phaseName: event.data.newPhase
          },
          timestamp: Date.now()
        });
        this.checkAndTriggerLairActionsForBoss(bossToken.id, 'phase_change', event.data.phaseIndex as number);
        break;
        
      case 'hp_threshold':
        this.emitEvent({
          type: 'lair_action',
          data: {
            source: 'hp_threshold',
            bossId: bossToken.id,
            threshold: event.data.threshold,
            hpPercent: event.data.hpPercent
          },
          timestamp: Date.now()
        });
        this.checkAndTriggerLairActionsForBoss(bossToken.id, 'hp_threshold', event.data.threshold as number);
        break;
        
      case 'legendary_action':
        this.emitEvent({
          type: 'legendary_action',
          data: {
            bossId: bossToken.id,
            actionName: event.data.actionName,
            cost: event.data.cost
          },
          timestamp: Date.now()
        });
        break;
        
      case 'lair_action':
        break;
    }
  }
  
  private createEnemyTokens(encounter: PlannedEncounter | PlannedBossEncounter): CombatantToken[] {
    const tokens: CombatantToken[] = [];
    const isBossEncounter = 'bossSpec' in encounter;
    
    if (isBossEncounter) {
      const bossEnc = encounter as PlannedBossEncounter;
      tokens.push(this.createBossToken(bossEnc));
    } else {
      const regularEnc = encounter as PlannedEncounter;
      for (let i = 0; i < regularEnc.enemies.length; i++) {
        const enemy = regularEnc.enemies[i];
        tokens.push(this.createEnemyToken(enemy, false));
      }
    }
    
    return tokens;
  }
  
  private createBossToken(encounter: PlannedBossEncounter): CombatantToken {
    const boss = encounter.bossSpec;
    const cr = boss.cr;
    
    const lairActionStates: LairActionState[] = boss.lairActions.map(action => {
      let normalizedTriggerValues: number[] = [];
      if (action.triggerValue !== undefined) {
        normalizedTriggerValues = Array.isArray(action.triggerValue) 
          ? [...action.triggerValue]
          : [action.triggerValue];
      }
      return {
        action,
        cooldownRemaining: 0,
        usedThisRound: false,
        normalizedTriggerValues
      };
    });
    
    return {
      id: `boss_${boss.monsterId}`,
      name: boss.name,
      type: 'boss',
      position: encounter.bossSpawnHex,
      hp: this.estimateHP(cr, true),
      maxHp: this.estimateHP(cr, true),
      ac: this.estimateAC(cr, true),
      speed: 30,
      initiative: 0,
      conditions: [],
      isConcentrating: false,
      hasReaction: true,
      turnState: this.createFreshTurnState(),
      stats: this.estimateStats(cr, true),
      attacks: this.estimateAttacks(cr, true),
      legendaryActionsRemaining: boss.legendaryActions.length > 0 ? 3 : undefined,
      legendaryActionsMax: boss.legendaryActions.length > 0 ? 3 : undefined,
      lairActions: lairActionStates.length > 0 ? lairActionStates : undefined
    };
  }
  
  private createEnemyToken(
    enemy: PlannedEnemy,
    isBoss: boolean
  ): CombatantToken {
    const cr = this.estimateCRFromRole(enemy.role);
    const name = this.formatMonsterId(enemy.monsterId);
    
    return {
      id: `enemy_${enemy.monsterId}_${Math.random().toString(36).substr(2, 9)}`,
      name,
      type: 'enemy',
      position: enemy.position,
      hp: this.estimateHP(cr, isBoss),
      maxHp: this.estimateHP(cr, isBoss),
      ac: this.estimateAC(cr, isBoss),
      speed: 30,
      initiative: 0,
      conditions: [],
      isConcentrating: false,
      hasReaction: true,
      turnState: this.createFreshTurnState(),
      stats: this.estimateStats(cr, isBoss),
      attacks: this.estimateAttacks(cr, isBoss)
    };
  }
  
  private estimateCRFromRole(role: PlannedEnemy['role']): number {
    switch (role) {
      case 'leader': return 3;
      case 'elite': return 2;
      case 'minion': return 0.5;
      case 'support': return 1;
      case 'ranged': return 1;
      default: return 1;
    }
  }
  
  private formatMonsterId(monsterId: string): string {
    return monsterId
      .replace(/-/g, ' ')
      .replace(/\b\w/g, c => c.toUpperCase());
  }
  
  private createFreshTurnState(): CombatTurnState {
    return {
      movementRemaining: 30,
      actionUsed: false,
      bonusActionUsed: false,
      reactionUsed: false,
      hasDisengaged: false,
      hasDodged: false
    };
  }
  
  private estimateHP(cr: number, isBoss: boolean): number {
    const baseHP = Math.max(1, Math.floor(7 + cr * 15));
    return isBoss ? Math.floor(baseHP * 2.5) : baseHP;
  }
  
  private estimateAC(cr: number, isBoss: boolean): number {
    const baseAC = Math.min(22, Math.floor(12 + cr * 0.5));
    return isBoss ? baseAC + 2 : baseAC;
  }
  
  private estimateStats(cr: number, isBoss: boolean): CombatantToken['stats'] {
    const base = 10 + Math.floor(cr);
    const bonus = isBoss ? 2 : 0;
    return {
      str: Math.min(30, base + bonus),
      dex: Math.min(30, base + bonus),
      con: Math.min(30, base + bonus + 2),
      int: Math.min(30, 8 + Math.floor(cr * 0.5)),
      wis: Math.min(30, 10 + Math.floor(cr * 0.5)),
      cha: Math.min(30, 8 + Math.floor(cr * 0.3))
    };
  }
  
  private estimateAttacks(cr: number, isBoss: boolean): CombatantAttack[] {
    const attackBonus = Math.floor(3 + cr * 0.5);
    const damageDice = cr < 1 ? '1d6' : cr < 5 ? '1d8' : cr < 10 ? '2d6' : '2d8';
    const damageBonus = Math.floor(cr * 0.5);
    
    const attacks: CombatantAttack[] = [{
      name: isBoss ? 'Legendary Strike' : 'Attack',
      attackBonus: attackBonus + (isBoss ? 2 : 0),
      reach: 5,
      damage: `${damageDice}+${damageBonus}`,
      damageType: 'slashing',
      isRanged: false
    }];
    
    if (isBoss) {
      attacks.push({
        name: 'Breath Weapon',
        attackBonus: 0,
        reach: 0,
        damage: `${Math.floor(cr)}d6`,
        damageType: 'fire',
        isRanged: true,
        range: 60
      });
    }
    
    return attacks;
  }
  
  addEventListener(listener: CombatEventListener): () => void {
    this.eventListeners.push(listener);
    return () => {
      const index = this.eventListeners.indexOf(listener);
      if (index >= 0) this.eventListeners.splice(index, 1);
    };
  }
  
  private emitEvent(event: CombatEvent) {
    this.eventLog.push(event);
    for (const listener of this.eventListeners) {
      try {
        listener(event);
      } catch (e) {
        console.error('Combat event listener error:', e);
      }
    }
  }
  
  getState(): Readonly<CombatDirectorState> {
    return this.state;
  }
  
  getEventLog(): readonly CombatEvent[] {
    return this.eventLog;
  }
  
  getCurrentCombatant(): CombatantToken | undefined {
    if (this.state.initiativeOrder.length === 0) return undefined;
    const currentInit = this.state.initiativeOrder[this.state.currentTurnIndex];
    return this.state.combatants.find(c => c.id === currentInit.id);
  }
  
  rollInitiative(): void {
    this.state.phase = 'initiative';
    const rolls: InitiativeRoll[] = [];
    
    for (const combatant of this.state.combatants) {
      const dexMod = Math.floor((combatant.stats.dex - 10) / 2);
      const roll = rollInitiative(
        combatant.id,
        combatant.name,
        dexMod,
        combatant.type === 'player' || combatant.type === 'ally'
      );
      combatant.initiative = roll.total;
      rolls.push(roll);
    }
    
    this.state.initiativeOrder = sortInitiativeOrder(rolls);
    
    this.emitEvent({
      type: 'combat_start',
      data: { 
        initiativeOrder: this.state.initiativeOrder.map(r => ({ id: r.id, name: r.name, total: r.total }))
      },
      timestamp: Date.now()
    });
  }
  
  startCombat(): void {
    if (this.state.initiativeOrder.length === 0) {
      this.rollInitiative();
    }
    
    this.state.phase = 'combat';
    this.state.round = 1;
    this.state.currentTurnIndex = 0;
    
    this.emitEvent({
      type: 'round_start',
      data: { round: 1 },
      timestamp: Date.now()
    });
    
    if (this.bossPhaseController) {
      this.bossPhaseController.onRoundStart(1);
    }
    
    this.checkAndTriggerLairActions('initiative_20');
    
    this.startTurn();
  }
  
  private startTurn(): void {
    const combatant = this.getCurrentCombatant();
    if (!combatant) return;
    
    combatant.turnState = this.createFreshTurnState();
    combatant.turnState.movementRemaining = combatant.speed;
    combatant.hasReaction = true;
    
    if (combatant.legendaryActionsMax) {
      combatant.legendaryActionsRemaining = combatant.legendaryActionsMax;
    }
    
    this.calculateMovementHighlight(combatant);
    this.calculateFlankingAuras();
    
    this.emitEvent({
      type: 'turn_start',
      data: { 
        combatantId: combatant.id,
        combatantName: combatant.name,
        round: this.state.round
      },
      timestamp: Date.now()
    });
    
    if (combatant.type === 'boss') {
      const currentTurnCount = (this.bossTurnCounts.get(combatant.id) ?? 0) + 1;
      this.bossTurnCounts.set(combatant.id, currentTurnCount);
      this.checkAndTriggerLairActionsForBoss(combatant.id, 'turn_count', currentTurnCount);
    }
  }
  
  endTurn(): void {
    const combatant = this.getCurrentCombatant();
    if (combatant) {
      this.emitEvent({
        type: 'turn_end',
        data: { combatantId: combatant.id },
        timestamp: Date.now()
      });
    }
    
    this.state.currentTurnIndex++;
    
    if (this.state.currentTurnIndex >= this.state.initiativeOrder.length) {
      this.state.round++;
      this.state.currentTurnIndex = 0;
      
      this.emitEvent({
        type: 'round_end',
        data: { round: this.state.round - 1 },
        timestamp: Date.now()
      });
      
      this.resetLairActionsForRound();
      
      this.emitEvent({
        type: 'round_start',
        data: { round: this.state.round },
        timestamp: Date.now()
      });
      
      if (this.bossPhaseController) {
        this.bossPhaseController.onRoundStart(this.state.round);
      }
      
      this.checkAndTriggerLairActions('initiative_20');
    }
    
    this.checkCombatEnd();
    
    if (this.state.phase === 'combat') {
      this.startTurn();
    }
  }
  
  private checkCombatEnd(): void {
    const players = this.state.combatants.filter(c => 
      (c.type === 'player' || c.type === 'ally') && c.hp > 0
    );
    const enemies = this.state.combatants.filter(c => 
      (c.type === 'enemy' || c.type === 'boss') && c.hp > 0
    );
    
    if (players.length === 0) {
      this.state.phase = 'defeat';
      this.emitEvent({
        type: 'combat_end',
        data: { result: 'defeat' },
        timestamp: Date.now()
      });
    } else if (enemies.length === 0) {
      this.state.phase = 'victory';
      this.emitEvent({
        type: 'combat_end',
        data: { result: 'victory', round: this.state.round },
        timestamp: Date.now()
      });
    }
  }
  
  calculateMovementHighlight(combatant: CombatantToken): void {
    const highlights: CombatDirectorState['movementHighlight'] = [];
    const maxMovement = combatant.turnState.movementRemaining;
    const visited = new Map<string, number>();
    
    const queue: { q: number; r: number; cost: number }[] = [
      { q: combatant.position.q, r: combatant.position.r, cost: 0 }
    ];
    
    while (queue.length > 0) {
      const current = queue.shift()!;
      const key = hexKey(current.q, current.r);
      
      if (visited.has(key) && visited.get(key)! <= current.cost) continue;
      visited.set(key, current.cost);
      
      const hex = this.zone.hexes.get(key);
      if (!hex) continue;
      
      const isOccupied = this.state.combatants.some(
        c => c.id !== combatant.id && c.hp > 0 && c.position.q === current.q && c.position.r === current.r
      );
      
      highlights.push({
        q: current.q,
        r: current.r,
        cost: current.cost,
        reachable: current.cost <= maxMovement && !isOccupied && hex.isWalkable
      });
      
      if (current.cost >= maxMovement) continue;
      
      for (const neighbor of getHexNeighbors(current.q, current.r)) {
        const neighborHex = this.zone.hexes.get(hexKey(neighbor.q, neighbor.r));
        if (!neighborHex || !neighborHex.isWalkable) continue;
        
        const moveCost = neighborHex.movementCost * 5;
        const newCost = current.cost + moveCost;
        
        if (newCost <= maxMovement) {
          queue.push({ q: neighbor.q, r: neighbor.r, cost: newCost });
        }
      }
    }
    
    this.state.movementHighlight = highlights;
  }
  
  calculateFlankingAuras(): void {
    this.state.flankingAuras = [];
    
    const enemies = this.state.combatants.filter(c => 
      (c.type === 'enemy' || c.type === 'boss') && c.hp > 0
    );
    const allies = this.state.combatants.filter(c => 
      (c.type === 'player' || c.type === 'ally') && c.hp > 0
    );
    
    for (const enemy of enemies) {
      for (let i = 0; i < allies.length; i++) {
        for (let j = i + 1; j < allies.length; j++) {
          if (this.checkFlanking(allies[i], allies[j], enemy)) {
            this.state.flankingAuras.push({
              targetId: enemy.id,
              flankerIds: [allies[i].id, allies[j].id],
              targetPosition: enemy.position
            });
          }
        }
      }
    }
    
    for (const ally of allies) {
      for (let i = 0; i < enemies.length; i++) {
        for (let j = i + 1; j < enemies.length; j++) {
          if (this.checkFlanking(enemies[i], enemies[j], ally)) {
            this.state.flankingAuras.push({
              targetId: ally.id,
              flankerIds: [enemies[i].id, enemies[j].id],
              targetPosition: ally.position
            });
          }
        }
      }
    }
  }
  
  private checkFlanking(
    attacker1: CombatantToken, 
    attacker2: CombatantToken, 
    target: CombatantToken
  ): boolean {
    const dist1 = hexDistance(attacker1.position.q, attacker1.position.r, target.position.q, target.position.r);
    const dist2 = hexDistance(attacker2.position.q, attacker2.position.r, target.position.q, target.position.r);
    
    if (dist1 > 1 || dist2 > 1) return false;
    
    const angle1 = Math.atan2(
      attacker1.position.r - target.position.r,
      attacker1.position.q - target.position.q
    );
    const angle2 = Math.atan2(
      attacker2.position.r - target.position.r,
      attacker2.position.q - target.position.q
    );
    
    let angleDiff = Math.abs(angle1 - angle2);
    if (angleDiff > Math.PI) angleDiff = 2 * Math.PI - angleDiff;
    
    return angleDiff > (Math.PI * 0.6);
  }
  
  private calculateThreatZones(): void {
    this.state.threatZones.clear();
    
    for (const combatant of this.state.combatants) {
      if (combatant.hp <= 0) continue;
      
      const threatHexes: { q: number; r: number }[] = [];
      const reach = Math.max(...combatant.attacks.filter(a => !a.isRanged).map(a => a.reach));
      const hexReach = Math.ceil(reach / 5);
      
      for (let dq = -hexReach; dq <= hexReach; dq++) {
        for (let dr = -hexReach; dr <= hexReach; dr++) {
          const dist = hexDistance(0, 0, dq, dr);
          if (dist <= hexReach && dist > 0) {
            threatHexes.push({
              q: combatant.position.q + dq,
              r: combatant.position.r + dr
            });
          }
        }
      }
      
      this.state.threatZones.set(combatant.id, threatHexes);
    }
  }
  
  moveCombatant(combatantId: string, path: { q: number; r: number }[]): boolean {
    const combatant = this.state.combatants.find(c => c.id === combatantId);
    if (!combatant) return false;
    
    let totalCost = 0;
    let triggeredOpportunityAttack = false;
    
    for (let i = 1; i < path.length; i++) {
      const hex = this.zone.hexes.get(hexKey(path[i].q, path[i].r));
      if (!hex || !hex.isWalkable) return false;
      
      totalCost += hex.movementCost * 5;
      
      for (const enemy of this.state.combatants) {
        if (enemy.id === combatantId) continue;
        if (enemy.hp <= 0) continue;
        if ((combatant.type === 'player' || combatant.type === 'ally') === 
            (enemy.type === 'player' || enemy.type === 'ally')) continue;
        if (!enemy.hasReaction) continue;
        
        const reach = Math.max(...enemy.attacks.filter(a => !a.isRanged).map(a => a.reach));
        
        const triggers = checkOpportunityAttack({
          moverPosition: path[i - 1],
          moverDestination: path[i],
          threatenerPosition: enemy.position,
          threatenerReach: reach,
          moverUsedDisengage: combatant.turnState.hasDisengaged,
          threatenerCanReact: enemy.hasReaction,
          threatenerCanSee: true
        });
        
        if (triggers) {
          triggeredOpportunityAttack = true;
          enemy.hasReaction = false;
          
          this.emitEvent({
            type: 'reaction',
            data: {
              reactorId: enemy.id,
              reactorName: enemy.name,
              targetId: combatant.id,
              targetName: combatant.name,
              reactionType: 'opportunity_attack'
            },
            timestamp: Date.now()
          });
        }
      }
    }
    
    if (totalCost > combatant.turnState.movementRemaining) return false;
    
    combatant.position = path[path.length - 1];
    combatant.turnState.movementRemaining -= totalCost;
    
    this.emitEvent({
      type: 'movement',
      data: {
        combatantId,
        from: path[0],
        to: path[path.length - 1],
        cost: totalCost,
        remaining: combatant.turnState.movementRemaining
      },
      timestamp: Date.now()
    });
    
    this.calculateMovementHighlight(combatant);
    this.calculateFlankingAuras();
    this.calculateThreatZones();
    
    return true;
  }
  
  setAoETemplate(
    type: AoETemplate['type'],
    origin: { q: number; r: number },
    direction?: number,
    size: number = 20
  ): void {
    const affectedHexes = this.calculateAoEHexes(type, origin, direction, size);
    
    const colorMap: Record<string, string> = {
      cone: '#ff6600',
      sphere: '#ff0066',
      cube: '#6600ff',
      line: '#00ff66',
      cylinder: '#0066ff'
    };
    
    this.state.aoeTemplate = {
      type,
      origin,
      direction,
      size,
      affectedHexes,
      color: colorMap[type] || '#ff0000'
    };
  }
  
  clearAoETemplate(): void {
    this.state.aoeTemplate = undefined;
  }
  
  private calculateAoEHexes(
    type: AoETemplate['type'],
    origin: { q: number; r: number },
    direction?: number,
    size: number = 20
  ): { q: number; r: number }[] {
    const hexes: { q: number; r: number }[] = [];
    const hexRadius = Math.ceil(size / 5);
    
    switch (type) {
      case 'sphere':
      case 'cylinder':
        for (let dq = -hexRadius; dq <= hexRadius; dq++) {
          for (let dr = -hexRadius; dr <= hexRadius; dr++) {
            if (hexDistance(0, 0, dq, dr) <= hexRadius) {
              hexes.push({ q: origin.q + dq, r: origin.r + dr });
            }
          }
        }
        break;
        
      case 'cube':
        for (let dq = 0; dq < hexRadius; dq++) {
          for (let dr = 0; dr < hexRadius; dr++) {
            const rotatedQ = direction !== undefined
              ? Math.round(dq * Math.cos(direction) - dr * Math.sin(direction))
              : dq;
            const rotatedR = direction !== undefined
              ? Math.round(dq * Math.sin(direction) + dr * Math.cos(direction))
              : dr;
            hexes.push({ q: origin.q + rotatedQ, r: origin.r + rotatedR });
          }
        }
        break;
        
      case 'cone':
        const coneAngle = Math.PI / 3;
        for (let dq = -hexRadius; dq <= hexRadius; dq++) {
          for (let dr = -hexRadius; dr <= hexRadius; dr++) {
            const dist = hexDistance(0, 0, dq, dr);
            if (dist > hexRadius || dist === 0) continue;
            
            const angle = Math.atan2(dr, dq);
            const baseDir = direction ?? 0;
            let angleDiff = Math.abs(angle - baseDir);
            if (angleDiff > Math.PI) angleDiff = 2 * Math.PI - angleDiff;
            
            if (angleDiff <= coneAngle / 2) {
              hexes.push({ q: origin.q + dq, r: origin.r + dr });
            }
          }
        }
        break;
        
      case 'line':
        const lineDir = direction ?? 0;
        for (let i = 1; i <= hexRadius * 2; i++) {
          const q = origin.q + Math.round(Math.cos(lineDir) * i);
          const r = origin.r + Math.round(Math.sin(lineDir) * i);
          hexes.push({ q, r });
        }
        break;
    }
    
    return hexes;
  }
  
  performAttack(attackerId: string, targetId: string, attackIndex: number = 0): {
    hit: boolean;
    critical: boolean;
    damage: number;
    message: string;
  } | null {
    const attacker = this.state.combatants.find(c => c.id === attackerId);
    const target = this.state.combatants.find(c => c.id === targetId);
    
    if (!attacker || !target || attacker.hp <= 0 || target.hp <= 0) return null;
    if (attacker.turnState.actionUsed) return null;
    
    const attack = attacker.attacks[attackIndex];
    if (!attack) return null;
    
    const distance = hexDistance(
      attacker.position.q, attacker.position.r,
      target.position.q, target.position.r
    ) * 5;
    
    const inRange = attack.isRanged 
      ? distance <= (attack.range || 30)
      : distance <= attack.reach;
    
    if (!inRange) return null;
    
    const isFlanking = this.state.flankingAuras.some(
      f => f.targetId === targetId && f.flankerIds.includes(attackerId)
    );
    
    const context: AttackContext = {
      attackerConditions: attacker.conditions as any[],
      defenderConditions: target.conditions as any[],
      attackerDodging: attacker.turnState.hasDodged,
      defenderDodging: target.turnState.hasDodged,
      attackerInvisible: attacker.conditions.includes('invisible'),
      defenderInvisible: target.conditions.includes('invisible'),
      isMelee: !attack.isRanged,
      isRanged: attack.isRanged,
      rangeToTarget: distance,
      attackerCanSeeDefender: true,
      defenderCanSeeAttacker: true,
      cover: 'none',
      defenderProne: target.conditions.includes('prone'),
      attackerProne: attacker.conditions.includes('prone'),
      specialAdvantages: isFlanking ? ['Flanking'] : [],
      specialDisadvantages: []
    };
    
    const advantageState = calculateAttackAdvantageState(context);
    
    const rollResult = resolveAttackRoll(
      attack.attackBonus,
      target.ac,
      advantageState
    );
    
    let damage = 0;
    if (rollResult.isHit) {
      const [count, sides] = attack.damage.split('d').map(s => parseInt(s) || 0);
      for (let i = 0; i < count; i++) {
        damage += Math.floor(Math.random() * sides) + 1;
      }
      
      const bonusMatch = attack.damage.match(/\+(\d+)/);
      if (bonusMatch) {
        damage += parseInt(bonusMatch[1]);
      }
      
      if (rollResult.isCriticalHit) {
        for (let i = 0; i < count; i++) {
          damage += Math.floor(Math.random() * sides) + 1;
        }
      }
      
      target.hp = Math.max(0, target.hp - damage);
      
      if (target.type === 'boss' && this.bossPhaseController) {
        this.bossPhaseController.updateBossHP(target.hp, target.maxHp);
      }
      
      this.emitEvent({
        type: 'damage',
        data: {
          targetId,
          targetName: target.name,
          damage,
          damageType: attack.damageType,
          source: attacker.name,
          critical: rollResult.isCriticalHit
        },
        timestamp: Date.now()
      });
      
      if (target.hp <= 0) {
        this.emitEvent({
          type: 'death',
          data: { combatantId: targetId, combatantName: target.name },
          timestamp: Date.now()
        });
      }
    }
    
    attacker.turnState.actionUsed = true;
    
    this.emitEvent({
      type: 'attack',
      data: {
        attackerId,
        attackerName: attacker.name,
        targetId,
        targetName: target.name,
        attackName: attack.name,
        roll: rollResult.roll,
        total: rollResult.total,
        targetAC: target.ac,
        hit: rollResult.isHit,
        critical: rollResult.isCriticalHit,
        damage: rollResult.isHit ? damage : 0
      },
      timestamp: Date.now()
    });
    
    this.calculateFlankingAuras();
    this.checkCombatEnd();
    
    return {
      hit: rollResult.isHit,
      critical: rollResult.isCriticalHit,
      damage: rollResult.isHit ? damage : 0,
      message: rollResult.isHit
        ? `${attacker.name} ${rollResult.isCriticalHit ? 'CRITICALLY ' : ''}hits ${target.name} for ${damage} ${attack.damageType} damage!`
        : `${attacker.name} misses ${target.name}!`
    };
  }
  
  useLegendaryAction(bossId: string, actionName: string): boolean {
    const boss = this.state.combatants.find(c => c.id === bossId && c.type === 'boss');
    if (!boss || !boss.legendaryActionsRemaining || boss.legendaryActionsRemaining <= 0) return false;
    
    boss.legendaryActionsRemaining--;
    
    this.emitEvent({
      type: 'legendary_action',
      data: {
        bossId,
        bossName: boss.name,
        actionName,
        remainingActions: boss.legendaryActionsRemaining
      },
      timestamp: Date.now()
    });
    
    return true;
  }
  
  getAvailableLairActions(bossId: string, triggerCondition: LairAction['triggerCondition']): LairActionState[] {
    const boss = this.state.combatants.find(c => c.id === bossId && c.type === 'boss');
    if (!boss || !boss.lairActions) return [];
    
    return boss.lairActions.filter(la => 
      la.action.triggerCondition === triggerCondition && 
      la.cooldownRemaining === 0 && 
      !la.usedThisRound
    );
  }
  
  checkLairActionTrigger(
    bossId: string, 
    triggerCondition: LairAction['triggerCondition'],
    context?: { hpPercent?: number; turnCount?: number }
  ): LairActionState | null {
    const available = this.getAvailableLairActions(bossId, triggerCondition);
    if (available.length === 0) return null;
    
    return available[0];
  }
  
  triggerLairAction(bossId: string, actionName?: string): LairActionState | null {
    const boss = this.state.combatants.find(c => c.id === bossId && c.type === 'boss');
    if (!boss || !boss.lairActions) return null;
    
    let lairActionState: LairActionState | undefined;
    
    if (actionName) {
      lairActionState = boss.lairActions.find(la => 
        la.action.name === actionName && 
        la.cooldownRemaining === 0 &&
        !la.usedThisRound
      );
    } else {
      lairActionState = boss.lairActions.find(la => 
        la.action.triggerCondition === 'initiative_20' &&
        la.cooldownRemaining === 0 &&
        !la.usedThisRound
      );
    }
    
    if (!lairActionState) return null;
    
    lairActionState.usedThisRound = true;
    lairActionState.cooldownRemaining = lairActionState.action.cooldown;
    
    this.emitEvent({
      type: 'lair_action',
      data: {
        bossId,
        bossName: boss.name,
        actionName: lairActionState.action.name,
        description: lairActionState.action.description,
        effect: lairActionState.action.effect,
        triggerCondition: lairActionState.action.triggerCondition,
        visualEffect: lairActionState.action.visualEffect
      },
      timestamp: Date.now()
    });
    
    return lairActionState;
  }
  
  resetLairActionsForRound(): void {
    for (const combatant of this.state.combatants) {
      if (combatant.type === 'boss' && combatant.lairActions) {
        for (const la of combatant.lairActions) {
          la.usedThisRound = false;
          if (la.cooldownRemaining > 0) {
            la.cooldownRemaining--;
          }
        }
      }
    }
  }
  
  checkAndTriggerLairActions(triggerCondition: LairAction['triggerCondition']): void {
    const bosses = this.state.combatants.filter(c => c.type === 'boss' && c.hp > 0);
    
    for (const boss of bosses) {
      if (!boss.lairActions) continue;
      
      const availableActions = boss.lairActions.filter(la => 
        la.action.triggerCondition === triggerCondition &&
        la.cooldownRemaining === 0 &&
        !la.usedThisRound
      );
      
      for (const lairActionState of availableActions) {
        lairActionState.usedThisRound = true;
        lairActionState.cooldownRemaining = lairActionState.action.cooldown;
        
        this.emitEvent({
          type: 'lair_action',
          data: {
            bossId: boss.id,
            bossName: boss.name,
            actionName: lairActionState.action.name,
            description: lairActionState.action.description,
            effect: lairActionState.action.effect,
            triggerCondition: lairActionState.action.triggerCondition,
            visualEffect: lairActionState.action.visualEffect
          },
          timestamp: Date.now()
        });
      }
    }
  }
  
  onBossPhaseChange(bossId: string): void {
    this.checkAndTriggerLairActionsForBoss(bossId, 'phase_change');
  }
  
  onBossHPThreshold(bossId: string): void {
    this.checkAndTriggerLairActionsForBoss(bossId, 'hp_threshold');
  }
  
  private checkAndTriggerLairActionsForBoss(
    bossId: string, 
    triggerCondition: LairAction['triggerCondition'],
    context?: number
  ): void {
    const boss = this.state.combatants.find(c => c.id === bossId && c.type === 'boss');
    if (!boss || !boss.lairActions) return;
    
    let availableActions = boss.lairActions.filter(la => 
      la.action.triggerCondition === triggerCondition &&
      la.cooldownRemaining === 0 &&
      !la.usedThisRound
    );
    
    if (triggerCondition === 'turn_count' && context !== undefined) {
      availableActions = availableActions.filter(la => {
        const turnInterval = la.action.turnInterval ?? 1;
        return context % turnInterval === 0;
      });
    }
    
    if (triggerCondition === 'hp_threshold' && context !== undefined) {
      availableActions = availableActions.filter(la => {
        if (la.normalizedTriggerValues.length === 0) return true;
        return la.normalizedTriggerValues.includes(context);
      });
    }
    
    for (const lairActionState of availableActions) {
      lairActionState.usedThisRound = true;
      lairActionState.cooldownRemaining = lairActionState.action.cooldown;
      
      this.emitEvent({
        type: 'lair_action',
        data: {
          bossId: boss.id,
          bossName: boss.name,
          actionName: lairActionState.action.name,
          description: lairActionState.action.description,
          effect: lairActionState.action.effect,
          triggerCondition: lairActionState.action.triggerCondition,
          visualEffect: lairActionState.action.visualEffect,
          context
        },
        timestamp: Date.now()
      });
    }
  }
  
  applyCondition(targetId: string, condition: string, source: string): void {
    const target = this.state.combatants.find(c => c.id === targetId);
    if (!target) return;
    
    if (!target.conditions.includes(condition)) {
      target.conditions.push(condition);
      
      this.emitEvent({
        type: 'condition_applied',
        data: { targetId, targetName: target.name, condition, source },
        timestamp: Date.now()
      });
    }
  }
  
  removeCondition(targetId: string, condition: string): void {
    const target = this.state.combatants.find(c => c.id === targetId);
    if (!target) return;
    
    const index = target.conditions.indexOf(condition);
    if (index >= 0) {
      target.conditions.splice(index, 1);
      
      this.emitEvent({
        type: 'condition_removed',
        data: { targetId, targetName: target.name, condition },
        timestamp: Date.now()
      });
    }
  }
  
  flee(): boolean {
    const combatant = this.getCurrentCombatant();
    if (!combatant || combatant.type !== 'player') return false;
    
    this.state.phase = 'fled';
    
    this.emitEvent({
      type: 'combat_end',
      data: { result: 'fled' },
      timestamp: Date.now()
    });
    
    return true;
  }
  
  serialize(): string {
    return JSON.stringify({
      phase: this.state.phase,
      round: this.state.round,
      currentTurnIndex: this.state.currentTurnIndex,
      combatants: this.state.combatants,
      initiativeOrder: this.state.initiativeOrder
    });
  }
}
