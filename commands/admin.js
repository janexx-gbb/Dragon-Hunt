const fs = require('fs');
const path = require('path');
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  EmbedBuilder,
} = require('discord.js');
const {
  loadDB,
  saveDB,
  getUser,
  updateUser,
  findUserByUserCode,
  addDragonToUser,
  addNpcToUser,
  getRankInfo,
  wipeAllUsersDB,
  getBotMaintenance,
  setBotMaintenance,
  enableTesterMode,
  disableTesterMode,
  formatDragonPower,
} = require('../utils/database');
const { formatMoneySuffix, parseMoneyInput } = require('../utils/moneyFormat');
const {
  ITEMS_AND_POTIONS,
  NPC_MUTATIONS,
  NPC_VARIANTS,
  NPC_TIERS,
  NPC_TRAITS,
  ALL_NPC_DEFINITIONS,
  getNpcDefinitionByQuery,
  getVariantByQuery,
  getTraitByQuery,
  getTierByQuery,
  computeNpcMps,
  formatNpcDisplayName,
} = require('../data/npcs');
const {
  RARITIES,
  DRAGONS,
  MAX_SPD_STAT,
  reloadDynamicContent,
  getDragonStatRanges,
  getDragonMaxStatsPreview,
  rollDragonStats,
  getDragonTpsPercentage,
  formatDragonDisplayName,
  readUnreleasedContent,
  writeUnreleasedContent,
} = require('../data/dragons');
const {
  EVENT_DURATION_DAYS,
  setEventDurationFromNow,
  addEventDuration,
  setEventActive,
} = require('../utils/klauss_event');

const OWNER_ID = '577718126611791872';
const settingsFilePath = path.join(__dirname, '../data/bot_settings.json');

// Magdagdag lang ng bagong object dito kapag may bagong Mutation
const DEV_MUTATION_STYLES = [
  {
    key: 'normal',
    label: '✨ Stats',
    options: { lunar: false, shiny: false },
  },
  {
    key: 'lunar',
    label: '🌙 Stats (+15%)',
    options: { lunar: true, shiny: false },
  },
  {
    key: 'shiny',
    label: '✨ Shiny Stats (+20%)',
    options: { lunar: false, shiny: true },
  },
];

const ADMIN_RARITY_WEIGHT = {
  GOD: 6,
  EVENT: 5,
  MYTHIC: 4,
  LEGENDARY: 3,
  EPIC: 2,
  RARE: 1,
  COMMON: 0,
};

const ADMIN_RARITY_FILTERS = [
  'ALL',
  'GOD',
  'EVENT',
  'MYTHIC',
  'LEGENDARY',
  'EPIC',
  'RARE',
  'COMMON',
];

const ADMIN_SORT_MODES = ['rarity', 'id', 'alpha'];

function isAuthorizedAdmin(message) {
  return String(message.author.id) === OWNER_ID;
}

function createZeroDevProfile(discordId) {
  return {
    discordId: String(discordId),
    coins: 0,
    dust: 0,
    eventCoins: 0,
    cash: 0,
    totalMoneyEarned: 0,
    playedTimeMs: 0,
    lastActiveAt: Date.now(),
    npcSlotsUnlocked: 4,
    npcs: [],
    equippedNpcs: [],
    nextNpcId: 1,
    upgrades: { luck: 0, money: 0 },
    potions: { luck_potion: 0, damage_potion: 0, coin_potion: 0, trait_potion: 0 },
    activeBuffs: {},
    points: 0,
    totalDragonPower: 0,
    playerLevel: 1,
    playerXp: 0,
    encountersCount: 0,
    nextDragonId: 1,
    activeDragonId: null,
    dragons: [],
    team: [],
    eggs: [],
    items: {},
    talismans: {},
    journey: {},
    exoticPity: 0,
  };
}

function getReleaseStageInfo() {
  try {
    if (!fs.existsSync(settingsFilePath)) {
      return { releaseStage: 'dev', betaReleasedAt: null, mainReleasedAt: null };
    }
    const parsed = JSON.parse(fs.readFileSync(settingsFilePath, 'utf8')) || {};
    const stage = ['dev', 'beta', 'main'].includes(parsed.releaseStage)
      ? parsed.releaseStage
      : 'dev';
    return {
      releaseStage: stage,
      betaReleasedAt: parsed.betaReleasedAt || null,
      mainReleasedAt: parsed.mainReleasedAt || null,
    };
  } catch {
    return { releaseStage: 'dev', betaReleasedAt: null, mainReleasedAt: null };
  }
}

function setReleaseStageInfo(stage) {
  const validStage = ['dev', 'beta', 'main'].includes(stage) ? stage : 'dev';
  let existing = {};
  try {
    if (fs.existsSync(settingsFilePath)) {
      existing = JSON.parse(fs.readFileSync(settingsFilePath, 'utf8')) || {};
    }
  } catch {
    existing = {};
  }

  const now = Date.now();
  const next = {
    ...existing,
    releaseStage: validStage,
    betaReleasedAt: validStage === 'beta' ? now : existing.betaReleasedAt || null,
    mainReleasedAt: validStage === 'main' ? now : existing.mainReleasedAt || null,
  };
  fs.writeFileSync(settingsFilePath, JSON.stringify(next, null, 2));
  return getReleaseStageInfo();
}

async function resolvePortalOrRawEmoji(client, rawInput) {
  const cleaned = String(rawInput || '').trim();
  if (!cleaned) return null;

  const fullMatch = cleaned.match(/^<(a)?:([A-Za-z0-9_~]+):(\d{15,22})>$/);
  if (fullMatch) {
    return `<${fullMatch[1] ? 'a' : ''}:${fullMatch[2]}:${fullMatch[3]}>`;
  }

  const appId = client?.application?.id || process.env.DISCORD_CLIENT_ID;
  let appEmojis = [];

  if (appId && process.env.DISCORD_TOKEN) {
    try {
      const res = await fetch(
        `https://discord.com/api/v10/applications/${appId}/emojis`,
        {
          headers: {
            Authorization: `Bot ${process.env.DISCORD_TOKEN}`,
          },
        }
      );
      if (res.ok) {
        const data = await res.json();
        appEmojis = Array.isArray(data?.items) ? data.items : [];
      }
    } catch {
      // Ignore network errors and use cache fallback
    }
  }

  if (/^\d{15,22}$/.test(cleaned)) {
    const foundApp = appEmojis.find((e) => String(e.id) === cleaned);
    if (foundApp) {
      return `<${foundApp.animated ? 'a' : ''}:${foundApp.name}:${foundApp.id}>`;
    }
    const foundGuild = client?.emojis?.cache?.get(cleaned);
    if (foundGuild) {
      return `<${foundGuild.animated ? 'a' : ''}:${foundGuild.name}:${foundGuild.id}>`;
    }
    return `<:dragon:${cleaned}>`;
  }

  const nameQuery = cleaned.replace(/^:|:$/g, '').toLowerCase();
  const matchedApp = appEmojis.find(
    (e) => String(e.name || '').toLowerCase() === nameQuery
  );
  if (matchedApp) {
    return `<${matchedApp.animated ? 'a' : ''}:${matchedApp.name}:${matchedApp.id}>`;
  }

  const matchedGuild = client?.emojis?.cache?.find(
    (e) => String(e.name || '').toLowerCase() === nameQuery
  );
  if (matchedGuild) {
    return `<${matchedGuild.animated ? 'a' : ''}:${matchedGuild.name}:${matchedGuild.id}>`;
  }

  return cleaned;
}

function clampStatPair(rawLo, rawHi, statKey = '') {
  let lo = Math.max(1, Math.round(Math.min(rawLo, rawHi)));
  let hi = Math.max(lo, Math.round(Math.max(rawLo, rawHi)));

  if (String(statKey).toLowerCase() === 'spd') {
    lo = Math.max(1, Math.min(MAX_SPD_STAT, lo));
    hi = Math.max(lo, Math.min(MAX_SPD_STAT, hi));
  }

  return { min: lo, max: hi };
}

function parseStatRange(token, fallbackMin, fallbackMax, statKey = '') {
  const parts = String(token || '').split('-').map((n) => Number(n.trim()));
  if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
    return clampStatPair(parts[0], parts[1], statKey);
  }
  return clampStatPair(fallbackMin, fallbackMax, statKey);
}

function parseDragonCustomStatTokens(tokens = []) {
  let customStats = null;
  let spawnChance = null;

  for (const rawTok of tokens) {
    const str = String(rawTok || '').trim();
    if (!str) continue;

    const kvMatch = str.match(/^(hp|atk|def|spd)[:=](\d+)\s*-\s*(\d+)$/i);
    if (kvMatch) {
      const key = kvMatch[1].toLowerCase();
      if (!customStats) customStats = {};
      customStats[key] = clampStatPair(Number(kvMatch[2]), Number(kvMatch[3]), key);
      continue;
    }

    const slashMatch = str.match(
      /^(\d+-\d+)\s*\/\s*(\d+-\d+)\s*\/\s*(\d+-\d+)\s*\/\s*(\d+-\d+)$/
    );
    if (slashMatch) {
      if (!customStats) customStats = {};
      customStats.hp = parseStatRange(slashMatch[1], 500, 1200, 'hp');
      customStats.atk = parseStatRange(slashMatch[2], 100, 250, 'atk');
      customStats.def = parseStatRange(slashMatch[3], 25, 50, 'def');
      customStats.spd = parseStatRange(slashMatch[4], 1, MAX_SPD_STAT, 'spd');
      continue;
    }

    const numVal = Number(str);
    if (spawnChance === null && Number.isFinite(numVal) && numVal > 0) {
      spawnChance = numVal;
    }
  }

  return {
    spawnChance: spawnChance !== null ? spawnChance : 2,
    customStats: customStats && Object.keys(customStats).length > 0 ? customStats : null,
  };
}

function buildDragonReviewEmbed(dragon, stage = 'dev') {
  const rObj = RARITIES[dragon.rarity] || {};
  const blocks = DEV_MUTATION_STYLES.map((mut) => {
    const s = getDragonMaxStatsPreview(dragon.rarity, dragon.customStats, mut.options);
    const tpsPct = getDragonTpsPercentage({
      rarity: dragon.rarity,
      baseStats: s,
      customStats: dragon.customStats,
    });
    return (
      `**${mut.label}**\n` +
      `HP: \`${s.hp}\`\n` +
      `ATK: \`${s.atk}\`\n` +
      `DEF: \`${s.def}\`\n` +
      `SPD: \`${s.spd}\`\n` +
      `TPS: \`${tpsPct}%\``
    );
  });

  return new EmbedBuilder()
    .setColor(rObj.color || 0x5865f2)
    .setTitle(`${dragon.icon || '🐉'} ${dragon.name} (\`ID: ${dragon.id}\`)`)
    .setDescription(
      `Rarity: ${rObj.icon || ''} **${dragon.rarity}** (${dragon.spawnChance ?? 2}%) • Stage: **${String(stage).toUpperCase()}**\n\n` +
        blocks.join('\n\n')
    )
    .setFooter({ text: `Max SPD Limit: ${MAX_SPD_STAT}` });
}

