import { createTreeWithEmptyWorkspace } from "@nx/devkit/testing";
import {
  createPublicMarkdownModel,
  createPublicMarkdownRelation,
  synchronizeMarkdownEntity,
} from "../../utils/service-registries/markdown";
import generate from "./generator";

const moduleName = "website-builder";
const bootstrap = "backend/app/api/src/lib/bootstrap.ts";

describe("Markdown variant generation", () => {
  const previous = process.env.NX_DRY_RUN;

  beforeEach(() => {
    process.env.NX_DRY_RUN = "true";
  });

  afterEach(() => {
    if (previous === undefined) delete process.env.NX_DRY_RUN;
    else process.env.NX_DRY_RUN = previous;
  });

  it("registers a named model policy by inheritance and retains a hand-edited renderer", async () => {
    const tree = createTreeWithEmptyWorkspace();
    const entity = "catalog-section";
    const root = `libs/modules/${moduleName}/models/${entity}`;
    const layer = `${root}/frontend/markdown/src/lib/singlepage`;
    createPublicMarkdownModel(tree, { module: moduleName, name: entity });
    tree.write(`${root}/${bootstrap}`, "");
    synchronizeMarkdownEntity(tree, { directory: root, kind: "models" });
    const options = {
      name: "featured",
      module: moduleName,
      entity,
      type: "model",
      inherit: "default",
    } as const;
    await generate(tree, options);
    const index = `${layer}/featured/index.ts`;
    const markdown = `${layer}/featured/Markdown.ts`;
    const registry = `${layer}/variants.ts`;
    expect(tree.read(index, "utf8")).toContain(
      'export { policy } from "../default";',
    );
    expect(tree.read(registry, "utf8")).toContain(
      'import { render as renderFeatured } from "./featured";',
    );
    expect(tree.read(registry, "utf8")).toContain(
      'import { policy as policyFeatured } from "./featured";',
    );
    expect(tree.read(registry, "utf8")).toContain('"featured": renderFeatured');
    expect(tree.read(registry, "utf8")).toContain('"featured": policyFeatured');
    const custom = "export function render() { return []; }\n";
    tree.write(markdown, custom);
    const before = tree.listChanges();
    await generate(tree, options);
    expect(tree.read(markdown, "utf8")).toBe(custom);
    expect(tree.listChanges()).toEqual(before);
    tree.delete(index);
    await expect(
      generate(tree, { ...options, inherit: undefined }),
    ).rejects.toThrow("Restore the exported Markdown policy");
    await generate(tree, options);
    expect(tree.read(index, "utf8")).toContain(
      'export { policy } from "../default";',
    );
    expect(tree.read(markdown, "utf8")).toBe(custom);
  });

  it("registers relation renderer-only and inherited placement overrides in Startup", async () => {
    const tree = createTreeWithEmptyWorkspace();
    const entity = "slides-to-features";
    const root = `libs/modules/${moduleName}/relations/${entity}`;
    const layer = `${root}/frontend/markdown/src/lib/startup`;
    createPublicMarkdownRelation(tree, {
      module: moduleName,
      name: entity,
      left: { module: moduleName, name: "slide" },
      right: { module: moduleName, name: "feature" },
    });
    tree.write(`${root}/${bootstrap}`, "");
    const options = {
      module: moduleName,
      entity,
      type: "relation",
      level: "startup",
    } as const;
    await generate(tree, { ...options, name: "default" });
    const registry = `${layer}/variants.ts`;
    expect(tree.read(registry, "utf8")).toContain('"default": renderDefault');
    expect(tree.read(registry, "utf8")).toContain("variants: {}");
    expect(tree.read(registry, "utf8")).not.toContain("policyDefault");
    await generate(tree, { ...options, name: "related", inherit: "default" });
    expect(tree.read(`${layer}/related/index.ts`, "utf8")).toContain(
      'export { policy } from "../../singlepage/default";',
    );
    expect(tree.read(registry, "utf8")).toContain('"related": policyRelated');
    expect(tree.read(registry, "utf8")).toContain('"related": renderRelated');
    const base = tree.read(
      `${root}/frontend/markdown/src/lib/singlepage/variants.ts`,
      "utf8",
    );
    expect(base).not.toContain("related");
  });

  it("reports an unavailable policy and preserves a conflicting hand-maintained renderer", async () => {
    const tree = createTreeWithEmptyWorkspace();
    const entity = "catalog-section";
    const root = `libs/modules/${moduleName}/models/${entity}`;
    tree.write(`${root}/${bootstrap}`, "");
    synchronizeMarkdownEntity(tree, { directory: root, kind: "models" });
    const options = {
      name: "featured",
      module: moduleName,
      entity,
      type: "model",
    } as const;
    await expect(
      generate(tree, { ...options, inherit: "default" }),
    ).rejects.toThrow("Define a public policy");
    const registry = `${root}/frontend/markdown/src/lib/singlepage/variants.ts`;
    const custom =
      tree
        .read(registry, "utf8")
        ?.replace("renderers: {", "renderers: { featured: () => [],") ?? "";
    tree.write(registry, custom);
    await expect(generate(tree, options)).rejects.toThrow(
      "Cannot replace the existing renderers entry for featured",
    );
    expect(tree.read(registry, "utf8")).toBe(custom);
  });
});
