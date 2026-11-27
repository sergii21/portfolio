import { describe, expect, it } from 'vitest';
import { PAYLINES, REEL_COUNT, REEL_STRIPS, ROW_COUNT, type SymbolId } from '../src/game/config';
import {
  anticipationReel,
  evaluateLines,
  findScatters,
  freeSpinsFor,
  gridFromStops,
  matchLine,
  payoutMultiplier,
  resolveStops,
  spin,
  theoreticalRtp,
  winTier,
} from '../src/game/math';
import { SeededRng } from '../src/game/rng';
import { gridFromRows, stopsWithScatters } from './helpers';

function countSymbols(strip: readonly SymbolId[]): Record<string, number> {
  return strip.reduce<Record<string, number>>((counts, id) => ({ ...counts, [id]: (counts[id] ?? 0) + 1 }), {});
}

describe('reel strips', () => {
  it('have the intended symbol counts', () => {
    const outer = { circle: 7, triangle: 6, square: 5, diamond: 3, hexagon: 2, star: 2, scatter: 1 };
    const middle = { circle: 6, triangle: 6, square: 5, diamond: 3, hexagon: 2, star: 1, wild: 2, scatter: 1 };
    expect(REEL_STRIPS.map(countSymbols)).toEqual([outer, middle, middle, middle, outer]);
  });

  it('never show two wilds or two scatters on one reel at once', () => {
    REEL_STRIPS.forEach((strip, reel) => {
      for (let stop = 0; stop < strip.length; stop++) {
        const view = gridFromStops(Array.from({ length: REEL_COUNT }, (_, index) => (index === reel ? stop : 0)))[reel]!;
        expect(view.filter((id) => id === 'wild').length).toBeLessThanOrEqual(1);
        expect(view.filter((id) => id === 'scatter').length).toBeLessThanOrEqual(1);
      }
    });
  });
});

describe('gridFromStops', () => {
  it('reads consecutive symbols from each strip and wraps at the end', () => {
    const lastStop = REEL_STRIPS[0]!.length - 1;
    const grid = gridFromStops([lastStop, 0, 0, 0, 0]);
    expect(grid).toHaveLength(REEL_COUNT);
    expect(grid[0]).toEqual([REEL_STRIPS[0]![lastStop], REEL_STRIPS[0]![0], REEL_STRIPS[0]![1]]);
    expect(grid[1]).toEqual(REEL_STRIPS[1]!.slice(0, ROW_COUNT));
  });

  it('rejects a wrong number of stops', () => {
    expect(() => gridFromStops([0, 0])).toThrow(RangeError);
  });
});

describe('matchLine', () => {
  it('counts a run of identical symbols from the first reel', () => {
    expect(matchLine(['star', 'star', 'star', 'circle', 'star'])).toEqual({ symbol: 'star', count: 3 });
  });

  it('lets wilds extend a run', () => {
    expect(matchLine(['square', 'wild', 'square', 'wild', 'circle'])).toEqual({ symbol: 'square', count: 4 });
  });

  it('gives leading wilds the first paying symbol that follows them', () => {
    expect(matchLine(['wild', 'wild', 'hexagon', 'circle', 'circle'])).toEqual({ symbol: 'hexagon', count: 3 });
  });

  it('pays a line of wilds as the top symbol', () => {
    expect(matchLine(['wild', 'wild', 'wild', 'wild', 'wild'])).toEqual({ symbol: 'star', count: 5 });
  });

  it('returns null for runs shorter than three and for scatters', () => {
    expect(matchLine(['star', 'star', 'circle', 'star', 'star'])).toBeNull();
    expect(matchLine(['scatter', 'scatter', 'scatter', 'wild', 'wild'])).toBeNull();
    expect(matchLine(['scatter', 'wild', 'wild', 'circle', 'circle'])).toBeNull();
  });
});

