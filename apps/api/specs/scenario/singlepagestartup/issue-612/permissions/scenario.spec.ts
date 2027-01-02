/**
 * BDD Suite: store CRM permissions on installation and in use.
 * Given a signed-in user outside the store and the installed CRM permissions
 * When both SDKs request each action
 * Then each method reaches its own protected route and the store refuses access.
 * Given an installation with the old CRM grant and a separate payroll role
 * When the project imports its split grants twice and restores the backup
 * Then payroll stays restricted and the old grants can be recovered.
 */
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@sps/shared-frontend-client-api";
import { Provider as KvProvider } from "@sps/providers-kv";
import { KV_PROVIDER } from "@sps/shared-utils";
import { withConsistencyTransaction } from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { api as rbacModuleSubjectServerApi } from "@sps/rbac/models/subject/sdk/server";
import { api as rbacModuleSubjectClientApi } from "@sps/rbac/models/subject/sdk/client";
import {
  clientHost as rbacModuleSubjectClientHost,
  serverHost as rbacModuleSubjectServerHost,
} from "@sps/rbac/models/subject/sdk/model";
import { walletSessions } from "../../../test-utils/wallet-session";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

const subjectId = randomUUID(),
  orderId = randomUUID(),
  taskId = randomUUID(),
  funnelId = randomUUID(),
  offerId = randomUUID(),
  productId = randomUUID(),
  operationKey = randomUUID(),
  assigneeId = randomUUID();
const stageId = "intake",
  name = "Support",
  stage = { id: stageId, name, actions: [] },
  expectedRevision = 1;
interface IActionProps<T> {
  id: string;
  data: T;
}

function operation<T>(
  method: string,
  suffix: string,
  permissionId: string,
  server: (props: IActionProps<T>) => Promise<unknown>,
  useAction: (props: Record<string, never>) => {
    mutateAsync: (props: IActionProps<T>) => Promise<unknown>;
  },
  input: (storeId: string) => NoInfer<T>,
) {
  return {
    method,
    suffix,
    permissionId,
    async request(id: string, storeId: string) {
      const props = { id, data: input(storeId) };
      let submit: () => Promise<unknown>;
      function Consumer() {
        const mutation = useAction({});
        submit = () => mutation.mutateAsync(props);
        return null;
      }
      renderToString(
        createElement(
          QueryClientProvider,
          { client: queryClient },
          createElement(Consumer),
        ),
      );
      await expect(server(props)).rejects.toBeDefined();
      await expect(submit!()).rejects.toBeDefined();
    },
  };
}

