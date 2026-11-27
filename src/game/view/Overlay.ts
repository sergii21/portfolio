import gsap from 'gsap';
import { Container, Graphics, Text } from 'pixi.js';
import { STAGE_HEIGHT, STAGE_WIDTH } from '../config';
import { GOLD_GRADIENT_STOPS, LABEL_FONT, verticalGradient } from './layout';

export interface Announcement {
  heading: string;
  /** Counts up from zero under the heading. */
  amount?: number;
  caption?: string;
  /** Seconds to stay on screen after everything has appeared. */
  hold?: number;
  /** Called as the amount counts up, for coin sounds and particles. */
  onCount?: () => void;
}

const credits = new Intl.NumberFormat('en-US');

/** Full-stage announcements: big wins and the free spins banners. */
export class Overlay {
  readonly container = new Container();

  private readonly dim: Graphics;
  private readonly panel = new Container();
  private readonly heading: Text;
  private readonly amount: Text;
  private readonly caption: Text;
  private timeline: gsap.core.Timeline | null = null;

  constructor() {
    this.dim = new Graphics().roundRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT, 26).fill({ color: 0x03040f, alpha: 0.74 });

    this.heading = new Text({
      text: '',
      style: {
        fontFamily: LABEL_FONT,
        fontWeight: '900',
        fontSize: 64,
        letterSpacing: 3,
        fill: verticalGradient(GOLD_GRADIENT_STOPS),
        stroke: { color: 0x2a1500, width: 9, join: 'round' },
        dropShadow: { color: 0x000000, alpha: 0.6, blur: 10, distance: 5, angle: Math.PI / 2 },
      },
    });
    this.amount = new Text({
      text: '',
      style: {
        fontFamily: LABEL_FONT,
        fontWeight: '900',
        fontSize: 58,
        fill: 0xffffff,
        stroke: { color: 0x14102e, width: 8, join: 'round' },
      },
    });
    this.caption = new Text({
      text: '',
      style: { fontFamily: LABEL_FONT, fontWeight: '900', fontSize: 20, letterSpacing: 2, fill: 0xd7d2ff },
    });
    for (const text of [this.heading, this.amount, this.caption]) text.anchor.set(0.5);

    this.panel.position.set(STAGE_WIDTH / 2, STAGE_HEIGHT / 2);
    this.panel.addChild(this.heading, this.amount, this.caption);
    this.container.addChild(this.dim, this.panel);
    this.container.visible = false;
  }

  /** Shows an announcement and resolves once it has faded out. */
  announce({ heading, amount, caption = '', hold = 1.1, onCount }: Announcement): Promise<void> {
    this.timeline?.kill();
    const hasAmount = amount !== undefined;

    this.heading.text = heading;
    this.amount.text = hasAmount ? '0' : '';
    this.caption.text = caption;
    this.heading.y = hasAmount ? -52 : caption ? -18 : 0;
    this.amount.y = 26;
    this.caption.y = hasAmount ? 84 : 44;
    // Long headings shrink to stay inside the stage.
    this.heading.scale.set(Math.min(1, (STAGE_WIDTH - 80) / this.heading.width));

    this.container.visible = true;
    this.container.alpha = 1;
    this.dim.alpha = 0;
    this.panel.alpha = 0;
    this.panel.scale.set(0.3);

    return new Promise((resolve) => {
      const timeline = gsap.timeline({
        onComplete: () => {
          this.container.visible = false;
          this.timeline = null;
          resolve();
        },
      });
      this.timeline = timeline;

      timeline
        .to(this.dim, { alpha: 1, duration: 0.2 }, 0)
        .to(this.panel, { alpha: 1, duration: 0.15 }, 0)
        .to(this.panel.scale, { x: 1, y: 1, duration: 0.5, ease: 'back.out(1.8)' }, 0);

      if (hasAmount) {
        const counter = { value: 0 };
        let lastShown = 0;
        timeline.to(counter, {
          value: amount,
          duration: Math.min(2.4, 0.8 + amount / 600),
          ease: 'power1.out',
          onUpdate: () => {
            const shown = Math.round(counter.value);
            if (shown === lastShown) return;
            lastShown = shown;
            this.amount.text = credits.format(shown);
            onCount?.();
          },
        });
      }

      timeline.to(this.container, { alpha: 0, duration: 0.25 }, `+=${hold}`);
    });
  }

  hurry(): void {
    this.timeline?.timeScale(5);
  }

  destroy(): void {
    this.timeline?.kill();
    this.timeline = null;
  }
}
