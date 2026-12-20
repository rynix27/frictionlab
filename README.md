# FrictionLab

**Find out why a trading idea fails before it costs you money.**

FrictionLab is a paper-trading research lab for Indian equity intraday sessions. It replays market sessions, executes virtual orders against a transparent order-book and cost model, and compares rule-based and machine-learning strategies on identical, unseen sessions. It measures how robust a strategy is _after_ frictions. It does not recommend trades.

> Educational research software. Nothing here is investment advice.

## Why

Conventional paper trading fills every order instantly, at the last price, for free. Almost any strategy looks profitable under those rules. FrictionLab applies the frictions a real account faces (spread, slippage, order delay, thin books, partial fills, brokerage, STT, exchange and SEBI charges, stamp duty, GST and broker auto square-off) and shows exactly where each rupee of paper profit went.

## Quick start

```bash
npm install
npm run dev        # development server
npm test           # 49 automated tests
npm run build      # type-check, then build a single-file app into dist/
```

Requires Node.js 18 or newer. The production build is one self-contained `dist/index.html` with fonts embedded and no external requests.

## Features

**Simulation**

- Replay clock: play, pause, step, scrub, 5× to 200×.
- Market and limit orders that walk a five-level order book, with partial fills, delays, time-outs and cancels. No impossible fills; limit orders never fill worse than their limit.
- Four execution assumption sets: Fantasy (no frictions), Realistic, Stress and Custom.
- Indian intraday cost model with editable rates, plus broker presets (Zerodha, Groww, Angel One). Upstox is left as a manual profile.
- Long, short or both, with exposure capped at capital × leverage (1×–5×).
- Cash ledger that reconciles to net P&L to the paisa, a P&L waterfall (the "rift" between paper and reality), orders blotter, fills, drawdown and turnover.

**Strategies**

- Moving-average crossover, mean reversion (z-score), logistic regression, decision tree and gradient-boosted trees.
- Strategies see a point-in-time view of the data. Any read of a future bar raises a look-ahead tripwire that blocks the order and halts the strategy.
- Chronological train/unseen split, a strategy arena on identical unseen sessions, and a parameter sweep with a selection-bias check.

**Reproducibility**

- Every run carries a seed, a dataset hash, a ledger hash and a JSON manifest. The Receipt tab can re-run an experiment and verify the hash.
- Experiments can be saved, reopened and verified. The workspace can be backed up and restored.

**Real data**

- Import minute bars (CSV, TSV or pasted text) on the Data page. Files never leave the browser.
- The importer merges duplicate minutes (first open, highest high, lowest low, last close, largest volume), drops partial sessions, forward-fills quiet minutes, detects whether stamps mark bar start or bar end, suggests the timezone when stamps look like UTC, and reports everything it did.
- A headless batch runner runs every strategy under every assumption set for every instrument in a file.

**Product**

- Dashboard, Lab, Data, Strategy Studio, Experiments, Evidence and Settings pages, a guided 60-second tour, keyboard shortcuts, light and dark themes and a mobile layout.

## Data modes

|                    | Fictional sessions                                                                                                 | Your real data                                                       |
| ------------------ | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| Source             | Four built-in fictional equities (large-cap, mid-cap, volatile small-cap, high-price deep-book), six sessions each | Minute bars you import                                               |
| Prices and volumes | Synthetic                                                                                                          | **Real**                                                             |
| Quoted spread      | Synthetic, regime-dependent                                                                                        | **Modelled**: Roll (1984) estimate from the bars, or a value you set |
| Order-book depth   | Synthetic five-level book                                                                                          | **Modelled**: a configurable share of each minute's real volume      |

Free minute data has no quotes or depth, so those two inputs are always estimates on real data.

## Importing real data

The first row must be a header. Required columns: a `date` or `datetime` column and a `close` column. Optional: `symbol`, `time`, `open`, `high`, `low`, `volume`. Recognised timestamp formats include ISO 8601 (with or without offset), epoch seconds or milliseconds, `YYYYMMDD`, `DD-MM-YYYY` and `DD/MM/YYYY`, with a separate `time` column if needed.

A session is kept only if at least 70% of the 375 market minutes (09:15–15:30 IST) are present, and at least four sessions are needed per instrument. Sessions are split chronologically into train (default 60%) and unseen.

```bash
npm run batch -- bars.csv --tz IST --qty 400 --dir both --json results.json
```

## Execution model and assumptions

These assumptions are deliberate and are also shown in the app (Lab › Receipt).

- **Delay.** An order sent at minute _t_ reaches the book at _t_ + delay (Realistic 1 minute, Stress 2). In Fantasy mode there is no delay, so an order fills against the same minute's book the strategy just observed.
- **Book walking and slippage.** Market orders walk the book level by level. A further slippage amount in basis points is then added to the average price, so depth impact and slippage both count against the strategy. This is conservative.
- **Unfilled quantity.** Anything beyond the five modelled levels stays unfilled and the order is cancelled after 10 minutes (15 for limit orders).
- **Quiet minutes in real data.** Minutes with no recorded volume are forward-filled and given a book depth of one share, so orders there rarely fill.
- **End of day.** Strategies stop opening new positions at 15:00 and flatten from 15:10. Unflattened positions are squared off by the modelled broker at 15:20 for ₹50 plus GST per order, and anything left at 15:30 is closed at the touch.
- **Costs.** Brokerage min(₹20, 0.03%), STT 0.025% on the sell side, NSE transaction charge 0.00307%, SEBI turnover fee ₹10 per crore, stamp duty 0.003% on the buy side and GST 18%. All rates are editable in Settings. Capital is ₹10,00,000.

## Project structure

```
frictionlab/
├── public/            static assets (favicon, web manifest, robots.txt)
├── scripts/batch.ts   headless batch runner
├── src/
│   ├── engine/        UI-free, deterministic engine
│   │   ├── engine.ts  data generation, models, order simulation, costs
│   │   ├── real.ts    real-data parser, cleaner and builder
│   │   ├── api.ts     typed facade used by the UI
│   │   └── types.ts   shared types
│   ├── Lab.tsx, Data.tsx, Pages.tsx, Evidence.tsx, Tour.tsx   pages
│   └── store.tsx      application state
└── dist/              production build
```

## Quality

- 49 automated tests cover the engine and the importer: replay data, execution and costs, no impossible fills, point-in-time strategies, ledger reconciliation, the chronological split, reproducibility, leverage, and parsing edge cases.
- A 400-configuration stress test exercises shorts, leverage and brokerage minimums.
- The engine compiles with `noImplicitAny`. Code is formatted with Prettier (`npm run format`).
- Automated accessibility checks (axe-core) reported no violations in either theme. Automated checks do not replace manual accessibility testing.

## Limitations

- Real order-book depth and quotes are not available in free data, so spread and depth are modelled on real bars.
- Broker cost profiles were checked against each broker's published pages in December 2026. Rates change, so verify before relying on them.
- Tested in Chromium only. The code targets ES2020.
- The machine-learning signals are intentionally simple. On the real minute bars tested, no strategy beat its costs.

## Tech stack

TypeScript, React 18, Vite, Vitest.
