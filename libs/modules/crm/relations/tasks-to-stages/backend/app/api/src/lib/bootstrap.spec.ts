import { createAppAssembly } from "@sps/shared-backend-api";
import { bootstrap, createService } from "./bootstrap";
import { Controller } from "./controller/startup";

jest.mock("@sps/shared-backend-database-config", () => ({
  ...jest.requireActual("@sps/shared-backend-database-config"),
  getDrizzle: jest.fn(() => ({})),
}));

it("returns stored history and writes the actual task and stage IDs without a Subject event projector", async () => {
  const assembly = createAppAssembly();
  const service = createService(assembly);
  const id = "00000000-0000-4000-8000-000000000001";
  const taskId = "00000000-0000-4000-8000-000000000002";
  const stageId = "00000000-0000-4000-8000-000000000003";
  const nextTaskId = "00000000-0000-4000-8000-000000000004";
  const nextStageId = "00000000-0000-4000-8000-000000000005";
  const record = {
    id,
    taskId,
    stageId,
    createdAt: new Date("2026-01-01"),
    variant: "history",
    pending: false,
    queuedAt: null,
    comment: null,
    status: "active",
    kind: "opened",
    assignmentRevision: 0,
    revision: 1,
    actorKind: null,
    externalCause: "saved-cause",
    operationKey: "fixture",
    operationDigest: "fixture",
    detail: {},
  };
  const find = jest
    .spyOn(service.repository, "find")
    .mockResolvedValue([record]);
  const detail = jest
    .spyOn(service.repository, "findFirstByField")
    .mockResolvedValue(record);
  const update = jest
    .spyOn(service.repository, "updateFirstByField")
    .mockImplementation(async (_field, _value, patch) => ({
      ...record,
      ...patch,
    }));
  const { app, service: resolved } = await bootstrap(assembly);
  expect(resolved).toBe(service);
  expect(app.controller).toBeInstanceOf(Controller);
  expect(app.controller.service).toBe(service);
  const read = await app.hono.request("/");
  expect(read.status).toBe(200);
  expect(find).toHaveBeenCalled();
  const opened = await app.hono.request(`/${id}`);
  expect(opened.status).toBe(200);
  const data = (await opened.json()).data;
  expect(data).toMatchObject({
    taskId,
    stageId,
    externalCause: "saved-cause",
    detail: {},
  });
  expect(data).not.toHaveProperty("causeId");
  expect(
    await service.update({
      id,
      data: { taskId: nextTaskId, stageId: nextStageId },
    }),
  ).toMatchObject({ taskId: nextTaskId, stageId: nextStageId });
  expect(update).toHaveBeenCalledWith("id", id, {
    taskId: nextTaskId,
    stageId: nextStageId,
  });
  detail.mockResolvedValue(null);
  expect((await app.hono.request(`/${id}`)).status).toBe(404);
});
