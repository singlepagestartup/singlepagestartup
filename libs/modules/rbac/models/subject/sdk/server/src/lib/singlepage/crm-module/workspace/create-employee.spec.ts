import { crmWorkspace } from "./index";

it("posts a new employee to the store as the authenticated owner", async () => {
  const command = {
    kind: "create-employee",
    employee: {
      storeId: "2b505c62-f992-4d61-8667-492aed4d13ad",
      name: "Ирина",
      operationKey: "177354e8-0ca1-465d-bfdb-5dbcb9575618",
    },
  } as const;
  const result = {
    kind: command.kind,
    data: {
      id: "employee",
      profileId: "profile",
      chatId: "chat",
      threadId: "thread",
    },
  };
  const fetch = jest
    .spyOn(global, "fetch")
    .mockResolvedValue(Response.json({ data: result }));
  try {
    await expect(
      crmWorkspace.createEmployee({
        id: "owner",
        host: "http://api.test",
        params: undefined,
        options: { headers: { Authorization: "Bearer owner" } },
        data: command.employee,
      }),
    ).resolves.toEqual(result);
    expect(fetch).toHaveBeenCalledWith(
      "http://api.test/api/rbac/subjects/owner/crm-module/workspace/stores/2b505c62-f992-4d61-8667-492aed4d13ad/employees",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          data: { name: "Ирина", operationKey: command.employee.operationKey },
        }),
      }),
    );
    const headers = new Headers(fetch.mock.calls[0][1]?.headers);
    expect(headers.get("authorization")).toBe("Bearer owner");
    expect(headers.get("content-type")).toBe("application/json");
  } finally {
    fetch.mockRestore();
  }
});
