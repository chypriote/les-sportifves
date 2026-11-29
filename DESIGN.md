# DESIGN.md

Design tokens of the app (direction "Terrain", chosen in #33). Source of truth for the values: `app/app.css`. Rules and component notes: `docs/design.md`.

Tiers: primitive (raw value) → semantic (role, switches with the theme) → component (use in one component). Code uses semantic tokens only, never a primitive.

## Themes

- Light: all signed-in pages (Adherent and Admin). Default in `:root`.
- Dark: public pages. The `.public` class overrides the semantic tokens.
- The navbar and the Admin sidebar use the `nav` tokens in both themes.

## Primitives

| Token | Value | Note |
|---|---|---|
| `navy.900` | `#082533` | Navbar, footer, sidebar |
| `navy.800` | `#0B2F41` | Logo navy |
| `navy.700` | `#124259` | |
| `navy.600` | `#1D5470` | |
| `navy.500` | `#2E6B88` | |
| `navy.400` | `#17506B` | |
| `navy.ink` | `#0B2D42` | |
| `mint.500` | `#3BAA74` | Logo green |
| `mint.300` | `#5FD39A` | |
| `mint.700` | `#1F7A52` | |
| `mint.800` | `#17573A` | |
| `mint.200` | `#D4EFE1` | |
| `mint.100` | `#DFF2E8` | |
| `mint.950` | `#04200F` | |
| `gray.50` | `#F4F6F7` | |
| `gray.100` | `#E3E8EB` | |
| `gray.300` | `#C9D3D8` | |
| `gray.600` | `#5B6B75` | |
| `white` | `#FFFFFF` | |
| `ice` | `#EAF4F2` | |
| `fog` | `#8FB0BC` | |
| `sun.100` | `#FFF0C2` | |
| `sun.800` | `#6E4B00` | |
| `olive.800` | `#4A4313` | |
| `sun.300` | `#F2E26B` | |

## Semantic colours

| Token (CSS var) | Light | Dark (`.public`) |
|---|---|---|
| `bg` | `gray.50` | `navy.800` |
| `surface` | `white` | `navy.700` |
| `line` | `gray.100` | `navy.600` |
| `field-line` | `gray.300` | `navy.500` |
| `ink` | `navy.ink` | `ice` |
| `mute` | `gray.600` | `fog` |
| `selected` | `mint.100` | `navy.400` |
| `pill` | `mint.200` | `mint.500` |
| `pill-ink` | `mint.800` | `mint.950` |
| `warn` | `sun.100` | `olive.800` |
| `warn-ink` | `sun.800` | `sun.300` |
| `accent` | `mint.500` | `mint.500` |
| `accent-ink` | `mint.950` | `mint.950` |
| `accent-text` | `mint.700` | `mint.300` |
| `nav` | `navy.900` | `navy.900` |
| `nav-line` | `navy.600` | `navy.600` |
| `nav-ink` | `ice` | `ice` |

## Typography

| Token | Value |
|---|---|
| `head` | Barlow Condensed 900, uppercase; fallback `"Arial Narrow", sans-serif` |
| `body` | Work Sans 400 to 700; fallback `system-ui, sans-serif` |

Sizes: hero title 68px (53px on phone), section title 34px, card title 26px, body 14px, label 11px uppercase with letter spacing. Space under titles: page and section 24px, card 12px, hero 22px.

## Shape

| Token | Value | Use |
|---|---|---|
| `radius.field` | 6px | Buttons, form fields |
| `radius.card` | 8px | Cards |
| `radius.pill` | 999px | Pills |

No shadows. Cards and fields use a 1px border.

## Component tokens

Each maps to a semantic token.

| Token | → Semantic |
|---|---|
| `button.bg` | `accent` |
| `button.text` | `accent-ink` |
| `button.secondary.border` | `ink` (1.5px) |
| `card.bg` | `surface` |
| `card.border` | `line` |
| `table.header.line` | `ink` |
| `table.row.line` | `line` |
| `table.row.selected` | `selected` |
| `field.border` | `field-line` |
| `field.label` | `mute` |
| `pill.positive` | `pill` / `pill-ink` |
| `pill.warning` | `warn` / `warn-ink` |
| `navbar.bg` | `nav` |
| `navbar.border` | `nav-line` |
| `navbar.text` | `nav-ink` |

## Notes

- `body` and `.page` in `app.css` still hardcode `#f4f6f7` and `#0b2f41`. They do not use `bg`.
- No spacing scale exists. Spacing is set per rule in `app.css`.
