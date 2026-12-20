import type { Cfg, Day, Entry, Evt, Fill, Order } from './types';

export type Vec = number[];
export interface View {
  t: number;
  price: (i: number) => number;
  spread: (i: number) => number;
  vol: (i: number) => number;
}
export interface TreeNode {
  p?: number;
  v?: number;
  j?: number;
  th?: number;
  l?: TreeNode;
  r?: TreeNode;
}
export interface SimState {
  pos: number;
  avg: number;
  pend: number;
  eT: number;
}
export interface Assume {
  sp: number;
  slip: number;
  cost: number;
  liq: number;
  lat: number;
}
export interface Rates {
  brk: number;
  cap: number;
  bmin: number;
  stt: number;
  ex: number;
  sebi: number;
  stamp: number;
  gst: number;
  sqoff: number;
}
export type Level = [number, number];
export type Action = { side: 'buy' | 'sell'; qty: number } | undefined | void;
export type Sessions = Day[] & {
  hash?: string;
  sym?: any;
  ntrain?: number;
  real?: boolean;
};
type Live = Order & { m0: number; chg?: number };

export const VER = 'RIFT-SYN-v2',
  NT = 375,
  C0 = 1e6,
  SQ = 365;
export const rng = (s: number) => () => {
  s |= 0;
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const nrm = (r: () => number) =>
  Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(6.2831853 * r());
export const fnv = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
};
export const SYMS = [
  { t: 'RIFT', n: 'Riftcorp Industries (liquid large-cap)', p: 1000, v: 1, d: 1, s: 1 },
  { t: 'KAVR', n: 'Kaveri Textiles (mid-cap)', p: 420, v: 1.3, d: 0.5, s: 1.6 },
  { t: 'NMBS', n: 'Nimbus Retail (volatile small-cap)', p: 185, v: 1.8, d: 0.25, s: 2.5 },
  { t: 'SHYD', n: 'Sahyadri Steel (high price, deep book)', p: 2600, v: 0.8, d: 1.6, s: 0.7 },
];
export const REG: [string, number, number, number, number][] = [
  ['calm', 3e-4, 0, 2.5, 3000],
  ['trending', 5e-4, 1e-4, 3, 2500],
  ['choppy', 7e-4, 0, 5, 1200],
  ['calm', 3e-4, 0, 2.5, 3000],
  ['trending', 5e-4, 1.2e-4, 3, 2500],
  ['volatile+thin', 1.2e-3, -2e-5, 9, 120],
];
export function genData(
  seed: number,
  cust?: { vol: number; spread: number; depth: number },
  si = 0,
) {
  const Y = SYMS[si],
    r = rng(seed * 131 + si * 7 + 1),
    D: any = [];
  let P = Y.p;
  (cust
    ? [...REG, ['custom', 3e-4 * cust.vol, 0, 2.5 * cust.spread, 3000 * cust.depth]]
    : REG
  ).forEach((g: any) => {
    P *= 1 + 0.003 * nrm(r);
    const A = P,
      p: number[] = [],
      sp: number[] = [],
      dz: number[] = [],
      vo: number[] = [];
    for (let t = 0; t < NT; t++) {
      let x = g[2] + g[1] * Y.v * nrm(r);
      if (g[0] == 'volatile+thin' && r() < 0.012) x += r() < 0.5 ? -0.006 : 0.006;
      if (g[0] == 'choppy') x -= (0.02 * (P - A)) / A;
      P *= 1 + x;
      const big = Math.abs(x) > 0.002 ? 2 : 1;
      p.push(Math.round(P * 20) / 20);
      sp.push(Math.max(0.05, (P * g[3] * Y.s * big) / 1e4));
      const z = Math.max(30, Math.round((g[4] * Y.d * (0.6 + 0.8 * r())) / big));
      dz.push(z);
      vo.push(Math.round(z * (2 + 4 * r())));
    }
    D.push({ name: g[0], p, sp, dz, vo });
  });
  D.hash = fnv(Y.t + D.map((d: Day) => d.p.join()).join('|'));
  D.sym = Y;
  D.ntrain = 4;
  return D;
}
export class Trip extends Error {}
export const mkView = (d: Day, t: number): View => {
  const g = (i: number) => {
    if (i > t) throw new Trip('t+' + (i - t));
    return i;
  };
  return {
    t,
    price: (i: number) => d.p[g(i)],
    spread: (i: number) => d.sp[g(i)],
    vol: (i: number) => d.vo[g(i)],
  };
};
export const ret = (v: View, i: number) => (100 * (v.price(i) - v.price(i - 1))) / v.price(i - 1);
export const feat = (v: View): Vec => {
  const t = v.t,
    p = v.price(t),
    r = (k: number) => (100 * (p - v.price(t - k))) / v.price(t - k);
  let m = 0,
    s = 0,
    vs = 0;
  for (let i = 0; i < 10; i++) {
    m += ret(v, t - i) / 10;
    vs += v.vol(t - i) / 10;
  }
  for (let i = 0; i < 10; i++) s += (ret(v, t - i) - m) ** 2 / 10;
  return [
    r(1) * 5,
    r(5),
    r(15) / 2,
    Math.sqrt(s) * 5,
    (v.spread(t) / p) * 1e3,
    Math.min(4, v.vol(t) / (vs || 1)) - 1,
  ];
};
const gini = (y: number[]) => {
  const p = y.reduce((a, b) => a + b, 0) / y.length;
  return 2 * p * (1 - p);
};
function grow(X: Vec[], Y: number[], dep: number): TreeNode {
  const n = Y.length,
    p = Y.reduce((a, b) => a + b, 0) / (n || 1);
  if (dep == 0 || n < 40 || p == 0 || p == 1) return { p };
  let best: any = null;
  for (let j = 0; j < 6; j++) {
    const vs = X.map(x => x[j]).sort((a, b) => a - b);
    for (let q = 1; q < 10; q++) {
      const th = vs[Math.floor((n * q) / 10)],
        L: number[] = [],
        R: number[] = [];
      for (let i = 0; i < n; i++) (X[i][j] <= th ? L : R).push(Y[i]);
      if (L.length < 20 || R.length < 20) continue;
      const g = (L.length * gini(L) + R.length * gini(R)) / n;
      if (!best || g < best.g) best = { g, j, th };
    }
  }
  if (!best) return { p };
  const XL: Vec[] = [],
    YL: number[] = [],
    XR: Vec[] = [],
    YR: number[] = [];
  for (let i = 0; i < n; i++)
    if (X[i][best.j] <= best.th) {
      XL.push(X[i]);
      YL.push(Y[i]);
    } else {
      XR.push(X[i]);
      YR.push(Y[i]);
    }
  return { j: best.j, th: best.th, l: grow(XL, YL, dep - 1), r: grow(XR, YR, dep - 1), p };
}
export const treeP = (t: TreeNode, x: Vec): number =>
  t.l ? treeP(x[t.j] <= t.th ? t.l : t.r, x) : t.p;
