const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
} = require('discord.js');
const {
  getUser,
  updateUser,
  findUserByUserCode,
  getBanStatus,
  formatDragonPower,
  computeDragonPowerValue,
  REBIRTH_ICON,
} = require('../utils/database');
const { RARITIES, getDragonTpsPercentage } = require('../data/dragons');

const STRICT_INTERACTION_MSG = 'You are not interacting this command';

// Palitan ang mga values sa ibaba ng iyong Discord Custom Emojis (<:name:id> o <a:name:id>)
const CUSTOM_EMOJIS = {
  trade: '🤝',      // hal. '<:trade_icon:123456789012345678>'
  confirmed: '✅',  // hal. '<:confirmed_icon:123456789012345678>'
  waiting: '⏳',    // hal. '<:waiting_icon:123456789012345678>'
  coins: '🪙',      // hal. '<:coin_icon:123456789012345678>'
  talisman: '🧿',   // hal. '<:talisman_icon:123456789012345678>'
  dragon: '🐉',     // hal. '<:dragon_icon:123456789012345678>'
};

const activeTrades = new Set();

const VALID_TALISMANS = ['common', 'rare', 'epic', 'master', 'exotic'];

async function resolveTradePartner(message, rawToken) {
  const mentioned = message.mentions.users.first();
  if (mentioned) {
    return {
      discordId: String(mentioned.id),
      username: mentioned.username,
      user: getUser(mentioned.id),
    };
  }

  if (!rawToken) return null;
  const cleaned = String(rawToken).replace(/[<@!>]/g, '').trim();
  const lowerQuery = cleaned.toLowerCase();

  // 1. 7-digit User ID (userCode)
  if (/^\d{7}$/.test(cleaned)) {
    const found = findUserByUserCode(cleaned);
    if (found) {
      const cached =
        message.client.users.cache.get(String(found.discordId)) ||
        (await message.client.users.fetch(String(found.discordId)).catch(() => null));
      return {
        discordId: String(found.discordId),
        username: cached ? cached.username : `Player (${found.userCode})`,
        user: found.user,
      };
    }
  }

  // 2. Discord Snowflake ID (17-20 digits)
  if (/^\d{17,20}$/.test(cleaned)) {
    const fetched =
      message.client.users.cache.get(cleaned) ||
      (await message.client.users.fetch(cleaned).catch(() => null));
    return {
      discordId: cleaned,
      username: fetched ? fetched.username : `Player (${cleaned})`,
      user: getUser(cleaned),
    };
  }

  // 3. Server Member Username or Display Name (exact or partial match)
  if (message.guild) {
    const members = await message.guild.members
      .fetch({ query: cleaned, limit: 10 })
      .catch(() => message.guild.members.cache);

    const matchedMember =
      members.find(
        (m) =>
          m.user.username.toLowerCase() === lowerQuery ||
          m.displayName.toLowerCase() === lowerQuery
      ) ||
      members.find(
        (m) =>
          m.user.username.toLowerCase().includes(lowerQuery) ||
          m.displayName.toLowerCase().includes(lowerQuery)
      );

    if (matchedMember && !matchedMember.user.bot) {
      return {
        discordId: String(matchedMember.user.id),
        username: matchedMember.user.username,
        user: getUser(matchedMember.user.id),
      };
    }
  }

  // 4. Global client user cache fallback
  const cachedUser =
    message.client.users.cache.find((u) => !u.bot && u.username.toLowerCase() === lowerQuery) ||
    message.client.users.cache.find((u) => !u.bot && u.username.toLowerCase().includes(lowerQuery));

  if (cachedUser) {
    return {
      discordId: String(cachedUser.id),
      username: cachedUser.username,
      user: getUser(cachedUser.id),
    };
  }

  return null;
}

