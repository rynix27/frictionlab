import { useEffect, useRef, useState } from 'react';
import { NT, fit, makeData, simulate } from './engine/api';
import { DEF, mkCfg } from './store';
import { hm, inr } from './fmt';
export function facts(seed: number, cust: any, rates: any) {
  const base = { ...DEF, seed },
    D = makeData(seed, cust, 3),
    c = mkCfg(base, fit(D), rates),
    N = makeData(seed, cust, 2),
    cn = mkCfg(base, fit(N), rates);
  const a = simulate(D, 5, 'tree', c, 'fantasy'),
    b = simulate(D, 5, 'tree', c, 'real'),
    k = simulate(D, 5, 'peek', c, 'real'),
    m1 = simulate(D, 4, 'ma', c, 'fantasy'),
    m2 = simulate(D, 4, 'ma', c, 'real');
  let th: any = null;
  for (const s of ['tree', 'ma', 'mr'] as const) {
    const r = simulate(N, 5, s, cn, 'stress'),
      pf = r.F.find(f => f.part),
      ce = r.E.find(e => e.k == 'CANCEL');
    if (pf || ce) {
      th = { s, pf, ce, r };
      break;
    }
  }
  return { a, b, k, m1, m2, th, trip: k.E.find(e => e.k == 'TRIPWIRE') };
}
export type Step = { k: string; set: any; tab: string; t: number; say: string };
export const STEPS = (f: ReturnType<typeof facts>): Step[] => [
  {
    k: 'Paper says yes',
    set: { strat: 'tree', day: 5, preset: 'fantasy' },
    tab: 'replay',
    t: NT - 1,
    say: `On paper, this decision-tree strategy makes ${inr(f.a.net, true)} on a thin, volatile day in Sahyadri Steel. A normal paper-trading app would stop here and say “ship it”.`,
  },
  {
    k: 'Switch on reality',
    set: { preset: 'real' },
    tab: 'replay',
    t: NT - 1,
    say: `Same strategy, same day, now with spread, a one-minute delay, a real five-level book and Indian fees: ${inr(f.b.net, true)}. It traded ${f.b.F.length} times and paid ${inr(f.b.fees)} in fees. The hatched gap is the rift.`,
  },
  {
    k: 'A thin book',
    set: { sym: 2, strat: f.th?.s || 'tree', day: 5, preset: 'stress' },
    tab: 'replay',
    t: f.th?.pf?.t ?? f.th?.ce?.t ?? NT - 1,
    say: f.th
      ? `On Nimbus Retail the book is tiny. At ${hm(f.th.pf?.t ?? f.th.ce?.t ?? 0)} ${f.th.pf ? 'an order could only be filled in pieces (the ringed marker)' : 'an order timed out unfilled'}. Open the Orders tab to see every partial fill and cancel.`
      : 'Thin books fill orders in pieces and cancel what is left. The Orders tab shows each one.',
  },
  {
    k: 'Can it cheat?',
    set: { sym: 3, strat: 'peek', day: 5, preset: 'real' },
    tab: 'replay',
    t: f.trip?.t ?? 0,
    say: `“Hindsight Hero” tries to read prices from the future. The tripwire blocks it at ${hm(f.trip?.t ?? 0)} and halts it. Strategies only ever see the past, and a test proves changing the future never changes a past decision.`,
  },
  {
    k: 'Same lab, different verdict',
    set: { sym: 3, strat: 'ma', day: 4, preset: 'real' },
    tab: 'autopsy',
    t: NT - 1,
    say: `A slow trend-follower on a trending day keeps ${inr(f.m2.net, true)} of ${inr(f.m1.net, true)} on paper with just ${f.m2.F.length} trades. The lab is not rigged to lose: it separates fragile ideas from robust ones.`,
  },
  {
    k: 'Do the books balance?',
    set: {},
    tab: 'ledger',
    t: NT - 1,
    say: 'Every trade and fee line is in the cash ledger and the total equals the reported net P&L to the paisa. Tests check this for every strategy and every assumption set. Now try your own idea.',
  },
];
export default function Tour({
  i,
  steps,
  onBack,
  onNext,
  onExit,
}: {
  i: number;
  steps: Step[];
  onBack: () => void;
  onNext: () => void;
  onExit: () => void;
}) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.key == 'Escape') onExit();
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, [onExit]);
  const s = steps[i],
    [min, setMin] = useState(false),
    ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLButtonElement>('button.run')?.focus();
    return () => prev?.focus?.();
  }, []);
  if (min)
    return (
      <div className="tour min" role="dialog" aria-label="Guided tour (minimised)">
        <b>
          Tour {i + 1}/{steps.length}: {s.k}
        </b>
        <button onClick={() => setMin(false)}>Show</button>
        <button className="ghost" onClick={onExit}>
          ✕
        </button>
      </div>
    );
  return (
    <div className="tour" ref={ref} role="dialog" aria-live="polite" aria-label="Guided tour">
      <div className="dots">
        {steps.map((_, j) => (
          <i key={j} className={j == i ? 'on' : j < i ? 'done' : ''} />
        ))}
        <span>
          {i + 1} / {steps.length}
        </span>
      </div>
      <h4>{s.k}</h4>
      <p>{s.say}</p>
      <div className="row">
        <button onClick={onBack} disabled={i == 0}>
          ← Back
        </button>
        <button className="run sm" onClick={onNext}>
          {i == steps.length - 1 ? 'Finish' : 'Next →'}
        </button>
        <button className="ghost" onClick={() => setMin(true)}>
          Minimise
        </button>
        <button className="ghost" onClick={onExit}>
          Exit (Esc)
        </button>
      </div>
    </div>
  );
}
