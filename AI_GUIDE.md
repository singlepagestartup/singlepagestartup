# AI Project Guide

The universal AI entry point is `AGENTS.md`. This supplemental guide explains
application architecture, content composition, and MCP usage. Provider-neutral
workflows, roles, contracts, and tool capabilities live under `.agents/`.

## 1. What this repo is

SinglePageStartup (SPS) is an Nx monorepo with:

- API app: `apps/api` (Bun + Hono).
- Host app: `apps/host` (Next.js App Router).
- MCP server: `apps/mcp` (tools/resources for AI).
- Business modules: `libs/modules/<module>`.

Each module contains:

- `models/<model>` and `relations/<relation>` with backend and frontend layers.
- Module-level docs: `libs/modules/<module>/README.md`.
- Per-model docs: `libs/modules/<module>/models/<model>/README.md`.
- Per-relation docs: `libs/modules/<module>/relations/<relation>/README.md`.

## 2. How to get documentation

### If MCP tools are available

Use the MCP tools exposed by `apps/mcp`:

- `project-guide` → returns project architecture, MCP boundaries, content
  composition, task routing, documentation order, and non-negotiable rules.
- `content-operations-guide` → returns the complete safe mutation and
  verification protocol.
- `module-list` → discovers modules with nested model and relation summaries.
- `model-schema` / `relation-schema` → returns fields, variants, examples, and
  supported operations for one entity.

Start with `project-guide`. For runtime data/content tasks, continue with
`module-list` and the selected schema. For source-code tasks, follow the
documentation order below.

### If MCP tools are NOT available

Read files directly in this order:

1. `README.md` (root overview).
2. `libs/modules/<module>/README.md` (module summary).
3. `libs/modules/<module>/models/<model>/README.md` or
   `libs/modules/<module>/relations/<relation>/README.md` (entity details).

## 2.1 Realtime/Data Invalidation Docs (read before debugging rerenders)

When task is about websocket revalidation, React Query refetches, stale data, or unexpected rerenders, start here:

1. `libs/middlewares/src/lib/revalidation/README.md`
2. `libs/shared/frontend/client/api/README.md`
3. `libs/shared/frontend/client/store/README.md`
4. `libs/shared/frontend/client/store/src/lib/README.md`

These files define the current contract and should be treated as source of truth before changing revalidation logic.

## 3. Architecture rules (must follow)

### Frontend

- **TailwindCSS only**. No ad-hoc CSS; extend tokens in `apps/host/styles/presets/shadcn.ts` if needed.
- Variant structure: `interface.ts` → `index.tsx` → `Component.tsx`.
- Use `ClientComponent.tsx` only for browser APIs (`"use client"`).
- Data access **only via SDK providers** (`Provider`, `clientApi`, `serverApi`).
- Relations must use `variant="find"` with filters in `apiProps.params.filters.and`.
- If a component is client-only, pass `isServer={false}` to all downstream model/relation components.

### Backend

- Only `apps/api/app.ts` hosts Hono. Modules must not run their own servers.
- Layers: Repository → Service → Controller → App.
- Repository schemas in `backend/repository/database`.
- Controllers extend `RESTController`, services extend `CRUDService`.
- Module route middleware lives in the module's
  `backend/app/middlewares/src/lib/*` package and is exported from it;
  controllers only compose route definitions, middleware instances, and
  handlers.

## 4. How to add or change content (critical workflow)

**Publishing content widgets to a page requires multiple modules.**
Typical flow:

1. Create a widget in `website-builder` (content model).
2. Create a widget in `host` (page composition container).
3. Link the page and host widget via `host` relation `pages-to-widgets`.
4. Link the host widget to the content widget via `host` relation `widgets-to-external-widgets`.

If an AI only creates a `host` widget without the `website-builder` widget, the page will not show content.

## 5. Where to look for variants

Frontend variants live here:
`libs/modules/<module>/<models|relations>/<name>/frontend/component/src/lib/singlepage/<variant>/Component.tsx`

Sometimes variants are nested (e.g. `admin/form`, `article/overview/default`). Always inspect the `Component.tsx` and `ClientComponent.tsx` to understand behavior.

## 6. MCP tools and resources

The MCP server (`apps/mcp`) exposes tools/resources for models and relations. Use those instead of inventing data or direct DB access.

Connection details for Codex, Inspector, stdio clients, and remote HTTP deployments live in `apps/mcp/README.md`.

When changing an MCP operation or the API it calls, start with the [MCP development contract](.agents/contracts/engineering/mcp.md).

