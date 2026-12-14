/**
 * BDD Suite: blog configuration unit contracts.
 *
 * Given: suite fixtures and test doubles are prepared for deterministic behavior.
 * When: a scenario action from this suite is executed.
 * Then: assertions verify expected observable behavior and contracts.
 */

import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { Configuration as PlacementConfiguration } from "@sps/blog/relations/articles-to-website-builder-module-widgets/backend/app/api/src/lib/configuration";
import type { ISelectSchema as IPlacement } from "@sps/blog/relations/articles-to-website-builder-module-widgets/backend/repository/database";
import { privateArticleWidgetPlacementVariant } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import { readDump } from "@sps/shared-backend-api";
import { Configuration as WidgetConfiguration } from "@sps/website-builder/models/widget/backend/app/api/src/lib/configuration";
import type { ISelectSchema as IWidget } from "@sps/website-builder/models/widget/backend/repository/database";
import { protectedTextWidgetVariant } from "@sps/website-builder/models/widget/sdk/model";

function collectFiles(dir: string, fileName: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = join(dir, entry.name);

    if (entry.isDirectory()) {
      files.push(...collectFiles(fullPath, fileName));
      continue;
    }

    if (entry.isFile() && entry.name === fileName) {
      files.push(fullPath);
    }
  }

  return files;
}

describe("blog configuration unit contracts", () => {
  const moduleRoot = join(process.cwd(), "libs/modules/blog");
  const configurationFiles = collectFiles(
    moduleRoot,
    "configuration.ts",
  ).filter((filePath) =>
    filePath.includes(join("backend", "app", "api", "src", "lib")),
  );

  it("keeps backend configuration files discoverable", () => {
    expect(configurationFiles.length).toBeGreaterThan(0);
  });

  it("keeps configuration class contract in each backend configuration file", () => {
    const sources = configurationFiles.map((filePath) =>
      readFileSync(filePath, "utf-8"),
    );

    expect(
      sources.every((source) => /class\s+Configuration\b/.test(source)),
    ).toBe(true);
    expect(sources.every((source) => /super\(\{/.test(source))).toBe(true);
  });

  it("keeps module seed metadata anchored to the current module", () => {
    const sourceByPath = configurationFiles.map((filePath) => ({
      relativePath: relative(moduleRoot, filePath),
      source: readFileSync(filePath, "utf-8"),
    }));

    for (const item of sourceByPath) {
      expect(item.source).toMatch(/seed:\s*\{/);
      expect(item.source).toContain('module: "blog"');
      expect(item.relativePath).toContain(
        join("backend", "app", "api", "src", "lib"),
      );
    }
  });

  it("includes public records and skips protected variants during seed", () => {
    const placement = new PlacementConfiguration().repository.seed;
    const widget = new WidgetConfiguration().repository.seed;

    expect(placement.include?.({ variant: "default" })).toBe(true);
    expect(
      placement.include?.({ variant: privateArticleWidgetPlacementVariant }),
    ).toBe(false);
    expect(widget.include?.({ variant: "content-rich" })).toBe(true);
    expect(widget.include?.({ variant: protectedTextWidgetVariant })).toBe(
      false,
    );
  });

  it("keeps Article Widget snapshots public and their Widget endpoints present", async () => {
    const placement = new PlacementConfiguration().repository;
    const widget = new WidgetConfiguration().repository;
    const [placements, widgets] = await Promise.all([
      readDump<IPlacement>(placement.dump.directory),
      readDump<IWidget>(widget.dump.directory),
    ]);
    const widgetIds = new Set(widgets.map(({ id }) => id));

    expect(
      widgets
        .filter(({ variant }) => variant === protectedTextWidgetVariant)
        .map(({ id }) => id),
    ).toEqual([]);
    expect(
      placements
        .filter(
          ({ variant, websiteBuilderModuleWidgetId }) =>
            variant === privateArticleWidgetPlacementVariant ||
            !widgetIds.has(websiteBuilderModuleWidgetId),
        )
        .map(({ id }) => id),
    ).toEqual([]);
  });
});
