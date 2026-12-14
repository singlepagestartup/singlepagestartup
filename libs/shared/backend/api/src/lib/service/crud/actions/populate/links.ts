import type {
  IRepository,
  IResourceDescription,
} from "../../../../repository/interface";
import type { FindServiceProps } from "../../../../services/interfaces";

export type TRow = Record<string, unknown>;

export interface IPopulateSource {
  repository: IRepository;
  readonly populateParentKey?: string;
  describe(): IResourceDescription | undefined;
  readPopulateRows(props: FindServiceProps): Promise<TRow[]>;
  populateLinks(): IPopulateLink[];
}

export interface IPopulateLink {
  field: string;
  sourceKey: string;
  targetKey: string;
  many: boolean;
  matches?: (row: TRow) => boolean;
  service: IPopulateSource;
}

interface IGeneratedService extends IPopulateSource {
  readonly module?: object;
  readonly modules?: object;
}

interface IEntry {
  route: string;
  module: string;
  resource: IResourceDescription;
  service: IPopulateSource;
}

function source(value: unknown): value is IPopulateSource {
  return (
    !!value &&
    typeof value === "object" &&
    "readPopulateRows" in value &&
    typeof value.readPopulateRows === "function" &&
    "populateLinks" in value &&
    typeof value.populateLinks === "function" &&
    "describe" in value &&
    typeof value.describe === "function" &&
    "repository" in value
  );
}

/** One registry per application assembly. Resolve renamed FK columns against
 * the effective tables. Incoming references never create reverse readers. */
export function createPopulateRegistry() {
  const tables = new Map<string, IEntry>();
  let catalog: Map<IPopulateSource, IPopulateLink[]> | undefined;

  function register(route: string, service: unknown) {
    if (!source(service)) {
      return;
    }
    const resource = service.describe();
    const module = service.repository.configuration?.repository.seed.module;
    if (resource && module) {
      tables.set(resource.table, {
        route: route.replace(/^\//, ""),
        module,
        resource,
        service,
      });
      catalog = undefined;
    }
  }

  function build() {
    const result = new Map<IPopulateSource, IPopulateLink[]>();
    for (const { service } of tables.values()) {
      result.set(service, []);
    }
    for (const { route, module, resource, service } of tables.values()) {
      if (
        service.repository.configuration?.repository.seed.type !== "relation"
      ) {
        continue;
      }
      const refs = resource.references.filter(
        (ref) => ref.targetColumn === "id",
      );
      // A relation may itself own another relation. Match its full route first.
      const parents = refs
        .flatMap((ref) => {
          if (
            service.populateParentKey &&
            service.populateParentKey !== ref.column
          )
            return [];
          const entry = tables.get(ref.table);
          return entry &&
            entry.module === module &&
            route.startsWith(entry.route + "-to-")
            ? [{ entry, ref }]
            : [];
        })
        .sort((a, b) => b.entry.route.length - a.entry.route.length);
      const parent = parents[0];
      if (!parent || parent.entry.route === parents[1]?.entry.route) {
        continue;
      }
      const field = route.replace(/-([a-z])/g, (_, letter: string) =>
        letter.toUpperCase(),
      );
      result.get(parent.entry.service)?.push({
        field,
        sourceKey: "id",
        targetKey: parent.ref.column,
        many: true,
        service,
      });
      const right = route.slice(parent.entry.route.length + 4);
      for (const ref of refs) {
        if (ref === parent.ref || !ref.column.endsWith("Id")) {
          continue;
        }
        const target = tables.get(ref.table);
        if (!target) {
          continue;
        }
        const suffix =
          target.module === module
            ? target.route
            : target.module + "-module-" + target.route;
        if (right === suffix) {
          result.get(service)?.push({
            field: ref.column.slice(0, -2),
            sourceKey: ref.column,
            targetKey: "id",
            many: false,
            service: target.service,
          });
        }
      }
    }
    return result;
  }

  return {
    register,
    links(owner: IGeneratedService) {
      catalog ??= build();
      return [...(catalog.get(owner) ?? isolatedLinks(owner))];
    },
  };
}

/** A service created without booting the HTTP app has only its generated
 * dependency getters. Verify the destination table before following a key. */
function isolatedLinks(owner: IGeneratedService): IPopulateLink[] {
  const resource = owner.describe();
  if (!resource) {
    return [];
  }
  const result: IPopulateLink[] = [];
  const local = Object.entries(owner.module ?? {}).filter(
    (entry): entry is [string, IPopulateSource] => source(entry[1]),
  );

  for (const [field, service] of local) {
    if (service.repository.configuration?.repository.seed.type !== "relation") {
      continue;
    }
    const refs = service
      .describe()
      ?.references.filter(
        (ref) =>
          ref.table === resource.table &&
          ref.targetColumn === "id" &&
          (!service.populateParentKey ||
            ref.column === service.populateParentKey),
      );
    if (refs?.length === 1) {
      result.push({
        field,
        sourceKey: "id",
        targetKey: refs[0].column,
        many: true,
        service,
      });
    }
  }

  if (owner.repository.configuration?.repository.seed.type !== "relation") {
    return result;
  }
  for (const ref of resource.references) {
    if (
      ref.column === owner.populateParentKey ||
      ref.targetColumn !== "id" ||
      !ref.column.endsWith("Id")
    ) {
      continue;
    }
    const field = ref.column.slice(0, -2);
    let target: unknown = local.find(
      ([, service]) => service.describe()?.table === ref.table,
    )?.[1];
    if (!target && owner.modules) {
      const match = /^(.+)Module([A-Z].*)$/.exec(field);
      if (match && Object.hasOwn(owner.modules, match[1])) {
        const registry = Reflect.get(owner.modules, match[1]);
        const key = match[2][0].toLowerCase() + match[2].slice(1);
        if (registry && Object.hasOwn(registry, key)) {
          target = Reflect.get(registry, key);
        }
      }
    }
    if (source(target) && target.describe()?.table === ref.table) {
      result.push({
        field,
        sourceKey: ref.column,
        targetKey: "id",
        many: false,
        service: target,
      });
    }
  }
  return result;
}
