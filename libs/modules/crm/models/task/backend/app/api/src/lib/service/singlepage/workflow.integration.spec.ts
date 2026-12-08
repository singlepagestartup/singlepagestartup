import { randomUUID } from "node:crypto";
import { v5 as stageUuid } from "uuid";
import { eq } from "drizzle-orm";
import qs from "qs";
import { createAppAssembly } from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { createService as createStore } from "@sps/ecommerce/models/store/backend/app/api/src/lib/bootstrap";
import { createServices } from "@sps/crm/backend/app/api/src/lib/services";
import { Table as Task } from "@sps/crm/models/task/backend/repository/database";
import { bootstrap as bootstrapTask } from "../../bootstrap";
import type { ITaskEventReferenceValues } from "@sps/crm/relations/tasks-to-stages/sdk/model";
import { type ISaveFunnel } from "@sps/crm/models/funnel/sdk/model";
import type { IApplyTaskStageDecision } from "@sps/crm/models/task/sdk/model";

const stores: string[] = [];
const originalStages = new Map<string, string[]>();
const discussion: ISaveFunnel["definition"] = {
  initialStageId: "intake",
  stages: [
    {
      id: "intake",
      name: "Intake",
      actions: [
        {
          id: "wait",
          name: "Wait for reply",
          actors: ["manager"],
          evidence: ["manual"],
          nextStageId: "waiting",
        },
      ],
    },
    {
      id: "waiting",
      name: "Awaiting reply",
      waiting: {
        expectedEvent: "message",
        deadlineSeconds: 600,
        reminderSeconds: [60],
        completionEvidence: ["manual"],
      },
      actions: [
        {
          id: "reply",
          name: "Resolve on reply",
          actors: ["ai"],
          evidence: ["message"],
          outcome: "completed",
        },
      ],
    },
  ],
};

async function fixture(
  definition = discussion,
  kind: ISaveFunnel["kind"] = "consultation",
) {
  const assembly = createAppAssembly();
  const storeService = createStore(assembly);
  const store = await storeService.create({
    data: {
      slug: `crm-workflow-${randomUUID()}`,
      adminTitle: "Workflow fixture",
    },
  });
  stores.push(store.id);
  const scope = { storeId: store.id };
  const actorId = randomUUID();
  const customerId = randomUUID();
  const workflow = createServices(assembly);
  const participants = new Map<
    string,
    { customerId: string; assigneeId: string | null }
  >();
  const participantEvents = new Map<string, ITaskEventReferenceValues>();
  workflow.tasksToStages.configureReferences("participants", {
    prepare(input) {
      const { customerId, previousCustomerId, assigneeId, ...detail } =
        input.detail;
      return {
        data: { ...input, actorId: null, detail },
        attach: async (id) => {
          participantEvents.set(id, {
            actorId: input.actorId,
            detail: { customerId, previousCustomerId, assigneeId },
          });
        },
      };
    },
    async read(ids) {
      return new Map(
        ids.flatMap((id) =>
          participantEvents.has(id)
            ? [[id, participantEvents.get(id)!] as const]
            : [],
        ),
      );
    },
  });
  const messages = new Map<string, string>();
  workflow.tasksToStages.configureReferences("social-messages", {
    prepare(input) {
      const { messageId, ...detail } = input.detail;
      if (!messageId) return { data: input };
      return {
        data: { ...input, detail },
        attach: async (id) => {
          messages.set(id, messageId);
        },
      };
    },
    async read(ids) {
      return new Map(
        ids.flatMap((id) =>
          messages.has(id)
            ? [[id, { detail: { messageId: messages.get(id)! } }] as const]
            : [],
        ),
      );
    },
    async eventsForMessages(ids) {
      return [...messages]
        .filter(([, messageId]) => ids.includes(messageId))
        .map(([id]) => id);
    },
  });
  workflow.task.configureParticipants({
    async getForTasks(ids) {
      return new Map(
        ids.flatMap((id) =>
          participants.has(id) ? [[id, participants.get(id)!] as const] : [],
        ),
      );
    },
    async listTaskIds(filter) {
      return [...participants]
        .filter(
          ([, entry]) =>
            (!filter.customerId || filter.customerId === entry.customerId) &&
            (!filter.assigneeId || filter.assigneeId === entry.assigneeId),
        )
        .map(([id]) => id);
    },
    async setCustomer(id, customerId) {
      participants.set(id, {
        customerId,
        assigneeId: participants.get(id)?.assigneeId ?? null,
      });
    },
    async setAssignee(id, assigneeId) {
      participants.set(id, { ...participants.get(id)!, assigneeId });
    },
  });
  const saveInput = {
    ...scope,
    name: "Consultation",
    kind,
    operationKey: randomUUID(),
    definition,
  };
  const funnel = await workflow.funnel.save(saveInput);
  originalStages.set(
    store.id,
    funnel.definition.stages.map((stage) => stageUuid(stage.id, funnel.id)),
  );
  const openInput = {
    ...scope,
    funnelId: funnel.id,
    customerId,
    actorId,
    operationKey: randomUUID(),
  };
  const task = await workflow.task.open(openInput);
  return {
    assembly,
    workflow,
    scope,
    actorId,
    funnel,
    saveInput,
    openInput,
    task,
  };
}

afterEach(async () => {
  await getPostgresClient().begin(async (sql) => {
    for (const id of stores.splice(0)) {
      const funnels =
        await sql`select id from sps_cm_funnel where store_id=${id}`;
      const funnelIds = funnels.map((row) => row.id);
      const tasks =
        await sql`select task_id from sps_cm_funnels_to_tasks where funnel_id=any(${funnelIds}::uuid[])`;
      const taskIds = tasks.map((row) => row.task_id);
      const stages =
        await sql`delete from sps_cm_funnels_to_stages where funnel_id=any(${funnelIds}::uuid[]) returning stage_id`;
      await sql`delete from sps_cm_tasks_to_stages where task_id=any(${taskIds}::uuid[])`;
      await sql`delete from sps_cm_funnels_to_tasks where funnel_id=any(${funnelIds}::uuid[])`;
      await sql`delete from sps_cm_tasks_to_offers where task_id=any(${taskIds}::uuid[])`;
      await sql`delete from sps_cm_tasks_to_orders where task_id=any(${taskIds}::uuid[])`;
      await sql`delete from sps_cm_task where id=any(${taskIds}::uuid[])`;
      const stageIds = [
        ...stages.map((row) => row.stage_id),
        ...(originalStages.get(id) ?? []),
      ];
      await sql`delete from sps_cm_stage where id=any(${stageIds}::uuid[])`;
      originalStages.delete(id);
      await sql`delete from sps_cm_funnels_to_offers where funnel_id=any(${funnelIds}::uuid[])`;
      await sql`delete from sps_cm_funnel where id=any(${funnelIds}::uuid[])`;
      await sql`DELETE FROM sps_ee_store WHERE id = ${id}`;
    }
  });
});

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
});

it("lists and opens incomplete tasks in admin without allowing workflow reads", async () => {
  const { assembly, workflow, task } = await fixture();
  const incompleteId = randomUUID();
  const db = getDrizzle({});
  await db.insert(Task).values({
    id: incompleteId,
    stageId: task.stageId,
    status: "active",
    openingKey: randomUUID(),
    openingDigest: "incomplete-task-fixture",
  });
  try {
    const { app } = await bootstrapTask(assembly);
    const read = async (ids: string[]) => {
      const query = qs.stringify({
        filters: {
          and: [{ column: "id", method: "inArray", value: ids }],
        },
        limit: ids.length,
      });
      const response = await app.hono.request(`/admin-records?${query}`);
      expect(response.status).toBe(200);
      return (await response.json()).data;
    };
    const incomplete = {
      id: incompleteId,
      funnelId: null,
      customerId: null,
    };
    const records = await read([task.id, incompleteId]);
    expect(records).toHaveLength(2);
    expect(records).toEqual(
      expect.arrayContaining([
        expect.objectContaining(incomplete),
        expect.objectContaining({
          id: task.id,
          funnelId: task.funnelId,
          customerId: task.customerId,
        }),
      ]),
    );
    expect(await read([incompleteId])).toEqual([
      expect.objectContaining(incomplete),
    ]);
    await expect(workflow.task.findById({ id: incompleteId })).rejects.toThrow(
      "has no funnel or customer",
    );
  } finally {
    await db.delete(Task).where(eq(Task.id, incompleteId));
  }
});

