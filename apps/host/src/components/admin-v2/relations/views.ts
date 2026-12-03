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

export function displayName(name: string) {
  const words = name.replaceAll("-", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function plural(entity: IRelationEntity) {
  const name = displayName(entity.name);
  if (entity.kind === "relation") return name;
  if (name.endsWith("y") && !/[aeiou]y$/.test(name))
    return name.slice(0, -1) + "ies";
  if (name.endsWith("ch") || name.endsWith("sh") || name.endsWith("s"))
    return name + "es";
  if (name === "Metadata") return name;
  return name + "s";
}

function incomingTitle(source: IRelationSource, field: IRelationField) {
  const peers = source.fields.filter(
    (item) => entityKey(item) !== entityKey(field),
  );
  const peerNames = new Set(peers.map(entityKey));
  let title = source.title;
  if (source.kind === "model") title = plural(source);
  else if (peerNames.size === 1) title = plural(peers[0]);
  else if (!peers.length) title = plural(field);

  if (source.name === "subjects-to-identities" && field.name === "subject")
    title = "Identities";
  const roles = source.fields.filter(
    (item) => entityKey(item) === entityKey(field),
  );
  if (!field.many && (roles.length > 1 || source.kind === "model")) {
    const role = field.label.replace(/ (Subject|Wallet)$/, "");
    if (role !== displayName(field.name)) title += " (" + role + ")";
  }
  if (field.many) title += " (currency policy)";
  return title;
}

export function relationViews(
  sources: readonly IRelationSource[],
  scope: Pick<IRelationScope, "name" | "module">,
) {
  const views: IRelationView[] = [];
  for (const source of sources) {
    const key = entityKey(source);
    for (const field of source.fields) {
      if (entityKey(field) === entityKey(scope)) {
        views.push({
          id: key + "/" + field.column,
          title: incomingTitle(source, field),
          source,
          field,
          outgoing: false,
        });
      }
      if (source.kind === "model" && key === entityKey(scope)) {
        views.push({
          id: key + "/out/" + field.column,
          title: field.label,
          source,
          field,
          outgoing: true,
        });
      }
    }
  }
  return views;
}

export function relationFilters(view: IRelationView, id: string) {
  const membership = !view.outgoing && view.field.many;
  const filters: {
    column: string;
    method: "arrayContains" | "eq";
    value: string | string[];
  }[] = [
    {
      column: view.outgoing ? "id" : view.field.column,
      method: membership ? "arrayContains" : "eq",
      value: membership ? [id] : id,
    },
  ];
  if (view.field.discriminator) {
    filters.push({ ...view.field.discriminator, method: "eq" });
  }
  return { and: filters };
}
