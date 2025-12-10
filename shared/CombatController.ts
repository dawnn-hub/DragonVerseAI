import { PREPARED_SPELLS_BY_CLASS, NPC_CLASS_TEMPLATES, getScaledAbilityScores, getClassResources, getAttackCount } from './npcCompanions';
import { getSpellSlots } from './spellcasting';
import { MONSTER_REGISTRY } from './monsterRegistry';

export type ActorType = 'player' | 'companion' | 'enemy';
export type CombatPhase = 'idle' | 'starting' | 'player_turn' | 'ai_turn' | 'ending' | 'victory' | 'defeat';

export interface Position { q: number; r: number }

export interface Attack {
  name: string;
  damage: string;
  toHit: number;
  range: { type: 'melee' | 'ranged'; normal: number; long?: number };
  damageType?: string;
}

export interface SpellSlot { max: number; used: number }

export interface CombatActor {
  id: string;
  type: ActorType;
  name: string;
  position: Position;
  initiative: number;
  maxHp: number;
  currentHp: number;
  temporaryHp: number;
  ac: number;
  speed: number;
  abilityScores: { str: number; dex: number; con: number; int: number; wis: number; cha: number };
  attacks: Attack[];
  isActive: boolean;
  isUnconscious: boolean;
  deathSaves: { successes: number; failures: number; stable: boolean };
  actionUsed: boolean;
  bonusActionUsed: boolean;
  movementRemaining: number;
  spellSlots: Record<string, SpellSlot>;
  preparedSpells: string[];
  knownCantrips: string[];
  classResources: Record<string, number>;
  class?: string;
  level?: number;
  role?: string;
  portrait?: string;
  cr?: number;
  isBoss?: boolean;
}

export type EventType = 
  | 'combat_start' | 'round_start' | 'turn_start' | 'turn_end' | 'round_end'
  | 'action_start' | 'action_complete' | 'move' | 'attack' | 'spell' | 'heal'
  | 'damage' | 'defeat' | 'victory' | 'defeat_all' | 'death_save';

export interface CombatEvent {
  type: EventType;
  actorId?: string;
  targetId?: string;
  data?: Record<string, unknown>;
  message: string;
}

export type EventHandler = (event: CombatEvent) => void;

function rollD20(): number {
  return Math.floor(Math.random() * 20) + 1;
}

function rollDice(str: string): number {
  const match = str.match(/(\d+)d(\d+)([+-]\d+)?/);
  if (!match) return parseInt(str) || 0;
  const [, count, sides, mod] = match;
  let total = 0;
  for (let i = 0; i < parseInt(count); i++) {
    total += Math.floor(Math.random() * parseInt(sides)) + 1;
  }
  return total + (mod ? parseInt(mod) : 0);
}

function getAbilityMod(score: number): number {
  return Math.floor((score - 10) / 2);
}

function hexDist(a: Position, b: Position): number {
  const dx = b.q - a.q;
  const dy = b.r - a.r;
  return Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dx + dy));
}

function hexNeighbors(p: Position): Position[] {
  return [
    { q: p.q + 1, r: p.r }, { q: p.q - 1, r: p.r },
    { q: p.q, r: p.r + 1 }, { q: p.q, r: p.r - 1 },
    { q: p.q + 1, r: p.r - 1 }, { q: p.q - 1, r: p.r + 1 }
  ];
}

export class CombatController {
  private actors: CombatActor[] = [];
  private turnOrder: string[] = [];
  private currentIndex: number = 0;
  private round: number = 1;
  private phase: CombatPhase = 'idle';
  private handlers: EventHandler[] = [];
  private log: string[] = [];
  private processing: boolean = false;
  private actionDelay: number = 600;
  private combatOrigin: Position = { q: 0, r: 0 };
  private terrainBlocks: Set<string> = new Set();
  
  subscribe(handler: EventHandler): () => void {
    this.handlers.push(handler);
    return () => { this.handlers = this.handlers.filter(h => h !== handler); };
  }
  
  private emit(event: CombatEvent): void {
    this.handlers.forEach(h => h(event));
  }
  
