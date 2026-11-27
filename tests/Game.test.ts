import { describe, expect, it, vi } from 'vitest';
import { LINE_BETS, PAYLINES, START_BALANCE } from '../src/game/config';
import { Game, type Banner, type GamePhase, type SlotPresenter, type WinPresentation } from '../src/game/Game';
import { resolveStops, spin } from '../src/game/math';
import { SeededRng, type Rng } from '../src/game/rng';
import { stopsWithScatters } from './helpers';

function fakePresenter(): SlotPresenter {
  return {
    showGrid: vi.fn(),
    spinTo: vi.fn(() => Promise.resolve()),
    hurry: vi.fn(),
    showWins: vi.fn(() => Promise.resolve()),
    clearWins: vi.fn(),
    showBanner: vi.fn(() => Promise.resolve()),
    setFreeSpinsMode: vi.fn(),
  };
}

/** First seed whose opening spin matches `wanted`, so tests do not depend on magic numbers. */
function findSeed(wanted: (totalWin: number, freeSpins: number) => boolean): number {
  for (let seed = 1; seed < 10_000; seed++) {
    const result = spin(new SeededRng(seed), 1);
    if (wanted(result.totalWin, result.freeSpinsAwarded)) return seed;
  }
  throw new Error('No suitable seed found');
}

const winningSeed = findSeed((win, freeSpins) => win > 0 && freeSpins === 0);
const losingSeed = findSeed((win, freeSpins) => win === 0 && freeSpins === 0);

/** An RNG that always stops every reel at 0: a losing grid with no scatters. */
const dullRng: Rng = { nextInt: () => 0 };

