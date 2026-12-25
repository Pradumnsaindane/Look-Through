# Look Through — Task Management Marketing Website

A complete, production-quality responsive marketing site for **Look Through**, rebuilt from the supplied
desktop reference (1200 × 15783) inside this repository's existing stack: **Vite + React 19 +
TypeScript + Tailwind CSS v4**, with the existing `/api/contact` serverless endpoint.

The public landing route (`/` and `/intro`) renders the Look Through page. The `/dashboard` app is unchanged.

## Setup

```bash
npm install
npm run dev        # http://localhost:5173
```

## Checks

```bash
npm run typecheck  # tsc -b
npm run lint       # oxlint src
npm run format:check
npm test           # node --test tests/**/*.test.js
npm run build      # tsc -b && vite build
```

Latest verified results are listed in the handoff notes for the commit that introduced this page
(typecheck, lint, format, full test suite and production build all run; see git history).

## Page structure (reference order)

1. Floating white navigation — Look Through brand, Home / Features / Pricing / About / Comparison,
   outlined **Join Waitlist**, black **Contact Us**
2. Hero — “Task Management Made Simple and Powerful”, peach/pink/lavender banded glow with grain,
   rating row, browser-framed task dashboard with pastel gradient border (Dark/Light/Blue preview switch works)
3. “Backed by the best” logo strip (reference `logoipsum` placeholders)
4. Alternating features — Task Management 2×2 grid + layered interface cards; Powerful Features timeline panel + checklist
5. Pain-point statement (“Wave goodbye to unnecessary complexity”) + 4-metric row
6. Testimonials — asymmetric grid of white/pastel stat and quote cards
7. Pricing — **Basic $10 / Pro $25 / Enterprise $39 per member / month**, Monthly/Yearly switch,
   startup-program banner, trust row
8. About — “The Journey Behind Look Through” card, team slot, 4 stat cards
9. Comparison — Other Platforms vs Look Through (V/S badge)
10. Dark product overview — layered dashboard with floating assign/copywriting cards, 4 feature
    columns, “Other Interesting Features” chips
11. Unique Features — stacked, arrow-key-navigable tabs (Meetings / Planning / Documents) +
    highlighted customer quotation (Rachel Lewis)
12. Industry Insights — Marketing / Management / Sales / Design / Development tabs
13. Contact — hello@lookthrough.com / call / office options + “Send us your query” form
14. FAQs — two-column expandable accordion (10 questions) + help banner
15. Dark closing trial CTA with waitlist email capture + multi-column footer

Responsive rules: 40px gutters / 100px section padding (desktop), 30px / 80px (tablet ≤900px),
16px / 50px (phone ≤640px), centered 1120px content width. No horizontal overflow; content flows
naturally on mobile (the blank gap in the mobile capture is not reproduced).

## Environment variables & form integration

Both forms POST JSON to the existing serverless endpoint **`/api/contact`** (Vercel function in
production; Vite dev bridge locally). Server-side validation, same-origin check, honeypot spam
field (`website`), and transparent error reporting are inherited from that endpoint. Topic
`waitlist` was added for the trial/waitlist form; the contact form sends topic `other` with the
subject prefixed into the message.

| Variable | Required for | Notes |
|---|---|---|
| `DATABASE_URL` | Persisting contact/waitlist submissions | Neon/Postgres connection string. **If unset, the API returns `503 CONTACT_DELIVERY_UNAVAILABLE` and the UI shows an error — it never fakes success.** |

Local dev without a database: submissions will correctly report “nothing was sent”.
To enable persistence: create the database, run `npm run db:migrate`, set `DATABASE_URL`, redeploy.

## Deployment

```bash
npm run build   # outputs dist/
```

Deploy `dist/` as a static site and `api/*.ts` as Vercel serverless functions (existing
`vercel.json` rewrites non-API routes to `index.html`). Set `DATABASE_URL` in the host's
environment. `public/sitemap.xml` and `public/robots.txt` point at the current production domain
(`https://look-through.vercel.app`); update them if a custom domain replaces it, and confirm `og:`
metadata in `index.html` if a custom share image is added.

