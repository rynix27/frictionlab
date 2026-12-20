import { useState } from 'react';
import { useApp } from './store';
import { parseBars } from './engine/api';
import type { RealSet } from './engine/api';
const n0 = (x: number) => Math.round(x).toLocaleString('en-IN');
function Card({ s, i }: { s: RealSet; i: number }) {
  const { updReal, delReal, pick, go } = useApp(),
    [arm, setArm] = useState(false),
    st = s.stats,
    nt = Math.max(1, Math.min(s.days.length - 1, Math.round(s.days.length * s.opts.train)));
  return (
    <div className="dcard">
      <div className="dh">
        <h3>{s.sym}</h3>
        <span>
          {st.from} → {st.to} · {st.daysKept} sessions · {nt} train / {st.daysKept - nt} unseen
        </span>
      </div>
      <dl className="qg">
        <div>
          <dt>Rows read</dt>
          <dd>{n0(st.rowsRead)}</dd>
        </div>
        <div>
          <dt>Duplicate minutes merged</dt>
          <dd>{n0(st.dupes)}</dd>
        </div>
        <div>
          <dt>Unreadable rows</dt>
          <dd>{n0(st.rowsBad)}</dd>
        </div>
        <div>
          <dt>Sessions found / kept</dt>
          <dd>
            {st.daysFound} / {st.daysKept}
          </dd>
        </div>
        <div>
          <dt>Empty minutes filled</dt>
          <dd>{st.fillPct.toFixed(1)}%</dd>
        </div>
        <div>
          <dt>Median minute volume</dt>
          <dd>{n0(st.medVol)} sh</dd>
        </div>
        <div>
          <dt>Bar stamps mark</dt>
          <dd>{st.endLabelled ? 'bar end' : 'bar start'}</dd>
        </div>
        <div>
          <dt>Estimated spread</dt>
          <dd>{st.spr.toFixed(1)} bps</dd>
        </div>
      </dl>
      {st.skipped.length > 0 && (
        <p className="note">Skipped from the same file: {st.skipped.join(' ')}</p>
      )}
      {st.dropped.length > 0 && (
        <p className="note">
          Dropped sessions:{' '}
          {st.dropped
            .slice(0, 6)
            .map(d => `${d.date} (${d.why})`)
            .join(', ')}
          {st.dropped.length > 6 ? ` and ${st.dropped.length - 6} more` : ''}.
        </p>
      )}
      <div className="fields">
        <label>
          Quote spread (bps)
          <input
            type="number"
            min={0.5}
            max={100}
            step={0.5}
            placeholder={`auto ${st.spr.toFixed(1)}`}
            value={s.opts.spread ?? ''}
            onChange={e =>
              updReal(s.id, {
                spread: e.target.value === '' ? null : Math.max(0.5, +e.target.value),
              })
            }
          />
          <small>blank = estimate</small>
        </label>
        <label>
          Liquidity at best price (% of minute volume)
          <input
            type="number"
            min={0.5}
            max={50}
            step={0.5}
            value={+(s.opts.part * 100).toFixed(1)}
            onChange={e =>
              updReal(s.id, { part: Math.max(0.005, Math.min(0.5, (+e.target.value || 3) / 100)) })
            }
          />
          <small>deeper levels grow from this</small>
        </label>
        <label>
          Training share of sessions (%)
          <input
            type="number"
            min={20}
            max={90}
            step={5}
            value={Math.round(s.opts.train * 100)}
            onChange={e =>
              updReal(s.id, { train: Math.max(0.2, Math.min(0.9, (+e.target.value || 60) / 100)) })
            }
          />
          <small>earliest sessions, in order</small>
        </label>
      </div>
      <div className="row">
        <button
          className="run sm"
          onClick={() => {
            pick(4 + i);
            go('lab');
          }}
        >
          Use in the Lab
        </button>
        {arm ? (
          <>
            <button className="danger" onClick={() => delReal(s.id)}>
              Yes, remove {s.sym}
            </button>
            <button onClick={() => setArm(false)}>Cancel</button>
          </>
        ) : (
          <button onClick={() => setArm(true)}>Remove</button>
        )}
      </div>
    </div>
  );
}
export default function Data() {
  const { rsets, addReal, say, realOnly, setRealOnly } = useApp(),
    [txt, setTxt] = useState(''),
    [tz, setTz] = useState<'IST' | 'UTC'>('IST'),
    [err, setErr] = useState(''),
    [busy, setBusy] = useState(false);
  const run = (text: string, file: string) => {
    setErr('');
    setBusy(true);
    setTimeout(() => {
      try {
        const out = parseBars(text, file, tz);
        addReal(out);
        say(`Imported ${out.map(o => o.sym).join(', ')} ✓`);
        setTxt('');
      } catch (e: any) {
        setErr(e.message || String(e));
      }
      setBusy(false);
    }, 30);
  };
  const onFile = async (f: File) => {
    if (f.size > 40e6) {
      setErr('That file is larger than 40 MB. Export a shorter date range.');
      return;
    }
    run(await f.text(), f.name);
  };
  return (
    <section>
      <h2 className="pg">Your real data</h2>
      <p className="note">
        Bring real minute bars and FrictionLab replays them as sessions.{' '}
        <b>Everything stays in your browser</b>: the file is parsed on your device and never
        uploaded.
      </p>
      <div className="drop">
        <label>
          Minute-bar file (CSV, TSV or TXT)
          <input
            type="file"
            accept=".csv,.tsv,.txt,text/csv,text/plain"
            disabled={busy}
            onChange={e => {
              const f = e.target.files?.[0];
              if (f) onFile(f);
              e.target.value = '';
            }}
          />
        </label>
        <label>
          Timestamps without a timezone are
          <select value={tz} onChange={e => setTz(e.target.value as 'IST' | 'UTC')}>
            <option value="IST">Indian Standard Time</option>
            <option value="UTC">UTC</option>
          </select>
        </label>
        <label>
          …or paste CSV text
          <textarea
            className="ws"
            value={txt}
            onChange={e => setTxt(e.target.value)}
            placeholder={
              'datetime,open,high,low,close,volume\n2025-03-03 09:15:00,2411.5,2414.0,2410.2,2413.1,18420'
            }
          />
        </label>
        <div className="row">
          <button
            className="run sm"
            disabled={busy || !txt.trim()}
            onClick={() => run(txt, 'pasted.csv')}
          >
            {busy ? 'Importing…' : 'Import pasted text'}
          </button>
        </div>
        {err && (
          <p className="alarm" role="alert">
            {err}
          </p>
        )}
      </div>
      {rsets.length > 0 && (
        <label className="inl realonly">
          <input type="checkbox" checked={realOnly} onChange={e => setRealOnly(e.target.checked)} />{' '}
          Real data only: hide the fictional instruments and the demo tour everywhere
        </label>
      )}
      {rsets.map((s, i) => (
        <Card key={s.id} s={s} i={i} />
      ))}
      {!rsets.length && (
        <p className="note">
          No real data imported yet. The Lab is using the four built-in fictional instruments.
        </p>
      )}
      <h3>Format</h3>
      <ul className="ins small">
        <li>
          A header row with a <b>date</b> or <b>datetime</b> column and{' '}
          <b>open, high, low, close</b>; <b>volume</b> is strongly recommended. An optional{' '}
          <b>symbol</b> column lets one file hold up to 8 instruments.
        </li>
        <li>
          Times: ISO (<code>2025-03-03 09:15:00</code>, with or without <code>+05:30</code> or{' '}
          <code>Z</code>), <code>20150703</code> plus <code>09:16:00</code>, day-first dates like{' '}
          <code>03-07-2015</code>, or Unix epoch seconds or milliseconds.
        </li>
        <li>
          Each usable session needs at least 70% of the 375 market minutes (09:15–15:30 IST).
          Duplicate minutes are merged (the last row wins), minutes with no trades are carried
          forward with zero volume, and partial days are dropped and listed.
        </li>
        <li>
          You need at least 4 usable sessions; the lab keeps the latest 80. The earliest 60% become
          training sessions and the rest are unseen, always in time order.
        </li>
      </ul>
      <h3>What is real and what is modelled</h3>
      <p className="note">
        <b>Real:</b> prices, volumes and the structure of every session. <b>Modelled:</b> the quoted
        bid-ask spread and the order book. Free minute data contains no quotes or depth, so the
        spread is estimated from the bid-ask bounce in your prices (Roll, 1984; floored at one tick)
        unless you set it, and book depth is a share of each minute’s real volume. A paid depth feed
        is the only way to remove this, and the lab says so wherever it shows real data.
      </p>
    </section>
  );
}
