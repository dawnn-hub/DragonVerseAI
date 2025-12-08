export interface DamageNumber {
  id: string;
  value: number;
  type: 'damage' | 'heal' | 'critical' | 'miss' | 'block';
  damageType?: string;
  position: { x: number; y: number };
  velocity: { x: number; y: number };
  alpha: number;
  scale: number;
  age: number;
  maxAge: number;
}

export interface BloodArc {
  id: string;
  startPosition: { x: number; y: number };
  endPosition: { x: number; y: number };
  controlPoint: { x: number; y: number };
  progress: number;
  color: string;
  droplets: BloodDroplet[];
  age: number;
  maxAge: number;
}

export interface BloodDroplet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
}

export interface ConditionIcon {
  id: string;
  condition: string;
  combatantId: string;
  position: { x: number; y: number };
  iconName: string;
  color: string;
  pulsePhase: number;
  duration?: number;
  age: number;
}

export interface SpellEffect {
  id: string;
  type: 'projectile' | 'impact' | 'aura' | 'beam' | 'explosion' | 'channel' | 'summon';
  spellSchool?: 'abjuration' | 'conjuration' | 'divination' | 'enchantment' | 
               'evocation' | 'illusion' | 'necromancy' | 'transmutation';
  origin: { x: number; y: number };
  target?: { x: number; y: number };
  radius?: number;
  color: string;
  secondaryColor?: string;
  particles: SpellParticle[];
  progress: number;
  age: number;
  maxAge: number;
}

export interface SpellParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  rotation: number;
  rotationSpeed: number;
}

export interface ScreenShake {
  id: string;
  intensity: number;
  duration: number;
  frequency: number;
  age: number;
  offsetX: number;
  offsetY: number;
}

export interface ImpactFlash {
  id: string;
  position: { x: number; y: number };
  color: string;
  radius: number;
  alpha: number;
  age: number;
  maxAge: number;
}

export interface PhaseFlash {
  id: string;
  color: string;
  secondaryColor: string;
  alpha: number;
  age: number;
  maxAge: number;
  pulseCount: number;
  currentPulse: number;
}

export interface LegendaryTelegraph {
  id: string;
  position: { x: number; y: number };
  radius: number;
  color: string;
  warningText?: string;
  rotationAngle: number;
  pulsePhase: number;
  age: number;
  maxAge: number;
  pattern: 'circle' | 'cone' | 'line' | 'cross' | 'spiral';
  direction?: number;
}

export interface LairEffect {
  id: string;
  effectType: 'ground_crack' | 'pillar_rise' | 'darkness_spread' | 'elemental_surge' | 'spectral_hands' | 'arena_shake';
  positions: Array<{ x: number; y: number }>;
  color: string;
  particles: SpellParticle[];
  progress: number;
  age: number;
  maxAge: number;
  intensity: number;
}

export interface ArenaHazard {
  id: string;
  hexPositions: Array<{ q: number; r: number }>;
  hazardType: 'fire' | 'ice' | 'poison' | 'lightning' | 'necrotic' | 'radiant' | 'void';
  intensity: number;
  pulsePhase: number;
  particles: SpellParticle[];
  age: number;
  duration: number;
}

export interface BossAbilityVFX {
  id: string;
  abilityType: 'breath_weapon' | 'ground_slam' | 'teleport' | 'charge' | 'summon_circle' | 'dark_ritual' | 'energy_burst';
  origin: { x: number; y: number };
  target?: { x: number; y: number };
  direction?: number;
  coneAngle?: number;
  length?: number;
  color: string;
  secondaryColor: string;
  particles: SpellParticle[];
  progress: number;
  age: number;
  maxAge: number;
}

export interface SummonPortal {
  id: string;
  position: { x: number; y: number };
  radius: number;
  color: string;
  rotationAngle: number;
  particles: SpellParticle[];
  spawnProgress: number;
  age: number;
  maxAge: number;
}

export interface BossDialogue {
  id: string;
  position: { x: number; y: number };
  text: string;
  bossName: string;
  alpha: number;
  scale: number;
  age: number;
  maxAge: number;
}

export interface VFXState {
  damageNumbers: DamageNumber[];
  bloodArcs: BloodArc[];
  conditionIcons: ConditionIcon[];
  spellEffects: SpellEffect[];
  screenShakes: ScreenShake[];
  impactFlashes: ImpactFlash[];
  currentShakeOffset: { x: number; y: number };
  phaseFlashes: PhaseFlash[];
  legendaryTelegraphs: LegendaryTelegraph[];
  lairEffects: LairEffect[];
  arenaHazards: ArenaHazard[];
  bossAbilities: BossAbilityVFX[];
  summonPortals: SummonPortal[];
  bossDialogues: BossDialogue[];
}

export type VFXEventType = 'damage' | 'heal' | 'spell_cast' | 'condition_apply' | 
                          'condition_remove' | 'death' | 'critical_hit' | 'miss' | 'block';

export interface VFXEvent {
  type: VFXEventType;
  data: Record<string, unknown>;
}

const DAMAGE_TYPE_COLORS: Record<string, string> = {
  slashing: '#cc3333',
  piercing: '#993333',
  bludgeoning: '#663333',
  fire: '#ff6600',
  cold: '#66ccff',
  lightning: '#ffff00',
  thunder: '#9966ff',
  acid: '#66ff00',
  poison: '#00cc66',
  necrotic: '#660066',
  radiant: '#ffff99',
  force: '#ff00ff',
  psychic: '#ff66cc',
  healing: '#00ff00'
};

