const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  EmbedBuilder,
} = require('discord.js');
const {
  MAX_EQUIPPED_NPC_SLOTS_DEFAULT,
  MAX_EQUIPPED_NPC_SLOTS_CAP,
  EXTRA_NPC_SLOT_COST_CASH,
  getUser,
  updateUser,
  addNpcToUser,
  getUserTotalMps,
  syncUserActivityAndMps,
  getEffectiveLuckMultiplier,
} = require('../utils/database');
const {
  NPC_LIST,
  NPC_VARIANTS,
  NPC_MUTATIONS,
  NPC_TIERS,
  NPC_TRAITS,
  SECRET_NPC_CHANCE_PCT,
  SECRET_NPC_ICON,
  SECRET_NPC_TAG_EMOJI,
  getTraitByQuery,
  getTierByQuery,
  getVariantByQuery,
  getMutationByQuery,
  computeNpcMps,
  formatNpcDisplayName,
} = require('../data/npcs');
const { formatMoneySuffix } = require('../utils/moneyFormat');

const spawnCooldowns = new Map();
const SPAWN_COOLDOWN_MS = 2000;

function rollWeightedFromTable(entries, weightFn) {
  const pool = entries
    .map((item) => ({ item, weight: Math.max(0, Number(weightFn(item) || 0)) }))
    .filter((entry) => entry.weight > 0);

  if (pool.length === 0) return entries[0] || null;
  const totalWeight = pool.reduce((sum, e) => sum + e.weight, 0);
  let roll = Math.random() * totalWeight;

  for (const entry of pool) {
    roll -= entry.weight;
    if (roll <= 0) return entry.item;
  }
  return pool[pool.length - 1].item;
}

function getEquippedNpcObjects(user) {
  const npcs = Array.isArray(user?.npcs) ? user.npcs : [];
  const slotCap = Math.max(
    MAX_EQUIPPED_NPC_SLOTS_DEFAULT,
    Math.min(
      MAX_EQUIPPED_NPC_SLOTS_CAP,
      Number(user?.npcSlotsUnlocked ?? MAX_EQUIPPED_NPC_SLOTS_DEFAULT)
    )
  );
  const equippedIds = Array.isArray(user?.equippedNpcs)
    ? user.equippedNpcs.map(Number).slice(0, slotCap)
    : [];

  return equippedIds
    .map((id) => npcs.find((n) => Number(n.id) === id))
    .filter(Boolean);
}

function getEquippedSpawnPerks(user) {
  const equipped = getEquippedNpcObjects(user);
  let extraSpawnRolls = 0;
  let auroraBonusPct = 0;
  let variantBonusPct = 0;

  for (const npc of equipped) {
    const baseId = String(npc.baseSpeciesId || npc.speciesId || '').toLowerCase();
    const perks = npc.perks && typeof npc.perks === 'object' ? npc.perks : {};

    if (baseId === 'devoir_xigris' || perks.duplicateSpawn) {
      extraSpawnRolls += Math.max(1, Number(perks.extraSpawns || 1));
    }
    if (baseId === 'galaxian_emperor' || Number(perks.auroraChanceBonusPct || 0) > 0) {
      auroraBonusPct += Number(perks.auroraChanceBonusPct || 5);
    }
    if (baseId === 'dragon_mez' || Number(perks.variantChanceBonusPct || 0) > 0) {
      variantBonusPct += Number(perks.variantChanceBonusPct || 50);
    }
  }

  return {
    extraSpawnRolls,
    auroraBonusPct,
    variantBonusPct,
  };
}

