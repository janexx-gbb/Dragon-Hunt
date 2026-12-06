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
  updateUser,
  computeTotalDragonPowerRaw,
  formatDragonPower,
  grantPlayerExp,
  adjustUserPoints,
} = require('../utils/database');
const { DRAGONS, RARITIES, getScaledStats } = require('../data/dragons');

const MAX_DRAGON_LEVEL = 50;
const FALLBACK_DRAGON_ICON = '🐉';

const FOOD_ITEMS = {
  rainbow_apple: {
    key: 'rainbow_apple',
    name: 'Rainbow Apple',
    emoji: '<a:RainbowApple:1576864621615255562>',
    baseChance: 0.003,
    bossBonus: 0.005,
    maxQty: 1,
  },
  golden_apple: {
    key: 'golden_apple',
    name: 'Golden Apple',
    emoji: '<:GoldenApple:1576864584118308864>',
    baseChance: 0.012,
    bossBonus: 0.013,
    maxQty: 1,
  },
  apple: {
    key: 'apple',
    name: 'Apple',
    emoji: '<:Apple:1576864556146368522>',
    baseChance: 0.04,
    bossBonus: 0.025,
    maxQty: 2,
  },
  bread: {
    key: 'bread',
    name: 'Bread',
    emoji: '<:Bread:1576864532180238397>',
    baseChance: 0.075,
    bossBonus: 0.025,
    maxQty: 2,
  },
};

let CanvasLib = null;
try {
  CanvasLib = require('canvas');
} catch (_) {
  CanvasLib = null;
}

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

function rollFoodDrop(isBoss, won) {
  if (!won) return null;

  const mult = isBoss ? 1 : 0;
  const rainbowChance = FOOD_ITEMS.rainbow_apple.baseChance + FOOD_ITEMS.rainbow_apple.bossBonus * mult;
  const goldenChance = FOOD_ITEMS.golden_apple.baseChance + FOOD_ITEMS.golden_apple.bossBonus * mult;
  const appleChance = FOOD_ITEMS.apple.baseChance + FOOD_ITEMS.apple.bossBonus * mult;
  const breadChance = FOOD_ITEMS.bread.baseChance + FOOD_ITEMS.bread.bossBonus * mult;

  const roll = Math.random();
  let picked = null;

  if (roll < rainbowChance) {
    picked = FOOD_ITEMS.rainbow_apple;
  } else if (roll < rainbowChance + goldenChance) {
    picked = FOOD_ITEMS.golden_apple;
  } else if (roll < rainbowChance + goldenChance + appleChance) {
    picked = FOOD_ITEMS.apple;
  } else if (roll < rainbowChance + goldenChance + appleChance + breadChance) {
    picked = FOOD_ITEMS.bread;
  }

  if (!picked) return null;
  const qty = 1 + Math.floor(Math.random() * picked.maxQty);
  return {
    key: picked.key,
    name: picked.name,
    emoji: picked.emoji,
    qty,
  };
}

