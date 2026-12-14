const fs = require('fs');
const path = require('path');
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require('discord.js');
const {
  getAllUsersMap,
  getRankInfo,
  computeTotalDragonPowerRaw,
  formatDragonPower,
  getUserTotalMps,
} = require('../utils/database');
const { SECRET_TAG_ICON } = require('../data/npcs');
const { formatMoneySuffix } = require('../utils/moneyFormat');

const seasonPath = path.join(__dirname, '../data/season.json');
const SEASON_DURATION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const TOP_LIMIT = 10;

function getSeasonData() {
  const dir = path.dirname(seasonPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  let data = null;
  if (fs.existsSync(seasonPath)) {
    try {
      data = JSON.parse(fs.readFileSync(seasonPath, 'utf8'));
    } catch {
      data = null;
    }
  }

  if (!data || typeof data !== 'object' || !Number.isFinite(Number(data.endsAt))) {
    data = {
      season: 1,
      startedAt: Date.now(),
      endsAt: Date.now() + SEASON_DURATION_MS,
    };
    fs.writeFileSync(seasonPath, JSON.stringify(data, null, 2));
  }

  return data;
}

function formatRemainingTime(ms) {
  const remaining = Math.max(0, Number(ms || 0));
  if (remaining <= 0) return 'Ended';

  const totalMinutes = Math.floor(remaining / (1000 * 60));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) return `${days}d`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

function formatPlayedDuration(ms) {
  const totalSeconds = Math.max(0, Math.floor(Number(ms || 0) / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

async function resolveDisplayUsername(client, guild, userId) {
  const cachedMember = guild?.members?.cache?.get(userId);
  if (cachedMember) return cachedMember.user.username;

  const cachedUser = client?.users?.cache?.get(userId);
  if (cachedUser) return cachedUser.username;

  try {
    const fetchedUser = await client?.users?.fetch?.(userId);
    if (fetchedUser) return fetchedUser.username;
  } catch {
    // Fallback if user cannot be fetched
  }

  return `Player_${String(userId).slice(-4)}`;
}

function resolveDpRaw(raw) {
  if (typeof raw?.totalDragonPower === 'number' && Number.isFinite(raw.totalDragonPower)) {
    return Math.max(0, raw.totalDragonPower);
  }
  return Math.max(0, Number(computeTotalDragonPowerRaw(raw || {}) || 0));
}

function countSecretsOwned(raw) {
  const npcs = Array.isArray(raw?.npcs) ? raw.npcs : [];
  return npcs.filter((n) => Boolean(n?.isSecret)).length;
}

function resolveModeFromArg(rawArg) {
  const arg = String(rawArg || '').toLowerCase();
  if (['dp', 'power', 'dragonpower'].includes(arg)) return 'dp';
  if (['mps', 'income', 'persec', 'moneypersecond'].includes(arg)) return 'mps';
  if (['money', 'totalmoney', 'earned', 'total', 'totalearned'].includes(arg)) return 'money';
  if (['time', 'playtime', 'played', 'playedtime'].includes(arg)) return 'time';
  if (['secret', 'secrets', 'secretowned', 'totalsecret'].includes(arg)) return 'secret';
  return 'mps';
}

module.exports = {
  name: 'leaderboard',
  aliases: ['lb', 'top', 'ranks'],
  description:
    'View Top 10 Money Per Second, Total Money, Total Played Time, Total Secret Owned, Points, or Dragon Power',
  async execute(message, args, client) {
    const botClient = client || message.client;
    const seasonData = getSeasonData();
    const endsText = formatRemainingTime(seasonData.endsAt - Date.now());

    const allUsers = getAllUsersMap() || {};
    const baseEntries = Object.entries(allUsers).map(([userId, raw]) => {
      const cash = Math.max(0, Number(raw?.cash || 0));
      const totalMoney = Math.max(cash, Number(raw?.totalMoneyEarned || 0));
      const mps = Math.max(0, Number(getUserTotalMps(raw || {}) || 0));
      const playedTimeMs = Math.max(0, Number(raw?.playedTimeMs || 0));
      const secretCount = countSecretsOwned(raw);

      return {
        userId: String(userId),
        points: Math.max(0, Number(raw?.points || 0)),
        dpRaw: resolveDpRaw(raw),
        mps,
        totalMoney,
        playedTimeMs,
        secretCount,
      };
    });

    if (baseEntries.length === 0) {
      const emptyEmbed = new EmbedBuilder()
        .setColor(0xf1c40f)
        .setTitle('🏆 Top 10 Leaderboards')
        .setDescription(
          'No ranked players yet! Use `.spawnpc`, `.irr`, `.trr`, or `.battle` to appear on the Top 10 leaderboards.'
        );
      return message.reply({ embeds: [emptyEmbed] });
    }

    let mode = args?.[0] ? resolveModeFromArg(args[0]) : 'mps';

    const buildLeaderboardEmbed = async (currentMode) => {
      const sorted = [...baseEntries].sort((a, b) => {
        if (currentMode === 'mps') {
          if (b.mps !== a.mps) return b.mps - a.mps;
          return b.totalMoney - a.totalMoney;
        }
        if (currentMode === 'money') {
          if (b.totalMoney !== a.totalMoney) return b.totalMoney - a.totalMoney;
          return b.mps - a.mps;
        }
        if (currentMode === 'time') {
          if (b.playedTimeMs !== a.playedTimeMs) return b.playedTimeMs - a.playedTimeMs;
          return b.mps - a.mps;
        }
        if (currentMode === 'secret') {
          if (b.secretCount !== a.secretCount) return b.secretCount - a.secretCount;
          return b.mps - a.mps;
        }
        if (currentMode === 'dp') {
          if (b.dpRaw !== a.dpRaw) return b.dpRaw - a.dpRaw;
          return b.points - a.points;
        }
        if (b.points !== a.points) return b.points - a.points;
        return b.dpRaw - a.dpRaw;
      });

      const top10 = sorted.slice(0, TOP_LIMIT);
      const lines = await Promise.all(
        top10.map(async (entry, idx) => {
          const rankNumber = idx + 1;
          const rankInfo = getRankInfo(entry.points);
          const username = await resolveDisplayUsername(botClient, message.guild, entry.userId);

          if (currentMode === 'mps') {
            return `${rankNumber}. 💰 **${username}** | 💰 **${formatMoneySuffix(entry.mps)}/s**`;
          }
          if (currentMode === 'money') {
            return `${rankNumber}. 💵 **${username}** | 💰 **${formatMoneySuffix(entry.totalMoney)}**`;
          }
          if (currentMode === 'time') {
            return `${rankNumber}. ⏱️ **${username}** | **${formatPlayedDuration(entry.playedTimeMs)}**`;
          }
          if (currentMode === 'secret') {
            return `${rankNumber}. ${SECRET_TAG_ICON} **${username}** | **${entry.secretCount.toLocaleString()} Secret Owned**`;
          }
          if (currentMode === 'dp') {
            return `${rankNumber}. ${rankInfo.icon} **${username}** | **${formatDragonPower(entry.dpRaw)} DP**`;
          }
          return `${rankNumber}. ${rankInfo.icon} **${username}** | **${entry.points.toLocaleString()} PTS**`;
        })
      );

      const metaByMode = {
        mps: {
          color: 0xf1c40f,
          title: '🏆 Top 10 Money Per Second',
          footer: 'Top 10 Money/sec • Switch categories using buttons below',
        },
        money: {
          color: 0x2ecc71,
          title: '🏆 Top 10 Total Money',
          footer: 'Top 10 Total Money • Switch categories using buttons below',
        },
        time: {
          color: 0x3498db,
          title: '🏆 Top 10 Total Played Time',
          footer: 'Top 10 Total Played Time • Switch categories using buttons below',
        },
        secret: {
          color: 0xff007f,
          title: `🏆 Top 10 Total Secret Owned`,
          footer: 'Top 10 Total Secret NPCs Owned • Switch categories using buttons below',
        },
        dp: {
          color: 0x9b59b6,
          title: `Season ${seasonData.season} Top 10 Highest Dragon Power`,
          footer: `Season Ends: ${endsText} • Top 10 Dragon Power`,
        },
        points: {
          color: 0xe67e22,
          title: `Season ${seasonData.season} Top 10 Rank Points`,
          footer: `Season Ends: ${endsText} • Top 10 Rank Points`,
        },
      };

      const meta = metaByMode[currentMode] || metaByMode.mps;
      const seasonPrefix =
        currentMode === 'points' || currentMode === 'dp' ? `Ends: ${endsText}\n\n` : '';

      return new EmbedBuilder()
        .setColor(meta.color)
        .setTitle(meta.title)
        .setDescription(
          seasonPrefix + (lines.length > 0 ? lines.join('\n') : 'No ranked players yet.')
        )
        .setFooter({ text: meta.footer });
    };

    const buildToggleRows = (currentMode) => {
      const row1 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('lb_mode_mps')
          .setLabel('Top 10 Money/sec')
          .setEmoji('💰')
          .setStyle(currentMode === 'mps' ? ButtonStyle.Success : ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('lb_mode_money')
          .setLabel('Top 10 Total Money')
          .setEmoji('💵')
          .setStyle(currentMode === 'money' ? ButtonStyle.Success : ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('lb_mode_time')
          .setLabel('Top 10 Played Time')
          .setEmoji('⏱️')
          .setStyle(currentMode === 'time' ? ButtonStyle.Success : ButtonStyle.Secondary)
      );

      const row2 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('lb_mode_secret')
          .setLabel('Top 10 Secret Owned')
          .setEmoji('1581684723925655582')
          .setStyle(currentMode === 'secret' ? ButtonStyle.Danger : ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('lb_mode_dp')
          .setLabel('Top 10 DP')
          .setStyle(currentMode === 'dp' ? ButtonStyle.Primary : ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('lb_mode_points')
          .setLabel('Top 10 Points')
          .setStyle(currentMode === 'points' ? ButtonStyle.Primary : ButtonStyle.Secondary)
      );

      return [row1, row2];
    };

    const initialEmbed = await buildLeaderboardEmbed(mode);
    const msg = await message.reply({
      embeds: [initialEmbed],
      components: buildToggleRows(mode),
    });

    const collector = msg.createMessageComponentCollector({
      filter: (i) => i.user.id === message.author.id,
      time: 90000,
    });

    collector.on('collect', async (interaction) => {
      const id = String(interaction.customId || '');
      if (!id.startsWith('lb_mode_')) return;

      const nextMode = id.replace('lb_mode_', '');
      if (!['mps', 'money', 'time', 'secret', 'dp', 'points'].includes(nextMode)) return;
      mode = nextMode;

      const nextEmbed = await buildLeaderboardEmbed(mode);
      await interaction.update({
        embeds: [nextEmbed],
        components: buildToggleRows(mode),
      });
    });

    collector.on('end', () => {
      msg.edit({ components: [] }).catch(() => {});
    });
  },
};