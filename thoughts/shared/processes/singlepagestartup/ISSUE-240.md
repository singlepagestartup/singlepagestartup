---
issue_number: 240
issue_title: "Fix scoped test lanes: scenario specs in the unit lane, unwired shared backend specs, env-dependent MCP test, scenario runner leaks"
repository: singlepagestartup
created_at: 2026-09-18T00:20:00Z
last_updated: 2026-12-22T00:28:25Z
status: complete
current_phase: complete
---

# Process Log: ISSUE-240 - Fix scoped test lanes: scenario specs in the unit lane, unwired shared backend specs, env-dependent MCP test, scenario runner leaks

## Purpose

Tracks cross-phase execution notes, incidents, reusable fixes, and workflow learnings.

## Phase Status

- Create: completed
- Research: completed
- Plan: completed
- Implement: completed
- Current phase: complete
- Next step: code review / merge

## Phase Notes

### Create

- Summary: Created issue #240 from a quality audit that ran every scoped test lane from a clean worktree of `main` (`29370bcbf8`), added it to Project #2, and moved it through Triage to Research Needed.
- Outputs: `thoughts/shared/tickets/singlepagestartup/ISSUE-240.md`, `thoughts/shared/processes/singlepagestartup/ISSUE-240.md`, https://github.com/singlepagestartup/singlepagestartup/issues/240.
- Notes: Evidence was collected by running `nx run-many --target=jest:test` per project group, `@sps/backend-utils:test`, direct `jest -c` runs for orphaned configs, and `tools/testing/test-scenario-issue.sh` for issues 160, 152 and 154 with an isolated API on port 4010. Companion issue: #241.

### Research

