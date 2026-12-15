const fs = require('fs');
const path = require('path');
const { RARITIES, DRAGONS } = require('../data/dragons');
const {
  MAX_EQUIPPED_NPC_SLOTS_DEFAULT,
  MAX_EQUIPPED_NPC_SLOTS_CAP,
  EXTRA_NPC_SLOT_COST_CASH,
  computeNpcMps,
} = require('../data/npcs');

const dbPath = path.join(__dirname, '../data/players.json');
const settingsPath = path.join(__dirname, '../data/bot_settings.json');
const MAX_SAFE_CASH = 1e300;

function sanitizeCashNumber(val, fallback = 0) {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.min(MAX_SAFE_CASH, n);
}

const DP_BASE_RANGES = {
  COMMON: { min: 1197, max: 1582, levelRate: 0.1 },
  RARE: { min: 2183, max: 3586, levelRate: 0.2 },
  EPIC: { min: 3416, max: 4101, levelRate: 0.3 },
  LEGENDARY: { min: 5381, max: 7282, levelRate: 0.5 },
  MYTHIC: { min: 15271, max: 23813, levelRate: 0.75 },
  GOD: { min: 30542, max: 47626, levelRate: 1.0 },
  EVENT: { min: 15271, max: 25000, levelRate: 0.75 },
};

const RANK_TIERS = [
  { name: 'Unranked', min: 0, max: 100, icon: '<:Unranked:1577267303064674314>' },
  { name: 'Bronze IV', min: 101, max: 299, icon: '<a:Bronze:1577267344579756032>' },
  { name: 'Bronze III', min: 300, max: 499, icon: '<a:Bronze:1577267344579756032>' },
  { name: 'Bronze II', min: 500, max: 799, icon: '<a:Bronze:1577267344579756032>' },
  { name: 'Bronze I', min: 800, max: 1099, icon: '<a:Bronze:1577267344579756032>' },
  { name: 'Silver V', min: 1100, max: 1299, icon: '<a:Silver:1577267403719712890>' },
  { name: 'Silver IV', min: 1300, max: 1599, icon: '<a:Silver:1577267403719712890>' },
  { name: 'Silver III', min: 1600, max: 1899, icon: '<a:Silver:1577267403719712890>' },
  { name: 'Silver II', min: 1900, max: 2099, icon: '<a:Silver:1577267403719712890>' },
  { name: 'Silver I', min: 2100, max: 2399, icon: '<a:Silver:1577267403719712890>' },
  { name: 'Gold VI', min: 2400, max: 2699, icon: '<a:Gold:1577267463106855003>' },
  { name: 'Gold V', min: 2700, max: 2999, icon: '<a:Gold:1577267463106855003>' },
  { name: 'Gold IV', min: 3000, max: 3199, icon: '<a:Gold:1577267463106855003>' },
  { name: 'Gold III', min: 3200, max: 3499, icon: '<a:Gold:1577267463106855003>' },
  { name: 'Gold II', min: 3500, max: 3799, icon: '<a:Gold:1577267463106855003>' },
  { name: 'Gold I', min: 3800, max: 4099, icon: '<a:Gold:1577267463106855003>' },
  { name: 'Diamond VII', min: 4100, max: 4299, icon: '<a:Diamond:1577267495201411163>' },
  { name: 'Diamond VI', min: 4300, max: 4599, icon: '<a:Diamond:1577267495201411163>' },
  { name: 'Diamond V', min: 4600, max: 4899, icon: '<a:Diamond:1577267495201411163>' },
  { name: 'Diamond IV', min: 4900, max: 5099, icon: '<a:Diamond:1577267495201411163>' },
  { name: 'Diamond III', min: 5100, max: 5399, icon: '<a:Diamond:1577267495201411163>' },
  { name: 'Diamond II', min: 5400, max: 5699, icon: '<a:Diamond:1577267495201411163>' },
  { name: 'Diamond I', min: 5700, max: 5999, icon: '<a:Diamond:1577267495201411163>' },
  { name: 'Ascending III', min: 6000, max: 6250, icon: '<a:Radiant:1577267538491089006>' },
  { name: 'Ascending II', min: 6251, max: 6600, icon: '<a:Radiant:1577267538491089006>' },
  { name: 'Ascending I', min: 6601, max: 6999, icon: '<a:Radiant:1577267538491089006>' },
  { name: 'Immortal', min: 7000, max: Infinity, icon: '<a:Immortal:1577267612499452040>' },
];

const EGG_ICON = '<:Dragonegg:1576872936369819748>';
const REBIRTH_ICON = '<:RebirthIcon:1576865024411050136>';
const MAX_PLAYER_LEVEL = 100;
const MAX_DRAGON_LEVEL = 50;
const MAX_DRAGON_REBIRTHS = 5;
const MAX_DP_RAW = 1e36;
const TESTER_INFINITE_AMOUNT = 999999999999;

const MAX_LUCK_UPGRADE_LEVEL = 10000;
const MAX_MONEY_UPGRADE_LEVEL = 1000;

const ISOLATED_MODE_KEYS = new Set([
  'coins',
  'dust',
  'eventCoins',
  'cash',
  'totalMoneyEarned',
  'playedTimeMs',
  'lastActiveAt',
  'npcSlotsUnlocked',
  'npcs',
  'equippedNpcs',
  'nextNpcId',
  'upgrades',
  'potions',
  'activeBuffs',
  'bracelets',
  'equippedBracelet',
  'exoticPity',
  'playerLevel',
  'playerXp',
  'points',
  'world',
  'worldWins',
  'badges',
  'activeDragonId',
  'eggs',
  'encountersCount',
  'talismans',
  'items',
  'dragons',
  'team',
  'nextDragonId',
  'journey',
  'totalDragonPower',
]);

const DP_SUFFIXES = [
  { value: 1e36, suffix: 'ddc' },
  { value: 1e33, suffix: 'Udc' },
  { value: 1e30, suffix: 'Dc' },
  { value: 1e27, suffix: 'No' },
  { value: 1e24, suffix: 'Sp' },
  { value: 1e21, suffix: 'Sx' },
  { value: 1e18, suffix: 'Qi' },
  { value: 1e15, suffix: 'Qd' },
  { value: 1e12, suffix: 'T' },
  { value: 1e9, suffix: 'B' },
  { value: 1e6, suffix: 'M' },
  { value: 1e3, suffix: 'K' },
];

function randInt(min, max) {
  const lo = Math.ceil(Number(min));
  const hi = Math.floor(Number(max));
  if (hi <= lo) return lo;
  return Math.floor(Math.random() * (hi - lo + 1)) + lo;
}

function getDpRangeForRarity(rarityKey) {
  return DP_BASE_RANGES[rarityKey] || DP_BASE_RANGES.COMMON;
}

