import { describe, expect, it, vi } from 'vitest';
import { LINE_BETS, PAYLINES, START_BALANCE } from '../src/game/config';
import { Game, type GamePhase, type SlotPresenter } from '../src/game/Game';
import { spin } from '../src/game/math';
import { SeededRng } from '../src/game/rng';

function fakePresenter(): SlotPresenter {
  return {
    showGrid: vi.fn(),
    spinTo: vi.fn(() => Promise.resolve()),
    hurry: vi.fn(),
    showWins: vi.fn(() => Promise.resolve()),
    clearWins: vi.fn(),
  };
}

/** First seed whose opening spin wins (or loses), so tests do not depend on magic numbers. */
function findSeed(wantWin: boolean): number {
  for (let seed = 1; seed < 10_000; seed++) {
    if (spin(new SeededRng(seed), 1).totalWin > 0 === wantWin) return seed;
  }
  throw new Error('No suitable seed found');
}

describe('Game', () => {
  it('starts idle with the starting balance and shows an initial grid', () => {
    const presenter = fakePresenter();
    const game = new Game(presenter, new SeededRng(1));
    expect(game.snapshot).toMatchObject({ phase: 'idle', balance: START_BALANCE, lastWin: 0, canSpin: true });
    expect(presenter.showGrid).toHaveBeenCalledTimes(1);
  });

  it('charges the total bet and pays the win of the spin', async () => {
    const seed = findSeed(true);
    const expected = spin(new SeededRng(seed), LINE_BETS[1]!);
    const presenter = fakePresenter();
    const game = new Game(presenter, new SeededRng(seed));
    const totalBet = game.snapshot.totalBet;
    expect(totalBet).toBe(LINE_BETS[1]! * PAYLINES.length);

    await game.spin();

    expect(presenter.spinTo).toHaveBeenCalledWith(expected.grid);
    expect(presenter.showWins).toHaveBeenCalledWith(expected.wins);
    expect(game.snapshot).toMatchObject({
      phase: 'idle',
      balance: START_BALANCE - totalBet + expected.totalWin,
      lastWin: expected.totalWin,
    });
  });

  it('skips the win presentation on a losing spin', async () => {
    const presenter = fakePresenter();
    const game = new Game(presenter, new SeededRng(findSeed(false)));
    await game.spin();
    expect(presenter.showWins).not.toHaveBeenCalled();
    expect(game.snapshot.balance).toBe(START_BALANCE - game.snapshot.totalBet);
  });

  it('moves through idle, spinning, presenting and back to idle', async () => {
    const game = new Game(fakePresenter(), new SeededRng(3));
    const phases: GamePhase[] = [];
    game.events.on('change', (snapshot) => phases.push(snapshot.phase));
    await game.spin();
    expect(phases).toEqual(['spinning', 'presenting', 'idle']);
  });

  it('hurries the reels instead of starting a second spin', async () => {
    const presenter = fakePresenter();
    let stopReels = (): void => {};
    presenter.spinTo = vi.fn(() => new Promise<void>((resolve) => (stopReels = resolve)));
    const game = new Game(presenter, new SeededRng(3));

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
    const game = new Game(presenter, new SeededRng(findSeed(false)));
    for (let i = 0; i < LINE_BETS.length; i++) game.changeBet(1);
    const totalBet = game.snapshot.totalBet;
    let rounds = 0;
    while (game.snapshot.canSpin && rounds < 10_000) {
      await game.spin();
      rounds++;
    }
    expect(game.snapshot.balance).toBeLessThan(totalBet);
    const calls = vi.mocked(presenter.spinTo).mock.calls.length;
    await game.spin();
    expect(presenter.spinTo).toHaveBeenCalledTimes(calls);

    game.resetBalance();
    expect(game.snapshot).toMatchObject({ balance: START_BALANCE, canSpin: true });
  });
});
