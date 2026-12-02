const { EmbedBuilder } = require('discord.js');
const { getUser, updateUser } = require('../utils/database');
const { RARITIES, getScaledStats } = require('../data/dragons');

function normalizeTeamIds(team) {
  if (!Array.isArray(team)) return [];
  return team
    .map((id) => Number(id))
    .filter((id) => Number.isFinite(id) && id > 0);
}

module.exports = {
  name: 'team',
  aliases: ['squad', 'party'],
  description: 'Manage your active 3-dragon battle team',
  async execute(message, args) {
    const userId = message.author.id;
    const user = getUser(userId);
    const currentTeam = normalizeTeamIds(user.team);
    const dragons = Array.isArray(user.dragons) ? user.dragons : [];
    const action = args[0]?.toLowerCase();

    if (action === 'add' || action === 'equip') {
      const dragonId = parseInt(args[1]?.replace('#', ''), 10);
      if (Number.isNaN(dragonId)) {
        return message.reply('Usage: `.team add <dragon_id>`');
      }

      const dragon = dragons.find((d) => Number(d.id) === dragonId);
      if (!dragon) {
        return message.reply(`No dragon found with ID \`#${dragonId}\`.`);
      }

      if (currentTeam.includes(dragonId)) {
        return message.reply(`**${dragon.name}** (\`#${dragonId}\`) is already in your team!`);
      }

      if (currentTeam.length >= 3) {
        return message.reply('Your team is full (max **3** dragons)! Use `.team remove <id>` first.');
      }

      updateUser(userId, (u) => {
        const nextTeam = normalizeTeamIds(u.team);
        if (!nextTeam.includes(dragonId) && nextTeam.length < 3) {
          nextTeam.push(dragonId);
        }
        u.team = nextTeam;
        return u;
      });

      return message.reply(`Added **${dragon.name}** ${dragon.icon} (\`#${dragonId}\`) to your active team!`);
    }

    if (action === 'remove' || action === 'unequip') {
      const dragonId = parseInt(args[1]?.replace('#', ''), 10);
      if (Number.isNaN(dragonId) || !currentTeam.includes(dragonId)) {
        return message.reply('That dragon ID is not currently in your team.');
      }

      updateUser(userId, (u) => {
        u.team = normalizeTeamIds(u.team).filter((id) => id !== dragonId);
        return u;
      });

      return message.reply(`Removed dragon \`#${dragonId}\` from your team.`);
    }

    if (action === 'clear') {
      updateUser(userId, (u) => {
        u.team = [];
        return u;
      });
      return message.reply('Cleared your active battle team.');
    }

    // View active team
    const teamDragons = currentTeam
      .map((id) => dragons.find((d) => Number(d.id) === id))
      .filter(Boolean);

    const lines =
      teamDragons.length > 0
        ? teamDragons.map((d, idx) => {
            const rarityInfo = RARITIES[d.rarity] || RARITIES.COMMON;
            const stats = getScaledStats(d);
            return (
              `**Slot ${idx + 1}:** \`#${d.id}\` ${rarityInfo.icon} ${d.icon} **${d.name}** (Lv.${d.level || 1})\n` +
              `└ HP: ${stats.hp} | ATK: ${stats.atk} | DEF: ${stats.def} | SPD: ${stats.spd}`
            );
          })
        : ['*No dragons equipped yet! Use `.team add <id>` to add up to 3 dragons.*'];

    const embed = new EmbedBuilder()
      .setColor(0x3498db)
      .setTitle(`${message.author.username}'s Battle Squad (${teamDragons.length}/3)`)
      .setDescription(
        `${lines.join('\n\n')}\n\n` +
          `**Commands:** \`.team add <id>\` • \`.team remove <id>\` • \`.team clear\``
      );

    await message.reply({ embeds: [embed] });
  },
};
