# Host app

## Runtime versions and bundlers

Install from the repository root with `npm ci`. Next.js 16.5.3 and React/React
DOM 19.3.1 use stable React types; the former `types-react@rc` overrides are
removed. The root manifest and lockfile own installation. Nx regenerates the
Host deployment manifest during its production build.

Run `npm run host:typecheck` for the native TypeScript 7 compiler (`tsc`).
The root package installs it under the npm alias `@typescript/native`.
Jest (`ts-jest`), Nx and Next.js load the TypeScript 6 compiler API through
`require("typescript")`. Use `npx tsc6` for its CLI. The Host type check writes a
separate incremental cache so the two compilers can run independently.

`npm run host:dev` uses Turbopack. `npm run host:build` keeps Webpack through the
Host target's explicit `webpack: true` option, supported by Nx 24.2.1.
`npm run host:start` serves the production build. Keep cold dev compilation and
production builds sequential on machines with limited RAM; see
[runtime memory guidance](../../tools/runtime/README.md#local-host-memory-budget).

The authenticated `POST /api/revalidate` accepts tags and a page or layout path.
It expires each tag with `revalidateTag(tag, { expire: 0 })`, so the next read
refreshes the data before responding. See the [server contract](../../libs/middlewares/src/lib/revalidation/README.md#next-tag-delivery).

Shared agent instructions live in the root `AGENTS.md`. The Next `agentRules`
option is disabled so dev startup does not generate another instruction file.

## Guidelines

- **TailwindCSS only**: use Tailwind utility classes. If you need new tokens (colors, spacing, radii, etc.), extend `apps/host/styles/presets/shadcn.ts`; never introduce ad-hoc CSS classes.
- **Variant structure**: each variant follows `interface.ts` → `index.tsx` → `Component.tsx`; add `ClientComponent.tsx` only when browser APIs are required.
- When a component becomes client-only (`"use client"`), pass `isServer={false}` to every downstream relation/model component in that file to avoid React Server Component hydration issues.
- Keep any extra helpers in an `assets/` directory and import them from the main variant file. If you find the place for double usage of utility or component, that is not related to model - add it to `libs/shared/`.
- Data access must go through module SDK providers (`Provider`, `clientApi`, `serverApi`). Relation components should use `variant="find"` with filters supplied via `apiProps.params.filters.and`.
- For advanced fetching/transform logic, mirror the `singlepage/default` pattern: move data-handling into `client.tsx` / `server.tsx` wrappers so `Component.tsx` stays purely presentational.

## Theme and fonts

`styles/presets/shadcn.ts` defines the light and dark defaults through semantic
CSS variables. Components use `primary` / `primary-foreground` for actions,
`default` / `default-foreground` / `default-muted-foreground` for strong surfaces,
`card`, `muted`, `foreground`, `muted-foreground`, `border`, and `input` for
ordinary surfaces, text and fields. Errors use `destructive`,
`destructive-surface`, and `destructive-border`.

A downstream project changes the corresponding variables in its Host preset or
base theme, such as `--primary` and `--primary-foreground`, without editing module
components. Color values are HSL channels, for example `270 60% 50%`.
Tailwind opacity modifiers such as `bg-primary/25` remain available.

`font-default` and `font-sans` both use `--font-default`. `font-primary` uses
`--font-primary`. `app/fonts.tsx` loads those two existing roles from
`styles/fonts/Default` and `styles/fonts/Primary`; downstream projects replace
those files with their own fonts.

Studio's independent `runtime/theme.css` exposes the same semantic color and
font roles. Its font assets remain local to Studio.

The image generator resolves fonts according to the build output. Turbopack
file URLs are read directly. Webpack can return relative
`/_next/static/media/...` URLs with an empty protocol; these map to the active
build directory's `static/media` files (`SPS_HOST_DIST_DIR`, or `.next`).
Absolute HTTP URLs use HTTP loading. Source font names and emitted names can
differ because the build adds content hashes.

## Locale redirects

The locale proxy adds the default language prefix while preserving the request
Host header. It clears the internal server port before applying Host, so redirects
behind a reverse proxy use the public domain and local redirects retain their
explicit port. The path and query parameters remain in the redirect.

`skipProxyUrlNormalize` prevents Next from rewriting loopback hosts in the
outgoing Location header; a login on `127.0.0.1` keeps the same cookie origin.

The public `[language]/[[...url]]` route generates guest HTML and the React
Server Component payload on the first visit to each localized path. The
[server SDK](../../libs/shared/frontend/server/api/README.md#guest-reads-in-nextjs)
adds the query tags for nested records, lists and permission checks to that
render. Consistency expires the affected entries when the API reports a
change. With no changes, the document stays fresh for 24 hours. The first
visit in the next five minutes starts a background refresh. After that
window, a request waits for the new render. A tag expired by Consistency
requires a fresh render even inside the background refresh window.

Keep the server tree independent of the visitor. The layout reads the locale
from route parameters. Current-user controls and private content load through
client readers. Admin has a separate dynamic route. Proxy still resolves
redirects on each visit, including when the document is cached.

Host and API require the same `HOST_SERVICE_REVALIDATION_SECRET` at startup.
The Host build runs without it. Local setup generates the value in
`apps/api/.env` and copies it to `apps/host/.env.development.local`. If the
files disagree, setup stops and preserves both values. For a local
`next start`, provide the same secret in the process environment because
Next.js loads `.env.development.local` only in development. For deployments,
follow the [revalidation setup](../../tools/deployer/README.md#host-revalidation-secret).
Keep routes that depend on the visitor dynamic or move those reads to a client
component. All guest documents use the regular page route.

## Markdown negotiation and shared caches

Public documents serve Markdown on their localized URL when the request prefers
`text/markdown` in `Accept`. Markdown responses include `Vary: Accept` and use
`Cache-Control: private, no-store`. Next.js 16.4.6 sets its own `Vary` header for
App Router HTML after applying Proxy and `next.config.js` headers. The Next.js
origin therefore sends its router headers in HTML `Vary` without `Accept`.

Configure the HTTP ingress for `GET` and `HEAD` on the public localized document
paths, such as `/ru` and `/en/framework`. Exclude the admin, API, static assets,
and discovery endpoints. On `text/html` responses and their `304` responses, append
`Accept, Purpose, Sec-Purpose` to `Vary`, preserving all upstream values and
leaving `Vary: *` intact. A `304` may lack `Content-Type`, so match it by document
path. Traefik's `customResponseHeaders` replaces the existing header. Use a
response modifier that supports appending header values. [Traefik Headers middleware](https://doc.traefik.io/traefik/middlewares/http/headers/)

If the ingress has a shared cache, bypass lookup and storage for a document
request whose `Accept` header contains `text/markdown`, matching case-insensitively.
Forward `Accept` intact so Host still evaluates the media preferences. This keeps
cached HTML from satisfying a Markdown request. Respect the origin's private
and no-store directives for HTML as well.
[Next.js CDN caching guide](https://nextjs.org/docs/app/guides/cdn-caching)

Check one public document through the ingress with both requests. Verify that
both `Vary` headers include `Accept` and retain the other upstream fields. Repeat
the HTML request with `If-None-Match` set to its `ETag` and check `Vary` on the `304`.

```sh
curl -sS -D - -o /dev/null -H 'Accept: text/html' https://singlepagestartup.com/ru
curl -sS -D - -o /dev/null -H 'Accept: text/markdown' https://singlepagestartup.com/ru
```

## Content signals in robots.txt

The Host [robots.txt route](app/robots.txt/route.ts) builds the sitemap URL
from the installation's public origin. By default, every installation also
publishes `Content-Signal: search=yes, ai-input=yes, ai-train=yes`.

The [Singlepage defaults](../../libs/shared/configuration/src/lib/robots/singlepage.ts)
apply to all projects. Override individual values in
[Startup](../../libs/shared/configuration/src/lib/robots/startup.ts).
For example, set `aiTrain: false` in the exported object to publish
`ai-train=no`. Set a value to `null` to omit that signal. Missing keys inherit
the defaults. The other keys are `search` and `aiInput`.

Rebuild Host after editing Startup. Check the public `/robots.txt` after
deployment, including any [directives Cloudflare adds](https://developers.cloudflare.com/bots/additional-configurations/managed-robots-txt/).
The signals express preferences for content use. API permissions and page
visibility still control access.

## Public MCP discovery

Set `HOST_PUBLIC_MCP_URL` in the Host runtime environment to the installation's
public HTTPS `/mcp` endpoint. For the standard deployer, set it in
`tools/deployer/.env`. GitHub Actions uses `HOST_PUBLIC_MCP_URL` for production
and `PREVIEW_HOST_PUBLIC_MCP_URL` for previews.

The homepage advertises `/.well-known/ai-catalog.json` in its `Link` header.
The catalog identifies the Host configured by `NEXT_PUBLIC_HOST_SERVICE_URL`
and links to `/.well-known/mcp/server-card.json` on the MCP origin. Clients
discover authentication through the MCP server.

Host also serves `/.well-known/mcp/server-card.json`. This route fetches the
public MCP card on demand and returns 502 if it cannot retrieve a valid card
for the configured endpoint.

Leave `HOST_PUBLIC_MCP_URL` empty to disable publication. Both discovery paths
then return 404.

### Local MCP discovery

Run `./up.sh` from the repository root to prepare the development environment.
The Host setup reads `MCP_SERVICE_PUBLIC_URL` from
`apps/mcp/.env` and sets `HOST_PUBLIC_MCP_URL` in
`apps/host/.env.development.local` when the endpoint is valid for the Host and
the variable is unset. Setup preserves explicit Host settings, including an
empty `HOST_PUBLIC_MCP_URL` that disables discovery.

Run `npm run host:dev` for Host and `npm run mcp:http` separately for the MCP
server. With the default local ports, read the catalog at
`http://localhost:3000/.well-known/ai-catalog.json`. The catalog links to the
MCP server card on `http://127.0.0.1:3001` by default.

HTTP discovery requires `NODE_ENV=development` and loopback addresses for both
`NEXT_PUBLIC_HOST_SERVICE_URL` and `HOST_PUBLIC_MCP_URL`. Use `localhost`,
`127.0.0.1` or `[::1]`. A local override such as
`HOST_PUBLIC_MCP_URL=http://localhost:3001` resolves to
`http://localhost:3001/mcp`. A development tunnel uses the public HTTPS
configuration above.

## Admin V2 error log

Open **Settings → Logs** at `/{language}/admin/settings/logs`. Admin V2
requires the `admin` role for entry. A grant for the diagnostics API alone
does not open the panel. The page lists all delivered error types for this
installation, including background errors without an HTTP status.
Filter the columns or select a
chart interval. An exact UUID lookup searches the 14-day window unless you
select a shorter period. **By route** lists the most recent error first.
Copy the address to share the active filters and selected event with another
authorized reader. These values stay in the URL fragment. Opening the link
starts on the first page and checks the current reader’s access.

Open a row to inspect the recorded fields in the right panel. **Filter by ID**
can find other events for the same request or other requests by the same
verified Subject. **Requested by** opens the RBAC Subject form with its
identities and relations. An event without a verified Subject has no such link.

The page reads the [private diagnostics API](../api/README.md#admin-v2-diagnostics).
Configure [delivery for this installation](../../tools/deployer/README.md#finding-an-api-error)
before expecting events. An empty index shows an empty log.

## Testing

This repository uses a layered test strategy so developers can validate changes quickly without manual UI clicking.

### Test levels and intent

- `Unit` tests validate isolated logic (utilities, adapters, component state helpers).
- `Integration` tests validate module contracts and orchestration (mounting, route/type registry consistency).
- `Scenario` tests validate real behavior through live API + database with deterministic setup/cleanup (Jest only, no Playwright).

### BDD format (required)

All tests in this repository use a BDD-oriented format.

Rules:

- Each test file starts with a top-level JSDoc block: `BDD Suite` or `BDD Scenario`.
- The JSDoc block must include `Given`, `When`, `Then`.
- Avoid inline `Given/When/Then` comments inside test bodies; keep intent in the top block and test names.
- Test names should describe behavior (action + expected result), not implementation details.
- Assertions must verify runtime behavior (rendered output, user-visible state, API payloads/calls), not source text.
- Forbidden anti-patterns: `readFileSync(...)` on source files and `expect(source).toContain(...)`/`toMatch(...)` checks of implementation snippets.

### Frontend component import policy in tests

- In frontend tests, import module/relation components through public package entrypoints, for example `@sps/<module-or-relation>/frontend/component`.
- Select concrete behavior using `variant` props instead of importing deep internal files from `src/lib/.../ClientComponent`.
- For behavior/scenario coverage, render real product components (real variant chain + real SDK calls), not fake test harness replacements.
- If a tested variant is routed by a nested dispatcher, keep the test import public and add a local adapter mock in the test that redirects to the nested dispatcher implementation.
- The goal is to test the same public component contract used by product code (entrypoint + variant routing), not internal file layout.

Example:

```ts
/**
 * BDD Suite: admin route contract.
 *
 * Given: route helpers receive admin URLs with optional trailing slash.
 * When: helper parses a URL into route segments.
 * Then: parsed module/model names match expected values.
 */
```

### Where tests live

- Unit: colocated with source files as `*.spec.ts` / `*.spec.tsx` across API, the host app routes, shared packages, and all 15 modules.
- Integration:
  - `apps/api/specs/integration/*.integration.spec.ts`
  - `libs/modules/*/backend/app/api/src/lib/*.integration.spec.ts`

### Run commands (from repository root)

- `npm run test:unit:scoped`
- `npm run test:integration:scoped`
- `npm run test:scenario`
- `npm run test:scenario:issue -- <project-namespace> <issue-number>`
- `npm run test:scenario:issue-152`
- `npm run test:all:scoped`

Scenario suite layout is project/issue namespaced:

- `apps/api/specs/scenario/singlepagestartup/issue-<number>/...`
- `apps/api/specs/scenario/startup/issue-<number>/...`

### Why this structure

- Fast local feedback with clear test boundaries.
- Modular ownership: each layer has a dedicated purpose and location.
- Lower maintenance cost: deterministic unit + integration contracts reduce flaky cross-coupling.
- Safer upstream pulls: contract-focused tests reduce coupling to environment-specific UI flows.

## Patterns

### Variant dispatcher pattern (`index.tsx` + `variants.ts`)

The public entry point selects a component by `props.variant`. The registry
combines the Singlepage entries with the project's Startup entries. When
Startup replaces a key, the public props type must also exclude the Singlepage
props for that key. Call the public component so a project's replacement wins.
If two variants share a view, give each variant its own reader and reuse the
view directly. Calling another public variant also applies its overrides.

Examples:

- Product:
  - `.../product/frontend/component/src/lib/singlepage/variants.ts:18`
  - `.../product/frontend/component/src/lib/index.tsx:5`
- Relation:
  - `.../products-to-file-storage-module-files/.../singlepage/variants.ts:9`
  - `.../products-to-file-storage-module-files/.../index.tsx:5`
- File:
  - `.../file/frontend/component/src/lib/singlepage/variants.ts:8`
  - `.../file/frontend/component/src/lib/index.tsx:5`

The [frontend variant generator](../../tools/plugins/sps-generator-plugin/src/generators/frontend-component-variant/generator.ts)
supports both models and relations. Select `--level=singlepage` for a base
variant or `--level=startup` for a project override.

### Wrapper pattern via shared frontend components

Use `default` for a view of one record, `find` for lists and `find-by-id`
for a render callback that receives a record by ID. The
[Channel reader](../../libs/modules/broadcast/models/channel/frontend/component/src/lib/singlepage/find-by-id/index.tsx)
binds the provider and two small SDK adapters to the shared reader.
It keeps the current record visible while the client refreshes it.

For an optional feature such as [wallet authentication](../../libs/modules/rbac/models/subject/frontend/component/src/lib/singlepage/authentication/ethereum-virtual-machine-default/ClientComponent.tsx),
load the heavy implementation when the user reaches that feature. Check
the scripts on the public landing page and the first interaction with the
feature. A lazy wrapper around a component that mounts immediately may
introduce an extra request on the first screen.

In production Webpack builds, the [Host loader](../../tools/runtime/host-variant-loader.mjs)
defers Singlepage admin views at both the registry and the React Server
Component client boundary. The first admin view loads `admin.<hash>.js`.
The loader also splits the RBAC client screens for chat, publication editing,
wallets, CRM, store management and checkout by feature. These screens load
when React renders them. Session checks and the cart counter in the header
stay synchronous. The shared calendar loads its day grid separately so users
can type a date while the grid loads.

Keep the implementation with its model or relation. The loader handles
single-export client components in the paths named by `clientGroup`.
Files that export helpers keep their original exports. Startup overrides
still take precedence. Turbopack development builds skip the loader.

Run `node --test tools/runtime/host-variant-loader.test.mjs` after changing
the loader or a registry. In a production build, visit a page without the
deferred features and follow a public link. Check that the browser requests
a feature's JavaScript only when the page uses it. Sign in, open a wallet
and a store, then edit a date in an admin form. Verify the calendar selection
and the value after reopening the form.

Compare production builds on the same data, final URL and locale. Keep the
server cache state consistent and run each device profile at least three
times with a cold browser cache. Report median LCP and TBT, the score range,
request count, transferred and decoded script sizes, and JavaScript execution
time. Time the first use of the deferred feature too. A smaller download can
still leave the main thread busy or move the delay to that first interaction.

Often a variant `index.tsx` is built as a thin wrapper:

- imports `Provider`, `clientApi`, `serverApi` from SDK
- imports `ParentComponent` from `@sps/shared-frontend-components/singlepage/...`
- passes `Component={ChildComponent}`

Example (default):

- Product: `.../product/frontend/component/src/lib/singlepage/default/index.tsx:1-19`
- Relation: `.../products-to-file-storage-module-files/.../default/index.tsx:1-19`
- File: `.../file/frontend/component/src/lib/singlepage/default/index.tsx:1-20`

Example (admin form):

- Product: `.../product/frontend/component/src/lib/singlepage/admin/form/index.tsx:1-19`

Scan (heuristic):

- `index.tsx` with `Component as ParentComponent`: `976`
- `index.tsx` with `Provider={Provider}`: `957`

### Composition via relation components and render-props

Recurring approach:

- Parent model component fetches relation via `variant="find"` + `apiProps.params.filters.and`.
- Relation result renders child relation/component.

Product example:

- `.../product/frontend/component/src/lib/singlepage/default/Component.tsx:43-77`
- `.../product/frontend/component/src/lib/singlepage/overview-default/Component.tsx:28-57`

Relation example:

- `.../products-to-file-storage-module-files/.../default/Component.tsx:14-45`
- Relation gets `fileStorageModuleFileId`, then renders file model component.

### Cross-module UI chain `module.model -> module.relation -> module.model`

Ecommerce module product and relation with file storage module file model uses as an example.

#### Product model

- Imports relation component:
  - `.../product/frontend/component/src/lib/singlepage/default/Component.tsx:5`
  - `.../product/frontend/component/src/lib/singlepage/overview-default/Component.tsx:5`

#### Relation component

- Imports file model component:
  - `.../products-to-file-storage-module-files/.../default/Component.tsx:2`
- Finds and renders concrete file entity by `fileStorageModuleFileId`:
  - `.../default/Component.tsx:17-44`

#### File model

- Final renderer (image/video):
  - `.../file/frontend/component/src/lib/singlepage/default/Component.tsx:23-67`

### Admin form pattern (`react-hook-form` + zod + shared admin parent)

Pattern:

- `useForm` + `zodResolver(insertSchema)`
- `useGetAdminFormState` from shared hooks
- `ParentAdminForm` from shared frontend components
- CRUD mutations via SDK client `api.create()/api.update()`

Product:

- `.../product/frontend/component/src/lib/singlepage/admin/form/ClientComponent.tsx:29-31`
- `.../ClientComponent.tsx:55-64`

Relation products-to-file-storage-module-files:

- `.../products-to-file-storage-module-files/.../admin/form/ClientComponent.tsx:27-29`
- `.../ClientComponent.tsx:50-59`
- Inside the form, selectors from model components in different modules are connected:
  - `.../ClientComponent.tsx:89-101` (`Product` + `FileStorageModuleFile`)

### `isServer` propagation pattern

Repeats in relation/model composition:

- Parent passes `isServer` into relation/model children.
- Used in mixed server/client rendering.

Examples:

- Product default: `.../default/Component.tsx:44`, `:70`, `:85`, ...
- Relation default: `.../products-to-file-storage-module-files/.../default/Component.tsx:16`, `:36`

Scan:

- `isServer={false}` appears `336` times in `apps/host + libs/modules`.

### `client.tsx` / `server.tsx` dual-wrapper pattern

Separate server and client wrappers for one variant group.

Example (`rbac subject authentication is-authorized-wrapper-default`):

- client wrapper:
  - `.../client.tsx:9-23` (client API hook + loading/fallback flow)
- server wrapper:
  - `.../server.tsx:10-25` (server API check + fallback component)

Scan:

- `client.tsx` wrappers: `36`
- `server.tsx` wrappers: `36`
- `ClientComponent.tsx`: `193`

### Shared imports in frontend (frequency)

Frontend scan (`apps/host + libs/modules/**/frontend`):

- `@sps/shared-frontend-client-utils`: `262`
- `@sps/shared-frontend-components/singlepage/default/interface`: `223`
- `@sps/shared-frontend-components/singlepage/default`: `217`
- `@sps/shared-frontend-client-hooks`: `150`
- `@sps/shared-ui-shadcn`: `91`
- `@sps/shared-utils`: `86`

## Shared components

- `@sps/shared-frontend-components/singlepage/default`
- `@sps/shared-frontend-components/singlepage/find`
- `@sps/shared-frontend-components/singlepage/find-by-id`
- `@sps/shared-frontend-components/singlepage/admin/select-input*`
- `@sps/shared-frontend-components/singlepage/admin/table*`
- `@sps/shared-frontend-components/singlepage/admin/form*`
