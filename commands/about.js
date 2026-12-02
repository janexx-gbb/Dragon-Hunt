const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} = require('discord.js');
const { DRAGONS, RARITIES } = require('../data/dragons');
const { TALISMANS } = require('../data/talismans');
const { CURRENCY_ICONS } = require('../data/item');
const { getUser } = require('../utils/database');
const {
  EVENT_COIN_ICON,
  loadEventState,
  isEventRunning,
} = require('../utils/klauss_event');

function formatTalismanLine() {
  const orderedKeys = ['common', 'rare', 'epic', 'master', 'exotic'];
  const entries = orderedKeys
    .map((key) => TALISMANS?.[key])
    .filter(Boolean)
    .map((t) => {
      const mult = t.luck || t.multiplier || t.rate || '';
      const multLabel = mult ? ` (${mult}x)` : '';
      return `${t.icon || ''} **${t.name || 'Talisman'}**${multLabel}`;
    });

  return entries.join(' • ');
}

function getAllRarityIcons() {
  return Object.values(RARITIES || {})
    .map((r) => r?.icon)
    .filter(Boolean)
    .join(' ');
}

function getTotalPlayersCount(client) {
  try {
    const fs = require('fs');
    const path = require('path');
    const candidates = [
      path.join(__dirname, '../data/players.json'),
      path.join(__dirname, '../players.json'),
    ];
    for (const file of candidates) {
      if (fs.existsSync(file)) {
        const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          const map = parsed.users && typeof parsed.users === 'object' ? parsed.users : parsed;
          return Object.keys(map).length;
        }
      }
    }
  } catch {
    // fallback below
  }
  return client?.users?.cache?.size || 0;
}

