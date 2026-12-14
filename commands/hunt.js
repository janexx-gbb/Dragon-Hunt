const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require('discord.js');
const { getUser, updateUser, addDragonToUser } = require('../utils/database');
const {
  RARITIES,
  rollDragonEncounter,
  rollShinyChance,
  rollLunarMutation,
  rollDragonStats,
  getScaledStats,
  getDragonTpsPercentage,
  formatDragonDisplayName,
} = require('../data/dragons');
const { TALISMANS, TALISMAN_ORDER } = require('../data/talismans');
const { CURRENCY_ICONS, rollTreasureDrop } = require('../data/item');
const { recordQuestAction, EVENT_COIN_ICON, isEventRunning } = require('../utils/klauss_event');
const { getDragonNpcModifiers } = require('../utils/npcDragonPerks');

const activeHunts = new Set();
const channelTreasures = new Map(); // channelId -> { treasure, expiresAt }

const TESTER_HUNT_SECONDS = 2;
const NORMAL_HUNT_SECONDS = 6;

const RARE_OR_HIGHER = new Set(['RARE', 'EPIC', 'LEGENDARY', 'MYTHIC', 'GOD', 'EVENT']);
const EPIC_OR_HIGHER = new Set(['EPIC', 'LEGENDARY', 'MYTHIC', 'GOD', 'EVENT']);

function grantQuestRewards(userId, newlyCompleted = []) {
  if (!Array.isArray(newlyCompleted) || newlyCompleted.length === 0) return 0;
  const totalEventCoins = newlyCompleted.reduce((sum, q) => sum + Number(q.reward || 0), 0);
  if (totalEventCoins > 0) {
    updateUser(userId, (u) => {
      u.eventCoins = Number(u.eventCoins || 0) + totalEventCoins;
      return u;
    });
  }
  return totalEventCoins;
}

function resolveHuntSearchSeconds(message, userId) {
  if (typeof message?.client?.getHuntSearchSeconds === 'function') {
    return Number(message.client.getHuntSearchSeconds(userId)) || NORMAL_HUNT_SECONDS;
  }
  try {
    const u = getUser(userId);
    return u?.testerMode ? TESTER_HUNT_SECONDS : NORMAL_HUNT_SECONDS;
  } catch {
    return NORMAL_HUNT_SECONDS;
  }
}

function getEntityEmojiUrl(entity) {
  if (!entity || typeof entity !== 'object') return null;
  if (typeof entity.imageUrl === 'string' && entity.imageUrl.trim()) return entity.imageUrl.trim();
  if (typeof entity.image === 'string' && entity.image.trim()) return entity.image.trim();
  const match = String(entity.icon || '').match(/^<(a)?:\w+:(\d+)>$/);
  return match
    ? `https://cdn.discordapp.com/emojis/${match[2]}.${match[1] ? 'gif' : 'png'}?size=512`
    : null;
}

function buildTalismanButtons(userTalismans) {
  const row1 = new ActionRowBuilder();
  const row2 = new ActionRowBuilder();

  TALISMAN_ORDER.forEach((key, index) => {
    const talisman = TALISMANS[key];
    const qty = (userTalismans && userTalismans[key]) || 0;

    const btn = new ButtonBuilder()
      .setCustomId(`seal_${key}`)
      .setEmoji(talisman.icon)
      .setLabel(`x${qty}`)
      .setStyle(qty > 0 ? ButtonStyle.Secondary : ButtonStyle.Danger)
      .setDisabled(qty <= 0);

    if (index < 3) {
      row1.addComponents(btn);
    } else {
      row2.addComponents(btn);
    }
  });

  return [row1, row2];
}

