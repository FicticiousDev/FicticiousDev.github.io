# Style guide

The visual identity for ficticiousdev.github.io: dark, cool graphite with a pastel-blue accent, a technical grotesque and mono type, and a game-menu way of browsing projects. This folder starts with an underscore, so GitHub Pages (Jekyll) never publishes it.

## Principles

1. **The work is the hero.** Real screenshots lead. Chrome stays thin, flat and out of the way.
2. **One accent.** Pastel blue marks what you can act on: links, the active item, focus. Status colours carry meaning only.
3. **Specific over generic.** Write in first person about real decisions. No slogans ("Building worlds. Solving problems.").
4. **Game-menu feel.** Numbered entries, an attract-mode hero, a level-select project list. It should feel like a title screen, without pretending to be one.
5. **Light on the wire.** Static files, no frameworks, embeds load on demand, and images are at most 1600px wide.

### Avoid (the "AI look")
- Purple and blue gradients, neon glows, glowing borders, glassmorphism and blur
- Centred hero + three-icon feature grid + gradient CTA
- 3D card tilt, floating-particle backgrounds, cursor trails (the background layer below is deliberately grid-bound and faint)
- Emoji as icons, and title-cased marketing copy
- Drop shadows used as decoration
- On-page keyboard hints for shortcuts that only work after focusing something

## Colour

### Neutrals and accent
| Token | Hex | Role |
|---|---|---|
| `--ink-900` | `#0D0F12` | Page background |
| `--ink-800` | `#15181C` | Raised panels, dialog |
| `--ink-700` | `#1D2126` | Hover rows, inputs |
| `--line` | `#2A2F36` | 1px hairlines and dividers |
| `--bone` | `#E4E8EE` | Primary text |
| `--stone` | `#9AA3AE` | Secondary text (about 7.5:1 on ink-900) |
| `--ash` | `#5C6570` | Inactive list items. Only at 24px and above |
| `--accent` | `#8EC3F0` | Pastel blue: links, active item, focus ring, list numbers, section numbers |

For a pastel-green variant, set `--accent` to `#9AD8B6`. Everything else follows.

### Status pastels
| Token | Hex | Status |
|---|---|---|
| `--mint` | `#93D8B0` | Released |
| `--sea` | `#86D0CC` | Jam entry |
| `--ember` | `#F0A07C` | In progress, and the construction hazard stripes |
| `--lilac` | `#B9A8F2` | Design (hollow dot) |
| `--sand` | `#D8C48F` | Paused (hollow dot) |
| `--rose` | `#E79E9E` | Shelved |

Gradients are only used as scrims over screenshots so text stays readable.

## Typography

| Role | Face | Size | Notes |
|---|---|---|---|
| Display (h1) | Archivo 700 | `clamp(2.6rem, 5.6vw, 5rem)` | Line-height 1.0, tracking −0.03em. One accent word in `--accent`, not italic |
| Section title | Archivo 700 | `clamp(2rem, 4vw, 3.25rem)` | Tracking −0.025em. Preceded by a mono section number |
| Project list | Archivo 600 | `clamp(1.75rem, 3.4vw, 2.75rem)` | Inactive entries in `--ash`, active in `--bone` |
| Card and dialog titles | Archivo 600 | 1.3–2.75rem | |
| Body | Archivo 400/500 | 1rem / 1.65 | Max line length about 64ch |
| Label | JetBrains Mono 400/500 | 0.75rem, uppercase, 0.12em tracking | Nav, metadata, tags, status |

Use sentence case everywhere except mono labels.

## Layout and spacing

- Content max-width is 1240px. Gutters are 16px on mobile and 32px from 768px up.
- Spacing scale: 4 / 8 / 12 / 16 / 24 / 32 / 48 / 72 / 112.
- Sections are numbered: `01 About`, `02 Work`, `03 Toolkit`, `04 Contact`.
- Compositions are asymmetric (for example 5/7 columns), never centred stacks.
- Radius is 2px on controls and 0 on images. Borders are 1px `--line`. There are no shadows.
- The background is a live canvas layer (`js/bg.js`) behind all content. See *Background layer* below.

