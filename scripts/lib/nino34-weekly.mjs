/**
 * NOAA CPC's weekly Niño 3.4 anomaly, and the alignment of our own OISST box means onto it.
 *
 * `computeNino34FromRaw()` averages a single day of OISST v2.1 (0.25°) over the Niño 3.4 box. CPC's
 * weekly index is a week-centred mean from its own OISST analysis, and the two drift apart by a
 * few tenths of a degree (+0.2…+0.3 °C through Oct–Nov 2026). The weekly index is what NOAA
 * publishes, so a keyframe on a week CPC has already published takes CPC's value; newer frames
 * (the latest daily one, a week CPC has not reached yet) are shifted by the recent median gap.
 */

export const URL_WEEKLY = 'https://www.cpc.ncep.noaa.gov/data/indices/wksst9120.for';

const MONTH_ABBR = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/** How many of the newest matched weeks set the bias for frames CPC has not published. */
const BIAS_WEEKS = 8;

const round1 = v => Math.round(v * 10) / 10;
const round2 = v => Math.round(v * 100) / 100;

function median(arr) {
  const s = [...arr].sort((a, b) => a - b);
  const i = Math.floor(s.length / 2);
  return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2;
}

/** `wksst9120.for` → Map of the week's centre date (`2026-11-25`) → Niño 3.4 anomaly (°C). */
export function parseWeeklyNino34(text) {
  const out = new Map();
  for (const line of text.split('\n')) {
    const head = /^\s*(\d{1,2})([A-Z]{3})(\d{4})\s+(.*)$/.exec(line);
    if (!head) continue;
    const m = MONTH_ABBR.indexOf(head[2]) + 1;
    if (m === 0) continue;
    // SST and SSTA run together when the anomaly is negative ("20.6-0.1"), hence the match.
    const nums = head[4].match(/-?\d+\.\d+/g);
    if (!nums || nums.length < 6) continue;
    const iso = `${head[3]}-${String(m).padStart(2, '0')}-${String(Number(head[1])).padStart(2, '0')}`;
    out.set(iso, Number(nums[5]));
  }
  return out;
}

/**
 * @param dates     ISO dates of the observed keyframes, oldest first
 * @param raw       our own OISST Niño 3.4 for each date
 * @param weekly    parseWeeklyNino34() output, or null when CPC could not be reached
 * @param previous  the last run's aligned values by date and its bias, used when `weekly` is null
 * @returns aligned values, the bias applied to unmatched frames, and how many frames CPC set
 */
export function alignNino34(dates, raw, weekly, previous = { byDate: new Map(), bias: 0 }) {
  if (!weekly) {
    return {
      values: dates.map((d, i) => previous.byDate.get(d) ?? round1(raw[i] - previous.bias)),
      bias: previous.bias,
      matched: 0
    };
  }

  const diffs = [];
  dates.forEach((d, i) => {
    if (weekly.has(d)) diffs.push(raw[i] - weekly.get(d));
  });
  const bias = diffs.length >= 4 ? round2(median(diffs.slice(-BIAS_WEEKS))) : previous.bias;

  return {
    values: dates.map((d, i) => (weekly.has(d) ? weekly.get(d) : round1(raw[i] - bias))),
    bias,
    matched: diffs.length
  };
}
