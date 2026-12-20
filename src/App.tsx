import { useMemo, useState } from 'react';
import { Provider, useApp } from './store';
import { NT, SYMS, makeData } from './engine/api';
import Lab from './Lab';
import { Dashboard, Studio, Experiments, Settings } from './Pages';
import Evidence from './Evidence';
import { storageOk } from './store';
import Data from './Data';
import { VER } from './engine/api';
const NAV: [string, string, string][] = [
  ['dashboard', 'Dashboard', 'Home'],
  ['lab', 'Lab', 'Lab'],
  ['data', 'Data', 'Data'],
  ['studio', 'Strategy Studio', 'Studio'],
  ['experiments', 'Experiments', 'Runs'],
  ['evidence', 'Evidence', 'Proof'],
  ['settings', 'Settings', 'Setup'],
];
function Ticker() {
  const [paused, setPaused] = useState(false),
    { p, cust, rsets } = useApp(),
    t = useMemo(
      () =>
        p.sym >= 4 && rsets.length
          ? rsets.map(r => {
              const d = r.days[r.days.length - 1];
              return { t: r.sym, px: d.p[NT - 1], ch: (d.p[NT - 1] / d.p[0] - 1) * 100 };
            })
          : SYMS.map((s, i) => {
              const D = makeData(p.seed, cust, i),
                d = D[Math.min(p.day, D.length - 1)];
              return { t: s.t, px: d.p[NT - 1], ch: (d.p[NT - 1] / d.p[0] - 1) * 100 };
            }),
      [p.seed, cust, p.day, p.sym, rsets],
    );
  return (
    <div
      className="ticker"
      role="marquee"
      aria-label="Fictional market ticker: day close and change"
    >
      <button className="tkp" aria-pressed={paused} onClick={() => setPaused(x => !x)}>
        {paused ? '▶ Resume ticker' : '⏸ Pause ticker'}
      </button>
      <div className={'trk' + (paused ? ' paused' : '')}>
        {[0, 1, 2, 3].map(k => (
          <span className="grp" key={k}>
            {t.map(x => (
              <span key={x.t}>
                <b>{x.t}</b> ₹{x.px.toFixed(2)}{' '}
                <em className={x.ch < 0 ? 'neg' : 'pos'}>
                  {x.ch < 0 ? '▼' : '▲'} {Math.abs(x.ch).toFixed(2)}%
                </em>
              </span>
            ))}
          </span>
        ))}
      </div>
    </div>
  );
}
function Shell() {
  const { page, exps, D, toast } = useApp(),
    pg = NAV.some(n => n[0] == page) ? page : 'dashboard';
  return (
    <div className="app">
      <nav className="nav">
        <h1>
          Friction<i>Lab</i>
        </h1>

        {NAV.map(n => (
          <a
            key={n[0]}
            href={'#' + n[0]}
            className={pg == n[0] ? 'on' : ''}
            aria-current={pg == n[0] ? 'page' : undefined}
          >
            <span className="lg2">{n[1]}</span>
            <span className="sh">{n[2]}</span>
            {n[0] == 'experiments' && exps.length > 0 && <sup>{exps.length}</sup>}
          </a>
        ))}
      </nav>
      <main className="content">
        <Ticker />
        {!storageOk && (
          <p className="storewarn" role="note">
            Browser storage is blocked in this window, so experiments, settings and imported data
            last only until you reload. Use Settings › Workspace backup to keep your work.
          </p>
        )}
        {pg == 'dashboard' && <Dashboard />}
        {pg == 'lab' && <Lab />}
        {pg == 'data' && <Data />}
        {pg == 'studio' && <Studio />}
        {pg == 'experiments' && <Experiments />}
        {pg == 'evidence' && <Evidence />}
        {pg == 'settings' && <Settings />}
        {toast && (
          <div className="toast" role="status">
            {toast}
          </div>
        )}
      </main>
    </div>
  );
}
export default function App() {
  return (
    <Provider>
      <Shell />
    </Provider>
  );
}
