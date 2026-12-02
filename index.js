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
  ActivityType,
} = require('discord.js');
const {
  grantPlayerExp,
  updateUser,
  getUser,
  randInt,
  EGG_ICON,
  getBanStatus,
  getBotMaintenance,
} = require('./utils/database');
const { DRAGONS, rollDragonStats } = require('./data/dragons');
const { EVENT_COIN_ICON, recordQuestAction } = require('./utils/klauss_event');

const OWNER_ID = '577718126611791872';
const STRICT_INTERACTION_MSG = 'You are not interacting this command';
const GLOBAL_COMMAND_COOLDOWN_MS = 5000;
const TESTER_HUNT_SECONDS = 2;
const NORMAL_HUNT_SECONDS = 6;

// Optional: Palitan ng Discord Custom Emojis (<:name:id>) kung gusto mo
const STATS_EMOJIS = {
  ping: '📡',
  community: '🌐',
  bio: '📜',
};

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

client.commands = new Collection();
const prefix = '.';
let lastKnownPlayerCount = -1;

// Stores messageId -> ownerUserId for all command messages with buttons/select menus
const commandMessageOwners = new Map();

// Strict 5-second command cooldown tracker per userId
const userCommandCooldowns = new Map();

function getHuntSearchSeconds(userId) {
  try {
    const u = getUser(userId);
    return u?.testerMode ? TESTER_HUNT_SECONDS : NORMAL_HUNT_SECONDS;
  } catch {
    return NORMAL_HUNT_SECONDS;
  }
}

client.getHuntSearchSeconds = getHuntSearchSeconds;

function trackCommandMessageOwner(sentMsg, ownerId) {
  if (!sentMsg || !sentMsg.id) return;
  if (Array.isArray(sentMsg.components) && sentMsg.components.length > 0) {
    commandMessageOwners.set(sentMsg.id, String(ownerId));
    // Auto-cleanup after 15 minutes para hindi mapuno ang RAM
    setTimeout(() => {
      commandMessageOwners.delete(sentMsg.id);
    }, 15 * 60 * 1000);
  }
}

// Binibilang ang total users na nakapaglaro mula sa players.json / users.json
function getTotalPlayersCount() {
  const possiblePaths = [
    path.join(__dirname, 'data', 'players.json'),
    path.join(__dirname, 'players.json'),
    path.join(__dirname, 'users.json'),
    path.join(__dirname, 'data', 'users.json'),
    path.join(__dirname, 'utils', 'users.json'),
  ];

  for (const filePath of possiblePaths) {
    if (fs.existsSync(filePath)) {
      try {
        const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        if (Array.isArray(raw)) return raw.length;
        if (raw && typeof raw === 'object') {
          if (raw.users && typeof raw.users === 'object') {
            return Object.keys(raw.users).length;
          }
          return Object.keys(raw).length;
        }
      } catch (err) {
        console.warn(`Could not read ${filePath}:`, err.message);
      }
    }
  }
  return 0;
}

// Naglalagay ng total users at server count sa mismong Discord Bot Status
async function updateBotPresence(force = false) {
  if (!client.user) return;
  const serverCount = client.guilds.cache.size;
  const totalPlayers = getTotalPlayersCount();

  if (!force && totalPlayers === lastKnownPlayerCount) return;
  lastKnownPlayerCount = totalPlayers;

  client.user.setPresence({
    activities: [
      {
        name: `🐉 ${totalPlayers.toLocaleString()} Users | ${serverCount.toLocaleString()} Servers`,
        type: ActivityType.Custom,
      },
    ],
    status: 'online',
  });
}

const EGG_RARITY_ODDS = [
  { rarity: 'COMMON', chance: 45 },
  { rarity: 'RARE', chance: 20 },
  { rarity: 'EPIC', chance: 13 },
  { rarity: 'LEGENDARY', chance: 8 },
  { rarity: 'MYTHIC', chance: 1.2 },
];

function rollEggDragonSpecies() {
  const totalWeight = EGG_RARITY_ODDS.reduce((sum, item) => sum + item.chance, 0);
  let pick = Math.random() * totalWeight;
  let chosenRarity = 'COMMON';

  for (const item of EGG_RARITY_ODDS) {
    if (pick < item.chance) {
      chosenRarity = item.rarity;
      break;
    }
    pick -= item.chance;
  }

  const matching = DRAGONS.filter((d) => d.rarity === chosenRarity);
  if (matching.length > 0) {
    return matching[randInt(0, matching.length - 1)];
  }
  return DRAGONS[0];
}

