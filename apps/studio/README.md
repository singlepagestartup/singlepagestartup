# SinglePageStartup Studio

`apps/studio` is the repository's read-only presentation system. It combines
two independent presentations:

- existing presentation-only module and page components;
- validated business, marketing, brand, design, and asset artifacts
  from an indexed workspace.

Modules own their rendered markup, local fixtures, model composition and runtime
assets. Workspace owns its editable documents, design kit and product prototypes.
Neither imports the other at runtime. Changes cross this boundary only through an
explicit transfer into the destination’s owned files.

Canonical project artifacts are readable Markdown and YAML files under
`apps/studio/workspace/<artifact>/`. Assets, products, and layered styles stay
at the workspace root. Shared components, read-only stories, and technical
helpers live in `apps/studio/workspace/utils/`.
The workspace-specific operating guide is
`apps/studio/workspace/README.md` and is also rendered as
`Workspace/README` in Storybook.
Workspace stories resolve their corresponding `singlepage` and `startup` sources;
Studio does not create a second content inventory.
`apps/studio/workspace/utils/index/<layer>.yaml` remains the artifact/dependency
registry and points to those files. No repository-root `workspace/` directory
is used.

## Project preparation

Use `npm run singlepagestartup -- --section semantics --product singlepagestartup`
to select work. Available sections: brief, products, competitors, semantics,
strategy, brand, design, materials. No arguments resume saved work. `--skip`
records the section as skipped; `--complete` records it prepared; `--next`
advances without changing its preparation status. Review history is separate.
There are no approval gates or automatic returns after dependency edits.

Studio shows Brief → Products → Strategy → Brand → Design → Materials. Research,
competitor comparison and Semantics belong to each product. Materials opens the
same product's existing public-page and creative sources. Existing story IDs
and product IDs remain stable despite the changed display order.

Article summaries read search phrases from query-table columns in the article's
owned sources (`Запрос`, `Query`, `Search query`). The `semantic_cluster` ID stays
in source metadata; the summary displays phrases from the same SEO source used
by the material and its exports.

Keep main review documents to approximately 600–1,000 words. Detailed intake,
commercial terms, strategic rationale and design specifications are linked
references. The query map separates candidates from measured demand; absent
measurements remain unknown. See `.agents/workflows/pre-development.md`.

## Production Docker boundary

The root [`.dockerignore`](../../.dockerignore) excludes the entire
`apps/studio` directory from production build contexts. This includes both
workspace layers, source documents, intake files, images, fonts, runnable
prototypes, generated PDFs, and future files added anywhere under Studio.
Studio remains available in the checkout for development and review; its
contents are not copied into production images.

Production applications must not import or read files from `apps/studio` at
build time or runtime. Publish approved content through the owning module,
its database and file-storage flows, or the production application’s static
assets. Put reusable code in the appropriate shared library. Configure any
runtime knowledge corpus outside Studio. Database snapshots under
`libs/modules/**/backend/repository/database/src/lib/data/` remain part of the
production context.

Downstream projects must retain this exclusion when syncing the framework.
If a project adds a Dockerfile-specific ignore file or an alternative build
context, preserve the same boundary there. Required production assets should
be published to their runtime location instead of re-including Studio.

## Commands

```bash
npm run studio:list
npm run studio:dev -- runnable/startup/singlepagestartup
npm run studio:init -- runnable/startup/landing-v1
npm run studio:validate
npm run studio:inventory
npm run studio:catalog
npm run studio:storybook
npm run studio:storybook:build
npm run studio:presentation:export
```

`studio:storybook` serves Studio at `http://localhost:4320/`. Open that URL
manually; automatic browser opening is disabled because Storybook's synchronous
macOS browser script can block startup while waiting for Chrome.

`studio:validate` type-checks Workspace stories and checks runnable manifests,
module/page/Figma metadata, both canonical workspace layers, inheritance rules,
dependency cycles, and isolated validator fixtures. Once a downstream project's
own cursor reaches `30-design`, it also requires that project to own its
brandbook: a written and separately confirmed `design/startup.md` plus at least
one registered asset in `assets/startup.yaml`. Independently, any layer that
documents an `Interface and product surfaces` section must render the required
specimens. A selected HTML/TSX section declares `data-specimen="<id>"` and its
canonical heading, or literal `Specimen` id/title props. An omission needs an
attributed reason in `interface_review.omitted_specimens`. Design layouts support
nested category groups: Interface kit contains reusable elements and states;
Content blocks contains compositions of those elements. Shared navigation
preserves example state, and the HTML download includes every category. See
[Design layouts and authoring](workspace/README.md) for layer ownership and
restyling rules.

