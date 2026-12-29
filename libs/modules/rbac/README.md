# RBAC Module

## 1. Purpose of the Module

The RBAC module defines authentication subjects, identities, roles, permissions, and their relations. It is responsible for user access control and authentication flows across the platform.

### It solves the following tasks:

- Stores identities and authentication credentials.
- Defines permissions and role assignments.
- Connects subjects to roles, identities, and actions.
- Exposes UI variants for authentication and authorization flows.
- Supports OAuth authentication/link flows (Google) with safe one-time exchange via action records.

### Typical use cases:

- User login and registration flows.
- Assigning roles and permissions.
- Guarding access to resources.
- Linking subjects to application-specific data.

### Paid service example

Apply [Management by relationship, reading by audience](../../../.agents/contracts/engineering/backend-code-style.md#management-by-relationship-reading-by-audience)
to each step of a paid service. Suppose a store sells a report. A buyer asks
a question, an assigned agent produces the report, and the buyer downloads it.

1. **Browse.** The product page reads the published Product, offer, prices
   and their links through their own SDKs. Give guests the intended GETs
   and keep the normal cache. The page can reuse the same introduction for
   two visitors. Order status, private messages and files stay out of it.
2. **Configure the service.** A store owner edits the funnel and its stages
   through Subject. Check the active owner link for that store,
   then the store's funnel and the stage inside it. Saving a stage and
   moving it have separate Permissions. A stage ID from another funnel
   must fail even when the caller manages both stores.
3. **Order.** Checkout associates the buyer with the order and the actual
   offer with the work. Resolve the corresponding task and conversation
   through the stored links. A retry must reuse the work already started.
   A purchase may separately grant a product role for subscriber material.
   That role cannot edit the process or read another order.
4. **Read and reply.** The order conversation belongs to a particular task
   and thread. Establish the active buyer, authorized staff member or
   assigned worker before reading its messages. For a reply, also verify
   the sending profile and the thread under the chat. A participant who
   can read a colleague's message cannot rewrite it. Workflow membership,
   stage history and task settings remain under the workflow's control.
5. **Execute.** Resolve the current task stage, assignment and execution
   before accepting an agent response or advancing work. A worker can use
   the attachments authorized for that step. A credential for the worker
   alone does not select an arbitrary order. Recheck mutable assignments
   on completion and replay. Preserve the existing payment and retry rules.
6. **Deliver.** The buyer requests
   `GET /api/rbac/subjects/:id/ecommerce-module/orders/:orderId/work/artifacts/:artifactId`.
   Check the order, task and delivered artifact and use the protected file
   response. Apply the same boundary to HEAD. A different buyer, an ID
   from a different order or a file from a private draft must fail. A
   separate knowledge import needs its own authorization.

Use these routes under `/api/rbac/subjects/:id`. Each row describes
the decision made after the method and path pass the Permission check.

| Operation                      | Method and path                                                                                                        | Evidence required                                                                                            |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Add a stage                    | `POST /ecommerce-module/stores/:storeId/crm-module/funnels/:funnelId/stages`                                           | Current store owner and a funnel of that store                                                               |
| Edit, move or remove the stage | `PATCH …/stages/:stageId`, `PATCH …/stages/:stageId/position`, `DELETE …/stages/:stageId`                              | Stage belongs to that funnel, revision is current, affected tasks have a valid destination when required     |
| Open an order discussion       | `GET /stores/:storeId/customer-work/orders/:orderId/discussion`                                                        | Buyer, store and order match the linked work                                                                 |
| Read and reply as the buyer    | `GET /stores/:storeId/customer-work/tasks/:taskId`, `POST …/tasks/:taskId/messages`                                    | Buyer owns this task and can use this thread. The server resolves the sender                                 |
| Respond as a participant       | `POST /social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/threads/:socialModuleThreadId/messages` | Active personal identity, chat membership, matching thread and the work-specific rules for this conversation |
| Fulfill an order               | `POST /ecommerce-module/stores/:storeId/orders/:orderId/crm-module/tasks/:taskId/fulfillment`                          | Store authority, linked order and task, current work state                                                   |
| Download a result              | `GET` or `HEAD /ecommerce-module/orders/:orderId/work/artifacts/:artifactId`                                           | Buyer, order, task and delivered file all match                                                              |

In review, use two paid orders for one offer. Try the second order's
thread and artifact with the first buyer. Remove one employee's assignment.
Confirm the intended buyer can still reply and download their own report.
After revalidation, the public product page must remain usable without
login, and the removed employee must lose the affected private view.

See [Subject authorization](models/subject/README.md#authorization-layering),
[order attachments](models/subject/README.md#attachments-in-customer-conversations)
and [Permission resolution](models/permission/README.md#role-less-permissions).

### Authorization layering:

Follow [One action, one route, one Permission](../../../.agents/contracts/engineering/backend-code-style.md#one-action-one-route-one-permission)
for Subject actions. Record the method and path of each action separately.
Two permissions can share a role and still be changed independently.
The [Subject controller](models/subject/README.md#authorization-layering)
composes the checks for each resource in the path.

- Server-side operator checks use `rbacSecretMatches`. An empty or missing
  configured key never matches. Each handler retains its credential source,
  JWT requirements and permission checks. MCP reads the current key from its
  environment only when its fallback is enabled and no bearer token was supplied.

- Session and refresh JWTs use HS256. Hono verification calls specify this
  algorithm explicitly; the shared `verifyJwt` helper also sanitizes credential
  failures, including algorithm mismatches.
- `subject/backend/app/api/src/lib/service/singlepage/is-authorized/index.ts` is only the global permission resolver. The token it reads must be an unrevoked access token (subject README, "Session Tokens").
- The resolver receives the startup-exported Permission,
  roles-to-permissions, and subjects-to-roles services through Subject DI. It
  uses filtered service `find` calls; it must not call the local HTTP API or
  issue handwritten SQL.
- Only the authentication endpoints listed in Singlepage, `GET /favicon.ico`
  and `GET /api/host/pages/seo` skip the global Permission check.
  `authentication/is-authorized` must stay exempt to avoid recursion.
  Startup and constructor options can narrow the exceptions with `deny: true`.
  For every other route, including public files and Consistency, the middleware
  calls the mounted Subject authorization handler. A public Article reader still
  calls the Blog SDK directly. It needs no Subject in its URL. A verified
  operator key identifies a trusted server request.
- CRUD and additional operations use the same HTTP method and path lookup.
  A Permission with no history of role links can admit guests at this layer.
  Protected file routes require active grants. A restricted route requires
  a matching active role or a role linked to `HTTP * *`. Missing permissions
  deny ordinary callers. Subject operations still check the session, actor
  and resource relationships. A guest cannot use an open route template to
  edit someone else's store.
- No middleware or Subject decision survives the request. Consistency tracks
  reads of permissions, role links and data and manages response reuse.
- With `MIDDLEWARE_HTTP_CACHE=true`, each API instance can reuse three
  service reads in memory for up to 30 seconds. The route key includes the
  permission type, method and path. Memberships and the public-field
  projection of `authentication/me` use separate caches keyed by Subject ID.
  The limits are 1,024 routes, 1,024 memberships and 512 profiles per service.
  Responses from `authentication/me` still use `private, no-store`. No JWT,
  revocation mark or final authorization decision belongs in these entries.
  The operator can compare `snapshotCacheHits` and `snapshotCacheMisses`
  in `/api/consistency/status` separately from HTTP response cache counters.
- Each hit checks the Consistency epoch and dependency versions in the
  request's read-only PostgreSQL snapshot. A role grant moved between two
  permissions changes both sets of dependencies. Adding the first role
  invalidates a public grant. Archiving the last link keeps the record
  restricted. To publish again, issue an explicit public grant and verify
  the guest response after revalidation. A membership change affects the
  linked Subject.
  Logout and token expiry are checked before reuse. Journal delivery evicts
  stale entries, but correctness does not depend on delivery timing.
- Set `RBAC_READ_CACHE_TTL_MS=0` on API to disable these reads from memory.
  Use this setting if a project overrides the readers to use untracked
  sources or introduces additional scope such as a tenant or device.
  Include that scope in the key and track its dependencies before enabling
  reuse. Check the session and resource access on each protected route.
- Manage permissions and role assignments in the database. In **Admin v2 → Settings → Public API permissions**, an administrator can select missing public permissions from the project's RBAC dump. See the [permission model](models/permission/README.md#role-less-permissions).
- Add route access through `rbac.permissions`; keep resource ownership and module-specific checks in `backend/app/middlewares/src/lib/*` middleware for that module.
- Controllers should compose exported middleware instances, not define middleware bodies inline.
- Do not put social chat/thread/profile ownership logic, billing rules, or other domain rules into the global authorization service.

### Store work in Social conversations

Use the [store readers on the Subject SDK](./models/subject/README.md#store-and-order-reads)
for a signed-in manager. The Ecommerce store scopes orders, employees and
customers. CRM owns the store's tasks and funnels. A linked conversation
continues through Social.

Open **Funnels** on a store page to see its CRM funnels. The list lives at `/:language/ecommerce/stores/:storeSlug/crm/funnels`. Open `/new` under that path to create a funnel, or open `/:funnelSlug` to edit its stages and run a store test. Renaming a funnel preserves its address. The link in a test chat returns to the editor for that funnel.

Store management follows the active [Subject–Store ownership link](relations/subjects-to-ecommerce-module-stores/README.md) and the child record's relationship to that store. The caller needs no extra role for owning the store. Subscription roles govern purchased content separately.

Stores link to their catalog at `/products`, employees at `/employees`, tasks at `/crm`, funnels at `/crm/funnels` and **Accounts** at `/wallets`, relative to the store URL. In **Accounts**, owners can open a revenue account, view balances and manage store assignments. Owners can open `/settings` to connect a provider, assign it to an agent and inspect wallet reservations and transfers for tasks. Set the payer and spending limits in the funnel editor.

The **Employees** page lets a store owner create a named AI Subject and open a private conversation with its Social profile. Reopening the employee returns to the same conversation for that operator. Send “Remember…” or “Запомни…” to save a source in the employee’s profile. The sidebar also lets the operator edit sources, upload reference files and manage the employee’s skills.

Attach files to a message or send them on their own. The operator can download
them from the conversation. A file-only message is saved without requesting
an AI reply. When the operator includes a message, the employee can read
excerpts from up to three UTF-8 TXT, Markdown, CSV, or JSON files of up to
128 KiB each. Attach a JPEG, PNG or WebP with a question, or ask about the
last picture you sent in this conversation. A supported text model receives
one image in the same paid reply. The worker checks the original (up to 8 MiB
and 16 megapixels) and sends a JPEG copy with a longest side of 512 pixels.
The question keeps its selected image if another upload arrives before the reply.
Operators can preview images and PDFs, play supported audio or
video, and download the original upload. To add a reference to the employee’s
Knowledge, use the sidebar.

For an individual service, choose a store AI employee in the funnel settings.
Each stage can use a work model and an optional Decision model available to that
employee. Open service orders keep their assigned employee. Other funnel kinds
support stage assignments and manual reassignment in the task details. Manage
the employee's skills in their profile. RBAC Execution selects the skill that
applies to the current task request. Customer replies also use the assigned
employee’s knowledge. Private training messages stay in the operator’s
conversation. See [automatic task skill selection](./models/execution/README.md#automatic-task-skill-selection).

A customer starts work by writing in the order's Social thread. RBAC checks the customer and the current assignment. Execution claims the message event and uses the assigned employee's provider Identity. The store pays the executor for each measured operation.

A store owner manages the provider credentials for an AI employee dedicated
to that store through `crm-agent`. The project administrator manages shared
credentials. The worker verifies the current assignment and store membership
again before dispatch. An `assistant` assignment can authorize work without
allowing the store to replace the agent’s credentials.

The worker processes pending messages for the current assignment in order. An individual service keeps its selected employee. Consultation staff can take over an assigned consultation in the same thread. Knowledge draws on permitted sources linked to the customer’s sending profile and the assigned employee’s profile. The composer saves the model choice on each message, and RBAC resolves it through an active provider connection allowed for the current stage.

Each Execution links the requester and the executor to the CRM task’s stage record and to its Billing receipts. The order records the store’s payouts and the buyer’s payment. [Execution](./models/execution/README.md)

For usage pricing, Billing places one hold per request on the buyer's USD wallet. The store sets its amount with `work_request_reserve_usd`. Each execution uses the current offer formula and store coefficients. Billing charges for measured usage and releases the unused reserve when the request finishes. A charge for completed work can leave a negative balance. The next request needs enough available funds for its own hold.

For a fixed-price service, the buyer's execution transactions are zero. The agent sends a protected draft and one invoice at the current offer price. Confirmed payment opens access to the original and the revisions stage. The store funds revisions until the customer approves the work. [Billing transactions](../billing/models/transaction/README.md)

Chat messages and Knowledge uploads accept PNG, JPG, WebP, GIF, PDF, TXT,
MD, CSV and JSON. Messages also accept AVIF, HTML, audio and video. The chat
message endpoint rejects new standalone SVG uploads. Private customer work and
employee chats accept SVG and scripts as downloadable files. Previously stored
SVG images remain readable and are rendered as PNG for model input without
changing their originals.
The Knowledge sidebar shows two file cards in two columns. Show more expands
all remaining rows vertically. Each card opens the original File and can
unlink it from that Source; its pending state is scoped to the selected file.
Messages show attachments in submission order. Images open at a larger size.
Supported audio and video play in the message or in the discussion’s Files
sidebar. Files shows the first three distinct attachments in message order.
With four or more, More opens the full gallery. Escape returns from a preview to
its tile. For discussions longer than the timeline page, the sidebar reads a
scoped index of filenames and fetches checked public File records as their
tiles come into view. Private attachments use the buyer’s or employee’s authorized message
route, or the manager’s CRM task route. Background refetches retain mounted
chat records. New replies scroll to the latest message;
loading previews keeps that position unless the user has scrolled to older messages.
The text field starts at 128 px and can be resized vertically from its bottom
right corner, between 96 px and the smaller of half the viewport or 480 px.
The project frame fills the viewport below the header and page margins. The
composer can scroll within three quarters of the conversation pane, leaving
the message history accessible when the input and attachment strip are tall.
The submitted order is preserved in message-file relations.

The chat renders tool activity from a Social Action with `variant="ai-execution"`, linked to the current chat, thread and replying profile. For employee and order MCP calls, the worker adds one step per call to the action for the triggering event. Its public fields include the server, tool, status and timing. The chat can show supported parameters and results, such as a model name and its schema fields, or a failure code. Message and run IDs associate the trace with the conversation.

The employee profile selects which MCP servers the model can use. Tools run with the original access JWT of the person who sent the message. Queued work retrieves that JWT from an encrypted, message-bound KV entry that expires with the token. The worker checks the sender's session again before each call.

`profile_knowledge_files` lists a linked Source's attachment IDs and current
content hash in pages. An explicit current request to remove an attachment
exposes `profile_knowledge_file_detach`. The tool uses the scoped RBAC Files SDK
and checks the Source hash and attachment list inside the database transaction. Detachment retains the stored
File and chat attachments, preserves human notes, and rebuilds materials and
the index. If indexing fails, the request returns an error and the transaction restores the prior attachment list and searchable content.

RBAC owns the profile-scoped Knowledge routes used by the Social chat sidebar.

```text
GET /api/rbac/subjects/:id/social-module/profiles/:socialModuleProfileId/knowledge/sources
PATCH /api/rbac/subjects/:id/social-module/profiles/:socialModuleProfileId/knowledge/sources/:knowledgeModuleSourceId
POST /api/rbac/subjects/:id/social-module/profiles/:socialModuleProfileId/knowledge/sources/:knowledgeModuleSourceId/reindex
```

These routes validate subject/profile access and the Social profile-Source relation before calling generic Knowledge Source update or reindex methods.

For a personal assistant, the active chat owner has an `assistant` link
to its Social profile. The agent has its own technical identity. Both
profiles must belong to this chat. Each operation has an HTTP Permission,
and the Subject checks the assignment on every request.
Opening Knowledge leaves management rights unchanged. For employee training,
the store and training conversation determine who can make changes.
See [assistant management](models/subject/README.md#subject-scoped-assistant-management-api).

The account menu links to deposits and wallet accounts. The authenticated Subject's wallet page shows the available and reserved amounts in each currency, bank offers and posted transactions.
Project, Skill and Source record wrappers use scoped SDK query functions.
Scoped message responses include their authors and ordered Files, so chat
rows need no global relation or File listing permission. Opening a Knowledge Source never changes a participant’s grants.

### Natural-key integrity and concurrent Telegram bootstrap

RBAC grant identity is enforced by PostgreSQL, not by a Telegram queue or an
in-process mutex:

- `permission`: one row per `(type, method, path)`;
- `roles-to-permissions`: one row per `(roleId, permissionId)`;
- `subjects-to-roles`: one row per `(subjectId, roleId)`.

Authentication and Telegram graph identity are enforced by provider-specific
and relation-specific indexes:

- Telegram and Google identities use exact `(provider, account)` semantics;
- EVM accounts and email/password identities use case-insensitive natural
  keys;
- plain email checkout/contact identities may repeat across subjects;
- one identity may be linked to only one subject;
- Telegram chats are unique by `sourceSystemId` within the Telegram variant;
- graph relations are unique by their two foreign keys, and a chat has at most
  one default thread relation.

Each repository composes constraints through `constraints/singlepage ->
startup -> index`. Startup constraints inherit the SPS natural key and may add
project-specific indexes. Changing a natural key requires coordinated changes
to repository fields, service lookup filters, the repair operation, and a
generated migration.

Telegram identity bootstrap uses permanent unique indexes rather than an
application-wide lock. Concurrent requests execute
independently: permanent unique indexes reject a conflicting insert, and the
request that loses that insert replays bootstrap instead of failing. Every
bootstrap step is find-or-create, so the replay observes the row the winning
request just inserted. `isUniqueConstraintError` from `@sps/backend-utils`
classifies the conflict, including one wrapped by the API response pipe, and
`TELEGRAM_BOOTSTRAP_CONFLICT_RETRY_DELAYS_MS` bounds the replays and grows
each delay, because one request can lose several natural keys in sequence:
a replay restarts at the first find-or-create and meets the next contended
insert. A request
that loses the `subjects-to-identities` insert drops the subject it had just
created, so a replay never leaves an orphaned subject behind.
A RUB deposit uses a card payment and the bank wallet selected at checkout. The wallet receives the purchased amount after payment confirmation. The buyer can exchange RUB for USD at the bank and order a metered service. The work ledger funds the request from an eligible USD wallet and settles the measured cost under the order’s terms.

### Repair and rollout

The canonical API deployment runs this compatibility repair on every API
container deployment/restart while issue #216 remains open. `start.sh api`
runs `migrate.sh seed` in the foreground, and `migrate.sh` invokes apply mode
before Social and RBAC natural-key migrations. A repair or migration failure
must stop the new API process instead of leaving a partially migrated release
serving requests.

Before applying the generated natural-key indexes to an existing environment:

1. Quiesce API and Telegram writers and create the normal database backup.
2. Run `npx nx run @sps/rbac:repository-natural-key-repair-check`.
3. Investigate any reported conflicting role-permission conditions; apply mode
   intentionally fails closed for them.
4. Run `npx nx run @sps/rbac:repository-natural-key-repair-apply`.
5. Run the scoped repository migrations or
   `npx nx run @sps/rbac:repository-migrate`; the aggregate target runs repair
   before migrations.
6. Re-run the check and verify all duplicate counts are zero before restoring
   writers.

The temporary deployment repair normalizes provider identities, identity
ownership, Telegram chats/profiles/default and topic threads, Social graph
relations, stale automatic profile links, and the three grant natural keys. It
keeps the newest provider identity, prefers deterministic Telegram entities,
keeps the earliest grant row, transfers dependent relations, deletes legacy
duplicates, and verifies convergence in the same transaction. Check mode is
read-only. Both modes log aggregate counts plus the identity, relation, and
subject IDs that will be retained or detached; provider accounts, email values,
permission paths, and row payloads are not logged. This compatibility code is
removed only after the downstream rollout tracked by issue #216; its generated
migrations and permanent constraints remain.

Default and topic thread checks use only Telegram Chats with a provider ID,
matching the repair's write scope. AI Chat documents and discussion threads
may share the `default` variant and remain separate records.

---

## 2. Models

| Model                                       | Purpose                          |
| ------------------------------------------- | -------------------------------- |
| [action](./models/action/README.md)         | Time-bound action records        |
| [identity](./models/identity/README.md)     | Authentication identities        |
| [permission](./models/permission/README.md) | Permission rules (method/path)   |
| [role](./models/role/README.md)             | Role definitions                 |
| [subject](./models/subject/README.md)       | Authenticated subjects           |
| [execution](./models/execution/README.md)   | Paid work execution and recovery |
| [widget](./models/widget/README.md)         | Auth UI widgets                  |

---

## 3. Relations

| Relation                                                                                                       | Purpose                                              |
| -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| [roles-to-ecommerce-module-products](./relations/roles-to-ecommerce-module-products/README.md)                 | Link roles to products                               |
| [roles-to-permissions](./relations/roles-to-permissions/README.md)                                             | Link roles to permissions                            |
| [subjects-to-actions](./relations/subjects-to-actions/README.md)                                               | Link subjects to actions                             |
| [subjects-to-billing-module-payment-intents](./relations/subjects-to-billing-module-payment-intents/README.md) | Link subjects to payment intents                     |
| [subjects-to-blog-module-articles](./relations/subjects-to-blog-module-articles/README.md)                     | Link subjects to articles                            |
| [subjects-to-ecommerce-module-orders](./relations/subjects-to-ecommerce-module-orders/README.md)               | Link subjects to orders                              |
| [subjects-to-ecommerce-module-products](./relations/subjects-to-ecommerce-module-products/README.md)           | Link subjects to products                            |
| [subjects-to-file-storage-module-files](./relations/subjects-to-file-storage-module-files/README.md)           | Record private file ownership                        |
| [subjects-to-identities](./relations/subjects-to-identities/README.md)                                         | Link subjects to identities                          |
| [subjects-to-notification-module-topics](./relations/subjects-to-notification-module-topics/README.md)         | Link subjects to topics                              |
| [subjects-to-roles](./relations/subjects-to-roles/README.md)                                                   | Link subjects to roles                               |
| [subjects-to-social-module-chats](./relations/subjects-to-social-module-chats/README.md)                       | Record the creator of a chat                         |
| [subjects-to-social-module-profiles](./relations/subjects-to-social-module-profiles/README.md)                 | Link subjects to social profiles                     |
| [subjects-to-executions](./relations/subjects-to-executions/README.md)                                         | Record requester and executor                        |
| [executions-to-billing-module-transactions](./relations/executions-to-billing-module-transactions/README.md)   | Link work reservations and payouts                   |
| [executions-to-crm-module-tasks-to-stages](./relations/executions-to-crm-module-tasks-to-stages/README.md)     | Link CRM stage state and history event               |
| [executions-to-social-module-messages](./relations/executions-to-social-module-messages/README.md)             | Link execution inputs and outputs to Social messages |

---

## Widget composition

RBAC Widget variants own authentication, account/project state, scoped readers
and forms. Their exact Website Builder Widget links use the standard default
relation and rendered JSX children. Website Builder owns layout, imagery and
copy. Screen names and modes do not belong in relation renderers. See the
[frontend composition contract](../../../.agents/contracts/engineering/frontend-components.md),
[Widget documentation](./models/widget/README.md),
[Website Builder links](./relations/widgets-to-website-builder-module-widgets/README.md)
and [CRM links](./relations/widgets-to-crm-module-widgets/README.md).

## Accounting transfers

The client and server Subject SDKs expose two independent HTTP permissions under `/api/rbac/subjects/:id/billing-module/wallets/:walletId`. The Subject ID identifies the signed-in operator. Each permission grants an operation across wallets. Only the administrator receives both by default. Wallet or store ownership alone grants neither operation.

- `billingModuleWalletFindByIdNegativeBalancePolicyUpdate` sends `PATCH /negative-balance-policy` with `allowNegativeBalance`. It returns the wallet ID and the saved value.
- `billingModuleWalletFindByIdAccountingTransferCreate` sends `POST /accounting-transfers` with `recipientWalletId`, `currencyId`, `amount`, `purpose`, `operationKey` and an optional `fee` containing `recipientWalletId` and `amount`. Use positive decimal strings. The response carries `receiptId`. The same operator can retry with identical terms while authorized.

Both methods take `id`, `billingModuleWalletId` and `data`. Grant each path only to trusted roles. Read access to a wallet or its history remains separate. See [wallet balances](../billing/models/wallet/README.md#negative-balances).

## Agent provider credentials

A store owner opens **Employees**, selects the AI employee and enters the key under **Agent API key**. An administrator can open **RBAC → Subjects → Relations → Identities** for an `agent` Subject, including one without a store. Select OpenAI or OpenRouter and enter a connection name, the provider account name or ID, and the API key. OpenRouter also requires the model ID, capability and rates. OpenAI can use its built-in model catalog. Until the agent has an active key its provider work is unavailable.

Each agent has its own outbound Identity. To use the same provider key for two agents, enter it separately for each. The editor accepts a replacement key and shows only connection metadata after saving. Revocation stops new calls by the selected agent. Execution records retain the connection and version used for billing.

Database administrators and anyone with access to a raw database backup can read stored provider keys. Limit access to both and encrypt database volumes and backups in deployment.

When a request times out, its reserve remains visible. The owner can request lookup of a recorded OpenRouter generation or reconcile against the external statement. A confirmed charge posts the two transfers up to the authorized amount and records any uncovered external cost. Confirmation that there was no charge releases the reserve. A second generation requires a new work event.
