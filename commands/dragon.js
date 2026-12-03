const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} = require('discord.js');
const { getUser, updateUser, REBIRTH_ICON } = require('../utils/database');
const {
  RARITIES,
  getScaledStats,
  getDragonTpsPercentage,
  getXpRequiredForLevel,
  formatDragonDisplayName,
} = require('../data/dragons');
const { FOODS, CURRENCY_ICONS } = require('../data/item');
const { recordQuestAction, EVENT_COIN_ICON } = require('../utils/klauss_event');

const MAX_LEVEL = 50;
const MAX_FEED_QTY = 100;

function getDragonEmojiUrl(dragon) {
  if (!dragon || typeof dragon !== 'object') return null;
  if (typeof dragon.imageUrl === 'string' && dragon.imageUrl.trim()) return dragon.imageUrl.trim();
  if (typeof dragon.image === 'string' && dragon.image.trim()) return dragon.image.trim();
  const match = String(dragon.icon || '').match(/^<(a)?:\w+:(\d+)>$/);
  return match ? `https://cdn.discordapp.com/emojis/${match[2]}.${match[1] ? 'gif' : 'png'}?size=512` : null;
}

function applyXpToDragon(dragon, xpAmount) {
  let currentLevel = Math.max(1, Number(dragon.level || 1));
  let currentXp = Math.max(0, Number(dragon.xp || 0)) + Number(xpAmount || 0);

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

  return {
    ...dragon,
    level: currentLevel,
    xp: currentXp,
  };
}

function buildProfileEmbed(dragon) {
  const rarityInfo = RARITIES[dragon.rarity] || RARITIES.COMMON;
  const neededXp = getXpRequiredForLevel(dragon.level || 1);
  const displayName = formatDragonDisplayName(dragon);
  const rebirthCount = Math.max(0, Math.min(5, Number(dragon.rebirths || 0)));
  const rebirthLine = rebirthCount > 0 ? `\n${REBIRTH_ICON.repeat(rebirthCount)}` : '';

  const embed = new EmbedBuilder()
    .setColor(rarityInfo.color)
    .setDescription(
      `**Name:** ${displayName}\n` +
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
  const displayName = formatDragonDisplayName(dragon);

  const embed = new EmbedBuilder()
    .setColor(rarityInfo.color)
    .setDescription(
      `**Name:** ${displayName}\n` +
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

function buildFoodSelectionRows(userItems, isMaxLevel = false) {
  const foodKeys = ['apple', 'bread', 'golden_apple', 'rainbow_apple'];
  const foodRow = new ActionRowBuilder();

  for (const key of foodKeys) {
    const food = FOODS[key];
    const qty = Number((userItems && userItems[key]) || 0);
    foodRow.addComponents(
      new ButtonBuilder()
        .setCustomId(`select_food_${key}`)
        .setEmoji(food.icon)
        .setLabel(`${food.name} (${qty})`)
        .setStyle(qty > 0 && !isMaxLevel ? ButtonStyle.Secondary : ButtonStyle.Danger)
        .setDisabled(qty <= 0 || isMaxLevel)
    );
  }

  const backRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('dprof_back')
      .setLabel('Back to Profile')
      .setStyle(ButtonStyle.Secondary)
  );

  return [foodRow, backRow];
}

function buildQuantityRows(foodKey, ownedQty, isMaxLevel = false) {
  const maxAllowed = Math.max(0, Math.min(MAX_FEED_QTY, Number(ownedQty || 0)));

  const qtyRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`feedqty_${foodKey}_1`)
      .setLabel('Feed x1')
      .setStyle(ButtonStyle.Success)
      .setDisabled(isMaxLevel || maxAllowed < 1),
    new ButtonBuilder()
      .setCustomId(`feedqty_${foodKey}_5`)
      .setLabel('Feed x5')
      .setStyle(ButtonStyle.Success)
      .setDisabled(isMaxLevel || maxAllowed < 5),
    new ButtonBuilder()
      .setCustomId(`feedqty_${foodKey}_10`)
      .setLabel('Feed x10')
      .setStyle(ButtonStyle.Success)
      .setDisabled(isMaxLevel || maxAllowed < 10),
    new ButtonBuilder()
      .setCustomId(`feedqty_${foodKey}_${maxAllowed}`)
      .setLabel(`Max (${maxAllowed})`)
      .setStyle(ButtonStyle.Primary)
      .setDisabled(isMaxLevel || maxAllowed < 1),
    new ButtonBuilder()
      .setCustomId(`feedcustom_${foodKey}`)
      .setLabel('Custom (1-100)')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(isMaxLevel || maxAllowed < 1)
  );

  const navRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('dprof_feed')
      .setLabel('← Change Food')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('dprof_back')
      .setLabel('Back to Profile')
      .setStyle(ButtonStyle.Secondary)
  );

  return [qtyRow, navRow];
}

