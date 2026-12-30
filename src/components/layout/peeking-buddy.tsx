"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { FormWatcher } from "./mascot/form-watcher";
import { linesFor } from "./mascot/lines";
import {
  CARD_ACTS,
  EDGE_ACTS,
  hasCards,
  place,
  type Act,
  type Placement,
} from "./mascot/placement";
import { Scene, loadAct } from "./mascot/scene";

/**
 * The paper mascot. Each section gets one surprise entrance: leaning in from
 * the left, dropping from the top, swinging on a rope, skating past, or sitting
 * on a card to say hii before running off. He does his bit and leaves.
 *
 * Which one is random, but he works through his whole repertoire before
 * repeating himself. Artwork is fetched only for the act about to play. With
 * reduced motion he just stands in the corner for a moment.
 *
 * While someone fills in a form the entrances stop and he keeps them company
 * instead (see `FormWatcher`).
 *
 * He stays out of the way of anything marked `data-buddy="hide"` (sections that
 * already have a character of their own) and of the full-screen home hero.
 * Cards he may sit on are any `.sheet`, or anything marked `data-perch`.
 */

const PREPARE_EVENT = "buddy:prepare-celebration";
const CELEBRATE_EVENT = "buddy:celebrate";

/** For forms: fetch the frames while sending, then celebrate on success. */
export const prepareCelebration = () => window.dispatchEvent(new Event(PREPARE_EVENT));
export const celebrate = () => window.dispatchEvent(new Event(CELEBRATE_EVENT));

/** How often a section with cards saves him for one of them. */
const CARD_CHANCE = 0.85;
/** Edge acts settle for the least bad spot, but not for one worse than this. */
const EDGE_OVERLAP = 0.12;
/** Once scrolling has stopped this long, stop waiting for a better card. */
const IDLE_MS = 1100;

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** True while the first-load preloader still covers the page. */
function preloaderUp() {
  const cover = document.getElementById("site-preloader");
  return Boolean(cover && getComputedStyle(cover).display !== "none");
}

/** The section under the reader's eye, or `null` where he should not appear. */
function currentSection() {
  const eye = window.innerHeight * 0.55;
  const under = Array.from(
    document.querySelectorAll("main section, main [data-buddy], main [data-hero-frames], footer"),
  ).filter((element) => {
    // Review cards have a <footer> too; only the page's own counts.
    if (element.tagName === "FOOTER" && element.closest("main")) return false;
    const box = element.getBoundingClientRect();
    return box.top <= eye && box.bottom > eye;
  });
  if (under.some((el) => el.closest('[data-buddy="hide"], [data-hero-frames]'))) return null;
  // Pages without sections (the 404) still get a visit.
  return under.at(-1) ?? document.body;
}

interface Showing {
  id: number;
  placement: Placement;
  lines: string[];
}

