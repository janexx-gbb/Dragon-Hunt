const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require('discord.js');
const { TALISMANS, TALISMAN_ORDER } = require('../data/talismans');
const { FOODS, CURRENCY_ICONS } = require('../data/item');
const { ITEMS_AND_POTIONS } = require('../data/npcs');
const { syncUserActivityAndMps } = require('../utils/database');
const { formatMoneySuffix } = require('../utils/moneyFormat');

const EXCHANGE_CATEGORIES = {
  currency: {
    key: 'currency',
    label: 'Currency Category',
    emoji: '🪙',
    color: 0xf1c40f,
    entries: [
      {
        id: 'dragon_trait',
        icon: ITEMS_AND_POTIONS.dragon_trait.icon,
        name: 'Dragon Trait',
        rateText: '1 Dragon Trait per 100Sp',
        buyHint: '.buy dragon trait [qty]',
      },
      {
        id: 'mutation_trait',
        icon: ITEMS_AND_POTIONS.mutation_trait.icon,
        name: 'Mutation Trait',
        rateText: '1 Mutation Trait per 100Sp',
        buyHint: '.buy mutation trait [qty]',
      },
      {
        id: 'dragon_coins',
        icon: CURRENCY_ICONS.coins,
        name: 'Dragon Coins',
        rateText: '1 Dragon Coins per 100Sp',
        buyHint: '.buy dragon coins [qty]',
      },
    ],
  },
  item: {
    key: 'item',
    label: 'Item Category',
    emoji: '🍎',
    color: 0xe67e22,
    entries: [
      {
        id: 'rainbow_apple',
        icon: ITEMS_AND_POTIONS.rainbow_apple.icon,
        name: 'Rainbow Apple',
        rateText: '1 Rainbow Apple per 100Dc',
        buyHint: '.buy rainbow apple [qty]',
      },
      {
        id: 'devil_apple',
        icon: ITEMS_AND_POTIONS.devil_apple.icon,
        name: 'Devil Apple',
        rateText: '1 Devil Apple per 500Dc',
        buyHint: '.buy devil apple [qty]',
      },
      {
        id: 'mutation_charm',
        icon: ITEMS_AND_POTIONS.mutation_charm.icon,
        name: 'Mutation Charm',
        rateText: '1 Mutation Charm per 1Udc',
        buyHint: '.buy mutation charm [qty]',
      },
    ],
  },
  potion: {
    key: 'potion',
    label: 'Potion Category',
    emoji: '🧪',
    color: 0x9b59b6,
    entries: [
      {
        id: 'damage_potion',
        icon: ITEMS_AND_POTIONS.damage_potion.icon,
        name: 'x2 Damage Potion 30Min',
        rateText: '1 Potion per 100Sx',
        buyHint: '.buy damage potion [qty]',
      },
      {
        id: 'luck_potion',
        icon: ITEMS_AND_POTIONS.luck_potion.icon,
        name: 'x2 Luck Potion 30Min',
        rateText: '1 Potion per 100Sx',
        buyHint: '.buy luck potion [qty]',
      },
      {
        id: 'coin_potion',
        icon: ITEMS_AND_POTIONS.coin_potion.icon,
        name: 'x2 Cash Potion 30Min',
        rateText: '1 Potion per 100Sx',
        buyHint: '.buy cash potion [qty]',
      },
      {
        id: 'trait_potion',
        icon: ITEMS_AND_POTIONS.trait_potion.icon,
        name: 'x2 Trait Luck Potion',
        rateText: '1 Potion per 100Sx',
        buyHint: '.buy trait potion [qty]',
      },
    ],
  },
};

function buildDragonShopEmbeds(user) {
  const page1 = new EmbedBuilder()
    .setColor(0xf1c40f)
    .setTitle('Dragon Tamer Shop')
    .setDescription(
      `Your Dragon Coins: **${Number(user?.coins || 0).toLocaleString()}** ${CURRENCY_ICONS.coins} | Cash: 💰 **${formatMoneySuffix(user?.cash || 0)}**\n` +
        `Use \`.buy <item name> [amount]\` to purchase items.\n` +
        `Example: \`.buy common 3\` or \`.buy apple 5\`\n\n` +
        `==========================\n` +
        `**Talismans**\n\n` +
        `${TALISMANS.common.icon} Common Talisman : 50 ${CURRENCY_ICONS.coins}\n` +
        `${TALISMANS.rare.icon} Rare Talisman: 150 ${CURRENCY_ICONS.coins}\n` +
        `${TALISMANS.epic.icon} Epic Talisman : 350 ${CURRENCY_ICONS.coins}\n` +
        `${TALISMANS.master.icon} Master Talisman : 650 ${CURRENCY_ICONS.coins}\n` +
        `${TALISMANS.exotic.icon} Exotic Talisman : 1,500 ${CURRENCY_ICONS.coins}\n\n` +
        `==========================\n` +
        `**Food**\n\n` +
        `${FOODS.apple.icon} Apple : 25 ${CURRENCY_ICONS.coins}\n` +
        `${FOODS.bread.icon} Bread : 40 ${CURRENCY_ICONS.coins}`
    )
    .setFooter({ text: 'Dragon Shop • Page 1/2 • Switch to Exchange Shop using buttons below' });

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
        `${FOODS.rainbow_apple.icon} **Rainbow Apple** — +${FOODS.rainbow_apple.xpGain.toLocaleString()} Dragon XP *(Treasure Drop / Exchange)*`
    )
    .setFooter({ text: 'Dragon Shop • Page 2/2' });

  return [page1, page2];
}

