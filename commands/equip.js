const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require('discord.js');
const { getUser, updateUser, REBIRTH_ICON } = require('../utils/database');
const { RARITIES, getScaledStats, getDragonTpsPercentage } = require('../data/dragons');
const { CURRENCY_ICONS } = require('../data/item');

const PAGE_SIZE = 10;
const RARITY_WEIGHT = {
  GOD: 6,
  EVENT: 5,
  MYTHIC: 4,
  LEGENDARY: 3,
  EPIC: 2,
  RARE: 1,
  COMMON: 0,
};

function sortByHighestTierFirst(dragons) {
  return [...(Array.isArray(dragons) ? dragons : [])].sort((a, b) => {
    const rw = (RARITY_WEIGHT[b?.rarity] ?? -1) - (RARITY_WEIGHT[a?.rarity] ?? -1);
    if (rw !== 0) return rw;
    const lvDiff = Number(b?.level || 1) - Number(a?.level || 1);
    if (lvDiff !== 0) return lvDiff;
    return Number(a?.id || 0) - Number(b?.id || 0);
  });
}

function buildEquipPickerPages(dragons, page = 0) {
  const sorted = sortByHighestTierFirst(dragons);
  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const safePage = Math.max(0, Math.min(totalPages - 1, page));
  const slice = sorted.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const lines = slice.map((d) => {
    const rarityObj = RARITIES[d.rarity] || RARITIES.COMMON;
    const scaled = getScaledStats(d);
    const tps = getDragonTpsPercentage(d);
    const shinyBadge = d.shiny ? ` ${CURRENCY_ICONS.shiny}` : '';
    const rebirths = Math.max(0, Math.min(5, Number(d.rebirths || 0)));
    const rebirthBadge = rebirths > 0 ? ` ${REBIRTH_ICON.repeat(rebirths)}` : '';

    return (
      `\`#${d.id}\` ${rarityObj.icon} ${d.icon} **${d.name}**${shinyBadge}${rebirthBadge} • **Lv.${d.level || 1}**\n` +
      `╰ *HP:* ${scaled.hp} | *ATK:* ${scaled.atk} | *DEF:* ${scaled.def} | *SPD:* ${scaled.spd} | *TPS:* ${tps}%`
    );
  });

  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle('🐉 SELECT A DRAGON TO EQUIP')
    .setDescription(
      `❌ Please specify a valid Dragon ID.\n` +
        `• **Usage:** \`.equip dragon <id>\` or \`.ed <id>\`\n` +
        `• **Order:** Highest Tier to Lowest Tier (Rarity, Level, Stats & TPS)\n\n` +
        `${lines.join('\n')}`
    )
    .setFooter({ text: `Page ${safePage + 1}/${totalPages} • Total Dragons: ${sorted.length}` });

  return { embed, page: safePage, totalPages };
}

function buildPickerRow(page, totalPages) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('eq_prev')
      .setLabel('Prev')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(page <= 0),
    new ButtonBuilder()
      .setCustomId('eq_next')
      .setLabel('Next')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(page >= totalPages - 1)
  );
}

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
      let currentPage = 0;
      const initial = buildEquipPickerPages(dragons, currentPage);
      const components = initial.totalPages > 1 ? [buildPickerRow(initial.page, initial.totalPages)] : [];

      const msg = await message.reply({
        embeds: [initial.embed],
        components,
      });

      if (initial.totalPages <= 1) return;

      const collector = msg.createMessageComponentCollector({
        filter: (i) => i.user.id === message.author.id,
        time: 90000,
      });

      collector.on('collect', async (interaction) => {
        const latestUser = getUser(message.author.id);
        const latestDragons = Array.isArray(latestUser.dragons) ? latestUser.dragons : [];

        if (interaction.customId === 'eq_prev' && currentPage > 0) {
          currentPage -= 1;
        } else if (interaction.customId === 'eq_next') {
          currentPage += 1;
        }

        const nextView = buildEquipPickerPages(latestDragons, currentPage);
        currentPage = nextView.page;

        await interaction.update({
          embeds: [nextView.embed],
          components:
            nextView.totalPages > 1 ? [buildPickerRow(nextView.page, nextView.totalPages)] : [],
        });
      });

      collector.on('end', () => {
        msg.edit({ components: [] }).catch(() => {});
      });
      return;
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
    const scaled = getScaledStats(foundDragon);
    const tps = getDragonTpsPercentage(foundDragon);
    const rebirthCount = Math.max(0, Math.min(5, Number(foundDragon.rebirths || 0)));
    const rebirthDisplay = rebirthCount > 0 ? `\n${REBIRTH_ICON.repeat(rebirthCount)}` : '';

    const embed = new EmbedBuilder()
      .setColor(rarityObj.color || 0x5865f2)
      .setTitle('✅ Dragon Equipped!')
      .setDescription(
        `${foundDragon.icon} **${foundDragon.name}** ${rarityObj.icon} (\`#${foundDragon.id}\`) • **Lvl.${foundDragon.level || 1}**${rebirthDisplay}\n` +
          `**Stats:** HP ${scaled.hp} | ATK ${scaled.atk} | DEF ${scaled.def} | SPD ${scaled.spd} | **TPS:** ${tps}%\n` +
          `This dragon is now displayed on your \`.profile\` and \`.dragon\`!`
      );

    return message.reply({ embeds: [embed] });
  },
};
