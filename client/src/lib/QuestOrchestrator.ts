import type { 
  QuestBlock, 
  ZoneDefinition, 
  QuestProgress, 
  ZoneState,
  ProgressionGate,
  EncounterSocket
} from '@shared/questSchema';
import type { MapZone, HexCell } from '@shared/mapEngine';
import { createQuestSeed } from '@shared/questSchema';
import { generateQuestZones } from '@shared/zoneGenerator';
import { planZoneEncounters, type PlannedEncounter, type PlannedBossEncounter } from '@shared/encounterPlanner';
import { hexKey } from '@shared/mapEngine';

export interface ZoneEncounterCache {
  encounters: PlannedEncounter[];
  bossEncounter?: PlannedBossEncounter;
}

export interface QuestOrchestratorState {
  quest: QuestBlock;
  progress: QuestProgress;
  currentZone: MapZone;
  currentZoneDef: ZoneDefinition;
  allZones: Map<string, MapZone>;
  encounters: PlannedEncounter[];
  bossEncounter?: PlannedBossEncounter;
  activeEncounter?: PlannedEncounter;
  isInCombat: boolean;
  portalStates: Map<string, 'locked' | 'unlocked' | 'used'>;
  encounterCache: Map<string, ZoneEncounterCache>;
}

export interface QuestEvent {
  type: 'zone_enter' | 'zone_exit' | 'encounter_triggered' | 'encounter_complete' | 
        'gate_progress' | 'gate_complete' | 'boss_start' | 'boss_phase' | 'boss_defeat' |
        'loot_collected' | 'lore_discovered' | 'portal_unlock' | 'quest_complete' | 'quest_failed';
  data: Record<string, unknown>;
  timestamp: number;
}

export type QuestEventListener = (event: QuestEvent) => void;

export class QuestOrchestrator {
  private state: QuestOrchestratorState;
  private playerLevel: number;
  private seed: number;
  private eventListeners: QuestEventListener[] = [];
  private eventLog: QuestEvent[] = [];
  
  constructor(quest: QuestBlock, playerLevel: number, salt?: string, levels: number[] = [playerLevel]) {
    this.playerLevel = playerLevel;
    this.seed = createQuestSeed(quest.id, playerLevel, salt);
    
    const allZones = generateQuestZones(quest, playerLevel, salt);
    const firstZoneDef = quest.zones[0];
    const firstZone = allZones.get(firstZoneDef.id);
    
    if (!firstZone) {
      throw new Error(`Failed to generate first zone: ${firstZoneDef.id}`);
    }
    
    const progress: QuestProgress = {
      questId: quest.id,
      currentZone: 0,
      completedGates: [],
      discoveredLore: [],
      defeatedEncounters: [],
      collectedItems: [],
      bossDefeated: false,
      startTime: Date.now(),
      totalDeaths: 0,
      zoneStates: quest.zones.map(z => ({
        zoneId: z.id,
        exploredHexes: [],
        lootedNodes: [],
        clearedEncounters: [],
        portalStates: {}
      }))
    };
    
    const portalStates = new Map<string, 'locked' | 'unlocked' | 'used'>();
    for (const zoneDef of quest.zones) {
      for (const portal of zoneDef.portalLocations) {
        if (portal.type === 'locked') {
          portalStates.set(portal.id, 'locked');
        } else if (portal.type === 'entrance' && zoneDef.order === 0) {
          portalStates.set(portal.id, 'unlocked');
        } else if (portal.type === 'exit' || portal.type === 'bidirectional') {
          portalStates.set(portal.id, 'unlocked');
        } else {
          portalStates.set(portal.id, 'locked');
        }
      }
    }
    
    const encounterCache = new Map<string, ZoneEncounterCache>();
    
    for (const zoneDef of quest.zones) {
      const zone = allZones.get(zoneDef.id);
      if (zone) {
        const result = planZoneEncounters(
          quest, zone, zoneDef, playerLevel, this.seed + zoneDef.order, levels
        );
        encounterCache.set(zoneDef.id, {
          encounters: result.encounters,
          bossEncounter: result.bossEncounter
        });
      }
    }
    
    const firstZoneCache = encounterCache.get(firstZoneDef.id);
    
    this.state = {
      quest,
      progress,
      currentZone: firstZone,
      currentZoneDef: firstZoneDef,
      allZones,
      encounters: firstZoneCache?.encounters || [],
      bossEncounter: firstZoneCache?.bossEncounter,
      isInCombat: false,
      portalStates,
      encounterCache
    };
    
    this.checkGateProgress();
    this.emitEvent({
      type: 'zone_enter',
      data: { zoneId: firstZoneDef.id, zoneName: firstZoneDef.name },
      timestamp: Date.now()
    });
  }
  
