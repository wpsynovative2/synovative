"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { CLIPS, frameSrc, loadClip, type ClipName } from "./clips";
import { BUBBLE, bubbleRoom, perch, type Act, type Placement } from "./placement";

/**
 * One entrance, one stunt, one exit. The mascot is laid out around his anchor
 * (a zero-size box), so every rotation and hop pivots on the point that touches
 * the page. Movement is plain Web Animations; `script` below reads as the
 * running order of each act.
 */

/** Clips an act needs, so nothing pops in half way through. */
export const CLIPS_FOR: Record<Act, ClipName[]> = {
  lean: ["lean"],
  hang: ["hang"],
  rope: ["rope"],
  skate: ["skate"],
  handstand: ["handstand"],
  sit: ["sit", "run"],
  over: ["over"],
  wave: ["wave"],
  point: ["point"],
  celebrate: ["celebrate"],
  stand: ["stand"],
};

type Step = [frame: number, ms: number];

/** Frames `from` to `to`, counting down when `to` is smaller. */
const frames = (from: number, to: number, ms: number): Step[] =>
  Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => [
    from + (to < from ? -i : i),
    ms,
  ]);

const OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
const IN = "cubic-bezier(0.55, 0, 0.8, 0.3)";

interface SceneProps {
  placement: Placement;
  lines: string[];
  muted: boolean;
  /** Set when the visitor has moved on and he should wrap up. */
  hurry: React.RefObject<boolean>;
  onMute: () => void;
  onPoke: () => void;
  onDone: () => void;
}

