---
date: 2026-12-18T03:28:34+03:00
issue_number: 224
repository: singlepagestartup
topic: "Keep server SDK functions out of shared Client Component props"
status: closed
---

# Issue #224 implementation plan

## Deferred on 2026-12-18

This document preserves the [proposal discussed in #224](https://github.com/singlepagestartup/singlepagestartup/issues/224#issuecomment-7825839593). Implementation never started. The [follow-up investigation](../../research/singlepagestartup/ISSUE-224.md#decision-on-2026-12-18) found that restricting all readers to shared base fields can silently remove article content and product values. The production route remains unknown.

If the problem recurs, reproduce the affected route on a built Host and identify the first client component that receives the server SDK or callback. Reassess the scope against that evidence before starting work. The three phases below remain a record of the options considered.

## Overview

Keep the server SDK inside the server reader when SPS selects a client component. Preserve the existing public variants, their SDK behavior and the fields supplied by Startup overrides.

## Current State Analysis

The [production report](https://github.com/singlepagestartup/singlepagestartup/issues/224) records three bursts of serialization errors. The affected URL is unknown. The [December verification](../../research/singlepagestartup/ISSUE-224.md#planning-verification-2026-12-18) reproduced the failure on `main` at `c589989d2e` with the production React Flight serializer. That probe used controlled client references and transport. A compiled Host regression test is still missing.

### Key Discoveries

- The Blog Article adapter binds both SDKs in `libs/modules/blog/models/article/frontend/component/src/lib/singlepage/find/index.tsx:9-17`. The shared reader selector chooses the client SDK but forwards the full input object to the client. Flight encounters the nine methods from `libs/shared/frontend/server/api/src/lib/factory/index.ts:48-195` before the client reader runs.
- The same transfer failed in 13 shared entrypoints. The 1,967 module files binding the server SDK include ordinary calls within one runtime. A binding alone does not establish a failing route.
- The Order quantity variant creates a separate failure by defining a render callback on the server for a client relation query. The current Admin V2 shell crosses into its client tree earlier with URL, language and class name only (`apps/host/src/components/admin-v2/index.tsx:4-11`).
- `find-by-id/index.tsx:16-40` already selects inputs separately. The Broadcast Channel variant binds each SDK inside its respective reader. `store-management-table/server.tsx:5-10` resolves a server callback before handing off rendered content. Shared paths below are relative to `libs/shared/frontend/components/src/lib/singlepage/`.

## Desired End State

A server-rendered page can select client loading through a supported public variant. The browser receives the declared data, rendered JSX and client references it needs. Server SDK methods, private request options and ordinary server functions never reach the client reader, controller or view. Server rendering, client queries and mutations, and parent-owned data continue to work.

## What We're NOT Doing

No new Server Actions, runtime function filters, SDK registry, framework layer, or blanket conversion to client rendering. No changes to API routes, persistence, authorization, pricing, cache policy or visual design. This changes reader wiring only. Studio needs no new blocks. No mass regeneration of project-owned adapters.

## Implementation Approach

Keep the public component and effective Singlepage/Startup registry as the entrypoint. Split branches before constructing reader props. Keep one owner for Provider, Suspense and error handling. Use typed inputs per reader family. Leave variant-specific fields and callbacks with the module that defines them. A false `isServer` flag selects behavior and cannot establish where a function was created.

## Phase 1 — Reproduce the failure on a built Host

### Overview

Prove that a visitor can see the article returned by the browser SDK, even when a Server Component selects that reader.

### Changes Required

- Add a local production regression scenario beside the browser tests in `tools/testing/` and expose it as `npm run test:host:rsc` in `package.json`. Use the Host build/start commands in `apps/host/project.json:17-34`, an isolated `SPS_HOST_DIST_DIR`, uncached build and loopback ports. Mount the fixture route only during the test build under `apps/host/app/[language]/`. Refuse collisions, clean up owned files and processes on failure, and keep the route out of ordinary builds.
- Given a guest-readable Article, open the fixture in Chromium. A Server Component selects the public Article `find` client branch with a specific ID filter. Supply its result renderer as an exported client-module reference so it runs in the browser. Observe the browser SDK request and the returned title in that reader's output. Render the same record through the server reader and the parent-data path as controls. Use the connected development API and its SDKs. Track and remove any test-created records.
- Exercise the public Order quantity variant separately with an already loaded Order. Check the client relation query for that order. Keep the two cases distinct so the callback failure remains visible after the SDK error disappears.

### Success Criteria

**Automated verification**

- [ ] Before the fix, the new command detects the method signature in the server render and the callback error in the Order case. Both server and parent-data controls succeed. The same scenarios must pass after phase 2 without accepting an error fallback or an empty page as success.
- [ ] Capture server and browser errors, the actual filtered client read and a visible result after hydration. The response status alone cannot determine success.

**Manual verification**

- [ ] Inspect the failed render, its client request and the two controls. Verify cleanup and absence of the fixture from a normal Host build.

## Phase 2 — Separate the 13 shared dispatchers

### Overview

Stop the server API at the point where each wrapper selects a reader. Filtering in the final view happens too late.

### Changes Required

For each group, update the existing `index.tsx`, reader interfaces and affected `client.tsx`, `server.tsx` or view files. Select each boundary input explicitly. Keep the generated server API on the server branch. A client reader can use an existing client-module export by reference. Bind the SDK and view inside the owning client module whenever they would otherwise be plain function objects. Never extract hook methods on the server.

| Shared paths and current spread lines                                                                  | Behavior to preserve                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `find:39`, `default:60`, `subject-default:60`                                                          | Filters, language, loading views, retained data during refetch, Subject session handling and JSX slots. Keep `dataSource="props"` free of extra requests and Providers. Keep setters and render callbacks with their caller and consumer.     |
| `admin/{form,select-input,table-row}:32`, `admin/table:36-37`                                          | Legacy form callbacks, record creation context, selection and server reads. Give the client table controller only its declared inputs and rendered children, including when its child reads on the server.                                    |
| `admin-v2/{card,sidebar-item,select-input}:32`, `admin-v2/{form,table-row}:42`, `admin-v2/table:41-49` | Counts, links, search, form state, row hydration and mutations. Separate controller inputs from reader inputs. Keep relation hooks, endpoint renderers and editing callbacks within the existing client composition in `table/relations.tsx`. |

- Follow each handoff through both table controllers and select inputs, the form and row views, and the Admin V2 panel. Remove broad forwarding at actual client boundaries. Preserve same-client callbacks, including nested forms, without routing them through a Server Component.
- In `libs/modules/ecommerce/models/order/frontend/component/src/lib/singlepage/orders-to-products/quantity/default/Component.tsx:14-50`, hand the order ID and language to the variant's `ClientComponent.tsx`. Construct the filtered relation query and its render callbacks there. Keep the existing amount operation and public variant.
- Keep custom inputs typed in their owning variant. Where an adapter needs a client-specific view or additional fields, select them at that adapter's client entry. Keep the generic shared reader independent of domain fields. Cover the Article author slot and the CRM request form's controlled state, including `submitted` and `pending`. Preserve the owning SDK's React Query cache and subscriptions.

### Success Criteria

**Automated verification**

- [ ] Extend the existing shared and public variant suites with parameterized behavior checks for all 13 entrypoints. Inspect runtime inputs at the first client reader, controller and final view. Include an unexpected function-bearing framework field. Verify supported server reads, client operations, loading, errors, one Provider per reader and zero additional reads in props mode.
- [ ] Run `npm run test:unit:shared` and `npm run test:host:rsc`. The former serialization failure must disappear while the client SDK request and rendered controls still work.
- [ ] Compare `npx tsc --noEmit -p libs/shared/frontend/components/tsconfig.json` with the two baseline test diagnostics at `default/loading.spec.tsx:47` (TS2322) and `find-by-id/index.spec.tsx:26` (TS2352). Resolve any new diagnostics and correct the existing ones if those tests change.

**Manual verification**

- [ ] Check the built fixture on initial load and client navigation. Inspect the browser and Host logs for serialization, import or hydration errors. Confirm that the Order query stays scoped to the supplied ID.

## Phase 3 — Verify both admin versions, generator output and Startup compatibility

### Overview

Check that existing and newly generated variants work with the same shared components and that project overrides retain their own inputs.

### Changes Required

- Compare the affected model and relation templates under `tools/plugins/sps-generator-plugin/src/coder/root/libs/modules/[module]/` with the working adapters. Correct template mismatches, including the missing reader bindings in `models/[model]/frontend/component/templates/admin-v2-table-row/index.tsx.template:1-7`. Keep the public names and effective registry order.
- Extend the in-memory model and relation generator suites in `tools/plugins/sps-generator-plugin/src/generators/`. Exercise generated entrypoints, including a Startup override with an extra required field and a second inherited variant. Check output by type and rendered behavior. Document boundary ownership and the downstream check in `libs/shared/frontend/components/README.md`.

### Success Criteria

**Automated verification**

- [ ] Run `npx nx run @sps/sps-generator-plugin:jest:test`, `npm run lint`, `npm run test:unit:scoped`, `npm run test:integration:scoped` and `npm run test:host:rsc`. Record any baseline failures separately.
- [ ] Run `npm run host:build -- --skip-nx-cache` and `npm run host:start` with normal configuration. Verify the test route is absent and exercise a public page and authenticated admin with the built application.

**Manual verification**

- [ ] In Admin V2 open the Blog sidebar, Article card and table. Search and paginate, open a row, edit with a select input and confirm the saved change. Open a populated relation from both endpoints, verify record IDs, parent filters and selection, then delete a disposable link. Check that the endpoints remain.
- [ ] Exercise the legacy dashboard's table, row, form and select input. Confirm that a mutation updates the cached view and that a second client sees the change. Remove test data and verify cleanup.

## Testing Strategy

Start with the user's observable outcome and extend existing coverage in `default/index.spec.tsx`, `default/loading.spec.tsx`, `subject-default/index.spec.tsx`, the admin suites and CRM `request-fields-default/Component.spec.tsx`. Use the real public entrypoints and SDK flow in the Host scenario. Keep the regression sensitive to the old failure by running the same test before and after the change. Follow the [BDD convention](../../../../README.md#testing-convention-bdd-required).

## Performance Considerations

Compare request counts before and after the change. Preserve server-rendered public content, reuse parent results, and keep interactive state mounted during background refresh. Avoid duplicating providers, subscriptions or server SDK dependencies in the client bundle.

## Migration Notes

Baseline is `main` at `c589989d2e`. No database or saved variant migration is needed. Projects inheriting the standard wrappers receive the fix through the shared package. Projects with custom wrappers must check both runtime branches, move locally created callbacks into their client view where needed, and explicitly select extra view fields. Verify a built route with the effective Startup override. Record these conditions in the implementation commit. Roll back the wrapper, caller and generator changes together if a supported variant loses data or functionality.

## References

- [Ticket](../../tickets/singlepagestartup/ISSUE-224.md) and [research](../../research/singlepagestartup/ISSUE-224.md)
- [Frontend contracts](../../../../.agents/contracts/engineering/frontend-components.md#explicit-props-at-the-client-boundary) and [module ownership](../../../../.agents/contracts/engineering/module-dependencies.md#ownership-and-composition)
