const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require('discord.js');
const { DRAGONS, RARITIES } = require('../data/dragons');
const { TALISMANS } = require('../data/talismans');
const { CURRENCY_ICONS } = require('../data/item');

module.exports = {
  name: 'about',
  aliases: ['guide', 'start', 'howtoplay'],
  description: 'Learn how to play, how to start, and view bot information',
  async execute(message, _args, client) {
    const aboutEmbed = new EmbedBuilder()
      .setColor(0x9b59b6)
      .setTitle(`About ${client?.user?.username || 'Dragon Hunt'} & Starter Guide`)
      .setDescription(
        `Welcome, Dragon Tamer! Track elusive dragons across the wilds, seal them with mystical **Talismans**, raise their levels, and conquer rival tamers.\n\n` +
          `**How to Start (4 Simple Steps)**\n` +
          `**1. Hunt Wild Dragons:** Type \`.dragonhunt\` or \`.dh\` and wait **10 seconds**. If a dragon appears, click a **Talisman** button to seal it! If a Lost Treasure appears, type \`.pickup\` quickly.\n` +
          `**2. Earn Dragon Coins:** Every dragon you catch rewards **75** ${CURRENCY_ICONS.coins} (**150** ${CURRENCY_ICONS.coins} the first time you catch that species!).\n` +
          `**3. Inspect & Feed:** Type \`.collection\` to see your dragon IDs, then \`.dragon <id>\` to open its profile. Click **Feed** (${CURRENCY_ICONS.feed}) to level up (Max Lv. 50) and boost **HP, ATK, and DEF by +5% per level**.\n` +
          `**4. Upgrade & Release:** Buy stronger Talismans and Food in \`.shop\`, or release duplicates with \`.dr dupes\` for **50–100** ${CURRENCY_ICONS.dust}.\n\n` +
          `**Talisman Luck & Pity**\n` +
          `${TALISMANS.common.icon} Common (2x) • ${TALISMANS.rare.icon} Rare (5x) • ${TALISMANS.epic.icon} Epic (7x) • ${TALISMANS.master.icon} Master (12x) • ${TALISMANS.exotic.icon} Exotic (25x + **0/100 Pity** for guaranteed max base stats)\n\n` +
          `**Bot Info**\n` +
          `• **Prefix:** \`.\`\n` +
          `• **Dragon Species:** ${DRAGONS.length} (${RARITIES.COMMON.icon} ${RARITIES.RARE.icon} ${RARITIES.EPIC.icon} ${RARITIES.LEGENDARY.icon} ${RARITIES.MYTHIC.icon})\n` +
          `• **Command List:** Type \`.help\``
      );

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('about_show_commands')
        .setLabel('View Commands (.help)')
        .setStyle(ButtonStyle.Primary)
    );

    const msg = await message.reply({ embeds: [aboutEmbed], components: [row] });

    const collector = msg.createMessageComponentCollector({
      filter: (i) => i.user.id === message.author.id,
      time: 60000,
      max: 1,
    });

    collector.on('collect', async (interaction) => {
      await interaction.reply({
        content:
          `**Quick Command Reference:**\n` +
          `• **Hunt:** \`.dh\`, \`.pickup\`, \`.collection\`, \`.dragon <id>\`, \`.dr <id|dupes>\`\n` +
          `• **Shop:** \`.bal\`, \`.shop\`, \`.buy <item> [qty]\`, \`.inv\`\n` +
          `• **Battle:** \`.team\`, \`.journey\`, \`.battle [@user]\`, \`.profile\``,
        ephemeral: true,
      });
    });

    collector.on('end', () => {
      msg.edit({ components: [] }).catch(() => {});
    });
  },
};