describe('evaluateLines', () => {
  it('pays three of a kind on the middle line', () => {
    const grid = gridFromRows([
      ['circle', 'triangle', 'square', 'circle', 'triangle'],
      ['star', 'star', 'star', 'circle', 'square'],
      ['square', 'circle', 'triangle', 'triangle', 'circle'],
    ]);
    const wins = evaluateLines(grid, 2);
    expect(wins).toHaveLength(1);
    expect(wins[0]).toMatchObject({ lineIndex: 0, symbol: 'star', count: 3, payout: 50 * 2 });
    expect(wins[0]!.cells).toEqual([
      { reel: 0, row: 1 },
      { reel: 1, row: 1 },
      { reel: 2, row: 1 },
    ]);
  });

  it('counts a wild in the middle of a line and reports its cell', () => {
    const grid = gridFromRows([
      ['hexagon', 'wild', 'hexagon', 'hexagon', 'circle'],
      ['circle', 'triangle', 'square', 'circle', 'triangle'],
      ['square', 'circle', 'triangle', 'triangle', 'square'],
    ]);
    const wins = evaluateLines(grid, 1);
    expect(wins).toEqual([expect.objectContaining({ lineIndex: 1, symbol: 'hexagon', count: 4, payout: 100 })]);
    expect(wins[0]!.cells).toContainEqual({ reel: 1, row: 0 });
  });

  it('follows V-shaped paylines', () => {
    const grid = gridFromRows([
      ['diamond', 'circle', 'square', 'circle', 'diamond'],
      ['circle', 'diamond', 'circle', 'diamond', 'square'],
      ['square', 'triangle', 'diamond', 'triangle', 'circle'],
    ]);
    const wins = evaluateLines(grid, 1);
    expect(wins).toEqual([expect.objectContaining({ lineIndex: 3, symbol: 'diamond', count: 5, payout: 200 })]);
    expect(wins[0]!.cells.map((cell) => cell.row)).toEqual(PAYLINES[3]);
  });

  it('reports every winning line when several pay at once', () => {
    const grid = gridFromRows([
      ['circle', 'circle', 'circle', 'square', 'triangle'],
      ['triangle', 'triangle', 'triangle', 'triangle', 'circle'],
      ['square', 'star', 'square', 'circle', 'square'],
    ]);
    const wins = evaluateLines(grid, 5);
    expect(wins.map((win) => [win.lineIndex, win.symbol, win.count])).toEqual([
      [0, 'triangle', 4],
      [1, 'circle', 3],
    ]);
    expect(wins.reduce((sum, win) => sum + win.payout, 0)).toBe((15 + 3) * 5);
  });
});

describe('scatters and free spins', () => {
  it('awards free spins for three or more scatters anywhere', () => {
    expect([0, 1, 2, 3, 4, 5].map(freeSpinsFor)).toEqual([0, 0, 0, 8, 12, 20]);
  });

  it('finds scatters and awards the feature from the stops', () => {
    const result = resolveStops(stopsWithScatters(3), 1);
    expect(findScatters(result.grid).map((cell) => cell.reel)).toEqual([0, 1, 2]);
    expect(result.freeSpinsAwarded).toBe(8);
    expect(resolveStops(stopsWithScatters(2), 1).freeSpinsAwarded).toBe(0);
  });

  it('flags the reel that spins in anticipation after two scatters', () => {
    expect(anticipationReel(gridFromStops(stopsWithScatters(2)))).toBe(2);
    expect(anticipationReel(gridFromStops(stopsWithScatters(1)))).toBeNull();
    expect(anticipationReel(gridFromStops(stopsWithScatters(0)))).toBeNull();
  });
});

describe('payoutMultiplier and winTier', () => {
  it('pays nothing below three of a kind or for non-paying symbols', () => {
    expect(payoutMultiplier('star', 2)).toBe(0);
    expect(payoutMultiplier('star', 3)).toBe(50);
    expect(payoutMultiplier('wild', 5)).toBe(0);
    expect(payoutMultiplier('scatter', 5)).toBe(0);
  });

  it('grades wins against the total bet', () => {
    expect(winTier(0, 10)).toBe('none');
    expect(winTier(99, 10)).toBe('win');
    expect(winTier(100, 10)).toBe('big');
    expect(winTier(300, 10)).toBe('mega');
  });
});

