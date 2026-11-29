# Design: Terrain

The visual direction Nico chose in #33. It follows the association's logo and Instagram feed: navy, mint green, bold condensed titles, team photos. #38 applies it to the shared components.

Mockups: https://claude.ai/artifact/Ft7w426FqBCLfLKYFjUF52 (tab "A · Terrain").

## Surfaces

- Public pages (visitors, no sign-in): dark navy background.
- Signed-in pages (Adherent and Admin): light grey background, because they are table heavy. The navbar and the Admin sidebar stay dark navy.

## Colours

Dark surface (public pages):

| Token | Hex | Use |
|---|---|---|
| `bg` | `#0B2F41` | Page background (the logo's navy) |
| `nav` | `#082533` | Navbar, footer, admin sidebar |
| `surface` | `#124259` | Cards, event rows |
| `line` | `#1D5470` | Borders, navbar bottom line |
| `ink` | `#EAF4F2` | Text |
| `mute` | `#8FB0BC` | Secondary text |
| `accent` | `#3BAA74` | Buttons, active navigation, pills (the logo's green) |
| `accent-ink` | `#04200F` | Text on `accent` |
| `accent-text` | `#5FD39A` | Green text and dates on navy |
| `warn` / `warn-ink` | `#4A4313` / `#F2E26B` | Warning pill (for example "Liste d'attente") |

Light surface (signed-in pages):

| Token | Hex | Use |
|---|---|---|
| `bg` | `#F4F6F7` | Page background |
| `surface` | `#FFFFFF` | Tables, forms |
| `line` | `#E3E8EB` | Row and card borders |
| `ink` | `#0B2D42` | Text, table header underline |
| `mute` | `#5B6B75` | Secondary text, labels |
| `selected` | `#DFF2E8` | Selected row |
| `pill` / `pill-ink` | `#D4EFE1` / `#17573A` | Positive pill (for example "Payée") |
| `warn` / `warn-ink` | `#FFF0C2` / `#6E4B00` | Warning pill (for example "En attente") |

## Fonts

Both from Google Fonts.

- Titles: Barlow Condensed 900, uppercase. Fallback: `'Arial Narrow', sans-serif`.
- Text, labels, buttons: Work Sans 400 to 700. Fallback: `system-ui, sans-serif`.
- Sizes in the mockups: hero title 68px (53px on phone), section title 34px, card title 26px, body 14px, labels 11px uppercase with letter spacing.
- Space under titles: section and page titles 24px, card titles 12px, hero title 22px before its text.

## Components

- Navbar: `nav` background, 1px `line` bottom border, round logo 36px, links in Work Sans 600, primary button on the right. Sticky, with a light shadow (`shadow-bar`). It is the only shadow in the app.
- Button: `accent` background, `accent-ink` text, Work Sans 700, 6px corners, no shadow. Secondary button: transparent with a 1.5px `ink` border.
- Card: `surface` background, 1px `line` border, 8px corners, no shadow.
- Pill: fully rounded, Work Sans 700 11px.
- Table: uppercase 11px headers, header underline, 1px row lines, selected row in `selected`.
- Form field: label above in uppercase 11px `mute`, field with 1px border and 6px corners.
- Admin layout: dark sidebar (200px) with the active item in `accent`, list in the middle, edit form on the right.
- Hero: title on the left with the team photo on the right; stacked on phone with a full-width button.

## Assets

Nico supplied the logo and the header photo in the project thread (project files: `design/logo.png`, `design/header-photo.png`). #38 adds them to the app.
