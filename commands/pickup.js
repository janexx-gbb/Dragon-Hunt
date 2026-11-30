const { EmbedBuilder } = require('discord.js');
const { updateUser } = require('../utils/database');
const { channelTreasures } = require('./hunt');
const { CURRENCY_ICONS } = require('../data/item');

module.exports = {
  name: 'pickup',
  aliases: ['claim', 'grab'],
  description: 'Pick up a lost treasure that recently appeared',
  async execute(message) {
    const channelId = message.channel.id;
    const activeDrop = channelTreasures.get(channelId);

    if (!activeDrop || activeDrop.expiresAt <= Date.now()) {
      channelTreasures.delete(channelId);
      return message.reply('There is no lost treasure here right now.');
    }

    channelTreasures.delete(channelId);
    const { treasure } = activeDrop;

    updateUser(message.author.id, (user) => {
      if (treasure.rewardType === 'coins') {
        user.coins = (user.coins || 0) + treasure.amount;
      } else if (treasure.rewardType === 'item' && treasure.itemId) {
        user.items[treasure.itemId] = (user.items[treasure.itemId] || 0) + treasure.amount;
      }
      return user;
    });

    const rewardLabel =
      treasure.rewardType === 'coins'
        ? `${treasure.amount} ${CURRENCY_ICONS.coins}`
        : `**${treasure.name}** ${treasure.icon} x${treasure.amount}`;

    const embed = new EmbedBuilder()
      .setColor(0x2ecc71)
      .setTitle('Treasure Claimed!')
      .setDescription(`**${message.author.username}** picked up ${rewardLabel}!`);

    await message.reply({ embeds: [embed] });
  },
};
