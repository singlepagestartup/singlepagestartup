# Testing SPS behavior

Use this contract for new tests, changes to existing tests, and Code Review.
The [command reference](../../../README.md#scoped-testing-lanes) explains how
to run each suite. The [browser catalogue](../../../tools/testing/authentication/README.md)
lists the existing journeys and their data requirements.

## Start with the outcome

1. Name the actor and the capability. Check the owning README, relevant issue,
   decisions under `thoughts/shared`, existing tests and the working product.
   Describe expected behavior separately from what happened. When they differ,
   preserve the evidence and resolve the expectation before encoding it.
2. Write the end-to-end example first. Use a file-level JSDoc headed
   `BDD Suite` or `BDD Scenario`. **Given** names the actor, ownership, data and
   starting state. **When** describes an action through a real entry point.
   **Then** states the observable outcome, including what must stay unchanged.
   Give each case a behavior name. Keep the sequence and assertions readable
   together. An issue number helps locate the history.
3. For a regression, reproduce the failure on the old behavior. Show that the
   corrected behavior passes the same check. If the original state is
   unavailable, introduce a controlled wrong result at the boundary, confirm
   the failure and remove the change. Record what you could actually verify.

## Choose a boundary for each failure

| Boundary          | What the example proves                                                                                                                                                                                |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Browser           | A visitor can complete a journey in the real Host. Drive visible controls and inspect what the person sees or downloads. Reload or use a second browser context when persistence or isolation matters. |
| Public API or CLI | A consumer receives the correct status, data, files or exit code. Check saved effects through a fresh read. Use the supported client, command or transport.                                            |
| Integration       | A particular dependency can break the journey. Exercise it directly, for example a transaction rollback, parallel payment, query-cache invalidation or a grant change.                                 |
| Unit              | A deterministic rule can fail independently. Cover meaningful inputs quickly, including precision, invalid states and permission boundaries. Keep servers and persistent data out of this lane.        |

Work down from the journey. A CLI-only change can start at the CLI. Keep
each lower-level case for the distinct failure it detects or the combinations
it can check quickly. Use the real variant through its public entry point and
real SDK calls for the behavior being tested. Import frontend components from their public
package and select the variant through props. Keep any adapter for nested
routing in the test. Avoid deep imports into the component implementation
and substitute screens that imitate the real UI. A controlled clock, inbox or
external provider can supply a precondition or refusal. State exactly which
boundary was simulated. Never let a double generate the expected result for
the operation under test.

For a client SDK or component integration, keep the production SDK, provider
and cache connected. If the test controls HTTP, install the handler before
mounting, match the public origin and the caller's permissions, and reject
unexpected requests. Hold a save response to test a second edit or a change
of account. Reopen the view to check the saved value after success or refusal.
Keep existing readers mounted when testing whether an update reaches them.
For a live feed, pause the response long enough to inspect the previous
items. After the update, compare the complete list, including duplicates.
If the Host has no visible screen for a public component, a small project
consumer in Chromium can exercise it. Report this as component integration
and name the controlled transports. It leaves the deployed journey unverified.

For a generator, run a consumer of the generated project. Exercise a second
generation with a project-owned change, then remove the generated feature
and verify that an unrelated feature still works. Check a public type with a
compiled consumer when the contract includes TypeScript support.

Prefer received requests at the service boundary, returned data, persisted
balances, files and visible actions. Avoid assertions on source text, import
names, component state, CSS classes, mock call order or generated SQL. A
security-specific unit check of an internal constraint must identify the
risk it prevents and why a public denial alone cannot expose it.

## Subject action permissions

For [independently grantable actions](backend-code-style.md#one-action-one-route-one-permission),
exercise the mounted API with a non-root session. Keep ownership fixed and
grant only one of two actions in the fixture. Verify its result and the
other action's 403 before the handler runs. A role-less Permission is public,
so keep a restricted action linked to a role the caller lacks. Repeat with
the route granted and a child of a different parent. After a denial, read
back the records to confirm that nothing changed.

For multi-step writes, revoke access between preparation and confirmation.
Verify that confirmation and replay respect the new access. For a route
migration, check that the old request cannot perform the operation. Exercise
one Startup override through the public entrypoint and verify that another
action still uses the inherited behavior.

For [store management](backend-code-style.md#ownership-and-purchased-access),
give two signed-in Subjects an `owner` link to one store. Exercise the same
child without assigning a role to either owner. Change one link, remove the
last owner and assign a successor. Check who can read and write after each
change, including the original creator. Verify IDs, balances and history
survive. Reject a child of another store. Verify that a sender can fund a
different store without reading the recipient's accounts. For purchased
access, test reading and editing separately.

Warm a protected read in two browser sessions using the standard cache.
After revocation and revalidation, verify that the affected section shows
the API error, clears the denied data and keeps unrelated navigation and
successful reads available. Verify access again after reassignment.

### Management by relationship, reading by audience

For [audience and relationship checks](backend-code-style.md#management-by-relationship-reading-by-audience)
exercise the guest, a reader with a product role, the current manager and
a former manager. A single actor can hold two independent rights. Remove
one and prove the other still works. Test direct GETs on a placement and
its target, then a write as a reader. Verify the public response stays
cacheable and excludes protected fields. For a paid service, follow the
order through a real thread and artifact. Swap IDs with another order and
check both the response and persisted effects. Include an authorized
message, stage transition and download so an unconditional denial fails.

## Organize and extend a scenario

- Keep one scenario per independent outcome, with a stable capability name.
  Parameterize equivalent inputs. Put reusable actions beside the owner
  of that action. Separate identities, page actions and readers from the
  assertions. Follow the [operation folder layout](code-placement.md#operations-and-their-tests).
  Use `unit.spec.ts` for isolated examples, `integration.spec.ts` for a real
  dependency and `scenario.spec.ts` for an API journey. Register a module
  scenario in the owning issue's `scenario.json` under `moduleScenarios`.
  After a move, compare Jest's `--listTests` output for all affected suites
  and run the project and issue that own the scenario.
- For a browser journey, Singlepage supplies baseline steps. Startup replaces
  only the differing operations or input selection through the versioned
  registry. An omitted operation inherits. Unknown names, incompatible
  versions and failed steps must be visible. Never retry a failed override
  through the default UI.
- Keep each step's inputs and result compatible with existing overrides.
  If a new journey needs a preview as well as a downloaded file, give it
  its own reader. A project that already supplies a download must be able
  to inherit the new reader without changing its existing step.
- Give readers only the context they need to observe the result. Shared tests
  own the expected values, comparison and compulsory checkpoints. Changing a
  URL, language, selector or checkout layout must preserve amounts, ownership,
  access and version checks. Verify the default path, the project path and
  restoration after removing the override. An unavailable capability must be
  reported with its reason and cannot count as a pass.
- Keep additional project cases under their project namespace. An API test
  in `startup/issue-152` and one in `singlepagestartup/issue-152` are separate
  suites. Verify the selected files through the public runner.

## Exercise relevant edges

Choose edges that can change the outcome. For ownership, try the same read as
the owner, a guest and another signed-in user. Check the response body and
file metadata as well as UI visibility. For money, compare the ledger and
balance before and after refusal, retry or competing requests. Verify which
version the buyer receives. For a remote dependency, check the visible refusal,
local effects and recovery.

When access changes, reuse the same resource URL through denial, grant and
revocation. Check the original bytes while allowed and verify that a direct
read after revocation reveals neither content nor private metadata. For
expiry, say which action enforces it. Check just before the deadline and
at the deadline, keeping the same buyer and resource.

For competing payment confirmations, read the unpaid state first. Send
both requests before awaiting either one. Wait for both to settle before
cleanup. Read the buyer's order and the actual postings from both instances
after confirmation and after replay. A first payment proves activation.
To prove renewal, check the next paid order against the previous deadline.

For example, a buyer reviews a PDF priced at 5 RUB with 10 RUB available.
The employee replaces it before confirmation. The old confirmation must fail
without a charge or original. After fresh consent, the balance is 5 RUB, the
statement shows one debit and the buyer receives one receipt and the revised
original. A retry of the same publication must leave valid terms usable.

## Isolate, verify and review

Use the [connected development database](repository-context.md#connected-development-database).
Create attributable fixtures and independent sessions. Roll back transactions
where possible. Otherwise remove only the run's records in failure-safe cleanup
and verify their absence. Document any explicitly retained settlement history.
Do not reset unrelated carts, flush shared caches between observations or reuse
a listening service merely because the port responds. Validate prerequisites
before starting services. Bound waits and stop only processes the run owns.
Keep credentials out of evidence.

For an incident reported by another installation, check that the local
data reproduces the relevant page, permissions or balance. Record which
conditions match before attributing a missing page or a denied request to
the framework. For streamed HTML, compare the canonical URL and visible
content. Delivery order can vary between identical renders.

When a test launches a process, check the launch error, timeout, signal and
exit status before accepting its output. A child can print a result and then
hang on an open connection. Close its own database and Redis connections even
on failure. Report values read during the scenario, such as the paid invoice
and remaining stock. A fixed success flag cannot prove that the payment ran.

When consolidating tests, map each original outcome to its surviving case.
Preserve separate transports, principals, race conditions and failure modes.
Delete a check only when its guarantee is covered elsewhere or no longer
applies. Give the reason and the surviving test path. Parallel agents must
coordinate ownership of shared files and use the same contract.

The [test audit for #240](https://github.com/singlepagestartup/singlepagestartup/blob/b2330c3c3ead401ff6edec0d31093712d3dcf5bd/thoughts/shared/research/singlepage/ISSUE-240-test-audit.md)
maps the original cases to proposed replacements. Check the current assertions
and run the replacement before relying on that mapping to remove a case.

Run the affected cases and containing suites. Verify the expected files were
selected. Report the scenario, command, result, failing or skipped cases,
environment, substitutions and remaining gaps. Empty selections, stale results
and setup failures provide no evidence of a pass. Reviewers use the same
[acceptance checks](../../workflows/engineering/review_pr.md#test-behavior-and-inheritance).
