import { contentModules } from "@sps/host/backend/app/api/src/lib/content-modules";
import type {
  IAppAssembly,
  IContentModel,
  IContentModule,
  IContentRelationVariant,
  IContentSdk,
} from "@sps/shared-backend-api";

export const pageSource = "host/models/page";

export interface IContentEdge {
  api: IContentSdk;
  parentKey: string;
  variants: ReadonlyMap<string, readonly IContentRelationVariant[]>;
}

export interface IContentSource extends IContentModel {
  edges: readonly IContentEdge[];
}

export interface IContentPolicy {
  sources: ReadonlyMap<string, IContentSource>;
  routeSources: ReadonlyMap<string, string>;
  modules: ReadonlySet<string>;
}

/** Consolidate explicit placements by parent and foreign key for batched reads. */
export function createContentPolicy(
  modules: Readonly<Record<string, IContentModule>> = contentModules,
  mounted: ReadonlySet<string> = new Set(Object.keys(modules)),
): IContentPolicy {
  const sources = new Map<string, IContentSource & { edges: IContentEdge[] }>();
  const routeSources = new Map<string, string>();
  for (const [module, { models, relations }] of Object.entries(modules)) {
    if (!mounted.has(module)) {
      continue;
    }
    for (const [name, model] of Object.entries(models)) {
      if (!model || !Object.keys(model.variants).length) {
        continue;
      }
      const source = `${module}/models/${name}`;
      sources.set(source, { ...model, edges: [] });
      if (model.routeSource) {
        if (routeSources.has(model.routeSource)) {
          throw new Error(
            `Duplicate public content route source ${model.routeSource}`,
          );
        }
        routeSources.set(model.routeSource, source);
      }
    }
    for (const [name, relation] of Object.entries(relations)) {
      if (relation?.nodes && Object.keys(relation.nodes).length) {
        sources.set(`${module}/relations/${name}`, {
          api: relation.api,
          variants: relation.nodes,
          edges: [],
        });
      }
    }
  }

  for (const [module, { relations }] of Object.entries(modules)) {
    if (!mounted.has(module)) {
      continue;
    }
    for (const relation of Object.values(relations)) {
      if (!relation) {
        continue;
      }
      const byParent = new Map<
        string,
        Map<string, Map<string, IContentRelationVariant[]>>
      >();
      for (const [variant, definition] of Object.entries(relation.variants)) {
        const placements = "parent" in definition ? [definition] : definition;
        for (const placement of placements) {
          const { parent, parentKey, source } = placement;
          if (
            !sources.has(parent) ||
            (typeof source === "string" && !sources.has(source))
          ) {
            continue;
          }
          const keys = byParent.get(parent) ?? new Map();
          byParent.set(parent, keys);
          const variants = keys.get(parentKey) ?? new Map();
          keys.set(parentKey, variants);
          const entries = variants.get(variant) ?? [];
          entries.push(placement);
          variants.set(variant, entries);
        }
      }
      for (const [parent, keys] of byParent) {
        for (const [parentKey, variants] of keys) {
          sources
            .get(parent)
            ?.edges.push({ api: relation.api, parentKey, variants });
        }
      }
    }
  }
  return { sources, routeSources, modules: mounted };
}

export interface IContentConfiguration {
  mounted?: ReadonlySet<string>;
  registries?: Readonly<Record<string, IContentModule>>;
}

function createContentConfiguration(): IContentConfiguration {
  return {};
}

export function configurePageContentModules(
  assembly: IAppAssembly,
  mounted: readonly string[],
  registries?: IContentConfiguration["registries"],
) {
  const config = assembly.getOrCreate(createContentConfiguration);
  config.mounted = new Set(mounted);
  config.registries = registries;
}

export function getPageContentModules(assembly: IAppAssembly) {
  return assembly.getOrCreate(createContentConfiguration);
}