function advanceHatchingEggsOnEncounter(userId) {
  const hatchedDragons = [];

  updateUser(userId, (user) => {
    user.encountersCount = Number(user.encountersCount || 0) + 1;
    const eggs = Array.isArray(user.eggs) ? user.eggs : [];
    const remainingEggs = [];

    for (const egg of eggs) {
      if (!egg) continue;
      if (egg.status !== 'hatching') {
        remainingEggs.push(egg);
        continue;
      }

      const required = Math.max(1, Math.min(20, Number(egg.encountersRequired || randInt(1, 20))));
      const nextProgress = Number(egg.encountersProgress || 0) + 1;

      if (nextProgress >= required) {
        const species = rollEggDragonSpecies();
        const baseStats = rollDragonStats(species.rarity, 1, false);
        const id = Number(user.nextDragonId || 1);
        const created = {
          id,
          speciesId: species.id,
          name: species.name,
          icon: species.icon,
          rarity: species.rarity,
          shiny: false,
          lunar: false,
          betaBadge: false,
          rebirths: 0,
          level: 1,
          xp: 0,
          baseStats,
          basePower: randInt(1197, 23813),
          caughtAt: new Date().toLocaleString('en-US', {
            year: 'numeric',
            month: 'short',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          }),
        };

        user.dragons.push(created);
        if (!user.activeDragonId) {
          user.activeDragonId = created.id;
        }
        user.nextDragonId = id + 1;
        hatchedDragons.push(created);
      } else {
        remainingEggs.push({
          ...egg,
          encountersRequired: required,
          encountersProgress: nextProgress,
        });
      }
    }

    user.eggs = remainingEggs;
    return user;
  });

  return hatchedDragons;
}

async function processPlayerProgression(message, userId, xpGain, isHuntEncounter = false) {
  const levelUps = grantPlayerExp(userId, xpGain);
  const hatchedDragons = isHuntEncounter ? advanceHatchingEggsOnEncounter(userId) : [];

  await updateBotPresence(false).catch(() => {});

  for (const lu of levelUps) {
    const lvlEmbed = new EmbedBuilder()
      .setColor(0x2ecc71)
      .setTitle('🎉 Player Level Up!')
      .setDescription(
        `${message.author} reached **Player Level ${lu.newLevel}**!\n` +
          `Reward: **${lu.reward.label}**`
      );
    await message.channel.send({ embeds: [lvlEmbed] }).catch(() => {});
  }

  for (const dragon of hatchedDragons) {
    const hatchEmbed = new EmbedBuilder()
      .setColor(0xf1c40f)
      .setTitle(`${EGG_ICON} Dragon Egg Hatched!`)
      .setDescription(
        `${message.author} hatched **${dragon.name}** ${dragon.icon} (\`#${dragon.id}\` • Lv.${dragon.level})!`
      );
    await message.channel.send({ embeds: [hatchEmbed] }).catch(() => {});
  }
}