export function PeekingBuddy({ line }: { line?: string }) {
  const pathname = usePathname();
  const [showing, setShowing] = useState<Showing | null>(null);
  const [muted, setMuted] = useState(false);
  const [watching, setWatching] = useState<{ id: number; form: HTMLFormElement } | null>(null);
  const hurry = useRef(false);
  const finished = useRef<() => void>(() => {});
  const stopWatching = useRef<() => void>(() => {});
  const dismissWatcher = useRef<() => void>(() => {});
  /** Times each act has played, so the least seen goes next. */
  const played = useRef(new Map<Act, number>());
  const last = useRef<Act | null>(null);
  const nextId = useRef(0);

  useEffect(() => {
    let section: Element | null = null;
    let visited = false;
    let waitForCard = false;
    let busy: Act | null = null;
    let form: HTMLFormElement | null = null;
    let leaveFormsAlone = false;
    let run = 0;
    let frame = 0;
    let idleTimer = 0;
    let retryTimer = 0;

    const end = () => {
      run++;
      busy = null;
      setShowing(null);
    };

    const start = async (act: Act) => {
      const target = section;
      if (!target) return;
      const id = ++run;
      busy = act;
      hurry.current = false;
      visited = true;

      const loadedOk = await loadAct(act).then(
        () => true,
        () => false,
      );
      if (id !== run) return;
      if (form) {
        // They started typing while the artwork loaded.
        busy = null;
        visited = false;
        return;
      }
      // The page may have scrolled while the artwork loaded.
      const placement = loadedOk ? place(act, target) : null;
      if (!placement || (target !== section && act !== "celebrate")) {
        busy = null;
        visited = false;
        // Offline or blocked artwork should not be retried on every scroll.
        if (loadedOk) retry(300);
        return;
      }
      played.current.set(act, (played.current.get(act) ?? 0) + 1);
      last.current = act;
      setShowing({
        id: ++nextId.current,
        placement,
        lines: line && act !== "celebrate" ? [line] : linesFor(target, pathname, act),
      });
    };

    /** The least-seen act that has a decent spot here, ties broken at random. */
    const choose = (acts: readonly Act[]) => {
      const options = acts
        .filter((act) => act !== last.current)
        .map((act) => ({ act, spot: place(act, section!) }))
        .filter((option) => option.spot !== null)
        .map(({ act, spot }) => ({ act, overlap: spot!.overlap }));
      const clear = options.filter((option) => option.overlap <= EDGE_OVERLAP);
      const pool = clear.length ? clear : options.sort((a, b) => a.overlap - b.overlap).slice(0, 2);
      const count = (act: Act) => played.current.get(act) ?? 0;
      const least = Math.min(...pool.map(({ act }) => count(act)));
      const fresh = pool.filter(({ act }) => count(act) === least);
      // Sitting down, saying hii and running off is his best trick; it goes first.
      if (fresh.some(({ act }) => act === "sit")) return "sit";
      return fresh[Math.floor(Math.random() * fresh.length)]?.act ?? null;
    };

    const check = (idle = false) => {
      frame = 0;
      const now = currentSection();
      if (now !== section) {
        section = now;
        visited = false;
        // A card may scroll into view well after the heading has had its visit.
        waitForCard = now !== null && hasCards(now) && Math.random() < CARD_CHANCE;
        hurry.current = true;
      }
      if (!section || busy || form || (visited && !waitForCard)) return;
      if (preloaderUp()) return retry(200);
      if (reducedMotion()) {
        waitForCard = false;
        return void start("stand");
      }

      const onCard = waitForCard ? choose(CARD_ACTS) : null;
      if (onCard) waitForCard = false;
      const act = onCard ?? (visited || (waitForCard && !idle) ? null : choose(EDGE_ACTS));
      if (act) void start(act);
    };

    const retry = (ms: number) => {
      window.clearTimeout(retryTimer);
      retryTimer = window.setTimeout(check, ms);
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(() => check());
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => check(true), IDLE_MS);
    };

    finished.current = () => {
      end();
      // Someone may have scrolled on while he was busy.
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => check(true), 500);
    };

    /** The form being filled in, if he may watch. */
    const formInUse = () => {
      const field = document.activeElement;
      if (leaveFormsAlone || reducedMotion() || !field?.matches("input, textarea, select")) return null;
      return field.closest<HTMLFormElement>("main form");
    };
    const onFocus = () => {
      if (form) return;
      form = formInUse();
      if (!form) return;
      // If he is in the middle of something, he wraps up first.
      hurry.current = true;
      setWatching({ id: ++nextId.current, form });
    };
    stopWatching.current = () => {
      form = null;
      setWatching(null);
      // They may have come back while he was leaving.
      onFocus();
    };
    dismissWatcher.current = () => {
      leaveFormsAlone = true;
    };

    const onPrepare = () => {
      if (!reducedMotion()) loadAct("celebrate").catch(() => {});
    };
    const onCelebrate = () => {
      if (reducedMotion()) return;
      form = null;
      setWatching(null);
      end();
      section ??= document.body;
      void start("celebrate");
    };

    // A beat for the new route to render before looking for its sections.
    idleTimer = window.setTimeout(() => {
      check();
      idleTimer = window.setTimeout(() => check(true), IDLE_MS);
    }, 400);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    document.addEventListener("focusin", onFocus);
    window.addEventListener(PREPARE_EVENT, onPrepare);
    window.addEventListener(CELEBRATE_EVENT, onCelebrate);
    return () => {
      window.clearTimeout(idleTimer);
      window.clearTimeout(retryTimer);
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      document.removeEventListener("focusin", onFocus);
      window.removeEventListener(PREPARE_EVENT, onPrepare);
      window.removeEventListener(CELEBRATE_EVENT, onCelebrate);
      setWatching(null);
      end();
    };
  }, [pathname, line]);

  if (!showing) {
    return watching ? (
      <FormWatcher
        key={watching.id}
        form={watching.form}
        onDismiss={() => dismissWatcher.current()}
        onDone={() => stopWatching.current()}
      />
    ) : null;
  }
  return (
    <Scene
      key={showing.id}
      placement={showing.placement}
      lines={showing.lines}
      muted={muted}
      hurry={hurry}
      onMute={() => setMuted(true)}
      onPoke={() => setMuted(false)}
      onDone={() => finished.current()}
    />
  );
}
