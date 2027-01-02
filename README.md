# SinglePageStartup (SPS)

## Start here

New to this repository? [GETTING_STARTED.md](./GETTING_STARTED.md) walks the
whole path in order: what the three parts of the repository are, how to install
and run them, how `/singlepagestartup` turns a business idea into approved
documents through five stages, and how `/core/next` turns those documents into
working code. The rest of this README is the architecture reference.

## AI Entry Point

Start with `AGENTS.md`, the universal provider-neutral entry point.
`AI_GUIDE.md` remains a supplemental architecture and MCP guide.

For work with a client before development, invoke `singlepagestartup` in Codex,
`/singlepagestartup` in Claude, or ask in plain language to start, continue, or
change the active project. The living business and design artifacts are under
`apps/studio/workspace/<artifact>/**`: this framework repository edits the
`singlepage` files and downstream projects edit the sibling `startup` files.
Indexes, project-specific knowledge, and checkout configuration also live under
`apps/studio/workspace/**`. Shared profession methods and client-document
templates live beside the agents under `.agents/**`.

## Project Description

SinglePageStartup (SPS) is a modular framework designed to dramatically accelerate the development of web projects, from MVPs to full-scale business platforms. SPS enforces a unified architecture where every business entity is implemented as a separate model with its own REST API and frontend display components. The framework organizes all modules and their relationships into a clear folder structure, separating backend, frontend, models, and relations for maximum scalability and code reuse. The project root contains dedicated directories for applications (API, frontend, database, Redis, Telegram bot), business modules, shared utilities, providers, and infrastructure tools. By following a single, consistent pattern for all entities and modules, SPS helps developers save countless hours on setup, integration, and maintenance, letting them focus on building features that matter.

## Scoped Testing Workflow

