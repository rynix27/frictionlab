import { useState } from 'react';
import { DAYS, RATES, SYMS, simulate, sweep } from './engine/api';
import { useApp, runExp } from './store';
import { BROKERS } from './brokers';
import { copyText } from './fmt';
import type { Exp } from './store';
import type { StratId } from './engine/types';
const inr = (x: number, s = false) =>
  (x < 0 ? '−' : s && x > 0 ? '+' : '') + '₹' + Math.abs(Math.round(x)).toLocaleString('en-IN');
const SN: Record<string, string> = {
    ma: 'Rule (MA)',
    mr: 'Mean reversion',
    ml: 'Logistic ML',
    tree: 'Decision tree',
    gbm: 'Gradient boosting',
    peek: 'Hindsight Hero',
  },
  sg = (x: number) => (x < 0 ? 'neg' : 'pos');
const sum = (a: Exp[], k: 'paper' | 'real' | 'fees') => a.reduce((x, e) => x + e[k], 0);
const dl = (e: Exp) =>
  e.sn
    ? e.sn + ' ' + e.dn.split(' ')[0]
    : (SYMS[e.p.sym || 0]?.t || '?') + ' ' + (DAYS[e.p.day] || '').split(' ')[0];
function Bars({ xs }: { xs: Exp[] }) {
  const mx = Math.max(...xs.flatMap(e => [Math.abs(e.paper), Math.abs(e.real)]), 1),
    W = 720,
    H = 230,
    z = H / 2,
    w = W / xs.length,
    Y = (v: number) => (v / mx) * (z - 22);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="bars"
      role="img"
      aria-label="Paper versus reality per experiment"
    >
      <line x1="0" x2={W} y1={z} y2={z} stroke="var(--ink)" />
      {xs.map((e, i) => {
        const x = i * w + w * 0.14,
          bw = w * 0.34;
        return (
          <g key={e.id}>
            <rect
              x={x}
              width={bw}
              y={Math.min(z, z - Y(e.paper))}
              height={Math.abs(Y(e.paper))}
              fill="none"
              stroke="var(--mut)"
              strokeDasharray="3 2"
            />
            <rect
              x={x + bw + 2}
              width={bw}
              y={Math.min(z, z - Y(e.real))}
              height={Math.abs(Y(e.real))}
              fill={e.real < 0 ? 'var(--rift)' : 'var(--moss)'}
            />
            <text x={x + bw} y={H - 4} textAnchor="middle" fontSize="10" fill="var(--mut)">
              {dl(e)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
export function Dashboard() {
  const { exps, starter, go, open, trials, startTour } = useApp();
  if (!exps.length)
    return (
      <section>
        <div className="hero">
          <h2>The honest paper-trading lab.</h2>
          <p>
            Replay fictional Indian intraday sessions and see what spread, book depth, delay and
            fees leave of your idea. Built for Aarav, who is tired of strategies that only work on
            paper.
          </p>
        </div>
        <div className="empty">
          <h2>Your lab is empty.</h2>
          <p>
            Aarav’s question is simple: <i>will my strategy survive reality?</i> Start with a
            starter pack: four strategies (rule, mean reversion, logistic ML, decision tree) on the
            unseen sessions of all four fictional equities under realistic frictions, saved as 32
            experiments you can open, compare and verify.
          </p>
          <button className="run sm" onClick={startTour}>
            ▶ Take the 60-second tour
          </button>{' '}
          <button onClick={starter}>Run the starter pack</button>{' '}
          <button onClick={() => go('lab')}>Open the Lab</button>
        </div>
      </section>
    );
  const rs = exps.filter(e => e.p.strat != 'peek' && e.p.preset != 'fantasy'),
    P = sum(rs, 'paper'),
    R = sum(rs, 'real'),
    F = sum(rs, 'fees'),
    prof = rs.filter(e => e.paper > 0),
    flips = prof.filter(e => e.real <= 0).length,
    score = rs.length ? Math.round((rs.filter(e => e.real > 0).length / rs.length) * 100) : 0,
    w = [...rs].sort((a, b) => b.paper - b.real - (a.paper - a.real))[0];
  const by = (['ma', 'mr', 'ml', 'tree'] as StratId[])
    .map(
      s =>
        [
          s,
          sum(
            rs.filter(e => e.p.strat == s),
            'real',
          ),
        ] as [StratId, number],
    )
    .filter(x => rs.some(e => e.p.strat == x[0]))
    .sort((a, b) => b[1] - a[1]);
  const K: [string, string, string][] = [
    ['Experiments', String(exps.length), ''],
    ['Paper total', inr(P, true), sg(P)],
    ['Reality total', inr(R, true), sg(R)],
    ['Fees & taxes', inr(F), ''],
    ['Profits that vanished', `${flips}/${prof.length}`, flips ? 'neg' : ''],
    ['Reality score', score + '%', score >= 50 ? 'pos' : 'neg'],
    ['Tripwire catches', String(exps.filter(e => e.trip).length), ''],
    ['Trials logged', String(trials), trials > 40 ? 'neg' : ''],
  ];
  return (
    <section>
      <div className="hero">
        <h2>The honest paper-trading lab.</h2>
        <p>
          Replay fictional Indian intraday sessions and see what spread, book depth, delay and fees
          leave of your idea. Built for Aarav, who is tired of strategies that only work on paper.
        </p>
        <button className="run sm" onClick={startTour}>
          ▶ Take the 60-second tour
        </button>
      </div>
      <div className="kpis big">
        {K.map(k => (
          <div key={k[0]}>
            <span>{k[0]}</span>
            <b className={k[2]}>{k[1]}</b>
          </div>
        ))}
      </div>
      <div className="cols">
        <div>
          <h3>Paper vs reality, latest 12</h3>
          <Bars xs={[...exps].slice(0, 12).reverse()} />
          <p className="legend">
            Dashed outline = paper P&L · solid = reality. Reality score = share of non-fantasy
            experiments that still made money.
          </p>
        </div>
        <div>
          <h3>What the lab is telling you</h3>
          <ul className="ins">
            {flips > 0 && (
              <li>
                <b>
                  {flips} of {prof.length}
                </b>{' '}
                experiments that made money on paper lost money in reality.
              </li>
            )}
            {w && (
              <li>
                Biggest rift: <b>{w.name}</b>. Paper {inr(w.paper, true)}, reality{' '}
                {inr(w.real, true)}.
              </li>
            )}
            <li>
              Fees and taxes alone took <b>{inr(F)}</b> across {rs.length} realistic runs.
            </li>
            {by.length > 1 && (
              <li>
                Best strategy in reality so far: <b>{SN[by[0][0]]}</b> ({inr(by[0][1], true)}).
                Worst: {SN[by[by.length - 1][0]]} ({inr(by[by.length - 1][1], true)}).
              </li>
            )}
            {trials > 0 && (
              <li>
                You have logged <b>{trials}</b> trials. The more configurations you try, the
                likelier your best result is luck (Bailey et al., 2014). Check winners on unseen
                sessions.
              </li>
            )}
            {score < 50 && (
              <li>
                Fewer than half your experiments survive reality. Try the Strategy Studio sweep
                before adding capital to any idea.
              </li>
            )}
          </ul>
        </div>
      </div>
      <h3>Recent experiments</h3>
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Paper</th>
            <th>Reality</th>
            <th>Fees</th>
            <th>
              <span className="sr">Open</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {exps.slice(0, 6).map(e => (
            <tr key={e.id}>
              <td>{e.name}</td>
              <td>{inr(e.paper, true)}</td>
              <td className={sg(e.real)}>{inr(e.real, true)}</td>
              <td>{inr(e.fees)}</td>
              <td>
                <button onClick={() => open(e)}>Open in Lab</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
export function Experiments() {
  const { exps, remove, clear, open, go, verify } = useApp();
  const [ok, setOk] = useState<Record<string, string>>({}),
    [msg, setMsg] = useState(''),
    [arm, setArm] = useState(false);
  const csv = () => {
    const t = [
      'name,session,strategy,assumptions,paper,real,fees,fill,hash',
      ...exps.map(e =>
        [
          e.name,
          dl(e),
          e.p.strat,
          e.p.preset,
          Math.round(e.paper),
          Math.round(e.real),
          Math.round(e.fees),
          Math.round(e.fill * 100) + '%',
          e.hash,
        ].join(','),
      ),
    ].join('\n');
    copyText(t).then(ok =>
      setMsg(ok ? 'CSV copied to clipboard.' : 'Clipboard blocked by the browser.'),
    );
  };
  if (!exps.length)
    return (
      <section className="empty">
        <h2>No saved experiments.</h2>
        <p>Save one from the Lab, or run the starter pack on the Dashboard.</p>
        <button onClick={() => go('lab')}>Open the Lab</button>
      </section>
    );
  return (
    <section>
      <h2 className="pg">Experiments</h2>
      <div className="row">
        <button onClick={csv}>Copy as CSV</button>
        {arm ? (
          <>
            <button
              className="danger"
              onClick={() => {
                clear();
                setArm(false);
              }}
            >
              Yes, delete all {exps.length}
            </button>
            <button onClick={() => setArm(false)}>Cancel</button>
          </>
        ) : (
          <button onClick={() => setArm(true)}>Delete all</button>
        )}
        {msg && <span className="note">{msg}</span>}
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Session</th>
              <th>Strategy</th>
              <th>Reality set</th>
              <th>Paper</th>
              <th>Reality</th>
              <th>Kept</th>
              <th>Fees</th>
              <th>Ledger hash</th>
              <th>
                <span className="sr">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {exps.map(e => (
              <tr key={e.id}>
                <td>{e.name}</td>
                <td>{dl(e)}</td>
                <td>{SN[e.p.strat]}</td>
                <td>{e.p.preset}</td>
                <td>{inr(e.paper, true)}</td>
                <td className={sg(e.real)}>{inr(e.real, true)}</td>
                <td>{e.paper > 0 ? Math.round((e.real / e.paper) * 100) + '%' : '–'}</td>
                <td>{inr(e.fees)}</td>
                <td>{e.hash}</td>
                <td className="act">
                  <button onClick={() => open(e)}>Open</button>
                  <button onClick={() => setOk(o => ({ ...o, [e.id]: verify(e) }))}>
                    {ok[e.id] || 'Verify'}
                  </button>
                  <button onClick={() => remove(e.id)}>✕</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="note">
        Verify re-runs the stored seed, parameters, rates and assumptions and compares the ledger
        hash.
      </p>
    </section>
  );
}
export function Studio() {
  const { p, set, D, cfg, cust, setCust, addTrials, say } = useApp();
  const [g, setG] = useState<ReturnType<typeof sweep> | null>(null),
    [sc, setSc] = useState(cust || { vol: 2, depth: 0.5, spread: 2 });
  const FS = [3, 5, 8, 12],
    WS = [15, 20, 30, 45],
    run = () => {
      say('Running 16 trials…');
      setTimeout(() => {
        setG(sweep(D, cfg, FS, WS));
        addTrials(16);
        say('Sweep complete ✓');
      }, 30);
    },
    mx = g ? Math.max(...g.cells.map(c => Math.abs(c.un)), 1) : 1;
  const nf = (k: 'fast' | 'slow' | 'sl' | 'tp' | 'hold' | 'zk', l: string, h: string, st = 1) => (
    <label key={k}>
      {l}
      <input
        type="number"
        min={0}
        step={st}
        value={p[k]}
        onChange={e => set({ [k]: Math.max(0, +e.target.value || 0) })}
      />
      <small>{h}</small>
    </label>
  );
  const res =
    cust && D.length > 6
      ? (['ma', 'mr', 'ml', 'tree'] as StratId[]).map(
          s =>
            [s, simulate(D, 6, s, cfg, 'fantasy').net, simulate(D, 6, s, cfg, 'real').net] as const,
        )
      : null;
  return (
    <section>
      <h2 className="pg">Strategy Studio</h2>
      <h3>Configurable rule strategies</h3>
      <div className="fields">
        {nf('fast', 'Fast average (min)', 'MA crossover, default 5')}
        {nf('slow', 'Slow / lookback (min)', 'MA and mean reversion, default 20')}
        {nf('zk', 'Entry z-score', 'mean reversion, default 1.5', 0.1)}
        {nf('sl', 'Stop-loss (bps)', '0 = off')}
        {nf('tp', 'Take-profit (bps)', '0 = off')}
        {nf('hold', 'Max hold (min)', '0 = off')}
      </div>
      <div className="row">
        <button onClick={() => set({ fast: 5, slow: 20, sl: 0, tp: 0, hold: 0, zk: 1.5 })}>
          Baseline 5/20
        </button>
        <button onClick={() => set({ fast: 3, slow: 15, sl: 25, tp: 40, hold: 15 })}>
          Scalper 3/15 + exits
        </button>
        <button onClick={() => set({ fast: 12, slow: 45, sl: 0, tp: 0, hold: 0 })}>
          Slow trend 12/45
        </button>
      </div>
      <p className="note">
        Pick the strategy itself (rule, mean reversion, logistic ML or decision tree) in the Lab.
        The ML models train on D1–D4 only. Every decision uses only data up to the current minute.
      </p>
      <h3>Parameter sweep with a selection-bias check</h3>
      <p className="note">
        Tries every fast/slow pair on the current equity under realistic frictions. Each cell shows
        the net on the <b>unseen</b> sessions (D5–D6) and, in small print, the training net (D1–D4).
        The ★ marks what a trader would have picked from training alone.
      </p>
      <button className="run sm" onClick={run}>
        Run sweep (16 trials)
      </button>
      {g && (
        <>
          <table className="heat">
            <thead>
              <tr>
                <th>fast ╲ slow</th>
                {WS.map(w => (
                  <th key={w}>{w}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {FS.map((f, i) => (
                <tr key={f}>
                  <th>{f}</th>
                  {WS.map((w, j) => {
                    const c = g.cells[i * WS.length + j];
                    return (
                      <td
                        key={j}
                        onClick={() => set({ fast: f, slow: w })}
                        className={sg(c.un)}
                        style={{
                          background: `color-mix(in srgb, var(${c.un < 0 ? '--rift' : '--moss'}) ${Math.round((Math.abs(c.un) / mx) * 55)}%, transparent)`,
                          outline: p.fast == f && p.slow == w ? '2px solid var(--ink)' : 'none',
                        }}
                      >
                        {c === g.best ? '★ ' : ''}
                        {inr(c.un, true)}
                        <small>{inr(c.tr, true)} train</small>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="ins sel2">
            Best on training:{' '}
            <b>
              fast {g.best.f} / slow {g.best.w}
            </b>{' '}
            earned {inr(g.best.tr, true)} on D1–D4. On unseen sessions it earned{' '}
            <b className={sg(g.best.un)}>{inr(g.best.un, true)}</b> and ranks{' '}
            <b>
              #{g.rank} of {g.n}
            </b>
            .{' '}
            {g.rank > g.n / 4
              ? 'The configuration that looked best in training is not the best out of sample. This is the backtest-overfitting trap: the more configurations you try, the likelier the winner is luck (Bailey et al., 2014).'
              : 'Here the training winner also holds up out of sample, but it is one result on one equity: check the other equities in the Arena.'}
          </p>
        </>
      )}
      <h3>Scenario builder</h3>
      <p className="note">
        Invent your own bad day. It becomes session D7, an extra unseen session for the Lab. The ML
        models never train on it.
      </p>
      <div className="fields">
        {(['vol', 'depth', 'spread'] as const).map(k => (
          <label key={k}>
            {{ vol: 'Volatility ×', depth: 'Book depth ×', spread: 'Spread ×' }[k]}:{' '}
            <b>{sc[k].toFixed(1)}</b>
            <input
              type="range"
              min={0.2}
              max={4}
              step={0.1}
              value={sc[k]}
              onChange={e => setSc({ ...sc, [k]: +e.target.value })}
            />
          </label>
        ))}
      </div>
      <div className="row">
        <button
          className="run sm"
          disabled={!!D.real}
          title={D.real ? 'Available for fictional instruments' : ''}
          onClick={() => setCust(sc)}
        >
          {cust ? 'Update D7' : 'Create D7'}
        </button>
        {cust && <button onClick={() => setCust(null)}>Remove D7</button>}
      </div>
      {res && (
        <table>
          <thead>
            <tr>
              <th>D7 custom session</th>
              <th>Paper</th>
              <th>Reality</th>
            </tr>
          </thead>
          <tbody>
            {res.map(r => (
              <tr key={r[0]}>
                <td>{SN[r[0]]}</td>
                <td>{inr(r[1], true)}</td>
                <td className={sg(r[2])}>{inr(r[2], true)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
export function Settings() {
  const { rates, setRates, theme, setTheme, resetAll, exportWs, importWs, say } = useApp(),
    [arm, setArm] = useState(false),
    [ws, setWs] = useState('');
  const f = (k: keyof typeof RATES, l: string, sc: number, st: number) => (
    <label key={k}>
      {l}
      <input
        type="number"
        step={st}
        value={+(rates[k] * sc).toPrecision(6)}
        onChange={e => setRates({ ...rates, [k]: (+e.target.value || 0) / sc })}
      />
    </label>
  );
  return (
    <section>
      <h2 className="pg">Settings</h2>
      <h3>Cost model (illustrative)</h3>
      <p className="note">
        Rates are editable assumptions, not advice. Check your broker’s current schedule before
        relying on any number. Saved experiments keep the rates they were run with.
      </p>
      <div className="fields">
        {f('brk', 'Brokerage (% of value)', 100, 0.001)}
        {f('cap', 'Brokerage cap (₹/order)', 1, 1)}
        {f('bmin', 'Minimum brokerage (₹/order)', 1, 1)}
        {f('stt', 'STT, sell side (%)', 100, 0.001)}
        {f('ex', 'Exchange charge (%)', 100, 0.0001)}
        {f('sebi', 'SEBI (₹ per crore)', 1e7, 1)}
        {f('stamp', 'Stamp duty, buy side (%)', 100, 0.001)}
        {f('gst', 'GST on brokerage + fees (%)', 100, 1)}
        {f('sqoff', 'Broker auto square-off (₹ per order)', 1, 1)}
      </div>
      <h3>Broker profiles</h3>
      <div className="row">
        {BROKERS.map(b => (
          <button
            key={b.id}
            className={
              Object.entries(b.rates).every(([k, v]) => (rates as any)[k] === v) ? 'sel' : ''
            }
            onClick={() => setRates({ ...rates, ...b.rates })}
          >
            {b.name}
          </button>
        ))}
      </div>
      {BROKERS.map(
        b =>
          Object.entries(b.rates).every(([k, v]) => (rates as any)[k] === v) && (
            <p key={b.id} className="note">
              {b.note}
            </p>
          ),
      )}
      <p className="note">
        Upstox is not offered as a profile: its own pages list conflicting brokerage (0.1% and
        0.05%) and exchange charges, so enter its rates by hand. Profiles were checked in December
        2026 and brokers change fees, so confirm yours.
      </p>
      <div className="row">
        <button onClick={() => setRates(RATES)}>Restore defaults</button>
      </div>
      <h3>Appearance</h3>
      <div className="row">
        {['system', 'light', 'dark'].map(t => (
          <button key={t} className={theme == t ? 'sel' : ''} onClick={() => setTheme(t)}>
            {t}
          </button>
        ))}
      </div>
      <h3>Workspace backup</h3>
      <p className="note">
        Experiments, settings and cost rates live only in this browser. Copy them out to keep a
        backup or move devices, and paste them back to restore. Imported real data is not included:
        re-import your files on the Data page.
      </p>
      <div className="row">
        <button
          onClick={() =>
            copyText(exportWs()).then(ok => {
              if (ok) say('Workspace copied ✓');
              else {
                setWs(exportWs());
                say('Clipboard blocked: the JSON is in the box below, copy it by hand');
              }
            })
          }
        >
          Copy workspace JSON
        </button>
      </div>
      <textarea
        className="ws"
        value={ws}
        onChange={e => setWs(e.target.value)}
        placeholder="Paste a workspace JSON here to restore it"
      />
      <div className="row">
        <button
          disabled={!ws.trim()}
          onClick={() =>
            say(importWs(ws) ? 'Workspace restored ✓' : 'That is not a valid workspace')
          }
        >
          Restore from pasted JSON
        </button>
      </div>
      <h3>Data</h3>
      <p className="note">
        Everything is stored only in this browser. No account, no server, no real market data, no
        real money.
      </p>
      <div className="row">
        {arm ? (
          <>
            <button
              className="danger"
              onClick={() => {
                resetAll();
                setArm(false);
              }}
            >
              Yes, erase everything
            </button>
            <button onClick={() => setArm(false)}>Cancel</button>
          </>
        ) : (
          <button onClick={() => setArm(true)}>Reset everything</button>
        )}
      </div>
    </section>
  );
}