it("uses one saved configuration for existing and new tasks", async () => {
  const { workflow, scope, funnel, saveInput, openInput, task } =
    await fixture();
  expect(await workflow.funnel.save(saveInput)).toEqual(funnel);

  const update = {
    ...scope,
    funnelId: funnel.id,
    name: "Renamed consultation",
    kind: "consultation" as const,
    expectedRevision: funnel.revision,
    definition: { ...discussion, stages: [...discussion.stages].reverse() },
  };
  const revised = await workflow.funnel.save(update);
  expect(revised.slug).toBe(funnel.slug);
  expect(
    await workflow.funnel.getBySlug({ ...scope, funnelSlug: funnel.slug }),
  ).toEqual(revised);
  expect(await workflow.funnel.save(update)).toEqual(revised);
  await expect(
    workflow.funnel.save({ ...update, name: "Conflicting edit" }),
  ).rejects.toThrow("Reload the funnel");
  const taskScope = { ...scope, taskId: task.id };
  expect(await workflow.task.getFunnel(taskScope)).toMatchObject(revised);
  expect(
    await workflow.task.open({
      ...openInput,
      expectedFunnelRevision: revised.revision,
    }),
  ).toMatchObject({ id: task.id });
  await expect(
    workflow.task.open({ ...openInput, customerId: randomUUID() }),
  ).rejects.toThrow("Opening key");
  const second = await workflow.task.open({
    ...openInput,
    expectedFunnelRevision: revised.revision,
    operationKey: randomUUID(),
  });
  expect(second.funnelId).toBe(funnel.id);
  expect(
    await workflow.task.getFunnel({ ...scope, taskId: second.id }),
  ).toMatchObject(revised);
  const linked = await workflow.funnelsToTasks.find({
    params: {
      filters: {
        and: [{ column: "funnelId", method: "eq", value: funnel.id }],
      },
    },
  });
  expect(new Set(linked.map((row) => row.taskId))).toEqual(
    new Set([task.id, second.id]),
  );

  const page = await workflow.task.list({ ...scope, limit: 1 });
  expect(page.items).toHaveLength(1);
  expect(page.nextCursor).toBeTruthy();
  const remainder = await workflow.task.list({
    ...scope,
    limit: 1,
    cursor: page.nextCursor!,
  });
  expect(
    new Set([...page.items, ...remainder.items].map((row) => row.id)),
  ).toEqual(new Set([task.id, second.id]));

  const history = await workflow.task.history(taskScope);
  expect(history.items.map((event) => event.kind)).toEqual(["opened"]);
  await expect(
    workflow.task.get({ taskId: task.id, storeId: randomUUID() }),
  ).rejects.toThrow("does not exist in this store");
});

it.each(["intake", "review"])(
  "keeps the previous stage when a graph transition enters %s after a revision gap",
  async (destination) => {
    const definition: ISaveFunnel["definition"] = {
      initialStageId: "intake",
      stages: [
        {
          id: "intake",
          name: "Intake",
          actions: [
            {
              id: "continue",
              name: "Continue",
              actors: ["manager"],
              evidence: ["manual"],
              nextStageId: destination,
            },
          ],
        },
        {
          id: "review",
          name: "Review",
          actions: [
            {
              id: "return",
              name: "Return",
              actors: ["manager"],
              evidence: ["manual"],
              nextStageId: "intake",
            },
          ],
        },
      ],
    };
    const { workflow, scope, actorId, funnel, task, saveInput } =
      await fixture(definition);
    const taskScope = { ...scope, taskId: task.id };
    const assigned = await workflow.task.assign({
      ...taskScope,
      actorId,
      assigneeId: actorId,
      assigneeKind: "human",
      expectedRevision: task.revision,
      operationKey: randomUUID(),
    });
    await workflow.funnel.save({
      ...saveInput,
      funnelId: funnel.id,
      expectedRevision: funnel.revision,
      definition: {
        ...definition,
        stages: definition.stages.map((stage) =>
          stage.id === "intake"
            ? { ...stage, instruction: "Check the updated requirements" }
            : stage,
        ),
      },
    });
    const revised = await workflow.task.get(taskScope);
    expect(revised).toMatchObject({
      stageId: "intake",
      revision: assigned.revision + 1,
    });
    expect(
      (await workflow.task.history(taskScope)).items.map(({ kind }) => kind),
    ).toEqual(["assigned", "opened"]);
    const operationKey = randomUUID();
    const transition = {
      ...taskScope,
      actorId,
      actorKind: "manager" as const,
      expectedRevision: revised.revision,
      actionId: "continue",
      operationKey,
      evidence: { kind: "manual" as const, reason: "Verified" },
    };
    const moved = await workflow.task.transition(transition);
    expect(moved.stageId).toBe(destination);
    if (destination === "review") {
      await workflow.task.transition({
        ...transition,
        actionId: "return",
        expectedRevision: moved.revision,
        operationKey: randomUUID(),
      });
      expect((await workflow.task.get(taskScope)).stageId).toBe("intake");
    }
    const saved = await workflow.tasksToStages.byOperation(
      task.id,
      operationKey,
    );
    expect(saved?.detail).toMatchObject({
      stageId: destination,
      previousStageId: "intake",
    });
  },
);

it("applies a published first stage to new linear tasks", async () => {
  const { workflow, scope, actorId, funnel, task, openInput } = await fixture({
    progression: "linear",
    initialStageId: "work",
    stages: [{ id: "work", name: "Work", actions: [] }],
  });
  const revised = await workflow.funnel.save({
    ...scope,
    funnelId: funnel.id,
    name: funnel.name,
    kind: funnel.kind,
    expectedRevision: funnel.revision,
    definition: {
      ...funnel.definition,
      stages: [
        { id: "terms", name: "Terms", actions: [] },
        ...funnel.definition.stages,
      ],
    },
  });
  expect(revised.definition.initialStageId).toBe("terms");
  const taskScope = { ...scope, taskId: task.id };
  expect(await workflow.task.get(taskScope)).toMatchObject({
    stageId: "work",
    revision: task.revision,
  });
  expect(await workflow.tasksToStages.stageStates(task.id)).toEqual({
    work: "current",
  });
  const finished = await workflow.task.transition({
    ...taskScope,
    actorId,
    actorKind: "manager",
    expectedRevision: task.revision,
    actionId: "advance-manually",
    operationKey: randomUUID(),
    evidence: { kind: "manual", reason: "Work complete" },
  });
  expect(finished).toMatchObject({ stageId: "work", outcome: "completed" });

  const fresh = await workflow.task.open({
    ...openInput,
    expectedFunnelRevision: revised.revision,
    operationKey: randomUUID(),
  });
  expect(fresh.stageId).toBe("terms");
  expect(await workflow.tasksToStages.stageStates(fresh.id)).toEqual({
    terms: "current",
    work: "pending",
  });
});

it("keeps relation IDs, entry points and open tasks consistent when linear stages are moved or unlinked", async () => {
  const stage = (id: string) => ({ id, name: id, actions: [] });
  const [intake, design, review, extra] = [
    "intake",
    "design",
    "review",
    "extra",
  ].map(stage);
  const { workflow, scope, actorId, funnel, task, openInput } = await fixture({
    progression: "linear",
    initialStageId: intake.id,
    stages: [intake, design, review, extra],
  });
  const taskScope = { ...scope, taskId: task.id };
  await workflow.task.transition({
    ...taskScope,
    actorId,
    actorKind: "manager",
    expectedRevision: task.revision,
    actionId: "advance-manually",
    operationKey: randomUUID(),
    evidence: { kind: "manual", reason: "Intake complete" },
  });
  const readLinks = () =>
    workflow.funnelsToStages.find({
      params: {
        filters: {
          and: [{ column: "funnelId", method: "eq", value: funnel.id }],
        },
      },
    });
  const before = await readLinks();
  const edit = {
    ...scope,
    funnelId: funnel.id,
    name: funnel.name,
    kind: funnel.kind,
    expectedRevision: funnel.revision,
    definition: { ...funnel.definition, stages: [review, intake, design] },
  };
  const saved = await workflow.funnel.save(edit);
  expect(await workflow.funnel.save(edit)).toEqual(saved);
  expect(
    await workflow.funnel.getBySlug({ ...scope, funnelSlug: funnel.slug }),
  ).toEqual(saved);
  expect(saved.definition.initialStageId).toBe(review.id);
  expect(saved.definition.stages.map(({ id }) => id)).toEqual([
    "review",
    "intake",
    "design",
  ]);
  const after = (await readLinks()).sort((a, b) => a.position - b.position);
  expect(after.map(({ id }) => id)).toEqual(
    [review, intake, design].map(
      (s) =>
        before.find((row) => row.stageId === stageUuid(s.id, funnel.id))!.id,
    ),
  );
  expect(await workflow.task.get(taskScope)).toMatchObject({
    stageId: review.id,
  });
  expect(await workflow.tasksToStages.stageStates(task.id)).toMatchObject({
    intake: "completed",
    design: "required",
    review: "current",
  });
  expect(
    (await workflow.task.getFunnel(taskScope)).definition.stages.map(
      ({ id }) => id,
    ),
  ).toEqual(["review", "intake", "design"]);
  const fresh = await workflow.task.open({
    ...openInput,
    operationKey: randomUUID(),
  });
  expect(fresh.stageId).toBe(review.id);
  expect(await workflow.tasksToStages.stageStates(fresh.id)).toEqual({
    review: "current",
    intake: "pending",
    design: "pending",
  });
  await expect(
    workflow.funnel.save({
      ...edit,
      expectedRevision: saved.revision,
      definition: { ...saved.definition, stages: [intake, design] },
    }),
  ).rejects.toThrow('open tasks in "review"');
  expect(await workflow.funnel.get(scope.storeId, funnel.id)).toEqual(saved);
  await workflow.funnelsToStages.update({
    id: after[2].id,
    data: { position: -1 },
  });
  const reordered = await workflow.funnel.get(scope.storeId, funnel.id);
  expect(reordered.definition.initialStageId).toBe(design.id);
  expect(reordered.definition.stages[0].actions[0].nextStageId).toBe(review.id);
  expect(await workflow.task.get(taskScope)).toMatchObject({
    stageId: design.id,
  });
});

