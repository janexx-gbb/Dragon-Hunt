const { EmbedBuilder } = require('discord.js');
const {
  getGuildConfig,
  updateGuildConfig,
  canManageGuildCommands,
} = require('../utils/guild_controls');

function parseTargetChannels(message, rawTokens = []) {
  const foundIds = new Set();

  if (message.mentions?.channels?.size > 0) {
    for (const [id] of message.mentions.channels) {
      foundIds.add(String(id));
    }
  }

  for (const token of rawTokens) {
    const clean = String(token || '').replace(/[<#>]/g, '').trim();
    if (/^\d{17,20}$/.test(clean) && message.guild?.channels?.cache?.has(clean)) {
      foundIds.add(clean);
    }
  }

  if (foundIds.size === 0 && rawTokens.length === 0 && message.channel?.id) {
    foundIds.add(String(message.channel.id));
  }

  return Array.from(foundIds);
}

function isChannelToken(token) {
  return /^<#?\d{17,20}>$/.test(String(token || '').trim());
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

    const member =
      message.member ||
      (await message.guild.members.fetch(message.author.id).catch(() => null));

    if (!canManageGuildCommands(member)) {
      await message.channel.send(
        'Only the **Server Owner** or **Administrator** can use this.'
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
          `• **Disable Channel(s):** \`.channelcmd disable [#ch1 #ch2 ...]\`\n` +
            `• **Enable Channel(s):** \`.channelcmd enable [#ch1 #ch2 ...]\`\n` +
            `• **Disable Cmd(s):** \`.channelcmd disablecmd <cmd...> [#ch...]\`\n` +
            `• **Enable Cmd(s):** \`.channelcmd enablecmd <cmd...> [#ch...]\``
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
      const channelIds = parseTargetChannels(message, args.slice(1));
      if (channelIds.length === 0) {
        await message.channel.send('No valid channels found.');
        return;
      }

      updateGuildConfig(message.guild.id, (cfg) => {
        const set = new Set(cfg.disabledChannels);
        for (const cid of channelIds) {
          if (sub === 'disable') set.add(cid);
          else set.delete(cid);
        }
        cfg.disabledChannels = Array.from(set);
        return cfg;
      });

      const stateWord = sub === 'disable' ? 'disabled' : 'enabled';
      const formattedList = channelIds.map((id) => `<#${id}>`).join(', ');
      await message.channel.send(`Commands are now **${stateWord}** in ${formattedList}.`);
      return;
    }

    if (sub === 'disablecmd' || sub === 'enablecmd') {
      const rest = args.slice(1);
      const cmdTokens = [];
      const chTokens = [];

      for (const token of rest) {
        if (isChannelToken(token)) {
          chTokens.push(token);
        } else {
          const cleanCmd = String(token || '').replace(/^\./, '').toLowerCase().trim();
          if (cleanCmd) cmdTokens.push(cleanCmd);
        }
      }

      if (cmdTokens.length === 0) {
        await message.channel.send(
          `Usage: \`.channelcmd ${sub} <cmd1> [cmd2...] [#ch1 #ch2...]\``
        );
        return;
      }

      const uniqueCmds = Array.from(new Set(cmdTokens));
      const formattedCmds = uniqueCmds.map((c) => `\`${c}\``).join(', ');
      const verb = sub === 'disablecmd' ? 'Disabled' : 'Enabled';

      if (chTokens.length > 0) {
        const channelIds = parseTargetChannels(message, chTokens);
        if (channelIds.length === 0) {
          await message.channel.send('No valid channels found.');
          return;
        }

        updateGuildConfig(message.guild.id, (cfg) => {
          for (const cid of channelIds) {
            const curList = Array.isArray(cfg.disabledCommandsByChannel[cid])
              ? [...cfg.disabledCommandsByChannel[cid]]
              : [];
            const set = new Set(curList.map((c) => String(c).toLowerCase()));
            for (const cmdName of uniqueCmds) {
              if (sub === 'disablecmd') set.add(cmdName);
              else set.delete(cmdName);
            }
            cfg.disabledCommandsByChannel[cid] = Array.from(set);
          }
          return cfg;
        });

        const formattedChs = channelIds.map((id) => `<#${id}>`).join(', ');
        await message.channel.send(`${verb} ${formattedCmds} in ${formattedChs}.`);
        return;
      }

      updateGuildConfig(message.guild.id, (cfg) => {
        const set = new Set(cfg.disabledCommandsGlobal);
        for (const cmdName of uniqueCmds) {
          if (sub === 'disablecmd') set.add(cmdName);
          else set.delete(cmdName);
        }
        cfg.disabledCommandsGlobal = Array.from(set);
        return cfg;
      });

      await message.channel.send(`${verb} ${formattedCmds} across this server.`);
      return;
    }

    await message.channel.send('Unknown subcommand. Use `.channelcmd status`.');
  },
};