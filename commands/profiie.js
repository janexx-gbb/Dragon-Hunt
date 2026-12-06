const { EmbedBuilder } = require('discord.js');
const {
  getUser,
  getRankInfo,
  getUserLeaderboardPosition,
  formatDragonPower,
  REBIRTH_ICON,
} = require('../utils/database');
const { LUNAR_ICON } = require('../data/dragons');
const { CURRENCY_ICONS } = require('../data/item');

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

    const userCode = /^\d{7}$/.test(String(data.userCode || ''))
      ? String(data.userCode)
      : '0000000';

    const modeTags = [];
    if (data.testerMode) modeTags.push('🧪 **Beta Mode**');
    if (data.devsMode) modeTags.push('🛠️ **Devs Mode**');
    const idLine =
      modeTags.length > 0
        ? `**User ID:** \`${userCode}\` • ${modeTags.join(' • ')}`
        : `**User ID:** \`${userCode}\``;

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
    const rebirthStarsLine = rebirthCount > 0 ? `\n${REBIRTH_ICON.repeat(rebirthCount)}` : '';

    const shinyPrefix = activeDragon?.shiny ? `${CURRENCY_ICONS.shiny} ` : '';
    const lunarPrefix = activeDragon?.lunar ? `${LUNAR_ICON} ` : '';

    const dragonBlock = activeDragon
      ? `${shinyPrefix}${lunarPrefix}**${activeDragon.name}** • **Lvl.${activeDragon.level || 1}**${rebirthStarsLine}`
      : 'No Active Dragon';

    const embed = new EmbedBuilder()
      .setColor(0x2b2d31)
      .setDescription(idLine)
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
          value: `${rankInfo.icon} - **${rankInfo.name}**\n\n${dragonBlock}`,
          inline: false,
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