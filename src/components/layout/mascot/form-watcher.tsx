"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { CLIPS, frameSrc, loadClip } from "./clips";

/**
 * Company while someone fills in a form: he looks at the form, then at them,
 * over and over, for as long as they are in it.
 *
 * With room beside the form he slides out from behind its right edge, holding
 * on to the card. He stays put, level with the first field, and tips his head
 * down to whichever field is in use. He is drawn in two halves that
 * meet at that edge: his body, which must never show in front of the card, and
 * his fingers, which curl over it. Without the room (phones) only his head
 * shows, peeking over the top of the field in use, where the label row leaves
 * the right side empty.
 */

/** Space right of the form he needs, in px. */
const MIN_GAP = 90;
/** Out of the form for this long means they are done with it. */
const GRACE_MS = 1500;
/** Beside the form he grows with the room there is, up to this. */
const MAX_SCALE = 0.85;
const PEEK_SCALE = 0.32;
/** Keeps his grip off the card's rounded corners, in px. */
const CORNER = 28;
/** The part of the drawing that is his head, and how much shows over a field. */
const HEAD = { left: 78, right: 288 };
const PEEK = 148;
/** The frame where he looks straight across; those before it look further down. */
const LEVEL = 11;
/** Quick moves, the way paper cut-outs do. */
const TURN_MS = 50;
const NOD_MS = 32;

const { frames, w, h, x: edge, y: face } = CLIPS.watch;

const isField = (node: Element | null): node is HTMLElement =>
  node !== null && node.matches("input, textarea, select");

