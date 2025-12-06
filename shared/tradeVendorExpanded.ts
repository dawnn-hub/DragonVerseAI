export interface ExpandedVendorItem {
  category: number;
  categoryName: string;
  slot: number;
  name: string;
  basePrice: number;
  rarity: 'common' | 'uncommon' | 'rare' | 'very-rare' | 'legendary';
  description: string;
  type: string;
  properties?: Record<string, any>;
  levelMin: number;
  levelMax: number;
  epicTwist?: string;
  curseEffect?: string;
}

export const EXPANDED_VENDOR_CATEGORIES: Record<number, string> = {
  1: 'Epic Potions',
  2: 'Rare Materials',
  3: 'Artifact Tools',
  4: 'Legendary Magic Items',
  5: 'Gourmet Ingredients',
  6: 'Ancient Scrolls & Maps',
  7: 'Cursed Trinkets',
  8: 'Heroic Weapons',
};

export const EXPANDED_VENDOR_ITEMS: ExpandedVendorItem[] = [
  { category: 1, categoryName: 'Epic Potions', slot: 1, name: 'Potion of Greater Healing', basePrice: 150, rarity: 'uncommon', description: 'Restores 4d4+4 HP', type: 'potion', properties: { healing: '4d4+4' }, levelMin: 1, levelMax: 20, epicTwist: 'Potions fizz with berry bubbles; crave carrots for 1 hour.' },
  { category: 1, categoryName: 'Epic Potions', slot: 2, name: 'Bunny Speed Potion', basePrice: 300, rarity: 'rare', description: 'Haste effect for 1 minute', type: 'potion', properties: { duration: 10, effect: 'haste' }, levelMin: 5, levelMax: 20, epicTwist: 'Ears grow temporarily pointy.' },
  { category: 1, categoryName: 'Epic Potions', slot: 3, name: 'Fey Invisibility Potion', basePrice: 400, rarity: 'rare', description: 'Invisibility for 1 hour', type: 'potion', properties: { duration: 60, effect: 'invisibility' }, levelMin: 5, levelMax: 20, epicTwist: 'Leaves glittering footprints visible to fey.' },
  { category: 1, categoryName: 'Epic Potions', slot: 4, name: 'Berry Polymorph Potion', basePrice: 500, rarity: 'rare', description: 'Transform into a giant bunny for 1 hour', type: 'potion', properties: { duration: 60, effect: 'polymorph', form: 'giant-bunny' }, levelMin: 6, levelMax: 20, epicTwist: 'May cause uncontrollable hopping.' },
  { category: 1, categoryName: 'Epic Potions', slot: 5, name: 'Potion of Resistance', basePrice: 250, rarity: 'uncommon', description: 'Resistance to chosen element for 1 hour', type: 'potion', properties: { duration: 60, effect: 'resistance' }, levelMin: 3, levelMax: 20 },
  { category: 1, categoryName: 'Epic Potions', slot: 6, name: 'Potion of Heroism', basePrice: 350, rarity: 'rare', description: '10 temp HP and bless for 1 hour', type: 'potion', properties: { tempHp: 10, duration: 60, effect: 'bless' }, levelMin: 5, levelMax: 20, epicTwist: 'Urge to make heroic speeches.' },

  { category: 2, categoryName: 'Rare Materials', slot: 1, name: 'Mithral Ore (10 lbs)', basePrice: 500, rarity: 'rare', description: 'Precious mithral for masterwork items', type: 'material', levelMin: 6, levelMax: 20, epicTwist: 'Materials glow; crafting adds +1 to rolls.' },
  { category: 2, categoryName: 'Rare Materials', slot: 2, name: 'Feywild Herbs Bundle', basePrice: 200, rarity: 'rare', description: 'Magical herbs for epic potions', type: 'material', levelMin: 5, levelMax: 20, epicTwist: 'Herbs hum with fey energy.' },
  { category: 2, categoryName: 'Rare Materials', slot: 3, name: 'Diamond Dust (200 gp worth)', basePrice: 200, rarity: 'rare', description: 'Powdered diamonds for enchanting', type: 'material', levelMin: 6, levelMax: 20 },
  { category: 2, categoryName: 'Rare Materials', slot: 4, name: 'Adamantine Log', basePrice: 600, rarity: 'very-rare', description: 'Near-indestructible wood from the Underdark', type: 'material', levelMin: 10, levelMax: 20 },
  { category: 2, categoryName: 'Rare Materials', slot: 5, name: 'Dragon Bunny Hide', basePrice: 400, rarity: 'rare', description: 'Legendary leather from a mythical creature', type: 'material', levelMin: 8, levelMax: 20, epicTwist: 'Scales shimmer with draconic energy.' },
  { category: 2, categoryName: 'Rare Materials', slot: 6, name: 'Enchanted Clay', basePrice: 150, rarity: 'uncommon', description: 'Self-shaping clay for potters', type: 'material', levelMin: 4, levelMax: 20 },

  { category: 3, categoryName: 'Artifact Tools', slot: 1, name: 'Hammer of Thunderbolts (Mini)', basePrice: 800, rarity: 'rare', description: '+2 to Smith checks, thunderous strikes', type: 'tool', properties: { bonus: 2, profession: 'smith' }, levelMin: 8, levelMax: 20, epicTwist: 'Tools have 1d4 charges/day; overuse summons fey sprite.' },
  { category: 3, categoryName: 'Artifact Tools', slot: 2, name: 'Brushes of Illusion', basePrice: 600, rarity: 'rare', description: 'Painter creates minor illusions', type: 'tool', properties: { bonus: 2, profession: 'painter', effect: 'minor-illusion' }, levelMin: 6, levelMax: 20 },
  { category: 3, categoryName: 'Artifact Tools', slot: 3, name: 'Needle of Fate', basePrice: 700, rarity: 'rare', description: 'Weaver can predict minor futures', type: 'tool', properties: { bonus: 2, profession: 'weaver', effect: 'augury' }, levelMin: 8, levelMax: 20 },
  { category: 3, categoryName: 'Artifact Tools', slot: 4, name: 'Catalyst of Elements', basePrice: 750, rarity: 'rare', description: '+2 to Alchemist checks, elemental infusion', type: 'tool', properties: { bonus: 2, profession: 'alchemist' }, levelMin: 7, levelMax: 20 },
  { category: 3, categoryName: 'Artifact Tools', slot: 5, name: 'Chisels of Stone Shape', basePrice: 650, rarity: 'rare', description: 'Mason can shape stone magically', type: 'tool', properties: { bonus: 2, profession: 'mason', effect: 'stone-shape' }, levelMin: 8, levelMax: 20 },
  { category: 3, categoryName: 'Artifact Tools', slot: 6, name: 'Lens of True Seeing', basePrice: 900, rarity: 'very-rare', description: 'Cartographer sees through illusions', type: 'tool', properties: { bonus: 3, profession: 'cartographer', effect: 'true-seeing' }, levelMin: 10, levelMax: 20 },

  { category: 4, categoryName: 'Legendary Magic Items', slot: 1, name: 'Portable Hole (Berry-Shaped)', basePrice: 2000, rarity: 'very-rare', description: '6-foot extradimensional space', type: 'wondrous', levelMin: 10, levelMax: 20, curseEffect: 'Requires trade to activate.' },
  { category: 4, categoryName: 'Legendary Magic Items', slot: 2, name: 'Cloak of the Bunny', basePrice: 1500, rarity: 'rare', description: 'Cloak of Elvenkind reskin - +5 Stealth', type: 'cloak', properties: { stealthBonus: 5 }, levelMin: 8, levelMax: 20 },
  { category: 4, categoryName: 'Legendary Magic Items', slot: 3, name: 'Rod of Absorption', basePrice: 3000, rarity: 'very-rare', description: 'Absorb spells to regain spell slots', type: 'rod', levelMin: 12, levelMax: 20 },
  { category: 4, categoryName: 'Legendary Magic Items', slot: 4, name: 'Dust of Sneezing/Choking', basePrice: 500, rarity: 'uncommon', description: 'Goblin prank powder', type: 'consumable', levelMin: 3, levelMax: 20 },
  { category: 4, categoryName: 'Legendary Magic Items', slot: 5, name: 'Bottle of Bound Efreeti', basePrice: 5000, rarity: 'legendary', description: '3 limited wishes', type: 'wondrous', levelMin: 15, levelMax: 20, curseEffect: 'Efreeti demands increasingly difficult trades.' },
  { category: 4, categoryName: 'Legendary Magic Items', slot: 6, name: 'Immovable Rod (Deal-Engraved)', basePrice: 1000, rarity: 'uncommon', description: 'Stays fixed in space, engraved with deals', type: 'rod', levelMin: 5, levelMax: 20, curseEffect: 'Rod demands a trade to activate.' },

  { category: 5, categoryName: 'Gourmet Ingredients', slot: 1, name: 'Eternal Berries', basePrice: 50, rarity: 'uncommon', description: 'Never spoil, restore 2d4 HP', type: 'food', properties: { healing: '2d4' }, levelMin: 1, levelMax: 20, epicTwist: 'Grants advantage on next haggle.' },
  { category: 5, categoryName: 'Gourmet Ingredients', slot: 2, name: 'Epic Jerky', basePrice: 75, rarity: 'uncommon', description: '+2 Strength for 1 hour', type: 'food', properties: { strBonus: 2, duration: 60 }, levelMin: 3, levelMax: 20 },
  { category: 5, categoryName: 'Gourmet Ingredients', slot: 3, name: 'Ambrosia Wine', basePrice: 100, rarity: 'rare', description: 'Visions of profitable deals', type: 'drink', properties: { effect: 'augury-deals' }, levelMin: 5, levelMax: 20 },
  { category: 5, categoryName: 'Gourmet Ingredients', slot: 4, name: 'Spices of Tongues', basePrice: 80, rarity: 'uncommon', description: 'Speak any language for 1 hour', type: 'food', properties: { effect: 'tongues', duration: 60 }, levelMin: 4, levelMax: 20 },
  { category: 5, categoryName: 'Gourmet Ingredients', slot: 5, name: 'Scale Fillet', basePrice: 60, rarity: 'uncommon', description: 'Water breathing for 1 hour', type: 'food', properties: { effect: 'water-breathing', duration: 60 }, levelMin: 3, levelMax: 20 },
  { category: 5, categoryName: 'Gourmet Ingredients', slot: 6, name: 'Honey of Healing', basePrice: 40, rarity: 'common', description: 'Sweet healing honey, 1d6 HP', type: 'food', properties: { healing: '1d6' }, levelMin: 1, levelMax: 20 },

  { category: 6, categoryName: 'Ancient Scrolls & Maps', slot: 1, name: 'Scroll of Pedigree', basePrice: 200, rarity: 'rare', description: 'Summon a bunny familiar for 24 hours', type: 'scroll', properties: { effect: 'find-familiar', form: 'bunny' }, levelMin: 3, levelMax: 20, epicTwist: 'Using reveals a quest.' },
  { category: 6, categoryName: 'Ancient Scrolls & Maps', slot: 2, name: 'Map to Lost Fey Treasury', basePrice: 350, rarity: 'rare', description: 'Leads to a hidden dungeon', type: 'map', properties: { questTrigger: 'fey-treasury' }, levelMin: 8, levelMax: 20 },
  { category: 6, categoryName: 'Ancient Scrolls & Maps', slot: 3, name: 'Epic Recipe Scroll', basePrice: 400, rarity: 'rare', description: 'Unlock a legendary crafting recipe', type: 'recipe', levelMin: 10, levelMax: 20 },
  { category: 6, categoryName: 'Ancient Scrolls & Maps', slot: 4, name: 'Forgery of Kings', basePrice: 250, rarity: 'uncommon', description: 'Fake noble title document', type: 'document', properties: { deceptionBonus: 5 }, levelMin: 4, levelMax: 20 },
  { category: 6, categoryName: 'Ancient Scrolls & Maps', slot: 5, name: 'Calligraphy of Command', basePrice: 300, rarity: 'rare', description: 'One-use Command spell scroll', type: 'scroll', properties: { spell: 'command', uses: 1 }, levelMin: 3, levelMax: 20 },
  { category: 6, categoryName: 'Ancient Scrolls & Maps', slot: 6, name: 'Sketch of Hidden Realms', basePrice: 150, rarity: 'uncommon', description: 'Reveals secret areas on zone map', type: 'map', levelMin: 2, levelMax: 20 },

  { category: 7, categoryName: 'Cursed Trinkets', slot: 1, name: 'Lucky Bunny Foot', basePrice: 100, rarity: 'uncommon', description: 'Reroll 1/day, but attracts bunnies', type: 'trinket', properties: { rerollsPerDay: 1 }, levelMin: 1, levelMax: 20, curseEffect: 'Random bunny encounters increase by 50%.' },
  { category: 7, categoryName: 'Cursed Trinkets', slot: 2, name: 'Seed of Growth', basePrice: 150, rarity: 'uncommon', description: 'Plants epic trees when buried', type: 'trinket', properties: { effect: 'plant-growth' }, levelMin: 3, levelMax: 20, curseEffect: '50% chance tree is carnivorous.' },
  { category: 7, categoryName: 'Cursed Trinkets', slot: 3, name: 'Golem Heart', basePrice: 200, rarity: 'rare', description: 'Animates small constructs', type: 'trinket', properties: { effect: 'animate-object' }, levelMin: 5, levelMax: 20, curseEffect: 'Constructs occasionally disobey.' },
  { category: 7, categoryName: 'Cursed Trinkets', slot: 4, name: 'Vial of Goblin Luck', basePrice: 75, rarity: 'common', description: 'Random boon or curse each day', type: 'trinket', levelMin: 1, levelMax: 20, curseEffect: '50% chance of opposite effect.' },
  { category: 7, categoryName: 'Cursed Trinkets', slot: 5, name: 'Thread of Destiny', basePrice: 175, rarity: 'rare', description: 'Binds two fates together', type: 'trinket', properties: { effect: 'warding-bond' }, levelMin: 5, levelMax: 20, curseEffect: 'Cannot be removed once tied.' },
  { category: 7, categoryName: 'Cursed Trinkets', slot: 6, name: 'Clay of Mimicry', basePrice: 125, rarity: 'uncommon', description: 'Shapes into any tool', type: 'trinket', properties: { effect: 'fabricate-tool' }, levelMin: 3, levelMax: 20, curseEffect: 'Sometimes becomes a mimic.' },

  { category: 8, categoryName: 'Heroic Weapons', slot: 1, name: 'Vorpal Bunny-Tooth Dagger', basePrice: 800, rarity: 'very-rare', description: '+2 dagger, crits sever heads on 20', type: 'weapon', properties: { attackBonus: 2, damage: '1d4+2', vorpal: true }, levelMin: 12, levelMax: 20, epicTwist: 'Weapons hum with haggling chants; crits force enemies to "barter" (drop items).' },
  { category: 8, categoryName: 'Heroic Weapons', slot: 2, name: '+2 Arrows of Slaying (Rabbits)', basePrice: 300, rarity: 'rare', description: 'Instantly kills rabbits, +3d10 vs rabbit-kin', type: 'ammunition', properties: { slayingTarget: 'rabbits', bonusDamage: '3d10' }, levelMin: 5, levelMax: 20 },
  { category: 8, categoryName: 'Heroic Weapons', slot: 3, name: 'Boomerang of Returning Deals', basePrice: 400, rarity: 'rare', description: 'Returns with interest (extra damage on return)', type: 'weapon', properties: { damage: '1d6', returning: true, bonusOnReturn: '1d4' }, levelMin: 4, levelMax: 20 },
  { category: 8, categoryName: 'Heroic Weapons', slot: 4, name: 'Axe of Cleaving Berries', basePrice: 350, rarity: 'rare', description: '+1 battleaxe, cleaves through plant matter', type: 'weapon', properties: { attackBonus: 1, damage: '1d8+1', plantCleave: true }, levelMin: 5, levelMax: 20 },
  { category: 8, categoryName: 'Heroic Weapons', slot: 5, name: 'Net of Entanglement', basePrice: 250, rarity: 'uncommon', description: 'Restrains with fey vines, DC 15 to escape', type: 'weapon', properties: { restrainDC: 15, effect: 'restrained' }, levelMin: 3, levelMax: 20 },
  { category: 8, categoryName: 'Heroic Weapons', slot: 6, name: 'Sling of Explosive Fruits', basePrice: 200, rarity: 'uncommon', description: 'Sling bullets explode for 2d6 fire in 5ft', type: 'weapon', properties: { damage: '1d4', aoe: true, aoeDamage: '2d6', aoeType: 'fire' }, levelMin: 4, levelMax: 20 },
];

