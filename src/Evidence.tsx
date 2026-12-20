const L = (u: string, t: string) => (
  <a href={u} target="_blank" rel="noreferrer">
    {t}
  </a>
);
const BT =
  'https://www.businesstoday.in/personal-finance/story/87-7-of-fo-traders-lost-money-in-fy26-despite-sebi-curbs-why-retail-investors-keep-losing-567419-2026-11-14';
const FACTS: [string, string, JSX.Element][] = [
  [
    '71%',
    'of individual intraday traders in the equity cash segment lost money in FY23, according to a SEBI study.',
    L(
      'https://www.business-standard.com/markets/news/over-70-intra-day-traders-incur-losses-during-fy23-reveals-sebi-study-124072401110_1.html',
      'Business Standard, 24 Jul 2024',
    ),
  ],
  [
    '87.7%',
    'of individual F&O traders lost money in FY26; aggregate losses were ₹91,685 crore.',
    L(BT, 'Business Today, 14 Nov 2026'),
  ],
  [
    '91% → 95%+',
    'Loss-makers rose from about 91% among first-year traders to over 95% among traders with four or more consecutive years. Experience did not fix it.',
    L(BT, 'Business Today (SEBI study)'),
  ],
  [
    '0.5%',
    'of traders active across FY22–FY26 were profitable in all five years; 65.6% lost money every year.',
    L(BT, 'Business Today (SEBI study)'),
  ],
  [
    '90–92%',
    'of traders who lost money in two consecutive years lost again the next year.',
    L(BT, 'Business Today (SEBI study)'),
  ],
  [
    '91%',
    'of individual F&O traders lost money in FY25; losses were ₹1.05 lakh crore at first release.',
    L(
      'https://moneylife.in/article/91-percentage-of-retail-traders-lost-money-in-derivatives-losses-in-fo-surged-41-percentage-to-rs105-lakh-crore-in-fy25-sebi-study/77613.html',
      'Moneylife (SEBI study)',
    ),
  ],
];
const MATRIX: [string, string, string][] = [
  [
    '1 · Replay clock, fictional equities, price and volume events or book snapshots',
    'Lab › Replay: play, pause, step, scrub, 5× to 200×; four fictional equities; volume tape; live five-level order book',
    'Requirement 1 (3 tests)',
  ],
  [
    '2 · Market and limit orders, cash and positions, configurable spread, slippage, Indian costs; no impossible fills; disclosed assumptions',
    'Lab controls (Custom reality), Orders, Receipt; Settings for rates; fills walk the book, limits never fill worse',
    'Requirement 2 (7 tests)',
  ],
  [
    '3 · Baseline plus configurable strategy; lightweight tree or time-series ML; decisions use only past data',
    'Strategy Studio; Lab: MA crossover, mean reversion, logistic regression, decision tree, gradient-boosted trees; long, short or both; point-in-time view throws on any peek',
    'Requirement 3 (4 tests)',
  ],
  [
    '4 · Orders, fills, realised and unrealised P&L, costs, turnover, drawdown; replay under different assumptions',
    'Lab › KPIs, Orders blotter, Ledger, Autopsy; Fantasy, Realistic, Stress, Custom',
    'Requirement 4 (6 tests)',
  ],
  [
    '5 · Chronological train and evaluation split; reproducible with dataset version, parameters, seed',
    'D1–D4 train, D5–D7 unseen; seed, dataset hash, ledger hash, JSON manifest, verify button',
    'Requirement 5 (3 tests)',
  ],
  [
    'Real-data research · import your own minute bars',
    'Data page: import real NSE or broker minute bars, automatic cleaning report, estimated spread, volume-based depth, chronological train/unseen split, real instruments in the Lab, Arena and Experiments',
    'real-data importer (10 tests)',
  ],
  [
    'Check · same strategy with zero costs, then realistic fees and spread',
    'Verdict banner and Autopsy waterfall (Fantasy vs Realistic)',
    'friction test',
  ],
  [
    'Check · unseen volatile session with constrained liquidity, partial or delayed fills',
    'D6 volatile + thin, Stress or Custom; Orders blotter shows partial and cancelled orders',
    'constrained liquidity (2 tests)',
  ],
  [
    'Check · the strategy cannot access future events',
    '“Hindsight Hero” is blocked by the tripwire; changing future prices never changes past decisions',
    'no-lookahead (3 tests)',
  ],
  [
    'Check · ledger reconciles to the reported net result',
    'Lab › Ledger shows every trade and fee line; Σ ledger = net P&L',
    'ledger tests (2 tests)',
  ],
];
export default function Evidence() {
  return (
    <section className="ev">
      <h2 className="pg">Evidence</h2>
      <p className="note">
        Why this lab exists, what the research says, and how each capability is implemented and
        tested. Figures are from the sources linked; check them before quoting.
      </p>
      <h3>The problem, in numbers</h3>
      <div className="facts">
        {FACTS.map((f, i) => (
          <div className="fact" key={i}>
            <b>{f[0]}</b>
            <div>
              <p>{f[1]}</p>
              <small>{f[2]}</small>
            </div>
          </div>
        ))}
      </div>
      <p className="note">
        The pattern: more experience does not fix the outcome, and repeat losers keep losing. Aarav
        needs a way to find out <i>why</i> an idea fails before real money is involved, which paper
        trading with instant, free fills cannot tell him.
      </p>
      <h3>What existing paper trading hides</h3>
      <p className="note">
        Brokers’ own communities acknowledge that backtests, paper trades and live trades don’t
        match (
        {L(
          'https://community.upstox.com/t/trading-insights-why-your-backtests-paper-trading-and-real-trades-don-t-match-and-how-to-bridge-the-gap/8653',
          'Upstox community',
        )}
        ). In our searches we found paper-trading apps and backtesters, but none that combines an
        India-cost-aware execution model, identical unseen scenarios, a lookahead tripwire and a
        reconciling ledger (not an exhaustive search).
      </p>
      <h3>Research behind the design</h3>
      <ul className="ins">
        <li>
          <b>Backtest overfitting.</b> Bailey, Borwein, López de Prado and Zhu showed that high
          simulated performance is easy to achieve after trying a small number of configurations,
          that the more you try the likelier the result is overfit, and that most reports omit how
          many were tried. FrictionLab counts your trials, runs a sweep that compares the training
          winner with unseen results, and judges every strategy on identical unseen sessions.{' '}
          {L('https://scholarworks.wmich.edu/math_pubs/40', 'Paper (2014)')}
        </li>
        <li>
          <b>Real data.</b> Free minute bars have prices and volumes but no quotes or depth, so the
          spread is estimated with Roll’s (1984) serial-covariance estimator (the bid-ask bounce
          makes consecutive price changes negatively correlated), floored at one tick, and depth is
          modelled from each minute’s real volume. The importer was tested on 2014–15 NSE 1-minute
          bars for 30 stocks from the open-source{' '}
          {L('https://github.com/ramamet/nse1minR', 'nse1minR')} package (MIT-licensed code; the
          data came from a public website, so it is not bundled with FrictionLab).
        </li>
        <li>
          <b>Costs.</b> Rates come from a public broker schedule (brokerage min(₹20, 0.03%), STT
          0.025% sell side, NSE transaction charge 0.00307%, SEBI ₹10 per crore, stamp 0.003% buy
          side, GST 18%, ₹50 per auto square-off order).{' '}
          {L('https://www.zerodha.com/charges/', 'Zerodha charges')}
        </li>
        <li>
          <b>Square-off.</b> Brokers close unflattened intraday positions automatically and timings
          differ by broker and change; we model 15:20 and let you flatten earlier.{' '}
          {L(
            'https://support.zerodha.com/category/trading-and-markets/trading-faqs/market-sessions/articles/intraday-auto-square-off-timings',
            'Zerodha support',
          )}
        </li>
      </ul>
      <h3>Architecture and how it scales</h3>
      <ul className="ins">
        <li>
          The engine is UI-free and deterministic, so the same code runs headless:{' '}
          <code>npm run batch -- bars.csv</code> evaluates every strategy and reality on every
          session of every instrument in a file and can write JSON.
        </li>
        <li>
          Data comes in through one importer; broker historical-data adapters (which need the user’s
          own credentials and a server-side proxy) are the next step and are not built.
        </li>
        <li>
          Every result carries a run ID, dataset hash and ledger hash, so findings can be shared and
          re-verified.
        </li>
        <li>
          Broker cost profiles (Zerodha, Groww, Angel One) are checked against each broker’s own
          pages; Upstox is left manual because its pages contradict each other.
        </li>
      </ul>
      <h3>Capability and test matrix</h3>
      <div className="scroll">
        <table className="mx">
          <thead>
            <tr>
              <th>Capability</th>
              <th>Where in FrictionLab</th>
              <th>Tests</th>
            </tr>
          </thead>
          <tbody>
            {MATRIX.map((m, i) => (
              <tr key={i}>
                <td>{m[0]}</td>
                <td>{m[1]}</td>
                <td>{m[2]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="note">
        49 automated engine tests run on every build. Data is synthetic and fictional. This is a
        research tool, not trading advice.
      </p>
    </section>
  );
}