const CONDITION_ICONS: Record<string, { icon: string; color: string }> = {
  blinded: { icon: 'eye-off', color: '#666666' },
  charmed: { icon: 'heart', color: '#ff99cc' },
  deafened: { icon: 'volume-x', color: '#999999' },
  frightened: { icon: 'alert-triangle', color: '#ffcc00' },
  grappled: { icon: 'grip-horizontal', color: '#cc6600' },
  incapacitated: { icon: 'pause', color: '#666666' },
  invisible: { icon: 'eye', color: '#ccccff' },
  paralyzed: { icon: 'zap-off', color: '#ffff00' },
  petrified: { icon: 'box', color: '#999999' },
  poisoned: { icon: 'droplet', color: '#00cc66' },
  prone: { icon: 'arrow-down', color: '#996633' },
  restrained: { icon: 'link', color: '#cc9933' },
  stunned: { icon: 'star', color: '#ffff66' },
  unconscious: { icon: 'moon', color: '#333366' },
  exhaustion: { icon: 'battery-low', color: '#cc6600' },
  concentration: { icon: 'focus', color: '#9966ff' },
  rage: { icon: 'flame', color: '#ff3300' },
  blessed: { icon: 'sparkles', color: '#ffff99' },
  cursed: { icon: 'skull', color: '#660066' },
  hasted: { icon: 'zap', color: '#00ffff' },
  slowed: { icon: 'clock', color: '#666699' }
};

const SPELL_SCHOOL_COLORS: Record<string, { primary: string; secondary: string }> = {
  abjuration: { primary: '#ffff00', secondary: '#cccc00' },
  conjuration: { primary: '#00ffff', secondary: '#0099cc' },
  divination: { primary: '#ffffff', secondary: '#cccccc' },
  enchantment: { primary: '#ff99cc', secondary: '#cc6699' },
  evocation: { primary: '#ff6600', secondary: '#cc3300' },
  illusion: { primary: '#cc66ff', secondary: '#9933cc' },
  necromancy: { primary: '#660066', secondary: '#330033' },
  transmutation: { primary: '#00cc00', secondary: '#009900' }
};

export class VFXManager {
  private state: VFXState;
  private idCounter: number = 0;
  private lastUpdateTime: number = 0;
  
  constructor() {
    this.state = {
      damageNumbers: [],
      bloodArcs: [],
      conditionIcons: [],
      spellEffects: [],
      screenShakes: [],
      impactFlashes: [],
      currentShakeOffset: { x: 0, y: 0 },
      phaseFlashes: [],
      legendaryTelegraphs: [],
      lairEffects: [],
      arenaHazards: [],
      bossAbilities: [],
      summonPortals: [],
      bossDialogues: []
    };
    this.lastUpdateTime = Date.now();
  }
  
  private generateId(): string {
    return `vfx_${++this.idCounter}_${Date.now()}`;
  }
  
  getState(): Readonly<VFXState> {
    return this.state;
  }
  
  update(deltaMs: number): void {
    const delta = deltaMs / 1000;
    
    this.updateDamageNumbers(delta);
    this.updateBloodArcs(delta);
    this.updateConditionIcons(delta);
    this.updateSpellEffects(delta);
    this.updateScreenShakes(delta);
    this.updateImpactFlashes(delta);
    this.updatePhaseFlashes(delta);
    this.updateLegendaryTelegraphs(delta);
    this.updateLairEffects(delta);
    this.updateArenaHazards(delta);
    this.updateBossAbilities(delta);
    this.updateSummonPortals(delta);
    this.updateBossDialogues(delta);
  }
  
  private updateDamageNumbers(delta: number): void {
    for (let i = this.state.damageNumbers.length - 1; i >= 0; i--) {
      const num = this.state.damageNumbers[i];
      num.age += delta;
      
      num.position.x += num.velocity.x * delta;
      num.position.y += num.velocity.y * delta;
      
      num.velocity.y -= 50 * delta;
      
      const lifeProgress = num.age / num.maxAge;
      if (lifeProgress > 0.7) {
        num.alpha = 1 - ((lifeProgress - 0.7) / 0.3);
      }
      
      if (lifeProgress < 0.3) {
        num.scale = 1 + (0.3 - lifeProgress) * 2;
      } else {
        num.scale = 1;
      }
      
      if (num.age >= num.maxAge) {
        this.state.damageNumbers.splice(i, 1);
      }
    }
  }
  
  private updateBloodArcs(delta: number): void {
    for (let i = this.state.bloodArcs.length - 1; i >= 0; i--) {
      const arc = this.state.bloodArcs[i];
      arc.age += delta;
      arc.progress = Math.min(1, arc.age / (arc.maxAge * 0.5));
      
      for (const droplet of arc.droplets) {
        droplet.x += droplet.vx * delta;
        droplet.y += droplet.vy * delta;
        droplet.vy += 200 * delta;
        droplet.alpha -= delta * 0.5;
      }
      
      arc.droplets = arc.droplets.filter(d => d.alpha > 0);
      
      if (arc.age >= arc.maxAge) {
        this.state.bloodArcs.splice(i, 1);
      }
    }
  }
  
  private updateConditionIcons(delta: number): void {
    for (let i = this.state.conditionIcons.length - 1; i >= 0; i--) {
      const icon = this.state.conditionIcons[i];
      icon.age += delta;
      icon.pulsePhase += delta * 2;
      
      if (icon.duration !== undefined && icon.age >= icon.duration) {
        this.state.conditionIcons.splice(i, 1);
      }
    }
  }
  
