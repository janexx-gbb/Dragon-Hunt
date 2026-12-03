const fs = require('fs');
const path = require('path');
const {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} = require('discord.js');
const { getUser } = require('../utils/database');

const WORLD_DATA = {
  1: {
    name: 'The Journey Begins',
    reqPower: 1000,
    image: 'journeybegin_vein.png',
    color: 0x2ecc71,
    description:
      'Welcoming landscapes with wooden houses, flowing rivers, and hidden caves where ' +
      'deeper forest paths reveal ancient traces and dangerous creatures.',
    npcs: [
      'Aldrich', 'Elowen', 'Gareth', 'Mira', 'Thorne',
      'Lyra', 'Cedric', 'Finnia', 'Seraphine', 'Erwin',
    ],
    bosses: ['Queen Lyrnia'],
    ultimateBoss: null,
  },
  2: {
    name: 'Training Hall',
    reqPower: 15000,
    image: 'traininghall_vein.png',
    color: 0x3498db,
    description:
      'Ancient statues of legendary heroes watch over every corridor as strong instructors ' +
      'test adventurers before allowing entry to higher realms.',
    npcs: [
      'Soren', 'Ryuzen', 'Valeria', 'Darius', 'Kenjiro',
      'Sylas', 'Brutus', 'Elysia', 'Magnus', 'Renji',
    ],
    bosses: ['Master Kaizen'],
    ultimateBoss: null,
  },
  3: {
    name: 'Into Sakura',
    reqPower: 50000,
    image: 'sakura_vein.png',
    color: 0xe91e63,
    description:
      'Beneath cherry blossoms lies a forgotten curse where spirits roam, shrines hold ' +
      'mysteries, and corrupted guardians defend sacred grounds.',
    npcs: [
      'Haruki', 'Akemi', 'Takamori', 'Yuna', 'Kaito',
      'Hoshiko', 'Ren', 'Miyako', 'Shiro', 'Kazuhiko',
    ],
    bosses: ['Kurogane, The Cursed Shogun'],
    ultimateBoss: null,
  },
  4: {
    name: 'No Wayfinder',
    reqPower: 85000,
    image: 'BloodArena_vein.png',
    color: 0xc0392b,
    description:
      'Under a shifting crimson sky, a blood-stained path crosses a forgotten arena with ' +
      'ancient trails and secrets left behind by forgotten gods.',
    npcs: [
      'Veyron', 'Nyxara', 'Eldrin', 'Kael', 'Morwen',
      'Zarek', 'Isolde', 'Fenric', 'Oryn', 'Xandros',
    ],
    bosses: ['Nihil, Former Champion'],
    ultimateBoss: null,
  },
  5: {
    name: 'Shadow to Reality',
    reqPower: 125000,
    image: 'Shadow_vein.png',
    color: 0x6c3483,
    description:
      'This realm reflects deep fears and memories, shifting between peaceful scenes and ' +
      'terrifying nightmares.',
    npcs: [
      'Umbriel', 'Vesper', 'Lucien', 'Morrigan', 'Azrael',
      'Selene', 'Draven', 'Noctis', 'Erebos', 'Althea',
    ],
    bosses: ['Malachar, Living Wolf Nightmare'],
    ultimateBoss: null,
  },
  6: {
    name: 'Path Of Manila',
    reqPower: 185000,
    image: 'pathofmanila_vien.png',
    color: 0xf39c12,
    description:
      'Fantasy Manila blends Filipino culture, historic architecture, tropical wilds, and ' +
      'magic tech over a jungle hiding lost kingdom treasures.',
    npcs: [
      'Rajah Amihan', 'Lakandula', 'Mayari', 'Bagwis Warrior', 'Tala',
      'Datu Kalasag', 'Lakan Bayani', 'Aling Sinta', 'Gat Salazar', 'Diwata Lira',
    ],
    bosses: ['Bakunawa, Devourer of Moons'],
    ultimateBoss: null,
  },
  7: {
    name: 'Dungeon Master',
    reqPower: 250000,
    image: 'dungeonbosa_vein.png',
    color: 0x7f8c8d,
    description:
      'At the heart of this underground kingdom sits the Master Chamber where the Dungeon ' +
      'Master commands every creature and trial.',
    npcs: [
      'Grimwald', 'Valtor', 'Ragnor', 'Selvara', 'Dreadric',
      'Kaelith', 'Mordain', 'Thalric', 'Ebon', 'Zariel',
    ],
    bosses: ['Dominator X, The Dungeon Master'],
    ultimateBoss: null,
  },
  8: {
    name: 'God Or Dragons',
    reqPower: 400000,
    image: 'Godofdragons_vein.png',
    color: 0xd35400,
    description:
      'Ancient gods and colossal dragons clash across towering peaks bridging heaven and ' +
      'mortal lands.',
    npcs: [
      'Aetherion', 'Drakmor', 'Seraphiel', 'Vyrak', 'Ignara',
      'Zephyra', 'Thundros', 'Elyndra', 'Kaelzor', 'Orpheon',
    ],
    bosses: ['Zerathum, The God-Dragon Archangel'],
    ultimateBoss: null,
  },
  9: {
    name: 'Realms',
    reqPower: 730000,
    image: 'realms_vein.png',
    color: 0x16a085,
    description:
      'Dimension portals link separate worlds while collapsing realm balance threatens the ' +
      'entire multiverse.',
    npcs: [
      'Chronos', 'Auralis', 'Vexor', 'Eclipsa', 'Solarius',
      'Nythera', 'Kaelion', 'Astrion', 'Velmora', 'Zerion',
    ],
    bosses: ['Kagami, Devourer of Realms'],
    ultimateBoss: null,
  },
  10: {
    name: 'The 7 God of Universe',
    reqPower: 1000000,
    image: 'thefinal_vein.png',
    color: 0xf1c40f,
    description:
      'Around the Divine Throne seven gods keep cosmic balance until an ancient prophecy ' +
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

function fmtPower(num) {
  const n = Number(num || 0);
  if (n >= 1000000) return `${(n / 1000000).toFixed(n % 1000000 === 0 ? 0 : 1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}K`;
  return String(n);
}

function loadDragonPool() {
  const files = [
    path.join(__dirname, '../data/dragons.json'),
    path.join(__dirname, '../utils/dragons.json'),
    path.join(__dirname, '../dragons.json'),
  ];
  for (const fp of files) {
    if (!fs.existsSync(fp)) continue;
    try {
      const raw = JSON.parse(fs.readFileSync(fp, 'utf8'));
      const list = Array.isArray(raw) ? raw : Array.isArray(raw?.dragons) ? raw.dragons : [];
      const clean = list.filter((d) => d && (d.name || d.id));
      if (clean.length > 0) return clean;
    } catch (_) {
      // Ignore malformed file and use fallback
    }
  }
  return [
    { name: 'Ember Drake', baseHp: 120, baseAtk: 25, baseDef: 15, baseSpd: 20 },
    { name: 'Tide Serpent', baseHp: 130, baseAtk: 22, baseDef: 18, baseSpd: 24 },
    { name: 'Stone Wyvern', baseHp: 160, baseAtk: 20, baseDef: 25, baseSpd: 10 },
    { name: ' Gale Basilisk', baseHp: 110, baseAtk: 28, baseDef: 12, baseSpd: 32 },
  ];
}

function seededRand(seed) {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

function randRange(seed, min, max) {
  return min + Math.floor(seededRand(seed) * (max - min + 1));
}

function generateEnemyRoster(worldNum, npcIndex, isBoss, bossIndex = 0) {
  const pool = loadDragonPool();
  const worldScale = Math.pow(1.48, Math.max(0, worldNum - 1));
  const stageScale = isBoss ? 1.35 + bossIndex * 0.12 : 1 + npcIndex * 0.04;
  const baseSeed = worldNum * 10000 + (isBoss ? 5000 + bossIndex * 100 : npcIndex * 100);
  const count = isBoss ? 3 : 2 + (npcIndex % 2);
  const roster = [];

  for (let i = 0; i < count; i += 1) {
    const s = baseSeed + i * 37;
    const tpl = pool[randRange(s + 1, 0, pool.length - 1)];
    const name = tpl.name || `Dragon #${tpl.id || i + 1}`;
    const level = Math.max(1, Math.round((worldNum * 8 + npcIndex * 2 + (isBoss ? 10 : 0)) * (0.9 + seededRand(s + 2) * 0.25)));

    const hpMult = 0.8 + seededRand(s + 3) * 0.45;
    const atkMult = 0.8 + seededRand(s + 4) * 0.45;
    const defMult = 0.8 + seededRand(s + 5) * 0.45;

    // Some dragons intentionally get low speed so turn order depends on SPD
    const lowSpdRoll = seededRand(s + 6);
    const spdMult = lowSpdRoll < 0.35 ? 0.35 + seededRand(s + 7) * 0.3 : 0.8 + seededRand(s + 7) * 0.55;

    const baseHp = Number(tpl.baseHp || tpl.hp || 100);
    const baseAtk = Number(tpl.baseAtk || tpl.atk || 20);
    const baseDef = Number(tpl.baseDef || tpl.def || 15);
    const baseSpd = Number(tpl.baseSpd || tpl.spd || 20);

    const hp = Math.max(20, Math.round(baseHp * worldScale * stageScale * hpMult));
    const atk = Math.max(5, Math.round(baseAtk * worldScale * stageScale * atkMult));
    const def = Math.max(3, Math.round(baseDef * worldScale * stageScale * defMult));
    const spd = Math.max(5, Math.round(baseSpd * (0.85 + worldNum * 0.12) * spdMult));
    const power = Math.round(hp * 0.5 + atk * 3.2 + def * 2.1 + spd * 2.4);

    roster.push({ name, level, hp, atk, def, spd, power });
  }

  // Sort highest SPD first so turn order is clear
  roster.sort((a, b) => b.spd - a.spd);
  return roster;
}

function getUserPower(user) {
  if (Number(user?.dragonPower || user?.power || 0) > 0) {
    return Number(user.dragonPower || user.power);
  }
  const dragons = Array.isArray(user?.dragons) ? user.dragons : [];
  const teamIds = Array.isArray(user?.team) ? user.team : [];
  const active = teamIds.length > 0
    ? dragons.filter((d) => teamIds.some((id) => Number(id) === Number(d.id)))
    : dragons.slice(0, 3);
  return active.reduce((sum, d) => {
    const atk = Number(d.atk || d.attack || 10);
    const hp = Number(d.hp || 50);
    const def = Number(d.def || d.defense || 10);
    const spd = Number(d.spd || d.speed || 10);
    const lv = Number(d.level || 1);
    return sum + Math.round((atk * 3 + hp * 0.4 + def * 2 + spd * 2) * (1 + lv * 0.05));
  }, 0);
}

function resolveWorldImage(fileName) {
  if (!fileName) return null;
  const dirs = [
    path.join(__dirname, '../assets/journey'),
    path.join(__dirname, '../assets'),
    path.join(__dirname, '../images'),
  ];
  for (const dir of dirs) {
    const exact = path.join(dir, fileName);
    if (fs.existsSync(exact)) return new AttachmentBuilder(exact, { name: fileName });
    if (fs.existsSync(dir)) {
      const found = fs.readdirSync(dir).find((f) => f.toLowerCase() === fileName.toLowerCase());
      if (found) return new AttachmentBuilder(path.join(dir, found), { name: found });
    }
  }
  return null;
}

function getProgress(user, worldNum, worldObj) {
  const wState = user?.journey?.[String(worldNum)] || {};
  const defeatedNpcs = new Set(
    (Array.isArray(wState.defeatedNpcs) ? wState.defeatedNpcs : [])
      .map(Number)
      .filter((n) => Number.isInteger(n) && n >= 0 && n < worldObj.npcs.length)
  );

  let nextNpc = 0;
  while (nextNpc < worldObj.npcs.length && defeatedNpcs.has(nextNpc)) nextNpc += 1;

  const allNpcsDone = defeatedNpcs.size >= worldObj.npcs.length;
  const defeatedBosses = new Set(
    (Array.isArray(wState.defeatedBosses) ? wState.defeatedBosses : [])
      .map(Number)
      .filter((b) => Number.isInteger(b) && b >= 0 && b < worldObj.bosses.length)
  );

  let nextBoss = 0;
  while (nextBoss < worldObj.bosses.length && defeatedBosses.has(nextBoss)) nextBoss += 1;

  const allBossesDone = defeatedBosses.size >= worldObj.bosses.length;
  const ultDone = Boolean(wState.ultimateDefeated);
  const total = worldObj.npcs.length + worldObj.bosses.length + (worldObj.ultimateBoss ? 1 : 0);
  const done = defeatedNpcs.size + defeatedBosses.size + (worldObj.ultimateBoss && ultDone ? 1 : 0);
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

  return { defeatedNpcs, nextNpc, allNpcsDone, defeatedBosses, nextBoss, allBossesDone, ultDone, pct };
}

function formatRosterLines(roster) {
  return roster
    .map((d, i) => `${i + 1}. ${d.name} Lv.${d.level} | HP ${d.hp} | ATK ${d.atk} | DEF ${d.def} | SPD ${d.spd}`)
    .join('\n');
}

function buildOverviewEmbed(worldNum, worldObj, st, userPower) {
  const att = resolveWorldImage(worldObj.image);
  const imgName = att?.attachment?.name || worldObj.image;
  const enoughPower = userPower >= worldObj.reqPower;

  const npcLabel =
    st.nextNpc < worldObj.npcs.length
      ? `${worldObj.npcs[st.nextNpc]} (${st.defeatedNpcs.size}/${worldObj.npcs.length})`
      : `Completed (${worldObj.npcs.length}/${worldObj.npcs.length})`;

  const bossLabel = worldObj.ultimateBoss
    ? `${worldObj.bosses[Math.min(st.nextBoss, worldObj.bosses.length - 1)]} (${st.defeatedBosses.size}/${worldObj.bosses.length}) | Final: ${worldObj.ultimateBoss}`
    : `${worldObj.bosses[0]} (${st.defeatedBosses.size}/${worldObj.bosses.length})`;

  const embed = new EmbedBuilder()
    .setColor(worldObj.color)
    .setTitle(`World ${worldNum} ${worldObj.name}`)
    .setDescription(
      `${worldObj.description}\n\n` +
        `**Required Power:** ${fmtPower(worldObj.reqPower)} (Your Power: ${fmtPower(userPower)} ${enoughPower ? '[Ready]' : '[Low]'})\n\n` +
        `**Select NPC**\n` +
        `Next Target: ${npcLabel}\n` +
        `Defeat NPCs in order to unlock the next one.\n\n` +
        `**Select Boss**\n` +
        `Next Target: ${bossLabel}\n` +
        `Defeat all NPCs and previous bosses first.\n\n` +
        `**World Progression:** ${st.pct}%`
    )
    .setFooter({ text: `World ${worldNum}/10 • Higher SPD attacks first` });

  if (att) embed.setImage(`attachment://${imgName}`);
  return { embed, att };
}

function buildNpcEmbed(worldNum, worldObj, st, userPower) {
  const idx = Math.min(st.nextNpc, worldObj.npcs.length - 1);
  const targetName = worldObj.npcs[idx];
  const roster = generateEnemyRoster(worldNum, idx, false, 0);

  const lines = worldObj.npcs.map((name, i) => {
    const tag = st.defeatedNpcs.has(i) ? '[Defeated]' : i <= st.nextNpc ? '[Unlocked]' : '[Locked]';
    return `${i + 1}. ${name} - ${tag}`;
  });

  return new EmbedBuilder()
    .setColor(worldObj.color)
    .setTitle(`World ${worldNum} ${worldObj.name} — Select NPC`)
    .setDescription(
      `Required Power: **${fmtPower(worldObj.reqPower)}** | Your Power: **${fmtPower(userPower)}**\n` +
        `Active Target: **${targetName}** (Turn order by SPD: highest first)\n` +
        `${formatRosterLines(roster)}\n\n` +
        `${lines.join('\n')}`
    )
    .setFooter({ text: `NPCs: ${st.defeatedNpcs.size}/${worldObj.npcs.length} • Progress: ${st.pct}%` });
}

function buildBossEmbed(worldNum, worldObj, st, userPower) {
  const bIdx = Math.min(st.nextBoss, worldObj.bosses.length - 1);
  const roster = generateEnemyRoster(worldNum, worldObj.npcs.length - 1, true, bIdx);

  const lines = worldObj.bosses.map((name, i) => {
    const unlocked = st.allNpcsDone && i <= st.nextBoss;
    const tag = st.defeatedBosses.has(i) ? '[Defeated]' : unlocked ? '[Unlocked]' : '[Locked]';
    return `${i + 1}. ${name} - ${tag}`;
  });

  if (worldObj.ultimateBoss) {
    const ultUnlocked = st.allNpcsDone && st.allBossesDone;
    const ultTag = st.ultDone ? '[Defeated]' : ultUnlocked ? '[Unlocked]' : '[Locked]';
    lines.push(`\nUltimate Boss: ${worldObj.ultimateBoss} - ${ultTag}`);
  }

  return new EmbedBuilder()
    .setColor(worldObj.color)
    .setTitle(`World ${worldNum} ${worldObj.name} — Select Boss`)
    .setDescription(
      `Required Power: **${fmtPower(worldObj.reqPower)}** | Your Power: **${fmtPower(userPower)}**\n` +
        `Boss Dragons (Sorted by SPD, highest attacks first):\n` +
        `${formatRosterLines(roster)}\n\n` +
        `${lines.join('\n')}`
    )
    .setFooter({ text: `Bosses: ${st.defeatedBosses.size}/${worldObj.bosses.length} • Progress: ${st.pct}%` });
}

function buildButtons(worldNum, st) {
  const canBoss =
    st.allNpcsDone &&
    (!st.allBossesDone || (Boolean(WORLD_DATA[worldNum]?.ultimateBoss) && !st.ultDone));

  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('j_npc').setLabel('Select NPC').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('j_boss').setLabel('Select Boss').setStyle(ButtonStyle.Danger).setDisabled(!canBoss),
    new ButtonBuilder().setCustomId('j_prev').setLabel('Prev World').setStyle(ButtonStyle.Secondary).setDisabled(worldNum <= 1),
    new ButtonBuilder().setCustomId('j_next').setLabel('Next World').setStyle(ButtonStyle.Secondary).setDisabled(worldNum >= 10),
    new ButtonBuilder().setCustomId('j_view').setLabel('World View').setStyle(ButtonStyle.Success)
  );
}

module.exports = {
  name: 'journey',
  aliases: ['realm', 'adventure', 'worlds'],
  description: 'Explore Worlds 1-10 with power requirements, NPCs, bosses, and SPD-ordered dragons',
  async execute(message, args) {
    const user = getUser(message.author.id);
    const userPower = getUserPower(user);
    const argNum = Number(args?.[0]);
    let worldNum =
      Number.isInteger(argNum) && argNum >= 1 && argNum <= 10
        ? argNum
        : Math.min(10, Math.max(1, Number(user?.world || 1)));

    let mode = 'overview';

    const render = () => {
      const worldObj = WORLD_DATA[worldNum] || WORLD_DATA[1];
      const st = getProgress(user, worldNum, worldObj);
      const row = buildButtons(worldNum, st);

      if (mode === 'npc') return { embeds: [buildNpcEmbed(worldNum, worldObj, st, userPower)], components: [row], files: [] };
      if (mode === 'boss') return { embeds: [buildBossEmbed(worldNum, worldObj, st, userPower)], components: [row], files: [] };

      const { embed, att } = buildOverviewEmbed(worldNum, worldObj, st, userPower);
      return { embeds: [embed], components: [row], files: att ? [att] : [] };
    };

    const msg = await message.channel.send(render());
    const collector = msg.createMessageComponentCollector({
      filter: (i) => i.user.id === message.author.id,
      time: 120000,
    });

    collector.on('collect', async (i) => {
      const worldObj = WORLD_DATA[worldNum] || WORLD_DATA[1];
      const st = getProgress(user, worldNum, worldObj);

      if (i.customId === 'j_npc') {
        if (userPower < worldObj.reqPower) {
          await i.reply({
            content: `Need ${fmtPower(worldObj.reqPower)} Dragon Power for World ${worldNum} (You have ${fmtPower(userPower)}).`,
            ephemeral: true,
          });
          return;
        }
        mode = 'npc';
        await i.update(render());
        return;
      }

      if (i.customId === 'j_boss') {
        if (userPower < worldObj.reqPower) {
          await i.reply({
            content: `Need ${fmtPower(worldObj.reqPower)} Dragon Power for World ${worldNum} (You have ${fmtPower(userPower)}).`,
            ephemeral: true,
          });
          return;
        }
        if (!st.allNpcsDone) {
          await i.reply({
            content: `Defeat all ${worldObj.npcs.length} NPCs first (${st.defeatedNpcs.size}/${worldObj.npcs.length}).`,
            ephemeral: true,
          });
          return;
        }
        mode = 'boss';
        await i.update(render());
        return;
      }

      if (i.customId === 'j_prev') {
        worldNum = Math.max(1, worldNum - 1);
        mode = 'overview';
        await i.update(render());
        return;
      }

      if (i.customId === 'j_next') {
        worldNum = Math.min(10, worldNum + 1);
        mode = 'overview';
        await i.update(render());
        return;
      }

      if (i.customId === 'j_view') {
        mode = 'overview';
        await i.update(render());
      }
    });

    collector.on('end', () => {
      msg.edit({ components: [] }).catch(() => {});
    });
  },
};