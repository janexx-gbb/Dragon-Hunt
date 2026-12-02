const fs = require('fs');
const path = require('path');
const { DateTime } = require('luxon');

const eventFilePath = path.join(__dirname, '../data/klauss_event.json');
const EVENT_COIN_ICON = '<a:Eventcoin:1577475721201324052>';
const EVENT_DURATION_DAYS = 25;
const PH_ZONE = 'Asia/Manila';

const BRACELETS = {
  common_bracelet: {
    id: 'common_bracelet',
    name: 'Common Bracelet',
    aliases: ['common bracelet', 'common'],
    icon: '<:Commonbracelet:1577475712024051873>',
    cost: 150,
    shinyBoostPct: 10,
    maxStatsChancePct: 0,
    lunarMutationChancePct: 0,
    description: 'Gives +10% Shiny Boost.',
  },
  blue_bracelet: {
    id: 'blue_bracelet',
    name: 'Blue Bracelet',
    aliases: ['blue bracelet', 'blue'],
    icon: '<:Bluebracelet:1577475706722459843>',
    cost: 300,
    shinyBoostPct: 20,
    maxStatsChancePct: 1,
    lunarMutationChancePct: 0,
    description: 'Gives +20% Shiny Boost & 1% Chance for Max Stats.',
  },
  green_bracelet: {
    id: 'green_bracelet',
    name: 'Green Bracelet',
    aliases: ['green bracelet', 'green'],
    icon: '<:Greenbracelet:1577475709318991912>',
    cost: 450,
    shinyBoostPct: 25,
    maxStatsChancePct: 3,
    lunarMutationChancePct: 0,
    description: 'Gives +25% Shiny Boost & 3% Chance for Max Stats.',
  },
  ruby_bracelet: {
    id: 'ruby_bracelet',
    name: 'Ruby Bracelet',
    aliases: ['ruby bracelet', 'ruby'],
    icon: '<:Rubybracelet:1577475714817589310>',
    cost: 650,
    shinyBoostPct: 30,
    maxStatsChancePct: 5,
    lunarMutationChancePct: 0,
    description: 'Gives +30% Shiny Boost & 5% Chance for Max Stats.',
  },
  lunar_bracelet: {
    id: 'lunar_bracelet',
    name: 'Lunar Bracelet',
    aliases: ['lunar bracelet', 'lunar'],
    icon: '<:LunarBracelet:1577476026492260475>',
    cost: 1000,
    shinyBoostPct: 50,
    maxStatsChancePct: 10,
    lunarMutationChancePct: 20,
    description: 'Gives +50% Shiny Boost, 10% Max Stats Chance & 20% Lunar Mutation (+15% all base stats).',
  },
};

const QUEST_POOL = [
  { key: 'hunt_3', label: 'Hunt dragons 3 times (`.dh`)', type: 'hunt', target: 3 },
  { key: 'hunt_6', label: 'Hunt dragons 6 times (`.dh`)', type: 'hunt', target: 6 },
  { key: 'hunt_10', label: 'Hunt dragons 10 times (`.dh`)', type: 'hunt', target: 10 },
  { key: 'hunt_15', label: 'Hunt dragons 15 times (`.dh`)', type: 'hunt', target: 15 },
  { key: 'catch_1', label: 'Seal/Catch 1 dragon', type: 'catch', target: 1 },
  { key: 'catch_3', label: 'Seal/Catch 3 dragons', type: 'catch', target: 3 },
  { key: 'catch_5', label: 'Seal/Catch 5 dragons', type: 'catch', target: 5 },
  { key: 'catch_8', label: 'Seal/Catch 8 dragons', type: 'catch', target: 8 },
  { key: 'battle_1', label: 'Win 1 player battle', type: 'battle_win', target: 1 },
  { key: 'battle_2', label: 'Win 2 player battles', type: 'battle_win', target: 2 },
  { key: 'battle_3', label: 'Win 3 player battles', type: 'battle_win', target: 3 },
  { key: 'battle_5', label: 'Win 5 player battles', type: 'battle_win', target: 5 },
  { key: 'chat_10', label: 'Send 10 chat messages', type: 'chat', target: 10 },
  { key: 'chat_20', label: 'Send 20 chat messages', type: 'chat', target: 20 },
  { key: 'chat_35', label: 'Send 35 chat messages', type: 'chat', target: 35 },
  { key: 'feed_2', label: 'Feed dragons 2 times', type: 'feed', target: 2 },
  { key: 'feed_5', label: 'Feed dragons 5 times', type: 'feed', target: 5 },
  { key: 'feed_8', label: 'Feed dragons 8 times', type: 'feed', target: 8 },
  { key: 'shop_1', label: 'Buy 1 item from Event Shop', type: 'event_buy', target: 1 },
  { key: 'shop_2', label: 'Buy 2 items from Event Shop', type: 'event_buy', target: 2 },
  { key: 'equip_1', label: 'Equip a bracelet with `.use`', type: 'equip_bracelet', target: 1 },
  { key: 'catch_rare_1', label: 'Seal a Rare or higher dragon', type: 'catch_high', target: 1 },
  { key: 'catch_rare_2', label: 'Seal 2 Rare or higher dragons', type: 'catch_high', target: 2 },
  { key: 'catch_epic_1', label: 'Seal an Epic or higher dragon', type: 'catch_epic', target: 1 },
  { key: 'catch_epic_2', label: 'Seal 2 Epic or higher dragons', type: 'catch_epic', target: 2 },
];

