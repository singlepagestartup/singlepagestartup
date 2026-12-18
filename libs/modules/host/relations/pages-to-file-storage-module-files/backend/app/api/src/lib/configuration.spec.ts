/**
 * Given duplicate placements with independent IDs and a remapped Page and File
 * When the relation snapshots are imported repeatedly and the records are edited
 * Then their own IDs stay stable and the more recent changes win.
 */
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import {
  configureRecordAccess,
  createAppAssembly,
  type ISeedResult,
} from "@sps/shared-backend-api";
import {
  type IModel,
  route,
} from "@sps/host/relations/pages-to-file-storage-module-files/sdk/model";
import { Configuration } from "./configuration";
import { Repository } from "./repository";

it("retains distinct snapshot identities when placements match or change", async () => {
  const sourcePage = randomUUID();
  const sourceFile = randomUUID();
  const sourceReplacement = randomUUID();
  const localPage = randomUUID();
  const localFile = randomUUID();
  const localReplacement = randomUUID();
  const firstId = randomUUID();
  const secondId = randomUUID();
  const placement = {
    pageId: sourcePage,
    fileStorageModuleFileId: sourceFile,
    createdAt: "2026-01-15T12:00:00.000Z",
    updatedAt: "2026-01-15T12:00:00.000Z",
    className: null as string | null,
    variant: "cover",
    orderIndex: 0,
  };
  const snapshots = [
    { ...placement, id: firstId },
    { ...placement, id: secondId },
  ];
  const seeds: ISeedResult[] = [
    {
      module: "host",
      type: "model",
      name: "page",
      seeds: [{ dump: { id: sourcePage }, new: { id: localPage } }],
    },
    {
      module: "file-storage",
      type: "model",
      name: "file",
      seeds: [
        { dump: { id: sourceFile }, new: { id: localFile } },
        { dump: { id: sourceReplacement }, new: { id: localReplacement } },
      ],
    },
  ];
  const records = new Map<string, IModel>();
  const configuration = new Configuration();
  const assembly = createAppAssembly();
  const createGrant = jest.fn(async () => undefined);
  configureRecordAccess(
    { create: createGrant, remove: jest.fn(), visibility: jest.fn() },
    assembly,
  );
  const repository = new Repository(configuration, assembly);
  jest
    .spyOn(repository, "inTransaction")
    .mockImplementation(async (operation) => operation());
  jest
    .spyOn(repository, "find")
    .mockImplementation(async (props) =>
      [...records.values()].filter((row) =>
        (props?.params?.filters?.and ?? []).every(
          ({ column, value }) => row[column] === value,
        ),
      ),
    );
  jest
    .spyOn(repository, "updateFirstByField")
    .mockImplementation(async (_field, id, data) => {
      const row = records.get(id)!;
      const updated = {
        ...row,
        ...data,
        updatedAt: new Date(data.updatedAt),
        createdAt: new Date(data.createdAt),
      };
      records.set(id, updated);
      return updated;
    });
  repository.db = {
    insert: () => ({
      values: (data: IModel) => ({
        returning: () => ({
          execute: async () => {
            // Mirror the database's UUID default when the repository omits id.
            const row = { ...data, id: data.id ?? randomUUID() };
            records.set(row.id, row);
            return [row];
          },
        }),
      }),
    }),
  } as unknown as typeof repository.db;
  jest
    .spyOn(fs, "readdir")
    .mockResolvedValue(snapshots.map(({ id }) => id + ".json") as any);
  jest
    .spyOn(fs, "readFile")
    .mockImplementation(async (file) =>
      JSON.stringify(
        snapshots.find(({ id }) => String(file).endsWith(id + ".json")),
      ),
    );
  jest.spyOn(console, "log").mockImplementation(() => undefined);

  try {
    const first = await repository.seed({ seeds });
    expect(first.seeds.map(({ new: row }) => row.id)).toEqual([
      firstId,
      secondId,
    ]);
    expect(
      [...records.values()].map(({ pageId, fileStorageModuleFileId }) => [
        pageId,
        fileStorageModuleFileId,
      ]),
    ).toEqual([
      [localPage, localFile],
      [localPage, localFile],
    ]);
    expect(createGrant.mock.calls).toEqual([
      [route, records.get(firstId)],
      [route, records.get(secondId)],
    ]);
    const localEdit = {
      ...records.get(firstId)!,
      variant: "default",
      orderIndex: 5,
      fileStorageModuleFileId: localReplacement,
      className: "local-class",
      updatedAt: new Date("2026-01-16T12:00:00.000Z"),
    };
    records.set(firstId, localEdit);
    const repeated = await repository.seed({ seeds });
    expect(repeated.seeds.map(({ new: row }) => row.id)).toEqual([
      firstId,
      secondId,
    ]);
    expect(records.get(firstId)).toEqual(localEdit);
    expect(records.size).toBe(2);
    expect(createGrant).toHaveBeenCalledTimes(2);

    snapshots[0] = {
      ...snapshots[0],
      fileStorageModuleFileId: sourceReplacement,
      variant: "cover",
      orderIndex: 8,
      className: "source-class",
      updatedAt: "2026-01-17T12:00:00.000Z",
    };
    const updated = await repository.seed({ seeds });
    expect(updated.seeds.map(({ new: row }) => row.id)).toEqual([
      firstId,
      secondId,
    ]);
    expect(records.get(firstId)).toMatchObject({
      id: firstId,
      pageId: localPage,
      fileStorageModuleFileId: localReplacement,
      variant: "cover",
      orderIndex: 8,
      className: "source-class",
    });
    expect(records.get(secondId)).toMatchObject({
      id: secondId,
      fileStorageModuleFileId: localFile,
      variant: "cover",
      orderIndex: 0,
      className: null,
    });
    expect(records.size).toBe(2);
  } finally {
    jest.restoreAllMocks();
  }
});