function buildDragonReviewSelectRow(dragons = []) {
  const options = dragons.slice(0, 25).map((d) => ({
    label: `${d.name} (${d.rarity})`.slice(0, 100),
    description: `ID: ${d.id} • ${d.spawnChance ?? 2}%`.slice(0, 100),
    value: String(d.id),
  }));

  const select = new StringSelectMenuBuilder()
    .setCustomId('dev_unreleased_dragon_select')
    .setPlaceholder('Select a dragon to review stats...')
    .addOptions(options);

  return new ActionRowBuilder().addComponents(select);
}

function buildMaxStatsPreviewBlock(rarityKey, customStats = null) {
  const baseMax = getDragonMaxStatsPreview(rarityKey, customStats, {
    lunar: false,
    shiny: false,
  });
  const lunarMax = getDragonMaxStatsPreview(rarityKey, customStats, {
    lunar: true,
    shiny: false,
  });
  const shinyMax = getDragonMaxStatsPreview(rarityKey, customStats, {
    lunar: false,
    shiny: true,
  });
  const bothMax = getDragonMaxStatsPreview(rarityKey, customStats, {
    lunar: true,
    shiny: true,
  });

  const fmt = (s) =>
    `HP \`${s.hp}\` | ATK \`${s.atk}\` | DEF \`${s.def}\` | SPD \`${s.spd}\``;

  return (
    `• **Max Stats Preview (100% TPS):** ${fmt(baseMax)}\n` +
    `• **Max Stats Preview (Lunar 🌙 +15%):** ${fmt(lunarMax)}\n` +
    `• **Max Stats Preview (Shiny ✨ +20%):** ${fmt(shinyMax)}\n` +
    `• **Max Stats Preview (Lunar 🌙 + Shiny ✨):** ${fmt(bothMax)}`
  );
}

function formatBytes(bytes) {
  const b = Math.max(0, Number(bytes || 0));
  if (b < 1024) return `${b} B`;
  const kb = b / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(2)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

function getFileSizeSafe(filePath) {
  try {
    if (!fs.existsSync(filePath)) return 0;
    return fs.statSync(filePath).size;
  } catch {
    return 0;
  }
}

function getDirectorySizeSafe(dirPath, skipNames = new Set(['node_modules', '.git'])) {
  let total = 0;
  try {
    if (!fs.existsSync(dirPath)) return 0;
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      if (skipNames.has(entry.name)) continue;
      const fullPath = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        total += getDirectorySizeSafe(fullPath, skipNames);
      } else if (entry.isFile()) {
        total += fs.statSync(fullPath).size;
      }
    }
  } catch {
    // ignore permission/read errors
  }
  return total;
}

function formatUptime(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds || 0)));
  const days = Math.floor(s / 86400);
  const hours = Math.floor((s % 86400) / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const parts = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (mins > 0) parts.push(`${mins}m`);
  parts.push(`${secs}s`);
  return parts.join(' ');
}

function parseDurationMs(raw) {
  if (!raw) return null;
  const token = String(raw).trim().toLowerCase();
  if (['perm', 'permanent', 'forever', 'inf', 'infinite', '0'].includes(token)) {
    return { permanent: true, ms: null, label: 'Permanent' };
  }

  const match = token.match(/^(\d+)\s*(s|sec|m|min|h|hr|d|day|w|wk)$/);
  if (!match) return null;

  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return null;

  const unit = match[2];
  const multipliers = {
    s: 1000,
    sec: 1000,
    m: 60 * 1000,
    min: 60 * 1000,
    h: 60 * 60 * 1000,
    hr: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
    day: 24 * 60 * 60 * 1000,
    w: 7 * 24 * 60 * 60 * 1000,
    wk: 7 * 24 * 60 * 60 * 1000,
  };

  const ms = amount * multipliers[unit];
  return {
    permanent: false,
    ms,
    label: `${amount}${unit}`,
  };
}

async function resolveTargetPlayer(message, rawToken) {
  const mentioned = message.mentions.users.first();
  if (mentioned) {
    return {
      discordId: String(mentioned.id),
      displayName: mentioned.username,
      user: getUser(mentioned.id),
    };
  }

  if (!rawToken) return null;
  const cleaned = String(rawToken).replace(/[<@!>]/g, '').trim();
  const lowerQuery = cleaned.toLowerCase();

  if (/^\d{7}$/.test(cleaned)) {
    const foundByCode = findUserByUserCode(cleaned);
    if (foundByCode) {
      return {
        discordId: String(foundByCode.discordId),
        displayName: `User (${foundByCode.userCode})`,
        user: foundByCode.user,
      };
    }
  }

  if (/^\d{17,20}$/.test(cleaned)) {
    return {
      discordId: cleaned,
      displayName: `User (${cleaned})`,
      user: getUser(cleaned),
    };
  }

  if (message.guild) {
    const members = await message.guild.members
      .fetch({ query: cleaned, limit: 10 })
      .catch(() => message.guild.members.cache);

    const matched =
      members.find(
        (m) =>
          m.user.username.toLowerCase() === lowerQuery ||
          m.displayName.toLowerCase() === lowerQuery
      ) ||
      members.find(
        (m) =>
          m.user.username.toLowerCase().includes(lowerQuery) ||
          m.displayName.toLowerCase().includes(lowerQuery)
      );

    if (matched) {
      return {
        discordId: String(matched.user.id),
        displayName: matched.user.username,
        user: getUser(matched.user.id),
      };
    }
  }

  return null;
}

function getAdminFilterLabel(key) {
  const map = {
    ALL: 'All',
    GOD: 'God',
    EVENT: 'Event',
    MYTHIC: 'Mythic',
    LEGENDARY: 'Legendary',
    EPIC: 'Epic',
    RARE: 'Rare',
    COMMON: 'Common',
  };
  return map[key] || 'All';
}

function getAdminSortLabel(mode) {
  if (mode === 'alpha') return 'A-Z';
  if (mode === 'id') return 'ID';
  return 'Rarity';
}

function buildDragonCatalogView(page = 1, filterKey = 'ALL', sortMode = 'rarity') {
  reloadDynamicContent();
  const filtered =
    !filterKey || filterKey === 'ALL'
      ? [...DRAGONS]
      : DRAGONS.filter((d) => String(d.rarity || 'COMMON').toUpperCase() === filterKey);

  if (sortMode === 'alpha') {
    filtered.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
  } else if (sortMode === 'id') {
    filtered.sort((a, b) => String(a.id || '').localeCompare(String(b.id || '')));
  } else {
    filtered.sort((a, b) => {
      const rw = (ADMIN_RARITY_WEIGHT[b?.rarity] ?? -1) - (ADMIN_RARITY_WEIGHT[a?.rarity] ?? -1);
      if (rw !== 0) return rw;
      return String(a?.name || '').localeCompare(String(b?.name || ''));
    });
  }

  const perPage = 15;
  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const safePage = Math.max(1, Math.min(totalPages, page));
  const start = (safePage - 1) * perPage;
  const slice = filtered.slice(start, start + perPage);

  const filterLabel = getAdminFilterLabel(filterKey);
  const sortLabel = getAdminSortLabel(sortMode);

  const lines =
    slice.length > 0
      ? slice.map((d) => {
          const rIcon = RARITIES[d.rarity]?.icon || '';
          const previewName = formatDragonDisplayName(d);
          return `\`ID: ${d.id}\` ${d.icon} **${previewName}** ${rIcon}`;
        })
      : [`No dragon species found for filter **${filterLabel}**.`];

  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle('🐉 DRAGON ID LIST')
    .setDescription(
      `Total: **${filtered.length}** | Filter: **${filterLabel}** | Order: **${sortLabel}**\n\n` +
        lines.join('\n')
    )
    .setFooter({
      text: `Page ${safePage}/${totalPages} • Usage: .admin givedragon <username|7-digit-id> <dragon-id> [shiny] [lunar]`,
    });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('adm_gd_prev')
      .setLabel('Prev')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(safePage <= 1),
    new ButtonBuilder()
      .setCustomId('adm_gd_next')
      .setLabel('Next')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(safePage >= totalPages),
    new ButtonBuilder()
      .setCustomId('adm_gd_filter')
      .setLabel(`Filter: ${filterLabel}`)
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId('adm_gd_sort')
      .setLabel(`Order: ${sortLabel}`)
      .setStyle(ButtonStyle.Primary)
  );

  return { embed, row, page: safePage, totalPages };
}

function findDragonSpecies(query) {
  reloadDynamicContent();
  const q = String(query || '').trim().toLowerCase();
  if (!q) return null;

  return (
    DRAGONS.find((d) => String(d.id).toLowerCase() === q) ||
    DRAGONS.find((d) => String(d.name).toLowerCase() === q) ||
    DRAGONS.find((d) => String(d.name).toLowerCase().includes(q)) ||
    null
  );
}

function parseGiveDragonArgs(rawTokens) {
  const tokens = [...rawTokens];
  let wantShiny = false;
  let wantLunar = false;

  while (tokens.length > 0) {
    const last = String(tokens[tokens.length - 1] || '').toLowerCase();
    if (last === 'shiny') {
      wantShiny = true;
      tokens.pop();
    } else if (last === 'lunar') {
      wantLunar = true;
      tokens.pop();
    } else {
      break;
    }
  }

  return {
    dragonQuery: tokens.join(' ').trim(),
    wantShiny,
    wantLunar,
  };
}

// --- Interactive UI Builder for `.admin add npc` ---

