
const { EmbedBuilder } = require('discord.js');
const { getUser } = require('../utils/database');
const { CURRENCY_ICONS } = require('../data/item');

module.exports = {
  name: 'profile',
  aliases: ['p', 'tamer'],
  description: 'View your Dragon Tamer profile',
  async execute(message) {
    const targetUser = message.mentions.users.first() || message.author;
    const data = getUser(targetUser.id);

    const embed = new EmbedBuilder()
      .setColor(0x9b59b6)
      .setAuthor({
        name: `${targetUser.username}'s Tamer Profile`,
        iconURL: targetUser.displayAvatarURL(),
      })
      .setDescription(
        `${CURRENCY_ICONS.coins}: ${(data.coins || 0).toLocaleString()}\n` +
          `${CURRENCY_ICONS.dust}: ${(data.dust || 0).toLocaleString()}\n` +
          `**Dragons Owned:** ${(data.dragons || []).length}\n` +
          `**Exotic Pity:** ${data.exoticPity || 0}/100`
      );

    await message.reply({ embeds: [embed] });
  },
};
