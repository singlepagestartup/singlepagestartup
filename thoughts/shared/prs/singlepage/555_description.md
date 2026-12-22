## Summary

Closes #481. Give ordinary Host pages a single primary landmark and make SPS frontend components follow a consistent separation of SDK readers, rendered views and interactive client components. The same contract now drives Studio, templates, effective Singlepage/Startup registries and the structural review command.

## Changes

- Host Layout renders its primary `main` between the existing before and after slots. Content Widgets use appropriate sections and standalone documents have their own landmark. A Page may still have supplementary or multiple Layouts.
- Align Studio projections, register six missing native model projections and update the generator. Split interactive views into `ClientComponent.tsx` and pass explicit UI inputs. Keep specialized reads, providers, domain composition and local visual helpers in their owning component packages.
- Normalize 176 foreign SDK aliases and correct the two Social Widget SDK bindings. Own-entity SDK names retain their established API. Reject inherited registry keys, preserve Startup overrides, and register the read-only Admin V2 relation variants with compatible legacy entrypoints.
- Memoize rows and callbacks and keep per-record mutations and draft state associated with the record ID. Replace positional keys and index fallbacks in 291 administrative tables and update the generated table templates and the structural audit. A reorder regression test exercises row state.
- Load order-line totals through the existing owning relation endpoint, keep its session and invalidation scope and show separately denominated amounts. Resolve selectable Widget keys with their effective registered variants.
- Update two legacy card records using equivalent current variants, and remove the retired Framework project assistant demo (`content-project-context`) and its exclusive graph. The shared Host Widget, Page relation and eight other linked content blocks are preserved. Scoped standard dump/seed and readback confirm the targeted changes in the connected development database.

## Verification before integrating #196

- [x] Frontend component audit: 12,603 source files, 2,590 registered variant directories, zero violations and zero unresolved traces.
- [x] SDK imports audit: 25,658 source files, zero violations. Code placement check and 29 engineering tool tests passed.
- [x] Shared unit tests (51 suites, 302 tests), generator (22 suites, 300 tests, rerun after table changes; 13 affected generator tests also passed after correcting the callback return paths), and final table tests (17 suites, 58 tests) passed.
- [x] Scoped module unit run reported 5,347 successful tests and six failures. All six affected cases passed in focused reruns. The row-reorder regression also passed.
- [x] Studio typecheck, design-system tests (160), presentation tests (380), Storybook production build, and 14 Chromium Storybook stories passed.
- [x] Authentication browser tests (5) cover authorization and session changes, localized homepages, help, wallet/settings pages, a missing route and the intentional zero/two-Layout configurations. Wallet deposit browser test exercises a paid order, wallet balance, notification and admin page. The isolated admin order-table scenario passed with two temporary orders: search selects the intended ID, the authorized metadata collection returns one link, the owning detail matches the order, and the other order’s link is absent from the UI.
- [x] Lighthouse accessibility on `/ru` and `/en`: 100/100, with the primary landmark audit passing. Replacing just the Layout's landmark with the historical `div` produced 98/100 and the failing main-landmark audit on both routes. The approved code was restored and both temporary guest sets were cleaned up.
- [x] Final TypeScript checks for `apps/host` and `apps/api` passed. The first final Host check exposed missing explicit returns in 159 row mutations, which were corrected in the affected components and two templates.
- [x] Final `npm run host:build` passed with Webpack, the integrated TypeScript check, and 8/8 static pages generated. The successful run took 5m28s with `SPS_HOST_WEBPACK_CACHE=false` and `SPS_HOST_BUILD_CPUS=1` after an interrupted build on the earlier callback revision.
- [ ] `test:integration:scoped` initial run: 414 passed, 18 failed, 6 skipped. Sequential retry recovered 17 failures. The remaining `commerce-checkout.integration.spec.ts` assertion (`held` instead of `released` after an observer failure) reproduced using the corresponding original runtime sources on the same development database. The failed test fixture's exact temporary graph was cleaned up and checked.
- [ ] Combined lint and Studio validation: workspace ESLint passed (0 errors, 7 warnings). The module-dependency check reports five existing backend findings, with no new findings. Eleven existing duplicate documentation rules stop `studio:validate`; the same output was reproduced against the baseline. Their failures remain visible in the verification results.

## Verification on the updated main