describe('spin', () => {
  it('is reproducible for a given seed', () => {
    expect(spin(new SeededRng(42), 1)).toEqual(spin(new SeededRng(42), 1));
  });

  it('returns a grid consistent with its stops and a total equal to the sum of line wins', () => {
    const rng = new SeededRng(7);
    for (let round = 0; round < 500; round++) {
      const result = spin(rng, 3);
      expect(result.grid).toEqual(gridFromStops(result.stops));
      expect(result.totalWin).toBe(result.wins.reduce((sum, win) => sum + win.payout, 0));
    }
  });
});

describe('return to player', () => {
  it('lands in the intended 95-97% band', () => {
    const rtp = theoreticalRtp();
    expect(rtp.total).toBeGreaterThan(0.95);
    expect(rtp.total).toBeLessThan(0.97);
    expect(rtp.total).toBeCloseTo(rtp.lines / (1 - rtp.freeSpinsPerSpin), 12);
  });

  it('matches a full enumeration of every stop combination', () => {
    // 26^5 = 11.9 million combinations: tally them with integer keys, then evaluate each distinct line once.
    const ids = [...new Set(REEL_STRIPS.flat())];
    const base = ids.length;
    const line = PAYLINES[3]!;
    const symbolAt = REEL_STRIPS.map((strip, reel) => strip.map((_, stop) => ids.indexOf(strip[(stop + line[reel]!) % strip.length]!)));
    const scatterAt = REEL_STRIPS.map((strip) =>
      strip.map((_, stop) =>
        Array.from({ length: ROW_COUNT }, (_, row) => strip[(stop + row) % strip.length]).includes('scatter') ? 1 : 0,
      ),
    );
    const [s0, s1, s2, s3, s4] = symbolAt as [number[], number[], number[], number[], number[]];
    const [f0, f1, f2, f3, f4] = scatterAt as [number[], number[], number[], number[], number[]];
    const lineTally = new Float64Array(base ** REEL_COUNT);
    const scatterTally = new Float64Array(REEL_COUNT + 1);

    for (let a = 0; a < s0.length; a++) {
      for (let b = 0; b < s1.length; b++) {
        for (let c = 0; c < s2.length; c++) {
          for (let d = 0; d < s3.length; d++) {
            const key = ((s0[a]! * base + s1[b]!) * base + s2[c]!) * base + s3[d]!;
            const scatters = f0[a]! + f1[b]! + f2[c]! + f3[d]!;
            for (let e = 0; e < s4.length; e++) {
              lineTally[key * base + s4[e]!]!++;
              scatterTally[scatters + f4[e]!]!++;
            }
          }
        }
      }
    }

    const combinations = REEL_STRIPS.reduce((product, strip) => product * strip.length, 1);
    let paid = 0;
    lineTally.forEach((count, key) => {
      if (count === 0) return;
      const symbols = Array.from({ length: REEL_COUNT }, (_, reel) => ids[Math.floor(key / base ** (REEL_COUNT - 1 - reel)) % base]!);
      const match = matchLine(symbols);
      if (match) paid += count * payoutMultiplier(match.symbol, match.count);
    });
    const freeSpins = scatterTally.reduce((sum, count, scatters) => sum + count * freeSpinsFor(scatters), 0);

    const rtp = theoreticalRtp();
    expect(lineTally.reduce((sum, count) => sum + count, 0)).toBe(combinations);
    expect(paid / combinations).toBeCloseTo(rtp.lines, 10);
    expect(freeSpins / combinations).toBeCloseTo(rtp.freeSpinsPerSpin, 10);
  }, 20_000);
});