`studio:inventory` regenerates `inventory/modules.generated.json` from production
model variant contracts and Studio manifests. It prepares missing `singlepage`
and `startup` model directories, preserving existing components and overrides.
Telegram and relations are excluded. Both Storybook commands run this preparation.

`studio:catalog` adds local views for each production model in the inventory.
Keep framework views and example stories in Singlepage. At generation time
Startup contains only an empty variant registry and the props type derived
from it. A later run preserves project components and their variant keys.
The generator reads schema
syntax without importing or executing production code. Sample records and dates
live in each model's `singlepage/admin-v2-table/data.json`. Its `interface.ts`
holds the local contract. Existing data and authored variants are preserved.

Every model exports `Component` through `index.ts`. Its `variants.ts` merges
`singlepage/variants.ts` and `startup/variants.ts`, with startup taking precedence.
Callers import the public model entry and select its display with `variant`.
Cross-model views always use this entry. Private sibling imports remain inside
one model; providers and helpers keep their state-specific entry points.

Each variant owns an `interface.ts` exporting its literal `variant`, public
`IComponentProps`, payload types and `IComponentPropsExtended`. The view imports
that contract; shared local input fields, when needed, use `IProps`. A view
imports only the types it uses. Its `index.ts` exports the component and types.
Model and layer interfaces derive the public union from their effective registries, so a startup
override replaces both the renderer and the matching props contract. Optional
arguments on a private view do not make `variant` optional at the public model
entry. `studio:catalog` preserves authored contracts and requires an owning
interface before assembling custom variants. Its generated table, card and list
views use the same structure.

The catalog refreshes schema fields, ordered record keys and the schema-owned
`IRecord` while preserving authored record values, presentation data and view
props. New fields receive fixture defaults; retired schema fields are removed.
Custom fixture formats remain owned by their views. The shared `MetadataEditor`
is a named UI helper. Host Page SEO stories use its public model entry and
identify their own DOM roots. Article, Product and Profile use general JSON metadata.

Host layouts and pages compose the model views that also appear in Storybook.
The default layout uses the Website shell. An explicit layout ID selects a
saved Host record. The store widget owns navigation and applies edits. For
example, the catalog and the Product form both call the Attribute model with
`variant="store-form"`. Attribute delegates key selection and creation to
Attribute-Key. Each view has its own story under the model's Singlepage folder,
where it can be exercised with local data outside the page.

Every model exports a provider-free `Skeleton` and
`ISkeletonProps` from its public index, with a `Loading` story. The skeleton uses
the selected variant to distinguish list/table, form and image layouts. Source
editors, Profile project frames and Chat/Thread conversations have their own
loading compositions and stories; the RBAC chat workspace retains its dedicated
frame. Loading previews need no model data
or API. When transferring a view to production, pass a rendered node through the
existing template parameter: `Skeleton={<Skeleton ... />}`. Both server Suspense
and client pending reads use that node.

Static glyphs live in `modules/shared/icon`, independently of Website Builder
Feature records. Use its public entry with `variant="phosphor"` and one of the
90 registered names, or `variant="custom" name="star-fill"`. Each collection
owns its interface and assets; `startup/variants.ts` can replace a collection or
add another. The selected collection determines the valid `name` values. SVG
props and refs pass through `svgProps`; icons inherit text color. Keep Workspace's
own icons within Workspace. Production uses the existing static Icon in
`libs/shared/ui/adapter`, without database Feature records.

```tsx
import { Component as BlogModuleArticle } from "../../../article";

Array.from({ length: count }, (_, index) => <BlogModuleArticle key={`featured-${index}`} variant="featured" />);
```

Put an explicit model `variant` after any prop spreads: `<Model {...props}
variant="featured" />`. Use a separate display prop such as `appearance` for
states within that variant. Bidirectional compositions use ReactNode slots:
Host supplies an author's Article list; Blog Widget supplies the Article tags
card. This keeps model entry imports acyclic.

