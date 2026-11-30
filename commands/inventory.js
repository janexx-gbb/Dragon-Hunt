const { EmbedBuilder } = require('discord.js');
const { getUser } = require('../utils/database');
const { TALISMANS, TALISMAN_ORDER } = require('../data/talismans');
const { FOODS, CURRENCY_ICONS } = require('../data/item');

module.exports = {
  name: 'inventory',
  aliases: ['inv', 'bag'],
  description: 'View your Talismans, Food, and Currency',
  async execute(message) {
    const user = getUser(message.author.id);

    const talismanLines = TALISMAN_ORDER.map((key) => {
      const t = TALISMANS[key];
      const qty = user.talismans[key] || 0;
      return `${t.icon} **${t.name}:** ${qty}`;
    }).join('\n');

    const foodLines = Object.values(FOODS)
      .map((f) => `${f.icon} **${f.name}:** ${user.items[f.id] || 0}`)
      .join('\n');

    const embed = new EmbedBuilder()
      .setColor(0x3498db)
      .setTitle(`${message.author.username}'s Inventory`)
      .setDescription(
        `${CURRENCY_ICONS.coins}: ${(user.coins || 0).toLocaleString()} | ${CURRENCY_ICONS.dust}: ${(user.dust || 0).toLocaleString()}\n` +
          `Exotic Pity: **${user.exoticPity || 0}/100**\n\n` +
          `**===== TALISMANS =====**\n` +
          `${talismanLines}\n\n` +
          `**===== FOOD & ITEMS =====**\n` +
          `${foodLines}`
      );

    await message.reply({ embeds: [embed] });
  },
};
