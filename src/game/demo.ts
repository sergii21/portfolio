import { REEL_STRIPS, ROW_COUNT, type SymbolId } from './config';

/**
 * Stops that put the given symbols on the middle row, left to right. For
 * symbols other than the scatter, a position with no scatter in view is chosen
 * so the result shows exactly what was asked for.
 */
function stopsForMiddleRow(symbols: readonly SymbolId[]): number[] {
  return symbols.map((symbol, reel) => {
    const strip = REEL_STRIPS[reel]!;
    const windowAt = (stop: number): SymbolId[] =>
      Array.from({ length: ROW_COUNT }, (_, row) => strip[(stop + row) % strip.length]!);
    const stop = strip.findIndex((_, candidate) => {
      const view = windowAt(candidate);
      return view[1] === symbol && (symbol === 'scatter' || !view.includes('scatter'));
    });
    if (stop < 0) throw new Error(`Reel ${reel + 1} cannot show "${symbol}" on the middle row`);
    return stop;
  });
}

/** Two early scatters, then a third on the last reel: anticipation followed by free spins. */
export const DEMO_FREE_SPINS_STOPS: readonly number[] = stopsForMiddleRow(['scatter', 'scatter', 'star', 'star', 'scatter']);

/** Five hexagons on the middle line, two of them wilds: a mega win at any bet. */
export const DEMO_BIG_WIN_STOPS: readonly number[] = stopsForMiddleRow(['hexagon', 'wild', 'hexagon', 'wild', 'hexagon']);
