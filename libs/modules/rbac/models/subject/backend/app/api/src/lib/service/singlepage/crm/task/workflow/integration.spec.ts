import { purgeFixture } from "../../../../../../../../../../../../../../../tools/testing/purge-fixture";
import { Hono } from "hono";
import { route as taskRoute } from "@sps/crm/models/task/sdk/model";
import {
  KV_PROVIDER,
  RBAC_PRIVILEGED_CONTEXT_KEY,
  RBAC_SECRET_KEY,
} from "@sps/shared-utils";
import { randomUUID } from "node:crypto";
import { Provider as KvProvider } from "@sps/providers-kv";
import { orderPaymentMessageKey } from "@sps/rbac/models/subject/sdk/model/src/lib/order-work";
import { v5 as stageUuid } from "uuid";
import { eq } from "drizzle-orm";
import qs from "qs";
import {
  createAppAssembly,
  registerRecordRoute,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { createService as createStore } from "@sps/ecommerce/models/store/backend/app/api/src/lib/bootstrap";
import { createModules } from "@sps/rbac/backend/app/api/src/lib/modules";
import { configureSubjectRecordAccess } from "../../../../../bootstrap";
import { Table as Task } from "@sps/crm/models/task/backend/repository/database";
import { bootstrap as bootstrapTask } from "@sps/crm/models/task/backend/app/api/src/lib/bootstrap";
import type {
  ITaskParticipants,
  IApplyTaskStageDecision,
} from "@sps/rbac/models/subject/sdk/model/src/lib/crm-task";
import { type ISaveFunnel } from "@sps/ecommerce/relations/stores-to-crm-module-funnels/sdk/model";
import { createService as createStoreFunnels } from "@sps/ecommerce/relations/stores-to-crm-module-funnels/backend/app/api/src/lib/bootstrap";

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
  configureSubjectRecordAccess(assembly);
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
  const workflow = {
    ...createModules(assembly).crm,
    funnel: createStoreFunnels(assembly),
  };
  const participants = new Map<string, ITaskParticipants>();
  workflow.task.configureServiceManager(async (id) => id === actorId);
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
        assignedAgentId: participants.get(id)?.assignedAgentId ?? null,
        openedById: participants.get(id)?.openedById ?? null,
      });
    },
    async setOpenedBy(id, openedById) {
      participants.set(id, { ...participants.get(id)!, openedById });
    },
    async linkParticipants(id, subjectIds) {
      participants.set(id, {
        ...participants.get(id)!,
        assignedAgentId: subjectIds[0] ?? null,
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

const serviceEmployee = randomUUID();
function serviceFixture(definition: ISaveFunnel["definition"]) {
  return fixture(
    {
      ...definition,
      stages: definition.stages.map((stage) => ({
        defaultAssigneeSubjectId: serviceEmployee,
        ...stage,
      })),
    },
    "individual-service",
  );
}

async function assignedDecision(
  context: Awaited<ReturnType<typeof fixture>>,
  destinationStageId?: string,
) {
  const { scope, task, actorId, workflow } = context;
  const assigned = await workflow.task.assign({
    ...scope,
    taskId: task.id,
    expectedRevision: task.revision,
    operationKey: randomUUID(),
    actorId,
    assigneeId: serviceEmployee,
    assigneeKind: "ai",
  });
  const result = await workflow.task.applyStageDecision({
    ...scope,
    taskId: task.id,
    stageId: task.stageId,
    expectedRevision: assigned.revision,
    expectedAssignmentRevision: assigned.assignmentRevision,
    assigneeId: serviceEmployee,
    destinationStageId,
    decision: "advance",
  });
  return result.task;
}

afterEach(async () => {
  await getPostgresClient().begin(async (sql) => {
    for (const id of stores.splice(0)) {
      const funnels =
        await sql`select funnel_id as id from sps_ee_stores_to_crm_funnels where store_id=${id}`;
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
      await sql`delete from sps_ee_stores_to_crm_funnels where funnel_id=any(${funnelIds}::uuid[])`;
      await sql`delete from sps_cm_funnel where id=any(${funnelIds}::uuid[])`;
      await sql`DELETE FROM sps_ee_store WHERE id = ${id}`;
    }
  });
});

afterAll(async () => {
  await getPostgresClient().end();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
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
    const { app, service } = await bootstrapTask(assembly);
    const config = service.repository.configuration?.repository;
    if (!config) throw new Error("Missing Task repository configuration");
    registerRecordRoute(taskRoute, config);
    const http = new Hono<{
      Variables: { [RBAC_PRIVILEGED_CONTEXT_KEY]: boolean };
    }>();
    http.use(async (context, next) => {
      if (
        !RBAC_SECRET_KEY ||
        context.req.header("X-RBAC-SECRET-KEY") !== RBAC_SECRET_KEY
      )
        return context.body(null, 403);
      context.set(RBAC_PRIVILEGED_CONTEXT_KEY, true);
      return next();
    });
    http.route(taskRoute, app.hono);
    const headers = { "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY as string };
    const read = async (ids: string[]) => {
      const query = qs.stringify({
        filters: {
          and: [{ column: "id", method: "inArray", value: ids }],
        },
        limit: ids.length,
      });
      const response = await http.request(`${taskRoute}?${query}`, { headers });
      expect(response.status).toBe(200);
      const metadata = (await response.json()) as {
        metadataOnly: boolean;
        data: { id: string }[];
      };
      expect(metadata.metadataOnly).toBe(true);
      expect(metadata.data.every((row) => !("funnelId" in row))).toBe(true);
      return Promise.all(
        metadata.data.map(async ({ id }) => {
          const detail = await http.request(`${taskRoute}/${id}`, { headers });
          expect(detail.status).toBe(200);
          return (await detail.json()).data;
        }),
      );
    };
    const incomplete = {
      id: incompleteId,
      stageId: task.stageId,
    };
    const records = await read([task.id, incompleteId]);
    expect(records).toHaveLength(2);
    expect(records).toEqual(
      expect.arrayContaining([
        expect.objectContaining(incomplete),
        expect.objectContaining({
          id: task.id,
          stageId: task.stageId,
        }),
      ]),
    );
    for (const row of records) {
      expect(row).not.toHaveProperty("funnelId");
      expect(row).not.toHaveProperty("customerId");
    }
    expect(await workflow.task.findById({ id: task.id })).toMatchObject({
      funnelId: task.funnelId,
      customerId: task.customerId,
    });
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
  const context = await serviceFixture({
    initialStageId: "work",
    stages: [{ id: "work", name: "Work", actions: [] }],
  });
  const { workflow, scope, actorId, funnel, task, openInput } = context;
  const revised = await workflow.funnel.save({
    ...scope,
    funnelId: funnel.id,
    name: funnel.name,
    kind: funnel.kind,
    expectedRevision: funnel.revision,
    definition: {
      ...funnel.definition,
      stages: [
        {
          id: "terms",
          name: "Terms",
          defaultAssigneeSubjectId: serviceEmployee,
          actions: [],
        },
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
  const finished = await assignedDecision(context, undefined);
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
  const stage = (id: string) => ({
    id,
    name: id,
    defaultAssigneeSubjectId: serviceEmployee,
    actions: [],
  });
  const [intake, design, review, extra] = [
    "intake",
    "design",
    "review",
    "extra",
  ].map(stage);
  const context = await serviceFixture({
    initialStageId: intake.id,
    stages: [intake, design, review, extra],
  });
  const { workflow, scope, actorId, funnel, task, openInput } = context;
  const taskScope = { ...scope, taskId: task.id };
  await assignedDecision(context, design.id);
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
  expect(reordered.definition.stages[0].actions).toEqual([]);
  expect(await workflow.task.get(taskScope)).toMatchObject({
    stageId: design.id,
  });
});

it("continues assigned work on the original stage ID when a funnel becomes linear", async () => {
  const employee = randomUUID();
  const { workflow, scope, task, funnel, actorId } = await fixture(
    {
      initialStageId: "deliver",
      stages: [
        {
          id: "deliver",
          name: "Выдача",
          defaultAssigneeSubjectId: employee,
          evidenceInstruction: "Результат прикреплён к сообщению.",
          actions: [
            {
              id: "deliver",
              name: "Original released",
              actors: ["ai"],
              evidence: ["model-result"],
              nextStageId: "follow-up",
            },
          ],
        },
        {
          id: "follow-up",
          name: "Обратная связь",
          defaultAssigneeSubjectId: employee,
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
  const operationId = randomUUID();
  const latest = await workflow.task.get(taskScope);
  const transition = {
    ...taskScope,
    actorId: employee,
    actorKind: "ai" as const,
    expectedAssignmentRevision: assigned.assignmentRevision,
    expectedRevision: latest.revision,
    actionId: "advance",
    causeId: operationId,
    operationKey: `stage-complete:${operationId}`,
    evidence: { kind: "model-result" as const },
  };
  await expect(workflow.task.transition(transition)).rejects.toThrow(
    "assigned administrator advances",
  );
  const decision = {
    ...taskScope,
    assigneeId: employee,
    expectedAssignmentRevision: assigned.assignmentRevision,
    expectedRevision: latest.revision,
    stageId: assigned.stageId,
    destinationStageId: "follow-up",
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

it("keeps the configured employee on an open service order", async () => {
  const { workflow, scope, task, funnel, actorId } = await serviceFixture({
    initialStageId: "work",
    stages: [workStage("work"), workStage("approval")],
  });
  const employeeId = randomUUID();
  await expect(
    workflow.task.assign({
      ...scope,
      taskId: task.id,
      actorId,
      assigneeId: employeeId,
      assigneeKind: "ai",
      expectedRevision: task.revision,
      operationKey: randomUUID(),
    }),
  ).rejects.toThrow("assigned service employee");
  await expect(
    workflow.funnel.edit(
      {
        kind: "save-funnel-settings",
        funnel: {
          ...scope,
          funnelId: funnel.id,
          expectedRevision: funnel.revision,
          name: funnel.name,
          serviceAssigneeId: employeeId,
        },
      },
      actorId,
    ),
  ).rejects.toThrow("Close open service orders");
  expect(
    (
      await workflow.task.getFunnel({ ...scope, taskId: task.id })
    ).definition.stages.map((s) => s.defaultAssigneeSubjectId),
  ).toEqual([serviceEmployee, serviceEmployee]);
  await workflow.task.close({
    ...scope,
    taskId: task.id,
    actorId,
    expectedRevision: task.revision,
    operationKey: randomUUID(),
    reason: "Customer cancelled",
  });
  const changed = await workflow.funnel.edit(
    {
      kind: "save-funnel-settings",
      funnel: {
        ...scope,
        funnelId: funnel.id,
        expectedRevision: funnel.revision,
        name: funnel.name,
        serviceAssigneeId: employeeId,
      },
    },
    actorId,
  );
  expect(
    changed.definition.stages.map((s) => s.defaultAssigneeSubjectId),
  ).toEqual([employeeId, employeeId]);
});

it("resumes an interrupted stage entry only until a reply has been delivered", async () => {
  const { workflow, scope, task, actorId } = await serviceFixture({
    initialStageId: "work",
    stages: [workStage("work"), workStage("approval")],
  });
  const taskScope = { ...scope, taskId: task.id };
  const assign = (revision: number, kind: "human" | "ai") =>
    workflow.task.assign({
      ...taskScope,
      actorId,
      expectedRevision: revision,
      operationKey: randomUUID(),
      assigneeKind: kind,
      assigneeId: kind === "ai" ? serviceEmployee : actorId,
    });
  const agent = await assign(task.revision, "ai");
  const original = await workflow.task.queueStageEntry(agent);
  expect(original).toBeDefined();
  const taken = await assign(original!.task.revision, "human");
  expect(taken).toMatchObject({
    assigneeId: actorId,
    assignedAgentId: serviceEmployee,
  });
  expect(await workflow.task.queueStageEntry(taken)).toBeUndefined();
  await expect(
    workflow.task.getWork({
      ...taskScope,
      assigneeId: serviceEmployee,
      eventId: original!.event.id,
      expectedAssignmentRevision: agent.assignmentRevision,
    }),
  ).rejects.toThrow("assignment has changed");
  const returned = await assign(taken.revision, "ai");
  const retry = await workflow.task.queueStageEntry(returned);
  expect(retry?.event.detail.workRequestEventId).toBe(original!.event.id);
  expect(await workflow.task.queueStageEntry(retry!.task)).toBeUndefined();
  await workflow.tasksToStages.completeWorkReply(retry!.event.id);
  const takeover = await assign(retry!.task.revision, "human");
  const handback = await assign(takeover.revision, "ai");
  expect(await workflow.task.queueStageEntry(handback)).toBeUndefined();
  expect(
    (await workflow.task.history(taskScope)).items.every(
      (event) => !("actorId" in event) && !("assigneeId" in event.detail),
    ),
  ).toBe(true);
});

async function stageDecisionFixture(
  stages: ISaveFunnel["definition"]["stages"],
) {
  const { workflow, scope, task, actorId } = await serviceFixture({
    initialStageId: stages[0].id,
    stages,
  });
  const taskScope = { ...scope, taskId: task.id };
  const assigned = await workflow.task.assign({
    ...taskScope,
    actorId,
    assigneeId: serviceEmployee,
    assigneeKind: "ai",
    expectedRevision: task.revision,
    operationKey: randomUUID(),
  });
  const input: IApplyTaskStageDecision = {
    ...taskScope,
    stageId: assigned.stageId,
    destinationStageId: stages[1]?.id,
    expectedRevision: assigned.revision,
    expectedAssignmentRevision: assigned.assignmentRevision,
    assigneeId: serviceEmployee,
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
    destinationStageId: undefined,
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

  const taskScope = { storeId: input.storeId, taskId: input.taskId };
  const actorId = input.assigneeId!;
  const { task: moved } = await workflow.task.applyStageDecision({
    ...input,
    expectedRevision: advanced.task.revision,
    stageId: "review",
    destinationStageId: "done",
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
  expect((await history()).items.map(({ kind }) => kind)).toEqual([
    "migrated",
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
  const current = await workflow.task.get(input);
  const funnel = await workflow.task.getFunnel(input);
  const waiting = await workflow.task.waitForCustomer(
    current,
    funnel.definition.stages[0],
  );
  const overdue = new Date(Date.now() - 1000);
  await getDrizzle({})
    .update(Task)
    .set({ nextActionAt: overdue, deadlineAt: overdue })
    .where(eq(Task.id, input.taskId));
  const deadline = {
    ...input,
    expectedRevision: waiting.revision,
    decision: "deadline" as const,
  };
  expect((await workflow.task.applyStageDecision(deadline)).applied).toBe(
    false,
  );
  const reminder = await workflow.task.applyTimer({
    ...input,
    timerKey: waiting.timer!.key,
  });
  expect(reminder).toMatchObject({
    applied: true,
    event: { kind: "reminder-due" },
    task: { status: "waiting", timer: { kind: "deadline" } },
  });
  expect(reminder.task.nextActionAt!.getTime()).toBeGreaterThan(
    Date.now() + 530000,
  );
  await getDrizzle({})
    .update(Task)
    .set({ nextActionAt: overdue, deadlineAt: overdue })
    .where(eq(Task.id, input.taskId));
  expect(
    await workflow.task.applyStageDecision({
      ...deadline,
      expectedRevision: reminder.task.revision,
    }),
  ).toMatchObject({
    applied: true,
    task: { status: "closed", outcome: "closed-without-result" },
  });
  expect(await stageStates()).toEqual({ brief: "closed", review: "pending" });
});

it("keeps a stage active while the assigned agent is working", async () => {
  const { workflow, input } = await stageDecisionFixture([workStage("send")]);
  expect(await workflow.task.get(input)).toMatchObject({
    status: "active",
    timer: null,
    deadlineAt: null,
  });
  const task = await workflow.task.get(input);
  const funnel = await workflow.task.getFunnel(input);
  expect(
    await workflow.task.waitForCustomer(task, funnel.definition.stages[0]),
  ).toMatchObject({ status: "waiting", timer: { kind: "reminder" } });
});

it("refuses a transition to a stage outside the pending work", async () => {
  const { workflow, input, stageStates } = await stageDecisionFixture([
    workStage("first"),
    workStage("second"),
  ]);
  await expect(
    workflow.task.applyStageDecision({ ...input, destinationStageId: "first" }),
  ).rejects.toThrow("not pending");
  expect(await stageStates()).toEqual({ first: "current", second: "pending" });
});

it("edits funnel parts independently and moves unfinished work without recording payment or delivery", async () => {
  const { workflow, scope, actorId, task, funnel, openInput } =
    await serviceFixture({
      initialStageId: "brief",
      goal: "Original goal",
      stages: [
        { id: "brief", name: "Brief", actions: [] },
        {
          id: "payment",
          name: "Payment",
          behavior: "external-event",
          actions: [],
        },
        {
          id: "delivery",
          name: "Delivery",
          actions: [],
        },
      ],
    });
  const base = {
    ...scope,
    funnelId: funnel.id,
    expectedRevision: funnel.revision,
  };
  const settings = await workflow.funnel.edit(
    {
      kind: "save-funnel-settings",
      funnel: { ...base, name: "New name", goal: "New goal" },
    },
    actorId,
  );
  const savedSettings = await workflow.funnel.get(scope.storeId, funnel.id);
  expect(savedSettings).toMatchObject({
    name: "New name",
    definition: { goal: "New goal" },
  });
  expect(savedSettings.definition.stages).toEqual(funnel.definition.stages);
  const patch = {
    kind: "save-funnel-stage" as const,
    funnel: {
      ...base,
      expectedRevision: settings.revision,
      stage: { ...settings.definition.stages[0], name: "Revised brief" },
    },
  };
  const edited = await workflow.funnel.edit(patch, actorId);
  const changed = await workflow.funnel.get(scope.storeId, funnel.id);
  expect(changed).toMatchObject({
    name: "New name",
    definition: { goal: "New goal" },
  });
  expect(changed.definition.stages).toEqual([
    patch.funnel.stage,
    ...funnel.definition.stages.slice(1),
  ]);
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
  ).rejects.toThrow("This funnel is unavailable in the store");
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
  expect(await workflow.funnel.get(scope.storeId, funnel.id)).toEqual(changed);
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
  expect(await workflow.funnel.get(scope.storeId, funnel.id)).toEqual(changed);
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
        stage: {
          id: "follow-up",
          name: "Follow-up",
          defaultAssigneeSubjectId: serviceEmployee,
          actions: [],
        },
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
          stage: {
            id: "follow-up",
            name: "Concurrent stage",
            defaultAssigneeSubjectId: serviceEmployee,
            actions: [],
          },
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
  const context = await serviceFixture({
    initialStageId: "brief",
    stages: ["brief", "work", "optional"].map((id) => ({
      id,
      name: id,
      actions: [],
    })),
  });
  const { workflow, scope, actorId, task, funnel } = context;
  const taskScope = { ...scope, taskId: task.id };
  const advanced = await assignedDecision(context, "work");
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
    "assigned",
    "opened",
  ]);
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

it("keeps an unassigned funnel with its store and rolls back creation for a missing store", async () => {
  const { assembly, workflow, scope, funnel, saveInput } = await fixture();
  const missingStore = randomUUID();
  await expect(workflow.funnel.get(missingStore, funnel.id)).rejects.toThrow(
    "does not exist in this store",
  );
  await expect(
    workflow.funnel.getBySlug({
      storeId: missingStore,
      funnelSlug: funnel.slug,
    }),
  ).rejects.toThrow("does not exist in this store");
  await expect(
    workflow.funnel.save({ ...saveInput, storeId: missingStore }),
  ).rejects.toThrow("Store does not exist");
  const missingFunnel = await createModules(assembly).crm.funnel.findById({
    id: stageUuid(saveInput.operationKey, missingStore),
  });
  expect(missingFunnel).toBeUndefined();
  await expect(
    workflow.funnel.get(scope.storeId, funnel.id),
  ).resolves.toMatchObject({ id: funnel.id, storeId: scope.storeId });
  await expect(
    createStore(assembly).delete({ id: scope.storeId }),
  ).rejects.toThrow();
});

it("shares tasks among same-store funnels and executes only their primary funnel", async () => {
  const {
    assembly,
    workflow,
    scope,
    actorId,
    funnel,
    task,
    openInput,
    saveInput,
  } = await fixture();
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
  await expect(
    createModules(assembly).crm.funnel.delete({ id: funnel.id }),
  ).rejects.toThrow("executing funnel must remain attached");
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
      await purgeFixture(workflow.request.repository, requestId);
    }
    await purgeFixture(workflow.form.repository, form.id);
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
  const ecommerce = workflow.task.ecommerce;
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
    await purgeFixture(ecommerce.order.repository, order.id);
  }
});

it("reads the published payment notice from its order payment operation", async () => {
  const rollback = new Error("Discard payment notice fixture");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const { assembly, workflow, task, openInput } = await fixture();
      const history = workflow.tasksToStages;
      const opened = (await history.byOperation(
        task.id,
        openInput.operationKey,
      ))!;
      const eventId = randomUUID();
      const social = createModules(assembly).social;
      const notice = await social.message.createWorkMessage({
        description: "Payment received",
        metadata: {
          orderPayment: {
            eventId,
            orderId: randomUUID(),
            invoiceId: randomUUID(),
            paymentIntentId: randomUUID(),
            amount: "5",
            currency: "USD",
          },
        },
      });
      const row = await history.append({
        taskId: task.id,
        stageId: opened.stageId,
        status: opened.status,
        kind: "customer-work-resumed",
        actorKind: "system",
        revision: opened.revision + 1,
        assignmentRevision: opened.assignmentRevision,
        operationKey: randomUUID(),
        operationDigest: randomUUID(),
        causeId: eventId,
        detail: { evidence: { kind: "external-event", referenceId: eventId } },
      });
      expect(
        (await history.findByIdEvent({ id: row.id }))?.detail.messageId,
      ).toBeUndefined();
      await social.message.bindWorkReply(
        notice.id,
        orderPaymentMessageKey(eventId),
      );
      expect(
        (await history.findByIdEvent({ id: row.id }))?.detail.messageId,
      ).toBe(notice.id);
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});

it("keeps queued work on the original request within the same task", async () => {
  const { workflow, scope, task, openInput } = await fixture();
  const history = workflow.tasksToStages;
  const event = (await history.byOperation(task.id, openInput.operationKey))!;
  const otherKey = randomUUID();
  const other = await workflow.task.open({
    ...openInput,
    operationKey: otherKey,
  });
  const foreignEvent = (await history.byOperation(other.id, otherKey))!;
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
      causeId: foreignEvent.id,
      causeType: "task-event",
      detail: {},
    }),
  ).rejects.toThrow("The source event must belong to this task");
  const check = await history.append({
    ...stageCheck,
    causeId: event.id,
    causeType: "task-event",
    detail: { workRequestEventId: event.id },
  });
  const restored = await history.findByIdEvent({ id: check.id });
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
  expect((await history.findByIdEvent({ id: check.id }))?.pending).toBe(false);
});

it("reviews a returned assignment once from its current stage without a Social message event", async () => {
  const rollback = new Error("Rollback returned assignment");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const { workflow, scope, task, actorId } = await fixture();
      const taskScope = { ...scope, taskId: task.id };
      const assign = (
        revision: number,
        assigneeId: string,
        assigneeKind: "human" | "ai",
      ) =>
        workflow.task.assign({
          ...taskScope,
          assigneeId,
          assigneeKind,
          actorId,
          expectedRevision: revision,
          operationKey: randomUUID(),
        });
      const manager = await assign(task.revision, actorId, "human");
      const advanced = await workflow.task.transition({
        ...taskScope,
        actorId,
        actorKind: "manager",
        actionId: "wait",
        operationKey: randomUUID(),
        expectedRevision: manager.revision,
        evidence: { kind: "manual", reason: "Manager completed intake" },
      });
      expect(advanced.stageId).toBe("waiting");
      const returned = await assign(advanced.revision, randomUUID(), "ai");
      const resume = {
        ...taskScope,
        actorId,
        assigneeId: returned.assigneeId!,
        expectedAssignmentRevision: returned.assignmentRevision,
        expectedRevision: returned.revision,
        operationKey: `resume-work:${returned.assignmentRevision}`,
      };
      const { event } = await workflow.task.resumeCustomerWork(resume);
      expect(event).toMatchObject({
        kind: "customer-work-resumed",
        actorKind: "system",
        pending: true,
        detail: { stageId: "waiting" },
      });
      expect(event.causeId).toBeNull();
      expect(event.detail.messageId).toBeUndefined();
      await workflow.tasksToStages.setPending(event.id, false);
      const repeated = await workflow.task.resumeCustomerWork(resume);
      expect(repeated.event).toMatchObject({ id: event.id, pending: false });
      expect(await workflow.tasksToStages.stageStates(task.id)).toMatchObject({
        intake: "completed",
        waiting: "current",
      });
      throw rollback;
    }),
  ).rejects.toBe(rollback);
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
  const [visit] = await workflow.tasksToStages.findEvents({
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

it.each(["new", "paid", "delivering", "completed"] as const)(
  "records the deadline without mutating the %s order in CRM",
  async (initial) => {
    const { workflow, scope, actorId, task, funnel, saveInput } =
      await fixture();
    const taskScope = { ...scope, taskId: task.id };
    const data = {
      ...taskScope,
      actorKind: "manager" as const,
      actorId,
      evidence: { kind: "manual" as const, reason: "Customer confirmed" },
    };
    const ecommerce = workflow.task.ecommerce;
    const order = await ecommerce.order.create({
      data: { type: "cart", status: "new" },
    });
    try {
      await ecommerce.storesToOrders.create({
        data: { storeId: scope.storeId, orderId: order.id },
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
        status: initial,
      });
      expect(await workflow.task.applyTimer(notice)).toMatchObject({
        event: { id: result.event!.id },
        applied: false,
      });
    } finally {
      await purgeFixture(ecommerce.order.repository, order.id);
    }
  },
);