function ensureDir(filePath) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function loadDB() {
  ensureDir(dbPath);
  if (!fs.existsSync(dbPath)) {
    fs.writeFileSync(dbPath, JSON.stringify({}, null, 2));
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveDB(data) {
  ensureDir(dbPath);
  fs.writeFileSync(dbPath, JSON.stringify(data, null, 2));
}

function wipeAllUsersDB() {
  saveDB({});
}

function getBotMaintenance() {
  const fallback = {
    disabled: false,
    reason: 'Bot is currently under maintenance.',
    updatedAt: null,
  };
  ensureDir(settingsPath);
  if (!fs.existsSync(settingsPath)) {
    fs.writeFileSync(settingsPath, JSON.stringify(fallback, null, 2));
    return fallback;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    const hasReason = typeof parsed?.reason === 'string' && parsed.reason.trim();
    return {
      disabled: Boolean(parsed?.disabled),
      reason: hasReason ? parsed.reason.trim() : fallback.reason,
      updatedAt: parsed?.updatedAt || null,
    };
  } catch {
    return fallback;
  }
}

function setBotMaintenance(disabled, reason = 'Bot is currently under maintenance.') {
  ensureDir(settingsPath);
  const cleanReason =
    typeof reason === 'string' && reason.trim()
      ? reason.trim()
      : 'Bot is currently under maintenance.';
  const next = {
    disabled: Boolean(disabled),
    reason: cleanReason,
    updatedAt: Date.now(),
  };
  fs.writeFileSync(settingsPath, JSON.stringify(next, null, 2));
  return next;
}

function generateUniqueUserCode(db = {}, currentId = null) {
  const used = new Set(
    Object.entries(db)
      .filter(([id]) => !currentId || String(id) !== String(currentId))
      .map(([, rec]) => String(rec?.userCode || ''))
      .filter((code) => /^\d{7}$/.test(code))
  );

  let code = '';
  do {
    code = String(randInt(1000000, 9999999));
  } while (used.has(code));

  return code;
}

function computeDragonPowerValue(dragon) {
  if (!dragon || typeof dragon !== 'object') return 0;
  const rarityKey = RARITIES[dragon.rarity] ? dragon.rarity : 'COMMON';
  const cfg = getDpRangeForRarity(rarityKey);
  const basePower = Number(dragon.basePower ?? cfg.min);
  const level = Math.max(1, Math.min(MAX_DRAGON_LEVEL, Number(dragon.level || 1)));
  const rebirths = Math.max(0, Math.min(MAX_DRAGON_REBIRTHS, Number(dragon.rebirths || 0)));

  const statSum =
    Number(dragon.baseStats?.hp || 100) +
    Number(dragon.baseStats?.atk || 50) +
    Number(dragon.baseStats?.def || 20) +
    Number(dragon.baseStats?.spd || 10);

  const levelUpBonus = Math.max(0, level - 1) * statSum * cfg.levelRate;
  const rebirthMult = 1 + rebirths * 0.3;

  return Math.max(0, (basePower + levelUpBonus) * rebirthMult);
}

function computeTotalDragonPowerRaw(container) {
  const dragons = Array.isArray(container?.dragons) ? container.dragons : [];
  let sum = 0;
  for (const d of dragons) {
    sum += computeDragonPowerValue(d);
  }
  return Math.max(0, Math.min(MAX_DP_RAW, sum));
}

function formatDragonPower(rawValue) {
  const val = Math.max(0, Math.min(MAX_DP_RAW, Number(rawValue || 0)));
  if (val >= MAX_DP_RAW) return '1ddc';

  for (const item of DP_SUFFIXES) {
    if (val >= item.value) {
      const scaled = val / item.value;
      const formatted =
        scaled >= 100
          ? scaled.toFixed(0)
          : scaled >= 10
            ? scaled.toFixed(1)
            : scaled.toFixed(2);
      return `${formatted.replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')}${item.suffix}`;
    }
  }
  return Math.floor(val).toLocaleString();
}

function buildMaxStatsForRarity(rarityKey) {
  const rObj = RARITIES[rarityKey] || RARITIES.COMMON;
  const s = rObj.stats || {};
  return {
    hp: Number(s.hp?.max ?? 500),
    atk: Number(s.atk?.max ?? 105),
    def: Number(s.def?.max ?? 50),
    spd: Math.min(31, Number(s.spd?.max ?? 30)),
  };
}

function buildTesterDragonsRoster(existingDragons = []) {
  const bySpecies = new Map();
  for (const d of existingDragons) {
    if (d?.speciesId && !bySpecies.has(String(d.speciesId))) {
      bySpecies.set(String(d.speciesId), d);
    }
  }

  return DRAGONS.map((species, idx) => {
    const rarityKey = RARITIES[species.rarity] ? species.rarity : 'COMMON';
    const dpCfg = getDpRangeForRarity(rarityKey);
    const prev = bySpecies.get(String(species.id));
    const isBetaSpecies =
      String(species.id) === 'beta_dragon' || Boolean(species.hasBetaBadge);

    return {
      ...(prev || {}),
      id: idx + 1,
      speciesId: species.id,
      name: species.name,
      icon: species.icon,
      rarity: rarityKey,
      shiny: true,
      lunar: Boolean(prev?.lunar),
      betaBadge: isBetaSpecies || Boolean(prev?.betaBadge),
      rebirths: MAX_DRAGON_REBIRTHS,
      level: MAX_DRAGON_LEVEL,
      xp: 0,
      baseStats: buildMaxStatsForRarity(rarityKey),
      basePower: dpCfg.max,
    };
  });
}

function normalizeBanInfo(rawBan) {
  if (!rawBan || typeof rawBan !== 'object' || !rawBan.active) return null;
  const hasReason = typeof rawBan.reason === 'string' && rawBan.reason.trim();
  return {
    active: true,
    permanent: Boolean(rawBan.permanent),
    expiresAt: rawBan.permanent ? null : Number(rawBan.expiresAt || 0) || null,
    reason: hasReason ? rawBan.reason.trim() : 'Banned by admin',
    bannedAt: Number(rawBan.bannedAt || Date.now()),
  };
}

function normalizeDragonItem(d, idx) {
  const rarityKey = RARITIES[d.rarity] ? d.rarity : 'COMMON';
  const level = Math.max(1, Math.min(MAX_DRAGON_LEVEL, Number(d.level || 1)));
  const rebirths = Math.max(0, Math.min(MAX_DRAGON_REBIRTHS, Number(d.rebirths || 0)));
  const baseStats =
    d.baseStats && typeof d.baseStats === 'object'
      ? {
          hp: Number(d.baseStats.hp ?? 100),
          atk: Number(d.baseStats.atk ?? 50),
          def: Number(d.baseStats.def ?? 20),
          spd: Math.min(31, Math.max(1, Number(d.baseStats.spd ?? 10))),
        }
      : { hp: 100, atk: 50, def: 20, spd: 10 };

  const dpInfo = getDpRangeForRarity(rarityKey);
  const basePower =
    typeof d.basePower === 'number' && Number.isFinite(d.basePower)
      ? d.basePower
      : randInt(dpInfo.min, dpInfo.max);

  const isBeta = String(d.speciesId || '') === 'beta_dragon' || Boolean(d.betaBadge);

  return {
    ...d,
    id: Number(d.id || idx + 1),
    speciesId: d.speciesId || d.id || 'maiden',
    name: d.name || 'Maiden',
    icon: d.icon || '<a:MaidenDragon:1576849741134823545>',
    rarity: rarityKey,
    shiny: isBeta ? true : Boolean(d.shiny),
    lunar: Boolean(d.lunar),
    betaBadge: isBeta,
    rebirths,
    level,
    xp: Math.max(0, Number(d.xp || 0)),
    baseStats,
    basePower,
  };
}

function normalizeNpcItem(n, idx) {
  const item = n && typeof n === 'object' ? n : {};
  const rawTrait = item.traitId;
  const cleanTrait =
    rawTrait === null ||
    rawTrait === undefined ||
    String(rawTrait).trim() === '' ||
    String(rawTrait).trim().toLowerCase() === 'none'
      ? null
      : String(rawTrait).trim();

  const rawTier = item.tierKey;
  const cleanTier =
    rawTier === null ||
    rawTier === undefined ||
    String(rawTier).trim() === '' ||
    String(rawTier).trim().toLowerCase() === 'none'
      ? 'None'
      : String(rawTier).trim();

  return {
    ...item,
    id: Number(item.id || idx + 1),
    speciesId: String(item.speciesId || 'kazelor_sivux'),
    baseSpeciesId: String(item.baseSpeciesId || item.speciesId || 'kazelor_sivux'),
    name: String(item.name || 'Kazelor Sivux'),
    icon: String(item.icon || '<:Kazelor:1581477012542062825>'),
    baseMps: Number.isFinite(Number(item.baseMps)) ? Number(item.baseMps) : 1000,
    moneyBonusPct: Number.isFinite(Number(item.moneyBonusPct)) ? Number(item.moneyBonusPct) : 0,
    isSecret: Boolean(item.isSecret),
    variantId: item.variantId ? String(item.variantId) : null,
    mutationIds: Array.isArray(item.mutationIds)
      ? item.mutationIds.map((m) => String(m))
      : [],
    tierKey: cleanTier,
    traitId: cleanTrait,
    level: Math.max(1, Number(item.level || 1)),
    abilityTitle: item.abilityTitle || '',
    abilityDescription: item.abilityDescription || '',
    perks: item.perks && typeof item.perks === 'object' ? { ...item.perks } : {},
  };
}

function normalizeUpgrades(rawUpgrades) {
  const u = rawUpgrades && typeof rawUpgrades === 'object' ? rawUpgrades : {};
  return {
    luck: Math.max(0, Math.min(MAX_LUCK_UPGRADE_LEVEL, Math.floor(Number(u.luck || 0)))),
    money: Math.max(0, Math.min(MAX_MONEY_UPGRADE_LEVEL, Math.floor(Number(u.money || 0)))),
  };
}

function normalizePotions(rawPotions) {
  const p = rawPotions && typeof rawPotions === 'object' ? rawPotions : {};
  return {
    luck_potion: Math.max(0, Math.floor(Number(p.luck_potion || 0))),
    damage_potion: Math.max(0, Math.floor(Number(p.damage_potion || 0))),
    coin_potion: Math.max(0, Math.floor(Number(p.coin_potion || 0))),
    trait_potion: Math.max(0, Math.floor(Number(p.trait_potion || 0))),
  };
}

function normalizeActiveBuffs(rawBuffs) {
  const b = rawBuffs && typeof rawBuffs === 'object' ? rawBuffs : {};
  const now = Date.now();
  return {
    luckUntil: Number(b.luckUntil || 0) > now ? Number(b.luckUntil) : 0,
    damageUntil: Number(b.damageUntil || 0) > now ? Number(b.damageUntil) : 0,
    cashUntil: Number(b.cashUntil || 0) > now ? Number(b.cashUntil) : 0,
    traitLuckUntil: Number(b.traitLuckUntil || 0) > now ? Number(b.traitLuckUntil) : 0,
  };
}

function createZeroSandboxState(opts = {}) {
  const dragons = Array.isArray(opts.dragons) ? opts.dragons.map(normalizeDragonItem) : [];
  const team = Array.isArray(opts.team) ? opts.team : [];
  const badges = Array.isArray(opts.badges) ? opts.badges : [];
  const eggs = Array.isArray(opts.eggs) ? opts.eggs : [];

  const npcs = Array.isArray(opts.npcs) ? opts.npcs.map(normalizeNpcItem) : [];
  const npcSlotsUnlocked = Math.max(
    MAX_EQUIPPED_NPC_SLOTS_DEFAULT,
    Math.min(
      MAX_EQUIPPED_NPC_SLOTS_CAP,
      Math.floor(Number(opts.npcSlotsUnlocked ?? MAX_EQUIPPED_NPC_SLOTS_DEFAULT))
    )
  );
  const ownedNpcIds = new Set(npcs.map((n) => Number(n.id)));
  const equippedNpcs = Array.isArray(opts.equippedNpcs)
    ? opts.equippedNpcs
        .map(Number)
        .filter((id) => Number.isFinite(id) && ownedNpcIds.has(id))
        .slice(0, npcSlotsUnlocked)
    : [];
  const maxNpcId = npcs.reduce((m, n) => Math.max(m, Number(n?.id || 0)), 0);

  const bracelets = {
    common_bracelet: 0,
    blue_bracelet: 0,
    green_bracelet: 0,
    ruby_bracelet: 0,
    lunar_bracelet: 0,
    ...(opts.bracelets && typeof opts.bracelets === 'object' ? opts.bracelets : {}),
  };

  const hasBraceletStock =
    typeof opts.equippedBracelet === 'string' &&
    Object.prototype.hasOwnProperty.call(bracelets, opts.equippedBracelet) &&
    Number(bracelets[opts.equippedBracelet] || 0) > 0;

  const maxDragonId = dragons.reduce((m, d) => Math.max(m, Number(d?.id || 0)), 0);
  const cashVal = sanitizeCashNumber(opts.cash, 0);
  const totalMoneyVal = Math.max(cashVal, sanitizeCashNumber(opts.totalMoneyEarned, cashVal));

  const state = {
    coins: Number.isFinite(Number(opts.coins)) ? Math.max(0, Number(opts.coins)) : 0,
    dust: Number.isFinite(Number(opts.dust)) ? Math.max(0, Number(opts.dust)) : 0,
    eventCoins: Number.isFinite(Number(opts.eventCoins))
      ? Math.max(0, Number(opts.eventCoins))
      : 0,
    cash: cashVal,
    totalMoneyEarned: totalMoneyVal,
    playedTimeMs: Number.isFinite(Number(opts.playedTimeMs))
      ? Math.max(0, Number(opts.playedTimeMs))
      : 0,
    lastActiveAt: Number.isFinite(Number(opts.lastActiveAt)) && Number(opts.lastActiveAt) > 0
      ? Number(opts.lastActiveAt)
      : Date.now(),
    npcSlotsUnlocked,
    npcs,
    equippedNpcs,
    nextNpcId: Math.max(npcs.length + 1, maxNpcId + 1, Number(opts.nextNpcId || 1)),
    upgrades: normalizeUpgrades(opts.upgrades),
    potions: normalizePotions(opts.potions),
    activeBuffs: normalizeActiveBuffs(opts.activeBuffs),
    bracelets,
    equippedBracelet: hasBraceletStock ? opts.equippedBracelet : null,
    exoticPity: Number.isFinite(Number(opts.exoticPity)) ? Number(opts.exoticPity) : 0,
    playerLevel: Math.max(1, Math.min(MAX_PLAYER_LEVEL, Number(opts.playerLevel || 1))),
    playerXp: Math.max(0, Number(opts.playerXp || 0)),
    points: Number.isFinite(Number(opts.points)) ? Math.max(0, Number(opts.points)) : 0,
    world: Math.max(1, Number(opts.world || 1)),
    worldWins: Math.max(0, Number(opts.worldWins || 0)),
    badges,
    activeDragonId:
      typeof opts.activeDragonId === 'number' &&
      dragons.some((d) => d.id === opts.activeDragonId)
        ? opts.activeDragonId
        : dragons[0]?.id || null,
    eggs,
    encountersCount: Math.max(0, Number(opts.encountersCount || 0)),
    talismans: {
      common: 0,
      rare: 0,
      epic: 0,
      master: 0,
      exotic: 0,
      ...(opts.talismans && typeof opts.talismans === 'object' ? opts.talismans : {}),
    },
    items: {
      apple: 0,
      bread: 0,
      golden_apple: 0,
      rainbow_apple: 0,
      devil_apple: 0,
      mutation_charm: 0,
      dragon_trait: 0,
      mutation_trait: 0,
      ...(opts.items && typeof opts.items === 'object' ? opts.items : {}),
    },
    dragons,
    team,
    nextDragonId: Math.max(dragons.length + 1, maxDragonId + 1, Number(opts.nextDragonId || 1)),
    journey: opts.journey && typeof opts.journey === 'object' ? opts.journey : {},
  };

  state.totalDragonPower = computeTotalDragonPowerRaw(state);
  return state;
}

function createFreshZeroProfile() {
  return createZeroSandboxState({
    coins: 0,
    dust: 0,
    eventCoins: 0,
    cash: 0,
    totalMoneyEarned: 0,
    playedTimeMs: 0,
    lastActiveAt: Date.now(),
    npcSlotsUnlocked: MAX_EQUIPPED_NPC_SLOTS_DEFAULT,
    npcs: [],
    equippedNpcs: [],
    nextNpcId: 1,
    upgrades: { luck: 0, money: 0 },
    potions: { luck_potion: 0, damage_potion: 0, coin_potion: 0, trait_potion: 0 },
    activeBuffs: {},
    points: 0,
    playerLevel: 1,
    playerXp: 0,
    dragons: [],
    team: [],
    eggs: [],
    activeDragonId: null,
    encountersCount: 0,
    exoticPity: 0,
    world: 1,
    worldWins: 0,
    badges: [],
    journey: {},
  });
}

function buildSnapshotFromSource(src = {}) {
  const cashVal = sanitizeCashNumber(src.cash, 0);
  const totalMoneyVal = Math.max(cashVal, sanitizeCashNumber(src.totalMoneyEarned, cashVal));

  return {
    coins: Number.isFinite(Number(src.coins)) ? Math.max(0, Number(src.coins)) : 0,
    dust: Number.isFinite(Number(src.dust)) ? Math.max(0, Number(src.dust)) : 0,
    eventCoins: Number.isFinite(Number(src.eventCoins)) ? Math.max(0, Number(src.eventCoins)) : 0,
    cash: cashVal,
    totalMoneyEarned: totalMoneyVal,
    playedTimeMs: Number.isFinite(Number(src.playedTimeMs))
      ? Math.max(0, Number(src.playedTimeMs))
      : 0,
    lastActiveAt: Number.isFinite(Number(src.lastActiveAt)) && Number(src.lastActiveAt) > 0
      ? Number(src.lastActiveAt)
      : Date.now(),
    npcSlotsUnlocked: Math.max(
      MAX_EQUIPPED_NPC_SLOTS_DEFAULT,
      Math.min(
        MAX_EQUIPPED_NPC_SLOTS_CAP,
        Math.floor(Number(src.npcSlotsUnlocked ?? MAX_EQUIPPED_NPC_SLOTS_DEFAULT))
      )
    ),
    npcs: Array.isArray(src.npcs)
      ? JSON.parse(JSON.stringify(src.npcs)).map(normalizeNpcItem)
      : [],
    equippedNpcs: Array.isArray(src.equippedNpcs)
      ? JSON.parse(JSON.stringify(src.equippedNpcs)).map(Number)
      : [],
    nextNpcId: Number(src.nextNpcId || 1),
    upgrades: normalizeUpgrades(src.upgrades),
    potions: normalizePotions(src.potions),
    activeBuffs: normalizeActiveBuffs(src.activeBuffs),
    bracelets:
      src.bracelets && typeof src.bracelets === 'object'
        ? JSON.parse(JSON.stringify(src.bracelets))
        : {},
    equippedBracelet: src.equippedBracelet ?? null,
    exoticPity: Number.isFinite(Number(src.exoticPity)) ? Number(src.exoticPity) : 0,
    playerLevel: Math.max(1, Math.min(MAX_PLAYER_LEVEL, Number(src.playerLevel || 1))),
    playerXp: Math.max(0, Number(src.playerXp || 0)),
    points: Number.isFinite(Number(src.points)) ? Math.max(0, Number(src.points)) : 0,
    world: Math.max(1, Number(src.world || 1)),
    worldWins: Math.max(0, Number(src.worldWins || 0)),
    badges: Array.isArray(src.badges) ? JSON.parse(JSON.stringify(src.badges)) : [],
    activeDragonId: src.activeDragonId ?? null,
    eggs: Array.isArray(src.eggs) ? JSON.parse(JSON.stringify(src.eggs)) : [],
    encountersCount: Math.max(0, Number(src.encountersCount || 0)),
    talismans:
      src.talismans && typeof src.talismans === 'object'
        ? JSON.parse(JSON.stringify(src.talismans))
        : {},
    items:
      src.items && typeof src.items === 'object'
        ? JSON.parse(JSON.stringify(src.items))
        : {},
    dragons: Array.isArray(src.dragons)
      ? JSON.parse(JSON.stringify(src.dragons)).map(normalizeDragonItem)
      : [],
    team: Array.isArray(src.team) ? JSON.parse(JSON.stringify(src.team)) : [],
    nextDragonId: Number(src.nextDragonId || 1),
    journey:
      src.journey && typeof src.journey === 'object'
        ? JSON.parse(JSON.stringify(src.journey))
        : {},
  };
}

function hasMeaningfulProgress(snap) {
  if (!snap || typeof snap !== 'object') return false;
  return (
    Number(snap.coins || 0) > 0 ||
    Number(snap.dust || 0) > 0 ||
    Number(snap.eventCoins || 0) > 0 ||
    Number(snap.cash || 0) > 0 ||
    Number(snap.points || 0) > 0 ||
    Number(snap.playerXp || 0) > 0 ||
    Number(snap.playerLevel || 1) > 1 ||
    (Array.isArray(snap.dragons) && snap.dragons.length > 0) ||
    (Array.isArray(snap.npcs) && snap.npcs.length > 0) ||
    (Array.isArray(snap.eggs) && snap.eggs.length > 0)
  );
}

function getActiveSandboxContainer(userRecord) {
  if (!userRecord || typeof userRecord !== 'object') return null;
  if (userRecord.devsMode) {
    if (!userRecord.devProfile || typeof userRecord.devProfile !== 'object') {
      userRecord.devProfile = createFreshZeroProfile();
    }
    return userRecord.devProfile;
  }
  if (userRecord.testerMode) {
    if (!userRecord.testerProfile || typeof userRecord.testerProfile !== 'object') {
      userRecord.testerProfile = createZeroSandboxState();
    }
    return userRecord.testerProfile;
  }
  return null;
}

function wrapEffectiveUser(userRecord) {
  if (!userRecord || typeof userRecord !== 'object') return userRecord;
  const activeSandbox = getActiveSandboxContainer(userRecord);
  if (!activeSandbox) return userRecord;

  return new Proxy(userRecord, {
    get(target, prop) {
      if (ISOLATED_MODE_KEYS.has(prop)) {
        return activeSandbox[prop];
      }
      return target[prop];
    },
    set(target, prop, value) {
      if (ISOLATED_MODE_KEYS.has(prop)) {
        activeSandbox[prop] = value;
        return true;
      }
      target[prop] = value;
      return true;
    },
  });
}

function normalizeUserRecord(raw = {}, existingDb = null, userId = null) {
  const u = raw && typeof raw === 'object' ? raw : {};
  const existingCode = String(u.userCode || '').trim();
  const userCode = /^\d{7}$/.test(existingCode)
    ? existingCode
    : generateUniqueUserCode(existingDb || {}, userId);

  const isDevs = Boolean(u.devsMode);
  const isTester = Boolean(u.testerMode);

  let mainBackup =
    u.mainBackup && typeof u.mainBackup === 'object'
      ? buildSnapshotFromSource(u.mainBackup)
      : null;

  if (u.testerBackup && typeof u.testerBackup === 'object') {
    const legacyBackup = buildSnapshotFromSource(u.testerBackup);
    if (!mainBackup || hasMeaningfulProgress(legacyBackup)) {
      mainBackup = legacyBackup;
    }
  }

  let mainSource = buildSnapshotFromSource(u);

  if (isTester || isDevs) {
    if (!mainBackup) {
      mainBackup = buildSnapshotFromSource(u);
    }
    mainSource = buildSnapshotFromSource(mainBackup);
  } else if (mainBackup) {
    mainBackup = buildSnapshotFromSource(mainSource);
  }

  const mainState = createZeroSandboxState(mainSource);

  const devState = createZeroSandboxState(
    u.devProfile && typeof u.devProfile === 'object' ? u.devProfile : {}
  );

  const testerBase =
    u.testerProfile && typeof u.testerProfile === 'object' ? u.testerProfile : {};
  const testerDragons = isTester
    ? buildTesterDragonsRoster(testerBase.dragons || [])
    : Array.isArray(testerBase.dragons)
      ? testerBase.dragons
      : [];

  const testerState = createZeroSandboxState({
    ...testerBase,
    coins: isTester ? TESTER_INFINITE_AMOUNT : testerBase.coins ?? 0,
    dust: isTester ? TESTER_INFINITE_AMOUNT : testerBase.dust ?? 0,
    eventCoins: isTester ? TESTER_INFINITE_AMOUNT : testerBase.eventCoins ?? 0,
    cash: isTester ? 1e42 : testerBase.cash ?? 0,
    totalMoneyEarned: isTester ? 1e42 : testerBase.totalMoneyEarned ?? 0,
    npcSlotsUnlocked: isTester
      ? MAX_EQUIPPED_NPC_SLOTS_CAP
      : testerBase.npcSlotsUnlocked ?? MAX_EQUIPPED_NPC_SLOTS_DEFAULT,
    playerLevel: isTester ? MAX_PLAYER_LEVEL : testerBase.playerLevel ?? 1,
    playerXp: isTester ? 0 : testerBase.playerXp ?? 0,
    dragons: testerDragons,
    team: isTester
      ? testerDragons.slice(0, 3).map((d) => d.id)
      : Array.isArray(testerBase.team)
        ? testerBase.team
        : [],
    activeDragonId: isTester
      ? testerDragons[0]?.id || null
      : testerBase.activeDragonId ?? null,
    talismans: isTester
      ? {
          common: TESTER_INFINITE_AMOUNT,
          rare: TESTER_INFINITE_AMOUNT,
          epic: TESTER_INFINITE_AMOUNT,
          master: TESTER_INFINITE_AMOUNT,
          exotic: TESTER_INFINITE_AMOUNT,
        }
      : testerBase.talismans,
  });

  return {
    userCode,
    ban: normalizeBanInfo(u.ban),
    devsMode: isDevs,
    devProfile: devState,
    testerMode: isTester,
    testerProfile: testerState,
    mainBackup: mainBackup || buildSnapshotFromSource(mainState),
    betaDragonClaimed: Boolean(u.betaDragonClaimed),
    coins: mainState.coins,
    dust: mainState.dust,
    eventCoins: mainState.eventCoins,
    cash: mainState.cash,
    totalMoneyEarned: mainState.totalMoneyEarned,
    playedTimeMs: mainState.playedTimeMs,
    lastActiveAt: mainState.lastActiveAt,
    npcSlotsUnlocked: mainState.npcSlotsUnlocked,
    npcs: mainState.npcs,
    equippedNpcs: mainState.equippedNpcs,
    nextNpcId: mainState.nextNpcId,
    upgrades: mainState.upgrades,
    potions: mainState.potions,
    activeBuffs: mainState.activeBuffs,
    bracelets: mainState.bracelets,
    equippedBracelet: mainState.equippedBracelet,
    exoticPity: mainState.exoticPity,
    playerLevel: mainState.playerLevel,
    playerXp: mainState.playerXp,
    points: mainState.points,
    world: mainState.world,
    worldWins: mainState.worldWins,
    badges: mainState.badges,
    activeDragonId: mainState.activeDragonId,
    eggs: mainState.eggs,
    encountersCount: mainState.encountersCount,
    talismans: mainState.talismans,
    items: mainState.items,
    dragons: mainState.dragons,
    team: mainState.team,
    nextDragonId: mainState.nextDragonId,
    journey: mainState.journey,
    totalDragonPower: mainState.totalDragonPower,
  };
}

function finalizeRecordBeforeSave(rec) {
  rec.totalDragonPower = computeTotalDragonPowerRaw(rec);
  rec.cash = sanitizeCashNumber(rec.cash, 0);
  rec.totalMoneyEarned = Math.max(
    sanitizeCashNumber(rec.totalMoneyEarned, 0),
    rec.cash
  );
  if (rec.devProfile) {
    rec.devProfile.totalDragonPower = computeTotalDragonPowerRaw(rec.devProfile);
    rec.devProfile.cash = sanitizeCashNumber(rec.devProfile.cash, 0);
    rec.devProfile.totalMoneyEarned = Math.max(
      sanitizeCashNumber(rec.devProfile.totalMoneyEarned, 0),
      rec.devProfile.cash
    );
  }
  if (rec.testerProfile) {
    rec.testerProfile.totalDragonPower = computeTotalDragonPowerRaw(rec.testerProfile);
    rec.testerProfile.cash = sanitizeCashNumber(rec.testerProfile.cash, 0);
    rec.testerProfile.totalMoneyEarned = Math.max(
      sanitizeCashNumber(rec.testerProfile.totalMoneyEarned, 0),
      rec.testerProfile.cash
    );
  }
  if (!rec.devsMode && !rec.testerMode) {
    rec.mainBackup = buildSnapshotFromSource(rec);
  }
  return rec;
}

// --- NPC, Cash, MPS & Upgrade Helpers ---

function getUserTotalMps(user) {
  const npcs = Array.isArray(user?.npcs) ? user.npcs : [];
  const slotCap = Math.max(
    MAX_EQUIPPED_NPC_SLOTS_DEFAULT,
    Math.min(
      MAX_EQUIPPED_NPC_SLOTS_CAP,
      Number(user?.npcSlotsUnlocked ?? MAX_EQUIPPED_NPC_SLOTS_DEFAULT)
    )
  );
  const equippedIds = Array.isArray(user?.equippedNpcs)
    ? user.equippedNpcs.map(Number).slice(0, slotCap)
    : [];

  let total = 0;
  for (const id of equippedIds) {
    const npcObj = npcs.find((n) => Number(n.id) === id);
    if (npcObj) {
      total = Math.min(MAX_SAFE_CASH, total + computeNpcMps(npcObj, user?.upgrades || {}));
    }
  }
  return total;
}

function syncUserActivityAndMps(userId) {
  const now = Date.now();
  return updateUser(userId, (u) => {
    const prevActive = Number(u.lastActiveAt || now);
    const deltaMs = Math.max(0, now - prevActive);
    const cappedDeltaMs = Math.min(deltaMs, 24 * 60 * 60 * 1000);
    const elapsedSec = Math.floor(cappedDeltaMs / 1000);

    u.playedTimeMs = Number(u.playedTimeMs || 0) + cappedDeltaMs;
    u.lastActiveAt = now;

    const currentCash = sanitizeCashNumber(u.cash, 0);
    const mps = getUserTotalMps(u);
    if (elapsedSec > 0 && mps > 0) {
      const cashBuffMult = Number(u.activeBuffs?.cashUntil || 0) > now ? 2 : 1;
      const earned = Math.min(MAX_SAFE_CASH, elapsedSec * mps * cashBuffMult);
      u.cash = Math.min(MAX_SAFE_CASH, currentCash + earned);
    } else {
      u.cash = currentCash;
    }

    u.totalMoneyEarned = Math.max(
      sanitizeCashNumber(u.totalMoneyEarned, 0),
      Number(u.cash || 0)
    );

    u.activeBuffs = normalizeActiveBuffs(u.activeBuffs);
    return u;
  });
}

function addNpcToUser(userId, npcData = {}, options = {}) {
  let createdNpc = null;
  updateUser(userId, (u) => {
    const list = Array.isArray(u.npcs) ? u.npcs : [];
    const id = Number(u.nextNpcId || 1);
    createdNpc = normalizeNpcItem({ ...npcData, id }, list.length);
    list.push(createdNpc);
    u.npcs = list;
    u.nextNpcId = id + 1;

    const slotCap = Math.max(
      MAX_EQUIPPED_NPC_SLOTS_DEFAULT,
      Math.min(
        MAX_EQUIPPED_NPC_SLOTS_CAP,
        Number(u.npcSlotsUnlocked ?? MAX_EQUIPPED_NPC_SLOTS_DEFAULT)
      )
    );
    const equipped = Array.isArray(u.equippedNpcs) ? [...u.equippedNpcs] : [];
    if (options.autoEquip && equipped.length < slotCap && !equipped.includes(createdNpc.id)) {
      equipped.push(createdNpc.id);
      u.equippedNpcs = equipped;
    }
    return u;
  });
  return createdNpc;
}

function getLuckUpgradeCost(currentLevel) {
  const lv = Math.max(0, Math.min(MAX_LUCK_UPGRADE_LEVEL, Number(currentLevel || 0)));
  if (lv >= MAX_LUCK_UPGRADE_LEVEL) return null;
  const minCost = 2000;
  const maxCost = 1e126;
  const ratio = lv / MAX_LUCK_UPGRADE_LEVEL;
  return minCost * Math.pow(maxCost / minCost, ratio);
}

function getMoneyUpgradeCost(currentLevel) {
  const lv = Math.max(0, Math.min(MAX_MONEY_UPGRADE_LEVEL, Number(currentLevel || 0)));
  if (lv >= MAX_MONEY_UPGRADE_LEVEL) return null;
  const minCost = 500;
  const maxCost = 1e12;
  const ratio = lv / MAX_MONEY_UPGRADE_LEVEL;
  return minCost * Math.pow(maxCost / minCost, ratio);
}

function getEffectiveLuckMultiplier(user) {
  const luckLv = Math.max(0, Number(user?.upgrades?.luck || 0));
  let mult = 1 + luckLv * 0.5;
  if (Number(user?.activeBuffs?.luckUntil || 0) > Date.now()) {
    mult *= 2;
  }
  return mult;
}

function grantBetaTesterDragonOnce(userId) {
  let granted = false;
  let betaDragon = null;

  const db = loadDB();
  const key = String(userId);
  const current = normalizeUserRecord(db[key], db, key);

  if (current.betaDragonClaimed) {
    return { granted: false, dragon: null };
  }

  const betaSpecies = DRAGONS.find((d) => d.id === 'beta_dragon') || {
    id: 'beta_dragon',
    name: 'Beta Dragon',
    icon: '<a:Betatesters:1577456524131832029>',
    rarity: 'EVENT',
  };

  const baseSource = current.mainBackup || current;
  const mainDragons = Array.isArray(baseSource.dragons) ? [...baseSource.dragons] : [];
  const nextId =
    mainDragons.reduce((maxId, d) => Math.max(maxId, Number(d?.id || 0)), 0) + 1;

  betaDragon = normalizeDragonItem(
    {
      id: nextId,
      speciesId: betaSpecies.id,
      name: betaSpecies.name,
      icon: betaSpecies.icon,
      rarity: 'EVENT',
      shiny: true,
      lunar: false,
      betaBadge: true,
      rebirths: 0,
      level: 1,
      xp: 0,
      baseStats: buildMaxStatsForRarity('EVENT'),
      basePower: getDpRangeForRarity('EVENT').max,
      caughtAt: new Date().toLocaleString('en-US', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }),
    },
    nextId - 1
  );

  mainDragons.push(betaDragon);
  const nextMain = {
    ...baseSource,
    dragons: mainDragons,
    nextDragonId: nextId + 1,
    activeDragonId: baseSource.activeDragonId || betaDragon.id,
  };

  current.mainBackup = buildSnapshotFromSource(nextMain);
  if (!current.devsMode && !current.testerMode) {
    Object.assign(current, nextMain);
  }
  current.betaDragonClaimed = true;
  granted = true;

  finalizeRecordBeforeSave(current);
  db[key] = current;
  saveDB(db);

  return { granted, dragon: betaDragon };
}

function enableTesterMode(userId) {
  const betaResult = grantBetaTesterDragonOnce(userId);
  const db = loadDB();
  const key = String(userId);
  const current = normalizeUserRecord(db[key], db, key);

  if (!current.devsMode && !current.testerMode) {
    current.mainBackup = buildSnapshotFromSource(current);
  } else if (!current.mainBackup) {
    current.mainBackup = buildSnapshotFromSource(current);
  }

  const roster = buildTesterDragonsRoster(current.testerProfile?.dragons || []);
  current.testerMode = true;
  current.testerProfile = createZeroSandboxState({
    ...(current.testerProfile || {}),
    coins: TESTER_INFINITE_AMOUNT,
    dust: TESTER_INFINITE_AMOUNT,
    eventCoins: TESTER_INFINITE_AMOUNT,
    cash: 1e42,
    totalMoneyEarned: 1e42,
    npcSlotsUnlocked: MAX_EQUIPPED_NPC_SLOTS_CAP,
    playerLevel: MAX_PLAYER_LEVEL,
    playerXp: 0,
    dragons: roster,
    activeDragonId: roster[0]?.id || null,
    team: roster.slice(0, 3).map((d) => d.id),
    talismans: {
      common: TESTER_INFINITE_AMOUNT,
      rare: TESTER_INFINITE_AMOUNT,
      epic: TESTER_INFINITE_AMOUNT,
      master: TESTER_INFINITE_AMOUNT,
      exotic: TESTER_INFINITE_AMOUNT,
    },
  });

  finalizeRecordBeforeSave(current);
  db[key] = current;
  saveDB(db);

  return {
    user: wrapEffectiveUser(normalizeUserRecord(db[key], db, key)),
    betaGranted: betaResult.granted,
    betaDragon: betaResult.dragon,
  };
}

function disableTesterMode(userId) {
  const db = loadDB();
  const key = String(userId);
  const current = normalizeUserRecord(db[key], db, key);

  if (!current.testerMode) {
    return { restored: false, user: wrapEffectiveUser(current) };
  }

  const restoredMain = buildSnapshotFromSource(current.mainBackup || {});
  current.testerMode = false;
  Object.assign(current, restoredMain);
  current.mainBackup = buildSnapshotFromSource(restoredMain);

  finalizeRecordBeforeSave(current);
  db[key] = current;
  saveDB(db);

  return {
    restored: true,
    user: wrapEffectiveUser(normalizeUserRecord(db[key], db, key)),
  };
}

function getRankInfo(points) {
  const p = Math.max(0, Number(points || 0));
  for (const tier of RANK_TIERS) {
    if (p >= tier.min && p <= tier.max) return tier;
  }
  return RANK_TIERS[RANK_TIERS.length - 1];
}

function getMainLeaderboardEntries() {
  const db = loadDB();
  return Object.entries(db).map(([id, raw]) => {
    const normalized = normalizeUserRecord(raw, db, id);
    const mainSnap = normalized.mainBackup || normalized;
    const totalMps = getUserTotalMps(mainSnap);
    const secretCount = (Array.isArray(mainSnap.npcs) ? mainSnap.npcs : []).filter(
      (n) => Boolean(n?.isSecret)
    ).length;

    return {
      id,
      discordId: id,
      userCode: normalized.userCode,
      points: Math.max(0, Number(mainSnap.points || 0)),
      dp: Math.max(0, Number(normalized.totalDragonPower || 0)),
      totalDragonPower: Math.max(0, Number(normalized.totalDragonPower || 0)),
      mps: sanitizeCashNumber(totalMps, 0),
      totalMoney: sanitizeCashNumber(
        mainSnap.totalMoneyEarned ?? mainSnap.cash ?? 0,
        0
      ),
      playedTimeMs: Math.max(0, Number(mainSnap.playedTimeMs || 0)),
      secretCount,
    };
  });
}

function getUserLeaderboardPosition(userId) {
  const entries = getMainLeaderboardEntries();
  entries.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    return b.dp - a.dp;
  });

  const idx = entries.findIndex((e) => e.id === String(userId));
  return idx === -1 ? Math.max(1, entries.length) : idx + 1;
}

