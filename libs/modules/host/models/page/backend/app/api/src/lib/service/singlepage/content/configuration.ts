import type { IAppAssembly } from "@sps/shared-backend-api";
import type { IContentModule } from "@sps/shared-frontend-api";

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
