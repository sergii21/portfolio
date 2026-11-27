import gsap from 'gsap';
import { BlurFilter, Container, Graphics, Sprite } from 'pixi.js';
import { LAYOUT, ROW_COUNT, type SymbolId } from '../config';
import type { SymbolTextures } from './symbolArt';

export interface ReelSpin {
  /** Symbols travelled on top of the base distance; staggers the stops and builds anticipation. */
  extraDistance: number;
  /** Seconds before this reel starts moving. */
  delay: number;
  turbo: boolean;
  /** Called at the moment the reel first reaches its final position, before the bounce settles. */
  onLand: () => void;
}

/** One sprite per visible row plus one that waits above the window. */
const SLOT_COUNT = ROW_COUNT + 1;

const MOTION = {
  normal: { speed: 24, baseDistance: 16 },
  turbo: { speed: 36, baseDistance: 9 },
} as const;
const ACCELERATION_DISTANCE = 2;
const DECELERATION_DISTANCE = 3;
const OVERSHOOT = 1;
const MAX_BLUR = 10;
const HURRY_TIME_SCALE = 3.5;

/**
 * A single reel. It never scrolls a long strip: four sprites cycle through the
 * window and take a new texture each time they wrap from the bottom to the top.
 * `position` counts symbols scrolled; the sprites are laid out from it alone.
 */
export class ReelView {
  readonly container = new Container();

  private readonly strip = new Container();
  private readonly sprites: Sprite[] = [];
  private readonly wrapCounts: number[] = [];
  private readonly blur = new BlurFilter({ strengthX: 0, strengthY: 0, quality: 2 });

  private position = 0;
  private endPosition = 0;
  private target: readonly SymbolId[] | null = null;
  private timeline: gsap.core.Timeline | null = null;

  constructor(
    private readonly textures: SymbolTextures,
    /** Symbols shown while the reel is in motion; the reel's own strip, so the mix looks right. */
    private readonly filler: readonly SymbolId[],
  ) {
    const { cell } = LAYOUT;
    const mask = new Graphics().rect(0, 0, cell, cell * ROW_COUNT).fill(0xffffff);
    this.container.addChild(this.strip, mask);
    this.container.mask = mask;

    for (let index = 0; index < SLOT_COUNT; index++) {
      const sprite = new Sprite(this.textures[this.randomSymbol()]);
      sprite.anchor.set(0.5);
      sprite.x = cell / 2;
      this.strip.addChild(sprite);
      this.sprites.push(sprite);
      this.wrapCounts.push(0);
    }
    this.layout();
  }

  /** Shows a column immediately, top row first. */
  setSymbols(column: readonly SymbolId[]): void {
    this.timeline?.kill();
    this.timeline = null;
    this.position = 0;
    this.endPosition = 0;
    this.target = column;
    this.sprites.forEach((sprite, index) => {
      this.wrapCounts[index] = 0;
      // At position 0 sprite 0 waits above the window and sprites 1..3 fill the rows.
      sprite.texture = this.textures[index === 0 ? this.randomSymbol() : column[index - 1]!];
    });
    this.layout();
  }

  /** Spins and stops on `column`. */
  spinTo(column: readonly SymbolId[], { extraDistance, delay, turbo, onLand }: ReelSpin): Promise<void> {
    const { speed, baseDistance } = turbo ? MOTION.turbo : MOTION.normal;
    // Durations are derived from the eases so the reel speed is continuous between phases:
    // `power1.in` ends at 2·d/t and `back.out(s)` starts at (s + 3)·d/t.
    const accelerationTime = (2 * ACCELERATION_DISTANCE) / speed;
    const decelerationTime = ((OVERSHOOT + 3) * DECELERATION_DISTANCE) / speed;

    const start = Math.round(this.position);
    const distance = baseDistance + extraDistance;
    const cruiseTime = (distance - ACCELERATION_DISTANCE - DECELERATION_DISTANCE) / speed;
    const decelerationStart = accelerationTime + cruiseTime;

    this.position = start;
    this.endPosition = start + distance;
    this.target = column;
    this.strip.filters = [this.blur];

    return new Promise((resolve) => {
      this.timeline = gsap
        .timeline({
          delay,
          onUpdate: () => this.layout(),
          onComplete: () => {
            this.timeline = null;
            this.strip.filters = [];
            this.layout();
            resolve();
          },
        })
        .to(this, { position: start + ACCELERATION_DISTANCE, duration: accelerationTime, ease: 'power1.in' })
        .to(this, { position: this.endPosition - DECELERATION_DISTANCE, duration: cruiseTime, ease: 'none' })
        .to(this, { position: this.endPosition, duration: decelerationTime, ease: `back.out(${OVERSHOOT})` })
        .to(this.blur, { strengthY: MAX_BLUR, duration: accelerationTime, ease: 'power1.in' }, 0)
        .to(this.blur, { strengthY: 0, duration: decelerationTime / 2, ease: 'power1.out' }, decelerationStart)
        // `back.out(1)` crosses its end value exactly halfway through, then overshoots and settles.
        .call(onLand, undefined, decelerationStart + decelerationTime / 2);
    });
  }

  /** Fast-forwards a spin in progress. */
  hurry(): void {
    this.timeline?.timeScale(HURRY_TIME_SCALE);
  }

  /** The sprite currently resting in the given row (0 is the top row). */
  spriteAtRow(row: number): Sprite {
    const settled = Math.round(this.position);
    const sprite = this.sprites.find((_, index) => (index + settled) % SLOT_COUNT === row + 1);
    if (!sprite) throw new RangeError(`No sprite in row ${row}`);
    return sprite;
  }

  /** Sprites resting in the visible rows, top to bottom. */
  get visibleSprites(): Sprite[] {
    return Array.from({ length: ROW_COUNT }, (_, row) => this.spriteAtRow(row));
  }

  destroy(): void {
    this.timeline?.kill();
    this.timeline = null;
    this.blur.destroy();
  }

  private layout(): void {
    this.sprites.forEach((sprite, index) => {
      const offset = index + this.position;
      const wraps = Math.floor(offset / SLOT_COUNT);
      if (wraps !== this.wrapCounts[index]) {
        this.wrapCounts[index] = wraps;
        sprite.texture = this.textures[this.symbolEnteringAt(wraps * SLOT_COUNT - index)];
      }
      // Slot 0 is the hidden one above the window; slots 1..3 are the visible rows.
      const slot = offset - wraps * SLOT_COUNT;
      sprite.y = (slot - 0.5) * LAYOUT.cell;
    });
  }

  /**
   * Symbol for a sprite that wrapped to the top when the reel was at `wrapPosition`.
   * A sprite that wraps `row + 1` symbols before the end comes to rest in that row,
   * so it must carry the target symbol; every earlier wrap is just passing scenery.
   */
  private symbolEnteringAt(wrapPosition: number): SymbolId {
    const row = this.endPosition - wrapPosition - 1;
    if (this.target && row >= 0 && row < ROW_COUNT) return this.target[row]!;
    return this.randomSymbol();
  }

  private randomSymbol(): SymbolId {
    return this.filler[Math.floor(Math.random() * this.filler.length)]!;
  }
}
