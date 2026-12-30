# Design extension verification

Run `npm run studio:presentation:test` for layout parsing, atomic inheritance,
source ownership, custom rendering, and filesystem checks.

For isolated browser verification:

```sh
npx storybook dev -c tools/studio/design/.storybook --port 4321 --host 127.0.0.1 --ci
```

`Verification / Design extensions` provides:

- **Custom Template**: a project shell with selected default Colors, interactive
  TSX Icons, nested Markdown/relative SVG, and isolated HTML with a nested link.
- **Custom Sections**: the same declared blocks inside the standard shell.
- **Entirely Custom**: a standalone template without legacy Design data/blocks.
- **Inherited**: the effective layout from the real workspace.

Check icon-size interaction, relative images and HTML navigation, selected block
order, visible document status, and narrow-screen layout. Custom fixtures live
outside workspace and do not change client documents or the live layout.

Build with `storybook build -c tools/studio/design/.storybook -o <temporary-dir>`
to verify compiled components and copied static sources. This config supplies
its own Tailwind source path and reuses the Studio runtime and build settings.

The framework Interface kit is grouped in the selected Design layout. Its
canonical catalogue is `specimens.ts`; keep titles, categories and required
coverage there. TSX/JSX declarations are read as syntax nodes, and HTML fragments
use `data-specimen` and H3 headings. Only files reachable from the resolved
layout count. Nested groups preserve atomic layer ownership.

Browser verification includes category keyboard navigation and state retention,
form errors, table filters/sorting/pagination, modal focus/Escape, local file
validation, chat send/stop/retry, and the all-category HTML snapshot. Component
examples identify local simulations; they do not establish backend integration.

## Work pages in a new project

The Singlepage layout includes **Рабочие страницы** in **Элементы интерфейса**.
An empty Startup layout inherits this group. A replacement layout owns all its
sources. Keep the framework IDs and titles for the examples that fit the project.
The standard data table remains required unless Design records an omission.

| Specimen       | Try in the guide                                                                                   |
| -------------- | -------------------------------------------------------------------------------------------------- |
| `page-header`  | Open the form, submit a blank name, correct it and check where focus returns.                      |
| `record-cards` | Search, expand a record and switch to the list. Clear an empty search and retry a failed load.     |
| `balance-card` | Switch accounts with the arrow keys. Check that the selected balance and currency change together. |
| `amount-table` | Sort in both directions with details open. Check that every field keeps its label at phone width.  |

At 390 and 1500 CSS pixels, inspect the longest localized headings, focus outlines,
action placement and numeric alignment. Horizontal scrolling belongs inside the
comparison table. The order example uses labelled rows on narrow screens.
