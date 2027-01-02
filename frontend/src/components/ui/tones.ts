/** The flat colour blocks of the design. Tailwind needs full class names, so they are spelled out. */
export type Tone = 'yellow' | 'sky' | 'coral' | 'mint';

export const toneClass: Record<Tone, string> = {
  yellow: 'bg-accent',
  sky: 'bg-sky',
  coral: 'bg-coral',
  mint: 'bg-mint',
};

const ORDER: Tone[] = ['yellow', 'sky', 'coral', 'mint'];

/** Stable colour for the nth subject (rail icons, hero tiles). */
export const toneForIndex = (i: number): Tone => ORDER[((i % ORDER.length) + ORDER.length) % ORDER.length];

/** Stable colour for any string key (avatars). */
export const toneForKey = (key: string): Tone => {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return toneForIndex(h);
};

/** Background of the nth subject tile. Quiet tints in the charcoal look, soft colour blocks in the warm one. */
const TILES = ['bg-tile-1', 'bg-tile-2', 'bg-tile-3', 'bg-tile-4'];
export const tileClass = (i: number) => TILES[((i % TILES.length) + TILES.length) % TILES.length]!;
