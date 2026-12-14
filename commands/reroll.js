const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} = require('discord.js');
const {
  getUser,
  updateUser,
  getUserTotalMps,
  syncUserActivityAndMps,
  getEffectiveLuckMultiplier,
} = require('../utils/database');
const {
  NPC_VARIANTS,
  NPC_MUTATIONS,
  NPC_TIERS,
  NPC_TRAITS,
  getTraitByQuery,
  getTierByQuery,
  getVariantByQuery,
  getMutationByQuery,
  computeNpcMps,
  formatNpcDisplayName,
} = require('../data/npcs');
const { formatMoneySuffix } = require('../utils/moneyFormat');

const TIER_REROLL_COST_CASH = 50000; // Base cash cost if no tier item is used
const ITEM_REROLL_COST_COINS = 250; // Fallback coin cost if no charm/trait item is used

function rollWeighted(list, weightFn) {
  const pool = list
    .map((item) => ({ item, weight: Math.max(0, Number(weightFn(item) || 0)) }))
    .filter((e) => e.weight > 0);
  if (!pool.length) return list[0] || null;
  const total = pool.reduce((sum, e) => sum + e.weight, 0);
  let r = Math.random() * total;
  for (const e of pool) {
    r -= e.weight;
    if (r <= 0) return e.item;
  }
  return pool[pool.length - 1].item;
}

function rollNpcTrait(user, excludeTraitId = null) {
  const traitBuffActive = Number(user?.activeBuffs?.traitLuckUntil || 0) > Date.now();
  const candidates = NPC_TRAITS.filter((t) => String(t.id) !== String(excludeTraitId || ''));
  const pool = candidates.length > 0 ? candidates : NPC_TRAITS;

  return rollWeighted(pool, (tr) => {
    const baseW = Math.max(0.05, Number(tr.weight || 1));
    const rarityBoost = traitBuffActive && baseW <= 5 ? 3.2 : 1;
    return baseW * rarityBoost;
  });
}

function rollNpcVariant(user, excludeVariantId = null) {
  const luckMult = Math.max(1, getEffectiveLuckMultiplier(user));
  const variantBoost = Math.pow(luckMult, 0.25);

  // 35% base chance to roll a variant on reroll, scaling gently with luck
  const rollChance = Math.min(85, 35 * variantBoost);
  if (Math.random() * 100 >= rollChance) {
    return null;
  }

  const ordered = [...NPC_VARIANTS].sort(
    (a, b) => Number(a.chancePct || 100) - Number(b.chancePct || 100)
  );
  const filtered =
    ordered.length > 1 && excludeVariantId
      ? ordered.filter((v) => String(v.id) !== String(excludeVariantId))
      : ordered;

  for (const v of filtered) {
    const c = Math.min(75, Number(v.chancePct || 10) * variantBoost);
    if (Math.random() * 100 < c) {
      return v;
    }
  }
  return filtered[filtered.length - 1] || null;
}

function rollNpcMutations(user, existingMutationIds = []) {
  const luckMult = Math.max(1, getEffectiveLuckMultiplier(user));
  const traitBuffActive = Number(user?.activeBuffs?.traitLuckUntil || 0) > Date.now();
  const currentSet = new Set(
    Array.isArray(existingMutationIds) ? existingMutationIds.map(String) : []
  );

  // Stackable: keep existing mutations and roll for additional stackable mutations
  for (const m of NPC_MUTATIONS) {
    if (currentSet.has(String(m.id))) continue;
    const baseC = Number(m.chancePct || 10);
    const mult = (traitBuffActive ? 1.5 : 1) * Math.pow(luckMult, 0.2);
    if (Math.random() * 100 < Math.min(75, baseC * mult)) {
      currentSet.add(String(m.id));
    }
  }

  // Guarantee at least 1 mutation if none rolled
  if (currentSet.size === 0 && NPC_MUTATIONS.length > 0) {
    const picked = rollWeighted(NPC_MUTATIONS, (m) => Number(m.chancePct || 10));
    if (picked) currentSet.add(String(picked.id));
  }

  return Array.from(currentSet);
}