## Background layer

One fixed `<canvas>` at `z-index: -1`, so panels, cards and the header always sit above it.

- **Dot grid:** 28px pitch, 1.4px dots in `--bone` at 5.5% alpha. It drifts at 15% of scroll speed so it feels attached to the page.
- **Signals:** at most 5 at once, one spawned about every 1.1s. Each is a short pastel-blue trace that runs along the grid lines at 70–130 px/s, turns 90° at random intersections, and fades in and out over 2.6–4.8s. Peak alpha is about 0.32, plus a 3px head.
- **Cursor light:** a 420px radial glow in `--accent` (7.5% at the centre) that eases toward the mouse, and grid dots within 200px brighten toward the accent. It's mouse-only, so touch devices get the grid and signals without a light.
- **Behaviour:** it pauses when the tab is hidden. Under `prefers-reduced-motion` it's a static grid, without signals or easing, and the light jumps to the cursor.

Keep it subtle. If anything on the layer draws the eye away from the content, turn it down.

## Status system

Every project shows a mono status tag with a coloured dot.

| Status | Tag | Colour | Where it appears |
|---|---|---|---|
| `released` | RELEASED | mint | Playable now |
| `jam` | JAM ENTRY | sea | Playable now |
| `in-progress` | IN PROGRESS | ember | In development |
| `design` | DESIGN | lilac, hollow dot | In development |
| `paused` | PAUSED | sand, hollow dot | Archive, or Playable now if it has a link and an image |
| `shelved` | SHELVED | rose | Archive, or Playable now if it has a link and an image |

Projects can show a phase track: **Concept → Design → Prototype → Production → Polish → Released**. Completed segments are ember, and the final segment is mint for Released. **Jam entry** also fills the track, with a sea-green final segment. **Shelved** sits outside the sequence: the track is empty and the label is rose. A phase is optional, and with "None" no track is shown.

### Construction placeholder (template for new projects)
Every project without a screenshot, including every new project made in the editor, automatically gets the under-construction placeholder. It has ember and charcoal hazard stripes over a pastel-blue blueprint grid, with "Under construction", the project name and its phase. It's generated from the project data, so it always shows the current name and phase. The editor shows it in the screenshots area until the first image is added.

An editable copy lives at `images/placeholder-template.svg` (1600×900) for when you want it as a real image. Archive rows use a mini version (grid plus a stripe).

## Components

- **Level-select browser** (Playable now): a numbered list on the left and a preview stage on the right. Hover or keyboard focus changes the preview, and Enter or click opens the detail dialog. On screens under 900px it becomes stacked rows with thumbnails.
- **Dev card** (In development): image or placeholder, status, phase track, summary.
- **Archive row**: one hairline row per project with a thumbnail (or the mini placeholder), title, category and status.
- **Detail dialog**: a native `<dialog>` with a gallery, description, platforms, tech and links. itch.io and CodePen embeds load only when it opens.
- **Chips**: filters and toolkit, with 1px `--line` borders. When active they get an accent border and bone text.

## Motion

| What | Duration | Easing |
|---|---|---|
| Hover and focus colour | 180ms | ease-out |
| Preview crossfade | 400ms | ease |
| Section reveal (once, 12px rise) | 600ms | cubic-bezier(.2,.7,.2,1) |
| Attract-mode cycle | 5s per image | crossfade |
| Cursor light follow | continuous | exponential ease toward the pointer |
| Background signals | 2.6–4.8s each | fade in 15%, fade out last 25% |

Everything collapses to instant under `prefers-reduced-motion: reduce`.

## Voice

First person, plain and specific. Say what was built, what was learned, and what changed. Short summaries are a single sentence with no trailing hype.

## Brand mark

A "CP" monogram in Archivo Bold inside a 1px square frame with a small pastel-blue bar, used for the header and favicon (`images/favicon.svg`).
