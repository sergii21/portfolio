import { DEFAULT_BET_INDEX, LINE_BETS, PAYLINES, REEL_COUNT, START_BALANCE } from './config';
import { Emitter } from './Emitter';
import {
  anticipationReel,
  gridFromStops,
  resolveStops,
  spin,
  winTier,
  type Cell,
  type Grid,
  type LineWin,
  type SpinResult,
  type WinTier,
} from './math';
import type { Rng } from './rng';
import { StateMachine } from './StateMachine';

export type GamePhase = 'idle' | 'spinning' | 'presenting' | 'feature';

export interface FreeSpinsState {
  /** Free spins started so far, including the one in progress. */
  played: number;
  total: number;
  won: number;
}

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
  /** Present while the free spins feature is running. */
  freeSpins: FreeSpinsState | null;
  autoplayRemaining: number;
  turbo: boolean;
}

export interface SpinOptions {
  turbo: boolean;
  /** First reel that should build suspense because a third scatter could still land. */
  anticipationFrom: number | null;
}

export interface WinPresentation {
  wins: readonly LineWin[];
  /** Scatters to highlight; empty unless they triggered free spins. */
  scatters: readonly Cell[];
  totalWin: number;
  tier: WinTier;
  /** Shortened presentation for turbo, autoplay and free spins. */
  quick: boolean;
}

export type Banner =
  | { kind: 'freeSpinsStart'; count: number }
  | { kind: 'freeSpinsRetrigger'; count: number }
  | { kind: 'freeSpinsEnd'; totalWin: number };

/**
 * What the game needs from its renderer. The controller depends on this
 * interface only, so it runs in unit tests without PixiJS or a browser.
 */
export interface SlotPresenter {
  /** Shows a grid immediately, without animation. */
  showGrid(grid: Grid): void;
  /** Spins the reels and resolves once they have all stopped on `grid`. */
  spinTo(grid: Grid, options: SpinOptions): Promise<void>;
  /** Fast-forwards whatever is animating: reels, a win presentation or a banner. */
  hurry(): void;
  /** Highlights wins; resolves when the presentation ends. */
  showWins(presentation: WinPresentation): Promise<void>;
  clearWins(): void;
  /** Shows a full-screen announcement; resolves when it has closed. */
  showBanner(banner: Banner): Promise<void>;
  setFreeSpinsMode(active: boolean): void;
}

/** Game controller: owns balance, bet, features and phase, and drives the presenter. */
export class Game {
  readonly events = new Emitter<{ change: GameSnapshot }>();

  private readonly phase = new StateMachine<GamePhase>('idle', {
    idle: ['spinning'],
    spinning: ['presenting'],
    presenting: ['spinning', 'feature', 'idle'],
    feature: ['spinning', 'idle'],
  });

  private balance = START_BALANCE;
  private betIndex = DEFAULT_BET_INDEX;
  private lastWin = 0;
  private freeSpins: FreeSpinsState | null = null;
  private autoplayRemaining = 0;
  private turbo = false;
  private forcedStops: number[] | null = null;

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
      freeSpins: this.freeSpins,
      autoplayRemaining: this.autoplayRemaining,
      turbo: this.turbo,
    };
  }

  /**
   * Plays a round, or a series of rounds when autoplay is set. The outcome of
   * each round is decided before the reels move; the animation only reveals it.
   * Calling this while a round is running fast-forwards it and ends autoplay.
   */
  async spin(): Promise<void> {
    if (this.phase.state !== 'idle') {
      this.stopAutoplay();
      this.presenter.hurry();
      return;
    }
    if (!this.snapshot.canSpin) return;

    do {
      const result = await this.playRound(false);
      if (result.freeSpinsAwarded > 0) await this.playFreeSpins(result.freeSpinsAwarded);
      if (this.autoplayRemaining > 0) this.autoplayRemaining--;
    } while (this.autoplayRemaining > 0 && this.balance >= this.totalBet);

    this.autoplayRemaining = 0;
    this.phase.transition('idle');
  }

  /** Plays `rounds` paid rounds in a row. Stops early when the balance runs out. */
  startAutoplay(rounds: number): Promise<void> {
    if (!this.snapshot.canSpin || rounds < 1) return Promise.resolve();
    this.autoplayRemaining = Math.floor(rounds);
    return this.spin();
  }

  /** Ends autoplay after the round in progress. */
  stopAutoplay(): void {
    if (this.autoplayRemaining === 0) return;
    this.autoplayRemaining = 0;
    this.publish();
  }

  setTurbo(turbo: boolean): void {
    if (this.turbo === turbo) return;
    this.turbo = turbo;
    this.publish();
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

  /**
   * Fixes the stops of the next paid round instead of drawing them. This is a
   * demo and QA aid for showing a feature on demand; it is never used otherwise.
   */
  forceNextStops(stops: readonly number[]): void {
    this.forcedStops = [...stops];
  }

  private async playRound(free: boolean): Promise<SpinResult> {
    const result = this.drawResult(free);
    if (!free) this.balance -= this.totalBet;
    this.lastWin = 0;
    this.presenter.clearWins();
    this.phase.transition('spinning');

    await this.presenter.spinTo(result.grid, {
      turbo: this.turbo,
      anticipationFrom: anticipationReel(result.grid),
    });

    this.balance += result.totalWin;
    this.lastWin = result.totalWin;
    if (this.freeSpins) {
      this.freeSpins = { ...this.freeSpins, won: this.freeSpins.won + result.totalWin };
    }
    this.phase.transition('presenting');

    const triggered = result.freeSpinsAwarded > 0;
    if (result.wins.length > 0 || triggered) {
      await this.presenter.showWins({
        wins: result.wins,
        scatters: triggered ? result.scatters : [],
        totalWin: result.totalWin,
        tier: winTier(result.totalWin, this.totalBet),
        quick: free || this.turbo || this.autoplayRemaining > 0,
      });
    }
    return result;
  }

  private async playFreeSpins(awarded: number): Promise<void> {
    this.freeSpins = { played: 0, total: awarded, won: 0 };
    await this.announce({ kind: 'freeSpinsStart', count: awarded });
    this.presenter.setFreeSpinsMode(true);

    while (this.freeSpins.played < this.freeSpins.total) {
      this.freeSpins = { ...this.freeSpins, played: this.freeSpins.played + 1 };
      const result = await this.playRound(true);
      if (result.freeSpinsAwarded > 0) {
        this.freeSpins = { ...this.freeSpins, total: this.freeSpins.total + result.freeSpinsAwarded };
        await this.announce({ kind: 'freeSpinsRetrigger', count: result.freeSpinsAwarded });
      }
    }

    const totalWin = this.freeSpins.won;
    await this.announce({ kind: 'freeSpinsEnd', totalWin });
    this.presenter.setFreeSpinsMode(false);
    this.presenter.clearWins();
    this.freeSpins = null;
    this.lastWin = totalWin;
    this.publish();
  }

  private async announce(banner: Banner): Promise<void> {
    this.phase.transition('feature');
    await this.presenter.showBanner(banner);
  }

  private drawResult(free: boolean): SpinResult {
    if (!free && this.forcedStops) {
      const stops = this.forcedStops;
      this.forcedStops = null;
      return resolveStops(stops, this.lineBet);
    }
    return spin(this.rng, this.lineBet);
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
