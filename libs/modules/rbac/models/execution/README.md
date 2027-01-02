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
employee. Direct work has no CRM task, stage, order or buyer charge.

For direct text requests with eligible sources, the worker runs
`employee-knowledge-query` once before the first text call. The Decision
can skip search, use the current request or include a previous turn to
resolve the topic of a follow-up. It sees the conversation without the
saved notes, system instructions or attachment bytes. Publishing a known
draft normally needs no knowledge search.

Subject searches only authorized sources. If search returns matches,
`employee-knowledge-review` selects a subset of up to four numbered
excerpts. It can reject all of them. Subject rechecks access and versions
after review. The text model receives the verified excerpts with private
manager notes labeled separately. Its `sourceVersions` records only the
sources it received. Without a Decision model or a valid verdict, the
worker withholds saved knowledge. The same selection applies across MCP
rounds. A retry can reuse a paid verdict only for matching input.

Each text, Decision, summary, tool-selection or image call holds a fixed
amount on the store’s work-funding account. The Store attribute `work_request_reserve_usd`
takes precedence. Without that attribute the API reads `EMPLOYEE_CHAT_RESERVE_USD`
from its environment, defaulting to 1 USD. The amount must be positive and
fit the USD account’s precision. Invalid values stop dispatch.

After the provider responds, the worker pays the employee’s designated account
for actual usage and releases the hold. A charge may exceed the hold. If the
available balance cannot cover the difference, the worker keeps the received
result for settlement after funding. It does not buy another generation.
Each subsequent call needs enough available funds for its own hold.

The worker uses the input message ID and step key to reuse a recorded result on
retry. When a tool round returns an answer without a tool call, the worker
saves that same execution as `employee-reply` and settles the recorded usage.
The worker links the Social output when the employee delivers the answer.
If a provider outcome is uncertain, the reservation remains open for
reconciliation. The worker never repeats an interrupted tool call.

For a UTF-8 HTML attachment larger than 50,000 bytes or the input budget,
the worker extracts the text of semantic `article` elements. The
provider sees a derived text file with headings, paragraphs and links. The
worker keeps the original when no readable article is present. For OpenAI it
sends a WebP copy of an AVIF photo. Private storage retains both original
files. The estimator and generation use the same prepared content.

## Context in employee and CRM chats

The text worker starts with every visible turn in the thread. The application
targets a window of 1,000,000 tokens. The model window, its input maximum
and any smaller connection limit determine the input budget. Direct employee
text requests leave the output length to the provider, including MCP rounds
and conversation summaries. CRM stages keep their configured output limits. For GPT-6.2 Astra the input maximum is 922,000 tokens. On OpenAI the
worker checks the actual Responses input when the byte estimate could reach
the compaction threshold or long-input pricing, or a file needs a remote
count. For OpenRouter it uses the configured budget and a conservative size
estimate. The final meter always uses provider usage.

At 85% of the input budget the worker can summarize earlier turns in a
separate paid execution with the same text model and no tools. The worker
keeps instructions, the current question and files, and the most recent
exchange whenever it fits. The original conversation remains in Social.
A later request can reuse the saved summary only if its visible conversation
prefix has the same digest. The summary records working context and grants
no authority to use a tool. An empty or failed summary stops the request.
The worker checks the prepared input again before reserving the reply.

The thread reader projects the latest delivered text reply's model, usage,
limits and compaction flag. The meter adds input and output tokens for that
generation only. It excludes unsent drafts. Repeated MCP calls count towards
billing separately. Their overlapping inputs would overstate window use if
added together. The reader never returns the handoff or provider credentials.

Run `npm run test:browser:employee-context:live` with the backend OpenAI key
to exercise compaction and reload using a test employee with a smaller budget.
`npm run test:browser:employee-catalog:live` checks the meter during MCP work.
Both scenarios incur provider charges and revoke their test credentials.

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
conversations and assigned CRM work. The worker opens each catalog under the
authenticated sender’s identity. If the SPS server advertises a read-only
`project-guide`, the first model request includes only that tool for SPS.
Calling it makes the remaining SPS schemas available. Other servers keep
their advertised tools.

The model can request one tool per round. It stops when it needs no more
tools or reaches 500 rounds for a message. The final reply uses a separate
model request. Each round has its own store-funded reservation and usage
receipt. A retry of the same event reuses the recorded rounds.

The model reads the content operations guide before a write. It looks up
method names and arguments through `sdk-methods` and calls the server SDK
through `sdk-call`. For example, it reads `rbac.subject.articleWorkspace`,
selects an author profile, previews and calls `rbac.subject.createArticle`,
then reads the saved draft in the same workspace. The connector binds the
acting Subject to the sender. Direct record tools keep their CRUD permissions.

When the employee selects a message photo by number in SDK arguments, the SPS
connector receives the thread, message and image IDs as metadata. It resolves
the requested file through the sender's session only for SDK file inputs.

The worker can summarize older tool exchanges as quoted data. It keeps
the latest call, its result and the associated reasoning state together.
It retains the original execution history for retries. If the current request
alone exceeds the limit, generation stops. The image model receives the stage
instruction, the conversation and the tool results.

## Images in an employee conversation

The store owner can select an image model in the reply picker or ask the
employee to draw an image. Selecting an image model sends the new prompt
and supported images from that message to the image provider. A text model
can instead call `generate_image` with a visual brief and a quote from the
current request. The worker checks that quote against the sender's original
message. The function is available alongside connected tools when the
employee has an image model. It also works without an MCP server.

The server selects the first eligible image model for automatic generation.
The text model receives its name and the function schema. The server checks
the store, employee, owner, funding and credential version before dispatch.
The image request carries the brief and current image inputs. The employee's
chat history, MCP credentials and tool results stay out of the image request.

Automatic generation uses a paid text step and a separate paid image step.
Retries resume the saved plan or reuse the completed reply. The PNG is a
private message attachment. Generating it ends the turn without publishing
anything on the site. CRM image stages retain their own delivery rules.

For a text turn without new attachments, the worker runs one paid
`employee-image-selection` step if the discussion contains eligible images
and the employee has a Decision model. The step uses the employee’s
`decision` binding and the same store reserve as other direct work. It runs
before MCP discovery. A retry reuses the saved choice for the input message.

The Decision model receives the conversation text, filenames, reply links
and numbered image choices. It can select one earlier upload or generated
image, choose `none` for an unrelated question, or choose `clarify`. It sees
no image bytes and can distinguish visual details only when the conversation
describes them. Subject rechecks the selected source. Only the chosen file
goes to the text model and becomes available to the sender’s SDK calls as
`{attachment: 1}`. An ambiguous choice, a refusal or a stale file reference
leads to a clarification turn with no tools. With no Decision model configured,
the employee continues without historical attachments.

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
