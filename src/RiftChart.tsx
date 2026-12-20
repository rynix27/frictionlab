import { useEffect, useRef, useState } from 'react';
import { C0, NT } from './engine/api';
import type { Result } from './engine/types';
import { hm, inr } from './fmt';
type Props = {
  p: number[];
  vo: number[];
  paper: Result;
  real: Result;
  t: number;
  onScrub: (i: number) => void;
};
const col = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
function prep(c: HTMLCanvasElement) {
  const r = window.devicePixelRatio || 1,
    w = c.clientWidth,
    h = c.clientHeight;
  c.width = w * r;
  c.height = h * r;
  const x = c.getContext('2d')!;
  x.scale(r, r);
  x.clearRect(0, 0, w, h);
  return { x, w, h };
}
export default function RiftChart({ p, vo, paper, real, t, onScrub }: Props) {
  const a = useRef<HTMLCanvasElement>(null),
    b = useRef<HTMLCanvasElement>(null),
    box = useRef<HTMLDivElement>(null),
    [, tick] = useState(0),
    [hv, setHv] = useState<number | null>(null);
  useEffect(() => {
    const f = () => tick(n => n + 1);
    window.addEventListener('resize', f);
    const m = matchMedia('(prefers-color-scheme:dark)');
    m.addEventListener('change', f);
    const o = new MutationObserver(f);
    o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => {
      window.removeEventListener('resize', f);
      m.removeEventListener('change', f);
      o.disconnect();
    };
  }, []);
  useEffect(() => {
    const { x, w, h } = prep(a.current!),
      lo = Math.min(...p),
      hi = Math.max(...p),
      X = (i: number) => (i / (NT - 1)) * (w - 8) + 4,
      Y = (v: number) => h - 8 - ((v - lo) / (hi - lo || 1)) * (h - 16);
    x.strokeStyle = col('--rule');
    x.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      x.beginPath();
      x.moveTo(0, (h * i) / 4);
      x.lineTo(w, (h * i) / 4);
      x.stroke();
    }
    const vm = Math.max(...vo);
    x.fillStyle = col('--rule');
    for (let i = 0; i <= t; i++) {
      const bh = (vo[i] / vm) * h * 0.22;
      x.fillRect(X(i) - 0.6, h - bh, 1.4, bh);
    }
    x.strokeStyle = col('--ink');
    x.lineWidth = 1.6;
    x.beginPath();
    for (let i = 0; i <= t; i++) i ? x.lineTo(X(i), Y(p[i])) : x.moveTo(X(i), Y(p[i]));
    x.stroke();
    for (const f of real.F)
      if (f.t <= t) {
        const buy = f.side == 'BUY';
        x.fillStyle = buy ? col('--moss') : col('--rift');
        x.beginPath();
        const cx = X(f.t),
          cy = Y(p[f.t]),
          s = f.part ? 7 : 5;
        buy
          ? (x.moveTo(cx, cy - s), x.lineTo(cx - s, cy + s), x.lineTo(cx + s, cy + s))
          : (x.moveTo(cx, cy + s), x.lineTo(cx - s, cy - s), x.lineTo(cx + s, cy - s));
        x.closePath();
        x.fill();
        if (f.part) {
          x.strokeStyle = col('--ink');
          x.lineWidth = 1.5;
          x.stroke();
        }
      }
    for (const e of real.E)
      if (e.t <= t && e.k == 'TRIPWIRE') {
        x.fillStyle = col('--rift');
        x.fillRect(X(e.t) - 1, 0, 2, h);
      }
    const g = prep(b.current!),
      all = [...paper.q.eq, ...real.q.eq],
      l2 = Math.min(...all),
      h2 = Math.max(...all),
      Y2 = (v: number) => g.h - 8 - ((v - l2) / (h2 - l2 || 1)) * (g.h - 16);
    const pc = document.createElement('canvas');
    pc.width = pc.height = 7;
    const q = pc.getContext('2d')!;
    q.strokeStyle = col('--rift');
    q.lineWidth = 1.4;
    q.beginPath();
    q.moveTo(0, 7);
    q.lineTo(7, 0);
    q.stroke();
    g.x.fillStyle = g.x.createPattern(pc, 'repeat')!;
    g.x.beginPath();
    for (let i = 0; i <= t; i++) g.x.lineTo(X(i), Y2(paper.q.eq[i]));
    for (let i = t; i >= 0; i--) g.x.lineTo(X(i), Y2(real.q.eq[i]));
    g.x.closePath();
    g.x.fill();
    const ln = (s: number[], c: string, d: number[]) => {
      g.x.strokeStyle = c;
      g.x.lineWidth = 1.8;
      g.x.setLineDash(d);
      g.x.beginPath();
      for (let i = 0; i <= t; i++) i ? g.x.lineTo(X(i), Y2(s[i])) : g.x.moveTo(X(i), Y2(s[i]));
      g.x.stroke();
      g.x.setLineDash([]);
    };
    ln(paper.q.eq, col('--mut'), [5, 4]);
    ln(real.q.eq, col('--ink'), []);
  });
  const idx = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return Math.max(
      0,
      Math.min(NT - 1, Math.round(((e.clientX - r.left - 4) / (r.width - 8)) * (NT - 1))),
    );
  };
  const h = hv != null ? Math.min(hv, t) : null,
    fl = h != null ? real.F.find(f => f.t == h) : null,
    pos = h != null ? (h / (NT - 1)) * 100 : 0;
  return (
    <div
      className="chart"
      ref={box}
      onPointerMove={e => {
        const i = idx(e);
        setHv(i);
        if (e.buttons & 1) onScrub(i);
      }}
      onPointerDown={e => {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        onScrub(idx(e));
      }}
      onPointerLeave={() => setHv(null)}
      role="img"
      aria-label="Price and fills above, paper versus real equity below. Drag to scrub the replay."
    >
      <canvas ref={a} className="px" />
      <canvas ref={b} className="eq" />
      {h != null && (
        <>
          <div className="xh" style={{ left: `calc(${pos}% )` }} />
          <div
            className="tip"
            style={
              pos > 58 ? { right: `calc(${100 - pos}% + 10px)` } : { left: `calc(${pos}% + 10px)` }
            }
          >
            <b>{hm(h)}</b> · ₹{p[h].toFixed(2)}
            <br />
            <span>paper</span> {inr(paper.q.eq[h] - C0, true)}
            <br />
            <span>reality</span> {inr(real.q.eq[h] - C0, true)}
            <br />
            <span className="rf">rift</span> {inr(paper.q.eq[h] - real.q.eq[h])}
            {hv != null && hv > t && (
              <>
                <br />
                <em>not replayed yet</em>
              </>
            )}
            {fl && (
              <>
                <br />
                <em>
                  {fl.side} {fl.q} @ {fl.px.toFixed(2)} · fee ₹{fl.fee.toFixed(0)}
                  {fl.part ? ' · partial' : ''}
                </em>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
