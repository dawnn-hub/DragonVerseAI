// Spell Area of Effect (AoE) Calculation System
// Converts D&D 5E spell ranges and AoE shapes to hex grid coordinates

import { AreaOfEffectType, SpellRegistryEntry, getSpellById } from './data/spellRegistry';

export interface Position {
  q: number;
  r: number;
}

// Each hex represents 5 feet in D&D 5E
export const FEET_PER_HEX = 5;

// Convert feet to hex count
export function feetToHexes(feet: number): number {
  return Math.max(1, Math.ceil(feet / FEET_PER_HEX));
}

// Parse range string to feet (e.g., "60 feet" -> 60, "Self" -> 0, "Touch" -> 1)
export function parseRangeToFeet(range: string): number {
  if (!range) return 0;
  const lower = range.toLowerCase().trim();
  
  if (lower === 'self') return 0;
  if (lower === 'touch') return 5;
  
  // Extract number from "X feet" format
  const match = range.match(/(\d+)\s*(?:feet|ft|foot)?/i);
  if (match) {
    return parseInt(match[1], 10);
  }
  
  return 0;
}

// Parse range string to hex count
export function parseRangeToHexes(range: string): number {
  const feet = parseRangeToFeet(range);
  return feetToHexes(feet);
}

// Calculate axial hex distance
export function hexDistance(a: Position, b: Position): number {
  const dq = b.q - a.q;
  const dr = b.r - a.r;
  const ds = -dq - dr;
  return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(ds));
}

// Get all hexes within a radius (sphere/circle AoE)
export function getHexesInRadius(center: Position, radiusHexes: number): Position[] {
  const hexes: Position[] = [];
  for (let dq = -radiusHexes; dq <= radiusHexes; dq++) {
    const r1 = Math.max(-radiusHexes, -dq - radiusHexes);
    const r2 = Math.min(radiusHexes, -dq + radiusHexes);
    for (let dr = r1; dr <= r2; dr++) {
      hexes.push({ q: center.q + dq, r: center.r + dr });
    }
  }
  return hexes;
}

// Get hexes for a line from origin in a direction (for Lightning Bolt, etc.)
export function getHexesInLine(
  origin: Position,
  targetDirection: Position,
  lengthHexes: number,
  widthHexes: number = 1
): Position[] {
  const hexes: Position[] = [];
  const lineHexes = getHexLine(origin, targetDirection, lengthHexes);
  
  // For width > 1, expand each hex in the line
  if (widthHexes <= 1) {
    return lineHexes;
  }
  
  const expandRadius = Math.floor(widthHexes / 2);
  const seen = new Set<string>();
  
  for (const hex of lineHexes) {
    const expanded = getHexesInRadius(hex, expandRadius);
    for (const h of expanded) {
      const key = `${h.q},${h.r}`;
      if (!seen.has(key)) {
        seen.add(key);
        hexes.push(h);
      }
    }
  }
  
  return hexes;
}

// Draw a hex line from origin toward target for a specified length
export function getHexLine(
  origin: Position,
  target: Position,
  maxLength: number
): Position[] {
  const hexes: Position[] = [];
  
  // Calculate direction vector
  const dq = target.q - origin.q;
  const dr = target.r - origin.r;
  const distance = hexDistance(origin, target);
  
  if (distance === 0) {
    // Target is origin - extend in a default direction
    for (let i = 1; i <= maxLength; i++) {
      hexes.push({ q: origin.q + i, r: origin.r });
    }
    return hexes;
  }
  
  // Normalize and extend
  for (let i = 1; i <= maxLength; i++) {
    const t = i / distance;
    const q = Math.round(origin.q + dq * t);
    const r = Math.round(origin.r + dr * t);
    
    // Avoid duplicates
    if (hexes.length === 0 || hexes[hexes.length - 1].q !== q || hexes[hexes.length - 1].r !== r) {
      hexes.push({ q, r });
    }
  }
  
  return hexes;
}

