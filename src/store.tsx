import { createContext, useContext, useEffect, useMemo, useRef, useState, ReactNode } from 'react';
import {
  DAYS,
  RATES,
  SYMS,
  buildData,
  dayLabel,
  fit,
  fnv,
  makeData,
  simulate,
  waterfall,
} from './engine/api';
import type { RealOpts, RealSet } from './engine/api';
import type { Cfg, Custom, Preset, StratId } from './engine/types';
export type Params = {
  seed: number;
  sym: number;
  day: number;
  strat: StratId;
  preset: Preset;
  ot: 'mkt' | 'lmt';
  dir: 'long' | 'short' | 'both';
  lev: number;
  qty: number;
  th: number;
  fast: number;
  slow: number;
  sl: number;
  tp: number;
  hold: number;
  zk: number;
  flat: number;
  ca: Custom;
};
export type Cust = { vol: number; depth: number; spread: number };
export type Rates = typeof RATES;
export type Exp = {
  id: string;
  name: string;
  at: string;
  p: Params;
  cust: Cust | null;
  rates: Rates;
  paper: number;
  real: number;
  fees: number;
  fill: number;
  hash: string;
  trip: boolean;
  sn: string;
  dn: string;
  sid: string;
  ro: RealOpts | null;
};
export const DEF: Params = {
  seed: 27,
  sym: 0,
  day: 5,
  strat: 'ma',
  preset: 'real',
  ot: 'mkt',
  dir: 'long',
  lev: 1,
  qty: 400,
  th: 0.35,
  fast: 5,
  slow: 20,
  sl: 0,
  tp: 0,
  hold: 0,
  zk: 1.5,
  flat: 1,
  ca: { sp: 1, slip: 1.5, lat: 1, liq: 1 },
};
export const storageOk = (() => {
  try {
    localStorage.setItem('fl2:t', '1');
    localStorage.removeItem('fl2:t');
    return true;
  } catch {
    return false;
  }
})();
const ld = <T,>(k: string, d: T): T => {
  try {
    const v = localStorage.getItem('fl2:' + k);
    return v ? JSON.parse(v) : d;
  } catch {
    return d;
  }
};
const sv = (k: string, v: unknown) => {
  try {
    localStorage.setItem('fl2:' + k, JSON.stringify(v));
  } catch {}
};
export const mkCfg = (p: Params, m: any, rates: Rates): Cfg => ({
  qty: Math.max(10, Math.min(2000, Math.round(p.qty) || 10)),
  th: Math.max(0.05, Math.min(0.95, p.th || 0.35)),
  ot: p.ot,
  m,
  fast: p.fast,
  slow: p.slow,
  sl: p.sl,
  tp: p.tp,
  hold: p.hold,
  zk: p.zk,
  flat: p.flat,
  dir: p.dir,
  lev: Math.max(1, Math.min(5, p.lev || 1)),
  rates,
  custom: p.ca,
});
export const dataFor = (sym: number, seed: number, cust: Cust | null, sets: RealSet[]) =>
  sym >= 4 && sets[sym - 4] ? buildData(sets[sym - 4]) : makeData(seed, cust, Math.min(sym, 3));
