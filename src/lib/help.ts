/**
 * The help text and the FAQ, read from `help.json` at the repository root.
 *
 * That file is the single source: this module, `scripts/prerender.mjs` and
 * `scripts/sitemap.mjs` all read it, so a fixed answer is one edit — the page a person
 * reads and the page a crawler is given come from the same words.
 */
import raw from '../../help.json';

export type Block =
  | { p: string }
  | { h3: string }
  | { ul: string[] }
  | { ol: string[] }
  | { table: { head: string[]; rows: string[][] } }
  | { note: string }
  | { links: { href: string; label: string }[] };

export interface HelpSection {
  id: string;
  title: string;
  blocks: Block[];
}

export interface HelpDoc {
  title: string;
  heading: string;
  description: string;
  intro: string[];
  sections: HelpSection[];
  end: { title: string; p: string };
}

export interface FaqItem {
  q: string;
  a: string;
  /** A help anchor (`#account`) or a page (`/apps`). */
  more: string;
}

export interface FaqDoc {
  title: string;
  heading: string;
  description: string;
  intro: string;
  groups: { id: string; title: string; items: FaqItem[] }[];
}

const content = raw as unknown as { help: HelpDoc; faq: FaqDoc };

export const HELP = content.help;
export const FAQ = content.faq;

/** Every question, in order — used for the FAQ page and its structured data. */
export const FAQ_ITEMS: FaqItem[] = FAQ.groups.flatMap((g) => g.items);

/** Where a question's "more" link points. */
export const moreHref = (more: string) => (more.startsWith('#') ? `/help${more}` : more);

export const HELP_PATH = '/help';
export const FAQ_PATH = '/faq';
