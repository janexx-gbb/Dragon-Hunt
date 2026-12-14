const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  EmbedBuilder,
} = require('discord.js');
const {
  getUser,
  updateUser,
  getUserTotalMps,
  syncUserActivityAndMps,
  getEffectiveLuckMultiplier,
} = require('../utils/database');
const { ITEMS_AND_POTIONS } = require('../data/npcs');
const { formatMoneySuffix } = require('../utils/moneyFormat');

const MAX_LUCK_LEVEL = 10000;
const MAX_MONEY_LEVEL = 1000;

const LUCK_MIN_COST = 2e3; // 2K
const LUCK_MAX_COST = 1e273; // 100Utg (273 = 100 * 10^(3*90) -> 1e272)

const MONEY_MIN_COST = 500; // 500
const MONEY_MAX_COST = 1e36; // 1Tg (1 * 10^36)

function getLuckUpgradeCost(currentLevel) {
  const lvl = Math.max(0, Math.min(MAX_LUCK_LEVEL - 1, Math.floor(Number(currentLevel || 0))));
  const ratio = lvl / Math.max(1, MAX_LUCK_LEVEL - 1);
  // Smooth exponential curve from 2K (lvl 0) to 100Utg (lvl 9999)
  const logMin = Math.log10(LUCK_MIN_COST);
  const logMax = Math.log10(LUCK_MAX_COST);
  return Math.pow(10, logMin + (logMax - logMin) * Math.pow(ratio, 1.35));
}

function getMoneyUpgradeCost(currentLevel) {
  const lvl = Math.max(0, Math.min(MAX_MONEY_LEVEL - 1, Math.floor(Number(currentLevel || 0))));
  const ratio = lvl / Math.max(1, MAX_MONEY_LEVEL - 1);
  // Smooth exponential curve from 500 (lvl 0) to 1Tg (lvl 999)
  const logMin = Math.log10(MONEY_MIN_COST);
  const logMax = Math.log10(MONEY_MAX_COST);
  return Math.pow(10, logMin + (logMax - logMin) * Math.pow(ratio, 1.25));
}

function getLuckMultiplierFromLevel(luckLevel) {
  const lvl = Math.max(0, Math.min(MAX_LUCK_LEVEL, Math.floor(Number(luckLevel || 0))));
  return 1 + lvl * 0.025 + Math.pow(lvl, 1.18) * 0.01;
}

function getMoneyMultiplierFromLevel(moneyLevel) {
  const lvl = Math.max(0, Math.min(MAX_MONEY_LEVEL, Math.floor(Number(moneyLevel || 0))));
  return 1 + lvl * 0.05 + Math.pow(lvl, 1.2) * 0.02;
}