export const firstUnseen = (D: any) => (D.real ? D.ntrain : 5);
export function runExp(
  p: Params,
  cust: Cust | null,
  rates: Rates,
  name: string,
  D: any,
  M?: any,
): Exp {
  const c = mkCfg(p, M || fit(D), rates),
    a = simulate(D, p.day, p.strat, c, 'fantasy'),
    r = simulate(D, p.day, p.strat, c, p.preset);
  return {
    id: fnv(name + Date.now() + Math.random()),
    name,
    at: new Date().toISOString(),
    p,
    cust,
    rates,
    paper: a.net,
    real: r.net,
    fees: r.fees,
    fill: r.fillRate,
    hash: r.hash,
    trip: r.halted,
    sn: D.sym.t,
    dn: dayLabel(D, p.day),
    sid: D.setId || '',
    ro: D.real ? D.opts : null,
  };
}
type Ctx = {
  p: Params;
  set: (x: Partial<Params>) => void;
  cust: Cust | null;
  setCust: (c: Cust | null) => void;
  rates: Rates;
  setRates: (r: Rates) => void;
  exps: Exp[];
  save: (n: string) => void;
  remove: (id: string) => void;
  clear: () => void;
  open: (e: Exp) => void;
  starter: () => void;
  D: any;
  M: any;
  cfg: Cfg;
  paper: any;
  real: any;
  wf: any;
  page: string;
  go: (p: string) => void;
  theme: string;
  setTheme: (t: string) => void;
  resetAll: () => void;
  trials: number;
  addTrials: (n: number) => void;
  rsets: RealSet[];
  addReal: (x: RealSet[]) => void;
  updReal: (id: string, o: Partial<RealOpts>) => void;
  delReal: (id: string) => void;
  pick: (sym: number) => void;
  verify: (e: Exp) => string;
  universe: () => any[];
  exportWs: () => string;
  importWs: (t: string) => boolean;
  realOnly: boolean;
  setRealOnly: (b: boolean) => void;
  toast: string;
  say: (m: string) => void;
  tourReq: boolean;
  startTour: () => void;
  clearTour: () => void;
};
const C = createContext<Ctx>(null as any);
export const useApp = () => useContext(C);
export const useLab = useApp;
export function Provider({ children }: { children: ReactNode }) {
  const [p, setP] = useState<Params>(() => ({ ...DEF, ...ld('p', {}) })),
    [cust, setCustS] = useState<Cust | null>(() => ld('cust', null)),
    [rates, setRates] = useState<Rates>(() => ({ ...RATES, ...ld('rates', {}) })),
    [exps, setExps] = useState<Exp[]>(() => ld('exps', [])),
    [theme, setTheme] = useState<string>(() => ld('theme', 'system')),
    [trials, setTrials] = useState<number>(() => ld('trials', 0)),
    [page, setPage] = useState(() => location.hash.slice(1) || 'dashboard'),
    [toast, setToast] = useState(''),
    [realOnly, setRealOnlyS] = useState<boolean>(() => ld('ronly', false)),
    [rsets, setRsets] = useState<RealSet[]>(() => ld('real', [])),
    [tourReq, setTourReq] = useState(false),
    tm = useRef<any>(0);
  useEffect(() => {
    const f = () => setPage(location.hash.slice(1) || 'dashboard');
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  useEffect(() => sv('p', p), [p]);
  useEffect(() => sv('cust', cust), [cust]);
  useEffect(() => sv('rates', rates), [rates]);
  useEffect(() => sv('exps', exps), [exps]);
  useEffect(() => sv('trials', trials), [trials]);
  useEffect(() => sv('ronly', realOnly), [realOnly]);
  useEffect(() => {
    if (realOnly && rsets.length && p.sym < 4) {
      const Dq = buildData(rsets[0]);
      setP(o => ({ ...o, sym: 4, day: firstUnseen(Dq) }));
    }
  }, [realOnly, rsets.length]);
  useEffect(() => {
    try {
      localStorage.setItem('fl2:real', JSON.stringify(rsets));
    } catch {
      if (rsets.length)
        say(
          storageOk
            ? 'Real data is too large to keep after a reload; it stays for this session.'
            : 'Browser storage is blocked here, so real data lasts only until this page reloads.',
        );
    }
  }, [rsets]);
  useEffect(() => {
    sv('theme', theme);
    const r = document.documentElement;
    if (theme == 'system') r.removeAttribute('data-theme');
    else r.dataset.theme = theme;
  }, [theme]);
  const D = useMemo(() => dataFor(p.sym, p.seed, cust, rsets), [p.seed, cust, p.sym, rsets]),
    M = useMemo(() => fit(D), [D]),
    cfg = useMemo(() => mkCfg(p, M, rates), [p, M, rates]);
  const paper = useMemo(
      () => simulate(D, p.day, p.strat, cfg, 'fantasy'),
      [D, p.day, p.strat, cfg],
    ),
    real = useMemo(
      () => simulate(D, p.day, p.strat, cfg, p.preset),
      [D, p.day, p.strat, cfg, p.preset],
    ),
    wf = useMemo(
      () => waterfall(D, p.day, p.strat, cfg, p.preset),
      [D, p.day, p.strat, cfg, p.preset],
    );
  const nm = (q: Params, Dq: any) =>
    `${{ ma: 'Rule MA', mr: 'Mean-rev', ml: 'Logistic ML', tree: 'Tree ML', gbm: 'GBM ML', peek: 'Hindsight' }[q.strat]} · ${Dq.sym.t} ${dayLabel(Dq, q.day).split(' ')[0]} · ${q.preset}`;
  useEffect(() => {
    if (p.sym >= 4 && !rsets[p.sym - 4]) setP(o => ({ ...o, sym: 0, day: 5 }));
    else if (p.day >= D.length) setP(o => ({ ...o, day: D.length - 1 }));
  }, [D, rsets]);
  const say = (m: string) => {
    setToast(m);
    clearTimeout(tm.current);
    tm.current = setTimeout(() => setToast(''), 2400);
  };
  const v: Ctx = {
    toast,
    say,
    tourReq,
    startTour: () => {
      setTourReq(true);
      location.hash = 'lab';
    },
    clearTour: () => setTourReq(false),
    p,
    set: x => setP(o => ({ ...o, ...x })),
    cust,
    setCust: c => {
      setCustS(c);
      if (!c) setP(o => (o.day > 5 ? { ...o, day: 5 } : o));
    },
    rates,
    setRates,
    exps,
    page,
    theme,
    setTheme,
    D,
    M,
    cfg,
    paper,
    real,
    wf,
    trials,
    addTrials: n => setTrials(t => t + n),
    save: n => {
      setTrials(t => t + 1);
      setExps(e => [runExp(p, cust, rates, n || nm(p, D), D, M), ...e]);
    },
    remove: id => setExps(e => e.filter(x => x.id != id)),
    clear: () => setExps([]),
    open: e => {
      setP({ ...DEF, ...e.p });
      setCustS(e.cust);
      setRates(e.rates);
      location.hash = 'lab';
    },
    go: x => {
      location.hash = x;
    },
    starter: () => {
      say('Running experiments…');
      setTimeout(() => {
        const rows: Exp[] = [];
        const strs = ['ma', 'mr', 'ml', 'tree', 'gbm'] as StratId[];
        if (p.sym >= 4 && rsets.length) {
          rsets.forEach((st, k) => {
            const Dq = buildData(st),
              Mq = fit(Dq);
            for (const s of strs)
              for (const d of [Dq.length - 1, Dq.length - 2, Dq.length - 3]) {
                const q = { ...p, strat: s, sym: 4 + k, day: d, preset: 'real' as Preset };
                rows.push(runExp(q, cust, rates, nm(q, Dq), Dq, Mq));
              }
          });
        } else
          [0, 1, 2, 3].forEach(sy => {
            const Dq = makeData(p.seed, cust, sy),
              Mq = fit(Dq);
            for (const s of strs)
              for (const d of [4, 5]) {
                const q = { ...p, strat: s, sym: sy, day: d, preset: 'real' as Preset };
                rows.push(runExp(q, cust, rates, nm(q, Dq), Dq, Mq));
              }
          });
        setTrials(t => t + 16);
        setExps(e => [...rows, ...e]);
        say(`Starter pack ready: ${rows.length} experiments ✓`);
      }, 30);
    },
    realOnly,
    setRealOnly: b => setRealOnlyS(b),
    rsets,
    addReal: x => setRsets(r => [...r, ...x]),
    updReal: (id, o) =>
      setRsets(r => r.map(x => (x.id == id ? { ...x, opts: { ...x.opts, ...o } } : x))),
    delReal: id => setRsets(r => r.filter(x => x.id != id)),
    pick: sym => {
      const Dq = dataFor(sym, p.seed, cust, rsets);
      setP(o => ({ ...o, sym, day: firstUnseen(Dq) }));
    },
    verify: e => {
      let Dq: any;
      if (e.p.sym < 4) Dq = makeData(e.p.seed, e.cust, e.p.sym);
      else {
        const st = rsets.find(r => r.id == e.sid);
        if (!st) return 'dataset removed';
        Dq = buildData({ ...st, opts: e.ro || st.opts });
      }
      return runExp(e.p, e.cust, e.rates, 'v', Dq).hash == e.hash ? '✓ identical' : '✗ differs';
    },
    universe: () =>
      p.sym >= 4 && rsets.length
        ? rsets.map(buildData)
        : SYMS.map((_, i) => makeData(p.seed, cust, i)),
    exportWs: () => JSON.stringify({ v: 1, p, rates, exps, trials, cust }),
    importWs: t => {
      try {
        const o = JSON.parse(t);
        if (o.v !== 1) return false;
        setP({ ...DEF, ...o.p, sym: o.p?.sym >= 4 ? 0 : o.p?.sym || 0 });
        setRates({ ...RATES, ...o.rates });
        setExps(o.exps || []);
        setTrials(o.trials || 0);
        setCustS(o.cust || null);
        return true;
      } catch {
        return false;
      }
    },
    resetAll: () => {
      setP(DEF);
      setCustS(null);
      setRates(RATES);
      setExps([]);
      setTrials(0);
    },
  };
  return <C.Provider value={v}>{children}</C.Provider>;
}
