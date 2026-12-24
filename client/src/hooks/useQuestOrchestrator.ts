import { useState, useCallback, useRef, useEffect } from 'react';
import { 
  QuestOrchestrator, 
  type QuestEvent, 
  type QuestOrchestratorState 
} from '../lib/QuestOrchestrator';
import type { QuestBlock } from '@shared/questSchema';
import type { MapZone, HexCell } from '@shared/mapEngine';
import type { PlannedEncounter, PlannedBossEncounter } from '@shared/encounterPlanner';

export interface UseQuestOrchestratorResult {
  orchestrator: QuestOrchestrator | null;
  latest: () => QuestOrchestratorState | null;
  state: QuestOrchestratorState | null;
  currentZone: MapZone | null;
  encounters: PlannedEncounter[];
  bossEncounter: PlannedBossEncounter | undefined;
  eventLog: readonly QuestEvent[];
  
  initializeQuest: (quest: QuestBlock, playerLevel: number, salt?: string, levels?: number[]) => QuestOrchestrator;
  moveToHex: (q: number, r: number) => { triggered: PlannedEncounter | PlannedBossEncounter | null };
  transitionZone: (targetZoneId: string) => boolean;
  completeEncounter: (encounterId: string, success: boolean) => void;
  defeatBoss: () => void;
  collectItem: (itemId: string) => void;
  discoverLore: (loreId: string) => void;
  getPortalAt: (position: { q: number; r: number }) => ReturnType<QuestOrchestrator['findPortalAt']>;
  getExplorationProgress: () => { explored: number; total: number; percentage: number };
  getQuestProgress: () => { currentZone: number; totalZones: number; gatesCompleted: number; totalGates: number; percentage: number };
  serialize: () => string | null;
  deserialize: (data: string, questDatabase: Map<string, QuestBlock>) => boolean;
  cleanup: () => void;
  
  checkEncounterTrigger: (q: number, r: number) => PlannedEncounter | null;
  markEncounterComplete: (encounterId: string, success: boolean) => void;
  triggerEncounterById: (encounterId: string) => PlannedEncounter | null;
  usePortal: (portalId: string) => MapZone | null;
  getPortalState: (portalId: string) => { isLocked: boolean; requiredItems?: string[] } | null;
}

