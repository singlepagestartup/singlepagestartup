# SPS frontend components

Read this contract before changing a production frontend variant or reviewing
its client/server composition. It governs model and relation variants under
`libs/modules` and their composition in Host. Public type, variant, registration
and naming rules also apply to presentation variants in `apps/studio/modules`;
Studio remains independent of production SDKs and database loading.

Use literal keys for fixed variants, for example `variant="find"` and
`{ column: "variant", method: "eq", value: "owner" }`. Keep the list of
supported string keys in the owning SDK. Pass a dynamic value only when
the record or the caller actually selects the variant. Keep business
variants out of shared presentation helpers.

## Framework and project ownership

Singlepage owns the framework implementation. Startup belongs to the project.
The framework ships empty variant registries, type declarations and inherited
exports where the public contract needs them. Keep default components,
readers, SDK methods, labels, Markdown policies, tests and examples out of
Startup. Apply the same rule to Studio and generator output. Only backend
controllers, handlers and services need empty subclasses or dependency
injection bindings in Startup.

Each model and relation exposes one component through `frontend/component/index.ts`.
Keep the package root limited to `index.ts` and `src/`. Import the component
from `@sps/<module>/<models|relations>/<entity>/frontend/component` and
select the view with `variant`. Keep the choice of reader inside the variant.
Do not add a per-variant entrypoint, import another entity's internal reader
or build a second registry for a caller. The public component uses
`src/lib/variants.ts` to combine the Singlepage and Startup registrations.
Import each registry as its layer name and spread Startup last so a project
can replace a component under the same key.

```ts
import { variants as singlepage } from "./singlepage/variants";
import { variants as startup } from "./startup/variants";

export const variants = {
  ...singlepage,
  ...startup,
};
```

Use the same names in Host, Studio and the generators. Alias the layers'
`IComponentProps` types as `ISinglepageComponentProps` and
`IStartupComponentProps`. Preserve project files and registrations on regeneration.

Use the Currency component and the model and relation templates as the
reference for dispatch. Look up `variants[props.variant]` once, return an
empty fragment for a missing key and pass the original props to the selected
component. Keep the discriminated union on the public props. Exercise an
unknown key, a registered view and a project replacement through that entry.
In an Admin V2 picker the client reader and the server reader both supply
the same local view to their shared reader. Only the selected branch runs.

For framework changes, run `npm run check:framework-startup` and exercise a
project override separately. The source check applies to the clean framework
distribution. Downstream installations can populate their own Startup layer.

## Admin form layout

In legacy Admin, render the model's own fields first, then its SEO section
when supported, then the relation sections. In Admin V2, use Details for
the model fields, an optional SEO tab, then Relations. Keep the shared Save
action available after the sections. For each relation, use a visible label
with the related endpoint model's name, such as Files, Attributes or Skills.
Keep the label and an empty-state message visible when the collection is empty.
When creating an editable association from either endpoint form, initialize
the matching foreign key with the open record's ID and let the editor select
the other endpoint. Forward the defaults explicitly to the owning relation
form. Editing an existing relation uses the two IDs stored on that row.
Selecting a different endpoint must mark the field as changed. Verify the
new ID in the PATCH payload and reopen the saved relation to check it.

Page SEO settings belong to Host Page. Dynamic Metadata masks use localized
fields such as Article, Product and Profile titles and descriptions. Keep
their ordinary JSON metadata in the model fields. File Storage File has its
own SEO section for the localized public `title` and `alt`. File renderers
resolve these fields in the current locale and preserve explicitly decorative
alternative text.

For File edit forms, show the persisted file as a preview and keep the
replacement input separate. Send the file part only when the user selects a
replacement upload. A metadata-only save must retain the saved file URL and
bytes. Exercise both cases through the real multipart SDK request in browser
BDD, and read the record back after each save.

## Admin V2 relation tables

Open the same relation from each endpoint model. Both forms use the owning
relation's `admin-v2-table` and the shared table controller, row and form
components. The parent supplies the current record's ID as a filter. Use the
saved relation ID for row keys, editing, selection and removal. Search, field
selection, pagination and totals must use the same parent filter as the rows.
Name the tab after the related model and show the relation's variant on the row.

