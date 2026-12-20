/** Cost profiles checked against each broker's own public pages in December 2026. Statutory items are identical across brokers:
 *  STT 0.025% (sell), SEBI ₹10 per crore, stamp duty 0.003% (buy), GST 18%. NSE transaction charge 0.00297% + IPFT 0.0001% = 0.00307%. */
export const BROKERS = [
  {
    id: 'zerodha',
    name: 'Zerodha',
    rates: { brk: 3e-4, cap: 20, bmin: 0, ex: 3.07e-5, sqoff: 50 },
    note: 'zerodha.com/charges: ₹20 or 0.03% per executed order (lower of the two); auto square-off ₹50 per order plus GST.',
  },
  {
    id: 'groww',
    name: 'Groww',
    rates: { brk: 1e-3, cap: 20, bmin: 5, ex: 3.07e-5, sqoff: 0 },
    note: 'groww.in pricing and help pages: ₹20 or 0.1% per order (lower), minimum ₹5. An auto square-off charge exists but its amount was not published where I looked, so it is set to 0: edit it if you know it.',
  },
  {
    id: 'angel',
    name: 'Angel One',
    rates: { brk: 1e-3, cap: 20, bmin: 5, ex: 3.07e-5, sqoff: 0 },
    note: 'angelone.in charges page: ₹20 or 0.1% per order (lower), minimum ₹5; NSE 0.0030699%. New-account free-brokerage promotions are not modelled. Auto square-off amount not verified, set to 0.',
  },
] as const;
