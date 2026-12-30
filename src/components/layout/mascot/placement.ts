import { CLIPS } from "./clips";

/** Entrances from the edges of the screen; these work in any section. */
export const EDGE_ACTS = ["lean", "hang", "rope", "skate", "handstand", "wave", "point"] as const;
/** Stunts on a card; only where a card has room for him. */
export const CARD_ACTS = ["sit", "over"] as const;

export type Act =
  | (typeof EDGE_ACTS)[number]
  | (typeof CARD_ACTS)[number]
  | "celebrate"
  | "stand";

export type Side = "left" | "right";

export interface Placement {
  act: Act;
  /** Pixels per clip unit. */
  scale: number;
  /** Anchor in the viewport. Card acts follow `card` instead. */
  x: number;
  y: number;
  /** Things from above appear from under the navbar, not over it. */
  clipTop: number;
  /** Side with room for the speech bubble; `null` keeps him quiet. */
  bubble: Side | null;
  card?: { element: HTMLElement; at: number };
  /** Share of him that would sit on top of text or controls, 0 to 1. */
  overlap: number;
}

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Bubble offsets from the anchor, in clip units: how far out its near edge
 * sits on either side, and where its bottom edge is.
 */
export const BUBBLE: Record<Act, { left: number; right: number; bottom: number }> = {
  lean: { left: 0, right: 235, bottom: -165 },
  hang: { left: 150, right: 150, bottom: 390 },
  rope: { left: 60, right: 215, bottom: 440 },
  skate: { left: 100, right: 110, bottom: -540 },
  handstand: { left: 80, right: 190, bottom: -60 },
  sit: { left: 88, right: 92, bottom: -255 },
  over: { left: 88, right: 120, bottom: -190 },
  wave: { left: 90, right: 90, bottom: -490 },
  point: { left: 90, right: 90, bottom: -490 },
  celebrate: { left: 120, right: 120, bottom: -590 },
  stand: { left: 90, right: 90, bottom: -490 },
};

const CARDS = ".sheet, [data-perch]";
/** Words, measured line by line: a short heading leaves its row mostly free. */
const TEXT =
  "h1, h2, h3, h4, p, blockquote, summary, label, " +
  // Bullet points, but not the list items that hold whole cards.
  "li:not(:has(h2, h3, p, a, article, div))";
/** Controls, measured whole. A card that is one big link is a card, not a control. */
const CONTROL =
  "input, textarea, select, iframe, :is(a, button):not(:has(h2, h3, h4, p, img, article, div))";
/** Areas with a character of their own; two of him side by side looks wrong. */
const TAKEN = '[data-buddy="hide"], [data-hero-frames]';

/** A bubble covering more text than this is left out. */
const BUBBLE_OVERLAP = 0.15;

/** Card acts may barely brush text; edge acts settle for the least bad spot. */
const CARD_OVERLAP = 0.05;

const isCardAct = (act: Act) => (CARD_ACTS as readonly Act[]).includes(act);

function scaleFor(act: Act, width: number) {
  const base = width < 640 ? 0.27 : width < 1280 ? 0.36 : 0.44;
  // Half a mascot needs to be bigger to read as well as a whole one.
  return act === "lean" || act === "hang" ? base * 1.3 : base;
}

let measured: { at: number; scroll: number; boxes: Box[] } | null = null;

/** What he should not cover: text and controls on screen, in any section. */
function obstacles(): Box[] {
  // Several acts are weighed up in one go; measure the page once for all of them.
  const now = performance.now();
  if (measured && now - measured.at < 50 && measured.scroll === window.scrollY) {
    return measured.boxes;
  }
  const onScreen = (box: DOMRect) =>
    box.width > 0 && box.bottom > 0 && box.top < window.innerHeight;
  const roots = Array.from(document.querySelectorAll("main, footer")).filter(
    (root) => !root.parentElement?.closest("main"),
  );
  const all = (selector: string) =>
    roots
      .flatMap((root) => Array.from(root.querySelectorAll(selector)))
      .filter((element) => onScreen(element.getBoundingClientRect()));
  const range = document.createRange();
  const boxes = [
    ...all(`${CONTROL}, ${TAKEN}`).map((element) => element.getBoundingClientRect()),
    ...all(TEXT).flatMap((element) => {
      range.selectNodeContents(element);
      return Array.from(range.getClientRects()).filter(onScreen);
    }),
  ];
  measured = { at: now, scroll: window.scrollY, boxes };
  return boxes;
}