function normalizeShopEntryKey(query) {
  const q = String(query || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');

  if (!q) return null;

  const aliases = {
    luck: 'luck_potion',
    luck_pot: 'luck_potion',
    damage: 'damage_potion',
    dmg: 'damage_potion',
    dmg_pot: 'damage_potion',
    coin: 'coin_potion',
    coins: 'coin_potion',
    trait: 'trait_potion',
    trait_pot: 'trait_potion',
    charm: 'mutation_charm',
    mut_charm: 'mutation_charm',
    drag_trait: 'dragon_trait',
    mut_trait: 'mutation_trait',
    devil: 'devil_apple',
    golden: 'golden_apple',
    gold_apple: 'golden_apple',
    rainbow: 'rainbow_apple',
  };

  const resolvedId = aliases[q] || q;
  if (ITEMS_AND_POTIONS[resolvedId]) return resolvedId;

  const byName = Object.values(ITEMS_AND_POTIONS).find(
    (entry) =>
      String(entry.id).toLowerCase() === resolvedId ||
      String(entry.name).toLowerCase().replace(/[^a-z0-9]+/g, '_') === resolvedId ||
      String(entry.name).toLowerCase().includes(q.replace(/_/g, ' '))
  );

  return byName ? byName.id : null;
}

function getStockCount(user, entry) {
  if (!entry) return 0;
  if (entry.category === 'potion') {
    return Math.max(0, Math.floor(Number(user?.potions?.[entry.id] || 0)));
  }
  return Math.max(0, Math.floor(Number(user?.items?.[entry.id] || 0)));
}

function buildUpgradeOverviewEmbed(user, username) {
  const luckLvl = Math.max(0, Math.min(MAX_LUCK_LEVEL, Number(user?.upgrades?.luck || 0)));
  const moneyLvl = Math.max(0, Math.min(MAX_MONEY_LEVEL, Number(user?.upgrades?.money || 0)));

  const nextLuckCost = luckLvl >= MAX_LUCK_LEVEL ? null : getLuckUpgradeCost(luckLvl);
  const nextMoneyCost = moneyLvl >= MAX_MONEY_LEVEL ? null : getMoneyUpgradeCost(moneyLvl);

  const luckMult = getLuckMultiplierFromLevel(luckLvl);
  const moneyMult = getMoneyMultiplierFromLevel(moneyLvl);
  const effLuck = getEffectiveLuckMultiplier(user);
  const totalMps = getUserTotalMps(user);

  const potionsList = Object.values(ITEMS_AND_POTIONS).filter((e) => e.category === 'potion');
  const itemsList = Object.values(ITEMS_AND_POTIONS).filter((e) => e.category !== 'potion');

  const potionsLines = potionsList
    .map(
      (p) =>
        `• ${p.icon} **${p.name}** — 💰 **${formatMoneySuffix(p.costCash)}** • *Owned:* \`${getStockCount(user, p)}\` • ${p.effectSummary}`
    )
    .join('\n');

  const itemsLines = itemsList
    .map(
      (it) =>
        `• ${it.icon} **${it.name}** — 💰 **${formatMoneySuffix(it.costCash)}** • *Owned:* \`${getStockCount(user, it)}\` • ${it.effectSummary}`
    )
    .join('\n');

  return new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle(`⚙️ ${username}'s UPGRADES, POTIONS & ITEMS`)
    .setDescription(
      `**Cash:** 💰 **${formatMoneySuffix(user.cash || 0)}** | **Total MPS:** 💰 **${formatMoneySuffix(totalMps)}/s** | **Effective Luck:** 🍀 **${effLuck.toFixed(2)}x**\n\n` +
        `**🍀 Luck Upgrade** (\`${luckLvl}/${MAX_LUCK_LEVEL}\`) — *Mult:* \`${luckMult.toFixed(2)}x\`\n` +
        `• Next Cost: ${nextLuckCost !== null ? `💰 **${formatMoneySuffix(nextLuckCost)}**` : '🏆 **MAX LEVEL**'}\n\n` +
        `**💰 Money Upgrade** (\`${moneyLvl}/${MAX_MONEY_LEVEL}\`) — *Mult:* \`${moneyMult.toFixed(2)}x\`\n` +
        `• Next Cost: ${nextMoneyCost !== null ? `💰 **${formatMoneySuffix(nextMoneyCost)}**` : '🏆 **MAX LEVEL**'}\n\n` +
        `**🧪 Potions:**\n${potionsLines}\n\n` +
        `**🎒 Items:**\n${itemsLines}`
    )
    .setFooter({
      text: 'Direct commands: .upgrade luck [qty] • .upgrade money [qty] • .upgrade buy <name> [qty] • .upgrade use <name>',
    });
}

function applyStatUpgrade(userId, statKey, stepsRequested = 1) {
  const isLuck = statKey === 'luck';
  const maxLvl = isLuck ? MAX_LUCK_LEVEL : MAX_MONEY_LEVEL;
  const costFn = isLuck ? getLuckUpgradeCost : getMoneyUpgradeCost;
  const steps = Math.max(1, Math.min(100, Math.floor(Number(stepsRequested || 1))));

  let outcome = null;

  updateUser(userId, (u) => {
    u.upgrades = u.upgrades && typeof u.upgrades === 'object' ? u.upgrades : {};
    let curLvl = Math.max(0, Math.min(maxLvl, Number(u.upgrades[statKey] || 0)));
    let cash = Math.max(0, Number(u.cash || 0));

    if (curLvl >= maxLvl) {
      outcome = { status: 'MAX', level: curLvl, cash };
      return u;
    }

    let bought = 0;
    let spent = 0;

    for (let i = 0; i < steps; i += 1) {
      if (curLvl >= maxLvl) break;
      const stepCost = costFn(curLvl);
      if (cash < stepCost) {
        if (bought === 0) {
          outcome = { status: 'NO_CASH', level: curLvl, cash, required: stepCost };
          return u;
        }
        break;
      }
      cash -= stepCost;
      spent += stepCost;
      curLvl += 1;
      bought += 1;
    }

    u.cash = cash;
    u.totalMoneyEarned = Math.max(Number(u.totalMoneyEarned || 0), Number(u.cash || 0));
    u.upgrades[statKey] = curLvl;

    outcome = {
      status: 'OK',
      bought,
      spent,
      level: curLvl,
      cash: u.cash,
    };
    return u;
  });

  return outcome;
}

function buyShopEntry(userId, entryId, qtyRequested = 1) {
  const entry = ITEMS_AND_POTIONS[entryId];
  if (!entry) return { status: 'NOT_FOUND' };

  const qty = Math.max(1, Math.min(100, Math.floor(Number(qtyRequested || 1))));
  const unitCost = Math.max(1, Number(entry.costCash || 0));
  let outcome = null;

  updateUser(userId, (u) => {
    let cash = Math.max(0, Number(u.cash || 0));
    const affordable = Math.floor(cash / unitCost);
    const actualQty = Math.min(qty, affordable);

    if (actualQty <= 0) {
      outcome = {
        status: 'NO_CASH',
        entry,
        required: unitCost * qty,
        cash,
      };
      return u;
    }

    const totalCost = unitCost * actualQty;
    cash -= totalCost;
    u.cash = cash;
    u.totalMoneyEarned = Math.max(Number(u.totalMoneyEarned || 0), Number(u.cash || 0));

    if (entry.category === 'potion') {
      u.potions = u.potions && typeof u.potions === 'object' ? u.potions : {};
      u.potions[entry.id] = Math.max(0, Math.floor(Number(u.potions[entry.id] || 0))) + actualQty;
    } else {
      u.items = u.items && typeof u.items === 'object' ? u.items : {};
      u.items[entry.id] = Math.max(0, Math.floor(Number(u.items[entry.id] || 0))) + actualQty;
    }

    outcome = {
      status: 'OK',
      entry,
      qty: actualQty,
      spent: totalCost,
      cash: u.cash,
      newStock: getStockCount(u, entry),
    };
    return u;
  });

  return outcome;
}

function useShopEntry(userId, entryId) {
  const entry = ITEMS_AND_POTIONS[entryId];
  if (!entry) return { status: 'NOT_FOUND' };

  let outcome = null;

  updateUser(userId, (u) => {
    const stock = getStockCount(u, entry);
    if (stock <= 0) {
      outcome = { status: 'NO_STOCK', entry };
      return u;
    }

    if (entry.category === 'potion') {
      u.potions[entry.id] = stock - 1;
    } else {
      u.items[entry.id] = stock - 1;
    }

    u.activeBuffs = u.activeBuffs && typeof u.activeBuffs === 'object' ? u.activeBuffs : {};
    const now = Date.now();
    const durationMs = Math.max(60000, Number(entry.durationMs || 10 * 60 * 1000));

    if (entry.id === 'luck_potion') {
      const baseUntil = Math.max(now, Number(u.activeBuffs.luckUntil || 0));
      u.activeBuffs.luckUntil = baseUntil + durationMs;
      u.activeBuffs.luckMult = Number(entry.buffMultiplier || 1.5);
    } else if (entry.id === 'damage_potion') {
      const baseUntil = Math.max(now, Number(u.activeBuffs.damageUntil || 0));
      u.activeBuffs.damageUntil = baseUntil + durationMs;
      u.activeBuffs.damageMult = Number(entry.buffMultiplier || 1.5);
    } else if (entry.id === 'coin_potion') {
      const baseUntil = Math.max(now, Number(u.activeBuffs.coinUntil || 0));
      u.activeBuffs.coinUntil = baseUntil + durationMs;
      u.activeBuffs.coinMult = Number(entry.buffMultiplier || 1.5);
    } else if (entry.id === 'trait_potion') {
      const baseUntil = Math.max(now, Number(u.activeBuffs.traitLuckUntil || 0));
      u.activeBuffs.traitLuckUntil = baseUntil + durationMs;
    } else if (entry.id === 'devil_apple') {
      const baseUntil = Math.max(now, Number(u.activeBuffs.luckUntil || 0));
      u.activeBuffs.luckUntil = baseUntil + durationMs;
      u.activeBuffs.luckMult = Math.max(Number(u.activeBuffs.luckMult || 1), 2.5);
    } else if (entry.id === 'golden_apple') {
      const baseUntil = Math.max(now, Number(u.activeBuffs.coinUntil || 0));
      u.activeBuffs.coinUntil = baseUntil + durationMs;
      u.activeBuffs.coinMult = Math.max(Number(u.activeBuffs.coinMult || 1), 2.0);
    } else if (entry.id === 'rainbow_apple') {
      const baseUntilLuck = Math.max(now, Number(u.activeBuffs.luckUntil || 0));
      const baseUntilCoin = Math.max(now, Number(u.activeBuffs.coinUntil || 0));
      u.activeBuffs.luckUntil = baseUntilLuck + durationMs;
      u.activeBuffs.coinUntil = baseUntilCoin + durationMs;
      u.activeBuffs.luckMult = Math.max(Number(u.activeBuffs.luckMult || 1), 2.25);
      u.activeBuffs.coinMult = Math.max(Number(u.activeBuffs.coinMult || 1), 2.25);
    } else if (entry.id === 'apple') {
      const bonusCash = Math.max(1000, Number(getUserTotalMps(u) || 1000) * 30);
      u.cash = Number(u.cash || 0) + bonusCash;
      u.totalMoneyEarned = Math.max(Number(u.totalMoneyEarned || 0), Number(u.cash || 0));
    }

    outcome = {
      status: 'OK',
      entry,
      remainingStock: getStockCount(u, entry),
    };
    return u;
  });

  return outcome;
}

function buildUpgradeComponents(user) {
  const luckLvl = Math.max(0, Math.min(MAX_LUCK_LEVEL, Number(user?.upgrades?.luck || 0)));
  const moneyLvl = Math.max(0, Math.min(MAX_MONEY_LEVEL, Number(user?.upgrades?.money || 0)));

  const btnRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('upg_stat_luck_1')
      .setLabel('Upgrade Luck (+1)')
      .setEmoji('🍀')
      .setStyle(ButtonStyle.Success)
      .setDisabled(luckLvl >= MAX_LUCK_LEVEL),
    new ButtonBuilder()
      .setCustomId('upg_stat_money_1')
      .setLabel('Upgrade Money (+1)')
      .setEmoji('💰')
      .setStyle(ButtonStyle.Primary)
      .setDisabled(moneyLvl >= MAX_MONEY_LEVEL),
    new ButtonBuilder()
      .setCustomId('upg_refresh')
      .setLabel('Refresh')
      .setStyle(ButtonStyle.Secondary)
  );

  const shopOptions = Object.values(ITEMS_AND_POTIONS)
    .slice(0, 25)
    .map((item) => ({
      label: `Buy ${item.name} (${formatMoneySuffix(item.costCash)})`.slice(0, 100),
      description: `${item.category.toUpperCase()} • Owned: ${getStockCount(user, item)}`.slice(0, 100),
      value: item.id,
    }));

  const selectMenu = new StringSelectMenuBuilder()
    .setCustomId('upg_buy_select')
    .setPlaceholder('Select a Potion or Item to buy (x1)...')
    .addOptions(shopOptions);

  return [btnRow, new ActionRowBuilder().addComponents(selectMenu)];
}

