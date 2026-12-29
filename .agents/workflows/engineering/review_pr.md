---
description: Review PRs and local diffs for SPS dependency boundaries, API/cache consistency, and concrete behavior risks.
---

# Review a pull request

Review the selected diff and the paths it changes. Report the behavior at risk,
its trigger, and the evidence the developer needs to choose a fix or an
exception. Reviewing does not authorize implementation, publication of GitHub
comments, Project transitions, approval, or merge.

## Before a commit and before a pull request

The implementing agent owns Code Review for the complete change, including
work from other agents. Before reporting readiness, review the final diff
against the task baseline, including unstaged edits and new files in scope.
This applies even when no commit was requested. A delegated review covers
only the revision and paths it examined.

Fix confirmed defects within the authorized task immediately. Repeat the
affected checks and review the resulting diff after each correction. Do not
commit or report readiness while a confirmed defect in scope, a required
check or a decision on an exception remains open. Report the specific blocker.
For a review-only request, report findings and leave the files unchanged.

1. **Before each commit**, inspect the staged diff and new files. Review each
   affected owner and the shared path that changed. Run the relevant behavior
   tests, lint and type checks. Check that results reflect the staged version.
   Identify unrelated working changes that could affect the result.
2. **Before opening a PR or pushing an update**, review the entire branch
   against its actual target, including earlier commits. Verify the proposed
   head with the affected suites and business scenarios. Build affected apps.
   Before handing a feature PR to Code Review, [propose browser scenarios in
   the conversation](../../../README.md#propose-browser-scenarios-before-code-review).
   When repository data, access rules or seed behavior changed, check the
   standard dump for unexpected rows, secrets and installation-specific grants.
   A dry run of a migration alone cannot verify the dump.
3. Investigate failures, fix regressions and repeat affected checks after the
   last edit. Distinguish an inherited failure with baseline evidence. Record
   the scope, commands, results, excluded changes and remaining gaps. Never
   mark a skipped or failing check as passing. For review of an existing PR,
   verify this evidence against the current head and report missing checks.
4. In the handoff, summarize what Code Review covered, what was fixed and
   which checks passed on the final revision. Confirm the commit ID and its
   contents before reporting a commit. Verify the remote revision before
   reporting a push.

### Engineering documents

For changes under `thoughts/shared/`, verify the [active layer](../../contracts/engineering/repository-context.md#artifact-namespace).
Run `npm run check:thoughts` for the working archive, `npm run check:thoughts -- --staged`
for a proposed commit and `npm run check:thoughts -- --base "$BASE_SHA"` for
committed changes against the PR base. Distinguish existing archive problems
from paths introduced in this revision. For upstream updates check the
[pre-sync versions](../../contracts/engineering/downstream-migrations.md#engineering-documents-in-thoughtsshared)
when a child has changed inherited records. A successful rename alone cannot
establish who wrote the document.

At the end of review, check [what to keep](../../contracts/engineering/process-artifact.md#what-to-keep)
against the final changes. Flag a missing rationale only when a concrete
maintenance decision depends on it. For cleanup diffs, verify the
[closure evidence](../../contracts/engineering/process-artifact.md#closing-an-issue)
and follow links from retained consumers. Review itself stays read-only.

### SPS checks for every affected module

- For framework changes, run `npm run check:framework-startup`. Inspect the
  generator output, public imports, apps and shared packages as well as the
  module tree. Keep behavior in Singlepage. Only backend inheritance and
  dependency injection may need forwarding classes in Startup. Check the
  default behavior with empty project registries and then exercise an actual
  project override through the public entrypoint. A downstream project owns
  its Startup code and can register custom behavior there.
- Check that each model and relation exposes one `frontend/component/index.ts`.
  Consumers select the view through `variant`. Reject per-variant package
  entrypoints and imports of an endpoint's private reader from a relation
  form. In Admin V2 change an endpoint, inspect the saved ID in PATCH, then
  reopen the form. Repeat with a Startup variant registered by the project.

- For MCP changes, verify the published operation through a client and check that a project override still inherits other framework entries. For API changes consumed by MCP, trace the call through the owning server SDK. Select the applicable scenarios in the [MCP development contract](../../contracts/engineering/mcp.md#verify-the-client-contract).

- Check the [migration baseline](../../contracts/engineering/backend-code-style.md#migration-baseline)
  across the full PR. Flag migrations that cancel each other and compatibility
  code or upgrade instructions that serve only an undeployed branch revision.
- Keep `apps/api/app.ts` limited to composition, infrastructure and startup.
  Pass ready adapters into middleware. Put URL rewriting, calls into a module,
  policy and domain orchestration behind the owning module's interface.
- Trace a list, one row and a standalone opening. A partial record or metadata
  needs a detail reader. Keep table rows extensible. Trace repeated requests
  with actual SDK options before changing a reader. Verify both admin versions.
- Check [variant registration](../../contracts/engineering/frontend-components.md#framework-and-project-ownership)
  in components and generator output. The merged registry spreads `singlepage`
  first and `startup` last. Verify that a project can replace one key and
  still render another inherited view.
- Resolve variants through the effective registry. Keep empty Startup service
  subclasses that provide overrides. Look for equivalent logic before adding a
  helper. Share domain behavior in its owning service and generic behavior in
  the existing shared package. Check incoming relations and cycles including
  those through reexports.
- Verify permissions by stable identifiers. Ordinary CRUD removes exact grants
  on deleted records, including cascaded rows. Surviving records keep their
  own grants. Test author-managed actions separately through Subject, including
  ownership, revocation, shared material and rollback after partial failure.

### Test behavior and inheritance

Apply the [shared testing contract](../../contracts/engineering/testing.md).
Check that named operations and tests share the
[owner's folder](../../contracts/engineering/code-placement.md#operations-and-their-tests).
Verify that a moved test runs once in its intended suite and that a module
scenario is registered for the intended project and issue. Check imports
from Startup and any scripts that refer to the old file path.
Trace each changed behavior from the actor's entry point to an observable
outcome. For each lower-level check, identify the distinct failure it detects.
Before accepting a merge or deletion of cases, locate the surviving assertions
for each material refusal, identity, transport and transaction boundary.

Check that Startup can change steps without changing shared expectations.
Review existing project overrides when a shared step gains a caller.
The new caller must accept the same result or use a separate step.
A missing observation, failed override or empty selection must never count as
success. Look for an independent read of effects, an actual denial of private
data, and a regression that fails on the broken behavior. Flag source-text
assertions, mock-only success and test data that can affect another user.
Distinguish confirmed failures from gaps in browser, API or project verification.
For a controlled HTTP response, check that the real reader observes a change
or refusal and that no unexpected request can escape to a live service. For
generated code, verify the project can still use its own extensions after
regeneration. If a child process prints a report, check that a timeout fails
the test even after output and that the report contains observed results.
Check the claimed scope against the setup. A browser rendering a test
consumer cannot establish live transport delivery. A hidden download link
leaves direct access untested. For a renewal, locate both paid periods and
check what the buyer sees after duplicate callbacks on different processes.
See the [examples by boundary](../../contracts/engineering/testing.md#choose-a-boundary-for-each-failure).

## Scope and evidence

Use the requested PR, base branch, commit, or uncommitted diff. Record the
revision and comparison base when available. Reuse relevant ticket, process,
research, and plan artifacts under the repository-context and knowledge-first
contracts; verify their load-bearing claims against the selected revision.

Read root guidance, then the changed module and entity READMEs. Follow unchanged
callers, middleware, relations, and consumers only as needed to establish a
finding. If the code conflicts with its documentation, report the mismatch and
identify which behavior the current implementation provides.

A module-level import graph is a starting point. Distinguish schema references,
type imports, frontend composition, SDK calls, and backend execution before
calling an edge a runtime cycle or a forbidden dependency. An existing pattern
is evidence of current practice, not automatic permission to repeat it.

For Admin V2 changes, trace the record ID from the parent composition and open
the component from a second context. Flag domain components that parse project
URLs, registries that bypass Startup overrides, and local copies of shared
table, form or reader behavior. A specialized reader or component needs a
specific data or interaction requirement that the existing shared component
cannot represent. Cite the applicable shared component in the finding.

## Dependency boundaries

Review backend changes against the [backend implementation contract](../../contracts/engineering/backend-code-style.md).

Read `.agents/contracts/engineering/module-dependencies.md` and check changed
modules against its confirmed top-to-bottom order. For each cross-module import
or reexport, determine the owning source and target modules, resolve aliases and
barrels, and flag a target above the source. This applies to backend code,
schemas, SDKs, frontend composition and type-only imports. A type-only violation
is a boundary finding without being proof of a runtime cycle. Applications
compose modules outside this order.

Keep these orders separate:

- **Backend execution:** controller/handler → service → repository → database
  or storage provider. App/bootstrap owns composition and DI. Route middleware
  belongs to its module middleware package; global middleware is assembled in
  `apps/api/app.ts`.
- **Domain ownership:** a consuming model or orchestration service depends on
  the lower capability it uses. Check the applicable module README for the
  established direction. File Storage owns stored bytes and File records;
  Knowledge owns Source reconstruction. Ecommerce owns reusable commerce data;
  RBAC subject surfaces own authenticated commerce orchestration.
- **Framework inheritance:** `singlepage` supplies the base, `startup` extends
  or overrides it, and the public entrypoint exposes the effective result.
  Do not confuse the `startup` business module with that extension layer.

The established boundaries include Knowledge → File Storage and RBAC subject →
Ecommerce. Flag a new reverse dependency with the concrete path and consequence.
Keep domain rules out of the global permission resolver. Shared primitives and
storage providers must not acquire domain orchestration responsibilities;
global middleware and host/widget composition are integration code and need
their own dependency analysis.

Model associations use explicit relation packages. Trace relation ownership,
foreign keys, cascades, and consumers when an association changes. A deletion
can affect more models than its returned entity describes.

Frontend and external callers use model/relation SDK providers. Backend DI
composition is already documented for Broadcast hot paths and the RBAC
permission resolver. For any direct service, repository, or SQL call, establish
which API-boundary responsibilities it bypasses and how those responsibilities
are fulfilled. Preserve transaction and partial-failure semantics when
considering a replacement with separate HTTP calls. Do not report a direct
read or a documented DI call as a cache bug without tracing its actual effect.

The confirmed module order is mandatory. A proposed change to that order or
an exception requires operator confirmation; an existing upward import does not
establish an exception. Report unclear ownership with its path and consequence
and keep accepted exceptions within their documented scope.

## Structural checks that need more than an import-order scan

Apply these checks to the affected paths and their real consumers. A passing
broad test run does not replace the checks below. Record each manual-review
comment against a verified finding, proposed correction or evidence-based
explanation; distinguish planned work from implemented and tested work.

### Studio and frontend contracts

Run `npm run check:record-attributes` for frontend changes. Apply the
[record attributes contract](../../contracts/engineering/frontend-components.md#record-attributes-in-the-rendered-dom)
to the final DOM, including shared UI, generators and Startup overrides.
Trace `data-module`, `data-variant`, `data-id` and exactly one of `data-model`
or `data-relation` back to the rendering variant and its loaded record.
Check conditional roots, delegated props, portals and nested rows. Verify
two placements of one model can be distinguished by their relation IDs.
Report a missing wrapper, wrong owner, lost attribute or substituted ID with
the selection or admin action it affects. Verify create and empty states
expose no invented ID.

For a linked cover, hover the image in Edit and open the picker from the
card. Check that the branch includes the File and its placement, even under
a stretched link. Scalar fields belong in the model form. After exiting
Edit, verify that clicking the cover navigates as before.

Check that Edit uses the effective Admin V2 registry and that adding an
editable form requires no second registration. Verify the record ID on
read, update and deletion, including a nested form and read-only rows.

For Admin V2 relation changes, apply the [relation table contract](../../contracts/engineering/frontend-components.md#admin-v2-relation-tables). Follow each row action to its actual record or authorized command. Check mixed variants, endpoint direction, and selection scope before passing the review.

- Workspace is independent of Modules in implementations, tests, fixtures,
  stories and generated stories. Resolve aliases, reexports, type imports,
  literal dynamic imports, assets/styles and expanded globs; trace dependencies
  through helpers and tools. Check the actual Storybook entrypoints. Separate
  Modules stories in the same Storybook are allowed; a Workspace dependency
  reaching Modules is not. An isolation check that excludes tests does not
  establish this boundary.
- Read the frontend component contract and applicable Studio docs. Public props
  belong in `interface.ts`; each variant has a literal discriminator. Verify
  the effective public union and registry through both base and startup
  implementations, including an override with different required props.
  Check the generator as well as authored output. Meaningless `VariantN`,
  `IdentityActionN` and `Example` wrappers require descriptive names; distinguish
  a story wrapper from the component it renders.
- Static icons render without a Website Builder Feature record. Studio Modules
  use their shared icon entry with layered collection variants; Workspace owns
  its own assets. Genuine database-backed Feature views keep model ownership.
  Review loading coverage for each affected model and distinct variant layout;
  a parent frame is not a substitute for child loading. Production transfer
  uses the existing `Skeleton` node parameter for Suspense and client loading.
- A locally specialized reader is allowed for a documented SDK operation.
  Preserve one query/Provider owner and the standard index/client/server/view
  roles. Trace extra wrappers, queries in visual components, and constant
  query functions that would freeze an initial result. Verify refresh after a
  mutation or realtime event, not just the first render.
- Check the server-compatible `Component.tsx`, explicit client props and
  `ClientComponent.tsx` runtime. Local helpers can implement variant-specific
  interactions and visual elements. Use the owning model or relation component
  and SDK for existing business data and operations. Check dispatch against
  own effective registry keys and preserve valid data-only entrypoints.
- Check the [Page landmarks](../../contracts/engineering/frontend-components.md#page-landmarks)
  in Studio and the hydrated Host DOM. With several Page Widgets, verify
  that the standard Layout supplies one visible `main`, with global navigation
  and footer outside it. Check thematic Widgets for a `section` or another
  element appropriate to their content. Trace nested `main` and `role="main"`
  through the active Startup overrides. Preserve administrator-configured
  supplementary Layouts. Check independent error and admin pages.
- Run `npm run check:frontend-components` for the structural audit. Review
  dynamic findings against the actual variant registration and runtime call path.
  Check mapped row keys against persisted record IDs and keep pending state and
  draft edits with the same record after sorting or refetching.

### Public imports and environment names

Apply the [library and configuration rules](../../contracts/engineering/code-placement.md#public-imports-and-environment-names)
to every changed file, including tests and deployment templates.

- Check that library consumers use named exports from the public entry point.
  Report deep imports of exported controls such as `@sps/shared-ui-shadcn/tabs`.
  Verify the runtime boundary before changing a documented isolated entry point.
- Flag new environment names with an `SPS_` prefix, including after an
  environment selector such as `PREVIEW_`. Trace the descriptive name from
  configuration to its readers and check overrides for each environment.

### SDK import names

Check every changed source file, including services, Markdown, tests and tools.
Block incorrect SDK aliases in the review scope. Identify the owner from the
import path, including when a relation points to a different module.

- In a model or relation's own files, import its single client or server SDK
  as `api`. When the file imports both runtimes of its own SDK, use `clientApi`
  and `serverApi`.
- For another model or relation in the same module, name the SDK after the
  entity, such as `productApi`, `productsToAttributesApi` or
  `attributesToBillingModuleCurrenciesApi`. Keep the full relation name for
  imported components and loaded relations too.
- From another module or an application, prefix the name with the owning
  module and `Module`, as in `billingModuleCurrencyApi`,
  `fileStorageModuleFileApi` and `ecommerceModuleStoresToProductsApi`.
  Use the same module and entity prefix for other named SDK exports.
  For example, Host imports `api as rbacModuleSubjectApi` and
  `privateMediaTarget as rbacModuleSubjectPrivateMediaTarget` from
  `@sps/rbac/models/subject/sdk/server`.
- When both client and server SDKs for another entity are imported in one file,
  insert `Client` or `Server` before `Api` on both names.

Run `git diff --name-only --diff-filter=ACMRT -z <base>...HEAD | xargs -0 node tools/agents/sdk-imports.mjs`
against the PR base. For local work, pass all staged, unstaged and new paths
to the same script. It reads working files, so verify they match the revision
under review. It checks named `api` imports from model and relation SDKs.
Inspect other imports and loaded variables manually. Run
`npm run check:sdk-imports` to audit all tracked sources and report existing
findings outside the change separately.

### Independent section reads

Apply [management by relationship and reading by audience](../../contracts/engineering/testing.md#management-by-relationship-reading-by-audience)
and [independent section reads](../../contracts/engineering/frontend-components.md#independent-section-reads).
For each section record the reader, SDK operation, HTTP method and path,
returned fields, authorized audience and query key. Trace a management
write through Subject to its route Permission, current relationship and
child membership. Check the actual audience of each read, including
counts, relation rows and paid records. A successful route check alone
does not prove ownership.

When methods share a path, exercise each HTTP verb with its own grant
and with only the other verb's grant. Check HEAD against GET. Register
route middleware on its method and verify the whole chain after the
change. A handler can lose a required guard if it previously relied on
middleware registered for a different method.

Exercise a 403 and a transient failure on one source while its siblings
succeed. Check the values, section link, local retry, a change of object
during loading and a second session with warm data after a write,
revocation and restoration. Verify a retry requests only the failed source.
Compare request counts for one and ten rows. If several sections depend
on one response, document why they share an audience and must fail together.

Run `npm run check:sdk-reads` and inspect each file and line it reports.
This diagnostic flags literal single-ID collection reads and IDs nested
in query or body fields for named path segments. Review dynamic calls,
aliases and the actual outgoing URL manually. A relation lookup by a
foreign key is a collection read. Before replacing a filtered collection
read with a direct ID lookup, verify that the effective service applies
the same record scope. Test the returned fields after revoking access to
one record while leaving the route available. Keep tests focused on
observed behavior.

### Client and server SDK execution

Check [operation names and ownership](../../contracts/engineering/backend-code-style.md#operation-names-and-ownership).
Trace a collection to `api.find` and an ID to `api.findById`, including
specializations. Require the complete factory API on both sides. Reject a
parallel CRUD route, permission check or SDK alias introduced just for an
admin screen. Check that the component dispatcher handles a missing variant
like Currency and still picks a Startup replacement.

Compare the repository's public `ISelectSchema` with `IModel`, both CRUD
factories, the App, Controller, Service and the serialized record. Check the
detail and mutation responses with a project field. Keep private repository
state outside the public schema. Reject a receipt, table projection or
computed participant field used in place of the stored record. Check the
method and permission for a separate calculation.

For `findPopulate` and `findByIdPopulate`, require the owning SDK to export
`interface IModelPopulate extends IModel`. Import it under the consuming
entity's local name, for example `IModelPopulate as ITransactionPopulate`.
Compare a base row and its populated result by value, including nulls,
Startup fields and the row's own ID. Check full link and endpoint records
too. Reject fields dropped by a projection or replaced by a computed value.
Follow each nested relation to the owning service. Verify pagination,
cycle boundaries, permissions, the fields a caller can actually see, and
invalidation after an associated row changes. Test that reading the base
record alone does not grant the populated response. Check that the response
contains no data outside the declared graph.

For changes to frontend code, shared helpers or SDKs, trace the affected
operation from the entrypoint to the request. Include unchanged callers when
moving a component under `"use client"`. Follow imports, reexports, effects,
event handlers and callbacks through the effective Startup implementation.
For a Server Function, check its body on the server. Check the actual branch
of a shared reader and the [props crossing the boundary](../../contracts/engineering/frontend-components.md#explicit-props-at-the-client-boundary).

Block a browser path that executes a server SDK with server defaults or
loads server-only dependencies. Browser reads and mutations use the owning
client SDK. Server readers await the server SDK. A type import, an unselected
branch or a client SDK calling a shared HTTP operation with `clientHost`
does not establish server execution in the browser. Check which API host,
session and cache behavior the operation actually uses.

When the operation changes or a mismatch is suspected, follow the
[frontend verification steps](../../contracts/engineering/frontend-components.md#implementation-and-review-checks).
Record the trigger, call site, selected SDK and observed or inferred request
destination. Distinguish a traced path from a request observed in the browser.

### Instance composition and complete user operations

- Apply the Functional Widgets and presentation Widgets section of
  `.agents/contracts/engineering/frontend-components.md`. Trace principal,
  queries, forms and mutations to the domain Widget; trace layout, copy and
  imagery to Website Builder. The default relation forwards the linked record
  and JSX slots without screen-specific modes, form selection or content
  overrides. A specialized relation needs association-specific evidence.
  Verify public variant registrations and preserve saved content during any
  split of a shared presentation record.
- For authenticated chat lists and overviews, trace Host → saved RBAC Widget →
  default Website Builder association → rendered Subject content. Flag a Host
  adapter injecting a chat Subject operation into a lower module through
  route-derived callbacks. Lower readers may still supply newly loaded data
  through same-runtime render slots. Verify both an ordinary member and an
  administrator observing a chat without joining it; Chat and Knowledge access
  must follow their existing RBAC scope consistently.
- Check resolved Page parameters against the frontend contract. Host leaf
  compositions use Page's url-segment-values render-reader, keep the complete
  map inside its callback and pass explicit IDs/slugs directly to domain
  components. Flag routeParams in Page, Widget or relation props, missing-key unfiltered
  reads, whole-map entity query keys, imperative visual SDK calls and Host imports
  from lower domain modules. Retain public domain variant dispatch, scalar API compatibility,
  locale/pagination behavior, current-Subject isolation and scoped guards.
- Trace Host `externalWidgetId` through the owning module Widget and explicit
  relation to its content Widget. A variant selects a renderer; global
  `find({ variant })` or fixed-slug lookup does not establish an instance
  association. Flag Host business-variant branches that compensate for missing
  relations. Check schema, SDK, admin/MCP consumers, data cutover, idempotence
  and rollback; generate Drizzle migrations and leave snapshots untouched.
- A local scripted landing demo must work without a saved Social Chat record
  or live AI request. Keep its state in the owning Website Builder view and
  follow the module order when moving presentation code.
- CRM forms follow Form → Step → Input/options. Trace `control`, stable field
  paths, required/disabled state and ordered multiple Steps all the way through
  submitted data, stored Request, Form–Request relation and notification.
  Visual parity or a successful Request write alone does not prove submission
  correctness. Verify ownership of the referenced inputs/options before writes.

### Blocking domain architecture findings

Trace each new rule to the component that already owns the behavior. Block
duplicate checks, writes and cleanup across layers, including database triggers.
For RBAC Permission, check the agreed permission model and the scope of the
task. Block changes to grant semantics or special handling in dump, seed or
authorization unless the task explicitly calls for that change.

For every changed relation, name its two endpoints and match them to the
persisted columns, including references carried in text, arrays or JSON.
Block a third participant on the row. When the association itself is an
endpoint, follow its primary key to the original two participants. For each
amount, balance or total, trace the write and the authoritative model read.
Block a second stored copy of a value derivable from those endpoints. Verify
the resulting read and replay against the affected business operation.
Trace an expanded response back to its physical owner. For Billing Transaction,
block persisted receipt objects and participant IDs on the model. Check that
the service obtains participants through relations and reconstructs the
receipt after a reload, including both currencies of an exchange and any fee.
Trace the values assigned to fee labels and idempotency keys at the call site.
An order-line or assignment ID copied into a text field is still an entity
reference. Follow the owning module's binary relation when locating the payment.

Block a second table for the same pair of business entities. Resolve both ends,
including relation endpoints and reverse order, and check how the existing
`variant` can represent the change. Flag endpoint, pair or role uniqueness
introduced for one workflow without an explicit requirement or evidence of
widespread downstream harm. Follow a replay-sensitive operation through its owning
service and test concurrent requests for the same payment. Run `npm run admin-v2:relations:check` to verify endpoint pairs against the registered catalog.

Apply the [domain data and relations contract](../../contracts/engineering/backend-code-style.md#domain-data-and-relations)
to changed schemas and their callers. Trace each relation to its endpoints,
API response, SDK and operator screen. Check that the ID in the response resolves
to the entity named by the route. Trace repeated fields back to their writer and
any claimed snapshot to the event that freezes it. Check the owner of IDs in
JSON and arrays as well as declared foreign keys. Inspect the SQL and the
service override that implements the business rule. Check that names explain
what moves, who acts and which resource an identifier names. Trace domain
calculations found in an SDK back to their service. When a dynamic import
bypasses a registry cycle, follow the static imports and fix the dependency
that introduced the cycle.

When the diff violates one of these rules, report **Changes requested**.
Identify the record, field or route and the consumer affected. Keep that verdict
until the fix is verified or the developer explicitly accepts a documented,
scoped exception. An unanswered evidence question remains open. Passing tests,
an import scan or a reply in the review thread do not resolve a verified
architectural finding.

### Management by relationship, reading by audience

Apply [Управление по принадлежности, чтение по аудитории](../../contracts/engineering/backend-code-style.md#management-by-relationship-reading-by-audience)
to **every changed reader and action**, including callers, exports, previews,
jobs and custom Startup implementations. Record the actor, method, path,
effective Permission and role links, required stored relations, released
fields or side effects, and cache scope. Trace a denial as well as a success.
Mark confirmed violations **Changes requested**. State which actor can read
or change which record, or which public reader loses caching. Request missing
behavioral evidence when a required boundary remains unverified.

- **Public reads.** Follow the model or relation SDK to its direct API and
  global Permission. Reject a login requirement, Subject proxy or blanket
  `no-store` added for public content. Inspect guest HTML, metadata, counts,
  populated results and file URLs. A public article must not contain paid text.
- **Audience.** Compare exact record grants with wider templates, archived
  assignments and installed seed data. Test the placement, widget, nested
  relation and bytes independently. A reader who bought a subscription can
  read the selected block but cannot edit it or another author's publication.
  Warm the guest and signed-in caches, revoke and verify after revalidation.
- **Management.** Require the current relationship to the actual parent.
  Reject a branch that treats a read Permission, a product role, a creator ID,
  an admin flag or a supplied foreign key as the management relationship.
  Confirm the caller cannot move the same product to a second store by adding
  a SKU, even if they own both stores. Test a second SKU in the original store.
- **Participation.** Trace [the paid service example](../../../libs/modules/rbac/README.md#paid-service-example)
  from checkout to delivery. Try exchanging the thread, stage, message and
  artifact IDs between orders. Check that the buyer cannot edit a funnel, a
  previous assignee cannot submit the next stage and a second buyer cannot read
  the first buyer's messages or files. Verify a legitimate reply and download.
- **Independent operations.** Check actual HTTP verbs, SDK methods, route
  middleware, effective services and overrides. Two URLs that still dispatch
  arbitrary commands by body have the same defect as one URL. After a denied
  write verify the record, events, billing and grants are unchanged.

### Subject action routes

Apply [One action, one route, one Permission](../../contracts/engineering/backend-code-style.md#one-action-one-route-one-permission)
to new or changed user actions. For each action trace the SDK request,
mounted method and path, effective Permission and role links, route
middleware, handler and service selected after Startup overrides.

- Trace the SDK name from the parent to the requested child. Check
  [operation names](../../contracts/engineering/backend-code-style.md#operation-names-and-ownership)
  against the HTTP path and result. For example, `ecommerceModuleStoreFindByIdOrderFind`
  requires a store ID and returns a page. Its `OrderFindById` counterpart
  also requires the order ID and returns a single order. Flag UI group
  names that hide the owning module, path IDs accepted only as filters, or
  a second ID that can override the path. Exercise two stores managed by the
  same Subject to distinguish a wrong parent from a missing membership.
- Check that each write imports its own schema and declares its input and
  result. Flag a shared command map when adding a write for one resource
  requires editing the registry for unrelated domains.
- Compare the new route with an existing action in its model. For Subject
  use `OrderPaymentCheck` as a reference. Follow the [action structure](../../contracts/engineering/backend-code-style.md#follow-the-existing-action-structure)
  through the individual Singlepage and Startup handler and service files.
  Request changes for a second dispatch convention, a grouped override file,
  or extra authorization checks without a business requirement. Distinguish
  duplicate middleware from a necessary recheck under a write lock.
- Distinguish [ownership and purchased access](../../contracts/engineering/backend-code-style.md#ownership-and-purchased-access).
  For store management trace the signed-in Subject, the active `owner` link
  and the link to the requested child. Check a second owner, a former creator,
  a foreign store and a store with no owners. Flag generated management roles,
  per-child grants or access that survives through a creator link. For
  subscriptions trace the purchased
  role and its read permissions and verify that editing still requires ownership.
- Follow a denied request into the rendered section. Reject new API flags,
  action lists and extra queries whose purpose is to hide frontend controls.
  Confirm the error is visible and stale denied data disappears. Keep the
  section and unrelated successful results available.
- Request changes if separately grantable actions share a command endpoint,
  including a body-selected method, entity or operation, or if a client
  gains raw CRUD access to perform a scoped action. Name two actions the
  project cannot grant independently. Check old endpoints after migration.
- Verify the caller against the path and each stored relationship in order.
  Flag missing checks and handlers that trust a supplied parent or child ID.
  Confirm a private template has the intended role links after seed and on
  upgrade. A Permission without role links is public.
- Block an access class or dispatcher that forces a project to copy other
  checks or actions to change one. Trace a single override through the
  effective entrypoint and verify a sibling still inherits Singlepage.
  Distinct route names calling the same command switch do not satisfy this rule.
- Require [behavioral evidence](../../contracts/engineering/testing.md#subject-action-permissions)
  for independent permissions, cross-parent denial and revocation where
  applicable. Reusing the same policy inside a transaction protects a write
  against a concurrent change. Check that the policy has one implementation.

Report a confirmed violation as **Changes requested** with the affected route,
caller and evidence. Keep unrelated legacy routes outside the verdict.

### Service boundaries and grants

- Trace cross-model operations through the effective services, including
  aggregate reads, authorization and side effects. Check the result with
  a Startup replacement. Flag a foreign table read or repository call
  even if both entities belong to the same module.
- Check every fixed variant key is a literal string and each SDK registry
  is an array of strings. Keep business variants out of shared helpers.
- For role-based access, require stored Subject assignments and live
  Role and Permission links. Verify a renamed role still works and a matching
  slug or file variant alone gives no access.
- When a public response depends on related records, exercise it as a guest
  for both a newly created record and a restored one. Check each required
  link after seed remaps IDs. For an offer, verify the available currencies
  and the quoted amount while restricted tariffs stay private.
- For each single-row constraint, identify the consumer that depends on
  it. Test multiple owners, assistants across stores and restore conflicts
  where they apply.

### Service ownership and transport changes

- A model service uses its own repository. A module facade, handler or indexer
  delegates to the effective child model/relation or lower-module service;
  constructing its repository, importing a private service implementation or
  querying its tables directly bypasses that owner. Review bootstrap/startup
  selection and hidden entrypoints such as generic CRUD, CLI and jobs. Do not
  fix this by renaming the same repository or creating circular service calls.
- Preserve a shared transaction scope, lock order, conditional revisions,
  attachment snapshots and post-commit publication across service boundaries.
  Never mutate a shared repository's database handle per request. Do not split
  one atomic operation into SDK HTTP calls. External storage/model calls have
  separate failure and compensation behavior from database rollback.
- For a retryable write, trace the operation key from the original client
  request or provider event. A lock on a newly generated order ID cannot
  identify a retry. Check that the service looks up the original result
  within the correct owner scope before repeating a charge or creating
  another record. Simulate a lost response, replay the same input and
  verify that a new key still permits a separate operation.
- Before replacing self-HTTP with DI, enumerate the inner writes and actual
  route topic resolution, cache bumps, WebSocket events, authorization and
  other middleware effects. A controller's outer route need not cover those
  writes; a job has no outer HTTP route. Retain or explicitly replace each
  effect for every entrypoint and verify a warmed reader plus another client.
- For Knowledge attachments, SVG is unsupported across upload, existing File
  association, generic relation CRUD, CLI, rebuild and AI history/context.
  Check bytes as well as declared MIME/name before writes or model payloads;
  renamed files and legacy records need coverage. Preserve original stored
  Files and render a blocked Knowledge card. Do not claim an access exploit or
  XSS solely from a layer violation or the presence of an SVG file.
- For catch-all generation changes, compare dev and production branches and
  distinguish build-time path enumeration from on-demand rendering/ISR. Check
  `dynamicParams`, effective fetch/dynamic behavior, first/repeated requests,
  revalidation and authenticated cache isolation. A build's SSG label alone
  does not prove the route's cache behavior.

## API and cache review

Check cache behavior for changed API routes, SDK requests, backend mutations,
and their readers. Also check a job or CLI mutation when it affects data served
by the API: it has no outer HTTP middleware by default.

1. **Read identity and access.** Trace authorization before a response-cache
   hit. The consistency cache partitions full URL/params, host, credentials,
   locale/representation and epoch, then checks PostgreSQL generations.
   Keep the default SDK and API cache policies. Require a concrete reason
   for every new exception or forced `no-store`. Warm the read, change a role
   or ownership link, and verify the result after revalidation in two sessions.
   A brief stale display during revalidation is acceptable. A cross-user
   response, stale data after revalidation or a write authorized by an old
   view is a defect. Respect inherited private-response headers.
2. **Capture and read coverage.** Check the generated catalog and deployed row
   and TRUNCATE triggers for each changed Table, including cascades, direct SQL,
   CLI and jobs. Reads record candidate scopes before SQL, including empty
   relations, count and top-K candidates. Run
   `node tools/dev/audit-consistency-reads.mjs`. Trace each foreign read to
   the effective service that owns it. A repository can register an endpoint
   but must query and write only its own records. Check template SQL and
   indirect imports manually. Register dependencies for each projection with
   `await source.track(...)` or use the owning repository's tracker before
   reading. Exercise a narrower Startup scope, archive and restore, and a
   competing write where the operation uses row locks.
   Unsupported predicates widen to collection generations. Missing coverage or
   descriptors exclude an answer from the new cache. Effective service calls
   use the shared transaction scope; domain publisher setters and another
   cache relation graph are not required.
3. **Ordering and recovery.** Generations and outbox commit with the write.
   Check serialized delivery sequence/checkpoint, Next invalidation before
   journal delivery, per-process journal readers, replay/resync, bounded frames,
   renewable private refs and epoch reset. A late cache SET must fail a later
   generation check. An API response remains verifiable during dispatcher
   outage; public Next ISR retains an eventual window and finite TTL. Private
   mutable reads stay dynamic/no-store at the Next boundary.
4. **Client consistency.** Query identity includes every parameter, API host
   and principal. The shared consistency lifecycle binds metadata to that query,
   coalesces refetches and checks versions after reconnect, focus or missed
   heartbeats. Legacy suppression applies only to an accepted, unexpired ref
   for that query. Hand-written SDKs retain topic metadata and subscription
   cleanup for uncovered reads. Mutations patch shared list/detail/count caches
   before consumer callbacks and retain cross-client reconciliation.
5. **Aggregates and UI.** Follow actual reads through services, nested HTTP
   descriptors, memory caches and Next tags. Snapshot-dependent aggregates use
   one SQL snapshot. Warm the answer, mutate a relation/quantity/price, then
   check another client. Preserve mounted content on background fetch/error,
   clear data after 401/403, and verify draft, selection, stable row references
   and scroll anchors. Healthy chat has no component-level polling.
6. **Rollout evidence.** Distinguish off, observe, compatibility and enabled.
   Observe mode compares a candidate answer with a fresh read without serving
   the candidate. Keep cache serving separately configurable and report shadow
   mismatches, outbox lag, coverage and cache-hit cost. Generate migrations with
   the owning Drizzle target; test repeated generation and maintenance reset.
   Verify both dev and production rendering. A passing no-store run is a
   control, not proof that warmed response caching is correct.

Flag a missing or incorrect cache path as a finding even if the data write
succeeds. Name the setting, request, and reader that make the problem observable.
For a suspected stale-data regression, meaningful verification warms the GET,
performs the mutation, then repeats the GET and checks a second subscribed
client. Include creation, update, deletion, and relation changes only where the
diff affects them. Disabled-cache or `no-store` runs are controls, not proof of
cache correctness. When verification is unavailable, say which part is proved
by code and which still needs reproduction.

## Other applicable repository rules

Verify database changes and fixture cleanup using the [connected development database](../../contracts/engineering/repository-context.md#connected-development-database).

Load the source that governs the change rather than copying its whole checklist:

| Change                           | Source and review focus                                                                                                                                                                                                                                                                                                                                                                   |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API routes, DI, authorization    | Root and module READMEs; RBAC authorization layering; boundary guards, ownership scope, middleware registration, and transport/transaction effects                                                                                                                                                                                                                                        |
| Queries, mutations, realtime     | `libs/shared/frontend/client/api/README.md`, `libs/shared/frontend/client/store/README.md`, `libs/middlewares/src/lib/http-cache/README.md`, `libs/middlewares/src/lib/revalidation/README.md`; query cache, runtime events, persistence scope and subscriber consistency                                                                                                                 |
| Model/relation schemas           | Root instructions and entity README; relation ownership, cascading impact, Drizzle `repository-generate`, and runtime behavior instead of data-snapshot edits                                                                                                                                                                                                                             |
| Frontend variants                | `.agents/contracts/engineering/frontend-components.md`, root Code Review Checklist and applicable entity docs; file roles, layer registry and props union, justified local client/server readers, Provider ownership, RSC props and JSX slots, owning-entity composition, Page landmarks, SDK/cache/realtime data flow, memoized rows, per-item pending state and lowest-level `useWatch` |
| File placement                   | `.agents/contracts/engineering/code-placement.md`; reuse an existing home and avoid a file beside a folder with the same name                                                                                                                                                                                                                                                             |
| Studio or downstream inheritance | `.agents/workflows/design-to-implementation.md`, `.agents/contracts/inheritance.md`, and applicable Studio docs; source ownership, production data flow, and isolation of prototype material                                                                                                                                                                                              |
| Tests and validation             | Root BDD/scoped-testing convention and the change's real consumer; observable behavior, relevant integration/scenario coverage, and explicit gaps                                                                                                                                                                                                                                         |

A verified violation of a mandatory framework contract is a structural finding
even when the first render succeeds. State its ownership, compatibility or
maintenance consequence separately from any reproduced functional failure.
Keep deterministic lint/format failures in normal checks. Include other
conventions in findings when they create a concrete behavior, compatibility or
maintenance problem. Cursor rules are supporting context;
verify them against canonical guidance and code, especially middleware order.

## Findings and developer decisions

Lead with actionable findings in impact order. For each finding provide:

- A concise title, affected file/line, and the changed behavior or activated
  pre-existing risk.
- The triggering operation/configuration, expected result, actual result, and
  affected users or consumers.
- Evidence level: reproduced, established code path, or a hypothesis requiring
  verification. Do not turn an unsupported hypothesis into a confirmed bug.
- Likelihood/frequency when supported by usage or code; otherwise mark it
  unknown. Consider consequence, duration, and exposure as well as frequency.
- The smallest relevant correction or verification, and any documented
  exception that changes the recommendation. A finding may justify an issue
  or a local invalidation fix instead of a module-wide rewrite.

In a review-only task, the developer chooses whether to fix now, defer to an
issue or accept a bounded exception. During implementation, fix confirmed
defects in scope and leave exceptions and scope changes to the developer.
Temporary code and infrequent cases can remain when the reason and affected
conditions are documented. A frequent, reproducible failure on a used path
supports a stronger correction. Do not assume rare usage without evidence or
treat an exception as an automatic waiver of a serious consequence.

Keep accepted exceptions visible with their limits and revisit condition.
Report remaining verification gaps separately. If there are no findings, state
the reviewed scope and material limitations without claiming universal safety.

## Final editorial pass

Before returning or saving review prose, apply
`.agents/contracts/editorial-pass.md` with
`.agents/references/unslop-patterns.md`. Preserve evidence, uncertainty, code
references, and the developer's decision authority.
