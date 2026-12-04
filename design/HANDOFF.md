# PLK Bolest — website handoff

Build the production website for **Powerlifting Klub Bolest** (Split, Croatia) from the approved design in this package.

- **Language:** all user-facing copy is **Croatian**. Use `<html lang="hr">`. Copy the text verbatim from the reference files and don't translate it.
- **Priority:** mobile first. The site must look and work great at 360–430 px and scale up to desktop.
- **Pages:** `/` (Naslovnica) and `/dizaci` (Dizači: lifter profiles and results).
- **Hosting:** the site goes on ordinary cPanel shared hosting. Output should be **static files** (HTML/CSS/JS + assets) uploadable to `public_html`. The only server-side piece is the contact form (see §7).

---

## 1. Package contents

```
HANDOFF.md                      ← this file
design/home.reference.html      ← approved design, home page (source of truth for copy, layout, CSS)
design/dizaci.reference.html    ← approved design, lifters page
data/lifters.json               ← all lifter + competition data (from OpenIPF, 4 Dec 2026)
assets/logo/                    ← club logo (transparent PNG + SVG)
assets/img/                     ← 12 competition photos, already resized to 1800 px / ~250 KB
assets/lifters/                 ← 4 portrait crops (880×1100, 4:5), one per lifter
assets/video/hero.mp4           ← hero video, H.264 720×1280 vertical, ~60 s, no audio, ~10 MB
assets/video/hero-poster.jpg    ← poster frame for the video
```

### About the reference files
The `design/*.reference.html` files come from a design tool, so they **won't render if opened directly** in a browser. Treat them as a precise spec:

- Everything inside `<helmet><style>` is the real CSS. Reuse it almost as-is: class names, sizes, animations.
- `<x-dc>` is just the root wrapper.
- `{{ name }}` is a template binding filled from `renderVals()` in the `<script type="text/x-dc">` block at the bottom.
- `<sc-for list="{{ items }}" as="x">` is a loop; `<sc-if value="{{ flag }}">` is a conditional.
- `onClick="{{ fn }}"` is an event handler.
- The JavaScript in `class Component` (sorting, chart maths, formatting) is working logic you can port directly.
- Responsive rules use **container queries** (`@container (min-width: 720px)` / `(min-width: 1000px)`) on `.pl` / `.cl`. In production you can switch these to plain media queries at the same breakpoints.
- `--red` / `{{accent}}` = the brand red `#C33529`.

---

## 2. Suggested stack

Use whatever you're fastest in that outputs static files. The recommended default is **Astro** (or Vite + vanilla JS), because:

- Both pages can be pre-rendered from `data/lifters.json` at build time, which is fast and good for SEO.
- `/dizaci` needs a small client-side island (sorting, lifter switch, chart metric toggle). Vanilla JS, Preact or Alpine are all fine.
- `npm run build` gives you a `dist/` folder that uploads straight to cPanel.

No CMS and no database.

---

## 3. Design tokens

| Token | Value | Use |
|---|---|---|
| `--bg` | `#0A0A0B` | page background |
| `--surface` | `#0F0F11` / `#111113` / `#141417` | cards, panels (light → lighter) |
| `--line` | `#1E1E22`, `#232327`, `#2A2A2F` | borders, dividers |
| `--text` | `#F4F1EC` | primary text |
| `--text-2` | `#C9C6C1` | body/lead text |
| `--muted` | `#A3A3A8` | labels, meta (passes 4.5:1 on bg) |
| `--red` | `#C33529` | brand red (taken from the logo): buttons, accents, ticker, join section |
| `--red-bright` | `#E5483B` | small red text on dark (kickers) |
| medals | gold `#E8B931`, silver `#C9CDD3`, bronze `#C07A45` | placement badges |

**Fonts** (Google Fonts, both include Croatian characters č ć š ž đ):

- **Anton** for display: headings, big numbers, wordmark. Always uppercase, `line-height: .92`.
- **Inter** 400/500/600/700 for everything else.

**Radii:** buttons 999px (pill), cards 16–22px, large panels 24–28px.
**Tap targets:** ≥ 44–48px.
**Max content width:** 1240px, side padding 20px (mobile) → 40px (≥720).
**Easing:** `cubic-bezier(.2,.8,.2,1)` for almost all motion.

---

## 4. Home page `/` — sections in order

1. **Sticky nav.** Logo + "BOLEST" wordmark; links: Klub, Dizači (`/dizaci`), Rezultati, Galerija, Kontakt; red "Učlani se" pill. Below 1000px, show a burger that opens a full-width menu with big Anton links (drop-in animation). Blurred translucent background.
2. **Hero.** Kicker "Powerlifting klub · Split", H1 "SNAGA JE / ZARAZNA." (red full stop; each line slides up from a mask, staggered), lead paragraph, buttons "Pridruži se klubu" → `#uclani-se` and "Upoznaj dizače" → `/dizaci`.
   - **Mobile:** `hero.mp4` is a full-bleed background with a dark bottom scrim; the text sits at the bottom.
   - **Desktop (≥1000):** two columns, text left and the video in a 400×700 rounded frame right, with a caption bar ("Andrija Juginović · 15. Državno prvenstvo · 2026." / "662,5 kg total"). A huge outlined "BOLEST · BOLEST · BOLEST" watermark drifts slowly behind.
   - The video needs `autoplay muted loop playsinline` plus `poster`. Under `prefers-reduced-motion`, show only the poster.
