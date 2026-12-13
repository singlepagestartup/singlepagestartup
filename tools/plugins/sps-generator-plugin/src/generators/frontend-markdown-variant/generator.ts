import { logger, type Tree } from "@nx/devkit";
import { createNamedMarkdownVariant } from "../../utils/service-registries/markdown";
import { formatGeneratorFiles } from "../format";
import type { MarkdownVariantGeneratorSchema } from "./schema";

export default async function generator(
  tree: Tree,
  options: MarkdownVariantGeneratorSchema,
) {
  const { entity, inherit, level = "singlepage", module, name, type } = options;
  const segments = inherit
    ? [module, entity, name, inherit]
    : [module, entity, name];
  if (segments.some((segment) => !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(segment))) {
    throw new Error(
      "Use kebab-case names for the module, entity and variants.",
    );
  }
  const kind = type === "model" ? "models" : "relations";
  const hasPolicy = createNamedMarkdownVariant(tree, {
    directory: `libs/modules/${module}/${kind}/${entity}`,
    kind,
    level,
    name,
    inherit,
  });
  if (!hasPolicy) {
    logger.info(
      "The renderer applies to a matching public policy. Pass --inherit=<public-variant> to reuse an existing Singlepage policy, or define the variant policy and authorize reads through the owning server SDK.",
    );
  }
  await formatGeneratorFiles(tree);
}
