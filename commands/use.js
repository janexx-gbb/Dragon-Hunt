const { EmbedBuilder } = require('discord.js');
const { getUser, updateUser } = require('../utils/database');
const { findBraceletByQuery, recordQuestAction } = require('../utils/klauss_event');

module.exports = {
  name: 'use',
  aliases: ['equipbracelet', 'ub'],
  description: 'Equip a bracelet from your inventory (only one bracelet can be equipped at a time)',
  async execute(message, args) {
    const itemName = args.join(' ').trim();
    if (!itemName) {
      return message.reply('❌ Usage: `.use <item name>` (e.g., `.use Lunar Bracelet`).');
    }

    const bracelet = findBraceletByQuery(itemName);
    if (!bracelet) {
      return message.reply(
        '❌ Unknown bracelet item. Available items: `Common Bracelet`, `Blue Bracelet`, `Green Bracelet`, `Ruby Bracelet`, `Lunar Bracelet`.'
      );
    }

    const user = getUser(message.author.id);
    const ownedQty = Number(user.bracelets?.[bracelet.id] || 0);

    if (ownedQty <= 0) {
      return message.reply(
        `❌ You do not own a ${bracelet.icon} **${bracelet.name}** in your inventory.`
      );
    }

    // Only ONE bracelet can be equipped at a time
    updateUser(message.author.id, (u) => {
      u.equippedBracelet = bracelet.id;
      return u;
    });

    recordQuestAction(message.author.id, 'equip_bracelet', 1);

    const embed = new EmbedBuilder()
      .setColor(0x57f287)
      .setTitle('🧿 Bracelet Equipped')
      .setDescription(
        `You equipped ${bracelet.icon} **${bracelet.name}**!\n` +
          `• **Effect:** ${bracelet.description}\n` +
          `• *Note: Only one bracelet can be equipped at a time.*`
      );

    return message.reply({ embeds: [embed] });
  },
};
