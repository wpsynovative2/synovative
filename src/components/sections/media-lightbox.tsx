// No "use client": this is only rendered by `MediaCarousel`, which is already
// a client boundary, and it takes an `onClose` callback that could not cross one.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { cloudinaryUrl, cloudinaryVideoUrl } from "@/lib/cloudinary";
import { getLenis } from "@/components/providers/smooth-scroll";
import type { ProjectMedia } from "@/types";

/*
 * Whether any lightbox is open, page-wide, so every card's preview can pause
 * while a film plays with sound, not just the card that opened it.
 */
let openCount = 0;
const listeners = new Set<() => void>();

function setLightboxOpen(open: boolean) {
  openCount += open ? 1 : -1;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useAnyLightboxOpen() {
  return useSyncExternalStore(
    subscribe,
    () => openCount > 0,
    () => false,
  );
}

/**
 * Full-screen viewer for a project's slides: creatives at full size, films
 * with sound and native controls.
 *
 * Built on a modal `<dialog>`, so focus is trapped, Escape closes it and the
 * page behind is inert without any of that being re-implemented here. It is
 * portalled to `<body>` because project cards are rotated, and a transformed
 * ancestor would otherwise become the containing block for its fixed layout.
 */
export function MediaLightbox({
  media,
  title,
  startIndex,
  onClose,
}: {
  media: ProjectMedia[];
  title: string;
  startIndex: number;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const touchX = useRef<number | null>(null);
  const [index, setIndex] = useState(startIndex);
  const count = media.length;
  const item = media[index];

  const step = useCallback(
    (delta: number) => setIndex((current) => (current + delta + count) % count),
    [count],
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    setLightboxOpen(true);

    // Hold the page still underneath: Lenis for wheel/trackpad, overflow for
    // everything else (and for reduced-motion visitors, who have no Lenis).
    const lenis = getLenis();
    lenis?.stop();
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = "hidden";

    return () => {
      setLightboxOpen(false);
      root.style.overflow = previousOverflow;
      lenis?.start();
      if (dialog.open) dialog.close();
    };
  }, []);

  const caption = item.alt ?? title;

  // Every way out goes through the dialog's own close(), so the browser
  // restores focus to the slide that opened it before React unmounts us.
  const close = () => dialogRef.current?.close();

  return createPortal(
    <dialog
      ref={dialogRef}
      aria-label={`${title}: ${index + 1} of ${count}`}
      data-lenis-prevent
      onClose={onClose}
      onClick={(event) => {
        // A click on the dialog itself, not its content, is a click on the dim.
        if (event.target === event.currentTarget) close();
      }}
      onKeyDown={(event) => {
        if (count < 2) return;
        if (event.key === "ArrowRight") step(1);
        if (event.key === "ArrowLeft") step(-1);
      }}
      onTouchStart={(event) => {
        touchX.current = event.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(event) => {
        const start = touchX.current;
        const end = event.changedTouches[0]?.clientX;
        touchX.current = null;
        if (start == null || end == null || count < 2) return;
        if (Math.abs(end - start) > 50) step(end < start ? 1 : -1);
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-dvw max-w-none flex-col items-center justify-center gap-4 overscroll-contain bg-transparent p-4 text-white backdrop:bg-[#120e18]/90 backdrop:backdrop-blur-sm open:flex sm:p-8"
    >
      <button
        type="button"
        onClick={close}
        aria-label="Close"
        className="absolute top-4 right-4 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-accent"
      >
        <X className="h-5 w-5" />
      </button>

      <div className="relative h-[78dvh] w-full max-w-5xl">
        {item.type === "image" ? (
          <Image
            key={item.src}
            src={cloudinaryUrl(item.src, { width: 1600, crop: "limit" })}
            alt={caption}
            fill
            sizes="(max-width: 1024px) 100vw, 1024px"
            className="object-contain"
          />
        ) : (
          <video
            key={item.src}
            src={cloudinaryVideoUrl(item.src)}
            poster={cloudinaryUrl(item.poster, { width: 720, crop: "limit" })}
            controls
            autoPlay
            playsInline
            aria-label={caption}
            className="h-full w-full object-contain"
          />
        )}
      </div>

      <div className="flex w-full max-w-5xl items-center justify-between gap-4">
        <p className="min-w-0 text-sm leading-snug text-white/80">
          <span className="block font-display font-semibold text-white">{title}</span>
          {item.alt && <span className="line-clamp-2">{item.alt}</span>}
        </p>

        {count > 1 && (
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => step(-1)}
              aria-label="Previous"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-accent"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <span className="min-w-12 text-center font-display text-sm tabular-nums" aria-live="polite">
              {index + 1} / {count}
            </span>
            <button
              type="button"
              onClick={() => step(1)}
              aria-label="Next"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-accent"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        )}
      </div>
    </dialog>,
    document.body,
  );
}
