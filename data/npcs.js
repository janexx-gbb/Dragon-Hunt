const { formatMoneySuffix } = require('../utils/moneyFormat');

const SECRET_TAG_ICON = '<a:Secretrarity:1581684723925655582>';
const SECRET_TAG_CHANCE_PCT = 0.1;

const MAX_EQUIPPED_NPC_SLOTS_DEFAULT = 4;
const MAX_EQUIPPED_NPC_SLOTS_CAP = 10;
const EXTRA_NPC_SLOT_COST_CASH = 1e36 * 2; // 2Dc Cash per extra slot up to 10

const IRR_ROLL_COST = 1e33; // 1No

const ITEMS_AND_POTIONS = {
  luck_potion: {
    id: 'luck_potion',
    name: 'Luck Potion',
    category: 'potion',
    icon: '<:LuckPotion:1581939371815338035>',
    buffLabel: 'x2 Luck Potion (30m)',
    durationMs: 30 * 60 * 1000,
    luckMultiplier: 2,
    exchangeCostLabel: '100Sx Cash',
    exchangeCostCash: 1e26,
  },
  damage_potion: {
    id: 'damage_potion',
    name: 'Damage Potion',
    category: 'potion',
    icon: '<:Damagepotion:1581939425435320454>',
    buffLabel: 'x2 Damage Potion (30m)',
    durationMs: 30 * 60 * 1000,
    damageMultiplier: 2,
    exchangeCostLabel: '100Sx Cash',
    exchangeCostCash: 1e26,
  },
  coin_potion: {
    id: 'coin_potion',
    name: 'Cash Potion',
    category: 'potion',
    icon: '<:Coinspotion:1581939466656809082>',
    buffLabel: 'x2 Cash Potion (30m)',
    durationMs: 30 * 60 * 1000,
    cashMultiplier: 2,
    exchangeCostLabel: '100Sx Cash',
    exchangeCostCash: 1e26,
  },
  trait_potion: {
    id: 'trait_potion',
    name: 'Trait Luck Potion',
    category: 'potion',
    icon: '<:Mutationpotion:1581939508037947475>',
    buffLabel: 'x2 Trait Luck Potion (30m)',
    durationMs: 30 * 60 * 1000,
    traitLuckMultiplier: 2,
    exchangeCostLabel: '100Sx Cash',
    exchangeCostCash: 1e26,
  },
  mutation_charm: {
    id: 'mutation_charm',
    name: 'Mutation Charm',
    category: 'item',
    icon: '<:Mutationcharm:1581939300508111021>',
    exchangeCostLabel: '1Udc Cash',
    exchangeCostCash: 1e42,
  },
  devil_apple: {
    id: 'devil_apple',
    name: 'Devil Apple',
    category: 'item',
    icon: '<:Devilapple:1581939342119796756>',
    exchangeCostLabel: '500Dc Cash',
    exchangeCostCash: 5e38,
  },
  rainbow_apple: {
    id: 'rainbow_apple',
    name: 'Rainbow Apple',
    category: 'item',
    icon: '<a:RainbowApple:1576864621615255562>',
    exchangeCostLabel: '100Dc Cash',
    exchangeCostCash: 1e38,
  },
  dragon_trait: {
    id: 'dragon_trait',
    name: 'Dragon Trait',
    category: 'currency_item',
    icon: '<:Dragontrait:1581939020730998794>',
    exchangeCostLabel: '100Sp Cash',
    exchangeCostCash: 1e29,
  },
  mutation_trait: {
    id: 'mutation_trait',
    name: 'Mutation Trait',
    category: 'currency_item',
    icon: '<:Mutationtrait:1581939248079044658>',
    exchangeCostLabel: '100Sp Cash',
    exchangeCostCash: 1e29,
  },
};

