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
  NPC_TIERS,
  SECRET_TAG_ICON,
  SECRET_TAG_CHANCE_PCT,
  rollNpcSpawn,
  getNpcDefinitionByQuery,
  getTraitByQuery,
  getTierByQuery,
  computeNpcMps,
  formatNpcNameLine,
  getNpcImageUrl,
  formatNpcCardBody,
} = require('../data/npcs');
const { formatMoneySuffix } = require('../utils/moneyFormat');

const spawnCooldowns = new Map();
const SPAWN_COOLDOWN_MS = 3000; // 3 seconds cooldown

function getNpcRarityRank(npc) {
  if (typeof npc?.rarityOrder === 'number' && Number.isFinite(npc.rarityOrder)) {
    return npc.rarityOrder;
  }
  const def = getNpcDefinitionByQuery(npc?.speciesId || npc?.name);
  if (def && typeof def.rarityOrder === 'number') {
    return def.rarityOrder;
  }
  return 0;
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
  let duplicateChancePct = 0;
  let forceAurora = false;
  let variantBonusPct = 0;

  for (const npc of equipped) {
    const baseId = String(npc.baseSpeciesId || npc.speciesId || '').toLowerCase();
    const perks = npc.perks && typeof npc.perks === 'object' ? npc.perks : {};

    if (
      baseId === 'devoir_xigris' ||
      perks.duplicateNpcSpawn ||
      Number(perks.duplicateChancePct || 0) > 0
    ) {
      duplicateChancePct += Number(perks.duplicateChancePct || 5);
    }
    if (baseId === 'galaxian_emperor' || Number(perks.npcAuroraChancePct || 0) > 0) {
      if (Math.random() * 100 < Number(perks.npcAuroraChancePct || 5)) {
        forceAurora = true;
      }
    }
    if (baseId === 'dragon_mez' || Number(perks.variantSpawnBonusPct || 0) > 0) {
      variantBonusPct += Number(perks.variantSpawnBonusPct || 50);
    }
  }

  return {
    duplicateChancePct: Math.min(50, duplicateChancePct),
    forceAurora,
    variantBonusPct,
  };
}

function formatTraitShort(npc) {
  const tr = npc?.traitId ? getTraitByQuery(npc.traitId) : null;
  return tr ? `${tr.icon} ${tr.name}` : 'None';
}

function buildNpcCardEmbed(npc, user, ownerUsername) {
  const mps = computeNpcMps(npc, user?.upgrades || {});
  const isEquipped =
    Array.isArray(user?.equippedNpcs) &&
    user.equippedNpcs.map(Number).includes(Number(npc.id));

  const embed = new EmbedBuilder()
    .setColor(npc.isSecret ? 0xff007f : 0x5865f2)
    .setTitle(`NPC #${npc.id} ${isEquipped ? '• [EQUIPPED]' : ''}`)
    .setDescription(formatNpcCardBody(npc, user?.upgrades || {}))
    .setFooter({
      text: `Owner: ${ownerUsername} • MPS: ${formatMoneySuffix(mps)}/s • Slots: ${(user?.equippedNpcs || []).length}/${user?.npcSlotsUnlocked || MAX_EQUIPPED_NPC_SLOTS_DEFAULT}`,
    });

  const imgUrl = getNpcImageUrl(npc);
  if (imgUrl) {
    embed.setThumbnail(imgUrl);
  }

  return embed;
}

/**
 * `.npc` — NPC Inventory ordered by rarity (highest rarity first)
 */
