const { EmbedBuilder } = require('discord.js');
const {
  getUser,
  getRankInfo,
  getUserLeaderboardPosition,
} = require('../utils/database');

module.exports = {
  name: 'myrank',
  aliases: ['mr', 'rank'],
  description: 'View your current rank icon, global ranking, and points',
  async execute(message) {
    const targetUser = message.mentions.users.first() || message.author;
    const data = getUser(targetUser.id);
    const points = Number(data.points || 0);
    const rankInfo = getRankInfo(points);
    const leaderboardPos = getUserLeaderboardPosition(targetUser.id);

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setAuthor({
        name: `${targetUser.username}'s Rank`,
        iconURL: targetUser.displayAvatarURL(),
      })
      .setDescription(
        `Rank: ${rankInfo.icon}\n` +
          `Ranking: #${leaderboardPos}\n` +
          `Points: ${points.toLocaleString()}`
      );

    await message.reply({ embeds: [embed] });
  },
};