function executeFeedBatch(userId, dragonId, foodKey, requestedQty) {
  const latestUser = getUser(userId);
  const idx = latestUser.dragons.findIndex((d) => Number(d.id) === Number(dragonId));
  if (idx === -1) {
    return { error: 'Dragon no longer exists in your collection.' };
  }

  const targetDragon = latestUser.dragons[idx];
  const displayBefore = formatDragonDisplayName(targetDragon);
  if (Number(targetDragon.level || 1) >= MAX_LEVEL) {
    return { error: `**${displayBefore}** is already at **Max Level (${MAX_LEVEL})**!` };
  }

  const food = FOODS[foodKey];
  const ownedQty = Number((latestUser.items && latestUser.items[foodKey]) || 0);
  if (!food || ownedQty <= 0) {
    return { error: 'You do not have any of that food left!' };
  }

  const cleanQty = Math.max(1, Math.min(MAX_FEED_QTY, ownedQty, Math.floor(Number(requestedQty || 1))));
  const oldLevel = Number(targetDragon.level || 1);
  const totalXpGain = Number(food.xpGain || 0) * cleanQty;
  const updatedDragon = applyXpToDragon({ ...targetDragon }, totalXpGain);

  const questRes = recordQuestAction(userId, 'feed', cleanQty);
  const questCoins = (questRes.newlyCompleted || []).reduce(
    (sum, q) => sum + Number(q.reward || 0),
    0
  );

  let remainingFood = 0;
  updateUser(userId, (u) => {
    u.items = u.items || {};
    u.items[foodKey] = Math.max(0, Number(u.items[foodKey] || 0) - cleanQty);
    remainingFood = u.items[foodKey];

    if (questCoins > 0) {
      u.eventCoins = Number(u.eventCoins || 0) + questCoins;
    }

    const targetIdx = u.dragons.findIndex((d) => Number(d.id) === Number(dragonId));
    if (targetIdx !== -1) {
      u.dragons[targetIdx] = updatedDragon;
    }
    return u;
  });

  const displayName = formatDragonDisplayName(updatedDragon);
  const questNote =
    questCoins > 0 ? `\n${EVENT_COIN_ICON} Quest completed! **+${questCoins} Event Coins**` : '';
  const statusText =
    (updatedDragon.level > oldLevel
      ? `🎉 **Level Up!** Fed **${cleanQty}x ${food.name}** ${food.icon} (+${totalXpGain.toLocaleString()} XP) — **${displayName}** reached **Level ${updatedDragon.level}**!`
      : `Fed **${cleanQty}x ${food.name}** ${food.icon} (+${totalXpGain.toLocaleString()} XP) to **${displayName}**.`) +
    questNote;

  return {
    updatedDragon,
    remainingFood,
    statusText,
  };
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

    let currentDragon = { ...user.dragons[dragonIndex] };
    let selectedFoodKey = null;

    const msg = await message.reply({
      embeds: [buildProfileEmbed(currentDragon)],
      components: [buildActionRow()],
    });

    const collector = msg.createMessageComponentCollector({
      filter: (i) => i.user.id === userId,
      time: 120000,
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

      currentDragon = { ...latestUser.dragons[idx] };
      const isMaxLevel = Number(currentDragon.level || 1) >= MAX_LEVEL;

      if (interaction.customId === 'dprof_stats') {
        selectedFoodKey = null;
        await interaction.update({
          content: null,
          embeds: [buildStatsEmbed(currentDragon)],
          components: [buildActionRow()],
        });
        return;
      }

      if (interaction.customId === 'dprof_feed') {
        selectedFoodKey = null;
        if (isMaxLevel) {
          return interaction.reply({
            content: `**${formatDragonDisplayName(currentDragon)}** is already at **Max Level (${MAX_LEVEL})**!`,
            ephemeral: true,
          });
        }

        await interaction.update({
          content: `Select which food to feed **${formatDragonDisplayName(currentDragon)}** (\`#${currentDragon.id}\`):`,
          embeds: [buildProfileEmbed(currentDragon)],
          components: buildFoodSelectionRows(latestUser.items, isMaxLevel),
        });
        return;
      }

      if (interaction.customId === 'dprof_back') {
        selectedFoodKey = null;
        await interaction.update({
          content: null,
          embeds: [buildProfileEmbed(currentDragon)],
          components: [buildActionRow()],
        });
        return;
      }

      // Step 1: Select food type -> stay in feed mode and show quantity options (1 to 100)
      if (interaction.customId.startsWith('select_food_')) {
        const foodKey = interaction.customId.replace('select_food_', '');
        const food = FOODS[foodKey];
        const ownedQty = Number((latestUser.items && latestUser.items[foodKey]) || 0);

        if (!food || ownedQty <= 0) {
          return interaction.reply({
            content: 'You do not have any of that food left!',
            ephemeral: true,
          });
        }

        selectedFoodKey = foodKey;
        await interaction.update({
          content: `Feeding **${food.name}** ${food.icon} (+${food.xpGain} XP each) to **${formatDragonDisplayName(currentDragon)}** • Owned: **${ownedQty}** (Max **${MAX_FEED_QTY}** per feed):`,
          embeds: [buildProfileEmbed(currentDragon)],
          components: buildQuantityRows(foodKey, ownedQty, isMaxLevel),
        });
        return;
      }

      // Step 2A: Quick quantity feed (x1, x5, x10, Max up to 100) -> STAY in feed menu!
      if (interaction.customId.startsWith('feedqty_')) {
        const parts = interaction.customId.split('_');
        const qty = Number(parts.pop());
        const foodKey = parts.slice(1).join('_');

        const result = executeFeedBatch(userId, dragonId, foodKey, qty);
        if (result.error) {
          return interaction.reply({ content: result.error, ephemeral: true });
        }

        currentDragon = result.updatedDragon;
        const postMax = Number(currentDragon.level || 1) >= MAX_LEVEL;
        const refreshedUser = getUser(userId);

        const nextComponents =
          !postMax && result.remainingFood > 0
            ? buildQuantityRows(foodKey, result.remainingFood, postMax)
            : buildFoodSelectionRows(refreshedUser.items, postMax);

        await interaction.update({
          content: result.statusText,
          embeds: [buildProfileEmbed(currentDragon)],
          components: nextComponents,
        });
        return;
      }

      // Step 2B: Custom Quantity Modal (1 - 100)
      if (interaction.customId.startsWith('feedcustom_')) {
        const foodKey = interaction.customId.replace('feedcustom_', '');
        const food = FOODS[foodKey];
        const ownedQty = Number((latestUser.items && latestUser.items[foodKey]) || 0);
        const maxAllowed = Math.min(MAX_FEED_QTY, ownedQty);

        if (!food || maxAllowed <= 0) {
          return interaction.reply({
            content: 'You do not have any of that food left!',
            ephemeral: true,
          });
        }

        const modalId = `feedmodal_${dragonId}_${foodKey}_${Date.now()}`;
        const modal = new ModalBuilder()
          .setCustomId(modalId)
          .setTitle(`Feed ${food.name} (1 - ${maxAllowed})`);

        const qtyInput = new TextInputBuilder()
          .setCustomId('feed_qty_input')
          .setLabel(`Quantity to feed (Max ${MAX_FEED_QTY}, Owned ${ownedQty})`)
          .setStyle(TextInputStyle.Short)
          .setPlaceholder(`Enter a number from 1 to ${maxAllowed}`)
          .setRequired(true)
          .setMinLength(1)
          .setMaxLength(3);

        modal.addComponents(new ActionRowBuilder().addComponents(qtyInput));
        await interaction.showModal(modal);

        try {
          const submitted = await interaction.awaitModalSubmit({
            filter: (m) => m.customId === modalId && m.user.id === userId,
            time: 30000,
          });

          const rawInput = submitted.fields.getTextInputValue('feed_qty_input').trim();
          const parsedQty = Number(rawInput);

          if (!Number.isInteger(parsedQty) || parsedQty < 1 || parsedQty > MAX_FEED_QTY) {
            return submitted.reply({
              content: `❌ Invalid quantity. Please enter a whole number between **1** and **${MAX_FEED_QTY}**.`,
              ephemeral: true,
            });
          }

          const result = executeFeedBatch(userId, dragonId, foodKey, parsedQty);
          if (result.error) {
            return submitted.reply({ content: result.error, ephemeral: true });
          }

          currentDragon = result.updatedDragon;
          const postMax = Number(currentDragon.level || 1) >= MAX_LEVEL;
          const refreshedUser = getUser(userId);

          const nextComponents =
            !postMax && result.remainingFood > 0
              ? buildQuantityRows(foodKey, result.remainingFood, postMax)
              : buildFoodSelectionRows(refreshedUser.items, postMax);

          await submitted.update({
            content: result.statusText,
            embeds: [buildProfileEmbed(currentDragon)],
            components: nextComponents,
          });
        } catch {
          // Modal closed or timed out without submitting — keep current state untouched
        }
      }
    });

    collector.on('end', () => {
      msg.edit({ components: [] }).catch(() => {});
    });
  },
};