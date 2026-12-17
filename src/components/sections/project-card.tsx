import type { CSSProperties } from "react";
import Link from "next/link";
import { ArrowUpRight, Play } from "lucide-react";
import { categoryLabels, projectMedia } from "@/content/projects";
import { cn, seededTilt } from "@/lib/utils";
import { Tape } from "@/components/paper/primitives";
import { MediaCarousel, type MediaAspect } from "@/components/sections/media-carousel";
import type { Project } from "@/types";

/**
 * A portfolio project as a taped-down print: a photo on paper stock, tilted a
 * degree or two, with a strip of tape at the top corner. The tilt is derived
 * from the project id so it is stable between server and client renders.
 *
 * On touch screens the card lies flat. Chrome maps a swipe into the
 * coordinates of the element under the finger, so inside a tilted card a
 * straight-up swipe picks up a sideways component. The carousel catches that,
 * turns the swipe into a slide change and the page never scrolls. Even 0.3°
 * is enough, so there is no small-tilt compromise.
 *
 * The photo is a carousel of the project's creatives (or films); any slide
 * opens it full size. Only the caption links anywhere, so the carousel's own
 * controls are never under a click target.
 */
export function ProjectCard({
  project,
  priority = false,
  aspect = "portrait",
  className,
}: {
  project: Project;
  priority?: boolean;
  /** `reel` (9:16) for grids made only of films; `portrait` (4:5) otherwise. */
  aspect?: MediaAspect;
  className?: string;
}) {
  const tilt = seededTilt(project.id, 1.8);
  const href = project.externalUrl ?? `/portfolio#${project.slug}`;
  const isExternal = Boolean(project.externalUrl);
  const media = projectMedia(project);
  // Legacy records carry a YouTube id instead of a self-hosted film.
  const isYouTubeOnly = Boolean(project.youtubeId) && media.every((item) => item.type === "image");

  return (
    <article
      id={project.slug}
      className={cn(
        "group relative scroll-mt-32 rotate-(--tilt) any-pointer-coarse:rotate-none",
        className,
      )}
      style={{ "--tilt": `${tilt.toFixed(2)}deg` } as CSSProperties}
    >
      <Tape
        className="-top-3 left-6 z-20 h-6 w-20"
        rotate={tilt > 0 ? -6 : 5}
        tone={project.featured ? "accent" : "brand"}
      />

      <div className="sheet paper-grain h-full overflow-hidden transition-all duration-300 group-hover:-translate-y-1.5 group-hover:shadow-lift-lg">
        <MediaCarousel
          media={media}
          title={`${project.title} — ${project.client}`}
          aspect={aspect}
          priority={priority}
          sizes="(max-width: 640px) 90vw, (max-width: 1024px) 45vw, 30vw"
        >
          {isYouTubeOnly && (
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/90 text-brand shadow-lift-md transition-transform duration-300 group-hover:scale-110">
                <Play className="ml-0.5 h-5 w-5 fill-current" />
              </span>
            </span>
          )}

          {/* Reel cards only appear in all-film grids, where the badge would
              repeat the heading and cover the client logo every reel puts there. */}
          {aspect !== "reel" && (
            <span className="pointer-events-none absolute top-3 right-3 z-[2] rounded-full bg-paper-raised/95 px-3 py-1 font-display text-[0.65rem] font-semibold tracking-[0.14em] text-brand uppercase">
              {categoryLabels[project.category] ?? project.category}
            </span>
          )}
        </MediaCarousel>

        <div className="relative p-5">
          <p className="font-display text-[0.7rem] font-semibold tracking-[0.16em] text-ink-faint uppercase">
            {project.client} · {project.year}
          </p>
          <h3 className="mt-1.5 font-display text-lg leading-snug font-semibold text-ink">
            <Link
              href={href}
              {...(isExternal ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              className="after:absolute after:inset-0 after:content-['']"
            >
              {project.title}
              {isExternal && <ArrowUpRight className="ml-1 inline h-4 w-4 align-[-2px]" />}
            </Link>
          </h3>
        </div>
      </div>
    </article>
  );
}
