import { Graphics, Rectangle, type Renderer, type Texture } from 'pixi.js';
import { LAYOUT, SYMBOLS, type SymbolDef, type SymbolId } from '../config';
import { shapeOutline } from '../shapes';

export type SymbolTextures = Readonly<Record<SymbolId, Texture>>;

const RADIUS = LAYOUT.cell * 0.32;
const FACET_RATIO = 0.52;

function tracePath(graphics: Graphics, def: SymbolDef, radius: number): Graphics {
  const outline = shapeOutline(def.shape, radius);
  return outline ? graphics.poly(outline) : graphics.circle(0, 0, radius);
}

function drawSymbol(def: SymbolDef): Graphics {
  const graphics = new Graphics();
  tracePath(graphics, def, RADIUS)
    .fill(def.color)
    .stroke({ width: 4, color: 0xffffff, alpha: 0.9, join: 'round' });
  tracePath(graphics, def, RADIUS * FACET_RATIO).fill({ color: 0xffffff, alpha: 0.3 });
  return graphics;
}

/**
 * Draws every symbol once and bakes it into a texture, so the game ships no
 * image assets and the reels only ever swap textures on a fixed set of sprites.
 */
export function createSymbolTextures(renderer: Renderer): SymbolTextures {
  const half = LAYOUT.cell / 2;
  const frame = new Rectangle(-half, -half, LAYOUT.cell, LAYOUT.cell);
  const entries = SYMBOLS.map((def) => {
    const graphics = drawSymbol(def);
    const texture = renderer.generateTexture({ target: graphics, frame, resolution: 2, antialias: true });
    graphics.destroy();
    return [def.id, texture] as const;
  });
  return Object.fromEntries(entries) as Record<SymbolId, Texture>;
}
