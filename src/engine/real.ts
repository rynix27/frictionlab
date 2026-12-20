/** Real-data import: parse minute bars from a CSV, clean them, and build engine sessions.
 *  Prices and volumes are the user's real data. The quote spread and book depth are NOT in free
 *  minute data, so they are modelled from the real bars and disclosed (see buildData). */
import { NT, fnv } from './engine';
export interface RealDay {
  date: string;
  p: number[];
  vo: number[];
  hi: number;
  lo: number;
  cover: number;
}
export interface RealStats {
  rowsRead: number;
  rowsBad: number;
  dupes: number;
  daysFound: number;
  daysKept: number;
  dropped: { date: string; why: string }[];
  from: string;
  to: string;
  medVol: number;
  fillPct: number;
  endLabelled: boolean;
  spr: number;
  skipped: string[];
}
export interface RealOpts {
  part: number;
  spread: number | null;
  train: number;
}
export interface RealSet {
  id: string;
  sym: string;
  file: string;
  at: string;
  days: RealDay[];
  stats: RealStats;
  opts: RealOpts;
}
export const DEFAULT_OPTS: RealOpts = { part: 0.03, spread: null, train: 0.6 };
const FAIL = (m: string) => {
  throw new Error(m);
};
function cells(line: string, d: string) {
  const o: string[] = [];
  let c = '',
    q = false;
  for (const ch of line) {
    if (ch == '"') q = !q;
    else if (ch == d && !q) {
      o.push(c);
      c = '';
    } else c += ch;
  }
  o.push(c);
  return o.map(x => x.trim());
}
const num = (x: string) => {
  const v = parseFloat((x || '').replace(/,/g, ''));
  return Number.isFinite(v) ? v : NaN;
};
/** Returns {ymd:'YYYY-MM-DD', min: minutes after midnight IST} or null. Handles epoch, ISO(+offset), YYYYMMDD, DD-MM-YYYY, DD/MM/YYYY. */
export function parseStamp(dateS: string, timeS: string, tz: 'IST' | 'UTC') {
  const ist = (ms: number) => {
    const d = new Date(ms + 19800000);
    return { ymd: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes() };
  };
  const ds = dateS.trim(),
    ts = (timeS || '').trim();
  if (!ts && /^\d{10}(\.\d+)?$/.test(ds)) return ist(Math.round(parseFloat(ds) * 1000));
  if (!ts && /^\d{13}$/.test(ds)) return ist(+ds);
  let y = 0,
    mo = 0,
    d = 0,
    h = 0,
    mi = 0,
    off: number | null = null,
    m: RegExpMatchArray | null;
  if (
    (m = ds.match(
      /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2})(?::\d{2})?(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/,
    ))
  ) {
    y = +m[1];
    mo = +m[2];
    d = +m[3];
    if (m[4]) {
      h = +m[4];
      mi = +m[5];
    }
    if (m[6])
      off =
        m[6] == 'Z' ? 0 : (m[6][0] == '-' ? -1 : 1) * (+m[6].slice(1, 3) * 60 + +m[6].slice(-2));
  } else if ((m = ds.match(/^(\d{4})(\d{2})(\d{2})$/))) {
    y = +m[1];
    mo = +m[2];
    d = +m[3];
  } else if ((m = ds.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:[ T](\d{1,2}):(\d{2}))?$/))) {
    d = +m[1];
    mo = +m[2];
    y = +m[3];
    if (m[4]) {
      h = +m[4];
      mi = +m[5];
    }
  } else return null;
  if (ts) {
    const t = ts.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
    if (!t) return null;
    h = +t[1];
    mi = +t[2];
    if (t[3]) {
      const pm = t[3].toUpperCase() == 'PM';
      if (pm && h < 12) h += 12;
      if (!pm && h == 12) h = 0;
    }
  }
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  const base = Date.UTC(y, mo - 1, d, h, mi);
  if (off != null) return ist(base - off * 60000);
  if (tz == 'UTC') return ist(base);
  return {
    ymd: `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
    min: h * 60 + mi,
  };
}
/** Roll (1984) effective-spread estimate from serial covariance of 1-minute price changes (bid-ask bounce),
 *  median over days where defined, floored at one tick and capped at 25 bps. Free minute data has no quotes, so this is an ESTIMATE. */
export function rollSpread(days: { p: number[] }[]) {
  const per: number[] = [];
  let pm = 0,
    cnt = 0;
  for (const d of days) {
    const x = d.p,
      dp = x.slice(1).map((v, i) => v - x[i]),
      m = dp.reduce((a, b) => a + b, 0) / dp.length;
    let c = 0;
    for (let i = 1; i < dp.length; i++) c += (dp[i] - m) * (dp[i - 1] - m);
    c /= dp.length - 1;
    pm += x[Math.floor(x.length / 2)];
    cnt++;
    if (c < 0) per.push(((2 * Math.sqrt(-c)) / x[Math.floor(x.length / 2)]) * 1e4);
  }
  const tick = (0.05 / (pm / Math.max(1, cnt))) * 1e4;
  if (per.length < 3) return Math.max(3, tick);
  per.sort((a, b) => a - b);
  return Math.max(tick, Math.min(25, per[Math.floor(per.length / 2)]));
}
export function parseBars(text: string, file = 'data.csv', tz: 'IST' | 'UTC' = 'IST'): RealSet[] {
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) FAIL('The file is empty.');
  const dl = [',', '\t', ';', '|']
      .map(d => [d, lines[0].split(d).length] as const)
      .sort((a, b) => b[1] - a[1])[0][0],
    H = cells(lines[0], dl).map(x =>
      x
        .toLowerCase()
        .replace(/[^a-z_ ]/g, '')
        .trim(),
    );
  const at = (re: RegExp) => H.findIndex(h => re.test(h)),
    iS = at(/^(symbol|id|ticker|instrument|scrip|name|stock)$/),
    iDT = at(/^(datetime|timestamp|date_time|date time|dt)$/),
    iD = at(/^(date|day)$/),
    iT = at(/^(time|minute)$/),
    iO = at(/^(open|o)$/),
    iH = at(/^(high|h)$/),
    iL = at(/^(low|l)$/),
    iC = at(/^(close|c|ltp|price)$/),
    iV = at(/^(volume|vol|v|qty|quantity)$/);
  if (iC < 0)
    FAIL(
      'No "close" column found. Expected a header row such as: datetime,open,high,low,close,volume',
    );
  if (iDT < 0 && iD < 0) FAIL('No date or datetime column found.');
  let nS = 0,
    nU = 0;
  const g: Record<string, Map<string, Map<number, number[]>>> = {},
    RD: Record<string, number> = {},
    BD: Record<string, number> = {},
    DU: Record<string, number> = {};
  const base =
    file
      .replace(/\.[^.]+$/, '')
      .toUpperCase()
      .replace(/[^A-Z0-9&-]/g, '')
      .slice(0, 14) || 'DATA';
  for (let i = 1; i < lines.length; i++) {
    const c = cells(lines[i], dl),
      sy0 = iS >= 0 && c[iS] ? c[iS].toUpperCase() : base;
    RD[sy0] = (RD[sy0] || 0) + 1;
    const st = iDT >= 0 ? parseStamp(c[iDT], '', tz) : parseStamp(c[iD], iT >= 0 ? c[iT] : '', tz),
      cl = num(c[iC]);
    if (!st || !(cl > 0)) {
      BD[sy0] = (BD[sy0] || 0) + 1;
      continue;
    }
    const o = iO >= 0 ? num(c[iO]) : cl,
      h = iH >= 0 ? num(c[iH]) : cl,
      l = iL >= 0 ? num(c[iL]) : cl,
      v = iV >= 0 ? num(c[iV]) : 0;
    if (![o, h, l].every(x => x > 0)) {
      BD[sy0] = (BD[sy0] || 0) + 1;
      continue;
    }
    const sy = sy0,
      m = (g[sy] ??= new Map()).get(st.ymd) ?? new Map<number, number[]>();
    const vv = Number.isFinite(v) && v > 0 ? v : 0,
      pv = m.get(st.min);
    if (pv) DU[sy] = (DU[sy] || 0) + 1;
    m.set(
      st.min,
      pv
        ? [pv[0], Math.max(pv[1], h, o, cl), Math.min(pv[2], l, o, cl), cl, Math.max(pv[4], vv)]
        : [o, Math.max(h, o, cl), Math.min(l, o, cl), cl, vv],
    );
    nS++;
    if (st.min >= 225 && st.min <= 600) nU++;
    g[sy].set(st.ymd, m);
  }
  const out: RealSet[] = [],
    skipped: string[] = [];
  const utcLike = tz == 'IST' && nS > 0 && nU / nS > 0.8;
  for (const sy of Object.keys(g).slice(0, 8)) {
    const dm = g[sy],
      mins: number[] = [],
      maxs: number[] = [];
    for (const m of dm.values()) {
      const ks = [...m.keys()];
      if (ks.length > 30) {
        mins.push(Math.min(...ks));
        maxs.push(Math.max(...ks));
      }
    }
    const med = (a: number[]) =>
      a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : 0;
    const endL = med(maxs) >= 930 && med(mins) >= 556;
    const sh = endL ? 556 : 555,
      days: RealDay[] = [],
      dropped: { date: string; why: string }[] = [];
    let found = 0,
      filled = 0;
    for (const date of [...dm.keys()].sort()) {
      found++;
      const m = dm.get(date)!,
        idx = new Map<number, number[]>();
      for (const [k, r] of m) {
        const j = k - sh;
        if (j >= 0 && j < NT) idx.set(j, r);
      }
      const cover = idx.size / NT;
      if (cover < 0.7) {
        dropped.push({ date, why: `only ${idx.size} of ${NT} minutes` });
        continue;
      }
      const p: number[] = [],
        vo: number[] = [];
      let last = NaN,
        hi = 0,
        lo = 1e12;
      for (let j = 0; j < NT; j++) {
        const r = idx.get(j);
        if (r) {
          last = r[3];
          hi = Math.max(hi, r[1]);
          lo = Math.min(lo, r[2]);
          p.push(+r[3].toFixed(2));
          vo.push(Math.round(r[4]));
        } else {
          if (!Number.isFinite(last)) {
            const f = [...idx.keys()].sort((a, b) => a - b)[0];
            last = idx.get(f)![0];
          }
          p.push(+last.toFixed(2));
          vo.push(0);
        }
      }
      filled += NT - idx.size;
      days.push({ date, p, vo, hi, lo, cover });
    }
    if (days.length < 4) {
      skipped.push(
        `${sy}: only ${days.length} usable session(s); at least 4 are needed, each with 70%+ of the 375 market minutes (09:15–15:30 IST).${
          dropped.length
            ? ' Dropped: ' +
              dropped
                .slice(0, 3)
                .map(d => d.date + ' (' + d.why + ')')
                .join(', ') +
              '.'
            : ''
        }`,
      );
      continue;
    }
    const use = days.slice(-80),
      vols = use
        .flatMap(d => d.vo)
        .filter(x => x > 0)
        .sort((a, b) => a - b);
    const stats: RealStats = {
      rowsRead: RD[sy] || 0,
      rowsBad: BD[sy] || 0,
      dupes: DU[sy] || 0,
      daysFound: found,
      daysKept: use.length,
      dropped: dropped.filter(d => d.date),
      from: use[0].date,
      to: use[use.length - 1].date,
      medVol: vols[Math.floor(vols.length / 2)] || 0,
      fillPct: (100 * filled) / (Math.max(1, days.length) * NT),
      endLabelled: endL,
      spr: rollSpread(use),
      skipped,
    };
    out.push({
      id: fnv(sy + file + use[0].date + use.length),
      sym: sy,
      file,
      at: new Date().toISOString(),
      days: use,
      stats,
      opts: { ...DEFAULT_OPTS },
    });
  }
  if (!out.length)
    FAIL(
      (utcLike
        ? 'These timestamps look like UTC (most fall between 03:45 and 10:00, where NSE trading hours would be 09:15–15:30 IST): switch the timezone option to UTC. '
        : '') +
        (skipped.join(' ') || 'No usable instrument found in the file.') +
        (utcLike ? '' : ' If your timestamps are in UTC, switch the timezone option.'),
    );
  return out;
}
export function buildData(set: RealSet) {
  const bps = set.opts.spread ?? set.stats.spr,
    D: any = set.days.map(d => ({
      name: 'real',
      p: d.p,
      sp: d.p.map(p => Math.max(0.05, (p * bps) / 1e4)),
      dz: d.vo.map(v => Math.max(1, Math.round(v * set.opts.part))),
      vo: d.vo,
    }));
  D.hash = fnv(
    set.sym + set.days.map(d => d.date + d.p.join() + d.vo.join()).join('|') + bps + set.opts.part,
  );
  D.sym = { t: set.sym, n: set.sym + ' · your real data' };
  D.ntrain = Math.max(1, Math.min(D.length - 1, Math.round(D.length * set.opts.train)));
  D.labels = set.days.map(d => d.date);
  D.real = true;
  D.setId = set.id;
  D.opts = set.opts;
  return D;
}