The catalog provides `admin-v2-table`, `admin-v2-card` and `list`. Tables expose
`empty`; lists expose `empty` and `count` through Storybook Controls. List stories
include Default, Empty and Many (20 cards). Repeated cards use one local example.
Custom model variants retain their own props and interactive states. Studio
composes its own models and fixtures without production SDKs, providers or an API.

Studio maps approved imports to UI-only entries. The chat viewport controller
owns follow-latest and history anchoring. Toast owns notification presentation
and its Phosphor status icons. The [isolation rules](../../tools/studio/design-system/isolation.ts)
check the full dependency graph of each entry. Application SDKs, Host imports
and broad package barrels fail the check.

`Modules/Shared/Toast/Singlepage/Default` renders Default, Success, Error,
Warning, Info, Loading, Action, LongText, AllStates, Stacked and AutoDismiss.
Controls edit the text, state, action label, duration and position. Persistent
keeps examples visible; the Loading example has a local Complete operation
button. AllStates lays out the actual renderer in a flowing gallery, while
individual examples use its normal floating placement.
`Modules/Shared/Toast/Singlepage/Icons` shows all seven notification glyphs,
including the animated loader and close icon. The full Phosphor collection is
under `Modules/Shared/Icon/Singlepage/Phosphor/Collection`.

Host and Studio use the same UI-only Toaster exported by
`libs/shared/ui/adapter/src/lib/toast`. Change its card layout in `Component.tsx`
and its status glyphs in `icons.tsx`; callers supply message content and behavior.
The module decorator mounts one Toaster except when the Toast catalog owns it.
The account Profile settings Saved story keeps its success notification visible;
request and validation errors stay beside that form. Workspace retains its own
presentation and notification ownership.

`studio:presentation:export` builds the resolved semantic React/HTML presentation,
resolves `singlepage` or `startup` from repository identity, and writes a
standalone HTML snapshot, paginated PDF, per-slide PNG files, and a manifest to
`apps/studio/output/<resolved-layer>/`. These files are gitignored derivatives;
the React story and indexed workspace artifacts remain the editable sources.

### Admin V2 error log

Open **Modules → Host → Page → Singlepage → admin-settings → Logs**. The first
event has two useful filters. **Same subject ID** finds a second error on a
different request. **Same request ID** finds a Telegram delivery failure with
no recorded Subject. **Requested by** opens a read-only RBAC Subject with
local Identity and Role records. The other stories cover an empty source,
an unavailable log with Retry and a link to an expired event.

Studio and Host render the same chart, table, filters, event sheet and
relation tabs. The Studio build resolves the named UI imports through
`libs/shared/frontend/components/src/studio.ts` and
`libs/shared/ui/shadcn/src/studio.ts`. Studio maps the shared utilities to
the diagnostic formatters and the shadcn class-name helper. Only Studio
loads the eight example events and two sample Subjects. The Admin V2 page
reads the API and checks the viewer's grants.

## Browser PDF export

Every product's Presentation tab includes the shared
`workspace/utils/components/PresentationPdfDownload.tsx` controls. Export starts only
when the operator clicks **Prepare PDF**; opening the tab performs no PDF capture.
The button shows progress, exposes a **Download PDF** Blob link on success, and
allows retry after an error. Leaving the tab, changing product/content, or
unmounting releases the URL and invalidates an unfinished generation.

Presentation components expose each page with a unique `data-slide-id`. Pages
must be mounted, use one fixed logical size, and appear in export order. The
wrapper reads these existing pages without creating a duplicate hidden deck.
It derives a 2× PNG raster and PDF point dimensions at 72/96 from the source CSS
size. The default 1600 × 900 presentation becomes 3200 × 1800 raster pixels on
1200 × 675 pt PDF pages. Fonts, image readiness, ordered PDF assembly and URL
lifecycle come from the local `workspace/utils/media/pdf` implementation.
It uses browser fonts and images through html-to-image and assembles pages with jsPDF.

The direct `?document=presentation` route remains a plain deck for the existing
CLI HTML/PDF/PNG exporter. Product data, layer resolution and slide content use
the same components for both export paths.

## Portable document export

