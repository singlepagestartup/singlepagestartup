/**
 * BDD Scenario: a project owner regenerates a model and a relation.
 * Given a generated catalog with project fields on books and placements,
 * when the owner regenerates it and uses the inherited CRUD services,
 * then a second migration is empty and deleting a book leaves its chapter
 * visible. Regeneration keeps project fields and an explicit cascade choice.
 */
import { createAppAssembly } from "@sps/shared-backend-api";
import { type Tree } from "@nx/devkit";
import { createTreeWithEmptyWorkspace } from "@nx/devkit/testing";
import { readFileSync } from "node:fs";
import { posix } from "node:path";
import ts from "typescript";
import { generateDrizzleJson, generateMigration } from "drizzle-kit/api";
import { sql, getTableName } from "drizzle-orm";
import type {
  CRUDService,
  DatabaseRepository,
  IConfiguration,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { moduleDependencyContract } from "../../utils/service-registries";
import { moduleGenerator } from "../module/generator";
import { modelGenerator } from "../model/generator";
import { relationGenerator } from "./generator";

type Table = IConfiguration["repository"]["Table"];
type RecordRow = Record<string, unknown> & {
  id: string;
  deletedAt: Date | null;
};
type Repository = DatabaseRepository<Table>;
type Service = CRUDService<RecordRow>;

const catalog = "libs/modules/catalog";
const book = "models/book";
const chapter = "models/chapter";
const placement = "relations/books-to-chapters";
const relation = {
  module: "catalog",
  relation_name: "books-to-chapters",
  left_module_name: "catalog",
  left_model_name: "book",
  right_module_name: "catalog",
  right_model_name: "chapter",
};

async function generate(tree: Tree) {
  for (const name of ["book", "chapter"]) {
    await modelGenerator(tree, { action: "create", module: "catalog", name });
  }
  await relationGenerator(tree, { ...relation, action: "create" });
}

// Load the generated TypeScript from the Nx tree without writing it into the
// workspace. All imports outside the generated catalog use the real packages.
function consumer(tree: Tree) {
  const cache = new Map<string, Record<string, unknown>>();
  function load(path: string): Record<string, unknown> {
    const file = [path, path + ".ts", path + "/index.ts"].find((file) =>
      tree.isFile(file),
    );
    if (!file) throw new Error("Missing generated file " + path);
    const cached = cache.get(file);
    if (cached) return cached;
    const exports: Record<string, unknown> = {};
    cache.set(file, exports);
    const { outputText } = ts.transpileModule(tree.read(file, "utf8")!, {
      fileName: file,
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
        experimentalDecorators: true,
        esModuleInterop: true,
      },
    });
    const execute = new Function("require", "exports", "__dirname", outputText);
    execute(
      (name: string) => {
        if (name.startsWith("."))
          return load(posix.join(posix.dirname(file), name));
        if (name.startsWith("@sps/catalog/"))
          return load(name.replace("@sps/catalog", catalog));
        return jest.requireActual<Record<string, unknown>>(name);
      },
      exports,
      posix.dirname(file),
    );
    return exports;
  }

  function service(entity: string) {
    const base = `${catalog}/${entity}/backend/app/api/src/lib`;
    const Config = load(base + "/configuration")
      .Configuration as new () => IConfiguration;
    const Repo = load(base + "/repository").Repository as new (
      config: IConfiguration,
    ) => Repository;
    const Service = load(base + "/service").Service as new (
      repo: Repository,
    ) => Service;
    const repository = new Repo(new Config());
    return {
      repository,
      service: new Service(repository),
      table: repository.Table,
    };
  }
  function snapshot() {
    return generateDrizzleJson(
      Object.fromEntries(
        [book, chapter, placement].map((entity) => [
          entity,
          load(`${catalog}/${entity}/backend/repository/database`).Table,
        ]),
      ),
    );
  }
  return { service, snapshot };
}

afterAll(async () => {
  await getPostgresClient().end();
  await resetPostgresClient();
});

