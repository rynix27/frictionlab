import { describe, it, expect } from 'vitest';
import { parseBars, parseStamp, buildData, rollSpread } from './real';
import { train, sim, AS, NT, C0 } from './engine';
/** Test fixtures are small hand-built files that exercise the parser; they are never shipped as data. */
const hhmm = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}:00`;
function csv(
  opt: { labels?: 'end' | 'start'; partialDay?: number; dupDay?: number; days?: number } = {},
) {
  const rows = ['id,date,time,open,high,low,close,volume'],
    days = opt.days ?? 8,
    end = opt.labels !== 'start';
  for (const sym of ['AAA', 'BBB'])
    for (let d = 0; d < days; d++) {
      const date = `201507${String(6 + d).padStart(2, '0')}`,
        n = d === opt.partialDay ? 100 : NT;
      for (let i = 0; i < n; i++) {
        const px = 100 + (sym == 'BBB' ? 50 : 0) + Math.sin(i / 15) * 2 + d * 0.3,
          lab = 555 + i + (end ? 1 : 0);
        const line = `${sym},${date},${hhmm(lab)},${px.toFixed(2)},${(px + 0.2).toFixed(2)},${(px - 0.2).toFixed(2)},${(px + 0.05).toFixed(2)},${1000 + (i % 40) * 25}`;
        rows.push(line);
        if (d === opt.dupDay && i === 50) rows.push(line);
      }
    }
  return rows.join('\n');
}
describe('timestamps', () => {
  it('reads epoch, ISO with offsets, compact dates and day-first dates as IST', () => {
    expect(parseStamp('1436240760', '', 'IST')).toEqual({ ymd: '2015-07-07', min: 9 * 60 + 16 });
    expect(parseStamp('2015-07-07 09:16:00', '', 'IST')).toEqual({ ymd: '2015-07-07', min: 556 });
    expect(parseStamp('2015-07-07T09:16:00+05:30', '', 'UTC')).toEqual({
      ymd: '2015-07-07',
      min: 556,
    });
    expect(parseStamp('2015-07-07T03:46:00Z', '', 'IST')).toEqual({ ymd: '2015-07-07', min: 556 });
    expect(parseStamp('2015-07-07 03:46:00', '', 'UTC')).toEqual({ ymd: '2015-07-07', min: 556 });
    expect(parseStamp('20150707', '09:16:00', 'IST')).toEqual({ ymd: '2015-07-07', min: 556 });
    expect(parseStamp('07-07-2015', '9:16 AM', 'IST')).toEqual({ ymd: '2015-07-07', min: 556 });
    expect(parseStamp('garbage', '', 'IST')).toBeNull();
  });
});
describe('importer', () => {
  it('splits instruments, merges duplicate minutes, drops partial sessions and says so', () => {
    const r = parseBars(csv({ partialDay: 2, dupDay: 1 }), 'two.csv'),
      a = r.find(x => x.sym == 'AAA')!;
    expect(r.map(x => x.sym).sort()).toEqual(['AAA', 'BBB']);
    expect(a.stats.dupes).toBe(1);
    expect(a.stats.daysFound).toBe(8);
    expect(a.stats.daysKept).toBe(7);
    expect(a.stats.dropped[0].why).toMatch(/only 100 of 375/);
    expect(a.days.every(d => d.p.length == NT && d.vo.length == NT)).toBe(true);
  });
  it('detects whether bar stamps mark the end or the start of the bar and aligns 09:15 to index 0', () => {
    const e = parseBars(csv({ labels: 'end' }), 'e.csv')[0],
      s = parseBars(csv({ labels: 'start' }), 's.csv')[0];
    expect(e.stats.endLabelled).toBe(true);
    expect(s.stats.endLabelled).toBe(false);
    expect(e.days[0].p).toEqual(s.days[0].p);
  });
  it('fills quiet minutes forward with zero volume instead of inventing trades', () => {
    const t = csv()
        .split('\n')
        .filter((l, i) => i == 0 || !/,2015070[67],10:0[0-9]/.test(l)),
      r = parseBars(t.join('\n'), 'gap.csv')[0];
    const d = r.days[0];
    expect(d.vo.filter(v => v == 0).length).toBeGreaterThan(0);
    const z = d.vo.findIndex(v => v == 0);
    expect(d.p[z]).toBe(d.p[z - 1]);
  });
  it('explains clearly when a file cannot be used', () => {
    expect(() => parseBars('hello\nworld', 'x.csv')).toThrow(/close/);
    expect(() => parseBars('a,b\n1,2', 'x.csv')).toThrow();
    expect(() => parseBars(csv({ days: 3 }), 'few.csv')).toThrow(/at least 4/);
  });
  it('ignores unreadable rows and counts them', () => {
    const r = parseBars(
      csv() + '\nAAA,notadate,09:16:00,1,1,1,1,1\nAAA,20150710,09:16:00,x,x,x,x,x',
      'bad.csv',
    )[0];
    expect(r.stats.rowsBad).toBe(2);
  });
});
describe('real sessions in the engine', () => {
  const set = parseBars(csv({ days: 12 }), 'fx.csv')[0],
    D = buildData(set),
    M = train(D);
  it('builds engine sessions with a chronological train/unseen split', () => {
    expect(D.length).toBe(12);
    expect(D.ntrain).toBe(7);
    expect(D.labels[0] < D.labels[11]).toBe(true);
    expect(D[0].sp.every((x: number) => x >= 0.05)).toBe(true);
    expect(D[0].dz[10]).toBe(Math.max(1, Math.round(D[0].vo[10] * set.opts.part)));
  });
  it('the data hash changes when you change the liquidity or spread assumptions', () => {
    expect(buildData({ ...set, opts: { ...set.opts, part: 0.1 } }).hash).not.toBe(D.hash);
    expect(buildData({ ...set, opts: { ...set.opts, spread: 20 } }).hash).not.toBe(D.hash);
  });
  it('models train only on the training sessions', () =>
    expect(M.n).toBe(D.ntrain * (NT - 6 - 20)));
  it('keeps every ledger invariant on real-format sessions', () => {
    for (const s of ['ma', 'mr', 'ml', 'tree'])
      for (const a of ['fantasy', 'real', 'stress'])
        for (let d = 0; d < D.length; d++) {
          const r = sim(D, d, s, { qty: 400, th: 0.35, ot: 'mkt', m: M, flat: 1 }, AS[a]);
          expect(r.recon).toBeLessThan(0.01);
          expect(r.pos).toBe(0);
          expect(Number.isFinite(r.net)).toBe(true);
          expect(Math.abs(r.G.reduce((x: number, g: any) => x + g.a, 0) - r.net)).toBeLessThan(
            0.01,
          );
        }
  });
  it('Roll spread estimate grows with bid-ask bounce and never goes below one tick', () => {
    const mk = (b: number) => ({ p: Array.from({ length: 375 }, (_, i) => 100 + (i % 2 ? b : 0)) });
    expect(rollSpread([mk(0.3), mk(0.3), mk(0.3), mk(0.3)])).toBeGreaterThan(
      rollSpread([mk(0.05), mk(0.05), mk(0.05), mk(0.05)]),
    );
    expect(rollSpread([mk(0), mk(0), mk(0), mk(0)])).toBeGreaterThanOrEqual(
      (0.05 / 100) * 1e4 - 1e-9,
    );
  });
});

describe('importer: duplicates and UTC hint', () => {
  const mk = (off: number) => {
    const r = ['datetime,open,high,low,close,volume'];
    for (let d = 2; d <= 7; d++)
      for (let m = 0; m < 375; m++) {
        const x = 555 + m - off,
          t = `2024-03-0${d} ${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}:00`;
        r.push(`${t},100,101,99,100.5,1000`);
        if (m == 5 && d == 2) r.push(`${t},100,105,98,101,900`);
      }
    return r.join('\n');
  };
  it('merges duplicate minutes', () => {
    const s = parseBars(mk(0), 'x.csv', 'IST')[0];
    expect(s.stats.dupes).toBe(1);
    expect(s.days[0].hi).toBe(105);
    expect(s.days[0].lo).toBe(98);
  });
  it('suggests UTC when stamps look like UTC', () => {
    expect(() => parseBars(mk(330), 'x.csv', 'IST')).toThrow(/look like UTC/);
    expect(parseBars(mk(330), 'x.csv', 'UTC')[0].days.length).toBe(6);
  });
});