function overlapOf(box: Box, taken: Box[]) {
  const area = (box.right - box.left) * (box.bottom - box.top);
  const covered = taken.reduce((sum, other) => {
    const w = Math.min(box.right, other.right) - Math.max(box.left, other.left);
    const h = Math.min(box.bottom, other.bottom) - Math.max(box.top, other.top);
    return w > 0 && h > 0 ? sum + w * h : sum;
  }, 0);
  return covered / area;
}

/** Where a clip lands when its anchor is at `x`, `y`. */
function boxAt(act: Act, x: number, y: number, scale: number): Box {
  const clip = CLIPS[act];
  const left = x - clip.x * scale;
  const top = y - clip.y * scale;
  return { left, top, right: left + clip.w * scale, bottom: top + clip.h * scale };
}

/** Widest the bubble may be before it runs off the screen. */
export function bubbleRoom(act: Act, side: Side, x: number, scale: number) {
  const width = document.documentElement.clientWidth;
  const room =
    side === "right" ? width - x - BUBBLE[act].right * scale : x - BUBBLE[act].left * scale;
  return Math.min(224, room - 12);
}

function bubbleSide(act: Act, x: number, y: number, scale: number, taken: Box[]): Side | null {
  // "Hii!" and "Wheee!" are small enough to go anywhere.
  const short = act === "sit" || act === "skate" || act === "celebrate";
  const [clearest] = (["right", "left"] as const)
    .map((side) => {
      const wide = Math.min(bubbleRoom(act, side, x, scale), short ? 90 : 200);
      const near = x + (side === "right" ? BUBBLE[act].right : -BUBBLE[act].left) * scale;
      const bottom = y + BUBBLE[act].bottom * scale;
      const box = {
        left: side === "right" ? near : near - wide,
        right: side === "right" ? near + wide : near,
        top: bottom - (short ? 44 : 72),
        bottom,
      };
      return { side, wide, overlap: wide > 0 ? overlapOf(box, taken) : 1 };
    })
    .filter(({ wide }) => wide >= (short ? 80 : 120))
    .sort((a, b) => a.overlap - b.overlap);
  return clearest && (short || clearest.overlap <= BUBBLE_OVERLAP) ? clearest.side : null;
}

/** Rotation of an element, including tilts set on the wrappers around it. */
function tiltOf(element: HTMLElement) {
  let angle = 0;
  let node: HTMLElement | null = element;
  for (let depth = 0; node && depth < 4; depth++, node = node.parentElement) {
    const style = getComputedStyle(node);
    if (style.transform !== "none") {
      const matrix = new DOMMatrixReadOnly(style.transform);
      angle += Math.atan2(matrix.b, matrix.a);
    }
    if (style.rotate !== "none") angle += (parseFloat(style.rotate) * Math.PI) / 180;
  }
  return angle;
}

/** The point `at` (0 to 1) along a card's top edge, tilt included. */
export function perch(element: HTMLElement, at: number) {
  const box = element.getBoundingClientRect();
  const angle = tiltOf(element);
  const along = (at - 0.5) * element.offsetWidth;
  const up = -element.offsetHeight / 2;
  return {
    x: (box.left + box.right) / 2 + along * Math.cos(angle) - up * Math.sin(angle),
    y: (box.top + box.bottom) / 2 + along * Math.sin(angle) + up * Math.cos(angle),
    angle,
  };
}