const sig = (z: number) => 1 / (1 + Math.exp(-z));
function fitLogit(X: Vec[], Y: number[]) {
  let w = [0, 0, 0, 0, 0, 0],
    b = 0;
  const n = X.length;
  for (let e = 0; e < 80; e++) {
    const gw = [0, 0, 0, 0, 0, 0];
    let gb = 0;
    for (let i = 0; i < n; i++) {
      const er = sig(b + X[i].reduce((a, x, j) => a + x * w[j], 0)) - Y[i];
      gb += er;
      for (let j = 0; j < 6; j++) gw[j] += er * X[i][j];
    }
    b -= (0.8 * gb) / n;
    for (let j = 0; j < 6; j++) w[j] -= (0.8 * gw[j]) / n;
  }
  return { w, b };
}
function growReg(X: Vec[], R: number[], H: number[], dep: number): TreeNode {
  const n = R.length,
    sum = (a: number[]) => a.reduce((x, y) => x + y, 0),
    leaf = () => ({ v: Math.max(-4, Math.min(4, sum(R) / (sum(H) || 1))) });
  if (dep == 0 || n < 60) return leaf();
  let best: any = null,
    step = Math.max(1, Math.ceil(n / 40));
  for (let j = 0; j < 6; j++) {
    const ix = X.map((_, i) => i).sort((a, b) => X[a][j] - X[b][j]);
    let sl = 0,
      sr = sum(R);
    for (let k = 0; k < n - 1; k++) {
      const i = ix[k];
      sl += R[i];
      sr -= R[i];
      if (k < 20 || k > n - 20 || k % step || X[ix[k]][j] === X[ix[k + 1]][j]) continue;
      const g = (sl * sl) / (k + 1) + (sr * sr) / (n - k - 1);
      if (!best || g > best.g) best = { g, j, th: (X[ix[k]][j] + X[ix[k + 1]][j]) / 2 };
    }
  }
  if (!best) return leaf();
  const L: number[] = [],
    Q: number[] = [];
  for (let i = 0; i < n; i++) (X[i][best.j] <= best.th ? L : Q).push(i);
  const pk = <T>(ids: number[], a: T[]) => ids.map(i => a[i]);
  return {
    j: best.j,
    th: best.th,
    l: growReg(pk(L, X), pk(L, R), pk(L, H), dep - 1),
    r: growReg(pk(Q, X), pk(Q, R), pk(Q, H), dep - 1),
  };
}
const tv = (t: TreeNode, x: Vec): number => (t.l ? tv(x[t.j] <= t.th ? t.l : t.r, x) : t.v);
function fitGbm(X0: Vec[], Y0: number[]) {
  const st = X0.length > 6000 ? Math.ceil(X0.length / 6000) : 1,
    X = X0.filter((_, i) => i % st == 0),
    Y = Y0.filter((_, i) => i % st == 0),
    n = X.length,
    pb = Math.min(0.99, Math.max(0.01, Y.reduce((a, b) => a + b, 0) / n)),
    b0 = Math.log(pb / (1 - pb)),
    F = new Array(n).fill(b0),
    trees: TreeNode[] = [];
  for (let r = 0; r < 30; r++) {
    const P = F.map(sig),
      t = growReg(
        X,
        Y.map((y, i) => y - P[i]),
        P.map(p => p * (1 - p)),
        2,
      );
    trees.push(t);
    for (let i = 0; i < n; i++) F[i] += 0.25 * tv(t, X[i]);
  }
  return { b0, trees, lr: 0.25 };
}
export const gbmP = (m: { b0: number; lr: number; trees: TreeNode[] }, x: Vec) =>
  sig(m.b0 + m.lr * m.trees.reduce((a, t) => a + tv(t, x), 0));