it("continues an open task on its original stage ID when a saved delivery graph becomes editable agent work", async () => {
  const employee = randomUUID();
  const currencyId = randomUUID();
  const { workflow, scope, task, funnel, actorId } = await fixture(
    {
      initialStageId: "deliver",
      stages: [
        {
          id: "deliver",
          name: "Выдача",
          behavior: "order-file-delivery",
          defaultAssigneeSubjectId: employee,
          workFunding: {
            payer: "customer",
            multiplier: "0",
            currencyId,
            maxStageAmount: "0",
            maxRunAmount: "0",
          },
          actions: [
            {
              id: "legacy",
              name: "Original released",
              actors: ["system"],
              evidence: ["delivery"],
              deliveryStage: "delivered",
              nextStageId: "follow-up",
            },
          ],
        },
        {
          id: "follow-up",
          name: "Обратная связь",
          actions: [
            {
              id: "close",
              name: "Завершить",
              actors: ["manager"],
              evidence: ["manual"],
              outcome: "completed",
            },
          ],
        },
      ],
    },
    "individual-service",
  );
  expect(task.stageId).toBe("deliver");
  const taskScope = { ...scope, taskId: task.id };
  const saved = await workflow.funnel.edit(
    {
      kind: "save-funnel-stage",
      funnel: {
        ...scope,
        funnelId: funnel.id,
        expectedRevision: funnel.revision,
        stage: { ...funnel.definition.stages[1], name: "Отзыв" },
      },
    },
    actorId,
  );
  const runtime = await workflow.task.getFunnel(taskScope);
  expect(runtime.definition).toEqual(saved.definition);
  expect(runtime.definition.stages.map((stage) => stage.id)).toEqual([
    "deliver",
    "follow-up",
  ]);
  const [delivery] = runtime.definition.stages;
  expect(delivery.behavior).toBeUndefined();
  expect(delivery.evidenceInstruction).toContain("прикреплён");
  const current = await workflow.task.get(taskScope);
  expect(current.stageId).toBe(task.stageId);
  const assigned = await workflow.task.assign({
    ...taskScope,
    actorId,
    assigneeId: employee,
    assigneeKind: "ai",
    expectedRevision: current.revision,
    operationKey: randomUUID(),
  });
  const event = await workflow.task.queueStageCheck(
    assigned,
    employee,
    randomUUID(),
  );
  expect(event?.id).toBeDefined();
  const latest = await workflow.task.get(taskScope);
  const transition = {
    ...taskScope,
    actorId: employee,
    actorKind: "ai" as const,
    expectedAssignmentRevision: assigned.assignmentRevision,
    expectedRevision: latest.revision,
    actionId: "advance",
    causeId: event!.id,
    operationKey: `stage-complete:${event!.id}`,
    evidence: { kind: "model-result" as const },
  };
  await expect(workflow.task.transition(transition)).rejects.toThrow(
    "must use applyStageDecision",
  );
  const decision = {
    ...taskScope,
    assigneeId: employee,
    expectedAssignmentRevision: assigned.assignmentRevision,
    expectedRevision: latest.revision,
    stageId: assigned.stageId,
    decision: "advance" as const,
  };
  const completed = await workflow.task.applyStageDecision(decision);
  expect(completed).toMatchObject({
    applied: true,
    task: { stageId: "follow-up", status: "active" },
  });
  const replay = await workflow.task.applyStageDecision(decision);
  expect(replay).toMatchObject({
    applied: false,
    task: { revision: completed.task.revision },
  });
  expect(await workflow.tasksToStages.stageStates(task.id)).toEqual({
    deliver: "completed",
    "follow-up": "current",
  });
});

const workStage = (id: string) => ({
  id,
  name: id,
  actions: [],
  evidenceInstruction: "The result is visible in the conversation.",
});

async function stageDecisionFixture(
  stages: ISaveFunnel["definition"]["stages"],
) {
  const { workflow, scope, task, actorId } = await fixture({
    progression: "linear",
    initialStageId: stages[0].id,
    stages,
  });
  const taskScope = { ...scope, taskId: task.id };
  const assigned = await workflow.task.assign({
    ...taskScope,
    actorId,
    assigneeId: actorId,
    assigneeKind: "ai",
    expectedRevision: task.revision,
    operationKey: randomUUID(),
  });
  const input: IApplyTaskStageDecision = {
    ...taskScope,
    stageId: assigned.stageId,
    expectedRevision: assigned.revision,
    expectedAssignmentRevision: assigned.assignmentRevision,
    assigneeId: actorId,
    decision: "advance",
  };
  const history = () => workflow.task.history(taskScope);
  const stageStates = () => workflow.tasksToStages.stageStates(task.id);
  return { workflow, input, history, stageStates };
}

it("applies a work decision once and reads progress from the stage relations", async () => {
  const { workflow, input, history, stageStates } = await stageDecisionFixture([
    workStage("brief"),
    workStage("review"),
  ]);
  const originalHistory = await history();
  const stale = await workflow.task.applyStageDecision({
    ...input,
    expectedAssignmentRevision: input.expectedAssignmentRevision - 1,
  });
  expect(stale.applied).toBe(false);
  const attempts = await Promise.all([
    workflow.task.applyStageDecision(input),
    workflow.task.applyStageDecision(input),
  ]);
  expect(attempts.map(({ applied }) => applied).sort()).toEqual([false, true]);
  expect(attempts.map(({ task }) => task.stageId)).toEqual([
    "review",
    "review",
  ]);
  expect(await stageStates()).toEqual({
    brief: "completed",
    review: "current",
  });

  const finished = await workflow.task.applyStageDecision({
    ...input,
    stageId: "review",
    expectedRevision: input.expectedRevision + 1,
  });
  expect(finished).toMatchObject({
    applied: true,
    task: { status: "closed", stageId: "review", outcome: "completed" },
  });
  expect(await stageStates()).toEqual({
    brief: "completed",
    review: "completed",
  });
  expect(await history()).toEqual(originalHistory);
  expect(await workflow.tasksToStages.pendingHeads(10, input.taskId)).toEqual(
    [],
  );
});

it("retains a silent linear stage visit after the task revisits that stage", async () => {
  const { workflow, input, history, stageStates } = await stageDecisionFixture([
    workStage("brief"),
    workStage("review"),
    workStage("done"),
  ]);
  const originalHistory = await history();
  const advanced = await workflow.task.applyStageDecision(input);
  expect(advanced).toMatchObject({
    applied: true,
    task: { stageId: "review" },
  });
  expect(await history()).toEqual(originalHistory);

  const operationKey = randomUUID();
  const taskScope = { storeId: input.storeId, taskId: input.taskId };
  const actorId = input.assigneeId!;
  const moved = await workflow.task.transition({
    ...taskScope,
    actorId,
    actorKind: "manager",
    expectedRevision: advanced.task.revision,
    operationKey,
    actionId: "advance-manually",
    evidence: { kind: "manual", reason: "Approved review" },
  });
  expect(moved.stageId).toBe("done");
  const funnel = await workflow.task.getFunnel(taskScope);
  await workflow.funnel.edit(
    {
      kind: "delete-funnel-stage",
      funnel: {
        storeId: input.storeId,
        funnelId: funnel.id,
        expectedRevision: funnel.revision,
        stageId: "done",
        targetStageId: "review",
      },
    },
    actorId,
  );
  expect(await stageStates()).toEqual({
    brief: "completed",
    review: "current",
    done: "closed",
  });
  const saved = await workflow.tasksToStages.byOperation(
    input.taskId,
    operationKey,
  );
  expect(saved?.detail).toMatchObject({
    stageId: "done",
    previousStageId: "review",
  });
  expect((await history()).items.map(({ kind }) => kind)).toEqual([
    "migrated",
    "transitioned",
    "assigned",
    "opened",
  ]);
});

it("rolls back the task when saving the next stage state or visit fails", async () => {
  const { workflow, input, stageStates } = await stageDecisionFixture([
    workStage("brief"),
    workStage("review"),
  ]);
  const expectUnchanged = async () => {
    expect(await workflow.task.get(input)).toMatchObject({
      stageId: "brief",
      revision: input.expectedRevision,
    });
    expect(await stageStates()).toEqual({
      brief: "current",
      review: "pending",
    });
  };
  const progress = workflow.tasksToStages;
  const updateStage = progress.setStageState.bind(progress);
  const patch = jest
    .spyOn(progress, "setStageState")
    .mockImplementation(async (task, key, variant) => {
      if (key === "review") {
        throw new Error("Stage state write failed");
      }
      await updateStage(task, key, variant);
    });
  try {
    await expect(workflow.task.applyStageDecision(input)).rejects.toThrow(
      "Stage state write failed",
    );
    await expectUnchanged();
  } finally {
    patch.mockRestore();
  }
  const visit = jest
    .spyOn(progress, "recordStageVisit")
    .mockRejectedValueOnce(new Error("Stage visit write failed"));
  try {
    await expect(workflow.task.applyStageDecision(input)).rejects.toThrow(
      "Stage visit write failed",
    );
    await expectUnchanged();
  } finally {
    visit.mockRestore();
  }
});