function rollSingleNpcSpawn(user) {
  const luckMult = getEffectiveLuckMultiplier(user);
  const perks = getEquippedSpawnPerks(user);
  const traitLuckActive = Number(user?.activeBuffs?.traitLuckUntil || 0) > Date.now();

  // 1. Roll NPC Species (weighted with luck boost for rarer NPCs)
  const species = rollWeightedFromTable(NPC_LIST, (n) => {
    const baseChance = Math.max(0.01, Number(n.spawnChance || 1));
    // Rarer NPCs scale stronger with Luck
    const rarityExponent = baseChance <= 1 ? 0.55 : baseChance <= 5 ? 0.35 : 0.15;
    return baseChance * Math.pow(Math.max(1, luckMult), rarityExponent);
  });

  // 2. Roll Secret 0.1% conversion (scales gently with luck)
  const effectiveSecretChance = Math.min(
    25,
    SECRET_NPC_CHANCE_PCT * Math.pow(Math.max(1, luckMult), 0.25)
  );
  const isSecret = Math.random() * 100 < effectiveSecretChance;

  // 3. Roll Single Variant (only 1 variant allowed per NPC)
  let chosenVariant = null;
  const variantBoostFactor =
    (1 + perks.variantBonusPct / 100) * Math.pow(Math.max(1, luckMult), 0.2);
  const orderedVariants = [...NPC_VARIANTS].sort(
    (a, b) => Number(a.chancePct || 100) - Number(b.chancePct || 100)
  );
  for (const v of orderedVariants) {
    const chance = Math.min(75, Number(v.chancePct || 0) * variantBoostFactor);
    if (Math.random() * 100 < chance) {
      chosenVariant = v;
      break;
    }
  }

  // 4. Roll Stackable Mutations (multiple mutations can stack!)
  const mutationIds = [];
  for (const m of NPC_MUTATIONS) {
    let chance = Number(m.chancePct || 0) * Math.pow(Math.max(1, luckMult), 0.2);
    if (String(m.id) === 'aurora' && perks.auroraBonusPct > 0) {
      chance += perks.auroraBonusPct;
    }
    if (Math.random() * 100 < Math.min(80, chance)) {
      mutationIds.push(m.id);
    }
  }

  // 5. Roll Tier
  const chosenTier = rollWeightedFromTable(NPC_TIERS, (t) => {
    const w = Math.max(0.01, Number(t.weight || 1));
    const scale = w <= 2 ? 0.35 : 0.1;
    return w * Math.pow(Math.max(1, luckMult), scale);
  });

  // 6. Roll Trait
  const chosenTrait = rollWeightedFromTable(NPC_TRAITS, (tr) => {
    const w = Math.max(0.01, Number(tr.weight || 1));
    const boost = traitLuckActive && w <= 5 ? 3.5 : 1;
    return w * boost * Math.pow(Math.max(1, luckMult), w <= 5 ? 0.3 : 0.1);
  });

  return {
    speciesId: isSecret ? `secret_${species.id}` : species.id,
    baseSpeciesId: species.id,
    name: isSecret ? `Secret ${species.name}` : species.name,
    icon: isSecret ? SECRET_NPC_ICON : species.icon,
    baseMps: isSecret ? Number(species.baseMps || 1000) * 10 : Number(species.baseMps || 1000),
    moneyBonusPct: Number(species.moneyBonusPct || 0),
    isSecret,
    variantId: chosenVariant ? chosenVariant.id : null,
    mutationIds,
    tierKey: chosenTier ? chosenTier.key : 'D',
    traitId: chosenTrait ? chosenTrait.id : 'ninja',
    level: 1,
    abilityTitle: species.abilityTitle || '',
    abilityDescription: species.abilityDescription || '',
    perks: species.perks ? { ...species.perks } : {},
  };
}

