const RARITIES = {
  COMMON: {
    key: 'COMMON',
    name: 'Common',
    icon: '<a:Common:1576899070008623175>',
    color: 0x95a5a6,
    baseShinyChancePct: 0.21,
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
    baseShinyChancePct: 0.16,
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
    baseShinyChancePct: 0.14,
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
    baseShinyChancePct: 0.7,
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
    baseShinyChancePct: 0.2,
    stats: {
      hp: { min: 650, max: 1500 },
      atk: { min: 105, max: 270 },
      def: { min: 30, max: 46 },
      spd: { min: 1, max: 30 },
    },
  },
  GOD: {
    key: 'GOD',
    name: 'GOD',
    icon: '<a:Godrarity:1577456275380375723>',
    color: 0xffd700,
    baseShinyChancePct: 0.096,
    // 2x Mythic base stats
    stats: {
      hp: { min: 1300, max: 3000 },
      atk: { min: 210, max: 540 },
      def: { min: 60, max: 92 },
      spd: { min: 2, max: 60 },
    },
  },
  EVENT: {
    key: 'EVENT',
    name: 'Event',
    icon: '<a:Eventrarity:1577456280539373759>',
    color: 0x00e5ff,
    baseShinyChancePct: 0.25,
    stats: {
      hp: { min: 600, max: 1450 },
      atk: { min: 100, max: 250 },
      def: { min: 28, max: 45 },
      spd: { min: 1, max: 40 },
    },
  },
};

const SHINY_ICON = '✨';
const LUNAR_ICON = '<a:Lunaricon:1577478678466535484>';
const BETA_ICON = '<a:Beta:1577345546702815293>';
const ANIME_TAG_ICON = '<a:Animetag:1578017432629682237>';

// Anime limited dragons expire after December 30, 2026 (23:59:59 local/server time)
const ANIME_EVENT_END_MS = new Date(2026, 11, 30, 23, 59, 59, 999).getTime();

// Custom TPS roll brackets (10% - 100%)
const NERFED_TPS_BRACKETS = [
  { minTps: 10.0, maxTps: 30.9, weight: 45 },
  { minTps: 31.0, maxTps: 39.9, weight: 35 },
  { minTps: 40.0, maxTps: 55.9, weight: 25 },
  { minTps: 56.0, maxTps: 65.9, weight: 15 },
  { minTps: 66.0, maxTps: 75.9, weight: 1 },
  { minTps: 76.0, maxTps: 89.9, weight: 0.55 },
  { minTps: 90.0, maxTps: 95.9, weight: 0.15 },
  { minTps: 96.0, maxTps: 100.0, weight: 0.1 },
];

