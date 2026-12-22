# Scenario suites

## Choose a project and issue

Keep each project’s API examples in its own directory. A matching issue
number in another namespace selects an independent suite. Use the
[Startup browser steps](../../../../tools/testing/authentication/README.md)
to change how Chromium reaches the same user outcome in a different interface.

```text
apps/api/specs/scenario/
  singlepagestartup/
    issue-152/
      backend-cart/scenario.spec.ts
      frontend-cart/scenario.spec.tsx
      scenario.json
      test-utils/
  startup/
    issue-152/
      cart/scenario.spec.ts
```

The test directories keep their project names. Engineering documents use
the [active Studio layer](../../../../.agents/contracts/engineering/repository-context.md#artifact-namespace)
under `thoughts/shared/<category>/singlepage/` or `thoughts/shared/<category>/startup/`.

The runner finds `scenario.spec.ts` and `scenario.spec.tsx` under the selected
issue. Existing files named `<name>.scenario.spec.ts(x)` still run. Keep shared
fixtures in the issue directory and fixtures for one scenario in its folder.

When a single module owns a scenario, put it beside the operation's `index.ts`.
Register the workspace-relative path in the owning issue's `scenario.json`.
For example, [issue 304](singlepagestartup/issue-304/scenario.json) runs the
[public file delivery scenario](../../../../libs/modules/file-storage/models/file/backend/app/api/src/lib/controller/singlepage/public-asset/scenario.spec.ts).

```json
{
  "moduleScenarios": [
    "libs/modules/file-storage/models/file/backend/app/api/src/lib/controller/singlepage/public-asset/scenario.spec.ts"
  ]
}
```

An issue can declare both `moduleScenarios` and `requiredEnv`. Only the
project and issue that list a module scenario select it. Use a distinct path
for each entry under `libs/modules/`. The runner rejects missing files,
symbolic links and empty suites before starting services.

Run a specific suite from the repository root with either command below.

```bash
npm run test:scenario:issue -- singlepagestartup 152
npm run test:scenario:issue-154
```

The wrappers `test:scenario:issue-152` and `test:scenario:issue-154` use
`SCENARIO_PROJECT_NAMESPACE`, which defaults to `singlepagestartup`.
With the example Startup directory in place, these commands run one issue
and all issues in that project, respectively.

```bash
npm run test:scenario:issue -- startup 152
SCENARIO_PROJECT_NAMESPACE=startup npm run test:scenario
```

## Prepare the account and services

Use the connected development database and Redis. To run `./up.sh` first,
set `SCENARIO_BOOTSTRAP_INFRA=1` in the shell. The runner checks the process
environment first, then `apps/api/.env` and `apps/host/.env.local`. An explicit
empty value takes precedence and fails the check for a required variable.

Every suite requires `RBAC_SECRET_KEY` for `GET /api/http-cache/clear`. The
runner waits up to five seconds for HTTP 200. Declare additional variable
names in the issue’s optional `scenario.json`. Keep values in the environment.
For example, the cart and chat suites both require these names.

```json
{
  "requiredEnv": ["RBAC_SUBJECT_IDENTITY_EMAIL", "RBAC_SUBJECT_IDENTITY_PASSWORD"]
}
```

Register a dedicated test account through the local application and verify
its email. Set the two variables to that account’s credentials. Use
`SCENARIO_ENSURE_SUBJECT=1` to check the login on the selected API before
Jest runs. This check leaves account creation and permissions to the operator.

- #152 requires an empty cart. The suite removes only a cart containing
  the product it created as its sole line.
- #154 requires an account with at most one profile and no existing chats.
  Its role needs permission to create chats, manage threads, read and send
  messages, and delete its own chats. A newly registered buyer may lack
  those permissions. Cleanup uses the IDs returned during the run.
- #160 requires only the shared key. #158, #414, #418, #448, #489 and #502
  also require `RBAC_JWT_SECRET`. #414 needs `ALLOWED_BILLING_SERVICE_PROVIDERS`.

## Start and stop the API

By default each issue gets its own Bun API on `127.0.0.1:4000`. Set
`SCENARIO_API_HOST` to a loopback address and `SCENARIO_API_PORT` to the
preferred port. If the port is occupied, the runner chooses a free one.
The runner sets `API_SERVICE_BIND_HOST` on its own Bun process and passes
the selected origin to the server and client SDKs. It waits up to 60 seconds
for that process to confirm startup. Regular API processes keep the default
Bun binding unless their operator sets `API_SERVICE_BIND_HOST`.

```bash
SCENARIO_API_PORT=4010 npm run test:scenario:issue -- singlepagestartup 160
SCENARIO_REUSE_API=1 SCENARIO_API_PORT=4010 npm run test:scenario:issue -- singlepagestartup 160
```

The second command requires an existing API on that exact port with
`MIDDLEWARE_HTTP_CACHE=true`. The runner leaves external servers running.
For #213, follow [Testing retries across API processes](../../README.md#testing-retries-across-api-processes)
to set `SCENARIO_SECOND_API_URL` and enable the optional Knowledge examples.
The [subscription case](singlepagestartup/issue-213/subscription/scenario.spec.ts)
uses both instances for the first payment and a separate renewal at a new
price. It reads purchase history as the buyer and verifies postings as the
operator before and after replay.

The default `SCENARIO_TIMEOUT_SECONDS` is 1800 per issue. A successful run
requires a Jest report with at least one passing test and process exit
within ten seconds of the report. The runner preserves Jest failures and
returns 124 for a timeout, 130 for SIGINT and 143 for SIGTERM. It allows
five seconds for its child processes to stop and two more after SIGKILL.
If a process stops before fixture cleanup, check the test account and
the run’s product or chat IDs before retrying. Keep unrelated records intact.

## Frontend scenario component wiring

Use public component entry points and the same `variant` props as the product.
Exercise real components, SDKs and API responses. A local `jest.mock` adapter
may delegate to a nested variant when its router needs the Host environment.
For #152, check the visible quantity after remount and read the API quantity
without a cache-busting parameter.