function formatOfferSummary(offer, userRecord) {
  const lines = [];

  if (offer.coins > 0) {
    lines.push(`${CUSTOM_EMOJIS.coins} **Coins:** ${offer.coins.toLocaleString()}`);
  }

  for (const key of VALID_TALISMANS) {
    const qty = Number(offer.talismans[key] || 0);
    if (qty > 0) {
      const label = key.charAt(0).toUpperCase() + key.slice(1);
      lines.push(`${CUSTOM_EMOJIS.talisman} **${label} Talisman:** x${qty}`);
    }
  }

  for (const dragonId of offer.dragonIds) {
    const d = (userRecord.dragons || []).find((item) => Number(item.id) === Number(dragonId));
    if (d) {
      const rIcon = RARITIES[d.rarity]?.icon || '';
      const tps = getDragonTpsPercentage(d);
      const dp = formatDragonPower(computeDragonPowerValue(d));
      const stars = Number(d.rebirths || 0) > 0 ? ` ${REBIRTH_ICON.repeat(d.rebirths)}` : '';
      lines.push(
        `${CUSTOM_EMOJIS.dragon} \`#${d.id}\` ${d.icon} **${d.name}** ${rIcon} • Lvl.${d.level || 1}${stars} *(TPS: ${tps}% | DP: ${dp})*`
      );
    }
  }

  return lines.length > 0 ? lines.join('\n') : '*No items offered yet*';
}

function buildTradeEmbed(p1, p2, state) {
  const u1 = getUser(p1.discordId);
  const u2 = getUser(p2.discordId);

  const p1Status = state.confirmed[p1.discordId]
    ? `${CUSTOM_EMOJIS.confirmed} Confirmed`
    : `${CUSTOM_EMOJIS.waiting} Waiting`;
  const p2Status = state.confirmed[p2.discordId]
    ? `${CUSTOM_EMOJIS.confirmed} Confirmed`
    : `${CUSTOM_EMOJIS.waiting} Waiting`;

  return new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle(`${CUSTOM_EMOJIS.trade} DRAGON HUNT — PLAYER TRADE`)
    .setDescription(
      'Type in chat while the trade is open to modify your offer:\n' +
        '• `add dragon <id>` (e.g., `add dragon 4`)\n' +
        '• `add coins <amount>` (e.g., `add coins 2500`)\n' +
        '• `add talisman <type> <qty>` (e.g., `add talisman rare 2`)\n' +
        '• `clear` — Reset your current offer\n\n' +
        '**Note:** Both players must click **Confirm Trade** to complete the swap. Any offer change resets confirmations.'
    )
    .addFields(
      {
        name: `${p1.username} (\`${u1.userCode}\`) — ${p1Status}`,
        value: formatOfferSummary(state.offers[p1.discordId], u1),
        inline: false,
      },
      {
        name: `${p2.username} (\`${u2.userCode}\`) — ${p2Status}`,
        value: formatOfferSummary(state.offers[p2.discordId], u2),
        inline: false,
      }
    )
    .setFooter({ text: 'This trade session will expire in 2 minutes if not completed.' });
}

function buildTradeButtons(disabled = false) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('trade_confirm')
      .setLabel('Confirm Trade')
      .setStyle(ButtonStyle.Success)
      .setDisabled(disabled),
    new ButtonBuilder()
      .setCustomId('trade_cancel')
      .setLabel('Cancel')
      .setStyle(ButtonStyle.Danger)
      .setDisabled(disabled)
  );
}