const DRAGONS = [
  // Existing Dragons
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

  // Common (25% spawn weight)
  {
    id: 'damuraka',
    name: 'Damuraka',
    icon: '<a:Damuraka:1577268183465861151>',
    rarity: 'COMMON',
    spawnChance: 25,
  },
  {
    id: 'mothraa',
    name: 'Mothraa',
    icon: '<a:Mothraa:1577456649004650648>',
    rarity: 'COMMON',
    spawnChance: 25,
  },
  {
    id: 'mazen',
    name: 'Mazen',
    icon: '<a:Mazen:1577458012241535107>',
    rarity: 'COMMON',
    spawnChance: 25,
  },

  // Rare (18% spawn weight)
  {
    id: 'dwraith',
    name: 'Dwraith',
    icon: '<a:Dwraith:1577456382528200724>',
    rarity: 'RARE',
    spawnChance: 18,
  },
  {
    id: 'bardua',
    name: 'Bardua',
    icon: '<a:Baruda:1577457537047990313>',
    rarity: 'RARE',
    spawnChance: 18,
  },

  // Epic (8% spawn weight)
  {
    id: 'kizler',
    name: 'Kizler',
    icon: '<a:Kizler:1577457196050939986>',
    rarity: 'EPIC',
    spawnChance: 8,
  },
  {
    id: 'ancestor',
    name: 'Ancestor',
    icon: '<a:Ancestor:1577267740325187584>',
    rarity: 'EPIC',
    spawnChance: 8,
  },
  {
    id: 'psydeon',
    name: 'Psydeon',
    icon: '<a:Psydeon:1577268114008309790>',
    rarity: 'EPIC',
    spawnChance: 8,
  },

  // Legendary (1% spawn weight)
  {
    id: 'galaxian',
    name: 'Galaxian',
    icon: '<a:Galaxian:1577267821178785823>',
    rarity: 'LEGENDARY',
    spawnChance: 1,
  },
  {
    id: 'althena',
    name: 'Althena',
    icon: '<a:Althena:1577456905377546361>',
    rarity: 'LEGENDARY',
    spawnChance: 1,
  },
  {
    id: 'ruler_of_spade',
    name: 'Ruler Of Spade',
    icon: '<a:1stpathofspade:1577268539696619623>',
    rarity: 'LEGENDARY',
    spawnChance: 1,
  },
  {
    id: 'ruler_of_planets',
    name: 'Ruler Of Planets',
    icon: '<a:2ndpathofplanets:1577456435879485561>',
    rarity: 'LEGENDARY',
    spawnChance: 1,
  },
  {
    id: 'ruler_of_universe_3rd',
    name: 'Ruler Of Universe',
    icon: '<a:3rdpathofUniverse:1577457269552185414>',
    rarity: 'LEGENDARY',
    spawnChance: 1,
  },
  {
    id: 'ruler_of_sea',
    name: 'Ruler Of Sea',
    icon: '<a:4thpathofsea:1577459975951753226>',
    rarity: 'LEGENDARY',
    spawnChance: 1,
  },
  {
    id: 'ruler_of_luck',
    name: 'Ruler Of Luck',
    icon: '<a:6thpathofclover:1577268244975194253>',
    rarity: 'LEGENDARY',
    spawnChance: 1,
  },
  {
    id: 'ruler_of_universe_7th',
    name: 'Ruler Of Universe',
    icon: '<a:7thpathofuniverse:1577268321739476993>',
    rarity: 'LEGENDARY',
    spawnChance: 1,
  },

  // Mythic (0.35% spawn weight)
  {
    id: 'creator_of_dragons',
    name: 'Creator Of Dragons',
    icon: '<a:Creatorofdragons:1577456581237407885>',
    rarity: 'MYTHIC',
    spawnChance: 0.35,
  },

  // GOD (0.5% spawn weight each; 2x Mythic base stats)
  {
    id: 'god_of_universe',
    name: 'God Of Universe',
    icon: '<a:GodOfUniverse:1577267872605151272>',
    rarity: 'GOD',
    spawnChance: 0.5,
  },
  {
    id: 'god_of_infinite',
    name: 'God Of Infinite',
    icon: '<a:GodOfInfinite:1577267940569645156>',
    rarity: 'GOD',
    spawnChance: 0.5,
  },
  {
    id: 'god_of_time',
    name: 'God Of Time',
    icon: '<a:GodOfTime:1577267998526541886>',
    rarity: 'GOD',
    spawnChance: 0.5,
  },

  // Event Dragon (10% spawn chance during event)
  {
    id: 'klauss_baruda',
    name: 'Klauss Baruda',
    icon: '<a:KlaussBaruda:1577457663686480044>',
    rarity: 'EVENT',
    spawnChance: 10,
    eventOnly: true,
  },

  // Limited Anime Dragons (Rarity: EVENT, Anime Tag, obtainable until Dec 30)
  {
    id: 'the_great_storm_veldora',
    name: 'The Great Storm Veldora',
    icon: '<a:Veldoraa:1578002483978969098>',
    rarity: 'EVENT',
    spawnChance: 7,
    shinyChancePct: 0.5,
    lunarChancePct: 15,
    animeEvent: true,
    animeTag: true,
    limitedUntilMs: ANIME_EVENT_END_MS,
  },
  {
    id: 'seventh_balls_of_shenron',
    name: '7th Balls Of Shenron',
    icon: '<a:Shenron:1578014983625777335>',
    rarity: 'EVENT',
    spawnChance: 1,
    shinyChancePct: 0.35,
    lunarChancePct: 8,
    animeEvent: true,
    animeTag: true,
    limitedUntilMs: ANIME_EVENT_END_MS,
  },
  {
    id: 'kaido_the_strongest_beast',
    name: 'Kaido The Strongest Beast',
    icon: '<a:Kaidoo:1578018893476134943>',
    rarity: 'EVENT',
    spawnChance: 0.86,
    shinyChancePct: 0.25,
    lunarChancePct: 5,
    animeEvent: true,
    animeTag: true,
    limitedUntilMs: ANIME_EVENT_END_MS,
  },
  {
    id: 'void_king_ghidorah',
    name: 'Void King Ghidorah',
    icon: '<a:Ghidorah:1578002553923444736>',
    rarity: 'EVENT',
    spawnChance: 0.75,
    shinyChancePct: 0.18,
    lunarChancePct: 1,
    animeEvent: true,
    animeTag: true,
    limitedUntilMs: ANIME_EVENT_END_MS,
  },
  {
    id: 'aetherion_celestial_devourer',
    name: 'Aetherion Celestial Devourer',
    icon: '<a:Aetherion:1578014135315075082>',
    rarity: 'EVENT',
    spawnChance: 0.65,
    shinyChancePct: 0.15,
    lunarChancePct: 0.75,
    animeEvent: true,
    animeTag: true,
    limitedUntilMs: ANIME_EVENT_END_MS,
  },

  // Beta Tester Exclusive Dragon (Only via Beta Tester / Owner givedragon)
  {
    id: 'beta_dragon',
    name: 'Beta Dragon',
    icon: '<a:Betatesters:1577456524131832029>',
    rarity: 'EVENT',
    spawnChance: 0,
    betaOnly: true,
    guaranteedShiny: true,
    hasBetaBadge: true,
  },
];

