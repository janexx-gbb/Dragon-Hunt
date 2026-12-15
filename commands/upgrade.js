const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require('discord.js');
const {
  MAX_LUCK_UPGRADE_LEVEL,
  MAX_MONEY_UPGRADE_LEVEL,
  updateUser,
  syncUserActivityAndMps,
  getLuckUpgradeCost,
  getMoneyUpgradeCost,
  getEffectiveLuckMultiplier,
  getUserTotalMps,
} = require('../utils/database');
const { formatMoneySuffix } = require('../utils/moneyFormat');

// Nerfed balanced scaling (replaces exponential 2^moneyLv that caused Infinity -> null -> 0 overflow)
const LUCK_MULT_PER_LEVEL = 0.1;   // Lv 10,000 = 1,001.0x
const MONEY_MULT_PER_LEVEL = 0.25; // Lv 1,000  = 251.0x

function getNerfedMoneyMultiplier(moneyLv) {
  const lv = Math.max(0, Math.min(MAX_MONEY_UPGRADE_LEVEL, Number(moneyLv || 0)));
  return 1 + lv * MONEY_MULT_PER_LEVEL;
}

function getNerfedBaseLuckMultiplier(luckLv) {
  const lv = Math.max(0, Math.min(MAX_LUCK_UPGRADE_LEVEL, Number(luckLv || 0)));
  return 1 + lv * LUCK_MULT_PER_LEVEL;
}

function safeCash(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(n, 1e300);
}

function computeBulkUpgrade(startLevel, maxLevel, costFn, availableCash, maxCount) {
  let lv = startLevel;
  let totalCost = 0;
  let bought = 0;

  while (lv < maxLevel && bought < maxCount) {
    const stepCost = costFn(lv);
    if (stepCost === null || !Number.isFinite(stepCost) || totalCost + stepCost > availableCash) {
      break;
    }
    totalCost += stepCost;
    lv += 1;
    bought += 1;
  }

  return { bought, totalCost, finalLevel: lv };
}

function buildUpgradeEmbed(user, username) {
  const luckLv = Math.min(MAX_LUCK_UPGRADE_LEVEL, Number(user?.upgrades?.luck || 0));
  const moneyLv = Math.min(MAX_MONEY_UPGRADE_LEVEL, Number(user?.upgrades?.money || 0));

  const nextLuckCost = getLuckUpgradeCost(luckLv);
  const nextMoneyCost = getMoneyUpgradeCost(moneyLv);

  const baseLuckMult = getNerfedBaseLuckMultiplier(luckLv);
  const effectiveLuckMult = Math.max(
    baseLuckMult,
    Number(getEffectiveLuckMultiplier(user) || baseLuckMult) * 0.2
  );
  const moneyMult = getNerfedMoneyMultiplier(moneyLv);
  const totalMps = getUserTotalMps(user);

  const luckCostText =
    nextLuckCost !== null
      ? `💰 **${formatMoneySuffix(nextLuckCost)}** *(Range: 2K – 100Utg)*`
      : `**MAXED (${MAX_LUCK_UPGRADE_LEVEL.toLocaleString()}/${MAX_LUCK_UPGRADE_LEVEL.toLocaleString()})**`;

  const moneyCostText =
    nextMoneyCost !== null
      ? `💰 **${formatMoneySuffix(nextMoneyCost)}** *(Range: 500 – 1Tg)*`
      : `**MAXED (${MAX_MONEY_UPGRADE_LEVEL.toLocaleString()}/${MAX_MONEY_UPGRADE_LEVEL.toLocaleString()})**`;

  return new EmbedBuilder()
    .setColor(0x2ecc71)
    .setTitle(`⬆️ ${username}'s UPGRADES`)
    .setDescription(
      `**Cash:** 💰 **${formatMoneySuffix(safeCash(user?.cash))}** | **Total MPS:** 💰 **${formatMoneySuffix(totalMps)}/s**\n\n` +
        `🍀 **Luck — ${luckLv.toLocaleString()}/${MAX_LUCK_UPGRADE_LEVEL.toLocaleString()}**\n` +
        `• **Cost:** ${luckCostText}\n` +
        `• **Effect:** \`+${LUCK_MULT_PER_LEVEL}x\` Luck Multiplier per upgrade\n` +
        `• **Current Multiplier:** **${baseLuckMult.toFixed(1)}x** *(Effective: **${effectiveLuckMult.toFixed(1)}x**)*\n` +
        `• *Applies to Rolling Traits, Spawning NPCs & Opening Packs for random mutations.*\n\n` +
        `💰 **Money — ${moneyLv.toLocaleString()}/${MAX_MONEY_UPGRADE_LEVEL.toLocaleString()}**\n` +
        `• **Cost:** ${moneyCostText}\n` +
        `• **Effect:** \`+${MONEY_MULT_PER_LEVEL}x\` Money Multiplier per upgrade\n` +
        `• **Current Multiplier:** **${formatMoneySuffix(moneyMult)}x**\n` +
        `• *Applies to NPC MPS and stacks with NPC mutations.*`
    )
    .setFooter({
      text: 'Tip: .upg luck [amount|max] • .upg money [amount|max] or click the buttons below',
    });
}

