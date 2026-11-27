import gsap from 'gsap';
import { Container, Graphics, Sprite, Text, type Texture } from 'pixi.js';
import {
  LAYOUT,
  PAYLINE_COLORS,
  PAYLINES,
  REEL_COUNT,
  REELS_HEIGHT,
  REELS_WIDTH,
  ROW_COUNT,
  STAGE_HEIGHT,
  STAGE_WIDTH,
} from '../config';
import { GOLD_GRADIENT_STOPS, LABEL_FONT, REELS_X, REELS_Y, reelX, verticalGradient } from './layout';

const CORNER = 26;
const FRAME_PAD = 12;
const LIGHT_TINTS = [0x7c5cff, 0x2dd4bf, 0xf472b6, 0x60a5fa];
const LIGHT_COUNT = 18;
const TITLE = 'POLYGON REELS';
const MARKER_RADIUS = 12;

interface Light {
  sprite: Sprite;
  speed: number;
  sway: number;
  phase: number;
}

/** Everything behind the reels: cabinet, drifting lights, title, payline markers and the message bar. */
export class Backdrop {
  readonly container = new Container();

  private readonly lights: Light[] = [];
  private readonly featureTint: Graphics;
  private readonly title: Text;
  private readonly message: Text;
  private elapsed = 0;

  constructor(softDot: Texture) {
    const panel = new Graphics()
      .roundRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT, CORNER)
      .fill(verticalGradient([[0, 0x2a1763], [0.5, 0x130f3d], [1, 0x070a20]]));

