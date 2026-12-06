const fs = require('fs');
const path = require('path');
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} = require('discord.js');
const {
  getUser,
  updateUser,
  findUserByUserCode,
  addDragonToUser,
  getRankInfo,
  wipeAllUsersDB,
  getBotMaintenance,
  setBotMaintenance,
  enableTesterMode,
  disableTesterMode,
  formatDragonPower,
} = require('../utils/database');
const {
  RARITIES,
  DRAGONS,
  rollDragonStats,
  getDragonTpsPercentage,
  formatDragonDisplayName,
} = require('../data/dragons');
const {
  EVENT_DURATION_DAYS,
  setEventDurationFromNow,
  addEventDuration,
  setEventActive,
} = require('../utils/klauss_event');

const OWNER_ID = '577718126611791872';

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

  // 1. 7-digit User ID (userCode)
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

  // 2. Discord Snowflake ID (17-20 digits)
  if (/^\d{17,20}$/.test(cleaned)) {
    return {
      discordId: cleaned,
      displayName: `User (${cleaned})`,
      user: getUser(cleaned),
    };
  }

  // 3. Server Member Username or Display Name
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

module.exports = {
  name: 'admin',
  aliases: ['adm', 'mod'],
  description:
    'Bot owner commands for managing players, dragons, economy, points, bans, tester mode, events, cache, and maintenance',
  async execute(message, args) {
    if (!isAuthorizedAdmin(message)) {
      return message.reply('❌ Only the bot owner can use this command.');
    }

    const sub = String(args?.[0] || '').toLowerCase();

    if (!sub) {
      const maint = getBotMaintenance();
      const statusBadge = maint.disabled ? '🔴 DISABLED (Maintenance)' : '🟢 ENABLED (Online)';

      const helpEmbed = new EmbedBuilder()
        .setColor(0x2b2d31)
        .setTitle('🛠️ OWNER ADMIN COMMANDS')
        .setDescription(
          `**Bot Status:** ${statusBadge}\n\n` +
            '• `.admin status` (`ram` / `rom`) — View RAM, ROM/disk storage, cache & uptime\n' +
            '• `.admin clearcache` (`cc`) — Clear Discord RAM cache\n' +
            '• `.admin givedragon` — View the list of Dragons and their IDs\n' +
            '• `.admin givedragon <user|7-digit-id> <dragon-id> [shiny] [lunar]` — Give a dragon to a player\n' +
            '• `.admin givecoins <user|7-digit-id> <amount>` — Add or deduct Dragon Coins\n' +
            '• `.admin giveshards <user|7-digit-id> <amount>` — Add or deduct Shards\n' +
            '• `.admin setpoints <user|7-digit-id> <amount>` — Set a player\'s exact Rank Points\n' +
            '• `.admin resetpoints <user|7-digit-id>` — Reset a player\'s Rank Points to `0`\n' +
            '• `.admin ban <user|7-digit-id> <duration|perm> [reason]` — Bot-only ban (e.g., `1h`, `7d`, `perm`)\n' +
            '• `.admin unban <user|7-digit-id>` — Remove a player\'s bot ban\n' +
            '• `.admin add testermode <user|7-digit-id>` — Enable Tester Mode + grant Beta Dragon once\n' +
            '• `.admin remove testermode <user|7-digit-id>` — Disable Tester Mode and restore original user data\n' +
            `• \`.admin event setduration <duration>\` — Set event duration from now (default cycle: \`${EVENT_DURATION_DAYS}d\`)\n` +
            '• `.admin event addduration <duration>` — Add extra duration to active event\n' +
            '• `.admin event enable` / `.admin event disable` — Toggle event active state\n' +
            '• `.admin disable [reason]` — Disable the bot for maintenance (Owner bypasses)\n' +
            '• `.admin enable` — Enable the bot back for all players\n' +
            '• `.admin wiped confirm` — Wipe all user records from `players.json`'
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

    // .admin add testermode <user|7-digit-id> / .admin remove testermode <user|7-digit-id>
    if (sub === 'add' || sub === 'remove') {
      const feature = String(args[1] || '').toLowerCase();
      if (feature !== 'testermode' && feature !== 'tester') {
        return message.reply(
          '❌ Usage: `.admin add testermode <user|7-digit-id>` or `.admin remove testermode <user|7-digit-id>`'
        );
      }

      const target = await resolveTargetPlayer(message, args[2]);
      if (!target) {
        return message.reply(
          `❌ Usage: \`.admin ${sub} testermode <username|7-digit-id>\``
        );
      }

      if (sub === 'add') {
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
      const rolledStats = rollDragonStats(species.rarity, 1, isBetaSpecies, 0, isLunar);
      const tps = getDragonTpsPercentage({
        rarity: species.rarity,
        baseStats: rolledStats,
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