/**
 * Tier reroll with explicit 1.5% chance for Z and 0.1% chance for 帝
 */
function rollNpcTier(excludeTierKey = null) {
  const roll = Math.random() * 100;

  // 0.1% exact chance for 帝 (0.00% <= roll < 0.10%)
  if (roll < 0.1) {
    const emperorTier = getTierByQuery('帝');
    if (emperorTier && emperorTier.key !== excludeTierKey) return emperorTier;
  }

  // 1.5% exact chance for Z (0.10% <= roll < 1.60%)
  if (roll < 1.6) {
    const zTier = getTierByQuery('Z');
    if (zTier && zTier.key !== excludeTierKey) return zTier;
  }

  // Remaining 98.4% distributed across normal/high tiers (excluding 帝 and Z)
  const regularTiers = NPC_TIERS.filter(
    (t) =>
      String(t.key) !== '帝' &&
      String(t.key) !== 'Z' &&
      String(t.key) !== String(excludeTierKey || '')
  );
  const pool = regularTiers.length > 0 ? regularTiers : NPC_TIERS;

  return rollWeighted(pool, (t) => Math.max(0.1, Number(t.weight || 1)));
}

function getAvailableRerollResource(user, mode = 'all') {
  const items = user?.items && typeof user.items === 'object' ? user.items : {};
  const potions = user?.potions && typeof user.potions === 'object' ? user.potions : {};

  const mutationCharm = Math.max(0, Math.floor(Number(items.mutation_charm || 0)));
  const dragonTrait = Math.max(0, Math.floor(Number(items.dragon_trait || 0)));
  const mutationTrait = Math.max(0, Math.floor(Number(items.mutation_trait || 0)));
  const traitPotion = Math.max(0, Math.floor(Number(potions.trait_potion || 0)));
  const coins = Math.max(0, Number(user?.coins || 0));

  if (mode === 'trait') {
    if (dragonTrait > 0) return { kind: 'item', key: 'dragon_trait', label: '🐉 Dragon Trait' };
    if (traitPotion > 0) return { kind: 'potion', key: 'trait_potion', label: '🧪 Trait Potion' };
  }

  if (mode === 'variant' || mode === 'mutation') {
    if (mutationCharm > 0) return { kind: 'item', key: 'mutation_charm', label: '🔮 Mutation Charm' };
    if (mutationTrait > 0) return { kind: 'item', key: 'mutation_trait', label: '🧬 Mutation Trait' };
  }

  if (mutationCharm > 0) return { kind: 'item', key: 'mutation_charm', label: '🔮 Mutation Charm' };
  if (mutationTrait > 0) return { kind: 'item', key: 'mutation_trait', label: '🧬 Mutation Trait' };
  if (dragonTrait > 0) return { kind: 'item', key: 'dragon_trait', label: '🐉 Dragon Trait' };
  if (traitPotion > 0) return { kind: 'potion', key: 'trait_potion', label: '🧪 Trait Potion' };
  if (coins >= ITEM_REROLL_COST_COINS) {
    return {
      kind: 'coins',
      key: 'coins',
      cost: ITEM_REROLL_COST_COINS,
      label: `🪙 ${ITEM_REROLL_COST_COINS.toLocaleString()} Coins`,
    };
  }

  return null;
}

function consumeRerollResource(u, resource) {
  if (!resource) return false;
  if (resource.kind === 'item') {
    u.items = u.items && typeof u.items === 'object' ? u.items : {};
    const cur = Math.max(0, Math.floor(Number(u.items[resource.key] || 0)));
    if (cur <= 0) return false;
    u.items[resource.key] = cur - 1;
    return true;
  }
  if (resource.kind === 'potion') {
    u.potions = u.potions && typeof u.potions === 'object' ? u.potions : {};
    const cur = Math.max(0, Math.floor(Number(u.potions[resource.key] || 0)));
    if (cur <= 0) return false;
    u.potions[resource.key] = cur - 1;
    return true;
  }
  if (resource.kind === 'coins') {
    const cost = Number(resource.cost || ITEM_REROLL_COST_COINS);
    const cur = Math.max(0, Number(u.coins || 0));
    if (cur < cost) return false;
    u.coins = cur - cost;
    return true;
  }
  return false;
}