// Stackable mutations applied during .spawnpc or pack openings
const NPC_MUTATIONS = [
  { id: 'wet', name: 'Wet', icon: '💧', multiplier: 2, chancePct: 20 },
  { id: 'toxic', name: 'Toxic', icon: '☣️', multiplier: 3, chancePct: 13 },
  { id: 'frozen', name: 'Frozen', icon: '❄️', multiplier: 4.5, chancePct: 10 },
  { id: 'electric', name: 'Electric', icon: '⚡', multiplier: 6, chancePct: 7 },
  { id: 'divine', name: 'Divine', icon: '✨', multiplier: 7.5, chancePct: 4 },
  { id: 'cosmic', name: 'Cosmic', icon: '🌌', multiplier: 8.5, chancePct: 2 },
  { id: 'void', name: 'Void', icon: '🕳️', multiplier: 9, chancePct: 1.2 },
  { id: 'astral', name: 'Astral', icon: '🌠', multiplier: 12.5, chancePct: 0.5 },
  { id: 'demonic', name: 'Demonic', icon: '😈', multiplier: 15, chancePct: 0.21 },
  { id: 'glitch', name: 'Glitch', icon: '👾', multiplier: 17.5, chancePct: 0.11 },
  { id: 'transcendent', name: 'Transcendent', icon: '🔱', multiplier: 20, chancePct: 0.08 },
  { id: 'aurora', name: 'Aurora', icon: '🌌', multiplier: 25, chancePct: 0.01 },
];

// Single non-stackable variant per NPC
const NPC_VARIANTS = [
  { id: 'gold', name: 'Gold', icon: '🟡', multiplier: 3, chancePct: 8 },
  { id: 'diamond', name: 'Diamond', icon: '💎', multiplier: 5, chancePct: 3.5 },
  { id: 'shiny', name: 'Shiny', icon: '✨', multiplier: 7, chancePct: 1.5 },
  { id: 'emerald', name: 'Emerald', icon: '💚', multiplier: 35, chancePct: 0.75 },
  { id: 'rainbow', name: 'Rainbow', icon: '🌈', multiplier: 50, chancePct: 0.15 },
  { id: 'immortal', name: 'Immortal', icon: '♾️', multiplier: 105, chancePct: 0.001 },
];

// Tiers (.irr) - Default is None until rolled
const NPC_TIERS = [
  { key: 'None', label: 'None', rankIndex: 0, incomeMult: 1, chancePct: 0, highTierConfirm: false },
  { key: 'D', label: 'D', rankIndex: 1, incomeMult: 1.1, chancePct: 35, highTierConfirm: false },
  { key: 'C', label: 'C', rankIndex: 2, incomeMult: 2.5, chancePct: 20, highTierConfirm: false },
  { key: 'B', label: 'B', rankIndex: 3, incomeMult: 3, chancePct: 13, highTierConfirm: false },
  { key: 'A', label: 'A', rankIndex: 4, incomeMult: 4, chancePct: 10, highTierConfirm: false },
  { key: 'A-', label: 'A-', rankIndex: 5, incomeMult: 4.5, chancePct: 8, highTierConfirm: false },
  { key: 'A+', label: 'A+', rankIndex: 6, incomeMult: 5, chancePct: 5, highTierConfirm: false },
  { key: 'S', label: 'S', rankIndex: 7, incomeMult: 7, chancePct: 3, highTierConfirm: true },
  { key: 'Z', label: 'Z', rankIndex: 8, incomeMult: 10, chancePct: 1, highTierConfirm: true },
  { key: '帝', label: '帝', rankIndex: 9, incomeMult: 15, chancePct: 0.75, highTierConfirm: true },
  { key: '度', label: '度', rankIndex: 10, incomeMult: 20, chancePct: 0.53, highTierConfirm: true },
  { key: '卐', label: '卐', rankIndex: 11, incomeMult: 40, chancePct: 0.31, highTierConfirm: true },
  { key: '☈', label: '☈', rankIndex: 12, incomeMult: 80, chancePct: 0.15, highTierConfirm: true },
  { key: '♅', label: '♅', rankIndex: 13, incomeMult: 120, chancePct: 0.01, highTierConfirm: true },
  { key: '∏', label: '∏', rankIndex: 14, incomeMult: 250, chancePct: 0.0024, highTierConfirm: true },
  { key: '∐', label: '∐', rankIndex: 15, incomeMult: 450, chancePct: 0.0017, highTierConfirm: true },
  { key: '⋈', label: '⋈', rankIndex: 16, incomeMult: 555, chancePct: 0.0011, highTierConfirm: true },
  { key: '∞', label: '∞', rankIndex: 17, incomeMult: 777, chancePct: 0.0001, highTierConfirm: true },
  { key: 'Σ', label: 'Σ', rankIndex: 18, incomeMult: 1000, chancePct: 0.000018, highTierConfirm: true },
];

