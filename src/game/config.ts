/**
 * Static game definition: symbols, reel strips, paylines and layout.
 * Everything the maths and the view need is declared here, so changing the
 * game means editing data rather than code.
 */

export type SymbolId = 'circle' | 'triangle' | 'square' | 'diamond' | 'hexagon' | 'star';

export type ShapeDef =
  | { kind: 'circle' }
  | { kind: 'polygon'; sides: number; rotation?: number; squashX?: number; scale?: number }
  | { kind: 'star'; points: number; innerRatio: number };

export interface SymbolDef {
  id: SymbolId;
  label: string;
  /** Fill colour as 0xRRGGBB. */
  color: number;
  shape: ShapeDef;
  /** Payout for 3, 4 and 5 of a kind, as a multiple of the line bet. */
  pays: readonly [number, number, number];
}

/** Ordered from the lowest-paying symbol to the highest. */
export const SYMBOLS: readonly SymbolDef[] = [
  { id: 'circle', label: 'Circle', color: 0x2dd4bf, shape: { kind: 'circle' }, pays: [5, 15, 60] },
  { id: 'triangle', label: 'Triangle', color: 0xfb923c, shape: { kind: 'polygon', sides: 3, scale: 1.12 }, pays: [8, 30, 100] },
  { id: 'square', label: 'Square', color: 0x60a5fa, shape: { kind: 'polygon', sides: 4, rotation: Math.PI / 4, scale: 1.14 }, pays: [15, 50, 200] },
  { id: 'diamond', label: 'Diamond', color: 0xf472b6, shape: { kind: 'polygon', sides: 4, squashX: 0.68, scale: 1.1 }, pays: [30, 150, 800] },
  { id: 'hexagon', label: 'Hexagon', color: 0xa78bfa, shape: { kind: 'polygon', sides: 6, rotation: Math.PI / 6 }, pays: [40, 200, 1000] },
  { id: 'star', label: 'Star', color: 0xfacc15, shape: { kind: 'star', points: 5, innerRatio: 0.46 }, pays: [100, 500, 5000] },
];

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
};

function strip(codes: string): readonly SymbolId[] {
  return [...codes].map((code) => {
    const id = STRIP_CODES[code];
    if (!id) throw new Error(`Unknown reel strip code "${code}"`);
    return id;
  });
}

/**
 * One strip per reel. Every strip holds the same symbol counts
 * (6 circles, 5 triangles, 4 squares, 2 diamonds, 2 hexagons, 1 star) in a different order.
 */
export const REEL_STRIPS: readonly (readonly SymbolId[])[] = [
  strip('CTSCDTCSHTCXSTCDTSCH'),
  strip('TCSCHTCDSCTXCSTCDTSH'),
  strip('SCTCDSCTHCXTCSDTCHTS'),
  strip('CSTCHCTDSTCXTCSHCTDS'),
  strip('TSCDCTSCHTCSXCTDCHTS'),
];

/** Row index on each reel, left to right. Row 0 is the top row. */
export const PAYLINES: readonly (readonly number[])[] = [
  [1, 1, 1, 1, 1],
  [0, 0, 0, 0, 0],
  [2, 2, 2, 2, 2],
  [0, 1, 2, 1, 0],
  [2, 1, 0, 1, 2],
];

export const PAYLINE_COLORS: readonly number[] = [0xfacc15, 0x2dd4bf, 0xf472b6, 0x60a5fa, 0xa78bfa];

/** Shortest winning run; pays[0] is the payout for this many symbols. */
export const MIN_MATCH = 3;

/** Selectable line bets; the total bet is the line bet times the number of paylines. */
export const LINE_BETS: readonly number[] = [1, 2, 5, 10, 20];
export const DEFAULT_BET_INDEX = 1;
export const START_BALANCE = 1000;

/** Logical (unscaled) scene layout in pixels. The view scales it to fit its host element. */
export const LAYOUT = {
  cell: 120,
  reelGap: 8,
  padding: 16,
} as const;

export const STAGE_WIDTH = REEL_COUNT * LAYOUT.cell + (REEL_COUNT - 1) * LAYOUT.reelGap + LAYOUT.padding * 2;
export const STAGE_HEIGHT = ROW_COUNT * LAYOUT.cell + LAYOUT.padding * 2;

/** Converts a 0xRRGGBB colour to a CSS hex string. */
export function cssColor(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}
