const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require('discord.js');
const { getUser, updateUser, REBIRTH_ICON } = require('../utils/database');
const {
  RARITIES,
  getScaledStats,
  getDragonTpsPercentage,
  getXpRequiredForLevel,
} = require('../data/dragons');
const { FOODS, CURRENCY_ICONS } = require('../data/item');

const MAX_LEVEL = 50;

function getDragonEmojiUrl(dragon) {
  if (!dragon || typeof dragon !== 'object') return null;
  if (typeof dragon.imageUrl === 'string' && dragon.imageUrl.trim()) return dragon.imageUrl.trim();
  if (typeof dragon.image === 'string' && dragon.image.trim()) return dragon.image.trim();
  const match = String(dragon.icon || '').match(/^<(a)?:\w+:(\d+)>$/);
  return match ? `https://cdn.discordapp.com/emojis/${match[2]}.${match[1] ? 'gif' : 'png'}?size=512` : null;
}

function applyXpToDragon(dragon, xpAmount) {
  let currentLevel = dragon.level || 1;
  let currentXp = (dragon.xp || 0) + xpAmount;

  while (currentLevel < MAX_LEVEL) {
    const needed = getXpRequiredForLevel(currentLevel);
    if (currentXp >= needed) {
      currentXp -= needed;
      currentLevel += 1;
    } else {
      break;
    }
  }

  if (currentLevel >= MAX_LEVEL) {
    currentLevel = MAX_LEVEL;
    currentXp = Math.min(currentXp, getXpRequiredForLevel(MAX_LEVEL));
  }

  dragon.level = currentLevel;
  dragon.xp = currentXp;
  return dragon;
}

function buildProfileEmbed(dragon) {
  const rarityInfo = RARITIES[dragon.rarity] || RARITIES.COMMON;
  const neededXp = getXpRequiredForLevel(dragon.level || 1);
  const shinyIcon = dragon.shiny ? ` ${CURRENCY_ICONS.shiny}` : '';
  const rebirthCount = Math.max(0, Math.min(5, Number(dragon.rebirths || 0)));
  const rebirthLine = rebirthCount > 0 ? `\n${REBIRTH_ICON.repeat(rebirthCount)}` : '';

  const embed = new EmbedBuilder()
    .setColor(rarityInfo.color)
    .setDescription(
      `**Name:** ${dragon.name}${shinyIcon}\n` +
        `**Tier:** ${rarityInfo.icon}\n` +
        `**Xp:** ${(dragon.xp || 0).toLocaleString()}/${neededXp.toLocaleString()}\n` +
        `**Level:** ${dragon.level || 1}/${MAX_LEVEL}` +
        `${rebirthLine}\n\n` +
        `**ID:** ${dragon.id}\n` +
        `**First Caught:** ${dragon.caughtAt || 'Unknown'}`
    );

  const imageUrl = getDragonEmojiUrl(dragon);
  if (imageUrl) embed.setImage(imageUrl);

  return embed;
}

function buildStatsEmbed(dragon) {
  const rarityInfo = RARITIES[dragon.rarity] || RARITIES.COMMON;
  const scaled = getScaledStats(dragon);
  const tpsPct = getDragonTpsPercentage(dragon);
  const shinyIcon = dragon.shiny ? ` ${CURRENCY_ICONS.shiny}` : '';

  const embed = new EmbedBuilder()
    .setColor(rarityInfo.color)
    .setDescription(
      `**Name:** ${dragon.name}${shinyIcon}\n` +
        `**Tier:** ${rarityInfo.icon}\n\n` +
        `**HP:** ${scaled.hp}\n` +
        `**ATK:** ${scaled.atk}\n` +
        `**DEF:** ${scaled.def}\n` +
        `**SPD:** ${scaled.spd}\n` +
        `**TPS:** ${tpsPct}%`
    );

  const imageUrl = getDragonEmojiUrl(dragon);
  if (imageUrl) embed.setImage(imageUrl);

  return embed;
}

function buildActionRow() {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('dprof_feed')
      .setEmoji(CURRENCY_ICONS.feed)
      .setLabel('Feed')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId('dprof_stats')
      .setEmoji(CURRENCY_ICONS.stats)
      .setLabel('stats')
      .setStyle(ButtonStyle.Primary)
  );
}

function buildFoodSelectionRow(userItems) {
  const foodKeys = ['apple', 'bread', 'golden_apple', 'rainbow_apple'];
  const row = new ActionRowBuilder();

  for (const key of foodKeys) {
    const food = FOODS[key];
    const qty = (userItems && userItems[key]) || 0;
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`feed_${key}`)
        .setEmoji(food.icon)
        .setLabel(`${food.name} (${qty})`)
        .setStyle(qty > 0 ? ButtonStyle.Secondary : ButtonStyle.Danger)
        .setDisabled(qty <= 0)
    );
  }

  return row;
}