  private updateSpellEffects(delta: number): void {
    for (let i = this.state.spellEffects.length - 1; i >= 0; i--) {
      const effect = this.state.spellEffects[i];
      effect.age += delta;
      effect.progress = effect.age / effect.maxAge;
      
      for (const particle of effect.particles) {
        particle.x += particle.vx * delta;
        particle.y += particle.vy * delta;
        particle.rotation += particle.rotationSpeed * delta;
        particle.alpha -= delta * (1 / effect.maxAge);
      }
      
      effect.particles = effect.particles.filter(p => p.alpha > 0);
      
      if (effect.age >= effect.maxAge) {
        this.state.spellEffects.splice(i, 1);
      }
    }
  }
  
  private updateScreenShakes(delta: number): void {
    let totalOffsetX = 0;
    let totalOffsetY = 0;
    
    for (let i = this.state.screenShakes.length - 1; i >= 0; i--) {
      const shake = this.state.screenShakes[i];
      shake.age += delta;
      
      const progress = shake.age / shake.duration;
      const decay = 1 - progress;
      const time = shake.age * shake.frequency;
      
      shake.offsetX = Math.sin(time * Math.PI * 2) * shake.intensity * decay;
      shake.offsetY = Math.cos(time * Math.PI * 2.3) * shake.intensity * decay;
      
      totalOffsetX += shake.offsetX;
      totalOffsetY += shake.offsetY;
      
      if (shake.age >= shake.duration) {
        this.state.screenShakes.splice(i, 1);
      }
    }
    
    this.state.currentShakeOffset = { x: totalOffsetX, y: totalOffsetY };
  }
  
  private updateImpactFlashes(delta: number): void {
    for (let i = this.state.impactFlashes.length - 1; i >= 0; i--) {
      const flash = this.state.impactFlashes[i];
      flash.age += delta;
      
      const progress = flash.age / flash.maxAge;
      flash.alpha = 1 - progress;
      flash.radius = flash.radius * (1 + progress * 0.5);
      
      if (flash.age >= flash.maxAge) {
        this.state.impactFlashes.splice(i, 1);
      }
    }
  }
  
  spawnDamageNumber(
    value: number,
    position: { x: number; y: number },
    type: DamageNumber['type'] = 'damage',
    damageType?: string
  ): string {
    const id = this.generateId();
    const angle = (Math.random() - 0.5) * Math.PI * 0.5;
    const speed = 80 + Math.random() * 40;
    
    this.state.damageNumbers.push({
      id,
      value,
      type,
      damageType,
      position: { ...position },
      velocity: {
        x: Math.sin(angle) * speed,
        y: -Math.cos(angle) * speed - 60
      },
      alpha: 1,
      scale: 1.5,
      age: 0,
      maxAge: 1.5
    });
    
    return id;
  }
  
  spawnBloodArc(
    start: { x: number; y: number },
    end: { x: number; y: number },
    color: string = '#880000'
  ): string {
    const id = this.generateId();
    const midX = (start.x + end.x) / 2;
    const midY = (start.y + end.y) / 2 - 50;
    
    const droplets: BloodDroplet[] = [];
    for (let i = 0; i < 8; i++) {
      droplets.push({
        x: start.x,
        y: start.y,
        vx: (end.x - start.x) * 0.5 + (Math.random() - 0.5) * 100,
        vy: -100 - Math.random() * 50,
        size: 2 + Math.random() * 3,
        alpha: 1
      });
    }
    
    this.state.bloodArcs.push({
      id,
      startPosition: { ...start },
      endPosition: { ...end },
      controlPoint: { x: midX, y: midY },
      progress: 0,
      color,
      droplets,
      age: 0,
      maxAge: 1.0
    });
    
    return id;
  }
  
  addConditionIcon(
    condition: string,
    combatantId: string,
    position: { x: number; y: number },
    duration?: number
  ): string {
    const existingIdx = this.state.conditionIcons.findIndex(
      c => c.condition === condition && c.combatantId === combatantId
    );
    if (existingIdx >= 0) {
      this.state.conditionIcons[existingIdx].age = 0;
      if (duration !== undefined) {
        this.state.conditionIcons[existingIdx].duration = duration;
      }
      return this.state.conditionIcons[existingIdx].id;
    }
    
    const id = this.generateId();
    const iconData = CONDITION_ICONS[condition.toLowerCase()] || { icon: 'circle', color: '#ffffff' };
    
    this.state.conditionIcons.push({
      id,
      condition,
      combatantId,
      position: { ...position },
      iconName: iconData.icon,
      color: iconData.color,
      pulsePhase: 0,
      duration,
      age: 0
    });
    
    return id;
  }
  
  removeConditionIcon(combatantId: string, condition: string): void {
    const idx = this.state.conditionIcons.findIndex(
      c => c.combatantId === combatantId && c.condition === condition
    );
    if (idx >= 0) {
      this.state.conditionIcons.splice(idx, 1);
    }
  }
  
  updateConditionIconPosition(combatantId: string, position: { x: number; y: number }): void {
    for (const icon of this.state.conditionIcons) {
      if (icon.combatantId === combatantId) {
        icon.position = { ...position };
      }
    }
  }
  
