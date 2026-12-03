const fs = require('fs');
const path = require('path');
const {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} = require('discord.js');
const {
  getUser,
  computeTotalDragonPowerRaw,
  formatDragonPower,
} = require('../utils/database');
const { DRAGONS, RARITIES, getScaledStats } = require('../data/dragons');

const MAX_DRAGON_LEVEL = 50;

const WORLD_DATA = {
  1: {
    name: 'The Journey Begins',
    reqDp: 1000,
    image: 'journeybegin_vein.png',
    color: 0x2ecc71,
    description:
      'Welcoming landscapes with wooden houses, flowing rivers, and hidden caves ' +
      'with ancient traces and dangerous creatures.',
    npcs: [
      'Aldrich', 'Elowen', 'Gareth', 'Mira', 'Thorne',
      'Lyra', 'Cedric', 'Finnia', 'Seraphine', 'Erwin',
    ],
    bosses: ['Queen Lyrnia'],
    ultimateBoss: null,
  },
  2: {
    name: 'Training Hall',
    reqDp: 15000,
    image: 'traininghall_vein.png',
    color: 0x3498db,
    description:
      'Ancient statues of legendary heroes line the corridors while strong ' +
      'instructors test adventurers before higher realms.',
    npcs: [
      'Soren', 'Ryuzen', 'Valeria', 'Darius', 'Kenjiro',
      'Sylas', 'Brutus', 'Elysia', 'Magnus', 'Renji',
    ],
    bosses: ['Master Kaizen'],
    ultimateBoss: null,
  },
  3: {
    name: 'Into Sakura',
    reqDp: 50000,
    image: 'sakura_vein.png',
    color: 0xe91e63,
    description:
      'Beneath cherry blossoms lies a forgotten curse where spirits roam and ' +
      'corrupted guardians protect sacred grounds.',
    npcs: [
      'Haruki', 'Akemi', 'Takamori', 'Yuna', 'Kaito',
      'Hoshiko', 'Ren', 'Miyako', 'Shiro', 'Kazuhiko',
    ],
    bosses: ['Kurogane, The Cursed Shogun'],
    ultimateBoss: null,
  },
  4: {
    name: 'No Wayfinder',
    reqDp: 85000,
    image: 'BloodArena_vein.png',
    color: 0xc0392b,
    description:
      'Under a shifting crimson sky, a blood-stained path crosses a forgotten ' +
      'arena holding secrets of forgotten gods.',
    npcs: [
      'Veyron', 'Nyxara', 'Eldrin', 'Kael', 'Morwen',
      'Zarek', 'Isolde', 'Fenric', 'Oryn', 'Xandros',
    ],
    bosses: ['Nihil, Former Champion'],
    ultimateBoss: null,
  },
  5: {
    name: 'Shadow to Reality',
    reqDp: 125000,
    image: 'Shadow_vein.png',
    color: 0x6c3483,
    description:
      'This realm reflects deep fears and memories, shifting between peaceful ' +
      'scenes and terrifying nightmares.',
    npcs: [
      'Umbriel', 'Vesper', 'Lucien', 'Morrigan', 'Azrael',
      'Selene', 'Draven', 'Noctis', 'Erebos', 'Althea',
    ],
    bosses: ['Malachar, Living Wolf Nightmare'],
    ultimateBoss: null,
  },
  6: {
    name: 'Path Of Manila',
    reqDp: 185000,
    image: 'pathofmanila_vien.png',
    color: 0xf39c12,
    description:
      'Fantasy Manila blends Filipino culture, historic architecture, tropical ' +
      'wilds, and magic tech over a lost kingdom.',
    npcs: [
      'Rajah Amihan', 'Lakandula', 'Mayari', 'Bagwis Warrior', 'Tala',
      'Datu Kalasag', 'Lakan Bayani', 'Aling Sinta', 'Gat Salazar', 'Diwata Lira',
    ],
    bosses: ['Bakunawa, Devourer of Moons'],
    ultimateBoss: null,
  },
  7: {
    name: 'Dungeon Master',
    reqDp: 250000,
    image: 'dungeonbosa_vein.png',
    color: 0x7f8c8d,
    description:
      'At the heart of this underground kingdom sits the Master Chamber where ' +
      'the Dungeon Master commands every trial.',
    npcs: [
      'Grimwald', 'Valtor', 'Ragnor', 'Selvara', 'Dreadric',
      'Kaelith', 'Mordain', 'Thalric', 'Ebon', 'Zariel',
    ],
    bosses: ['Dominator X, The Dungeon Master'],
    ultimateBoss: null,
  },
  8: {
    name: 'God Or Dragons',
    reqDp: 400000,
    image: 'Godofdragons_vein.png',
    color: 0xd35400,
    description:
      'Ancient gods and colossal dragons clash across towering peaks bridging ' +
      'heaven and mortal lands.',
    npcs: [
      'Aetherion', 'Drakmor', 'Seraphiel', 'Vyrak', 'Ignara',
      'Zephyra', 'Thundros', 'Elyndra', 'Kaelzor', 'Orpheon',
    ],
    bosses: ['Zerathum, The God-Dragon Archangel'],
    ultimateBoss: null,
  },
  9: {
    name: 'Realms',
    reqDp: 730000,
    image: 'realms_vein.png',
    color: 0x16a085,
    description:
      'Dimension portals link separate worlds while collapsing realm balance ' +
      'threatens the entire multiverse.',
    npcs: [
      'Chronos', 'Auralis', 'Vexor', 'Eclipsa', 'Solarius',
      'Nythera', 'Kaelion', 'Astrion', 'Velmora', 'Zerion',
    ],
    bosses: ['Kagami, Devourer of Realms'],
    ultimateBoss: null,
  },
  10: {
    name: 'The 7 God of Universe',
    reqDp: 1000000,
    image: 'thefinal_vein.png',
    color: 0xf1c40f,
    description:
      'Around the Divine Throne seven gods keep cosmic balance until prophecy ' +
      'warns of betrayal threatening all existence.',
    npcs: [
      'Elythar', 'Solmira', 'Astravon', 'Chroniel', 'Vaelori',
      'Omnien', 'Thalorien', 'Seraphel', 'Xythera', 'Aetheris',
    ],
    bosses: [
      'Aurelius, God Of Creation',
      'Vorath, God Of Destruction',
      'Chronara, Goddess Of Time',
      'Asterion, God Of Space',
      'Elysara, Goddess Of Life',
      'Mortheus, God Of Death',
      'Zephyrius, God Of Balance',
    ],
    ultimateBoss: 'Null Emperor, The One Beyond Seven',
  },
};

