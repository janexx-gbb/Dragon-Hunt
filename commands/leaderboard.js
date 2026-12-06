const fs = require('fs');
const path = require('path');
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require('discord.js');
const {
  getAllUsersMap,
  getRankInfo,
  computeTotalDragonPowerRaw,
  formatDragonPower,
} = require('../utils/database');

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

module.exports = {
  name: 'leaderboard',
  aliases: ['lb', 'top', 'ranks'],
  description: 'View Top 10 Rank Points or Top 10 Highest Dragon Power',
  async execute(message, args, client) {
    const botClient = client || message.client;
    const seasonData = getSeasonData();
    const endsText = formatRemainingTime(seasonData.endsAt - Date.now());

    const allUsers = getAllUsersMap() || {};
    const baseEntries = Object.entries(allUsers).map(([userId, raw]) => ({
      userId: String(userId),
      points: Math.max(0, Number(raw?.points || 0)),
      dpRaw: resolveDpRaw(raw),
    }));

    if (baseEntries.length === 0) {
      const emptyEmbed = new EmbedBuilder()
        .setColor(0xf1c40f)
        .setTitle(`Season ${seasonData.season} Dragon Hunt Leaderboard`)
        .setDescription(
          `Ends: ${endsText}\n\n` +
            `No players ranked yet! Battle in \`.battle\` or \`.journey\` to earn points.`
        );
      return message.reply({ embeds: [emptyEmbed] });
    }

    const arg0 = String(args?.[0] || '').toLowerCase();
    let mode = ['dp', 'power', 'dragonpower'].includes(arg0) ? 'dp' : 'points';

    const buildLeaderboardEmbed = async (currentMode) => {
      const isDp = currentMode === 'dp';
      const sorted = [...baseEntries].sort((a, b) => {
        if (isDp) {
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

          if (isDp) {
            return `${rankNumber}. ${rankInfo.icon} ${username} | **${formatDragonPower(entry.dpRaw)} DP**`;
          }
          return `${rankNumber}. ${rankInfo.icon} ${username} | ${entry.points.toLocaleString()}`;
        })
      );

      return new EmbedBuilder()
        .setColor(isDp ? 0x9b59b6 : 0xf1c40f)
        .setTitle(
          isDp
            ? `Season ${seasonData.season} Top 10 Highest Dragon Power`
            : `Season ${seasonData.season} Dragon Hunt Leaderboard`
        )
        .setDescription(
          `Ends: ${endsText}\n\n` +
            (lines.length > 0 ? lines.join('\n') : 'No ranked players yet.')
        )
        .setFooter({
          text: isDp
            ? 'Top 10 Highest Dragon Power'
            : 'Top 10 Rank Points',
        });
    };

    const buildToggleRow = (currentMode) =>
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('lb_mode_points')
          .setLabel('Top 10 Points')
          .setStyle(currentMode === 'points' ? ButtonStyle.Primary : ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('lb_mode_dp')
          .setLabel('Top 10 Dragon Power')
          .setStyle(currentMode === 'dp' ? ButtonStyle.Primary : ButtonStyle.Secondary)
      );

    const initialEmbed = await buildLeaderboardEmbed(mode);
    const msg = await message.reply({
      embeds: [initialEmbed],
      components: [buildToggleRow(mode)],
    });

    const collector = msg.createMessageComponentCollector({
      filter: (i) => i.user.id === message.author.id,
      time: 60000,
    });

    collector.on('collect', async (interaction) => {
      if (interaction.customId === 'lb_mode_points') {
        mode = 'points';
      } else if (interaction.customId === 'lb_mode_dp') {
        mode = 'dp';
      } else {
        return;
      }

      const nextEmbed = await buildLeaderboardEmbed(mode);
      await interaction.update({
        embeds: [nextEmbed],
        components: [buildToggleRow(mode)],
      });
    });

    collector.on('end', () => {
      msg.edit({ components: [] }).catch(() => {});
    });
  },
};