export function Scene({ placement, lines, muted, hurry, onMute, onPoke, onDone }: SceneProps) {
  const { act, scale, card } = placement;
  const rootRef = useRef<HTMLDivElement>(null);
  const moverRef = useRef<HTMLDivElement>(null);
  const figureRef = useRef<HTMLDivElement>(null);
  const hopRef = useRef<HTMLButtonElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const handRef = useRef<HTMLImageElement>(null);
  const [talking, setTalking] = useState(false);
  const [turn, setTurn] = useState(() => Math.floor(Math.random() * lines.length));

  useEffect(() => {
    const root = rootRef.current;
    const mover = moverRef.current;
    const figure = figureRef.current;
    const image = imageRef.current;
    if (!root || !mover || !figure || !image) return;

    let alive = true;
    let frameTimer = 0;
    let trackId = 0;
    const animations: Animation[] = [];
    const width = document.documentElement.clientWidth;
    const px = (units: number) => units * scale;

    // Promises simply never settle once the scene is gone.
    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        window.setTimeout(() => alive && resolve(), ms);
      });

    /** Stay for `ms`, or less if the visitor has scrolled on. */
    const hold = async (ms: number) => {
      const end = performance.now() + ms;
      await wait(Math.min(ms, 900));
      while (performance.now() < end && !hurry.current) await wait(100);
    };

    const animate = (
      node: Element,
      keyframes: Keyframe[],
      duration: number,
      easing = OUT,
      iterations = 1,
    ) =>
      new Promise<void>((resolve) => {
        const animation = node.animate(keyframes, {
          duration,
          easing,
          iterations,
          fill: "forwards",
        });
        animation.onfinish = () => alive && resolve();
        animations.push(animation);
      });

    const show = (name: ClipName, frame = 1) => {
      const clip = CLIPS[name];
      image.style.width = `${px(clip.w)}px`;
      image.style.height = `${px(clip.h)}px`;
      image.style.left = `${px(-clip.x)}px`;
      image.style.top = `${px(-clip.y)}px`;
      image.src = frameSrc(name, frame);
    };

    /** Runs through the steps; `loop` keeps going until something else plays. */
    const play = (name: ClipName, steps: Step[], loop = false) => {
      window.clearTimeout(frameTimer);
      show(name, steps[0][0]);
      return new Promise<void>((resolve) => {
        let index = 0;
        const tick = () => {
          if (!alive) return;
          if (index === steps.length) {
            if (!loop) return resolve();
            index = 0;
          }
          const [frame, ms] = steps[index++];
          image.src = frameSrc(name, frame);
          frameTimer = window.setTimeout(tick, ms);
        };
        tick();
      });
    };

    /** Card acts are pinned to the page and follow the card's every wobble. */
    const track = () => {
      if (!card || !alive) return;
      const box = card.element.getBoundingClientRect();
      if (!card.element.isConnected || box.bottom < 0 || box.top > window.innerHeight) {
        onDone();
        return;
      }
      const { x, y, angle } = perch(card.element, card.at);
      root.style.left = `${x + window.scrollX}px`;
      root.style.top = `${y + window.scrollY}px`;
      root.style.transform = `rotate(${angle}rad)`;
      trackId = requestAnimationFrame(track);
    };

    const clip = CLIPS[act];
    const tall = px(clip.h);
    const wide = px(clip.w);

    const script: Record<Act, () => Promise<void>> = {
      // A peek, a pause, then out he leans. Never past the edge: his body ends there.
      async lean() {
        void play("lean", frames(1, 16, 125), true);
        const away = `translateX(${-wide * 1.05}px) rotate(-10deg)`;
        const peek = `translateX(${-wide * 0.55}px) rotate(-6deg)`;
        await animate(figure, [{ transform: away }, { transform: peek }], 450);
        await wait(350);
        await animate(figure, [{ transform: peek }, { transform: "translateX(0) rotate(0deg)" }], 550);
        setTalking(true);
        await hold(3600);
        setTalking(false);
        await animate(figure, [{ transform: "translateX(0) rotate(0deg)" }, { transform: away }], 450, IN);
      },

      async hang() {
        void play("hang", [...frames(1, 20, 115), [20, 500]], true);
        const up = `translateY(${-tall * 1.05}px)`;
        const down = "translateY(-8px)";
        await animate(
          figure,
          [
            { transform: up, easing: OUT },
            { transform: "translateY(0)", offset: 0.6 },
            { transform: "translateY(-26px)", offset: 0.8 },
            { transform: down },
          ],
          950,
        );
        setTalking(true);
        await hold(3800);
        setTalking(false);
        await animate(figure, [{ transform: down }, { transform: up }], 500, IN);
      },

      async rope() {
        show("rope");
        const up = `translateY(${-tall}px)`;
        void animate(
          figure,
          [14, -12, 10, -8, 6, -5, 3, 0].map((deg) => ({
            transform: `rotate(${deg}deg)`,
            easing: "ease-in-out",
          })),
          6200,
        );
        await animate(mover, [{ transform: up }, { transform: "translateY(0)" }], 900);
        setTalking(true);
        await hold(4000);
        setTalking(false);
        // Hauled back up, hand over hand.
        await animate(
          mover,
          [0, -0.3, -0.27, -0.65, -0.62, -1].map((part) => ({
            transform: `translateY(${tall * part}px)`,
            easing: "ease-in-out",
          })),
          950,
        );
      },

      // The hero's pencil board, still rolling the same way.
      async skate() {
        show("skate");
        setTalking(true);
        void animate(
          figure,
          [
            { transform: "translateY(0) rotate(0deg)" },
            { transform: "translateY(0) rotate(0deg)", offset: 0.38, easing: "ease-out" },
            { transform: `translateY(${px(-150)}px) rotate(9deg)`, offset: 0.48, easing: "ease-in" },
            { transform: "translateY(0) rotate(0deg)", offset: 0.58 },
            { transform: "translateY(0) rotate(0deg)" },
          ],
          Math.max(2800, width * 2.4),
          "linear",
        );
        await animate(
          mover,
          [
            { transform: `translateX(${width / 2 + wide}px)` },
            { transform: `translateX(${-width / 2 - wide}px)` },
          ],
          Math.max(2800, width * 2.4),
          "linear",
        );
      },

      async handstand() {
        show("handstand");
        const side = placement.x < width / 2 ? -1 : 1;
        const away = side < 0 ? -placement.x - tall : width - placement.x + tall;
        await animate(
          figure,
          [
            { transform: `translateX(${away}px) rotate(${side * 360}deg)` },
            { transform: "translateX(0) rotate(0deg)" },
          ],
          1000,
        );
        void animate(
          figure,
          [0, 4, -3, 3, -4, 0].map((deg) => ({
            transform: `rotate(${deg}deg)`,
            easing: "ease-in-out",
          })),
          2400,
          "linear",
          Infinity,
        );
        setTalking(true);
        await hold(3600);
        setTalking(false);
        await animate(
          figure,
          [
            { transform: "translateX(0) rotate(0deg)" },
            { transform: `translateX(${away}px) rotate(${side * 360}deg)` },
          ],
          900,
          IN,
        );
      },

      // Hops onto the card, says hii, then runs along it and off to the right.
      async sit() {
        void play("sit", frames(1, 16, 135), true);
        await animate(
          figure,
          [
            { transform: `translate(${px(-60)}px, ${px(-170)}px) rotate(-14deg)`, opacity: 0 },
            { transform: `translate(0, ${px(6)}px) scale(1.04, 0.94)`, opacity: 1, offset: 0.6 },
            { transform: "translate(0, 0) scale(1)", opacity: 1 },
          ],
          650,
        );
        setTalking(true);
        await hold(3200);
        setTalking(false);

        const { x } = perch(card!.element, card!.at);
        const edge = card!.element.getBoundingClientRect().right - x;
        const out = width - x + px(CLIPS.run.w);
        void play("run", frames(1, 12, 62), true);
        await animate(
          mover,
          [
            { transform: "translate(0, 0)", offset: 0 },
            { transform: `translate(${edge}px, 0)`, offset: edge / out, easing: "ease-out" },
            {
              transform: `translate(${edge + (out - edge) * 0.4}px, ${px(-90)}px)`,
              offset: edge / out + (1 - edge / out) * 0.4,
              easing: "ease-in",
            },
            { transform: `translate(${out}px, ${px(120)}px)`, offset: 1 },
          ],
          (out / (1500 * scale)) * 1000,
          "linear",
        );
      },

      // Up from behind the card; the pointing hand comes over the edge last.
      async over() {
        show("over");
        const hand = handRef.current;
        if (!hand) return;
        const down = `translateY(${px(clip.y) * 1.05}px)`;
        const tucked = `translateY(${px(clip.y - clip.h) * 1.1}px)`;
        hand.style.transform = tucked;
        await animate(figure, [{ transform: down }, { transform: `translateY(${px(clip.y) * 0.55}px)` }], 400);
        await wait(400);
        await animate(figure, [{ transform: `translateY(${px(clip.y) * 0.55}px)` }, { transform: "translateY(0)" }], 450);
        await animate(hand, [{ transform: tucked }, { transform: "translateY(0)" }], 220);
        setTalking(true);
        await hold(3600);
        setTalking(false);
        await animate(hand, [{ transform: "translateY(0)" }, { transform: tucked }], 160, IN);
        await animate(figure, [{ transform: "translateY(0)" }, { transform: down }], 350, IN);
      },

      async wave() {
        await corner(() => play("wave", [...frames(1, 21, 90), ...frames(4, 21, 90)]));
      },
      async point() {
        await corner(() =>
          play("point", [...frames(1, 22, 80), [23, 1500], ...frames(22, 1, 45)]),
        );
      },
      async celebrate() {
        // Arms come down from frame 9, before any confetti, so none flies back up.
        await corner(() =>
          play("celebrate", [...frames(1, 32, 80), [33, 900], ...frames(9, 1, 60)]),
        );
      },
      // Reduced motion: he is simply there for a moment, then not.
      async stand() {
        show("stand");
        setTalking(true);
        await wait(5000);
      },
    };

    async function corner(perform: () => Promise<void>) {
      show(act as ClipName);
      const away = `translateX(${wide}px) rotate(8deg)`;
      const here = "translateX(0) rotate(-6deg)";
      await animate(figure!, [{ transform: away }, { transform: here }], 550);
      setTalking(true);
      await perform();
      setTalking(false);
      await animate(figure!, [{ transform: here }, { transform: away }], 450, IN);
    }

    track();
    root.style.visibility = "visible";
    script[act]().then(onDone);

    return () => {
      alive = false;
      window.clearTimeout(frameTimer);
      cancelAnimationFrame(trackId);
      animations.forEach((animation) => animation.cancel());
    };
    // A scene plays once for the placement it was mounted with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const poke = () => {
    onPoke();
    setTurn((current) => current + 1);
    if (act === "stand") return;
    hopRef.current?.animate(
      [
        { transform: "translateY(0) rotate(0deg)" },
        { transform: `translateY(${-60 * scale}px) rotate(-5deg)` },
        { transform: "translateY(0) rotate(2deg)" },
        { transform: "translateY(0) rotate(0deg)" },
      ],
      { duration: 550, easing: "ease-out" },
    );
  };

  const clip = CLIPS[act];
  const offset = BUBBLE[act];
  const bubble = !muted && placement.bubble && (
    <div
      className={cn(
        "sheet absolute w-max py-3 pr-8 pl-4 transition-all duration-300",
        talking ? "scale-100 opacity-100" : "invisible scale-75 opacity-0",
      )}
      style={{
        [placement.bubble === "right" ? "left" : "right"]:
          (placement.bubble === "right" ? offset.right : offset.left) * scale,
        bottom: -offset.bottom * scale,
        maxWidth: bubbleRoom(act, placement.bubble, placement.x, scale),
      }}
    >
      <p className="font-hand text-base leading-snug text-ink sm:text-lg">
        {lines[turn % lines.length]}
      </p>
      <button
        type="button"
        onClick={onMute}
        aria-label="Stop the mascot talking"
        className={cn(
          "absolute top-1.5 right-1.5 cursor-pointer rounded-full p-1 text-ink-soft hover:text-brand",
          // Only the X takes taps; the page underneath the bubble stays usable.
          talking && "pointer-events-auto",
        )}
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );

  const figure = (
    <div ref={figureRef} className="absolute top-0 left-0 h-0 w-0">
      <button
        ref={hopRef}
        type="button"
        // He is gone in seconds; leaving him out of the tab order avoids losing focus with him.
        tabIndex={-1}
        onClick={poke}
        aria-label="Poke the mascot"
        className="absolute top-0 left-0 block h-0 w-0 cursor-pointer"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={imageRef} alt="" className="pointer-events-auto absolute max-w-none select-none" />
      </button>
    </div>
  );

  const body = (
    <div
      ref={rootRef}
      data-mascot={act}
      className="invisible absolute h-0 w-0"
      style={card ? undefined : { left: placement.x, top: placement.y - placement.clipTop }}
    >
      <div ref={moverRef} className="absolute top-0 left-0 h-0 w-0">
        {act === "over" ? (
          <>
            {/* Above the card's edge: what rises from behind it. */}
            <div
              className="absolute overflow-hidden"
              style={{
                left: -clip.x * scale,
                bottom: 0,
                width: clip.w * scale,
                height: clip.y * scale + 4,
              }}
            >
              <div className="absolute" style={{ left: clip.x * scale, bottom: 0 }}>
                {figure}
              </div>
            </div>
            {/* Below it: the hand hanging over the front. */}
            <div
              className="absolute top-0 overflow-hidden"
              style={{
                left: -clip.x * scale,
                width: clip.w * scale,
                height: (clip.h - clip.y) * scale,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                ref={handRef}
                src={frameSrc("over", 1)}
                alt=""
                className="absolute left-0 max-w-none"
                style={{ top: -clip.y * scale, width: clip.w * scale, height: clip.h * scale }}
              />
            </div>
          </>
        ) : (
          figure
        )}
        {bubble}
      </div>
    </div>
  );

  return createPortal(
    card ? (
      <div className="pointer-events-none absolute top-0 left-0 z-40 h-0 w-full overflow-x-clip print:hidden">
        {body}
      </div>
    ) : (
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 overflow-hidden print:hidden"
        style={{ top: placement.clipTop }}
      >
        {body}
      </div>
    ),
    document.body,
  );
}

export const loadAct = (act: Act) => Promise.all(CLIPS_FOR[act].map(loadClip));
