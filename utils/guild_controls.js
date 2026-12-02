const fs = require('fs');
const path = require('path');
const { PermissionsBitField } = require('discord.js');

const cfgPath = path.join(__dirname, '../data/guild_controls.json');

function ensureDir() {
  const dir = path.dirname(cfgPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function loadGuildControls() {
  ensureDir();
  if (!fs.existsSync(cfgPath)) {
    fs.writeFileSync(cfgPath, JSON.stringify({}, null, 2));
    return {};
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveGuildControls(data) {
  ensureDir();
  fs.writeFileSync(cfgPath, JSON.stringify(data, null, 2));
}

function getGuildConfig(guildId) {
  const all = loadGuildControls();
  const gid = String(guildId || '');
  const raw = all[gid] && typeof all[gid] === 'object' ? all[gid] : {};

  return {
    disabledChannels: Array.isArray(raw.disabledChannels)
      ? raw.disabledChannels.map(String)
      : [],
    disabledCommandsByChannel:
      raw.disabledCommandsByChannel && typeof raw.disabledCommandsByChannel === 'object'
        ? raw.disabledCommandsByChannel
        : {},
    disabledCommandsGlobal: Array.isArray(raw.disabledCommandsGlobal)
      ? raw.disabledCommandsGlobal.map((c) => String(c).toLowerCase())
      : [],
  };
}

function updateGuildConfig(guildId, updater) {
  const all = loadGuildControls();
  const gid = String(guildId);
  const cur = getGuildConfig(gid);
  const next = typeof updater === 'function' ? updater(cur) : { ...cur, ...updater };
  all[gid] = next;
  saveGuildControls(all);
  return getGuildConfig(gid);
}

function canManageGuildCommands(member) {
  if (!member || !member.guild) return false;
  if (String(member.guild.ownerId) === String(member.id)) return true;
  return Boolean(member.permissions?.has(PermissionsBitField.Flags.Administrator));
}

function isCommandAllowedInGuildChannel(guildId, channelId, commandName) {
  if (!guildId) return { allowed: true };
  const cfg = getGuildConfig(guildId);
  const cid = String(channelId || '');
  const cmd = String(commandName || '').toLowerCase();

  if (cid && cfg.disabledChannels.includes(cid)) {
    return { allowed: false, reason: 'Commands are disabled in this channel.' };
  }

  if (cmd && cfg.disabledCommandsGlobal.includes(cmd)) {
    return { allowed: false, reason: `Command \`${cmd}\` is disabled in this server.` };
  }

  const chCmds = Array.isArray(cfg.disabledCommandsByChannel[cid])
    ? cfg.disabledCommandsByChannel[cid].map((c) => String(c).toLowerCase())
    : [];

  if (cmd && chCmds.includes(cmd)) {
    return {
      allowed: false,
      reason: `Command \`${cmd}\` is disabled in this channel.`,
    };
  }

  return { allowed: true };
}

module.exports = {
  loadGuildControls,
  saveGuildControls,
  getGuildConfig,
  updateGuildConfig,
  canManageGuildCommands,
  isCommandAllowedInGuildChannel,
};