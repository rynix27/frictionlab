export interface Fill {
  t: number;
  id: number;
  side: 'BUY' | 'SELL';
  q: number;
  px: number;
  part: boolean;
  fee: number;
  eod: boolean;
  tag: string;
}
export interface Evt {
  t: number;
  k: 'TRIPWIRE' | 'CANCEL' | 'REJECT';
  m: string;
}
export interface Order {
  id: number;
  t0: number;
  side: 'buy' | 'sell';
  qty: number;
  rem: number;
  filled: number;
  type: 'mkt' | 'lmt';
  lim?: number;
  status: string;
  tEnd: number | null;
  auto?: number;
  forced?: number;
  flat?: number;
}
export interface Entry {
  t: number;
  k: 'TRADE' | 'FEES';
  d: string;
  a: number;
}
export interface Result {
  F: Fill[];
  E: Evt[];
  O: Order[];
  G: Entry[];
  q: { eq: number[]; rl: number[]; ur: number[]; fe: number[] };
  net: number;
  fees: number;
  fee: { b: number; s: number; g: number };
  turn: number;
  mdd: number;
  dc: { dl: number; sp: number; sl: number };
  fillRate: number;
  recon: number;
  pos: number;
  halted: boolean;
  hash: string;
}
export interface Day {
  name: string;
  p: number[];
  sp: number[];
  dz: number[];
  vo: number[];
}
export type Data = Day[] & { hash: string; sym: { t: string; n: string } };
export interface Model {
  w: number[];
  b: number;
  n: number;
  tree: any;
  gbm: any;
  trainedOn: string;
  dn: () => any;
}
export interface Custom {
  sp: number;
  slip: number;
  lat: number;
  liq: number;
}
export interface Cfg {
  qty: number;
  th: number;
  ot: 'mkt' | 'lmt';
  m: Model;
  dir?: 'long' | 'short' | 'both';
  lev?: number;
  fast?: number;
  slow?: number;
  sl?: number;
  tp?: number;
  hold?: number;
  zk?: number;
  flat?: number;
  rates?: any;
  custom?: Custom;
}
export type Preset = 'fantasy' | 'real' | 'stress' | 'custom';
export type StratId = 'ma' | 'mr' | 'ml' | 'tree' | 'gbm' | 'peek';
