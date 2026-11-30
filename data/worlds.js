const WORLDS = [
  {
    id: 1,
    name: 'Emberfall Valley',
    winsRequired: 3,
    description: 'Scorched lowlands patrolled by apprentice tamers and wild hatchlings.',
    npcs: [
      {
        name: 'Tamer Kael',
        rewardCoins: 90,
        rewardXp: 150,
        team: [
          { speciesId: 'maiden', level: 2 },
          { speciesId: 'infernix', level: 3 },
        ],
      },
      {
        name: 'Scout Vesper',
        rewardCoins: 120,
        rewardXp: 200,
        team: [
          { speciesId: 'infernix', level: 4 },
          { speciesId: 'ash_malamar', level: 4 },
        ],
      },
    ],
    boss: {
      name: 'Warden Pyros',
      rewardCoins: 350,
      rewardDust: 75,
      rewardXp: 450,
      team: [
        { speciesId: 'infernix', level: 7 },
        { speciesId: 'ash_malamar', level: 8 },
        { speciesId: 'archangel', level: 8 },
      ],
    },
  },
  {
    id: 2,
    name: 'Eclipse Spire',
    winsRequired: 4,
    description: 'Twilight ruins where shadow drakes and celestial guardians clash.',
    npcs: [
      {
        name: 'Acolyte Nyx',
        rewardCoins: 180,
        rewardXp: 320,
        team: [
          { speciesId: 'eclipsor', level: 10 },
          { speciesId: 'archangel', level: 11 },
        ],
      },
      {
        name: 'Knight Solon',
        rewardCoins: 230,
        rewardXp: 400,
        team: [
          { speciesId: 'archangel', level: 13 },
          { speciesId: 'omniversal_drakoth', level: 13 },
        ],
      },
    ],
    boss: {
      name: 'High Oracle Seraphis',
      rewardCoins: 700,
      rewardDust: 150,
      rewardXp: 900,
      team: [
        { speciesId: 'eclipsor', level: 16 },
        { speciesId: 'omniversal_drakoth', level: 17 },
        { speciesId: 'omniversal_dreadwrym', level: 18 },
      ],
    },
  },
  {
    id: 3,
    name: 'Omniversal Sanctum',
    winsRequired: 5,
    description: 'The apex astral citadel ruled by Mythical Grandmasters.',
    npcs: [
      {
        name: 'Sanctum Keeper',
        rewardCoins: 380,
        rewardXp: 650,
        team: [
          { speciesId: 'omniversal_drakoth', level: 22 },
          { speciesId: 'omniversal_dreadwrym', level: 24 },
          { speciesId: 'master_karma', level: 24 },
        ],
      },
    ],
    boss: {
      name: 'Grandmaster Leonith',
      rewardCoins: 1500,
      rewardDust: 300,
      rewardXp: 2000,
      team: [
        { speciesId: 'omniversal_dreadwrym', level: 30 },
        { speciesId: 'master_karma', level: 33 },
        { speciesId: 'master_leonith', level: 35 },
      ],
    },
  },
];

module.exports = { WORLDS };
