import type { ShapeDef } from './config';

export interface Point {
  x: number;
  y: number;
}

/** Vertices of a regular polygon centred on the origin; with no rotation the first vertex points up. */
export function regularPolygon(sides: number, radius: number, rotation = 0): Point[] {
  return Array.from({ length: sides }, (_, index) => {
    const angle = -Math.PI / 2 + rotation + (index * 2 * Math.PI) / sides;
    return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
  });
}

/** Vertices of a star, alternating between the outer and the inner radius. */
export function starPolygon(points: number, outerRadius: number, innerRadius: number): Point[] {
  return Array.from({ length: points * 2 }, (_, index) => {
    const radius = index % 2 === 0 ? outerRadius : innerRadius;
    const angle = -Math.PI / 2 + (index * Math.PI) / points;
    return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
  });
}

/**
 * Outline of a symbol shape that fits a circle of the given radius, or `null`
 * for a circle. Shared by the PixiJS textures and the SVG icons in the paytable.
 */
export function shapeOutline(shape: ShapeDef, radius: number): Point[] | null {
  switch (shape.kind) {
    case 'circle':
      return null;
    case 'star':
      return starPolygon(shape.points, radius * 1.12, radius * 1.12 * shape.innerRatio);
    case 'polygon': {
      const size = radius * (shape.scale ?? 1);
      const squashX = shape.squashX ?? 1;
      // A triangle's centroid sits below the middle of its bounding box, so nudge it down to look centred.
      const offsetY = shape.sides === 3 ? size * 0.2 : 0;
      return regularPolygon(shape.sides, size, shape.rotation).map((point) => ({
        x: point.x * squashX,
        y: point.y + offsetY,
      }));
    }
  }
}