  private addLog(msg: string): void {
    this.log.push(msg);
  }
  
  getState() {
    return {
      actors: this.actors,
      turnOrder: this.turnOrder,
      currentIndex: this.currentIndex,
      currentActorId: this.turnOrder[this.currentIndex],
      round: this.round,
      phase: this.phase,
      log: this.log,
      isPlayerTurn: this.phase === 'player_turn',
      isComplete: this.phase === 'victory' || this.phase === 'defeat',
    };
  }
  
  getActor(id: string): CombatActor | undefined {
    return this.actors.find(a => a.id === id);
  }
  
  getActorsByType(type: ActorType): CombatActor[] {
    return this.actors.filter(a => a.type === type && a.isActive);
  }
  
  getCurrentActor(): CombatActor | undefined {
    return this.actors.find(a => a.id === this.turnOrder[this.currentIndex]);
  }
  
  isPlayerTurn(): boolean {
    return this.phase === 'player_turn';
  }
  
  start(
    player: { id: string; name: string; position: Position; maxHp: number; currentHp: number; ac: number; speed: number; abilityScores: CombatActor['abilityScores']; attacks: Attack[]; class: string; level: number; spellSlots: Record<string, SpellSlot>; preparedSpells: string[]; knownCantrips: string[] },
    companions: { id: string; name: string; class: string; level: number; position: Position; portrait?: string }[],
    enemies: { id: string; name: string; templateId?: string; position: Position; cr: number; isBoss?: boolean }[],
    origin: Position,
    terrain: Set<string> = new Set()
  ): void {
    this.actors = [];
    this.log = [];
    this.combatOrigin = origin;
    this.terrainBlocks = terrain;
    
    const pInit = rollD20() + getAbilityMod(player.abilityScores.dex);
    this.actors.push({
      ...player,
      type: 'player',
      initiative: pInit,
      temporaryHp: 0,
      isActive: true,
      isUnconscious: false,
      deathSaves: { successes: 0, failures: 0, stable: false },
      actionUsed: false,
      bonusActionUsed: false,
      movementRemaining: player.speed,
      classResources: {},
    });
    
    for (const c of companions) {
      const template = NPC_CLASS_TEMPLATES[c.class.toLowerCase()];
      if (!template) continue;
      
      const stats = getScaledAbilityScores(template.baseStats, template.primaryAbility, c.level);
      const init = rollD20() + getAbilityMod(stats.dex);
      const conMod = getAbilityMod(stats.con);
      const maxHp = template.hitDie + Math.floor((template.hitDie / 2 + 1 + conMod) * (c.level - 1));
      const profBonus = Math.floor((c.level - 1) / 4) + 2;
      const primaryMod = getAbilityMod(stats[template.primaryAbility]);
      
      const attacks = this.buildAttacks(c.class.toLowerCase(), primaryMod, profBonus, c.level);
      const { spells, cantrips } = this.getSpellsForClass(c.class.toLowerCase(), c.level);
      const slots = getSpellSlots(c.class.toLowerCase(), c.level);
      const spellSlots: Record<string, SpellSlot> = {};
      Object.entries(slots).forEach(([l, m]) => { spellSlots[l] = { max: m, used: 0 }; });
      
      this.actors.push({
        id: c.id,
        type: 'companion',
        name: c.name,
        position: c.position,
        initiative: init,
        maxHp,
        currentHp: maxHp,
        temporaryHp: 0,
        ac: this.getAC(c.class.toLowerCase(), c.level),
        speed: template.baseSpeed,
        abilityScores: stats,
        attacks,
        isActive: true,
        isUnconscious: false,
        deathSaves: { successes: 0, failures: 0, stable: false },
        actionUsed: false,
        bonusActionUsed: false,
        movementRemaining: template.baseSpeed,
        spellSlots,
        preparedSpells: spells,
        knownCantrips: cantrips,
        classResources: getClassResources(c.class.toLowerCase(), c.level) as Record<string, number>,
        class: c.class,
        level: c.level,
        role: template.role,
        portrait: c.portrait,
      });
    }
    
    for (const e of enemies) {
      const tid = e.templateId || e.name.toLowerCase().replace(/\s+/g, '_');
      const reg = MONSTER_REGISTRY[tid];
      const init = rollD20() + (reg ? getAbilityMod(reg.abilityScores.dex) : 1);
      const hp = reg?.hitPoints || (10 + e.cr * 15);
      const ac = reg?.armorClass || (10 + Math.min(e.cr, 5));
      const regSpeed = reg?.speed;
      const speed = typeof regSpeed === 'number' ? regSpeed : (typeof regSpeed === 'object' && regSpeed?.walk ? regSpeed.walk : 30);
      const attacks: Attack[] = reg?.attacks?.map(a => ({
        name: a.name, damage: a.damage, toHit: a.toHit,
        range: { type: (a.range?.type === 'thrown' ? 'ranged' : a.range?.type || 'melee') as 'melee' | 'ranged', normal: a.range?.normal || 5, long: a.range?.long }, damageType: a.damageType,
      })) || [{ name: 'Attack', damage: `1d6+${Math.floor(e.cr / 2)}`, toHit: 4 + Math.floor(e.cr / 2), range: { type: 'melee' as const, normal: 5 } }];
      
      this.actors.push({
        id: e.id,
        type: 'enemy',
        name: e.name,
        position: e.position,
        initiative: init,
        maxHp: hp,
        currentHp: hp,
        temporaryHp: 0,
        ac,
        speed: speed as number,
        abilityScores: reg?.abilityScores || { str: 14, dex: 12, con: 14, int: 6, wis: 10, cha: 6 },
        attacks,
        isActive: true,
        isUnconscious: false,
        deathSaves: { successes: 0, failures: 0, stable: false },
        actionUsed: false,
        bonusActionUsed: false,
        movementRemaining: speed as number,
        spellSlots: {},
        preparedSpells: [],
        knownCantrips: [],
        classResources: {},
        cr: e.cr,
        isBoss: e.isBoss,
      });
    }
    
    this.turnOrder = [...this.actors].sort((a, b) => b.initiative - a.initiative).map(a => a.id);
    this.currentIndex = 0;
    this.round = 1;
    this.phase = 'starting';
    
    this.emit({ type: 'combat_start', message: 'Combat begins!' });
    this.addLog('=== Combat Begins ===');
    this.turnOrder.forEach((id, i) => {
      const a = this.getActor(id)!;
      this.addLog(`${i + 1}. ${a.name} (${a.initiative})`);
    });
    
    this.startNextTurn();
  }
  
