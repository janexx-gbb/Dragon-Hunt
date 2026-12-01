const { EmbedBuilder, AttachmentBuilder } = require('discord.js');
const { getUser, getRankInfo, REBIRTH_ICON, EGG_ICON, computeDragonPowerValue } = require('../utils/database');
const { getScaledStats } = require('../data/dragons');

module.exports = {
  name: 'profile',
  aliases: ['p', 'me', 'stats'],
  description: 'View your cleaned-up user profile',
  async execute(message) {
    const targetUser = message.mentions.users.first() || message.author;
    const data = getUser(targetUser.id);
    const points = Number(data.points || 0);
    const rankInfo = getRankInfo(points);
    const leaderboardPos = getUserLeaderboardPosition(targetUser.id);

    // Kunin ang active dragon o ang unang dragon kung wala pang active
    const activeDragonId = data.activeDragonId;
    let activeDragon = data.dragons.find(d => d.id === activeDragonId);
    if (!activeDragon && data.dragons.length > 0) {
      activeDragon = data.dragons[0];
    }

    const badgesDisplay = (data.badges && data.badges.length > 0)
      ? data.badges.map(b => b.icon).join(' ')
      : '—';

    let embed = new EmbedBuilder()
      .setColor(rankInfo.color || 0x2b2d31)
      .setAuthor({
        name: `${targetUser.username}'s Profile`,
        iconURL: targetUser.displayAvatarURL(),
      })
      .setDescription('**USER DISCORD PROFILE**') // Header na nka-center sa description
      .setThumbnail(targetUser.displayAvatarURL({ size: 512 })) // Mas malaki ang thumbnail

    // Unang Column (User Data) at Ikalawang Column (Points Data)
    embed.addFields(
      {
        name: '\u200b', // Blank name para sa padding
        value: `**User:** ${targetUser.username}\n**DP:** ${data.totalDragonPower.toLocaleString()}\n**TD:** ${data.dragons.length}`,
        inline: true,
      },
      {
        name: '\u200b',
        value: `**Points:** ${points.toLocaleString()}\n**Ranking:** #${leaderboardPos}\n**Badges:** ${badgesDisplay}`,
        inline: true,
      },
    );

    // Divider Stats
    embed.addFields({ name: '\u200b', value: '===================== **STATS** =====================' });

    // Rank Info Section (Kaliwa) at Active Dragon Section (Kanan)
    const rebirthCount = Math.max(0, Math.min(5, Number(activeDragon?.rebirths || 0)));
    const rebirthStars = rebirthCount > 0 ? REBIRTH_ICON.repeat(rebirthCount) : '';
    const dragonLevel = activeDragon?.level || 1;

    // Kung may active dragon, ipakita ang stats nito
    if (activeDragon) {
      const dragonRarityInfo = RARITIES[activeDragon.rarity] || RARITIES.COMMON;

      embed.addFields(
        {
          name: `${activeDragon.rarity} — **${rankInfo.name}**`,
          value: `${rankInfo.icon}`, // Icon lang ang kailangan, pinalaki na natin via thumbnail
          inline: true,
        },
        {
          name: `${dragonRarityInfo.icon} — **${activeDragon.name}**`,
          value: `${activeDragon.icon}\n**Lvl.** ${dragonLevel}${rebirthStars}`,
          inline: true,
        },
      );
    } else {
      // Kung walang active dragon
      embed.addFields(
        {
          name: `**${rankInfo.name}**`,
          value: `${rankInfo.icon}`,
          inline: true,
        },
        {
          name: '**No Active Dragon**',
          value: 'Use `.dh` to find a dragon\nor `.team add <id>` to set one.',
          inline: true,
        },
      );
    }

    // Opsyonal: Maglagay ng attachment para sa Rank Icon kung gusto mong kasing laki ng Dragon Image
    // Pero dahil ginamit na natin ang User Avatar sa Thumbnail, okay na itong layout.

    await message.reply({ embeds: [embed] });
  },
};

// Helper function na wala sa orihinal na snippet pero kailangan para sa leaderboard position
function getUserLeaderboardPosition(userId) {
  const db = loadDB(); // Import galing sa database.js
  const entries = Object.entries(db).map(([id, raw]) => ({
    id,
    points: Math.max(0, Number(raw?.points || 0)),
    dp: Math.max(0, Number(raw?.totalDragonPower || 0)),
  }));

  entries.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    return b.dp - a.dp;
  });

  const idx = entries.findIndex((e) => e.id === String(userId));
  return idx === -1 ? Math.max(1, entries.length) : idx + 1;
}
