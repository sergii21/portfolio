import { Container, FillGradient, Graphics, Rectangle, Text, type Renderer, type Texture } from 'pixi.js';
import { LAYOUT, PAYING_SYMBOLS, SCATTER, SYMBOLS, WILD, type SymbolDef, type SymbolId } from '../config';
import { shapeOutline, type Point } from '../shapes';
import { darken, hsl, lighten, withAlpha } from './color';

export type SymbolTextures = Readonly<Record<SymbolId, Texture>>;

export interface EffectTextures {
  coin: Texture;
  spark: Texture;
  softDot: Texture;
}

const RADIUS = LAYOUT.cell * 0.33;
/** Size of a gem's flat top relative to its outline. */
const TABLE_RATIO = 0.56;
/** Unit vector pointing at the light, up and to the left. */
const LIGHT = { x: -0.55, y: -0.835 };
const LABEL_FONT = ['Arial Black', 'Arial', 'Helvetica', 'sans-serif'];

/** How directly a facet whose middle is at `point` faces the light, from -1 to 1. */
function facetLight(point: Point): number {
  const length = Math.hypot(point.x, point.y) || 1;
  return (point.x * LIGHT.x + point.y * LIGHT.y) / length;
}

function shade(color: number, light: number): number {
  return light >= 0 ? lighten(color, light * 0.5) : darken(color, -light * 0.55);
}

function scaled(points: readonly Point[], ratio: number, offset: Point = { x: 0, y: 0 }): Point[] {
  return points.map((point) => ({ x: point.x * ratio + offset.x, y: point.y * ratio + offset.y }));
}

function drawGlow(graphics: Graphics, color: number, strength = 0.5): void {
  const centre = { x: 0.5, y: 0.5 };
  const gradient = new FillGradient({
    type: 'radial',
    center: centre,
    innerRadius: 0,
    outerCenter: centre,
    outerRadius: 0.5,
    colorStops: [
      { offset: 0, color: withAlpha(color, strength) },
      { offset: 0.6, color: withAlpha(color, strength * 0.25) },
      { offset: 1, color: withAlpha(color, 0) },
    ],
    textureSpace: 'local',
  });
  graphics.circle(0, 0, LAYOUT.cell * 0.5).fill(gradient);
}

/**
 * A cut gemstone seen from above: a ring of crown facets around a flat table.
 * Each facet is shaded by how much it faces the light, which is what turns a
 * flat polygon into something that reads as a faceted stone.
 */
function drawCutGem(graphics: Graphics, outline: readonly Point[], color: number): void {
  const table = scaled(outline, TABLE_RATIO);
  const count = outline.length;

  outline.forEach((point, index) => {
    const next = outline[(index + 1) % count]!;
    const middle = { x: (point.x + next.x) / 2, y: (point.y + next.y) / 2 };
    graphics.poly([point, next, table[(index + 1) % count]!, table[index]!]).fill(shade(color, facetLight(middle)));
  });

  graphics.poly(table).fill(lighten(color, 0.16));
  graphics.poly(scaled(table, 0.6, { x: -RADIUS * 0.07, y: -RADIUS * 0.09 })).fill({ color: 0xffffff, alpha: 0.3 });

  outline.forEach((point, index) => graphics.moveTo(point.x, point.y).lineTo(table[index]!.x, table[index]!.y));
  graphics.poly(table).stroke({ width: 1.5, color: 0xffffff, alpha: 0.28, join: 'round' });
  graphics.poly(outline as Point[]).stroke({ width: 3, color: lighten(color, 0.6), alpha: 0.95, join: 'round' });
}

/** A star cut as a fan of facets around its centre; `facetColor` lets each facet take its own hue. */
function drawStarGem(graphics: Graphics, outline: readonly Point[], facetColor: (index: number) => number, rim: number): void {
  const count = outline.length;
  outline.forEach((point, index) => {
    const next = outline[(index + 1) % count]!;
    const middle = { x: (point.x + next.x) / 2, y: (point.y + next.y) / 2 };
    // Neighbouring facets tilt opposite ways, so alternate them a little on top of the lighting.
    const light = facetLight(middle) * 0.7 + (index % 2 === 0 ? 0.22 : -0.22);
    graphics.poly([{ x: 0, y: 0 }, point, next]).fill(shade(facetColor(index), light));
  });
  outline.forEach((point) => graphics.moveTo(0, 0).lineTo(point.x, point.y));
  graphics.poly(outline as Point[]).stroke({ width: 1.2, color: 0xffffff, alpha: 0.25, join: 'round' });
  graphics.circle(-RADIUS * 0.08, -RADIUS * 0.1, RADIUS * 0.16).fill({ color: 0xffffff, alpha: 0.45 });
  graphics.poly(outline as Point[]).stroke({ width: 3, color: rim, alpha: 0.95, join: 'round' });
}

