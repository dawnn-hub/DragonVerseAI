export interface CraftingOutcome {
  type: 'critical_failure' | 'failure' | 'success' | 'critical_success';
  progressGp: number;
  materialLossPercent: number;
  damage?: number;
  complication?: CraftingComplication;
  bonusEffect?: string;
}

export interface CraftingComplication {
  type: string;
  name: string;
  description: string;
  effect: string;
  duration?: number;
}

export interface ProfessionAction {
  id: string;
  name: string;
  description: string;
  effect: string;
  dcModifier?: number;
  progressModifier?: number;
  materialCost?: number;
  cooldownHours?: number;
}

export const PROFESSION_ACTIONS: Record<string, ProfessionAction[]> = {
  alchemist: [
    { id: 'mix-reagent', name: 'Mix Reagent', description: 'Select a base acid or poison to mix', effect: 'Choose output type', dcModifier: 0 },
    { id: 'distill', name: 'Distill', description: 'Accelerates magical brews', effect: '+2 gp progress on success', progressModifier: 2 },
    { id: 'test-vial', name: 'Test Vial', description: 'Insight DC 12 to preview outcome', effect: 'See next roll result tier' },
  ],
  brewer: [
    { id: 'ferment-batch', name: 'Ferment Batch', description: 'Sets aging timer for quality', effect: '+1d4 days for +1 quality tier', dcModifier: -2 },
    { id: 'taste-test', name: 'Taste Test', description: 'Wis check for flavor adjustment', effect: '+1 to next craft roll' },
    { id: 'bottle', name: 'Bottle', description: 'Package for sale or Grink', effect: 'Ready for vendor' },
  ],
  calligrapher: [
    { id: 'inscribe-text', name: 'Inscribe Text', description: 'Text editor with templates', effect: 'Create document base' },
    { id: 'forge-seal', name: 'Forge Seal', description: 'Adds authenticity', effect: '+2 Deception checks with document' },
    { id: 'dry-ink', name: 'Dry Ink', description: 'Speeds multi-page work', effect: 'Halves remaining time' },
  ],
  carpenter: [
    { id: 'cut-lumber', name: 'Cut Lumber', description: 'Size wood into planks or beams', effect: 'Prepare materials' },
    { id: 'assemble-frame', name: 'Assemble Frame', description: 'Build base for combos', effect: 'Enable multi-profession project' },
    { id: 'sand-finish', name: 'Sand Finish', description: 'Polish the work', effect: '+1 quality, +2 gp sell value' },
  ],
  cartographer: [
    { id: 'plot-hex', name: 'Plot Hex', description: 'Import map data from exploration', effect: 'Add hex to map' },
    { id: 'annotate', name: 'Annotate', description: 'Add notes and secrets', effect: '+1 Investigation using map' },
    { id: 'scale-tool', name: 'Scale Tool', description: 'Adjust accuracy', effect: '-1 DC on map craft' },
  ],
  cobbler: [
    { id: 'sole-attach', name: 'Sole Attach', description: 'Select sole type (soft/hard)', effect: 'Determine boot properties' },
    { id: 'reinforce', name: 'Reinforce', description: 'Add spikes or pads', effect: 'Terrain bonuses' },
    { id: 'fit-test', name: 'Fit Test', description: 'Dex check for comfort', effect: '+5 ft speed on success' },
  ],
  cook: [
    { id: 'prep-ingredients', name: 'Prep Ingredients', description: 'Chop and dice for faster cooking', effect: '-1 day craft time' },
    { id: 'season', name: 'Season', description: 'Add herbs for flavor', effect: 'Wis check for +1 buff tier' },
    { id: 'plate-serve', name: 'Plate & Serve', description: 'Distribute servings', effect: 'Split meal into portions' },
  ],
  glassblower: [
    { id: 'gather-glass', name: 'Gather Glass', description: 'Melt sand into workable blobs', effect: 'Prepare glass material' },
    { id: 'blow-shape', name: 'Blow Shape', description: 'Form vial or orb', effect: 'Define item shape' },
    { id: 'anneal', name: 'Anneal', description: 'Harden to prevent shatter', effect: 'Finalize item durability' },
  ],
  jeweler: [
    { id: 'cut-facet', name: 'Cut Facet', description: 'Shape gem for maximum brilliance', effect: '+25% gem value' },
    { id: 'set-stone', name: 'Set Stone', description: 'Attach gem to item', effect: 'Enable enchantment slot' },
    { id: 'polish', name: 'Polish', description: 'Final shine', effect: '+10% sell price' },
  ],
  leatherworker: [
    { id: 'tan-hide', name: 'Tan Hide', description: 'Soften pelts for working', effect: 'Prepare leather material' },
    { id: 'cut-pattern', name: 'Cut Pattern', description: 'Shape armor or pouch', effect: 'Define item type' },
    { id: 'dye-leather', name: 'Dye Leather', description: 'Color for camouflage', effect: '+1 Stealth in matching terrain' },
  ],
  mason: [
    { id: 'quarry-block', name: 'Quarry Block', description: 'Break stone into workable blocks', effect: 'Prepare stone material' },
    { id: 'lay-mortar', name: 'Lay Mortar', description: 'Build walls and structures', effect: 'Construct base' },
    { id: 'carve-detail', name: 'Carve Detail', description: 'Add runes or decoration', effect: '+5 HP structure durability' },
  ],
  painter: [
    { id: 'mix-palette', name: 'Mix Palette', description: 'Blend colors from pigments', effect: 'Prepare paint colors' },
    { id: 'apply-layer', name: 'Apply Layer', description: 'Build up the canvas', effect: '+1 gp progress' },
    { id: 'varnish', name: 'Varnish', description: 'Protect and seal', effect: '+1 Persuasion when displaying' },
  ],
  potter: [
    { id: 'throw-wheel', name: 'Throw Wheel', description: 'Shape clay on the wheel', effect: 'Form base shape' },
    { id: 'glaze', name: 'Glaze', description: 'Add decorative finish', effect: '+1 beauty, +10% value' },
    { id: 'fire-kiln', name: 'Fire Kiln', description: 'Bake to harden', effect: 'Finalize (5% shatter risk)' },
  ],
  smith: [
    { id: 'hammer-strike', name: 'Hammer Strike', description: 'Shape metal with force', effect: 'Standard forging progress' },
    { id: 'quench', name: 'Quench', description: 'Temper in water or oil', effect: '+1 durability' },
    { id: 'sharpen', name: 'Sharpen', description: 'Hone edges', effect: '+1 to attack rolls (weapons)' },
  ],
  tinker: [
    { id: 'assemble-gear', name: 'Assemble Gear', description: 'Build mechanical framework', effect: 'Create mechanism base' },
    { id: 'wire-circuit', name: 'Wire Circuit', description: 'Add triggers and connections', effect: 'Enable activation' },
    { id: 'calibrate', name: 'Calibrate', description: 'Test and adjust', effect: '+2 to item DC' },
  ],
  weaver: [
    { id: 'spin-thread', name: 'Spin Thread', description: 'Prepare fibers for weaving', effect: 'Create thread from fiber' },
    { id: 'loom-weave', name: 'Loom Weave', description: 'Create cloth patterns', effect: 'Weave fabric' },
    { id: 'hem-edge', name: 'Hem Edge', description: 'Finish garment edges', effect: '+1 durability' },
  ],
  woodcarver: [
    { id: 'rough-carve', name: 'Rough Carve', description: 'Shape the basic form', effect: 'Create blank' },
    { id: 'detail-knife', name: 'Detail Knife', description: 'Add fine details', effect: '+1 beauty, +5% value' },
    { id: 'oil-finish', name: 'Oil Finish', description: 'Protect the wood', effect: 'Weather resistance' },
  ],
  herbalist: [
    { id: 'identify-plant', name: 'Identify Plant', description: 'Nature check to identify herb', effect: 'Reveal properties' },
    { id: 'dry-bundle', name: 'Dry Bundle', description: 'Preserve herbs for storage', effect: 'Extend shelf life' },
    { id: 'infuse-oil', name: 'Infuse Oil', description: 'Create oil base for salves', effect: 'Prepare for healing items' },
  ],
  poisoner: [
    { id: 'distill-venom', name: 'Distill Venom', description: 'Concentrate toxins', effect: '+1d6 poison damage' },
    { id: 'coat-tip', name: 'Coat Tip', description: 'Apply to weapon or ammo', effect: 'Apply poison coating' },
    { id: 'neutralize', name: 'Neutralize', description: 'Create antidote', effect: 'Cure poison condition' },
  ],
};

