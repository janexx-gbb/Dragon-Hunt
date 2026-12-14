const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} = require('discord.js');
const {
  updateUser,
  syncUserActivityAndMps,
  getEffectiveLuckMultiplier,
  getUserTotalMps,
} = require('../utils/database');
const {
  NPC_TRAITS,
  getTraitByQuery,
  computeNpcMps,
  formatNpcNameLine,
  getNpcImageUrl,
} = require('../data/npcs');
const { formatMoneySuffix } = require('../utils/moneyFormat');

const RARE_CONFIRM_TRAIT_IDS = new Set(['cursed', 'all_seeing_eye']);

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

function getTraitRerollLuckMult(user) {
  let mult = Math.max(1, Number(getEffectiveLuckMultiplier(user) || 1));
  if (Number(user?.activeBuffs?.traitLuckUntil || 0) > Date.now()) {
    mult *= 2;
  }

  const equippedIds = new Set(
    Array.isArray(user?.equippedNpcs) ? user.equippedNpcs.map(Number) : []
  );
  const npcs = Array.isArray(user?.npcs) ? user.npcs : [];

  for (const n of npcs) {
    if (!equippedIds.has(Number(n.id))) continue;
    const baseId = String(n.baseSpeciesId || n.speciesId || '').toLowerCase();
    const perks = n.perks && typeof n.perks === 'object' ? n.perks : {};
    if (baseId === 'kulto_sepibin' || Number(perks.rerollLuckMult || 0) > 0) {
      mult *= Math.max(1, Number(perks.rerollLuckMult || 5));
    }
  }
  return mult;
}

function rollSingleTrait(user) {
  const luckMult = getTraitRerollLuckMult(user);
  const pool = NPC_TRAITS.map((tr) => {
    const baseChance = Math.max(0.000001, Number(tr.chancePct || 1));
    const rarityExp = baseChance <= 0.1 ? 0.5 : baseChance <= 5 ? 0.3 : 0.12;
    const weight = baseChance * Math.pow(luckMult, rarityExp);
    return { trait: tr, weight };
  });

  const totalWeight = pool.reduce((sum, e) => sum + e.weight, 0);
  let r = Math.random() * totalWeight;
  for (const entry of pool) {
    r -= entry.weight;
    if (r <= 0) return entry.trait;
  }
  return NPC_TRAITS[0];
}

function buildTraitIndexEmbed() {
  const lines = NPC_TRAITS.map((tr) => {
    const tag = RARE_CONFIRM_TRAIT_IDS.has(tr.id) ? ' ⚠️ *(Confirm)*' : '';
    return `• **${tr.chancePct}%** = ${tr.icon} **${tr.name}** — \`${tr.incomeMult}x\` Income • ${tr.effectSummary}${tag}`;
  });

  return new EmbedBuilder()
    .setColor(0x9b59b6)
    .setTitle('🧬 TRAIT REROLL (.trr) — ODDS & EFFECTS INDEX')
    .setDescription(
      `*Single Trait only (does not stack)* • Confirmation appears for **☠️ Cursed** and **👁️ All Seing Eye**.\n\n` +
        lines.join('\n')
    )
    .setFooter({ text: 'Usage: .trr [quantity] • Auto Reroll & Index buttons available below' });
}

function buildTrrStatusEmbed(user, npc, autoActive, lastOutcomeText = '') {
  const currentTrait = getTraitByQuery(npc.traitId) || NPC_TRAITS[0];
  const mps = computeNpcMps(npc, user?.upgrades || {});

  const embed = new EmbedBuilder()
    .setColor(autoActive ? 0x2ecc71 : 0x9b59b6)
    .setTitle(`🧬 TRAIT REROLL (.trr) — ${npc.name} (#${npc.id})`)
    .setDescription(
      `Name: ${formatNpcNameLine(npc)}\n` +
        `Traits: ${currentTrait.icon} **${currentTrait.name}** (\`${currentTrait.incomeMult}x\` Income)\n` +
        `Effect: *${currentTrait.effectSummary}*\n` +
        `Mps: 💰 **${formatMoneySuffix(mps)}/s**\n` +
        `Auto Reroll: ${autoActive ? '🟢 **RUNNING**' : '⚪ **OFF**'}` +
        (lastOutcomeText ? `\n\n${lastOutcomeText}` : '')
    )
    .setFooter({
      text: `Total MPS: ${formatMoneySuffix(getUserTotalMps(user))}/s • Use .trr <quantity> or buttons below`,
    });

  const imgUrl = getNpcImageUrl(npc);
  if (imgUrl) embed.setThumbnail(imgUrl);

  return embed;
}

function buildTrrComponents(autoActive, pendingRareTrait = null) {
  if (pendingRareTrait) {
    return [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('trr_confirm_rare')
          .setLabel(`Keep ${pendingRareTrait.name} (${pendingRareTrait.incomeMult}x)`)
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId('trr_reject_rare')
          .setLabel('Reroll Again')
          .setStyle(ButtonStyle.Danger)
      ),
    ];
  }

  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('trr_roll_1')
        .setLabel('Roll Trait')
        .setEmoji('🧬')
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId('trr_toggle_auto')
        .setLabel(autoActive ? 'Stop Auto Reroll' : 'Auto Reroll')
        .setEmoji('🔁')
        .setStyle(autoActive ? ButtonStyle.Danger : ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId('trr_open_index')
        .setLabel('Trait Index')
        .setEmoji('📊')
        .setStyle(ButtonStyle.Secondary)
    ),
  ];
}