function rollBattleRewards(worldNum, isBoss, won) {
  const worldMult = 1 + (worldNum - 1) * 0.25 + (isBoss ? 0.35 : 0);

  if (!won) {
    const coins = Math.max(
      1,
      Math.round((5 + Math.floor(Math.random() * 20)) * (1 + (worldNum - 1) * 0.1))
    );
    const xp = Math.max(
      25,
      Math.round((40 + Math.floor(Math.random() * 60)) * (1 + (worldNum - 1) * 0.1))
    );
    return { coins, xp, points: 0, foodDrop: null };
  }

  const baseCoins = 1 + Math.floor(Math.random() * 100);
  const coins = Math.max(1, Math.round(baseCoins * worldMult));

  const baseXp = 200 + Math.floor(Math.random() * 301);
  const xp = Math.max(200, Math.round(baseXp * worldMult));

  const points = isBoss ? 25 + worldNum * 2 : 10 + worldNum;
  const foodDrop = rollFoodDrop(isBoss, won);

  return { coins, xp, points, foodDrop };
}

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
    const spdFactor =
      spdRoll < 0.35 ? 0.25 + randSeed(s + 7) * 0.3 : 0.65 + randSeed(s + 7) * 0.5;
    const baseSpd = Math.max(
      1,
      Math.round(
        (rStats.spd.min + (rStats.spd.max - rStats.spd.min) * spdFactor) *
          (1 + (worldNum - 1) * 0.1)
      )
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
      icon: tpl.icon || FALLBACK_DRAGON_ICON,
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

function formatEnemyRosterLines(roster = []) {
  return roster
    .map(
      (d, n) =>
        `${n + 1}. ${d.icon || FALLBACK_DRAGON_ICON} ${d.name} Lv.${d.level} | HP ${d.hp} | ATK ${d.atk} | DEF ${d.def} | SPD ${d.spd}`
    )
    .join('\n');
}

function getPlayerTeamRoster(user) {
  const dragons = Array.isArray(user?.dragons) ? user.dragons : [];
  const teamIds = Array.isArray(user?.team) ? user.team : [];
  let chosen =
    teamIds.length > 0
      ? dragons.filter((d) => teamIds.some((id) => Number(id) === Number(d.id)))
      : dragons.slice(0, 3);

  if (chosen.length === 0 && dragons.length > 0) {
    chosen = dragons.slice(0, 3);
  }

  return chosen.slice(0, 3).map((d) => {
    const sc = getScaledStats(d);
    return {
      id: d.id,
      name: d.name,
      level: Number(d.level || 1),
      hp: Math.max(20, sc.hp),
      atk: Math.max(10, sc.atk),
      def: Math.max(5, sc.def),
      spd: Math.max(5, sc.spd),
    };
  });
}

function simulateSpdBattle(playerTeam, enemyRoster) {
  const pUnits = playerTeam.map((u) => ({ ...u, side: 'player', curHp: u.hp }));
  const eUnits = enemyRoster.map((u) => ({ ...u, side: 'enemy', curHp: u.hp }));
  const allUnits = [...pUnits, ...eUnits].sort((a, b) => b.spd - a.spd);
  const rows = [];

  for (let round = 1; round <= 12; round += 1) {
    const aliveP = pUnits.filter((u) => u.curHp > 0);
    const aliveE = eUnits.filter((u) => u.curHp > 0);
    if (aliveP.length === 0 || aliveE.length === 0) break;

    for (const actor of allUnits) {
      if (actor.curHp <= 0) continue;
      const targets =
        actor.side === 'player'
          ? eUnits.filter((u) => u.curHp > 0)
          : pUnits.filter((u) => u.curHp > 0);
      if (targets.length === 0) break;

      const target = targets[0];
      const dmg = Math.max(10, Math.round(actor.atk * (100 / (100 + target.def * 0.6))));
      target.curHp = Math.max(0, target.curHp - dmg);

      if (actor.side === 'player' && rows.length < 3) {
        rows.push({ round: `Round ${round}`, actor: actor.name, dmg });
      }
    }
  }

  const pAlive = pUnits.some((u) => u.curHp > 0);
  const eAllDead = eUnits.every((u) => u.curHp <= 0);
  const pHpRatio =
    pUnits.reduce((s, u) => s + u.curHp, 0) / Math.max(1, pUnits.reduce((s, u) => s + u.hp, 0));
  const eHpRatio =
    eUnits.reduce((s, u) => s + u.curHp, 0) / Math.max(1, eUnits.reduce((s, u) => s + u.hp, 0));

  const won = pAlive && (eAllDead || pHpRatio >= eHpRatio);
  return { won, rows };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function buildBattleCardAttachment(card) {
  if (!CanvasLib || !card) return null;

  const width = 760;
  const height = 840;
  const canvas = CanvasLib.createCanvas(width, height);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#090b0f';
  ctx.fillRect(0, 0, width, height);

  ctx.font = 'bold 46px Sans';
  ctx.fillStyle = card.won ? '#2ecc71' : '#e74c3c';
  ctx.fillText(card.won ? 'VICTORY' : 'DEFEAT', 52, 82);

  const badgeText = card.isBoss ? 'BOSS BATTLE' : 'NPC BATTLE';
  ctx.font = 'bold 20px Sans';
  const badgeW = ctx.measureText(badgeText).width + 36;
  const badgeX = width - 52 - badgeW;
  roundRect(ctx, badgeX, 46, badgeW, 42, 21);
  ctx.fillStyle = card.won ? '#0f291e' : '#2b1215';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = card.won ? '#2ecc71' : '#e74c3c';
  ctx.stroke();
  ctx.fillStyle = card.won ? '#2ecc71' : '#ff6b6b';
  ctx.fillText(badgeText, badgeX + 18, 74);

  ctx.font = 'bold 30px Sans';
  ctx.fillStyle = '#f3f4f6';
  ctx.fillText('Battle Performance', 52, 160);

  const rows =
    card.rows.length > 0
      ? card.rows
      : [{ round: 'Round 1', actor: 'Dragon', dmg: 0 }];

  rows.forEach((r, idx) => {
    const y = 225 + idx * 62;
    ctx.font = '26px Sans';
    ctx.fillStyle = '#9ca3af';
    ctx.fillText(r.round, 52, y);

    ctx.font = 'bold 28px Sans';
    ctx.fillStyle = '#f9fafb';
    ctx.fillText(r.actor, 275, y);

    const dmgStr = `${r.dmg} DMG`;
    ctx.font = 'bold 28px Sans';
    ctx.fillStyle = card.won ? '#2ecc71' : '#f87171';
    const dmgW = ctx.measureText(dmgStr).width;
    ctx.fillText(dmgStr, width - 52 - dmgW, y);
  });

  ctx.strokeStyle = '#1f242d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(52, 435);
  ctx.lineTo(width - 52, 435);
  ctx.stroke();

  ctx.font = 'bold 30px Sans';
  ctx.fillStyle = '#f3f4f6';
  ctx.fillText('Battle Rewards', 52, 492);

  const foodVal = card.foodDrop ? `+${card.foodDrop.qty}` : '0';
  const foodSub = card.foodDrop ? card.foodDrop.name : 'No Food Drop';

  const cards = [
    { val: `+${card.coins}`, label: 'Dragon Coins', color: '#f59e0b', x: 52, y: 525 },
    { val: `+${card.xp}`, label: 'Dragon EXP', color: '#a855f7', x: 396, y: 525 },
    { val: foodVal, label: foodSub, color: '#22c55e', x: 52, y: 672 },
    { val: `+${card.points}`, label: 'Rank Points', color: '#fbbf24', x: 396, y: 672 },
  ];

  const boxW = 312;
  const boxH = 124;

  for (const b of cards) {
    roundRect(ctx, b.x, b.y, boxW, boxH, 16);
    ctx.fillStyle = '#141820';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#232936';
    ctx.stroke();

    ctx.font = 'bold 38px Sans';
    ctx.fillStyle = b.color;
    ctx.fillText(b.val, b.x + 24, b.y + 58);

    ctx.font = '21px Sans';
    ctx.fillStyle = '#9ca3af';
    ctx.fillText(b.label, b.x + 24, b.y + 98);
  }

  return new AttachmentBuilder(canvas.toBuffer('image/png'), { name: 'battle_card.png' });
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
  const done =
    defNpcs.size + defBosses.size + (worldObj.ultimateBoss && ultDone ? 1 : 0);
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

  return { defNpcs, nextNpc, allNpcs, defBosses, nextBoss, allBosses, ultDone, pct };
}

function getPrevWorldGate(user, worldNum) {
  if (worldNum <= 1) {
    return { unlocked: true, prevWorldNum: null, prevWorldName: null, prevPct: 100 };
  }
  const prevWorldNum = worldNum - 1;
  const prevWorldObj = WORLD_DATA[prevWorldNum] || WORLD_DATA[1];
  const prevProg = getProgress(user, prevWorldNum, prevWorldObj);
  return {
    unlocked: prevProg.pct >= 100,
    prevWorldNum,
    prevWorldName: prevWorldObj.name,
    prevPct: prevProg.pct,
  };
}

function isTargetUnlocked(target, st, prevGate, userDp, worldObj) {
  if (!target || !prevGate.unlocked || userDp < worldObj.reqDp) return false;
  if (target.kind === 'npc') {
    return target.idx <= st.nextNpc;
  }
  if (target.kind === 'boss') {
    return st.allNpcs && target.idx <= st.nextBoss;
  }
  if (target.kind === 'ult') {
    return st.allNpcs && st.allBosses;
  }
  return false;
}

function buildEmbed(
  worldNum,
  worldObj,
  st,
  prevGate,
  userDp,
  fileName,
  selectedTarget = null,
  rosterLines = '',
  battleCard = null
) {
  if (battleCard) {
    const cardEmbed = new EmbedBuilder()
      .setColor(battleCard.won ? 0x2ecc71 : 0xe74c3c)
      .setFooter({ text: `World ${worldNum} ${worldObj.name} • Progress: ${st.pct}%` });

    if (fileName) {
      cardEmbed.setImage(`attachment://${fileName}`);
    } else {
      const perfLines = battleCard.rows
        .map((r) => `${r.round} | ${r.actor} | ${r.dmg} DMG`)
        .join('\n');
      const foodText = battleCard.foodDrop
        ? `${battleCard.foodDrop.emoji} +${battleCard.foodDrop.qty} ${battleCard.foodDrop.name}`
        : 'None';
      cardEmbed
        .setTitle(`${battleCard.won ? 'VICTORY' : 'DEFEAT'} — ${battleCard.targetLabel}`)
        .setDescription(
          `**Battle Performance**\n${perfLines}\n\n` +
            `**Battle Rewards**\n` +
            `+${battleCard.coins} Dragon Coins | +${battleCard.xp} Dragon EXP | ` +
            `${foodText} | +${battleCard.points} Rank Points`
        );
    }
    return cardEmbed;
  }

  const ready = userDp >= worldObj.reqDp;
  const gateTag = !prevGate.unlocked
    ? `[Locked: World ${prevGate.prevWorldNum} is ${prevGate.prevPct}% / 100%]`
    : ready
      ? '[Ready]'
      : '[Locked]';

  const isNpcSelected = selectedTarget?.kind === 'npc';
  const isBossSelected =
    selectedTarget?.kind === 'boss' || selectedTarget?.kind === 'ult';

  const npcSection = isNpcSelected
    ? `**Selected NPC:** ${selectedTarget.label} (Higher SPD attacks first)\n${rosterLines}`
    : `**No Selected NPC**`;

  const bossUnlocked = isBossSelected
    ? isTargetUnlocked(selectedTarget, st, prevGate, userDp, worldObj)
    : true;
  const bossLockLine = isBossSelected && !bossUnlocked ? '\n🔒 **Locked**' : '';
  const bossRosterBlock = isBossSelected && rosterLines ? `\n${rosterLines}` : '';
  const bossPrefix =
    selectedTarget?.kind === 'ult' ? '**Selected Ultimate Boss:**' : '**Selected Boss:**';

  const bossSection = isBossSelected
    ? `${bossPrefix} ${selectedTarget.label} (Higher SPD attacks first)${bossRosterBlock}${bossLockLine}`
    : `**No Selected Boss**`;

  const embed = new EmbedBuilder()
    .setColor(worldObj.color)
    .setTitle(`World ${worldNum} ${worldObj.name}`)
    .setDescription(
      `${worldObj.description}\n\n` +
        `Required: **${fmtDp(worldObj.reqDp)}** | Your DP: **${fmtDp(userDp)}** ${gateTag}\n\n` +
        `${npcSection}\n\n` +
        `${bossSection}\n\n` +
        `**World Progression**\n` +
        `${st.pct}%`
    )
    .setFooter({ text: `World ${worldNum}/10 • Higher SPD attacks first` });

  if (fileName) embed.setImage(`attachment://${fileName}`);
  return embed;
}

function buildNpcSelectRow(worldObj, st, prevGate, userDp) {
  const lockedByPrev = !prevGate.unlocked;
  const lockedByDp = userDp < worldObj.reqDp;
  const disabled = lockedByPrev || lockedByDp;
  const placeholder = lockedByPrev
    ? `Locked: Need 100% in World ${prevGate.prevWorldNum} (${prevGate.prevPct}%)`
    : lockedByDp
      ? `Locked: Need ${fmtDp(worldObj.reqDp)}`
      : 'Select NPC';

  const menu = new StringSelectMenuBuilder()
    .setCustomId('j_pick_npc')
    .setPlaceholder(placeholder)
    .setDisabled(disabled);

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

function buildBossSelectRow(worldObj, st, prevGate, userDp) {
  const locked = !prevGate.unlocked || userDp < worldObj.reqDp || !st.allNpcs;
  const placeholder = !prevGate.unlocked
    ? `Locked: Need 100% in World ${prevGate.prevWorldNum} (${prevGate.prevPct}%)`
    : 'Select Boss (Defeat all NPCs & meet DP first)';

  const menu = new StringSelectMenuBuilder()
    .setCustomId('j_pick_boss')
    .setPlaceholder(placeholder)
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

function buildActionRow(worldNum, canFight) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('j_fight')
      .setLabel('Fight')
      .setStyle(ButtonStyle.Danger)
      .setDisabled(!canFight),
    new ButtonBuilder()
      .setCustomId('j_retreat')
      .setLabel('Retreat')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('j_prev')
      .setLabel('Prev World')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(worldNum <= 1),
    new ButtonBuilder()
      .setCustomId('j_next')
      .setLabel('Next World')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(worldNum >= 10)
  );
}

module.exports = {
  name: 'journey',
  aliases: ['j', 'realm', 'adventure', 'worlds'],
  description: 'Explore Worlds 1-10 with DP requirements, NPC/Boss select menus, and SPD battles',
  async execute(message, args) {
    const userId = message.author.id;
    let user = getUser(userId);
    const argNum = Number(args?.[0]);
    let worldNum =
      Number.isInteger(argNum) && argNum >= 1 && argNum <= 10
        ? argNum
        : Math.min(10, Math.max(1, Number(user?.world || 1)));

    if (Number(user?.world || 1) !== worldNum) {
      updateUser(userId, (u) => {
        u.world = worldNum;
        return u;
      });
    }

    let rosterLines = '';
    let selectedTarget = null;
    let battleCard = null;

    const render = () => {
      user = getUser(userId);
      const userDp = getUserRawDp(user);
      const worldObj = WORLD_DATA[worldNum] || WORLD_DATA[1];
      const st = getProgress(user, worldNum, worldObj);
      const prevGate = getPrevWorldGate(user, worldNum);

      if (!prevGate.unlocked) {
        selectedTarget = null;
        rosterLines = '';
      }

      const targetReady = isTargetUnlocked(selectedTarget, st, prevGate, userDp, worldObj);

      let att = null;
      let fileName = null;

      if (battleCard) {
        att = buildBattleCardAttachment(battleCard);
        fileName = att ? 'battle_card.png' : null;
      } else {
        att = getImage(worldObj.image);
        fileName = att?.attachment?.name || null;
      }

      const embed = buildEmbed(
        worldNum,
        worldObj,
        st,
        prevGate,
        userDp,
        fileName,
        selectedTarget,
        rosterLines,
        battleCard
      );

      return {
        embeds: [embed],
        components: [
          buildNpcSelectRow(worldObj, st, prevGate, userDp),
          buildBossSelectRow(worldObj, st, prevGate, userDp),
          buildActionRow(worldNum, Boolean(selectedTarget) && targetReady),
        ],
        files: att ? [att] : [],
      };
    };

    const msg = await message.channel.send(render());
    const collector = msg.createMessageComponentCollector({
      filter: (i) => i.user.id === userId,
      time: 120000,
    });

    collector.on('collect', async (i) => {
      try {
        if (!i.deferred && !i.replied) {
          await i.deferUpdate().catch(() => {});
        }

        user = getUser(userId);
        const userDp = getUserRawDp(user);
        const worldObj = WORLD_DATA[worldNum] || WORLD_DATA[1];
        const st = getProgress(user, worldNum, worldObj);
        const prevGate = getPrevWorldGate(user, worldNum);

        if (i.customId === 'j_pick_npc') {
          if (!prevGate.unlocked) {
            selectedTarget = null;
            rosterLines = '';
            battleCard = null;
            await i.editReply(render()).catch(() => {});
            await i
              .followUp({
                content: `Locked! Reach 100% progress in World ${prevGate.prevWorldNum} (${prevGate.prevPct}%) before fighting in World ${worldNum}.`,
                ephemeral: true,
              })
              .catch(() => {});
            return;
          }

          const idx = Number(String(i.values?.[0] || '').replace('npc_', ''));
          battleCard = null;
          selectedTarget = { kind: 'npc', idx, label: worldObj.npcs[idx] };
          const roster = makeRoster(worldNum, idx, false);
          rosterLines = formatEnemyRosterLines(roster);

          await i.editReply(render()).catch(() => {});
          if (idx > st.nextNpc) {
            await i
              .followUp({
                content: `Locked! Defeat ${worldObj.npcs[st.nextNpc]} first.`,
                ephemeral: true,
              })
              .catch(() => {});
          }
          return;
        }

        if (i.customId === 'j_pick_boss') {
          if (!prevGate.unlocked) {
            selectedTarget = null;
            rosterLines = '';
            battleCard = null;
            await i.editReply(render()).catch(() => {});
            await i
              .followUp({
                content: `Locked! Reach 100% progress in World ${prevGate.prevWorldNum} (${prevGate.prevPct}%) before fighting in World ${worldNum}.`,
                ephemeral: true,
              })
              .catch(() => {});
            return;
          }

          const val = String(i.values?.[0] || '');
          battleCard = null;

          if (val === 'boss_ult') {
            selectedTarget = { kind: 'ult', idx: 0, label: worldObj.ultimateBoss };
            const roster = makeRoster(worldNum, worldObj.bosses.length, true);
            rosterLines = formatEnemyRosterLines(roster);
            await i.editReply(render()).catch(() => {});
            if (!st.allNpcs) {
              await i
                .followUp({
                  content: `Locked! Defeat all ${worldObj.npcs.length} NPCs first.`,
                  ephemeral: true,
                })
                .catch(() => {});
            } else if (!st.allBosses) {
              await i
                .followUp({
                  content: 'Locked! Defeat all previous bosses first.',
                  ephemeral: true,
                })
                .catch(() => {});
            }
            return;
          }

          const bIdx = Number(val.replace('boss_', ''));
          selectedTarget = { kind: 'boss', idx: bIdx, label: worldObj.bosses[bIdx] };
          const roster = makeRoster(worldNum, bIdx, true);
          rosterLines = formatEnemyRosterLines(roster);
          await i.editReply(render()).catch(() => {});
          if (!st.allNpcs) {
            await i
              .followUp({
                content: `Locked! Defeat all ${worldObj.npcs.length} NPCs first.`,
                ephemeral: true,
              })
              .catch(() => {});
          } else if (bIdx > st.nextBoss) {
            await i
              .followUp({
                content: 'Locked! Defeat the previous boss first.',
                ephemeral: true,
              })
              .catch(() => {});
          }
          return;
        }

        if (i.customId === 'j_fight') {
          if (!prevGate.unlocked) {
            selectedTarget = null;
            rosterLines = '';
            await i.editReply(render()).catch(() => {});
            await i
              .followUp({
                content: `Locked! Reach 100% progress in World ${prevGate.prevWorldNum} (${prevGate.prevPct}%) before fighting in World ${worldNum}.`,
                ephemeral: true,
              })
              .catch(() => {});
            return;
          }
          if (!selectedTarget) {
            await i
              .followUp({ content: 'Select an NPC or Boss first.', ephemeral: true })
              .catch(() => {});
            return;
          }
          if (!isTargetUnlocked(selectedTarget, st, prevGate, userDp, worldObj)) {
            await i
              .followUp({ content: '🔒 This target is still locked!', ephemeral: true })
              .catch(() => {});
            return;
          }
          if (userDp < worldObj.reqDp) {
            await i
              .followUp({
                content: `Need ${fmtDp(worldObj.reqDp)} for World ${worldNum} (Your DP: ${fmtDp(userDp)}).`,
                ephemeral: true,
              })
              .catch(() => {});
            return;
          }

          const playerTeam = getPlayerTeamRoster(user);
          if (playerTeam.length === 0) {
            await i
              .followUp({ content: 'You have no dragons to fight with.', ephemeral: true })
              .catch(() => {});
            return;
          }

          const isBoss = selectedTarget.kind !== 'npc';
          const enemyRoster = makeRoster(
            worldNum,
            selectedTarget.kind === 'ult' ? worldObj.bosses.length : selectedTarget.idx,
            isBoss
          );
          const sim = simulateSpdBattle(playerTeam, enemyRoster);
          const rewards = rollBattleRewards(worldNum, isBoss, sim.won);

          updateUser(userId, (u) => {
            const nextU = u && typeof u === 'object' ? u : {};
            nextU.world = worldNum;
            nextU.coins = Number(nextU.coins || 0) + rewards.coins;

            if (rewards.foodDrop) {
              nextU.items = nextU.items && typeof nextU.items === 'object' ? nextU.items : {};
              const fKey = rewards.foodDrop.key;
              nextU.items[fKey] = Number(nextU.items[fKey] || 0) + rewards.foodDrop.qty;
            }

            nextU.journey = nextU.journey && typeof nextU.journey === 'object' ? nextU.journey : {};
            const key = String(worldNum);
            const curW =
              nextU.journey[key] && typeof nextU.journey[key] === 'object'
                ? { ...nextU.journey[key] }
                : { defeatedNpcs: [], defeatedBosses: [], ultimateDefeated: false };

            if (sim.won) {
              if (selectedTarget.kind === 'npc') {
                const set = new Set(Array.isArray(curW.defeatedNpcs) ? curW.defeatedNpcs : []);
                set.add(Number(selectedTarget.idx));
                curW.defeatedNpcs = Array.from(set).sort((a, b) => a - b);
              } else if (selectedTarget.kind === 'boss') {
                const set = new Set(Array.isArray(curW.defeatedBosses) ? curW.defeatedBosses : []);
                set.add(Number(selectedTarget.idx));
                curW.defeatedBosses = Array.from(set).sort((a, b) => a - b);
              } else if (selectedTarget.kind === 'ult') {
                curW.ultimateDefeated = true;
              }
            }

            nextU.journey[key] = curW;
            return nextU;
          });

          grantPlayerExp(userId, rewards.xp);
          if (rewards.points > 0) adjustUserPoints(userId, rewards.points);

          battleCard = {
            won: sim.won,
            isBoss,
            targetLabel: selectedTarget.label,
            rows: sim.rows,
            coins: rewards.coins,
            xp: rewards.xp,
            foodDrop: rewards.foodDrop,
            points: rewards.points,
          };
          selectedTarget = null;
          rosterLines = '';
          await i.editReply(render()).catch(() => {});
          return;
        }

        if (i.customId === 'j_retreat') {
          selectedTarget = null;
          rosterLines = '';
          battleCard = null;
          await i.editReply(render()).catch(() => {});
          return;
        }

        if (i.customId === 'j_prev') {
          worldNum = Math.max(1, worldNum - 1);
          updateUser(userId, (u) => {
            u.world = worldNum;
            return u;
          });
          selectedTarget = null;
          rosterLines = '';
          battleCard = null;
          await i.editReply(render()).catch(() => {});
          return;
        }

        if (i.customId === 'j_next') {
          worldNum = Math.min(10, worldNum + 1);
          updateUser(userId, (u) => {
            u.world = worldNum;
            return u;
          });
          selectedTarget = null;
          rosterLines = '';
          battleCard = null;
          await i.editReply(render()).catch(() => {});
        }
      } catch (err) {
        if (err?.code !== 10062) {
          console.error('Journey collector error:', err);
        }
      }
    });

    collector.on('end', () => {
      msg.edit({ components: [] }).catch(() => {});
    });
  },
};