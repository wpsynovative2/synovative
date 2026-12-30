import type { Project, ProjectCategory, ProjectMedia } from "@/types";

/** Category labels and ordering for the portfolio filter bar. */
export const projectCategories: { slug: ProjectCategory; label: string }[] = [
  { slug: "featured-videos", label: "Campaigns" },
  { slug: "featured-posts", label: "Digital" },
  { slug: "films", label: "Films & Reels" },
  { slug: "branding", label: "Branding" },
  { slug: "featured-websites", label: "Websites" },
  { slug: "other-projects", label: "Other Work" },
];

export const categoryLabels = Object.fromEntries(
  projectCategories.map((c) => [c.slug, c.label]),
) as Record<ProjectCategory, string>;

/* -------------------------------------------------------------------------- */
/* Media helpers                                                              */
/* -------------------------------------------------------------------------- */

/** Creatives live in `public/media/work/<slug>/01.webp`, `02.webp`, … */
const WORK = "/media/work";
/** Films live in `public/media/films/<slug>/<name>.mp4` with a poster and preview. */
const FILMS = "/media/films";

/** Numbered creatives for one project, one alt text per slide, in order. */
function creatives(
  slug: string,
  alts: string[],
  fit?: "cover" | "contain",
): ProjectMedia[] {
  return alts.map((alt, index) => ({
    type: "image",
    src: `${WORK}/${slug}/${String(index + 1).padStart(2, "0")}.webp`,
    alt,
    ...(fit ? { fit } : {}),
  }));
}

function film(slug: string, name: string, alt: string): ProjectMedia {
  const base = `${FILMS}/${slug}/${name}`;
  return {
    type: "video",
    src: `${base}.mp4`,
    preview: `${base}-preview.mp4`,
    poster: `${base}.webp`,
    alt,
  };
}

/** The slides a card should show: its gallery, or the cover alone. */
export function projectMedia(project: Project): ProjectMedia[] {
  if (project.media && project.media.length > 0) return project.media;
  return [{ type: "image", src: project.image }];
}

/** The still that represents a project: the cover, or a film's poster. */
function cover(media: ProjectMedia[]): string {
  const first = media[0];
  return first.type === "video" ? first.poster : first.src;
}

/** Builds a project whose cover is its first slide, so the two never drift. */
function withMedia(
  project: Omit<Project, "image"> & { media: ProjectMedia[] },
): Project {
  return { ...project, image: cover(project.media) };
}

/** A live site: `image` is the full-page capture in public/media/websites/<slug>.webp */
function website(
  slug: string,
  url: string,
  title: string,
  client: string,
  summary: string,
): Project {
  return {
    id: `p-${slug}-site`,
    slug: `${slug}-website`,
    title,
    client,
    category: "featured-websites",
    services: ["website-app-development"],
    summary,
    image: `/media/websites/${slug}.webp`,
    externalUrl: url,
    featured: false,
    year: 2026,
  };
}

/** The agency's own reel, shown in the studio section of the portfolio page. */
export const studioReel = film(
  "synovative",
  "brand-reel",
  "Synovative's brand reel: a host walks through a show flat explaining how the agency takes real-estate projects from brief to sold out",
);

/* -------------------------------------------------------------------------- */
/* Projects                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * The portfolio, in display order within each category. This file is the
 * source of truth for projects, and media paths point at `public/media`.
 */
