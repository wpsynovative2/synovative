import type { CSSProperties } from "react";
import { ArrowUpRight } from "lucide-react";
import { cn, seededTilt } from "@/lib/utils";
import { Tape } from "@/components/paper/primitives";
import type { Project } from "@/types";

/**
 * A website as a taped-down print: a browser window holding the full-page
 * capture of the live site. On hover (or keyboard focus) the capture scrolls
 * from top to bottom inside the window, then snaps back when you leave.
 *
 * `project.image` is the full-page screenshot and `project.externalUrl` the
 * live site. No client JS: the scroll is a CSS transition.
 *
 * How the scroll works without measuring anything: moving the image from
 * `top: 0` to `top: 100%` puts its top edge at the frame's bottom, and
 * `translateY(-100%)` pulls it back up by its own height. The net travel is
 * frameHeight - imageHeight, so the page always ends bottom-aligned, however
 * tall it is.
 */
export function WebsiteCard({
  project,
  className,
}: {
  project: Project & { externalUrl: string };
  className?: string;
}) {
  const tilt = seededTilt(project.id, 1.8);
  const host = new URL(project.externalUrl).host;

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
        {/* Browser chrome */}
        <div
          aria-hidden="true"
          className="flex items-center gap-1.5 border-b border-ink/10 bg-paper-sunken px-3 py-2"
        >
          <span className="h-2 w-2 rounded-full bg-ink/20" />
          <span className="h-2 w-2 rounded-full bg-ink/20" />
          <span className="h-2 w-2 rounded-full bg-ink/20" />
          <span className="ml-2 truncate text-[0.65rem] text-ink-faint">{host}</span>
        </div>

        {/* The window onto the full-page capture */}
        <div className="relative aspect-[16/10] overflow-hidden bg-paper-sunken">
          {/* Plain <img>: the capture is very tall and its height is not known up front. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={project.image}
            alt={`${project.title}: full-page view of ${host}`}
            loading="lazy"
            decoding="async"
            className={cn(
              "absolute top-0 left-0 block h-auto w-full",
              // Quick return to the top…
              "transition-[top,translate] duration-700 ease-out",
              // …slow, even scroll to the bottom.
              "group-hover:top-full group-hover:-translate-y-full group-hover:duration-[8000ms] group-hover:ease-linear",
              "group-focus-within:top-full group-focus-within:-translate-y-full group-focus-within:duration-[8000ms] group-focus-within:ease-linear",
              "motion-reduce:transition-none motion-reduce:group-hover:top-0 motion-reduce:group-hover:translate-y-0",
            )}
          />
        </div>

        <div className="relative p-5">
          <p className="font-display text-[0.7rem] font-semibold tracking-[0.16em] text-ink-faint uppercase">
            {project.client} · {project.year}
          </p>
          <h3 className="mt-1.5 font-display text-lg leading-snug font-semibold text-ink">
            <a
              href={project.externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="after:absolute after:inset-0 after:content-['']"
            >
              {project.title}
              <ArrowUpRight className="ml-1 inline h-4 w-4 align-[-2px]" />
            </a>
          </h3>
        </div>
      </div>
    </article>
  );
}
