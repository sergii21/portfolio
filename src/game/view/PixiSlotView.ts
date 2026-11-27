import gsap from 'gsap';
import { Application, Container, Graphics, type Sprite, type Ticker } from 'pixi.js';
import {
  LAYOUT,
  PAYLINE_COLORS,
  REEL_COUNT,
  REEL_STRIPS,
  REELS_HEIGHT,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  type SymbolId,
} from '../config';
import type { Banner, SlotPresenter, SpinOptions, WinPresentation } from '../Game';
import type { Cell, Grid, LineWin, WinTier } from '../math';
import type { AudioCues } from './AudioCues';
import { Backdrop } from './Backdrop';
import { cellCentre, REELS_Y, reelX } from './layout';
import { Overlay } from './Overlay';
import { ParticleLayer } from './Particles';
import { ReelView } from './ReelView';
import {
  createEffectTextures,
  createSymbolTextures,
  exportSymbolImages,
  type EffectTextures,
  type SymbolTextures,
} from './symbolArt';

/** Each reel travels this many symbols further than the one before it, so they stop left to right. */
const EXTRA_DISTANCE = { normal: 5, turbo: 2 } as const;
const START_STAGGER = { normal: 0.07, turbo: 0.03 } as const;
/** Extra travel for each reel that spins in anticipation of a third scatter. */
const ANTICIPATION_DISTANCE = 22;
const DIMMED_ALPHA = 0.28;
const PULSE_SCALE = 1.14;
const GOLD = 0xfacc15;
const SPARK_TINTS = [0xffffff, 0xfff4bf, 0xfacc15];

const credits = new Intl.NumberFormat('en-US');

interface Assets {
  symbols: SymbolTextures;
  effects: EffectTextures;
  symbolImages: Readonly<Record<SymbolId, string>>;
}

/** PixiJS implementation of the slot scene. It animates what the game controller has already decided. */
export class PixiSlotView implements SlotPresenter {
  /** Creates the renderer (asynchronous in PixiJS 8), draws the artwork and mounts the canvas into `host`. */
  static async create(host: HTMLElement, audio: AudioCues): Promise<PixiSlotView> {
    const app = new Application();
    await app.init({
      width: STAGE_WIDTH,
      height: STAGE_HEIGHT,
      backgroundAlpha: 0,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      preference: 'webgl',
    });
    const symbols = createSymbolTextures(app.renderer);
    const effects = createEffectTextures(app.renderer);
    const symbolImages = await exportSymbolImages(app.renderer, symbols);
    return new PixiSlotView(app, host, audio, { symbols, effects, symbolImages });
  }

  /** PNG data URLs of the symbols, for the HTML paytable. */
  readonly symbolImages: Readonly<Record<SymbolId, string>>;

  private readonly root = new Container();
  private readonly backdrop: Backdrop;
  private readonly winLines = new Graphics();
  private readonly highlights = new Graphics();
  private readonly anticipation = new Graphics();
  private readonly particles = new ParticleLayer();
  private readonly overlay = new Overlay();
  private readonly reels: ReelView[];
  private readonly resizeObserver: ResizeObserver;

  /** Whichever win animation is running, so `hurry` can speed it up. */
  private winTimeline: gsap.core.Timeline | null = null;
  private coinTimeline: gsap.core.Timeline | null = null;
  private anticipationPulse: gsap.core.Tween | null = null;

  private constructor(
    private readonly app: Application,
    private readonly host: HTMLElement,
    private readonly audio: AudioCues,
    private readonly assets: Assets,
  ) {
    this.symbolImages = assets.symbolImages;
    this.backdrop = new Backdrop(assets.effects.softDot);
    this.reels = REEL_STRIPS.map((strip) => new ReelView(assets.symbols, strip));

    // Win lines run behind the symbols; highlight frames and effects sit on top of them.
    this.root.addChild(this.backdrop.container, this.winLines);
    this.reels.forEach((reel, index) => {
      reel.container.position.set(reelX(index), REELS_Y);
      this.root.addChild(reel.container);
    });
    // Particles are the top layer, so coins stay bright over the dimmed big-win overlay.
    this.root.addChild(this.highlights, this.anticipation, this.overlay.container, this.particles.container);
    app.stage.addChild(this.root);
    this.backdrop.setMessage('PRESS SPIN TO PLAY');

    host.appendChild(app.canvas);
    this.resizeObserver = new ResizeObserver(() => this.fit());
    this.resizeObserver.observe(host);
    this.fit();
    app.ticker.add(this.onTick);
  }

  showGrid(grid: Grid): void {
    this.reels.forEach((reel, index) => reel.setSymbols(grid[index]!));
  }