  addEventListener(listener: QuestEventListener): () => void {
    this.eventListeners.push(listener);
    return () => {
      const index = this.eventListeners.indexOf(listener);
      if (index >= 0) {
        this.eventListeners.splice(index, 1);
      }
    };
  }
  
  private emitEvent(event: QuestEvent) {
    this.eventLog.push(event);
    for (const listener of this.eventListeners) {
      try {
        listener(event);
      } catch (e) {
        console.error('Quest event listener error:', e);
      }
    }
  }
  
  getState(): Readonly<QuestOrchestratorState> {
    return this.state;
  }
  
  getEventLog(): readonly QuestEvent[] {
    return this.eventLog;
  }
  
  getCurrentZone(): MapZone {
    return this.state.currentZone;
  }
  
  getCurrentZoneDef(): ZoneDefinition {
    return this.state.currentZoneDef;
  }
  
  getProgress(): QuestProgress {
    return this.state.progress;
  }
  
  getEncounters(): PlannedEncounter[] {
    return this.state.encounters;
  }
  
  getBossEncounter(): PlannedBossEncounter | undefined {
    return this.state.bossEncounter;
  }
  
  isPortalUnlocked(portalId: string): boolean {
    return this.state.portalStates.get(portalId) === 'unlocked';
  }
  
  getActiveProgressionGates(): ProgressionGate[] {
    return this.state.currentZoneDef.progressionGates.filter(gate => 
      !this.state.progress.completedGates.includes(gate.id)
    );
  }
  
  getCompletedProgressionGates(): string[] {
    return this.state.progress.completedGates;
  }
  
  checkEncounterTrigger(playerPosition: { q: number; r: number }): PlannedEncounter | null {
    if (this.state.isInCombat) return null;
    
    for (const encounter of this.state.encounters) {
      if (this.state.progress.defeatedEncounters.includes(encounter.id)) continue;
      
      const dist = Math.sqrt(
        Math.pow(playerPosition.q - encounter.hexPosition.q, 2) +
        Math.pow(playerPosition.r - encounter.hexPosition.r, 2)
      );
      
      if (dist <= encounter.triggerRadius) {
        this.state.activeEncounter = encounter;
        this.state.isInCombat = true;
        
        this.emitEvent({
          type: 'encounter_triggered',
          data: { 
            encounterId: encounter.id,
            difficulty: encounter.difficulty,
            enemies: encounter.enemies.length
          },
          timestamp: Date.now()
        });
        
        return encounter;
      }
    }
    
    return null;
  }
  
  triggerEncounterById(encounterId: string): PlannedEncounter | null {
    if (this.state.isInCombat) return null;
    
    const encounter = this.state.encounters.find(e => e.id === encounterId);
    if (!encounter) return null;
    if (this.state.progress.defeatedEncounters.includes(encounterId)) return null;
    
    this.state.activeEncounter = encounter;
    this.state.isInCombat = true;
    
    this.emitEvent({
      type: 'encounter_triggered',
      data: { 
        encounterId: encounter.id,
        difficulty: encounter.difficulty,
        enemies: encounter.enemies.length
      },
      timestamp: Date.now()
    });
    
    return encounter;
  }
  