export function generateExpandedVendorInventory(characterLevel: number, slots: number = 8): ExpandedVendorItem[] {
  const inventory: ExpandedVendorItem[] = [];
  const eligibleItems = EXPANDED_VENDOR_ITEMS.filter(
    item => characterLevel >= item.levelMin && characterLevel <= item.levelMax
  );
  
  if (eligibleItems.length === 0) return [];
  
  const usedIndices = new Set<number>();
  
  for (let i = 0; i < slots; i++) {
    const category = Math.floor(Math.random() * 8) + 1;
    const categoryItems = eligibleItems.filter(item => item.category === category);
    
    if (categoryItems.length === 0) {
      const randomItem = eligibleItems[Math.floor(Math.random() * eligibleItems.length)];
      if (randomItem && !usedIndices.has(EXPANDED_VENDOR_ITEMS.indexOf(randomItem))) {
        inventory.push(randomItem);
        usedIndices.add(EXPANDED_VENDOR_ITEMS.indexOf(randomItem));
      }
      continue;
    }
    
    const slot = Math.floor(Math.random() * 6) + 1;
    const item = categoryItems.find(i => i.slot === slot) || categoryItems[0];
    
    if (item && !usedIndices.has(EXPANDED_VENDOR_ITEMS.indexOf(item))) {
      inventory.push(item);
      usedIndices.add(EXPANDED_VENDOR_ITEMS.indexOf(item));
    }
  }
  
  return inventory;
}

export function rollVendorCategory(): number {
  return Math.floor(Math.random() * 8) + 1;
}

export function rollVendorSlot(): number {
  return Math.floor(Math.random() * 6) + 1;
}

export function getItemByRoll(category: number, slot: number): ExpandedVendorItem | undefined {
  return EXPANDED_VENDOR_ITEMS.find(item => item.category === category && item.slot === slot);
}
