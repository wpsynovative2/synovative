import { ArrowRight } from "lucide-react";
import { portfolioCopy, site } from "@/content/site";
import { projectCategories, studioReel } from "@/content/projects";
import { fetchProjects } from "@/lib/data";
import { buildMetadata } from "@/lib/seo/metadata";
import { breadcrumbSchema } from "@/lib/seo/schema";
import {
  Container,
  SectionHeading,
  Sheet,
  StickyNote,
  Tape,
} from "@/components/paper/primitives";
import { PaperSection } from "@/components/paper/torn-edge";
import { Reveal } from "@/components/paper/reveal";
import { PageHero } from "@/components/sections/page-hero";
import { ProjectCard } from "@/components/sections/project-card";
import { MediaCarousel } from "@/components/sections/media-carousel";
import { ContactBlock } from "@/components/sections/contact-block";
import { JsonLd } from "@/components/seo/json-ld";
import { ButtonLink } from "@/components/ui/button";
import { WebsiteCard } from "@/components/sections/website-card";

export const metadata = buildMetadata({
  title: "Portfolio",
  description:
    "Launch campaigns, social series, brand identities, property films and websites delivered by Synovative for real-estate developers across Mumbai.",
  path: "/portfolio",
  keywords: [
    "marketing agency portfolio",
    "real estate campaign case studies",
    "branding portfolio",
    "property video portfolio",
  ],
});

export default async function PortfolioPage() {
  const projects = await fetchProjects();

  // Group once, then render a band per non-empty category.
  const grouped = projectCategories
    .map((category) => ({
      ...category,
      items: projects.filter((project) => project.category === category.slug),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <>
      <JsonLd
        schema={breadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "Portfolio", path: "/portfolio" },
        ])}
      />

      <PageHero
        eyebrow={portfolioCopy.eyebrow}
        watermark="Portfolio"
        title={portfolioCopy.title}
        description={portfolioCopy.intro}
      >
        {/* In-page jumps double as a category filter without any client JS. */}
        {grouped.map((group) => (
          <ButtonLink
            key={group.slug}
            href={`#${group.slug}`}
            variant="paper"
            size="sm"
          >
            {group.label}
          </ButtonLink>
        ))}
      </PageHero>

      {grouped.map((group, groupIndex) => (
        <PaperSection
          key={group.slug}
          id={group.slug}
          tone={groupIndex % 2 === 0 ? "paper" : "tint"}
          tearTop={groupIndex % 2 === 0 ? undefined : "var(--paper)"}
          tearBottom={groupIndex % 2 === 0 ? undefined : "var(--paper)"}
        >
          <Container className="scroll-mt-28 py-20 sm:py-24">
            <SectionHeading
              eyebrow={`${group.items.length} project${group.items.length === 1 ? "" : "s"}`}
              watermark={group.label.split(" ").pop()}
              title={group.label}
              className="mb-12"
            />

            <ul className="grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
              {group.items.map((project, index) => (
                <Reveal as="li" key={project.id} delay={(index % 3) * 90}>
                  {project.category === "featured-websites" &&
                  project.externalUrl ? (
                    <WebsiteCard
                      project={{ ...project, externalUrl: project.externalUrl }}
                    />
                  ) : (
                    <ProjectCard
                      project={project}
                      aspect={group.slug === "films" ? "reel" : "portrait"}
                      priority={groupIndex === 0 && index < 3}
                    />
                  )}
                </Reveal>
              ))}
            </ul>
          </Container>
        </PaperSection>
      ))}

      {/* About, brief */}
      <PaperSection tone="paper">
        <Container className="py-24 sm:py-28">
          <div className="grid gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-16">
            <div>
              <SectionHeading
                eyebrow={portfolioCopy.team.eyebrow}
                watermark="Studio"
                title={portfolioCopy.team.title}
                description={portfolioCopy.team.description}
              />
              <div className="mt-8 flex flex-wrap gap-3">
                <ButtonLink href="/about" variant="outline">
                  Meet Synovative
                  <ArrowRight className="h-4 w-4" />
                </ButtonLink>
                <ButtonLink href="/services" variant="ghost">
                  What We Do
                </ButtonLink>
              </div>
            </div>

            <ul className="grid grid-cols-2 gap-4 sm:gap-5">
              {site.stats.map((stat) => (
                <li key={stat.label}>
                  <Sheet
                    tiltSeed={`pf-${stat.label}`}
                    maxTilt={2.4}
                    className="px-5 py-7 text-center"
                  >
                    <p className="font-display text-3xl font-bold text-brand sm:text-4xl">
                      {stat.value}
                    </p>
                    <p className="mt-1.5 text-xs leading-tight text-ink-soft">
                      {stat.label}
                    </p>
                  </Sheet>
                </li>
              ))}
            </ul>
          </div>
        </Container>
      </PaperSection>

      {/* The studio, on camera: the agency's own reel */}
      <PaperSection tone="sunken" tearTop="var(--paper)">
        <Container className="py-24 sm:py-28">
          <div className="grid items-center gap-14 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
            <Reveal className="relative mx-auto w-full max-w-[19rem] sm:max-w-xs">
              <Tape
                className="-top-3 left-1/2 z-20 h-6 w-24 -translate-x-1/2"
                rotate={-5}
              />
              <Sheet tiltSeed="studio-reel" maxTilt={2.2} className="p-2.5">
                <MediaCarousel
                  media={[studioReel]}
                  title="Synovative brand reel"
                  aspect="reel"
                  sizes="(max-width: 640px) 80vw, 320px"
                  className="rounded-md"
                />
                <p className="px-1 pt-3 pb-1 text-center font-hand text-lg text-ink-soft">
                  Sound on for this one
                </p>
              </Sheet>
            </Reveal>

            <div>
              <SectionHeading
                eyebrow="Come in"
                watermark="Reel"
                title="Synovative, in forty seconds"
                description="Strategy, design, film and development all happen within about twenty metres of each other. That is the whole trick, and this is the short version of it, told by the people who do the work."
              />

              <StickyNote
                tone="accent"
                tiltSeed="office-note"
                className="mt-10 max-w-md"
              >
                <p className="font-hand text-xl leading-snug">
                  Want to see it in person? The kettle is always on — drop us a
                  line and come by.
                </p>
              </StickyNote>
            </div>
          </div>
        </Container>
      </PaperSection>

      <ContactBlock
        tone="tint"
        tearTop="var(--paper-sunken)"
        heading="Yours could be next on this page."
        description="Tell us what you're launching and we'll show you the closest thing we've done to it."
      />
    </>
  );
}
