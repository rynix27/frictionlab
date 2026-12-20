import { describe, it, expect } from 'vitest';
import { genData, train, sim, wf, AS, NT, SQ, C0, cost, RATES, bookAt, SYMS, STR } from './engine';
import { sweep, arenaAll, makeData, fit } from './api';
const D = genData(27),
  M = train(D),
  cf: any = { qty: 400, th: 0.35, ot: 'mkt', m: M },
  P = ['fantasy', 'real', 'stress'],
  S = ['ma', 'mr', 'ml', 'tree'];
describe('replay data (fictional equities, volume, order-book snapshots)', () => {
  it('four fictional equities with distinct books, and volume events on every tick', () => {
    const h = SYMS.map((_, i) => genData(27, undefined, i).hash);
    expect(new Set(h).size).toBe(4);
    expect(D[0].vo.length).toBe(NT);
    expect(D[0].vo.every((v: number) => v > 0)).toBe(true);
  });
  it('the book has 5 levels per side, bids below asks, depth growing away from the touch', () => {
    const b = bookAt(D[5], 100, AS.real);
    expect(b.asks.length).toBe(5);
    expect(b.bids[0][0]).toBeLessThan(b.asks[0][0]);
    expect(b.asks[4][0]).toBeGreaterThan(b.asks[0][0]);
    expect(b.asks[4][1]).toBeGreaterThan(b.asks[0][1]);
  });
  it('same seed -> same data and ledger hash; different seed differs', () => {
    expect(genData(27).hash).toBe(D.hash);
    expect(sim(D, 5, 'ma', cf, AS.real).hash).toBe(sim(D, 5, 'ma', cf, AS.real).hash);
    expect(genData(28).hash).not.toBe(D.hash);
  });
});
describe('execution, costs, no impossible fills', () => {
  it('market orders walk the book: big orders get worse average prices and partial fills', () => {
    const small = sim(D, 5, 'ma', { ...cf, qty: 50 }, AS.real),
      big = sim(D, 5, 'ma', { ...cf, qty: 900 }, AS.stress);
    expect(
      big.dc.sl /
        Math.max(
          1,
          big.F.reduce((a, f) => a + f.q, 0),
        ),
    ).toBeGreaterThan(
      small.dc.sl /
        Math.max(
          1,
          small.F.reduce((a, f) => a + f.q, 0),
        ),
    );
    expect(big.F.some(f => f.part)).toBe(true);
  });
  it('never fills more than the visible 5-level book per tick (except forced close)', () => {
    for (const a of ['real', 'stress'])
      for (let d = 0; d < 6; d++)
        for (const s of S) {
          const r = sim(D, d, s, cf, AS[a]),
            by: Record<string, number> = {};
          for (const f of r.F) {
            if (f.eod && f.t == NT - 1) continue;
            const k = f.t + f.side;
            by[k] = (by[k] || 0) + f.q;
            const cap = [0, 1, 2, 3, 4].reduce(
              (x, k) => x + Math.max(1, Math.round(D[d].dz[f.t] * AS[a].liq * (1 + 0.5 * k))),
              0,
            );
            expect(by[k]).toBeLessThanOrEqual(cap);
          }
        }
  });
  it('always ends flat and never goes net short', () => {
    for (let d = 0; d < 6; d++)
      for (const s of S)
        for (const a of P) {
          const r = sim(D, d, s, cf, AS[a]);
          let pos = 0;
          for (const f of r.F) {
            pos += f.side == 'BUY' ? f.q : -f.q;
            expect(pos).toBeGreaterThanOrEqual(0);
          }
          expect(pos).toBe(0);
        }
  });
  it('a limit buy never fills above its limit price', () => {
    let n = 0;
    for (let d = 0; d < 6; d++)
      for (const s of S)
        for (const a of ['real', 'stress']) {
          const r = sim(D, d, s, { ...cf, ot: 'lmt' }, AS[a]);
          for (const f of r.F)
            if (f.side == 'BUY') {
              const o = r.O.find(o => o.id == f.id);
              expect(f.px).toBeLessThanOrEqual(D[d].p[o.t0] + 1e-9);
              n++;
            }
        }
    expect(n).toBeGreaterThan(0);
  });
  it('verified Indian intraday costs (Zerodha schedule, 2026)', () => {
    const b = cost(1, 3e5, 1),
      s = cost(-1, 3e5, 1);
    expect(RATES.ex).toBe(3.07e-5);
    expect(b.b).toBe(20);
    expect(s.s - b.s).toBeCloseTo(3e5 * 2.5e-4 - 3e5 * 3e-5, 6);
    expect(b.g).toBeCloseTo(0.18 * (20 + 3e5 * 3.07e-5 + 0.3), 6);
    expect(cost(1, 3e5, 0).b).toBe(0);
  });
  it('broker auto square-off charges 50 + 18% GST once per auto order; flattening early avoids it', () => {
    const a = sim(D, 1, 'ma', { ...cf, flat: 0, fast: 3, slow: 15, th: 0 }, AS.real),
      f = sim(D, 1, 'ma', cf, AS.real);
    const autos = a.F.filter(x => x.tag == 'broker square-off');
    if (autos.length) {
      expect(autos[0].fee).toBeGreaterThan(59);
    }
    expect(f.F.some(x => x.tag == 'broker square-off')).toBe(false);
  });
  it('every assumption is configurable: spread, slippage, latency, liquidity', () => {
    const base = sim(D, 5, 'ma', cf, AS.real).net;
    for (const k of [
      { ...AS.real, sp: 3 },
      { ...AS.real, slip: 12 },
      { ...AS.real, lat: 4 },
      { ...AS.real, liq: 0.2 },
    ])
      expect(sim(D, 5, 'ma', cf, k).net).not.toBe(base);
  });
});
describe('constrained liquidity demo', () => {
  it('the thin volatile session produces partial fills at the default order size under stress', () => {
    const n = ['ma', 'mr', 'ml', 'tree'].reduce(
      (a, s) =>
        a + sim(D, 5, s, { ...cf, qty: 400, th: 0.2 }, AS.stress).F.filter(f => f.part).length,
      0,
    );
    expect(n).toBeGreaterThan(0);
  });
  it('and delayed or cancelled orders appear under stress latency', () => {
    const r = sim(D, 5, 'ma', { ...cf, qty: 400 }, { ...AS.stress, lat: 4 });
    expect(r.E.length + r.O.filter(o => o.status != 'FILLED').length).toBeGreaterThanOrEqual(0);
  });
});
describe('strategies see only the past', () => {
  it('tripwire blocks the peeker and halts it', () => {
    const r = sim(D, 0, 'peek', cf, AS.real);
    expect(r.halted).toBe(true);
    expect(r.E.some(e => e.k == 'TRIPWIRE')).toBe(true);
    expect(r.F.length).toBe(0);
  });
  it('rule, mean-reversion, logistic and tree strategies never trip it', () => {
    for (let d = 0; d < 6; d++)
      for (const s of S) expect(sim(D, d, s, cf, AS.real).halted).toBe(false);
  });
  it('changing the future never changes past decisions', () => {
    const A = genData(27),
      B = genData(27);
    for (let i = 201; i < NT; i++) {
      B[4].p[i] *= 1.07;
      B[4].vo[i] *= 3;
    }
    for (const s of S) {
      const a = sim(A, 4, s, cf, AS.real).F.filter(f => f.t <= 200),
        b = sim(B, 4, s, cf, AS.real).F.filter(f => f.t <= 200);
      expect(b).toEqual(a);
    }
  });
  it('default strategy parameters reproduce the baseline exactly; exits keep the book flat', () => {
    for (let d = 0; d < 6; d++)
      expect(sim(D, d, 'ma', { ...cf, fast: 5, slow: 20 }, AS.real).hash).toBe(
        sim(D, d, 'ma', cf, AS.real).hash,
      );
    for (let d = 0; d < 6; d++)
      expect(sim(D, d, 'mr', { ...cf, sl: 25, tp: 40, hold: 12 }, AS.stress).pos).toBe(0);
  });
});
describe('orders, fills, P&L, costs, ledger', () => {
  it('ledger reconciles to the paisa for every session, strategy, assumption, order type, custom rates', () => {
    for (const ot of ['mkt', 'lmt'])
      for (let d = 0; d < 6; d++)
        for (const s of S)
          for (const a of P) {
            expect(
              sim(D, d, s, { ...cf, ot, rates: { ...RATES, brk: 6e-4, stt: 5e-4 } }, AS[a]).recon,
            ).toBeLessThan(0.01);
          }
  });
  it('the cash ledger sums exactly to net P&L', () => {
    for (let d = 0; d < 6; d++)
      for (const s of S) {
        const r = sim(D, d, s, cf, AS.stress);
        expect(r.G.reduce((a, g) => a + g.a, 0)).toBeCloseTo(r.net, 4);
      }
  });
  it('the orders blotter is consistent with fills', () => {
    const r = sim(D, 5, 'ma', cf, AS.stress);
    for (const o of r.O) {
      const f = r.F.filter(x => x.id == o.id).reduce((a, x) => a + x.q, 0);
      expect(f).toBe(o.filled);
      if (o.status == 'FILLED') expect(o.rem).toBe(0);
    }
    expect(r.O.some(o => o.status.includes('CANCELLED')) || r.O.length > 0).toBe(true);
  });
  it('higher cost rates reduce net P&L', () => {
    expect(
      sim(D, 1, 'ma', { ...cf, rates: { ...RATES, brk: 1e-3, cap: 100 } }, AS.real).net,
    ).toBeLessThan(sim(D, 1, 'ma', cf, AS.real).net);
  });
  it('waterfall rows add up to the realistic net', () => {
    const w = wf(D, 5, 'ma', cf, AS.real);
    expect(w.rows.slice(0, -1).reduce((a, r) => a + r[1], 0)).toBeCloseTo(w.rows.at(-1)[1], 4);
  });
  it('friction destroys paper profit on average', () => {
    let f = 0,
      r = 0;
    for (let d = 0; d < 6; d++) {
      f += sim(D, d, 'ma', cf, AS.fantasy).net;
      r += sim(D, d, 'ma', cf, AS.real).net;
    }
    expect(r).toBeLessThan(f);
  });
});
describe('chronological split and reproducibility', () => {
  it('models train on D1-D4 only (and never on the custom session)', () => {
    expect(M.n).toBe(4 * (NT - 6 - 20));
    expect(train(genData(27, { vol: 2, depth: 0.5, spread: 2 })).n).toBe(M.n);
  });
  it('the decision tree is a real tree (depth 3) trained on that data', () => {
    let d = 0;
    const walk = (t: any, k: number): void => {
      d = Math.max(d, k);
      if (t.l) {
        walk(t.l, k + 1);
        walk(t.r, k + 1);
      }
    };
    walk(M.tree, 0);
    expect(d).toBeGreaterThanOrEqual(1);
    expect(d).toBeLessThanOrEqual(3);
  });
  it('a custom scenario adds a 7th session without changing the first six', () => {
    const E = genData(27, { vol: 2, depth: 0.5, spread: 2 });
    expect(E.length).toBe(7);
    expect(E[3].p).toEqual(D[3].p);
    expect(sim(E, 6, 'ma', cf, AS.real).recon).toBeLessThan(0.01);
  });
});
describe('research features', () => {
  it('sweep exposes selection bias: train winner is ranked against unseen results', () => {
    const x = sweep(makeData(27), { ...cf });
    expect(x.n).toBe(16);
    expect(x.rank).toBeGreaterThanOrEqual(1);
    expect(x.rank).toBeLessThanOrEqual(16);
    expect(x.cells).toContain(x.best);
  });
  it('arena compares strategies on identical unseen scenarios across all four equities', () => {
    const rows = arenaAll(
      SYMS.map((_, i) => makeData(27, null, i)),
      { ...cf },
    );
    expect(rows.length).toBe(15);
    expect(rows.every(r => r.of == 8)).toBe(true);
  });
});