function isAnimeEventActive(nowMs = Date.now()) {
  return Number(nowMs) <= ANIME_EVENT_END_MS;
}

function getDragonTemplateByIdOrName(query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return null;
  return (
    DRAGONS.find(
      (d) =>
        String(d.id).toLowerCase() === q ||
        String(d.name).toLowerCase() === q ||
        String(d.name).toLowerCase().includes(q)
    ) || null
  );
}

function getSpawnPool(includeEvent = false, nowMs = Date.now()) {
  const animeActive = isAnimeEventActive(nowMs);
  return DRAGONS.filter((d) => {
    if (d.betaOnly) return false;
    if (d.animeEvent) {
      const limitMs = Number(d.limitedUntilMs ?? ANIME_EVENT_END_MS);
      return animeActive && Number(nowMs) <= limitMs && Number(d.spawnChance || 0) > 0;
    }
    if (d.eventOnly && !includeEvent) return false;
    return Number(d.spawnChance || 0) > 0;
  });
}

function rollDragonEncounter(includeEvent = false, nowMs = Date.now()) {
  const pool = getSpawnPool(includeEvent, nowMs);
  const totalWeight = pool.reduce((sum, d) => sum + Number(d.spawnChance || 0), 0);
  let roll = Math.random() * totalWeight;

  for (const dragon of pool) {
    if (roll < Number(dragon.spawnChance || 0)) {
      const rarityData = RARITIES[dragon.rarity];
      return { ...dragon, rarityData };
    }
    roll -= Number(dragon.spawnChance || 0);
  }

  const fallback = pool[0] || DRAGONS[0];
  return { ...fallback, rarityData: RARITIES[fallback.rarity] };
}

function rollShinyChance(rarityKey, braceletBoostPct = 0, customShinyChancePct = null) {
  const rObj = RARITIES[String(rarityKey || 'COMMON').toUpperCase()] || RARITIES.COMMON;
  const basePct =
    customShinyChancePct !== null && customShinyChancePct !== undefined
      ? Number(customShinyChancePct)
      : Number(rObj.baseShinyChancePct ?? 0.21);
  const boostMult = 1 + Math.max(0, Number(braceletBoostPct || 0)) / 100;
  const finalPct = Math.min(100, basePct * boostMult);
  return Math.random() * 100 < finalPct;
}

function rollLunarMutation(hasLunarBracelet = false, customLunarChancePct = null) {
  if (!hasLunarBracelet) return false;
  const chancePct =
    customLunarChancePct !== null && customLunarChancePct !== undefined
      ? Number(customLunarChancePct)
      : 20; // Default 20% Lunar Mutation chance with Lunar Bracelet
  return Math.random() * 100 < Math.max(0, Math.min(100, chancePct));
}

function rollNerfedTpsPercentage(luckMultiplier = 1) {
  const luckBonus = Math.max(0, (Number(luckMultiplier || 1) - 1) * 0.15);
  const totalWeight = NERFED_TPS_BRACKETS.reduce((sum, b) => sum + b.weight, 0);
  let pick = Math.random() * totalWeight;
  let chosen = NERFED_TPS_BRACKETS[0];

  for (let i = 0; i < NERFED_TPS_BRACKETS.length; i += 1) {
    const bracket = NERFED_TPS_BRACKETS[i];
    const effectiveWeight =
      i >= 3 ? bracket.weight * (1 + luckBonus) : bracket.weight;
    if (pick <= effectiveWeight) {
      chosen = bracket;
      break;
    }
    pick -= effectiveWeight;
  }

  const rolled =
    chosen.minTps + Math.random() * Math.max(0, chosen.maxTps - chosen.minTps);
  return Math.max(10, Math.min(100, Number(rolled.toFixed(1))));
}

