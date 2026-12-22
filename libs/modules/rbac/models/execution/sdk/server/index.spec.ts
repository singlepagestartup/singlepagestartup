import { api } from "@sps/rbac/models/execution/sdk/server";
import { api as subjectsToExecutionsApi } from "@sps/rbac/relations/subjects-to-executions/sdk/server";
import { api as executionsToCrmModuleTasksToStagesApi } from "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/sdk/server";
import { api as executionsToBillingModuleTransactionsApi } from "@sps/rbac/relations/executions-to-billing-module-transactions/sdk/server";
import { api as executionsToSocialModuleMessagesApi } from "@sps/rbac/relations/executions-to-social-module-messages/sdk/server";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/server";

const host = "http://sps.test";
const id = "11111111-1111-4111-8111-111111111111";
const fileId = "22222222-2222-4222-8222-222222222222";
const taskId = "33333333-3333-4333-8333-333333333333";
const options = { headers: { Authorization: "Bearer proof" } };

afterEach(() => jest.restoreAllMocks());

it.each([
  ["executions", api],
  ["subjects-to-executions", subjectsToExecutionsApi],
  [
    "executions-to-crm-module-tasks-to-stages",
    executionsToCrmModuleTasksToStagesApi,
  ],
  [
    "executions-to-billing-module-transactions",
    executionsToBillingModuleTransactionsApi,
  ],
  ["executions-to-social-module-messages", executionsToSocialModuleMessagesApi],
] as const)(
  "requests only the %s standard collection read",
  async (resource, api) => {
    const fetch = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(Response.json({ data: [] }));
    await expect(api.find({ options, params: { limit: 2 } })).resolves.toEqual(
      [],
    );
    const [url, init] = fetch.mock.calls.at(-1)!;
    const request = new Request(new URL(String(url), host), init);
    expect(new URL(request.url).pathname).toBe("/api/rbac/" + resource);
    expect(new URL(request.url).searchParams.get("limit")).toBe("2");
    expect(request.method).toBe("GET");
    expect(request.headers.get("Authorization")).toBe("Bearer proof");
  },
);

it("updates and deletes the execution at the standard detail route", async () => {
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async () => Response.json({ data: { id } }));
  await expect(
    api.update({ id, data: { decisionInput: null }, options }),
  ).resolves.toMatchObject({ id });
  await expect(api.delete({ id, options })).resolves.toMatchObject({ id });
  const [updated, deleted] = fetch.mock.calls;
  expect(
    [updated, deleted].map(([url, init]) => ({
      path: new URL(String(url), host).pathname,
      method: init?.method,
    })),
  ).toEqual([
    { path: `/api/rbac/executions/${id}`, method: "PATCH" },
    { path: `/api/rbac/executions/${id}`, method: "DELETE" },
  ]);
});

it("uses POST for owner maintenance and accepts the cron's empty response", async () => {
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(
      Response.json({ data: { taskId, eventId: id } }, { status: 202 }),
    )
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  const data = { storeId: fileId, taskId };
  await expect(
    subjectApi.queueWorkKnowledgeIndex({ id, data, host, options }),
  ).resolves.toEqual({ taskId, eventId: id });
  expect(fetch).toHaveBeenNthCalledWith(
    1,
    host + "/api/rbac/executions/" + id + "/knowledge-index",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify(data),
      cache: "no-store",
    }),
  );
  await expect(api.runCron({ host, options })).resolves.toBeUndefined();
  expect(fetch).toHaveBeenNthCalledWith(
    2,
    host + "/api/rbac/executions/cron",
    expect.objectContaining({
      method: "POST",
      cache: "no-store",
      headers: options.headers,
    }),
  );
});

it("reads protected content and headers through the signed-in Subject path", async () => {
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(
      new Response("content", { headers: { "Content-Type": "text/plain" } }),
    )
    .mockResolvedValueOnce(
      new Response(null, { headers: { "Content-Length": "7" } }),
    );
  const props = { id, fileId, host, options };
  const path =
    host +
    "/api/rbac/subjects/" +
    id +
    "/file-storage-module/files/" +
    fileId +
    "/content";
  expect(await (await subjectApi.protectedFileContent(props)).text()).toBe(
    "content",
  );
  expect(fetch).toHaveBeenNthCalledWith(
    1,
    path,
    expect.objectContaining({ method: "GET", ...options }),
  );
  expect(
    (await subjectApi.protectedFileContentHeaders(props)).get("Content-Length"),
  ).toBe("7");
  expect(fetch).toHaveBeenNthCalledWith(
    2,
    path,
    expect.objectContaining({ method: "HEAD", ...options }),
  );
});