3. **Red ticker.** Rotated −1.2°, infinite marquee: "Čučanj ✕ Potisak s klupe ✕ Mrtvo dizanje ✕ Split ✕ IPF Classic ✕ Bolest ✕".
4. **Stats grid** (2 cols mobile, 4 desktop). Compute these from `lifters.json`, don't hard-code them:
   - number of lifters (4);
   - total competition entries (29, i.e. all rows);
   - first places (5);
   - best club total (662,5 kg).
5. **O klubu** (`#klub`). Headline "Bolest nije dijagnoza. To je stanje uma.", a lead saying it's a competition club (not a gym) whose members train mostly at Fitness centar Joker in Split, three numbered value cards, and a collage of two overlapping photos.
6. **Naši dizači** (`#dizaci`). Four cards with portrait (photo zooms on hover, card lifts with red border), name, class · division, PB total, GL points, "Pogledaj profil" → `/dizaci?dizac=<slug>`.
7. **Zadnje natjecanje** (`#rezultati`). Panel with a grayscale photo under a dark overlay: "15. Državno prvenstvo za seniore", "6.–8. 11. 2026. · HPLS · Classic", then the four lifters ranked by place with their lifts and totals. Generate this from the **most recent competition date** in the data.
8. **Galerija** (`#galerija`). Auto-scrolling horizontal marquee of photos (pauses on hover); two black-and-white images turn colour on hover.
9. **Učlani se** (`#uclani-se`). Big red panel, faint logo in the corner, heading "Zaraza se širi. Pridruži se.", short text, contact form (see §7). On success, swap in a "Hvala!" message.
10. **Footer** (`#kontakt`).
    - Logo + "Powerlifting klub Bolest" + HPLS/IPF line.
    - **Kontakt:** `mailto:bolestklub@gmail.com`.
    - **Treniramo:** Fitness centar Joker, Split · Zagreb.
    - **Prati nas:** Instagram `@plkbolest` → https://www.instagram.com/plkbolest/.
    - Bottom row: "© 2026. Powerlifting klub Bolest" · "Rezultati: OpenIPF.org".

The design deliberately has **no** training-schedule, gym-address, membership-fee or phone fields. The club is not a gym. Don't add them.

---

## 5. Lifters page `/dizaci`

- **Nav:** logo + "Naslovnica" back pill.
- **Header:** kicker "Članovi kluba", huge H1 "DIZAČI", intro text, and a pill with a pulsing green dot: "Podaci s OpenIPF.org · ažurirano <date>". Use the data's `retrieved` date, formatted in Croatian.
- **Sort chips:** Total (default) · GL bodovi · Abecedno (`localeCompare(…, 'hr')`).
- **Lifter rail:** horizontal scroll-snap carousel on mobile, 2 cols ≥720, 4 cols ≥1000. Each item shows avatar, name, class · division, rank #, and the sort metric. The selected one gets a red border.
  - Selection should be reflected in the URL (`?dizac=andrijajuginovic`) so profiles are linkable.
  - Default to the first lifter in the current sort.
- **Profile panel:**
  - portrait (full-width on mobile, 260 px column ≥720);
  - division kicker, name (surname in red), "OpenIPF profil ↗" button;
  - four fact tiles: Kategorija, Tjelesna masa, Natjecanja, Medalje (places 1–3).
- **PB tiles:** Čučanj, Potisak s klupe, Mrtvo dizanje, **Total** (red, emphasized), GL bodovi. Each has a bar showing % of the club's best in that lift (width animates on change). The note says "Najbolji u klubu" or "NN% klupskog maksimuma".
- **"Napredak" chart:** inline SVG line + area chart over time with a metric toggle (Total / Čučanj / Potisak / Mrtvo / GL).
  - Rules (see `buildChart()` in the reference): Total and GL use only full SBD meets; single lifts include single-lift events; when several entries share a date, keep the max.
  - Label the first, best and latest points; show year ticks.
  - Below the chart: "Prvi / Najbolji / Napredak".
  - The line draws in on load.
- **"Najbolji nastup":** the full meet with the highest GL.
- **"Povijest natjecanja":** every entry, newest first.
  - Each row shows date, competition, tags ("Potisak"/"Mrtvo" for single-lift events, "EPF" for international), and meta (division · class · bodyweight · federation, country).
  - Lift chips Č / P / M / Total / GL, plus a placement badge with gold/silver/bronze colours for 1–3.
  - On desktop this is a 4-column row; on mobile it stacks.

---

## 6. Data & OpenIPF import

`data/lifters.json` holds everything the site needs. Schema per competition:

`date, competition, place, division (Open|Juniors|Sub-Juniors), weightClass, bodyweight, squat, bench, deadlift, total, goodlift, federation, country, event (SBD|B|D)`