  checkBossEncounterTrigger(playerPosition: { q: number; r: number }): PlannedBossEncounter | null {
    if (!this.state.bossEncounter || this.state.isInCombat) return null;
    if (this.state.progress.bossDefeated) return null;
    
    const boss = this.state.bossEncounter;
    const dist = Math.sqrt(
      Math.pow(playerPosition.q - boss.arenaCenter.q, 2) +
      Math.pow(playerPosition.r - boss.arenaCenter.r, 2)
    );
    
    if (dist <= boss.arenaRadius * 0.8) {
      this.state.isInCombat = true;
      
      this.emitEvent({
        type: 'boss_start',
        data: {
          bossId: boss.bossSpec.monsterId,
          bossName: boss.bossSpec.name,
          cr: boss.bossSpec.cr
        },
        timestamp: Date.now()
      });
      
      return boss;
    }
    
    return null;
  }
  
  completeEncounter(encounterId: string, success: boolean): void {
    if (!success) {
      this.state.progress.totalDeaths++;
    }
    
    if (!success || this.state.progress.defeatedEncounters.includes(encounterId)) {
      this.state.isInCombat = false;
      this.state.activeEncounter = undefined;
      return;
    }
    this.state.progress.defeatedEncounters.push(encounterId);
    this.state.isInCombat = false;
    this.state.activeEncounter = undefined;
    
    const zoneState = this.state.progress.zoneStates.find(
      z => z.zoneId === this.state.currentZoneDef.id
    );
    if (zoneState) {
      zoneState.clearedEncounters.push(encounterId);
    }
    
    this.emitEvent({
      type: 'encounter_complete',
      data: { encounterId, success },
      timestamp: Date.now()
    });
    
    this.checkGateProgress();
  }
  
  defeatBoss(): void {
    this.state.progress.bossDefeated = true;
    this.state.isInCombat = false;
    
    this.emitEvent({
      type: 'boss_defeat',
      data: {
        bossId: this.state.bossEncounter?.bossSpec.monsterId,
        bossName: this.state.bossEncounter?.bossSpec.name
      },
      timestamp: Date.now()
    });
    
    this.checkGateProgress();
    
    const allGatesComplete = this.state.currentZoneDef.progressionGates.every(
      gate => this.state.progress.completedGates.includes(gate.id)
    );
    
    if (allGatesComplete && this.state.currentZoneDef.isBossZone) {
      this.emitEvent({
        type: 'quest_complete',
        data: {
          questId: this.state.quest.id,
          totalTime: Date.now() - this.state.progress.startTime,
          totalDeaths: this.state.progress.totalDeaths
        },
        timestamp: Date.now()
      });
    }
  }
  
  collectItem(itemId: string): void {
    if (!this.state.progress.collectedItems.includes(itemId)) {
      this.state.progress.collectedItems.push(itemId);
      
      this.emitEvent({
        type: 'loot_collected',
        data: { itemId },
        timestamp: Date.now()
      });
      
      this.checkGateProgress();
    }
  }
  
  discoverLore(loreId: string): void {
    if (!this.state.progress.discoveredLore.includes(loreId)) {
      this.state.progress.discoveredLore.push(loreId);
      
      const loreNode = this.state.currentZoneDef.loreNodes.find(l => l.id === loreId);
      
      this.emitEvent({
        type: 'lore_discovered',
        data: { 
          loreId,
          text: loreNode?.text || '',
          type: loreNode?.type || 'inscription'
        },
        timestamp: Date.now()
      });
    }
  }
  
  private checkGateProgress(): void {
    for (const gate of this.state.currentZoneDef.progressionGates) {
      if (this.state.progress.completedGates.includes(gate.id)) continue;
      
      let gateComplete = false;
      
      switch (gate.type) {
        case 'kill':
          if (gate.requirement.targetId && gate.requirement.targetId === this.state.bossEncounter?.bossSpec.monsterId) {
            gateComplete = this.state.progress.bossDefeated;
          } else {
            const local = this.state.encounterCache.get(this.state.currentZoneDef.id)?.encounters ?? [];
            const cleared = local.filter(e => this.state.progress.defeatedEncounters.includes(e.id));
            const target = gate.requirement.targetId;
            gateComplete = target
              ? cleared.flatMap(e => e.enemies).filter(e => e.monsterId === target).length >= gate.requirement.count
              : cleared.length >= Math.min(local.length, gate.requirement.count);
          }
          break;
          
        case 'collect':
          const collectedCount = this.state.progress.collectedItems.filter(
            item => item === gate.requirement.itemId
          ).length;
          gateComplete = collectedCount >= gate.requirement.count;
          break;
          
        case 'interact':
          break;
          
        case 'survive':
          break;
          
        case 'escort':
          break;
      }
      
      if (gateComplete) {
        this.state.progress.completedGates.push(gate.id);
        
        this.emitEvent({
          type: 'gate_complete',
          data: { gateId: gate.id, description: gate.description },
          timestamp: Date.now()
        });
        
        if (gate.unlocksPortal) {
          this.state.portalStates.set(gate.unlocksPortal, 'unlocked');
          
          this.emitEvent({
            type: 'portal_unlock',
            data: { portalId: gate.unlocksPortal },
            timestamp: Date.now()
          });
        }
      }
    }
  }
  
