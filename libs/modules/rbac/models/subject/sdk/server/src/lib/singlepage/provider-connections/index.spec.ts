import { providerAssociationSettings } from ".";

it("requests a principal-scoped consistency ref for the private association projection", async () => {
  const data = { connections: [], assignments: [] };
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
