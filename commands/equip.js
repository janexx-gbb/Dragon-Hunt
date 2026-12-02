
const { EmbedBuilder } = require('discord.js');
const { getUser, updateUser, REBIRTH_ICON } = require('../utils/database');
const { RARITIES } = require('../data/dragons');

module.exports = {
  name: 'equip',
  aliases: ['ed', 'eq', 'equipdragon'],
  description: 'Equip a dragon by ID so it appears on your profile and .dragon',
  async execute(message, args) {
    const userData = getUser(message.author.id);
    const dragons = Array.isArray(userData.dragons) ? userData.dragons : [];

    if (dragons.length === 0) {
      return message.reply('❌ You do not have any dragons yet. Use `.dh` to hunt dragons!');
    }

    // Supports both: `.equip dragon 3` and `.ed 3` / `.equip 3`
    const firstArg = String(args?.[0] || '').toLowerCase();
    const rawId = firstArg === 'dragon' ? args?.[1] : args?.[0];
    const targetId = Number(rawId);

    if (!rawId || !Number.isFinite(targetId) || targetId <= 0) {
      const listPreview = dragons
        .slice(0, 10)
        .map((d) => `\`#${d.id}\` ${d.icon} **${d.name}** • Lvl.${d.level || 1}`)
        .join('\n');

      return message.reply(
        `❌ Please specify a valid Dragon ID.\n• **Usage:** \`.equip dragon <id>\` or \`.ed <id>\`\n\n**Your Dragons:**\n${listPreview}`
      );
    }

    const foundDragon = dragons.find((d) => Number(d.id) === targetId);
    if (!foundDragon) {
      return message.reply(`❌ You do not own a dragon with ID \`#${targetId}\`. Check \`.col\` to view your dragons.`);
    }

    updateUser(message.author.id, (u) => {
      u.activeDragonId = Number(foundDragon.id);
      if (!Array.isArray(u.team) || u.team.length === 0) {
        u.team = [Number(foundDragon.id)];
      } else if (!u.team.map(Number).includes(Number(foundDragon.id))) {
        u.team[0] = Number(foundDragon.id);
      }
      return u;
    });

    const rarityObj = RARITIES[foundDragon.rarity] || RARITIES.COMMON;
    const rebirthCount = Math.max(0, Math.min(5, Number(foundDragon.rebirths || 0)));
    const rebirthDisplay = rebirthCount > 0 ? `\n${REBIRTH_ICON.repeat(rebirthCount)}` : '';

    const embed = new EmbedBuilder()
      .setColor(rarityObj.color || 0x5865f2)
      .setTitle('✅ Dragon Equipped!')
      .setDescription(
        `${foundDragon.icon} **${foundDragon.name}** (\`#${foundDragon.id}\`) • **Lvl.${foundDragon.level || 1}**${rebirthDisplay}\n` +
          `This dragon is now displayed on your \`.profile\` and \`.dragon\`!`
      );

    return message.reply({ embeds: [embed] });
  },
};
