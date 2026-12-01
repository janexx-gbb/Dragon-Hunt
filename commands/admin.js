const { EmbedBuilder } = require('discord.js');
const {
  getUser,
  updateUser,
  findUserByUserCode,
  addDragonToUser,
  getRankInfo,
  wipeAllUsersDB,
} = require('../utils/database');

const OWNER_ID = '577718126611791872';

function isAuthorizedAdmin(message) {
  return String(message.author.id) === OWNER_ID;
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

function resolveTargetPlayer(message, rawToken) {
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

  return null;
}

function getAllDragonSpecies() {
  const dragonsModule = require('../data/dragons');
  const pool = [];
  const seen = new Set();

  for (const [key, value] of Object.entries(dragonsModule)) {
    if (key === 'RARITIES' || typeof value === 'function') continue;

    if (Array.isArray(value)) {
      for (const item of value) {
        if (item && typeof item === 'object' && item.name) {
          const id = String(item.id ?? item.speciesId ?? item.name).trim();
          const uniqueKey = `${id.toLowerCase()}_${String(item.name).toLowerCase()}`;
          if (!seen.has(uniqueKey)) {
            seen.add(uniqueKey);
            pool.push({
              id,
              name: String(item.name),
              icon: item.icon || '<a:MaidenDragon:1576849741134823545>',
              rarity: String(item.rarity || 'COMMON').toUpperCase(),
              baseStats: item.baseStats || { hp: 100, atk: 50, def: 20, spd: 10 },
            });
          }
        }
      }
    } else if (value && typeof value === 'object' && value.name) {
      const id = String(value.id ?? value.speciesId ?? key).trim();
      const uniqueKey = `${id.toLowerCase()}_${String(value.name).toLowerCase()}`;
      if (!seen.has(uniqueKey)) {
        seen.add(uniqueKey);
        pool.push({
          id,
          name: String(value.name),
          icon: value.icon || '<a:MaidenDragon:1576849741134823545>',
          rarity: String(value.rarity || 'COMMON').toUpperCase(),
          baseStats: value.baseStats || { hp: 100, atk: 50, def: 20, spd: 10 },
        });
      }
    }
  }

  return pool;
}

function buildDragonCatalogEmbed(speciesList, page = 1) {
  const perPage = 15;
  const totalPages = Math.max(1, Math.ceil(speciesList.length / perPage));
  const safePage = Math.max(1, Math.min(totalPages, page));
  const start = (safePage - 1) * perPage;
  const slice = speciesList.slice(start, start + perPage);

  const lines =
    slice.length > 0
      ? slice.map((d) => `\`ID: ${d.id}\` ${d.icon} **${d.name}** *(${d.rarity})*`)
      : ['Walang nahanap na dragon species sa `data/dragons.js`.'];

  return new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle('🐉 DRAGON ID LIST')
    .setDescription(lines.join('\n'))
    .setFooter({
      text: `Page ${safePage}/${totalPages} • Gamitin: .admin givedragon <7-digit-id> <dragon-id>`,
    });
}

function findDragonSpecies(query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return null;
  const list = getAllDragonSpecies();

  return (
    list.find((d) => String(d.id).toLowerCase() === q) ||
    list.find((d) => String(d.name).toLowerCase() === q) ||
    list.find((d) => String(d.name).toLowerCase().includes(q)) ||
    null
  );
}

module.exports = {
  name: 'admin',
  aliases: ['adm', 'mod'],
  description: 'Bot owner commands for managing players, dragons, points, bans, and database',
  async execute(message, args) {
    if (!isAuthorizedAdmin(message)) {
      return message.reply('❌ Bot owner lang ang pwedeng gumamit ng command na ito.');
    }

    const sub = String(args?.[0] || '').toLowerCase();

    if (!sub) {
      const helpEmbed = new EmbedBuilder()
        .setColor(0x2b2d31)
        .setTitle('🛠️ OWNER ADMIN COMMANDS')
        .setDescription(
          '• `.admin givedragon` — Tingnan ang listahan ng Dragons at kanilang IDs\n' +
            '• `.admin givedragon <7-digit-id> <dragon-id>` — Magbigay ng dragon sa player\n' +
            '• `.admin resetpoints <7-digit-id>` — I-reset sa `0` ang points ng user\n' +
            '• `.admin ban <7-digit-id> <duration|perm> [reason]` — Bot-only ban (e.g. `1h`, `7d`, `perm`)\n' +
            '• `.admin unban <7-digit-id>` — Tanggalin ang bot ban ng user\n' +
            '• `.admin wiped confirm` — Burahin ang lahat ng user data sa `players.json`'
        );
      return message.reply({ embeds: [helpEmbed] });
    }

    if (sub === 'givedragon') {
      const targetArg = args[1];
      const dragonArg = args.slice(2).join(' ').trim();
      const speciesList = getAllDragonSpecies();

      if (!targetArg || !dragonArg) {
        const pageNum =
          /^\d+$/.test(String(targetArg || '')) && Number(targetArg) <= 20
            ? Number(targetArg)
            : 1;
        return message.reply({ embeds: [buildDragonCatalogEmbed(speciesList, pageNum)] });
      }

      const target = resolveTargetPlayer(message, targetArg);
      if (!target) {
        return message.reply(
          '❌ Hindi nahanap ang player. Gumamit ng **7-digit User ID** mula sa `.profile` (o `@mention`).'
        );
      }

      const species = findDragonSpecies(dragonArg);
      if (!species) {
        const catalogEmbed = buildDragonCatalogEmbed(speciesList, 1).setTitle(
          `❌ Dragon "${dragonArg}" not found — Narito ang Dragon IDs:`
        );
        return message.reply({ embeds: [catalogEmbed] });
      }

      const result = addDragonToUser(target.discordId, species, species.baseStats, false);
      return message.reply(
        `✅ Naibigay na ang ${species.icon} **${species.name}** (\`ID: ${species.id}\`) kay **${target.displayName}** (\`User ID: ${target.user.userCode}\`)! Instance #${result.dragon.id}.`
      );
    }

    if (sub === 'resetpoints') {
      const target = resolveTargetPlayer(message, args[1]);
      if (!target) {
        return message.reply('❌ Gamitin: `.admin resetpoints <7-digit-id>`');
      }

      updateUser(target.discordId, (u) => {
        u.points = 0;
        return u;
      });

      const updatedUser = getUser(target.discordId);
      const rank = getRankInfo(updatedUser.points);

      return message.reply(
        `🔄 Na-reset na sa **0** ang points ni **${target.displayName}** (\`User ID: ${updatedUser.userCode}\`). Current Rank: ${rank.icon} **${rank.name}**.`
      );
    }

    if (sub === 'ban') {
      const target = resolveTargetPlayer(message, args[1]);
      if (!target) {
        return message.reply('❌ Gamitin: `.admin ban <7-digit-id> <duration|perm> [reason]`');
      }

      const parsedDuration = parseDurationMs(args[2]);
      if (!parsedDuration) {
        return message.reply(
          '❌ Invalid duration. Gumamit ng gaya ng `10m`, `2h`, `7d`, o `perm` / `permanent`.'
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
        `🔨 Na-ban sa **bot** si **${target.displayName}** (\`User ID: ${target.user.userCode}\`).\n• **Duration:** ${expiryText}\n• **Reason:** ${reason}`
      );
    }

    if (sub === 'unban') {
      const target = resolveTargetPlayer(message, args[1]);
      if (!target) {
        return message.reply('❌ Gamitin: `.admin unban <7-digit-id>`');
      }

      updateUser(target.discordId, (u) => {
        u.ban = null;
        return u;
      });

      return message.reply(
        `🔓 Natanggal na ang bot ban ni **${target.displayName}** (\`User ID: ${target.user.userCode}\`).`
      );
    }

    if (sub === 'wiped') {
      const confirmToken = String(args[1] || '').toLowerCase();
      if (confirmToken !== 'confirm') {
        return message.reply(
          '⚠️ **BABALA:** Buburahin nito ang **LAHAT** ng user records at data sa `players.json`.\nI-type ang `.admin wiped confirm` para ituloy.'
        );
      }

      wipeAllUsersDB();
      return message.reply(
        '🧹 **WIPED COMPLETE:** Nabura na ang lahat ng user data sa `players.json`.'
      );
    }

    return message.reply('❌ Hindi kilalang admin subcommand. I-type ang `.admin` para makita ang listahan.');
  },
};