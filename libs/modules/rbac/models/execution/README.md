# Execution

A CRM stage lists the paid operations it may call. JEV classification,
tool selection and dialog compression run as separate executions. The
worker records each child result against the Social message or system event that started it. Only the final
reply writes to the chat. The reply model receives the triggering message’s
attachments directly. Legacy vision and transcription flags no longer schedule
a second model to read these files.

An operator sets a provider key on the assigned agent’s RBAC Subject. The worker checks the agent’s active outbound Identity before reserving funds. Each execution records the Identity and credential version it used. Before each provider request, the worker checks the same Subject, connection, Identity and credential version. If the key changed after the worker reserved funds, it marks the unsent execution as failed and releases its reservation. The worker records the model, provider request ID and external USD cost
calculated from actual usage. The store assigns a bank-serviced USD
work-funding account. The assigned agent receives the measured fee in its own
USD account at the same bank. For agents with several eligible accounts, mark
one agent wallet as the receiving account in the employee’s CRM settings. The employee or customer who
requested the work is recorded separately from its payee.

For fixed-price services funded by the shop without a spending limit, the worker reserves its estimate before dispatch. The shop pays the actual USD cost. If the remaining available balance cannot cover a higher charge, the worker retains the received result and its reservation. It can settle that same execution after the account is funded. The buyer sees a funding-delay notice and retains the agreed fixed price.

For a metered order, the Store sets a reserve in USD. The offer supplies the formula, which can use the Store’s current coefficients. Before the first paid call for a request, the worker places a hold on the buyer’s primary personal USD account at the bank serving the merchant’s revenue account. If the primary account is ineligible, the worker uses the buyer’s only eligible account. The same hold covers model rounds and
automatic stage checks for that request. The store pays each assigned agent
its measured cost from the store’s USD work-funding account as usage arrives.
After each payout the worker charges the buyer according to the formula read for this execution and links that payment to the execution and the order. Completing
the request releases any unused reserve. A completed execution can leave
a negative USD balance. The next request needs sufficient
available USD for a new hold.

## Direct employee messages

When a store owner writes to an employee, the worker verifies the private Social
thread, the sender and the employee’s current store assignment. The Social
message identifies the request. Each model call has its own Execution, including
tool selection rounds. The requester is the owner and the executor is the
employee. The worker reserves USD in the store’s work-funding account, then pays
the employee’s designated account for actual usage. Direct work has no CRM task,
stage, order or buyer charge.

The worker uses the input message ID and step key to reuse a recorded result on
retry. The final Execution stores the reply and links the Social output when
the employee delivers it. If a provider outcome is uncertain, the reservation
remains open for reconciliation. The worker never repeats an interrupted tool
call.

## CRM work

Every settled CRM execution links to a customer payment transaction, including steps that cost the buyer zero. Billing links that transaction to a paid Invoice and a succeeded PaymentIntent. A fixed-price order keeps its separate invoice for the agreed result.

Each execution links the requester and executor as RBAC Subjects. Its task-stage
link identifies the CRM stage where it started. A customer message supplies the operation ID through the Execution’s Social input link. For a system trigger, the Execution links to the CRM event instead. The CRM task and funnel determine the store. Provider credentials and
account references identify the connection used for the call.

A message ID wakes the Subject. It finds the thread, task and assigned AI employee, then processes messages for the task in order. The assigned Social profile records a `read` link after it delivers the reply. If an applied stage decision finishes the work on that input, the profile records the link as part of the decision. When the next stage must reply to the same input, the profile waits for delivery. A failed operation leaves the input unread. A manager can take over while a call is in progress. The accepted Execution can publish its reply. Messages received during manual handling stay in the conversation when automatic handling resumes.

An ongoing chat has one active stage and a metered tariff. Opening the order
or returning it from a manager leaves the employee waiting for a message.
Neither event starts a paid greeting. The employee answers each request on
the same stage and skips the model call that checks for completion. An
authorized operator can close the task.

For other individual service orders, the assigned agent’s decision model reads the conversation through each customer message. It checks the stage’s completion condition, or its instruction when the stage has no explicit condition. The agent replies using the current stage’s instructions if information is missing. When the condition is met, it advances one stage and uses that stage’s instructions for the reply. An explicit request from the customer to cancel the whole task can close the work. Taking over the task in CRM gives the administrator control over stage changes and replies.

For a native OpenAI Decisions request, `decisionInput` stores the submitted model, messages and choice question. `result.decisionAnswer` stores the provider’s answer, including choice probabilities and confidence when available. `result.text` contains the verdict used by Subject. A provider refusal yields no verdict. For a chat-model check, `decisionInput` contains the submitted messages and `result.text` contains the model’s reply. The origin-stage link identifies the stage being evaluated.
For a successful move to another stage, a second link identifies the stage
the task entered. A check that leaves the task on its current stage retains
its input and result. `executions-to-social-module-messages` identifies the
message the Subject processed (`input`) and any message it produced
(`output`). A decision can finish without producing a chat message.