The branch was rebased onto `7948db7c97` after the visual editor (#196, PR #553) entered `main`. The 85 conflicts were resolved with both the editor's record metadata and the new component boundaries in place. The review also examined automatically merged files.

- [x] Full frontend component audit: 12,617 source files, 2,590 registered directories, zero violations and trace candidates. Record attributes: 7,254 files, 1,239 marked elements, 1,734 admin bindings, zero violations. SDK imports: 25,686 files, zero violations. Code placement passed, 35 engineering tool tests passed, Nx graph has zero cycles and the same five inherited backend dependency findings.
- [x] TypeScript checks for Host, API and Studio passed. Production Host build passed in 3m39s, including Webpack, TypeScript and 8/8 static pages. Storybook build passed. ESLint passed on 231 overlapping source paths.
- [x] Merged editor and related targeted tests passed: 44 Host tests, 26 shared editor tests, 89 RBAC tests, 8 generator tests and 102 Studio/Framework tests. All six added Studio projections were rendered and verified against their fixture record IDs and empty states.
- [x] Chromium smoke on the exact built Host with the available development API: 24 assertions passed. RU mobile and EN desktop have a single main with the expected visual-editor page root and a Layout ID verified through the owning SDK. The missing route has its own primary landmark.
- [ ] Additional #196 DB-backed scenario re-run: the shared development database now registers an additional File `title` column introduced by parallel work. The merged branch's local API correctly refuses startup on the mismatched Consistency catalog. The already-running development API does not expose the HTTP cache preflight route required by the scenario runner. No other checkout, registration or running API was modified. Earlier full #481 browser/DB verification remains recorded above.

## Main synchronization, 22 December 2026

The branch now includes `008af45438` (the latest main at synchronization), including #365, #366, #240, dependency updates and #267. The merge resolved 119 source conflicts and six relocated research files. Scoped Admin V2 relation tables retain the CRUD behavior introduced by #365. Their standalone views keep the filtered projections and explicit component boundaries introduced by #481. The active engineering artifacts use `thoughts/shared/<category>/singlepage/`.

- [x] Frontend components: 13,143 source files and 2,670 variant directories, zero violations and trace candidates. Record attributes: 7,538 files, zero violations. Thoughts path check and backend/framework inheritance checks passed (existing pending #364 entry recorded).
- [x] Targeted suites: 24 engineering tool tests, 14 Studio tests, 13 admin relation catalog tests, 18 Host tests, 8 RBAC tests, 5 Ecommerce tests, 20 generator tests and 20 Thoughts ownership/path tests passed.
- [x] Dependencies installed from the updated lockfile with zero direct version mismatches. API and Studio TypeScript checks passed. Host production build passed in 5m13s including TypeScript and 8/8 static pages. Storybook build passed in 13.4s. All listed targeted suites were rerun with the updated dependencies.
- [ ] SDK import audit: one existing Store server SDK alias from main remains (28,514 source files checked). Nx reports four existing dependency cycles and four existing backend dependency violations.

## Notes

The main landmark improves document navigation and accessibility. Lighthouse measurements compare the actual localized pages with the original Layout tag on an otherwise identical test revision. The ten retired AI Chat product snapshot keys were recorded for the separately scoped product retirement investigation. The old Framework demonstration is removed; shared components suitable for existing pages remain available.

### Downstream migration

For projects with owned Startup Layouts, Widgets, component projections, specialized readers or saved legacy variant keys, preserve their project-specific behavior and use the owning SDK and repository tools. Move the primary page `main` into its Layout and choose an appropriate Widget section or neutral container. Check supplementary Layout compositions, explicit reader and ClientComponent inputs, own versus foreign SDK imports, effective Startup registry/type unions, record-ID row keys and per-record mutations.

Use the canonical `admin-v2-table` variant for affected read-only relations and retain project overrides where needed. Verify endpoint filters and action-specific selection. The framework preserves the earlier public `find` adapters.

Where legacy Blog/RBAC card keys still refer to the current equivalent rendering, update exact owning Widget records and preserve their identities and links. Before removing the retired `content-project-context` placement, inspect local overrides and prove that its child graph is exclusively owned by that demo. Remove only those records using owning SDK/admin operations, then use the standard dump/seed and readback. The implementation uses the connected development database and has no schema migration.

Run the structural and SDK audits, targeted unit/integration suites, Host build, and browser scenarios for the actual custom pages and administrator workflows. See the approved plan and implementation process log for named findings, verification and the known inherited failures.