Keep the table and form variants in the relation's `frontend/component`
package. Bind reads and mutations to the public client SDK's factory.
Use `api.find` for collections and `api.findById` for one stored ID.
The form uses `api.create` and `api.update`. The table calls `api.delete`
with the saved ID. Keep the same operations across screens. Use
`api.findByIdPopulate` when the screen needs a record and its relations.
Import the full `IModelPopulate` from the owner, for example as
`ITransactionPopulate`. Read the base fields directly from that record.
Check permission for the entire graph. A receipt or a statement uses its
own SDK reader and result type. See the [service and SDK contract](backend-code-style.md#operation-names-and-ownership).
Host composes endpoint actions and supplies the parent filter through the
relation's public entrypoint.
Show models in the module overview and sidebar. Open relation tables from
the Relations tab on their endpoint records.

Compose the forms where both endpoints are available, in the Host admin route
or its module overview. The Subject form in
`libs/modules/rbac/frontend/component/src/lib/admin-v2/overview/subject/admin-v2-form/ClientComponent.tsx`
shows the pattern for Identities. Pass labelled left and right form renderers
down to the relation row. Each arrow opens the corresponding record using
that row's foreign key, including when a secondary role matched the parent
filter. Mount nested forms when opened. Keep cross-module imports in the
composition layer.

For administrators with write permission, expose Add, Edit, both endpoint actions, Delete,
per-row selection and confirmed deletion of selected rows. Delete removes the
selected relation by its stored ID. RBAC checks the standard DELETE path.
The owning service reports any dependencies that prevent removal. Use the
same delete action for a row reached from either endpoint. Expose domain
commands such as revoking a provider connection under their own names. A
revoked connection remains eligible for explicit deletion. Keep endpoint
navigation, search and pagination available on historical and protected rows.
Use the authorized details reader for an endpoint whose ordinary form cannot
read that kind of record.

Verify a populated and empty tab in the browser. Check Add new and the
preselected endpoint in both legacy Admin and Admin V2. Open both arrows and
check the actual record IDs. In a tab that mixes variants, check each variant,
select a single row and a page, then check the bulk action's scope. Verify
search and page changes retain the parent filter. Exercise a write on
disposable data when testing a mutation, and verify both endpoints after the
change.

## Admin routing and reuse

The Host composition owns the project’s URLs. Pass the selected model, record
ID, parent filter, language and navigation actions or destinations as explicit
props where they are needed. A table, row or nested form must show the same
record when mounted on a different route or inside another model’s drawer.
Read persisted values through the owning SDK. Use static imports of effective
module components at the top of the composition file so Startup overrides
reach rows, forms and both ends of a relation.

Start with an existing model or relation that has the same interaction and
follow it to the shared component. Extend the shared component for behavior
common to its callers. Keep a domain-specific variant local when its inputs or
behavior genuinely differ. When a second owner needs the same behavior,
extract it into the existing shared component and switch both callers. Shared
readers load typed SDK results. Keep presentation and formatting in the view,
and calculate business values in the owning domain. Review custom readers,
variant switches and wrappers against the existing template before adding them.

## Reuse the component template

Inspect a neighboring variant of the same kind and the applicable generator
template under
`tools/plugins/sps-generator-plugin/src/coder/root/libs/modules/[module]/`.
Keep its file roles and reader contract. The shared parent owns SDK selection,
record loading, Provider, Suspense and error handling where that template
provides them. Specialized reads use the local reader structure below.

For ordinary saved-record variants, bind the model SDKs and renderer to
`@sps/shared-frontend-components/singlepage/default`. Use the existing
`subject-default`, `find` or form template when its data contract applies.
Implement the view in `Component.tsx` and its interactive controls in an
optional `ClientComponent.tsx`.

An Admin V2 entrypoint that configures the shared `SchemaForm` or
`editableRelationTable` can be a client `index.tsx`. Keep the Provider,
SDK bindings, endpoint pickers and section callbacks together there when
the shared component owns the form or table. Check the owning relation's
[form](../../../libs/modules/billing/relations/invoices-to-transactions/frontend/component/src/lib/singlepage/admin-v2/form/index.tsx)
and [table](../../../libs/modules/billing/relations/invoices-to-transactions/frontend/component/src/lib/singlepage/admin-v2/table/index.tsx)
for examples. A custom view still follows the variant file roles below.

For a custom operation without a record input, such as `authenticationMe`, use
`@sps/shared-frontend-components/singlepage/reader` as the Provider, Suspense and
error boundary. The variant's `index.tsx` selects its local `client.tsx` or
`server.tsx`; those readers own the SDK operation and supply typed loaded data
to `Component.tsx`. Reuse the owning module's session reader for authentication
instead of duplicating JWT/cookie handling in the variant's interactive view.
When a session is initialized in the browser, an absent server Subject keeps
the client reader mounted so it can observe that initialization. Pass explicit
UI inputs into this fallback; server request headers and SDK bindings stay on
the server.

## Variant files and registration

Keep each variant in its own folder in the owning `singlepage` or `startup`
layer. Its files have these roles:

| File                        | Responsibility                                                                                                                                                                                                                            |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `interface.ts`              | Export the literal `variant` name, `IComponentProps` for public inputs and `IComponentPropsExtended` for inputs plus loaded results. Describe request parameters and result types through the applicable SDK types and shared interfaces. |
| `index.tsx`                 | Wire the reader, SDKs, Provider and view through the applicable template. Select client/server execution here when the variant has local readers. An export-only entrypoint can be `index.ts`.                                            |
| `client.tsx`, `server.tsx`  | Optional local readers for specialized SDK requests; follow the rules below.                                                                                                                                                              |
| `Component.tsx`             | Render the view from typed props and loaded results; keep it server-compatible.                                                                                                                                                           |
| `ClientComponent.tsx`       | Optional interactive view with hooks, browser APIs and local UI state. It has a different role from the client reader.                                                                                                                    |
| `Skeleton.tsx`, `Error.tsx` | Loading and error views when the applicable template needs them.                                                                                                                                                                          |

Local visual elements, controls, presentation calculations and assets may live
in this variant folder when they are specific to its view. Follow the existing
file and folder conventions and the [placement contract](code-placement.md).
When the view represents an existing model or relation, compose its public
variant and use the owning SDK for its operations. Pass already loaded data
through `dataSource="props"` and compose rendered JSX slots. Keep calculations
of business values and persisted data structures in their owning model or
relation. A local helper can format typed data for display or implement a
variant-specific interaction.

Data-only variants (`hidden`, `find`, `find-by-id` with a render callback),
reader entrypoints and pure composition adapters have the files their behavior
requires. A pure reader does not need an empty visual component. When a view
has interactive behavior, place it in `ClientComponent.tsx` and select its
explicit UI props in `Component.tsx`.

Register the component in `variants.ts` of the layer where it is implemented.
The registry key must match its exported `variant` literal, and the layer's
`interface.ts` must include its public props in the variant union. Keep the
public entrypoint wired to the effective registry and type union: the root
registry merges `singlepage` first and `startup` second so project overrides
win. Dispatch only own registered keys, including when the supplied variant
is an inherited object property such as `constructor`. Follow a nested registry when the applicable template uses one.
A file that exists on disk but cannot be selected through the public
`variant` prop is incomplete.

Model and relation registries include the shared `hidden` variant. It renders
`null` before mounting readers or children. In public compositions, use the
saved variant to dispatch each placement. When a composition needs a fixed
view, filter out hidden placements before invoking that view. Explicit
administrative variants and general SDK readers can still read hidden records.

Keep the layer's named `IComponentProps` even when it contains one variant.
Compose the complete registries so a variant introduced by Startup is selectable
alongside a Startup override of a base variant. Use kebab-case for variant and
feature folders, for example `service-price/ClientComponent.tsx`.

When retiring a base variant, check saved record names, repository dumps and
explicit Startup registrations. Render the exact registered name. Document
the replacement for projects still using the retired base component, including
how to update the existing record while preserving its ID and relations.
Treat published SDK entrypoints separately: check downstream imports before
renaming an exported function. A forwarding export can preserve those callers.

Group current-Subject compositions under `singlepage/me/`, then the foreign
module, model and operation, for example
`me/ecommerce-module/product/card-default` and
`me/ecommerce-module/order/list/checkout-default`. Keep the public variant
literal independent of the folder path. Moving a variant does not require
renaming saved variant values. A `me` entrypoint owns the current Subject read;
its loaded view passes that Subject explicitly to lower actions. An already
loaded Subject uses `dataSource="props"` to avoid a second reader and Provider.
On cached Host pages, the composing Widget mounts current-user `me` variants
with `isServer={false}`. Public catalog readers can remain server-rendered.
A session server reader requires a request-rendered route: reading cookies
inside an ISR fallback can fail with `DYNAMIC_SERVER_USAGE`. Test the built
Host as well as dev when changing this boundary.

## Record attributes in the rendered DOM

Give each rendered model or relation record a DOM element of its own. Use
the existing root, including a button, link, field, card or table row. Set all
four attributes on the same element in both Singlepage and Startup.

| Attribute                           | Value                                                                                       |
| ----------------------------------- | ------------------------------------------------------------------------------------------- |
| `data-module`                       | Owning module slug, such as `website-builder`.                                              |
| `data-model` **or** `data-relation` | Exactly one. Use the model slug or the full relation slug.                                  |
| `data-id`                           | ID of the rendered record. A relation uses its own row ID.                                  |
| `data-variant`                      | Variant selected for this render. Forward it through reused presentations and client views. |

Keep the relation around its child even when both occupy the same space.
For example, two placements of the same Button have different
`buttons-arrays-to-buttons` IDs and the same Button ID. A `find` callback
that renders the child directly must still preserve the placement. Prefer
the owning relation renderer. If a separate root is necessary, preserve
valid HTML, direct-child selectors, focus, layout and hit testing.

An article card with a linked cover exposes three records. Mark the Article,
the link to File Storage and the File with their respective IDs. Leave
fields such as title and description on the Article. When several links
contribute to one visible result, use `Placements` from
`@sps/shared-frontend-components/singlepage/default/Placements` to retain
each link ID while rendering the child once.

Mark each saved row in a list. A list container, count, loading state,
authentication action or create form has no individual record ID. Omit
`data-id` there. Never substitute a foreign key, index, slug, generated DOM
ID or empty string. Use the ID from the authorized data already being
rendered. Studio uses its own fixture IDs where available. Keep presentation
examples independent of production data.

Check that adapters, slots and portals put the attributes on the actual
element. A React prop on a provider or fragment is insufficient. Verify the
public entrypoint with a rendered DOM test, including repeated placements and
any alternate root. For a changed admin view, check a saved row and its form
in both versions. Verify that creating a record exposes no saved ID.

Run `npm run check:record-attributes` and the relevant rendering tests.
The static check covers explicit JSX attributes, common saved-record roots
and admin bindings. Inspect delegated views, dynamic spreads and the source
of each ID in the rendered path.

The [visual editor](../../../libs/shared/frontend/components/src/lib/singlepage/admin-v2/visual-editor/README.md)
uses each module’s effective Admin V2 forms automatically. Register forms
only in Admin V2. Preserve read-only bindings, per-record rules and Startup
overrides. Use the shared form and `useGetAdminFormState` for saves. Verify
that selecting either a model or its placement opens the correct form and
updates only that record through its client SDK. The API authorizes writes.

## Independent section reads

Give each section that can succeed or fail independently its own reader,
query key, loading state, error and retry. Render readers as siblings. Keep
navigation and the other sections usable during a denial or a retry. Show
a real zero as zero. Never substitute zero for a failed read.

Choose the component by the operation and its audience. For example, the
store dashboard composes separate Subject variants for product, order and
task counts. Pass the same Subject ID and store ID to each. Each reader
calls its own Subject SDK operation. A public product card reads through
Product. Management actions use Subject and verify the store relationship
and the resource's membership on the server. Keep UI composition in the
frontend. Do not send visibility flags or action lists to configure a screen.

Read shared inputs once. Batch repeated rows with the same audience when
possible. Combine results only when the fields, audience, freshness and
failure behavior belong together. Trace invalidation to the affected
reader, including changes by another user.

## Public reads and changing permissions

For guest rendering, use the owning server SDK without credentials. A model,
variant or page name does not determine the audience. Subject evaluates the
collection, each relation and each target record under the installation's
current RBAC permissions. A successful list can contain an ID whose GET
returns 403. The SDK skips that row and checks it again on a later render.

- Use `variant="find"` with `apiProps.params.filters.and` for relation lists.
  When the callback already holds a loaded row, pass it with
  `dataSource="props"`. An ID from `metadataOnly` still needs its own reader.
  Keep independent readers as siblings so React can start them together.
- Let the shared server SDK cache eligible GET responses separately in Next.
  Keep its exact query tags through list, count and detail reads. Avoid
  wrapping the assembled list or page in a second cache keyed only by URL.
  Use `revalidate: 0` for a read that must always reach the API.
- Use an explicit client slot for personalized content. Keep render callbacks
  on the side where they run. Pass only the IDs, JSX and UI inputs needed to
  continue after the public portion. A denial alone never selects a different
  principal. Keep session-aware results in the client SDK's React Query cache.
- Verify first denial, publication, role assignment, revocation and republication
  at the same URL on a built Host. Check that the guest HTML contains no
  restricted body. Changes in another chat must not remount an active composer.
  Avoid a root refresh on WebSocket events.

See the [server SDK cache contract](../../../libs/shared/frontend/server/api/README.md#guest-reads-in-nextjs)
for configuration and invalidation.

## Public Markdown variants

Every model and relation exports the effective Markdown policy from
`frontend/markdown/index.ts`. Both Singlepage and Startup provide a
`variants.ts` registry under `frontend/markdown/src/lib`.

- A saved variant has its own folder in the owning layer. Its `index.ts`
  exports `policy` when it declares public fields, views, or placements,
  and re-exports `render` from `Markdown.ts`. A relation used as a child
  can also export a `nodePolicy`.
- `Markdown.ts` exports a typed renderer that returns content blocks from
  projected fields and ordered children. Reuse `renderMarkdownDefault`
  when the variant needs the default composition. Use `renderMarkdownHidden`
  for hidden variants and non-public defaults.
- Each `variants.ts` imports the variant modules. It registers public
  policies in `variants` or `nodes` and presentation in `renderers`. A
  renderer applies when the key has an eligible public policy. Use
  `inheritMarkdownVariants` to share a public policy across saved variants.
  A renderer key can also select a declared named view such as `card`.
  The renderer does not create a view. An explicit `false` policy disables
  the matching key.

Singlepage provides `default`, `hidden` and the saved variant keys in
`sdk/model/src/lib/variants/singlepage.ts`. A legacy flat SDK Model list
provides its saved keys to Singlepage. Keep the saved keys statically
resolvable from literals and constants. `--publicMarkdown` opts in to
inherited public policies for eligible Singlepage keys. Register new saved
keys added by `sdk/model/src/lib/variants/startup.ts` in the Startup
Markdown registry. Publishing a new Startup key requires an explicit policy
in that layer, even when the entity was generated with `--publicMarkdown`.
Startup starts with `content = { variants: {} }` and can replace a renderer
independently of the public policy it inherits. Set a policy key to `false`
to disable the inherited variant. Remove an override key to restore inheritance.
Editing registered modules and keys requires no regeneration.

Use the owning server SDK and scoped public readers. Read collections through
the traversal's bounded guest context. Markdown policies run on the server
and import neither React components nor client SDKs or backend services. Keep
actions that require a session, private files and account data outside the
public graph. Shared non-public policies provide no reader or variant. A
placement must have a public policy and a guest-readable target.

Use `--publicMarkdown` when generating a model or relation intended for
anonymous publication, then verify the generated projection or placement.
Use `frontend-markdown-variant` to add a named variant and register it in
Singlepage or Startup. See the [generator commands](../../../tools/plugins/sps-generator-plugin/README.md#markdown-policies).

Emit image blocks only from guest-readable file placements. Preserve the
placement’s order and the actual image’s alternative text, including an
empty value for decorative images.

### Website Builder Button

1. The home page hero's Widget follows `WidgetsToButtonsArrays` to a
   ButtonsArray. `ButtonsArraysToButtons` points from the array to the saved
   Button. The shared traversal reads each placement and its target
   through the owning server SDK with `credentials: "omit"`.
   [Widget placement](../../../libs/modules/website-builder/relations/widgets-to-buttons-arrays/frontend/markdown/src/lib/singlepage/variants.ts) ·
   [Button placement](../../../libs/modules/website-builder/relations/buttons-arrays-to-buttons/frontend/markdown/src/lib/singlepage/variants.ts)
2. The Button uses variant `action` and destination `/framework/services`.
   Its Markdown policy declares `fields: { action: true }`. [Button policy](../../../libs/modules/website-builder/models/button/frontend/markdown/src/lib/singlepage/variants.ts)
3. `recordBlocks` selects the localized `title` and `url`, checks that the
   URL is allowed, adds the locale to an eligible internal path and emits
   a link block with text «Каталог агентов» and href
   `/ru/framework/services` on the Russian page. [Block formatter](../../../libs/shared/frontend/api/src/lib/markdown/record-blocks.ts)
4. Host reads the blocks through the Page server SDK. Its Markdown renderer
   escapes the link text, resolves the URL against the canonical page URL and
   serializes `[Каталог агентов](<https://singlepagestartup.com/ru/framework/services>)`
   for that origin. [Host serializer](../../../apps/host/app/%5Blanguage%5D/%5B%5B...url%5D%5D/markdown.ts)

## Public types and import names

The shared `ISpsComponentBase` requires the page language. Pass it through
model and relation variants, local readers, admin forms, table callbacks and
loading views. Host supplies the route language at the page boundary.

Declare public props and any public payload types in the owning `interface.ts`,
including types used by interactive views. A variant discriminator is its exact
literal, not `string`. Export the effective props contract from the public
interface; consumers must not depend on a private singlepage implementation for
its types. A startup override replaces the matching base registry entry and its
props contract. Type-check two variants with different required props and an
override that changes those props.

Name a same-module component after the model, such as `Identity`. In an
entity's own files, use `api` for its SDK or `clientApi` and `serverApi` when
both runtimes are imported. For another entity in the same module use an alias
such as `identityApi`. Name a foreign component with
module and model, such as `FileStorageModuleFile`; a foreign SDK alias includes
module and model, such as `fileStorageModuleFileApi`. Follow the
[SDK naming rules](../../workflows/engineering/review_pr.md#sdk-import-names)
for other entities, including relation SDKs such as `productsToAttributesApi` in Ecommerce and
`ecommerceModuleProductsToAttributesApi` elsewhere. Relations and their loaded data
use the actual relation name, such as `OrdersToFileStorageModuleFiles` and
`ordersToFileStorageModuleFiles`. In client/server readers, alias the local view
as `ChildComponent`. Registry imports and story compositions use descriptive
names; numeric placeholders do not identify their responsibility.

Resource ID and slug props use the receiving component's module as their naming
context. Same-module resources omit the module prefix: an RBAC Widget accepts
`subjectSlug`. Foreign resources include `<module>Module<Model><Id|Slug>`:
`socialModuleProfileId`, `socialModuleChatId`, `socialModuleThreadId`,
`ecommerceModuleProductSlug`, `ecommerceModuleCategorySlug` and
`ecommerceModuleStoreSlug` in RBAC. Keep that name through public interfaces and
client/server forwarding within the module. Host's leaf Page render-reader selects
these explicit resource props, as described below.
Existing SDK payload and database field names retain their own contracts.

The same convention applies to whole foreign records: RBAC props use
`ecommerceModuleProduct`, `ecommerceModuleStore` and `ecommerceModuleOrder`.
The owning Subject's loaded result remains `data`.

For a prop carrying another module's operation or path, name the module,
model and use at the receiving component. For example, an RBAC list receives
`ecommerceModuleProductListPath` because it builds a link to each product.
Follow the value from the Host reader to the rendered link and check it with
a project-specific path.

Put reusable status labels and field help in the owning module's translatable
dictionaries. When changing them, verify a Startup override of one label and
the inherited value of a second label. A project can add a language through
the same lookup.

## Page landmarks

A standard Host Layout owns the primary `<main>` containing its Page Widgets.
Place its shared `before` and `after` slots outside that landmark so global
navigation and the page footer have their own semantics. Composable Widgets
use a thematic `section`, `article`, `form` or the element that represents
their content. Use `header`, `nav`, `footer` and `aside` for their actual roles.
A neutral container suits a Widget or relation that delegates presentation to
another view. Shared navigation and footer retain their semantic elements.

A Page may be configured with several Layouts. An additional Startup Layout
can render a top bar or another supplementary area. The administrator owns
the choice of Layout variants and slots that produces a single primary
landmark. Preserve every configured Layout and its children, including when
multiple default Layouts have been selected. A Page without an available
Layout retains its existing empty body behavior.

Standalone documents, including error and not-found fallbacks and Admin V2,
provide their own main when they render outside Host Layout. The root Next.js
body and shared SDK wrappers do not introduce a second main. Verify the
landmarks of the complete rendered Page after hydration, including responsive
states and access-controlled content. Studio full-page projections follow the
same landmark ownership as their production composition.

## Specialized client/server readers

Local `client.tsx` and `server.tsx` are allowed when the variant needs data
interactions that the shared reader cannot express, such as additional SDK
requests, dependent reads, a custom SDK operation or mapping its result
to the typed view inputs declared in `interface.ts`. Keep the same variant
folder and file roles; this does not require a different component layout.
A visual or interaction change alone continues to use the shared reader.

Before adding local readers, compare the needed requests with the shared
reader and a neighboring specialized variant. Record the SDK operations and
why the shared reader is insufficient in the change description. In
`interface.ts`, identify those operations through the request/result types or
an explanatory comment where their names are not apparent. Use exported SDK
`IProps`, `IResult` or existing model types; declare public request inputs and
the loaded fields passed to the view. Do not repeat SDK request/response shapes
as untyped objects.

- `client.tsx` uses the client SDK hooks and their loading/error states.
  `server.tsx` awaits the server SDK. Implement both paths when the variant
  supports both runtimes, and give the view the same typed result contract.
- Keep data requests in readers and SDKs. Interactive mutations use the client
  SDK in the interactive component or its established hook. Do not add raw
  fetches or a second data-fetching system in the visual component.
- Keep index wiring in the applicable template; do not introduce another
  Reader dispatcher between it and the local readers. When a template or
  generator conflicts with this contract, correct that source too.
- Preserve one owner for Provider and loading/error composition. Local readers
  replace the relevant shared reading behavior; do not wrap an unchanged shared
  reader in another copy of its Provider or duplicate its requests. A visual
  component must not repeat a reader query or use a constant query function
  that prevents subsequent refetch from loading current data.
- In an Admin V2 relation form, import each endpoint from its standard
  `frontend/component` package and pass `variant="admin-v2-select-input"`,
  `isServer={false}`, `form` and `formFieldName`. Register a custom picker
  once in the project's `startup/variants.ts` with its matching props in
  `startup/interface.ts`. Check the default and override through the public
  component in a client render. Verify the browser calls the client SDK on
  the public API origin and the server reader stays on the server.
- Preserve the module dependency order, explicit client-boundary props, query
  subscriptions and mutation cache handling. Specialization changes which SDK
  operations run, not those contracts.

An existing local-reader example is the RBAC Subject variant at
`libs/modules/rbac/models/subject/frontend/component/src/lib/singlepage/social-module/profile/chat/overview/default/`.
Its structure illustrates reader placement; apply the boundary and cache rules
in this contract when changing it or using it as a reference.

## Already loaded SDK results

When a parent reader already owns the current SDK result, use the shared
reader's `dataSource="props"` mode for a child presentation. Pass the loaded
record or collection through its typed public props. This mode performs no
second request and adds no Provider; the parent retains the React Query cache,
loading, error and subscription ownership. A refetch supplies the updated props.
Do not simulate a query with a constant query function or use this mode to
replace production SDK data with static fixtures. Reader bindings remain
inside the template and are removed before props reach the visual component.

## Explicit props at the client boundary

Keep `Component.tsx` server-compatible. Hooks, browser APIs and mutable UI state
belong in `ClientComponent.tsx`. At the JSX boundary between them, select public
UI props explicitly:

```tsx
export function Component(props: IComponentPropsExtended) {
  return <ClientComponent isServer={props.isServer} variant={props.variant} data={props.data} className={props.className} children={props.children} />;
}
```

The example's `children` is a rendered React node. Select only fields required
by the actual view; omit props that its interface does not declare.

Do not forward `{...props}`, a spread alias or a rest object from a shared
reader into a Client Component. Runtime props can include `api`, `clientApi`,
`serverApi`, `Provider`, `Component` and `Skeleton` constructors even when the
view's TypeScript interface does not list them. Destructuring these fields into
another object or casting that object does not make its functions serializable.
SDK bindings and reader implementation props stay inside their owning template.

Public event handlers are passed between components already executing in the
client subtree. Ordinary callbacks created on the server cannot cross into a
Client Component. Existing explicit Server Actions follow their own contract;
they do not make SDK objects or render callbacks valid boundary props.

## JSX slots for composition

A server parent can compose a server-rendered element and pass the resulting
React node into a Client Component:

```tsx
<ClientPanel toolbar={<ServerToolbar data={data} />} />
```

The client renders `toolbar` as a node. It does not import or invoke
`ServerToolbar`, call a server component as an ordinary function, or receive
`renderToolbar={() => <ServerToolbar data={data} />}` from the server.

Render callbacks such as the shared `find` variant's children are valid when
the producer and consumer execute on the same side of the boundary. Resolve a
server callback there before passing JSX to a client view; create client render
callbacks inside the client subtree.

Inside a file marked `"use client"`, nested SPS model and relation components
declared in that file use `isServer={false}`. A server composer must cross into
that client view through JSX first. Setting `isServer={false}` on a model
wrapper from a server composer does not by itself establish a safe boundary.

## Functional Widgets and presentation Widgets

A domain Widget owns the operation: principal and permission scope, SDK readers,
forms, mutations, loading and business state. A Website Builder Widget owns its
presentation: layout, editable copy, imagery and JSX slots. The higher domain
Widget composes its functional content into the lower presentation Widget's
`children` or another explicitly typed ReactNode slot. Website Builder does not
import the domain consumer. Forms, fields and domain entity rows may retain
their own UI inside those slots; the separation concerns Widget composition,
not moving every JSX element into Website Builder.

Static blocks may link directly from Host to Website Builder; presentation-only
interaction does not require a domain Widget. For blocks with domain behavior,
Host resolves the saved external module and Widget ID. The owning domain
Widget reads its explicit `widgets-to-website-builder-module-widgets` relation
with `variant="find"` and a `widgetId` filter, then uses the relation's `default`
renderer. That renderer loads the exact linked Website Builder record, renders
its saved variant with `dataSource="props"`, and forwards the locale and rendered
children. Relation identity, ordering and references stay in the relation.
Authentication, registration, project creation and support decisions stay in
Widget variants. A relation renderer must not switch on those screen names,
accept a business `mode`, select their forms or inject their copy and imagery.
Screen-specific unique indexes are not a substitute for Widget composition.
Authenticated chat list and overview pages target RBAC Widgets. Host forwards
their saved instance and explicit resource IDs; RBAC composes the
Subject operation into the linked Website Builder frame. Social model views
receive explicit resources or rendered children. Do not pass route-derived IDs
from Host down to a lower Widget only to return them through a render callback.
A render callback remains appropriate when the lower reader actually supplies
newly loaded data, provided it stays within one execution runtime.

Different operations use distinct domain Widget variants. Distinct layouts use
presentation variants; changing only stored copy or photographs does not require
a new domain variant. Several domain/presentation pairs may share a stateless
layout within the presentation model without a new relation variant. Public
registries, literal interfaces and singlepage/startup overrides apply to both
parts. Studio compositions expose the same ownership through public model
entries while retaining their independent fixtures and no production SDKs.

A specialized relation variant needs a documented behavior intrinsic to the
association that `default` cannot express. A page's appearance or business
scenario alone is insufficient. When changing existing composition, preserve
content and record IDs through a resumable SDK data flow, fork shared content
before giving scenarios independent variants, and verify repeat/rollback and
both client/server rendering. Export the intended saved records and relations
with the standard dump so the standard seed reproduces the composition on
other installations. Each model or relation controls participation through
its repository configuration. Render the exact saved links at request time.

## Resolved Page parameters

Host Page resolves a URL against its persisted mask once. Its find-by-url SDK
result includes computed `routeParams` keyed by full placeholder names such as
`social.chats.id`. The neutral `IRouteParams` type lives with the route utilities
in `@sps/shared-utils`: it is a readonly map whose missing keys are undefined.
This map is routing context, not a Page database field, entity data or
authentication state. The Host entrypoint removes locale before resolution and
forwards the locale separately.

The Host module adapter or navigation leaf reads the complete map with Page
`variant="url-segment-values"` and its render callback. Its client and server
paths call Page.findByUrl through the owning SDK; client readers share the URL
query and subscriptions. Keep the map inside that callback. Select full keys
there and pass explicit IDs or slugs directly to domain components. Page,
Widget, Layout and relation props do not carry `routeParams`.

Domain Widgets pass explicit resource props or loaded data to Content, client
views, models, forms and relation renderers. Check required values before issuing
reads; a missing ID or slug must not trigger an unfiltered query. Client views
retain explicit serializable props. Entity SDK arguments, query keys and mutation
payloads contain only that operation's actual resource/filter inputs.

Lower modules import the neutral route type and never Host Page components,
SDKs or private types. Host dispatches by external module and exact saved Widget
ID, renders the loaded record through the module's public variant registry and
`dataSource="props"`, and keeps no second registry of business screens. Where a
lower module needs a higher module's operation, expose a typed render slot or
ReactNode slot. Resolve render callbacks on the same side of the client/server
boundary before passing rendered JSX into a client view. Host may compose a
non-Widget Subject control directly with explicit inputs; presentation Widgets
receive rendered controls, not routing maps or authenticated SDK bindings.
Domain session wrappers and authenticated operations belong in RBAC, including
cart/checkout controls passed into Ecommerce presentation slots.

Use one map reader instead of nesting scalar readers for individual keys.
The scalar API remains a compatibility entrypoint using
the shared extraction logic. Preserve encoded path values, exact new map keys,
static-page empty maps and pagination defaults; only a pagination token may
default to the first page. URL parameters never establish the current Subject,
resource ownership or parent/child membership. Those checks remain in the
session reader and scoped backend operations. A change to Page lookup or its
cache dependencies requires its own route/404/cache verification.

## Client state, cache and realtime

Compose the intended interface for each audience in frontend code. Keep
role-specific presentation inside the owning variant. A denied API request
shows an error in the section the user opened. Keep navigation available,
clear data rejected by the server, and keep independent successful reads
visible. Never request a server-generated menu of allowed actions to hide
controls. An account's balance or accepted currencies are domain data.

Use the normal SDK and Consistency cache policies for permission-dependent
reads. A view can briefly retain the previous result while a change to a
role, assignment or Permission is being revalidated. Verify the corrected
result after revalidation, including another open session. Keep credentials
and principals isolated. Mutations check current authority on the server.
Reserve a new exclusion or forced `no-store` for an identified requirement
that standard invalidation cannot meet. Keep inherited private-response
headers and never put private data into a shared public cache.

Client data has separate owners:

- The model/relation SDK uses the shared React Query cache for API results.
  The standard API Provider keeps this cache in memory; it does not restore
  entity data from `sessionStorage`.
- `globalActionsStore` in `@sps/shared-frontend-client-store` is the Zustand
  runtime event log used by the query subscription pipeline. Its compact
  `sessionStorage` snapshot is for debugging, can omit large payloads and is
  not read back to hydrate the store. Do not render business entities from it
  or rely on it to restore a page after reload.
- Temporary controls, draft inputs and per-item pending state stay in the
  lowest owning client component or an established feature-state mechanism.
  A new persistent draft requirement needs an explicit storage/lifetime
  contract; the global event log does not provide that persistence.

The main realtime path is database capture → durable delivery journal → Host's
shared WebSocket → query consistency lifecycle → React Query invalidation and
authorized refetch. Query refs belong to the current principal and API host;
replay, renewable leases and batch version checks recover missed events.
Host records compact notification diagnostics in `globalActionsStore`; entity
data stays in React Query. The registry holds query metadata, not another
entity store.

Legacy events pass through `globalActionsStore` and SDK `subscription(...)`
using `meta.topics` or route fallback. Suppress them only for that query's
accepted, unexpired consistency ref. Keep legacy subscriptions and option
merging for uncovered or old servers. A variant uses this shared pipeline;
it does not open another revalidation WebSocket or add its own entity poll.

Factory SDKs provide mutation cache handling. Hand-written mutations retain
shared cache patching and internal success handling before consumer callbacks.
A local patch updates the acting client; journal reconciliation reaches other
clients and covers derived changes. Additional reads in specialized variants
follow the same contract. Query keys include every filter/page parameter and
principal; changing identity must not show the previous principal's data.

Keep existing data mounted during background fetching and transient errors.
An explicit 401/403 clears inaccessible entity data. Stable ID keys, memoized
rows and callbacks preserve drafts and focus. Administrative tables key their
loaded rows by the record ID, including generated model and relation tables.
The structural checker reports positional keys and index fallbacks in mapped
administrative rows. The chat scroll controller owns
the actual scroll container, retains a visible anchor while reading history,
and follows new content only when already at the end or explicitly requested.

Read `libs/shared/frontend/client/api/README.md` for query/mutation contracts,
`libs/shared/frontend/client/store/README.md` for event storage, and
`libs/middlewares/src/lib/revalidation/README.md` for backend broadcasts and
cache ordering.

## Implementation and review checks

- Verify [record attributes](#record-attributes-in-the-rendered-dom) on the
  rendered model, relation and nested rows, including Startup overrides.
- Check the required file roles, literal variant name, owning layer registry,
  public props union and public component route. Exercise the variant through
  that entrypoint so a missing registration cannot pass as a working view.
- Compare the wrapper with its applicable template. For local readers, verify
  the reason for specialization, SDK input/result types and supported runtime
  paths; check whether Provider, loading ownership or requests are duplicated.
- For current-Subject variants, check the `me/<module>/<model>/<operation>`
  folder grouping and trace the loaded Subject from its reader to the view.
  A pure foreign-model wrapper without a Subject read does not belong in a
  Subject `me` variant. Check module-qualified props for foreign records.
- Trace API data through React Query, realtime events through the shared store
  and SDK subscriptions, and persistent UI state through its explicit storage
  contract. Check cache patching and cross-client reconciliation for affected
  queries, including additional reads in specialized variants.
- Trace the runtime props reaching each Client Component, including objects
  added by a parent reader. Check every ordinary function prop's producer and
  consumer, and verify that slots carry nodes rather than server render callbacks.
- When SDK selection or request routing changes, configure distinct public and
  server API origins. Trigger the interaction through the real component and
  SDK. Observe the request at the HTTP boundary, including dependent requests.
  Verify the destination, method, expected session scope and resulting UI or
  cache update. Use a test session and omit credential values from evidence.
  Mocking the SDK method hides which address it chose.
- For a boundary regression, exercise the public component through its real
  shared reader. Verify loaded data and the absence of SDK bindings in the
  client view props. A test that calls only the visual component skips that path.
- Run the relevant type checks and tests, then open the affected Host route and
  exercise its controls. Inspect browser and server errors for serialization,
  hydration and server/client import failures. Dev-server `Ready`, HTTP 200 or
  a TypeScript pass alone does not establish successful RSC rendering.

Record the verified route and behavior, or the concrete runtime verification
gap. A reviewer reports a violation with its triggering path and consequence
under the review workflow's evidence rules.