  private buildAttacks(cls: string, mod: number, prof: number, lvl: number): Attack[] {
    const cd = lvl >= 17 ? 4 : lvl >= 11 ? 3 : lvl >= 5 ? 2 : 1;
    switch (cls) {
      case 'fighter': return [
        { name: 'Longsword', damage: `1d8+${mod}`, toHit: mod + prof, range: { type: 'melee', normal: 5 } },
        { name: 'Javelin', damage: `1d6+${mod}`, toHit: mod + prof, range: { type: 'ranged', normal: 30, long: 120 } },
      ];
      case 'ranger': return [
        { name: 'Longbow', damage: `1d8+${mod}`, toHit: mod + prof, range: { type: 'ranged', normal: 150, long: 600 } },
        { name: 'Shortsword', damage: `1d6+${mod}`, toHit: mod + prof, range: { type: 'melee', normal: 5 } },
      ];
      case 'rogue': return [
        { name: 'Rapier', damage: `1d8+${mod}`, toHit: mod + prof, range: { type: 'melee', normal: 5 } },
        { name: 'Shortbow', damage: `1d6+${mod}`, toHit: mod + prof, range: { type: 'ranged', normal: 80, long: 320 } },
      ];
      case 'wizard': return [
        { name: 'Fire Bolt', damage: `${cd}d10`, toHit: mod + prof, range: { type: 'ranged', normal: 120 } },
      ];
      case 'cleric': return [
        { name: 'Sacred Flame', damage: `${cd}d8`, toHit: mod + prof, range: { type: 'ranged', normal: 60 } },
        { name: 'Mace', damage: `1d6+${Math.floor(mod / 2)}`, toHit: Math.floor(mod / 2) + prof, range: { type: 'melee', normal: 5 } },
      ];
      case 'paladin': return [
        { name: 'Longsword', damage: `1d8+${mod}`, toHit: mod + prof, range: { type: 'melee', normal: 5 } },
      ];
      default: return [
        { name: 'Attack', damage: `1d6+${mod}`, toHit: mod + prof, range: { type: 'melee', normal: 5 } },
      ];
    }
  }
  
