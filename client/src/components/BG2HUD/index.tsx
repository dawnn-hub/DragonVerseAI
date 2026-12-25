import { LeftQuickColumn } from './LeftQuickColumn';
import { PortraitColumn } from './PortraitColumn';
import { BottomCommandBar } from './BottomCommandBar';
import type { Character } from '@shared/schema';
import type { CombatLogEntry } from '../CombatLogPanel';
import type { CombatEnemy, InlineCombatState } from '../SoloExploration';

export interface DiceRoll {
  diceType: number;
  result: number;
  modifier?: number;
  total?: number;
  label?: string;
  timestamp: number;
}

interface BG2GameHUDProps {
  character: {
    id: string;
    name: string;
    level: number;
    class: string;
    currentHp: number;
    maxHp: number;
    speed?:number;
    ac: number;
    portraitUrl?: string;
  };
  companions: Array<{
    id: string;
    name: string;
    currentHp: number;
    maxHp: number;
    ac: number;
    portraitUrl?: string;
  }>;
  combatState?: InlineCombatState | null;
  selectedTargetId?: string | null;
  combatLog?: CombatLogEntry[];
  lastDiceRoll?: DiceRoll | null;
  onRest: (type: 'short' | 'long') => void;
  onOpenInventory: () => void;
  onOpenQuestLog: () => void;
  onOpenCharacterSheet: () => void;
  onReturnToInn?: () => void;
  onAttackEnemy?: (enemy: CombatEnemy) => void;
  onEndTurn?: () => void;
  onSelectTarget?: (id: string, type: 'player' | 'companion' | 'enemy') => void;
  onCastSpell?: (spellName: string, level?: number) => void;
  onUseAbility?: (abilityName: string) => void;
  onUseItem?: (itemName: string) => void;
  onInteract?: () => void;
  onDash?: () => void;
  fullCharacter?: Character | null;
  concentrationSpell?: { name: string; duration: number } | null;
  nearbyInteractable?: { type: string; name: string } | null;
}

export function BG2GameHUD({
  character,
  companions,
  combatState,
  selectedTargetId,
  combatLog = [],
  lastDiceRoll,
  onRest,
  onOpenInventory,
  onOpenQuestLog,
  onOpenCharacterSheet,
  onReturnToInn,
  onAttackEnemy,
  onEndTurn,
  onSelectTarget,
  onCastSpell,
  onUseAbility,
  onUseItem,
  onInteract,
  onDash,
  fullCharacter,
  concentrationSpell,
  nearbyInteractable
}: BG2GameHUDProps) {
  const isInCombat = !!combatState;
  const isPlayerTurn = combatState && combatState.turnOrder[combatState.currentTurnIndex]?.type === 'player';
  const currentTurnId = combatState?.turnOrder[combatState.currentTurnIndex]?.id;
  
  const selectedEnemy = combatState?.enemies.find(e => e.id === selectedTargetId);

  const handleAttack = () => {
    if (selectedEnemy && onAttackEnemy) {
      onAttackEnemy(selectedEnemy);
    }
  };

  return (
    <div className="absolute inset-0 pointer-events-none z-40 flex flex-col">
      {/* Top section: Left column, center space, portrait column */}
      <div 
        className="flex-1 grid pointer-events-none min-h-0"
        style={{
          gridTemplateColumns: 'var(--hud-left-col) 1fr var(--hud-right-col)',
        }}
      >
        <div className="pointer-events-auto relative overflow-visible">
          <LeftQuickColumn
            onOpenInventory={onOpenInventory}
            onOpenQuestLog={onOpenQuestLog}
            onOpenCharacterSheet={onOpenCharacterSheet}
            onRest={onRest}
            onReturnToInn={onReturnToInn}
            isInCombat={isInCombat}
          />
        </div>
        
        <div />
        
        <div className="pointer-events-auto relative overflow-hidden">
          <PortraitColumn
            player={{
              id: character.id,
              name: character.name,
              currentHp: combatState?.playerCurrentHp ?? character.currentHp,
              maxHp: character.maxHp,
              ac: character.ac,
              level: character.level,
              class: character.class,
              portraitUrl: character.portraitUrl,
              conditions: combatState?.playerConditions
            }}
            companions={companions.map(c => ({
              id: c.id,
              name: c.name,
              currentHp: c.currentHp,
              maxHp: c.maxHp,
              ac: c.ac,
              portraitUrl: c.portraitUrl,
              conditions: (c as any).conditions
            }))}
            enemies={combatState?.enemies.map(e => ({
              id: e.id,
              name: e.name,
              currentHp: e.currentHp,
              maxHp: e.maxHp,
              ac: e.ac,
              portraitUrl: e.portraitUrl,
              isEnemy: true,
              conditions: e.conditions
            })) || []}
            selectedId={selectedTargetId}
            currentTurnId={currentTurnId}
            onSelectEntity={onSelectTarget}
            isInCombat={isInCombat}
            fullCharacter={fullCharacter}
          />
        </div>
      </div>
      
      {/* Bottom bar: Fixed at bottom, full width */}
      <div className="hud-bottom-h flex-shrink-0 pointer-events-auto relative">
        <BottomCommandBar
          innAreas={!!combatState?.serverPhase&&combatState?.battleEdition==="2014"}
          character={{
            id: character.id,
            name: character.name,
            currentHp: combatState?.playerCurrentHp ?? character.currentHp,
            maxHp: character.maxHp,
            ac: character.ac,
            level: character.level,
            class: character.class,
            portraitUrl: character.portraitUrl
          }}
          isInCombat={isInCombat}
          isPlayerTurn={!!isPlayerTurn}
          actionUsed={combatState?.playerActionUsed || false}
          bonusUsed={combatState?.playerBonusUsed || false}
          movementRemaining={combatState ? (character.speed ?? 30) - (combatState.playerMovementUsed || 0) : (character.speed ?? 30)}
          maxMovement={character.speed ?? 30}
          onAttack={handleAttack}
          onCastSpell={onCastSpell}
          onEndTurn={onEndTurn}
          onUseAbility={onUseAbility}
          onUseItem={onUseItem}
          onInteract={onInteract}
          onDash={onDash}
          combatLog={combatLog}
          fullCharacter={fullCharacter}
          lastDiceRoll={lastDiceRoll}
          selectedTargetId={selectedTargetId}
          concentrationSpell={concentrationSpell}
          nearbyInteractable={nearbyInteractable}
        />
      </div>
    </div>
  );
}

export { LeftQuickColumn, PortraitColumn, BottomCommandBar };
