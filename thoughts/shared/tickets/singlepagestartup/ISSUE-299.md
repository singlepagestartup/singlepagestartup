# Issue #299: Enforce the server/client boundary instead of relying on folder names

- URL: https://github.com/singlepagestartup/singlepagestartup/issues/299
- Status at intake: OPEN · Research Needed
- Created: 2026-09-24T21:26:29Z
- Labels: size:large

## Problem to solve

Whether a module can reach the browser depends on where it sits (`backend/`, `sdk/server`, `server.tsx`), and nothing checks that. Server code ships to the browser today. When that code imports a Node built-in, `next build` fails; when it reads a server-only variable, it gets `undefined` without an error.

## Key details

1. **The boundary rule allows every dependency.** `eslint.config.mjs:63` enables `@nx/enforce-module-boundaries` with one constraint, `sourceTag: "*"` → `onlyDependOnLibsWithTags: ["*"]`. None of the 47 projects has a tag.

2. **The global error page calls the server SDK from the browser.** `apps/host/app/global-error.tsx` has `"use client"`, which Next.js requires for that file, imports `@sps/host/models/page/sdk/server` on line 8, and calls its `find` inside `useEffect`. The server SDK uses `serverHost`, which is `process.env["API_SERVICE_URL"] || "http://localhost:4000"`. The variable is undefined in the browser, and the built chunk contains `d.env.API_SERVICE_URL||"http://localhost:4000"`, so the request for the `/500` page goes to `http://localhost:4000` on the visitor's machine. This follows from the code and the bundle; it is not observed on a deployed host. The client SDK uses `clientHost`, which is `NEXT_PUBLIC_API_SERVICE_URL`.

3. **The backend logger is in the browser bundle.** The server SDK's `urls.ts` imports `logger` from `@sps/backend-utils`. Client chunk `436-*.js` (495.7 kB minified) contains that logger's configuration: the `LOG_PROVIDER` switch between the Pino and console providers and the `pino-pretty` transport. `app-build-manifest.json` lists the chunk for `/global-error`, `/not-found` and `/[[...url]]/page`.

4. **The ORM is in the browser bundle.** Client chunk `646-*.js` (2,517.7 kB minified) contains drizzle-orm's Postgres core (the `drizzle:Schema`, `drizzle:Columns` and `drizzle:PgInlineForeignKeys` symbols) and is listed for `/layout`, so every page loads it. All 157 `sdk/model` packages import from their `backend/repository/database` package (the host page model re-exports `insertSchema` and `selectSchema` from it), and the client SDKs import `sdk/model`. That is the likely path; it is not traced. How much of either chunk is server code is not measured.

5. **A server-only export in a shared barrel breaks the build.** `rbac-secret` imports `node:crypto`. Exported from the `@sps/backend-utils` barrel, it reaches the client graph through the chain in points 2 and 3, and `next build` fails. #288 keeps it out of the barrel behind an exact entry, `@sps/backend-utils/rbac-secret`. That holds by convention: any server-only export added to the barrel reaches the browser the same way.

6. **Wildcard entries break the type build.** With `"@sps/backend-utils/*"` in `tsconfig.base.json`, `@sps/backend-utils:tsc:build` fails with 41 TS6059 errors; without that line it has none. `"@sps/middlewares/*"` has the same shape and builds today.

7. **A shared module reads server secrets.** `libs/shared/utils/src/lib/envs/rbac.ts` exports `RBAC_SECRET_KEY`, and a client chunk contains `process.env.RBAC_SECRET_KEY`. The value does not reach the browser: Next.js inlines only `NEXT_PUBLIC_*` variables, so the read returns `undefined` there. That protection comes from Next.js, not from a boundary in SPS.

## Why `server-only` does not fit

`server-only` resolves to an empty module only under the `react-server` export condition, which Next.js sets for its server graph. Bun and Jest resolve the default entry, which throws on import.

With `import "server-only"` in `rbac-secret`:

- loading `libs/middlewares/src/lib/operator-secret` under Bun throws "This module cannot be imported from a Client Component module"; without the marker it loads;
- the `rbac-secret` unit test fails with the same error;
- `apps/api/app.ts:15` imports the `@sps/middlewares` barrel, which re-exports that middleware, so the API cannot start. `apps/telegram/src/lib/controller.ts` imports it directly.

`sdk/server` has the same problem. 87 non-test files in backend code, `libs/middlewares` and `apps/telegram` import an `sdk/server` package, among them `is-authorized`, `observer` and `actions-logger`, which every API request passes through. Marking the `sdk/server` packages these files import stops the API.

The 56 existing `server-only` imports are all in code that Next.js compiles for the server, where the marker is correct.

## Constraints for the design

- Each of the 16 business modules is one Nx project. `@sps/host` has `sourceRoot: libs/modules/host` and contains its backend, SDKs and frontend, so project tags cannot separate `sdk/server` from `frontend/component` inside a module.
- Dispatcher components such as `libs/shared/frontend/components/src/lib/singlepage/admin-v2/card/index.tsx` import both `./server` and `./client` and choose by `props.isServer`. `server.tsx` imports `server-only`, so a client graph that reaches it fails `next build`. The module-level wrappers, for example `libs/modules/host/models/page/frontend/component/src/lib/singlepage/admin-v2/card/index.tsx`, also import `serverApi` from an unmarked `sdk/server`.
- 1,494 files contain `"use client"`.

## Implementation notes (proposals in the issue)

1. **Measure.** From every `"use client"` module, follow resolved imports and list each server-side module reached (`sdk/server`, `backend/`, `libs/shared/backend/*`, `libs/middlewares`, `libs/providers/*`, `node:` built-ins) with its chain. The count sets the size of steps 2 to 4.
2. **Fix what the measurement finds.** `global-error.tsx` is one known case: it fetches in `useEffect`, so `sdk/client` fits, and it also sends the request to the public API URL.
3. **Pick a check that works for code shared with Bun.** Candidates:
   - the step 1 walk run in CI, failing on a new chain: keyed on the directive and on resolved imports;
   - a guard in the Next.js client compilation that fails `next build` when a server-side path enters it: needs no markers, reports only at build time;
   - `import/no-restricted-paths` zones: reports while editing, but matches file paths, and `global-error.tsx` matches no client naming pattern;
   - Nx tags where the boundary is a project boundary (`@sps/backend-utils`, `@sps/middlewares`, the providers): covers only those projects.
4. **Split `@sps/backend-utils` by audience.** Its barrel serves browser-reachable code (the logger, through `urls.ts`) and server-only helpers (`rbac-secret`). Whether the logger moves to a shared package or browser code stops importing it is open.

## Notes for research

- Whether the ORM belongs in the browser is open. If client-side forms validate with `insertSchema`, they need the table definitions, but the chunk is listed for `/layout`, so every visitor downloads it, not only admins.
- Whether the dispatcher components need changes depends on step 1: `server.tsx` is guarded, and the `serverApi` passed alongside it is not.

## References

- [PR #288](https://github.com/singlepagestartup/singlepagestartup/pull/288)

## Comments

None at intake.
