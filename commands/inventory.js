const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  EmbedBuilder,
} = require('discord.js');
const {
  updateUser,
  getUserTotalMps,
  syncUserActivityAndMps,
  MAX_EQUIPPED_NPC_SLOTS_DEFAULT,
  MAX_EQUIPPED_NPC_SLOTS_CAP,
} = require('../utils/database');
const { TALISMANS, TALISMAN_ORDER } = require('../data/talismans');
const { FOODS, CURRENCY_ICONS } = require('../data/item');
const {
  ITEMS_AND_POTIONS,
  getTraitByQuery,
  getTierByQuery,
  computeNpcMps,
  formatNpcDisplayName,
  SECRET_NPC_TAG_EMOJI,
} = require('../data/npcs');
const { formatMoneySuffix } = require('../utils/moneyFormat');

function formatDurationCompact(ms) {
  const totalSec = Math.max(0, Math.floor(Number(ms || 0) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

function formatRemainingBuff(untilTs) {
  const remMs = Number(untilTs || 0) - Date.now();
  if (remMs <= 0) return null;
  const totalSec = Math.ceil(remMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
}

function getStock(user, entry) {
  if (!entry) return 0;
  if (entry.category === 'potion') {
    return Math.max(0, Math.floor(Number(user?.potions?.[entry.id] || 0)));
  }
  return Math.max(0, Math.floor(Number(user?.items?.[entry.id] || 0)));
}

function useInventoryEntry(userId, entryId) {
  const entry = ITEMS_AND_POTIONS[entryId];
  if (!entry) return { status: 'NOT_FOUND' };

  let outcome = null;
  updateUser(userId, (u) => {
    const curStock = getStock(u, entry);
    if (curStock <= 0) {
      outcome = { status: 'NO_STOCK', entry };
      return u;
    }

    if (entry.category === 'potion') {
      u.potions = u.potions && typeof u.potions === 'object' ? u.potions : {};
      u.potions[entry.id] = curStock - 1;
    } else {
      u.items = u.items && typeof u.items === 'object' ? u.items : {};
      u.items[entry.id] = curStock - 1;
    }

    u.activeBuffs = u.activeBuffs && typeof u.activeBuffs === 'object' ? u.activeBuffs : {};
    const now = Date.now();
    const durationMs = Math.max(60000, Number(entry.durationMs || 10 * 60 * 1000));

    if (entry.id === 'luck_potion') {
      u.activeBuffs.luckUntil = Math.max(now, Number(u.activeBuffs.luckUntil || 0)) + durationMs;
      u.activeBuffs.luckMult = Number(entry.buffMultiplier || 1.5);
    } else if (entry.id === 'damage_potion') {
      u.activeBuffs.damageUntil =
        Math.max(now, Number(u.activeBuffs.damageUntil || 0)) + durationMs;
      u.activeBuffs.damageMult = Number(entry.buffMultiplier || 1.5);
    } else if (entry.id === 'coin_potion') {
      u.activeBuffs.coinUntil = Math.max(now, Number(u.activeBuffs.coinUntil || 0)) + durationMs;
      u.activeBuffs.coinMult = Number(entry.buffMultiplier || 1.5);
    } else if (entry.id === 'trait_potion') {
      u.activeBuffs.traitLuckUntil =
        Math.max(now, Number(u.activeBuffs.traitLuckUntil || 0)) + durationMs;
    } else if (entry.id === 'devil_apple') {
      u.activeBuffs.luckUntil = Math.max(now, Number(u.activeBuffs.luckUntil || 0)) + durationMs;
      u.activeBuffs.luckMult = Math.max(Number(u.activeBuffs.luckMult || 1), 2.5);
    } else if (entry.id === 'golden_apple') {
      u.activeBuffs.coinUntil = Math.max(now, Number(u.activeBuffs.coinUntil || 0)) + durationMs;
      u.activeBuffs.coinMult = Math.max(Number(u.activeBuffs.coinMult || 1), 2.0);
    } else if (entry.id === 'rainbow_apple') {
      u.activeBuffs.luckUntil = Math.max(now, Number(u.activeBuffs.luckUntil || 0)) + durationMs;
      u.activeBuffs.coinUntil = Math.max(now, Number(u.activeBuffs.coinUntil || 0)) + durationMs;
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
      remaining: getStock(u, entry),
    };
    return u;
  });

  return outcome;
}

function buildInventoryEmbed(user, username, tab = 'dragons') {
  const cash = Math.max(0, Number(user.cash || 0));
  const totalMps = getUserTotalMps(user);
  const totalEarned = Math.max(cash, Number(user.totalMoneyEarned || 0));
  const playedStr = formatDurationCompact(user.playedTimeMs || 0);

  const buffs = user.activeBuffs || {};
  const activeBuffLines = [];
  const luckRem = formatRemainingBuff(buffs.luckUntil);
  const dmgRem = formatRemainingBuff(buffs.damageUntil);
  const cashRem = formatRemainingBuff(buffs.cashUntil || buffs.coinUntil);
  const traitRem = formatRemainingBuff(buffs.traitLuckUntil);

  if (luckRem) activeBuffLines.push(`🍀 Luck: \`${luckRem}\``);
  if (dmgRem) activeBuffLines.push(`⚔️ Damage: \`${dmgRem}\``);
  if (cashRem) activeBuffLines.push(`💰 Cash/Coin: \`${cashRem}\``);
  if (traitRem) activeBuffLines.push(`✨ Trait Luck: \`${traitRem}\``);

  if (tab === 'npc_items') {
    const potions = Object.values(ITEMS_AND_POTIONS).filter((e) => e.category === 'potion');
    const items = Object.values(ITEMS_AND_POTIONS).filter((e) => e.category !== 'potion');

    const pLines = potions
      .map((p) => `${p.icon} **${p.name}:** ${getStock(user, p)} *(${p.effectSummary})*`)
      .join('\n');

    const iLines = items
      .map((it) => `${it.icon} **${it.name}:** ${getStock(user, it)} *(${it.effectSummary})*`)
      .join('\n');

    return new EmbedBuilder()
      .setColor(0xe67e22)
      .setTitle(`${username}'s Potions & NPC Items`)
      .setDescription(
        `💰 **Cash:** **${formatMoneySuffix(cash)}** | ⚡ **MPS:** **${formatMoneySuffix(totalMps)}/s**\n` +
          `🏦 **Total Earned:** **${formatMoneySuffix(totalEarned)}** | ⏱️ **Played:** **${playedStr}**\n` +
          (activeBuffLines.length > 0
            ? `**Active Buffs:** ${activeBuffLines.join(' | ')}\n\n`
            : '\n') +
          `**===== POTIONS =====**\n` +
          `${pLines}\n\n` +
          `**===== ITEMS & APPLES =====**\n` +
          `${iLines}`
      )
      .setFooter({ text: 'Use the dropdown below to consume a Potion or Apple (1x)' });
  }

  if (tab === 'npcs') {
    const npcs = Array.isArray(user.npcs) ? user.npcs : [];
    const slotCap = Math.max(
      MAX_EQUIPPED_NPC_SLOTS_DEFAULT,
      Math.min(
        MAX_EQUIPPED_NPC_SLOTS_CAP,
        Number(user.npcSlotsUnlocked ?? MAX_EQUIPPED_NPC_SLOTS_DEFAULT)
      )
    );
    const eqIds = Array.isArray(user.equippedNpcs)
      ? user.equippedNpcs.map(Number).slice(0, slotCap)
      : [];

    const topNpcs = [...npcs]
      .sort((a, b) => computeNpcMps(b, user.upgrades || {}) - computeNpcMps(a, user.upgrades || {}))
      .slice(0, 10)
      .map((n) => {
        const traitObj = getTraitByQuery(n.traitId);
        const tierObj = getTierByQuery(n.tierKey);
        const mps = computeNpcMps(n, user.upgrades || {});
        const eqBadge = eqIds.includes(Number(n.id)) ? '✅ ' : '';
        const secBadge = n.isSecret ? `${SECRET_NPC_TAG_EMOJI} ` : '';
        return `${eqBadge}\`#${n.id}\` ${secBadge}${n.icon} ${formatNpcDisplayName(n)} • **Lv.${n.level || 1}** [${tierObj ? tierObj.label : n.tierKey}] • ${traitObj ? traitObj.name : n.traitId} • 💰 **${formatMoneySuffix(mps)}/s**`;
      });

    return new EmbedBuilder()
      .setColor(0x2ecc71)
      .setTitle(`${username}'s NPCs & Cash Stats`)
      .setDescription(
        `💰 **Cash:** **${formatMoneySuffix(cash)}** | ⚡ **MPS:** **${formatMoneySuffix(totalMps)}/s**\n` +
          `🏦 **Total Earned:** **${formatMoneySuffix(totalEarned)}** | ⏱️ **Played:** **${playedStr}**\n` +
          `**Equipped Slots:** \`${eqIds.length}/${slotCap}\` | **Total Owned:** \`${npcs.length}\`\n\n` +
          `**===== TOP / EQUIPPED NPCs =====**\n` +
          (topNpcs.length > 0
            ? topNpcs.join('\n')
            : '*No NPCs owned yet. Use `.spawnpc` to spawn an NPC!*')
      )
      .setFooter({ text: 'Use .vnpc to view all NPCs, .enpc <id> to equip, or .npc info <id>' });
  }

  // Default Tab: Original Talismans, Food & Currency + Cash/MPS header
  const talismanLines = TALISMAN_ORDER.map((key) => {
    const t = TALISMANS[key];
    const qty = user.talismans?.[key] || 0;
    return `${t.icon} **${t.name}:** ${qty}`;
  }).join('\n');

  const foodLines = Object.values(FOODS)
    .map((f) => `${f.icon} **${f.name}:** ${user.items?.[f.id] || 0}`)
    .join('\n');

  return new EmbedBuilder()
    .setColor(0x3498db)
    .setTitle(`${username}'s Inventory`)
    .setDescription(
      `${CURRENCY_ICONS.coins}: ${(user.coins || 0).toLocaleString()} | ${CURRENCY_ICONS.dust}: ${(user.dust || 0).toLocaleString()}\n` +
        `💰 **Cash:** **${formatMoneySuffix(cash)}** | ⚡ **MPS:** **${formatMoneySuffix(totalMps)}/s**\n` +
        `Exotic Pity: **${user.exoticPity || 0}/100**\n\n` +
        `**===== TALISMANS =====**\n` +
        `${talismanLines}\n\n` +
        `**===== FOOD & ITEMS =====**\n` +
        `${foodLines}`
    )
    .setFooter({ text: 'Switch tabs below for Potions, NPC Items & Equipped NPCs' });
}

function buildInventoryComponents(user, tab = 'dragons') {
  const navRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('inv_tab_dragons')
      .setLabel('Talismans & Food')
      .setStyle(tab === 'dragons' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('inv_tab_npc_items')
      .setLabel('Potions & NPC Items')
      .setStyle(tab === 'npc_items' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('inv_tab_npcs')
      .setLabel(`NPCs (${(user.npcs || []).length})`)
      .setStyle(tab === 'npcs' ? ButtonStyle.Primary : ButtonStyle.Secondary)
  );

  const usableEntries = Object.values(ITEMS_AND_POTIONS).filter(
    (e) =>
      e.category === 'potion' ||
      ['devil_apple', 'golden_apple', 'rainbow_apple', 'apple'].includes(e.id)
  );

  const selectMenu = new StringSelectMenuBuilder()
    .setCustomId('inv_use_select')
    .setPlaceholder('Use a Potion or Apple from your inventory (1x)...')
    .addOptions(
      usableEntries.slice(0, 25).map((entry) => ({
        label: `Use ${entry.name} (Owned: ${getStock(user, entry)})`.slice(0, 100),
        description: entry.effectSummary.slice(0, 100),
        value: entry.id,
      }))
    );

  return [navRow, new ActionRowBuilder().addComponents(selectMenu)];
}

module.exports = {
  name: 'inventory',
  aliases: ['inv', 'bag'],
  description: 'View your Talismans, Food, Currency, Cash, Potions, Items, and NPCs',
  async execute(message) {
    const userId = String(message.author.id);
    let currentUser = syncUserActivityAndMps(userId);
    let currentTab = 'dragons';

    const msg = await message.reply({
      embeds: [buildInventoryEmbed(currentUser, message.author.username, currentTab)],
      components: buildInventoryComponents(currentUser, currentTab),
    });

    const collector = msg.createMessageComponentCollector({
      filter: (i) => i.user.id === userId,
      time: 120000,
    });

    collector.on('collect', async (interaction) => {
      currentUser = syncUserActivityAndMps(userId);

      if (interaction.customId.startsWith('inv_tab_')) {
        currentTab = interaction.customId.replace('inv_tab_', '');
        return interaction.update({
          content: null,
          embeds: [buildInventoryEmbed(currentUser, message.author.username, currentTab)],
          components: buildInventoryComponents(currentUser, currentTab),
        });
      }

      if (interaction.isStringSelectMenu() && interaction.customId === 'inv_use_select') {
        const chosenId = String(interaction.values?.[0] || '');
        const res = useInventoryEntry(userId, chosenId);
        currentUser = syncUserActivityAndMps(userId);

        const note =
          res.status === 'OK'
            ? `✨ Used ${res.entry.icon} **${res.entry.name}**! (*${res.entry.effectSummary}* • *Left:* \`${res.remaining}\`)`
            : res.status === 'NO_STOCK'
              ? `❌ You have no **${res.entry.name}** left in your inventory!`
              : '❌ Item not found.';

        return interaction.update({
          content: note,
          embeds: [buildInventoryEmbed(currentUser, message.author.username, currentTab)],
          components: buildInventoryComponents(currentUser, currentTab),
        });
      }
    });

    collector.on('end', () => {
      msg.edit({ components: [] }).catch(() => {});
    });
  },
};