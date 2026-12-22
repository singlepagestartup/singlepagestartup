import { afterEach, describe, expect, test } from "bun:test";
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import {
  collectModuleInventory,
  missingModuleDirectories,
  scaffoldModuleDirectories,
  type GeneratedModuleInventory,
} from "./inventory";

const temporaryRoots: string[] = [];

afterEach(async () => {
  await Promise.all(
    temporaryRoots.splice(0).map((root) => rm(root, { recursive: true })),
  );
});

async function fixtureRoot(): Promise<string> {
  const root = await mkdtemp(path.join(tmpdir(), "sps-studio-modules-"));
  temporaryRoots.push(root);
  return root;
}

const inventory: GeneratedModuleInventory = {
  modulesRoot: "libs/modules",
  studioRoot: "apps/studio",
  totals: { modules: 2, entities: 2, variants: 0, coveredVariants: 0 },
  modules: [
    {
      name: "startup",
      entities: [
        {
          module: "startup",
          entityType: "model",
          entity: "widget",
          componentRoot:
            "libs/modules/startup/models/widget/frontend/component",
          variants: [],
        },
      ],
    },
    {
      name: "social",
      entities: [
        {
          module: "social",
          entityType: "relation",
          entity: "profiles-to-blog-module-articles",
          componentRoot:
            "libs/modules/social/relations/profiles-to-blog-module-articles/frontend/component",
          variants: [],
        },
      ],
    },
  ],
};

describe("Studio module directories", () => {
  test("prepares both layers only for models in a fresh child project", async () => {
    const root = await fixtureRoot();
    const missing = await missingModuleDirectories(inventory, root);
    expect(missing).toEqual([
      "apps/studio/modules/startup/widget/singlepage",
      "apps/studio/modules/startup/widget/startup",
    ]);

    expect(await scaffoldModuleDirectories(inventory, root)).toEqual(missing);
    expect(await missingModuleDirectories(inventory, root)).toEqual([]);
    for (const directory of missing) {
      expect(
        await readFile(path.join(root, directory, ".gitkeep"), "utf8"),
      ).toBe("");
    }
    expect(await scaffoldModuleDirectories(inventory, root)).toEqual([]);
  });

  test("preserves project components and unrelated module directories", async () => {
    const root = await fixtureRoot();
    const component = path.join(
      root,
      "apps/studio/modules/startup/widget/startup/hero/Component.tsx",
    );
    const custom = path.join(root, "apps/studio/modules/custom/note.md");
    for (const file of [component, custom]) {
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, "project-owned content\n");
    }
    const before = await stat(component);

    await scaffoldModuleDirectories(inventory, root);
    await scaffoldModuleDirectories(inventory, root);

    expect(await readFile(component, "utf8")).toBe("project-owned content\n");
    expect((await stat(component)).mtimeMs).toBe(before.mtimeMs);
    expect(await readFile(custom, "utf8")).toBe("project-owned content\n");
    expect(await readdir(path.dirname(path.dirname(component)))).not.toContain(
      ".gitkeep",
    );
  });

  test("discovers Startup Widget and keeps the repository's module tree complete", async () => {
    const actual = await collectModuleInventory();
    const widget = actual.modules
      .find((moduleRecord) => moduleRecord.name === "startup")
      ?.entities.find((entity) => entity.entity === "widget");

    expect(widget?.entityType).toBe("model");
    expect(
      widget?.variants.find(
        (variant) =>
          variant.scope === "singlepage" && variant.variant === "default",
      )?.coveredBy,
    ).toContain("startup.widget.default");
    expect(await missingModuleDirectories(actual)).toEqual([]);
  });
});

describe("Host Studio coverage", () => {
  test("all four models have discoverable stories", async () => {
    const actual = await collectModuleInventory();
    const host = actual.modules.find((record) => record.name === "host")!;
    expect(host.entities).toHaveLength(4);
    expect(
      host.entities.filter((entity) => !entity.storyFiles?.length),
    ).toEqual([]);
    for (const entity of host.entities) {
      expect(entity.entityType).toBe("model");
      const management = "admin-v2-list";
      expect(
        entity.storyFiles?.some((file) => file.includes(`/${management}/`)),
      ).toBe(true);
    }
  });
  test("local page recipes remain discoverable without production registration", async () => {
    const actual = await collectModuleInventory();
    const page = actual.modules
      .find((record) => record.name === "host")!
      .entities.find((entity) => entity.entity === "page")!;
    expect(
      page.storyFiles?.some((file) => file.includes("/singlepage/framework/")),
    ).toBe(true);
    expect(
      page.variants.find(
        (item) => item.scope === "singlepage" && item.variant === "default",
      )?.coveredBy,
    ).toContain("host.page.default");
    expect(
      page.variants.find(
        (item) => item.scope === "startup" && item.variant === "default",
      )?.coveredBy ?? [],
    ).not.toContain("host.page.default");
  });
});

describe("Shared chat and account ownership", () => {
  test("the retired AI Chat product has no model variant or story in the inventory", async () => {
    const inventory = await collectModuleInventory();
    for (const module of inventory.modules) {
      for (const entity of module.entities) {
        expect(
          entity.variants.filter(({ variant }) => variant.includes("ai-chat")),
        ).toEqual([]);
        expect(
          entity.storyFiles?.filter((file) => file.includes("ai-chat")) ?? [],
        ).toEqual([]);
      }
    }
  });
  test("discovers remaining chat and account model variants", async () => {
    const inventory = await collectModuleInventory();
    const owners = [
      ["social", "profile", "account-menu"],
      ["social", "thread", "chat-sidebar-item"],
      ["social", "message", "bubble-default"],
      ["social", "widget", "chat-overview-default"],
      ["file-storage", "file", "chat-attachment"],
      ["rbac", "subject", "me/ecommerce-module/order/list/default"],
      ["rbac", "subject", "me/social-module/profile/id/settings/default"],
      ["rbac", "widget", "subject-me-profile-settings"],
    ];
    for (const [module, model, folder] of owners) {
      const entity = inventory.modules
        .find((item) => item.name === module)!
        .entities.find((item) => item.entity === model)!;
      expect(
        entity.storyFiles?.some((file) =>
          file.includes(`/singlepage/${folder}/`),
        ),
      ).toBe(true);
    }
  });
});