export const projects: Project[] = [
  /* ------------------------------ Campaigns ------------------------------ */
  withMedia({
    id: "p-codename-acacia",
    slug: "codename-acacia",
    title: "Codename Acacia — Homes & Offices",
    client: "Rajlaxmi Park",
    category: "featured-videos",
    services: ["social-media-marketing", "branding", "performance-marketing"],
    summary:
      "A campaign for Codename Acacia, Saphale (W), selling 1BHK homes and offices side by side: one tower, served up as a flying carpet, a golden key and a members' card.",
    media: creatives("codename-acacia", [
      "Jahan rehna ek choice lage, compromise nahi: a family flying over the city on a carpet",
      "Har umar ke liye khushiyon ka khazana: two children on a golden key swing",
      "Pehla ghar hai, first class decision lo: the tower served under a golden cloche",
      "Aapka business kiraye par kyun chale? The tower resting on a golden key",
      "Aapki success ka apna workspace: a hand presenting the Codename Acacia card",
    ]),
    featured: true,
    year: 2026,
  }),
  withMedia({
    id: "p-viva-anant",
    slug: "viva-anant-home-for-every-you",
    title: "Viva Anant — Home For Every You",
    client: "Viva Group",
    category: "featured-videos",
    services: ["social-media-marketing", "branding"],
    summary:
      "From a Coming Soon teaser to launch for Viva Anant, Virar (W): every post asks what a buyer is waiting for, and answers it in purple and gold.",
    media: creatives("viva-anant-home-for-every-you", [
      "Waiting for the right time to buy a home? This could be it: a family walking in through the front door",
      "Believe a home begins with trust? So do we: a family framed by a brick wall as the last brick goes in",
      "Dreaming of more room to live? We've got you: a spacious bedroom at sunset",
      "Love having your own little corner? Imagine this: a couple on their deck balcony",
      "Coming soon, a world of spacious living: the tower under a purple silk cover",
      "Coming soon, a premium lifestyle: a woman beside a balcony view at dusk",
      "Coming soon, Virar: a location pin beside the city's glowing roads",
    ]),
    featured: true,
    year: 2026,
  }),
  withMedia({
    id: "p-pragati-path",
    slug: "pragati-path",
    title: "Pragati Path — Every Step Forward",
    client: "Mahalaxmi Homemakers",
    category: "featured-videos",
    services: ["social-media-marketing", "branding"],
    summary:
      "Codename Pragati Path for Mahalaxmi Homemakers, Naigaon (E): one footprint, followed from a baby's first steps to the jogging track.",
    media: creatives("pragati-path", [
      "Naigaon ke Pragati Path par bana aapka secured future: the towers standing in a green footprint",
      "Pragati ka khel, smart moves ke saath: a chess knight stepping forward for indoor games",
      "Har subah ek healthy step forward: a runner on the jogging track",
      "Yeh sirf floor nahi, aapki pragati ka pehla path hai: a baby's first steps on a parent's feet",
    ]),
    featured: true,
    year: 2026,
  }),
  withMedia({
    id: "p-blossom-ka-mausam",
    slug: "blossom-ka-mausam",
    title: "Blossom Ka Mausam",
    client: "Mahalaxmi Homemakers",
    category: "featured-videos",
    services: ["social-media-marketing", "branding", "performance-marketing"],
    summary:
      "A lotus-led campaign for Mahalaxmi Homemakers, Naigaon (E), where every amenity blooms out of the same petal, announced alongside the 1BHK sell-out.",
    media: creatives("blossom-ka-mausam", [
      "Blossom Ka Mausam: the tower rising out of a pink lotus petal",
      "Aapki fitness humari top priority: yoga on the petal deck",
      "Jahan khushiyon ko khilne ki jagah mile: a child on the slide",
      "Jahan bachpan khulkar khilta hai: indoor games corner",
    ]),
    featured: false,
    year: 2026,
  }),
  withMedia({
    id: "p-deep-sky-final-chapter",
    slug: "deep-sky-final-chapter",
    title: "Deep Sky — The Final Chapter",
    client: "Deep Group",
    category: "featured-videos",
    services: ["social-media-marketing", "branding", "performance-marketing"],
    summary:
      "Marble sculptures stepping out of gilded frames for Deep Sky, Yashwant Smart City, Vasai (E): the last homes on sale, told as the final chapter of a story.",
    media: creatives(
      "deep-sky-final-chapter",
      [
        "A scene worth staying for: a sculpted woman releasing a dove for open skies",
        "The final move made easy: ample parking",
        "Let the chapter bloom: watering the flower plantation",
        "The story's most refreshing pause: the water fountain",
        "Your place in the final chapter: a few minutes from Vasai station",
      ],
      "contain",
    ),
    featured: false,
    year: 2026,
  }),

  /* ------------------------------- Digital ------------------------------- */
  withMedia({
    id: "p-matoshree-family",
    slug: "matoshree-shelters-family",
    title: "Matoshree Shelters — Sabka Apna Ghar",
    client: "Matoshree Shelters",
    category: "featured-posts",
    services: ["social-media-marketing", "branding"],
    summary:
      "An illustrated family series for Matoshree Shelters, Ambernath (W): one character per post, each with their own reason to love the new home.",
    media: creatives("matoshree-shelters-family", [
      "Aapke apne ghar ka sapna, yahan sach hoga: a boy coming down the slide",
      "Jahan bachchon ko mile apni masti ki duniya: a family walking in through the gate",
      "Bete ko apne favourite game khelne ka mauka mile: a boy with his cricket kit",
      "Beti ko apna naya talent explore karne ki jagah mile: a girl on roller skates",
      "Mumma ke fitness routine mein aaye ek nayi aasani: a mother out jogging",
      "Dadi ki shaamein apno ke saath aur bhi khoobsurat bane: grandparents chatting on a bench",
    ]),
    featured: true,
    year: 2026,
  }),
  withMedia({
    id: "p-ayodhya-nagari",
    slug: "ayodhya-nagari",
    title: "Ayodhya Nagari — Everyday Blessings",
    client: "Veer Global Infraconstruction",
    category: "featured-posts",
    services: ["social-media-marketing", "branding"],
    summary:
      "A social series for Ayodhya Nagari, Vasai (E), where a divine hand reaches into everyday moments at home, from morning tea to a birthday.",
    media: creatives("ayodhya-nagari", [
      "Your kind of morning: a divine hand serving tea to a couple in their bedroom",
      "Little celebrations: a family birthday under a hand of blessing",
      "The everyday escape: a couple resting on the sofa at dusk",
      "Little celebrations: a divine hand placing the star on a Christmas tree",
    ]),
    featured: true,
    year: 2026,
  }),
  withMedia({
    id: "p-solvision-moments",
    slug: "solvision-moments",
    title: "Solvision Group — Days That Matter",
    client: "Solvision Group",
    category: "featured-posts",
    services: ["social-media-marketing"],
    summary:
      "Occasion posts for Solvision Group: Children's Day, Guru Nanak Jayanti, Nehru Jayanti and a remembrance of 26/11, each given its own quiet scene.",
    media: creatives("solvision-moments", [
      "Children's Day: a boy in a cape and a drawn-on space helmet reaching for the stars",
      "Guru Nanak Jayanti: the Golden Temple at sunrise",
      "Jawaharlal Nehru Jayanti: Nehru writing at his desk",
      "Remembering 26/11: the Taj Mahal Palace hotel under smoke",
    ]),
    featured: true,
    year: 2026,
  }),
  withMedia({
    id: "p-hill-galaxy",
    slug: "hill-galaxy-dhyan-kidhar-hai",
    title: "Hill Galaxy — Dhyan Kidhar Hai?",
    client: "AR Builders",
    category: "featured-posts",
    services: ["social-media-marketing", "branding"],
    summary:
      'The "Dhyan Kidhar Hai?" social series for Hill Galaxy Phase 2, Mira Road (E): one double-take, one amenity, one post at a time.',
    media: creatives("hill-galaxy-dhyan-kidhar-hai", [
      "Mira Road ka dream destination idhar hai",
      "Modern family ki modern needs idhar hai: relaxation zones and green open spaces",
      "Fun and fitness freedom sab idhar hai: gymnasium, jogging track and play area",
      "Enjoy karne ki wajah: safe play area for kids",
      "Sukoon bhari life: green spaces and a jogging track",
    ]),
    featured: false,
    year: 2026,
  }),
  withMedia({
    id: "p-imperial-garden-social",
    slug: "imperial-garden-chosen",
    title: "Imperial Garden — Chosen",
    client: "SK Imperial",
    category: "featured-posts",
    services: ["social-media-marketing", "branding"],
    summary:
      'The "Chosen" social series for Imperial Garden: black-and-gold cinematic posts, each built on one reason the project gets picked.',
    media: creatives("imperial-garden-chosen", [
      "Chosen once, valued forever: light-filled homes and a secure environment",
      "Chosen differently, built exceptionally: natural ventilation and premium finishes",
      "Some addresses exist, one gets remembered: sports turf and fitness centre",
      "One look explains why it's the chosen one: the tower seen from the car",
    ]),
    featured: false,
    year: 2026,
  }),
  withMedia({
    id: "p-jk-iris-social",
    slug: "jk-iris-pyaar-ka-tohfa",
    title: "JK Iris — Pyaar Ka Tohfa",
    client: "JK Developers",
    category: "featured-posts",
    services: ["social-media-marketing", "branding"],
    summary:
      "Amenities planted in a pink-blossom forest for JK Iris, Mira Road (E): running track, play zones and pool, each posted as part of life.",
    media: creatives("jk-iris-pyaar-ka-tohfa", [
      "More than features, part of life: a runner on the jogging track",
      "Life, finally sorted: children on the slide in the play zone",
      "For those ready to celebrate life: the swimming pool",
    ]),
    featured: false,
    year: 2026,
  }),
  withMedia({
    id: "p-lord-of-seas-social",
    slug: "lord-of-seas-social",
    title: "Lord of Seas — Crafted With Grandeur",
    client: "Shree Omm Realty",
    category: "featured-posts",
    services: ["social-media-marketing", "branding"],
    summary:
      "A gold-silk social series for Lord of Seas, Borivali (W): grandeur, horizons and resort-style living, with the 8% payment plan up front.",
    media: creatives("lord-of-seas-social", [
      "Crafted with grandeur, crowned with nature: star-gazing deck over the national park",
      "Some horizons are admired, a few are inherited: the tower wrapped in gold silk",
      "Luxury should be felt, not rushed: resort-style rooftop pool",
    ]),
    featured: false,
    year: 2026,
  }),
  withMedia({
    id: "p-mahavir-enclave",
    slug: "mahavir-enclave-no-compromise-zone",
    title: "Mahavir Enclave — No Compromise Zone",
    client: "Deep Group",
    category: "featured-posts",
    services: ["social-media-marketing", "branding"],
    summary:
      "Characters bursting out of moving boxes for Mahavir Enclave, Vasai (E): space, family time, kitchen and commute, with no compromise on any of them.",
    media: creatives("mahavir-enclave-no-compromise-zone", [
      "No compromise on space: spacious, well-ventilated, vastu-compliant flats",
      "No compromise on family time: kids' play area, jogging track and sit-out area",
      "No compromise on kitchen comfort: modular kitchen",
      "No compromise on convenience: minutes from Vasai Road station and daily shopping",
    ]),
    featured: false,
    year: 2026,
  }),
  withMedia({
    id: "p-sudama-vallabh",
    slug: "sudama-vallabh-simply-divine",
    title: "Sudama Vallabh — Simply Divine",
    client: "Sudama Group",
    category: "featured-posts",
    services: ["social-media-marketing"],
    summary:
      "A bright amenities series for Sudama Vallabh: jogging track, yoga zone, pool and play area, one mood per post.",
    media: creatives("sudama-vallabh-simply-divine", [
      "Run into a better version of your day: the jogging track",
      "Your mind's favourite corner: the yoga zone",
      "Swim into a better mood: the swimming pool",
      "Their kind of wonderland: the kids' play area",
    ]),
    featured: false,
    year: 2026,
  }),

  /* ---------------------------- Films & Reels ---------------------------- */
  withMedia({
    id: "p-gokul-hari-ananta",
    slug: "gokul-hari-ananta-films",
    title: "Gokul Hari Ananta — Morepankh",
    client: "Mehta Group",
    category: "films",
    services: ["property-shooting-editing", "social-media-marketing"],
    summary:
      "Two films for Gokul Hari Ananta, Virar (W): a peacock feather drifting from hills to sea to the tower, and a lifestyle teaser that ends in a hot-air balloon over the city.",
    media: [
      film(
        "gokul-hari-ananta",
        "morepankh",
        "Morepankh: a peacock feather floats over hills and sea before settling on the Gokul Hari Ananta tower",
      ),
      film(
        "gokul-hari-ananta",
        "teaser",
        "Teaser: dining, co-working and a hot-air balloon carrying the Gokul Hari Ananta logo over the city",
      ),
    ],
    featured: false,
    year: 2026,
  }),
  withMedia({
    id: "p-vaishno-sky-reel",
    slug: "vaishno-sky-invitation",
    title: "Vaishno Sky — The Invitation",
    client: "Vaishno Homes",
    category: "films",
    services: ["property-shooting-editing", "social-media-marketing"],
    summary:
      "If luxury sent you a personal invitation: a reel for Vaishno Sky, Malad (E), told from the envelope to the living room.",
    media: [
      film(
        "vaishno-sky",
        "invitation",
        "A woman opens a purple invitation, then the reel moves through Vaishno Sky's living spaces",
      ),
    ],
    featured: false,
    year: 2026,
  }),
  withMedia({
    id: "p-matoshree-reels",
    slug: "matoshree-shelters-reels",
    title: "Matoshree Shelters — Ambernath Reels",
    client: "Matoshree Shelters",
    category: "films",
    services: ["property-shooting-editing", "social-media-marketing"],
    summary:
      "Two reels for Matoshree Shelters, Ambernath (W): a road through the clouds to the towers, and a host walking buyers through a better way of living.",
    media: [
      film(
        "matoshree-shelters",
        "sky-road",
        "A couple, a BBQ corner and a family walking a road through the clouds to the Matoshree towers",
      ),
      film(
        "matoshree-shelters",
        "better-living",
        "A host in a silk saree presents the clubhouse and amenities: Ambernath mein ek better way of living",
      ),
    ],
    featured: false,
    year: 2026,
  }),
  withMedia({
    id: "p-mrida-innovista",
    slug: "mrida-innovista-homes-ad-film",
    title: "Mrida Innovista Homes — Ad Film",
    client: "Mrida Homes",
    category: "films",
    services: ["property-shooting-editing", "social-media-marketing"],
    summary:
      "A presenter-led ad film for Mrida Innovista Homes, Virar (E), from the sales office up to a drone view of the highway connectivity.",
    media: [
      film(
        "mrida-innovista-homes",
        "ad-film",
        "A presenter at the Mrida Innovista Homes office, followed by an aerial view of Virar East and its highway access",
      ),
    ],
    featured: false,
    year: 2026,
  }),
  withMedia({
    id: "p-vaishno-vyom-reel",
    slug: "vaishno-vyom-location",
    title: "Vaishno Vyom — Location Makes All the Difference",
    client: "Vaishno Homes",
    category: "films",
    services: ["property-shooting-editing", "social-media-marketing"],
    summary:
      "A location reel for Vaishno Vyom, Malad (E): three minutes from the railway, with Mindspace and NESCO within easy reach.",
    media: [
      film(
        "vaishno-vyom",
        "location",
        "A golden clock, Malad station three minutes away, and the business districts nearby",
      ),
    ],
    featured: false,
    year: 2026,
  }),
  withMedia({
    id: "p-jk-iris-film",
    slug: "jk-iris-film",
    title: "JK Iris — Project Film",
    client: "JK Developers",
    category: "films",
    services: ["property-shooting-editing", "social-media-marketing"],
    summary:
      "A presenter-led film for JK Iris, Mira Road (E), from the entrance lobby to an aerial pass over the tower.",
    media: [
      film(
        "jk-iris",
        "film",
        "A presenter introduces JK Iris, then the film moves from the entrance to an aerial view of the tower",
      ),
    ],
    featured: false,
    year: 2026,
  }),

  /* ------------------------------ Branding ------------------------------- */
  withMedia({
    id: "p-jk-iris-outdoor",
    slug: "jk-iris-outdoor",
    title: "JK Iris — Pyaar Ka Tohfa, On Site",
    client: "JK Developers",
    category: "branding",
    services: ["branding"],
    summary:
      'The "Pyaar Ka Tohfa" identity on site and on the street: three-panel site branding, pole banners, bus-stop ads and a newspaper insert.',
    media: creatives("jk-iris-outdoor", [
      '"JK Iris comes" pink newspaper insert',
      "Three-panel site branding: part of life, celebrate life, life finally sorted",
      "Pyaar Ka Tohfa pole banner on a city boulevard",
      "Pink-and-gold welcome ad at a city bus stop",
    ]),
    featured: false,
    year: 2026,
  }),
  withMedia({
    id: "p-lord-of-seas-outdoor",
    slug: "lord-of-seas-outdoor",
    title: "Lord of Seas — Site & Street",
    client: "Shree Omm Realty",
    category: "branding",
    services: ["branding"],
    summary:
      "Navy, gold and a pearl shell: the Lord of Seas identity carried onto site hoardings, pole banners and flyers in Borivali (W).",
    media: creatives("lord-of-seas-outdoor", [
      '"An arrival that matches your stature" pole banner at night',
      "Twin site hoardings: your golden hour, some horizons change perspective",
      '"Where Mumbai finally exhales" floating flyer',
    ]),
    featured: false,
    year: 2026,
  }),
  withMedia({
    id: "p-hill-galaxy-outdoor",
    slug: "hill-galaxy-outdoor",
    title: "Hill Galaxy — Off the Feed",
    client: "AR Builders",
    category: "branding",
    services: ["branding"],
    summary:
      'Taking "Dhyan Kidhar Hai?" off the feed in Mira Road: expressway billboards, bus shelters, street banners, flyers and newspaper inserts.',
    media: creatives("hill-galaxy-outdoor", [
      '"Fun ke mile ek permanent address" billboard above the city expressway',
      '"Comfort aur luxury dono idhar hai" newspaper insert',
      '"Health aur happiness dono ka khayal" bus-shelter ad',
      '"20:80 payment scheme idhar hai" floating flyer',
      '"Biggest carpet idhar hai" pole banner',
    ]),
    featured: false,
    year: 2026,
  }),
  withMedia({
    id: "p-imperial-garden-outdoor",
    slug: "imperial-garden-outdoor",
    title: "Imperial Garden — Chosen, On Site",
    client: "SK Imperial",
    category: "branding",
    services: ["branding"],
    summary:
      'The "Chosen" identity for Imperial Garden: site hoardings, pole banners, flyers and a newspaper insert, all in the same black and gold.',
    media: creatives("imperial-garden-outdoor", [
      '"Chosen differently" flyers on a desk',
      '"Chosen, location carefully" newspaper insert',
      '"Why it\'s the chosen one" pole banners at dusk',
      "Roadside site hoarding with the full Chosen series",
    ]),
    featured: false,
    year: 2026,
  }),
  withMedia({
    id: "p-one-vara",
    slug: "one-vara-site-hoarding",
    title: "One Vara — Live Like You're in Europe",
    client: "Vara Group",
    category: "branding",
    services: ["branding"],
    summary:
      'European-inspired launch hoardings for One Vara: "Wake up in Mumbai, live like you\'re in Europe", with spot-booking offers on every panel.',
    media: creatives("one-vara-site-hoarding", [
      "Twin One Vara site hoardings: amenities that know your routine, and Europe in Mumbai",
    ]),
    featured: false,
    year: 2026,
  }),

  /* ------------------------------ Websites ------------------------------- */
  website(
    "vivaanant",
    "https://vivaanant.in/",
    "Vivaan Anant",
    "Vivaan Anant",
    "Project website.",
  ),
  website(
    "shantiheights",
    "https://shantiheights.com/",
    "Shanti Heights",
    "Shanti Heights",
    "Project website.",
  ),
  website(
    "majestictower",
    "https://majestictower.patilbuilders.in/",
    "Majestic Tower",
    "Patil Builders",
    "Project website.",
  ),
  website(
    "vaishnovyom",
    "https://vaishnovyom-omega.vercel.app/",
    "Vaishno Vyom",
    "Vaishno Homes",
    "Project website.",
  ),
  website(
    "neminathvldc",
    "https://neminathvldc.com/",
    "Neminath VLDC",
    "Neminath VLDC",
    "Project website.",
  ),
  website(
    "gokulhariananta",
    "https://gokulhariananta.com/",
    "Gokul Hari Ananta",
    "Mehta Group",
    "Project website.",
  ),

  /* ----------------------------- Other work ------------------------------ */
  withMedia({
    id: "p-hill-galaxy-cp",
    slug: "hill-galaxy-channel-partner-rewards",
    title: "Hill Galaxy — Channel Partner Rewards",
    client: "AR Builders",
    category: "other-projects",
    services: ["branding"],
    summary:
      "Payout-ladder creatives for Hill Galaxy's channel partners: the more deals closed, the higher the reward, from 2.50% up to 3.50%.",
    media: creatives(
      "hill-galaxy-channel-partner-rewards",
      [
        "A rewarding opportunity at every step: a broker climbing the payout ladder",
        "Every deal brings bigger rewards: numbered blocks from the first deal to the fourth",
      ],
      "contain",
    ),
    featured: false,
    year: 2026,
  }),
];

export function getFeaturedProjects(limit?: number): Project[] {
  const featured = projects.filter((project) => project.featured);
  return typeof limit === "number" ? featured.slice(0, limit) : featured;
}

export function getProjectsByCategory(category: ProjectCategory): Project[] {
  return projects.filter((project) => project.category === category);
}

export function getProjectsForService(slug: string, limit = 6): Project[] {
  return projects
    .filter((project) =>
      project.services.includes(slug as Project["services"][number]),
    )
    .slice(0, limit);
}

/** True when any slide is a self-hosted film. */
export function hasFilm(project: Project): boolean {
  return projectMedia(project).some((item) => item.type === "video");
}
