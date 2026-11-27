import { describe, expect, it } from 'vitest';
import { LINE_BETS, PAYLINES } from '../src/game/config';
import { DEMO_BIG_WIN_STOPS, DEMO_FREE_SPINS_STOPS } from '../src/game/demo';
import { anticipationReel, resolveStops, winTier } from '../src/game/math';

describe('demo shortcuts', () => {
  it('trigger free spins with anticipation on the last three reels', () => {
    const result = resolveStops(DEMO_FREE_SPINS_STOPS, 1);
    expect(result.scatters.map((cell) => cell.reel)).toEqual([0, 1, 4]);
    expect(result.freeSpinsAwarded).toBe(8);
    expect(anticipationReel(result.grid)).toBe(2);
  });

  it('produce a mega win at every bet without triggering the feature', () => {
    for (const lineBet of LINE_BETS) {
      const result = resolveStops(DEMO_BIG_WIN_STOPS, lineBet);
      expect(result.wins).toContainEqual(expect.objectContaining({ lineIndex: 0, symbol: 'hexagon', count: 5 }));
      expect(result.freeSpinsAwarded).toBe(0);
      expect(winTier(result.totalWin, lineBet * PAYLINES.length)).toBe('mega');
    }
  });
});