function getUserRawDp(user) {
  const fromUser = Number(user?.totalDragonPower);
  if (Number.isFinite(fromUser) && fromUser > 0) return fromUser;
  return Number(computeTotalDragonPowerRaw(user) || 0);
}

function fmtDp(raw) {
  return `${formatDragonPower(raw)} DP`;
}

function randSeed(seed) {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

function getEnemyPool() {
  const spawnable = DRAGONS.filter((d) => !d.betaOnly && Number(d.spawnChance || 0) > 0);
  return spawnable.length > 0 ? spawnable : DRAGONS;
}

function makeRoster(worldNum, stageIdx, isBoss) {
  const pool = getEnemyPool();
  const baseSeed = worldNum * 10000 + (isBoss ? 5000 + stageIdx * 100 : stageIdx * 100);
  const count = isBoss ? 3 : 2 + (stageIdx % 2);
  const out = [];

  for (let i = 0; i < count; i += 1) {
    const s = baseSeed + i * 37;
    const tpl = pool[Math.floor(randSeed(s + 1) * pool.length)];
    const rKey = RARITIES[tpl.rarity] ? tpl.rarity : 'COMMON';
    const rStats = RARITIES[rKey].stats;

    const lvMin = Math.min(MAX_DRAGON_LEVEL, Math.max(1, worldNum * 4 + (isBoss ? 8 : 0)));
    const lvMax = Math.min(MAX_DRAGON_LEVEL, Math.max(lvMin, lvMin + 6));
    const level = lvMin + Math.floor(randSeed(s + 2) * (lvMax - lvMin + 1));

    const worldBoost = 1 + (worldNum - 1) * 0.25 + (isBoss ? 0.35 + stageIdx * 0.08 : 0);
    const rollRange = ({ min, max }) => {
      const lo = Number(min ?? 10);
      const hi = Number(max ?? lo);
      const t = 0.25 + randSeed(s + 3) * 0.75;
      return Math.max(1, Math.round((lo + (hi - lo) * t) * worldBoost));
    };

    const spdRoll = randSeed(s + 6);
    const spdFactor = spdRoll < 0.35 ? 0.25 + randSeed(s + 7) * 0.3 : 0.65 + randSeed(s + 7) * 0.5;
    const baseSpd = Math.max(
      1,
      Math.round((rStats.spd.min + (rStats.spd.max - rStats.spd.min) * spdFactor) * (1 + (worldNum - 1) * 0.1))
    );

    const scaled = getScaledStats({
      level,
      rebirths: Math.min(5, Math.floor((worldNum - 1) / 2)),
      baseStats: {
        hp: rollRange(rStats.hp),
        atk: rollRange(rStats.atk),
        def: rollRange(rStats.def),
        spd: baseSpd,
      },
    });

    out.push({
      name: tpl.name,
      level,
      hp: scaled.hp,
      atk: scaled.atk,
      def: scaled.def,
      spd: scaled.spd,
    });
  }

  return out.sort((a, b) => b.spd - a.spd);
}

function getImage(fileName) {
  if (!fileName) return null;
  const dirs = [
    path.join(__dirname, '../assets/journey'),
    path.join(__dirname, '../assets'),
    path.join(__dirname, '../images'),
  ];
  for (const d of dirs) {
    const exact = path.join(d, fileName);
    if (fs.existsSync(exact)) return new AttachmentBuilder(exact, { name: fileName });
    if (fs.existsSync(d)) {
      const hit = fs.readdirSync(d).find((f) => f.toLowerCase() === fileName.toLowerCase());
      if (hit) return new AttachmentBuilder(path.join(d, hit), { name: hit });
    }
  }
  return null;
}

function getProgress(user, worldNum, worldObj) {
  const st = user?.journey?.[String(worldNum)] || {};
  const defNpcs = new Set(
    (Array.isArray(st.defeatedNpcs) ? st.defeatedNpcs : [])
      .map(Number)
      .filter((n) => Number.isInteger(n) && n >= 0 && n < worldObj.npcs.length)
  );
  let nextNpc = 0;
  while (nextNpc < worldObj.npcs.length && defNpcs.has(nextNpc)) nextNpc += 1;

  const allNpcs = defNpcs.size >= worldObj.npcs.length;
  const defBosses = new Set(
    (Array.isArray(st.defeatedBosses) ? st.defeatedBosses : [])
      .map(Number)
      .filter((b) => Number.isInteger(b) && b >= 0 && b < worldObj.bosses.length)
  );
  let nextBoss = 0;
  while (nextBoss < worldObj.bosses.length && defBosses.has(nextBoss)) nextBoss += 1;

  const allBosses = defBosses.size >= worldObj.bosses.length;
  const ultDone = Boolean(st.ultimateDefeated);
  const total = worldObj.npcs.length + worldObj.bosses.length + (worldObj.ultimateBoss ? 1 : 0);
  const done = defNpcs.size + defBosses.size + (worldObj.ultimateBoss && ultDone ? 1 : 0);
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

  return { defNpcs, nextNpc, allNpcs, defBosses, nextBoss, allBosses, ultDone, pct };
}

function buildEmbed(worldNum, worldObj, st, userDp, fileName, focusText = '') {
  const ready = userDp >= worldObj.reqDp;
  const npcNext =
    st.nextNpc < worldObj.npcs.length
      ? `${worldObj.npcs[st.nextNpc]} (${st.defNpcs.size}/${worldObj.npcs.length})`
      : `All Defeated (${worldObj.npcs.length}/${worldObj.npcs.length})`;

  const bossNext = worldObj.ultimateBoss
    ? `${worldObj.bosses[Math.min(st.nextBoss, worldObj.bosses.length - 1)]} (${st.defBosses.size}/${worldObj.bosses.length}) | Final: ${worldObj.ultimateBoss}`
    : `${worldObj.bosses[0]} (${st.defBosses.size}/${worldObj.bosses.length})`;

  const embed = new EmbedBuilder()
    .setColor(worldObj.color)
    .setTitle(`World ${worldNum} ${worldObj.name}`)
    .setDescription(
      `${worldObj.description}\n\n` +
        `Required: **${fmtDp(worldObj.reqDp)}** | Your DP: **${fmtDp(userDp)}** ${ready ? '[Ready]' : '[Locked]'}` +
        (focusText ? `\n\n${focusText}` : '')
    )
    .addFields(
      { name: 'Select NPC', value: `Next: ${npcNext}\nDefeat NPCs in order to unlock the next.`, inline: false },
      { name: 'Select Boss', value: `Next: ${bossNext}\nDefeat all NPCs and previous bosses first.`, inline: false },
      { name: 'World Progression', value: `${st.pct}%`, inline: false }
    )
    .setFooter({ text: `World ${worldNum}/10 • Higher SPD attacks first` });

  if (fileName) embed.setImage(`attachment://${fileName}`);
  return embed;
}

function buildNpcSelectRow(worldObj, st, userDp) {
  const lockedByDp = userDp < worldObj.reqDp;
  const menu = new StringSelectMenuBuilder()
    .setCustomId('j_pick_npc')
    .setPlaceholder(lockedByDp ? `Locked: Need ${fmtDp(worldObj.reqDp)}` : 'Select NPC')
    .setDisabled(lockedByDp);

  worldObj.npcs.forEach((name, idx) => {
    const done = st.defNpcs.has(idx);
    const open = idx <= st.nextNpc;
    const tag = done ? 'Defeated' : open ? 'Unlocked' : 'Locked';
    menu.addOptions(
      new StringSelectMenuOptionBuilder()
        .setLabel(`${idx + 1}. ${name}`)
        .setDescription(tag)
        .setValue(`npc_${idx}`)
    );
  });

  return new ActionRowBuilder().addComponents(menu);
}

function buildBossSelectRow(worldObj, st, userDp) {
  const locked = userDp < worldObj.reqDp || !st.allNpcs;
  const menu = new StringSelectMenuBuilder()
    .setCustomId('j_pick_boss')
    .setPlaceholder(locked ? 'Select Boss (Defeat all NPCs & meet DP first)' : 'Select Boss')
    .setDisabled(locked);

  worldObj.bosses.forEach((name, idx) => {
    const done = st.defBosses.has(idx);
    const open = st.allNpcs && idx <= st.nextBoss;
    const tag = done ? 'Defeated' : open ? 'Unlocked' : 'Locked';
    menu.addOptions(
      new StringSelectMenuOptionBuilder()
        .setLabel(`${idx + 1}. ${name}`)
        .setDescription(tag)
        .setValue(`boss_${idx}`)
    );
  });

  if (worldObj.ultimateBoss) {
    const ultOpen = st.allNpcs && st.allBosses;
    const ultTag = st.ultDone ? 'Defeated' : ultOpen ? 'Unlocked' : 'Locked';
    menu.addOptions(
      new StringSelectMenuOptionBuilder()
        .setLabel(`Ultimate: ${worldObj.ultimateBoss}`)
        .setDescription(ultTag)
        .setValue('boss_ult')
    );
  }

  return new ActionRowBuilder().addComponents(menu);
}

function buildWorldNavRow(worldNum) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('j_prev').setLabel('Prev World').setStyle(ButtonStyle.Secondary).setDisabled(worldNum <= 1),
    new ButtonBuilder().setCustomId('j_next').setLabel('Next World').setStyle(ButtonStyle.Secondary).setDisabled(worldNum >= 10)
  );
}

