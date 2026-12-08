# Execution

A CRM stage lists the paid operations it may call. JEV classification,
tool selection and dialog compression run as separate executions. The
worker records each child result with the triggering task event. Only the final
reply writes to the chat. The reply model receives the triggering message’s
attachments directly. Legacy vision and transcription flags no longer schedule
a second model to read these files.

Consultations can use an active provider connection assigned by the store. Store-funded work using the server’s OpenAI connection takes its credentials from `OPEN_AI_API_KEY`. The worker records the model, provider request ID and external USD cost
calculated from actual usage. The store assigns a bank-serviced USD
work-funding account. The assigned agent receives the measured fee in its own
USD account at the same bank. For agents with several eligible accounts, mark
one agent wallet as the receiving account in the employee’s CRM settings. The employee or customer who
requested the work is recorded separately from its payee.

For fixed-price services funded by the shop without a spending limit, the worker reserves its estimate before dispatch. The shop pays the actual USD cost. If the remaining available balance cannot cover a higher charge, the worker retains the received result and its reservation. It can settle that same execution after the account is funded. The buyer sees a funding-delay notice and retains the agreed fixed price.

For a metered order, the accepted offer records a USD reserve and the store’s
markup. The customer chooses a USD account at the bank serving the merchant’s
revenue account. Before the first paid call for a customer request, the worker
places one hold on that account. The same hold covers model rounds and
automatic stage checks for that request. The store pays each assigned agent
its measured cost from the store’s USD work-funding account as usage arrives.
After each payout the worker charges the buyer according to the order’s
formula and links that payment to the execution and the order. Completing
the request releases any unused reserve. A completed execution can leave
a negative USD balance. The next request needs sufficient
available USD for a new hold.

Each execution links the requester and executor as RBAC Subjects. Its task-stage
link connects it to stable CRM stage state and records the triggering history
event. The CRM task and funnel determine the store. Provider credentials and
account references identify the connection used for the call.

A stage check runs with the assigned Subject's decision model. The execution
stores the decision prompt in `decisionInput` and the model's answer in
`result.text`. Its origin-stage link identifies the stage being evaluated.
For a successful move to another stage, a second link identifies the stage
the task entered. A check that leaves the task on its current stage retains
its input and result. `executions-to-social-module-messages` identifies the
message the Subject processed (`input`) and any message it produced
(`output`). A decision can finish without producing a chat message.

The worker stores the execution and its Billing reservation in one transaction.
It uses the reservation to recover the same execution and the event and step to
reuse completed work. An uncertain provider result keeps its reservation until
reconciliation resolves the charge. The Billing relation records the payout to
the assigned executor. Any other amounts posted from the reservation are
available through the Billing transaction settlement.

## Employee MCP tools

An employee can use the MCP servers enabled on its Social profile during
training and assigned CRM work. For each event, the worker reads the live tool
catalog under the employee’s identity and sends the available function schemas
to the text model. The model can request one tool per round, for up to two
rounds. A second call can use information returned by the first.

Each model round has its own store-funded reservation and usage receipt. A
retry of the same event reuses the recorded round. The final model receives the tool
results before it replies or chooses an allowed stage action. On an automatic
marketplace cover stage, the review model uses those results when deciding
whether to generate the image. The image worker handles generation, payment
and delivery.

## Marketplace cover

For a commissioned cover, publish an image stage with `imageBrief: "marketplace-cover"`. The preceding chat stages collect the buyer’s palette, font, product photo, composition, caption and dimensions. A style reference is optional. The agent summarizes the materials in the order’s Social thread and waits for the buyer to confirm that version of the brief. A corrected brief requires a new confirmation.

Set `imageBriefAutoGenerate: true` on the image stage to review the accumulated brief with paid JEV routing and generate a preview as soon as the buyer supplies the required materials. The pipeline carries the original customer message into the image stage. Missing fields prompt a question. A buyer’s explicit pause stops generation until they ask to continue. Once a preview exists, the pipeline requires a substantive change or a request for a new version before generating again.

When the image stage uses direct OpenAI and has no selected skills or authorized knowledge sources, the worker sends the order’s design conversation and the original product photo to the Images API. It includes the original style reference when the buyer supplies one. OpenAI renders the finished cover from those materials. The worker preserves the returned PNG byte for byte and creates a separate, scaled preview. An order without a specified size uses a 1024×1024 canvas. The worker requests a supported size within the metered image budget.

In the guided brief, the buyer can remove the caption panel by entering `Caption background: transparent` or `Подложка надписи: без плашки`. The caption keeps its approved color and font.

In the guided brief without a style reference, direct OpenAI can render an opaque product photo in a new scene. For transparent packshots and OpenRouter requests, the provider generates a background and the worker composites the photo onto it. The worker fits the cover to the requested dimensions and renders the caption in the supplied font.

The agent’s reply links the private preview to the order. The buyer can accept it in the same thread and download the original after payment.

## Maintain a store knowledge index

In a store-owner-funded consultation funnel, assign an employee to the maintenance
stage and select a knowledge source linked to that employee's profile.
Open a maintenance task with the store owner as both the customer and actor.
The funnel is excluded from customer intake.

An authenticated store owner queues work with
`POST /api/rbac/executions/<owner-id>/knowledge-index` and the JSON fields
`storeId` and `taskId`. The RBAC worker reads the queue, uses the server's OpenAI
embedding model and pays the employee from the owner's reserved balance. The
same task queues one index run.
Open a new task when the source content, workflow, or model changes.

The worker publishes chunks only while the content hash and assignment match
the queued task. It tags every vector with the provider, model, and the
768-dimensional index version. Paid semantic search uses matching tagged
vectors for the sources RBAC grants to this task, including the employee’s
references and the speaker’s scoped preferences. The paid step uses the same
Knowledge search as a chat reply and records its embedding charge in the task
ledger. Empty source lists skip the model call.

## Worker and records

The deployer calls `POST /api/rbac/executions/cron` every minute with the operator credential. A project scheduler using a Subject must grant its role the HTTP POST permission for this route. The
worker consumes payments, queues timers, processes pending work and indexing,
and reconciles provider outcomes. A new task message can also wake the worker
as soon as its event commits.

Open **RBAC → Execution** to inspect an execution, its requester and executor, its CRM task stages, and its Billing reservations and payouts. **Subject → Relations → Executions** lists the executions for one participant.

The Execution SDK reads `/api/rbac/executions/admin-records` for operators
with a granted permission. The task-stage, subject, and transaction relations
have their own administrative read routes.
