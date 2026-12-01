const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require('discord.js');
const {
  getUser,
  adjustUserPoints,
  randInt,
} = require('../utils/database');
const { buildPlayerCombatant, simulateBattle } = require('../utils/battleEngine');

module.exports = {
  name: 'battle',
  aliases: ['duel', 'pvp'],
  description: 'Challenge another Dragon Tamer to a 3v3 dragon battle',
  async execute(message) {
    const challenger = message.author;
    const opponent = message.mentions.users.first();

    if (!opponent || opponent.bot || opponent.id === challenger.id) {
      return message.reply('Mention another player to battle! Example: `.battle @friend`');
    }

    const challengerData = getUser(challenger.id);
    const opponentData = getUser(opponent.id);

    const teamA = (challengerData.team || [])
      .map((id) => challengerData.dragons.find((d) => d.id === id))
      .filter(Boolean);
    const teamB = (opponentData.team || [])
      .map((id) => opponentData.dragons.find((d) => d.id === id))
      .filter(Boolean);

    if (teamA.length === 0) {
      return message.reply('You need at least 1 dragon in your `.team` before battling!');
    }
    if (teamB.length === 0) {
      return message.reply(`**${opponent.username}** hasn't set up their \`.team\` yet!`);
    }

    const inviteEmbed = new EmbedBuilder()
      .setColor(0xe67e22)
      .setTitle('Dragon Tamer Duel Challenge!')
      .setDescription(
        `**${challenger.username}** (${teamA.length} dragons) challenged **${opponent.username}** (${teamB.length} dragons)!\n` +
          `${opponent}, click **Accept** within 30 seconds to begin.`
      );

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('duel_accept')
        .setLabel('Accept Duel')
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId('duel_decline')
        .setLabel('Decline')
        .setStyle(ButtonStyle.Danger)
    );

    const duelMsg = await message.reply({ embeds: [inviteEmbed], components: [row] });

    const collector = duelMsg.createMessageComponentCollector({
      filter: (i) => i.user.id === opponent.id,
      time: 30000,
      max: 1,
    });

    collector.on('collect', async (interaction) => {
      if (interaction.customId === 'duel_decline') {
        return interaction.update({
          content: `**${opponent.username}** declined the duel.`,
          embeds: [],
          components: [],
        });
      }

      const combatantsA = teamA.map(buildPlayerCombatant);
      const combatantsB = teamB.map(buildPlayerCombatant);
      const result = simulateBattle(combatantsA, combatantsB);

      const winnerUser = result.winner === 'A' ? challenger : opponent;
      const loserUser = result.winner === 'A' ? opponent : challenger;

      const pointsWon = randInt(35, 40);
      const pointsLost = randInt(10, 16);

      const winnerRank = adjustUserPoints(winnerUser.id, pointsWon);
      const loserRank = adjustUserPoints(loserUser.id, -pointsLost);

      const resultEmbed = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle(`${winnerUser.username} Wins the Dragon Duel!`)
        .setDescription(
          `**${challenger.username}** vs **${opponent.username}**\n\n` +
            `${result.logs.join('\n') || 'An intense clash of dragons!'}\n\n` +
            `**${winnerUser.username}:** +${pointsWon} Points ${winnerRank.rank.icon} (${winnerRank.points.toLocaleString()} pts)\n` +
            `**${loserUser.username}:** -${pointsLost} Points ${loserRank.rank.icon} (${loserRank.points.toLocaleString()} pts)`
        );

      await interaction.update({ embeds: [resultEmbed], components: [] });
    });

    collector.on('end', (collected) => {
      if (collected.size === 0) {
        duelMsg.edit({ content: 'Duel challenge expired.', embeds: [], components: [] }).catch(() => {});
      }
    });
  },
};