// Deterministic daily 9:00 AM PH Time reset key
function getCurrentQuestCycleKey(nowMs = Date.now()) {
  const phNow = DateTime.fromMillis(nowMs).setZone(PH_ZONE);
  const resetToday = phNow.set({ hour: 9, minute: 0, second: 0, millisecond: 0 });
  const effectiveDate = phNow < resetToday ? phNow.minus({ days: 1 }) : phNow;
  return effectiveDate.toFormat('yyyy-MM-dd');
}

function getNextResetTimestampMs(nowMs = Date.now()) {
  const phNow = DateTime.fromMillis(nowMs).setZone(PH_ZONE);
  const resetToday = phNow.set({ hour: 9, minute: 0, second: 0, millisecond: 0 });
  const nextReset = phNow < resetToday ? resetToday : resetToday.plus({ days: 1 });
  return nextReset.toMillis();
}

function seededRandom(seedStr) {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i += 1) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return function next() {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Unique quest set per user + per 9:00 AM PH cycle
function generateDailyQuestsForUser(cycleKey, userId) {
  const rng = seededRandom(`klauss_${cycleKey}_user_${String(userId)}`);
  const copy = [...QUEST_POOL];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }

  return copy.slice(0, 15).map((q, idx) => {
    const reward = Math.floor(50 + rng() * 26); // 50 - 75 Event Coins
    return {
      index: idx + 1,
      key: q.key,
      label: q.label,
      type: q.type,
      target: q.target,
      reward,
    };
  });
}

function createDefaultEventState(nowMs = Date.now()) {
  const cycleKey = getCurrentQuestCycleKey(nowMs);
  return {
    active: true,
    name: 'Klauss Xmas 2026',
    description:
      'Celebrate the Klauss Xmas 2026 event! Complete up to 15 daily quests (resetting daily at 9:00 AM PH Time) or win battles to earn Event Coins, hunt Klauss Baruda, and craft/equip Event Bracelets.',
    startedAt: nowMs,
    endsAt: nowMs + EVENT_DURATION_DAYS * 24 * 60 * 60 * 1000,
    questCycleKey: cycleKey,
    userQuestProgress: {}, // { [userId]: { cycleKey, quests: [...], progress: { [idx]: count }, claimed: { [idx]: true } } }
  };
}

