<div align="center">

# FrictionLab

### Find out why a trading idea fails — *before* it costs you money.

A paper-trading research lab for **Indian equity intraday sessions** that replays the market, applies every real-world friction, and shows exactly where your paper profit went.

![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white)
![Tests](https://img.shields.io/badge/tests-49%20passing-2EA44F)
![Build](https://img.shields.io/badge/build-single%20file-F59E0B)
![Privacy](https://img.shields.io/badge/data-never%20leaves%20your%20browser-0EA5E9)

[Quick start](#quick-start) · [How it works](#how-it-works) · [Architecture](#architecture) · [Real data](#importing-real-data) · [Limitations](#limitations)

</div>

> Educational research software. Nothing here is investment advice. FrictionLab measures robustness after frictions; it never recommends trades.

---

## Why

Conventional paper trading fills every order instantly, at the last price, for free. Almost any strategy looks profitable under those rules.

FrictionLab applies the frictions a real account faces and shows **the rift** between the two worlds:

| Friction | Modelled as |
|---|---|
| Order delay | Orders reach the book 1–2 minutes after the decision |
| Bid-ask spread | Regime-dependent (fictional) or Roll-estimated (real data) |
| Thin books | Five-level book; market orders walk it, with partial fills and cancels |
| Slippage | Extra basis points on top of the book-walk price |
| Indian costs | Brokerage, STT, exchange, SEBI, stamp duty, GST |
| Broker auto square-off | ₹50 + GST per order at 15:20 |

---

## How it works

```mermaid
flowchart LR
    A([Market session<br/>fictional or imported]) --> B[Strategy<br/>point-in-time view]
    B -->|signal| C[Order<br/>market or limit]
    C --> D[Delay]
    D --> E[Walk the<br/>order book]
    E --> F[Spread, slippage<br/>and Indian fees]
    F --> G[(Cash ledger)]
    G --> H{{Waterfall<br/>paper vs reality}}
    G --> I[Ledger hash<br/>and receipt]
    B -. reads the future .-> X[[Look-ahead tripwire<br/>strategy halted]]

    classDef good fill:#e8f5e9,stroke:#2e7d32,color:#1b5e20;
    classDef warn fill:#ffebee,stroke:#c62828,color:#b71c1c;
    classDef core fill:#e3f2fd,stroke:#1565c0,color:#0d47a1;
    class A,B,C,D,E,F core;
    class G,H,I good;
    class X warn;
```

### The three questions every run answers

1. **What did the idea make on paper?** (Fantasy mode: no delay, no spread, no fees)
2. **What did it keep in reality?** (Realistic or Stress mode)
3. **Where did the difference go?** (the waterfall: delay, spread, depth and slippage, brokerage, STT/exchange/SEBI/stamp, GST, missed fills)

---

## Architecture

The engine is UI-free and deterministic. The same inputs always produce the same ledger hash.

```mermaid
flowchart TB
    UI["<b>React UI</b> (src/)<br/>Dashboard · Lab · Data · Strategy Studio<br/>Experiments · Evidence · Settings"]:::ui
    ST[("<b>store.tsx</b><br/>state and localStorage")]:::state
    API["<b>engine/api.ts</b><br/>typed facade"]:::api
    EN["<b>engine.ts</b><br/>data generation · models · strategies<br/>order simulation · costs · waterfall"]:::eng
    RL["<b>real.ts</b><br/>parse · clean · Roll spread<br/>build sessions"]:::eng
    CLI["<b>scripts/batch.ts</b><br/>headless runner"]:::cli
    FILE[/"Minute-bar CSV"/]:::io

    UI <--> ST
    ST --> API
    API --> EN
    API --> RL
    FILE --> RL
    FILE --> CLI
    CLI --> EN
    CLI --> RL

    classDef ui fill:#ede7f6,stroke:#5e35b1,color:#311b92;
    classDef state fill:#fff8e1,stroke:#f9a825,color:#6d4c00;
    classDef api fill:#e0f7fa,stroke:#00838f,color:#004d40;
    classDef eng fill:#e3f2fd,stroke:#1565c0,color:#0d47a1;
    classDef cli fill:#f3e5f5,stroke:#8e24aa,color:#4a148c;
    classDef io fill:#eceff1,stroke:#455a64,color:#263238;
```

| Layer | Responsibility |
|---|---|
| `src/engine/engine.ts` | Synthetic sessions, feature extraction, logistic / tree / gradient-boosted models, strategies, order and book simulation, costs, waterfall |
| `src/engine/real.ts` | Minute-bar parser, cleaner, session builder, Roll (1984) spread estimator |
| `src/engine/api.ts` | Typed facade, parameter sweep, multi-instrument arena |
| `src/store.tsx` | Application state, persistence, experiments, workspace backup |
| `scripts/batch.ts` | The same engine in a terminal, no browser |

---

## Inside a simulated session

```mermaid
sequenceDiagram
    autonumber
    participant S as Strategy
    participant V as Point-in-time view
    participant O as Order manager
    participant B as Order book
    participant L as Ledger

    loop every minute t = 0 … 374
        S->>V: read prices, spread, volume up to t
        alt strategy reads t+k
            V-->>S: tripwire: block and halt
        else normal
            S->>O: signal (buy or sell, qty)
        end
        O->>O: wait for delay, time out after 10 min
        O->>B: walk levels (limit never fills worse)
        B-->>O: fill n @ price (maybe partial)
        O->>L: trade line + fee line
        L->>L: equity, drawdown, reconcile to net P&L
    end
    Note over S,L: 15:00 no new entries · 15:10 flatten · 15:20 broker square-off · 15:30 close at touch
```

### Order lifecycle

```mermaid
stateDiagram-v2
    [*] --> OPEN: strategy signal
    OPEN --> PARTIAL: some quantity filled
    OPEN --> FILLED: fully filled
    PARTIAL --> FILLED: remainder filled
    OPEN --> CANCELLED: timed out / square-off
    PARTIAL --> PARTIAL_CANCELLED: timed out with fills
    OPEN --> REJECTED: not enough cash
    FILLED --> [*]
    CANCELLED --> [*]
    PARTIAL_CANCELLED --> [*]
    REJECTED --> [*]
```

### The trading day

```mermaid
flowchart LR
    A["09:15<br/>Market open"] --> B["15:00<br/>No new entries"] --> C["15:10<br/>Strategies flatten"] --> D["15:20<br/>Broker square-off<br/>Rs 50 + GST per order"] --> E["15:30<br/>Close<br/>leftovers at the touch"]
    classDef t fill:#e3f2fd,stroke:#1565c0,color:#0d47a1;
    class A,B,C,D,E t;
```

---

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

| | Fictional sessions                                                                                                 | Your real data                                                       |
| ------------------ | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| Source             | Four built-in fictional equities (large-cap, mid-cap, volatile small-cap, high-price deep-book), six sessions each | Minute bars you import                                               |
| Prices and volumes | Synthetic                                                                                                          | **Real**                                                             |
| Quoted spread      | Synthetic, regime-dependent                                                                                        | **Modelled**: Roll (1984) estimate from the bars, or a value you set |
| Order-book depth   | Synthetic five-level book                                                                                          | **Modelled**: a configurable share of each minute's real volume      |

Free minute data has no quotes or depth, so those two inputs are always estimates on real data.

## Importing real data

The first row must be a header. Required columns: a `date` or `datetime` column and a `close` column. Optional: `symbol`, `time`, `open`, `high`, `low`, `volume`. Recognised timestamp formats include ISO 8601 (with or without offset), epoch seconds or milliseconds, `YYYYMMDD`, `DD-MM-YYYY` and `DD/MM/YYYY`, with a separate `time` column if needed.

A session is kept only if at least 70% of the 375 market minutes (09:15–15:30 IST) are present, and at least four sessions are needed per instrument. Sessions are split chronologically into train (default 60%) and unseen.

```mermaid
flowchart LR
    F[/"CSV · TSV · pasted text"/] --> P["Parse<br/>delimiter, columns,<br/>timestamp formats"]
    P --> C["Clean<br/>merge duplicates · drop bad rows<br/>detect bar start or end<br/>forward-fill quiet minutes"]
    C --> K{"≥ 70% of 375<br/>minutes present?"}
    K -- no --> X["Drop session<br/>and report why"]
    K -- yes --> S["Sessions<br/>real prices and volumes"]
    S --> M["Model<br/>spread: Roll 1984 or yours<br/>depth: share of real volume"]
    M --> T["Chronological split<br/>train 60% · unseen 40%"]
    T --> L(["Lab · Arena · Experiments"])

    classDef real fill:#e8f5e9,stroke:#2e7d32,color:#1b5e20;
    classDef mod fill:#fff8e1,stroke:#f9a825,color:#6d4c00;
    classDef bad fill:#ffebee,stroke:#c62828,color:#b71c1c;
    class P,C,S real;
    class M mod;
    class X bad;
```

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