  private getAC(cls: string, lvl: number): number {
    const t = Math.floor(lvl / 5);
    switch (cls) {
      case 'fighter': case 'paladin': return 16 + t;
      case 'cleric': return 15 + t;
      case 'ranger': case 'rogue': return 14 + t;
      case 'wizard': return 12 + Math.floor(t / 2);
      default: return 13 + t;
    }
  }
  
  private getSpellsForClass(cls: string, lvl: number): { spells: string[]; cantrips: string[] } {
    const data = PREPARED_SPELLS_BY_CLASS[cls];
    if (!data) return { spells: [], cantrips: [] };
    const l = Object.keys(data).map(Number).filter(x => x <= lvl).sort((a, b) => b - a)[0] || 1;
    const s = data[l];
    return s ? { spells: s.spells, cantrips: s.cantrips } : { spells: [], cantrips: [] };
  }
  
  private async delay(ms: number): Promise<void> {
    return new Promise(r => setTimeout(r, ms));
  }
  
  private startNextTurn(): void {
    if (this.checkEnd()) return;
    
    while (this.currentIndex < this.turnOrder.length) {
      const actor = this.getCurrentActor();
      if (actor && actor.isActive && !actor.isUnconscious) break;
      if (actor && actor.isUnconscious && actor.type !== 'enemy') {
        this.handleDeathSave(actor);
      }
      this.currentIndex++;
    }
    
    if (this.currentIndex >= this.turnOrder.length) {
      this.endRound();
      return;
    }
    
    const actor = this.getCurrentActor()!;
    actor.actionUsed = false;
    actor.bonusActionUsed = false;
    actor.movementRemaining = actor.speed;
    
    this.phase = actor.type === 'player' ? 'player_turn' : 'ai_turn';
    this.emit({ type: 'turn_start', actorId: actor.id, message: `${actor.name}'s turn`, data: { actorType: actor.type } });
    this.addLog(`--- ${actor.name}'s Turn ---`);
    
    if (actor.type === 'companion') {
      this.executeCompanionTurn(actor);
    } else if (actor.type === 'enemy') {
      this.executeEnemyTurn(actor);
    }
  }
  
  private handleDeathSave(actor: CombatActor): void {
    if (actor.deathSaves.stable) {
      this.addLog(`${actor.name} is stable but unconscious.`);
      return;
    }
    
    const roll = rollD20();
    let msg: string;
    
    if (roll === 20) {
      actor.deathSaves = { successes: 0, failures: 0, stable: false };
      actor.isUnconscious = false;
      actor.currentHp = 1;
      msg = `${actor.name} rolls 20! Regains 1 HP and consciousness!`;
    } else if (roll === 1) {
      actor.deathSaves.failures += 2;
      msg = `${actor.name} rolls 1! Two death save failures!`;
    } else if (roll >= 10) {
      actor.deathSaves.successes++;
      msg = `${actor.name} rolls ${roll}. Success (${actor.deathSaves.successes}/3).`;
    } else {
      actor.deathSaves.failures++;
      msg = `${actor.name} rolls ${roll}. Failure (${actor.deathSaves.failures}/3).`;
    }
    
    this.addLog(msg);
    this.emit({ type: 'death_save', actorId: actor.id, message: msg });
    
    if (actor.deathSaves.successes >= 3) {
      actor.deathSaves.stable = true;
      this.addLog(`${actor.name} is now stable!`);
    } else if (actor.deathSaves.failures >= 3) {
      actor.isActive = false;
      this.addLog(`${actor.name} has died!`);
      this.emit({ type: 'defeat', actorId: actor.id, message: `${actor.name} has died!` });
    }
  }
  