  spawnSpellEffect(
    type: SpellEffect['type'],
    origin: { x: number; y: number },
    target?: { x: number; y: number },
    options: {
      spellSchool?: SpellEffect['spellSchool'];
      radius?: number;
      customColor?: string;
      particleCount?: number;
      duration?: number;
    } = {}
  ): string {
    const id = this.generateId();
    const school = options.spellSchool || 'evocation';
    const colors = SPELL_SCHOOL_COLORS[school];
    const color = options.customColor || colors.primary;
    const secondaryColor = colors.secondary;
    
    const particleCount = options.particleCount || this.getDefaultParticleCount(type);
    const particles = this.createSpellParticles(type, origin, target, color, particleCount);
    
    this.state.spellEffects.push({
      id,
      type,
      spellSchool: school,
      origin: { ...origin },
      target: target ? { ...target } : undefined,
      radius: options.radius,
      color,
      secondaryColor,
      particles,
      progress: 0,
      age: 0,
      maxAge: options.duration || this.getDefaultDuration(type)
    });
    
    return id;
  }
  
  private getDefaultParticleCount(type: SpellEffect['type']): number {
    switch (type) {
      case 'projectile': return 20;
      case 'impact': return 30;
      case 'explosion': return 50;
      case 'aura': return 40;
      case 'beam': return 25;
      case 'channel': return 35;
      case 'summon': return 60;
      default: return 20;
    }
  }
  
  private getDefaultDuration(type: SpellEffect['type']): number {
    switch (type) {
      case 'projectile': return 0.5;
      case 'impact': return 0.3;
      case 'explosion': return 0.8;
      case 'aura': return 2.0;
      case 'beam': return 0.6;
      case 'channel': return 1.5;
      case 'summon': return 1.0;
      default: return 0.5;
    }
  }
  
  private createSpellParticles(
    type: SpellEffect['type'],
    origin: { x: number; y: number },
    target: { x: number; y: number } | undefined,
    color: string,
    count: number
  ): SpellParticle[] {
    const particles: SpellParticle[] = [];
    
    switch (type) {
      case 'projectile':
        if (target) {
          const dx = target.x - origin.x;
          const dy = target.y - origin.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const angle = Math.atan2(dy, dx);
          
          for (let i = 0; i < count; i++) {
            const spread = (Math.random() - 0.5) * 0.3;
            particles.push({
              x: origin.x,
              y: origin.y,
              vx: Math.cos(angle + spread) * dist * 2,
              vy: Math.sin(angle + spread) * dist * 2,
              size: 3 + Math.random() * 4,
              color,
              alpha: 1,
              rotation: Math.random() * Math.PI * 2,
              rotationSpeed: (Math.random() - 0.5) * 10
            });
          }
        }
        break;
        
      case 'explosion':
        for (let i = 0; i < count; i++) {
          const angle = (i / count) * Math.PI * 2;
          const speed = 100 + Math.random() * 150;
          particles.push({
            x: origin.x,
            y: origin.y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            size: 4 + Math.random() * 6,
            color,
            alpha: 1,
            rotation: angle,
            rotationSpeed: (Math.random() - 0.5) * 5
          });
        }
        break;
        
      case 'aura':
        for (let i = 0; i < count; i++) {
          const angle = Math.random() * Math.PI * 2;
          const radius = 20 + Math.random() * 30;
          particles.push({
            x: origin.x + Math.cos(angle) * radius,
            y: origin.y + Math.sin(angle) * radius,
            vx: Math.cos(angle + Math.PI / 2) * 30,
            vy: Math.sin(angle + Math.PI / 2) * 30 - 20,
            size: 2 + Math.random() * 3,
            color,
            alpha: 0.7,
            rotation: 0,
            rotationSpeed: 0
          });
        }
        break;
        
      case 'beam':
        if (target) {
          const dx = target.x - origin.x;
          const dy = target.y - origin.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          
          for (let i = 0; i < count; i++) {
            const t = i / count;
            const perpX = -dy / dist;
            const perpY = dx / dist;
            const offset = (Math.random() - 0.5) * 10;
            
            particles.push({
              x: origin.x + dx * t + perpX * offset,
              y: origin.y + dy * t + perpY * offset,
              vx: perpX * 20,
              vy: perpY * 20,
              size: 3 + Math.random() * 2,
              color,
              alpha: 1,
              rotation: 0,
              rotationSpeed: 0
            });
          }
        }
        break;
        
      case 'impact':
      case 'channel':
      case 'summon':
      default:
        for (let i = 0; i < count; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 50 + Math.random() * 80;
          particles.push({
            x: origin.x + (Math.random() - 0.5) * 20,
            y: origin.y + (Math.random() - 0.5) * 20,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 30,
            size: 3 + Math.random() * 4,
            color,
            alpha: 1,
            rotation: Math.random() * Math.PI * 2,
            rotationSpeed: (Math.random() - 0.5) * 8
          });
        }
        break;
    }
    
    return particles;
  }
  
  triggerScreenShake(
    intensity: number = 5,
    duration: number = 0.3,
    frequency: number = 20
  ): string {
    const id = this.generateId();
    
    this.state.screenShakes.push({
      id,
      intensity,
      duration,
      frequency,
      age: 0,
      offsetX: 0,
      offsetY: 0
    });
    
    return id;
  }
  
  spawnImpactFlash(
    position: { x: number; y: number },
    color: string = '#ffffff',
    radius: number = 30
  ): string {
    const id = this.generateId();
    
    this.state.impactFlashes.push({
      id,
      position: { ...position },
      color,
      radius,
      alpha: 1,
      age: 0,
      maxAge: 0.15
    });
    
    return id;
  }
  
