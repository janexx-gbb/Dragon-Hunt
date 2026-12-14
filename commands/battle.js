const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} = require('discord.js');
const { getUser, adjustUserPoints, randInt } = require('../utils/database');
const { buildPlayerCombatant, simulateBattle } = require('../utils/battleEngine');
const { getDragonNpcModifiers } = require('../utils/npcDragonPerks');

function applyNpcModifiersToDragon(user, dragon) {
  const mods = getDragonNpcModifiers(user, dragon);
  const cloned = { ...dragon };

  const multStat = (val, mult) => {
    if (typeof val === 'number' && Number.isFinite(val)) {
      return Math.max(1, Math.round(val * mult));
    }
    return val;
  };

  cloned.hp = multStat(cloned.hp, mods.hpMult);
  cloned.maxHp = multStat(cloned.maxHp, mods.hpMult);
  cloned.atk = multStat(cloned.atk, mods.atkMult);
  cloned.def = multStat(cloned.def, mods.defMult);

  if (cloned.baseStats && typeof cloned.baseStats === 'object') {
    cloned.baseStats = {
      ...cloned.baseStats,
      hp: multStat(cloned.baseStats.hp, mods.hpMult),
      atk: multStat(cloned.baseStats.atk, mods.atkMult),
      def: multStat(cloned.baseStats.def, mods.defMult),
    };
  }

  cloned.npcDodgePct = mods.dodgePct;
  cloned.npcReviveChancePct = mods.reviveChancePct;
  cloned.npcCritChancePct = mods.critChancePct;

  return cloned;
}

module.exports = {
  name: 'battle',
  aliases: ['duel', 'pvp'],
  description: 'Challenge another Dragon Tamer to a 3v3 dragon battle',
  async execute(message) {
    const challenger = message.author;
    const opponent = message.mentions.users.first();

    if (!opponent || opponent.bot || opponent.id === challenger.id) {
      await message.channel.send('Mention another player! Example: `.battle @friend`');
      return;
    }

    const cData = getUser(challenger.id);
    const oData = getUser(opponent.id);

    const teamA = (cData.team || [])
      .map((id) => cData.dragons.find((d) => Number(d.id) === Number(id)))
      .filter(Boolean);
    const teamB = (oData.team || [])
      .map((id) => oData.dragons.find((d) => Number(d.id) === Number(id)))
      .filter(Boolean);

    if (teamA.length === 0) {
      await message.channel.send('Set at least 1 dragon in `.team` first.');
      return;
    }
    if (teamB.length === 0) {
      await message.channel.send(`**${opponent.username}** has no \`.team\` set.`);
      return;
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
        `**${challenger.username}** (${teamA.length}) vs **${opponent.username}** (${teamB.length})\n` +
          `${opponent}, click **Accept Duel** within 30s.`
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

    const duelMsg = await message.channel.send({
      embeds: [inviteEmbed],
      components: [row],
    });

    const onWrongUserClick = async (btnInt) => {
      if (!btnInt.isMessageComponent()) return;
      if (btnInt.message?.id !== duelMsg.id) return;
      if (!['duel_accept', 'duel_decline'].includes(btnInt.customId)) return;

      const isOpp = String(btnInt.user.id) === String(opponent.id);
      const isChal = String(btnInt.user.id) === String(challenger.id);
      const ok = btnInt.customId === 'duel_accept' ? isOpp : isOpp || isChal;

      if (!ok) {
        await btnInt
          .reply({
            content: `Only **${opponent.username}** can accept this duel.`,
            ephemeral: true,
          })
          .catch(() => {});
      }
    };

    duelMsg.client?.on?.('interactionCreate', onWrongUserClick);

    const collector = duelMsg.createMessageComponentCollector({
      filter: (i) => {
        if (i.customId === 'duel_accept') {
          return String(i.user.id) === String(opponent.id);
        }
        if (i.customId === 'duel_decline') {
          return (
            String(i.user.id) === String(opponent.id) ||
            String(i.user.id) === String(challenger.id)
          );
        }
        return false;
      },
      time: 30000,
    });

    let resolved = false;

    collector.on('collect', async (interaction) => {
      if (resolved) return;
      resolved = true;
      collector.stop('resolved');
      duelMsg.client?.off?.('interactionCreate', onWrongUserClick);

      if (interaction.customId === 'duel_decline') {
        await interaction.update({
          content: `**${interaction.user.username}** declined the duel.`,
          embeds: [],
          components: [],
        });
        return;
      }

      const boostedTeamA = teamA.map((d) => applyNpcModifiersToDragon(cData, d));
      const boostedTeamB = teamB.map((d) => applyNpcModifiersToDragon(oData, d));

      const result = simulateBattle(
        boostedTeamA.map(buildPlayerCombatant),
        boostedTeamB.map(buildPlayerCombatant)
      );

      const winnerUser = result.winner === 'A' ? challenger : opponent;
      const loserUser = result.winner === 'A' ? opponent : challenger;

      const ptsWin = randInt(35, 40);
      const ptsLose = randInt(10, 16);

      const winRank = adjustUserPoints(winnerUser.id, ptsWin);
      const loseRank = adjustUserPoints(loserUser.id, -ptsLose);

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
            (result.logs.join('\n') || 'An intense clash of dragons!')
        )
        .addFields(
          {
            name: winnerUser.username,
            value: `+${ptsWin} Points ${winRank.rank.icon} (${winRank.points.toLocaleString()} pts)`,
            inline: true,
          },
          {
            name: loserUser.username,
            value: `-${ptsLose} Points ${loseRank.rank.icon} (${loseRank.points.toLocaleString()} pts)`,
            inline: true,
          }
        );

      await interaction.update({ embeds: [resultEmbed], components: [] });
    });

    collector.on('end', (_collected, reason) => {
      duelMsg.client?.off?.('interactionCreate', onWrongUserClick);
      if (!resolved && reason !== 'resolved') {
        duelMsg
          .edit({ content: 'Duel challenge expired.', embeds: [], components: [] })
          .catch(() => {});
      }
    });
  },
};