  private async executeCompanionTurn(actor: CombatActor): Promise<void> {
    this.processing = true;
    
    const enemies = this.getActorsByType('enemy');
    const allies = [...this.getActorsByType('player'), ...this.getActorsByType('companion').filter(c => c.id !== actor.id)];
    const cls = actor.class?.toLowerCase() || '';
    
    const woundedAlly = allies.filter(a => a.currentHp < a.maxHp * 0.5 && !a.isUnconscious).sort((a, b) => (a.currentHp / a.maxHp) - (b.currentHp / b.maxHp))[0];
    const unconsciousAlly = allies.find(a => a.isUnconscious && a.isActive);
    
    if ((cls === 'cleric' || actor.role === 'healer') && (unconsciousAlly || woundedAlly)) {
      const hasSlot = Object.values(actor.spellSlots).some(s => s.max > s.used);
      if (unconsciousAlly && actor.preparedSpells.includes('Healing Word') && hasSlot) {
        await this.delay(this.actionDelay);
        await this.castHealingSpell(actor, unconsciousAlly, 'Healing Word', true);
      } else if (woundedAlly && actor.preparedSpells.includes('Cure Wounds') && hasSlot && hexDist(actor.position, woundedAlly.position) <= 1) {
        await this.delay(this.actionDelay);
        await this.castHealingSpell(actor, woundedAlly, 'Cure Wounds', false);
        this.processing = false;
        this.endTurn();
        return;
      }
    }
    
    if (enemies.length === 0) {
      this.processing = false;
      this.endTurn();
      return;
    }
    
    const target = this.findBestTarget(actor, enemies);
    const dist = hexDist(actor.position, target.position);
    const melee = actor.attacks.find(a => a.range.type === 'melee');
    const ranged = actor.attacks.find(a => a.range.type === 'ranged');
    
    if (melee && dist > 1) {
      await this.delay(this.actionDelay);
      const newPos = this.moveToward(actor, target.position, 1);
      if (newPos.q !== actor.position.q || newPos.r !== actor.position.r) {
        this.applyMove(actor, newPos);
      }
    }
    
    const newDist = hexDist(actor.position, target.position);
    const attack = (newDist <= 1 && melee) ? melee : (ranged && newDist <= ranged.range.normal / 5) ? ranged : null;
    
    if (attack && !actor.actionUsed) {
      await this.delay(this.actionDelay);
      await this.executeAttack(actor, target, attack);
    }
    
    this.processing = false;
    this.endTurn();
  }
  
  private async executeEnemyTurn(actor: CombatActor): Promise<void> {
    this.processing = true;
    
    const targets = [...this.getActorsByType('player').filter(p => !p.isUnconscious), ...this.getActorsByType('companion').filter(c => !c.isUnconscious)];
    if (targets.length === 0) {
      this.processing = false;
      this.endTurn();
      return;
    }
    
    const target = this.findBestTarget(actor, targets);
    const dist = hexDist(actor.position, target.position);
    const melee = actor.attacks.find(a => a.range.type === 'melee');
    const ranged = actor.attacks.find(a => a.range.type === 'ranged');
    
    if (melee && dist > 1) {
      await this.delay(this.actionDelay);
      const newPos = this.moveToward(actor, target.position, 1);
      if (newPos.q !== actor.position.q || newPos.r !== actor.position.r) {
        this.applyMove(actor, newPos);
      }
    }
    
    const newDist = hexDist(actor.position, target.position);
    const attack = (newDist <= 1 && melee) ? melee : (ranged && newDist <= ranged.range.normal / 5) ? ranged : null;
    
    if (attack && !actor.actionUsed) {
      await this.delay(this.actionDelay);
      await this.executeAttack(actor, target, attack);
    }
    
    this.processing = false;
    this.endTurn();
  }
  