export function FormWatcher({
  form,
  onDismiss,
  onDone,
}: {
  form: HTMLFormElement;
  onDismiss: () => void;
  onDone: () => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLImageElement>(null);
  const handsRef = useRef<HTMLImageElement>(null);
  const dismissed = useRef(false);

  useEffect(() => {
    const root = rootRef.current;
    const body = bodyRef.current;
    const hands = handsRef.current;
    const bodyPane = body?.closest<HTMLElement>("[data-pane]");
    const handsPane = hands?.closest<HTMLElement>("[data-pane]");
    if (!root || !body || !hands || !bodyPane || !handsPane) return;

    let alive = true;
    let trackId = 0;
    let field: Element = isField(document.activeElement) ? document.activeElement : form;
    let beside = true;
    let scale = 1;
    let width = 0;
    let frame = LEVEL;
    let lastInside = performance.now();

    // Never settles once he is gone, so nothing below runs on.
    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        window.setTimeout(() => alive && resolve(), ms);
      });

    /** They moved on, sent it, or sent him away. */
    const over = () => {
      if (form.contains(document.activeElement)) lastInside = performance.now();
      return dismissed.current || !form.isConnected || performance.now() - lastInside > GRACE_MS;
    };

    /** The field in use, or the last one while they are on the button. */
    const current = () => {
      const active = document.activeElement;
      return isField(active) && form.contains(active) ? active : field;
    };

    const cardBox = () => (form.closest(".sheet") ?? form).getBoundingClientRect();

    const middleOf = (element: Element) => {
      const box = element.getBoundingClientRect();
      return (box.top + box.bottom) / 2;
    };

    /** Height of his face: level with the first field, whichever is in use. */
    const faceHeight = () => {
      const card = cardBox();
      const first = form.querySelector("[name=name]") ?? form;
      return Math.max(card.top + CORNER + face * scale, middleOf(first));
    };

    /** The frame that looks at what they are on, the button included. */
    const gaze = () => {
      if (!beside) return LEVEL;
      const active = document.activeElement;
      const target = active && form.contains(active) ? active : field;
      const down = (middleOf(target) - faceHeight()) / (form.offsetHeight * 0.52);
      return LEVEL - Math.round(Math.max(0, Math.min(1, down)) * (LEVEL - 1));
    };

    /** Keeps him in his spot on the card's edge, or on the field he peeks over. */
    const track = () => {
      if (!alive) return;
      const box = field.getBoundingClientRect();
      if (beside) {
        field = current();
        root.style.top = `${faceHeight() + window.scrollY}px`;
        root.style.left = `${Math.round(cardBox().right)}px`;
      } else {
        root.style.top = `${box.top + window.scrollY}px`;
        root.style.left = `${box.right - 12}px`;
      }
      trackId = requestAnimationFrame(track);
    };

    /** Sizes him for the room there is. */
    const setUp = () => {
      width = document.documentElement.clientWidth;
      const gap = width - cardBox().right;
      beside = gap >= MIN_GAP;
      scale = beside ? Math.min(MAX_SCALE, (gap * 0.95) / (w - edge)) : PEEK_SCALE;
      const px = (units: number) => `${units * scale}px`;
      root.dataset.mode = beside ? "beside" : "peek";

      for (const image of [body, hands]) {
        image.style.width = px(w);
        image.style.height = px(h);
      }
      body.style.pointerEvents = beside ? "auto" : "none";
      handsPane.style.display = beside ? "" : "none";
      if (beside) {
        body.style.left = px(-edge);
        Object.assign(bodyPane.style, { left: "0", top: px(-face), width: px(w - edge), height: px(h) });
        Object.assign(handsPane.style, { left: px(-edge), top: px(-face), width: px(edge), height: px(h) });
      } else {
        // A window around his head whose sill is the top edge of the field.
        body.style.left = px(-HEAD.left);
        const wide = HEAD.right - HEAD.left;
        Object.assign(bodyPane.style, { left: px(-wide), top: px(-PEEK), width: px(wide), height: px(PEEK) });
      }
    };

    const hide = () => {
      body.style.transform = beside
        ? `translateX(${-(w - edge) * scale}px)`
        : `translateY(${PEEK * scale + 4}px)`;
      hands.style.transform = `translateX(${edge * scale}px)`;
    };

    // Out he slides, then his fingers take hold; the other way round to leave.
    const enter = async () => {
      body.style.transform = "none";
      await wait(beside ? 420 : 350);
      hands.style.transform = "none";
      await wait(250);
    };
    const leave = async () => {
      hands.style.transform = `translateX(${edge * scale}px)`;
      await wait(beside ? 180 : 0);
      hide();
      await wait(beside ? 550 : 300);
    };

    const show = (next: number) => {
      frame = next;
      body.src = hands.src = frameSrc("watch", next);
    };
    /** Moves his head there through every position in between, unless sent away. */
    const look = async (to: number) => {
      while (frame !== to && !dismissed.current) {
        show(frame + Math.sign(to - frame));
        await wait(frame > LEVEL ? TURN_MS : NOD_MS);
      }
    };

    /** Waits, but notices when they change field, turn the phone or leave. */
    const watch = async (ms: number) => {
      let end = performance.now() + ms;
      while (performance.now() < end && !over()) {
        await wait(100);
        const resized = width !== document.documentElement.clientWidth;
        if (resized || (!beside && current() !== field)) {
          // Down behind this field, up behind the next.
          await leave();
          field = current();
          setUp();
          hide();
          await wait(50);
          await enter();
        } else if (frame <= LEVEL && frame !== gaze()) {
          await look(gaze());
          // Long enough to read it before he looks up again.
          end = Math.max(end, performance.now() + 1100);
        }
      }
    };

    const run = async () => {
      await loadClip("watch");
      if (!alive) return;
      setUp();
      show(gaze());
      hide();
      track();
      await wait(60);
      for (const image of [body, hands]) image.style.transitionDuration = "";
      root.style.visibility = "visible";
      await enter();
      while (!over()) {
        await watch(1500 + Math.random() * 900);
        if (over()) break;
        await look(frames);
        await watch(1100 + Math.random() * 600);
        await look(gaze());
      }
      await leave();
      onDone();
    };
    // Offline or blocked artwork: the form simply goes unwatched.
    run().catch(() => alive && onDone());

    return () => {
      alive = false;
      cancelAnimationFrame(trackId);
    };
    // One visit per mount; the parent remounts him for the next.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const image = "absolute top-0 max-w-none transition-transform duration-500 ease-out select-none";
  return createPortal(
    <div className="pointer-events-none absolute top-0 left-0 z-40 h-0 w-full overflow-x-clip print:hidden">
      <div ref={rootRef} data-mascot="watch" className="invisible absolute h-0 w-0">
        <div data-pane className="absolute overflow-hidden">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Send the mascot away"
            // Keeps the caret in the field they are typing in.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              dismissed.current = true;
              onDismiss();
            }}
            className="absolute top-0 left-0 block h-0 w-0 cursor-pointer"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img ref={bodyRef} alt="" className={image} style={{ transitionDuration: "0s" }} />
          </button>
        </div>
        <div data-pane className="absolute overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img ref={handsRef} alt="" className={`${image} left-0`} style={{ transitionDuration: "0s" }} />
        </div>
      </div>
    </div>,
    document.body,
  );
}