  handleCombatEvent(event: VFXEvent): void {
    switch (event.type) {
      case 'damage':
        this.handleDamageEvent(event.data);
        break;
      case 'heal':
        this.handleHealEvent(event.data);
        break;
      case 'spell_cast':
        this.handleSpellCastEvent(event.data);
        break;
      case 'condition_apply':
        this.handleConditionApplyEvent(event.data);
        break;
      case 'condition_remove':
        this.handleConditionRemoveEvent(event.data);
        break;
      case 'death':
        this.handleDeathEvent(event.data);
        break;
      case 'critical_hit':
        this.handleCriticalHitEvent(event.data);
        break;
      case 'miss':
        this.handleMissEvent(event.data);
        break;
      case 'block':
        this.handleBlockEvent(event.data);
        break;
    }
  }
  
  private handleDamageEvent(data: Record<string, unknown>): void {
    const position = data.position as { x: number; y: number };
    const damage = data.damage as number;
    const damageType = data.damageType as string | undefined;
    const isCritical = data.critical as boolean | undefined;
    
    if (position && damage) {
      this.spawnDamageNumber(damage, position, isCritical ? 'critical' : 'damage', damageType);
      
      const color = damageType ? (DAMAGE_TYPE_COLORS[damageType] || '#cc3333') : '#cc3333';
      this.spawnImpactFlash(position, color, isCritical ? 50 : 30);
      
      if (isCritical) {
        this.triggerScreenShake(8, 0.4, 25);
      } else if (damage > 20) {
        this.triggerScreenShake(4, 0.2, 20);
      }
      
      const attacker = data.attackerPosition as { x: number; y: number } | undefined;
      if (attacker && damageType && ['slashing', 'piercing', 'bludgeoning'].includes(damageType)) {
        this.spawnBloodArc(attacker, position);
      }
    }
  }
  
  private handleHealEvent(data: Record<string, unknown>): void {
    const position = data.position as { x: number; y: number };
    const healing = data.healing as number;
    
    if (position && healing) {
      this.spawnDamageNumber(healing, position, 'heal');
      this.spawnSpellEffect('aura', position, undefined, {
        spellSchool: 'evocation',
        customColor: '#00ff00',
        particleCount: 20,
        duration: 0.8
      });
    }
  }
  
  private handleSpellCastEvent(data: Record<string, unknown>): void {
    const origin = data.origin as { x: number; y: number };
    const target = data.target as { x: number; y: number } | undefined;
    const spellSchool = data.spellSchool as SpellEffect['spellSchool'] | undefined;
    const effectType = data.effectType as SpellEffect['type'] | undefined;
    const aoeRadius = data.aoeRadius as number | undefined;
    
    if (origin) {
      this.spawnSpellEffect(
        effectType || 'projectile',
        origin,
        target,
        {
          spellSchool,
          radius: aoeRadius
        }
      );
    }
  }
  
  private handleConditionApplyEvent(data: Record<string, unknown>): void {
    const position = data.position as { x: number; y: number };
    const condition = data.condition as string;
    const combatantId = data.combatantId as string;
    const duration = data.duration as number | undefined;
    
    if (position && condition && combatantId) {
      this.addConditionIcon(condition, combatantId, position, duration);
    }
  }
  
  private handleConditionRemoveEvent(data: Record<string, unknown>): void {
    const condition = data.condition as string;
    const combatantId = data.combatantId as string;
    
    if (condition && combatantId) {
      this.removeConditionIcon(combatantId, condition);
    }
  }
  
  private handleDeathEvent(data: Record<string, unknown>): void {
    const position = data.position as { x: number; y: number };
    
    if (position) {
      this.spawnSpellEffect('explosion', position, undefined, {
        spellSchool: 'necromancy',
        particleCount: 40,
        duration: 1.2
      });
      this.triggerScreenShake(6, 0.5, 15);
    }
  }
  
  private handleCriticalHitEvent(data: Record<string, unknown>): void {
    const position = data.position as { x: number; y: number };
    const damage = data.damage as number;
    const damageType = data.damageType as string | undefined;
    
    if (position) {
      this.spawnDamageNumber(damage || 0, position, 'critical', damageType);
      this.spawnImpactFlash(position, '#ffff00', 60);
      this.triggerScreenShake(10, 0.5, 30);
      
      this.spawnSpellEffect('explosion', position, undefined, {
        customColor: '#ffff00',
        particleCount: 30,
        duration: 0.5
      });
    }
  }
  
  private handleMissEvent(data: Record<string, unknown>): void {
    const position = data.position as { x: number; y: number };
    
    if (position) {
      this.spawnDamageNumber(0, position, 'miss');
    }
  }
  
  private handleBlockEvent(data: Record<string, unknown>): void {
    const position = data.position as { x: number; y: number };
    
    if (position) {
      this.spawnDamageNumber(0, position, 'block');
      this.spawnImpactFlash(position, '#cccccc', 25);
    }
  }
  
  getDamageNumberColor(num: DamageNumber): string {
    switch (num.type) {
      case 'critical':
        return '#ffff00';
      case 'heal':
        return '#00ff00';
      case 'miss':
        return '#999999';
      case 'block':
        return '#6699ff';
      case 'damage':
      default:
        return num.damageType ? (DAMAGE_TYPE_COLORS[num.damageType] || '#ffffff') : '#ffffff';
    }
  }
  
  getDamageNumberText(num: DamageNumber): string {
    switch (num.type) {
      case 'miss':
        return 'MISS';
      case 'block':
        return 'BLOCKED';
      case 'critical':
        return `CRIT ${num.value}`;
      default:
        return num.value.toString();
    }
  }
  
