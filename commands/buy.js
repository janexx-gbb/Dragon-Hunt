const { EmbedBuilder } = require('discord.js');
const { updateUser, syncUserActivityAndMps } = require('../utils/database');
const { TALISMANS } = require('../data/talismans');
const { FOODS, CURRENCY_ICONS } = require('../data/item');
const { ITEMS_AND_POTIONS } = require('../data/npcs');
const { formatMoneySuffix } = require('../utils/moneyFormat');

const SHOP_CATALOG = {
  // Coin Shop — Talismans
  common: { currency: 'coins', category: 'talisman', key: 'common', item: TALISMANS.common },
  commontalisman: { currency: 'coins', category: 'talisman', key: 'common', item: TALISMANS.common },
  ctalisman: { currency: 'coins', category: 'talisman', key: 'common', item: TALISMANS.common },

  rare: { currency: 'coins', category: 'talisman', key: 'rare', item: TALISMANS.rare },
  raretalisman: { currency: 'coins', category: 'talisman', key: 'rare', item: TALISMANS.rare },
  rtalisman: { currency: 'coins', category: 'talisman', key: 'rare', item: TALISMANS.rare },

  epic: { currency: 'coins', category: 'talisman', key: 'epic', item: TALISMANS.epic },
  epictalisman: { currency: 'coins', category: 'talisman', key: 'epic', item: TALISMANS.epic },
  etalisman: { currency: 'coins', category: 'talisman', key: 'epic', item: TALISMANS.epic },

  master: { currency: 'coins', category: 'talisman', key: 'master', item: TALISMANS.master },
  mastertalisman: { currency: 'coins', category: 'talisman', key: 'master', item: TALISMANS.master },
  mtalisman: { currency: 'coins', category: 'talisman', key: 'master', item: TALISMANS.master },

  exotic: { currency: 'coins', category: 'talisman', key: 'exotic', item: TALISMANS.exotic },
  exotictalisman: { currency: 'coins', category: 'talisman', key: 'exotic', item: TALISMANS.exotic },
  extalisman: { currency: 'coins', category: 'talisman', key: 'exotic', item: TALISMANS.exotic },

  // Coin Shop — Food
  apple: { currency: 'coins', category: 'item', key: 'apple', item: FOODS.apple },
  bread: { currency: 'coins', category: 'item', key: 'bread', item: FOODS.bread },

  // Exchange Shop — Currency Category (100Sp Cash each)
  dragontrait: {
    currency: 'cash',
    category: 'item',
    key: 'dragon_trait',
    item: {
      name: ITEMS_AND_POTIONS.dragon_trait.name,
      icon: ITEMS_AND_POTIONS.dragon_trait.icon,
      cost: 1e29, // 100Sp
    },
  },
  mutationtrait: {
    currency: 'cash',
    category: 'item',
    key: 'mutation_trait',
    item: {
      name: ITEMS_AND_POTIONS.mutation_trait.name,
      icon: ITEMS_AND_POTIONS.mutation_trait.icon,
      cost: 1e29, // 100Sp
    },
  },
  dragoncoin: {
    currency: 'cash',
    category: 'coins',
    key: 'coins',
    item: {
      name: 'Dragon Coins',
      icon: CURRENCY_ICONS.coins,
      cost: 1e29, // 100Sp
    },
  },
  dragoncoins: {
    currency: 'cash',
    category: 'coins',
    key: 'coins',
    item: {
      name: 'Dragon Coins',
      icon: CURRENCY_ICONS.coins,
      cost: 1e29, // 100Sp
    },
  },
  dc: {
    currency: 'cash',
    category: 'coins',
    key: 'coins',
    item: {
      name: 'Dragon Coins',
      icon: CURRENCY_ICONS.coins,
      cost: 1e29, // 100Sp
    },
  },

  // Exchange Shop — Item Category
  rainbowapple: {
    currency: 'cash',
    category: 'item',
    key: 'rainbow_apple',
    item: {
      name: ITEMS_AND_POTIONS.rainbow_apple.name,
      icon: ITEMS_AND_POTIONS.rainbow_apple.icon,
      cost: 1e38, // 100Dc
    },
  },
  devilapple: {
    currency: 'cash',
    category: 'item',
    key: 'devil_apple',
    item: {
      name: ITEMS_AND_POTIONS.devil_apple.name,
      icon: ITEMS_AND_POTIONS.devil_apple.icon,
      cost: 5e38, // 500Dc
    },
  },
  mutationcharm: {
    currency: 'cash',
    category: 'item',
    key: 'mutation_charm',
    item: {
      name: ITEMS_AND_POTIONS.mutation_charm.name,
      icon: ITEMS_AND_POTIONS.mutation_charm.icon,
      cost: 1e42, // 1Udc
    },
  },

  // Exchange Shop — Potion Category (100Sx Cash each)
  damagepotion: {
    currency: 'cash',
    category: 'potion',
    key: 'damage_potion',
    item: {
      name: 'x2 Damage Potion (30Min)',
      icon: ITEMS_AND_POTIONS.damage_potion.icon,
      cost: 1e26, // 100Sx
    },
  },
  x2damagepotion: {
    currency: 'cash',
    category: 'potion',
    key: 'damage_potion',
    item: {
      name: 'x2 Damage Potion (30Min)',
      icon: ITEMS_AND_POTIONS.damage_potion.icon,
      cost: 1e26, // 100Sx
    },
  },
  luckpotion: {
    currency: 'cash',
    category: 'potion',
    key: 'luck_potion',
    item: {
      name: 'x2 Luck Potion (30Min)',
      icon: ITEMS_AND_POTIONS.luck_potion.icon,
      cost: 1e26, // 100Sx
    },
  },
  x2luckpotion: {
    currency: 'cash',
    category: 'potion',
    key: 'luck_potion',
    item: {
      name: 'x2 Luck Potion (30Min)',
      icon: ITEMS_AND_POTIONS.luck_potion.icon,
      cost: 1e26, // 100Sx
    },
  },
  cashpotion: {
    currency: 'cash',
    category: 'potion',
    key: 'coin_potion',
    item: {
      name: 'x2 Cash Potion (30Min)',
      icon: ITEMS_AND_POTIONS.coin_potion.icon,
      cost: 1e26, // 100Sx
    },
  },
  x2cashpotion: {
    currency: 'cash',
    category: 'potion',
    key: 'coin_potion',
    item: {
      name: 'x2 Cash Potion (30Min)',
      icon: ITEMS_AND_POTIONS.coin_potion.icon,
      cost: 1e26, // 100Sx
    },
  },
  coinpotion: {
    currency: 'cash',
    category: 'potion',
    key: 'coin_potion',
    item: {
      name: 'x2 Cash Potion (30Min)',
      icon: ITEMS_AND_POTIONS.coin_potion.icon,
      cost: 1e26, // 100Sx
    },
  },
  traitpotion: {
    currency: 'cash',
    category: 'potion',
    key: 'trait_potion',
    item: {
      name: 'x2 Trait Luck Potion (30Min)',
      icon: ITEMS_AND_POTIONS.trait_potion.icon,
      cost: 1e26, // 100Sx
    },
  },
  traitluckpotion: {
    currency: 'cash',
    category: 'potion',
    key: 'trait_potion',
    item: {
      name: 'x2 Trait Luck Potion (30Min)',
      icon: ITEMS_AND_POTIONS.trait_potion.icon,
      cost: 1e26, // 100Sx
    },
  },
  x2traitluckpotion: {
    currency: 'cash',
    category: 'potion',
    key: 'trait_potion',
    item: {
      name: 'x2 Trait Luck Potion (30Min)',
      icon: ITEMS_AND_POTIONS.trait_potion.icon,
      cost: 1e26, // 100Sx
    },
  },
};

