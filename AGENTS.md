# SinglePageStartup

Use this file as the universal entry point for any AI agent (any provider) working in this repository. Claude Code additionally reads `CLAUDE.md`; shared rules in both files must stay in sync, and this file is canonical for provider-neutral content.

## Repository Overview

SinglePageStartup (SPS) is an Nx monorepo with:

- API app: `apps/api` (Bun + Hono).
- Host app: `apps/host` (Next.js App Router).
- MCP server: `apps/mcp` (tools/resources for creating data in apps/api by MCP).
- Business modules: `libs/modules/<module>`.

Each module contains:

- `models/<model>` and `relations/<relation>` with backend and frontend layers.
- Module-level docs: `libs/modules/<module>/README.md`.
- Per-model docs: `libs/modules/<module>/models/<model>/README.md`.
- Per-relation docs: `libs/modules/<module>/relations/<relation>/README.md`.

## Documentation order

- Root overview: `README.md`
- Module summary: `libs/modules/<module>/README.md`
- Entity docs: `libs/modules/<module>/models/<model|relation>/README.md`.

## Key rules (short)

- Work in the project's existing directory for implementation, review, tests and local servers. Never create Git worktrees or a separate project checkout. Give every delegated agent the same working directory.
- Use the project's [connected development database](.agents/contracts/engineering/repository-context.md#connected-development-database) for migrations, data changes, database-backed checks and local servers.
- TailwindCSS only, no ad-hoc CSS.
- Design includes a dedicated Icons block naming its library or custom drawing method and showing the glyphs. Generate photographic and illustrative masters with unconstrained aspect ratios, then prepare square delivery images by expanding the canvas with an image-editing tool; preserve the originals. Follow `.agents/templates/design.md` and `.agents/roles/brand-designer.md`.
- Always use SDK providers for data access from `libs/modules/<module>/models/<model|relation>/sdk/<client|server>`.
- Build one public `api` from the CRUD factory in each client and server SDK. Use `find` for collections and `findById` for an ID. The SDK exports the repository’s `ISelectSchema` as `IModel`. For related records, declare `IModelPopulate extends IModel` and use `findPopulate` or `findByIdPopulate`. Give calculations their own methods and response types. Review the RBAC permission for each complete response. See [operation names and ownership](.agents/contracts/engineering/backend-code-style.md#operation-names-and-ownership).
- Put framework defaults in Singlepage. Reserve Startup for project overrides. Ship empty override registries and inherited declarations only. Only backend controllers, handlers and services may use empty subclasses or dependency injection bindings in Startup. Never put framework behavior, forwarding UI components or test fixtures there. See [layer ownership](.agents/contracts/engineering/frontend-components.md#framework-and-project-ownership).
- Before implementing or reviewing frontend variants, read `.agents/contracts/engineering/frontend-components.md` for required file roles, layer registration, shared or specialized client/server readers, explicit UI props and JSX slots, owning-entity composition, Page landmarks, and query-cache/store/realtime ownership.
- Import each model or relation component from its `frontend/component` package and select the view with `variant`. Keep `index.ts` as the only public entrypoint. In Admin V2 verify that changing an endpoint updates its ID in PATCH and on reopening the relation.
- Every model and relation has Singlepage and Startup Markdown registries. Keep each variant's policy in its `index.ts` and its block renderer in `Markdown.ts` under `frontend/markdown/src/lib/<layer>/<variant>/`. Register the variant in the owning layer's `variants.ts`. Set a Startup policy key to `false` to disable it or remove the override to restore inheritance. Read through the server SDK and bounded guest context. Markdown imports neither React nor client SDKs. New entities publish only after explicit opt-in. See the [Markdown variant contract](.agents/contracts/engineering/frontend-components.md#public-markdown-variants).
- Use relation components with `variant="find"` and filter via `apiProps.params.filters.and`.
- Keep principal/data/form/mutation logic in the owning domain Widget and layout/copy/imagery in Website Builder Widget variants. Connect exact instances through default relations and rendered JSX slots; relations must not switch on business screens or inject their presentation. See the Functional Widgets and presentation Widgets section of the frontend contract.
- Read named URL values through Page variant="url-segment-values" render callbacks in Host leaf compositions. Keep the complete map inside the reader callback and pass only explicit IDs or slugs directly to domain components; do not thread routeParams through Page, Widget and relation props. Keep session operations and business variant registries in their owning modules.
- Use literal strings for variant keys, including JSX, filters, writes and comparisons. Declare the supported keys as a string array in the owning SDK.
- Compose model and relation operations through their effective services so Startup overrides apply. Keep repositories local to one entity. RBAC Subject resolves access from stored assignments and permissions. Never infer ownership from a slug or grant access from a file variant.
- Backend only hosted in `apps/api/app.ts`.
- For backend changes, follow the ownership, project data and control flow rules in `.agents/contracts/engineering/backend-code-style.md`.
- For MCP operations and API changes consumed by MCP, follow the [MCP development contract](.agents/contracts/engineering/mcp.md) to choose the owning layer and verify what clients discover and execute.
- A relation persists the IDs of its two named endpoints and facts specific to their association. Link a third participant to the relation row through a separate binary relation. Read amounts and other facts owned by an endpoint from their source.
- Use one many-to-many relation for each pair of business entities, including relation endpoints. Use `variant` for different uses of the same pair. Keep operation-specific cardinality and retry rules in the owning service.
- Backend route middleware must live in the module's `backend/app/middlewares/src/lib/*` folder and be exported from that middleware package; controllers should only compose route definitions, middleware instances, and handlers.
- Enforce [Management by relationship, reading by audience](.agents/contracts/engineering/backend-code-style.md#management-by-relationship-reading-by-audience). Preserve direct, cacheable public SDK reads with global Permissions. Verify active relationships for management and participation. A reading grant never proves authority to edit.
- Follow [One action, one route, one Permission](.agents/contracts/engineering/backend-code-style.md#one-action-one-route-one-permission). Give each independently grantable user action its own RBAC Subject route, HTTP Permission and SDK method. Check each link in the resource path with a small middleware. Keep policies and operations independently overridable in Startup. Match the [existing handler and service structure](.agents/contracts/engineering/backend-code-style.md#follow-the-existing-action-structure). [Check ownership through stored relations](.agents/contracts/engineering/backend-code-style.md#ownership-and-purchased-access). A store's owners manage its children without a generated role or per-record grants. Keep purchased reading rights separate. Keep UI composition in the frontend and test standard revalidation before adding cache exceptions.
- Put a new file where its kind already lives, not beside whatever calls it: a constant belongs with the shared constants, a pure predicate in a utils package, a service beside the other services. List the target directory first and check the siblings are the same kind of thing. Do not add a layer, a top-level directory, or a shared package to make a change fit; where nothing fits, say so and agree the exception before writing it. See `.agents/contracts/engineering/code-placement.md`.
- When one file is no longer enough for a thing, move it into a folder named after it and make it that folder's `index.ts`. Never leave a file beside a folder of the same name — importers of `./thing` resolve to either, so the thing ends up living in two places under one name.
- Configure Pages, layouts, widgets and their relations through the admin or the owning SDK. Use the standard dump to export the intended records to repository data snapshots and the standard seed to load them on another installation. Each model or relation controls export and import in its own configuration with `repository.dump.active` and `repository.seed.active`. Keep rendering and request handling in their owning components and services.
- When changing a Drizzle table schema or fields, run the appropriate `repository-generate` target instead of hand-writing migration SQL or `migrations/meta/*` journal/snapshot files. For example, use `npx nx run @sps/<module>:models:<model>:repository-generate` or the matching relation target; use `npx nx run api:db:generate` only when intentionally regenerating all repository migrations.
- Generate Drizzle migrations in the owning model or relation. During `npx nx run api:db:migrate`, the entity registers its effective Table and SDK route with Consistency, including inherited Startup fields. Use `npx nx run @sps/providers-db:consistency-check` to verify coverage. Generate provider migrations only for infrastructure changes. See [PostgreSQL consistency storage](libs/providers/db/README.md).

If anything is unclear, read the relevant README files instead of guessing.

Before storing, publishing, or returning prose intended for a person, make the
final editorial pass defined in `.agents/contracts/editorial-pass.md`. Every provider applies that
one contract, with `.agents/references/unslop-patterns.md` beside it while
editing. Run it after facts, evidence, links, identifiers, required
structure, and task scope are correct. It applies in the requested language
and must preserve meaning, uncertainty, terminology, formatting, and voice.

## Environment & Requirements

- Node.js 26.15.1 or later in the 26.x line and npm 11 or 12. The lockfile is verified with npm 12.2.2.
- Bun runtime installed (used by `apps/api`).
- Docker & Docker Compose **required** for Postgres and Redis (the `./up.sh` script expects Docker to be available on the agent machine).

## Setup & Execution

- Install dependencies: `npm install`
- Bootstrap infrastructure & migrations (requires Docker): `./up.sh`
  - Creates environment files, starts Postgres (`apps/db`) and Redis (`apps/redis`), then runs `npx nx run api:db:migrate`.
- Start API server: `npm run api:dev`
- Start host (Next.js) server: `npm run host:dev`

## AI Development Workflow (any agent, any provider)

This repository uses one provider-agnostic, status-gated development workflow. Claude Code, Codex, and any other AI agent must follow the same process definitions and produce the same artifacts.

### Single source of truth

| Concern                                | Canonical location                                                         |
| -------------------------------------- | -------------------------------------------------------------------------- |
| Engineering process definitions        | `.agents/workflows/engineering/**/*.md`                                    |
| Pre-development process                | `.agents/workflows/pre-development.md`                                     |
| Roles, templates, contracts, and tools | `.agents/roles`, `.agents/templates`, `.agents/contracts`, `.agents/tools` |
| GitHub Project / issue automation      | `.claude/helpers/*.sh` (plain bash, provider-independent)                  |
| Per-checkout engineering configuration | `.agents/.env` (gitignored; created by `./ai.sh`)                          |
| Provider adapters                      | Claude Code: `.claude/**`; Codex: `.codex/**`                              |

`.agents/` is the only canonical source of shared workflow and role semantics.
Claude and Codex files retain only provider discovery metadata and routes to
those sources. `.claude/helpers/*.sh` remains path-stable because it is the
shared executable backend for GitHub Project automation, not a process copy.

When the user asks to merge a PR into `main`, [merge it and finish the linked work](.agents/workflows/engineering/core/30-implement.md#post-merge-cleanup)
in the same task. Review and status inquiries alone are read-only.

### Pre-development workflow

Use `singlepagestartup` (Codex), `/singlepagestartup` (Claude), or a
plain-language request to start, continue, inspect, or change a project before
engineering. The canonical process is `.agents/workflows/pre-development.md`.
The suggested sequence is Brief → Products, competitors and semantics → Strategy
→ Brand → Design → Materials. Pass `--section` and, for product work, `--product`
to `npm run singlepagestartup -- ...`; no arguments resume the saved section.
`--skip`, `--complete` and `--next` move forward explicitly. Document review
runs on request. Navigation records the selected section independently of
structural diagnostics. The layer-local v2 state records navigation and preparation
progress; `npm run singlepagestartup:pipeline:check` is read-only diagnosis.
GitHub reconciliation is optional and never a prerequisite for local work.
Layers, projections and write ownership are
defined in `.agents/contracts/inheritance.md`; claims, unknowns and assets in
`.agents/contracts/evidence.md`; on-request document review in
`.agents/contracts/document-confirmation.md`. Agents own research and concrete
results under `.agents/contracts/research-ownership.md`; ask the owner only for
unavailable facts, decisions or access. The seven pre-development
professions are executable custom agents discovered from `.codex/agents/*.toml`
and `.claude/agents/*.md`; every adapter loads its canonical role from
`.agents/roles/`, which holds responsibility and method in one file. All
project business context lives under `apps/studio/workspace/**`; only
project-invariant methods, templates and contracts live under `.agents/**`.

### Downstream adaptation command

Every agent-created commit follows
`.agents/contracts/engineering/downstream-migrations.md`: preserve conversation
intent, applicability, actions, and verification in the commit message.

Run `.agents/workflows/engineering/adapt-upstream.md` only when the user requests
`adapt-upstream` or explicitly asks to review/adapt already integrated upstream
changes. This separate command reads local Git history and adapts owned code and
documents. It never fetches, merges, pushes, downloads dependencies, or calls
remote services. Missing local history/tooling leaves adaptation pending.

Ordinary upstream synchronization and new agent tasks do not invoke migration
checks automatically and do not depend on an adaptation checkpoint or agent
availability. There are no migration hooks on merge/rewrite. Keep Git sync and
adaptation outcomes separate; a pending adaptation does not make a merge fail.

### Deployment upgrades

Before publishing a deployable release or upgrading an existing installation,
complete the pre-release checks in the [deployer runbook](tools/deployer/README.md#upgrade-an-existing-deployment).
Review the installed and target versions, resolve broken Nx targets, and verify
the full API startup migration and seed on representative data.

## Testing

Use the [shared testing contract](.agents/contracts/engineering/testing.md)
when designing, changing, running or reviewing tests. Start with an observable
journey. Shared assertions stay with the scenario when Startup changes the UI.
The Codex `tester` skill and Claude `/tester` command use this same contract.

## Code Review Rules

For pull request and local diff reviews, read and apply
`.agents/workflows/engineering/review_pr.md` before reporting findings. This is
the shared guidance for the `review-pr` skill and built-in Code Review: module
dependency direction, API and cache consistency across affected readers, and
evidence-based findings with the architecture decision left to the developer.
Read `.agents/contracts/engineering/module-dependencies.md` for the confirmed
module order. A lower module must not import a higher module, including through
types, SDKs, schemas, frontend composition or reexports. Review changed modules
against that order; changes to the order or exceptions require operator confirmation.

Before reporting readiness, the implementing agent must apply Code Review to
the complete change, including delegated work and new files. Fix confirmed
defects in scope, rerun affected checks and review the final diff. Review the
staged revision before every commit. Review-only requests remain read-only.
Before opening or updating a PR, review the complete branch against its base
and verify the final revision. Follow the [review and verification steps](.agents/workflows/engineering/review_pr.md#before-a-commit-and-before-a-pull-request)
and the [BDD testing convention](README.md#testing-convention-bdd-required).
Before handing a feature PR to Code Review, [propose browser BDD scenarios
in the conversation](README.md#propose-browser-scenarios-before-code-review).
Keep Startup extension points. Test observable outcomes and remove redundant
checks of the same behavior, including assertions about source code text.

## Code Review Checklist

- Enforce TypeScript interface-first style, PascalCase components, and consistent export order.
- Confirm frontend changes obey the Tailwind/shadcn preset rules, required variant file roles, matching registration and props union in the owning layer, and SDK-based data fetching. Specialized local `client.tsx`/`server.tsx` readers follow the same component contract. Run `npm run check:frontend-components` and trace the final Page landmarks.
- Run `npm run check:record-attributes` and verify the [record attributes](.agents/contracts/engineering/frontend-components.md#record-attributes-in-the-rendered-dom) on rendered models and relations, including each placement's own ID.
- [Check public imports and environment names](.agents/workflows/engineering/review_pr.md#public-imports-and-environment-names). Use named library exports and descriptive environment variable names without a new `SPS_` prefix.
- [Check SDK import names](.agents/workflows/engineering/review_pr.md#sdk-import-names) in every changed source file. Use `api` for an entity's own SDK, `clientApi` and `serverApi` for paired own SDKs, the full entity name for other entities, and the owning module for foreign imports. Run `npm run check:sdk-imports` for the repository audit.
- [Trace SDK execution](.agents/workflows/engineering/review_pr.md#client-and-server-sdk-execution) from the user action to the actual request. Verify the browser uses the client SDK and public API origin, including calls through helpers and effects.
- Confirm domain Widget logic and Website Builder presentation remain separate, with exact instance links and default relation renderers; specialized relations require association-specific behavior.
- Confirm backend changes preserve the layered architecture (repository/service/controller) and never bypass shared utilities (logging, caching, RBAC, revalidation).
- [Review Subject action routes](.agents/workflows/engineering/review_pr.md#subject-action-routes). Block shared command dispatchers that hide separate actions behind one Permission and access classes that force a project to replace unrelated checks.
- Confirm every new file sits with its own kind: constants with constants, pure helpers in a utils package, services beside services; and that no new layer, top-level directory, or shared package was introduced to fit the change.
- Ensure schema changes were followed by the Drizzle generation command; do not manually create migration SQL, snapshots, or `_journal.json` entries.
- List rows are memoized (`React.memo`) with stable id-based keys; handlers passed to rows are wrapped in `useCallback`.
- Pending state is scoped per item (`<action>ingId: string | null`), never a shared boolean broadcast to every row.
- Form `watch` subscriptions live in the lowest component that needs them; child components must use `useWatch({ control })` — `form.watch(name)` rerenders the `useForm` host component.
- Keep API results in the shared React Query cache and realtime events in `globalActionsStore`. Its `sessionStorage` snapshot is for debugging and is not restored as entity data or persistent UI state.
- Mutations patch the React Query cache via the shared helpers (`@sps/shared-frontend-client-api` — factory mutations do this automatically; hand-written SDKs follow the documented contract in `libs/shared/frontend/client/api/README.md`) and never replace WebSocket invalidation as the consistency fallback.
