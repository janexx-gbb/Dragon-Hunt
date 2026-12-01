
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require('discord.js');
const { TALISMANS, TALISMAN_ORDER } = require('../data/talismans');
const { FOODS, CURRENCY_ICONS } = require('../data/item');

function buildShopPages() {
  const page1 = new EmbedBuilder()
    .setColor(0xf1c40f)
    .setTitle('Dragon Tamer Shop')
    .setDescription(
      `Use \`.buy <item name> [amount]\` to purchase items.\n` +
        `Example: \`.buy common 3\` or \`.buy apple 5\`\n\n` +
        `==========================\n` +
        `**Talismans**\n\n` +
        `${TALISMANS.common.icon} Common Talisman : 50 ${CURRENCY_ICONS.coins}\n` +
        `${TALISMANS.rare.icon} Rare Talisman: 150 ${CURRENCY_ICONS.coins}\n` +
        `${TALISMANS.epic.icon} Epic Talisman : 350 ${CURRENCY_ICONS.coins}\n` +
        `${TALISMANS.master.icon} Master Talisman : 650 ${CURRENCY_ICONS.coins}\n` +
        `${TALISMANS.exotic.icon} Exotic Talisman : 1,500 ${CURRENCY_ICONS.coins}\n\n` +
        `======================{\n` +
        `**Food**\n\n` +
        `${FOODS.apple.icon} Apple : 25 ${CURRENCY_ICONS.coins}\n` +
        `${FOODS.bread.icon} Bread : 40 ${CURRENCY_ICONS.coins}`
    )
    .setFooter({ text: 'Page 1/2 • Shop Items' });

  const talismanDetails = TALISMAN_ORDER.map((key) => {
    const t = TALISMANS[key];
    return `${t.icon} **${t.name}** — ${t.description}`;
  }).join('\n');

  const page2 = new EmbedBuilder()
    .setColor(0x9b59b6)
    .setTitle('Talisman Abilities & Food Info')
    .setDescription(
      `**Talisman Luck & Pity**\n` +
        `${talismanDetails}\n\n` +
        `**Food XP Values**\n` +
        `${FOODS.apple.icon} **Apple** — +${FOODS.apple.xpGain} Dragon XP\n` +
        `${FOODS.bread.icon} **Bread** — +${FOODS.bread.xpGain} Dragon XP\n` +
        `${FOODS.golden_apple.icon} **Golden Apple** — +${FOODS.golden_apple.xpGain.toLocaleString()} Dragon XP *(Treasure Drop)*\n` +
        `${FOODS.rainbow_apple.icon} **Rainbow Apple** — +${FOODS.rainbow_apple.xpGain.toLocaleString()} Dragon XP *(Treasure Drop)*`
    )
    .setFooter({ text: 'Page 2/2 • Item Effects' });

  return [page1, page2];
}

module.exports = {
  name: 'shop',
  aliases: ['store', 'market'],
  description: 'Browse Talismans and Dragon Food',
  async execute(message) {
    const pages = buildShopPages();
    let pageIndex = 0;

    const getRow = (idx) =>
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('shop_prev')
          .setLabel('Previous')
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(idx === 0),
        new ButtonBuilder()
          .setCustomId('shop_next')
          .setLabel('Next')
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(idx === pages.length - 1)
      );

    const shopMsg = await message.reply({
      embeds: [pages[pageIndex]],
      components: [getRow(pageIndex)],
    });

    const collector = shopMsg.createMessageComponentCollector({
      filter: (i) => i.user.id === message.author.id,
      time: 60000,
    });

    collector.on('collect', async (interaction) => {
      if (interaction.customId === 'shop_prev' && pageIndex > 0) {
        pageIndex -= 1;
      } else if (interaction.customId === 'shop_next' && pageIndex < pages.length - 1) {
        pageIndex += 1;
      }

      await interaction.update({
        embeds: [pages[pageIndex]],
        components: [getRow(pageIndex)],
      });
    });

    collector.on('end', () => {
      shopMsg.edit({ components: [] }).catch(() => {});
    });
  },
};
