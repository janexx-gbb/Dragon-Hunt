const { EmbedBuilder } = require('discord.js');
const {
  getUser,
  getRankInfo,
  getUserLeaderboardPosition,
  formatDragonPower,
  REBIRTH_ICON,
} = require('../utils/database');

function getEmojiCdnUrl(iconOrUrl) {
  if (!iconOrUrl || typeof iconOrUrl !== 'string') return null;
  const trimmed = iconOrUrl.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const match = trimmed.match(/^<(a)?:\w+:(\d+)>$/);
  if (!match) return null;
  const ext = match[1] ? 'gif' : 'png';
  return `https://cdn.discordapp.com/emojis/${match[2]}.${ext}?size=512`;
}

function getDragonImageUrl(dragon) {
  if (!dragon || typeof dragon !== 'object') return null;
  if (typeof dragon.imageUrl === 'string' && dragon.imageUrl.trim()) return dragon.imageUrl.trim();
  if (typeof dragon.image === 'string' && dragon.image.trim()) return dragon.image.trim();
  return getEmojiCdnUrl(dragon.icon);
}

module.exports = {
  name: 'profile',
  aliases: ['p', 'me', 'stats', 'tamer'],
  description: 'View your user profile',
  async execute(message) {
    const targetUser = message.mentions.users.first() || message.author;
    const data = getUser(targetUser.id);

    const points = Number(data.points || 0);
    const rankInfo = getRankInfo(points);
    const leaderboardPos = getUserLeaderboardPosition(targetUser.id);
    const dpFormatted = formatDragonPower(data.totalDragonPower || 0);

    const dragons = Array.isArray(data.dragons) ? data.dragons : [];
    const activeDragon =
      dragons.find((d) => Number(d.id) === Number(data.activeDragonId)) ||
      dragons[0] ||
      null;

    const badgeDisplay =
      Array.isArray(data.badges) && data.badges.length > 0
        ? data.badges
            .map((b) => (typeof b === 'string' ? b : b?.icon))
            .filter(Boolean)
            .join(' ')
        : '—';

    const rebirthCount = Math.max(0, Math.min(5, Number(activeDragon?.rebirths || 0)));
    const rebirthStars = rebirthCount > 0 ? `\n${REBIRTH_ICON.repeat(rebirthCount)}` : '';

    const leftStatsValue = `${rankInfo.icon}`;
    const rightStatsValue = activeDragon
      ? `${activeDragon.icon}\n**Lvl.${activeDragon.level || 1}**${rebirthStars}`
      : `None\nUse \`.dh\` to catch`;

    const embed = new EmbedBuilder()
      .setColor(0x2b2d31)
      .setDescription('**USER DISCORD PROFILE**')
      .setThumbnail(targetUser.displayAvatarURL({ size: 512 }))
      .addFields(
        {
          name: '\u200b',
          value:
            `**User:** ${targetUser.username}\n` +
            `**DP:** ${dpFormatted}\n` +
            `**TD:** ${dragons.length}`,
          inline: true,
        },
        {
          name: '\u200b',
          value:
            `| **Points:** ${points.toLocaleString()}\n` +
            `| **Ranking:** #${leaderboardPos}\n` +
            `| **Badge:** ${badgeDisplay}`,
          inline: true,
        },
        {
          name: '\u200b',
          value: '=================**STATS**=================',
          inline: false,
        },
        {
          name: `${rankInfo.name.toUpperCase()}`,
          value: leftStatsValue,
          inline: true,
        },
        {
          name: activeDragon ? `${activeDragon.name.toUpperCase()}` : 'NO ACTIVE DRAGON',
          value: rightStatsValue,
          inline: true,
        }
      );

    const showcaseImageUrl = activeDragon
      ? getDragonImageUrl(activeDragon)
      : getEmojiCdnUrl(rankInfo.icon);

    if (showcaseImageUrl) {
      embed.setImage(showcaseImageUrl);
    }

    await message.reply({ embeds: [embed] });
  },
};