describe('Game', () => {
  it('starts idle with the starting balance and shows an initial grid', () => {
    const presenter = fakePresenter();
    const game = new Game(presenter, new SeededRng(1));
    expect(game.snapshot).toMatchObject({
      phase: 'idle',
      balance: START_BALANCE,
      lastWin: 0,
      canSpin: true,
      freeSpins: null,
      autoplayRemaining: 0,
      turbo: false,
    });
    expect(presenter.showGrid).toHaveBeenCalledTimes(1);
  });

  it('charges the total bet and pays the win of the spin', async () => {
    const expected = spin(new SeededRng(winningSeed), LINE_BETS[1]!);
    const presenter = fakePresenter();
    const game = new Game(presenter, new SeededRng(winningSeed));
    const totalBet = game.snapshot.totalBet;
    expect(totalBet).toBe(LINE_BETS[1]! * PAYLINES.length);

    await game.spin();

    expect(presenter.spinTo).toHaveBeenCalledWith(expected.grid, { turbo: false, anticipationFrom: null });
    expect(presenter.showWins).toHaveBeenCalledWith(
      expect.objectContaining({ wins: expected.wins, scatters: [], totalWin: expected.totalWin, quick: false }),
    );
    expect(game.snapshot).toMatchObject({
      phase: 'idle',
      balance: START_BALANCE - totalBet + expected.totalWin,
      lastWin: expected.totalWin,
    });
  });

  it('skips the win presentation on a losing spin', async () => {
    const presenter = fakePresenter();
    const game = new Game(presenter, new SeededRng(losingSeed));
    await game.spin();
    expect(presenter.showWins).not.toHaveBeenCalled();
    expect(game.snapshot.balance).toBe(START_BALANCE - game.snapshot.totalBet);
  });

  it('moves through spinning and presenting and back to idle', async () => {
    const game = new Game(fakePresenter(), new SeededRng(losingSeed));
    const phases: GamePhase[] = [];
    game.events.on('change', (snapshot) => phases.push(snapshot.phase));
    await game.spin();
    expect(phases).toEqual(['spinning', 'presenting', 'idle']);
  });

  it('fast-forwards instead of starting a second round', async () => {
    const presenter = fakePresenter();
    let stopReels = (): void => {};
    presenter.spinTo = vi.fn(() => new Promise<void>((resolve) => (stopReels = resolve)));
    const game = new Game(presenter, dullRng);

    const round = game.spin();
    await game.spin();
    expect(presenter.hurry).toHaveBeenCalledTimes(1);
    expect(presenter.spinTo).toHaveBeenCalledTimes(1);
    expect(game.snapshot.balance).toBe(START_BALANCE - game.snapshot.totalBet);

    stopReels();
    await round;
    expect(game.snapshot.phase).toBe('idle');
  });

  it('changes the bet within its limits and only while idle', () => {
    const game = new Game(fakePresenter(), new SeededRng(1));
    game.changeBet(-1);
    expect(game.snapshot).toMatchObject({ lineBet: LINE_BETS[0], canLowerBet: false });
    game.changeBet(-1);
    expect(game.snapshot.lineBet).toBe(LINE_BETS[0]);
    for (let i = 0; i < LINE_BETS.length + 2; i++) game.changeBet(1);
    expect(game.snapshot).toMatchObject({ lineBet: LINE_BETS.at(-1), canRaiseBet: false });
  });

  it('refuses to spin when the balance cannot cover the bet, until it is reset', async () => {
    const presenter = fakePresenter();
    const game = new Game(presenter, dullRng);
    for (let i = 0; i < LINE_BETS.length; i++) game.changeBet(1);
    const totalBet = game.snapshot.totalBet;
    while (game.snapshot.canSpin) await game.spin();
    expect(game.snapshot.balance).toBeLessThan(totalBet);

    const rounds = vi.mocked(presenter.spinTo).mock.calls.length;
    await game.spin();
    expect(presenter.spinTo).toHaveBeenCalledTimes(rounds);

    game.resetBalance();
    expect(game.snapshot).toMatchObject({ balance: START_BALANCE, canSpin: true });
  });

  it('passes turbo to the presenter and shortens the win presentation', async () => {
    const presenter = fakePresenter();
    const game = new Game(presenter, new SeededRng(winningSeed));
    game.setTurbo(true);
    expect(game.snapshot.turbo).toBe(true);
    await game.spin();
    expect(presenter.spinTo).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ turbo: true }));
    expect(presenter.showWins).toHaveBeenCalledWith(expect.objectContaining({ quick: true }));
  });

  describe('autoplay', () => {
    it('plays the requested number of paid rounds', async () => {
      const presenter = fakePresenter();
      const game = new Game(presenter, dullRng);
      await game.startAutoplay(5);
      expect(presenter.spinTo).toHaveBeenCalledTimes(5);
      expect(game.snapshot).toMatchObject({
        phase: 'idle',
        autoplayRemaining: 0,
        balance: START_BALANCE - 5 * game.snapshot.totalBet,
      });
    });

    it('stops after the round in progress when asked', async () => {
      const presenter = fakePresenter();
      const game = new Game(presenter, dullRng);
      presenter.spinTo = vi.fn(() => {
        if (vi.mocked(presenter.spinTo).mock.calls.length === 2) game.stopAutoplay();
        return Promise.resolve();
      });
      await game.startAutoplay(10);
      expect(presenter.spinTo).toHaveBeenCalledTimes(2);
      expect(game.snapshot.autoplayRemaining).toBe(0);
    });

    it('stops when the balance runs out', async () => {
      const presenter = fakePresenter();
      const game = new Game(presenter, dullRng);
      for (let i = 0; i < LINE_BETS.length; i++) game.changeBet(1);
      const affordable = Math.floor(START_BALANCE / game.snapshot.totalBet);
      await game.startAutoplay(affordable + 10);
      expect(presenter.spinTo).toHaveBeenCalledTimes(affordable);
      expect(game.snapshot).toMatchObject({ phase: 'idle', autoplayRemaining: 0 });
    });
  });

  describe('free spins', () => {
    it('plays the awarded spins without charging and pays their wins', async () => {
      const presenter = fakePresenter();
      const banners: Banner[] = [];
      presenter.showBanner = vi.fn((banner: Banner) => {
        banners.push(banner);
        return Promise.resolve();
      });
      const game = new Game(presenter, dullRng);
      const totalBet = game.snapshot.totalBet;
      const trigger = resolveStops(stopsWithScatters(3), game.snapshot.lineBet);
      game.forceNextStops(trigger.stops);

      const freeSpinsSeen: number[] = [];
      game.events.on('change', (snapshot) => {
        if (snapshot.phase === 'spinning' && snapshot.freeSpins) freeSpinsSeen.push(snapshot.freeSpins.played);
      });

      await game.spin();

      // One paid round plus eight free ones; only the first is charged.
      expect(presenter.spinTo).toHaveBeenCalledTimes(1 + 8);
      expect(freeSpinsSeen).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
      expect(banners).toEqual([
        { kind: 'freeSpinsStart', count: 8 },
        { kind: 'freeSpinsEnd', totalWin: 0 },
      ]);
      expect(vi.mocked(presenter.setFreeSpinsMode).mock.calls).toEqual([[true], [false]]);
      expect(game.snapshot).toMatchObject({
        phase: 'idle',
        freeSpins: null,
        balance: START_BALANCE - totalBet + trigger.totalWin,
      });
    });

    it('highlights the scatters that triggered the feature', async () => {
      const presenter = fakePresenter();
      const shown: WinPresentation[] = [];
      presenter.showWins = vi.fn((presentation: WinPresentation) => {
        shown.push(presentation);
        return Promise.resolve();
      });
      const game = new Game(presenter, dullRng);
      game.forceNextStops(stopsWithScatters(3));
      await game.spin();
      expect(shown[0]!.scatters.map((cell) => cell.reel)).toEqual([0, 1, 2]);
    });

    it('adds spins on a retrigger and sums the feature wins', async () => {
      const presenter = fakePresenter();
      const banners: Banner[] = [];
      presenter.showBanner = vi.fn((banner: Banner) => {
        banners.push(banner);
        return Promise.resolve();
      });
      // Paid round is forced; the first free spin retriggers, the rest stop at 0.
      const retrigger = stopsWithScatters(3);
      let draws = 0;
      const rng: Rng = { nextInt: () => (draws++ < retrigger.length ? retrigger[draws - 1]! : 0) };
      const game = new Game(presenter, rng);
      const retriggerWin = resolveStops(retrigger, game.snapshot.lineBet).totalWin;
      game.forceNextStops(retrigger);

      await game.spin();

      expect(presenter.spinTo).toHaveBeenCalledTimes(1 + 8 + 8);
      expect(banners).toEqual([
        { kind: 'freeSpinsStart', count: 8 },
        { kind: 'freeSpinsRetrigger', count: 8 },
        { kind: 'freeSpinsEnd', totalWin: retriggerWin },
      ]);
      expect(game.snapshot.lastWin).toBe(retriggerWin);
    });

    it('uses forced stops for one paid round only', async () => {
      const presenter = fakePresenter();
      const game = new Game(presenter, dullRng);
      game.forceNextStops(stopsWithScatters(2));
      await game.spin();
      await game.spin();
      const grids = vi.mocked(presenter.spinTo).mock.calls.map(([grid]) => grid);
      expect(grids[0]).toEqual(resolveStops(stopsWithScatters(2), 1).grid);
      expect(grids[1]).toEqual(resolveStops([0, 0, 0, 0, 0], 1).grid);
    });
  });
});
