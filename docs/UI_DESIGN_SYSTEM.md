# UI Design System

## Product character
An internal compensation workflow tool: precise, calm, trustworthy and operationally useful, not a marketing landing page.

## Strict Anti-Vibe-Coding Rules
- Never use purple gradients or unnecessary gradients.
- Never use pill-shaped buttons (use standard functional button radii of 6px to 10px).
- Never use fake reviews, fake metrics, or fake customer counters.
- No vague hero text; write crisp, operational headings and microcopy.
- No emoji icons; use one clean, maintained functional SVG icon library.
- No em dashes in copy, microcopy, or documentation.
- No over-the-top scroll animation, cursor animation, or gratuitous motion.
- Never use AI slop photos or AI slop copy.

## Visual principles
- Neutral surfaces, dark navy primary (`#0A1628`), vibrant electric orange accent (`#F26522`).
- Light mode is the default. The sidebar theme control saves explicit choices in the current browser.
- Semantic colors used sparingly: green success, amber warning, red error/blocked, sky blue info, purple accent.
- Spacing scale: 4/8/12/16/24/32.
- Consistent typography and one maintained icon library.
- Prefer readable data tables when they communicate better than charts.
- Responsive, keyboard accessible, visible focus states and semantic HTML.

## Color Tokens (see `frontend/src/styles/tokens.css` and `colors.js`)

### Brand Orange (Primary Accents & Actions)
- Main Orange: `#F26522`
- Hover Orange: `#FF7D35`
- Deep Orange (Active/Pressed): `#E8581A`
- Orange Tint: `rgba(242, 101, 34, 0.15)`

### Dark Mode
- App Background: Deep Midnight Navy (`#0A1628`)
- Panel / Card Background: Midnight Navy Mid (`#112240` / `rgba(17, 34, 64, 0.72)`)
- Primary Text: Crisp Soft White (`#E8EDF5`)
- Secondary Text: Muted Blue-Grey (`#8FA3C0`)
- Muted/Disabled Text: Deep Grey-Blue (`#64748B`)
- Border / Dividers: Translucent border (`rgba(255, 255, 255, 0.08)`)
- Input Field Background: Semi-transparent dark tint (`rgba(255, 255, 255, 0.03)`)

### Light Mode (Default)
- App Background: Soft Slate Grey (`#F8FAFC`)
- Panel / Card Background: Pure White (`#FFFFFF` / `rgba(255, 255, 255, 0.85)`)
- Primary Text: Dark Charcoal Slate (`#0A1628`)
- Secondary Text: Slate Grey (`#475569`)
- Muted/Disabled Text: Light Grey (`#94A3B8`)
- Border / Dividers: Faint neutral border (`rgba(0, 0, 0, 0.08)`)
- Input Field Background: Light off-white (`#F9FAFB`)

### Status & Metric Accent Colors
- Success / Online: Emerald Green (`#16A34A` / `rgba(22, 163, 74, 0.10)`)
- Warning / Alert: Amber Gold (`#F59E0B` / `rgba(245, 158, 11, 0.10)`)
- Error / Destructive: Crimson Red (`#E53935` / `rgba(229, 57, 53, 0.10)`)
- Info / Blue: Sky Blue (`#38BDF8` / `rgba(56, 189, 248, 0.10)`)
- Accent / System: Purple (`#A855F7` / `rgba(168, 85, 247, 0.10)`)

## Layout and states
- Role-appropriate navigation.
- Page header with title, context and primary action.
- Tables support search, filters, sorting, pagination, loading, empty and error states.
- Forms show inline validation.
- Confirm destructive actions.
- Handle permission denied, network errors, success, partial import errors, closed grading windows and unsaved changes.

## Data quality
Use fictional, clearly labelled seed data. Never invent production metrics. Mark policy settings Draft/Unapproved until confirmed. Use consistent date, currency and percentage formatting.

## Launch Criteria
Do not launch the portal until all of the following requirements are fulfilled:
1. Custom domain connected and verified.
2. Professional site favicon installed.
3. All "Made with AI" labels, generator badges, and template tags completely removed.
4. Privacy Policy page implemented.
5. Terms and Conditions page implemented.
6. Make no mistakes and follow Krishanu belts.
