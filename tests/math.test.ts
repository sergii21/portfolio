import { describe, expect, it } from 'vitest';
import { PAYLINES, REEL_COUNT, REEL_STRIPS, ROW_COUNT, type SymbolId } from '../src/game/config';
import { evaluate, gridFromStops, payoutMultiplier, spin, theoreticalRtp, type Grid } from '../src/game/math';
import { SeededRng } from '../src/game/rng';

/** Builds a grid from rows written top to bottom, which is easier to read than columns. */
function gridFromRows(rows: SymbolId[][]): Grid {
  return Array.from({ length: REEL_COUNT }, (_, reel) => rows.map((row) => row[reel]!));
}

describe('reel strips', () => {
  it('hold the same symbol counts on every reel', () => {
    const counts = REEL_STRIPS.map((strip) =>
      strip.reduce<Record<string, number>>((acc, id) => ({ ...acc, [id]: (acc[id] ?? 0) + 1 }), {}),
    );
    for (const count of counts) {
      expect(count).toEqual({ circle: 6, triangle: 5, square: 4, diamond: 2, hexagon: 2, star: 1 });
    }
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

describe('evaluate', () => {
  it('pays three of a kind from the first reel on the middle line', () => {
    const grid = gridFromRows([
      ['circle', 'triangle', 'square', 'circle', 'triangle'],
      ['star', 'star', 'star', 'circle', 'square'],
      ['square', 'circle', 'triangle', 'triangle', 'circle'],
    ]);
    const wins = evaluate(grid, 2);
    expect(wins).toHaveLength(1);
    expect(wins[0]).toMatchObject({ lineIndex: 0, symbol: 'star', count: 3, payout: 100 * 2 });
    expect(wins[0]!.cells).toEqual([
      { reel: 0, row: 1 },
      { reel: 1, row: 1 },
      { reel: 2, row: 1 },
    ]);
  });

  it('pays five of a kind with the top multiplier', () => {
    const grid = gridFromRows([
      ['hexagon', 'hexagon', 'hexagon', 'hexagon', 'hexagon'],
      ['circle', 'triangle', 'square', 'circle', 'triangle'],
      ['square', 'circle', 'triangle', 'triangle', 'circle'],
    ]);
    const wins = evaluate(grid, 1);
    expect(wins).toEqual([expect.objectContaining({ lineIndex: 1, symbol: 'hexagon', count: 5, payout: 1000 })]);
  });

  it('does not pay runs that start after the first reel or are shorter than three', () => {
    const grid = gridFromRows([
      ['circle', 'star', 'star', 'star', 'star'],
      ['triangle', 'triangle', 'square', 'triangle', 'triangle'],
      ['square', 'circle', 'triangle', 'diamond', 'hexagon'],
    ]);
    expect(evaluate(grid, 1)).toEqual([]);
  });

  it('follows V-shaped paylines', () => {
    const grid = gridFromRows([
      ['diamond', 'circle', 'square', 'circle', 'diamond'],
      ['circle', 'diamond', 'circle', 'diamond', 'square'],
      ['square', 'triangle', 'diamond', 'triangle', 'circle'],
    ]);
    const wins = evaluate(grid, 1);
    expect(wins).toEqual([expect.objectContaining({ lineIndex: 3, symbol: 'diamond', count: 5, payout: 800 })]);
    expect(wins[0]!.cells.map((cell) => cell.row)).toEqual(PAYLINES[3]);
  });

  it('reports every winning line when several pay at once', () => {
    const grid = gridFromRows([
      ['circle', 'circle', 'circle', 'square', 'triangle'],
      ['triangle', 'triangle', 'triangle', 'triangle', 'circle'],
      ['square', 'star', 'square', 'circle', 'square'],
    ]);
    const wins = evaluate(grid, 5);
    expect(wins.map((win) => [win.lineIndex, win.symbol, win.count])).toEqual([
      [0, 'triangle', 4],
      [1, 'circle', 3],
    ]);
    expect(wins.reduce((sum, win) => sum + win.payout, 0)).toBe((30 + 5) * 5);
  });
});

describe('payoutMultiplier', () => {
  it('is zero below three of a kind', () => {
    expect(payoutMultiplier('star', 1)).toBe(0);
    expect(payoutMultiplier('star', 2)).toBe(0);
    expect(payoutMultiplier('star', 3)).toBe(100);
  });
});

describe('spin', () => {
  it('is reproducible for a given seed', () => {
    const first = spin(new SeededRng(42), 1);
    const second = spin(new SeededRng(42), 1);
    expect(second).toEqual(first);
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
  it('lands in the intended 94-97% band', () => {
    const rtp = theoreticalRtp();
    expect(rtp).toBeGreaterThan(0.94);
    expect(rtp).toBeLessThan(0.97);
  });

  it('matches a full enumeration of every stop combination on one payline', () => {
    const line = PAYLINES[3]!;
    const lengths = REEL_STRIPS.map((strip) => strip.length);
    const stops = new Array<number>(REEL_COUNT).fill(0);
    let combinations = 0;
    let paid = 0;
    const visit = (reel: number): void => {
      if (reel === REEL_COUNT) {
        combinations++;
        const first = REEL_STRIPS[0]![(stops[0]! + line[0]!) % lengths[0]!]!;
        let count = 1;
        while (count < REEL_COUNT && REEL_STRIPS[count]![(stops[count]! + line[count]!) % lengths[count]!] === first) count++;
        paid += payoutMultiplier(first, count);
        return;
      }
      for (let stop = 0; stop < lengths[reel]!; stop++) {
        stops[reel] = stop;
        visit(reel + 1);
      }
    };
    visit(0);
    expect(combinations).toBe(lengths.reduce((product, length) => product * length, 1));
    expect(paid / combinations).toBeCloseTo(theoreticalRtp(), 10);
  });
});
