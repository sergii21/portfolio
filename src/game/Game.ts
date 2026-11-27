import { DEFAULT_BET_INDEX, LINE_BETS, PAYLINES, REEL_COUNT, START_BALANCE } from './config';
import { Emitter } from './Emitter';
import { gridFromStops, spin, type Grid, type LineWin } from './math';
import type { Rng } from './rng';
import { StateMachine } from './StateMachine';

export type GamePhase = 'idle' | 'spinning' | 'presenting';

/** Immutable view of the game state, published to the UI on every change. */
export interface GameSnapshot {
  phase: GamePhase;
  balance: number;
  lineBet: number;
  totalBet: number;
  lastWin: number;
  canSpin: boolean;
  canLowerBet: boolean;
  canRaiseBet: boolean;
}

/**
 * What the game needs from its renderer. The controller depends on this
 * interface only, so it runs in unit tests without PixiJS or a browser.
 */
export interface SlotPresenter {
  /** Shows a grid immediately, without animation. */
  showGrid(grid: Grid): void;
  /** Spins the reels and resolves once they have all stopped on `grid`. */
  spinTo(grid: Grid): Promise<void>;
  /** Speeds up a spin that is in progress. */
  hurry(): void;
  /** Highlights winning lines; resolves when the presentation ends. */
  showWins(wins: readonly LineWin[]): Promise<void>;
  clearWins(): void;
}

/** Game controller: owns balance, bet and phase, and drives the presenter. */
export class Game {
  readonly events = new Emitter<{ change: GameSnapshot }>();

  private readonly phase = new StateMachine<GamePhase>('idle', {
    idle: ['spinning'],
    spinning: ['presenting'],
    presenting: ['idle'],
  });

  private balance = START_BALANCE;
  private betIndex = DEFAULT_BET_INDEX;
  private lastWin = 0;

  constructor(
    private readonly presenter: SlotPresenter,
    private readonly rng: Rng,
  ) {
    this.phase.onChange(() => this.publish());
    this.presenter.showGrid(gridFromStops(new Array<number>(REEL_COUNT).fill(0)));
  }

  get snapshot(): GameSnapshot {
    const idle = this.phase.state === 'idle';
    return {
      phase: this.phase.state,
      balance: this.balance,
      lineBet: this.lineBet,
      totalBet: this.totalBet,
      lastWin: this.lastWin,
      canSpin: idle && this.balance >= this.totalBet,
      canLowerBet: idle && this.betIndex > 0,
      canRaiseBet: idle && this.betIndex < LINE_BETS.length - 1,
    };
  }

  /**
   * Plays one round. The outcome is decided before the reels move; the
   * animation only reveals it. Calling this during a spin hurries the reels.
   */
  async spin(): Promise<void> {
    if (this.phase.state === 'spinning') {
      this.presenter.hurry();
      return;
    }
    if (!this.snapshot.canSpin) return;

    const result = spin(this.rng, this.lineBet);
    this.balance -= this.totalBet;
    this.lastWin = 0;
    this.presenter.clearWins();
    this.phase.transition('spinning');

    await this.presenter.spinTo(result.grid);

    this.balance += result.totalWin;
    this.lastWin = result.totalWin;
    this.phase.transition('presenting');

    if (result.wins.length > 0) {
      await this.presenter.showWins(result.wins);
    }
    this.phase.transition('idle');
  }

  changeBet(step: -1 | 1): void {
    if (this.phase.state !== 'idle') return;
    const next = this.betIndex + step;
    if (next < 0 || next >= LINE_BETS.length) return;
    this.betIndex = next;
    this.publish();
  }

  /** Restores the starting balance, for when the play credits run out. */
  resetBalance(): void {
    if (this.phase.state !== 'idle') return;
    this.balance = START_BALANCE;
    this.lastWin = 0;
    this.presenter.clearWins();
    this.publish();
  }

  private get lineBet(): number {
    return LINE_BETS[this.betIndex]!;
  }

  private get totalBet(): number {
    return this.lineBet * PAYLINES.length;
  }

  private publish(): void {
    this.events.emit('change', this.snapshot);
  }
}