module.exports = {
  name: 'dragon',
  aliases: ['dinfo', 'dprofile'],
  description: 'Inspect a dragon profile, feed it to level up, or view its stats',
  async execute(message, args) {
    const userId = message.author.id;
    const user = getUser(userId);

    const rawId = args[0]?.replace('#', '');
    const equippedDragon =
      typeof user.activeDragonId === 'number'
        ? user.dragons.find((d) => Number(d.id) === Number(user.activeDragonId))
        : null;
    const dragonId = rawId
      ? parseInt(rawId, 10)
      : equippedDragon?.id ?? user.dragons[0]?.id;

    if (!dragonId || Number.isNaN(dragonId)) {
      return message.reply('Specify a Dragon ID! Example: `.dragon 1`');
    }

    const dragonIndex = user.dragons.findIndex((d) => Number(d.id) === dragonId);
    if (dragonIndex === -1) {
      return message.reply(`You don't own a dragon with ID \`#${dragonId}\`.`);
    }

    let currentDragon = user.dragons[dragonIndex];

    const msg = await message.reply({
      embeds: [buildProfileEmbed(currentDragon)],
      components: [buildActionRow()],
    });

    const collector = msg.createMessageComponentCollector({
      filter: (i) => i.user.id === userId,
      time: 90000,
    });

    collector.on('collect', async (interaction) => {
      const latestUser = getUser(userId);
      const idx = latestUser.dragons.findIndex((d) => Number(d.id) === dragonId);
      if (idx === -1) {
        return interaction.update({
          content: 'Dragon no longer exists in your collection.',
          embeds: [],
          components: [],
        });
      }

      currentDragon = latestUser.dragons[idx];

      if (interaction.customId === 'dprof_stats') {
        await interaction.update({
          embeds: [buildStatsEmbed(currentDragon)],
          components: [buildActionRow()],
        });
        return;
      }

      if (interaction.customId === 'dprof_feed') {
        if ((currentDragon.level || 1) >= MAX_LEVEL) {
          return interaction.reply({
            content: `**${currentDragon.name}** is already at **Max Level (${MAX_LEVEL})**!`,
            ephemeral: true,
          });
        }

        const foodRow = buildFoodSelectionRow(latestUser.items);
        const backRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId('dprof_back')
            .setLabel('Back to Profile')
            .setStyle(ButtonStyle.Secondary)
        );

        await interaction.update({
          content: `Select which food to feed **${currentDragon.name}** (\`#${currentDragon.id}\`):`,
          embeds: [buildProfileEmbed(currentDragon)],
          components: [foodRow, backRow],
        });
        return;
      }

      if (interaction.customId === 'dprof_back') {
        await interaction.update({
          content: null,
          embeds: [buildProfileEmbed(currentDragon)],
          components: [buildActionRow()],
        });
        return;
      }

      if (interaction.customId.startsWith('feed_')) {
        const foodKey = interaction.customId.replace('feed_', '');
        const food = FOODS[foodKey];
        const qty = (latestUser.items && latestUser.items[foodKey]) || 0;

        if (!food || qty <= 0) {
          return interaction.reply({
            content: 'You do not have any of that food left!',
            ephemeral: true,
          });
        }

        const oldLevel = currentDragon.level || 1;
        const updatedDragon = applyXpToDragon({ ...currentDragon }, food.xpGain);

        updateUser(userId, (u) => {
          u.items[foodKey] = Math.max(0, (u.items[foodKey] || 0) - 1);
          const targetIdx = u.dragons.findIndex((d) => Number(d.id) === dragonId);
          if (targetIdx !== -1) {
            u.dragons[targetIdx] = updatedDragon;
          }
          return u;
        });

        currentDragon = updatedDragon;
        const leveledUpMsg =
          updatedDragon.level > oldLevel
            ? `🎉 **Level Up!** **${updatedDragon.name}** reached **Level ${updatedDragon.level}**!`
            : `Fed **${food.name}** ${food.icon} (+${food.xpGain} XP) to **${updatedDragon.name}**.`;

        await interaction.update({
          content: leveledUpMsg,
          embeds: [buildProfileEmbed(currentDragon)],
          components: [buildActionRow()],
        });
      }
    });

    collector.on('end', () => {
      msg.edit({ components: [] }).catch(() => {});
    });
  },
};