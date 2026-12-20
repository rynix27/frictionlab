import { useEffect, useMemo, useRef, useState } from 'react';
import Tour, { STEPS, facts } from './Tour';
import { copyText, useCount } from './fmt';
import RiftChart from './RiftChart';
import { DEF, useLab } from './store';
import {
  C0,
  DAYS,
  NT,
  SQ,
  STRATS,
  SYMS,
  TRAIN,
  VER,
  arenaAll,
  bookAt,
  dayLabel,
  fnv,
  simulate,
} from './engine/api';
import type { Preset, StratId } from './engine/types';
const inr = (x: number, s = false) =>
  (x < 0 ? '−' : s && x > 0 ? '+' : '') + '₹' + Math.abs(Math.round(x)).toLocaleString('en-IN');
const hm = (t: number) => {
  const m = 555 + t;
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
};
const PRESETS: [Preset, string][] = [
  ['real', 'Realistic'],
  ['stress', 'Stress'],
  ['custom', 'Custom'],
  ['fantasy', 'Fantasy'],
];
const SEG: [Preset, string][] = [
  ['fantasy', '1 · Fantasy'],
  ['real', '2 · Realistic'],
  ['stress', '3 · Stress'],
  ['custom', '4 · Custom'],
];
const KD: Record<string, string> = {
  'Net (real)': 'Cash plus open positions minus starting capital, after all costs',
  Realised: 'Profit or loss on closed trades, before fees',
  Unrealised: 'Mark-to-market on the open position',
  'Costs paid': 'Brokerage, STT, exchange, SEBI, stamp, GST and any square-off charge',
  Turnover: 'Total value bought and sold',
  'Max drawdown': 'Largest fall from a previous equity peak',
  'Fill rate': 'Shares filled divided by shares ordered',
  Ledger: 'Cash ledger vs reported P&L; must be exact',
};
type Tab = 'replay' | 'orders' | 'ledger' | 'autopsy' | 'arena' | 'report' | 'receipt';
const sgn = (x: number) => (x < 0 ? 'neg' : 'pos'),
  SN: Record<string, string> = Object.fromEntries(STRATS.map(s => [s[0], s[1]]));