  private updatePhaseFlashes(delta: number): void {
    for (let i = this.state.phaseFlashes.length - 1; i >= 0; i--) {
      const flash = this.state.phaseFlashes[i];
      flash.age += delta;
      
      const pulseProgress = (flash.age % 0.3) / 0.3;
      flash.alpha = Math.sin(pulseProgress * Math.PI) * 0.8;
      flash.currentPulse = Math.floor(flash.age / 0.3);
      
      if (flash.age >= flash.maxAge) {
        this.state.phaseFlashes.splice(i, 1);
      }
    }
  }
  
  private updateLegendaryTelegraphs(delta: number): void {
    for (let i = this.state.legendaryTelegraphs.length - 1; i >= 0; i--) {
      const telegraph = this.state.legendaryTelegraphs[i];
      telegraph.age += delta;
      telegraph.rotationAngle += delta * 2;
      telegraph.pulsePhase += delta * 4;
      
      if (telegraph.age >= telegraph.maxAge) {
        this.state.legendaryTelegraphs.splice(i, 1);
      }
    }
  }
  
  private updateLairEffects(delta: number): void {
    for (let i = this.state.lairEffects.length - 1; i >= 0; i--) {
      const effect = this.state.lairEffects[i];
      effect.age += delta;
      effect.progress = effect.age / effect.maxAge;
      
      for (const particle of effect.particles) {
        particle.x += particle.vx * delta;
        particle.y += particle.vy * delta;
        particle.rotation += particle.rotationSpeed * delta;
        particle.alpha -= delta * 0.5;
      }
      effect.particles = effect.particles.filter(p => p.alpha > 0);
      
      if (effect.age >= effect.maxAge) {
        this.state.lairEffects.splice(i, 1);
      }
    }
  }
  
  private updateArenaHazards(delta: number): void {
    for (let i = this.state.arenaHazards.length - 1; i >= 0; i--) {
      const hazard = this.state.arenaHazards[i];
      hazard.age += delta;
      hazard.pulsePhase += delta * 3;
      
      for (const particle of hazard.particles) {
        particle.x += particle.vx * delta;
        particle.y += particle.vy * delta;
        particle.vy -= 30 * delta;
        particle.alpha -= delta * 0.3;
      }
      hazard.particles = hazard.particles.filter(p => p.alpha > 0);
      
      if (Math.random() < delta * 5 && hazard.particles.length < 50) {
        const randomHex = hazard.hexPositions[Math.floor(Math.random() * hazard.hexPositions.length)];
        if (randomHex) {
          const baseX = randomHex.q * 40 + randomHex.r * 20;
          const baseY = randomHex.r * 35;
          hazard.particles.push(this.createHazardParticle(hazard.hazardType, baseX, baseY));
        }
      }
      
      if (hazard.duration > 0 && hazard.age >= hazard.duration) {
        this.state.arenaHazards.splice(i, 1);
      }
    }
  }
  
  private createHazardParticle(hazardType: ArenaHazard['hazardType'], x: number, y: number): SpellParticle {
    const colors: Record<ArenaHazard['hazardType'], string> = {
      fire: '#ff6600',
      ice: '#66ccff',
      poison: '#00cc66',
      lightning: '#ffff00',
      necrotic: '#660066',
      radiant: '#ffff99',
      void: '#330033'
    };
    
    return {
      x: x + (Math.random() - 0.5) * 20,
      y: y + (Math.random() - 0.5) * 20,
      vx: (Math.random() - 0.5) * 30,
      vy: -20 - Math.random() * 40,
      size: 3 + Math.random() * 4,
      color: colors[hazardType],
      alpha: 0.8,
      rotation: Math.random() * Math.PI * 2,
      rotationSpeed: (Math.random() - 0.5) * 4
    };
  }
  
  private updateBossAbilities(delta: number): void {
    for (let i = this.state.bossAbilities.length - 1; i >= 0; i--) {
      const ability = this.state.bossAbilities[i];
      ability.age += delta;
      ability.progress = ability.age / ability.maxAge;
      
      for (const particle of ability.particles) {
        particle.x += particle.vx * delta;
        particle.y += particle.vy * delta;
        particle.rotation += particle.rotationSpeed * delta;
        particle.alpha -= delta * (1 / ability.maxAge);
      }
      ability.particles = ability.particles.filter(p => p.alpha > 0);
      
      if (ability.age >= ability.maxAge) {
        this.state.bossAbilities.splice(i, 1);
      }
    }
  }
  
  private updateSummonPortals(delta: number): void {
    for (let i = this.state.summonPortals.length - 1; i >= 0; i--) {
      const portal = this.state.summonPortals[i];
      portal.age += delta;
      portal.rotationAngle += delta * 3;
      portal.spawnProgress = Math.min(1, portal.age / (portal.maxAge * 0.7));
      
      for (const particle of portal.particles) {
        const angle = Math.atan2(particle.y - portal.position.y, particle.x - portal.position.x);
        particle.vx = -Math.cos(angle) * 50;
        particle.vy = -Math.sin(angle) * 50;
        particle.x += particle.vx * delta;
        particle.y += particle.vy * delta;
        particle.rotation += particle.rotationSpeed * delta;
      }
      
      if (Math.random() < delta * 10 && portal.particles.length < 30) {
        const spawnAngle = Math.random() * Math.PI * 2;
        const spawnRadius = portal.radius * 1.5;
        portal.particles.push({
          x: portal.position.x + Math.cos(spawnAngle) * spawnRadius,
          y: portal.position.y + Math.sin(spawnAngle) * spawnRadius,
          vx: 0,
          vy: 0,
          size: 4 + Math.random() * 4,
          color: portal.color,
          alpha: 1,
          rotation: 0,
          rotationSpeed: (Math.random() - 0.5) * 6
        });
      }
      
      portal.particles = portal.particles.filter(p => {
        const dist = Math.sqrt(
          (p.x - portal.position.x) ** 2 + 
          (p.y - portal.position.y) ** 2
        );
        return dist > 5;
      });
      
      if (portal.age >= portal.maxAge) {
        this.state.summonPortals.splice(i, 1);
      }
    }
  }
  
