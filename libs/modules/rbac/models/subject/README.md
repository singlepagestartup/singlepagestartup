# RBAC Subject Model

## Purpose

Subjects represent visitors, registered accounts and actors, and connect identities, roles and application-specific flows.

## Personal transactions

The client and server Subject SDKs expose the same actions under `/api/rbac/subjects/:id/billing-module/transactions`. Each requires its own HTTP permission and the signed-in Subject's ID. The standard seed links one GET and seven POST Permissions to the `user` role. A project can grant these operations independently.

`billingModuleTransactionFind` checks the GET Permission and the signed-in Subject. It includes plans and facts linked to that Subject by an active `entry` relation. A linked posted transfer or movement also requires participation through an accessible personal wallet. The result excludes unrelated payments. Use the wallet history to list movements on an account. Counts and currency totals use the same access checks as the rows, before pagination.

The client SDK sends the browser’s IANA time zone with the query and includes it in the cache key. Use `params.timeZone` to choose another zone. The server SDK and HTTP API default to UTC. Invalid zones return HTTP 400. Each `eventAt` is a UTC instant. The wallet converts the selected date from local midnight to UTC on save and shows it in the viewer’s current zone. The server computes `delayDays` in the requested zone for both the plan and its fulfilments.

Creating a plan or recording a fact adds an ownership link. It creates no role or per-record Permission. The link alone cannot authorize a GET. A reader still needs a separate POST Permission and the relevant relationships to change a plan or apply a payment. See [Management by relationship, reading by audience](../../../../../.agents/contracts/engineering/backend-code-style.md#management-by-relationship-reading-by-audience).

Both kinds of personal entry use `billingModuleTransactionCreate` and the same POST Permission. Set `state` to `planned` for a plan or `recorded` for a statement entry. The dashboard only offers planning.

To plan a transfer, include `transfer: { senderWalletId, recipientWalletId }` on an expense. The bank must support transfers between these accounts in the chosen currency. The amount is what the recipient should receive. The plan leaves the balance available. Query `billingModuleTransactionFind` with `params: { state: "planned", senderWalletId }` for the open plans on that account, earliest first.

The personal wallet’s Transactions tab links each plan to the regular account transfer form. Its URL includes `planId`, `currencyId`, `recipientWalletId`, `amount` and `purpose`. These values can appear in browser history. The user requests a fresh quote and confirms it manually. When confirmation includes `planId`, the server checks fulfilment access, both accounts, currency and payment reference. The form sends the balance shown before editing as `expectedRemaining`. If that balance changed or the credit exceeds it, confirmation returns 409 without a debit.

For a 20 USD plan, entering 15 USD leaves 5 USD on the same plan by default. The next transfer link opens with 5 USD. Selecting “Mark the plan as complete” sends `complete: true` and closes the plan at 15 USD. Paying the entire balance always closes the plan. Posting the transfer and applying its receipt to the plan succeed or roll back together. The receipt counts once.

Use a fresh key for a distinct instruction, including two statement lines with identical amounts. Retry with the original key and fields. A changed request under the same key returns 409.

```ts
const options = { headers: { Authorization: `Bearer ${accessToken}` } };
const data = {
  key: "december-budget",
  direction: "expense" as const,
  purpose: "Travel",
  eventAt: "2026-12-10T09:30:00+03:00",
  amount: "100",
  currencyId: usdId,
};
const { transactionId: planId } = await api.billingModuleTransactionCreate({
  id,
  options,
  data: { ...data, state: "planned" },
});
const { transactionId: factId } = await api.billingModuleTransactionCreate({
  id,
  options,
  data: {
    ...data,
    state: "recorded",
    key: "statement-line-18",
    amount: "60",
    eventAt: "2026-12-12T14:15:00+03:00",
    allocations: [{ planId, amount: "60", complete: true }],
  },
});
const transactions = await api.billingModuleTransactionFind({
  id,
  options,
  params: { limit: 20, timeZone: "Europe/Moscow" },
});
```

This server example closes the plan with a variance of +40 USD, two days late. The only debit is −60 USD. In the client SDK, call the reader as a query hook. Its `data` contains the same page.

For partial execution, start with a fresh plan and use `complete: false`. Apply a second debit of 40 USD to finish at the planned amount. RBAC checks the active personal wallet on the relevant side of that transaction.

```ts
await api.billingModuleTransactionFindByIdPlanFulfil({
  id,
  options,
  billingModuleTransactionId: planId,
  billingModuleSourceTransactionId: transactionId,
  data: { key: "second-debit", amount: "40", complete: true },
});
```

If the second debit never occurs, cancel the remaining 40 USD with `api.billingModuleTransactionFindByIdPlanCancel({ id, options, billingModuleTransactionId: planId, data: { key: "cancel-remainder" } })`. The debit remains −60 USD.

Each operation below takes the plan or fact ID in `billingModuleTransactionId` and an independent `data.key`.

| SDK method                                     | Other arguments                                                                |
| ---------------------------------------------- | ------------------------------------------------------------------------------ |
| `billingModuleTransactionFindByIdPlanCopy`     | `data.eventAt` for the new plan                                                |
| `billingModuleTransactionFindByIdPlanComplete` | None. The plan needs an existing fulfilment.                                   |
| `billingModuleTransactionFindByIdFactCorrect`  | Revised terms and optional `allocations` of `{ planId, amount }` inside `data` |
| `billingModuleTransactionFindByIdFactMatch`    | `billingModulePostedTransactionId` for an unused posted movement               |

See [Billing calculations and migrations](../../../billing/models/transaction/README.md#plans-and-statement-entries).

## Wallet operations

Use the [Subject wallet SDK](../../relations/subjects-to-billing-module-wallets/README.md) for customer requests. Each action has its own HTTP method and path in the [Subject routes](./sdk/model/src/lib/paths.yaml). For a Store, start at `/api/rbac/subjects/:id/ecommerce-module/stores/:storeId/billing-module/wallets/:walletId`. A personal wallet uses `/api/rbac/subjects/:id/billing-module/wallets/:walletId`.

For example, `GET …/history`, `POST …/transfers/quote` and `POST …/transfers/confirm` each need a separate Permission. The Subject verifies the session, current owner and settlement assignment. Confirmation checks the source again under lock. A lost session or denied request clears the active view and pending confirmation. Administrative CRUD and MCP retain the caller's own permissions.

Store owners load currencies and servicing banks from GET `…/stores/:storeId/billing-module/wallet-options` and transfer terms from GET `…/wallets/:walletId/transfer-offers`. Neither request depends on personal wallet access.

On a posted transfer, the sender and recipient see both `senderWalletId` and `recipientWalletId` in `GET …/history`. Their order stays the same on both receipts. Only the selected wallet’s movements and totals appear. A wallet that only participates in a fee, or has access only to the fee currency, receives no principal account IDs. If the accepted quote identifies the bank’s own settlement account as the destination, `recipientStoreTitle` gives the bank’s public name. A servicing assignment alone does not identify a recipient.

For a transfer by wallet ID, check the destination with `GET …/transfer-recipients/:recipientWalletId?currencyId=…`. This read returns the common bank ID or `null`. It grants no access to the recipient’s balance or history. Request a quote from the source wallet, show its debit, fees and net credit, then confirm the chosen quote. Only confirmation posts the transaction.

To create a wallet or update its currencies with `PATCH …/currency-policy`, send `currencyIds` with the full list of currency IDs. Include `title` when creating a wallet. Keep every currency used by an active Store assignment.

A transfer between accounts at the same bank, an exchange or a paid deposit can credit a currency for the first time. Billing links the currency when it posts the credit. Checking a recipient, requesting a quote and selecting a deposit account leave the wallet’s currencies unchanged.

Registration opens one primary personal account with zero balances in the configured default currencies and in RUB, USD and EUR when installed. If exactly one bank offers a published service, the account starts there. Otherwise the owner can select a bank in account settings. Linking another sign-in method leaves existing accounts unchanged.

For each deposit, choose a personal account serviced by the bank that sells the deposit. Checkout requires the receiving wallet ID even when only one account qualifies. Accounts designated for agent payouts and accounts with a current or past Store settlement assignment are ineligible. Before posting, Subject rechecks ownership, the payout designation and settlement history.

The payment allocation records the selected wallet. Payment confirmation
records the provider payment against the invoice and credits the wallet once
per order line. The `wallet-deposit` relation connects the order line to the
credit transaction. To fund a company, the owner sends a separate transfer
from the personal account to the company’s wallet ID.

Only personal accounts support exchange. To transfer from a company account, the caller must own the company and the account must have an active settlement assignment for the debit currency. The server verifies both when quoting and confirming the transfer.

### Upgrading wallet access

Apply the Billing Wallet migration before using account names. Use `PATCH …/wallets/:walletId/title` with `{ "title": "Operations" }`. A personal name belongs to the Subject's ownership link. The company wallet holds its name so all its owners see the same value.

Load the standard Permission and role-link snapshots. Personal actions require the user role. Company management actions check the signed-in Subject, the current owner relationship and the requested company resource. Use transfer by ID for both directions between a personal and a company account. Only personal accounts expose exchange quotes and confirmations. Existing receipts remain available through transaction history.

Existing wallet assignments, balances and receipts stay in place. A former
creator's personal link never grants access to a settlement account. Adding
or removing an owner changes access through the relationship alone. Owners
also manage products created in the store, offer attributes, employees,
funnels and the store's task discussions. Employee training conversations
remain private to each trainer. A customer's purchase can grant separate
reading rights through a role.

Archived exact permissions still mask the
template, and archived role links still restrict it. Verify the effective
routes before rollout. Keep custom restrictions and unrelated personal grants.

In an employee conversation, the reply picker lists the text and image
models available to that employee. The default text model remains GPT-6.2
Astra. Owners can also choose GPT-6.3 Astra. The provider determines the
length of direct replies. Each paid call uses the store’s USD reserve,
which defaults to 1 USD. See [direct employee payments](../execution/README.md#direct-employee-messages)
and [image delivery](../execution/README.md#images-in-an-employee-conversation).

The employee holds a Social typing lease in the active thread while preparing
a reply, calling tools and delivering the result. Each turn renews its own
lease. A stopped worker leaves at most eight seconds of stale presence.

For text-only follow-ups, Subject lists images from the sender’s messages and
the employee’s replies to that sender in the same discussion. The list ends
at the question. [Execution](../execution/README.md#images-in-an-employee-conversation)
asks the employee’s Decision model which image the sender means. Subject
checks the selected message, chat, thread, author, file ID and digest again
before handing the image to the model and [MCP](../../../../apps/mcp/README.md).
Current uploads take precedence. An explicit save-with-image command still
uses the sender’s own uploads.

### Upgrading Subject actions and audiences

Load the Permission and role-link snapshots together. A Permission without
role links can be public. Compare custom grants and archived links with the
new method and full path before switching clients. See the [Subject API](sdk/model/src/lib/paths.yaml)
and the [paid service example](../../README.md#paid-service-example).

| Client operation         | Upgrade                                                                                                                                                                                                                                            |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Seller catalogue and CRM | Replace `catalogue-mutations` and `workspace/command` with the scoped method for the store and target. Keep the existing `owner` links. Send the revision on stage and settings edits.                                                             |
| Order fulfillment        | Use `…/stores/:storeId/orders/:orderId/crm-module/tasks/:taskId/fulfillment`. Keep the existing operation key on retries.                                                                                                                          |
| Buyer and storefront     | Move each operation to its own conversation, order, offer or task path. Keep the caller’s session, file order and operation key.                                                                                                                   |
| Provider credentials     | Select the operator or store route and the specific agent, connection and execution. Preserve the expected credential version.                                                                                                                     |
| Personal chat            | The existing `user` role can create a chat, change its settings, invite or remove members, search for people or agents, read the cover and delete the chat. Each operation still checks the current relationships.                                 |
| Delivered result         | The `user` role has separate POST and DELETE Permissions for `…/orders/:orderId/work/artifacts/:artifactId/knowledge`. Saving requires the buyer's exact GET for the delivered file. Removing the saved copy leaves the delivered original intact. |
| Maintenance              | The default `admin` role restricts raw creation and deletion of Subject–Order links, file imports by URL and bulk notifications. Buyer and seller flows use the scoped operations.                                                                 |

For old installations, review personal write grants before retiring them.
A custom restriction can intentionally narrow a template. Never remove a final
role link as a shortcut to granting or revoking access. Personal reads and
purchased audiences still use their own grants. Inspect
[legacy private blocks](../../../blog/models/article/README.md#author-access-to-private-blocks)
and [assistant assignments](../../relations/subjects-to-social-module-profiles/README.md).
Test a guest, a buyer, two store owners and a former participant before
enabling writes. Revalidate and repeat the same reads in a second session.

### Store CRM permissions and rollback

Use the signed-in Subject's ID in `/api/rbac/subjects/:id/ecommerce-module/stores/:storeId`.
Grant each action by method and full path. Creating an employee uses
`POST …/employees`. A manager
can advance a task with `POST …/crm-module/tasks/:taskId/transitions`.
Funnel edits require an owner. The service rechecks ownership under lock.

Hiring opens a multicurrency payout account for the new agent in the same transaction. The store’s USD work account determines the bank, with the USD revenue account as fallback. If neither account is ready, the first payment connects the original payout account once the store has a bank. Reading the employee profile never changes servicing. A closed account stays closed. The employee response omits payout details. Store owners cannot open, choose or reassign an employee’s personal account. They can manage the store’s own work-funding account.

Follow these steps if the project restricted
`POST /api/rbac/subjects/:id/crm-module/workspace/command`.

1. Pause writes and save a consistent backup of the database, API and clients.
   Export current Permissions, Roles and role links with the standard dump.
2. Compare the old restrictions with the 16 replacement actions in the
   [Subject API](sdk/model/src/lib/paths.yaml). Keep stricter local grants and
   archived denials. Explicitly grant only the actions each role needs. A
   replacement with no role links passes the global role check. The seed
   cannot infer which actions a custom role should have.
3. Keep the archived POST snapshot and load the reviewed Permissions and links
   together. Verify the old route is inactive, including any local exact paths.
   Repeat the seed and test two owners with different permissions before
   reopening traffic. Verify that the retired employee wallet route is unavailable.
4. To roll back, stop writes and restore the matching database backup, API and
   client versions. Verify the original grants and denials before reopening
   traffic. Replaying older snapshots alone can leave newer records in place.

## Layering Boundary

- RBAC subject is the orchestration layer for authenticated ecommerce cart/product flows.
- Frontend variants such as `me-ecommerce-module-product-cart-default`, `me-ecommerce-module-product-checkout-default`, and `me-ecommerce-module-cart-default` are the supported entry points for host/cart behavior.
- Dependency direction is one-way: `rbac > ecommerce`. RBAC may compose ecommerce SDK/components; ecommerce must not import RBAC subject implementation.

When a backend operation narrows the Subject service to selected members,
`SubjectServiceDependencies<Keys>` from `backend/app/api/src/lib/service/singlepage`
includes the two registries from the Subject's API assembly. Use
`service.module.identity` or `service.module.subjectsToEcommerceModuleOrders`
for local dependencies. Use `service.modules.crm.form` or
`service.modules.ecommerce.order` for a lower module. A controller uses the
same paths from `this.service`. For checkout, use the resolved Order's
`paymentIntent` and `ordersToBillingModulePaymentIntents` so both payment and
reservation handling respect its overrides.

### Personal chats

The chat list checks POST access for the selected profile before showing the
create button. `socialModuleProfileFindByIdChatCreate` posts to
`/api/rbac/subjects/:id/social-module/profiles/:socialModuleProfileId/chats`.
The Subject must own the profile. The dialog refreshes that profile’s chat list
and opens the returned `socialModuleChat.id`.

### Provider keys and payments

Shared agent credentials require an active Subject assignment to a role that
holds the root HTTP Permission. The security summary worker resolves recipients
from the same active grants on each delivery attempt.

A store owner manages an assigned agent’s keys at
`/api/rbac/subjects/:id/stores/:storeId/agents/:agentSubjectId/provider-connections`.
Only an agent assigned to that store through `crm-agent` alone qualifies.
If another store also employs the agent or the agent has an `assistant`
assignment, the administrator manages the shared credential at
`/api/rbac/subjects/:id/agents/:agentSubjectId/provider-connections`.
Store history still includes executions for these assistants.
GET returns the agent’s settings. POST connects a key. PATCH and DELETE use
`/:connectionId` and require the current version. DELETE reads it from
`?expectedVersion=<UUID>`.

The store owner reads execution history at
`/api/rbac/subjects/:id/stores/:storeId/provider-connections` and agent
settings at `/associations` under that path. The Execution’s reservation
determines which provider the owner can pay or reconcile. Append
`/:connectionId/executions/:executionId/reconciliation` to request reconciliation
or `/:connectionId/executions/:executionId/tasks/:taskId/advances` to fund
the task. Both operations use POST.

### Current-Subject cart components

The cart sheet, Product cart actions and Product checkout use the public variants
`me-ecommerce-module-cart-default`, `me-ecommerce-module-product-cart-default`
and `me-ecommerce-module-product-checkout-default`. Each has one view and two
Subject sources: the default reader resolves `authenticationMe`; with
`dataSource="props"`, `data` is required and the view uses that already-loaded
Subject without another session read or Provider. An owning card or overview
passes its live Subject through this mode. Cart reads and mutations still use
the client Subject SDK and the API's JWT/ownership checks. Guest sessions are
supported; a supplied Subject does not establish API authorization.

### Store consultant and order conversations

A guest can open the consultant and book a service with the access token
issued at session initialization. Both actions require the current Subject
to own the session. The account inbox and wallet charges require sign-in.
The project grants the following Subject operations through HTTP Permissions
on the customer routes.

The buyer lists conversations with GET on
`/api/rbac/subjects/[rbac.subjects.id]/ecommerce-module/stores/[ecommerce.stores.id]/conversations`.
A store UUID selects a specific seller. The `primary` alias follows the
current storefront, including the selected thread when replying from chat.
The following actions use the same prefix and have individual HTTP Permissions.

- `POST /dialog` sends a message or opens the consultant menu. Only text messages accept files.
- `POST /consultations` opens a consultation with an optional product.
- `POST /products/:productId/orders` starts a product order.
- `POST /messages/:messageId/products/:productId/orders` orders a product from the buyer's recommendation.
- `POST /messages/:messageId/products/:productId/order-replies` records a dialog button and returns the order conversation.
- `PATCH /:taskId/selection` resumes a conversation belonging to this buyer and store.
- `DELETE /selection` clears the web selection for this store.

Customer work uses its own paths.

- `/api/rbac/subjects/[rbac.subjects.id]/stores/[ecommerce.stores.id]/customer-work/` scopes buyer actions to one store.

Buyer work uses a separate Permission for each action. Existing guests keep
their signed buyer session. The API checks the requested task against the
buyer and store, and the order against the buyer's order link and store.
`customerWork` reads `tasks/{taskId}`, while `customerWorkForOrder` reads
`orders/{orderId}/discussion`. The client SDK exposes a separate mutation
for each operation, including creating, editing and deleting personal notes.
Pass an operation key with each write. The SDK puts resource identifiers in
the path and sends the remaining fields as JSON. For note deletion the key
travels in the query string.

`customerWorkAvailability` reads `products/{productId}/offers/{offerId}/availability`.
The quote uses the active provider connection for the stage employee and the
store's current funding terms. Its response is private and uncached. Public
product details use the ecommerce SDK and its normal read cache.

Thread details use the Subject's GET permission for
`customer-work/threads/[social.threads.id]`. A message attachment also
requires the corresponding GET or HEAD permission for
`messages/[social.messages.id]/attachments/[file-storage.files.id]`
under that thread. The API checks the requested thread, message and file
against the buyer's actual membership.

Opening a service discussion creates or resumes the order and its task
conversation before payment. Opening the consultant starts or resumes
the visitor's store conversation. Creating a buyer profile issues a GET
permission on that Subject’s profile list to the personal role. Chat reads
use the linked profile and membership. Managing profiles requires sign-in.

The compact store chat sends a `dialog` command through the Subject SDK.
A turn is a start, a buyer message with optional files, or a button from a
specific Social message. A stable operation key identifies retries. RBAC
checks the buyer and store, resolves the active task and thread, and saves the
reply and its buttons as a Social message. Catalog browsing and order status
use store records. Product advice uses the store consultant's knowledge.

An order button uses the buyer's open cart for that offer. Starting work moves
the order to history. Another recommendation can then open a separate order
and thread for the same service while the first project is still running.
Clicking the original button again opens the order saved against that message.

Each messenger adapter identifies the sender, resolves its external reply IDs
to Social message IDs and supplies its delivery binding. Selection is stored
per buyer, store and channel. The order, its message history and the support
thread belong to the same records across channels. The full-size web order
page can open those threads directly.

### Private files in articles and group chats

The browser opens `/api/private-media/files/{fileId}` on the Host. The Host
server SDK passes the session token in an Authorization header to
`/api/rbac/subjects/me/file-storage-module/files/{fileId}/content`.
The API validates an access token against the stored Subject on every request.
The shared route requires a registered identity. The URL carries no credential.
The [protected content service](backend/app/api/src/lib/service/startup/protected-content.ts)
checks exact permissions and manages Role grants for files and Article text.

- For a `protected` File, create HTTP Permissions for the exact path above
  with the real File UUID. Link both `GET` and `HEAD` to the chosen Role
  through Roles to Permissions. Assign that Role through Subjects to Roles.
  A publication grants access to the placement, File metadata and byte stream
  separately. The reader discovers attachment IDs through the Blog relation
  filtered by article ID. It requests each link and File by its own ID.
  Protected metadata omits the storage path and digest. To revoke access
  completely, revoke the product role or remove all four grants, including
  both stream methods.
  Each byte request requires the matching method and a role. Removing the
  last role from a stream grant closes the stream.
  See [article setup](../../../blog/relations/articles-to-file-storage-module-files/README.md#private-article-attachments).
- For a `chat-attachment`, a member needs an active Profile and access to
  the Message in the chat history. Inbox, attachment index and file reads
  require membership even for an account with the root HTTP permission.
  A grant for one file alone does not grant chat access.
  The File must belong to one Message in exactly one Chat and Thread. The
  server checks these links again when returning the filename and media type.
  The personal Subject route rejects group files.
- The personal URL with a Subject UUID checks the role grant for the exact
  path and method. New uploads grant the owner's personal role both GET
  and HEAD. Customer support, training and
  task conversations keep their own access checks before opening the same stream.

Remove the relevant role assignment, grant or chat membership to stop the
next request, including a seek that requests another range. Review overlapping
grants and other profiles of the same account. Playback can continue from
bytes already transferred or an existing response. Keep shared caches off
the Host media route and the API's private reads.

The article reader lists placement IDs through the Blog relation SDK.
Each placement and its File have independent GET permissions. The File
response contains display metadata only. The Subject content route checks
each request for bytes, including HEAD and range requests. The public file
route only serves public files.

In Admin V2 the Host supplies the Subject file block to the Blog editor.
The editor uses four Subject operations under
`/api/rbac/subjects/blog-module/articles/{articleId}/private-files`.
An active registered administrator needs the matching HTTP Permission for
each action.

| Method and suffix                 | Subject SDK operation                                            |
| --------------------------------- | ---------------------------------------------------------------- |
| GET the collection                | `blogModuleArticleFindByIdPrivateFileFind`                       |
| POST to the collection            | `blogModuleArticleFindByIdPrivateFileCreate`                     |
| POST `/{fileId}/roles/{roleId}`   | `blogModuleArticleFindByIdPrivateFileFindByIdRoleCreate`         |
| DELETE `/{fileId}/roles/{roleId}` | `blogModuleArticleFindByIdPrivateFileFindByIdRoleFindByIdDelete` |

For uploads, pass `articleId`, `file` and `data: {roleId, orderIndex}`. The
server creates the private placement and initial grant under the same lock.
For subsequent grants and revocations, pass `articleId`, `fileId` and
`roleId` as path arguments. The server verifies the private placement and
role under lock, derives the protected GET and HEAD paths from the stored
File UUID, and rejects changes to conditional grants. The response includes
the ordered files and their exact unconditional grants. Projects may override
each operation in [Startup](backend/app/api/src/lib/service/startup/blog-module/article/private-files).

Projects can specialize `canRead` in
[`service/startup/protected-file.ts`](backend/app/api/src/lib/service/startup/protected-file.ts)
and membership, placement or upload rules in
[`service/startup/social-module/chat/attachments.ts`](backend/app/api/src/lib/service/startup/social-module/chat/attachments.ts).
Apply narrower rules to both metadata and bytes. Use the effective File
service's `createPrivateFile` and `privateContentResponse` for storage and
delivery. Client code should call the scoped message operations. Standard
CRUD permissions control direct edits to the links. The Subject operation
also maintains the corresponding record and content grants.

### Attachments in customer conversations

In customer and employee chats, choose files with **Attach files** or drop
them onto the message form. Both actions append files to the draft and
preserve the text and earlier attachments. Files upload when you send the
message. A caption is optional.
The API accepts any extension or declared media type and keeps the bytes in
private storage. The default limits are 50 MiB per file and 128 MiB per
multipart request. Set `FILE_STORAGE_MAX_UPLOAD_BYTES` and
`API_MAX_REQUEST_BODY_BYTES` to change them.

The message shows each filename with a download button. The download requires
an active buyer session and checks the task, thread, message and file together.

RBAC also records direct access for the uploader through the [Subject file
ownership relation](../../relations/subjects-to-file-storage-module-files/README.md).
The protected file endpoint checks this relation or an exact path and method
permission on one of the caller's roles.
After guest transfer, the registered buyer can still download files from
the transferred conversation. Safe media can play inline. Other files are
served as opaque downloads. Both responses use private cache headers.

For a stage reply, the worker reads the private originals attached to the
triggering message and supplies them to the chosen model in its request.
A reply can use multiple files and an empty caption. The provider adapter
encodes attachments in its native input format and reports incompatible
files to the conversation. File generation and order delivery have their
own stages.

The workflow owns conversation membership and history. The standard Social
composer can add a message to a customer thread. The workflow controls
participant changes and thread settings. Saved work messages stay in the task
history.

Product views and actions live in their owning `me` variant directories. The
former `ecommerce-module-product-cart-default` and
`ecommerce-module-product-checkout-default` registrations are removed; owned
compositions should select the corresponding `me` variant and pass
`dataSource="props"` when they already own the current Subject.

When a visitor signs in to an existing account by password, wallet, or OAuth, the API merges the open guest cart into the account cart using the visitor’s access token. The account cart keeps distinct products from both sessions. For a Product in both carts, the most recent buyer selection supplies the orders for that product, their offers, destinations and child services. An exact timestamp tie keeps the account group. History and orders with a payment attempt keep their owners.

### Offers in an open cart

A new cart Order has one primary `orders-to-products` line with an exact retail
`offerId`. Selected delivery and add-on services are child lines in the same
Order. The primary stores its destination, accepted quote version and expiry,
and `selectionUpdatedAt`, which changes only for buyer edits. Child recurrence
comes from the server quote; clients cannot change it.

`ecommerceModuleOrderCreate` accepts `offerId`, quantity and currency. A legacy
Product-only request resolves one eligible retail offer; zero or several offers
require an explicit choice. Repeating an offer already on a primary line returns
HTTP 409. A delivery or add-on service attached to another product can also be
bought separately if its offer supports standalone purchase. Different Stores
sell separate Products. Writes share the
Subject lock and transaction, including stock checks across the buyer's other
editable lines. Opening a cart does not reserve stock.

`POST /api/rbac/subjects/:id/ecommerce-module/orders/:orderId/selection` accepts
`action: "save" | "preview" | "apply"`, the primary `lineId`, and `selections`. Each selection
contains `offerId`, quantity, `currencyId`, destination and selected service offer
IDs with quantities. Each request accepts one selection and one destination for
the entire quantity. Previously saved orders remain individually editable. The cart uses
`save` when a buyer changes a service, SKU, quantity, currency or destination.
If the saved quote is out of date, an open cart automatically saves the complete
selection at the current price. Checkout waits for the updated order total.
The server quotes that selection, checks `expectedSelectionUpdatedAt` and writes
the order in one request. The response contains the itemized quotes and the
updated primary line timestamp for the next edit. An incomplete or unavailable
selection returns its quote issues with `applied: false` and leaves the saved order intact.
Preview returns
full quotes without writes. Apply requires their `expectedVersions` and the
stored `expectedSelectionUpdatedAt`; changed terms, expiry or another buyer edit
require a fresh preview. Store and configuration compatibility, sole ownership,
active-cart state and payment attempts are checked again before writes.

Quote routing runs before the write transaction. Under the Subject and offer
locks, both write actions validate the original quote evidence again and check aggregate
quantities against stock remaining after active reservations. Failed graph
writes roll back the complete selection. Currency and store links retain their
IDs when the selection still uses them.

### Pricing before cart creation

Prices and compatible currencies come from the selected offer's quote, including
its chosen services. For shipping, a buyer can add the product to the cart
and enter the delivery address there. For pickup, the primary offer determines the store. Payment requires a complete quote.
If all configured delivery methods are unavailable, the server rejects the
purchase before creating the order. Stock, configuration and currency checks
also run before the order is created.
The product form quotes the selected offer, quantity, currency, services and
destination. Add to cart and one-step checkout submit the same selection and
quote version. One-step checkout requires a complete quote and pays for that
order alone. When the offer is already in the cart, the page edits its saved
order with the same controls and receipt as the cart drawer. Product-only Buy now remains available when exactly one retail offer is
eligible. Its cart line stores the agreed offer and quote conditions.

The quantity, total and single-order handlers retain their ownership checks.
Foreign and unknown Order IDs return the same 403 before private data is read.

The product editor and cart drawer group delivery, pickup and electronic receipt
as a single fulfillment selection. The server preserves a valid selected method
and chooses the cheapest eligible method when the buyer has not chosen one.
A sole paid method is included in the quote. A product without configured
methods uses the store's ordinary fulfillment. Add-ons support multiple
selections. Product and service quantity
controls support typing, plus/minus buttons and arrow keys within their limits.
The compact price displays the server's `unitAmount`. The receipt includes
quantity totals and selected services.

Retail offers for the same product share the product's delivery methods and
add-ons. Changing the SKU preserves eligible service offers, their
quantities and the destination. The server recalculates the receipt for the
new retail offer. A service can have a different provider from the seller.

### Current-Subject cart reads

`GET /api/rbac/subjects/:id/ecommerce-module/orders?includeCartDetails=true`
returns only that Subject's active cart orders, including `cartDetails.lines`
(with Product records), `cartDetails.totals`, `cartDetails.storeIds`,
`cartDetails.availableCurrencyIds` and the saved
`cartDetails.billingModuleCurrencyId`. The projection includes `offerQuotes` and compatible retail `offers` with their
Store records. Available currencies are the quote intersection for each Order
and its selected services. Owner
scope and active-cart restrictions are enforced even with caller filters.
The projection runs in withConsistencySnapshot; the lower Ecommerce
findByIdCartDetails capability owns line/product loading and amount calculation.
Products remain Ecommerce models.

Product controls, quantity editing and the cart sheet use the Subject order-list
render-reader with this parameter. Their matching SDK query is shared; they do
not fetch personal Order or OrdersToProducts data through generic Ecommerce
read endpoints. Public Product price/media readers remain Ecommerce operations.
Each cart Order has a currency selector. Rows and the footer show only the
selected currency amounts from the same server projection. A missing or obsolete
selection blocks checkout until the customer chooses an available currency.
Checkout is also disabled while a cart update or its list refresh is pending;
email validation and API errors are shown inline. The sheet makes no separate
total request and hides checkout when the cart is empty. The extended response has its own query key; captured dependencies and the
legacy SDK topics retain cross-client invalidation after line, quantity or
price or selected-currency changes. Mutable reads remain no-store at the Next boundary.

Cart routes use RequestSubjectIdOwner first. Order-ID routes additionally use
RequestSubjectOwnsEcommerceModuleOrder. Reading the quantity or total, updating and
deleting a single order all require the owner's access JWT, even with an operator
secret. The owning Subject service verifies the
Subject–Order link and, for quantity edits, every submitted Order–Product line.
A caller's own Subject ID alone does not authorize changes to another order.

### Changing a cart currency

`PATCH /api/rbac/subjects/:id/ecommerce-module/orders/:orderId` accepts
`{ "billingModule": { "currency": { "id": "<UUID>" } } }` as its `data` payload.
Send currency and `ordersToProducts` quantity edits in separate requests. The
Subject service checks ownership, locks the Order and requires an active
`cart` with status `new`. Every primary offer with its selected services must support the requested currency.
The service validates and writes the changes in one transaction. It
creates a missing currency link or updates the existing link and removes
legacy duplicates. It does not create a payment or invoice. Checkout continues
to calculate against the saved Order currency and current server offer quotes.

## Authorization Layering

Apply [One action, one route, one Permission](../../../../../.agents/contracts/engineering/backend-code-style.md#one-action-one-route-one-permission).
For example, the [chat routes](backend/app/api/src/lib/controller/singlepage/index.ts)
separate creating a thread from editing one. Editing requires a matching
Subject, ownership of the chat and membership of the thread in that chat.
Each middleware checks one fact. For a new operation, select the effective
handler and service so a Startup override of that operation leaves other
routes and checks inherited.

- `backend/app/api/src/lib/service/singlepage/is-authorized/index.ts` must stay thin: it accepts an unrevoked access token (see Session Tokens) and resolves `rbac.permission` and role access only.
- Permission and relation lookups are injected through Subject DI and use the
  startup-exported backend services. Child projects can override those
  services or the main Subject Service method without a loopback API request.
- Do not add domain ownership, membership, chat, thread, profile, billing, or module-specific checks to `is-authorized/index.ts`.
- For concrete subject routes, add the route to `rbac.permissions` first, then enforce resource ownership with route-level middleware from `backend/app/middlewares/src/lib/*`.
- Check the caller against the path before checking any child. Use `RequestSignedInSubject` for routes requiring a signed-in Subject. Preserve the existing `RequestSubjectIdOwner` or `RequestProfileSubjectIdOwner` checks on routes with those session or profile requirements.
- Domain-specific guards must live in the module middleware package and be exported from `backend/app/middlewares/src/index.ts`; do not define middleware bodies inside controllers.
- Thread reads check the caller’s access to the chat and the thread’s membership in it. Chat settings, participant management and thread mutations also require the calling Subject’s `subjects-to-social-module-chats` relation with `variant="owner"`. The creation service writes this relation in the same transaction as the chat.
- Handlers may keep the same assertions as a defense-in-depth check, but the access model must not depend on custom route exceptions inside the global authorization service.

### Creating a public GET permission

After saving a model or relation, the admin form can call
`api.createPublicReadPermission` on the Subject SDK. It sends the collection
route and saved ID to `POST /api/rbac/subjects/permissions`. The session
identifies the administrator. The permission applies to the target record,
so the path has no Subject ID or `me` segment. The response returns the
target ID. Retrying preserves any existing role restrictions.

### Reading the current Subject

Use `GET /api/rbac/subjects/authentication/me` for the current session.
It checks the token itself and returns the current Subject or null when
there is no session. The global list of allowed routes includes this
endpoint and `GET /api/rbac/subjects/authentication/is-authorized`.

Reading `GET /api/rbac/subjects/:id` requires a matching HTTP permission,
even for the session holder. Use a specific UUID to publish one Subject or
attach the intended roles to that permission. The wildcard administrator
role and the verified operator credential retain access. The response omits
token revocation state, agent preferences and thread read cursors. The list,
count and nested operations have separate paths.

### Social Thread Permission Routes

Thread management through `rbac.subject` requires `rbac.permission` records for the HTTP routes and route-level subject/chat/thread middleware for resource checks:

- `GET /api/rbac/subjects/[rbac.subjects.id]/social-module/chats/[social.chats.id]/threads`
- `POST /api/rbac/subjects/[rbac.subjects.id]/social-module/chats/[social.chats.id]/threads`
- `PATCH /api/rbac/subjects/[rbac.subjects.id]/social-module/chats/[social.chats.id]/threads/[social.threads.id]`
- `DELETE /api/rbac/subjects/[rbac.subjects.id]/social-module/chats/[social.chats.id]/threads/[social.threads.id]`

### Ecommerce Order Line Route

The cart reads the lines of the subject's orders through
`GET /api/rbac/subjects/[rbac.subjects.id]/ecommerce-module/orders-to-products`,
through a GET permission shipped in the RBAC seed. An ordinary customer without a matching grant receives 403. The seeded permission has no role restriction; the route still requires an access token whose Subject ID matches the URL.
Each line carries its totals per currency (an empty list when its price cannot
be computed), and a caller's `filters.and` narrows the lines within the orders
linked to the subject. The module-level
`orders-to-products` reads require the Admin role, so the Subject order widget passes these lines into the ecommerce `cart-default` variant.
The checkout sheet reads its lines with `includeCartDetails` on the Subject order list.

### Ecommerce Checkout Routes

`POST /api/rbac/subjects/[rbac.subjects.id]/ecommerce-module/orders/checkout` and `POST /api/rbac/subjects/[rbac.subjects.id]/ecommerce-module/products/[ecommerce.products.id]/checkout` require an access token for the Subject in the URL. The browser sends the current Subject's token through the client SDK. The Agent's Telegram checkout callback signs a token for the user who pressed the button. Subscription renewal calls the product checkout service in-process.

Order checkout selects the requested orders linked to that Subject through `subjects-to-ecommerce-module-orders`. The checkout skips deleted or foreign orders in a mixed request. If no matching order exists, it returns 404 before recording the email, updating comments or starting payment.

In the cart and direct checkout forms, the receipt email defaults to an email linked to the current Subject. The buyer can edit it before submitting. Checkout sends the displayed address to the payment provider. An edited receipt address on a signed-in account does not change its login or add an identity.

Product checkout accepts an optional `data.requestId` of 1–128 characters.
Create the ID at confirmation and reuse it with the original payload after a
connection loss. The one-step form retains the submitted purchase while the
view is open. After leaving, the buyer can look up the order in the cart or
purchase history. The Subject checks ownership before returning existing
invoices or resuming payment preparation. Changes to the request or saved
unpaid cart require a new confirmation with a new ID.

Subject saves one internal Action and its ownership link in the cart transaction.
The server derives the Action UUID from the operation type, authenticated Subject
and request ID. Its payload stores the Order ID, request and cart fingerprints,
and the selected deposit wallet when needed. A retry checks both the Action
owner and the current Order owner. Moving a guest cart to an account therefore
does not authorize the guest to retry that purchase.

The scheduled `rbac-module-subjects-check` retires up to 100 purchase Actions
per run. A settled or canceled Order keeps its retry record for 30 days from
the first check that observes settlement or cancellation. Removing a cart
replaces its Action payload with a cancellation marker for 30 days. Other
inactive attempts become eligible for removal after 30 days without changes
to the Order or Action. An unresolved payment or an open or draft invoice
keeps the operation active until reconciliation. Cleanup removes only the
technical record and its links. After the retry window, check order history
before buying again. An expired request ID can be treated as a new purchase.

### Retry an unpaid order

In **Account settings → Purchases**, the buyer can repeat an unpaid order. After confirmation, the Subject's open cart is replaced with the original products and quantities. Checkout uses current prices and lets the buyer choose a payment method. The original order and its invoices stay in history. An earlier payment still being processed by the provider may also settle.

`POST /api/rbac/subjects/:id/ecommerce-module/orders/:orderId/repeat` takes the buyer's access token and returns `{ data: { orderIds: [...] } }`. The service locks the Subject and the affected orders, checks sole ownership and validates the lines, store and currency before replacing the cart in one transaction. A cart with a linked payment attempt is protected from replacement.

The purchase history response includes `purchaseDetails.canRepeatPayment`. An unpaid history order may be `paying`, `canceling`, `canceled` or the legacy `failed`. A succeeded intent, a paid invoice or a recorded subscription period makes it ineligible. The repeat endpoint checks these conditions again before writing.

Checkout claims the cart, prepares payment intents and links each intent to its orders in one Subject transaction. A failure during preparation rolls back that transaction. Provider calls start after commit. If observer registration fails or the provider confirms that it rejected invoice creation, checkout can resume with the original payment details and reservation. If the provider times out while creating an invoice, the order remains in history for reconciliation. A subsequent cart replacement keeps the buyer's latest selections.

To resume an existing invoice, the server follows its links through Billing to every order it covers. Checkout returns the invoice only when the buyer selected the complete group. New subscriptions receive separate payment intents so each renewal can be stopped independently.

## Authentication API

- `GET /rbac/subjects/authentication/init`: initialize anonymous/authenticated session tokens.
- `GET /rbac/subjects/authentication/me`: resolve the current Subject and its server-derived `authenticated` status.
- `POST /rbac/subjects/authentication/refresh`: exchange a refresh token for a new JWT/refresh pair.
- `POST /rbac/subjects/authentication/logout`: revoke every token of the presented access token's subject.
- `POST /rbac/subjects/authentication/email-and-password/authentication`: login by email+password.
- `POST /rbac/subjects/authentication/email-and-password/registration/code` sends a verification code.
- `POST /rbac/subjects/authentication/email-and-password/registration` completes registration or adds a password.
- `POST /rbac/subjects/authentication/email-and-password/forgot-password`: request reset code.
- `POST /rbac/subjects/authentication/email-and-password/reset-password`: reset password by code.
- `POST /rbac/subjects/authentication/ethereum-virtual-machine/nonce` issues a single-use wallet message.
- `POST /rbac/subjects/authentication/ethereum-virtual-machine` signs in with a wallet signature.

### Wallet clients

Call `authenticationEthereumVirtualMachineNonce` with the wallet address,
chain ID and purpose (`authentication` or `link`). For `link`, pass the owner's
access token. Sign the returned `message` unchanged. Send `address`, `message`
and `signature` to the login endpoint. To attach the wallet, include
`provider: "ethereum-virtual-machine"` and submit to
`POST /rbac/subjects/:uuid/identities` with the same owner's access token.

The API binds the challenge to `NEXT_PUBLIC_HOST_SERVICE_URL`, the wallet,
chain, purpose and, for links, the owner. It accepts a challenge once within
`RBAC_EVM_NONCE_LIFETIME_IN_SECONDS` (120 seconds by default). Standard wallet
signatures are verified locally. Contract wallets use Ethereum mainnet with
`RBAC_EVM_RPC_URL` and `RBAC_EVM_RPC_TIMEOUT_IN_MILLISECONDS` (default 5000).

Older clients can temporarily opt into `RBAC_EVM_LEGACY_TIMESTAMP_MESSAGE=true`
on the API during migration. These timestamp signatures can be replayed for
five minutes and lack site and owner binding. Keep this option off by default.
The API rejects future timestamps unless `RBAC_EVM_MAX_CLOCK_SKEW_IN_SECONDS`
allows a measured clock difference.

### Password registration and existing installations

[Administrator setup](../../../../../apps/api/README.md#creating-an-administrator)
locks the normalized email, resolves its inbound password Identity and restores
the linked Subject's missing grants and profile in a single transaction.
A detached Identity gets a new Subject. Without a matching sign-in method,
the command creates both records. Existing passwords and former Subjects
remain untouched. Remove the configured pair before permanently revoking
the role. The command issues no session.
HTTP registration and adding a password require an email challenge even when
the caller supplies the operator key.

1. Use `authenticationEmailAndPasswordRegistrationCode` with `data.login` and
   optional `data.roles` (an array of objects with a `slug`). The API returns
   HTTP 202 with `data.challengeId`, `expiresInSeconds` and `retryAfterSeconds`
   after SES accepts the message. Keep the current session. A visitor without
   a session sends `previousChallengeId` when requesting a replacement.
2. Call `authenticationEmailAndPasswordRegistration` in the same context with
   the same login, purpose and roles, plus `password`, `challengeId` and the
   six-digit `code`. The password must have at least eight characters and fit
   in 72 UTF-8 bytes. Only HTTP 201 issues a session. See
   [Session Credentials](#session-credentials) for each transport. A 400 for a spent or expired code requires a fresh request.
   A 401 requires checking the session. A 409 means the verified address
   already has a sign-in method. On 429, wait for `Retry-After`.

The default purpose is `registration`. For `add-password`, sign in to the
Google account first and use the address on its linked Identity. The API
checks the same Subject, address and Google account again on completion.
Adding a method leaves the Subject's roles and existing profile in place.

When requesting or resending a code, pass the current locale in the optional
`data.language` field. This also applies to both addresses during an email
change. [Notification Template](../../../notification/models/template/README.md#email-verification-codes)
selects the subject and body. Older clients use the project default. Switching
language between the request and confirmation leaves the code valid.

The code expires after ten minutes. One well-formed attempt for the matching
context spends it, even when the digits are wrong. Sends for an address and
purpose are at least 60 seconds apart. The Action payload stores HMACs keyed
by `RBAC_SECRET_KEY` for the request context, code and resend limit. It omits
the address, digits and password. Consumption removes the code and context
HMACs. Normal Action cleanup removes expired rows on later writes.

Before upgrading, check Google identities for missing provider account IDs
and ambiguous ownership. Resolve those cases with verified provider records
or assisted account recovery. Never infer a Google ID from an email match.
Keep existing passwords and stable Google IDs. No verification backfill is
required. Configure SES and Redis, run `npx nx run api:db:migrate` and
`npx nx run api:db:seed`, and deploy both registration steps together.
Review the new POST permission for `/registration/code` against project
restrictions, including Startup overrides. Check custom forms, SDKs and
redirects. A client missing the code gets 400. If the code route is missing,
stop registration and keep sign-in available.

For rollback, block both registration routes, direct Identity registration
and Google linking at ingress. Keep the protected Google callback or disable
Google sign-in until the fix is restored. Leave the nullable column in place.
Verify password sign-in on an existing account before reopening registration
with a compatible API and client.

### Password recovery and browser sign-in

After migrating a new database, run `npx nx run api:db:seed` to load the two
POST permissions for password recovery from the Permission dump. By default
both steps allow anonymous requests. Without its permission, a step returns 403,
even if the user already has a reset code.

To restrict recovery for the project, edit the permissions in **RBAC → Permissions**.
If you delete either permission, export the updated Permission dump before the
next seed. A seed restores any permission still present in the project's dump.

Browser sign-in uses `/{language}/rbac/subject/authentication/email-and-password`.
Registration, recovery email and password replacement use its `/registration`,
`/forgot-password` and `/reset-password` subpaths. Configure these four URLs in **Host → Pages**.
Link each Page to its layout and to the Host Widget for its RBAC form. Each
RBAC Widget renders the matching Subject form. The layout supplies the navbar
and footer. An unpublished or missing Page follows normal Host routing.
The default sign-in and registration links open the localized RBAC pages. After
success, the form uses `userStories.subjectAuthentication.redirect.success`
(`/` by default). A link can specify `returnTo` for a destination listed in
`userStories.subjectAuthentication.redirect.allowedReturnPaths`. A child project can
set either option in `libs/shared/configuration/src/lib/user-stories/subject-authentication/startup.ts`.

Recovery email uses Amazon SES and one Notification Template with the
`reset-password` variant. Its title is the email subject. Host renders a link
to the reset form on `NEXT_PUBLIC_HOST_SERVICE_URL`. The link is valid for one
hour and can be used once. Unknown addresses receive the same acknowledgement.

Guest and registered Subjects both use `variant="default"`. A JWT identifies a
visitor session; it does not establish that an account exists. The `me` response
adds `authenticated`, derived from the Subject's Identity links. This field is
session metadata and is not stored in the Subject table. The authentication
reader supplies `{ data, authenticated }` to its children. Account menus,
private workspace entry points and admin controls use that flag before loading
profiles or roles.

Email registration reuses the current visitor Subject identified by a verified
session token. Its Identity and registration roles are attached to that Subject,
and authentication completion creates its personal profile and ownership grants.
An existing account cannot be reused as a visitor for another registration.
Session initialization and `me` reads create no Social Profile. A visitor's
generated Subject slug is not displayed as an account name.

The client SDK saves the tokens and resets query state before completing email
registration or sign-in. Mounted session readers refetch before navigation,
including when registration keeps the visitor Subject and returns the same JWT.
Forms must preserve the active query subscriptions when authentication completes.
Subject view readers synchronize their browser cookie snapshot on mount and
when the requested Subject changes. A cookie written before the reader mounts
must be available even when the browser's cookie-change event has already fired.

- `POST /rbac/subjects/authentication/oauth/{provider}`: start OAuth flow (`google`).
- `GET /rbac/subjects/authentication/oauth/{provider}/callback`: OAuth provider callback.
- `POST /rbac/subjects/authentication/oauth/exchange`: exchange one-time code to JWT/refresh.

### Account email changes

- `POST /rbac/subjects/:id/identities/:identityId/email-change/code` sends a verification code through the Notification service. An empty data object requests a code for the current address; a new `email` requires the `verificationId` returned by verifying the current address.
- `POST /rbac/subjects/:id/identities/:identityId/email-change/verify` verifies `challengeId` and the six-digit `code`. Current-address verification returns a `verificationId`; new-address verification saves the email and returns the public Identity fields.

Each route has a method-specific Permission. The Subject must have an active
session and a single `default` link to the requested Identity. The service
rechecks that link when committing a change of address. Email codes expire after ten minutes, are stored as keyed hashes, and are consumed atomically. An incorrect code consumes that challenge; another code can be requested after the per-stage, one-minute sending limit. Password changes use the existing owner Identity update method with the current password and a new password; the form requires its repeated value before submitting.

### Purchase details

`GET /rbac/subjects/:id/ecommerce-module/orders?includePurchaseDetails=true`
returns optional `purchaseDetails` with totals and receipt File metadata. The
handler verifies the JWT Subject, filters by Subject→Order membership, and
postfilters the result before enriching it. Caller OR filters cannot widen
ownership. Effective Order, receipt-relation and File services run in the same
consistency snapshot, so their captured dependencies participate in recovery.
The flag is read directly from the request because the common query parser
retains only its standard parameters.

The account purchases reader owns this scoped SDK query. It passes each Order
and its details to `purchase-default` with `dataSource="props"`; that child
renders the supplied totals and receipt without querying generic Ecommerce
endpoints. Zero is a valid total, including a free subscription. Standalone
Ecommerce readers retain their own authorization requirements.

## Session Credentials

The six operations `init`, `refresh`, `ethereum-virtual-machine`, `oauth/exchange`,
`email-and-password/authentication` and `email-and-password/registration`
return HTTP 201 with `Cache-Control: no-store`. The registration code request
remains a separate HTTP 202 operation.

| Caller                    | Request                                                                                                        | Response                                                                |
| ------------------------- | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Browser SDK               | Sends credentials and `X-SPS-Session`. Renewal has no body.                                                    | `{ data: { jwt } }` and a host-only HttpOnly refresh cookie on the API. |
| Server SDK, including MCP | Omits the browser header and browser origin metadata. Renewal sends multipart `data` containing `{ refresh }`. | `{ data: { jwt, refresh } }`. The server manages both tokens.           |

The browser SDK generates a fresh 24-character CUID2 selector for each login
or guest initialization. Renewal keeps that selector. The API sets
`rbac.subject.refresh.<selector>` with `SameSite=Lax`, path
`/api/rbac/subjects/authentication` and the signed refresh expiry. It sets
`Secure` except on local HTTP loopback. Only renewal reads this credential.
A different selector cannot use it, even with a refresh token in the body.

The Host keeps the access JWT in the existing `rbac.subject.jwt` cookie.
Normal API requests still use `Authorization: Bearer <jwt>`. Only the
`X-RBAC-SECRET-KEY` header supplies the operator secret. The SDK stores a
public selector and a change identifier in `rbac.subject.session` in
localStorage. Neither grants access. Session events contain operation
metadata. The diagnostic snapshot is never a session source.

A new login retires previous cookies present in its request. Each tab checks
the current session before applying a response. A late Set-Cookie can leave
an unselected cookie until its expiry or the next login. It cannot replace a
different login's cookie. Logout deletes the selected cookie even if access
has expired. Global revocation still requires valid access. See
[Logout and revocation](#logout-and-revocation). A generic 401 asks the
session owner to recheck `me`. Rejection of the current access triggers
renewal when a selector exists. Rejection of renewal clears that session.
Network failures allow a retry on focus or reconnection.

### Upgrade and rollback for Startup projects

1. Configure `NEXT_PUBLIC_HOST_SERVICE_URL` on the API and
   `NEXT_PUBLIC_API_SERVICE_URL` on Host. Use the same hostname for local
   ports, for example `http://localhost:3000` and `http://localhost:4000`.
   In production use HTTPS on one site, such as `app.example.org` and
   `api.example.org`. If the services are on unrelated sites, expose the
   API under the Host site through the deployment proxy. Keep the public
   authentication path and Google callback on that API endpoint. The OAuth
   query compatibility flag only affects the one-time exchange code.
2. Forward cookies, Set-Cookie, Origin, Sec-Fetch-Site and X-SPS-Session.
   If `API_CORS_ALLOWED_ORIGINS` is set, list each trusted browser origin
   exactly, including its scheme and non-default port. Otherwise the session
   handler trusts only the configured Host origin. A same-origin request
   without Origin needs `Sec-Fetch-Site: same-origin`. An untrusted origin
   or missing selector on a browser request returns 403 before issuance.
3. Deploy the API first and roll out Host immediately after it. Reload old
   tabs. Old browser SDKs cannot issue or renew on the upgraded API. Update
   Startup overrides of the six operations and logout together. Delegate
   to the inherited browser SDK, preserve `browserSession` when wrapping
   the server SDK and call the browser renewal mutation with `{}`. Read
   `sessionId` instead of `refresh` from `readAuthenticationTokens()`.
   Do not log request headers, cookies, credentials or session results.
4. The new client removes the legacy refresh entry and diagnostic copies
   without exchanging them. A valid access JWT remains usable until expiry
   or revocation. Sign in again using a linked method. Compare the Subject
   ID, authenticated state, roles, profile, orders and identity links before
   and after. No account data migration or registration is required. An
   old guest may lose access to an unfinished cart. Verify new guest renewal
   in a second tab, logout during renewal, and the MCP exchange.
5. For rollback restore a matching Host and API and reload both tabs.
   Removed credentials are not restored. Expect another sign-in. Retire
   `removeLegacyAuthenticationStorage` separately once all installations
   have upgraded. Keep normal expiry and logout handling.

## Rate limits

The API limits writes by default. `ApiRateLimitMiddleware` applies to new and
existing routes before body parsing and permission checks. All methods except
`GET`, `HEAD` and `OPTIONS` spend the write budgets, including `POST`, `PUT`,
`PATCH` and `DELETE`. A controller's cache headers have no effect on admission.
Blank `API_RATE_LIMIT_*` values use the defaults below.

Ordinary reads, public files, WebSocket upgrades, `GET /authentication/me` and
`GET /authentication/is-authorized` skip the write counters and their JWT lookup.
Session initialization and the OAuth callback have their own GET limits.
The operator credential guard still checks submitted secrets on any method.

Every visitor write spends an IP budget. A valid access JWT also spends a Subject
budget. RBAC resolves the Subject and checks token type, expiry and logout
revocation using its existing service. Changing devices, refreshing a JWT or
changing social profiles does not create a new Subject budget. An invalid token
cannot assign another Subject's ID to a counter. The Subject budget uses only the Authorization
header, including when the browser also sends a session cookie. Requests bearing the verified operator secret are
exempt from the general visitor budgets, so nested server SDK calls do not
exhaust one budget for the entire application. The separate wrong-secret guard
still applies.

| Budget              | Default | Environment variable                |
| ------------------- | ------- | ----------------------------------- |
| IP, 10 seconds      | 100000  | `API_RATE_LIMIT_BURST_PER_ADDRESS`  |
| IP, minute          | 600000  | `API_RATE_LIMIT_MINUTE_PER_ADDRESS` |
| Subject, 10 seconds | 20000   | `API_RATE_LIMIT_BURST_PER_SUBJECT`  |
| Subject, minute     | 120000  | `API_RATE_LIMIT_MINUTE_PER_SUBJECT` |

The defaults allow high volumes of writes. Tune them against actual write
traffic, including shared addresses, batch edits and client consistency checks.
Set overrides in `apps/api/.env` locally or `tools/deployer/.env` for deployment,
then restart or redeploy API. Requests near a fixed window boundary can spend
two budgets in quick succession. The minute budget also counts writes rejected
by the short window.

Each API process keeps its own counters in memory. Restarting clears them and
adding replicas increases the effective budget across the installation. Each
rule tracks up to 10,000 keys per window. Additional keys share one overflow
counter until the window expires. A timer releases the window even when
traffic stops. IPv4-mapped addresses are normalized, IPv6 clients share a /64
budget and unknown peers share a fallback budget.

An exhausted budget returns HTTP 429 with `Retry-After` and
`Cache-Control: no-store`. The Subject stays active. Redis can still store
security summaries independently of the admission decision. Middleware
consumers can explicitly inject a shared counter store. Use
`RBAC_RATE_LIMIT_ENABLED=false` only for controlled tests because it disables
both write and authentication limits.

Authentication retains stricter, independent windows of
`RBAC_RATE_LIMIT_WINDOW_IN_SECONDS` (default 60):

| Routes under `/api/rbac/subjects/authentication`     | Counter                        | Default                        |
| ---------------------------------------------------- | ------------------------------ | ------------------------------ |
| `POST /email-and-password/authentication`            | IP: all calls; login: failures | 20 / 10, plus 50 failures/hour |
| `POST /email-and-password/forgot-password`           | IP and normalized email        | 20 / 10                        |
| Registration code and verification                   | IP and normalized login        | 20 / 10                        |
| Reset password, Ethereum authentication, OAuth steps | IP per operation               | 20                             |
| Init and refresh                                     | IP                             | 60                             |
| Wrong operator secret on any protected route         | IP                             | 10                             |

Settings are `RBAC_RATE_LIMIT_CREDENTIAL_ATTEMPTS_PER_ADDRESS`,
`RBAC_RATE_LIMIT_CREDENTIAL_ATTEMPTS_PER_ACCOUNT`,
`RBAC_RATE_LIMIT_SESSION_ATTEMPTS_PER_ADDRESS` and
`RBAC_RATE_LIMIT_OPERATOR_SECRET_FAILURES_PER_ADDRESS`. Each route has its own
counters. Private and loopback addresses are counted too. Login gives the same
401 for an unknown account and a wrong password. Forgot-password returns
201 `{ data: { ok: true } }` for every address. Registration still reports an
existing identity; address confirmation is tracked in #280.

Password authentication reserves both slots in memory before checking
credentials. Parallel checks count toward both limits. HTTP 401 keeps the
failed attempt. Success, validation errors and server failures release only
their own reservation. Repeated completions have no effect. The address budget
counts every request, including successful logins.

`RBAC_RATE_LIMIT_PASSWORD_FAILURES_PER_HOUR` defaults to 50. The short login
budget uses `RBAC_RATE_LIMIT_CREDENTIAL_ATTEMPTS_PER_ACCOUNT` (10) and
`RBAC_RATE_LIMIT_WINDOW_IN_SECONDS` (60 seconds). Windows start with activity.
Rejections never extend them. A successful check frees an entry with no other
pending checks or failures. Expired entries are removed on access and once a
minute while idle. At 50,000 tracked logins per process, new login keys receive
429 until space opens. Existing entries keep their limits.

Fifty failures/hour slows sustained guessing against one login by twelve times
compared with ten/minute. It allows several rounds of ordinary typing mistakes,
but cannot protect a known or easily guessed password. The same login is counted
across IPs, and unknown logins behave identically. An attacker who knows a login
can still exhaust its temporary password budget. Existing sessions, refresh and
other login methods retain their own budgets; this does not revoke them or write
a permanent account ban. MFA and compromised-password screening are separate
protections. See the [OWASP authentication guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)
for the account-lockout tradeoff. These defaults are an SPS policy, not a claim of
NIST compliance.

### Administrator security summaries

API middleware increments aggregate counters in Redis. The default summary covers
15 minutes and contains counts of wrong passwords, successful logins after a
failure, and first limit crossings for authentication, operator secrets and the
general API. Crossings count exhausted windows, not every rejected request or
unique people. No submitted login, password, token, request body or IP is included.

The existing Agent `rbac-module-subjects-check` action calls the operator-protected
Subject `POST /check` each minute through Broadcast. Subject dispatches the latest
closed summary before checking orders. Reporting failures do not stop the order
check. There is no additional timer and no Notification import into middleware.
The action must remain scheduled in the installation's Agent data, and the
normal Agent cron trigger must be running.

| Setting                                   | Default | Meaning                                                    |
| ----------------------------------------- | ------- | ---------------------------------------------------------- |
| `SECURITY_NOTIFICATIONS_ENABLED`          | `true`  | Collect and deliver summaries                              |
| `SECURITY_NOTIFICATION_WINDOW_IN_SECONDS` | `900`   | Summary interval, 60–3600 seconds                          |
| `SECURITY_NOTIFICATION_FAILURE_THRESHOLD` | `20`    | Wrong passwords needed to notify when no limit was crossed |

Any recorded limit crossing also triggers a summary. A single failed password
without a limit crossing does not send an alert. All three settings and the new
hourly password budget are forwarded by local deployment and both Actions
environments. Set them in `apps/api/.env` locally or `tools/deployer/.env` when
deploying, then restart API. In Actions use the matching repository Secrets;
preview names have the `PREVIEW_` prefix.

Subject resolves current `admin` role assignments and their linked Identities at
delivery time, with a maximum of 20 administrators per run. A configured Telegram
bot and linked Telegram identity are preferred. A configured SES sender and linked
email are used when Telegram is absent or fails. Admin contacts must be maintained
by the installation owner; the legacy email identity does not itself prove email
ownership. Delivery credentials remain the existing Notification configuration.

Security summaries require a Notification Topic with slug `security` and at
least one Template with a title and a matching delivery channel. Default variants:

| Channel  | Template slug               | Variant            |
| -------- | --------------------------- | ------------------ |
| Telegram | `security-summary-telegram` | `content-telegram` |
| Email    | `security-summary-email`    | `content-email`    |

A project may select its own Host variant instead. It receives the same summary
payload and optional saved Content; delivery limits do not depend on the variant
name. Default `content-*` variants require Content.

Set Title and content in Admin v2 → Notification → Template. The Settings page
(`/ru/admin/settings` or `/en/admin/settings`) provides the exact records, an
example body and links to their forms. Nothing is created automatically. Missing
Topic or usable templates skips delivery with
`security.summary.configuration-missing`; rate limiting and server logs remain
active. Removing a channel's template disables that channel. The delivery job
does not fall back to a hardcoded message.

Template data contains `project`, `incidentId`, `start` and `end` (UTC ISO
timestamps), and `counts` for `password-failed`, `password-limited`,
`password-recovered`, `auth-limited`, `operator-mismatch`, `operator-limited`,
`api-limited`. Absent counters are zero. Passwords, tokens, attempted logins and
raw IP addresses are excluded. Each notification links to its Topic and attempted
Templates using the ordinary Notification relations and the shared provider.

One private Broadcast message, `security-summary` in `security-notifications`,
coordinates all replicas. Each summary has at most three worker attempts and each
recipient at most three transport calls, including fallback. Calls have a
five-second timeout. Notification records have a stable internal UUID per period
and Subject; an already sent record prevents another delivery through either
channel. The public CRUD path still generates its own IDs. Private queue payloads
are excluded from ordinary Broadcast reads.

The generic internal `Notification.sendBounded` operation owns the shared retry
budget and calls the regular `provider`/Template renderer. Its caller must hold
the Broadcast lease. Records use `sending`, `error` or `sent`, never `new`, so
Topic `send-all` cannot bypass the bounded retry policy. Both the email and
Telegram templates are restricted to one rendered message per attempt.

The next period replaces an undelivered old summary. A prolonged outage does not
create an increasing queue or replay old periods on recovery; summaries are
best-effort alerts and server logs remain the diagnostic record. Redis retains
only recent aggregate buckets. A crash after a provider accepted a message but
before PostgreSQL recorded success can still cause a duplicate notification.

Delivery outcomes appear in server logs as `security.summary.delivery`,
`security.summary.delivery-failed` or `security.summary.dispatch-failed`. A missing
admin contact produces a delivery record with `recipients: 0`. Redis reporting
failures use `security.summary.unavailable`, throttled to once/minute/process.
Notification stores `sending-security`, `sent` or `error`, the period, counts and
attempt count; these records never enter the generic `new` notification sender.
Read production logs using the commands in [the deployer guide](../../../../../tools/deployer/README.md#finding-an-api-error).

`RBAC_RATE_LIMIT_TRUSTED_PROXY_CIDRS` is a comma-separated list of proxy networks.
Direct API development trusts none. The reader starts with Bun's socket peer,
walks `X-Forwarded-For` from right to left, and stops at the first untrusted IP.
It never trusts an arbitrary client's header or skips private addresses. See
[API admission and proxy addresses](../../../../../tools/deployer/README.md#api-admission-and-proxy-addresses)
for deployment and log queries.

## Anonymous Session Lifecycle

A subject and a JWT are issued on the first visit, including public browsing,
so visitor actions can be recorded from the first request.

`GET /rbac/subjects/authentication/init` reuses a session instead of creating
one whenever the request carries a token this installation signed in the
`Authorization` header and the subject in that token still exists. A request with no token, with a malformed or expired
token, or with a token for a deleted subject creates a subject, so first-visit
creation is unchanged.

`init` with reuse and `POST /rbac/subjects/authentication/refresh` record
activity by touching `updatedAt`, at most once per activity interval. Retention
reads that column, which is why a returning visitor is never treated as
abandoned.

`POST /rbac/subjects/delete-anonymous` (secret key only, called by the
`rbac-module-subjects-delete-anonymous` agent) deletes one bounded batch of
inactive anonymous subjects and returns scanned, deleted, failed and
retained-by-reason counts. A subject is kept when it is not the `default`
variant or when it has one of these relations: an identity, an ecommerce order,
a social profile, a role, or a Billing wallet. A project adds its own
blockers by overriding `anonymousSubjectRetentionBlockers` in its `startup`
subject service.

- `RBAC_ANONYMOUS_SUBJECT_ACTIVITY_INTERVAL_IN_SECONDS`: minimum interval
  between two activity writes for one subject (default `3600`).
- `RBAC_ANONYMOUS_SUBJECT_RETENTION_IN_SECONDS`: inactivity after which an
  anonymous subject without blockers becomes eligible for deletion (default
  `2592000`, 30 days). It is independent of the token lifetimes.
- `RBAC_ANONYMOUS_SUBJECT_CLEANUP_BATCH_SIZE`: subjects examined per cleanup
  run (default `500`). A larger backlog drains over consecutive runs.

## Session Tokens

Every token the framework signs for a subject carries `exp`, `iat`, a unique
`jti`, its type in `typ`, and `subject: { id }`. The subject row is never
copied into a token; `me` reads it from the database.

- An access token (`typ: "access"`, `RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS`)
  authorizes requests. The is-authorized check, `me`, `logout`, session reuse
  in `init`, the source subject of the OAuth link flow and route billing accept
  only access tokens.
- A refresh token (`typ: "refresh"`,
  `RBAC_JWT_REFRESH_TOKEN_LIFETIME_IN_SECONDS`, or
  `RBAC_ANONYMOUS_JWT_REFRESH_TOKEN_LIFETIME_IN_SECONDS` from `init`) is
  accepted only by `POST /rbac/subjects/authentication/refresh`.
- A token without `typ` was signed before token types existed. It is accepted
  as either type until it expires, so sessions survive the upgrade; the last of
  them expires within the longest configured refresh lifetime after the deploy
  (28 days with the defaults). No framework code signs such tokens any more.
- Code that signs a subject token, including project code, calls `signJwt`
  from `@sps/backend-utils` with the subject id, the type and a lifetime. The
  Telegram bot, the agent module and the subject's internal calls sign access
  tokens this way.
- `jti` makes every token unique; nothing consults it yet.

### Logout and revocation

The direct `GET /rbac/subjects/:id` owner read resolves the caller through
`me` before applying ownership or role permissions. It rejects refresh tokens,
revoked access tokens and tokens for deleted subjects, including requests
forwarded by MCP. Operator reads retain their separate secret-key check.

`logout` writes `tokensValidAfter` for the subject of the presented access
token. Every token of that subject signed in or before that second is refused
from then on with 401 `Authentication error. Token revoked`, on every device:
logout ends all sessions of the subject, including the token an MCP connector
stored, which then has to be authorized again. The Telegram bot and the agent
module sign a new token for every call and are not affected after that second.
A token signed later in the same second as the logout is refused as well,
because `iat` has one-second resolution. `init` answers a revoked token with a
new subject, and the browser clears a revoked session and starts an anonymous
one.

A logout without a token, or with an invalid, expired or refresh token, revokes
nothing and still answers `{ ok: true }`. An already revoked token revokes
nothing either, so an old token cannot end sessions started after the logout
that revoked it.

After logout commits, each API instance checks the current `tokensValidAfter`
when authorizing the next request. The middleware keeps no token or decision
cache. Logout has no per-process invalidation step.

The public Subject SDK exposes the public fields in `IModel`. Both ordinary
record responses and `authentication/me` omit the revocation mark. Session
services use the stored Subject schema when validating access and refresh
tokens.

## OAuth Configuration

- `RBAC_OAUTH_GOOGLE_CLIENT_ID`: Google OAuth client id.
- `RBAC_OAUTH_GOOGLE_CLIENT_SECRET`: Google OAuth client secret.
- `RBAC_OAUTH_GOOGLE_REDIRECT_URI`: optional explicit callback URI (fallback is `${API_SERVICE_URL}/api/rbac/subjects/authentication/oauth/google/callback`).
- `RBAC_OAUTH_SUCCESS_REDIRECT_PATH`: host path used after successful callback/exchange handoff (default `/`). It is validated like any other redirect target; a value that does not resolve to a path on `NEXT_PUBLIC_HOST_SERVICE_URL` falls back to `/`.
- `RBAC_OAUTH_STATE_LIFETIME_IN_SECONDS`: OAuth state TTL (default `600`).
- `RBAC_OAUTH_EXCHANGE_LIFETIME_IN_SECONDS`: OAuth exchange code TTL (default `120`).
- `RBAC_OAUTH_EXCHANGE_CODE_IN_QUERY`: compatibility knob, default `false`. The exchange code is a session-granting credential, so it travels in the HttpOnly `rbac.oauth.exchange-code` cookie. Set it to `true` for one release if the API and the host are on different registrable domains, where a `SameSite=Lax` cookie is not sent with the exchange POST: the callback then also puts the code in the `code` query parameter and the exchange route accepts it from the request body.

## OAuth Redirect Targets

- A redirect target is accepted only when it resolves to a path on `NEXT_PUBLIC_HOST_SERVICE_URL`. `//host`, `/\host` and absolute URLs on another origin all fall back to `RBAC_OAUTH_SUCCESS_REDIRECT_PATH`.
- The target is validated when it is stored at start and again when it is used at callback, so a row written before this rule existed cannot redirect off-origin either.
- A project that genuinely returns to a second origin overrides `getAllowedRedirectOrigins()` on the OAuth start and callback services in the `startup` layer.

## OAuth Subject Resolution Rules

- OAuth callback stores temporary data in `rbac.action` records (`oauth-state`, `oauth-exchange`) and consumes them to prevent replay. Consumption is a conditional update (`POST /rbac/actions/{id}/consume`), so two requests holding the same state or the same code cannot both proceed. The exchange row is consumed before any token is signed.
- Returning Google users keep the Subject linked to their stable Google `sub`.
  An email match alone never transfers an Identity. A new Google ID matching
  an existing address requires sign-in with the existing method first. With
  no match, sign-in reuses an eligible visitor or creates a new Subject.
- For `flow=link`, verify the current password address in account settings.
  Submit the owner's access token, `identityId` and `verificationId` at OAuth
  start. The callback checks token expiry and revocation, ownership and the
  matching address before claiming the one-use proof. A successful link
  returns `?oauthLinked=google` and preserves the current session.
- Callback redirects to a path on the host origin with either:

1. `?oauthExchange=<provider>` on success, with the code in the HttpOnly `rbac.oauth.exchange-code` cookie. `?code=<oauth-exchange-action-id>` is added as well while `RBAC_OAUTH_EXCHANGE_CODE_IN_QUERY` is on.
2. `?oauthError=<error-code>` on failure.

## Ecommerce Order Fulfilment

The Agent runs the Subject order check regularly. Before granting a product role or posting a wallet deposit, the Subject service locks the order, reloads its payment records and looks for a linked `succeeded` Payment Intent with a `paid` Invoice. Without that pair the order stays pending fulfilment. The API logs its order ID, status and subject ID. Each process suppresses repeat reports for 24 hours while the entry remains among its 10,000 cached keys.

A confirmed one-off order moves from `paid` to `approving`. A subscription moves to `delivering` when its first period is accepted. Each renewal requires a newer paid Invoice on a successful intent for that order. A removed role stays revoked.

Canceling an unpaid attempt preserves the Subject's existing role grants. When a paid subscription replaces another plan, the previous plan is marked for cancellation after the new plan's first paid period is accepted. Its existing paid period keeps its original end date.

### Order payment callbacks

Providers send callbacks to `POST /api/rbac/subjects/ecommerce-module/orders/payment-intents/:provider/webhook`.
The provider segment selects the verifier. The verified invoice and saved
payment allocations identify the order, its lines and the buyer. Providers
do not supply a Subject ID or use a buyer session. The operator credential is
required for the corresponding `/:uuid/providers/:provider` dispatch and `/:uuid/check`
endpoints. Buyers continue to use their own order's checkout and history.

When upgrading an existing installation, edit the URL on each existing webhook
Permission before seeding. Keep its ID and role links. The Permission seed
looks up records by method and path. On a fresh install the seed supplies the
new paths. Register the Subject callback URL with each external payment provider.
The deployer builds the Payselection callback URL from the public API domain
and the configured account's route (`payselection` or `payselection-international`).
Payselection signs the exact registered URL. If the merchant uses a custom address,
set `PAYSELECTION_WEBHOOK_URL` (RUB) or `PAYSELECTION_INT_WEBHOOK_URL` in the
deployer environment. The API reads `PAYSELECTION_RUB_WEBHOOK_URL` and
`PAYSELECTION_INT_WEBHOOK_URL`. Enable each registered route's provider name
in `ALLOWED_BILLING_SERVICE_PROVIDERS`. Switch Telegram
and the API to the same release. Existing payment IDs and invoice links are
preserved. Replay any notifications the provider retained during the switch
and check the resulting order status. Existing 24-hour Observer registrations
for the former URL expire normally. Run the regular order and Subject checks
after the switch to fulfil payments whose original notification was missed.

### Recording an offline payment

After verifying the payment, record the paid Invoice and its successful Payment Intent in Billing. The intent must be linked to the Order and its payment currency, with the amount and terms of that purchase. The Invoice must be linked to that intent. If the order already has these records, update their statuses. The regular order check can advance a paying order to `paid`, and the Subject check can then grant the purchase.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant.
- `slug`: URL-friendly unique identifier.
- `tokensValidAfter`: revocation mark written by logout; tokens of the subject signed in or before its second are refused. Empty until the first logout.

## Telegram command topics

Telegram command topics use the bot and update IDs as their request identity.
The Subject records the attempt before calling Telegram and saves Telegram's
topic ID before linking its Social thread. A lost provider response leaves an
Action for reconciliation. Retrying within seven days reuses a confirmed
topic. Telegram message retries check the chat, thread, sender and submitted
content before reusing a saved message.

## Telegram Personal AI Agent

Telegram bootstrap maintains two different RBAC subjects for one user:

1. The authenticated owner subject linked to `rbac.identity(provider="telegram")`.
2. A dedicated `rbac.subject.variant="agent"` whose deterministic slug is
   `telegram-personal-ai-agent-<owner-subject-id>`.

The agent subject owns exactly one
`social.profile.variant="artificial-intelligence"` with the same deterministic
slug. The initial profile has empty title-independent instructions and no
Knowledge Source relations; it allows the `singlepagestartup` MCP server and
can be enriched later through the normal profile Knowledge and Skill APIs.

Telegram messages do not select a reply profile. Agent dispatches every
`social.profile.variant="artificial-intelligence"` or system `agent` profile
connected to the chat; AI handlers skip Telegram commands while the
`telegram-bot` profile processes them.

During bootstrap, the personal AI profile and system `telegram-bot` profile are
connected when missing. Existing manually connected AI profiles remain chat
participants, and only duplicate relations for the same profile are removed.

### Subject-scoped assistant management API

A signed-in person uses their own active profile in the selected chat.
For a personal assistant, verify the chat owner, both memberships, the
human Subject’s `assistant` link to the target profile and its technical
agent identity. A store owner can write from the employee page or invite the
employee into a new private chat with an empty discussion. The invitation uses
the employee’s existing Social profile. The server verifies both memberships,
the chat owner and the current `owner` and `crm-agent` links to the same store.
The owner's explicit `Запомни` instruction saves knowledge for the employee.
Ordinary messages stay in that discussion. Before each direct reply, the
server reads the employee’s current name, profile description and linked
skills. The model receives the description as its role and the first 12
eligible skills in profile order, with up to 2,000 characters per skill
description. Changes apply to the next reply in the same discussion.

The employee can also consult their sources and the requesting manager’s
personal notes.
A Decision selects whether to search, then checks any matches for relevance.
Subject rechecks the source links, audience and content versions before
including the selected excerpts in the reply context. See
[direct employee messages](../execution/README.md#direct-employee-messages).

Inviting a personal agent to a group gives participants no editing rights. Only the agent uses its identity as sender.

The [thread-to-task relation](../../../social/relations/threads-to-crm-module-tasks/README.md)
identifies an order discussion. The task supplies its assigned employee and
primary funnel. This applies when the buyer also owns the store. A direct
employee conversation has no task. Each paid call gets a separate
[Execution](../execution/README.md#direct-employee-messages).

Registration and Telegram bootstrap create the relevant links. Opening
knowledge, inviting a profile or reading a list never provisions a management
role. For existing accounts, follow the
[profile assignment checks](../../relations/subjects-to-social-module-profiles/README.md)
before restoring a missing link. Review
[shared and private skills](../../../social/models/skill/README.md) separately.
Use the Subject routes in [OpenAPI](sdk/model/src/lib/paths.yaml). Each action
has its own method and path. The middleware checks the current relationships
even when an old Permission still matches the path.

Linked Skills and Knowledge Sources accept bounded `limit` and `offset`
queries while keeping the existing plain-array response. Available Skills are
ordered, searchable, paginated, and exclude skills already linked to the target
profile. Linking is idempotent. Unlinking deletes only the profile-to-skill
relation and never the global `social.skill` record.

Profile updates remain limited to the existing allowlist, including supported
`allowedMcpServerIds`; unknown stored MCP identifiers are preserved rather than
being exposed as arbitrary connections. Avatar input follows the canonical
Social message attachment to File Storage and the existing profile-avatar
action. Knowledge create/update/reindex contracts are unchanged, and deletion
requires the Agent conversation's fresh confirmation revision before the RBAC
delete action is called.

### Subject Profile collection

`GET /api/rbac/subjects/:id/social-module/profiles` returns only Profiles explicitly owned by that Subject. Caller filters apply within this scope; shared Chat membership does not grant ownership.

### Publishing an Article

`POST /api/rbac/subjects/:id/blog-module/articles` requires the current Subject's JWT and a registered human Identity. Its strict JSON envelope contains `data.requestId`, localized `title` and TipTap-serialized `description`, optional localized `subtitle`, and an optional `categoryId`. The server chooses the caller's personal Social Profile and atomically creates Article, ownership, authorship and optional category links. A retry with the same request UUID and unchanged payload returns the same Article; a changed or foreign request conflicts. This operation publishes immediately.

Public author URLs use `/authors/<Social Profile UUID>`. Social's `authors`, `authors/count` and `authors/:id` reads expose allowlisted author presentation and explicitly linked Articles/Products. They omit private Profile handles, Subject IDs and AI workspace data. Standard Profile reads follow RBAC Permissions: an exact public GET Permission can open one Profile without opening its collection or other IDs. No separate administrative Profile middleware overrides that decision. Account settings use the existing Subject scope. Authorized Chat reads carry current participant and historical sender/actor presentation, including avatars, within their Chat scope.

## Variants

- `me-social-module-profile-list-settings`, `me-social-module-profile-id-update` and `me-social-module-profile-id-avatar-update`: personal Profile reader, text mutation and avatar actions composed in Social Profile settings.
- `me-identity-list-settings` and `me-identity-id-settings`: connected identity reader and per-identity settings actions.
- `authentication-email-and-password-form-default` handles sign-in, registration and password recovery through its mode. Project redirect settings live in `user-stories/subject-authentication/startup.ts`.
- `me-crm-module-form-request-create` submits a request for the CRM form linked to the Widget.

- `default`: renders linked identity email and a profile link.
- `agent`: non-human execution subject linked to an AI or system social profile.
- `overview-default`: subject overview with identities and social profile summary.
- `authentication-init-default`: initializes authentication context.
- `authentication-select-method-default`: select authentication method UI.
- `authentication-button-default`: auth action button.
- `authentication-email-and-password-authentication-form-default`: login form.
- `authentication-email-and-password-registration-form-default`: registration form.
- `authentication-email-and-password-forgot-password-form-default`: forgot password form.
- `authentication-email-and-password-reset-password-form-default`: reset password form.
- `authentication-logout-action-default`: logout action handler.
- `authentication-logout-button-default`: logout button.
- `authentication-is-authorized-wrapper-default`: authorization guard wrapper.
- `authentication-ethereum-virtual-machine-default`: EVM authentication flow.
- `authentication-me-default`: current subject info view.
- `identity-settings-default`: identity settings form.
- `get-emails`: helper to fetch identity emails.
- `crm-module-form-request-create`: create CRM form request.
- `me-ecommerce-module-product-cart-default`: current-Subject cart product actions.
- `me-ecommerce-module-product-checkout-default`: current-Subject product checkout flow.
- `ecommerce-module-order-create-default`: create order action.
- `ecommerce-module-order-update-default`: update order action.
- `ecommerce-module-order-delete-default`: delete order action.
- `ecommerce-module-order-checkout-default`: order checkout flow.
- `ecommerce-module-order-list-default`: list orders for subject.
- `me-ecommerce-module-order-list`: the current Subject’s purchase history, receipt links and payment retry for eligible orders. The order collection accepts query filters. Without filters it returns the active cart (`type=cart`, `status=new`).
- `ecommerce-module-order-list-orders-to-products-default`: list the lines of the subject's orders with their totals.
- `ecommerce-module-order-list-checkout-default`: list orders in checkout context.
- `ecommerce-module-order-list-quantity-default`: list order quantities.
- `ecommerce-module-order-list-total-default`: list order totals.
- `social-module-profile-list-overview-default`: overview list of social profiles.
- `social-module-profile-chat-list-default`: list chats for a profile.
- `social-module-profile-chat-overview-default`: chat overview wrapper.
- `find`: data-fetch wrapper for querying subjects.
- `admin-form`: admin create/edit form for subjects.
- `admin-select-input`: admin select input for choosing a subject.
- `admin-table`: admin table listing subjects.
- `admin-table-row`: admin row showing subject fields.

### Personal profile settings

`GET /api/rbac/subjects/:id/social-module/profiles` returns only Profiles
directly linked to that Subject. With no matching Profiles it returns `[]`.
The Subject can read its own collection through its private owner role.

Successful registration creates one personal Profile and its `default` link
before returning authentication credentials. Repeated authentication preserves
that Profile. Its initial display name comes from the generated Subject slug;
the Profile slug and admin title are assigned without user input. Existing
personal names are preserved.

The private owner role also grants GET of the current Subject record by its
concrete ID, so standard SPS readers can load that record without access to the
Subject collection.

Sign-in methods use `GET /api/rbac/subjects/:id/identities`. An owner check
protects the route, and the authentication flow grants access only to the
concrete Subject path. Email and password updates use the corresponding owned
Identity PATCH route. That handler accepts only email or current/new passwords
and returns the saved Identity through its output schema; it never echoes
submitted passwords. Forms use the loaded Identity data and do not query the
general Identity collection again.

Personal Profile and avatar changes use the Subject routes with the current
owner check. A profile-specific read grant cannot authorize a change.
If more than one personal profile qualifies during sign-in, the account
keeps its existing links. Bootstrap grants only account reads until a
single personal profile can be identified. No slug selects the owner.
The avatar reader returns only the selected Profile's file and relation.
RBAC passes that file into the Social Profile avatar view, so account controls
do not need access to general file or relation collections. Profile, Identity
and avatar mutations patch their acting client's caches and retain WebSocket
invalidation. Successful email and password edits close their dialogs. Account data
updates without a page reload.

Social chat and thread lists include `lastMessageAt` and `unreadCount`.
Messages received after unread tracking begins count toward the badge. A
chat’s badge sums its threads. The last message time includes earlier history.

`POST /api/rbac/subjects/:id/social-module/chats/:socialModuleChatId/threads/:socialModuleThreadId/read`
records a receipt for the supplied `messageId` and `profileId`. The Subject
must own the Profile, and the Profile must be a participant in the chat. The
message must be visible in the specified thread. Older clients may omit the
Profile ID when the Subject has exactly one eligible Profile in the chat.
The response includes the remaining unread counts for that Profile in the
thread and chat.

The web chat records a receipt when a message intersects the viewport of the
focused tab. Scrolling past a message leaves it unread. Reopening a message
reuses its existing receipt. Senders see one check after the message is saved
and two when another Profile has read it. Clicking the checks or right-clicking
the message shows the readers and their first read times.

The thread presence endpoint returns website availability for human Profiles
visible to the requesting member. A human Subject's active WebSocket makes
each of their Profiles in that discussion available. Heartbeats confirm the
connection, and closing the last tab takes the Subject offline. The UI refreshes
presence every ten seconds while the chat is visible. A silent connection
expires after 45 seconds. Notification checks delivery separately by waiting
for a socket write acknowledgement.

### OpenRouter decisions and automatic replies

AI Chat and Telegram dispatch paid model calls through pending CRM work. Each request reserves its authorized USD amount on the selected bank account. If the account cannot cover the hold or the request exceeds its limit, the agent reports the payment issue in the original chat or thread.

For a customer-funded order, settlement debits the customer's approved account once, credits the shop's revenue account, then pays the assigned agent from those proceeds. The shop retains its agreed markup. For store-funded work the shop pays the agent directly from its USD work-funding account. The actor who triggered the request remains identified on the receipt.

Explicit memory commands and responses to order or stage approval prompts are handled locally. A subsequent paid model call requires its own reservation.

The store owner configures OpenRouter or OpenAI on a technical Subject. The chat reads the model bindings for its active CRM task. The worker reserves the published maximum, records the provider and model on an attempt, and stores metered usage. The OpenAI text adapter calculates USD using the rates saved with the attempt. OpenRouter reports a generation cost. The assigned employee contributes its profile and knowledge. The buyer contributes authorized personal memory scoped to the customer, store and project.

### Thread context and exact working drafts

Employee and CRM replies use [Execution context management](../execution/README.md#context-in-employee-and-crm-chats).
The separate experimental `socialModuleProfileAiContextCreate` method remains
available on the public Subject service. `createSocialModuleProfileAiContextService` is the protected
factory for startup overrides. Its `IAiContextService` return contract permits
project implementations without inheriting internal state. Social supplies persisted messages and generic
Thread metadata; RBAC owns the versioned `rbacAiThreadContext` contract, with a
separate state for each replying Profile.

`RBAC_AI_CONTEXT_MODE=full|compact` controls assembly. Keep the default
`full` until both modes complete the visual task. The trial used one
24-message thread with 13 attachments and `openai/gpt-6.1-sol`. Across
11 completed pairs, `compact` used 80.52% fewer Credits. All 12 compact
tasks passed. The $5 reservation guard stopped the full visual run.
The trial covered the shared backend. It did not exercise the AI Chat UI
or Telegram transport. See
[the experiment report](https://github.com/singlepagestartup/singlepagestartup/blob/b2330c3c3ead401ff6edec0d31093712d3dcf5bd/thoughts/shared/research/singlepage/2026-10-14-ai-chat-context-experiment.md).

In `compact`, the last three completed user/assistant exchanges and the current
request retain their exact text. Older history is summarized when unsummarized
text reaches 8,000 estimated tokens. Each summary call processes at most 16,000
estimated text tokens, requests at most 2,048 output tokens, and aims for a
1,000-token summary. Unprocessed messages stay in the request. The normal
request budget is 12,000 estimated tokens, including instructions and tool
schemas; initial Knowledge excerpts use up to 3,000. An exact document or
unsummarized history can exceed that soft budget. The model's physical window
produces a request to work on a document section, without cutting its text.

Text estimates use `js-tiktoken`, `o200k_base`, and a 20% margin. Original media
parts are counted separately; this estimate does not predict image token usage.
Provider usage, cache and reasoning tokens remain in billing. Summary calls
have `purpose=context_summary`. Reply metadata records context estimates,
media counts, fallback and overflow reasons, assembly time and response time;
it contains no private prompt text.

Memory publication checks the processed history fingerprint and atomically
compares the previous namespace value. Concurrent writes to other namespaces or
other Profiles are preserved. Invalid state versions, edited messages or files,
changed Source hashes, invalid summaries and repeated conflicts retain the
original history. `/new` discards conversation memory and ordinary working
drafts after that marker and preserves saved Knowledge.

`profile_thread_history_read` finds and paginates original messages in the
current thread snapshot. `profile_thread_attachment_read` adds an original
image/file to the next model step. Historical files are labeled as historical;
the current Source's Files tool remains authoritative for its attachments.
Older media is represented by names and IDs during compact text requests.

`profile_thread_draft_stage` stores a complete exact ordinary-chat or Telegram
draft with its hash and file references. Updates require the current draft hash.
The server displays the stored text, and subsequent prompts pin it independently
of summaries. Working drafts stay separate from saved Knowledge.

Stable thread/Profile sessions group answering, summary and JEV requests in
OpenRouter. Initial and tool-triggered Knowledge search passes that session to
embedding requests through `x-session-id`. Persistent instructions precede
changing Knowledge fragments and conversation state.

### Agent provider keys

Create the agent Subject first. An administrator can set its OpenAI or OpenRouter key in the Subject’s Identities tab. A store owner can open **Employee settings → Agent API key** on the employee page. The dialog shows the current masked key, provider, connection name and account. **Replace** opens those three settings with an empty field for the new key. **Cancel** discards the form. **Revoke key** removes the credential from the agent after confirmation. The provider manages revocation of the original key.

A single versioned PATCH replaces the key and any settings submitted with it. When the provider stays the same, omitted rates remain in effect. Switching providers clears the previous rates. OpenAI uses server defaults unless the connection has custom rates. Switching to OpenRouter requires a model and agreed rates.

The Subject owns the outbound Identity. A new execution checks the agent’s access to the store separately and pins the credential version before reserving funds.

### Internal Identity and checkout calls

Identity credential updates require a user JWT matching the Subject route and
exactly one Subject–Identity relation. The exported
`RequestSubjectOwnsIdentity` middleware checks both identifiers before the
handler reads or changes credentials. A privileged secret alone does not satisfy
this route. The handler calls the injected Identity service and applies its
output schema to the saved record.

`ecommerceProductCheckout` creates the Product checkout graph and delegates to
`ecommerceOrderCheckout`, which performs payment checkout and retains its
compensation behavior. The Product HTTP handler and both order-renewal paths use
the same public capability. The public HTTP checkout verifies Subject JWT ownership. Proceed receives a deferred DI callback so
resolving Subject and Proceed does not form a constructor cycle, and startup
Subject methods remain effective.

The extracted Product service retains model and relation SDK mutations. Their
API middleware bumps HTTP-cache generations before publishing WebSocket events,
including when renewal starts from a global/scoped check or another service.
The outer Product checkout route's `ecommerce.checkout` topic does not replace
those mutation effects.

### CRM submissions

Submit a form through the Subject SDK method `api.crmModuleFromRequestCreate`
(`POST /api/rbac/subjects/:id/crm-module/form/:crmModuleFormId/request`).
Pass the current Subject ID as `id`, the form ID as `crmModuleFormId` and
`data: { submissionId, steps }`. Guests use the access JWT issued by
`GET /api/rbac/subjects/authentication/init`. After login, use the active
account's JWT and Subject ID. The route checks the session and matches the
JWT owner to `:id` even when the caller provides an operator credential.
The server ignores any `subjectId` in the submitted values.

The controller calls `crmModuleFormRequestCreate`. Startup can override its
protected factory. Subject validates the linked Steps, Inputs and Options.
In one transaction, CRM Form saves the Request and its form link, then calls
Subject to open any configured customer task and queue notifications.

For a general form, Subject selects recipients with the `admin` role slug.
For a form bound to a store funnel, only that store's `owner`, `crm-manager`
and `crm-manager-finance` members receive the submission. An empty store team
never falls back to global administrators.

Use the `information` Topic and one Template per enabled channel. Subject
uses the recipient's linked Identities for each matching template.

- `generate-email-crm-form-request-created-admin` uses Identity `email`.
- `generate-telegram-crm-form-request-created-admin` uses `account` on a
  `telegram` Identity. Use a numeric Telegram user ID for direct delivery
  or a chat ID for a group or channel where the bot can post.

Both templates receive the normalized `crm.form` and the submitting
`rbac.subject`. The [Notification worker](../../../notification/models/notification/README.md)
sends queued messages after commit through `notification-module-topics-send-all`.
Each recipient and template has its own savepoint. A scheduling error keeps
the Request and the other queued notifications intact.

Reuse the same UUID and values when retrying. The same Subject, Form and
`submissionId` identify one Request. If routing or scheduling failed, the
retry uses the saved form and original store, checks current recipients and
skips recipient and template pairs already queued. It never opens a second
customer task. Changing the submitted values under that key returns HTTP 409.
A new submission needs a new UUID.

Projects that used `requestCreate` on the CRM Form SDK must switch to the
Subject method above. Seed the HTTP permission for
`POST /api/rbac/subjects/[rbac.subjects.id]/crm-module/form/[crm.forms.id]/request`
with `npx nx run api:db:seed`. Check local role and billing links before
retiring obsolete permissions. Reserve CRM Form and Request writes for admin
CRUD.

### Public session compositions

The public Subject registry owns the me-authentication, me-CRM, me-Social and
me-Ecommerce wrappers previously composed by Host. These variants resolve the
current Subject internally; callers pass product/form/chat UI inputs through
the public component rather than importing Host implementation paths.

`me-ecommerce-module-product-card-default`,
`me-ecommerce-module-product-overview-default` and
`me-ecommerce-module-product-cart-row-default` compose Ecommerce Product presentation with scoped
cart/checkout actions. Their files live under
`frontend/component/src/lib/singlepage/me/ecommerce-module/product/`.
Each `index.tsx` binds the shared reader parent and the local `client.tsx` /
`server.tsx`. The local readers reuse `authenticationMe` and supply the current
Subject as `data`. The loaded view passes that Subject to cart/checkout actions
with `dataSource="props"`; the actions do not fetch the Subject again.
If the first server request has no session cookie, its fallback mounts the
client reader to observe browser session initialization. That fallback receives
UI inputs and no server request headers.
Cached Host catalog and navbar compositions mount these `me` entrypoints with
`isServer={false}` while public catalog reads stay on the server. The session
server readers support request-rendered routes; cookies cannot personalize
an ISR page shared between users.
Foreign records are `ecommerceModuleProduct`, `ecommerceModuleStore` and
`ecommerceModuleOrder`. Product presentation keeps its JSX slots and has no
RBAC import. `me-account` owns the session and account
controls. Its `settingsSelected` prop identifies the active settings link.

Public Product details also use the Subject registry:
`ecommerce-module-product-category-default` and
`ecommerce-module-product-profile-default` accept `ecommerceModuleProductId`
and `language`. Categories use the ordinary filtered CategoriesToProducts and
Category components. Profiles use Social's allowlisted `authorFind` SDK and
public author bylines. These variants have no current-Subject read and support
server rendering before session initialization. Product cards, overviews and
RBAC Widgets select them through the public Subject component; they do not
import private helpers from `me/.../card-default`.

Current-Subject variants are grouped under `singlepage/me/` by module, model
and operation. Public variant strings remain stable when folders move; callers
use the public Subject registry.

The `me-blog-module-article-private-content-default` variant receives the
article and language. The server loads guest-readable placements and Website
Builder widgets in order, without credentials. At the first unresolved block,
the browser resumes with the current session. It reads placements, widgets,
materials and file metadata by ID through their own SDKs. The article shows
a subscription prompt on an access denial and a retry action on a read error.
The Host supplies this reader through the article’s JSX slot.

### Authorized Chat participants

The Subject Chat detail operation accepts `params.includeParticipants: true`.
It checks the owned Profile and its Chat membership before adding participant
Profiles to the response, within one consistent read snapshot. The default
Chat row and overview use this projection rather than generic Social relation
or Profile requests. Participant changes invalidate the tracked Chat response.

The `social-module-profile-find` render-reader returns the current Subject's
Profiles. Its optional `params.socialModuleChatId` restricts them to membership
in that Chat. An administrator also needs membership. The ordinary Chat
overview chooses one allowed personal identity before
loading details. SDK query identity includes parameters, API host and principal.
No additional public permissions or relation graph are needed.

### Current-Subject chat readers

The two `me-social-module-profile-chat-*-default` entrypoints use the shared
reader parent. The inbox resolves the session, owned Profiles and chats in the
browser, including when a server Widget embeds it. The overview also supports
a server session reader. Both pass the verified Subject and Social resources
to their interactive views.

`socialModuleProfileFindByIdChatFind` accepts `includeSubjectProfiles` and
`includeParticipants`. Subject expansion validates the requested owned Profile,
collects all owned Profile memberships, deduplicates Chat IDs and reads one
collection. A root HTTP permission never expands the personal inbox.
Customer order conversations appear only for the customer who owns the linked task. This check also applies to administrators browsing Social. The collection and direct chat link use the same access rule.
A standalone chat with one thread opens its messages and keeps the inbox in the sidebar. Selecting a chat with multiple threads shows its thread list in the same sidebar. The back arrow returns to the inbox. An owner can create the first additional thread from chat settings.

The account inbox and thread sidebar both use the same membership checks. The inbox searches stored titles before paging through conversations visible to the current Subject.
Participant expansion runs in bulk after access validation. Query identity
includes these parameters, API host and current principal. A loaded list row
uses `dataSource="props"` and retains the parent collection subscription.

Profile-scoped Knowledge reads retain the current Subject ID when resolving a
target Profile in a Chat. An ordinary requester must participate; the existing
administrative Chat scope may read without joining. The target Profile must
still belong to that Chat and each Source must belong to the target Profile.
Membership denial is a permission error, rather than an expired session.

### Invitations and message history

Invitations to an ordinary chat default to `history: "future"`. The server
uses the time it linked each message to the chat and the time it added the
profile. The invitation dialog can send `history: "all"` to grant the new
member's personal role GET on that exact Profile–Chat membership. The
[history service](backend/app/api/src/lib/service/singlepage/social-module/chat/history/index.ts)
checks membership and visibility for messages and related actions. The
same boundary applies to earlier attachments and inbox previews. Work
chats retain their own participation rules.

### Publication records in Admin v2

Open the regular Website Builder Widget table to find and edit sections.
Manage their links in the Article relations and access through
[Permission](../permission/README.md#blog-website-builder-and-file-storage-reads).
The reader uses the current session to find placement IDs and read each
placement, Widget and nested record through its own SDK by ID. The API
checks every GET independently. The author editor can send the composition
together when saving a section.

### Subscription maintenance

Subscription access follows the assigned product role. At the end of the
paid period, the Order check marks delivery complete. The Subject check
then removes grants that no other active order or permanent purchase covers.
If these jobs run late, the reader retains access until RBAC removes the role.

The operator-only maintenance operation
`POST /api/rbac/subjects/:id/ecommerce-module/orders/:ecommerceModuleOrderId/subscription-period/freeze`
uses SDK `ecommerceModuleOrderFreezeSubscriptionPeriod`. It accepts an expected
stored update timestamp, verifies the exact owned Order and current complete
Product Roles, and delegates period freezing to Ecommerce. Callers cannot
supply arbitrary period timestamps.

### Shared account menu and cart

`me-account` resolves the current session and delegates its authenticated view to
`me-account-menu-default`, so public pages and AI Chat use the same profile, token
balance and account actions. Its guest link opens the RBAC email sign-in form.

The cart drawer uses compact Product rows and totals from the authorized
`includeCartDetails` response. Quantity controls update one exact order line
through the Subject SDK, then invalidate that Subject’s order collection.
Pending state and failures remain within the changed line; payment links are
shown only after checkout returns them.

## Buyer and seller conversations

A customer Order keeps its CRM discussion when one exists. For a paid
digital purchase or subscription without a discussion, the buyer can open
a conversation through `POST /api/rbac/subjects/{id}/ecommerce-module/orders/{orderId}/support`.
The detail reader reports `canOpenOrderSupport` and never creates a chat.
On the first request the service locks the order and links one chat through
[Chats to Ecommerce Orders](../../../social/relations/chats-to-ecommerce-module-orders/README.md).
Further requests reuse it. Each subscription period has its own order.

The purchase must identify one buyer and one store. The buyer and each
eligible store owner join with their personal profiles. The buyer cannot
serve as the seller. Each read checks the current party and the profile
that joined the conversation. Sending requires a current participant on
each side. After a store transfer the old owner loses access and the
new owner does not inherit the conversation. These messages skip automated
delivery and AI processing. Projects can specialize the product and party
selection in [Startup](backend/app/api/src/lib/service/startup/ecommerce/order/support.ts).

## Order notification recipients

Order processing resolves its service through `service/startup/ecommerce/order/proceed`. Override protected `getAdminNotificationSubjectIds()` there to select a project channel; the shared default selects unique admin subjects. A dedicated notification recipient does not need an admin role. Configure service actors with `variant="agent"` and an identity through runtime SDKs.

For a paid Order, Subject queues notifications for admins and owners before
starting immediate delivery. The event, audience, Subject ID and template ID
identify each step. A retry preserves the status from the original transition
and reads current Order details only for unfinished deliveries. The original
messages keep their saved content. Each provider has its own delivery progress.

Enable `rbac-module-subjects-check` to resume interrupted Order processing
and `notification-module-topics-send-all` to [dispatch queued messages](../../../notification/models/notification/README.md)
after a restart.

## Store and order reads

Use the Subject SDK from the client or server reader. The URL starts with
`/api/rbac/subjects/:id/ecommerce-module/stores`. The signed-in Subject
selects a store through their active link. The server verifies each child
against that store, even when the caller manages several stores.

| SDK method                                      | GET suffix after `stores`    | Result                                                |
| ----------------------------------------------- | ---------------------------- | ----------------------------------------------------- |
| `ecommerceModuleStoreFind`                      | empty                        | Accessible stores, optionally filtered by `storeSlug` |
| `ecommerceModuleStoreFindById`                  | `/:storeId`                  | One store and the caller's membership                 |
| `ecommerceModuleStoreFindByIdOrderFind`         | `/:storeId/orders`           | One page of orders and the total                      |
| `ecommerceModuleStoreFindByIdOrderFindById`     | `/:storeId/orders/:orderId`  | One order with its items, customers and linked tasks  |
| `ecommerceModuleStoreFindByIdCrmModuleTaskFind` | `/:storeId/crm-module/tasks` | A page of tasks visible to this caller                |

A client reader for the orders table can pass the page and search separately
from the IDs. The detail reader uses the order ID from the selected row.

```tsx
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";

const scope = { id: subjectId, ecommerceModuleStoreId: storeId };
const orders = subjectApi.ecommerceModuleStoreFindByIdOrderFind({
  ...scope,
  params: { offset, limit, search },
});
```

```tsx
const order = subjectApi.ecommerceModuleStoreFindByIdOrderFindById({
  id: subjectId,
  ecommerceModuleStoreId: storeId,
  ecommerceModuleOrderId: orderId,
});
```

Each call makes a single request. A route Permission can restrict the
list independently of the detail. A missing store link denies the read
with HTTP 403. An order from a different store returns HTTP 404. Repeating
a path ID in the query returns HTTP 422.

For the other operations, see the [Subject API paths](./sdk/model/src/lib/paths.yaml).
Store actions use the same parent IDs. A task conversation continues under
`/:storeId/crm-module/tasks/:taskId/social-module/chats/:chatId/threads/:threadId`.

Store writes have their own input schemas and result types. For example,
the server SDK takes the store and order IDs in the operation's `data`.
It uses those IDs to build the URL and sends only the other fields in
the body. Keep the existing session options when making this call.

```ts
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/server";
import type { IStoreOpenOrderWorkInput } from "@sps/rbac/models/subject/sdk/model";

const data: IStoreOpenOrderWorkInput = { storeId, orderId };
const work = await subjectApi.ecommerceModuleStoreFindByIdOrderFindByIdWorkOpen({
  id: subjectId,
  options,
  data,
});
```

When migrating custom handlers, import the schema for the action directly.
For example, `storeOpenOrderWorkSchema` validates this input and
`IStoreOpenOrderWorkResult` describes its response.

## Store overview

Store owners, CRM managers and CRM finance managers can request each total
independently. Pass `{ id, ecommerceModuleStoreId: storeId }` to each Subject SDK
method. Each returns `{ count }` and has its own GET permission.

| SDK method                                       | What it counts                                                                                      |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `ecommerceModuleStoreFindByIdProductCount`       | Each visible product once, even when it has several offers.                                         |
| `ecommerceModuleStoreFindByIdOrderCount`         | Placed orders, using the same rule as the order list.                                               |
| `ecommerceModuleStoreFindByIdCrmModuleTaskCount` | Open and closed tasks whose primary funnel belongs to the store, excluding employee training tasks. |

## CRM stage revisions

When saving a stage, pass the current funnel revision as `expectedRevision`.
Use `ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageCreate` for a new stage and
`ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdUpdate` for an existing stage. The API checks that
the URL identifies the same stage as `data.stage.id`.

`ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdDelete` sends a DELETE request to
`/api/rbac/subjects/{id}/ecommerce-module/stores/{storeId}/crm-module/funnels/{funnelId}/stages/{stageId}`.
Pass `expectedRevision` and the optional destination `targetStageId` in the
query string. The API checks the revision while holding the funnel lock.
A conflict returns 409. Reload the funnel before retrying.

## Seller catalogue

The Subject catalogue service supplies the seller’s editing form with the stores,
offers and attributes they can manage. On save it verifies ownership of the
affected records and writes the offer and its relations in one transaction.

Use `ecommerceModuleStoreFindByIdProductCreate` to create a Product with its
first offer and prices. The Subject, Store and existing Product IDs belong in
the path. The body supplies the prices, stock and offer settings. Creating a
Product also requires `data.product` and accepts optional categories, attributes
and photos. To add an offer to an existing Product, use
`ecommerceModuleStoreFindByIdProductFindByIdOfferCreate`. Both calls require an
active Store owner. The service rechecks the owner and Product links under
the catalogue lock.

| Method under `/:id/ecommerce-module/stores/:storeId` | SDK suffix after `ecommerceModuleStoreFindById`                                |
| ---------------------------------------------------- | ------------------------------------------------------------------------------ |
| GET `/currencies`                                    | `CurrencyFind` returns the currency IDs and titles needed by the creation form |
| GET, POST `/products`                                | `ProductFind`, `ProductCreate`                                                 |
| GET, PATCH `/products/:productId`                    | `ProductFindById`, `ProductFindByIdUpdate`                                     |
| POST `/products/:productId/images`                   | `ProductFindByIdImageCreate`                                                   |
| POST `/products/:productId/offers`                   | `ProductFindByIdOfferCreate`                                                   |
| GET, POST `/directories/:kind`                       | `DirectoryFind`, `DirectoryCreate`                                             |
| GET, PATCH `/directories/:kind/:recordId`            | `DirectoryFindById`, `DirectoryFindByIdUpdate`                                 |

For Startup callers, replace the grouped product and directory hooks with
these methods on the Subject SDK. Pass `id`, `ecommerceModuleStoreId` and,
for an existing Product, `ecommerceModuleProductId`. Put `offset`, `limit`,
`search` and the detail reader’s `ordersOffset` in `params`. Directory calls
include `kind` and, for individual records, `recordId`. Replace the former
offer creation request with the corresponding POST above. Give each new
operation its own Permission and keep the original role restrictions.
The separate raw SKU operation under `/stores/:storeId/offers` accepts its own
record schema. It does not create Products or price records.

Each Product can have several SKUs in [one Store](../../../ecommerce/relations/stores-to-products/README.md#product-management).
Every current owner of that Store may edit the Product and its attributes.
A seller can add a SKU in the same Store or list a standalone Product they own.
The offer and catalogue mutation routes reject a second Store with HTTP 409.
The catalogue context returns `storeIdByProductId` for the seller's managed
Products with a Store. The editor uses it to keep each Product in the right
Store even if all its SKUs are archived. The archived offers stay private.
Formula updates check the saved expression and report concurrent edits.

The store product form links each selected directory attribute to the new
offer through `stores-to-products-to-attributes`. The editor uses the offer ID
when adding, editing or removing a characteristic. Editing a value shared with
the directory or another offer creates a copy for the selected offer. Existing
Product characteristics remain visible under shared product attributes.

Set one attribute value through the Subject SDK. The value in `data` contains
the key, field, type, value and optional currency. It cannot change the
owner. The server verifies all owners of an existing attribute before saving.

| Value owner | SDK method                                              | POST path under `/api/rbac/subjects/:id/ecommerce-module` |
| ----------- | ------------------------------------------------------- | --------------------------------------------------------- |
| Store       | `ecommerceModuleStoreFindByIdAttributeSet`              | `/stores/:storeId/attributes`                             |
| Product     | `ecommerceModuleProductFindByIdAttributeSet`            | `/products/:productId/attributes`                         |
| Offer       | `ecommerceModuleStoreFindByIdOfferFindByIdAttributeSet` | `/stores/:storeId/offers/:offerId/attributes`             |

The Product endpoint also supports a directly owned Product with no SKU.
The MCP tool `ecommerce-catalogue-attribute-set` keeps its existing inputs.
For an offer it reads the seller's catalogue context with the caller's
credentials to resolve the Store. Preview performs no read or write.
The offer endpoint checks the stored parent again under the catalogue lock.
The seller's membership stays locked through the write. PATCH of an existing
Attribute accepts ISO dates and timestamps with offsets. Pass `null` to clear
a value and omit a field to retain it.

Stock values are exact non-negative
integers; a missing value means unlimited stock. Updates and removals lock the
relevant offers and retain outstanding reservations. Used offers stop new sales
with `variant="hidden"`; their invoices and purchase history remain available.
Physical deletion of a referenced offer is refused.

#### Upgrade seller catalogue permissions

1. Back up the database and dump the installed Permissions, roles and links.
   Check the [SKU ownership query](../../../ecommerce/relations/stores-to-products/README.md#upgrade-an-existing-catalogue)
   before upgrading a catalogue that predates the single-store constraint.
2. Compare grants for `POST /catalogue-mutations` and `POST /catalogue-attributes`
   against the individual [operations](sdk/model/src/lib/paths.yaml).
   Map the old attribute grant only to the owners each role may manage.
   Setting a value by key can update an existing value. To restrict edits to
   prices, review both the scoped POST and the PATCH by Attribute ID.
   Preserve stricter grants and archived denials. A replacement template
   without role links passes the global role check. Include reviewed project
   bindings in the seed before enabling the new API. For example, grant
   PATCH on an offer to editors and restrict DELETE to a separate role.
3. Review `GET /api/ecommerce/stores-to-products-to-attributes` before seeding.
   The public [collection](../../../ecommerce/relations/stores-to-products-to-attributes/README.md#reading-an-offers-attributes)
   exposes link IDs, timestamps and order. Preserve any stricter project policy.
   Verify that guests can find public offer attributes and that role-restricted
   links and values still require their own grants.
4. Deploy compatible API, SDK, Host and MCP versions together. Keep the two
   archived Permission records in the dump. Repeat the seed and verify
   that the editor can change the SKU but receives 403 on deletion.
   The old POST routes must perform no write. To roll back, restore the
   matching application versions and saved database, including role links.

Each catalogue action has its own HTTP Permission. The Subject in the
path must match the signed-in seller. Creating a Store assigns its first
owner in the same transaction. An active owner manages the Store and its
offers. A seller can edit a standalone Product through a direct owner link.
After the first offer, the Product belongs to the Store, including when all
its offers are archived. Only that Store can list it again.

The [Subject catalogue operations](sdk/model/src/lib/paths.yaml) use
`POST` on a collection and `PATCH` or `DELETE` on one record. The SDK
takes resource IDs from the path. Create and update requests carry
`{ data }`. Store updates also accept `expectedUpdatedAt` for concurrent
edits. A link belongs to the parent in its path. Sellers use the scoped
attribute form to create values. Administrative CRUD controls direct
creation of standalone Products and Attributes, key maintenance and
assignments between Subjects and Stores, Products or Orders.

Admin v2 uses the SDK of the model or relation being edited. The API checks
the permission for the HTTP method and path. A Permission with no role links
can make an operation public. Keep raw writes, including ownership changes,
restricted to authorized maintenance clients. The scoped Subject routes
perform the seller checks described above. In the default configuration
the admin role holds the wildcard grant. Saving the Product form creates one
Product. An administrator can assign a standalone Product to a Subject
through the Subject–Product relation form. Direct Attribute
edits use the model’s validation. The seller’s stock operation also checks
outstanding reservations.

Buyers read cart and payment details through `GET /api/rbac/subjects/:id/ecommerce-module/orders`.
The account orders page requests `includeCustomerDetails=true`. Each history order includes its saved lines, known purchase prices and available fulfillment state. The Ecommerce Product `customer-order-line` variant displays the line with the public catalog cover and product link when available. Adding an exact order ID filter returns the saved checkout details for that order, permitted receipt downloads and the existing Social discussion when the buyer can access it. The buyer opens this page at `/{language}/rbac/subjects/orders/{orderId}`.

The purchase view requests `includePurchaseDetails=true` with a history filter.
It returns each owned order's charges, invoice status and available payment link.
A shared invoice total and the IDs of its orders are visible only when all billed
orders belong to that Subject. The raw Billing and Ecommerce registries require
an explicit role grant or operator credentials.

Each subscription period has its own Order, PaymentIntent and Invoice. In the
last 24 hours of paid coverage, Subject prepares the next order with its
recurring services. Stripe collects scheduled payments on the original
provider subscription. A buyer who pays for the first period with Billing Wallet
authorizes payment at the end of the paid period from that same wallet and
currency. Paying any later period with a different method disables automatic
wallet renewal for that subscription. A change to the recurring purchase terms,
billing interval, or product access requires the buyer to review and confirm the
next order. Purchase history shows whether the next period will charge the wallet
automatically or requires confirmation.

If the wallet has insufficient funds, access expires at the existing deadline.
Subject retries payment during the next period's original window. A successful
retry starts coverage at payment time. Once the window closes, the buyer must
confirm payment. In the account order detail, **Turn off automatic renewal**
stops locally scheduled Wallet or test-provider renewal and preserves the paid
period's end date. The action also closes an eligible unpaid successor.
`canCancelSubscriptionRenewal` controls the action. `canCancelWalletRenewal`
identifies the Wallet-specific terms. Manual invoices and externally managed
provider contracts do not expose this local action.

The order detail reader returns private receipt references only to the sole
buyer. It performs no permission writes. Downloading a receipt verifies the
buyer, the exact `receipt-private` relation and the stored file digest.
Work results retain their separate grant checks.

For one-off digital products, a `permanent` Role–Product relation keeps its Role
grant after payment and delivery. Delivery and subscription expiry preserve the
grant. Administrators can remove it through the usual Subject Role revocation.

### Author publications

From **My publications**, select an owned Social profile. With only one
eligible profile, the workspace opens it automatically. Registration creates
a personal profile. Assistant profiles and chat membership do not qualify.
The list covers articles created through this workspace. The older article
creation endpoint and administrator-managed private articles keep their
existing policies.

1. Choose **New article**. To save unfinished work, enter a title, select
   **Draft** under **Publication status** and choose **Save draft**.
   Reopen the draft in **My publications**. To publish, select **Published**
   and choose **Publish article**. Each published translation needs a title
   and public introduction. The title and summary become public. Selecting **Draft** and
   saving again takes the article offline at the same address.
   Switch languages to translate each text block and photo caption in place.
   The order, media and lock on each block apply to both languages.
   Set the article URL in **Article settings**. **Open article** uses the last
   saved URL. In **SEO**, select a language and enter a search title (up to 60
   characters) and a meta description (up to 160). The editor keeps longer
   values from older articles. Empty fields use the article title and summary
   in that language. The article card keeps its original title and summary.
   In **Cover**, choose a public image. The editor suggests 1280 × 720 px
   for a large preview and accepts smaller images. To replace the cover,
   click the trash icon in **Cover**, choose another image and save.
   **Preview** shows how the draft link might look on a phone.
2. Use the lock on the right of a block to change its audience. A vertical line
   marks a restricted block. Public blocks can appear anywhere in the article.
   The first lock gives access to the author. The sidebar always shows the
   **Article access** options. To sell access, choose **Paid blocks**.
   Create products in **My stores**. In the editor, search across all
   available stores or filter by store. Owners see the stores they manage. Hidden stores and products are excluded.
   You can select physical goods, downloads, services and subscriptions
   from several stores. Changing the filter keeps your selections.
   The article stays with its author profile and links directly to the
   selected products. Each product appears once regardless of the number of SKUs.
3. A reader needs any one of the selected products. For example, select
   Basic and Advanced for articles 1 and 2, then only Advanced for 3 and 4.
   Basic opens the first two articles. Advanced opens all four. A one-time
   sale grants a permanent role. Subscriptions follow the existing
   paid-period renewal and revocation flow.
4. Use **+** or type `/` to insert text, a photo, a video, a photo carousel,
   a download or a divider. Select text to format it or change the heading
   level (H2–H5). **File download** always offers a download, even for an
   image or video. In a carousel, use the arrows on the image to browse photos
   and the controls below to reorder them. The block arrows move the entire carousel.
5. Check **Preview** as a guest and as a reader with access. In the published
   article a guest sees an access notice in place of each locked block.
   When there is an access product the notice links to it.
6. Save the article. The editor saves a draft first and publishes only after
   all uploads, widgets and ordering changes succeed. Retry a failed step
   from the editor.

#### Author SDK

Call `articleWorkspace` to choose a Social profile owned by the signed-in
Subject. Each write requires its own HTTP Permission and checks the profile,
article and, where applicable, the placement and Widget ownership links.
Purchased access grants reading rights only.

- `createArticle` takes a stable `requestId`, localized `title`, optional
  `subtitle` and `description`. It always creates a draft. The description
  is the public TipTap introduction, including on paid articles.
- `updateArticle` accepts a nonempty subset of `title`, `subtitle`, `description`,
  `slug`, `seo` and `status` in one PATCH. Omitted fields stay unchanged.
  Each supplied localized field replaces its translation map. Send `seo: {}`
  to clear the search title and description. A status change updates access
  to the article, widgets and files in the same transaction.
- For `updateArticleCover`, pass a cover UUID as `coverUploadId`
  with one matching image in `inlineImages`, or send `null` to remove it.
  Cover URLs are public. Use widget uploads for restricted photos.
- Each body block is a Website Builder Widget. `createArticleWidget`
  requires `orderIndex` and `visibility` (`public` or `private`).
  `socialModuleProfileFindByIdBlogModuleArticleFindByIdWidgetPlacementFind` returns the ordered placements with their Widget
  IDs. Pass a returned `placementId` to `socialModuleProfileFindByIdBlogModuleArticleFindByIdWidgetPlacementFindById`,
  `updateArticleWidget`, `updateArticleWidgetVisibility` or
  `deleteArticleWidget`. `reorderArticleWidgets` accepts all
  remaining placement IDs exactly once in `orderedPlacementIds`.
  To add a picture to an existing section, upload it with `uploadArticleFile`
  and `purpose: "material"`. Call `updateArticleWidget` on that placement with
  `data: { material: { kind: "media", items: [{ fileStorageModuleFileId }] } }`.
  Photos appear in a column below the text and share the section’s audience.
  To add or remove a photo, send the complete ordered list of up to 20
  distinct file IDs. Keep each photo’s optional `description` alongside its
  `fileStorageModuleFileId`, for example `description: { en: "Morning" }`.
  Omit the read-only `relationId` when writing. Omit the widget’s `title`
  and `description` to preserve both translations and links.
  Use `material: null` to detach all photos. Carousels use their own blocks.
  To use an image from a public widget on this published article as its link
  preview, pass `data: { fileStorageModuleFileId }` to `updateArticleCover`.
  This makes a separate public copy. Locking the widget later only restricts
  the original. Drafts, restricted sections and unrelated files cannot supply
  a public cover this way.
  Older documents can still contain inline media and `protectedBlock`
  positions. New introductions cannot contain them.
- `updateArticleAccessProducts` selects which product roles may read restricted
  widgets. Use `updateArticle` with `status: "published"` to open the
  introduction and public blocks, or `status: "draft"` to take the article offline. A draft has variant `hidden`.
  Published articles use `default` or `publication-with-private-content`.
  Read permissions on individual records determine who can read them.

The optional `material` field on a section contains a single
[Website Builder composition](../../../website-builder/models/widget/README.md#nested-publication-materials).
Omit the field to preserve the saved material, send `null` to remove it,
or send the new composition. File slots accept only attachments of this
article. The editor uploads private media with `purpose: "material"` and
download blocks with `purpose: "download"`. Previously saved standalone
attachments remain at the end of the article. The server checks each stream
separately. A public widget file has an exact GET Permission on
`/api/file-storage/files/{id}/content` while published. Locking
the widget or returning to draft removes that Permission. Use distinct files
for different audiences. Readers may keep previously downloaded copies.

To move an article to the trash, choose **Delete article** in **My publications**
or below **Save changes** in the editor sidebar. Check the title in the dialog
and confirm deletion. The editor calls `deleteArticle` with the signed-in
Subject ID, profile ID, article ID and `cascade: true`. The SDK sends
`DELETE /api/rbac/subjects/{id}/social-module/profiles/{profileId}/blog-module/articles/{articleId}?cascade=true`.
The server verifies the profile and article ownership links and checks the
author's personal GET grants on each private placement and its Widget.
An author cannot remove someone else's Widget by attaching it to an article.

With `cascade=true`, the article, its section and file placements,
and the Widgets used only by those sections move to the trash together.
Restoring the article restores the same group. Shared Widgets, ordinary
placements and files stay in place. Omitting `cascade` or passing `false` moves only the article.
The route returns HTTP 422 for a request body, repeated or unknown query
parameters, or values other than `true` and `false`.

Both modes revoke public and restricted reads of the article’s managed
widgets, their placements, nested records, file metadata and streams in
the same transaction. A role keeps
access to a shared Widget and its children if it has an explicit GET grant
on another surviving placement of that Widget, including a `default` placement.

Before revoking access or granting it to new material, the server checks
the exact GET grants on each private section and file placement. Each must
match the author’s personal role and the roles of all products linked to
the article before the edit. The server identifies each role by its
Role–Product link, even if the role was renamed. An ambiguous assignment,
a missing grant or an extra role returns HTTP 409 and leaves the article
and grants unchanged. An administrator can review the links and permissions
before the author retries.

For wallet payments, select **Create account** on the Store’s **Accounts**
tab and choose the revenue currency. The Store owner gets a dedicated wallet. Repeating the
request preserves the active assignment for that Store and currency.
Existing assignments remain in place. The account list flags wallets that collect
revenue for another Store. Disconnecting an assignment leaves the wallet
and its funds intact. The buyer and Store need active service at the same
bank. Configure servicing separately in Wallets.

A registered Subject must own the selected profile and the managed
Subject–Article link. Profile–Article attribution must be unambiguous.
Call `updateArticleAccessProducts` with up to 100 distinct UUIDs in
`productIds`. Send `[]` to remove all product grants. The other editing
methods preserve the selection. Responses include `productIds` and set
`productId` to the sole selection or `null`.
When an author first links a store product, the server creates a dedicated
role excluded from registration and a `publication` Role–Product link.
Other articles using that product share the role. Products created through
the legacy publication endpoint keep their existing access roles.
Reading the catalog creates no roles. The server updates grants in the same
transaction as the audience change. Each placement, Widget, nested model,
link and File has a separate GET permission. File delivery also checks
the stream method and the caller's access. The introduction stays public.
Revocation affects the next authorized request.
Bytes previously delivered to a reader cannot be recalled.

Use [the Subject SDK](sdk/model/src/lib/blog-module-article.ts) for reading
and writing. The API [paths](sdk/model/src/lib/paths.yaml) require the
authenticated Subject ID. The workspace response omits private text and
file details until an individual article is selected. Private responses
bypass shared caching. Extend the [article service](backend/app/api/src/lib/service/startup/blog-module/article/author/index.ts)
or [product service](backend/app/api/src/lib/service/startup/ecommerce-module/article-access-products)
in Startup to customize profile eligibility or product selection.
Keep server-side ownership checks in each replacement. The
[page composition](../widget/README.md#publishing-from-the-account-menu)
uses editable Host records.

### Audio recovery

Local recordings are read through File Storage. Remote recordings use the
[shared outbound rules](../../../file-storage/models/file/README.md#internal-access)
and keep the server's content type when it is more specific than
`application/octet-stream`. A recording larger than 25 MiB fails validation
before the provider receives it.

The transcriber claims an input version on the Social message before calling
the provider. A conditional write publishes the transcript and resumes the
message delivery job in one transaction. Replaying a completed input resumes
delivery without a second transcription. Replaying a Telegram or AI chat
message after a failure before dispatch or an explicit provider rejection resumes
transcription from the first unfinished attachment. Telegram delivery waits for
the transcript. A processing attempt with no result after 30 minutes is marked
`failed` with category `outcome-unknown` for review.
Check the provider's records before authorizing a replacement attempt.
