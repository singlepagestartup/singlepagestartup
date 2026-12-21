import type { ITaskWorkflow as Task } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-task";
import type { IFunnelDefinition } from "@sps/crm/models/funnel/sdk/model";
import { ProductAgent } from "./product-agent";
import type { Service as Subject } from "../../index";

const task = {
  id: "task",
  stageId: "stage-0",
  storeId: "store",
  productId: "product",
  offerId: "offer",
} as Task;
const alice = { id: "alice", profileId: "alice-profile", name: "Alice" };
const other = { id: "other", profileId: "other-profile", name: "Other" };

function fixture() {
  const find = jest.fn().mockResolvedValue([]);
  const list = jest.fn().mockResolvedValue([]);
  const findOffer = jest.fn();
  const subject = {
    modules: { ecommerce: { storesToProducts: { findById: findOffer } } },
    module: { subjectsToEcommerceModuleProducts: { find } },
    crmWorkspace: { employees: { list } },
  } as unknown as Subject;
  return { find, list, findOffer, agent: new ProductAgent(subject) };
}

const definition: IFunnelDefinition = {
  initialStageId: "stage-0",
  stages: ["alice", "alice", "other"].map(
    (defaultAssigneeSubjectId, index) => ({
      id: `stage-${index}`,
      name: "Review",
      instruction: "",
      actions: [],
      defaultAssigneeSubjectId,
      archived: index === 2,
    }),
  ),
};

const funnel = { kind: "individual-service" as const, definition };

it("requires the explicitly selected employee on the current stage", async () => {
  const { agent, find, list } = fixture();
  const assignedTask = { ...task, assignedAgentId: alice.id };
  list.mockResolvedValue([alice]);
  await expect(agent.resolve(assignedTask, funnel)).resolves.toEqual(alice);
  expect(list).toHaveBeenCalledWith("store", ["alice"]);
  await expect(
    agent.resolve({ ...assignedTask, stageId: "missing" }, funnel),
  ).rejects.toThrow("Select an employee");
  list.mockResolvedValue([]);
  await expect(agent.resolve(assignedTask, funnel)).rejects.toThrow(
    "unavailable in this store",
  );
  expect(find).not.toHaveBeenCalled();
});

it("rejects two configured employees before opening work for an order", async () => {
  const { agent, list } = fixture();
  list.mockResolvedValueOnce([alice]).mockResolvedValueOnce([other]);
  const stages = [
    definition.stages[0],
    { ...definition.stages[1], defaultAssigneeSubjectId: other.id },
  ];
  const orderTask = { ...task, orderId: "order" };
  await expect(
    agent.resolve(orderTask, {
      ...funnel,
      definition: { ...definition, stages },
    }),
  ).rejects.toThrow("Select an employee");
  expect(list).not.toHaveBeenCalled();
});