it("closes a rejected stage and leaves subsequent stages pending", async () => {
  const { workflow, input, history, stageStates } = await stageDecisionFixture([
    workStage("brief"),
    workStage("review"),
  ]);
  const originalHistory = await history();
  const reject = { ...input, decision: "reject" as const };
  await expect(workflow.task.applyStageDecision(reject)).resolves.toMatchObject(
    {
      applied: true,
      task: {
        status: "closed",
        stageId: "brief",
        outcome: "closed-without-result",
      },
    },
  );
  await expect(workflow.task.applyStageDecision(reject)).resolves.toMatchObject(
    {
      applied: false,
    },
  );
  expect(await stageStates()).toEqual({ brief: "closed", review: "pending" });
  expect(await history()).toEqual(originalHistory);
});

it("keeps a reminding task open and closes it only when its deadline expires", async () => {
  const { workflow, input, history, stageStates } = await stageDecisionFixture([
    {
      ...workStage("brief"),
      waiting: {
        expectedEvent: "message",
        deadlineSeconds: 600,
        reminderSeconds: [60],
        completionEvidence: ["model-result"],
      },
    },
    workStage("review"),
  ]);
  const originalHistory = await history();
  const deadline = { ...input, decision: "deadline" as const };
  await getDrizzle({})
    .update(Task)
    .set({ nextActionAt: new Date(0) })
    .where(eq(Task.id, input.taskId));
  await expect(
    workflow.task.applyStageDecision(deadline),
  ).resolves.toMatchObject({
    applied: false,
    task: { status: "waiting", timer: { kind: "reminder" } },
  });
  await getDrizzle({})
    .update(Task)
    .set({ deadlineAt: new Date(0) })
    .where(eq(Task.id, input.taskId));
  await expect(workflow.task.applyStageDecision(input)).resolves.toMatchObject({
    applied: false,
    task: { status: "waiting", timer: { kind: "reminder" } },
  });
  const task = await workflow.task.get(input);
  await expect(
    workflow.task.applyTimer({ ...input, timerKey: task.timer!.key }),
  ).resolves.toMatchObject({
    applied: true,
    event: null,
    task: { status: "closed", outcome: "closed-without-result", timer: null },
  });
  expect(await stageStates()).toEqual({ brief: "closed", review: "pending" });
  expect(await history()).toEqual(originalHistory);
});

it("keeps a linear work stage waiting with no reminders configured", async () => {
  const { workflow, input, history, stageStates } = await stageDecisionFixture([
    {
      ...workStage("brief"),
      waiting: {
        expectedEvent: "message",
        deadlineSeconds: 600,
        reminderSeconds: [],
        completionEvidence: ["model-result"],
      },
    },
  ]);
  const originalHistory = await history();
  const waiting = {
    status: "waiting",
    deadlineAt: null,
    nextActionAt: null,
    timer: null,
  };
  await expect(
    workflow.task.getWork({
      ...input,
      assigneeId: input.assigneeId!,
    }),
  ).resolves.toMatchObject({ task: waiting });

  // An older installation may still have a scheduled deadline with no reminders.
  const timer = { kind: "deadline" as const, number: 0, key: randomUUID() };
  await getDrizzle({})
    .update(Task)
    .set({ deadlineAt: new Date(0), nextActionAt: new Date(0), timer })
    .where(eq(Task.id, input.taskId));
  const result = await workflow.task.applyTimer({
    ...input,
    timerKey: timer.key,
  });
  expect(result).toMatchObject({ applied: false, event: null, task: waiting });
  expect(await stageStates()).toEqual({ brief: "current" });
  expect(await history()).toEqual(originalHistory);
  await expect(
    workflow.task.applyStageDecision({
      ...input,
      expectedRevision: result.task.revision,
    }),
  ).resolves.toMatchObject({
    applied: true,
    task: { status: "closed", outcome: "completed" },
  });
});

it("does not advance an order payment stage on a work decision", async () => {
  const { workflow, input, stageStates } = await stageDecisionFixture([
    { ...workStage("payment"), behavior: "ecommerce-module-order-payment" },
  ]);
  await expect(workflow.task.applyStageDecision(input)).rejects.toThrow(
    "This stage cannot advance by a work decision",
  );
  expect(await stageStates()).toEqual({ payment: "current" });
});

it("edits funnel parts independently and moves unfinished work without recording payment or delivery", async () => {
  const { workflow, scope, actorId, task, funnel, openInput } = await fixture({
    progression: "linear",
    initialStageId: "brief",
    goal: "Original goal",
    stages: [
      { id: "brief", name: "Brief", actions: [] },
      {
        id: "payment",
        name: "Payment",
        behavior: "ecommerce-module-order-payment",
        actions: [],
      },
      {
        id: "delivery",
        name: "Delivery",
        behavior: "order-file-delivery",
        actions: [],
      },
    ],
  });
  const base = {
    ...scope,
    funnelId: funnel.id,
    expectedRevision: funnel.revision,
  };
  const readStorage = async () =>
    getPostgresClient()`select f.id, f.position, f.xmin::text as link_write, s.key, s.xmin::text as stage_write from sps_cm_funnels_to_stages f join sps_cm_stage s on s.id=f.stage_id where f.funnel_id=${funnel.id} order by f.position`;
  const original = await readStorage();
  const settings = await workflow.funnel.edit(
    {
      kind: "save-funnel-settings",
      funnel: { ...base, name: "New name", goal: "New goal" },
    },
    actorId,
  );
  expect(await readStorage()).toEqual(original);
  const patch = {
    kind: "save-funnel-stage" as const,
    funnel: {
      ...base,
      expectedRevision: settings.revision,
      stage: { ...settings.definition.stages[0], name: "Revised brief" },
    },
  };
  const edited = await workflow.funnel.edit(patch, actorId);
  expect(edited).toMatchObject({
    name: "New name",
    definition: { goal: "New goal" },
  });
  const changed = await readStorage();
  expect(changed.slice(1)).toEqual(original.slice(1));
  expect(changed[0].link_write).toBe(original[0].link_write);
  expect(changed[0].stage_write).not.toBe(original[0].stage_write);
  await expect(
    workflow.funnel.edit(
      {
        ...patch,
        funnel: {
          ...patch.funnel,
          stage: { ...patch.funnel.stage, name: "Stale" },
        },
      },
      actorId,
    ),
  ).rejects.toThrow("Reload");
  await expect(
    workflow.funnel.edit(
      {
        kind: "move-funnel-stage",
        funnel: {
          ...base,
          storeId: randomUUID(),
          expectedRevision: edited.revision,
          stageId: "payment",
          targetStageId: "brief",
        },
      },
      actorId,
    ),
  ).rejects.toThrow("in this store");
  const revision = { ...base, expectedRevision: edited.revision };
  const deletion = {
    kind: "delete-funnel-stage" as const,
    funnel: { ...revision, stageId: "brief" },
  };
  await expect(workflow.funnel.edit(deletion, actorId)).rejects.toThrow(
    "open tasks",
  );
  await expect(
    workflow.funnel.edit(
      { ...deletion, funnel: { ...deletion.funnel, targetStageId: "brief" } },
      actorId,
    ),
  ).rejects.toThrow("different stage");
  expect((await workflow.funnel.get(scope.storeId, funnel.id)).revision).toBe(
    edited.revision,
  );
  const closed = await workflow.task.open({
    ...openInput,
    operationKey: randomUUID(),
  });
  await workflow.task.close({
    ...scope,
    taskId: closed.id,
    actorId,
    expectedRevision: closed.revision,
    operationKey: randomUUID(),
    reason: "Cancelled",
  });
  const before = await workflow.task.get({ ...scope, taskId: task.id });
  await expect(
    workflow.funnel.edit(
      {
        ...deletion,
        funnel: { ...deletion.funnel, targetStageId: "delivery" },
      },
      actorId,
      {
        async onMigrated() {
          throw new Error("Employee unavailable");
        },
      },
    ),
  ).rejects.toThrow("Employee unavailable");
  expect(await workflow.task.get({ ...scope, taskId: task.id })).toEqual(
    before,
  );
  expect((await workflow.funnel.get(scope.storeId, funnel.id)).revision).toBe(
    edited.revision,
  );
  const removed = await workflow.funnel.edit(
    { ...deletion, funnel: { ...deletion.funnel, targetStageId: "delivery" } },
    actorId,
  );
  const moved = await workflow.task.get({ ...scope, taskId: task.id });
  expect(moved).toMatchObject({
    stageId: "delivery",
    revision: before.revision + 1,
    assignmentRevision: before.assignmentRevision + 1,
  });
  expect(await workflow.tasksToStages.stageStates(task.id)).toEqual({
    brief: "closed",
    payment: "pending",
    delivery: "current",
  });
  expect(await workflow.tasksToStages.stageStates(closed.id)).toEqual({
    brief: "closed",
    payment: "pending",
    delivery: "pending",
  });
  const history = await workflow.task.history({ ...scope, taskId: task.id });
  expect(history.items[0]).toMatchObject({
    kind: "migrated",
    actorId,
    detail: { previousStageId: "brief", stageId: "delivery" },
  });
  expect(history.items[0].detail.evidence).toBeUndefined();
  await expect(
    workflow.funnel.edit(
      {
        kind: "delete-funnel-stage",
        funnel: {
          ...base,
          expectedRevision: removed.revision,
          stageId: "payment",
          targetStageId: "missing",
        },
      },
      actorId,
    ),
  ).rejects.toThrow("does not belong to this funnel");
  const added = await workflow.funnel.edit(
    {
      kind: "save-funnel-stage",
      funnel: {
        ...base,
        expectedRevision: removed.revision,
        stage: { id: "follow-up", name: "Follow-up", actions: [] },
      },
    },
    actorId,
  );
  expect(added.definition.stages.map(({ id }) => id)).toEqual([
    "payment",
    "delivery",
    "follow-up",
  ]);
  const reordered = await workflow.funnel.edit(
    {
      kind: "move-funnel-stage",
      funnel: {
        ...base,
        expectedRevision: added.revision,
        stageId: "follow-up",
        targetStageId: "delivery",
      },
    },
    actorId,
  );
  expect(
    (await workflow.funnel.getBySlug({ ...scope, funnelSlug: funnel.slug }))
      .definition,
  ).toEqual(reordered.definition);
  expect(reordered.definition.stages.map(({ id }) => id)).toEqual([
    "payment",
    "follow-up",
    "delivery",
  ]);
  const concurrentScope = { ...base, expectedRevision: reordered.revision };
  const raced = await Promise.allSettled([
    workflow.funnel.edit(
      {
        kind: "save-funnel-settings",
        funnel: { ...concurrentScope, name: "Concurrent name" },
      },
      actorId,
    ),
    workflow.funnel.edit(
      {
        kind: "save-funnel-stage",
        funnel: {
          ...concurrentScope,
          stage: { id: "follow-up", name: "Concurrent stage", actions: [] },
        },
      },
      actorId,
    ),
  ]);
  expect(raced.filter((entry) => entry.status === "fulfilled")).toHaveLength(1);
  expect(raced.filter((entry) => entry.status === "rejected")).toHaveLength(1);
  expect((await workflow.funnel.get(scope.storeId, funnel.id)).revision).toBe(
    reordered.revision + 1,
  );
});

