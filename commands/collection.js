const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require('discord.js');
const { getUser, REBIRTH_ICON } = require('../utils/database');
const { RARITIES } = require('../data/dragons');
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
const RARITY_FILTERS = ['ALL', 'GOD', 'EVENT', 'MYTHIC', 'LEGENDARY', 'EPIC', 'RARE', 'COMMON'];

function getRarityFilterLabel(filterKey) {
  if (!filterKey || filterKey === 'ALL') return 'All';
  const labels = {
    GOD: 'God',
    EVENT: 'Event',
    MYTHIC: 'Mythic',
    LEGENDARY: 'Legendary',
    EPIC: 'Epic',
    RARE: 'Rare',
    COMMON: 'Common',
  };
  return labels[filterKey] || filterKey;
}

function filterDragonsByRarity(dragons, filterKey = 'ALL') {
  const list = Array.isArray(dragons) ? dragons : [];
  if (!filterKey || filterKey === 'ALL') return list;
  return list.filter((d) => String(d?.rarity || 'COMMON').toUpperCase() === filterKey);
}

function sortDragonsList(dragons, mode = 'id') {
  const list = Array.isArray(dragons) ? [...dragons] : [];
  if (mode === 'alpha') {
    return list.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
  }
  if (mode === 'rarity') {
    return list.sort((a, b) => {
      const rw = (RARITY_WEIGHT[b.rarity] ?? -1) - (RARITY_WEIGHT[a.rarity] ?? -1);
      if (rw !== 0) return rw;
      return Number(a.id || 0) - Number(b.id || 0);
    });
  }
  return list.sort((a, b) => Number(a.id || 0) - Number(b.id || 0));
}

function buildCollectionPages(username, dragons, sortMode = 'id', rarityFilter = 'ALL') {
  const filtered = filterDragonsByRarity(dragons, rarityFilter);
  const sorted = sortDragonsList(filtered, sortMode);
  const filterLabel = getRarityFilterLabel(rarityFilter);

  if (sorted.length === 0) {
    return [
      new EmbedBuilder()
        .setColor(0x95a5a6)
        .setTitle(`${username}'s Dragon Collection`)
        .setDescription(
          rarityFilter && rarityFilter !== 'ALL'
            ? `No **${filterLabel}** dragons found in this collection.`
            : `You haven't sealed any dragons yet!\n` +
                `Use \`.dragonhunt\` or \`.dh\` to find wild dragons and seal them with a Talisman.`
        )
        .setFooter({ text: `Filter: ${filterLabel}` }),
    ];
  }

  const totalPages = Math.ceil(sorted.length / PAGE_SIZE);
  const pages = [];
  const sortLabel =
    sortMode === 'alpha' ? 'Alphabetical' : sortMode === 'rarity' ? 'Rarity' : 'ID';

  for (let p = 0; p < totalPages; p += 1) {
    const slice = sorted.slice(p * PAGE_SIZE, (p + 1) * PAGE_SIZE);
    const lines = slice.map((d) => {
      const rarityInfo = RARITIES[d.rarity] || RARITIES.COMMON;
      const shinyBadge = d.shiny ? ` ${CURRENCY_ICONS.shiny}` : '';
      const rebirths = Math.max(0, Math.min(5, Number(d.rebirths || 0)));
      const rebirthBadge = rebirths > 0 ? ` ${REBIRTH_ICON.repeat(rebirths)}` : '';
      return `\`#${d.id}\` ${rarityInfo.icon} ${d.icon} **${d.name}**${shinyBadge}${rebirthBadge} • Lv.${d.level || 1}`;
    });

    const embed = new EmbedBuilder()
      .setColor(0x3498db)
      .setTitle(`${username}'s Dragon Collection`)
      .setDescription(
        `Total Dragons: **${sorted.length}** | Filter: **${filterLabel}** | Sort: **${sortLabel}** | Inspect any dragon with \`.dragon <id>\`\n\n` +
          lines.join('\n')
      )
      .setFooter({ text: `Page ${p + 1}/${totalPages} • Filter: ${filterLabel} • Order: ${sortLabel}` });

    pages.push(embed);
  }

  return pages;
}

module.exports = {
  name: 'collection',
  aliases: ['dragons', 'box', 'zoo'],
  description: 'View all captured dragons in your collection',
  async execute(message) {
    const targetUser = message.mentions.users.first() || message.author;
    const user = getUser(targetUser.id);
    let sortMode = 'id';
    let rarityFilter = 'ALL';
    let page = 0;

    let pages = buildCollectionPages(targetUser.username, user.dragons, sortMode, rarityFilter);

    const nextSortMode = (current) => {
      if (current === 'id') return 'alpha';
      if (current === 'alpha') return 'rarity';
      return 'id';
    };

    const nextRarityFilter = (current) => {
      const idx = RARITY_FILTERS.indexOf(current);
      return RARITY_FILTERS[(idx + 1) % RARITY_FILTERS.length];
    };

    const getSortButtonLabel = (current) => {
      if (current === 'id') return 'Sort: A-Z';
      if (current === 'alpha') return 'Sort: Rarity';
      return 'Sort: ID';
    };

    const getFilterButtonLabel = (current) => `Filter: ${getRarityFilterLabel(current)}`;

    const getRow = (idx, mode, filterKey, pageCount) => {
      const buttons = [];
      if (pageCount > 1) {
        buttons.push(
          new ButtonBuilder()
            .setCustomId('col_prev')
            .setLabel('Prev')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(idx <= 0),
          new ButtonBuilder()
            .setCustomId('col_next')
            .setLabel('Next')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(idx >= pageCount - 1)
        );
      }
      buttons.push(
        new ButtonBuilder()
          .setCustomId('col_filter')
          .setLabel(getFilterButtonLabel(filterKey))
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId('col_sort')
          .setLabel(getSortButtonLabel(mode))
          .setStyle(ButtonStyle.Primary)
      );
      return new ActionRowBuilder().addComponents(buttons);
    };

    const msg = await message.reply({
      embeds: [pages[page]],
      components: [getRow(page, sortMode, rarityFilter, pages.length)],
    });

    const collector = msg.createMessageComponentCollector({
      filter: (i) => i.user.id === message.author.id,
      time: 90000,
    });

    collector.on('collect', async (interaction) => {
      if (interaction.customId === 'col_prev' && page > 0) {
        page -= 1;
      } else if (interaction.customId === 'col_next' && page < pages.length - 1) {
        page += 1;
      } else if (interaction.customId === 'col_filter') {
        rarityFilter = nextRarityFilter(rarityFilter);
        page = 0;
        const freshUser = getUser(targetUser.id);
        pages = buildCollectionPages(targetUser.username, freshUser.dragons, sortMode, rarityFilter);
      } else if (interaction.customId === 'col_sort') {
        sortMode = nextSortMode(sortMode);
        page = 0;
        const freshUser = getUser(targetUser.id);
        pages = buildCollectionPages(targetUser.username, freshUser.dragons, sortMode, rarityFilter);
      }

      await interaction.update({
        embeds: [pages[page]],
        components: [getRow(page, sortMode, rarityFilter, pages.length)],
      });
    });

    collector.on('end', () => {
      msg.edit({ components: [] }).catch(() => {});
    });
  },
};