function buildExchangeShopEmbed(user, categoryKey = 'currency') {
  const cat = EXCHANGE_CATEGORIES[categoryKey] || EXCHANGE_CATEGORIES.currency;
  const lines = cat.entries.map(
    (e) => `${e.icon} **${e.name}**\n${e.rateText} • \`${e.buyHint}\``
  );

  const pageNumber =
    categoryKey === 'currency' ? 1 : categoryKey === 'item' ? 2 : 3;

  return new EmbedBuilder()
    .setColor(cat.color)
    .setTitle(`💱 Exchange Shop — ${cat.label}`)
    .setDescription(
      `Your Cash: 💰 **${formatMoneySuffix(user?.cash || 0)}**\n` +
        `All exchanged items & potions are delivered directly to your inventory!\n\n` +
        lines.join('\n\n')
    )
    .setFooter({
      text: `Exchange Shop • Page ${pageNumber}/3 (${cat.label}) • Use .buy <name> [amount]`,
    });
}

function buildShopComponents(mode, subIndex) {
  const modeRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('shop_mode_dragon')
      .setLabel('Dragon Shop')
      .setEmoji('🐉')
      .setStyle(mode === 'dragon' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('shop_mode_exchange')
      .setLabel('Exchange Shop')
      .setEmoji('💱')
      .setStyle(mode === 'exchange' ? ButtonStyle.Success : ButtonStyle.Secondary)
  );

  if (mode === 'dragon') {
    const navRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('shop_dragon_prev')
        .setLabel('Previous')
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(subIndex === 0),
      new ButtonBuilder()
        .setCustomId('shop_dragon_next')
        .setLabel('Next')
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(subIndex === 1)
    );
    return [modeRow, navRow];
  }

  const catRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('ex_cat_currency')
      .setLabel('Currency Category')
      .setEmoji('🪙')
      .setStyle(subIndex === 'currency' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('ex_cat_item')
      .setLabel('Item Category')
      .setEmoji('🍎')
      .setStyle(subIndex === 'item' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('ex_cat_potion')
      .setLabel('Potion Category')
      .setEmoji('🧪')
      .setStyle(subIndex === 'potion' ? ButtonStyle.Primary : ButtonStyle.Secondary)
  );

  return [modeRow, catRow];
}

module.exports = {
  name: 'shop',
  aliases: ['store', 'market', 'exchange', 'exchangeshop'],
  description: 'Browse Dragon Shop and Exchange Shop (Currency, Item, and Potion categories)',
  async execute(message, args, client, invokedCommand) {
    const userId = String(message.author.id);
    let user = syncUserActivityAndMps(userId);

    const rawCmd = String(
      invokedCommand ||
        message.content
          .trim()
          .slice(1)
          .split(/\s+/)[0] ||
        'shop'
    ).toLowerCase();

    const firstArg = String(args?.[0] || '').toLowerCase();
    let mode =
      ['exchange', 'exchangeshop'].includes(rawCmd) ||
      ['exchange', 'ex', 'currency', 'item', 'items', 'potion', 'potions'].includes(firstArg)
        ? 'exchange'
        : 'dragon';

    let dragonPage = 0;
    let exchangeCat = 'currency';
    if (['item', 'items'].includes(firstArg)) exchangeCat = 'item';
    if (['potion', 'potions'].includes(firstArg)) exchangeCat = 'potion';

    const renderCurrent = () => {
      if (mode === 'dragon') {
        const embeds = buildDragonShopEmbeds(user);
        return {
          embeds: [embeds[dragonPage]],
          components: buildShopComponents('dragon', dragonPage),
        };
      }
      return {
        embeds: [buildExchangeShopEmbed(user, exchangeCat)],
        components: buildShopComponents('exchange', exchangeCat),
      };
    };

    const shopMsg = await message.reply(renderCurrent());

    const collector = shopMsg.createMessageComponentCollector({
      filter: (i) => i.user.id === userId,
      time: 90000,
    });

    collector.on('collect', async (interaction) => {
      user = syncUserActivityAndMps(userId);
      const id = String(interaction.customId || '');

      if (id === 'shop_mode_dragon') {
        mode = 'dragon';
      } else if (id === 'shop_mode_exchange') {
        mode = 'exchange';
      } else if (id === 'shop_dragon_prev' && dragonPage > 0) {
        dragonPage -= 1;
      } else if (id === 'shop_dragon_next' && dragonPage < 1) {
        dragonPage += 1;
      } else if (id === 'ex_cat_currency') {
        mode = 'exchange';
        exchangeCat = 'currency';
      } else if (id === 'ex_cat_item') {
        mode = 'exchange';
        exchangeCat = 'item';
      } else if (id === 'ex_cat_potion') {
        mode = 'exchange';
        exchangeCat = 'potion';
      }

      await interaction.update(renderCurrent());
    });

    collector.on('end', () => {
      shopMsg.edit({ components: [] }).catch(() => {});
    });
  },
};