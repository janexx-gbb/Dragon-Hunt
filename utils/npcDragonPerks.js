const {
  MAX_EQUIPPED_NPC_SLOTS_DEFAULT,
  MAX_EQUIPPED_NPC_SLOTS_CAP,
} = require('./database');
const { NPC_TRAITS, getTraitByQuery } = require('../data/npcs');

const RARITY_SCALE = {
  COMMON: 1,
  RARE: 1.25,
  EPIC: 1.5,
  LEGENDARY: 2,
  MYTHIC: 2.75,
  GOD: 4,
  EVENT: 2.5,
};

function getEquippedNpcsForUser(user) {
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

function getDragonNpcModifiers(user, dragon = {}) {
  const equipped = getEquippedNpcsForUser(user);
  const rarityKey = String(dragon?.rarity || 'COMMON').toUpperCase();
  const rarityFactor = RARITY_SCALE[rarityKey] || 1;
  const isGod = rarityKey === 'GOD';

  let hpPct = 0;
  let dmgPct = 0;
  let defPct = 0;
  let allStatsPct = 0;
  let dodgePct = 0;
  let reviveChancePct = 0;
  let critChancePct = 0;
  let godHuntSpawnChancePct = 0;
  let maxLevelHuntChancePct = 0;
  let shinyDragonBoostPct = 0;
  let dnaTraitRollChancePct = 0;

  for (const npc of equipped) {
    const baseId = String(npc.baseSpeciesId || npc.speciesId || '').toLowerCase();
    const perks = npc.perks && typeof npc.perks === 'object' ? npc.perks : {};
    const traitObj = getTraitByQuery(npc.traitId) || NPC_TRAITS[0];

    if (traitObj) {
      hpPct += Number(traitObj.hpPct || 0);
      dmgPct += Number(traitObj.dmgPct || 0);
      defPct += Number(traitObj.defPct || 0);
      dodgePct += Number(traitObj.dodgePct || 0);
    }

    if (baseId === 'kazelor_sivux' && isGod) {
      allStatsPct += Number(perks.godAllStatsPct || 10) * rarityFactor;
    }
    if (baseId === 'veruu_phlanax') {
      defPct += Number(perks.allDragonsDefPct || 40);
    }
    if (baseId === 'emperial_knight') {
      reviveChancePct += Number(perks.reviveChancePct || 30);
    }
    if (baseId === 'draxonids_envy') {
      hpPct += Number(perks.allDragonsHpPct || 100);
      dmgPct += Number(perks.allDragonsDmgPct || 40);
    }
    if (baseId === 'kulto_sepibin') {
      allStatsPct += Number(perks.allDragonsAllStatsPct || 50) * rarityFactor;
    }
    if (baseId === 'legion_warrior') {
      dmgPct += Number(perks.allDragonsDmgPct || 100);
      defPct += Number(perks.allDragonsDefPct || 50);
      dnaTraitRollChancePct += Number(perks.dnaTraitRollChancePct || 20);
    }
    if (baseId === 'devoir_xigris') {
      allStatsPct += Number(perks.allDragonsAllStatsPct || 150) * rarityFactor;
    }
    if (baseId === 'dexoxyz_brixy') {
      godHuntSpawnChancePct += Number(perks.godHuntSpawnChancePct || 50);
      shinyDragonBoostPct += Number(perks.shinyDragonBoostPct || 15);
    }
    if (baseId === 'fire_spirit') {
      maxLevelHuntChancePct += Number(perks.maxLevelHuntChancePct || 20);
      dodgePct += Number(perks.battleDodgePct || 40);
    }
    if (baseId === 'galaxian_emperor' && isGod) {
      allStatsPct += Number(perks.godAllStatsPct || 200) * rarityFactor;
    }
    if (baseId === 'dragon_mez') {
      allStatsPct += Number(perks.rarityScaledAllStatsPct || 400) * rarityFactor;
      hpPct += Number(perks.bloodFireHpPct || 1000) * rarityFactor;
      critChancePct += Number(perks.critChancePct || 20);
      dodgePct += Number(perks.duelDodgePct || 50);
    }
  }

  return {
    hpMult: 1 + (hpPct + allStatsPct) / 100,
    atkMult: 1 + (dmgPct + allStatsPct) / 100,
    defMult: 1 + (defPct + allStatsPct) / 100,
    dodgePct: Math.min(90, dodgePct),
    reviveChancePct: Math.min(90, reviveChancePct),
    critChancePct: Math.min(95, critChancePct),
    godHuntSpawnChancePct: Math.min(95, godHuntSpawnChancePct),
    maxLevelHuntChancePct: Math.min(95, maxLevelHuntChancePct),
    shinyDragonBoostPct,
    dnaTraitRollChancePct,
  };
}

module.exports = {
  getEquippedNpcsForUser,
  getDragonNpcModifiers,
};