// Traits (.trr) - Single trait applied when rerolled
const NPC_TRAITS = [
  {
    id: 'ninja',
    name: 'Ninja',
    icon: '🥷',
    chancePct: 45,
    incomeMult: 3,
    dodgePct: 30,
    confirmReroll: false,
    effectSummary: '3x Income • +30% Dodge for your dragons (stackable from NPC passives)',
  },
  {
    id: 'sakura',
    name: 'Sakura',
    icon: '💮',
    chancePct: 25,
    incomeMult: 8,
    dmgPct: 10,
    defPct: 10,
    hpPct: 100,
    confirmReroll: false,
    effectSummary: '8x Income • Grants +10% DMG, +10% DEF, and +100% HP to your dragons',
  },
  {
    id: 'rich',
    name: 'Rich',
    icon: '💰',
    chancePct: 18,
    incomeMult: 10,
    doubleMoneyChancePct: 15,
    confirmReroll: false,
    effectSummary: '10x Income • Provides a chance to double your earned money',
  },
  {
    id: 'swordsman',
    name: 'Swordsman',
    icon: '⚔️',
    chancePct: 12,
    incomeMult: 14,
    hpPct: 50,
    confirmReroll: false,
    effectSummary: '14x Income • Grants +50% HP to your dragons',
  },
  {
    id: 'anonymous',
    name: 'Anonymous',
    icon: '🎭',
    chancePct: 8,
    incomeMult: 17.5,
    defPct: 35,
    hpPct: 100,
    confirmReroll: false,
    effectSummary: '17.5x Income • Grants +35% DEF and +100% HP to your dragons',
  },
  {
    id: 'magnet',
    name: 'Magnet',
    icon: '🧲',
    chancePct: 5,
    incomeMult: 20,
    hpPct: 100,
    secondTurnChancePct: 25,
    confirmReroll: false,
    effectSummary: '20x Income • Grants +100% HP to your dragons and a chance for a second turn in battle',
  },
  {
    id: 'cursed',
    name: 'Cursed',
    icon: '☠️',
    chancePct: 1.5,
    incomeMult: 65,
    dmgPct: 80,
    confirmReroll: true,
    effectSummary: '65x Income • Grants +80% DMG to your dragons',
  },
  {
    id: 'paladin',
    name: 'Paladin',
    icon: '🔰',
    chancePct: 0.35,
    incomeMult: 45,
    defPct: 50,
    hpPct: 500,
    confirmReroll: false,
    effectSummary: '45x Income • Grants +50% DEF and +500% HP to your dragons',
  },
  {
    id: 'dna',
    name: 'DNA',
    icon: '🧬',
    chancePct: 0.17,
    incomeMult: 90,
    dmgPct: 50,
    hpPct: 200,
    confirmReroll: false,
    effectSummary: '90x Income • Grants +50% DMG and +200% HP to your dragons',
  },
  {
    id: 'seriuma',
    name: 'Seriuma',
    icon: '🧪',
    chancePct: 0.011,
    incomeMult: 75,
    dmgPct: 100,
    hpPct: 300,
    confirmReroll: false,
    effectSummary: '75x Income • Grants +100% DMG and +300% HP to your dragons',
  },
  {
    id: 'king_of_all',
    name: 'King Of All',
    icon: '👑',
    chancePct: 0.001,
    incomeMult: 100,
    dmgPct: 250,
    hpPct: 150,
    confirmReroll: false,
    effectSummary: '100x Income • Grants +250% DMG and +150% HP to your dragons',
  },
  {
    id: 'all_seeing_eye',
    name: 'All Seing Eye',
    icon: '👁️',
    chancePct: 0.0001,
    incomeMult: 150,
    dmgPct: 500,
    hpPct: 250,
    confirmReroll: true,
    effectSummary: '150x Income • Grants +500% DMG and +250% HP to your dragons',
  },
];