it("inherits deletion and recovery through regeneration without extra migrations", async () => {
  const tree = createTreeWithEmptyWorkspace();
  tree.write("tsconfig.base.json", readFileSync("tsconfig.base.json"));
  tree.write(
    "apps/api/app.ts",
    "export const app = {};\nconst apiModules = {};\n",
  );
  tree.write(moduleDependencyContract, "1. `catalog`\n");
  const dryRun = process.env.NX_DRY_RUN;
  process.env.NX_DRY_RUN = "true";
  try {
    await moduleGenerator(tree, { module: "catalog", action: "create" });
    await generate(tree);
    for (const entity of [book, placement]) {
      tree.write(
        `${catalog}/${entity}/backend/repository/database/src/lib/fields/startup.ts`,
        `
        import { text } from "drizzle-orm/pg-core";
        import { fields as parent } from "./singlepage";
        export const fields = { ...parent, projectNote: text("project_note") };
      `,
      );
    }
    const first = consumer(tree).snapshot();
    await generate(tree);
    const regenerated = consumer(tree);
    const current = regenerated.snapshot();
    expect(await generateMigration(first, current)).toEqual([]);
    const statements = await generateMigration(
      generateDrizzleJson({}),
      current,
    );
    const books = regenerated.service(book);
    const chapters = regenerated.service(chapter);
    const placements = regenerated.service(placement);
    const assembly = createAppAssembly();
    for (const entity of [books, chapters, placements])
      entity.service.withAppAssembly(assembly);
    const rollback = new Error("Roll back generated catalog");
    // Both the generated DDL and all rows exist only in this transaction.
    await getDrizzle({})
      .transaction(async (tx) => {
        for (const { table } of [books, chapters, placements]) {
          const [existing] = await tx.execute(
            sql`select to_regclass(${getTableName(table)}) as existing`,
          );
          expect(existing.existing).toBeNull();
        }
        for (const statement of statements)
          await tx.execute(sql.raw(statement));
        for (const { repository } of [books, chapters, placements])
          repository.db = tx;
        const owner = await books.service.create({
          data: { slug: "guide", projectNote: "custom book" },
        });
        const owned = await chapters.service.create({
          data: { slug: "intro" },
        });
        const link = await placements.service.create({
          data: {
            bookId: owner.id,
            chapterId: owned.id,
            projectNote: "custom link",
          },
        });
        const params = { deleted: "only" as const };
        async function hide(service: Service, id: string, projectNote: string) {
          const hidden = await service.delete({ id });
          expect(hidden.deletedAt).toBeInstanceOf(Date);
          expect(await service.find()).toEqual([]);
          expect(await service.count()).toBe(0);
          expect(await service.findById({ id })).toBeFalsy();
          expect(await service.findById({ id, params })).toMatchObject({
            id,
            projectNote,
            deletedAt: hidden.deletedAt,
          });
          expect(await service.count({ params })).toBe(1);
          return { id, deletedAt: hidden.deletedAt!.toISOString() };
        }
        await expect(
          books.service.delete({ id: owner.id, cascade: true }),
        ).rejects.toThrow("not configured");
        const deletedBook = await hide(books.service, owner.id, "custom book");
        expect(await chapters.service.findById({ id: owned.id })).toMatchObject(
          {
            slug: "intro",
          },
        );
        expect(await placements.service.count()).toBe(1);
        expect(
          await placements.service.findById({ id: link.id }),
        ).toMatchObject({ id: link.id, deletedAt: null });
        expect(await placements.service.count({ params })).toBe(0);
        await books.service.restore(deletedBook);
        expect(await books.service.find()).toMatchObject([
          { id: owner.id, projectNote: "custom book" },
        ]);
        expect(await placements.service.find()).toMatchObject([
          { id: link.id },
        ]);
        const deletedLink = await hide(
          placements.service,
          link.id,
          "custom link",
        );
        await placements.service.restore(deletedLink);
        expect(await placements.service.find()).toMatchObject([
          { id: link.id, projectNote: "custom link" },
        ]);
        for (const [resource, id, note] of [
          [placements, link.id, "custom link"],
          [books, owner.id, "custom book"],
        ] as const) {
          const deleted = await hide(resource.service, id, note);
          expect(await tx.select().from(resource.table)).toHaveLength(1);
          await resource.service.destroy({ ...deleted, confirm: true });
          expect(await tx.select().from(resource.table)).toEqual([]);
        }
        const configuration = `${catalog}/${placement}/backend/app/api/src/lib/configuration.ts`;
        tree.write(
          configuration,
          tree
            .read(configuration, "utf8")!
            .replace(
              "repository: {",
              'repository: { cascade: { owner: "bookId", child: "chapterId" },',
            ),
        );
        await relationGenerator(tree, { ...relation, action: "create" });
        const customized = consumer(tree);
        const configured = createAppAssembly();
        const [guides, sections, assignments] = [book, chapter, placement].map(
          (name) => {
            const entity = customized.service(name);
            entity.repository.db = tx;
            return entity.service.withAppAssembly(configured);
          },
        );
        const guide = await guides.create({
          data: { slug: "cascade-example" },
        });
        await assignments.create({
          data: { bookId: guide.id, chapterId: owned.id },
        });
        const removed = await guides.delete({ id: guide.id, cascade: true });
        expect(await sections.findById({ id: owned.id })).toBeFalsy();
        expect(await assignments.count({ params })).toBe(1);
        await guides.restore({
          id: guide.id,
          deletedAt: removed.deletedAt!.toISOString(),
        });
        expect(await assignments.count()).toBe(1);
        await relationGenerator(tree, { ...relation, action: "remove" });
        const remaining = consumer(tree).service(chapter);
        remaining.repository.db = tx;
        expect(
          await remaining.service.findById({ id: owned.id }),
        ).toMatchObject({ slug: "intro" });
        throw rollback;
      })
      .then(
        () => {
          throw new Error("Missing test rollback");
        },
        (error: unknown) => {
          if (error !== rollback) throw error;
        },
      );
  } finally {
    if (dryRun === undefined) delete process.env.NX_DRY_RUN;
    else process.env.NX_DRY_RUN = dryRun;
  }
}, 60_000);
