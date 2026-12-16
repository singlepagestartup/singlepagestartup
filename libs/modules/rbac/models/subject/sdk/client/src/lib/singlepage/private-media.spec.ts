/**
 * BDD Suite: Private media client.
 * Given: a protected file or work attachment.
 * When: the browser requests metadata or downloads the file.
 * Then: the client preserves the attachment context and hides the filename on denial.
 */
import { privateMediaDownload, privateMediaMetadata } from "./private-media";

const fileId = "a0c743fc-39a4-4d85-9b18-d9880e4e6d50";

afterEach(() => jest.restoreAllMocks());

it("reads authorized localized file metadata through a same-origin HEAD", async () => {
  const fetch = jest.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(null, {
      headers: {
        "Content-Type": "video/mp4",
        "Content-Disposition":
          "inline; filename*=UTF-8''%D0%A3%D1%80%D0%BE%D0%BA.mp4",
      },
    }),
  );
  const { signal } = new AbortController();

  await expect(
    privateMediaMetadata({ target: ["files", fileId], signal }),
  ).resolves.toEqual({
    name: "Урок.mp4",
    mimeType: "video/mp4",
  });
  expect(fetch).toHaveBeenCalledWith(`/api/private-media/files/${fileId}`, {
    method: "HEAD",
    credentials: "same-origin",
    redirect: "error",
    cache: "no-store",
    signal,
  });
});

it("rejects a denied media response without returning its filename", async () => {
  jest.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(null, {
      status: 403,
      headers: { "Content-Disposition": "inline; filename*=UTF-8''hidden.mp4" },
    }),
  );
  await expect(
    privateMediaMetadata({ target: ["files", fileId] }),
  ).rejects.toMatchObject({ cause: 403 });
});

it("keeps the existing work attachment route context for guarded previews", async () => {
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response("a"));
  const result = await privateMediaDownload({
    target: ["work", fileId, fileId, fileId, fileId],
  });
  expect(await result.text()).toBe("a");
  expect(fetch).toHaveBeenCalledWith(
    `/api/private-media/work/${fileId}/${fileId}/${fileId}/${fileId}`,
    expect.objectContaining({ method: "GET", credentials: "same-origin" }),
  );
});
