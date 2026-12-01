const RARITIES = {
  COMMON: {
    key: 'COMMON',
    name: 'Common',
    icon: '<a:Common:1576899070008623175>',
    color: 0x95a5a6,
    stats: {
      hp: { min: 100, max: 500 },
      atk: { min: 52, max: 105 },
      def: { min: 15, max: 50 },
      spd: { min: 1, max: 30 },
    },
  },
  RARE: {
    key: 'RARE',
    name: 'Rare',
    icon: '<a:Rare:1576899036861042748>',
    color: 0x3498db,
    stats: {
      hp: { min: 250, max: 750 },
      atk: { min: 65, max: 145 },
      def: { min: 23, max: 34 },
      spd: { min: 1, max: 30 },
    },
  },
  EPIC: {
    key: 'EPIC',
    name: 'Epic',
    icon: '<a:Epic:1576898994951421992>',
    color: 0x9b59b6,
    stats: {
      hp: { min: 400, max: 1000 },
      atk: { min: 75, max: 185 },
      def: { min: 25, max: 38 },
      spd: { min: 1, max: 30 },
    },
  },
  LEGENDARY: {
    key: 'LEGENDARY',
    name: 'Legendary',
    icon: '<a:Legendary:1576898691787137144>',
    color: 0xf1c40f,
    stats: {
      hp: { min: 550, max: 1250 },
      atk: { min: 85, max: 205 },
      def: { min: 27, max: 41 },
      spd: { min: 1, max: 30 },
    },
  },
  MYTHIC: {
    key: 'MYTHIC',
    name: 'Mythic',
    icon: '<a:Mythical:1576898627459354697>',
    color: 0xe91e63,
    stats: {
      hp: { min: 650, max: 1500 },
      atk: { min: 105, max: 270 },
      def: { min: 30, max: 46 },
      spd: { min: 1, max: 30 },
    },
  },
};

const DRAGONS = [
  {
    id: 'maiden',
    name: 'Maiden',
    icon: '<a:MaidenDragon:1576849741134823545>',
    rarity: 'COMMON',
    spawnChance: 30,
  },
  {
    id: 'infernix',
    name: 'Infernix',
    icon: '<a:InfernixDragon:1576852290202247198>',
    rarity: 'COMMON',
    spawnChance: 28.6,
  },
  {
    id: 'ash_malamar',
    name: 'Ash Malamar',
    icon: '<a:AshMalanar:1576852324679159980>',
    rarity: 'RARE',
    spawnChance: 26.4,
  },
  {
    id: 'eclipsor',
    name: 'Eclipsor',
    icon: '<a:EclipsorDragon:1576852249529819176>',
    rarity: 'RARE',
    spawnChance: 25.7,
  },
  {
    id: 'archangel',
    name: 'Archangel',
    icon: '<a:ArchangelDragon:1576854074413027398>',
    rarity: 'EPIC',
    spawnChance: 14.2,
  },
  {
    id: 'omniversal_drakoth',
    name: 'Omniversal Drakoth',
    icon: '<a:OmniDrakoth:1576852314134683670>',
    rarity: 'LEGENDARY',
    spawnChance: 7.3,
  },
  {
    id: 'omniversal_dreadwrym',
    name: 'Omniversal Dreadwrym',
    icon: '<a:OmniDreadwrym:1576852318807261244>',
    rarity: 'LEGENDARY',
    spawnChance: 5.9,
  },
  {
    id: 'master_karma',
    name: 'Master Karma',
    icon: '<a:MasterKarma:1576852301027741696>',
    rarity: 'MYTHIC',
    spawnChance: 2.7,
  },
  {
    id: 'master_leonith',
    name: 'Master Leonith',
    icon: '<a:MasterLeonith:1576852307293896714>',
    rarity: 'MYTHIC',
    spawnChance: 1.5,
  },
];

function rollDragonEncounter() {
  const totalWeight = DRAGONS.reduce((sum, d) => sum + d.spawnChance, 0);
  let roll = Math.random() * totalWeight;

  for (const dragon of DRAGONS) {
    if (roll < dragon.spawnChance) {
      const rarityData = RARITIES[dragon.rarity];
      return { ...dragon, rarityData };
    }
    roll -= dragon.spawnChance;
  }

  const fallback = DRAGONS[0];
  return { ...fallback, rarityData: RARITIES[fallback.rarity] };
}

function rollDragonStats(rarityKey, luckMultiplier = 1, forceMax = false) {
  const rarityObj = RARITIES[rarityKey] || RARITIES.COMMON;
  const ranges = rarityObj.stats;

  // Bias toward higher end based on talisman luck multiplier (1x to 25x),
  // while preventing instant max roll unless forceMax (Exotic 100 pity) is true.
  const biasPower = Math.max(0.25, 1 / Math.log2(luckMultiplier + 2));

  function rollStat({ min, max }) {
    if (forceMax) return max;
    if (max <= min) return min;
    const skewed = Math.pow(Math.random(), biasPower);
    const val = Math.floor(min + skewed * (max - min));
    return Math.min(val, max - 1);
  }

  const baseStats = {
    hp: rollStat(ranges.hp),
    atk: rollStat(ranges.atk),
    def: rollStat(ranges.def),
    spd: rollStat(ranges.spd),
  };

  return baseStats;
}

function getScaledStats(dragonInstance) {
  const level = Math.max(1, Math.min(50, Number(dragonInstance?.level || 1)));
  const rebirths = Math.max(0, Math.min(5, Number(dragonInstance?.rebirths || 0)));
  const base = dragonInstance?.baseStats || { hp: 100, atk: 50, def: 20, spd: 10 };

  const growthMultiplier = 1 + (level - 1) * 0.05; // +5% per level on HP, ATK, DEF
  const rebirthMultiplier = 1 + rebirths * 0.30; // +30% additional stats per rebirth

  return {
    hp: Math.round(Number(base.hp || 100) * growthMultiplier * rebirthMultiplier),
    atk: Math.round(Number(base.atk || 50) * growthMultiplier * rebirthMultiplier),
    def: Math.round(Number(base.def || 20) * growthMultiplier * rebirthMultiplier),
    spd: Math.round(Number(base.spd || 10) * rebirthMultiplier),
  };
}

function getDragonTpsPercentage(dragonInstance) {
  const rarityObj = RARITIES[dragonInstance?.rarity] || RARITIES.COMMON;
  const maxRanges = rarityObj.stats;
  const base = dragonInstance?.baseStats || {
    hp: maxRanges.hp.min,
    atk: maxRanges.atk.min,
    def: maxRanges.def.min,
    spd: maxRanges.spd.min,
  };

  const hpPct = Math.min(1, Math.max(0, Number(base.hp || 0) / maxRanges.hp.max));
  const atkPct = Math.min(1, Math.max(0, Number(base.atk || 0) / maxRanges.atk.max));
  const defPct = Math.min(1, Math.max(0, Number(base.def || 0) / maxRanges.def.max));
  const spdPct = Math.min(1, Math.max(0, Number(base.spd || 0) / maxRanges.spd.max));

  const avgPct = ((hpPct + atkPct + defPct + spdPct) / 4) * 100;
  return Number(avgPct.toFixed(1));
}

function getXpRequiredForLevel(level) {
  // Level 1 -> 1,000 XP; Level 2 -> 1,500 XP; Level 3 -> 2,000 XP (+500 per level)
  return 1000 + (Math.max(1, level) - 1) * 500;
}

module.exports = {
  RARITIES,
  DRAGONS,
  rollDragonEncounter,
  rollDragonStats,
  getScaledStats,
  getDragonTpsPercentage,
  getXpRequiredForLevel,
};