Choose the [testing lane](#scoped-testing-lanes) that exercises the changed
behavior. For a user journey, also run the matching [Chromium scenarios](tools/testing/authentication/README.md).
The scoped commands run Jest and the tests of the tooling. Browser suites
start their own Host and API and run separately.

## Remote MCP Connector

`apps/mcp` can run as a remote Streamable HTTP MCP server at `https://mcp.<domain>/mcp`. Deploy it with `tools/deployer/mcp.sh`; production connectors authenticate through OAuth/Bearer and then forward the caller's `rbac.subject` authentication JWT to `apps/api`. Static `X-RBAC-SECRET-KEY` auth is disabled by default for remote deployments and should only be enabled for local/private debugging.

MCP connections for coding clients
belong to the local checkout and are excluded from Git. Shared defaults remain
in `*.example` files. `up.sh` and ENV creation leave client connections alone.

Configure your project's `MCP_SERVICE_NAME` and `DOMAIN` in
`tools/deployer/.env`; `MCP_SERVICE_SUBDOMAIN` defaults to `mcp`. Then generate
a local connection explicitly for the chosen client with Bun 1.5.0:

```bash
npm run mcp:clients:generate -- --client codex
```

The connector name comes from this checkout's `origin` repository and the
environment, for example `client-shop-production`. The URL comes from the
project's deployment settings; it is not inferred from the repository name.
Existing connections such as `nx-mcp` are preserved. The `--client` choices
include `claude`, `codex`, `kimi`, `mimo`, `opencode`, `cursor` and `vscode`.
Without `--client`, generation exports samples without activating any client.
Muse and native DeepSeek Harness always use export-only samples; their
configuration and authentication need manual integration. See the
[compatibility notes](apps/mcp/README.md#client-compatibility) before sharing
configurations between clients. Successful MCP deployment
exports separate client samples under `.artifacts/mcp-client-configs/<client>`; GitHub Actions publishes
it as the `mcp-client-configs` artifact without editing local client settings.
Complete OAuth login in the chosen client after generation; see [project client configuration](apps/mcp/README.md#generated-project-client-configs)
for OpenCode V1/V2 formats and login commands. The following CLI commands are
also available for manual registration.

Connector tokens carry the single OAuth scope `mcp:content`. Every operation, including deletion, uses the connected subject's API permissions. The authorization page names the connecting application and its callback address before sign-in. MCP uses the shared RBAC token lifetimes and refreshes the subject's session through the RBAC SDK. See [MCP authorization and limits](apps/mcp/README.md#oauth-scopes-and-consent).

For Codex Desktop/CLI, register the remote MCP explicitly:

```bash
REPO_NAME=$(.claude/helpers/get_repo_name.sh)
codex mcp add "${REPO_NAME}-production" --url "https://mcp.<domain>/mcp"
codex mcp login "${REPO_NAME}-production" --scopes mcp:content
```

For local Codex testing, use `http://127.0.0.1:3001/mcp` with the `<repo-name>-local` MCP name and restart Codex Desktop or open a new session after adding the server.

For Claude Code, register the remote MCP and authenticate through `/mcp` inside Claude Code:

```bash
REPO_NAME=$(.claude/helpers/get_repo_name.sh)
claude mcp add --transport http "${REPO_NAME}-production" "https://mcp.<domain>/mcp"
```

For Claude UI / Claude Desktop, add a custom connector named `<repo-name>-production` in `Customize -> Connectors` with URL `https://mcp.<domain>/mcp`, then click `Connect` and complete the SPS OAuth login. Local and production connectors use separate names. Run `tools/mcp/setup-project-mcp.sh` to print exact repo-derived commands.

To apply Claude or Codex setup from the helper, pass the real production URL:

```bash
tools/mcp/setup-project-mcp.sh --remote-url "https://mcp.<domain>/mcp" --apply-claude
tools/mcp/setup-project-mcp.sh --remote-url "https://mcp.<domain>/mcp" --apply-codex
```

### Key Principles:

- Everything is based on Models, each having:
  - Its own REST API (via Hono + Bun backend)
  - Its own Frontend Display Variants (via React components)
- Models are linked through explicit Relation Models
- Frontend rendering is managed through specialized Variant Components
- Backend is powered by Bun + Hono
- Frontend is built with Next.js App Router

## Public Markdown

Host can serve a page's public content as Markdown. The renderer follows
configured page placements and uses each entity's saved variant to select
its Markdown policy and renderer. Each variant has its own folder under
`frontend/markdown`. A project can override the policy or renderer by key in
Startup. The server reads through the owning SDK with guest access.
See the [Page documentation](libs/modules/host/models/page/README.md#public-document-content).

## Project Structure

```
apps/
├── api/    # Backend application (Hono + Bun API)
├── host/   # Frontend application (Next.js App Router)
├── db/     # Docker service for Postgres
├── mcp/    # MCP server for compact content operations through apps/api/
├── openapi/  # OpenAPI documentation app
├── redis/  # Docker service for Redis
└── telegram/  # Telegram bot app


libs/
├── modules/  # Business modules
│   ├── agent/        # AI Agent integration
│   ├── analytic/     # Analytics and reporting
│   ├── billing/      # Billing and payments
│   ├── blog/         # Blog functionality
│   ├── broadcast/    # Broadcasting and messaging
│   ├── crm/          # Customer Relationship Management
│   ├── ecommerce/    # E-commerce functionality
│   ├── file-storage/ # File storage and management
│   ├── host/         # Hosting and deployment
│   ├── notification/ # Notification system
│   ├── rbac/         # Role-Based Access Control
│   ├── social/       # Social network module
│   ├── startup/      # Startup-specific features
│   └── website-builder/ # Website building tools
├── shared/      # Shared utilities, base types, configuration
├── providers/   # Service providers and dependency injection
└── middlewares/ # Global middleware components

tools/
├── deployer/  # Ansible scripts for deployment
└── plugins/   # Legacy generators for NX

.cursor/
├── rules/     # Cursor automation rules
└── knowledge/ # Project knowledge base
```

## MCP Content Management

`apps/mcp` exposes a compact content-management surface for AI agents that need to inspect or change SPS data through the existing SDK/API runtime path. Start with `module-list`; it returns modules with nested `models` and `relations` arrays. Then use explicit selectors such as `{ "module": "blog", "model": "article" }` or `{ "module": "blog", "relation": "categories-to-articles" }`.

Connected AI clients receive concise project and safety instructions during MCP initialization. They can retrieve the full structured context through `project-guide`, `content-operations-guide`, `singlepagestartup://project-guide`, or `singlepagestartup://content-operations-guide` without filesystem access.

For page content edits, use `page-preview` before writing. It resolves a page by URL, follows page/widget relations, and returns external widget candidates with ids. Mutations should use dry-run first. Creates and updates default to `dryRun: true`; set `dryRun: false` only when applying the write. Deletes are two-step: preview first, then apply with the returned `confirmationToken` and `confirm: true`.

For the complete safe mutation protocol, including impact checks, same-connector enforcement, read-back, and `UNKNOWN` status handling, see `apps/mcp/USAGE.md`. For client-specific connection steps, see `apps/mcp/README.md`.

Child projects register MCP additions and replacements in `apps/mcp/content-management/startup/index.ts`. For changes to an API service, SDK method or tool contract, see [Upgrade a project with an existing MCP or API customization](apps/mcp/README.md#upgrade-a-project-with-an-existing-mcp-or-api-customization).

### Running MCP Content Management

The MCP server uses the same runtime API path as other SPS SDK calls. Start infrastructure and the API first so reads and writes go through `apps/api`.

```bash
./up.sh
npm run api:dev
```

Run the MCP server directly:

```bash
npm run mcp:dev
```

This starts the stdio transport. It is useful for local MCP clients that launch the server process directly, but HTTP headers from Inspector are not available to resource/tool handlers in this mode.

Run the HTTP transport for OAuth or Inspector `Custom Headers`:

```bash
npm run mcp:http
```

Then inspect it interactively:

```bash
npm run mcp:inspector:http
```

The command loads `apps/mcp/inspector.config.json`, so Inspector already lists
the local `singlepagestartup` server at `http://127.0.0.1:3001/mcp`. Start
`npm run mcp:http` separately before connecting. The compatibility endpoint
`http://127.0.0.1:3001/sse` is also available for Inspector setups that already
point at `/sse`.

### Connecting MCP clients

Prefer the Streamable HTTP transport for Codex, Claude Code, Inspector, and any remote client because it can carry request auth. The default local MCP URL is:

```text
http://127.0.0.1:3001/mcp
```

Claude Code uses the ignored `.mcp.json`; Codex uses the ignored
`.codex/config.toml`. Shared defaults live in the corresponding `*.example`
files. Explicit generation adds a `<repo-name>-production` connector and
retains existing local connections. Print repo-derived commands with:

```bash
tools/mcp/setup-project-mcp.sh
```

Register local HTTP clients:

```bash
REPO_NAME=$(.claude/helpers/get_repo_name.sh)
claude mcp add --transport http "${REPO_NAME}-local" http://127.0.0.1:3001/mcp
codex mcp add "${REPO_NAME}-local" --url http://127.0.0.1:3001/mcp
codex mcp login "${REPO_NAME}-local" --scopes mcp:content
```

Register production HTTP clients:

```bash
REPO_NAME=$(.claude/helpers/get_repo_name.sh)
claude mcp add --transport http "${REPO_NAME}-production" "https://mcp.<domain>/mcp"
codex mcp add "${REPO_NAME}-production" --url "https://mcp.<domain>/mcp"
codex mcp login "${REPO_NAME}-production" --scopes mcp:content
```

Use `/mcp` inside Claude Code to inspect or authenticate connected MCP servers. Restart Codex Desktop or open a new Codex session after adding or logging in to a server so the tool list is reloaded.

Claude Desktop or Claude.ai remote connectors cannot reach `127.0.0.1` on your machine. Add the public HTTPS MCP URL in `Customize -> Connectors`, leave OAuth Client ID/Secret empty, click `Connect`, and complete the SPS OAuth login.

For MCP Inspector, use `Streamable HTTP` with the same URL and put auth under `Custom Headers`, for example `Authorization: Bearer <jwt>` or `X-RBAC-SECRET-KEY: <secret>`.

For a remote server, run the MCP HTTP process on the application server behind HTTPS and make the API service URL reachable from that process. Production connector auth is OAuth/Bearer by default.

Do not store JWTs or `RBAC_SECRET_KEY` in repository files. Static `X-RBAC-SECRET-KEY` is a local/private debugging fallback only when `MCP_SERVICE_ALLOW_RBAC_SECRET_FALLBACK=true`. The deployed MCP environment never contains `RBAC_SECRET_KEY`; a server that enables the fallback gets the secret added to its MCP env by hand, and without it the fallback refuses every header.

The legacy Inspector command starts the MCP server through stdio:

```bash
npm run mcp:inspector
```

Required environment values are loaded from the app env files created by `./up.sh`; SDK calls need the configured API service URL. MCP does not read `RBAC_SECRET_KEY` from its `.env` for content/API access. Pass authorization with the MCP request instead:

- For Streamable HTTP, complete OAuth and send the MCP access token in the Authorization header. The server resolves the Subject and forwards a bearer JWT to the API.
- A locally enabled operator fallback accepts the `X-RBAC-SECRET-KEY` header.
- An embedded transport supplying credentials to the SDK adapter can pass a Subject JWT. The adapter also understands a forwarded `rbac.subject.jwt` cookie. A cookie alone cannot open an authenticated HTTP connection to `/mcp`.

Tools and resources use the credentials supplied by their transport. A typical edit flow is:

1. Call `project-guide` or read `singlepagestartup://project-guide`.
2. Call `module-list` or read `singlepagestartup://modules`.
3. Call `model-schema` or `relation-schema` for the selected module item.
4. Use `model-record-find` / `relation-record-find` for filtered reads, or `page-preview` for URL-based page content.
5. Inspect relations and shared-entity impact before mutating the selected record.
6. Call `content-operations-guide`, then use `model-record-update` with `dryRun: true`. For localized page content, preserve the complete current locale object and change only the requested locale.
7. Apply the write through the same connector and tool only after the preview is unambiguous. For deletes, call `model-record-delete-preview` or `relation-record-delete-preview` first and pass its `confirmationToken` to the matching `*-delete-apply` tool.
8. Read the persisted state back through the same connector and compare it with the expected result. Treat an unverified or ambiguous result as `UNKNOWN`.

## Core Architecture

### Backend Architecture

Strict layered architecture: Repository → Service → Controller → App.

#### Repository Layer

- Direct database interaction using model Table descriptions
- Fields defined in `fields/`, table schema in `schema.ts`
- Database structure changes are managed via generated Drizzle SQL migrations
- After changing `schema.ts` or any `fields/*` table definition, run the matching `repository-generate` Nx target, for example `npx nx run @sps/<module>:models:<model>:repository-generate` or the corresponding relation target. Do not hand-write migration SQL, `migrations/meta/*` snapshots, or `_journal.json` entries.
- Generate Drizzle migrations in the owning model or relation. During `npx nx run api:db:migrate`, the entity registers its effective Table and SDK route with Consistency, including inherited Startup fields. Use `npx nx run @sps/providers-db:consistency-check` to verify coverage. Generate provider migrations only for infrastructure changes. See [PostgreSQL consistency storage](libs/providers/db/README.md).

#### Service Layer

- Business logic: data preparation, validation, processing
- Can extend or utilize shared service logic
- Located under `backend/app/api/src/lib/service/`

Each model or relation exports its effective `Service` from `service/index.ts`.
An operation exports `Service` in both layers. Its Startup class extends
`ParentService`, and callers give it a local name such as
`import { Service as TelegramConversationMemoryStore } from "./service/startup/telegram-conversation-store"`.
To change one operation in a downstream project, override its method in the
matching `service/startup/` class. For example, Ecommerce and RBAC both use
the Order model's `service/startup/find-by-id/quantity.ts` for order quantities.
Keep the inherited method signature. For a service registered with Inversify,
keep `@injectFromBase()` when the subclass inherits its injected constructor.

#### Controller Layer

- Publishes public API endpoints
- Integrates middlewares per route
- Implements `IController` from `@sps/shared-backend-api`
- Located under `backend/app/api/src/lib/controller/`

#### Management by relationship, reading by audience

**Управление по принадлежности, чтение по аудитории.** Keep published records
on the owning model and relation SDKs so guests can reuse cached responses.
Global RBAC Permissions govern each read. A subscription can unlock specific
records. A Subject action follows stored relationships to determine who can
edit a record or participate in a private conversation. See the
[decision table](.agents/contracts/engineering/backend-code-style.md#management-by-relationship-reading-by-audience),
[paid service example](libs/modules/rbac/README.md#paid-service-example) and
[review checklist](.agents/workflows/engineering/review_pr.md#management-by-relationship-reading-by-audience).

#### One action, one route, one Permission

For user actions with separate access rules, expose each action through
RBAC Subject with its own method and path, Permission and SDK method.
Put the parent and child in the URL. The global permission check cannot
distinguish two commands sent in the body of the same POST. Compose small
middleware checks for the session, access to the parent and the child's
membership in it. A project must be able to override one check or operation
in Startup and keep inheriting the rest.

See the [backend rule and migration checks](.agents/contracts/engineering/backend-code-style.md#one-action-one-route-one-permission)
and the [Subject chat example](libs/modules/rbac/models/subject/README.md#authorization-layering).

#### App Layer

- Extends `DefaultApp` from `@sps/shared-backend-api`
- Configures middlewares, error handling, and routing
- Example:

  ```typescript
  import { injectable } from "inversify";
  import { DefaultApp } from "@sps/shared-backend-api";
  import { Table } from "@sps/blog/models/article/backend/repository/database";

  @injectable()
  export class App extends DefaultApp<(typeof Table)["$inferSelect"]> {}
  ```

### Frontend Architecture

#### Component Structure

- Each variant consists of:
  - `interface.ts` — literal variant name, public props, SDK request parameters and loaded result types (`IComponentProps`, `IComponentPropsExtended`)
  - `index.tsx` — template wiring and reader composition
  - `Component.tsx` — UI implementation
  - Optional `ClientComponent.tsx` for client-side logic
- Local helpers and assets may implement variant-specific visual elements, interactions and presentation calculations. Compose existing models and relations through their public variants and owning SDKs. Data-only readers do not require a separate view.
- A standard Host Layout owns the Page `main`; its global navigation and footer are outside it. Widgets use elements appropriate to their content. Administrators configuring multiple Layouts own the resulting landmarks. Standalone error and Admin V2 documents own their main.
- Shared readers own ordinary data loading. When additional or specialized SDK requests cannot be expressed through that reader, the variant may add local `client.tsx` and `server.tsx` in the same folder. Keep the typed interface, view files and one owner for Provider/loading; implement the supported runtime paths.
- Register the variant under its exact name in the owning layer's `variants.ts` and include its props in that layer's `interface.ts` union. The public entrypoint uses the effective registry with `startup` overrides applied after `singlepage`.
- The complete implementation and review rules are in [the frontend component contract](.agents/contracts/engineering/frontend-components.md).
- Each rendered record carries `data-module`, `data-variant`, its own `data-id` and exactly one of `data-model` or `data-relation`. Run `npm run check:record-attributes` and [verify the rendered DOM](.agents/contracts/engineering/frontend-components.md#record-attributes-in-the-rendered-dom).
- If a variant requires `"use client"`, put the directive and client-only logic in `ClientComponent.tsx`; keep `Component.tsx` as a server-compatible wrapper that renders `ClientComponent`.
- When `Component.tsx` renders `ClientComponent.tsx`, pass an explicit allowlist of props. Do not forward `{...props}` across the Server → Client boundary; Next.js requires props passed to Client Components to be serializable, and a spread can accidentally leak unsupported values.
- `isServer` is part of the SPS base component contract. If the client component needs the SPS runtime context or renders lower-level SPS components, pass `isServer` explicitly from `Component.tsx` to `ClientComponent.tsx`.
- Inside a file marked with `"use client"`, pass `isServer={false}` to nested SPS model/relation components declared in that client file. Function props are only safe when they are created and consumed inside an existing client-side subtree, not when created by a Server Component wrapper.

#### Data Handling

- All data through SDK Providers:
  - `clientApi`
  - `serverApi`
  - `Provider`
- Related entities via Relation components
- Example:
  ```tsx
  <RelationComponent
    isServer={props.isServer}
    variant="find"
    apiProps={{
      params: {
        filters: {
          and: [
            {
              column: "parentId",
              method: "eq",
              value: props.data.id,
            },
          ],
        },
      },
    }}
  >
    {({ data }) => {
      return data?.map((entity, index) => {
        return <ChildComponent key={index} isServer={props.isServer} data={entity} variant={entity.variant as any} />;
      });
    }}
  </RelationComponent>
  ```

### Cross-Module Layering Boundary

The confirmed top-to-bottom module order and import direction are defined in
[the module dependency contract](.agents/contracts/engineering/module-dependencies.md).
Lower modules must not import higher modules, including through types, SDKs,
frontend composition or reexports.

- Cart/product behavior for authenticated users must be orchestrated through RBAC subject surfaces (`rbac > ecommerce`).
- `ecommerce` provides domain models/relations and generic UI primitives, but must not import or depend on RBAC subject implementation.
- Host/cart composition should route actions to RBAC wrappers (for example `me-ecommerce-module-*`) instead of wiring direct ecommerce mutations.

## Realtime Data Revalidation

If you need to understand why data updates/refetches happen in UI (chat, cart, counters, etc.), do not reverse-engineer from code first. Start from these docs:

- `libs/middlewares/src/lib/revalidation/README.md` - backend revalidation contract (payload + topics), routing rules, rule priority.
- `libs/shared/frontend/client/api/README.md` - frontend subscription/invalidation strategy (topics first, route fallback).
- `libs/shared/frontend/client/store/README.md` - role of `global-actions-store` in runtime event flow.
- `libs/shared/frontend/client/store/src/lib/README.md` - low-level details of `global-actions-store`.

### Minimal runtime flow

1. Write request succeeds (`POST`/`PUT`/`PATCH`/`DELETE`).
2. Revalidation middleware broadcasts a WebSocket message with `payload` and optional `topics` after HTTP-cache generation bumps finish.
3. Host's revalidation component adds the message to `globalActionsStore`.
4. SDK `subscription(...)` invalidates React Query entries with matching `meta.topics`; active queries refetch.
5. Routes without a query covered by those topics retain route-based invalidation.

React Query holds API results in memory under the standard API Provider.
`globalActionsStore` holds runtime events and writes a compact debug snapshot
to `sessionStorage`. It does not read that snapshot back or restore entity data
after a reload. Revalidation uses incoming in-memory events. Local mutations
also patch the acting client's query cache through the shared helpers; the
WebSocket path reconciles other subscribed clients and derived changes.

### Why this design exists

- Route-only invalidation causes too many refetches on realtime-heavy pages.
- Topic-only invalidation breaks legacy flows without `meta.topics`.
- Hybrid model keeps old features working and allows gradual migration to precise invalidation.

## Development Standards

### General Principles

- Always use TypeScript with strict typing
- Follow functional and declarative programming patterns
- Maintain modular architecture
- Minimize client-only components
- Maximize the use of Server Components

### File and Folder Structure

- Use kebab-case for folder and file names
- Use PascalCase for components and interfaces
- Standard component structure:
  - `interface.ts`
  - `index.tsx`
  - `Component.tsx`
  - Optional `ClientComponent.tsx`
  - Optional `client.tsx` and `server.tsx` for specialized SDK reads, following the [frontend component contract](.agents/contracts/engineering/frontend-components.md)
- Do not put `"use client"` in `Component.tsx`; create `ClientComponent.tsx` and render it from `Component.tsx`.
- Do not render `<ClientComponent {...props} />` from `Component.tsx`. Destructure or reference only the props the client file actually needs, including `isServer` when it is part of the downstream SPS contract.
- In `ClientComponent.tsx`, nested SPS components created inside that client boundary must receive `isServer={false}`.

### TypeScript Standards

- Use `interface` over `type` for object descriptions
- Avoid enums; prefer union types or object maps
- Place interfaces close to components
- Explicitly type all props

### Code Style

- Use `function` keyword for components
- Clean, declarative JSX
- Run `npm run lint` to check the workspace, including Studio and tools, and verify the [module dependency order](.agents/contracts/engineering/module-dependencies.md). For a single Nx project, run `npx nx run <project>:eslint:lint` if it has that target.
- Prettier formats staged source files in the pre-commit hook. ESLint reports code issues such as duplicate imports. TypeScript may import types and runtime values separately from the same module.

### Performance

- Minimize `use client`, `useEffect`, `useState`
- Prefer Server Components
- Monitor Web Vitals:
  - LCP (Largest Contentful Paint)
  - CLS (Cumulative Layout Shift)
  - FID (First Input Delay)

## API Standards

### Standard Operations

| Operation                     | Description                                                               |
| ----------------------------- | ------------------------------------------------------------------------- |
| GET /model                    | Fetch a list of entities (FindHandler)                                    |
| GET /model/count              | Count entities (CountHandler)                                             |
| GET /model/:id                | Fetch an entity by ID (FindByIdHandler)                                   |
| POST /model                   | Create a new entity (CreateHandler)                                       |
| PATCH /model/:id              | Update an entity by ID (UpdateHandler)                                    |
| DELETE /model/:id             | Hide a record and keep its ID, variant and deletion time                  |
| DELETE /model/cascade/:id     | Hide the record and its configured descendants with a separate grant      |
| GET /model/trash              | List deleted records visible to the caller                                |
| GET /model/trash/count        | Count the same records before pagination                                  |
| GET /model/trash/:id          | Inspect one deleted record                                                |
| POST /model/trash/:id/restore | Restore the deleted version identified by `deletedAt`                     |
| DELETE /model/trash/:id       | Permanently remove that version on this installation with `confirm: true` |
| POST /model/find-or-create    | Find or create an entity (FindOrCreateHandler)                            |
| POST /model/bulk              | Bulk create entities (BulkCreateHandler)                                  |
| PATCH /model/bulk             | Bulk update entities (BulkUpdateHandler)                                  |

### Deleted records

The shared `DatabaseRepository` excludes deleted rows before filtering,
ordering, pagination and counting. A link drops out of normal queries while
either endpoint is hidden. Restoring an endpoint makes its active links
visible again. A link deleted separately needs its own restore.

Both admin versions delete a single record. For a configured resource,
`api.delete({ id, cascade: true })` selects the separate cascade route.
The article editor requests a cascade through Subject after confirming the
author's choice. Every configured relation includes all variants and the right
endpoint, even if another parent uses it. Restoring the article restores the
records archived in that operation.
See [cascade configuration](libs/shared/backend/api/README.md#cascade-deletion).

In Admin V2, open **Deleted** to restore a row or confirm permanent removal.
The SDK accepts `params: { deleted: "only" }` on `find`, `count` and `findById`.
The SDK sends those calls to the corresponding `/trash` routes. Ordinary HTTP
reads reject `?deleted=only`. Assign the [trash permissions](libs/modules/rbac/models/permission/README.md)
to the roles that need them. Restore and permanent removal each require
a separate grant and read access to the archived record.

Send the row's exact ISO timestamp in the JSON body of both operations.
For example, use `{"deletedAt":"2026-01-10T12:15:00.000Z","confirm":true}` for
destroy. Omit `confirm` for restore. On conflict, refresh the list and review
the current version before trying again. An ordinary PATCH cannot change
`deletedAt`. See [transferring deletions](tools/runtime/README.md#transferring-deletions)
before removing data permanently.

### Middlewares

| Middleware             | Purpose                                              |
| ---------------------- | ---------------------------------------------------- |
| RequestIdMiddleware    | Generates unique ID for each request                 |
| IsAuthorizedMiddleware | Resolves HTTP permissions by method and path         |
| ObserverMiddleware     | Runs configured pipelines after successful mutations |
| ParseQueryMiddleware   | Parses complex query parameters                      |
| ActionLoggerMiddleware | Records selected successful Subject actions          |
| RevalidationMiddleware | Manages content revalidation strategies              |
| HTTPCacheMiddleware    | Caches responses conditionally                       |
| ExceptionFilter        | Centralized error catching                           |

### Error Handling

- Exceptions caught by the shared API filter generate an incident record. Explicit HTTP responses bypass this filter.
- Standardized error responses:
  - `status` — HTTP status code
  - `error` — error message
  - `requestId` — server-generated ID of the structured API incident. See the [server incident runbook](tools/deployer/README.md#finding-an-api-error)
  - `path`, `method` — the matched route pattern and HTTP method
  - `stack`, `cause` — only when `API_ERROR_DETAILS` resolves to `full` or the request carries the operator secret (see `apps/api/README.md`, "Environment")

#### Automatic Error Categorization

The system uses a pattern-matching mechanism to automatically classify errors into specific categories. To ensure an error is categorized correctly, simply throw a new Error with a message that includes a specific keyword. The classifier will match this keyword and assign the appropriate HTTP status and category.

This simplifies error handling, as you don't need to manually set status codes for common error types.

#### How It Works

When you throw an error, its message is matched against a predefined list of patterns. Each pattern is linked to an ErrorCategory.

#### Example:

If you throw an error like this:

```typescript
throw new Error("Invalid credentials provided for user.");
```

The system will detect the "Invalid credentials" keyword, classify it as an Authentication error, and automatically return an HTTP 401 status code.

Available Error Categories and Keywords
Here are the available categories and examples of keywords that trigger them:

| Category                       | HTTP Status | Example Keywords                                                             |
| ------------------------------ | ----------- | ---------------------------------------------------------------------------- |
| **Authentication error**       | 401         | unauthorized, invalid credentials, token required, no session, token revoked |
| **Permission error**           | 403         | forbidden, permission denied, only order owner                               |
| **Validation error**           | 400         | invalid data, missing headers, no id provided, invalid url                   |
| **Unprocessable Entity error** | 422         | expected string, invalid body['data'], unprocessable entity                  |
| **Payment error**              | 400         | payment intent not found, stripe secret key not found, currency required     |
| **Not Found error**            | 404         | not found, entity not found, form not found                                  |
| **Conflict error**             | 409         | duplicate key value violates unique constraint, conflict error               |
| **Payload Too Large error**    | 413         | payload too large                                                            |
| **Internal error**             | 500         | internal server error, jwt secret not provided, configuration error          |

A message that opens with a category phrase keeps that category even when its details match another one: `Validation error. Expected string, got: object` stays a 400 Validation error, while a bare `Expected string, got: object` is a 422 Unprocessable Entity error.

Two categories are not decided by keywords alone. A PostgreSQL unique violation is recognized by its SQLSTATE `23505`, including through a nested cause, and always answers with the fixed message `Conflict error. Entity already exists`, so no constraint name reaches the client. A JWT verification failure is redacted before it is classified, because the underlying library writes the token into its own message.

A failed schema parse, which the shared repository rethrows as `{ "zodError": [...] }`, is answered with 422 and a message naming the field and the issue, such as `Unprocessable Entity error. slug: Expected string, received number`. The first few issues are listed and the rest are counted; the submitted value is left out, and the full issue list stays in the exception cause for server-side use.

If no specific pattern is matched, the error will be classified as a generic Internal error with a 500 status code, ensuring that no error goes unhandled.

## Installation and Setup

### Prerequisites

- Node.js 26.15.1 or later in the 26.x line, with npm 11 or 12
- Bun 1.5.0
- Docker with the Compose plugin and support for `docker compose up --wait`
- Bash for the installation scripts

### 1. Installing Dependencies

```bash
npm install
```

Run dependency installation from the repository root. The root `package.json`
and `package-lock.json` control the dependencies used by local Nx commands and
the Docker build's `npm ci`. Applications such as `apps/host` are not npm
workspaces, so changing only their `package.json` does not update the root
installation. For a dependency declared in multiple manifests, update all of
them and regenerate the root lockfile with npm. Hono is pinned to the same
version in the root, API, Host, OpenAPI and Telegram manifests; the root lockfile
selects the version used by the running services.

### 2. Configure the administrator

Run `./create_env.sh` to prepare local configuration files. Set both
`RBAC_SUBJECT_IDENTITY_EMAIL` and `RBAC_SUBJECT_IDENTITY_PASSWORD` in
`apps/api/.env`. Use a mailbox you control and save the initial password
securely. You can also supply both variables in the process environment
before the first run. Existing files take precedence.

### 3. Start PostgreSQL and Redis and run migrations

```bash
./up.sh
```

Setup waits for PostgreSQL and Redis and verifies the PostgreSQL application
login before migration. With both administrator fields empty, use
`RUN_SEED=true ./up.sh` for the first start in Codex Cloud or locally. This
imports the repository data without creating an account. For later starts
use `./up.sh` to run migrations only. With a configured pair, either command
runs the seed once and [ensures administrator access](apps/api/README.md#creating-an-administrator).

Fresh configurations use Docker volumes `pgdata` and `redisdata`, including
on rootless Docker. Existing environments without a storage setting still use
`apps/db/db_data` and `apps/redis/redis_data`. The generator preserves those
directories if it finds them. To reuse existing volumes set
`POSTGRES_DATA_SOURCE` in `apps/db/.env` and `REDIS_DATA_SOURCE` in
`apps/redis/.env` to the corresponding source. Keep the Compose project name.
Back up and transfer existing data before changing storage. A new volume
starts empty. The PostgreSQL initialization script stays mounted read-only.

Adminer is optional. Run `(cd apps/db && docker compose --profile adminer up -d)`
only when its configured port is available. The default start leaves port
8080 free for the Cloud environment.

### 4. Check the configured account

`created` means a new password Identity was created. `reconciled` means
the existing Identity kept its current password. If you have already
seeded the database, you can repeat just this step with
`./apps/api/create_rbac_subject.sh`. No running API or email service is needed.

While the pair remains configured, every `./up.sh` restores missing roles and
links. Clear both fields before permanently revoking administrator access.
Changing the configured email can grant access to another account. Review
old grants separately. See [server installation](tools/deployer/README.md#first-administrator-in-github-actions).

### 5. Start API and Host

Run each command in its own terminal.

```bash
npm run api:dev
npm run host:dev
```

Sign in at `/{language}/rbac/subject/authentication/email-and-password`
with the configured email and password. Replace `{language}` with your locale.

### Testing Framework agent services locally

The standard seed installs the eight example offers shown at
`/ru/framework/services` and `/en/framework/services`. To test fulfillment,
use an existing local seller account and its RBAC Subject ID. With PostgreSQL,
Redis and the Knowledge embedding provider configured, run the following from
`apps/api`. Replace `SELLER_SUBJECT_ID` with that account's ID.

```sh
../../node_modules/.bin/bun --tsconfig-override ./tsconfig.json --env-file=.env ../../tools/testing/framework-agent-services.ts SELLER_SUBJECT_ID
```

This prepares each expert's profile, knowledge, skill and CRM funnel for the
seeded store. It also configures the store consultant and three catalog categories.
Use the same seller ID on repeat runs. Add `--consultant-only` to configure the
consultant on an installation that already has the service offers.
The setup loads the example Knowledge cards through the seller’s staff chat.
To use another authorized manager’s chat, add
`--consultant-manager=MANAGER_SUBJECT_ID`. The sample includes a separate card
for each service with its specialist and deliverable, and short summaries with
links to the Russian blog. Managers can edit these sources in the employee
profile or send a new note beginning with `Запомни:` in their staff chat.

The consultation stage assigns GPT-6.2 Sol with medium reasoning, the
consultation skill and Knowledge search. The seller pays for search and
generation in USD. The seeded consultation stage allows up to $0.75 per request
and $7.50 per consultation.
The consultant uses one CRM task for the conversation. Opening an order from that
consultation records the order against the lead. The web consultant and private
Telegram chats use the same project storefront.
Set the main Ecommerce store’s variant to `primary` in the store editor. A
project with a single `default` store can use it without further configuration.
The catalog includes retail products and standalone services offered by that
store. Any visible store’s catalog is available by store UUID at `GET /api/ecommerce/stores/:uuid/products`, subject to the project’s RBAC permissions.

Add `--brief-only` to prepare only the business brief. Use `--skip-index` to
reuse indexed Knowledge sources. The example brief uses GPT-6.2 Astra with
medium reasoning.

On an existing local installation, run `npx nx run api:db:migrate` from the
repository root, then run the installer above with the current store owner's
Subject ID. It upgrades the seven fixed-price examples and the metered brief.
It also moves the brief's existing USD reserve attribute to the store. A
configured store reserve takes precedence. The two retired brief offers stay
closed. If an edited funnel has an ambiguous employee assignment or needs a
Decision model or invoice stage, the command names the funnel to edit before
retrying.

The fixed-price examples keep the stage keys used by open orders. An order
already at `payment` receives an invoice for its existing draft or queues its
employee to make the draft. The `delivery` stage handles revisions until the
buyer approves. Repeat runs preserve the owner's stage settings and the
invoice already issued.

Sign in as a buyer and fund a USD wallet at the store’s bank. Review the prices
on the offer and order the business brief. Describe the business in the order
chat. The store charges for measured work and the agent shares the working PDF
in that conversation. Ask for a change, open the revised file and ask to finish.
From the completed order, the buyer can save the shared brief in their profile
knowledge and open the support thread to speak with the store.

To set the store’s markup on measured provider cost, open **Products → Edit → Pricing formula**,
select the store rates and edit `work_markup_percent`. Enter `100` for twice the cost. The product formula,
the fixed result price, and the amount recorded on an issued invoice are described in
the [store offer pricing guide](libs/modules/ecommerce/relations/stores-to-products/README.md).

## Testing Convention (BDD Required)

Use the [shared testing contract](.agents/contracts/engineering/testing.md)
for design, implementation, consolidation and review. Start with a real
visitor or API consumer. Name what they can observe, what must stay unchanged
and the failure each lower-level test would catch. Codex and Claude load the
same contract through `tester`.

### Propose browser scenarios before Code Review

When a feature changes what a user can do, propose browser BDD scenarios in
the conversation before handing the PR over for Code Review. For each case,
name the visitor and starting state, the actions they take in the UI and the
result they can see. For access rules, include a second visitor and check
what the server returns to each browser. A hidden button alone cannot prove
that a record is private.

Identify the cases already covered, the ones to add and any gaps that need
a decision. This proposal does not add an approval step. Run requested
scenarios and report the results, including any that could not run.

### First administrator on a fresh installation

With both administrator fields empty, run `RUN_SEED=true ./up.sh`. Run
`npm run test:framework:first-admin` **before** creating any accounts or
opening Host. The [BDD scenario](tools/testing/first-administrator.test.ts)
requires the local PostgreSQL and Redis configuration in `apps/api/.env`.
It stops if the database already contains Subjects or Identities.

The test exercises rollback and runs the command concurrently before starting
the local API. It checks the Identity, profile and administrator grant, signs
in through the SDK and changes the password. It removes roles, profile links,
the sign-in link and the Identity in turn, then checks the repaired records
and actual sign-in after each run. It cleans up the synthetic accounts.

### Cross-module journeys

Start from a running installation with a registered administrator. Use the
[API scenarios](apps/api/specs/scenario/singlepagestartup) for persisted
effects. Pair them with browser checks for rendered content and session changes.
A passing API assertion alone does not establish that the visitor saw a widget.

#### Sign-in, orders and publications in Chromium (local development only)

Use the [browser scenarios and data requirements](tools/testing/authentication/README.md)
to check the connected development database, Redis and protected lesson file.
Run these commands separately. They use ports 3100 and 4100, as does the wallet
test. Set `SPS_HEADED=1` to watch Chromium.

- `npm run test:browser:authentication` starts with a guest deposit. It checks
  that a missing or incorrect registration code leaves the guest cart intact
  and that the same cart survives a new code, verification and a fresh login.
  It also covers password recovery, item removal, order and receipt
  privacy, duplicate registration and chat sign-in.
- `npm run test:browser:account` checks password changes, logout, a saved
  avatar and order history when two buyers share a browser. Use
  `SPS_BROWSER_HOST_PORT` and `SPS_BROWSER_API_PORT` to choose free local ports.
- `npm run test:browser:administration` checks guest and member restrictions,
  administrator sign-in and logout, links from the original dashboard to
  billing records, mobile and desktop navigation, and model and widget
  selection in Admin V2. An administrator discards a draft, creates a Product
  without a short description, edits it, deletes it, restores it and finally
  removes it permanently. A guest checks access to the same Product by ID.
  The suite also checks Store grants, Order attachments,
  protected receipts and navigation between related records. Each case
  uses its own temporary administrator. See the [required data and Startup
  steps](tools/testing/authentication/README.md#администрирование).
- `npm run test:browser:chat-history` follows a reader through an invitation
  for new messages, a second invitation with full history and removal.
  The reader tries the same private attachment link at each stage.
- `npm run test:browser:publications` covers subscription pricing, access to
  private attachments and playback after cancellation of automatic renewal.
- `npm run test:browser:consultant` compares the chat offer with the store
  catalogue and checks conversation history for two visitors.
  `npm run test:browser:consultant:live` sends two billable text questions through
  the test provider, checks the price and the follow-up answer, and keeps the
  conversation and settlement records.
- `npm run test:browser:store-crm` checks [store access in two sessions](tools/testing/authentication/README.md#доступ-к-сотрудникам-и-воронкам).
  Owners have separate hiring and payout permissions. The suite revokes
  access while the API waits for a wallet or funnel lock, then checks what
  each owner sees. It removes its temporary records.
- `npm run test:browser:store-product-access` checks [offer attribute access](tools/testing/authentication/README.md#доступ-к-характеристикам-предложения).
  A guest sees the product price and reads a public attribute through the SDK.
  When the test restricts the attribute to a role, the guest loses access to it.
  The designated buyer can read it but cannot change it.
- `npm run test:browser:store-currency` checks how a merchant's RUB and EUR
  prices appear to a buyer on the product page. It covers a currency change
  in an open tab, a reload, a two-item total and removal of the buyer's
  selected currency. The test removes its temporary store and product.
- `npm run test:browser:employee-dialogue:live` checks a store owner's direct
  conversations with an employee and a second user's metered order with that
  employee. It uses billable model calls and keeps the test store and receipts.
  See [the two-profile scenario](tools/testing/authentication/README.md#личная-переписка-и-бессрочная-услуга).
- `npm run test:browser:store-service:live` follows an administrator publishing
  a service and funding its store, then a different buyer ordering an answer
  for 5 RUB. The employee reads the public SPS module directory via a local
  browser MCP tool. See [the required accounts and test data](tools/testing/authentication/README.md#условия-запуска).
  This run uses the test provider and retains its store and financial records.
- `npm run test:browser:store-service:edges:live` reuses a [published offer](tools/testing/authentication/README.md#граничные-случаи-при-заказе)
  to test insufficient funds, a second payment from another tab, private file
  access and recovery after a GitHub outage. The model calls are billable.

#### Broadcast component in Chromium

`npm run test:browser:broadcast` renders a small [project consumer](tools/testing/broadcast-feed.tsx)
with the Host revalidation listener and the Broadcast SDK. The first message
stays visible during a slow refresh. The next message and one sent during
disconnection appear once each. Playwright controls HTTP and WebSocket traffic.
This command runs independently of the local Host and API servers.

#### Admin metadata, File SEO and Profile Skills in Chromium

Run `npm run test:browser:admin-metadata` with the connected development
database, Redis and SPS demo data. The scenarios open legacy Admin and Admin
V2, save and reread Article JSON, preview localized Page SEO, create
Profile–Skill relations with the current Profile selected, and save localized
File title and alternative text without changing the existing file URL. The
File scenario checks the rendered image attributes and an explicit replacement
upload. The test removes its own records and temporary administrator during
teardown. It uses ports
3100 and 4100. To reuse a running local installation, set both
`SPS_BROWSER_REUSE_HOST` and `SPS_BROWSER_REUSE_API` to its loopback origins.

#### Wallet deposit in Chromium (local development only)

Run `bash tools/testing/wallet-deposit.sh` from the repository root with the
connected development database, Redis and the standard demo data. The demo
bank needs a RUB deposit offer and the administrator order email template.
The script starts its own Host and API on ports 3100 and 4100. The test Host
uses a separate build directory so the regular development server can stay up.
Playwright and Chromium install in the user cache on the first run.

The [browser scenario](tools/testing/wallet-deposit.browser.spec.mjs) creates a
temporary buyer with two RUB wallets and an administrator with a test email
address. Chromium adds a random amount to the cart, pays with Dummy and
checks the order, the credit, the transaction history and the untouched wallet.
The test removes its accounts and purchase records during teardown.

If the same offer also has a public price of 0.01 USD, run
`DEPOSIT_TEST_CURRENCY=USD bash tools/testing/wallet-deposit.sh`. The shopper
switches from RUB to USD in the cart. The test checks the first USD credit
and verifies that the RUB balance stays unchanged.

A local SES endpoint captures the outgoing messages with test credentials.
The test checks both recipients and opens the administrator's HTML in Chromium
at 375 and 800 pixels. This verifies what the app submitted. To check delivery
to a real inbox, use a dedicated test mailbox and match the order ID.

Set `SPS_HEADED=1` to watch Chromium. Set `SPS_BROWSER_OUTPUT="$PWD/.artifacts/deposit"`
to save the HTML and screenshots. Docker excludes the test and these artifacts.

#### Page composition

For a page-composition change, use this acceptance scenario.

- **Given** a working API and Host and an existing administrator, sign in and
  create a page, layout, domain widget and external Website Builder placement
  using their owning SDKs and relations.
- **When** a visitor opens the URL, check the visible content and order. Close
  access to one record and reopen the same URL. Verify the remaining public
  content and absence of the restricted body in the guest response.
- **Then** verify sign-in, sign-out and sign-in again with the allowed role.
  Check the resulting page and absence of stale personalized content in a
  guest session. Remove only the scenario's own data and verify cleanup.

Record the tested steps and remaining gaps in the PR. See the [review workflow](.agents/workflows/engineering/review_pr.md#before-a-commit-and-before-a-pull-request).

### Required pattern

Use a file-level BDD header and name each test after its outcome. Keep
the assertions alongside the actions they verify. For example, the cart
reader must report the signed-in buyer's own quantity.

```ts
/**
 * BDD Suite: cart quantity endpoint behavior.
 *
 * Given: authenticated subject has two cart orders with known quantities.
 * When: client requests quantity endpoint.
 * Then: endpoint returns aggregated quantity for that subject.
 */
```

### Where tests live

Keep a named operation and its tests in [one folder](.agents/contracts/engineering/code-placement.md#operations-and-their-tests).
For example, [order processing](libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/proceed)
has `index.ts`, `unit.spec.ts` and `integration.spec.ts`. A module can keep
`scenario.spec.ts` in the same folder and [register it for an issue](apps/api/specs/scenario/README.md#choose-a-project-and-issue).
Cross-module journeys stay under `apps/api/specs/scenario/<project>/issue-<number>/<journey>/`.
The runners also accept `<name>.spec.ts`, `<name>.integration.spec.ts` and
`<name>.scenario.spec.ts` in existing projects.

### Scoped testing lanes

| Command                                                | Scope                                                                                                                                                                                                                       |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run test:tools:testing`                           | Node tests for browser steps, project discovery, the scenario runner and file selection.                                                                                                                                    |
| `npm run test:file -- apps/mcp/actions.spec.ts`        | One unit file in its owning Nx project. Add `--listTests` to print the path without running the case.                                                                                                                       |
| `npm run test:unit:scoped`                             | Tool tests followed by the Nx `jest:test` targets.                                                                                                                                                                          |
| `npm run test:integration:scoped`                      | Nx `jest:integration` targets. Check the owning suite's database, Redis and service requirements first.                                                                                                                     |
| `npm run test:scenario:issue -- singlepagestartup 152` | Cart behavior on a real API with a dedicated test buyer. The aliases `test:scenario:issue-152` and `test:scenario:issue-154` select the cart and chat issues in `SCENARIO_PROJECT_NAMESPACE` (default `singlepagestartup`). |
| `npm run test:scenario`                                | All issues in `SCENARIO_PROJECT_NAMESPACE` (default `singlepagestartup`).                                                                                                                                                   |
| `npm run test:all:scoped`                              | Unit and integration lanes followed by the framework cart scenario (#152).                                                                                                                                                  |

Quote paths containing brackets or spaces. For example, run
`npm run test:file -- 'apps/host/app/[language]/[[...url]]/page.spec.tsx' --listTests`.
The VS Code task uses the same command for the active file. Use the owning
lane for integration, API scenario, browser or standalone tool files.

The scoped integration command runs one project and one test file at a time
by default. Separate suites use the same permission tables and development
database. Tests that need competing payments or overlapping transactions
start those operations explicitly within a single scenario.

Register a project's `jest.config.ts` or `jest.integration.config.ts` at its
Nx project root and add the corresponding target in `project.json`. The lane
checks the project graph before running. To audit selection, append
`-- --listTests --output-style=static --skip-nx-cache` to a scoped Jest command.
A new project can register a configuration before it has tests. A project
filter or exclusion that leaves no matching target fails. Single-file and
issue runs require a successful Jest report covering every requested file.

Read the [API scenario guide](apps/api/specs/scenario/README.md) before running
against the connected development database. The issue runner starts its own
loopback API by default. It chooses a free port if the requested one is busy.
Set `SCENARIO_REUSE_API=1` only for a trusted test API. Before each issue the
runner clears that API's HTTP cache once. The cart checks repeat their reads
without clearing it again. The namespace selects a directory independently
of [Startup browser overrides](tools/testing/authentication/README.md#как-проект-меняет-действия-в-браузере).

## Attaching Upstream

After creating a project from the template, configure the framework source:

```bash
git remote add upstream https://github.com/singlepagestartup/singlepagestartup.git
```

Synchronize upstream with your existing Git process. For example, when the
configured branch is `main` and merging is the project's chosen strategy:

```bash
git fetch upstream
git merge upstream/main
```

Synchronization has no dependency on an AI agent or migration review. Fetching
needs access to the remote; integrating already fetched commits remains a local
Git operation.

When you want to adapt project-owned code and documents afterward, run the
separate agent command **`adapt-upstream`** in Codex or **`/adapt-upstream`** in
Claude. Its [workflow](.agents/workflows/engineering/adapt-upstream.md) reads
migration instructions from already integrated local commits, checks relevance,
applies needed changes, and verifies the result. It does not fetch, merge, push,
or download dependencies. It is not invoked by Git hooks or new agent tasks.

To inspect the local adaptation queue without running an agent:

```bash
npm run adapt-upstream:check -- --ref refs/remotes/upstream/main --report /tmp/upstream-review.json
```

The helper reports pending commits (exit 2), including old commits without
migration notes. That status belongs to the separate adaptation command and
does not block synchronization. Completion is recorded after the agent reviews,
commits, and verifies adaptations. Missing local history or tooling can be
resolved later, then the command can be resumed. See the
[downstream contract](.agents/contracts/engineering/downstream-migrations.md)
for the message format, initial compatibility audit, and checkpoint behavior.

After the downstream project has its own `origin` and deployment ENV, generate
its local MCP configs with that repository name and its own domain. Keep the
generated files out of Git so future projects do not inherit the connection:

```bash
npm run mcp:clients:generate -- --client codex
```

Use the helper without flags to print MCP authentication and setup commands
for the downstream repository:

```bash
tools/mcp/setup-project-mcp.sh
```

If Git reports divergent branches, choose the integration strategy according to
the project's history. Unrelated histories require explicit inspection before
merging; do not enable `--allow-unrelated-histories` as a routine fallback. Keep
the original source range for cherry-pick or squash imports, since ancestry alone
cannot identify their migration instructions afterward.

## Documentation

Follow the [deployer upgrade checks](tools/deployer/README.md#upgrade-an-existing-deployment)
before updating an existing installation. If the API uses the PostgreSQL
administrator login, also follow the [one-time role migration](tools/deployer/README.md#moving-an-existing-installation-to-the-application-role).

Detailed documentation for each module can be found in their respective directories:

- [agent](./libs/modules/agent/README.md) - automation, scheduled jobs, AI utilities, agent widgets.
- [analytic](./libs/modules/analytic/README.md) - metrics tracking and analytics widgets.
- [billing](./libs/modules/billing/README.md) - payments, invoices, currencies, payment widgets.
- [blog](./libs/modules/blog/README.md) - articles, categories, content widgets, file attachments.
- [broadcast](./libs/modules/broadcast/README.md) - channels and messages for real-time broadcasting.
- [crm](./libs/modules/crm/README.md) - forms, inputs, requests, form widgets.
- [ecommerce](./libs/modules/ecommerce/README.md) - products, orders, stores, categories, ecommerce widgets.
- [file-storage](./libs/modules/file-storage/README.md) - files, uploads, previews, file widgets.
- [host](./libs/modules/host/README.md) - pages, layouts, metadata, widgets, external widget integration.
- [notification](./libs/modules/notification/README.md) - notifications, templates, topics, notification widgets.
- [rbac](./libs/modules/rbac/README.md) - identities, roles, permissions, sessions, access widgets.
- [social](./libs/modules/social/README.md) - placeholder module (to be defined per project).
- [startup](./libs/modules/startup/README.md) - project-specific models/relations and custom widgets.
- [website-builder](./libs/modules/website-builder/README.md) - UI components and layout-building widgets.

## Security

Use GitHub private vulnerability reporting for security findings.
[SECURITY.md](./SECURITY.md) links to the report form and explains disclosure,
supported versions and deployment security.

## License

SinglePageStartup is released under the MIT License. You may use, copy, modify, merge, publish, distribute, sublicense and sell copies of the code, including in commercial products, provided the copyright notice and the permission notice travel with it. The software comes with no warranty.

See full license terms in the [LICENSE](./LICENSE) file.
