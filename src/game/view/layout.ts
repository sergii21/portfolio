import { FillGradient } from 'pixi.js';
import { LAYOUT } from '../config';
import type { Cell } from '../math';
import { withAlpha } from './color';

/** Top-left corner of the reel window inside the stage. */
export const REELS_X = LAYOUT.sideMargin;
export const REELS_Y = LAYOUT.headerHeight;

export const LABEL_FONT = ['Arial Black', 'Arial', 'Helvetica', 'sans-serif'];

export function reelX(reel: number): number {
  return REELS_X + reel * (LAYOUT.cell + LAYOUT.reelGap);
}

export function cellCentre({ reel, row }: Cell): { x: number; y: number } {
  return {
    x: reelX(reel) + LAYOUT.cell / 2,
    y: REELS_Y + (row + 0.5) * LAYOUT.cell,
  };
}

/** Top-to-bottom gradient in the shape's own coordinates. Stops are `[offset, colour, alpha?]`. */
export function verticalGradient(stops: readonly (readonly [number, number, number?])[]): FillGradient {
  return new FillGradient({
    type: 'linear',
    start: { x: 0, y: 0 },
    end: { x: 0, y: 1 },
    colorStops: stops.map(([offset, color, alpha = 1]) => ({ offset, color: withAlpha(color, alpha) })),
    textureSpace: 'local',
  });
}

export const GOLD_GRADIENT_STOPS = [
  [0, 0xfff4bf],
  [0.45, 0xf7c046],
  [0.55, 0xd9902a],
  [1, 0xffe08a],
] as const;
