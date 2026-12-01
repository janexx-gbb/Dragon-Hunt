
const { EmbedBuilder } = require('discord.js');
const {
  getUser,
  formatDragonPower,
  getRankInfo,
  getUserLeaderboardPosition,
  REBIRTH_ICON,
} = require('../utils/database');
const { CURRENCY_ICONS } = require('../data/item');

function getDragonLargeImageUrl(dragon) {
  if (!dragon || typeof dragon !== 'object') return null;
  if (typeof dragon.imageUrl === 'string' && dragon.imageUrl.trim()) return dragon.imageUrl.trim();
  if (typeof dragon.image === 'string' && dragon.image.trim()) return dragon.image.trim();
  const match = String(dragon.icon || '').match(/^<(a)?:\w+:(\d+)>$/);
  return match ? `https://cdn.discordapp.com/emojis/${match[2]}.${match[1] ? 'gif' : 'png'}?size=512` : null;
}

module.exports = {
  name: 'profile',
  aliases: ['p', 'tamer'],
  description: 'View your Dragon Tamer profile',
  async execute(message) {
    const targetUser = message.mentions.users.first() || message.author;
    const data = getUser(targetUser.id);
    const dragons = Array.isArray(data.dragons) ? data.dragons : [];

    const uniqueDragonCount = new Set(dragons.map((d) => d.speciesId || d.name)).size;
    const dpFormatted = formatDragonPower(data.totalDragonPower || 0);
    const badgesText =
      Array.isArray(data.badges) && data.badges.length > 0
        ? data.badges.slice(0, 6).join(' ')
        : '—';

    const points = Number(data.points || 0);
    const rankInfo = getRankInfo(points);
    const rankingPos = getUserLeaderboardPosition(targetUser.id);

    const activeDragon =
      dragons.find((d) => Number(d.id) === Number(data.activeDragonId)) || dragons[0] || null;

    let activeDragonValue = 'No Active Dragon';
    let dragonLargeUrl = null;

    if (activeDragon) {
      const shinyIcon = activeDragon.shiny ? ` ${CURRENCY_ICONS.shiny}` : '';
      const rebirths = Math.max(0, Math.min(5, Number(activeDragon.rebirths || 0)));
      const rebirthLine = rebirths > 0 ? `\n${REBIRTH_ICON.repeat(rebirths)}` : '';
      dragonLargeUrl = getDragonLargeImageUrl(activeDragon);

      activeDragonValue =
        `**${activeDragon.name}**${shinyIcon}\n` +
        `Lvl.**${activeDragon.level || 1}**` +
        rebirthLine;
    }

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('USER PROFILE')
      .setThumbnail(targetUser.displayAvatarURL({ size: 256 }))
      .addFields(
        {
          name: `User Lvl. ${data.playerLevel || 1} • ${targetUser.username}`,
          value:
            `**DP:** ${dpFormatted}\n` +
            `**TD:** ${uniqueDragonCount}\n` +
            `**Badges:** ${badgesText}`,
          inline: true,
        },
        {
          name: `${rankInfo.name}`,
          value:
            `${rankInfo.icon}\n` +
            `**Points:** ${points.toLocaleString()}\n` +
            `**Ranking:** #${rankingPos}`,
          inline: true,
        },
        {
          name: 'Active Dragon',
          value: activeDragonValue,
          inline: true,
        }
      );

    if (dragonLargeUrl) {
      embed.setImage(dragonLargeUrl);
    }

    await message.reply({ embeds: [embed] });
  },
};
