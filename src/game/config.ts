/**
 * Static game definition: symbols, reel strips, paylines, features and layout.
 * Everything the maths and the view need is declared here, so changing the
 * game means editing data rather than code.
 */

export type SymbolId = 'circle' | 'triangle' | 'square' | 'diamond' | 'hexagon' | 'star' | 'wild' | 'scatter';

export type ShapeDef =
  | { kind: 'round'; facets: number }
  | { kind: 'polygon'; sides: number; rotation?: number; squashX?: number; scale?: number }
  | { kind: 'star'; points: number; innerRatio: number };

export interface SymbolDef {
  id: SymbolId;
  label: string;
  /** Base colour as 0xRRGGBB. */
  color: number;
  shape: ShapeDef;
  /** Payout for 3, 4 and 5 of a kind, as a multiple of the line bet. Absent for wild and scatter. */
  pays?: readonly [number, number, number];
}

/** Paying symbols, ordered from the lowest to the highest. */
export const PAYING_SYMBOLS: readonly SymbolDef[] = [
  { id: 'circle', label: 'Aqua round', color: 0x22d3c5, shape: { kind: 'round', facets: 12 }, pays: [3, 10, 40] },
  { id: 'triangle', label: 'Amber trillion', color: 0xfb8c3c, shape: { kind: 'polygon', sides: 3, scale: 1.14 }, pays: [4, 15, 50] },
  { id: 'square', label: 'Sapphire square', color: 0x4f9dff, shape: { kind: 'polygon', sides: 4, rotation: Math.PI / 4, scale: 1.16 }, pays: [8, 20, 80] },
  { id: 'diamond', label: 'Rose marquise', color: 0xf45fa8, shape: { kind: 'polygon', sides: 4, squashX: 0.7, scale: 1.14 }, pays: [15, 50, 200] },
  { id: 'hexagon', label: 'Amethyst hexagon', color: 0x9b7bff, shape: { kind: 'polygon', sides: 6, rotation: Math.PI / 6 }, pays: [20, 100, 400] },
  { id: 'star', label: 'Gold star', color: 0xf9c513, shape: { kind: 'star', points: 5, innerRatio: 0.5 }, pays: [50, 200, 1500] },
];

/** Substitutes for every paying symbol on a payline. */
export const WILD: SymbolDef = { id: 'wild', label: 'Wild', color: 0xffd76a, shape: { kind: 'polygon', sides: 8, rotation: Math.PI / 8, scale: 1.08 } };

/** Pays nothing on lines; three or more anywhere in view award free spins. */
export const SCATTER: SymbolDef = { id: 'scatter', label: 'Free spins scatter', color: 0xffffff, shape: { kind: 'star', points: 8, innerRatio: 0.62 } };

export const SYMBOLS: readonly SymbolDef[] = [...PAYING_SYMBOLS, WILD, SCATTER];

export const SYMBOL_BY_ID: Readonly<Record<SymbolId, SymbolDef>> = Object.fromEntries(
  SYMBOLS.map((symbol) => [symbol.id, symbol]),
) as Record<SymbolId, SymbolDef>;

export const REEL_COUNT = 5;
export const ROW_COUNT = 3;

const STRIP_CODES: Readonly<Record<string, SymbolId>> = {
  C: 'circle',
  T: 'triangle',
  S: 'square',
  D: 'diamond',
  H: 'hexagon',
  X: 'star',
  W: 'wild',
  F: 'scatter',
};

function strip(codes: string): readonly SymbolId[] {
  return [...codes].map((code) => {
    const id = STRIP_CODES[code];
    if (!id) throw new Error(`Unknown reel strip code "${code}"`);
    return id;
  });
}

/**
 * One strip of 26 stops per reel. Wilds (W) appear on the three middle reels
 * only; every reel carries one scatter (F).
 */
export const REEL_STRIPS: readonly (readonly SymbolId[])[] = [
  strip('CTSCDTCSHTCXSTCFDTSCHXCSDT'),
  strip('TCSWCTDSCHTFCSTDCXTSWCHTSD'),
  strip('SCTDCSTWCHSTCFTDCSXTCWHTSD'),
  strip('CSTCHWTDSCTXCSFTDCTSHCWTSD'),
  strip('TSCDCTSCHTCSXCTFDCHTSCXDTS'),
];

/** Row index on each reel, left to right. Row 0 is the top row. */
export const PAYLINES: readonly (readonly number[])[] = [
  [1, 1, 1, 1, 1],
  [0, 0, 0, 0, 0],
  [2, 2, 2, 2, 2],
  [0, 1, 2, 1, 0],
  [2, 1, 0, 1, 2],
];

export const PAYLINE_COLORS: readonly number[] = [0xfacc15, 0x2dd4bf, 0xf472b6, 0x60a5fa, 0xc084fc];

/** Shortest winning run; pays[0] is the payout for this many symbols. */
export const MIN_MATCH = 3;

/** Free spins awarded for 3, 4 and 5 scatters in view. */
export const FREE_SPINS_AWARDS: Readonly<Record<number, number>> = { 3: 8, 4: 12, 5: 20 };

/** A win of at least this many total bets is celebrated as a big, then a mega win. */
export const BIG_WIN_BETS = 10;
export const MEGA_WIN_BETS = 30;

/** Selectable line bets; the total bet is the line bet times the number of paylines. */
export const LINE_BETS: readonly number[] = [1, 2, 5, 10, 20];
export const DEFAULT_BET_INDEX = 1;
export const START_BALANCE = 1000;
export const AUTOPLAY_OPTIONS: readonly number[] = [10, 25, 50];

/** Logical (unscaled) scene layout in pixels. The view scales it to fit its host element. */
export const LAYOUT = {
  cell: 124,
  reelGap: 6,
  /** Space around the reel window for the frame and the payline markers. */
  sideMargin: 58,
  /** Title plate above the reels and message bar below them. */
  headerHeight: 74,
  footerHeight: 64,
} as const;

export const REELS_WIDTH = REEL_COUNT * LAYOUT.cell + (REEL_COUNT - 1) * LAYOUT.reelGap;
export const REELS_HEIGHT = ROW_COUNT * LAYOUT.cell;
export const STAGE_WIDTH = REELS_WIDTH + LAYOUT.sideMargin * 2;
export const STAGE_HEIGHT = LAYOUT.headerHeight + REELS_HEIGHT + LAYOUT.footerHeight;

/** Converts a 0xRRGGBB colour to a CSS hex string. */
export function cssColor(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}