function label(text: string, fontSize: number, stroke: number): Text {
  const node = new Text({
    text,
    style: {
      fontFamily: LABEL_FONT,
      fontWeight: '900',
      fontSize,
      fill: 0xffffff,
      stroke: { color: stroke, width: 6, join: 'round' },
      letterSpacing: 1,
    },
  });
  node.anchor.set(0.5);
  return node;
}

function drawSymbol(def: SymbolDef): Container {
  const art = new Container();
  const graphics = new Graphics();
  art.addChild(graphics);
  const outline = shapeOutline(def.shape, RADIUS);

  if (def.id === SCATTER.id) {
    drawGlow(graphics, 0xff8ae2, 0.6);
    drawStarGem(graphics, outline, (index) => hsl((index * 360) / outline.length, 0.85, 0.6), 0xffffff);
    art.addChild(label('FREE', 25, 0x4a1d6b));
  } else if (def.id === WILD.id) {
    drawGlow(graphics, def.color, 0.65);
    drawCutGem(graphics, outline, 0xf0a51a);
    art.addChild(label('WILD', 25, 0x5a2f00));
  } else if (def.shape.kind === 'star') {
    drawGlow(graphics, def.color, 0.55);
    drawStarGem(graphics, outline, () => def.color, lighten(def.color, 0.65));
  } else {
    drawGlow(graphics, def.color, 0.42);
    drawCutGem(graphics, outline, def.color);
  }
  return art;
}

function bake(renderer: Renderer, target: Container, size: number): Texture {
  const half = size / 2;
  const texture = renderer.generateTexture({
    target,
    frame: new Rectangle(-half, -half, size, size),
    resolution: 2,
    antialias: true,
  });
  target.destroy({ children: true });
  return texture;
}

/**
 * Draws every symbol once and bakes it into a texture, so the game ships no
 * image assets and the reels only ever swap textures on a fixed set of sprites.
 */
export function createSymbolTextures(renderer: Renderer): SymbolTextures {
  const entries = SYMBOLS.map((def) => [def.id, bake(renderer, drawSymbol(def), LAYOUT.cell)] as const);
  return Object.fromEntries(entries) as Record<SymbolId, Texture>;
}

/** PNG data URLs of the symbol textures, so the HTML paytable shows exactly the art used on the reels. */
export async function exportSymbolImages(
  renderer: Renderer,
  textures: SymbolTextures,
): Promise<Readonly<Record<SymbolId, string>>> {
  const entries = await Promise.all(
    SYMBOLS.map(async (def) => [def.id, await renderer.extract.base64(textures[def.id])] as const),
  );
  return Object.fromEntries(entries) as Record<SymbolId, string>;
}

/** Small textures for particles and background lights. */
export function createEffectTextures(renderer: Renderer): EffectTextures {
  const gold = PAYING_SYMBOLS[PAYING_SYMBOLS.length - 1]!.color;

  const coin = new Graphics()
    .circle(0, 0, 12)
    .fill(gold)
    .stroke({ width: 2.5, color: darken(gold, 0.35) })
    .circle(0, 0, 7.5)
    .stroke({ width: 1.5, color: lighten(gold, 0.55), alpha: 0.9 })
    .circle(-3.5, -4, 3)
    .fill({ color: 0xffffff, alpha: 0.75 });

  const spark = new Graphics()
    .poly([0, -14, 3, -3, 14, 0, 3, 3, 0, 14, -3, 3, -14, 0, -3, -3])
    .fill(0xffffff);

  const centre = { x: 0.5, y: 0.5 };
  const softDot = new Graphics().circle(0, 0, 32).fill(
    new FillGradient({
      type: 'radial',
      center: centre,
      innerRadius: 0,
      outerCenter: centre,
      outerRadius: 0.5,
      colorStops: [
        { offset: 0, color: '#ffffffff' },
        { offset: 0.45, color: '#ffffff55' },
        { offset: 1, color: '#ffffff00' },
      ],
      textureSpace: 'local',
    }),
  );

  return { coin: bake(renderer, coin, 32), spark: bake(renderer, spark, 32), softDot: bake(renderer, softDot, 64) };
}
