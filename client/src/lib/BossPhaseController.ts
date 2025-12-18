import type { BossSpec, BossPhase, LairAction, LegendaryAction } from '@shared/questSchema';
import type { MapZone } from '@shared/mapEngine';
import { hexDistance } from '@shared/mapEngine';

export interface BossPhaseState {
  currentPhaseIndex: number;
  currentPhase: BossPhase;
  phasesCompleted: number[];
  legendaryActionsUsed: number;
  lairActionCooldown: number;
  arenaModifications: ArenaModification[];
  activeEffects: BossActiveEffect[];
}

export interface ArenaModification {
  id: string;
  type: 'hazard' | 'obstacle' | 'buff_zone' | 'damage_zone' | 'teleport';
  hexPositions: { q: number; r: number }[];
  duration?: number;
  damage?: string;
  damageType?: string;
  condition?: string;
  description: string;
}

export interface BossActiveEffect {
  id: string;
  name: string;
  type: 'aura' | 'shield' | 'summon' | 'transformation' | 'channel';
  radius?: number;
  duration: number;
  tickEffect?: {
    damage?: string;
    damageType?: string;
    healing?: string;
    condition?: string;
  };
  description: string;
}

export interface BossPhaseEvent {
  type: 'phase_transition' | 'legendary_action' | 'lair_action' | 'arena_modification' |
        'effect_start' | 'effect_tick' | 'effect_end' | 'boss_dialogue' | 'summon_minions' | 
        'hp_threshold' | 'scripted_retreat' | 'arena_phase_reset';
  data: Record<string, unknown>;
  timestamp: number;
}

export interface ScriptedRetreatConfig {
  reason: string;
  targetHexes: { q: number; r: number }[];
  delay?: number;
  dialogue?: string;
}

export type BossPhaseEventListener = (event: BossPhaseEvent) => void;

export class BossPhaseController {
  private bossSpec: BossSpec;
  private state: BossPhaseState;
  private zone: MapZone;
  private round: number = 0;
  private eventListeners: BossPhaseEventListener[] = [];
  private eventLog: BossPhaseEvent[] = [];
  private lastHpPercent: number = 100;
  private hpThresholdsTriggered: Set<number> = new Set();
  
  constructor(bossSpec: BossSpec, zone: MapZone) {
    this.bossSpec = bossSpec;
    this.zone = zone;
    
    const firstPhase = bossSpec.phases[0] || {
      hpThreshold: 100,
      name: 'Initial',
      abilities: [],
      visualChanges: {},
      behaviorModifiers: {
        aggressiveness: 5,
        preferredRange: 'melee' as const,
        targetPriority: 'highest_threat' as const
      }
    };
    
    this.state = {
      currentPhaseIndex: 0,
      currentPhase: firstPhase,
      phasesCompleted: [],
      legendaryActionsUsed: 0,
      lairActionCooldown: 0,
      arenaModifications: [],
      activeEffects: []
    };
  }
  
  addEventListener(listener: BossPhaseEventListener): () => void {
    this.eventListeners.push(listener);
    return () => {
      const index = this.eventListeners.indexOf(listener);
      if (index >= 0) this.eventListeners.splice(index, 1);
    };
  }
  
  private emitEvent(event: BossPhaseEvent) {
    this.eventLog.push(event);
    // Cap eventLog to prevent unbounded memory growth
    if (this.eventLog.length > 100) {
      this.eventLog = this.eventLog.slice(-100);
    }
    for (const listener of this.eventListeners) {
      try {
        listener(event);
      } catch (e) {
        console.error('Boss phase event listener error:', e);
      }
    }
  }
  
  getState(): Readonly<BossPhaseState> {
    return this.state;
  }
  
  getEventLog(): readonly BossPhaseEvent[] {
    return this.eventLog;
  }
  
  getCurrentPhase(): BossPhase {
    return this.state.currentPhase;
  }
  
  getArenaModifications(): ArenaModification[] {
    return this.state.arenaModifications;
  }
  
  getActiveEffects(): BossActiveEffect[] {
    return this.state.activeEffects;
  }
  
  getBossSpec(): BossSpec {
    return this.bossSpec;
  }
  