const fitSet = (X: Vec[], Y: number[]) => ({
  ...fitLogit(X, Y),
  tree: grow(X, Y, 3),
  gbm: fitGbm(X, Y),
});
export function train(D: Sessions, bps = 6) {
  const X: Vec[] = [],
    Y: number[] = [],
    Yd: number[] = [],
    NTR = D.ntrain ?? 4;
  for (let di = 0; di < NTR; di++) {
    const d = D[di];
    for (let t = 20; t < NT - 6; t++) {
      X.push(feat(mkView(d, t)));
      const r = ((d.p[t + 5] - d.p[t]) / d.p[t]) * 1e4;
      Y.push(r > bps ? 1 : 0);
      Yd.push(r < -bps ? 1 : 0);
    }
  }
  let dn: any = null;
  return {
    ...fitSet(X, Y),
    n: X.length,
    trainedOn: D.real ? `first ${NTR} sessions` : 'D1–D4',
    dn: () => dn ?? (dn = fitSet(X, Yd)),
  };
}
const prob = (k: string, m: any, x: Vec): number =>
  k == 'ml'
    ? sig(m.b + x.reduce((a: number, q: number, j: number) => a + q * m.w[j], 0))
    : k == 'tree'
      ? treeP(m.tree, x)
      : gbmP(m.gbm, x);