// Get hexes in a cone originating from caster toward target
// Cones in D&D originate from the caster and spread outward
export function getHexesInCone(
  origin: Position,
  targetDirection: Position,
  lengthHexes: number
): Position[] {
  const hexes: Position[] = [];
  const seen = new Set<string>();
  
  // Calculate direction angle
  const dq = targetDirection.q - origin.q;
  const dr = targetDirection.r - origin.r;
  
  // Convert to pixel space for angle calculation
  const dx = dq * 1.5;
  const dy = dr * Math.sqrt(3) + dq * Math.sqrt(3) / 2;
  const baseAngle = Math.atan2(dy, dx);
  
  // Cone has 60 degree spread (30 degrees each side in hex terms)
  const coneSpread = Math.PI / 3; // 60 degrees
  
  // Check all hexes within range
  for (let dist = 1; dist <= lengthHexes; dist++) {
    const searchRadius = dist;
    const candidates = getHexesInRadius(origin, searchRadius);
    
    for (const hex of candidates) {
      const hexDist = hexDistance(origin, hex);
      if (hexDist !== dist) continue;
      
      const key = `${hex.q},${hex.r}`;
      if (seen.has(key)) continue;
      
      // Calculate angle to this hex
      const hdq = hex.q - origin.q;
      const hdr = hex.r - origin.r;
      const hdx = hdq * 1.5;
      const hdy = hdr * Math.sqrt(3) + hdq * Math.sqrt(3) / 2;
      const hexAngle = Math.atan2(hdy, hdx);
      
      // Check if within cone spread
      let angleDiff = hexAngle - baseAngle;
      while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
      while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
      
      // Width of cone increases with distance
      const effectiveSpread = coneSpread / 2;
      if (Math.abs(angleDiff) <= effectiveSpread) {
        seen.add(key);
        hexes.push(hex);
      }
    }
  }
  
  return hexes;
}

// Get hexes in a cube/square area centered on target
export function getHexesInCube(center: Position, sizeHexes: number): Position[] {
  // In hex grid, a "cube" is approximated as a filled hex area
  // D&D cube = square, so we use radius = size/2
  const radius = Math.max(1, Math.floor(sizeHexes / 2));
  return getHexesInRadius(center, radius);
}

// Get hexes in a cylinder (same as sphere for 2D hex map)
export function getHexesInCylinder(center: Position, radiusHexes: number): Position[] {
  return getHexesInRadius(center, radiusHexes);
}

// Main function to get all hexes affected by a spell's AoE
export interface AoEResult {
  affectedHexes: Position[];
  rangeHexes: number;
  aoeType: AreaOfEffectType | 'single';
  aoeSizeHexes: number;
}

export function calculateSpellAoE(
  spell: SpellRegistryEntry,
  casterPosition: Position,
  targetPosition: Position
): AoEResult {
  const rangeHexes = parseRangeToHexes(spell.range || '0');
  const range = spell.range || '';
  const isSelf = range.toLowerCase().trim().startsWith('self');
  
  // No AoE - single target spell
  if (!spell.areaOfEffect) {
    return {
      affectedHexes: [targetPosition],
      rangeHexes,
      aoeType: 'single',
      aoeSizeHexes: 1
    };
  }
  
  const { type, size } = spell.areaOfEffect;
  const aoeSizeHexes = feetToHexes(size);
  
  let affectedHexes: Position[] = [];
  
  switch (type) {
    case 'sphere':
      // Self-range spheres center on caster, otherwise on target
      if (isSelf) {
        affectedHexes = getHexesInRadius(casterPosition, aoeSizeHexes);
      } else {
        affectedHexes = getHexesInRadius(targetPosition, aoeSizeHexes);
      }
      break;
      
    case 'cylinder':
      // Cylinder centered on caster (if self) or target point
      if (isSelf) {
        affectedHexes = getHexesInCylinder(casterPosition, aoeSizeHexes);
      } else {
        affectedHexes = getHexesInCylinder(targetPosition, aoeSizeHexes);
      }
      break;
      
    case 'cone':
      // Cone always originates from caster toward target direction
      affectedHexes = getHexesInCone(casterPosition, targetPosition, aoeSizeHexes);
      break;
      
    case 'line':
      // Line from caster toward target, 5 feet (1 hex) wide by default
      affectedHexes = getHexesInLine(casterPosition, targetPosition, aoeSizeHexes, 1);
      break;
      
    case 'cube':
    case 'square':
      // Self-range cubes center on caster (like Thunderwave), otherwise on target
      if (isSelf) {
        affectedHexes = getHexesInCube(casterPosition, aoeSizeHexes);
      } else {
        affectedHexes = getHexesInCube(targetPosition, aoeSizeHexes);
      }
      break;
      
    default:
      affectedHexes = [targetPosition];
  }
  
  return {
    affectedHexes,
    rangeHexes,
    aoeType: type,
    aoeSizeHexes
  };
}

// Check if a spell has a "Self" range (including "Self (X-foot cone)" variants)
function isSelfRange(range: string | undefined): boolean {
  if (!range) return false;
  return range.toLowerCase().trim().startsWith('self');
}

