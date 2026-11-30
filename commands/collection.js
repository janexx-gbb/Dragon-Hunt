
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require('discord.js');
const { getUser } = require('../utils/database');
const { RARITIES } = require('../data/dragons');
const { CURRENCY_ICONS } = require('../data/item');

const PAGE_SIZE = 10;

function buildCollectionPages(username, dragons) {
  if (!dragons || dragons.length === 0) {
    return [
      new EmbedBuilder()
        .setColor(0x95a5a6)
        .setTitle(`${username}'s Dragon Collection`)
        .setDescription(
          `You haven't sealed any dragons yet!\n` +
            `Use \`.dragonhunt\` or \`.dh\` to find wild dragons and seal them with a Talisman.`
        ),
    ];
  }

  const totalPages = Math.ceil(dragons.length / PAGE_SIZE);
  const pages = [];

  for (let p = 0; p < totalPages; p += 1) {
    const slice = dragons.slice(p * PAGE_SIZE, (p + 1) * PAGE_SIZE);
    const lines = slice.map((d) => {
      const rarityInfo = RARITIES[d.rarity] || RARITIES.COMMON;
      const shinyBadge = d.shiny ? ` ${CURRENCY_ICONS.shiny}` : '';
      const rebirthBadge = d.rebirths > 0 ? ` ${CURRENCY_ICONS.rebirthStar.repeat(Math.min(d.rebirths, 5))}` : '';
      return `\`#${d.id}\` ${rarityInfo.icon} ${d.icon} **${d.name}**${shinyBadge}${rebirthBadge} • Lv.${d.level || 1}`;
    });

    const embed = new EmbedBuilder()
      .setColor(0x3498db)
      .setTitle(`${username}'s Dragon Collection`)
      .setDescription(
        `Total Dragons: **${dragons.length}** | Inspect any dragon with \`.dragon <id>\`\n\n` +
          lines.join('\n')
      )
      .setFooter({ text: `Page ${p + 1}/${totalPages}` });

    pages.push(embed);
  }

  return pages;
}

module.exports = {
  name: 'collection',
  aliases: ['dragons', 'box', 'zoo'],
  description: 'View all captured dragons in your collection',
  async execute(message) {
    const user = getUser(message.author.id);
    const pages = buildCollectionPages(message.author.username, user.dragons);
    let page = 0;

    if (pages.length === 1) {
      return message.reply({ embeds: [pages[0]] });
    }

    const getRow = (idx) =>
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('col_prev')
          .setLabel('Previous')
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(idx === 0),
        new ButtonBuilder()
          .setCustomId('col_next')
          .setLabel('Next')
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(idx === pages.length - 1)
      );

    const msg = await message.reply({
      embeds: [pages[page]],
      components: [getRow(page)],
    });

    const collector = msg.createMessageComponentCollector({
      filter: (i) => i.user.id === message.author.id,
      time: 60000,
    });

    collector.on('collect', async (interaction) => {
      if (interaction.customId === 'col_prev' && page > 0) page -= 1;
      else if (interaction.customId === 'col_next' && page < pages.length - 1) page += 1;

      await interaction.update({
        embeds: [pages[page]],
        components: [getRow(page)],
      });
    });

    collector.on('end', () => {
      msg.edit({ components: [] }).catch(() => {});
    });
  },
};
