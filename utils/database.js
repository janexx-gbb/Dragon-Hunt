const fs = require('fs');
const path = require('path');
const { RARITIES, DRAGONS } = require('../data/dragons');

const dbPath = path.join(__dirname, '../data/players.json');
const settingsPath = path.join(__dirname, '../data/bot_settings.json');

const DP_BASE_RANGES = {
  COMMON: { min: 1197, max: 1582, levelRate: 0.10 },
  RARE: { min: 2183, max: 3586, levelRate: 0.20 },
  EPIC: { min: 3416, max: 4101, levelRate: 0.30 },
  LEGENDARY: { min: 5381, max: 7282, levelRate: 0.50 },
  MYTHIC: { min: 15271, max: 23813, levelRate: 0.75 },
  GOD: { min: 30542, max: 47626, levelRate: 1.00 },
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
const MAX_DP_RAW = 1e36; // 1ddc maximum
const TESTER_INFINITE_AMOUNT = 999999999999;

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

function loadDB() {
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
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
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(dbPath, JSON.stringify(data, null, 2));
}

function wipeAllUsersDB() {
  saveDB({});
}

function getBotMaintenance() {
  const dir = path.dirname(settingsPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(settingsPath)) {
    const defaultCfg = { disabled: false, reason: 'Bot is currently under maintenance.', updatedAt: null };
    fs.writeFileSync(settingsPath, JSON.stringify(defaultCfg, null, 2));
    return defaultCfg;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    return {
      disabled: Boolean(parsed?.disabled),
      reason:
        typeof parsed?.reason === 'string' && parsed.reason.trim()
          ? parsed.reason.trim()
          : 'Bot is currently under maintenance.',
      updatedAt: parsed?.updatedAt || null,
    };
  } catch {
    return { disabled: false, reason: 'Bot is currently under maintenance.', updatedAt: null };
  }
}

function setBotMaintenance(disabled, reason = 'Bot is currently under maintenance.') {
  const dir = path.dirname(settingsPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const next = {
    disabled: Boolean(disabled),
    reason:
      typeof reason === 'string' && reason.trim()
        ? reason.trim()
        : 'Bot is currently under maintenance.',
    updatedAt: Date.now(),
  };
  fs.writeFileSync(settingsPath, JSON.stringify(next, null, 2));
  return next;
}

function generateUniqueUserCode(db = {}, currentId = null) {
  const usedCodes = new Set(
    Object.entries(db)
      .filter(([id]) => !currentId || String(id) !== String(currentId))
      .map(([, rec]) => String(rec?.userCode || ''))
      .filter((code) => /^\d{7}$/.test(code))
  );

  let code = '';
  do {
    code = String(randInt(1000000, 9999999));
  } while (usedCodes.has(code));

  return code;
}

function computeDragonPowerValue(dragon) {
  if (!dragon || typeof dragon !== 'object') return 0;
  const rarityKey = RARITIES[dragon.rarity] ? dragon.rarity : 'COMMON';
  const cfg = getDpRangeForRarity(rarityKey);
  const basePower = Number(dragon.basePower ?? cfg.min);
  const level = Math.max(1, Math.min(MAX_DRAGON_LEVEL, Number(dragon.level || 1)));
  const rebirths = Math.max(0, Math.min(MAX_DRAGON_REBIRTHS, Number(dragon.rebirths || 0)));

  const levelsGained = Math.max(0, level - 1);
  const statSum =
    Number(dragon.baseStats?.hp || 100) +
    Number(dragon.baseStats?.atk || 50) +
    Number(dragon.baseStats?.def || 20) +
    Number(dragon.baseStats?.spd || 10);

  const levelUpBonus = levelsGained * statSum * cfg.levelRate;
  const rebirthMult = 1 + rebirths * 0.30;

  return Math.max(0, (basePower + levelUpBonus) * rebirthMult);
}

function computeTotalDragonPowerRaw(user) {
  const dragons = Array.isArray(user?.dragons) ? user.dragons : [];
  let sum = 0;
  for (const d of dragons) {
    sum += computeDragonPowerValue(d);
  }
  return Math.max(0, Math.min(MAX_DP_RAW, sum));
}

function formatDragonPower(rawValue) {
  const val = Math.max(0, Math.min(MAX_DP_RAW, Number(rawValue || 0)));
  if (val >= MAX_DP_RAW) {
    return '1ddc';
  }
  for (const item of DP_SUFFIXES) {
    if (val >= item.value) {
      const scaled = val / item.value;
      const formatted =
        scaled >= 100 ? scaled.toFixed(0) : scaled >= 10 ? scaled.toFixed(1) : scaled.toFixed(2);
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
    spd: Number(s.spd?.max ?? 30),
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
    const isBetaSpecies = String(species.id) === 'beta_dragon' || Boolean(species.hasBetaBadge);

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

function createSnapshotForBackup(userObj) {
  return JSON.parse(
    JSON.stringify({
      coins: userObj.coins,
      dust: userObj.dust,
      eventCoins: userObj.eventCoins,
      betaDragonClaimed: userObj.betaDragonClaimed,
      bracelets: userObj.bracelets,
      equippedBracelet: userObj.equippedBracelet,
      exoticPity: userObj.exoticPity,
      playerLevel: userObj.playerLevel,
      playerXp: userObj.playerXp,
      points: userObj.points,
      world: userObj.world,
      worldWins: userObj.worldWins,
      badges: userObj.badges,
      activeDragonId: userObj.activeDragonId,
      eggs: userObj.eggs,
      encountersCount: userObj.encountersCount,
      talismans: userObj.talismans,
      items: userObj.items,
      dragons: userObj.dragons,
      team: userObj.team,
      nextDragonId: userObj.nextDragonId,
    })
  );
}

function normalizeUserRecord(raw = {}, existingDb = null, userId = null) {
  const u = raw && typeof raw === 'object' ? raw : {};
  const dragons = Array.isArray(u.dragons) ? u.dragons : [];
  const team = Array.isArray(u.team) ? u.team : [];
  const badges = Array.isArray(u.badges) ? u.badges : [];
  const eggs = Array.isArray(u.eggs) ? u.eggs : [];

  const existingCode = String(u.userCode || '').trim();
  const userCode = /^\d{7}$/.test(existingCode)
    ? existingCode
    : generateUniqueUserCode(existingDb || {}, userId);

  const banInfo =
    u.ban && typeof u.ban === 'object' && u.ban.active
      ? {
          active: true,
          permanent: Boolean(u.ban.permanent),
          expiresAt: u.ban.permanent ? null : Number(u.ban.expiresAt || 0) || null,
          reason: typeof u.ban.reason === 'string' && u.ban.reason.trim() ? u.ban.reason.trim() : 'Banned by admin',
          bannedAt: Number(u.ban.bannedAt || Date.now()),
        }
      : null;

  const isTester = Boolean(u.testerMode);
  const testerBackup =
    u.testerBackup && typeof u.testerBackup === 'object' ? u.testerBackup : null;

  const normalizedDragons = isTester
    ? buildTesterDragonsRoster(dragons)
    : dragons.map((d, idx) => {
        const rarityKey = RARITIES[d.rarity] ? d.rarity : 'COMMON';
        const level = Math.max(1, Math.min(MAX_DRAGON_LEVEL, Number(d.level || 1)));
        const rebirths = Math.max(0, Math.min(MAX_DRAGON_REBIRTHS, Number(d.rebirths || 0)));
        const baseStats =
          d.baseStats && typeof d.baseStats === 'object'
            ? {
                hp: Number(d.baseStats.hp ?? 100),
                atk: Number(d.baseStats.atk ?? 50),
                def: Number(d.baseStats.def ?? 20),
                spd: Number(d.baseStats.spd ?? 10),
              }
            : { hp: 100, atk: 50, def: 20, spd: 10 };

        const dpInfo = getDpRangeForRarity(rarityKey);
        const basePower =
          typeof d.basePower === 'number' && Number.isFinite(d.basePower)
            ? d.basePower
            : randInt(dpInfo.min, dpInfo.max);

        const isBetaDragon = String(d.speciesId || '') === 'beta_dragon' || Boolean(d.betaBadge);

        return {
          ...d,
          id: Number(d.id || idx + 1),
          speciesId: d.speciesId || d.id || 'maiden',
          name: d.name || 'Maiden',
          icon: d.icon || '<a:MaidenDragon:1576849741134823545>',
          rarity: rarityKey,
          shiny: isBetaDragon ? true : Boolean(d.shiny),
          lunar: Boolean(d.lunar),
          betaBadge: isBetaDragon,
          rebirths,
          level,
          xp: Math.max(0, Number(d.xp || 0)),
          baseStats,
          basePower,
        };
      });

  const activeDragonId =
    typeof u.activeDragonId === 'number' && normalizedDragons.some((d) => d.id === u.activeDragonId)
      ? u.activeDragonId
      : normalizedDragons[0]?.id || null;

  const normalizedBracelets = {
    common_bracelet: 0,
    blue_bracelet: 0,
    green_bracelet: 0,
    ruby_bracelet: 0,
    lunar_bracelet: 0,
    ...(u.bracelets && typeof u.bracelets === 'object' ? u.bracelets : {}),
  };

  const equippedBracelet =
    typeof u.equippedBracelet === 'string' &&
    Object.prototype.hasOwnProperty.call(normalizedBracelets, u.equippedBracelet) &&
    Number(normalizedBracelets[u.equippedBracelet] || 0) > 0
      ? u.equippedBracelet
      : null;

  const user = {
    userCode,
    ban: banInfo,
    testerMode: isTester,
    testerBackup,
    betaDragonClaimed: Boolean(u.betaDragonClaimed),
    coins: isTester
      ? TESTER_INFINITE_AMOUNT
      : Number.isFinite(Number(u.coins))
      ? Math.max(0, Number(u.coins))
      : 200,
    dust: isTester
      ? TESTER_INFINITE_AMOUNT
      : Number.isFinite(Number(u.dust))
      ? Math.max(0, Number(u.dust))
      : 0,
    eventCoins: isTester
      ? TESTER_INFINITE_AMOUNT
      : Number.isFinite(Number(u.eventCoins))
      ? Math.max(0, Number(u.eventCoins))
      : 0,
    bracelets: normalizedBracelets,
    equippedBracelet,
    exoticPity: Number.isFinite(Number(u.exoticPity)) ? Number(u.exoticPity) : 0,
    playerLevel: isTester
      ? MAX_PLAYER_LEVEL
      : Math.max(1, Math.min(MAX_PLAYER_LEVEL, Number(u.playerLevel || 1))),
    playerXp: Math.max(0, Number(u.playerXp || 0)),
    points: Number.isFinite(Number(u.points)) ? Math.max(0, Number(u.points)) : 0,
    world: Math.max(1, Number(u.world || 1)),
    worldWins: Math.max(0, Number(u.worldWins || 0)),
    badges,
    activeDragonId,
    eggs,
    encountersCount: Math.max(0, Number(u.encountersCount || 0)),
    talismans: isTester
      ? {
          common: TESTER_INFINITE_AMOUNT,
          rare: TESTER_INFINITE_AMOUNT,
          epic: TESTER_INFINITE_AMOUNT,
          master: TESTER_INFINITE_AMOUNT,
          exotic: TESTER_INFINITE_AMOUNT,
        }
      : {
          common: 0,
          rare: 0,
          epic: 0,
          master: 0,
          exotic: 0,
          ...(u.talismans && typeof u.talismans === 'object' ? u.talismans : {}),
        },
    items: {
      apple: 0,
      bread: 0,
      golden_apple: 0,
      rainbow_apple: 0,
      ...(u.items && typeof u.items === 'object' ? u.items : {}),
    },
    dragons: normalizedDragons,
    team: isTester ? normalizedDragons.slice(0, 3).map((d) => d.id) : team,
    nextDragonId: normalizedDragons.length + 1,
  };

  user.totalDragonPower = computeTotalDragonPowerRaw(user);
  return user;
}

// Grants Beta Dragon once to the user's main data (guaranteed shiny + beta badge)
function grantBetaTesterDragonOnce(userId) {
  let granted = false;
  let betaDragon = null;

  updateUser(userId, (u) => {
    const backup = u.testerBackup && typeof u.testerBackup === 'object' ? u.testerBackup : null;
    if (u.betaDragonClaimed || backup?.betaDragonClaimed) {
      return u;
    }

    const betaSpecies = DRAGONS.find((d) => d.id === 'beta_dragon') || {
      id: 'beta_dragon',
      name: 'Beta Dragon',
      icon: '<a:Betatesters:1577456524131832029>',
      rarity: 'EVENT',
    };

    const maxStats = buildMaxStatsForRarity('EVENT');
    const dpCfg = getDpRangeForRarity('EVENT');

    const newDragon = {
      id: 1,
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
      baseStats: maxStats,
      basePower: dpCfg.max,
      caughtAt: new Date().toLocaleString('en-US', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    u.betaDragonClaimed = true;
    betaDragon = newDragon;

    if (backup) {
      const bDragons = Array.isArray(backup.dragons) ? [...backup.dragons] : [];
      newDragon.id = bDragons.length + 1;
      bDragons.push(newDragon);
      backup.betaDragonClaimed = true;
      backup.dragons = bDragons;
      backup.nextDragonId = bDragons.length + 1;
      if (!backup.activeDragonId) backup.activeDragonId = newDragon.id;
      u.testerBackup = backup;
    } else {
      const mainDragons = Array.isArray(u.dragons) ? [...u.dragons] : [];
      newDragon.id = mainDragons.length + 1;
      mainDragons.push(newDragon);
      u.dragons = mainDragons;
      u.nextDragonId = mainDragons.length + 1;
      if (!u.activeDragonId) u.activeDragonId = newDragon.id;
    }

    granted = true;
    return u;
  });

  return { granted, dragon: betaDragon };
}

function enableTesterMode(userId) {
  const betaResult = grantBetaTesterDragonOnce(userId);
  let resultUser = null;
  updateUser(userId, (u) => {
    const backup = u.testerMode && u.testerBackup ? u.testerBackup : createSnapshotForBackup(u);
    const roster = buildTesterDragonsRoster(u.dragons || []);
    const next = {
      ...u,
      testerMode: true,
      testerBackup: backup,
      coins: TESTER_INFINITE_AMOUNT,
      dust: TESTER_INFINITE_AMOUNT,
      eventCoins: TESTER_INFINITE_AMOUNT,
      playerLevel: MAX_PLAYER_LEVEL,
      playerXp: 0,
      dragons: roster,
      activeDragonId: roster[0]?.id || null,
      team: roster.slice(0, 3).map((d) => d.id),
      nextDragonId: roster.length + 1,
    };
    resultUser = next;
    return next;
  });
  return {
    user: resultUser || getUser(userId),
    betaGranted: betaResult.granted,
    betaDragon: betaResult.dragon,
  };
}

function disableTesterMode(userId) {
  const db = loadDB();
  const key = String(userId);
  const current = normalizeUserRecord(db[key], db, key);

  if (!current.testerMode && !current.testerBackup) {
    return { restored: false, user: current };
  }

  const backup = current.testerBackup || {};
  const restoredRaw = {
    ...backup,
    userCode: current.userCode,
    ban: current.ban,
    betaDragonClaimed: current.betaDragonClaimed || Boolean(backup.betaDragonClaimed),
    testerMode: false,
    testerBackup: null,
  };

  const restoredNormalized = normalizeUserRecord(restoredRaw, db, key);
  db[key] = restoredNormalized;
  saveDB(db);

  return { restored: true, user: normalizeUserRecord(db[key], db, key) };
}

function getRankInfo(points) {
  const p = Math.max(0, Number(points || 0));
  for (const tier of RANK_TIERS) {
    if (p >= tier.min && p <= tier.max) {
      return tier;
    }
  }
  return RANK_TIERS[RANK_TIERS.length - 1];
}

function getUserLeaderboardPosition(userId) {
  const db = loadDB();
  const entries = Object.entries(db).map(([id, raw]) => ({
    id,
    points: Math.max(0, Number(raw?.points || 0)),
    dp: Math.max(0, Number(raw?.totalDragonPower || 0)),
  }));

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
  db[key] = normalized;
  saveDB(db);
  return normalizeUserRecord(db[key], db, key);
}

function updateUser(userId, updater) {
  const db = loadDB();
  const key = String(userId);
  const current = normalizeUserRecord(db[key], db, key);
  const next = typeof updater === 'function' ? updater(current) : { ...current, ...updater };
  const normalizedNext = normalizeUserRecord(next, db, key);
  db[key] = normalizedNext;
  saveDB(db);
  return normalizeUserRecord(db[key], db, key);
}

function findUserByUserCode(userCode) {
  const cleanCode = String(userCode || '').trim();
  if (!/^\d{7}$/.test(cleanCode)) return null;

  const db = loadDB();
  let changed = false;

  for (const [discordId, rawRecord] of Object.entries(db)) {
    const normalized = normalizeUserRecord(rawRecord, db, discordId);
    if (JSON.stringify(rawRecord) !== JSON.stringify(normalized)) {
      db[discordId] = normalized;
      changed = true;
    }
    if (String(normalized.userCode) === cleanCode) {
      if (changed) saveDB(db);
      return {
        discordId,
        userCode: normalized.userCode,
        user: normalized,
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

  if (!user.ban.permanent && user.ban.expiresAt && Date.now() >= Number(user.ban.expiresAt)) {
    updateUser(userId, (u) => {
      u.ban = null;
      return u;
    });
    return { banned: false, ban: null };
  }

  return {
    banned: true,
    ban: user.ban,
  };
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
    const isBetaSpecies = String(species.id) === 'beta_dragon' || Boolean(options.betaBadge);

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
        spd: Number(baseStats?.spd ?? 10),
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
    if (!user.activeDragonId) {
      user.activeDragonId = createdDragon.id;
    }
    user.nextDragonId = id + 1;
    coinReward = isFirstTime ? 150 : 75;
    user.coins = Number(user.coins || 0) + coinReward;
    return user;
  });

  return { dragon: createdDragon, isFirstTime, coinReward };
}

function getRequiredPlayerXp(level) {
  const lvl = Math.max(1, Math.min(MAX_PLAYER_LEVEL, Number(level || 1)));
  return 100 + (lvl - 1) * 50;
}

function rollSingleLevelUpReward(playerLevel) {
  const lvl = Math.max(1, Math.min(MAX_PLAYER_LEVEL, Number(playerLevel || 1)));
  const rewardCategory = randInt(1, 3);

  if (lvl <= 10) {
    if (rewardCategory === 1) {
      const pool = ['common', 'rare'];
      const key = pool[randInt(0, pool.length - 1)];
      const qty = randInt(1, 5);
      return {
        type: 'talisman',
        key,
        qty,
        label: `+${qty} ${key.charAt(0).toUpperCase() + key.slice(1)} Talisman`,
      };
    }
    if (rewardCategory === 2) {
      const qty = randInt(1, 2);
      return {
        type: 'egg',
        qty,
        hatchRequired: randInt(1, 20),
        label: `+${qty} ${EGG_ICON} Dragon Egg`,
      };
    }
    const coins = randInt(200, 600);
    return { type: 'coins', qty: coins, label: `+${coins.toLocaleString()} Dragon Coins` };
  }

  if (lvl <= 20) {
    if (rewardCategory === 1) {
      const pool = ['common', 'rare', 'epic'];
      const key = pool[randInt(0, pool.length - 1)];
      const qty = randInt(1, 7);
      return {
        type: 'talisman',
        key,
        qty,
        label: `+${qty} ${key.charAt(0).toUpperCase() + key.slice(1)} Talisman`,
      };
    }
    if (rewardCategory === 2) {
      const qty = randInt(1, 4);
      return {
        type: 'egg',
        qty,
        hatchRequired: randInt(1, 20),
        label: `+${qty} ${EGG_ICON} Dragon Egg`,
      };
    }
    const coins = randInt(350, 700);
    return { type: 'coins', qty: coins, label: `+${coins.toLocaleString()} Dragon Coins` };
  }

  if (lvl <= 50) {
    if (rewardCategory === 1) {
      const pool = ['common', 'rare', 'epic', 'master'];
      const key = pool[randInt(0, pool.length - 1)];
      const qty = randInt(1, 10);
      return {
        type: 'talisman',
        key,
        qty,
        label: `+${qty} ${key.charAt(0).toUpperCase() + key.slice(1)} Talisman`,
      };
    }
    if (rewardCategory === 2) {
      const qty = randInt(1, 6);
      return {
        type: 'egg',
        qty,
        hatchRequired: randInt(1, 20),
        label: `+${qty} ${EGG_ICON} Dragon Egg`,
      };
    }
    const coins = randInt(500, 1200);
    return { type: 'coins', qty: coins, label: `+${coins.toLocaleString()} Dragon Coins` };
  }

  if (rewardCategory === 1) {
    const pool = ['common', 'rare', 'epic', 'master', 'exotic'];
    const key = pool[randInt(0, pool.length - 1)];
    const qty = randInt(10, 16);
    return {
      type: 'talisman',
      key,
      qty,
      label: `+${qty} ${key.charAt(0).toUpperCase() + key.slice(1)} Talisman`,
    };
  }
  if (rewardCategory === 2) {
    const qty = randInt(1, 15);
    return {
      type: 'egg',
      qty,
      hatchRequired: randInt(1, 20),
      label: `+${qty} ${EGG_ICON} Dragon Egg`,
    };
  }
  const coins = randInt(1000, 2500);
  return { type: 'coins', qty: coins, label: `+${coins.toLocaleString()} Dragon Coins` };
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
        user.talismans[reward.key] = Number(user.talismans[reward.key] || 0) + reward.qty;
      } else if (reward.type === 'egg') {
        for (let i = 0; i < reward.qty; i += 1) {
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

      levelUps.push({
        newLevel: user.playerLevel,
        reward,
      });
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
  return loadDB();
}

module.exports = {
  DP_BASE_RANGES,
  RANK_TIERS,
  EGG_ICON,
  REBIRTH_ICON,
  MAX_PLAYER_LEVEL,
  MAX_DRAGON_LEVEL,
  MAX_DRAGON_REBIRTHS,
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
  computeDragonPowerValue,
  computeTotalDragonPowerRaw,
  formatDragonPower,
  getRankInfo,
  getUserLeaderboardPosition,
  getRequiredPlayerXp,
  rollSingleLevelUpReward,
  grantPlayerExp,
  adjustUserPoints,
  getAllUsersMap,
};