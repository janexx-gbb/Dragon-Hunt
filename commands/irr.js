const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  EmbedBuilder,
} = require('discord.js');
const {
  updateUser,
  syncUserActivityAndMps,
  getEffectiveLuckMultiplier,
  getUserTotalMps,
} = require('../utils/database');
const {
  IRR_ROLL_COST,
  NPC_TIERS,
  getTierByQuery,
  computeNpcMps,
  formatNpcNameLine,
  getNpcImageUrl,
} = require('../data/npcs');
const { formatMoneySuffix } = require('../utils/moneyFormat');

function getTierRankIndex(tierKey) {
  const found = NPC_TIERS.find((t) => String(t.key) === String(tierKey));
  return found ? Number(found.rankIndex || 1) : 1;
}

function getEquippedOrFirstNpc(user) {
  const npcs = Array.isArray(user?.npcs) ? user.npcs : [];
  if (npcs.length === 0) return null;

  const equippedIds = Array.isArray(user?.equippedNpcs) ? user.equippedNpcs.map(Number) : [];
  for (const eqId of equippedIds) {
    const hit = npcs.find((n) => Number(n.id) === eqId);
    if (hit) return hit;
  }
  return npcs[0];
}

function getTierRerollLuckMult(user) {
  let mult = Math.max(1, Number(getEffectiveLuckMultiplier(user) || 1));
  const equippedIds = new Set(
    Array.isArray(user?.equippedNpcs) ? user.equippedNpcs.map(Number) : []
  );
  const npcs = Array.isArray(user?.npcs) ? user.npcs : [];

  for (const n of npcs) {
    if (!equippedIds.has(Number(n.id))) continue;
    const baseId = String(n.baseSpeciesId || n.speciesId || '').toLowerCase();
    const perks = n.perks && typeof n.perks === 'object' ? n.perks : {};
    if (baseId === 'kulto_sepibin' || Number(perks.tierRerollLuckMult || 0) > 0) {
      mult *= Math.max(1, Number(perks.tierRerollLuckMult || 10));
    }
  }
  return mult;
}

function rollSingleTier(user) {
  const luckMult = getTierRerollLuckMult(user);
  const pool = NPC_TIERS.map((t) => {
    const baseChance = Math.max(0.000001, Number(t.chancePct || 1));
    const rarityExp = baseChance <= 0.1 ? 0.5 : baseChance <= 5 ? 0.3 : 0.1;
    const weight = baseChance * Math.pow(luckMult, rarityExp);
    return { tier: t, weight };
  });

  const totalWeight = pool.reduce((sum, e) => sum + e.weight, 0);
  let r = Math.random() * totalWeight;
  for (const entry of pool) {
    r -= entry.weight;
    if (r <= 0) return entry.tier;
  }
  return NPC_TIERS[0];
}

function buildTierIndexEmbed() {
  const lines = NPC_TIERS.map((t) => {
    const tag = t.highTierConfirm ? ' ⚠️ *(2nd Confirm)*' : '';
    return `• **Tier ${t.label}** — \`${t.incomeMult}x\` Income | Chance: **${t.chancePct}%**${tag}`;
  });

  return new EmbedBuilder()
    .setColor(0xf1c40f)
    .setTitle('📊 TIER REROLL (.irr) — ODDS & MULTIPLIERS INDEX')
    .setDescription(
      `Cost per roll: 💰 **${formatMoneySuffix(IRR_ROLL_COST)}** (\`1No\`) • *Single Tier only (does not stack)*\n\n` +
        lines.join('\n')
    )
    .setFooter({ text: 'S Tier up to Σ Tier triggers a second confirmation before overriding.' });
}

function buildIrrStatusEmbed(user, npc, stopTierKey, autoActive, lastOutcomeText = '') {
  const currentTier = getTierByQuery(npc.tierKey) || NPC_TIERS[0];
  const mps = computeNpcMps(npc, user?.upgrades || {});
  const stopLabel = stopTierKey ? `Tier **${stopTierKey}** or higher` : '*None (Stop on any roll)*';

  const embed = new EmbedBuilder()
    .setColor(autoActive ? 0x2ecc71 : 0x5865f2)
    .setTitle(`🎲 TIER REROLL (.irr) — ${npc.name} (#${npc.id})`)
    .setDescription(
      `Name: ${formatNpcNameLine(npc)}\n` +
        `Current Tier: **${currentTier.label}** (\`${currentTier.incomeMult}x\` Income)\n` +
        `Mps: 💰 **${formatMoneySuffix(mps)}/s**\n` +
        `Roll Cost: 💰 **${formatMoneySuffix(IRR_ROLL_COST)}** (\`1No\`) • Your Cash: 💰 **${formatMoneySuffix(user?.cash || 0)}**\n` +
        `Target Stop Tier: ${stopLabel}\n` +
        `Auto Reroll: ${autoActive ? '🟢 **RUNNING**' : '⚪ **OFF**'}` +
        (lastOutcomeText ? `\n\n${lastOutcomeText}` : '')
    )
    .setFooter({
      text: `Total MPS: ${formatMoneySuffix(getUserTotalMps(user))}/s • Choose target stop tier or use buttons below`,
    });

  const imgUrl = getNpcImageUrl(npc);
  if (imgUrl) embed.setThumbnail(imgUrl);

  return embed;
}