function cardsIn(section: Element) {
  return Array.from(section.querySelectorAll<HTMLElement>(CARDS)).filter(
    (card) =>
      card.offsetWidth >= 150 &&
      !card.parentElement?.closest(CARDS) &&
      // He would be sitting in front of the fields.
      !card.querySelector("form, iframe") &&
      // Not until its own entrance has finished.
      card.closest(".reveal")?.getAttribute("data-revealed") !== "false",
  );
}

export const hasCards = (section: Element) => section.querySelector(CARDS) !== null;

const navBox = () => document.querySelector("header nav")?.getBoundingClientRect();

/** The least intrusive of several spots, picked at random among equals. */
function best(options: Placement[]) {
  const least = Math.min(...options.map((option) => option.overlap));
  const good = options.filter((option) => option.overlap <= least + 0.02);
  return good[Math.floor(Math.random() * good.length)];
}

const spread = (from: number, to: number, count: number) =>
  Array.from({ length: count }, (_, i) => from + ((to - from) * i) / (count - 1));

/** Finds `act` a spot in the current viewport, or `null` if it has none. */
export function place(act: Act, section: Element): Placement | null {
  const width = document.documentElement.clientWidth;
  const height = window.innerHeight;
  const scale = scaleFor(act, width);
  const clip = CLIPS[act];
  const taken = obstacles();
  const nav = navBox();
  const navBottom = nav?.bottom ?? 0;

  const spot = (x: number, y: number, clipTop = 0): Placement => {
    const box = boxAt(act, x, y, scale);
    return {
      act,
      scale,
      x,
      y,
      clipTop,
      bubble: bubbleSide(act, x, y, scale, taken),
      overlap: overlapOf(box, taken),
    };
  };

  if (isCardAct(act)) {
    const options = cardsIn(section).flatMap((element) =>
      [0.2, 0.5, 0.8].map((at) => {
        const { x, y } = perch(element, at);
        return { ...spot(x, y), card: { element, at } };
      }),
    );
    const fits = options.filter((option) => {
      const box = boxAt(act, option.x, option.y, scale);
      return (
        option.overlap <= CARD_OVERLAP &&
        box.left > 0 &&
        box.right < width &&
        box.top > navBottom &&
        box.bottom < height
      );
    });
    return fits.length ? best(fits) : null;
  }

  switch (act) {
    case "lean": {
      const top = navBottom + clip.y * scale + 60;
      const bottom = height - (clip.h - clip.y) * scale - 20;
      return best(spread(Math.min(top, bottom), bottom, 7).map((y) => spot(0, y)));
    }
    case "hang":
    case "rope": {
      const from = clip.x * scale + 8;
      const to = width - (clip.w - clip.x) * scale - 8;
      return best(
        spread(from, to, 12).map((x) => {
          const box = boxAt(act, x, 0, scale);
          const underNav = nav && box.right > nav.left && box.left < nav.right;
          const clipTop = underNav ? navBottom - 2 : 0;
          // The spare rope stays above the edge he comes down from.
          return spot(x, clipTop - (act === "rope" ? 130 * scale : 0), clipTop);
        }),
      );
    }
    case "handstand": {
      const from = clip.x * scale + 8;
      const to = width - (clip.w - clip.x) * scale - 8;
      return best(spread(from, to, 10).map((x) => spot(x, height - 6)));
    }
    case "skate": {
      // Only passing through, so text underneath hardly matters. A form
      // someone may be filling in does, and so does another character.
      const lane = height - 8 - clip.y * scale;
      const blocked = Array.from(document.querySelectorAll(`main form, ${TAKEN}`)).some((el) => {
        const box = el.getBoundingClientRect();
        return box.height > 0 && box.bottom > lane && box.top < height;
      });
      if (blocked) return null;
      return { ...spot(width / 2, height - 8), bubble: "right", overlap: 0 };
    }
    default:
      return spot(width - 155 * scale, height - 4);
  }
}
