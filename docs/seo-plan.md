# Stem Vault, Aryan, and Google

Written before touching anything. This is the research and the rulebook, then the plan.

## The goal, as four kinds of searches

1. `stemv`, `stem vault`, `stemv.in` returns stemv.in at the top, ideally with a block of links under it.
2. `who founded stem vault`, `who owns stemv`, `who runs stem vault`, `stem vault founder / owner / ceo` returns the name **Aryan**.
3. `aryan stem vault` returns the page about you.
4. The same questions asked of Google's AI Overview, ChatGPT, Perplexity or Copilot also name Aryan, and cite stemv.in when they do.

Only one name anywhere: **Aryan**. Not a surname, not a handle, not "Aryan from Stem Vault".

## How Google actually decides (the rules that matter)

1. **Crawl, render, index, rank.** Google fetches a URL, runs the JavaScript, then indexes what it saw. Our build already writes real HTML for every page (`scripts/prerender.mjs`), which is why pages can rank at all on a single page app.
2. **One page owns one idea.** Near-duplicate pages compete with each other and both lose. One About page beats five "founder" pages.
3. **Text that is not written cannot be quoted.** A featured snippet, a "People also ask" box and an AI answer are all assembled from words on the page. The site says "I" everywhere and never once says the name. That is the single biggest reason a founder query would fail today.
4. **Structured data enables features, it does not create them.** Google says so in its own guidelines: markup "enables a feature to be present, it does not guarantee that it will be present" ([1](https://schemavalid.com/blog/person-schema-markup/)). There is no Person rich result, and markup does not create a Knowledge Panel, which Google says it generates automatically from public information ([2](https://mediamorpheuspress.com/blog/how-to-add-person-schema-for-executives)).
5. **Google asks for visible authorship**: a name, a role, and a link to more about the person, readable on the page ([1](https://schemavalid.com/blog/person-schema-markup/)). The byline matters more than the script tag.
6. **`founder` is a real schema.org property** that takes a Person, and it is the standard way to say "this organisation was founded by this person" ([3](https://www.karpi.studio/schema-glossary-terms/founder)). Google's own Organization documentation never mentions using it, so expect entity linking and AI extraction to benefit, not a visible badge.
7. **Person and Organization should be two nodes with stable `@id`s**, one per entity, linked from both sides (`Organization.founder` and `Person.worksFor`) so a crawler can confirm the relationship from either end ([4](https://hibranwar.com/library/entity-infrastructure/5-5/)).
8. **Sitelinks and brand blocks are algorithmic.** No tag, no Search Console field, no request form. What helps: a shallow hierarchy, one page per intent, plain HTML links, unique titles, and enough branded search demand for Google to bother ([5](https://ranklocaltoday.com/blog/sitelinks-optimization-guide), [6](https://nautilinks.co/en/glossary/sitelinks/)).
9. **Knowledge Panels are not created on request** and generally follow from independent coverage, not from markup. For a single first name with no press behind it, this is the part I cannot promise.
10. **Search Console is how we see and hurry things up**: verify ownership, submit the sitemap, inspect a URL, request indexing. A Domain property needs a DNS TXT record; a URL-prefix property can use a meta tag in the home page head ([7](https://www.crawlspider.com/search-console-setup-verification)).
11. **`llms.txt` is not worth adding.** Google Search ignores it, including its AI features, and no major AI company says it reads it; studies find no citation effect ([8](https://seohandbook.co.uk/ai-search/llms-txt/), [9](https://www.optimizely.com/field-notes/articles/does-llms-txt-work)). The publishing that gets cited is ordinary crawlable pages with clear sentences.
12. **Do not stuff.** Repeating the name in every heading, hiding it in alt text, or spinning up doorway pages risks a spam action and reads badly to a person. A handful of honest mentions plus a real page is the winning shape.

## What the site says today (audit, 22 December 2026)

| Thing | State |
| --- | --- |
| Any page naming the founder | None. The voice is first person throughout. |
| Structured data | `WebSite` plus a `publisher` Organization with a logo. No `founder`, no Person, no `@id` graph. |
| About page | Does not exist. No `/about` route, no sitemap entry. |
| Profile pages `/u/<username>` | Client rendered only, not prerendered, not in the sitemap. Cannot be the canonical person page today. |
| Titles and descriptions | Good, but the home title says nothing about a person. |
| Canonical, robots, sitemap | Correct. `robots.txt` allows all except `/api/`, `/feed`, `/login`, `/playlist/`. Sitemap has 15 static pages plus songs. |
| The string "stemv" in visible text | Never appears. It only exists in the domain. |
| Search Console / Bing verification | Not in the repo. Only the IndexNow key file is there. |
| External sameAs links | None. GitHub (`gasprop`) and Hugging Face (`aryanhubhaimai`) exist but are not linked from the site. |

## The plan

### Phase 1: say the name (biggest effect for the least code)

- **New `/about` page**, prerendered like `/help`, titled "About Stem Vault and Aryan".
  - First sentence, written in your voice: "Stem Vault is built and run by Aryan, who also wrote the help pages."
  - A short facts row, plain and quotable: **Founder and owner: Aryan**, **Built: since 2025**, **Where: India**, **Catalogue: Hugging Face**, **The code: GitHub**.
  - Then the human part: why it exists, what it runs on, how to reach you.
- **Footer on every page**: "Stem Vault (stemv.in), made by Aryan." It also puts the literal string `stemv` into every page, which helps the `stemv` query.
- **Home page**: one line near the foot, "Built by Aryan", linking to `/about`.
- **help.json**: name yourself in the intro, and add two questions to the FAQ: "Who runs Stem Vault?" and "Is there a team?". Answers name Aryan and point at `/about`.
- **Titles and descriptions**: home becomes "Stem Vault, a stem player by Aryan"; `/about` carries "founder" in the title and description. Every title and description exists twice, once in `src/lib/seo.ts` for the running app and once in `scripts/prerender.mjs` for the HTML a crawler reads, so both get edited in the same commit or they drift.
- **Optional**: the titles currently use em dashes ("Stem Vault — pull any song apart"). Since you would rather not see them, they can become a colon or a middot at the same time. It changes what Google prints in the result, so it is worth doing once, together.
- **Your own profile**: display name set to exactly `Aryan`, so the profile, the About page, the schema and the footer all agree. Add the word "Founder" beside the name for the official account, since the Founder badge already exists.

### Phase 2: one structured data graph

On `/` and `/about`, a single `@graph`:

- `#organization` Organization: name Stem Vault, alternateName `stemv`, url, logo, `foundingDate`, `founder: { "@id": ".../#aryan" }`, `sameAs` for the real profiles.
- `#website` WebSite: `publisher: { "@id": "...#organization" }`, `inLanguage`.
- `#aryan` Person: `name: "Aryan"` (the name alone, no title in that field), `jobTitle: "Founder"`, `url` the About page, `worksFor: { "@id": "...#organization" }`, `description`, `knowsAbout` (music practice, stem separation, web audio), `sameAs`.
- `/about` becomes an `AboutPage` with `mainEntity` the Person, `author` the Person, plus `BreadcrumbList`.
- FAQPage and MusicRecording stay as they are.

What this buys, honestly: better entity linking, cleaner extraction by AI answer engines, and a machine readable confirmation of what the page already says. Not a badge and not a panel.

### Phase 3: technical follow through

- Sitemap gains `/about`; the static pages get per page `lastmod` instead of one catalogue date.
- Prerender `/u/<official username>` at build time when `OFFICIAL_USERNAME` is set, with `ProfilePage` markup and the person as `mainEntity`, and add it to the sitemap. That gives the site a second page that says "Aryan, founder of Stem Vault" in machine readable form, and it is a URL people already land on.
- `robots.txt`: keep the current rules, and add explicit allow entries for the AI crawlers (GPTBot, OAI-SearchBot, PerplexityBot, ClaudeBot, Google-Extended) so nothing is blocked by accident on a host that applies defaults differently.
- Internal links: "About Aryan" in the footer of every page, so the person page is one click from anywhere.
- Keep the current canonical, Open Graph and Twitter tags as they are.

### Phase 4: submission and verification (needs you for a minute)

- **Google Search Console**: add `stemv.in`. Either you add the DNS TXT record at Vercel, or you paste the `google-site-verification` token here and I put the meta tag in `index.html` and the prerendered head. Then submit `https://stemv.in/sitemap.xml`, inspect `/about`, request indexing.
- **Bing Webmaster Tools** (which is what Copilot and part of ChatGPT search use): same verification, submit the sitemap. The IndexNow key is already deployed.
- **IndexNow ping** for `/` and `/about` after the deploy, with the key that is already at `/e68bdba4fd91e73af3c4aa529328baa9.txt`.

### Phase 5: corroboration elsewhere (what actually makes a name stick)

Google is more willing to treat "Aryan" as an entity when more than one place on the web says the same thing:

- `sameAs` from the About page to profiles you really own: the Hugging Face dataset, and LinkedIn or X if they exist and are current. GitHub is out: the repository is private and must never be linked publicly.
- Put "stemv.in, built by Aryan" on the Hugging Face dataset card. The GitHub repository is private and must not be linked from public copy, so the dataset card is the one outside place worth editing.
- An interview, a launch post, a directory listing or a podcast mention, with the name spelled the same way. Independent mentions are the only reliable route to a Knowledge Panel, and even then it is Google's call.
- Wikidata only if independent coverage exists. Otherwise the item gets deleted and looks worse than nothing.

### Phase 6: measure

- Search Console: brand queries, founder queries, whether `/about` is indexed, and which pages rank for what.
- A scratchpad check every week for four weeks: `stemv`, `stem vault`, `stem vault founder`, `who owns stemv.in`, `stem vault aryan`, `who is the ceo of stem vault`. Record the position and whether the answer names Aryan.
- Search Console only. No ad trackers on the site, which is also what the privacy page promises.

## What to expect, honestly

| Goal | Realistic outcome |
| --- | --- |
| `stemv` returns stemv.in first | Likely already true or within 1 to 2 weeks of submitting the sitemap. Competition for the string is thin. |
| Sitelinks under the brand result | Weeks to months. Needs branded searches and a clear hierarchy, which we will have. Not requestable. |
| "Who founded / owns / runs Stem Vault" answers with Aryan | The strongest realistic win, 1 to 3 weeks after `/about` and the FAQ are indexed, because no other source contradicts it. |
| AI Overviews, ChatGPT, Perplexity naming Aryan | Same window, and improving as the About page and FAQ get crawled. |
| "Aryan" as a person entity, or a Knowledge Panel | Not guaranteed. Needs independent coverage. Markup cannot force it, and Google does not create panels on request. |
| "Only Aryan", never another name | Fully in our control: one spelling, one set of profiles, no conflicting name on any page. |

## What not to do

- No page per query ("who is the ceo of stem vault" as its own URL).
- No name in hidden text, alt attributes or image file names.
- No fake profiles, no purchased links, no review spam.
- No `llms.txt`, no "AI keywords" file, no meta keyword tag.

## What I need from you before Phase 1

1. Google Search Console token, or a yes to adding the DNS TXT record at Vercel.
2. Which profiles may be linked as `sameAs`: GitHub, Hugging Face, LinkedIn, X, Instagram, something else.
3. The official account's username on the site, and a yes that its display name will read `Aryan`.
4. The month and year you want to say it started, and whether to print "India" as the place.
5. Whether the GitHub repo and the Hugging Face dataset may be linked publicly from `/about`.
6. A real portrait for the About page, if you want one. No stock, no illustration, and none is fine.

## Shipped on 27 December 2026, and one thing that changed

Phase 1 to 3 are live on stemv.in: `/about`, the footer credit, the home page line, the help opening and two new questions, the entity graph, the sitemap entry, the em dash free titles, the description clip and the stricter `seo-check`.

One item from the plan did not survive contact with Vercel. Prerendering `/u/<official username>` produced a real file, but `vercel.json` rewrites `/u/:username` to `/index.html` before the filesystem is consulted, so the file was never served, and the shell it did serve carried a canonical of `/`. Advertising that address in the sitemap would have told Google a page worth indexing was a duplicate of the home page. The profile therefore stays client rendered like every other profile, gets its name aware title from `src/lib/seo.ts` once React runs, and stays out of the sitemap. `/about` is the canonical page for the person.

The sitemap also clamps `lastmod` to the day of the build, because a date in the future is ignored by crawlers.

Still to do, and they need a human:

1. Search Console: submit `https://stemv.in/sitemap.xml`, then use URL Inspection on `https://stemv.in/about` and press Request indexing.
2. Bing Webmaster Tools: same, once, so Copilot and ChatGPT search see it.
3. Hugging Face dataset card: add a line naming Aryan and linking stemv.in, since a second authoritative place that says the same thing is what a person entity needs.

## The files a crawler asks for by name

Shipped on 27 December 2026, in the same commit as the graph work:

- `public/favicon.ico`, three sizes (16, 32, 48) cut from the existing app icon, linked before the SVG so a browser that cannot read SVG still gets an icon.
- `public/llms.txt`, the plain text map of the core pages. Google does not read this file, and no AI company has said it does, so it is here for the tools that choose to, not as a ranking lever.
- `public/dddf73c7a2362b91871b44f9450c296d.txt`, the IndexNow key. `npm run indexnow` posts every sitemap URL to `api.indexnow.org` and prints the status. Bing, Yandex, Seznam and Naver hear about a change the same day. Google is not part of IndexNow, so Search Console is still the route for Google.
- `sameAs` on both nodes of the graph: the Hugging Face dataset, and nothing else. The source repository is private, so it is never linked from a page, a sitemap entry, `llms.txt`, `robots.txt` or the structured data, and `identity.test.ts` plus `seo-check.mjs` both fail if `github.com` or the owner name reappears in the graph. No social handle appears either, because the owner does not have those profiles and a made up one is worse than none.
- `/feed` and `/login` no longer ship a shell that says `index,follow`. Each has its own small prerendered shell with `noindex,follow`, and `vercel.json` sends `X-Robots-Tag: noindex, follow` on those two paths as well, so the directive survives even if the rewrite hands back the app shell. The app still boots from both shells, so signing in and reading the feed are unchanged.
- The sitemap deletes any repeat of the same address, and `scripts/seo-check.mjs` now fails on a duplicate URL, a missing core page, a missing favicon, `llms.txt` or key file, a blocked key file, or a session page that forgot to hide itself.

Verified against production, not only locally: favicon `200 image/vnd.microsoft.icon`, `llms.txt` `200 text/plain`, key file `200` with the exact string, `/definitely-not-a-page` `404`, `/sitemap.xml` `200` with 79 URLs and no repeats, and IndexNow answered `200` for all 79.