function applyItemRerollToNpc(userId, npcId, mode = 'all') {
  let outcome = null;

  updateUser(userId, (u) => {
    const list = Array.isArray(u.npcs) ? u.npcs : [];
    const target = list.find((n) => Number(n.id) === Number(npcId));
    if (!target) return u;

    const resource = getAvailableRerollResource(u, mode);
    if (!resource) {
      outcome = { error: 'NO_RESOURCE' };
      return u;
    }

    const oldMps = computeNpcMps(target, u.upgrades || {});
    const oldDisplayName = formatNpcDisplayName(target);
    const oldTrait = getTraitByQuery(target.traitId) || NPC_TRAITS[0];

    const spent = consumeRerollResource(u, resource);
    if (!spent) {
      outcome = { error: 'NO_RESOURCE' };
      return u;
    }

    if (mode === 'trait') {
      const nextTrait = rollNpcTrait(u, target.traitId);
      target.traitId = nextTrait.id;
    } else if (mode === 'variant') {
      const nextVariant = rollNpcVariant(u, target.variantId);
      target.variantId = nextVariant ? nextVariant.id : null;
    } else if (mode === 'mutation') {
      target.mutationIds = rollNpcMutations(u, target.mutationIds);
    } else {
      const nextTrait = rollNpcTrait(u, target.traitId);
      const nextVariant = rollNpcVariant(u, target.variantId);
      target.traitId = nextTrait.id;
      target.variantId = nextVariant ? nextVariant.id : null;
      target.mutationIds = rollNpcMutations(u, target.mutationIds);
    }

    const newMps = computeNpcMps(target, u.upgrades || {});
    const newDisplayName = formatNpcDisplayName(target);
    const newTrait = getTraitByQuery(target.traitId) || NPC_TRAITS[0];

    outcome = {
      npc: { ...target },
      resource,
      oldMps,
      newMps,
      oldDisplayName,
      newDisplayName,
      oldTrait,
      newTrait,
    };
    return u;
  });

  return outcome;
}

function applyTierRerollToNpc(userId, npcId) {
  let outcome = null;

  updateUser(userId, (u) => {
    const list = Array.isArray(u.npcs) ? u.npcs : [];
    const target = list.find((n) => Number(n.id) === Number(npcId));
    if (!target) return u;

    const cash = Math.max(0, Number(u.cash || 0));
    if (cash < TIER_REROLL_COST_CASH) {
      outcome = { error: 'NO_CASH', cash };
      return u;
    }

    const oldTier = getTierByQuery(target.tierKey) || NPC_TIERS[0];
    const oldMps = computeNpcMps(target, u.upgrades || {});

    u.cash = cash - TIER_REROLL_COST_CASH;
    u.totalMoneyEarned = Math.max(Number(u.totalMoneyEarned || 0), Number(u.cash || 0));

    const nextTier = rollNpcTier(target.tierKey);
    target.tierKey = nextTier.key;

    const newMps = computeNpcMps(target, u.upgrades || {});

    outcome = {
      npc: { ...target },
      oldTier,
      newTier,
      oldMps,
      newMps,
      remainingCash: u.cash,
    };
    return u;
  });

  return outcome;
}