function buildNpcBuilderEmbed(state) {
  const npcDef = ALL_NPC_DEFINITIONS.find((d) => d.id === state.npcId) || ALL_NPC_DEFINITIONS[0];
  const variantObj = state.variantId
    ? NPC_VARIANTS.find((v) => v.id === state.variantId)
    : null;
  const traitObj = state.traitId
    ? NPC_TRAITS.find((t) => t.id === state.traitId)
    : null;
  const tierObj = state.tierKey
    ? NPC_TIERS.find((t) => t.key === state.tierKey)
    : NPC_TIERS[0];

  const mutIds = Array.isArray(state.mutationIds) ? state.mutationIds : [];
  const allMutSelected = mutIds.length === NPC_MUTATIONS.length && NPC_MUTATIONS.length > 0;
  const mutText =
    mutIds.length === 0
      ? '*None*'
      : allMutSelected
        ? `**ALL (${mutIds.length}/${NPC_MUTATIONS.length})**`
        : mutIds.map((id) => `\`${id}\``).join(', ');

  const targetText = state.targetDiscordId
    ? `<@${state.targetDiscordId}> (\`${state.targetDiscordId}\`)`
    : '*Not set — mention `@user` or reply/type user ID*';

  const previewMps = computeNpcMps(
    {
      speciesId: npcDef.id,
      baseMps: npcDef.baseMps,
      moneyBonusPct: npcDef.moneyBonusPct || 0,
      variantId: variantObj ? variantObj.id : null,
      mutationIds: mutIds,
      tierKey: tierObj ? tierObj.key : 'None',
      traitId: traitObj ? traitObj.id : null,
      level: state.level || 1,
    },
    {}
  );

  return new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle('🛠️ ADMIN NPC BUILDER')
    .setDescription(
      `• **Target:** ${targetText}\n` +
        `• **NPC ID:** \`${npcDef.id}\` (${npcDef.icon} **${npcDef.name}**)\n` +
        `• **Variant ID:** \`${variantObj ? variantObj.id : 'none'}\` (${variantObj ? `${variantObj.icon} ${variantObj.name}` : 'None'})\n` +
        `• **Trait ID:** \`${traitObj ? traitObj.id : 'none'}\` (${traitObj ? `${traitObj.icon} ${traitObj.name}` : 'None'})\n` +
        `• **Tier ID:** \`${tierObj ? tierObj.key : 'None'}\`\n` +
        `• **Mutation IDs:** ${mutText}\n` +
        `• **Level:** \`${state.level || 1}\` • **Est. MPS:** 💰 **${formatMoneySuffix(previewMps)}/s**\n\n` +
        `*Select a category button below to pick IDs. For Mutations, use **Select All** to apply all mutations at once.*`
    )
    .setFooter({ text: 'Tip: Mention @user or type a Discord/7-digit ID in chat to set target.' });
}

function buildNpcCategoryButtons(activeCategory = null) {
  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('adm_npc_cat_npc')
      .setLabel('NPC')
      .setStyle(activeCategory === 'npc' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('adm_npc_cat_variant')
      .setLabel('Variant')
      .setStyle(activeCategory === 'variant' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('adm_npc_cat_trait')
      .setLabel('Trait')
      .setStyle(activeCategory === 'trait' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('adm_npc_cat_tier')
      .setLabel('Tier')
      .setStyle(activeCategory === 'tier' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('adm_npc_cat_mutation')
      .setLabel('Mutation')
      .setStyle(activeCategory === 'mutation' ? ButtonStyle.Primary : ButtonStyle.Secondary)
  );

  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('adm_npc_confirm')
      .setLabel('Confirm Add')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId('adm_npc_reset')
      .setLabel('Reset')
      .setStyle(ButtonStyle.Danger)
  );

  return [row1, row2];
}

function buildNpcCategoryPickerComponents(state) {
  const cat = state.activeCategory;
  if (!cat) return buildNpcCategoryButtons(null);

  const rows = [];

  if (cat === 'npc') {
    const perPage = 25;
    const totalPages = Math.max(1, Math.ceil(ALL_NPC_DEFINITIONS.length / perPage));
    const page = Math.max(1, Math.min(totalPages, state.pickerPage || 1));
    const slice = ALL_NPC_DEFINITIONS.slice((page - 1) * perPage, page * perPage);

    const menu = new StringSelectMenuBuilder()
      .setCustomId('adm_npc_sel_npc')
      .setPlaceholder(`Select NPC ID (Page ${page}/${totalPages})...`)
      .addOptions(
        slice.map((d) => ({
          label: `${d.id}`.slice(0, 100),
          description: `${d.name}`.slice(0, 100),
          value: d.id,
          default: d.id === state.npcId,
        }))
      );
    rows.push(new ActionRowBuilder().addComponents(menu));

    if (totalPages > 1) {
      rows.push(
        new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId('adm_npc_pg_prev')
            .setLabel('Prev NPCs')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(page <= 1),
          new ButtonBuilder()
            .setCustomId('adm_npc_pg_next')
            .setLabel('Next NPCs')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(page >= totalPages)
        )
      );
    }
  } else if (cat === 'variant') {
    const options = [
      {
        label: 'none',
        description: 'No variant',
        value: 'none',
        default: !state.variantId,
      },
      ...NPC_VARIANTS.map((v) => ({
        label: `${v.id}`.slice(0, 100),
        description: `${v.name} (x${v.multiplier})`.slice(0, 100),
        value: v.id,
        default: state.variantId === v.id,
      })),
    ];

    const menu = new StringSelectMenuBuilder()
      .setCustomId('adm_npc_sel_variant')
      .setPlaceholder('Select Variant ID...')
      .addOptions(options.slice(0, 25));
    rows.push(new ActionRowBuilder().addComponents(menu));
  } else if (cat === 'trait') {
    const options = [
      {
        label: 'none',
        description: 'No trait',
        value: 'none',
        default: !state.traitId,
      },
      ...NPC_TRAITS.map((t) => ({
        label: `${t.id}`.slice(0, 100),
        description: `${t.name} (${t.incomeMult}x)`.slice(0, 100),
        value: t.id,
        default: state.traitId === t.id,
      })),
    ];

    const menu = new StringSelectMenuBuilder()
      .setCustomId('adm_npc_sel_trait')
      .setPlaceholder('Select Trait ID...')
      .addOptions(options.slice(0, 25));
    rows.push(new ActionRowBuilder().addComponents(menu));
  } else if (cat === 'tier') {
    const perPage = 25;
    const totalPages = Math.max(1, Math.ceil(NPC_TIERS.length / perPage));
    const page = Math.max(1, Math.min(totalPages, state.pickerPage || 1));
    const slice = NPC_TIERS.slice((page - 1) * perPage, page * perPage);

    const menu = new StringSelectMenuBuilder()
      .setCustomId('adm_npc_sel_tier')
      .setPlaceholder(`Select Tier ID (Page ${page}/${totalPages})...`)
      .addOptions(
        slice.map((t) => ({
          label: `${t.key}`.slice(0, 100),
          description: `Multiplier: ${t.incomeMult}x`.slice(0, 100),
          value: t.key,
          default: (state.tierKey || 'None') === t.key,
        }))
      );
    rows.push(new ActionRowBuilder().addComponents(menu));

    if (totalPages > 1) {
      rows.push(
        new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId('adm_npc_pg_prev')
            .setLabel('Prev Tiers')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(page <= 1),
          new ButtonBuilder()
            .setCustomId('adm_npc_pg_next')
            .setLabel('Next Tiers')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(page >= totalPages)
        )
      );
    }
  } else if (cat === 'mutation') {
    const selectedSet = new Set(Array.isArray(state.mutationIds) ? state.mutationIds : []);
    const menu = new StringSelectMenuBuilder()
      .setCustomId('adm_npc_sel_mutation')
      .setPlaceholder('Select Mutation IDs (or click Select All below)...')
      .setMinValues(0)
      .setMaxValues(Math.max(1, Math.min(25, NPC_MUTATIONS.length)))
      .addOptions(
        NPC_MUTATIONS.slice(0, 25).map((m) => ({
          label: `${m.id}`.slice(0, 100),
          description: `${m.name} (x${m.multiplier})`.slice(0, 100),
          value: m.id,
          default: selectedSet.has(m.id),
        }))
      );
    rows.push(new ActionRowBuilder().addComponents(menu));

    rows.push(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('adm_npc_mut_all')
          .setLabel('Select All')
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId('adm_npc_mut_clear')
          .setLabel('Clear All')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('adm_npc_mut_done')
          .setLabel('Done')
          .setStyle(ButtonStyle.Primary)
      )
    );
  }

  return [...rows, ...buildNpcCategoryButtons(cat)];
}

