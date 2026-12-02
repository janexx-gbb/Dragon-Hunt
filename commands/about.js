const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require('discord.js');
const { DRAGONS, RARITIES } = require('../data/dragons');
const { TALISMANS } = require('../data/talismans');
const { CURRENCY_ICONS } = require('../data/item');
const { getUser } = require('../utils/database');
const { EVENT_COIN_ICON, loadEventState, isEventRunning } = require('../utils/klauss_event');

function formatTalismanLuckLine() {
  const keys = ['common', 'rare', 'epic', 'master', 'exotic'];
  const parts = keys
    .map((key) => {
      const t = TALISMANS?.[key];
      if (!t) return null;
      const mult = t.luck || t.multiplier || t.rate || '';
      const multText = mult ? ` (${mult}x)` : '';
      if (key === 'exotic') {
        return `${t.icon} Exotic${multText} + **0/100 Pity** for guaranteed max base stats`;
      }
      return `${t.icon} ${t.name.replace(' Talisman', '')}${multText}`;
    })
    .filter(Boolean);

  return parts.join(' • ');
}

function formatSpeciesRegistryLine() {
  const rarityIcons = Object.values(RARITIES || {})
    .map((r) => r?.icon)
    .filter(Boolean)
    .join(' ');
  return `**Dragon Species:** ${DRAGONS.length} (${rarityIcons})`;
}

module.exports = {
  name: 'about',
  aliases: ['guide', 'start', 'howtoplay'],
  description: 'Learn how to play, how to start, and view bot information',
  async execute(message, _args, client) {
    const user = getUser(message.author.id);
    const huntSecs =
      typeof client?.getHuntSearchSeconds === 'function'
        ? client.getHuntSearchSeconds(message.author.id)
        : user?.testerMode
          ? 2
          : 6;

    const eventState = loadEventState();
    const eventActive = isEventRunning();
    const eventEndsUnix = eventState?.endsAt ? Math.floor(Number(eventState.endsAt) / 1000) : null;

    const activeEventLine = eventActive
      ? `\n• **Active Event:** ${eventState.name} (${EVENT_COIN_ICON} via \`.evq\`, ends <t:${eventEndsUnix}:R>)`
      : '';

    const aboutEmbed = new EmbedBuilder()
      .setColor(0x9b59b6)
      .setTitle(`About ${client?.user?.username || 'Dragon Hunt'} & Starter Guide`)
      .setDescription(
        `Welcome, Dragon Tamer! Track elusive dragons across the wilds, seal them with mystical **Talismans**, raise their levels, and conquer rival tamers.\n\n` +
          `**How to Start (4 Simple Steps)**\n` +
          `**1. Hunt Wild Dragons:** Type \`.dragonhunt\` or \`.dh\` and wait **${huntSecs} seconds**. If a dragon appears, click a **Talisman** button to seal it! If a Lost Treasure appears, type \`.pickup\` quickly.\n` +
          `**2. Earn Dragon Coins:** Every dragon you catch rewards **75** ${CURRENCY_ICONS.coins} (**150** ${CURRENCY_ICONS.coins} the first time you catch that species!).\n` +
          `**3. Inspect & Feed:** Type \`.collection\` to see your dragon IDs, then \`.dragon <id>\` to open its profile. Click **Feed** (${CURRENCY_ICONS.feed}) to level up (Max Lv. 50) and boost **HP, ATK, and DEF by +5% per level**.\n` +
          `**4. Upgrade & Release:** Buy stronger Talismans and Food in \`.shop\`, or release duplicates with \`.dr dupes\` for **50–100** ${CURRENCY_ICONS.dust}.\n\n` +
          `**Talisman Luck & Pity**\n` +
          `${formatTalismanLuckLine()}\n\n` +
          `**Bot Info**\n` +
          `• **Prefix:** \`.\`\n` +
          `• ${formatSpeciesRegistryLine()}\n` +
          `• **Command List:** Type \`.help\`` +
          activeEventLine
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