function getUser(userId) {
  const db = loadDB();
  const key = String(userId);
  const normalized = normalizeUserRecord(db[key], db, key);
  finalizeRecordBeforeSave(normalized);
  db[key] = normalized;
  saveDB(db);
  return wrapEffectiveUser(normalizeUserRecord(db[key], db, key));
}

function updateUser(userId, updater) {
  const db = loadDB();
  const key = String(userId);
  const prevRaw = db[key] && typeof db[key] === 'object' ? db[key] : {};
  const wasDevs = Boolean(prevRaw.devsMode);
  const wasTester = Boolean(prevRaw.testerMode);

  const current = normalizeUserRecord(prevRaw, db, key);
  const effectiveView = wrapEffectiveUser(current);
  const next =
    typeof updater === 'function' ? updater(effectiveView) : { ...effectiveView, ...updater };
  const targetToSave =
    next && typeof next === 'object' && next.userCode ? next : current;

  const isEnteringDevsMode = !wasDevs && Boolean(targetToSave.devsMode);

  if (isEnteringDevsMode) {
    targetToSave.devProfile = createFreshZeroProfile();
  }

  if ((wasDevs && !targetToSave.devsMode) || (wasTester && !targetToSave.testerMode)) {
    const restoredMain = buildSnapshotFromSource(targetToSave.mainBackup || {});
    Object.assign(targetToSave, restoredMain);
    targetToSave.mainBackup = buildSnapshotFromSource(restoredMain);
  }

  const cleanRecord = normalizeUserRecord(targetToSave, db, key);
  if (isEnteringDevsMode) {
    cleanRecord.devProfile = createFreshZeroProfile();
  }

  finalizeRecordBeforeSave(cleanRecord);
  db[key] = cleanRecord;
  saveDB(db);
  return wrapEffectiveUser(normalizeUserRecord(db[key], db, key));
}