it("reopens a previously completed target and removes an unoccupied stage without a transfer", async () => {
  const { workflow, scope, actorId, task, funnel } = await fixture({
    progression: "linear",
    initialStageId: "brief",
    stages: ["brief", "work", "optional"].map((id) => ({
      id,
      name: id,
      actions: [],
    })),
  });
  const taskScope = { ...scope, taskId: task.id };
  const advanced = await workflow.task.transition({
    ...taskScope,
    actorId,
    actorKind: "manager",
    expectedRevision: task.revision,
    operationKey: randomUUID(),
    actionId: "advance-manually",
    evidence: { kind: "manual", reason: "Approved brief" },
  });
  const edit = {
    ...scope,
    funnelId: funnel.id,
    expectedRevision: funnel.revision,
  };
  const moved = await workflow.funnel.edit(
    {
      kind: "delete-funnel-stage",
      funnel: { ...edit, stageId: "work", targetStageId: "brief" },
    },
    actorId,
  );
  expect(await workflow.tasksToStages.stageStates(task.id)).toEqual({
    brief: "current",
    work: "closed",
    optional: "pending",
  });
  const history = await workflow.task.history(taskScope);
  expect(history.items.map(({ kind }) => kind)).toEqual([
    "migrated",
    "transitioned",
    "opened",
  ]);
  expect(history.items[1].detail.evidence).toMatchObject({
    kind: "manual",
    reason: "Approved brief",
  });
  await expect(
    workflow.task.transition({
      ...taskScope,
      actorId,
      actorKind: "manager",
      expectedRevision: advanced.revision,
      actionId: "advance-manually",
      operationKey: randomUUID(),
      evidence: { kind: "manual", reason: "stale" },
    }),
  ).rejects.toThrow("Reload");
  const cleaned = await workflow.funnel.edit(
    {
      kind: "delete-funnel-stage",
      funnel: {
        ...edit,
        expectedRevision: moved.revision,
        stageId: "optional",
      },
    },
    actorId,
  );
  expect(cleaned.definition.stages.map(({ id }) => id)).toEqual(["brief"]);
});

it("shares tasks among same-store funnels and executes only their primary funnel", async () => {
  const { workflow, scope, actorId, funnel, task, openInput, saveInput } =
    await fixture();
  const other = await fixture();
  await expect(
    workflow.funnel.replaceTaskPrimaryFunnel({
      taskId: task.id,
      fromId: funnel.id,
      toId: other.funnel.id,
      revision: task.revision,
      assignmentRevision: task.assignmentRevision,
    }),
  ).rejects.toThrow("another store");
  await expect(workflow.funnel.update()).rejects.toThrow("funnel commands");
  await expect(workflow.funnel.delete()).rejects.toThrow("retained");
  const related = await workflow.funnel.save({
    ...saveInput,
    name: "Related",
    operationKey: randomUUID(),
  });
  originalStages.set(scope.storeId, [
    ...(originalStages.get(scope.storeId) ?? []),
    ...related.definition.stages.map((stage) =>
      stageUuid(stage.id, related.id),
    ),
  ]);
  const second = await workflow.task.open({
    ...openInput,
    operationKey: randomUUID(),
  });
  const taskScope = { ...scope, taskId: task.id };
  const attach = { ...taskScope, funnelId: related.id };
  const [link, replay] = await Promise.all([
    workflow.task.attachFunnel(attach),
    workflow.task.attachFunnel(attach),
  ]);
  expect(link).toMatchObject({
    taskId: task.id,
    funnelId: related.id,
    variant: "related",
  });
  expect(replay.id).toBe(link.id);
  await workflow.task.attachFunnel({ ...attach, taskId: second.id });
  for (const filter of [
    {},
    { funnelId: funnel.id },
    { funnelId: related.id },
  ]) {
    const page = await workflow.task.list({ ...scope, ...filter });
    expect(page.items).toHaveLength(2);
    expect(new Set(page.items.map((row) => row.id))).toEqual(
      new Set([task.id, second.id]),
    );
    expect(page.items.every((row) => row.funnelId === funnel.id)).toBe(true);
  }
  const membership = {
    params: {
      filters: {
        and: [
          {
            column: "funnelId",
            method: "inArray" as const,
            value: [related.id, funnel.id],
          },
        ],
      },
    },
  };
  expect(await workflow.task.count(membership)).toBe(2);
  expect(await workflow.task.find(membership)).toHaveLength(2);
  await expect(
    workflow.task.attachFunnel({ ...taskScope, funnelId: other.funnel.id }),
  ).rejects.toThrow("same store");
  await expect(
    workflow.task.attachFunnel({ ...attach, storeId: other.scope.storeId }),
  ).rejects.toThrow("does not exist in this store");
  const primary = await workflow.task.attachFunnel({
    ...taskScope,
    funnelId: funnel.id,
  });
  await expect(
    workflow.funnelsToTasks.delete({ id: primary.id }),
  ).rejects.toThrow("executing funnel");
  const waiting = await workflow.task.transition({
    ...taskScope,
    actorId,
    actorKind: "manager",
    actionId: "wait",
    expectedRevision: task.revision,
    operationKey: randomUUID(),
    evidence: { kind: "manual", reason: "awaiting reply" },
  });
  await workflow.funnel.save({
    ...scope,
    funnelId: related.id,
    name: related.name,
    kind: related.kind,
    expectedRevision: related.revision,
    definition: {
      initialStageId: "new",
      stages: [{ id: "new", name: "New", actions: [] }],
    },
  });
  expect(await workflow.task.get(taskScope)).toMatchObject({
    funnelId: funnel.id,
    stageId: "waiting",
    revision: waiting.revision,
    timer: waiting.timer,
  });
  await getDrizzle({})
    .update(Task)
    .set({ nextActionAt: new Date(Date.now() - 1000) })
    .where(eq(Task.id, task.id));
  expect((await workflow.task.listDue(scope)).map((row) => row.id)).toEqual([
    task.id,
  ]);
  expect(
    await workflow.task.applyTimer({
      ...taskScope,
      timerKey: waiting.timer!.key,
    }),
  ).toMatchObject({ applied: true });
  await workflow.funnelsToTasks.delete({ id: link.id });
  expect(
    (await workflow.task.list({ ...scope, funnelId: related.id })).items.map(
      (row) => row.id,
    ),
  ).toEqual([second.id]);
});