In Admin V2 an operator can edit the stored request copy after a stage check finishes. The original request digest, provider response and charges retain their recorded values. An operator can delete a terminal execution when it has no billing transaction, CRM stage or Social message links. These links support settlement and prevent duplicate work on retries.

A stage check records the funnel revision and the current and next eligible
stages in its request digest. If they change before the Decision is applied,
the Execution becomes stale and the selected work stops.

The worker creates the execution, links its participants and CRM stage, then records
its Billing reservation in the same database transaction. A failed reservation
rolls back the execution. A new reservation requires the current stage assignment
and the assigned agent’s active personal connection. A retry reuses the linked
reservation, including after a credential rotation.
Store owners submit the execution ID to fund or reconcile a provider operation. An uncertain provider result keeps its reservation until
reconciliation resolves the charge. The Billing relation records the payout to
the assigned executor. Any other amounts posted from the reservation are
available through the Billing transaction settlement.

## Automatic task skill selection

Link the employee's skills to their Social profile from **Employees**.
When the assigned employee has linked skills, Execution records a Decision
operation before preparing text or file work. It uses the current stage,
request and authorized conversation to select one skill, continue without
a specialization, or ask for clarification. The selector uses the requested
destination or deliverable and treats examples as references. An ordinary
revision can reuse the last verified skill for the same task and employee.
A clarification can be sent before file work starts.

The final work request gets the instructions of the selected skill. A request
with no selected skill uses the stage and profile instructions. Older funnel
definitions can still read their saved `skillIds`. The current profile links
determine eligibility and are checked again before the selected skill is used.

### Startup override

The effective RBAC Execution service calls
`resolveWorkSkill(input: IDispatch, stageResponse?: IWorkPlan["stageResponse"])`.
Singlepage returns `TWorkSkillResolution` from its
[`skill-selection/index.ts`](./backend/app/api/src/lib/service/singlepage/skill-selection/index.ts).
A project can override the method in the existing
[`startup/index.ts`](./backend/app/api/src/lib/service/startup/index.ts)
subclass. Keep the returned selection tied to the current assignee,
assignment revision, stage and publication. Keep the decision operation
tied to the triggering event so retries can reuse its result.

For example, the following method can tailor the clarification in an
English-language project while retaining Singlepage selection and scope checks.
Add it to the Startup subclass that extends `ParentService`.

```ts
override async resolveWorkSkill(
  ...args: Parameters<ParentService["resolveWorkSkill"]>
) {
  const resolution = await super.resolveWorkSkill(...args);
  if (resolution.kind === "reply") {
    return {
      ...resolution,
      text: `${resolution.text}\nIf you have the publication requirements, send them here.`,
    };
  }
  return resolution;
}
```

## Employee MCP tools

The employee’s Social profile lists the MCP servers available during direct
conversations and assigned CRM work. The worker opens the tool catalog under
the authenticated sender’s identity and sends the available function schemas
to the text model. The model can request one tool per round, for up to two
rounds. A second call can use information returned by the first.

Each model round has its own store-funded reservation and usage receipt. A
retry of the same event reuses the recorded round. The final model receives the tool
results before it replies or chooses an allowed stage action. The image model receives the stage instruction, the conversation and the tool results.

## Image stages

Choose an AI employee for the service funnel. Select image output on the stage and describe the requested artwork in its instruction. The image model can generate from text or edit the original PNG, JPEG or WebP images supplied in the conversation. After payment, it can also use the latest original attached to the order for revisions.

The worker links the original and a separate watermarked preview to the order. The customer's Social message contains the preview for a fixed-price order awaiting payment, or the original when the order is paid or metered. An invoice stage opens payment after publishing the draft.

## Maintain a store knowledge index

In a store-owner-funded consultation funnel, assign an employee to the maintenance
stage and select a knowledge source linked to that employee's profile.
Open a maintenance task with the store owner as both the customer and actor.
The funnel is excluded from customer intake.

An authenticated store owner queues work with
`POST /api/rbac/executions/<owner-id>/knowledge-index` and the JSON fields
`storeId` and `taskId`. The RBAC worker reads the queue, uses the assigned employee's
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

The [Agent scheduler](../../../agent/models/agent/README.md) calls
`POST /api/rbac/executions/cron` when the project's
`rbac-module-executions-check` Agent is due. A scheduler using a Subject
needs the HTTP POST permission for this route. The worker consumes payments,
queues timers, processes pending work and indexing, and reconciles provider
outcomes. A new task message can also wake the worker as soon as its event
commits.

Open **RBAC → Execution** to inspect an execution, its requester and executor, its CRM task stages, and its Billing reservations and payouts. **Subject → Relations → Executions** lists the executions for one participant.

The Execution SDK reads `/api/rbac/executions` through standard CRUD. The execution, task-stage, subject and transaction SDKs hydrate each authorized record through its detail route. PATCH and DELETE use the standard execution detail route. The service validates the decision input and locks the execution before changing its stored request or removing a terminal record.