function findUserByUserCode(userCode) {
  const cleanCode = String(userCode || '').trim();
  if (!/^\d{7}$/.test(cleanCode)) return null;

  const db = loadDB();
  let changed = false;

  for (const [discordId, rawRecord] of Object.entries(db)) {
    const normalized = normalizeUserRecord(rawRecord, db, discordId);
    finalizeRecordBeforeSave(normalized);
    if (JSON.stringify(rawRecord) !== JSON.stringify(normalized)) {
      db[discordId] = normalized;
      changed = true;
    }
    if (String(normalized.userCode) === cleanCode) {
      if (changed) saveDB(db);
      return {
        discordId,
        userCode: normalized.userCode,
        user: wrapEffectiveUser(normalized),
      };
    }
  }

  if (changed) saveDB(db);
  return null;
}

function getBanStatus(userId) {
  const user = getUser(userId);
  if (!user.ban || !user.ban.active) {
    return { banned: false, ban: null };
  }

  const expired =
    !user.ban.permanent &&
    user.ban.expiresAt &&
    Date.now() >= Number(user.ban.expiresAt);

  if (expired) {
    updateUser(userId, (u) => {
      u.ban = null;
      return u;
    });
    return { banned: false, ban: null };
  }

  return { banned: true, ban: user.ban };
}