function buildNpcCardEmbed(npc, user, ownerUsername) {
  const traitObj = getTraitByQuery(npc.traitId) || NPC_TRAITS[0];
  const tierObj = getTierByQuery(npc.tierKey) || NPC_TIERS[0];
  const variantObj = npc.variantId ? getVariantByQuery(npc.variantId) : null;
  const mutationObjs = Array.isArray(npc.mutationIds)
    ? npc.mutationIds.map((id) => getMutationByQuery(id)).filter(Boolean)
    : [];

  const mps = computeNpcMps(npc, user?.upgrades || {});
  const displayName = formatNpcDisplayName(npc);
  const isEquipped =
    Array.isArray(user?.equippedNpcs) && user.equippedNpcs.map(Number).includes(Number(npc.id));

  const tagsLine = [];
  if (npc.isSecret) {
    tagsLine.push(`${SECRET_NPC_TAG_EMOJI} **SECRET (${SECRET_NPC_CHANCE_PCT}%)**`);
  }
  if (variantObj) {
    tagsLine.push(`${variantObj.icon} **${variantObj.name}**`);
  }
  if (mutationObjs.length > 0) {
    tagsLine.push(mutationObjs.map((m) => `${m.icon} **${m.name}**`).join(' • '));
  }

  const abilityHeader = npc.abilityTitle ? `**${npc.abilityTitle}** — ` : '';
  const abilityBody = npc.abilityDescription || 'Generates passive cash every second.';

  const descriptionLines = [
    ...(tagsLine.length > 0 ? [tagsLine.join(' | '), ''] : []),
    `**Name:** ${npc.icon} ${displayName}`,
    `**Traits:** ${traitObj.icon} **${traitObj.name}**`,
    `**Tier:** **${tierObj.label}**`,
    `**Level:** **${Number(npc.level || 1)}**`,
    `**Mps:** 💰 **${formatMoneySuffix(mps)}/s**`,
    '',
    `**Ability:** ${abilityHeader}${abilityBody}`,
  ];

  return new EmbedBuilder()
    .setColor(npc.isSecret ? 0xff007f : 0x5865f2)
    .setTitle(`NPC #${npc.id} ${isEquipped ? '• [EQUIPPED]' : ''}`)
    .setDescription(descriptionLines.join('\n'))
    .setFooter({
      text: `Owner: ${ownerUsername} • Equipped Slots: ${(user?.equippedNpcs || []).length}/${user?.npcSlotsUnlocked || MAX_EQUIPPED_NPC_SLOTS_DEFAULT}`,
    });
}

