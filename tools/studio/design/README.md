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
| `record-cards` | Search, switch views, clear an empty search and retry a failed load.                               |
| `balance-card` | Switch accounts with the arrow keys. Check that the selected balance and currency change together. |
| `amount-table` | Sort both ways. Quantity stays visible and the row does not expand on click.                       |

At 390 and 1500 CSS pixels, inspect the longest localized headings, focus outlines,
action placement and numeric alignment. Horizontal scrolling belongs inside the
comparison table. The order example uses labelled rows on narrow screens.

## Page assembly

**Иконки и тема** includes the spacing and corner scale. **Сводки и фильтры**
shows metrics, zero-based bars, a timeline and a filterable list. **Блоки
контента → Сборка страниц** uses these same controls with project-owned data.
Its three samples are editable drafts in memory. Only the user's downloaded
YAML persists. Try editing, reordering and removing a section, switching the
density and choosing a registered photograph. Reopen the downloaded page and
compare the order and controls at 390 and 1500 CSS pixels.

The optional specimens avoid introducing new requirements for existing custom
layouts. Keep the renderer in Singlepage. To extend it, add the discriminant
and constraints in `workspace/utils/products/blocks.ts`, the shared view in
`content-blocks/PageBlocks.tsx` or `interface-kit/ReportBlocks.tsx`, and an
editable example in `content-blocks/page-examples.ts`. Check the editor's
field labels, round trip and project fixture. The [product source contract](../products/README.md)
covers the catalog entry and versioned data format.
