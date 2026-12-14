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

  if (days > 0) {
    return `${days}d`;
  }
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  return `${minutes}m`;
}

function formatPlayedDuration(ms) {
  const totalSeconds = Math.max(0, Math.floor(Number(ms || 0) / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m ${seconds}s`;
  }
  if (minutes > 0) {
    return `${minutes}m ${seconds}s`;
  }
  return `${seconds}s`;
}

async function resolveDisplayUsername(client, guild, userId) {
  const cachedMember = guild?.members?.cache?.get(userId);
  if (cachedMember) {
    return cachedMember.user.username;
  }

  const cachedUser = client?.users?.cache?.get(userId);
  if (cachedUser) {
    return cachedUser.username;
  }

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

function resolveModeFromArg(rawArg) {
  const arg = String(rawArg || '').toLowerCase();
  if (['dp', 'power', 'dragonpower'].includes(arg)) return 'dp';
  if (['cash', 'money'].includes(arg)) return 'cash';
  if (['mps', 'income', 'persec', 'moneypersecond'].includes(arg)) return 'mps';
  if (['earned', 'total', 'totalmoney', 'totalearned'].includes(arg)) return 'earned';
  if (['time', 'playtime', 'played', 'playedtime'].includes(arg)) return 'time';
  return 'points';
}

module.exports = {
  name: 'leaderboard',
  aliases: ['lb', 'top', 'ranks'],
  description:
    'View Top 10 Rank Points, Dragon Power, Cash, Money/sec (MPS), Total Money Earned, or Played Time',
  async execute(message, args, client) {
    const botClient = client || message.client;
    const seasonData = getSeasonData();
    const endsText = formatRemainingTime(seasonData.endsAt - Date.now());

    const allUsers = getAllUsersMap() || {};
    const baseEntries = Object.entries(allUsers).map(([userId, raw]) => {
      const cash = Math.max(0, Number(raw?.cash || 0));
      const totalMoneyEarned = Math.max(cash, Number(raw?.totalMoneyEarned || 0));
      const mps = Math.max(0, Number(getUserTotalMps(raw || {}) || 0));
      const playedTimeMs = Math.max(0, Number(raw?.playedTimeMs || 0));

      return {
        userId: String(userId),
        points: Math.max(0, Number(raw?.points || 0)),
        dpRaw: resolveDpRaw(raw),
        cash,
        mps,
        totalMoneyEarned,
        playedTimeMs,
      };
    });

    if (baseEntries.length === 0) {
      const emptyEmbed = new EmbedBuilder()
        .setColor(0xf1c40f)
        .setTitle(`Season ${seasonData.season} Dragon Hunt Leaderboard`)
        .setDescription(
          `Ends: ${endsText}\n\n` +
            `No players ranked yet! Battle in \`.battle\` or spawn NPCs in \`.spawnpc\` to climb the ranks.`
        );
      return message.reply({ embeds: [emptyEmbed] });
    }

    let mode = resolveModeFromArg(args?.[0]);

    const buildLeaderboardEmbed = async (currentMode) => {
      const sorted = [...baseEntries].sort((a, b) => {
        if (currentMode === 'dp') {
          if (b.dpRaw !== a.dpRaw) return b.dpRaw - a.dpRaw;
          return b.points - a.points;
        }
        if (currentMode === 'cash') {
          if (b.cash !== a.cash) return b.cash - a.cash;
          return b.totalMoneyEarned - a.totalMoneyEarned;
        }
        if (currentMode === 'mps') {
          if (b.mps !== a.mps) return b.mps - a.mps;
          return b.cash - a.cash;
        }
        if (currentMode === 'earned') {
          if (b.totalMoneyEarned !== a.totalMoneyEarned) {
            return b.totalMoneyEarned - a.totalMoneyEarned;
          }
          return b.cash - a.cash;
        }
        if (currentMode === 'time') {
          if (b.playedTimeMs !== a.playedTimeMs) return b.playedTimeMs - a.playedTimeMs;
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

          if (currentMode === 'dp') {
            return `${rankNumber}. ${rankInfo.icon} **${username}** | **${formatDragonPower(entry.dpRaw)} DP**`;
          }
          if (currentMode === 'cash') {
            return `${rankNumber}. 💰 **${username}** | **${formatMoneySuffix(entry.cash)}**`;
          }
          if (currentMode === 'mps') {
            return `${rankNumber}. ⚡ **${username}** | **${formatMoneySuffix(entry.mps)}/s**`;
          }
          if (currentMode === 'earned') {
            return `${rankNumber}. 🏦 **${username}** | **${formatMoneySuffix(entry.totalMoneyEarned)}**`;
          }
          if (currentMode === 'time') {
            return `${rankNumber}. ⏱️ **${username}** | **${formatPlayedDuration(entry.playedTimeMs)}**`;
          }
          return `${rankNumber}. ${rankInfo.icon} **${username}** | **${entry.points.toLocaleString()} PTS**`;
        })
      );

      const metaByMode = {
        points: {
          color: 0xf1c40f,
          title: `Season ${seasonData.season} Dragon Hunt Leaderboard`,
          footer: 'Top 10 Rank Points • Use .lb points | dp | cash | mps | earned | time',
        },
        dp: {
          color: 0x9b59b6,
          title: `Season ${seasonData.season} Top 10 Highest Dragon Power`,
          footer: 'Top 10 Highest Dragon Power • Use .lb points | dp | cash | mps | earned | time',
        },
        cash: {
          color: 0x2ecc71,
          title: '💰 Top 10 Richest Players (Cash)',
          footer: 'Top 10 Current Cash • Use .lb points | dp | cash | mps | earned | time',
        },
        mps: {
          color: 0xe67e22,
          title: '⚡ Top 10 Highest Money per Second (MPS)',
          footer: 'Top 10 Money/sec • Use .lb points | dp | cash | mps | earned | time',
        },
        earned: {
          color: 0x1abc9c,
          title: '🏦 Top 10 Total Money Earned',
          footer: 'Top 10 All-Time Cash Earned • Use .lb points | dp | cash | mps | earned | time',
        },
        time: {
          color: 0x3498db,
          title: '⏱️ Top 10 Most Played Time',
          footer: 'Top 10 Active Playtime • Use .lb points | dp | cash | mps | earned | time',
        },
      };

      const meta = metaByMode[currentMode] || metaByMode.points;
      const headerLine =
        currentMode === 'points' || currentMode === 'dp' ? `Ends: ${endsText}\n\n` : '';

      return new EmbedBuilder()
        .setColor(meta.color)
        .setTitle(meta.title)
        .setDescription(
          headerLine + (lines.length > 0 ? lines.join('\n') : 'No ranked players yet.')
        )
        .setFooter({ text: meta.footer });
    };

    const buildToggleRows = (currentMode) => {
      const row1 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('lb_mode_points')
          .setLabel('Top 10 Points')
          .setStyle(currentMode === 'points' ? ButtonStyle.Primary : ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('lb_mode_dp')
          .setLabel('Top 10 Dragon Power')
          .setStyle(currentMode === 'dp' ? ButtonStyle.Primary : ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('lb_mode_cash')
          .setLabel('Cash')
          .setEmoji('💰')
          .setStyle(currentMode === 'cash' ? ButtonStyle.Success : ButtonStyle.Secondary)
      );

      const row2 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('lb_mode_mps')
          .setLabel('Money/sec (MPS)')
          .setEmoji('⚡')
          .setStyle(currentMode === 'mps' ? ButtonStyle.Success : ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('lb_mode_earned')
          .setLabel('Total Earned')
          .setEmoji('🏦')
          .setStyle(currentMode === 'earned' ? ButtonStyle.Success : ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('lb_mode_time')
          .setLabel('Played Time')
          .setEmoji('⏱️')
          .setStyle(currentMode === 'time' ? ButtonStyle.Success : ButtonStyle.Secondary)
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
      if (!['points', 'dp', 'cash', 'mps', 'earned', 'time'].includes(nextMode)) return;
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