import { MIN_MATCH, PAYLINES, REEL_COUNT, REEL_STRIPS, ROW_COUNT, SYMBOLS, SYMBOL_BY_ID, type SymbolId } from './config';
import type { Rng } from './rng';

export interface Cell {
  reel: number;
  row: number;
}

export interface LineWin {
  lineIndex: number;
  symbol: SymbolId;
  /** Number of matching symbols counted from the first reel. */
  count: number;
  payout: number;
  cells: Cell[];
}

/** Visible symbols, indexed as grid[reel][row]. */
export type Grid = readonly (readonly SymbolId[])[];

export interface SpinResult {
  /** Index on each reel strip of the symbol shown in the top row. */
  stops: number[];
  grid: Grid;
  wins: LineWin[];
  totalWin: number;
}

/** Symbols visible on each reel when it stops at the given strip positions. */
export function gridFromStops(stops: readonly number[]): Grid {
  if (stops.length !== REEL_COUNT) {
    throw new RangeError(`Expected ${REEL_COUNT} stops, got ${stops.length}`);
  }
  return stops.map((stop, reel) => {
    const strip = REEL_STRIPS[reel]!;
    return Array.from({ length: ROW_COUNT }, (_, row) => strip[(stop + row) % strip.length]!);
  });
}

/** Payout multiplier for `count` matching symbols, or 0 when the run is too short. */
export function payoutMultiplier(symbol: SymbolId, count: number): number {
  return SYMBOL_BY_ID[symbol].pays[count - MIN_MATCH] ?? 0;
}

/** Finds every payline that starts with a run of three or more identical symbols. */
export function evaluate(grid: Grid, lineBet: number): LineWin[] {
  const wins: LineWin[] = [];
  PAYLINES.forEach((line, lineIndex) => {
    const first = grid[0]![line[0]!]!;
    let count = 1;
    while (count < REEL_COUNT && grid[count]![line[count]!] === first) count++;
    const multiplier = payoutMultiplier(first, count);
    if (multiplier > 0) {
      wins.push({
        lineIndex,
        symbol: first,
        count,
        payout: multiplier * lineBet,
        cells: line.slice(0, count).map((row, reel) => ({ reel, row })),
      });
    }
  });
  return wins;
}

/** Draws a stop position for every reel and evaluates the resulting grid. */
export function spin(rng: Rng, lineBet: number): SpinResult {
  const stops = REEL_STRIPS.map((strip) => rng.nextInt(strip.length));
  const grid = gridFromStops(stops);
  const wins = evaluate(grid, lineBet);
  const totalWin = wins.reduce((sum, win) => sum + win.payout, 0);
  return { stops, grid, wins, totalWin };
}

/**
 * Exact return to player, computed from the reel strips and the paytable.
 *
 * Each payline reads one row per reel and every stop is equally likely, so the
 * chance of a symbol landing on a payline position is its share of that strip.
 * All paylines therefore have the same expected return, which is also the RTP.
 */
export function theoreticalRtp(): number {
  let expectedReturn = 0;
  for (const symbol of SYMBOLS) {
    const share = REEL_STRIPS.map((strip) => strip.filter((id) => id === symbol.id).length / strip.length);
    let runProbability = 1;
    for (let reel = 0; reel < REEL_COUNT; reel++) {
      runProbability *= share[reel]!;
      const count = reel + 1;
      const runEndsHere = count === REEL_COUNT ? 1 : 1 - share[count]!;
      expectedReturn += payoutMultiplier(symbol.id, count) * runProbability * runEndsHere;
    }
  }
  return expectedReturn;
}