  updateBossHP(currentHP: number, maxHP: number): void {
    const hpPercent = (currentHP / maxHP) * 100;
    
    const configuredThresholds = new Set<number>();
    for (const lairAction of this.bossSpec.lairActions) {
      if (lairAction.triggerCondition === 'hp_threshold' && lairAction.triggerValue !== undefined) {
        const values = Array.isArray(lairAction.triggerValue) ? lairAction.triggerValue : [lairAction.triggerValue];
        values.forEach(v => configuredThresholds.add(v));
      }
    }
    
    const thresholds = configuredThresholds.size > 0 ? Array.from(configuredThresholds) : [75, 50, 25, 10];
    
    for (const threshold of thresholds) {
      if (this.lastHpPercent > threshold && hpPercent <= threshold && !this.hpThresholdsTriggered.has(threshold)) {
        this.hpThresholdsTriggered.add(threshold);
        this.emitEvent({
          type: 'hp_threshold',
          data: {
            bossName: this.bossSpec.name,
            currentHP,
            maxHP,
            hpPercent,
            threshold
          },
          timestamp: Date.now()
        });
      }
    }
    
    const retreatConfig = this.checkRetreatTriggerInternal(this.lastHpPercent, hpPercent);
    if (retreatConfig) {
      this.triggerScriptedRetreat(retreatConfig);
    }
    
    this.lastHpPercent = hpPercent;
    
    const crossedPhases: number[] = [];
    for (let i = 0; i < this.bossSpec.phases.length; i++) {
      const phase = this.bossSpec.phases[i];
      if (hpPercent <= phase.hpThreshold && !this.state.phasesCompleted.includes(i)) {
        crossedPhases.push(i);
      }
    }
    
    crossedPhases.sort((a, b) => {
      return this.bossSpec.phases[b].hpThreshold - this.bossSpec.phases[a].hpThreshold;
    });
    
    for (const phaseIndex of crossedPhases) {
      this.transitionToPhase(phaseIndex);
    }
  }
  
  private retreatTriggered: Set<number> = new Set();
  
  private checkRetreatTriggerInternal(lastHpPercent: number, hpPercent: number): ScriptedRetreatConfig | null {
    const retreatThreshold = 25;
    
    if (lastHpPercent > retreatThreshold && hpPercent <= retreatThreshold && !this.retreatTriggered.has(retreatThreshold)) {
      const phaseForThreshold = this.bossSpec.phases.find(p => p.hpThreshold <= retreatThreshold);
      const shouldRetreat = phaseForThreshold && (
        phaseForThreshold.behaviorModifiers.preferredRange === 'ranged' ||
        phaseForThreshold.behaviorModifiers.aggressiveness <= 3 ||
        this.bossSpec.phases.length >= 3
      );
      
      if (shouldRetreat) {
        this.retreatTriggered.add(retreatThreshold);
        return {
          reason: `${this.bossSpec.name} retreats to regroup!`,
          targetHexes: this.calculateRetreatHexes(),
          dialogue: `You fight well, but this is far from over!`,
          delay: 1500
        };
      }
    }
    return null;
  }
  
  private transitionToPhase(phaseIndex: number): void {
    if (this.state.phasesCompleted.includes(phaseIndex)) return;
    
    const previousPhase = this.state.currentPhase;
    const newPhase = this.bossSpec.phases[phaseIndex];
    
    this.state.phasesCompleted.push(phaseIndex);
    this.state.currentPhaseIndex = phaseIndex;
    this.state.currentPhase = newPhase;
    
    this.applyPhaseArenaModification(newPhase);
    
    const aggressiveness = newPhase.behaviorModifiers.aggressiveness;
    
    this.emitEvent({
      type: 'phase_transition',
      data: {
        bossName: this.bossSpec.name,
        previousPhase: previousPhase.name,
        newPhase: newPhase.name,
        phaseIndex,
        hpThreshold: newPhase.hpThreshold,
        behaviorModifiers: newPhase.behaviorModifiers,
        newAbilities: newPhase.abilities
      },
      timestamp: Date.now()
    });
    
    if (aggressiveness >= 8) {
      this.addActiveEffect({
        id: `enrage_${phaseIndex}`,
        name: 'Enraged',
        type: 'aura',
        radius: 2,
        duration: -1,
        tickEffect: {
          damage: '1d6',
          damageType: 'fire'
        },
        description: `${this.bossSpec.name} is enraged! Nearby creatures take fire damage.`
      });
    }
    
    if (newPhase.behaviorModifiers.preferredRange === 'ranged' && aggressiveness <= 3) {
      this.addActiveEffect({
        id: `shield_${phaseIndex}`,
        name: 'Defensive Stance',
        type: 'shield',
        duration: 3,
        description: `${this.bossSpec.name} takes a defensive stance, gaining +2 AC.`
      });
    }
  }
  
