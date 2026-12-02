const { EmbedBuilder } = require('discord.js');
const { getUser } = require('../utils/database');
const {
  EVENT_COIN_ICON,
  loadEventState,
  getUserQuestsView,
} = require('../utils/klauss_event');

function buildQuestsEmbed(message, view, user) {
  const resetUnix = Math.floor(Number(view.nextResetMs) / 1000);
  const lines = view.quests.map((q) => {
    const statusIcon = q.claimed ? '✅' : q.completed ? '🎁' : '⬜';
    return `${statusIcon} **#${q.index}** ${q.label} — \`${q.current}/${q.target}\` • **+${q.reward}** ${EVENT_COIN_ICON}`;
  });

  return new EmbedBuilder()
    .setColor(0x2ecc71)
    .setTitle(`🎄 ${view.eventName} — Daily Quests (15)`)
    .setDescription(
      `**Your Event Coins:** \`${Number(user.eventCoins || 0).toLocaleString()}\` ${EVENT_COIN_ICON}\n` +
        `**Daily Quest Reset (9:00 AM PH Time):** <t:${resetUnix}:R> (<t:${resetUnix}:t>)\n` +
        `*Quests auto-reward 50–75 Event Coins upon completion!*\n\n` +
        lines.join('\n')
    )
    .setFooter({ text: `Player: ${message.author.username} • Resets daily at 9:00 AM PHT` });
}

module.exports = {
  name: 'event',
  aliases: ['ev', 'evq'],
  description: 'View current event info, event shop, or daily event quests',
  async execute(message, args) {
    const invoked = String(message.content || '').trim().split(/\s+/)[0]?.slice(1).toLowerCase();
    const sub = String(args?.[0] || '').toLowerCase();
    const state = loadEventState();
    const user = getUser(message.author.id);

    const isQuestSubcommand =
      invoked === 'evq' || ['quest', 'quests', 'q'].includes(sub);

    if (isQuestSubcommand) {
      if (!state.active || Number(state.endsAt || 0) <= Date.now()) {
        return message.reply('❌ There is no active event running right now.');
      }
      const view = getUserQuestsView(message.author.id);
      return message.reply({ embeds: [buildQuestsEmbed(message, view, user)] });
    }

    if (!state.active || Number(state.endsAt || 0) <= Date.now()) {
      const noEventEmbed = new EmbedBuilder()
        .setColor(0x95a5a6)
        .setTitle('📅 No Active Event')
        .setDescription('There is currently no event running. Stay tuned for the next event announcement!');
      return message.reply({ embeds: [noEventEmbed] });
    }

    const endsUnix = Math.floor(Number(state.endsAt) / 1000);
    const resetUnix = Math.floor(Number(getUserQuestsView(message.author.id).nextResetMs) / 1000);

    const embed = new EmbedBuilder()
      .setColor(0xe74c3c)
      .setTitle(`🎄 Current Event: ${state.name}`)
      .setDescription(
        `${state.description}\n\n` +
          `**Event Ends:** <t:${endsUnix}:R> (<t:${endsUnix}:f>)\n` +
          `**Next Daily Quest Reset (9:00 AM PH):** <t:${resetUnix}:R>\n` +
          `**Your Event Coins:** \`${Number(user.eventCoins || 0).toLocaleString()}\` ${EVENT_COIN_ICON}\n\n` +
          `**How to Participate:**\n` +
          `• Check 15 daily quests with \`.event quests\` or \`.evq\` (rewards **50–75** ${EVENT_COIN_ICON} each).\n` +
          `• Win player battles to earn **+10** ${EVENT_COIN_ICON} per win.\n` +
          `• Hunt with \`.dh\` to encounter **Klauss Baruda** <a:KlaussBaruda:1577457663686480044> (10% spawn chance).\n` +
          `• Open the Limited Event Shop with \`.eventshop\` and equip bracelets with \`.use <item name>\`.`
      );

    return message.reply({ embeds: [embed] });
  },
};