function hasCaughtSpeciesBefore(user, speciesId) {
  return (user.dragons || []).some((d) => d.speciesId === speciesId);
}

function addDragonToUser(userId, species, baseStats, isShiny = false, options = {}) {
  let createdDragon = null;
  let isFirstTime = false;
  let coinReward = 75;

  updateUser(userId, (user) => {
    isFirstTime = !hasCaughtSpeciesBefore(user, species.id);
    const id = Number(user.nextDragonId || 1);
    const rarityKey = RARITIES[species.rarity] ? species.rarity : 'COMMON';
    const dpCfg = getDpRangeForRarity(rarityKey);
    const isBetaSpecies =
      String(species.id) === 'beta_dragon' || Boolean(options.betaBadge);

    createdDragon = {
      id,
      speciesId: species.id,
      name: species.name,
      icon: species.icon,
      rarity: rarityKey,
      shiny: isBetaSpecies ? true : Boolean(isShiny),
      lunar: Boolean(options.lunar),
      betaBadge: isBetaSpecies,
      rebirths: 0,
      level: 1,
      xp: 0,
      baseStats: {
        hp: Number(baseStats?.hp ?? 100),
        atk: Number(baseStats?.atk ?? 50),
        def: Number(baseStats?.def ?? 20),
        spd: Math.min(31, Math.max(1, Number(baseStats?.spd ?? 10))),
      },
      basePower: randInt(dpCfg.min, dpCfg.max),
      caughtAt: new Date().toLocaleString('en-US', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    user.dragons.push(createdDragon);
    if (!user.activeDragonId) user.activeDragonId = createdDragon.id;
    user.nextDragonId = id + 1;
    coinReward = isFirstTime ? 150 : 75;
    user.coins = Number(user.coins || 0) + coinReward;
    return user;
  });

  return { dragon: createdDragon, isFirstTime, coinReward };
}

function getRequiredPlayerXp(level) {
  const lvl = Math.max(1, Math.min(MAX_PLAYER_LEVEL, Number(level || 1)));
  return Math.floor(250 * Math.pow(1.35, lvl - 1));
}

function capQty(raw, maxCap) {
  return Math.max(1, Math.min(maxCap, Math.floor(Number(raw || 1))));
}

function rollSingleLevelUpReward(playerLevel) {
  const lvl = Math.max(1, Math.min(MAX_PLAYER_LEVEL, Number(playerLevel || 1)));
  const cat = randInt(1, 3);
  const cap = (n) => Math.max(1, Math.min(20, n));

  if (lvl <= 10) {
    if (cat === 1) {
      const pool = ['common', 'rare'];
      const key = pool[randInt(0, pool.length - 1)];
      const qty = cap(randInt(1, 5));
      return {
        type: 'talisman',
        key,
        qty,
        label: `+${qty} ${key[0].toUpperCase()}${key.slice(1)} Talisman`,
      };
    }
    if (cat === 2) {
      const qty = cap(randInt(1, 2));
      return {
        type: 'egg',
        qty,
        hatchRequired: randInt(1, 20),
        label: `+${qty} ${EGG_ICON} Dragon Egg`,
      };
    }
    const coins = randInt(200, 600);
    return {
      type: 'coins',
      qty: coins,
      label: `+${coins.toLocaleString()} Dragon Coins`,
    };
  }

  if (lvl <= 20) {
    if (cat === 1) {
      const pool = ['common', 'rare', 'epic'];
      const key = pool[randInt(0, pool.length - 1)];
      const qty = cap(randInt(1, 7));
      return {
        type: 'talisman',
        key,
        qty,
        label: `+${qty} ${key[0].toUpperCase()}${key.slice(1)} Talisman`,
      };
    }
    if (cat === 2) {
      const qty = cap(randInt(1, 4));
      return {
        type: 'egg',
        qty,
        hatchRequired: randInt(1, 20),
        label: `+${qty} ${EGG_ICON} Dragon Egg`,
      };
    }
    const coins = randInt(350, 700);
    return {
      type: 'coins',
      qty: coins,
      label: `+${coins.toLocaleString()} Dragon Coins`,
    };
  }

  if (lvl <= 50) {
    if (cat === 1) {
      const pool = ['common', 'rare', 'epic', 'master'];
      const key = pool[randInt(0, pool.length - 1)];
      const qty = cap(randInt(1, 10));
      return {
        type: 'talisman',
        key,
        qty,
        label: `+${qty} ${key[0].toUpperCase()}${key.slice(1)} Talisman`,
      };
    }
    if (cat === 2) {
      const qty = cap(randInt(1, 6));
      return {
        type: 'egg',
        qty,
        hatchRequired: randInt(1, 20),
        label: `+${qty} ${EGG_ICON} Dragon Egg`,
      };
    }
    const coins = randInt(500, 1200);
    return {
      type: 'coins',
      qty: coins,
      label: `+${coins.toLocaleString()} Dragon Coins`,
    };
  }

  if (cat === 1) {
    const pool = ['common', 'rare', 'epic', 'master', 'exotic'];
    const key = pool[randInt(0, pool.length - 1)];
    const qty = cap(randInt(10, 16));
    return {
      type: 'talisman',
      key,
      qty,
      label: `+${qty} ${key[0].toUpperCase()}${key.slice(1)} Talisman`,
    };
  }
  if (cat === 2) {
    const qty = cap(randInt(1, 15));
    return {
      type: 'egg',
      qty,
      hatchRequired: randInt(1, 20),
      label: `+${qty} ${EGG_ICON} Dragon Egg`,
    };
  }
  const coins = randInt(1000, 2500);
  return {
    type: 'coins',
    qty: coins,
    label: `+${coins.toLocaleString()} Dragon Coins`,
  };
}

function grantPlayerExp(userId, xpGain) {
  const gain = Math.max(1, Number(xpGain || 0));
  const levelUps = [];

  updateUser(userId, (user) => {
    if (user.playerLevel >= MAX_PLAYER_LEVEL) {
      user.playerLevel = MAX_PLAYER_LEVEL;
      user.playerXp = 0;
      return user;
    }

    user.playerXp = Number(user.playerXp || 0) + gain;

    while (user.playerLevel < MAX_PLAYER_LEVEL) {
      const req = getRequiredPlayerXp(user.playerLevel);
      if (user.playerXp < req) break;

      user.playerXp -= req;
      user.playerLevel += 1;

      const reward = rollSingleLevelUpReward(user.playerLevel);
      if (reward.type === 'talisman') {
        const cur = Number(user.talismans[reward.key] || 0);
        user.talismans[reward.key] = cur + reward.qty;
      } else if (reward.type === 'egg') {
        const eggsToAdd = capQty(reward.qty, 20);
        for (let i = 0; i < eggsToAdd; i += 1) {
          user.eggs.push({
            id: `${Date.now()}_${i}_${Math.random().toString(36).slice(2, 7)}`,
            status: 'hold',
            encountersProgress: 0,
            encountersRequired: reward.hatchRequired || randInt(1, 20),
          });
        }
      } else if (reward.type === 'coins') {
        user.coins = Number(user.coins || 0) + reward.qty;
      }

      levelUps.push({ newLevel: user.playerLevel, reward });
    }

    if (user.playerLevel >= MAX_PLAYER_LEVEL) {
      user.playerLevel = MAX_PLAYER_LEVEL;
      user.playerXp = 0;
    }

    return user;
  });

  return levelUps;
}

function adjustUserPoints(userId, delta) {
  const amount = Number(delta || 0);
  let newPoints = 0;
  updateUser(userId, (user) => {
    user.points = Math.max(0, Number(user.points || 0) + amount);
    newPoints = user.points;
    return user;
  });
  return { points: newPoints, rank: getRankInfo(newPoints) };
}

function getAllUsersMap() {
  const db = loadDB();
  const cleanMap = {};
  for (const [id, raw] of Object.entries(db)) {
    cleanMap[id] = normalizeUserRecord(raw, db, id);
  }
  return cleanMap;
}

module.exports = {
  DP_BASE_RANGES,
  RANK_TIERS,
  EGG_ICON,
  REBIRTH_ICON,
  MAX_PLAYER_LEVEL,
  MAX_DRAGON_LEVEL,
  MAX_DRAGON_REBIRTHS,
  MAX_LUCK_UPGRADE_LEVEL,
  MAX_MONEY_UPGRADE_LEVEL,
  MAX_EQUIPPED_NPC_SLOTS_DEFAULT,
  MAX_EQUIPPED_NPC_SLOTS_CAP,
  EXTRA_NPC_SLOT_COST_CASH,
  TESTER_INFINITE_AMOUNT,
  randInt,
  loadDB,
  saveDB,
  wipeAllUsersDB,
  getBotMaintenance,
  setBotMaintenance,
  enableTesterMode,
  disableTesterMode,
  grantBetaTesterDragonOnce,
  getUser,
  updateUser,
  findUserByUserCode,
  getBanStatus,
  hasCaughtSpeciesBefore,
  addDragonToUser,
  addNpcToUser,
  getUserTotalMps,
  syncUserActivityAndMps,
  getLuckUpgradeCost,
  getMoneyUpgradeCost,
  getEffectiveLuckMultiplier,
  computeDragonPowerValue,
  computeTotalDragonPowerRaw,
  formatDragonPower,
  getRankInfo,
  getMainLeaderboardEntries,
  getUserLeaderboardPosition,
  getRequiredPlayerXp,
  rollSingleLevelUpReward,
  grantPlayerExp,
  adjustUserPoints,
  getAllUsersMap,
};