  private applyPhaseArenaModification(phase: BossPhase): void {
    const arenaModName = phase.visualChanges?.arenaModification;
    if (!arenaModName) return;
    
    const hexPositions = this.calculateDefaultModificationHexes();
    
    const modification: ArenaModification = {
      id: `arena_mod_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      type: this.mapModificationType(arenaModName),
      hexPositions,
      damage: arenaModName.includes('fire') ? '2d6' : arenaModName.includes('acid') ? '2d6' : undefined,
      damageType: arenaModName.includes('fire') ? 'fire' : arenaModName.includes('acid') ? 'acid' : undefined,
      description: `Arena modification: ${arenaModName}`
    };
    
    this.state.arenaModifications.push(modification);
    
    this.emitEvent({
      type: 'arena_modification',
      data: {
        modification,
        bossName: this.bossSpec.name,
        phaseName: phase.name
      },
      timestamp: Date.now()
    });
  }
  
  private mapModificationType(type: string): ArenaModification['type'] {
    if (type.includes('fire') || type.includes('acid') || type.includes('lightning')) {
      return 'damage_zone';
    }
    if (type.includes('pillar') || type.includes('wall') || type.includes('rubble')) {
      return 'obstacle';
    }
    if (type.includes('buff') || type.includes('healing')) {
      return 'buff_zone';
    }
    if (type.includes('portal') || type.includes('rift')) {
      return 'teleport';
    }
    return 'hazard';
  }
  
  private calculateDefaultModificationHexes(): { q: number; r: number }[] {
    const hexes: { q: number; r: number }[] = [];
    const centerQ = Math.floor(this.zone.width / 2);
    const centerR = Math.floor(this.zone.height / 2);
    const radius = 3;
    
    for (let dq = -radius; dq <= radius; dq++) {
      for (let dr = -radius; dr <= radius; dr++) {
        if (hexDistance(0, 0, dq, dr) <= radius) {
          hexes.push({ q: centerQ + dq, r: centerR + dr });
        }
      }
    }
    
    return hexes;
  }
  
  private addActiveEffect(effect: BossActiveEffect): void {
    this.state.activeEffects.push(effect);
    
    this.emitEvent({
      type: 'effect_start',
      data: { effect, bossName: this.bossSpec.name },
      timestamp: Date.now()
    });
  }
  
  onRoundStart(roundNumber: number): void {
    this.round = roundNumber;
    
    this.state.legendaryActionsUsed = 0;
    
    if (this.state.lairActionCooldown > 0) {
      this.state.lairActionCooldown--;
    }
    
    const expiredEffects: string[] = [];
    for (const effect of this.state.activeEffects) {
      if (effect.duration > 0) {
        effect.duration--;
        if (effect.duration === 0) {
          expiredEffects.push(effect.id);
        }
      }
      
      if (effect.tickEffect) {
        this.emitEvent({
          type: 'effect_tick',
          data: {
            effectId: effect.id,
            effectName: effect.name,
            tickEffect: effect.tickEffect
          },
          timestamp: Date.now()
        });
      }
    }
    
    for (const effectId of expiredEffects) {
      this.removeActiveEffect(effectId);
    }
  }
  
  private removeActiveEffect(effectId: string): void {
    const index = this.state.activeEffects.findIndex(e => e.id === effectId);
    if (index >= 0) {
      const effect = this.state.activeEffects.splice(index, 1)[0];
      
      this.emitEvent({
        type: 'effect_end',
        data: { effect, bossName: this.bossSpec.name },
        timestamp: Date.now()
      });
    }
  }
  
  canUseLegendaryAction(): boolean {
    const maxActions = this.bossSpec.legendaryActions.length > 0 ? 3 : 0;
    return this.state.legendaryActionsUsed < maxActions;
  }
  
  getAvailableLegendaryActions(): LegendaryAction[] {
    if (!this.canUseLegendaryAction()) return [];
    return this.bossSpec.legendaryActions;
  }
  
  useLegendaryAction(actionName: string): LegendaryAction | null {
    if (!this.canUseLegendaryAction()) return null;
    
    const action = this.bossSpec.legendaryActions.find(a => a.name === actionName);
    if (!action) return null;
    
    const cost = action.cost || 1;
    const maxActions = 3;
    
    if (this.state.legendaryActionsUsed + cost > maxActions) return null;
    
    this.state.legendaryActionsUsed += cost;
    
    this.emitEvent({
      type: 'legendary_action',
      data: {
        bossName: this.bossSpec.name,
        actionName: action.name,
        description: action.description,
        effect: action.effect,
        cost,
        remainingActions: maxActions - this.state.legendaryActionsUsed
      },
      timestamp: Date.now()
    });
    
    return action;
  }
  
  canUseLairAction(): boolean {
    return this.bossSpec.lairActions.length > 0 && this.state.lairActionCooldown === 0;
  }
  
  getAvailableLairActions(): LairAction[] {
    if (!this.canUseLairAction()) return [];
    return this.bossSpec.lairActions;
  }
  
  useLairAction(actionName: string): LairAction | null {
    if (!this.canUseLairAction()) return null;
    
    const action = this.bossSpec.lairActions.find(a => a.name === actionName);
    if (!action) return null;
    
    this.state.lairActionCooldown = action.cooldown || 1;
    
    const affectedHexes = this.calculateLairActionHexes(action);
    
    this.emitEvent({
      type: 'lair_action',
      data: {
        bossName: this.bossSpec.name,
        actionName: action.name,
        description: action.description,
        effect: action.effect,
        affectedHexes,
        triggerCondition: action.triggerCondition
      },
      timestamp: Date.now()
    });
    
    if (action.effect.type === 'terrain' || action.effect.type === 'damage') {
      const modification: ArenaModification = {
        id: `lair_${Date.now()}`,
        type: action.effect.type === 'damage' ? 'damage_zone' : 'hazard',
        hexPositions: affectedHexes,
        damage: action.effect.damageDice,
        damageType: action.effect.damageType,
        description: action.description
      };
      
      this.state.arenaModifications.push(modification);
      
      this.emitEvent({
        type: 'arena_modification',
        data: { modification, source: 'lair_action' },
        timestamp: Date.now()
      });
    }
    
    return action;
  }
  
  private calculateLairActionHexes(action: LairAction): { q: number; r: number }[] {
    const hexes: { q: number; r: number }[] = [];
    const effect = action.effect;
    
    const centerQ = Math.floor(this.zone.width / 2);
    const centerR = Math.floor(this.zone.height / 2);
    const radius = Math.ceil(effect.areaSize / 5);
    
    switch (effect.areaShape) {
      case 'sphere':
      case 'cube':
        for (let dq = -radius; dq <= radius; dq++) {
          for (let dr = -radius; dr <= radius; dr++) {
            if (hexDistance(0, 0, dq, dr) <= radius) {
              hexes.push({ q: centerQ + dq, r: centerR + dr });
            }
          }
        }
        break;
        
      case 'cone':
        const coneAngle = Math.PI / 3;
        for (let dq = -radius; dq <= radius; dq++) {
          for (let dr = -radius; dr <= radius; dr++) {
            const dist = hexDistance(0, 0, dq, dr);
            if (dist > radius || dist === 0) continue;
            const angle = Math.atan2(dr, dq);
            if (Math.abs(angle) <= coneAngle / 2) {
              hexes.push({ q: centerQ + dq, r: centerR + dr });
            }
          }
        }
        break;
        
      case 'line':
        for (let i = 1; i <= radius * 2; i++) {
          hexes.push({ q: centerQ + i, r: centerR });
        }
        break;
        
      case 'custom':
      default:
        for (let dq = -radius; dq <= radius; dq++) {
          for (let dr = -radius; dr <= radius; dr++) {
            if (hexDistance(0, 0, dq, dr) <= radius) {
              hexes.push({ q: centerQ + dq, r: centerR + dr });
            }
          }
        }
        break;
    }
    
    if (effect.type === 'summon') {
      const spawnPoints = [
        { q: centerQ - 5, r: centerR },
        { q: centerQ + 5, r: centerR },
        { q: centerQ, r: centerR - 5 },
        { q: centerQ, r: centerR + 5 }
      ];
      return spawnPoints;
    }
    
    return hexes;
  }
  
  getBehaviorModifiers(): BossPhase['behaviorModifiers'] {
    return this.state.currentPhase.behaviorModifiers;
  }
  
  getPhaseAbilities(): string[] {
    return this.state.currentPhase.abilities;
  }
  
  isHexInHazard(q: number, r: number): ArenaModification | null {
    for (const mod of this.state.arenaModifications) {
      if (mod.type === 'damage_zone' || mod.type === 'hazard') {
        if (mod.hexPositions.some(h => h.q === q && h.r === r)) {
          return mod;
        }
      }
    }
    return null;
  }
  
  isHexBlocked(q: number, r: number): boolean {
    for (const mod of this.state.arenaModifications) {
      if (mod.type === 'obstacle') {
        if (mod.hexPositions.some(h => h.q === q && h.r === r)) {
          return true;
        }
      }
    }
    return false;
  }
  
  getDialogue(event: 'engage' | 'defeat'): string | undefined {
    if (event === 'engage') {
      return this.bossSpec.dialogueOnEngage;
    } else {
      return this.bossSpec.dialogueOnDefeat;
    }
  }
  
  triggerScriptedRetreat(config: ScriptedRetreatConfig): void {
    if (config.dialogue) {
      this.emitEvent({
        type: 'boss_dialogue',
        data: {
          bossName: this.bossSpec.name,
          text: config.dialogue,
          isRetreatDialogue: true
        },
        timestamp: Date.now()
      });
    }
    
    this.emitEvent({
      type: 'scripted_retreat',
      data: {
        bossName: this.bossSpec.name,
        reason: config.reason,
        targetHexes: config.targetHexes,
        delay: config.delay || 0
      },
      timestamp: Date.now()
    });
    
    this.state.arenaModifications = [];
    this.state.activeEffects = [];
    
    this.emitEvent({
      type: 'arena_phase_reset',
      data: {
        bossName: this.bossSpec.name,
        reason: config.reason
      },
      timestamp: Date.now()
    });
  }
  
  checkRetreatTrigger(hpPercent: number): ScriptedRetreatConfig | null {
    const retreatThresholds = [75, 50, 25];
    
    for (const threshold of retreatThresholds) {
      if (this.lastHpPercent > threshold && hpPercent <= threshold) {
        const phaseForThreshold = this.bossSpec.phases.find(p => p.hpThreshold === threshold);
        if (phaseForThreshold && phaseForThreshold.behaviorModifiers.preferredRange === 'ranged') {
          return {
            reason: `${this.bossSpec.name} retreats to regroup!`,
            targetHexes: this.calculateRetreatHexes(),
            dialogue: `You fight well, but this is far from over!`,
            delay: 1000
          };
        }
      }
    }
    return null;
  }
  
  private calculateRetreatHexes(): { q: number; r: number }[] {
    const cornerHexes = [
      { q: 0, r: 0 },
      { q: this.zone.width - 1, r: 0 },
      { q: 0, r: this.zone.height - 1 },
      { q: this.zone.width - 1, r: this.zone.height - 1 },
    ];
    
    const randomCorner = cornerHexes[Math.floor(Math.random() * cornerHexes.length)];
    return [randomCorner];
  }
  
  serialize(): string {
    return JSON.stringify({
      currentPhaseIndex: this.state.currentPhaseIndex,
      phasesCompleted: this.state.phasesCompleted,
      legendaryActionsUsed: this.state.legendaryActionsUsed,
      lairActionCooldown: this.state.lairActionCooldown,
      arenaModifications: this.state.arenaModifications,
      activeEffects: this.state.activeEffects,
      round: this.round
    });
  }
  
  static deserialize(data: string, bossSpec: BossSpec, zone: MapZone): BossPhaseController {
    const controller = new BossPhaseController(bossSpec, zone);
    const parsed = JSON.parse(data);
    
    controller.state.currentPhaseIndex = parsed.currentPhaseIndex;
    controller.state.currentPhase = bossSpec.phases[parsed.currentPhaseIndex];
    controller.state.phasesCompleted = parsed.phasesCompleted;
    controller.state.legendaryActionsUsed = parsed.legendaryActionsUsed;
    controller.state.lairActionCooldown = parsed.lairActionCooldown;
    controller.state.arenaModifications = parsed.arenaModifications;
    controller.state.activeEffects = parsed.activeEffects;
    controller.round = parsed.round;
    
    return controller;
  }
}