function buildIrrComponents(stopTierKey, autoActive, pendingHighTier = null) {
  if (pendingHighTier) {
    return [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('irr_confirm_high')
          .setLabel(`Keep Tier ${pendingHighTier.label} (${pendingHighTier.incomeMult}x)`)
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId('irr_reject_high')
          .setLabel('Reroll Again')
          .setStyle(ButtonStyle.Danger)
      ),
    ];
  }

  const selectMenu = new StringSelectMenuBuilder()
    .setCustomId('irr_stop_tier_select')
    .setPlaceholder(
      stopTierKey ? `Stop Tier: ${stopTierKey} (Click to change)` : 'Select target Tier to stop rolling...'
    )
    .addOptions([
      {
        label: 'No Target Stop (Any Tier)',
        description: 'Stop after a single roll',
        value: '__NONE__',
      },
      ...NPC_TIERS.slice(0, 24).map((t) => ({
        label: `Stop at Tier ${t.label} (${t.incomeMult}x)`.slice(0, 100),
        description: `Odds: ${t.chancePct}%`.slice(0, 100),
        value: t.key,
      })),
    ]);

  const btnRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('irr_roll_once')
      .setLabel('Roll (1No)')
      .setEmoji('🎲')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('irr_toggle_auto')
      .setLabel(autoActive ? 'Stop Auto Reroll' : 'Auto Reroll')
      .setEmoji('🔁')
      .setStyle(autoActive ? ButtonStyle.Danger : ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId('irr_open_index')
      .setLabel('Tier Index')
      .setEmoji('📊')
      .setStyle(ButtonStyle.Secondary)
  );

  return [new ActionRowBuilder().addComponents(selectMenu), btnRow];
}