function buildNpcInventoryView(user, username, page = 1, secretOnly = false) {
  const allNpcs = Array.isArray(user?.npcs) ? user.npcs : [];
  const equippedSet = new Set(
    Array.isArray(user?.equippedNpcs) ? user.equippedNpcs.map(Number) : []
  );

  const filtered = secretOnly ? allNpcs.filter((n) => Boolean(n.isSecret)) : [...allNpcs];

  // Sort: Equipped first, then highest MPS, then newest ID
  filtered.sort((a, b) => {
    const aEq = equippedSet.has(Number(a.id)) ? 1 : 0;
    const bEq = equippedSet.has(Number(b.id)) ? 1 : 0;
    if (bEq !== aEq) return bEq - aEq;
    const mpsDiff = computeNpcMps(b, user?.upgrades || {}) - computeNpcMps(a, user?.upgrades || {});
    if (mpsDiff !== 0) return mpsDiff;
    return Number(b.id) - Number(a.id);
  });

  const perPage = 8;
  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const safePage = Math.max(1, Math.min(totalPages, page));
  const start = (safePage - 1) * perPage;
  const slice = filtered.slice(start, start + perPage);

  const totalMps = getUserTotalMps(user);
  const slotCap = Number(user?.npcSlotsUnlocked || MAX_EQUIPPED_NPC_SLOTS_DEFAULT);

  const lines =
    slice.length > 0
      ? slice.map((npc) => {
          const traitObj = getTraitByQuery(npc.traitId) || NPC_TRAITS[0];
          const tierObj = getTierByQuery(npc.tierKey) || NPC_TIERS[0];
          const mps = computeNpcMps(npc, user?.upgrades || {});
          const eqBadge = equippedSet.has(Number(npc.id)) ? '✅ ' : '';
          const secretBadge = npc.isSecret ? `${SECRET_NPC_TAG_EMOJI} ` : '';
          const dName = formatNpcDisplayName(npc);
          return `${eqBadge}\`#${npc.id}\` ${secretBadge}${npc.icon} ${dName} • **Lv.${npc.level || 1}** [${tierObj.label}] • ${traitObj.icon} ${traitObj.name} • 💰 **${formatMoneySuffix(mps)}/s**`;
        })
      : [
          secretOnly
            ? `*You don't own any ${SECRET_NPC_TAG_EMOJI} Secret NPCs (${SECRET_NPC_CHANCE_PCT}%) yet! Use \`.spawnpc\` to hunt!*`
            : '*You have no NPCs yet! Use `.spawnpc` to spawn your first NPC.*',
        ];

  const embed = new EmbedBuilder()
    .setColor(secretOnly ? 0xff007f : 0x2ecc71)
    .setTitle(
      secretOnly
        ? `${SECRET_NPC_TAG_EMOJI} ${username}'s SECRET NPCs (${SECRET_NPC_CHANCE_PCT}%)`
        : `👥 ${username}'s NPC COLLECTION`
    )
    .setDescription(
      `**Total MPS:** 💰 **${formatMoneySuffix(totalMps)}/s** | **Equipped:** \`${equippedSet.size}/${slotCap}\` | **Owned:** \`${allNpcs.length}\`\n\n` +
        lines.join('\n')
    )
    .setFooter({
      text: `Page ${safePage}/${totalPages} • Use .npc info <id>, .npc equip <id>, .npc unequip <id>, .npc buy slot`,
    });

  const navRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('vnpc_prev')
      .setLabel('Prev')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(safePage <= 1),
    new ButtonBuilder()
      .setCustomId('vnpc_next')
      .setLabel('Next')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(safePage >= totalPages),
    new ButtonBuilder()
      .setCustomId('vnpc_toggle_secret')
      .setLabel(secretOnly ? 'Show All NPCs' : `Secret NPCs (${SECRET_NPC_CHANCE_PCT}%)`)
      .setEmoji('1581684723925655582')
      .setStyle(secretOnly ? ButtonStyle.Primary : ButtonStyle.Danger)
  );

  const components = [navRow];

  if (slice.length > 0) {
    const selectMenu = new StringSelectMenuBuilder()
      .setCustomId('vnpc_inspect_select')
      .setPlaceholder('Select an NPC on this page to view full card...')
      .addOptions(
        slice.map((n) => ({
          label: `#${n.id} ${n.name} (Lv.${n.level || 1})`.slice(0, 100),
          description: `MPS: ${formatMoneySuffix(computeNpcMps(n, user?.upgrades || {}))}/s`.slice(
            0,
            100
          ),
          value: String(n.id),
        }))
      );
    components.push(new ActionRowBuilder().addComponents(selectMenu));
  }

  return { embed, components, page: safePage, totalPages };
}

async function handleSpawnNpcCommand(message) {
  const userId = String(message.author.id);
  const now = Date.now();
  const lastUse = spawnCooldowns.get(userId) || 0;
  if (now - lastUse < SPAWN_COOLDOWN_MS) {
    const leftSec = ((SPAWN_COOLDOWN_MS - (now - lastUse)) / 1000).toFixed(1);
    return message.reply(`⏳ Wait **${leftSec}s** before spawning another NPC.`);
  }
  spawnCooldowns.set(userId, now);

  const syncedUser = syncUserActivityAndMps(userId);
  const perks = getEquippedSpawnPerks(syncedUser);
  const totalRolls = 1 + perks.extraSpawnRolls;

  const spawnedResults = [];
  for (let i = 0; i < totalRolls; i += 1) {
    const rolled = rollSingleNpcSpawn(syncedUser);
    const created = addNpcToUser(userId, rolled, { autoEquip: true });
    spawnedResults.push(created);
  }

  const updatedUser = getUser(userId);
  const cards = spawnedResults.map((npc) => {
    const traitObj = getTraitByQuery(npc.traitId) || NPC_TRAITS[0];
    const tierObj = getTierByQuery(npc.tierKey) || NPC_TIERS[0];
    const mps = computeNpcMps(npc, updatedUser.upgrades || {});
    const displayName = formatNpcDisplayName(npc);
    const secretLine = npc.isSecret
      ? `${SECRET_NPC_TAG_EMOJI} **SECRET NPC SPAWN (${SECRET_NPC_CHANCE_PCT}%)!**\n`
      : '';
    const abilityHeader = npc.abilityTitle ? `**${npc.abilityTitle}** — ` : '';

    return (
      `${secretLine}` +
      `**Name:** ${npc.icon} ${displayName} (\`#${npc.id}\`)\n` +
      `**Traits:** ${traitObj.icon} **${traitObj.name}**\n` +
      `**Tier:** **${tierObj.label}**\n` +
      `**Level:** **${npc.level}**\n` +
      `**Mps:** 💰 **${formatMoneySuffix(mps)}/s**\n` +
      `**Ability:** ${abilityHeader}${npc.abilityDescription}`
    );
  });

  const duplicateNotice =
    perks.extraSpawnRolls > 0
      ? `⚡ **Devoir Xigris Ability Triggered!** Spawned **${spawnedResults.length} NPCs** at once!\n\n`
      : '';

  const embed = new EmbedBuilder()
    .setColor(spawnedResults.some((n) => n.isSecret) ? 0xff007f : 0xf1c40f)
    .setTitle('✨ NPC SPAWNED!')
    .setDescription(`${duplicateNotice}${cards.join('\n\n───────────────\n\n')}`)
    .setFooter({
      text: `Total MPS: ${formatMoneySuffix(getUserTotalMps(updatedUser))}/s • Cash: ${formatMoneySuffix(updatedUser.cash)}`,
    });

  return message.reply({ embeds: [embed] });
}