  async spinTo(grid: Grid, { turbo, anticipationFrom }: SpinOptions): Promise<void> {
    const pace = turbo ? 'turbo' : 'normal';
    this.backdrop.setMessage('GOOD LUCK!');
    this.audio.spinStart();

    let scattersLanded = 0;
    await Promise.all(
      this.reels.map((reel, index) => {
        const waiting = anticipationFrom !== null && index >= anticipationFrom;
        const suspense = waiting ? (index - anticipationFrom + 1) * ANTICIPATION_DISTANCE : 0;
        return reel.spinTo(grid[index]!, {
          extraDistance: index * EXTRA_DISTANCE[pace] + suspense,
          delay: index * START_STAGGER[pace],
          turbo,
          onLand: () => {
            this.audio.reelStop(index);
            const scatterRow = grid[index]!.indexOf('scatter');
            if (scatterRow >= 0) {
              scattersLanded++;
              this.audio.scatterLand(scattersLanded);
              this.sparkle({ reel: index, row: scatterRow }, 10);
            }
            if (anticipationFrom !== null && index + 1 >= anticipationFrom) {
              if (index + 1 === anticipationFrom) this.audio.anticipation();
              this.showAnticipation(index + 1);
            }
          },
        });
      }),
    );
    this.showAnticipation(REEL_COUNT);
    this.backdrop.setMessage('');
  }

  hurry(): void {
    this.reels.forEach((reel) => reel.hurry());
    this.winTimeline?.timeScale(4);
    this.coinTimeline?.timeScale(4);
    this.overlay.hurry();
  }

  async showWins({ wins, scatters, totalWin, tier, quick }: WinPresentation): Promise<void> {
    this.clearWins();
    const summary = totalWin > 0 ? `WIN ${credits.format(totalWin)}` : 'FREE SPINS!';

    // 1. Everything that won, at once.
    this.audio.win(tier);
    this.drawWins(wins, scatters);
    this.backdrop.setMessage(summary, GOLD);
    [...wins.flatMap((win) => win.cells), ...scatters].forEach((cell) => this.sparkle(cell, 4));
    await this.pulse(this.winners(wins, scatters), quick ? 0.5 : 1);

    // 2. Each line in turn, with its own payout.
    if (!quick && wins.length > 1) {
      for (const win of wins) {
        this.audio.lineWin();
        this.drawWins([win], []);
        this.backdrop.setMessage(`LINE ${win.lineIndex + 1} PAYS ${credits.format(win.payout)}`, this.lineColor(win));
        await this.pulse(this.winners([win], []), 0.7);
      }
      this.drawWins(wins, scatters);
      this.backdrop.setMessage(summary, GOLD);
    }

    // 3. A celebration for the large ones.
    if (tier === 'big' || tier === 'mega') await this.celebrate(tier, totalWin);
  }

  clearWins(): void {
    this.winTimeline?.kill();
    this.winTimeline = null;
    this.coinTimeline?.kill();
    this.coinTimeline = null;
    this.winLines.clear();
    this.highlights.clear();
    for (const sprite of this.visibleSprites()) {
      sprite.alpha = 1;
      sprite.scale.set(1);
    }
  }

  async showBanner(banner: Banner): Promise<void> {
    this.audio.banner();
    switch (banner.kind) {
      case 'freeSpinsStart':
        return this.overlay.announce({ heading: `${banner.count} FREE SPINS`, caption: 'NO BET IS CHARGED', hold: 1.3 });
      case 'freeSpinsRetrigger':
        return this.overlay.announce({ heading: `+${banner.count} FREE SPINS`, hold: 1 });
      case 'freeSpinsEnd':
        if (banner.totalWin === 0) {
          return this.overlay.announce({ heading: 'FREE SPINS OVER', caption: 'NO WIN THIS TIME', hold: 1.1 });
        }
        return this.overlay.announce({
          heading: 'FREE SPINS WIN',
          amount: banner.totalWin,
          hold: 1.3,
          onCount: () => this.audio.coin(),
        });
    }
  }

  setFreeSpinsMode(active: boolean): void {
    this.backdrop.setFreeSpins(active);
  }

  destroy(): void {
    this.app.ticker.remove(this.onTick);
    this.resizeObserver.disconnect();
    this.winTimeline?.kill();
    this.coinTimeline?.kill();
    this.anticipationPulse?.kill();
    this.overlay.destroy();
    this.backdrop.destroy();
    this.reels.forEach((reel) => reel.destroy());
    [...Object.values(this.assets.symbols), ...Object.values(this.assets.effects)].forEach((texture) => texture.destroy(true));
    this.app.destroy(true, { children: true });
  }

  private readonly onTick = (ticker: Ticker): void => {
    const seconds = ticker.deltaMS / 1000;
    this.backdrop.update(seconds);
    this.particles.update(seconds);
  };

  private visibleSprites(): Sprite[] {
    return this.reels.flatMap((reel) => reel.visibleSprites);
  }

  private spriteAt(cell: Cell): Sprite {
    return this.reels[cell.reel]!.spriteAtRow(cell.row);
  }

  private winners(wins: readonly LineWin[], scatters: readonly Cell[]): Set<Sprite> {
    return new Set([...wins.flatMap((win) => win.cells), ...scatters].map((cell) => this.spriteAt(cell)));
  }

  private lineColor(win: LineWin): number {
    return PAYLINE_COLORS[win.lineIndex % PAYLINE_COLORS.length]!;
  }

