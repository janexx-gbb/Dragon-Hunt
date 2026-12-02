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
      return message.channel.send('Mention another player to battle! Example: `.battle @friend`');
    }

    const challengerData = getUser(challenger.id);
    const opponentData = getUser(opponent.id);

    const teamA = (challengerData.team || [])
      .map((id) => challengerData.dragons.find((d) => Number(d.id) === Number(id)))
      .filter(Boolean);
    const teamB = (opponentData.team || [])
      .map((id) => opponentData.dragons.find((d) => Number(d.id) === Number(id)))
      .filter(Boolean);

    if (teamA.length === 0) {
      return message.channel.send('You need at least 1 dragon in your `.team` before battling!');
    }
    if (teamB.length === 0) {
      return message.channel.send(`**${opponent.username}** hasn't set up their \`.team\` yet!`);
    }

    const inviteEmbed = new EmbedBuilder()
      .setColor(0xe67e22)
      .setAuthor({
        name: `${challenger.username} • Duel Challenge`,
        iconURL: challenger.displayAvatarURL({ size: 128 }),
        url: null,
      })
      .setTitle('Dragon Tamer Duel Challenge!')
      .setDescription(
        `**${challenger.username}** (${teamA.length} dragons) challenged **${opponent.username}** (${teamB.length} dragons)!\n` +
          `${opponent}, click **Accept Duel** within 30 seconds to begin.`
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

    const duelMsg = await message.channel.send({ embeds: [inviteEmbed], components: [row] });

    const collector = duelMsg.createMessageComponentCollector({
      filter: (i) => {
        if (i.customId === 'duel_accept') {
          return String(i.user.id) === String(opponent.id);
        }
        if (i.customId === 'duel_decline') {
          return String(i.user.id) === String(opponent.id) || String(i.user.id) === String(challenger.id);
        }
        return false;
      },
      time: 30000,
    });

    duelMsg.client?.on?.('interactionCreate', async (btnInt) => {
      if (!btnInt.isMessageComponent()) return;
      if (btnInt.message?.id !== duelMsg.id) return;
      if (btnInt.customId !== 'duel_accept' && btnInt.customId !== 'duel_decline') return;

      const allowed =
        btnInt.customId === 'duel_accept'
          ? String(btnInt.user.id) === String(opponent.id)
          : String(btnInt.user.id) === String(opponent.id) ||
            String(btnInt.user.id) === String(challenger.id);

      if (!allowed) {
        await btnInt
          .reply({
            content: `Only **${opponent.username}** can accept this duel challenge.`,
            ephemeral: true,
          })
          .catch(() => {});
      }
    });

    let resolved = false;

    collector.on('collect', async (interaction) => {
      if (resolved) return;
      resolved = true;
      collector.stop('resolved');

      if (interaction.customId === 'duel_decline') {
        return interaction.update({
          content: `**${interaction.user.username}** declined the duel.`,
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
        .setAuthor({
          name: `${winnerUser.username} • Victory`,
          iconURL: winnerUser.displayAvatarURL({ size: 128 }),
          url: null,
        })
        .setTitle(`${winnerUser.username} Wins the Dragon Duel!`)
        .setDescription(
          `**${challenger.username}** vs **${opponent.username}**\n\n` +
            `${result.logs.join('\n') || 'An intense clash of dragons!'}\n\n` +
            `**${winnerUser.username}:** +${pointsWon} Points ${winnerRank.rank.icon} (${winnerRank.points.toLocaleString()} pts)\n` +
            `**${loserUser.username}:** -${pointsLost} Points ${loserRank.rank.icon} (${loserRank.points.toLocaleString()} pts)`
        );

      await interaction.update({ embeds: [resultEmbed], components: [] });
    });

    collector.on('end', (_collected, reason) => {
      if (!resolved && reason !== 'resolved') {
        duelMsg.edit({ content: 'Duel challenge expired.', embeds: [], components: [] }).catch(() => {});
      }
    });
  },
};
