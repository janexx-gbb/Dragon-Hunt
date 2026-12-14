// 55 suffixes starting from K (10^3) up to ZHNG (10^165)
const MONEY_SUFFIXES = [
  'K',       // 10^3
  'M',       // 10^6
  'B',       // 10^9
  'T',       // 10^12
  'Qd',      // 10^15
  'Qa',      // 10^18
  'Qi',      // 10^21
  'Sx',      // 10^24
  'Sp',      // 10^27
  'Oc',      // 10^30
  'No',      // 10^33
  'Dc',      // 10^36
  'Ud',      // 10^39
  'Udc',     // 10^42
  'Dd',      // 10^45
  'Ddc',     // 10^48
  'Td',      // 10^51
  'Ttd',     // 10^54
  'Qad',     // 10^57
  'Qid',     // 10^60
  'Sxd',     // 10^63
  'Spd',     // 10^66
  'Ocd',     // 10^69
  'Nod',     // 10^72
  'Vg',      // 10^75
  'Uvg',     // 10^78
  'Dvg',     // 10^81
  'Tvg',     // 10^84
  'Qavg',    // 10^87
  'Qivg',    // 10^90
  'Sxvg',    // 10^93
  'Spvg',    // 10^96
  'Ocvg',    // 10^99
  'Novg',    // 10^102
  'Qandg',   // 10^105
  'Qindg',   // 10^108
  'Sxvndg',  // 10^111
  'Spvndg',  // 10^114
  'Ocvndg',  // 10^117
  'Tg',      // 10^120
  'Utg',     // 10^123
  'Dtg',     // 10^126
  'Qag',     // 10^129
  'Qig',     // 10^132
  'Sg',      // 10^135
  'Stg',     // 10^138
  'Og',      // 10^141
  'Ng',      // 10^144
  'Nng',     // 10^147
  'Cng',     // 10^150
  'Cnvg',    // 10^153
  'Hcng',    // 10^156
  'TTG',     // 10^159
  'QTTG',    // 10^162
  'ZHNG',    // 10^165
];

const SUFFIX_EXPONENT_MAP = new Map(
  MONEY_SUFFIXES.map((sfx, idx) => [sfx.toLowerCase(), (idx + 1) * 3])
);

function toFiniteNumber(val) {
  if (typeof val === 'bigint') return Number(val);
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/**
 * Formats any non-negative number into K..ZHNG suffix notation.
 * Uses scientific/exponent math so values up to 1e165+ don't lose precision.
 */
function formatMoneySuffix(rawValue, decimals = 2) {
  const val = toFiniteNumber(rawValue);
  if (val <= 0) return '0';
  if (val < 1000) {
    return Math.floor(val).toLocaleString('en-US');
  }

  const exp10 = Math.floor(Math.log10(val));
  const tierIndex = Math.floor(exp10 / 3) - 1;

  if (tierIndex < 0) {
    return Math.floor(val).toLocaleString('en-US');
  }

  const maxIdx = MONEY_SUFFIXES.length - 1;
  const idx = Math.min(tierIndex, maxIdx);
  const suffixExp = (idx + 1) * 3;
  const scaled = val / Math.pow(10, suffixExp);

  let fixedStr = scaled.toFixed(decimals);
  fixedStr = fixedStr.replace(/\.?0+$/, '');
  return `${fixedStr}${MONEY_SUFFIXES[idx]}`;
}

function formatMpsSuffix(rawMps, decimals = 2) {
  return `${formatMoneySuffix(rawMps, decimals)}/s`;
}

/**
 * Parses strings like "2Dc", "1No", "100Utg", "500", "1.5K" into a JS number.
 */
function parseMoneyInput(input) {
  if (typeof input === 'number') {
    return Number.isFinite(input) && input >= 0 ? input : null;
  }
  const str = String(input || '').trim().replace(/,/g, '');
  if (!str) return null;

  const match = str.match(/^(\d+(?:\.\d+)?)([a-zA-Z]*)$/);
  if (!match) return null;

  const base = Number(match[1]);
  if (!Number.isFinite(base) || base < 0) return null;

  const sfx = match[2].toLowerCase();
  if (!sfx) return base;

  const exp = SUFFIX_EXPONENT_MAP.get(sfx);
  if (exp === undefined) return null;

  return base * Math.pow(10, exp);
}

module.exports = {
  MONEY_SUFFIXES,
  formatMoneySuffix,
  formatMpsSuffix,
  parseMoneyInput,
};