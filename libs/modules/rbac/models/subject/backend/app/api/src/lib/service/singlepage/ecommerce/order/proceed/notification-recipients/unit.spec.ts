/**
 * BDD Suite: Framework order notification recipient extension.
 * Given: framework admin recipients or a project-owned channel selector.
 * When: the real order notification service prepares delivery.
 * Then: default recipients remain compatible and project channels need no admin access.
 */
import { createAppAssembly } from "@sps/shared-backend-api";
import { createModule } from "../../../../../module";
import { createModules } from "@sps/rbac/backend/app/api/src/lib/modules";
import { Configuration } from "../../../../../../configuration";
import { Repository } from "../../../../../../repository";
import { Service as StartupService } from "../../../../../startup/ecommerce/order/proceed";
const mockNotify = jest.fn();
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_SECRET_KEY: "test-key",
}));
jest.mock("@sps/backend-utils", () => ({ logger: { error: jest.fn() } }));
jest.mock("@sps/rbac/relations/subjects-to-roles/sdk/server", () => ({
  api: { create: jest.fn(), delete: jest.fn() },
}));
jest.mock("@sps/ecommerce/models/order/sdk/server", () => ({
  api: { update: jest.fn() },
}));
import { Service } from "..";
class ChannelService extends Service {
  protected override async getAdminNotificationSubjectIds() {
    return ["channel-subject"];
  }
}
function fixture(Ctor: typeof Service) {
  const assembly = createAppAssembly();
  const module = assembly.getOrCreate(createModule);
  const modules = assembly.getOrCreate(createModules);
  jest.spyOn(modules.notification.template, "find").mockImplementation(
    jest.fn().mockResolvedValue([
      {
        id: "template",
        variant: "generate-telegram-ecommerce-order-status-changed-admin",
      },
    ]),
  );
  jest
    .spyOn(module.role, "find")
    .mockImplementation(jest.fn().mockResolvedValue([{ id: "admin-role" }]));
  jest
    .spyOn(module.subjectsToRoles, "find")
    .mockImplementation(
      jest
        .fn()
        .mockResolvedValue([
          { subjectId: "admin-subject", roleId: "admin-role" },
        ]),
    );
  const service = new Ctor({
    repository: new Repository(new Configuration()),
    module,
    modules,
    notify: mockNotify,
    ecommerceProductCheckout: jest.fn(),
  });
  const order = {
    id: "order",
    comment: "",
    ordersToProducts: [],
    ordersToFileStorageModuleFiles: [
      {
        variant: "default",
        fileStorageModuleFile: { id: "attachment", file: "/attachment.png" },
      },
      {
        variant: "receipt-private",
        fileStorageModuleFile: { id: "receipt", file: "/receipt.png" },
      },
    ],
  };
  return { service, order, modules };
}
beforeEach(() => jest.clearAllMocks());

it("uses the assembled dependencies in the Startup order processor", () => {
  const { service, modules } = fixture(StartupService);
  expect(service.modules).toBe(modules);
});

/**
 * BDD Scenario: stock framework services have no project override.
 * Given: administrators are configured through the existing admin role.
 * When: framework or empty startup services prepare a notification.
 * Then: the original admin subject is selected.
 */
it("preserves framework admin selection", async () => {
  const { service, order } = fixture(Service);
  await service.notifyAdmin({
    extendedEcommerceModuleOrder: order as any,
    status: "approving",
  });
  expect(mockNotify).toHaveBeenCalledTimes(1);
  expect(mockNotify).toHaveBeenCalledWith(
    expect.objectContaining({
      subjectId: "admin-subject",
      data: expect.objectContaining({
        notification: expect.objectContaining({
          template: { id: "template" },
        }),
      }),
    }),
  );
});
/**
 * BDD Scenario: role relations repeat an administrator.
 * Given: more than one admin relation points to the same subject.
 * When: the framework resolves notification recipients.
 * Then: the subject receives a single receipt notification.
 */
it("deduplicates repeated administrator relations", async () => {
  const { service, order } = fixture(Service);
  (service.module.subjectsToRoles.find as jest.Mock).mockResolvedValue([
    { subjectId: "admin-subject", roleId: "admin-role" },
    { subjectId: "admin-subject", roleId: "admin-role" },
  ]);
  await service.notifyAdmin({
    extendedEcommerceModuleOrder: order as any,
    status: "approving",
  });
  expect(mockNotify).toHaveBeenCalledTimes(1);
  expect(mockNotify).toHaveBeenCalledWith(
    expect.objectContaining({
      subjectId: "admin-subject",
      data: expect.objectContaining({
        notification: expect.objectContaining({
          template: { id: "template" },
        }),
      }),
    }),
  );
});
/**
 * BDD Scenario: a child selects its own service channel.
 * Given: the channel selector returns a subject with no admin role.
 * When: it prepares a receipt notification.
 * Then: the exact channel subject receives the existing receipt payload.
 */
it("allows channel selection without promoting that subject to admin", async () => {
  const { service, order } = fixture(ChannelService);
  await service.notifyAdmin({
    extendedEcommerceModuleOrder: order as any,
    status: "approving",
  });
  expect(service.module.role.find).not.toHaveBeenCalled();
  expect(mockNotify).toHaveBeenCalledWith(
    expect.objectContaining({
      subjectId: "channel-subject",
      data: expect.objectContaining({
        fileStorage: { files: [{ id: "attachment", file: "/attachment.png" }] },
      }),
    }),
  );
});
