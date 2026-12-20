/** Headless batch runner: the same engine as the app, no browser.
 *  npm run batch -- minute-bars.csv [--tz UTC] [--qty 400] [--dir long|short|both] [--json out.json] */
import { readFileSync, writeFileSync } from 'fs';
import { parseBars, buildData } from '../src/engine/real';
import { train, sim, AS } from '../src/engine/engine';
const a = process.argv.slice(2),
  file = a.find((x, i) => !x.startsWith('--') && !(i > 0 && a[i - 1].startsWith('--')));
const opt = (k: string, d: string) => {
  const i = a.indexOf('--' + k);
  return i >= 0 ? a[i + 1] : d;
};
if (!file) {
  console.log(
    'Usage: npm run batch -- <minute-bars.csv> [--tz IST|UTC] [--qty 400] [--dir long|short|both] [--json out.json]',
  );
  process.exit(1);
}
const sets = parseBars(
    readFileSync(file, 'utf8'),
    file.split('/').pop()!,
    opt('tz', 'IST') as 'IST' | 'UTC',
  ),
  qty = +opt('qty', '400'),
  dir = opt('dir', 'long'),
  out: any[] = [];
for (const s of sets) {
  const D = buildData(s),
    M = train(D),
    cf: any = { qty, th: 0.35, ot: 'mkt', m: M, flat: 1, dir },
    st = s.stats;
  console.log(
    `\n${s.sym}: ${D.length} sessions (${D.ntrain} train / ${D.length - D.ntrain} unseen), ${st.from} → ${st.to}, estimated spread ${st.spr.toFixed(1)} bps, median minute volume ${st.medVol}`,
  );
  console.log(
    'strategy'.padEnd(8),
    'reality'.padEnd(9),
    'train net'.padStart(12),
    'unseen net'.padStart(12),
    'unseen paper'.padStart(13),
    'survives',
  );
  for (const k of ['ma', 'mr', 'ml', 'tree', 'gbm'])
    for (const p of ['fantasy', 'real', 'stress'] as const) {
      let tr = 0,
        un = 0,
        pp = 0,
        win = 0,
        n = 0;
      for (let d = 0; d < D.length; d++) {
        const r = sim(D, d, k, cf, AS[p]);
        if (d < D.ntrain) tr += r.net;
        else {
          un += r.net;
          n++;
          if (r.net > 0) win++;
          pp += sim(D, d, k, cf, AS.fantasy).net;
        }
      }
      out.push({
        symbol: s.sym,
        strategy: k,
        reality: p,
        train_net: Math.round(tr),
        unseen_net: Math.round(un),
        unseen_paper: Math.round(pp),
        survives: `${win}/${n}`,
      });
      console.log(
        k.padEnd(8),
        p.padEnd(9),
        String(Math.round(tr)).padStart(12),
        String(Math.round(un)).padStart(12),
        String(Math.round(pp)).padStart(13),
        `${win}/${n}`,
      );
    }
}
const j = opt('json', '');
if (j) {
  writeFileSync(j, JSON.stringify(out, null, 1));
  console.log('\nwrote', j);
}