export const PROFESSION_CRIT_BONUSES: Record<string, string> = {
  alchemist: '+1d4 healing or damage effect',
  brewer: '+1 hour buff duration',
  calligrapher: '+2 to checks using the document',
  carpenter: '+5 HP to crafted structure',
  cartographer: '+1 to all checks using the map',
  cobbler: '+10 ft speed OR +2 Stealth',
  cook: 'Double HP buff from meal',
  glassblower: '+1 spell save DC for items using the glass',
  jeweler: '+1 enchantment slot',
  leatherworker: '+1 AC bonus',
  mason: '+10 HP structure durability',
  painter: '+1 to social checks when displayed',
  potter: '+1 capacity for containers',
  smith: '+1 to attack and damage rolls',
  tinker: '+1d6 damage OR +2 DC for traps',
  weaver: '+1 to disguise or saving throws',
  woodcarver: '+1 to attack rolls',
  herbalist: 'Double healing effect',
  poisoner: '+2d6 poison damage',
};

export const PROFESSION_MATERIAL_LOSS: Record<string, number> = {
  alchemist: 100,
  brewer: 75,
  calligrapher: 50,
  carpenter: 80,
  cartographer: 40,
  cobbler: 100,
  cook: 100,
  glassblower: 100,
  jeweler: 75,
  leatherworker: 85,
  mason: 60,
  painter: 70,
  potter: 100,
  smith: 85,
  tinker: 100,
  weaver: 60,
  woodcarver: 75,
  herbalist: 50,
  poisoner: 100,
};

