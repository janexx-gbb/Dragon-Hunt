
const CURRENCY_ICONS = {
  coins: '<:DragonCurrency:1576858787040731208>',
  dust: '<:Dust:1576860959094341703>',
  shiny: '✨',
  rebirthStar: '⭐',
  feed: '<:Feedicon:1576860339512025259>',
  stats: '<:Statsicon:1576860851045015643>',
};

const FOODS = {
  apple: {
    id: 'apple',
    name: 'Apple',
    icon: '<:Apple:1576864556146368522>',
    cost: 25,
    xpGain: 250,
    description: 'Restores energy and grants +250 Dragon XP.',
  },
  bread: {
    id: 'bread',
    name: 'Bread',
    icon: '<:Bread:1576864532180238397>',
    cost: 40,
    xpGain: 450,
    description: 'Filling loaf that grants +450 Dragon XP.',
  },
  golden_apple: {
    id: 'golden_apple',
    name: 'Golden Apple',
    icon: '<:GoldenApple:1576864584118308864>',
    cost: null,
    xpGain: 1200,
    description: 'Rare treasure fruit granting +1,200 Dragon XP.',
  },
  rainbow_apple: {
    id: 'rainbow_apple',
    name: 'Rainbow Apple',
    icon: '<a:RainbowApple:1576864621615255562>',
    cost: null,
    xpGain: 3500,
    description: 'Mythic treasure fruit granting +3,500 Dragon XP.',
  },
};

const TREASURES = [
  {
    id: 'golden_apple',
    name: 'Golden Apple',
    icon: '<:GoldenApple:1576864584118308864>',
    dropChance: 20,
    rewardType: 'item',
    itemId: 'golden_apple',
    amount: 1,
  },
  {
    id: 'dragon_coins_200',
    name: '200x Dragon Coins',
    icon: '<:DragonCurrency:1576858787040731208>',
    dropChance: 15.4,
    rewardType: 'coins',
    amount: 200,
  },
  {
    id: 'rainbow_apple',
    name: 'Rainbow Apple',
    icon: '<a:RainbowApple:1576864621615255562>',
    dropChance: 1,
    rewardType: 'item',
    itemId: 'rainbow_apple',
    amount: 1,
  },
];

function rollTreasureDrop() {
  const totalWeight = TREASURES.reduce((sum, t) => sum + t.dropChance, 0);
  let roll = Math.random() * totalWeight;

  for (const treasure of TREASURES) {
    if (roll < treasure.dropChance) return treasure;
    roll -= treasure.dropChance;
  }

  return TREASURES[0];
}

module.exports = { CURRENCY_ICONS, FOODS, TREASURES, rollTreasureDrop };