async function handleViewNpcCommand(message) {
  const userId = String(message.author.id);
  let currentUser = syncUserActivityAndMps(userId);
  let page = 1;
  let secretOnly = false;

  let view = buildNpcInventoryView(currentUser, message.author.username, page, secretOnly);
  page = view.page;

  const msg = await message.reply({
    embeds: [view.embed],
    components: view.components,
  });

  const collector = msg.createMessageComponentCollector({
    filter: (i) => i.user.id === userId,
    time: 120000,
  });

  collector.on('collect', async (interaction) => {
    currentUser = syncUserActivityAndMps(userId);

    if (interaction.customId === 'vnpc_prev' && page > 1) {
      page -= 1;
    } else if (interaction.customId === 'vnpc_next' && page < view.totalPages) {
      page += 1;
    } else if (interaction.customId === 'vnpc_toggle_secret') {
      secretOnly = !secretOnly;
      page = 1;
    } else if (
      interaction.isStringSelectMenu() &&
      interaction.customId === 'vnpc_inspect_select'
    ) {
      const selectedId = Number(interaction.values?.[0]);
      const found = (currentUser.npcs || []).find((n) => Number(n.id) === selectedId);
      if (!found) {
        return interaction.reply({ content: '❌ NPC not found.', ephemeral: true });
      }
      const cardEmbed = buildNpcCardEmbed(found, currentUser, message.author.username);
      const backRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('vnpc_back_list')
          .setLabel('Back to List')
          .setStyle(ButtonStyle.Secondary)
      );
      return interaction.update({
        embeds: [cardEmbed],
        components: [backRow],
      });
    }

    view = buildNpcInventoryView(currentUser, message.author.username, page, secretOnly);
    page = view.page;
    return interaction.update({
      embeds: [view.embed],
      components: view.components,
    });
  });

  collector.on('end', () => {
    msg.edit({ components: [] }).catch(() => {});
  });
}

