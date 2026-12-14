require('dotenv').config();
const fs = require('fs');
const path = require('path');
const {
  Client,
  Collection,
  GatewayIntentBits,
  Options,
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
  syncUserActivityAndMps,
} = require('./utils/database');
const { DRAGONS, rollDragonStats } = require('./data/dragons');
const { EVENT_COIN_ICON, recordQuestAction } = require('./utils/klauss_event');
const {
  canManageGuildCommands,
  isCommandAllowedInGuildChannel,
} = require('./utils/guild_controls');
const { handleDevReleaseCommands } = require('./commands/admin');

const OWNER_ID = '577718126611791872';
const STRICT_INTERACTION_MSG = 'You are not interacting this command';
const GLOBAL_COMMAND_COOLDOWN_MS = 5000;
const TESTER_HUNT_SECONDS = 2;
const NORMAL_HUNT_SECONDS = 6;
const PREFIX = '.';

const DEV_RELEASE_COMMANDS = new Set([
  'devsmode',
  'devreleasebeta',
  'devrb',
  'devreleasemain',
  'devrm',
  'devadddragon',
  'devaddrarity',
  'devlistunreleased',
]);

const COMMAND_SHORTCUTS = {
  // Hunting & Dragons
  h: 'dragonhunt',
  dh: 'dragonhunt',
  hunt: 'dragonhunt',
  pu: 'pickup',
  col: 'collection',
  box: 'collection',
  drag: 'dragon',
  dr: 'dragon',
  d: 'dragon',
  t: 'team',
  f: 'feed',
  rb: 'rebirth',
  e: 'egg',
  eggs: 'egg',
  hatch: 'egg',

  // Adventure & Combat
  j: 'journey',
  realm: 'journey',
  b: 'battle',
  duel: 'battle',

  // Economy, NPCs & Shop
  bal: 'balance',
  s: 'shop',
  exchange: 'shop',
  exchangeshop: 'shop',
  inv: 'inventory',
  bag: 'inventory',
  tr: 'trade',
  sell: 'sell',
  use: 'use',
  equip: 'equip',
  eq: 'equip',
  upg: 'upgrade',
  upgrades: 'upgrade',
  vnpc: 'npc',
  spawnpc: 'npc',
  enpc: 'npc',
  npcs: 'npc',
  trr: 'trr',

  // Profile, Rankings & Info
  p: 'profile',
  me: 'profile',
  lb: 'leaderboard',
  top: 'leaderboard',
  q: 'quest',
  ev: 'event',
  hlp: 'help',
  cmds: 'help',
  ab: 'about',
  cc: 'channelcmd',
};

const STATS_EMOJIS = { ping: '📡', community: '🌐', bio: '📜' };

const EGG_RARITY_ODDS = [
  { rarity: 'COMMON', chance: 45 },
  { rarity: 'RARE', chance: 20 },
  { rarity: 'EPIC', chance: 13 },
  { rarity: 'LEGENDARY', chance: 8 },
  { rarity: 'MYTHIC', chance: 1.2 },
];

const EXEMPT_INTERACTION_IDS = new Set([
  'trade_confirm',
  'trade_cancel',
  'welcome_guide',
  'welcome_commands',
  'duel_accept',
  'duel_decline',
  'battle_accept',
  'battle_decline',
  'vnpc_back_list',
  'npc_inv_back',
]);

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
  makeCache: Options.cacheWithLimits({
    ...Options.DefaultMakeCacheSettings,
    MessageManager: 10,
    GuildMemberManager: 25,
    UserManager: 50,
    PresenceManager: 0,
    ReactionManager: 0,
    VoiceStateManager: 0,
    GuildEmojiManager: 0,
    ThreadManager: 0,
  }),
  sweepers: {
    ...Options.DefaultSweeperSettings,
    messages: {
      interval: 300,
      lifetime: 600,
    },
    users: {
      interval: 600,
      filter: () => (user) => user.id !== user.client.user.id,
    },
  },
});

client.commands = new Collection();
let lastKnownPlayerCount = -1;

const commandMessageOwners = new Map();
const userCommandCooldowns = new Map();

