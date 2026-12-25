import { Service } from "./index";
import { createAppAssembly } from "@sps/shared-backend-api";
import { bootstrap, createService } from "../../bootstrap";
import { Service as StartupRevocation } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/ecommerce/order/role-revocation";
import { Service as RelationStartupRevocation } from "../startup/role-revocation";
function fixture() {
  let current: { id: string; subjectId: string; roleId: string } | null = {
    id: "grant",
    subjectId: "subject",
    roleId: "role",
  };
  const repository = {
    findFirstByField: jest.fn(async () => current),
    delete: jest.fn(async ({ id }: { id: string }) => {
      if (current?.id !== id) return null;
      const previous = current;
      current = null;
      return previous;
    }),
    updateFirstByField: jest.fn(
      async (_field, _value, data) => (current = { ...current!, ...data }),
    ),
    withSubjectGrantTransaction: jest.fn(async (_subject, operation) =>
      operation(),
    ),
  };
  const service = new Service(repository as never);
  const dependencies = {
    revoke: jest.fn(async () => {}),
    canFulfill: jest.fn(async () => true),
  };
  return { service, repository, dependencies };
}
it("fails closed when a new service instance is not configured for revocation", async () => {
  const { service, repository } = fixture();
  await expect(service.delete({ id: "grant" })).rejects.toThrow(
    "not configured",
  );
  await expect(
    service.update({ id: "grant", data: { roleId: "other" } as never }),
  ).rejects.toThrow("not configured");
  expect(repository.delete).not.toHaveBeenCalled();
  expect(repository.updateFirstByField).not.toHaveBeenCalled();
});
it("marks matching orders before deleting a grant inside the owning transaction", async () => {
  const { service, repository, dependencies } = fixture();
  service.configureRevocation(dependencies);
  await service.delete({ id: "grant" });
  expect(repository.withSubjectGrantTransaction).toHaveBeenCalledWith(
    "subject",
    expect.any(Function),
  );
  expect(dependencies.revoke).toHaveBeenCalledWith(
    expect.objectContaining({ subjectId: "subject", roleId: "role" }),
  );
  expect(dependencies.revoke.mock.invocationCallOrder[0]).toBeLessThan(
    repository.delete.mock.invocationCallOrder[0],
  );
});
it("uses the relation's Startup revocation before HTTP and a Subject Startup override in the same service assembly", async () => {
  const assembly = createAppAssembly();
  const scoped = createService(assembly);
  const direct = fixture();
  const http = fixture();
  const relationRevoke = jest
    .spyOn(RelationStartupRevocation.prototype, "revoke")
    .mockRejectedValue(new Error("Project relation refused revocation"));
  const subjectRevoke = jest.fn().mockResolvedValue(undefined);
  const priorOverride = Object.getOwnPropertyDescriptor(
    StartupRevocation.prototype,
    "revoke",
  );
  try {
    scoped.repository = direct.repository as never;
    await expect(scoped.delete({ id: "grant" })).rejects.toThrow(
      "Project relation refused revocation",
    );
    expect(relationRevoke).toHaveBeenCalledTimes(1);
    expect(direct.repository.delete).not.toHaveBeenCalled();
    expect(createService()).not.toBe(scoped);

    // Install a distinct project method. A second spyOn would reuse the
    // inherited mocked function from the relation's prototype.
    Object.defineProperty(StartupRevocation.prototype, "revoke", {
      configurable: true,
      value: subjectRevoke,
    });
    scoped.repository = http.repository as never;
    const { app } = await bootstrap(assembly);
    expect(app.controller.service).toBe(scoped);
    const response = await app.hono.request("/grant", { method: "DELETE" });
    expect(response.status).toBe(200);
    expect(subjectRevoke).toHaveBeenCalledTimes(1);
    expect(relationRevoke).toHaveBeenCalledTimes(1);
    expect(http.repository.delete).toHaveBeenCalledTimes(1);
    expect(http.repository.delete).toHaveBeenCalledWith({ id: "grant" });
  } finally {
    if (priorOverride) {
      Object.defineProperty(
        StartupRevocation.prototype,
        "revoke",
        priorOverride,
      );
    } else {
      Reflect.deleteProperty(StartupRevocation.prototype, "revoke");
    }
    relationRevoke.mockRestore();
  }
});
it("does not delete or reassign the grant when marking revocation fails", async () => {
  const { service, repository, dependencies } = fixture();
  dependencies.revoke.mockRejectedValue(new Error("order write failed"));
  service.configureRevocation(dependencies);
  await expect(service.delete({ id: "grant" })).rejects.toThrow(
    "order write failed",
  );
  expect(repository.delete).not.toHaveBeenCalled();
  await expect(
    service.update({ id: "grant", data: { subjectId: "other" } as never }),
  ).rejects.toThrow();
  expect(repository.updateFirstByField).not.toHaveBeenCalled();
});
it("allows only verified internal fulfillment cleanup without stamping revocation", async () => {
  const { service, repository, dependencies } = fixture();
  service.configureRevocation(dependencies);
  dependencies.canFulfill.mockResolvedValue(false);
  await expect(
    service.deleteForOrderFulfillment({
      id: "grant",
      subjectId: "subject",
      orderId: "order",
    }),
  ).rejects.toThrow("scope");
  expect(repository.delete).not.toHaveBeenCalled();
  dependencies.canFulfill.mockResolvedValue(true);
  await service.deleteForOrderFulfillment({
    id: "grant",
    subjectId: "subject",
    orderId: "order",
  });
  expect(dependencies.revoke).not.toHaveBeenCalled();
  expect(repository.delete).toHaveBeenCalled();
});
