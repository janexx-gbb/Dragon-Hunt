const { EmbedBuilder } = require('discord.js');
const { getUser, updateUser } = require('../utils/database');
const {
  BRACELETS,
  EVENT_COIN_ICON,
  loadEventState,
  findBraceletByQuery,
  recordQuestAction,
} = require('../utils/klauss_event');

module.exports = {
  name: 'eventshop',
  aliases: ['eshop', 'ebuy'],
  description: 'Limited Event Shop (only available while an event is running)',
  async execute(message, args) {
    const state = loadEventState();
    if (!state.active || Number(state.endsAt || 0) <= Date.now()) {
      return message.reply('❌ The Limited Event Shop is only available while an event is running.');
    }

    const user = getUser(message.author.id);
    const coins = Number(user.eventCoins || 0);
    const endsUnix = Math.floor(Number(state.endsAt) / 1000);

    const sub = String(args?.[0] || '').toLowerCase();
    if (sub === 'buy' || (args.length > 0 && sub !== 'list')) {
      const query = sub === 'buy' ? args.slice(1).join(' ').trim() : args.join(' ').trim();
      const bracelet = findBraceletByQuery(query);

      if (!bracelet) {
        return message.reply(
          '❌ Bracelet not found. Check `.eventshop` or use `.eventshop buy <bracelet name>`.'
        );
      }

      if (coins < bracelet.cost) {
        return message.reply(
          `❌ Not enough Event Coins. You have **${coins.toLocaleString()}** ${EVENT_COIN_ICON}, needs **${bracelet.cost.toLocaleString()}** ${EVENT_COIN_ICON}.`
        );
      }

      updateUser(message.author.id, (u) => {
        u.eventCoins = Math.max(0, Number(u.eventCoins || 0) - bracelet.cost);
        u.bracelets = {
          common_bracelet: 0,
          blue_bracelet: 0,
          green_bracelet: 0,
          ruby_bracelet: 0,
          lunar_bracelet: 0,
          ...(u.bracelets || {}),
        };
        u.bracelets[bracelet.id] = Number(u.bracelets[bracelet.id] || 0) + 1;
        return u;
      });

      recordQuestAction(message.author.id, 'event_buy', 1);

      return message.reply(
        `✅ Bought ${bracelet.icon} **${bracelet.name}** for **${bracelet.cost.toLocaleString()}** ${EVENT_COIN_ICON}!\n` +
          `Equip it from your inventory using \`.use ${bracelet.name}\`.`
      );
    }

    const shopLines = Object.values(BRACELETS).map(
      (b) =>
        `${b.icon} **${b.name}** — **${b.cost.toLocaleString()}** ${EVENT_COIN_ICON}\n` +
        `└ *${b.description}*`
    );

    const embed = new EmbedBuilder()
      .setColor(0x00bcd4)
      .setTitle(`🛍️ Limited Shop — ${state.name}`)
      .setDescription(
        `**Your Event Coins:** \`${coins.toLocaleString()}\` ${EVENT_COIN_ICON}\n` +
          `**Gone in:** <t:${endsUnix}:R> (<t:${endsUnix}:f>)\n\n` +
          `${shopLines.join('\n\n')}\n\n` +
          `Buy with: \`.eventshop buy <bracelet name>\` • Equip with: \`.use <item name>\``
      );

    return message.reply({ embeds: [embed] });
  },
};
