import {
  BIG_WIN_BETS,
  FREE_SPINS_AWARDS,
  MEGA_WIN_BETS,
  MIN_MATCH,
  PAYING_SYMBOLS,
  PAYLINES,
  REEL_COUNT,
  REEL_STRIPS,
  ROW_COUNT,
  SYMBOL_BY_ID,
  type SymbolId,
} from './config';
import type { Rng } from './rng';

export interface Cell {
  reel: number;
  row: number;
}

export interface LineWin {
  lineIndex: number;
  symbol: SymbolId;
  /** Number of matching symbols counted from the first reel, wilds included. */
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
  /** Every scatter in view, whether or not it triggers the feature. */
  scatters: Cell[];
  freeSpinsAwarded: number;
  totalWin: number;
}

export type WinTier = 'none' | 'win' | 'big' | 'mega';

const TOP_SYMBOL = PAYING_SYMBOLS[PAYING_SYMBOLS.length - 1]!.id;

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

/** Payout multiplier for `count` matching symbols, or 0 when the run is too short or the symbol does not pay. */
export function payoutMultiplier(symbol: SymbolId, count: number): number {
  return SYMBOL_BY_ID[symbol].pays?.[count - MIN_MATCH] ?? 0;
}

/**
 * Reads one payline, left to right. Wilds stand in for the first paying symbol
 * on the line; a line made only of wilds pays as the top symbol. Returns the
 * paying symbol and the length of the run from the first reel, or `null`.
 */
export function matchLine(symbols: readonly SymbolId[]): { symbol: SymbolId; count: number } | null {
  const symbol = symbols.find((id) => id !== 'wild') ?? TOP_SYMBOL;
  let count = 0;
  while (count < symbols.length && (symbols[count] === symbol || symbols[count] === 'wild')) count++;
  return payoutMultiplier(symbol, count) > 0 ? { symbol, count } : null;
}

/** Finds every winning payline in the grid. */
export function evaluateLines(grid: Grid, lineBet: number): LineWin[] {
  const wins: LineWin[] = [];
  PAYLINES.forEach((line, lineIndex) => {
    const match = matchLine(line.map((row, reel) => grid[reel]![row]!));
    if (match) {
      wins.push({
        lineIndex,
        symbol: match.symbol,
        count: match.count,
        payout: payoutMultiplier(match.symbol, match.count) * lineBet,
        cells: line.slice(0, match.count).map((row, reel) => ({ reel, row })),
      });
    }
  });
  return wins;
}

export function findScatters(grid: Grid): Cell[] {
  return grid.flatMap((column, reel) =>
    column.flatMap((symbol, row) => (symbol === 'scatter' ? [{ reel, row }] : [])),
  );
}

export function freeSpinsFor(scatterCount: number): number {
  const best = Math.min(scatterCount, REEL_COUNT);
  return FREE_SPINS_AWARDS[best] ?? 0;
}

/** Evaluates the grid at the given stops. Deterministic, so results can be replayed and tested. */
export function resolveStops(stops: readonly number[], lineBet: number): SpinResult {
  const grid = gridFromStops(stops);
  const wins = evaluateLines(grid, lineBet);
  const scatters = findScatters(grid);
  return {
    stops: [...stops],
    grid,
    wins,
    scatters,
    freeSpinsAwarded: freeSpinsFor(scatters.length),
    totalWin: wins.reduce((sum, win) => sum + win.payout, 0),
  };
}

/** Draws a stop position for every reel and evaluates the resulting grid. */
export function spin(rng: Rng, lineBet: number): SpinResult {
  return resolveStops(
    REEL_STRIPS.map((strip) => rng.nextInt(strip.length)),
    lineBet,
  );
}

export function winTier(totalWin: number, totalBet: number): WinTier {
  if (totalWin <= 0) return 'none';
  if (totalWin >= totalBet * MEGA_WIN_BETS) return 'mega';
  if (totalWin >= totalBet * BIG_WIN_BETS) return 'big';
  return 'win';
}

/**
 * The first reel that spins "in anticipation": two scatters have already
 * landed on the reels before it, so one more would trigger free spins.
 * Returns `null` when no reel qualifies.
 */
export function anticipationReel(grid: Grid): number | null {
  let scatters = 0;
  for (let reel = 0; reel < REEL_COUNT - 1; reel++) {
    if (grid[reel]!.includes('scatter')) scatters++;
    if (scatters === MIN_MATCH - 1) return reel + 1;
  }
  return null;
}

export interface RtpBreakdown {
  /** Expected line wins of one spin, as a share of its bet. */
  lines: number;
  /** Expected number of free spins awarded by one spin. */
  freeSpinsPerSpin: number;
  /** Line wins plus the value of the free spins they lead to. */
  total: number;
}

/**
 * Exact return to player, computed from the reel strips and the paytable.
 *
 * Lines: every stop is equally likely and a payline reads one row per reel, so
 * the chance of a symbol on a payline position is its share of that strip. All
 * paylines therefore share one expected return, found by walking every
 * combination of symbols across the five reels.
 *
 * Free spins: a free spin costs nothing, returns the same line wins and can
 * retrigger, so with q free spins awarded per spin the total is lines / (1 − q).
 */
export function theoreticalRtp(): RtpBreakdown {
  const shares = REEL_STRIPS.map((strip) => {
    const counts = new Map<SymbolId, number>();
    strip.forEach((id) => counts.set(id, (counts.get(id) ?? 0) + 1));
    return [...counts].map(([id, count]) => [id, count / strip.length] as const);
  });

  let lines = 0;
  const walk = (reel: number, probability: number, symbols: SymbolId[]): void => {
    if (reel === REEL_COUNT) {
      const match = matchLine(symbols);
      if (match) lines += probability * payoutMultiplier(match.symbol, match.count);
      return;
    }
    for (const [id, share] of shares[reel]!) walk(reel + 1, probability * share, [...symbols, id]);
  };
  walk(0, 1, []);

  // Chance that each reel shows at least one scatter, then the distribution of their count.
  const scatterChance = REEL_STRIPS.map((strip) => {
    const stopsInView = strip.filter((_, stop) =>
      Array.from({ length: ROW_COUNT }, (_, row) => strip[(stop + row) % strip.length]).includes('scatter'),
    ).length;
    return stopsInView / strip.length;
  });
  let distribution = [1];
  for (const chance of scatterChance) {
    const next = new Array<number>(distribution.length + 1).fill(0);
    distribution.forEach((probability, count) => {
      next[count]! += probability * (1 - chance);
      next[count + 1]! += probability * chance;
    });
    distribution = next;
  }
  const freeSpinsPerSpin = distribution.reduce((sum, probability, count) => sum + probability * freeSpinsFor(count), 0);

  return { lines, freeSpinsPerSpin, total: lines / (1 - freeSpinsPerSpin) };
}
