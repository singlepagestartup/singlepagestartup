import {
  providerAssociationSettings,
  adminAgentProviderConnections,
  rotateAdminProvider,
} from ".";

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
      "https://api.example.test/api/rbac/subjects/subject/stores/store/provider-connections/associations",
    );
    expect(options?.cache).toBe("no-store");
    expect(new Headers(options?.headers).get("X-SPS-Consistency")).toBe("1");
  } finally {
    fetcher.mockRestore();
  }
});

it("uses the admin Subject route without a store and sends the secret only in the PATCH body", async () => {
  const fetcher = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({ data: { connections: [] } }))
    .mockResolvedValueOnce(Response.json({ data: { id: "connection" } }));
  const props = {
    id: "admin",
    agentSubjectId: "agent",
    host: "https://api.example.test",
  };
  try {
    await adminAgentProviderConnections(props);
    const command = {
      expectedVersion: "version",
      provider: "openai" as const,
      label: "Team",
      externalAccount: "Billing account",
      secret: "test-secret",
    };
    await rotateAdminProvider({
      ...props,
      connectionId: "connection",
      data: command,
    });
    expect(fetcher.mock.calls[0][0]).toBe(
      "https://api.example.test/api/rbac/subjects/admin/agents/agent/provider-connections",
    );
    const [url, options] = fetcher.mock.calls[1];
    expect(url).toBe(
      "https://api.example.test/api/rbac/subjects/admin/agents/agent/provider-connections/connection",
    );
    expect(options).toMatchObject({
      method: "PATCH",
      cache: "no-store",
      body: JSON.stringify({ data: command }),
    });
  } finally {
    fetcher.mockRestore();
  }
});