Brief, Strategy, Brand, Design, and every product-owned document or nested page
offer downloads in the same review surface. Markdown downloads remove review
frontmatter but retain the complete authored heading, list, link, and table
structure. Product file names include the product and page or customer-segment
name, so independently uploaded files remain identifiable.

HTML downloads capture the currently rendered page without Storybook chrome or
the download controls. They inline the active styles and same-origin images so
Brand, Design, product layouts, and Markdown renderings remain useful as a
portable visual reference. Text-first paired pages always keep their canonical
Markdown download; switching to Layout changes the HTML snapshot, not its source
text. Existing raw HTML pages download their owned source file directly.

## Layout

```text
apps/studio/
  .storybook/                 Storybook configuration
  foundations/                Shared presentation tokens and Figma variables
  inventory/                  Derived module navigation and coverage data
  modules/                    Existing module/page projections
  runnable/<layer>/           Standalone imported prototypes
  runtime/                    Studio-only styles and static runtime
  output/<layer>/             Gitignored HTML, PDF, and PNG presentation exports
  workspace/                  Living documents and their presentation
    assets/                   Registered images, fonts, intake, and generated files
    products/                 Catalogs, product documents, data, and React entry points
    styles/                   Layered singlepage, startup, and default brand CSS
    utils/                    Shared components, stories, helpers, indexes, and state
  system.manifest.json        Studio roots and module inventory pointer
```

Studio models live directly inside each module. Production keeps its separate
`models` and `relations` directories in `libs/modules`.

```text
apps/studio/modules/<module>/<model>/<layer>/<variant>/
  Component.tsx
  Component.stories.tsx
  block.manifest.json
  figma.json
```

Storybook groups these stories as `Modules/<Module>/<Model>/<Layer>/<Variant>`,
for example `Modules/Host/Layout/Singlepage/default`. Module stories keep explicit
`modules-...` IDs so changes to grouping preserve their URLs. Workspace stories
remain under `Workspace`.

Host pages remain under
`apps/studio/modules/host/page/<layer>/<page-variant>/`. The folder, variant key,
Storybook title and ID share the same model chain. Each module is named with
`-module-`, each model uses its singular name, and `me` identifies the acting
Subject. Actions and child models follow in order; appearance comes last, as in
`rbac-module-subject-me-ecommerce-module-order-checkout`.
URL routes keep their own plural segments and parameters.

## Local component previews

Module Page stories select the screen from their supplied props and fixtures.
Account data comes from the current example. Studio reads no browser session or
SDK data. Local form and menu interactions use callbacks supplied by the story.

Each variant declares its public props, callback types and literal variant in
`interface.ts`; `Component.tsx` contains its presentation. The public model
interface selects the effective variant contract, including Startup overrides.
`index.ts` exposes the component and its public interface. Fixture data and
interactive examples live in `Component.stories.tsx`. Workspace website previews
use their own editable components and copy, independently of Modules.

Studio callers import each model from `<module>/<model>/index.ts` and choose the
view with `variant`. Each entry's discriminated props retain the required inputs
of its variants. Singlepage and startup maps assemble those variants locally.

```tsx
import { Component as SocialModuleProfile } from ".../social/profile";

<SocialModuleProfile variant="account-menu" data={profile} />;
```

Subject owns the authentication forms, validation and preview state. The last
segment of a variant describes its presentation.

```text
rbac/subject/singlepage/me/authentication/
  email-and-password/
    authentication-form/{default,card}/
    registration-form/{default,card}/
    forgot-password-form/default/
    reset-password-form/default/
    account-change/default/
  ethereum-virtual-machine/default/
  oauth/authorization/default/
  select-method/{default,card}/
  provider-connect/default/
```

The `default` forms include a centered container. The `card` forms fill the space
provided by the parent. For example, `me-authentication-email-and-password-registration-form-card`
renders the registration steps inside a card. The default method selector keeps
the state of the password, EVM and OAuth tabs when the visitor switches methods.
Studio uses local examples for verification, wallet approval and OAuth.

The `split` pages place the form on the left and photographs on the right.
On narrow screens the photographs follow the form. Host Page selects the RBAC
Widget, which passes the Subject card to a Website Builder Widget as `children`.
The latter owns the introduction, photographs and information panel.