const actions = [
  operation(
    "POST",
    `employees`,
    "f0508949-3666-49e7-b2f7-3bd1fd9d864f",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdEmployeeCreate,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdEmployeeCreate,
    (storeId) => ({ storeId, name, operationKey }),
  ),
  operation(
    "PATCH",
    `employees/${subjectId}/work-wallet`,
    "be9b0293-dfcd-4776-8c5c-9e2a508c6119",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdEmployeeFindByIdWorkWalletUpdate,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdEmployeeFindByIdWorkWalletUpdate,
    (storeId) => ({ storeId, subjectId }),
  ),
  operation(
    "POST",
    `employees/${subjectId}/social-module/chat`,
    "eafd2cc7-fc7d-43cf-b074-b2b1c9e21ec3",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleChatOpen,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleChatOpen,
    (storeId) => ({ storeId, subjectId }),
  ),
  operation(
    "POST",
    `employees/${subjectId}/social-module/threads`,
    "3e032c66-1cfa-4ce7-8b11-818f0eb39f50",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleThreadCreate,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleThreadCreate,
    (storeId) => ({ storeId, subjectId, title: name, operationKey }),
  ),
  operation(
    "POST",
    `crm-module/tasks/${taskId}/social-module/chat`,
    "8a33b7cc-bbc6-4b99-bdac-d94838e4a080",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatJoin,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatJoin,
    (storeId) => ({ storeId, taskId }),
  ),
  operation(
    "POST",
    `orders/${orderId}/work`,
    "cc1820c0-96b5-4933-8f80-7bcb3bdf643f",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdOrderFindByIdWorkOpen,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdOrderFindByIdWorkOpen,
    (storeId) => ({ storeId, orderId }),
  ),
  operation(
    "POST",
    `offers/${offerId}/questions`,
    "1b6e7d40-95ce-4c65-9651-8daaff883a3d",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdOfferFindByIdQuestionCreate,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdOfferFindByIdQuestionCreate,
    (storeId) => ({ storeId, offerId, productId, operationKey }),
  ),
  operation(
    "POST",
    `offers/${offerId}/cart`,
    "6f21126c-3449-4072-85da-dadac61f7396",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdOfferFindByIdCartAdd,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdOfferFindByIdCartAdd,
    (storeId) => ({ storeId, offerId, productId, operationKey }),
  ),
  operation(
    "POST",
    `orders/${orderId}/crm-module/tasks/${taskId}/fulfillment`,
    "0646adb9-b715-4dd9-b700-242f90ed2f72",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdOrderFindByIdCrmModuleTaskFindByIdFulfillmentCreate,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdOrderFindByIdCrmModuleTaskFindByIdFulfillmentCreate,
    (storeId) => ({
      storeId,
      orderId,
      taskId,
      operationKey,
      stage: "preparing" as const,
    }),
  ),
  operation(
    "POST",
    `crm-module/funnels`,
    "310af5f4-23b4-499b-a67f-f1b102d17af3",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdCrmModuleFunnelCreate,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdCrmModuleFunnelCreate,
    (storeId) => ({
      storeId,
      kind: "consultation" as const,
      name,
      operationKey,
      definition: { initialStageId: stageId, stages: [stage] },
    }),
  ),
  operation(
    "PATCH",
    `crm-module/funnels/${funnelId}/settings`,
    "44c8bfbb-f09f-4b81-8147-984816542df5",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdSettingsUpdate,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdSettingsUpdate,
    (storeId) => ({ storeId, funnelId, expectedRevision, name }),
  ),
  operation(
    "POST",
    `crm-module/funnels/${funnelId}/stages`,
    "abc094ca-d552-45da-8036-41d4ab3cd1bb",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageCreate,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageCreate,
    (storeId) => ({ storeId, funnelId, expectedRevision, stage }),
  ),
  operation(
    "PATCH",
    `crm-module/funnels/${funnelId}/stages/${stageId}`,
    "5dfe43b9-54c9-430c-897d-7feb6ad961f7",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdUpdate,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdUpdate,
    (storeId) => ({ storeId, funnelId, expectedRevision, stage }),
  ),
  operation(
    "PATCH",
    `crm-module/funnels/${funnelId}/stages/${stageId}/position`,
    "baff0d82-ed53-41cc-8ebb-9d983afc369b",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdPositionUpdate,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdPositionUpdate,
    (storeId) => ({
      storeId,
      funnelId,
      expectedRevision,
      stageId,
      targetStageId: "reply",
    }),
  ),
  operation(
    "DELETE",
    `crm-module/funnels/${funnelId}/stages/${stageId}`,
    "8e418141-a34a-428b-8010-a61bf1f0cda8",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdDelete,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdDelete,
    (storeId) => ({ storeId, funnelId, expectedRevision, stageId }),
  ),
  operation(
    "POST",
    `crm-module/tasks/${taskId}/transitions`,
    "2525bd7a-bfb8-4077-9bd8-075b255cc5d6",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdTransitionCreate,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdTransitionCreate,
    (storeId) => ({
      storeId,
      taskId,
      operationKey,
      expectedRevision,
      reason: name,
      actionId: "advance",
    }),
  ),
  operation(
    "PATCH",
    `crm-module/tasks/${taskId}/assignee`,
    "bface5ef-29d2-429e-b324-b91373591f6a",
    rbacModuleSubjectServerApi.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdate,
    rbacModuleSubjectClientApi.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdate,
    (storeId) => ({
      storeId,
      taskId,
      assigneeId,
      expectedRevision,
      operationKey,
    }),
  ),
] as const;