it("assigns distinct slugs for simultaneous creates and reserves the new route", async () => {
  const { workflow, scope, saveInput } = await fixture();
  const name = "Новая воронка";
  const created = await Promise.all([
    workflow.funnel.save({ ...saveInput, name, operationKey: randomUUID() }),
    workflow.funnel.save({ ...saveInput, name, operationKey: randomUUID() }),
  ]);
  expect(new Set(created.map((funnel) => funnel.slug))).toEqual(
    new Set(["novaya-voronka", "novaya-voronka-2"]),
  );

  const reservedName = await workflow.funnel.save({
    ...saveInput,
    name: "new",
    operationKey: randomUUID(),
  });
  expect(reservedName.slug).toBe("new-funnel");
  await expect(
    workflow.funnel.getBySlug({ ...scope, funnelSlug: "new" }),
  ).rejects.toThrow();
  await expect(
    workflow.funnel.getBySlug({
      storeId: randomUUID(),
      funnelSlug: reservedName.slug,
    }),
  ).rejects.toThrow("Funnel does not exist in this store");
});

it("keeps occupied stages and updates the rules for waiting tasks", async () => {
  const { actorId, workflow, scope, funnel, task } = await fixture();
  const taskScope = { ...scope, taskId: task.id };
  const waiting = await workflow.task.transition({
    ...taskScope,
    actorId,
    actorKind: "manager",
    expectedRevision: task.revision,
    operationKey: randomUUID(),
    actionId: "wait",
    evidence: { kind: "manual", reason: "Waiting for the customer's reply" },
  });
  const edit = {
    ...scope,
    funnelId: funnel.id,
    kind: funnel.kind,
    name: funnel.name,
    expectedRevision: funnel.revision,
  };
  const [intake, waitingStage] = discussion.stages;
  await expect(
    workflow.funnel.save({
      ...edit,
      definition: { ...discussion, stages: [{ ...intake, actions: [] }] },
    }),
  ).rejects.toThrow("Awaiting reply");

  const withoutWaiting = {
    ...edit,
    definition: {
      ...discussion,
      stages: [intake, { ...waitingStage, waiting: undefined }],
    },
  };
  const updated = await workflow.funnel.save(withoutWaiting);
  expect(await workflow.funnel.save(withoutWaiting)).toEqual(updated);
  expect(await workflow.task.get(taskScope)).toMatchObject({
    stageId: "waiting",
    status: "active",
    timer: null,
  });
  expect(
    await workflow.task.applyTimer({
      ...taskScope,
      timerKey: waiting.timer!.key,
    }),
  ).toMatchObject({ event: null, applied: false });
});

it("keeps stage history after removing a closed task's stage", async () => {
  const { workflow, scope, task, funnel, saveInput, actorId } = await fixture();
  const taskScope = { ...scope, taskId: task.id };
  await workflow.task.close({
    ...taskScope,
    expectedRevision: task.revision,
    actorId,
    operationKey: randomUUID(),
    reason: "Customer ended the consultation",
  });
  await workflow.funnel.save({
    ...saveInput,
    funnelId: funnel.id,
    expectedRevision: funnel.revision,
    definition: {
      initialStageId: "next",
      stages: [{ id: "next", name: "Next", actions: [] }],
    },
  });
  const history = await workflow.task.history(taskScope);
  expect(history.items.map((entry) => [entry.status, entry.comment])).toEqual([
    ["closed", "Customer ended the consultation"],
    ["active", null],
  ]);
  expect(
    (await workflow.task.getFunnel(taskScope)).definition.stages.map(
      (s) => s.id,
    ),
  ).toEqual(["next", "intake", "waiting"]);
});

it("serializes revision races, cancels replaced timers, and applies a repeated notice once", async () => {
  const { workflow, scope, actorId, task } = await fixture();
  const taskScope = { ...scope, taskId: task.id };
  const move = {
    ...taskScope,
    actorId,
    actorKind: "manager" as const,
    expectedRevision: task.revision,
    operationKey: randomUUID(),
    actionId: "wait",
    evidence: {
      kind: "manual" as const,
      reason: "The customer needs time to reply",
    },
  };
  const competing = { ...move, operationKey: randomUUID() };
  const transitions = await Promise.allSettled([
    workflow.task.transition(move),
    workflow.task.transition(competing),
  ]);
  expect(transitions.map((result) => result.status).sort()).toEqual([
    "fulfilled",
    "rejected",
  ]);
  const waiting = await workflow.task.get(taskScope);
  const assigned = await workflow.task.assign({
    ...taskScope,
    actorId,
    assigneeId: randomUUID(),
    assigneeKind: "ai",
    expectedRevision: waiting.revision,
    operationKey: randomUUID(),
  });
  await expect(
    workflow.task.getWork({
      ...taskScope,
      assigneeId: assigned.assigneeId!,
      expectedAssignmentRevision: assigned.assignmentRevision,
    }),
  ).rejects.toThrow("not accepting work");
  await expect(
    workflow.task.transition({
      ...taskScope,
      actorId: assigned.assigneeId!,
      actorKind: "ai",
      actionId: "reply",
      expectedRevision: assigned.revision,
      expectedAssignmentRevision: assigned.assignmentRevision - 1,
      evidence: { kind: "message", messageId: randomUUID() },
      operationKey: randomUUID(),
    }),
  ).rejects.toThrow("assignment has changed");
  const stale = await workflow.task.applyTimer({
    ...taskScope,
    timerKey: waiting.timer!.key,
  });
  expect(stale).toMatchObject({ event: null, applied: false });

  const db = getDrizzle({});
  await db
    .update(Task)
    .set({ nextActionAt: new Date(0) })
    .where(eq(Task.id, task.id));
  expect((await workflow.task.listDue(scope)).map((row) => row.id)).toEqual([
    task.id,
  ]);
  const timerInput = { ...taskScope, timerKey: assigned.timer!.key };
  const attempts = await Promise.all([
    workflow.task.applyTimer(timerInput),
    workflow.task.applyTimer(timerInput),
  ]);
  expect(attempts.filter((result) => result.applied)).toHaveLength(1);
  expect(attempts[0].event?.id).toBe(attempts[1].event?.id);
  expect(attempts[0].event?.kind).toBe("reminder-due");

  const current = await workflow.task.get(taskScope);
  const withEvidence = await workflow.task.recordEvidence({
    ...taskScope,
    actorId,
    actorKind: "manager",
    expectedRevision: current.revision,
    evidence: {
      kind: "manual",
      reason: "The customer confirmed the answer by phone",
    },
    operationKey: randomUUID(),
  });
  await db
    .update(Task)
    .set({ deadlineAt: new Date(0), nextActionAt: new Date(0) })
    .where(eq(Task.id, task.id));
  const closed = await workflow.task.applyTimer({
    ...taskScope,
    timerKey: withEvidence.timer!.key,
  });
  expect(closed.task).toMatchObject({
    status: "closed",
    stageId: "waiting",
    outcome: "closed-without-result",
    timer: null,
  });
  expect(closed.event).toMatchObject({
    kind: "deadline-reached",
    causeId: null,
  });
  const history = await workflow.task.history(taskScope);
  expect(history.items.map((event) => event.kind)).toEqual([
    "deadline-reached",
    "evidence-recorded",
    "reminder-due",
    "assigned",
    "transitioned",
    "opened",
  ]);
});