  transitionToZone(targetZoneId: string): boolean {
    if (this.state.isInCombat) {
      return false;
    }
    
    const route = this.state.currentZoneDef.portalLocations.find(p => p.targetZoneId === targetZoneId);
    if (!route || this.state.portalStates.get(route.id) !== "unlocked") return false;
    const targetZoneDef = this.state.quest.zones.find(z => z.id === targetZoneId);
    if (!targetZoneDef) {
      console.error(`Zone not found: ${targetZoneId}`);
      return false;
    }
    
    const targetZone = this.state.allZones.get(targetZoneId);
    if (!targetZone) {
      console.error(`Zone not generated: ${targetZoneId}`);
      return false;
    }
    
    const currentZoneState = this.state.progress.zoneStates.find(
      z => z.zoneId === this.state.currentZoneDef.id
    );
    if (currentZoneState) {
      currentZoneState.exploredHexes = Array.from(this.state.currentZone.hexes.entries())
        .filter(([, hex]) => hex.revealed)
        .map(([key]) => key);
    }
    
    this.emitEvent({
      type: 'zone_exit',
      data: { zoneId: this.state.currentZoneDef.id },
      timestamp: Date.now()
    });
    
    this.state.currentZone = targetZone;
    this.state.currentZoneDef = targetZoneDef;
    this.state.progress.currentZone = targetZoneDef.order;
    
    const savedZoneState = this.state.progress.zoneStates.find(
      z => z.zoneId === targetZoneId
    );
    if (savedZoneState) {
      for (const hexKey of savedZoneState.exploredHexes) {
        const hex = targetZone.hexes.get(hexKey);
        if (hex) {
          hex.revealed = true;
        }
      }
    }
    
    const cachedEncounters = this.state.encounterCache.get(targetZoneId);
    
    if (cachedEncounters) {
      this.state.encounters = cachedEncounters.encounters.filter(
        enc => !savedZoneState?.clearedEncounters.includes(enc.id)
      );
      this.state.bossEncounter = cachedEncounters.bossEncounter;
    } else {
      this.state.encounters = [];
      this.state.bossEncounter = undefined;
    }
    
    this.checkGateProgress();
    this.emitEvent({
      type: 'zone_enter',
      data: { 
        zoneId: targetZoneDef.id, 
        zoneName: targetZoneDef.name,
        order: targetZoneDef.order,
        isBossZone: targetZoneDef.isBossZone
      },
      timestamp: Date.now()
    });
    
    return true;
  }
  
  findPortalAt(position: { q: number; r: number }): {
    portalId: string;
    targetZoneId: string;
    isLocked: boolean;
    unlockCondition?: string;
  } | null {
    for (const portal of this.state.currentZoneDef.portalLocations) {
      const zone = this.state.currentZone;
      
      let portalHex: { q: number; r: number } | null = null;
      
      if (portal.type === 'entrance' || portal.position === 'start') {
        const entrance = zone.entrances[0];
        if (entrance) {
          portalHex = { q: entrance.q, r: entrance.r };
        }
      } else if (portal.type === 'exit' || portal.type === 'locked' || portal.position === 'end') {
        const exit = zone.exits[0];
        if (exit) {
          portalHex = { q: exit.q, r: exit.r };
        }
      }
      
      if (portalHex && portalHex.q === position.q && portalHex.r === position.r) {
        const isLocked = this.state.portalStates.get(portal.id) === 'locked';
        return {
          portalId: portal.id,
          targetZoneId: portal.targetZoneId,
          isLocked,
          unlockCondition: portal.unlockCondition
        };
      }
    }
    
    return null;
  }
  