async function handleItemReroll(message, args) {
  const userId = String(message.author.id);
  const npcId = Math.floor(Number(args?.[0]));
  if (!Number.isFinite(npcId) || npcId <= 0) {
    return message.reply(
      '❌ Usage: `.irr <npc-id> [all|trait|variant|mutation]`\n' +
        'Uses **Mutation Charm**, **Dragon Trait**, **Mutation Trait**, **Trait Potion**, or **250 Coins**.'
    );
  }

  const modeRaw = String(args?.[1] || 'all').toLowerCase();
  const mode = ['trait', 'traits'].includes(modeRaw)
    ? 'trait'
    : ['variant', 'variants'].includes(modeRaw)
      ? 'variant'
      : ['mutation', 'mutations'].includes(modeRaw)
        ? 'mutation'
        : 'all';

  const user = syncUserActivityAndMps(userId);
  const npc = (user.npcs || []).find((n) => Number(n.id) === npcId);
  if (!npc) {
    return message.reply(`❌ You do not own an NPC with ID \`#${npcId}\`.`);
  }

  const previewResource = getAvailableRerollResource(user, mode);
  if (!previewResource) {
    return message.reply(
      `❌ You don't have any reroll items/potions (**Mutation Charm**, **Dragon Trait**, **Mutation Trait**, **Trait Potion**) or at least **${ITEM_REROLL_COST_COINS.toLocaleString()} Coins**!`
    );
  }

  const confirmId = `irr_confirm_${userId}_${npcId}_${Date.now()}`;
  const cancelId = `irr_cancel_${userId}_${npcId}_${Date.now()}`;

  const promptEmbed = new EmbedBuilder()
    .setColor(0xf39c12)
    .setTitle(`🎲 Confirm Item Reroll — NPC #${npc.id}`)
    .setDescription(
      `**Target:** ${npc.icon} ${formatNpcDisplayName(npc)}\n` +
        `**Mode:** \`${mode.toUpperCase()}\` (Stackable Mutations + Single Variant + Trait)\n` +
        `**Cost:** **${previewResource.label}**\n\n` +
        `Click **Reroll Now** to confirm or **Cancel** to abort.`
    );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(confirmId)
      .setLabel('Reroll Now')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(cancelId)
      .setLabel('Cancel')
      .setStyle(ButtonStyle.Secondary)
  );

  const promptMsg = await message.reply({
    embeds: [promptEmbed],
    components: [row],
  });

  const collector = promptMsg.createMessageComponentCollector({
    filter: (i) => i.user.id === userId,
    time: 30000,
    max: 1,
  });

  collector.on('collect', async (btn) => {
    if (btn.customId === cancelId) {
      return btn.update({
        embeds: [
          new EmbedBuilder()
            .setColor(0x95a5a6)
            .setTitle('❌ Item Reroll Cancelled')
            .setDescription('No items or currency were spent.'),
        ],
        components: [],
      });
    }

    const res = applyItemRerollToNpc(userId, npcId, mode);
    if (!res || res.error === 'NO_RESOURCE') {
      return btn.update({
        content: '❌ Reroll failed: insufficient item/potion/coin stock.',
        embeds: [],
        components: [],
      });
    }

    const updatedUser = getUser(userId);
    const tierObj = getTierByQuery(res.npc.tierKey) || NPC_TIERS[0];
    const variantObj = res.npc.variantId ? getVariantByQuery(res.npc.variantId) : null;
    const mutationObjs = Array.isArray(res.npc.mutationIds)
      ? res.npc.mutationIds.map((id) => getMutationByQuery(id)).filter(Boolean)
      : [];

    const resultEmbed = new EmbedBuilder()
      .setColor(0x2ecc71)
      .setTitle(`✨ Item Reroll Complete — NPC #${res.npc.id}`)
      .setDescription(
        `**Spent:** **${res.resource.label}**\n\n` +
          `**Before:** ${res.oldDisplayName} • ${res.oldTrait.icon} ${res.oldTrait.name} • 💰 **${formatMoneySuffix(res.oldMps)}/s**\n` +
          `**After:** ${res.npc.icon} ${res.newDisplayName}\n` +
          `**Traits:** ${res.newTrait.icon} **${res.newTrait.name}**\n` +
          `**Variant:** ${variantObj ? `${variantObj.icon} **${variantObj.name}**` : '*None*'}\n` +
          `**Mutations (${mutationObjs.length}):** ${mutationObjs.length > 0 ? mutationObjs.map((m) => `${m.icon} **${m.name}**`).join(', ') : '*None*'}\n` +
          `**Tier:** **${tierObj.label}** • **Level:** **${res.npc.level}**\n` +
          `**Mps:** 💰 **${formatMoneySuffix(res.newMps)}/s**`
      )
      .setFooter({
        text: `Total MPS: ${formatMoneySuffix(getUserTotalMps(updatedUser))}/s`,
      });

    return btn.update({
      embeds: [resultEmbed],
      components: [],
    });
  });

  collector.on('end', (collected) => {
    if (collected.size === 0) {
      promptMsg.edit({ components: [] }).catch(() => {});
    }
  });
}