// 11 Core NPCs + Special Forms (ordered highest rarity/MPS first for inventory ordering)
const NPC_SPECIES = [
  {
    id: 'dragon_mez',
    name: 'Dragon Mez',
    icon: '<:DragonMez:1580952620258828298>',
    baseMps: 10e18, // 10Qi
    rarityOrder: 11,
    chancePct: 0.0011,
    abilityTitle: 'Draconic Overlord & Bloodfire Blessing',
    abilityDescription:
      'Increases variant chance by +50% during NPC spawns, grants +400% to all stats scaled by dragon rarity, adds +20% Critical Chance and +50% Duel Dodge, and bestows Blood Fire Blessing (+1000% HP scaled by dragon rarity) exclusively to your dragons.',
    perks: {
      variantSpawnBonusPct: 50,
      rarityScaledAllStatsPct: 400,
      critChancePct: 20,
      duelDodgePct: 50,
      bloodFireHpPct: 1000,
    },
    subForms: [
      {
        id: 'dragon_king_mez',
        name: 'Dragon King Mez',
        icon: '<:Dragonkingmez:1581954189049860137>',
        rarityOrder: 11.2,
        chancePct: 7,
        moneyBonusPct: 60,
      },
      {
        id: 'supreme_lord_dragon_mez',
        name: 'Supreme Lord Dragon Mez',
        icon: '<:Supremedragonmez:1581954226639208488>',
        rarityOrder: 11.4,
        chancePct: 1,
        moneyBonusPct: 80,
      },
    ],
  },
  {
    id: 'galaxian_emperor',
    name: 'Galaxian Emperor',
    icon: '<:Galaxianemperor:1580952625161965708>',
    baseMps: 100e15, // 100Qd
    rarityOrder: 10,
    chancePct: 0.0057,
    abilityTitle: 'Astral Crown & God Sovereign',
    abilityDescription:
      'Grants a 5% chance for newly obtained NPCs to gain the Aurora variant and provides +200% to all stats scaled by rarity for your God-rarity dragons.',
    perks: {
      npcAuroraChancePct: 5,
      godAllStatsPct: 200,
    },
    subForms: [
      {
        id: 'demonlord_galaxian_emperor',
        name: 'Demonlord Galaxian Emperor',
        icon: '<:DLgalaxianemperor:1581954285917311086>',
        rarityOrder: 10.2,
        chancePct: 10,
        moneyBonusPct: 40,
      },
      {
        id: 'primordial_galaxian_emperor',
        name: 'Primordial Galaxian Emperor',
        icon: '<:PDgalaxianemperor:1581954345698861096>',
        rarityOrder: 10.4,
        chancePct: 5,
        moneyBonusPct: 65,
      },
    ],
  },
  {
    id: 'fire_spirit',
    name: 'Fire Spirit',
    icon: '<:Firespirit:1580952767915360277>',
    baseMps: 5e15, // 5Qd
    rarityOrder: 9,
    chancePct: 0.01,
    abilityTitle: 'Cinder Surge & Evasion',
    abilityDescription:
      'Grants a 20% chance to max-level a dragon during Dragon Hunt and provides a 40% dodge rate for your dragons during battle.',
    perks: {
      maxLevelHuntChancePct: 20,
      battleDodgePct: 40,
    },
    subForms: [
      {
        id: 'fire_spirit_xy',
        name: 'Fire Spirit XY',
        icon: '<:Firespirit:1580952767915360277>',
        rarityOrder: 9.2,
        chancePct: 10,
        moneyBonusPct: 30,
      },
      {
        id: 'fire_spirit_zy',
        name: 'Fire Spirit ZY',
        icon: '<:Firespirit:1580952767915360277>',
        rarityOrder: 9.2,
        chancePct: 10,
        moneyBonusPct: 30,
      },
    ],
  },
  {
    id: 'dexoxyz_brixy',
    name: 'Dexoxyz Brixy',
    icon: '<:Dexoxyz:1581476993692864532>',
    baseMps: 500e12, // 500T
    rarityOrder: 8,
    chancePct: 0.8,
    abilityTitle: 'Godspawn & Prismatic Sheen',
    abilityDescription:
      'Grants a 50% chance to spawn a God-rarity dragon during Dragon Hunt and provides a 15% Shiny mutation chance for your dragons while equipped.',
    perks: {
      godHuntSpawnChancePct: 50,
      shinyDragonBoostPct: 15,
    },
  },
  {
    id: 'devoir_xigris',
    name: 'Devoir Xigris',
    icon: '<:Devoir:1581476996498854099>',
    baseMps: 1e12, // 1T
    rarityOrder: 7,
    chancePct: 0.2,
    abilityTitle: 'Echoing Presence (Nerfed)',
    abilityDescription:
      'Grants a 5% chance to duplicate your spawned NPC when using .spawnpc and grants +75% to all stats scaled by rarity for your dragons.',
    perks: {
      duplicateNpcSpawn: true,
      duplicateChancePct: 5,
      allDragonsAllStatsPct: 75,
    },
  },
  {
    id: 'legion_warrior',
    name: 'Legion Warrior',
    icon: '<:Legionwarlord:1581476999501975622>',
    baseMps: 350e9, // 350B
    rarityOrder: 6,
    chancePct: 0.7,
    abilityTitle: 'Legion Might & Genetics',
    abilityDescription:
      'Grants +100% DMG and +50% DEF to your dragons, plus a 20% chance to roll DNA traits while this NPC is equipped.',
    perks: {
      allDragonsDmgPct: 100,
      allDragonsDefPct: 50,
      dnaTraitRollChancePct: 20,
    },
  },
  {
    id: 'kulto_sepibin',
    name: 'Kulto Sepibin',
    icon: '<:Sepibin:1581477001833877535>',
    baseMps: 15e9, // 15B
    rarityOrder: 5,
    chancePct: 1,
    abilityTitle: 'Cultist Fortune',
    abilityDescription:
      'Provides x5 Reroll Luck and x10 Tier Reroll Luck, while granting +50% to all stats scaled by rarity for your dragons.',
    perks: {
      rerollLuckMult: 5,
      tierRerollLuckMult: 10,
      allDragonsAllStatsPct: 50,
    },
  },
  {
    id: 'draxonids_envy',
    name: 'Draxonids Envy',
    icon: '<:Draxonids:1581477004249927741>',
    baseMps: 300e6, // 300M
    rarityOrder: 4,
    chancePct: 6,
    abilityTitle: 'Envious Vitality',
    abilityDescription:
      'Grants +100% HP and +40% DMG to your dragons.',
    perks: {
      allDragonsHpPct: 100,
      allDragonsDmgPct: 40,
    },
  },
  {
    id: 'emperial_knight',
    name: 'Emperial Knight',
    icon: '<:Emperialknight:1581477006745407550>',
    baseMps: 1e6, // 1M
    rarityOrder: 3,
    chancePct: 18,
    abilityTitle: 'Imperial Revival',
    abilityDescription:
      'Grants a 30% chance to revive your dragon during battle.',
    perks: {
      reviveChancePct: 30,
    },
  },
  {
    id: 'veruu_phlanax',
    name: 'Veruu Phlanax',
    icon: '<:Veruu:1581477009547071649>',
    baseMps: 20e3, // 20K
    rarityOrder: 2,
    chancePct: 25,
    abilityTitle: 'Aegis Bastion',
    abilityDescription:
      'Grants +40% DEF across all of your dragons.',
    perks: {
      allDragonsDefPct: 40,
    },
  },
  {
    id: 'kazelor_sivux',
    name: 'Kazelor Sivux',
    icon: '<:Kazelor:1581477012542062825>',
    baseMps: 1e3, // 1K
    rarityOrder: 1,
    chancePct: 40,
    abilityTitle: 'Godward Crest',
    abilityDescription:
      'Grants +10% to all stats scaled by rarity for your God-rarity dragons.',
    perks: {
      godAllStatsPct: 10,
    },
  },
];

