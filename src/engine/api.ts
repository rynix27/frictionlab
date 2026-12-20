import * as E from './engine';
import type { Cfg, Data, Model, Preset, Result, StratId } from './types';
export const NT: number = E.NT,
  C0: number = E.C0,
  VER: string = E.VER,
  SQ: number = E.SQ,
  fnv: (s: string) => string = E.fnv,
  RATES = E.RATES,
  SYMS = E.SYMS;
export const makeData = (
  seed: number,
  cust?: { vol: number; depth: number; spread: number } | null,
  sym = 0,
): Data => E.genData(seed, cust || undefined, sym) as Data;
export const fit = (D: Data): Model => E.train(D) as Model;
export const assume = (a: Preset, c: Cfg) =>
  a === 'custom' ? { sp: 1, slip: 1.5, lat: 1, liq: 1, ...c.custom, cost: 1 } : E.AS[a];
export const simulate = (D: Data, day: number, s: StratId, c: Cfg, a: Preset): Result =>
  E.sim(D, day, s, c, assume(a, c)) as Result;
export const waterfall = (
  D: Data,
  day: number,
  s: StratId,
  c: Cfg,
  a: Preset,
): { rows: [string, number][] } => E.wf(D, day, s, c, assume(a, c));
export const bookAt = (
  D: Data,
  day: number,
  t: number,
  a: Preset,
  c: Cfg,
): { asks: number[][]; bids: number[][] } => E.bookAt(D[day], t, assume(a, c));
export { parseBars, buildData, parseStamp, rollSpread, DEFAULT_OPTS } from './real';
export type { RealSet, RealOpts, RealStats } from './real';
export const dayLabel = (D: any, i: number) => (D.labels ? D.labels[i] : DAYS[i]);
export const DAYS = [
  'D1 calm',
  'D2 trending',
  'D3 choppy',
  'D4 calm',
  'D5 trending',
  'D6 volatile + thin',
  'D7 custom',
];
export const TRAIN = 4,
  STRATS: [StratId, string][] = [
    ['ma', 'Moving-average crossover'],
    ['mr', 'Mean reversion (z-score)'],
    ['ml', 'Logistic-regression ML'],
    ['tree', 'Decision-tree ML'],
    ['gbm', 'Gradient-boosted trees (ML)'],
    ['peek', 'Hindsight Hero (cheats)'],
  ];
/** Parameter sweep with a selection-bias check: pick the train winner, then look at the unseen sessions. */
export function sweep(D: Data, c: Cfg, FS = [3, 5, 8, 12], WS = [15, 20, 30, 45]) {
  const nt: number = (D as any).ntrain ?? TRAIN,
    cells = FS.flatMap(f =>
      WS.map(w => {
        const k = { ...c, fast: f, slow: w };
        let tr = 0,
          un = 0;
        for (let d = 0; d < D.length; d++) {
          const n = simulate(D, d, 'ma', k, 'real').net;
          d < nt ? (tr += n) : (un += n);
        }
        return { f, w, tr, un };
      }),
    );
  const best = [...cells].sort((a, b) => b.tr - a.tr)[0],
    rank = [...cells].sort((a, b) => b.un - a.un).findIndex(x => x === best) + 1;
  return { cells, best, rank, n: cells.length };
}
/** Same strategies, same unseen sessions, across all four fictional equities. */
export function arenaAll(
  sets: Data[],
  c: Cfg,
  strats: StratId[] = ['ma', 'mr', 'ml', 'tree', 'gbm'],
) {
  const rows: {
    s: StratId;
    p: Preset;
    tr: number;
    un: number;
    win: number;
    of: number;
    paper: number;
  }[] = [];
  const data = sets.map(D => ({ D, m: fit(D), nt: ((D as any).ntrain ?? TRAIN) as number }));
  for (const s of strats)
    for (const p of ['fantasy', 'real', 'stress'] as Preset[]) {
      let tr = 0,
        un = 0,
        win = 0,
        of = 0,
        paper = 0;
      for (const { D, m, nt } of data)
        for (let d = 0; d < D.length; d++) {
          const k = { ...c, m },
            n = simulate(D, d, s, k, p).net;
          if (d < nt) tr += n;
          else {
            un += n;
            of++;
            if (n > 0) win++;
            paper += simulate(D, d, s, k, 'fantasy').net;
          }
        }
      rows.push({ s, p, tr, un, win, of, paper });
    }
  return rows;
}