it("reads the opening order and offer from the task links after later attachments", async () => {
  const { workflow, scope, actorId, task, openInput } = await fixture();
  const sql = getPostgresClient();
  const suffix = randomUUID();
  const [product] =
    await sql`insert into sps_ee_product(slug,admin_title) values(${suffix},'CRM offer fixture') returning id`;
  const offers = await sql`insert into sps_ee_ss_to_ps_vn7(se_id,pt_id,sku)
    values(${scope.storeId},${product.id},${suffix + "-1"}),(${scope.storeId},${product.id},${suffix + "-2"}) returning id`;
  const orders =
    await sql`insert into sps_ee_order(type) values('history'),('history') returning id`;
  try {
    for (const order of orders) {
      await sql`insert into sps_ee_ss_to_os_v03(se_id,or_id) values(${scope.storeId},${order.id})`;
      const [line] =
        await sql`insert into sps_ee_os_to_ps_d4c(or_id,pt_id) values(${order.id},${product.id}) returning id`;
      await sql`insert into sps_ee_order_line_offer(order_line_id,offer_id) values(${line.id},${offers[1].id})`;
    }
    let current = task;
    for (const offer of offers) {
      current = await workflow.task.attachOffer({
        ...scope,
        taskId: task.id,
        actorId,
        operationKey: randomUUID(),
        expectedRevision: current.revision,
        offerId: offer.id,
      });
    }
    for (const order of orders) {
      current = await workflow.task.attachOrder({
        ...scope,
        taskId: task.id,
        actorId,
        operationKey: randomUUID(),
        expectedRevision: current.revision,
        orderId: order.id,
      });
    }
    const openingKey = randomUUID();
    const other = await workflow.task.open({
      ...openInput,
      operationKey: openingKey,
      offerId: offers[1].id,
      orderId: orders[1].id,
    });
    await workflow.task.attachOrder({
      ...scope,
      taskId: other.id,
      actorId,
      operationKey: randomUUID(),
      expectedRevision: other.revision,
      orderId: orders[0].id,
    });
    const opened = await workflow.tasksToStages.byOperation(
      other.id,
      openingKey,
    );
    expect(opened?.detail).toMatchObject({
      offerId: offers[1].id,
      productId: product.id,
      orderId: orders[1].id,
    });
    const storedOpeningOrders =
      await sql`select id from sps_cm_task_event_order where task_to_stage_id=${opened?.id}`;
    const storedOpeningOffers =
      await sql`select id from sps_cm_task_event_offer where task_to_stage_id=${opened?.id}`;
    expect(storedOpeningOrders).toHaveLength(0);
    expect(storedOpeningOffers).toHaveLength(0);
    expect(await workflow.task.findById({ id: other.id })).toMatchObject({
      offerId: offers[1].id,
      orderId: orders[1].id,
    });
    expect(new Set(current.offerIds)).toEqual(new Set(offers.map((o) => o.id)));
    expect(new Set(current.orderIds)).toEqual(new Set(orders.map((o) => o.id)));
    const page = await workflow.task.list({ ...scope, orderId: orders[1].id });
    expect(new Set(page.items.map((row) => row.id))).toEqual(
      new Set([task.id, other.id]),
    );
    const matches = await workflow.task.find({
      params: {
        filters: {
          and: [{ column: "offerId", method: "eq", value: offers[1].id }],
        },
      },
    });
    expect(new Set(matches.map((row) => row.id))).toEqual(
      new Set([task.id, other.id]),
    );
  } finally {
    await sql`delete from sps_ee_order where id=any(${orders.map((o) => o.id)}::uuid[])`;
    await sql`delete from sps_ee_product where id=${product.id}`;
  }
});

it("reads the intake form from the request's submission link", async () => {
  const { workflow, funnel, saveInput, openInput } = await fixture();
  const form = await workflow.form.create({ data: { slug: randomUUID() } });
  let requestId: string | undefined;
  try {
    await workflow.funnel.save({
      ...saveInput,
      operationKey: randomUUID(),
      funnelId: funnel.id,
      expectedRevision: funnel.revision,
      bindings: { formIds: [form.id] },
    });
    await expect(
      workflow.task.open({
        ...openInput,
        operationKey: randomUUID(),
        formId: form.id,
      }),
    ).rejects.toThrow("Form intake requires a submitted request");
    const openingKey = randomUUID();
    let taskId: string | undefined;
    const submission = await workflow.form.submit(
      { key: randomUUID(), digest: randomUUID(), formId: form.id, payload: {} },
      async (id) => {
        const opened = await workflow.task.open({
          ...openInput,
          operationKey: openingKey,
          formId: form.id,
          causeType: "request",
          causeId: id,
        });
        taskId = opened.id;
      },
    );
    requestId = submission.request.id;
    const event = await workflow.tasksToStages.byOperation(taskId!, openingKey);
    expect(event).toMatchObject({
      causeId: requestId,
      detail: { formId: form.id },
    });
    const [persisted] =
      await getPostgresClient()`select detail from sps_cm_tasks_to_stages where id=${event?.id}`;
    expect(persisted.detail).not.toHaveProperty("formId");
  } finally {
    if (requestId) {
      await workflow.request.delete({ id: requestId });
    }
    await workflow.form.delete({ id: form.id });
  }
});

it("closes a consultation using the order task links and stores only the outcome", async () => {
  const { workflow, scope, task, openInput, actorId } = await fixture({
    initialStageId: "consultation",
    stages: [
      {
        id: "consultation",
        name: "Consultation",
        actions: [
          {
            id: "convert",
            name: "Convert to an order",
            actors: ["system"],
            evidence: ["order-created"],
            outcome: "completed",
          },
        ],
      },
    ],
  });
  const ecommerce = workflow.task.modules.ecommerce;
  const order = await ecommerce.order.create({
    data: { type: "cart", status: "new" },
  });
  try {
    await ecommerce.storesToOrders.create({
      data: { storeId: scope.storeId, orderId: order.id },
    });
    const openingKey = randomUUID();
    const orderTask = await workflow.task.open({
      ...openInput,
      operationKey: openingKey,
      orderId: order.id,
    });
    const operationKey = randomUUID();
    const evidence = {
      kind: "order-created" as const,
      orderId: order.id,
      orderTaskId: orderTask.id,
    };
    const conversion = {
      ...scope,
      taskId: task.id,
      actorId,
      actorKind: "system" as const,
      expectedRevision: task.revision,
      operationKey,
      actionId: "convert",
      evidence,
    };
    await expect(workflow.task.transition(conversion)).rejects.toThrow(
      "The order does not belong to this consultation",
    );
    await workflow.tasksToTasks.create({
      data: {
        taskId: orderTask.id,
        relatedTaskId: task.id,
        variant: "consultation",
      },
    });
    const converted = await workflow.task.transition(conversion);
    expect(converted.outcome).toBe("completed");
    const event = await workflow.tasksToStages.byOperation(
      task.id,
      operationKey,
    );
    expect(event?.causeId).toBeNull();
    expect(event?.detail.evidence).toEqual({ kind: "order-created" });
    const sql = getPostgresClient();
    const [stored] =
      await sql`select detail, external_cause from sps_cm_tasks_to_stages where id=${event!.id}`;
    expect(stored.detail.evidence).toEqual({ kind: "order-created" });
    expect(stored.external_cause).toBeNull();
    expect((await workflow.task.transition(conversion)).revision).toBe(
      converted.revision,
    );
  } finally {
    await ecommerce.order.delete({ id: order.id });
  }
});

it("does not reopen acknowledged work when deferral or enqueue is retried", async () => {
  const { workflow, scope, task, openInput } = await fixture();
  const messageId = randomUUID();
  const { event } = await workflow.task.activity({
    ...scope,
    taskId: task.id,
    actorId: openInput.customerId,
    operationKey: randomUUID(),
    expectedRevision: task.revision,
    kind: "customer-message",
    messageId,
  });
  const history = workflow.tasksToStages;
  await history.setPending(event.id, true);
  expect(await history.pendingHeads(2, task.id)).toEqual([{ id: event.id }]);
  await history.setPending(event.id, false);
  await history.defer(event.id);
  await history.setPending(event.id, true);
  expect(await history.pendingHeads(2, task.id)).toEqual([]);
  expect((await history.forMessages(task.id, [messageId]))[0]).toMatchObject({
    id: event.id,
    pending: false,
  });
});

it("keeps queued work on the original request within the same task", async () => {
  const { workflow, scope, task, openInput } = await fixture();
  const activity = {
    ...scope,
    actorId: openInput.customerId,
    kind: "customer-message" as const,
  };
  const { event } = await workflow.task.activity({
    ...activity,
    taskId: task.id,
    expectedRevision: task.revision,
    operationKey: randomUUID(),
    messageId: randomUUID(),
  });
  const other = await workflow.task.open({
    ...openInput,
    operationKey: randomUUID(),
  });
  const { event: foreignEvent } = await workflow.task.activity({
    ...activity,
    taskId: other.id,
    expectedRevision: other.revision,
    operationKey: randomUUID(),
    messageId: randomUUID(),
  });
  expect(foreignEvent.revision).toBe(event.revision);

  const history = workflow.tasksToStages;
  const stageCheck = {
    taskId: task.id,
    stageId: event.stageId,
    status: event.status,
    kind: "stage-check" as const,
    revision: event.revision + 1,
    assignmentRevision: event.assignmentRevision,
    operationKey: randomUUID(),
    operationDigest: randomUUID(),
  };
  await expect(
    history.append({
      ...stageCheck,
      detail: { workRequestEventId: foreignEvent.id },
    }),
  ).rejects.toThrow("The source event must belong to this task");
  const check = await history.append({
    ...stageCheck,
    causeId: event.id,
    causeType: "task-event",
    detail: { workRequestEventId: event.id },
  });
  const restored = await history.findById({ id: check.id });
  expect(restored).toMatchObject({
    causeId: event.id,
    detail: { workRequestEventId: event.id },
  });
  expect(restored?.detail).not.toHaveProperty("causeRevision");
  expect(restored?.detail).not.toHaveProperty("workRequestRevision");
  await history.setPending(check.id, true);
  expect(await history.hasOtherPendingWork(task.id, event.id, event.id)).toBe(
    true,
  );
  expect(
    await history.hasOtherPendingWork(task.id, foreignEvent.id, event.id),
  ).toBe(false);
  await history.completeWorkReply(check.id);
  expect(await history.hasCompletedWorkReply(task.id, event.id)).toBe(true);
  await history.cancelPendingWorkChecks(task.id, event.id, event.id);
  expect((await history.findById({ id: check.id }))?.pending).toBe(false);
});