  private findBestTarget(attacker: CombatActor, targets: CombatActor[]): CombatActor {
    return targets.map(t => ({
      target: t,
      score: 100 - hexDist(attacker.position, t.position) * 10 + (1 - t.currentHp / t.maxHp) * 30 + (t.type === 'player' ? 15 : 0)
    })).sort((a, b) => b.score - a.score)[0].target;
  }
  
  private moveToward(actor: CombatActor, target: Position, desiredDist: number): Position {
    const maxHex = Math.floor(actor.movementRemaining / 5);
    if (maxHex <= 0) return actor.position;
    
    const occupied = new Set(this.actors.filter(a => a.isActive && a.id !== actor.id).map(a => `${a.position.q},${a.position.r}`));
    let pos = { ...actor.position };
    let moved = 0;
    
    while (moved < maxHex && hexDist(pos, target) > desiredDist) {
      const neighbors = hexNeighbors(pos);
      let best: Position | null = null;
      let bestD = hexDist(pos, target);
      
      for (const n of neighbors) {
        if (occupied.has(`${n.q},${n.r}`)) continue;
        if (this.terrainBlocks.has(`${n.q},${n.r}`)) continue;
        const d = hexDist(n, target);
        if (d < bestD) { best = n; bestD = d; }
      }
      
      if (!best) break;
      occupied.delete(`${pos.q},${pos.r}`);
      pos = best;
      occupied.add(`${pos.q},${pos.r}`);
      moved++;
    }
    
    return pos;
  }
  
  private applyMove(actor: CombatActor, newPos: Position): void {
    const cost = hexDist(actor.position, newPos) * 5;
    const oldPos = { ...actor.position };
    actor.position = newPos;
    actor.movementRemaining -= cost;
    
    this.emit({ type: 'move', actorId: actor.id, data: { from: oldPos, to: newPos }, message: `${actor.name} moves.` });
    this.addLog(`${actor.name} moves.`);
  }
  
  private async executeAttack(attacker: CombatActor, target: CombatActor, attack: Attack): Promise<void> {
    const roll = rollD20();
    const crit = roll === 20;
    const miss = roll === 1;
    const total = roll + attack.toHit;
    const hit = crit || (!miss && total >= target.ac);
    
    this.emit({ type: 'action_start', actorId: attacker.id, targetId: target.id, message: `${attacker.name} attacks ${target.name}!` });
    
    if (!hit) {
      attacker.actionUsed = true;
      const msg = `${attacker.name}'s ${attack.name} misses ${target.name}! (${total} vs AC ${target.ac})`;
      this.addLog(msg);
      this.emit({ type: 'attack', actorId: attacker.id, targetId: target.id, message: msg, data: { hit: false, roll: total } });
      return;
    }
    
    let dmg = rollDice(attack.damage);
    if (crit) dmg += rollDice(attack.damage);
    
    const oldHp = target.currentHp;
    target.currentHp = Math.max(0, target.currentHp - dmg);
    attacker.actionUsed = true;
    
    const msg = crit ? `CRITICAL! ${attacker.name} hits ${target.name} for ${dmg}!` : `${attacker.name} hits ${target.name} for ${dmg}! (${total} vs AC ${target.ac})`;
    this.addLog(msg);
    this.emit({ type: 'attack', actorId: attacker.id, targetId: target.id, message: msg, data: { hit: true, crit, damage: dmg, roll: total } });
    this.emit({ type: 'damage', actorId: target.id, message: `${target.name} takes ${dmg} damage.`, data: { oldHp, newHp: target.currentHp, damage: dmg } });
    
    if (target.currentHp <= 0) {
      if (target.type === 'enemy') {
        target.isActive = false;
        this.addLog(`${target.name} is defeated!`);
        this.emit({ type: 'defeat', actorId: target.id, message: `${target.name} is defeated!` });
      } else {
        target.isUnconscious = true;
        this.addLog(`${target.name} falls unconscious!`);
      }
    }
  }
  
