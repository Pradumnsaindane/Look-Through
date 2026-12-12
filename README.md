# Prisma Task-Management Marketing Website

A complete, production-quality responsive website for the Prisma task-management platform, built with Next.js (via Create React App pattern), TypeScript, and Tailwind CSS.

## Overview

This project recreates the Prisma task-management marketing website as a responsive, accessible web application with 15+ sections matching the visual fidelity of the reference screenshots. The website features:

- Floating white navigation with Prisma brand
- Centered hero with pastel gradient border and browser-framed dashboard
- Trusted-brand logo strip
- Alternating feature layouts
- Pain-point statement with performance metrics
- Asymmetric testimonial grid
- Three pricing cards ($10, $25, $39)
- About section with team imagery
- Side-by-side comparison
- Dark product-overview with layered dashboard
- Industry use-case tabs
- Contact form with validation
- Expandable FAQ
- Dark closing trial CTA
- Multi-column footer

## Setup

```bash
# Install dependencies
npm install

# Type check
npm run typecheck

# Lint
npm run lint

# Format check
npm run format:check

# Run tests
npm test

# Build for production
npm run build

# Start development server
npm run dev
```

## Environment Variables

The following environment variables are needed for the contact form server-side integration:

| Variable | Description | Default |
|----------|-------------|---------|
| `DATABASE_URL` | Neon database connection string for contact form submissions | Required |

The contact form at `/api/contact` expects a POST request with JSON body:
```json
{
  "name": "string",
  "email": "string",
  "company": "string (optional)",
  "topic": "string",
  "message": "string",
  "website": "string (honeypot, should be empty)"
```

If `DATABASE_URL` is not set or the database is unavailable, the form reports an unconfigured inbox instead of pretending success.

## Integration Configuration

To enable contact form submissions:

1. Set up a Neon PostgreSQL database
2. Set `DATABASE_URL` in your `.env` file
3. The `/api/contact` endpoint will:
   - Validate all fields (name min 2 chars, valid email, message min 20 chars)
   - Reject spam submissions (honeypot field filled in)
   - Store valid submissions and return a reference ID
   - Report errors transparently (no fake success confirmations)

## Asset Substitutions

The following assets can be replaced if needed:

| Asset | Current Path | Description |
|-------|-------------|-------------|
| Dashboard preview | `src/components/landing/HeroSection.tsx` | Browser-framed task dashboard - can be replaced with custom illustration |
| Logo | `src/components/brand/LookThroughMark.tsx` | Prisma wordmark - replace with your own |
| Team photos | `src/components/landing/AboutSection.tsx` | Placeholder avatars - replace with real team photos |
| Customer testimonials | `src/components/landing/ProofSection.tsx` | Verified customer quotes - add approved content |
| Feature illustrations | `src/components/ui/marketing-feature-bento.tsx` | Product tour illustrations - replace with Prisma-specific content |

## Design Tokens

The website uses custom Prisma design tokens in `src/index.css`:

- **Brand palette**: Warm off-white (`#faf9f7`) and light-gray surfaces with pastel accents (peach `#ffd1b3`, pink `#f8b4c7`, lavender `#d0bbff`)
- **Typography**: Inter Tight, Inter Display, and Switzer fonts
- **Gutters**: 40px desktop, 30px tablet, 16px mobile
- **Section padding**: 100px desktop, 80px tablet, 50px mobile
- **Colors**: Ink `#0d0d0d`, muted `#6b6b6b`, accent-peach `#ffd1b3`

## Responsive Breakpoints

The website responds at four key viewport widths:

- **390px** (phone): 16px gutters, 50px section padding, single-column layout
- **810px** (tablet): 30px gutters, 80px section padding, multi-column grid
- **1200px** (desktop): 40px gutters, 100px section padding, full feature grid
- **1440px** (large desktop): Full-width layout, maximum content width

## Accessibility

- Semantic HTML with proper heading hierarchy
- Visible focus states (2px solid accent, 3px outline-offset)
- Keyboard-navitable mobile menu (Escape to close)
- Reduced-motion support (disables entrance animations)
- ARIA labels on navigation, tabs, and form controls
- Sufficient contrast (ink on off-white surface)
- Form validation with clear error messages
- Label association for all inputs

## Known Blockers

- Contact form requires `DATABASE_URL` to persist submissions
- Dashboard preview illustration is product-specific and may need replacement
- Customer testimonials require customer approval before publishing
- No annual pricing support (only monthly billing shown)
- Dark mode requires separate theme toggle implementation

## Tests

All 26 existing tests pass. The test suite covers:
- Contact endpoint method validation
- Payload validation before storage
- Cross-origin and honeypot submission rejection
- Valid submission storage and reference return
- Unconfigured inbox handling (no fake success)

## Component Summary

| Component | Purpose |
|-----------|---------|
| `LandingNav` | Floating navigation with brand, section links, Join Waitlist (outline), Contact Us (primary) |
| `HeroSection` | Centered hero with pastel gradient, task dashboard illustration, CTA |
| `StorySection` | "How Prisma works" three-step accordion |
| `FeatureLab` | Interactive feature exploration with tabbed interface |
| `MarketingFeatureBento` | Product capabilities tour with interactive panels |
| `PainPointSection` | Centered pain-point statement with metrics row |
| `ProofSection` | Asymmetric testimonial grid with verified customer quotes |
| `AboutSection` | Team imagery and company statistics |
| `ComparisonSection` | Side-by-side Prisma vs. traditional tools |
| `DarkProductSection` | Dark-themed product overview with layered dashboard |
| `IndustrySection` | Selectable industry tabs with corresponding content |
| `PricingSection` | Free ($10), Pro ($25), Enterprise ($39) plan cards |
| `PainPointSection` | Centered pain-point with gradient-emphasized words |
| `FaqSection` | Expandable FAQ with accordion interaction |
| `ContactSection` | Form with validation, loading, success, and error states |
| `TrialCtaSection` | Dark closing trial CTA |
| `LandingFooter` | Multi-column footer with legal, resources, and legal notes |