const ALL_NPC_DEFINITIONS = (() => {
  const list = [];
  for (const base of NPC_SPECIES) {
    list.push({
      ...base,
      baseId: base.id,
      moneyBonusPct: 0,
      isSubForm: false,
      perks: base.perks || {},
    });
    if (Array.isArray(base.subForms)) {
      for (const sf of base.subForms) {
        list.push({
          ...sf,
          baseId: base.id,
          baseMps: base.baseMps,
          abilityTitle: base.abilityTitle,
          abilityDescription: base.abilityDescription,
          perks: base.perks || {},
          isSubForm: true,
        });
      }
    }
  }
  return list;
})();

function weightedPick(entries, luckMultiplier = 1, boostRare = false) {
  if (!Array.isArray(entries) || entries.length === 0) return null;
  const safeLuck = Math.max(0.1, Number(luckMultiplier || 1));

  const weighted = entries.map((item, idx) => {
    const baseWeight = Math.max(0.000001, Number(item.chancePct || 1));
    let weight = baseWeight;
    if (boostRare && safeLuck > 1) {
      const rarityFactor = Math.min(25, Math.pow(100 / Math.max(0.001, baseWeight), 0.25));
      weight = baseWeight * (1 + (safeLuck - 1) * (rarityFactor * 0.2));
    } else if (safeLuck !== 1 && baseWeight < 20) {
      weight = baseWeight * Math.min(10, 1 + (safeLuck - 1) * 0.35);
    }
    return { item, weight, idx };
  });

  const total = weighted.reduce((acc, w) => acc + w.weight, 0);
  let roll = Math.random() * total;
  for (const entry of weighted) {
    roll -= entry.weight;
    if (roll <= 0) return entry.item;
  }
  return weighted[weighted.length - 1].item;
}

