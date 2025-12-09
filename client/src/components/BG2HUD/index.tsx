import { LeftQuickColumn } from './LeftQuickColumn';
import { PortraitColumn } from './PortraitColumn';
import { BottomCommandBar } from './BottomCommandBar';
import brassCorner from '@assets/generated_images/brass_corner_filigree_decoration.png';
import type { Character } from '@shared/schema';
import type { CombatLogEntry } from '../CombatLogPanel';
import type { CombatEnemy, InlineCombatState } from '../SoloExploration';

interface BG2GameHUDProps {
  character: {
    id: string;
    name: string;
    level: number;
    class: string;
    currentHp: number;
    maxHp: number;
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
  onRest: (type: 'short' | 'long') => void;
  onOpenInventory: () => void;
  onOpenQuestLog: () => void;
  onOpenCharacterSheet: () => void;
  onAttackEnemy?: (enemy: CombatEnemy) => void;
  onEndTurn?: () => void;
  onSelectTarget?: (id: string, type: 'player' | 'companion' | 'enemy') => void;
  onCastSpell?: (spellName: string) => void;
  fullCharacter?: Character | null;
}

function CornerDecoration({ position }: { position: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' }) {
  const rotations = {
    'top-left': 'rotate-90',
    'top-right': 'rotate-180',
    'bottom-left': '',
    'bottom-right': '-rotate-90'
  };
  
  const positions = {
    'top-left': 'top-0 left-0',
    'top-right': 'top-0 right-0',
    'bottom-left': 'bottom-0 left-0',
    'bottom-right': 'bottom-0 right-0'
  };
  
  return (
    <div className={`absolute ${positions[position]} w-16 h-16 pointer-events-none z-50`}>
      <img 
        src={brassCorner} 
        alt="" 
        className={`w-full h-full object-contain ${rotations[position]} opacity-80`}
      />
    </div>
  );
}

export function BG2GameHUD({
  character,
  companions,
  combatState,
  selectedTargetId,
  combatLog = [],
  onRest,
  onOpenInventory,
  onOpenQuestLog,
  onOpenCharacterSheet,
  onAttackEnemy,
  onEndTurn,
  onSelectTarget,
  onCastSpell,
  fullCharacter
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
    <div className="absolute inset-0 pointer-events-none z-40">
      <div 
        className="absolute inset-0 grid pointer-events-none"
        style={{
          gridTemplateColumns: '220px 1fr 260px',
          gridTemplateRows: '1fr 128px'
        }}
      >
        <div className="row-span-1 pointer-events-auto relative">
          <LeftQuickColumn
            onOpenInventory={onOpenInventory}
            onOpenQuestLog={onOpenQuestLog}
            onOpenCharacterSheet={onOpenCharacterSheet}
            onRest={onRest}
            isInCombat={isInCombat}
          />
          <CornerDecoration position="top-left" />
        </div>
        
        <div className="row-span-1" />
        
        <div className="row-span-1 pointer-events-auto relative">
          <PortraitColumn
            player={{
              id: character.id,
              name: character.name,
              currentHp: combatState?.playerCurrentHp ?? character.currentHp,
              maxHp: character.maxHp,
              ac: character.ac,
              level: character.level,
              class: character.class,
              portraitUrl: character.portraitUrl
            }}
            companions={companions.map(c => ({
              id: c.id,
              name: c.name,
              currentHp: c.currentHp,
              maxHp: c.maxHp,
              ac: c.ac,
              portraitUrl: c.portraitUrl
            }))}
            enemies={combatState?.enemies.map(e => ({
              id: e.id,
              name: e.name,
              currentHp: e.currentHp,
              maxHp: e.maxHp,
              ac: e.ac
            })) || []}
            selectedId={selectedTargetId}
            currentTurnId={currentTurnId}
            onSelectEntity={onSelectTarget}
            isInCombat={isInCombat}
            fullCharacter={fullCharacter}
          />
          <CornerDecoration position="top-right" />
        </div>
        
        <div className="col-span-3 pointer-events-auto relative">
          <BottomCommandBar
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
            movementRemaining={combatState ? 30 - (combatState.playerMovementUsed || 0) : 30}
            maxMovement={30}
            onAttack={handleAttack}
            onCastSpell={onCastSpell}
            onEndTurn={onEndTurn}
            combatLog={combatLog}
            fullCharacter={fullCharacter}
          />
          <CornerDecoration position="bottom-left" />
          <CornerDecoration position="bottom-right" />
        </div>
      </div>
    </div>
  );
}

export { LeftQuickColumn, PortraitColumn, BottomCommandBar };
