
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require('discord.js');
const { CURRENCY_ICONS } = require('../data/item');
const { TALISMANS } = require('../data/talismans');

function buildHelpEmbeds() {
  const overview = new EmbedBuilder()
    .setColor(0x9b59b6)
    .setTitle('Dragon Hunt — Command List')
    .setDescription(
      `Prefix: \`.\` | Use the buttons below to browse command categories.\n\n` +
        `**Hunting & Dragons**\n` +
        `\`.dragonhunt\` / \`.dh\` — Search the wilds for 10s for dragons or lost treasures\n` +
        `\`.pickup\` — Claim a Lost Treasure that appeared in chat\n` +
        `\`.collection\` / \`.dragons\` — View all your captured dragons & IDs\n` +
        `\`.dragon <id>\` — View a dragon's profile, feed food, or inspect stats\n` +
        `\`.dragonrelease\` / \`.dr <id|dupes>\` — Release duplicates for 50–100 ${CURRENCY_ICONS.dust}\n\n` +
        `**Economy & Shop**\n` +
        `\`.balance\` / \`.bal\` — Check your Dragon Coins & Dust\n` +
        `\`.shop\` — Browse Talismans & Dragon Food\n` +
        `\`.buy <item> [amount]\` — Buy Talismans or Food from the shop\n` +
        `\`.inventory\` / \`.inv\` — View owned Talismans, Food & Exotic Pity\n\n` +
        `**Battles, Realms & Info**\n` +
        `\`.team\` — Manage your active 3-dragon battle squad\n` +
        `\`.journey\` — Explore worlds & battle NPC Tamers and Bosses\n` +
        `\`.battle [@user]\` — Challenge another tamer to a dragon duel\n` +
        `\`.profile [@user]\` — View your Dragon Tamer profile\n` +
        `\`.about\` / \`.guide\` — How to play, starter guide & bot info`
    )
    .setFooter({ text: 'Tip: Type .about for a full beginner walkthrough!' });

  const hunting = new EmbedBuilder()
    .setColor(0x2ecc71)
    .setTitle('Hunting & Dragon Training')
    .setDescription(
      `• \`.dragonhunt\` (or \`.dh\`, \`.hunt\`)\n` +
        `  Tracks the wilds for **10 seconds**. You may encounter a **Wild Dragon**, uncover a **Lost Treasure**, or find nothing wandering around.\n` +
        `• \`.pickup\`\n` +
        `  Claims a **Lost Treasure** before it disappears.\n` +
        `• \`.collection\` (or \`.dragons\`, \`.box\`)\n` +
        `  Lists every dragon you have sealed along with its unique \`#ID\`, rarity tier, and level.\n` +
        `• \`.dragon <id>\`\n` +
        `  Opens your dragon's profile card with **Feed** (${CURRENCY_ICONS.feed}) and **Stats** (${CURRENCY_ICONS.stats}) buttons. Each level increases **HP, ATK, and DEF by +5%** (up to Level 50), while **SPD** stays permanent.\n` +
        `• \`.dragonrelease <id|dupes>\` (or \`.dr\`)\n` +
        `  Releases duplicate dragons for **50–100** ${CURRENCY_ICONS.dust} each.`
    );

  const economy = new EmbedBuilder()
    .setColor(0xf1c40f)
    .setTitle('Economy, Talismans & Shop')
    .setDescription(
      `• \`.balance\` (or \`.bal\`)\n` +
        `  Displays your ${CURRENCY_ICONS.coins} Dragon Coins and ${CURRENCY_ICONS.dust} Dust.\n` +
        `• \`.shop\`\n` +
        `  Opens the multi-page Talisman & Food market.\n` +
        `• \`.buy <item> [amount]\`\n` +
        `  Example: \`.buy common 3\`, \`.buy exotic\`, \`.buy apple 5\`, \`.buy bread 2\`.\n` +
        `• \`.inventory\` (or \`.inv\`)\n` +
        `  Shows your stored Talismans, Food items, and ${TALISMANS.exotic.icon} **Exotic Pity (0/100)** counter.`
    );

  const battles = new EmbedBuilder()
    .setColor(0xe74c3c)
    .setTitle('Squads, Journey & Battles')
    .setDescription(
      `• \`.team\`\n` +
        `  Equip up to **3 dragons** into your active vanguard for battles.\n` +
        `• \`.journey\`\n` +
        `  Travel across worlds, challenge NPC Dragon Tamers, and defeat Realm Bosses.\n` +
        `• \`.battle [@user]\`\n` +
        `  Test your 3-dragon squad against another player in chat.\n` +
        `• \`.profile [@user]\`\n` +
        `  Check tamer stats, currency, dragons owned, and pity progress.`
    );

  return { overview, hunting, economy, battles };
}

function buildHelpRow(activeKey) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('help_overview')
      .setLabel('All Commands')
      .setStyle(activeKey === 'overview' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('help_hunting')
      .setLabel('Hunt & Dragons')
      .setStyle(activeKey === 'hunting' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('help_economy')
      .setLabel('Shop & Economy')
      .setStyle(activeKey === 'economy' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('help_battles')
      .setLabel('Battles & Realms')
      .setStyle(activeKey === 'battles' ? ButtonStyle.Primary : ButtonStyle.Secondary)
  );
}

module.exports = {
  name: 'help',
  aliases: ['commands', 'cmds'],
  description: 'View all bot commands and categories',
  async execute(message) {
    const embeds = buildHelpEmbeds();
    let currentTab = 'overview';

    const msg = await message.reply({
      embeds: [embeds[currentTab]],
      components: [buildHelpRow(currentTab)],
    });

    const collector = msg.createMessageComponentCollector({
      filter: (i) => i.user.id === message.author.id,
      time: 60000,
    });

    collector.on('collect', async (interaction) => {
      const selected = interaction.customId.replace('help_', '');
      if (embeds[selected]) {
        currentTab = selected;
        await interaction.update({
          embeds: [embeds[currentTab]],
          components: [buildHelpRow(currentTab)],
        });
      }
    });

    collector.on('end', () => {
      msg.edit({ components: [] }).catch(() => {});
    });
  },
};