export function useQuestOrchestrator(
  onEvent?: (event: QuestEvent) => void
): UseQuestOrchestratorResult {
  const orchestratorRef = useRef<QuestOrchestrator | null>(null);
  const [state, setState] = useState<QuestOrchestratorState | null>(null);
  const [eventLog, setEventLog] = useState<readonly QuestEvent[]>([]);
  const eventUnsubscribeRef = useRef<(() => void) | null>(null);

  const syncState = useCallback(() => {
    if (orchestratorRef.current) {
      setState({ ...orchestratorRef.current.getState() });
      setEventLog(orchestratorRef.current.getEventLog());
    }
  }, []);

  const initializeQuest = useCallback((quest: QuestBlock, playerLevel: number, salt?: string, levels?: number[]): QuestOrchestrator => {
    if (eventUnsubscribeRef.current) {
      eventUnsubscribeRef.current();
    }

    const orchestrator = new QuestOrchestrator(quest, playerLevel, salt, levels);
    orchestratorRef.current = orchestrator;

    eventUnsubscribeRef.current = orchestrator.addEventListener((event) => {
      syncState();
      onEvent?.(event);
    });

    syncState();
    return orchestrator;
  }, [onEvent, syncState]);

  const moveToHex = useCallback((q: number, r: number): { triggered: PlannedEncounter | PlannedBossEncounter | null } => {
    if (!orchestratorRef.current) {
      return { triggered: null };
    }

    orchestratorRef.current.exploreHex(q, r);

    const encounter = orchestratorRef.current.checkEncounterTrigger({ q, r });
    if (encounter) {
      syncState();
      return { triggered: encounter };
    }

    const bossEncounter = orchestratorRef.current.checkBossEncounterTrigger({ q, r });
    if (bossEncounter) {
      syncState();
      return { triggered: bossEncounter };
    }

    syncState();
    return { triggered: null };
  }, [syncState]);

  const transitionZone = useCallback((targetZoneId: string): boolean => {
    if (!orchestratorRef.current) return false;
    
    const result = orchestratorRef.current.transitionToZone(targetZoneId);
    if (result) {
      syncState();
    }
    return result;
  }, [syncState]);

  const completeEncounter = useCallback((encounterId: string, success: boolean) => {
    if (!orchestratorRef.current) return;
    orchestratorRef.current.completeEncounter(encounterId, success);
    syncState();
  }, [syncState]);

  const defeatBoss = useCallback(() => {
    if (!orchestratorRef.current) return;
    orchestratorRef.current.defeatBoss();
    syncState();
  }, [syncState]);

  const collectItem = useCallback((itemId: string) => {
    if (!orchestratorRef.current) return;
    orchestratorRef.current.collectItem(itemId);
    syncState();
  }, [syncState]);

  const discoverLore = useCallback((loreId: string) => {
    if (!orchestratorRef.current) return;
    orchestratorRef.current.discoverLore(loreId);
    syncState();
  }, [syncState]);

  const getPortalAt = useCallback((position: { q: number; r: number }) => {
    if (!orchestratorRef.current) return null;
    return orchestratorRef.current.findPortalAt(position);
  }, []);

  const getExplorationProgress = useCallback(() => {
    if (!orchestratorRef.current) {
      return { explored: 0, total: 0, percentage: 0 };
    }
    return orchestratorRef.current.getExplorationProgress();
  }, []);

  const getQuestProgress = useCallback(() => {
    if (!orchestratorRef.current) {
      return { currentZone: 0, totalZones: 0, gatesCompleted: 0, totalGates: 0, percentage: 0 };
    }
    return orchestratorRef.current.getQuestProgress();
  }, []);

  const serialize = useCallback((): string | null => {
    if (!orchestratorRef.current) return null;
    return orchestratorRef.current.serialize();
  }, []);

  const deserialize = useCallback((data: string, questDatabase: Map<string, QuestBlock>): boolean => {
    if (eventUnsubscribeRef.current) {
      eventUnsubscribeRef.current();
    }

    const orchestrator = QuestOrchestrator.deserialize(data, questDatabase);
    if (!orchestrator) return false;

    orchestratorRef.current = orchestrator;
    
    eventUnsubscribeRef.current = orchestrator.addEventListener((event) => {
      syncState();
      onEvent?.(event);
    });

    syncState();
    return true;
  }, [onEvent, syncState]);

  const cleanup = useCallback(() => {
    if (eventUnsubscribeRef.current) {
      eventUnsubscribeRef.current();
      eventUnsubscribeRef.current = null;
    }
    orchestratorRef.current = null;
    setState(null);
    setEventLog([]);
  }, []);

  const checkEncounterTrigger = useCallback((q: number, r: number): PlannedEncounter | null => {
    if (!orchestratorRef.current) return null;
    return orchestratorRef.current.checkEncounterTrigger({ q, r });
  }, []);

  const markEncounterComplete = useCallback((encounterId: string, success: boolean) => {
    if (!orchestratorRef.current) return;
    orchestratorRef.current.completeEncounter(encounterId, success);
    syncState();
  }, [syncState]);

  const triggerEncounterById = useCallback((encounterId: string): PlannedEncounter | null => {
    if (!orchestratorRef.current) return null;
    const encounter = orchestratorRef.current.triggerEncounterById(encounterId);
    if (encounter) {
      syncState();
    }
    return encounter;
  }, [syncState]);

  const usePortalFn = useCallback((portalId: string): MapZone | null => {
    if (!orchestratorRef.current) return null;
    const state = orchestratorRef.current.getState();
    const portal = state.currentZoneDef?.portalLocations.find(p => p.id === portalId);
    if (!portal) return null;
    const success = orchestratorRef.current.transitionToZone(portal.targetZoneId);
    if (success) {
      syncState();
      return orchestratorRef.current.getState().currentZone;
    }
    return null;
  }, [syncState]);

  const getPortalState = useCallback((portalId: string): { isLocked: boolean; requiredItems?: string[] } | null => {
    if (!orchestratorRef.current) return null;
    const state = orchestratorRef.current.getState();
    const portal = state.currentZoneDef?.portalLocations.find(p => p.id === portalId);
    if (!portal) return null;
    const isLocked = portal.type === 'locked';
    return { isLocked, requiredItems: portal.unlockCondition ? [portal.unlockCondition] : undefined };
  }, []);

  useEffect(() => {
    return () => {
      if (eventUnsubscribeRef.current) {
        eventUnsubscribeRef.current();
      }
    };
  }, []);

  return {
    orchestrator: orchestratorRef.current,
    state,
    currentZone: state?.currentZone || null,
    encounters: state?.encounters || [],
    bossEncounter: state?.bossEncounter,
    eventLog,
    latest: () => orchestratorRef.current?.getState() ?? null,
    initializeQuest,
    moveToHex,
    transitionZone,
    completeEncounter,
    defeatBoss,
    collectItem,
    discoverLore,
    getPortalAt,
    getExplorationProgress,
    getQuestProgress,
    serialize,
    deserialize,
    cleanup,
    checkEncounterTrigger,
    markEncounterComplete,
    triggerEncounterById,
    usePortal: usePortalFn,
    getPortalState,
  };
}