| Host Page suffix                    | RBAC Widget                                     | Website Builder Widget         |
| ----------------------------------- | ----------------------------------------------- | ------------------------------ |
| `authentication-select-method`      | `subject-me-authentication-select-method-split` | `content-authentication-split` |
| `authentication-registration-split` | `subject-me-authentication-registration-split`  | `content-registration-split`   |

Website Builder also provides `content-forgot-password-split` and
`content-reset-password-split`. Each presentation lives under
`content/<operation>/split/`. Login overrides use `{ content, form }` so each
owner receives its own copy.

Public Home, Blog, Services, account, checkout and legal Pages use Layout
`website`. It composes Website Builder `navbar-default` and a full or compact
footer, and supplies Subject `account` and Cart views. A Page with its
own cart state can supply `cartButton` and `cartDrawer`; `subjectAccount` can
also be supplied. Navbar uses Logotype and Buttons Array → Button for navigation.
Account state and its dropdown belong to Subject. Admin Panel is visible in
that dropdown after sign-in. The compact footer contains no admin link.

Host Page folders and story IDs use the module/model chain. Website Builder
Widget variants mirror the function and appearance in their folders, such as
`content/authentication/split` for `content-authentication-split`. Model variants
name their function relative to their owning model, followed by appearance.

Fixtures and helpers live beside the models that own them. Component variants
contain their own rendering. Website Builder Feature supplies icons through its
public model entry; Subject form actions use local native buttons. Website Builder
Button supplies content and navigation links. Modules use `runtime/theme.css` and
assets under `runtime/assets`, exposed as `/module-assets`. Color utilities use
semantic roles such as `primary`, `default`, `card`, `muted`, `foreground`, and
`border`; color variables contain HSL channels. `font-default` and `font-sans` use
the same default font role, and `font-primary` is available for display text. Studio stores no relation records,
query filters or SDK adapters. Production storage, retrieval and tools belong to
`libs/modules` and are connected separately after visual design.

Isolation tests reject production imports and dependencies between Modules and
Workspace, including visual tokens and asset URLs. Storybook uses its own
TSConfig, fonts and images.

## Host model previews

`Modules/Host/Page/Singlepage/composition` displays local Page, Layout,
Widget and Metadata examples. Each model also has list, form and select stories.
`HostStudioProvider` accepts controlled `state`/`onStateChange` or `initialState`.
Edits affect in-memory examples and reset on reload.

Page preview composes the supplied Metadata and Layout models. Layout displays
Widget examples; Widget displays a Blog model view. Standalone Host Widget
`default` selects Blog or Ecommerce through its `externalModule` prop. Metadata
renders SEO examples inside the canvas and leaves browser metadata alone.

Inventory records model stories and visual variant coverage per layer. Coverage
checks require all four Host models and their management views.

The Startup module has a Widget scaffold at
`apps/studio/modules/startup/widget/singlepage/default/`, visible in
Storybook as `Modules/Startup/Widget/Singlepage/default`. A downstream
project adds its own variants under
`apps/studio/modules/startup/widget/startup/<variant>/`, with a component,
story, block manifest, and Figma metadata as shown above. The first `startup` in
this path names the business module; the second names the project-owned layer.
Run `npm run studio:inventory` after adding a production model to
prepare its Studio folders. `studio:validate` reports missing layer directories.

## Workspace presentation

Storybook читает `apps/studio/workspace/utils/stories/*.stories.tsx`.
В разделах Workspace источники разделены на `singlepage` и `startup`.
В `startup` общий документ показывает только собственный текст клиента;
пункт «С учётом наследования» показывает результат `default`, собранный в памяти.
Пустые источники и каталоги startup остаются видимыми. Старые адреса доступны
через скрытые stories для совместимости с закладками.
Общие документы сохраняются в `apps/studio/workspace/<artifact>/{singlepage,startup}.md`.
Загрузчики в `workspace/utils/` используют эти файлы и общий механизм наследования;
stories выбирают нужное представление. Копия результата на диск не записывается.
Assets use
`singlepage.yaml` and `startup.yaml`. Project facts, questions, constraints, and
sources stay in the documents that own them. AI methods and completion rules
live in `.agents/`; workspace has no separate decision checklist or approval
summary. Final documents merge sections and assets merge by ID. Shared profession responsibilities and methods live
together under `.agents/roles/`; artifact templates live under
`.agents/templates/` and are referenced by the workspace indexes.