To run MCP locally, start infrastructure and API first:

```bash
./up.sh
npm run api:dev
```

Then start MCP:

```bash
npm run mcp:dev
```

This uses stdio. Use it when the MCP client launches the server process directly.

For OAuth or Inspector `Custom Headers`, start the Streamable HTTP transport:

```bash
npm run mcp:http
```

Then open Inspector:

```bash
npm run mcp:inspector:http
```

The command loads `apps/mcp/inspector.config.json`, so Inspector already lists
the local `singlepagestartup` Streamable HTTP server at
`http://127.0.0.1:3001/mcp`. Start `npm run mcp:http` separately before
connecting. The compatibility endpoint `http://127.0.0.1:3001/sse` is also
available. The legacy Inspector command starts the MCP server through stdio:

```bash
npm run mcp:inspector
```

Codex and Claude Code use project-local HTTP MCP configs:

- Codex: `.codex/config.toml`
- Claude Code: `.mcp.json`

Both configs point to `singlepagestartup`, matching the GitHub repository name, and map `X-RBAC-SECRET-KEY` from `RBAC_SECRET_KEY`. They do not store secrets and do not write username-specific `[projects."/Users/..."]` entries to `~/.codex/config.toml`.

Start Codex or Claude Code from an environment that has the RBAC secret:

```bash
RBAC_SECRET_KEY="<secret>" codex
RBAC_SECRET_KEY="<secret>" claude
```

Verify the Codex project config:

```bash
npm run mcp:codex:add:http
```

Claude Code can override the HTTP URL through `.mcp.json` env expansion:

```bash
MCP_SERVICE_PUBLIC_URL="https://mcp.example.com/mcp" RBAC_SECRET_KEY="<secret>" claude
```

If Codex Desktop is launched only through the app UI and cannot read environment variables, configure `X-RBAC-SECRET-KEY` as a local MCP header in the app UI. Do not commit static secrets. If the app clears the header on restart, use an environment-aware launch or MCP OAuth/auth instead of repository config.

Claude Desktop and Claude.ai remote connectors cannot reach local `127.0.0.1`; use Claude Code for local HTTP MCP, or expose the MCP server over HTTPS.

OAuth connections use the single `mcp:content` scope. The API's RBAC permissions decide whether the connected subject may read, create, update or delete. Delete tools still require their preview and confirmation token. The `X-RBAC-SECRET-KEY` configs above use operator access instead of a user's permissions.

MCP SDK calls require the configured API service URL. `./up.sh` creates the local env files expected by the API/MCP workflow, but MCP content/API access does not read `RBAC_SECRET_KEY` from the MCP `.env`. Authenticate HTTP clients with the MCP OAuth access token. A locally enabled operator fallback accepts the `X-RBAC-SECRET-KEY` header. The SDK adapter can convert a Subject JWT supplied by an embedded transport into an API bearer header. A browser cookie alone does not authenticate the HTTP `/mcp` endpoint.

### 6.1 MCP content-management workflow

For content edits through MCP, start with content entity discovery, then use filtered reads or host graph preview before any mutation.

Follow the complete protocol in `apps/mcp/USAGE.md`:

```text
READ -> IMPACT CHECK -> DRY-RUN -> COMMIT -> READ-BACK -> COMPARE
```

Dry-run, commit, and read-back must use the same connector. An empty, malformed, timed-out, or ambiguous response means `UNKNOWN`; verify the persisted state through the original connector before retrying or reporting a result.

For deletes, call delete preview and pass the returned confirmation token to delete apply. For localized fields such as `blog.widget.title`, use the localized field update tool so changing `title.en` preserves `title.ru` and other locale keys.

For URL-based edits such as changing the Articles widget on `/about`, preview the host graph first. The path is `host.page` -> `host.pages-to-widgets` -> `host.widget` -> `host.widgets-to-external-widgets` -> external module widget, for example `blog.widget`.

## 7. Nx usage

Prefer running tasks via Nx (`nx run`, `nx run-many`, `nx affected`).

## 8. Test format (BDD)

All test files (`*.spec.*`, `*.test.*`, `*.e2e.*`) must use the repository BDD format:

- Top-level JSDoc with `BDD Suite` or `BDD Scenario`.
- Mandatory `Given`, `When`, `Then` lines in that header.
- Behavior-first test naming; avoid inline `Given/When/Then` comments in test bodies.
- JSDoc with `BDD Suite` or `BDD Scenario` above test case.

## 9. If you are unsure

Do not guess. Read the relevant README file or inspect the actual component code.
