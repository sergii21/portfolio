import gsap from 'gsap';
import { Application, Container, Graphics, type Sprite } from 'pixi.js';
import { LAYOUT, PAYLINE_COLORS, REEL_COUNT, REEL_STRIPS, ROW_COUNT, STAGE_HEIGHT, STAGE_WIDTH } from '../config';
import type { SlotPresenter } from '../Game';
import type { Cell, Grid, LineWin } from '../math';
import { ReelView } from './ReelView';
import { createSymbolTextures, type SymbolTextures } from './symbolTextures';

/** Each reel travels this many symbols further than the one before it, so they stop left to right. */
const EXTRA_DISTANCE_PER_REEL = 5;
const START_STAGGER = 0.07;
const DIMMED_ALPHA = 0.3;

const COLORS = {
  panel: 0x10142a,
  panelBorder: 0x2a3266,
  reel: 0x181e3d,
} as const;

function reelX(reel: number): number {
  return LAYOUT.padding + reel * (LAYOUT.cell + LAYOUT.reelGap);
}

function cellCentre({ reel, row }: Cell): { x: number; y: number } {
  return {
    x: reelX(reel) + LAYOUT.cell / 2,
    y: LAYOUT.padding + (row + 0.5) * LAYOUT.cell,
  };
}

/** PixiJS implementation of the slot scene: background, reels and win highlights. */
export class PixiSlotView implements SlotPresenter {
  /** Creates the renderer (asynchronous in PixiJS 8) and mounts its canvas into `host`. */
  static async create(host: HTMLElement): Promise<PixiSlotView> {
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
    return new PixiSlotView(app, host);
  }

  private readonly root = new Container();
  private readonly winLines = new Graphics();
  private readonly textures: SymbolTextures;
  private readonly reels: ReelView[];
  private readonly resizeObserver: ResizeObserver;
  private winTimeline: gsap.core.Timeline | null = null;

  private constructor(
    private readonly app: Application,
    private readonly host: HTMLElement,
  ) {
    this.textures = createSymbolTextures(app.renderer);
    this.reels = REEL_STRIPS.map((strip) => new ReelView(this.textures, strip));

    this.root.addChild(this.createBackground(), this.winLines);
    this.reels.forEach((reel, index) => {
      reel.container.position.set(reelX(index), LAYOUT.padding);
      this.root.addChild(reel.container);
    });
    app.stage.addChild(this.root);

    host.appendChild(app.canvas);
    this.resizeObserver = new ResizeObserver(() => this.fit());
    this.resizeObserver.observe(host);
    this.fit();
  }

  showGrid(grid: Grid): void {
    this.reels.forEach((reel, index) => reel.setSymbols(grid[index]!));
  }

  async spinTo(grid: Grid): Promise<void> {
    await Promise.all(
      this.reels.map((reel, index) =>
        reel.spinTo(grid[index]!, index * EXTRA_DISTANCE_PER_REEL, index * START_STAGGER),
      ),
    );
  }

  hurry(): void {
    this.reels.forEach((reel) => reel.hurry());
  }

  showWins(wins: readonly LineWin[]): Promise<void> {
    this.clearWins();

    const winners = new Set<Sprite>();
    for (const win of wins) {
      const [first, ...rest] = win.cells.map(cellCentre);
      this.winLines.moveTo(first!.x, first!.y);
      rest.forEach((point) => this.winLines.lineTo(point.x, point.y));
      this.winLines.stroke({
        width: 8,
        color: PAYLINE_COLORS[win.lineIndex % PAYLINE_COLORS.length]!,
        alpha: 0.9,
        cap: 'round',
        join: 'round',
      });
      win.cells.forEach((cell) => winners.add(this.reels[cell.reel]!.spriteAtRow(cell.row)));
    }
    for (const sprite of this.visibleSprites()) {
      if (!winners.has(sprite)) sprite.alpha = DIMMED_ALPHA;
    }

    this.winLines.alpha = 0;
    return new Promise((resolve) => {
      this.winTimeline = gsap
        .timeline({ onComplete: resolve })
        .to(this.winLines, { alpha: 1, duration: 0.2 }, 0)
        .to(
          [...winners].map((sprite) => sprite.scale),
          { x: 1.16, y: 1.16, duration: 0.26, ease: 'sine.inOut', yoyo: true, repeat: 3 },
          0,
        );
    });
  }

  clearWins(): void {
    this.winTimeline?.kill();
    this.winTimeline = null;
    this.winLines.clear();
    for (const sprite of this.visibleSprites()) {
      sprite.alpha = 1;
      sprite.scale.set(1);
    }
  }

  destroy(): void {
    this.resizeObserver.disconnect();
    this.winTimeline?.kill();
    this.reels.forEach((reel) => reel.destroy());
    Object.values(this.textures).forEach((texture) => texture.destroy(true));
    this.app.destroy(true, { children: true });
  }

  private visibleSprites(): Sprite[] {
    return this.reels.flatMap((reel) => reel.visibleSprites);
  }

  private createBackground(): Graphics {
    const background = new Graphics()
      .roundRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT, 22)
      .fill(COLORS.panel)
      .stroke({ width: 2, color: COLORS.panelBorder, alignment: 1 });
    for (let reel = 0; reel < REEL_COUNT; reel++) {
      background.roundRect(reelX(reel), LAYOUT.padding, LAYOUT.cell, LAYOUT.cell * ROW_COUNT, 12).fill(COLORS.reel);
    }
    return background;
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
