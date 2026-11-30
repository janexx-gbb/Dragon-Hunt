
const TALISMANS = {
  common: {
    id: 'common',
    name: 'Common Talisman',
    icon: '<:Ctalisman:1576904990453399593>',
    cost: 50,
    luckBoost: 2,
    baseSealChance: 0.55,
    description: '2x Luck Boost',
  },
  rare: {
    id: 'rare',
    name: 'Rare Talisman',
    icon: '<:Rtalisman:1576905038457081906>',
    cost: 150,
    luckBoost: 5,
    baseSealChance: 0.70,
    description: '5x Luck Boost',
  },
  epic: {
    id: 'epic',
    name: 'Epic Talisman',
    icon: '<:Etalisman:1576905730999586906>',
    cost: 350,
    luckBoost: 7,
    baseSealChance: 0.82,
    description: '7x Luck Boost',
  },
  master: {
    id: 'master',
    name: 'Master Talisman',
    icon: '<:Mtalisman:1576905735458263210>',
    cost: 650,
    luckBoost: 12,
    baseSealChance: 0.92,
    description: '12x Luck Boost',
  },
  exotic: {
    id: 'exotic',
    name: 'Exotic Talisman',
    icon: '<:EXtalisman:1576906601938550895>',
    cost: 1500,
    luckBoost: 25,
    baseSealChance: 0.99,
    description: '25x Luck Boost + 0/100 Pity for max base stats',
  },
};

const TALISMAN_ORDER = ['common', 'rare', 'epic', 'master', 'exotic'];

module.exports = { TALISMANS, TALISMAN_ORDER };