// Get valid target hexes for a spell (hexes within casting range)
export function getSpellRangeHexes(
  spell: SpellRegistryEntry,
  casterPosition: Position,
  maxMapRadius: number = 20
): Position[] {
  const range = spell.range || '';
  
  // Self-only spells without directional AoE (radius around caster)
  if (spell.selfOnly) {
    return [casterPosition];
  }
  
  // Self-range spells - these originate from the caster
  if (isSelfRange(range)) {
    const aoe = spell.areaOfEffect;
    
    // Self-centered AoE (sphere, cube, cylinder around caster) - only caster hex is valid
    if (!aoe || aoe.type === 'sphere' || aoe.type === 'cube' || aoe.type === 'cylinder' || aoe.type === 'square') {
      return [casterPosition];
    }
    
    // Directional AoE (cone, line) - player picks direction, so show adjacent hexes as direction indicators
    if (aoe.type === 'cone' || aoe.type === 'line') {
      // For directional self spells, the "target" is really a direction
      // Return hexes in the AoE range to allow picking a direction
      const aoeSizeHexes = feetToHexes(aoe.size);
      const directionHexes = getHexesInRadius(casterPosition, aoeSizeHexes);
      // Exclude caster position - can't target yourself as direction
      return directionHexes.filter(h => h.q !== casterPosition.q || h.r !== casterPosition.r);
    }
    
    return [casterPosition];
  }
  
  // Touch spells - adjacent hexes only
  if (range.toLowerCase() === 'touch') {
    return getHexNeighbors(casterPosition);
  }
  
  // Ranged spells - parse the distance
  const rangeHexes = parseRangeToHexes(range);
  const validHexes = getHexesInRadius(casterPosition, rangeHexes);
  
  // Exclude caster position for most spells
  return validHexes.filter(h => h.q !== casterPosition.q || h.r !== casterPosition.r);
}

// Get hex neighbors (for touch spells)
function getHexNeighbors(pos: Position): Position[] {
  return [
    { q: pos.q + 1, r: pos.r },
    { q: pos.q + 1, r: pos.r - 1 },
    { q: pos.q, r: pos.r - 1 },
    { q: pos.q - 1, r: pos.r },
    { q: pos.q - 1, r: pos.r + 1 },
    { q: pos.q, r: pos.r + 1 }
  ];
}

// Check if a position is within spell range
export function isInSpellRange(
  spell: SpellRegistryEntry,
  casterPosition: Position,
  targetPosition: Position
): boolean {
  const rangeHexes = parseRangeToHexes(spell.range || '0');
  
  if (spell.selfOnly) {
    return targetPosition.q === casterPosition.q && targetPosition.r === casterPosition.r;
  }
  
  if (spell.range?.toLowerCase() === 'touch') {
    return hexDistance(casterPosition, targetPosition) <= 1;
  }
  
  return hexDistance(casterPosition, targetPosition) <= rangeHexes;
}

// Get spell by name and calculate AoE (convenience function)
export function getSpellAoEByName(
  spellName: string,
  casterPosition: Position,
  targetPosition: Position
): AoEResult | null {
  const spell = getSpellById(spellName.toLowerCase().replace(/\s+/g, '-'));
  if (!spell) return null;
  return calculateSpellAoE(spell, casterPosition, targetPosition);
}

// Visualization helpers for the renderer
export interface SpellTargetingState {
  spell: SpellRegistryEntry;
  casterPosition: Position;
  rangeHexes: Set<string>;
  hoveredHex: Position | null;
  previewAoE: Position[];
}

export function createSpellTargetingState(
  spell: SpellRegistryEntry,
  casterPosition: Position
): SpellTargetingState {
  const rangeHexList = getSpellRangeHexes(spell, casterPosition);
  const rangeHexes = new Set(rangeHexList.map(h => `${h.q},${h.r}`));
  
  return {
    spell,
    casterPosition,
    rangeHexes,
    hoveredHex: null,
    previewAoE: []
  };
}

export function updateSpellTargetingPreview(
  state: SpellTargetingState,
  hoveredHex: Position | null
): SpellTargetingState {
  if (!hoveredHex) {
    return { ...state, hoveredHex: null, previewAoE: [] };
  }
  
  const key = `${hoveredHex.q},${hoveredHex.r}`;
  if (!state.rangeHexes.has(key)) {
    return { ...state, hoveredHex, previewAoE: [] };
  }
  
  const aoeResult = calculateSpellAoE(state.spell, state.casterPosition, hoveredHex);
  
  return {
    ...state,
    hoveredHex,
    previewAoE: aoeResult.affectedHexes
  };
}