  private updateBossDialogues(delta: number): void {
    for (let i = this.state.bossDialogues.length - 1; i >= 0; i--) {
      const dialogue = this.state.bossDialogues[i];
      dialogue.age += delta;
      
      const lifeProgress = dialogue.age / dialogue.maxAge;
      if (lifeProgress < 0.1) {
        dialogue.scale = lifeProgress / 0.1;
        dialogue.alpha = lifeProgress / 0.1;
      } else if (lifeProgress > 0.8) {
        dialogue.alpha = 1 - (lifeProgress - 0.8) / 0.2;
      } else {
        dialogue.scale = 1;
        dialogue.alpha = 1;
      }
      
      if (dialogue.age >= dialogue.maxAge) {
        this.state.bossDialogues.splice(i, 1);
      }
    }
  }
  
  spawnPhaseFlash(color: string, secondaryColor: string, pulseCount: number = 3): string {
    const id = this.generateId();
    this.state.phaseFlashes.push({
      id,
      color,
      secondaryColor,
      alpha: 0,
      age: 0,
      maxAge: pulseCount * 0.3,
      pulseCount,
      currentPulse: 0
    });
    this.triggerScreenShake(15, 1.0, 10);
    return id;
  }
  
  spawnLegendaryTelegraph(
    position: { x: number; y: number },
    radius: number,
    pattern: LegendaryTelegraph['pattern'],
    options: {
      color?: string;
      warningText?: string;
      duration?: number;
      direction?: number;
    } = {}
  ): string {
    const id = this.generateId();
    this.state.legendaryTelegraphs.push({
      id,
      position: { ...position },
      radius,
      color: options.color || '#ff0000',
      warningText: options.warningText,
      rotationAngle: 0,
      pulsePhase: 0,
      age: 0,
      maxAge: options.duration || 2.0,
      pattern,
      direction: options.direction
    });
    return id;
  }
  
  spawnLairEffect(
    effectType: LairEffect['effectType'],
    positions: Array<{ x: number; y: number }>,
    options: {
      color?: string;
      intensity?: number;
      duration?: number;
    } = {}
  ): string {
    const id = this.generateId();
    const color = options.color || '#993399';
    const particles: SpellParticle[] = [];
    
    for (const pos of positions) {
      for (let i = 0; i < 10; i++) {
        particles.push({
          x: pos.x + (Math.random() - 0.5) * 30,
          y: pos.y + (Math.random() - 0.5) * 30,
          vx: (Math.random() - 0.5) * 60,
          vy: -30 - Math.random() * 50,
          size: 4 + Math.random() * 5,
          color,
          alpha: 1,
          rotation: Math.random() * Math.PI * 2,
          rotationSpeed: (Math.random() - 0.5) * 4
        });
      }
    }
    
    this.state.lairEffects.push({
      id,
      effectType,
      positions,
      color,
      particles,
      progress: 0,
      age: 0,
      maxAge: options.duration || 2.0,
      intensity: options.intensity || 1.0
    });
    
    if (effectType === 'arena_shake' || effectType === 'ground_crack') {
      this.triggerScreenShake(12, 0.8, 15);
    }
    
    return id;
  }
  
  spawnArenaHazard(
    hexPositions: Array<{ q: number; r: number }>,
    hazardType: ArenaHazard['hazardType'],
    options: {
      intensity?: number;
      duration?: number;
    } = {}
  ): string {
    const id = this.generateId();
    const particles: SpellParticle[] = [];
    
    for (const hex of hexPositions.slice(0, 5)) {
      const baseX = hex.q * 40 + hex.r * 20;
      const baseY = hex.r * 35;
      particles.push(this.createHazardParticle(hazardType, baseX, baseY));
    }
    
    this.state.arenaHazards.push({
      id,
      hexPositions,
      hazardType,
      intensity: options.intensity || 1.0,
      pulsePhase: 0,
      particles,
      age: 0,
      duration: options.duration || 0
    });
    
    return id;
  }
  
  removeArenaHazard(id: string): void {
    const idx = this.state.arenaHazards.findIndex(h => h.id === id);
    if (idx >= 0) {
      this.state.arenaHazards.splice(idx, 1);
    }
  }
  
  spawnBossAbility(
    abilityType: BossAbilityVFX['abilityType'],
    origin: { x: number; y: number },
    options: {
      target?: { x: number; y: number };
      direction?: number;
      coneAngle?: number;
      length?: number;
      color?: string;
      secondaryColor?: string;
      duration?: number;
    } = {}
  ): string {
    const id = this.generateId();
    const color = options.color || '#ff6600';
    const secondaryColor = options.secondaryColor || '#cc3300';
    const particles = this.createBossAbilityParticles(abilityType, origin, options);
    
    this.state.bossAbilities.push({
      id,
      abilityType,
      origin: { ...origin },
      target: options.target ? { ...options.target } : undefined,
      direction: options.direction,
      coneAngle: options.coneAngle || Math.PI / 3,
      length: options.length || 150,
      color,
      secondaryColor,
      particles,
      progress: 0,
      age: 0,
      maxAge: options.duration || 1.0
    });
    
    if (abilityType === 'ground_slam' || abilityType === 'energy_burst') {
      this.triggerScreenShake(20, 0.6, 20);
    }
    
    return id;
  }
  