module.exports = {
  name: 'upgrade',
  aliases: ['upg'],
  description: 'Upgrade Luck and Money stats, or buy and use Potions and Items',
  async execute(message, args) {
    const userId = String(message.author.id);
    const sub = String(args?.[0] || '').toLowerCase();

    if (sub === 'luck') {
      const qty = Math.max(1, Math.floor(Number(args?.[1] || 1)));
      const res = applyStatUpgrade(userId, 'luck', qty);
      const updated = syncUserActivityAndMps(userId);

      if (res.status === 'MAX') {
        return message.reply(
          `🏆 **Luck Upgrade** is already at **MAX LEVEL** (\`${MAX_LUCK_LEVEL}/${MAX_LUCK_LEVEL}\`)!`
        );
      }
      if (res.status === 'NO_CASH') {
        return message.reply(
          `❌ Need 💰 **${formatMoneySuffix(res.required)}** Cash to upgrade **Luck**! (Your Cash: 💰 **${formatMoneySuffix(res.cash)}**)`
        );
      }

      return message.reply(
        `🍀 Upgraded **Luck** by **+${res.bought}** to **\`${res.level}/${MAX_LUCK_LEVEL}\`** for 💰 **${formatMoneySuffix(res.spent)}** Cash! • **Effective Luck:** **${getEffectiveLuckMultiplier(updated).toFixed(2)}x**`
      );
    }

    if (sub === 'money') {
      const qty = Math.max(1, Math.floor(Number(args?.[1] || 1)));
      const res = applyStatUpgrade(userId, 'money', qty);
      const updated = syncUserActivityAndMps(userId);

      if (res.status === 'MAX') {
        return message.reply(
          `🏆 **Money Upgrade** is already at **MAX LEVEL** (\`${MAX_MONEY_LEVEL}/${MAX_MONEY_LEVEL}\`)!`
        );
      }
      if (res.status === 'NO_CASH') {
        return message.reply(
          `❌ Need 💰 **${formatMoneySuffix(res.required)}** Cash to upgrade **Money**! (Your Cash: 💰 **${formatMoneySuffix(res.cash)}**)`
        );
      }

      return message.reply(
        `💰 Upgraded **Money** by **+${res.bought}** to **\`${res.level}/${MAX_MONEY_LEVEL}\`** for 💰 **${formatMoneySuffix(res.spent)}** Cash! • **Total MPS:** 💰 **${formatMoneySuffix(getUserTotalMps(updated))}/s**`
      );
    }

    if (sub === 'buy') {
      const qtyToken = args?.[args.length - 1];
      const hasQty = /^\d+$/.test(String(qtyToken || '')) && args.length >= 3;
      const qty = hasQty ? Math.max(1, Math.floor(Number(qtyToken))) : 1;
      const itemQuery = hasQty ? args.slice(1, -1).join(' ') : args.slice(1).join(' ');

      const entryId = normalizeShopEntryKey(itemQuery);
      if (!entryId) {
        return message.reply(
          '❌ Unknown item/potion! Examples: `luck potion`, `damage potion`, `coin potion`, `trait potion`, `mutation charm`, `dragon trait`, `mutation trait`, `devil apple`, `golden apple`, `rainbow apple`, `apple`.'
        );
      }

      const res = buyShopEntry(userId, entryId, qty);
      if (res.status === 'NO_CASH') {
        return message.reply(
          `❌ Need 💰 **${formatMoneySuffix(res.required)}** Cash to buy **${res.entry.icon} ${res.entry.name}**! (Your Cash: 💰 **${formatMoneySuffix(res.cash)}**)`
        );
      }

      return message.reply(
        `🛒 Bought **${res.qty}x** ${res.entry.icon} **${res.entry.name}** for 💰 **${formatMoneySuffix(res.spent)}** Cash! (*Owned:* \`${res.newStock}\` • *Remaining Cash:* 💰 **${formatMoneySuffix(res.cash)}**)`
      );
    }

    if (sub === 'use') {
      const itemQuery = args.slice(1).join(' ');
      const entryId = normalizeShopEntryKey(itemQuery);
      if (!entryId) {
        return message.reply(
          '❌ Usage: `.upgrade use <potion-or-item-name>` (e.g., `.upgrade use luck potion` or `.upgrade use devil apple`)'
        );
      }

      const res = useShopEntry(userId, entryId);
      if (res.status === 'NO_STOCK') {
        return message.reply(
          `❌ You don't have any **${res.entry.icon} ${res.entry.name}** in stock! Buy one with \`.upgrade buy ${res.entry.id}\`.`
        );
      }

      const updated = syncUserActivityAndMps(userId);
      return message.reply(
        `✨ Used ${res.entry.icon} **${res.entry.name}**! (*${res.entry.effectSummary}* • *Remaining Stock:* \`${res.remainingStock}\` • *Cash:* 💰 **${formatMoneySuffix(updated.cash || 0)}**)`
      );
    }

    // Default interactive `.upgrade` / `.upg` panel
    let currentUser = syncUserActivityAndMps(userId);
    const embed = buildUpgradeOverviewEmbed(currentUser, message.author.username);
    const components = buildUpgradeComponents(currentUser);

    const msg = await message.reply({
      embeds: [embed],
      components,
    });

    const collector = msg.createMessageComponentCollector({
      filter: (i) => i.user.id === userId,
      time: 120000,
    });

    collector.on('collect', async (interaction) => {
      currentUser = syncUserActivityAndMps(userId);

      if (interaction.customId === 'upg_stat_luck_1') {
        const res = applyStatUpgrade(userId, 'luck', 1);
        currentUser = syncUserActivityAndMps(userId);
        const nextEmbed = buildUpgradeOverviewEmbed(currentUser, message.author.username);
        const nextComps = buildUpgradeComponents(currentUser);
        const note =
          res.status === 'OK'
            ? `🍀 Luck upgraded to \`${res.level}/${MAX_LUCK_LEVEL}\`!`
            : res.status === 'MAX'
              ? '🏆 Luck is already at Max Level!'
              : `❌ Need 💰 **${formatMoneySuffix(res.required)}** Cash for Luck upgrade.`;

        return interaction.update({
          content: note,
          embeds: [nextEmbed],
          components: nextComps,
        });
      }

      if (interaction.customId === 'upg_stat_money_1') {
        const res = applyStatUpgrade(userId, 'money', 1);
        currentUser = syncUserActivityAndMps(userId);
        const nextEmbed = buildUpgradeOverviewEmbed(currentUser, message.author.username);
        const nextComps = buildUpgradeComponents(currentUser);
        const note =
          res.status === 'OK'
            ? `💰 Money upgraded to \`${res.level}/${MAX_MONEY_LEVEL}\`!`
            : res.status === 'MAX'
              ? '🏆 Money is already at Max Level!'
              : `❌ Need 💰 **${formatMoneySuffix(res.required)}** Cash for Money upgrade.`;

        return interaction.update({
          content: note,
          embeds: [nextEmbed],
          components: nextComps,
        });
      }

      if (interaction.isStringSelectMenu() && interaction.customId === 'upg_buy_select') {
        const chosenId = String(interaction.values?.[0] || '');
        const res = buyShopEntry(userId, chosenId, 1);
        currentUser = syncUserActivityAndMps(userId);
        const nextEmbed = buildUpgradeOverviewEmbed(currentUser, message.author.username);
        const nextComps = buildUpgradeComponents(currentUser);

        const note =
          res.status === 'OK'
            ? `🛒 Bought **1x** ${res.entry.icon} **${res.entry.name}** for 💰 **${formatMoneySuffix(res.spent)}** Cash!`
            : res.status === 'NO_CASH'
              ? `❌ Need 💰 **${formatMoneySuffix(res.required)}** Cash to buy **${res.entry.name}**.`
              : '❌ Item not found.';

        return interaction.update({
          content: note,
          embeds: [nextEmbed],
          components: nextComps,
        });
      }

      // Refresh
      const refreshedEmbed = buildUpgradeOverviewEmbed(currentUser, message.author.username);
      const refreshedComps = buildUpgradeComponents(currentUser);
      return interaction.update({
        content: null,
        embeds: [refreshedEmbed],
        components: refreshedComps,
      });
    });

    collector.on('end', () => {
      msg.edit({ components: [] }).catch(() => {});
    });
  },
};