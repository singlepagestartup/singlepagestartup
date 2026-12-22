import type { Tree } from "@nx/devkit";
import { createTreeWithEmptyWorkspace } from "@nx/devkit/testing";
import { posix } from "node:path";
import ts from "typescript";
import * as markdownPolicies from "../../../../../../libs/shared/frontend/api/src/lib/markdown/variants";
import * as markdownRenderers from "../../../../../../libs/shared/frontend/api/src/lib/markdown/renderers";
import type {
  IContentModel,
  IContentRelation,
} from "../../../../../../libs/shared/frontend/api/src/lib/markdown/interface";
import {
  createPublicMarkdownModel,
  createPublicMarkdownRelation,
  synchronizeMarkdownEntity,
} from "../../utils/service-registries/markdown";
import generate from "./generator";

const moduleName = "website-builder";
const bootstrap = "backend/app/api/src/lib/bootstrap.ts";

function loadMarkdown(tree: Tree, entry: string) {
  const modules = new Map<string, Record<string, unknown>>();
  function load(path: string): Record<string, unknown> {
    const file = [path, `${path}.ts`, `${path}/index.ts`].find((candidate) =>
      tree.isFile(candidate),
    );
    if (!file) throw new Error(`Missing generated module ${path}`);
    if (modules.has(file)) return modules.get(file)!;
    const exports: Record<string, unknown> = {};
    modules.set(file, exports);
    const { outputText } = ts.transpileModule(tree.read(file, "utf8")!, {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    });
    const execute = new Function("require", "exports", outputText);
    execute((specifier: string) => {
      if (specifier === "@sps/shared-frontend-api") {
        return { ...markdownPolicies, ...markdownRenderers };
      }
      return load(
        specifier.startsWith("@sps/")
          ? `libs/modules/${specifier.slice("@sps/".length)}`
          : posix.join(posix.dirname(file), specifier),
      );
    }, exports);
    return exports;
  }
  return load(entry).content as IContentModel | IContentRelation;
}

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

  it.each(["model", "relation"] as const)(
    "publishes only Singlepage %s keys by inheritance and retains explicitly authored Startup policies",
    async (type) => {
      const tree = createTreeWithEmptyWorkspace();
      const entity =
        type === "model" ? "catalog-section" : "slides-to-features";
      const name = "project-section";
      const kind = type === "model" ? "models" : "relations";
      const root = `libs/modules/${moduleName}/${kind}/${entity}`;
      const sdk = `${root}/sdk/model`;
      const sdkLib = `${sdk}/src/lib`;
      const markdown = `${root}/frontend/markdown`;
      const base = `${markdown}/src/lib/singlepage`;
      const startup = `${markdown}/src/lib/startup`;
      const registry = `${startup}/variants.ts`;
      if (type === "model") {
        createPublicMarkdownModel(tree, { module: moduleName, name: entity });
      } else {
        createPublicMarkdownRelation(tree, {
          module: moduleName,
          name: entity,
          left: { module: moduleName, name: "slide" },
          right: { module: "example", name: "feature" },
        });
      }
      tree.write(`${root}/${bootstrap}`, "");
      tree.write(`${sdk}/index.ts`, 'export * from "./src/lib";\n');
      tree.write(
        `${sdkLib}/index.ts`,
        'export const variants = ["default", "hidden", "shared", "disabled"] as const;\n',
      );
      tree.write(
        `${root}/sdk/server/index.ts`,
        "export const api = { find: async () => [] };\n",
      );
      synchronizeMarkdownEntity(tree, { directory: root, kind });
      expect(
        Object.keys(loadMarkdown(tree, `${markdown}/index.ts`).variants),
      ).toEqual(["default", "shared", "disabled"]);

      // The former flat SDK is split while the Markdown registry remains in place.
      tree.write(
        `${sdkLib}/index.ts`,
        'export { variants } from "./variants";\n',
      );
      tree.write(
        `${sdkLib}/variants/index.ts`,
        'export { variants } from "./startup";\n',
      );
      tree.write(
        `${sdkLib}/variants/singlepage.ts`,
        'const SHARED = "shared";\nexport const variants = ["default", "hidden", SHARED, "disabled"] as const;\n',
      );
      const startupSdk = `${sdkLib}/variants/startup.ts`;
      tree.write(
        startupSdk,
        'import { variants as parentVariants } from "./singlepage";\nexport const variants = [...parentVariants, "project-section", "custom-section"] as const;\n',
      );
      const customRenderer =
        'export function render() { return [{ type: "paragraph", text: "Project copy" }]; }\n';
      const customMarkdown = `${startup}/custom-section/Markdown.ts`;
      tree.write(customMarkdown, customRenderer);
      tree.write(
        `${startup}/custom-section/index.ts`,
        'export { render } from "./Markdown";\n',
      );
      tree.write(
        registry,
        'import { render as renderCustom } from "./custom-section";\nexport const content = { variants: { disabled: false }, renderers: { "custom-section": renderCustom, card: () => [] } };\n',
      );
      synchronizeMarkdownEntity(tree, { directory: root, kind });

      const inherited = loadMarkdown(tree, `${markdown}/index.ts`);
      expect(Object.keys(inherited.variants)).toEqual(["default", "shared"]);
      expect(inherited.renderers?.[name]).toBeDefined();
      expect(tree.isFile(`${base}/${name}/index.ts`)).toBe(false);
      expect(tree.isFile(`${startup}/${name}/index.ts`)).toBe(true);
      expect(inherited.renderers?.["custom-section"]).toBeDefined();
      expect(inherited.renderers?.card).toBeDefined();
      expect(tree.read(customMarkdown, "utf8")).toBe(customRenderer);

      const options = {
        module: moduleName,
        type,
        entity,
        name,
        inherit: "default",
      } as const;
      await expect(
        generate(tree, { ...options, level: "singlepage" }),
      ).rejects.toThrow("--level=startup");
      await generate(tree, { ...options, level: "startup" });
      const published = loadMarkdown(tree, `${markdown}/index.ts`);
      expect(Object.keys(published.variants)).toEqual([
        "default",
        "shared",
        name,
      ]);
      expect(published.variants[name]).toEqual(published.variants.default);
      expect(published.renderers?.[name]).toBe(
        markdownRenderers.renderMarkdownDefault,
      );

      // Changing the SDK list must keep previously authored Markdown files.
      const priorRegistry = tree.read(registry, "utf8");
      tree.write(
        startupSdk,
        'import { variants as parentVariants } from "./singlepage";\nexport const variants = [...parentVariants, "project-section"] as const;\n',
      );
      synchronizeMarkdownEntity(tree, { directory: root, kind });
      expect(tree.read(registry, "utf8")).toBe(priorRegistry);
      expect(tree.read(customMarkdown, "utf8")).toBe(customRenderer);
      const before = tree.listChanges();
      synchronizeMarkdownEntity(tree, { directory: root, kind });
      expect(tree.listChanges()).toEqual(before);
    },
  );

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