function executeAtomicSwap(p1Id, p2Id, offers) {
  const u1 = getUser(p1Id);
  const u2 = getUser(p2Id);
  const o1 = offers[p1Id];
  const o2 = offers[p2Id];

  if (o1.coins > u1.coins || o2.coins > u2.coins) {
    return { ok: false, error: 'One of the players no longer has enough Dragon Coins.' };
  }

  for (const key of VALID_TALISMANS) {
    if ((o1.talismans[key] || 0) > (u1.talismans[key] || 0)) {
      return { ok: false, error: `Player 1 does not have enough ${key} talismans.` };
    }
    if ((o2.talismans[key] || 0) > (u2.talismans[key] || 0)) {
      return { ok: false, error: `Player 2 does not have enough ${key} talismans.` };
    }
  }

  const d1List = o1.dragonIds.map((id) =>
    (u1.dragons || []).find((d) => Number(d.id) === Number(id))
  );
  const d2List = o2.dragonIds.map((id) =>
    (u2.dragons || []).find((d) => Number(d.id) === Number(id))
  );

  if (d1List.some((d) => !d) || d2List.some((d) => !d)) {
    return { ok: false, error: 'One of the offered dragons is no longer in the inventory.' };
  }

  if (u1.dragons.length - d1List.length + d2List.length < 1 && u1.dragons.length > 0) {
    return { ok: false, error: 'A player cannot be left with zero dragons.' };
  }
  if (u2.dragons.length - d2List.length + d1List.length < 1 && u2.dragons.length > 0) {
    return { ok: false, error: 'A player cannot be left with zero dragons.' };
  }

  // Update Player 1
  updateUser(p1Id, (rec) => {
    rec.coins = Number(rec.coins || 0) - o1.coins + o2.coins;
    for (const key of VALID_TALISMANS) {
      rec.talismans[key] =
        Number(rec.talismans[key] || 0) - (o1.talismans[key] || 0) + (o2.talismans[key] || 0);
    }

    const offeredSet = new Set(o1.dragonIds.map(Number));
    rec.dragons = rec.dragons.filter((d) => !offeredSet.has(Number(d.id)));
    rec.team = (rec.team || []).filter((id) => !offeredSet.has(Number(id)));

    let nextId = Number(rec.nextDragonId || 1);
    for (const incoming of d2List) {
      rec.dragons.push({
        ...incoming,
        id: nextId,
      });
      nextId += 1;
    }
    rec.nextDragonId = nextId;
    return rec;
  });

  // Update Player 2
  updateUser(p2Id, (rec) => {
    rec.coins = Number(rec.coins || 0) - o2.coins + o1.coins;
    for (const key of VALID_TALISMANS) {
      rec.talismans[key] =
        Number(rec.talismans[key] || 0) - (o2.talismans[key] || 0) + (o1.talismans[key] || 0);
    }

    const offeredSet = new Set(o2.dragonIds.map(Number));
    rec.dragons = rec.dragons.filter((d) => !offeredSet.has(Number(d.id)));
    rec.team = (rec.team || []).filter((id) => !offeredSet.has(Number(id)));

    let nextId = Number(rec.nextDragonId || 1);
    for (const incoming of d1List) {
      rec.dragons.push({
        ...incoming,
        id: nextId,
      });
      nextId += 1;
    }
    rec.nextDragonId = nextId;
    return rec;
  });

  return { ok: true };
}

