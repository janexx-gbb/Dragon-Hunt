const fs = require('fs');
const path = require('path');
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require('discord.js');
const { getAllUsersMap, getRankInfo } = require('../utils/database');

const seasonPath = path.join(__dirname, '../data/season.json');
const SEASON_DURATION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const PAGE_SIZE = 10;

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

  const cachedUser = client.users.cache.get(userId);
  if (cachedUser) {
    return cachedUser.username;
  }

  try {
    const fetchedUser = await client.users.fetch(userId);
    if (fetchedUser) return fetchedUser.username;
  } catch {
    // Fallback if user cannot be fetched
  }

  return `Player_${String(userId).slice(-4)}`;
}

module.exports = {
  name: 'leaderboard',
  aliases: ['lb', 'top', 'ranks'],
  description: 'View the Season 1 Dragon Hunt Leaderboard',
  async execute(message, args, client) {
    const seasonData = getSeasonData();
    const endsText = formatRemainingTime(seasonData.endsAt - Date.now());

    const allUsers = getAllUsersMap();
    const sortedEntries = Object.entries(allUsers)
      .map(([userId, raw]) => ({
        userId,
        points: Math.max(0, Number(raw?.points || 0)),
        dp: Math.max(0, Number(raw?.totalDragonPower || 0)),
      }))
      .sort((a, b) => {
        if (b.points !== a.points) return b.points - a.points;
        return b.dp - a.dp;
      });

    if (sortedEntries.length === 0) {
      const emptyEmbed = new EmbedBuilder()
        .setColor(0xf1c40f)
        .setTitle(`Season ${seasonData.season} Dragon Hunt Leaderboard`)
        .setDescription(
          `Ends: ${endsText}\n\n` +
            `No players ranked yet! Battle in \`.battle\` or \`.journey\` to earn points.`
        );
      return message.reply({ embeds: [emptyEmbed] });
    }

    const totalPages = Math.max(1, Math.ceil(sortedEntries.length / PAGE_SIZE));
    let page = Math.max(1, Math.min(totalPages, parseInt(args[0], 10) || 1)) - 1;

    const buildPageEmbed = async (pageIndex) => {
      const start = pageIndex * PAGE_SIZE;
      const slice = sortedEntries.slice(start, start + PAGE_SIZE);

      const lines = await Promise.all(
        slice.map(async (entry, idx) => {
          const rankNumber = start + idx + 1;
          const rankInfo = getRankInfo(entry.points);
          const username = await resolveDisplayUsername(client, message.guild, entry.userId);
          return `${rankNumber}. ${rankInfo.icon} ${username} | ${entry.points.toLocaleString()}`;
        })
      );

      const embed = new EmbedBuilder()
        .setColor(0xf1c40f)
        .setTitle(`Season ${seasonData.season} Dragon Hunt Leaderboard`)
        .setDescription(
          `Ends: ${endsText}\n\n` +
            lines.join('\n')
        );

      if (totalPages > 1) {
        embed.setFooter({ text: `Page ${pageIndex + 1}/${totalPages}` });
      }

      return embed;
    };

    const initialEmbed = await buildPageEmbed(page);

    if (totalPages === 1) {
      return message.reply({ embeds: [initialEmbed] });
    }

    const buildRow = (idx) =>
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('lb_prev')
          .setLabel('Prev')
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(idx <= 0),
        new ButtonBuilder()
          .setCustomId('lb_next')
          .setLabel('Next')
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(idx >= totalPages - 1)
      );

    const msg = await message.reply({
      embeds: [initialEmbed],
      components: [buildRow(page)],
    });

    const collector = msg.createMessageComponentCollector({
      filter: (i) => i.user.id === message.author.id,
      time: 60000,
    });

    collector.on('collect', async (interaction) => {
      if (interaction.customId === 'lb_prev' && page > 0) {
        page -= 1;
      } else if (interaction.customId === 'lb_next' && page < totalPages - 1) {
        page += 1;
      }

      const nextEmbed = await buildPageEmbed(page);
      await interaction.update({
        embeds: [nextEmbed],
        components: [buildRow(page)],
      });
    });

    collector.on('end', () => {
      msg.edit({ components: [] }).catch(() => {});
    });
  },
};