it("routes both SDKs through 17 independent HTTP permissions for a non-member", async () => {
  const rollback = new Error("Discard outsider and store");
  const documentDescriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    "document",
  );
  try {
    await withConsistencyTransaction(getDrizzle({}), async () => {
      const { subject, session } = await walletSessions();
      const outsider = await session();
      const { id: storeId } = await subject.modules.ecommerce.store.create({
        data: { slug: randomUUID() },
      });
      const { permission } = subject.module.role.module;
      // The scenario transport supplies the real signed session to the mounted Hono app.
      Object.defineProperty(globalThis, "document", {
        configurable: true,
        value: { cookie: "" },
      });
      const prefix =
        outsider.path + "/ecommerce-module/stores/" + storeId + "/";
      const observed: Array<[string, string, number]> = [];
      jest
        .spyOn(globalThis, "fetch")
        .mockImplementation(async (input, init) => {
          const url = String(input);
          const { pathname, search } = new URL(url);
          if (
            ![rbacModuleSubjectClientHost, rbacModuleSubjectServerHost].some(
              (origin) => url.startsWith(origin + prefix),
            )
          )
            throw new Error("Unexpected CRM request");
          const method = init?.method ?? "GET";
          const response = await outsider.request(
            pathname + search,
            method,
            init?.body ? JSON.parse(String(init.body)) : undefined,
          );
          observed.push([method, url, response.status]);
          return response;
        });
      const found = new Set<string>();
      for (const { method, suffix, permissionId, request } of actions) {
        const path = prefix + suffix;
        const match = await permission.resolveByRoute({
          permission: { type: "HTTP", route: path, method },
        });
        expect(match.permission?.id).toBe(permissionId);
        found.add(permissionId);
        const url = path + (method === "DELETE" ? "?expectedRevision=1" : "");
        await request(outsider.id, storeId);
        expect(observed.splice(0)).toEqual([
          [method, rbacModuleSubjectServerHost + url, 403],
          [method, rbacModuleSubjectClientHost + url, 403],
        ]);
      }
      expect(found.size).toBe(17);
      const old = await permission.resolveByRoute({
        permission: {
          type: "HTTP",
          method: "POST",
          route: outsider.path + "/crm-module/workspace/command",
        },
      });
      expect(old.permission).toBeFalsy();
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  } finally {
    jest.restoreAllMocks();
    queryClient.clear();
    if (documentDescriptor)
      Object.defineProperty(globalThis, "document", documentDescriptor);
    else Reflect.deleteProperty(globalThis, "document");
  }
}, 60000);

it("installs the split permissions, upgrades explicit grants twice and restores the original roles", async () => {
  const directory = await mkdtemp(join(tmpdir(), "sps-612-permissions-"));
  try {
    const child = spawnSync(
      "bun",
      [
        "--no-env-file",
        join(__dirname, "../../../test-utils/permission-transfer.ts"),
        directory,
        "54679a79-5628-4c21-b02f-dd544b153f50",
        "be9b0293-dfcd-4776-8c5c-9e2a508c6119",
        ...actions.map(({ permissionId }) => permissionId),
      ],
      {
        cwd: join(__dirname, "../../../../.."),
        env: { ...process.env, NODE_ENV: "test" },
        encoding: "utf8",
        timeout: 60000,
      },
    );
    if (child.error) throw child.error;
    if (child.status !== 0 || child.signal) {
      throw new Error(child.stderr || String(child.signal ?? child.status));
    }
    const report = JSON.parse(child.stdout.trim().split("\n").at(-1)!);
    expect(report).toEqual({ installed: 17, restored: 2 });
  } finally {
    await rm(directory, { force: true, recursive: true });
  }
}, 65000);
