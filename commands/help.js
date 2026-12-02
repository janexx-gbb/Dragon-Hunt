const fs = require('fs');
const path = require('path');
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} = require('discord.js');
const { CURRENCY_ICONS } = require('../data/item');
const { TALISMANS } = require('../data/talismans');

const LISTED_COMMANDS = new Set([
  'dragonhunt', 'dh', 'hunt', 'pickup', 'collection', 'dragons', 'box', 'zoo',
  'dragon', 'dinfo', 'equip', 'ed', 'dragonrelease', 'dr', 'eggs', 'egg', 'hatch',
  'rebirth', 'balance', 'bal', 'shop', 'buy', 'inventory', 'inv', 'use', 'trade',
  'eventshop', 'team', 'journey', 'battle', 'profile', 'rank', 'myrank',
  'leaderboard', 'lb', 'about', 'guide', 'ping', 'event', 'evq',
  'channelcmd', 'cmdctrl', 'guildcmd', 'admin', 'help', 'commands', 'cmds',
]);

function getAutoDetectedCommands() {
  const commandsDir = path.join(__dirname);
  if (!fs.existsSync(commandsDir)) return [];

  const detected = [];
  for (const file of fs.readdirSync(commandsDir)) {
    if (!file.endsWith('.js') || file === 'help.js') continue;
    try {
      const cmd = require(path.join(commandsDir, file));
      const cmdName = String(cmd?.name || '').toLowerCase();
      if (cmdName && !LISTED_COMMANDS.has(cmdName)) {
        detected.push(cmdName);
      }
    } catch {
      // Skip invalid command files
    }
  }
  return detected;
}

function buildHelpEmbeds() {
  const extraCmds = getAutoDetectedCommands();
  const extraBlock =
    extraCmds.length > 0
      ? `\n\n**More Commands**\n${extraCmds.map((c) => `\`${c}\``).join(' ')}`
      : '';

  const overview = new EmbedBuilder()
    .setColor(0x9b59b6)
    .setTitle('Dragon Hunt — Commands')
    .setDescription(
      `**Hunting & Dragons**\n` +
        `\`dragonhunt\` \`dh\` \`pickup\` \`collection\` ` +
        `\`dragon\` \`equip\` \`dragonrelease\` \`eggs\` \`rebirth\`\n\n` +
        `**Economy & Shop**\n` +
        `\`balance\` \`shop\` \`buy\` \`inventory\` \`use\` \`trade\` \`eventshop\`\n\n` +
        `**Battles, Realms & Profile**\n` +
        `\`team\` \`journey\` \`battle\` \`profile\` \`rank\` \`myrank\` ` +
        `\`leaderboard\` \`about\` \`ping\`\n\n` +
        `**Event**\n` +
        `\`event\` \`evq\`\n\n` +
        `**Utilization**\n` +
        `\`channelcmd\`` +
        extraBlock
    )
    .setFooter({ text: 'Prefix: . • Browse categories below' });

  const hunting = new EmbedBuilder()
    .setColor(0x2ecc71)
    .setTitle('Hunt & Dragons')
    .setDescription(
      `**Wilds & Collection**\n` +
        `\`dragonhunt\` \`dh\` \`hunt\` \`pickup\` ` +
        `\`collection\` \`dragons\` \`box\` \`zoo\`\n\n` +
        `**Training, Equip, Rebirth & Eggs**\n` +
        `\`dragon <id>\` \`dinfo\` \`equip <id>\` \`ed\` ` +
        `\`dragonrelease\` \`dr\` \`rebirth\` \`eggs\` \`egg\` \`hatch\``
    )
    .setFooter({
      text: `Search: 2s / 6s • Release: 50–100 ${CURRENCY_ICONS.dust}`,
    });

  const economy = new EmbedBuilder()
    .setColor(0xf1c40f)
    .setTitle('Shop & Economy')
    .setDescription(
      `**Currency, Inventory & Trade**\n` +
        `\`balance\` \`bal\` \`inventory\` \`inv\` \`trade @user\`\n\n` +
        `**Market & Items**\n` +
        `\`shop\` \`eventshop\` \`buy <item> [amount]\` \`use <item>\``
    )
    .setFooter({
      text: `Exotic Pity: 0/100 via ${TALISMANS.exotic.icon}`,
    });

  const battles = new EmbedBuilder()
    .setColor(0xe74c3c)
    .setTitle('Battles, Realms & Utilization')
    .setDescription(
      `**Squad, Combat & Ranks**\n` +
        `\`team\` \`journey\` \`battle [@user]\` \`rank\` \`myrank\` ` +
        `\`leaderboard\` \`lb\`\n\n` +
        `**Event, Utilization & Info**\n` +
        `\`profile [@user]\` \`event\` \`evq\` \`channelcmd\` ` +
        `\`about\` \`guide\` \`ping\``
    )
    .setFooter({ text: 'Active Squad: Up to 3 Dragons' });

  return { overview, hunting, economy, battles };
}

function buildHelpRow(activeKey) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('help_overview')
      .setLabel('All Commands')
      .setStyle(
        activeKey === 'overview' ? ButtonStyle.Primary : ButtonStyle.Secondary
      ),
    new ButtonBuilder()
      .setCustomId('help_hunting')
      .setLabel('Hunt & Dragons')
      .setStyle(
        activeKey === 'hunting' ? ButtonStyle.Primary : ButtonStyle.Secondary
      ),
    new ButtonBuilder()
      .setCustomId('help_economy')
      .setLabel('Shop & Economy')
      .setStyle(
        activeKey === 'economy' ? ButtonStyle.Primary : ButtonStyle.Secondary
      ),
    new ButtonBuilder()
      .setCustomId('help_battles')
      .setLabel('Battles & Realms')
      .setStyle(
        activeKey === 'battles' ? ButtonStyle.Primary : ButtonStyle.Secondary
      )
  );
}

module.exports = {
  name: 'help',
  aliases: ['commands', 'cmds'],
  description: 'View all bot commands and categories',
  async execute(message) {
    const embeds = buildHelpEmbeds();
    let currentTab = 'overview';

    const sendFn =
      typeof message.channel?.send === 'function'
        ? (payload) => message.channel.send(payload)
        : (payload) => message.reply(payload);

    const msg = await sendFn({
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