module.exports = {
  name: 'npc',
  aliases: ['vnpc', 'spawnpc', 'enpc', 'npcs'],
  description: 'Spawn, view, inspect, equip, unequip, and buy slots for NPCs',
  async execute(message, args, client, invokedCommand) {
    const rawCmd = String(
      invokedCommand ||
        message.content
          .trim()
          .slice(1)
          .split(/\s+/)[0] ||
        'npc'
    ).toLowerCase();

    const userId = String(message.author.id);

    // Direct command aliases: .spawnpc / .vnpc / .enpc
    if (rawCmd === 'spawnpc') {
      return handleSpawnNpcCommand(message);
    }

    if (rawCmd === 'vnpc' || rawCmd === 'npcs') {
      return handleViewNpcCommand(message);
    }

    const sub = String(args?.[0] || '').toLowerCase();

    if (rawCmd === 'enpc' || sub === 'equip') {
      const targetIdToken = rawCmd === 'enpc' ? args?.[0] : args?.[1];
      const npcId = Math.floor(Number(targetIdToken));
      if (!Number.isFinite(npcId) || npcId <= 0) {
        return message.reply('❌ Usage: `.npc equip <npc-id>` (or `.enpc <npc-id>`)');
      }

      const user = syncUserActivityAndMps(userId);
      const found = (user.npcs || []).find((n) => Number(n.id) === npcId);
      if (!found) {
        return message.reply(`❌ You do not own an NPC with ID \`#${npcId}\`.`);
      }

      const slotCap = Number(user.npcSlotsUnlocked || MAX_EQUIPPED_NPC_SLOTS_DEFAULT);
      const currentEq = Array.isArray(user.equippedNpcs) ? user.equippedNpcs.map(Number) : [];

      if (currentEq.includes(npcId)) {
        return message.reply(`ℹ️ NPC \`#${npcId}\` (**${found.name}**) is already equipped.`);
      }

      if (currentEq.length >= slotCap) {
        return message.reply(
          `❌ All **${slotCap}/${slotCap}** NPC slots are full! Unequip one with \`.npc unequip <id>\` or unlock a slot for **${formatMoneySuffix(EXTRA_NPC_SLOT_COST_CASH)}** Cash using \`.npc buy slot\`.`
        );
      }

      const updated = updateUser(userId, (u) => {
        u.equippedNpcs = [...(u.equippedNpcs || []).map(Number), npcId];
        return u;
      });

      const dName = formatNpcDisplayName(found);
      return message.reply(
        `✅ Equipped ${found.icon} ${dName} (\`#${npcId}\`)! **Slots:** \`${updated.equippedNpcs.length}/${slotCap}\` • **Total MPS:** 💰 **${formatMoneySuffix(getUserTotalMps(updated))}/s**`
      );
    }

    if (sub === 'unequip') {
      const npcId = Math.floor(Number(args?.[1]));
      if (!Number.isFinite(npcId) || npcId <= 0) {
        return message.reply('❌ Usage: `.npc unequip <npc-id>`');
      }

      const user = syncUserActivityAndMps(userId);
      const currentEq = Array.isArray(user.equippedNpcs) ? user.equippedNpcs.map(Number) : [];
      if (!currentEq.includes(npcId)) {
        return message.reply(`ℹ️ NPC \`#${npcId}\` is not currently equipped.`);
      }

      const updated = updateUser(userId, (u) => {
        u.equippedNpcs = (u.equippedNpcs || []).map(Number).filter((id) => id !== npcId);
        return u;
      });

      const slotCap = Number(updated.npcSlotsUnlocked || MAX_EQUIPPED_NPC_SLOTS_DEFAULT);
      return message.reply(
        `🔄 Unequipped NPC \`#${npcId}\`. **Slots:** \`${updated.equippedNpcs.length}/${slotCap}\` • **Total MPS:** 💰 **${formatMoneySuffix(getUserTotalMps(updated))}/s**`
      );
    }

    if (sub === 'buy' && ['slot', 'slots'].includes(String(args?.[1] || '').toLowerCase())) {
      const user = syncUserActivityAndMps(userId);
      const currentSlots = Number(user.npcSlotsUnlocked || MAX_EQUIPPED_NPC_SLOTS_DEFAULT);

      if (currentSlots >= MAX_EQUIPPED_NPC_SLOTS_CAP) {
        return message.reply(
          `✅ You already have the maximum **${MAX_EQUIPPED_NPC_SLOTS_CAP}/${MAX_EQUIPPED_NPC_SLOTS_CAP}** NPC slots unlocked!`
        );
      }

      if (Number(user.cash || 0) < EXTRA_NPC_SLOT_COST_CASH) {
        return message.reply(
          `❌ You need **${formatMoneySuffix(EXTRA_NPC_SLOT_COST_CASH)}** Cash to unlock an extra NPC slot! (Your Cash: **${formatMoneySuffix(user.cash || 0)}**)`
        );
      }

      const updated = updateUser(userId, (u) => {
        u.cash = Math.max(0, Number(u.cash || 0) - EXTRA_NPC_SLOT_COST_CASH);
        u.npcSlotsUnlocked = Math.min(
          MAX_EQUIPPED_NPC_SLOTS_CAP,
          Number(u.npcSlotsUnlocked || MAX_EQUIPPED_NPC_SLOTS_DEFAULT) + 1
        );
        return u;
      });

      return message.reply(
        `🎉 Unlocked +1 NPC Equip Slot for **${formatMoneySuffix(EXTRA_NPC_SLOT_COST_CASH)}** Cash! **Slots:** \`${updated.npcSlotsUnlocked}/${MAX_EQUIPPED_NPC_SLOTS_CAP}\` • **Remaining Cash:** **${formatMoneySuffix(updated.cash)}**`
      );
    }

    if (sub === 'info' || /^\d+$/.test(sub)) {
      const targetId = sub === 'info' ? Math.floor(Number(args?.[1])) : Math.floor(Number(sub));
      if (!Number.isFinite(targetId) || targetId <= 0) {
        return message.reply('❌ Usage: `.npc info <npc-id>`');
      }

      const user = syncUserActivityAndMps(userId);
      const found = (user.npcs || []).find((n) => Number(n.id) === targetId);
      if (!found) {
        return message.reply(`❌ You do not own an NPC with ID \`#${targetId}\`.`);
      }

      const embed = buildNpcCardEmbed(found, user, message.author.username);
      return message.reply({ embeds: [embed] });
    }

    // Default `.npc` overview: show currently equipped NPCs & help
    const user = syncUserActivityAndMps(userId);
    const equipped = getEquippedNpcObjects(user);
    const slotCap = Number(user.npcSlotsUnlocked || MAX_EQUIPPED_NPC_SLOTS_DEFAULT);
    const totalMps = getUserTotalMps(user);

    const eqLines =
      equipped.length > 0
        ? equipped.map((npc, idx) => {
            const traitObj = getTraitByQuery(npc.traitId) || NPC_TRAITS[0];
            const tierObj = getTierByQuery(npc.tierKey) || NPC_TIERS[0];
            const mps = computeNpcMps(npc, user.upgrades || {});
            const dName = formatNpcDisplayName(npc);
            return `**Slot ${idx + 1}:** \`#${npc.id}\` ${npc.icon} ${dName} • **Lv.${npc.level || 1}** [${tierObj.label}] • ${traitObj.icon} ${traitObj.name} • 💰 **${formatMoneySuffix(mps)}/s**`;
          })
        : ['*No NPCs equipped yet. Use `.spawnpc` or `.npc equip <id>`!*'];

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle(`👥 ${message.author.username}'s EQUIPPED NPCs (${equipped.length}/${slotCap})`)
      .setDescription(
        `**Cash:** 💰 **${formatMoneySuffix(user.cash)}** | **Total MPS:** 💰 **${formatMoneySuffix(totalMps)}/s**\n\n` +
          eqLines.join('\n') +
          '\n\n**Commands:**\n' +
          '• `.spawnpc` — Spawn a new NPC\n' +
          '• `.vnpc` — View all owned NPCs & Secret NPCs (`0.1%`)\n' +
          '• `.npc info <id>` — View full NPC card (`Name`, `Traits`, `Tier`, `Level`, `Mps`, `Ability`)\n' +
          '• `.npc equip <id>` / `.npc unequip <id>` — Manage equipped NPCs\n' +
          `• \`.npc buy slot\` — Unlock extra slot (**${formatMoneySuffix(EXTRA_NPC_SLOT_COST_CASH)}** Cash, max **${MAX_EQUIPPED_NPC_SLOTS_CAP}** slots)`
      );

    return message.reply({ embeds: [embed] });
  },
};