module.exports = {
  name: 'buy',
  aliases: ['purchase'],
  description: 'Buy items from the Dragon Shop or Exchange Shop',
  async execute(message, args) {
    if (!args.length) {
      return message.reply(
        'Specify an item to buy! Example: `.buy common 2`, `.buy dragon trait 5`, or `.buy luck potion 1`'
      );
    }

    let quantity = 1;
    const rawArgs = [...args];
    const lastArg = rawArgs[rawArgs.length - 1];
    if (/^\d+$/.test(lastArg) && rawArgs.length > 1) {
      quantity = Math.max(1, Math.min(100000, parseInt(rawArgs.pop(), 10)));
    }

    const lookup = rawArgs.join('').toLowerCase();
    const entry = SHOP_CATALOG[lookup];

    if (!entry) {
      return message.reply(
        'Item not found! Check `.shop` (Dragon Shop & Exchange Shop) for available items.'
      );
    }

    const userId = String(message.author.id);
    const user = syncUserActivityAndMps(userId);
    const totalCost = entry.item.cost * quantity;

    if (entry.currency === 'cash') {
      if (Number(user.cash || 0) < totalCost) {
        return message.reply(
          `Not enough Cash! You need 💰 **${formatMoneySuffix(totalCost)}** (you have 💰 **${formatMoneySuffix(user.cash || 0)}**).`
        );
      }

      updateUser(userId, (u) => {
        u.cash = Math.max(0, Number(u.cash || 0) - totalCost);
        if (entry.category === 'coins') {
          u.coins = Number(u.coins || 0) + quantity;
        } else if (entry.category === 'potion') {
          if (!u.potions || typeof u.potions !== 'object') u.potions = {};
          u.potions[entry.key] = Number(u.potions[entry.key] || 0) + quantity;
        } else {
          if (!u.items || typeof u.items !== 'object') u.items = {};
          u.items[entry.key] = Number(u.items[entry.key] || 0) + quantity;
        }
        return u;
      });

      const embed = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle('💱 Exchange Complete!')
        .setDescription(
          `Exchanged 💰 **${formatMoneySuffix(totalCost)}** Cash for **${quantity.toLocaleString()}x ${entry.item.name}** ${entry.item.icon}!\n` +
            `Delivered directly to your inventory.`
        );

      return message.reply({ embeds: [embed] });
    }

    if ((user.coins || 0) < totalCost) {
      return message.reply(
        `Not enough Dragon Coins! You need **${totalCost.toLocaleString()}** ${CURRENCY_ICONS.coins} (you have **${(user.coins || 0).toLocaleString()}** ${CURRENCY_ICONS.coins}).`
      );
    }

    updateUser(userId, (u) => {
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
        `You bought **${quantity.toLocaleString()}x ${entry.item.name}** ${entry.item.icon} for **${totalCost.toLocaleString()}** ${CURRENCY_ICONS.coins}!`
      );

    return message.reply({ embeds: [embed] });
  },
};