  private async castHealingSpell(caster: CombatActor, target: CombatActor, spell: string, isBonus: boolean): Promise<void> {
    const slot = Object.entries(caster.spellSlots).find(([, s]) => s.max > s.used);
    if (!slot) return;
    
    slot[1].used++;
    if (isBonus) caster.bonusActionUsed = true; else caster.actionUsed = true;
    
    const wisMod = getAbilityMod(caster.abilityScores.wis);
    const dice = spell === 'Healing Word' ? '1d4' : '1d8';
    const heal = rollDice(dice) + wisMod;
    
    const oldHp = target.currentHp;
    target.currentHp = Math.min(target.maxHp, target.currentHp + heal);
    
    if (target.isUnconscious && target.currentHp > 0) {
      target.isUnconscious = false;
      target.deathSaves = { successes: 0, failures: 0, stable: false };
    }
    
    const msg = `${caster.name} casts ${spell} on ${target.name}, healing ${heal} HP!`;
    this.addLog(msg);
    this.emit({ type: 'heal', actorId: caster.id, targetId: target.id, message: msg, data: { oldHp, newHp: target.currentHp, heal } });
  }
  
  private endTurn(): void {
    const actor = this.getCurrentActor();
    if (actor) {
      this.emit({ type: 'turn_end', actorId: actor.id, message: `${actor.name}'s turn ends.` });
    }
    
    this.currentIndex++;
    
    if (this.checkEnd()) return;
    
    if (this.currentIndex >= this.turnOrder.length) {
      this.endRound();
    } else {
      this.startNextTurn();
    }
  }
  
  private endRound(): void {
    this.emit({ type: 'round_end', message: `Round ${this.round} ends.`, data: { round: this.round } });
    this.round++;
    this.currentIndex = 0;
    this.emit({ type: 'round_start', message: `Round ${this.round} begins.`, data: { round: this.round } });
    this.addLog(`=== Round ${this.round} ===`);
    this.startNextTurn();
  }
  
  private checkEnd(): boolean {
    const enemies = this.getActorsByType('enemy');
    const allies = [...this.getActorsByType('player').filter(p => !p.isUnconscious && p.isActive), ...this.getActorsByType('companion').filter(c => !c.isUnconscious && c.isActive)];
    const player = this.actors.find(a => a.type === 'player');
    
    if (enemies.length === 0) {
      this.phase = 'victory';
      this.emit({ type: 'victory', message: 'Victory!' });
      this.addLog('=== Victory! ===');
      return true;
    }
    
    if (allies.length === 0 || (player && player.deathSaves.failures >= 3)) {
      this.phase = 'defeat';
      this.emit({ type: 'defeat_all', message: 'Defeat!' });
      this.addLog('=== Defeat! ===');
      return true;
    }
    
    return false;
  }
  
  playerAttack(targetId: string, attackIndex: number = 0): void {
    if (!this.isPlayerTurn()) return;
    const player = this.getCurrentActor();
    const target = this.getActor(targetId);
    if (!player || !target || player.actionUsed) return;
    
    const attack = player.attacks[attackIndex];
    if (!attack) return;
    
    this.executeAttack(player, target, attack).then(() => {
      if (this.checkEnd()) return;
    });
  }
  
  playerMove(targetPos: Position): void {
    if (!this.isPlayerTurn()) return;
    const player = this.getCurrentActor();
    if (!player) return;
    
    const dist = hexDist(player.position, targetPos);
    if (dist * 5 > player.movementRemaining) return;
    
    this.applyMove(player, targetPos);
  }
  
  playerEndTurn(): void {
    if (!this.isPlayerTurn()) return;
    this.endTurn();
  }
  
  getOccupancy(): Map<string, string> {
    const m = new Map<string, string>();
    this.actors.filter(a => a.isActive).forEach(a => m.set(`${a.position.q},${a.position.r}`, a.id));
    return m;
  }
  
  cleanup(): void {
    this.actors = [];
    this.turnOrder = [];
    this.handlers = [];
    this.log = [];
    this.phase = 'idle';
  }
}

export const combatController = new CombatController();