module.exports = {
  name: 'irr',
  aliases: ['tierroll', 'trtier'],
  description: 'Reroll NPC Tier for 1No with target stop selection, S-to-Σ confirmation, Auto Reroll, and Odds Index',
  async execute(message, args) {
    const userId = String(message.author.id);
    let user = syncUserActivityAndMps(userId);
    const initialNpc = getEquippedOrFirstNpc(user);

    if (!initialNpc) {
      return message.reply('❌ You do not own any NPC yet! Use `.spawnpc` first.');
    }

    const targetNpcId = Number(initialNpc.id);
    const argStop = args?.[0] ? getTierByQuery(args[0]) : null;
    let stopTierKey = argStop ? argStop.key : null;
    let autoActive = false;
    let pendingHighTier = null;
    let lastOutcomeText = '';

    const getCurrentNpc = (u) =>
      (Array.isArray(u?.npcs) ? u.npcs : []).find((n) => Number(n.id) === targetNpcId) ||
      initialNpc;

    const executeSingleIrrRoll = () => {
      user = syncUserActivityAndMps(userId);
      if (Number(user.cash || 0) < IRR_ROLL_COST) {
        autoActive = false;
        lastOutcomeText = `❌ Not enough Cash! Need 💰 **${formatMoneySuffix(IRR_ROLL_COST)}** (\`1No\`).`;
        return { ok: false, reachedTarget: false };
      }

      const rolledTier = rollSingleTier(user);

      if (rolledTier.highTierConfirm) {
        autoActive = false;
        pendingHighTier = rolledTier;
        user = updateUser(userId, (u) => {
          u.cash = Math.max(0, Number(u.cash || 0) - IRR_ROLL_COST);
          return u;
        });
        lastOutcomeText =
          `⚠️ **HIGH TIER ROLLED: Tier ${rolledTier.label}** (\`${rolledTier.incomeMult}x\` Income)!\n` +
          `Confirm whether you want to equip **Tier ${rolledTier.label}** or reroll again.`;
        return { ok: true, reachedTarget: true };
      }

      user = updateUser(userId, (u) => {
        u.cash = Math.max(0, Number(u.cash || 0) - IRR_ROLL_COST);
        const target = (u.npcs || []).find((n) => Number(n.id) === targetNpcId);
        if (target) {
          target.tierKey = rolledTier.key;
        }
        return u;
      });

      const currentNpcNow = getCurrentNpc(user);
      const newMps = computeNpcMps(currentNpcNow, user.upgrades || {});
      lastOutcomeText =
        `🎲 Rolled **Tier ${rolledTier.label}** (\`${rolledTier.incomeMult}x\` Income) • New MPS: 💰 **${formatMoneySuffix(newMps)}/s**`;

      if (stopTierKey) {
        const rolledRank = getTierRankIndex(rolledTier.key);
        const stopRank = getTierRankIndex(stopTierKey);
        if (rolledRank >= stopRank) {
          autoActive = false;
          lastOutcomeText += `\n🎯 **Target Tier ${stopTierKey} reached!**`;
          return { ok: true, reachedTarget: true };
        }
      }

      return { ok: true, reachedTarget: false };
    };

    const msg = await message.reply({
      embeds: [
        buildIrrStatusEmbed(
          user,
          getCurrentNpc(user),
          stopTierKey,
          autoActive,
          lastOutcomeText
        ),
      ],
      components: buildIrrComponents(stopTierKey, autoActive, pendingHighTier),
    });

    let autoTimer = null;
    const stopAutoLoop = () => {
      autoActive = false;
      if (autoTimer) {
        clearInterval(autoTimer);
        autoTimer = null;
      }
    };

    const collector = msg.createMessageComponentCollector({
      filter: (i) => i.user.id === userId,
      time: 120000,
    });

    collector.on('collect', async (interaction) => {
      const id = String(interaction.customId || '');

      if (interaction.isStringSelectMenu() && id === 'irr_stop_tier_select') {
        const picked = interaction.values?.[0];
        stopTierKey = picked === '__NONE__' ? null : picked;
        user = syncUserActivityAndMps(userId);
        return interaction.update({
          embeds: [
            buildIrrStatusEmbed(
              user,
              getCurrentNpc(user),
              stopTierKey,
              autoActive,
              lastOutcomeText
            ),
          ],
          components: buildIrrComponents(stopTierKey, autoActive, pendingHighTier),
        });
      }

      if (id === 'irr_confirm_high' && pendingHighTier) {
        const chosenTier = pendingHighTier;
        pendingHighTier = null;
        user = updateUser(userId, (u) => {
          const target = (u.npcs || []).find((n) => Number(n.id) === targetNpcId);
          if (target) target.tierKey = chosenTier.key;
          return u;
        });
        lastOutcomeText = `✅ Confirmed & applied **Tier ${chosenTier.label}** (\`${chosenTier.incomeMult}x\` Income)!`;
        return interaction.update({
          embeds: [
            buildIrrStatusEmbed(
              user,
              getCurrentNpc(user),
              stopTierKey,
              autoActive,
              lastOutcomeText
            ),
          ],
          components: buildIrrComponents(stopTierKey, autoActive, null),
        });
      }

      if (id === 'irr_reject_high' && pendingHighTier) {
        pendingHighTier = null;
        lastOutcomeText = `🔄 Skipped high tier confirmation. Ready for next roll.`;
        return interaction.update({
          embeds: [
            buildIrrStatusEmbed(
              user,
              getCurrentNpc(user),
              stopTierKey,
              autoActive,
              lastOutcomeText
            ),
          ],
          components: buildIrrComponents(stopTierKey, autoActive, null),
        });
      }

      if (id === 'irr_open_index') {
        const backRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId('irr_back_main')
            .setLabel('Back to Tier Reroll')
            .setStyle(ButtonStyle.Primary)
        );
        return interaction.update({
          embeds: [buildTierIndexEmbed()],
          components: [backRow],
        });
      }

      if (id === 'irr_back_main') {
        user = syncUserActivityAndMps(userId);
        return interaction.update({
          embeds: [
            buildIrrStatusEmbed(
              user,
              getCurrentNpc(user),
              stopTierKey,
              autoActive,
              lastOutcomeText
            ),
          ],
          components: buildIrrComponents(stopTierKey, autoActive, pendingHighTier),
        });
      }

      if (id === 'irr_roll_once') {
        stopAutoLoop();
        executeSingleIrrRoll();
        return interaction.update({
          embeds: [
            buildIrrStatusEmbed(
              user,
              getCurrentNpc(user),
              stopTierKey,
              autoActive,
              lastOutcomeText
            ),
          ],
          components: buildIrrComponents(stopTierKey, autoActive, pendingHighTier),
        });
      }

      if (id === 'irr_toggle_auto') {
        if (autoActive) {
          stopAutoLoop();
        } else {
          autoActive = true;
          const stepRes = executeSingleIrrRoll();
          if (stepRes.reachedTarget || !stepRes.ok) {
            stopAutoLoop();
          } else {
            autoTimer = setInterval(async () => {
              if (!autoActive) return;
              const r = executeSingleIrrRoll();
              if (r.reachedTarget || !r.ok) {
                stopAutoLoop();
              }
              await msg
                .edit({
                  embeds: [
                    buildIrrStatusEmbed(
                      user,
                      getCurrentNpc(user),
                      stopTierKey,
                      autoActive,
                      lastOutcomeText
                    ),
                  ],
                  components: buildIrrComponents(stopTierKey, autoActive, pendingHighTier),
                })
                .catch(() => {});
            }, 1800);
          }
        }

        return interaction.update({
          embeds: [
            buildIrrStatusEmbed(
              user,
              getCurrentNpc(user),
              stopTierKey,
              autoActive,
              lastOutcomeText
            ),
          ],
          components: buildIrrComponents(stopTierKey, autoActive, pendingHighTier),
        });
      }
    });

    collector.on('end', () => {
      stopAutoLoop();
      msg.edit({ components: [] }).catch(() => {});
    });
  },
};