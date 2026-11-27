/** Linear blend of two 0xRRGGBB colours; `amount` 0 gives `from`, 1 gives `to`. */
export function mix(from: number, to: number, amount: number): number {
  const t = Math.min(1, Math.max(0, amount));
  const channel = (shift: number): number => {
    const a = (from >> shift) & 0xff;
    const b = (to >> shift) & 0xff;
    return Math.round(a + (b - a) * t);
  };
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

export const lighten = (color: number, amount: number): number => mix(color, 0xffffff, amount);
export const darken = (color: number, amount: number): number => mix(color, 0x000000, amount);

/** CSS `#rrggbbaa` string, for gradient stops that need transparency. */
export function withAlpha(color: number, alpha: number): string {
  const byte = Math.round(Math.min(1, Math.max(0, alpha)) * 255);
  return `#${color.toString(16).padStart(6, '0')}${byte.toString(16).padStart(2, '0')}`;
}

/** Converts hue (degrees), saturation and lightness (0..1) to 0xRRGGBB. */
export function hsl(hue: number, saturation: number, lightness: number): number {
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const sector = (((hue % 360) + 360) % 360) / 60;
  const second = chroma * (1 - Math.abs((sector % 2) - 1));
  const [r, g, b] = [
    [chroma, second, 0],
    [second, chroma, 0],
    [0, chroma, second],
    [0, second, chroma],
    [second, 0, chroma],
    [chroma, 0, second],
  ][Math.floor(sector) % 6] as [number, number, number];
  const offset = lightness - chroma / 2;
  const byte = (value: number): number => Math.round((value + offset) * 255);
  return (byte(r) << 16) | (byte(g) << 8) | byte(b);
}
