
const { EmbedBuilder } = require('discord.js');
const { getUser, updateUser } = require('../utils/database');
const { TALISMANS } = require('../data/talismans');
const { FOODS, CURRENCY_ICONS } = require('../data/item');

const SHOP_CATALOG = {
  common: { category: 'talisman', key: 'common', item: TALISMANS.common },
  commontalisman: { category: 'talisman', key: 'common', item: TALISMANS.common },
  ctalisman: { category: 'talisman', key: 'common', item: TALISMANS.common },

  rare: { category: 'talisman', key: 'rare', item: TALISMANS.rare },
  raretalisman: { category: 'talisman', key: 'rare', item: TALISMANS.rare },
  rtalisman: { category: 'talisman', key: 'rare', item: TALISMANS.rare },

  epic: { category: 'talisman', key: 'epic', item: TALISMANS.epic },
  epictalisman: { category: 'talisman', key: 'epic', item: TALISMANS.epic },
  etalisman: { category: 'talisman', key: 'epic', item: TALISMANS.epic },

  master: { category: 'talisman', key: 'master', item: TALISMANS.master },
  mastertalisman: { category: 'talisman', key: 'master', item: TALISMANS.master },
  mtalisman: { category: 'talisman', key: 'master', item: TALISMANS.master },

  exotic: { category: 'talisman', key: 'exotic', item: TALISMANS.exotic },
  exotictalisman: { category: 'talisman', key: 'exotic', item: TALISMANS.exotic },
  extalisman: { category: 'talisman', key: 'exotic', item: TALISMANS.exotic },

  apple: { category: 'item', key: 'apple', item: FOODS.apple },
  bread: { category: 'item', key: 'bread', item: FOODS.bread },
};

module.exports = {
  name: 'buy',
  aliases: ['purchase'],
  description: 'Buy Talismans or Food from the shop',
  async execute(message, args) {
    if (!args.length) {
      return message.reply('Specify an item to buy! Example: `.buy common 2` or `.buy apple 3`');
    }

    // Check if the last argument is a quantity number
    let quantity = 1;
    const rawArgs = [...args];
    const lastArg = rawArgs[rawArgs.length - 1];
    if (/^\d+$/.test(lastArg) && rawArgs.length > 1) {
      quantity = Math.max(1, Math.min(999, parseInt(rawArgs.pop(), 10)));
    }

    const lookup = rawArgs.join('').toLowerCase();
    const entry = SHOP_CATALOG[lookup];

    if (!entry) {
      return message.reply(
        'Item not found in shop! Available: `common`, `rare`, `epic`, `master`, `exotic`, `apple`, `bread`.'
      );
    }

    const totalCost = entry.item.cost * quantity;
    const user = getUser(message.author.id);

    if ((user.coins || 0) < totalCost) {
      return message.reply(
        `Not enough Dragon Coins! You need **${totalCost.toLocaleString()}** ${CURRENCY_ICONS.coins} (you have **${(user.coins || 0).toLocaleString()}** ${CURRENCY_ICONS.coins}).`
      );
    }

    updateUser(message.author.id, (u) => {
      u.coins -= totalCost;
      if (entry.category === 'talisman') {
        u.talismans[entry.key] = (u.talismans[entry.key] || 0) + quantity;
      } else {
        u.items[entry.key] = (u.items[entry.key] || 0) + quantity;
      }
      return u;
    });

    const embed = new EmbedBuilder()
      .setColor(0x2ecc71)
      .setTitle('Purchase Complete!')
      .setDescription(
        `You bought **${quantity}x ${entry.item.name}** ${entry.item.icon} for **${totalCost.toLocaleString()}** ${CURRENCY_ICONS.coins}!`
      );

    await message.reply({ embeds: [embed] });
  },
};