module.exports = {
  name: 'dragonhunt',
  aliases: ['dh', 'hunt'],
  description: 'Search for wild dragons or lost treasures (2s for testers, 6s for normal users)',
  channelTreasures,
  async execute(message) {
    const userId = message.author.id;
    const channelId = message.channel.id;

    if (activeHunts.has(userId)) {
      return message.reply('You already have a hunt in progress! Wait for it to finish.');
    }

    activeHunts.add(userId);
    const huntQuestRes = recordQuestAction(userId, 'hunt', 1);
    const huntQuestCoins = grantQuestRewards(userId, huntQuestRes.newlyCompleted);

    const searchSeconds = resolveHuntSearchSeconds(message, userId);

    const searchingMsg = await message.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0x2b2d31)
          .setDescription(`🔎 Searching the wilds for **${searchSeconds} seconds**...`),
      ],
    });

    setTimeout(async () => {
      try {
        const encounterRoll = Math.random();

        // 1. NO DRAGON OR TREASURE APPEARS
        if (encounterRoll >= 0.80) {
          activeHunts.delete(userId);
          const questNote =
            huntQuestCoins > 0
              ? `\n\n${EVENT_COIN_ICON} Quest completed! **+${huntQuestCoins} Event Coins**`
              : '';
          await searchingMsg
            .edit({
              embeds: [
                new EmbedBuilder()
                  .setColor(0x7f8c8d)
                  .setDescription(`There is no dragon wandering around.${questNote}`),
              ],
            })
            .catch(() => {});
          return;
        }

        // 2. LOST TREASURE APPEARS
        if (encounterRoll >= 0.55) {
          activeHunts.delete(userId);
          const treasure = rollTreasureDrop();
          const expiresAt = Date.now() + 30000;

          channelTreasures.set(channelId, {
            treasure,
            expiresAt,
          });

          const treasureEmbed = new EmbedBuilder()
            .setColor(0xf1c40f)
            .setTitle('A Lost Treasure Appeared')
            .setDescription(`You Found **${treasure.name}** Type \`.pickup\` to get it.`);

          const treasureImageUrl = getEntityEmojiUrl(treasure);
          if (treasureImageUrl) treasureEmbed.setImage(treasureImageUrl);

          await searchingMsg.edit({ embeds: [treasureEmbed] }).catch(() => {});

          setTimeout(() => {
            const current = channelTreasures.get(channelId);
            if (current && current.expiresAt <= Date.now()) {
              channelTreasures.delete(channelId);
            }
          }, 30000);

          return;
        }

        // 3. WILD DRAGON APPEARS
        const currentUser = getUser(userId);
        const includeEvent = isEventRunning();
        let dragon = rollDragonEncounter(includeEvent, Date.now(), currentUser);

        // NPC Perk: Godspawn (e.g., Dexoxyz Brixy) chance to upgrade spawn to GOD rarity
        const initialNpcMods = getDragonNpcModifiers(currentUser, dragon);
        let godSpawnTriggered = false;
        if (
          RARITIES?.GOD &&
          String(dragon?.rarity || '').toUpperCase() !== 'GOD' &&
          Number(initialNpcMods.godHuntSpawnChancePct || 0) > 0 &&
          Math.random() * 100 < Number(initialNpcMods.godHuntSpawnChancePct || 0)
        ) {
          dragon = {
            ...dragon,
            rarity: 'GOD',
            rarityColor: RARITIES.GOD.color || dragon.rarityColor,
          };
          godSpawnTriggered = true;
        }

        const rarityInfo = RARITIES[dragon.rarity] || RARITIES.COMMON;
        const displayWildName = formatDragonDisplayName(dragon);
        const godSpawnNote = godSpawnTriggered
          ? '\n✨ *NPC Godspawn ability boosted this encounter to **GOD** rarity!*'
          : '';

        const wildEmbed = new EmbedBuilder()
          .setColor(rarityInfo.color)
          .setTitle('A wild Dragon Appears!! 😱')
          .setDescription(
            `You Spotted ${dragon.icon} **${displayWildName}** Use Talisman to seal the dragon.${godSpawnNote}`
          );

        const dragonImageUrl = getEntityEmojiUrl(dragon);
        if (dragonImageUrl) wildEmbed.setImage(dragonImageUrl);

        const components = buildTalismanButtons(currentUser.talismans);
        await searchingMsg.edit({ embeds: [wildEmbed], components }).catch(() => {});

        const collector = searchingMsg.createMessageComponentCollector({
          filter: (i) => i.user.id === userId,
          time: 25000,
          max: 1,
        });

        collector.on('collect', async (interaction) => {
          activeHunts.delete(userId);
          const talismanId = interaction.customId.replace('seal_', '');
          const talisman = TALISMANS[talismanId];
          const latestUser = getUser(userId);

          if (!talisman || (latestUser.talismans[talismanId] || 0) <= 0) {
            return interaction.update({
              content: 'You do not have that talisman!',
              embeds: [],
              components: [],
            });
          }

          const usedExotic = talisman.id === 'exotic';
          const nextPity = usedExotic ? (latestUser.exoticPity || 0) + 1 : latestUser.exoticPity || 0;
          const hitExoticPity = usedExotic && nextPity >= 100;

          updateUser(userId, (u) => {
            u.talismans[talismanId] = Math.max(0, (u.talismans[talismanId] || 0) - 1);
            if (usedExotic) {
              u.exoticPity = hitExoticPity ? 0 : nextPity;
            }
            return u;
          });

          const rarityPenalty =
            dragon.rarity === 'MYTHIC'
              ? 0.25
              : dragon.rarity === 'LEGENDARY'
                ? 0.18
                : dragon.rarity === 'EPIC'
                  ? 0.12
                  : dragon.rarity === 'RARE'
                    ? 0.06
                    : 0;

          const sealChance = Math.min(0.99, Math.max(0.10, talisman.baseSealChance - rarityPenalty));
          const caught = Math.random() < sealChance;

          if (!caught) {
            const failEmbed = new EmbedBuilder()
              .setColor(0xe74c3c)
              .setTitle('Seal Failed!')
              .setDescription(
                `${talisman.icon} **${talisman.name}** (${Math.round(sealChance * 100)}%) failed to bind **${displayWildName}** ${dragon.icon} and it escaped!`
              );

            return interaction.update({ embeds: [failEmbed], components: [] });
          }

          const hasLunarBracelet =
            String(latestUser?.equippedBracelet || '').toLowerCase() === 'lunar_bracelet' ||
            String(latestUser?.equippedBracelet || '').toLowerCase() === 'lunar bracelet';

          const npcMods = getDragonNpcModifiers(latestUser, dragon);

          const isShiny = rollShinyChance(
            dragon.rarity,
            Number(npcMods.shinyDragonBoostPct || 0),
            dragon.shinyChancePct ?? null
          );
          const isLunar = rollLunarMutation(
            hasLunarBracelet,
            dragon.lunarChancePct ?? null
          );

          const rolledBaseStats = rollDragonStats(
            dragon.rarity,
            talisman.luckBoost,
            hitExoticPity,
            0,
            isLunar,
            dragon.customStats || null
          );

          const { dragon: savedDragon, isFirstTime, coinReward } = addDragonToUser(
            userId,
            dragon,
            rolledBaseStats,
            isShiny
          );

          const maxLevelTriggered =
            Number(npcMods.maxLevelHuntChancePct || 0) > 0 &&
            Math.random() * 100 < Number(npcMods.maxLevelHuntChancePct || 0);

          updateUser(userId, (u) => {
            const target = u.dragons.find((d) => Number(d.id) === Number(savedDragon.id));
            if (target) {
              target.shiny = Boolean(isShiny || target.shiny);
              target.lunar = Boolean(isLunar);
              if (maxLevelTriggered) {
                target.level = Math.max(Number(target.level || 1), 100);
              }
              if (dragon.customStats) {
                target.customStats = dragon.customStats;
              }
              if (dragon.animeTag || dragon.animeEvent) {
                target.animeTag = true;
                target.animeEvent = true;
              }
            }
            return u;
          });

          savedDragon.shiny = Boolean(isShiny || savedDragon.shiny);
          savedDragon.lunar = Boolean(isLunar);
          if (maxLevelTriggered) {
            savedDragon.level = Math.max(Number(savedDragon.level || 1), 100);
          }
          if (dragon.customStats) {
            savedDragon.customStats = dragon.customStats;
          }
          if (dragon.animeTag || dragon.animeEvent) {
            savedDragon.animeTag = true;
            savedDragon.animeEvent = true;
          }

          const upperRarity = String(savedDragon.rarity || dragon.rarity || '').toUpperCase();
          const completedList = [...(huntQuestRes.newlyCompleted || [])];

          const catchRes = recordQuestAction(userId, 'catch', 1);
          completedList.push(...catchRes.newlyCompleted);

          if (RARE_OR_HIGHER.has(upperRarity)) {
            const highRes = recordQuestAction(userId, 'catch_high', 1);
            completedList.push(...highRes.newlyCompleted);
          }

          if (EPIC_OR_HIGHER.has(upperRarity)) {
            const epicRes = recordQuestAction(userId, 'catch_epic', 1);
            completedList.push(...epicRes.newlyCompleted);
          }

          const totalQuestCoins = grantQuestRewards(userId, completedList);
          const questText =
            totalQuestCoins > 0
              ? `\n${EVENT_COIN_ICON} Quest completed! **+${totalQuestCoins} Event Coins**`
              : '';

          const scaled = getScaledStats(savedDragon);
          const tpsPct = getDragonTpsPercentage(savedDragon);
          const pityText = usedExotic
            ? `\nExotic Pity: ${hitExoticPity ? 'MAX STATS TRIGGERED (Reset to 0/100)' : `${nextPity}/100`}`
            : '';
          const maxLevelText = maxLevelTriggered
            ? '\n🔥 **Cinder Surge Triggered!** Dragon sealed at **Max Level (100)**!'
            : '';

          const caughtEmbed = new EmbedBuilder()
            .setColor(0x2ecc71)
            .setTitle('Dragon Sealed!')
            .setDescription(
              `${talisman.icon} You sealed **${formatDragonDisplayName(savedDragon)}** ${rarityInfo.icon}!\n` +
                `**ID:** \`#${savedDragon.id}\` | **Level:** ${savedDragon.level}\n\n` +
                `**Stats:** HP| ${scaled.hp}\n` +
                `ATK| ${scaled.atk}\n` +
                `DEF| ${scaled.def}\n` +
                `SPD| ${scaled.spd}\n` +
                `TPS| ${tpsPct}%\n\n` +
                `**Reward:** +${coinReward} ${CURRENCY_ICONS.coins} ${isFirstTime ? '(First-Time Catch Bonus!)' : ''}` +
                pityText +
                maxLevelText +
                questText
            );

          const savedDragonImageUrl = getEntityEmojiUrl(savedDragon);
          if (savedDragonImageUrl) caughtEmbed.setImage(savedDragonImageUrl);

          await interaction.update({ embeds: [caughtEmbed], components: [] });
        });

        collector.on('end', async (collected) => {
          activeHunts.delete(userId);
          if (collected.size === 0) {
            const expiredEmbed = new EmbedBuilder()
              .setColor(0x95a5a6)
              .setDescription(`Wild **${displayWildName}** ${dragon.icon} vanished into the mist.`);

            await searchingMsg.edit({ embeds: [expiredEmbed], components: [] }).catch(() => {});
          }
        });
      } catch (err) {
        activeHunts.delete(userId);
        console.error('Error in dragonhunt:', err);
        await searchingMsg
          .edit({ content: 'An error occurred while hunting.', embeds: [], components: [] })
          .catch(() => {});
      }
    }, searchSeconds * 1000);
  },
};