function chanceRollPct(pct) {
  const p = Math.max(0, Math.min(100, Number(pct || 0)));
  if (p <= 0) return false;
  if (p >= 100) return true;
  return Math.random() * 100 < p;
}

function rollNpcSpawn(options = {}) {
  const luckMult = Math.max(1, Number(options.luckMultiplier || 1));
  const forceAurora = Boolean(options.forceAurora);
  const variantBonusPct = Number(options.variantBonusPct || 0);

  const baseNpc = weightedPick(NPC_SPECIES, luckMult, true) || NPC_SPECIES[NPC_SPECIES.length - 1];

  let chosenDef = {
    ...baseNpc,
    baseId: baseNpc.id,
    moneyBonusPct: 0,
    isSubForm: false,
    perks: baseNpc.perks || {},
  };

  if (Array.isArray(baseNpc.subForms) && baseNpc.subForms.length > 0) {
    for (const sf of baseNpc.subForms) {
      if (chanceRollPct(sf.chancePct)) {
        chosenDef = {
          ...sf,
          baseId: baseNpc.id,
          baseMps: baseNpc.baseMps,
          abilityTitle: baseNpc.abilityTitle,
          abilityDescription: baseNpc.abilityDescription,
          perks: baseNpc.perks || {},
          isSubForm: true,
        };
        break;
      }
    }
  }

  const isSecret = chanceRollPct(SECRET_TAG_CHANCE_PCT);

  let variant = null;
  if (forceAurora) {
    variant = NPC_VARIANTS.find((v) => v.id === 'aurora') || null;
  } else {
    const variantChanceMult = 1 + variantBonusPct / 100 + (luckMult - 1) * 0.15;
    for (const v of NPC_VARIANTS) {
      if (chanceRollPct(v.chancePct * variantChanceMult)) {
        variant = v;
        break;
      }
    }
  }

  const mutations = [];
  const mutChanceMult = 1 + (luckMult - 1) * 0.2;
  for (const m of NPC_MUTATIONS) {
    if (chanceRollPct(m.chancePct * mutChanceMult)) {
      mutations.push(m);
    }
  }

  return {
    speciesId: chosenDef.id,
    baseSpeciesId: chosenDef.baseId,
    name: chosenDef.name,
    icon: chosenDef.icon,
    baseMps: chosenDef.baseMps,
    rarityOrder: Number(chosenDef.rarityOrder || 1),
    moneyBonusPct: Number(chosenDef.moneyBonusPct || 0),
    isSecret,
    variantId: variant ? variant.id : null,
    mutationIds: mutations.map((m) => m.id),
    tierKey: 'None',
    traitId: null,
    level: 1,
    abilityTitle: chosenDef.abilityTitle,
    abilityDescription: chosenDef.abilityDescription,
    perks: chosenDef.perks || {},
  };
}