- Summary: At `1a3b0c5a60`, API unit discovery excludes scenarios and the MCP upload test uses the configured URL. The scoped list omits 144 of 843 Jest files. Direct runs of the omitted files passed 1,626 tests with one explicit skip. The single-file command still fails. The scenario script selects an API before checking credentials and lacks a deadline for Jest and shutdown.
- Outputs: [Research](../../research/singlepagestartup/ISSUE-240.md) and [GitHub summary](https://github.com/singlepagestartup/singlepagestartup/issues/240#issuecomment-7874322240). GitHub Project status verified as Research in Review.
- Notes: #241 restored 422 and renamed the target. An isolated shell probe with substitute processes confirmed the exit code and port ownership. The historical live API hang and the complete clean-environment run remain unverified.

### Plan

- Summary: The first plan would have enabled every missed suite at once. The reviewer asked for a behavioral audit of all tests before expanding the scoped command. The revision starts with the shopper's cart and order access. Startup can supply its own actions and data while the shared scenario checks the outcome. The remaining phases cover isolation, reliable shutdown, Nx selection and the single-file command.
- Outputs: [Revised plan](../../plans/singlepagestartup/ISSUE-240.md), [behavior audit](../../research/singlepagestartup/ISSUE-240-test-audit.md), [decisions by test location](../../research/singlepagestartup/ISSUE-240-test-audit.tsv) and the [superseded first summary](https://github.com/singlepagestartup/singlepagestartup/issues/240#issuecomment-7874685937).
- Notes: The reviewer accepted the research and requested changes to the first plan. The project moved back to Plan in Progress during revision. All 1,061 files were reviewed. Completed reports for 945 files contain 7,653 passes, 12 failures and two skips. Two type contracts and the two-stage PDF check were verified separately. One hundred files were collected without execution and 12 received source review only. The audit records missing local evidence and project-specific assumptions. The implementation scope is recorded below.
- Verification: Reviewed the five issue documents against the ticket and the current test inventory. Checked metadata, local links, line references, one decision per test location and agreement with test reports. Excluded other issues' workspace documents and local diagnostics from this commit. No application or test code changed.

### Implement

- Summary: Validated scoped test selection and single-file runs, isolated API scenarios and added shared Chromium checks with Startup steps. Covered revised payment consent, delivery, private files, cart persistence, account isolation and administration. The [audit reconciliation](../../handoffs/singlepagestartup/ISSUE-240-progress.md#сверка-с-исходным-аудитом) separates retained tests from replaced cases and recommendations.
- Verification: Both final Nx runs passed. Unit covered 7,167 cases plus 30 tool checks. Integration covered 578 cases. Chromium covered 29 distinct journeys in the final series, including a separate repeat of the timed-out cart removal. Both default and Startup steps caught a changed quantity and disclosure of a paid order. VS Code selected the same MCP and Startup files as the shell.
- Outputs: [PR #572](https://github.com/singlepagestartup/singlepagestartup/pull/572), [description](../../prs/572_description.md), [implementation evidence](../../handoffs/singlepagestartup/ISSUE-240-progress.md).
- Notes: The existing global SDK import and dependency findings remain. The M2Commerce test stopped at checkout. Live model checks used designated test credentials. The owner authorizes routine calls through the configured test OpenAI account within its limits.

## Incident Log

> Record only substantive incidents: debugging sessions, wrong assumptions, tool friction, helper failures, workflow gaps, or repeated recoveries.

<!-- incident-count: 30 -->

### Incident 1 — Project item was not immediately visible to the status helper

- **Phase**: Create
- **Occurrences**: 1
- **Symptom**: `create_issue_with_project.sh` created the issue and added it to Project #2, but its immediate Triage update failed with `Issue #240 ... not found in GitHub Project #2`.
- **Root Cause**: GitHub Project item visibility lagged behind the successful add operation (same behavior recorded for #224 and #226).
- **Fix**: Waited five seconds and reran `update_issue_status.sh` for Triage and Research Needed; `get_issue_status.sh` then returned Research Needed.
- **Preventive Action**: Keep the bounded retry; do not recreate the issue.
- **References**: `.claude/helpers/create_issue_with_project.sh`, `.claude/helpers/update_issue_status.sh`.

### Incident 2 — Unit lane failures were caused by a foreign API on port 4000

- **Phase**: Create
- **Occurrences**: 1
- **Symptom**: `api:jest:test` reported `Expected: 4, Received: 8` and `Permission error` responses instead of connection errors.
- **Root Cause**: The scenario specs picked up by the unit lane talked to an unrelated project's API that happened to listen on `localhost:4000` on the audit machine.
- **Fix**: Identified the process owner with `lsof` and re-ran the scenarios through the runner with `SCENARIO_REUSE_API=0 SCENARIO_API_PORT=4010`.
- **Preventive Action**: Before trusting a scenario or unit result that depends on `API_SERVICE_URL`, confirm which checkout owns the listening process.
- **References**: `tools/testing/test-scenario-issue.sh`, `apps/api/jest.config.ts`.

### Incident 3 — The historical single-file workaround selects the entire project

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: The root command fails on `@sps/source`. The project-qualified `--testFile=apps/mcp/actions.spec.ts` returns 0 but selects all 15 MCP files.
- **Root Cause**: Nx resolves the implicit project from the current directory. Since `682f1c222a`, the target forwards arguments directly to Jest through `nx:run-commands`.
- **Fix**: Verified that `npx nx run mcp:jest:test --runTestsByPath apps/mcp/actions.spec.ts --listTests --output-style=static` selects only the requested file. The npm command remains unchanged.
- **Preventive Action**: Check the selected paths before relying on a successful exit code.
- **References**: `package.json:30`, `nx.json:69-84`, `.vscode/tasks.json:5-12`, handoffs for #175 and #185.

### Incident 4 — Memory pressure interrupted the parallel run

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: The parallel scoped run slowed under memory pressure and was interrupted with code 130 after 142 suites passed.
- **Root Cause**: The command allowed three simultaneous Jest projects with two workers each on an already busy machine. The contribution of each process was not measured.
- **Fix**: Counted the files from the live Nx graph and Jest discovery. Ran the omitted suites one project at a time with `--runInBand`. Repeated API unit tests separately with the MCP env file hidden.
- **Preventive Action**: Keep discovery results, partial runs and completed test counts separate. Use the existing project directory and avoid overlapping resource-intensive runs.
- **References**: `package.json:33`, `nx.json:79`, [verification results](../../research/singlepagestartup/ISSUE-240.md#проверки-и-ограничения).

### Incident 5 — Nx printed a warning before the task graph

- **Phase**: Plan
- **Occurrences**: 1
- **Symptom**: Parsing the output of `nx run-many --target=jest:test --graph=stdout` as JSON failed.
- **Root Cause**: Nx printed a warning about the Knowledge project input on the same stream before the JSON.
- **Fix**: Used the public Nx project graph API and verified task counts with `--graph=<file.json>`. Without a project list, Nx selected 34 unit tasks and 16 integration tasks. Removed the temporary files.
- **Preventive Action**: Read project metadata through `@nx/devkit`. Use a separate graph file for command-line comparisons.
- **References**: `libs/modules/knowledge/project.json:13`, `tools/agents/module-dependencies.mjs:563-567`.

### Incident 6 — Test discovery was mistaken for a behavior audit

- **Phase**: Plan
- **Occurrences**: 1
- **Symptom**: The proposed change treated a passing test in an omitted project as evidence that the test should be enabled unchanged.
- **Root Cause**: The first plan measured project coverage without verifying what the tests could detect in a different Startup implementation.
- **Fix**: Compared each case with current code and product discussions. Included the new MCP test, the two additional Social files and all non-Jest test files.
- **Preventive Action**: Start with the outcome, retain unique failure cases and verify replacements against deliberately wrong results.
- **References**: [Behavior audit](../../research/singlepagestartup/ISSUE-240-test-audit.md).

### Incident 7 — Project status helper failed during a rate limit

- **Phase**: Plan
- **Occurrences**: 1
- **Symptom**: The helper reported an unknown owner type when moving the issue back to Plan in Progress.
- **Root Cause**: The GraphQL budget was exhausted during the owner lookup.
- **Fix**: Checked the reset time, retried after the reset and confirmed the project status.
- **Preventive Action**: Inspect the API response before changing repository configuration.
- **References**: `.claude/helpers/update_issue_status.sh`, `.claude/helpers/get_issue_status.sh`.

### Incident 8 — One RBAC process ran out of heap

- **Phase**: Plan
- **Occurrences**: 1
- **Symptom**: A single in-band run stopped after 251 seconds with code 134. Stripe and cart persistence had already failed.
- **Root Cause**: V8 reached its heap limit. The source of retained memory was not established.
- **Fix**: Accounted for all 359 files in 11 independent runs. The cart test passed alone. Stripe still rejected an additional client option while the expected idempotency key matched.
- **Preventive Action**: Check full selection, memory and repeatability before switching the shared command. Test the billing outcome and control the timing of cart saves.
- **References**: [Audit measurements](../../research/singlepagestartup/ISSUE-240-test-audit.md#время-память-и-завершение).

### Incident 9 — Scenario collection kept Redis reconnection timers alive

- **Phase**: Plan
- **Occurrences**: 1
- **Symptom**: Jest wrote the collection report but did not exit with networking disabled.
- **Root Cause**: In collection mode, #280 and #502 each left an ioredis reconnect timer active. Collection does not run cleanup hooks. The original issue with a live API remains unconfirmed.
- **Fix**: Isolated each file, verified that the other 28 exited together and stopped only the diagnostic processes.
- **Preventive Action**: Delay connection setup until execution. Check discovery, setup failure and normal shutdown separately.
- **References**: `issue-280/registration.scenario.spec.ts:22-24`, `issue-502/backend-publications.scenario.spec.ts:41-43`.

### Incident 10 — Cold browser run had inconsistent results

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: The original suite passed one of four cases. Two actions timed out, registration returned 500 and the API also reported 503 responses.
- **Root Cause**: Redis requests exceeded the 250 ms budget during cold compilation. The evidence does not tie every failure to Redis. An exploratory browser shared that first server.
- **Fix**: Ran one browser command at a time with a 2 s Redis timeout and three threads each for Tokio and Rayon. Left application defaults unchanged.
- **Preventive Action**: Measure cold and warm runs separately and keep the original failure visible.
- **References**: `tools/testing/browser-servers.ts`, `tools/testing/authentication/session.mjs`.

### Incident 11 — A downloaded PNG appeared empty

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: The download response returned zero bytes to the Playwright response reader.
- **Root Cause**: Under this Bun and Chromium driver combination, the download and response body readers gave different results even for a known PNG.
- **Fix**: Checked status and media type on the response. Opened the saved receipt in Chromium and compared the saved attachment byte for byte with the upload.
- **Preventive Action**: Verify the file that the visitor actually receives.
- **References**: `tools/testing/authentication/orders.mjs`, `tools/testing/authentication/publications.browser.spec.mjs`.

### Incident 12 — Private files had two denial responses

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: The first publication test expected 404 for a guest and received 401.
- **Root Cause**: The file endpoint distinguishes an unauthenticated visitor from another signed-in reader.
- **Fix**: Checked the same URL with the same visitor before and after registration. Require an empty body and no download filename in both cases.
- **Preventive Action**: Distinguish the roles and keep a positive owner download in the same journey.
- **References**: `apps/api/specs/scenario/singlepagestartup/issue-502/backend-publications.scenario.spec.ts`, `tools/testing/authentication/publications.browser.spec.mjs`.

### Incident 13 — Subscription checkout left the product page

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: The browser waited for a payment confirmation in the cart after a successful subscription checkout.
- **Root Cause**: The demo subscription redirects to the home page. The deposit offers an order link in the cart.
- **Fix**: Opened the order history after the redirect and checked the unique buyer comment, paid status and amount.
- **Preventive Action**: Verify fulfilment on the buyer’s order and the actual content after cancellation.
- **References**: `tools/testing/authentication/singlepage/steps.mjs`.

### Incident 14 — An old AI Chat page lacked a project chooser

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Visitors saw a footer and information about materials at /ru/ai-chat/projects.
- **Root Cause**: The local page still targets the old project creation widget. The component was retired in a956bca8f7 (#442).
- **Fix**: Kept the old page out of the acceptance criteria. Used the live navigation and the Social chat page to identify the current routes.
- **Preventive Action**: Check the installed content and migration instructions before adopting a historical journey.
- **References**: `tools/runtime/README.md`, `libs/modules/rbac/models/widget/frontend/component/src/lib/singlepage/variants.ts`.

### Incident 15 — A subscription amount appeared before its currency

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: The reader first saw 12,5 in the price field. The initial assertion expected 12,5 V.
- **Root Cause**: The control can be visible while the currency is still loading.
- **Fix**: Wait for a price with a currency symbol, then compare the entire amount with the offer. Keep the currency selector and both cart totals in the comparison.
- **Preventive Action**: Use the final visible quote as the readiness signal. A wrong or absent currency must still fail.
- **References**: `tools/testing/authentication/singlepage/steps.mjs`.

### Incident 16 — Waiting for a second media request timed out

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: The author’s file check timed out waiting for a GET after the article heading appeared.
- **Root Cause**: An image preview can load before the download action. Waiting for another response after that point depends on the timing of the preview.
- **Fix**: Read the download URL directly from Chromium and use the exact same URL in the other browser. Keep the file name and full byte comparison.
- **Preventive Action**: Check a download through the saved file. Avoid requiring a particular request count for preview and download.
- **References**: `tools/testing/authentication/publications.browser.spec.mjs`.

### Incident 17 — The store consultant returned 404

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: A new visitor opened the consultant from the services catalogue and saw an error with a retry button.
- **Root Cause**: The primary store had no consultation link and lacked work_request_reserve_usd. An unlinked legacy funnel had neither a suitable worker nor a chat stage.
- **Fix**: Created a separate employee, a one-stage consultation and the reserve in the worktree database through the store services. The same browser action received a greeting and the service offer.
- **Preventive Action**: Check both the store link and the work funding requirements. Configure the local store through its owner and leave unrelated funnels intact.
- **References**: `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/customer-work/index.ts:636-658`, `libs/modules/ecommerce/relations/stores-to-products/backend/app/api/src/lib/service/singlepage/quote/index.ts:91-118`.

### Incident 18 — Opening the consultant could time out

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: One probe clicked the button immediately after a reload and the panel stayed closed. A second run timed out waiting for the other visitor’s conversation.
- **Root Cause**: The probe could act before browser session initialization. The cause of the second timeout remains uncertain.
- **Fix**: Wait for the session after reload and for the catalogue route when navigating. Finish the first visitor’s session before opening a clean browser context. Verify the offer after reload and its absence for the second visitor.
- **Preventive Action**: Keep the initial failure visible alongside repeated results. A timeout alone does not establish a product defect.
- **References**: `tools/testing/authentication/consultant.browser.spec.mjs`.

### Incident 19 — The demo bank could quote an exchange but could not settle it

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: The owner had 500 RUB, saw a quote of 300 RUB for 3 USD and received an insufficient funds message after confirming. Neither balance changed.
- **Root Cause**: The bank had zero USD available for settlement. The customer was able to cover the full debit.
- **Fix**: Used the existing billing service to add 12 USD of test liquidity to the demo bank in the isolated development database. Chromium verified the exchange, the owner's remaining 150 RUB and 0.50 USD and the store's 50 RUB and 2.50 USD after both transfers.
- **Preventive Action**: Check both sides of the exchange. Keep bank funding separate from the UI steps under test.
- **References**: `tools/testing/store-funding/steps.mjs`, `apps/api/specs/scenario/singlepagestartup/youtube-cover/test-utils/finance.ts`.

### Incident 20 — A verified repository lookup did not produce an invoice

- **Phase**: Implement
- **Symptom**: A two-stage employee reported a missing tool on entry. Once a customer asked a question, MCP read the public module directory under the sender's session. The employee reported 15 modules but did not attach a PDF or issue an invoice.
- **Evidence**: The order remained unpaid. Follow-up requests in that order also produced chat replies. Reading public sources, producing a file and releasing it after payment are distinct actions.
- **Change**: Separated the initial question, the order for the file and delivery into three stages. A new customer must verify the public count and source before ordering the PDF. An old order keeps its original workflow.
- **References**: `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/customer-work/utils.ts`, `tools/testing/store-employee/scenario.mjs`.

### Incident 21 — The paid file arrived before the employee acknowledged delivery

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: The buyer could download the original and the store received 5 RUB. When asked for the list in chat, the employee still described the order as preparing the file.
- **Evidence**: The PDF and a later text reply contained the 15 directory names returned by GitHub. On entry into a new stage the employee could not call the browser tool. A fresh customer question enabled a new authenticated read.
- **Change**: Ask the customer to choose a layout before making the file. Verify the paid download independently of the follow-up question. Record the mismatch between delivery and the reply as an open observation.
- **References**: `tools/testing/store-service/order.mjs`, `tools/testing/store-service/repository-browser.mjs`, `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/customer-work/index.ts`.

### Incident 22 — The employee acknowledged the PDF layout without delivering a draft

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: The employee reported the directory count and acknowledged the layout. No draft or invoice arrived within 150 seconds.
- **Evidence**: The customer confirmed delivery and explicitly requested the file and invoice. Both arrived in the same order while the wallet still held 4.99 RUB. The insufficient balance warning appeared when the buyer selected the wallet.
- **Change**: Make the buyer's request for the file explicit when choosing the layout. The test still requires an actual preview and an invoice before checking the wallet. Other phrasings remain unverified.
- **References**: `tools/testing/store-service/order.mjs`, `tools/testing/store-service/boundaries.browser.spec.mjs`.

### Incident 23 — Replacing a preview at the same price blocks the next confirmation

- **Phase** Implement
- **Observed** Chromium opened terms for the first PDF. The employee published a different preview for the same 5 RUB. The API rejected the original confirmation with HTTP 409. The customer retained 10 RUB and could not read the original. Requesting fresh terms also returned HTTP 409.
- **Cause** Wallet checkout tried to reuse the pending confirmation for the previous file. The version check correctly rejected payment but also blocked preparation of new terms.
- **Resolution** Publishing a replacement under the order lock cancels the pending wallet attempt and keeps the invoice and its price. Retrying the same publication leaves the current terms valid. The payment handler still checks the file version.
- **Verification** The new integration case failed on the original service at `verifyDraftInvoice` and passed with the fix. In Chromium, the old confirmation returned HTTP 409. Fresh consent produced one 5 RUB debit and one receipt. The downloaded original carried the marker from the revised preview.
- **References** [Order work](../../../../libs/modules/ecommerce/models/order/backend/app/api/src/lib/service/singlepage/work/index.ts), [settlement test](../../../../libs/modules/ecommerce/relations/stores-to-products/backend/app/api/src/lib/service/singlepage/bank/settlement.integration.spec.ts), [browser scenarios](../../../../tools/testing/store-service/boundaries.browser.spec.mjs).

### Incident 24 — The checkout test expected a reservation to expire before a retry

- **Phase** Implement
- **Observed** The original integration test failed after a notification error. It expected a failed intent and available stock. The recovery rules in #213 preserve an unsent intent and its reservation. The unchanged test failed against the same application.
- **Change** The integration test checks the retry with the same operation. The first attempt issues no invoice. The retry uses the original payment and reservation, issues one invoice and reduces available stock from 13 to 11. The two-server scenario covers a simultaneous attempt to create another cart.
- **References** `apps/api/specs/integration/commerce-checkout.integration.spec.ts`, `apps/api/specs/scenario/singlepagestartup/issue-213/checkout.scenario.spec.ts`.

### Incident 25 — An API scenario could provision an administrator

- **Observed** After #549 the account setup command reconciles administrator privileges. Calling it while preparing an ordinary buyer would change the permissions under test.
- **Change** The scenario runner now checks the existing login on its selected API. Missing settings stop the run before the first API call. A test account needs its own grants for chat actions.
- **Evidence** A new buyer received HTTP 403 for chat creation. The #154 scenarios passed after the required permissions were scoped to that temporary buyer. Cleanup removed the grants and account.

### Incident 26 — Two authorization suites loaded Agent through the middleware entry point

- **Observed** Two RBAC suites composed API routes with global middleware. Importing the complete middleware package introduced a path to Agent and required the Bun adapter updated in #549.
- **Change** The API owns [execution assignment access](../../../../apps/api/specs/singlepage/execution-transaction-access.spec.ts) and [publication access](../../../../apps/api/specs/integration/publication-access.integration.spec.ts). Both still exercise the real authorization middleware and isolate the WebSocket adapter in Jest.
- **Evidence** The API unit suite includes the administrative read and write denials. All four publication access checks passed against the development database after the move.

### Incident 27 — A project returns directly to checkout

- **Observed** The second storefront directs a guest to sign-in and returns the buyer to a course checkout. There is no cart dialog at this point.
- **Change** [Shared checkout checks](../../../../tools/testing/authentication/checkout.mjs) compare the selected title, currency and total before and after reload. The project supplies sign-in, navigation and reading steps.
- **Evidence** The test passed twice for 990 RUB. A controlled expectation of 991 RUB failed on the total. Registration with an email code, wallet funding and receipt access have separate SPS coverage.

### Incident 28 — Development access fixtures no longer represented the intended visitor

- **Observed** Changes to template permissions and membership checks caused three integration failures. A test made a Widget public, a Knowledge reader had no account and a Telegram participant had no chat grant.
- **Change** Used separate disposable roles, a second persisted subject and the scoped Telegram grant. Kept negative checks for each unauthorized visitor.
- **Evidence** All three cases passed separately and in the full 578-case integration run.

### Incident 29 — Browser navigation under load

- **Occurrences**: 2
- **Stage**: Browser verification after the Startup merge
- **Symptom**: The administration overview timed out while Jest was active. A later cart reload reached the correct URL but missed the 45 second navigation deadline while TypeScript was checking the workspace.
- **Root Cause**: Both failures coincided with heavy local jobs. A timing correlation alone cannot establish the cause.
- **Fix**: Repeated each check with the same assertions and timeout. The full administration suite passed. The isolated cart removal check passed in 11.2 seconds.
- **Reusable Pattern**: Run resource-intensive checks separately from Chromium when diagnosing timeouts. Preserve the first failure and report exactly which tests ran again.
- **References**: `tools/testing/administration/overview.mjs`, `tools/testing/authentication/authentication.browser.spec.mjs`.

### Incident 30 — A successful process can conceal an incomplete test run

- **Occurrences**: 3
- **Stage**: Scenario, project and single-file selection
- **Symptom**: A project filter selected nothing, an issue report omitted a requested file and a wrapper hid a failing test. All three commands returned zero.
- **Root Cause**: The outer process status did not establish the selected projects, files or tests that passed.
- **Fix**: Check the filter against Nx targets and validate Jest success and the reported paths against the selection. Keep intentionally empty configurations valid.
- **Reusable Pattern**: Exercise each command with a failing child and an incomplete selection. Check the caller's exit status.
- **References**: `tools/testing/test-scoped.mjs`, `tools/testing/test-file.mjs`, `tools/testing/scenario-runner.mjs`.

## Reusable Learnings

- Compare the paths selected by Nx with independent Jest discovery. A project count alone cannot show duplicate or misplaced files.
- Keep the API's scenario and integration directories outside the unit lane. Register a project's Jest target beside its configuration. An absent target must be reported before the first test runs.