  /** Draws payline paths and cell frames for the given wins and dims everything else. */
  private drawWins(wins: readonly LineWin[], scatters: readonly Cell[]): void {
    this.winLines.clear();
    this.highlights.clear();
    const inset = 5;
    const frame = (cell: Cell, color: number): void => {
      this.highlights
        .roundRect(reelX(cell.reel) + inset, REELS_Y + cell.row * LAYOUT.cell + inset, LAYOUT.cell - inset * 2, LAYOUT.cell - inset * 2, 12)
        .stroke({ width: 3, color, alpha: 0.95 });
    };

    for (const win of wins) {
      const color = this.lineColor(win);
      const [first, ...rest] = win.cells.map(cellCentre);
      this.winLines.moveTo(first!.x, first!.y);
      rest.forEach((point) => this.winLines.lineTo(point.x, point.y));
      this.winLines.stroke({ width: 9, color, alpha: 0.85, cap: 'round', join: 'round' });
      win.cells.forEach((cell) => frame(cell, color));
    }
    scatters.forEach((cell) => frame(cell, 0xffffff));

    const winners = this.winners(wins, scatters);
    for (const sprite of this.visibleSprites()) {
      sprite.alpha = winners.has(sprite) ? 1 : DIMMED_ALPHA;
      sprite.scale.set(1);
    }
  }

  /** Pulses the given sprites for `seconds`; resolves when the pulse ends. */
  private pulse(sprites: Set<Sprite>, seconds: number): Promise<void> {
    const beats = Math.max(1, Math.round(seconds / 0.5));
    return new Promise((resolve) => {
      this.winTimeline = gsap.timeline({ onComplete: resolve }).to(
        [...sprites].map((sprite) => sprite.scale),
        { x: PULSE_SCALE, y: PULSE_SCALE, duration: seconds / (beats * 2), ease: 'sine.inOut', yoyo: true, repeat: beats * 2 - 1 },
      );
    });
  }

  /** Big and mega wins: an overlay with the amount counting up and a shower of coins. */
  private async celebrate(tier: WinTier, totalWin: number): Promise<void> {
    const showers = tier === 'mega' ? 34 : 20;
    this.coinTimeline = gsap.timeline();
    for (let index = 0; index < showers; index++) {
      this.coinTimeline.call(() => this.coinShower(tier === 'mega' ? 7 : 4), undefined, index * 0.09);
    }
    await this.overlay.announce({
      heading: tier === 'mega' ? 'MEGA WIN' : 'BIG WIN',
      amount: totalWin,
      hold: tier === 'mega' ? 1.5 : 1.1,
      onCount: () => this.audio.coin(),
    });
    this.coinTimeline?.kill();
    this.coinTimeline = null;
  }

  private coinShower(count: number): void {
    this.particles.burst({
      x: STAGE_WIDTH * (0.25 + Math.random() * 0.5),
      y: STAGE_HEIGHT + 10,
      count,
      texture: this.assets.effects.coin,
      speed: [520, 860],
      angle: [-Math.PI * 0.72, -Math.PI * 0.28],
      gravity: 1100,
      life: [1.1, 1.7],
      scale: [0.7, 1.25],
    });
  }

  private sparkle(cell: Cell, count: number): void {
    const { x, y } = cellCentre(cell);
    this.particles.burst({
      x,
      y,
      count,
      texture: this.assets.effects.spark,
      speed: [40, 150],
      life: [0.4, 0.9],
      scale: [0.25, 0.7],
      tints: SPARK_TINTS,
    });
  }

  /** Glows the reels from `fromReel` onwards while a third scatter could still land. */
  private showAnticipation(fromReel: number): void {
    this.anticipationPulse?.kill();
    this.anticipationPulse = null;
    this.anticipation.clear();
    if (fromReel >= REEL_COUNT) return;

    for (let reel = fromReel; reel < REEL_COUNT; reel++) {
      this.anticipation
        .roundRect(reelX(reel) - 2, REELS_Y - 2, LAYOUT.cell + 4, REELS_HEIGHT + 4, 12)
        .fill({ color: GOLD, alpha: 0.08 })
        .stroke({ width: 4, color: GOLD, alpha: 0.9 });
    }
    this.anticipation.alpha = 1;
    this.anticipationPulse = gsap.to(this.anticipation, { alpha: 0.35, duration: 0.28, ease: 'sine.inOut', yoyo: true, repeat: -1 });
  }

  /** Scales the fixed-size scene to the host element and keeps the canvas crisp at its real size. */
  private fit(): void {
    const width = this.host.clientWidth;
    const height = this.host.clientHeight;
    if (width === 0 || height === 0) return;
    const scale = Math.min(width / STAGE_WIDTH, height / STAGE_HEIGHT);
    this.app.renderer.resize(width, height);
    this.root.scale.set(scale);
    this.root.position.set((width - STAGE_WIDTH * scale) / 2, (height - STAGE_HEIGHT * scale) / 2);
  }
}
