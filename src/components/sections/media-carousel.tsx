"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Play } from "lucide-react";
import { mediaUrl } from "@/lib/media";
import { cn } from "@/lib/utils";
import type { ProjectMedia } from "@/types";
import { MediaLightbox, useAnyLightboxOpen } from "./media-lightbox";

const ASPECT = {
  /** 4:5, the shape of the campaign creatives, so they show uncropped. */
  portrait: "aspect-[4/5]",
  /** 9:16, for reels and films. */
  reel: "aspect-[9/16]",
} as const;

export type MediaAspect = keyof typeof ASPECT;

/** How long each slide shows while a mouse rests on the carousel. */
const HOVER_ADVANCE_MS = 3000;

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * A project's slides inside its card.
 *
 * Swiping is native scroll-snap, so touch and trackpads behave exactly as the
 * platform does; the arrows and dots only drive `scrollTo`. Films play a short
 * muted preview while the card is on screen and their slide is showing, and
 * nothing is downloaded for them until then. Any slide opens the lightbox,
 * which is where a film plays with sound.
 */
export function MediaCarousel({
  media,
  title,
  aspect = "portrait",
  sizes,
  priority = false,
  className,
  children,
}: {
  media: ProjectMedia[];
  /** The project title: the carousel's label and the fallback alt text. */
  title: string;
  aspect?: MediaAspect;
  sizes: string;
  /** Load the first slide eagerly, for cards above the fold. */
  priority?: boolean;
  className?: string;
  /** Overlays such as the category badge, drawn above the slides. */
  children?: ReactNode;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);
  const [index, setIndex] = useState(0);
  const [openAt, setOpenAt] = useState<number | null>(null);
  const [inView, setInView] = useState(false);
  const [playing, setPlaying] = useState<ReadonlySet<number>>(() => new Set());
  const [hovered, setHovered] = useState(false);
  const lightboxOpen = useAnyLightboxOpen();

  const count = media.length;
  const hasVideo = media.some((item) => item.type === "video");

  const goTo = useCallback(
    (target: number) => {
      const track = trackRef.current;
      if (!track) return;
      const next = (target + count) % count;
      track.scrollTo({
        left: next * track.clientWidth,
        behavior: prefersReducedMotion() ? "auto" : "smooth",
      });
    },
    [count],
  );

  // Track which slide is showing from the scroll position, so swipes, arrows,
  // dots and keyboard scrolling all agree.
  const onScroll = useCallback(() => {
    const track = trackRef.current;
    if (!track || track.clientWidth === 0) return;
    const next = Math.round(track.scrollLeft / track.clientWidth);
    setIndex((current) => (current === next ? current : next));
  }, []);

  // Only cards with films need to know whether they are on screen.
  useEffect(() => {
    const root = rootRef.current;
    if (!hasVideo || !root) return;
    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { threshold: 0.35 },
    );
    observer.observe(root);
    return () => observer.disconnect();
  }, [hasVideo]);

  // Play the visible film's preview; pause every other one. All previews on
  // the page stop while any lightbox is open, so its film plays alone.
  useEffect(() => {
    if (!hasVideo) return;
    const reduced = prefersReducedMotion();
    videoRefs.current.forEach((video, slide) => {
      if (!video) return;
      if (inView && slide === index && !lightboxOpen && !reduced) {
        video.play().catch(() => {
          // Autoplay refused (data saver, low-power mode): the poster stays.
        });
      } else {
        video.pause();
      }
    });
  }, [hasVideo, inView, index, lightboxOpen]);

  // Mouse hover only: a tap on a touch screen also fires pointerenter, and the
  // slides shouldn't start running under a finger. Native listeners rather
  // than React's, which treat the lightbox portal as inside the carousel.
  useEffect(() => {
    const root = rootRef.current;
    if (!root || count < 2) return;
    const enter = (event: PointerEvent) => {
      if (event.pointerType === "mouse") setHovered(true);
    };
    const leave = () => setHovered(false);
    root.addEventListener("pointerenter", enter);
    root.addEventListener("pointerleave", leave);
    return () => {
      root.removeEventListener("pointerenter", enter);
      root.removeEventListener("pointerleave", leave);
    };
  }, [count]);

  // While hovered, advance one slide every few seconds, wrapping at the end.
  // Keyed on `index`, so an arrow, dot or swipe restarts the count.
  useEffect(() => {
    if (!hovered || count < 2 || openAt !== null || lightboxOpen) return;
    if (prefersReducedMotion()) return;
    const timer = window.setTimeout(() => goTo(index + 1), HOVER_ADVANCE_MS);
    return () => window.clearTimeout(timer);
  }, [hovered, count, openAt, lightboxOpen, index, goTo]);

  const markPlaying = (slide: number) =>
    setPlaying((current) => (current.has(slide) ? current : new Set(current).add(slide)));

  return (
    <div
      ref={rootRef}
      role="region"
      aria-roledescription="carousel"
      aria-label={title}
      onKeyDown={(event) => {
        // Keys pressed in the lightbox bubble here through the portal.
        if (count < 2 || openAt !== null) return;
        if (event.key === "ArrowRight") {
          event.preventDefault();
          goTo(index + 1);
        } else if (event.key === "ArrowLeft") {
          event.preventDefault();
          goTo(index - 1);
        }
      }}
      className={cn(
        "group/carousel relative overflow-hidden bg-paper-sunken",
        ASPECT[aspect],
        className,
      )}
    >
      {/*
        Lenis would swallow sideways trackpad swipes; let the track have them.
        But Lenis's stylesheet also gives every `data-lenis-prevent-*` element
        `overscroll-behavior: contain` on BOTH axes, which traps a vertical
        swipe that starts on the track and stops the page scrolling on phones.
        Only sideways overscroll is contained here. Inline, because Lenis's
        CSS is unlayered and beats any Tailwind utility.
      */}
      <div
        ref={trackRef}
        onScroll={onScroll}
        data-lenis-prevent-horizontal
        style={{ overscrollBehaviorX: "contain", overscrollBehaviorY: "auto" }}
        className="no-scrollbar flex h-full snap-x snap-mandatory overflow-x-auto"
      >
        {media.map((item, slide) => {
          const alt = item.alt ?? title;
          const isActive = slide === index;
          const eager = priority && slide === 0;
          const letterbox = item.type === "video" ? aspect !== "reel" : item.fit === "contain";
          const still = item.type === "video" ? item.poster : item.src;

          return (
            <div
              key={`${item.src}-${slide}`}
              role="group"
              aria-roledescription="slide"
              aria-label={`${slide + 1} of ${count}`}
              className="relative h-full w-full shrink-0 snap-center snap-always"
            >
              {/* Art that is not the frame's shape sits on a blur of itself. */}
              {letterbox && (
                <Image
                  src={mediaUrl(still)}
                  alt=""
                  aria-hidden="true"
                  fill
                  sizes="64px"
                  className="scale-125 object-cover opacity-70 blur-2xl"
                />
              )}

              {item.type === "image" ? (
                <Image
                  src={mediaUrl(item.src)}
                  alt={alt}
                  fill
                  sizes={sizes}
                  loading={eager ? "eager" : "lazy"}
                  fetchPriority={eager ? "high" : "auto"}
                  className={cn(
                    "transition-transform duration-500 group-hover:scale-[1.04]",
                    letterbox ? "object-contain" : "object-cover",
                  )}
                />
              ) : (
                <>
                  <Image
                    src={mediaUrl(item.poster)}
                    alt={alt}
                    fill
                    sizes={sizes}
                    loading={eager ? "eager" : "lazy"}
                    fetchPriority={eager ? "high" : "auto"}
                    className={letterbox ? "object-contain" : "object-cover"}
                  />
                  {/* Nothing is fetched until play(): preload none, no autoplay. */}
                  <video
                    ref={(node) => {
                      videoRefs.current[slide] = node;
                    }}
                    src={mediaUrl(item.preview ?? item.src)}
                    muted
                    loop
                    playsInline
                    preload="none"
                    aria-hidden="true"
                    tabIndex={-1}
                    onPlaying={() => markPlaying(slide)}
                    className={cn(
                      "absolute inset-0 h-full w-full transition-opacity duration-500",
                      letterbox ? "object-contain" : "object-cover",
                      playing.has(slide) ? "opacity-100" : "opacity-0",
                    )}
                  />
                </>
              )}

              <button
                type="button"
                onClick={() => setOpenAt(slide)}
                tabIndex={isActive ? 0 : -1}
                aria-label={
                  item.type === "video" ? `Play with sound: ${alt}` : `View full size: ${alt}`
                }
                className="absolute inset-0 z-[1] cursor-zoom-in focus-visible:outline-3 focus-visible:-outline-offset-4 focus-visible:outline-accent data-[video=true]:cursor-pointer"
                data-video={item.type === "video"}
              >
                {item.type === "video" && (
                  <span className="absolute inset-0 flex items-center justify-center">
                    <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/90 text-brand shadow-lift-md transition-transform duration-300 group-hover/carousel:scale-110">
                      <Play className="ml-0.5 h-5 w-5 fill-current" />
                    </span>
                  </span>
                )}
              </button>
            </div>
          );
        })}
      </div>

      {children}

      {count > 1 && (
        <>
          {(
            [
              ["Previous", -1, "left-2.5", ChevronLeft],
              ["Next", 1, "right-2.5", ChevronRight],
            ] as const
          ).map(([label, delta, side, Icon]) => (
            <button
              key={label}
              type="button"
              onClick={() => goTo(index + delta)}
              aria-label={`${label} slide`}
              className={cn(
                "absolute top-1/2 z-[2] flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-paper-raised/90 text-ink shadow-lift-md transition-all duration-200 hover:bg-paper-raised hover:text-brand focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-accent",
                // Mice see the arrows on hover; touch screens always do.
                "pointer-fine:opacity-0 pointer-fine:group-hover/carousel:opacity-100",
                side,
              )}
            >
              <Icon className="h-4.5 w-4.5" />
            </button>
          ))}

          <div className="absolute inset-x-0 bottom-3 z-[2] flex justify-center">
            <div className="flex items-center gap-1.5 rounded-full bg-[#2a2135]/45 px-2.5 py-1.5 backdrop-blur-sm">
              {media.map((item, slide) => (
                <button
                  key={`${item.src}-dot-${slide}`}
                  type="button"
                  onClick={() => goTo(slide)}
                  aria-label={`Show slide ${slide + 1} of ${count}`}
                  aria-current={slide === index ? "true" : undefined}
                  className={cn(
                    "h-1.5 rounded-full transition-all duration-300",
                    slide === index ? "w-4 bg-white" : "w-1.5 bg-white/55 hover:bg-white/80",
                  )}
                />
              ))}
            </div>
          </div>
        </>
      )}

      {openAt !== null && (
        <MediaLightbox
          media={media}
          title={title}
          startIndex={openAt}
          onClose={() => setOpenAt(null)}
        />
      )}
    </div>
  );
}