module.exports = {
  name: 'journey',
  aliases: ['realm', 'adventure', 'worlds'],
  description: 'Explore Worlds 1-10 with DP requirements, NPC/Boss select menus, and SPD-ordered dragons',
  async execute(message, args) {
    const user = getUser(message.author.id);
    const userDp = getUserRawDp(user);
    const argNum = Number(args?.[0]);
    let worldNum =
      Number.isInteger(argNum) && argNum >= 1 && argNum <= 10
        ? argNum
        : Math.min(10, Math.max(1, Number(user?.world || 1)));
    let focusText = '';

    const render = () => {
      const worldObj = WORLD_DATA[worldNum] || WORLD_DATA[1];
      const st = getProgress(user, worldNum, worldObj);
      const att = getImage(worldObj.image);
      const fileName = att?.attachment?.name || null;
      const embed = buildEmbed(worldNum, worldObj, st, userDp, fileName, focusText);

      return {
        embeds: [embed],
        components: [
          buildNpcSelectRow(worldObj, st, userDp),
          buildBossSelectRow(worldObj, st, userDp),
          buildWorldNavRow(worldNum),
        ],
        files: att ? [att] : [],
      };
    };

    const msg = await message.channel.send(render());
    const collector = msg.createMessageComponentCollector({
      filter: (i) => i.user.id === message.author.id,
      time: 120000,
    });

    collector.on('collect', async (i) => {
      const worldObj = WORLD_DATA[worldNum] || WORLD_DATA[1];
      const st = getProgress(user, worldNum, worldObj);

      if (i.customId === 'j_pick_npc') {
        const idx = Number(String(i.values?.[0] || '').replace('npc_', ''));
        if (idx > st.nextNpc) {
          await i.reply({ content: `Locked! Defeat ${worldObj.npcs[st.nextNpc]} first.`, ephemeral: true });
          return;
        }
        const roster = makeRoster(worldNum, idx, false);
        const lines = roster
          .map((d, n) => `${n + 1}. ${d.name} Lv.${d.level} | HP ${d.hp} | ATK ${d.atk} | DEF ${d.def} | SPD ${d.spd}`)
          .join('\n');
        focusText = `**Selected NPC:** ${worldObj.npcs[idx]} (Higher SPD attacks first)\n${lines}`;
        await i.update(render());
        return;
      }

      if (i.customId === 'j_pick_boss') {
        const val = String(i.values?.[0] || '');
        if (!st.allNpcs) {
          await i.reply({ content: `Locked! Defeat all ${worldObj.npcs.length} NPCs first.`, ephemeral: true });
          return;
        }
        if (val === 'boss_ult') {
          if (!st.allBosses) {
            await i.reply({ content: 'Locked! Defeat all previous bosses first.', ephemeral: true });
            return;
          }
          const roster = makeRoster(worldNum, worldObj.bosses.length, true);
          const lines = roster
            .map((d, n) => `${n + 1}. ${d.name} Lv.${d.level} | HP ${d.hp} | ATK ${d.atk} | DEF ${d.def} | SPD ${d.spd}`)
            .join('\n');
          focusText = `**Selected Ultimate Boss:** ${worldObj.ultimateBoss} (Higher SPD attacks first)\n${lines}`;
          await i.update(render());
          return;
        }

        const bIdx = Number(val.replace('boss_', ''));
        if (bIdx > st.nextBoss) {
          await i.reply({ content: 'Locked! Defeat the previous boss first.', ephemeral: true });
          return;
        }
        const roster = makeRoster(worldNum, bIdx, true);
        const lines = roster
          .map((d, n) => `${n + 1}. ${d.name} Lv.${d.level} | HP ${d.hp} | ATK ${d.atk} | DEF ${d.def} | SPD ${d.spd}`)
          .join('\n');
        focusText = `**Selected Boss:** ${worldObj.bosses[bIdx]} (Higher SPD attacks first)\n${lines}`;
        await i.update(render());
        return;
      }

      if (i.customId === 'j_prev') {
        worldNum = Math.max(1, worldNum - 1);
        focusText = '';
        await i.update(render());
        return;
      }

      if (i.customId === 'j_next') {
        worldNum = Math.min(10, worldNum + 1);
        focusText = '';
        await i.update(render());
      }
    });

    collector.on('end', () => {
      msg.edit({ components: [] }).catch(() => {});
    });
  },
};