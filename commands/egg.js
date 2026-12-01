const { EmbedBuilder } = require('discord.js');
const {
  getUser,
  updateUser,
  getAllUsersMap,
  randInt,
  EGG_ICON,
} = require('../utils/database');
const { DRAGONS, rollDragonStats } = require('../data/dragons');

const EGG_RARITY_ODDS = [
  { rarity: 'COMMON', chance: 45 },
  { rarity: 'RARE', chance: 20 },
  { rarity: 'EPIC', chance: 13 },
  { rarity: 'LEGENDARY', chance: 8 },
  { rarity: 'MYTHIC', chance: 1.2 },
];

function rollEggDragonSpecies() {
  const totalWeight = EGG_RARITY_ODDS.reduce((sum, item) => sum + item.chance, 0);
  let pick = Math.random() * totalWeight;
  let chosenRarity = 'COMMON';

  for (const item of EGG_RARITY_ODDS) {
    if (pick < item.chance) {
      chosenRarity = item.rarity;
      break;
    }
    pick -= item.chance;
  }

  const matching = DRAGONS.filter((d) => d.rarity === chosenRarity);
  if (matching.length > 0) {
    return matching[randInt(0, matching.length - 1)];
  }
  return DRAGONS[0];
}

function getIncubatorUsersCount() {
  const all = getAllUsersMap();
  let count = 0;
  for (const raw of Object.values(all)) {
    const eggs = Array.isArray(raw?.eggs) ? raw.eggs : [];
    if (eggs.some((e) => e && e.status === 'hatching')) {
      count += 1;
    }
  }
  return count;
}

function processEggEncounters(userId) {
  const hatchedDragons = [];

  updateUser(userId, (user) => {
    const eggs = Array.isArray(user.eggs) ? user.eggs : [];
    const remainingEggs = [];

    for (const egg of eggs) {
      if (!egg) continue;
      if (egg.status !== 'hatching') {
        remainingEggs.push(egg);
        continue;
      }

      const required = Math.max(1, Math.min(20, Number(egg.encountersRequired || randInt(1, 20))));
      const nextProgress = Number(egg.encountersProgress || 0) + 1;

      if (nextProgress >= required) {
        const species = rollEggDragonSpecies();
        const baseStats = rollDragonStats(species.rarity, 1, false);
        const id = Number(user.nextDragonId || 1);
        const created = {
          id,
          speciesId: species.id,
          name: species.name,
          icon: species.icon,
          rarity: species.rarity,
          shiny: false,
          rebirths: 0,
          level: 1,
          xp: 0,
          baseStats,
          basePower: randInt(1197, 23813),
          caughtAt: new Date().toLocaleString('en-US', {
            year: 'numeric',
            month: 'short',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          }),
        };

        user.dragons.push(created);
        if (!user.activeDragonId) {
          user.activeDragonId = created.id;
        }
        user.nextDragonId = id + 1;
        hatchedDragons.push(created);
      } else {
        remainingEggs.push({
          ...egg,
          encountersRequired: required,
          encountersProgress: nextProgress,
        });
      }
    }

    user.eggs = remainingEggs;
    return user;
  });

  return hatchedDragons;
}

module.exports = {
  name: 'egg',
  aliases: ['eggs', 'incubator'],
  description: 'Manage your Dragon Eggs (.egg, .egg hatching, .egg hold)',
  processEggEncounters,
  async execute(message, args) {
    const userId = message.author.id;
    const sub = (args[0] || '').toLowerCase();

    if (sub === 'hatching' || sub === 'hatch') {
      let targetEgg = null;
      updateUser(userId, (user) => {
        const eggs = Array.isArray(user.eggs) ? user.eggs : [];
        if (eggs.length === 0) return user;

        const alreadyHatching = eggs.find((e) => e.status === 'hatching');
        if (alreadyHatching) {
          if (!alreadyHatching.encountersRequired) {
            alreadyHatching.encountersRequired = randInt(1, 20);
          }
          targetEgg = alreadyHatching;
          return user;
        }

        const holdEgg = eggs.find((e) => e.status === 'hold') || eggs[0];
        holdEgg.status = 'hatching';
        holdEgg.encountersProgress = Number(holdEgg.encountersProgress || 0);
        holdEgg.encountersRequired = Number(holdEgg.encountersRequired || randInt(1, 20));
        targetEgg = holdEgg;
        return user;
      });

      if (!targetEgg) {
        return message.reply(`You don't have any ${EGG_ICON} Dragon Eggs right now.`);
      }

      const req = Math.max(1, Math.min(20, Number(targetEgg.encountersRequired || 10)));
      const prog = Number(targetEgg.encountersProgress || 0);

      const embed = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle(`${EGG_ICON} Egg Hatching`)
        .setDescription(
          `${EGG_ICON} : ${req} Encounter Dragon to hatch\n` +
            `Progress: **${prog}/${req}** dragon encounters`
        );

      return message.reply({ embeds: [embed] });
    }

    if (sub === 'hold') {
      let heldEgg = null;
      updateUser(userId, (user) => {
        const eggs = Array.isArray(user.eggs) ? user.eggs : [];
        if (eggs.length === 0) return user;

        const hatchingEgg = eggs.find((e) => e.status === 'hatching');
        if (hatchingEgg) {
          hatchingEgg.status = 'hold';
          heldEgg = hatchingEgg;
        } else {
          heldEgg = eggs[0];
          heldEgg.status = 'hold';
        }
        return user;
      });

      if (!heldEgg) {
        return message.reply(`You don't have any ${EGG_ICON} Dragon Eggs to hold.`);
      }

      const req = Math.max(1, Math.min(20, Number(heldEgg.encountersRequired || randInt(1, 20))));
      const prog = Number(heldEgg.encountersProgress || 0);

      const embed = new EmbedBuilder()
        .setColor(0xf39c12)
        .setTitle(`${EGG_ICON} Egg On Hold`)
        .setDescription(
          `Your ${EGG_ICON} Dragon Egg is now on **Hold**.\n` +
            `${EGG_ICON} : ${req} Encounter Dragon to hatch (${prog}/${req})`
        );

      return message.reply({ embeds: [embed] });
    }

    const user = getUser(userId);
    const eggs = Array.isArray(user.eggs) ? user.eggs : [];
    const hatchingEggs = eggs.filter((e) => e.status === 'hatching');
    const holdEggs = eggs.filter((e) => e.status !== 'hatching');
    const incubatorUsers = getIncubatorUsersCount();

    const activeHatch = hatchingEggs[0];
    const hatchLine = activeHatch
      ? `${EGG_ICON} : ${Math.max(1, Math.min(20, Number(activeHatch.encountersRequired || 10)))} Encounter Dragon to hatch (${Number(activeHatch.encountersProgress || 0)}/${Math.max(1, Math.min(20, Number(activeHatch.encountersRequired || 10)))})`
      : `${EGG_ICON} : None currently hatching. Use \`.egg hatching\` to start.`;

    const embed = new EmbedBuilder()
      .setColor(0x9b59b6)
      .setTitle(`${EGG_ICON} Dragon Egg Incubator`)
      .setDescription(
        `Users with eggs in incubator: **${incubatorUsers.toLocaleString()}**\n` +
          `Your Eggs: **${eggs.length}** (Hatching: **${hatchingEggs.length}** | Hold: **${holdEggs.length}**)\n` +
          `${hatchLine}\n\n` +
          `Commands: \`.egg hatching\` • \`.egg hold\``
      );

    return message.reply({ embeds: [embed] });
  },
};
