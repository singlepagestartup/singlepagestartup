## Summary

Closes #481. A standard Host page now has one primary landmark even when it contains many Widgets. Frontend variants follow the same reader and view contract in the framework, generators, Studio and review workflow. This revision also retires the AI Chat demo while preserving shared account and messaging features.

## Changes

- Host Layout renders `main` between its existing slots. Global navigation and the page footer stay outside it. A Widget uses a thematic section, article, form or another element that fits its content. Additional Layouts still follow administrator configuration. Independent fallback and admin documents own their primary landmark.
- For ordinary records, `index.tsx` binds both SDKs and the Provider to the shared template. Specialized readers handle additional requests and result mapping. `interface.ts` defines the inputs, `Component.tsx` renders them and `ClientComponent.tsx` owns interaction. The Admin V2 client entrypoints from main can still configure shared forms and tables.
- Preserve Startup overrides, explicit slots, record IDs and scoped table actions. Reject inherited registry keys, memoize rows, bind mutations to record IDs and load order-line totals through the owning relation. Correct the Social Widget SDK bindings and use the current SDK naming rules. Store retains its public API and browser origin.
- Remove the demo pages, components, choices, Markdown implementations, stories and publisher. Keep generic chat, profile, identity, attachment, purchase and support behavior. The four saved content Widgets use `content-default`. Registration links to `/materials-processing` in the active locale. The Page retains its ID and `noindex`. Eight other demo Pages and their placements were removed.
- Keep the earlier removal of the separate Framework `content-project-context` demo and its exclusive child graph. Preserve the shared Host Widget and other placements.

## Verification

On main revision `008af45438` with the review corrections applied:

- [x] `npm run check:frontend-components` checked 12,881 files and 2,602 registered directories. `npm run check:record-attributes` checked 7,409 files. `npm run check:sdk-imports` checked 27,875 files. All three reported zero violations.
- [x] `npm run check:framework-startup`, `npm run check:backend-inheritance` (existing #364 entry), `npm run admin-v2:relations:check`, code placement and ESLint on 363 changed source paths passed.
- [x] Targeted Jest rerun passed 253 tests. Bun passed 36 Studio module tests, 165 design-system and presentation tests and 133 Workspace tests. The Workspace validator passed.
- [x] `npm run host:build` passed with TypeScript in 5m02s. API and Studio TypeScript checks passed. `npm run studio:storybook:build` and 14 Chromium stories passed.
- [x] Chromium on the built Host and the connected development API passed 153 assertions. RU mobile and EN desktop covered the homepage, module list, services, store, blog, about, sign-in, recovery, registration, materials disclosure and missing routes. Each homepage had ten Widget sections and one primary landmark. The Layout ID matched the SDK record. Three retired URLs returned 404. Temporary guest records were cleaned up.
- [x] Owning SDK readback verified 99 updated development records and 41 removed rows including 32 cascading relations. A scoped dump, seed and second dump of the four migrated content records preserved every field. The demo checkout item existed only in the repository snapshot. Its temporary seed was removed after export and the snapshot retained its original ID.
- [ ] `npm run check:module-dependencies` still reports four pre-existing Nx cycles and four backend findings in Billing and RBAC. `npm run studio:validate` stops on the existing tester skill editorial check. `npm run agents:duplicates:check` reports eleven existing documentation duplicates.
- [ ] The complete integration suite and Lighthouse were not repeated on this revision. Earlier tests, including the baseline commerce hold failure, are recorded in the [implementation log](https://github.com/singlepagestartup/singlepagestartup/blob/codex/issue-481-frontend-structure/thoughts/shared/processes/singlepage/ISSUE-481.md).

## Notes

This work changes application code and repository data. It requires no schema migration. No production data was changed. Historical product research, private conversations and backend compatibility for stored records remain available. Neither a merge nor a deployment is part of this handoff.

### Downstream migration

- Check owned Layouts and Widget projections in both layers. Move the primary landmark to the Layout and verify navigation, footer, error documents, extra Layouts and active Startup overrides in the rendered page.
- Keep project-owned SDK access and business operations in the correct model or relation. Use `api` for one own SDK, `clientApi` and `serverApi` for both, and entity-qualified names for other SDKs. Include the owning module for imports across modules. Verify shared reader bindings, client/server request origins and explicit UI props.
- Keep scoped Admin V2 editing and standalone filtered views. Migrate read-only relation callers to `admin-v2-table` through the public registry. Check endpoint filters, row state and mutations after reordering. The compatibility `find` adapter remains.
- Inspect project-specific overrides before changing saved keys. For former Blog and RBAC product cards use the equivalent registered list variant. For the Framework demo remove only a confirmed exclusive graph. Preserve shared Host records, associations and authorizations.
- Map saved demo text to `content-default`, Feature examples to `card`, navigation to `navbar-default` and the footer to `footer-default`. Keep active authentication frames. Update project callers of the renamed attachment, sidebar, settings and purchase variants. Preserve owned renderers where still needed.
- On existing installations, use the admin or owning SDK to move the materials disclosure and its registration link together, then retire only confirmed obsolete placements. Seed alone does not delete old routes. Export and verify the scoped records, keeping local translations, private data and account history. Run the audits, build and browser scenarios against the resulting project.
