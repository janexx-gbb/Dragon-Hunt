const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require('discord.js');
const {
  getUser,
  updateUser,
  adjustUserPoints,
  randInt,
} = require('../utils/database');
const { WORLDS } = require('../data/worlds');
const { CURRENCY_ICONS } = require('../data/item');
const { getXpRequiredForLevel } = require('../data/dragons');
const {
  buildNpcCombatant,
  buildPlayerCombatant,
  simulateBattle,
} = require('../utils/battleEngine');

function grantTeamXp(dragons, teamIds, xpAmount) {
  for (const id of teamIds) {
    const dragon = dragons.find((d) => d.id === id);
    if (!dragon) continue;
    dragon.xp = (dragon.xp || 0) + xpAmount;
    while ((dragon.level || 1) < 50) {
      const needed = getXpRequiredForLevel(dragon.level || 1);
      if (dragon.xp >= needed) {
        dragon.xp -= needed;
        dragon.level = (dragon.level || 1) + 1;
      } else {
        break;
      }
    }
  }
}

module.exports = {
  name: 'journey',
  aliases: ['adventure', 'world'],
  description: 'Explore worlds and battle NPC Dragon Tamers & Realm Bosses',
  async execute(message) {
    const userId = message.author.id;
    const user = getUser(userId);
    const currentWorldNum = user.world || 1;
    const worldWins = user.worldWins || 0;

    const world = WORLDS.find((w) => w.id === currentWorldNum) || WORLDS[WORLDS.length - 1];
    const teamDragons = (user.team || [])
      .map((id) => user.dragons.find((d) => d.id === id))
      .filter(Boolean);

    const bossUnlocked = worldWins >= world.winsRequired;

    const embed = new EmbedBuilder()
      .setColor(0x9b59b6)
      .setTitle(`World ${world.id}: ${world.name}`)
      .setDescription(
        `${world.description}\n\n` +
          `**Realm Progress:** ${Math.min(worldWins, world.winsRequired)}/${world.winsRequired} NPC Wins\n` +
          `**Realm Boss:** ${world.boss.name} ${bossUnlocked ? '(Unlocked!)' : `(Win ${world.winsRequired - worldWins} more NPC battles)`}\n` +
          `**Your Squad:** ${teamDragons.length}/3 dragons equipped`
      );

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('journey_npc')
        .setLabel('Battle NPC Tamer')
        .setStyle(ButtonStyle.Primary)
        .setDisabled(teamDragons.length === 0),
      new ButtonBuilder()
        .setCustomId('journey_boss')
        .setLabel(`Challenge Boss: ${world.boss.name}`)
        .setStyle(ButtonStyle.Danger)
        .setDisabled(teamDragons.length === 0 || !bossUnlocked)
    );

    const msg = await message.reply({
      content:
        teamDragons.length === 0
          ? 'Equip at least 1 dragon with `.team add <id>` before starting a journey!'
          : null,
      embeds: [embed],
      components: [row],
    });

    const collector = msg.createMessageComponentCollector({
      filter: (i) => i.user.id === userId,
      time: 45000,
      max: 1,
    });

    collector.on('collect', async (interaction) => {
      const latestUser = getUser(userId);
      const activeDragons = (latestUser.team || [])
        .map((id) => latestUser.dragons.find((d) => d.id === id))
        .filter(Boolean);

      if (activeDragons.length === 0) {
        return interaction.update({
          content: 'Your team is empty! Use `.team add <id>` first.',
          embeds: [],
          components: [],
        });
      }

      const isBoss = interaction.customId === 'journey_boss';
      const opponent = isBoss
        ? world.boss
        : world.npcs[Math.floor(Math.random() * world.npcs.length)];

      const playerTeam = activeDragons.map(buildPlayerCombatant);
      const enemyTeam = opponent.team.map(buildNpcCombatant);
      const result = simulateBattle(playerTeam, enemyTeam);

      if (result.winner === 'A') {
        let unlockedNext = false;
        const pointsGained = randInt(12, 20);

        updateUser(userId, (u) => {
          u.coins = (u.coins || 0) + opponent.rewardCoins;
          if (opponent.rewardDust) {
            u.dust = (u.dust || 0) + opponent.rewardDust;
          }
          grantTeamXp(u.dragons, u.team, opponent.rewardXp);

          if (isBoss) {
            const nextWorld = WORLDS.find((w) => w.id === (u.world || 1) + 1);
            if (nextWorld) {
              u.world = nextWorld.id;
              u.worldWins = 0;
              unlockedNext = true;
            }
          } else {
            u.worldWins = (u.worldWins || 0) + 1;
          }
          return u;
        });

        const rankUpdate = adjustUserPoints(userId, pointsGained);

        const rewardLines = [
          `+${opponent.rewardCoins} ${CURRENCY_ICONS.coins}`,
          opponent.rewardDust ? `+${opponent.rewardDust} ${CURRENCY_ICONS.dust}` : null,
          `+${opponent.rewardXp} Dragon EXP to team`,
          `+${pointsGained} Rank Points ${rankUpdate.rank.icon} (${rankUpdate.points.toLocaleString()} pts)`,
          unlockedNext ? `Unlocked **World ${(latestUser.world || 1) + 1}**!` : null,
        ]
          .filter(Boolean)
          .join(' • ');

        const winEmbed = new EmbedBuilder()
          .setColor(0x2ecc71)
          .setTitle(`Victory vs ${opponent.name}!`)
          .setDescription(
            `${result.logs.join('\n') || 'Your dragons overwhelmed the enemy squad!'}\n\n` +
              `**Rewards:** ${rewardLines}`
          );

        await interaction.update({ content: null, embeds: [winEmbed], components: [] });
      } else {
        const pointsLost = randInt(5, 11);
        const rankUpdate = adjustUserPoints(userId, -pointsLost);

        const loseEmbed = new EmbedBuilder()
          .setColor(0xe74c3c)
          .setTitle(`Defeated by ${opponent.name}...`)
          .setDescription(
            `${result.logs.join('\n') || 'Your squad was knocked out!'}\n\n` +
              `**Rank Penalty:** -${pointsLost} Rank Points ${rankUpdate.rank.icon} (${rankUpdate.points.toLocaleString()} pts)\n` +
              `Feed your dragons in \`.dragon <id>\` or recruit stronger dragons with \`.dh\`!`
          );

        await interaction.update({ content: null, embeds: [loseEmbed], components: [] });
      }
    });

    collector.on('end', (collected) => {
      if (collected.size === 0) {
        msg.edit({ components: [] }).catch(() => {});
      }
    });
  },
};