async function openNpcBuilderUi(message, initialState = {}) {
  const state = {
    targetDiscordId: initialState.targetDiscordId || null,
    targetUsername: initialState.targetUsername || null,
    npcId: initialState.npcId || ALL_NPC_DEFINITIONS[0]?.id || 'dragon_mez',
    variantId: initialState.variantId || null,
    traitId: initialState.traitId || null,
    tierKey: initialState.tierKey || 'None',
    mutationIds: Array.isArray(initialState.mutationIds) ? [...initialState.mutationIds] : [],
    level: Math.max(1, Math.min(10000, Number(initialState.level || 1))),
    activeCategory: null,
    pickerPage: 1,
  };

  const builderMsg = await message.reply({
    embeds: [buildNpcBuilderEmbed(state)],
    components: buildNpcCategoryPickerComponents(state),
  });

  const collector = builderMsg.createMessageComponentCollector({
    filter: (i) => i.user.id === OWNER_ID,
    time: 180000,
  });

  const msgCollector = message.channel.createMessageCollector({
    filter: (m) => m.author.id === OWNER_ID,
    time: 180000,
  });

  msgCollector.on('collect', async (m) => {
    const resolved = await resolveTargetPlayer(m, m.content.trim().split(/\s+/)[0]);
    if (resolved) {
      state.targetDiscordId = resolved.discordId;
      state.targetUsername = resolved.displayName;
      await builderMsg
        .edit({
          embeds: [buildNpcBuilderEmbed(state)],
          components: buildNpcCategoryPickerComponents(state),
        })
        .catch(() => {});
    }
  });

  collector.on('collect', async (interaction) => {
    const id = interaction.customId;

    if (id.startsWith('adm_npc_cat_')) {
      const cat = id.replace('adm_npc_cat_', '');
      state.activeCategory = state.activeCategory === cat ? null : cat;
      state.pickerPage = 1;
      return interaction.update({
        embeds: [buildNpcBuilderEmbed(state)],
        components: buildNpcCategoryPickerComponents(state),
      });
    }

    if (id === 'adm_npc_pg_prev') {
      state.pickerPage = Math.max(1, (state.pickerPage || 1) - 1);
      return interaction.update({
        embeds: [buildNpcBuilderEmbed(state)],
        components: buildNpcCategoryPickerComponents(state),
      });
    }

    if (id === 'adm_npc_pg_next') {
      state.pickerPage = (state.pickerPage || 1) + 1;
      return interaction.update({
        embeds: [buildNpcBuilderEmbed(state)],
        components: buildNpcCategoryPickerComponents(state),
      });
    }

    if (interaction.isStringSelectMenu()) {
      if (id === 'adm_npc_sel_npc') {
        state.npcId = interaction.values?.[0] || state.npcId;
        state.activeCategory = null;
      } else if (id === 'adm_npc_sel_variant') {
        const val = interaction.values?.[0];
        state.variantId = !val || val === 'none' ? null : val;
        state.activeCategory = null;
      } else if (id === 'adm_npc_sel_trait') {
        const val = interaction.values?.[0];
        state.traitId = !val || val === 'none' ? null : val;
        state.activeCategory = null;
      } else if (id === 'adm_npc_sel_tier') {
        state.tierKey = interaction.values?.[0] || 'None';
        state.activeCategory = null;
      } else if (id === 'adm_npc_sel_mutation') {
        state.mutationIds = Array.isArray(interaction.values) ? [...interaction.values] : [];
      }

      return interaction.update({
        embeds: [buildNpcBuilderEmbed(state)],
        components: buildNpcCategoryPickerComponents(state),
      });
    }

    if (id === 'adm_npc_mut_all') {
      state.mutationIds = NPC_MUTATIONS.map((m) => m.id);
      return interaction.update({
        embeds: [buildNpcBuilderEmbed(state)],
        components: buildNpcCategoryPickerComponents(state),
      });
    }

    if (id === 'adm_npc_mut_clear') {
      state.mutationIds = [];
      return interaction.update({
        embeds: [buildNpcBuilderEmbed(state)],
        components: buildNpcCategoryPickerComponents(state),
      });
    }

    if (id === 'adm_npc_mut_done') {
      state.activeCategory = null;
      return interaction.update({
        embeds: [buildNpcBuilderEmbed(state)],
        components: buildNpcCategoryPickerComponents(state),
      });
    }

    if (id === 'adm_npc_reset') {
      state.npcId = ALL_NPC_DEFINITIONS[0]?.id || 'dragon_mez';
      state.variantId = null;
      state.traitId = null;
      state.tierKey = 'None';
      state.mutationIds = [];
      state.level = 1;
      state.activeCategory = null;
      return interaction.update({
        embeds: [buildNpcBuilderEmbed(state)],
        components: buildNpcCategoryPickerComponents(state),
      });
    }

    if (id === 'adm_npc_confirm') {
      if (!state.targetDiscordId) {
        return interaction.reply({
          content: '❌ Set a target user first by mentioning `@user` or typing a user ID in chat.',
          ephemeral: true,
        });
      }

      const npcDef =
        ALL_NPC_DEFINITIONS.find((d) => d.id === state.npcId) || ALL_NPC_DEFINITIONS[0];
      const variantObj = state.variantId
        ? NPC_VARIANTS.find((v) => v.id === state.variantId)
        : null;
      const traitObj = state.traitId
        ? NPC_TRAITS.find((t) => t.id === state.traitId)
        : null;
      const tierObj = getTierByQuery(state.tierKey);

      const targetUser = getUser(state.targetDiscordId);
      const createdNpc = addNpcToUser(
        state.targetDiscordId,
        {
          speciesId: npcDef.id,
          baseSpeciesId: npcDef.baseId || npcDef.id,
          name: npcDef.name,
          icon: npcDef.icon,
          baseMps: npcDef.baseMps,
          moneyBonusPct: npcDef.moneyBonusPct || 0,
          isSecret: false,
          variantId: variantObj ? variantObj.id : null,
          mutationIds: Array.isArray(state.mutationIds) ? [...state.mutationIds] : [],
          tierKey: tierObj ? tierObj.key : 'None',
          traitId: traitObj ? traitObj.id : null,
          level: state.level || 1,
          abilityTitle: npcDef.abilityTitle,
          abilityDescription: npcDef.abilityDescription,
          perks: npcDef.perks || {},
        },
        { autoEquip: true }
      );

      const mps = computeNpcMps(createdNpc, targetUser.upgrades || {});
      const displayName = formatNpcDisplayName(createdNpc);

      const doneEmbed = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle('✅ NPC ADDED')
        .setDescription(
          `Added ${createdNpc.icon} ${displayName} (\`#${createdNpc.id}\`) to <@${state.targetDiscordId}> (\`User ID: ${targetUser.userCode}\`)!\n` +
            `• **NPC ID:** \`${npcDef.id}\`\n` +
            `• **Variant ID:** \`${variantObj ? variantObj.id : 'none'}\`\n` +
            `• **Trait ID:** \`${traitObj ? traitObj.id : 'none'}\`\n` +
            `• **Tier ID:** \`${tierObj ? tierObj.key : 'None'}\`\n` +
            `• **Mutation IDs:** ${
              createdNpc.mutationIds.length > 0
                ? createdNpc.mutationIds.map((m) => `\`${m}\``).join(', ')
                : '`none`'
            }\n` +
            `• **Level:** \`${createdNpc.level}\` • **MPS:** 💰 **${formatMoneySuffix(mps)}/s**`
        );

      collector.stop('done');
      msgCollector.stop('done');
      return interaction.update({ embeds: [doneEmbed], components: [] });
    }
  });

  collector.on('end', () => {
    msgCollector.stop('ended');
    builderMsg.edit({ components: [] }).catch(() => {});
  });
}

/**
 * Parses: .admin add npc <npc name> <set variant> <set trait> <set tier> <set lvl> @user
 * Or opens the interactive NPC Builder UI when called with fewer args.
 */
