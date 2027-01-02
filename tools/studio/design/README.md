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

## Small controls and chat

Inherit the Singlepage examples through the Design layout. Keep each example
local to the guide. Page composition belongs in the product section.

The [shadcn/ui catalogue](https://ui.shadcn.com/docs/components) maps to six
optional specimens in `#kit-controls`. Input OTP, Toggle and Toggle Group use
the existing shared components. Input Group and Button Group compose kit
controls. Kbd uses the same `Keycap` as the composer. Change these examples in
`interface-kit/Controls.tsx` and register new IDs in `specimens.ts`.

In `#kit-inputs`, use the controlled fields in `interface-kit/DateTimeFields.tsx`.
`TimeField` accepts four digits or a 24-hour time with a colon. `DateTimeField`
pairs it with a calendar. `DateTimeRangeField` keeps separate start and end
values. `rangeMinutes` compares the displayed calendar dates and clock times
without a time zone conversion. An incomplete or malformed pair returns
`undefined`. A valid interval has a positive duration.

In `#kit-conversation`, follow the RBAC Subject Social composer and Social
message rows. Use the shared `ModelPicker` with local provider metadata. Keep
attachments and history in memory. Preview and reorder files, select a model
and send a message. The model and effort belong to the reply that was started
with them. Stop and retry must keep its attachments and the next draft intact.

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