## Brand assets

The supplied “Lookthrough Symbol” artwork (`1.png` full lockup, `2.png` glasses symbol) was trimmed and
converted to transparent black/white PNGs in `public/brand/` (`look-through-lockup*.png`,
`look-through-symbol*.png`) and is used via `src/components/brand/LookThroughLogo.tsx` in the
navigation, dashboard preview, comparison card, footer, privacy page, and as the favicon.

## Asset substitutions (reference is a template)

The reference itself contains placeholder/template content. The following are reproduced from the
reference for layout fidelity and **must be verified/replaced before making public claims**:

- **Metrics & ratings** (200K+ projects daily, 4.9 rating / 300k users, 300K+/500K+/15M+/150K+,
  65k+/24k+/22k+/98%): shown as in the reference; a note under Testimonials flags them as
  reference content. Verify or remove before launch.
- **Testimonials & highlighted quote** (John Matthews, Sarah Collins, David Chen, Olivia Turner,
  Rachel Lewis / Velocity Tech): reference copy, labelled illustrative on the page. Replace with
  approved customer quotes/photos (avatars are initial tiles, no photos are used).
- **Logos** (`logoipsum` wordmarks are the reference's own placeholders): replace with real,
  permissioned customer logos.
- **Team photo** (Andrew / Johnson / Mathew): an illustrated placeholder panel with labelled
  slots — drop in a real team photograph of the same proportions.
- **Dashboard & interface illustrations**: rebuilt as real HTML/CSS (`DashboardPreview.tsx`,
  layered cards, timeline, mini-UIs) so they stay crisp and replaceable; no screenshot is embedded.
- **Phone number** (`+00 0000 000 00`) and office location: reference placeholders — configure
  real details. “Get Direction” opens a generic Google Maps office search.
- **Social links** point at platform roots (linkedin.com, x.com, instagram.com) with
  `aria-label`s noting the company profile URLs still need configuration.
- **Industry tab copy** for Management/Sales/Design/Development and the Planning/Documents tab
  bodies are concise replacement copy written for this rebuild (Marketing tab and Meetings tab
  follow the reference). FAQ answers are likewise concise replacements for the reference questions.
- **Pricing**: Basic/Pro/Enterprise at $10/$25/$39 per member/month with “Start 7-day free trial”
  CTAs, exactly as shown in the screenshot. The Monthly/Yearly switch is functional, but **no
  yearly price is invented** — selecting Yearly keeps the monthly rate and states the yearly total
  is confirmed before payment.
- **Fonts**: Inter Tight + Inter (Google Fonts) with system fallbacks. Inter Display and Switzer
  stacks are declared first in the token chain but are only used if locally available (no
  unlicensed font files are bundled).

## Remaining blockers

1. `DATABASE_URL` must be configured for form persistence (forms degrade honestly to an error state without it).
2. Verify/replace all template metrics, testimonials, logos, team photo, phone/office details, and social profile URLs listed above.
3. Update `public/sitemap.xml` / `public/robots.txt` if a custom domain replaces `https://look-through.vercel.app`.
4. `/privacy-policy` is a placeholder page — replace with the approved policy (counsel-reviewed) before launch.

## Tests

`tests/prismo-landing.test.js` (8 tests) covers: hero rendering (headline, dashboard rows, rating,
no “Prisma” branding), pricing amounts + billing switch + feature lists, all 10 FAQ questions with
the first expanded, industry tabs defaulting to Marketing, contact-form validation (valid/invalid
email/short message/short name), and API-level waitlist submissions — accepted+stored, invalid
email rejected before storage, and unconfigured-inbox `503` with no fake success. The pre-existing
suite (contact endpoint, authorization, migrations) continues to run under `npm test`.
Mobile-menu Escape-to-close, tab arrow-key navigation, and form loading/success/error states are
implemented in the components and were verified manually in a browser at 390/810/1200/1440px.