async function handleAdminAddNpc(message, argsAfterNpc) {
  const mentionedUser = message.mentions.users.first();
  const tokens = argsAfterNpc.filter(
    (tok) => !/^<@!?\d{15,22}>$/.test(String(tok || '').trim())
  );

  if (tokens.length < 5) {
    const resolvedTarget = mentionedUser
      ? { discordId: String(mentionedUser.id), displayName: mentionedUser.username }
      : await resolveTargetPlayer(message, tokens[0]);

    return openNpcBuilderUi(message, {
      targetDiscordId: resolvedTarget?.discordId || null,
      targetUsername: resolvedTarget?.displayName || null,
    });
  }

  if (!mentionedUser) {
    return message.reply(
      '❌ Missing target user! Usage: `.admin add npc <npc name> <variant|none> <trait> <tier> <lvl> @user` (or `.admin add npc` for UI)'
    );
  }

  const lvlToken = String(tokens[tokens.length - 1] || '').trim();
  const level = Math.floor(Number(lvlToken));
  if (!Number.isFinite(level) || level < 1 || level > 10000) {
    return message.reply(`❌ Invalid NPC level \`${lvlToken}\`. Enter a level of at least \`1\`.`);
  }

  const tierToken = String(tokens[tokens.length - 2] || '').trim();
  const tierObj = getTierByQuery(tierToken);
  if (!tierObj) {
    return message.reply(
      `❌ Invalid NPC tier \`${tierToken}\`. Examples: \`None\`, \`D\`, \`C\`, \`B\`, \`A\`, \`A-\`, \`A+\`, \`S\`, \`Z\`, \`帝\`, \`度\`, \`∞\`, \`Σ\`.`
    );
  }

  const traitToken = String(tokens[tokens.length - 3] || '').trim();
  const isExplicitNoneTrait = ['none', '-'].includes(traitToken.toLowerCase());
  let traitObj = isExplicitNoneTrait ? null : getTraitByQuery(traitToken);
  let traitConsumed = 1;
  if (!traitObj && !isExplicitNoneTrait && tokens.length >= 6) {
    const twoWordTrait = `${tokens[tokens.length - 4]} ${tokens[tokens.length - 3]}`;
    const candidate = getTraitByQuery(twoWordTrait);
    if (candidate) {
      traitObj = candidate;
      traitConsumed = 2;
    }
  }
  if (!traitObj && !isExplicitNoneTrait) {
    return message.reply(
      `❌ Invalid NPC trait \`${traitToken}\`. Examples: \`none\`, \`ninja\`, \`sakura\`, \`rich\`, \`swordsman\`, \`cursed\`, \`paladin\`, \`dna\`, \`king_of_all\`, \`all_seeing_eye\`.`
    );
  }

  const variantIdx = tokens.length - 2 - traitConsumed - 1;
  const variantToken = String(tokens[variantIdx] || '').trim();
  const isExplicitNone = ['none', 'normal', 'default', '-'].includes(variantToken.toLowerCase());
  const variantObj = isExplicitNone ? null : getVariantByQuery(variantToken);
  if (!isExplicitNone && !variantObj) {
    return message.reply(
      `❌ Invalid NPC variant \`${variantToken}\`. Use \`none\` or one of: \`gold\`, \`diamond\`, \`shiny\`, \`emerald\`, \`rainbow\`, \`immortal\`.`
    );
  }

  const npcNameTokens = tokens.slice(0, variantIdx);
  const npcNameQuery = npcNameTokens.join(' ').replace(/^["']|["']$/g, '').trim();
  const npcDef = getNpcDefinitionByQuery(npcNameQuery);
  if (!npcDef) {
    return message.reply(
      `❌ Unknown NPC \`${npcNameQuery}\`. Use \`.admin add npc\` to pick from the full NPC ID list.`
    );
  }

  const targetUser = getUser(mentionedUser.id);
  const createdNpc = addNpcToUser(
    mentionedUser.id,
    {
      speciesId: npcDef.id,
      baseSpeciesId: npcDef.baseId || npcDef.id,
      name: npcDef.name,
      icon: npcDef.icon,
      baseMps: npcDef.baseMps,
      moneyBonusPct: npcDef.moneyBonusPct || 0,
      isSecret: false,
      variantId: variantObj ? variantObj.id : null,
      mutationIds: [],
      tierKey: tierObj.key,
      traitId: traitObj ? traitObj.id : null,
      level,
      abilityTitle: npcDef.abilityTitle,
      abilityDescription: npcDef.abilityDescription,
      perks: npcDef.perks || {},
    },
    { autoEquip: true }
  );

  const mps = computeNpcMps(createdNpc, targetUser.upgrades || {});
  const displayName = formatNpcDisplayName(createdNpc);

  return message.reply(
    `✅ Added NPC ${createdNpc.icon} ${displayName} (\`#${createdNpc.id}\`) to **${mentionedUser.username}** (\`User ID: ${targetUser.userCode}\`)!\n` +
      `• **Variant:** ${variantObj ? `${variantObj.icon} **${variantObj.name}**` : '*None*'}\n` +
      `• **Trait:** ${traitObj ? `${traitObj.icon} **${traitObj.name}**` : '*None*'}\n` +
      `• **Tier:** **${tierObj.label}** • **Level:** **${level}**\n` +
      `• **Computed MPS:** 💰 **${formatMoneySuffix(mps)}/s**`
  );
}

async function handleDevReleaseCommands(message, rootCmd, args, client) {
  if (!isAuthorizedAdmin(message)) {
    return message.reply('❌ Only the bot owner can use this command.');
  }

  reloadDynamicContent();
  const cmd = String(rootCmd || '').toLowerCase();

  if (cmd === 'devsmode') {
    const action = String(args?.[0] || '').toLowerCase();

    if (!action || action === 'status') {
      const rel = getReleaseStageInfo();
      const stageLabel =
        rel.releaseStage === 'main'
          ? '🟢 MAIN (Public for Everyone)'
          : rel.releaseStage === 'beta'
            ? '🟡 BETA (Beta Testers + Devs)'
            : '🔴 DEV ONLY (Owner + Devs Mode)';

      return message.reply(
        `🛠️ **DEV & RELEASE COMMANDS LIST**\n` +
          `• **Current Stage:** ${stageLabel} | **SPD Max Limit:** \`${MAX_SPD_STAT}\`\n` +
          `• \`.devsmode add @user\` / \`.devsmode remove @user\` — Separate 0-stat dev profile\n` +
          `• \`.devadddragon <id> <name> <rarity> <emojiNameOrId> [spawnChance] [hp=min-max atk=min-max def=min-max spd=min-max]\` — Add unreleased dragon + 100% TPS / Lunar / Shiny max stats preview\n` +
          `• \`.devaddrarity <KEY> <Name> <hexColor> <emojiNameOrId> <hp> <atk> <def> <spd>\` — Add unreleased rarity + max stats preview\n` +
          `• \`.devlistunreleased\` — List queued unreleased dragons & rarities with interactive Dragon Review UI\n` +
          `• \`.devreleasebeta\` (\`.devrb\`) — Release to Beta Testers\n` +
          `• \`.devreleasemain\` (\`.devrm\`) — Release to Main Public`
      );
    }

    if (action === 'add' || action === 'remove') {
      const target = await resolveTargetPlayer(message, args[1]);
      if (!target) {
        return message.reply(
          `❌ Usage: \`.devsmode ${action} <@user|username|7-digit-id>\``
        );
      }

      const enable = action === 'add';
      const updated = updateUser(target.discordId, (u) => {
        u.devsMode = enable;
        if (enable && (!u.devProfile || typeof u.devProfile !== 'object')) {
          u.devProfile = createZeroDevProfile(target.discordId);
        }
        return u;
      });

      const mainPoints = Number(updated.points || 0);
      const devPoints = Number(updated.devProfile?.points || 0);

      return message.reply(
        enable
          ? `✅ **DEVS MODE ENABLED** for **${target.displayName}** (\`User ID: ${updated.userCode}\`)!\n` +
              `• **Separate Dev Profile:** All stats start at \`0\` (Main data is untouched: \`Main PTS: ${mainPoints}\` | \`Dev PTS: ${devPoints}\`)\n` +
              `• Admin commands (like \`.admin setpoints\`) will apply to their **Dev** data while in Devs Mode.`
          : `🔄 **DEVS MODE REMOVED** for **${target.displayName}** (\`User ID: ${updated.userCode}\`). Returned to Main data (\`Main PTS: ${mainPoints}\`).`
      );
    }

    return message.reply('❌ Usage: `.devsmode add @user` or `.devsmode remove @user`');
  }

  if (cmd === 'devaddrarity') {
    const rawKey = String(args?.[0] || '').toUpperCase().replace(/[^A-Z0-9_]/g, '');
    const name = String(args?.[1] || '').trim();
    const hexRaw = String(args?.[2] || '#00ffff').trim().replace(/^#/, '');
    const emojiInput = args?.[3];
    const hpRange = parseStatRange(args?.[4], 600, 1400, 'hp');
    const atkRange = parseStatRange(args?.[5], 110, 260, 'atk');
    const defRange = parseStatRange(args?.[6], 30, 55, 'def');
    const spdRange = parseStatRange(args?.[7], 1, MAX_SPD_STAT, 'spd');

    if (!rawKey || !name || !emojiInput) {
      return message.reply(
        '❌ Usage: `.devaddrarity <KEY> <Name> <hexColor> <emojiNameOrId> <hpMin-hpMax> <atkMin-atkMax> <defMin-defMax> <spdMin-spdMax>`'
      );
    }

    const parsedColor = Number.parseInt(hexRaw, 16);
    const color = Number.isFinite(parsedColor) ? parsedColor : 0x00ffff;
    const resolvedIcon = await resolvePortalOrRawEmoji(client || message.client, emojiInput);

    const current = readUnreleasedContent();
    current.rarities[rawKey] = {
      key: rawKey,
      name,
      icon: resolvedIcon,
      color,
      baseShinyChancePct: 0.2,
      unreleased: true,
      stats: {
        hp: hpRange,
        atk: atkRange,
        def: defRange,
        spd: spdRange,
      },
    };
    writeUnreleasedContent(current);

    return message.reply(
      `✨ Added unreleased rarity ${resolvedIcon} **${name}** (\`${rawKey}\`)!\n` +
        `• **Base Range:** HP \`${hpRange.min}-${hpRange.max}\` | ATK \`${atkRange.min}-${atkRange.max}\` | DEF \`${defRange.min}-${defRange.max}\` | SPD \`${spdRange.min}-${spdRange.max}\` *(Max SPD: ${MAX_SPD_STAT})*\n` +
        `${buildMaxStatsPreviewBlock(rawKey, null)}`
    );
  }

  if (cmd === 'devadddragon') {
    const dragonId = String(args?.[0] || '').toLowerCase().replace(/[^a-z0-9_]/g, '');
    const dragonName = String(args?.[1] || '').trim();
    const rarityKey = String(args?.[2] || '').toUpperCase().trim();
    const emojiInput = args?.[3];

    if (!dragonId || !dragonName || !rarityKey || !emojiInput) {
      return message.reply(
        '❌ Usage: `.devadddragon <id> <name> <RARITY> <emojiNameOrId> [spawnChance] [hp=min-max] [atk=min-max] [def=min-max] [spd=min-max]`'
      );
    }

    if (!RARITIES[rarityKey]) {
      return message.reply(
        `❌ Unknown rarity \`${rarityKey}\`. Available: ${Object.keys(RARITIES).join(', ')}`
      );
    }

    const { spawnChance, customStats } = parseDragonCustomStatTokens(args.slice(4));
    const resolvedIcon = await resolvePortalOrRawEmoji(client || message.client, emojiInput);

    const current = readUnreleasedContent();
    const filteredDragons = current.dragons.filter(
      (d) => String(d.id).toLowerCase() !== dragonId
    );

    filteredDragons.push({
      id: dragonId,
      name: dragonName,
      icon: resolvedIcon,
      rarity: rarityKey,
      spawnChance,
      customStats,
      unreleased: true,
    });

    writeUnreleasedContent({
      ...current,
      dragons: filteredDragons,
    });

    const effectiveRanges = getDragonStatRanges(rarityKey, customStats);
    const statSourceLabel = customStats ? 'Custom Dragon Stats' : `${rarityKey} Rarity Stats`;

    return message.reply(
      `🐉 Added unreleased dragon ${resolvedIcon} **${dragonName}** (\`ID: ${dragonId}\`)!\n` +
        `• **Rarity:** ${RARITIES[rarityKey].icon} **${rarityKey}** | **Spawn:** **${spawnChance}%** | **Source:** *${statSourceLabel}*\n` +
        `• **Stat Range:** HP \`${effectiveRanges.hp.min}-${effectiveRanges.hp.max}\` | ATK \`${effectiveRanges.atk.min}-${effectiveRanges.atk.max}\` | DEF \`${effectiveRanges.def.min}-${effectiveRanges.def.max}\` | SPD \`${effectiveRanges.spd.min}-${effectiveRanges.spd.max}\` *(Max SPD: ${MAX_SPD_STAT})*\n` +
        `${buildMaxStatsPreviewBlock(rarityKey, customStats)}`
    );
  }

  if (cmd === 'devlistunreleased') {
    const current = readUnreleasedContent();
    const rel = getReleaseStageInfo();
    const rarityEntries = Object.values(current.rarities || {});
    const dragonEntries = Array.isArray(current.dragons) ? current.dragons : [];

    const rLines =
      rarityEntries.length > 0
        ? rarityEntries.map((r) => `• ${r.icon} **${r.name}** (\`${r.key}\`)`).join('\n')
        : '• *None*';

    const dLines =
      dragonEntries.length > 0
        ? dragonEntries
            .map(
              (d) =>
                `• ${d.icon} **${d.name}** (\`ID: ${d.id}\`) — **${d.rarity}** (${d.spawnChance ?? 2}%)`
            )
            .join('\n')
        : '• *None*';

    const queueEmbed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('📦 UNRELEASED CONTENT QUEUE')
      .setDescription(
        `(Stage: **${rel.releaseStage.toUpperCase()}** • Max SPD: \`${MAX_SPD_STAT}\`)\n\n` +
          `**Rarities (${rarityEntries.length}):**\n${rLines}\n\n` +
          `**Dragons (${dragonEntries.length}):**\n${dLines}`
      );

    const reviewBtnRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('dev_open_dragon_review')
        .setLabel('Select Dragon to Review')
        .setStyle(ButtonStyle.Primary)
        .setDisabled(dragonEntries.length === 0)
    );

    const queueMsg = await message.reply({
      embeds: [queueEmbed],
      components: [reviewBtnRow],
    });

    if (dragonEntries.length === 0) return queueMsg;

    const collector = queueMsg.createMessageComponentCollector({
      filter: (i) => i.user.id === OWNER_ID,
      time: 120000,
    });

    collector.on('collect', async (interaction) => {
      if (interaction.customId === 'dev_open_dragon_review') {
        const selectRow = buildDragonReviewSelectRow(dragonEntries);
        const backRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId('dev_back_to_queue')
            .setLabel('Back to Queue')
            .setStyle(ButtonStyle.Secondary)
        );
        return interaction.update({
          embeds: [queueEmbed],
          components: [selectRow, backRow],
        });
      }

      if (
        interaction.isStringSelectMenu() &&
        interaction.customId === 'dev_unreleased_dragon_select'
      ) {
        const chosenId = String(interaction.values?.[0] || '');
        const foundDragon = dragonEntries.find((d) => String(d.id) === chosenId);
        if (!foundDragon) {
          return interaction.reply({ content: '❌ Dragon not found.', ephemeral: true });
        }

        const reviewEmbed = buildDragonReviewEmbed(foundDragon, rel.releaseStage);
        const navRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId('dev_open_dragon_review')
            .setLabel('Change Dragon')
            .setStyle(ButtonStyle.Primary),
          new ButtonBuilder()
            .setCustomId('dev_back_to_queue')
            .setLabel('Back to Queue')
            .setStyle(ButtonStyle.Secondary)
        );

        return interaction.update({
          embeds: [reviewEmbed],
          components: [navRow],
        });
      }

      if (interaction.customId === 'dev_back_to_queue') {
        return interaction.update({
          embeds: [queueEmbed],
          components: [reviewBtnRow],
        });
      }
    });

    collector.on('end', () => {
      queueMsg.edit({ components: [] }).catch(() => {});
    });

    return queueMsg;
  }

  if (['devreleasebeta', 'devrb', 'devreleasemain', 'devrm'].includes(cmd)) {
    const isMainRelease = cmd === 'devreleasemain' || cmd === 'devrm';
    const targetStage = isMainRelease ? 'main' : 'beta';
    const currentSettings = getReleaseStageInfo();

    if (currentSettings.releaseStage === targetStage) {
      return message.reply(
        isMainRelease
          ? 'ℹ️ Content is **already released to MAIN (Public)**!'
          : 'ℹ️ Content is **already released to BETA TESTERS**!'
      );
    }

    const confirmEmbed = new EmbedBuilder()
      .setColor(isMainRelease ? 0x2ecc71 : 0xf1c40f)
      .setTitle(
        isMainRelease
          ? '🚀 CONFIRM MAIN PUBLIC RELEASE'
          : '🧪 CONFIRM BETA TESTER RELEASE'
      )
      .setDescription(
        isMainRelease
          ? 'Are you sure you want to release all unreleased features, dragons, and rarities to **MAIN (Public for ALL players)**?'
          : 'Are you sure you want to release all unreleased features, dragons, and rarities to **BETA TESTERS**?'
      )
      .setFooter({ text: 'Click Confirm to proceed or Cancel to abort (expires in 30s).' });

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`devrel_confirm_${targetStage}`)
        .setLabel('Confirm')
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId('devrel_cancel')
        .setLabel('Cancel')
        .setStyle(ButtonStyle.Danger)
    );

    const promptMsg = await message.reply({
      embeds: [confirmEmbed],
      components: [row],
    });

    const collector = promptMsg.createMessageComponentCollector({
      filter: (i) => i.user.id === OWNER_ID,
      time: 30000,
      max: 1,
    });

    collector.on('collect', async (interaction) => {
      if (interaction.customId === 'devrel_cancel') {
        const cancelEmbed = new EmbedBuilder()
          .setColor(0xe74c3c)
          .setTitle('❌ Release Cancelled')
          .setDescription(
            `Cancelled **${isMainRelease ? 'Main Public' : 'Beta Tester'}** release. Stage remains **${currentSettings.releaseStage.toUpperCase()}**.`
          );
        return interaction.update({ embeds: [cancelEmbed], components: [] });
      }

      const updated = setReleaseStageInfo(targetStage);
      const doneEmbed = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle(
          isMainRelease
            ? '🎉 RELEASED TO MAIN (PUBLIC)!'
            : '🧪 RELEASED TO BETA TESTERS!'
        )
        .setDescription(
          isMainRelease
            ? 'All unreleased dragons, rarities, and features are now **LIVE for all players**!'
            : 'All unreleased dragons, rarities, and features are now **LIVE for Beta Testers & Devs**!'
        )
        .setFooter({ text: `Active Release Stage: ${updated.releaseStage.toUpperCase()}` });

      return interaction.update({ embeds: [doneEmbed], components: [] });
    });

    collector.on('end', (collected) => {
      if (collected.size === 0) {
        promptMsg
          .edit({ content: '⏳ Release confirmation timed out.', components: [] })
          .catch(() => {});
      }
    });
  }
}

