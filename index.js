require('dotenv').config();
const fs = require('fs');
const path = require('path');
const {
  Client,
  Collection,
  GatewayIntentBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionsBitField,
} = require('discord.js');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

client.commands = new Collection();
const prefix = '.';

// Safely load all commands from ./commands
const commandsPath = path.join(__dirname, 'commands');
if (fs.existsSync(commandsPath)) {
  const commandFiles = fs.readdirSync(commandsPath).filter((file) => file.endsWith('.js'));
  for (const file of commandFiles) {
    try {
      const command = require(path.join(commandsPath, file));
      if (command && command.name && typeof command.execute === 'function') {
        client.commands.set(command.name, command);
      }
    } catch (err) {
      console.warn(`Skipped loading ${file}:`, err.message);
    }
  }
}

client.once('clientReady', () => {
  console.log(`Online as ${client.user.tag} | Loaded ${client.commands.size} commands.`);
});

// Automatic Welcome & Starter Guide when added to a server
client.on('guildCreate', async (guild) => {
  try {
    const channel =
      guild.systemChannel ||
      guild.channels.cache.find(
        (ch) =>
          ch.isTextBased() &&
          ch.permissionsFor(guild.members.me)?.has([
            PermissionsBitField.Flags.SendMessages,
            PermissionsBitField.Flags.EmbedLinks,
          ])
      );

    if (!channel) return;

    const welcomeEmbed = new EmbedBuilder()
      .setColor(0x9b59b6)
      .setTitle(`A Rift Has Opened! ${client.user.username} Has Arrived`)
      .setDescription(
        `Track wild dragons across the wilds, seal them with **Talismans**, level up your squad, and battle rival tamers!\n\n` +
          `**How to Start:**\n` +
          `1️⃣ Type \`.dragonhunt\` or \`.dh\` to search for 10 seconds.\n` +
          `2️⃣ Check \`.collection\` and \`.dragon <id>\` to view profiles, feed treats, or check stats.\n` +
          `3️⃣ Set your squad with \`.team\` and explore \`.journey\` or \`.battle\`.`
      )
      .setFooter({ text: `Prefix: . | Type .help or .about to get started` });

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('welcome_guide')
        .setLabel('How to Play')
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId('welcome_commands')
        .setLabel('Command List')
        .setStyle(ButtonStyle.Secondary)
    );

    const msg = await channel.send({ embeds: [welcomeEmbed], components: [row] });

    const collector = msg.createMessageComponentCollector({ time: 300000 });
    collector.on('collect', async (interaction) => {
      if (interaction.customId === 'welcome_guide') {
        await interaction.reply({
          content:
            `**How to Play:**\n` +
            `• **Hunt (\`.dh\`):** Search for 10 seconds to find a Wild Dragon, a Lost Treasure (\`.pickup\`), or nothing.\n` +
            `• **Train (\`.dragon <id>\`):** Feed food to level up (Max Lv. 50) and boost HP/ATK/DEF by +5% per level (SPD stays untouched).\n` +
            `• **Battle (\`.team\`, \`.journey\`, \`.battle\`):** Build a 3-dragon team to clear realms or duel players.`,
          ephemeral: true,
        });
      } else if (interaction.customId === 'welcome_commands') {
        await interaction.reply({
          content:
            `**Commands:**\n` +
            `• **Hunt:** \`.dragonhunt\` (\`.dh\`), \`.pickup\`, \`.collection\`, \`.dragon\`, \`.dragonrelease\` (\`.dr\`)\n` +
            `• **Shop:** \`.balance\` (\`.bal\`), \`.shop\`, \`.buy\`, \`.inventory\` (\`.inv\`)\n` +
            `• **Battle & Info:** \`.team\`, \`.journey\`, \`.battle\`, \`.profile\`, \`.about\`, \`.help\``,
          ephemeral: true,
        });
      }
    });
  } catch (err) {
    console.error('Error sending guildCreate welcome:', err);
  }
});

// Prefix Command Handler (.)
client.on('messageCreate', async (message) => {
  if (message.author.bot || !message.content.startsWith(prefix)) return;
  if (message.content.startsWith('..')) return;

  const args = message.content.slice(prefix.length).trim().split(/ +/);
  const commandName = args.shift()?.toLowerCase();
  if (!commandName) return;

  const command =
    client.commands.get(commandName) ||
    client.commands.find((cmd) => cmd.aliases && cmd.aliases.includes(commandName));

  if (!command) return;

  try {
    await command.execute(message, args, client);
  } catch (error) {
    console.error(`Error in ${commandName}:`, error);
    message.reply('Something went wrong while running that command.').catch(() => {});
  }
});

// Global Crash Prevention
process.on('unhandledRejection', (error) => {
  console.error('Unhandled promise rejection:', error);
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught exception:', error);
});

client.login(process.env.DISCORD_TOKEN);