function buildNpcRarityInventoryView(user, username, page = 1) {
  const allNpcs = Array.isArray(user?.npcs) ? user.npcs : [];
  const equippedSet = new Set(
    Array.isArray(user?.equippedNpcs) ? user.equippedNpcs.map(Number) : []
  );

  const ordered = [...allNpcs].sort((a, b) => {
    const rDiff = getNpcRarityRank(b) - getNpcRarityRank(a);
    if (rDiff !== 0) return rDiff;
    const mpsDiff =
      computeNpcMps(b, user?.upgrades || {}) - computeNpcMps(a, user?.upgrades || {});
    if (mpsDiff !== 0) return mpsDiff;
    return Number(a.id) - Number(b.id);
  });

  const perPage = 8;
  const totalPages = Math.max(1, Math.ceil(ordered.length / perPage));
  const safePage = Math.max(1, Math.min(totalPages, page));
  const start = (safePage - 1) * perPage;
  const slice = ordered.slice(start, start + perPage);

  const totalMps = getUserTotalMps(user);
  const slotCap = Number(user?.npcSlotsUnlocked || MAX_EQUIPPED_NPC_SLOTS_DEFAULT);

  const lines =
    slice.length > 0
      ? slice.map((npc) => {
          const tierObj = getTierByQuery(npc.tierKey) || NPC_TIERS[0];
          const mps = computeNpcMps(npc, user?.upgrades || {});
          const eqTag = equippedSet.has(Number(npc.id)) ? '✅ ' : '';
          return `${eqTag}\`#${npc.id}\` ${formatNpcNameLine(npc)} • Tier **${tierObj.label}** • ${formatTraitShort(npc)} • 💰 **${formatMoneySuffix(mps)}/s**`;
        })
      : ['*Your NPC inventory is empty. Use `.spawnpc` to spawn NPCs!*'];

  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle(`📦 ${username}'s NPC INVENTORY (Ordered by Rarity)`)
    .setDescription(
      `**Total MPS:** 💰 **${formatMoneySuffix(totalMps)}/s** | **Equipped:** \`${equippedSet.size}/${slotCap}\` | **Total NPCs:** \`${allNpcs.length}\`\n\n` +
        lines.join('\n') +
        '\n\n' +
        '**Commands:** `.spawnpc` • `.vnpc` • `.enpc <id>` • `.npc info <id>`'
    )
    .setFooter({
      text: `Page ${safePage}/${totalPages} • Sorted: Highest Rarity First`,
    });

  const navRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('npc_inv_prev')
      .setLabel('Prev')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(safePage <= 1),
    new ButtonBuilder()
      .setCustomId('npc_inv_next')
      .setLabel('Next')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(safePage >= totalPages)
  );

  const components = [navRow];

  if (slice.length > 0) {
    const selectMenu = new StringSelectMenuBuilder()
      .setCustomId('npc_inv_select')
      .setPlaceholder('Select an NPC to view full card...')
      .addOptions(
        slice.map((n) => ({
          label: `#${n.id} ${n.name}`.slice(0, 100),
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

/**
 * `.vnpc` — View your NPCs
 */
function buildViewNpcListView(user, username, page = 1, secretOnly = false) {
  const allNpcs = Array.isArray(user?.npcs) ? user.npcs : [];
  const equippedSet = new Set(
    Array.isArray(user?.equippedNpcs) ? user.equippedNpcs.map(Number) : []
  );

  const filtered = secretOnly ? allNpcs.filter((n) => Boolean(n.isSecret)) : [...allNpcs];
  filtered.sort((a, b) => {
    const aEq = equippedSet.has(Number(a.id)) ? 1 : 0;
    const bEq = equippedSet.has(Number(b.id)) ? 1 : 0;
    if (bEq !== aEq) return bEq - aEq;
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
          const tierObj = getTierByQuery(npc.tierKey) || NPC_TIERS[0];
          const mps = computeNpcMps(npc, user?.upgrades || {});
          const eqTag = equippedSet.has(Number(npc.id)) ? '✅ ' : '';
          return `${eqTag}\`#${npc.id}\` ${formatNpcNameLine(npc)} • Tier **${tierObj.label}** • ${formatTraitShort(npc)} • 💰 **${formatMoneySuffix(mps)}/s**`;
        })
      : [
          secretOnly
            ? `*You don't own any ${SECRET_TAG_ICON} Secret NPCs (${SECRET_TAG_CHANCE_PCT}%) yet.*`
            : '*You have no NPCs yet. Use `.spawnpc` to spawn one!*',
        ];

  const embed = new EmbedBuilder()
    .setColor(secretOnly ? 0xff007f : 0x2ecc71)
    .setTitle(
      secretOnly
        ? `${SECRET_TAG_ICON} ${username}'s SECRET NPCs (${SECRET_TAG_CHANCE_PCT}%)`
        : `👥 ${username}'s NPCs`
    )
    .setDescription(
      `**Total MPS:** 💰 **${formatMoneySuffix(totalMps)}/s** | **Equipped:** \`${equippedSet.size}/${slotCap}\` | **Owned:** \`${allNpcs.length}\`\n\n` +
        lines.join('\n')
    )
    .setFooter({
      text: `Page ${safePage}/${totalPages} • Use .enpc <id> to equip • .npc for rarity order`,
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
      .setLabel(secretOnly ? 'Show All NPCs' : `Secret NPCs (${SECRET_TAG_CHANCE_PCT}%)`)
      .setEmoji('1581684723925655582')
      .setStyle(secretOnly ? ButtonStyle.Primary : ButtonStyle.Danger)
  );

  const components = [navRow];

  if (slice.length > 0) {
    const selectMenu = new StringSelectMenuBuilder()
      .setCustomId('vnpc_inspect_select')
      .setPlaceholder('Select an NPC to view full card...')
      .addOptions(
        slice.map((n) => ({
          label: `#${n.id} ${n.name}`.slice(0, 100),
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
    return message.reply(
      `⏳ Wait **${leftSec}s** before using \`.spawnpc\` again (3s cooldown).`
    );
  }
  spawnCooldowns.set(userId, now);

  const syncedUser = syncUserActivityAndMps(userId);
  const luckMult = getEffectiveLuckMultiplier(syncedUser);
  const perks = getEquippedSpawnPerks(syncedUser);

  const firstRolled = rollNpcSpawn({
    luckMultiplier: luckMult,
    forceAurora: perks.forceAurora,
    variantBonusPct: perks.variantBonusPct,
  });

  const spawnedResults = [];
  const firstCreated = addNpcToUser(userId, firstRolled, { autoEquip: true });
  if (firstCreated) spawnedResults.push(firstCreated);

  // Devoir Xigris: 5% chance to duplicate once (stored in inventory without auto-equipping)
  const didDuplicate =
    perks.duplicateChancePct > 0 && Math.random() * 100 < perks.duplicateChancePct;

  if (didDuplicate) {
    const duplicateCopy = {
      speciesId: firstRolled.speciesId,
      baseSpeciesId: firstRolled.baseSpeciesId,
      name: firstRolled.name,
      icon: firstRolled.icon,
      baseMps: firstRolled.baseMps,
      rarityOrder: firstRolled.rarityOrder,
      moneyBonusPct: firstRolled.moneyBonusPct,
      isSecret: firstRolled.isSecret,
      variantId: firstRolled.variantId,
      mutationIds: Array.isArray(firstRolled.mutationIds)
        ? [...firstRolled.mutationIds]
        : [],
      tierKey: firstRolled.tierKey,
      traitId: null,
      level: 1,
      abilityTitle: firstRolled.abilityTitle,
      abilityDescription: firstRolled.abilityDescription,
      perks: firstRolled.perks || {},
    };
    const dupCreated = addNpcToUser(userId, duplicateCopy, { autoEquip: false });
    if (dupCreated) spawnedResults.push(dupCreated);
  }

  if (spawnedResults.length === 0) {
    return message.reply('❌ Unable to spawn NPC right now. Please try again.');
  }

  const updatedUser = getUser(userId);
  const totalMpsText = formatMoneySuffix(getUserTotalMps(updatedUser));
  const cashText = formatMoneySuffix(updatedUser.cash);

  const embeds = spawnedResults.map((npc, idx) => {
    const headerNote =
      idx === 0 && didDuplicate
        ? `⚡ **Devoir Xigris Ability Triggered (${perks.duplicateChancePct}% chance)!** Created 1 duplicate copy in inventory.\n\n`
        : idx > 0
          ? '🪞 **Duplicate Copy (Stored in Inventory)**\n\n'
          : '';

    const emb = new EmbedBuilder()
      .setColor(npc.isSecret ? 0xff007f : 0xf1c40f)
      .setTitle(idx === 0 ? '✨ NPC SPAWNED!' : '✨ DUPLICATE NPC #2')
      .setDescription(`${headerNote}${formatNpcCardBody(npc, updatedUser.upgrades || {})}`)
      .setFooter({
        text: `ID: #${npc.id} • Total MPS: ${totalMpsText}/s • Cash: ${cashText}`,
      });

    const thumbUrl = getNpcImageUrl(npc);
    if (thumbUrl) {
      emb.setThumbnail(thumbUrl);
    }

    return emb;
  });

  return message.reply({ embeds });
}

async function handleViewNpcCommand(message) {
  const userId = String(message.author.id);
  let currentUser = syncUserActivityAndMps(userId);
  let page = 1;
  let secretOnly = false;

  let view = buildViewNpcListView(currentUser, message.author.username, page, secretOnly);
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

    view = buildViewNpcListView(currentUser, message.author.username, page, secretOnly);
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

async function handleRarityInventoryCommand(message) {
  const userId = String(message.author.id);
  let currentUser = syncUserActivityAndMps(userId);
  let page = 1;

  let view = buildNpcRarityInventoryView(currentUser, message.author.username, page);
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

    if (interaction.customId === 'npc_inv_prev' && page > 1) {
      page -= 1;
    } else if (interaction.customId === 'npc_inv_next' && page < view.totalPages) {
      page += 1;
    } else if (
      interaction.isStringSelectMenu() &&
      interaction.customId === 'npc_inv_select'
    ) {
      const selectedId = Number(interaction.values?.[0]);
      const found = (currentUser.npcs || []).find((n) => Number(n.id) === selectedId);
      if (!found) {
        return interaction.reply({ content: '❌ NPC not found.', ephemeral: true });
      }
      const cardEmbed = buildNpcCardEmbed(found, currentUser, message.author.username);
      const backRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('npc_inv_back')
          .setLabel('Back to Inventory')
          .setStyle(ButtonStyle.Secondary)
      );
      return interaction.update({
        embeds: [cardEmbed],
        components: [backRow],
      });
    }

    view = buildNpcRarityInventoryView(currentUser, message.author.username, page);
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
  description: 'Spawn NPCs, view NPCs, view rarity-ordered NPC inventory, and equip NPCs by ID',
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

    if (rawCmd === 'spawnpc') {
      return handleSpawnNpcCommand(message);
    }

    if (rawCmd === 'vnpc') {
      return handleViewNpcCommand(message);
    }

    const sub = String(args?.[0] || '').toLowerCase();

    if (rawCmd === 'enpc' || sub === 'equip') {
      const targetIdToken = rawCmd === 'enpc' ? args?.[0] : args?.[1];
      const npcId = Math.floor(Number(targetIdToken));
      if (!Number.isFinite(npcId) || npcId <= 0) {
        return message.reply('❌ Usage: `.enpc <npc-id>` (or `.npc equip <npc-id>`)');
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

      return message.reply(
        `✅ Equipped ${formatNpcNameLine(found)} (\`#${npcId}\`)! **Slots:** \`${updated.equippedNpcs.length}/${slotCap}\` • **Total MPS:** 💰 **${formatMoneySuffix(getUserTotalMps(updated))}/s**`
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

    return handleRarityInventoryCommand(message);
  },
};