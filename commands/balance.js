const { EmbedBuilder } = require('discord.js');
const { getUser } = require('../utils/database');
const { CURRENCY_ICONS } = require('../data/item');

module.exports = {
  name: 'balance',
  aliases: ['bal', 'wallet'],
  description: 'View your Dragon Coins and Dust',
  async execute(message) {
    const user = getUser(message.author.id);

    const embed = new EmbedBuilder()
      .setColor(0xf1c40f)
      .setTitle(`${message.author.username}'s Balance`)
      .setDescription(
        `${CURRENCY_ICONS.coins}: ${(user.coins || 0).toLocaleString()}\n` +
          `${CURRENCY_ICONS.dust}: ${(user.dust || 0).toLocaleString()}`
      );

    await message.reply({ embeds: [embed] });
  },
};
