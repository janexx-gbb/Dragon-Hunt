
const { EmbedBuilder } = require('discord.js');
const { getUser, updateUser } = require('../utils/database');
const { CURRENCY_ICONS } = require('../data/item');

function rollDustReward() {
  return Math.floor(Math.random() * 51) + 50; // 50 to 100 Dust
}

module.exports = {
  name: 'dragonrelease',
  aliases: ['dr', 'release'],
  description: 'Release duplicate dragons for 50-100 Dust each',
  async execute(message, args) {
    const userId = message.author.id;
    const user = getUser(userId);
    const target = args[0]?.toLowerCase();

    if (!target) {
      return message.reply(
        `Usage: \`.dr <dragon_id>\` to release a duplicate dragon, or \`.dr dupes\` to release all unequipped duplicates for **50–100** ${CURRENCY_ICONS.dust} each.`
      );
    }

    // Release all unequipped duplicate dragons (keeps 1 of each species + anything in active team)
    if (target === 'dupes' || target === 'all') {
      const seenSpecies = new Set();
      const keptDragons = [];
      let releasedCount = 0;
      let totalDust = 0;

      // Sort by level descending so highest-level copy is always kept
      const sorted = [...user.dragons].sort((a, b) => (b.level || 1) - (a.level || 1));

      for (const dragon of sorted) {
        const isOnTeam = (user.team || []).includes(dragon.id);
        if (isOnTeam || !seenSpecies.has(dragon.speciesId)) {
          seenSpecies.add(dragon.speciesId);
          keptDragons.push(dragon);
        } else {
          releasedCount += 1;
          totalDust += rollDustReward();
        }
      }

      if (releasedCount === 0) {
        return message.reply('You have no unequipped duplicate dragons to release!');
      }

      // Restore ID order for remaining dragons
      keptDragons.sort((a, b) => a.id - b.id);

      updateUser(userId, (u) => {
        u.dragons = keptDragons;
        u.dust = (u.dust || 0) + totalDust;
        return u;
      });

      const embed = new EmbedBuilder()
        .setColor(0x9b59b6)
        .setTitle('Duplicate Dragons Released!')
        .setDescription(
          `Released **${releasedCount}** duplicate dragon(s) and gained **+${totalDust.toLocaleString()}** ${CURRENCY_ICONS.dust}!`
        );

      return message.reply({ embeds: [embed] });
    }

    // Release a specific dragon by ID (must have at least 2 of that species)
    const dragonId = parseInt(target.replace('#', ''), 10);
    if (Number.isNaN(dragonId)) {
      return message.reply('Please enter a valid Dragon ID (example: `.dr 3`) or `.dr dupes`.');
    }

    const dragon = user.dragons.find((d) => d.id === dragonId);
    if (!dragon) {
      return message.reply(`No dragon found with ID \`#${dragonId}\`.`);
    }

    if ((user.team || []).includes(dragon.id)) {
      return message.reply(`Dragon \`#${dragon.id}\` (**${dragon.name}**) is in your active team! Remove it from \`.team\` first.`);
    }

    const sameSpeciesCount = user.dragons.filter((d) => d.speciesId === dragon.speciesId).length;
    if (sameSpeciesCount <= 1) {
      return message.reply(
        `You only own **1** **${dragon.name}**—only duplicate dragons can be released for Dust!`
      );
    }

    const dustGained = rollDustReward();

    updateUser(userId, (u) => {
      u.dragons = u.dragons.filter((d) => d.id !== dragon.id);
      u.dust = (u.dust || 0) + dustGained;
      return u;
    });

    const embed = new EmbedBuilder()
      .setColor(0x9b59b6)
      .setTitle('Dragon Released!')
      .setDescription(
        `You released duplicate **${dragon.name}** ${dragon.icon} (\`#${dragon.id}\`) and received **+${dustGained}** ${CURRENCY_ICONS.dust}!`
      );

    await message.reply({ embeds: [embed] });
  },
};