  private createBossAbilityParticles(
    abilityType: BossAbilityVFX['abilityType'],
    origin: { x: number; y: number },
    options: Record<string, unknown>
  ): SpellParticle[] {
    const particles: SpellParticle[] = [];
    const color = (options.color as string) || '#ff6600';
    const direction = (options.direction as number) || 0;
    const coneAngle = (options.coneAngle as number) || Math.PI / 3;
    const length = (options.length as number) || 150;
    
    switch (abilityType) {
      case 'breath_weapon':
        for (let i = 0; i < 60; i++) {
          const angle = direction + (Math.random() - 0.5) * coneAngle;
          const speed = 100 + Math.random() * 150;
          const dist = Math.random() * length;
          particles.push({
            x: origin.x + Math.cos(angle) * dist * 0.3,
            y: origin.y + Math.sin(angle) * dist * 0.3,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            size: 5 + Math.random() * 8,
            color,
            alpha: 1,
            rotation: angle,
            rotationSpeed: (Math.random() - 0.5) * 3
          });
        }
        break;
        
      case 'ground_slam':
        for (let i = 0; i < 40; i++) {
          const angle = (i / 40) * Math.PI * 2;
          const speed = 80 + Math.random() * 100;
          particles.push({
            x: origin.x,
            y: origin.y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 50,
            size: 6 + Math.random() * 6,
            color,
            alpha: 1,
            rotation: angle,
            rotationSpeed: (Math.random() - 0.5) * 5
          });
        }
        break;
        
      case 'energy_burst':
        for (let i = 0; i < 50; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 120 + Math.random() * 100;
          particles.push({
            x: origin.x,
            y: origin.y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            size: 4 + Math.random() * 5,
            color,
            alpha: 1,
            rotation: angle,
            rotationSpeed: (Math.random() - 0.5) * 8
          });
        }
        break;
        
      case 'teleport':
        for (let i = 0; i < 30; i++) {
          particles.push({
            x: origin.x + (Math.random() - 0.5) * 40,
            y: origin.y + (Math.random() - 0.5) * 40,
            vx: (Math.random() - 0.5) * 40,
            vy: -60 - Math.random() * 80,
            size: 3 + Math.random() * 4,
            color: '#9966ff',
            alpha: 1,
            rotation: 0,
            rotationSpeed: (Math.random() - 0.5) * 10
          });
        }
        break;
        
      case 'dark_ritual':
        for (let i = 0; i < 40; i++) {
          const angle = (i / 40) * Math.PI * 2;
          const radius = 50 + Math.random() * 30;
          particles.push({
            x: origin.x + Math.cos(angle) * radius,
            y: origin.y + Math.sin(angle) * radius,
            vx: Math.cos(angle + Math.PI / 2) * 30,
            vy: Math.sin(angle + Math.PI / 2) * 30 - 20,
            size: 4 + Math.random() * 4,
            color: '#660066',
            alpha: 0.9,
            rotation: angle,
            rotationSpeed: 2
          });
        }
        break;
        
      default:
        for (let i = 0; i < 30; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 60 + Math.random() * 60;
          particles.push({
            x: origin.x + (Math.random() - 0.5) * 20,
            y: origin.y + (Math.random() - 0.5) * 20,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 30,
            size: 4 + Math.random() * 4,
            color,
            alpha: 1,
            rotation: 0,
            rotationSpeed: (Math.random() - 0.5) * 5
          });
        }
    }
    
    return particles;
  }
  
  spawnSummonPortal(
    position: { x: number; y: number },
    options: {
      radius?: number;
      color?: string;
      duration?: number;
    } = {}
  ): string {
    const id = this.generateId();
    const radius = options.radius || 40;
    const color = options.color || '#9933ff';
    
    const particles: SpellParticle[] = [];
    for (let i = 0; i < 15; i++) {
      const angle = Math.random() * Math.PI * 2;
      particles.push({
        x: position.x + Math.cos(angle) * radius * 1.5,
        y: position.y + Math.sin(angle) * radius * 1.5,
        vx: 0,
        vy: 0,
        size: 5 + Math.random() * 5,
        color,
        alpha: 1,
        rotation: 0,
        rotationSpeed: (Math.random() - 0.5) * 4
      });
    }
    
    this.state.summonPortals.push({
      id,
      position: { ...position },
      radius,
      color,
      rotationAngle: 0,
      particles,
      spawnProgress: 0,
      age: 0,
      maxAge: options.duration || 2.0
    });
    
    return id;
  }
  
  spawnBossDialogue(
    position: { x: number; y: number },
    text: string,
    bossName: string,
    duration: number = 3.0
  ): string {
    const id = this.generateId();
    this.state.bossDialogues.push({
      id,
      position: { ...position },
      text,
      bossName,
      alpha: 0,
      scale: 0,
      age: 0,
      maxAge: duration
    });
    return id;
  }
  
  clear(): void {
    this.state = {
      damageNumbers: [],
      bloodArcs: [],
      conditionIcons: [],
      spellEffects: [],
      screenShakes: [],
      impactFlashes: [],
      currentShakeOffset: { x: 0, y: 0 },
      phaseFlashes: [],
      legendaryTelegraphs: [],
      lairEffects: [],
      arenaHazards: [],
      bossAbilities: [],
      summonPortals: [],
      bossDialogues: []
    };
  }
}