const LNG = (c: Cfg) => c.dir !== 'short',
  SHT = (c: Cfg) => c.dir === 'short' || c.dir == 'both';
const entry = (k: string, v: View, s: SimState, c: Cfg): Action => {
  const x = feat(v),
    pu = prob(k, c.m, x);
  if (!s.pos) {
    if (LNG(c) && pu > c.th) return { side: 'buy', qty: c.qty };
    if (SHT(c) && prob(k, c.m.dn(), x) > c.th) return { side: 'sell', qty: c.qty };
  } else if (s.pos > 0) {
    if (pu < c.th / 2 || v.t - s.eT >= 10) return { side: 'sell', qty: s.pos };
  } else if (prob(k, c.m.dn(), x) < c.th / 2 || v.t - s.eT >= 10)
    return { side: 'buy', qty: -s.pos };
};
const exits = (v: View, s: SimState, c: Cfg) => {
  const g = s.pos < 0 ? -1 : 1,
    r = ((g * (v.price(v.t) - s.avg)) / s.avg) * 1e4;
  return (c.sl && r <= -c.sl) || (c.tp && r >= c.tp) || (c.hold && v.t - s.eT >= c.hold);
};
export const STR = {
  ma: {
    f: (v: View, s: SimState, c: Cfg): Action => {
      const F = c.fast || 5,
        W = c.slow || 20;
      if (v.t < Math.max(20, W) || s.pend) return;
      let f = 0,
        l = 0;
      for (let i = 0; i < F; i++) f += v.price(v.t - i) / F;
      for (let i = 0; i < W; i++) l += v.price(v.t - i) / W;
      if (s.pos > 0) {
        if (exits(v, s, c) || f < l) return { side: 'sell', qty: s.pos };
      } else if (s.pos < 0) {
        if (exits(v, s, c) || f > l) return { side: 'buy', qty: -s.pos };
      } else {
        if (f > l && LNG(c)) return { side: 'buy', qty: c.qty };
        if (f < l && SHT(c)) return { side: 'sell', qty: c.qty };
      }
    },
  },
  mr: {
    f: (v: View, s: SimState, c: Cfg): Action => {
      const W = c.slow || 20;
      if (v.t < Math.max(20, W) || s.pend) return;
      let m = 0,
        q = 0;
      for (let i = 0; i < W; i++) m += v.price(v.t - i) / W;
      for (let i = 0; i < W; i++) q += (v.price(v.t - i) - m) ** 2 / W;
      const z = (v.price(v.t) - m) / (Math.sqrt(q) || 1e-9),
        k = c.zk || 1.5;
      if (s.pos > 0) {
        if (z >= 0 || exits(v, s, c)) return { side: 'sell', qty: s.pos };
      } else if (s.pos < 0) {
        if (z <= 0 || exits(v, s, c)) return { side: 'buy', qty: -s.pos };
      } else {
        if (z <= -k && LNG(c)) return { side: 'buy', qty: c.qty };
        if (z >= k && SHT(c)) return { side: 'sell', qty: c.qty };
      }
    },
  },
  ml: {
    f: (v: View, s: SimState, c: Cfg): Action => {
      if (v.t < 20 || s.pend) return;
      return entry('ml', v, s, c);
    },
  },
  tree: {
    f: (v: View, s: SimState, c: Cfg): Action => {
      if (v.t < 20 || s.pend) return;
      return entry('tree', v, s, c);
    },
  },
  gbm: {
    f: (v: View, s: SimState, c: Cfg): Action => {
      if (v.t < 20 || s.pend) return;
      return entry('gbm', v, s, c);
    },
  },
  peek: {
    f: (v: View, s: SimState, c: Cfg): Action => {
      if (!s.pos && v.price(v.t + 5) > v.price(v.t)) return { side: 'buy', qty: c.qty };
      if (s.pos && v.price(v.t + 5) < v.price(v.t)) return { side: 'sell', qty: s.pos };
    },
  },
};
export const AS: Record<string, Assume> = {
  fantasy: { sp: 0, slip: 0, cost: 0, liq: 0, lat: 0 },
  real: { sp: 1, slip: 1.5, cost: 1, liq: 1, lat: 1 },
  stress: { sp: 2, slip: 4, cost: 1.5, liq: 0.5, lat: 2 },
};
export const RATES = {
  brk: 3e-4,
  cap: 20,
  bmin: 0,
  stt: 2.5e-4,
  ex: 3.07e-5,
  sebi: 1e-6,
  stamp: 3e-5,
  gst: 0.18,
  sqoff: 50,
};
export function cost(sd: number, v: number, k: number, R: Rates = RATES) {
  const b = Math.max(R.bmin || 0, Math.min(R.cap, R.brk * v)),
    ex = R.ex * v,
    se = R.sebi * v,
    g = R.gst * (b + ex + se),
    s = (sd < 0 ? R.stt * v : 0) + ex + se + (sd > 0 ? R.stamp * v : 0);
  return { b: b * k, s: s * k, g: g * k };
}
export function bookAt(d: Day, t: number, A: { sp: number; liq: number }) {
  const mid = d.p[t],
    h = (d.sp[t] * A.sp) / 2,
    step = Math.max(0.05, Math.round(h / 0.05) * 0.05),
    mk = (sd: number): Level[] =>
      A.liq
        ? [0, 1, 2, 3, 4].map(k => [
            Math.round((mid + sd * (h + k * step)) * 100) / 100,
            Math.max(1, Math.round(d.dz[t] * A.liq * (1 + 0.5 * k))),
          ])
        : [[mid, 1e9]];
  return { asks: mk(1), bids: mk(-1) };
}
function walk(lv: Level[], q: number, lim: number | null, sd: number, cap: number) {
  let v = 0,
    n = 0;
  for (const L of lv) {
    if (lim != null && (sd > 0 ? L[0] > lim : L[0] < lim)) break;
    let x = Math.min(q - n, L[1]);
    if (sd > 0) x = Math.min(x, Math.floor((cap - v) / (L[0] * 1.01)));
    if (x <= 0) break;
    v += x * L[0];
    n += x;
    L[1] -= x;
    if (n >= q) break;
  }
  return { n, v };
}
export function sim(D: Sessions, di: number, sn: string, cf: Cfg, A: Assume) {
  const d = D[di],
    S = (STR as Record<string, { f: (v: View, s: SimState, c: Cfg) => Action }>)[sn],
    R = cf.rates || RATES;
  let cash = C0,
    pos = 0,
    avg = 0,
    rl = 0,
    turn = 0,
    peak = C0,
    mdd = 0,
    oq = 0,
    fq = 0,
    halted = false,
    id = 0;
  const F: Fill[] = [],
    O: Live[] = [],
    E: Evt[] = [],
    G: Entry[] = [],
    pend: Live[] = [],
    q: { eq: number[]; rl: number[]; ur: number[]; fe: number[] } = {
      eq: [],
      rl: [],
      ur: [],
      fe: [],
    },
    fee = { b: 0, s: 0, g: 0 },
    dc = { dl: 0, sp: 0, sl: 0 },
    st = { pos: 0, avg: 0, pend: 0, eT: -1 };
  const mk = (side: 'buy' | 'sell', qty: number, t: number, mid: number, x: Partial<Live> = {}) => {
    const o: Live = {
      id: ++id,
      t0: t,
      side,
      qty,
      rem: qty,
      filled: 0,
      type: 'mkt',
      m0: mid,
      status: 'OPEN',
      tEnd: null,
      ...x,
    };
    pend.push(o);
    O.push(o);
    oq += qty;
    return o;
  };
  const end = (o: Live, t: number, s: string, m: string) => {
    pend.splice(pend.indexOf(o), 1);
    o.status = s;
    o.tEnd = t;
    E.push({ t, k: s == 'REJECTED' ? 'REJECT' : 'CANCEL', m: '#' + o.id + ' ' + m });
  };
  for (let t = 0; t < NT; t++) {
    const mid = d.p[t],
      bk = bookAt(d, t, A),
      AL = bk.asks,
      BL = bk.bids,
      ask0 = AL[0][0],
      bid0 = BL[0][0];
    st.pos = pos;
    st.avg = avg;
    st.pend = pend.length;
    if (t == SQ || t == NT - 1) {
      for (const o of pend.slice())
        end(
          o,
          t,
          o.filled ? 'PARTIAL·CANCELLED' : 'CANCELLED',
          'cancelled at ' + (t == SQ ? 'broker square-off' : 'close') + ' (' + o.rem + ' unfilled)',
        );
      if (pos !== 0)
        mk(pos > 0 ? 'sell' : 'buy', Math.abs(pos), t, mid, t == SQ ? { auto: 1 } : { forced: 1 });
    } else if (!halted && t < SQ) {
      if (cf.flat !== 0 && t >= 345) {
        if (t >= 355 && pos !== 0 && !pend.length)
          mk(pos > 0 ? 'sell' : 'buy', Math.abs(pos), t, mid, { flat: 1 });
      } else
        try {
          const a = S.f(mkView(d, t), st, cf);
          if (a) {
            const o = mk(a.side, a.qty, t, mid);
            if (cf.ot == 'lmt' && pos === 0) {
              o.type = 'lmt';
              o.lim = mid;
            }
          }
        } catch (e) {
          if (!(e instanceof Trip)) throw e;
          halted = true;
          E.push({
            t,
            k: 'TRIPWIRE',
            m: 'Strategy tried to read the future (' + e.message + '). Blocked; strategy halted.',
          });
        }
    }
    for (const o of pend.slice()) {
      if (!o.forced && t < o.t0 + A.lat) continue;
      const sd = o.side == 'buy' ? 1 : -1;
      if (!(o.auto || o.forced || o.flat) && t - o.t0 > (o.type == 'lmt' ? 15 : 10)) {
        end(
          o,
          t,
          o.filled ? 'PARTIAL·CANCELLED' : 'CANCELLED',
          'timed out, ' + o.rem + ' unfilled',
        );
        continue;
      }
      let want = o.rem;
      if (sd > 0 && pos < 0) want = Math.min(want, -pos);
      else if (sd < 0) {
        if (pos > 0) want = Math.min(want, pos);
        else if (!o.forced)
          want = Math.max(0, Math.min(want, Math.floor((C0 * (cf.lev || 1) + pos * bid0) / bid0)));
      }
      const w = walk(
        o.forced ? [[sd > 0 ? ask0 : bid0, 1e9]] : sd > 0 ? AL : BL,
        want,
        o.type == 'lmt' ? o.lim : null,
        sd,
        sd > 0 ? cash + (Math.max(1, cf.lev || 1) - 1) * C0 : Infinity,
      );
      if (w.n <= 0) {
        if (sd > 0 && cash + (Math.max(1, cf.lev || 1) - 1) * C0 < ask0 * 1.01)
          end(o, t, 'REJECTED', 'rejected: not enough cash');
        continue;
      }
      const tp = sd > 0 ? ask0 : bid0,
        n = w.n;
      let px = Math.round((w.v / n) * (1 + (sd * A.slip) / 1e4) * 100) / 100;
      if (o.type == 'lmt') px = sd > 0 ? Math.min(px, o.lim) : Math.max(px, o.lim);
      const v = px * n,
        c = cost(sd, v, A.cost, R);
      if (o.auto && !o.chg) {
        c.b += R.sqoff * A.cost;
        c.g += R.gst * R.sqoff * A.cost;
        o.chg = 1;
      }
      cash -= sd * v + c.b + c.s + c.g;
      fee.b += c.b;
      fee.s += c.s;
      fee.g += c.g;
      turn += v;
      if (sd > 0) {
        if (pos < 0) {
          rl += (avg - px) * n;
          pos += n;
          if (!pos) avg = 0;
        } else {
          if (!pos) st.eT = t;
          avg = (avg * pos + v) / (pos + n);
          pos += n;
        }
      } else {
        if (pos > 0) {
          rl += (px - avg) * n;
          pos -= n;
          if (!pos) avg = 0;
        } else {
          if (!pos) st.eT = t;
          avg = (avg * -pos + v) / (-pos + n);
          pos -= n;
        }
      }
      dc.dl += sd * (mid - o.m0) * n;
      dc.sp += (sd > 0 ? ask0 - mid : mid - bid0) * n;
      dc.sl += sd * (px - tp) * n;
      fq += n;
      o.rem -= n;
      o.filled += n;
      o.status = o.rem ? 'PARTIAL' : 'FILLED';
      if (!o.rem) o.tEnd = t;
      const fe = c.b + c.s + c.g;
      F.push({
        t,
        id: o.id,
        side: sd > 0 ? 'BUY' : 'SELL',
        q: n,
        px,
        part: o.rem > 0,
        fee: fe,
        eod: !!(o.auto || o.forced),
        tag: o.auto ? 'broker square-off' : o.forced ? 'forced at close' : o.flat ? 'flatten' : '',
      });
      G.push({
        t,
        k: 'TRADE',
        d: (sd > 0 ? 'Buy ' : 'Sell ') + n + ' @ ' + px.toFixed(2) + ' (order #' + o.id + ')',
        a: -sd * v,
      });
      if (fe > 0)
        G.push({
          t,
          k: 'FEES',
          d:
            'Brokerage ' +
            c.b.toFixed(2) +
            ' · STT/exch/SEBI/stamp ' +
            c.s.toFixed(2) +
            ' · GST ' +
            c.g.toFixed(2),
          a: -fe,
        });
      if (!o.rem) pend.splice(pend.indexOf(o), 1);
    }
    const eq = cash + pos * mid;
    q.eq.push(eq);
    q.rl.push(rl);
    q.ur.push(pos * (mid - avg));
    q.fe.push(fee.b + fee.s + fee.g);
    peak = Math.max(peak, eq);
    mdd = Math.max(mdd, peak - eq);
  }
  let rc = 0;
  for (let i = 0; i < NT; i++)
    rc = Math.max(rc, Math.abs(C0 + q.rl[i] + q.ur[i] - q.fe[i] - q.eq[i]));
  return {
    F,
    O,
    E,
    G,
    q,
    net: cash - C0,
    fees: fee.b + fee.s + fee.g,
    fee,
    turn,
    mdd,
    dc,
    fillRate: oq ? fq / oq : 1,
    recon: rc,
    pos,
    halted,
    hash: fnv(F.map(f => [f.t, f.side, f.q, f.px.toFixed(2)].join()).join(';')),
  };
}
export function wf(D: Sessions, di: number, sn: string, cf: Cfg, A: Assume) {
  const f = sim(D, di, sn, cf, AS.fantasy),
    r = sim(D, di, sn, cf, A);
  const rows: [string, number][] = [
    ['Paper-trading P&L (fantasy)', f.net],
    ['Order delay', -r.dc.dl],
    ['Bid-ask spread', -r.dc.sp],
    ['Book depth & slippage', -r.dc.sl],
    ['Brokerage & square-off', -r.fee.b],
    ['STT, exchange, SEBI, stamp', -r.fee.s],
    ['GST', -r.fee.g],
  ];
  const sub = rows.reduce((a, x) => a + x[1], 0);
  rows.push(['Missed fills & path changes', r.net - sub]);
  rows.push(['Realistic net P&L', r.net]);
  return { rows, f, r };
}
