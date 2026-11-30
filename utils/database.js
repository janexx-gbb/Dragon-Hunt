
const fs = require('fs');
const path = require('path');

const dbPath = path.join(__dirname, '../data/players.json');

function loadDB() {
  if (!fs.existsSync(dbPath)) {
    fs.writeFileSync(dbPath, JSON.stringify({}, null, 2));
  }
  try {
    return JSON.parse(fs.readFileSync(dbPath, 'utf8'));
  } catch {
    return {};
  }
}

function saveDB(data) {
  fs.writeFileSync(dbPath, JSON.stringify(data, null, 2));
}

function getUser(userId) {
  const db = loadDB();
  if (!db[userId]) {
    db[userId] = {
      coins: 200,
      dust: 0,
      exoticPity: 0,
      talismans: {
        common: 5,
        rare: 1,
        epic: 0,
        master: 0,
        exotic: 0,
      },
      items: {
        apple: 3,
        bread: 1,
        golden_apple: 0,
        rainbow_apple: 0,
      },
      dragons: [],
      team: [],
      nextDragonId: 1,
    };
    saveDB(db);
  } else {
    // Ensure new fields exist on older records
    db[userId].coins = db[userId].coins ?? 200;
    db[userId].dust = db[userId].dust ?? 0;
    db[userId].exoticPity = db[userId].exoticPity ?? 0;
    db[userId].talismans = {
      common: 0,
      rare: 0,
      epic: 0,
      master: 0,
      exotic: 0,
      ...(db[userId].talismans || {}),
    };
    db[userId].items = {
      apple: 0,
      bread: 0,
      golden_apple: 0,
      rainbow_apple: 0,
      ...(db[userId].items || {}),
    };
    db[userId].dragons = db[userId].dragons || [];
    db[userId].team = db[userId].team || [];
    db[userId].nextDragonId = db[userId].nextDragonId || 1;
  }
  return db[userId];
}

function updateUser(userId, updater) {
  const db = loadDB();
  const current = getUser(userId);
  db[userId] = typeof updater === 'function' ? updater(current) : { ...current, ...updater };
  saveDB(db);
  return db[userId];
}

function hasCaughtSpeciesBefore(user, speciesId) {
  return (user.dragons || []).some((d) => d.speciesId === speciesId);
}

function addDragonToUser(userId, species, baseStats, isShiny = false) {
  let createdDragon = null;
  let isFirstTime = false;

  updateUser(userId, (user) => {
    isFirstTime = !hasCaughtSpeciesBefore(user, species.id);
    const id = user.nextDragonId;
    createdDragon = {
      id,
      speciesId: species.id,
      name: species.name,
      icon: species.icon,
      rarity: species.rarity,
      shiny: Boolean(isShiny),
      rebirths: 0,
      level: 1,
      xp: 0,
      baseStats: { ...baseStats },
      caughtAt: new Date().toLocaleString('en-US', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    user.dragons.push(createdDragon);
    user.nextDragonId += 1;
    const coinReward = isFirstTime ? 150 : 75;
    user.coins += coinReward;
    return user;
  });

  return { dragon: createdDragon, isFirstTime, coinReward: isFirstTime ? 150 : 75 };
}

module.exports = {
  getUser,
  updateUser,
  hasCaughtSpeciesBefore,
  addDragonToUser,
};