async function handleTierReroll(message, args) {
  const userId = String(message.author.id);
  const npcId = Math.floor(Number(args?.[0]));
  if (!Number.isFinite(npcId) || npcId <= 0) {
    return message.reply(
      `❌ Usage: \`.trr <npc-id>\`\n` +
        `Cost: 💰 **${formatMoneySuffix(TIER_REROLL_COST_CASH)}** Cash • Special odds: **1.5% for Z**, **0.1% for 帝**`
    );
  }

  const user = syncUserActivityAndMps(userId);
  const npc = (user.npcs || []).find((n) => Number(n.id) === npcId);
  if (!npc) {
    return message.reply(`❌ You do not own an NPC with ID \`#${npcId}\`.`);
  }

  if (Number(user.cash || 0) < TIER_REROLL_COST_CASH) {
    return message.reply(
      `❌ You need 💰 **${formatMoneySuffix(TIER_REROLL_COST_CASH)}** Cash to reroll tier! (Your Cash: 💰 **${formatMoneySuffix(user.cash || 0)}**)`
    );
  }

  const res = applyTierRerollToNpc(userId, npcId);
  if (!res || res.error === 'NO_CASH') {
    return message.reply(
      `❌ Insufficient Cash! Required: 💰 **${formatMoneySuffix(TIER_REROLL_COST_CASH)}**.`
    );
  }

  const updatedUser = getUser(userId);
  const traitObj = getTraitByQuery(res.npc.traitId) || NPC_TRAITS[0];
  const isSpecialTier = res.newTier.key === '帝' || res.newTier.key === 'Z';

  const embed = new EmbedBuilder()
    .setColor(res.newTier.key === '帝' ? 0xffd700 : res.newTier.key === 'Z' ? 0x9b59b6 : 0x3498db)
    .setTitle(
      isSpecialTier
        ? `🌟 JACKPOT TIER ROLL! — NPC #${res.npc.id}`
        : `🎚️ Tier Reroll — NPC #${res.npc.id}`
    )
    .setDescription(
      `${isSpecialTier ? `⚡ **RARE TIER HIT (${res.newTier.key === '帝' ? '0.1%' : '1.5%'})!**\n\n` : ''}` +
        `**Name:** ${res.npc.icon} ${formatNpcDisplayName(res.npc)}\n` +
        `**Traits:** ${traitObj.icon} **${traitObj.name}**\n` +
        `**Tier:** **${res.oldTier.label}** ➜ **${res.newTier.label}**\n` +
        `**Level:** **${res.npc.level}**\n` +
        `**Mps:** 💰 **${formatMoneySuffix(res.oldMps)}/s** ➜ 💰 **${formatMoneySuffix(res.newMps)}/s**`
    )
    .setFooter({
      text: `Cash Left: ${formatMoneySuffix(res.remainingCash)} • Total MPS: ${formatMoneySuffix(getUserTotalMps(updatedUser))}/s`,
    });

  return message.reply({ embeds: [embed] });
}

module.exports = {
  name: 'irr',
  aliases: ['trr'],
  description: 'Reroll NPC traits/variants/mutations (.irr) or NPC tier (.trr)',
  async execute(message, args, client, invokedCommand) {
    const rawCmd = String(
      invokedCommand ||
        message.content
          .trim()
          .slice(1)
          .split(/\s+/)[0] ||
        'irr'
    ).toLowerCase();

    if (rawCmd === 'trr') {
      return handleTierReroll(message, args);
    }

    return handleItemReroll(message, args);
  },
};