import { Provider } from "@sps/providers-file-storage";
import { Service } from ".";
import { PublicUpload } from "./public-upload";

jest.mock("@sps/providers-file-storage", () => ({
  Provider: jest.fn(),
}));
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  FILE_STORAGE_PROVIDER: "local",
  FILE_STORAGE_FOLDER: "file-storage/static",
}));

describe("File Storage service", () => {
  const file = { id: "file", file: "/public/file-storage/static/report.pdf" };
  let deleteFile: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    deleteFile = jest.fn().mockResolvedValue(undefined);
    jest.mocked(Provider).mockImplementation(() => ({ deleteFile }) as any);
  });

  it("removes the File record before scheduling asynchronous object cleanup", async () => {
    const repository = {
      findFirstByField: jest.fn().mockResolvedValue(file),
      deleteFirstByField: jest.fn().mockResolvedValue(file),
      withFileLock: (_id: string, operation: () => Promise<unknown>) =>
        operation(),
    };
    const service = new Service(repository as any);
    const cleanup = jest
      .spyOn(PublicUpload.prototype, "scheduleCleanup")
      .mockResolvedValue(undefined);

    try {
      await expect(service.delete({ id: file.id })).resolves.toBe(file);
      expect(repository.deleteFirstByField).toHaveBeenCalledWith("id", file.id);
      expect(cleanup).toHaveBeenCalledWith(file.file);
      expect(
        repository.deleteFirstByField.mock.invocationCallOrder[0],
      ).toBeLessThan(cleanup.mock.invocationCallOrder[0]);
      expect(deleteFile).not.toHaveBeenCalled();
    } finally {
      cleanup.mockRestore();
    }
  });

  it("keeps the provider bytes when record deletion fails", async () => {
    const repository = {
      findFirstByField: jest.fn().mockResolvedValue(file),
      deleteFirstByField: jest
        .fn()
        .mockRejectedValue(new Error("delete failed")),
      withFileLock: (_id: string, operation: () => Promise<unknown>) =>
        operation(),
    };
    const service = new Service(repository as any);
    const cleanup = jest
      .spyOn(PublicUpload.prototype, "scheduleCleanup")
      .mockResolvedValue(undefined);

    try {
      await expect(service.delete({ id: file.id })).rejects.toThrow(
        "delete failed",
      );
      expect(cleanup).not.toHaveBeenCalled();
      expect(deleteFile).not.toHaveBeenCalled();
    } finally {
      cleanup.mockRestore();
    }
  });

  it("updates an ordinary file through its own repository", async () => {
    const updated = { ...file, alt: "Updated report" };
    const repository = {
      updateFirstByField: jest.fn().mockResolvedValue(updated),
    };
    const service = new Service(repository as any);

    await expect(
      service.update({ id: file.id, data: updated as any }),
    ).resolves.toBe(updated);
    expect(repository.updateFirstByField).toHaveBeenCalledWith(
      "id",
      file.id,
      updated,
    );
    expect(Provider).not.toHaveBeenCalled();
  });

  it("keeps metadata edits from attaching an old object path or relabeling a protected receipt", async () => {
    const repository = {
      findFirstByField: jest.fn().mockResolvedValue(file),
      updateFirstByField: jest.fn().mockResolvedValue(file),
      withFileLock: (_id: string, operation: () => Promise<unknown>) =>
        operation(),
    };
    const service = new Service(repository as never);
    await expect(
      service.updatePublicMetadata(file.id, {
        file: "/file-storage/static/other.pdf",
        slug: "other",
      }),
    ).rejects.toThrow("Replacing a file requires an upload");
    expect(repository.updateFirstByField).not.toHaveBeenCalled();

    repository.findFirstByField.mockResolvedValueOnce({
      ...file,
      adminTitle: "Ecommerce Module | Order ab-12 | Receipt",
    });
    await expect(
      service.updatePublicMetadata(file.id, {
        adminTitle: "Report",
        slug: "renamed",
      }),
    ).rejects.toThrow("File not found");
    expect(repository.updateFirstByField).not.toHaveBeenCalled();

    await service.updatePublicMetadata(file.id, {
      file: file.file,
      slug: "updated",
    });
    expect(repository.updateFirstByField).toHaveBeenCalledWith("id", file.id, {
      slug: "updated",
    });
  });

  it("stores a detected image and cleans up only its new object if requested", async () => {
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jD1sAAAAASUVORK5CYII=",
      "base64",
    );
    const uploadFile = jest.fn(
      async ({ file }: { file: File }) => `/file-storage/static/${file.name}`,
    );
    jest
      .mocked(Provider)
      .mockImplementation(() => ({ uploadFile, deleteFile }) as any);
    const repository = {
      insert: jest.fn(async (data) => ({ id: "image-id", ...data })),
      referencesPublicObject: jest
        .fn()
        .mockResolvedValueOnce(true)
        .mockResolvedValue(false),
    };
    const service = new Service(repository as any);
    const result = await service.storePublicImage(
      new File([png], "cover.png", { type: "image/png" }),
    );
    const name = uploadFile.mock.calls[0][0].file.name;
    expect(result.entity).toMatchObject({
      id: "image-id",
      file: `/file-storage/static/${name}`,
    });
    expect(repository.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        file: `/file-storage/static/${name}`,
        adminTitle: "cover.png",
        mimeType: "image/png",
        extension: "png",
        width: 1,
        height: 1,
      }),
    );
    expect(deleteFile).not.toHaveBeenCalled();
    await result.discard();
    expect(deleteFile).not.toHaveBeenCalled();
    await result.discard();
    expect(deleteFile).toHaveBeenCalledWith({ name });
  });

  it("rejects a spoofed image before using the public storage provider", async () => {
    const service = new Service({} as any);
    await expect(
      service.storePublicImage(
        new File(["not an image"], "cover.png", { type: "image/png" }),
      ),
    ).rejects.toThrow("Upload a PNG, JPEG, WebP, GIF or AVIF image");
    expect(Provider).not.toHaveBeenCalled();
  });
});
