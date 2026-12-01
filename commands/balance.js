const { EmbedBuilder } = require('discord.js');
const { getUser } = require('../utils/database');
const { CURRENCY_ICONS } = require('../data/item');

module.exports = {
  name: 'balance',
  aliases: ['bal', 'wallet'],
  description: 'View your balance',
  async execute(message) {
    const targetUser = message.mentions.users.first() || message.author;
    const user = getUser(targetUser.id);
    const coins = Number(user.coins || 0).toLocaleString();
    const shardsOrDust = Number(user.dust || 0).toLocaleString();

    const embed = new EmbedBuilder()
      .setColor(0xf48fb1)
      .setTitle(`${targetUser.username}'s balance`)
      .setThumbnail(targetUser.displayAvatarURL({ size: 256 }))
      .setDescription(
        `**Pokécoins** ${CURRENCY_ICONS.coins}\n` +
          `${coins}\n\n` +
          `**Shards** ${CURRENCY_ICONS.dust}\n` +
          `${shardsOrDust}`
      );

    await message.reply({ embeds: [embed] });
  },
};
