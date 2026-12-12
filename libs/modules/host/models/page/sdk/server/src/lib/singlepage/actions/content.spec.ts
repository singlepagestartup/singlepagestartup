import { action } from "./content";

jest.mock("@sps/host/models/page/sdk/model", () => ({
  ...jest.requireActual("@sps/host/models/page/sdk/model"),
  serverHost: "https://api.example.test",
}));

afterEach(() => jest.restoreAllMocks());

it("reads the unchanged localized pathname without forwarding credentials or using a shared cache", async () => {
  const content = {
    language: "ru",
    blocks: [{ type: "heading", level: 1, text: "Проект" }],
  };
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(Response.json({ data: content }));

  await expect(action({ url: "/ru/articles/%D1%8F" })).resolves.toEqual(
    content,
  );
  expect(fetch).toHaveBeenCalledWith(
    "https://api.example.test/api/host/pages/content?url=%2Fru%2Farticles%2F%25D1%258F",
    {
      cache: "no-store",
      credentials: "omit",
      headers: { "Cache-Control": "no-store" },
      redirect: "error",
      signal: expect.any(AbortSignal),
    },
  );
});

it.each([401, 403, 404])(
  "treats a denied or unavailable page (%s) as absent",
  async (status) => {
    jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status }));
    await expect(action({ url: "/ru/account" })).resolves.toBeUndefined();
  },
);

it.each([
  { language: "ru", blocks: [{ type: "unknown", text: "Unexpected" }] },
  { language: "ru", blocks: [] },
])("fails closed for malformed guest content", async (data) => {
  jest.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ data }));
  await expect(action({ url: "/ru" })).rejects.toThrow();
});