// Levenshtein distance for typo suggestions (e.g., .cok -> .col)
function levenshteinDistance(a = '', b = '') {
  const s = String(a).toLowerCase();
  const t = String(b).toLowerCase();
  const dp = Array.from({ length: s.length + 1 }, () => new Array(t.length + 1).fill(0));

  for (let i = 0; i <= s.length; i += 1) dp[i][0] = i;
  for (let j = 0; j <= t.length; j += 1) dp[0][j] = j;

  for (let i = 1; i <= s.length; i += 1) {
    for (let j = 1; j <= t.length; j += 1) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[s.length][t.length];
}

function getAllRegisteredCommandTriggers() {
  const triggers = new Set(['ping', 'botinfo']);
  for (const cmd of client.commands.values()) {
    if (cmd.name) triggers.add(String(cmd.name).toLowerCase());
    if (Array.isArray(cmd.aliases)) {
      for (const alias of cmd.aliases) {
        if (alias) triggers.add(String(alias).toLowerCase());
      }
    }
  }
  return Array.from(triggers);
}

function findClosestCommandSuggestion(typedName) {
  const query = String(typedName || '').toLowerCase();
  if (!query || query.length < 2) return null;

  const candidates = getAllRegisteredCommandTriggers();
  let best = null;
  let bestScore = Infinity;

  for (const cand of candidates) {
    const dist = levenshteinDistance(query, cand);
    const maxAllowed = query.length <= 3 ? 1 : 2;
    if (dist <= maxAllowed && dist < bestScore) {
      bestScore = dist;
      best = cand;
    }
  }

  return best ? `${prefix}${best}` : null;
}

// Safely load all commands from ./commands
const commandsPath = path.join(__dirname, 'commands');
if (fs.existsSync(commandsPath)) {
  const commandFiles = fs.readdirSync(commandsPath).filter((file) => file.endsWith('.js'));
  for (const file of commandFiles) {
    try {
      const command = require(path.join(commandsPath, file));
      if (command && command.name && typeof command.execute === 'function') {
        client.commands.set(String(command.name).toLowerCase(), command);
      }
    } catch (err) {
      console.warn(`Skipped loading ${file}:`, err.message);
    }
  }
}

client.once('clientReady', async () => {
  console.log(`Online as ${client.user.tag} | Loaded ${client.commands.size} commands.`);
  await updateBotPresence(true).catch(() => {});
  setInterval(() => {
    updateBotPresence(true).catch(() => {});
  }, 5 * 60 * 1000);
});

// Global Strict Interaction Guard para sa lahat ng commands na may buttons/menus
client.on('interactionCreate', async (interaction) => {
  if (!interaction.isMessageComponent()) return;

  // Exceptions: trade buttons (dalawang players) at welcome guide buttons
  if (
    interaction.customId === 'trade_confirm' ||
    interaction.customId === 'trade_cancel' ||
    interaction.customId === 'welcome_guide' ||
    interaction.customId === 'welcome_commands'
  ) {
    return;
  }

  const msgId = interaction.message?.id;
  if (!msgId || !commandMessageOwners.has(msgId)) return;

  const expectedOwnerId = commandMessageOwners.get(msgId);
  if (String(interaction.user.id) !== expectedOwnerId) {
    return interaction.reply({
      content: STRICT_INTERACTION_MSG,
      ephemeral: true,
    }).catch(() => {});
  }
});

// Automatic Welcome & Starter Guide when added to a server
client.on('guildCreate', async (guild) => {
  await updateBotPresence(true).catch(() => {});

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

    const huntSecs = NORMAL_HUNT_SECONDS;
    const welcomeEmbed = new EmbedBuilder()
      .setColor(0x9b59b6)
      .setTitle(`A Rift Has Opened! ${client.user.username} Has Arrived`)
      .setDescription(
        `Track wild dragons across the wilds, seal them with **Talismans**, level up your squad, and battle rival tamers!\n\n` +
          `**How to Start:**\n` +
          `1️⃣ Type \`.dragonhunt\` or \`.dh\` to search for ${huntSecs} seconds.\n` +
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
            `• **Hunt (\`.dh\`):** Search for ${huntSecs} seconds to find a Wild Dragon, a Lost Treasure (\`.pickup\`), or nothing.\n` +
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

client.on('guildDelete', async () => {
  await updateBotPresence(true).catch(() => {});
});

// Prefix Command Handler (.) + Chat EXP + Daily Event Quest Tracking
client.on('messageCreate', async (message) => {
  if (message.author.bot) return;

  const isOwner = String(message.author.id) === OWNER_ID;
  const isCommand = message.content.startsWith(prefix) && !message.content.startsWith('..');

  // 1. Global Maintenance Mode Check (.admin disable / .admin enable)
  const maintenance = getBotMaintenance();
  if (maintenance.disabled && !isOwner) {
    if (isCommand) {
      return message
        .reply(`🔧 **Maintenance Mode:** ${maintenance.reason}`)
        .catch(() => {});
    }
    return;
  }

  // 2. Global Bot-Level Ban Check (.admin ban / .admin unban)
  if (!isOwner) {
    const banCheck = getBanStatus(message.author.id);
    if (banCheck.banned) {
      if (isCommand) {
        const untilText = banCheck.ban.permanent
          ? 'Permanent'
          : `Until <t:${Math.floor(Number(banCheck.ban.expiresAt) / 1000)}:R>`;
        return message
          .reply(
            `⛔ You are banned from using this bot.\n• **Duration:** ${untilText}\n• **Reason:** ${banCheck.ban.reason}`
          )
          .catch(() => {});
      }
      return;
    }
  }

  if (!isCommand) {
    await processPlayerProgression(message, message.author.id, randInt(10, 20), false).catch(() => {});
    const questRes = recordQuestAction(message.author.id, 'chat', 1);
    if (questRes.newlyCompleted.length > 0) {
      const totalReward = questRes.newlyCompleted.reduce((sum, q) => sum + Number(q.reward || 0), 0);
      updateUser(message.author.id, (u) => {
        u.eventCoins = Number(u.eventCoins || 0) + totalReward;
        return u;
      });
      const titles = questRes.newlyCompleted.map((q) => `\`#${q.index}\` ${q.label}`).join(', ');
      await message.channel
        .send(
          `🎄 ${message.author} completed daily event quest(s): ${titles} and earned **+${totalReward}** ${EVENT_COIN_ICON}!`
        )
        .catch(() => {});
    }
    return;
  }

  // 3. Strict 5-Second Global Command Cooldown for all non-owner users
  if (!isOwner) {
    const uid = String(message.author.id);
    const now = Date.now();
    const lastUsedAt = Number(userCommandCooldowns.get(uid) || 0);
    const elapsed = now - lastUsedAt;

    if (elapsed < GLOBAL_COMMAND_COOLDOWN_MS) {
      const remainingSec = ((GLOBAL_COMMAND_COOLDOWN_MS - elapsed) / 1000).toFixed(1);
      return message
        .reply(`⏳ Slow down! Please wait **${remainingSec}s** before using another command.`)
        .catch(() => {});
    }

    userCommandCooldowns.set(uid, now);
  }

  const args = message.content.slice(prefix.length).trim().split(/ +/);
  const commandName = args.shift()?.toLowerCase();
  if (!commandName) return;

  // Built-in .ping / .botinfo command
  if (['ping', 'botinfo'].includes(commandName)) {
    const sent = await message.reply('Checking bot status...').catch(() => null);
    if (!sent) return;

    const roundtripPing = Math.max(0, sent.createdTimestamp - message.createdTimestamp);
    const wsPing = Math.max(0, Math.round(client.ws.ping));
    const serverCount = client.guilds.cache.size;
    const totalPlayers = getTotalPlayersCount();

    const app = await client.application?.fetch().catch(() => null);
    const botBio =
      app?.description && app.description.trim().length > 0
        ? app.description.trim()
        : 'Hunt wild dragons, seal them with talismans, level up your squad, and trade with other players.';

    const statsEmbed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle(`${client.user.username} — BOT STATUS`)
      .setThumbnail(client.user.displayAvatarURL())
      .setDescription(`${STATS_EMOJIS.bio} **Bio:**\n${botBio}`)
      .addFields(
        {
          name: `${STATS_EMOJIS.ping} Ping Status`,
          value: `**Bot Ping:** \`${roundtripPing}ms\`\n**API Ping:** \`${wsPing}ms\``,
          inline: true,
        },
        {
          name: `${STATS_EMOJIS.community} Bot Stats`,
          value: `**Users:** \`${totalPlayers.toLocaleString()}\`\n**Servers:** \`${serverCount.toLocaleString()}\``,
          inline: true,
        }
      )
      .setFooter({ text: `Requested by ${message.author.username}` })
      .setTimestamp();

    await sent.edit({ content: null, embeds: [statsEmbed] }).catch(() => {});
    return;
  }

  const command =
    client.commands.get(commandName) ||
    client.commands.find((cmd) => Array.isArray(cmd.aliases) && cmd.aliases.includes(commandName));

  if (!command) {
    const suggestion = findClosestCommandSuggestion(commandName);
    if (suggestion) {
      return message.reply(`Oops! Do you mean \`${suggestion}\`?`).catch(() => {});
    }
    return;
  }

  // I-wrap ang message.reply at message.channel.send para ma-track lahat ng interactive components
  const authorId = String(message.author.id);
  const originalReply = message.reply.bind(message);
  const originalSend = message.channel.send.bind(message.channel);

  message.reply = async (...replyArgs) => {
    const sent = await originalReply(...replyArgs);
    trackCommandMessageOwner(sent, authorId);
    return sent;
  };

  message.channel.send = async (...sendArgs) => {
    const sent = await originalSend(...sendArgs);
    trackCommandMessageOwner(sent, authorId);
    return sent;
  };

  try {
    await command.execute(message, args, client);
    const isHuntCommand =
      command.name === 'dragonhunt' || ['dh', 'hunt'].includes(commandName);
    await processPlayerProgression(message, message.author.id, randInt(15, 25), isHuntCommand).catch(() => {});
  } catch (error) {
    console.error(`Error in ${commandName}:`, error);
    originalReply('Something went wrong while running that command.').catch(() => {});
  } finally {
    message.channel.send = originalSend;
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

module.exports = {
  getHuntSearchSeconds,
  GLOBAL_COMMAND_COOLDOWN_MS,
  TESTER_HUNT_SECONDS,
  NORMAL_HUNT_SECONDS,
};
