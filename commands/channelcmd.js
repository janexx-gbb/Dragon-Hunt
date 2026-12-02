const { EmbedBuilder } = require('discord.js');
const {
  getGuildConfig,
  updateGuildConfig,
  canManageGuildCommands,
} = require('../utils/guild_controls');

function parseTargetChannel(message, rawToken) {
  const mentioned = message.mentions.channels.first();
  if (mentioned) return mentioned;
  const clean = String(rawToken || '').replace(/[<#>]/g, '').trim();
  if (/^\d{17,20}$/.test(clean) && message.guild) {
    return message.guild.channels.cache.get(clean) || null;
  }
  return message.channel;
}

module.exports = {
  name: 'channelcmd',
  aliases: ['cmdctrl', 'guildcmd'],
  description: 'Enable or disable commands/channels (Server Owner or Admin only)',
  async execute(message, args) {
    if (!message.guild) {
      await message.channel.send('This command only works inside a server.');
      return;
    }

    if (!canManageGuildCommands(message.member)) {
      await message.channel.send(
        'Only the **Server Owner** or members with **Administrator** can use this.'
      );
      return;
    }

    const sub = String(args?.[0] || '').toLowerCase();

    if (!sub || sub === 'status') {
      const cfg = getGuildConfig(message.guild.id);
      const chList =
        cfg.disabledChannels.length > 0
          ? cfg.disabledChannels.map((id) => `<#${id}>`).join(', ')
          : 'None';
      const gCmdList =
        cfg.disabledCommandsGlobal.length > 0
          ? cfg.disabledCommandsGlobal.map((c) => `\`${c}\``).join(', ')
          : 'None';

      const perChEntries = Object.entries(cfg.disabledCommandsByChannel)
        .filter(([, list]) => Array.isArray(list) && list.length > 0)
        .map(([cid, list]) => `<#${cid}>: ${list.map((c) => `\`${c}\``).join(', ')}`);

      const embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle('Server Command & Channel Controls')
        .setDescription(
          `• **Disable Channel:** \`.channelcmd disable [#channel]\`\n` +
            `• **Enable Channel:** \`.channelcmd enable [#channel]\`\n` +
            `• **Disable Command:** \`.channelcmd disablecmd <cmd> [#channel]\`\n` +
            `• **Enable Command:** \`.channelcmd enablecmd <cmd> [#channel]\``
        )
        .addFields(
          { name: 'Disabled Channels', value: chList, inline: false },
          { name: 'Disabled Commands (Server)', value: gCmdList, inline: true },
          {
            name: 'Disabled Commands (Channel)',
            value: perChEntries.length > 0 ? perChEntries.join('\n') : 'None',
            inline: true,
          }
        );

      await message.channel.send({ embeds: [embed] });
      return;
    }

    if (sub === 'disable' || sub === 'enable') {
      const targetCh = parseTargetChannel(message, args[1]);
      if (!targetCh) {
        await message.channel.send('Channel not found.');
        return;
      }

      const cid = String(targetCh.id);
      updateGuildConfig(message.guild.id, (cfg) => {
        const set = new Set(cfg.disabledChannels);
        if (sub === 'disable') set.add(cid);
        else set.delete(cid);
        cfg.disabledChannels = Array.from(set);
        return cfg;
      });

      const stateWord = sub === 'disable' ? 'disabled' : 'enabled';
      await message.channel.send(`Commands are now **${stateWord}** in <#${cid}>.`);
      return;
    }

    if (sub === 'disablecmd' || sub === 'enablecmd') {
      const cmdName = String(args[1] || '').replace(/^\./, '').toLowerCase();
      if (!cmdName) {
        await message.channel.send(
          `Usage: \`.channelcmd ${sub} <command_name> [#channel]\``
        );
        return;
      }

      const hasChannelArg =
        Boolean(message.mentions.channels.first()) ||
        /^<#?\d{17,20}>$/.test(String(args[2] || ''));

      if (hasChannelArg) {
        const targetCh = parseTargetChannel(message, args[2]);
        const cid = String(targetCh?.id || message.channel.id);

        updateGuildConfig(message.guild.id, (cfg) => {
          const curList = Array.isArray(cfg.disabledCommandsByChannel[cid])
            ? [...cfg.disabledCommandsByChannel[cid]]
            : [];
          const set = new Set(curList.map((c) => String(c).toLowerCase()));
          if (sub === 'disablecmd') set.add(cmdName);
          else set.delete(cmdName);
          cfg.disabledCommandsByChannel[cid] = Array.from(set);
          return cfg;
        });

        const verb = sub === 'disablecmd' ? 'Disabled' : 'Enabled';
        await message.channel.send(`${verb} \`${cmdName}\` in <#${cid}>.`);
        return;
      }

      updateGuildConfig(message.guild.id, (cfg) => {
        const set = new Set(cfg.disabledCommandsGlobal);
        if (sub === 'disablecmd') set.add(cmdName);
        else set.delete(cmdName);
        cfg.disabledCommandsGlobal = Array.from(set);
        return cfg;
      });

      const verb = sub === 'disablecmd' ? 'Disabled' : 'Enabled';
      await message.channel.send(`${verb} \`${cmdName}\` across this server.`);
      return;
    }

    await message.channel.send('Unknown subcommand. Use `.channelcmd status`.');
  },
};