import type { Act } from "./placement";

/** Matched against the on-screen section's heading; first hit wins. */
const SECTION_LINES: [pattern: RegExp, lines: string[]][] = [
  // Contact first: "Got a project?" is an invitation, not the portfolio.
  [/talk|contact|brief|touch|enquir|hello|got a/, ["Psst… the form doesn't bite.", "Say hi! I'll pretend I'm busy."]],
  [/project|work|portfolio|proof/, ["Ooh, this is my good side of the wall.", "Swipe the cards. I posed for none of them."]],
  [/service|what we do/, ["Pick one. Or all. I won't judge.", "I do everything here. Mostly watching."]],
  [/blog|written|journal|read/, ["Big words in here. I looked at the pictures.", "Grab a chai, this is the reading bit."]],
  [/client|testimonial|say|kind words|copywriter/, ["They said nice things. I didn't even pay them.", "Blushing. Paper blushes too."]],
  [/career|join|hiring|role|opening/, ["Sit next to me. I have snacks.", "We're hiring. Bring your own scissors."]],
  [/about|who|team|crew|story|studio/, ["That's us. I'm the handsome one.", "Meet the humans. I'm the paper."]],
];

/** Used when the heading matches nothing. */
const PAGE_LINES: [prefix: string, lines: string[]][] = [
  ["/about", ["Story time. I'm in chapter one."]],
  ["/services", ["Need this done? We've got glue ready."]],
  ["/portfolio", ["Every one of these had a deadline. We lived."]],
  ["/blogs", ["Read slowly. I'm reading over your shoulder."]],
  ["/career", ["Nice scrolling. Ever thought of doing it for a living?"]],
  ["/contact", ["Go on, send it. I'm rooting for you."]],
  ["/", ["Peekaboo!", "Keep scrolling, I'll keep up."]],
];

const FOOTER_LINES = ["End of the page! Back up for one more round?"];

/** Things only that stunt would make him say; mixed in with the section's. */
const ACT_LINES: Partial<Record<Act, string[]>> = {
  hang: ["Everything looks better from here.", "Is it me, or is this page upside down?"],
  rope: ["Just hanging around.", "Don't look down. Okay, look down."],
  handstand: ["Look, one hand!", "Paper is lighter than it looks."],
  over: ["This one. Right here.", "Peekaboo!"],
  wave: ["Hii!"],
};

/** Acts too quick for a full sentence. */
const SHORT_LINES: Partial<Record<Act, string[]>> = {
  sit: ["Hii!"],
  skate: ["Wheee!", "Mind the pencil!"],
  celebrate: ["Woohoo! Got it!"],
};

export function linesFor(section: Element, pathname: string, act: Act): string[] {
  const short = SHORT_LINES[act];
  if (short) return short;
  if (section.tagName === "FOOTER") return FOOTER_LINES;

  const heading = section.querySelector("h1, h2")?.textContent?.toLowerCase() ?? "";
  const matched = heading && SECTION_LINES.find(([pattern]) => pattern.test(heading));
  const lines = matched
    ? matched[1]
    : (PAGE_LINES.find(([prefix]) => pathname.startsWith(prefix))?.[1] ?? ["Hi there!"]);
  return [...lines, ...(ACT_LINES[act] ?? [])];
}