`null` means that discipline wasn't contested.

**Display mappings:**

- Division labels: `Open → Seniori`, `Juniors → Juniori`, `Sub-Juniors → Kadeti`.
- Numbers use a Croatian decimal comma: `662,5`.
- Dates use the format `6. stu 2026.`, with months `sij velj ožu tra svi lip srp kol ruj lis stu pro`.

**Keeping data fresh.** The club wants results pulled from OpenIPF. Write a small build-time script, e.g. `npm run update-data`, that regenerates `lifters.json` for the slugs:

`rinozupa, rinocala, jureljulj, andrijajuginovic`

1. **Preferred source:** OpenIPF's per-lifter CSV export (the "Download as CSV" link on each `https://www.openipf.org/u/<slug>` page). It returns every entry with all attempts. **Check OpenIPF's robots.txt and terms before automating requests.** Make the script polite (run it manually or at most daily), cache the result, and never fetch at page-view time.
2. **Fallback:** OpenIPF/OpenPowerlifting publish a bulk CSV data dump (see openpowerlifting.org → Data). Filter it by the lifter names.
3. Map CSV columns `Best3SquatKg, Best3BenchKg, Best3DeadliftKg, TotalKg, Goodlift, Place, Division, WeightClassKg, BodyweightKg, Federation, MeetCountry, MeetName, Date, Event` to the schema above. Ignore disqualified/guest entries unless they appear on the lifter's page.
4. Adding a new club lifter should only require adding their slug and a portrait in `assets/lifters/`.

**Data caveats:**

- A few of Rino Čala's competition names were re-translated into Croatian by hand, e.g. "Cibalae Open Cup" and "1. Sukošan Raw kup u powerliftingu i bench pressu". The CSV import will fix these with the official `MeetName`.
- Rino Čala's weight classes were derived from his bodyweight; the CSV will give the official class.

---

## 7. Contact form

Fields:

- Ime i prezime (required)
- E-mail ili mobitel (required)
- Natjecateljsko iskustvo, a select with:
  - "Treniram, ali se još nisam natjecao"
  - "Već se natječem"
  - "Tek počinjem s powerliftingom"
- Poruka (optional)

Submit button: "Pošalji prijavu".

Deliver submissions to **bolestklub@gmail.com**. On cPanel, either use a small PHP endpoint (`mail()` or SMTP via PHPMailer) with a honeypot field and basic rate limiting, or use a form service such as Formspree or Web3Forms. Validate on both client and server.

Messages:

- Success: "Hvala! Javit ćemo ti se u najkraćem roku s detaljima o učlanjenju u klub."
- Error: show a Croatian message and offer the e-mail address.

---

## 8. Motion (all must respect `prefers-reduced-motion: reduce`)

- Hero H1: lines rise from an overflow mask, 1s, second line delayed .12s. Lead and buttons fade up with .35s/.5s delay.
- Desktop hero: watermark drifts (30s, alternate); video frame fades in with a soft red glow shadow.
- Ticker marquee: 26s linear infinite. Gallery marquee: 70s, paused on hover.
- Scroll reveal on sections and cards (`.rv`): fade + 14px rise. Use CSS `animation-timeline: view()` where supported, with an `IntersectionObserver` fallback.
- Hover:
  - buttons lift 2px and the arrow nudges right;
  - lifter cards lift 6px and get a red border, photo scales 1.06;
  - gallery images change grayscale → colour.
- Lifters page: chart line draws in (stroke-dashoffset, 1.6s); PB bars animate width (.9s); profile photo fades in on change.

---

## 9. Performance, SEO, accessibility

- Serve images as responsive `srcset` (AVIF/WebP + JPEG fallback) and lazy-load everything below the hero.
- The hero video is ~10 MB. Also produce a smaller mobile encode (~540 px wide, CRF 30, or WebM/AV1), use `preload="metadata"`, and show the poster on slow connections or when Save-Data is on.
- Each page gets its own `<title>` and meta description in Croatian, Open Graph image (logo or hero poster), and favicon from the logo.
- Add JSON-LD `SportsOrganization` (name, sport: Powerlifting, address: Split, email, Instagram `sameAs`).
- Accessibility:
  - semantic landmarks;
  - real `<button>`/`<a>`;
  - `aria-pressed` on toggles;
  - `aria-label` on the burger;
  - alt text on all photos (Croatian);
  - visible focus styles;
  - text contrast ≥ 4.5:1 (already true for the palette above).
- Lighthouse target: ≥ 90 on mobile for Performance, Accessibility, Best Practices and SEO.

## 10. Acceptance checklist

- [ ] Matches the reference designs at 390 px and 1440 px.
- [ ] All copy in Croatian, matching the reference files.
- [ ] Home stats and "Zadnje natjecanje" are computed from `lifters.json`.
- [ ] `/dizaci` has working sort, lifter switching (with URL param), chart metric toggle, and the full history list.
- [ ] Contact form delivers to bolestklub@gmail.com, with a success state.
- [ ] `npm run update-data` refreshes the data from OpenIPF.
- [ ] Static build uploads to cPanel `public_html` and works without a Node server.
