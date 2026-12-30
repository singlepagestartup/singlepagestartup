# Product extension verification

Run `npm run studio:presentation:test` for catalog, ownership, nested-source,
filesystem-validation, Sales, Research and Markdown rendering checks.

For the isolated browser fixture:

```sh
npx storybook dev -c tools/studio/products/.storybook -p 4321 --ci
```

`Verification / Product extensions` owns a complete local course fixture under
`fixtures/startup/`. It imports the shared Studio components and its own data;
it does not borrow a framework product or load the framework business catalog.
The fixture's virtual `/workspace-products/startup/` URL maps to its local sources.
Actual client catalogs and workspace business documents remain untouched.

- **Nested Pages**: independent Product/economics documents, Sales segment pages
  and Markdown exports, Research pages and links, HTML/JSX website pages, PNG and
  MP4 material exports. The core Presentation retains raw fixed-size slide markup
  and must export two PDF pages. Academy also includes nested Markdown and an
  additional deck using `export: pdf`.
- **Composed Page**: the Startup course outline renders from
  `example/website/course.page.yaml` through the same component as the Design
  preview. Check compact spacing, three steps and the final link.
- **Shared Slides**: the same startup with its own copy and the shared slide
  adapter. Select either slide, switch Text/Layout and export that slide as PNG.
  PDF must contain exactly two pages regardless of the selected visible preview.

Expected media: 640×360 cover/slide PNG, silent 640×360 H.264 MP4 at 30fps with
30 frames, raw-deck PDF with two 240×135pt pages, shared-deck PDF with two
480×270pt pages. Exports belong in temporary output/download folders, not beside
the editable fixture sources. Check 375px review layout without document overflow.

The fixture explicitly adds its Tailwind sources; the production stylesheet
already scans workspace pages. Build this isolated configuration with the usual
`storybook build -c` command to verify JSX and static HTML/assets in production
output as well. These are synthetic verification examples, not reusable client
business facts or a preconfigured product to copy into a downstream project.

## Assemble a project page in Workspace

Choose **40 Дизайн → Блоки контента → Сборка страниц** and select a layout.
Use **Настроить** to edit the blocks, then **Применить** and **Скачать YAML**.
Reopen an exported page using **Открыть YAML**. Drafts are local to the tab.
Replace the example copy, images, links and numbers with the project's data.

Place `landing.page.yaml` under the website folder of an existing product.
For a project with ID `course`, the file lives at
`apps/studio/workspace/products/startup/course/website/landing.page.yaml`.
In the owning catalog, set the website section's existing landing source or
declare it once under its pages.

```yaml
- id: landing
  title: Главная
  route: /
  source: course/website/landing.page.yaml
```

The version 1 file contains `version: 1`, optional `density` (`compact` or
`comfortable`) and an ordered `blocks` list. The available types are
`navigation`, `hero`, `steps`, `faq`, `contact`, `heading`, `metrics`,
`chart`, `timeline` and `records`. Each has a title and typed fields.
Navigation follows visible section headings. A hero photo references the
project's Workspace assets. Use root-relative, HTTPS, mail or telephone links.
For a complete example see the [course fixture](fixtures/startup/example/website/course.page.yaml).

Run `npm run studio:validate` to check the file. The editor, catalog and CLI
use the same schema with a 24-block and 256 KiB limit. Existing HTML, React and
Markdown pages keep their loaders. The file supplies a Studio material. It
does not publish a live Host route, submit forms or grant data access.