export default function Lab() {
  const {
      p,
      set,
      D,
      M,
      cfg,
      paper,
      real,
      wf,
      save,
      rates,
      cust,
      addTrials,
      say,
      tourReq,
      clearTour,
      rsets,
      pick,
      universe,
      realOnly,
      go,
    } = useLab(),
    { day, strat, preset } = p,
    [nm, setNm] = useState(''),
    [tour, setTour] = useState<number | null>(null),
    [setup, setSetup] = useState(false),
    cp = useCount(paper.net),
    cr = useCount(real.net),
    fx = useMemo(
      () => (tour != null ? facts(p.seed, cust, rates) : null),
      [tour != null, p.seed, cust, rates],
    );
  const roRef = useRef(realOnly);
  roRef.current = realOnly;
  const [tab, setTab] = useState<Tab>('replay'),
    [t, setT] = useState(NT - 1),
    [play, setPlay] = useState(false),
    [speed, setSpeed] = useState(20),
    [arena, setArena] = useState<ReturnType<typeof arenaAll> | null>(null),
    [ver, setVer] = useState(''),
    [msg, setMsg] = useState('');
  useEffect(() => {
    setT(NT - 1);
    setPlay(false);
    setArena(null);
    setVer('');
  }, [
    D,
    p.day,
    p.strat,
    p.preset,
    p.ot,
    p.qty,
    p.th,
    p.fast,
    p.slow,
    p.sl,
    p.tp,
    p.hold,
    p.zk,
    p.flat,
    p.lev,
    p.ca,
  ]);
  useEffect(() => {
    if (!play) return;
    const id = setInterval(
      () =>
        setT(x => {
          if (x >= NT - 1) {
            setPlay(false);
            return x;
          }
          return x + 1;
        }),
      1000 / speed,
    );
    return () => clearInterval(id);
  }, [play, speed]);
  useEffect(() => {
    if (tourReq) {
      setTour(0);
      clearTour();
    }
  }, [tourReq]);
  useEffect(() => {
    if (tour == null) return;
    const st = STEPS(fx!)[tour];
    set(tour == 0 ? { ...DEF, seed: p.seed, sym: 3, ...st.set } : st.set);
    setTab(st.tab as Tab);
    setPlay(false);
    const id = setTimeout(() => {
      setT(st.t);
      setTab(st.tab as Tab);
    }, 80);
    return () => clearTimeout(id);
  }, [tour]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const tg = e.target as HTMLElement;
      if (/INPUT|SELECT|TEXTAREA/.test(tg.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (tg.tagName == 'BUTTON' && e.key == ' ') return;
      if (e.key == ' ') {
        e.preventDefault();
        setT(x => (x >= NT - 1 ? 0 : x));
        setPlay(v => !v);
      } else if (e.key == 'ArrowRight') {
        setPlay(false);
        setT(x => Math.min(NT - 1, x + (e.shiftKey ? 10 : 1)));
      } else if (e.key == 'ArrowLeft') {
        setPlay(false);
        setT(x => Math.max(0, x - (e.shiftKey ? 10 : 1)));
      } else if (['1', '2', '3', '4'].includes(e.key))
        set({ preset: (['fantasy', 'real', 'stress', 'custom'] as Preset[])[+e.key - 1] });
      else if (e.key.toLowerCase() == 't' && !roRef.current) setTour(0);
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, []);
  const kept = paper.net > 0 ? (real.net / paper.net) * 100 : null,
    trip = real.E.find((e: any) => e.k == 'TRIPWIRE'),
    fl = real.F.filter((f: any) => f.t <= t),
    ev = real.E.filter((e: any) => e.t <= t),
    pn = preset == 'fantasy' ? 'fantasy' : PRESETS.find(x => x[0] == preset)![1];
  const sentence =
    preset == 'fantasy'
      ? 'You are standing in the fantasy world: no spread, no fees, instant fills. Switch to Realistic to see the rift.'
      : trip
        ? `This strategy tried to read the future at ${hm(trip.t)}. The tripwire blocked it and halted it, so it earned nothing. That is the point.`
        : kept !== null && kept < 0
          ? `A paper profit of ${inr(paper.net)} turns into a real loss of ${inr(-real.net)}. Frictions took ${inr(paper.net - real.net)}; fees alone were ${inr(real.fees)}.`
          : kept !== null
            ? `Of every ₹100 earned on paper, reality keeps ${kept < 0 ? '−' : ''}₹${Math.abs(kept).toFixed(0)}. Frictions took ${inr(paper.net - real.net)}; fees alone were ${inr(real.fees)}.`
            : `Paper already shows ${inr(paper.net)}. Reality makes it ${inr(paper.net - real.net)} worse; fees alone were ${inr(real.fees)}.`;
  const stamp =
    preset == 'fantasy'
      ? { t: 'Paper only', c: 'mut' }
      : trip
        ? { t: 'Cheat blocked', c: 'neg' }
        : real.net > 0
          ? { t: 'Survives reality', c: 'pos' }
          : { t: 'Does not survive', c: 'neg' };
  let rc = 0,
    pk = C0,
    md = 0;
  for (let i = 0; i <= t; i++) {
    rc = Math.max(rc, Math.abs(C0 + real.q.rl[i] + real.q.ur[i] - real.q.fe[i] - real.q.eq[i]));
    pk = Math.max(pk, real.q.eq[i]);
    md = Math.max(md, pk - real.q.eq[i]);
  }
  const medv = D.real
    ? [...D[day].vo].filter((x: number) => x > 0).sort((a: number, b: number) => a - b)[
        Math.floor(D[day].vo.filter((x: number) => x > 0).length / 2)
      ] || 0
    : 0;
  const mx = Math.max(...wf.rows.map((r: any) => Math.abs(r[1])), 1),
    book = bookAt(D, day, t, preset, cfg),
    runId = fnv(
      [
        VER,
        D.hash,
        p.seed,
        p.sym,
        day,
        strat,
        preset,
        p.ot,
        p.qty,
        p.th,
        p.fast,
        p.slow,
        p.sl,
        p.tp,
        p.hold,
        p.zk,
        p.flat,
        p.dir,
        p.lev,
      ].join('|'),
    );
  const mdText = `# FrictionLab report\n\n**${D.sym.t}** · ${dayLabel(D, day)} · ${SN[strat]} · ${pn} assumptions${p.dir !== 'long' ? ' · ' + p.dir : ''}\n\n- On paper: ${inr(paper.net, true)}\n- In reality: ${inr(real.net, true)}\n- Frictions took: ${inr(paper.net - real.net)} (fees and taxes ${inr(real.fees)})\n- Trades: ${real.F.length}; fill rate ${Math.round(real.fillRate * 100)}%; turnover ${inr(real.turn)}; max drawdown ${inr(real.mdd)}\n\n## Where the paper profit went\n${wf.rows.map((r: any) => `- ${r[0]}: ${inr(r[1], true)}`).join('\n')}\n\n## Reproduce\nRun ID ${runId} · dataset ${D.hash}${D.real ? ' (real data)' : ' (fictional)'} · ledger hash ${real.hash}\n\n## Note\nEducational research output, not trading advice. ${D.real ? 'Prices and volumes are real; spread is estimated and book depth is modelled.' : 'Prices are fictional.'}`;
  let bal = C0;
  const led = real.G.filter((g: any) => g.t <= t).map((g: any) => ({ ...g, bal: (bal += g.a) }));
  const manifest = JSON.stringify(
    {
      version: VER,
      dataset: D.hash,
      real_data: !!D.real,
      symbol: D.sym.t,
      seed: p.seed,
      session: dayLabel(D, day),
      strategy: strat,
      assumptions: preset,
      params: p,
      rates,
      custom_scenario: cust,
      ledger_hash: real.hash,
      net_pnl: Math.round(real.net),
    },
    null,
    1,
  );
  const N = (k: 'qty' | 'th' | 'fast' | 'slow' | 'zk', l: string, st = 1) => (
    <label>
      {l}
      <input
        type="number"
        step={st}
        value={p[k]}
        onChange={e => set({ [k]: +e.target.value || 0 })}
      />
    </label>
  );
  const ca = (k: 'sp' | 'slip' | 'lat' | 'liq', l: string, mn: number, mxv: number, st: number) => (
    <label>
      {l}: <b>{p.ca[k]}</b>
      <input
        type="range"
        min={mn}
        max={mxv}
        step={st}
        value={p.ca[k]}
        onChange={e => set({ ca: { ...p.ca, [k]: +e.target.value } })}
      />
    </label>
  );
  if (realOnly && !rsets.length)
    return (
      <section className="empty">
        <h2>Import your real data first.</h2>
        <p>
          Real-data-only mode is on, so the fictional instruments are hidden. Import minute bars on
          the Data page to begin.
        </p>
        <button className="run sm" onClick={() => go('data')}>
          Go to Data
        </button>
      </section>
    );
  return (
    <div className="grid">
      <button className="setupbtn" onClick={() => setSetup(x => !x)}>
        ⚙ {setup ? 'Hide' : 'Show'} setup · {D.sym.t} · {String(dayLabel(D, day)).split(' ')[0]} ·{' '}
        {SN[strat]}
      </button>
      <aside className={'rail' + (setup ? ' open' : '')}>
        <p className="who">
          Built for <b>Aarav, 22</b>. He tests intraday ideas on paper before risking real money,
          and nothing tells him why live results never match.
        </p>
        {!realOnly && (
          <button className="tourbtn" onClick={() => setTour(0)}>
            ▶ 60-second guided tour
          </button>
        )}
        <h2>§1 Question</h2>
        <label>
          Instrument
          <select value={p.sym} onChange={e => pick(+e.target.value)}>
            {!realOnly && (
              <optgroup label="Fictional instruments">
                {SYMS.map((s, i) => (
                  <option key={s.t} value={i}>
                    {s.t} · {s.n}
                  </option>
                ))}
              </optgroup>
            )}
            {rsets.length > 0 && (
              <optgroup label="Your real data">
                {rsets.map((r, i) => (
                  <option key={r.id} value={4 + i}>
                    {r.sym} · real NSE bars
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
        <label>
          Session
          <select value={day} onChange={e => set({ day: +e.target.value })}>
            {Array.from({ length: D.length }, (_, i) => (
              <option key={i} value={i}>
                {dayLabel(D, i)}
                {i < (D.ntrain ?? TRAIN) ? ' · train' : ' · UNSEEN'}
              </option>
            ))}
          </select>
        </label>
        <label>
          Strategy
          <select value={strat} onChange={e => set({ strat: e.target.value as StratId })}>
            {STRATS.map(s => (
              <option key={s[0]} value={s[0]}>
                {s[1]}
              </option>
            ))}
          </select>
        </label>
        <h2>§2 Reality</h2>
        <label>
          Assumptions
          <select value={preset} onChange={e => set({ preset: e.target.value as Preset })}>
            {PRESETS.map(s => (
              <option key={s[0]} value={s[0]}>
                {s[1]}
              </option>
            ))}
          </select>
        </label>
        {preset == 'custom' && (
          <>
            {ca('sp', 'Spread ×', 0, 5, 0.25)}
            {ca('slip', 'Extra slippage (bps)', 0, 15, 0.5)}
            {ca('lat', 'Order delay (min)', 0, 5, 1)}
            {ca('liq', 'Book depth ×', 0.1, 3, 0.1)}
          </>
        )}
        <label>
          Entry order
          <select value={p.ot} onChange={e => set({ ot: e.target.value as 'mkt' | 'lmt' })}>
            <option value="mkt">Market</option>
            <option value="lmt">Limit at decision-time mid</option>
          </select>
        </label>
        <label>
          Direction
          <select
            value={p.dir}
            onChange={e => set({ dir: e.target.value as 'long' | 'short' | 'both' })}
          >
            <option value="long">Long only</option>
            <option value="short">Short only (intraday)</option>
            <option value="both">Long and short</option>
          </select>
        </label>
        <label>
          Leverage (intraday buying power)
          <select value={p.lev} onChange={e => set({ lev: +e.target.value })}>
            {[1, 2, 3, 5].map(x => (
              <option key={x} value={x}>
                {x}× capital
              </option>
            ))}
          </select>
        </label>
        <p className="note">
          Long and short exposure is capped at {p.lev}× your capital (₹10,00,000).
          {p.dir !== 'long' && ' Shorts are bought back by 15:10, or by the broker at 15:20.'}
        </p>
        <div className="two">
          {N('qty', 'Shares', 10)}
          {N('th', 'ML threshold', 0.05)}
        </div>
        <label className="inl">
          <input
            type="checkbox"
            checked={p.flat !== 0}
            onChange={e => set({ flat: e.target.checked ? 1 : 0 })}
          />{' '}
          flatten by 15:10 (else broker auto square-off at 15:20, ₹50 + GST)
        </label>
        <label>
          Dataset seed
          <input
            type="number"
            value={p.seed}
            onChange={e => set({ seed: +e.target.value || 27 })}
          />
        </label>
        <button
          className="run"
          onClick={() => {
            setTab('replay');
            setT(0);
            setPlay(true);
          }}
        >
          Replay from the open ▶
        </button>
        <label>
          Save as experiment
          <input value={nm} placeholder="name (optional)" onChange={e => setNm(e.target.value)} />
        </label>
        <button
          className="sv"
          onClick={() => {
            save(nm);
            setNm('');
            say('Saved to Experiments ✓');
          }}
        >
          Save to Experiments
        </button>
      </aside>
      <div className="labmain">
        <h2 className="sr">Lab</h2>
        <section className="verdict" aria-live="polite">
          <div className={'stamp ' + stamp.c} key={stamp.t + preset} aria-hidden="true">
            {stamp.t}
          </div>
          <div className="seg" role="radiogroup" aria-label="How real is reality?">
            {SEG.map(s => (
              <button
                key={s[0]}
                role="radio"
                aria-checked={preset == s[0]}
                className={preset == s[0] ? 'on' : ''}
                onClick={() => set({ preset: s[0] })}
              >
                {s[1]}
              </button>
            ))}
          </div>
          <div>
            <span className="lab">On paper</span>
            <b className="big">{inr(cp, true)}</b>
          </div>
          <div className="riftmark" aria-hidden="true">
            <span>the rift</span>
            <i />
            <b>{inr(paper.net - real.net)}</b>
          </div>
          <div>
            <span className="lab">In reality · {pn}</span>
            <b className={'big ' + sgn(real.net)}>{inr(cr, true)}</b>
          </div>
          <p className="sentence">{sentence}</p>
          <div className="keep" title="Share of paper profit that survives frictions">
            <i style={{ width: Math.max(0, Math.min(100, kept ?? 0)) + '%' }} />
            <span>
              {kept == null
                ? 'paper P&L is already negative: nothing to keep'
                : kept < 0
                  ? 'the paper profit is wiped out, and then some'
                  : `reality keeps ${Math.round(kept)}% of the paper profit`}
            </span>
          </div>
        </section>
        {D.real && (
          <p className="realnote">
            <b>Real NSE minute bars</b> from your file: {D.sym.t}, {D.labels[0]} →{' '}
            {D.labels[D.length - 1]}, {D.length} sessions. Prices and volumes are real; the quoted
            spread is estimated and book depth is modelled from volume (see Data). Median minute
            volume ≈ {medv.toLocaleString('en-IN')} shares, so a {p.qty}-share order is{' '}
            {medv ? ((p.qty / medv) * 100).toFixed(1) : '–'}% of it.
          </p>
        )}
        {trip && t >= trip.t && (
          <div className="alarm">
            LOOKAHEAD TRIPWIRE · {hm(trip.t)} · {trip.m}
          </div>
        )}
        <nav className="tabs" role="tablist">
          {(['replay', 'orders', 'ledger', 'autopsy', 'arena', 'report', 'receipt'] as Tab[]).map(
            k => (
              <button
                key={k}
                role="tab"
                aria-selected={tab == k}
                className={tab == k ? 'on' : ''}
                onClick={() => setTab(k)}
              >
                {k}
              </button>
            ),
          )}
        </nav>
        {tab == 'replay' && (
          <section>
            <div className="clock">
              <b>{hm(t)} IST</b>
              <span>
                {D.sym.t} ₹{D[day].p[t].toFixed(2)} · {D[day].name} · tape{' '}
                {D[day].vo[t].toLocaleString('en-IN')} sh/min
              </span>
            </div>
            <RiftChart
              p={D[day].p}
              vo={D[day].vo}
              paper={paper}
              real={real}
              t={t}
              onScrub={i => {
                setPlay(false);
                setT(i);
              }}
            />
            <p className="legend">
              <i className="k1" /> reality <i className="k2" /> paper <i className="k3" /> the rift
              · ▲ buy ▼ sell · ringed = partial fill · bars = volume
            </p>
            <div className="ctl">
              <button
                onClick={() => {
                  if (t >= NT - 1) setT(0);
                  setPlay(x => !x);
                }}
              >
                {play ? '⏸ Pause' : '▶ Play'}
              </button>
              <button
                onClick={() => {
                  setPlay(false);
                  setT(x => Math.min(NT - 1, x + 1));
                }}
              >
                Step ⏭
              </button>
              <input
                type="range"
                min={0}
                max={NT - 1}
                value={t}
                onChange={e => {
                  setPlay(false);
                  setT(+e.target.value);
                }}
                aria-label="Replay clock"
              />
              <select value={speed} onChange={e => setSpeed(+e.target.value)} aria-label="Speed">
                <option value={5}>5×</option>
                <option value={20}>20×</option>
                <option value={60}>60×</option>
                <option value={200}>200×</option>
              </select>
            </div>
            <p className="kbd">
              Space play · ←/→ step (⇧ ×10) · 1–4 reality · T tour · drag the chart to scrub
            </p>
            <div className="kpis">
              {(
                [
                  ['Net (real)', inr(real.q.eq[t] - C0, true), sgn(real.q.eq[t] - C0)],
                  ['Realised', inr(real.q.rl[t], true), ''],
                  ['Unrealised', inr(real.q.ur[t], true), ''],
                  ['Costs paid', inr(real.q.fe[t]), ''],
                  ['Turnover', inr(fl.reduce((a: number, f: any) => a + f.px * f.q, 0)), ''],
                  ['Max drawdown', inr(md), ''],
                  ['Fill rate', Math.round(real.fillRate * 100) + '%', ''],
                  [
                    'Ledger',
                    rc < 0.01 ? '✓ exact' : '✗ ' + rc.toFixed(2),
                    rc < 0.01 ? 'pos' : 'neg',
                  ],
                ] as [string, string, string][]
              ).map(k => (
                <div key={k[0]} title={KD[k[0]]}>
                  <span>{k[0]}</span>
                  <b className={k[2]}>{k[1]}</b>
                </div>
              ))}
            </div>
            <div className="cols">
              <div>
                <h3>Order book at {hm(t)}</h3>
                <table className="bk">
                  <thead>
                    <tr>
                      <th>Bid qty</th>
                      <th>Bid</th>
                      <th>Ask</th>
                      <th>Ask qty</th>
                    </tr>
                  </thead>
                  <tbody>
                    {book.asks.map((a: number[], i: number) => (
                      <tr key={i}>
                        <td className="pos">{book.bids[i][1] > 1e8 ? '∞' : book.bids[i][1]}</td>
                        <td>{book.bids[i][0].toFixed(2)}</td>
                        <td>{a[0].toFixed(2)}</td>
                        <td className="neg">{a[1] > 1e8 ? '∞' : a[1]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="note">
                  Market orders walk these five levels; a limit order only takes levels at or inside
                  its limit.
                </p>
              </div>
              <div>
                <h3>Fills</h3>
                <table>
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Side</th>
                      <th>Qty</th>
                      <th>Price</th>
                      <th>Fee</th>
                      <th>
                        <span className="sr">Note</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {fl
                      .slice(-6)
                      .reverse()
                      .map((f: any, i: number) => (
                        <tr key={i}>
                          <td>{hm(f.t)}</td>
                          <td className={f.side == 'BUY' ? 'pos' : 'neg'}>{f.side}</td>
                          <td>{f.q}</td>
                          <td>{f.px.toFixed(2)}</td>
                          <td>{f.fee.toFixed(1)}</td>
                          <td>{f.part ? 'partial' : f.tag}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
                <h3>Events</h3>
                {ev.length ? (
                  ev
                    .slice(-4)
                    .reverse()
                    .map((e: any, i: number) => (
                      <p key={i} className="evt">
                        <b>
                          {hm(e.t)} {e.k}
                        </b>{' '}
                        {e.m}
                      </p>
                    ))
                ) : (
                  <p className="evt">Nothing unusual yet.</p>
                )}
              </div>
            </div>
          </section>
        )}
        {tab == 'orders' && (
          <section>
            <h3>Orders blotter</h3>
            <p className="note">
              Every order the strategy (or the broker) sent, and what happened to it. Orders only
              execute from the tick after they are sent, plus any delay you set.
            </p>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Sent</th>
                    <th>Side</th>
                    <th>Type</th>
                    <th>Qty</th>
                    <th>Filled</th>
                    <th>Status</th>
                    <th>Ended</th>
                    <th>Note</th>
                  </tr>
                </thead>
                <tbody>
                  {real.O.filter((o: any) => o.t0 <= t).map((o: any) => (
                    <tr key={o.id}>
                      <td>{o.id}</td>
                      <td>{hm(o.t0)}</td>
                      <td className={o.side == 'buy' ? 'pos' : 'neg'}>{o.side.toUpperCase()}</td>
                      <td>{o.type == 'lmt' ? 'LIMIT ' + o.lim.toFixed(2) : 'MARKET'}</td>
                      <td>{o.qty}</td>
                      <td>{o.filled}</td>
                      <td>{o.status}</td>
                      <td>{o.tEnd != null ? hm(o.tEnd) : '–'}</td>
                      <td>
                        {o.auto
                          ? 'broker auto square-off'
                          : o.forced
                            ? 'forced at close'
                            : o.flat
                              ? 'flatten'
                              : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        {tab == 'ledger' && (
          <section>
            <h3>Cash ledger</h3>
            {Math.abs(real.G.reduce((a: number, g: any) => a + g.a, 0) - real.net) < 0.01 && (
              <span className="stamp pos sm">Books balance ✓</span>
            )}
            <p className="note">
              Starting cash {inr(C0)}. Every trade and every fee line, with the running balance. At
              the close the ledger must equal the reported net P&L.
            </p>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Entry</th>
                    <th>Amount</th>
                    <th>Cash balance</th>
                  </tr>
                </thead>
                <tbody>
                  {led.slice(-40).map((g: any, i: number) => (
                    <tr key={i}>
                      <td>{hm(g.t)}</td>
                      <td className="lg">{g.d}</td>
                      <td className={sgn(g.a)}>{g.a.toFixed(2)}</td>
                      <td>{g.bal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="note">
              <b>Check at close:</b> Σ ledger ={' '}
              {inr(real.G.reduce((a: number, g: any) => a + g.a, 0))} · reported net P&L ={' '}
              {inr(real.net)} ·{' '}
              <span
                className={
                  Math.abs(real.G.reduce((a: number, g: any) => a + g.a, 0) - real.net) < 0.01
                    ? 'ok'
                    : 'neg'
                }
              >
                {Math.abs(real.G.reduce((a: number, g: any) => a + g.a, 0) - real.net) < 0.01
                  ? '✓ reconciles'
                  : '✗ off'}
              </span>
            </p>
          </section>
        )}
        {tab == 'autopsy' && (
          <section>
            <h3>Where did the paper profit go?</h3>
            {wf.rows.map((r: any, i: number) => (
              <div className={'wr' + (i == 0 || i == wf.rows.length - 1 ? ' tot' : '')} key={i}>
                <span>{r[0]}</span>
                <div className="bar">
                  <i className={sgn(r[1])} style={{ width: (Math.abs(r[1]) / mx) * 100 + '%' }} />
                </div>
                <b className={sgn(r[1])}>{inr(r[1], true)}</b>
              </div>
            ))}
            <p className="note">
              Paper = the same strategy with zero spread, no fees and instant fills, which is what
              simple paper trading assumes. Each line is measured from the realistic run’s fills;
              “missed fills & path changes” is whatever the other effects cannot explain.
            </p>
          </section>
        )}
        {tab == 'arena' && (
          <section>
            <h3>Arena: rule-based vs ML on identical unseen scenarios</h3>
            <p className="note">
              {D.real
                ? `${rsets.length} real instrument${rsets.length > 1 ? 's' : ''}. Every model is trained on the first part of each instrument’s sessions only, then judged on the later, unseen sessions.`
                : 'Four fictional equities × six sessions. Every model is trained on D1–D4 only, then judged on D5 and D6 of all four equities (8 unseen sessions).'}{' '}
              Uses your current order, size and cost settings.
            </p>
            <button
              className="run sm"
              onClick={() => {
                say('Running 288 simulations…');
                setTimeout(() => {
                  setArena(arenaAll(universe(), cfg));
                  addTrials(4);
                  say('Arena complete ✓');
                }, 30);
              }}
            >
              Run the arena (288 simulations)
            </button>
            {arena && (
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Strategy · reality</th>
                      <th>Train net</th>
                      <th>Unseen net ({arena[0].of} sessions)</th>
                      <th>Unseen paper</th>
                      <th>Kept</th>
                      <th>Survives</th>
                    </tr>
                  </thead>
                  <tbody>
                    {arena.map((r, i) => (
                      <tr key={i}>
                        <td>
                          {SN[r.s]} · {r.p}
                        </td>
                        <td className={sgn(r.tr)}>{inr(r.tr, true)}</td>
                        <td className={sgn(r.un)}>{inr(r.un, true)}</td>
                        <td>{inr(r.paper, true)}</td>
                        <td>{r.paper > 0 ? Math.round((r.un / r.paper) * 100) + '%' : '–'}</td>
                        <td>
                          {r.win}/{r.of}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="note">
              This data is synthetic with no hidden edge except trend regimes, so surviving is rare
              by design. The question the lab asks is not “who wins?” but “whose result is robust
              once frictions are real?”
            </p>
          </section>
        )}
        {tab == 'report' && (
          <section className="report">
            <h3>One-page report</h3>
            <p className="note">
              A shareable summary of this experiment. Copy it as Markdown, or save the page as a PDF
              with the artifact’s Export → PDF (the menus are hidden when printing).
            </p>
            <pre className="md">{mdText}</pre>
            <div className="row">
              <button
                className="run sm"
                onClick={() =>
                  copyText(mdText).then(ok =>
                    say(
                      ok
                        ? 'Report copied ✓'
                        : 'Clipboard blocked: select the text above and copy it by hand',
                    ),
                  )
                }
              >
                Copy as Markdown
              </button>
            </div>
          </section>
        )}
        {tab == 'receipt' && (
          <section>
            <h3>Replay receipt</h3>
            <dl className="rc">
              <dt>Run ID</dt>
              <dd>{runId}</dd>
              <dt>Dataset</dt>
              <dd>
                {D.real ? 'Real NSE minute bars (your file)' : VER} · {D.sym.t} · {D.hash}
                {D.real ? '' : ' · seed ' + p.seed}
              </dd>
              <dt>Ledger hash</dt>
              <dd>{real.hash}</dd>
              <dt>ML training</dt>
              <dd>
                {M.trainedOn}, {M.n} samples, chronological split, no access to D5–D7
              </dd>
            </dl>
            <div className="row">
              <button
                className="run sm"
                onClick={() => {
                  const x = simulate(D, day, strat, cfg, preset);
                  setVer(
                    x.hash == real.hash ? 'Identical ✓ — ' + x.hash : 'Different ✗ — ' + x.hash,
                  );
                  say(
                    x.hash == real.hash
                      ? 'Replay verified: identical ledger hash ✓'
                      : 'Hashes differ ✗',
                  );
                }}
              >
                Verify: re-run and compare
              </button>
              <button
                onClick={() =>
                  copyText(manifest).then(ok =>
                    say(
                      ok
                        ? 'Manifest copied ✓'
                        : 'Clipboard blocked: select the text and copy it by hand',
                    ),
                  )
                }
              >
                Copy experiment manifest (JSON)
              </button>
            </div>
            {ver && <p className="note">{ver}</p>}
            {msg && <p className="note">{msg}</p>}
            <h3>Disclosed execution assumptions</h3>
            <p className="note">
              Orders sent at minute t reach the book at t + delay (Realistic 1, Stress 2). Market
              orders walk a synthetic five-level book (depth grows 1×, 1.5×, 2×, 2.5×, 3× away from
              the touch); anything beyond five levels stays unfilled and the order is cancelled
              after 10 minutes. Limit orders fill only at or inside their limit and never worse. A
              small extra slippage in bps is added on top of the book-walk price, so depth impact
              and slippage both count against you (a deliberately conservative choice). In Fantasy
              mode there is no delay: the order fills against the same minute's book that the
              strategy just observed. Shorting is intraday only and, like long exposure, is capped
              at your capital × leverage. Minutes with no recorded volume (forward-filled quiet
              minutes in real data) get a book depth of one share, so orders there rarely fill.
              Unflattened positions are squared off by the “broker” at 15:20 for ₹50 + 18% GST per
              order, and anything left at 15:30 is closed at the touch. Costs are illustrative,
              taken from a public broker schedule (checked December 2026): brokerage min(₹20,
              0.03%), STT 0.025% sell side, NSE transaction charge 0.00307%, SEBI ₹10 per crore,
              stamp duty 0.003% buy side, GST 18%. Edit them in Settings. Capital ₹10,00,000.{' '}
              {D.real
                ? 'Prices and volumes are your real data; the quoted spread is an estimate (Roll, 1984) unless you set it, and book depth is a share of each minute’s real volume.'
                : 'Fictional data.'}{' '}
              Not advice.
            </p>
          </section>
        )}
      </div>
      {tour != null && (
        <Tour
          i={tour}
          steps={STEPS(fx!)}
          onBack={() => setTour(Math.max(0, tour - 1))}
          onNext={() => (tour >= 5 ? setTour(null) : setTour(tour + 1))}
          onExit={() => setTour(null)}
        />
      )}
    </div>
  );
}
