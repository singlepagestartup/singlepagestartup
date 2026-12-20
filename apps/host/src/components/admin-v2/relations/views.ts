import type { IRelationScope } from "@sps/shared-frontend-components/singlepage/admin-v2/form/relations";
import type {
  IRelationEntity,
  IRelationField,
  IRelationSource,
  IRelationView,
} from "./interface";

export function entityKey(entity: { module: string; name: string }) {
  return entity.module + "/" + entity.name;
}

export function resolvedField(
  fields: readonly IRelationField[],
  row: { id: string },
  column: string | undefined,
) {
  return fields.find(
    (field) =>
      field.column === column &&
      (!field.discriminator ||
        Reflect.get(row, field.discriminator.column) ===
          field.discriminator.value),
  );
}

/** A relation can be rendered from either endpoint or as a standalone row.
 * Match any visible endpoints, ignoring unrelated layout wrappers.
 */
export function matchesPlacement(
  source: IRelationSource,
  wrapper: HTMLElement,
  row: { id: string },
) {
  const left = resolvedField(source.fields, row, source.left);
  const right = resolvedField(source.fields, row, source.right);
  if (!left || !right) return false;
  if (wrapper.dataset.id && wrapper.dataset.id !== row.id) return false;
  const selector = source.fields
    .filter(
      (field) => field.column === source.left || field.column === source.right,
    )
    .map(
      (field) =>
        `[data-module="${field.module}"][data-${field.kind}="${field.name}"][data-id]`,
    )
    .join(",");
  const owner = wrapper.parentElement?.closest<HTMLElement>(selector);
  const target = wrapper.querySelector<HTMLElement>(selector);
  function matches(
    node: HTMLElement | null | undefined,
    field: IRelationField,
  ) {
    return (
      !node ||
      (!!node.dataset.id &&
        node.dataset.module === field.module &&
        node.dataset[field.kind] === field.name &&
        node.dataset.id === Reflect.get(row, field.column))
    );
  }
  if (!owner && !target) return wrapper.dataset.id === row.id;
  return (
    (matches(owner, left) && matches(target, right)) ||
    (matches(owner, right) && matches(target, left))
  );
}

function pluralName(entity: IRelationEntity) {
  const name = entity.name;
  if (entity.kind === "relation" || name === "metadata") return name;
  if (/[^aeiou]y$/.test(name)) return name.slice(0, -1) + "ies";
  if (/(ch|sh|s)$/.test(name)) return name + "es";
  return name + "s";
}

function title(entity: IRelationEntity) {
  const words = pluralName(entity).replaceAll("-", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function peerModel(entity: IRelationEntity) {
  return {
    peerKey: entityKey(entity),
    peerModule: entity.module,
    title: title(entity),
  };
}

function incomingPeer(source: IRelationSource, scopeKey: string) {
  if (source.kind === "model") return peerModel(source);
  const right = source.fields.filter((field) => field.column === source.right);
  const peers = right.some((field) => entityKey(field) === scopeKey)
    ? source.fields.filter((field) => field.column === source.left)
    : right;
  if (!peers.length)
    throw new Error(
      "Missing registered relation endpoint for " + entityKey(source),
    );
  if (peers.length === 1) return peerModel(peers[0]);

  // A polymorphic endpoint has a single relation editor across its modules.
  const collection = source.name
    .slice(source.name.lastIndexOf("-to-") + 4)
    .replaceAll("-", " ");
  return {
    peerKey: entityKey(source) + "/" + source.right,
    peerModule: source.module,
    title: collection.charAt(0).toUpperCase() + collection.slice(1),
  };
}

export function relationViews(
  sources: readonly IRelationSource[],
  scope: Pick<IRelationScope, "name" | "module">,
) {
  const scopeKey = entityKey(scope);
  const views: IRelationView[] = [];
  for (const source of sources) {
    const key = entityKey(source);
    const incoming = source.fields.filter(
      (field) => entityKey(field) === scopeKey,
    );
    if (incoming.length) {
      views.push({
        id: key,
        ...incomingPeer(source, scopeKey),
        source,
        fields: incoming,
        outgoing: false,
      });
    }
    if (source.kind !== "model" || key !== scopeKey) continue;
    const targets = new Map<string, IRelationField[]>();
    for (const field of source.fields) {
      const target = entityKey(field);
      const fields = targets.get(target);
      if (fields) fields.push(field);
      else targets.set(target, [field]);
    }
    for (const [target, fields] of targets) {
      views.push({
        id: key + "/out/" + target,
        ...peerModel(fields[0]),
        source,
        fields,
        outgoing: true,
      });
    }
  }
  return views;
}

export function relationFilters(view: IRelationView, id: string) {
  if (view.outgoing) {
    return { and: [{ column: "id", method: "eq" as const, value: id }] };
  }
  if (view.fields.length > 1) {
    return {
      or: view.fields.map((field) => ({
        column: field.column,
        method: "eq" as const,
        value: id,
      })),
    };
  }
  const [field] = view.fields;
  const and = [
    field.many
      ? { column: field.column, method: "arrayContains" as const, value: [id] }
      : { column: field.column, method: "eq" as const, value: id },
  ];
  if (field.discriminator) and.push({ ...field.discriminator, method: "eq" });
  return { and };
}

export function relationFormDefaults(view: IRelationView, id: string) {
  const field =
    view.fields.find((item) => item.column === view.source.left) ??
    view.fields.find((item) => item.column === view.source.right) ??
    view.fields[0];
  if (!field || field.many) return;

  const defaults: Record<string, string> = { [field.column]: id };
  if (field.discriminator) {
    defaults[field.discriminator.column] = field.discriminator.value;
  }
  return defaults;
}