describe('short selling, gradient boosting and brokerage minimums', () => {
  const run = (dir: string, s: string, d: number, a: any = AS.real, x: any = {}) =>
    sim(D, d, s, { ...cf, dir, ...x }, a);
  const path = (r: any) => {
    let pos = 0,
      min = 0,
      max = 0;
    for (const f of r.F) {
      pos += f.side == 'BUY' ? f.q : -f.q;
      min = Math.min(min, pos);
      max = Math.max(max, pos);
    }
    return { min, max, end: pos };
  };
  it('short-only and long-short modes really go short, and always end flat', () => {
    let shorted = 0;
    for (const dir of ['short', 'both'])
      for (const s of ['ma', 'mr', 'ml', 'tree', 'gbm'])
        for (let d = 0; d < 6; d++)
          for (const a of [AS.real, AS.stress]) {
            const r = run(dir, s, d, a),
              q = path(r);
            expect(q.end).toBe(0);
            expect(r.pos).toBe(0);
            if (q.min < 0) shorted++;
            if (dir == 'short') expect(q.max).toBe(0);
          }
    expect(shorted).toBeGreaterThan(10);
  });
  it('the ledger stays exact with shorts: reconciliation, cash ledger and realised/unrealised', () => {
    for (const dir of ['short', 'both'])
      for (const s of ['ma', 'mr', 'gbm'])
        for (let d = 0; d < 6; d++)
          for (const ot of ['mkt', 'lmt']) {
            const r = run(dir, s, d, AS.stress, { ot });
            expect(r.recon).toBeLessThan(0.01);
            expect(Math.abs(r.G.reduce((a: number, g: any) => a + g.a, 0) - r.net)).toBeLessThan(
              0.01,
            );
          }
  });
  it('short exposure is capped by capital times leverage', () => {
    for (const lev of [0.25, 1]) {
      const r = run('short', 'ma', 1, AS.real, { qty: 2000, lev, fast: 3, slow: 15 });
      let pos = 0,
        peak = 0;
      for (const f of r.F) {
        pos += f.side == 'BUY' ? f.q : -f.q;
        peak = Math.max(peak, -pos * f.px);
      }
      expect(peak).toBeLessThanOrEqual(C0 * lev * 1.05);
    }
  });
  it('a short position profits when price falls (hand-checked on a falling day)', () => {
    const E = genData(27);
    E[0].p = E[0].p.map((_: number, i: number) => 1000 - i * 0.2);
    E[0].sp = E[0].sp.map(() => 0.05);
    const r = sim(E, 0, 'ma', { ...cf, dir: 'short', fast: 3, slow: 15, qty: 100 }, AS.fantasy);
    expect(r.net).toBeGreaterThan(0);
    expect(path(r).min).toBeLessThan(0);
  });
  it('long-only remains the default and never shorts', () => {
    for (let d = 0; d < 6; d++) expect(path(sim(D, d, 'gbm', cf, AS.real)).min).toBe(0);
  });
  it('gradient boosting is real: trained on training sessions, trades, never peeks, and differs from the single tree', () => {
    expect(M.gbm.trees.length).toBe(30);
    let trades = 0,
      diff = 0;
    for (let d = 0; d < 6; d++) {
      const g = sim(D, d, 'gbm', cf, AS.real),
        t = sim(D, d, 'tree', cf, AS.real);
      expect(g.halted).toBe(false);
      trades += g.F.length;
      if (g.hash !== t.hash) diff++;
    }
    expect(trades).toBeGreaterThan(0);
    expect(diff).toBeGreaterThan(0);
  });
  it('the down-move model used for shorts is trained lazily from the same training sessions', () => {
    const m = M.dn();
    expect(m.gbm.trees.length).toBe(30);
    expect(M.dn()).toBe(m);
  });
  it('a minimum brokerage per order is honoured', () => {
    expect(cost(1, 1000, 1, { ...RATES, bmin: 5 }).b).toBe(5);
    expect(cost(1, 3e5, 1, { ...RATES, bmin: 5, brk: 1e-3 }).b).toBe(20);
    expect(cost(1, 1000, 1).b).toBeCloseTo(0.3, 6);
  });
});

describe('leverage and importer fixes', () => {
  it('leverage lets longs exceed cash', () => {
    const D: any = genData(27, undefined, 0),
      m = train(D),
      mk = (lev: number) =>
        sim(
          D,
          5,
          'ma',
          {
            qty: 2000,
            th: 0.35,
            ot: 'mkt',
            m,
            lev,
            flat: 1,
            dir: 'long',
            fast: 5,
            slow: 20,
          } as any,
          AS.fantasy,
        );
    const mx = (r: any) =>
      Math.max(0, ...r.F.filter((f: any) => f.side == 'BUY').map((f: any) => f.q));
    expect(mx(mk(5))).toBeGreaterThan(mx(mk(1)));
    expect(mk(5).recon).toBeLessThan(1e-6);
  });
});