module.exports = {
  name: 'trr',
  aliases: ['traitroll', 'trtrait'],
  description: 'Reroll NPC Trait with quantity support, Auto Reroll UI, Cursed / All Seing Eye confirmation, and Odds Index',
  async execute(message, args) {
    const userId = String(message.author.id);
    let user = syncUserActivityAndMps(userId);
    const initialNpc = getEquippedOrFirstNpc(user);

    if (!initialNpc) {
      return message.reply('❌ You do not own any NPC yet! Use `.spawnpc` first.');
    }

    const targetNpcId = Number(initialNpc.id);
    let autoActive = false;
    let pendingRareTrait = null;
    let lastOutcomeText = '';

    const getCurrentNpc = (u) =>
      (Array.isArray(u?.npcs) ? u.npcs : []).find((n) => Number(n.id) === targetNpcId) ||
      initialNpc;

    const runSingleTraitRoll = () => {
      user = syncUserActivityAndMps(userId);
      const rolled = rollSingleTrait(user);

      if (RARE_CONFIRM_TRAIT_IDS.has(rolled.id)) {
        autoActive = false;
        pendingRareTrait = rolled;
        lastOutcomeText =
          `⚠️ **RARE TRAIT ROLLED: ${rolled.icon} ${rolled.name}** (\`${rolled.incomeMult}x\` Income)!\n` +
          `Confirm whether you want to equip ${rolled.icon} **${rolled.name}** or reroll again.`;
        return { stop: true };
      }

      user = updateUser(userId, (u) => {
        const target = (u.npcs || []).find((n) => Number(n.id) === targetNpcId);
        if (target) {
          target.traitId = rolled.id;
        }
        return u;
      });

      const newMps = computeNpcMps(getCurrentNpc(user), user.upgrades || {});
      lastOutcomeText =
        `🧬 Rolled ${rolled.icon} **${rolled.name}** (\`${rolled.incomeMult}x\` Income) • New MPS: 💰 **${formatMoneySuffix(newMps)}/s**`;
      return { stop: false };
    };

    // Support `.trr <quantity>` (infinite/large quantity supported in bounded safe steps per command)
    const rawQty = args?.[0];
    if (rawQty && Number(rawQty) > 0) {
      const requested = Number(rawQty);
      const batchCount = Number.isFinite(requested)
        ? Math.max(1, Math.min(250, Math.floor(requested)))
        : 250;

      for (let i = 0; i < batchCount; i += 1) {
        const res = runSingleTraitRoll();
        if (res.stop) break;
      }
    }

    const msg = await message.reply({
      embeds: [buildTrrStatusEmbed(user, getCurrentNpc(user), autoActive, lastOutcomeText)],
      components: buildTrrComponents(autoActive, pendingRareTrait),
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

      if (id === 'trr_confirm_rare' && pendingRareTrait) {
        const chosen = pendingRareTrait;
        pendingRareTrait = null;
        user = updateUser(userId, (u) => {
          const target = (u.npcs || []).find((n) => Number(n.id) === targetNpcId);
          if (target) target.traitId = chosen.id;
          return u;
        });
        lastOutcomeText = `✅ Confirmed & applied ${chosen.icon} **${chosen.name}** (\`${chosen.incomeMult}x\` Income)!`;
        return interaction.update({
          embeds: [buildTrrStatusEmbed(user, getCurrentNpc(user), autoActive, lastOutcomeText)],
          components: buildTrrComponents(autoActive, null),
        });
      }

      if (id === 'trr_reject_rare' && pendingRareTrait) {
        pendingRareTrait = null;
        lastOutcomeText = `🔄 Skipped rare trait confirmation. Ready for next roll.`;
        return interaction.update({
          embeds: [buildTrrStatusEmbed(user, getCurrentNpc(user), autoActive, lastOutcomeText)],
          components: buildTrrComponents(autoActive, null),
        });
      }

      if (id === 'trr_open_index') {
        const backRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId('trr_back_main')
            .setLabel('Back to Trait Reroll')
            .setStyle(ButtonStyle.Primary)
        );
        return interaction.update({
          embeds: [buildTraitIndexEmbed()],
          components: [backRow],
        });
      }

      if (id === 'trr_back_main') {
        user = syncUserActivityAndMps(userId);
        return interaction.update({
          embeds: [buildTrrStatusEmbed(user, getCurrentNpc(user), autoActive, lastOutcomeText)],
          components: buildTrrComponents(autoActive, pendingRareTrait),
        });
      }

      if (id === 'trr_roll_1') {
        stopAutoLoop();
        runSingleTraitRoll();
        return interaction.update({
          embeds: [buildTrrStatusEmbed(user, getCurrentNpc(user), autoActive, lastOutcomeText)],
          components: buildTrrComponents(autoActive, pendingRareTrait),
        });
      }

      if (id === 'trr_toggle_auto') {
        if (autoActive) {
          stopAutoLoop();
        } else {
          autoActive = true;
          const step = runSingleTraitRoll();
          if (step.stop) {
            stopAutoLoop();
          } else {
            autoTimer = setInterval(async () => {
              if (!autoActive) return;
              const r = runSingleTraitRoll();
              if (r.stop) {
                stopAutoLoop();
              }
              await msg
                .edit({
                  embeds: [
                    buildTrrStatusEmbed(
                      user,
                      getCurrentNpc(user),
                      autoActive,
                      lastOutcomeText
                    ),
                  ],
                  components: buildTrrComponents(autoActive, pendingRareTrait),
                })
                .catch(() => {});
            }, 1800);
          }
        }

        return interaction.update({
          embeds: [buildTrrStatusEmbed(user, getCurrentNpc(user), autoActive, lastOutcomeText)],
          components: buildTrrComponents(autoActive, pendingRareTrait),
        });
      }
    });

    collector.on('end', () => {
      stopAutoLoop();
      msg.edit({ components: [] }).catch(() => {});
    });
  },
};