function getNpcDefinitionByQuery(query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return null;
  return (
    ALL_NPC_DEFINITIONS.find((d) => String(d.id).toLowerCase() === q) ||
    ALL_NPC_DEFINITIONS.find((d) => String(d.name).toLowerCase() === q) ||
    ALL_NPC_DEFINITIONS.find((d) => String(d.name).toLowerCase().includes(q)) ||
    null
  );
}

function getVariantByQuery(query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q || q === 'none' || q === 'normal') return null;
  return (
    NPC_VARIANTS.find((v) => v.id.toLowerCase() === q || v.name.toLowerCase() === q) ||
    null
  );
}

function getTraitByQuery(query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q || q === 'none') return null;
  return (
    NPC_TRAITS.find(
      (t) =>
        t.id.toLowerCase() === q ||
        t.name.toLowerCase() === q ||
        t.name.toLowerCase().replace(/\s+/g, '_') === q
    ) || null
  );
}

function getTierByQuery(query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q || q === 'none') return NPC_TIERS[0];
  return (
    NPC_TIERS.find(
      (t) => t.key.toLowerCase() === q || t.label.toLowerCase() === q
    ) || NPC_TIERS[0]
  );
}

function computeNpcMps(npcInstance, userUpgrades = {}) {
  const MAX_SAFE_CASH = 1e300;
  const def =
    getNpcDefinitionByQuery(npcInstance?.speciesId || npcInstance?.name) ||
    ALL_NPC_DEFINITIONS[ALL_NPC_DEFINITIONS.length - 1];

  const baseMps = Number(npcInstance?.baseMps ?? def?.baseMps ?? 1000);
  const subFormBonusMult =
    1 + Number(npcInstance?.moneyBonusPct ?? def?.moneyBonusPct ?? 0) / 100;
  const level = Math.max(1, Number(npcInstance?.level || 1));
  const levelMult = 1 + (level - 1) * 0.05;

  const variantObj = NPC_VARIANTS.find((v) => v.id === npcInstance?.variantId);
  const variantMult = variantObj ? Number(variantObj.multiplier || 1) : 1;

  const mutIds = Array.isArray(npcInstance?.mutationIds) ? npcInstance.mutationIds : [];
  const mutationMult = mutIds.reduce((acc, mId) => {
    const mObj = NPC_MUTATIONS.find((x) => x.id === mId);
    return Math.min(MAX_SAFE_CASH, acc * (mObj ? Number(mObj.multiplier || 1) : 1));
  }, 1);

  const tierObj = getTierByQuery(npcInstance?.tierKey);
  const tierMult = Number(tierObj?.incomeMult || 1);

  const traitObj = npcInstance?.traitId ? getTraitByQuery(npcInstance.traitId) : null;
  const traitMult = traitObj ? Number(traitObj.incomeMult || 1) : 1;

  // Nerfed Money upgrade: +0.25x per level (max 251x at Lv 1,000) instead of 2^level
  const moneyUpgrades = Math.max(0, Math.min(1000, Number(userUpgrades?.money || 0)));
  const moneyUpgradeMult = 1 + moneyUpgrades * 0.25;

  const raw =
    baseMps *
    subFormBonusMult *
    levelMult *
    variantMult *
    mutationMult *
    tierMult *
    traitMult *
    moneyUpgradeMult;

  if (!Number.isFinite(raw) || raw < 0) return 0;
  return Math.min(MAX_SAFE_CASH, raw);
}

