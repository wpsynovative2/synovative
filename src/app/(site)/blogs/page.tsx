import { blogsCopy } from "@/content/site";
import { fetchPosts } from "@/lib/data";
import { buildMetadata } from "@/lib/seo/metadata";
import { breadcrumbSchema } from "@/lib/seo/schema";
import { Container, SectionHeading } from "@/components/paper/primitives";
import { PaperSection } from "@/components/paper/torn-edge";
import { Reveal } from "@/components/paper/reveal";
import { PageHero } from "@/components/sections/page-hero";
import { BlogCard } from "@/components/sections/blog-card";
import { CtaBand } from "@/components/sections/cta-band";
import { JsonLd } from "@/components/seo/json-ld";

/** Pick up posts published in Supabase within five minutes, without a redeploy. */
export const revalidate = 300;

export const metadata = buildMetadata({
  title: "Blog",
  description:
    "Practical notes from the Synovative studio on performance marketing, branding, content strategy, property film and web performance.",
  path: "/blogs",
  keywords: [
    "digital marketing blog",
    "performance marketing tips",
    "branding advice",
    "real estate marketing blog",
  ],
});

export default async function BlogsPage() {
  const posts = await fetchPosts();
  const [lead, ...rest] = posts;

  return (
    <>
      <JsonLd
        schema={breadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "Blogs", path: "/blogs" },
        ])}
      />

      <PageHero
        eyebrow={blogsCopy.eyebrow}
        watermark="Journal"
        title={blogsCopy.title}
        description={blogsCopy.intro}
      />

      <PaperSection tone="paper">
        <Container className="py-20 sm:py-24">
          {posts.length === 0 ? (
            <p className="py-16 text-center text-ink-soft">
              Nothing published yet — the first post is on its way.
            </p>
          ) : (
            <>
              {lead && (
                <Reveal className="mb-12">
                  <BlogCard post={lead} featured />
                </Reveal>
              )}

              {rest.length > 0 && (
                <>
                  <SectionHeading
                    eyebrow={`${rest.length} more post${rest.length === 1 ? "" : "s"}`}
                    title="Everything else"
                    className="mb-10"
                  />
                  <ul className="grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
                    {rest.map((post, index) => (
                      <Reveal as="li" key={post.id} delay={(index % 3) * 90}>
                        <BlogCard post={post} />
                      </Reveal>
                    ))}
                  </ul>
                </>
              )}
            </>
          )}
        </Container>
      </PaperSection>

      <CtaBand
        tearTop="var(--paper)"
        eyebrow={blogsCopy.cta.eyebrow}
        heading={blogsCopy.cta.heading}
        body={blogsCopy.cta.body}
        label={blogsCopy.cta.label}
      />
    </>
  );
}
