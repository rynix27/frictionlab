import { useEffect, useRef, useState } from 'react';
export const inr = (x: number, s = false) =>
  (x < 0 ? '−' : s && x > 0 ? '+' : '') + '₹' + Math.abs(Math.round(x)).toLocaleString('en-IN');
export const hm = (t: number) => {
  const m = 555 + t;
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
};
/** Eases a displayed number towards its target; respects reduced-motion. */
export function useCount(v: number, ms = 450) {
  const [x, setX] = useState(v),
    ref = useRef(v);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) {
      setX(v);
      ref.current = v;
      return;
    }
    const from = ref.current,
      t0 = performance.now();
    let id = 0;
    const f = (n: number) => {
      const k = Math.min(1, (n - t0) / ms),
        e = 1 - Math.pow(1 - k, 3),
        c = from + (v - from) * e;
      setX(c);
      ref.current = c;
      if (k < 1) id = requestAnimationFrame(f);
    };
    id = requestAnimationFrame(f);
    return () => cancelAnimationFrame(id);
  }, [v]);
  return x;
}

/** Copy text; falls back to a hidden textarea + execCommand where the Clipboard API is blocked (sandboxed iframes). */
export async function copyText(t: string): Promise<boolean> {
  const pp: any = (document as any).permissionsPolicy || (document as any).featurePolicy,
    apiOk = !pp?.allowsFeature || pp.allowsFeature('clipboard-write');
  if (apiOk)
    try {
      await navigator.clipboard.writeText(t);
      return true;
    } catch {}
  try {
    const a = document.createElement('textarea');
    a.value = t;
    a.setAttribute('readonly', '');
    a.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(a);
    a.select();
    const ok = document.execCommand('copy');
    a.remove();
    return ok;
  } catch {
    return false;
  }
}
