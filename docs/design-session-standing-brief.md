# Standing brief for the design session

Paste this at the start of any Avilo site design session. It records decisions
made on the live site that keep getting undone, because each handoff arrives as
a complete fresh copy of the site and overwrites them.

Last updated 29 November 2026.

---

## 1. Pricing is not public

This is the one that keeps coming back. As of 25 November 2026 there are **no
prices anywhere on the public site**.

**The `/pricing` page is hidden.** It still exists and still works at its URL,
so Keegan can send it to a prospect directly, but:

- it is `noindex, nofollow` and absent from the sitemap
- it is not in the nav or the footer
- **nothing on the site links to it.** Twenty-four inbound links were repointed
  at `/demo`

**Do not put a price, a rate or a plan figure on any page.** That means no $49,
$99, $139, $299, $649, no 7.5c a text, no $2.50 a call, and no "from $X". These
were removed from nine separate places, so please do not reintroduce them in:

- the plan chips and body copy on the four `/for/*` pages
- the three blog posts
- the homepage FAQ, **in both the visible answer and the FAQPage schema**
- the "The fix" link labels on `/solutions`
- the plan table in `llms.txt`

**What to write instead.** Name the shape of the plan, not the number, and send
the reader to the demo:

- Texts only, and texts with calls and 24/7 phone cover, are the two shapes
- Every plan: unlimited practitioners, month to month, no setup fee, 14-day
  free trial, no credit card
- The call-to-action is **Book a demo**, never "See pricing" or "See every plan"

If a link's label promises a plan list, change the label too. Pointing
"See what's included" at a booking page is a bait and switch.

**Still allowed:** figures that describe what a clinic *recovers* rather than
what Avilo costs. `/solutions` keeps $1,467, $949, $373 and $145 for exactly
that reason.

---

## 2. Legal pages are not yours to redesign

`/privacy`, `/terms` and `/security` are **v3.0, effective 14 November 2026**,
published from copy Keegan approved after a legal review. A handoff shipped
v2.1 (29 October) and it was not used.

Please leave these three pages out of the package entirely, or ship them
unchanged. They are the only pages on the site whose wording is a commitment.

The same goes for the **cookie banner text**. It names what actually loads
(Calendly, Meta Pixel, Cloudflare analytics). Layout changes are welcome;
wording changes are not.

---

## 3. Claims the build rejects

`build.js` fails the build on phrases a legal review found untrue of
production. Do not use: "AI front desk", "within 60 seconds", "web chat"
(outside the FAQ's coming-soon mention), "not offshore", "escalation
threshold", "in one click", "two-factor", "two-step sign-in", "Officially
integrated".

---

## 4. Things the integration keeps having to fix

These cost hours every time. All of them are avoidable in the handoff.

- **Root-relative paths only.** `/assets/x.svg`, never `assets/x.svg`. The site
  has no `<base href>`, so relative paths 404 on every page below the root.
  This includes fragments: `/demo#trial`, not `Demo.dc.html#trial`.
- **One `style` attribute per element.** Browsers discard the duplicates and a
  card lost its whole layout that way.
- **Every form input needs a `name`.** A form shipped without them, `FormData`
  collected nothing, and weeks of submissions arrived empty.
- **No `style-hover`, `style-after` or other `style-<state>` attributes.** They
  are not real HTML. They ship inert and the design silently loses a piece: the
  red line through the old 10c rate went missing exactly this way.
- **No `loading="lazy"` iframes inside hidden containers.** They never load.
- **Do not animate through CSS custom properties.** `opacity: var(--x)` with
  `transition: opacity .4s` does not transition, because changing a custom
  property recomputes the value without starting one. Animate real properties.
- **Do not reuse these class names**, which the site already owns: `.ft` (the
  site footer) and `.hv` (the hero). Both collided and broke live pages.

---

## 5. Nav and hero

- **Pricing is not in the nav.** Solutions, Learn, Contact only.
- Most pages now open on a **pale hero**, and the nav is dark by default. A page
  with a navy hero sets `hero: dark` in its meta. If a new page has a dark hero,
  say so in the handoff.

---

## 6. How the handoff is used

Only the **delta** is taken. The package is a full copy of the site, so
anything already fixed on the live site is kept and only genuinely new or
changed sections are pulled across. If you change a page, a one-line note
saying what changed and why saves the whole diff.