function buildUpgradeButtons(user) {
  const luckLv = Number(user?.upgrades?.luck || 0);
  const moneyLv = Number(user?.upgrades?.money || 0);
  const cash = safeCash(user?.cash);

  const nextLuck = getLuckUpgradeCost(luckLv);
  const nextMoney = getMoneyUpgradeCost(moneyLv);

  const canLuck = nextLuck !== null && cash >= nextLuck;
  const canMoney = nextMoney !== null && cash >= nextMoney;

  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('upg_luck_1')
      .setLabel('Upgrade Luck (+1)')
      .setEmoji('🍀')
      .setStyle(ButtonStyle.Success)
      .setDisabled(!canLuck),
    new ButtonBuilder()
      .setCustomId('upg_luck_max')
      .setLabel('Max Luck')
      .setEmoji('🍀')
      .setStyle(ButtonStyle.Primary)
      .setDisabled(!canLuck)
  );

  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('upg_money_1')
      .setLabel('Upgrade Money (+1)')
      .setEmoji('💰')
      .setStyle(ButtonStyle.Success)
      .setDisabled(!canMoney),
    new ButtonBuilder()
      .setCustomId('upg_money_max')
      .setLabel('Max Money')
      .setEmoji('💰')
      .setStyle(ButtonStyle.Primary)
      .setDisabled(!canMoney)
  );

  return [row1, row2];
}

module.exports = {
  name: 'upgrade',
  aliases: ['upg', 'upgrades'],
  description: 'Upgrade Luck (1/10000) and Money Multiplier (1/1000) using Cash',
  getNerfedMoneyMultiplier,
  getNerfedBaseLuckMultiplier,
  async execute(message, args) {
    const userId = String(message.author.id);
    let user = syncUserActivityAndMps(userId);

    const targetStat = String(args?.[0] || '').toLowerCase();
    const rawCount = String(args?.[1] || '1').toLowerCase();

    if (['luck', 'money'].includes(targetStat)) {
      const isLuck = targetStat === 'luck';
      const currentLv = Number(user?.upgrades?.[targetStat] || 0);
      const maxLv = isLuck ? MAX_LUCK_UPGRADE_LEVEL : MAX_MONEY_UPGRADE_LEVEL;
      const costFn = isLuck ? getLuckUpgradeCost : getMoneyUpgradeCost;

      if (currentLv >= maxLv) {
        return message.reply(
          `✅ Your **${isLuck ? '🍀 Luck' : '💰 Money'}** upgrade is already maxed at **${maxLv.toLocaleString()}/${maxLv.toLocaleString()}**!`
        );
      }

      const desiredCount =
        rawCount === 'max' || rawCount === 'all'
          ? maxLv - currentLv
          : Math.max(1, Math.min(maxLv - currentLv, Math.floor(Number(rawCount) || 1)));

      const bulk = computeBulkUpgrade(
        currentLv,
        maxLv,
        costFn,
        safeCash(user.cash),
        desiredCount
      );

      if (bulk.bought <= 0) {
        const needed = costFn(currentLv);
        return message.reply(
          `❌ Not enough Cash! Next **${isLuck ? '🍀 Luck' : '💰 Money'}** upgrade costs 💰 **${formatMoneySuffix(needed)}** (you have 💰 **${formatMoneySuffix(safeCash(user.cash))}**).`
        );
      }

      const updated = updateUser(userId, (u) => {
        u.cash = Math.max(0, safeCash(u.cash) - bulk.totalCost);
        if (!u.upgrades || typeof u.upgrades !== 'object') {
          u.upgrades = { luck: 0, money: 0 };
        }
        u.upgrades[targetStat] = bulk.finalLevel;
        return u;
      });

      return message.reply(
        `⬆️ Upgraded **${isLuck ? '🍀 Luck' : '💰 Money'}** by **+${bulk.bought.toLocaleString()}** (` +
          `**${bulk.finalLevel.toLocaleString()}/${maxLv.toLocaleString()}**) for 💰 **${formatMoneySuffix(bulk.totalCost)}**!\n` +
          `• **Remaining Cash:** 💰 **${formatMoneySuffix(safeCash(updated.cash))}** • **Total MPS:** 💰 **${formatMoneySuffix(getUserTotalMps(updated))}/s**`
      );
    }

    const msg = await message.reply({
      embeds: [buildUpgradeEmbed(user, message.author.username)],
      components: buildUpgradeButtons(user),
    });

    const collector = msg.createMessageComponentCollector({
      filter: (i) => i.user.id === userId,
      time: 90000,
    });

    collector.on('collect', async (interaction) => {
      user = syncUserActivityAndMps(userId);
      const id = String(interaction.customId || '');
      const isLuck = id.startsWith('upg_luck_');
      const isMax = id.endsWith('_max');
      const statKey = isLuck ? 'luck' : 'money';
      const currentLv = Number(user?.upgrades?.[statKey] || 0);
      const maxLv = isLuck ? MAX_LUCK_UPGRADE_LEVEL : MAX_MONEY_UPGRADE_LEVEL;
      const costFn = isLuck ? getLuckUpgradeCost : getMoneyUpgradeCost;

      const desiredCount = isMax ? maxLv - currentLv : 1;
      const bulk = computeBulkUpgrade(
        currentLv,
        maxLv,
        costFn,
        safeCash(user.cash),
        desiredCount
      );

      if (bulk.bought <= 0) {
        return interaction.reply({
          content: '❌ Not enough Cash or upgrade is already at max level!',
          ephemeral: true,
        });
      }

      user = updateUser(userId, (u) => {
        u.cash = Math.max(0, safeCash(u.cash) - bulk.totalCost);
        if (!u.upgrades || typeof u.upgrades !== 'object') {
          u.upgrades = { luck: 0, money: 0 };
        }
        u.upgrades[statKey] = bulk.finalLevel;
        return u;
      });

      await interaction.update({
        embeds: [buildUpgradeEmbed(user, message.author.username)],
        components: buildUpgradeButtons(user),
      });
    });

    collector.on('end', () => {
      msg.edit({ components: [] }).catch(() => {});
    });
  },
};