import { Service } from "./index";
import type { Repository } from "@sps/crm/models/task/backend/app/api/src/lib/repository";

const subjectId = "00000000-0000-4000-8000-000000000448";
const customerTaskId = "00000000-0000-4000-8000-000000000449";
const assigneeTaskId = "00000000-0000-4000-8000-000000000450";

function setup() {
  const find = jest.fn(async (): Promise<{ id: string }[]> => []);
  const count = jest.fn(async () => 2);
  const repository = { find, count } as unknown as Repository;
  const service = new Service(repository);
  const listTaskIds = jest.fn(async (filter) =>
    filter.customerId ? [customerTaskId] : [customerTaskId, assigneeTaskId],
  );
  service.configureParticipants({
    getForTasks: jest.fn(async () => new Map()),
    setCustomer: jest.fn(),
    setAssignee: jest.fn(),
    linkParticipants: jest.fn(),
    setOpenedBy: jest.fn(),
    listTaskIds,
  });
  return { service, find, count, listTaskIds };
}

it("combines projected customers and assignees before selecting a page or count", async () => {
  const { service, find, count, listTaskIds } = setup();
  const search = { column: "status", method: "eq", value: "waiting" } as const;
  const params = {
    filters: {
      and: [search],
      or: [
        { column: "customerId", method: "eq" as const, value: subjectId },
        { column: "assigneeId", method: "eq" as const, value: subjectId },
      ],
    },
    limit: 11,
    offset: 10,
  };

  await service.find({ params });
  await service.count({ params });

  expect(listTaskIds).toHaveBeenCalledWith({ customerId: subjectId });
  expect(listTaskIds).toHaveBeenCalledWith({ assigneeId: subjectId });
  const scoped = {
    params: {
      ...params,
      filters: {
        and: [
          search,
          {
            column: "id",
            method: "inArray",
            value: [customerTaskId, assigneeTaskId],
          },
        ],
      },
    },
  };
  expect(find).toHaveBeenCalledWith(scoped);
  expect(count).toHaveBeenCalledWith(scoped);
});

it("includes stored columns in an OR group with projected columns", async () => {
  const { service, find, count } = setup();
  find.mockResolvedValueOnce([{ id: subjectId }]);
  const stored = { column: "id", method: "eq", value: subjectId } as const;
  await service.count({
    params: {
      filters: {
        and: [],
        or: [stored, { column: "customerId", method: "eq", value: subjectId }],
      },
    },
  });

  expect(find).toHaveBeenCalledWith({
    params: { filters: { and: [], or: [stored] } },
  });
  expect(count).toHaveBeenCalledWith({
    params: {
      filters: {
        and: [
          {
            column: "id",
            method: "inArray",
            value: [customerTaskId, subjectId],
          },
        ],
      },
    },
  });
});

it("excludes incomplete tasks before paginating the workspace", async () => {
  const list = jest.fn().mockResolvedValue({ items: [], nextCursor: "next" });
  const service = new Service({ list } as unknown as Repository);
  jest.spyOn(service, "ecommerce", "get").mockReturnValue({
    storesToCrmModuleFunnels: {
      taskScopes: async () => [
        { taskId: assigneeTaskId },
        { taskId: customerTaskId },
      ],
    },
  } as unknown as Service["ecommerce"]);
  service.configureParticipants({
    getForTasks: async () =>
      new Map([
        [
          customerTaskId,
          {
            customerId: subjectId,
            assigneeId: null,
            openedById: null,
            assignedAgentId: null,
          },
        ],
      ]),
    setCustomer: jest.fn(),
    setAssignee: jest.fn(),
    linkParticipants: jest.fn(),
    setOpenedBy: jest.fn(),
    listTaskIds: jest.fn(),
  });
  const input = { storeId: subjectId, limit: 1 };
  await expect(service.list(input)).resolves.toEqual({
    items: [],
    nextCursor: "next",
  });
  expect(list).toHaveBeenCalledWith(
    expect.objectContaining(input),
    expect.any(Date),
    [customerTaskId],
    [],
  );
});