function makeAuthor(botClient, suffix = 'System') {
  return {
    name: `${botClient?.user?.username || 'Dragon Hunt'} • ${suffix}`,
    iconURL: botClient?.user?.displayAvatarURL?.({ size: 128 }) || undefined,
    url: null,
  };
}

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
    setTimeout(() => {
      commandMessageOwners.delete(sentMsg.id);
    }, 15 * 60 * 1000);
  }
}

function getTotalPlayersCount() {
  const paths = [
    path.join(__dirname, 'data', 'players.json'),
    path.join(__dirname, 'players.json'),
    path.join(__dirname, 'users.json'),
    path.join(__dirname, 'data', 'users.json'),
    path.join(__dirname, 'utils', 'users.json'),
  ];

  for (const filePath of paths) {
    if (!fs.existsSync(filePath)) continue;
    try {
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (Array.isArray(raw)) return raw.length;
      if (raw && typeof raw === 'object') {
        const map = raw.users && typeof raw.users === 'object' ? raw.users : raw;
        return Object.keys(map).length;
      }
    } catch (err) {
      console.warn(`Could not read ${filePath}:`, err.message);
    }
  }
  return 0;
}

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

function rollEggDragonSpecies() {
  const totalWeight = EGG_RARITY_ODDS.reduce((s, item) => s + item.chance, 0);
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
  return matching.length > 0 ? matching[randInt(0, matching.length - 1)] : DRAGONS[0];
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

      const required = Math.max(
        1,
        Math.min(20, Number(egg.encountersRequired || randInt(1, 20)))
      );
      const nextProgress = Number(egg.encountersProgress || 0) + 1;

      if (nextProgress >= required) {
        const species = rollEggDragonSpecies();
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
          customStats: species.customStats || null,
          rebirths: 0,
          level: 1,
          xp: 0,
          baseStats: rollDragonStats(
            species.rarity,
            1,
            false,
            0,
            false,
            species.customStats || null
          ),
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
        if (!user.activeDragonId) user.activeDragonId = created.id;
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

async function processPlayerProgression(message, userId, xpGain, isHunt = false) {
  const levelUps = grantPlayerExp(userId, xpGain);
  const hatchedDragons = isHunt ? advanceHatchingEggsOnEncounter(userId) : [];

  await updateBotPresence(false).catch(() => {});

  for (const lu of levelUps) {
    const lvlEmbed = new EmbedBuilder()
      .setColor(0x2ecc71)
      .setAuthor(makeAuthor(client, 'Progression'))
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
      .setAuthor(makeAuthor(client, 'Hatchery'))
      .setTitle(`${EGG_ICON} Dragon Egg Hatched!`)
      .setDescription(
        `${message.author} hatched **${dragon.name}** ${dragon.icon} ` +
          `(\`#${dragon.id}\` • Lv.${dragon.level})!`
      );
    await message.channel.send({ embeds: [hatchEmbed] }).catch(() => {});
  }
}

function levenshteinDistance(a = '', b = '') {
  const s = String(a).toLowerCase();
  const t = String(b).toLowerCase();
  const dp = Array.from({ length: s.length + 1 }, () =>
    new Array(t.length + 1).fill(0)
  );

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
  const triggers = new Set(['ping', 'botinfo', ...DEV_RELEASE_COMMANDS]);
  for (const [shortcut, target] of Object.entries(COMMAND_SHORTCUTS)) {
    if (client.commands.has(target)) {
      triggers.add(shortcut);
    }
  }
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

  return best ? `${PREFIX}${best}` : null;
}

const commandsPath = path.join(__dirname, 'commands');
if (fs.existsSync(commandsPath)) {
  const files = fs.readdirSync(commandsPath).filter((f) => f.endsWith('.js'));
  for (const file of files) {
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

client.on('interactionCreate', async (interaction) => {
  if (!interaction.isMessageComponent()) return;
  if (EXEMPT_INTERACTION_IDS.has(interaction.customId)) return;

  const msgId = interaction.message?.id;
  if (!msgId || !commandMessageOwners.has(msgId)) return;

  const expectedOwnerId = commandMessageOwners.get(msgId);
  if (String(interaction.user.id) !== expectedOwnerId) {
    await interaction
      .reply({ content: STRICT_INTERACTION_MSG, ephemeral: true })
      .catch(() => {});
  }
});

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

    const welcomeEmbed = new EmbedBuilder()
      .setColor(0x9b59b6)
      .setAuthor(makeAuthor(client, 'Welcome'))
      .setTitle(`A Rift Has Opened! ${client.user.username} Has Arrived`)
      .setDescription(
        `Track wild dragons, seal them with **Talismans**, and battle rival tamers!\n\n` +
          `**How to Start:**\n` +
          `1️⃣ Type \`.dragonhunt\`, \`.dh\`, or \`.h\` to search for ${NORMAL_HUNT_SECONDS}s.\n` +
          `2️⃣ Check \`.col\` and \`.drag <id>\` to inspect or feed.\n` +
          `3️⃣ Set your squad with \`.t\` and try \`.j\` or \`.b\`.`
      )
      .setFooter({ text: 'Prefix: . • Type .help or .about to begin' });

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
            `• **Hunt (\`.h\` / \`.dh\`):** Search for ${NORMAL_HUNT_SECONDS}s for a dragon or treasure.\n` +
            `• **Train (\`.drag <id>\`):** Feed up to Lv. 50 (+5% HP/ATK/DEF per level).\n` +
            `• **Battle:** Build a 3-dragon \`.t\` for \`.j\` (Journey) or \`.b\` (Battle).`,
          ephemeral: true,
        });
      } else if (interaction.customId === 'welcome_commands') {
        await interaction.reply({
          content:
            `**Commands & Shortcuts:**\n` +
            `• **Hunt:** \`.h\` (\`.dh\`), \`.pu\`, \`.col\`, \`.drag\` (\`.dr\`)\n` +
            `• **NPC & Cash:** \`.spawnpc\`, \`.vnpc\`, \`.npc\`, \`.enpc\`, \`.irr\`, \`.trr\`, \`.upg\`\n` +
            `• **Shop:** \`.bal\`, \`.s\` (\`.shop\`), \`.buy\`, \`.inv\`, \`.tr\`\n` +
            `• **Battle & Info:** \`.t\` (\`.team\`), \`.j\` (\`.journey\`), \`.b\` (\`.battle\`), \`.p\`, \`.ab\`, \`.hlp\``,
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

client.on('messageCreate', async (message) => {
  if (message.author.bot) return;

  const isOwner = String(message.author.id) === OWNER_ID;
  const isCommand =
    message.content.startsWith(PREFIX) && !message.content.startsWith('..');

  const maintenance = getBotMaintenance();
  if (maintenance.disabled && !isOwner) {
    if (isCommand) {
      await message.channel
        .send(`🔧 **Maintenance Mode:** ${maintenance.reason}`)
        .catch(() => {});
    }
    return;
  }

  if (!isOwner) {
    const banCheck = getBanStatus(message.author.id);
    if (banCheck.banned) {
      if (isCommand) {
        const untilText = banCheck.ban.permanent
          ? 'Permanent'
          : `Until <t:${Math.floor(Number(banCheck.ban.expiresAt) / 1000)}:R>`;
        await message.channel
          .send(
            `⛔ ${message.author} is banned from using this bot.\n` +
              `• **Duration:** ${untilText}\n` +
              `• **Reason:** ${banCheck.ban.reason}`
          )
          .catch(() => {});
      }
      return;
    }
  }

  // Sync passive cash (MPS) & active played time on user activity
  try {
    syncUserActivityAndMps(message.author.id);
  } catch (err) {
    console.warn(`Failed to sync MPS/playtime for ${message.author.id}:`, err.message);
  }

  if (!isCommand) {
    await processPlayerProgression(message, message.author.id, randInt(10, 20), false)
      .catch(() => {});
    const questRes = recordQuestAction(message.author.id, 'chat', 1);
    if (questRes.newlyCompleted.length > 0) {
      const totalReward = questRes.newlyCompleted.reduce(
        (sum, q) => sum + Number(q.reward || 0),
        0
      );
      updateUser(message.author.id, (u) => {
        u.eventCoins = Number(u.eventCoins || 0) + totalReward;
        return u;
      });
      const titles = questRes.newlyCompleted
        .map((q) => `\`#${q.index}\` ${q.label}`)
        .join(', ');
      await message.channel
        .send(
          `🎄 ${message.author} completed daily event quest(s): ${titles} ` +
            `and earned **+${totalReward}** ${EVENT_COIN_ICON}!`
        )
        .catch(() => {});
    }
    return;
  }

  const args = message.content.slice(PREFIX.length).trim().split(/ +/);
  const rawCommandName = args.shift()?.toLowerCase();
  if (!rawCommandName) return;

  if (DEV_RELEASE_COMMANDS.has(rawCommandName)) {
    await handleDevReleaseCommands(message, rawCommandName, args, client);
    return;
  }

  const commandName = COMMAND_SHORTCUTS[rawCommandName] || rawCommandName;

  const isGuildStaff =
    Boolean(message.guild) && canManageGuildCommands(message.member);

  if (
    message.guild &&
    !isOwner &&
    !isGuildStaff &&
    commandName !== 'channelcmd'
  ) {
    const access = isCommandAllowedInGuildChannel(
      message.guild.id,
      message.channel.id,
      commandName
    );
    if (!access.allowed) {
      await message.channel
        .send(`🚫 ${message.author}, ${access.reason}`)
        .catch(() => {});
      return;
    }
  }

  if (!isOwner && rawCommandName !== 'spawnpc') {
    const uid = String(message.author.id);
    const now = Date.now();
    const lastUsedAt = Number(userCommandCooldowns.get(uid) || 0);
    const elapsed = now - lastUsedAt;

    if (elapsed < GLOBAL_COMMAND_COOLDOWN_MS) {
      const rem = ((GLOBAL_COMMAND_COOLDOWN_MS - elapsed) / 1000).toFixed(1);
      await message.channel
        .send(`⏳ ${message.author}, wait **${rem}s** before using another command.`)
        .catch(() => {});
      return;
    }

    userCommandCooldowns.set(uid, now);
  }

  if (['ping', 'botinfo'].includes(commandName)) {
    const sent = await message.channel.send('Checking bot status...').catch(() => null);
    if (!sent) return;

    const roundtripPing = Math.max(0, sent.createdTimestamp - message.createdTimestamp);
    const wsPing = Math.max(0, Math.round(client.ws.ping));
    const serverCount = client.guilds.cache.size;
    const totalPlayers = getTotalPlayersCount();

    const app = await client.application?.fetch().catch(() => null);
    const botBio =
      app?.description && app.description.trim().length > 0
        ? app.description.trim()
        : 'Hunt wild dragons, seal them with talismans, level up your squad, and trade.';

    const statsEmbed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setAuthor(makeAuthor(client, 'Bot Status'))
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
          value:
            `**Users:** \`${totalPlayers.toLocaleString()}\`\n` +
            `**Servers:** \`${serverCount.toLocaleString()}\``,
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
    client.commands.find(
      (cmd) => Array.isArray(cmd.aliases) && cmd.aliases.includes(commandName)
    );

  if (!command) {
    const suggestion = findClosestCommandSuggestion(rawCommandName);
    if (suggestion) {
      await message.channel
        .send(`Oops! Do you mean \`${suggestion}\`?`)
        .catch(() => {});
    }
    return;
  }

  const authorId = String(message.author.id);
  const originalReply = message.reply.bind(message);
  const originalSend = message.channel.send.bind(message.channel);

  const sendAndTrack = async (...sendArgs) => {
    const sent = await originalSend(...sendArgs);
    trackCommandMessageOwner(sent, authorId);
    return sent;
  };

  message.reply = sendAndTrack;
  message.channel.send = sendAndTrack;

  try {
    await command.execute(message, args, client, rawCommandName);
    const isHuntCommand =
      command.name === 'dragonhunt' || ['dh', 'hunt', 'h'].includes(rawCommandName);
    await processPlayerProgression(
      message,
      message.author.id,
      randInt(15, 25),
      isHuntCommand
    ).catch(() => {});
  } catch (error) {
    console.error(`Error in ${commandName}:`, error);
    await originalSend('Something went wrong while running that command.').catch(() => {});
  } finally {
    message.reply = originalReply;
    message.channel.send = originalSend;
  }
});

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