  exploreHex(q: number, r: number): void {
    const hex = this.state.currentZone.hexes.get(hexKey(q, r));
    if (hex && !hex.revealed) {
      hex.revealed = true;
      
      const zoneState = this.state.progress.zoneStates.find(
        z => z.zoneId === this.state.currentZoneDef.id
      );
      if (zoneState) {
        zoneState.exploredHexes.push(hexKey(q, r));
      }
    }
  }
  
  getExplorationProgress(): { explored: number; total: number; percentage: number } {
    const total = this.state.currentZone.hexes.size;
    const explored = Array.from(this.state.currentZone.hexes.values())
      .filter(h => h.revealed).length;
    
    return {
      explored,
      total,
      percentage: total > 0 ? Math.round((explored / total) * 100) : 0
    };
  }
  
  getQuestProgress(): { 
    currentZone: number; 
    totalZones: number; 
    gatesCompleted: number;
    totalGates: number;
    percentage: number;
  } {
    const totalZones = this.state.quest.zones.length;
    const currentZone = this.state.progress.currentZone + 1;
    
    const totalGates = this.state.quest.zones.reduce(
      (sum, z) => sum + z.progressionGates.length, 0
    );
    const gatesCompleted = this.state.progress.completedGates.length;
    
    let percentage = 0;
    if (totalGates > 0) {
      percentage = Math.round((gatesCompleted / totalGates) * 100);
    } else if (totalZones > 0) {
      percentage = Math.round((currentZone / totalZones) * 100);
    }
    
    return {
      currentZone,
      totalZones,
      gatesCompleted,
      totalGates,
      percentage
    };
  }
  
  restoreEncounter(zoneId:string,encounterId:string,checkpoint?:string){
    const state=this.state,def=state.quest.zones.find(z=>z.id===zoneId);
    const zone=state.allZones.get(zoneId),cache=state.encounterCache.get(zoneId);
    if(!def||!zone||!cache)throw Error("This zone is no longer available");
    if(checkpoint){
      const saved=JSON.parse(checkpoint);
      if(saved.questId!==state.quest.id||saved.progress?.currentZone!==def.order)
        throw Error("Quest checkpoint does not match this battle");
      state.progress=saved.progress;
      state.portalStates=new Map(saved.portalStates);
    }
    state.currentZone=zone;
    state.currentZoneDef=def;
    state.progress.currentZone=def.order;
    state.encounters=cache.encounters;
    state.bossEncounter=cache.bossEncounter;
    if(!this.triggerEncounterById(encounterId))throw Error("Encounter already cleared");
  }

  serialize(): string {
    return JSON.stringify({
      questId: this.state.quest.id,
      progress: this.state.progress,
      portalStates: Array.from(this.state.portalStates.entries()),
      playerLevel: this.playerLevel,
      seed: this.seed
    });
  }
  
  static deserialize(data: string, questDatabase: Map<string, QuestBlock>): QuestOrchestrator | null {
    try {
      const parsed = JSON.parse(data);
      const quest = questDatabase.get(parsed.questId);
      if (!quest) return null;
      
      const orchestrator = new QuestOrchestrator(quest, parsed.playerLevel, undefined);
      
      orchestrator.state.progress = parsed.progress;
      orchestrator.state.portalStates = new Map(parsed.portalStates);
      
      if (parsed.progress.currentZone > 0) {
        const targetZoneDef = quest.zones[parsed.progress.currentZone];
        if (targetZoneDef) {
          for (const zone of quest.zones.slice(1,parsed.progress.currentZone+1)) {
            if (!orchestrator.transitionToZone(zone.id)) return null;
          }
        }
      }
      
      return orchestrator;
    } catch (e) {
      console.error('Failed to deserialize quest state:', e);
      return null;
    }
  }
}