module.exports = {
  name: 'trade',
  aliases: ['tr'],
  description: 'Trade dragons, coins, and talismans with another player',
  async execute(message, args) {
    const senderBan = getBanStatus(message.author.id);
    if (senderBan.banned) {
      return message.reply('⛔ You are banned from using the bot and cannot trade.');
    }

    const partner = await resolveTradePartner(message, args.join(' ').trim());
    if (!partner) {
      return message.reply(
        '❌ Player not found. Usage: `.trade @user`, `.trade <username>`, or `.trade <7-digit-id>`'
      );
    }

    const p1 = {
      discordId: String(message.author.id),
      username: message.author.username,
      user: getUser(message.author.id),
    };
    const p2 = partner;

    if (p1.discordId === p2.discordId) {
      return message.reply('❌ You cannot trade with yourself.');
    }

    const partnerBan = getBanStatus(p2.discordId);
    if (partnerBan.banned) {
      return message.reply('⛔ The target player is currently banned from using the bot.');
    }

    if (activeTrades.has(p1.discordId) || activeTrades.has(p2.discordId)) {
      return message.reply('⚠️ One of you is already in an active trade session. Please finish or cancel it first.');
    }

    activeTrades.add(p1.discordId);
    activeTrades.add(p2.discordId);

    const state = {
      offers: {
        [p1.discordId]: { coins: 0, talismans: {}, dragonIds: [] },
        [p2.discordId]: { coins: 0, talismans: {}, dragonIds: [] },
      },
      confirmed: {
        [p1.discordId]: false,
        [p2.discordId]: false,
      },
    };

    const tradeMsg = await message.channel.send({
      content: `<@${p2.discordId}>, **${p1.username}** has initiated a trade with you!`,
      embeds: [buildTradeEmbed(p1, p2, state)],
      components: [buildTradeButtons(false)],
    });

    const cleanup = () => {
      activeTrades.delete(p1.discordId);
      activeTrades.delete(p2.discordId);
    };

    const msgCollector = message.channel.createMessageCollector({
      filter: (m) => !m.author.bot,
      time: 120_000,
    });

    const btnCollector = tradeMsg.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: 120_000,
    });

    msgCollector.on('collect', async (m) => {
      const uid = String(m.author.id);
      const parts = m.content.trim().split(/\s+/);
      const action = String(parts[0] || '').toLowerCase();

      const isTradeOfferCmd =
        action === 'clear' ||
        (action === 'add' &&
          ['coins', 'c', 'dragon', 'd', 'talisman', 't'].includes(String(parts[1] || '').toLowerCase()));

      if (!isTradeOfferCmd) return;

      // Strict guard: tanging ang dalawang traders lang ang pwedeng mag-modify ng trade offer
      if (uid !== p1.discordId && uid !== p2.discordId) {
        return m.reply(STRICT_INTERACTION_MSG).catch(() => {});
      }

      if (action === 'clear') {
        state.offers[uid] = { coins: 0, talismans: {}, dragonIds: [] };
        state.confirmed[p1.discordId] = false;
        state.confirmed[p2.discordId] = false;
        await tradeMsg.edit({
          embeds: [buildTradeEmbed(p1, p2, state)],
          components: [buildTradeButtons(false)],
        });
        return;
      }

      const itemType = String(parts[1] || '').toLowerCase();
      const userData = getUser(uid);
      const offer = state.offers[uid];

      if (itemType === 'coins' || itemType === 'c') {
        const amt = Math.floor(Number(parts[2]));
        if (!Number.isFinite(amt) || amt <= 0) {
          return m.reply('❌ Please enter a valid coin amount (e.g., `add coins 1000`).');
        }
        if (offer.coins + amt > userData.coins) {
          return m.reply(`❌ Insufficient coins (Balance: **${userData.coins.toLocaleString()}**).`);
        }
        offer.coins += amt;
      } else if (itemType === 'dragon' || itemType === 'd') {
        const dId = Number(parts[2]);
        if (!Number.isFinite(dId) || dId <= 0) {
          return m.reply('❌ Please enter a valid Dragon `#ID` (e.g., `add dragon 3`).');
        }
        const foundDragon = (userData.dragons || []).find((d) => Number(d.id) === dId);
        if (!foundDragon) {
          return m.reply(`❌ You do not own a dragon with ID \`#${dId}\`.`);
        }
        if (offer.dragonIds.includes(dId)) {
          return m.reply(`⚠️ Dragon \`#${dId}\` is already in your offer.`);
        }
        if (userData.dragons.length - (offer.dragonIds.length + 1) < 1) {
          return m.reply('❌ You must keep at least 1 dragon in your inventory.');
        }
        offer.dragonIds.push(dId);
      } else if (itemType === 'talisman' || itemType === 't') {
        const tType = String(parts[2] || '').toLowerCase();
        const qty = Math.floor(Number(parts[3] || 1));
        if (!VALID_TALISMANS.includes(tType)) {
          return m.reply(`❌ Valid talisman types: \`${VALID_TALISMANS.join(', ')}\``);
        }
        if (!Number.isFinite(qty) || qty <= 0) {
          return m.reply('❌ Please enter a valid quantity (e.g., `add talisman rare 2`).');
        }
        const owned = Number(userData.talismans?.[tType] || 0);
        const currentOffered = Number(offer.talismans[tType] || 0);
        if (currentOffered + qty > owned) {
          return m.reply(`❌ Insufficient ${tType} talismans (Owned: **${owned}**).`);
        }
        offer.talismans[tType] = currentOffered + qty;
      } else {
        return;
      }

      // I-reset ang confirmation ng pareho kapag may binagong offer
      state.confirmed[p1.discordId] = false;
      state.confirmed[p2.discordId] = false;

      await tradeMsg.edit({
        embeds: [buildTradeEmbed(p1, p2, state)],
        components: [buildTradeButtons(false)],
      });
    });

    btnCollector.on('collect', async (interaction) => {
      const clickerId = String(interaction.user.id);
      if (clickerId !== p1.discordId && clickerId !== p2.discordId) {
        return interaction.reply({
          content: STRICT_INTERACTION_MSG,
          ephemeral: true,
        });
      }

      if (interaction.customId === 'trade_cancel') {
        msgCollector.stop('cancelled');
        btnCollector.stop('cancelled');
        cleanup();

        const cancelEmbed = EmbedBuilder.from(tradeMsg.embeds[0])
          .setColor(0xed4245)
          .setFooter({ text: `Trade cancelled by ${interaction.user.username}.` });

        return interaction.update({
          content: '❌ **Trade Cancelled.**',
          embeds: [cancelEmbed],
          components: [buildTradeButtons(true)],
        });
      }

      if (interaction.customId === 'trade_confirm') {
        const o1 = state.offers[p1.discordId];
        const o2 = state.offers[p2.discordId];
        const hasAnyOffer =
          o1.coins > 0 ||
          o2.coins > 0 ||
          o1.dragonIds.length > 0 ||
          o2.dragonIds.length > 0 ||
          Object.values(o1.talismans).some((v) => v > 0) ||
          Object.values(o2.talismans).some((v) => v > 0);

        if (!hasAnyOffer) {
          return interaction.reply({
            content: '⚠️ Please add at least one item, dragon, or coin amount before confirming.',
            ephemeral: true,
          });
        }

        state.confirmed[clickerId] = true;

        // Parehong kailangang naka-confirm bago i-execute ang trade
        if (state.confirmed[p1.discordId] && state.confirmed[p2.discordId]) {
          const swapResult = executeAtomicSwap(p1.discordId, p2.discordId, state.offers);
          msgCollector.stop('completed');
          btnCollector.stop('completed');
          cleanup();

          if (!swapResult.ok) {
            const failEmbed = EmbedBuilder.from(tradeMsg.embeds[0])
              .setColor(0xed4245)
              .setFooter({ text: `Trade failed: ${swapResult.error}` });

            return interaction.update({
              content: `❌ **Trade Failed:** ${swapResult.error}`,
              embeds: [failEmbed],
              components: [buildTradeButtons(true)],
            });
          }

          const doneEmbed = buildTradeEmbed(p1, p2, state)
            .setColor(0x57f287)
            .setTitle(`${CUSTOM_EMOJIS.confirmed} TRADE COMPLETED!`)
            .setFooter({ text: 'All items and dragons have been successfully exchanged.' });

          return interaction.update({
            content: `🎉 **Trade Completed** between **${p1.username}** and **${p2.username}**!`,
            embeds: [doneEmbed],
            components: [buildTradeButtons(true)],
          });
        }

        // Isa pa lang ang nag-confirm: i-update ang embed at hintayin ang kabila
        return interaction.update({
          embeds: [buildTradeEmbed(p1, p2, state)],
          components: [buildTradeButtons(false)],
        });
      }
    });

    btnCollector.on('end', async (_, reason) => {
      cleanup();
      msgCollector.stop(reason);
      if (reason === 'time') {
        try {
          const expiredEmbed = EmbedBuilder.from(tradeMsg.embeds[0])
            .setColor(0x95a5a6)
            .setFooter({ text: 'Trade expired due to inactivity.' });
          await tradeMsg.edit({
            content: '⌛ **Trade Expired.**',
            embeds: [expiredEmbed],
            components: [buildTradeButtons(true)],
          });
        } catch {}
      }
    });
  },
};