    this.featureTint = new Graphics()
      .roundRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT, CORNER)
      .fill(verticalGradient([[0, 0xff4fa3], [0.6, 0x9b2fd6], [1, 0xff9d2e]]));
    this.featureTint.alpha = 0;

    const lightLayer = new Container();
    const lightMask = new Graphics().roundRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT, CORNER).fill(0xffffff);
    lightLayer.mask = lightMask;
    for (let index = 0; index < LIGHT_COUNT; index++) {
      const sprite = new Sprite(softDot);
      sprite.anchor.set(0.5);
      sprite.blendMode = 'add';
      sprite.tint = LIGHT_TINTS[index % LIGHT_TINTS.length]!;
      sprite.alpha = 0.06 + Math.random() * 0.12;
      sprite.scale.set(1.4 + Math.random() * 3.2);
      sprite.position.set(Math.random() * STAGE_WIDTH, Math.random() * STAGE_HEIGHT);
      lightLayer.addChild(sprite);
      this.lights.push({ sprite, speed: 6 + Math.random() * 14, sway: 6 + Math.random() * 14, phase: Math.random() * Math.PI * 2 });
    }

    const border = new Graphics()
      .roundRect(1, 1, STAGE_WIDTH - 2, STAGE_HEIGHT - 2, CORNER - 1)
      .stroke({ width: 2, color: 0x6b5bd6, alpha: 0.7 });

    this.title = new Text({
      text: TITLE,
      style: {
        fontFamily: LABEL_FONT,
        fontWeight: '900',
        fontSize: 34,
        letterSpacing: 5,
        fill: verticalGradient(GOLD_GRADIENT_STOPS),
        stroke: { color: 0x2a1500, width: 6, join: 'round' },
        dropShadow: { color: 0x000000, alpha: 0.55, blur: 6, distance: 3, angle: Math.PI / 2 },
      },
    });
    this.title.anchor.set(0.5);
    this.title.position.set(STAGE_WIDTH / 2, (REELS_Y - FRAME_PAD) / 2 + 1);

    const messageY = REELS_Y + REELS_HEIGHT + FRAME_PAD + (LAYOUT.footerHeight - FRAME_PAD) / 2;
    const pill = new Graphics()
      .roundRect(STAGE_WIDTH / 2 - 200, messageY - 19, 400, 38, 19)
      .fill({ color: 0x05071a, alpha: 0.75 })
      .stroke({ width: 1.5, color: 0x6b5bd6, alpha: 0.6 });
    this.message = new Text({
      text: '',
      style: { fontFamily: LABEL_FONT, fontWeight: '900', fontSize: 19, letterSpacing: 2, fill: 0xffffff },
    });
    this.message.anchor.set(0.5);
    this.message.position.set(STAGE_WIDTH / 2, messageY);

    this.container.addChild(
      panel,
      this.featureTint,
      lightLayer,
      lightMask,
      border,
      this.createReelWindow(),
      this.createPaylineMarkers(),
      this.title,
      pill,
      this.message,
    );
  }

  /** Advances the drifting background lights. */
  update(seconds: number): void {
    this.elapsed += seconds;
    for (const light of this.lights) {
      light.sprite.y -= light.speed * seconds;
      light.sprite.x += Math.sin(this.elapsed * 0.6 + light.phase) * light.sway * seconds;
      if (light.sprite.y < -light.sprite.height / 2) {
        light.sprite.y = STAGE_HEIGHT + light.sprite.height / 2;
        light.sprite.x = Math.random() * STAGE_WIDTH;
      }
    }
  }

  setMessage(text: string, color = 0xffffff): void {
    this.message.text = text;
    this.message.style.fill = color;
  }

  /** Recolours the cabinet and retitles it while the free spins feature runs. */
  setFreeSpins(active: boolean): void {
    this.title.text = active ? 'FREE SPINS' : TITLE;
    gsap.to(this.featureTint, { alpha: active ? 0.42 : 0, duration: 0.6, ease: 'power1.inOut' });
  }

  destroy(): void {
    gsap.killTweensOf(this.featureTint);
  }

  private createReelWindow(): Graphics {
    const x = REELS_X - FRAME_PAD;
    const y = REELS_Y - FRAME_PAD;
    const width = REELS_WIDTH + FRAME_PAD * 2;
    const height = REELS_HEIGHT + FRAME_PAD * 2;

    const window = new Graphics()
      .roundRect(x, y, width, height, 20)
      .fill(0x04061a)
      .stroke({ width: 5, fill: verticalGradient(GOLD_GRADIENT_STOPS) })
      .roundRect(x + 5, y + 5, width - 10, height - 10, 16)
      .stroke({ width: 1.5, color: 0x000000, alpha: 0.7 });

    for (let reel = 0; reel < REEL_COUNT; reel++) {
      window
        .roundRect(reelX(reel), REELS_Y, LAYOUT.cell, REELS_HEIGHT, 10)
        .fill(verticalGradient([[0, 0x0e1233], [0.5, 0x1a2052], [1, 0x0e1233]]));
    }
    return window;
  }

  /** Numbered dots beside the rows where each payline starts and ends. */
  private createPaylineMarkers(): Container {
    const markers = new Container();
    const place = (side: 'left' | 'right'): void => {
      const x = side === 'left' ? REELS_X - FRAME_PAD - 20 : REELS_X + REELS_WIDTH + FRAME_PAD + 20;
      for (let row = 0; row < ROW_COUNT; row++) {
        const lines = PAYLINES.map((line, index) => ({ index, row: side === 'left' ? line[0]! : line[line.length - 1]! }))
          .filter((line) => line.row === row)
          .map((line) => line.index);
        lines.forEach((lineIndex, slot) => {
          const y = REELS_Y + (row + 0.5) * LAYOUT.cell + (slot - (lines.length - 1) / 2) * (MARKER_RADIUS * 2 + 6);
          const dot = new Graphics()
            .circle(x, y, MARKER_RADIUS)
            .fill(PAYLINE_COLORS[lineIndex % PAYLINE_COLORS.length]!)
            .stroke({ width: 2, color: 0x000000, alpha: 0.45 });
          const number = new Text({
            text: String(lineIndex + 1),
            style: { fontFamily: LABEL_FONT, fontWeight: '900', fontSize: 13, fill: 0x14102e },
          });
          number.anchor.set(0.5);
          number.position.set(x, y);
          markers.addChild(dot, number);
        });
      }
    };
    place('left');
    place('right');
    return markers;
  }
}