function rollDragonStats(rarityKey, luckMultiplier = 1, forceMax = false, maxStatsChancePct = 0, isLunar = false) {
  const upperKey = String(rarityKey || 'COMMON').toUpperCase();
  const rarityObj = RARITIES[upperKey] || RARITIES.COMMON;
  const ranges = rarityObj.stats;

  const shouldForceMax =
    Boolean(forceMax) || (Number(maxStatsChancePct || 0) > 0 && Math.random() * 100 < Number(maxStatsChancePct));

  const tpsPct = shouldForceMax ? 100 : rollNerfedTpsPercentage(luckMultiplier);
  const tpsRatio = Math.max(0.1, Math.min(1, tpsPct / 100));
  const lunarMult = isLunar ? 1.15 : 1; // +15% all base stats based on rarity (stacks with shiny)

  function rollStat({ min, max }) {
    if (shouldForceMax) {
      return Math.round(max * lunarMult);
    }
    const lo = Number(min ?? 1);
    const hi = Number(max ?? lo);
    if (hi <= lo) return Math.max(1, Math.round(lo * lunarMult));

    const jitter = 1 + (Math.random() - 0.5) * 0.06;
    const effectiveRatio = Math.max(0.1, Math.min(1, tpsRatio * jitter));
    const rawVal = lo + (hi - lo) * effectiveRatio;
    const clamped = Math.max(lo, Math.min(hi - 1, Math.round(rawVal)));
    return Math.max(1, Math.round(clamped * lunarMult));
  }

  return {
    hp: rollStat(ranges.hp),
    atk: rollStat(ranges.atk),
    def: rollStat(ranges.def),
    spd: rollStat(ranges.spd),
  };
}

function getScaledStats(dragonInstance) {
  const level = Math.max(1, Math.min(50, Number(dragonInstance?.level || 1)));
  const rebirths = Math.max(0, Math.min(5, Number(dragonInstance?.rebirths || 0)));
  const base = dragonInstance?.baseStats || { hp: 100, atk: 50, def: 20, spd: 10 };

  const growthMultiplier = 1 + (level - 1) * 0.05;
  const rebirthMultiplier = 1 + rebirths * 0.30;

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
  return 1000 + (Math.max(1, level) - 1) * 500;
}

function formatDragonDisplayName(dragon) {
  if (!dragon || typeof dragon !== 'object') return 'Unknown Dragon';

  const tpl =
    DRAGONS.find(
      (d) =>
        String(d.id).toLowerCase() === String(dragon.speciesId || dragon.id || '').toLowerCase() ||
        String(d.name).toLowerCase() === String(dragon.name || '').toLowerCase()
    ) || null;

  const isShiny = Boolean(dragon.shiny);
  const isLunar = Boolean(dragon.lunar);
  const isAnime = Boolean(dragon.animeTag || dragon.animeEvent || tpl?.animeTag || tpl?.animeEvent);
  const isBeta = Boolean(
    dragon.betaBadge ||
      dragon.speciesId === 'beta_dragon' ||
      dragon.id === 'beta_dragon' ||
      tpl?.betaOnly
  );

  const parts = [dragon.name];

  // Shiny icon is always first beside the dragon's name
  if (isShiny) {
    parts.push(SHINY_ICON);
  }
  if (isAnime) {
    parts.push(ANIME_TAG_ICON);
  }
  if (isBeta) {
    parts.push(BETA_ICON);
  }
  if (isLunar) {
    parts.push(LUNAR_ICON);
  }

  return parts.join(' ');
}

module.exports = {
  RARITIES,
  DRAGONS,
  NERFED_TPS_BRACKETS,
  ANIME_EVENT_END_MS,
  SHINY_ICON,
  LUNAR_ICON,
  BETA_ICON,
  ANIME_TAG_ICON,
  isAnimeEventActive,
  getDragonTemplateByIdOrName,
  getSpawnPool,
  rollDragonEncounter,
  rollShinyChance,
  rollLunarMutation,
  rollNerfedTpsPercentage,
  rollDragonStats,
  getScaledStats,
  getDragonTpsPercentage,
  getXpRequiredForLevel,
  formatDragonDisplayName,
};