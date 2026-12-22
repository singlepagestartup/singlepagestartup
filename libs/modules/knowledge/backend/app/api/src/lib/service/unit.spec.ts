/**
 * BDD Suite: Confirmed Knowledge Source attachment processing.
 * Given: saved notes and attachment relations.
 * When: the editor submits unchanged attachments or analysis fails.
 * Then: unchanged files skip analysis and failed edits leave the saved version available.
 */
import { Service as KnowledgeService } from "./index";
const source = {
  id: "source",
  content: "Confirmed notes",
  contentHash: "hash",
  indexedContentHash: "hash",
};
function fixture(attachmentsChanged: boolean) {
  const file = { id: "file", file: "/image.jpg", adminTitle: "Image" };
  const edit = {
    source,
    files: [],
    newFiles: attachmentsChanged ? [file] : [],
  };
  const repository: any = {
    prepareSourceEdit: jest.fn().mockResolvedValue(edit),
    publishSourceEdit: jest.fn().mockResolvedValue(source),
  };
  const analyze = jest.fn().mockResolvedValue("A description");
  const embedMany = jest.fn().mockResolvedValue([Array(768).fill(0.1)]);
  const service = new KnowledgeService({
    source: repository,
    media: {
      analyze,
      synthesize: jest.fn().mockResolvedValue("Summary"),
    } as any,
    embeddingClient: { embedMany, validateEmbedding: jest.fn() } as any,
  });
  return { repository, service, analyze, embedMany };
}
it("does not repeat file analysis for already attached files", async () => {
  const f = fixture(false);
  const result = await f.service.updateSource({
    sourceId: "source",
    content: "Confirmed notes",
    expectedContentHash: "previous",
    fileIds: ["file"],
  });
  expect(f.repository.prepareSourceEdit).toHaveBeenCalledWith(
    expect.objectContaining({
      expectedContentHash: "previous",
      fileIds: ["file"],
    }),
  );
  expect(f.analyze).not.toHaveBeenCalled();
  expect(f.embedMany).toHaveBeenCalledWith(["Confirmed notes"]);
  expect(result).toEqual({ source });
});
it("rejects the update when attachment analysis fails", async () => {
  const f = fixture(true);
  f.analyze.mockRejectedValue(new Error("Provider unavailable"));
  await expect(
    f.service.updateSource({
      sourceId: "source",
      content: "Confirmed notes",
      fileIds: ["file"],
    }),
  ).rejects.toThrow("Provider unavailable");
  expect(f.embedMany).not.toHaveBeenCalled();
  expect(f.repository.publishSourceEdit).not.toHaveBeenCalled();
});

it("rejects unsupported stored attachments before first-Source creation or external linking", async () => {
  const validateAttachments = jest
    .fn()
    .mockRejectedValue(new Error("SVG files are not supported in Knowledge."));
  const upsertSourceBySlug = jest.fn();
  const onSourceSaved = jest.fn();
  const service = new KnowledgeService({
    source: { validateAttachments, upsertSourceBySlug } as any,
  });
  await expect(
    service.learnContent({
      slug: "document",
      title: "Document",
      content: "Notes",
      fileIds: ["disguised-svg"],
      onSourceSaved,
    }),
  ).rejects.toThrow("SVG");
  expect(upsertSourceBySlug).not.toHaveBeenCalled();
  expect(onSourceSaved).not.toHaveBeenCalled();
});
