/**
 * The mascot's artwork. Every clip is drawn at the same head size, so its
 * numbers share one unit: scale them all by the same factor and he stays the
 * same size when one clip hands over to another (sitting, then running).
 *
 * `x`/`y` is the clip's anchor, the point that touches the page: feet, the seat
 * of his trousers, or the screen edge he leans out from.
 */
export interface Clip {
  frames: number;
  w: number;
  h: number;
  x: number;
  y: number;
  /** Overrides the default `/charector/<name>/frame_001.webp` naming. */
  src?: string;
}

const CLIPS_BY_NAME = {
  // Edge poses
  lean: { frames: 16, w: 285, h: 361, x: 0, y: 276 },
  hang: { frames: 20, w: 439, h: 412, x: 225, y: 0 },
  rope: { frames: 1, w: 308, h: 959, x: 50, y: 0 },
  skate: { frames: 1, w: 679, h: 630, x: 330, y: 629 },
  handstand: { frames: 1, w: 313, h: 522, x: 89, y: 520 },
  // Card poses
  sit: { frames: 16, w: 315, h: 551, x: 144, y: 354 },
  run: { frames: 12, w: 500, h: 590, x: 272, y: 560 },
  over: { frames: 1, w: 420, h: 333, x: 230, y: 267 },
  // Behind a form's right edge (x), level with his face (y): 1 looks down at
  // it, 11 straight across, 20 at the visitor
  watch: { frames: 20, w: 288, h: 355, x: 31.5, y: 110 },
  // Standing in the corner
  wave: { frames: 21, w: 484, h: 663, x: 235, y: 650 },
  point: { frames: 23, w: 484, h: 663, x: 235, y: 650 },
  celebrate: { frames: 33, w: 484, h: 663, x: 235, y: 650 },
  stand: { frames: 1, w: 360, h: 579, x: 135, y: 566, src: "/charector/peek/left.webp" },
} satisfies Record<string, Clip>;

export type ClipName = keyof typeof CLIPS_BY_NAME;
export const CLIPS: Record<ClipName, Clip> = CLIPS_BY_NAME;

export const frameSrc = (name: ClipName, frame: number) =>
  CLIPS[name].src ?? `/charector/${name}/frame_${String(frame).padStart(3, "0")}.webp`;

/** Decoded frames, kept for the life of the tab so each clip downloads once. */
const loaded = new Map<ClipName, Promise<HTMLImageElement[]>>();

export function loadClip(name: ClipName) {
  let frames = loaded.get(name);
  if (!frames) {
    frames = Promise.all(
      Array.from({ length: CLIPS[name].frames }, async (_, i) => {
        const image = new Image();
        image.src = frameSrc(name, i + 1);
        await image.decode();
        return image;
      }),
    );
    // A failed download may succeed next time.
    frames.catch(() => loaded.delete(name));
    loaded.set(name, frames);
  }
  return frames;
}
