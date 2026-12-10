import { providerAssociationSettings, changeProviderConnection } from ".";

it("requests a principal-scoped consistency ref for the private association projection", async () => {
  const data = { connections: [] };
  const fetcher = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(Response.json({ data }));
  try {
    await expect(
      providerAssociationSettings({
        id: "subject",
        storeId: "store",
        host: "https://api.example.test",
        options: { headers: { Authorization: "Bearer test-session" } },
      }),
    ).resolves.toEqual(data);

    const [url, options] = fetcher.mock.calls[0];
    expect(url).toBe(
      "https://api.example.test/api/rbac/subjects/subject/stores/store/provider-connections?view=associations",
    );
    expect(options?.cache).toBe("no-store");
    expect(new Headers(options?.headers).get("X-SPS-Consistency")).toBe("1");
  } finally {
    fetcher.mockRestore();
  }
});

it("uses the admin Subject route without a store and sends the secret only in the POST body", async () => {
  const fetcher = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({ data: { connections: [] } }))
    .mockResolvedValueOnce(Response.json({ data: { id: "connection" } }));
  const props = {
    id: "admin",
    subjectId: "agent",
    host: "https://api.example.test",
  };
  try {
    await providerAssociationSettings(props);
    const command = {
      operation: "rotate" as const,
      subjectId: "agent",
      connectionId: "connection",
      expectedVersion: "version",
      secret: "test-secret",
    };
    await changeProviderConnection({ ...props, data: command });
    expect(fetcher.mock.calls[0][0]).toBe(
      "https://api.example.test/api/rbac/subjects/admin/provider-connections?subjectId=agent",
    );
    const [url, options] = fetcher.mock.calls[1];
    expect(url).toBe(
      "https://api.example.test/api/rbac/subjects/admin/provider-connections",
    );
    expect(options).toMatchObject({
      method: "POST",
      cache: "no-store",
      body: JSON.stringify({ data: command }),
    });
  } finally {
    fetcher.mockRestore();
  }
});