module.exports = {
  name: 'about',
  aliases: ['guide', 'start', 'howtoplay', 'info'],
  description: 'Learn how to play, explore game mechanics, and view live bot info',
  async execute(message, _args, client) {
    const user = getUser(message.author.id);
    const botName = client?.user?.username || 'Dragon Hunt';
    const botAvatar = client?.user?.displayAvatarURL?.({ size: 256 }) || null;

    const searchSeconds =
      typeof client?.getHuntSearchSeconds === 'function'
        ? client.getHuntSearchSeconds(message.author.id)
        : user?.testerMode
          ? 2
          : 6;

    const exoticPity = Number(user?.exoticPity || user?.pity || 0);
    const rarityIcons = getAllRarityIcons();
    const talismanLine = formatTalismanLine();
    const totalPlayers = getTotalPlayersCount(client);
    const totalServers = client?.guilds?.cache?.size || 1;
    const totalCommands = client?.commands?.size || 0;

    const eventState = loadEventState();
    const eventActive = isEventRunning();
    const eventEndsUnix = eventState?.endsAt ? Math.floor(Number(eventState.endsAt) / 1000) : null;

    const eventBanner = eventActive
      ? `\n\n🎉 **Live Event — ${eventState.name}**\n` +
        `Earn ${EVENT_COIN_ICON} **Event Coins** via \`.evq\` daily quests or PvP battles, unlock exclusive bracelets, and hunt limited event dragons! *(Ends <t:${eventEndsUnix}:R>)*`
      : '';

    const buildMainEmbed = () =>
      new EmbedBuilder()
        .setColor(0x9b59b6)
        .setAuthor({
          name: `${botName} • Official Tamer Handbook`,
          iconURL: botAvatar || undefined,
        })
        .setThumbnail(botAvatar)
        .setDescription(
          `Welcome, **${message.author.username}**! Enter a world of mythical beasts—track wild dragons across untamed realms, seal them with enchanted **Talismans**, forge an unstoppable 3-dragon squad, and rise up the global leaderboard.\n\n` +
            `**Quick Start Guide**\n` +
            `**1. Track & Seal:** Run \`.dragonhunt\` (\`.dh\`) to search the wilds for **${searchSeconds}s**. Choose a **Talisman** to seal encountered dragons, or type \`.pickup\` before a Lost Treasure vanishes.\n` +
            `**2. Build Your Fortune:** Earn **75** ${CURRENCY_ICONS.coins} per capture (**150** ${CURRENCY_ICONS.coins} on new species discoveries) and **50–100** ${CURRENCY_ICONS.dust} by releasing duplicates with \`.dr dupes\`.\n` +
            `**3. Train & Evolve:** Inspect dragons via \`.collection\` and \`.dragon <id>\`. Feed treats (up to **100** per feed) to reach **Lv.50**, boosting **HP, ATK, and DEF by +5% per level**.\n` +
            `**4. Equip & Conquer:** Equip a showcase partner with \`.equip <id>\`, build a 3-dragon squad in \`.team\`, clear \`.journey\`, or duel players in \`.battle @user\`.` +
            eventBanner
        )
        .addFields(
          {
            name: 'Live World Registry',
            value:
              `• **Dragon Species:** \`${DRAGONS.length}\` (${rarityIcons})\n` +
              `• **Registered Tamers:** \`${totalPlayers.toLocaleString()}\` across \`${totalServers.toLocaleString()}\` realms\n` +
              `• **Active Commands:** \`${totalCommands}\` • **Prefix:** \`.\``,
            inline: false,
          },
          {
            name: 'Talisman Rates & Pity',
            value:
              `${talismanLine}\n` +
              `• **Your Exotic Pity:** \`${exoticPity}/100\` *(Guaranteed max base stats at 100)*`,
            inline: false,
          }
        )
        .setFooter({
          text: `${botName} • Auto-synced with live game data • Use the buttons below to explore`,
        })
        .setTimestamp();

    const buildSystemsEmbed = () =>
      new EmbedBuilder()
        .setColor(0x3498db)
        .setAuthor({
          name: `${botName} • Core Systems & Progression`,
          iconURL: botAvatar || undefined,
        })
        .setDescription(
          `**Mutations, Rebirths & Stats**\n` +
            `• **TPS (Total Power Score):** Every caught dragon rolls between **10%–100% TPS**. Higher TPS means stronger base HP, ATK, DEF, and SPD.\n` +
            `• **Shiny & Lunar Variants:** Lucky captures and Event Bracelets can awaken **Shiny** ✨ and **Lunar** mutations (+15% all base stats).\n` +
            `• **Rebirth System:** Max-level dragons can undergo **Rebirths** (up to **5 Stars**) to push their power ceiling even further.\n\n` +
            `**Economy & Trading**\n` +
            `• **Shop & Inventory:** Stock up on Talismans and Dragon Food in \`.shop\` and manage gear in \`.inventory\` (\`.inv\`).\n` +
            `• **Player Trading:** Safely swap dragons and currency with other tamers using \`.trade @user\`.\n` +
            `• **Dragon Eggs:** Incubate mysterious eggs and hatch rare companions simply by exploring the wilds.`
        )
        .setFooter({ text: 'Tip: Use .help for the full categorized command directory' });

    const buildCommandsEmbed = () =>
      new EmbedBuilder()
        .setColor(0x2ecc71)
        .setAuthor({
          name: `${botName} • Essential Command Reference`,
          iconURL: botAvatar || undefined,
        })
        .setDescription(
          `**Hunting & Collection**\n` +
            `\`.dh\` • \`.pickup\` • \`.collection\` (\`.col\`) • \`.dragon <id>\` • \`.equip <id>\` • \`.dr <id|dupes>\`\n\n` +
            `**Economy & Items**\n` +
            `\`.balance\` (\`.bal\`) • \`.shop\` • \`.buy <item> [qty]\` • \`.inventory\` (\`.inv\`) • \`.use <item>\`\n\n` +
            `**Battles, Events & Social**\n` +
            `\`.team\` • \`.journey\` • \`.battle @user\` • \`.trade @user\` • \`.profile\` • \`.event\` • \`.evq\` • \`.help\``
        )
        .setFooter({ text: 'Global command cooldown: 5s • Type .help for interactive categories' });

    const buildRow = (activeTab) =>
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('about_tab_overview')
          .setLabel('Starter Guide')
          .setStyle(activeTab === 'overview' ? ButtonStyle.Primary : ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('about_tab_systems')
          .setLabel('Game Mechanics')
          .setStyle(activeTab === 'systems' ? ButtonStyle.Primary : ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('about_tab_commands')
          .setLabel('Quick Commands')
          .setStyle(activeTab === 'commands' ? ButtonStyle.Primary : ButtonStyle.Secondary)
      );

    let currentTab = 'overview';
    const msg = await message.reply({
      embeds: [buildMainEmbed()],
      components: [buildRow(currentTab)],
    });

    const collector = msg.createMessageComponentCollector({
      filter: (i) => i.user.id === message.author.id,
      time: 90000,
    });

    collector.on('collect', async (interaction) => {
      if (interaction.customId === 'about_tab_overview') {
        currentTab = 'overview';
        await interaction.update({
          embeds: [buildMainEmbed()],
          components: [buildRow(currentTab)],
        });
      } else if (interaction.customId === 'about_tab_systems') {
        currentTab = 'systems';
        await interaction.update({
          embeds: [buildSystemsEmbed()],
          components: [buildRow(currentTab)],
        });
      } else if (interaction.customId === 'about_tab_commands') {
        currentTab = 'commands';
        await interaction.update({
          embeds: [buildCommandsEmbed()],
          components: [buildRow(currentTab)],
        });
      }
    });

    collector.on('end', () => {
      msg.edit({ components: [] }).catch(() => {});
    });
  },
};