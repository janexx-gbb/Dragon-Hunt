
const { DRAGONS, RARITIES, getScaledStats } = require('../data/dragons');

function buildNpcCombatant(spec) {
  const species = DRAGONS.find((d) => d.id === spec.speciesId) || DRAGONS[0];
  const rarityInfo = RARITIES[species.rarity] || RARITIES.COMMON;

  const baseStats = {
    hp: Math.round((rarityInfo.stats.hp.min + rarityInfo.stats.hp.max) / 2),
    atk: Math.round((rarityInfo.stats.atk.min + rarityInfo.stats.atk.max) / 2),
    def: Math.round((rarityInfo.stats.def.min + rarityInfo.stats.def.max) / 2),
    spd: Math.round((rarityInfo.stats.spd.min + rarityInfo.stats.spd.max) / 2),
  };

  const instance = {
    name: species.name,
    icon: species.icon,
    level: spec.level || 1,
    baseStats,
  };

  const scaled = getScaledStats(instance);
  return {
    name: species.name,
    icon: species.icon,
    level: instance.level,
    maxHp: scaled.hp,
    hp: scaled.hp,
    atk: scaled.atk,
    def: scaled.def,
    spd: scaled.spd,
  };
}

function buildPlayerCombatant(dragonInstance) {
  const scaled = getScaledStats(dragonInstance);
  return {
    id: dragonInstance.id,
    name: dragonInstance.name,
    icon: dragonInstance.icon,
    level: dragonInstance.level || 1,
    maxHp: scaled.hp,
    hp: scaled.hp,
    atk: scaled.atk,
    def: scaled.def,
    spd: scaled.spd,
  };
}

function simulateBattle(teamA, teamB) {
  const sideA = teamA.map((c) => ({ ...c }));
  const sideB = teamB.map((c) => ({ ...c }));
  const logs = [];
  let idxA = 0;
  let idxB = 0;
  let round = 1;

  while (idxA < sideA.length && idxB < sideB.length && round <= 40) {
    const a = sideA[idxA];
    const b = sideB[idxB];

    const firstIsA = a.spd >= b.spd;
    const order = firstIsA
      ? [
          { attacker: a, defender: b, side: 'A' },
          { attacker: b, defender: a, side: 'B' },
        ]
      : [
          { attacker: b, defender: a, side: 'B' },
          { attacker: a, defender: b, side: 'A' },
        ];

    for (const turn of order) {
      if (turn.attacker.hp <= 0 || turn.defender.hp <= 0) continue;

      const variance = 0.9 + Math.random() * 0.2;
      const rawDamage = turn.attacker.atk * variance - turn.defender.def * 0.45;
      const damage = Math.max(8, Math.round(rawDamage));
      turn.defender.hp = Math.max(0, turn.defender.hp - damage);

      if (turn.defender.hp === 0) {
        logs.push(
          `R${round}: ${turn.attacker.icon} **${turn.attacker.name}** dealt **${damage}** dmg and knocked out ${turn.defender.icon} **${turn.defender.name}**!`
        );
      }
    }

    if (sideA[idxA].hp === 0) idxA += 1;
    if (sideB[idxB].hp === 0) idxB += 1;
    round += 1;
  }

  const winner = idxA < sideA.length ? 'A' : 'B';
  return {
    winner,
    logs: logs.slice(0, 8),
    remainingA: sideA.filter((d) => d.hp > 0).length,
    remainingB: sideB.filter((d) => d.hp > 0).length,
  };
}

module.exports = { buildNpcCombatant, buildPlayerCombatant, simulateBattle };