module.exports = {
  name: 'admin',
  aliases: ['adm', 'mod'],
  description:
    'Bot owner commands for managing players, dragons, NPCs, cash, economy, points, bans, tester mode, events, cache, and maintenance',
  handleDevReleaseCommands,
  async execute(message, args, client) {
    if (!isAuthorizedAdmin(message)) {
      return message.reply('❌ Only the bot owner can use this command.');
    }

    reloadDynamicContent();
    const sub = String(args?.[0] || '').toLowerCase();

    if (
      [
        'devsmode',
        'devreleasebeta',
        'devrb',
        'devreleasemain',
        'devrm',
        'devadddragon',
        'devaddrarity',
        'devlistunreleased',
      ].includes(sub)
    ) {
      return handleDevReleaseCommands(message, sub, args.slice(1), client || message.client);
    }

    // .admin add npc [@user] (opens interactive NPC Builder UI) or .admin add npc <npc name> <set variant> <set trait> <set tier> <set lvl> @user
    // .admin add testermode <user|7-digit-id>
    if (sub === 'add') {
      const feature = String(args[1] || '').toLowerCase();

      if (feature === 'npc') {
        return handleAdminAddNpc(message, args.slice(2));
      }

      if (feature === 'testermode' || feature === 'tester') {
        const target = await resolveTargetPlayer(message, args[2]);
        if (!target) {
          return message.reply(
            '❌ Usage: `.admin add testermode <username|7-digit-id>`'
          );
        }

        const { user: updated, betaGranted } = enableTesterMode(target.discordId);
        const betaNote = betaGranted
          ? '• **Beta Tester Reward:** Granted **Beta Dragon** <a:Betatesters:1577456524131832029> (Shiny ✨ + Beta Badge <a:Beta:1577345546702815293>) once to main data!\n'
          : '• **Beta Tester Reward:** Already claimed previously.\n';

        return message.reply(
          `🧪 **TESTER MODE ENABLED** for **${target.displayName}** (\`User ID: ${updated.userCode}\`)!\n` +
            betaNote +
            `• **Coins, Shards & Event Coins:** ∞ (Max/Infinite)\n` +
            `• **Dragons:** All species unlocked at **Lvl.50**, **5 Rebirths**, and **Max Stats**\n` +
            `• **Total DP:** ${formatDragonPower(updated.totalDragonPower)} *(Original data safely backed up)*`
        );
      }

      return message.reply(
        '❌ Usage:\n' +
          '• `.admin add npc [@user]` (Interactive UI) or `.admin add npc <npc name> <variant|none> <trait> <tier> <lvl> @user`\n' +
          '• `.admin add testermode <user|7-digit-id>`'
      );
    }

    // .admin remove testermode <user|7-digit-id>
    if (sub === 'remove') {
      const feature = String(args[1] || '').toLowerCase();
      if (feature !== 'testermode' && feature !== 'tester') {
        return message.reply(
          '❌ Usage: `.admin remove testermode <user|7-digit-id>`'
        );
      }

      const target = await resolveTargetPlayer(message, args[2]);
      if (!target) {
        return message.reply(
          '❌ Usage: `.admin remove testermode <username|7-digit-id>`'
        );
      }

      const restoredResult = disableTesterMode(target.discordId);
      if (!restoredResult.restored) {
        return message.reply(
          `ℹ️ **${target.displayName}** (\`User ID: ${restoredResult.user.userCode}\`) is not currently in Tester Mode.`
        );
      }

      return message.reply(
        `🔄 **TESTER MODE REMOVED** for **${target.displayName}** (\`User ID: ${restoredResult.user.userCode}\`)!\n` +
          `• Original user data has been restored (**Coins:** ${restoredResult.user.coins.toLocaleString()} | **Shards:** ${restoredResult.user.dust.toLocaleString()} | **Dragons:** ${restoredResult.user.dragons.length}).`
      );
    }

    // .admin givecash <user|7-digit-id> <amountWithSuffix>
    if (sub === 'givecash') {
      const target = await resolveTargetPlayer(message, args[1]);
      if (!target) {
        return message.reply('❌ Usage: `.admin givecash <username|7-digit-id> <amount>` (e.g., `2Dc`, `1No`, `500K`)');
      }

      const parsedAmt = parseMoneyInput(args[2]);
      if (parsedAmt === null || parsedAmt <= 0) {
        return message.reply('❌ Enter a valid positive cash amount (e.g., `100K`, `5B`, `2Dc`).');
      }

      const updated = updateUser(target.discordId, (u) => {
        u.cash = Number(u.cash || 0) + parsedAmt;
        u.totalMoneyEarned = Math.max(Number(u.totalMoneyEarned || 0), Number(u.cash || 0));
        return u;
      });

      return message.reply(
        `💰 Added **+${formatMoneySuffix(parsedAmt)}** Cash to **${target.displayName}** (\`User ID: ${updated.userCode}\`). New Cash: **${formatMoneySuffix(updated.cash)}**.`
      );
    }

    // .admin account reset @user
    if (sub === 'account' && String(args?.[1] || '').toLowerCase() === 'reset') {
      const target = await resolveTargetPlayer(message, args[2]);
      if (!target) {
        return message.reply('❌ Usage: `.admin account reset <@user|username|7-digit-id>`');
      }

      const targetRecord = target.user;
      const confirmId = `acc_reset_confirm_${message.author.id}_${target.discordId}_${Date.now()}`;
      const cancelId = `acc_reset_cancel_${message.author.id}_${target.discordId}_${Date.now()}`;

      const warningEmbed = new EmbedBuilder()
        .setColor(0xe74c3c)
        .setTitle('⚠️ Confirm Account Reset')
        .setDescription(
          `Are you sure you want to reset **${target.displayName}** (\`${target.discordId}\`)?\n\n` +
            `• **Current Coins:** ${Number(targetRecord.coins || 0).toLocaleString()}\n` +
            `• **Current Cash:** ${formatMoneySuffix(targetRecord.cash || 0)}\n` +
            `• **Current Shards:** ${Number(targetRecord.dust || 0).toLocaleString()}\n` +
            `• **Current Dragons:** ${Array.isArray(targetRecord.dragons) ? targetRecord.dragons.length : 0}\n` +
            `• **Current NPCs:** ${Array.isArray(targetRecord.npcs) ? targetRecord.npcs.length : 0}\n` +
            `• **Current Rank Points:** ${Number(targetRecord.points || 0).toLocaleString()}\n\n` +
            `Click **Confirm Reset** to wipe their save data or **Cancel** to abort.`
        );

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(confirmId)
          .setLabel('Confirm Reset')
          .setStyle(ButtonStyle.Danger),
        new ButtonBuilder()
          .setCustomId(cancelId)
          .setLabel('Cancel')
          .setStyle(ButtonStyle.Secondary)
      );

      const promptMsg = await message.reply({
        embeds: [warningEmbed],
        components: [row],
      });

      const collector = promptMsg.createMessageComponentCollector({
        filter: (i) => i.user.id === message.author.id,
        time: 30000,
        max: 1,
      });

      collector.on('collect', async (btn) => {
        if (btn.customId === cancelId) {
          const cancelledEmbed = new EmbedBuilder()
            .setColor(0x95a5a6)
            .setTitle('❌ Account Reset Cancelled')
            .setDescription(`No changes were made to **${target.displayName}**'s account.`);

          return btn.update({
            embeds: [cancelledEmbed],
            components: [],
          });
        }

        if (btn.customId === confirmId) {
          const db = loadDB();
          const preservedCode = db[target.discordId]?.userCode || targetRecord.userCode;
          delete db[target.discordId];
          saveDB(db);

          const freshUser = getUser(target.discordId);
          const updatedDb = loadDB();
          if (updatedDb[target.discordId] && preservedCode) {
            updatedDb[target.discordId].userCode = preservedCode;
            saveDB(updatedDb);
          }

          const doneEmbed = new EmbedBuilder()
            .setColor(0x2ecc71)
            .setTitle('✅ Account Reset Complete')
            .setDescription(
              `**${target.displayName}** (\`${target.discordId}\`) has been reset to a fresh account.\n` +
                `• **User ID Code:** \`${freshUser.userCode}\``
            );

          return btn.update({
            embeds: [doneEmbed],
            components: [],
          });
        }
      });

      collector.on('end', (_, reason) => {
        if (reason === 'time') {
          promptMsg.edit({ components: [] }).catch(() => {});
        }
      });

      return;
    }

    if (!sub) {
      const maint = getBotMaintenance();
      const rel = getReleaseStageInfo();
      const statusBadge = maint.disabled ? '🔴 DISABLED (Maintenance)' : '🟢 ENABLED (Online)';

      const helpEmbed = new EmbedBuilder()
        .setColor(0x2b2d31)
        .setTitle('🛠️ OWNER ADMIN COMMANDS')
        .setDescription(
          `**Bot Status:** ${statusBadge} | **Release Stage:** \`${rel.releaseStage.toUpperCase()}\` | **Max SPD:** \`${MAX_SPD_STAT}\`\n\n` +
            '• `.admin add npc [@user]` — Interactive NPC Builder UI (NPC / Variant / Trait / Tier / Mutation)\n' +
            '• `.admin givecash <user|7-digit-id> <amount>` — Give Cash (supports `K`..`ZHNG`, e.g., `2Dc`)\n' +
            '• `.admin givedragon` / `.admin givedragon <user|7-digit-id> <dragon-id> [shiny] [lunar]`\n' +
            '• `.admin givecoins <user|7-digit-id> <amount>` / `.admin giveshards <user|7-digit-id> <amount>`\n' +
            '• `.admin setpoints <user|7-digit-id> <amount>` / `.admin resetpoints <user|7-digit-id>`\n' +
            '• `.admin ban <user|7-digit-id> <duration|perm> [reason]` / `.admin unban <user|7-digit-id>`\n' +
            '• `.admin add testermode <user|7-digit-id>` / `.admin remove testermode <user|7-digit-id>`\n' +
            '• `.admin account reset <user|7-digit-id>`\n' +
            '• `.admin status` (`ram` / `rom`) / `.admin clearcache` (`cc`)\n' +
            `• \`.admin event setduration <duration>\` / \`addduration\` / \`enable\` / \`disable\` (\`${EVENT_DURATION_DAYS}d\`)\n` +
            '• `.admin disable [reason]` / `.admin enable` / `.admin wiped confirm`'
        );
      return message.reply({ embeds: [helpEmbed] });
    }

    // .admin status / ram / rom
    if (['status', 'ram', 'rom', 'stats'].includes(sub)) {
      const mem = process.memoryUsage();
      const rootDir = path.join(__dirname, '..');
      const playersFile = path.join(rootDir, 'data', 'players.json');
      const settingsFile = path.join(rootDir, 'data', 'bot_settings.json');

      const playersBytes = getFileSizeSafe(playersFile);
      const settingsBytes = getFileSizeSafe(settingsFile);
      const codeAndDataBytes = getDirectorySizeSafe(rootDir);

      let cachedMessages = 0;
      for (const ch of message.client.channels.cache.values()) {
        if (ch?.messages?.cache) cachedMessages += ch.messages.cache.size;
      }

      const statusEmbed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle('📊 BOT RAM & ROM / STORAGE STATUS')
        .addFields(
          {
            name: '🧠 RAM (Memory)',
            value:
              `• **Process RSS:** \`${formatBytes(mem.rss)}\`\n` +
              `• **Heap Used:** \`${formatBytes(mem.heapUsed)}\` / \`${formatBytes(mem.heapTotal)}\`\n` +
              `• **External:** \`${formatBytes(mem.external)}\``,
            inline: true,
          },
          {
            name: '💾 ROM / Disk (Code & Data)',
            value:
              `• **players.json:** \`${formatBytes(playersBytes)}\`\n` +
              `• **bot_settings.json:** \`${formatBytes(settingsBytes)}\`\n` +
              `• **Project (excl. node_modules):** \`${formatBytes(codeAndDataBytes)}\``,
            inline: true,
          },
          {
            name: '🗂️ Discord Cache & Uptime',
            value:
              `• **Users Cached:** \`${message.client.users.cache.size}\`\n` +
              `• **Channels Cached:** \`${message.client.channels.cache.size}\`\n` +
              `• **Messages Cached:** \`${cachedMessages}\`\n` +
              `• **Uptime:** \`${formatUptime(process.uptime())}\``,
            inline: false,
          }
        )
        .setFooter({ text: 'Tip: Check Wispbyte panel for container-wide RAM/Disk limits.' });

      return message.reply({ embeds: [statusEmbed] });
    }

    // .admin clearcache / cc
    if (sub === 'clearcache' || sub === 'cc') {
      const beforeRss = process.memoryUsage().rss;

      for (const channel of message.client.channels.cache.values()) {
        if (channel?.messages?.cache) {
          channel.messages.cache.clear();
        }
      }

      for (const guild of message.client.guilds.cache.values()) {
        guild.members.cache.sweep(
          (m) => m.id !== message.client.user.id && m.id !== guild.ownerId
        );
      }

      message.client.users.cache.sweep(
        (u) => u.id !== message.client.user.id && u.id !== message.author.id
      );

      if (global.gc) {
        global.gc();
      }

      const afterRss = process.memoryUsage().rss;
      return message.reply(
        `🧹 **Cache Cleared!** RAM (RSS): **${formatBytes(beforeRss)}** → **${formatBytes(afterRss)}**`
      );
    }

    // .admin event setduration / addduration / enable / disable
    if (sub === 'event' || sub === 'events') {
      const action = String(args[1] || '').toLowerCase();

      if (action === 'setduration' || action === 'duration') {
        const parsed = parseDurationMs(args[2]);
        if (!parsed || parsed.permanent) {
          return message.reply(
            '❌ Usage: `.admin event setduration <duration>` (e.g., `25d`, `12h`, `30m`).'
          );
        }
        const st = setEventDurationFromNow(parsed.ms, true);
        const expUnix = Math.floor(Number(st.endsAt) / 1000);
        return message.reply(
          `⏳ Set **${st.name}** duration to **${parsed.label}** from now. Ends <t:${expUnix}:R> (<t:${expUnix}:f>).`
        );
      }

      if (action === 'addduration' || action === 'extend') {
        const parsed = parseDurationMs(args[2]);
        if (!parsed || parsed.permanent) {
          return message.reply(
            '❌ Usage: `.admin event addduration <duration>` (e.g., `5d`, `6h`).'
          );
        }
        const st = addEventDuration(parsed.ms);
        const expUnix = Math.floor(Number(st.endsAt) / 1000);
        return message.reply(
          `➕ Added **${parsed.label}** to **${st.name}**. Event Ends: <t:${expUnix}:R> (<t:${expUnix}:f>).`
        );
      }

      if (action === 'enable' || action === 'start') {
        const st = setEventActive(true);
        const expUnix = Math.floor(Number(st.endsAt) / 1000);
        return message.reply(
          `🟢 **${st.name}** is now **ACTIVE**! Ends <t:${expUnix}:R> (<t:${expUnix}:f>).`
        );
      }

      if (action === 'disable' || action === 'stop' || action === 'end') {
        const st = setEventActive(false);
        return message.reply(`🔴 **${st.name}** has been **DISABLED/ENDED**.`);
      }

      return message.reply(
        '❌ Usage:\n' +
          '• `.admin event setduration <duration>` (e.g., `25d`)\n' +
          '• `.admin event addduration <duration>` (e.g., `2d`)\n' +
          '• `.admin event enable` / `.admin event disable`'
      );
    }

    // 1. .admin givedragon
    if (sub === 'givedragon') {
      const targetArg = args[1];
      const { dragonQuery, wantShiny, wantLunar } = parseGiveDragonArgs(args.slice(2));

      if (!targetArg || !dragonQuery) {
        let currentPage =
          /^\d+$/.test(String(targetArg || '')) && Number(targetArg) <= 20
            ? Number(targetArg)
            : 1;
        let currentFilter = 'ALL';
        let currentSort = 'rarity';

        let currentView = buildDragonCatalogView(currentPage, currentFilter, currentSort);
        currentPage = currentView.page;

        const pickerMsg = await message.reply({
          embeds: [currentView.embed],
          components: [currentView.row],
        });

        const collector = pickerMsg.createMessageComponentCollector({
          filter: (i) => i.user.id === message.author.id,
          time: 90000,
        });

        collector.on('collect', async (interaction) => {
          if (interaction.customId === 'adm_gd_prev' && currentPage > 1) {
            currentPage -= 1;
          } else if (interaction.customId === 'adm_gd_next' && currentPage < currentView.totalPages) {
            currentPage += 1;
          } else if (interaction.customId === 'adm_gd_filter') {
            const idx = ADMIN_RARITY_FILTERS.indexOf(currentFilter);
            currentFilter = ADMIN_RARITY_FILTERS[(idx + 1) % ADMIN_RARITY_FILTERS.length];
            currentPage = 1;
          } else if (interaction.customId === 'adm_gd_sort') {
            const idx = ADMIN_SORT_MODES.indexOf(currentSort);
            currentSort = ADMIN_SORT_MODES[(idx + 1) % ADMIN_SORT_MODES.length];
            currentPage = 1;
          }

          currentView = buildDragonCatalogView(currentPage, currentFilter, currentSort);
          currentPage = currentView.page;

          await interaction.update({
            embeds: [currentView.embed],
            components: [currentView.row],
          });
        });

        collector.on('end', () => {
          pickerMsg.edit({ components: [] }).catch(() => {});
        });
        return;
      }

      const target = await resolveTargetPlayer(message, targetArg);
      if (!target) {
        return message.reply(
          '❌ Player not found. Use a **username**, `@mention`, or **7-digit User ID** from `.profile`.'
        );
      }

      const species = findDragonSpecies(dragonQuery);
      if (!species) {
        const catalogView = buildDragonCatalogView(1, 'ALL', 'rarity');
        catalogView.embed.setTitle(
          `❌ Dragon "${dragonQuery}" not found — Available Dragon IDs:`
        );
        return message.reply({
          embeds: [catalogView.embed],
          components: [catalogView.row],
        });
      }

      const isBetaSpecies = String(species.id) === 'beta_dragon' || Boolean(species.hasBetaBadge);
      const isShiny = Boolean(wantShiny || isBetaSpecies);
      const isLunar = Boolean(wantLunar);
      const rolledStats = rollDragonStats(
        species.rarity,
        1,
        isBetaSpecies,
        0,
        isLunar,
        species.customStats
      );
      const tps = getDragonTpsPercentage({
        rarity: species.rarity,
        baseStats: rolledStats,
        customStats: species.customStats,
      });
      const rarityObj = RARITIES[species.rarity] || RARITIES.COMMON;

      const result = addDragonToUser(target.discordId, species, rolledStats, isShiny, {
        betaBadge: isBetaSpecies,
      });

      updateUser(target.discordId, (u) => {
        const found = Array.isArray(u.dragons)
          ? u.dragons.find((d) => Number(d.id) === Number(result.dragon.id))
          : null;
        if (found) {
          found.shiny = isShiny;
          found.lunar = isLunar;
          if (species.customStats) {
            found.customStats = species.customStats;
          }
          if (species.animeTag || species.animeEvent) {
            found.animeTag = true;
            found.animeEvent = true;
          }
          if (isBetaSpecies) {
            found.betaBadge = true;
          }
        }
        return u;
      });

      const grantedDragon = {
        ...result.dragon,
        shiny: isShiny,
        lunar: isLunar,
        customStats: species.customStats || null,
        animeTag: Boolean(species.animeTag || species.animeEvent),
        animeEvent: Boolean(species.animeTag || species.animeEvent),
        betaBadge: isBetaSpecies,
      };
      const displayGrantedName = formatDragonDisplayName(grantedDragon);

      return message.reply(
        `✅ Gave ${species.icon} **${displayGrantedName}** ${rarityObj.icon} (\`ID: ${species.id}\`) to **${target.displayName}** (\`User ID: ${target.user.userCode}\`)!\n` +
          `• **Instance:** #${result.dragon.id} • **TPS:** ${tps}%\n` +
          `• **HP:** ${rolledStats.hp} | **ATK:** ${rolledStats.atk} | **DEF:** ${rolledStats.def} | **SPD:** ${rolledStats.spd}`
      );
    }

    // 2. .admin givecoins <user|7-digit-id> <amount>
    if (sub === 'givecoins') {
      const target = await resolveTargetPlayer(message, args[1]);
      if (!target) {
        return message.reply('❌ Usage: `.admin givecoins <username|7-digit-id> <amount>`');
      }

      const amount = Math.floor(Number(args[2]));
      if (!Number.isFinite(amount) || amount === 0) {
        return message.reply(
          '❌ Please enter a valid non-zero coin amount (e.g., `5000` or `-1000`).'
        );
      }

      const updated = updateUser(target.discordId, (u) => {
        u.coins = Math.max(0, Number(u.coins || 0) + amount);
        return u;
      });

      const actionLabel =
        amount > 0 ? `Added **+${amount.toLocaleString()}**` : `Deducted **${amount.toLocaleString()}**`;
      return message.reply(
        `🪙 ${actionLabel} Dragon Coins for **${target.displayName}** (\`User ID: ${updated.userCode}\`). New Balance: **${updated.coins.toLocaleString()}**.`
      );
    }

    // 3. .admin giveshards <user|7-digit-id> <amount>
    if (sub === 'giveshards') {
      const target = await resolveTargetPlayer(message, args[1]);
      if (!target) {
        return message.reply('❌ Usage: `.admin giveshards <username|7-digit-id> <amount>`');
      }

      const amount = Math.floor(Number(args[2]));
      if (!Number.isFinite(amount) || amount === 0) {
        return message.reply(
          '❌ Please enter a valid non-zero shard amount (e.g., `250` or `-50`).'
        );
      }

      const updated = updateUser(target.discordId, (u) => {
        u.dust = Math.max(0, Number(u.dust || 0) + amount);
        return u;
      });

      const actionLabel =
        amount > 0 ? `Added **+${amount.toLocaleString()}**` : `Deducted **${amount.toLocaleString()}**`;
      return message.reply(
        `💎 ${actionLabel} Shards for **${target.displayName}** (\`User ID: ${updated.userCode}\`). New Balance: **${updated.dust.toLocaleString()}**.`
      );
    }

    // 4. .admin setpoints <user|7-digit-id> <amount>
    if (sub === 'setpoints') {
      const target = await resolveTargetPlayer(message, args[1]);
      if (!target) {
        return message.reply('❌ Usage: `.admin setpoints <username|7-digit-id> <amount>`');
      }

      const pointsVal = Math.floor(Number(args[2]));
      if (!Number.isFinite(pointsVal) || pointsVal < 0) {
        return message.reply(
          '❌ Please enter a valid non-negative points value (e.g., `0`, `1200`, `7000`).'
        );
      }

      const updated = updateUser(target.discordId, (u) => {
        u.points = pointsVal;
        return u;
      });
      const rank = getRankInfo(updated.points);

      return message.reply(
        `🏆 Set Rank Points to **${updated.points.toLocaleString()}** for **${target.displayName}** (\`User ID: ${updated.userCode}\`). Current Rank: ${rank.icon} **${rank.name}**.`
      );
    }

    // 5. .admin resetpoints <user|7-digit-id>
    if (sub === 'resetpoints') {
      const target = await resolveTargetPlayer(message, args[1]);
      if (!target) {
        return message.reply('❌ Usage: `.admin resetpoints <username|7-digit-id>`');
      }

      const updated = updateUser(target.discordId, (u) => {
        u.points = 0;
        return u;
      });
      const rank = getRankInfo(updated.points);

      return message.reply(
        `🔄 Reset points to **0** for **${target.displayName}** (\`User ID: ${updated.userCode}\`). Current Rank: ${rank.icon} **${rank.name}**.`
      );
    }

    // 6. .admin ban <user|7-digit-id> <duration|perm> [reason]
    if (sub === 'ban') {
      const target = await resolveTargetPlayer(message, args[1]);
      if (!target) {
        return message.reply(
          '❌ Usage: `.admin ban <username|7-digit-id> <duration|perm> [reason]`'
        );
      }

      const parsedDuration = parseDurationMs(args[2]);
      if (!parsedDuration) {
        return message.reply(
          '❌ Invalid duration. Use formats like `10m`, `2h`, `7d`, or `perm` / `permanent`.'
        );
      }

      const reason = args.slice(3).join(' ').trim() || 'Banned by owner';
      const now = Date.now();
      const expiresAt = parsedDuration.permanent ? null : now + parsedDuration.ms;

      updateUser(target.discordId, (u) => {
        u.ban = {
          active: true,
          permanent: parsedDuration.permanent,
          expiresAt,
          reason,
          bannedAt: now,
        };
        return u;
      });

      const expiryText = parsedDuration.permanent
        ? '**Permanent (Bot Only)**'
        : `**${parsedDuration.label}** (until <t:${Math.floor(expiresAt / 1000)}:f>)`;

      return message.reply(
        `🔨 Banned **${target.displayName}** (\`User ID: ${target.user.userCode}\`) from using the **bot**.\n• **Duration:** ${expiryText}\n• **Reason:** ${reason}`
      );
    }

    // 7. .admin unban <user|7-digit-id>
    if (sub === 'unban') {
      const target = await resolveTargetPlayer(message, args[1]);
      if (!target) {
        return message.reply('❌ Usage: `.admin unban <username|7-digit-id>`');
      }

      updateUser(target.discordId, (u) => {
        u.ban = null;
        return u;
      });

      return message.reply(
        `🔓 Removed the bot ban for **${target.displayName}** (\`User ID: ${target.user.userCode}\`).`
      );
    }

    // 8. .admin disable [reason]
    if (sub === 'disable') {
      const reason =
        args.slice(1).join(' ').trim() ||
        'Bot is currently under maintenance. Please try again later.';
      const state = setBotMaintenance(true, reason);

      return message.reply(
        `🔴 **BOT DISABLED (MAINTENANCE MODE)**\n• **Reason:** ${state.reason}\n• All regular users are temporarily blocked from using commands until \`.admin enable\` is run.`
      );
    }

    // 9. .admin enable
    if (sub === 'enable') {
      setBotMaintenance(false);
      return message.reply(
        '🟢 **BOT ENABLED:** Maintenance mode is now **OFF**. All players can use the bot again!'
      );
    }

    // 10. .admin wiped confirm
    if (sub === 'wiped') {
      const confirmToken = String(args[1] || '').toLowerCase();
      if (confirmToken !== 'confirm') {
        return message.reply(
          '⚠️ **WARNING:** This will permanently delete **ALL** user records and data from `players.json`.\nType `.admin wiped confirm` to proceed.'
        );
      }

      wipeAllUsersDB();
      return message.reply(
        '🧹 **WIPE COMPLETE:** All user data in `players.json` has been deleted.'
      );
    }

    return message.reply(
      '❌ Unknown admin subcommand. Type `.admin` to view the command list.'
    );
  },
};
