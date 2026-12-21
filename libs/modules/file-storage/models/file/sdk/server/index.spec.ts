import { api } from "@sps/file-storage/models/file/sdk/server";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  API_SERVICE_URL: "https://internal.sps.test",
}));

afterEach(() => jest.restoreAllMocks());

it("sends each file in its own multipart field alongside ordered batch metadata", async () => {
  const files = [
    new File(["first"], "first.txt"),
    new File(["second"], "second.txt"),
  ];
  const records = files.map((file, index) => ({
    id: `record-${index}`,
    data: { file, slug: file.name },
  }));
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(
      new Response(JSON.stringify({ data: [] }), {
        headers: { "Content-Type": "application/json" },
      }),
    );
  await api.bulkUpdate({ data: records });
  const [request, options] = fetch.mock.calls[0];
  expect(new URL(String(request)).pathname).toBe(
    "/api/file-storage/files/bulk",
  );
  expect(options?.method).toBe("PATCH");
  const body = options?.body as FormData;
  expect(JSON.parse(body.get("data") as string)).toEqual(
    records.map(({ id, data }) => ({ id, data: { slug: data.slug } })),
  );
  for (const [index, file] of files.entries()) {
    const uploaded = body.get(`file_${index}`) as File;
    expect(uploaded.name).toBe(file.name);
    expect(await uploaded.text()).toBe(await file.text());
  }
});
