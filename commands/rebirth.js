const { EmbedBuilder } = require('discord.js');
const {
  getUser,
  updateUser,
  MAX_DRAGON_REBIRTHS,
  REBIRTH_ICON,
} = require('../utils/database');
const { RARITIES, getScaledStats } = require('../data/dragons');

const MAX_DRAGON_LEVEL = 50;

module.exports = {
  name: 'rebirth',
  aliases: ['reb', 'drebirth'],
  description: 'Rebirth a max-level dragon for +30% additional stats per rebirth',
  async execute(message, args) {
    const userId = message.author.id;
    const user = getUser(userId);

    if (!user.dragons || user.dragons.length === 0) {
      return message.reply('You do not own any dragons yet.');
    }

    const rawId = args[0]?.replace('#', '');
    const targetId = rawId
      ? parseInt(rawId, 10)
      : Number(user.activeDragonId || user.dragons[0]?.id);

    const dragon = user.dragons.find((d) => d.id === targetId);
    if (!dragon) {
      return message.reply(`Dragon with ID \`#${targetId}\` was not found.`);
    }

    const currentRebirths = Number(dragon.rebirths || 0);
    if (currentRebirths >= MAX_DRAGON_REBIRTHS) {
      return message.reply(
        `**${dragon.name}** (\`#${dragon.id}\`) has already reached the maximum **${MAX_DRAGON_REBIRTHS}** rebirths!`
      );
    }

    if (Number(dragon.level || 1) < MAX_DRAGON_LEVEL) {
      return message.reply(
        `**${dragon.name}** (\`#${dragon.id}\`) must reach **Level ${MAX_DRAGON_LEVEL}** before rebirthing! (Current: Lv.${dragon.level || 1})`
      );
    }

    let updatedDragon = null;
    updateUser(userId, (u) => {
      const idx = u.dragons.findIndex((d) => d.id === targetId);
      if (idx === -1) return u;

      const nextRebirths = Math.min(MAX_DRAGON_REBIRTHS, Number(u.dragons[idx].rebirths || 0) + 1);
      u.dragons[idx] = {
        ...u.dragons[idx],
        rebirths: nextRebirths,
        level: 1,
        xp: 0,
      };
      updatedDragon = u.dragons[idx];
      return u;
    });

    if (!updatedDragon) {
      return message.reply('Failed to rebirth dragon.');
    }

    const rarityInfo = RARITIES[updatedDragon.rarity] || RARITIES.COMMON;
    const scaled = getScaledStats(updatedDragon);
    const totalRebirthBonusPct = Number(updatedDragon.rebirths || 0) * 30;

    const embed = new EmbedBuilder()
      .setColor(rarityInfo.color)
      .setTitle(`${REBIRTH_ICON} Dragon Rebirth Complete!`)
      .setDescription(
        `**${updatedDragon.name}** (\`#${updatedDragon.id}\`) reset to **Level 1**!\n` +
          `Rebirths: ${REBIRTH_ICON.repeat(updatedDragon.rebirths)} (**+${totalRebirthBonusPct}%** stats)\n` +
          `Stats: HP **${scaled.hp}** | ATK **${scaled.atk}** | DEF **${scaled.def}** | SPD **${scaled.spd}**`
      );

    return message.reply({ embeds: [embed] });
  },
};