export const CRAFTING_COMPLICATIONS: CraftingComplication[] = [
  { type: 'rival_sabotage', name: 'Rival Sabotage', description: 'A jealous artisan has tampered with your materials!', effect: 'Next craft roll has disadvantage', duration: 1 },
  { type: 'station_damaged', name: 'Station Damaged', description: 'Your crafting station needs repairs.', effect: 'Station unusable for 1 day', duration: 1 },
  { type: 'pest_attraction', name: 'Pest Attraction', description: 'The smell of your work has attracted pests!', effect: 'Random encounter nearby' },
  { type: 'spoiled_batch', name: 'Spoiled Batch', description: 'Something went wrong and the batch is ruined.', effect: 'Lose all progress on current item' },
  { type: 'ink_blot', name: 'Ink Blot', description: 'A careless spill ruins your document.', effect: 'Must restart calligraphy project' },
  { type: 'splinter_break', name: 'Splinter Break', description: 'Wood splits unexpectedly!', effect: 'Take 1d4 piercing damage' },
  { type: 'toxic_fumes', name: 'Toxic Fumes', description: 'Poisonous fumes escape during the process.', effect: 'Make DC 12 Con save or be poisoned 1 hour' },
  { type: 'forge_flare', name: 'Forge Flare', description: 'The forge flares unexpectedly!', effect: 'Take 1d6 fire damage' },
  { type: 'glass_shatter', name: 'Glass Shatter', description: 'The glass cracks during cooling.', effect: 'Lose 50% of materials' },
  { type: 'fabric_tear', name: 'Fabric Tear', description: 'The fabric tears while weaving.', effect: 'Lose 25% of materials' },
];

export function determineCraftingOutcome(
  roll: number,
  dc: number,
  professionSlug: string
): CraftingOutcome {
  const materialLossBase = PROFESSION_MATERIAL_LOSS[professionSlug] || 75;
  
  if (roll === 1) {
    const complication = CRAFTING_COMPLICATIONS[Math.floor(Math.random() * CRAFTING_COMPLICATIONS.length)];
    return {
      type: 'critical_failure',
      progressGp: 0,
      materialLossPercent: materialLossBase,
      damage: Math.floor(Math.random() * 6) + 1,
      complication,
    };
  }
  
  if (roll === 20) {
    return {
      type: 'critical_success',
      progressGp: 10,
      materialLossPercent: 0,
      bonusEffect: PROFESSION_CRIT_BONUSES[professionSlug] || '+1 quality',
    };
  }
  
  if (roll + dc >= dc) {
    return {
      type: 'success',
      progressGp: 5,
      materialLossPercent: 0,
    };
  }
  
  const lossRoll = Math.floor(Math.random() * 4) + 1;
  return {
    type: 'failure',
    progressGp: 0,
    materialLossPercent: lossRoll * 10,
  };
}

export function calculateCraftingDays(gpValue: number, isMagical: boolean = false): number {
  if (isMagical) {
    return Math.ceil(gpValue / 50) * 7;
  }
  return Math.ceil(gpValue / 5);
}

export function calculateMultipleCrafterBonus(numCrafters: number): number {
  const additionalCrafters = Math.min(numCrafters - 1, 3);
  return additionalCrafters * 5;
}

export interface ComboProject {
  primaryProfession: string;
  secondaryProfessions: string[];
  dcModifier: number;
  outputBonus: string;
}

export const COMBO_RECIPES: ComboProject[] = [
  {
    primaryProfession: 'smith',
    secondaryProfessions: ['jeweler', 'tinker'],
    dcModifier: 5,
    outputBonus: '+1 magic weapon',
  },
  {
    primaryProfession: 'cook',
    secondaryProfessions: ['herbalist'],
    dcModifier: 3,
    outputBonus: "Hero's Feast equivalent",
  },
  {
    primaryProfession: 'leatherworker',
    secondaryProfessions: ['weaver'],
    dcModifier: 2,
    outputBonus: '+1 AC armor',
  },
  {
    primaryProfession: 'woodcarver',
    secondaryProfessions: ['painter'],
    dcModifier: 2,
    outputBonus: 'Animated figurine',
  },
  {
    primaryProfession: 'glassblower',
    secondaryProfessions: ['cartographer'],
    dcModifier: 3,
    outputBonus: 'Magical spyglass',
  },
  {
    primaryProfession: 'alchemist',
    secondaryProfessions: ['herbalist', 'poisoner'],
    dcModifier: 4,
    outputBonus: 'Superior potion (+50% effect)',
  },
];

export function getCrossProffessionBonus(primaryProf: string, materialFromProf: string): number {
  if (primaryProf !== materialFromProf && materialFromProf) {
    return 2;
  }
  return 0;
}
