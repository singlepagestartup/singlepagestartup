/**
 * BDD Suite: Repeated Host metadata imports.
 * Given an installation that assigns new IDs and may have prior copies
 * When a snapshot is loaded again in a different row order
 * Then the same metadata, page and file links are reused without editing unrelated rows.
 */
import fs from "node:fs/promises";
import type { IConfiguration, ISeedResult } from "@sps/shared-backend-api";
import { Configuration } from "@sps/host/models/metadata/backend/app/api/src/lib/configuration";
import { Repository } from "@sps/host/models/metadata/backend/app/api/src/lib/repository";
import { Configuration as MetadataToFiles } from "@sps/host/relations/metadata-to-file-storage-module-files/backend/app/api/src/lib/configuration";
import { Configuration as PagesToMetadata } from "./configuration";

interface IRow {
  id: string;
  [field: string]: unknown;
}

const metadata = {
  id: "original",
  createdAt: "2026-01-15T12:00:00.000Z",
  title: "Guide",
  description: "Page summary",
};
const page = { id: "page-link", metadataId: metadata.id, pageId: "page" };
const file = {
  id: "file-link",
  metadataId: metadata.id,
  fileStorageModuleFileId: "file",
};

beforeEach(() => {
  jest.spyOn(fs, "readdir").mockResolvedValue(["snapshot.json"] as any);
  jest.spyOn(console, "log").mockImplementation(() => undefined);
});

afterEach(() => jest.restoreAllMocks());

async function seed(
  configuration: IConfiguration,
  dump: IRow,
  rows: IRow[],
  seeds: ISeedResult[] = [],
) {
  jest.spyOn(fs, "readFile").mockResolvedValue(JSON.stringify(dump));
  const repository = Object.assign(Object.create(Repository.prototype), {
    configuration,
    find: jest.fn(async (props) =>
      rows.filter((row) =>
        (props?.params?.filters?.and ?? []).every(
          ({ column, value }: { column: string; value: unknown }) =>
            row[column] === value,
        ),
      ),
    ),
    insert: jest.fn(async (data) => {
      const row = { ...data, id: "local-" + dump.id };
      rows.push(row);
      return row;
    }),
    updateFirstByField: jest.fn(async (_field, id, data) =>
      Object.assign(
        rows.find((row) => row.id === id)!,
        data,
      ),
    ),
  }) as Repository;
  return repository.seed({ seeds });
}

it("reuses a remapped graph, including both links, without merging metadata created at the same time", async () => {
  const unrelated = { ...metadata, id: "other", description: "Local text" };
  const rows: IRow[] = [{ ...unrelated }];
  const pages: IRow[] = [];
  const files: IRow[] = [];
  async function loadGraph() {
    const mapped = await seed(new Configuration(), metadata, rows);
    const seeds: ISeedResult[] = [
      mapped,
      {
        module: "host",
        type: "model",
        name: "page",
        seeds: [{ dump: { id: "page" }, new: { id: "local-page" } }],
      },
      {
        module: "file-storage",
        type: "model",
        name: "file",
        seeds: [{ dump: { id: "file" }, new: { id: "local-file" } }],
      },
    ];
    await seed(new PagesToMetadata(), page, pages, seeds);
    await seed(new MetadataToFiles(), file, files, seeds);
  }
  await loadGraph();
  await loadGraph();
  expect(rows).toEqual([unrelated, { ...metadata, id: "local-original" }]);
  expect(pages).toEqual([
    {
      id: "local-page-link",
      metadataId: "local-original",
      pageId: "local-page",
    },
  ]);
  expect(files).toEqual([
    {
      id: "local-file-link",
      metadataId: "local-original",
      fileStorageModuleFileId: "local-file",
    },
  ]);
});

it("prefers an original ID and chooses one stable restored copy in either order", async () => {
  const copies = ["a", "b", "c"].map((id) => ({
    ...metadata,
    id,
    createdAt: new Date(metadata.createdAt),
  }));
  for (const rows of [copies, [...copies].reverse(), [...copies, metadata]]) {
    const count = rows.length;
    const result = await seed(new Configuration(), metadata, rows);
    expect(result.seeds.map((row) => row.new.id)).toEqual([
      count === 3 ? "a" : metadata.id,
    ]);
    expect(rows).toHaveLength(count);
  }
});