function loadEventState() {
  const nowMs = Date.now();
  const dir = path.dirname(eventFilePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  let state = null;
  if (!fs.existsSync(eventFilePath)) {
    state = createDefaultEventState(nowMs);
    fs.writeFileSync(eventFilePath, JSON.stringify(state, null, 2));
    return state;
  }

  try {
    state = JSON.parse(fs.readFileSync(eventFilePath, 'utf8'));
  } catch {
    state = createDefaultEventState(nowMs);
  }

  if (!state || typeof state !== 'object') {
    state = createDefaultEventState(nowMs);
  }

  if (state.active && Number(state.endsAt || 0) > 0 && nowMs >= Number(state.endsAt)) {
    state.active = false;
  }

  const currentCycle = getCurrentQuestCycleKey(nowMs);
  if (state.questCycleKey !== currentCycle) {
    state.questCycleKey = currentCycle;
    state.userQuestProgress = {};
  }

  if (!state.userQuestProgress || typeof state.userQuestProgress !== 'object') {
    state.userQuestProgress = {};
  }

  fs.writeFileSync(eventFilePath, JSON.stringify(state, null, 2));
  return state;
}

function ensureUserQuestEntry(state, userId) {
  const uid = String(userId);
  const currentCycle = state.questCycleKey;
  let entry = state.userQuestProgress[uid];

  if (!entry || entry.cycleKey !== currentCycle || !Array.isArray(entry.quests) || entry.quests.length !== 15) {
    entry = {
      cycleKey: currentCycle,
      quests: generateDailyQuestsForUser(currentCycle, uid),
      progress: {},
      claimed: {},
    };
    state.userQuestProgress[uid] = entry;
  }

  return entry;
}

function saveEventState(state) {
  const dir = path.dirname(eventFilePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(eventFilePath, JSON.stringify(state, null, 2));
}

function isEventRunning() {
  const st = loadEventState();
  return Boolean(st.active && Number(st.endsAt || 0) > Date.now());
}

function setEventDurationFromNow(durationMs, reactivate = true) {
  const st = loadEventState();
  const now = Date.now();
  st.active = Boolean(reactivate);
  st.endsAt = now + Math.max(1000, Number(durationMs));
  if (!st.startedAt) st.startedAt = now;
  saveEventState(st);
  return st;
}

function addEventDuration(extraMs) {
  const st = loadEventState();
  const now = Date.now();
  const base = st.active && Number(st.endsAt || 0) > now ? Number(st.endsAt) : now;
  st.active = true;
  st.endsAt = base + Math.max(1000, Number(extraMs));
  saveEventState(st);
  return st;
}

function setEventActive(active) {
  const st = loadEventState();
  st.active = Boolean(active);
  if (active && (!st.endsAt || Number(st.endsAt) <= Date.now())) {
    st.endsAt = Date.now() + EVENT_DURATION_DAYS * 24 * 60 * 60 * 1000;
  }
  saveEventState(st);
  return st;
}

function getUserQuestsView(userId) {
  const st = loadEventState();
  const entry = ensureUserQuestEntry(st, userId);
  saveEventState(st);

  const quests = entry.quests.map((q) => {
    const current = Math.min(q.target, Number(entry.progress?.[q.index] || 0));
    const claimed = Boolean(entry.claimed?.[q.index]);
    const completed = current >= q.target;
    return {
      ...q,
      current,
      completed,
      claimed,
    };
  });

  return {
    eventRunning: Boolean(st.active && Number(st.endsAt || 0) > Date.now()),
    eventName: st.name,
    endsAt: st.endsAt,
    nextResetMs: getNextResetTimestampMs(Date.now()),
    quests,
  };
}

function recordQuestAction(userId, actionType, amount = 1) {
  const st = loadEventState();
  if (!st.active || Number(st.endsAt || 0) <= Date.now()) {
    return { newlyCompleted: [] };
  }

  const entry = ensureUserQuestEntry(st, userId);
  const newlyCompleted = [];

  for (const q of entry.quests || []) {
    if (q.type !== actionType) continue;
    if (entry.claimed[q.index]) continue;

    const prev = Number(entry.progress[q.index] || 0);
    if (prev >= q.target) continue;

    const nextVal = Math.min(q.target, prev + Math.max(1, Number(amount || 1)));
    entry.progress[q.index] = nextVal;

    if (nextVal >= q.target) {
      entry.claimed[q.index] = true;
      newlyCompleted.push(q);
    }
  }

  saveEventState(st);
  return { newlyCompleted };
}

function findBraceletByQuery(query) {
  const q = String(query || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!q) return null;

  for (const b of Object.values(BRACELETS)) {
    if (
      b.id.toLowerCase() === q ||
      b.id.replace(/_/g, ' ') === q ||
      b.name.toLowerCase() === q ||
      b.aliases.some((a) => a.toLowerCase() === q)
    ) {
      return b;
    }
  }

  for (const b of Object.values(BRACELETS)) {
    if (
      b.name.toLowerCase().includes(q) ||
      b.aliases.some((a) => a.toLowerCase().includes(q))
    ) {
      return b;
    }
  }

  return null;
}

function getBraceletConfig(braceletId) {
  if (!braceletId) return null;
  return BRACELETS[String(braceletId).toLowerCase()] || null;
}

module.exports = {
  EVENT_COIN_ICON,
  EVENT_DURATION_DAYS,
  PH_ZONE,
  BRACELETS,
  loadEventState,
  saveEventState,
  isEventRunning,
  setEventDurationFromNow,
  addEventDuration,
  setEventActive,
  getUserQuestsView,
  recordQuestAction,
  findBraceletByQuery,
  getBraceletConfig,
};