Each layer owns `apps/studio/workspace/utils/pre-development/<layer>.yaml`.
Its v2 state records the selected section, product and preparation progress.
Selection and explicit next/skip/completion actions control this state;
diagnostics and review fingerprints never move it backward.

Storybook exposes owner-review documents under numbered `Workspace/**` stages.
Engineering research, plans, and implementation notes stay exclusively in
`thoughts/shared/**` and are not included in Studio inventory or navigation.

`Workspace/40 Дизайн/startup/С учётом наследования` renders the effective Design document and assets
through the selected `workspace/design/<layer>/layout.yaml`. The base lists
reusable overview, logo, color, typography, interface, photography, and
illustration blocks; projects may reorder or omit them, add
Markdown/React/HTML/media sections, or provide a complete TSX/JSX template. The
workspace README documents the schema, custom-template props, and examples;
layout inheritance follows `.agents/contracts/inheritance.md`.

All three projections use the same loader and review-status wrapper. An entirely
custom template receives the resolved source document and assets without requiring
the legacy field schema. Startup inspection remains empty until startup has
meaningful data or its own layout. Layout and component changes require visual
review; document confirmation does not automatically approve extra sources.

`Workspace/00 Brief` contains Brief; initial Product, model and Sales
sources are prepared next under Products.

`Workspace/10 Products` displays every client-confirmed product. Each product
links a model and owns Product, Sales, Research, Website, Marketing Creative,
and Presentation outputs; product `sections` can extend these tabs or add
further tabs with nested Markdown, HTML, JSX/TSX, image, and media pages. Shared
loaders and tests live in `workspace/utils/products/`; page files and supporting
materials stay inside their product's layer folder. React decks retain PDF
export. The catalog schema and examples are in `.agents/references/studio-artifacts.md`; the
atomic catalog rule is in `.agents/contracts/inheritance.md`. The exporter
renders the selected default product's Presentation from the same story.
Current generated identity assets registered below the workspace asset tree
render as actual SVG or raster content. Client intake, legacy material, stock,
and public references remain provenance-only unless their registry disposition
explicitly allows the requested rendered use.

Studio runtime CSS is project-neutral. Font files and their licenses are
registered below `workspace/assets/<layer>/fonts/`.
`workspace/styles/singlepage.css` defines the
framework tokens, `startup.css` contains downstream overrides only, and
`default.css` imports both in that order. The singlepage source story imports
the base stylesheet; resolved stories and exports import `default.css`.

SinglePageStartup itself is developed through the colocated `singlepage` files;
a downstream project writes only its overrides to the sibling `startup` files.
`apps/studio/workspace/utils/index/<layer>.yaml` remains a structural registry,
not a content store; the resolution rules are in
`.agents/contracts/inheritance.md`.

## Figma metadata

Each reusable block/page keeps its paired manifest and `figma.json`. The files
must agree on component/page/variant names and node identifiers. Studio can
maintain local inventory and metadata; creation or editing in a real Figma file
requires an explicitly available Figma capability and target.

## Guardrails

- Keep all Studio components presentation-only and driven by static props.
- Render registered current generated identity outputs in React; an asset ID by
  itself is not a visual brand review.
- Do not import production APIs, SDK providers, authentication, React Query, or
  mutation code.
- Do not edit generated inventory as a business or design source.
- Keep project evidence distinct from generated, stock, reference, and
  decorative assets.
- Pre-development ends at concrete static design decisions. The existing
  GitHub-gated engineering workflow remains the separate next system; production
  implementation, testing, analytics, deployment, and the bridge into them are
  outside issue 222.

Presentation content and layout live together in the selected product's React
entry point. Shared components provide the slide frame and PNG/PDF export.
Edit the published wording in that React source. Markdown documents describe
the material's audience, purpose and requirements.

User menus use Subject `me-account` and Social Profile `account-menu`. Name,
avatar, email, Settings, Admin Panel and Sign out share one dropdown. The account
settings page supplies avatar and identity actions.

Host Page stories expose a Default story. Their IDs match the Page variant keys.
Authentication uses Subject `me-authentication-*`. Identity actions use
`me-identity-change-email`, `me-identity-change-password`, `me-identity-delete`
and a `me-identity-create-*` variant for each provider.