it("links every stage once, resumes earlier inserted work, and freezes completed tasks", async () => {
  const { workflow, scope, actorId, task, funnel, saveInput, openInput } =
    await fixture();
  const states = (id: string) => workflow.tasksToStages.stageStates(id);
  expect(await states(task.id)).toEqual({
    intake: "current",
    waiting: "pending",
  });
  const closed = await workflow.task.open({
    ...openInput,
    operationKey: randomUUID(),
  });
  await workflow.task.close({
    ...scope,
    taskId: closed.id,
    actorId,
    expectedRevision: closed.revision,
    operationKey: randomUUID(),
    reason: "Cancelled",
  });
  const step = (revision: number, actionId: string) => ({
    ...scope,
    taskId: task.id,
    actorId,
    actorKind: "manager" as const,
    expectedRevision: revision,
    operationKey: randomUUID(),
    actionId,
    evidence: { kind: "manual" as const, reason: "Verified" },
  });
  const first = step(task.revision, "wait");
  const [waiting, replay] = await Promise.all([
    workflow.task.transition(first),
    workflow.task.transition(first),
  ]);
  expect(waiting.revision).toBe(replay.revision);
  expect(await states(task.id)).toEqual({
    intake: "completed",
    waiting: "current",
  });
  const intermediate = {
    id: "materials",
    name: "Materials",
    instruction: "Collect material specifications",
    actions: [
      {
        id: "review",
        name: "Review",
        actors: ["manager" as const],
        evidence: ["manual" as const],
        nextStageId: "intake",
      },
    ],
  };
  const changes = {
    ...saveInput,
    funnelId: funnel.id,
    expectedRevision: funnel.revision,
    definition: {
      ...discussion,
      stages: [discussion.stages[0], intermediate, discussion.stages[1]],
    },
  };
  await Promise.all([
    workflow.funnel.save(changes),
    workflow.funnel.save(changes),
  ]);
  expect(await states(task.id)).toEqual({
    intake: "completed",
    materials: "current",
    waiting: "required",
  });
  expect(await states(closed.id)).toEqual({
    intake: "closed",
    waiting: "pending",
  });
  const current = await workflow.task.get({ ...scope, taskId: task.id });
  expect(current).toMatchObject({
    stageId: "materials",
    status: "active",
    timer: null,
  });
  const [visit] = await workflow.tasksToStages.find({
    params: {
      filters: {
        and: [
          { column: "taskId", method: "eq", value: task.id },
          { column: "kind", method: "eq", value: "stage-state" },
          { column: "variant", method: "eq", value: "history" },
          { column: "revision", method: "eq", value: current.revision },
        ],
      },
    },
  });
  expect(visit).toMatchObject({
    detail: { stageId: "materials" },
    pending: false,
  });
  await expect(
    workflow.task.transition(step(waiting.revision, "reply")),
  ).rejects.toThrow("Reload the task");
  const assigned = await workflow.task.assign({
    ...scope,
    taskId: task.id,
    actorId,
    assigneeId: actorId,
    assigneeKind: "human",
    expectedRevision: current.revision,
    operationKey: randomUUID(),
  });
  const work = await workflow.task.getWork({
    ...scope,
    taskId: task.id,
    assigneeId: actorId,
    expectedAssignmentRevision: assigned.assignmentRevision,
  });
  expect(work).toMatchObject({
    stage: { id: "materials" },
    stageStates: { intake: "completed", materials: "current" },
  });
  const resumed = await workflow.task.transition(
    step(assigned.revision, "review"),
  );
  expect(resumed).toMatchObject({ stageId: "waiting", status: "waiting" });
  expect(await states(task.id)).toEqual({
    intake: "completed",
    materials: "completed",
    waiting: "current",
  });
  expect(
    (await workflow.task.history({ ...scope, taskId: task.id })).items.every(
      (e) => e.kind !== "stage-state",
    ),
  ).toBe(true);
});

it("runs an inserted admin stage before an existing action destination and resumes that destination on completion", async () => {
  const { workflow, scope, actorId, task, funnel, openInput } = await fixture();
  const stage = await workflow.stage.create({
    data: {
      key: "proof",
      name: "Proof",
      configuration: {
        instruction: "Collect proof",
        actions: [
          {
            id: "finish",
            name: "Finish",
            actors: ["manager"],
            evidence: ["manual"],
            outcome: "completed",
          },
        ],
      },
    },
  });
  const [waitingLink] = await workflow.funnelsToStages.find({
    params: {
      filters: {
        and: [
          { column: "funnelId", method: "eq", value: funnel.id },
          { column: "position", method: "eq", value: 1 },
        ],
      },
    },
  });
  await workflow.funnelsToStages.update({
    id: waitingLink.id,
    data: { position: 2 },
  });
  await workflow.funnelsToStages.create({
    data: { stageId: stage.id, funnelId: funnel.id, position: 1 },
  });
  const another = await workflow.task.open({
    ...openInput,
    operationKey: randomUUID(),
  });
  expect(await workflow.tasksToStages.stageStates(another.id)).toEqual({
    intake: "current",
    proof: "pending",
    waiting: "pending",
  });
  const scopeForTask = { ...scope, taskId: task.id };
  const current = await workflow.task.get(scopeForTask);
  expect(await workflow.tasksToStages.stageStates(task.id)).toEqual({
    intake: "current",
    proof: "required",
    waiting: "pending",
  });
  const command = {
    ...scopeForTask,
    actorId,
    actorKind: "manager" as const,
    evidence: { kind: "manual" as const, reason: "Verified" },
  };
  const proof = await workflow.task.transition({
    ...command,
    expectedRevision: current.revision,
    actionId: "wait",
    operationKey: randomUUID(),
  });
  expect(proof.stageId).toBe("proof");
  expect(await workflow.tasksToStages.stageStates(task.id)).toEqual({
    intake: "completed",
    proof: "current",
    waiting: "required",
  });
  const waiting = await workflow.task.transition({
    ...command,
    expectedRevision: proof.revision,
    actionId: "finish",
    operationKey: randomUUID(),
  });
  expect(waiting).toMatchObject({ status: "waiting", stageId: "waiting" });
  expect(await workflow.tasksToStages.stageStates(task.id)).toEqual({
    intake: "completed",
    proof: "completed",
    waiting: "current",
  });
});

it.each([
  ["new", "canceled"],
  ["paid", "canceled"],
  ["delivering", "delivering"],
  ["completed", "completed"],
])(
  "closes an unanswered task once and handles a %s order as %s",
  async (initial, expected) => {
    const { workflow, scope, actorId, task, funnel, saveInput } =
      await fixture();
    const taskScope = { ...scope, taskId: task.id };
    const data = {
      ...taskScope,
      actorKind: "manager" as const,
      actorId,
      evidence: { kind: "manual" as const, reason: "Customer confirmed" },
    };
    const ecommerce = workflow.task.modules.ecommerce;
    const order = await ecommerce.order.create({
      data: { type: "cart", status: "new" },
    });
    try {
      await ecommerce.storesToOrders.create({
        data: { storeId: scope.storeId, orderId: order.id },
      });
      await ecommerce.order.work.register({
        ...taskScope,
        customerId: task.customerId,
        orderId: order.id,
        kind: "individual-service",
      });
      if (initial !== "new") {
        await ecommerce.order.update({
          id: order.id,
          data: { status: initial, type: "history" },
        });
      }
      const linked = await workflow.task.attachOrder({
        ...taskScope,
        actorId,
        expectedRevision: task.revision,
        orderId: order.id,
        operationKey: randomUUID(),
      });
      const waiting = await workflow.task.transition({
        ...data,
        expectedRevision: linked.revision,
        actionId: "wait",
        operationKey: randomUUID(),
      });
      const evidence = await workflow.task.recordEvidence({
        ...data,
        expectedRevision: waiting.revision,
        operationKey: randomUUID(),
      });
      await workflow.funnel.save({
        ...saveInput,
        funnelId: funnel.id,
        expectedRevision: funnel.revision,
        definition: {
          ...discussion,
          stages: [
            ...discussion.stages,
            {
              id: "signoff",
              name: "Signoff",
              actions: [
                {
                  id: "finish",
                  name: "Finish",
                  actors: ["manager"],
                  evidence: ["manual"],
                  outcome: "completed",
                },
              ],
            },
          ],
        },
      });
      await getDrizzle({})
        .update(Task)
        .set({ deadlineAt: new Date(0), nextActionAt: new Date(0) })
        .where(eq(Task.id, task.id));
      const notice = { ...taskScope, timerKey: evidence.timer!.key };
      const result = await workflow.task.applyTimer(notice);
      expect(result.task).toMatchObject({
        stageId: "waiting",
        status: "closed",
        outcome: "closed-without-result",
      });
      expect(await ecommerce.order.findById({ id: order.id })).toMatchObject({
        status: expected,
        type: "history",
      });
      if (expected === "canceled") {
        expect(await ecommerce.order.work.findByOrder(order.id)).toMatchObject({
          state: "canceled",
        });
      }
      expect(await workflow.task.applyTimer(notice)).toMatchObject({
        event: { id: result.event!.id },
        applied: false,
      });
    } finally {
      await ecommerce.order.delete({ id: order.id });
    }
  },
);
