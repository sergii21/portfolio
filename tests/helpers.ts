import { REEL_COUNT, REEL_STRIPS, ROW_COUNT, type SymbolId } from '../src/game/config';
import type { Grid } from '../src/game/math';

/** Builds a grid from rows written top to bottom, which is easier to read than columns. */
export function gridFromRows(rows: SymbolId[][]): Grid {
  return Array.from({ length: REEL_COUNT }, (_, reel) => rows.map((row) => row[reel]!));
}

function windowAt(reel: number, stop: number): SymbolId[] {
  const strip = REEL_STRIPS[reel]!;
  return Array.from({ length: ROW_COUNT }, (_, row) => strip[(stop + row) % strip.length]!);
}

/** A stop for `reel` whose visible window does (or does not) contain a scatter. */
export function stopWithScatter(reel: number, wanted: boolean): number {
  const stop = REEL_STRIPS[reel]!.findIndex((_, index) => windowAt(reel, index).includes('scatter') === wanted);
  if (stop < 0) throw new Error(`No stop on reel ${reel} with scatter=${wanted}`);
  return stop;
}

/** Stops that put a scatter on exactly the first `count` reels. */
export function stopsWithScatters(count: number): number[] {
  return Array.from({ length: REEL_COUNT }, (_, reel) => stopWithScatter(reel, reel < count));
}