function formatNpcNameLine(npcInstance) {
  const def =
    getNpcDefinitionByQuery(npcInstance?.speciesId || npcInstance?.name) ||
    ALL_NPC_DEFINITIONS[ALL_NPC_DEFINITIONS.length - 1];
  const name = npcInstance?.name || def.name;
  const secretPrefix = npcInstance?.isSecret ? `${SECRET_TAG_ICON} ` : '';

  const icons = [];
  if (npcInstance?.variantId) {
    const vObj = NPC_VARIANTS.find((v) => v.id === npcInstance.variantId);
    if (vObj) icons.push(vObj.icon);
  }
  if (Array.isArray(npcInstance?.mutationIds) && npcInstance.mutationIds.length > 0) {
    for (const mId of npcInstance.mutationIds) {
      const mObj = NPC_MUTATIONS.find((m) => m.id === mId);
      if (mObj) icons.push(mObj.icon);
    }
  }

  const iconSuffix = icons.length > 0 ? ` ${icons.join(' ')}` : '';
  return `${secretPrefix}**${name}**${iconSuffix}`.trim();
}

function formatNpcDisplayName(npcInstance) {
  return formatNpcNameLine(npcInstance);
}

function getNpcImageUrl(npcInstance) {
  const def =
    getNpcDefinitionByQuery(npcInstance?.speciesId || npcInstance?.name) ||
    ALL_NPC_DEFINITIONS[ALL_NPC_DEFINITIONS.length - 1];
  const iconStr = String(npcInstance?.icon || def?.icon || '');
  const match = iconStr.match(/^<(a)?:\w+:(\d+)>$/);
  if (!match) return null;
  const ext = match[1] ? 'gif' : 'png';
  return `https://cdn.discordapp.com/emojis/${match[2]}.${ext}?size=512&quality=lossless`;
}

function formatNpcCardBody(npcInstance, userUpgrades = {}) {
  const def =
    getNpcDefinitionByQuery(npcInstance?.speciesId || npcInstance?.name) ||
    ALL_NPC_DEFINITIONS[ALL_NPC_DEFINITIONS.length - 1];
  const traitObj = npcInstance?.traitId ? getTraitByQuery(npcInstance.traitId) : null;
  const tierObj = getTierByQuery(npcInstance?.tierKey);
  const mps = computeNpcMps(npcInstance, userUpgrades);
  const abilityDesc =
    npcInstance?.abilityDescription ||
    def?.abilityDescription ||
    'Grants passive stat and combat effects exclusively to your dragons.';

  const traitText = traitObj
    ? `${traitObj.icon} **${traitObj.name}**`
    : '**None**';

  const tierText = tierObj && tierObj.key !== 'None'
    ? `**${tierObj.label}**`
    : '**None**';

  return (
    `Name: ${formatNpcNameLine(npcInstance)}\n` +
    `Traits: ${traitText}\n` +
    `Tier: ${tierText}\n` +
    `Mps: 💰 **${formatMoneySuffix(mps)}/s**\n\n` +
    `Ability\n` +
    `${abilityDesc}`
  );
}

module.exports = {
  SECRET_TAG_ICON,
  SECRET_TAG_CHANCE_PCT,
  MAX_EQUIPPED_NPC_SLOTS_DEFAULT,
  MAX_EQUIPPED_NPC_SLOTS_CAP,
  EXTRA_NPC_SLOT_COST_CASH,
  IRR_ROLL_COST,
  ITEMS_AND_POTIONS,
  NPC_MUTATIONS,
  NPC_VARIANTS,
  NPC_TIERS,
  NPC_TRAITS,
  NPC_SPECIES,
  ALL_NPC_DEFINITIONS,
  weightedPick,
  chanceRollPct,
  rollNpcSpawn,
  getNpcDefinitionByQuery,
  getVariantByQuery,
  getTraitByQuery,
  getTierByQuery,
  computeNpcMps,
  formatNpcNameLine,
  formatNpcDisplayName,
  getNpcImageUrl,
  formatNpcCardBody,
};
